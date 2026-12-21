/**
 * NAVI Vector Canvas Renderer for Xiaomi Smart Band 10
 * Verified display geometry: 212 x 520 px capsule AMOLED (corner radius ~106px top/bottom)
 * Safe content vertical bounds: y = 44 .. 476 (clears curved capsule caps)
 *
 * Palette (AMOLED Night — default):
 * - Background:      #000000 (true black, zero pixel power draw)
 * - Route Electric:  #1E90FF (high-contrast electric blue)
 * - Primary Text:    #FFFFFF
 * - Secondary Text:  #8E96A4 (muted gray)
 * - Arrival Green:   #22C55E
 * - Warning Amber:   #F59E0B
 * - Subtle Grid:     #141820
 */

import { MANEUVER, NAV_MODE, STALE_MS, DISCONNECT_MS, formatDistance, formatEta } from './protocol.js';

export const BAND_W = 212;
export const BAND_H = 520;
const DEG2RAD = Math.PI / 180;
const METERS_PER_DEG_LAT = 111320;

// Reusable zero-alloc projection buffer (up to 512 route vertices)
const _projBuf = new Float32Array(1024);

function getPalette(theme) {
  if (theme === 'day') {
    return {
      bg: '#F4F6FA',
      surface: '#E4E9F2',
      grid: '#DCE2EC',
      roadCasing: '#CBD5E1',
      route: '#0066FF',
      routeGlow: 'rgba(0, 102, 255, 0.22)',
      primary: '#0B0F19',
      secondary: '#4B5563',
      muted: '#6B7280',
      green: '#16A34A',
      amber: '#D97706',
      puckFill: '#0B0F19',
      puckStroke: '#FFFFFF',
      divider: '#CBD5E1'
    };
  }
  return {
    bg: '#000000',
    surface: '#11141B',
    grid: '#131722',
    roadCasing: '#0A2540',
    route: '#1E90FF',
    routeGlow: 'rgba(30, 144, 255, 0.28)',
    primary: '#FFFFFF',
    secondary: '#8E96A4',
    muted: '#5A6270',
    green: '#22C55E',
    amber: '#F59E0B',
    puckFill: '#FFFFFF',
    puckStroke: '#1E90FF',
    divider: '#1C2230'
  };
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function truncateText(ctx, text, maxW) {
  if (!text) return '';
  if (ctx.measureText(text).width <= maxW) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(s + '…').width > maxW) {
    s = s.slice(0, -1);
  }
  return s + '…';
}

/**
 * Crisp geometric vector maneuver icon centered at (cx, cy) with bounding size `size`.
 * Inspired by Apple Maps / Garmin / automotive HUDs — bold stroke, clean arrowhead.
 */
export function drawManeuverIcon(ctx, maneuver, cx, cy, size, color, roundaboutExit = 0) {
  const s = size * 0.5;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(3, size * 0.135);

  const arrowHead = (x, y, angleRad, headSize) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angleRad);
    ctx.beginPath();
    ctx.moveTo(0, -headSize * 0.6);
    ctx.lineTo(headSize * 0.65, headSize * 0.55);
    ctx.lineTo(-headSize * 0.65, headSize * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  const hs = size * 0.28;

  switch (maneuver) {
    case MANEUVER.STRAIGHT:
    case MANEUVER.MERGE: {
      ctx.beginPath();
      ctx.moveTo(0, s * 0.72);
      ctx.lineTo(0, -s * 0.42);
      ctx.stroke();
      arrowHead(0, -s * 0.58, 0, hs);
      break;
    }
    case MANEUVER.LEFT: {
      ctx.beginPath();
      ctx.moveTo(s * 0.28, s * 0.72);
      ctx.lineTo(s * 0.28, -s * 0.12);
      ctx.quadraticCurveTo(s * 0.28, -s * 0.36, 0, -s * 0.36);
      ctx.lineTo(-s * 0.42, -s * 0.36);
      ctx.stroke();
      arrowHead(-s * 0.56, -s * 0.36, -Math.PI / 2, hs);
      break;
    }
    case MANEUVER.RIGHT: {
      ctx.beginPath();
      ctx.moveTo(-s * 0.28, s * 0.72);
      ctx.lineTo(-s * 0.28, -s * 0.12);
      ctx.quadraticCurveTo(-s * 0.28, -s * 0.36, 0, -s * 0.36);
      ctx.lineTo(s * 0.42, -s * 0.36);
      ctx.stroke();
      arrowHead(s * 0.56, -s * 0.36, Math.PI / 2, hs);
      break;
    }
    case MANEUVER.SLIGHT_LEFT:
    case MANEUVER.KEEP_LEFT: {
      ctx.beginPath();
      ctx.moveTo(s * 0.18, s * 0.72);
      ctx.lineTo(s * 0.18, s * 0.05);
      ctx.lineTo(-s * 0.32, -s * 0.45);
      ctx.stroke();
      arrowHead(-s * 0.42, -s * 0.55, -Math.PI / 4, hs);
      break;
    }
    case MANEUVER.SLIGHT_RIGHT:
    case MANEUVER.KEEP_RIGHT: {
      ctx.beginPath();
      ctx.moveTo(-s * 0.18, s * 0.72);
      ctx.lineTo(-s * 0.18, s * 0.05);
      ctx.lineTo(s * 0.32, -s * 0.45);
      ctx.stroke();
      arrowHead(s * 0.42, -s * 0.55, Math.PI / 4, hs);
      break;
    }
    case MANEUVER.SHARP_LEFT: {
      ctx.beginPath();
      ctx.moveTo(s * 0.32, s * 0.72);
      ctx.lineTo(s * 0.32, -s * 0.35);
      ctx.lineTo(-s * 0.32, s * 0.18);
      ctx.stroke();
      arrowHead(-s * 0.44, s * 0.28, -Math.PI * 0.72, hs);
      break;
    }
    case MANEUVER.SHARP_RIGHT: {
      ctx.beginPath();
      ctx.moveTo(-s * 0.32, s * 0.72);
      ctx.lineTo(-s * 0.32, -s * 0.35);
      ctx.lineTo(s * 0.32, s * 0.18);
      ctx.stroke();
      arrowHead(s * 0.44, s * 0.28, Math.PI * 0.72, hs);
      break;
    }
    case MANEUVER.UTURN_LEFT: {
      ctx.beginPath();
      ctx.moveTo(s * 0.34, s * 0.72);
      ctx.lineTo(s * 0.34, -s * 0.16);
      ctx.arc(0, -s * 0.16, s * 0.34, 0, Math.PI, true);
      ctx.lineTo(-s * 0.34, s * 0.24);
      ctx.stroke();
      arrowHead(-s * 0.34, s * 0.38, Math.PI, hs);
      break;
    }
    case MANEUVER.UTURN_RIGHT: {
      ctx.beginPath();
      ctx.moveTo(-s * 0.34, s * 0.72);
      ctx.lineTo(-s * 0.34, -s * 0.16);
      ctx.arc(0, -s * 0.16, s * 0.34, Math.PI, 0, false);
      ctx.lineTo(s * 0.34, s * 0.24);
      ctx.stroke();
      arrowHead(s * 0.34, s * 0.38, Math.PI, hs);
      break;
    }
    case MANEUVER.ROUNDABOUT_1:
    case MANEUVER.ROUNDABOUT_2:
    case MANEUVER.ROUNDABOUT_3:
    case MANEUVER.ROUNDABOUT_4: {
      const exitNum = roundaboutExit || (maneuver - MANEUVER.ROUNDABOUT_1 + 1);
      ctx.beginPath();
      ctx.arc(0, -s * 0.06, s * 0.46, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, s * 0.78);
      ctx.lineTo(0, s * 0.40);
      ctx.stroke();
      // Exit number inside roundabout ring
      ctx.font = `700 ${Math.round(size * 0.38)}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(exitNum), 0, -s * 0.04);
      break;
    }
    case MANEUVER.ARRIVE: {
      // Destination pin + check dot
      ctx.beginPath();
      ctx.arc(0, -s * 0.18, s * 0.46, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -s * 0.18, s * 0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, s * 0.30);
      ctx.lineTo(0, s * 0.72);
      ctx.stroke();
      break;
    }
    default: {
      ctx.beginPath();
      ctx.moveTo(0, s * 0.72);
      ctx.lineTo(0, -s * 0.42);
      ctx.stroke();
      arrowHead(0, -s * 0.58, 0, hs);
    }
  }
  ctx.restore();
}

function projectRoute(routePoints, userLat, userLon, headingDeg, pxPerMeter, anchorX, anchorY) {
  const n = routePoints ? routePoints.length : 0;
  if (n === 0) return 0;
  const cosLat = Math.cos(userLat * DEG2RAD);
  const mLon = METERS_PER_DEG_LAT * cosLat;
  const rad = headingDeg * DEG2RAD;
  const cosH = Math.cos(rad);
  const sinH = Math.sin(rad);
  let count = 0;
  const maxPts = _projBuf.length >> 1;
  for (let i = 0; i < n && count < maxPts; i++) {
    const pt = routePoints[i];
    const eastM = (pt[1] - userLon) * mLon;
    const northM = (pt[0] - userLat) * METERS_PER_DEG_LAT;
    const rx = eastM * cosH - northM * sinH;
    const ry = eastM * sinH + northM * cosH;
    _projBuf[count * 2] = anchorX + rx * pxPerMeter;
    _projBuf[count * 2 + 1] = anchorY - ry * pxPerMeter;
    count++;
  }
  return count;
}

function computeAutoZoom(distToTurnM, speedMps) {
  if (distToTurnM <= 45) return 2.1;
  if (distToTurnM <= 120) return 1.45;
  if (distToTurnM <= 250) return 1.05;
  if (speedMps > 18) return 0.55;
  return 0.85;
}

/**
 * Main render entry point — draws a complete 212x520 frame for the active mode.
 */
export function renderBandFrame(ctx, state, mode, nowMs = Date.now()) {
  const pal = getPalette(state.theme);
  const isArrived = state.maneuver === MANEUVER.ARRIVE;
  const ageMs = state.lastReceivedAt ? nowMs - state.lastReceivedAt : Infinity;
  const isDisconnected = !state.connected || (state.lastReceivedAt > 0 && ageMs >= DISCONNECT_MS);
  const isStale = state.connected && state.lastReceivedAt > 0 && ageMs >= STALE_MS && ageMs < DISCONNECT_MS;

  // 1. Pure black (or day) AMOLED background
  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, BAND_W, BAND_H);

  // 2. Mode-specific body
  if (mode === NAV_MODE.LIVE_MAP) {
    renderLiveMapMode(ctx, state, pal, isArrived, nowMs);
  } else if (mode === NAV_MODE.TURN_BY_TURN) {
    renderTurnByTurnMode(ctx, state, pal, isArrived, nowMs);
  } else {
    renderUltraMinimalMode(ctx, state, pal, isArrived);
  }

  // 3. Top connection dot + mode indicator dots (safely below top capsule curve)
  renderTopStatusStrip(ctx, state, mode, pal, isDisconnected, isStale);

  // 4. Warning overlays (GPS Lost, Rerouting, Stale Data, Disconnected, Paused)
  if (isDisconnected) {
    renderBanner(ctx, 'RECONNECTING...', pal.amber, '#000000', 228);
  } else if (state.rerouting) {
    renderBanner(ctx, 'REROUTING...', pal.amber, '#000000', 228);
  } else if (state.gpsLost) {
    renderBanner(ctx, 'NO GPS SIGNAL', pal.amber, '#000000', 228);
  } else if (isStale) {
    renderBanner(ctx, `STALE ${Math.round(ageMs / 1000)}s`, pal.amber, '#000000', 228);
  } else if (state.paused) {
    renderBanner(ctx, 'PAUSED', pal.surface, pal.primary, 228);
  }
}

function renderTopStatusStrip(ctx, state, mode, pal, isDisconnected, isStale) {
  // Connection dot (left) + 3 mode indicator dots (center) + Low-Bat indicator (right)
  const y = 30;
  ctx.fillStyle = isDisconnected ? pal.amber : isStale ? pal.amber : pal.green;
  ctx.beginPath();
  ctx.arc(76, y, 3.2, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i === mode ? pal.route : pal.muted;
    ctx.beginPath();
    ctx.arc(96 + i * 10, y, i === mode ? 3.2 : 2.1, 0, Math.PI * 2);
    ctx.fill();
  }

  if (state.lowBattery) {
    ctx.fillStyle = pal.amber;
    ctx.font = '700 10px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('ECO', 128, y + 0.5);
  }
}

function renderBanner(ctx, text, bgColor, textColor, y) {
  drawRoundedRect(ctx, 16, y, BAND_W - 32, 34, 17);
  ctx.fillStyle = bgColor;
  ctx.fill();
  ctx.fillStyle = textColor;
  ctx.font = '700 13px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, BAND_W / 2, y + 17.5);
}

function renderLiveMapMode(ctx, state, pal, isArrived, nowMs) {
  const mapTop = 148;
  const mapBottom = 414;
  const anchorX = BAND_W / 2;
  const anchorY = 342;

  // Clipped map viewport
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, mapTop, BAND_W, mapBottom - mapTop);
  ctx.clip();

  // Subtle rotated spatial grid for motion perception
  ctx.save();
  ctx.translate(anchorX, anchorY);
  ctx.rotate(-(state.headingDeg * DEG2RAD));
  ctx.strokeStyle = pal.grid;
  ctx.lineWidth = 1;
  const step = 44;
  for (let x = -220; x <= 220; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, -260);
    ctx.lineTo(x, 260);
    ctx.stroke();
  }
  for (let y = -260; y <= 260; y += step) {
    ctx.beginPath();
    ctx.moveTo(-220, y);
    ctx.lineTo(220, y);
    ctx.stroke();
  }
  ctx.restore();

  // Project & draw electric-blue route polyline
  const zoom = computeAutoZoom(state.distToTurnM, state.speedMps);
  const count = projectRoute(state.routePoints, state.lat, state.lon, state.headingDeg, zoom, anchorX, anchorY);
  if (count >= 2) {
    // Route glow casing
    ctx.strokeStyle = pal.routeGlow;
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(_projBuf[0], _projBuf[1]);
    for (let i = 1; i < count; i++) {
      ctx.lineTo(_projBuf[i * 2], _projBuf[i * 2 + 1]);
    }
    ctx.stroke();

    // Primary bright electric-blue route
    ctx.strokeStyle = isArrived ? pal.green : pal.route;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(_projBuf[0], _projBuf[1]);
    for (let i = 1; i < count; i++) {
      ctx.lineTo(_projBuf[i * 2], _projBuf[i * 2 + 1]);
    }
    ctx.stroke();

    // Destination marker at last point
    const endX = _projBuf[(count - 1) * 2];
    const endY = _projBuf[(count - 1) * 2 + 1];
    ctx.fillStyle = pal.green;
    ctx.beginPath();
    ctx.arc(endX, endY, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Current position directional puck (fixed heading-up chevron)
  ctx.save();
  ctx.translate(anchorX, anchorY);
  ctx.fillStyle = pal.puckFill;
  ctx.strokeStyle = pal.puckStroke;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, -13);
  ctx.lineTo(10, 10);
  ctx.lineTo(0, 5);
  ctx.lineTo(-10, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Minimal current street pill at bottom of map viewport
  if (state.currentStreet) {
    ctx.font = '600 12px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    const label = truncateText(ctx, state.currentStreet, 160);
    const pillW = Math.min(180, ctx.measureText(label).width + 20);
    drawRoundedRect(ctx, (BAND_W - pillW) / 2, mapBottom - 28, pillW, 22, 11);
    ctx.fillStyle = pal.surface;
    ctx.fill();
    ctx.fillStyle = pal.secondary;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, BAND_W / 2, mapBottom - 16.5);
  }
  ctx.restore();

  // Top maneuver header card
  const dist = formatDistance(state.distToTurnM, state.units);
  const accent = isArrived ? pal.green : pal.primary;
  drawManeuverIcon(ctx, state.maneuver, 46, 84, 48, isArrived ? pal.green : pal.route, state.roundaboutExit);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = accent;
  ctx.font = '700 32px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(dist.value, 78, 94);
  const valW = ctx.measureText(dist.value).width;
  ctx.fillStyle = pal.secondary;
  ctx.font = '600 16px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(dist.unit, 82 + valW, 94);

  // Next street name
  ctx.fillStyle = pal.primary;
  ctx.font = '600 15px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(truncateText(ctx, state.nextStreet || state.destination || 'Ready', 184), BAND_W / 2, 132);

  // Divider line
  ctx.fillStyle = pal.divider;
  ctx.fillRect(16, 146, BAND_W - 32, 1);

  // Bottom ETA + remaining distance + progress bar (safely above bottom curve)
  const eta = formatEta(state.etaSec, nowMs);
  const rem = formatDistance(state.remainingDistM, state.units);

  ctx.fillStyle = pal.divider;
  ctx.fillRect(16, 415, BAND_W - 32, 1);

  // Progress bar
  const barX = 28;
  const barW = BAND_W - 56;
  drawRoundedRect(ctx, barX, 424, barW, 4, 2);
  ctx.fillStyle = pal.surface;
  ctx.fill();
  const fillW = Math.max(4, (barW * Math.min(100, Math.max(0, state.progressPct))) / 100);
  drawRoundedRect(ctx, barX, 424, fillW, 4, 2);
  ctx.fillStyle = isArrived ? pal.green : pal.route;
  ctx.fill();

  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = isArrived ? pal.green : pal.primary;
  ctx.font = '700 20px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(isArrived ? 'ARRIVED' : eta.clock, 28, 456);

  ctx.textAlign = 'right';
  ctx.fillStyle = pal.secondary;
  ctx.font = '600 15px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(`${rem.value}${rem.unit} · ${eta.remain}`, BAND_W - 28, 455);
}

function renderTurnByTurnMode(ctx, state, pal, isArrived, nowMs) {
  const dist = formatDistance(state.distToTurnM, state.units);
  const accent = isArrived ? pal.green : pal.route;

  // Extra-large directional arrow
  drawManeuverIcon(ctx, state.maneuver, BAND_W / 2, 134, 108, accent, state.roundaboutExit);

  // Giant remaining distance to turn
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = isArrived ? pal.green : pal.primary;
  ctx.font = '700 54px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(isArrived ? 'HERE' : dist.value, BAND_W / 2, 258);

  if (!isArrived) {
    ctx.fillStyle = pal.secondary;
    ctx.font = '600 20px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(dist.unit, BAND_W / 2, 282);
  }

  // Next street name (up to 2 clean lines)
  ctx.fillStyle = pal.primary;
  ctx.font = '600 18px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const street = state.nextStreet || state.destination || 'Ready';
  ctx.fillText(truncateText(ctx, street, 184), BAND_W / 2, 326);

  // Secondary upcoming maneuver pill ("THEN")
  if (!isArrived && state.nextManeuver !== undefined) {
    drawRoundedRect(ctx, 26, 352, BAND_W - 52, 44, 22);
    ctx.fillStyle = pal.surface;
    ctx.fill();

    ctx.fillStyle = pal.secondary;
    ctx.font = '700 12px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('THEN', 46, 374);

    drawManeuverIcon(ctx, state.nextManeuver, 136, 374, 24, pal.primary, 0);
  }

  // Bottom ETA + remaining distance
  const eta = formatEta(state.etaSec, nowMs);
  const rem = formatDistance(state.remainingDistM, state.units);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = pal.secondary;
  ctx.font = '600 15px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(`${eta.clock}  ·  ${rem.value}${rem.unit}`, BAND_W / 2, 448);
}

function renderUltraMinimalMode(ctx, state, pal, isArrived) {
  // Maximum AMOLED battery savings & instant outdoor glanceability
  const dist = formatDistance(state.distToTurnM, state.units);
  const accent = isArrived ? pal.green : pal.primary;

  drawManeuverIcon(ctx, state.maneuver, BAND_W / 2, 198, 128, isArrived ? pal.green : pal.route, state.roundaboutExit);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = accent;
  ctx.font = '700 60px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(isArrived ? 'DONE' : dist.value, BAND_W / 2, 344);

  if (!isArrived) {
    ctx.fillStyle = pal.secondary;
    ctx.font = '600 24px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(dist.unit, BAND_W / 2, 378);
  }
}
