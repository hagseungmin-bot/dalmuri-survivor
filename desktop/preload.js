// 게임 화면(웹 페이지)이 창 전체화면을 켜고 끌 수 있게 이어 줘요.
// 브라우저의 전체화면(requestFullscreen)은 Esc 를 누르면 풀려서, exe 에서는 창 자체를 전체화면으로 바꿔요.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("dalmuriDesktop", {
  setFullscreen: (on) => ipcRenderer.invoke("dalmuri:set-fullscreen", !!on),
  isFullscreen: () => ipcRenderer.invoke("dalmuri:is-fullscreen"),
  onFullscreen: (cb) => {
    ipcRenderer.on("dalmuri:fullscreen", (_event, on) => cb(!!on));
  },
});
