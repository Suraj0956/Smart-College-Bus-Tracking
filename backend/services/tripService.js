const prisma = require('../config/db');
const ApiError = require('../utils/ApiError');

const tripInclude = {
  bus: { select: { id: true, busNumber: true, registrationNo: true } },
  route: { select: { id: true, name: true } },
  driver: { select: { id: true, user: { select: { name: true, phone: true } } } },
};

async function getDriver(userId) {
  const driver = await prisma.driver.findUnique({ where: { userId }, include: { bus: true } });
  if (!driver) throw new ApiError(403, 'Driver profile not found');
  return driver;
}

async function startTrip(userId, isSimulated = false) {
  const driver = await getDriver(userId);
  const bus = driver.bus;
  if (!bus) throw new ApiError(400, 'No bus is assigned to you');
  if (bus.status !== 'ACTIVE') throw new ApiError(409, `${bus.busNumber} is not in service`);
  if (!bus.routeId) throw new ApiError(400, 'Your bus has no route assigned');

  return prisma.$transaction(async (tx) => {
    const existing = await tx.trip.findFirst({
      where: { status: 'ACTIVE', OR: [{ busId: bus.id }, { driverId: driver.id }] },
    });
    if (existing) throw new ApiError(409, 'A trip is already active for this bus or driver');

    const trip = await tx.trip.create({
      data: { busId: bus.id, driverId: driver.id, routeId: bus.routeId, isSimulated: !!isSimulated },
      include: tripInclude,
    });

    const students = await tx.student.findMany({ where: { busId: bus.id }, select: { userId: true } });
    if (students.length) {
      await tx.notification.createMany({
        data: students.map((s) => ({
          userId: s.userId,
          tripId: trip.id,
          type: 'TRIP_STARTED',
          title: `${bus.busNumber} has started its trip`,
          message: isSimulated
            ? 'This is a demo trip using simulated GPS.'
            : 'Open the app to track your bus live.',
        })),
      });
    }
    return trip;
  });
}

async function endTrip(userId) {
  const driver = await getDriver(userId);
  const trip = await prisma.trip.findFirst({ where: { driverId: driver.id, status: 'ACTIVE' } });
  if (!trip) throw new ApiError(404, 'You have no active trip to end');

  return prisma.$transaction(async (tx) => {
    const ended = await tx.trip.update({
      where: { id: trip.id },
      data: { status: 'COMPLETED', endedAt: new Date() },
      include: tripInclude,
    });
    const students = await tx.student.findMany({ where: { busId: trip.busId }, select: { userId: true } });
    if (students.length) {
      await tx.notification.createMany({
        data: students.map((s) => ({
          userId: s.userId,
          tripId: trip.id,
          type: 'TRIP_ENDED',
          title: `${ended.bus.busNumber} has completed its trip`,
          message: 'Live tracking has stopped.',
        })),
      });
    }
    return ended;
  });
}

module.exports = { tripInclude, startTrip, endTrip, getDriver };