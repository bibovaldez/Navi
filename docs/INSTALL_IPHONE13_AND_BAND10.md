# Installing NAVI on Both iPhone 13 and Xiaomi Smart Band 10 (From Windows)

You do **not** need a Mac to build and install NAVI on your **iPhone 13**, and you do **not** need an Android phone to sideload onto your **Xiaomi Smart Band 10**. Follow these two parts in order.

---

## PART 1: Install NAVI on Your iPhone 13 (`.ipa` from Windows)

Because Apple requires Xcode on macOS to compile Swift apps, this project includes an automated **GitHub Actions macOS build workflow** (`.github/workflows/build-ios-ipa.yml`) that compiles `NAVI-iPhone13-unsigned.ipa` for free in ~3 minutes.

### Step 1: Build the `.ipa` Automatically on GitHub
1. Create a free repository on GitHub and push `c:\Users\Donna Shane\Documents\GNavigation`.
2. Open your repository on GitHub → click the **Actions** tab → select **Build NAVI iOS IPA (iPhone 13)** → click **Run workflow**.
3. Wait ~3 minutes for the green checkmark, then download the **`NAVI-iPhone13-IPA`** zip artifact and extract `NAVI-iPhone13-unsigned.ipa`.

### Step 2: Install onto Your iPhone 13 from Windows (No Mac Needed)
1. Download and install **Sideloadly** (`sideloadly.io`) on your Windows PC (also install iTunes & iCloud from Apple's website, not the Microsoft Store, if prompted).
2. Connect your **iPhone 13** to your PC with a Lightning cable and tap **Trust** on your iPhone.
3. Drag **`NAVI-iPhone13-unsigned.ipa`** into Sideloadly, enter your free Apple ID, and click **Start**.
4. On your iPhone 13:
   - Go to **Settings → General → VPN & Device Management** → tap your Apple ID → tap **Trust**.
   - Enable **Developer Mode** if prompted (**Settings → Privacy & Security → Developer Mode**).

### Step 3: Link NAVI to Your Xiaomi Smart Band 10 (via Mi Fitness)
1. Open **NAVI** on your iPhone 13 and grant **Always** Location + **Allow Notifications**.
2. Open **Mi Fitness** on your iPhone 13 → **Device** → **App notifications** → turn **ON** notifications for **NAVI**.
3. Return to **NAVI** and tap **"Test Mi Band 10 Buzz (Lock Screen in 4s)"**, then lock your iPhone 13.
4. In 4 seconds, your **Xiaomi Smart Band 10** will vibrate and display `↰ 150m · Test Turn | NAVI Linked`.
   - *Mi Fitness stays connected simultaneously, and navigation alerts work while your iPhone 13 screen is locked.*

---

## PART 2: Install the Native NAVI App (`.rpk`) on Your Xiaomi Smart Band 10

> **Honest Technical Note:** On iPhone 13, live turn-by-turn updates reach the Band 10 via **Part 1 (Apple ANCS notifications)** because Xiaomi does not expose its `@system.interconnect` SDK to third-party iOS apps. Installing the native `.rpk` gives you the standalone `212 × 520` AMOLED NAVI app directly on your Band 10 (and enables full live vector map streaming whenever paired with the Android companion).

### Step 1: Compile & Sign the `.rpk` on Windows
1. Download **Xiaomi AIoT-IDE** from the Xiaomi IoT Developer Portal (Windows installer).
2. Open the folder `c:\Users\Donna Shane\Documents\GNavigation\band-app` in AIoT-IDE.
3. Click **Build → Release `.rpk`** (AIoT-IDE compiles the `.ux` files and signs them with your certificate).
   - *(An unsigned archive is already packaged at `band-app/dist/com.navi.band10-unsigned.rpk`, which is useful for inspection, while AIoT-IDE produces the compiled + signed `.rpk` required by the Band 10 bootloader.)*

### Step 2: Sideload onto Your Xiaomi Smart Band 10 from Windows
1. Download **AstroBox** for Windows (`astrobox.online`).
2. Follow AstroBox's prompt to obtain your Band 10 BLE Auth Token and connect your Band 10 over Windows Bluetooth.
3. Drag your compiled `.rpk` into AstroBox to install **NAVI** onto your Xiaomi Smart Band 10.
4. Reconnect your Band 10 to **Mi Fitness** on your iPhone 13 — the installed NAVI app persists on the band.
