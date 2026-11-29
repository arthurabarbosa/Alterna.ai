"use strict";
/* Player: a página do YouTube (logada) em modo cinema.
   "Voltar" transforma o vídeo numa aba e ele retoma de onde parou; "Fechar vídeo" descarta. */
const P = {
  wv: null, ready: false, loaded: null, previous: null, id: null, list: null, plItems: null, info: null, related: [],
  playing: false, last: 0, opened: 0, endedAt: 0, idleT: null, peekT: null, seq: 0, resume: new Map(),
};

function ensureWebview() {
  if (P.wv) return P.wv;
  const wv = document.createElement("webview");
  wv.setAttribute("partition", INFO.partition);
  wv.setAttribute("preload", INFO.playerPreload);
  wv.setAttribute("useragent", INFO.ua);
  wv.setAttribute("allowpopups", "");
  $("#pStage").innerHTML = '<div class="p-loading"><span class="spin"></span></div>';
  $("#pStage").prepend(wv);
  wv.addEventListener("ipc-message", onGuest);
  wv.addEventListener("did-start-loading", () => ($(".p-loading").style.opacity = 1));
  wv.addEventListener("did-stop-loading", () => ($(".p-loading").style.opacity = 0));
  wv.addEventListener("dom-ready", () => { P.ready = true; });
  wv.addEventListener("enter-html-full-screen", () => $("#player").classList.add("html-fs"));
  wv.addEventListener("leave-html-full-screen", () => $("#player").classList.remove("html-fs"));
  P.wv = wv;
  return wv;
}
function destroyWebview() {
  P.wv?.remove();
  P.wv = null; P.ready = false; P.loaded = null;
}
function urlVideo() {
  try { return new URL(P.wv.getURL()).searchParams.get("v"); } catch { return null; }
}
const guestCmd = (cmd, arg) => { if (P.wv && P.ready) try { P.wv.send("cmd", cmd, arg); } catch {} };

/** guarda o minuto exato do vídeo carregado, para retomar depois */
async function snapshot() {
  const id = P.loaded;
  if (!P.wv || !P.ready || !id) return;
  try {
    const r = await P.wv.executeJavaScript(`(() => { const v = document.querySelector("video");
      return v ? { t: v.currentTime, d: v.duration, id: new URL(location.href).searchParams.get("v"), ad: !!document.querySelector(".ad-showing") } : null; })()`);
    if (!r || r.id !== id || r.ad || !r.d) return;
    P.resume.set(id, { t: r.t, d: r.d });
    const v = ITEMS.get(id);
    if (v) { v.pos = r.t; v.dur = r.d; }
    if (r.t > 3) await call("progress", { id, pos: r.t, dur: r.d });
  } catch {}
}

function onGuest(e) {
  const a = e.args[0];
  switch (e.channel) {
    case "video": {
      if (/\/shorts\//.test(a.url)) { P.wv.goBack(); toast(tr("Shorts bloqueados")); return; }
      if (!P.id) return;
      if (!a.id) { if (P.wv.canGoBack()) P.wv.goBack(); return; }
      if (a.id === P.id || (a.id === P.previous && Date.now() - P.opened < 4000)) return;
      const list = new URL(a.url).searchParams.get("list") || "";   // o YouTube trocou de vídeo (link, autoplay ou playlist)
      if (!list && !SETTINGS.autoplayNext && Date.now() - P.opened > 4000 && P.endedAt && Date.now() - P.endedAt < 5000) { P.wv.goBack(); return; }
      location.replace(`#/watch?v=${a.id}${list ? `&list=${list}` : ""}`);
      break;
    }
    case "progress": {
      if (a.id !== P.id) { if (!P.id && !a.paused) guestCmd("pause"); return; }
      P.playing = !a.paused;
      const v = ITEMS.get(a.id);
      if (v) { v.pos = a.pos; v.dur = a.dur; }
      if (a.pos > 3) P.resume.set(a.id, { t: a.pos, d: a.dur });
      if (Date.now() - P.last > 5000) { P.last = Date.now(); call("progress", { id: a.id, pos: a.pos, dur: a.dur }).catch(() => {}); }
      break;
    }
    case "ended":
      P.endedAt = Date.now();
      P.resume.delete(a.id);
      call("progress", { id: a.id, pos: 1, dur: 1, ended: true }).catch(() => {});
      markDoneLocally(a.id);
      if (P.id && !P.list && SETTINGS.autoplayNext && P.related[0]) location.replace(`#/watch?v=${P.related[0].id}`);
      break;
    case "state":
      if (!P.id && a === "play") return guestCmd("pause");   // nada toca com o player fechado
      P.playing = a === "play";
      if (P.playing) Music.pause();
      wake();
      break;
    case "mousemove": wake(); peek(a < 110); break;
    case "key": if (a === "i") togglePanel(); if (a === "n") playNext(); break;
  }
}

function wake() {
  const pl = $("#player");
  pl.classList.remove("idle");
  clearTimeout(P.idleT);
  P.idleT = setTimeout(() => { if (P.playing && !pl.matches(":hover .hud, .hud:hover, .p-tabs:hover")) pl.classList.add("idle"); }, 2600);
}
/** abas no topo do player: aparecem quando o mouse chega perto da borda de cima */
function peek(on) {
  const pl = $("#player");
  clearTimeout(P.peekT);
  if (on) pl.classList.add("peek");
  else P.peekT = setTimeout(() => { if (!$("#pTabs").matches(":hover")) pl.classList.remove("peek"); }, 700);
}

function nextId() {
  if (P.list && P.plItems?.length) {
    const i = P.plItems.findIndex((v) => v.id === P.id);
    return P.plItems.slice(i + 1).find((v) => !v.done)?.id || P.plItems[i + 1]?.id || null;
  }
  return P.related[0]?.id || null;
}
function playNext() {
  const n = nextId();
  if (n) location.replace(`#/watch?v=${n}${P.list ? `&list=${P.list}` : ""}`);
}
function markDoneLocally(id) {
  const v = ITEMS.get(id); if (v) v.done = true;
  const it = P.plItems?.find((x) => x.id === id); if (it) { it.done = true; renderPlaylistPanel(); }
  invalidate("playlist"); invalidate("playlists");
}
function renderPlaylistPanel() {
  if (!P.list || !P.plItems) return;
  const done = P.plItems.filter((v) => v.done).length;
  const cur = P.plItems.findIndex((v) => v.id === P.id);
  $("#pModeTag").textContent = `· ${cur + 1}/${P.plItems.length} · ${tr("{n} vistos", { n: done })}`;
  $("#pRelated").innerHTML = P.plItems.map((v) => card(v, { noHide: true, list: P.list })).join("");
  $(`#pRelated .card[data-id="${P.id}"]`)?.classList.add("current");
}

async function openPlayer(id, start, list) {
  const box = $("#player");
  box.hidden = false;
  if (localStorage.getItem("panel") === "1") box.classList.add("panel-open");
  const v = ITEMS.get(id) || { id, title: "", channel: "" };
  setPlayerMeta(v);
  wake();
  Music.pause();
  if (P.id === id) { if (start != null) guestCmd("seek", start); return; }

  const seq = ++P.seq;
  const fromGuest = P.ready && P.loaded !== id && urlVideo() === id;   // o próprio YouTube já navegou
  if ((list || null) !== P.list) { P.list = list || null; P.plItems = null; }
  P.previous = P.loaded;
  P.id = id; P.related = []; P.info = null; P.opened = Date.now(); P.endedAt = 0; P.playing = false;
  $("#pDone").classList.toggle("on", !!v.done);
  $("#pInfo").innerHTML = ""; $("#pRelated").innerHTML = '<span class="spin"></span>';
  call("watch", { id, title: v.title, channel: v.channel, channelId: v.channelId, length: v.length, seconds: v.seconds, mode: MODE }).catch(() => {});
  invalidate("history"); invalidate("discover");
  loadDetails(id);
  if (fromGuest) { P.loaded = id; return; }

  if (P.loaded && P.loaded !== id) await snapshot();
  if (seq !== P.seq) return;
  if (P.loaded === id && P.ready && urlVideo() === id) {   // ainda carregado: só continua
    if (start != null) guestCmd("seek", start);
    guestCmd("play");
    return;
  }
  let t = start;
  if (t == null) {
    const r = P.resume.get(id);
    t = r && (!r.d || r.t < r.d - 20) ? r.t : await call("position", { id }).catch(() => 0);
  }
  if (seq !== P.seq) return;
  const url = `https://www.youtube.com/watch?v=${id}${P.list ? `&list=${P.list}` : ""}${t > 1 ? `&t=${Math.floor(t)}s` : ""}`;
  const wv = ensureWebview();
  P.loaded = id;
  if (P.ready) wv.loadURL(url).catch(() => {}); else wv.setAttribute("src", url);
}

/** esconde o player (o vídeo fica pausado, pronto para voltar) */
function closePlayer() {
  snapshot();
  guestCmd("pause");
  P.id = null; P.seq++; P.playing = false;
  const box = $("#player");
  box.hidden = true;
  box.classList.remove("idle", "peek", "html-fs");
  document.title = "Alterna.ai";
  invalidate("feed"); invalidate("history");
}

function setPlayerMeta(v) {
  $("#pTitle").textContent = v.title || "";
  $("#pChannel").textContent = v.channel || "";
  document.title = v.title ? `${v.title} — Alterna.ai` : "Alterna.ai";
  if (v.title) Tabs.setTitle(v.title);
  $("#pLater").classList.toggle("on", !!v.later);
}

async function loadDetails(id) {
  try {
    const d = await call("video", { id, mode: MODE });
    if (P.id !== id) return;
    const i = d.info; P.info = i; P.related = d.related;
    const prev = ITEMS.get(id) || {};
    const v = { ...prev, id, title: prev.title || i.title, channel: i.channel || prev.channel, channelId: i.channelId || prev.channelId };
    ITEMS.set(id, v); setPlayerMeta(v);
    if (!prev.title) call("watch", { id, title: v.title, channel: v.channel, channelId: v.channelId, mode: MODE }).catch(() => {});
    $("#pInfo").innerHTML = `<h2>${esc(v.title)}</h2><div class="stats">${esc(i.views)} · ${esc(i.date)}</div>
      <div class="p-owner">${i.avatar ? `<img src="${esc(i.avatar)}" alt="">` : ""}<div class="n"><a href="#/channel?id=${i.channelId}"><b>${esc(i.channel)}</b></a><small>${esc(i.subs)}</small></div>
      <button class="btn ${i.subscribed ? "" : "primary"}" data-act="${i.subscribed ? "unsub" : "sub"}" data-cid="${i.channelId}">${i.subscribed ? tr("Inscrito") : tr("Inscrever-se")}</button></div>
      ${i.description ? `<div class="desc" id="pDesc">${linkify(i.description)}</div><button class="desc-more" data-act="desc">${tr("Mostrar mais")}</button>` : ""}`;
    $("#pNextTitle").textContent = P.list ? tr("Nesta playlist") : tr("A seguir");
    if (P.list) {
      if (!P.plItems) { const pl = await call("playlist", { id: P.list }).catch(() => null); if (pl && P.id === id) P.plItems = pl.items; }
      renderPlaylistPanel();
      return;
    }
    $("#pModeTag").textContent = `· ${MODE_NAME[MODE]}`;
    $("#pRelated").innerHTML = d.related.length ? d.related.map((r) => card(r, { noHide: true })).join("") : `<p style="color:var(--label2)">${tr("Nada relacionado neste modo.")}</p>`;
  } catch (e) {
    if (P.id === id) $("#pRelated").innerHTML = `<p style="color:var(--label2)">${esc(tr(e.message))}</p>`;
  }
}

function linkify(t) {
  return esc(t || "").replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" data-ext="1">$1</a>')
    .replace(/(^|\s)((\d{1,2}:)?\d{1,2}:\d{2})(?=\s|$)/g, (m, sp, ts) => `${sp}<a href="#" data-seek="${ts}">${ts}</a>`);
}

function togglePanel() {
  const on = $("#player").classList.toggle("panel-open");
  localStorage.setItem("panel", on ? "1" : "0");
}

// ------------------------------------------------------------------ barra do player
document.getElementById("pBack").onclick = () => Tabs.minimizeVideo();
document.getElementById("pClose").onclick = () => Tabs.closeVideo();
document.getElementById("pPanel").onclick = togglePanel;
document.getElementById("pExternal").onclick = () => { guestCmd("pause"); call("open", { url: `https://www.youtube.com/watch?v=${P.id}` }); };
document.getElementById("pDone").onclick = async () => {
  const v = ITEMS.get(P.id) || { id: P.id, ...(P.info || {}) };
  const r = await call("setWatched", { id: P.id, done: !v.done, item: v, mode: MODE });
  v.done = r.done; $("#pDone").classList.toggle("on", r.done);
  if (r.done) markDoneLocally(P.id); else { const it = P.plItems?.find((x) => x.id === P.id); if (it) { it.done = false; renderPlaylistPanel(); } }
  invalidate("feed"); toast(r.done ? tr("Marcado como assistido") : tr("Desmarcado"));
};
document.getElementById("pLater").onclick = async () => {
  const v = ITEMS.get(P.id) || { id: P.id, ...(P.info || {}) };
  const r = await call("laterToggle", v); v.later = r.later; setPlayerMeta(v); invalidate("later");
  toast(r.later ? tr("Guardado em Ver depois") : tr("Removido de Ver depois"));
};
document.getElementById("hud").addEventListener("mousemove", wake);
document.getElementById("pPanelBox").addEventListener("mousemove", wake);
document.getElementById("player").addEventListener("mousemove", (e) => { if (!e.target.closest("#pPanelBox")) peek(e.clientY < 110); });
