const express = require('express');
const pool = require('../db/pool');
const authMiddleware = require('../middleware/auth.middleware');

const router = express.Router();
router.use(authMiddleware);

router.get('/', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT i.*, m.name AS monitor_name, m.url AS monitor_url
     FROM incidents i
     JOIN monitors m ON m.id = i.monitor_id
     WHERE m.user_id = $1
     ORDER BY i.started_at DESC
     LIMIT 50`,
    [req.user.userId]
  );
  res.json({ incidents: rows });
});

router.patch('/:id/ack', async (req, res) => {
  const { rows } = await pool.query(
    `UPDATE incidents i
     SET acknowledged = TRUE
     FROM monitors m
     WHERE i.id = $1
       AND m.id = i.monitor_id
       AND m.user_id = $2
     RETURNING i.*`,
    [req.params.id, req.user.userId]
  );
  if (!rows[0]) return res.status(404).json({ error: 'Incident not found' });
  res.json({ incident: rows[0] });
});

module.exports = router;
