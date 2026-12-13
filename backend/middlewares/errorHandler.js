const { Prisma } = require('@prisma/client');
const { nodeEnv } = require('../config/env');

function notFound(req, res) {
  res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
}

function errorHandler(err, req, res, next) {
  let status = err.statusCode || 500;
  let message = err.message || 'Internal server error';
  let details = err.details;

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      status = 409;
      message = `Already exists: ${(err.meta && err.meta.target) || 'unique field'}`;
    } else if (err.code === 'P2025') {
      status = 404;
      message = 'Record not found';
    } else if (err.code === 'P2003') {
      status = 409;
      message = 'Operation blocked by related records';
    }
  }

  if (status >= 500) {
    console.error(err);
    if (nodeEnv === 'production') message = 'Internal server error';
  }

  res.status(status).json({ message, ...(details ? { details } : {}) });
}

module.exports = { notFound, errorHandler };