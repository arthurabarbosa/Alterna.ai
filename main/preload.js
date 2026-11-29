// Ponte segura entre a interface e o processo principal: expõe window.foco.call(rota, dados) e window.foco.on(evento).
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("foco", {
  call: (name, arg) => ipcRenderer.invoke("api", name, arg),
  on: (ch, fn) => {
    const ok = ["win-state", "win-focus", "player-key", "channels-updated", "account-updated", "open-link"];
    if (ok.includes(ch)) ipcRenderer.on(ch, (_e, ...a) => fn(...a));
  },
});
