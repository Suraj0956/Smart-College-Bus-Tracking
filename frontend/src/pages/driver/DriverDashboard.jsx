import { Bus, Play, Square, Satellite, FlaskConical } from 'lucide-react';
import LiveMap from '../../components/LiveMap';
import StatusBadge from '../../components/StatusBadge';
import EmptyState from '../../components/EmptyState';
import SosButton from '../../components/SosButton';
import Spinner, { FullPageSpinner } from '../../components/Spinner';
import useDriverTrip from '../../hooks/useDriverTrip';
import { useToast } from '../../context/ToastContext';
import { timeAgo } from '../../utils/format';

const GPS_TONE = {
  IDLE: 'gray', REQUESTING: 'blue', ACTIVE: 'green', SIMULATED: 'amber',
  DENIED: 'red', UNAVAILABLE: 'red', ERROR: 'red',
};
const GPS_LABEL = {
  IDLE: 'Not tracking', REQUESTING: 'Requesting GPS permission...', ACTIVE: 'Real GPS active',
  SIMULATED: 'Simulated GPS', DENIED: 'GPS permission denied', UNAVAILABLE: 'GPS unavailable', ERROR: 'GPS error',
};
const SPEEDS = [1, 5, 10, 20];

export default function DriverDashboard() {
  const d = useDriverTrip();
  const toast = useToast();

  if (d.loading) return <FullPageSpinner />;
  if (d.error) {
    return (
      <div className="card p-6">
        <p className="text-sm text-red-600">{d.error}</p>
        <button className="btn-secondary mt-4" onClick={d.reload}>Try again</button>
      </div>
    );
  }
  if (!d.bus) {
    return (
      <div className="card">
        <EmptyState icon={Bus} title="No bus assigned" message="Ask an administrator to assign a bus to your account." />
      </div>
    );
  }
  if (!d.route) {
    return (
      <div className="card">
        <EmptyState icon={Bus} title="No route assigned" message="Your bus has no route yet. Ask an administrator." />
      </div>
    );
  }

  const stops = d.route.routeStops.map((rs) => ({ ...rs.stop, sequence: rs.sequence }));
  const active = !!d.trip;
  const sim = d.mode === 'sim';

  const start = async () => {
    const r = await d.startTrip();
    if (!r.ok) toast.error('Could not start trip', r.message);
    else toast.success('Trip started');
  };
  const end = async () => {
    const r = await d.endTrip();
    if (!r.ok) toast.error('Could not end trip', r.message);
    else toast.success('Trip ended', 'Location sharing has stopped.');
  };

  const serverLink = d.socketUp ? 'Connected' : 'Disconnected';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Driver console</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {d.bus.busNumber} · {d.route.name}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge tone={active ? 'green' : 'gray'} dot>{active ? 'Trip active' : 'No active trip'}</StatusBadge>
          <StatusBadge tone={GPS_TONE[d.gps]} dot>{GPS_LABEL[d.gps]}</StatusBadge>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <LiveMap
          className="h-[420px] lg:col-span-2 lg:h-[560px]"
          stops={stops}
          bus={d.busPos}
          busNumber={d.bus.busNumber}
          isSimulated={active && d.trip.isSimulated}
        />

        <div className="space-y-6">
          <div className="card space-y-4 p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Trip control</p>

            {!active && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => d.setMode('gps')}
                  className={`rounded-xl border p-3 text-left text-sm transition ${!sim ? 'border-brand-500 bg-brand-50 dark:bg-brand-950/30' : 'border-slate-200 dark:border-slate-700'}`}
                >
                  <Satellite className="mb-1 h-5 w-5 text-emerald-600" />
                  <span className="block font-semibold">Real GPS</span>
                  <span className="text-xs text-slate-500">Uses this device</span>
                </button>
                <button
                  onClick={() => d.setMode('sim')}
                  className={`rounded-xl border p-3 text-left text-sm transition ${sim ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/30' : 'border-slate-200 dark:border-slate-700'}`}
                >
                  <FlaskConical className="mb-1 h-5 w-5 text-amber-600" />
                  <span className="block font-semibold">Simulation</span>
                  <span className="text-xs text-slate-500">Demo only</span>
                </button>
              </div>
            )}

            {!active ? (
              <button className="btn-primary w-full !py-3" onClick={start} disabled={d.busy}>
                {d.busy ? <Spinner className="h-4 w-4" /> : <Play className="h-5 w-5" />}
                Start {sim ? 'simulated ' : ''}trip
              </button>
            ) : (
              <button className="btn-secondary w-full !py-3" onClick={end} disabled={d.busy}>
                {d.busy ? <Spinner className="h-4 w-4" /> : <Square className="h-5 w-5" />}
                End trip
              </button>
            )}

            {sim && (
              <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
                Simulation sends made-up positions along your route. Students and admins see it labelled "Simulated".
                It is not real tracking.
              </p>
            )}
            {d.gpsMessage && (
              <p className="rounded-lg bg-red-50 p-3 text-xs text-red-700 dark:bg-red-950/30 dark:text-red-300">{d.gpsMessage}</p>
            )}
          </div>

          {active && d.trip.isSimulated && (
            <div className="card space-y-4 p-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Simulator</p>
              <div>
                <p className="mb-2 text-sm font-medium">Speed (time-lapse)</p>
                <div className="grid grid-cols-4 gap-2">
                  {SPEEDS.map((s) => (
                    <button
                      key={s}
                      onClick={() => d.setFactor(s)}
                      className={`rounded-lg border py-1.5 text-sm font-semibold ${d.factor === s ? 'border-amber-500 bg-amber-50 text-amber-700 dark:bg-amber-950/30' : 'border-slate-200 dark:border-slate-700'}`}
                    >
                      {s}x
                    </button>
                  ))}
                </div>
              </div>
              <label className="flex items-center justify-between text-sm">
                Send overspeed (75 km/h)
                <input type="checkbox" checked={d.overspeed} onChange={(e) => d.setOverspeed(e.target.checked)} className="h-4 w-4" />
              </label>
              <label className="flex items-center justify-between text-sm">
                Drift off route
                <input type="checkbox" checked={d.offRoute} onChange={(e) => d.setOffRoute(e.target.checked)} className="h-4 w-4" />
              </label>
              <div>
                <div className="mb-1 flex justify-between text-xs text-slate-500">
                  <span>Route progress</span>
                  <span>{Math.round(d.progress * 100)}%</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div className="h-full bg-amber-500 transition-all" style={{ width: `${d.progress * 100}%` }} />
                </div>
                {d.simDone && <p className="mt-2 text-xs text-slate-500">Reached the final stop. You can end the trip.</p>}
              </div>
            </div>
          )}

          <div className="card p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Connection</p>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-slate-500">Server link</dt>
                <dd className={`font-semibold ${d.socketUp ? 'text-emerald-600' : 'text-red-600'}`}>{serverLink}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Updates sent</dt><dd className="font-semibold">{d.sentCount}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Last sent</dt>
                <dd className="font-semibold">{d.lastSent ? timeAgo(d.lastSent) : '-'}</dd></div>
              {d.accuracy != null && (
                <div className="flex justify-between"><dt className="text-slate-500">GPS accuracy</dt><dd className="font-semibold">±{d.accuracy} m</dd></div>
              )}
            </dl>
            {d.sendError && <p className="mt-3 text-xs text-red-600">{d.sendError}</p>}
          </div>

          <SosButton onSend={d.sendSos} />
        </div>
      </div>
    </div>
  );
}