import { Bus, Clock, MapPinned, Phone, Radio, User } from 'lucide-react';
import LiveMap from '../../components/LiveMap';
import StatusBadge from '../../components/StatusBadge';
import EmptyState from '../../components/EmptyState';
import { FullPageSpinner } from '../../components/Spinner';
import useStudentTracking from '../../hooks/useStudentTracking';
import { formatTime, timeAgo } from '../../utils/format';

const GPS_TONE = { LIVE: 'green', STALE: 'amber', WAITING: 'blue', NO_TRIP: 'gray' };
const GPS_LABEL = {
  LIVE: 'GPS live',
  STALE: 'GPS signal lost',
  WAITING: 'Waiting for first location',
  NO_TRIP: 'No active trip',
};

export default function StudentDashboard() {
  const t = useStudentTracking();

  if (t.loading) return <FullPageSpinner />;
  if (t.error) {
    return (
      <div className="card p-6">
        <p className="text-sm text-red-600">{t.error}</p>
        <button className="btn-secondary mt-4" onClick={t.reload}>Try again</button>
      </div>
    );
  }
  if (!t.bus) {
    return (
      <div className="card">
        <EmptyState
          icon={Bus}
          title="No bus assigned yet"
          message="Your transport office has not assigned a bus and pickup stop to your account."
        />
      </div>
    );
  }

  const stops = t.route ? t.route.routeStops.map((rs) => ({ ...rs.stop, sequence: rs.sequence })) : [];
  const eta = t.myEta;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Track my bus</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {t.bus.busNumber} · {t.bus.route ? t.bus.route.name : 'No route'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {t.trip && t.trip.isSimulated && <StatusBadge tone="amber">Simulated</StatusBadge>}
          <StatusBadge tone={GPS_TONE[t.gps]} dot>{GPS_LABEL[t.gps]}</StatusBadge>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <LiveMap
          className="h-[420px] lg:col-span-2 lg:h-[560px]"
          stops={stops}
          pickupStopId={t.pickupStop ? t.pickupStop.id : null}
          bus={t.location}
          busNumber={t.bus.busNumber}
          isSimulated={t.trip ? t.trip.isSimulated : false}
        />

        <div className="space-y-6">
          <div className="card p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Your pickup stop
            </p>
            {t.pickupStop ? (
              <>
                <p className="mt-1 text-lg font-semibold">{t.pickupStop.name}</p>
                {t.trip && eta ? (
                  eta.passed ? (
                    <p className="mt-3 text-sm text-slate-500">The bus has already passed your stop.</p>
                  ) : (
                    <div className="mt-3 flex items-end gap-6">
                      <div>
                        <p className="text-3xl font-bold text-brand-600 dark:text-brand-400">
                          {eta.etaMin != null ? Math.max(eta.etaMin, 1) : '-'}
                          <span className="ml-1 text-base font-medium">min</span>
                        </p>
                        <p className="text-xs text-slate-500">Estimated arrival</p>
                      </div>
                      <div>
                        <p className="text-xl font-semibold">{eta.distanceKm} km</p>
                        <p className="text-xs text-slate-500">By route</p>
                      </div>
                    </div>
                  )
                ) : (
                  <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
                    Arrival time appears when your bus starts its trip.
                  </p>
                )}
                {t.trip && eta && !eta.passed && (
                  <p className="mt-3 text-xs text-slate-400">
                    Estimate based on the bus's recent average speed ({t.location ? t.location.avgSpeedKmh : '-'} km/h).
                  </p>
                )}
              </>
            ) : (
              <p className="mt-2 text-sm text-slate-500">No pickup stop assigned yet.</p>
            )}
          </div>

          <div className="card p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Trip status
            </p>
            <dl className="mt-3 space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <dt className="flex items-center gap-2 text-slate-500"><Radio className="h-4 w-4" /> Status</dt>
                <dd className="font-semibold">{t.trip ? 'On the way' : 'Not started'}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="flex items-center gap-2 text-slate-500"><Clock className="h-4 w-4" /> Last update</dt>
                <dd className="font-semibold">{t.lastUpdate ? `${formatTime(t.lastUpdate)} (${timeAgo(t.lastUpdate)})` : '-'}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="flex items-center gap-2 text-slate-500"><MapPinned className="h-4 w-4" /> Speed</dt>
                <dd className="font-semibold">
                  {t.location && t.location.speedKmh != null ? `${Math.round(t.location.speedKmh)} km/h` : '-'}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">On route</dt>
                <dd className="font-semibold">{t.location ? (t.location.onRoute ? 'Yes' : 'No, off route') : '-'}</dd>
              </div>
            </dl>
          </div>

          <div className="card p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Driver and bus
            </p>
            <div className="mt-3 space-y-3 text-sm">
              <p className="flex items-center gap-2">
                <User className="h-4 w-4 text-slate-400" />
                {t.bus.driver ? t.bus.driver.user.name : 'No driver assigned'}
              </p>
              {t.bus.driver && t.bus.driver.user.phone && (
                <a href={`tel:${t.bus.driver.user.phone}`} className="flex items-center gap-2 text-brand-600 dark:text-brand-400">
                  <Phone className="h-4 w-4" /> {t.bus.driver.user.phone}
                </a>
              )}
              <p className="flex items-center gap-2 text-slate-500">
                <Bus className="h-4 w-4" /> {t.bus.busNumber} · {t.bus.registrationNo}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}