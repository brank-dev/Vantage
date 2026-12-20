const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const sharp = require("sharp");

const root = path.resolve(__dirname, "..");
const dist = path.join(root, "dist");
const icon = path.join(root, "icons", "icon.svg");
const iconPng = path.join(root, "icons", "icon.png");
const vendor = path.join(root, "vendor");
const chartRoot = path.dirname(path.dirname(require.resolve("chart.js/auto")));
const chart = path.join(chartRoot, "dist", "chart.umd.js");
const chartLicense = path.join(chartRoot, "LICENSE.md");

function copy(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
}

async function ico() {
  const sizes = [16, 24, 32, 48, 64, 128, 256];
  const images = await Promise.all(sizes.map((size) => windowsRaster(size)));
  const header = Buffer.alloc(6 + 16 * sizes.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sizes.length, 4);
  let offset = header.length;
  sizes.forEach((size, index) => {
    const entry = 6 + index * 16;
    header[entry] = size === 256 ? 0 : size;
    header[entry + 1] = size === 256 ? 0 : size;
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(images[index].length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += images[index].length;
  });
  return Buffer.concat([header, ...images]);
}

function raster(size) {
  return sharp(icon, { density: 288 }).resize(size, size).png().toBuffer();
}

async function windowsRaster(size) {
  const cropped = await sharp(icon, { density: 288 }).trim({ threshold: 8 }).png().toBuffer();
  const padding = size < 32 ? 0 : Math.max(1, Math.round(size * 0.025));
  return sharp(cropped).resize(size - padding * 2, size - padding * 2, {
    fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 },
  }).extend({
    top: padding, bottom: padding, left: padding, right: padding,
    background: { r: 0, g: 0, b: 0, alpha: 0 },
  }).png().toBuffer();
}

function rasterPng(size) {
  return sharp(iconPng).resize(size, size).png().toBuffer();
}

async function icons(directory) {
  fs.mkdirSync(directory, { recursive: true });
  if (path.resolve(directory) !== path.dirname(icon)) {
    copy(icon, path.join(directory, "icon.svg"));
    copy(iconPng, path.join(directory, "icon.png"));
  }
  fs.writeFileSync(path.join(directory, "icon.ico"), await ico());
  for (const size of [192, 512]) {
    fs.writeFileSync(path.join(directory, `icon-${size}.png`), await rasterPng(size));
  }
  await sharp(icon, { density: 288 }).resize(384, 384).extend({
    top: 64, bottom: 64, left: 64, right: 64, background: "#000000",
  }).png().toFile(path.join(directory, "icon-maskable-512.png"));
}

async function adaptiveForeground(size) {
  const inset = Math.round(size * 0.15);
  return sharp(icon, { density: 288 }).resize(size - inset * 2, size - inset * 2).extend({
    top: inset, bottom: inset, left: inset, right: inset, background: "#000000",
  }).png().toBuffer();
}

async function androidIcons() {
  const res = path.join(root, "android", "app", "src", "main", "res");
  if (!fs.existsSync(res)) return;
  const sizes = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
  for (const [density, size] of Object.entries(sizes)) {
    const directory = path.join(res, `mipmap-${density}`);
    fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(path.join(directory, "ic_launcher.png"), await rasterPng(size));
    fs.writeFileSync(path.join(directory, "ic_launcher_round.png"), await rasterPng(size));
    fs.writeFileSync(path.join(directory, "ic_launcher_foreground.png"), await adaptiveForeground(size));
  }
  const drawable = path.join(res, "drawable");
  fs.mkdirSync(drawable, { recursive: true });
  fs.writeFileSync(path.join(drawable, "ic_launcher_background.xml"),
    '<?xml version="1.0" encoding="utf-8"?>\n<shape xmlns:android="http://schemas.android.com/apk/res/android"><solid android:color="#000000"/></shape>\n');
  const splashIcon = path.join(res, "drawable-xxxhdpi");
  fs.mkdirSync(splashIcon, { recursive: true });
  // Android displays the splash icon much larger than launcher mipmaps.
  fs.writeFileSync(path.join(splashIcon, "vantage_splash_icon.png"), await adaptiveForeground(1536));
  const adaptive = path.join(res, "mipmap-anydpi-v26");
  fs.mkdirSync(adaptive, { recursive: true });
  const xml = '<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android"><background android:drawable="@drawable/ic_launcher_background"/><foreground android:drawable="@mipmap/ic_launcher_foreground"/></adaptive-icon>\n';
  fs.writeFileSync(path.join(adaptive, "ic_launcher.xml"), xml);
  fs.writeFileSync(path.join(adaptive, "ic_launcher_round.xml"), xml);
  for (const entry of fs.readdirSync(res).filter((name) => name.startsWith("drawable"))) {
    const file = path.join(res, entry, "splash.png");
    if (!fs.existsSync(file)) continue;
    const { width, height } = await sharp(file).metadata();
    const size = Math.round(Math.min(width, height) * 0.42);
    const logo = await rasterPng(size);
    await sharp({ create: { width, height, channels: 4, background: "#000000" } })
      .composite([{ input: logo, gravity: "center" }]).png().toFile(file + ".tmp");
    fs.renameSync(file + ".tmp", file);
  }
}

async function main() {
  fs.mkdirSync(dist, { recursive: true });
  fs.mkdirSync(vendor, { recursive: true });
  copy(chart, path.join(vendor, "chart.umd.js"));
  copy(chartLicense, path.join(vendor, "chart.LICENSE.md"));
  copy(path.join(root, "tracker.html"), path.join(dist, "index.html"));
  for (const file of ["app.js", "manifest.webmanifest", "exercise-catalog.json"])
    copy(path.join(root, file), path.join(dist, file));
  const hash = crypto.createHash("sha256");
  for (const file of ["tracker.html", "app.js", "manifest.webmanifest", "exercise-catalog.json", "icons/icon.svg", "icons/icon.png", "vendor/chart.umd.js"])
    hash.update(fs.readFileSync(path.join(root, file)));
  const worker = fs.readFileSync(path.join(root, "sw.js"), "utf8");
  fs.writeFileSync(path.join(dist, "sw.js"), worker.replace("fitness-tracker-v1", `fitness-tracker-${hash.digest("hex").slice(0, 12)}`));
  copy(path.join(vendor, "chart.umd.js"), path.join(dist, "vendor", "chart.umd.js"));
  copy(path.join(vendor, "chart.LICENSE.md"), path.join(dist, "vendor", "chart.LICENSE.md"));
  await icons(path.join(root, "icons"));
  await icons(path.join(dist, "icons"));
  await androidIcons();
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
