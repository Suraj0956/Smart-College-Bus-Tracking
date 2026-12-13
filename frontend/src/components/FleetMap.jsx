import { useEffect } from 'react';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import { formatTime } from '../utils/format';

const icon = (simulated, stale) =>
  L.divIcon({
    className: 'map-pin',
    html: `<div style="display:flex;align-items:center;justify-content:center;width:40px;height:40px;border-radius:50%;
      background:#fff;border:4px solid ${stale ? '#dc2626' : simulated ? '#d97706' : '#16a34a'};
      box-shadow:0 2px 10px rgba(0,0,0,.4);font-size:19px">🚌</div>`,
    iconSize: [40, 40],
    iconAnchor: [20, 20],
    popupAnchor: [0, -20],
  });

function FitFleet({ points }) {
  const map = useMap();
  const key = points.length;
  useEffect(() => {
    const t = setTimeout(() => {
      map.invalidateSize();
      if (points.length > 1) map.fitBounds(points, { padding: [60, 60], maxZoom: 15 });
      else if (points.length === 1) map.setView(points[0], 14);
    }, 150);
    return () => clearTimeout(t);
    // refit only when the number of buses changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map]);
  return null;
}

export default function FleetMap({ buses, className = '' }) {
  const withPos = buses.filter((b) => b.location);
  const points = withPos.map((b) => [b.location.latitude, b.location.longitude]);

  return (
    <div className={`card relative isolate overflow-hidden ${className}`}>
      <MapContainer center={points[0] || [26.85, 80.94]} zoom={12} scrollWheelZoom className="h-full w-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {withPos.map((b) => (
          <Marker
            key={b.busId}
            position={[b.location.latitude, b.location.longitude]}
            icon={icon(b.isSimulated, b.gps === 'STALE')}
          >
            <Popup>
              <strong>{b.busNumber}</strong>
              <br />
              {b.routeName}
              <br />
              Speed: {b.location.speedKmh != null ? `${Math.round(b.location.speedKmh)} km/h` : 'n/a'}
              <br />
              {b.isSimulated ? 'Simulated GPS' : 'Real GPS'} · {b.gps === 'STALE' ? 'signal lost' : 'live'}
              <br />
              Updated {formatTime(b.lastUpdate)}
            </Popup>
          </Marker>
        ))}
        <FitFleet points={points} />
      </MapContainer>
      {withPos.length === 0 && (
        <div className="pointer-events-none absolute inset-0 z-[1000] flex items-center justify-center">
          <p className="rounded-xl bg-white/90 px-4 py-2 text-sm font-medium text-slate-600 shadow dark:bg-slate-900/90 dark:text-slate-300">
            No buses are sharing location right now
          </p>
        </div>
      )}
    </div>
  );
}