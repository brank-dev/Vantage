const { app, BrowserWindow, shell } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const userData = app.getPath("userData");
fs.mkdirSync(userData, { recursive: true });
app.setPath("userData", userData);
app.setName("Vantage");
app.setAppUserModelId("com.fitnessprogresstracker.app");

function createWindow() {
  const entry = pathToFileURL(path.join(__dirname, "..", "dist", "index.html")).href;
  const window = new BrowserWindow({
    width: 1280,
    height: 900,
    minWidth: 360,
    minHeight: 540,
    title: "Vantage",
    icon: path.join(__dirname, "..", "dist", "icons", "icon.ico"),
    backgroundColor: "#000000",
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url).catch(console.error);
    return { action: "deny" };
  });
  window.webContents.on("will-navigate", (event, url) => {
    if (url.split("#")[0] !== entry) event.preventDefault();
  });
  window.once("ready-to-show", () => window.show());
  window.loadURL(`${entry}#desktop-splash`);
}

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
