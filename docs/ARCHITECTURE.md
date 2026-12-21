# NAVI System Architecture

## 1. Design Philosophy

Wearables like the **Xiaomi Smart Band 10** run on an RTOS (**Xiaomi Vela / NuttX**) with tight RAM, CPU, and Bluetooth LE bandwidth budgets. NAVI follows a strict **Thin-Client Wearable / Heavy-Compute Smartphone** split:

- **Smartphone Companion (iPhone 13 / Android)**: Owns GPS tracking, geocoding (Nominatim / Apple MKLocalSearch), routing (OSRM / MKDirections), missed-turn cross-track detection, automatic rerouting, offline route caching, and adaptive BLE throttling.
- **Xiaomi Smart Band 10 (`com.navi.band10`)**: Owns local `212 × 520` `<canvas>` vector rendering, heading-up rotation, auto-zoom, haptic pattern playback, stale-data detection, and instant mode switching (Live Map / Turn-by-Turn / Ultra Minimal).

```mermaid
flowchart LR
    Phone["Smartphone Companion\n(iPhone 13 SwiftUI / Android Kotlin)"]
    Proto["NAVI Delta Protocol v1\n(105 B ticks / 630 B route init)"]
    AndroidLink["Xiaomi Wearable SDK\n(@system.interconnect via Mi Fitness)"]
    iOSLink["Apple ANCS Bridge\n(UNUserNotificationCenter -> Mi Fitness)"]
    Band["Xiaomi Smart Band 10\n(212x520 AMOLED · Xiaomi Vela OS)"]

    Phone --> Proto
    Proto -->|Android| AndroidLink --> Band
    Phone -->|iPhone 13| iOSLink --> Band
```

---

## 2. Verified Band 10 Display Geometry & Safe Zones

- **Resolution**: `212 × 520 px` (`designWidth: 212`, `~326 PPI`, `1.72"` capsule AMOLED)
- **Corner Radius**: `~106 px` semicircular top and bottom capsule ends
- **Usable Safe Zone**: `y = 44 px` to `y = 476 px`
  - Top status strip (connection dot + 3 mode indicator dots + ECO badge) sits centered at `y = 30 px` within the inner `76..140 px` horizontal chord.
  - Primary maneuver header sits at `y = 56..146 px`.
  - Live Map clipped viewport occupies `y = 148..414 px` with user chevron fixed at `(106, 342)` (lower-third lookahead bias).
  - Bottom ETA + remaining distance + progress bar sit at `y = 420..462 px` with `28 px` horizontal insets to clear the lower capsule curve.

---

## 3. NAVI Wire Protocol v1 (`shared-protocol/navi-protocol.js`)

To stay well under a single BLE 5.x MTU packet and avoid transmitting map images:

1. **Route Init Packet (`k: "init"`)** — Sent **once** at route start or reroute:
   - Encodes the simplified route polyline as integer delta micro-degrees (`1e-5 deg` ≈ `1.1 m` precision).
   - Preloads up to 4 upcoming maneuvers (`pm`) for instant lookahead.
   - Typical size for an 80-vertex route: **630 bytes**.
2. **Incremental Delta Tick (`k: "tick"`)** — Sent at adaptive intervals:
   - Omits unchanged strings (`ns`, `cs`) and unchanged flags.
   - Carries monotonic sequence number (`q`) and Unix timestamp (`t`).
   - Typical size: **105 bytes** (96.56% smaller than verbose JSON, 99.95% smaller than a `212×520` RGB565 bitmap).
3. **Stale & Out-of-Order Guard**:
   - Band 10 discards packets with `q <= lastSeq` or age `> 8 s` on arrival.
   - Local 1 Hz watchdog displays an amber `STALE` banner after `5 s` without updates and `RECONNECTING...` after `12 s`.

---

## 4. Adaptive Refresh & Battery Strategy

| Condition | Update Interval | Rationale |
| :--- | :--- | :--- |
| Approaching turn (`≤ 60 m`) | `350 ms` | Crisp turn-point countdown and instant haptic trigger |
| Turn approach (`60–200 m`) | `600 ms` | Smooth distance countdown |
| Highway cruise (`> 15 m/s`) | `800 ms` | Balanced update rate at speed |
| Urban straight (`> 200 m`) | `1200 ms` | Low BLE radio duty cycle |
| Stationary (`< 0.4 m/s`) | `2500 ms` | Minimal battery drain at red lights |
| Low-Battery Mode (`ECO`) | `2×` (min `1500 ms`) | Doubles battery endurance on long trips |

AMOLED power savings are maximized via `#000000` true-black backgrounds (>85% off pixels in Turn-by-Turn mode, >93% off pixels in Ultra Minimal mode).
