// Roda DENTRO da página do YouTube (no <webview> do player).
// Transforma a página de vídeo num player puro (modo cinema) e conversa com a interface do Foco.
const { ipcRenderer, contextBridge, webFrame } = require("electron");

// ------------------------------------------------------------------ bloqueador de anúncios
const LAYERS = (() => { try { return ipcRenderer.sendSync("adblock-enabled") || []; } catch { return ["prune", "skip", "net"]; } })();
const ADBLOCK = LAYERS.length > 0;

// 1ª camada: roda no "mundo" da página ANTES dos scripts do YouTube e apaga os anúncios
// da resposta do player (o mesmo que os filtros do uBlock Origin fazem).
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
  let ipr;
  try {
    Object.defineProperty(window, "ytInitialPlayerResponse", { configurable: true, get: () => ipr, set: (v) => { ipr = clean(v); } });
  } catch {}
}
if (LAYERS.includes("prune")) {
  try { contextBridge.executeInMainWorld({ func: pruneAds }); }
  catch { webFrame.executeJavaScript(`(${pruneAds})()`); }
}

// 2ª camada: se algum anúncio passar, pula/acelera e deixa mudo até acabar.
let adMuted = false;
function skipAds() {
  const p = document.getElementById("movie_player");
  const v = document.querySelector("video.html5-main-video") || document.querySelector("video");
  if (!p || !v) return;
  if (p.classList.contains("ad-showing") || p.classList.contains("ad-interrupting")) {
    document.querySelector(".ytp-skip-ad-button, .ytp-ad-skip-button, .ytp-ad-skip-button-modern, button[id^='skip-button']")?.click();
    if (!adMuted) { adMuted = true; v.dataset.focoMuted = v.muted ? "1" : "0"; v.muted = true; ipcRenderer.sendToHost("adskip"); }
    if (Number.isFinite(v.duration) && v.duration > 0) v.currentTime = Math.max(v.currentTime, v.duration - 0.05);
    v.playbackRate = 16;
  } else if (adMuted) {
    adMuted = false;
    v.muted = v.dataset.focoMuted === "1";
    v.playbackRate = 1;
  }
  // aviso de "bloqueadores de anúncio não são permitidos": fecha e continua tocando
  const nag = document.querySelector("ytd-enforcement-message-view-model");
  if (nag) {
    nag.closest("tp-yt-paper-dialog")?.remove();
    document.querySelector("tp-yt-iron-overlay-backdrop")?.remove();
    if (v.paused) v.play().catch(() => {});
  }
}
if (LAYERS.includes("skip")) setInterval(skipAds, 250);

const AD_CSS = `
.ytp-ad-module, .ytp-ad-overlay-container, .ytp-ad-image-overlay, .ytp-ad-text-overlay, .ytp-ad-player-overlay,
.ytp-ad-player-overlay-layout, .video-ads, #player-ads, ytd-ad-slot-renderer, ytd-player-legacy-desktop-watch-ads-renderer,
ytd-companion-slot-renderer, ytd-action-companion-ad-renderer, ytd-promoted-sparkles-web-renderer, ytd-banner-promo-renderer,
.ytp-featured-product, ytd-merch-shelf-renderer, ytd-enforcement-message-view-model, tp-yt-iron-overlay-backdrop { display: none !important; }
`;

const CSS = (ADBLOCK ? AD_CSS : "") + `
html, body, ytd-app { background: #000 !important; overflow: hidden !important; }
ytd-app { --ytd-masthead-height: 0px !important; }
#masthead-container, ytd-masthead, #secondary, #below, #related, #comments, ytd-watch-metadata,
tp-yt-app-drawer, ytd-mini-guide-renderer, #guide, ytd-miniplayer, #chat, #panels,
.ytp-endscreen-content, .ytp-ce-element, .ytp-pause-overlay, .ytp-suggested-action, .ytp-paid-content-overlay,
.ytp-chrome-top, .ytp-gradient-top, .ytp-miniplayer-button, .ytp-remote-button, .ytp-size-button,
.ytp-autonav-endscreen-countdown-overlay, .ytp-next-button, ytd-engagement-panel-section-list-renderer,
.ytp-fullerscreen-edu-button, .ytp-cards-teaser, .iv-branding { display: none !important; }
#page-manager { margin-top: 0 !important; }
ytd-watch-flexy { --ytd-watch-flexy-masthead-height: 0px !important; --ytd-watch-flexy-space-below-player: 0px !important; }
#full-bleed-container, #player-full-bleed-container, #player-theater-container, ytd-watch-flexy[theater] #player-wide-container {
  height: 100vh !important; max-height: 100vh !important; min-height: 100vh !important; }
#columns { display: none !important; }
`;

let lastId = null, lastMove = 0;

function videoId() { return new URL(location.href).searchParams.get("v"); }

function inject() {
  if (!document.getElementById("foco-css")) {
    const s = document.createElement("style");
    s.id = "foco-css"; s.textContent = CSS;
    (document.head || document.documentElement).appendChild(s);
  }
  // garante o modo cinema (player largo) e desliga o "tocar próximo" do YouTube
  const flexy = document.querySelector("ytd-watch-flexy");
  if (flexy && !flexy.hasAttribute("theater") && !flexy.hasAttribute("full-bleed-player")) document.querySelector(".ytp-size-button")?.click();
  const auto = document.querySelector('.ytp-autonav-toggle-button[aria-checked="true"]');
  if (auto) auto.click();
}

// o YouTube mexe no DOM o tempo todo: reaplica no máximo uma vez por quadro
let queued = false;
new MutationObserver(() => {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; inject(); });
}).observe(document, { childList: true, subtree: true });
document.addEventListener("DOMContentLoaded", inject);

setInterval(() => {
  const v = document.querySelector("video.html5-main-video, video");
  const id = videoId();
  if (id !== lastId) { lastId = id; window.dispatchEvent(new Event("resize")); ipcRenderer.sendToHost("video", { id, url: location.href }); }
  if (v && v.duration) ipcRenderer.sendToHost("progress", { id, pos: v.currentTime, dur: v.duration, paused: v.paused });
  window.dispatchEvent(new Event("resize"));
}, 2000);

document.addEventListener("ended", (e) => { if (e.target.tagName === "VIDEO") ipcRenderer.sendToHost("ended", { id: videoId() }); }, true);
document.addEventListener("play", (e) => { if (e.target.tagName === "VIDEO") ipcRenderer.sendToHost("state", "play"); }, true);
document.addEventListener("pause", (e) => { if (e.target.tagName === "VIDEO") ipcRenderer.sendToHost("state", "pause"); }, true);
document.addEventListener("mousemove", (e) => {
  const t = Date.now();
  if (t - lastMove > 120) { lastMove = t; ipcRenderer.sendToHost("mousemove", e.clientY); }   // a altura revela as abas
}, true);
document.addEventListener("keydown", (e) => {
  if (e.target.matches?.("input, textarea, [contenteditable]")) return;
  if (["i", "n"].includes(e.key.toLowerCase()) && !e.ctrlKey && !e.altKey) {   // atalhos do Foco (e evita o miniplayer do YouTube)
    e.preventDefault(); e.stopImmediatePropagation(); ipcRenderer.sendToHost("key", e.key.toLowerCase());
  }
}, true);

// comandos vindos da interface
ipcRenderer.on("cmd", (_e, cmd, arg) => {
  const v = document.querySelector("video");
  if (!v) return;
  if (cmd === "seek") v.currentTime = arg;
  if (cmd === "pause") v.pause();
  if (cmd === "play") v.play();
  if (cmd === "toggle") v.paused ? v.play() : v.pause();
});
