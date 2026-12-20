const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const source = path.join(root, "android", "app", "build", "outputs", "apk", "debug", "app-debug.apk");
const output = path.join(root, "release", "Vantage Android.apk");
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.copyFileSync(source, output);
require("./clean-release.cjs")();
console.log(output);
