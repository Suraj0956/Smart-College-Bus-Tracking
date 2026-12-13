// Run with the server running:  node scripts/socketTest.js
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

function expectRejected(name, auth) {
  return new Promise((resolve) => {
    const s = io(BASE, { auth, transports: ['websocket'], reconnection: false });
    let done = false;
    const finish = (ok, extra) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      check(name, ok, extra);
      s.close();
      resolve();
    };
    const timer = setTimeout(() => finish(false, '(no response)'), 5000);
    s.on('connect_error', () => finish(true));
    s.on('ready', () => finish(false, '(connection was accepted)'));
  });
}

async function main() {
  const t = {
    driver: await login('driver1@college.edu', 'Driver@123'),
    s1: await login('student1@college.edu', 'Student@123'), // BUS-01, Hazratganj
    s2: await login('student2@college.edu', 'Student@123'), // BUS-01, Charbagh
    s4: await login('student4@college.edu', 'Student@123'), // BUS-02
    admin: await login('admin@college.edu', 'Admin@123'),
  };
  await api('POST', '/api/trips/end', t.driver, {}); // clean start

  await expectRejected('connection without token rejected', {});
  await expectRejected('connection with forged token rejected', { token: 'not.a.real.token' });

  const sock = {
    driver: await connect('driver', t.driver),
    s1: await connect('student1', t.s1),
    s2: await connect('student2', t.s2),
    s4: await connect('student4', t.s4),
    admin: await connect('admin', t.admin),
  };
  check('all five users connected', true);

  const pre = await emitAck(sock.driver, 'location:update', { latitude: 26.85, longitude: 80.946 });
  check('location rejected before a trip starts', pre.ok === false && pre.status === 409, JSON.stringify(pre));

  const start = await api('POST', '/api/trips/start', t.driver, { isSimulated: true });
  check('simulated trip started', start.status === 201);
  await sleep(500);
  check('student on same bus got trip:started', of(sock.s1, 'trip:started').length === 1);
  check('student on other bus did not', of(sock.s4, 'trip:started').length === 0);

  const stu = await emitAck(sock.s1, 'location:update', { latitude: 26.85, longitude: 80.946 });
  check('student cannot send location', stu.ok === false && stu.status === 403);
  const bad = await emitAck(sock.driver, 'location:update', { latitude: 200, longitude: 80 });
  check('invalid latitude rejected', bad.ok === false && bad.status === 400);

  // 1. At the first stop (Hazratganj)
  const a1 = await emitAck(sock.driver, 'location:update', {
    latitude: 26.8501, longitude: 80.9461, speedKmh: 30, source: 'GPS',
  });
  check('driver update acknowledged', a1.ok === true, JSON.stringify(a1));
  check('server forces source to SIMULATED', a1.source === 'SIMULATED');
  await sleep(700);
  const loc = of(sock.s1, 'bus:location');
  check('student received live location', loc.length >= 1);
  check('payload marked SIMULATED', !!loc[0] && loc[0].source === 'SIMULATED');
  check('ETA list has 4 stops', !!loc[0] && loc[0].etas.length === 4);
  check('admin received live location', of(sock.admin, 'bus:location').length >= 1);
  check('student on other bus received no location', of(sock.s4, 'bus:location').length === 0);
  const types1 = of(sock.s1, 'notification:new').map((n) => n.type);
  check('arrival notification at own stop (geofence)', types1.includes('ARRIVED'), types1.join(','));

  // 2. Overspeed
  await sleep(1200);
  await emitAck(sock.driver, 'location:update', { latitude: 26.845, longitude: 80.94, speedKmh: 90 });
  await sleep(600);
  check('overspeed alert reached admin', of(sock.admin, 'alert:overspeed').length === 1);
  check('students did not get overspeed alert', of(sock.s1, 'alert:overspeed').length === 0);

  // 3. Route deviation (3 consecutive off-route updates)
  for (let i = 0; i < 3; i++) {
    await sleep(1200);
    await emitAck(sock.driver, 'location:update', { latitude: 26.88, longitude: 80.99, speedKmh: 30 });
  }
  await sleep(600);
  check('route deviation alert reached admin', of(sock.admin, 'alert:deviation').length === 1);
  const lastLoc = of(sock.admin, 'bus:location').slice(-1)[0];
  check('payload reports off-route', !!lastLoc && lastLoc.onRoute === false);

  // 4. Approaching Charbagh, sent twice: must notify only once
  await sleep(1200);
  await emitAck(sock.driver, 'location:update', { latitude: 26.8335, longitude: 80.9262, speedKmh: 30 });
  await sleep(1200);
  await emitAck(sock.driver, 'location:update', { latitude: 26.8325, longitude: 80.9245, speedKmh: 30 });
  await sleep(700);
  const appr = of(sock.s2, 'notification:new').filter((n) => n.type === 'APPROACHING');
  check('approaching notification received', appr.length === 1, `(got ${appr.length})`);
 const stored = await api('GET', '/api/notifications', t.s2);
 const tripId = start.data.trip.id;
 const storedAppr = stored.data.notifications.filter((n) => n.type === 'APPROACHING' && n.tripId === tripId);
  check('no duplicate in database', storedAppr.length === 1, `(got ${storedAppr.length})`);

  // 5. SOS
  const sos1 = await emitAck(sock.driver, 'sos:send', { message: 'Automated test alert' });
  check('SOS accepted and saved', sos1.ok === true && sos1.alert && sos1.alert.status === 'OPEN', JSON.stringify(sos1));
  await sleep(500);
  check('admin received SOS', of(sock.admin, 'sos:alert').length === 1);
  check('students did not receive SOS', of(sock.s1, 'sos:alert').length === 0);
  const sos2 = await emitAck(sock.driver, 'sos:send', {});
  check('repeated SOS is deduplicated', sos2.ok === true && sos2.deduped === true);

  // 6. End trip
  const end = await api('POST', '/api/trips/end', t.driver, {});
  check('trip ended', end.status === 200);
  await sleep(600);
  check('student got trip:ended', of(sock.s1, 'trip:ended').length === 1);
  await sleep(1200);
  const after = await emitAck(sock.driver, 'location:update', { latitude: 26.85, longitude: 80.946 });
  check('location rejected after trip ended', after.ok === false && after.status === 409);

  const hist = await api('GET', '/api/trips', t.driver);
  const trip = hist.data.trips[0];
  check('trip history saved max speed', trip && trip.maxSpeedKmh === 90, `(got ${trip && trip.maxSpeedKmh})`);
  check('trip history saved distance', trip && trip.distanceKm > 0, `(got ${trip && trip.distanceKm})`);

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