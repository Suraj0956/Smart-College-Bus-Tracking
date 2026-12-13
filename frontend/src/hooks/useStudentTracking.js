import { useCallback, useEffect, useState } from 'react';
import api, { errorMessage } from '../services/api';
import useSocketEvent from './useSocketEvent';

const STALE_MS = 30000; // same threshold as the server

// Loads the student's bus, route and current trip, then keeps them live over the socket.
export default function useStudentTracking() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [bus, setBus] = useState(null);
  const [pickupStop, setPickupStop] = useState(null);
  const [route, setRoute] = useState(null);
  const [trip, setTrip] = useState(null);
  const [location, setLocation] = useState(null);
  const [lastUpdate, setLastUpdate] = useState(null);
  const [now, setNow] = useState(Date.now());

  const load = useCallback(async () => {
    try {
      const [b, r, s] = await Promise.all([
        api.get('/students/me/bus'),
        api.get('/routes/mine'),
        api.get('/tracking/snapshot'),
      ]);
      setBus(b.data.bus);
      setPickupStop(b.data.pickupStop);
      setRoute(r.data.route);
      const t = s.data.buses[0];
      if (t) {
        setTrip({ tripId: t.tripId, isSimulated: t.isSimulated, startedAt: t.startedAt, driver: t.driver });
        setLocation(t.location);
        setLastUpdate(t.lastUpdate);
      } else {
        setTrip(null);
        setLocation(null);
        setLastUpdate(null);
      }
      setError('');
    } catch (e) {
      setError(errorMessage(e, 'Could not load tracking data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // One-second clock so "last updated" and the stale check stay current.
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useSocketEvent('bus:location', (p) => {
    setLocation(p);
    setLastUpdate(p.recordedAt);
    setTrip((t) => ({ ...(t || {}), tripId: p.tripId, isSimulated: p.isSimulated }));
  });
  useSocketEvent('trip:started', () => load());
  useSocketEvent('trip:ended', () => {
    setTrip(null);
    setLocation(null);
    setLastUpdate(null);
  });
  // After a reconnect, fetch a fresh snapshot in case updates were missed.
  useSocketEvent('connect', () => load());

  let gps = 'NO_TRIP';
  if (trip) {
    if (!lastUpdate) gps = 'WAITING';
    else gps = now - Date.parse(lastUpdate) > STALE_MS ? 'STALE' : 'LIVE';
  }

  const etas = (location && location.etas) || [];
  const myEta = pickupStop ? etas.find((e) => e.stopId === pickupStop.id) || null : null;

  return { loading, error, bus, pickupStop, route, trip, location, lastUpdate, gps, etas, myEta, now, reload: load };
}