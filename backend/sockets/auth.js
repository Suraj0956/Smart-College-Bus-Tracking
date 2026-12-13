const jwt = require('jsonwebtoken');
const prisma = require('../config/db');
const { jwtSecret } = require('../config/env');

// Runs once per connection. The token comes from the handshake, never from the URL.
module.exports = async (socket, next) => {
  try {
    const token = socket.handshake.auth && socket.handshake.auth.token;
    if (!token) return next(new Error('Authentication required'));

    const payload = jwt.verify(token, jwtSecret);
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, name: true, role: true, isActive: true },
    });
    if (!user || !user.isActive) return next(new Error('Account not found or disabled'));

    socket.data.user = user;
    next();
  } catch (e) {
    next(new Error('Invalid or expired token'));
  }
};