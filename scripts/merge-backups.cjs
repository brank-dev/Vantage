const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const fitness = path.join(root, "vantage-backup.json");
const routine = path.join(root, "upper-lower-routine-backup.json");
const data = JSON.parse(fs.readFileSync(fitness, "utf8"));
const groups = [
  { title: "Personal Achievements", type: "achievement", items: [
    ["quitSmoking", "No Weed"], ["quitVaping", "No Vaping"],
    ["quitNicotinePouches", "No Nicotine Pouches"], ["startedGym", "Gym Consistency"],
  ] },
  { title: "Training Phases", type: "training", items: [
    ["startedFullBodySplit", "Full Body Split"], ["startedUpperLowerSplit", "Upper Lower Split"],
  ] },
  { title: "Diet Phases", type: "diet", items: [
    ["startedBulkingDiet", "First Bulk", "bulk"], ["startedMaintenance", "First Maintenance Phase", "maintenance"],
    ["startedCut", "First Cut", "cut"], ["startedSecondMaintenance", "Second Maintenance Phase", "maintenance"],
    ["startedLeanBulk", "First Lean Bulk", "bulk"], ["startedSecondCut", "Second Cut", "cut"],
  ] },
];
const aliases = {
  "Reverse Fly": "Machine Reverse Fly", "Pallof Press": "Cable Pallof Press",
  "Weighted Pull-Ups": "Pull-Ups", "Weighted Dips": "Dips", "Hammer Curls": "Preacher Hammer Curls",
  "Farmer Carries": "Farmer's Carries", "Reverse Wrist Curls": "Dumbbell Reverse Wrist Curls",
  "Rope Triceps Pushdowns": "Cable Tricep Pushdown", "Face Pulls": "Cable Face Pulls",
  "Cable Wrist Curls": "Dumbbell Wrist Curls", "Cable Tibialis Raises": "Kettlebell Tibialis Raises",
};
const recordMaxes = ["Bench Press", "Incline Bench Press", "Machine Chest Press", "Lat Pulldown (Wide Grip)",
  "Machine Low Row", "Machine Shoulder Press", "Leg Press (Standard Foot Placement)", "Leg Press (High Foot Placement)",
  "Romanian Deadlifts (RDLs)", "Pull-ups", "Dips"];
const exerciseModes = {
  "Reverse Crunches": "bodyweight", "Dead Bug": "bodyweight", "Bird Dogs": "bodyweight",
  "Planks": "timed", "Side Plank": "timed", "Farmer's Carries": "weighted-timed",
  "Dips": "bodyweight-load", "Pull-ups": "bodyweight-load", "Push-ups": "optional",
  "Hanging Leg Raises": "optional-reps",
};
const legacyStrengthMuscles = {
  "Machine Chest Press": ["Chest"], "Machine Pectoral Fly": ["Chest"],
  "Hammer Curls": ["Biceps", "Forearms & grip"], "Dumbbell Calf Raises": ["Calves"],
  "Reverse Crunches": ["Abdominals"], "Dead Bug": ["Abdominals", "Core stabilisers"],
  "Bird Dogs": ["Core stabilisers"], "Lying Leg Raises": ["Abdominals", "Hip flexors"],
  "Planks": ["Abdominals", "Core stabilisers"], "Side Plank": ["Obliques", "Core stabilisers"],
  "Push-ups": ["Chest", "Triceps"],
};
data.recordMaxExercises ||= recordMaxes;
data.exerciseModes ||= exerciseModes;
data.legacyStrengthMuscles ||= legacyStrengthMuscles;
const decode = (value) => value.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
const text = (html, tag) => decode(html.match(new RegExp(`<${tag}(?: [^>]*)?>([\\s\\S]*?)<\\/${tag}>`))?.[1]?.trim() || "");
const attribute = (html, name) => decode(html.match(new RegExp(`${name}="([^"]*)"`))?.[1] || "");
const template = fs.readFileSync(path.join(root, "tracker.html"), "utf8").split('<template id="routineTemplate">')[1]?.split("</template>")[0] || "";
const days = ["Monday", "Tuesday", "Thursday", "Friday"];
if (!data.routine && template.includes("<article")) {
  data.routine = [...template.matchAll(/<section role="tabpanel" id="day-(\d+)"[^>]*>([\s\S]*?)<\/section>/g)].map((match) => {
    const index = Number(match[1]);
    const body = match[2];
    const exercises = [...body.matchAll(/<article([^>]*)>([\s\S]*?)<\/article>/g)].map((article) => {
      const name = text(article[2], "h3");
      const details = [...article[2].matchAll(/<li>([\s\S]*?)<\/li>/g)].map((item) => decode(item[1].trim()));
      const prescription = details.find((item) => /^\d+\s+sets?\b/i.test(item)) || "";
      const target = /^(\d+)\s+sets?\s+(\d+)[–-](\d+)(?:\s+(reps|seconds)|(?=,))/i.exec(prescription);
      const qualifier = /\bper (?:arm|leg|side)\b/i.exec(prescription)?.[0] || "";
      const fields = details.filter((item) => item !== prescription && item.includes(":")).map((item) => {
        const separator = item.indexOf(":");
        return { label: item.slice(0, separator).trim(), value: item.slice(separator + 1).trim() };
      });
      const description = [...article[2].matchAll(/<p(?: [^>]*)?>([\s\S]*?)<\/p>/g)].map((item) => decode(item[1].trim()))[1] || "";
      return { name, trackerExercise: attribute(article[1], "data-tracker-exercise") || (name === "Pull-Ups" ? "Pull-ups" : name),
        muscles: text(article[2], "p"), primaryMuscles: attribute(article[1], "data-primary-muscles").split("|").filter(Boolean),
        description, fields, sets: Number(target?.[1] || 0), min: Number(target?.[2] || 0), max: Number(target?.[3] || 0),
        unit: target?.[4] === "seconds" ? "seconds" : "reps", qualifier };
    });
    return { day: days[index], title: text(body, "h2"), exercises };
  });
}
data.routine?.forEach((day) => day.exercises.forEach((exercise) => {
  exercise.recordMax = data.recordMaxExercises.includes(exercise.trackerExercise || exercise.name);
  exercise.mode ||= data.exerciseModes[exercise.trackerExercise || exercise.name] || "weighted";
}));
if (!data.routineSplit && data.routine?.some((day) => /upper|lower/i.test(day.title || ""))) data.routineSplit = "upper-lower";

if (!data.milestoneGroups) data.milestoneGroups = groups;
if (fs.existsSync(routine)) {
  const backup = JSON.parse(fs.readFileSync(routine, "utf8"));
  data.routineSettings = data.routineSettings || {};
  Object.entries(backup.settings).forEach(([key, value]) => {
    data.routineSettings[key] = { ...data.routineSettings[key], ...value };
  });
  Object.entries(backup.settings).forEach(([key, value]) => {
    const name = aliases[key] || key;
    if (name !== key) data.routineSettings[name] = { ...value, ...backup.settings[name] };
  });
}
data.type = "vantage-backup";
data.version = 2;
data.settings ||= { accent: "#dc143c", chartColors: {} };
fs.writeFileSync(fitness, JSON.stringify(data, null, 2) + "\n");
