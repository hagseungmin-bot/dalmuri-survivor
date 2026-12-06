const { app, BrowserWindow, Menu, ipcMain, session } = require("electron");
const path = require("path");

app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
// 다른 창에 가려져도 멀티플레이 연결이 끊기지 않게 게임을 계속 돌려요.
app.commandLine.appendSwitch("disable-renderer-backgrounding");
app.commandLine.appendSwitch("disable-background-timer-throttling");
app.commandLine.appendSwitch("disable-backgrounding-occluded-windows");
app.commandLine.appendSwitch("disable-features", "CalculateNativeWinOcclusion");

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
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
  });
  win.loadFile(path.join(__dirname, "game.html"));
  win.webContents.on("page-title-updated", (e) => e.preventDefault());
  // 전체화면은 브라우저 방식(requestFullscreen)이 아니라 창 자체로 바꿔요. 그래야 Esc 를 눌러도 안 풀리고 게임이 Esc 를 받아요.
  const tell = () => { if (!win.isDestroyed()) win.webContents.send("dalmuri:fullscreen", win.isFullScreen()); };
  win.on("enter-full-screen", tell);
  win.on("leave-full-screen", tell);
}

ipcMain.handle("dalmuri:set-fullscreen", (e, on) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  if (win) win.setFullScreen(!!on);
  return !!win;
});
ipcMain.handle("dalmuri:is-fullscreen", (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  return !!win && win.isFullScreen();
});

app.whenReady().then(createWindow);
app.on("window-all-closed", () => {
  session.defaultSession.flushStorageData();
  app.quit();
});
