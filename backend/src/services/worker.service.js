const pool = require('../db/pool');
const { runEndpointCheck } = require('./checker.service');
const { broadcast } = require('../ws/socket');

async function executeMonitorCheck(monitor) {
  const result = await runEndpointCheck(monitor);
  const newStatus = result.isUp ? 'up' : 'down';

  await pool.query(
    `INSERT INTO check_results
       (monitor_id, status_code, response_time_ms, is_up, ssl_expiry_days, error_message)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      monitor.id,
      result.statusCode,
      result.responseTimeMs,
      result.isUp,
      result.sslExpiryDays,
      result.errorMessage,
    ]
  );

  await pool.query(
    `UPDATE monitors
     SET last_status = $1, last_checked_at = NOW()
     WHERE id = $2`,
    [newStatus, monitor.id]
  );

  if (!result.isUp && monitor.last_status !== 'down') {
    await pool.query(
      'INSERT INTO incidents (monitor_id, cause) VALUES ($1, $2)',
      [monitor.id, result.errorMessage || 'Endpoint unreachable']
    );
  }

  if (result.isUp && monitor.last_status === 'down') {
    await pool.query(
      'UPDATE incidents SET resolved_at = NOW() WHERE monitor_id = $1 AND resolved_at IS NULL',
      [monitor.id]
    );
  }

  const event = {
    type: 'monitor_check',
    monitorId: monitor.id,
    status: newStatus,
    responseTimeMs: result.responseTimeMs,
    statusCode: result.statusCode,
    sslExpiryDays: result.sslExpiryDays,
    checkedAt: new Date().toISOString(),
  };

  broadcast(event);
  return event;
}

function startWorker(pollIntervalMs = 30000) {
  setInterval(async () => {
    try {
      const { rows } = await pool.query(
        `SELECT * FROM monitors
         WHERE is_active = TRUE
           AND (last_checked_at IS NULL OR EXTRACT(EPOCH FROM (NOW() - last_checked_at)) >= interval_seconds)`
      );
      for (const monitor of rows) {
        await executeMonitorCheck(monitor);
      }
    } catch (err) {
      console.error('Worker tick error:', err.message);
    }
  }, pollIntervalMs);
}

module.exports = { executeMonitorCheck, startWorker };
