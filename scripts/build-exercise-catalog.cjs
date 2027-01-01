const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const output = path.join(root, "exercise-catalog.json");
const backupPath = path.join(root, "vantage-backup.json");
const catalog = new Map(fs.existsSync(output) ? JSON.parse(fs.readFileSync(output, "utf8")).map((exercise) => [exercise.id || exercise.name, exercise]) : []);
const aliases = new Map([
  ["Hanging Leg Raises", "Hanging Leg Raises (Knees to Chest)"],
  ["Pull-ups", "Pull-ups (Neutral Grip)"], ["Pull-Ups", "Pull-ups (Neutral Grip)"],
  ["Weighted Pull-Ups", "Pull-ups (Neutral Grip)"], ["Weighted Pull-ups", "Pull-ups (Neutral Grip)"],
  ["Lat Pulldown", "Lat Pulldown (Wide Grip)"],
]);
if (fs.existsSync(backupPath)) {
  const backup = JSON.parse(fs.readFileSync(backupPath, "utf8"));
  (backup.routine || []).forEach((day) => day.exercises.forEach((exercise) => {
    const original = exercise.trackerExercise || exercise.name, id = aliases.get(original) || original;
    if (catalog.has(id)) return;
    catalog.set(id, { ...exercise, name: aliases.get(exercise.name) || exercise.name, trackerExercise: id, id,
      fields: (exercise.fields || []).map((field) => ({ ...field, value: "" })) });
  }));
}
if (!fs.existsSync(output) || fs.readFileSync(output, "utf8") !== JSON.stringify([...catalog.values()], null, 2) + "\n") {
  if (!catalog.size) throw Error("The global exercise catalog and backup are both missing.");
  fs.writeFileSync(output, JSON.stringify([...catalog.values()], null, 2) + "\n");
}
