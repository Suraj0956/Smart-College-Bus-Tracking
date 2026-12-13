const prisma = require('../config/db');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const pick = require('../utils/pick');

const routeInclude = {
  routeStops: { orderBy: { sequence: 'asc' }, include: { stop: true } },
  _count: { select: { buses: true } },
};

async function checkStops(stopIds) {
  if (new Set(stopIds).size !== stopIds.length) {
    throw new ApiError(400, 'A stop can appear only once in a route');
  }
  const found = await prisma.stop.count({ where: { id: { in: stopIds } } });
  if (found !== stopIds.length) throw new ApiError(400, 'One or more stops do not exist');
}

exports.list = asyncHandler(async (req, res) => {
  const routes = await prisma.route.findMany({ include: routeInclude, orderBy: { name: 'asc' } });
  res.json({ routes });
});

exports.getOne = asyncHandler(async (req, res) => {
  const route = await prisma.route.findUnique({
    where: { id: Number(req.params.id) },
    include: routeInclude,
  });
  if (!route) throw new ApiError(404, 'Route not found');
  res.json({ route });
});

// Route (with ordered stops) for the logged-in student or driver.
exports.mine = asyncHandler(async (req, res) => {
  let routeId = null;
  let pickupStopId = null;

  if (req.user.role === 'STUDENT') {
    const s = await prisma.student.findUnique({
      where: { userId: req.user.id },
      include: { bus: true },
    });
    routeId = s && s.bus ? s.bus.routeId : null;
    pickupStopId = s ? s.pickupStopId : null;
  } else {
    const d = await prisma.driver.findUnique({ where: { userId: req.user.id }, include: { bus: true } });
    routeId = d && d.bus ? d.bus.routeId : null;
  }

  if (!routeId) return res.json({ route: null, pickupStopId });
  const route = await prisma.route.findUnique({
    where: { id: routeId },
    include: { routeStops: { orderBy: { sequence: 'asc' }, include: { stop: true } } },
  });
  res.json({ route, pickupStopId });
});

exports.create = asyncHandler(async (req, res) => {
  const { name, description, stopIds } = req.body;
  await checkStops(stopIds);
  const route = await prisma.route.create({
    data: {
      name,
      description: description || null,
      routeStops: { create: stopIds.map((stopId, i) => ({ stopId, sequence: i + 1 })) },
    },
    include: routeInclude,
  });
  res.status(201).json({ route });
});

exports.update = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const existing = await prisma.route.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, 'Route not found');

  const { stopIds } = req.body;
  if (stopIds) {
    await checkStops(stopIds);
    const active = await prisma.trip.findFirst({ where: { routeId: id, status: 'ACTIVE' } });
    if (active) throw new ApiError(409, 'Cannot change stops while a trip is active on this route');
  }

  await prisma.$transaction(async (tx) => {
    if (stopIds) {
      await tx.routeStop.deleteMany({ where: { routeId: id } });
      await tx.routeStop.createMany({
        data: stopIds.map((stopId, i) => ({ routeId: id, stopId, sequence: i + 1 })),
      });
      // Students whose pickup stop is no longer on this route lose that stop.
      await tx.student.updateMany({
        where: { bus: { routeId: id }, pickupStopId: { notIn: stopIds } },
        data: { pickupStopId: null },
      });
    }
    const data = pick(req.body, ['name', 'description']);
    if (Object.keys(data).length) await tx.route.update({ where: { id }, data });
  });

  const route = await prisma.route.findUnique({ where: { id }, include: routeInclude });
  res.json({ route });
});

exports.remove = asyncHandler(async (req, res) => {
  await prisma.route.delete({ where: { id: Number(req.params.id) } });
  res.json({ message: 'Route deleted' });
});