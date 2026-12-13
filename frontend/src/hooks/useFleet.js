import { useCallback, useEffect, useState } from 'react';
import api, { errorMessage } from '../services/api';
import useSocketEvent from './useSocketEvent';

const STALE_MS = 30000;

// All active buses with live positions, for admin and manager.
export default function useFleet() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [buses, setBuses] = useState({}); // keyed by busId
  const [now, setNow] = useState(Date.now());

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/tracking/snapshot');
      const next = {};
      data.buses.forEach((b) => {
        next[b.busId] = {
          busId: b.busId,
          busNumber: b.busNumber,
          tripId: b.tripId,
          routeName: b.routeName,
          isSimulated: b.isSimulated,
          driver: b.driver,
          location: b.location,
          lastUpdate: b.lastUpdate,
        };
      });
      setBuses(next);
      setError('');
    } catch (e) {
      setError(errorMessage(e, 'Could not load the fleet'));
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

  useSocketEvent('bus:location', (p) => {
    setBuses((prev) => ({
      ...prev,
      [p.busId]: {
        ...(prev[p.busId] || { driver: null, routeName: '' }),
        busId: p.busId,
        busNumber: p.busNumber,
        tripId: p.tripId,
        isSimulated: p.isSimulated,
        location: p,
        lastUpdate: p.recordedAt,
      },
    }));
  });
  useSocketEvent('trip:started', () => load());
  useSocketEvent('trip:ended', ({ busId }) =>
    setBuses((prev) => {
      const next = { ...prev };
      delete next[busId];
      return next;
    })
  );
  useSocketEvent('connect', () => load());

  const list = Object.values(buses).map((b) => ({
    ...b,
    gps: !b.lastUpdate ? 'WAITING' : now - Date.parse(b.lastUpdate) > STALE_MS ? 'STALE' : 'LIVE',
  }));

  return { loading, error, buses: list, reload: load };
}