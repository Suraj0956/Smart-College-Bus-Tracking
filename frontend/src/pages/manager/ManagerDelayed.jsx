import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Clock, SignalLow, Activity } from 'lucide-react';
import api, { errorMessage } from '../../services/api';
import StatCard from '../../components/StatCard';
import StatusBadge from '../../components/StatusBadge';
import EmptyState from '../../components/EmptyState';
import { FullPageSpinner } from '../../components/Spinner';
import useSocketEvent from '../../hooks/useSocketEvent';
import { formatTime, timeAgo } from '../../utils/format';

export default function ManagerDelayed() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const { data: d } = await api.get('/reports/delayed');
      setData(d);
      setError('');
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 10000);
    return () => clearInterval(id);
  }, [load]);
  useSocketEvent('trip:started', load);
  useSocketEvent('trip:ended', load);

  if (error) return <div className="card p-6 text-sm text-red-600">{error}</div>;
  if (!data) return <FullPageSpinner />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Delay monitor</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Estimated delays for buses on the road. Refreshes every 10 seconds.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard icon={Activity} tone="green" label="Active trips" value={data.summary.activeTrips} />
        <StatCard icon={Clock} tone={data.summary.delayed ? 'red' : 'green'} label={`Delayed (over ${data.thresholdMin} min)`} value={data.summary.delayed} />
        <StatCard icon={SignalLow} tone={data.summary.gpsProblems ? 'amber' : 'green'} label="GPS problems" value={data.summary.gpsProblems} />
      </div>

      {data.buses.length === 0 ? (
        <div className="card">
          <EmptyState icon={AlertTriangle} title="No buses on the road" message="Delays appear here once a driver starts a trip." />
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {data.buses.map((b) => (
            <div key={b.tripId} className={`card p-5 ${b.delayed ? 'border-red-300 dark:border-red-900' : ''}`}>
              <div className="flex items-center justify-between">
                <p className="text-lg font-semibold">{b.busNumber}</p>
                <div className="flex gap-1.5">
                  {b.isSimulated && <StatusBadge tone="amber">Simulated</StatusBadge>}
                  <StatusBadge tone={b.gpsStatus === 'LIVE' ? 'green' : 'amber'} dot>{b.gpsStatus}</StatusBadge>
                </div>
              </div>
              <p className="mt-1 text-sm text-slate-500">{b.routeName}</p>
              <p className="text-sm text-slate-500">Driver: {b.driverName}{b.driverPhone ? ` · ${b.driverPhone}` : ''}</p>
              <div className="mt-4 grid grid-cols-3 gap-3 text-sm">
                <div>
                  <p className="text-xs text-slate-500">Scheduled</p>
                  <p className="font-semibold">{b.scheduledArrival ? formatTime(b.scheduledArrival) : '-'}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Estimated</p>
                  <p className="font-semibold">{b.estimatedArrival ? formatTime(b.estimatedArrival) : '-'}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Delay</p>
                  {b.delayMin == null ? (
                    <p className="font-semibold">-</p>
                  ) : (
                    <StatusBadge tone={b.delayed ? 'red' : 'green'}>{b.delayMin > 0 ? `+${b.delayMin}` : b.delayMin} min</StatusBadge>
                  )}
                </div>
              </div>
              <p className="mt-3 text-xs text-slate-400">
                To {b.destination || '-'} · last update {timeAgo(b.lastUpdate)} · estimate, not exact
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}