# Installation & Build Instructions (Windows)

## 1. Run the Interactive Band 10 Simulator (Immediate — Zero Extra Installs)

```powershell
cd "c:\Users\Donna Shane\Documents\GNavigation"
node simulator/server.mjs
```

- Open `http://localhost:4173/simulator/` in Chrome, Edge, or Firefox.
- To preview on your **iPhone 13**, connect your iPhone to the same Wi-Fi network and open the `iPhone: http://<your-pc-ip>:4173/simulator/` URL printed in the terminal.

---

## 2. Package & Sideload the Xiaomi Smart Band 10 App (`.rpk`)

### Step A: Build Unsigned `.rpk` Locally (Works Now)
```powershell
node band-app/scripts/pack-rpk.mjs
```
Output: `band-app/dist/com.navi.band10-unsigned.rpk`

### Step B: Compile & Sign for Real Band 10 Hardware
1. Install **Xiaomi AIoT-IDE** from the Xiaomi IoT Developer Portal.
2. Open `c:\Users\Donna Shane\Documents\GNavigation\band-app` in AIoT-IDE.
3. Generate or import your signing certificate (`private.pem` / `certificate.pem`) and build a release `.rpk`.
4. To sideload onto your **Xiaomi Smart Band 10** from Windows (even if your daily phone is an **iPhone 13**):
   - Download **AstroBox** for Windows (`astrobox.online`).
   - Connect your Band 10 using its BLE Auth Token (or temporarily pair to an Android phone via *Settings → System → Connect new phone* on the Band 10, sideload with AstroBox / Notify for Xiaomi, then re-pair to your iPhone 13 — installed `.rpk` apps persist on the band).

---

## 3. Build & Install the iPhone 13 Companion App (`ios-companion/`)

Because Apple requires Xcode on macOS to sign and deploy `.ipa` binaries to an iPhone 13:
1. Copy the `ios-companion/` folder to a Mac with **Xcode 15+**.
2. Create a new iOS App project (`SwiftUI`, Bundle ID `com.navi.band10.ios`), add the `.swift` files and `Info.plist` keys, and enable **Background Modes → Location updates** in Signing & Capabilities.
3. Connect your **iPhone 13** via USB and click **Run** (works with a free Apple Developer account).
4. On your iPhone 13:
   - Open **Mi Fitness** → **Device** → **App notifications** → enable notifications for **NAVI**.
   - Grant **Always** Location permission and **Allow Notifications** when prompted by NAVI.

---

## 4. Build the Android Companion APK (`android-companion/`)

This Windows host does not currently have Java JDK 17 or Android Studio/SDK installed, so you have two clean options:

### Option A: Automatic Cloud Build (No Local SDK Required)
Push this repository to GitHub — the included workflow at `android-companion/.github/workflows/build-apk.yml` automatically compiles and uploads `navi-android-companion-debug.apk` as a downloadable artifact.

### Option B: Local Windows Build
1. Install **Android Studio** (or Temurin JDK 17 + Android SDK Command-Line Tools + Gradle 8.7).
2. Set `JAVA_HOME` and `ANDROID_HOME`.
3. Run:
   ```powershell
   cd "c:\Users\Donna Shane\Documents\GNavigation\android-companion"
   gradle assembleDebug
   ```
4. Install `app/build/outputs/apk/debug/app-debug.apk` onto your Android phone via USB (`adb install`) or direct file transfer.
