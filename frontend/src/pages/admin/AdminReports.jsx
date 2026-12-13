import { useCallback, useEffect, useState } from 'react';
import api, { errorMessage } from '../../services/api';
import StatusBadge from '../../components/StatusBadge';
import { FullPageSpinner } from '../../components/Spinner';
import { formatTime } from '../../utils/format';

const TABS = [
  ['distance', 'Daily distance'],
  ['utilization', 'Bus utilization'],
  ['routes', 'Route performance'],
  ['delayed', 'Delayed buses'],
];
const PATH = {
  distance: '/reports/daily-distance',
  utilization: '/reports/bus-utilization',
  routes: '/reports/route-performance',
  delayed: '/reports/delayed',
};

function Table({ head, children }) {
  return (
    <div className="card overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800">
          <tr>{head.map((h) => <th key={h} className="px-4 py-3">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">{children}</tbody>
      </table>
    </div>
  );
}

function Distance({ data }) {
  const max = Math.max(1, ...data.days.map((d) => d.distanceKm));
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="card p-5"><p className="text-2xl font-bold">{data.totalDistanceKm} km</p><p className="text-sm text-slate-500">Total distance</p></div>
        <div className="card p-5"><p className="text-2xl font-bold">{data.totalTrips}</p><p className="text-sm text-slate-500">Trips</p></div>
      </div>
      <div className="card p-5">
        <div className="flex h-48 items-end gap-2">
          {data.days.map((d) => (
            <div key={d.date} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${d.date}: ${d.distanceKm} km`}>
              <span className="text-[10px] text-slate-500">{d.distanceKm || ''}</span>
              <div className="w-full rounded-t bg-brand-500" style={{ height: `${(d.distanceKm / max) * 100}%`, minHeight: d.distanceKm ? 3 : 0 }} />
              <span className="text-[10px] text-slate-500">{d.date.slice(5)}</span>
            </div>
          ))}
        </div>
      </div>
      <Table head={['Date', 'Trips', 'Distance', 'Of which simulated', 'Buses']}>
        {data.days.map((d) => (
          <tr key={d.date}>
            <td className="px-4 py-3">{d.date}</td>
            <td className="px-4 py-3">{d.trips}</td>
            <td className="px-4 py-3">{d.distanceKm} km</td>
            <td className="px-4 py-3">{d.simulatedKm} km</td>
            <td className="px-4 py-3">{d.buses.map((b) => `${b.busNumber} (${b.distanceKm} km)`).join(', ') || '-'}</td>
          </tr>
        ))}
      </Table>
      <p className="text-xs text-slate-500">Distance is measured from GPS points. Simulated trips are counted separately so demo data is not mistaken for real operation.</p>
    </div>
  );
}

function Utilization({ data }) {
  return (
    <Table head={['Bus', 'Route', 'Seats used', 'Trips', 'Active days', 'Distance', 'Hours']}>
      {data.buses.map((b) => (
        <tr key={b.busId}>
          <td className="px-4 py-3 font-semibold">{b.busNumber}</td>
          <td className="px-4 py-3">{b.routeName || '-'}</td>
          <td className="px-4 py-3">
            <div className="flex items-center gap-2">
              <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div className="h-full bg-brand-500" style={{ width: `${Math.min(100, b.seatUtilizationPct)}%` }} />
              </div>
              <span>{b.studentsAssigned}/{b.capacity} ({b.seatUtilizationPct}%)</span>
            </div>
          </td>
          <td className="px-4 py-3">{b.tripsInRange}</td>
          <td className="px-4 py-3">{b.activeDays}</td>
          <td className="px-4 py-3">{b.distanceKm} km</td>
          <td className="px-4 py-3">{b.hoursOperated} h</td>
        </tr>
      ))}
    </Table>
  );
}

function Routes({ data }) {
  const v = (x, unit = '') => (x == null ? '-' : `${x}${unit}`);
  return (
    <Table head={['Route', 'Trips', 'Completed', 'Avg duration', 'Scheduled', 'Avg distance', 'Avg max speed', 'Overspeed', 'Deviations']}>
      {data.routes.map((r) => (
        <tr key={r.routeId}>
          <td className="px-4 py-3 font-semibold">{r.name}</td>
          <td className="px-4 py-3">{r.tripsInRange}{r.simulatedTrips ? ` (${r.simulatedTrips} sim.)` : ''}</td>
          <td className="px-4 py-3">{r.completedTrips}</td>
          <td className="px-4 py-3">{v(r.avgDurationMin, ' min')}</td>
          <td className="px-4 py-3">{v(r.scheduledDurationMin, ' min')}</td>
          <td className="px-4 py-3">{v(r.avgDistanceKm, ' km')}</td>
          <td className="px-4 py-3">{v(r.avgMaxSpeedKmh, ' km/h')}</td>
          <td className="px-4 py-3">{r.overspeedEvents}</td>
          <td className="px-4 py-3">{r.deviationEvents}</td>
        </tr>
      ))}
    </Table>
  );
}

function Delayed({ data }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card p-5"><p className="text-2xl font-bold">{data.summary.activeTrips}</p><p className="text-sm text-slate-500">Active trips</p></div>
        <div className="card p-5"><p className="text-2xl font-bold text-red-600">{data.summary.delayed}</p><p className="text-sm text-slate-500">Delayed (over {data.thresholdMin} min)</p></div>
        <div className="card p-5"><p className="text-2xl font-bold text-amber-600">{data.summary.gpsProblems}</p><p className="text-sm text-slate-500">GPS problems</p></div>
      </div>
      {data.buses.length === 0 ? (
        <div className="card p-8 text-center text-sm text-slate-500">No buses are on a trip right now.</div>
      ) : (
        <Table head={['Bus', 'Driver', 'Destination', 'Scheduled', 'Estimated', 'Delay', 'GPS']}>
          {data.buses.map((b) => (
            <tr key={b.tripId}>
              <td className="px-4 py-3 font-semibold">{b.busNumber}{b.isSimulated && <span className="ml-2"><StatusBadge tone="amber">Sim.</StatusBadge></span>}</td>
              <td className="px-4 py-3">{b.driverName}</td>
              <td className="px-4 py-3">{b.destination || '-'}</td>
              <td className="px-4 py-3">{b.scheduledArrival ? formatTime(b.scheduledArrival) : '-'}</td>
              <td className="px-4 py-3">{b.estimatedArrival ? formatTime(b.estimatedArrival) : '-'}</td>
              <td className="px-4 py-3">
                {b.delayMin == null ? '-' : <StatusBadge tone={b.delayed ? 'red' : 'green'}>{b.delayMin > 0 ? `+${b.delayMin}` : b.delayMin} min</StatusBadge>}
              </td>
              <td className="px-4 py-3"><StatusBadge tone={b.gpsStatus === 'LIVE' ? 'green' : 'amber'}>{b.gpsStatus}</StatusBadge></td>
            </tr>
          ))}
        </Table>
      )}
      <p className="text-xs text-slate-500">Delay is estimated: projected arrival at the final stop (distance by route divided by recent average speed) against the stop's scheduled time. Refreshes every 10 seconds.</p>
    </div>
  );
}

export default function AdminReports() {
  const [tab, setTab] = useState('distance');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [applied, setApplied] = useState({ from: '', to: '' });
  const [data, setData] = useState(null);
  const [today, setToday] = useState(null);
  const [error, setError] = useState('');

    const load = useCallback(async () => {
    try {
      const params = {};
      if (tab !== 'delayed') {
        if (applied.from) params.from = applied.from;
        if (applied.to) params.to = applied.to;
      }
      const { data: d } = await api.get(PATH[tab], { params });
      setData({ tab, ...d });
      setError('');
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [tab, applied]);

  useEffect(() => {
    setData(null);
    setError('');
    load();
  }, [load]);

  useEffect(() => {
    if (tab !== 'delayed') return undefined;
    const id = setInterval(load, 10000);
    return () => clearInterval(id);
  }, [tab, load]);

  useEffect(() => {
    api.get('/reports/today').then((r) => setToday(r.data)).catch(() => {});
  }, []);

  const rangeTab = tab !== 'delayed';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Reports</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Transport statistics and performance.</p>
      </div>

      {today && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="card p-5"><p className="text-2xl font-bold">{today.tripsStarted}</p><p className="text-sm text-slate-500">Trips today ({today.tripsCompleted} done)</p></div>
          <div className="card p-5"><p className="text-2xl font-bold">{today.distanceKm} km</p><p className="text-sm text-slate-500">Distance today</p></div>
          <div className="card p-5"><p className="text-2xl font-bold">{today.overspeedEvents + today.deviationEvents}</p><p className="text-sm text-slate-500">{today.overspeedEvents} overspeed, {today.deviationEvents} deviation</p></div>
          <div className="card p-5"><p className="text-2xl font-bold">{today.sosToday}</p><p className="text-sm text-slate-500">SOS today ({today.sosOpen} open)</p></div>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {TABS.map(([v, label]) => (
          <button
            key={v}
            onClick={() => setTab(v)}
            className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${tab === v ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-950/30 dark:text-brand-300' : 'border-slate-200 dark:border-slate-700'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {rangeTab && (
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            setApplied({ from, to });
          }}
        >
          <div><label className="label">From</label><input type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
          <div><label className="label">To</label><input type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} /></div>
          <button className="btn-primary">Apply</button>
          <button type="button" className="btn-secondary" onClick={() => { setFrom(''); setTo(''); setApplied({ from: '', to: '' }); }}>Reset</button>
        </form>
      )}

      {error ? (
        <div className="card p-6 text-sm text-red-600">{error}</div>
      ) : !data || data.tab !== tab ? (
        <FullPageSpinner />
      ) : tab === 'distance' ? (
        <Distance data={data} />
      ) : tab === 'utilization' ? (
        <Utilization data={data} />
      ) : tab === 'routes' ? (
        <Routes data={data} />
      ) : (
        <Delayed data={data} />
      )}
    </div>
  );
}