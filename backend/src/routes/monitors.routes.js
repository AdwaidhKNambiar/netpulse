const express = require('express');
const pool = require('../db/pool');
const authMiddleware = require('../middleware/auth.middleware');
const { executeMonitorCheck } = require('../services/worker.service');

const router = express.Router();
router.use(authMiddleware);

router.get('/', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT m.*,
       COALESCE(
         ROUND(100.0 * AVG(CASE WHEN cr.is_up THEN 1 ELSE 0 END), 2),
         100
       ) AS uptime_pct
     FROM monitors m
     LEFT JOIN check_results cr ON cr.monitor_id = m.id
     WHERE m.user_id = $1
     GROUP BY m.id
     ORDER BY m.created_at DESC`,
    [req.user.userId]
  );
  res.json({ monitors: rows });
});

router.post('/', async (req, res) => {
  const { name, url, method = 'GET', expected_status = 200, interval_seconds = 60, timeout_ms = 5000 } = req.body;
  if (!name || !url) {
    return res.status(400).json({ error: 'name and url are required' });
  }

  const { rows } = await pool.query(
    `INSERT INTO monitors (user_id, name, url, method, expected_status, interval_seconds, timeout_ms)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [req.user.userId, name.trim(), url.trim(), method, expected_status, interval_seconds, timeout_ms]
  );

  const monitor = rows[0];
  await executeMonitorCheck(monitor);
  res.status(201).json({ monitor });
});

router.post('/:id/check', async (req, res) => {
  const { rows } = await pool.query(
    'SELECT * FROM monitors WHERE id = $1 AND user_id = $2',
    [req.params.id, req.user.userId]
  );
  if (!rows[0]) return res.status(404).json({ error: 'Monitor not found' });

  const result = await executeMonitorCheck(rows[0]);
  res.json({ result });
});

router.delete('/:id', async (req, res) => {
  const { rowCount } = await pool.query(
    'DELETE FROM monitors WHERE id = $1 AND user_id = $2',
    [req.params.id, req.user.userId]
  );
  if (!rowCount) return res.status(404).json({ error: 'Monitor not found' });
  res.status(204).send();
});

module.exports = router;
