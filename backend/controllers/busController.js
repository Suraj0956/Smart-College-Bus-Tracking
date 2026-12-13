const prisma = require('../config/db');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const pick = require('../utils/pick');

const busInclude = {
  route: { select: { id: true, name: true } },
  driver: { include: { user: { select: { id: true, name: true, phone: true, email: true } } } },
  _count: { select: { students: true } },
};

async function checkRefs(data, busId) {
  if (data.routeId != null) {
    const route = await prisma.route.findUnique({ where: { id: data.routeId } });
    if (!route) throw new ApiError(400, 'Route not found');
  }
  if (data.driverId != null) {
    const driver = await prisma.driver.findUnique({ where: { id: data.driverId } });
    if (!driver) throw new ApiError(400, 'Driver not found');
    const other = await prisma.bus.findFirst({
      where: { driverId: data.driverId, ...(busId ? { NOT: { id: busId } } : {}) },
    });
    if (other) throw new ApiError(409, `Driver is already assigned to ${other.busNumber}`);
  }
}

exports.list = asyncHandler(async (req, res) => {
  const buses = await prisma.bus.findMany({ include: busInclude, orderBy: { busNumber: 'asc' } });
  res.json({ buses });
});

exports.getOne = asyncHandler(async (req, res) => {
  const bus = await prisma.bus.findUnique({ where: { id: Number(req.params.id) }, include: busInclude });
  if (!bus) throw new ApiError(404, 'Bus not found');
  res.json({ bus });
});

exports.create = asyncHandler(async (req, res) => {
  const data = pick(req.body, ['busNumber', 'registrationNo', 'capacity', 'status', 'routeId', 'driverId']);
  await checkRefs(data, null);
  const bus = await prisma.bus.create({ data, include: busInclude });
  res.status(201).json({ bus });
});

exports.update = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const existing = await prisma.bus.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, 'Bus not found');

  const data = pick(req.body, ['busNumber', 'registrationNo', 'capacity', 'status', 'routeId', 'driverId']);
  await checkRefs(data, id);

  const routeChanged = 'routeId' in data && data.routeId !== existing.routeId;
  const driverChanged = 'driverId' in data && data.driverId !== existing.driverId;
  if (routeChanged || driverChanged) {
    const active = await prisma.trip.findFirst({ where: { busId: id, status: 'ACTIVE' } });
    if (active) throw new ApiError(409, "End the active trip before changing this bus's route or driver");
  }

  if (data.capacity !== undefined) {
    const count = await prisma.student.count({ where: { busId: id } });
    if (data.capacity < count) {
      throw new ApiError(409, `Capacity cannot be below the ${count} students already assigned`);
    }
  }

  const bus = await prisma.$transaction(async (tx) => {
    if (routeChanged) {
      // Clear pickup stops that are not on the new route.
      const stopIds = data.routeId
        ? (await tx.routeStop.findMany({ where: { routeId: data.routeId }, select: { stopId: true } })).map(
            (r) => r.stopId
          )
        : [];
      await tx.student.updateMany({
        where: { busId: id, pickupStopId: { notIn: stopIds } },
        data: { pickupStopId: null },
      });
    }
    return tx.bus.update({ where: { id }, data, include: busInclude });
  });
  res.json({ bus });
});

exports.remove = asyncHandler(async (req, res) => {
  await prisma.bus.delete({ where: { id: Number(req.params.id) } });
  res.json({ message: 'Bus deleted' });
});