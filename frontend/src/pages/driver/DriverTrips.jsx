import { useEffect, useState } from 'react';
import { History } from 'lucide-react';
import api, { errorMessage } from '../../services/api';
import EmptyState from '../../components/EmptyState';
import StatusBadge from '../../components/StatusBadge';
import { FullPageSpinner } from '../../components/Spinner';
import { formatDateTime, formatDuration } from '../../utils/format';

const TONE = { COMPLETED: 'green', ACTIVE: 'blue', CANCELLED: 'red' };

export default function DriverTrips() {
  const [trips, setTrips] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/trips', { params: { limit: 50 } }).then((r) => setTrips(r.data.trips)).catch((e) => setError(errorMessage(e)));
  }, []);

  if (error) return <div className="card p-6 text-sm text-red-600">{error}</div>;
  if (!trips) return <FullPageSpinner />;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">My trips</h1>
      {trips.length === 0 ? (
        <div className="card"><EmptyState icon={History} title="No trips yet" message="Trips you drive appear here." /></div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[620px] text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3">Started</th>
                <th className="px-4 py-3">Duration</th>
                <th className="px-4 py-3">Distance</th>
                <th className="px-4 py-3">Max speed</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {trips.map((t) => (
                <tr key={t.id}>
                  <td className="px-4 py-3">{formatDateTime(t.startedAt)}</td>
                  <td className="px-4 py-3">{formatDuration(t.startedAt, t.endedAt)}</td>
                  <td className="px-4 py-3">{t.distanceKm ? `${t.distanceKm.toFixed(1)} km` : '-'}</td>
                  <td className="px-4 py-3">{t.maxSpeedKmh ? `${Math.round(t.maxSpeedKmh)} km/h` : '-'}</td>
                  <td className="px-4 py-3">
                    <span className="flex items-center gap-2">
                      <StatusBadge tone={TONE[t.status]}>{t.status}</StatusBadge>
                      {t.isSimulated && <StatusBadge tone="amber">Simulated</StatusBadge>}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}