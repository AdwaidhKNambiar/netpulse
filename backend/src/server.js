require('dotenv').config();
const http = require('http');
const app = require('./app');
const { initWebSocket } = require('./ws/socket');
const { startWorker } = require('./services/worker.service');

const PORT = process.env.PORT || 5000;
const server = http.createServer(app);

initWebSocket(server);
startWorker(30000);

server.listen(PORT, () => {
  console.log(`NetPulse backend running on http://localhost:${PORT}`);
});
