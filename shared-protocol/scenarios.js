/**
 * NAVI Simulated Route Scenarios — Covers all 9 required test conditions:
 * 1. Straight roads
 * 2. Left and right turns
 * 3. Complex intersections (multi-lane keep-left + sharp right)
 * 4. Roundabouts (exit indicators)
 * 5. Multiple consecutive turns
 * 6. GPS signal loss & recovery
 * 7. Bluetooth disconnection & automatic recovery
 * 8. Missed-turn detection & route recalculation
 * 9. Destination arrival
 */

import { MANEUVER, TRAVEL_MODE } from './navi-protocol.js';

export const SCENARIOS = [
  {
    id: 'straight-highway',
    name: '1. Straight Road Cruise',
    description: 'High-speed straight corridor testing adaptive throttling and minimal battery draw.',
    travelMode: TRAVEL_MODE.DRIVE,
    destination: 'Oakbrook Center',
    speedMps: 18.0,
    points: [
      [41.7480, -87.9180],
      [41.7510, -87.9180],
      [41.7540, -87.9180],
      [41.7570, -87.9180]
    ],
    steps: [
      { idx: 0, maneuver: MANEUVER.STRAIGHT, nextManeuver: MANEUVER.RIGHT, currentStreet: 'Kingery Hwy', nextStreet: '22nd St Exit', roundaboutExit: 0 },
      { idx: 3, maneuver: MANEUVER.ARRIVE, nextManeuver: MANEUVER.ARRIVE, currentStreet: 'Kingery Hwy', nextStreet: 'Oakbrook Center', roundaboutExit: 0 }
    ],
    events: []
  },
  {
    id: 'left-right-turns',
    name: '2. Left & Right Turns',
    description: 'Urban grid with distinct left/right haptic patterns and early turn alerts.',
    travelMode: TRAVEL_MODE.DRIVE,
    destination: 'Burr Ridge Village',
    speedMps: 11.0,
    points: [
      [41.7480, -87.9180],
      [41.7498, -87.9180],
      [41.7498, -87.9155],
      [41.7514, -87.9155],
      [41.7514, -87.9178]
    ],
    steps: [
      { idx: 0, maneuver: MANEUVER.RIGHT, nextManeuver: MANEUVER.LEFT, currentStreet: 'County Line Rd', nextStreet: 'Burr Ridge Pkwy', roundaboutExit: 0 },
      { idx: 1, maneuver: MANEUVER.LEFT, nextManeuver: MANEUVER.LEFT, currentStreet: 'Burr Ridge Pkwy', nextStreet: 'Bridewell Dr', roundaboutExit: 0 },
      { idx: 2, maneuver: MANEUVER.LEFT, nextManeuver: MANEUVER.ARRIVE, currentStreet: 'Bridewell Dr', nextStreet: 'Village Center', roundaboutExit: 0 },
      { idx: 4, maneuver: MANEUVER.ARRIVE, nextManeuver: MANEUVER.ARRIVE, currentStreet: 'Village Center', nextStreet: 'Arrived', roundaboutExit: 0 }
    ],
    events: []
  },
  {
    id: 'complex-intersection',
    name: '3. Complex Intersection',
    description: 'Multi-branch junction with Keep Left followed immediately by Sharp Right.',
    travelMode: TRAVEL_MODE.MOTO,
    destination: 'Midway Terminal',
    speedMps: 10.5,
    points: [
      [41.7800, -87.7520],
      [41.7815, -87.7520],
      [41.7822, -87.7525],
      [41.7818, -87.7508],
      [41.7825, -87.7495]
    ],
    steps: [
      { idx: 0, maneuver: MANEUVER.KEEP_LEFT, nextManeuver: MANEUVER.SHARP_RIGHT, currentStreet: 'Cicero Ave', nextStreet: '59th St Ramp', roundaboutExit: 0 },
      { idx: 1, maneuver: MANEUVER.SHARP_RIGHT, nextManeuver: MANEUVER.MERGE, currentStreet: '59th St Ramp', nextStreet: 'Airport Access', roundaboutExit: 0 },
      { idx: 2, maneuver: MANEUVER.MERGE, nextManeuver: MANEUVER.ARRIVE, currentStreet: 'Airport Access', nextStreet: 'Departures Upper', roundaboutExit: 0 },
      { idx: 4, maneuver: MANEUVER.ARRIVE, nextManeuver: MANEUVER.ARRIVE, currentStreet: 'Departures Upper', nextStreet: 'Midway Terminal', roundaboutExit: 0 }
    ],
    events: []
  },
  {
    id: 'roundabout-exit',
    name: '4. Roundabout (3rd Exit)',
    description: 'Tests roundabout exit badge, auto-zoom on entry, and heading sweep.',
    travelMode: TRAVEL_MODE.BIKE,
    destination: 'Lakefront Trail',
    speedMps: 6.5,
    points: [
      [41.8800, -87.6240],
      [41.8810, -87.6240],
      [41.8812, -87.6237],
      [41.8815, -87.6238],
      [41.8816, -87.6242],
      [41.8813, -87.6245],
      [41.8813, -87.6260]
    ],
    steps: [
      { idx: 0, maneuver: MANEUVER.ROUNDABOUT_3, nextManeuver: MANEUVER.STRAIGHT, currentStreet: 'Monroe Dr', nextStreet: '3rd Exit · Harbor Way', roundaboutExit: 3 },
      { idx: 5, maneuver: MANEUVER.STRAIGHT, nextManeuver: MANEUVER.ARRIVE, currentStreet: 'Harbor Way', nextStreet: 'Lakefront Trail', roundaboutExit: 0 },
      { idx: 6, maneuver: MANEUVER.ARRIVE, nextManeuver: MANEUVER.ARRIVE, currentStreet: 'Lakefront Trail', nextStreet: 'Destination', roundaboutExit: 0 }
    ],
    events: []
  },
  {
    id: 'consecutive-turns',
    name: '5. Consecutive Rapid Turns',
    description: 'Tight back-to-back maneuvers (Left -> Right -> U-Turn -> Left) testing preloaded lookahead.',
    travelMode: TRAVEL_MODE.WALK,
    destination: 'Coffee Roasters',
    speedMps: 2.2,
    points: [
      [41.8900, -87.6300],
      [41.8904, -87.6300],
      [41.8904, -87.6305],
      [41.8908, -87.6305],
      [41.8908, -87.6301],
      [41.8905, -87.6301],
      [41.8905, -87.6296]
    ],
    steps: [
      { idx: 0, maneuver: MANEUVER.LEFT, nextManeuver: MANEUVER.RIGHT, currentStreet: 'Wells St', nextStreet: 'Erie St', roundaboutExit: 0 },
      { idx: 1, maneuver: MANEUVER.RIGHT, nextManeuver: MANEUVER.UTURN_RIGHT, currentStreet: 'Erie St', nextStreet: 'Franklin St', roundaboutExit: 0 },
      { idx: 2, maneuver: MANEUVER.RIGHT, nextManeuver: MANEUVER.UTURN_RIGHT, currentStreet: 'Franklin St', nextStreet: 'Huron St', roundaboutExit: 0 },
      { idx: 3, maneuver: MANEUVER.UTURN_RIGHT, nextManeuver: MANEUVER.LEFT, currentStreet: 'Huron St', nextStreet: 'LaSalle Alley', roundaboutExit: 0 },
      { idx: 5, maneuver: MANEUVER.LEFT, nextManeuver: MANEUVER.ARRIVE, currentStreet: 'LaSalle Alley', nextStreet: 'Coffee Roasters', roundaboutExit: 0 },
      { idx: 6, maneuver: MANEUVER.ARRIVE, nextManeuver: MANEUVER.ARRIVE, currentStreet: 'Coffee Roasters', nextStreet: 'Arrived', roundaboutExit: 0 }
    ],
    events: []
  },
  {
    id: 'gps-signal-loss',
    name: '6. GPS Signal Loss (Tunnel)',
    description: 'Enters underground tunnel (GPS lost for 6s), shows amber warning, then reacquires lock.',
    travelMode: TRAVEL_MODE.DRIVE,
    destination: 'Lower Wacker Exit',
    speedMps: 13.0,
    points: [
      [41.8860, -87.6360],
      [41.8860, -87.6320],
      [41.8860, -87.6280],
      [41.8875, -87.6280]
    ],
    steps: [
      { idx: 0, maneuver: MANEUVER.LEFT, nextManeuver: MANEUVER.ARRIVE, currentStreet: 'Lower Wacker Dr', nextStreet: 'Michigan Ave Ramp', roundaboutExit: 0 },
      { idx: 3, maneuver: MANEUVER.ARRIVE, nextManeuver: MANEUVER.ARRIVE, currentStreet: 'Michigan Ave', nextStreet: 'Lower Wacker Exit', roundaboutExit: 0 }
    ],
    events: [
      { atProgress: 0.28, type: 'gps_lost', durationMs: 6000 }
    ]
  },
  {
    id: 'bluetooth-disconnect',
    name: '7. Bluetooth Disconnection & Recovery',
    description: 'Simulates BLE drop, stale-data warning at 5s, disconnected state, and auto-resync.',
    travelMode: TRAVEL_MODE.DRIVE,
    destination: 'Union Station',
    speedMps: 11.5,
    points: [
      [41.8780, -87.6460],
      [41.8780, -87.6425],
      [41.8792, -87.6425],
      [41.8792, -87.6398]
    ],
    steps: [
      { idx: 0, maneuver: MANEUVER.LEFT, nextManeuver: MANEUVER.RIGHT, currentStreet: 'Adams St', nextStreet: 'Canal St', roundaboutExit: 0 },
      { idx: 1, maneuver: MANEUVER.RIGHT, nextManeuver: MANEUVER.ARRIVE, currentStreet: 'Canal St', nextStreet: 'Jackson Blvd', roundaboutExit: 0 },
      { idx: 3, maneuver: MANEUVER.ARRIVE, nextManeuver: MANEUVER.ARRIVE, currentStreet: 'Jackson Blvd', nextStreet: 'Union Station', roundaboutExit: 0 }
    ],
    events: [
      { atProgress: 0.30, type: 'ble_drop', durationMs: 7500 }
    ]
  },
  {
    id: 'route-recalculation',
    name: '8. Missed Turn & Auto-Reroute',
    description: 'Driver misses right turn, cross-track error triggers recalculation and fresh delta route.',
    travelMode: TRAVEL_MODE.DRIVE,
    destination: 'Millennium Park',
    speedMps: 12.0,
    points: [
      [41.8800, -87.6280],
      [41.8820, -87.6280],
      [41.8820, -87.6250],
      [41.8832, -87.6250]
    ],
    reroutePoints: [
      [41.8824, -87.6280],
      [41.8832, -87.6280],
      [41.8832, -87.6250]
    ],
    steps: [
      { idx: 0, maneuver: MANEUVER.RIGHT, nextManeuver: MANEUVER.LEFT, currentStreet: 'State St', nextStreet: 'Madison St', roundaboutExit: 0 },
      { idx: 1, maneuver: MANEUVER.LEFT, nextManeuver: MANEUVER.ARRIVE, currentStreet: 'Madison St', nextStreet: 'Michigan Ave', roundaboutExit: 0 },
      { idx: 3, maneuver: MANEUVER.ARRIVE, nextManeuver: MANEUVER.ARRIVE, currentStreet: 'Michigan Ave', nextStreet: 'Millennium Park', roundaboutExit: 0 }
    ],
    events: [
      { atProgress: 0.38, type: 'missed_turn', durationMs: 2800 }
    ]
  },
  {
    id: 'destination-arrival',
    name: '9. Destination Arrival',
    description: 'Final 90m approach with green arrival banner, celebratory double-pulse haptic, and completion state.',
    travelMode: TRAVEL_MODE.WALK,
    destination: 'Aesthoria Studio',
    speedMps: 2.5,
    points: [
      [41.7490, -87.9165],
      [41.7496, -87.9165],
      [41.7496, -87.9161]
    ],
    steps: [
      { idx: 0, maneuver: MANEUVER.RIGHT, nextManeuver: MANEUVER.ARRIVE, currentStreet: 'County Line Rd', nextStreet: 'Aesthoria Studio', roundaboutExit: 0 },
      { idx: 2, maneuver: MANEUVER.ARRIVE, nextManeuver: MANEUVER.ARRIVE, currentStreet: 'Aesthoria Studio', nextStreet: 'You have arrived', roundaboutExit: 0 }
    ],
    events: []
  }
];
