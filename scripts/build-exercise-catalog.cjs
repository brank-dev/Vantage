const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const output = path.join(root, "exercise-catalog.json");
if (!fs.existsSync(output)) {
  const backup = JSON.parse(fs.readFileSync(path.join(root, "vantage-backup.json"), "utf8"));
  const catalog = new Map();
  backup.routine.forEach((day) => day.exercises.forEach((exercise) => {
    const id = exercise.trackerExercise || exercise.name;
    if (catalog.has(id)) return;
    catalog.set(id, { ...exercise, id, fields: (exercise.fields || []).map((field) => ({ ...field, value: "" })) });
  }));
  fs.writeFileSync(output, JSON.stringify([...catalog.values()], null, 2) + "\n");
}
