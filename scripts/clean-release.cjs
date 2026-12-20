const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const release = path.join(root, "release");
const packaged = path.join(root, "build", "win-unpacked");
const version = require("../package.json").version;
const current = new Set([`Vantage Setup ${version}.exe`, `Vantage Setup ${version}.exe.blockmap`,
  `Vantage ${version}.exe`, "Vantage Android.apk"]);

function cleanRelease(directory = release, output = packaged) {
  if (!fs.existsSync(directory)) return;
  const locked = [];
  const remove = (file) => {
    try { fs.rmSync(file, { maxRetries: 3, retryDelay: 250, force: true }); }
    catch (error) {
      if (["EPERM", "EBUSY"].includes(error.code)) locked.push(file);
      else throw error;
    }
  };
  const source = path.join(directory, "win-unpacked");
  if (fs.existsSync(source) && fs.statSync(source).isDirectory()) {
    fs.mkdirSync(path.dirname(output), { recursive: true });
    if (fs.existsSync(output)) fs.rmSync(output, { recursive: true, maxRetries: 3, retryDelay: 250 });
    fs.renameSync(source, output);
  }
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isFile() && !current.has(entry.name) &&
        (/^Vantage(?: Setup)? .*\.exe(?:\.blockmap)?$/.test(entry.name) ||
         /^Vantage Android(?: .*\.apk|\.apk)$/.test(entry.name) ||
         /^fitness-progress-tracker-.*\.(?:nsis\.7z|blockmap)$/.test(entry.name) ||
         ["builder-debug.yml", "builder-effective-config.yaml", "latest.yml"].includes(entry.name))) {
      remove(file);
    }
  }
  if (locked.length) throw Error(`Close running older Vantage releases and rerun release cleanup. Locked files: ${locked.join(", ")}`);
}

if (require.main === module) cleanRelease();
module.exports = cleanRelease;
