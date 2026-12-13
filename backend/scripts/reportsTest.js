// Run with the server running:  node scripts/reportsTest.js
const { io } = require('socket.io-client');

const BASE = process.env.API_URL || 'http://localhost:5000';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;

function check(name, cond, extra = '') {
  if (cond) console.log(`\x1b[32mPASS\x1b[0m  ${name}`);
  else {
    failed++;
    console.log(`\x1b[31mFAIL\x1b[0m  ${name} ${extra}`);
  }
}

async function api(method, path, token, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch (e) {}
  return { status: res.status, data };
}

async function login(email, password) {
  const r = await api('POST', '/api/auth/login', null, { email, password });
  if (r.status !== 200) throw new Error(`Login failed for ${email}`);
  return r.data.token;
}

function connect(name, token) {
  return new Promise((resolve, reject) => {
    const s = io(BASE, { auth: { token }, transports: ['websocket'], reconnection: false });
    s.log = [];
    s.onAny((ev, data) => s.log.push({ ev, data }));
    s.on('ready', () => resolve(s));
    s.on('connect_error', (e) => reject(new Error(`${name}: ${e.message}`)));
    setTimeout(() => reject(new Error(`${name}: connection timeout`)), 5000);
  });
}

const emitAck = (s, ev, payload) =>
  new Promise((resolve) => {
    s.timeout(5000).emit(ev, payload, (err, res) => resolve(err ? { ok: false, message: 'ack timeout' } : res));
  });

const of = (s, ev) => s.log.filter((x) => x.ev === ev).map((x) => x.data);
const dayKey = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

async function main() {
  const t = {
    driver: await login('driver1@college.edu', 'Driver@123'),
    admin: await login('admin@college.edu', 'Admin@123'),
    manager: await login('manager@college.edu', 'Manager@123'),
    s1: await login('student1@college.edu', 'Student@123'), // BUS-01
    s4: await login('student4@college.edu', 'Student@123'), // BUS-02
  };
  await api('POST', '/api/trips/end', t.driver, {}); // clean start

  const sock = {
    driver: await connect('driver', t.driver),
    admin: await connect('admin', t.admin),
  };

  // ---------- Snapshot ----------
  const none = await api('GET', '/api/tracking/snapshot', t.admin);
  check(
    'snapshot has no BUS-01 before a trip',
    none.status === 200 && !none.data.buses.some((b) => b.busNumber === 'BUS-01')
  );

  const start = await api('POST', '/api/trips/start', t.driver, { isSimulated: true });
  check('simulated trip started', start.status === 201);

  await emitAck(sock.driver, 'location:update', { latitude: 26.8501, longitude: 80.9461, speedKmh: 30 });
  await sleep(1200);
  await emitAck(sock.driver, 'location:update', { latitude: 26.845, longitude: 80.94, speedKmh: 90 }); // overspeed
  await sleep(800);

  const snapAdmin = await api('GET', '/api/tracking/snapshot', t.admin);
  const b1 = snapAdmin.data.buses.find((b) => b.busNumber === 'BUS-01');
  check('admin snapshot includes BUS-01', !!b1);
  check('snapshot is live with LIVE GPS status', !!b1 && b1.live === true && b1.gpsStatus === 'LIVE', JSON.stringify(b1 && { live: b1.live, gps: b1.gpsStatus }));
  check('snapshot has location with 4 ETAs', !!b1 && !!b1.location && b1.location.etas.length === 4);
  check('snapshot marked simulated', !!b1 && b1.isSimulated === true && b1.location.source === 'SIMULATED');

  const snapMgr = await api('GET', '/api/tracking/snapshot', t.manager);
  check('manager can read snapshot', snapMgr.status === 200 && snapMgr.data.buses.some((b) => b.busNumber === 'BUS-01'));
  const snapS1 = await api('GET', '/api/tracking/snapshot', t.s1);
  check('student on BUS-01 sees only BUS-01', snapS1.data.buses.length === 1 && snapS1.data.buses[0].busNumber === 'BUS-01');
  const snapS4 = await api('GET', '/api/tracking/snapshot', t.s4);
  check('student on BUS-02 sees nothing', snapS4.status === 200 && snapS4.data.buses.length === 0);
  const snapDrv = await api('GET', '/api/tracking/snapshot', t.driver);
  check('driver sees own bus', snapDrv.data.buses.length === 1 && snapDrv.data.buses[0].busNumber === 'BUS-01');
  const snapNoAuth = await api('GET', '/api/tracking/snapshot', null);
  check('snapshot needs a token', snapNoAuth.status === 401);

  // ---------- Delayed report ----------
  const del = await api('GET', '/api/reports/delayed', t.manager);
  const d1 = del.status === 200 ? del.data.buses.find((b) => b.busNumber === 'BUS-01') : null;
  check('delay report lists BUS-01', !!d1, `(status ${del.status})`);
  check(
    'delay report has numeric delay and final stop',
    !!d1 && typeof d1.delayMin === 'number' && d1.destination === 'Campus Main Gate',
    JSON.stringify(d1)
  );
  check('delay flag is boolean and summary counts trips', !!d1 && typeof d1.delayed === 'boolean' && del.data.summary.activeTrips >= 1);
  const delStudent = await api('GET', '/api/reports/delayed', t.s1);
  check('student blocked from delay report', delStudent.status === 403);

  // ---------- Alerts ----------
  const sos = await emitAck(sock.driver, 'sos:send', { message: 'Reports test alert' });
  check('SOS created', sos.ok === true && !!sos.alert, JSON.stringify(sos));
  const alertId = sos.alert && sos.alert.id;
  await sleep(400);

  const open = await api('GET', '/api/alerts?status=OPEN', t.admin);
  const a = open.data && open.data.alerts ? open.data.alerts.find((x) => x.id === alertId) : null;
  check('admin lists the open alert', open.status === 200 && !!a);
  check('alert includes bus and driver name', !!a && a.bus.busNumber === 'BUS-01' && a.driver.user.name === 'Ramesh Kumar');
  check('open count returned', open.status === 200 && typeof open.data.openCount === 'number');
  check('manager can list alerts', (await api('GET', '/api/alerts', t.manager)).status === 200);
  check('student blocked from alerts', (await api('GET', '/api/alerts', t.s1)).status === 403);
  check('invalid status filter rejected', (await api('GET', '/api/alerts?status=BOGUS', t.admin)).status === 400);

  check('manager cannot acknowledge', (await api('PATCH', `/api/alerts/${alertId}/acknowledge`, t.manager, {})).status === 403);
  const ack = await api('PATCH', `/api/alerts/${alertId}/acknowledge`, t.admin, {});
  check('admin acknowledges', ack.status === 200 && ack.data.alert.status === 'ACKNOWLEDGED');
  check('acknowledging twice is rejected', (await api('PATCH', `/api/alerts/${alertId}/acknowledge`, t.admin, {})).status === 409);
  const resolved = await api('PATCH', `/api/alerts/${alertId}/resolve`, t.admin, {});
  check(
    'admin resolves',
    resolved.status === 200 &&
      resolved.data.alert.status === 'RESOLVED' &&
      !!resolved.data.alert.resolvedAt &&
      resolved.data.alert.resolvedBy.name === 'System Admin'
  );
  check('resolving twice is rejected', (await api('PATCH', `/api/alerts/${alertId}/resolve`, t.admin, {})).status === 409);
  check('invalid alert id rejected', (await api('PATCH', '/api/alerts/abc/resolve', t.admin, {})).status === 400);
  check('unknown alert id gives 404', (await api('PATCH', '/api/alerts/999999/resolve', t.admin, {})).status === 404);
  await sleep(300);
  check('admin socket got sos:updated for each change', of(sock.admin, 'sos:updated').length >= 2);
  const resList = await api('GET', '/api/alerts?status=RESOLVED', t.admin);
  check('resolved filter returns the alert', resList.data.alerts.some((x) => x.id === alertId));

  // ---------- End trip, then reports ----------
  const end = await api('POST', '/api/trips/end', t.driver, {});
  check('trip ended', end.status === 200);
  await sleep(500);
  const after = await api('GET', '/api/tracking/snapshot', t.admin);
  check('snapshot no longer lists BUS-01', !after.data.buses.some((b) => b.busNumber === 'BUS-01'));

  const todayKey = dayKey(new Date());
  const dd = await api('GET', '/api/reports/daily-distance', t.admin);
  check('daily distance returns 7 days by default', dd.status === 200 && dd.data.days.length === 7);
  const dToday = dd.status === 200 ? dd.data.days[dd.data.days.length - 1] : null;
  check('last day is today and has trips', !!dToday && dToday.date === todayKey && dToday.trips >= 1);
  check('today lists BUS-01 with a trip', !!dToday && dToday.buses.some((b) => b.busNumber === 'BUS-01' && b.trips >= 1));
  check('simulated distance reported separately', !!dToday && typeof dToday.simulatedKm === 'number');
  check('manager can read daily distance', (await api('GET', '/api/reports/daily-distance', t.manager)).status === 200);
  const one = await api('GET', `/api/reports/daily-distance?from=${todayKey}&to=${todayKey}`, t.admin);
  check('single-day range works', one.status === 200 && one.data.days.length === 1);
  check('bad date format rejected', (await api('GET', '/api/reports/daily-distance?from=13-12-2026', t.admin)).status === 400);
  check('impossible date rejected', (await api('GET', '/api/reports/daily-distance?from=2026-13-45', t.admin)).status === 400);
  check('from after to rejected', (await api('GET', '/api/reports/daily-distance?from=2026-12-10&to=2026-12-01', t.admin)).status === 400);
  check('over-long range rejected', (await api('GET', '/api/reports/daily-distance?from=2020-01-01&to=2020-12-31', t.admin)).status === 400);
  check('student blocked from reports', (await api('GET', '/api/reports/daily-distance', t.s1)).status === 403);

  const ut = await api('GET', '/api/reports/bus-utilization', t.manager);
  const u1 = ut.status === 200 ? ut.data.buses.find((b) => b.busNumber === 'BUS-01') : null;
  check('utilization lists both buses', ut.status === 200 && ut.data.buses.length >= 2);
  check(
    'seat utilization is consistent',
    !!u1 && u1.seatUtilizationPct === Math.round((u1.studentsAssigned / u1.capacity) * 100 * 10) / 10
  );
  check('utilization counts trips and days', !!u1 && u1.tripsInRange >= 1 && u1.activeDays >= 1);

  const rp = await api('GET', '/api/reports/route-performance', t.admin);
  const rA = rp.status === 200 ? rp.data.routes.find((r) => r.name.startsWith('Route A')) : null;
  check('route performance lists both routes', rp.status === 200 && rp.data.routes.length >= 2);
  check('Route A has completed trips and averages', !!rA && rA.completedTrips >= 1 && typeof rA.avgDurationMin === 'number');
  check('Route A scheduled duration is 40 min', !!rA && rA.scheduledDurationMin === 40);
  check('overspeed event counted for Route A', !!rA && rA.overspeedEvents >= 1, JSON.stringify(rA));

  const td = await api('GET', '/api/reports/today', t.manager);
  check('today summary has trip counts', td.status === 200 && td.data.tripsStarted >= 1 && td.data.tripsCompleted >= 1);
  check('today summary counts overspeed events', td.status === 200 && td.data.overspeedEvents >= 1);
  check('today summary has distance and SOS counts', td.status === 200 && typeof td.data.distanceKm === 'number' && td.data.sosToday >= 1);
  check('student blocked from today summary', (await api('GET', '/api/reports/today', t.s1)).status === 403);

  Object.values(sock).forEach((s) => s.close());
}

main()
  .catch((e) => {
    console.error('Test crashed:', e.message);
    failed++;
  })
  .finally(() => {
    console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
    process.exit(failed ? 1 : 0);
  });