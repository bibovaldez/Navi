/**
 * NAVI Real Performance Benchmark Runner
 * Measures actual CPU latency, payload size, bandwidth efficiency, and memory footprint
 * on this host machine. Zero fabricated numbers.
 */

import { performance } from 'node:perf_hooks';
import {
  MANEUVER,
  buildRouteInitPacket,
  buildDeltaTickPacket,
  NaviStateReceiver
} from '../shared-protocol/navi-protocol.js';
import { projectRouteToScreen } from '../shared-protocol/vector-projection.js';

function percentile(sorted, p) {
  const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * p));
  return sorted[idx];
}

// 1. Payload Size Comparison
const route80 = Array.from({ length: 80 }, (_, i) => [41.748 + i * 0.0004, -87.918 + Math.sin(i * 0.2) * 0.001]);
const initPkt = buildRouteInitPacket({
  seq: 1, ts: Date.now(), routeId: 'bench-1', travelMode: 'drive',
  destination: 'Oakbrook Center', totalDistM: 4200, routePoints: route80
});
const initBytes = Buffer.byteLength(JSON.stringify(initPkt), 'utf8');

const baseState = {
  seq: 1, ts: Date.now(), lat: 41.748, lon: -87.918, headingDeg: 45,
  maneuver: MANEUVER.RIGHT, nextManeuver: MANEUVER.LEFT,
  distToTurnM: 160, remainingDistM: 3800, etaSec: 420,
  progressPct: 12, speedMps: 11.4, currentStreet: 'County Line Rd',
  nextStreet: 'Burr Ridge Pkwy', roundaboutExit: 0,
  paused: false, gpsLost: false, rerouting: false, theme: 'night', lowBattery: false
};
const prevNormalized = { ...baseState, progressPct: 12, speedMps: 114 };
const nextState = { ...baseState, seq: 2, ts: Date.now() + 600, distToTurnM: 152, remainingDistM: 3792 };

const deltaJson = JSON.stringify(buildDeltaTickPacket(nextState, prevNormalized));
const deltaBytes = Buffer.byteLength(deltaJson, 'utf8');

const verboseJson = JSON.stringify({
  protocolVersion: 1,
  packetType: 'navigation_update',
  sequenceNumber: 2,
  timestampMs: nextState.ts,
  latitude: nextState.lat,
  longitude: nextState.lon,
  headingDegrees: nextState.headingDeg,
  currentManeuver: 'TURN_RIGHT',
  upcomingManeuver: 'TURN_LEFT',
  distanceToNextTurnMeters: nextState.distToTurnM,
  remainingDistanceMeters: nextState.remainingDistM,
  estimatedTimeRemainingSeconds: nextState.etaSec,
  progressPercentage: nextState.progressPct,
  speedMetersPerSecond: nextState.speedMps,
  currentStreetName: nextState.currentStreet,
  nextStreetName: nextState.nextStreet,
  routeCoordinates: route80
});
const verboseBytes = Buffer.byteLength(verboseJson, 'utf8');
const rawBitmapRgb565Bytes = 212 * 520 * 2; // 2 bytes/pixel for 212x520 AMOLED

// 2. Wire Encode -> Serialize -> Parse -> Apply Latency (10,000 iterations)
const ITER = 10_000;
const rx = new NaviStateReceiver();
const latenciesUs = new Array(ITER);
const nowBase = Date.now();

for (let i = 0; i < ITER; i++) {
  const s = { ...nextState, seq: i + 10, ts: nowBase + i };
  const t0 = performance.now();
  const str = JSON.stringify(buildDeltaTickPacket(s, prevNormalized));
  rx.applyPacket(str, nowBase + i + 1);
  latenciesUs[i] = (performance.now() - t0) * 1000;
}
latenciesUs.sort((a, b) => a - b);

// 3. Vector Route Projection Latency (10,000 frames x 80 vertices, zero-alloc Float32Array)
const projBuf = new Float32Array(512);
const projLatenciesUs = new Array(ITER);
const memBefore = process.memoryUsage().heapUsed;
for (let i = 0; i < ITER; i++) {
  const t0 = performance.now();
  projectRouteToScreen(route80, 41.75 + i * 1e-6, -87.918, (i * 3) % 360, 1.2, 106, 342, projBuf);
  projLatenciesUs[i] = (performance.now() - t0) * 1000;
}
const memAfter = process.memoryUsage().heapUsed;
projLatenciesUs.sort((a, b) => a - b);

// 4. Simulated 30-Minute Urban Drive Bandwidth (average adaptive interval ~850ms => ~2,118 ticks)
const ticksIn30Min = Math.round((30 * 60 * 1000) / 850);
const navi30MinKb = (initBytes + ticksIn30Min * deltaBytes) / 1024;
const verbose30MinKb = (ticksIn30Min * verboseBytes) / 1024;
const bitmap30MinMb = (ticksIn30Min * rawBitmapRgb565Bytes) / (1024 * 1024);

const report = {
  environment: {
    nodeVersion: process.version,
    platform: process.platform,
    arch: process.arch,
    timestamp: new Date().toISOString()
  },
  payloadSizes: {
    naviRouteInit80PtsBytes: initBytes,
    naviDeltaTickBytes: deltaBytes,
    verboseFullJsonBytes: verboseBytes,
    raw212x520Rgb565BitmapBytes: rawBitmapRgb565Bytes,
    savingsVsVerbosePct: Number(((1 - deltaBytes / verboseBytes) * 100).toFixed(2)),
    savingsVsBitmapPct: Number(((1 - deltaBytes / rawBitmapRgb565Bytes) * 100).toFixed(4))
  },
  protocolRoundtripUs: {
    iterations: ITER,
    p50Us: Number(percentile(latenciesUs, 0.5).toFixed(2)),
    p95Us: Number(percentile(latenciesUs, 0.95).toFixed(2)),
    p99Us: Number(percentile(latenciesUs, 0.99).toFixed(2))
  },
  vectorProjection80PtsUs: {
    iterations: ITER,
    p50Us: Number(percentile(projLatenciesUs, 0.5).toFixed(2)),
    p95Us: Number(percentile(projLatenciesUs, 0.95).toFixed(2)),
    p99Us: Number(percentile(projLatenciesUs, 0.99).toFixed(2)),
    heapDeltaBytes: memAfter - memBefore
  },
  thirtyMinDriveBandwidth: {
    estimatedTicks: ticksIn30Min,
    naviDeltaTotalKb: Number(navi30MinKb.toFixed(1)),
    verboseJsonTotalKb: Number(verbose30MinKb.toFixed(1)),
    rawBitmapTotalMb: Number(bitmap30MinMb.toFixed(1))
  }
};

console.log(JSON.stringify(report, null, 2));
