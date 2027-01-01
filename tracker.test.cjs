const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const html = fs.readFileSync(path.join(__dirname, "tracker.html"), "utf8");
const section = (start, end) => html.slice(html.indexOf(start), html.indexOf(end));
const elements = new Map();
class Element {
  constructor() { this.children = []; this.textContent = ""; this.style = {}; this.dataset = {}; }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  setAttribute(key, value) { this[key] = value; }
  getAttribute(key) { return this[key] ?? null; }
  querySelector(selector) {
    if (selector === "h4" ? this.tag === "h4" : this.className?.split(" ").includes(selector.slice(1))) return this;
    for (const child of this.children) {
      const match = child.querySelector(selector);
      if (match) return match;
    }
    return null;
  }
}
const tag = (name, className) => {
  const node = new Element();
  node.tag = name;
  node.className = className;
  return node;
};
const element = (id) => {
  if (!elements.has(id)) elements.set(id, new Element());
  return elements.get(id);
};
let confirmation = true, confirmationMessage = "", saveError = null;
const context = vm.createContext({
  window: {},
  localStorage: { getItem: () => null },
  document: { createElement: (name) => tag(name), createElementNS: (_, name) => tag(name), getElementById: element },
  $: element,
  confirm: (message) => { confirmationMessage = message; return confirmation; },
  structuredClone,
  dateSort: (a, b) => a.date.localeCompare(b.date),
  fmt: (value) => value == null ? "—" : Number(value).toFixed(1),
  initialData: JSON.parse(fs.readFileSync(path.join(__dirname, "vantage-backup.json"), "utf8")),
  data: { milestones: {}, milestoneEndDates: {}, body: [], nutrition: { plans: [], phasePlans: {}, daily: [] }, settings: { chartColors: {} },
    milestoneGroups: JSON.parse(fs.readFileSync(path.join(__dirname, "vantage-backup.json"), "utf8")).milestoneGroups,
    routine: JSON.parse(fs.readFileSync(path.join(__dirname, "vantage-backup.json"), "utf8")).routine },
  milestoneToday: () => new Date("2026-12-19T00:00:00Z"),
  today: () => "2026-12-19",
  save: () => { if (saveError) throw saveError; },
  bodyweightExercises: new Set(["Reverse Crunches"]),
  routineStrengthMuscles: new Map(),
  timeOnlyExercises: new Set(["Planks"]),
  weightedTimeExercises: new Set(["Farmer's Carries"]),
  optionalWeightExercises: new Set(["Dips", "Pull-ups", "Hanging Leg Raises"]),
  optionalRepsExercises: new Set(["Hanging Leg Raises"]),
  fullBodyWeightExercises: new Set(["Dips", "Pull-ups"]),
  strengthLineStyle: {},
});
vm.runInContext([
  section("      let dayExercises =", "      let bodyweightExercises ="),
  section("      function workoutKey(", "      function workoutSetDone("),
  section("      function workoutSetDone(", "      function previousWorkoutWeight("),
  section("      const weightUnit =", "      function applyWeightUnitLabels("),
  section("      const base =", "      let data;"),
  section("      const exerciseVariationFamilies =", "      let exerciseCatalog ="),
  section("      function routineWeekStart(", "      function routinePartId("),
  section("      function latestExerciseSession(", "      function renderWorkoutDays("),
  section("      const splitLabels =", "      const chartDefaults ="),
  section("      const chartDefaults =", "      function routineSettings("),
  section("      const routineFieldConfigKey =", "      function routineSettingsValid("),
  section("      function routineSettingsValid(", "      function settingsValid("),
  section("      function settingsValid(", "      function personalProfileValid("),
  section("      const strengthGroupColors =", "      const muscleFields ="),
  section("      function muscleNavelRatios(", "      function renderMuscleRatios("),
  section("      function personalProfileValid(", "      function renderPersonalProfile("),
  section("      const milestoneGroups =", "      const nutritionDays ="),
  section("      const nutritionDays =", "      data.nutrition = nutritionMigrate("),
  section("      const chartWeekDays =", "      function chartViewport(") + "\nglobalThis.chartWeekDays = chartWeekDays;",
  section("      function dateLabel(", "      function previousWeekDate("),
  section("      function utcDate(", "      function milestoneToday("),
  section("      function milestoneElapsed(", "      function updateMilestone("),
  section("      const plateauThreshold", "      function loadSession("),
  section("      function nutritionHistory(", "      function renderMaintenanceCalories("),
  section("      function strengthProgressTooltip(", "      function strength("),
  section("      function estimatedOneRepMax(", "      let recordMaxExercises ="),
  section("      let recordMaxExercises =", "      function calculatePersonalRecords("),
  section("      function calculatePersonalRecords(", "      function sessionStrength("),
  section("      function sessionStrength(", "      function overallStrengthProgress("),
  section("      function overallStrengthProgress(", "      function calculateTimeOnWeight("),
  section("      function exerciseMetric(", "      function appendHistoryRow("),
  section("      function weekStart(", "      function averageWeeklyWeightChange("),
  section("      function averageWeeklyWeightChange(", "      function renderOverview("),
  section("      function renderOverviewWorkout(", "      function renderOverview("),
  section("      const fitnessEventColors =", "      function renderStats("),
  section("      function waterWeightRows(", "      function renderWaterWeight("),
  section("      const backupName =", "      let autoBackupName =") + "\nglobalThis.backupName = backupName; globalThis.backupDate = backupDate; globalThis.backupExpired = backupExpired;",
  "\nglobalThis.waterLitres = waterLitres; globalThis.waterDisplay = waterDisplay; globalThis.waterText = waterText; globalThis.waterUnit = waterUnit; globalThis.muscleFields = ['chest', 'shoulders'];",
].join("\n"), context);

const today = "2026-12-19";
const date = (day) => `2026-12-${String(day).padStart(2, "0")}`;
test("water and journal data validate and preserve their independent records", () => {
  assert.equal(context.fitnessJournalValid([{ id: "entry", date: today, text: "Great session", category: "Training" }]), true);
  assert.equal(context.fitnessJournalValid([{ id: "entry", date: today, text: "", category: "Training" }]), false);
  assert.equal(context.fitnessJournalValid([{ id: "entry", date: "invalid", text: "Note", category: "Training" }]), false);
  assert.equal(context.waterLitres(1, "gal"), 3.785411784);
  assert.equal(context.waterDisplay(3.785411784, "gal"), 1);
  assert.equal(context.waterLitres(16, "oz"), 0.473176473);
  assert.equal(context.waterDisplay(0.473176473, "oz"), 16);
  assert.equal(context.settingsValid({ waterUnit: "oz" }), true);
  assert.equal(context.nutritionRecord({ water: 2 }), false);
  assert.equal(context.nutritionRecord({ water: 2, totals: { calories: 2000 } }), true);
  assert.equal(context.dailyHistoryWithout({ date: today, water: 2, steps: 100 }, "nutrition").steps, 100);
  assert.equal(context.dailyHistoryWithout({ date: today, water: 2, steps: 100 }, "nutrition").water, undefined);
  assert.equal(context.dailyHistoryWithout({ date: today, water: 2, steps: 100 }, "steps").water, 2);
});

test("routine sharing excludes personal data and validates editable settings", () => {
  const routine = [{ day: "Monday", exercises: [{ name: "Bench", sets: 3, min: 8, max: 12 }] }];
  const settings = { Bench: { "Current Weight": "40", "__vantage_fields__": JSON.stringify([{ label: "Handle", value: "2" }]) }, Other: { Seat: "3" } };
  const shared = context.routineShareEntry({ name: "Shared", split: "custom", routine, weeks: {} }, settings);
  assert.deepEqual(Object.keys(shared.settings), ["Bench"]);
  assert.equal(shared.type, "vantage-routine");
  assert.equal(context.routineSettingsValid(settings), true);
  assert.equal(context.routineSettingsValid({ Bench: { "__vantage_fields__": "invalid" } }), false);
  assert.equal(context.routineSettingsValid({ Bench: { "__vantage_fields__": JSON.stringify([{ label: "Seat", value: "3" }, { label: "seat", value: "4" }]) } }), false);
  assert.equal(context.routineImportEntry(shared).name, "Shared");
  assert.throws(() => context.routineImportEntry({ ...shared, settings: { Other: {} } }), /unknown exercise/);
  const legacy = context.routineImportEntry({ ...shared, routine: [{ day: "Monday", exercises: [{ name: "Pull-ups", sets: 3, min: 8, max: 12 }] }],
    settings: { "Pull-ups": { "Current Weight": "5" } } });
  assert.equal(legacy.routine[0].exercises[0].name, "Pull-ups (Neutral Grip)");
  assert.equal(legacy.settings["Pull-ups (Neutral Grip)"]["Current Weight"], "5");
});

test("legacy exercise variations migrate history, routines and settings without mixing explicit variants", () => {
  const target = {
    sessions: [{ exercise: "Hanging Leg Raises" }, { exercise: "Pull-ups" }, { exercise: "Pull-ups (Overhand Grip)" }],
    exercises: ["Hanging Leg Raises", "Pull-ups", "Pull-ups (Neutral Grip)"],
    routine: [{ exercises: [{ name: "Hanging Leg Raises", trackerExercise: "Hanging Leg Raises" }, { name: "Pull-Ups", trackerExercise: "Pull-ups" }] }],
    routineSettings: { "Hanging Leg Raises": { Seat: "2" }, "Pull-Ups": { "Current Weight": "10" } },
    exerciseModes: { "Pull-ups": "bodyweight-load", "Hanging Leg Raises": "optional-reps" },
    goals: [{ exercise: "Pull-ups" }],
  };
  assert.equal(context.migrateExerciseVariations(target), true);
  assert.deepEqual(target.sessions.map((row) => row.exercise), ["Hanging Leg Raises (Knees to Chest)", "Pull-ups (Neutral Grip)", "Pull-ups (Overhand Grip)"]);
  assert.deepEqual(Array.from(target.exercises), ["Hanging Leg Raises (Knees to Chest)", "Pull-ups (Neutral Grip)"]);
  assert.equal(target.routine[0].exercises[1].name, "Pull-ups (Neutral Grip)");
  assert.equal(target.routineSettings["Hanging Leg Raises (Knees to Chest)"].Seat, "2");
  assert.equal(target.exerciseModes["Pull-ups (Neutral Grip)"], "bodyweight-load");
  assert.equal(target.goals[0].exercise, "Pull-ups (Neutral Grip)");
  assert.equal(context.migrateExerciseVariations(target), false);
});

test("diet phase planning starts with maintenance and adds breaks only when needed", () => {
  const plan = context.dietPhasePlanPreview({ start: date(1), current: 180, goal: 170, maintenance: 2400, rate: 0.5, breaks: true });
  assert.equal(plan[0].kind, "maintenance");
  assert.equal(plan[0].end, date(14));
  assert.equal(plan[1].kind, "cut");
  assert.equal(plan[1].start, date(15));
  assert.equal(plan[1].target, 172.8);
  assert.equal(plan.some((phase) => phase.name.includes("Diet Break")), true);
  assert.equal(plan.at(-1).target, 170);
  assert.equal(plan[1].weekly, -0.9);
  assert.equal(plan[1].weeklyUnit, "percent");
  assert.equal(plan[1].weeklyValue, -0.5);
  const bulk = context.dietPhasePlanPreview({ start: date(1), current: 150, goal: 160, maintenance: 2300, rate: 1, breaks: false });
  assert.equal(bulk[1].kind, "bulk");
  assert.equal(bulk[1].weekly, 1.5);
  assert.equal(bulk.some((phase) => phase.name.includes("Diet Break")), false);
  assert.equal(context.dietPhasePlanPreview({ start: date(1), current: 150, goal: 150, maintenance: 2300 }).length, 1);
  assert.equal(context.dietPhasePlanPreview({ start: date(1), current: 150, goal: 0, maintenance: 2300 }), null);
  const pounds = context.dietPhasePlanPreview({ start: date(1), current: 180, goal: 170, maintenance: 2400, rate: 0.25, rateUnit: "lb", breaks: false });
  assert.equal(pounds[1].weekly, -0.25);
  assert.equal(pounds[1].weeklyUnit, "lb");
  assert.equal(context.dietPlannerRateConvert(0.5, "percent", "lb", 180), 0.9);
  assert.equal(context.dietPlannerRateConvert(0.9, "lb", "percent", 180), 0.5);
  const guide = context.dietPlannerGuideRows("bulk");
  assert.equal(guide[0].strategy, "Lean Bulk");
  assert.equal(guide[0].daily, "Surplus varies with weight");
  assert.equal(guide[0].weekly, "About 0.18% BW");
  assert.equal(guide[0].muscle, "60–100% of weekly gain");
  assert.equal(guide[0].fat, "0–40% of weekly gain");
  const tailored = context.dietPlannerGuideRows("bulk", 180);
  assert.equal(tailored[0].daily, "+160 kcal");
  assert.equal(tailored[0].weekly, "0.32 lb (~0.18% BW)");
  assert.equal(tailored[0].muscle, "0.19–0.32 lb");
  const cut = context.dietPlannerGuideRows("cut", 180);
  assert.equal(cut[0].daily, "−160 kcal");
  assert.equal(cut[1].weekly, "0.9 lb (~0.5% BW)");
  assert.equal(cut[2].fat, "1.02–1.21 lb");
  assert.equal(cut[3].muscle, "0.18–0.54 lb");
  assert.equal(context.dietPlannerGuideRows("cut", 180, "kg")[1].weekly, "0.41 kg (~0.5% BW)");
});

test("activity suggestions require five recent step days and use their average", () => {
  const logs = Array.from({ length: 7 }, (_, index) => ({ date: date(13 + index), steps: 8000 }));
  assert.equal(context.dietPlannerActivitySuggestion(logs.slice(0, 4), today), null);
  assert.equal(context.dietPlannerActivitySuggestion(logs.slice(0, 5), today).value, "1.55");
  assert.equal(context.dietPlannerActivitySuggestion(logs, today).label, "Moderately Active");
  assert.equal(context.dietPlannerActivitySuggestion(logs.map((row) => ({ ...row, steps: 4000 })), today).label, "Sedentary");
  assert.equal(context.dietPlannerActivitySuggestion(logs.map((row) => ({ ...row, steps: 6000 })), today).label, "Lightly Active");
  assert.equal(context.dietPlannerActivitySuggestion(logs.map((row) => ({ ...row, steps: 11000 })), today).label, "Very Active");
});

test("water and weight compare same-day readings and only adjacent-day changes", () => {
  const rows = context.waterWeightRows([{ date: date(18), weight: 170 }, { date: date(19), weight: 171 }, { date: date(21), weight: 169 }],
    [{ date: date(17), water: 0 }, { date: date(18), water: 2 }, { date: date(19), water: 3 }], date(21));
  assert.deepEqual(Array.from(rows, (row) => [row.date, row.water, row.weight, row.change]), [
    [date(17), 0, null, null], [date(18), 2, 170, 1], [date(19), 3, 171, null], [date(21), null, 169, null],
  ]);
});

test("data quality excludes missing steps and dated backups retain only the last 30 days", () => {
  assert.equal(context.backupName("2026-12-19"), "vantage-backup-2026-12-19.json");
  assert.equal(context.backupExpired("vantage-backup-2026-11-18.json", today), true);
  assert.equal(context.backupExpired("vantage-backup-2026-11-19.json", today), false);
  assert.equal(context.backupExpired("vantage-backup.json", today), false);
  assert.equal(context.backupExpired("notes.json", today), false);
  const previous = context.data;
  context.data = { ...previous, journal: [], routine: [], body: [{ date: today, weight: 170 }], muscleMeasurements: [], nutrition: { ...previous.nutrition, daily: [{ date: today, mode: "manual", totals: { calories: 2000 } }] } };
  try {
    assert.equal(context.fitnessDataQuality().steps, 0);
    assert.equal(context.fitnessDataQuality().nutrition, 1);
    assert.equal(context.fitnessDataQuality().weight, 1);
    assert.equal(context.fitnessNotificationItems().some((item) => item.title === "Steps not logged"), true);
    assert.equal(context.fitnessNotificationItems().some((item) => item.title === "Nutrition not logged"), false);
  } finally { context.data = previous; }
});

test("measurement reminders honor separate frequencies and clear when logged", () => {
  const previous = context.data;
  context.data = { ...previous, settings: { bodyMeasurementFrequency: "daily", muscleMeasurementFrequency: "weekly" },
    body: [], muscleMeasurements: [] };
  try {
    assert.equal(context.fitnessMeasurementDue(today, "body"), true);
    assert.equal(context.fitnessMeasurementDue(today, "muscle"), true);
    assert.equal(context.fitnessMeasurementDue("2026-12-26", "muscle"), true);
    context.data.body = [{ date: today, weight: 170 }];
    context.data.muscleMeasurements = [{ date: today, chest: 100 }];
    assert.equal(context.fitnessMeasurementDue(today, "body"), false);
    assert.equal(context.fitnessMeasurementDue(today, "muscle"), false);
    assert.equal(context.fitnessMeasurementDue("2026-12-25", "muscle"), false);
    assert.equal(context.fitnessMeasurementDue("2026-12-26", "muscle"), true);
    context.data.settings.muscleMeasurementFrequency = "never";
    assert.equal(context.fitnessMeasurementDue("2026-12-26", "muscle"), false);
    context.data.settings.muscleMeasurementFrequency = "monthly";
    assert.equal(context.fitnessMeasurementDue("2027-01-19", "muscle"), true);
  } finally { context.data = previous; }
});

test("data quality counts saved workouts once even when not every set is marked done or the routine moved", () => {
  const previous = [context.data.routine, context.data.routineWeeks, context.data.sessions];
  const routine = [{ day: "Monday", id: "upper", exercises: [{ name: "Bench", sets: 3 }, { name: "Row", sets: 3 }] }];
  try {
    context.data.routine = routine; context.data.routineWeeks = {};
    const dates = ["2026-11-23", "2026-11-30", "2026-12-07", "2026-12-14"];
    context.data.sessions = dates.flatMap((date) => [
      { date, day: "Monday", workout: "upper", exercise: "Bench", sets: [[20, 8]], done: [false] },
      { date, day: "Monday", workout: "upper", exercise: "Row", sets: [[20, 8]], done: [false] },
    ]);
    assert.equal(context.fitnessDataQuality().completed, 4);
    assert.equal(context.fitnessDataQuality().scheduled, 4);
    assert.equal(context.routineWorkoutComplete(routine[0], dates[3]), false);
    context.data.sessions.push({ date: "2026-12-16", day: "Wednesday", workout: "upper", exercise: "Bench", sets: [[20, 8]], done: [false] });
    assert.equal(context.fitnessDataQuality().completed, 5);
    assert.equal(context.fitnessDataQuality().scheduled, 5);
    context.data.sessions.push({ date: "2026-12-17", day: "Thursday", exercise: "Legacy", sets: [[20, 8]] });
    context.data.sessions.push({ date: "2026-12-18", day: "Friday", exercise: "Empty", sets: [[null, null]], done: [false] });
    assert.equal(context.fitnessDataQuality().completed, 6);
    context.data.sessions.push({ date: "2026-12-19", day: "Saturday", exercise: "Marked", sets: [], done: [true] });
    assert.equal(context.fitnessDataQuality().completed, 7);
  } finally { [context.data.routine, context.data.routineWeeks, context.data.sessions] = previous; }
});
const session = (exercise, day, sets) => ({ exercise, date: date(day), sets });
const run = (exercise, sessions) => context.calculateExercisePlateaus(sessions, today)
  .find((result) => result.exercise === exercise);

test("muscle strength uses the routine's primary groups and progression counts comparable increases", () => {
  const groups = context.routineMuscleGroups([{ exercises: [{ name: "Bench", primaryMuscles: ["Chest"] }, { name: "Row", primaryMuscles: ["Back"] }] }], new Map());
  assert.deepEqual([...groups.keys()], ["Chest", "Back"]);
  const sessions = [
    { exercise: "Bench", date: date(1), sets: [[20, 8], [20, 8]] },
    { exercise: "Bench", date: date(8), sets: [[25, 7], [25, 7]] },
    { exercise: "Bench", date: date(15), sets: [[25, 8], [25, 8]] },
    { exercise: "Bench", date: date(16), sets: [[25, 9]] },
  ];
  const changes = context.muscleStrengthChanges(sessions, [], groups, "all", today);
  assert.equal(changes.find((group) => group.label === "Chest").change > 0, true);
  assert.equal(changes.find((group) => group.label === "Back").change, null);
  assert.match(changes[0].reasons[0].previous, /20 kg × 8 reps/);
  assert.match(changes[0].reasons[0].current, /25 kg × 9 reps/);
  const frequency = context.progressionFrequency(sessions, "all", today, ["Bench"]);
  assert.equal(frequency.weight, 1);
  assert.equal(frequency.reps, 1);
  assert.equal(context.progressionFrequency(sessions, "all", today, ["Row"]).weight, 0);
  const decreased = context.muscleStrengthChanges([
    { exercise: "Bench", date: date(1), sets: [[25, 8]] },
    { exercise: "Bench", date: date(8), sets: [[20, 8]] },
  ], [], groups, "all", today)[0];
  assert.equal(decreased.change < 0, true);
  assert.match(decreased.reasons[0].previous, /25 kg/);
  assert.match(decreased.reasons[0].current, /20 kg/);
  assert.equal(decreased.reasons[0].change < 0, true);
});

test("goals use recorded baselines, do not complete without data, and track bodyweight reps", () => {
  const previous = context.data;
  context.data = { ...previous, sessions: [
    { exercise: "Bench", date: date(1), sets: [[30, 8]] },
    { exercise: "Bench", date: date(8), sets: [[45, 8]] },
    { exercise: "Reverse Crunches", date: date(1), sets: [[null, 10]] },
    { exercise: "Reverse Crunches", date: date(8), sets: [[null, 15]] },
  ], body: [{ date: date(1), weight: 180 }, { date: date(8), weight: 170 }], muscleMeasurements: [] };
  try {
    const strength = { type: "strength", exercise: "Bench", target: 60, baseline: 45, baselineMode: "auto" };
    assert.equal(context.journeyGoalBaseline(strength), 30);
    assert.equal(context.journeyGoalProgress(strength, context.journeyGoalCurrent(strength)).percent, 75);
    const legacy = { ...strength, baselineMode: undefined };
    assert.equal(context.journeyGoalBaseline(legacy), 30);
    assert.equal(context.journeyGoalProgress({ ...strength, baselineMode: "explicit" }, 45).percent, 75);
    assert.equal(context.journeyGoalProgress({ ...strength, target: 100 }, 50).percent, 50);
    const weight = { type: "weight", target: 160, baseline: 170, baselineMode: "auto" };
    assert.equal(context.journeyGoalProgress(weight, context.journeyGoalCurrent(weight)).percent, 160 / 170 * 100);
    assert.equal(context.journeyGoalProgress({ type: "weight", target: 100 }, 90).percent, 90);
    assert.equal(context.journeyGoalProgress({ type: "weight", target: 100 }, 110).complete, false);
    assert.equal(context.journeyGoalProgress({ type: "weight", target: 100, baseline: 90 }, 110).complete, true);
    assert.deepEqual({ ...context.journeyGoalProgress(weight, null) }, { percent: 0, complete: false, available: false });
    const reps = { type: "strength", exercise: "Reverse Crunches", target: 20, baseline: 10, baselineMode: "auto" };
    assert.equal(context.journeyGoalMetric(reps), "reps");
    assert.equal(context.journeyGoalCurrent(reps), 15);
    assert.equal(context.journeyGoalProgress(reps, 15).percent, 75);
    assert.equal(context.journeyGoalUnit(reps), "reps");
  } finally { context.data = previous; }
});

test("progression weight history shows first and last dates, gaps and time to the next weight", () => {
  const sessions = [
    { exercise: "Bench", date: date(1), sets: [[25, 8], [30, 8]] },
    { exercise: "Bench", date: date(8), sets: [[30, 10]] },
    { exercise: "Bench", date: date(15), sets: [[35, 8]] },
    { exercise: "Bench", date: date(19), sets: [[35, 9]] },
    { exercise: "Removed", date: date(2), sets: [[40, 8]] },
    { exercise: "Reverse Crunches", date: date(3), sets: [[null, 10]] },
  ];
  const history = context.progressionWeightHistory(sessions, "all", today, ["Bench", "Reverse Crunches"]);
  assert.equal(history.length, 1);
  assert.equal(history[0].exercise, "Bench");
  assert.deepEqual({ ...history[0].entries[0] }, { weight: 30, first: date(1), last: date(8), days: 7, next: 35,
    nextDate: date(15), gap: 7, transition: 14, ongoing: false, elapsed: null });
  assert.deepEqual({ ...history[0].entries[1] }, { weight: 35, first: date(15), last: date(19), days: 4, next: null,
    nextDate: null, gap: null, transition: null, ongoing: true, elapsed: 4 });
  assert.equal(context.progressionWeightHistory(sessions, "7", today, ["Bench"])[0].entries[0].weight, 30);
  assert.equal(context.progressionWeightHistory(sessions, "all", today, ["Removed"])[0].exercise, "Removed");
});

test("profile calculations and physique ratios require valid inputs and use the latest prior navel", () => {
  assert.equal(context.personalAge("2000-12-20", today), 25);
  assert.equal(context.personalAge("2000-12-19", today), 26);
  assert.equal(context.personalCalculations({ height: 180, birthDate: "2000-01-01", gender: "male" }, 180).bmi.toFixed(1), "25.2");
  assert.equal(context.personalCalculations({ height: 180, birthDate: "2000-01-01", gender: "other" }, 180).bmr, null);
  const ratios = context.muscleNavelRatios([{ date: date(5), shoulders: 120, chest: 100 }, { date: date(12), chest: 110 }],
    [{ date: date(4), navel: 80 }, { date: date(9), navel: 85 }], today);
  assert.equal(ratios[0].ratio, 1.5);
  assert.equal(ratios[1].ratio, 110 / 85);
  assert.equal(context.muscleNavelRatios([{ date: date(5), chest: 100 }], [], today)[1].ratio, null);
});

test("lifetime totals count workouts once and completed cuts and bulks separately", () => {
  const source = { sessions: [
    { date: date(1), day: "Monday", workout: "upper", exercise: "Bench", sets: [[20, 8], [20, 8]] },
    { date: date(1), day: "Monday", workout: "upper", exercise: "Row", sets: [[20, 6]] },
    { date: date(2), day: "Tuesday", workout: "lower", exercise: "Squat", sets: [[20, 8]] },
  ], body: [], nutrition: { daily: [{ date: date(1), steps: 100 }, { date: date(1), steps: 150 }] },
    workoutDurations: { [`${date(1)}|upper`]: 45 },
    milestoneGroups: [{ type: "diet", items: [["cut", "Cut", "cut"], ["bulk", "Bulk", "bulk"], ["future", "Future", "cut"]] }],
    milestones: { cut: date(1), bulk: date(2), future: date(3) },
    milestoneEndDates: { cut: date(2), bulk: date(3), future: "2027-01-01" } };
  const result = context.lifetimeStatistics(source, today);
  assert.equal(result.workouts, 2);
  assert.equal(result.exerciseSessions, 3);
  assert.equal(result.sets, 4);
  assert.equal(result.reps, 30);
  assert.equal(result.steps, 150);
  assert.equal(result.minutes, 45);
  assert.equal(result.cuts, 1);
  assert.equal(result.bulks, 1);
  assert.equal(result.dietPhases, 2);
  assert.deepEqual({ ...result.since }, { workouts: date(1), exerciseSessions: date(1), sets: date(1), reps: date(1),
    minutes: date(1), steps: date(1), personalRecords: date(1), dietPhases: date(1), cuts: date(1), bulks: date(2), experience: date(1) });
  assert.deepEqual({ ...result.firstCompleted }, { dietPhases: date(2), cuts: date(2), bulks: date(3) });
});

test("lifetime workouts include unchecked saved sets and training time only includes explicit workout durations", () => {
  const source = { sessions: [
    { date: date(1), day: "Monday", exercise: "Bench", sets: [[20, 8]], done: [false] },
    { date: date(1), workout: "Monday", exercise: "Row", sets: [[20, 8]] },
    { date: date(2), day: "Tuesday", exercise: "Planks", sets: [[null, 120]] },
    { date: date(3), day: "Wednesday", exercise: "Bench", sets: [[null, null]], done: [true] },
  ], body: [], nutrition: { daily: [] }, milestoneGroups: [] };
  const result = context.lifetimeStatistics(source, today);
  assert.equal(result.workouts, 2);
  assert.equal(result.exerciseSessions, 3);
  assert.equal(result.minutes, 0);
  assert.equal(result.since.minutes, null);
  assert.equal(context.lifetimeStatistics({ ...source, workoutDurations: { [`${date(2)}|Tuesday`]: 60 } }, today).minutes, 60);
});

test("lifetime since dates use each statistic's first data and retain zero-valued step tracking", () => {
  const source = { sessions: [
    { date: date(2), exercise: "Planks", day: "Monday", sets: [[null, 60]] },
    { date: date(7), exercise: "Bench", day: "Monday", sets: [[20, 8]] },
  ], body: [], nutrition: { daily: [{ date: date(3), steps: 0 }] },
    workoutDurations: { [`${date(10)}|Monday`]: 45, "invalid|Monday": 30 },
    milestoneGroups: [{ type: "training", items: [["training", "Training"]] }, { type: "diet", items: [["maintenance", "Maintenance", "maintenance"], ["cut", "Cut", "cut"]] }],
    milestones: { training: date(1), maintenance: date(4), cut: date(6) }, milestoneEndDates: { maintenance: date(8), cut: date(12) } };
  const result = context.lifetimeStatistics(source, today);
  assert.deepEqual({ ...result.since }, { workouts: date(2), exerciseSessions: date(2), sets: date(2), reps: date(7),
    minutes: date(10), steps: date(3), personalRecords: date(2), dietPhases: date(4), cuts: date(6), bulks: null, experience: date(1) });
  assert.deepEqual({ ...result.firstCompleted }, { dietPhases: date(8), cuts: date(12), bulks: null });
  assert.equal(result.dietPhases, 2);
  const empty = context.lifetimeStatistics({ sessions: [], body: [], nutrition: { daily: [] }, milestoneGroups: [] }, today);
  assert.equal(Object.values(empty.since).every((value) => value === null), true);
});

test("goals retain completion dates and find the first recorded date that reached the target", () => {
  const previous = context.data;
  context.data = { ...previous, sessions: [
    { date: date(1), exercise: "Bench", day: "Monday", sets: [[40, 8]] },
    { date: date(8), exercise: "Bench", day: "Monday", sets: [[50, 8]] },
    { date: date(15), exercise: "Bench", day: "Monday", sets: [[45, 8]] },
  ], body: [{ date: date(1), weight: 180 }, { date: date(8), weight: 170 }, { date: date(15), weight: 175 }],
    nutrition: { daily: [{ date: date(1), steps: 400 }, { date: date(8), steps: 600 }] },
    milestoneGroups: [{ type: "diet", items: [["cut", "Cut", "cut"]] }], milestones: { cut: date(1) }, milestoneEndDates: { cut: date(8) } };
  try {
    const strength = { type: "strength", exercise: "Bench", target: 50 };
    assert.equal(context.journeyGoalCompletionDate(strength), date(8));
    assert.deepEqual({ ...context.journeyGoalProgress({ ...strength, completedDate: date(8) }, 45) }, { percent: 100, complete: true, available: true });
    assert.equal(context.journeyGoalCompletionDate({ type: "weight", target: 170, baseline: 180 }), date(8));
    assert.equal(context.journeyGoalCompletionDate({ type: "steps", target: 1000 }), date(8));
    assert.equal(context.journeyGoalCompletionDate({ type: "workouts", target: 2 }), date(8));
    assert.equal(context.journeyGoalCompletionDate({ type: "cuts", target: 1 }), date(8));
    assert.equal(context.journeyGoalCompletionDate({ type: "strength", exercise: "Bench", target: 60 }), null);
    assert.equal(context.journeyGoalsValid([{ id: "goal", ...strength, completedDate: date(8) }]), true);
    assert.equal(context.journeyGoalsValid([{ id: "goal", ...strength, completedDate: "invalid" }]), false);
  } finally { context.data = previous; }
});

test("routine splits require a distinct weekday for every workout", () => {
  assert.equal(context.routineAssignmentsValid("upper-lower", {
    Monday: "Upper A", Tuesday: "Lower A", Thursday: "Upper B", Friday: "Lower B",
  }), true);
  assert.equal(context.routineAssignmentsValid("upper-lower", {
    Monday: "Upper A", Tuesday: "Lower A", Thursday: "Upper B",
  }), false);
  assert.equal(context.routineAssignmentsValid("upper-lower", {
    Monday: "Upper A", Tuesday: "Lower A", Thursday: "Upper B", Friday: "Upper B",
  }), false);
  assert.equal(context.routineAssignmentsValid("push-pull-legs", {
    Monday: "Push A", Tuesday: "Pull A", Wednesday: "Legs A", Thursday: "Push B", Friday: "Pull B", Saturday: "Legs B",
  }), true);
  assert.equal(context.routineAssignmentsValid("full-body", { Monday: "Full Body A", Wednesday: "Full Body B", Friday: "Full Body C" }), true);
  assert.equal(context.routineAssignmentsValid("full-body-5", {
    Monday: "Full Body A", Tuesday: "Full Body B", Wednesday: "Full Body C", Thursday: "Full Body D", Friday: "Full Body E",
  }), true);
  assert.equal(context.routineAssignmentsValid("custom", {}), false);
  assert.equal(context.routineAssignmentsValid("custom", { Saturday: "custom" }), true);
});

test("routine libraries preserve the legacy active split and keep independent routine weeks", () => {
  const routine = [{ day: "Monday", title: "Upper A", exercises: [] }];
  const value = { routine, routineSplit: "upper-lower", routineWeeks: { "2026-12-14": { Monday: ["upper-a"] } } };
  context.routineLibraryMigrate(value);
  assert.equal(value.routines.length, 1);
  assert.equal(value.routines[0].name, "Upper / Lower");
  assert.equal(value.routines[0].id, value.activeRoutine);
  assert.equal(value.routines[0].weeks["2026-12-14"].Monday[0], "upper-a");
  assert.equal(context.routineLibraryValid(value.routines), true);
  assert.equal(context.routineLibraryValid([{ ...value.routines[0], routine: {} }]), false);
  assert.equal(context.routineLibraryValid([value.routines[0], value.routines[0]]), false);
});

test("BMI reference ranges identify every adult category and exclude children from highlighting", () => {
  assert.equal(context.bmiCategory(18.49).label, "Underweight");
  assert.equal(context.bmiCategory(18.5).label, "Healthy weight");
  assert.equal(context.bmiCategory(24.99).label, "Healthy weight");
  assert.equal(context.bmiCategory(25).label, "Overweight");
  assert.equal(context.bmiCategory(30).label, "Obesity class I");
  assert.equal(context.bmiCategory(35).label, "Obesity class II");
  assert.equal(context.bmiCategory(40).label, "Obesity class III");
  assert.equal(context.bmiCategory(null), null);
});

test("multiple meal plans belong to their phase while active assignments can point to a different saved plan", () => {
  const plans = [{ id: "one", name: "One", phase: "startedCut", days: {} },
    { id: "two", name: "Two", phase: "startedCut", days: {} }, { id: "other", name: "Other", phase: "startedLeanBulk", days: {} }];
  const nutrition = context.nutritionMigrate({ plans, phasePlans: { startedCut: "two" }, daily: [] });
  assert.deepEqual(Array.from(context.nutritionPhasePlans("startedCut", nutrition), (plan) => plan.id), ["one", "two"]);
  assert.equal(context.nutritionAssignedPlan("2026-12-15", nutrition, { startedCut: "2026-12-01" }, {}).id, "two");
  assert.equal(context.nutritionDataValid(nutrition), true);
  assert.equal(context.nutritionDataValid({ ...nutrition, plans: [{ ...plans[0], phase: "missing" }] }), false);
});

test("saved meals migrate from existing plans and copies keep independent IDs", () => {
  const meal = { id: "old", name: "Breakfast", time: "8 AM", ingredientRows: [{ name: "Egg", amount: 2, unit: "whole" }], totals: { calories: 140 } };
  const nutrition = context.nutritionMigrate({ plans: [{ id: "plan", name: "Plan", days: {
    Monday: { items: [meal] }, Tuesday: { items: [{ ...meal, id: "different" }] },
    Wednesday: { items: [{ ...meal, id: "variant", ingredientRows: [{ name: "Egg", amount: 3, unit: "whole" }], totals: { calories: 210 } }] },
  } }], phasePlans: {}, daily: [] });
  assert.equal(nutrition.savedMeals.length, 2);
  assert.equal(nutrition.savedMeals[0].name, "Breakfast");
  assert.equal(nutrition.savedMeals[0].time, "8 AM");
  assert.equal(context.nutritionDataValid(nutrition), true);
  assert.equal(context.nutritionDataValid({ ...nutrition, savedMeals: [nutrition.savedMeals[0], nutrition.savedMeals[0]] }), false);
  const copy = context.nutritionMealCopy(nutrition.savedMeals[0]);
  assert.notEqual(copy.id, nutrition.savedMeals[0].id);
  assert.equal(copy.templateId, nutrition.savedMeals[0].id);
  copy.ingredientRows[0].amount = 4;
  assert.equal(nutrition.savedMeals[0].ingredientRows[0].amount, 2);
  assert.equal(context.nutritionMigrate({ ...nutrition, savedMeals: [] }).savedMeals.length, 0);
});

test("saved meals sort alphabetically and recover source phase labels for older libraries", () => {
  const groups = [{ type: "diet", items: [["cut", "Cut"], ["bulk", "Bulk"]] }];
  const meal = (id, name) => ({ id, name, ingredientRows: [], totals: {} });
  const nutrition = context.nutritionMigrate({ plans: [
    { id: "phase-cut", name: "Cut Plan", days: { Monday: { items: [meal("old-z", "Zebra"), meal("old-a", "Apple")] } } },
    { id: "phase-bulk", name: "Bulk Plan", days: { Monday: { items: [meal("old-a-copy", "Apple")] } } },
  ], phasePlans: {}, daily: [], savedMeals: [meal("old-z", "Zebra"), meal("old-a", "Apple"), meal("manual", "Banana")] }, groups);
  assert.deepEqual(Array.from(context.nutritionMealsAlphabetical(nutrition.savedMeals), (item) => item.name), ["Apple", "Banana", "Zebra"]);
  assert.deepEqual(Array.from(context.nutritionMealPhases(nutrition.savedMeals[1], nutrition, groups), (phase) => phase.name), ["Cut", "Bulk"]);
  assert.deepEqual(Array.from(context.nutritionMealPhases(nutrition.savedMeals[2], nutrition, groups)), []);
  assert.equal(context.nutritionSavedMealsValid([{ ...meal("id", "Meal"), phases: [{ key: "cut", name: "Cut" }] }]), true);
  assert.equal(context.nutritionSavedMealsValid([{ ...meal("id", "Meal"), phases: [{ key: "cut" }] }]), false);
  assert.deepEqual(Array.from(context.nutritionMealsAlphabetical([meal("1", "Meal 1 – Protein Shake"), meal("2", "Meal 2 – Avocado Toast")]), (item) => item.id), ["2", "1"]);
});

test("unilateral sets preserve each side and normalize for workout statistics", () => {
  const set = { left: [20, 8], right: [22.5, 7], leftDone: true, rightDone: false };
  assert.equal(context.workoutSides(set), set);
  assert.deepEqual(Array.from(context.workoutSetEntries([set, [25, 6]]), (entry) => [...entry]), [[20, 8], [22.5, 7], [25, 6]]);
  assert.equal(context.workoutSideHasValue({ left: [null, null], right: [null, null] }), false);
  assert.equal(context.workoutSideHasValue(set), true);
  assert.equal(context.settingsValid({ weightUnit: "lb" }), true);
  assert.equal(context.settingsValid({ weightUnit: "stone" }), false);
  assert.equal(context.settingsValid({ weightUnit: "kg", bodyWeightUnit: "lb" }), true);
  assert.equal(context.settingsValid({ bodyWeightUnit: "stone" }), false);
  assert.equal(context.displayWeight(10), 10);
  context.data.settings.weightUnit = "lb";
  try {
    assert.equal(context.displayWeight(10), 22.046226218);
    assert.equal(context.storedWeight(22.046226218), 10);
    assert.equal(context.weightText(10), "22.05 lb");
    context.data.settings.bodyWeightUnit = "kg";
    assert.equal(context.displayWeight(100, "lb"), 100 / 2.2046226218);
    assert.equal(context.storedWeight(100 / 2.2046226218, "lb"), 100);
    assert.equal(context.bodyUnit(), "kg");
  } finally { delete context.data.settings.weightUnit; delete context.data.settings.bodyWeightUnit; }
});

test("comparison finds each exercise's last session across workout days", () => {
  const sessions = [
    { exercise: "Bench Press", day: "Monday", date: "2026-12-01", workout: "upper-a" },
    { exercise: "Bench Press", day: "Friday", date: "2026-12-18", workout: "lower-a" },
    { exercise: "Squat", day: "Tuesday", date: "2026-12-20" },
    { exercise: "Bench Press", day: "Monday", date: "2026-12-21" },
  ];
  assert.equal(context.latestExerciseSession("Bench Press", "2026-12-21", sessions), sessions[1]);
  assert.equal(context.latestExerciseSession("Squat", "2026-12-21", sessions), sessions[2]);
  assert.equal(context.latestExerciseSession("Unknown", "2026-12-21", sessions), null);
});

test("moving workouts swaps occupied days and keeps legacy logs attached to their workout", () => {
  const routine = [
    { day: "Monday", title: "Monday – Upper A", exercises: [{ name: "Bench Press" }] },
    { day: "Tuesday", title: "Tuesday – Lower A", exercises: [{ name: "Squat" }] },
  ];
  const sessions = [{ day: "Monday", date: "2026-12-01", exercise: "Bench Press" }, { day: "Tuesday", date: "2026-12-02", exercise: "Squat" }];
  const moved = context.moveRoutineDay(routine, "Monday", "Tuesday", "upper-lower");
  assert.deepEqual(Array.from(moved, (day) => [day.day, day.title, day.exercises[0].name]), [
    ["Monday", "Monday – Lower A", "Squat"], ["Tuesday", "Tuesday – Upper A", "Bench Press"],
  ]);
  assert.equal(context.moveRoutineDay(routine, "Monday", "Monday", "upper-lower"), null);
  assert.equal(context.moveRoutineDay(routine, "Monday", "Not a day", "upper-lower"), null);
  const tagged = context.tagRoutineSessions(routine, sessions, "upper-lower");
  assert.deepEqual(Array.from(tagged, (session) => [session.day, session.workout]), [["Monday", "upper-a"], ["Tuesday", "lower-a"]]);
  const free = context.moveRoutineDay(routine, "Monday", "Wednesday", "upper-lower");
  assert.deepEqual(Array.from(free, (day) => day.day), ["Tuesday", "Wednesday"]);
  assert.equal(free[1].title, "Wednesday – Upper A");
  const previous = context.data.routine;
  try {
    context.data.routine = moved;
    context.data.routineSplit = "upper-lower";
    assert.equal(context.sessionMatchesDay(tagged[0], "Tuesday"), true);
    assert.equal(context.sessionMatchesDay(tagged[0], "Monday"), false);
    assert.equal(context.sessionMatchesDay(tagged[1], "Monday"), true);
  } finally {
    context.data.routine = previous;
    delete context.data.routineSplit;
  }
});

test("weekly routine overrides are isolated, allow double days and validate unique workouts", () => {
  const routine = [{ day: "Monday", title: "Upper A", exercises: [] }, { day: "Tuesday", title: "Lower A", exercises: [] }];
  const weeks = { "2026-12-07": { Tuesday: ["upper-a", "lower-a"] } };
  assert.equal(context.routineWeekStart("2026-12-13"), "2026-12-07");
  assert.equal(context.routineWeeksValid(weeks), true);
  assert.equal(context.routineWeeksValid({ "2026-12-07": { Monday: ["upper-a"], Tuesday: ["upper-a"] } }), false);
  assert.deepEqual(Array.from(context.routineForDate("2026-12-08", routine, "upper-lower", weeks), (day) => day.day),
    ["Tuesday::upper-a", "Tuesday::lower-a"]);
  assert.deepEqual(Array.from(context.routineForDate("2026-12-14", routine, "upper-lower", weeks), (day) => day.day),
    ["Monday", "Tuesday"]);
  assert.equal(context.routineForDate("2026-12-08", routine, "upper-lower", { "2026-12-07": {} }).length, 0);
  assert.equal(context.routineDayLabel({ day: "Tuesday", title: "Monday – Upper A" }, "custom"), "Tuesday · Upper A");
  assert.equal(context.routineDayLabel({ day: "Wednesday::lower-a", title: "Tuesday - Lower A" }, "custom"), "Wednesday · Lower A");
  assert.equal(context.routineTitle({ day: "Friday", title: "Thursday · Lower B" }), "Lower B");
});

test("moved workouts retain their identity for comparisons and legacy logs", () => {
  const routine = [{ day: "Monday", title: "Upper A", exercises: [{ name: "Bench Press" }] },
    { day: "Tuesday", title: "Lower A", exercises: [{ name: "Squat" }] }];
  const previous = [context.data.routine, context.data.routineSplit, context.data.routineWeeks];
  try {
    context.data.routine = routine; context.data.routineSplit = "upper-lower";
    context.data.routineWeeks = { "2026-12-07": { Tuesday: ["upper-a", "lower-a"] } };
    const upper = { date: "2026-12-08", day: "Tuesday", workout: "upper-a", exercise: "Bench Press" };
    const lower = { date: "2026-12-08", day: "Tuesday", workout: "lower-a", exercise: "Squat" };
    assert.equal(context.sessionMatchesDay(upper, "Monday", "2026-12-08"), true);
    assert.equal(context.sessionMatchesDay(upper, "Tuesday", "2026-12-08"), false);
    assert.equal(context.sessionMatchesDay(lower, "Tuesday", "2026-12-08"), true);
    assert.equal(context.sessionMatchesDay({ ...upper, workout: undefined }, "Monday", "2026-12-08"), true);
    assert.equal(context.sessionMatchesDay({ ...lower, workout: undefined }, "Tuesday", "2026-12-08"), true);
    context.data.routineWeeks = { "2026-12-07": { Tuesday: ["upper-a"] } };
    assert.equal(context.routineForDate("2026-12-08")[0].day, "Tuesday::upper-a");
    assert.equal(context.sessionMatchesDay(upper, "Monday", "2026-12-08"), true);
    assert.equal(context.sessionMatchesDay(upper, "Tuesday", "2026-12-08"), false);
  } finally { [context.data.routine, context.data.routineSplit, context.data.routineWeeks] = previous; }
});

test("custom routine workout IDs stay stable when moved and legacy saved IDs still match", () => {
  const routine = [{ day: "Monday", title: "Upper A", exercises: [{ name: "Bench Press" }] },
    { day: "Tuesday", title: "Lower A", exercises: [{ name: "Squat" }] }];
  const previous = [context.data.routine, context.data.routineSplit, context.data.routineWeeks];
  try {
    context.data.routine = routine; context.data.routineSplit = "custom";
    context.data.routineWeeks = { "2026-12-21": { Tuesday: ["Monday"], Wednesday: ["Tuesday"] } };
    const moved = context.routineForDate("2026-12-23")[1];
    assert.equal(moved.day, "Wednesday::Tuesday");
    assert.equal(context.routineDayId(moved, "custom"), "Tuesday");
    for (const workout of ["Tuesday", "Wednesday::Tuesday", "Wednesday", undefined]) {
      const session = { date: "2026-12-23", day: "Wednesday", workout, exercise: "Squat" };
      assert.equal(context.sessionMatchesDay(session, "Tuesday", "2026-12-23"), true);
    }
  } finally { [context.data.routine, context.data.routineSplit, context.data.routineWeeks] = previous; }
});

test("named custom splits migrate to upper-lower and correct colliding weekday workout IDs", () => {
  const routine = [
    { day: "Monday", title: "Monday – Upper A", exercises: [{ name: "Bench Press" }] },
    { day: "Tuesday", title: "Tuesday – Lower A", exercises: [{ name: "Squat" }] },
    { day: "Thursday", title: "Thursday – Upper B", exercises: [] },
    { day: "Friday", title: "Friday – Lower B", exercises: [] },
  ];
  const value = { routine, routineSplit: "custom", routineWeeks: { "2026-12-21": { Tuesday: ["Monday"], Wednesday: ["Tuesday"] } },
    sessions: [{ date: "2026-12-22", day: "Tuesday", workout: "Tuesday", exercise: "Bench Press" },
      { date: "2026-12-23", day: "Wednesday", workout: "Wednesday::Tuesday", exercise: "Squat" }] };
  assert.equal(context.migrateRoutineSplit(value), true);
  assert.equal(value.routineSplit, "upper-lower");
  assert.deepEqual(Array.from(value.routine, (day) => day.id), ["upper-a", "lower-a", "upper-b", "lower-b"]);
  assert.deepEqual(Array.from(value.routineWeeks["2026-12-21"].Tuesday), ["upper-a"]);
  assert.deepEqual(Array.from(value.sessions, (session) => session.workout), ["upper-a", "lower-a"]);
  assert.equal(context.migrateRoutineSplit(value), false);
});

test("step stats ignore missing days and calculate daily totals and seven-day averages", () => {
  const stats = context.stepStats([{ date: "2026-12-18", steps: 7000 }, { date: "2026-12-19", steps: 9000 }], "2026-12-19", 7);
  assert.equal(stats.total, 16000);
  assert.equal(stats.average, 8000);
  assert.equal(stats.highest, 9000);
  assert.equal(stats.logged, 2);
  assert.equal(stats.points[0].steps, null);
  assert.equal(stats.points.at(-1).average, 8000);
});

test("step stats support current phase and all time without inventing missing days", () => {
  const previous = context.data.milestones.startedCut;
  context.data.milestones.startedCut = "2026-12-18";
  try {
    const rows = [{ date: "2026-12-01", steps: 3000 }, { date: "2026-12-18", steps: 7000 }, { date: "2026-12-19", steps: 9000 }];
    const phase = context.stepStats(rows, "2026-12-19", "phase");
    assert.equal(phase.period, 2);
    assert.equal(phase.total, 16000);
    const all = context.stepStats(rows, "2026-12-19", "all");
    assert.equal(all.period, 19);
    assert.equal(all.total, 19000);
    assert.equal(all.logged, 3);
    assert.equal(all.points[1].steps, null);
  } finally {
    if (previous == null) delete context.data.milestones.startedCut;
    else context.data.milestones.startedCut = previous;
  }
});

test("automatic steps replace daily totals without accumulating syncs or overriding manual records", () => {
  const previous = context.data.nutrition.daily;
  context.data.nutrition.daily = [{ date: today, mode: "manual", steps: 47, stepsSource: "automatic" },
    { date: date(18), mode: "manual", steps: 100, stepsSource: "manual" }];
  try {
    assert.equal(context.mergeAutomaticSteps({ [today]: 62, [date(18)]: 150 }), true);
    assert.equal(context.data.nutrition.daily.find((row) => row.date === today).steps, 62);
    assert.equal(context.data.nutrition.daily.find((row) => row.date === date(18)).steps, 100);
    assert.equal(context.mergeAutomaticSteps({ [today]: 62 }), false);
  } finally { context.data.nutrition.daily = previous; }
});

test("automatic sync refreshes a focused unchanged steps field without overwriting an unsaved edit", async () => {
  const previous = context.data.nutrition.daily;
  const field = element("nutritionDaySteps");
  const oldValue = field.value;
  const oldFocus = context.document.activeElement;
  const oldDate = element("stepsDayDate").value;
  const oldCapacitor = context.window.Capacitor;
  const oldRenderers = [context.nutritionHistory, context.renderSteps, context.renderStepsHistory, context.renderOverview, context.checkCurrentStepGoal];
  context.nutritionHistory = context.renderSteps = context.renderStepsHistory = context.renderOverview = () => {};
  context.checkCurrentStepGoal = async () => {};
  context.window.Capacitor = { isNativePlatform: () => true, Plugins: { VantageSteps: { status: async () => ({
    enabled: true, supported: true, permission: true, days: { [today]: 62 },
  }) } } };
  context.document.activeElement = field;
  element("stepsDayDate").value = today;
  field.value = "47";
  context.data.nutrition.daily = [{ date: today, mode: "manual", steps: 47, stepsSource: "automatic" }];
  try {
    await context.syncAutomaticSteps();
    assert.equal(String(field.value), "62");
    context.data.nutrition.daily = [{ date: today, mode: "manual", steps: 62, stepsSource: "automatic" }];
    field.value = "80";
    context.window.Capacitor.Plugins.VantageSteps.status = async () => ({
      enabled: true, supported: true, permission: true, days: { [today]: 75 },
    });
    await context.syncAutomaticSteps();
    assert.equal(field.value, "80");
    assert.equal(context.data.nutrition.daily[0].steps, 75);
  } finally {
    context.data.nutrition.daily = previous;
    field.value = oldValue;
    context.document.activeElement = oldFocus;
    element("stepsDayDate").value = oldDate;
    context.window.Capacitor = oldCapacitor;
    [context.nutritionHistory, context.renderSteps, context.renderStepsHistory, context.renderOverview, context.checkCurrentStepGoal] = oldRenderers;
  }
});

test("diet phase weight goals calculate total progress and signed weekly pace", () => {
  const phase = { key: "cut", start: "2026-12-01" };
  const rows = [{ date: "2026-12-01", weight: 180 }, { date: "2026-12-08", weight: 179 }, { date: "2026-12-15", weight: 178 }];
  const progress = context.dietPhaseGoalProgress(phase, { targetWeight: 175, weekly: -1 }, rows, "2026-12-15");
  assert.equal(progress.change, -2);
  assert.equal(progress.weekly, -1);
  assert.equal(progress.remaining, -3);
  assert.equal(progress.percent, 40);
  assert.equal(progress.pace, "On track");
  assert.match(context.dietPhaseGoalText(progress), /3\.0 lb to lose/);
  assert.equal(context.dietPhaseGoalProgress(phase, { weekly: -1 }, rows, "2026-12-15").target, null);
  assert.equal(context.dietPhaseGoalProgress(phase, { change: 5 }, rows, "2026-12-15").target, 185);
  assert.equal(context.dietPhaseGoalProgress(phase, { weekly: -1 }, [], "2026-12-15").available, false);
  assert.equal(context.dietPhaseGoalsValid({ startedCut: { targetWeight: 175, weekly: -1 } }), true);
  assert.equal(context.dietPhaseGoalsValid({ startedCut: { targetWeight: 0 } }), false);
});

test("weekly diet goals support body-weight percentages and phase-specific directions", () => {
  const cut = { key: "cut", start: "2026-12-01" };
  const bulk = { key: "bulk", start: "2026-12-01" };
  const maintenance = { key: "startedSecondMaintenance", start: "2026-12-01" };
  const cutRows = [{ date: "2026-12-01", weight: 180 }, { date: "2026-12-08", weight: 179.1 }, { date: "2026-12-15", weight: 178.2 }];
  const bulkRows = [{ date: "2026-12-01", weight: 180 }, { date: "2026-12-08", weight: 180.9 }];
  const cutGoals = context.dietPhaseGoalValues("175", "2", "0.5", "percent", "cut");
  assert.equal(cutGoals.change, -2);
  assert.equal(cutGoals.weekly, -0.5);
  assert.equal(cutGoals.weeklyUnit, "percent");
  const progress = context.dietPhaseGoalProgress(cut, cutGoals, cutRows, "2026-12-15");
  assert.ok(Math.abs(progress.weekly - -0.9) < 0.000001);
  assert.ok(Math.abs(progress.goalWeekly - -0.891) < 0.000001);
  assert.equal(progress.pace, "On track");
  assert.match(context.dietPhaseGoalText(progress), /Weekly goal: -0\.5% body weight\/week/);
  assert.match(context.dietPhaseGoalText(progress), /On track: -0\.51% body weight\/week/);
  const bulkGoals = context.dietPhaseGoalValues("", "", "-0.5", "percent", "bulk");
  assert.equal(bulkGoals.weekly, 0.5);
  assert.equal(context.dietPhaseGoalProgress(bulk, bulkGoals, bulkRows, "2026-12-08").pace, "On track");
  assert.equal(context.dietPhaseGoalProgress(cut, { weekly: -1 }, cutRows, "2026-12-15").goalWeekly, -1);
  assert.equal(context.dietPhaseGoalProgress(cut, { weekly: -0.5, weeklyUnit: "percent" }, cutRows, "2026-12-01").pace, null);
  assert.equal(context.dietPhaseGoalProgress(cut, { weekly: -0.5, weeklyUnit: "percent" }, [], "2026-12-15").available, false);
  assert.equal(context.dietPhaseGoalProgress(maintenance, { targetWeight: 175, weekly: -1 }, cutRows, "2026-12-15").available, false);
  assert.equal(Object.keys(context.dietPhaseGoalValues("175", "2", "0.5", "percent", "maintenance")).length, 0);
  assert.equal(context.dietPhaseGoalsValid({ startedCut: { weekly: -0.5, weeklyUnit: "percent" } }), true);
  assert.equal(context.dietPhaseGoalsValid({ startedCut: { weekly: -0.5, weeklyUnit: "invalid" } }), false);
  assert.equal(context.dietPhaseGoalsValid({ startedCut: { weekly: 101, weeklyUnit: "percent" } }), false);
  assert.equal(context.dietPhaseGoalsValid({ startedCut: { weeklyUnit: "percent" } }), false);
});

test("weekly weight changes preserve hundredths for targets and measured trends", () => {
  assert.equal(context.formatStatsChange(0.25, "lb"), "+0.25 lb");
  assert.equal(context.formatStatsChange(-0.25, "lb/week"), "-0.25 lb/week");
  assert.equal(context.formatDietWeekly(-0.25, "lb"), "-0.25 lb/week");
  assert.equal(context.formatDietWeekly(0.25, "percent"), "+0.25% body weight/week");
  const phase = { key: "startedCut", kind: "cut", start: "2026-12-01" };
  const rows = [{ date: "2026-12-01", weight: 180 }, { date: "2026-12-08", weight: 179.75 }];
  const progress = context.dietPhaseGoalProgress(phase, { targetWeight: 175, weekly: -0.25 }, rows, "2026-12-08");
  assert.equal(progress.weekly, -0.25);
  assert.match(context.dietPhaseGoalText(progress), /Weekly goal: -0\.25 lb\/week/);
  assert.match(context.dietPhaseGoalText(progress), /On track: -0\.25 lb\/week/);
  const graph = context.weightGoalGraph(phase, { targetWeight: 175, weekly: -0.25 }, rows, "2026-12-08");
  assert.equal(graph.available, true);
  assert.equal(graph.target[0], 175);
  assert.equal(graph.actual[0], 180);
  assert.equal(graph.projected[1], 179.75);
  assert.equal(graph.projected.at(-1), 179.25);
  assert.equal(graph.expected.at(-1), 179.25);
  assert.equal(context.weightGoalGraph(phase, { targetWeight: 175 }, [], "2026-12-08").available, true);
  assert.equal(context.weightGoalGraph(phase, { weekly: -0.25 }, rows, "2026-12-08").available, false);
});

test("saved maintenance baselines keep phase-specific values and history through clears", () => {
  const initial = { plans: [], phasePlans: {}, daily: [], maintenanceCalories: 2300 };
  assert.equal(context.maintenanceBaselineForPhase("startedCut", initial), 2300);
  const migrated = context.nutritionMigrate({ plans: [], phasePlans: {}, daily: [], maintenanceCalories: 2400,
    maintenanceBaselineHistory: [{ date: "2026-12-08", calories: 2400, phase: "startedCut" }] });
  assert.equal(context.maintenanceBaselineForPhase("startedCut", migrated), 2400);
  assert.equal(context.maintenanceBaselineForPhase("", migrated), 2400);
  const first = context.maintenanceBaselineSave(initial, "startedCut", 2400, "2026-12-01");
  const second = context.maintenanceBaselineSave(first, "startedCut", 2450, "2026-12-08");
  const third = context.maintenanceBaselineSave(second, "startedLeanBulk", 2700, "2026-12-09");
  assert.equal(context.maintenanceBaselineForPhase("startedCut", third), 2450);
  assert.equal(context.maintenanceBaselineForPhase("startedLeanBulk", third), 2700);
  assert.equal(context.maintenanceBaselineForPhase("startedSecondMaintenance", third), 2700);
  assert.equal(context.maintenanceBaselineForPhase("", third), 2700);
  const unassigned = context.maintenanceBaselineSave(third, "", 2600, "2026-12-10");
  assert.equal(context.maintenanceBaselineForPhase("", unassigned), 2600);
  assert.equal(context.maintenanceBaselineForPhase("", context.maintenanceBaselineSave(unassigned, "", null, "2026-12-11")), null);
  assert.equal(context.maintenanceBaselineHistoryRows(third, "startedCut").length, 2);
  assert.equal(context.maintenanceBaselineHistoryRows(third, "startedCut")[0].calories, 2450);
  const cleared = context.maintenanceBaselineSave(third, "startedCut", null, "2026-12-10");
  assert.equal(context.maintenanceBaselineForPhase("startedCut", cleared), null);
  assert.equal(context.maintenanceBaselineHistoryRows(cleared, "startedCut").length, 2);
  assert.equal(context.nutritionDataValid(third), true);
  assert.equal(context.nutritionDataValid({ ...third, maintenanceBaselines: { missing: 2400 } }), false);
  assert.equal(context.nutritionDataValid({ ...third, maintenanceBaselineHistory: [{ date: "2026-12-08", calories: 0 }] }), false);
});

test("maintenance history deletion clears only the active baseline and preserves older entries", () => {
  let nutrition = context.maintenanceBaselineSave({ plans: [], phasePlans: {}, daily: [] }, "startedCut", 2400, "2026-12-01");
  nutrition = context.maintenanceBaselineSave(nutrition, "startedCut", 2450, "2026-12-08");
  const older = context.maintenanceBaselineDelete(nutrition, 0);
  assert.equal(context.maintenanceBaselineHistoryRows(older).length, 1);
  assert.equal(context.maintenanceBaselineForPhase("startedCut", older), 2450);
  const latest = context.maintenanceBaselineDelete(nutrition, 1);
  assert.equal(context.maintenanceBaselineHistoryRows(latest).length, 1);
  assert.equal(context.maintenanceBaselineForPhase("startedCut", latest), null);
  assert.equal(context.maintenanceBaselineForPhase("", latest), null);
  assert.equal(context.nutritionDataValid(latest), true);
});

test("saved maintenance calculates weekly change without recorded or scenario steps", () => {
  const projection = context.dailyEnergyProjection({ calories: 2200, maintenance: 2400 });
  assert.equal(projection.adjustedMaintenance, 2400);
  assert.equal(projection.weekly, -0.4);
  assert.equal(context.dailyEnergyProjection({ calories: 2200, steps: 8000, maintenance: 2400 }).weekly, -0.4);
  assert.equal(context.dailyEnergyProjection({ calories: 2200, steps: 8000, baselineSteps: 6000, maintenance: 2400 }).weekly, -0.56);
});

test("meal ingredient rows preserve legacy portions and flexible plans default to scheduled", () => {
  const rows = context.nutritionIngredientRows({ ingredients: "Oats – 60g\nMilk – 400ml\nCinnamon – ½ tsp\nCustom ingredient" });
  assert.deepEqual(Array.from(rows, (row) => [row.name, row.amount, row.unit]),
    [["Oats", 60, "g"], ["Milk", 400, "ml"], ["Cinnamon", 0.5, "tsp"], ["Custom ingredient", null, "g"]]);
  assert.equal(context.nutritionIngredientText(rows), "Oats – 60g\nMilk – 400ml\nCinnamon – ½ tsp\nCustom ingredient");
});

test("meal portions accept fractions and only matching units are available for saved ingredients", () => {
  for (const [value, expected] of [["½", 0.5], ["1/2", 0.5], ["1 ½", 1.5], ["1 1/2", 1.5], ["¼", 0.25], ["¾", 0.75], ["0.5", 0.5], ["2", 2]]) {
    assert.equal(context.nutritionPortionAmount(value), expected);
  }
  assert.equal(Number.isNaN(context.nutritionPortionAmount("1/0")), true);
  assert.equal(Number.isNaN(context.nutritionPortionAmount("half")), true);
  assert.equal(context.nutritionIngredientText([{ name: "Egg", amount: 0.5, unit: "whole" }, { name: "Stock", amount: 1.5, unit: "cube" }]),
    "Egg – ½ whole\nStock – 1½ cube");
  const legacy = context.nutritionIngredientRows({ ingredients: "Egg – 1 1/2 whole\nStock – ½ cube" });
  assert.equal(legacy[0].amount, 1.5);
  assert.equal(legacy[1].amount, 0.5);
  const catalog = [
    { id: "egg", name: "Egg", amount: 1, unit: "whole", totals: { protein: 6 } },
    { id: "stock", name: "Stock", amount: 1, unit: "cube", totals: { protein: 2 } },
  ];
  assert.equal(context.nutritionIngredientsValid(catalog), true);
  assert.deepEqual(Array.from(context.nutritionIngredientUnitOptions(catalog[0]), ([unit]) => unit), ["whole"]);
  assert.deepEqual(Array.from(context.nutritionIngredientUnitOptions(catalog[1]), ([unit]) => unit), ["cube"]);
  assert.ok(context.nutritionIngredientUnitOptions(null).length > 2);
  assert.equal(context.nutritionIngredientTotals([{ name: "Egg", amount: 0.5, unit: "whole" }, { name: "Stock", amount: 0.5, unit: "cube" }], catalog).protein, 4);
  assert.equal(context.nutritionIngredientTotals([{ name: "Egg", amount: 0.5, unit: "cube" }], catalog).protein, undefined);
});

test("step goals migrate out of meal plans and remain independent of them", () => {
  const nutrition = context.nutritionMigrate({ plans: [{ id: "plan", name: "Plan", days: { Monday: { steps: 7500 } } }],
    phasePlans: {}, daily: [] });
  assert.equal(nutrition.stepGoal, 7500);
  assert.equal(nutrition.plans[0].days.Monday.steps, undefined);
  assert.equal(context.nutritionDataValid(nutrition), true);
  assert.equal(context.nutritionDataValid({ ...nutrition, stepGoal: 0 }), false);
  assert.equal(context.nutritionDataValid({ ...nutrition, stepGoal: 1.5 }), false);
  assert.equal(context.nutritionMigrate({ ...nutrition, stepGoal: null }).stepGoal, null);
  assert.equal(context.nutritionCopyPlanDay({ days: { Monday: { steps: 7500 }, Tuesday: {} } }, "Monday", "Tuesday"), false);
  const previous = context.data.nutrition;
  try {
    context.data.nutrition = nutrition;
    const stats = context.stepStats([{ date: today, steps: 8000 }], today, 7);
    assert.equal(stats.goals, 1);
    assert.equal(stats.reached, 1);
    assert.equal(stats.points.at(-1).goal, 7500);
    assert.equal(context.maintenanceStepTarget(), "7.5k");
  } finally { context.data.nutrition = previous; }
});

test("ingredient catalog scales grams from 100 g or custom reference weights and leaves unknown macros blank", () => {
  const catalog = [
    { id: "oats", name: "Oats", amount: 100, totals: { calories: 380, protein: 13, carbs: 68, sodium: 5 } },
    { id: "milk", name: "Milk", amount: 250, totals: { calories: 120, protein: 8, carbs: 12 } },
  ];
  const rows = [{ name: "Oats", amount: 50, unit: "g" }, { name: "Milk", ingredientId: "milk", amount: 125, unit: "g" }];
  const totals = context.nutritionIngredientTotals(rows, catalog, ["calories", "protein", "carbs", "sodium"]);
  assert.equal(totals.calories, 250);
  assert.equal(totals.protein, 10.5);
  assert.equal(totals.carbs, 40);
  assert.equal(totals.sodium, undefined);
  assert.equal(context.nutritionIngredientTotals([{ name: "Oats", amount: 100, unit: "ml" }], catalog).protein, undefined);
  assert.equal(context.nutritionIngredientTotals([{ name: "Unknown", amount: 100, unit: "g" }], catalog).protein, undefined);
  assert.equal(context.nutritionIngredientTotals([{ ingredientId: "missing", name: "Oats", amount: 100, unit: "g" }], catalog).protein, undefined);
  assert.equal(context.nutritionIngredientTotals([{ name: "Oats", amount: 100 }], catalog).protein, 13);
  const meal = { id: "meal", name: "Breakfast", ingredientRows: rows, totals: { fat: 3 } };
  const resolved = context.nutritionResolveEntry({ items: [meal] }, catalog);
  assert.equal(resolved.items[0].totals.protein, 10.5);
  assert.equal(resolved.items[0].totals.fat, 3);
  assert.equal(resolved.totals.protein, 10.5);
  assert.equal(meal.totals.protein, undefined);
});

test("ingredient catalog scales milliliters and grams independently using each reference unit", () => {
  const catalog = [
    { id: "oats", name: "Oats", amount: 100, unit: "g", totals: { calories: 380, protein: 13 } },
    { id: "milk", name: "Milk", amount: 250, unit: "ml", totals: { calories: 120, protein: 8, carbs: 12 } },
  ];
  const rows = [{ name: "Oats", amount: 50, unit: "g" }, { ingredientId: "milk", name: "Milk", amount: 125, unit: "ml" }];
  const totals = context.nutritionIngredientTotals(rows, catalog, ["calories", "protein", "carbs"]);
  assert.equal(totals.calories, 250);
  assert.equal(totals.protein, 10.5);
  assert.equal(totals.carbs, undefined);
  assert.equal(context.nutritionIngredientTotals([{ name: "Milk", amount: 500, unit: "ml" }], catalog).protein, 16);
  assert.equal(context.nutritionIngredientTotals([{ name: "Milk", amount: 125, unit: "g" }], catalog).protein, undefined);
  assert.equal(context.nutritionIngredientTotals([{ name: "Milk", amount: 125 }], catalog).protein, undefined);
  assert.equal(context.nutritionIngredientTotals([{ name: "Milk", amount: 125, unit: "tsp" }], catalog).protein, undefined);
  assert.equal(context.nutritionIngredientTotals([{ name: "Milk", amount: 0, unit: "ml" }], catalog).protein, 0);
  assert.equal(context.nutritionIngredientTotals([{ name: "Milk", amount: -1, unit: "ml" }], catalog).protein, undefined);
  assert.equal(context.nutritionIngredientUnit(catalog[0]), "g");
  assert.equal(context.nutritionIngredientUnit(catalog[1]), "ml");
  assert.equal(context.nutritionIngredientsValid(catalog), true);
  assert.equal(context.nutritionIngredientsValid([{ ...catalog[1], unit: "tsp" }]), true);
  assert.equal(context.nutritionIngredientsValid([{ ...catalog[1], unit: "invalid" }]), false);
  const resolved = context.nutritionResolveEntry({ items: [{ id: "meal", name: "Breakfast", ingredientRows: rows, totals: {} }] }, catalog);
  assert.equal(resolved.items[0].totals.protein, 10.5);
  assert.equal(resolved.totals.calories, 250);
});

test("nutrition label bounds are validated, scaled and summed without losing uncertainty", () => {
  for (const [input, expected] of [["<0.5", "<0.5"], [" < 0.50 ", "<0.5"], [".5", 0.5], ["0", 0], ["", null],
    ["<0", NaN], ["-0.5", NaN], [">0.5", NaN], ["<abc", NaN], ["0.5g", NaN]]) {
    const value = context.nutritionMetricValue(input);
    if (Number.isNaN(expected)) assert.equal(Number.isNaN(value), true);
    else assert.equal(value, expected);
  }
  const catalog = [
    { id: "oats", name: "Oats", amount: 100, totals: { fat: "<0.5", protein: 1 } },
    { id: "milk", name: "Milk", amount: 250, unit: "ml", totals: { fat: 0.5, protein: "<0.2" } },
  ];
  const rows = [{ name: "Oats", amount: 50 }, { name: "Milk", amount: 125, unit: "ml" }];
  const totals = context.nutritionIngredientTotals(rows, catalog, ["fat", "protein", "carbs"]);
  assert.equal(totals.fat, "<0.5");
  assert.equal(totals.protein, "<0.6");
  assert.equal(totals.carbs, undefined);
  assert.equal(context.nutritionIngredientTotals([{ name: "Oats", amount: 0 }], catalog).fat, 0);
  assert.equal(context.nutritionIngredientTotals([{ name: "Oats", amount: 1 }], catalog).fat, "<0.005");
  assert.equal(context.nutritionIngredientTotals([{ name: "Oats", amount: 100 }], catalog).fat, "<0.5");
  assert.equal(context.nutritionMetricSum(["<0.2", "<0.3"]), "<0.5");
  assert.equal(context.nutritionMetricSum(["<0.2", 0.1]), "<0.3");
  assert.equal(context.nutritionMetricSum([0.2, 0.3]), 0.5);
  assert.equal(context.nutritionMetricSum(["<0.5", null]), undefined);
  assert.equal(context.nutritionFormat("<0.5", "fat"), "<0.5 g");
  assert.equal(context.nutritionFormat("<0.005", "fat"), "<0.005 g");
  assert.equal(context.nutritionIngredientsValid(catalog), true);
  assert.equal(context.nutritionIngredientsValid([{ ...catalog[0], totals: { fat: "<0" } }]), false);
  assert.equal(context.nutritionIngredientsValid([{ ...catalog[0], totals: { fat: ">0.5" } }]), false);
  assert.equal(context.nutritionIngredientsValid([{ ...catalog[0], totals: { fat: -0.5 } }]), false);
  const resolved = context.nutritionResolveEntry({ items: [
    { id: "first", name: "First", ingredientRows: rows },
    { id: "second", name: "Second", totals: { fat: "<0.25", protein: 2 } },
  ] }, catalog);
  assert.equal(resolved.items[0].totals.fat, "<0.5");
  assert.equal(resolved.totals.fat, "<0.75");
  assert.equal(resolved.totals.protein, "<2.6");
  const nutrition = { plans: [{ id: "plan", name: "Plan", days: { Monday: { items: resolved.items } } }],
    phasePlans: {}, daily: [{ date: today, mode: "manual", totals: { fat: "<0.5" } }] };
  assert.equal(context.nutritionDataValid(nutrition), true);
  assert.equal(context.nutritionSummary([{ date: today, totals: { calories: "<100" } }, { date: today, totals: { calories: 200 } }], today).calories, 200);
});

test("nutrition macros and catalog are validated and backed up without losing optional values", () => {
  const nutrition = context.nutritionMigrate({ plans: [], phasePlans: {}, daily: [] });
  assert.deepEqual(Array.from(nutrition.macros), ["protein", "carbs", "fat", "fibre"]);
  nutrition.customMacros = [{ key: "custom-added-sugar", label: "Added Sugar", unit: "g" }];
  nutrition.macros.push("sodium", "custom-added-sugar");
  nutrition.ingredients = [{ id: "salted", name: "Salted food", amount: 25, totals: { sodium: 200, "custom-added-sugar": 2 } }];
  assert.equal(context.nutritionDataValid(nutrition), true);
  assert.equal(context.nutritionDataValid({ ...nutrition, ingredients: [nutrition.ingredients[0], { ...nutrition.ingredients[0], id: "duplicate" }] }), false);
  assert.equal(context.nutritionDataValid({ ...nutrition, ingredients: [{ ...nutrition.ingredients[0], unit: "ml" }] }), true);
  assert.equal(context.nutritionDataValid({ ...nutrition, ingredients: [{ ...nutrition.ingredients[0], unit: "invalid" }] }), false);
  assert.equal(context.nutritionDataValid({ ...nutrition, macros: ["unknown"] }), false);
  assert.equal(context.nutritionDataValid({ ...nutrition, customMacros: [{ key: "invalid", label: "Bad", unit: "g" }] }), false);
  const previous = context.data.nutrition;
  try {
    context.data.nutrition = nutrition;
    assert.deepEqual(Array.from(context.nutritionConfigure(nutrition)), ["calories", "protein", "carbs", "fat", "fibre", "sodium", "custom-added-sugar"]);
    assert.equal(context.nutritionFormat(200, "sodium"), "200 mg");
    assert.equal(context.nutritionIngredientTotals([{ name: "Salted food", amount: 50, unit: "g" }], nutrition.ingredients)["custom-added-sugar"], 4);
  } finally {
    context.data.nutrition = previous;
    context.nutritionConfigure(previous);
  }
  assert.equal(context.nutritionIngredientText([{ name: "Rice", amount: 100, unit: "g" }]), "Rice – 100g");
  assert.equal(context.nutritionPlanValid({ id: "flexible", name: "Flexible", scheduleMode: "choose", days: {} }), true);
  assert.equal(context.nutritionPlanValid({ id: "old", name: "Old", days: {} }), true);
  assert.equal(context.nutritionPlanValid({ id: "invalid", name: "Invalid", scheduleMode: "other", days: {} }), false);
});

test("initial baseline and four unchanged comparable sessions", () => {
  const exercise = "Bench Press";
  const sessions = [1, 2, 3, 4].map((day) => session(exercise, day, [[50, 8], [50, 8]]));
  assert.equal(run(exercise, sessions.slice(0, 1)).status, "insufficient");
  assert.equal(run(exercise, sessions.slice(0, 3)).status, "progressing");
  const result = run(exercise, sessions);
  assert.equal(result.status, "potential");
  assert.equal(result.stale, 4);
  assert.equal(context.plateauDetail(result, today), "No improvement in 4 sessions");
  sessions.push(session(exercise, 5, [[50, 8], [50, 8]]));
  assert.equal(run(exercise, sessions).stale, 5);
});

test("weight increases, same-weight rep totals, and new improvements reset the streak", () => {
  const exercise = "Bench Press";
  const sessions = [1, 2, 3, 4].map((day) => session(exercise, day, [[50, 8], [50, 8]]));
  sessions.push(session(exercise, 5, [[52.5, 6], [52.5, 6]]));
  assert.equal(run(exercise, sessions).status, "progressing");
  assert.equal(run(exercise, sessions).lastImprovement, date(5));
  sessions.push(session(exercise, 6, [[52.5, 7], [52.5, 6]]));
  assert.equal(run(exercise, sessions).lastImprovement, date(6));
  sessions.push(session(exercise, 7, [[52.5, 6], [52.5, 7]]));
  assert.equal(run(exercise, sessions).lastImprovement, date(6));
  sessions.push(session(exercise, 8, [[52.5, 6], [52.5, 7]]));
  sessions.push(session(exercise, 9, [[52.5, 6], [52.5, 7]]));
  sessions.push(session(exercise, 10, [[52.5, 6], [52.5, 7]]));
  assert.equal(run(exercise, sessions).status, "potential");
  assert.equal(run(exercise, sessions).stale, 4);
});

test("plateau detector explains weight, reps, duration and unchanged comparisons", () => {
  const exercise = "Bench Press";
  const weighted = [session(exercise, 1, [[50, 8], [50, 8]]), session(exercise, 2, [[52.5, 6], [52.5, 6]])];
  assert.match(run(exercise, weighted).reason, /Weight increased \(set 1: 50 kg → 52.5 kg; set 2: 50 kg → 52.5 kg\)/);
  weighted.push(session(exercise, 3, [[52.5, 7], [52.5, 6]]));
  assert.match(run(exercise, weighted).reason, /Total reps increased from 12 reps to 13 reps at 52.5 kg/);
  weighted.push(session(exercise, 4, [[52.5, 6], [52.5, 7]]));
  assert.match(run(exercise, weighted).reason, /matched the best comparable session/);
  assert.match(run(exercise, weighted).reason, /Reps changed between sets, but the total did not increase/);
  weighted.push(session(exercise, 5, [[50, 10], [50, 10]]));
  assert.match(run(exercise, weighted).reason, /lower weight do not count/);
  assert.match(run(exercise, weighted).improvementReason, /Total reps increased/);
  assert.equal(run(exercise, [session(exercise, 1, [[50, 8]])]).reason, "First comparable session; this sets the baseline for future comparisons.");
  assert.match(run(exercise, [session(exercise, 1, [[50, 8], [50, 8]]), session(exercise, 2, [[50, 8]])]).reason, /Set count changed from 2 to 1/);

  const optional = [session("Dips", 1, [[null, 8]]), session("Dips", 2, [[2.5, 6]])];
  assert.match(run("Dips", optional).reason, /Added weight increased \(set 1: bodyweight → 2.5 kg\)/);
  const carry = [session("Farmer's Carries", 1, [[30, 40]]), session("Farmer's Carries", 2, [[30, 45]])];
  assert.match(run("Farmer's Carries", carry).reason, /Total carry time increased from 40 seconds to 45 seconds at 30 kg/);
  const body = [session("Hanging Leg Raises", 1, [[null, 10]]), session("Hanging Leg Raises", 2, [[null, 12]])];
  assert.match(run("Hanging Leg Raises", body).reason, /Total reps increased from 10 reps to 12 reps at bodyweight/);
});

test("optional added weight, bodyweight reps, and timed exercises are supported", () => {
  const optional = [1, 2, 3, 4].map((day) => session("Dips", day, [[null, 8]]));
  assert.equal(run("Dips", optional).status, "potential");
  optional.push(session("Dips", 5, [[2.5, 6]]));
  assert.equal(run("Dips", optional).lastImprovement, date(5));
  optional.push(session("Dips", 6, [[null, 10]]));
  assert.equal(run("Dips", optional).lastImprovement, date(5));

  const body = [1, 2, 3, 4].map((day) => session("Hanging Leg Raises", day, [[null, 12], [null, 10]]));
  body.push(session("Hanging Leg Raises", 5, [[null, 12], [null, 11]]));
  assert.equal(run("Hanging Leg Raises", body).lastImprovement, date(5));

  const carry = [1, 2, 3, 4].map((day) => session("Farmer's Carries", day, [[30, 40]]));
  carry.push(session("Farmer's Carries", 5, [[30, 45]]));
  assert.equal(run("Farmer's Carries", carry).lastImprovement, date(5));

  const timed = [1, 2, 3, 4].map((day) => session("Planks", day, [[null, 40]]));
  timed.push(session("Planks", 5, [[null, 45]]));
  assert.equal(run("Planks", timed), undefined);
});

test("historical exercises outside the current routine are excluded from both surfaces", () => {
  const historical = ["Planks", "Reverse Crunches", "Push-ups", "Leg Press"].flatMap((exercise) =>
    [1, 2, 3, 4].map((day) => session(exercise, day, [[null, 8]])));
  const current = [1, 2, 3, 4].map((day) => session("Bench Press", day, [[50, 8]]));
  const results = context.calculateExercisePlateaus([...historical, ...current], today);
  assert.deepEqual(Array.from(results, (result) => result.exercise), ["Bench Press"]);
  context.renderExercisePlateaus(results, today);
  context.renderOverviewPlateaus(results);
  assert.equal(element("plateauExercises").children.length, 1);
  assert.equal(element("overviewPlateauCount").textContent, "1 potential plateau");
  assert.match(element("overviewPlateauList").children[0].textContent, /^Bench Press — No improvement in 4 sessions — Weight and total reps matched/);

  const empty = context.calculateExercisePlateaus(historical, today);
  context.renderExercisePlateaus(empty, today);
  context.renderOverviewPlateaus(empty);
  assert.equal(element("plateauExercises").children.length, 0);
  assert.equal(element("overviewPlateauCount").textContent, "0 potential plateaus");
  assert.match(element("plateauStatus").textContent, /current routine/);
  assert.match(element("overviewPlateauStatus").textContent, /current routine/);
});

test("incomplete, changed set counts, duplicate dates, and future sessions are not false plateaus", () => {
  const exercise = "Bench Press";
  const sessions = [1, 2, 3, 4].map((day) => session(exercise, day, [[50, 8], [50, 8]]));
  sessions.push(session(exercise, 5, [[50, 8]]));
  assert.equal(run(exercise, sessions).status, "insufficient");
  sessions.push(session(exercise, 6, [[50, 8], [null, null]]));
  assert.equal(run(exercise, sessions).status, "progressing");
  sessions.push(session(exercise, 7, [[50, null], [50, 8]]));
  assert.equal(run(exercise, sessions).date, date(6));
  sessions.push(session(exercise, 8, [[50, 8], [null, null], [50, 8]]));
  assert.equal(run(exercise, sessions).date, date(6));
  sessions.push(session(exercise, 6, [[55, 8]]));
  assert.equal(run(exercise, sessions).lastImprovement, date(6));
  sessions.push(session(exercise, 20, [[100, 20]]));
  assert.equal(run(exercise, sessions).date, date(6));
  assert.equal(run(exercise, [session(exercise, 1, [])]), undefined);
});

test("overview and strength show the same potential plateaus and details", () => {
  const exercise = "Bench Press";
  const sessions = [1, 2, 3, 4].map((day) => session(exercise, day, [[50, 8]]));
  const results = context.calculateExercisePlateaus(sessions, today);
  context.renderExercisePlateaus(results, today);
  context.renderOverviewPlateaus(results);
  assert.equal(element("overviewPlateauCount").textContent, "1 potential plateau");
  assert.match(element("overviewPlateauList").children[0].textContent, /^Bench Press — No improvement in 4 sessions — Weight and total reps matched/);
  assert.equal(element("plateauExercises").children[0].children[0].children[1].textContent, "Potential Plateau");
  assert.equal(element("plateauExercises").children[0].children[1].textContent, "No improvement in 4 sessions");

  sessions.push(session(exercise, 18, [[55, 8]]));
  const improved = context.calculateExercisePlateaus(sessions, today);
  context.renderExercisePlateaus(improved, today);
  context.renderOverviewPlateaus(improved);
  assert.equal(element("overviewPlateauCount").textContent, "0 potential plateaus");
  assert.match(element("overviewPlateauStatus").textContent, /1 progressing/);
  assert.equal(element("plateauExercises").children[0].children[1].textContent, "Last improvement: 1 day ago");
});

test("completed diet reports calculate the example statistics and date range", () => {
  const rows = [
    { date: "2026-11-02", weight: 150, navel: 83 },
    { date: "2026-11-20", weight: 146, navel: 81 },
    { date: "2026-12-12", weight: 141.1, navel: 79 },
  ];
  const result = context.completedDietPhaseReport("2026-11-02", "2026-12-12", rows,
    new Date("2026-12-19T00:00:00Z"));
  assert.equal(result.days, 40);
  assert.equal(context.dietPhaseDateRange(result.start, result.end), "2 Nov – 12 Dec 2026");
  assert.equal(context.dietPhaseReportReading(result.weight.first, "weight"), "150.0 lb");
  assert.equal(context.dietPhaseReportReading(result.weight.last, "weight"), "141.1 lb");
  assert.equal(context.dietPhaseReportChange(result.weightChange, "weight"), "−8.9 lb");
  assert.equal(context.dietPhaseReportChange(result.navelChange, "navel"), "−4 cm");
  assert.equal(context.dietPhaseReportNumber(Math.abs(result.weeklyWeightChange), 2), "1.56");
});

test("diet reports prefer exact measurements, handle sparse boundaries and missing metrics", () => {
  const current = new Date("2026-12-19T00:00:00Z");
  const rows = [
    { date: "2026-11-01", weight: 150 },
    { date: "2026-11-03", weight: 149, navel: 82 },
    { date: "2026-11-08", weight: 148, navel: 81 },
    { date: "2026-12-12", weight: 140, navel: 79 },
    { date: "2026-12-13", weight: 139, navel: 78 },
  ];
  const report = context.completedDietPhaseReport("2026-11-02", "2026-12-12", rows, current);
  assert.equal(report.weight.first.date, "2026-11-01");
  assert.equal(report.weight.last.date, "2026-12-12");
  assert.equal(report.navel.first.date, "2026-11-03");
  assert.equal(report.navel.last.date, "2026-12-12");
  assert.equal(context.completedDietPhaseReport("2026-11-02", "2026-12-12",
    [{ date: "2026-10-01", weight: 150 }, { date: "2026-12-01", weight: 140 }], current).navelChange, null);
  const sparse = context.completedDietPhaseReport("2026-11-02", "2026-11-03",
    [{ date: "2026-11-02", weight: 150 }], current);
  assert.equal(sparse.weight.last, null);
  assert.equal(sparse.weeklyWeightChange, null);
  const single = context.completedDietPhaseReport("2026-11-02", "2026-11-02",
    [{ date: "2026-11-02", weight: 150 }], current);
  assert.equal(single.weightChange, 0);
  assert.equal(single.weeklyWeightChange, null);
});

test("diet reports are only shown for completed phases and render gains and missing values", () => {
  const current = new Date("2026-12-19T00:00:00Z");
  assert.equal(context.completedDietPhaseReport("2026-11-02", "2026-12-19", [], current), null);
  assert.equal(context.completedDietPhaseReport("2026-11-02", "2026-12-20", [], current), null);
  assert.equal(context.completedDietPhaseReport("2026-12-12", "2026-11-02", [], current), null);
  assert.equal(context.completedDietPhaseReport("invalid", "2026-11-02", [], current), null);

  context.data.milestones.startedBulkingDiet = "2026-11-02";
  context.data.milestoneEndDates.startedBulkingDiet = "2026-11-09";
  context.data.body = [
    { date: "2026-11-02", weight: 140 },
    { date: "2026-11-09", weight: 142 },
  ];
  const report = tag("section", "diet-phase-report");
  report.append(tag("h4"), tag("p", "diet-phase-report-dates"),
    tag("dl", "diet-phase-report-stats"), tag("p", "diet-phase-report-note"));
  context.renderDietPhaseReport(report, "startedBulkingDiet", "First Bulk");
  assert.equal(report.hidden, false);
  assert.match(report.querySelector("h4").textContent, /^First Bulk — Phase report$/i);
  assert.equal(report.querySelector(".diet-phase-report-stats").children[7].children[0].textContent, "Average weekly gain");
  assert.equal(report.querySelector(".diet-phase-report-stats").children[7].children[1].textContent, "2.00 lb");
  assert.equal(report.querySelector(".diet-phase-report-stats").children[4].children[1].textContent, "—");
  assert.match(report.querySelector(".diet-phase-report-note").textContent, /No navel measurements/);

  context.data.milestoneEndDates.startedBulkingDiet = "2026-12-20";
  context.renderDietPhaseReport(report, "startedBulkingDiet", "First Bulk");
  assert.equal(report.hidden, true);
});

test("nutrition plans resolve historical, current and upcoming phases without leaking between dates", () => {
  const milestones = { startedCut: "2026-11-02", startedSecondMaintenance: "2026-12-12", startedLeanBulk: "2027-01-02" };
  const ends = { startedCut: "2026-12-12", startedSecondMaintenance: "2027-01-01" };
  assert.equal(context.nutritionPhaseForDate("2026-11-20", milestones, ends).key, "startedCut");
  assert.equal(context.nutritionPhaseForDate("2026-12-12", milestones, ends).key, "startedSecondMaintenance");
  assert.equal(context.nutritionPhaseForDate("2027-01-02", milestones, ends).key, "startedLeanBulk");
  assert.equal(context.nutritionPhaseForDate("2026-10-01", milestones, ends), null);
  assert.equal(context.nutritionDayForDate("2026-12-19"), "Saturday");
  const builtIn = { id: "builtin", name: "Built-in", days: {} };
  const plan = { id: "cut-plan", name: "Cut plan", days: { Monday: { totals: { calories: 2000 } } } };
  const nutrition = { plans: [plan], phasePlans: { startedCut: plan.id }, daily: [] };
  assert.equal(context.nutritionAssignedPlan("2026-11-20", nutrition, milestones, ends, builtIn).id, "cut-plan");
  assert.equal(context.nutritionAssignedPlan("2026-12-19", nutrition, milestones, ends, builtIn), null);
  assert.equal(context.nutritionDataValid(nutrition), true);
  assert.equal(context.nutritionDataValid({ ...nutrition, phasePlans: { startedCut: "missing" } }), false);
});

test("daily nutrition saves snapshots, manual overrides and steps without assuming unassigned meals", () => {
  const plan = { id: "cut-plan", name: "Cut plan", days: {
    Monday: { totals: { calories: 2000, protein: 150 } },
  } };
  const planned = context.nutritionSnapshot("2026-12-14", 7500, "plan", plan, "Monday", {}, "usual day");
  assert.equal(planned.planName, "Cut plan");
  assert.equal(planned.totals.calories, 2000);
  plan.days.Monday.totals.calories = 2100;
  assert.equal(planned.totals.calories, 2000);
  const manual = context.nutritionSnapshot("2026-12-25", 5000, "manual", null, "Friday",
    { calories: 3000, protein: 100 }, "Christmas dinner");
  assert.equal(manual.totals.calories, 3000);
  assert.equal(manual.planId, undefined);
  const steps = context.nutritionSnapshot("2026-12-15", 8000, "plan", null, "Tuesday", {}, "");
  assert.equal(steps.steps, 8000);
  assert.equal(steps.totals, undefined);
  assert.throws(() => context.nutritionSnapshot("2026-12-15", null, "plan", null, "Tuesday", {}, ""), /Choose a plan/);
  assert.equal(context.nutritionDataValid({ plans: [], phasePlans: {}, daily: [planned, manual, steps] }), true);
  assert.equal(context.nutritionDataValid({ plans: [], phasePlans: {}, daily: [planned, planned] }), false);
  assert.equal(context.nutritionDataValid({ plans: [], phasePlans: {}, daily: [{ ...planned, steps: 1.5 }] }), false);
});

test("nutrition summaries use only recorded days and values in the last seven days", () => {
  const summary = context.nutritionSummary([
    { date: "2026-12-01", steps: 10000, totals: { calories: 5000 } },
    { date: "2026-12-13", steps: 7000, totals: { calories: 2000 } },
    { date: "2026-12-15", steps: 8000 },
    { date: "2026-12-19", totals: { calories: 2400 } },
    { date: "2026-12-20", steps: 20000, totals: { calories: 6000 } },
  ], "2026-12-19");
  assert.equal(summary.days, 3);
  assert.equal(summary.steps, 7500);
  assert.equal(summary.calories, 2200);
});

test("meal nutrition is summed individually and excluded meals are not counted", () => {
  const entry = { items: [
    { id: "meal-1", name: "Shake", totals: { calories: 632.6, protein: 48.5 } },
    { id: "meal-2", name: "Chicken & Rice", totals: { calories: 719.2, protein: 42.69 } },
    { id: "meal-3", name: "Toast", totals: { calories: 552.57, protein: 25.95 } },
  ] };
  assert.equal(context.nutritionMealTotals(entry).calories, 1904.37);
  assert.equal(context.nutritionMealTotals(entry).protein, 117.14);
  assert.equal(context.nutritionMealTotals(entry, ["meal-2"]).calories, 1185.17);
  assert.equal(context.nutritionMealTotals(entry, ["meal-2"]).protein, 74.45);
  assert.equal(context.nutritionHasTotals(context.nutritionMealTotals(entry, ["meal-1", "meal-2", "meal-3"])), false);
  const plan = { id: "phase-cut", name: "First Cut Plan", days: { Monday: entry } };
  const row = context.nutritionSnapshot("2026-12-14", 7500, "plan", plan, "Monday", {}, "Christmas dinner", ["meal-2"]);
  assert.equal(row.totals.calories, 1185.17);
  assert.equal(row.excluded[0].name, "Chicken & Rice");
  assert.equal(row.meals.length, 3);
  assert.equal(row.meals[1].totals.calories, 719.2);
  assert.equal(context.nutritionDataValid({ plans: [plan], phasePlans: {}, daily: [row] }), true);
  const partial = context.nutritionSummary([row, { date: "2026-12-15", totals: { calories: 2000 } }], "2026-12-19");
  assert.equal(partial.calories, 2000);
  entry.items[1].totals.protein = null;
  assert.equal(context.nutritionMealTotals(entry).protein, undefined);
  assert.equal(context.nutritionMealTotals(entry, ["meal-2"]).protein, 74.45);
});

test("legacy plan assignments migrate only when an explicit plan exists and new phases start independently", () => {
  const migrated = context.nutritionMigrate({ plans: [], phasePlans: { startedCut: "builtin" }, daily: [] });
  assert.equal(migrated.phasePlans.startedSecondMaintenance, undefined);
  assert.equal(migrated.phasePlans.startedCut, undefined);
  const explicit = context.nutritionMigrate({ plans: [{ id: "phase-startedCut" }], phasePlans: { startedCut: "builtin" }, daily: [] });
  assert.equal(explicit.phasePlans.startedCut, "phase-startedCut");
});

test("meal plan imports recover missing phase assignments from canonical IDs or unique phase names", () => {
  const groups = [{ type: "diet", items: [["startedLeanBulk", "First Lean Bulk"], ["startedCut", "First Cut"], ["other", "Other Phase"]] }];
  const nutrition = { plans: [{ id: "phase-startedLeanBulk", name: "My Plan" }, { id: "saved-cut", name: "First Cut Plan" },
    { id: "shared", name: "Other Plan" }], phasePlans: { startedCut: "shared" }, daily: [] };
  const migrated = context.nutritionMigrate(nutrition, groups);
  assert.equal(migrated.phasePlans.startedLeanBulk, "phase-startedLeanBulk");
  assert.equal(migrated.phasePlans.startedCut, "shared");
  assert.equal(migrated.phasePlans.other, undefined);
  assert.equal(migrated.plans.length, 3);
  const unassigned = context.nutritionMigrate({ plans: [{ id: "saved-cut", name: "First Cut Plan" }], phasePlans: {}, daily: [] }, groups);
  assert.equal(unassigned.phasePlans.startedCut, "saved-cut");
  assert.equal(context.nutritionPhasePlanName("startedSecondMaintenance", "Second Maintenance Phase"), "Second Maintenance Plan");
  assert.equal(context.nutritionPhasePlanName("startedCut", "First Cut"), "First Cut Plan");
  assert.equal(context.nutritionEmptyPlan("startedCut", "First Cut").name, "First Cut Plan");
});

test("completed diet phases average only complete calorie logs inside their dates", () => {
  const rows = [
    { date: "2026-11-01", totals: { calories: 5000 } },
    { date: "2026-11-02", totals: { calories: 2000 } },
    { date: "2026-11-03", totals: { calories: 3000 }, excluded: [{ id: "meal-2", name: "Dinner" }] },
    { date: "2026-11-04", totals: { protein: 150 } },
    { date: "2026-11-05", totals: { calories: 2100 } },
    { date: "2026-11-05", totals: { calories: 2400 } },
    { date: "2026-11-06", totals: { calories: 5000 } },
  ];
  const result = context.dietPhaseAverageCalories("2026-11-02", "2026-11-05", rows);
  assert.equal(result.value, 2200);
  assert.equal(result.days, 2);
  assert.equal(context.dietPhaseAverageCalories("2026-11-02", "2026-11-05", []).value, null);
});

test("completed phase strength compares the same exercises across different workout dates", () => {
  const rows = [
    { date: "2026-11-01", exercise: "Bench Press", sets: [[50, 10]] },
    { date: "2026-11-02", exercise: "Bench Press", sets: [[100, 10]] },
    { date: "2026-11-03", exercise: "Bench Press", sets: [[95, 10]] },
    { date: "2026-11-04", exercise: "Incline Bench Press", sets: [[50, 10]] },
    { date: "2026-11-05", exercise: "Bench Press", sets: [[110, 10]] },
    { date: "2026-11-05", exercise: "Incline Bench Press", sets: [[45, 10]] },
    { date: "2026-11-05", exercise: "Only Once", sets: [[100, 10]] },
    { date: "2026-11-06", exercise: "Bench Press", sets: [[200, 10]] },
  ];
  const result = context.dietPhaseStrengthChange("2026-11-02", "2026-11-05", rows, []);
  assert.equal(result.exercises, 2);
  assert.equal(result.value, 0);
  assert.equal(context.dietPhaseStrengthChange("2026-11-02", "2026-11-05", [rows[1], rows[4]], []).value, 10);
  assert.equal(context.dietPhaseStrengthChange("2026-11-02", "2026-11-05", [rows[1], rows[2], rows[6]], []).value, -5);
  assert.equal(context.dietPhaseStrengthChange("2026-11-02", "2026-11-05", [rows[1], rows[6]], []).value, null);
});

test("completed phase strength uses body-weight measurements for pull-ups and renders both new statistics", () => {
  const rows = [
    { date: "2026-11-02", exercise: "Pull-ups", sets: [[null, 10]] },
    { date: "2026-11-09", exercise: "Pull-ups", sets: [[null, 10]] },
  ];
  assert.equal(context.dietPhaseStrengthChange("2026-11-02", "2026-11-09", rows, []).value, null);
  const measurements = [{ date: "2026-11-02", weight: 150 }, { date: "2026-11-09", weight: 150 }];
  assert.equal(context.dietPhaseStrengthChange("2026-11-02", "2026-11-09", rows, measurements).value, 0);
  context.data.milestones.startedCut = "2026-11-02";
  context.data.milestoneEndDates.startedCut = "2026-11-09";
  context.data.body = measurements;
  context.data.sessions = rows;
  context.data.nutrition = { daily: [
    { date: "2026-11-02", totals: { calories: 2000 } },
    { date: "2026-11-09", totals: { calories: 2400 } },
    { date: "2026-11-05", totals: { calories: 1000 }, excluded: [{ id: "meal-2", name: "Dinner" }] },
  ] };
  const report = tag("section", "diet-phase-report");
  report.append(tag("h4"), tag("p", "diet-phase-report-dates"),
    tag("dl", "diet-phase-report-stats"), tag("p", "diet-phase-report-note"));
  context.renderDietPhaseReport(report, "startedCut", "First Cut");
  const stats = report.querySelector(".diet-phase-report-stats").children;
  assert.equal(stats[8].children[0].textContent, "Average Calorie Intake");
  assert.equal(stats[8].children[1].textContent, "2,200 kcal");
  assert.equal(stats[9].children[0].textContent, "Strength Change");
  assert.equal(stats[9].children[1].textContent, "0.0%");
  assert.match(report.querySelector(".diet-phase-report-note").textContent, /2 complete logged days/);
  assert.match(report.querySelector(".diet-phase-report-note").textContent, /1 exercise/);
});

test("maintenance estimates use calorie averages and weekly weight trend, excluding partial days", () => {
  const logs = Array.from({ length: 7 }, (_, index) => ({
    date: `2026-12-${String(index + 1).padStart(2, "0")}`, totals: { calories: 2300 }, steps: 7500,
  }));
  logs.push({ date: "2026-12-08", totals: { calories: 5000 }, excluded: [{ id: "meal" }], steps: 7500 });
  logs.push({ date: "2026-12-09", totals: { calories: 5000 }, steps: 4000 });
  const weights = [{ date: "2026-12-01", weight: 150 }, { date: "2026-12-28", weight: 149 }];
  const phase = { start: "2026-12-01" };
  const result = context.maintenanceWindow(logs, weights, "2026-12-28", "phase", "all", phase);
  assert.equal(result.calorieDays, 8);
  assert.equal(result.weightSpan, 27);
  assert.equal(result.intake, 2637.5);
  assert.equal(result.estimate, null);
  const filtered = context.maintenanceWindow(logs, weights, "2026-12-28", "phase", "7000-8000", phase);
  assert.equal(filtered.calorieDays, 7);
  assert.equal(filtered.intake, 2300);
  assert.equal(filtered.weightDays, 1);
  assert.equal(filtered.estimate, null);
});

test("maintenance history needs enough data and does not invent estimates for missing days", () => {
  const logs = Array.from({ length: 14 }, (_, index) => ({
    date: `2026-12-${String(index + 1).padStart(2, "0")}`, totals: { calories: 2300 },
  }));
  const weights = [{ date: "2026-12-01", weight: 150 }, { date: "2026-12-14", weight: 149 }];
  const phase = { start: "2026-12-01" };
  const history = context.maintenanceHistory(logs, weights, "2026-12-28", "phase", "all", phase);
  assert.equal(history.current.intake, 2300);
  assert.equal(history.current.estimate, null);
  assert.equal(history.points.length, 1);
  assert.equal(history.points.at(-1).date, "2026-12-14");
  assert.equal(context.maintenanceHistory([], weights, "2026-12-28", "phase", "all", phase).points.length, 0);
  assert.equal(context.maintenanceWindow(logs.slice(0, 6), weights, "2026-12-28", "phase", "all", phase).estimate, null);
  assert.equal(context.maintenanceStepTarget(7000), "7k");
  assert.equal(context.maintenanceStepTarget(8500), "8.5k");
});

test("maintenance 7-day option and current phase use distinct boundaries and minimums", () => {
  const logs = [
    { date: "2026-12-19", totals: { calories: 5000 } },
    ...[20, 21, 22, 23, 24, 25, 26].map((day) => ({ date: `2026-12-${day}`, totals: { calories: 2300 } })),
  ];
  const weights = [{ date: "2026-12-19", weight: 155 }, { date: "2026-12-20", weight: 150 },
    { date: "2026-12-27", weight: 149 }];
  const phase = { start: "2026-12-20" };
  const current = context.maintenanceWindow(logs, weights, "2026-12-27", "phase", "all", phase);
  assert.equal(current.intake, 2300);
  assert.equal(current.calorieDays, 7);
  assert.equal(current.weightDays, 2);
  assert.equal(Math.round(current.estimate), 2345);
  const weeklyWeights = [{ date: "2026-12-21", weight: 150 }, { date: "2026-12-27", weight: 149 }];
  const weekly = context.maintenanceWindow(logs, weeklyWeights, "2026-12-27", "7");
  assert.equal(weekly.intake, 2300);
  assert.equal(weekly.calorieDays, 6);
  assert.equal(weekly.weightDays, 2);
  assert.equal(Math.round(weekly.estimate), 2339);
  assert.equal(context.maintenanceWindow(logs.slice(0, 2), weights, "2026-12-27", "7").estimate, null);
  assert.equal(context.maintenanceHistory(logs, weights, "2026-12-27", "phase").current.available, false);
  const history = context.maintenanceHistory(logs, weights, "2026-12-27", "phase", "all", phase);
  assert.equal(history.points.length, 1);
  assert.equal(history.points[0].date, "2026-12-27");
});

test("maintenance dampens short noisy trends and does not reuse stale estimates", () => {
  const logs = [19, 20, 21, 22, 23, 24].map((day) => ({ date: `2026-12-${day}`, totals: { calories: 2300 }, steps: 8000 }));
  logs.push({ date: "2026-12-25", totals: { calories: 1600 }, steps: 8000, excluded: [{ id: "meal" }] });
  const weights = [140.4, 139.9, 139.7, 139.8, 139.7, 139.4, 139.6].map((weight, index) => ({ date: `2026-12-${index + 19}`, weight }));
  const recent = context.maintenanceWindow(logs, weights, "2026-12-25", "7");
  assert.equal(recent.intake, 2300);
  assert.ok(recent.estimate >= 2300 && recent.estimate < 2450);
  assert.ok(recent.confidence < 0.5);
  assert.ok(Math.abs(recent.adjustedWeeklyChange) < Math.abs(recent.weeklyChange));
  const stale = context.maintenanceWindow(logs, weights, "2026-12-30", "7");
  assert.equal(stale.estimate, null);
  assert.equal(context.nutritionDataValid({ plans: [], phasePlans: {}, daily: [], maintenanceCalories: 2300 }), true);
  assert.equal(context.nutritionDataValid({ plans: [], phasePlans: {}, daily: [], maintenanceCalories: 0 }), false);
});

test("weekly strength insights compare this week's routine exercises with their latest earlier sessions", () => {
  const rows = [
    { date: "2026-12-13", exercise: "Bench Press", sets: [[100, 10]] },
    { date: "2026-12-15", exercise: "Bench Press", sets: [[110, 10]] },
    { date: "2026-12-16", exercise: "Bench Press", sets: [[105, 10]] },
    { date: "2026-12-13", exercise: "Incline Bench Press", sets: [[50, 10]] },
    { date: "2026-12-17", exercise: "Incline Bench Press", sets: [[45, 10]] },
    { date: "2026-12-18", exercise: "Machine Shoulder Press", sets: [[30, 10]] },
    { date: "2026-12-18", exercise: "Historical Exercise", sets: [[30, 10]] },
    { date: "2026-12-20", exercise: "Bench Press", sets: [[200, 10]] },
  ];
  const insight = context.weeklyInsightStrength(rows, [], "2026-12-19");
  assert.equal(insight.current, 3);
  assert.equal(insight.comparable, 2);
  assert.equal(insight.improved, 1);
  assert.equal(insight.declined, 1);
  assert.match(insight.message, /1 of 2 comparable exercises/);
  assert.match(insight.message, /Bench Press/);
  assert.match(context.weeklyInsightStrength([], [], "2026-12-19").message, /No workouts/);
});

test("weekly phase insights explain maintenance stability and cut or bulk direction", () => {
  const maintenance = { key: "startedSecondMaintenance", start: "2026-11-01" };
  const weights = [{ date: "2026-12-01", weight: 150 }, { date: "2026-12-19", weight: 150.2 }];
  assert.match(context.weeklyInsightPhase(maintenance, weights, "2026-12-19").title, /^Maintenance on track$/i);
  assert.match(context.weeklyInsightPhase(maintenance, weights, "2026-12-19").message, /last three weeks/);
  const recent = [{ date: "2026-12-12", weight: 150 }, { date: "2026-12-19", weight: 149.2 }];
  assert.equal(context.weeklyInsightPhase({ key: "startedCut", start: "2026-12-12" }, recent, "2026-12-19").title, "Cut On Track");
  assert.equal(context.weeklyInsightPhase({ key: "startedBulkingDiet", start: "2026-12-12" }, recent, "2026-12-19").title, "Bulk — Check Trend");
  assert.match(context.weeklyInsightPhase(maintenance, [], "2026-12-19").message, /at least two different days/);
  assert.match(context.weeklyInsightPhase(null, [], "2026-12-19").message, /No active diet phase/);
});

test("weekly insights render phase, progression, records and exercise status", () => {
  assert.equal(context.weeklyInsightOpportunity(["Leg Press (Standard Foot Placement)"]).title, "1 exercise ready to progress");
  assert.equal(context.weeklyInsightOpportunity(["Farmer's Carries", "Bench Press"]).title, "2 exercises ready to progress");
  assert.match(context.weeklyInsightOpportunity([]).message, /No exercises/);
  context.renderWeeklyInsights([], [], null, ["Bench Press"], "2026-12-19", 2, [{ status: "potential" }, { status: "progressing" }]);
  const cards = element("weeklyInsights").children;
  assert.equal(cards.length, 4);
  assert.equal(cards[0].children[1].children[0].children[0].textContent, "Current Phase");
  assert.equal(cards[0].children[1].getAttribute("aria-label"), "Current Phase: No active diet phase. Set phase dates in Meal Plans to see whether you're on track.");
  assert.match(cards[1].children[1].children[0].children[0].textContent, /^1 exercise ready to progress$/i);
  assert.equal(cards[1].children[1].getAttribute("aria-label"), "1 exercise ready to progress: View progression opportunities");
  assert.equal(cards[2].hidden, true);
  assert.match(cards[2].children[1].children[0].children[1].textContent, /2 records this week/);
  assert.match(cards[3].children[1].children[0].children[1].textContent, /1 potential plateau · 1 progressing/);
});

test("a meal plan day can be copied to one destination without changing other days", () => {
  const plan = { days: {
    Tuesday: { items: [{ id: "meal-1", name: "Chicken", totals: { calories: 700 } }], steps: 7500 },
    Thursday: { items: [{ id: "meal-2", name: "Old meal", totals: { calories: 500 } }] },
    Friday: { items: [{ id: "meal-3", name: "Friday meal", totals: { calories: 600 } }] },
  } };
  assert.equal(context.nutritionCopyPlanDay(plan, "Tuesday", "Thursday"), true);
  assert.equal(plan.days.Thursday.items[0].name, "Chicken");
  assert.equal(plan.days.Thursday.steps, 7500);
  assert.equal(plan.days.Friday.items[0].name, "Friday meal");
  plan.days.Thursday.items[0].totals.calories = 900;
  assert.equal(plan.days.Tuesday.items[0].totals.calories, 700);
  assert.throws(() => context.nutritionCopyPlanDay(plan, "Tuesday", "Tuesday"), /different destination/);
  assert.equal(context.nutritionCopyPlanDay(plan, "Monday", "Wednesday"), false);
});

test("overall strength has only upper, lower and core group lines", () => {
  const mapping = new Map([["Bench Press", ["Chest"]], ["Leg Press (Standard Foot Placement)", ["Quadriceps", "Glutes"]],
    ["Hanging Leg Raises", ["Abdominals", "Hip flexors"]]]);
  const sessions = [
    { date: "2026-12-01", exercise: "Bench Press", sets: [[100, 10]] },
    { date: "2026-12-08", exercise: "Bench Press", sets: [[110, 10]] },
    { date: "2026-12-15", exercise: "Leg Press (Standard Foot Placement)", sets: [[150, 10]] },
    { date: "2026-12-16", exercise: "Hanging Leg Raises", sets: [[null, 10]] },
  ];
  const progress = context.overallStrengthProgress(sessions, [], mapping);
  assert.deepEqual(Array.from(progress.values, (value) => Number(value.toFixed(8))), [100, 110, 105, 103.33333333]);
  assert.deepEqual(Array.from(progress.groups.get("Upper"), (value) => Number(value.toFixed(8))), [100, 110, 110, 110]);
  assert.deepEqual(Array.from(progress.groups.get("Lower")), [null, null, 100, 100]);
  assert.deepEqual(Array.from(progress.groups.get("Core")), [null, null, null, 100]);
  assert.equal(progress.groups.has("Chest"), false);
  const datasets = context.strengthChartDatasets(progress);
  assert.deepEqual(Array.from(datasets, (dataset) => dataset.label), ["Overall", "Upper", "Lower", "Core"]);
  assert.equal(datasets.length, 4);
  assert.equal(datasets.find((dataset) => dataset.label === "Upper").fill, false);
});

test("group strength tooltips show only group contributions while overall keeps all workouts", () => {
  const mapping = new Map([["Bench Press", ["Chest"]], ["Leg Press (Standard Foot Placement)", ["Quadriceps"]],
    ["Hanging Leg Raises", ["Abdominals"]]]);
  const sessions = [
    { date: "2026-12-01", exercise: "Bench Press", sets: [[100, 10]] },
    { date: "2026-12-08", exercise: "Bench Press", sets: [[110, 10]] },
    { date: "2026-12-08", exercise: "Leg Press (Standard Foot Placement)", sets: [[150, 10]] },
    { date: "2026-12-08", exercise: "Unknown Exercise", sets: [[50, 10]] },
    { date: "2026-12-15", exercise: "Hanging Leg Raises", sets: [[null, 10]] },
  ];
  const progress = context.overallStrengthProgress(sessions, [], mapping);
  const tooltip = (label, index) => context.strengthProgressTooltip({
    dataIndex: index, datasetIndex: label === "Overall" ? 0 : 1,
    dataset: { label, data: label === "Overall" ? progress.values : progress.groups.get(label) },
  }, progress.values, progress.changes, progress.groupChanges);
  assert.deepEqual(Array.from(tooltip("Upper", 1)), ["Upper strength: 110.00%", "Change from previous point: +10.00 pp", "Bench Press: +10.00 pp"]);
  assert.deepEqual(Array.from(tooltip("Lower", 1)), ["Lower strength: 100.00%", "First point: no previous point to compare."]);
  assert.deepEqual(Array.from(tooltip("Core", 2)), ["Core strength: 100.00%", "First point: no previous point to compare."]);
  assert.match(tooltip("Overall", 1).join("\n"), /Unknown Exercise \(new baseline\)/);
  assert.match(tooltip("Overall", 1).join("\n"), /Leg Press \(Standard Foot Placement\) \(new baseline\)/);
  assert.doesNotMatch(tooltip("Upper", 2).join("\n"), /Unknown Exercise|Leg Press|Hanging Leg/);
  assert.match(tooltip("Upper", 2).join("\n"), /No exercise changed the average/);
  mapping.set("Incline Bench Press", ["Chest"]);
  sessions.push({ date: "2026-12-16", exercise: "Incline Bench Press", sets: [[60, 10]] });
  const expanded = context.overallStrengthProgress(sessions, [], mapping);
  const upper = expanded.groupChanges.get("Upper")[3];
  assert.equal(upper[0].exercise, "Incline Bench Press");
  assert.equal(upper[0].isNew, true);
  assert.equal(Number(upper[0].contribution.toFixed(8)), -5);
});

test("weight and navel projections shade phases and start at the latest actual reading", () => {
  const ranges = context.dietPhaseRanges(
    { startedBulkingDiet: "2026-07-01", startedMaintenance: "2026-09-01", startedCut: "2026-11-01", startedLeanBulk: "2027-01-01" },
    { startedBulkingDiet: "2026-08-31", startedMaintenance: "2026-10-31", startedCut: "2026-12-31", startedLeanBulk: "2027-02-28" },
  );
  assert.equal(ranges[0].kind, "bulk");
  assert.equal(ranges[1].kind, "maintenance");
  assert.equal(ranges[2].kind, "cut");
  const rows = [{ date: "2026-12-01", weight: 150, navel: 85 },
    { date: "2026-12-08", weight: 149, navel: 84 },
    { date: "2026-12-15", weight: 149, navel: 84 },
    { date: "2026-12-19", weight: 148, navel: 83 },
    { date: "2026-12-20", weight: 999, navel: 999 }];
  assert.equal(context.measurementTrend(rows, "weight", "2026-12-01", "2026-12-08"), -1);
  const weight = context.measurementProjection(rows, "weight", ranges, "2026-12-19");
  assert.equal(weight.labels.includes("2026-12-19"), true);
  assert.equal(weight.labels.includes("2027-01-02"), true);
  assert.equal(weight.labels.includes("2027-02-28"), false);
  assert.equal(weight.actual[weight.labels.indexOf("2026-12-19")], 148);
  assert.equal(weight.projected[weight.labels.indexOf("2026-12-19")], 148);
  assert.equal(weight.projected[weight.labels.indexOf("2027-01-02")] != null, true);
  assert.equal(weight.projected.filter((value) => value != null).length, 5);
  assert.equal(weight.projected.every((value, index) => value == null || weight.labels[index] <= "2027-01-02"), true);
  assert.equal(weight.actual.includes(999), false);
  const navel = context.measurementProjection(rows, "navel", ranges, "2026-12-19");
  assert.equal(navel.projected[navel.labels.indexOf("2026-12-19")], 83);
  assert.equal(context.measurementProjection([], "weight", ranges, "2026-12-19").trend, null);
});

test("measurement projections continue only the last seven days across future phases", () => {
  const ranges = [
    { kind: "bulk", start: "2026-12-01", end: "2026-12-11" },
    { kind: "cut", start: "2026-12-18", end: "2026-12-25" },
    { kind: "bulk", start: "2026-12-26", end: "2027-01-20" },
  ];
  const rows = [{ date: "2026-12-01", weight: 140, navel: 80 }, { date: "2026-12-08", weight: 140, navel: 80 },
    { date: "2026-12-12", weight: 150, navel: 85 }, { date: "2026-12-19", weight: 148, navel: 83 }];
  const projection = context.measurementProjection(rows, "weight", ranges, "2026-12-19");
  assert.equal(projection.trend, -2);
  assert.equal(projection.projected[projection.labels.indexOf("2026-12-26")], 146);
  assert.equal(projection.projected[projection.labels.indexOf("2027-01-02")], 144);
  const navel = context.measurementProjection(rows, "navel", ranges, "2026-12-19");
  assert.equal(navel.trend, -2);
  assert.equal(navel.projected[navel.labels.indexOf("2027-01-02")], 79);
  assert.equal(context.measurementProjection(rows.slice(0, 3), "weight", ranges, "2026-12-19").trend, null);
});

test("chart windows use calendar days and keep short ranges unscrollable", () => {
  assert.equal(context.chartWeekDays, 42);
  assert.equal(context.chartDateRange([]), null);
  assert.equal(context.chartDateRange(["invalid"]), null);
  const range = context.chartDateRange(["2026-12-19", "2026-10-01", "2026-12-01"]);
  assert.equal(range.span, 79);
  assert.equal(context.chartDateOffset("2026-12-19", range), 79);
  assert.equal(context.chartTickDate(79, ["2026-12-19", "2026-10-01"]), "2026-12-19");
  assert.equal(context.chartTickLabel(0, ["2026-10-01", "2026-12-19"]), "1 Oct");
  assert.equal(context.chartDateRange(["2026-12-01", "2026-12-08"]).span, 7);
});

test("daily nutrition history keeps all rows and adds a delete action within the shared scroll limit", () => {
  const previous = context.data.nutrition;
  try {
    context.data.nutrition = { daily: Array.from({ length: 15 }, (_, index) => ({
      date: `2026-12-${String(index + 1).padStart(2, "0")}`, mode: "manual",
      steps: 7000 + index, totals: { calories: 2300 },
    })) };
    context.nutritionHistory();
    const rows = element("nutritionHistory").children;
    assert.equal(rows.length, 15);
    assert.equal(rows[0].children.length, 9);
    assert.equal(rows[0].children[0].textContent, "15 Dec 2026");
    assert.equal(rows[14].children[0].textContent, "1 Dec 2026");
    assert.equal(rows[0].children[8].children[0].textContent, "Delete");
    assert.match(html, /class="scroll history-scroll nutrition-history"[^>]*aria-label="Daily nutrition history"/);
    assert.match(html, /limitHistoryHeight\("nutritionHistory"\)/);
  } finally {
    context.data.nutrition = previous;
  }
});

test("short weight changes show actual change instead of extrapolating to a week", () => {
  const weights = [{ date: "2026-12-24", weight: 139.4 }, { date: "2026-12-25", weight: 139.6 }];
  assert.ok(Math.abs(context.weightChangeSummary(weights).value - 0.2) < 0.000001);
  assert.equal(context.weightChangeSummary(weights).days, 1);
  assert.equal(context.weightChangeSummary(weights).weekly, false);
  assert.equal(context.averageWeeklyWeightChange(weights), null);
  assert.equal(context.formatStatsChange(context.weightChangeSummary(weights).value, "lb"), "+0.2 lb");
  assert.equal(context.formatStatsChange(-0.00001, "lb"), "0.0 lb");
  assert.equal(context.weightChangeSummary([weights[0], weights[0]]).value, null);
  assert.equal(context.weightChangeSummary([weights[0], { date: "2026-12-25", weight: null }]).value, null);
  const week = context.weightChangeSummary([{ date: "2026-12-18", weight: 140 }, { date: "2026-12-25", weight: 139 }]);
  assert.deepEqual({ ...week }, { value: -1, days: 7, weekly: true });
  assert.equal(context.weightChangeSummary([{ date: "2026-12-18", weight: 140 }, { date: "2026-12-27", weight: 139 }]).value, -7 / 9);
  assert.equal(context.weightChangeSummary([{ date: "2026-12-25", weight: 139.6 }, { date: "2026-12-24", weight: 139.4 }]).days, 1);
  const insight = context.weeklyInsightPhase({ key: "startedLeanBulk", start: "2026-12-24" }, weights, "2026-12-25");
  assert.match(insight.title, /Weight Change/);
  assert.match(insight.message, /\+0.2 lb across 1 day/);
  assert.doesNotMatch(insight.message, /lb\/week|1.4/);
  const goal = context.dietPhaseGoalProgress({ key: "startedLeanBulk", start: "2026-12-24" },
    { weekly: 0.5 }, weights, "2026-12-25");
  assert.equal(goal.weekly, null);
  assert.equal(goal.pace, null);
  assert.match(context.dietPhaseGoalText(goal), /at least 7 days/);
});

test("schedule completion requires every prescribed set and exercise, including both unilateral sides", () => {
  const previous = [context.data.routine, context.data.sessions];
  const day = { day: "Friday", title: "Friday – Upper A", exercises: [{ name: "Bench Press", sets: 2 }, { name: "Squat", sets: 1 }] };
  try {
    context.data.routine = [day];
    context.data.sessions = [
      { date: "2026-12-25", day: "Friday", exercise: "Bench Press", sets: [[20, 8], [20, 8]], done: [true, true] },
      { date: "2026-12-25", day: "Friday", exercise: "Squat", sets: [[40, 8]], done: [true] },
    ];
    assert.equal(context.routineWorkoutComplete(day, "2026-12-25"), true);
    context.data.sessions[1].done = [false];
    assert.equal(context.routineWorkoutComplete(day, "2026-12-25"), false);
    context.data.sessions[1].done = [true];
    context.data.sessions[0].sets = [[20, 8]];
    assert.equal(context.routineWorkoutComplete(day, "2026-12-25"), false);
    context.data.sessions[0] = { date: "2026-12-25", day: "Friday", exercise: "Bench Press", unilateral: true,
      sets: [{ left: [20, 8], right: [20, 8], leftDone: true, rightDone: false }, { left: [20, 8], right: [20, 8] }] };
    assert.equal(context.routineWorkoutComplete(day, "2026-12-25"), false);
    context.data.sessions[0].sets[0].rightDone = true;
    assert.equal(context.routineWorkoutComplete(day, "2026-12-25"), true);
    context.renderOverviewWorkout(new Date("2026-12-25T00:00:00Z"));
    assert.equal(element("overviewWorkoutStatus").textContent, "✓ Today's workout completed");
    assert.equal(element("overviewWorkout").dataset.complete, "true");
    context.data.sessions = [];
    context.renderOverviewWorkout(new Date("2026-12-25T00:00:00Z"));
    assert.equal(element("overviewWorkoutStatus").textContent, "Upper A");
    assert.equal(element("overviewWorkout").dataset.complete, "false");
  } finally { [context.data.routine, context.data.sessions] = previous; }
});

test("history deletion confirms, rolls back failures and preserves nutrition and steps independently", () => {
  const previous = context.data.nutrition;
  const row = { date: "2026-12-24", mode: "manual", totals: { calories: 2000 }, note: "Dinner", steps: 0, stepsSource: "automatic", stepsNote: "Walk" };
  try {
    context.data.nutrition = { daily: [row] };
    assert.deepEqual({ ...context.dailyHistoryWithout(row, "nutrition") }, { date: "2026-12-24", mode: "manual", steps: 0, stepsSource: "automatic", stepsNote: "Walk" });
    assert.deepEqual({ ...context.dailyHistoryWithout(row, "steps") }, { date: "2026-12-24", mode: "manual", totals: { calories: 2000 }, note: "Dinner", stepsSource: "manual" });
    assert.equal(context.dailyHistoryWithout({ date: "2026-12-24", mode: "manual", totals: { calories: 2000 } }, "nutrition"), null);
    assert.deepEqual({ ...context.dailyHistoryWithout({ date: "2026-12-24", mode: "manual", steps: 100, stepsSource: "automatic", note: "Walk" }, "steps") },
      { date: "2026-12-24", mode: "manual", stepsSource: "manual" });
    let refreshed = false;
    confirmation = false;
    context.deleteHistoryRecord("record", [row], [], (value) => { context.data.nutrition.daily = value; }, () => { refreshed = true; }, "historyStatus");
    assert.equal(context.data.nutrition.daily.length, 1);
    assert.equal(refreshed, false);
    assert.match(confirmationMessage, /cannot be undone/);
    confirmation = true; saveError = Error("storage unavailable");
    context.deleteHistoryRecord("record", [row], [], (value) => { context.data.nutrition.daily = value; }, () => { refreshed = true; }, "historyStatus");
    assert.equal(context.data.nutrition.daily.length, 1);
    assert.equal(refreshed, false);
    assert.match(element("historyStatus").textContent, /storage unavailable/);
    saveError = null;
    context.deleteHistoryRecord("record", [row], [], (value) => { context.data.nutrition.daily = value; }, () => { refreshed = true; }, "historyStatus");
    assert.equal(context.data.nutrition.daily.length, 0);
    assert.equal(refreshed, true);
  } finally { context.data.nutrition = previous; confirmation = true; saveError = null; }
});

test("meal adjustments solve known ingredient targets and preserve fixed or bounded portions", () => {
  const catalog = [
    { id: "chicken", name: "Chicken", amount: 100, unit: "g", totals: { calories: 165, protein: 31, carbs: 0 } },
    { id: "rice", name: "Rice", amount: 100, unit: "g", totals: { calories: 130, protein: 0, carbs: 28 } },
  ];
  const entry = { targets: { calories: 507.5, protein: 46.5, carbs: 56 }, items: [
    { id: "meal", name: "Lunch", ingredientRows: [
      { name: "Chicken", ingredientId: "chicken", amount: 100, unit: "g" },
      { name: "Rice", ingredientId: "rice", amount: 100, unit: "g" },
    ] },
  ] };
  const model = context.nutritionAdjustmentModel(entry, catalog, ["calories", "protein", "carbs"]);
  const targets = context.nutritionAdjustmentTargets(entry, ["calories", "protein", "carbs"]);
  assert.equal(model.variables.length, 2);
  assert.equal(model.totals().calories, 295);
  const result = context.nutritionAdjustmentSolve(model, targets);
  assert.equal(result.amounts[0], 150);
  assert.equal(result.amounts[1], 200);
  assert.equal(result.totals.calories, 507.5);
  const fixed = context.nutritionAdjustmentSolve(model, { protein: 62, calories: 460 }, { 1: "keep" });
  assert.equal(fixed.amounts[1], 100);
  assert.equal(fixed.amounts[0], 200);
  const decreased = context.nutritionAdjustmentSolve(model, { protein: 15.5 }, { 0: "decrease" });
  assert.equal(decreased.amounts[0], 50);
  const increased = context.nutritionAdjustmentSolve(model, { protein: 15.5 }, { 0: "increase" });
  assert.equal(increased.amounts[0], 100);
  const overridden = context.nutritionAdjustmentSolve(model, { protein: 31 }, { 0: "keep" }, { 0: 120 });
  assert.equal(overridden.amounts[0], 120);
  const whole = context.nutritionAdjustmentSolve(model, { protein: 31.3 }, { 1: "keep" });
  assert.equal(Number.isInteger(whole.amounts[0]), true);
  const decimal = context.nutritionAdjustmentModel({ items: [{ id: "meal", ingredientRows: [
    { name: "Chicken", ingredientId: "chicken", amount: 100.4, unit: "g" },
  ] }] }, catalog, ["protein"]);
  assert.equal(context.nutritionAdjustmentSolve(decimal, { protein: 31 }, { 0: "keep" }).amounts[0], 100);
  assert.equal(context.nutritionAdjustmentMatched("calories", 500, 500.5), true);
  assert.equal(context.nutritionAdjustmentMatched("protein", 50, 51), false);
});

test("meal adjustments do not silently treat unknown nutrition or manual totals as adjustable", () => {
  const catalog = [{ id: "chicken", name: "Chicken", amount: 100, unit: "g", totals: { calories: 165 } }];
  const entry = { items: [
    { id: "meal", name: "Lunch", totals: { calories: 215 }, ingredientRows: [
      { name: "Chicken", ingredientId: "chicken", amount: 100, unit: "g" },
      { name: "Custom sauce", amount: 20, unit: "g" },
    ] },
    { id: "manual", name: "Snack", totals: { calories: 50, protein: 5 }, ingredientRows: [] },
  ] };
  const model = context.nutritionAdjustmentModel(entry, catalog, ["calories", "protein"]);
  assert.equal(model.variables.length, 1);
  assert.equal(model.fixed.calories, 100);
  assert.equal(model.totals().calories, 265);
  assert.equal(model.unknown.has("protein"), true);
  assert.equal(model.totals().protein, null);
  const result = context.nutritionAdjustmentSolve(model, { calories: 347.5, protein: 50 });
  assert.equal(result.amounts[0], 150);
  assert.equal(result.totals.calories, 347.5);
  assert.equal(result.totals.protein, null);
  catalog[0].totals.protein = "<31";
  entry.items[0].totals.protein = 31;
  const estimated = context.nutritionAdjustmentModel(entry, catalog, ["protein"]);
  assert.equal(estimated.estimated.has("protein"), true);
  assert.equal(estimated.unknown.has("protein"), false);
});

test("daily energy separates estimated step burn from activity already included in maintenance", () => {
  const projection = context.dailyEnergyProjection({ calories: 2200, steps: 10000, baselineSteps: 5000,
    maintenance: 2400, weight: 150, goalWeekly: -1, goalWeight: 140 });
  assert.equal(projection.stepBurn, 400);
  assert.deepEqual(Array.from(projection.stepRange), [300, 500]);
  assert.equal(projection.adjustment, 200);
  assert.equal(projection.adjustedMaintenance, 2600);
  assert.equal(projection.balance, -400);
  assert.equal(projection.weekly, -0.8);
  assert.ok(Math.abs(projection.goalDifference - 0.2) < 0.000001);
  assert.equal(projection.weeksToGoal, 12.5);
  assert.equal(context.dailyEnergyProjection({ calories: 2200, steps: 10000, baselineSteps: 10000,
    maintenance: 2400, weight: 150 }).balance, -200);
  assert.equal(context.dailyEnergyProjection({ calories: 2200, steps: 10000, weight: 150 }).balance, null);
  assert.equal(context.dailyEnergyProjection({ steps: 10000 }).stepBurn, 400);
  assert.equal(context.dailyEnergyProjection({ calories: 2200, steps: 10000, baselineSteps: 10000, maintenance: 2400,
    weight: 150, goalWeight: 140 }).weeksToGoal, 25);
});

test("weekly routine volume uses equal scales and separate light grey indirect segments", () => {
  const routine = vm.createContext({
    document: {
      createElement: () => new Element(),
      getElementById: (id) => element(`routine-${id}`),
      querySelectorAll: () => [
        { muscles: "Chest", primary: "Chest", sets: 3 },
        { muscles: "Chest", primary: "Chest", sets: 5 },
        { muscles: "Lats, Chest, Biceps", primary: "Back", sets: 6 },
        { muscles: "Shoulders", primary: "Shoulders", sets: 4 },
      ].map(({ muscles, primary, sets }) => ({
        dataset: { primaryMuscles: primary },
        querySelector: (selector) => selector === ".muscles" ? { textContent: muscles } : { textContent: primary },
        querySelectorAll: () => [{ textContent: `${sets} sets 8-12 reps` }],
      })),
    },
  });
  vm.runInContext(section("    function renderWeeklyVolume()", "    renderWeeklyVolume();") +
    "\nrenderWeeklyVolume();", routine);
  const rows = element("routine-volume-rows").children;
  const chest = rows.find((row) => row.children[0].textContent === "Chest");
  const back = rows.find((row) => row.children[0].textContent === "Back");
  const biceps = rows.find((row) => row.children[0].textContent === "Biceps");
  assert.equal(chest.children[2].textContent, "8 sets (+6 indirect)");
  assert.equal(chest.children[1]["aria-valuenow"], "14");
  assert.equal(chest.children[1]["aria-valuemax"], "14");
  assert.equal(chest.children[1]["aria-valuetext"], "8 direct planned sets per week, 6 indirect");
  assert.equal(chest.children[1].children[0].style.width, `${8 / 14 * 100}%`);
  assert.equal(chest.children[1].children[1].style.width, `${6 / 14 * 100}%`);
  assert.equal(chest.children[1].children[1].className, "volume-fill indirect");
  assert.equal(back.children[2].textContent, "6 sets");
  assert.equal(back.children[1].children[0].style.width, `${6 / 14 * 100}%`);
  assert.equal(back.children[1].children[1].style.width, "0%");
  assert.equal(biceps.children[2].textContent, "0 sets (+6 indirect)");
  assert.equal(biceps.children[1].children[0].style.width, "0%");
  assert.equal(biceps.children[1].children[1].style.width, `${6 / 14 * 100}%`);
  assert.match(html, /grid-template-columns: minmax\(0, 155px\) minmax\(40px, 1fr\) 140px/);
  assert.match(html, /grid-template-columns: minmax\(0, 100px\) minmax\(30px, 1fr\) 125px/);
  assert.match(html, /\.volume-fill\.indirect\s*\{\s*background: #d4d4d4/);
});

test("tracker workspace navigation groups loggers, insights and history without removing features", () => {
  for (const workspace of ["strength", "body", "nutrition", "milestones"])
    assert.match(html, new RegExp(`data-workspace-nav="${workspace}"`));
  assert.match(html, /data-workspace="strength" data-view="loggers"/);
  assert.match(html, /data-workspace="strength" data-view="insights"/);
  assert.doesNotMatch(html, /data-workspace="nutrition" data-view="plans"/);
  assert.match(html, /data-workspace="milestones" data-view="achievement"/);
  assert.match(html, /data-jump-tab="strength" data-jump-group="loggers"/);
  assert.match(html, /id="nutritionHistory"/);
  assert.match(html, /id="bodyRows"/);
  assert.match(html, /id="muscleRows"/);
  assert.match(html, /section\[id\^="day-"\] \{ display: grid; grid-template-columns: minmax\(0, 1fr\)/);
});

test("workspace controls retain the black palette and do not scroll on selection", () => {
  assert.match(html, /--bg: #0a0a0a/);
  assert.match(html, /--panel: #171717/);
  assert.match(html, /--control-bg: #242424/);
  assert.doesNotMatch(html, /#0b1017|#141c27|#1d2837|#37465b/);
  assert.match(html, /data-view="insights"[^>]*>Graphs &amp; Stats/);
  assert.doesNotMatch(html, /setWorkspaceView\(button\.dataset\.workspace, button\.dataset\.view, true\)/);
});

test("plateau lists limit their height to ten workouts and account for scroll position", () => {
  let resize;
  const routine = vm.createContext({
    ResizeObserver: class { constructor(callback) { resize = callback; } observe() {} disconnect() {} },
    MutationObserver: class { observe() {} },
  });
  vm.runInContext(section("      function limitVisibleItems(", "      function labelTableRows("), routine);
  const container = {
    children: Array.from({ length: 12 }, (_, index) => ({
      getBoundingClientRect: () => ({ bottom: 60 + index * 50 }),
    })),
    style: {}, scrollTop: 0, offsetHeight: 0, clientHeight: 0,
    getClientRects: () => [{}],
    getBoundingClientRect: () => ({ top: 10 }),
  };
  routine.limitVisibleItems(container, 10);
  assert.equal(container.style.maxHeight, "499px");
  container.scrollTop = 100;
  resize();
  assert.equal(container.style.maxHeight, "599px");
  container.children = container.children.slice(0, 10);
  resize();
  assert.equal(container.style.maxHeight, "");
  assert.match(html, /class="plateau-scroll" id="plateauExercises" tabindex="0" role="region"/);
  assert.match(html, /id="plateauPanel"/);
});

test("navigation rows opt into responsive menus and retain accessible toggle controls", () => {
  for (const title of ["Fitness Pages", "Vantage Sections", "Strength Views", "Measurement Views", "Nutrition Views", "Journey Views", "Routine Views", "Diet Phases"])
    assert.match(html, new RegExp(`data-responsive-menu data-menu-title="${title}"`));
  assert.match(html, /toggle\.className = "responsive-menu-toggle"/);
  assert.match(html, /aria-expanded/);
  assert.match(html, /event\.key === "Escape"/);
  assert.match(html, /data-menu-collapsed="true"\]:not\(\[data-menu-open="true"\]\)/);
  assert.match(html, /\.responsive-menu\[data-responsive-menu\] \{ display: flex; align-items: center; position: relative; \}/);
  assert.doesNotMatch(html, /\.responsive-menu:not\(\.tracker-tabs\):not\(\.page-switcher\)/);
  assert.match(html, /\.page-switcher\[data-responsive-menu\] \{ display: grid; grid-template-columns: minmax\(0, 1fr\) auto minmax\(0, 1fr\); position: sticky; top: 0; z-index: 100; \}/);
  assert.match(html, /function resizeEmbeddedPage\(frame\)/);
  assert.match(html, /height: auto;\s*min-height: calc\(100vh - 65px\)/);
});

test("responsive menus have distinct visible names and routine tabs stay equal width", () => {
  assert.match(html, /data-menu-title="Diet Phases" data-menu-label="Phases"/);
  assert.match(html, /id="meal-plan-days" class="days" aria-label="Days of the week"/);
  assert.match(html, /data-menu-title="Strength Views" data-menu-label="Strength"/);
  assert.match(html, /label\.textContent = element\.dataset\.menuLabel \|\| element\.dataset\.menuTitle \|\| "Menu"/);
  assert.doesNotMatch(html, /#tab-volume\s*\{\s*grid-column: 1 \/ -1/);
  assert.match(html, /nav\[data-responsive-menu\] button \{ padding: 8px 4px; white-space: nowrap; \}/);
  assert.match(html, /nav\[data-responsive-menu\]\[data-menu-layout="equal"\] \.responsive-menu-items > button \{ min-width: 75px/);
  assert.match(html, /nav\.days:not\(\.phases\) \.responsive-menu-items > button \{ min-width: 72px/);
  assert.match(html, /\.responsive-menu\[data-responsive-menu\] \{ display: flex; align-items: center; position: relative; \}/);
  assert.match(html, /id="phase-buttons"[^>]*data-menu-always data-menu-collapsed="true"/);
  assert.match(html, /element\.hasAttribute\("data-menu-always"\)/);
  assert.equal((html.match(/font: 14px system-ui, Segoe UI, sans-serif;\s*font-weight: 400;/g) || []).length, 2);
});
