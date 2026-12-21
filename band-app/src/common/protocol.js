/**
 * NAVI Band 10 Protocol & Offline Cache Adapter
 * Mirror of shared-protocol/navi-protocol.js optimized for Xiaomi Vela JS engine.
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

export const STALE_MS = 5000;
export const DISCONNECT_MS = 12000;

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

export function formatDistance(meters, units) {
  const m = Math.max(0, meters || 0);
  if (units === 'imperial') {
    const ft = m * 3.28084;
    if (ft < 500) {
      return { value: String(Math.max(10, Math.round(ft / 10) * 10)), unit: 'ft' };
    }
    const mi = m / 1609.344;
    return { value: mi < 10 ? (Math.round(mi * 10) / 10).toFixed(1) : String(Math.round(mi)), unit: 'mi' };
  }
  if (m < 1000) {
    const r = m < 50 ? Math.max(5, Math.round(m / 5) * 5) : Math.round(m / 10) * 10;
    return { value: String(r), unit: 'm' };
  }
  const km = m / 1000;
  return { value: km < 10 ? (Math.round(km * 10) / 10).toFixed(1) : String(Math.round(km)), unit: 'km' };
}

export function formatEta(etaSec, nowMs) {
  if (!etaSec || etaSec <= 0) return { clock: '--:--', remain: '0m' };
  const mins = Math.max(1, Math.round(etaSec / 60));
  const d = new Date((nowMs || Date.now()) + etaSec * 1000);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const remain = mins < 60 ? `${mins}m` : `${Math.floor(mins / 60)}h${mins % 60}m`;
  return { clock: `${hh}:${mm}`, remain };
}

export function createBandState() {
  return {
    lastSeq: -1,
    lastReceivedAt: 0,
    connected: false,
    routeId: null,
    routePoints: [],
    preloadedManeuvers: [],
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
    nextStreet: 'Waiting for phone...',
    destination: '',
    roundaboutExit: 0,
    travelMode: 'drive',
    units: 'metric',
    paused: false,
    gpsLost: false,
    rerouting: false,
    theme: 'night',
    lowBattery: false
  };
}

export function applyIncomingPacket(state, raw, nowMs) {
  const now = nowMs || Date.now();
  const pkt = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (!pkt || pkt.v !== 1) return { accepted: false, reason: 'invalid' };
  if (typeof pkt.q === 'number' && pkt.q <= state.lastSeq && pkt.k !== 'init') {
    return { accepted: false, reason: 'out_of_order' };
  }
  if (typeof pkt.t === 'number' && now - pkt.t > 8000 && pkt.k === 'tick') {
    return { accepted: false, reason: 'stale_on_arrival' };
  }

  state.lastSeq = pkt.q !== undefined ? pkt.q : state.lastSeq + 1;
  state.lastReceivedAt = now;
  state.connected = true;

  if (pkt.k === 'init') {
    state.routeId = pkt.id || null;
    state.routePoints = decodeCompactRoute(pkt.r);
    state.preloadedManeuvers = pkt.pm || [];
    state.travelMode = pkt.tm || 'drive';
    state.units = pkt.u === 1 ? 'imperial' : 'metric';
    state.destination = pkt.dst || '';
    state.totalDistM = pkt.td || 0;
    state.remainingDistM = pkt.td || 0;
    state.rerouting = false;
    return { accepted: true, kind: 'init' };
  }

  if (pkt.k === 'tick') {
    if (pkt.la !== undefined) state.lat = pkt.la * 1e-5;
    if (pkt.lo !== undefined) state.lon = pkt.lo * 1e-5;
    if (pkt.hd !== undefined) state.headingDeg = pkt.hd;
    if (pkt.dm !== undefined) state.distToTurnM = pkt.dm;
    if (pkt.rd !== undefined) state.remainingDistM = pkt.rd;
    if (pkt.et !== undefined) state.etaSec = pkt.et;
    if (pkt.m !== undefined) state.maneuver = pkt.m;
    if (pkt.nm !== undefined) state.nextManeuver = pkt.nm;
    if (pkt.ns !== undefined) state.nextStreet = pkt.ns;
    if (pkt.cs !== undefined) state.currentStreet = pkt.cs;
    if (pkt.ex !== undefined) state.roundaboutExit = pkt.ex;
    if (pkt.pg !== undefined) state.progressPct = pkt.pg;
    if (pkt.sp !== undefined) state.speedMps = pkt.sp * 0.1;
    if (pkt.ps !== undefined) state.paused = pkt.ps === 1;
    if (pkt.gl !== undefined) state.gpsLost = pkt.gl === 1;
    if (pkt.rr !== undefined) state.rerouting = pkt.rr === 1;
    if (pkt.th !== undefined) state.theme = pkt.th === 1 ? 'day' : 'night';
    if (pkt.lb !== undefined) state.lowBattery = pkt.lb === 1;
    return { accepted: true, kind: 'tick', haptic: pkt.hp || null };
  }
  return { accepted: false, reason: 'unknown' };
}
