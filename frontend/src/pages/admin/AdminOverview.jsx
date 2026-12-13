import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bus, Siren, Users, UserSquare2, Activity, Route as RouteIcon } from 'lucide-react';
import api, { errorMessage } from '../../services/api';
import StatCard from '../../components/StatCard';
import FleetMap from '../../components/FleetMap';
import StatusBadge from '../../components/StatusBadge';
import { FullPageSpinner } from '../../components/Spinner';
import useFleet from '../../hooks/useFleet';
import useSocketEvent from '../../hooks/useSocketEvent';
import { timeAgo } from '../../utils/format';

const GPS_TONE = { LIVE: 'green', STALE: 'red', WAITING: 'blue' };

export default function AdminOverview({ base = '/admin', title = 'Overview' }) {
  const fleet = useFleet();
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');

  const loadStats = () =>
    api.get('/stats').then((r) => setStats(r.data.stats)).catch((e) => setError(errorMessage(e)));

  useEffect(() => {
    loadStats();
  }, []);
  useSocketEvent('trip:started', loadStats);
  useSocketEvent('trip:ended', loadStats);
  useSocketEvent('sos:alert', loadStats);
  useSocketEvent('sos:updated', loadStats);

  if (!stats && !error) return <FullPageSpinner />;
  if (error) return <div className="card p-6 text-sm text-red-600">{error}</div>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Live status of the college transport system.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard icon={Activity} tone="green" label="Active trips" value={stats.activeTrips} hint={`${stats.tripsToday} trips today`} />
        <StatCard icon={Bus} label="Buses" value={stats.buses} />
        <StatCard icon={UserSquare2} label="Drivers" value={stats.drivers} />
        <StatCard icon={Users} label="Students" value={stats.students} />
        <StatCard icon={RouteIcon} label="Routes" value={stats.routes} hint={`${stats.stops} stops`} />
        <Link to={`${base}/alerts`}>
          <StatCard icon={Siren} tone={stats.openAlerts ? 'red' : 'amber'} label="Open SOS alerts" value={stats.openAlerts} />
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <FleetMap buses={fleet.buses} className="h-[420px] lg:col-span-2 lg:h-[520px]" />
        <div className="card overflow-hidden">
          <p className="border-b border-slate-200 px-5 py-4 text-sm font-semibold dark:border-slate-800">
            Buses on the road ({fleet.buses.length})
          </p>
          {fleet.buses.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-slate-500">No active trips.</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {fleet.buses.map((b) => (
                <li key={b.busId} className="p-4">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold">{b.busNumber}</p>
                    <div className="flex gap-1.5">
                      {b.isSimulated && <StatusBadge tone="amber">Simulated</StatusBadge>}
                      <StatusBadge tone={GPS_TONE[b.gps]} dot>{b.gps === 'STALE' ? 'Signal lost' : b.gps === 'LIVE' ? 'Live' : 'Waiting'}</StatusBadge>
                    </div>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {b.routeName} · {b.driver ? b.driver.name : ''}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    {b.location && b.location.speedKmh != null ? `${Math.round(b.location.speedKmh)} km/h · ` : ''}
                    updated {timeAgo(b.lastUpdate)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}