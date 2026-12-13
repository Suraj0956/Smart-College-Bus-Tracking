const { Server } = require('socket.io');
const prisma = require('../config/db');
const { clientUrl } = require('../config/env');
const ApiError = require('../utils/ApiError');
const authMiddleware = require('./auth');
const { setIo } = require('./io');
const { processLocation, sendSos, startGpsMonitor, snapshots } = require('../services/trackingService');

const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));

function validateLocation(p) {
  if (!p || typeof p !== 'object') throw new ApiError(400, 'Invalid payload');
  const latitude = num(p.latitude);
  const longitude = num(p.longitude);
  const speedKmh = num(p.speedKmh);
  const heading = num(p.heading);
  const accuracy = num(p.accuracy);

  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) throw new ApiError(400, 'Invalid latitude');
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) throw new ApiError(400, 'Invalid longitude');
  if (speedKmh !== null && (!Number.isFinite(speedKmh) || speedKmh < 0 || speedKmh > 300)) {
    throw new ApiError(400, 'Invalid speed');
  }
  if (heading !== null && (!Number.isFinite(heading) || heading < 0 || heading > 360)) {
    throw new ApiError(400, 'Invalid heading');
  }
  if (accuracy !== null && (!Number.isFinite(accuracy) || accuracy < 0)) throw new ApiError(400, 'Invalid accuracy');
  return { latitude, longitude, speedKmh, heading, accuracy };
}

function handler(fn) {
  return async (payload, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {};
    try {
      reply({ ok: true, ...(await fn(payload)) });
    } catch (e) {
      if (!e.statusCode) console.error(e);
      reply({ ok: false, status: e.statusCode || 500, message: e.statusCode ? e.message : 'Internal error' });
    }
  };
}

// Rooms are decided from the database, never from anything the client sends.
async function joinRooms(socket) {
  const { id, role } = socket.data.user;
  socket.join(`user:${id}`);

  if (role === 'ADMIN' || role === 'MANAGER') {
    socket.join('admin:all');
    return { busId: null, all: true };
  }

  let busId = null;
  if (role === 'DRIVER') {
    const d = await prisma.driver.findUnique({ where: { userId: id }, include: { bus: true } });
    busId = d && d.bus ? d.bus.id : null;
  } else if (role === 'STUDENT') {
    const s = await prisma.student.findUnique({ where: { userId: id } });
    busId = s ? s.busId : null;
  }
  if (busId) socket.join(`bus:${busId}`);
  return { busId, all: false };
}

function initSockets(server) {
  const io = new Server(server, { cors: { origin: clientUrl, credentials: true } });
  setIo(io);
  io.use(authMiddleware);

  io.on('connection', async (socket) => {
    const user = socket.data.user;

    // Register handlers first so no early event is lost while rooms are being joined.
    socket.on(
      'location:update',
      handler(async (payload) => {
        if (user.role !== 'DRIVER') throw new ApiError(403, 'Only drivers can send location');
        return processLocation(io, user, validateLocation(payload));
      })
    );
    socket.on(
      'sos:send',
      handler(async (payload) => {
        if (user.role !== 'DRIVER') throw new ApiError(403, 'Only drivers can send SOS');
        const p = payload && typeof payload === 'object' ? payload : {};
        const message = typeof p.message === 'string' ? p.message.slice(0, 300) : null;
        return sendSos(io, user, { latitude: num(p.latitude), longitude: num(p.longitude), message });
      })
    );

    try {
      const rooms = await joinRooms(socket);
      socket.emit('ready', { userId: user.id, role: user.role, busId: rooms.busId });
      snapshots(rooms).forEach((s) => socket.emit('bus:location', s));
    } catch (e) {
      console.error('Socket room join failed:', e);
      socket.disconnect(true);
    }
  });

  startGpsMonitor(io);
  return io;
}

module.exports = { initSockets };