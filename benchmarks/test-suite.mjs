/**
 * NAVI Automated Test Suite (Zero-Dependency Node.js)
 * Verifies protocol integrity, stale/out-of-order rejection, adaptive throttling,
 * missed-turn detection, all 9 scenarios, and Band 10 manifest bounds.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  MANEUVER,
  STALE_THRESHOLD_MS,
  CRITICAL_STALE_MS,
  computeAdaptiveIntervalMs,
  encodeCompactRoute,
  decodeCompactRoute,
  buildRouteInitPacket,
  buildDeltaTickPacket,
  NaviStateReceiver,
  formatDistance
} from '../shared-protocol/navi-protocol.js';
import {
  projectRouteToScreen,
  haversineMeters,
  crossTrackDistanceMeters
} from '../shared-protocol/vector-projection.js';
import { SCENARIOS } from '../shared-protocol/scenarios.js';

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  PASS  ${name}`);
}

console.log('Running NAVI Automated Test Suite...\n');

test('Compact route quantization round-trip accuracy (< 1.5m error)', () => {
  const pts = [
    [41.74801, -87.91802],
    [41.74985, -87.91801],
    [41.74986, -87.91554]
  ];
  const encoded = encodeCompactRoute(pts);
  const decoded = decodeCompactRoute(encoded);
  assert.equal(decoded.length, pts.length);
  for (let i = 0; i < pts.length; i++) {
    const errM = haversineMeters(pts[i][0], pts[i][1], decoded[i][0], decoded[i][1]);
    assert.ok(errM < 1.5, `Quantization error too high: ${errM}m`);
  }
});

test('Delta tick packet omits unchanged strings and fits inside single BLE 5 MTU (< 160B)', () => {
  const base = {
    seq: 1, ts: 10000, lat: 41.748, lon: -87.918, headingDeg: 90,
    maneuver: MANEUVER.RIGHT, nextManeuver: MANEUVER.LEFT,
    distToTurnM: 180, remainingDistM: 1200, etaSec: 240,
    progressPct: 25, speedMps: 11.2, currentStreet: 'County Line Rd',
    nextStreet: 'Burr Ridge Pkwy', roundaboutExit: 0,
    paused: false, gpsLost: false, rerouting: false, theme: 'night', lowBattery: false
  };
  const next = { ...base, seq: 2, ts: 10600, distToTurnM: 170, remainingDistM: 1190 };
  const delta = buildDeltaTickPacket(next, { ...base, progressPct: 25, speedMps: 112 });
  const bytes = Buffer.byteLength(JSON.stringify(delta), 'utf8');
  assert.equal(delta.ns, undefined, 'Unchanged nextStreet should be omitted');
  assert.equal(delta.cs, undefined, 'Unchanged currentStreet should be omitted');
  assert.ok(bytes < 160, `Delta packet too large: ${bytes} bytes`);
});

test('Receiver rejects out-of-order and expired-on-arrival packets', () => {
  const rx = new NaviStateReceiver();
  const now = 100_000;
  const p1 = { v: 1, k: 'tick', q: 5, t: now, la: 4174800, lo: -8791800, hd: 0, dm: 100, rd: 500, et: 60 };
  const pOldSeq = { ...p1, q: 4 };
  const pExpired = { ...p1, q: 6, t: now - 9500 };

  assert.equal(rx.applyPacket(p1, now).accepted, true);
  assert.equal(rx.applyPacket(pOldSeq, now + 100).accepted, false);
  assert.equal(rx.applyPacket(pExpired, now + 200).accepted, false);
});

test('Stale-data & disconnect freshness thresholds (5s stale, 12s disconnected)', () => {
  const rx = new NaviStateReceiver();
  const t0 = 50_000;
  rx.applyPacket({ v: 1, k: 'tick', q: 1, t: t0, la: 0, lo: 0, hd: 0, dm: 50, rd: 50, et: 10 }, t0);
  assert.equal(rx.getFreshness(t0 + 1000).status, 'fresh');
  assert.equal(rx.getFreshness(t0 + STALE_THRESHOLD_MS + 10).status, 'stale');
  assert.equal(rx.getFreshness(t0 + CRITICAL_STALE_MS + 10).status, 'disconnected');
});

test('Adaptive update interval slows when stationary and accelerates near turns', () => {
  const nearTurn = computeAdaptiveIntervalMs({ speedMps: 10, distToTurnM: 40 });
  const cruising = computeAdaptiveIntervalMs({ speedMps: 10, distToTurnM: 400 });
  const stopped = computeAdaptiveIntervalMs({ speedMps: 0.1, distToTurnM: 100 });
  const eco = computeAdaptiveIntervalMs({ speedMps: 10, distToTurnM: 40, lowBattery: true });

  assert.ok(nearTurn < cruising, 'Near-turn should update faster than cruising');
  assert.ok(stopped > cruising, 'Stationary should update slower than cruising');
  assert.ok(eco >= 1500, 'Low-battery mode should enforce >=1500ms interval');
});

test('Missed-turn cross-track distance accurately flags off-route drift (> 45m)', () => {
  const route = [[41.8800, -87.6280], [41.8820, -87.6280]];
  const onRoute = crossTrackDistanceMeters(41.8810, -87.6280, route);
  const offRoute = crossTrackDistanceMeters(41.8810, -87.6270, route); // ~82m east
  assert.ok(onRoute < 2, `Expected <2m on route, got ${onRoute}`);
  assert.ok(offRoute > 45, `Expected >45m off route, got ${offRoute}`);
});

test('Zero-allocation vector projection produces valid 212x520 screen coordinates', () => {
  const buf = new Float32Array(16);
  const count = projectRouteToScreen(
    [[41.7480, -87.9180], [41.7485, -87.9180]],
    41.7480, -87.9180, 0, 1.5, 106, 342, buf
  );
  assert.equal(count, 2);
  assert.ok(Math.abs(buf[0] - 106) < 0.01);
  assert.ok(Math.abs(buf[1] - 342) < 0.01);
  assert.ok(buf[3] < 342, 'North point with 0° heading must project above anchorY');
});

test('All 9 required test scenarios are present and valid', () => {
  assert.equal(SCENARIOS.length, 9);
  const rx = new NaviStateReceiver();
  for (const sc of SCENARIOS) {
    assert.ok(sc.points.length >= 2, `Scenario ${sc.id} needs >=2 points`);
    const init = buildRouteInitPacket({
      seq: 1, ts: Date.now(), routeId: sc.id, travelMode: sc.travelMode,
      destination: sc.destination, totalDistM: 500, routePoints: sc.points
    });
    const res = rx.applyPacket(init, Date.now());
    assert.equal(res.accepted, true, `Scenario ${sc.id} init failed`);
    assert.equal(rx.routePoints.length, sc.points.length);
  }
});

test('Distance formatting supports Metric and Imperial cleanly', () => {
  assert.deepEqual(formatDistance(182, 'metric'), { value: '180', unit: 'm' });
  assert.deepEqual(formatDistance(1450, 'metric'), { value: '1.5', unit: 'km' });
  assert.deepEqual(formatDistance(100, 'imperial'), { value: '330', unit: 'ft' });
  assert.deepEqual(formatDistance(2414, 'imperial'), { value: '1.5', unit: 'mi' });
});

test('Band 10 manifest.json targets exact 212px designWidth and required Vela APIs', () => {
  const manifestPath = path.resolve(import.meta.dirname, '../band-app/src/manifest.json');
  const m = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert.equal(m.config.designWidth, 212);
  const featNames = m.features.map((f) => f.name);
  assert.ok(featNames.includes('system.interconnect'));
  assert.ok(featNames.includes('system.vibrator'));
  assert.ok(featNames.includes('system.brightness'));
});

console.log(`\nAll ${passed} tests passed!`);
