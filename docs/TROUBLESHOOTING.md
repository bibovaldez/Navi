# NAVI Troubleshooting Guide

## 1. Band 10 Shows `STALE` or `RECONNECTING...`
- **Cause**: No delta tick received for `> 5 s` (amber `STALE`) or `> 12 s` (`RECONNECTING...`).
- **Fix (Android)**: Ensure **Mi Fitness** and **NAVI** are excluded from battery optimization (*Settings → Apps → Battery → Unrestricted*) so Android does not suspend the foreground service when the screen locks.
- **Fix (iPhone 13)**: Ensure **Background App Refresh** is enabled and Location Permission for NAVI is set to **Always**.

## 2. iPhone 13 Turns Do Not Buzz on Xiaomi Smart Band 10
- Open **Mi Fitness** on your iPhone 13 → **Device** → **App notifications** → confirm **NAVI** is toggled **ON**.
- Check iPhone **Settings → Notifications → NAVI** → enable **Allow Notifications**, **Lock Screen**, and **Time Sensitive Notifications**.
- Confirm **Focus / Do Not Disturb** is not silencing NAVI notifications on iPhone 13.

## 3. `@system.interconnect` Refuses to Connect on Android
- Both `band-app/src/manifest.json` (`"package": "com.navi.band10"`) and `android-companion/app/build.gradle.kts` (`applicationId = "com.navi.band10"`) **must match identically**.
- Both the `.rpk` and `.apk` must be signed with certificates derived from the **same keystore**.
- Ensure the official **Mi Fitness** app is installed, paired to the Band 10, and running.

## 4. `NO GPS SIGNAL` Banner Appears
- Occurs inside tunnels, parking garages, or dense urban canyons.
- NAVI holds the last valid heading/route and automatically clears the amber banner as soon as GPS lock returns.

## 5. Live Route Search in Simulator Fails
- The simulator uses public OpenStreetMap Nominatim and OSRM endpoints. If you are offline or rate-limited, all **9 built-in offline scenarios** continue working without internet access.
