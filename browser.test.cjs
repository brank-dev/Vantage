const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { once } = require("node:events");
const test = require("node:test");
const { chromium } = require("playwright");

const origin = "http://localhost:4178";
const mobileUserAgent = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";
let server;
let browser;
const routineFixture = JSON.parse(fs.readFileSync(path.join(__dirname, "vantage-backup.json"), "utf8")).routine;

async function seedRoutine(page) {
  await page.addInitScript((routine) => {
    if (!localStorage.getItem("fitness-tracker-v1"))
      localStorage.setItem("fitness-tracker-v1", JSON.stringify({ sessions: [], body: [], exercises: [], routine, routineSplit: "upper-lower" }));
  }, routineFixture);
}

test.before(async () => {
  server = spawn(process.execPath, [path.join(__dirname, "scripts/serve.cjs")], {
    env: { ...process.env, PORT: "4178" }, stdio: ["ignore", "pipe", "pipe"],
  });
  await Promise.race([
    once(server.stdout, "data"),
    once(server, "exit").then(() => { throw Error("Web server exited"); }),
  ]);
  browser = await chromium.launch();
});

test.after(async () => {
  await browser?.close();
  server?.kill();
});

test("the desktop splash shows for 1.5 seconds then fades without affecting normal web launches", async () => {
  const context = await browser.newContext({ viewport: { width: 900, height: 700 } });
  const page = await context.newPage();
  try {
    await page.goto(origin);
    const splash = page.locator("#desktopSplash");
    assert.equal(await splash.isVisible(), false);
    await page.goto("about:blank");
    await page.goto(`${origin}/#desktop-splash`);
    await splash.waitFor({ state: "visible" });
    assert.equal(await splash.locator("img").getAttribute("src"), "./icons/icon.svg");
    assert.equal(await splash.evaluate((element) => getComputedStyle(element).backgroundColor), "rgb(0, 0, 0)");
    await page.waitForTimeout(1200);
    assert.equal(await splash.isVisible(), true);
    assert.equal(await splash.evaluate((element) => getComputedStyle(element).opacity), "1");
    await page.waitForFunction(() => {
      const opacity = Number(getComputedStyle(document.getElementById("desktopSplash")).opacity);
      return opacity > 0 && opacity < 1;
    }, undefined, { timeout: 1000 });
    await splash.waitFor({ state: "hidden", timeout: 1000 });
    assert.equal(await page.evaluate(() => location.hash), "");
    assert.equal(await page.locator("#trackerPage").isVisible(), true);
  } finally {
    await context.close();
  }
});

test("the page buttons stay at the top while scrolling the tracker and embedded pages", async () => {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    try {
      await seedRoutine(page);
      await page.goto(origin);
      const navigation = page.locator(viewport.width === 390 ? ".mobile-header" : ".page-switcher");
      assert.equal(await navigation.evaluate((element) => getComputedStyle(element).position), "sticky");
      if (viewport.width === 390) {
        await page.evaluate(() => window.scrollTo(0, 400));
        assert.ok(await page.evaluate(() => window.scrollY) > 0);
        assert.ok(Math.abs((await navigation.boundingBox()).y) <= 1);
      }
      for (const [button, frame] of viewport.width === 390
        ? [['[data-mobile-page="routine"]', "#routinePage"], ['[data-mobile-page="meals"]', "#mealPlansPage"]]
        : [["#showRoutine", "#routinePage"], ["#showMealPlans", "#mealPlansPage"]]) {
        await page.locator(button).click();
        await page.frameLocator(frame).locator(frame === "#routinePage" ? "h1" : "#meal-empty").waitFor();
        await page.evaluate(() => window.scrollTo(0, 700));
        if (frame === "#routinePage") assert.ok(await page.evaluate(() => window.scrollY) > 0);
        assert.ok(Math.abs((await navigation.boundingBox()).y) <= 1);
        for (const id of viewport.width === 390 ? ["#mobileSettings", '[data-mobile-page="home"]', '[data-mobile-page="routine"]', '[data-mobile-page="meals"]'] :
          ["#showTracker", "#showRoutine", "#showMealPlans", "#showSettings"]) {
          assert.equal(await page.locator(id).isVisible(), true);
          const buttonBounds = await page.locator(id).boundingBox();
          assert.ok(buttonBounds.y >= 0 && buttonBounds.y + buttonBounds.height < viewport.height);
        }
      }
      await page.locator(viewport.width === 390 ? '[data-mobile-page="home"]' : "#showTracker").click();
      assert.equal(await page.locator("#trackerPage").isVisible(), true);
      assert.equal(await page.evaluate(() => window.scrollY), 0);
    } finally {
      await context.close();
    }
  }
});

test("the navigation icon stays left of the buttons and indirect volume is light grey", async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  try {
    await seedRoutine(page);
    await page.goto(origin);
    const logo = page.locator(".mobile-brand img");
    assert.equal(await logo.isVisible(), true);
    assert.equal(await logo.getAttribute("src"), "./icons/icon.svg");
    const logoBounds = await logo.boundingBox();
    const settings = await page.locator("#mobileSettings").boundingBox();
    assert.ok(logoBounds.x > 100 && logoBounds.x < 200);
    assert.ok(settings.x > logoBounds.x + logoBounds.width);
    assert.equal(await page.getByText("Strength Progression · Body Weight · Navel Measurement").count(), 0);
    await page.locator('[data-mobile-page="routine"]').click();
    const routine = page.frameLocator("#routinePage");
    await routine.locator("#tab-volume").evaluate((button) => button.click());
    assert.equal(await routine.locator(".volume-fill.indirect").first().evaluate((element) => getComputedStyle(element).backgroundColor), "rgb(212, 212, 212)");
  } finally {
    await context.close();
  }
});

test("mobile tracking exposes three top tabs and three sub-tabs without a menu", async () => {
  const context = await browser.newContext({ viewport: { width: 360, height: 900 } });
  const page = await context.newPage();
  try {
    await page.goto(origin);
    assert.equal(await page.locator("#mobileTrackingTabs").isVisible(), false);
    assert.deepEqual(await page.locator("#mobileNav button span").allTextContents(), ["Home", "Tracking", "Routine", "Meal Plans", "Milestones"]);
    assert.equal(await page.locator("#mobileNav").evaluate((element) => getComputedStyle(element).position), "fixed");
    assert.equal(await page.locator('[data-mobile-page="home"]').evaluate((element) => getComputedStyle(element, "::before").width), "60px");
    await page.locator('[data-mobile-page="tracking"]').click();
    const tabs = page.locator("#mobileTrackingTabs");
    assert.equal(await tabs.isVisible(), true);
    assert.deepEqual(await tabs.locator("button").allTextContents(), ["Training", "Measurements", "Nutrition & Steps"]);
    assert.deepEqual(await page.locator('#strength [data-workspace-nav] .responsive-menu-items button').allTextContents(), ["LoggersLogger", "Graphs & Stats", "History"]);
    assert.equal(await page.locator('#strength [data-workspace-nav]').getByRole("button", { name: "Logger" }).isVisible(), true);
    const header = await page.locator(".mobile-header").boundingBox();
    const tracking = await tabs.boundingBox();
    assert.ok(Math.abs(tracking.y - (header.y + header.height)) <= 1);
    await tabs.getByRole("button", { name: "Measurements" }).click();
    const measurementTabs = await page.locator("#measurementTabs").boundingBox();
    const measurementSubtabs = await page.locator('#body [data-workspace-nav]').boundingBox();
    assert.ok(measurementTabs.y < measurementSubtabs.y);
    assert.ok(Math.abs(measurementSubtabs.y - (measurementTabs.y + measurementTabs.height)) <= 20);
    await tabs.getByRole("button", { name: "Nutrition & Steps" }).click();
    assert.equal(await page.locator("#nutrition").isVisible(), true);
    assert.equal(await page.locator('#nutrition [data-workspace-nav]').getByRole("button", { name: "Logger" }).isVisible(), true);
    await page.locator('[data-mobile-page="home"]').click();
    assert.equal(await page.locator("#overview").isVisible(), true);
    assert.equal(await tabs.isVisible(), false);
    await page.locator('[data-mobile-page="tracking"]').click();
    assert.equal(await page.locator("#nutrition").isVisible(), true);
  } finally {
    await context.close();
  }
});

test("routine and meal menus expose their labels and separate right-side actions", async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  try {
    await page.addInitScript((backup) => localStorage.setItem("fitness-tracker-v1", JSON.stringify(backup)),
      JSON.parse(fs.readFileSync(path.join(__dirname, "vantage-backup.json"), "utf8")));
    await page.goto(origin);
    await page.locator('[data-mobile-page="routine"]').click();
    const routine = page.frameLocator("#routinePage");
    await routine.locator(".responsive-menu-toggle").waitFor();
    assert.equal(await routine.locator(".responsive-menu-toggle .menu-label").textContent(), "Select a day to view");
    assert.equal(await routine.locator("nav #tab-volume").count(), 0);
    assert.equal(await routine.locator("#tab-volume").isVisible(), true);
    assert.match(await routine.locator("#routineTitle").textContent(), /^(Monday|Tuesday|Thursday|Friday) · /);
    await routine.locator("#tab-volume").click();
    assert.equal(await routine.locator("#routineTitle").textContent(), "Weekly Sets");
    await page.locator('[data-mobile-page="meals"]').click();
    const meals = page.frameLocator("#mealPlansPage");
    await meals.locator("#meal-plan-days .responsive-menu-toggle").waitFor();
    assert.equal(await meals.locator("#meal-plan-days .menu-label").textContent(), "Select a day to view");
    const days = await meals.locator("#meal-plan-days").boundingBox();
    const phases = await meals.locator("#phase-buttons").boundingBox();
    assert.ok(phases.x >= days.x + days.width);
    assert.ok(Math.abs(phases.y - days.y) <= 1);
    const edit = await meals.locator("#edit-meal-plans").boundingBox();
    assert.ok(edit.x > 180);
  } finally {
    await context.close();
  }
});

test("display scale previews, saves and resets while keeping mobile navigation in view", async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  page.on("dialog", (dialog) => dialog.accept());
  try {
    await page.addInitScript((backup) => {
      if (!localStorage.getItem("fitness-tracker-v1")) localStorage.setItem("fitness-tracker-v1", JSON.stringify(backup));
    }, JSON.parse(fs.readFileSync(path.join(__dirname, "vantage-backup.json"), "utf8")));
    await page.goto(origin);
    const headerBefore = await page.locator(".mobile-header").boundingBox();
    const navBefore = await page.locator("#mobileNav").boundingBox();
    await page.locator("#mobileSettings").click();
    await page.locator("#settingsScale").evaluate((input) => { input.value = "80"; input.dispatchEvent(new Event("input", { bubbles: true })); });
    assert.equal(await page.evaluate(() => document.documentElement.style.zoom), "1");
    assert.equal(await page.locator("#trackerPage").evaluate((element) => element.style.zoom), "0.8");
    assert.equal(await page.locator("#settingsScaleValue").textContent(), "80%");
    assert.deepEqual(await page.locator(".mobile-header").boundingBox(), headerBefore);
    assert.deepEqual(await page.locator("#mobileNav").boundingBox(), navBefore);
    await page.locator("#settingsForm button[type=submit]").click();
    await page.locator('[data-mobile-page="home"]').click();
    const chart = await page.locator("#overviewStrengthChart").boundingBox();
    const chartBox = await page.locator("#overviewChartContainer").boundingBox();
    assert.ok(chart && chartBox);
    assert.ok(Math.abs(chart.width - chartBox.width) <= 2);
    await page.locator("#mobileSettings").click();
    await page.reload();
    assert.equal(await page.locator("#trackerPage").evaluate((element) => element.style.zoom), "0.8");
    const nav = await page.locator("#mobileNav").boundingBox();
    assert.ok(Math.abs(nav.y + nav.height - 844) <= 1);
    await page.locator("#mobileSettings").click();
    await page.locator("#settingsReset").click();
    assert.equal(await page.locator("#trackerPage").evaluate((element) => element.style.zoom), "1");
  } finally {
    await context.close();
  }
});

test("a single backup restores tracker, routine, milestones and meal plans and exports them together", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  page.on("dialog", (dialog) => dialog.accept());
  try {
    await page.goto(origin);
    const backup = JSON.parse(fs.readFileSync(path.join(__dirname, "vantage-backup.json"), "utf8"));
    assert.equal(await page.getByRole("button", { name: "Export Data" }).count(), 0);
    assert.equal(await page.getByRole("button", { name: "Import Data" }).count(), 0);
    await page.locator("#showSettings").click();
    assert.equal(await page.getByRole("button", { name: "Export Data" }).isVisible(), true);
    assert.equal(await page.getByRole("button", { name: "Import Data" }).isVisible(), true);
    assert.equal(await page.locator("#settings .panel > :nth-child(2)").getAttribute("class"), "controls backup-actions");
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Import Data" }).click();
    await (await chooser).setFiles({ name: "fitness-backup.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(backup)) });
    await page.waitForFunction(() => JSON.parse(localStorage.getItem("fitness-tracker-v1") || "{}").routineSettings?.["Machine Reverse Fly"]);
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("fitness-tracker-v1")));
    assert.equal(stored.milestoneGroups.length, 3);
    assert.equal(stored.nutrition.plans.find((plan) => plan.id === stored.nutrition.phasePlans.startedSecondMaintenance).name, "Second Maintenance Plan");
    assert.deepEqual(await page.locator("#settingsChartColors legend").allTextContents(), ["Strength", "Measurements", "Workout sets", "Diet phases", "Overview"]);
    for (let index = 1; index <= 6; index++) assert.equal(await page.locator(`[data-chart-color="set${index}"]`).count(), 1);
    await page.locator("#settingsAccent").fill("#123456");
    await page.locator('[data-chart-color="upper"]').fill("#654321");
    await page.locator("#settingsScale").evaluate((input) => { input.value = "85"; input.dispatchEvent(new Event("input", { bubbles: true })); });
    await page.locator("#settingsForm button[type=submit]").click();
    await page.locator("#showTracker").click();
    assert.equal(await page.evaluate(() => Chart.getChart(document.getElementById("overviewStrengthChart")).data.datasets.find((dataset) => dataset.label === "Upper").borderColor), "#654321");
    await page.locator("#showRoutine").click();
    const routine = page.frameLocator("#routinePage");
    await routine.locator("h1").waitFor();
    assert.match(await routine.locator("article").filter({ hasText: "Machine Reverse Fly" }).textContent(), /Seat Adjustment: Level 7/);
    assert.equal(await routine.locator("html").evaluate((element) => getComputedStyle(element).getPropertyValue("--accent").trim()), "#123456");
    assert.equal(await routine.getByRole("button", { name: "Export Data" }).count(), 0);
    assert.equal(await routine.getByRole("button", { name: "Import Data" }).count(), 0);
    await page.locator("#showSettings").click();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export Data" }).click();
    const file = await download;
    assert.equal(file.suggestedFilename(), "vantage-backup.json");
    const exported = JSON.parse(fs.readFileSync(await file.path(), "utf8"));
    assert.equal(exported.type, "vantage-backup");
    assert.equal(exported.version, 2);
    assert.equal(exported.routineSettings["Machine Reverse Fly"]["Seat Adjustment"], "Level 7");
    assert.equal(exported.milestoneGroups.length, 3);
    assert.equal(exported.nutrition.plans.length, backup.nutrition.plans.length);
    assert.equal(exported.settings.accent, "#123456");
    assert.equal(exported.settings.chartColors.upper, "#654321");
    assert.equal(exported.settings.scale, 85);
    assert.equal(await page.locator("#backupStatus").textContent(), "Backup download started.");
    await page.locator("#settingsReset").click();
    await page.locator("#import").setInputFiles({ name: "vantage-backup.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(exported)) });
    await page.waitForFunction(() => JSON.parse(localStorage.getItem("fitness-tracker-v1")).settings.scale === 85);
    assert.equal(await page.locator("#settingsAccent").inputValue(), "#123456");
    assert.equal(await page.locator('[data-chart-color="upper"]').inputValue(), "#654321");
  } finally {
    await context.close();
  }
});

test("mobile export opens a save picker, handles cancellation and falls back to a download", async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: mobileUserAgent, acceptDownloads: true });
  const page = await context.newPage();
  try {
    await page.goto(origin);
    await page.locator("#mobileSettings").click();
    await page.evaluate(() => {
      window.pickerOptions = null;
      window.savedBackup = null;
      window.showSaveFilePicker = async (options) => {
        window.pickerOptions = options;
        if (window.cancelPicker) throw new DOMException("Canceled", "AbortError");
        return { createWritable: async () => ({
          write: async (blob) => { window.savedBackup = await blob.text(); },
          close: async () => { window.pickerClosed = true; },
          abort: async () => { window.pickerAborted = true; },
        }) };
      };
    });
    await page.getByRole("button", { name: "Export Data" }).click();
    await page.waitForFunction(() => window.pickerClosed);
    assert.equal(await page.evaluate(() => window.pickerOptions.suggestedName), "vantage-backup.json");
    assert.deepEqual(await page.evaluate(() => window.pickerOptions.types[0].accept), { "application/json": [".json"] });
    assert.equal(await page.evaluate(() => JSON.parse(window.savedBackup).type), "vantage-backup");
    assert.equal(await page.locator("#backupStatus").textContent(), "Backup exported.");
    await page.evaluate(() => { window.cancelPicker = true; });
    await page.getByRole("button", { name: "Export Data" }).click();
    await page.waitForFunction(() => document.getElementById("backupStatus").textContent === "Export canceled.");
    assert.equal(await page.getByRole("button", { name: "Export Data" }).isEnabled(), true);
    await page.evaluate(() => {
      window.showSaveFilePicker = undefined;
      Object.defineProperty(navigator, "share", { configurable: true, value: undefined });
    });
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export Data" }).click();
    assert.equal((await download).suggestedFilename(), "vantage-backup.json");
    assert.equal(await page.locator("#backupStatus").textContent(), "Backup download started.");
  } finally {
    await context.close();
  }
});

test("mobile sharing and native Android export use the same backup filename and content", async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: mobileUserAgent });
  const page = await context.newPage();
  try {
    await page.goto(origin);
    await page.locator("#mobileSettings").click();
    await page.evaluate(() => {
      window.showSaveFilePicker = undefined;
      Object.defineProperty(navigator, "canShare", { configurable: true, value: ({ files }) => files[0].name === "vantage-backup.json" });
      Object.defineProperty(navigator, "share", { configurable: true, value: async ({ files }) => {
        window.sharedBackup = { name: files[0].name, content: await files[0].text() };
      } });
    });
    await page.getByRole("button", { name: "Export Data" }).click();
    await page.waitForFunction(() => window.sharedBackup);
    assert.equal(await page.evaluate(() => window.sharedBackup.name), "vantage-backup.json");
    assert.equal(await page.evaluate(() => JSON.parse(window.sharedBackup.content).type), "vantage-backup");
    assert.equal(await page.locator("#backupStatus").textContent(), "Backup shared.");
    await page.evaluate(() => {
      window.Capacitor = { isNativePlatform: () => true, Plugins: { VantageBackup: { save: async (options) => {
        window.nativeBackup = options;
        if (window.nativeFailure) throw Error("The file could not be written.");
        return { cancelled: Boolean(window.nativeCancelled) };
      } } } };
    });
    await page.getByRole("button", { name: "Export Data" }).click();
    await page.waitForFunction(() => document.getElementById("backupStatus").textContent === "Backup exported.");
    assert.equal(await page.evaluate(() => window.nativeBackup.filename), "vantage-backup.json");
    assert.equal(await page.evaluate(() => JSON.parse(window.nativeBackup.content).type), "vantage-backup");
    await page.evaluate(() => { window.nativeCancelled = true; });
    await page.getByRole("button", { name: "Export Data" }).click();
    await page.waitForFunction(() => document.getElementById("backupStatus").textContent === "Export canceled.");
    await page.evaluate(() => { window.nativeFailure = true; });
    await page.getByRole("button", { name: "Export Data" }).click();
    await page.waitForFunction(() => document.getElementById("backupStatus").textContent.includes("The file could not be written."));
    assert.equal(await page.getByRole("button", { name: "Export Data" }).isEnabled(), true);
  } finally {
    await context.close();
  }
});

test("users can add and edit milestones, customize meal times and targets, and save chart colors", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  page.on("dialog", (dialog) => dialog.accept());
  try {
    await page.goto(origin);
    await page.locator("#showMealPlans").click();
    const mealFrame = page.frameLocator("#mealPlansPage");
    assert.match(await mealFrame.locator("#meal-empty").textContent(), /Create a diet phase/);
    assert.equal(await mealFrame.locator("#manage-diet-phases").count(), 0);
    await mealFrame.locator("#create-diet-phase").click();
    await page.locator("#dietPhaseName").fill("My Cut");
    await page.locator("#dietPhaseKind").selectOption("cut");
    await page.locator("#dietPhaseAddForm button[type=submit]").click();
    const key = await page.evaluate(() => JSON.parse(localStorage.getItem("fitness-tracker-v1")).milestoneGroups.find((group) => group.type === "diet").items[0][0]);
    const card = page.locator(`[data-key="${key}"]`);
    await card.locator(".milestone-summary").click();
    await card.locator('input[type="text"]').fill("My Custom Cut");
    await card.locator('button[type="submit"]').click();
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("fitness-tracker-v1")).milestoneGroups.find((group) => group.type === "diet").items[0][1]), "My Custom Cut");
    await page.locator("#nutritionPhase").selectOption(key);
    await page.locator("#nutritionPlanName").fill("My Plan");
    await page.locator('[data-meal-name]').fill("Breakfast");
    await page.locator('[data-meal-time]').fill("8:30 AM");
    await page.locator('[data-meal-ingredient-name]').fill("Custom ingredients");
    await page.locator('[data-meal-ingredient-amount]').fill("100");
    await page.locator('[data-meal-metric="calories"]').fill("500");
    await page.locator('[data-meal-target="calories"]').fill("2000");
    await page.locator("#nutritionPlanSteps").fill("7500");
    await page.locator("#nutritionPlanSave").click();
    const plan = await page.evaluate(() => JSON.parse(localStorage.getItem("fitness-tracker-v1")).nutrition.plans[0]);
    assert.equal(plan.name, "My Plan");
    assert.equal(plan.days.Monday.items[0].time, "8:30 AM");
    assert.equal(plan.scheduleMode, "scheduled");
    assert.equal(plan.days.Monday.items[0].ingredientRows[0].name, "Custom ingredients");
    assert.equal(plan.days.Monday.items[0].ingredientRows[0].amount, 100);
    assert.equal(plan.days.Monday.targets.calories, 2000);
    assert.equal(plan.days.Monday.steps, 7500);
    await page.locator("#showSettings").click();
    await page.locator("#settingsAccent").fill("#123456");
    await page.locator('[data-chart-color="upper"]').fill("#654321");
    await page.locator("#settingsForm button[type=submit]").click();
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--red-dark").trim()), "#123456");
    const settings = await page.evaluate(() => JSON.parse(localStorage.getItem("fitness-tracker-v1")).settings);
    assert.equal(settings.accent, "#123456");
    assert.equal(settings.chartColors.upper, "#654321");
    await page.reload();
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--red-dark").trim()), "#123456");
    await page.locator("#showRoutine").click();
    await page.frameLocator("#routinePage").locator("#createRoutine").click();
    await page.locator('[data-routine-day="Saturday"]').selectOption("custom");
    await page.locator("#routineSaveSplit").click();
    await page.locator("#routineExerciseName").fill("Custom Lift");
    await page.locator("#routineExerciseSets").fill("3");
    await page.locator("#routineExerciseMin").fill("8");
    await page.locator("#routineExerciseMax").fill("12");
    await page.locator("#routineExerciseMode").selectOption("optional");
    await page.locator("#routineSettingsForm button[type=submit]").click();
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("fitness-tracker-v1")).routine[0].exercises[0].name), "Custom Lift");
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("fitness-tracker-v1")).routine[0].exercises[0].mode), "optional");
    await page.locator("#showRoutine").click();
    await page.frameLocator("#routinePage").getByRole("heading", { name: "Custom Lift" }).waitFor();
  } finally {
    await context.close();
  }
});

test("routine editing offers splits, weekday scheduling and predefined exercise details", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  page.on("dialog", (dialog) => dialog.accept());
  try {
    await page.goto(origin);
    await page.locator("#showRoutine").click();
    await page.frameLocator("#routinePage").locator("#createRoutine").click();
    await page.locator("#routineEditor").waitFor({ state: "visible" });
    assert.equal(await page.locator("#routineDayTitle").count(), 0);
    assert.equal(await page.locator("#routineAddDay").count(), 0);
    assert.equal(await page.locator("#routineDeleteDay").count(), 0);
    assert.equal(await page.locator("#routineSplitDays + .controls #routineSaveSplit").count(), 1);
    assert.equal(await page.locator("#routineWeekPanel h2").textContent(), "Restructure Week");
    assert.equal(await page.locator("#routineSettingsForm #routineWeekDays").count(), 0);
    await page.locator("#routineSplit").selectOption("upper-lower");
    for (const [day, part] of [["Monday", "Upper A"], ["Tuesday", "Lower A"], ["Thursday", "Upper B"], ["Friday", "Lower B"]])
      await page.locator(`[data-routine-day="${day}"]`).selectOption(part);
    await page.locator("#routineSaveSplit").click();
    await page.locator("#routineDaySelect").selectOption("Monday");
    await page.locator("#routineCatalogExercise").selectOption("Bench Press");
    assert.equal(await page.locator("#routineExerciseSets").inputValue(), "3");
    assert.match(await page.locator("#routineExerciseDescription").inputValue(), /retract shoulder blades/);
    assert.equal(await page.locator("#routineExercisePrimary").inputValue(), "Chest");
    await page.locator("#routineSettingsForm button[type=submit]").click();
    const routine = await page.evaluate(() => JSON.parse(localStorage.getItem("fitness-tracker-v1")).routine);
    assert.deepEqual(routine.map((day) => day.day), ["Monday", "Tuesday", "Thursday", "Friday"]);
    assert.equal(routine[0].title, "Upper A");
    assert.equal(routine[1].title, "Lower A");
    assert.equal(routine[2].part, "Upper B");
    assert.equal(routine[3].part, "Lower B");
    assert.equal(routine[0].exercises[0].name, "Bench Press");
    assert.equal(routine[0].exercises[0].sets, 3);
    await page.locator("#closeRoutineEditor").click();
    await page.frameLocator("#routinePage").getByRole("heading", { name: "Bench Press" }).waitFor();
  } finally {
    await context.close();
  }
});

test("the empty workout logger opens the creator and split schedules require explicit weekday assignments", async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  try {
    await page.goto(origin);
    await page.locator('[data-mobile-page="routine"]').click();
    const frame = page.frameLocator("#routinePage");
    await frame.locator("#routine-empty").waitFor({ state: "visible" });
    assert.equal(await frame.locator("#routine-empty").isVisible(), true);
    assert.equal(await frame.locator("#routineHeader").isVisible(), false);
    assert.equal(await frame.locator("#routineTitle").isVisible(), false);
    assert.equal(await frame.locator("#routineWeekLabel").isVisible(), false);
    assert.equal(await frame.locator("#routineFooter").isVisible(), false);
    assert.equal(await frame.getByRole("button", { name: "Create Routine" }).isVisible(), true);
    assert.equal(await frame.locator("#tab-volume").isVisible(), false);
    assert.equal(await frame.locator("#weekly-volume").isVisible(), false);
    await page.locator('[data-mobile-page="home"]').click();
    await page.locator('[data-jump-tab="strength"]').evaluate((button) => button.click());
    assert.equal(await page.locator("#day").isVisible(), false);
    assert.equal(await page.getByRole("button", { name: "Create Routine" }).evaluate((button) => getComputedStyle(button).backgroundColor), "rgb(36, 36, 36)");
    await page.getByRole("button", { name: "Create Routine" }).click();
    assert.equal(await page.locator("#routineEditor").isVisible(), true);
    assert.equal(await page.locator("#routineDayName").count(), 0);
    await page.locator("#routineSplit").selectOption("full-body");
    await page.locator('[data-routine-day="Monday"]').selectOption("Full Body A");
    await page.locator('[data-routine-day="Wednesday"]').selectOption("Full Body B");
    await page.locator("#routineSaveSplit").click();
    assert.match(await page.locator("#routineSplitStatus").textContent(), /Assign every workout/);
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem("fitness-tracker-v1") || "{}").routine || []), []);
    await page.locator('[data-routine-day="Friday"]').selectOption("Full Body C");
    await page.locator("#routineSaveSplit").click();
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem("fitness-tracker-v1")).routine.map((day) => [day.day, day.part])),
      [["Monday", "Full Body A"], ["Wednesday", "Full Body B"], ["Friday", "Full Body C"]]);
    await page.locator("#routineSplit").selectOption("full-body-5");
    assert.equal(await page.locator('[data-routine-day="Monday"]').inputValue(), "Full Body A");
    await page.locator('[data-routine-day="Tuesday"]').selectOption("Full Body D");
    await page.locator('[data-routine-day="Thursday"]').selectOption("Full Body E");
    await page.locator("#routineSaveSplit").click();
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("fitness-tracker-v1")).routine.length), 5);
    await page.locator("#routineSplit").selectOption("push-pull-legs");
    for (const [day, part] of [["Monday", "Push A"], ["Tuesday", "Pull A"], ["Wednesday", "Legs A"], ["Thursday", "Push B"], ["Friday", "Pull B"], ["Saturday", "Legs B"]])
      await page.locator(`[data-routine-day="${day}"]`).selectOption(part);
    await page.locator("#routineSaveSplit").click();
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem("fitness-tracker-v1")).routine.map((day) => day.part)),
      ["Push A", "Pull A", "Legs A", "Push B", "Pull B", "Legs B"]);
    await page.locator("#showTracker").evaluate((button) => button.click());
    await page.locator('[data-jump-tab="strength"]').evaluate((button) => button.click());
    assert.equal(await page.locator("#day").isVisible(), true);
    assert.equal(await page.getByRole("button", { name: "Create Routine" }).isVisible(), false);
  } finally {
    await context.close();
  }
});

test("a temporary week can move or combine workouts without changing the usual routine or saved logs", async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  page.on("dialog", (dialog) => dialog.accept());
  try {
    await seedRoutine(page);
    await page.goto(origin);
    await page.locator('[data-jump-tab="strength"]').evaluate((button) => button.click());
    await page.locator("#day").selectOption("Monday");
    await page.locator("#sessionDate").fill("2026-12-07");
    await page.locator("#workoutRows tr").first().locator("input").first().fill("55");
    await page.locator("#workoutRows tr").first().locator("input").nth(1).fill("10");
    await page.locator("#saveWorkout").click();
    await page.getByRole("button", { name: "Restructure Week" }).click();
    assert.equal(await page.locator("#routineDaySelect").inputValue(), "Monday");
    await page.locator("#routineWeekDate").fill("2026-12-08");
    await page.locator('#routineWeekDays input[data-weekday="Tuesday"][value="upper-a"]').check();
    await page.locator("#routineWeekSave").click();
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem("fitness-tracker-v1")).routine.map((day) => [day.day, day.exercises[0].name])),
      [["Monday", "Bench Press"], ["Tuesday", "Leg Press (Standard Foot Placement)"], ["Thursday", "Incline Bench Press"], ["Friday", "Romanian Deadlifts (RDLs)"]]);
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem("fitness-tracker-v1")).routineWeeks["2026-12-07"].Tuesday), ["upper-a", "lower-a"]);
    const log = await page.evaluate(() => JSON.parse(localStorage.getItem("fitness-tracker-v1")).sessions.find((session) => session.exercise === "Bench Press"));
    assert.equal(log.day, "Monday");
    assert.equal(log.date, "2026-12-07");
    await page.locator("#showTracker").evaluate((button) => button.click());
    await page.locator('[data-jump-tab="strength"]').evaluate((button) => button.click());
    await page.locator("#sessionDate").fill("2026-12-08");
    await page.locator("#day").selectOption("Tuesday::upper-a");
    assert.equal(await page.locator("#workoutRows tr").first().locator("input").first().inputValue(), "");
    await page.locator("#sessionDate").fill("2026-12-07");
    assert.equal(await page.locator("#day option").count(), 4);
    await page.locator("#day").selectOption("Tuesday::upper-a");
    assert.equal(await page.locator("#workoutRows tr").first().locator("input").first().inputValue(), "55");
    await page.reload();
    await page.locator('[data-jump-tab="strength"]').evaluate((button) => button.click());
    await page.locator("#sessionDate").fill("2026-12-08");
    assert.deepEqual(await page.locator("#day option").allTextContents(), [
      "Tuesday · Upper A", "Tuesday · Lower A", "Thursday · Upper B", "Friday · Lower B",
    ]);
  } finally {
    await context.close();
  }
});

test("the meal editor lives in Meal Plans and step stats use logged days and goals", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  page.on("dialog", (dialog) => dialog.accept());
  try {
    await page.goto(origin);
    await page.locator("#showMealPlans").click();
    const frame = page.frameLocator("#mealPlansPage");
    await frame.locator("#meal-empty").waitFor({ state: "visible" });
    assert.equal(await frame.locator("#edit-meal-plans").isVisible(), false);
    assert.equal(await frame.locator("#meal-plan-days").isVisible(), false);
    assert.equal(await frame.locator("#meal-page-title").isVisible(), false);
    assert.equal(await frame.locator("#meal-page-intro").isVisible(), false);
    await frame.locator("#create-diet-phase").click();
    assert.equal(await page.locator("#mealEditor").isVisible(), true);
    assert.equal(await page.locator("#nutritionPlanForm").isVisible(), false);
    assert.match(await page.locator("#nutritionPhaseRequired").textContent(), /Create a diet phase/);
    const actionBounds = await page.locator("#closeMealEditor").boundingBox();
    const editorPhaseBounds = await page.locator(".nutrition-phase-controls").boundingBox();
    assert.ok(editorPhaseBounds.y - (actionBounds.y + actionBounds.height) >= 16);
    await page.locator("#createDietPhase").click();
    await page.locator("#dietPhaseName").fill("Steps Phase");
    await page.locator("#dietPhaseAddForm button").click();
    assert.equal(await page.locator("#nutritionPlanForm").isVisible(), true);
    const savedActionBounds = await page.locator("#closeMealEditor").boundingBox();
    const savedPhaseBounds = await page.locator(".nutrition-phase-controls").boundingBox();
    assert.ok(savedPhaseBounds.y - (savedActionBounds.y + savedActionBounds.height) >= 16);
    assert.equal(await page.locator("#overviewStepsPanel").isVisible(), false);
    await page.locator("#closeMealEditor").click();
    assert.equal(await frame.getByRole("button", { name: "Edit Plans & Diets" }).isVisible(), true);
    assert.equal(await frame.locator("#meal-plan-days").isVisible(), false);
    await frame.locator("#edit-meal-plans").click();
    const phase = page.locator("#dietPhaseList .milestone").first();
    await phase.locator(".milestone-summary").click();
    await phase.locator('input[type="date"]').first().fill(await page.locator("#nutritionDayDate").inputValue());
    await phase.locator('button[type="submit"]').click();
    await page.locator("#nutritionPlanName").fill("Steps Plan");
    await page.locator('[data-meal-name]').fill("Breakfast");
    await page.locator("#nutritionPlanSteps").fill("7000");
    await page.locator("#nutritionCopyDay").click();
    await page.locator("#nutritionPlanSave").click();
    await page.locator("#closeMealEditor").click();
    await frame.locator("#meal-plan-days").waitFor({ state: "visible" });
    assert.equal(await frame.getByRole("button", { name: "Monday" }).isVisible(), true);
    const editBounds = await frame.locator("#edit-meal-plans").boundingBox();
    const phaseBounds = await frame.locator("#phase-buttons").boundingBox();
    const dayBounds = await frame.locator("#meal-plan-days").boundingBox();
    assert.ok(phaseBounds.y - (editBounds.y + editBounds.height) >= 12);
    assert.ok(phaseBounds.x - (dayBounds.x + dayBounds.width) >= 12);
    await page.locator("#showTracker").click();
    await page.locator('[data-tab="nutrition"]').click();
    assert.equal(await page.locator('[data-workspace="nutrition"][data-view="plans"]').count(), 0);
    await page.locator("#nutritionDayMode").selectOption("manual");
    await page.locator("#nutritionDaySteps").fill("8000");
    await page.locator("#nutritionDayForm button[type=submit]").click();
    await page.locator("#showTracker").click();
    await page.locator('[data-tab="overview"]').click();
    assert.equal(await page.locator("#overviewStepsPanel").isVisible(), true);
    assert.equal(await page.locator("#overviewStepsTotal").textContent(), "8,000");
    await page.locator('[data-tab="nutrition"]').click();
    await page.locator('[data-workspace="nutrition"][data-view="insights"]').click();
    assert.equal(await page.locator("#stepsTotal").textContent(), "8,000");
    assert.equal(await page.locator("#stepsAverage").textContent(), "8,000");
    assert.equal(await page.locator("#stepsHighest").textContent(), "8,000");
    assert.equal(await page.locator("#stepsLogged").textContent(), "1 / 7");
    assert.equal(await page.locator("#stepsGoals").textContent(), "1 / 1");
    await page.locator("#stepsChart").waitFor({ state: "visible" });
    assert.equal(await page.locator("#stepsChart").isVisible(), true);
    await page.locator("#stepsWindow").selectOption("phase");
    assert.equal(await page.locator("#stepsTotal").textContent(), "8,000");
    await page.locator("#stepsWindow").selectOption("all");
    assert.equal(await page.locator("#stepsTotal").textContent(), "8,000");
  } finally {
    await context.close();
  }
});

test("overview shortcuts open progressive overload and personal records", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  try {
    await page.goto(origin);
    await page.getByRole("button", { name: "View Progressive Overload" }).click();
    assert.equal(await page.locator("#progressiveOverloadPanel").isVisible(), true);
    assert.equal(await page.locator('[data-workspace="strength"][data-view="insights"]').getAttribute("aria-pressed"), "true");
    await page.locator("#showTracker").click();
    await page.locator('[data-tab="overview"]').click();
    await page.getByRole("button", { name: "View Personal Records" }).click();
    assert.equal(await page.locator("#personalRecordsPanel").isVisible(), true);
  } finally {
    await context.close();
  }
});

test("diet phase weight goals are editable and shown in measurements and overview", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  page.on("dialog", (dialog) => dialog.accept());
  try {
    await page.goto(origin);
    await page.locator("#showMealPlans").click();
    await page.frameLocator("#mealPlansPage").locator("#create-diet-phase").click();
    await page.locator("#dietPhaseName").fill("Cut Goal");
    await page.locator("#dietPhaseKind").selectOption("cut");
    await page.locator("#dietPhaseGoalWeight").fill("175");
    await page.locator("#dietPhaseWeeklyChange").fill("-1");
    await page.locator("#dietPhaseAddForm button").click();
    const phase = page.locator("#dietPhaseList .milestone").first();
    await phase.locator(".milestone-summary").click();
    await phase.locator('input[type="date"]').first().fill("2026-12-01");
    await phase.locator('button[type="submit"]').click();
    await page.locator("#showTracker").click();
    await page.locator('[data-tab="body"]').click();
    await page.locator("#bodyDate").fill("2026-12-01");
    await page.locator("#bodyWeight").fill("180");
    await page.locator("#saveBody").click();
    await page.locator("#bodyDate").fill("2026-12-08");
    await page.locator("#bodyWeight").fill("179");
    await page.locator("#saveBody").click();
    assert.equal(await page.locator("#weightGoals").count(), 0);
    assert.equal(await page.locator("#editWeightGoals").count(), 0);
    await page.locator('[data-tab="overview"]').click();
    assert.match(await page.locator("#overviewWeightGoals").textContent(), /4\.0 lb to lose/);
    assert.match(await page.locator("#weeklyInsights").textContent(), /Weight Goals — On track/);
  } finally {
    await context.close();
  }
});

test("meal plans can stay scheduled or let the user choose a saved plan on the day", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  page.on("dialog", (dialog) => dialog.accept());
  try {
    await page.goto(origin);
    await page.locator("#showMealPlans").click();
    await page.frameLocator("#mealPlansPage").locator("#create-diet-phase").click();
    await page.locator("#dietPhaseName").fill("Flexible Phase");
    await page.locator("#dietPhaseAddForm button").click();
    const phase = page.locator("#dietPhaseList .milestone").first();
    await phase.locator(".milestone-summary").click();
    await phase.locator('input[type="date"]').first().fill(await page.locator("#nutritionDayDate").inputValue());
    await phase.locator('button[type="submit"]').click();
    await page.locator("#nutritionPlanName").fill("Flexible Plan");
    await page.locator("#nutritionPlanSchedule").selectOption("choose");
    await page.locator('[data-meal-name]').fill("Breakfast");
    await page.locator('[data-meal-ingredient-name]').fill("Oats");
    await page.locator('[data-meal-ingredient-amount]').fill("60");
    await page.getByRole("button", { name: "Add Ingredient" }).click();
    await page.locator('[data-meal-ingredient-name]').nth(1).fill("Milk");
    await page.locator('[data-meal-ingredient-amount]').nth(1).fill("200");
    await page.locator('[data-meal-ingredient-unit]').nth(1).selectOption("ml");
    await page.locator('[data-meal-metric="calories"]').fill("400");
    await page.locator("#nutritionPlanSave").click();
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("fitness-tracker-v1")).nutrition.plans[0].scheduleMode), "choose");
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem("fitness-tracker-v1")).nutrition.plans[0].days.Monday.items[0].ingredientRows.map((row) => [row.name, row.amount, row.unit])),
      [["Oats", 60, "g"], ["Milk", 200, "ml"]]);
    await page.locator("#closeMealEditor").click();
    const frame = page.frameLocator("#mealPlansPage");
    assert.equal(await frame.locator("#flexible-plan").isVisible(), true);
    await frame.locator("#choose-daily-plan").click();
    assert.match(await page.locator("#nutritionDayPlanStatus").textContent(), /Choose a saved meal plan/);
    await page.locator("#nutritionDayPlan").selectOption({ label: "Flexible Plan" });
    await page.locator("#nutritionDayPlanDay").selectOption("Monday");
    assert.equal(await page.locator('[data-nutrition-day="calories"]').inputValue(), "400");
  } finally {
    await context.close();
  }
});

test("future diet and training milestones show a countdown until they start", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  page.on("dialog", (dialog) => dialog.accept());
  try {
    await page.goto(origin);
    const tomorrow = await page.evaluate(() => {
      const date = new Date(); date.setDate(date.getDate() + 1); return date.toLocaleDateString("en-CA");
    });
    await page.locator("#showMealPlans").click();
    await page.frameLocator("#mealPlansPage").locator("#create-diet-phase").click();
    await page.locator("#dietPhaseName").fill("Future Diet");
    await page.locator("#dietPhaseAddForm button").click();
    const diet = page.locator("#dietPhaseList .milestone").first();
    await diet.locator(".milestone-summary").click();
    await diet.locator('input[type="date"]').first().fill(tomorrow);
    await diet.locator('button[type="submit"]').click();
    assert.equal(await diet.locator(".milestone-since").textContent(), "Starts in 1 day.");
    assert.equal(await diet.locator(".milestone-status").textContent(), "Planned");
    await page.locator("#showTracker").click();
    await page.locator('[data-tab="milestones"]').click();
    await page.locator("#milestoneAddName").fill("Future Training");
    await page.locator("#milestoneAddForm button").click();
    const training = page.locator("#milestoneList .milestone").first();
    await training.locator(".milestone-summary").click();
    await training.locator('input[type="date"]').first().fill(tomorrow);
    await training.locator('button[type="submit"]').click();
    assert.equal(await training.locator(".milestone-since").textContent(), "Starts in 1 day.");
    assert.equal(await training.locator(".milestone-status").textContent(), "Planned");
  } finally {
    await context.close();
  }
});

test("mobile workout cards add sets and preserve done state without horizontal scrolling", async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  try {
    await seedRoutine(page);
    await page.goto(origin);
    await page.locator('[data-mobile-page="tracking"]').click();
    const row = page.locator("#workoutRows tr").first();
    await row.locator('input[type="number"]').first().fill("55");
    await row.locator('input[type="number"]').nth(1).fill("10");
    assert.equal(await row.locator('[data-workout-done]').first().isChecked(), true);
    await row.getByRole("button", { name: "Add set for Bench Press" }).click();
    assert.equal(await row.locator('[data-workout-done]').count(), 4);
    await row.locator('[data-set-index="3"] input[type="number"]').first().fill("60");
    await row.locator('[data-set-index="3"] input[type="number"]').nth(1).fill("8");
    await page.locator("#saveWorkout").click();
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("fitness-tracker-v1")).sessions.find((session) => session.exercise === "Bench Press"));
    assert.equal(saved.sets.length, 4);
    assert.deepEqual(saved.sets[3], [60, 8]);
    assert.equal(saved.done[3], true);
    assert.equal(await page.locator(".workout-scroll").evaluate((element) => element.scrollWidth <= element.clientWidth), true);
    await page.locator('[data-workspace="strength"][data-view="history"]').click();
    assert.equal(await page.locator("#history").evaluate((element) => element.closest(".scroll").scrollWidth <= element.closest(".scroll").clientWidth), true);
    assert.equal(await page.locator("#history tr").first().locator("td").first().getAttribute("data-label"), "Date");
    const sets = page.locator("#history tr").first().locator(".history-sets");
    assert.equal(await sets.evaluate((element) => getComputedStyle(element).gridColumnStart), "2");
    const setBounds = await sets.locator(".history-set").evaluateAll((items) => items.map((item) => item.getBoundingClientRect().x));
    assert.ok(setBounds.length > 1 && setBounds.every((x) => Math.abs(x - setBounds[0]) <= 1));
  } finally {
    await context.close();
  }
});

test("empty milestone categories explain how to create entries", async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  try {
    await page.goto(origin);
    await page.locator('[data-mobile-page="milestones"]').click();
    assert.match(await page.locator('#milestoneList [data-group="training"] .milestone-empty').textContent(), /No training phases yet/);
    await page.locator('[data-workspace="milestones"][data-view="achievement"]').click();
    assert.match(await page.locator('#milestoneList [data-group="achievement"] .milestone-empty').textContent(), /No personal achievements yet/);
  } finally {
    await context.close();
  }
});

test("overview counters use neutral for zero and their configured status colors otherwise", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  try {
    await page.goto(origin);
    for (const id of ["overviewReadyCount", "overviewRecordCount", "overviewPlateauCount"]) {
      assert.equal(await page.locator(`#${id}`).getAttribute("data-empty"), "true");
      assert.equal(await page.locator(`#${id}`).evaluate((element) => getComputedStyle(element).color), "rgb(212, 212, 212)");
    }
    assert.equal(await page.locator("#overviewPhaseFill").evaluate((element) => getComputedStyle(element).backgroundColor), "rgb(96, 165, 250)");
    await page.locator("#overviewReadyCount").evaluate((element) => element.dataset.empty = "false");
    await page.locator("#overviewRecordCount").evaluate((element) => element.dataset.empty = "false");
    await page.locator("#overviewPlateauCount").evaluate((element) => element.dataset.empty = "false");
    assert.equal(await page.locator("#overviewReadyCount").evaluate((element) => getComputedStyle(element).color), "rgb(74, 222, 128)");
    assert.equal(await page.locator("#overviewRecordCount").evaluate((element) => getComputedStyle(element).color), "rgb(234, 183, 73)");
    assert.equal(await page.locator("#overviewPlateauCount").evaluate((element) => getComputedStyle(element).color), "rgb(248, 113, 113)");
    await page.locator("#showSettings").click();
    assert.equal(await page.locator("#settings").isVisible(), true);
    assert.equal(await page.locator(".tracker-tabs").isVisible(), false);
  } finally {
    await context.close();
  }
});

for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
  test(`tracker, routine, meals, backups and offline work at ${viewport.width}px`, async () => {
    const context = await browser.newContext({ viewport, acceptDownloads: true });
    const page = await context.newPage();
    await seedRoutine(page);
    const errors = [];
    const external = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("request", (request) => {
      if (request.url().startsWith("http") && !request.url().startsWith(origin)) external.push(request.url());
    });
    try {
      await page.goto(origin);
      await page.locator("#overviewWeight").waitFor();
      await page.evaluate(() => navigator.serviceWorker.ready);
      assert.equal(await page.title(), "Vantage");
      assert.equal(await page.locator("h1").textContent(), "Vantage");
      assert.equal(await page.locator("#showTracker").textContent(), "Vantage");
      assert.equal(await page.evaluate(() => typeof Chart), "function");
      assert.equal(await page.locator("#trackerPage").isVisible(), true);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);

      await page.locator('[data-jump-tab="body"]').evaluate((button) => button.click());
      await page.locator("#bodyWeight").fill("150.5");
      await page.locator("#navel").fill("81");
      await page.locator("#saveBody").click();
      assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("fitness-tracker-v1")).body[0].weight), 150.5);
      await page.locator('[data-jump-tab="strength"]').evaluate((button) => button.click());
      await page.locator("#workoutRows tr").first().locator("input").first().fill("55");
      await page.locator("#workoutRows tr").first().locator("input").nth(1).fill("10");
      await page.locator("#saveWorkout").click();
      assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("fitness-tracker-v1")).sessions[0].sets[0][0]), 55);

      await page.locator("#showRoutine").evaluate((button) => button.click());
      const routine = page.frameLocator("#routinePage");
      await routine.locator("h1").waitFor();
      assert.match(await routine.locator("h1").textContent(), /^(Monday|Tuesday|Thursday|Friday) · /);
      await routine.getByRole("heading", { name: "Bench Press" }).click();
      assert.equal(await routine.locator("#editDialog").isVisible(), true);
      await routine.locator("#cancelEdit").click();
      await page.locator("#showMealPlans").evaluate((button) => button.click());
      const meals = page.frameLocator("#mealPlansPage");
      await meals.locator("#meal-empty").waitFor();
      assert.equal(await meals.locator("#meal-empty").isVisible(), true);
      await page.locator("#showSettings").evaluate((button) => button.click());
      const download = page.waitForEvent("download");
      await page.locator("#export").evaluate((button) => button.click());
      assert.equal((await download).suggestedFilename(), "vantage-backup.json");

      await context.setOffline(true);
      await page.reload();
      await page.locator("#overviewWeight").waitFor();
      assert.equal(await page.evaluate(() => typeof Chart), "function");
      assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("fitness-tracker-v1")).body[0].weight), 150.5);
      await page.locator("#showRoutine").evaluate((button) => button.click());
      await routine.locator("h1").waitFor();
      assert.match(await routine.locator("h1").textContent(), /^(Monday|Tuesday|Thursday|Friday) · /);
      assert.deepEqual(errors, []);
      assert.deepEqual(external, []);
    } finally {
      await context.close();
    }
  });
}
