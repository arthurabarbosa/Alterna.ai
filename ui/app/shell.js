"use strict";
/* Barra lateral, rotas (#/...) e conta do YouTube. */

// ------------------------------------------------------------------ barra lateral
async function loadSidebar() {
  try {
    const d = await call("channels");
    memo.set("channels", { data: d, t: Date.now() });
    CHANNELS = d.channels;
  } catch {}
  renderSidebar();
}
function renderSidebar() {
  const r = parse();
  const list = CHANNELS.filter((c) => c.resolved.includes(MODE));
  $("#sideChannels").innerHTML = list.length ? list.map((c) => `<a class="side-ch ${r.name === "channel" && r.params.get("id") === c.id ? "on" : ""}" href="#/channel?id=${c.id}" title="${esc(c.name)}">
      ${c.avatar ? `<img loading="lazy" src="${esc(c.avatar)}" alt="">` : '<span class="av"></span>'}<span>${esc(c.name || "…")}</span></a>`).join("")
    : `<div class="side-empty">${CHANNELS.length ? tr("Nenhum canal neste modo") : tr("Nenhum canal ainda")}</div>`;
  const a = $("#accountBtn");
  a.dataset.act = ACCOUNT ? "account-menu" : "login";
  a.innerHTML = ACCOUNT
    ? `${ACCOUNT.avatar ? `<img src="${esc(ACCOUNT.avatar)}" alt="">` : `<span class="av">${IC.user}</span>`}<div><b>${esc(ACCOUNT.name)}</b><small>${tr("Conta do YouTube")}</small></div>`
    : `<span class="av">${IC.user}</span><div><b>${tr("Entrar")}</b><small>${tr("no YouTube")}</small></div>`;
}

// ------------------------------------------------------------------ rotas
function parse() {
  const h = location.hash.slice(2) || "feed";
  const [name, qs] = h.split("?");
  return { name, params: new URLSearchParams(qs || ""), key: h };
}
function route() {
  Tabs.onHashChange();
  const r = parse();
  if (r.name === "watch") {
    if (!baseRoute) renderBase({ name: "feed", params: new URLSearchParams(), key: "feed" });
    const t = r.params.get("t");
    openPlayer(r.params.get("v"), t ? +t : undefined, r.params.get("list"));
    if (t) { r.params.delete("t"); history.replaceState(null, "", `#/watch?${r.params}`); }   // o "t" vale só na primeira abertura
    return;
  }
  if (!$("#player").hidden) closePlayer();
  if (baseRoute === r.key && view.childElementCount && !["later", "history", "channels", "settings"].includes(r.name)) {
    Music.show(r.name === "music");
    navToken++; const y = view.scrollTop; (views[r.name] || views.feed)(r.params); view.scrollTop = y; return;
  }
  renderBase(r);
  view._stopSmooth?.(); view.scrollTop = 0; content.classList.remove("scrolled");
  const keep = Tabs.takeScroll();   // voltou para uma aba: restaura onde ela estava
  if (keep) requestAnimationFrame(() => { view.scrollTop = keep; content.classList.toggle("scrolled", keep > 30); });
}
function renderBase(r) {
  navToken++;
  baseRoute = r.key;
  document.querySelectorAll("[data-route]").forEach((a) => a.classList.toggle("on", a.dataset.route === r.name));
  renderSidebar();
  Music.show(r.name === "music");
  (views[r.name] || views.feed)(r.params);
}

function setMode(m) {
  if (m === MODE) return;
  MODE = m;
  localStorage.setItem("mode", m);
  document.body.dataset.mode = m;
  const r = parse();
  if (r.name !== "watch") renderBase(r);
  prefetch();
}
function prefetch() {   // deixa o outro modo pronto, para alternar na hora
  const other = MODE === "study" ? "daily" : "study";
  for (const [k, n, a] of [[`feed:${other}`, "feed", { mode: other }], [`discover:${MODE}`, "discover", { mode: MODE }], [`discover:${other}`, "discover", { mode: other }]]) {
    if (!memo.has(k)) call(n, a).then((d) => memo.set(k, { data: d, t: Date.now() })).catch(() => {});
  }
}

// ------------------------------------------------------------------ conta
async function refreshAccount() {
  const r = await call("account").catch(() => ({}));
  ACCOUNT = r.account || null;
  renderSidebar();
}
async function doLogin() {
  toast(tr("Entre na sua conta Google na janela que abriu"));
  const r = await call("login").catch((e) => ({ ok: false, error: e.message }));
  if (!r.ok) {
    toast(r.error ? tr(r.error) : tr("Login não concluído. Se o Google bloqueou, use “Importar arquivo” em Ajustes → Conta."));
    if (!location.hash.startsWith("#/settings")) location.hash = "#/settings";
    return;
  }
  ACCOUNT = r.account;
  memo.clear();
  toast(tr("Conectado: {c} canais e {h} vídeos do histórico", { c: r.channels, h: r.history }));
  Music.reset();
  await loadSidebar(); route();
}
