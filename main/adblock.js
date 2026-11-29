// Bloqueador de anúncios, parte do processo principal. As outras camadas ficam em player-preload.js:
//   prune: tira os anúncios da resposta do player · skip: pula o que escapar · net: corta os servidores (aqui)
const { ipcMain } = require("electron");

const AB_LAYERS = (process.env.FOCO_AB || "prune,skip,net").split(",");   // (FOCO_AB serve para testar camadas isoladas)
const AD_URLS = [
  "*://*.doubleclick.net/*", "*://*.googlesyndication.com/*", "*://*.googleadservices.com/*",
  "*://*.google-analytics.com/*", "*://www.youtube.com/pagead/*", "*://www.youtube.com/api/stats/ads*",
  "*://www.youtube.com/get_midroll_info*", "*://www.youtube.com/youtubei/v1/player/ad_break*",
  "*://*.youtube.com/pcs/activeview*", "*://www.youtube.com/pagead/adview*",
];

/** isEnabled(): lê o ajuste na hora, para valer sem reiniciar */
function setupAdblock(ses, isEnabled) {
  // o player (página do YouTube) pergunta quais camadas estão ligadas
  ipcMain.on("adblock-enabled", (e) => { e.returnValue = isEnabled() ? AB_LAYERS : false; });
  ses.webRequest.onBeforeRequest({ urls: AD_URLS }, (_d, cb) => cb({ cancel: isEnabled() && AB_LAYERS.includes("net") }));
}

module.exports = { setupAdblock };
