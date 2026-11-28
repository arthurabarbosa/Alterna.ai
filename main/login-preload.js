// Janela de login: faz a página ver um Firefox coerente (o Google bloqueia "Chrome" que não é Chrome).
const { contextBridge, webFrame } = require("electron");

function looksLikeFirefox() {
  const def = (obj, key, value) => { try { Object.defineProperty(obj, key, { get: () => value, configurable: true }); } catch {} };
  def(Navigator.prototype, "userAgentData", undefined);   // só o Chromium tem
  def(Navigator.prototype, "vendor", "");                  // Chrome: "Google Inc." / Firefox: ""
  def(Navigator.prototype, "webdriver", false);
  try { delete window.chrome; } catch {}
  def(window, "chrome", undefined);
}

try { contextBridge.executeInMainWorld({ func: looksLikeFirefox }); }
catch { webFrame.executeJavaScript(`(${looksLikeFirefox})()`); }
