"use strict";
/* Links externos, idioma e inicialização. */

// ------------------------------------------------------------------ links externos
function openLink(r) {
  if (!r) return;
  if (r.music) { Music.open(r.music); location.hash = "#/music"; return; }
  if (!$("#player").hidden) Tabs.minimizeVideo();
  setTimeout(() => (Tabs.open(r.hash), window.focus()), 30);
}
async function openText(text) {
  const r = await call("parseLink", { text }).catch(() => null);
  if (r) openLink(r); else toast(tr("Não é um link do YouTube"));
}
document.addEventListener("paste", (e) => {
  if (/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName)) return;
  const text = e.clipboardData.getData("text/plain").trim();
  if (/youtu\.?be|^alterna:/i.test(text)) openText(text);
});

// ------------------------------------------------------------------ idioma
function changeLanguage(lang) {
  localStorage.setItem("lang", lang);
  location.reload();
}
async function toggleLanguage() {
  const lang = LANG === "en" ? "pt" : "en";
  await call("settingsSave", { lang });
  changeLanguage(lang);
}

async function importFile(f) {
  const drop = $("#drop"); if (drop) drop.innerHTML = `<span class="spin"></span><span>${tr("Importando…")}</span>`;
  try {
    const r = await call("importData", { bytes: new Uint8Array(await f.arrayBuffer()) });
    toast(tr("Importado: {c} canais e {h} vídeos", { c: r.channels, h: r.history }));
    memo.clear(); await loadSidebar(); route();
  } catch (err) { toast(tr(err.message)); route(); }
}
document.addEventListener("mouseup", (e) => { if (e.button === 3) { e.preventDefault(); Tabs.back(); } if (e.button === 4) { e.preventDefault(); Tabs.forward(); } });

window.foco.on("win-focus", (f) => document.body.classList.toggle("blurred", !f));
function applyWinState(st) {
  document.body.classList.toggle("maxed", !!(st.maximized || st.fullscreen));
  document.body.classList.toggle("fullscreen", !!st.fullscreen);
}
window.foco.on("win-state", applyWinState);
window.foco.on("open-link", openLink);
window.foco.on("player-key", (k) => { if (k === "Escape" && !$("#player").hidden) Tabs.minimizeVideo(); });
window.foco.on("channels-updated", () => { loadSidebar(); invalidate("feed"); });
window.foco.on("account-updated", () => { refreshAccount(); memo.clear(); loadSidebar(); });

// ------------------------------------------------------------------ início
(async () => {
  document.body.dataset.mode = MODE;
  INFO = await call("info");
  SETTINGS = await call("settings").catch(() => ({}));
  if ((SETTINGS.lang || "pt") !== LANG) return changeLanguage(SETTINGS.lang || "pt");
  memo.set("settings", { data: SETTINGS, t: Date.now() });
  $("#langBtn").textContent = LANG === "en" ? "EN" : "PT";
  $("#langBtn").onclick = toggleLanguage;
  applyColors(); renderThemeBtn();
  for (const el of [view, $(".side-scroll"), $("#pPanelBox")]) smoothScroll.attach(el);
  smoothScroll.setEnabled(SETTINGS.smoothScroll !== false);
  call("win", { action: "state" }).then(applyWinState);
  await Promise.all([refreshAccount(), loadSidebar()]);
  Tabs.load();
  window.addEventListener("hashchange", route);
  route();
  setTimeout(prefetch, 600);
  call("pendingLink").then(openLink).catch(() => {});
})();
