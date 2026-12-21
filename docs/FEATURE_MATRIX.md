# NAVI Feature Completion & Platform Support Matrix

This document clearly distinguishes **Native Band 10 Vela App features**, **Smartphone Companion features (Android & iPhone 13)**, **Simulator-verified features**, and **Platform/Hardware limitations**.

| Feature | Band 10 Vela App (`.rpk`) | Android Companion | iPhone 13 Companion | Simulator | Status / Notes |
| :--- | :---: | :---: | :---: | :---: | :--- |
| Mode 1: Live Map (`212×520` vector, heading-up, auto-zoom) | Implemented | Streams data | *ANCS text only* | **Verified** | Full vector canvas on Band 10 & Simulator |
| Mode 2: Turn-by-Turn (giant arrow, distance, street, THEN) | Implemented | Streams data | *ANCS text* | **Verified** | Optimized for AMOLED outdoor glanceability |
| Mode 3: Ultra Minimal (arrow + distance, max battery) | Implemented | Streams data | *ANCS text* | **Verified** | >93% pure-black AMOLED pixels |
| Compact Delta Protocol (`105 B` ticks) | Implemented | Implemented | N/A (ANCS) | **Verified** | 96.56% smaller than verbose JSON |
| Distinct Haptics (Left / Right / U-Turn / Roundabout / Arrival) | Implemented (`@system.vibrator`) | Sends cues | System ANCS buzz | **Verified** | Visual + chassis vibration in simulator |
| Stale-data (`5s`) & Disconnect (`12s`) warnings + auto-recovery | Implemented | Auto-reconnect | Auto-resume | **Verified** | Out-of-order & expired packets discarded |
| Destination Search & Multi-Modal Routing (Walk/Bike/Moto/Drive) | Thin client | Nominatim + OSRM | Apple MapKit | **Verified** | Live OSRM search works in simulator |
| Missed-Turn Detection & Automatic Rerouting | Renders reroute | Cross-track `>45m` | Off-route check | **Verified** | Scenario #8 tests end-to-end |
| Google Maps Mirroring | Renders turns | `NotificationListenerService` | **Unsupported by iOS** | Simulated | iOS sandbox blocks reading other apps' notifications |
| Background Navigation (Screen Locked) | Always-on (`brightness`) | Foreground Service | `UIBackgroundModes: location` | N/A | Requires user "Always" location permission |
| Day / Night Theme, Metric / Imperial, Low-Battery Mode, Pause/Resume | Implemented | Implemented | Implemented | **Verified** | Swipe/tap on Band 10 or toggle on phone |
| Offline Route Caching | `@system.storage` | Local JSON cache | Active route memory | Built-in scenarios | Restores last route if connection drops |
| Installable `.rpk` Package | **Built (`unsigned`)** | — | — | — | `band-app/dist/com.navi.band10-unsigned.rpk` (sign in AIoT-IDE for device) |
| Compiled Android `.apk` Binary | — | **Source + CI workflow** | — | — | Local Windows host lacks JDK/Android SDK; GitHub Actions builds `.apk` automatically |
| Compiled iOS `.ipa` Binary | — | — | **Source complete** | — | Requires macOS + Xcode to sign for iPhone 13 |
