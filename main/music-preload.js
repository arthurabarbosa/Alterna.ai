// Roda dentro do music.youtube.com: bloqueia anúncios e conversa com o mini player da barra lateral.
// (Preload em sandbox não carrega outros arquivos, por isso o filtro de anúncios é repetido aqui.)
const { ipcRenderer, contextBridge, webFrame } = require("electron");

const LAYERS = (() => { try { return ipcRenderer.sendSync("adblock-enabled") || []; } catch { return ["prune", "skip"]; } })();

function pruneAds() {
  const KEYS = ["adPlacements", "adSlots", "playerAds", "adBreakHeartbeatParams", "adBreakParams"];
  const clean = (o) => {
    if (o && typeof o === "object") {
      for (const k of KEYS) if (k in o) delete o[k];
      if (o.playerResponse && typeof o.playerResponse === "object") clean(o.playerResponse);
    }
    return o;
  };
  const parse = JSON.parse;
  JSON.parse = function (...a) { return clean(parse.apply(this, a)); };
  const json = Response.prototype.json;
  Response.prototype.json = function () { return json.call(this).then(clean); };
}
if (LAYERS.includes("prune")) {
  try { contextBridge.executeInMainWorld({ func: pruneAds }); }
  catch { webFrame.executeJavaScript(`(${pruneAds})()`); }
}

let adMuted = false;
function skipAds() {
  const v = document.querySelector("video");
  if (!v) return;
  const ad = !!document.querySelector("#movie_player.ad-showing, #movie_player.ad-interrupting");
  if (ad) {
    document.querySelector(".ytp-skip-ad-button, .ytp-ad-skip-button, .ytp-ad-skip-button-modern")?.click();
    if (!adMuted) { adMuted = true; v.dataset.altMuted = v.muted ? "1" : "0"; v.muted = true; }
    if (Number.isFinite(v.duration) && v.duration > 0) v.currentTime = Math.max(v.currentTime, v.duration - 0.05);
  } else if (adMuted) {
    adMuted = false;
    v.muted = v.dataset.altMuted === "1";
  }
}
if (LAYERS.includes("skip")) setInterval(skipAds, 300);

const text = (sel) => document.querySelector(sel)?.textContent?.trim() || "";
let last = "";
function report() {
  const v = document.querySelector("video");
  const state = {
    title: text("ytmusic-player-bar .title"),
    artist: text("ytmusic-player-bar .byline").split(" • ")[0],
    cover: document.querySelector("ytmusic-player-bar img.image")?.src || "",
    playing: !!v && !v.paused && !v.ended,
  };
  const s = JSON.stringify(state);
  if (s !== last) { last = s; ipcRenderer.sendToHost("track", state); }
}
setInterval(report, 1000);
document.addEventListener("play", () => { ipcRenderer.sendToHost("play"); report(); }, true);
document.addEventListener("pause", () => report(), true);

ipcRenderer.on("cmd", (_e, cmd) => {
  const v = document.querySelector("video");
  if (cmd === "toggle" && v) (v.paused ? document.querySelector("#play-pause-button")?.click() ?? v.play() : v.pause());
  if (cmd === "pause" && v) v.pause();
  if (cmd === "next") document.querySelector("ytmusic-player-bar .next-button")?.click();
  if (cmd === "prev") document.querySelector("ytmusic-player-bar .previous-button")?.click();
});
