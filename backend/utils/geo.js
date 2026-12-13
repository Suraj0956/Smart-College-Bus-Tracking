const R = 6371; // Earth radius, km
const rad = (d) => (d * Math.PI) / 180;

function haversineKm(lat1, lon1, lat2, lon2) {
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

// Distance from the start of the polyline to each point, in km.
function cumulativeKm(points) {
  const out = [0];
  for (let i = 1; i < points.length; i++) {
    out.push(
      out[i - 1] +
        haversineKm(points[i - 1].latitude, points[i - 1].longitude, points[i].latitude, points[i].longitude)
    );
  }
  return out;
}

// Finds the closest point on the polyline to (lat, lon).
// Returns alongKm (distance from route start to that point) and offKm (distance from the route line).
function projectOnPolyline(points, cum, lat, lon) {
  if (points.length === 0) return { alongKm: 0, offKm: 0, segmentIndex: -1 };
  if (points.length === 1) {
    return { alongKm: 0, offKm: haversineKm(points[0].latitude, points[0].longitude, lat, lon), segmentIndex: 0 };
  }
  const cosLat = Math.cos(rad(lat));
  const xy = (la, lo) => ({ x: rad(lo) * cosLat * R, y: rad(la) * R });
  const p = xy(lat, lon);

  let best = { offKm: Infinity, alongKm: 0, segmentIndex: 0 };
  for (let i = 0; i < points.length - 1; i++) {
    const a = xy(points[i].latitude, points[i].longitude);
    const b = xy(points[i + 1].latitude, points[i + 1].longitude);
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const len2 = abx * abx + aby * aby;
    let t = len2 === 0 ? 0 : ((p.x - a.x) * abx + (p.y - a.y) * aby) / len2;
    t = Math.max(0, Math.min(1, t));
    const off = Math.hypot(p.x - (a.x + t * abx), p.y - (a.y + t * aby));
    if (off < best.offKm) {
      best = { offKm: off, alongKm: cum[i] + t * (cum[i + 1] - cum[i]), segmentIndex: i };
    }
  }
  return best;
}

module.exports = { haversineKm, cumulativeKm, projectOnPolyline };