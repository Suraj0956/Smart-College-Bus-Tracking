const prisma = require('../config/db');
const cfg = require('../config/tracking');
const asyncHandler = require('../utils/asyncHandler');
const { liveSnapshots } = require('../services/trackingService');

// Current position of every bus the caller may see.
// Admin and manager: all active trips. Driver and student: their own bus only.
exports.snapshot = asyncHandler(async (req, res) => {
  const { role, id } = req.user;
  const where = { status: 'ACTIVE' };
  let scope = { all: true };

  if (role === 'STUDENT') {
    const s = await prisma.student.findUnique({ where: { userId: id } });
    if (!s || !s.busId) return res.json({ buses: [] });
    where.busId = s.busId;
    scope = { busId: s.busId };
  } else if (role === 'DRIVER') {
    const d = await prisma.driver.findUnique({ where: { userId: id }, include: { bus: true } });
    if (!d || !d.bus) return res.json({ buses: [] });
    where.driverId = d.id;
    scope = { busId: d.bus.id };
  }

  const trips = await prisma.trip.findMany({
    where,
    include: {
      bus: { select: { id: true, busNumber: true } },
      route: { select: { id: true, name: true } },
      driver: { select: { user: { select: { name: true, phone: true } } } },
    },
    orderBy: { startedAt: 'asc' },
  });

  const live = new Map(liveSnapshots(scope).map((s) => [s.tripId, s]));
  const now = Date.now();

  const buses = await Promise.all(
    trips.map(async (trip) => {
      const base = {
        tripId: trip.id,
        busId: trip.busId,
        busNumber: trip.bus.busNumber,
        routeId: trip.route.id,
        routeName: trip.route.name,
        isSimulated: trip.isSimulated,
        startedAt: trip.startedAt,
        driver: { name: trip.driver.user.name, phone: trip.driver.user.phone },
      };

      const snap = live.get(trip.id);
      if (snap && snap.payload) {
        let gpsStatus = snap.gpsStatus;
        if (gpsStatus === 'LIVE' && now - Date.parse(snap.lastUpdate) > cfg.staleAfterMs) gpsStatus = 'STALE';
        return { ...base, live: true, gpsStatus, lastUpdate: snap.lastUpdate, location: snap.payload };
      }

      // No live state in memory (for example after a server restart): use the last saved point.
      const last = await prisma.busLocation.findFirst({
        where: { tripId: trip.id },
        orderBy: { recordedAt: 'desc' },
      });
      if (!last) return { ...base, live: false, gpsStatus: 'NO_DATA', lastUpdate: null, location: null };
      return {
        ...base,
        live: false,
        gpsStatus: now - last.recordedAt.getTime() > cfg.staleAfterMs ? 'STALE' : 'LIVE',
        lastUpdate: last.recordedAt.toISOString(),
        location: {
          latitude: last.latitude,
          longitude: last.longitude,
          speedKmh: last.speedKmh,
          heading: last.heading,
          accuracy: last.accuracy,
          source: last.source,
          recordedAt: last.recordedAt.toISOString(),
        },
      };
    })
  );

  res.json({ buses });
});