<p align="center">
  <img src="icons/icon.svg" alt="Vantage logo" width="144" height="144">
</p>

<h1 align="center">Vantage</h1>

<p align="center"><strong>Your offline fitness tracker for Android, Windows and the web.</strong></p>

Vantage helps you log workouts, manage routines and meal plans, and track measurements, nutrition and your fitness journey. Your data stays on your device: there’s no account or automatic cross-device sync.

## Download Vantage

| Platform | What to download |
| --- | --- |
| Windows | [GitHub Releases](https://github.com/brank-dev/Vantage/releases) — choose `Vantage Setup <version>.exe` to install, or `Vantage <version>.exe` for the portable app. |
| Android | [GitHub Releases](https://github.com/brank-dev/Vantage/releases) — download `Vantage Android.apk`. Android 6.0+ is supported. |
| Web | [Run or host it yourself](#web-app) — the web app can be installed and works offline after its first successful load. |

If a GitHub Release hasn’t been published yet, browse the checked-in files in [release/](./release/). The Windows builds are unsigned; Windows SmartScreen may warn you when you open them. The Android APK is a debug build for local installation, not for Google Play.

## What you can track

- **Workouts:** Log exercises and sets, mark them done, and compare each exercise with its last saved session, including other workout days. Enable **Unilateral** on an exercise to record and complete left and right separately; choose the starting side and set order.
- **Routines:** Save multiple named routines, switch the active one at any time, set up a weekly split, assign workouts to days, customize exercises and form notes, and reorder exercises. Temporarily restructure individual weeks without changing your usual routine. Export or import individual routines for sharing, including exercise settings and temporary weeks, without sharing personal data or workout logs.
- **Measurements and Journey:** Record measurements and manage training phases and achievements.
- **Nutrition and steps:** Track meals, daily water (litres or US fluid ounces) and steps, save multiple meal plans per diet phase, switch the active plan at any time, and view progress toward your goals.
- **Data quality:** The 30-day workout figure counts a saved workout once when at least one set is logged, even if other sets are unchecked. Older and moved workouts still count; the Overview schedule separately shows whether every prescribed set is done.
- **Appearance:** Change the accent, chart and nutrition macro colours or adjust the display scale from 70% to 110% in **Settings**. The Settings page stays fixed while you preview the scale. Use the colour picker or enter a hex code on mobile and desktop. Choose kilograms or pounds separately for body-weight measurements and weight lifting; existing values are converted without changing saved data.

## Getting started

### Windows

To run from source, install [Node.js](https://nodejs.org/) 22.12+ and run these commands in PowerShell from the project folder:

```powershell
npm.cmd install
npm.cmd start
```

To build an installer and a portable `.exe` under `release/`:

```powershell
npm.cmd run desktop
```

The first build needs internet access to download Electron packaging tools. The portable app does not need an installer. Run a newer setup over an existing installation to update it; your data is kept. A trusted certificate is required for signed distribution. The Windows and mobile apps show the Vantage splash screen for 1.5 seconds before fading it out.

### Android

To build or run from source:

1. Install Node.js 22.12+, Android Studio, Android SDK 35 and JDK 21. Set `ANDROID_HOME` to your SDK folder if Android Studio hasn’t already done so.
2. Run `npm.cmd install`, then `npm.cmd run android:open`.
3. In Android Studio, select a device or emulator and press **Run**, or choose **Build > Build App Bundle(s) / APK(s) > Build APK(s)**.

To build an APK from PowerShell instead:

```powershell
npm.cmd run android:apk
```

The APK is saved to `release/Vantage Android.apk`; it is also available at `android/app/build/outputs/apk/debug/app-debug.apk`. Transfer it to Android and enable installation from your file manager when prompted. The app needs no internet once installed.

For Google Play, run `npm.cmd run android:bundle` and configure your own release signing key in Android Studio. The unsigned bundle is saved under `android/app/build/outputs/bundle/release/`.

### Web app

Run these commands, then open `http://localhost:4173`:

```powershell
npm.cmd run build
npm.cmd run serve
```

To use it on another device, deploy the contents of `dist/` to an HTTPS static host, such as GitHub Pages. To install it, choose **Install App** on Android Chrome or **Install app** in the Windows Edge/Chrome browser menu.

**Data is tied to the host/origin.** Don’t switch between different hosts if you want to retain your data; use a backup to move it.

## Back up or move your data

1. Open **Settings > Export Data** to save `vantage-backup-YYYY-MM-DD.json`.
2. On the other device, open **Settings > Import Data** and select that file.

Android opens the system save dialog; mobile browsers may offer a save/share dialog or download directly. Imports replace existing data after confirmation and report the number of meal plans and diet-phase assignments restored. Backups include workouts, measurements, nutrition, saved and active meal plans, diet and training phases, milestones, saved and active routines, routine settings and appearance preferences. If a saved plan’s phase assignment is missing, Vantage can recover it from its phase-specific ID or unique phase-plan name. Personal backups are not included in the repo. Older tracker-only and routine-only backups, including `fitness-backup.json`, can still be imported.

**Automatic backups:** In **Settings**, choose **Choose Backup Folder** to replace today’s dated file after each change while Vantage is open. Windows, Android and supported browsers use a persistent folder permission and remove only Vantage-dated backups older than 30 days. Manual exports also use that folder when configured; otherwise the suggested filename includes today’s date, and browsers/download managers may add a suffix if that file already exists. Browsers without folder access still support manual export; a legacy single-file target must be reselected as a folder to enable retention.

**Automatic steps:** On Android, enable **Automatic Steps** in Settings and allow Physical activity and notifications. Vantage uses the phone's step-counter sensor and a foreground notification; counts start when enabled and are merged into Steps when you reopen the app. Vantage does not read or sync Samsung Health; counts can differ, and steps from before enabling tracking are not backfilled. If you manually enter and save steps for a date, Vantage will not update that date automatically; manual entries take priority. Android battery restrictions or force-stopping the app can interrupt tracking; Windows and web browsers do not provide a standard step sensor and still support manual entry.

**Step-goal notifications:** Set a daily goal in **Tracking > Steps > Logger** and enable **Step Goal Notifications** in Settings if prompted. Vantage notifies you once per day when you reach that goal. On Android, automatic tracking can notify you while the app is closed; Windows and supported browsers can notify you while Vantage is open.

## Tips for using Vantage

- **Navigation:** On mobile, use the bottom navigation for **Home**, **Tracking**, **Routine**, **Diets** and **Journey**. The Settings cog is at the top right, opposite Refresh at the top left. Desktop also has Refresh at the top left. Refresh reloads the app; save any edits first. Navigation remembers where you scrolled in each page and tracking tab while the app stays open. The navigation buttons use rounded squares; only text boxes allow text selection.
- **Tracking:** Use the **Training**, **Measurements**, **Nutrition** and **Steps** tabs (a dropdown on mobile). Each has **Logger**, **Graphs & Stats** and **History** sections. History has a confirmed **Delete** action for each record. Nutrition and steps have separate loggers and histories; deleting one does not delete the other on the same day. On mobile, the tracking dropdown and section tabs stay at the top while scrolling.
- **Graphs:** Charts show up to six weeks at once. Scroll horizontally to view earlier or later weeks; weight and navel projections extend only two weeks beyond today and continue the trend from the last seven days.
- **Strength analytics:** **Tracking > Strength Training > Graphs & Stats** opens an overview with strength trends, progression opportunities, recent records and exercise performance. **Strength by Muscle Group** defaults to All time and shows indexed strength changes for primary muscles exercised in your routine; expand one group at a time to see the exercises and recorded performance behind increases and decreases. **Progression Frequency** defaults to All time and shows weekly weight and rep increases across comparable sessions; choose all routine exercises or a single exercise currently in your routine. **Time Between Weights** shows a single selected exercise: when each weight started and finished, the days at that weight, the gap to the next weight, and the total time to reach it. Rep increases count only at the same weight, including bodyweight exercises; timed exercises count weight increases only when a load is recorded. **View exercise breakdown** opens **Exercise Progression Status**. Its tabs open individual exercise charts, session comparisons, the Progression Centre and personal records; on mobile, use the analytics dropdown to switch views in the order Overview, Exercises, Comparison, Progression and Records. Choose a workout to jump to its closest scheduled date, or use the calendar to select a date and automatically select that day’s workout. Compare each exercise with its last earlier saved session, including other workout days and temporarily moved workouts. The workout dropdown shows the scheduled names for the selected date, and weekday dropdowns run Monday–Sunday; other options are alphabetical, with Custom first where available and your current choice selected. Progression filters show ready exercises, rep-building and potential plateaus; unilateral exercises show left and right under each set. Record cards show weekly or all-time records and expandable history.
- **Measurement, nutrition and steps dashboards:** **Measurements > Weight & Navel > Graphs & Stats** shows current readings, diet-phase performance, trends and weekly averages, plus BMI and estimated resting calories when your Personal Profile and weight are available. The adult BMI reference chart and weekly averages fit mobile screens without horizontal scrolling. **Measurements > Muscle > Graphs & Stats** shows current values, paired progression, symmetry, shoulder-to-navel and chest-to-navel ratios, and diet-phase comparisons. **Nutrition > Graphs & Stats** shows calorie intake, nutrient targets, maintenance estimates and weekly summaries. **Steps > Graphs & Stats** shows daily activity, goal consistency, weekly trends and comparisons between diet phases.
- **Workout log:** Exercises appear as expandable cards on mobile, with sets stacked vertically, **Done** checkboxes and an **Add set** button. The first unfinished exercise opens automatically. Desktop shows a session table with previous performance, set changes and progress; select an exercise to inspect its sets. Choosing a workout jumps to its closest scheduled date; choosing a date selects that day’s workout. Unsaved workout edits are kept locally as a draft. **Log One-Rep Max** opens its own logger; **Save Workout** stays above mobile navigation. History and session comparisons also stack vertically on mobile; comparison labels stay on the left and values on the right. Missing sets are left blank in history.
- **Measurement reminders:** In **Settings > Measurement Reminders**, choose Never, Daily, Weekly or Monthly separately for Weight & Navel and Muscle measurements. Defaults are Daily and Monthly. The calendar shows scheduled and logged measurements, and the Notification Centre shows those due today. A saved measurement clears that day’s reminder.
- **Rest-day workout preview:** Opening the workout logger or Routine on a rest day shows the next scheduled workout and its date, with a message explaining that today is a rest day.
- **Exercise settings and sharing:** In **Routine**, expand an exercise and choose **Edit exercise settings** to remove defaults or add custom settings. In **Edit Routine**, choose a saved routine and use **Export Routine** to share it, or **Import Routine** to add a shared routine without replacing your other data. Imported settings for matching exercise names are confirmed before replacement.
- **Exercise variations:** The routine editor and workout logger offer variations for Hanging Leg Raises, Pull-ups and Lat Pulldowns. Earlier unlabelled Hanging Leg Raises are kept as Knees to Chest and earlier Pull-ups as Neutral Grip; switching to a different variation keeps earlier logs under their original variation. **Restore default settings** in an exercise editor brings back the default options; save to keep the reset.
- **Diet phase planning:** In **Diets > Edit Diets > Edit Diet Phases**, choose **Plan Diet Phases For My Goal** next to **Add Diet Phase** to open the planner menu. Enter a goal weight and known maintenance calories, or use **Log Measurements** below the maintenance guidance to enter today's measurements for an estimate. Entries are saved to the usual Measurements and Personal Profile records; daily calories can still be logged in Nutrition. Choose a weekly target in percent of body weight or lb/week; the **Weekly Change Guide**, also available in **Measurements > Weight & Navel > Graphs & Stats**, shows separate surplus and deficit tables with daily calories, weekly gain/loss, and illustrative muscle/fat ranges tailored to your latest logged weight, not predictions. Without a weight, it shows general percentage ranges and prompts you to log one. If at least five of the last seven days have step logs, the planner automatically selects an activity level from their average and tells you; you can override it. The preview starts with 14 days of maintenance, then a cut or bulk; optional maintenance breaks are added for long phases. Review dates and existing phase conflicts before creating anything.
- **Water and weight:** **Measurements > Weight & Navel > Graphs & Stats** compares each day's water intake and weight, including the next-day weight change when both weights are recorded. The chart shows association, not causation. The Notification Centre marks logged workouts, measurements, nutrition, steps and water with a check mark.
- **Overview:** Quick loggers, current statistics, the next workout, diet phase progress and today's steps are grouped at the top. **Schedule** shows when today's workout is fully logged, including all exercises and prescribed sets. Desktop stat cards include sparklines; Current Weight shows the last seven calendar days when there are enough readings to display a trend. **Weekly Weight Change** switches to **Weight Change** when readings span less than seven days, showing the actual change instead of extrapolating a weekly rate. Select the entire **Today's Steps** card to open step statistics; the card is hidden until step tracking has been used or a goal is set. **Weekly Insights** includes weight trends, progression opportunities, personal records and exercise progression status; select the weight-trend insight to open the weight graph, or **View all insights** on mobile to see the additional cards. Personal Records lists all records achieved or matched this week, including earlier saves. The **Notification Centre** sits above the **Fitness Calendar** and shows today's unfinished workouts, missing nutrition and steps, due measurement reminders, upcoming diet phases and the last backup time when available. The calendar shows workouts, measurements, diet phases, scheduled meal plans and journal entries; select a day to add or edit its journal entries. **Data Quality** shows 30-day tracking coverage here only.
- **Routines:** Browse the week and select a workout day in **Routine**. Rest days show that no workouts are scheduled. Expand an exercise to see equipment settings and technique, or choose **Edit exercise settings**. Exercises stay in a single column on desktop and mobile. In **Edit Routine**, save, rename, duplicate or delete named routines, and select **Make Active** to switch; when you have multiple routines, the active selector is also on the Routine page. Each routine keeps its own split, exercises and temporary weeks. Choose a split and assign workouts to weekdays. **Full Body** supports 1–7 days; **Upper / Lower** and **Push / Pull / Legs** offer A/B workouts. Existing custom routines with all four named Upper / Lower workouts are recognized automatically, and their saved workout identities and temporary weeks are preserved. Add predefined exercises or customize their prescription and form notes. The global exercise catalog includes the Upper / Lower routine exercises for any user, without importing a personal backup. Select an exercise and use **Move Up** or **Move Down** to reorder it; the exercise dropdown is alphabetical, but the routine keeps your chosen order. Use the **Restructure Week** tab to move workouts for just one week without changing your usual routine or saved logs; you can also open it from **Workout Log**. If you have no routine, choose **Create Routine**.
- **Meal plans:** Choose **Diets > Edit Diets** to open **Edit Diet Phases** and create a phase before making a plan in **Edit Meal Plans** or editing ingredients. Save multiple plans per phase; select one and choose **Make Active** to switch at any time, or switch from the Diets page when multiple plans are saved. **New Blank Plan** and **Duplicate Plan** keep the existing plans. Use **Copy To Diet Phase** and **Copy Plan** to reuse a saved phase plan without creating a duplicate; later edits are saved only to the phase you edit. The Diets tab shows the selected day's planned calories, macro colours and meals; expand a meal to see its ingredients. Meals stay in a single column on desktop and mobile and start collapsed, unless a timed meal is within an hour of now. The Daily Macros chart shows each macro amount's share of the logged grams; milligrams are converted for comparison, and values marked `<` use their upper bound as an estimate. Edit meal names, times, ingredients, nutrition and targets. Use **Add Ingredient** for more rows; each ingredient has a separate name and amount. **Adjust For Me** previews changes to saved ingredient portions for the selected day’s calorie and macro targets; suggested gram portions are whole numbers. Keep a portion fixed, allow only an increase or decrease, or enter a suggested amount yourself, then recalculate. Custom ingredients and manual totals stay fixed; missing or uncertain nutrition is identified rather than silently treated as zero. Choose **Use These Portions** to apply the preview, then **Save Plan** to keep it. After copying a day, go to the destination and click **Save Plan** to keep the changes. Plans default to scheduled weekdays; choose **Choose a plan each day** to select from saved plans when logging nutrition.
- **Saved meals:** In **Edit Meal Plans**, choose **Save to Meal Library** on a meal to reuse it across plans and phases. Select it under **Saved Meal** and choose **Add Saved Meal** to insert an independent copy into the selected plan day; click **Save Plan** to keep that day. Use **Move Up** and **Move Down** on each meal to rearrange that day’s order. Existing meals from older backups are collected automatically, including distinct versions of meals with the same name. Use **Update Saved Meal** to change the library entry, or **Save as New Meal** to keep a separate version; existing plan copies are unchanged. Open **Manage Saved Meals** to see meals alphabetically with their source diet phases, or delete library entries without removing copies already in plans.
- **Ingredient catalog and macros:** Open **Diets > Edit Plans & Diets > Edit Ingredients** to save ingredients with nutrition per 100 g or 100 ml, or another reference amount and unit (such as whole, cube, slices, whole eggs or teaspoons). Select a saved ingredient in a meal; only its matching unit is available. Enter half a whole or cube as `0.5`, `½` or `1/2`; other fractions are supported too. Vantage calculates each known macro automatically when the portion uses the ingredient’s saved unit. Units are not converted. Enter label values such as `<0.5` in ingredient or manual nutrition fields; totals preserve the less-than sign when a value is uncertain, and calorie averages use only exact values. Custom ingredients and manual totals are still supported, and unknown values stay blank. In **Settings > Nutrition Macros**, choose which macros to track; protein, carbs, fat and fibre are on by default, with optional extras and custom macros in g or mg. Calories are always available for energy and maintenance tracking. Turning a macro off hides it without deleting saved values. Ingredient edits update linked meal plans, but saved daily logs keep their original totals.
- **Goals and progress:** Cut and bulk phases can store a goal weight and weekly loss or gain in your body-weight unit or as a percentage of your latest logged body weight. Enter the amount; the phase determines whether it is a gain or loss. Weekly changes keep two decimal places when needed. **Measurements > Weight & Navel > Graphs & Stats** shows goal progress, expected pace and a weight projection when there is a goal weight; the projection is an estimate and is hidden until there are enough readings to establish a trend. Maintenance phases track weight trends without weight goals. **Steps > Graphs & Stats** shows daily steps, 7-day averages, totals, highest days and step-goal progress for 7 days, 30 days, the current phase or all time. Open **Calories & Steps** from Nutrition or Steps and enter daily calories and optional steps to explore estimated step burn and possible weight-goal impact. Scenarios are not saved. Maintenance is estimated from complete calorie logs and a smoothed weight trend; short or sparse windows are marked preliminary, and stale estimates are not presented as current. If you have a known maintenance value, save it in **Nutrition > Graphs & Stats > Estimated Maintenance Calories**; choose a diet phase to save it there. **Diets > Edit Diets > Maintenance History** lists saved baselines and allows deletion; shortcuts are available from Estimated Maintenance and Daily Calories & Steps. Clearing an active baseline keeps its history. Daily Calories & Steps prefers the current phase’s saved baseline, then uses a general or most recent saved baseline when available; without known usual steps, it does not add a step adjustment. Step burn is an approximation, not a medical recommendation.
- **Journey:** Use **Journey** to add, rename or delete training phases and achievements. The **Goals** tab tracks strength, measurements, body weight, workouts, steps and completed cuts or bulks against targets. Completed goals stay complete and show the first recorded date they reached the target. Strength shows current performance as a percentage of the target; weight shows how close the current value is to the target from either direction. Measurement goals default to the first recorded value, or the first future reading if none exists; enter an optional starting value to choose a different baseline. Counts start at zero. **Lifetime Statistics** shows saved workouts with at least one logged set, separately logged exercise sessions, working sets, repetitions, training time, steps, personal records, completed diet phases, cuts and bulks, and training experience. Each card shows when that statistic was first tracked; diet phases also show the first completion date. Training time includes only explicitly entered workout durations; timed exercise sets are not counted as whole-workout time.
- **Personal Profile:** Save height, date of birth and gender in **Settings**. BMI uses height and the latest logged weight; resting calories additionally use age and female or male gender with the Mifflin–St Jeor formula. These are estimates, not medical advice.

## Development and checks

`tracker.html` is the editable source. The chart library and its MIT license are copied locally; the app does not require a CDN.

| Command | What it does |
| --- | --- |
| `npm.cmd run build` | Build the offline web assets and native icons. |
| `npm.cmd test` | Run tracker and packaging tests. Run `npm.cmd run build` first. |
| `npm.cmd exec -- playwright install chromium` | Install Chromium for the browser tests. |
| `npm.cmd run test:browser` | Run mobile/desktop viewport, offline and backup tests. |
| `npm.cmd run desktop` then `npm.cmd run test:desktop` | Build and verify the packaged Windows splash. |
| `npm.cmd run android:sync` | Refresh native Android web assets after edits. |
| `npm.cmd start` | Launch Electron on Windows. |
| `npm.cmd run release:clean` | Remove old generated releases and move unpacked Windows files out of `release/`. Desktop and Android builds do this automatically. |

Use `npm` instead of `npm.cmd` in Command Prompt.

## Publishing a release

1. Build the Windows and Android files with `npm.cmd run desktop` and `npm.cmd run android:apk`.
2. On GitHub, open **Releases > Draft a new release** and create a tag matching the version, such as `v1.1.23`.
3. Upload `Vantage Setup <version>.exe`, `Vantage <version>.exe` and `Vantage Android.apk` from `release/`. The `.exe.blockmap` is optional; it is used by the desktop packaging tooling.
4. Publish the release. GitHub Releases provides direct download links without requiring Git LFS.

To keep the files in Git as well, install [Git LFS](https://git-lfs.com/) and run `git lfs install` before cloning or publishing. The Windows `.exe` files use LFS because the installer exceeds GitHub’s 100 MB regular-file limit. Then stage the files with `git add .gitattributes .gitignore release/` before committing and pushing. Git LFS has storage and bandwidth quotas; avoid committing unchanged binaries again.
