# Device Compatibility Report

## 1. Target Wearable: Xiaomi Smart Band 10 (Verified Specs)

| Attribute | Verified Specification |
| :--- | :--- |
| Display | 1.72" Capsule AMOLED Touchscreen |
| Resolution | **212 × 520 px** (DP width: 106, ~326 PPI) |
| Refresh Rate | 60 Hz active / 5 Hz Always-On Display (AOD) |
| Peak Brightness | 1500 nits HBM (automatic ambient brightness) |
| Operating System | **Xiaomi Vela OS** (NuttX RTOS kernel / HyperOS 2+) |
| Native App Format | **Vela JS Quick App (`.rpk`)** — NOT Wear OS / NOT Android APK |
| Supported System APIs | `@system.interconnect`, `@system.vibrator`, `@system.brightness`, `@system.storage`, `<canvas>` 2D |

> **Hardware Validation Notice:** Code, protocol, manifest, and `.rpk` packaging have been verified against Xiaomi Vela documentation and automated host tests. Physical on-device flashing and live BLE throughput on a retail Xiaomi Smart Band 10 unit have **not** been executed in this environment and require physical hardware validation.

---

## 2. Can Mi Fitness Remain Connected Simultaneously?

- **Android + Xiaomi Wearable SDK (`com.xiaomi.xms.wearable`)**: **YES.** Xiaomi's Interconnect API routes messages *through* the official **Mi Fitness (`com.xiaomi.wearable`)** app, so health sync, calls, and system notifications continue uninterrupted.
- **Android Notification Fallback**: **YES.** Mi Fitness remains the sole BLE host and forwards NAVI's compact turn notifications to the Band 10.
- **iPhone 13 (iOS) + Apple ANCS**: **YES.** Mi Fitness remains connected over BLE while iOS delivers NAVI's time-sensitive local notifications to the Band 10 via Apple Notification Center Service (ANCS).

---

## 3. Smartphone Compatibility Matrix (iPhone 13 vs Android)

| Capability | iPhone 13 (iOS) | Android (8.0+ / API 26+) |
| :--- | :--- | :--- |
| Turn-by-turn alerts while screen is locked | **Supported** (`CoreLocation` background + ANCS) | **Supported** (Foreground Location Service) |
| Mi Fitness simultaneous connection | **Supported** | **Supported** |
| Native `.rpk` live vector map streaming (`@system.interconnect`) | **Not publicly exposed by Xiaomi on iOS** | **Supported** (requires matching keystore + Xiaomi Wearable SDK AAR) |
| Installing `.rpk` onto Band 10 | **Indirect** (via **AstroBox** on Windows/iOS or temporary Android pairing; installed app persists after re-pairing to iPhone 13) | **Supported** (AIoT-IDE / AstroBox / Notify for Xiaomi) |
| Google Maps mirroring | **Not allowed by iOS sandbox** (use NAVI's built-in Apple MapKit routing instead) | **Supported** (`NotificationListenerService`) |

---

## 4. Regional & Firmware Notes

- **China vs Global Firmware**: Xiaomi Vela Quick App sideloading is most permissive on CN firmware; Global firmware restricts official Mi Fitness debug sideloading and typically requires community tools such as **AstroBox** (using the band's BLE Auth Token) or *Notify for Xiaomi* on Android.
- **Signing Requirement**: For `@system.interconnect` to establish a channel between the Android companion (`com.navi.band10`) and the Band 10 `.rpk`, both packages **must** share the exact same package ID (`com.navi.band10`) and be signed with certificates derived from the same keystore.
