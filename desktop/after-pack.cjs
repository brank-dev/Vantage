const path = require("node:path");

module.exports = async function afterPack(context) {
  if (process.platform !== "win32") return;
  const { rcedit } = await import("rcedit");
  const executable = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.exe`);
  await rcedit(executable, {
    icon: path.join(__dirname, "..", "dist", "icons", "icon.ico"),
    "version-string": {
      FileDescription: "Vantage",
      ProductName: "Vantage",
      CompanyName: "Vantage",
      InternalName: "Vantage",
    },
    "file-version": context.packager.appInfo.version,
    "product-version": context.packager.appInfo.version,
  });
};
