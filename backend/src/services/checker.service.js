const axios = require('axios');
const tls = require('tls');
const { URL } = require('url');

function getTlsExpiryDays(hostname, port = 443, timeoutMs = 4000) {
  return new Promise((resolve) => {
    const socket = tls.connect(
      { host: hostname, port, servername: hostname, timeout: timeoutMs },
      () => {
        const cert = socket.getPeerCertificate();
        socket.end();
        if (!cert || !cert.valid_to) return resolve(null);
        const days = Math.floor((new Date(cert.valid_to) - Date.now()) / (1000 * 60 * 60 * 24));
        resolve(days);
      }
    );
    socket.on('timeout', () => {
      socket.destroy();
      resolve(null);
    });
    socket.on('error', () => resolve(null));
  });
}

async function runEndpointCheck(monitor) {
  const start = Date.now();
  let parsedUrl;
  try {
    parsedUrl = new URL(monitor.url);
  } catch {
    return {
      statusCode: null,
      responseTimeMs: null,
      isUp: false,
      sslExpiryDays: null,
      errorMessage: 'Invalid URL',
    };
  }

  const sslExpiryDays =
    parsedUrl.protocol === 'https:'
      ? await getTlsExpiryDays(parsedUrl.hostname, Number(parsedUrl.port) || 443, monitor.timeout_ms)
      : null;

  try {
    const response = await axios({
      method: monitor.method || 'GET',
      url: monitor.url,
      timeout: monitor.timeout_ms || 5000,
      validateStatus: () => true,
    });

    const responseTimeMs = Date.now() - start;
    const isUp = response.status === (monitor.expected_status || 200);

    return {
      statusCode: response.status,
      responseTimeMs,
      isUp,
      sslExpiryDays,
      errorMessage: isUp ? null : `Expected ${monitor.expected_status}, got ${response.status}`,
    };
  } catch (err) {
    return {
      statusCode: null,
      responseTimeMs: Date.now() - start,
      isUp: false,
      sslExpiryDays,
      errorMessage: err.code || err.message || 'Request failed',
    };
  }
}

module.exports = { runEndpointCheck };
