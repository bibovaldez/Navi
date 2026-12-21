/**
 * NAVI Interactive Xiaomi Smart Band 10 Simulator + Companion Engine
 * Uses the exact same protocol & 212x520 canvas renderer as band-app/src/common/.
 */

import {
  MANEUVER,
  NAV_MODE,
  computeAdaptiveIntervalMs,
  buildRouteInitPacket,
  buildDeltaTickPacket,
  formatDistance,
  formatEta
} from '../shared-protocol/navi-protocol.js';
import {
  haversineMeters,
  bearingDegrees
} from '../shared-protocol/vector-projection.js';
import { SCENARIOS } from '../shared-protocol/scenarios.js';
import {
  createBandState,
  applyIncomingPacket
} from '../band-app/src/common/protocol.js';
import { renderBandFrame } from '../band-app/src/common/vector-renderer.js';
import { HAPTIC_PATTERNS } from '../band-app/src/common/haptics.js';

const canvas = document.getElementById('bandCanvas');
const ctx = canvas.getContext('2d');
const bandChassis = document.getElementById('bandChassis');
const hapticIndicator = document.getElementById('hapticIndicator');
const hapticLabel = document.getElementById('hapticLabel');
const scenarioSelect = document.getElementById('scenarioSelect');
const scenarioDesc = document.getElementById('scenarioDesc');
const connPill = document.getElementById('connPill');
const btnPlayPause = document.getElementById('btnPlayPause');
const btnRestart = document.getElementById('btnRestart');
const speedSelect = document.getElementById('speedSelect');
const btnGpsLoss = document.getElementById('btnGpsLoss');
const btnBleDrop = document.getElementById('btnBleDrop');
const btnReroute = document.getElementById('btnReroute');
const btnTheme = document.getElementById('btnTheme');
const btnUnits = document.getElementById('btnUnits');
const btnEco = document.getElementById('btnEco');
const routeForm = document.getElementById('routeForm');
const originInput = document.getElementById('originInput');
const destInput = document.getElementById('destInput');
const travelModeSelect = document.getElementById('travelModeSelect');
const routeStatus = document.getElementById('routeStatus');
const ancsTitle = document.getElementById('ancsTitle');
const ancsBody = document.getElementById('ancsBody');
const ancsTime = document.getElementById('ancsTime');
const mPacketBytes = document.getElementById('mPacketBytes');
const mInterval = document.getElementById('mInterval');
const mFreshness = document.getElementById('mFreshness');
const mTotalKb = document.getElementById('mTotalKb');
const fpsBadge = document.getElementById('fpsBadge');
const packetInspector = document.getElementById('packetInspector');

// Simulator state
let activeMode = NAV_MODE.LIVE_MAP;
let playing = true;
let speedMult = 2;
let units = 'metric';
let theme = 'night';
let lowBattery = false;
let bandState = createBandState();

let currentScenario = SCENARIOS[1]; // Start on Left & Right Turns
let activePoints = [];
let segLengths = [];
let totalDistM = 0;
let traveledM = 0;
let seq = 0;
let lastSentState = null;
let totalBytesSent = 0;
let lastTxAt = 0;
let currentIntervalMs = 600;
let firedEvents = new Set();
let firedEarlyHapticStep = -1;
let firedTurnHapticStep = -1;
let hapticCueId = 0;

let gpsLossUntil = 0;
let bleDropUntil = 0;
let rerouteUntil = 0;
let hapticTimeout = null;

// Populate scenarios dropdown
for (const sc of SCENARIOS) {
  const opt = document.createElement('option');
  opt.value = sc.id;
  opt.textContent = sc.name;
  scenarioSelect.appendChild(opt);
}
scenarioSelect.value = currentScenario.id;

function computeRouteMetrics(pts) {
  const lens = [];
  let sum = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const d = haversineMeters(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
    lens.push(d);
    sum += d;
  }
  return { lens, sum };
}

function loadScenario(sc) {
  currentScenario = sc;
  scenarioDesc.textContent = sc.description;
  activePoints = sc.points.slice();
  const m = computeRouteMetrics(activePoints);
  segLengths = m.lens;
  totalDistM = Math.max(1, m.sum);
  traveledM = 0;
  firedEvents.clear();
  firedEarlyHapticStep = -1;
  firedTurnHapticStep = -1;
  gpsLossUntil = 0;
  bleDropUntil = 0;
  rerouteUntil = 0;
  lastSentState = null;
  bandState = createBandState();
  bandState.theme = theme;
  bandState.units = units;
  bandState.lowBattery = lowBattery;

  sendRouteInit();
  emitTick(Date.now(), true);
}

function sendRouteInit() {
  seq++;
  const pkt = buildRouteInitPacket({
    seq,
    ts: Date.now(),
    routeId: `${currentScenario.id}-${seq}`,
    travelMode: currentScenario.travelMode,
    units,
    destination: currentScenario.destination,
    totalDistM,
    routePoints: activePoints,
    upcomingManeuvers: (currentScenario.steps || []).map((st) => ({
      maneuver: st.maneuver,
      distM: 100,
      street: st.nextStreet,
      roundaboutExit: st.roundaboutExit
    }))
  });
  transmitPacket(pkt);
}

function transmitPacket(pkt) {
  const json = JSON.stringify(pkt);
  const bytes = new TextEncoder().encode(json).length;
  totalBytesSent += bytes;
  mPacketBytes.textContent = `${bytes} B`;
  mTotalKb.textContent = `${(totalBytesSent / 1024).toFixed(1)} KB`;
  packetInspector.textContent = json;

  const now = Date.now();
  if (now < bleDropUntil) {
    connPill.textContent = 'BLE DISCONNECTED';
    connPill.className = 'pill pill-warn';
    return;
  }

  connPill.textContent = 'INTERCONNECT LIVE';
  connPill.className = 'pill pill-ok';
  const res = applyIncomingPacket(bandState, json, now);
  if (res.accepted && res.haptic) {
    showHapticFeedback(res.haptic);
  }
}

function showHapticFeedback(cue) {
  const pat = HAPTIC_PATTERNS[cue];
  if (!pat) return;
  bandChassis.classList.add('vibrating');
  hapticIndicator.classList.add('active');
  hapticLabel.textContent = `Haptic: ${pat.label}`;
  clearTimeout(hapticTimeout);
  hapticTimeout = setTimeout(() => {
    bandChassis.classList.remove('vibrating');
    hapticIndicator.classList.remove('active');
    hapticLabel.textContent = 'Haptics idle · Tap watch screen to cycle mode';
  }, Math.min(1400, (pat.duration + pat.interval) * pat.count + 200));
}

function samplePositionAlongRoute(distM) {
  let acc = 0;
  for (let i = 0; i < segLengths.length; i++) {
    const len = segLengths[i];
    if (distM <= acc + len || i === segLengths.length - 1) {
      const frac = len > 0 ? Math.max(0, Math.min(1, (distM - acc) / len)) : 0;
      const a = activePoints[i];
      const b = activePoints[i + 1];
      const lat = a[0] + (b[0] - a[0]) * frac;
      const lon = a[1] + (b[1] - a[1]) * frac;
      const heading = bearingDegrees(a[0], a[1], b[0], b[1]);
      return { lat, lon, heading, segIdx: i, distToSegEnd: Math.max(0, acc + len - distM) };
    }
    acc += len;
  }
  const last = activePoints[activePoints.length - 1];
  return { lat: last[0], lon: last[1], heading: 0, segIdx: Math.max(0, segLengths.length - 1), distToSegEnd: 0 };
}

function maneuverToArrowGlyph(m) {
  switch (m) {
    case MANEUVER.LEFT: return '↰';
    case MANEUVER.SLIGHT_LEFT:
    case MANEUVER.KEEP_LEFT: return '↖';
    case MANEUVER.SHARP_LEFT: return '↙';
    case MANEUVER.RIGHT: return '↱';
    case MANEUVER.SLIGHT_RIGHT:
    case MANEUVER.KEEP_RIGHT: return '↗';
    case MANEUVER.SHARP_RIGHT: return '↘';
    case MANEUVER.UTURN_LEFT:
    case MANEUVER.UTURN_RIGHT: return '↶';
    case MANEUVER.ROUNDABOUT_1:
    case MANEUVER.ROUNDABOUT_2:
    case MANEUVER.ROUNDABOUT_3:
    case MANEUVER.ROUNDABOUT_4: return '↻';
    case MANEUVER.ARRIVE: return '◉';
    default: return '↑';
  }
}

function pickHapticForManeuver(m) {
  if (m === MANEUVER.LEFT || m === MANEUVER.SLIGHT_LEFT || m === MANEUVER.SHARP_LEFT) return 'left';
  if (m === MANEUVER.RIGHT || m === MANEUVER.SLIGHT_RIGHT || m === MANEUVER.SHARP_RIGHT) return 'right';
  if (m === MANEUVER.UTURN_LEFT || m === MANEUVER.UTURN_RIGHT) return 'uturn';
  if (m >= MANEUVER.ROUNDABOUT_1 && m <= MANEUVER.ROUNDABOUT_4) return 'roundabout';
  if (m === MANEUVER.ARRIVE) return 'arrive';
  return null;
}

function emitTick(now, force = false) {
  const progress = Math.min(1, traveledM / totalDistM);

  // Trigger scenario scripted events
  for (const ev of currentScenario.events || []) {
    const key = `${ev.type}-${ev.atProgress}`;
    if (!firedEvents.has(key) && progress >= ev.atProgress) {
      firedEvents.add(key);
      if (ev.type === 'gps_lost') gpsLossUntil = now + ev.durationMs;
      if (ev.type === 'ble_drop') bleDropUntil = now + ev.durationMs;
      if (ev.type === 'missed_turn') triggerMissedTurn(now, ev.durationMs);
    }
  }

  const pos = samplePositionAlongRoute(traveledM);
  const steps = currentScenario.steps || [];
  let activeStep = steps[0] || {
    maneuver: MANEUVER.STRAIGHT,
    nextManeuver: MANEUVER.ARRIVE,
    currentStreet: 'Main St',
    nextStreet: currentScenario.destination,
    roundaboutExit: 0
  };
  let activeStepIdx = 0;
  for (let i = 0; i < steps.length; i++) {
    if (pos.segIdx >= steps[i].idx) {
      activeStep = steps[i];
      activeStepIdx = i;
    }
  }

  const remainingDistM = Math.max(0, totalDistM - traveledM);
  const arrived = remainingDistM <= 8;
  const maneuver = arrived ? MANEUVER.ARRIVE : activeStep.maneuver;
  const distToTurnM = arrived ? 0 : Math.max(0, pos.distToSegEnd);
  const speedMps = arrived || !playing ? 0 : currentScenario.speedMps;
  const etaSec = currentScenario.speedMps > 0 ? remainingDistM / currentScenario.speedMps : 0;

  let hapticCue = null;
  if (arrived && firedTurnHapticStep !== 999) {
    firedTurnHapticStep = 999;
    hapticCue = 'arrive';
    hapticCueId++;
  } else if (!arrived && distToTurnM <= 35 && firedTurnHapticStep !== activeStepIdx) {
    firedTurnHapticStep = activeStepIdx;
    hapticCue = pickHapticForManeuver(maneuver);
    if (hapticCue) hapticCueId++;
  } else if (!arrived && distToTurnM <= 120 && distToTurnM > 40 && firedEarlyHapticStep !== activeStepIdx) {
    firedEarlyHapticStep = activeStepIdx;
    hapticCue = 'early';
    hapticCueId++;
  }

  const gpsLost = now < gpsLossUntil;
  const rerouting = now < rerouteUntil;

  currentIntervalMs = computeAdaptiveIntervalMs({
    speedMps,
    distToTurnM,
    lowBattery,
    gpsLost
  });
  mInterval.textContent = `${currentIntervalMs} ms`;

  if (!force && now - lastTxAt < currentIntervalMs) return;
  lastTxAt = now;

  seq++;
  const nextState = {
    seq,
    ts: now,
    lat: pos.lat,
    lon: pos.lon,
    headingDeg: pos.heading,
    maneuver,
    nextManeuver: activeStep.nextManeuver,
    distToTurnM,
    remainingDistM,
    etaSec,
    progressPct: progress * 100,
    speedMps,
    currentStreet: activeStep.currentStreet,
    nextStreet: arrived ? 'You have arrived' : activeStep.nextStreet,
    roundaboutExit: activeStep.roundaboutExit || 0,
    paused: !playing,
    gpsLost,
    rerouting,
    theme,
    lowBattery,
    hapticCue,
    hapticCueId
  };

  const pkt = buildDeltaTickPacket(nextState, lastSentState);
  lastSentState = { ...nextState, progressPct: Math.round(nextState.progressPct), speedMps: Math.round(nextState.speedMps * 10) };
  transmitPacket(pkt);

  // Update iPhone 13 ANCS mirror preview
  const dFmt = formatDistance(distToTurnM, units);
  const rFmt = formatDistance(remainingDistM, units);
  const etaFmt = formatEta(etaSec, now);
  ancsTitle.textContent = arrived
    ? `◉ Arrived · ${currentScenario.destination}`
    : `${maneuverToArrowGlyph(maneuver)} ${dFmt.value}${dFmt.unit} · ${nextState.nextStreet}`;
  ancsBody.textContent = gpsLost
    ? '⚠ GPS signal lost — holding last heading'
    : rerouting
      ? '↻ Recalculating route...'
      : `Then ${maneuverToArrowGlyph(activeStep.nextManeuver)} · ETA ${etaFmt.clock} · ${rFmt.value}${rFmt.unit} left`;
  ancsTime.textContent = new Date(now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function triggerMissedTurn(now, durationMs = 2600) {
  rerouteUntil = now + durationMs;
  showHapticFeedback('warn');
  setTimeout(() => {
    if (currentScenario.reroutePoints) {
      activePoints = currentScenario.reroutePoints.slice();
      const m = computeRouteMetrics(activePoints);
      segLengths = m.lens;
      totalDistM = Math.max(1, m.sum);
      traveledM = 0;
      sendRouteInit();
    }
  }, durationMs);
}

// Live real-world route search via OpenStreetMap Nominatim + OSRM
routeForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const origin = originInput.value.trim();
  const dest = destInput.value.trim();
  if (!origin || !dest) return;
  routeStatus.textContent = 'Geocoding origin & destination via OpenStreetMap...';
  try {
    const geo = async (q) => {
      const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`);
      const j = await r.json();
      if (!j || !j[0]) throw new Error(`Not found: ${q}`);
      return [parseFloat(j[0].lat), parseFloat(j[0].lon), j[0].display_name.split(',')[0]];
    };
    const [oLat, oLon] = await geo(origin);
    const [dLat, dLon, dLabel] = await geo(dest);
    const profile = travelModeSelect.value === 'walk' ? 'foot' : travelModeSelect.value === 'bike' ? 'bike' : 'driving';
    routeStatus.textContent = 'Calculating route via OSRM...';
    const r = await fetch(
      `https://router.project-osrm.org/route/v1/${profile}/${oLon},${oLat};${dLon},${dLat}?overview=simplified&geometries=geojson&steps=true`
    );
    const data = await r.json();
    if (!data.routes || !data.routes[0]) throw new Error('No route found');
    const route = data.routes[0];
    const pts = route.geometry.coordinates.map(([lon, lat]) => [lat, lon]);
    const liveScenario = {
      id: 'live-osrm',
      name: `Live: ${dLabel}`,
      description: `Live OSRM ${profile} route (${(route.distance / 1000).toFixed(1)} km, ${Math.round(route.duration / 60)} min).`,
      travelMode: travelModeSelect.value,
      destination: dLabel,
      speedMps: travelModeSelect.value === 'walk' ? 1.8 : travelModeSelect.value === 'bike' ? 5.5 : 13.5,
      points: pts,
      steps: [
        { idx: 0, maneuver: MANEUVER.STRAIGHT, nextManeuver: MANEUVER.RIGHT, currentStreet: origin, nextStreet: dLabel, roundaboutExit: 0 },
        { idx: Math.max(0, pts.length - 2), maneuver: MANEUVER.ARRIVE, nextManeuver: MANEUVER.ARRIVE, currentStreet: dLabel, nextStreet: 'Arrived', roundaboutExit: 0 }
      ],
      events: []
    };
    loadScenario(liveScenario);
    routeStatus.textContent = `Loaded live route to ${dLabel} (${pts.length} simplified vector vertices).`;
  } catch (err) {
    routeStatus.textContent = `Live lookup failed (${err.message}). Built-in offline scenarios remain active.`;
  }
});

// UI Interactions
canvas.addEventListener('click', () => {
  setMode((activeMode + 1) % 3);
});

document.querySelectorAll('.btn-mode').forEach((btn) => {
  btn.addEventListener('click', () => setMode(Number(btn.dataset.mode)));
});

function setMode(m) {
  activeMode = m;
  document.querySelectorAll('.btn-mode').forEach((b) => {
    b.classList.toggle('active', Number(b.dataset.mode) === m);
  });
}

scenarioSelect.addEventListener('change', () => {
  const sc = SCENARIOS.find((s) => s.id === scenarioSelect.value);
  if (sc) loadScenario(sc);
});

btnPlayPause.addEventListener('click', () => {
  playing = !playing;
  btnPlayPause.textContent = playing ? 'Pause' : 'Resume';
  emitTick(Date.now(), true);
});

btnRestart.addEventListener('click', () => loadScenario(currentScenario));
speedSelect.addEventListener('change', () => { speedMult = Number(speedSelect.value); });
btnGpsLoss.addEventListener('click', () => { gpsLossUntil = Date.now() + 6000; emitTick(Date.now(), true); });
btnBleDrop.addEventListener('click', () => { bleDropUntil = Date.now() + 7000; });
btnReroute.addEventListener('click', () => { triggerMissedTurn(Date.now(), 2600); emitTick(Date.now(), true); });

btnTheme.addEventListener('click', () => {
  theme = theme === 'night' ? 'day' : 'night';
  btnTheme.textContent = theme === 'night' ? 'Theme: Night (AMOLED)' : 'Theme: Day (Outdoor)';
  bandState.theme = theme;
  emitTick(Date.now(), true);
});

btnUnits.addEventListener('click', () => {
  units = units === 'metric' ? 'imperial' : 'metric';
  btnUnits.textContent = units === 'metric' ? 'Units: Metric (m/km)' : 'Units: Imperial (ft/mi)';
  bandState.units = units;
  sendRouteInit();
  emitTick(Date.now(), true);
});

btnEco.addEventListener('click', () => {
  lowBattery = !lowBattery;
  btnEco.textContent = lowBattery ? 'Low-Battery: ON (ECO)' : 'Low-Battery: Off';
  bandState.lowBattery = lowBattery;
  emitTick(Date.now(), true);
});

// Main animation & telemetry loop
let lastFrameTs = performance.now();
function loop(perfNow) {
  const dtSec = Math.min(0.25, (perfNow - lastFrameTs) / 1000);
  lastFrameTs = perfNow;

  const now = Date.now();
  if (playing && traveledM < totalDistM) {
    traveledM = Math.min(totalDistM, traveledM + currentScenario.speedMps * speedMult * dtSec);
  }
  emitTick(now, false);

  const t0 = performance.now();
  renderBandFrame(ctx, bandState, activeMode, now);
  const renderMs = performance.now() - t0;

  fpsBadge.textContent = `Render: ${renderMs.toFixed(2)} ms`;
  const age = bandState.lastReceivedAt ? now - bandState.lastReceivedAt : 0;
  mFreshness.textContent = `#${bandState.lastSeq} · ${age}ms`;

  requestAnimationFrame(loop);
}

loadScenario(currentScenario);
requestAnimationFrame(loop);
