const http = require('http');
const { port } = require('./config/env');
const app = require('./app');
const { initSockets } = require('./sockets');

const server = http.createServer(app);
initSockets(server);

server.listen(port, () => {
  console.log(`API running on http://localhost:${port}`);
});