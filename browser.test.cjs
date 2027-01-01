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

async function createDietPhaseForIngredients(page) {
  await page.frameLocator("#mealPlansPage").locator("#create-diet-phase").click();
  await page.locator("#dietPhaseName").fill("Cut");
  await page.locator("#dietPhaseKind").selectOption("cut");
  await page.locator("#dietPhaseAddForm button[type=submit]").click();
  await page.locator("#closeMealEditor").click();
}

async function openDietsManage(page, action) {
  await page.frameLocator("#mealPlansPage").locator("#edit-diets").click();
  const tabs = { "manage-diet-phases": "manageDietPhases", "manage-ingredients": "showNutritionIngredients", "edit-meal-plans": "showMealPlansEditor", "maintenance-history": "showMaintenanceHistory" };
  await page.locator(`#${tabs[action]}`).click();
}

async function openTrackerTab(page, tab) {
  if (await page.locator("#showTracking").isVisible()) {
    if (tab === "overview") await page.locator("#showTracker").click();
    else if (tab === "milestones") await page.locator("#showJourney").click();
    else {
      if (await page.locator(".tracker-tabs").isHidden()) await page.locator("#showTracking").click();
      await page.locator(`[data-tab="${tab}"]`).click();
    }
  } else await page.locator(`[data-tab="${tab}"]`).evaluate((button) => button.click());
}

test("fitness calendar, journal, notifications, coverage and water work across viewports", async () => {
      for (const width of [390, 1280]) {
        const context = await browser.newContext({ viewport: { width, height: 900 } });
        const page = await context.newPage();
        try {
          await page.clock.setFixedTime(new Date("2026-12-25T12:00:00Z"));
          await page.goto(origin);
          await openTrackerTab(page, "overview");
          assert.equal(await page.locator("#fitnessCalendarGrid button").count(), 31);
          assert.match(await page.locator("#notificationList").textContent(), /Nutrition not logged/);
          assert.match(await page.locator("#notificationList").textContent(), /Steps not logged/);
          await page.locator("#fitnessJournalText").fill("Improved technique today.");
          await page.locator("#fitnessJournalSave").click();
          assert.match(await page.locator("#fitnessJournalEntries").textContent(), /Improved technique today/);
          assert.match(await page.locator("#fitnessCalendarEvents").textContent(), /Improved technique today/);
          await page.locator("#fitnessCalendarNext").click();
          assert.match(await page.locator("#fitnessCalendarMonth").textContent(), /January 2027/);
          await page.locator("#fitnessCalendarToday").click();
          assert.match(await page.locator("#fitnessJournalEntries").textContent(), /Improved technique today/);
          await openTrackerTab(page, "nutrition");
          await page.locator("#nutritionDayWater").fill("2.5");
          await page.locator("#nutritionDayForm button[type=submit]").click();
          assert.match(await page.locator("#nutritionDayStatus").textContent(), /saved/);
          await page.locator('[data-workspace="nutrition"][data-view="insights"]').click();
          assert.equal(await page.getByRole("heading", { name: "Nutrient Coverage" }).count(), 0);
          assert.equal(await page.locator("#nutrition").getByRole("heading", { name: "Data Quality" }).count(), 0);
          assert.equal(await page.getByRole("heading", { name: "Estimated Daily Energy Expenditure" }).count(), 0);
          await openTrackerTab(page, "overview");
          assert.match(await page.locator("#notificationList").textContent(), /Nutrition not logged/);
          await page.reload();
          await openTrackerTab(page, "overview");
          assert.match(await page.locator("#fitnessJournalEntries").textContent(), /Improved technique today/);
          await openTrackerTab(page, "nutrition");
          assert.equal(await page.locator("#nutritionDayWater").inputValue(), "2.5");
        } finally { await context.close(); }
      }
});

test("routine rest preview, editable settings, sharing and water comparisons work", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  page.on("dialog", (dialog) => dialog.accept());
  try {
    await page.clock.setFixedTime(new Date("2026-12-27T12:00:00Z"));
    await page.addInitScript((routine) => localStorage.setItem("fitness-tracker-v1", JSON.stringify({
      exercises: [], sessions: [], bodyWeightUnit: "lb", body: [{ date: "2026-12-27", weight: 170 }, { date: "2026-12-28", weight: 171 }],
      nutrition: { plans: [], phasePlans: {}, daily: [{ date: "2026-12-27", water: 2, steps: 1000, mode: "manual", totals: { calories: 2000 } }] },
      routine, routineSplit: "upper-lower",
    })), routineFixture);
    await page.goto(origin);
    assert.equal(await page.locator('#notificationList [data-logged="true"]').count(), 4);
    assert.equal(await page.locator('#notificationList [data-logged="true"] i').first().textContent(), "✓");
    await page.locator("#showRoutine").click();
    const frame = page.frameLocator("#routinePage");
    await frame.locator("#routine-rest-message").waitFor();
    assert.match(await frame.locator("#routine-rest-message").textContent(), /Today is a rest day.*next workout.*28 Dec/);
    assert.deepEqual(await frame.locator("#routine-rest").evaluate((element) => {
      const style = getComputedStyle(element); return [style.paddingTop, style.paddingLeft, style.marginTop];
    }), ["16px", "18px", "16px"]);
    assert.equal(await frame.locator('section[id^="day-"]:visible').count(), 1);
    const article = frame.locator('section[id^="day-"]:visible article').first();
    await article.locator(".routine-edit-settings").click();
    await frame.locator("#editCustomName").fill("Handle position");
    await frame.locator("#editCustomAdd").click();
    await frame.getByText("Handle position", { exact: true }).locator("input").fill("Level 4");
    await frame.getByRole("button", { name: "Remove Current Weight" }).click();
    await frame.getByRole("button", { name: "Save Changes" }).click();
    assert.match(await article.locator(".routine-equipment").textContent(), /Handle position: Level 4/);
    assert.doesNotMatch(await article.locator(".routine-equipment").textContent(), /Current Weight/);
    await frame.locator("#editRoutine").click();
    const downloadPromise = page.waitForEvent("download");
    await page.locator("#routineExport").click();
    const download = await downloadPromise;
    const shared = JSON.parse(fs.readFileSync(await download.path(), "utf8"));
    assert.equal(shared.type, "vantage-routine");
    assert.equal(shared.routine.length, 4);
    assert.equal(Object.keys(shared).includes("sessions"), false);
    assert.equal(Object.values(shared.settings).some((fields) => fields["Handle position"] === "Level 4"), true);
    await page.locator("#routineImportFile").setInputFiles({ name: "shared.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ ...shared, name: "Imported Routine" })) });
    await page.waitForFunction(() => data.routines.some((entry) => entry.name === "Imported Routine"));
    assert.equal(await page.locator("#routineLibrary").inputValue(), await page.evaluate(() => data.routines.find((entry) => entry.name === "Imported Routine").id));
    await page.locator("#showSettings").click();
    assert.deepEqual(await page.locator("#settingsWaterUnit option").allTextContents(), ["Litres (L)", "US fluid ounces (oz)"]);
    await page.locator("#settingsWaterUnit").selectOption("oz");
    await page.locator("#settingsForm button[type=submit]").click();
    await openTrackerTab(page, "nutrition");
    assert.equal(await page.locator("#nutritionDayWater").inputValue(), "67.63");
    await openTrackerTab(page, "body");
    await page.locator('[data-workspace="body"][data-view="insights"]').click();
    assert.match(await page.locator("#waterWeightRows").textContent(), /67\.63 oz/);
    assert.match(await page.locator("#waterWeightRows").textContent(), /170/);
    assert.equal(await page.locator("#waterWeightChartContainer").isVisible(), true);
  } finally { await context.close(); }
});

test("routine variations preserve history and default settings can be restored", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  page.on("dialog", (dialog) => dialog.accept());
  try {
    await page.clock.setFixedTime(new Date("2026-12-28T12:00:00Z"));
    await seedRoutine(page);
    await page.goto(origin);
    await page.locator("#showRoutine").click();
    const frame = page.frameLocator("#routinePage");
    const bench = frame.locator("article").filter({ hasText: "Bench Press" }).first();
    await bench.locator(".routine-edit-settings").click();
    await frame.getByRole("button", { name: "Remove Start Height" }).click();
    await frame.getByRole("button", { name: "Restore default settings" }).click();
    assert.equal(await frame.getByText("Start Height", { exact: true }).count(), 1);
    await frame.getByRole("button", { name: "Save Changes" }).click();
    await frame.locator("#editRoutine").click();
    await page.locator("#routineDaySelect").selectOption("Thursday");
    await page.locator("#routineExerciseSelect").selectOption("Pull-ups (Neutral Grip)");
    assert.equal(await page.locator("#routineExerciseVariation").inputValue(), "Pull-ups (Neutral Grip)");
    await page.locator("#routineExerciseVariation").selectOption("Pull-ups (Overhand Grip)");
    await page.locator("#routineSettingsForm button[type=submit]").click();
    assert.equal(await page.evaluate(() => data.routine.find((day) => day.day === "Thursday").exercises[1].name), "Pull-ups (Overhand Grip)");
    await page.locator("#routineDaySelect").selectOption("Tuesday");
    await page.locator("#routineExerciseSelect").selectOption("Hanging Leg Raises (Knees to Chest)");
    assert.equal(await page.locator("#routineExerciseVariation").inputValue(), "Hanging Leg Raises (Knees to Chest)");
    await page.locator("#routineExerciseVariation").selectOption("Hanging Leg Raises (Straight Legs)");
    await page.locator("#routineSettingsForm button[type=submit]").click();
    assert.equal(await page.evaluate(() => data.routine.find((day) => day.day === "Tuesday").exercises.at(-1).name), "Hanging Leg Raises (Straight Legs)");
  } finally { await context.close(); }
});

test("diet phase planner estimates maintenance from profile and previews before creating", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  page.on("dialog", (dialog) => dialog.accept());
  try {
    await page.clock.setFixedTime(new Date("2026-12-28T12:00:00Z"));
    await page.goto(origin);
    await page.locator("#showMealPlans").click();
    await openDietsManage(page, "manage-diet-phases");
    assert.equal(await page.locator("#dietPhasePlannerPanel").isVisible(), false);
    assert.equal(await page.locator("#dietPhaseAddForm button[type=submit] + #dietPlannerOpen").count(), 1);
    await page.locator("#dietPlannerOpen").click();
    assert.equal(await page.locator("#dietPhasesPanel").isVisible(), false);
    assert.equal(await page.locator("#dietPhasePlannerPanel").isVisible(), true);
    assert.equal(await page.locator("#manageDietPhases").getAttribute("aria-selected"), "true");
    assert.deepEqual(await page.locator("#dietPlannerActivity option").allTextContents(), ["Sedentary", "Lightly Active", "Moderately Active", "Very Active"]);
    assert.match(await page.locator("#dietPlannerActivityHelp").textContent(), /Not enough recent step data/);
    assert.ok(await page.locator("#dietPlannerMaintenance").evaluate((input) => input.getBoundingClientRect().width >= 280));
    assert.ok(await page.locator("#dietPhasePlannerTitle").evaluate((heading) => heading.getBoundingClientRect().top -
      document.getElementById("dietPlannerBack").getBoundingClientRect().bottom >= 16));
    assert.match(await page.locator("#dietPlannerMaintenanceHelp").textContent(), /If you do not know your maintenance calories, enter your measurements.*estimated maintenance/);
    assert.equal(await page.locator("#dietPlannerMaintenance").getAttribute("aria-describedby"), "dietPlannerMaintenanceHelp");
    assert.ok(await page.locator("#dietPlannerMaintenanceHelp").evaluate((help) => help.getBoundingClientRect().top >=
      document.getElementById("dietPlannerMaintenance").getBoundingClientRect().bottom));
    assert.equal(await page.locator("#dietPlannerMaintenanceHelp + #dietPlannerMeasurements").count(), 1);
    assert.equal(await page.locator("#dietPlannerProfile").count(), 0);
    assert.equal(await page.locator("#dietPlannerCalories").count(), 0);
    assert.equal(await page.locator("#dietPlannerCreate").isEnabled(), true);
    await page.locator("#dietPlannerCreate").click();
    assert.match(await page.locator("#dietPlannerStatus").textContent(), /Enter maintenance calories or log today's measurements/);
    await page.locator("#dietPlannerGuide").click();
    assert.equal(await page.locator("#dietPlannerGuidePanel").isVisible(), true);
    assert.match(await page.locator("#dietPlannerGuideContent").textContent(), /Muscle-to-Fat Breakdown by Surplus Size[\s\S]*Fat Loss vs\. Muscle Loss by Deficit Size/);
    assert.match(await page.locator("#dietPlannerGuideContent").textContent(), /Log your weight in Measurements to tailor weekly amounts and daily calories/);
    assert.match(await page.locator("#dietPlannerGuideContent [data-guide-bulk]").textContent(), /Lean Bulk.*Surplus varies with weight.*0\.18% BW.*60–100% of weekly gain.*0–40% of weekly gain/);
    assert.match(await page.locator("#dietPlannerGuideContent [data-guide-cut]").textContent(), /Gentle Cut.*Deficit varies with weight.*0\.18% BW.*80–100% of weekly loss/);
    await page.locator("#dietPlannerGuide").click();
    await page.locator("#dietPlannerBack").click();
    assert.equal(await page.locator("#dietPhasesPanel").isVisible(), true);
    assert.equal(await page.locator("#dietPhasePlannerPanel").isVisible(), false);
    await page.locator("#dietPlannerOpen").click();
    await page.locator("#dietPlannerGoal").fill("170");
    await page.locator("#dietPhasePlannerForm button[type=submit]").click();
    assert.match(await page.locator("#dietPlannerStatus").textContent(), /Enter maintenance calories or log today's measurements/);
    assert.equal(await page.locator("#dietPlannerMeasurementsPanel").isVisible(), true);
    await page.locator("#dietPlannerHeight").fill("180");
    await page.locator("#dietPlannerBirthDate").fill("1990-01-01");
    await page.locator("#dietPlannerGender").selectOption("male");
    await page.locator("#dietPlannerWeight").fill("180");
    await page.locator("#dietPlannerNavel").fill("80");
    await page.locator("#dietPlannerMeasurementsForm button[type=submit]").click();
    assert.match(await page.locator("#dietPlannerMeasurementsStatus").textContent(), /Saved to Measurements and Personal Profile/);
    assert.deepEqual(await page.evaluate(() => [data.settings.profile.height, data.body.at(-1).weight, data.body.at(-1).navel,
      data.nutrition.daily.length]), [180, 180, 80, 0]);
    await openTrackerTab(page, "body");
    assert.equal(await page.locator("#bodyWeight").inputValue(), "180");
    await page.locator('[data-workspace="body"][data-view="insights"]').click();
    await page.locator("#bodyWeeklyChangeGuide summary").click();
    assert.match(await page.locator("#bodyWeeklyChangeGuideContent").textContent(), /Tailored to your latest logged weight: 180\.0 lb/);
    assert.doesNotMatch(await page.locator("#bodyWeeklyChangeGuideContent").textContent(), /140 lb/);
    assert.match(await page.locator("#bodyWeeklyChangeGuideContent [data-guide-cut]").textContent(), /Standard Cut.*640 kcal.*1\.28 lb/);
    await openTrackerTab(page, "nutrition");
    await page.locator("#nutritionDayMode").selectOption("manual");
    await page.locator('[data-nutrition-day="calories"]').fill("2400");
    await page.locator("#nutritionDayForm button[type=submit]").click();
    assert.equal(await page.locator('[data-nutrition-day="calories"]').inputValue(), "2400");
    await page.locator("#showSettings").click();
    assert.equal(await page.locator("#profileHeight").inputValue(), "180");
    await page.locator("#showMealPlans").click();
    await openDietsManage(page, "manage-diet-phases");
    await page.locator("#dietPlannerOpen").click();
    await page.locator("#dietPlannerGoal").fill("170");
    await page.locator("#dietPlannerRateUnit").selectOption("lb");
    assert.equal(await page.locator("#dietPlannerRate").inputValue(), "0.9");
    await page.locator("#dietPlannerRate").fill("0.5");
    await page.locator("#dietPhasePlannerForm button[type=submit]").click();
    assert.match(await page.locator("#dietPlannerStatus").textContent(), /personal profile.*Starting weight: 180/);
    assert.match(await page.locator("#dietPlannerPreview").textContent(), /Maintenance.*Cut 1.*Diet Break/);
    assert.equal(await page.locator("#dietPlannerCreate").isEnabled(), true);
    await page.locator("#dietPlannerCreate").click();
    assert.match(await page.locator("#dietPlannerStatus").textContent(), /diet phases created/);
    const phases = await page.evaluate(() => milestoneGroups.find((group) => group.type === "diet").items);
    assert.equal(phases[0][2], "maintenance");
    assert.equal(phases.some((item) => item[2] === "cut"), true);
    assert.equal(phases.some((item) => item[1].includes("Diet Break")), true);
    assert.equal(await page.evaluate((items) => data.dietPhaseGoals[items.find((item) => item[2] === "cut")[0]].weekly, phases), -0.5);
  } finally { await context.close(); }
});

test("planner automatically selects activity from recent steps and respects manual overrides", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  try {
    await page.clock.setFixedTime(new Date("2026-12-28T12:00:00Z"));
    await page.addInitScript(() => localStorage.setItem("fitness-tracker-v1", JSON.stringify({
      sessions: [], body: [], exercises: [], nutrition: { plans: [], phasePlans: {}, daily: [
        { date: "2026-12-22", steps: 8000 }, { date: "2026-12-23", steps: 8000 }, { date: "2026-12-24", steps: 8000 },
        { date: "2026-12-25", steps: 8000 }, { date: "2026-12-26", steps: 8000 },
      ] },
    })));
    await page.goto(origin);
    await page.locator("#showMealPlans").click();
    await openDietsManage(page, "manage-diet-phases");
    await page.locator("#dietPlannerOpen").click();
    assert.equal(await page.locator("#dietPlannerActivity").inputValue(), "1.55");
    assert.match(await page.locator("#dietPlannerActivityHelp").textContent(), /Automatically selected Moderately Active.*8,000 average steps.*5 logged days/);
    await page.locator("#dietPlannerActivity").selectOption("1.2");
    assert.match(await page.locator("#dietPlannerActivityHelp").textContent(), /Using your selection/);
    assert.equal(await page.locator("#dietPlannerActivityAuto").isVisible(), true);
    await page.locator("#dietPlannerActivityAuto").click();
    assert.equal(await page.locator("#dietPlannerActivity").inputValue(), "1.55");
  } finally { await context.close(); }
});

test("data quality counts logged workouts even when some sets are unchecked", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  try {
    await page.clock.setFixedTime(new Date("2026-12-27T12:00:00Z"));
    await page.addInitScript(() => localStorage.setItem("fitness-tracker-v1", JSON.stringify({
      exercises: [], body: [], routineSplit: "custom", routine: ["Monday", "Tuesday", "Thursday", "Friday"].map((day) => ({
        day, id: day.toLowerCase(), exercises: [{ name: "Bench", sets: 3, min: 8, max: 12 }],
      })), sessions: Array.from({ length: 16 }, (_, index) => {
        const date = new Date("2026-11-30T00:00:00Z");
        const days = ["Monday", "Tuesday", "Thursday", "Friday"];
        date.setUTCDate(date.getUTCDate() + Math.floor(index / 4) * 7 + [0, 1, 3, 4][index % 4]);
        return { date: date.toISOString().slice(0, 10), day: days[index % 4], workout: days[index % 4].toLowerCase(),
          exercise: "Bench", sets: [[20, 8]], done: [false] };
      }),
    })));
    await page.goto(origin);
    assert.match(await page.locator("#overviewDataQualityCoverage .coverage-row").nth(3).textContent(), /16\/16 sessions/);
    await openTrackerTab(page, "nutrition");
    await page.locator('[data-workspace="nutrition"][data-view="insights"]').click();
    assert.equal(await page.locator("#nutrition").getByRole("heading", { name: "Data Quality" }).count(), 0);
    await openTrackerTab(page, "overview");
    assert.match(await page.locator("#overviewDataQualityCoverage .coverage-row").nth(3).textContent(), /16\/16 sessions/);
  } finally { await context.close(); }
});

test("measurement reminders and rest-day workout previews follow settings on mobile", async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  try {
    await page.clock.setFixedTime(new Date("2026-12-27T12:00:00Z"));
    await page.addInitScript(() => localStorage.setItem("fitness-tracker-v1", JSON.stringify({
      exercises: [], body: [], sessions: [], routineSplit: "custom", routine: [{ day: "Monday", id: "monday", title: "Monday – Upper", exercises: [{ name: "Bench", sets: 3, min: 8, max: 12 }] }],
    })));
    await page.goto(origin);
    await openTrackerTab(page, "overview");
    assert.match(await page.locator("#notificationList").textContent(), /Weight & Navel due/);
    assert.match(await page.locator("#notificationList").textContent(), /Muscle measurements due/);
    assert.match(await page.locator("#fitnessCalendarEvents").textContent(), /Weight & Navel/);
    await page.locator("#mobileSettings").click();
    await page.locator("#settingsBodyMeasurementFrequency").selectOption("never");
    await page.locator("#settingsMuscleMeasurementFrequency").selectOption("weekly");
    await page.locator("#measurementRemindersForm button").click();
    await openTrackerTab(page, "overview");
    assert.doesNotMatch(await page.locator("#notificationList").textContent(), /Weight & Navel due/);
    assert.match(await page.locator("#notificationList").textContent(), /Muscle measurements due/);
    await openTrackerTab(page, "strength");
    assert.match(await page.locator("#workoutRestMessage").textContent(), /Today is a rest day.*next workout.*28 Dec/);
    assert.equal(await page.locator("#sessionDate").inputValue(), "2026-12-28");
    assert.equal(await page.locator("#day").inputValue(), "Monday");
    assert.equal(await page.locator("#workoutRows tr").count(), 1);
    await page.locator("#sessionDate").fill("2026-12-27");
    await page.locator("#sessionDate").dispatchEvent("change");
    assert.equal(await page.locator("#workoutRestMessage").isVisible(), false);
    await page.evaluate(() => { data.body = [{ date: "2026-12-27", weight: 170, navel: 80 }]; body(); });
    await openTrackerTab(page, "body");
    await page.locator('[data-workspace="body"][data-view="insights"]').click();
    assert.equal(await page.locator(".bmi-reference .scroll").evaluate((element) => element.scrollWidth <= element.clientWidth), true);
    assert.equal(await page.locator(".weekly-average-scroll").evaluate((element) => element.scrollWidth <= element.clientWidth), true);
  } finally { await context.close(); }
});

async function selectStrengthAnalytics(page, width, view) {
  if (width <= 760) {
    const select = page.locator(".analytics-tabs .native-menu-select");
    await select.waitFor({ state: "visible" });
    await select.selectOption({ label: view[0].toUpperCase() + view.slice(1) });
  } else await page.locator(`[data-analytics-view="${view}"]`).click();
}

function energyFixture() {
  return { sessions: [], exercises: [], bodyWeightUnit: "lb", body: [{ date: "2026-12-25", weight: 150 }],
    milestoneGroups: [{ title: "Achievements", type: "achievement", items: [] }, { title: "Training", type: "training", items: [] },
      { title: "Diet", type: "diet", items: [["adjustPhase", "Adjustment Phase", "cut"]] }],
    milestones: { adjustPhase: "2026-12-01" }, milestoneEndDates: {}, dietPhaseGoals: { adjustPhase: { targetWeight: 140, weekly: -1 } },
    nutrition: { stepGoal: 8000, phasePlans: { adjustPhase: "plan" }, daily: [{ date: "2026-12-25", mode: "manual", totals: { calories: 2200 }, steps: 6000 },
      { date: "2026-12-24", mode: "manual", steps: 4000 }],
      ingredients: [{ id: "chicken", name: "Chicken", amount: 100, unit: "g", totals: { calories: 165, protein: 31, carbs: 0, fat: 0, fibre: 0 } },
        { id: "rice", name: "Rice", amount: 100, unit: "g", totals: { calories: 130, protein: 0, carbs: 28, fat: 0, fibre: 0 } }],
      plans: [{ id: "plan", name: "Adjustment Plan", days: { Monday: { targets: { calories: 460, protein: 62, carbs: 28 },
        items: [{ id: "meal", name: "Lunch", ingredientRows: [{ name: "Chicken", ingredientId: "chicken", amount: 100, unit: "g" },
          { name: "Rice", ingredientId: "rice", amount: 100, unit: "g" }] }] } } }] } };
}

test("profile, physique ratios, muscle strength and journey goals update from recorded data", async () => {
  for (const width of [390, 1280]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    try {
      await page.clock.setFixedTime(new Date("2026-12-25T12:00:00Z"));
      await page.addInitScript((routine) => localStorage.setItem("fitness-tracker-v1", JSON.stringify({
        routine, routineSplit: "upper-lower", bodyWeightUnit: "lb", sessions: [
          { date: "2026-12-10", day: "Monday", workout: "upper-a", exercise: "Bench Press", sets: [[20, 8]] },
          { date: "2026-12-17", day: "Monday", workout: "upper-a", exercise: "Bench Press", sets: [[25, 8]] },
          { date: "2026-12-24", day: "Monday", workout: "upper-a", exercise: "Bench Press", sets: [[25, 9]] },
        ], exercises: [], body: [{ date: "2026-12-24", weight: 180, navel: 80 }],
        muscleMeasurements: [{ date: "2026-12-24", shoulders: 120, chest: 100 }],
      })), routineFixture);
      await page.goto(origin);
      await page.locator(width === 390 ? "#mobileSettings" : "#showSettings").click();
      await page.locator("#profileHeight").fill("180");
      await page.locator("#profileBirthDate").fill("2000-01-01");
      await page.locator("#profileGender").selectOption("male");
      await page.locator("#profileForm button").click();
      assert.match(await page.locator("#profileStatus").textContent(), /saved/);
      await openTrackerTab(page, "body");
      await page.locator('[data-workspace="body"][data-view="insights"]').click();
      assert.match(await page.locator("#bodyProfileStats").textContent(), /25\.2/);
      await page.locator('[data-measurement-tab="muscleMeasurements"]').click();
      assert.match(await page.locator("#muscleRatioCards").textContent(), /1\.50:1/);
      assert.match(await page.locator("#muscleRatioCards").textContent(), /1\.25:1/);
      await openTrackerTab(page, "milestones");
      await page.locator('[data-workspace="milestones"][data-view="goals"]').click();
      await page.locator("#journeyGoalType").selectOption("steps");
      await page.locator("#journeyGoalTarget").fill("1000");
      await page.locator("#journeyGoalForm button").click();
      assert.match(await page.locator("#journeyGoalStatus").textContent(), /Goal saved/);
      assert.match(await page.locator("#journeyGoalList").textContent(), /0%/);
      await openTrackerTab(page, "steps");
      await page.locator('[data-workspace="steps"][data-view="loggers"]').click();
      await page.locator("#nutritionDaySteps").fill("600");
      await page.locator("#stepsDayForm button[type=submit]").click();
      await openTrackerTab(page, "milestones");
      assert.match(await page.locator("#journeyGoalList").textContent(), /60%/);
      assert.match(await page.locator("#journeyLifetimeStats").textContent(), /600/);
      assert.match(await page.locator("#journeyLifetimeStats").textContent(), /Exercise sessions logged3/);
      const lifetimeCard = (label) => page.locator("#journeyLifetimeStats .dashboard-card").filter({ hasText: label }).locator("small");
      assert.match(await lifetimeCard("Workouts completed").textContent(), /Since 10 Dec 2026/);
      assert.match(await lifetimeCard("Exercise sessions logged").textContent(), /Since 10 Dec 2026/);
      assert.match(await lifetimeCard("Total steps").textContent(), /Since 25 Dec 2026/);
      assert.match(await lifetimeCard("Training time").textContent(), /No data yet/);
      assert.match(await lifetimeCard("Cuts completed").textContent(), /No data yet/);
      await openTrackerTab(page, "strength");
      await page.locator('[data-workspace="strength"][data-view="insights"]').click();
      assert.equal(await page.locator("#muscleStrengthBars").isVisible(), true);
      assert.equal(await page.locator("#progressionFrequencyCards").isVisible(), true);
      assert.match(await page.locator("#muscleStrengthBars").textContent(), /Chest/);
      assert.equal(await page.locator("#muscleStrengthRange").inputValue(), "all");
      assert.equal(await page.locator("#progressionFrequencyRange").inputValue(), "all");
      assert.equal(await page.locator("#muscleStrengthBars .muscle-strength-reasons:visible").count(), 0);
      const chest = page.locator("#muscleStrengthBars .muscle-strength-toggle").filter({ hasText: "Chest" });
      const back = page.locator("#muscleStrengthBars .muscle-strength-toggle").filter({ hasText: "Back" });
      await chest.click();
      assert.match(await page.locator("#muscleStrengthBars .muscle-strength-reasons:visible").textContent(), /Bench Press: 20 kg × 8 reps → 25 kg × 9 reps/);
      await back.click();
      assert.equal(await chest.getAttribute("aria-expanded"), "false");
      assert.equal(await back.getAttribute("aria-expanded"), "true");
      assert.equal(await page.locator("#muscleStrengthBars .muscle-strength-reasons:visible").count(), 1);
      await back.click();
      assert.equal(await page.locator("#muscleStrengthBars .muscle-strength-reasons:visible").count(), 0);
      assert.match(await page.locator("#progressionFrequencyCards").textContent(), /Weight increases1/);
      assert.match(await page.locator("#progressionWeightHistory").textContent(), /Select a single exercise/);
      assert.match(await page.locator("#progressionFrequencyCards").textContent(), /Rep increases1/);
      assert.equal(await page.locator("#progressionFrequencyChart").isVisible(), true);
      await page.locator("#progressionFrequencyExercise").selectOption("Bench Press");
      assert.match(await page.locator("#progressionFrequencyCards").textContent(), /Weight increases1/);
      assert.match(await page.locator("#progressionWeightHistory").textContent(), /20 kg · 10 Dec/);
      assert.match(await page.locator("#progressionWeightHistory").textContent(), /Next: 25 kg on 17 Dec 2026 · 7 days after/);
      const options = await page.locator("#progressionFrequencyExercise option").allTextContents();
      assert.equal(options.includes("All routine exercises"), true);
      assert.equal(options.includes("Bench Press"), true);
      assert.equal(options.includes("Not In Routine"), false);
      await page.locator("#progressionFrequencyExercise").selectOption("Lat Pulldown (Wide Grip)");
      assert.match(await page.locator("#progressionFrequencyCards").textContent(), /Weight increases0/);
      assert.match(await page.locator("#progressionFrequencyStatus").textContent(), /No weight or rep increases/);
      assert.match(await page.locator("#progressionWeightHistory").textContent(), /No weighted sessions for this exercise/);
      await openTrackerTab(page, "milestones");
      await page.locator("#journeyGoalType").selectOption("strength");
      await page.locator("#journeyGoalExercise").selectOption("Bench Press");
      await page.locator("#journeyGoalTarget").fill("30");
      await page.locator("#journeyGoalForm button").click();
      const strengthGoal = page.locator(".goal-card").filter({ hasText: "Bench Press" });
      assert.match(await strengthGoal.textContent(), /83%/);
      assert.equal(await strengthGoal.locator(".dashboard-bar-track").getAttribute("aria-valuenow"), String(25 / 30 * 100));
      assert.ok(Math.abs(parseFloat(await strengthGoal.locator(".dashboard-bar-fill").evaluate((element) => element.style.width)) - 25 / 30 * 100) < 0.01);
      await page.locator("#journeyGoalType").selectOption("weight");
      await page.locator("#journeyGoalTarget").fill("170");
      await page.locator("#journeyGoalBaseline").fill("190");
      await page.locator("#journeyGoalForm button").click();
      const weightGoal = page.locator(".goal-card").filter({ hasText: "Body Weight" });
      assert.match(await weightGoal.textContent(), /94%/);
      assert.ok(Math.abs(parseFloat(await weightGoal.locator(".dashboard-bar-fill").evaluate((element) => element.style.width)) - 170 / 180 * 100) < 0.01);
      await page.locator("#journeyGoalType").selectOption("strength");
      await page.locator("#journeyGoalExercise").selectOption("Bench Press");
      await page.locator("#journeyGoalTarget").fill("25");
      await page.locator("#journeyGoalForm button").click();
      const completed = page.locator(".goal-card").filter({ hasText: "Bench Press · 25 kg" });
      assert.match(await completed.textContent(), /Goal reached · 17 Dec 2026/);
      assert.equal(await page.evaluate(() => data.goals.find((goal) => goal.type === "strength" && goal.target === 25).completedDate), "2026-12-17");
      await page.evaluate(() => { data.sessions = data.sessions.filter((session) => session.exercise !== "Bench Press"); renderJourneyGoals(); });
      assert.match(await completed.textContent(), /100%/);
      assert.match(await completed.textContent(), /Goal reached · 17 Dec 2026/);
    } finally { await context.close(); }
  }
});

test("meal adjustment previews portions, allows constraints and applies only after confirmation", async () => {
  for (const width of [390, 1280]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    try {
      await page.addInitScript((fixture) => localStorage.setItem("fitness-tracker-v1", JSON.stringify(fixture)), energyFixture());
      await page.goto(origin);
      if (width === 390) await page.locator('[data-mobile-page="meals"]').click();
      else await page.locator("#showMealPlans").click();
      await openDietsManage(page, "edit-meal-plans");
      const amounts = page.locator("#nutritionPlanMeals [data-meal-ingredient-amount]");
      assert.equal(await amounts.nth(0).inputValue(), "100");
      await page.locator("#nutritionAdjustOpen").click();
      assert.equal(await page.locator("#nutritionAdjustPanel").isVisible(), true);
      const suggested = page.locator("#nutritionAdjustRows input");
      assert.equal(await suggested.nth(0).inputValue(), "200");
      assert.equal(await suggested.nth(1).inputValue(), "100");
      assert.match(await page.locator("#nutritionAdjustStatus").textContent(), /All known targets are met/);
      assert.equal(await amounts.nth(0).inputValue(), "100");
      await page.locator("#nutritionAdjustCancel").click();
      assert.equal(await page.locator("#nutritionAdjustPanel").isVisible(), false);
      await page.locator('[data-meal-target="calories"]').fill("425");
      await page.locator('[data-meal-target="protein"]').fill("31");
      await page.locator('[data-meal-target="carbs"]').fill("56");
      await page.locator("#nutritionAdjustOpen").click();
      await page.locator("#nutritionAdjustRows select").nth(0).selectOption("keep");
      await page.locator("#nutritionAdjustRows select").nth(1).selectOption("increase");
      assert.equal(await suggested.nth(0).inputValue(), "100");
      assert.equal(await suggested.nth(1).inputValue(), "200");
      await page.locator("#nutritionAdjustApply").click();
      assert.equal(await amounts.nth(1).inputValue(), "200");
      assert.match(await page.locator("#nutritionPlanStatus").textContent(), /Save Plan/);
      await page.locator("#nutritionPlanSave").click();
      assert.deepEqual(await page.evaluate(() => data.nutrition.plans[0].days.Monday.items[0].ingredientRows.map((row) => row.amount)), [100, 200]);
      assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("fitness-tracker-v1")).nutrition.plans[0].days.Monday.items[0].ingredientRows[1].amount), 200);
    } finally { await context.close(); }
  }
});

test("daily energy menu connects calories, step goals and weight goals without saving scenarios", async () => {
  for (const width of [390, 1280]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    try {
      await page.clock.setFixedTime(new Date("2026-12-25T12:00:00Z"));
      await page.addInitScript((fixture) => localStorage.setItem("fitness-tracker-v1", JSON.stringify(fixture)), energyFixture());
      await page.goto(origin);
      await openTrackerTab(page, "steps");
      await page.locator("#stepsEnergyLink").click();
      assert.equal(await page.locator("#dailyEnergyPanel").isVisible(), true);
      assert.equal(await page.locator("#energyCalories").inputValue(), "2200");
      assert.equal(await page.locator("#energySteps").inputValue(), "8000");
      assert.equal(await page.locator("#dailyEnergyPanel input").count(), 2);
      assert.match(await page.locator("#energyResults").textContent(), /6,000 steps/);
      await page.locator("#maintenanceBaseline").fill("2400");
      await page.locator("#maintenanceBaselineForm button[type=submit]").click();
      assert.match(await page.locator("#energySources").textContent(), /2,400 kcal\/day \(your saved baseline\)/);
      const cards = page.locator("#energyResults .dashboard-card");
      assert.match(await cards.nth(1).textContent(), /320 kcal/);
      assert.match(await cards.nth(2).textContent(), /-0.64 lb/);
      assert.match(await cards.nth(2).textContent(), /320 kcal below/);
      await page.locator("#energySteps").fill("10000");
      assert.match(await cards.nth(1).textContent(), /400 kcal/);
      assert.match(await cards.nth(2).textContent(), /400 kcal below/);
      assert.match(await page.locator("#energyGoal").textContent(), /13 weeks/);
      assert.equal(await page.evaluate(() => data.nutrition.daily[0].steps), 6000);
      assert.equal(await page.evaluate(() => data.nutrition.stepGoal), 8000);
      assert.equal(await page.evaluate(() => data.nutrition.maintenanceCalories), 2400);
    } finally { await context.close(); }
  }
});

test("saved maintenance baselines have phase-specific history and survive reload", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  try {
    await page.clock.setFixedTime(new Date("2026-12-25T12:00:00Z"));
    await page.addInitScript((fixture) => {
      if (!localStorage.getItem("fitness-tracker-v1")) localStorage.setItem("fitness-tracker-v1", JSON.stringify(fixture));
    }, energyFixture());
    await page.goto(origin);
    await openTrackerTab(page, "nutrition");
    await page.locator('[data-workspace="nutrition"][data-view="insights"]').click();
    assert.equal(await page.locator("#maintenanceBaselinePhase").inputValue(), "adjustPhase");
    await page.locator("#maintenanceBaseline").fill("2400");
    await page.locator("#maintenanceBaselineForm button[type=submit]").click();
    await page.locator("#maintenanceBaseline").fill("2450");
    await page.locator("#maintenanceBaselineForm button[type=submit]").click();
    await page.locator("#maintenanceBaselinePhase").selectOption("");
    await page.locator("#maintenanceBaseline").fill("2600");
    await page.locator("#maintenanceBaselineForm button[type=submit]").click();
    await page.locator("#maintenanceBaselinePhase").selectOption("adjustPhase");
    assert.equal(await page.locator("#maintenanceBaseline").inputValue(), "2450");
    assert.equal(await page.locator("#maintenanceBaselineHistory").count(), 0);
    await page.locator("#maintenanceHistoryLink").click();
    assert.equal(await page.locator("#maintenanceHistoryPanel").isVisible(), true);
    assert.equal(await page.locator("#showMaintenanceHistory").getAttribute("aria-selected"), "true");
    assert.equal(await page.locator("#maintenanceBaselineHistoryList tr").count(), 3);
    assert.match(await page.locator("#maintenanceBaselineHistoryList").textContent(), /Adjustment Phase.*2,450 kcal/);
    assert.equal(await page.locator("#maintenanceBaselineHistoryList button").count(), 3);
    await page.reload();
    await openTrackerTab(page, "nutrition");
    await page.locator('[data-workspace="nutrition"][data-view="insights"]').click();
    assert.equal(await page.locator("#maintenanceBaseline").inputValue(), "2450");
    await page.locator("#maintenanceBaselineClear").click();
    assert.equal(await page.locator("#maintenanceBaseline").inputValue(), "");
    await page.locator("#energyHistoryLink").click();
    assert.equal(await page.locator("#maintenanceHistoryPanel").isVisible(), true);
    assert.equal(await page.locator("#maintenanceBaselineHistoryList tr").count(), 3);
    assert.equal(await page.locator('[data-key="adjustPhase"] .maintenance-history').count(), 0);
    page.once("dialog", (dialog) => dialog.dismiss());
    await page.locator("#maintenanceBaselineHistoryList button").first().click();
    assert.equal(await page.locator("#maintenanceBaselineHistoryList tr").count(), 3);
    page.once("dialog", (dialog) => dialog.accept());
    await page.locator("#maintenanceBaselineHistoryList button").first().click();
    assert.equal(await page.locator("#maintenanceBaselineHistoryList tr").count(), 2);
    assert.match(await page.locator("#maintenanceHistoryStatus").textContent(), /deleted/);
    assert.equal(await page.evaluate(() => data.nutrition.maintenanceBaselineHistory.length), 2);
  } finally { await context.close(); }
});

test("daily energy uses saved baselines without steps or a matching active phase", async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 900 } });
  const page = await context.newPage();
  try {
    await page.clock.setFixedTime(new Date("2026-12-25T12:00:00Z"));
    const fixture = energyFixture();
    fixture.nutrition.stepGoal = undefined;
    fixture.nutrition.daily = [];
    fixture.nutrition.maintenanceCalories = 2400;
    fixture.nutrition.maintenanceBaselines = { previous: 2400 };
    fixture.nutrition.maintenanceBaselineHistory = [{ date: "2026-12-20", calories: 2400, phase: "previous" }];
    fixture.milestoneGroups.find((group) => group.type === "diet").items.push(["previous", "Previous Phase", "cut"]);
    await page.addInitScript((value) => localStorage.setItem("fitness-tracker-v1", JSON.stringify(value)), fixture);
    await page.goto(origin);
    await openTrackerTab(page, "nutrition");
    await page.locator('[data-workspace="nutrition"][data-view="insights"]').click();
    await page.locator("#energyCalories").fill("2200");
    assert.match(await page.locator("#energySources").textContent(), /2,400 kcal\/day \(your saved baseline\)/);
    assert.match(await page.locator("#energySources").textContent(), /no step adjustment/);
    assert.match(await page.locator("#energyResults .dashboard-card").nth(2).textContent(), /-0.4 lb/);
    await page.locator("#energySteps").fill("8000");
    assert.match(await page.locator("#energyResults .dashboard-card").nth(2).textContent(), /-0.4 lb/);
    assert.equal(await page.evaluate(() => data.nutrition.daily.length), 0);
  } finally { await context.close(); }
});

test("unilateral workout entries track each side and native menus work on mobile and desktop", async () => {
  for (const width of [390, 1280]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    try {
      await seedRoutine(page);
      await page.goto(origin);
      await openTrackerTab(page, "strength");
      await page.evaluate(() => {
        const date = "2026-12-21";
        document.getElementById("sessionDate").value = date;
        document.getElementById("sessionDate").dispatchEvent(new Event("change"));
        document.getElementById("day").value = "Monday";
        document.getElementById("day").dispatchEvent(new Event("change"));
      });
      const row = page.locator('#workoutRows tr').first();
      if (width === 390 && await row.getAttribute("data-expanded") !== "true") await row.locator(".workout-toggle").click();
      await row.locator(".workout-unilateral input").check();
      if (width === 1280) {
        assert.equal(await row.locator(".workout-unilateral input").evaluate((input) => getComputedStyle(input).width), "16px");
        assert.equal(await row.locator(".workout-unilateral").evaluate((label) => getComputedStyle(label).gap), "4px");
      }
      await row.locator('[data-side="left"] input[type="number"]').nth(0).fill("20");
      await row.locator('[data-side="left"] input[type="number"]').nth(1).fill("8");
      await row.locator('[data-side="right"] input[type="number"]').nth(0).fill("17.5");
      await row.locator('[data-side="right"] input[type="number"]').nth(1).fill("9");
      assert.equal(await row.locator('[data-side-done]').first().isChecked(), true);
      assert.equal(await row.locator('[data-side-done]').nth(1).isChecked(), true);
      await page.locator("#saveWorkout").click();
      const saved = await page.evaluate(() => data.sessions.find((session) => session.exercise === "Bench Press"));
      assert.equal(saved.unilateral, true);
      assert.deepEqual(saved.sets[0].left, [20, 8]);
      assert.deepEqual(saved.sets[0].right, [17.5, 9]);
      assert.equal(await page.locator("#exerciseSelect option").filter({ hasText: "Bench Press" }).count(), 1);
      assert.equal(await page.locator("#exerciseSelect option").filter({ hasText: "Cable Tricep Pushdown" }).count(), 0);
      await page.evaluate(() => {
        data.sessions.push({ date: "2026-12-01", day: "Monday", workout: "upper-a", exercise: "Bench Press", sets: [[10, 8]] },
          { date: "2026-12-14", day: "Wednesday", workout: "upper-a", exercise: "Bench Press", sets: [[15, 8]] },
          { date: "2026-12-18", day: "Friday", workout: "lower-a", exercise: "Bench Press", sets: [[25, 8]] },
          { date: "2026-12-20", day: "Sunday", exercise: "Squat", sets: [[50, 8]] });
        updateWeeklyComparison();
      });
      assert.match(await page.locator("#weeklyPreviousHeader").textContent(), /18 Dec 2026/);
      assert.match(await page.locator("#weeklyComparisonRows").textContent(), /25 kg/);
      assert.doesNotMatch(await page.locator("#weeklyComparisonRows").textContent(), /50 kg/);
      if (width === 390) {
        const header = await page.locator(".mobile-header").boundingBox();
        const button = await page.locator("#mobileSettings").boundingBox();
        assert.ok(header.y + header.height - (button.y + button.height) >= 9);
        await page.locator('[data-mobile-page="routine"]').click();
        const select = page.frameLocator("#routinePage").locator(".native-menu-select");
        await select.waitFor();
        assert.equal(await select.isVisible(), true);
      }
    } finally { await context.close(); }
  }
});

test("mobile unilateral cards collapse and hide unused set columns", async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  try {
    await seedRoutine(page);
    await page.goto(origin);
    await openTrackerTab(page, "strength");
    await page.locator("#day").selectOption("Monday");
    const row = page.locator("#workoutRows tr").filter({ hasText: "Barbell Finger Curls" });
    await row.locator(".workout-toggle").click();
    await row.locator(".workout-unilateral input").check();
    assert.equal(await row.locator('[data-set-index="0"]').isVisible(), true);
    const empty = row.locator('[data-empty-set="true"]').first();
    assert.equal(await empty.count(), 1);
    assert.equal(await empty.isVisible(), false);
    await row.locator(".workout-toggle").click();
    assert.equal(await row.getAttribute("data-expanded"), "false");
    assert.equal(await row.locator('[data-set-index="0"]').isVisible(), false);
    assert.equal(await row.locator(".workout-add-cell").isVisible(), false);
    await row.locator(".workout-toggle").click();
    assert.equal(await row.locator('[data-set-index="0"]').isVisible(), true);
  } finally { await context.close(); }
});

test("routine order, unilateral defaults and backups survive reload", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  page.on("dialog", (dialog) => dialog.accept());
  try {
    await seedRoutine(page);
    await page.goto(origin);
    await page.locator("#showRoutine").click();
    const edit = page.frameLocator("#routinePage").locator("#editRoutine");
    assert.equal(await edit.locator("svg").getAttribute("aria-hidden"), "true");
    assert.equal(await edit.locator("svg").evaluate((icon) => getComputedStyle(icon).width), "16px");
    await edit.click();
    assert.equal(await page.locator('#routineDaySelect option[value=""]').count(), 0);
    assert.deepEqual(await page.locator("#routineDaySelect option").allTextContents(), [
      "Monday · Upper A", "Tuesday · Lower A", "Thursday · Upper B", "Friday · Lower B",
    ]);
    await page.locator("#routineDaySelect").selectOption("Monday");
    const names = await page.locator("#routineExerciseSelect option").allTextContents();
    assert.deepEqual(names.slice(1), [...names.slice(1)].sort((a, b) => a.localeCompare(b)));
    await page.locator("#routineExerciseSelect").selectOption("Bench Press");
    assert.equal(await page.locator("#routineExerciseUp").isDisabled(), true);
    await page.locator("#routineExerciseDown").click();
    assert.equal(await page.evaluate(() => data.routine[0].exercises[1].name), "Bench Press");
    await page.locator("#routineExerciseUnilateral").check();
    await page.locator("#routineSettingsForm button[type=submit]").click();
    assert.equal(await page.evaluate(() => JSON.parse(backupContent()).routine[0].exercises[1].unilateral), true);
    await page.reload();
    await page.locator("#showRoutine").click();
    await page.frameLocator("#routinePage").locator("#editRoutine").click();
    await page.locator("#routineDaySelect").selectOption("Monday");
    await page.locator("#routineExerciseSelect").selectOption("Bench Press");
    assert.equal(await page.locator("#routineExerciseUnilateral").isChecked(), true);
    assert.equal(await page.locator("#routineExerciseUp").isEnabled(), true);
    assert.equal(await page.evaluate(() => data.routine[0].exercises[1].name), "Bench Press");
  } finally { await context.close(); }
});

test("restructured comparisons follow workout identity and progression groups unilateral sets", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  try {
    await seedRoutine(page);
    await page.goto(origin);
    await openTrackerTab(page, "strength");
    await page.evaluate(() => {
      data.routineWeeks = { "2026-12-07": { Tuesday: ["upper-a", "lower-a"] } };
      data.sessions = [
        { date: "2026-12-01", day: "Monday", workout: "upper-a", exercise: "Bench Press", sets: [[20, 8], [20, 8], [20, 8]] },
        { date: "2026-12-01", day: "Tuesday", workout: "lower-a", exercise: "Leg Press (Standard Foot Placement)", sets: [[80, 8], [80, 8], [80, 8]] },
        { date: "2026-12-08", day: "Tuesday", workout: "upper-a", exercise: "Bench Press", sets: [{ left: [25, 8], right: [25, 8] }], unilateral: true },
        { date: "2026-12-08", day: "Tuesday", workout: "lower-a", exercise: "Leg Press (Standard Foot Placement)", sets: [[90, 8], [90, 8], [90, 8]] },
      ];
      document.getElementById("sessionDate").value = "2026-12-08";
      renderWorkoutDays(); loadSession();
    });
    await page.locator('[data-workspace="strength"][data-view="insights"]').click();
    await selectStrengthAnalytics(page, 1280, "comparison");
    assert.deepEqual(await page.locator("#comparisonWorkout option").allTextContents(), ["Tuesday · Lower A", "Tuesday · Upper A"]);
    await page.locator("#comparisonWorkout").selectOption("Monday");
    await page.locator("#comparisonDate").fill("2026-12-08");
    assert.match(await page.locator("#weeklyComparisonRows").textContent(), /Bench Press/);
    assert.match(await page.locator("#weeklyComparisonRows").textContent(), /20 kg/);
    assert.match(await page.locator("#weeklyComparisonRows").textContent(), /25 kg/);
    await page.locator("#comparisonWorkout").selectOption("Tuesday");
    await page.locator("#comparisonDate").fill("2026-12-08");
    assert.match(await page.locator("#weeklyComparisonRows").textContent(), /Leg Press/);
    assert.match(await page.locator("#weeklyComparisonRows").textContent(), /80 kg/);
    assert.match(await page.locator("#weeklyComparisonRows").textContent(), /90 kg/);
    assert.doesNotMatch(await page.locator("#weeklyComparisonRows").textContent(), /Bench Press/);
    await page.locator("#comparisonDate").fill("2026-12-15");
    assert.deepEqual(await page.locator("#comparisonWorkout option").allTextContents(), [
      "Monday · Upper A", "Tuesday · Lower A", "Thursday · Upper B", "Friday · Lower B",
    ]);
    assert.equal(await page.locator("#comparisonWorkout").inputValue(), "Tuesday");
    await page.locator("#comparisonDate").fill("2026-12-08");
    assert.deepEqual(await page.locator("#comparisonWorkout option").allTextContents(), ["Tuesday · Lower A", "Tuesday · Upper A"]);
    await page.locator("#comparisonWorkout").selectOption("Monday");
    assert.equal(await page.locator("#comparisonDate").inputValue(), "2026-12-08");
    await page.evaluate(() => {
      data.routineWeeks = { "2026-12-07": { Tuesday: ["upper-a"] } };
      document.getElementById("sessionDate").value = "2026-12-08";
      renderWorkoutDays(); loadSession();
    });
    assert.deepEqual(await page.locator("#comparisonWorkout option").allTextContents(), ["Tuesday · Upper A"]);
    assert.match(await page.locator("#weeklyComparisonRows").textContent(), /Bench Press/);
    await page.evaluate(() => { data.sessions[2].date = today(); renderProgressiveOverload(); });
    await selectStrengthAnalytics(page, 1280, "progression");
    const card = page.locator(".overload-exercise").filter({ has: page.getByRole("heading", { name: "Bench Press" }) });
    assert.equal(await card.locator(".overload-set-group").count(), 3);
    assert.deepEqual(await card.locator(".overload-set-group").first().locator(".overload-set-label span:first-child").allTextContents(), ["Left", "Right"]);
    assert.equal(await card.locator(".overload-set-group").first().locator("strong").textContent(), "Set 1");
  } finally { await context.close(); }
});

test("weekday dropdowns stay Monday through Sunday while other options remain alphabetical", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  try {
    await seedRoutine(page);
    await page.goto(origin);
    await openTrackerTab(page, "strength");
    assert.deepEqual(await page.locator("#day option").allTextContents(), [
      "Monday · Upper A", "Tuesday · Lower A", "Thursday · Upper B", "Friday · Lower B",
    ]);
    assert.deepEqual(await page.locator("#nutritionPlanDay option").allTextContents(), [
      "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday",
    ]);
    assert.deepEqual(await page.locator("#nutritionDayPlanDay option").allTextContents(), [
      "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday",
    ]);
    assert.deepEqual(await page.locator("#routineExerciseMode option").allTextContents(), [
      "Bodyweight + added load", "Bodyweight only", "Optional added weight", "Optional weight, reps-based strength", "Timed only", "Weighted", "Weighted timed",
    ]);
  } finally { await context.close(); }
});

test("Workout Logger synchronizes selected days and dates, including moved workouts and rest days", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  try {
    await seedRoutine(page);
    await page.goto(origin);
    await openTrackerTab(page, "strength");
    await page.evaluate(() => {
      data.routineWeeks = { "2026-12-21": { Tuesday: ["upper-a"], Wednesday: ["lower-a"], Thursday: ["upper-b"] } };
      document.getElementById("sessionDate").value = "2026-12-23";
      renderWorkoutDays(); loadSession();
    });
    assert.equal(await page.locator("#day").inputValue(), "Wednesday::lower-a");
    await page.locator("#day").selectOption({ label: "Tuesday · Upper A" });
    assert.equal(await page.locator("#sessionDate").inputValue(), "2026-12-22");
    assert.equal(await page.locator("#day").inputValue(), "Tuesday::upper-a");
    await page.locator("#sessionDate").fill("2026-12-24");
    assert.equal(await page.locator("#day").inputValue(), "Thursday");
    await page.locator("#sessionDate").fill("2026-12-23");
    assert.equal(await page.locator("#day").inputValue(), "Wednesday::lower-a");
    await page.locator("#sessionDate").fill("2026-12-21");
    assert.equal(await page.locator("#day").inputValue(), "");
    assert.equal(await page.locator("#workoutRows tr").count(), 0);
    assert.match(await page.locator("#workoutStatus").textContent(), /No workouts scheduled/);
    await page.locator("#sessionDate").fill("2026-12-23");
    assert.equal(await page.locator("#day").inputValue(), "Wednesday::lower-a");
  } finally { await context.close(); }
});

test("diet phase dropdowns preserve phase order and copy destinations use a nonselectable placeholder", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  try {
    await page.addInitScript((backup) => {
      backup.milestoneGroups.find((group) => group.type === "diet").items = [
        ["zeta", "Zeta Phase", "maintenance"], ["alpha", "Alpha Phase", "maintenance"], ["middle", "Middle Phase", "maintenance"],
      ];
      backup.milestones = {}; backup.milestoneEndDates = {}; backup.nutrition.phasePlans = {};
      localStorage.setItem("fitness-tracker-v1", JSON.stringify(backup));
    }, JSON.parse(fs.readFileSync(path.join(__dirname, "vantage-backup.json"), "utf8")));
    await page.goto(origin);
    await page.locator("#showMealPlans").click();
    const frame = page.frameLocator("#mealPlansPage");
    await frame.locator("#phase-buttons .native-menu-select").waitFor();
    assert.deepEqual(await frame.locator("#phase-buttons option").allTextContents(), ["Zeta Phase", "Alpha Phase", "Middle Phase"]);
    await openDietsManage(page, "edit-meal-plans");
    assert.deepEqual(await page.locator("#nutritionPhase option").evaluateAll((options) => options.map((option) => option.value)), ["zeta", "alpha", "middle"]);
    assert.deepEqual(await page.locator("#nutritionAssignPlan option").evaluateAll((options) => options.slice(1).map((option) => option.value)), ["alpha", "middle"]);
    const placeholder = page.locator('#nutritionCopyTarget option[value=""]');
    assert.equal(await placeholder.textContent(), "Choose a Day");
    assert.equal(await placeholder.evaluate((option) => option.hidden && option.disabled), true);
    assert.equal(await page.locator("#nutritionCopyTarget").inputValue(), "");
    assert.equal(await page.locator("#nutritionCopyToDay").isDisabled(), true);
    assert.deepEqual(await page.locator("#nutritionCopyTarget option:not([hidden])").allTextContents(), [
      "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday",
    ]);
  } finally { await context.close(); }
});

test("comparison omits duplicate legacy weekdays, uses a calendar, and keeps Custom first without changing the saved split", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  try {
    await seedRoutine(page);
    await page.goto(origin);
    await openTrackerTab(page, "strength");
    await page.evaluate(() => {
      data.routineWeeks = { "2026-12-21": { Tuesday: ["upper-a"], Wednesday: ["lower-a"], Thursday: ["upper-b"] } };
      data.sessions = [
        { date: "2026-12-23", day: "Wednesday", workout: "lower-a", exercise: "Leg Press (Standard Foot Placement)", sets: [[80, 8]] },
        { date: "2026-12-23", day: "Wednesday", workout: "legacy", exercise: "Old Exercise", sets: [[10, 8]] },
      ];
      document.getElementById("sessionDate").value = "2026-12-23";
      renderWorkoutDays(); loadSession();
    });
    await page.locator('[data-workspace="strength"][data-view="insights"]').click();
    await selectStrengthAnalytics(page, 1280, "comparison");
    assert.deepEqual(await page.locator("#comparisonWorkout option").allTextContents(), [
      "Tuesday · Upper A", "Wednesday · Lower A", "Thursday · Upper B",
    ]);
    await page.locator("#comparisonWorkout").selectOption({ label: "Wednesday · Lower A" });
    assert.match(await page.locator("#weeklyComparisonRows").textContent(), /Leg Press/);
    assert.equal(await page.locator("#comparisonDate").getAttribute("type"), "date");
    assert.equal(await page.locator("#comparisonDate").getAttribute("list"), null);
    assert.equal(await page.locator("#comparisonDates").count(), 0);
    await page.locator("#showRoutine").click();
    await page.frameLocator("#routinePage").locator("#editRoutine").click();
    assert.equal(await page.locator("#routineSplit option").first().textContent(), "Custom");
    assert.equal(await page.locator("#routineSplit").inputValue(), "upper-lower");
    const options = await page.locator("#routineSplit option").allTextContents();
    assert.deepEqual(options.slice(1), [...options.slice(1)].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })));
  } finally { await context.close(); }
  const emptyContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const emptyPage = await emptyContext.newPage();
  try {
    await emptyPage.goto(origin);
    await emptyPage.locator("#showRoutine").click();
    await emptyPage.frameLocator("#routinePage").locator("#createRoutine").click();
    assert.equal(await emptyPage.locator("#routineSplit option").first().textContent(), "Custom");
    assert.equal(await emptyPage.locator("#routineSplit").inputValue(), "custom");
  } finally { await emptyContext.close(); }
});

test("custom split comparisons show today's moved workout and synchronize workout days with the closest calendar date", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  try {
    await page.addInitScript((backup) => {
      backup.routine.forEach((day) => { day.title = day.day; delete day.id; delete day.part; });
      backup.routineWeeks = { "2026-12-21": { Tuesday: ["Monday"], Wednesday: ["Tuesday"], Thursday: ["Thursday"] } };
      backup.sessions = [];
      localStorage.setItem("fitness-tracker-v1", JSON.stringify(backup));
    }, JSON.parse(fs.readFileSync(path.join(__dirname, "vantage-backup.json"), "utf8")));
    await page.goto(origin);
    await openTrackerTab(page, "strength");
    await page.evaluate(() => {
      data.sessions = [
        { date: "2026-12-16", day: "Tuesday", workout: "Tuesday", exercise: "Leg Press (Standard Foot Placement)", sets: [[150, 12]] },
        { date: "2026-12-23", day: "Wednesday", workout: "Wednesday::Tuesday", exercise: "Leg Press (Standard Foot Placement)", sets: [[155, 12]] },
        { date: "2026-12-23", day: "Wednesday", workout: "Wednesday", exercise: "Leg Extensions", sets: [[50, 10]] },
        { date: "2026-12-23", day: "Wednesday", exercise: "Seated Leg Curls", sets: [[45, 10]] },
      ];
      document.getElementById("sessionDate").value = "2026-12-23";
      document.getElementById("sessionDate").dispatchEvent(new Event("change"));
    });
    assert.equal(await page.locator("#day").inputValue(), "Wednesday::Tuesday");
    await page.locator('[data-workspace="strength"][data-view="insights"]').click();
    await selectStrengthAnalytics(page, 1280, "comparison");
    assert.equal(await page.locator("#comparisonWorkout").inputValue(), "Tuesday");
    assert.equal(await page.locator("#comparisonDate").inputValue(), "2026-12-23");
    assert.match(await page.locator("#weeklyComparisonRows").textContent(), /155 kg/);
    assert.match(await page.locator("#weeklyComparisonRows").textContent(), /50 kg/);
    assert.match(await page.locator("#weeklyComparisonRows").textContent(), /45 kg/);
    await page.locator("#comparisonWorkout").selectOption("Monday");
    assert.equal(await page.locator("#comparisonDate").inputValue(), "2026-12-22");
    await page.locator("#comparisonDate").fill("2026-12-24");
    assert.equal(await page.locator("#comparisonWorkout").inputValue(), "Thursday");
    await page.locator("#comparisonDate").fill("2026-12-23");
    assert.equal(await page.locator("#comparisonWorkout").inputValue(), "Tuesday");
    assert.match(await page.locator("#weeklyComparisonRows").textContent(), /155 kg/);
    await page.locator("#comparisonDate").fill("2026-12-21");
    assert.equal(await page.locator("#comparisonWorkout").inputValue(), "");
    assert.match(await page.locator("#weeklyComparisonStatus").textContent(), /No workouts scheduled/);
    await page.locator("#comparisonDate").fill("2026-12-23");
    assert.equal(await page.locator("#comparisonWorkout").inputValue(), "Tuesday");
  } finally { await context.close(); }
});

test("legacy named routines migrate to Upper / Lower and correct Tuesday sessions saved under the wrong weekday ID", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  try {
    await page.addInitScript((backup) => {
      backup.routineSplit = "custom";
      backup.routine.forEach((day) => { delete day.id; delete day.part; });
      backup.routineWeeks = { "2026-12-21": { Tuesday: ["Monday"], Wednesday: ["Tuesday"], Thursday: ["Thursday"] } };
      backup.sessions = [
        { date: "2026-12-14", day: "Monday", workout: "Monday", exercise: "Bench Press", sets: [[30, 8]] },
        { date: "2026-12-22", day: "Tuesday", workout: "Tuesday", exercise: "Bench Press", sets: [[35, 8]] },
        { date: "2026-12-22", day: "Tuesday", workout: "Tuesday", exercise: "Lat Pulldown (Wide Grip)", sets: [[50, 8]] },
        { date: "2026-12-23", day: "Wednesday", workout: "Wednesday::Tuesday", exercise: "Leg Press (Standard Foot Placement)", sets: [[150, 8]] },
      ];
      localStorage.setItem("fitness-tracker-v1", JSON.stringify(backup));
    }, JSON.parse(fs.readFileSync(path.join(__dirname, "vantage-backup.json"), "utf8")));
    await page.goto(origin);
    assert.equal(await page.evaluate(() => data.routineSplit), "upper-lower");
    assert.deepEqual(await page.evaluate(() => data.routine.map((day) => [day.day, day.id, day.part])), [
      ["Monday", "upper-a", "Upper A"], ["Tuesday", "lower-a", "Lower A"], ["Thursday", "upper-b", "Upper B"], ["Friday", "lower-b", "Lower B"],
    ]);
    assert.deepEqual(await page.evaluate(() => data.routineWeeks["2026-12-21"].Tuesday), ["upper-a"]);
    assert.deepEqual(await page.evaluate(() => data.sessions.filter((session) => session.date === "2026-12-22").map((session) => session.workout)), ["upper-a", "upper-a"]);
    await openTrackerTab(page, "strength");
    await page.locator('[data-workspace="strength"][data-view="insights"]').click();
    await selectStrengthAnalytics(page, 1280, "comparison");
    await page.locator("#comparisonDate").fill("2026-12-22");
    assert.equal(await page.locator("#comparisonWorkout").inputValue(), "Monday");
    assert.match(await page.locator("#weeklyComparisonRows").textContent(), /35 kg/);
    assert.match(await page.locator("#weeklyComparisonRows").textContent(), /50 kg/);
    assert.match(await page.locator("#weeklyComparisonRows").textContent(), /30 kg/);
    await page.locator("#showRoutine").click();
    await page.frameLocator("#routinePage").locator("#editRoutine").click();
    assert.equal(await page.locator("#routineSplit").inputValue(), "upper-lower");
  } finally { await context.close(); }
});

test("copying a meal plan between phases reuses the plan and later edits stay phase-specific", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  page.on("dialog", (dialog) => dialog.accept());
  try {
    await page.goto(origin);
    await page.locator("#showMealPlans").click();
    await openDietsManage(page, "manage-diet-phases");
    for (const name of ["Zeta", "Alpha"]) {
      await page.locator("#dietPhaseName").fill(name);
      await page.locator("#dietPhaseAddForm button[type=submit]").click();
    }
    await page.locator("#showMealPlansEditor").click();
    const phases = await page.evaluate(() => milestoneGroups.find((group) => group.type === "diet").items);
    await page.locator("#nutritionPhase").selectOption(phases[0][0]);
    await page.locator('[data-meal-name]').fill("Breakfast");
    await page.locator("#nutritionPlanSave").click();
    await page.locator("#nutritionAssignPlan").selectOption(phases[1][0]);
    await page.locator("#nutritionAssign").click();
    assert.equal(await page.evaluate(() => data.nutrition.plans.length), 1);
    assert.equal(await page.evaluate(() => new Set(Object.values(data.nutrition.phasePlans)).size), 1);
    await page.locator("#nutritionPhase").selectOption(phases[1][0]);
    await page.locator('[data-meal-name]').fill("Lunch");
    await page.locator("#nutritionPlanSave").click();
    assert.equal(await page.evaluate(() => data.nutrition.plans.length), 2);
    assert.equal(await page.evaluate((key) => data.nutrition.plans.find((plan) => plan.id === data.nutrition.phasePlans[key]).days.Monday.items[0].name, phases[0][0]), "Breakfast");
  } finally { await context.close(); }
});

test("phase meal plans and named routines can be saved, switched and restored without losing the original", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  page.on("dialog", (dialog) => dialog.accept());
  try {
    const backup = JSON.parse(fs.readFileSync(path.join(__dirname, "vantage-backup.json"), "utf8"));
    await page.addInitScript((value) => {
      if (!localStorage.getItem("fitness-tracker-v1")) localStorage.setItem("fitness-tracker-v1", JSON.stringify(value));
    }, backup);
    await page.goto(origin);
    assert.ok(await page.evaluate(() => data.nutrition.savedMeals.length > 0));
    await page.locator("#showMealPlans").click();
    await openDietsManage(page, "edit-meal-plans");
    await page.locator("#nutritionPhase").selectOption("startedCut");
    const original = await page.locator("#nutritionPlanName").inputValue();
    await page.locator("#nutritionNewPlan").click();
    await page.locator("#nutritionPlanName").fill("Alternate Cut");
    await page.locator("[data-meal-name]").fill("Alternate breakfast");
    await page.locator("#nutritionPlanSave").click();
    assert.equal(await page.evaluate(() => data.nutrition.plans.filter((plan) => plan.phase === "startedCut").length), 2);
    assert.equal(await page.evaluate(() => data.nutrition.plans.find((plan) => plan.id === data.nutrition.phasePlans.startedCut).name), "Alternate Cut");
    await page.locator("#nutritionSavedPlan").selectOption({ label: `${original}` });
    await page.locator("#nutritionActivatePlan").click();
    assert.equal(await page.evaluate(() => data.nutrition.plans.find((plan) => plan.id === data.nutrition.phasePlans.startedCut).name), original);
    await page.locator("#closeMealEditor").click();
    await page.frameLocator("#mealPlansPage").locator("#phase-buttons .native-menu-select").selectOption({ label: "First Cut" });
    await page.frameLocator("#mealPlansPage").locator("#mealActive").selectOption({ label: "Alternate Cut" });
    assert.equal(await page.evaluate(() => data.nutrition.plans.find((plan) => plan.id === data.nutrition.phasePlans.startedCut).name), "Alternate Cut");
    await page.locator("#showRoutine").click();
    await page.frameLocator("#routinePage").locator("#editRoutine").click();
    assert.equal(await page.locator("#routineLibraryName").inputValue(), "Upper / Lower");
    const originalRoutine = await page.locator("#routineLibrary").inputValue();
    await page.locator("#routineDuplicate").click();
    await page.locator("#routineLibraryName").fill("Alternate Routine");
    await page.locator("#routineRename").click();
    const alternate = await page.locator("#routineLibrary").inputValue();
    assert.notEqual(alternate, originalRoutine);
    await page.locator("#routineSplit").selectOption("custom");
    await page.locator('[data-routine-day="Monday"]').selectOption("custom");
    await page.locator('[data-routine-day="Tuesday"]').selectOption("");
    await page.locator('[data-routine-day="Thursday"]').selectOption("");
    await page.locator('[data-routine-day="Friday"]').selectOption("");
    await page.locator("#routineSaveSplit").click();
    await page.locator("#routineLibrary").selectOption(originalRoutine);
    await page.locator("#routineActivate").click();
    assert.equal(await page.locator("#routineSplit").inputValue(), "upper-lower");
    assert.equal(await page.evaluate(() => data.routine.length), 4);
    await page.locator("#routineLibrary").selectOption(alternate);
    await page.locator("#routineActivate").click();
    assert.equal(await page.evaluate(() => data.routine.length), 1);
    await page.reload();
    assert.equal(await page.evaluate(() => data.activeRoutine), alternate);
    assert.equal(await page.evaluate(() => data.routines.length), 2);
    assert.equal(await page.evaluate(() => data.routines.find((entry) => entry.name === "Upper / Lower").routine.length), 4);
    assert.equal(await page.evaluate(() => data.nutrition.phasePlans.startedCut === data.nutrition.plans.find((plan) => plan.name === "Alternate Cut").id), true);
    assert.equal(await page.evaluate(() => JSON.parse(backupContent()).routines.length), 2);
  } finally { await context.close(); }
});

test("individual meals can be saved, reused across plans and updated without changing existing copies", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  page.on("dialog", (dialog) => dialog.accept());
  try {
    await page.goto(origin);
    await page.locator("#showMealPlans").click();
    await openDietsManage(page, "manage-diet-phases");
    for (const name of ["First", "Second"]) {
      await page.locator("#dietPhaseName").fill(name);
      await page.locator("#dietPhaseAddForm button[type=submit]").click();
    }
    const phases = await page.evaluate(() => milestoneGroups.find((group) => group.type === "diet").items);
    await page.locator("#showMealPlansEditor").click();
    await page.locator("#nutritionPhase").selectOption(phases[0][0]);
    await page.locator("[data-meal-name]").fill("Breakfast");
    await page.locator("[data-meal-time]").fill("8 AM");
    await page.locator("[data-meal-ingredient-name]").fill("Egg");
    await page.locator("[data-meal-ingredient-amount]").fill("2");
    await page.locator('[data-meal-metric="calories"]').fill("140");
    await page.getByRole("button", { name: "Save to Meal Library" }).click();
    assert.equal(await page.evaluate(() => data.nutrition.savedMeals.length), 1);
    assert.equal(await page.evaluate(() => data.nutrition.savedMeals[0].ingredientRows[0].amount), 2);
    assert.equal(await page.evaluate(() => data.nutrition.savedMeals[0].phases[0].name), "First");
    const aligned = await page.locator(".nutrition-meal-actions").evaluate((row) => {
      const [first, label, last] = row.children;
      return [first.getBoundingClientRect(), label.querySelector("select").getBoundingClientRect(), last.getBoundingClientRect()].map((box) => [box.top, box.bottom]);
    });
    assert.ok(Math.max(...aligned.map((box) => box[0])) - Math.min(...aligned.map((box) => box[0])) <= 1);
    assert.ok(Math.max(...aligned.map((box) => box[1])) - Math.min(...aligned.map((box) => box[1])) <= 1);
    await page.setViewportSize({ width: 390, height: 900 });
    const mobileAligned = await page.locator(".nutrition-meal-actions").evaluate((row) => {
      const [first, label, last] = row.children;
      return [first.getBoundingClientRect(), label.querySelector("select").getBoundingClientRect(), last.getBoundingClientRect()].map((box) => [box.top, box.bottom]);
    });
    assert.ok(Math.max(...mobileAligned.map((box) => box[1])) - Math.min(...mobileAligned.map((box) => box[1])) <= 1);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.locator("#nutritionPlanSave").click();
    await page.locator("#nutritionPhase").selectOption(phases[1][0]);
    await page.locator("#nutritionSavedMeal").selectOption({ label: "Breakfast" });
    await page.locator("#nutritionAddSavedMeal").click();
    assert.equal(await page.locator("[data-meal-name]").inputValue(), "Breakfast");
    assert.equal(await page.locator("[data-meal-time]").inputValue(), "8 AM");
    assert.equal(await page.locator("[data-meal-ingredient-amount]").inputValue(), "2");
    await page.locator("#nutritionPlanSave").click();
    await page.locator("[data-meal-ingredient-amount]").fill("3");
    await page.getByRole("button", { name: "Save as New Meal" }).click();
    assert.equal(await page.evaluate(() => data.nutrition.savedMeals.length), 2);
    await page.locator("[data-meal-ingredient-amount]").fill("4");
    await page.getByRole("button", { name: "Update Saved Meal" }).click();
    assert.equal(await page.evaluate(() => data.nutrition.savedMeals.find((meal) => meal.ingredientRows[0].amount === 4) !== undefined), true);
    assert.equal(await page.evaluate(() => data.nutrition.plans.find((plan) => plan.phase === milestoneGroups.find((group) => group.type === "diet").items[0][0]).days.Monday.items[0].ingredientRows[0].amount), 2);
    await page.locator("#nutritionPlanSave").click();
    await page.reload();
    assert.equal(await page.evaluate(() => data.nutrition.savedMeals.length), 2);
    await page.locator("#showMealPlans").click();
    await openDietsManage(page, "edit-meal-plans");
    await page.locator("#nutritionMealLibrary summary").click();
    assert.match(await page.locator("#nutritionMealLibraryList .nutrition-meal-library-item").first().textContent(), /First/);
    await page.locator("#nutritionMealLibraryList button").first().click();
    assert.equal(await page.evaluate(() => data.nutrition.savedMeals.length), 1);
    assert.equal(await page.evaluate(() => data.nutrition.plans.length), 2);
  } finally { await context.close(); }
});

test("meal order controls move meals without losing edits and keep each plan day independent", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: "block" });
  const page = await context.newPage();
  page.on("dialog", (dialog) => dialog.accept());
  try {
    await page.route(`${origin}/`, (route) => route.fulfill({ path: path.join(__dirname, "tracker.html"), contentType: "text/html" }));
    await page.goto(origin);
    await page.locator("#showMealPlans").click();
    await openDietsManage(page, "manage-diet-phases");
    await page.locator("#dietPhaseName").fill("Cut");
    await page.locator("#dietPhaseAddForm button[type=submit]").click();
    await page.locator("#showMealPlansEditor").click();
    const names = () => page.locator("[data-meal-name]").evaluateAll((inputs) => inputs.map((input) => input.value));
    const card = (index) => page.locator("#nutritionPlanMeals .nutrition-meal-card").nth(index);
    assert.equal(await card(0).getByRole("button", { name: "Move Up" }).isDisabled(), true);
    assert.equal(await card(0).getByRole("button", { name: "Move Down" }).isDisabled(), true);
    await card(0).locator("[data-meal-name]").fill("Breakfast");
    await card(0).locator('[data-meal-metric="calories"]').fill("300");
    await page.locator("#nutritionAddMeal").click();
    await card(1).locator("[data-meal-name]").fill("Lunch");
    await page.locator("#nutritionAddMeal").click();
    await card(2).locator("[data-meal-name]").fill("Dinner");
    const ids = await page.locator("#nutritionPlanMeals .nutrition-meal-card").evaluateAll((cards) => cards.map((item) => item.dataset.mealId));
    await card(2).getByRole("button", { name: "Move Up" }).click();
    assert.deepEqual(await names(), ["Breakfast", "Dinner", "Lunch"]);
    assert.equal(await card(1).getByRole("button", { name: "Move Up" }).isDisabled(), false);
    assert.equal(await card(1).getByRole("button", { name: "Move Down" }).isDisabled(), false);
    await card(1).getByRole("button", { name: "Move Up" }).click();
    assert.deepEqual(await names(), ["Dinner", "Breakfast", "Lunch"]);
    assert.equal(await card(0).getByRole("button", { name: "Move Up" }).isDisabled(), true);
    assert.equal(await card(1).locator('[data-meal-metric="calories"]').inputValue(), "300");
    await card(1).getByRole("button", { name: "Move Down" }).click();
    assert.deepEqual(await names(), ["Dinner", "Lunch", "Breakfast"]);
    assert.equal(await card(2).getByRole("button", { name: "Move Down" }).isDisabled(), true);
    assert.deepEqual(await page.locator("#nutritionPlanMeals .nutrition-meal-card").evaluateAll((cards) => cards.map((item) => item.dataset.mealId)), [ids[2], ids[1], ids[0]]);
    await page.locator("#nutritionPlanSave").click();
    assert.deepEqual(await page.evaluate(() => data.nutrition.plans[0].days.Monday.items.map((meal) => meal.name)), ["Dinner", "Lunch", "Breakfast"]);
    await page.locator("#nutritionPlanDay").selectOption("Tuesday");
    await card(0).locator("[data-meal-name]").fill("Tuesday only");
    await page.locator("#nutritionPlanSave").click();
    await page.locator("#nutritionPlanDay").selectOption("Monday");
    assert.deepEqual(await names(), ["Dinner", "Lunch", "Breakfast"]);
    await card(1).getByRole("button", { name: "Remove Meal" }).click();
    assert.equal(await card(1).getByRole("button", { name: "Move Down" }).isDisabled(), true);
    await page.locator("#nutritionPlanSave").click();
    await page.reload();
    assert.deepEqual(await page.evaluate(() => data.nutrition.plans[0].days.Monday.items.map((meal) => meal.name)), ["Dinner", "Breakfast"]);
    assert.deepEqual(await page.evaluate(() => data.nutrition.plans[0].days.Tuesday.items.map((meal) => meal.name)), ["Tuesday only"]);
  } finally { await context.close(); }
});

test("BMI chart highlights adult categories and all routine exercises are globally selectable without a backup", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  try {
    await page.goto(origin);
    await page.locator("#showSettings").click();
    await page.locator("#profileHeight").fill("180");
    await page.locator("#profileBirthDate").fill("2000-01-01");
    await page.locator("#profileForm button").click();
    await openTrackerTab(page, "body");
    await page.locator('[data-workspace="body"][data-view="loggers"]').click();
    await page.locator("#bodyWeight").fill("160");
    await page.locator("#saveBody").click();
    await page.locator('[data-workspace="body"][data-view="insights"]').click();
    assert.equal(await page.locator("#bmiReferenceRows tr").count(), 6);
    assert.match(await page.locator('#bmiReferenceRows [aria-current="true"]').textContent(), /Healthy weight/);
    await page.locator("#showRoutine").click();
    await page.frameLocator("#routinePage").locator("#createRoutine").click();
    await page.locator("#routineSplit").selectOption("custom");
    await page.locator('[data-routine-day="Monday"]').selectOption("custom");
    await page.locator("#routineSaveSplit").click();
    const catalog = JSON.parse(fs.readFileSync(path.join(__dirname, "exercise-catalog.json"), "utf8"));
    assert.equal(await page.locator("#routineCatalogExercise option").count(), catalog.length + 1);
    const options = await page.locator("#routineCatalogExercise option").allTextContents();
    for (const exercise of catalog) assert.equal(options.filter((name) => name === exercise.name).length, 1);
    await page.locator("#routineCatalogExercise").selectOption("Cable Face Pull");
    await page.locator("#routineSettingsForm button[type=submit]").click();
    assert.equal(await page.evaluate(() => data.routine[0].exercises[0].name), "Cable Face Pulls");
  } finally { await context.close(); }
});

test("import restores First Lean Bulk plans and reports their phase assignment", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  page.on("dialog", (dialog) => dialog.accept());
  try {
    await page.route(`${origin}/`, (route) => route.fulfill({ path: path.join(__dirname, "tracker.html"), contentType: "text/html" }));
    await page.goto(origin);
    const backup = JSON.parse(fs.readFileSync(path.join(__dirname, "vantage-backup.json"), "utf8"));
    backup.nutrition.plans = [{ id: "phase-startedLeanBulk", name: "First Lean Bulk Plan", days: {
      Monday: { items: [{ id: "meal-lean", name: "Lean Breakfast", ingredientRows: [], totals: { calories: 400 } }] },
    } }];
    backup.nutrition.phasePlans = {};
    await page.locator("#showSettings").click();
    await page.locator("#import").setInputFiles({ name: "vantage-backup.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(backup)) });
    await page.waitForFunction(() => document.getElementById("backupStatus").textContent.includes("Backup imported"));
    assert.match(await page.locator("#backupStatus").textContent(), /1 meal plan; 1 diet-phase assignment/);
    assert.equal(await page.evaluate(() => data.nutrition.phasePlans.startedLeanBulk), "phase-startedLeanBulk");
    assert.equal(await page.evaluate(() => JSON.parse(backupContent()).nutrition.plans[0].days.Monday.items[0].name), "Lean Breakfast");
    await page.locator("#showMealPlans").click();
    await openDietsManage(page, "edit-meal-plans");
    await page.locator("#nutritionPhase").selectOption("startedLeanBulk");
    assert.equal(await page.locator('[data-meal-name]').inputValue(), "Lean Breakfast");
  } finally { await context.close(); }
});

test("weight units persist and Current Weight only labels an available trend", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  try {
    await page.goto(origin);
    assert.equal(await page.locator("#overviewWeightTrendLabel").isVisible(), false);
    await page.locator("#showSettings").click();
    await page.locator("#settingsBodyWeightUnit").selectOption("kg");
    await page.locator("#settingsWeightUnit").selectOption("lb");
    await page.locator("#settingsForm button[type=submit]").click();
    assert.equal(await page.evaluate(() => data.settings.weightUnit), "lb");
    assert.equal(await page.evaluate(() => data.settings.bodyWeightUnit), "kg");
    assert.equal(await page.locator("#settingsWeightUnit").inputValue(), "lb");
    assert.equal(await page.locator("#settingsBodyWeightUnit").inputValue(), "kg");
    assert.match(await page.locator("#bodyWeight").evaluate((input) => input.parentElement.textContent), /Body Weight \(kg\)/);
    assert.match(await page.locator("#oneRepMaxWeight").evaluate((input) => input.parentElement.textContent), /One-Rep Max \(lb\)/);
    await page.reload();
    assert.equal(await page.evaluate(() => data.settings.weightUnit), "lb");
    assert.equal(await page.evaluate(() => data.settings.bodyWeightUnit), "kg");
    assert.equal(await page.locator("#overviewWeightTrendLabel").isVisible(), false);
    await page.evaluate(() => {
      data.body = [{ date: today(), weight: 100 }];
      renderOverview();
    });
    assert.equal(await page.locator("#overviewWeightTrendLabel").isVisible(), false);
    await page.evaluate(() => {
      data.body.push({ date: new Date(Date.now() - 86400000).toLocaleDateString("en-CA"), weight: 101 });
      renderOverview();
    });
    assert.equal(await page.locator("#overviewWeightTrendLabel").isVisible(), true);
  } finally { await context.close(); }
});

test("mobile Current Weight does not label a sparkline that is hidden", async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  try {
    await page.goto(origin);
    await page.evaluate(() => {
      data.body = [{ date: today(), weight: 100 }, { date: new Date(Date.now() - 86400000).toLocaleDateString("en-CA"), weight: 101 }];
      renderOverview();
    });
    assert.equal(await page.locator("#overviewWeightSparkline").isVisible(), false);
    assert.equal(await page.locator("#overviewWeightTrendLabel").isVisible(), false);
  } finally { await context.close(); }
});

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

test("a standalone mobile launch shows the splash and refresh stays opposite settings", async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: mobileUserAgent });
  const page = await context.newPage();
  try {
    await page.addInitScript(() => {
      const original = window.matchMedia.bind(window);
      window.matchMedia = (query) => query === "(display-mode: standalone)" ? { matches: true } : original(query);
    });
    await page.goto(origin);
    const splash = page.locator("#desktopSplash");
    await splash.waitFor({ state: "visible" });
    await page.waitForTimeout(1100);
    assert.equal(await splash.evaluate((element) => getComputedStyle(element).opacity), "1");
    await splash.waitFor({ state: "hidden", timeout: 2500 });
    const refresh = page.locator("#mobileRefresh"), settings = page.locator("#mobileSettings");
    assert.equal(await refresh.isVisible(), true);
    assert.ok((await refresh.boundingBox()).x < (await page.locator(".mobile-brand").boundingBox()).x);
    assert.ok((await settings.boundingBox()).x > (await page.locator(".mobile-brand").boundingBox()).x);
    await page.evaluate(() => { window.refreshMarker = true; });
    await Promise.all([page.waitForEvent("load"), refresh.click()]);
    assert.equal(await page.evaluate(() => window.refreshMarker), undefined);
    assert.equal(await page.locator("#trackerPage").isVisible(), true);
  } finally { await context.close(); }
});

test("a native mobile launch shows the splash without a desktop URL hash", async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: mobileUserAgent });
  const page = await context.newPage();
  try {
    await page.addInitScript(() => { window.Capacitor = { isNativePlatform: () => true }; });
    await page.goto(origin);
    const splash = page.locator("#desktopSplash");
    await splash.waitFor({ state: "visible" });
    await page.waitForTimeout(1100);
    assert.equal(await splash.evaluate((element) => getComputedStyle(element).opacity), "1");
    await splash.waitFor({ state: "hidden", timeout: 2500 });
    assert.equal(await page.evaluate(() => location.hash), "");
  } finally { await context.close(); }
});

test("desktop refresh remains visible and reloads the current app", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  try {
    await page.goto(origin);
    const refresh = page.locator("#refreshApp"), settings = page.locator("#showSettings");
    assert.equal(await refresh.isVisible(), true);
    assert.ok((await refresh.boundingBox()).x < (await settings.boundingBox()).x);
    await page.evaluate(() => { window.refreshMarker = true; });
    await Promise.all([page.waitForEvent("load"), refresh.click()]);
    assert.equal(await page.evaluate(() => window.refreshMarker), undefined);
    assert.equal(await page.locator("#trackerPage").isVisible(), true);
  } finally { await context.close(); }
});

test("desktop navigation places the logo left and refresh beside settings", async () => {
  for (const width of [900, 1280]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    try {
      await page.goto(origin);
      const logo = await page.locator(".nav-brand").boundingBox();
      const tracker = await page.locator("#showTracker").boundingBox();
      const routine = await page.locator("#showRoutine").boundingBox();
      const diets = await page.locator("#showMealPlans").boundingBox();
      const refresh = await page.locator("#refreshApp").boundingBox();
      const settings = await page.locator("#showSettings").boundingBox();
      assert.ok(logo.x + logo.width < tracker.x && tracker.x + tracker.width < routine.x && routine.x + routine.width < diets.x);
      assert.ok(logo.x < 30 && refresh.x > diets.x + diets.width && refresh.x < settings.x);
      const icon = await page.locator("#refreshApp svg").evaluate((element) => ({
        color: element.getAttribute("stroke"), path: element.querySelector("path").getAttribute("d"),
      }));
      assert.deepEqual(icon, { color: "currentColor", path: "M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" });
    } finally { await context.close(); }
  }
});

test("meal totals are spaced below meal text and manual steps explain automatic priority", async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  try {
    await page.goto(origin);
    await page.locator('[data-mobile-page="tracking"]').click();
    await page.locator("#mobileTrackingSelect").selectOption("steps");
    assert.match(await page.locator("#steps .note").first().textContent(), /manually enter and save steps.*will not update that date automatically/);
    await page.locator('[data-mobile-page="meals"]').click();
    const frame = page.frameLocator("#mealPlansPage");
    await frame.locator("#meal-empty").waitFor();
    await frame.locator("#meal-empty").evaluate(() => {
      const day = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][new Date().getDay()];
      window.renderMealPlans({
        phases: [{ key: "cut", name: "Cut" }], current: "cut", plans: { cut: { id: "plan", name: "Plan", days: {
          [day]: { items: [{ id: "meal", name: "Breakfast", totals: { calories: 400 } }] },
        } }         }, metrics: ["calories", "protein"], labels: { calories: "Calories", protein: "Protein" },
      }, true);
    });
    const card = frame.locator("#phase-meals .panel");
    await card.waitFor();
    const heading = await card.locator("h3").boundingBox(), totals = await card.locator(".macro-grid").boundingBox();
    assert.ok(totals.y - (heading.y + heading.height) >= 13);
  } finally { await context.close(); }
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
      assert.equal(await page.evaluate(() => window.scrollY > 0), viewport.width === 390);
    } finally {
      await context.close();
    }
  }
});

test("navigation restores scroll positions per page and tracking tab", async () => {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    try {
      await seedRoutine(page);
      await page.goto(origin);
      if (viewport.width === 390) {
        assert.equal(await page.locator("#mobileNav").evaluate((element) => getComputedStyle(element).position), "fixed");
        await page.locator('[data-mobile-page="routine"]').click();
      } else await page.locator("#showRoutine").click();
      const routine = page.frameLocator("#routinePage");
      await routine.locator("h1").waitFor();
      await routine.locator("body").evaluate((element) => { element.style.minHeight = "1600px"; });
      await page.evaluate(() => window.scrollTo(0, 700));
      await page.waitForFunction(() => window.scrollY >= 650);
      const routineScroll = await page.evaluate(() => window.scrollY);
      if (viewport.width === 390) {
        await page.locator('[data-mobile-page="tracking"]').click();
        await page.locator("#mobileTrackingSelect").selectOption("nutrition");
      } else {
        await page.locator("#showTracker").click();
        await openTrackerTab(page, "nutrition");
      }
      assert.equal(await page.evaluate(() => window.scrollY), 0);
      if (viewport.width === 390) await page.locator('[data-mobile-page="routine"]').click();
      else await page.locator("#showRoutine").click();
      await page.waitForFunction((value) => Math.abs(window.scrollY - value) <= 2, routineScroll);
      assert.equal(await page.locator("#routinePage").isVisible(), true);
      if (viewport.width === 390) {
        await page.locator('[data-mobile-page="tracking"]').click();
        assert.equal(await page.locator("#nutrition").isVisible(), true);
        await page.locator("#mobileTrackingSelect").selectOption("strength");
      } else {
        await page.locator("#showTracker").click();
        await openTrackerTab(page, "strength");
      }
      assert.equal(await page.locator("#strength").isVisible(), true);
    } finally { await context.close(); }
  }
});

test("mobile touch scrolling chains from Routine and Diets to the parent page", async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  try {
    await seedRoutine(page);
    await page.goto(origin);
    const session = await context.newCDPSession(page);
    for (const [button, frame] of [['[data-mobile-page="routine"]', "#routinePage"], ['[data-mobile-page="meals"]', "#mealPlansPage"]]) {
      await page.locator(button).click();
      const embedded = page.frameLocator(frame);
      await embedded.locator("body").waitFor();
      if (frame === "#mealPlansPage") {
        await embedded.locator("#meal-empty").evaluate(() => {
          const day = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][new Date().getDay()];
          window.renderMealPlans({
            phases: [{ key: "cut", name: "Cut" }], current: "cut", plans: { cut: { id: "plan", name: "Plan", days: {
              [day]: { items: Array.from({ length: 20 }, (_, index) => ({ id: `meal-${index}`, name: `Meal ${index}`, totals: { calories: 400 } })) },
            } } }, metrics: ["calories"], labels: { calories: "Calories" },
          }, true);
        });
      }
      await page.waitForFunction((id) => {
        const frame = document.querySelector(id);
        return frame.contentDocument?.body && frame.getBoundingClientRect().height > 1500;
      }, frame);
      assert.equal(await embedded.locator("html").evaluate((element) => getComputedStyle(element).overscrollBehaviorY), "auto");
      assert.equal(await page.evaluate(() => window.scrollY), 0);
      await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 190, y: 700 }] });
      for (const y of [620, 540, 460, 380, 300, 220]) {
        await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 190, y }] });
        await page.waitForTimeout(25);
      }
      await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await page.waitForFunction(() => window.scrollY > 150);
    }
  } finally { await context.close(); }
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

test("mobile tracking exposes four dropdown options and three sub-tabs without a menu", async () => {
  const context = await browser.newContext({ viewport: { width: 360, height: 900 } });
  const page = await context.newPage();
  try {
    await page.goto(origin);
    assert.equal(await page.locator("#mobileTrackingTabs").isVisible(), false);
    assert.deepEqual(await page.locator("#mobileNav button span").allTextContents(), ["Home", "Tracking", "Routine", "Diets", "Journey"]);
    assert.equal(await page.locator("#showMealPlans").textContent(), "Diets");
    assert.equal(await page.locator('[data-tab="milestones"]').textContent(), "Journey");
    assert.equal(await page.locator("#mobileNav").evaluate((element) => getComputedStyle(element).position), "fixed");
    assert.equal(await page.locator("#mobileNav").evaluate((element) => getComputedStyle(element).paddingLeft), "8px");
    assert.equal(await page.locator("#mobileNav").evaluate((element) => getComputedStyle(element).paddingBottom), "8px");
    const settingsStyle = await page.locator("#mobileSettings").evaluate((element) => {
      const style = getComputedStyle(element);
      return [style.borderRadius, style.backgroundColor, style.borderTopColor];
    });
    const navButtons = page.locator("#mobileNav button");
    assert.equal(await navButtons.count(), 5);
    for (const button of await navButtons.all()) {
      const style = await button.evaluate((element) => {
        const style = getComputedStyle(element);
        return [style.borderRadius, style.backgroundColor, style.borderTopColor, style.width, style.height];
      });
      assert.equal(style[0], settingsStyle[0]);
      assert.equal(style[3], style[4]);
      assert.equal(style[3], "52px");
      if (await button.getAttribute("data-mobile-page") !== "home") assert.deepEqual(style.slice(1, 3), settingsStyle.slice(1));
    }
    await page.locator('[data-mobile-page="tracking"]').click();
    assert.deepEqual(await page.locator("#mobileSettings").evaluate((element) => {
      const style = getComputedStyle(element);
      return [style.borderRadius, style.backgroundColor, style.borderTopColor];
    }), settingsStyle);
    await page.locator("#mobileSettings").click();
    const activeSettings = await page.locator("#mobileSettings").evaluate((element) => {
      const style = getComputedStyle(element);
      return [style.backgroundColor, style.borderTopColor];
    });
    assert.deepEqual(await page.locator('[data-mobile-page="home"]').evaluate((element) => {
      const style = getComputedStyle(element);
      return [style.backgroundColor, style.borderTopColor];
    }), settingsStyle.slice(1));
    assert.deepEqual(await page.locator('[data-mobile-page="tracking"]').evaluate((element) => {
      const style = getComputedStyle(element);
      return [style.backgroundColor, style.borderTopColor];
    }), settingsStyle.slice(1));
    await page.locator('[data-mobile-page="home"]').click();
    assert.deepEqual(await page.locator('[data-mobile-page="home"]').evaluate((element) => {
      const style = getComputedStyle(element);
      return [style.backgroundColor, style.borderTopColor];
    }), activeSettings);
    await page.locator('[data-mobile-page="tracking"]').click();
    const tabs = page.locator("#mobileTrackingTabs");
    assert.equal(await tabs.isVisible(), true);
    assert.deepEqual(await page.locator("#mobileTrackingSelect option").allTextContents(), ["Measurements", "Nutrition", "Steps", "Strength Training"]);
    assert.equal(await page.locator("#measurementTabs button").first().evaluate((element) => getComputedStyle(element).fontWeight), "400");
    assert.deepEqual(await page.locator('#strength [data-workspace-nav] .responsive-menu-items button').allTextContents(), ["LoggersLogger", "Graphs & Stats", "History"]);
    assert.equal(await page.locator('#strength [data-workspace-nav]').getByRole("button", { name: "Logger" }).isVisible(), true);
    const header = await page.locator(".mobile-header").boundingBox();
    const tracking = await tabs.boundingBox();
    assert.ok(Math.abs(tracking.y - (header.y + header.height)) <= 1);
    const trackingTitle = await page.locator(".tracking-title").boundingBox();
    assert.ok(trackingTitle.y - (header.y + header.height) >= 7 && trackingTitle.y - (header.y + header.height) <= 9);
    const strengthTabs = await page.locator('#strength [data-workspace-nav]').boundingBox();
    assert.ok(Math.abs(strengthTabs.y - (tracking.y + tracking.height)) <= 1);
    const dropdown = await page.locator("#mobileTrackingSelect").boundingBox();
    assert.ok(strengthTabs.y - (dropdown.y + dropdown.height) >= 4);
    assert.equal(await page.evaluate(() => {
      const dropdown = document.getElementById("mobileTrackingSelect").getBoundingClientRect();
      const tabs = document.querySelector('#strength [data-workspace-nav]').getBoundingClientRect();
      const element = document.elementFromPoint(dropdown.x + dropdown.width / 2, (dropdown.bottom + tabs.top) / 2);
      return element?.closest("#mobileTrackingTabs")?.id || "";
    }), "mobileTrackingTabs");
    await page.locator("#mobileTrackingSelect").selectOption("body");
    const measurementTabs = await page.locator("#measurementTabs").boundingBox();
    const measurementSubtabs = await page.locator('#body [data-workspace-nav]').boundingBox();
    assert.ok(measurementTabs.y < measurementSubtabs.y);
    assert.ok(Math.abs(measurementSubtabs.y - (measurementTabs.y + measurementTabs.height)) <= 1);
    await page.locator("#mobileTrackingSelect").selectOption("nutrition");
    assert.equal(await page.locator("#nutrition").isVisible(), true);
    assert.equal(await page.locator('#nutrition [data-workspace-nav]').getByRole("button", { name: "Logger" }).isVisible(), true);
    await page.locator("#mobileTrackingSelect").selectOption("steps");
    assert.equal(await page.locator("#steps").isVisible(), true);
    assert.equal(await page.locator('#steps [data-workspace-nav]').getByRole("button", { name: "Logger" }).isVisible(), true);
    await page.locator('[data-mobile-page="home"]').click();
    assert.equal(await page.locator("#overview").isVisible(), true);
    assert.equal(await tabs.isVisible(), false);
    await page.locator('[data-mobile-page="tracking"]').click();
    assert.equal(await page.locator("#steps").isVisible(), true);
  } finally {
    await context.close();
  }
});

test("sticky tracking rows clear each other at reduced display scale", async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  try {
    await page.goto(origin);
    await page.evaluate(() => applyScale(80));
    await page.locator('[data-mobile-page="tracking"]').click();
    await page.locator("#strength").evaluate((element) => { element.style.minHeight = "1800px"; });
    await page.evaluate(() => window.scrollTo(0, 500));
    await page.waitForFunction(() => {
      const tabs = document.getElementById("mobileTrackingTabs").getBoundingClientRect();
      const sub = document.querySelector('#strength [data-workspace-nav]').getBoundingClientRect();
      return Math.abs(sub.y - tabs.bottom) <= 1;
    });
    assert.equal(await page.evaluate(() => {
      const dropdown = document.getElementById("mobileTrackingSelect").getBoundingClientRect();
      const tabs = document.querySelector('#strength [data-workspace-nav]').getBoundingClientRect();
      const element = document.elementFromPoint(dropdown.x + dropdown.width / 2, (dropdown.bottom + tabs.top) / 2);
      return element?.closest("#mobileTrackingTabs")?.id || "";
    }), "mobileTrackingTabs");
    const actionBottom = await page.locator(".workout-actions").evaluate((element) => element.getBoundingClientRect().bottom);
    const navTop = await page.locator("#mobileNav").evaluate((element) => element.getBoundingClientRect().top);
    assert.ok(Math.abs(actionBottom - navTop) <= 1);
    const saveBottom = await page.locator("#saveWorkout").evaluate((element) => element.getBoundingClientRect().bottom);
    const navButtonTop = await page.locator("#mobileNav button").first().evaluate((element) => element.getBoundingClientRect().top);
    assert.ok(navButtonTop - saveBottom >= 10 && navButtonTop - saveBottom <= 14);
    await page.locator("#mobileTrackingSelect").selectOption("body");
    await page.locator("#body").evaluate((element) => { element.style.minHeight = "1800px"; });
    await page.evaluate(() => window.scrollTo(0, 500));
    await page.waitForFunction(() => {
      const tabs = document.getElementById("mobileTrackingTabs").getBoundingClientRect();
      const measurements = document.getElementById("measurementTabs").getBoundingClientRect();
      const sub = document.querySelector('#body [data-workspace-nav]').getBoundingClientRect();
      return Math.abs(measurements.y - tabs.bottom) <= 1 && Math.abs(sub.y - measurements.bottom) <= 1;
    });
  } finally { await context.close(); }
});

test("nutrition and steps have separate loggers and histories without overwriting each other", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  try {
    await page.goto(origin);
    await openTrackerTab(page, "nutrition");
    await page.locator("#nutritionDayMode").selectOption("manual");
    await page.locator('[data-nutrition-day="calories"]').fill("2000");
    await page.locator("#nutritionDayForm button[type=submit]").click();
    await openTrackerTab(page, "steps");
    await page.locator("#nutritionDaySteps").fill("8000");
    await page.locator("#stepsDayNote").fill("Walk");
    await page.locator("#stepsDayForm button[type=submit]").click();
    await openTrackerTab(page, "nutrition");
    await page.locator('[data-nutrition-day="calories"]').fill("2100");
    await page.locator("#nutritionDayForm button[type=submit]").click();
    await openTrackerTab(page, "steps");
    await page.locator("#nutritionDaySteps").fill("9000");
    await page.locator("#stepsDayForm button[type=submit]").click();
    const row = await page.evaluate(() => data.nutrition.daily.find((item) => item.date === today()));
    assert.equal(row.totals.calories, 2100);
    assert.equal(row.steps, 9000);
    assert.equal(row.stepsNote, "Walk");
    const yesterday = await page.evaluate(() => { const date = new Date(); date.setDate(date.getDate() - 1); return date.toLocaleDateString("en-CA"); });
    await page.locator("#stepsDayDate").fill(yesterday);
    await page.locator("#nutritionDaySteps").fill("4000");
    await page.locator("#stepsDayNote").fill("");
    await page.locator("#stepsDayForm button[type=submit]").click();
    await page.locator('[data-workspace="steps"][data-view="history"]').click();
    assert.equal(await page.locator("#stepsHistory tr").count(), 2);
    assert.match(await page.locator("#stepsHistory tr").first().textContent(), /9,000.*Manual.*Walk/);
    await openTrackerTab(page, "nutrition");
    await page.locator('[data-workspace="nutrition"][data-view="history"]').click();
    assert.equal(await page.locator("#nutritionHistory tr").count(), 1);
    assert.equal(await page.locator("#nutritionHistory").locator("..").locator("thead th").count(), 9);
    assert.match(await page.locator("#nutritionHistory tr").textContent(), /2,100 kcal/);
    assert.doesNotMatch(await page.locator("#nutritionHistory tr").textContent(), /9,000|Walk/);
  } finally { await context.close(); }
});

test("history deletion confirms each record and preserves separate trackers on the same day", async () => {
  for (const width of [390, 1280]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    try {
      await page.goto(origin);
      await page.evaluate(() => {
        data.sessions = [
          { date: "2026-12-24", day: "Thursday", exercise: "Bench Press", sets: [[20, 8]] },
          { date: "2026-12-24", day: "Thursday", exercise: "Squat", sets: [[40, 8]] },
        ];
        data.body = [{ date: "2026-12-24", weight: 140, navel: 80 }];
        data.muscleMeasurements = [{ date: "2026-12-24", chest: 100 }];
        data.nutrition.daily = [{ date: "2026-12-24", mode: "manual", totals: { calories: 2000 }, note: "Dinner", steps: 0, stepsSource: "manual", stepsNote: "Walk" }];
        render();
      });
      const remove = async (button, accept) => {
        page.once("dialog", async (dialog) => {
          assert.equal(dialog.type(), "confirm");
          assert.match(dialog.message(), /cannot be undone/);
          if (accept) await dialog.accept(); else await dialog.dismiss();
        });
        await button.click();
      };
      const history = async (tab) => {
        await openTrackerTab(page, tab);
        await page.locator(`[data-workspace="${tab}"][data-view="history"]`).click();
      };
      await history("strength");
      const bench = page.locator("#history tr").filter({ hasText: "Bench Press" });
      await remove(bench.getByRole("button", { name: /Delete/ }), false);
      assert.equal(await bench.count(), 1);
      await remove(bench.getByRole("button", { name: /Delete/ }), true);
      assert.equal(await bench.count(), 0);
      assert.equal(await page.locator("#history tr").count(), 1);
      await history("body");
      await remove(page.locator("#bodyRows button"), true);
      assert.equal(await page.locator("#bodyRows tr").count(), 0);
      await page.locator('[data-measurement-tab="muscleMeasurements"]').click();
      await remove(page.locator("#muscleRows button"), true);
      assert.equal(await page.locator("#muscleRows tr").count(), 0);
      await history("nutrition");
      await remove(page.locator("#nutritionHistory button"), true);
      assert.equal(await page.locator("#nutritionHistory tr").count(), 0);
      assert.deepEqual(await page.evaluate(() => data.nutrition.daily[0]), { date: "2026-12-24", mode: "manual", steps: 0, stepsSource: "manual", stepsNote: "Walk" });
      await history("steps");
      assert.equal(await page.locator("#stepsHistory tr").count(), 1);
      await remove(page.locator("#stepsHistory button"), true);
      assert.equal(await page.locator("#stepsHistory tr").count(), 0);
      assert.deepEqual(await page.evaluate(() => data.nutrition.daily[0]), { date: "2026-12-24", mode: "manual", stepsSource: "manual" });
      await page.reload();
      assert.deepEqual(await page.evaluate(() => ({
        sessions: data.sessions.map((session) => session.exercise), body: data.body, muscle: data.muscleMeasurements,
        steps: data.nutrition.daily[0].steps,
      })), { sessions: ["Squat"], body: [], muscle: [], steps: undefined });
    } finally { await context.close(); }
  }
});

test("overview shows the actual short phase change and marks only fully logged scheduled workouts", async () => {
  for (const width of [390, 1280]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    try {
      await page.clock.setFixedTime(new Date("2026-12-25T12:00:00Z"));
      await page.goto(origin);
      await page.evaluate(() => {
        data.routine = [{ day: "Friday", title: "Friday – Upper A", exercises: [{ name: "Bench Press", sets: 2 }, { name: "Squat", sets: 1 }] },
          { day: "Saturday", title: "Saturday – Lower A", exercises: [{ name: "Squat", sets: 1 }] }];
        data.routineSplit = "custom"; data.routineWeeks = {};
        const phases = milestoneGroups.find((group) => group.type === "diet").items;
        if (!phases.some(([key]) => key === "startedSecondMaintenance")) phases.push(["startedSecondMaintenance", "Second Maintenance Phase", "maintenance"]);
        data.milestones = { startedSecondMaintenance: "2026-12-24" }; data.milestoneEndDates = {};
        data.body = [{ date: "2026-12-20", weight: 139.9 }, { date: "2026-12-21", weight: 139.7 },
          { date: "2026-12-22", weight: 139.8 }, { date: "2026-12-23", weight: 139.7 },
          { date: "2026-12-24", weight: 139.4 }, { date: "2026-12-25", weight: 139.6 }];
        data.sessions = [];
        renderOverview();
      });
      assert.equal(await page.locator("#overviewWorkout .overview-stat-heading small").textContent(), "Schedule");
      assert.equal(await page.locator("#overviewWorkoutStatus").textContent(), "Upper A");
      assert.equal(await page.locator("#overviewWeeklyWeightChange").textContent(), "+0.2 lb");
      assert.equal(await page.locator(width === 390 ? "#overviewWeeklyMobileLabel" : "#overviewWeeklyDesktopLabel").textContent(), "Weight Change");
      assert.equal(await page.locator("#overviewWeightPeriod").textContent(), "1 day · Current phase");
      assert.match(await page.locator(".weekly-insight.phase").textContent(), /\+0.2 lb across 1 day/);
      assert.doesNotMatch(await page.locator(".weekly-insight.phase").textContent(), /1.4|lb\/week/);
      await page.evaluate(() => {
        data.sessions = [{ date: "2026-12-25", day: "Friday", exercise: "Bench Press", sets: [[20, 8], [20, 8]], done: [true, true] },
          { date: "2026-12-25", day: "Friday", exercise: "Squat", sets: [[40, 8]], done: [false] }];
        renderOverview();
      });
      assert.equal(await page.locator("#overviewWorkoutStatus").textContent(), "Upper A");
      await page.evaluate(() => { data.sessions[1].done = [true]; renderOverview(); });
      assert.equal(await page.locator("#overviewWorkoutStatus").textContent(), "✓ Today's workout completed");
      assert.equal(await page.locator("#overviewWorkout").getAttribute("data-complete"), "true");
      await page.evaluate(() => { data.body.push({ date: "2026-12-31", weight: 138 }); renderOverview(); });
      assert.equal(await page.locator("#overviewWeeklyWeightChange").textContent(), "+0.2 lb");
      if (width === 390) {
        await openTrackerTab(page, "strength");
        await page.locator('[data-workspace="strength"][data-view="insights"]').click();
        const select = page.locator(".analytics-tabs .native-menu-select");
        assert.ok(await select.evaluate((element) => {
          const nav = element.parentElement, summary = document.getElementById("analyticsSummary");
          const dropdown = element.getBoundingClientRect(), stats = summary.getBoundingClientRect();
          return dropdown.top - stats.bottom >= 18 && nav.getBoundingClientRect().bottom - dropdown.bottom >= 8 &&
            dropdown.left - stats.left >= 8 && stats.right - dropdown.right >= 8;
        }));
      }
    } finally { await context.close(); }
  }
});

test("overview and meal plans show the current phase and day with appropriate text sizes", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  try {
    await page.addInitScript((backup) => {
      const date = new Date();
      backup.milestones = { startedSecondMaintenance: date.toLocaleDateString("en-CA") };
      backup.milestoneEndDates = {};
      localStorage.setItem("fitness-tracker-v1", JSON.stringify(backup));
    }, JSON.parse(fs.readFileSync(path.join(__dirname, "vantage-backup.json"), "utf8")));
    await page.goto(origin);
    assert.equal(await page.locator("#overview > :first-child h1").getAttribute("id"), "overviewTitle");
    assert.equal(await page.locator("#overviewTitle").textContent(), "Overview");
    assert.equal(await page.locator("#overviewTitle").evaluate((element) => getComputedStyle(element).textAlign), "left");
    assert.equal(await page.locator("#overviewPhase").textContent(), "Second Maintenance Phase");
    const phaseSize = await page.locator("#overviewPhase").evaluate((element) => parseFloat(getComputedStyle(element).fontSize));
    assert.ok(phaseSize > 15 && phaseSize < 23);
    await page.evaluate(() => {
      milestoneGroups.find((group) => group.type === "diet").items.find(([key]) => key === "startedSecondMaintenance")[1] = "Cut";
      renderOverview();
    });
    assert.equal(await page.locator("#overviewPhase").evaluate((element) => getComputedStyle(element).fontSize), "23px");
    await page.locator("#showMealPlans").click();
    const frame = page.frameLocator("#mealPlansPage");
    const today = await page.evaluate(() => new Date().toLocaleDateString("en-GB", { weekday: "long" }));
    assert.equal(await frame.locator("#meal-page-title").textContent(), `${today}'s Meal Plan`);
    assert.equal(await frame.locator("#meal-page-intro").textContent(), "Second Maintenance Plan");
    assert.equal(await frame.locator("#meal-page-intro").evaluate((element) => getComputedStyle(element).color), "rgb(163, 163, 163)");
    assert.ok(await frame.locator("#meal-page-intro").evaluate((element) => parseFloat(getComputedStyle(element).fontSize) <
      parseFloat(getComputedStyle(document.getElementById("meal-page-title")).fontSize)));
    assert.equal(await frame.locator("#meal-plan-heading").isVisible(), false);
    assert.equal(await frame.locator("#edit-phase-plan").count(), 0);
    assert.equal(await frame.getByRole("button", { name: "Edit This Phase’s Plan" }).count(), 0);
    const anotherDay = today === "Monday" ? "Tuesday" : "Monday";
    await frame.getByRole("button", { name: anotherDay }).click();
    assert.equal(await frame.locator("#meal-page-title").textContent(), `${anotherDay}'s Meal Plan`);
    assert.equal(await frame.locator("#meal-page-intro").textContent(), "Second Maintenance Plan");
  } finally {
    await context.close();
  }
});

test("graphs scroll through calendar weeks and only project two weeks ahead", async () => {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    try {
      await page.addInitScript((routine) => {
        const date = (offset) => {
          const value = new Date(); value.setDate(value.getDate() + offset);
          return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
        };
        const body = Array.from({ length: 101 }, (_, index) => ({ date: date(index - 100), weight: 160 + index / 100, navel: 80 + index / 100 }));
        const sessions = Array.from({ length: 15 }, (_, index) => ({ date: date(index * 7 - 98), day: "Monday", exercise: "Bench Press", sets: [[50 + index, 8]] }));
        const daily = body.map((row) => ({ date: row.date, mode: "manual", steps: 8000, totals: { calories: 2300 } }));
        localStorage.setItem("fitness-tracker-v1", JSON.stringify({ sessions, body, exercises: [], routine, routineSplit: "upper-lower",
          muscleMeasurements: body.map((row) => ({ date: row.date, shoulders: row.navel })),
          nutrition: { plans: [], phasePlans: {}, daily } }));
      }, routineFixture);
      await page.goto(origin);
      const overview = page.locator("#overviewChartContainer");
      await page.waitForFunction(() => {
        const outer = document.getElementById("overviewChartContainer");
        return outer.scrollWidth > outer.clientWidth && outer.scrollLeft > 0;
      });
      const overviewRange = await overview.evaluate((outer) => {
        const chart = Chart.getChart(outer.querySelector("canvas"));
        return { min: chart.options.scales.x.min, max: chart.options.scales.x.max, width: outer.scrollWidth / outer.clientWidth,
          atEnd: outer.scrollWidth - outer.clientWidth - outer.scrollLeft <= 2 };
      });
      assert.equal(overviewRange.min, 0);
      assert.equal(overviewRange.max, 98);
      assert.ok(Math.abs(overviewRange.width - 98 / 42) < 0.02);
      assert.equal(overviewRange.atEnd, true);
      await overview.focus();
      await overview.press("ArrowLeft");
      await page.waitForFunction(() => {
        const outer = document.getElementById("overviewChartContainer");
        return outer.scrollWidth - outer.clientWidth - outer.scrollLeft > 2;
      });
      await overview.evaluate((outer) => { outer.scrollLeft = 0; });
      await page.waitForFunction(() => {
        const outer = document.getElementById("overviewChartContainer");
        const chart = Chart.getChart(outer.querySelector("canvas"));
        return Number(outer.dataset.chartScrollDate) === new Date(chart.data.labels[0]).getTime();
      });
      await page.evaluate(() => renderOverview());
      await page.waitForFunction(() => document.getElementById("overviewChartContainer").scrollLeft === 0);
      assert.equal(await overview.evaluate((outer) => outer.scrollLeft), 0);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await page.locator('[data-tab="body"]').evaluate((button) => button.click());
      await page.locator('[data-workspace="body"][data-view="insights"]').evaluate((button) => button.click());
      const weight = page.locator("#weightChart").locator("..").locator("..");
      await page.waitForFunction(() => {
        const outer = document.getElementById("weightChart").closest(".chart");
        return outer.scrollWidth > outer.clientWidth && outer.scrollLeft > 0;
      });
      const projection = await weight.evaluate((outer) => {
        const chart = Chart.getChart(outer.querySelector("canvas"));
        const projected = chart.data.datasets.find((dataset) => dataset.label === "Projected").data;
        return { labels: chart.data.labels, projected: projected.map((point) => point.y),
          span: chart.options.scales.x.max, atEnd: outer.scrollWidth - outer.clientWidth - outer.scrollLeft <= 2 };
      });
      assert.equal(projection.span, 114);
      assert.equal(projection.atEnd, true);
      assert.equal((new Date(projection.labels.at(-1)) - new Date(projection.labels[100])) / 86400000, 14);
      assert.equal(projection.projected.filter((value) => value != null).length, 3);
      await page.locator('[data-tab="steps"]').evaluate((button) => button.click());
      await page.locator('[data-workspace="steps"][data-view="insights"]').evaluate((button) => button.click());
      await page.locator("#stepsWindow").selectOption("all");
      const steps = page.locator("#stepsChartContainer");
      await page.waitForFunction(() => {
        const outer = document.getElementById("stepsChartContainer");
        return outer.scrollWidth > outer.clientWidth && outer.scrollLeft > 0;
      });
      assert.equal(await steps.evaluate((outer) => Chart.getChart(outer.querySelector("canvas")).options.scales.x.max), 100);
      await page.locator("#stepsWindow").selectOption("7");
      await page.waitForFunction(() => {
        const outer = document.getElementById("stepsChartContainer");
        return outer.scrollWidth === outer.clientWidth;
      });
      if (viewport.width === 1280) {
        await page.evaluate(() => {
          const labels = Array.from({ length: 1501 }, (_, index) => {
            const date = new Date("2020-01-01T00:00:00Z"); date.setUTCDate(date.getUTCDate() + index);
            return date.toISOString().slice(0, 10);
          });
          chart("stepsChart", labels, [{ label: "Steps", data: labels.map(() => 8000) }]);
        });
        await page.waitForFunction(() => document.getElementById("stepsChartContainer").dataset.chartVirtual === "true");
        assert.equal(await steps.evaluate((outer) => {
          const chart = Chart.getChart(outer.querySelector("canvas"));
          return chart.options.scales.x.max - chart.options.scales.x.min;
        }), 42);
        await steps.evaluate((outer) => { outer.scrollLeft = 0; });
        await page.waitForFunction(() => {
          const chart = Chart.getChart(document.getElementById("stepsChart"));
          return chart.options.scales.x.min === 0;
        });
      }
    } finally {
      await context.close();
    }
  }
});

test("chart tooltips follow visible points at normal and reduced display scales", async () => {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    try {
      await page.addInitScript((routine) => {
        const date = (offset) => {
          const value = new Date(); value.setDate(value.getDate() + offset);
          return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
        };
        const sessions = Array.from({ length: 15 }, (_, index) => ({ date: date(index * 7 - 98), day: "Monday",
          exercise: "Bench Press", sets: [[50 + index, 8]] }));
        localStorage.setItem("fitness-tracker-v1", JSON.stringify({ sessions, body: [], exercises: [], routine, routineSplit: "upper-lower" }));
      }, routineFixture);
      await page.goto(origin);
      const outer = page.locator("#overviewChartContainer");
      await page.waitForFunction(() => {
        const outer = document.getElementById("overviewChartContainer");
        return outer.scrollWidth > outer.clientWidth && outer.scrollLeft > 0;
      });
      for (const [scale, position] of [[100, 1], [80, 0.5], [80, 1]]) {
        await page.evaluate((scale) => applyScale(scale), scale);
        await page.waitForFunction((scale) => getComputedStyle(document.getElementById("trackerPage")).zoom === String(scale / 100), scale);
        await outer.evaluate((element, position) => {
          element.scrollLeft = (element.scrollWidth - element.clientWidth) * position;
          element.scrollIntoView({ block: "center" });
        }, position);
        const point = await outer.evaluate((element) => {
          const chart = Chart.getChart(element.querySelector("canvas")), rect = chart.canvas.getBoundingClientRect();
          const target = element.scrollLeft + element.clientWidth / 2;
          const points = chart.getDatasetMeta(0).data.filter((point) => !point.skip && point.x > element.scrollLeft + 30 &&
            point.x < element.scrollLeft + element.clientWidth - 30);
          const selected = points.reduce((best, point) => !best || Math.abs(point.x - target) < Math.abs(best.x - target) ? point : best, null);
          const index = chart.getDatasetMeta(0).data.indexOf(selected);
          return { index, label: chart.data.labels[index],
            x: rect.left + selected.x * rect.width / chart.width, y: rect.top + selected.y * rect.height / chart.height };
        });
        await page.mouse.move(point.x - 25, point.y - 25);
        await page.waitForTimeout(100);
        await page.mouse.move(point.x, point.y);
        try {
          await page.waitForFunction((index) => {
            const chart = Chart.getChart(document.getElementById("overviewStrengthChart"));
            return chart.tooltip.opacity === 1 && chart.getActiveElements().some((item) => item.index === index);
          }, point.index, { timeout: 3000 });
        } catch (error) {
          const state = await outer.evaluate((element, index) => {
            const chart = Chart.getChart(element.querySelector("canvas")), rect = chart.canvas.getBoundingClientRect();
            const point = chart.getDatasetMeta(0).data[index];
            return { rect: rect.toJSON(), scroll: element.scrollLeft, width: chart.width, height: chart.height,
              opacity: chart.tooltip.opacity, title: chart.tooltip.title, active: chart.getActiveElements().map((item) => item.index),
              last: chart._lastEvent && { x: chart._lastEvent.x, y: chart._lastEvent.y },
              point: { x: point.x, y: point.y, hitRadius: point.options.hitRadius, radius: point.options.radius, skip: point.skip, inRange: point.inRange(chart._lastEvent.x, chart._lastEvent.y) },
              area: chart.chartArea, mode: { mode: chart.options.interaction.mode, intersect: chart.options.interaction.intersect },
              activeAt: chart.getElementsAtEventForMode(chart._lastEvent, "nearest", { intersect: true }, false).map((item) => item.index) };
          }, point.index);
          throw Error(`${error.message}: ${JSON.stringify({ viewport, scale, position, point, state })}`);
        }
        assert.equal(await outer.evaluate((element) => Chart.getChart(element.querySelector("canvas")).tooltip.title[0]),
          await page.evaluate((date) => dateLabel(date), point.label));
      }
    } finally {
      await context.close();
    }
  }
});

test("the Today marker stays fully inside the measurement chart top padding", async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  try {
    await page.goto(origin);
    await page.locator('[data-tab="body"]').evaluate((button) => button.click());
    await page.locator('[data-workspace="body"][data-view="insights"]').evaluate((button) => button.click());
    await page.waitForFunction(() => Chart.getChart(document.getElementById("weightChart"))?.chartArea?.top >= 24);
    for (const id of ["weightChart", "navelChart"]) {
      const marker = await page.evaluate((id) => {
        const chart = Chart.getChart(document.getElementById(id)), context = chart.ctx, fillText = context.fillText;
        const labels = [];
        context.fillText = function (text, x, y, ...rest) {
          if (text === "Today") labels.push({ x, y, baseline: this.textBaseline, font: this.font });
          return fillText.call(this, text, x, y, ...rest);
        };
        try { chart.draw(); } finally { context.fillText = fillText; }
        return { labels, top: chart.chartArea.top, padding: chart.options.layout.padding.top };
      }, id);
      assert.equal(marker.padding, 24);
      assert.equal(marker.labels.length, 1);
      assert.equal(marker.labels[0].baseline, "bottom");
      assert.ok(marker.labels[0].y >= 12 && marker.labels[0].y < marker.top);
    }
  } finally {
    await context.close();
  }
});

test("only text boxes are selectable across the tracker and embedded pages", async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  try {
    await seedRoutine(page);
    await page.goto(origin);
    for (const selector of ["#overviewTitle", "#mobileSettings", "#mobileNav button", "#mobileNav button span"]) {
      assert.equal(await page.locator(selector).first().evaluate((element) => getComputedStyle(element).userSelect), "none");
    }
    await page.locator('[data-mobile-page="tracking"]').click();
    assert.equal(await page.locator("#sessionDate").evaluate((element) => getComputedStyle(element).userSelect), "text");
    assert.equal(await page.locator("#day").evaluate((element) => getComputedStyle(element).userSelect), "none");
    assert.equal(await page.locator('[data-workout-done]').first().evaluate((element) => getComputedStyle(element).userSelect), "none");
    await page.locator('[data-mobile-page="routine"]').click();
    const routine = page.frameLocator("#routinePage");
    await routine.locator("#routineTitle").waitFor();
    assert.equal(await routine.locator("#routineTitle").evaluate((element) => getComputedStyle(element).userSelect), "none");
    assert.equal(await routine.locator("#editRoutine").evaluate((element) => getComputedStyle(element).userSelect), "none");
    assert.equal(await routine.locator("#routineViewWeek").evaluate((element) => getComputedStyle(element).userSelect), "text");
    await page.locator('[data-mobile-page="meals"]').click();
    const meals = page.frameLocator("#mealPlansPage");
    await meals.locator("#create-diet-phase").waitFor();
    assert.equal(await meals.locator("#meal-empty").evaluate((element) => getComputedStyle(element).userSelect), "none");
    assert.equal(await meals.locator("#create-diet-phase").evaluate((element) => getComputedStyle(element).userSelect), "none");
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
    await routine.locator("#routine-week-days button").first().waitFor();
    assert.equal(await routine.locator("#routine-week-days button").count(), 7);
    assert.equal(await routine.locator("nav #tab-volume").count(), 0);
    assert.equal(await routine.locator("#tab-volume").isVisible(), true);
    assert.equal(await routine.locator("#routineTitle").textContent(), "Routine");
    await routine.locator("#tab-volume").click();
    assert.equal(await routine.locator("#routineTitle").textContent(), "Routine");
    assert.equal(await routine.locator("#weekly-volume").isVisible(), true);
    await page.locator('[data-mobile-page="meals"]').click();
    const meals = page.frameLocator("#mealPlansPage");
    await meals.locator("#meal-plan-days button").first().waitFor();
    assert.equal(await meals.locator("#meal-plan-days button").count(), 7);
    const days = await meals.locator("#meal-plan-days").boundingBox();
    const phases = await meals.locator("#phase-buttons").boundingBox();
    assert.ok(phases.y >= days.y + days.height);
    const edit = await meals.locator("#edit-diets").boundingBox();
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
    const sliderBefore = await page.locator("#settingsScale").boundingBox();
    assert.equal(await page.evaluate(() => document.documentElement.style.zoom), "1");
    assert.equal(await page.locator("#trackerPage").evaluate((element) => element.style.zoom), "0.8");
    assert.equal(await page.locator("#settingsScaleValue").textContent(), "80%");
    assert.deepEqual(await page.locator(".mobile-header").boundingBox(), headerBefore);
    assert.deepEqual(await page.locator("#mobileNav").boundingBox(), navBefore);
    await page.locator("#settingsScale").evaluate((input) => { input.value = "110"; input.dispatchEvent(new Event("input", { bubbles: true })); });
    assert.equal(await page.locator("#settingsScaleValue").textContent(), "110%");
    assert.deepEqual(await page.locator("#settingsScale").boundingBox(), sliderBefore);
    assert.equal(await page.locator("#settingsScale").evaluate((input) => input.style.getPropertyValue("--scale-progress")), "100%");
    await page.locator("#settingsScale").evaluate((input) => { input.value = "70"; input.dispatchEvent(new Event("input", { bubbles: true })); });
    assert.equal(await page.locator("#settingsScale").evaluate((input) => input.style.getPropertyValue("--scale-progress")), "0%");
    assert.deepEqual(await page.locator("#settingsScale").boundingBox(), sliderBefore);
    await page.locator("#settingsScale").evaluate((input) => { input.value = "80"; input.dispatchEvent(new Event("input", { bubbles: true })); });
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
    assert.match(file.suggestedFilename(), /^vantage-backup-\d{4}-\d{2}-\d{2}\.json$/);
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
    assert.match(await page.evaluate(() => window.pickerOptions.suggestedName), /^vantage-backup-\d{4}-\d{2}-\d{2}\.json$/);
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
    assert.match((await download).suggestedFilename(), /^vantage-backup-\d{4}-\d{2}-\d{2}\.json$/);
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
      Object.defineProperty(navigator, "canShare", { configurable: true, value: ({ files }) => /^vantage-backup-\d{4}-\d{2}-\d{2}\.json$/.test(files[0].name) });
      Object.defineProperty(navigator, "share", { configurable: true, value: async ({ files }) => {
        window.sharedBackup = { name: files[0].name, content: await files[0].text() };
      } });
    });
    await page.getByRole("button", { name: "Export Data" }).click();
    await page.waitForFunction(() => window.sharedBackup);
    assert.match(await page.evaluate(() => window.sharedBackup.name), /^vantage-backup-\d{4}-\d{2}-\d{2}\.json$/);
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
    assert.match(await page.evaluate(() => window.nativeBackup.filename), /^vantage-backup-\d{4}-\d{2}-\d{2}\.json$/);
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
    await mealFrame.locator("#edit-diets").waitFor({ state: "visible" });
    assert.equal(await mealFrame.locator("#edit-diets").isVisible(), true);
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
    await page.locator("#showMealPlansEditor").click();
    await page.locator("#nutritionPhase").selectOption(key);
    await page.locator("#nutritionPlanName").fill("My Plan");
    await page.locator('[data-meal-name]').fill("Breakfast");
    await page.locator('[data-meal-time]').fill("8:30 AM");
    await page.locator('[data-meal-ingredient-name]').fill("Custom ingredients");
    await page.locator('[data-meal-ingredient-amount]').fill("100");
    await page.locator('[data-meal-metric="calories"]').fill("500");
    await page.locator('[data-meal-target="calories"]').fill("2000");
    assert.equal(await page.locator("#nutritionPlanSteps").count(), 0);
    await page.locator("#nutritionPlanSave").click();
    const plan = await page.evaluate(() => JSON.parse(localStorage.getItem("fitness-tracker-v1")).nutrition.plans[0]);
    assert.equal(plan.name, "My Plan");
    assert.equal(plan.days.Monday.items[0].time, "8:30 AM");
    assert.equal(plan.scheduleMode, "scheduled");
    assert.equal(plan.days.Monday.items[0].ingredientRows[0].name, "Custom ingredients");
    assert.equal(plan.days.Monday.items[0].ingredientRows[0].amount, 100);
    assert.equal(plan.days.Monday.targets.calories, 2000);
    assert.equal(plan.days.Monday.steps, undefined);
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
    await page.frameLocator("#routinePage").locator('#routine-week-days [data-weekday="Saturday"]').click();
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
    await page.frameLocator("#routinePage").locator('#routine-week-days [data-weekday="Monday"]').click();
    await page.frameLocator("#routinePage").getByRole("heading", { name: "Bench Press" }).waitFor();
  } finally {
    await context.close();
  }
});

test("routine and diet editors place back above their keyboard-accessible tabs", async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  try {
    await seedRoutine(page);
    await page.goto(origin);
    await page.locator('[data-mobile-page="routine"]').click();
    await page.frameLocator("#routinePage").locator("#editRoutine").click();
    assert.deepEqual(await page.locator("#routineEditor [role=tab]").allTextContents(), ["Edit Routine", "Restructure Week"]);
    assert.equal(await page.locator("#routineSettingsPanel").isVisible(), true);
    assert.equal(await page.locator("#routineWeekPanel").isVisible(), false);
    const routineBack = await page.locator("#closeRoutineEditor").boundingBox();
    const routineTabs = await page.locator("#routineEditor [role=tablist]").boundingBox();
    assert.ok(routineTabs.y >= routineBack.y + routineBack.height);
    assert.equal(await page.locator("#closeRoutineEditor svg").getAttribute("aria-hidden"), "true");
    assert.equal(await page.getByRole("button", { name: "Back to Routine" }).count(), 1);
    await page.getByRole("tab", { name: "Restructure Week" }).click();
    assert.equal(await page.locator("#routineSettingsPanel").isVisible(), false);
    assert.equal(await page.locator("#routineWeekPanel").isVisible(), true);
    assert.equal(await page.locator("#showRoutineWeek").getAttribute("aria-selected"), "true");
    await page.locator("#showRoutineWeek").press("ArrowLeft");
    assert.equal(await page.locator("#routineSettingsPanel").isVisible(), true);
    assert.equal(await page.locator("#showRoutineSettings").getAttribute("tabindex"), "0");
    await page.locator("#closeRoutineEditor").click();
    assert.equal(await page.locator("#routinePage").isVisible(), true);

    await page.locator('[data-mobile-page="meals"]').click();
    await page.frameLocator("#mealPlansPage").locator("#create-diet-phase").click();
    assert.deepEqual(await page.locator("#mealEditor [role=tab]").allTextContents(), ["Edit Diet Phases", "Edit Ingredients", "Edit Meal Plans", "Maintenance History"]);
    assert.equal(await page.locator("#nutritionPlansPanel").isVisible(), false);
    assert.equal(await page.locator("#dietPhasesPanel").isVisible(), true);
    const mealBack = await page.locator("#closeMealEditor").boundingBox();
    const mealTabs = await page.locator("#mealEditor [role=tablist]").boundingBox();
    assert.ok(mealTabs.y >= mealBack.y + mealBack.height);
    assert.equal(await page.locator("#closeMealEditor svg").getAttribute("aria-hidden"), "true");
    assert.equal(await page.getByRole("button", { name: "Back to Diets" }).count(), 1);
    await page.locator("#manageDietPhases").press("ArrowLeft");
    assert.equal(await page.locator("#maintenanceHistoryPanel").isVisible(), true);
    assert.equal(await page.locator("#dietPhasesPanel").isVisible(), false);
    assert.equal(await page.locator("#showMaintenanceHistory").getAttribute("aria-selected"), "true");
    await page.locator("#closeMealEditor").click();
    assert.equal(await page.locator("#mealPlansPage").isVisible(), true);
  } finally {
    await context.close();
  }
});

test("Diets opens the four alphabetical editor tabs directly and repeatedly", async () => {
  for (const width of [390, 1280]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    try {
      await page.addInitScript((backup) => {
        localStorage.setItem("fitness-tracker-v1", JSON.stringify(backup));
      }, JSON.parse(fs.readFileSync(path.join(__dirname, "vantage-backup.json"), "utf8")));
      await page.goto(origin);
      await page.locator(width === 390 ? '[data-mobile-page="meals"]' : "#showMealPlans").click();
      const frame = page.frameLocator("#mealPlansPage");
      assert.equal(await frame.locator("#edit-diets").textContent(), "Edit Diets");
      assert.equal(await frame.locator("#manage-native").count(), 0);
      for (let index = 0; index < 2; index++) {
        await openDietsManage(page, "manage-diet-phases");
        assert.equal(await page.locator("#dietPhasesPanel").isVisible(), true);
        await page.locator("#closeMealEditor").click();
        assert.equal(await frame.locator("#edit-diets").isVisible(), true);
      }
      assert.deepEqual(await page.locator("#mealEditor [role=tab]").allTextContents(), ["Edit Diet Phases", "Edit Ingredients", "Edit Meal Plans", "Maintenance History"]);
    } finally { await context.close(); }
  }
});

test("automatic backup replaces the same file after subsequent changes", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  try {
    await page.goto(origin);
    await page.locator("#showSettings").click();
    await page.evaluate(() => {
      window.backupWrites = [];
      window.backupNames = [];
      window.backupRemoved = [];
      window.backupEntries = [backupName(fitnessDateOffset(today(), -31)), backupName(fitnessDateOffset(today(), -30)), "personal.json"];
      window.automaticBackupStore = async (handle) => {
        if (handle === undefined) return window.testAutoHandle;
        if (handle === null) delete window.testAutoHandle; else window.testAutoHandle = handle;
      };
      window.showDirectoryPicker = async () => ({
        kind: "directory", name: "Backups", queryPermission: async () => "granted",
        getFileHandle: async (name) => { window.backupNames.push(name); return { name, createWritable: async () => ({ write: async (content) => window.backupWrites.push(content), close: async () => {}, abort: async () => {} }) }; },
        values: async function* () { for (const name of window.backupEntries) yield { kind: "file", name }; },
        removeEntry: async (name) => window.backupRemoved.push(name),
      });
    });
    await page.locator("#autoBackupChoose").click();
    await page.waitForFunction(() => window.backupWrites.length === 1);
    assert.deepEqual(await page.evaluate(() => window.backupRemoved), [await page.evaluate(() => backupName(fitnessDateOffset(today(), -31)))]);
    assert.equal(await page.evaluate(() => window.backupNames[0]), await page.evaluate(() => backupName()));
    await page.evaluate(() => { data.body.push({ date: today(), weight: 150 }); save(); });
    await page.waitForFunction(() => window.backupWrites.length === 2);
    assert.equal(await page.evaluate(() => JSON.parse(window.backupWrites.at(-1)).body.at(-1).weight), 150);
    assert.equal(await page.locator("#autoBackupDisable").isVisible(), true);
    await page.locator("#autoBackupDisable").click();
    assert.equal(await page.locator("#autoBackupDisable").isVisible(), false);
    await page.evaluate(() => { data.body.push({ date: "2026-01-01", weight: 151 }); save(); });
    await page.waitForTimeout(650);
    assert.equal(await page.evaluate(() => window.backupWrites.length), 2);
  } finally { await context.close(); }
});

test("Android step tracking merges counts without overwriting manually saved steps", async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  try {
    await page.addInitScript(() => {
      window.nativeSteps = { enabled: true, days: {} };
      window.Capacitor = { isNativePlatform: () => true, Plugins: { VantageSteps: {
        status: async () => ({ supported: true, permission: true, enabled: window.nativeSteps.enabled, days: window.nativeSteps.days }),
        enable: async () => { window.nativeSteps.enabled = true; },
        disable: async () => { window.nativeSteps.enabled = false; },
      } } };
    });
    await page.goto(origin);
    await page.evaluate(() => { window.nativeSteps.days[today()] = 7000; return syncAutomaticSteps(); });
    assert.equal(await page.evaluate(() => data.nutrition.daily.find((row) => row.date === today()).steps), 7000);
    assert.equal(await page.evaluate(() => data.nutrition.daily.find((row) => row.date === today()).stepsSource), "automatic");
    await page.locator('[data-mobile-page="tracking"]').click();
    await page.locator("#mobileTrackingSelect").selectOption("steps");
    await page.locator("#nutritionDaySteps").fill("9999");
    await page.locator("#stepsDayForm button[type=submit]").click();
    await page.evaluate(() => { window.nativeSteps.days[today()] = 8000; return syncAutomaticSteps(); });
    assert.equal(await page.evaluate(() => data.nutrition.daily.find((row) => row.date === today()).steps), 9999);
    assert.equal(await page.evaluate(() => data.nutrition.daily.find((row) => row.date === today()).stepsSource), "manual");
  } finally { await context.close(); }
});

test("daily step goal notifications fire once and only when the goal is reached", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  try {
    await page.goto(origin);
    await page.evaluate(() => {
      window.goalNotifications = [];
      class TestNotification {
        static permission = "granted";
        constructor(title, options) { window.goalNotifications.push({ title, options }); }
      }
      Object.defineProperty(window, "Notification", { configurable: true, value: TestNotification });
      const date = today(), weekday = nutritionDayForDate(date);
      milestoneGroupsForData([
        { title: "Achievements", type: "achievement", items: [] },
        { title: "Training", type: "training", items: [] },
        { title: "Diet", type: "diet", items: [["goalPhase", "Goal Phase", "maintenance"]] },
      ]);
      data.milestones = { goalPhase: date };
      data.nutrition.stepGoal = 8000;
    });
    await openTrackerTab(page, "steps");
    await page.locator("#nutritionDaySteps").fill("7999");
    await page.locator("#stepsDayForm button[type=submit]").click();
    assert.equal(await page.evaluate(() => window.goalNotifications.length), 0);
    await page.locator("#nutritionDaySteps").fill("8000");
    await page.locator("#stepsDayForm button[type=submit]").click();
    await page.waitForFunction(() => window.goalNotifications.length === 1);
    assert.equal(await page.evaluate(() => window.goalNotifications[0].title), "Daily step goal reached!");
    assert.match(await page.evaluate(() => window.goalNotifications[0].options.body), /8,000 steps.*8,000/);
    await page.locator("#nutritionDaySteps").fill("8500");
    await page.locator("#stepsDayForm button[type=submit]").click();
    assert.equal(await page.evaluate(() => window.goalNotifications.length), 1);
  } finally { await context.close(); }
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
    await page.locator('.overview-shortcuts [data-jump-tab="strength"]').evaluate((button) => button.click());
    assert.equal(await page.locator("#day").isVisible(), false);
    assert.equal(await page.locator("#workoutDateLabel").isVisible(), false);
    assert.equal(await page.getByRole("button", { name: "Create Routine" }).evaluate((button) => getComputedStyle(button).backgroundColor), "rgb(36, 36, 36)");
    const createBounds = await page.locator("#createWorkoutRoutine").boundingBox();
    const controlsBounds = await page.locator(".workout-controls").boundingBox();
    assert.ok(Math.abs(createBounds.x + createBounds.width / 2 - (controlsBounds.x + controlsBounds.width / 2)) <= 1);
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
    await page.locator('.overview-shortcuts [data-jump-tab="strength"]').evaluate((button) => button.click());
    assert.equal(await page.locator("#day").isVisible(), true);
    assert.equal(await page.locator("#workoutDateLabel").isVisible(), true);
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
    await page.locator('.overview-shortcuts [data-jump-tab="strength"]').evaluate((button) => button.click());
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
    await page.locator('.overview-shortcuts [data-jump-tab="strength"]').evaluate((button) => button.click());
    await page.locator("#sessionDate").fill("2026-12-08");
    await page.locator("#day").selectOption("Tuesday::upper-a");
    assert.equal(await page.locator("#workoutRows tr").first().locator("input").first().inputValue(), "");
    await page.locator("#sessionDate").fill("2026-12-07");
    assert.equal(await page.locator("#day option").count(), 4);
    await page.locator("#day").selectOption("Tuesday::upper-a");
    assert.equal(await page.locator("#workoutRows tr").first().locator("input").first().inputValue(), "55");
    await page.reload();
    await page.locator('.overview-shortcuts [data-jump-tab="strength"]').evaluate((button) => button.click());
    await page.locator("#sessionDate").fill("2026-12-08");
    assert.deepEqual(await page.locator("#day option").allTextContents(), [
      "Tuesday · Lower A", "Tuesday · Upper A", "Thursday · Upper B", "Friday · Lower B",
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
    assert.equal(await frame.locator("#edit-diets").isVisible(), true);
    assert.equal(await frame.locator("#meal-plan-days").isVisible(), false);
    assert.equal(await frame.locator("#meal-page-title").isVisible(), false);
    assert.equal(await frame.locator("#meal-page-intro").isVisible(), false);
    await frame.locator("#create-diet-phase").click();
    assert.equal(await page.locator("#mealEditor").isVisible(), true);
    assert.equal(await page.locator("#nutritionPlanForm").isVisible(), false);
    assert.match(await page.locator("#nutritionPhaseRequired").textContent(), /Create a diet phase/);
    assert.equal(await page.locator("#dietPhasesPanel").isVisible(), true);
    assert.equal(await page.locator("#nutritionPlansPanel").isVisible(), false);
    await page.locator("#showMealPlansEditor").click();
    const actionBounds = await page.locator("#closeMealEditor").boundingBox();
    const editorPhaseBounds = await page.locator(".nutrition-phase-controls").boundingBox();
    assert.ok(editorPhaseBounds.y - (actionBounds.y + actionBounds.height) >= 16);
    await page.locator("#createDietPhase").click();
    await page.locator("#dietPhaseName").fill("Steps Phase");
    await page.locator("#dietPhaseAddForm button[type=submit]").click();
    assert.equal(await page.locator("#nutritionPlanForm").isVisible(), false);
    await page.locator("#showMealPlansEditor").click();
    assert.equal(await page.locator("#nutritionPlanForm").isVisible(), true);
    const savedActionBounds = await page.locator("#closeMealEditor").boundingBox();
    const savedPhaseBounds = await page.locator(".nutrition-phase-controls").boundingBox();
    assert.ok(savedPhaseBounds.y - (savedActionBounds.y + savedActionBounds.height) >= 16);
    assert.equal(await page.locator("#overviewStepsPanel").isVisible(), false);
    await page.locator("#closeMealEditor").click();
    assert.equal(await frame.getByRole("button", { name: "Edit Diets" }).isVisible(), true);
    assert.equal(await frame.locator("#meal-plan-days").isVisible(), false);
    await openDietsManage(page, "edit-meal-plans");
    await page.locator("#manageDietPhases").click();
    const phase = page.locator("#dietPhaseList .milestone").first();
    await phase.locator(".milestone-summary").click();
    await phase.locator('input[type="date"]').first().fill(await page.locator("#nutritionDayDate").inputValue());
    await phase.locator('button[type="submit"]').click();
    await page.locator("#showMealPlansEditor").click();
    await page.locator("#nutritionPlanName").fill("Steps Plan");
    await page.locator('[data-meal-name]').fill("Breakfast");
    await page.locator("#nutritionCopyDay").click();
    await page.locator("#nutritionPlanSave").click();
    await page.locator("#closeMealEditor").click();
    await frame.locator("#meal-plan-days").waitFor({ state: "visible" });
    assert.equal(await frame.getByRole("button", { name: "Monday" }).isVisible(), true);
    const editBounds = await frame.locator("#edit-diets").boundingBox();
    const phaseBounds = await frame.locator("#phase-buttons").boundingBox();
    const dayBounds = await frame.locator("#meal-plan-days").boundingBox();
    assert.ok(phaseBounds.y - (editBounds.y + editBounds.height) >= 12);
    assert.ok(phaseBounds.x >= dayBounds.x);
    await page.locator("#showTracker").click();
    await openTrackerTab(page, "nutrition");
    assert.equal(await page.locator('[data-workspace="nutrition"][data-view="plans"]').count(), 0);
    await page.locator("#nutritionDayMode").selectOption("manual");
    await openTrackerTab(page, "steps");
    await page.locator("#stepsGoal").fill("7000");
    await page.locator("#stepsGoalForm button").click();
    await page.locator("#nutritionDaySteps").fill("8000");
    await page.locator("#stepsDayForm button[type=submit]").click();
    await page.locator("#showTracker").click();
    await openTrackerTab(page, "overview");
    assert.equal(await page.locator("#overviewStepsPanel").isVisible(), true);
    assert.equal(await page.locator("#overviewStepsToday").textContent(), "8,000");
    await openTrackerTab(page, "steps");
    await page.locator('[data-workspace="steps"][data-view="insights"]').click();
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
    await page.locator(".weekly-insight.phase button").click();
    assert.equal(await page.locator('[data-workspace="body"][data-view="insights"]').getAttribute("aria-pressed"), "true");
    assert.equal(await page.locator("#weightChart").isVisible(), true);
    await openTrackerTab(page, "overview");
    await page.locator(".weekly-insight.progression button").click();
    assert.equal(await page.locator("#progressiveOverloadPanel").isVisible(), true);
    assert.equal(await page.locator('[data-workspace="strength"][data-view="insights"]').getAttribute("aria-pressed"), "true");
    await page.locator("#showTracker").click();
    await openTrackerTab(page, "overview");
    if (await page.locator("#toggleWeeklyInsights").isVisible()) await page.locator("#toggleWeeklyInsights").click();
    await page.locator(".weekly-insight.records button").click();
    assert.equal(await page.locator("#personalRecordsPanel").isVisible(), true);
    await openTrackerTab(page, "overview");
    await page.evaluate(() => { data.nutrition.daily.push({ date: today(), steps: 1000 }); renderOverview(); });
    await page.locator("#overviewStepsPanel button").click();
    assert.equal(await page.locator('[data-workspace="steps"][data-view="insights"]').getAttribute("aria-pressed"), "true");
    assert.equal(await page.locator("#stepsWindow").isVisible(), true);
  } finally {
    await context.close();
  }
});

test("strength analytics separates overview, comparison, progression and record cards", async () => {
  for (const width of [390, 1280]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    try {
      await seedRoutine(page);
      await page.goto(origin);
      await openTrackerTab(page, "strength");
      await page.evaluate(() => {
        const date = today(), prior = new Date(`${date}T12:00:00Z`);
        prior.setUTCDate(prior.getUTCDate() - 7);
        data.sessions = [
          { date: prior.toISOString().slice(0, 10), day: "Monday", workout: "upper-a", exercise: "Bench Press", sets: [[25, 8], [25, 8], [25, 8]] },
          { date, day: "Monday", workout: "upper-a", exercise: "Bench Press", sets: [[30, 12], [30, 12], [30, 12]] },
        ];
        render();
      });
      await page.locator('[data-workspace="strength"][data-view="insights"]').click();
      assert.equal(await page.locator("#analyticsOverview").isVisible(), true);
      assert.equal(await page.locator("#sessionComparisonPanel").isVisible(), false);
      assert.equal(await page.locator("#personalRecordsPanel").isVisible(), false);
      assert.match(await page.locator("#analyticsSummary").textContent(), /Ready to Progress/);
      const buttonStyle = (selector) => page.locator(selector).evaluate((button) => {
        const style = getComputedStyle(button);
        return [style.backgroundColor, style.borderTopColor, style.borderTopStyle, style.borderTopLeftRadius, style.paddingTop, style.paddingLeft];
      });
      assert.deepEqual(await buttonStyle('#analyticsOverview [data-open-analytics="records"]'), await buttonStyle("#bodyWeeklyToggle"));
      assert.equal((await buttonStyle('[data-analytics-view="overview"]'))[1], "rgb(255, 255, 255)");
      assert.equal((await buttonStyle('[data-chart-range="30"]'))[1], "rgb(255, 255, 255)");
      await page.waitForFunction(() => Chart.getChart(document.getElementById("analyticsStrengthChart"))?.data.datasets.length === 4);
      await page.getByRole("button", { name: "View exercise breakdown" }).click();
      assert.equal(await page.locator("#plateauPanel").isVisible(), true);
      assert.equal(await page.locator('[data-analytics-view="progression"]').getAttribute("aria-pressed"), "true");
      assert.ok((await page.locator("#plateauPanel").boundingBox()).y < 900);
      await selectStrengthAnalytics(page, width, "overview");
      await selectStrengthAnalytics(page, width, "comparison");
      await page.locator("#comparisonWorkout").selectOption("Monday");
      assert.equal(await page.locator("#sessionComparisonPanel").isVisible(), true);
      assert.equal(await page.locator("#analyticsOverview").isVisible(), false);
      assert.equal(await page.locator("#analyticsOverviewHeader").isVisible(), false);
      assert.match(await page.locator("#weeklyComparisonRows").textContent(), /Bench Press/);
      assert.match(await page.locator("#weeklyComparisonRows").textContent(), /25 kg/);
      assert.match(await page.locator("#weeklyComparisonRows").textContent(), /30 kg/);
      assert.match(await page.locator("#weeklyComparisonRows").textContent(), /\+5 kg/);
      assert.equal(await page.locator("#weeklyComparisonRows .comparison-set").count(), 6);
      await selectStrengthAnalytics(page, width, "progression");
      assert.equal(await page.locator("#progressiveOverloadPanel").isVisible(), true);
      assert.equal(await page.locator("#analyticsOverview").isVisible(), false);
      assert.equal(await page.locator("#sessionComparisonPanel").isVisible(), false);
      await page.locator('[data-progression-filter="ready"]').click();
      assert.equal((await buttonStyle('[data-progression-filter="ready"]'))[1], "rgb(255, 255, 255)");
      assert.match(await page.locator("#overloadExercises").textContent(), /Bench Press/);
      assert.match(await page.locator("#overloadExercises").textContent(), /Ready To Progress/);
      await selectStrengthAnalytics(page, width, "records");
      assert.equal(await page.locator("#personalRecordsPanel").isVisible(), true);
      assert.equal(await page.locator("#analyticsOverview").isVisible(), false);
      assert.equal(await page.locator("#analyticsOverviewHeader").isVisible(), false);
      assert.match(await page.locator("#recordRows").textContent(), /Bench Press/);
      assert.match(await page.locator("#recordRows").textContent(), /\+5 kg/);
      await page.locator("#recordRows .analytics-link").click();
      assert.equal(await page.locator("#recordRows .analytics-record-history").isVisible(), true);
      await selectStrengthAnalytics(page, width, "overview");
      assert.equal(await page.locator("#analyticsOverviewHeader").isVisible(), true);
      await page.locator('#analyticsOverview [data-open-analytics="records"]').click();
      assert.equal(await page.locator("#personalRecordsPanel").isVisible(), true);
      if (width === 390) await page.waitForFunction(() => document.querySelector(".analytics-tabs .native-menu-select").selectedOptions[0]?.textContent === "Records");
    } finally { await context.close(); }
  }
});

test("mobile session comparison keeps labels left and all values in the right column", async () => {
  for (const width of [320, 390]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    try {
      await seedRoutine(page);
      await page.goto(origin);
      await openTrackerTab(page, "strength");
      await page.evaluate(() => {
        data.routineWeeks = { "2026-12-07": { Tuesday: ["upper-a"] } };
        data.sessions = [
          { date: "2026-12-01", day: "Monday", workout: "upper-a", exercise: "Bench Press", sets: [[25, 8], [25, 8], [25, 8]] },
          { date: "2026-12-08", day: "Monday", workout: "upper-a", exercise: "Bench Press", sets: [[30, 12], [30, 12], [30, 12]] },
          { date: "2026-12-07", day: "Monday", workout: "upper-a", exercise: "Lat Pulldown (Wide Grip)", sets: [[40, 8]] },
          { date: "2026-12-08", day: "Monday", workout: "upper-a", exercise: "Lat Pulldown (Wide Grip)", sets: [[45, 10]] },
        ];
        render();
      });
      await page.locator('[data-workspace="strength"][data-view="insights"]').click();
      await selectStrengthAnalytics(page, width, "comparison");
      await page.locator("#comparisonWorkout").selectOption("Monday");
      await page.locator("#comparisonDate").fill("2026-12-08");
      const row = page.locator("#weeklyComparisonRows tr").first();
      assert.equal(await row.locator("td > .comparison-value").count(), 4);
      assert.equal(await row.locator(".comparison-change .comparison-increase").count(), 2);
      const layout = await row.evaluate((row) => [...row.cells].map((cell) => {
        const value = cell.querySelector(".comparison-value"), bounds = cell.getBoundingClientRect(), content = value.getBoundingClientRect();
        return { x: content.x - bounds.x, right: content.right - bounds.right, width: bounds.width,
          children: [...value.children].map((child) => child.getBoundingClientRect().x - content.x) };
      }));
      layout.forEach(({ x, right, width, children }) => {
        assert.ok(x >= width * .35);
        assert.ok(right <= 1);
        children.forEach((offset) => assert.ok(offset >= -1));
      });
      assert.equal(await row.locator(".comparison-sets").first().locator(".comparison-side").textContent(), "1 Dec 2026");
      assert.equal(await row.locator(".comparison-change .comparison-increase").first().textContent(), "+5 kg");
    } finally { await context.close(); }
  }
});

test("tracking workspaces isolate graphs from loggers and history and analytics uses a mobile dropdown", async () => {
  for (const width of [390, 1280]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    try {
      await page.goto(origin);
      await openTrackerTab(page, "strength");
      const workspace = (tab, view) => page.locator(`[data-workspace="${tab}"][data-view="${view}"]`);
      assert.equal(await page.locator("#analyticsOverview").isVisible(), false);
      await workspace("strength", "history").click();
      assert.equal(await page.locator("#analyticsOverview").isVisible(), false);
      assert.equal(await page.locator("#sessionComparisonPanel").isVisible(), false);
      await workspace("strength", "insights").click();
      assert.equal(await page.locator("#analyticsOverview").isVisible(), true);
      const mobileSelect = page.locator(".analytics-tabs .native-menu-select");
      if (width === 390) {
        assert.equal(await mobileSelect.isVisible(), true);
        assert.deepEqual(await mobileSelect.locator("option").allTextContents(), ["Overview", "Exercises", "Comparison", "Progression", "Records"]);
        assert.equal(await page.locator('[data-analytics-view="overview"]').isVisible(), false);
      } else assert.equal(await mobileSelect.isVisible(), false);
      await selectStrengthAnalytics(page, width, "exercises");
      assert.equal(await page.locator("#exerciseProgressionPanel").isVisible(), true);
      assert.equal(await page.locator("#analyticsOverview").isVisible(), false);
      assert.equal(await page.locator("#analyticsOverviewHeader").isVisible(), false);
      if (width === 390) assert.equal(await mobileSelect.locator("option:checked").textContent(), "Exercises");
      await workspace("strength", "loggers").click();
      assert.equal(await page.locator("#analyticsOverview").isVisible(), false);
      assert.equal(await page.locator("#exerciseProgressionPanel").isVisible(), false);
      await workspace("strength", "history").click();
      assert.equal(await page.locator("#exerciseProgressionPanel").isVisible(), false);
      for (const [tab, insights] of [["body", ["#stats", "#bodyPhaseCards", "#weightChart"]], ["nutrition", ["#nutritionDashboardCards", "#nutritionTargets", "#maintenanceEstimate"]], ["steps", ["#stepsAdherence", "#stepsRing", "#stepsPhases"]]]) {
        await openTrackerTab(page, tab);
        if (tab === "body") await page.locator('[data-measurement-tab="weightNavelMeasurements"]').click();
        for (const view of ["loggers", "history"]) {
          await workspace(tab, view).click();
          for (const selector of insights) assert.equal(await page.locator(selector).isVisible(), false, `${tab} ${view}: ${selector}`);
        }
        await workspace(tab, "insights").click();
        for (const selector of insights) assert.equal(await page.locator(selector).isVisible(), true, `${tab} insights: ${selector}`);
        if (tab === "body") {
          await page.locator('[data-measurement-tab="muscleMeasurements"]').click();
          assert.equal(await page.locator("#muscleDashboardCards").isVisible(), true);
          await workspace(tab, "history").click();
          assert.equal(await page.locator("#muscleDashboardCards").isVisible(), false);
          assert.equal(await page.locator("#muscleSymmetry").isVisible(), false);
          await workspace(tab, "loggers").click();
          assert.equal(await page.locator("#muscleOverview").isVisible(), false);
        }
      }
    } finally { await context.close(); }
  }
});

test("measurement, nutrition and steps dashboards show their summaries and filters", async () => {
  for (const width of [390, 1280]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    try {
      await page.goto(origin);
      await page.evaluate(() => {
        const date = today(), previous = new Date(`${date}T12:00:00Z`); previous.setUTCDate(previous.getUTCDate() - 7);
        const before = previous.toISOString().slice(0, 10);
        milestoneGroups.find((group) => group.type === "diet").items = [["startedSecondMaintenance", "Second Maintenance", "maintenance"]];
        data.milestones = { startedSecondMaintenance: before };
        data.milestoneEndDates = {};
        data.body = [{ date: before, weight: 150, navel: 80 }, { date, weight: 149, navel: 79 }];
        data.muscleMeasurements = [{ date: before, leftUpperArm: 30, rightUpperArm: 31 }, { date, leftUpperArm: 31, rightUpperArm: 31 }];
        data.nutrition = { ...data.nutrition, plans: [], phasePlans: {}, daily: [
          { date: before, mode: "manual", steps: 7000, totals: { calories: 2300, protein: 150 } },
          { date, mode: "manual", steps: 8000, totals: { calories: 2300, protein: 150 } },
        ], stepGoal: 7500 };
        render();
      });
      await openTrackerTab(page, "body");
      await page.locator('[data-workspace="body"][data-view="insights"]').click();
      assert.match(await page.locator("#stats").textContent(), /Current Weight.*149/);
      assert.match(await page.locator("#bodyPhaseCards").textContent(), /Phase duration/);
      assert.equal(await page.locator("#weightChart").isVisible(), true);
      await page.locator("#bodyDashboardRange").selectOption("all");
      assert.match(await page.locator("#stats").textContent(), /149/);
      await page.locator('[data-measurement-tab="muscleMeasurements"]').click();
      assert.match(await page.locator("#muscleDashboardCards").textContent(), /2/);
      assert.match(await page.locator("#muscleOverview").textContent(), /Left upper arm/);
      assert.match(await page.locator("#muscleSymmetry").textContent(), /0 cm difference/);
      assert.match(await page.locator("#muscleProgressionValues").textContent(), /31 cm/);
      assert.equal(await page.locator("#muscleProgressionChart").isVisible(), true);
      assert.equal(await page.locator("#muscleMeasurements svg").count(), 0);
      await page.locator("#muscleDashboardRange").selectOption("7");
      assert.match(await page.locator("#muscleDashboardCards").textContent(), /1/);
      await openTrackerTab(page, "nutrition");
      await page.locator('[data-workspace="nutrition"][data-view="insights"]').click();
      assert.match(await page.locator("#nutritionDashboardCards").textContent(), /2,300 kcal\/day/);
      assert.match(await page.locator("#nutritionTargets").textContent(), /150/);
      assert.equal(await page.locator("#nutritionIntakeChart").isVisible(), true);
      await page.locator("#nutritionDashboardRange").selectOption("all");
      assert.match(await page.locator("#nutritionWeekly").textContent(), /2,300/);
      await openTrackerTab(page, "steps");
      await page.locator('[data-workspace="steps"][data-view="insights"]').click();
      assert.equal(await page.locator("#stepsAverage").textContent(), "8,000");
      assert.equal(await page.locator("#stepsAdherence").textContent(), "100%");
      assert.equal(await page.locator("#stepsRingValue").textContent(), "100%");
      assert.equal(await page.locator("#stepsChart").isVisible(), true);
      assert.equal(await page.locator("#stepsWeek span[data-reached]").count(), 7);
      await page.locator("#stepsWindow").selectOption("all");
      assert.equal(await page.locator("#stepsTotal").textContent(), "15,000");
      assert.equal(await page.locator("#stepsAdherence").textContent(), "50%");
    } finally { await context.close(); }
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
    await page.locator("#dietPhaseAddForm button[type=submit]").click();
    const phase = page.locator("#dietPhaseList .milestone").first();
    await phase.locator(".milestone-summary").click();
    await phase.locator('input[type="date"]').first().fill("2026-12-01");
    await phase.locator('button[type="submit"]').click();
    await page.locator("#showTracker").click();
    await openTrackerTab(page, "body");
    await page.locator("#bodyDate").fill("2026-12-01");
    await page.locator("#bodyWeight").fill("180");
    await page.locator("#saveBody").click();
    await page.locator("#bodyDate").fill("2026-12-08");
    await page.locator("#bodyWeight").fill("179");
    await page.locator("#saveBody").click();
    assert.equal(await page.locator("#weightGoals").count(), 0);
    assert.equal(await page.locator("#editWeightGoals").count(), 0);
    await page.locator('[data-workspace="body"][data-view="insights"]').click();
    assert.equal(await page.locator("#bodyGoalGraph").isVisible(), true);
    const goal = await page.evaluate(() => Chart.getChart(document.getElementById("bodyGoalChart")).data.datasets.map((dataset) => [dataset.label, dataset.data[0].y]));
    assert.equal(goal[1][0], "Goal weight");
    assert.equal(goal[1][1], 175);
    assert.equal(goal[2][0], "Expected pace");
    assert.equal(goal[3][0], "Projected");
    await openTrackerTab(page, "overview");
    assert.match(await page.locator("#overviewWeightGoals").textContent(), /4\.0 lb to lose/);
    assert.match(await page.locator("#weeklyInsights").textContent(), /Weight Goals — On track/);
    assert.equal(await page.locator("#overviewGoalGraph").count(), 0);
  } finally {
    await context.close();
  }
});

test("diet phase goals follow phase type and retain weekly percentage units in edits", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  page.on("dialog", (dialog) => dialog.accept());
  try {
    await page.goto(origin);
    await page.getByRole("button", { name: "Diets", exact: true }).click();
    await page.frameLocator("#mealPlansPage").locator("#create-diet-phase").click();
    assert.equal(await page.locator("#dietPhaseGoalWeight").isVisible(), false);
    assert.equal(await page.locator("#dietPhaseWeeklyChange").isVisible(), false);
    await page.locator("#dietPhaseName").fill("Percentage Cut");
    await page.locator("#dietPhaseKind").selectOption("cut");
    assert.equal(await page.locator("#dietPhaseWeeklyChange").locator("..").textContent(), "Weekly Weight Loss");
    await page.locator("#dietPhaseGoalWeight").fill("175");
    await page.locator("#dietPhaseWeeklyChange").fill("0.5");
    await page.locator("#dietPhaseWeeklyUnit").selectOption("percent");
    await page.locator("#dietPhaseAddForm button[type=submit]").click();
    const key = await page.evaluate(() => JSON.parse(localStorage.getItem("fitness-tracker-v1")).milestoneGroups.find((group) => group.type === "diet").items[0][0]);
    const saved = () => page.evaluate((key) => JSON.parse(localStorage.getItem("fitness-tracker-v1")).dietPhaseGoals[key], key);
    assert.deepEqual(await saved(), { targetWeight: 175, weekly: -0.5, weeklyUnit: "percent" });
    const card = page.locator(`[data-key="${key}"]`);
    await card.locator(".milestone-summary").click();
    assert.equal(await card.locator('input[type="number"]').nth(1).inputValue(), "0.5");
    assert.equal(await card.locator('input[type="number"]').count(), 2);
    assert.equal(await page.locator("#dietPhaseGoalChange").count(), 0);
    assert.equal(await card.locator("select").nth(1).inputValue(), "percent");
    await card.locator("select").first().selectOption("bulk");
    assert.equal(await card.locator('input[type="number"]').nth(1).locator("..").textContent(), "Weekly Weight Gain");
    await card.locator('button[type="submit"]').click();
    assert.deepEqual(await saved(), { targetWeight: 175, weekly: 0.5, weeklyUnit: "percent" });
    await card.locator(".milestone-summary").click();
    await card.locator("select").first().selectOption("maintenance");
    assert.equal(await card.locator('input[type="number"]').first().isVisible(), false);
    assert.equal(await card.locator("select").nth(1).isVisible(), false);
    await card.locator('button[type="submit"]').click();
    assert.equal(await saved(), undefined);
  } finally {
    await context.close();
  }
});

test("meal copy controls align and their status stays visible until the plan is saved", async () => {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    page.on("dialog", (dialog) => dialog.accept());
    try {
      await page.goto(origin);
      await page.locator(viewport.width === 390 ? '[data-mobile-page="meals"]' : "#showMealPlans").click();
      await page.frameLocator("#mealPlansPage").locator("#create-diet-phase").click();
      await page.locator("#dietPhaseName").fill("Cut");
      await page.locator("#dietPhaseKind").selectOption("cut");
      await page.locator("#dietPhaseAddForm button[type=submit]").click();
      await page.locator("#showMealPlansEditor").click();
      const controls = page.locator(".nutrition-copy-actions");
      const positions = await controls.evaluate((element) => [...element.querySelectorAll("select, button")].map((control) => {
        const rect = control.getBoundingClientRect(); return { x: rect.x, y: rect.y, bottom: rect.bottom };
      }));
      assert.ok(Math.abs(positions[0].bottom - positions[1].bottom) <= 1);
      if (viewport.width === 390) {
        assert.equal(positions[0].x, positions[2].x);
        assert.equal(positions[1].x, positions[3].x);
        assert.ok(Math.abs(positions[2].bottom - positions[3].bottom) <= 1);
      } else assert.ok(positions.every((position) => Math.abs(position.bottom - positions[0].bottom) <= 1));
      await page.locator("#nutritionPlanName").fill("Copy Plan");
      await page.locator('[data-meal-name]').fill("Breakfast");
      await page.locator("#nutritionCopyTarget").selectOption("Tuesday");
      await page.locator("#nutritionCopyToDay").click();
      const status = page.locator("#nutritionCopyStatus");
      assert.match(await status.textContent(), /Go to Tuesday and click Save Plan/);
      const statusPosition = await status.boundingBox(), controlsPosition = await controls.boundingBox();
      assert.ok(statusPosition.y >= controlsPosition.y + controlsPosition.height);
      await page.locator("#nutritionPlanDay").selectOption("Tuesday");
      assert.equal(await status.isVisible(), true);
      assert.equal(await page.locator('[data-meal-name]').inputValue(), "Breakfast");
      await page.locator("#nutritionPlanSave").click();
      assert.equal(await status.isVisible(), false);
      await page.locator("#nutritionCopyDay").click();
      assert.match(await status.textContent(), /Go to any day.*Save Plan/);
    } finally { await context.close(); }
  }
});

test("ingredient catalog scales grams and milliliters, supports optional macros and survives reload", async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  page.on("dialog", (dialog) => dialog.accept());
  try {
    await page.goto(origin);
    await page.locator('[data-mobile-page="meals"]').click();
    const frame = page.frameLocator("#mealPlansPage");
    await frame.locator("#edit-diets").waitFor({ state: "visible" });
    assert.equal(await frame.locator("#edit-diets").isVisible(), true);
    await createDietPhaseForIngredients(page);
    await openDietsManage(page, "manage-ingredients");
    await page.locator("#nutritionIngredientName").fill("Oats");
    assert.equal(await page.locator("#nutritionIngredientUnit").inputValue(), "g");
    await page.locator('[data-ingredient-metric="protein"]').fill("13");
    await page.locator('[data-ingredient-metric="carbs"]').fill("68");
    await page.locator("#nutritionIngredientForm button[type=submit]").click();
    await page.locator("#nutritionIngredientName").fill("Milk");
    await page.locator("#nutritionIngredientAmount").fill("250");
    await page.locator("#nutritionIngredientUnit").selectOption("ml");
    await page.locator('[data-ingredient-metric="protein"]').fill("8");
    await page.locator('[data-ingredient-metric="carbs"]').fill("12");
    await page.locator("#nutritionIngredientForm button[type=submit]").click();
    assert.equal(await page.locator("#nutritionIngredientList .nutrition-catalog-item").count(), 2);
    assert.deepEqual(await page.locator("#nutritionIngredientList strong").allTextContents(), ["Milk", "Oats"]);
    assert.deepEqual(await page.locator("#nutritionIngredientOptions option").evaluateAll((options) => options.map((option) => option.value)), ["Milk", "Oats"]);
    assert.match(await page.locator("#nutritionIngredientList .nutrition-catalog-item").filter({ hasText: "Milk" }).textContent(), /Per 250 ml/);
    assert.match(await page.locator("#nutritionIngredientList .nutrition-catalog-item").filter({ hasText: "Oats" }).textContent(), /Per 100 g/);
    assert.equal(await page.locator("#nutritionIngredientUnit").inputValue(), "g");
    await page.locator("#nutritionMacroSettingsLink").click();
    await page.locator('[data-nutrition-macro="sodium"]').check();
    await page.locator("#nutritionCustomMacroName").fill("Added Sugar");
    await page.locator("#nutritionCustomMacroAdd").click();
    assert.equal(await page.locator('[data-nutrition-macro="sodium"]').isChecked(), true);
    await page.locator("#nutritionMacrosForm button[type=submit]").click();
    await page.locator('[data-mobile-page="meals"]').click();
    await openDietsManage(page, "manage-ingredients");
    await page.locator("#nutritionIngredientList .nutrition-catalog-item").filter({ hasText: "Oats" }).getByRole("button", { name: "Edit" }).click();
    assert.equal(await page.locator("#nutritionIngredientUnit").inputValue(), "g");
    await page.locator('[data-ingredient-metric="sodium"]').fill("5");
    await page.locator('[data-ingredient-metric="custom-added-sugar"]').fill("2");
    await page.locator("#nutritionIngredientForm button[type=submit]").click();
    await page.locator("#showMealPlansEditor").click();
    await page.locator("#nutritionPlanName").fill("Calculated Plan");
    await page.locator('[data-meal-name]').fill("Breakfast");
    assert.deepEqual(await page.locator('[data-meal-ingredient-catalog] option').allTextContents(), ["Choose saved ingredient", "Milk", "Oats"]);
    await page.locator('[data-meal-ingredient-catalog]').selectOption({ label: "Oats" });
    assert.equal(await page.locator('[data-meal-ingredient-unit]').inputValue(), "g");
    await page.locator('[data-meal-ingredient-amount]').fill("50");
    await page.locator("#nutritionPlanMeals").getByRole("button", { name: "Add Ingredient" }).click();
    await page.locator('[data-meal-ingredient-catalog]').nth(1).selectOption({ label: "Milk" });
    assert.equal(await page.locator('[data-meal-ingredient-unit]').nth(1).inputValue(), "ml");
    assert.deepEqual(await page.locator('[data-meal-ingredient-unit]').nth(1).locator("option").evaluateAll((options) => options.map((option) => option.value)), ["ml"]);
    assert.equal(await page.locator('[data-meal-ingredient-amount]').nth(1).locator("..").textContent(), "Milliliters");
    await page.locator('[data-meal-ingredient-amount]').nth(1).fill("125");
    assert.equal(await page.locator('[data-meal-metric="protein"]').inputValue(), "10.5");
    assert.equal(await page.locator('[data-meal-metric="carbs"]').inputValue(), "40");
    assert.equal(await page.locator('[data-meal-metric="sodium"]').inputValue(), "");
    assert.equal(await page.locator('[data-meal-metric="sodium"]').isEditable(), true);
    await page.locator('[data-meal-metric="sodium"]').fill("2.5");
    await page.locator("#nutritionPlanSave").click();
    let data = await page.evaluate(() => JSON.parse(localStorage.getItem("fitness-tracker-v1")).nutrition);
    assert.equal(data.plans[0].days.Monday.items[0].totals.protein, 10.5);
    assert.equal(data.plans[0].days.Monday.items[0].totals.sodium, 2.5);
    assert.equal(data.plans[0].days.Monday.items[0].ingredientRows[1].unit, "ml");
    assert.equal(data.ingredients.find((item) => item.name === "Milk").unit, "ml");
    assert.equal(data.ingredients.length, 2);
    assert.equal(await page.evaluate(() => JSON.parse(backupContent()).nutrition.ingredients.length), 2);
    await page.reload();
    await page.locator('[data-mobile-page="meals"]').click();
    await openDietsManage(page, "edit-meal-plans");
    await page.locator("#showNutritionIngredients").click();
    assert.equal(await page.locator("#nutritionIngredientList .nutrition-catalog-item").count(), 2);
    await page.locator("#nutritionIngredientList .nutrition-catalog-item").filter({ hasText: "Milk" }).getByRole("button", { name: "Edit" }).click();
    assert.equal(await page.locator("#nutritionIngredientUnit").inputValue(), "ml");
    assert.equal(await page.locator("#nutritionIngredientAmount").inputValue(), "250");
    await page.locator("#nutritionIngredientCancel").click();
    await page.locator("#showMealPlansEditor").click();
    assert.equal(await page.locator('[data-meal-ingredient-unit]').nth(1).inputValue(), "ml");
    assert.equal(await page.locator('[data-meal-metric="protein"]').inputValue(), "10.5");
    await page.locator('[data-meal-ingredient-name]').nth(1).fill("");
    await page.locator('[data-meal-ingredient-name]').nth(1).fill("Milk");
    assert.equal(await page.locator('[data-meal-ingredient-unit]').nth(1).inputValue(), "ml");
    assert.equal(await page.locator('[data-meal-metric="protein"]').inputValue(), "10.5");
    data = await page.evaluate(() => JSON.parse(localStorage.getItem("fitness-tracker-v1")).nutrition);
    assert.ok(data.macros.includes("custom-added-sugar"));
    await page.locator("#mobileSettings").click();
    await page.locator('[data-nutrition-macro="sodium"]').uncheck();
    await page.locator("#nutritionMacrosForm button[type=submit]").click();
    data = await page.evaluate(() => JSON.parse(localStorage.getItem("fitness-tracker-v1")).nutrition);
    assert.equal(data.macros.includes("sodium"), false);
    assert.equal(data.ingredients.find((item) => item.name === "Oats").totals.sodium, 5);
    assert.equal(data.plans[0].days.Monday.items[0].totals.sodium, 2.5);
  } finally { await context.close(); }
});

test("saved whole and cube ingredients allow half portions and only their own units", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  page.on("dialog", (dialog) => dialog.accept());
  try {
    await page.goto(origin);
    await page.locator("#showMealPlans").click();
    await createDietPhaseForIngredients(page);
    await openDietsManage(page, "manage-ingredients");
    for (const [name, unit, protein] of [["Egg", "whole", "6"], ["Stock", "cube", "2"]]) {
      await page.locator("#nutritionIngredientName").fill(name);
      await page.locator("#nutritionIngredientUnit").selectOption(unit);
      await page.locator("#nutritionIngredientAmount").fill("1");
      await page.locator('[data-ingredient-metric="protein"]').fill(protein);
      await page.locator("#nutritionIngredientForm button[type=submit]").click();
    }
    await page.locator("#showMealPlansEditor").click();
    await page.locator("#nutritionPlanName").fill("Portions");
    await page.locator('[data-meal-name]').fill("Breakfast");
    await page.locator('[data-meal-ingredient-catalog]').selectOption({ label: "Egg" });
    assert.deepEqual(await page.locator('[data-meal-ingredient-unit]').locator("option").evaluateAll((options) => options.map((option) => option.value)), ["whole"]);
    await page.locator('[data-meal-ingredient-amount]').fill("½");
    assert.equal(await page.locator('[data-meal-metric="protein"]').inputValue(), "3");
    await page.getByRole("button", { name: "Add Ingredient" }).click();
    await page.locator('[data-meal-ingredient-catalog]').nth(1).selectOption({ label: "Stock" });
    assert.deepEqual(await page.locator('[data-meal-ingredient-unit]').nth(1).locator("option").evaluateAll((options) => options.map((option) => option.value)), ["cube"]);
    await page.locator('[data-meal-ingredient-amount]').nth(1).fill("1/2");
    assert.equal(await page.locator('[data-meal-metric="protein"]').inputValue(), "4");
    await page.locator("#nutritionPlanSave").click();
    const plan = await page.evaluate(() => JSON.parse(localStorage.getItem("fitness-tracker-v1")).nutrition.plans[0]);
    assert.deepEqual(plan.days.Monday.items[0].ingredientRows.map((row) => [row.amount, row.unit]), [[0.5, "whole"], [0.5, "cube"]]);
    assert.match(plan.days.Monday.items[0].ingredients, /Egg – ½ whole/);
    await page.reload();
    await page.locator("#showMealPlans").click();
    await openDietsManage(page, "edit-meal-plans");
    assert.equal(await page.locator('[data-meal-ingredient-amount]').first().inputValue(), "0.5");
    assert.equal(await page.locator('[data-meal-ingredient-amount]').nth(1).inputValue(), "0.5");
    assert.equal(await page.locator('[data-meal-metric="protein"]').inputValue(), "4");
  } finally { await context.close(); }
});

test("nutrition label bounds remain editable and visible across the catalog, meals and daily logs", async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  page.on("dialog", (dialog) => dialog.accept());
  try {
    await page.goto(origin);
    await page.locator('[data-mobile-page="meals"]').click();
    const frame = page.frameLocator("#mealPlansPage");
    assert.equal(await frame.getByRole("button", { name: "Edit Ingredients" }).count(), 0);
    await createDietPhaseForIngredients(page);
    await openDietsManage(page, "manage-ingredients");
    await page.getByRole("tab", { name: "Edit Ingredients" }).waitFor({ state: "visible" });
    assert.equal(await page.getByRole("tab", { name: "Edit Ingredients" }).isVisible(), true);
    await page.locator("#nutritionIngredientName").fill("Yogurt");
    await page.locator('[data-ingredient-metric="fat"]').fill("<0.5");
    await page.locator('[data-ingredient-metric="protein"]').fill("8");
    await page.locator("#nutritionIngredientForm button[type=submit]").click();
    assert.match(await page.locator("#nutritionIngredientList").textContent(), /Fat <0\.5 g/);
    await page.locator("#nutritionIngredientList").getByRole("button", { name: "Edit" }).click();
    assert.equal(await page.locator('[data-ingredient-metric="fat"]').inputValue(), "<0.5");
    await page.locator('[data-ingredient-metric="fat"]').fill("<bad");
    await page.locator("#nutritionIngredientForm button[type=submit]").click();
    assert.match(await page.locator("#nutritionIngredientStatus").textContent(), /non-negative nutrition values/);
    assert.equal(await page.evaluate(() => data.nutrition.ingredients[0].totals.fat), "<0.5");
    await page.locator('[data-ingredient-metric="fat"]').fill("<0.5");
    await page.locator("#nutritionIngredientForm button[type=submit]").click();
    await page.locator("#showMealPlansEditor").click();
    assert.equal(await page.getByRole("button", { name: "Edit Ingredients" }).isVisible(), true);
    await page.locator("#nutritionPlanName").fill("Bound Plan");
    await page.locator('[data-meal-name]').fill("Breakfast");
    await page.locator('[data-meal-ingredient-catalog]').selectOption({ label: "Yogurt" });
    await page.locator('[data-meal-ingredient-amount]').fill("50");
    assert.equal(await page.locator('[data-meal-metric="fat"]').inputValue(), "<0.25");
    assert.equal(await page.locator('[data-meal-metric="protein"]').inputValue(), "4");
    await page.locator('[data-meal-metric="carbs"]').fill("<0.5");
    assert.match(await page.locator("#nutritionPlanTotals").textContent(), /Fat <0\.25 g/);
    await page.locator("#nutritionPlanSave").click();
    let nutrition = await page.evaluate(() => JSON.parse(localStorage.getItem("fitness-tracker-v1")).nutrition);
    assert.equal(nutrition.plans[0].days.Monday.items[0].totals.fat, "<0.25");
    assert.equal(nutrition.plans[0].days.Monday.items[0].totals.carbs, "<0.5");
    await page.reload();
    await page.locator('[data-mobile-page="meals"]').click();
    await openDietsManage(page, "edit-meal-plans");
    assert.equal(await page.locator('[data-meal-metric="fat"]').inputValue(), "<0.25");
    assert.equal(await page.locator('[data-meal-metric="carbs"]').inputValue(), "<0.5");
    await page.locator("#closeMealEditor").click();
    await frame.locator('[data-day="1"]').click();
    assert.match(await frame.locator("#phase-meals").textContent(), /Fat: <0\.25 g/);
    assert.match(await frame.locator("#phase-summary").textContent(), /<0\.25 g/);
    await page.locator('[data-mobile-page="tracking"]').click();
    await page.locator("#mobileTrackingSelect").selectOption("nutrition");
    await page.locator("#nutritionDayMode").selectOption("manual");
    await page.locator('[data-nutrition-day="fat"]').fill("<0.5");
    await page.locator('[data-nutrition-day="calories"]').fill("<100");
    await page.locator("#nutritionDayForm button[type=submit]").click();
    nutrition = await page.evaluate(() => JSON.parse(localStorage.getItem("fitness-tracker-v1")).nutrition);
    assert.equal(nutrition.daily[0].totals.fat, "<0.5");
    assert.equal(nutrition.daily[0].totals.calories, "<100");
    assert.doesNotMatch(await page.locator("#nutritionSummary").textContent(), /<100/);
    await page.locator('[data-workspace="nutrition"][data-view="history"]').click();
    assert.match(await page.locator("#nutritionHistory").textContent(), /<0\.5 g/);
  } finally { await context.close(); }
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
    await page.locator("#dietPhaseAddForm button[type=submit]").click();
    const phase = page.locator("#dietPhaseList .milestone").first();
    await phase.locator(".milestone-summary").click();
    await phase.locator('input[type="date"]').first().fill(await page.locator("#nutritionDayDate").inputValue());
    await phase.locator('button[type="submit"]').click();
    await page.locator("#showMealPlansEditor").click();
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
    await page.locator("#dietPhaseAddForm button[type=submit]").click();
    const diet = page.locator("#dietPhaseList .milestone").first();
    await diet.locator(".milestone-summary").click();
    await diet.locator('input[type="date"]').first().fill(tomorrow);
    await diet.locator('button[type="submit"]').click();
    assert.equal(await diet.locator(".milestone-since").textContent(), "Starts in 1 day.");
    assert.equal(await diet.locator(".milestone-status").textContent(), "Planned");
    await page.locator("#showTracker").click();
    await openTrackerTab(page, "milestones");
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
    await page.locator("#day").selectOption("Monday");
    const row = page.locator("#workoutRows tr").first();
    assert.equal(await row.locator('input[type="number"]').first().evaluate((input) => getComputedStyle(input).appearance), "auto");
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

test("mobile overview shortcuts and workout accordion keep the next incomplete exercise and actions accessible", async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  try {
    await seedRoutine(page);
    await page.goto(origin);
    const overview = page.locator("#overview");
    assert.equal(await overview.locator(".overview-shortcuts button").count(), 4);
    assert.equal(await overview.locator("#overviewStepsToday").textContent(), "—");
    assert.equal(await overview.locator("#overviewStepsPanel button").count(), 1);
    assert.equal(await overview.locator("#viewSteps .insight-arrow").count(), 1);
    assert.equal(await overview.locator(".weekly-insight:visible").count(), 2);
    await overview.locator("#toggleWeeklyInsights").click();
    assert.equal(await overview.locator(".weekly-insight:visible").count(), 4);
    await overview.getByRole("button", { name: "Log Workout" }).click();
    const rows = page.locator("#workoutRows tr");
    assert.equal(await rows.first().getAttribute("data-expanded"), "true");
    assert.equal(await rows.nth(1).getAttribute("data-expanded"), "false");
    assert.equal(await rows.nth(1).locator(".workout-add").isVisible(), false);
    await rows.nth(1).locator(".workout-toggle").click();
    assert.equal(await rows.first().getAttribute("data-expanded"), "false");
    assert.equal(await rows.nth(1).locator(".workout-add").isVisible(), true);
    const date = await page.locator("#sessionDate").inputValue();
    const day = await page.locator("#day").inputValue();
    const names = await rows.evaluateAll((items) => items.map((item) => item.dataset.name));
    await page.evaluate(({ date, day, names }) => {
      data.sessions.push({ date, day, exercise: names[0], sets: [[35, 12], [35, 12], [35, 12]], done: [true, true, true] });
      loadSession();
    }, { date, day, names });
    assert.equal(await rows.first().getAttribute("data-expanded"), "false");
    assert.equal(await rows.nth(1).getAttribute("data-expanded"), "true");
    await page.evaluate(() => window.scrollTo(0, 500));
    const tracking = await page.locator("#mobileTrackingTabs").boundingBox();
    const sections = await page.locator('#strength [data-workspace-nav]').boundingBox();
    const save = await page.locator("#saveWorkout").boundingBox();
    const nav = await page.locator("#mobileNav").boundingBox();
    const actions = await page.locator(".workout-actions").boundingBox();
    const header = await page.locator(".mobile-header").boundingBox();
    assert.ok(Math.abs(tracking.y - (header.y + header.height)) <= 1);
    assert.ok(sections.y >= tracking.y + tracking.height && sections.y <= tracking.y + tracking.height + 6);
    assert.ok(save.y + save.height <= nav.y);
    assert.ok(Math.abs(actions.y + actions.height - nav.y) <= 1);
    assert.equal(await page.locator("#openOneRepMax").isVisible(), true);
    await rows.nth(1).locator('input[type="number"]').first().fill("55");
    await page.locator("#openOneRepMax").click();
    assert.equal(await page.locator("#oneRepMaxPanel").isVisible(), true);
    assert.equal(await page.locator("#workoutLogPanel").isVisible(), false);
    await page.locator("#backToWorkout").click();
    assert.equal(await page.locator("#oneRepMaxPanel").isVisible(), false);
    assert.equal(await page.locator("#workoutLogPanel").isVisible(), true);
    assert.equal(await rows.nth(1).locator('input[type="number"]').first().inputValue(), "55");
    await page.locator("#mobileTrackingSelect").selectOption("steps");
    assert.equal(await page.locator("#steps").isVisible(), true);
  } finally { await context.close(); }
});

test("mobile overview centers its title and workout cards expose styled set columns", async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  try {
    await seedRoutine(page);
    await page.goto(origin);
    const title = await page.locator("#overviewTitle").boundingBox();
    assert.ok(Math.abs(title.x + title.width / 2 - 195) <= 1);
    assert.equal(await page.locator("#overviewTitle").evaluate((element) => getComputedStyle(element).textAlign), "center");
    await page.locator('.overview-shortcuts [data-jump-tab="strength"]').click();
    const row = page.locator("#workoutRows tr").first();
    assert.deepEqual(await row.locator(".workout-columns span").allTextContents(), ["Set", "Weight", "Reps", "Done"]);
    assert.equal(await row.locator(".workout-input-wrap[data-unit]").first().evaluate((element) => getComputedStyle(element, "::after").content), '"kg"');
    assert.equal(await row.locator('[data-workout-done]').first().evaluate((element) => getComputedStyle(element).appearance), "none");
  } finally { await context.close(); }
});

test("the overview weight sparkline shows seven calendar days and labels the trend", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  try {
    await page.goto(origin);
    await page.evaluate(() => {
      const date = (offset) => { const value = new Date(); value.setDate(value.getDate() + offset); return value.toLocaleDateString("en-CA"); };
      data.body = [{ date: date(-10), weight: 100 }, { date: date(-6), weight: 150 }, { date: date(-3), weight: 151 },
        { date: date(0), weight: 149 }, { date: date(1), weight: 180 }];
      renderOverview();
    });
    assert.equal(await page.locator("#overviewWeightTrendLabel").textContent(), "Last 7 days");
    assert.equal(await page.locator("#overviewWeightSparkline path").getAttribute("d"), "M0,31 L150,8 L300,54");
  } finally { await context.close(); }
});

test("mobile and desktop color controls accept hex codes without presets and persist macro colors", async () => {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    try {
      await page.goto(origin);
      await page.locator(viewport.width === 390 ? "#mobileSettings" : "#showSettings").click();
      const accent = page.getByRole("textbox", { name: "Accent colour hex code" });
      await accent.fill("#abc");
      assert.equal(await page.locator("#settingsAccent").inputValue(), "#aabbcc");
      await accent.fill("invalid");
      await page.locator("#settingsForm button[type=submit]").click();
      assert.match(await page.locator("#settingsStatus").textContent(), /valid hex colours/);
      await accent.fill("#123456");
      assert.equal(await page.locator(".color-presets").count(), 0);
      const colorLayout = await page.locator("#settingsAccent").evaluate((input) => {
        const label = input.closest("label"), fields = input.closest(".color-inputs");
        return { direction: getComputedStyle(label).flexDirection, width: fields.getBoundingClientRect().width, labelWidth: label.clientWidth };
      });
      assert.equal(colorLayout.direction, "column");
      assert.ok(colorLayout.width > 100 && colorLayout.width <= colorLayout.labelWidth);
      await page.getByRole("textbox", { name: "Upper strength hex code" }).fill("#22c55e");
      const protein = page.getByRole("textbox", { name: "Protein hex code" });
      await protein.fill("#ff00aa");
      await page.locator("#settingsForm button[type=submit]").click();
      assert.equal(await page.evaluate(() => data.settings.macroColors.protein), "#ff00aa");
      assert.equal(await page.evaluate(() => data.settings.chartColors.upper), "#22c55e");
      assert.equal(await page.evaluate(() => data.settings.accent), "#123456");
      if (viewport.width === 390) {
        assert.equal(await page.locator(".mobile-header").evaluate((element) => getComputedStyle(element).backgroundColor), "rgb(10, 10, 10)");
        assert.equal(await page.locator("#mobileNav").evaluate((element) => getComputedStyle(element).backgroundColor), "rgb(10, 10, 10)");
      }
    } finally { await context.close(); }
  }
});

test("routine week cards and diet macro summaries render their expandable screenshot layouts", async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  try {
    await page.addInitScript((backup) => {
      backup.milestones = { startedSecondMaintenance: new Date().toLocaleDateString("en-CA") };
      backup.milestoneEndDates = {};
      backup.routineWeeks = {};
      backup.nutrition.plans.forEach((plan) => Object.values(plan.days).forEach((entry) => entry.items?.forEach((item) => { delete item.time; })));
      localStorage.setItem("fitness-tracker-v1", JSON.stringify(backup));
    }, JSON.parse(fs.readFileSync(path.join(__dirname, "vantage-backup.json"), "utf8")));
    await page.goto(origin);
    await page.locator('[data-mobile-page="routine"]').click();
    const routine = page.frameLocator("#routinePage");
    await routine.locator("#routine-week-days button").first().waitFor();
    assert.equal(await routine.locator("#routine-week-days button").count(), 7);
    const workout = routine.locator('section[id^="day-"]:visible');
    assert.equal(await workout.locator(".routine-stat").count(), 2);
    const first = workout.locator("article").first();
    assert.equal(await first.getAttribute("data-expanded"), "true");
    assert.equal(await first.locator(".routine-exercise-metrics").isVisible(), true);
    await first.locator(".routine-exercise-toggle").click();
    assert.equal(await first.locator(".routine-exercise-details").isVisible(), false);
    assert.equal(await first.locator(".routine-exercise-metrics").isVisible(), true);
    await page.locator('[data-mobile-page="meals"]').click();
    const meals = page.frameLocator("#mealPlansPage");
    await meals.locator("#meal-daily-summary").waitFor();
    assert.equal(await meals.locator("#meal-daily-summary .macro-grid > div").count(), 4);
    assert.equal(await meals.locator("#meal-daily-summary .macro-grid > div").first().evaluate((element) => getComputedStyle(element).borderTopColor), "rgb(239, 68, 68)");
    assert.equal(await meals.locator("#edit-diets").textContent(), "Edit Diets");
    assert.equal(await meals.locator("#manage-native").count(), 0);
    const meal = meals.locator("#phase-meals .meal-card").first();
    assert.equal(await meal.getAttribute("data-expanded"), "false");
    assert.equal(await meal.locator(".meal-icon svg").getAttribute("viewBox"), "0 0 24 24");
    assert.match(await meal.locator(".meal-icon path").getAttribute("d"), /^M3 11h18/);
    await meal.locator(".meal-card-toggle").click();
    assert.equal(await meal.locator(".meal-ingredients").isVisible(), true);
  } finally { await context.close(); }
});

test("routine rest days stay selected and desktop routines and meal plans remain vertical", async () => {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    try {
      await page.addInitScript((backup) => {
        backup.milestones = { startedSecondMaintenance: new Date().toLocaleDateString("en-CA") };
        backup.milestoneEndDates = {};
        backup.routineWeeks = {};
        localStorage.setItem("fitness-tracker-v1", JSON.stringify(backup));
      }, JSON.parse(fs.readFileSync(path.join(__dirname, "vantage-backup.json"), "utf8")));
      await page.goto(origin);
      await page.locator(viewport.width === 390 ? '[data-mobile-page="routine"]' : "#showRoutine").click();
      const routine = page.frameLocator("#routinePage");
      await routine.locator('#routine-week-days [data-weekday="Wednesday"]').click();
      assert.equal(await routine.locator("#routine-rest").isVisible(), true);
      assert.equal(await routine.locator("#routine-rest-message").textContent(), "No workouts scheduled for Wednesday.");
      assert.equal(await routine.locator('#routine-week-days [data-weekday="Wednesday"]').getAttribute("aria-pressed"), "true");
      assert.equal(await routine.locator('section[id^="day-"]:visible').count(), 0);
      await routine.locator('#routine-week-days [data-weekday="Monday"]').click();
      assert.equal(await routine.locator("#routine-rest").isVisible(), false);
      const workout = routine.locator('section[id^="day-"]:visible');
      assert.equal(await workout.locator("article").count() > 1, true);
      assert.equal(await workout.evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(" ").length), 1);
      await page.locator(viewport.width === 390 ? '[data-mobile-page="meals"]' : "#showMealPlans").click();
      const meals = page.frameLocator("#mealPlansPage");
      await meals.locator("#phase-meals .meal-card").first().waitFor();
      assert.equal(await meals.locator("#phase-meals").evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(" ").length), 1);
      const ring = meals.locator(".macro-ring");
      assert.equal(await ring.getAttribute("role"), "img");
      assert.match(await ring.getAttribute("aria-label"), /Daily macro share by grams/);
      assert.equal(await ring.locator("circle").count(), 5);
      assert.equal(await ring.locator("circle").first().getAttribute("stroke"), "var(--line)");
      assert.match(await meals.locator(".macro-chart-note").textContent(), /estimates/);
    } finally { await context.close(); }
  }
});

test("desktop overview and workout logger show cards, sparklines and set progress", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  try {
    await page.addInitScript((backup) => {
      backup.routineWeeks = {};
      backup.milestones = { startedSecondMaintenance: new Date().toLocaleDateString("en-CA") };
      backup.milestoneEndDates = {};
      backup.sessions = [];
      backup.nutrition.stepGoal = 10000;
      backup.nutrition.daily = [{ date: new Date().toLocaleDateString("en-CA"), steps: 5000 }];
      localStorage.setItem("fitness-tracker-v1", JSON.stringify(backup));
    }, JSON.parse(fs.readFileSync(path.join(__dirname, "vantage-backup.json"), "utf8")));
    await page.goto(origin);
    assert.equal(await page.locator("#overviewWorkout").isVisible(), true);
    assert.match(await page.locator("#overviewWorkoutNext").textContent(), /^Next workout:/);
    assert.equal(await page.locator("#overviewWeightSparkline").isVisible(), true);
    assert.equal(await page.locator("#overviewStrengthSparkline").isVisible(), true);
    assert.equal(await page.locator("#overviewDietPanel #overviewPhase").isVisible(), true);
    assert.equal(await page.locator("#overviewStepsTrack").getAttribute("aria-valuenow"), "50");
    assert.equal(await page.locator(".weekly-insight:visible").count(), 4);
    await page.locator("#showTracking").click();
    assert.equal(await page.locator("#trackingTitle").isVisible(), true);
    assert.equal(await page.locator('[data-workspace="strength"][data-view="loggers"]').isVisible(), true);
    await page.locator("#day").selectOption("Monday");
    await page.evaluate(() => {
      const date = document.getElementById("sessionDate").value, prior = new Date(`${date}T12:00:00Z`); prior.setUTCDate(prior.getUTCDate() - 7);
      data.sessions = [
        { date: prior.toLocaleDateString("en-CA"), day: "Monday", exercise: "Bench Press", sets: [[30, 10], [30, 9], [30, 8]] },
        { date, day: "Monday", exercise: "Bench Press", sets: [[30, 12], [30, 11], [30, 8]], done: [true, true, true] },
      ];
      loadSession();
    });
    const row = page.locator("#workoutRows tr").first();
    assert.equal(await row.locator(".workout-row-progress").textContent(), "3/3");
    assert.equal(await row.locator(".workout-set-change").first().textContent(), "+2 reps");
    assert.equal(await row.locator(".workout-set-change").nth(2).textContent(), "Unchanged");
    assert.match(await page.locator("#workoutSessionProgress").textContent(), /^3 \/ \d+ sets$/);
    assert.equal(await page.locator("#workoutDesktopDetail").count(), 0);
    assert.equal(await page.locator("#togglePreviousWorkout").count(), 0);
  } finally { await context.close(); }
});

test("overview statistic cards open their graphs and the full steps card is clickable", async () => {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    try {
      await page.goto(origin);
      await page.evaluate(() => { data.nutrition.stepGoal = 10000; data.nutrition.daily.push({ date: today(), steps: 5000 }); renderOverview(); });
      const home = async () => { await page.locator(viewport.width === 390 ? '[data-mobile-page="home"]' : "#showTracker").click(); };
      await page.locator("#overviewWeightCard").click();
      assert.equal(await page.locator('[data-workspace="body"][data-view="insights"]').getAttribute("aria-pressed"), "true");
      await home();
      await page.locator("#overviewWeeklyCard").click();
      assert.equal(await page.locator("#weightChart").isVisible(), true);
      await home();
      await page.locator("#overviewStrengthCard").click();
      assert.equal(await page.locator("#exerciseProgressionPanel").isVisible(), true);
      await home();
      const box = await page.locator("#overviewStepsPanel").boundingBox();
      await page.mouse.click(box.x + box.width / 2, box.y + box.height - 5);
      assert.equal(await page.locator('[data-workspace="steps"][data-view="insights"]').getAttribute("aria-pressed"), "true");
    } finally { await context.close(); }
  }
});

test("overview card hovers outline the whole card and mobile tabs use desktop underline styling", async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  try {
    await page.goto(origin);
    await page.evaluate(() => { data.nutrition.stepGoal = 10000; renderOverview(); });
    for (const id of ["overviewStepsPanel", "overviewDietPanel"]) {
      const card = page.locator(`#${id}`);
      await card.hover();
      assert.equal(await card.evaluate((element) => getComputedStyle(element).borderTopColor), "rgb(220, 20, 60)");
    }
    const insight = page.locator(".weekly-insight").first();
    await insight.hover();
    assert.equal(await insight.evaluate((element) => getComputedStyle(element).borderTopColor), "rgb(220, 20, 60)");
    assert.equal(await page.locator("#weeklyInsightsPanel").evaluate((element) => getComputedStyle(element).borderTopColor), "rgb(53, 53, 53)");
    await page.locator("#overviewWorkout").hover();
    assert.equal(await page.locator("#overviewWorkout").evaluate((element) => getComputedStyle(element).borderTopColor), "rgb(220, 20, 60)");
    await page.locator('[data-mobile-page="tracking"]').click();
    await page.locator("#mobileTrackingSelect").selectOption("body");
    const active = page.locator('#measurementTabs [data-measurement-tab="weightNavelMeasurements"]');
    assert.equal(await active.evaluate((element) => getComputedStyle(element).backgroundColor), "rgb(10, 10, 10)");
    assert.equal(await active.evaluate((element) => getComputedStyle(element).borderBottomColor), "rgb(220, 20, 60)");
    const logger = page.locator('[data-workspace="body"][data-view="loggers"]');
    assert.equal(await logger.evaluate((element) => getComputedStyle(element).backgroundColor), "rgb(10, 10, 10)");
    assert.equal(await logger.evaluate((element) => getComputedStyle(element).borderBottomColor), "rgb(220, 20, 60)");
  } finally { await context.close(); }
});

test("clickable card arrows share size and color and mobile buttons suppress tap highlighting", async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: mobileUserAgent });
  const page = await context.newPage();
  try {
    await page.goto(origin);
    for (const selector of ["#overviewWeightCard .card-arrow", "#overviewWorkout .card-arrow", "#overviewStrengthCard .card-arrow",
      "#overviewWeeklyCard .card-arrow", "#overviewDietLink .card-arrow", "#viewSteps .insight-arrow", ".weekly-insight.phase .insight-arrow"]) {
      const arrow = page.locator(selector);
      const style = await arrow.evaluate((element) => {
        const style = getComputedStyle(element);
        return [style.width, style.height, style.color, element.getAttribute("stroke-width")];
      });
      assert.deepEqual(style, ["24px", "24px", "rgb(163, 163, 163)", "2"]);
    }
    assert.equal(await page.locator("#mobileNav button").first().evaluate((element) => getComputedStyle(element).webkitTapHighlightColor), "rgba(0, 0, 0, 0)");
    await page.locator('[data-mobile-page="meals"]').click();
    const frame = page.frameLocator("#mealPlansPage");
    await frame.locator("#meal-empty").waitFor();
    assert.equal(await frame.locator("#create-diet-phase").evaluate((element) => getComputedStyle(element).webkitTapHighlightColor), "rgba(0, 0, 0, 0)");
  } finally { await context.close(); }
});

test("meal cards stay closed except for a timed meal close to now", async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  try {
    await page.goto(origin);
    await page.locator('[data-mobile-page="meals"]').click();
    const frame = page.frameLocator("#mealPlansPage");
    await frame.locator("#meal-empty").waitFor();
    await frame.locator("#meal-empty").evaluate(() => {
      const day = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][new Date().getDay()];
      const date = new Date(); date.setMinutes(date.getMinutes() + 10);
      const near = `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
      window.renderMealPlans({ phases: [{ key: "phase", name: "Phase" }], current: "phase", plans: { phase: { id: "plan", name: "Plan", days: {
        [day]: { items: [{ id: "untimed", name: "Untimed", totals: {} }, { id: "near", name: "Near", time: near, totals: {} }] },
      } } }, metrics: [], labels: {}, units: {} }, true);
    });
    const cards = frame.locator("#phase-meals .meal-card");
    assert.equal(await cards.nth(0).getAttribute("data-expanded"), "false");
    assert.equal(await cards.nth(1).getAttribute("data-expanded"), "true");
    assert.deepEqual(await frame.locator("#meal-plan-content").evaluate(() => [mealTimeWindow("9:00–9:30 AM"), mealTimeWindow("2:00–3:00 PM"), mealTimeWindow("invalid")]), [[540, 570], [840, 900], null]);
    assert.equal(await cards.nth(1).locator(".meal-chevron").evaluate((element) => element.getBoundingClientRect().width), 24);
    assert.deepEqual(await frame.locator("#meal-plan-content").evaluate(() => {
      const direction = new Date().getHours() === 0 ? 1 : -1;
      const format = (offset) => { const date = new Date(); date.setMinutes(date.getMinutes() + offset * direction); return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`; };
      return [nearbyMeal([{ time: format(60) }]), nearbyMeal([{ time: format(61) }])];
    }), [0, -1]);
    await frame.locator("#meal-plan-content").evaluate(() => {
      const day = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][new Date().getDay()];
      const far = new Date(); far.setHours(far.getHours() + 4);
      const farTime = `${String(far.getHours()).padStart(2, "0")}:${String(far.getMinutes()).padStart(2, "0")}`;
      window.renderMealPlans({ phases: [{ key: "phase", name: "Phase" }], current: "phase", plans: { phase: { id: "plan", name: "Plan", days: {
        [day]: { items: [{ id: "untimed", name: "Untimed", totals: {} }, { id: "far", name: "Far", time: farTime, totals: {} }] },
      } } }, metrics: [], labels: {}, units: {} }, true);
    });
    assert.equal(await cards.nth(0).getAttribute("data-expanded"), "false");
    assert.equal(await cards.nth(1).getAttribute("data-expanded"), "false");
  } finally { await context.close(); }
});

test("workout history omits missing sets without leaving dashes or extra separators", async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  try {
    await seedRoutine(page);
    await page.goto(origin);
    await page.evaluate(() => {
      const data = JSON.parse(localStorage.getItem("fitness-tracker-v1"));
      data.exerciseModes = { Planks: "timed", "Pull-ups": "bodyweight-load" };
      data.sessions = [
        { date: "2026-12-19", day: "Monday", exercise: "Bench Press", sets: [[null, null], [50, 8], [null, null], [55, 6], [null, null]] },
        { date: "2026-12-19", day: "Monday", exercise: "Pull-ups", sets: [[null, null], [null, 10]] },
        { date: "2026-12-19", day: "Monday", exercise: "Squat", sets: [[null, null]] },
        { date: "2026-12-19", day: "Monday", exercise: "Planks", sets: [[null, null], [null, 45]] },
      ];
      localStorage.setItem("fitness-tracker-v1", JSON.stringify(data));
    });
    await page.reload();
    await page.locator('[data-mobile-page="tracking"]').click();
    await page.locator('[data-workspace="strength"][data-view="history"]').click();
    const rows = page.locator("#history tr");
    assert.deepEqual(await rows.nth(0).locator(".history-set").allTextContents(), ["50 kg × 8", "55 kg × 6"]);
    assert.deepEqual(await rows.nth(1).locator(".history-set").allTextContents(), ["bodyweight × 10"]);
    assert.deepEqual(await rows.nth(2).locator(".history-set").allTextContents(), []);
    assert.deepEqual(await rows.nth(3).locator(".history-set").allTextContents(), ["45 sec"]);
    assert.equal(await page.locator("#history").textContent().then((text) => text.includes("—")), false);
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
    assert.equal(await page.locator('#milestoneList [data-group="training"] .milestone-phases').evaluate((element) => getComputedStyle(element).backgroundColor), "rgba(0, 0, 0, 0)");
    await page.locator('[data-workspace="milestones"][data-view="achievement"]').click();
    assert.match(await page.locator('#milestoneList [data-group="achievement"] .milestone-empty').textContent(), /No personal achievements yet/);
    assert.equal(await page.locator('#milestoneList [data-group="achievement"] .milestone-achievements').evaluate((element) => getComputedStyle(element).backgroundColor), "rgba(0, 0, 0, 0)");
  } finally {
    await context.close();
  }
});

test("overview insight icons retain status colors and phase progress uses the accent", async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  try {
    await page.goto(origin);
    assert.equal(await page.locator(".weekly-insight.progression svg").first().evaluate((element) => getComputedStyle(element).color), "rgb(74, 222, 128)");
    if (await page.locator("#toggleWeeklyInsights").isVisible()) await page.locator("#toggleWeeklyInsights").click();
    assert.equal(await page.locator(".weekly-insight.records svg").first().evaluate((element) => getComputedStyle(element).color), "rgb(192, 132, 252)");
    assert.equal(await page.locator(".weekly-insight.plateaus svg").first().evaluate((element) => getComputedStyle(element).color), "rgb(248, 113, 113)");
    assert.equal(await page.locator(".weekly-insight.progression .insight-arrow").evaluate((element) => getComputedStyle(element).color), "rgb(163, 163, 163)");
    assert.equal(await page.locator("#overviewPhaseFill").evaluate((element) => getComputedStyle(element).backgroundColor), "rgb(220, 20, 60)");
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
      assert.equal(await page.locator(".tracker-header h1").first().textContent(), "Vantage");
      assert.equal(await page.locator("#overviewTitle").textContent(), "Overview");
      assert.equal(await page.locator("#showTracker").textContent(), "Home");
      assert.equal(await page.evaluate(() => typeof Chart), "function");
      assert.equal(await page.locator("#trackerPage").isVisible(), true);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);

      await page.locator('.overview-shortcuts [data-jump-tab="body"]').evaluate((button) => button.click());
      await page.locator("#bodyWeight").fill("150.5");
      await page.locator("#navel").fill("81");
      await page.locator("#saveBody").click();
      assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("fitness-tracker-v1")).body[0].weight), 150.5);
      await page.locator('.overview-shortcuts [data-jump-tab="strength"]').evaluate((button) => button.click());
      await page.locator("#workoutRows tr").first().locator("input").first().fill("55");
      await page.locator("#workoutRows tr").first().locator("input").nth(1).fill("10");
      await page.locator("#saveWorkout").click();
      assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("fitness-tracker-v1")).sessions[0].sets[0][0]), 55);

      await page.locator("#showRoutine").evaluate((button) => button.click());
      const routine = page.frameLocator("#routinePage");
      await routine.locator("h1").waitFor();
      assert.equal(await routine.locator("h1").textContent(), "Routine");
      await routine.locator('#routine-week-days [data-weekday="Monday"]').click();
      await routine.locator("article").filter({ hasText: "Bench Press" }).first().locator(".routine-edit-settings").click();
      assert.equal(await routine.locator("#editDialog").isVisible(), true);
      await routine.locator("#cancelEdit").click();
      await page.locator("#showMealPlans").evaluate((button) => button.click());
      const meals = page.frameLocator("#mealPlansPage");
      await meals.locator("#meal-empty").waitFor();
      assert.equal(await meals.locator("#meal-empty").isVisible(), true);
      await page.locator("#showSettings").evaluate((button) => button.click());
      const download = page.waitForEvent("download");
      await page.locator("#export").evaluate((button) => button.click());
      assert.match((await download).suggestedFilename(), /^vantage-backup-\d{4}-\d{2}-\d{2}\.json$/);

      await context.setOffline(true);
      await page.reload();
      await page.locator("#overviewWeight").waitFor();
      assert.equal(await page.evaluate(() => typeof Chart), "function");
      assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("fitness-tracker-v1")).body[0].weight), 150.5);
      await page.locator("#showRoutine").evaluate((button) => button.click());
      await routine.locator("h1").waitFor();
      assert.equal(await routine.locator("h1").textContent(), "Routine");
      assert.deepEqual(errors, []);
      assert.deepEqual(external, []);
    } finally {
      await context.close();
    }
  });
}
