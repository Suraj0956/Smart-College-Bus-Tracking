import { useEffect, useState } from 'react';
import { Route as RouteIcon } from 'lucide-react';
import api, { errorMessage } from '../../services/api';
import EmptyState from '../../components/EmptyState';
import StatusBadge from '../../components/StatusBadge';
import { FullPageSpinner } from '../../components/Spinner';
import useStudentTracking from '../../hooks/useStudentTracking';

export default function StudentRoute() {
  const { loading, error, route, pickupStop, etas, trip } = useStudentTracking();

  if (loading) return <FullPageSpinner />;
  if (error) return <div className="card p-6 text-sm text-red-600">{error}</div>;
  if (!route) {
    return (
      <div className="card">
        <EmptyState icon={RouteIcon} title="No route" message="No route is assigned to your bus yet." />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Route and stops</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">{route.name}</p>
      </div>
      <div className="card divide-y divide-slate-100 dark:divide-slate-800">
        {route.routeStops.map((rs) => {
          const e = etas.find((x) => x.stopId === rs.stop.id);
          const mine = pickupStop && pickupStop.id === rs.stop.id;
          return (
            <div key={rs.id} className="flex items-center gap-4 p-4">
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white ${mine ? 'bg-emerald-600' : 'bg-brand-600'}`}>
                {rs.sequence}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{rs.stop.name}</p>
                <p className="text-xs text-slate-500">
                  {rs.scheduledOffsetMin != null ? `Scheduled +${rs.scheduledOffsetMin} min after start` : 'No schedule'}
                </p>
              </div>
              {mine && <StatusBadge tone="green">Your stop</StatusBadge>}
              {trip && e && (
                e.passed ? (
                  <StatusBadge tone="gray">Passed</StatusBadge>
                ) : (
                  <StatusBadge tone="blue">{e.etaMin != null ? `${Math.max(e.etaMin, 1)} min` : '-'}</StatusBadge>
                )
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}