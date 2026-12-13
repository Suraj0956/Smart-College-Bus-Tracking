import { Route as RouteIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import api, { errorMessage } from '../../services/api';
import EmptyState from '../../components/EmptyState';
import { FullPageSpinner } from '../../components/Spinner';

export default function DriverStops() {
  const [route, setRoute] = useState(undefined);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/routes/mine').then((r) => setRoute(r.data.route)).catch((e) => setError(errorMessage(e)));
  }, []);

  if (error) return <div className="card p-6 text-sm text-red-600">{error}</div>;
  if (route === undefined) return <FullPageSpinner />;
  if (!route) {
    return <div className="card"><EmptyState icon={RouteIcon} title="No route" message="No route is assigned to your bus." /></div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Assigned stops</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">{route.name}</p>
      </div>
      <div className="card divide-y divide-slate-100 dark:divide-slate-800">
        {route.routeStops.map((rs) => (
          <div key={rs.id} className="flex items-center gap-4 p-4">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">{rs.sequence}</span>
            <div className="flex-1">
              <p className="font-semibold">{rs.stop.name}</p>
              <p className="text-xs text-slate-500">
                {rs.stop.latitude.toFixed(4)}, {rs.stop.longitude.toFixed(4)} · geofence {rs.stop.radiusM} m
              </p>
            </div>
            <span className="text-sm text-slate-500">
              {rs.scheduledOffsetMin != null ? `+${rs.scheduledOffsetMin} min` : ''}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}