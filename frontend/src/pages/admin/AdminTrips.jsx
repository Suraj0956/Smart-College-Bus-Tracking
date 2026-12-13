import { useCallback, useEffect, useState } from 'react';
import { History } from 'lucide-react';
import api, { errorMessage } from '../../services/api';
import DataTable from '../../components/DataTable';
import EmptyState from '../../components/EmptyState';
import StatusBadge from '../../components/StatusBadge';
import { FullPageSpinner } from '../../components/Spinner';
import { formatDateTime, formatDuration } from '../../utils/format';

const TONE = { COMPLETED: 'green', ACTIVE: 'blue', CANCELLED: 'red' };
const LIMIT = 20;

export default function AdminTrips() {
  const [data, setData] = useState(null);
  const [buses, setBuses] = useState([]);
  const [busId, setBusId] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/buses').then((r) => setBuses(r.data.buses)).catch(() => {});
  }, []);

  const load = useCallback(async () => {
    try {
      const params = { page, limit: LIMIT };
      if (busId) params.busId = busId;
      if (status) params.status = status;
      const { data: d } = await api.get('/trips', { params });
      setData(d);
      setError('');
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [page, busId, status]);

  useEffect(() => {
    load();
  }, [load]);

  if (error) return <div className="card p-6 text-sm text-red-600">{error}</div>;
  if (!data) return <FullPageSpinner />;

  const pages = Math.max(1, Math.ceil(data.total / LIMIT));
  const columns = [
    { key: 'startedAt', header: 'Started', render: (t) => formatDateTime(t.startedAt) },
    { key: 'bus', header: 'Bus', render: (t) => <span className="font-semibold">{t.bus.busNumber}</span> },
    { key: 'route', header: 'Route', render: (t) => t.route.name },
    { key: 'driver', header: 'Driver', render: (t) => t.driver.user.name },
    { key: 'duration', header: 'Duration', render: (t) => formatDuration(t.startedAt, t.endedAt) },
    { key: 'distance', header: 'Distance', render: (t) => (t.distanceKm ? `${t.distanceKm.toFixed(1)} km` : '-') },
    { key: 'max', header: 'Max speed', render: (t) => (t.maxSpeedKmh ? `${Math.round(t.maxSpeedKmh)} km/h` : '-') },
    {
      key: 'status', header: 'Status',
      render: (t) => (
        <span className="flex items-center gap-2">
          <StatusBadge tone={TONE[t.status]}>{t.status}</StatusBadge>
          {t.isSimulated && <StatusBadge tone="amber">Simulated</StatusBadge>}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Trip history</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">{data.total} trip(s)</p>
      </div>

      <div className="flex flex-wrap gap-3">
        <select className="input !w-auto" value={busId} onChange={(e) => { setBusId(e.target.value); setPage(1); }}>
          <option value="">All buses</option>
          {buses.map((b) => <option key={b.id} value={b.id}>{b.busNumber}</option>)}
        </select>
        <select className="input !w-auto" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="COMPLETED">Completed</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
      </div>

      <DataTable
        columns={columns}
        rows={data.trips}
        empty={<EmptyState icon={History} title="No trips found" message="Trips appear here after a driver starts one." />}
      />

      {pages > 1 && (
        <div className="flex items-center justify-between">
          <button className="btn-secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span className="text-sm text-slate-500">Page {page} of {pages}</span>
          <button className="btn-secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}
    </div>
  );
}