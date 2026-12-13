const prisma = require('../config/db');
const cfg = require('../config/tracking');
const ApiError = require('../utils/ApiError');
const { haversineKm, cumulativeKm, projectOnPolyline } = require('../utils/geo');

// In-memory live state per active trip (position, speeds, which alerts were already sent).
// The database holds the permanent record; this only avoids repeated queries and repeated alerts.
const states = new Map();

const round = (n, d = 1) => Math.round(n * 10 ** d) / 10 ** d;
const toBusRoom = (io, busId) => io.to(`bus:${busId}`).to('admin:all');

async function loadState(trip, driverUserId) {
  const existing = states.get(trip.id);
  if (existing) return existing;

  const routeStops = await prisma.routeStop.findMany({
    where: { routeId: trip.routeId },
    orderBy: { sequence: 'asc' },
    include: { stop: true },
  });
  const points = routeStops.map((rs) => ({ latitude: rs.stop.latitude, longitude: rs.stop.longitude }));
  const cum = cumulativeKm(points);

  const state = {
    tripId: trip.id,
    busId: trip.busId,
    busNumber: trip.bus.busNumber,
    driverUserId,
    isSimulated: trip.isSimulated,
    points,
    cum,
    stops: routeStops.map((rs, i) => ({
      stopId: rs.stopId,
      name: rs.stop.name,
      sequence: rs.sequence,
      latitude: rs.stop.latitude,
      longitude: rs.stop.longitude,
      radiusM: rs.stop.radiusM,
      cumKm: cum[i],
    })),
    last: null,
    lastAt: 0,
    status: null, // LIVE or STALE
    recentSpeeds: [],
    inside: new Set(),
    notified: new Set(),
    deviationCount: 0,
    lastOverspeedAt: 0,
    lastDeviationAt: 0,
    updateCount: 0,
    distanceKm: trip.distanceKm,
    maxSpeedKmh: trip.maxSpeedKmh,
    lastPayload: null,
  };
  states.set(trip.id, state);
  return state;
}

async function notifyStaff(io, { tripId, driverUserId, type, title, message }) {
  const staff = await prisma.user.findMany({
    where: { role: { in: ['ADMIN', 'MANAGER'] }, isActive: true },
    select: { id: true },
  });
  const ids = staff.map((s) => s.id);
  if (driverUserId) ids.push(driverUserId);

  const rows = await prisma.$transaction(
    ids.map((userId) =>
      prisma.notification.create({ data: { userId, tripId: tripId ?? null, type, title, message } })
    )
  );
  rows.forEach((r) => io.to(`user:${r.userId}`).emit('notification:new', r));
}

// Notifies students whose pickup stop is stopId. Never creates the same notification twice for a trip.
async function notifyStudents(io, st, stopId, type, title, message) {
  const students = await prisma.student.findMany({
    where: { busId: st.busId, pickupStopId: stopId },
    select: { userId: true },
  });
  const userIds = students.map((s) => s.userId);
  if (!userIds.length) return;

  const existing = await prisma.notification.findMany({
    where: { tripId: st.tripId, stopId, type, userId: { in: userIds } },
    select: { userId: true },
  });
  const have = new Set(existing.map((e) => e.userId));
  const fresh = userIds.filter((id) => !have.has(id));
  if (!fresh.length) return;

  await prisma.notification.createMany({
    data: fresh.map((userId) => ({ userId, tripId: st.tripId, stopId, type, title, message })),
    skipDuplicates: true, // backed by the unique (tripId, userId, stopId, type) rule
  });
  const rows = await prisma.notification.findMany({
    where: { tripId: st.tripId, stopId, type, userId: { in: fresh } },
  });
  rows.forEach((r) => io.to(`user:${r.userId}`).emit('notification:new', r));
}

async function processLocation(io, user, input) {
  const trip = await prisma.trip.findFirst({
    where: { status: 'ACTIVE', driver: { userId: user.id } },
    include: { bus: { select: { id: true, busNumber: true } } },
  });
  if (!trip) throw new ApiError(409, 'No active trip. Start a trip before sending location.');

  const st = await loadState(trip, user.id);
  const now = Date.now();
  if (now - st.lastAt < cfg.minUpdateIntervalMs) return { skipped: true };
  st.lastAt = now;

  const { latitude, longitude } = input;
  // The server decides the source from the trip, so a client cannot pass simulated data off as real GPS.
  const source = trip.isSimulated ? 'SIMULATED' : 'GPS';

  // Speed: use the reported value, otherwise compute it from the previous point.
  let speedKmh = input.speedKmh;
  if (speedKmh == null && st.last) {
    const hours = (now - st.last.at) / 3600000;
    if (hours > 0) speedKmh = haversineKm(st.last.lat, st.last.lon, latitude, longitude) / hours;
  }
  if (speedKmh != null && speedKmh > 250) speedKmh = null; // treat as a GPS glitch
  if (speedKmh != null) speedKmh = round(speedKmh, 1);

  // Trip distance and max speed
  if (st.last) {
    const d = haversineKm(st.last.lat, st.last.lon, latitude, longitude);
    if (d < cfg.maxJumpKm) st.distanceKm += d;
  }
  if (speedKmh != null && speedKmh > st.maxSpeedKmh) st.maxSpeedKmh = speedKmh;
  st.last = { lat: latitude, lon: longitude, at: now };
  st.updateCount += 1;

  await prisma.busLocation.create({
    data: {
      tripId: trip.id,
      busId: trip.busId,
      latitude,
      longitude,
      speedKmh,
      heading: input.heading,
      accuracy: input.accuracy,
      source,
      recordedAt: new Date(now),
    },
  });
  if (st.updateCount % 10 === 0) {
    await prisma.trip.update({
      where: { id: trip.id },
      data: { distanceKm: round(st.distanceKm, 3), maxSpeedKmh: st.maxSpeedKmh },
    });
  }

  // Route-based distance and ETA (estimated, measured along the route line)
  const proj = projectOnPolyline(st.points, st.cum, latitude, longitude);
  if (speedKmh != null && speedKmh >= cfg.minSpeedForEtaKmh) {
    st.recentSpeeds.push(speedKmh);
    if (st.recentSpeeds.length > cfg.speedSampleSize) st.recentSpeeds.shift();
  }
  const avgSpeed = st.recentSpeeds.length
    ? st.recentSpeeds.reduce((a, b) => a + b, 0) / st.recentSpeeds.length
    : cfg.defaultSpeedKmh;

  const etas = st.stops.map((s) => {
    const remaining = s.cumKm - proj.alongKm;
    const passed = remaining < -0.05;
    const distanceKm = passed ? 0 : remaining + proj.offKm; // plus the detour back to the route
    return {
      stopId: s.stopId,
      name: s.name,
      sequence: s.sequence,
      passed,
      distanceKm: round(distanceKm, 2),
      etaMin: passed ? null : Math.round((distanceKm / avgSpeed) * 60),
    };
  });

  const offRouteM = Math.round(proj.offKm * 1000);
  const onRoute = offRouteM <= cfg.deviationThresholdM;

  const payload = {
    tripId: trip.id,
    busId: trip.busId,
    busNumber: trip.bus.busNumber,
    latitude,
    longitude,
    speedKmh,
    heading: input.heading,
    accuracy: input.accuracy,
    source,
    isSimulated: trip.isSimulated,
    recordedAt: new Date(now).toISOString(),
    onRoute,
    offRouteM,
    avgSpeedKmh: round(avgSpeed, 1),
    etas,
  };
  st.lastPayload = payload;

  if (st.status !== 'LIVE') {
    st.status = 'LIVE';
    toBusRoom(io, trip.busId).emit('gps:status', {
      tripId: trip.id,
      busId: trip.busId,
      status: 'LIVE',
      lastUpdate: payload.recordedAt,
    });
  }
  toBusRoom(io, trip.busId).emit('bus:location', payload);

  // Approaching: once per stop per trip
  for (const e of etas) {
    if (e.passed) continue;
    const key = `APPROACHING:${e.stopId}`;
    if (st.notified.has(key)) continue;
    if (e.etaMin <= cfg.approachEtaMin || e.distanceKm <= cfg.approachDistanceKm) {
      st.notified.add(key);
      await notifyStudents(
        io, st, e.stopId, 'APPROACHING',
        `${st.busNumber} is approaching ${e.name}`,
        `About ${Math.max(e.etaMin, 1)} min away (${e.distanceKm} km by route). Estimated.`
      );
    }
  }

  // Geofence: enter and leave each stop's radius
  for (const s of st.stops) {
    const distM = haversineKm(latitude, longitude, s.latitude, s.longitude) * 1000;
    if (distM <= s.radiusM) {
      if (!st.inside.has(s.stopId)) {
        st.inside.add(s.stopId);
        toBusRoom(io, trip.busId).emit('geofence:enter', {
          tripId: trip.id,
          busId: trip.busId,
          stopId: s.stopId,
          stopName: s.name,
        });
        const key = `ARRIVED:${s.stopId}`;
        if (!st.notified.has(key)) {
          st.notified.add(key);
          await notifyStudents(
            io, st, s.stopId, 'ARRIVED',
            `${st.busNumber} has reached ${s.name}`,
            'The bus is at your stop now.'
          );
        }
      }
    } else if (distM > s.radiusM * 1.3) {
      st.inside.delete(s.stopId); // hysteresis avoids flicker at the edge
    }
  }

  // Overspeed
  if (speedKmh != null && speedKmh > cfg.speedLimitKmh && now - st.lastOverspeedAt > cfg.overspeedCooldownMs) {
    st.lastOverspeedAt = now;
    const alert = {
      tripId: trip.id,
      busId: trip.busId,
      busNumber: st.busNumber,
      speedKmh,
      limitKmh: cfg.speedLimitKmh,
      latitude,
      longitude,
    };
    io.to('admin:all').to(`user:${user.id}`).emit('alert:overspeed', alert);
    await notifyStaff(io, {
      tripId: trip.id,
      driverUserId: user.id,
      type: 'OVERSPEED',
      title: `${st.busNumber} is overspeeding`,
      message: `Speed ${speedKmh} km/h exceeds the ${cfg.speedLimitKmh} km/h limit.`,
    });
  }

  // Route deviation
  st.deviationCount = onRoute ? 0 : st.deviationCount + 1;
  if (
    st.deviationCount >= cfg.deviationConsecutive &&
    now - st.lastDeviationAt > cfg.deviationCooldownMs
  ) {
    st.lastDeviationAt = now;
    io.to('admin:all').to(`user:${user.id}`).emit('alert:deviation', {
      tripId: trip.id,
      busId: trip.busId,
      busNumber: st.busNumber,
      offRouteM,
      latitude,
      longitude,
    });
    await notifyStaff(io, {
      tripId: trip.id,
      driverUserId: user.id,
      type: 'ROUTE_DEVIATION',
      title: `${st.busNumber} is off its route`,
      message: `About ${offRouteM} m away from the planned route.`,
    });
  }

  return { source, speedKmh, onRoute, recordedAt: payload.recordedAt };
}

async function sendSos(io, user, input) {
  const driver = await prisma.driver.findUnique({ where: { userId: user.id }, include: { bus: true } });
  if (!driver || !driver.bus) throw new ApiError(400, 'No bus is assigned to you');

  // A repeated press within 30 s returns the existing alert instead of flooding staff.
  const recent = await prisma.emergencyAlert.findFirst({
    where: { driverId: driver.id, status: 'OPEN', createdAt: { gte: new Date(Date.now() - 30000) } },
    orderBy: { createdAt: 'desc' },
  });
  if (recent) return { alert: recent, deduped: true };

  const trip = await prisma.trip.findFirst({ where: { driverId: driver.id, status: 'ACTIVE' } });
  const st = trip ? states.get(trip.id) : null;
  const latitude = input.latitude ?? (st && st.last ? st.last.lat : null);
  const longitude = input.longitude ?? (st && st.last ? st.last.lon : null);

  const alert = await prisma.emergencyAlert.create({
    data: {
      driverId: driver.id,
      busId: driver.bus.id,
      tripId: trip ? trip.id : null,
      latitude,
      longitude,
      message: input.message || null,
    },
  });

  io.to('admin:all').emit('sos:alert', { alert, busNumber: driver.bus.busNumber, driverName: user.name });
  await notifyStaff(io, {
    tripId: trip ? trip.id : null,
    type: 'SOS',
    title: `SOS from ${driver.bus.busNumber}`,
    message: `${user.name} sent an emergency alert${input.message ? `: ${input.message}` : '.'}`,
  });
  return { alert, deduped: false };
}

// Called when a trip ends: saves final distance and max speed, then frees the memory.
async function flushTrip(tripId) {
  const st = states.get(tripId);
  if (st) {
    await prisma.trip
      .update({ where: { id: tripId }, data: { distanceKm: round(st.distanceKm, 3), maxSpeedKmh: st.maxSpeedKmh } })
      .catch(() => {});
    states.delete(tripId);
  }
}

// GPS connection monitoring: a LIVE trip with no update for staleAfterMs becomes STALE.
function startGpsMonitor(io) {
  const timer = setInterval(() => {
    const now = Date.now();
    for (const st of states.values()) {
      if (st.status === 'LIVE' && now - st.lastAt > cfg.staleAfterMs) {
        st.status = 'STALE';
        toBusRoom(io, st.busId).emit('gps:status', {
          tripId: st.tripId,
          busId: st.busId,
          status: 'STALE',
          lastUpdate: new Date(st.lastAt).toISOString(),
        });
      }
    }
  }, 5000);
  timer.unref();
}

// Last known payloads so a client that connects mid-trip sees the bus immediately.
function snapshots({ busId, all }) {
  const out = [];
  for (const st of states.values()) {
    if (st.lastPayload && (all || st.busId === busId)) out.push(st.lastPayload);
  }
  return out;
}

// Live state for the REST snapshot and reports (includes GPS status).
function liveSnapshots({ busId, all }) {
  const out = [];
  for (const st of states.values()) {
    if (all || st.busId === busId) {
      out.push({
        tripId: st.tripId,
        busId: st.busId,
        gpsStatus: st.status || 'NO_DATA',
        lastUpdate: st.last ? new Date(st.lastAt).toISOString() : null,
        payload: st.lastPayload,
      });
    }
  }
  return out;
}

module.exports = { processLocation, sendSos, flushTrip, startGpsMonitor, snapshots, liveSnapshots };