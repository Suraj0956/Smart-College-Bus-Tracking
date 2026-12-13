import { useCallback, useEffect, useRef, useState } from 'react';
import api, { errorMessage } from '../services/api';
import { getSocket } from '../services/socket';
import { cumulativeM, pointAtM } from '../utils/geo';

const SIM_TICK_MS = 1200;       // server ignores updates faster than 1 s
const GPS_SEND_MS = 3000;       // real GPS is sent every 3 s
const SIM_NOMINAL_KMH = 40;     // speed reported by the simulator
const SIM_OVERSPEED_KMH = 75;   // reported when the overspeed demo is on (limit is 60)
const OFFROUTE_LAT = 0.006;     // about 670 m, beyond the 400 m deviation threshold
const DWELL_TICKS = 3;          // simulated bus pauses at each stop

function emitAck(event, payload) {
  return new Promise((resolve) => {
    const s = getSocket();
    if (!s || !s.connected) return resolve({ ok: false, status: 0, message: 'Not connected to the server' });
    s.timeout(5000).emit(event, payload, (err, res) =>
      resolve(err ? { ok: false, status: 0, message: 'Server did not respond' } : res)
    );
  });
}

export default function useDriverTrip() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [bus, setBus] = useState(null);
  const [route, setRoute] = useState(null);
  const [trip, setTrip] = useState(null);
  const [mode, setMode] = useState('gps'); // 'gps' or 'sim' (locked while a trip is active)
  const [busy, setBusy] = useState(false);

  // Simulation controls
  const [factor, setFactor] = useState(5);
  const [overspeed, setOverspeed] = useState(false);
  const [offRoute, setOffRoute] = useState(false);

  // Live status
  const [gps, setGps] = useState('IDLE'); // IDLE REQUESTING ACTIVE DENIED UNAVAILABLE ERROR SIMULATED
  const [gpsMessage, setGpsMessage] = useState('');
  const [accuracy, setAccuracy] = useState(null);
  const [busPos, setBusPos] = useState(null);
  const [progress, setProgress] = useState(0);
  const [simDone, setSimDone] = useState(false);
  const [sentCount, setSentCount] = useState(0);
  const [lastSent, setLastSent] = useState(null);
  const [sendError, setSendError] = useState('');
  const [now, setNow] = useState(Date.now());

  const opts = useRef({});
  opts.current = { factor, overspeed, offRoute };
  const lastPos = useRef(null);
  const ending = useRef(false);

  const load = useCallback(async () => {
    try {
      const [me, r, t] = await Promise.all([
        api.get('/auth/me'),
        api.get('/routes/mine'),
        api.get('/trips/active'),
      ]);
      const d = me.data.user.driver;
      setBus(d && d.bus ? d.bus : null);
      setRoute(r.data.route);
      setTrip(t.data.trip);
      if (t.data.trip) setMode(t.data.trip.isSimulated ? 'sim' : 'gps');
      setError('');
    } catch (e) {
      setError(errorMessage(e, 'Could not load your bus'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Sends one location to the server and records the result.
  const push = useCallback(async (payload) => {
    if (ending.current) return;
    const res = await emitAck('location:update', payload);
    if (ending.current) return;
    if (res.ok) {
      setSendError('');
      if (!res.skipped) {
        setSentCount((n) => n + 1);
        setLastSent(Date.now());
      }
    } else {
      setSendError(res.message || 'Update rejected');
    }
  }, []);

  // The tracking loop: runs while a trip is active, and stops when it ends.
  const tripId = trip ? trip.id : null;
  const simulated = trip ? !!trip.isSimulated : false;
  useEffect(() => {
    if (!tripId) {
      setGps('IDLE');
      setGpsMessage('');
      setBusPos(null);
      setProgress(0);
      setAccuracy(null);
      lastPos.current = null;
      return undefined;
    }
    ending.current = false;

    // ---------- Simulation: moves along the route stops ----------
    if (simulated) {
      if (!route || route.routeStops.length < 2) {
        setGps('ERROR');
        setGpsMessage('The route needs at least two stops to simulate.');
        return undefined;
      }
      const pts = route.routeStops.map((rs) => ({ latitude: rs.stop.latitude, longitude: rs.stop.longitude }));
      const cum = cumulativeM(pts);
      const total = cum[cum.length - 1];
      let dist = 0;
      let dwell = 0;
      setGps('SIMULATED');

      const tick = () => {
        const o = opts.current;
        const moving = dwell === 0 && dist < total;
        const p = pointAtM(pts, cum, dist);
        const payload = {
          latitude: p.latitude + (o.offRoute ? OFFROUTE_LAT : 0),
          longitude: p.longitude,
          speedKmh: moving ? (o.overspeed ? SIM_OVERSPEED_KMH : SIM_NOMINAL_KMH) : 0,
          heading: null,
          accuracy: 5,
        };
        lastPos.current = payload;
        setBusPos({ ...payload, recordedAt: new Date().toISOString() });
        setProgress(total > 0 ? dist / total : 0);
        push(payload);

        if (dwell > 0) {
          dwell -= 1;
          return;
        }
        if (dist >= total) {
          setSimDone(true);
          return;
        }
        let next = dist + ((SIM_NOMINAL_KMH * o.factor) / 3.6) * (SIM_TICK_MS / 1000);
        // Never skip over a stop: land exactly on it so the geofence always triggers.
        const hit = cum.find((c) => c > dist + 1 && c <= next);
        if (hit !== undefined) {
          next = hit;
          dwell = DWELL_TICKS;
        }
        dist = Math.min(next, total);
      };

      tick();
      const id = setInterval(tick, SIM_TICK_MS);
      return () => clearInterval(id);
    }

    // ---------- Real GPS: watchPosition, sent every 3 s ----------
    if (!navigator.geolocation) {
      setGps('UNAVAILABLE');
      setGpsMessage('This browser does not support geolocation.');
      return undefined;
    }
    setGps('REQUESTING');
    let latest = null;
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        latest = pos;
        const c = pos.coords;
        const payload = {
          latitude: c.latitude,
          longitude: c.longitude,
          speedKmh: c.speed != null && !Number.isNaN(c.speed) ? c.speed * 3.6 : null,
          heading: c.heading != null && !Number.isNaN(c.heading) ? c.heading : null,
          accuracy: c.accuracy,
        };
        lastPos.current = payload;
        setGps('ACTIVE');
        setGpsMessage('');
        setAccuracy(Math.round(c.accuracy));
        setBusPos({ ...payload, recordedAt: new Date(pos.timestamp).toISOString() });
      },
      (err) => {
        setGps(err.code === 1 ? 'DENIED' : 'ERROR');
        setGpsMessage(
          err.code === 1
            ? 'Location permission was denied. Allow it in the browser address bar, then reload.'
            : err.message
        );
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }
    );
    const id = setInterval(() => {
      if (latest && lastPos.current) push(lastPos.current);
    }, GPS_SEND_MS);
    return () => {
      navigator.geolocation.clearWatch(watchId);
      clearInterval(id);
    };
  }, [tripId, simulated, route, push]);

  const startTrip = useCallback(async () => {
    setBusy(true);
    try {
      const { data } = await api.post('/trips/start', { isSimulated: mode === 'sim' });
      setSentCount(0);
      setLastSent(null);
      setSendError('');
      setSimDone(false);
      setTrip(data.trip);
      return { ok: true };
    } catch (e) {
      return { ok: false, message: errorMessage(e) };
    } finally {
      setBusy(false);
    }
  }, [mode]);

  const endTrip = useCallback(async () => {
    setBusy(true);
    ending.current = true; // stop sending before the server closes the trip
    try {
      await api.post('/trips/end', {});
      setTrip(null);
      return { ok: true };
    } catch (e) {
      ending.current = false;
      return { ok: false, message: errorMessage(e) };
    } finally {
      setBusy(false);
    }
  }, []);

  const sendSos = useCallback(async (message) => {
    const p = lastPos.current;
    return emitAck('sos:send', {
      message: message || undefined,
      latitude: p ? p.latitude : undefined,
      longitude: p ? p.longitude : undefined,
    });
  }, []);

  const socketUp = !!(getSocket() && getSocket().connected);

  return {
    loading, error, bus, route, trip, mode, setMode, busy,
    factor, setFactor, overspeed, setOverspeed, offRoute, setOffRoute,
    gps, gpsMessage, accuracy, busPos, progress, simDone,
    sentCount, lastSent, sendError, socketUp, now,
    startTrip, endTrip, sendSos, reload: load,
  };
}