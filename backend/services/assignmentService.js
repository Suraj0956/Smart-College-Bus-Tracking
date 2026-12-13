const prisma = require('../config/db');
const ApiError = require('../utils/ApiError');

// Checks the final (bus, pickup stop) combination for a student.
async function validateStudentAssignment({ busId, pickupStopId, studentId }) {
  if (busId == null) {
    if (pickupStopId != null) throw new ApiError(400, 'Assign a bus before assigning a pickup stop');
    return;
  }

  const bus = await prisma.bus.findUnique({ where: { id: busId } });
  if (!bus) throw new ApiError(400, 'Bus not found');

  const count = await prisma.student.count({
    where: { busId, ...(studentId ? { NOT: { id: studentId } } : {}) },
  });
  if (count >= bus.capacity) throw new ApiError(409, `${bus.busNumber} is full (capacity ${bus.capacity})`);

  if (pickupStopId != null) {
    if (!bus.routeId) throw new ApiError(400, 'This bus has no route, so it has no stops');
    const rs = await prisma.routeStop.findUnique({
      where: { routeId_stopId: { routeId: bus.routeId, stopId: pickupStopId } },
    });
    if (!rs) throw new ApiError(400, "Pickup stop is not on this bus's route");
  }
}

module.exports = { validateStudentAssignment };