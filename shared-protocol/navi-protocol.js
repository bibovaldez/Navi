/**
 * NAVI Wire Protocol v1 — Ultra-Compact Delta Navigation Protocol
 * Designed for Xiaomi Smart Band 10 (Xiaomi Vela @system.interconnect / BLE MTU constraints)
 *
 * Key optimizations:
 * - Short 1-2 char JSON keys reduce payload size by ~65% vs verbose JSON
 * - Full route geometry ("r") is transmitted ONLY on route start or reroute (delta mode)
 * - Position/distance ticks ("t") are ~70-120 bytes (fits in a single BLE 5.x MTU packet)
 * - Monotonic sequence numbers ("seq") & timestamps ("ts") reject out-of-order / stale frames
 * - Adaptive update throttling based on speed & distance to next maneuver
 */

export const MANEUVER = Object.freeze({
  STRAIGHT: 0,
  SLIGHT_LEFT: 1,
  LEFT: 2,
  SHARP_LEFT: 3,
  SLIGHT_RIGHT: 4,
  RIGHT: 5,
  SHARP_RIGHT: 6,
  UTURN_LEFT: 7,
  UTURN_RIGHT: 8,
  ROUNDABOUT_1: 9,
  ROUNDABOUT_2: 10,
  ROUNDABOUT_3: 11,
  ROUNDABOUT_4: 12,
  MERGE: 13,
  KEEP_LEFT: 14,
  KEEP_RIGHT: 15,
  ARRIVE: 16,
  REROUTING: 17,
  GPS_LOST: 18
});

export const NAV_MODE = Object.freeze({
  LIVE_MAP: 0,
  TURN_BY_TURN: 1,
  ULTRA_MINIMAL: 2
});

export const TRAVEL_MODE = Object.freeze({
  WALK: 'walk',
  BIKE: 'bike',
  MOTO: 'moto',
  DRIVE: 'drive'
});

export const STALE_THRESHOLD_MS = 5000;
export const CRITICAL_STALE_MS = 12000;

/**
 * Compute adaptive update interval (ms) to minimize BLE traffic and battery drain.
 * - Stationary (speed < 0.4 m/s): 2500ms
 * - Low battery mode: 2x interval (min 1500ms)
 * - Approaching turn (< 60m): 350ms for crisp turn timing
 * - Approaching turn (< 200m): 600ms
 * - Cruising straight: 1200ms
 */
export function computeAdaptiveIntervalMs({ speedMps, distToTurnM, lowBattery = false, gpsLost = false }) {
  if (gpsLost) return 2000;
  let base;
  if (speedMps < 0.4) {
    base = 2500;
  } else if (distToTurnM <= 60) {
    base = 350;
  } else if (distToTurnM <= 200) {
    base = 600;
  } else if (speedMps > 15) {
    base = 800;
  } else {
    base = 1200;
  }
  return lowBattery ? Math.max(1500, base * 2) : base;
}

/**
 * Quantize polyline coordinates to integer micro-degrees delta-encoded array
 * [lat0, lon0, dLat1, dLon1, ...] — saves ~55% vs raw float JSON arrays.
 */
export function encodeCompactRoute(points) {
  if (!points || points.length === 0) return [];
  const out = new Array(points.length * 2);
  let prevLat = Math.round(points[0][0] * 1e5);
  let prevLon = Math.round(points[0][1] * 1e5);
  out[0] = prevLat;
  out[1] = prevLon;
  for (let i = 1; i < points.length; i++) {
    const lat = Math.round(points[i][0] * 1e5);
    const lon = Math.round(points[i][1] * 1e5);
    out[i * 2] = lat - prevLat;
    out[i * 2 + 1] = lon - prevLon;
    prevLat = lat;
    prevLon = lon;
  }
  return out;
}

export function decodeCompactRoute(encoded) {
  if (!encoded || encoded.length < 2) return [];
  const count = encoded.length >> 1;
  const out = new Array(count);
  let lat = encoded[0];
  let lon = encoded[1];
  out[0] = [lat * 1e-5, lon * 1e-5];
  for (let i = 1; i < count; i++) {
    lat += encoded[i * 2];
    lon += encoded[i * 2 + 1];
    out[i] = [lat * 1e-5, lon * 1e-5];
  }
  return out;
}

/**
 * Build a full route-init packet (sent once per route or on reroute).
 */
export function buildRouteInitPacket({
  seq,
  ts,
  routeId,
  travelMode = TRAVEL_MODE.DRIVE,
  units = 'metric',
  destination,
  totalDistM,
  routePoints,
  upcomingManeuvers = []
}) {
  return {
    v: 1,
    k: 'init',
    q: seq,
    t: ts,
    id: routeId,
    tm: travelMode,
    u: units === 'imperial' ? 1 : 0,
    dst: (destination || '').slice(0, 28),
    td: Math.round(totalDistM),
    r: encodeCompactRoute(routePoints),
    // Preloaded upcoming maneuvers (up to 4) for instant zero-latency lookahead
    pm: upcomingManeuvers.slice(0, 4).map((m) => ({
      m: m.maneuver,
      d: Math.round(m.distM),
      s: (m.street || '').slice(0, 24),
      ex: m.roundaboutExit || 0
    }))
  };
}

/**
 * Build an incremental delta tick packet.
 * Only includes fields that changed since `lastSentState` (except essential position/distance).
 */
export function buildDeltaTickPacket(state, lastSentState) {
  const pkt = {
    v: 1,
    k: 'tick',
    q: state.seq,
    t: state.ts,
    la: Math.round(state.lat * 1e5),
    lo: Math.round(state.lon * 1e5),
    hd: Math.round(state.headingDeg) % 360,
    dm: Math.round(state.distToTurnM),
    rd: Math.round(state.remainingDistM),
    et: Math.round(state.etaSec)
  };

  if (!lastSentState || lastSentState.maneuver !== state.maneuver) {
    pkt.m = state.maneuver;
  }
  if (!lastSentState || lastSentState.nextManeuver !== state.nextManeuver) {
    pkt.nm = state.nextManeuver;
  }
  if (!lastSentState || lastSentState.nextStreet !== state.nextStreet) {
    pkt.ns = (state.nextStreet || '').slice(0, 26);
  }
  if (!lastSentState || lastSentState.currentStreet !== state.currentStreet) {
    pkt.cs = (state.currentStreet || '').slice(0, 26);
  }
  if (!lastSentState || lastSentState.roundaboutExit !== state.roundaboutExit) {
    pkt.ex = state.roundaboutExit || 0;
  }
  if (!lastSentState || lastSentState.progressPct !== Math.round(state.progressPct)) {
    pkt.pg = Math.max(0, Math.min(100, Math.round(state.progressPct)));
  }
  if (!lastSentState || lastSentState.speedMps !== Math.round(state.speedMps * 10)) {
    pkt.sp = Math.round(state.speedMps * 10); // decimeters/sec
  }
  if (state.hapticCue && (!lastSentState || lastSentState.hapticCueId !== state.hapticCueId)) {
    pkt.hp = state.hapticCue;
  }
  if (state.paused !== (lastSentState ? lastSentState.paused : false)) {
    pkt.ps = state.paused ? 1 : 0;
  }
  if (state.gpsLost !== (lastSentState ? lastSentState.gpsLost : false)) {
    pkt.gl = state.gpsLost ? 1 : 0;
  }
  if (state.rerouting !== (lastSentState ? lastSentState.rerouting : false)) {
    pkt.rr = state.rerouting ? 1 : 0;
  }
  if (state.theme !== (lastSentState ? lastSentState.theme : 'night')) {
    pkt.th = state.theme === 'day' ? 1 : 0;
  }
  if (state.lowBattery !== (lastSentState ? lastSentState.lowBattery : false)) {
    pkt.lb = state.lowBattery ? 1 : 0;
  }
  return pkt;
}

/**
 * Stateful receiver for the Band 10 (and Simulator).
 * Handles out-of-order rejection, delta merging, and stale-data detection.
 */
export class NaviStateReceiver {
  constructor() {
    this.reset();
  }

  reset() {
    this.lastSeq = -1;
    this.lastReceivedAt = 0;
    this.lastPacketTs = 0;
    this.connected = false;
    this.routeId = null;
    this.routePoints = [];
    this.preloadedManeuvers = [];
    this.state = {
      lat: 0,
      lon: 0,
      headingDeg: 0,
      maneuver: MANEUVER.STRAIGHT,
      nextManeuver: MANEUVER.STRAIGHT,
      distToTurnM: 0,
      remainingDistM: 0,
      totalDistM: 0,
      etaSec: 0,
      progressPct: 0,
      speedMps: 0,
      currentStreet: '',
      nextStreet: '',
      destination: '',
      roundaboutExit: 0,
      travelMode: TRAVEL_MODE.DRIVE,
      units: 'metric',
      paused: false,
      gpsLost: false,
      rerouting: false,
      theme: 'night',
      lowBattery: false,
      hapticCue: null
    };
  }

  /**
   * Apply an incoming packet (JSON string or object).
   * Returns { accepted: boolean, reason?: string, haptic?: string }
   */
  applyPacket(raw, nowMs = Date.now()) {
    const pkt = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!pkt || pkt.v !== 1) {
      return { accepted: false, reason: 'invalid_version' };
    }
    if (typeof pkt.q === 'number' && pkt.q <= this.lastSeq && pkt.k !== 'init') {
      return { accepted: false, reason: 'out_of_order' };
    }
    // Discard packets already stale on arrival (> 8s old)
    if (typeof pkt.t === 'number' && nowMs - pkt.t > 8000 && pkt.k === 'tick') {
      return { accepted: false, reason: 'expired_on_arrival' };
    }

    this.lastSeq = pkt.q ?? this.lastSeq + 1;
    this.lastReceivedAt = nowMs;
    this.lastPacketTs = pkt.t ?? nowMs;
    this.connected = true;

    if (pkt.k === 'init') {
      this.routeId = pkt.id;
      this.routePoints = decodeCompactRoute(pkt.r);
      this.preloadedManeuvers = pkt.pm || [];
      this.state.travelMode = pkt.tm || TRAVEL_MODE.DRIVE;
      this.state.units = pkt.u === 1 ? 'imperial' : 'metric';
      this.state.destination = pkt.dst || '';
      this.state.totalDistM = pkt.td || 0;
      this.state.remainingDistM = pkt.td || 0;
      this.state.rerouting = false;
      return { accepted: true, kind: 'init' };
    }

    if (pkt.k === 'tick') {
      const s = this.state;
      if (pkt.la !== undefined) s.lat = pkt.la * 1e-5;
      if (pkt.lo !== undefined) s.lon = pkt.lo * 1e-5;
      if (pkt.hd !== undefined) s.headingDeg = pkt.hd;
      if (pkt.dm !== undefined) s.distToTurnM = pkt.dm;
      if (pkt.rd !== undefined) s.remainingDistM = pkt.rd;
      if (pkt.et !== undefined) s.etaSec = pkt.et;
      if (pkt.m !== undefined) s.maneuver = pkt.m;
      if (pkt.nm !== undefined) s.nextManeuver = pkt.nm;
      if (pkt.ns !== undefined) s.nextStreet = pkt.ns;
      if (pkt.cs !== undefined) s.currentStreet = pkt.cs;
      if (pkt.ex !== undefined) s.roundaboutExit = pkt.ex;
      if (pkt.pg !== undefined) s.progressPct = pkt.pg;
      if (pkt.sp !== undefined) s.speedMps = pkt.sp * 0.1;
      if (pkt.ps !== undefined) s.paused = pkt.ps === 1;
      if (pkt.gl !== undefined) s.gpsLost = pkt.gl === 1;
      if (pkt.rr !== undefined) s.rerouting = pkt.rr === 1;
      if (pkt.th !== undefined) s.theme = pkt.th === 1 ? 'day' : 'night';
      if (pkt.lb !== undefined) s.lowBattery = pkt.lb === 1;
      s.hapticCue = pkt.hp || null;
      return { accepted: true, kind: 'tick', haptic: s.hapticCue };
    }

    return { accepted: false, reason: 'unknown_kind' };
  }

  getFreshness(nowMs = Date.now()) {
    if (!this.lastReceivedAt) return { status: 'waiting', ageMs: Infinity };
    const ageMs = nowMs - this.lastReceivedAt;
    if (!this.connected || ageMs >= CRITICAL_STALE_MS) {
      return { status: 'disconnected', ageMs };
    }
    if (ageMs >= STALE_THRESHOLD_MS) {
      return { status: 'stale', ageMs };
    }
    return { status: 'fresh', ageMs };
  }
}

/**
 * Format distance cleanly for the narrow 212px Band 10 screen.
 */
export function formatDistance(meters, units = 'metric') {
  const m = Math.max(0, meters || 0);
  if (units === 'imperial') {
    const feet = m * 3.28084;
    if (feet < 500) {
      const rounded = Math.max(10, Math.round(feet / 10) * 10);
      return { value: String(rounded), unit: 'ft' };
    }
    const miles = m / 1609.344;
    return { value: miles < 10 ? (Math.round(miles * 10) / 10).toFixed(1) : String(Math.round(miles)), unit: 'mi' };
  }
  if (m < 1000) {
    const rounded = m < 50 ? Math.max(5, Math.round(m / 5) * 5) : Math.round(m / 10) * 10;
    return { value: String(rounded), unit: 'm' };
  }
  const km = m / 1000;
  return { value: km < 10 ? (Math.round(km * 10) / 10).toFixed(1) : String(Math.round(km)), unit: 'km' };
}

export function formatEta(etaSec, nowMs = Date.now()) {
  if (!etaSec || etaSec <= 0) return { clock: '--:--', remain: '0 min' };
  const mins = Math.max(1, Math.round(etaSec / 60));
  const arrival = new Date(nowMs + etaSec * 1000);
  const hh = String(arrival.getHours()).padStart(2, '0');
  const mm = String(arrival.getMinutes()).padStart(2, '0');
  const remain = mins < 60 ? `${mins}m` : `${Math.floor(mins / 60)}h${mins % 60}m`;
  return { clock: `${hh}:${mm}`, remain };
}
