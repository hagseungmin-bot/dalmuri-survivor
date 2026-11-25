const { app, BrowserWindow, Menu, session } = require("electron");
const path = require("path");

app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");

function createWindow() {
  Menu.setApplicationMenu(null);
  const win = new BrowserWindow({
    width: 1280,
    height: 760,
    minWidth: 960,
    minHeight: 600,
    title: "달무리 서바이버",
    icon: path.join(__dirname, "icon.png"),
    backgroundColor: "#05030f",
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false },
  });
  win.loadFile(path.join(__dirname, "game.html"));
  win.webContents.on("page-title-updated", (e) => e.preventDefault());
}

app.whenReady().then(createWindow);
app.on("window-all-closed", () => {
  session.defaultSession.flushStorageData();
  app.quit();
});
