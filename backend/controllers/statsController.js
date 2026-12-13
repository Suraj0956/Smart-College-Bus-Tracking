const prisma = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');

exports.overview = asyncHandler(async (req, res) => {
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const [buses, drivers, students, routes, stops, activeTrips, tripsToday, openAlerts] = await Promise.all([
    prisma.bus.count(),
    prisma.driver.count(),
    prisma.student.count(),
    prisma.route.count(),
    prisma.stop.count(),
    prisma.trip.count({ where: { status: 'ACTIVE' } }),
    prisma.trip.count({ where: { startedAt: { gte: startOfToday } } }),
    prisma.emergencyAlert.count({ where: { status: 'OPEN' } }),
  ]);

  res.json({ stats: { buses, drivers, students, routes, stops, activeTrips, tripsToday, openAlerts } });
});