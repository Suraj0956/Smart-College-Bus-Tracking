const R = 6371000; // Earth radius in metres
const rad = (d) => (d * Math.PI) / 180;

export function haversineM(a, b) {
  const dLat = rad(b.latitude - a.latitude);
  const dLon = rad(b.longitude - a.longitude);
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(x)));
}

// Distance from the start of the polyline to each point, in metres.
export function cumulativeM(points) {
  const out = [0];
  for (let i = 1; i < points.length; i++) out.push(out[i - 1] + haversineM(points[i - 1], points[i]));
  return out;
}

// The point that is d metres along the polyline.
export function pointAtM(points, cum, d) {
  if (points.length === 0) return null;
  if (d <= 0) return points[0];
  for (let i = 1; i < points.length; i++) {
    if (d <= cum[i]) {
      const seg = cum[i] - cum[i - 1];
      const t = seg > 0 ? (d - cum[i - 1]) / seg : 0;
      return {
        latitude: points[i - 1].latitude + t * (points[i].latitude - points[i - 1].latitude),
        longitude: points[i - 1].longitude + t * (points[i].longitude - points[i - 1].longitude),
      };
    }
  }
  return points[points.length - 1];
}