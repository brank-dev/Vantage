# Vantage

An offline fitness tracker for **Android** and **Windows**, with an installable web version. It includes workout logging, routine and meal plans, measurements, nutrition and milestones. All data stays on the current device; there is no account or automatic cross-device sync.

## Downloads and releases

Download the Windows installer, portable Windows app and Android APK from [GitHub Releases](https://github.com/brank-dev/Vantage/releases) once a release is published. The generated files are also kept in [release/](./release/) in the repo: `Vantage Setup <version>.exe` (installer), `Vantage <version>.exe` (portable) and `Vantage Android.apk`. The Windows `.exe` files use Git LFS because the installer exceeds GitHub's 100 MB regular-file limit; install [Git LFS](https://git-lfs.com/) and run `git lfs install` before cloning or publishing them. GitHub Releases provides direct download links without requiring Git LFS.

To publish a new version, build the Windows and Android files, then on GitHub open **Releases > Draft a new release**, create a tag matching the version (for example, `v1.1.11`), and upload the installer, portable `.exe` and APK from `release/`. The `.exe.blockmap` is optional and is used by the desktop packaging tooling. To keep the files in Git as well, run `git add .gitattributes .gitignore release/` before committing and pushing. Git LFS has storage and bandwidth quotas; avoid committing unchanged binaries again.

## Windows

1. Install Node.js 22.12+ and run `npm.cmd install` in this folder (PowerShell; `npm install` also works in Command Prompt).
2. Run `npm.cmd start` to open the Windows desktop app.
3. Run `npm.cmd run desktop` to create a Windows installer and a portable `.exe` under `release/`. The portable version does not need an installer. The first build needs internet access to download Electron packaging tools. The executables are unsigned; Windows SmartScreen may show a warning for a local build. A trusted certificate is required for signed distribution.

The Windows app displays the Vantage splash screen for 1.5 seconds, then fades it out. The web and Android launch behavior is unchanged.

## Android

1. Install Node.js 22.12+, Android Studio (including Android SDK 35 and a JDK 21), and set `ANDROID_HOME` to your SDK folder if Android Studio has not already done so. Gradle and its wrapper are included; the first build downloads dependencies.
2. Run `npm.cmd install`, then `npm.cmd run android:open`. Android Studio opens the native project.
3. Select a device or emulator and press **Run**, or choose **Build > Build App Bundle(s) / APK(s) > Build APK(s)**.
4. Alternatively, run `npm.cmd run android:apk` to build `release/Vantage Android.apk` (also available at `android/app/build/outputs/apk/debug/app-debug.apk`). Transfer that APK to Android and enable installation from your file manager when prompted. The debug APK is for local installation, not Google Play.
5. For Google Play, run `npm.cmd run android:bundle` and configure your own release signing key in Android Studio before distributing. The unsigned bundle is under `android/app/build/outputs/bundle/release/`.

Android 6.0+ is supported. The native app needs no internet connection once installed.

## Install from the web

Run `npm.cmd run build` followed by `npm.cmd run serve` and open `http://localhost:4173`. To install on another device, deploy the contents of `dist/` to HTTPS (for example, GitHub Pages or any static host). The web app works offline after its first successful load. On Android Chrome choose **Install App** when offered, or use the browser menu; on Windows Edge/Chrome choose **Install app** from the browser menu. Data is scoped to the host/origin; do not switch between different hosts if you want to retain it.

On mobile, the centered Vantage header includes a Settings cog. Bottom navigation opens Home, Tracking, Routine, Meal Plans and Milestones. Tracking has Training, Measurements and Nutrition & Steps tabs, each with Logger, Graphs & Stats and History. Settings includes a display scale slider; 100% is the maximum/default size.

The mobile Workout Log shows each exercise as a card with vertically listed sets, Done checkboxes and an Add set button. History and weekly comparison/average records also stack vertically to avoid sideways scrolling.

## Backups and moving data

Open **Settings** and choose **Export Data** to save `vantage-backup.json`, then choose **Import Data** on the other device. The Android app opens the system save dialog; mobile browsers may offer a save or share dialog, or download directly. The file includes workouts, measurements, nutrition, meal plans, diet and training phases, milestones, routine settings and appearance preferences. Imports replace existing data after confirmation. The included `vantage-backup.json` combines your previous tracker and routine backups and includes your saved meal plans and milestone names/dates. Older tracker-only and routine-only backups, including files named `fitness-backup.json`, can still be imported.

Use **Milestones** to add, rename or delete training phases and achievements. Open **Meal Plans > Edit Plans & Diets** to manage diet phases and edit meal names, times, ingredients, nutrition, targets and step goals, or assign and delete plans. Create a diet phase before making a plan so it can be assigned. Plans default to scheduled weekdays; choose **Choose a plan each day** to select from saved plans when logging nutrition. Ingredients have separate name and amount fields; use **Add Ingredient** for more rows. Diet phases can also store a goal weight, total gain/loss and weekly gain/loss; use negative values to lose weight and positive values to gain. Progress appears in **Overview**. **Nutrition & Steps > Graphs & Stats** shows daily steps, a 7-day average, totals, highest days and step-goal progress for 7 days, 30 days, the current phase or all time. The top-level **Settings** page controls the accent colour and grouped chart colours. In **Routine**, choose **Edit Routine** to select a split and assign each workout to a weekday. Full Body offers 1–7 days, including 3- and 5-day splits; Upper / Lower assigns Upper A, Lower A, Upper B and Lower B; Push / Pull / Legs assigns Push A, Pull A, Legs A, Push B, Pull B and Legs B. Then add predefined exercises or customize their prescription and form notes. Use the separate **Restructure Week** section in the editor or the Workout Log button to move workouts for just one week, including multiple workouts on one day or leaving closed days empty. Your usual routine and saved logs are unchanged. If you do not have a routine, the Routine tab and Workout Log offer **Create Routine**.

## Development and checks

- `npm.cmd run build` – build the offline web assets and native icons.
- `npm.cmd test` – tracker and packaging tests; run `npm.cmd run build` first.
- `npm.cmd exec -- playwright install chromium` then `npm.cmd run test:browser` – mobile/desktop viewport, offline and backup tests.
- `npm.cmd run desktop` then `npm.cmd run test:desktop` – verify the packaged Windows splash.
- `npm.cmd run android:sync` – refresh native Android web assets after edits.
- `npm.cmd start` – launch Electron on Windows.
- `npm.cmd run release:clean` – remove old generated releases and move unpacked Windows files out of `release/`; desktop and Android builds do this automatically.

The original `tracker.html` is the editable source. The chart library and its MIT license are copied locally; the app does not require a CDN.
