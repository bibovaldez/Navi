# NAVI — Navigation System for Xiaomi Smart Band 10

**NAVI** is an original, performance-first turn-by-turn navigation ecosystem engineered specifically for the **Xiaomi Smart Band 10** (`212 × 520` capsule AMOLED, Xiaomi Vela OS / HyperOS), with companion support for **iPhone 13 (iOS)** and **Android (Kotlin + Jetpack Compose)** plus a pixel-accurate interactive hardware simulator.

---

## Quick Start (Windows — 10 Seconds)

Requires only **Node.js** (already verified on this machine).

```powershell
# 1. Start the interactive Xiaomi Smart Band 10 Simulator (also reachable from your iPhone 13 on Wi-Fi)
node simulator/server.mjs
```

Open **`http://localhost:4173/simulator/`** in your browser.
- **Tap the Band 10 screen** to switch modes: `Live Map` → `Turn by Turn` → `Ultra Minimal`
- Test all **9 simulated scenarios** (turns, roundabouts, complex intersections, GPS loss, BLE drop, rerouting, arrival) or type any real destination using live OpenStreetMap + OSRM routing.

```powershell
# 2. Run automated unit & integration tests
node benchmarks/test-suite.mjs

# 3. Package the Xiaomi Vela Quick App (.rpk)
node band-app/scripts/pack-rpk.mjs

# 4. Run real performance benchmarks
node benchmarks/run-benchmarks.mjs
```

---

## Important Note for iPhone 13 Users

Because Xiaomi does not publish a public iOS third-party `Interconnect` SDK for App Store apps, NAVI provides **two honest, verified paths for iPhone 13**:

1. **Immediate Turn-by-Turn via iPhone 13 ANCS Bridge (`ios-companion/`)**:
   - Uses `CoreLocation` (background-capable while your iPhone 13 screen is locked) + Apple `MKDirections` + `UNUserNotificationCenter`.
   - Mi Fitness remains connected simultaneously and forwards compact NAVI turn cards (`↰ 180m · Main St | ETA 20:42`) to your Xiaomi Smart Band 10 over Apple ANCS with zero jailbreak or sideloading required.
2. **Native Xiaomi Vela Quick App (`band-app/`)**:
   - Full `212 × 520` AMOLED Live Map, Turn-by-Turn, and Ultra Minimal modes on the Band 10.
   - Can be compiled/signed in **Xiaomi AIoT-IDE** and sideloaded onto your Band 10 from Windows using **AstroBox** (or temporary Android pairing); live `@system.interconnect` streaming requires an Android companion with a matching keystore signature.

---

## Project Structure

| Directory / File | Description |
| :--- | :--- |
| `band-app/` | Native **Xiaomi Vela JS Quick App** (`212×520`, `<canvas>` vector renderer, `@system.interconnect`, `@system.vibrator`, `@system.brightness`, `@system.storage`, `.rpk` packager) |
| `simulator/` | Interactive **Xiaomi Smart Band 10 Hardware Simulator** (exact `212×520` capsule bezel, all 9 scenarios, live OSRM search, iPhone 13 ANCS preview, live BLE packet inspector) |
| `ios-companion/` | **iPhone 13 Companion App** (Swift + SwiftUI + MapKit + CoreLocation background tracking + Apple ANCS → Mi Fitness bridge) |
| `android-companion/` | **Android Companion App** (Kotlin + Jetpack Compose + MapLibre/OSRM/Nominatim + Google Maps Notification Mirror + Xiaomi Wearable SDK hook + GitHub Actions APK build) |
| `shared-protocol/` | Compact delta wire protocol (`105 B` per tick), zero-alloc vector projection engine, and all 9 test scenarios |
| `benchmarks/` | Automated test suite (`10/10` passing) and real performance benchmark runner |
| `docs/` | Architecture, Device Compatibility, Windows Installation, Performance Benchmarks, Troubleshooting, and Feature Matrix |

---

## Documentation

- [Architecture Documentation](docs/ARCHITECTURE.md)
- [Device Compatibility Report (Mi Band 10 + iPhone 13 + Android)](docs/DEVICE_COMPATIBILITY.md)
- [Installation Guide for Windows](docs/INSTALLATION_WINDOWS.md)
- [Performance Benchmark Report](docs/PERFORMANCE_BENCHMARKS.md)
- [Troubleshooting Guide](docs/TROUBLESHOOTING.md)
- [Feature Completion & Support Matrix](docs/FEATURE_MATRIX.md)
