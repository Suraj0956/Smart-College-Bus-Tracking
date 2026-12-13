import { useCallback, useEffect, useState } from 'react';
import { ExternalLink, Siren } from 'lucide-react';
import api, { errorMessage } from '../../services/api';
import EmptyState from '../../components/EmptyState';
import StatusBadge from '../../components/StatusBadge';
import Spinner, { FullPageSpinner } from '../../components/Spinner';
import useSocketEvent from '../../hooks/useSocketEvent';
import { useToast } from '../../context/ToastContext';
import { formatDateTime } from '../../utils/format';

const TONE = { OPEN: 'red', ACKNOWLEDGED: 'amber', RESOLVED: 'green' };
const FILTERS = [['', 'All'], ['OPEN', 'Open'], ['ACKNOWLEDGED', 'Acknowledged'], ['RESOLVED', 'Resolved']];

export default function AdminAlerts({ readOnly = false }) {
  const toast = useToast();
  const [alerts, setAlerts] = useState(null);
  const [filter, setFilter] = useState('');
  const [error, setError] = useState('');
  const [working, setWorking] = useState(null);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/alerts', { params: filter ? { status: filter } : {} });
      setAlerts(data.alerts);
      setError('');
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);
  useSocketEvent('sos:alert', load);
  useSocketEvent('sos:updated', load);

  const act = async (alert, action) => {
    setWorking(alert.id + action);
    try {
      await api.patch(`/alerts/${alert.id}/${action}`);
      toast.success(action === 'acknowledge' ? 'Alert acknowledged' : 'Alert resolved');
      load();
    } catch (e) {
      toast.error('Could not update', errorMessage(e));
      load();
    } finally {
      setWorking(null);
    }
  };

  if (error) return <div className="card p-6 text-sm text-red-600">{error}</div>;
  if (!alerts) return <FullPageSpinner />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Emergency alerts</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">SOS alerts sent by drivers. Updates appear live.</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {FILTERS.map(([v, label]) => (
          <button
            key={v}
            onClick={() => setFilter(v)}
            className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${filter === v ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-950/30 dark:text-brand-300' : 'border-slate-200 dark:border-slate-700'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {alerts.length === 0 ? (
        <div className="card"><EmptyState icon={Siren} title="No alerts" message="Nothing to show for this filter." /></div>
      ) : (
        <div className="space-y-4">
          {alerts.map((a) => (
            <div key={a.id} className={`card p-5 ${a.status === 'OPEN' ? 'border-red-300 dark:border-red-900' : ''}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-lg font-semibold">{a.bus.busNumber}</p>
                    <StatusBadge tone={TONE[a.status]} dot>{a.status}</StatusBadge>
                  </div>
                  <p className="mt-1 text-sm">{a.message || 'No message'}</p>
                  <p className="mt-2 text-xs text-slate-500">
                    Driver: {a.driver.user.name}{a.driver.user.phone ? ` · ${a.driver.user.phone}` : ''} · {formatDateTime(a.createdAt)}
                  </p>
                  {a.status === 'RESOLVED' && (
                    <p className="text-xs text-slate-500">
                      Resolved {formatDateTime(a.resolvedAt)}{a.resolvedBy ? ` by ${a.resolvedBy.name}` : ''}
                    </p>
                  )}
                  {a.latitude != null && (
                    <a
                      className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand-600 dark:text-brand-400"
                      href={`https://www.openstreetmap.org/?mlat=${a.latitude}&mlon=${a.longitude}#map=16/${a.latitude}/${a.longitude}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> View location on map
                    </a>
                  )}
                </div>
                {!readOnly && a.status !== 'RESOLVED' && (
                  <div className="flex gap-2">
                    {a.status === 'OPEN' && (
                      <button className="btn-secondary" disabled={!!working} onClick={() => act(a, 'acknowledge')}>
                        {working === a.id + 'acknowledge' && <Spinner className="h-4 w-4" />} Acknowledge
                      </button>
                    )}
                    <button className="btn-primary" disabled={!!working} onClick={() => act(a, 'resolve')}>
                      {working === a.id + 'resolve' && <Spinner className="h-4 w-4" />} Resolve
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}