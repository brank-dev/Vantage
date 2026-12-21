const assert = require("node:assert/strict");
const path = require("node:path");
const test = require("node:test");
const { _electron } = require("playwright");

test("the packaged desktop splash fades and reveals the app", async () => {
  const app = await _electron.launch({
    executablePath: process.env.VANTAGE_DESKTOP_EXE || path.join(__dirname, "build", "win-unpacked", "Vantage.exe"),
    args: [], timeout: 15000,
  });
  try {
    const page = await app.firstWindow();
    await page.waitForFunction(() => document.getElementById("desktopSplash"));
    await page.waitForFunction(() => {
      const splash = document.getElementById("desktopSplash");
      const opacity = Number(getComputedStyle(splash).opacity);
      return splash.hidden || (opacity > 0 && opacity < 1);
    }, undefined, { timeout: 5000 });
    await page.waitForFunction(() => document.getElementById("desktopSplash").hidden, undefined, { timeout: 3000 });
    assert.equal(await page.evaluate(() => location.hash), "");
    assert.equal(await page.locator("#trackerPage").isVisible(), true);
  } finally {
    await app.close();
  }
});
