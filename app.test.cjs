const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const sharp = require("sharp");
const os = require("node:os");

const root = __dirname;
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

test("the packaged app includes the complete tracker and offline dependencies", () => {
  const html = read("dist/index.html");
  assert.equal(html, read("tracker.html"));
  assert.match(html, /src="\.\/vendor\/chart\.umd\.js"/);
  assert.match(html, /src="\.\/app\.js"/);
  assert.match(html, /<title>Vantage<\/title>/);
  assert.match(html, /<h1>Vantage<\/h1>/);
  assert.match(html, /id="showTracker" aria-pressed="true">.*<span>Home<\/span><\/button>/);
  assert.match(html, /href="\.\/icons\/icon\.svg"/);
  assert.doesNotMatch(html, /https:\/\/cdn\./);
  assert.match(read("dist/vendor/chart.umd.js"), /Chart\.js/);
  assert.match(read("dist/vendor/chart.LICENSE.md"), /MIT License/);
  const manifest = JSON.parse(read("dist/manifest.webmanifest"));
  assert.equal(manifest.name, "Vantage");
  assert.equal(manifest.short_name, "Vantage");
  assert.equal(manifest.start_url, "./");
  assert.deepEqual(manifest.icons.map((icon) => icon.sizes), ["any", "192x192", "512x512", "512x512"]);
  for (const icon of manifest.icons) assert.ok(fs.existsSync(path.join(root, "dist", icon.src)));
  assert.ok(fs.existsSync(path.join(root, "dist/icons/icon.ico")));
  assert.equal(fs.existsSync(path.join(root, "dist/win-unpacked")), false);
  assert.equal(read("icons/icon.svg"), read("dist/icons/icon.svg"));
  assert.deepEqual(fs.readFileSync(path.join(root, "icons/icon.png")), fs.readFileSync(path.join(root, "dist/icons/icon.png")));
  assert.ok(fs.existsSync(path.join(root, "android/app/src/main/res/mipmap-hdpi/ic_launcher.png")));
  assert.match(read("dist/sw.js"), /fitness-tracker-[a-f0-9]{12}/);
});

test("Windows icon includes sharp native sizes and both supplied icon files are used", async () => {
  const icon = fs.readFileSync(path.join(root, "dist/icons/icon.ico"));
  const sizes = [16, 24, 32, 48, 64, 128, 256];
  assert.equal(icon.readUInt16LE(4), sizes.length);
  for (const [index, size] of sizes.entries()) {
    const entry = 6 + index * 16;
    assert.equal(icon[entry], size === 256 ? 0 : size);
    const length = icon.readUInt32LE(entry + 8);
    const offset = icon.readUInt32LE(entry + 12);
    const metadata = await sharp(icon.subarray(offset, offset + length)).metadata();
    assert.equal(metadata.width, size);
    assert.equal(metadata.height, size);
  }
  const png = path.join(root, "dist/icons/icon.png");
  assert.deepEqual(fs.readFileSync(png), fs.readFileSync(path.join(root, "icons/icon.png")));
  const metadata = await sharp(png).metadata();
  assert.equal(metadata.width, 2048);
  assert.equal(metadata.height, 2048);
  assert.equal(metadata.hasAlpha, true);
  for (const size of [192, 512]) {
    const expected = await sharp(png).resize(size, size).png().toBuffer();
    assert.deepEqual(fs.readFileSync(path.join(root, "dist/icons", `icon-${size}.png`)), expected);
  }
  const length = icon.readUInt32LE(14);
  const offset = icon.readUInt32LE(18);
  const { data, info } = await sharp(icon.subarray(offset, offset + length)).ensureAlpha()
    .raw().toBuffer({ resolveWithObject: true });
  let left = info.width, top = info.height, right = -1, bottom = -1;
  for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) {
    if (data[(y * info.width + x) * 4 + 3] <= 32) continue;
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x);
    bottom = Math.max(bottom, y);
  }
  assert.ok(left <= 1 && right >= 14, `icon occupies only columns ${left}-${right}`);
  assert.ok(top <= 1 && bottom >= 14, `icon occupies only rows ${top}-${bottom}`);
  assert.match(read("desktop/main.cjs"), /icons", "icon\.ico"/);
  assert.match(read("sw.js"), /"\.\/icons\/icon\.svg"/);
});

test("the Android and Windows native projects use the same app ID and built assets", () => {
  const config = JSON.parse(read("capacitor.config.json"));
  const pkg = JSON.parse(read("package.json"));
  assert.equal(config.webDir, "dist");
  assert.equal(config.appId, pkg.build.appId);
  assert.equal(config.appName, "Vantage");
  assert.equal(pkg.build.productName, "Vantage");
  assert.equal(pkg.name, "fitness-progress-tracker");
  assert.equal(JSON.parse(read("package-lock.json")).packages[""].version, pkg.version);
  assert.match(read("android/app/build.gradle"), new RegExp(`versionName "${pkg.version.replaceAll(".", "\\.")}"`));
  assert.match(read("android/app/build.gradle"), /versionCode 29/);
  assert.match(read("android/app/src/main/res/values/strings.xml"), /<string name="app_name">Vantage<\/string>/);
  assert.match(read("android/app/src/main/res/values/strings.xml"), /<string name="title_activity_main">Vantage<\/string>/);
  assert.match(read("android/app/build.gradle"), new RegExp(config.appId.replaceAll(".", "\\.")));
  assert.ok(fs.existsSync(path.join(root, "android/gradlew.bat")));
  assert.match(read("desktop/main.cjs"), /nodeIntegration: false/);
  assert.match(read("desktop/main.cjs"), /contextIsolation: true/);
  assert.match(read("desktop/main.cjs"), /sandbox: true/);
  assert.match(read("desktop/main.cjs"), /app\.setPath\("userData", userData\);\s*app\.setName\("Vantage"\)/);
  assert.match(read("desktop/main.cjs"), /show: false/);
  assert.match(read("desktop/main.cjs"), /ready-to-show/);
  assert.match(read("desktop/main.cjs"), /#desktop-splash/);
});

test("Android uses a dedicated high-resolution splash icon instead of a launcher mipmap", async () => {
  assert.match(read("android/app/src/main/res/values/styles.xml"), /windowSplashScreenAnimatedIcon">@drawable\/vantage_splash_icon/);
  const splash = path.join(root, "android/app/src/main/res/drawable-xxxhdpi/vantage_splash_icon.png");
  const metadata = await sharp(splash).metadata();
  assert.equal(metadata.width, 1536);
  assert.equal(metadata.height, 1536);
  const launcher = await sharp(path.join(root, "android/app/src/main/res/mipmap-xxxhdpi/ic_launcher_foreground.png")).metadata();
  assert.ok(metadata.width >= launcher.width * 8);
});

test("Windows setup can replace older installations without depending on cross-volume renames", () => {
  const pkg = JSON.parse(read("package.json"));
  assert.equal(pkg.build.nsis.include, "desktop/installer.nsh");
  const installer = read(pkg.build.nsis.include);
  assert.match(installer, /!macro customRemoveFiles[\s\S]*?RMDir \/r "\$INSTDIR"/);
  assert.match(installer, /!macro customUnInstallCheck[\s\S]*?IfErrors[\s\S]*?ReadRegStr \$VantageOldInstallDir SHELL_CONTEXT/);
  assert.match(installer, /FileExists\} "\$VantageOldInstallDir\\\$\{APP_EXECUTABLE_FILENAME\}"[\s\S]*?RMDir \/r "\$VantageOldInstallDir"/);
  assert.doesNotMatch(installer, /Rename|--delete-app-data|APPDATA/);
});

test("Android registers a native backup save dialog without storage permissions", () => {
  assert.match(read("android/app/src/main/java/com/fitnessprogresstracker/app/MainActivity.java"), /registerPlugin\(BackupPlugin\.class\)/);
  const plugin = read("android/app/src/main/java/com/fitnessprogresstracker/app/BackupPlugin.java");
  assert.match(plugin, /@CapacitorPlugin\(name = "VantageBackup"\)/);
  assert.match(plugin, /Intent\.ACTION_CREATE_DOCUMENT/);
  assert.match(plugin, /Intent\.EXTRA_TITLE, filename/);
  assert.match(plugin, /openOutputStream\(uri, "wt"\)/);
  assert.match(plugin, /result\.getResultCode\(\) != Activity\.RESULT_OK/);
  assert.doesNotMatch(read("android/app/src/main/AndroidManifest.xml"), /WRITE_EXTERNAL_STORAGE|MANAGE_EXTERNAL_STORAGE/);
});

test("automatic backups persist a single native target and Android steps use a foreground sensor", () => {
  const plugin = read("android/app/src/main/java/com/fitnessprogresstracker/app/BackupPlugin.java");
  assert.match(plugin, /takePersistableUriPermission/);
  assert.match(plugin, /openOutputStream\(target, "wt"\)/);
  assert.match(plugin, /ACTION_OPEN_DOCUMENT_TREE/);
  assert.match(plugin, /pruneBackups/);
  assert.match(read("android/app/src/main/java/com/fitnessprogresstracker/app/MainActivity.java"), /registerPlugin\(StepPlugin\.class\)/);
  assert.match(read("android/app/src/main/java/com/fitnessprogresstracker/app/StepPlugin.java"), /ACTIVITY_RECOGNITION/);
  assert.match(read("android/app/src/main/java/com/fitnessprogresstracker/app/StepService.java"), /TYPE_STEP_COUNTER/);
  assert.match(read("android/app/src/main/java/com/fitnessprogresstracker/app/StepService.java"), /startForeground/);
  assert.match(read("android/app/src/main/java/com/fitnessprogresstracker/app/StepService.java"), /notified-.*date/);
  assert.match(read("android/app/src/main/java/com/fitnessprogresstracker/app/StepService.java"), /notifyIfReached/);
  assert.match(read("android/app/src/main/AndroidManifest.xml"), /FOREGROUND_SERVICE_HEALTH/);
  assert.match(read("android/app/src/main/AndroidManifest.xml"), /foregroundServiceType="health"/);
  assert.match(read("desktop/main.cjs"), /fs\.renameSync\(temporary, target\)/);
  assert.match(read("desktop/preload.cjs"), /backupWrite/);
  assert.ok(JSON.parse(read("package.json")).build.files.includes("desktop/preload.cjs"));
});

test("release cleanup keeps current outputs and removes only generated old artifacts", () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "vantage-release-"));
  const release = path.join(temp, "release"), unpacked = path.join(temp, "packaged");
  fs.mkdirSync(path.join(release, "win-unpacked"), { recursive: true });
  fs.writeFileSync(path.join(release, "win-unpacked", "Vantage.exe"), "built");
  const version = JSON.parse(read("package.json")).version;
  for (const name of [`Vantage Setup ${version}.exe`, `Vantage ${version}.exe`, "Vantage Android.apk",
    "Vantage Setup 0.0.1.exe", "Vantage Setup 0.0.1.exe.blockmap", "builder-debug.yml", "notes.txt"])
    fs.writeFileSync(path.join(release, name), name);
  try {
    require("./scripts/clean-release.cjs")(release, unpacked);
    assert.deepEqual(fs.readdirSync(release).sort(), [`Vantage Setup ${version}.exe`, `Vantage ${version}.exe`, "Vantage Android.apk", "notes.txt"].sort());
    assert.equal(fs.readFileSync(path.join(unpacked, "Vantage.exe"), "utf8"), "built");
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test("the single user backup preserves meal plans, milestone definitions and routine settings", () => {
  const backup = JSON.parse(read("vantage-backup.json"));
  assert.equal(backup.type, "vantage-backup");
  assert.equal(backup.version, 2);
  assert.equal(backup.milestoneGroups.find((group) => group.type === "diet").items.length, 6);
  const achievements = backup.milestoneGroups.find((group) => group.type === "achievement").items;
  assert.ok(achievements.some(([key]) => key === "quitSmoking"));
  assert.ok(achievements.some(([key]) => key === "startedGym"));
  assert.equal(backup.nutrition.plans.find((plan) => plan.id === backup.nutrition.phasePlans.startedSecondMaintenance).name, "Second Maintenance Plan");
  assert.equal(Object.keys(backup.nutrition.plans[0].days).length, 7);
  assert.equal(backup.routineSettings["Machine Reverse Fly"]["Seat Adjustment"], "Level 7");
  assert.equal(backup.routineSettings["Reverse Fly"]["Seat Adjustment"], "Level 7");
  assert.equal(backup.routine.length, 4);
  assert.equal(backup.routine[0].exercises[0].name, "Bench Press");
  assert.ok(fs.existsSync(path.join(root, "dist/exercise-catalog.json")));
  const catalog = JSON.parse(read("dist/exercise-catalog.json"));
  assert.equal(catalog.find((exercise) => exercise.name === "Bench Press").sets, 3);
  const variationAliases = new Map([["Hanging Leg Raises", "Hanging Leg Raises (Knees to Chest)"], ["Pull-ups", "Pull-ups (Neutral Grip)"]]);
  for (const exercise of backup.routine.flatMap((day) => day.exercises)) {
    const id = exercise.trackerExercise || exercise.name;
    const entry = catalog.find((item) => item.id === (variationAliases.get(id) || id));
    assert.ok(entry, exercise.name);
    assert.equal(entry.sets, exercise.sets);
    assert.ok((entry.fields || []).every((field) => field.value === ""));
  }
  assert.doesNotMatch(read("tracker.html"), /Second Maintenance Plan|First Bulk|No Weed|Protein Shake/);
});

test("install prompt is optional, and native and standalone contexts do not register a service worker", () => {
  const listeners = new Map();
  const buttonListeners = new Map();
  const button = { hidden: true, addEventListener: (name, handler) => buttonListeners.set(name, handler) };
  const context = {
    document: { getElementById: () => button },
    window: { addEventListener: (name, handler) => listeners.set(name, handler),
      matchMedia: () => ({ matches: false }), Capacitor: { isNativePlatform: () => true } },
    location: { protocol: "https:", hostname: "localhost" },
    navigator: { serviceWorker: { register: () => { throw Error("native service worker"); } } },
    console,
  };
  vm.runInNewContext(read("app.js"), context);
  assert.equal(listeners.has("beforeinstallprompt"), false);
  assert.equal(listeners.has("load"), false);
  context.window.Capacitor = undefined;
  context.location = { protocol: "https:", hostname: "fitness.example" };
  let registration;
  context.navigator.serviceWorker.register = (url) => { registration = url; return Promise.resolve(); };
  vm.runInNewContext(read("app.js"), context);
  assert.equal(listeners.has("beforeinstallprompt"), true);
  listeners.get("beforeinstallprompt")({ preventDefault() {} });
  assert.equal(button.hidden, false);
  listeners.get("load")();
  assert.equal(registration, "./sw.js");
  listeners.get("appinstalled")();
  assert.equal(button.hidden, true);
});
