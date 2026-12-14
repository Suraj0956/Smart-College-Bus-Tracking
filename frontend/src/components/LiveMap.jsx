import { useEffect, useRef, useState } from 'react';
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import { LocateFixed, Maximize2, Navigation } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { formatTime } from '../utils/format';

// Marker icons are drawn with HTML, so no image files are needed.
const stopIcon = (n, mine) =>
  L.divIcon({
    className: 'map-pin',
    html: `<div style="display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:50%;
      background:${mine ? '#f59e0b' : '#0d9488'};color:#fff;font:600 12px Inter,sans-serif;
      border:3px solid #fff;box-shadow:0 1px 6px rgba(0,0,0,.35)">${n}</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -14],
  });

const busIcon = (simulated) =>
  L.divIcon({
    className: 'map-pin',
    html: `<div style="display:flex;align-items:center;justify-content:center;width:42px;height:42px;border-radius:50%;
      background:#fff;border:4px solid ${simulated ? '#d97706' : '#16a34a'};
      box-shadow:0 2px 10px rgba(0,0,0,.4);font-size:20px">🚌</div>`,
    iconSize: [42, 42],
    iconAnchor: [21, 21],
    popupAnchor: [0, -22],
  });

const meIcon = L.divIcon({
  className: 'map-pin',
  html: `<div style="width:16px;height:16px;border-radius:50%;background:#2563eb;border:3px solid #fff;box-shadow:0 0 0 6px rgba(37,99,235,.25)"></div>`,
  iconSize: [16, 16],
  iconAnchor: [8, 8],
});

function FitRoute({ points }) {
  const map = useMap();
  const key = points.map((p) => p.join(',')).join('|');
  useEffect(() => {
    const t = setTimeout(() => {
      map.invalidateSize();
      if (points.length > 1) map.fitBounds(points, { padding: [40, 40], maxZoom: 16 });
      else if (points.length === 1) map.setView(points[0], 15);
    }, 150);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map]);
  return null;
}

function FollowBus({ position, follow, onUserDrag }) {
  const map = useMap();
  useMapEvents({ dragstart: onUserDrag });
  const lat = position ? position[0] : null;
  const lon = position ? position[1] : null;
  useEffect(() => {
    if (follow && lat != null) map.panTo([lat, lon], { animate: true });
  }, [follow, lat, lon, map]);
  return null;
}

function Controls({ follow, onToggleFollow, hasBus, points }) {
  const map = useMap();
  const toast = useToast();
  const box = useRef(null);
  const [me, setMe] = useState(null);
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    if (box.current) {
      L.DomEvent.disableClickPropagation(box.current);
      L.DomEvent.disableScrollPropagation(box.current);
    }
  }, []);

  const locate = () => {
    if (!navigator.geolocation) return toast.error('Location not supported', 'Your browser has no geolocation.');
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const p = [pos.coords.latitude, pos.coords.longitude];
        setMe(p);
        setLocating(false);
        map.flyTo(p, Math.max(map.getZoom(), 15));
      },
      (err) => {
        setLocating(false);
        toast.error('Could not get your location', err.code === 1 ? 'Location permission was denied.' : err.message);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const btn =
    'flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-soft hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200';

  return (
    <>
      {me && (
        <Marker position={me} icon={meIcon}>
          <Popup>You are here</Popup>
        </Marker>
      )}
      <div ref={box} className="absolute right-3 top-3 z-[1000] flex flex-col gap-2">
        <button
          className={btn}
          title="Fit route"
          aria-label="Fit route"
          onClick={() => points.length > 1 && map.fitBounds(points, { padding: [40, 40], maxZoom: 16 })}
        >
          <Maximize2 className="h-5 w-5" />
        </button>
        <button
          className={`${btn} ${follow ? '!border-brand-500 !text-brand-600' : ''}`}
          title={follow ? 'Stop following the bus' : 'Follow the bus'}
          aria-label="Follow the bus"
          aria-pressed={follow}
          disabled={!hasBus}
          onClick={onToggleFollow}
        >
          <Navigation className="h-5 w-5" />
        </button>
        <button className={btn} title="My location" aria-label="My location" disabled={locating} onClick={locate}>
          <LocateFixed className="h-5 w-5" />
        </button>
      </div>
    </>
  );
}

// stops: [{ id, name, sequence, latitude, longitude }]  bus: live location payload or null
export default function LiveMap({ stops = [], pickupStopId, bus, busNumber, isSimulated, className = '' }) {
  const [follow, setFollow] = useState(true);
  const points = stops.map((s) => [s.latitude, s.longitude]);
  const busPos = bus ? [bus.latitude, bus.longitude] : null;
  const center = busPos || points[0] || [26.85, 80.94];

  return (
    <div className={`card relative isolate overflow-hidden ${className}`}>
      <MapContainer center={center} zoom={13} scrollWheelZoom className="h-full w-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {points.length > 1 && <Polyline positions={points} pathOptions={{ color: '#0d9488', weight: 6, opacity: 0.8 }} />}

        {stops.map((s) => {
          const mine = s.id === pickupStopId;
          return (
            <Marker key={s.id} position={[s.latitude, s.longitude]} icon={stopIcon(s.sequence, mine)}>
              <Popup>
                <strong>{s.name}</strong>
                <br />
                Stop {s.sequence}
                {mine ? ' (your pickup stop)' : ''}
              </Popup>
            </Marker>
          );
        })}

        {busPos && (
          <Marker position={busPos} icon={busIcon(isSimulated)} zIndexOffset={1000}>
            <Popup>
              <strong>{busNumber || bus.busNumber}</strong>
              <br />
              Speed: {bus.speedKmh != null ? `${Math.round(bus.speedKmh)} km/h` : 'n/a'}
              <br />
              Source: {isSimulated ? 'Simulated GPS' : 'Real GPS'}
              <br />
              Updated: {formatTime(bus.recordedAt)}
            </Popup>
          </Marker>
        )}

        <FitRoute points={points} />
        <FollowBus position={busPos} follow={follow} onUserDrag={() => setFollow(false)} />
        <Controls follow={follow} onToggleFollow={() => setFollow((f) => !f)} hasBus={!!busPos} points={points} />
      </MapContainer>

      {isSimulated && busPos && (
        <div className="pointer-events-none absolute left-3 top-3 z-[1000] rounded-lg bg-amber-500 px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-white shadow">
          Simulated GPS
        </div>
      )}
    </div>
  );
}