const prisma = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const { tripInclude, startTrip, endTrip } = require('../services/tripService');
const { flushTrip } = require('../services/trackingService');
const { getIo } = require('../sockets/io');

exports.start = asyncHandler(async (req, res) => {
  const trip = await startTrip(req.user.id, req.body.isSimulated === true);
  const io = getIo();
  if (io) io.to(`bus:${trip.busId}`).to('admin:all').emit('trip:started', { trip });
  res.status(201).json({ trip });
});

exports.end = asyncHandler(async (req, res) => {
  const trip = await endTrip(req.user.id);
  await flushTrip(trip.id);
  const io = getIo();
  if (io) {
    io.to(`bus:${trip.busId}`).to('admin:all').emit('trip:ended', { tripId: trip.id, busId: trip.busId });
  }
  res.json({ trip });
});

exports.active = asyncHandler(async (req, res) => {
  const { role, id } = req.user;
  const include = { ...tripInclude, locations: { orderBy: { recordedAt: 'desc' }, take: 1 } };

  if (role === 'DRIVER') {
    const driver = await prisma.driver.findUnique({ where: { userId: id } });
    const trip = driver
      ? await prisma.trip.findFirst({ where: { driverId: driver.id, status: 'ACTIVE' }, include })
      : null;
    return res.json({ trip });
  }

  if (role === 'STUDENT') {
    const student = await prisma.student.findUnique({ where: { userId: id } });
    const trip =
      student && student.busId
        ? await prisma.trip.findFirst({ where: { busId: student.busId, status: 'ACTIVE' }, include })
        : null;
    return res.json({ trip });
  }

  const trips = await prisma.trip.findMany({ where: { status: 'ACTIVE' }, include });
  res.json({ trips });
});

exports.history = asyncHandler(async (req, res) => {
  const { role, id } = req.user;
  const where = {};

  if (role === 'DRIVER') {
    const driver = await prisma.driver.findUnique({ where: { userId: id } });
    where.driverId = driver ? driver.id : -1;
  } else if (role === 'STUDENT') {
    const student = await prisma.student.findUnique({ where: { userId: id } });
    where.busId = student && student.busId ? student.busId : -1;
  } else if (req.query.busId) {
    where.busId = Number(req.query.busId);
  }
  if (['ACTIVE', 'COMPLETED', 'CANCELLED'].includes(req.query.status)) where.status = req.query.status;

  const limit = Math.min(parseInt(req.query.limit, 10) || 50, 200);
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);

  const [trips, total] = await Promise.all([
    prisma.trip.findMany({
      where,
      include: tripInclude,
      orderBy: { startedAt: 'desc' },
      take: limit,
      skip: (page - 1) * limit,
    }),
    prisma.trip.count({ where }),
  ]);
  res.json({ trips, total, page, limit });
});