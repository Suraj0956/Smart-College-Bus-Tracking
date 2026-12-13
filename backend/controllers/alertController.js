const prisma = require('../config/db');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { getIo } = require('../sockets/io');

const alertInclude = {
  bus: { select: { id: true, busNumber: true } },
  driver: { select: { id: true, user: { select: { name: true, phone: true } } } },
  resolvedBy: { select: { id: true, name: true } },
};

exports.list = asyncHandler(async (req, res) => {
  const where = {};
  if (req.query.status) where.status = req.query.status;

  const [alerts, openCount] = await Promise.all([
    prisma.emergencyAlert.findMany({
      where,
      include: alertInclude,
      orderBy: { createdAt: 'desc' },
      take: 100,
    }),
    prisma.emergencyAlert.count({ where: { status: 'OPEN' } }),
  ]);
  res.json({ alerts, openCount });
});

// Moves an alert to a new status only from the allowed current statuses.
async function transition(req, res, allowedFrom, to, extra = {}) {
  const id = Number(req.params.id);
  const result = await prisma.emergencyAlert.updateMany({
    where: { id, status: { in: allowedFrom } },
    data: { status: to, ...extra },
  });
  if (result.count === 0) {
    const existing = await prisma.emergencyAlert.findUnique({ where: { id }, select: { status: true } });
    if (!existing) throw new ApiError(404, 'Alert not found');
    throw new ApiError(409, `Alert is already ${existing.status}`);
  }
  const alert = await prisma.emergencyAlert.findUnique({ where: { id }, include: alertInclude });
  const io = getIo();
  if (io) io.to('admin:all').emit('sos:updated', { alert });
  res.json({ alert });
}

exports.acknowledge = asyncHandler((req, res) => transition(req, res, ['OPEN'], 'ACKNOWLEDGED'));

exports.resolve = asyncHandler((req, res) =>
  transition(req, res, ['OPEN', 'ACKNOWLEDGED'], 'RESOLVED', {
    resolvedAt: new Date(),
    resolvedById: req.user.id,
  })
);