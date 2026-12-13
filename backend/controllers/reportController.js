const prisma = require('../config/db');
const cfg = require('../config/tracking');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { liveSnapshots } = require('../services/trackingService');

const MAX_RANGE_DAYS = 92;
const round = (n, d = 1) => Math.round(n * 10 ** d) / 10 ** d;
const avg = (arr) => (arr.length ? round(arr.reduce((a, b) => a + b, 0) / arr.length, 1) : null);
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const dayKey = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Dates are interpreted in the server's local time zone.
function parseRange(query, defaultDays) {
  const parse = (s) => {
    const [y, m, d] = s.split('-').map(Number);
    return new Date(y, m - 1, d);
  };
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const to = query.to ? parse(query.to) : today;
  const from = query.from ? parse(query.from) : addDays(to, -(defaultDays - 1));
  if (from > to) throw new ApiError(400, '"from" must not be after "to"');
  const days = Math.round((to - from) / 86400000) + 1;
  if (days > MAX_RANGE_DAYS) throw new ApiError(400, `Date range cannot exceed ${MAX_RANGE_DAYS} days`);
  return { from, to, end: addDays(to, 1), days };
}

// ---- Daily distance (per day, per bus). Simulated distance is reported separately. ----
exports.dailyDistance = asyncHandler(async (req, res) => {
  const { from, to, end, days } = parseRange(req.query, 7);
  const trips = await prisma.trip.findMany({
    where: { startedAt: { gte: from, lt: end } },
    select: {
      startedAt: true,
      distanceKm: true,
      isSimulated: true,
      busId: true,
      bus: { select: { busNumber: true } },
    },
  });

  const byDay = new Map();
  for (let i = 0; i < days; i++) {
    const date = dayKey(addDays(from, i));
    byDay.set(date, { date, trips: 0, distanceKm: 0, simulatedKm: 0, buses: new Map() });
  }
  for (const t of trips) {
    const day = byDay.get(dayKey(t.startedAt));
    if (!day) continue;
    day.trips += 1;
    day.distanceKm += t.distanceKm;
    if (t.isSimulated) day.simulatedKm += t.distanceKm;
    const b = day.buses.get(t.busId) || { busId: t.busId, busNumber: t.bus.busNumber, trips: 0, distanceKm: 0 };
    b.trips += 1;
    b.distanceKm += t.distanceKm;
    day.buses.set(t.busId, b);
  }

  const out = [...byDay.values()].map((d) => ({
    date: d.date,
    trips: d.trips,
    distanceKm: round(d.distanceKm, 2),
    simulatedKm: round(d.simulatedKm, 2),
    buses: [...d.buses.values()].map((b) => ({ ...b, distanceKm: round(b.distanceKm, 2) })),
  }));

  res.json({
    from: dayKey(from),
    to: dayKey(to),
    totalTrips: out.reduce((a, d) => a + d.trips, 0),
    totalDistanceKm: round(out.reduce((a, d) => a + d.distanceKm, 0), 2),
    days: out,
  });
});

// ---- Bus utilization: seat occupancy plus how much each bus was used ----
exports.busUtilization = asyncHandler(async (req, res) => {
  const { from, to, end } = parseRange(req.query, 30);
  const [buses, trips] = await Promise.all([
    prisma.bus.findMany({
      include: { route: { select: { name: true } }, _count: { select: { students: true } } },
      orderBy: { busNumber: 'asc' },
    }),
    prisma.trip.findMany({
      where: { startedAt: { gte: from, lt: end } },
      select: { busId: true, startedAt: true, endedAt: true, distanceKm: true },
    }),
  ]);

  const now = Date.now();
  const rows = buses.map((bus) => {
    const mine = trips.filter((t) => t.busId === bus.id);
    const hours = mine.reduce((a, t) => a + ((t.endedAt ? t.endedAt.getTime() : now) - t.startedAt.getTime()) / 3600000, 0);
    return {
      busId: bus.id,
      busNumber: bus.busNumber,
      status: bus.status,
      routeName: bus.route ? bus.route.name : null,
      capacity: bus.capacity,
      studentsAssigned: bus._count.students,
      seatUtilizationPct: round((bus._count.students / bus.capacity) * 100, 1),
      tripsInRange: mine.length,
      activeDays: new Set(mine.map((t) => dayKey(t.startedAt))).size,
      distanceKm: round(mine.reduce((a, t) => a + t.distanceKm, 0), 2),
      hoursOperated: round(hours, 2),
    };
  });
  res.json({ from: dayKey(from), to: dayKey(to), buses: rows });
});

// ---- Route performance ----
exports.routePerformance = asyncHandler(async (req, res) => {
  const { from, to, end } = parseRange(req.query, 30);
  const routes = await prisma.route.findMany({
    include: { routeStops: { orderBy: { sequence: 'asc' }, select: { scheduledOffsetMin: true } } },
    orderBy: { name: 'asc' },
  });
  const trips = await prisma.trip.findMany({
    where: { startedAt: { gte: from, lt: end } },
    select: {
      id: true, routeId: true, status: true, isSimulated: true,
      startedAt: true, endedAt: true, distanceKm: true, maxSpeedKmh: true,
    },
  });

  // One notification per event reaches the driver, so counting those counts events once.
  const events = await prisma.notification.findMany({
    where: {
      tripId: { in: trips.map((t) => t.id) },
      type: { in: ['OVERSPEED', 'ROUTE_DEVIATION'] },
      user: { role: 'DRIVER' },
    },
    select: { tripId: true, type: true },
  });
  const routeOfTrip = new Map(trips.map((t) => [t.id, t.routeId]));

  const rows = routes.map((route) => {
    const mine = trips.filter((t) => t.routeId === route.id);
    const done = mine.filter((t) => t.status === 'COMPLETED' && t.endedAt);
    const last = route.routeStops[route.routeStops.length - 1];
    const ev = events.filter((e) => routeOfTrip.get(e.tripId) === route.id);
    return {
      routeId: route.id,
      name: route.name,
      stopCount: route.routeStops.length,
      scheduledDurationMin: last ? last.scheduledOffsetMin : null,
      tripsInRange: mine.length,
      completedTrips: done.length,
      simulatedTrips: mine.filter((t) => t.isSimulated).length,
      avgDurationMin: avg(done.map((t) => (t.endedAt - t.startedAt) / 60000)),
      avgDistanceKm: avg(done.map((t) => t.distanceKm)),
      avgMaxSpeedKmh: avg(done.map((t) => t.maxSpeedKmh)),
      overspeedEvents: ev.filter((e) => e.type === 'OVERSPEED').length,
      deviationEvents: ev.filter((e) => e.type === 'ROUTE_DEVIATION').length,
    };
  });
  res.json({ from: dayKey(from), to: dayKey(to), routes: rows });
});

// ---- Delayed buses (estimated) ----
// Projected delay = estimated arrival at the final stop minus (trip start + that stop's scheduled offset).
exports.delayed = asyncHandler(async (req, res) => {
  const trips = await prisma.trip.findMany({
    where: { status: 'ACTIVE' },
    include: {
      bus: { select: { id: true, busNumber: true } },
      route: { select: { id: true, name: true } },
      driver: { select: { user: { select: { name: true, phone: true } } } },
    },
    orderBy: { startedAt: 'asc' },
  });

  const routeStops = await prisma.routeStop.findMany({
    where: { routeId: { in: [...new Set(trips.map((t) => t.routeId))] } },
    include: { stop: { select: { name: true } } },
    orderBy: { sequence: 'asc' },
  });
  const finalStop = new Map();
  for (const rs of routeStops) finalStop.set(rs.routeId, rs); // ascending order, so the last one wins

  const live = new Map(liveSnapshots({ all: true }).map((s) => [s.tripId, s]));
  const now = Date.now();

  const rows = trips.map((trip) => {
    const dest = finalStop.get(trip.routeId);
    const row = {
      tripId: trip.id,
      busId: trip.busId,
      busNumber: trip.bus.busNumber,
      routeName: trip.route.name,
      driverName: trip.driver.user.name,
      driverPhone: trip.driver.user.phone,
      isSimulated: trip.isSimulated,
      startedAt: trip.startedAt,
      destination: dest ? dest.stop.name : null,
      scheduledArrival: null,
      estimatedArrival: null,
      delayMin: null,
      delayed: false,
      gpsStatus: 'NO_DATA',
      lastUpdate: null,
      estimated: true,
    };

    const snap = live.get(trip.id);
    if (!snap || !snap.payload) return row;
    row.lastUpdate = snap.lastUpdate;
    row.gpsStatus = snap.gpsStatus;
    if (row.gpsStatus === 'LIVE' && now - Date.parse(snap.lastUpdate) > cfg.staleAfterMs) row.gpsStatus = 'STALE';

    const eta = dest ? snap.payload.etas.find((e) => e.stopId === dest.stopId) : null;
    if (!eta || eta.passed || eta.etaMin == null || dest.scheduledOffsetMin == null) return row;

    const scheduled = trip.startedAt.getTime() + dest.scheduledOffsetMin * 60000;
    const estimated = now + eta.etaMin * 60000;
    row.scheduledArrival = new Date(scheduled).toISOString();
    row.estimatedArrival = new Date(estimated).toISOString();
    row.delayMin = Math.round((estimated - scheduled) / 60000);
    row.delayed = row.delayMin > cfg.delayThresholdMin;
    return row;
  });

  rows.sort((a, b) => Number(b.delayed) - Number(a.delayed) || (b.delayMin ?? -9999) - (a.delayMin ?? -9999));

  res.json({
    thresholdMin: cfg.delayThresholdMin,
    summary: {
      activeTrips: rows.length,
      delayed: rows.filter((r) => r.delayed).length,
      gpsProblems: rows.filter((r) => r.gpsStatus !== 'LIVE').length,
    },
    buses: rows,
  });
});

// ---- Today's transport statistics ----
exports.today = asyncHandler(async (req, res) => {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const since = { gte: start };

  const [tripsStarted, tripsCompleted, activeNow, dist, sosToday, sosOpen, overspeedEvents, deviationEvents] =
    await Promise.all([
      prisma.trip.count({ where: { startedAt: since } }),
      prisma.trip.count({ where: { startedAt: since, status: 'COMPLETED' } }),
      prisma.trip.count({ where: { status: 'ACTIVE' } }),
      prisma.trip.aggregate({ _sum: { distanceKm: true }, where: { startedAt: since } }),
      prisma.emergencyAlert.count({ where: { createdAt: since } }),
      prisma.emergencyAlert.count({ where: { status: 'OPEN' } }),
      prisma.notification.count({ where: { type: 'OVERSPEED', createdAt: since, user: { role: 'DRIVER' } } }),
      prisma.notification.count({ where: { type: 'ROUTE_DEVIATION', createdAt: since, user: { role: 'DRIVER' } } }),
    ]);

  res.json({
    date: dayKey(start),
    tripsStarted,
    tripsCompleted,
    activeNow,
    distanceKm: round(dist._sum.distanceKm || 0, 2),
    sosToday,
    sosOpen,
    overspeedEvents,
    deviationEvents,
  });
});