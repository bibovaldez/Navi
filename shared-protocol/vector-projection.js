/**
 * Fast Local-Tangent-Plane Vector Map Projection for Xiaomi Smart Band 10 (212x520)
 *
 * Zero-allocation hot path using reusable Float32Array output buffers so the Band 10
 * RTOS garbage collector stays idle during 60Hz/adaptive canvas redraws.
 */

const DEG2RAD = Math.PI / 180;
const METERS_PER_DEG_LAT = 111320;

/**
 * Compute adaptive map scale (pixels per meter) based on distance to next turn and speed.
 * Automatically zooms in smoothly when approaching an intersection.
 */
export function computeAutoZoomPxPerMeter(distToTurnM, speedMps) {
  if (distToTurnM <= 45) return 2.2;      // Tight intersection zoom (~95m visible width)
  if (distToTurnM <= 120) return 1.5;     // Approach zoom
  if (distToTurnM <= 250) return 1.05;    // Urban cruising
  if (speedMps > 18) return 0.55;         // Highway zoom out
  return 0.85;                            // Standard city view
}

/**
 * Project WGS84 route polyline [lat, lon] into Band 10 screen coordinates (212x520)
 * centered at (anchorX, anchorY) with heading-up rotation.
 *
 * Writes x,y pairs into pre-allocated `outBuf` (Float32Array) and returns point count.
 */
export function projectRouteToScreen(
  routePoints,
  userLat,
  userLon,
  headingDeg,
  pxPerMeter,
  anchorX,
  anchorY,
  outBuf
) {
  const n = routePoints.length;
  if (n === 0) return 0;

  const cosLat = Math.cos(userLat * DEG2RAD);
  const metersPerDegLon = METERS_PER_DEG_LAT * cosLat;
  const rad = headingDeg * DEG2RAD;
  const cosH = Math.cos(rad);
  const sinH = Math.sin(rad);

  let written = 0;
  const maxPoints = outBuf.length >> 1;

  for (let i = 0; i < n && written < maxPoints; i++) {
    const pt = routePoints[i];
    const eastM = (pt[1] - userLon) * metersPerDegLon;
    const northM = (pt[0] - userLat) * METERS_PER_DEG_LAT;

    // Rotate by -heading so forward direction is UP (-Y on canvas)
    const rx = eastM * cosH - northM * sinH;
    const ry = eastM * sinH + northM * cosH;

    outBuf[written * 2] = anchorX + rx * pxPerMeter;
    outBuf[written * 2 + 1] = anchorY - ry * pxPerMeter;
    written++;
  }
  return written;
}

/**
 * Compute Haversine distance in meters between two [lat, lon] points.
 */
export function haversineMeters(lat1, lon1, lat2, lon2) {
  const dLat = (lat2 - lat1) * DEG2RAD;
  const dLon = (lon2 - lon1) * DEG2RAD;
  const a =
    Math.sin(dLat * 0.5) * Math.sin(dLat * 0.5) +
    Math.cos(lat1 * DEG2RAD) * Math.cos(lat2 * DEG2RAD) * Math.sin(dLon * 0.5) * Math.sin(dLon * 0.5);
  return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Compute initial bearing (0..360 deg) from point A to point B.
 */
export function bearingDegrees(lat1, lon1, lat2, lon2) {
  const y = Math.sin((lon2 - lon1) * DEG2RAD) * Math.cos(lat2 * DEG2RAD);
  const x =
    Math.cos(lat1 * DEG2RAD) * Math.sin(lat2 * DEG2RAD) -
    Math.sin(lat1 * DEG2RAD) * Math.cos(lat2 * DEG2RAD) * Math.cos((lon2 - lon1) * DEG2RAD);
  return ((Math.atan2(y, x) / DEG2RAD) + 360) % 360;
}

/**
 * Compute perpendicular cross-track distance (meters) from user to nearest route segment.
 * Used for missed-turn / off-route detection (triggers automatic rerouting when > threshold).
 */
export function crossTrackDistanceMeters(userLat, userLon, routePoints) {
  if (!routePoints || routePoints.length < 2) return 0;
  let minDist = Infinity;
  const cosLat = Math.cos(userLat * DEG2RAD);
  const mLon = METERS_PER_DEG_LAT * cosLat;

  for (let i = 0; i < routePoints.length - 1; i++) {
    const ax = (routePoints[i][1] - userLon) * mLon;
    const ay = (routePoints[i][0] - userLat) * METERS_PER_DEG_LAT;
    const bx = (routePoints[i + 1][1] - userLon) * mLon;
    const by = (routePoints[i + 1][0] - userLat) * METERS_PER_DEG_LAT;

    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    let t = 0;
    if (lenSq > 0.0001) {
      t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lenSq));
    }
    const px = ax + t * dx;
    const py = ay + t * dy;
    const d = Math.hypot(px, py);
    if (d < minDist) minDist = d;
  }
  return minDist;
}
