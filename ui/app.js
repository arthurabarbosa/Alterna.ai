"use strict";
/* Alterna.ai — interface. Sem framework: render em strings + delegação de eventos. */

const $ = (s, el = document) => el.querySelector(s);
const view = $("#view");
const content = $(".content");
const ITEMS = new Map();
const memo = new Map();
let MODE = localStorage.getItem("mode") || "study";
let SETTINGS = {};
let ACCOUNT = null;
let INFO = {};
let CHANNELS = [];
let navToken = 0;
let baseRoute = null;

const MODE_NAME = { study: "Estudo", daily: "Standard" };
const IC = {
  clock: '<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="7"/><path d="M10 6v4l2.6 1.6"/></svg>',
  check: '<svg viewBox="0 0 20 20"><path d="m5 10.5 3.2 3.2L15 7"/></svg>',
  x: '<svg viewBox="0 0 20 20"><path d="M14 6 6 14M6 6l8 8"/></svg>',
  refresh: '<svg viewBox="0 0 20 20"><path d="M16.5 10a6.5 6.5 0 1 1-2-4.7l2 1.9M16.5 3.5v3.7h-3.7"/></svg>',
  user: '<svg viewBox="0 0 20 20"><circle cx="10" cy="7" r="3.2"/><path d="M3.8 16.5a6.4 6.4 0 0 1 12.4 0"/></svg>',
  play: '<svg viewBox="0 0 20 20"><rect x="2.5" y="4" width="15" height="12" rx="3"/><path d="m8.5 7.5 4 2.5-4 2.5z" class="fill"/></svg>',
  spark: '<svg viewBox="0 0 20 20"><path d="M10 2.8 11.7 8.3l5.5 1.7-5.5 1.7L10 17.2l-1.7-5.5L2.8 10l5.5-1.7z"/></svg>',
  search: '<svg viewBox="0 0 20 20"><circle cx="8.8" cy="8.8" r="5.3"/><path d="m16 16-3.4-3.4"/></svg>',
  tray: '<svg viewBox="0 0 20 20"><path d="M3 11.5 5 4.5h10l2 7v4H3z"/><path d="M3 11.5h4l1 2h4l1-2h4"/></svg>',
  done: '<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="7.2"/><path d="m6.9 10.2 2.2 2.2 4.1-4.4"/></svg>',
  list: '<svg viewBox="0 0 20 20"><path d="M3.5 5.5h9M3.5 10h9M3.5 14.5h5.5"/><path d="m13.5 12.5 3.5 2-3.5 2z" class="fill"/></svg>',
  plus: '<svg viewBox="0 0 20 20"><path d="M10 4.5v11M4.5 10h11"/></svg>',
  sun: '<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="3.4"/><path d="M10 2.5v1.6M10 15.9v1.6M4.7 4.7l1.1 1.1M14.2 14.2l1.1 1.1M2.5 10h1.6M15.9 10h1.6M4.7 15.3l1.1-1.1M14.2 5.8l1.1-1.1"/></svg>',
  moon: '<svg viewBox="0 0 20 20"><path d="M16.3 12.4A6.8 6.8 0 0 1 7.6 3.7a6.8 6.8 0 1 0 8.7 8.7Z"/></svg>',
  auto: '<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="6.8"/><path d="M10 3.2a6.8 6.8 0 0 1 0 13.6z" class="fill"/></svg>',
  yt: '<svg viewBox="0 0 20 20"><rect x="2" y="4.5" width="16" height="11" rx="3.2"/><path d="m8.4 7.6 4.1 2.4-4.1 2.4z" class="fill"/></svg>',
};

// ------------------------------------------------------------------ util
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function ago(v) {
  if (!v.ts) return v.ago || "";
  const s = Date.now() / 1000 - v.ts;
  if (s < 0) return "agendado";
  if (s < 3600) return `há ${Math.max(1, Math.round(s / 60))} min`;
  if (s < 86400) return `há ${Math.round(s / 3600)} h`;
  const d = Math.floor(s / 86400);
  if (d === 1) return "ontem";
  if (d < 7) return `há ${d} dias`;
  if (d < 30) return `há ${Math.floor(d / 7)} sem.`;
  if (d < 365) { const m = Math.floor(d / 30); return `há ${m} ${m > 1 ? "meses" : "mês"}`; }
  const y = Math.floor(d / 365); return `há ${y} ano${y > 1 ? "s" : ""}`;
}
const relTime = (ms) => ago({ ts: ms / 1000 });
const shortViews = (t) => (t || "").replace(/ de visualizações| visualizações| views/i, "");
function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove("show"), 2400);
}
function ask(title, text, ok = "OK", danger = false) {
  return new Promise((res) => {
    const s = $("#sheet");
    s.innerHTML = `<div class="alert" role="alertdialog"><h3>${esc(title)}</h3><p>${esc(text)}</p>
      <div class="row"><button class="btn" data-a="0">Cancelar</button><button class="btn primary ${danger ? "danger-bg" : ""}" data-a="1">${esc(ok)}</button></div></div>`;
    s.hidden = false;
    const done = (v) => { s.hidden = true; s.onclick = null; document.removeEventListener("keydown", key, true); res(v); };
    const key = (e) => { if (e.key === "Escape") { e.stopPropagation(); done(false); } if (e.key === "Enter") { e.stopPropagation(); done(true); } };
    document.addEventListener("keydown", key, true);
    s.onclick = (e) => { const b = e.target.closest("[data-a]"); if (b) done(b.dataset.a === "1"); else if (e.target === s) done(false); };
    s.querySelector('[data-a="1"]').focus();
  });
}

const call = (name, arg) => window.foco.call(name, arg).catch((e) => { throw new Error(String(e.message || e).replace(/^Error invoking remote method 'api': (Error: )?/, "")); });

/** Mostra do cache na hora e revalida em segundo plano. */
function swr(key, name, arg, render, maxAge = 60000) {
  const tok = navToken;
  const m = memo.get(key);
  if (m) render(m.data, true);
  if (m && Date.now() - m.t < maxAge) return;
  call(name, arg).then((d) => {
    memo.set(key, { data: d, t: Date.now() });
    if (tok === navToken) render(d, false);
  }).catch((e) => { if (tok === navToken && !m) view.innerHTML = errorBox(e); });
}
const errorBox = (e) => `<div class="empty"><div class="ic">${IC.x}</div><h2>Não deu para carregar</h2><p>${esc(e.message)}</p><div class="row"><button class="btn" data-act="reload">Tentar de novo</button></div></div>`;
const invalidate = (prefix) => { for (const [k, m] of memo) if (k.startsWith(prefix)) m.t = 0; };

// ------------------------------------------------------------------ cards
function card(v, opts = {}) {
  ITEMS.set(v.id, v);
  const pct = v.dur ? Math.min(100, (v.pos / v.dur) * 100) : 0;
  const badge = v.live ? '<span class="badge live">AO VIVO</span>' : v.upcoming ? '<span class="badge">EM BREVE</span>' : v.length ? `<span class="badge">${esc(v.length)}</span>` : "";
  const sub = [opts.noChannel ? "" : `<span class="ch" data-ch="${esc(v.channelId)}">${esc(v.channel)}</span>`, esc(shortViews(v.views)), esc(ago(v))].filter(Boolean).join(" · ");
  const href = `#/watch?v=${v.id}${opts.list ? `&list=${opts.list}` : ""}`;
  return `<a class="card${v.done ? " done" : ""}" href="${href}" data-id="${v.id}" draggable="false">
    <div class="thumb"><img loading="lazy" decoding="async" alt="" draggable="false" src="https://i.ytimg.com/vi/${v.id}/mqdefault.jpg"
      srcset="https://i.ytimg.com/vi/${v.id}/mqdefault.jpg 320w, https://i.ytimg.com/vi/${v.id}/hqdefault.jpg 480w" sizes="300px">
      ${badge}${pct > 1 ? `<div class="prog"><i style="width:${pct}%"></i></div>` : ""}
      <div class="acts">
        <button data-act="watched" class="${v.done ? "on" : ""}" title="${v.done ? "Desmarcar assistido" : "Marcar como assistido"}" aria-label="Assistido">${IC.done}</button>
        <button data-act="later" class="${v.later ? "on" : ""}" title="Ver depois" aria-label="Ver depois">${v.later ? IC.check : IC.clock}</button>
        ${opts.noHide ? "" : `<button data-act="hide" title="Não tenho interesse" aria-label="Não tenho interesse">${IC.x}</button>`}
      </div></div>
    <div class="meta"><div class="title" title="${esc(v.title)}">${esc(v.title)}</div><div class="sub">${sub}</div>
    ${v.why ? `<div class="why">${esc(v.why)}</div>` : ""}${opts.extra ? opts.extra(v) : ""}</div></a>`;
}
const skeleton = (n = 12) => `<div class="grid">${Array.from({ length: n }, () => '<div class="card skel"><div class="thumb"></div><div class="line"></div><div class="line" style="width:55%"></div></div>').join("")}</div>`;
document.addEventListener("load", (e) => { if (e.target.tagName === "IMG") e.target.classList.add("ok"); }, true);
document.addEventListener("error", (e) => { if (e.target.tagName === "IMG") e.target.classList.add("ok"); }, true);

function fmtDur(sec) {
  sec = Math.round(sec || 0);
  const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60);
  if (h) return m ? `${h} h ${m} min` : `${h} h`;
  return `${Math.max(m, sec ? 1 : 0)} min`;
}
function plCard(p) {
  const thumb = p.thumb || (p.firstVideo ? `https://i.ytimg.com/vi/${p.firstVideo}/mqdefault.jpg` : "");
  const pct = p.total ? Math.min(100, (p.watched / p.total) * 100) : 0;
  const sub = [esc(p.channel), p.total ? `${fmtDur(p.watched)} de ${fmtDur(p.total)}` : ""].filter(Boolean).join(" · ");
  return `<a class="card pl-card" href="#/playlist?id=${p.id}" data-pl="${p.id}" draggable="false">
    <div class="thumb">${thumb ? `<img loading="lazy" decoding="async" alt="" draggable="false" src="${esc(thumb)}">` : ""}
      <span class="badge">${IC.list}${p.count || p.countText || ""}</span>${pct > 0.5 ? `<div class="prog"><i style="width:${pct}%"></i></div>` : ""}</div>
    <div class="meta"><div class="title" title="${esc(p.title)}">${esc(p.title)}</div><div class="sub">${sub || "Playlist"}</div></div></a>`;
}

function grouped(items) {
  const now = Date.now() / 1000, day = new Date(); day.setHours(0, 0, 0, 0);
  const t0 = day / 1000;
  const label = (v) => !v.ts ? "Mais antigos" : v.ts >= t0 ? "Hoje" : v.ts >= t0 - 86400 ? "Ontem" : now - v.ts < 7 * 86400 ? "Esta semana" : now - v.ts < 31 * 86400 ? "Este mês" : "Mais antigos";
  let last = "", out = "";
  for (const v of items) { const l = label(v); if (l !== last) { out += `<div class="sec">${l}</div>`; last = l; } out += card(v); }
  return out;
}

function page(title, subtitle, actions = "", body = "", narrow = false) {
  $("#tbTitle").textContent = title.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, '"');
  Tabs.setTitle($("#tbTitle").textContent);
  $("#tbActions").innerHTML = actions;
  return `<div class="${narrow ? "form" : ""}"><div class="large-title"><div><h1>${title}</h1>${subtitle ? `<p>${subtitle}</p>` : ""}</div></div>${body}</div>`;
}
const emptyState = (icon, title, text, buttons = "") => `<div class="empty"><div class="ic">${icon}</div><h2>${title}</h2><p>${text}</p>${buttons ? `<div class="row">${buttons}</div>` : ""}</div>`;

// ------------------------------------------------------------------ telas
const views = {};

views.feed = () => {
  const key = `feed:${MODE}`;
  if (!memo.has(key)) view.innerHTML = page("Inscrições", "", "", skeleton());
  swr(key, "feed", { mode: MODE }, (d) => {
    if (!d.channels) return (view.innerHTML = page("Bem-vindo ao Alterna.ai", "", "", onboarding()));
    const busy = d.refreshing ? `<span class="status"><span class="spin"></span>Atualizando ${d.refreshing} canais</span>` : "";
    view.innerHTML = page("Inscrições", `Modo ${MODE_NAME[MODE].toLowerCase()} · ${d.items.length} vídeos`,
      `${busy}<button class="icon-btn" data-act="refresh-feed" title="Atualizar">${IC.refresh}</button>`,
      d.items.length ? `<div class="grid">${grouped(d.items)}</div>` :
        emptyState(IC.tray, d.refreshing ? "Carregando seus canais…" : "Tudo em dia", d.refreshing ? "Só um instante." :
          `Nenhum vídeo novo nos canais de <b>${MODE_NAME[MODE]}</b>. Ajuste quais canais aparecem aqui em Canais.`, d.refreshing ? "" : '<a class="btn" href="#/channels">Gerenciar canais</a>'));
    if (d.refreshing) pollFeed(key);
  }, 20000);
};
function pollFeed(key) {
  const tok = navToken;
  clearTimeout(pollFeed.h);
  pollFeed.h = setTimeout(async () => {
    if (tok !== navToken) return;
    const d = await call("feed", { mode: MODE }).catch(() => null);
    if (!d || tok !== navToken) return;
    memo.set(key, { data: d, t: Date.now() });
    const y = view.scrollTop; views.feed(); view.scrollTop = y;
    loadSidebar();
  }, 1500);
}

views.discover = () => {
  const key = `discover:${MODE}`;
  const sub = MODE === "study" ? "Programação, a partir do que você estuda" : "Todo o resto, a partir do que você assiste";
  if (!memo.has(key)) view.innerHTML = page("Para você", sub, '<span class="status"><span class="spin"></span>Montando sugestões</span>', skeleton());
  swr(key, "discover", { mode: MODE }, (d) => {
    view.innerHTML = page("Para você", sub + (d.account ? " e da sua conta" : ""), `<button class="btn" data-act="refresh-discover">${IC.refresh}Outras sugestões</button>`,
      d.items.length ? `<div class="grid">${d.items.map((v) => card(v)).join("")}</div>` :
        emptyState(IC.spark, "Ainda sem base para sugerir", `Entre com sua conta do YouTube, assista alguns vídeos no modo <b>${MODE_NAME[MODE]}</b> ou adicione tópicos em Ajustes.`,
          `${ACCOUNT ? "" : '<button class="btn primary" data-act="login">Entrar com YouTube</button>'}<a class="btn" href="#/settings">Tópicos</a>`));
  }, 5 * 60000);
};

views.search = (p) => {
  const q = p.get("q") || "";
  $("#q").value = q;
  if (localStorage.getItem("searchType") === "playlists") {
    const kind = `<div class="seg"><button data-act="search-type" data-v="videos">Vídeos</button><button class="on">Playlists</button></div>`;
    const key = `searchpl:${q}`;
    if (!memo.has(key)) view.innerHTML = page(`“${esc(q)}”`, "Playlists", kind, skeleton(8));
    return swr(key, "searchPlaylists", { q }, (d) => {
      view.innerHTML = page(`“${esc(q)}”`, `${d.items.length} playlists`, kind,
        d.items.length ? `<div class="grid">${d.items.map(plCard).join("")}</div>` : emptyState(IC.search, "Nenhuma playlist", "Tente outras palavras."));
    }, 10 * 60000);
  }
  const filt = localStorage.getItem("searchFilter") === "1";
  const key = `search:${q}:${MODE}:${filt}`;
  const actions = `<button class="btn ${filt ? "on" : ""}" data-act="search-filter">${filt ? IC.check : ""}Só ${MODE_NAME[MODE].toLowerCase()}</button>
    <div class="seg"><button class="on">Vídeos</button><button data-act="search-type" data-v="playlists">Playlists</button></div>`;
  if (!memo.has(key)) view.innerHTML = page(`“${esc(q)}”`, "Resultados da busca", actions, skeleton(8));
  swr(key, "search", { q, mode: MODE, filter: filt }, (d) => {
    view.innerHTML = page(`“${esc(q)}”`, `${d.items.length} vídeos`, actions,
      d.items.length ? `<div class="grid">${d.items.map((v) => card(v)).join("")}</div>` : emptyState(IC.search, "Nada encontrado", "Tente outras palavras."));
  }, 10 * 60000);
};

views.later = () => {
  swr("later", "later", {}, (d) => {
    view.innerHTML = page("Ver depois", d.items.length ? `${d.items.length} vídeos guardados` : "", "",
      d.items.length ? `<div class="grid">${d.items.map((v) => card(v, { noHide: true })).join("")}</div>` :
        emptyState(IC.clock, "Nada guardado", "Passe o mouse num vídeo e clique no relógio para guardar aqui."));
  }, 0);
};

views.history = () => {
  const all = localStorage.getItem("histAll") === "1";
  swr(`history:${MODE}:${all}`, "history", { mode: MODE, all }, (d) => {
    const extra = (v) => `<div class="why"><span class="pill ${v.mode}" data-act="flip-mode" title="Mover para o outro modo (muda as sugestões)">${MODE_NAME[v.mode] || "?"} ⇄</span> &nbsp;<span data-act="forget" title="Remover do histórico">Remover</span></div>`;
    view.innerHTML = page("Histórico", `${d.total} vídeos. É daqui que saem as sugestões de cada modo.`,
      `<div class="seg"><button data-act="hist-mode" class="${all ? "" : "on"}">${MODE_NAME[MODE]}</button><button data-act="hist-mode" class="${all ? "on" : ""}">Todos</button></div>
       <button class="icon-btn" data-act="clear-history" title="Limpar histórico">${IC.x}</button>`,
      d.items.length ? `<div class="grid">${d.items.map((v) => card(v, { noHide: true, extra })).join("")}</div>` :
        emptyState(IC.clock, "Nada por aqui", "Os vídeos que você assistir aparecem aqui."));
  }, 0);
};

views.channel = (p) => {
  const id = p.get("id");
  const key = `channel:${id}`;
  if (!memo.has(key)) view.innerHTML = page("", "", "", skeleton());
  swr(key, "channel", { id }, (d) => {
    const i = d.info || {};
    $("#tbTitle").textContent = i.name || "Canal"; Tabs.setTitle(i.name || "Canal");
    $("#tbActions").innerHTML = `${d.subscribed ? modeSeg(id, d.mode) : ""}
      <button class="btn ${d.subscribed ? "" : "primary"}" data-act="${d.subscribed ? "unsub" : "sub"}" data-cid="${id}">${d.subscribed ? "Inscrito" : "Inscrever-se"}</button>
      <button class="icon-btn" data-act="block" data-cid="${id}" data-name="${esc(i.name)}" title="Bloquear canal">${IC.x}</button>`;
    const tab = p.get("tab") === "playlists" ? "playlists" : "videos";
    const tabs = `<div class="seg ch-tabs"><a class="${tab === "videos" ? "on" : ""}" href="#/channel?id=${id}">Vídeos</a><a class="${tab === "playlists" ? "on" : ""}" href="#/channel?id=${id}&tab=playlists">Playlists</a></div>`;
    view.innerHTML = `<div><div class="chhead">${i.avatar ? `<img src="${esc(i.avatar)}" alt="">` : ""}<div><h1>${esc(i.name || "Canal")}</h1><p>${esc(i.handle || "")}</p></div><span class="flex"></span>${tabs}</div>
      <div class="grid" id="chGrid">${tab === "videos" ? d.items.map((v) => card(v, { noChannel: true })).join("") : skeleton(8).replace(/^<div class="grid">|<\/div>$/g, "")}</div></div>`;
    if (tab === "playlists") swr(`chpl:${id}`, "channelPlaylists", { id }, (r) => {
      const g = $("#chGrid"); if (g) g.innerHTML = r.items.length ? r.items.map(plCard).join("") : '<p style="color:var(--label2)">Este canal não tem playlists públicas.</p>';
    }, 30 * 60000);
  }, 5 * 60000);
};

views.playlists = () => {
  swr("playlists", "playlists", {}, (d) => {
    const sec = (title, list, empty) => `<div class="sec">${title}</div>${list.length ? list.map(plCard).join("") : `<p class="sec-empty">${empty}</p>`}`;
    view.innerHTML = page("Playlists", "Cursos e séries com tempo total e quanto você já assistiu", "",
      `<div class="grid">${sec("Salvas no app", d.saved, "Abra uma playlist e clique em “Salvar” para acompanhar o progresso aqui. Dica: cole o link de uma playlist na busca.")}
       ${d.loggedIn ? sec("Da sua conta", d.account, "Nenhuma playlist encontrada na sua conta.") : ""}</div>`);
  }, 60000);
};

views.playlist = (p) => {
  const id = p.get("id");
  const key = `playlist:${id}`;
  if (!memo.has(key)) view.innerHTML = page("Playlist", "", "", skeleton(6));
  swr(key, "playlist", { id }, (d) => {
    const i = d.info;
    const pct = d.total ? Math.min(100, (d.watched / d.total) * 100) : 0;
    const start = d.next || d.items[0]?.id;
    const actions = `${start ? `<a class="btn primary" href="#/watch?v=${start}&list=${id}">${IC.list}${d.doneCount ? "Continuar" : "Assistir"}</a>` : ""}
      <button class="btn" data-act="pl-save" data-pl="${id}">${d.saved ? `${IC.check}Salva` : `${IC.plus}Salvar`}</button>
      <button class="icon-btn" data-act="pl-refresh" data-pl="${id}" title="Atualizar">${IC.refresh}</button>`;
    const rows = d.items.map((v, n) => {
      ITEMS.set(v.id, v);
      const vp = v.done ? 100 : v.dur ? Math.min(100, (v.pos / v.dur) * 100) : 0;
      return `<a class="pl-row${v.done ? " done" : ""}${v.id === d.next ? " next" : ""}" href="#/watch?v=${v.id}&list=${id}" data-id="${v.id}" draggable="false">
        <span class="pl-n">${n + 1}</span>
        <div class="thumb"><img loading="lazy" decoding="async" alt="" src="https://i.ytimg.com/vi/${v.id}/mqdefault.jpg">${v.length ? `<span class="badge">${esc(v.length)}</span>` : ""}${vp > 1 ? `<div class="prog"><i style="width:${vp}%"></i></div>` : ""}</div>
        <div class="meta"><div class="title">${esc(v.title)}</div><div class="sub">${esc(v.channel)}</div></div>
        <button class="pl-check ${v.done ? "on" : ""}" data-act="watched" title="${v.done ? "Desmarcar" : "Marcar como assistido"}">${IC.done}</button></a>`;
    }).join("");
    view.innerHTML = page(esc(i.title), [esc(i.channel), `${d.items.length} vídeos`].filter(Boolean).join(" · "), actions,
      `<div class="pl-stats">
        <div><b>${fmtDur(d.total)}</b><span>tempo total</span></div>
        <div><b>${fmtDur(d.watched)}</b><span>assistido</span></div>
        <div><b>${fmtDur(Math.max(0, d.total - d.watched))}</b><span>falta</span></div>
        <div><b>${d.doneCount}/${d.items.length}</b><span>vídeos vistos</span></div>
        <div class="pl-bar"><i style="width:${pct}%"></i></div><em>${Math.round(pct)}%</em>
      </div>
      <div class="pl-list">${rows}</div>`);
  }, 5 * 60000);
};

const modeSeg = (id, m) => `<div class="seg" data-cid="${id}">${[["auto", "Auto"], ["study", "Estudo"], ["daily", "Standard"], ["both", "Ambos"]].map(([v, l]) => `<button data-act="ch-mode" data-v="${v}" class="${(m || "auto") === v ? "on" : ""}">${l}</button>`).join("")}</div>`;

views.channels = () => {
  swr("channels", "channels", {}, (d) => {
    const rows = d.channels.map((c) => {
      const res = c.resolved.map((m) => `<span class="pill ${m}">${MODE_NAME[m]}</span>`).join(" ");
      const auto = c.mode === "auto" ? (c.loaded ? ` · ${Math.round(c.ratio * 100)}% programação` : " · analisando…") : "";
      return `<div class="frow crow">${c.avatar ? `<img loading="lazy" src="${esc(c.avatar)}" alt="">` : '<div class="av"></div>'}
        <div class="lbl"><a href="#/channel?id=${c.id}"><b>${esc(c.name || c.id)}</b></a><small>${res}${auto}</small></div>
        ${modeSeg(c.id, c.mode)}<button class="x" data-act="unsub" data-cid="${c.id}" title="Remover canal">${IC.x}</button></div>`;
    }).join("");
    const blocked = Object.entries(d.blocked || {});
    view.innerHTML = page("Canais", `${d.channels.length} inscrições`, "", `<div>
      ${accountGroup()}
      <div class="group-h">Adicionar canal</div>
      <div class="group"><form class="frow" id="addCh"><input class="input" name="q" placeholder="@handle, link do canal ou ID"><button class="btn primary">Adicionar</button></form></div>
      <div class="group-h">Seus canais</div>
      <div class="group">${rows || '<div class="frow"><span class="lbl" style="color:var(--label2)">Nenhum canal ainda.</span></div>'}</div>
      <p class="hint"><b>Auto</b> decide pelo conteúdo do canal (programação → Estudo). <b>Ambos</b> aparece nos dois modos.</p>
      <div class="group-h">Importar do Google Takeout</div>
      <div class="group"><div class="frow col"><label class="drop" id="drop"><input type="file" id="file" accept=".zip,.csv,.json,.html" hidden>${IC.tray}<span>Solte aqui o <b>.zip</b> do Takeout, ou clique para escolher</span></label></div></div>
      <p class="hint">Alternativa ao login: em takeout.google.com marque só “YouTube e YouTube Music”, histórico em JSON.</p>
      ${blocked.length ? `<div class="group-h">Bloqueados</div><div class="group">${blocked.map(([id, n]) => `<div class="frow"><span class="lbl">${esc(n || id)}</span><button class="btn" data-act="unblock" data-cid="${id}">Desbloquear</button></div>`).join("")}</div>` : ""}
      </div>`, true);
    if (d.refreshing) setTimeout(() => { if (location.hash.startsWith("#/channels")) { memo.delete("channels"); route(); } }, 2000);
  }, 0);
};

function accountGroup() {
  if (!ACCOUNT) return `<div class="group-h">Conta do YouTube</div><div class="group"><div class="frow">
    <div class="lbl">Entrar com sua conta<small>Traz suas inscrições e seu histórico, as sugestões passam a usar o algoritmo da sua conta, e o que você assistir aqui entra no seu histórico do YouTube.</small></div>
    <button class="btn primary" data-act="login">Entrar</button></div>
    <div class="frow"><div class="lbl">Não conseguiu entrar? Importe o login do seu navegador<small>No Chrome/Edge, com o YouTube aberto e logado, exporte os cookies de youtube.com com a extensão “Get cookies.txt LOCALLY” e escolha o arquivo aqui. Ele fica só neste PC; depois apague o arquivo exportado.</small></div>
    <label class="btn">Importar arquivo<input type="file" id="cookieFile" accept=".txt,.json" hidden></label></div></div>`;
  return `<div class="group-h">Conta do YouTube</div><div class="group"><div class="frow crow">
    ${ACCOUNT.avatar ? `<img src="${esc(ACCOUNT.avatar)}" alt="">` : '<div class="av"></div>'}
    <div class="lbl"><b>${esc(ACCOUNT.name)}</b><small>${esc(ACCOUNT.handle || "")} · sincronizado ${relTime(ACCOUNT.syncedAt)}</small></div>
    <button class="btn" data-act="sync">${IC.refresh}Sincronizar</button><button class="btn" data-act="logout">Sair</button></div></div>`;
}

views.settings = () => {
  swr("settings", "settings", {}, (s) => {
    SETTINGS = s;
    const sw = (k, t, h) => `<label class="frow"><span class="lbl">${t}<small>${h}</small></span><input type="checkbox" class="switch" data-set="${k}" ${s[k] ? "checked" : ""}></label>`;
    const sel = (k, t, h, opts) => `<label class="frow"><span class="lbl">${t}${h ? `<small>${h}</small>` : ""}</span><select data-set="${k}">${opts.map(([v, l]) => `<option value="${v}" ${String(s[k]) === String(v) ? "selected" : ""}>${l}</option>`).join("")}</select></label>`;
    view.innerHTML = page("Ajustes", "", "", `<div>
      ${accountGroup()}
      <div class="group-h">Aparência</div>
      <div class="group">${sel("theme", "Tema", "Também dá para trocar pelo botão ao lado da sua conta.", [["system", "Automático (segue o Windows)"], ["dark", "Escuro"], ["light", "Claro"]])}</div>
      <div class="group-h">Cor de cada modo</div>
      <div class="group">${colorRow("study")}${colorRow("daily")}</div>
      <div class="group-h">Desempenho</div>
      <div class="group">
        ${sw("smoothScroll", "Rolagem suave", "A roda do mouse rola com animação, como no Mac. Touchpads continuam com a rolagem do Windows.")}
        <label class="frow"><span class="lbl">Aceleração de hardware<small id="gpuInfo">Usa a placa de vídeo para desenhar a interface e os vídeos.</small></span>
          <button class="btn" data-act="relaunch" id="gpuRestart" hidden>Reiniciar</button><input type="checkbox" class="switch" data-set="gpu" ${s.gpu !== false ? "checked" : ""}></label>
      </div>
      <div class="group-h">Feed</div>
      <div class="group">
        ${sw("hideWatched", "Esconder vídeos já assistidos", "Saem do feed quando você vê mais de 90%.")}
        ${sw("originalTitles", "Títulos originais", "Evita os títulos traduzidos automaticamente pelo YouTube nas inscrições.")}
        ${sel("minSeconds", "Duração mínima", "Shorts nunca aparecem; isso esconde também vídeos curtos.", [[0, "Sem limite"], [61, "1 min"], [180, "3 min"], [300, "5 min"], [600, "10 min"]])}
      </div>
      <div class="group-h">Player</div>
      <div class="group">${sw("adblock", "Bloquear anúncios", "Remove propagandas antes, durante e depois dos vídeos. Vale para o próximo vídeo que você abrir.")}</div>
      <div class="group-h">Sugestões</div>
      <div class="group">
        ${sw("useAccountHome", "Usar as recomendações da conta", "Com login, pega a página inicial do YouTube, tira os Shorts e separa por modo.")}
        ${sw("studyStrict", "Estudo rígido", "No modo Estudo, só vídeos que parecem de programação.")}
        ${sw("autoplayNext", "Tocar o próximo automaticamente", "Ao terminar, toca o primeiro de “A seguir”, do mesmo modo.")}
        <div class="frow col"><span class="lbl">Tópicos de <b style="color:var(--study)">Estudo</b><small>Um por linha. O Alterna.ai busca esses temas além do seu histórico.</small></span><textarea data-topics="study" rows="4">${esc((s.topics?.study || []).join("\n"))}</textarea></div>
        <div class="frow col"><span class="lbl">Tópicos de <b style="color:var(--daily)">Standard</b></span><textarea data-topics="daily" rows="3">${esc((s.topics?.daily || []).join("\n"))}</textarea></div>
        <div class="frow col"><span class="lbl">Palavras que contam como estudo<small>Temas ou canais que o detector não reconhece.</small></span><textarea data-terms rows="2">${esc((s.studyTerms || []).join("\n"))}</textarea></div>
      </div>
      <div class="group-h">Dados</div>
      <div class="group"><div class="frow"><span class="lbl">Seus dados ficam só neste PC<small>%APPDATA%\\Foco</small></span><button class="btn" data-act="export">Exportar backup</button><button class="btn danger" data-act="clear-history">Limpar histórico</button></div></div>
      <div class="group-h">Atalhos</div>
      <div class="group"><div class="kbd-list">
        <kbd>M</kbd><span>Alternar Estudo / Standard</span><kbd>/</kbd><span>Buscar</span><kbd>Esc</kbd><span>Sair do player</span>
        <kbd>I</kbd><span>Informações e “A seguir” no player</span><kbd>N</kbd><span>Próximo vídeo</span><kbd>F</kbd><span>Tela cheia</span>
        <kbd>K · J · L</kbd><span>Pausar, voltar e avançar 10 s (atalhos do YouTube)</span></div></div>
      </div>`, true);
    showGpuStatus();
  }, 0);
};

async function showGpuStatus() {
  const st = await call("gpuStatus").catch(() => null);
  const el = $("#gpuInfo"), btn = $("#gpuRestart");
  if (!st || !el) return;
  const want = SETTINGS.gpu !== false;
  if (want !== st.enabled) { el.textContent = "Reinicie o Alterna.ai para aplicar."; btn.hidden = false; return; }
  const parts = [st.compositing && "interface", st.raster && "desenho", st.video && "vídeo"].filter(Boolean);
  el.textContent = st.enabled
    ? (parts.length ? `Ativa na GPU: ${parts.join(", ")}.` : "Ligada, mas o Windows/driver não liberou a GPU (rodando no processador).")
    : "Desligada: tudo é desenhado pelo processador.";
}

const onboarding = () => `<div class="empty"><div class="ic">${IC.yt}</div><h2>YouTube, do seu jeito</h2>
  <p>Sem Shorts e sem página inicial maluca. Só os seus canais, separados em <b style="color:var(--study)">Estudo</b> e <b style="color:var(--daily)">Standard</b>.</p>
  <div class="steps"><div><b>1</b>Entre com sua conta: inscrições e histórico vêm sozinhos.</div><div><b>2</b>O Alterna.ai separa os canais por modo (dá para ajustar).</div><div><b>3</b>Aperte <b style="width:auto;padding:0 6px;border-radius:5px">M</b> para alternar entre os modos.</div></div>
  <div class="row"><button class="btn primary" data-act="login">Entrar com YouTube</button><a class="btn" href="#/channels">Adicionar canais manualmente</a></div></div>`;

// ------------------------------------------------------------------ cores e tema
const PALETTE = [["#0a84ff", "Azul"], ["#5e5ce6", "Índigo"], ["#bf5af2", "Roxo"], ["#ff375f", "Rosa"], ["#ff453a", "Vermelho"],
  ["#ff9f0a", "Laranja"], ["#ffd60a", "Amarelo"], ["#30d158", "Verde"], ["#63e6e2", "Menta"], ["#64d2ff", "Ciano"], ["#8e8e93", "Grafite"]];
function onColor(hex) {   // texto preto em cores claras (ex.: amarelo), branco no resto
  const n = parseInt(hex.slice(1), 16), [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45 ? "#000" : "#fff";
}
function applyColors() {
  const c = SETTINGS.colors || {};
  for (const m of ["study", "daily"]) {
    if (!c[m]) continue;
    document.documentElement.style.setProperty(`--${m}`, c[m]);
    document.documentElement.style.setProperty(`--on-${m}`, onColor(c[m]));
  }
}
const THEMES = { system: ["Automático", IC.auto], dark: ["Escuro", IC.moon], light: ["Claro", IC.sun] };
function renderThemeBtn() {
  const t = SETTINGS.theme || "system";
  const b = $("#themeBtn"); b.innerHTML = THEMES[t][1]; b.title = `Tema: ${THEMES[t][0]} (clique para trocar)`;
}
async function setTheme(t) {
  SETTINGS = await call("settingsSave", { theme: t });
  memo.set("settings", { data: SETTINGS, t: Date.now() });
  renderThemeBtn();
  toast(`Tema ${THEMES[t][0].toLowerCase()}`);
}
async function setColor(mode, color) {
  SETTINGS = await call("settingsSave", { colors: { ...(SETTINGS.colors || {}), [mode]: color } });
  memo.set("settings", { data: SETTINGS, t: Date.now() });
  applyColors();
  document.querySelectorAll(`.swatches[data-mode-color="${mode}"] .sw, .swatches[data-mode-color="${mode}"] .sw-custom`).forEach((el) =>
    el.classList.toggle("on", el.classList.contains("sw-custom") ? !PALETTE.some(([h]) => h === color) : el.dataset.c === color));
  const cus = document.querySelector(`.swatches[data-mode-color="${mode}"] .sw-custom`); if (cus) cus.style.setProperty("--c", color);
  const dot = document.querySelector(`.mode-dot[data-m="${mode}"]`); if (dot) dot.style.setProperty("--c", color);
}
function colorRow(mode) {
  const cur = (SETTINGS.colors || {})[mode] || (mode === "study" ? "#0a84ff" : "#ff9f0a");
  const custom = !PALETTE.some(([h]) => h === cur);
  return `<div class="frow"><span class="lbl"><span class="mode-dot" data-m="${mode}" style="--c:${cur}"></span>${MODE_NAME[mode]}</span>
    <div class="swatches" data-mode-color="${mode}">${PALETTE.map(([h, n]) => `<button class="sw ${h === cur ? "on" : ""}" data-act="color" data-m="${mode}" data-c="${h}" style="--c:${h}" title="${n}"></button>`).join("")}
    <label class="sw-custom ${custom ? "on" : ""}" style="--c:${cur}" title="Outra cor"><input type="color" data-color="${mode}" value="${cur}"></label></div></div>`;
}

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
    : `<div class="side-empty">${CHANNELS.length ? "Nenhum canal neste modo" : "Nenhum canal ainda"}</div>`;
  const a = $("#accountBtn");
  a.dataset.act = ACCOUNT ? "account-menu" : "login";
  a.innerHTML = ACCOUNT
    ? `${ACCOUNT.avatar ? `<img src="${esc(ACCOUNT.avatar)}" alt="">` : `<span class="av">${IC.user}</span>`}<div><b>${esc(ACCOUNT.name)}</b><small>Conta do YouTube</small></div>`
    : `<span class="av">${IC.user}</span><div><b>Entrar</b><small>no YouTube</small></div>`;
}

// ------------------------------------------------------------------ player (página do YouTube, logada, em modo cinema)
const P = { wv: null, id: null, info: null, related: [], last: 0, playing: false, idleT: null, ready: false };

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
  wv.addEventListener("did-start-loading", () => $(".p-loading").style.opacity = 1);
  wv.addEventListener("did-stop-loading", () => $(".p-loading").style.opacity = 0);
  wv.addEventListener("dom-ready", () => { P.ready = true; });
  P.wv = wv;
  return wv;
}

function onGuest(e) {
  const a = e.args[0];
  switch (e.channel) {
    case "video": {
      if (/\/shorts\//.test(a.url)) { P.wv.goBack(); toast("Shorts bloqueados"); return; }
      if (!a.id) { if (P.wv.canGoBack()) P.wv.goBack(); return; }
      if (a.id !== P.id && P.id) {          // o YouTube trocou de vídeo (link, autoplay ou próximo da playlist)
        const list = new URL(a.url).searchParams.get("list") || "";
        if (!list && !SETTINGS.autoplayNext && Date.now() - P.opened > 4000 && P.endedAt && Date.now() - P.endedAt < 5000) { P.wv.goBack(); return; }
        location.replace(`#/watch?v=${a.id}${list ? `&list=${list}` : ""}`);
      }
      break;
    }
    case "progress": {
      P.playing = !a.paused;
      const v = ITEMS.get(a.id);
      if (v) { v.pos = a.pos; v.dur = a.dur; }
      if (Date.now() - P.last > 5000 && a.id === P.id) { P.last = Date.now(); call("progress", { id: a.id, pos: a.pos, dur: a.dur }).catch(() => {}); }
      break;
    }
    case "ended":
      P.endedAt = Date.now();
      call("progress", { id: a.id, pos: 1, dur: 1, ended: true }).catch(() => {});
      markDoneLocally(a.id);
      if (!P.list && SETTINGS.autoplayNext && P.related[0]) location.replace(`#/watch?v=${P.related[0].id}`);
      break;
    case "state": P.playing = a === "play"; wake(); break;
    case "mousemove": wake(); break;
    case "key": if (a === "i") togglePanel(); if (a === "n") playNext(); break;
  }
}

function wake() {
  const pl = $("#player");
  pl.classList.remove("idle");
  clearTimeout(P.idleT);
  P.idleT = setTimeout(() => { if (P.playing && !pl.matches(":hover .hud, .hud:hover")) pl.classList.add("idle"); }, 2600);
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
  $("#pModeTag").textContent = `· ${cur + 1}/${P.plItems.length} · ${done} vistos`;
  $("#pRelated").innerHTML = P.plItems.map((v) => card(v, { noHide: true, list: P.list })).join("");
  $(`#pRelated .card[data-id="${P.id}"]`)?.classList.add("current");
}

function openPlayer(id, start, list) {
  const box = $("#player");
  box.hidden = false;
  if (localStorage.getItem("panel") === "1") box.classList.add("panel-open");
  const v = ITEMS.get(id) || { id, title: "", channel: "" };
  setPlayerMeta(v);
  wake();
  if (P.id === id) return;
  const fromGuest = P.id && P.wv && new URL(P.wv.getURL() || "about:blank", "https://x").searchParams.get("v") === id;
  if (list !== P.list) { P.list = list || null; P.plItems = null; }
  P.id = id; P.related = []; P.info = null; P.opened = Date.now(); P.endedAt = 0;
  $("#pDone").classList.toggle("on", !!v.done);
  $("#pInfo").innerHTML = ""; $("#pRelated").innerHTML = '<span class="spin"></span>';
  call("watch", { id, title: v.title, channel: v.channel, channelId: v.channelId, length: v.length, seconds: v.seconds, mode: MODE }).catch(() => {});
  invalidate("history"); invalidate("discover");
  loadDetails(id);
  if (!fromGuest) {
    const t = start ?? (v.pos && v.dur > 100 && v.pos > 15 && v.pos < v.dur - 20 ? Math.floor(v.pos - 3) : 0);
    const url = `https://www.youtube.com/watch?v=${id}${P.list ? `&list=${P.list}` : ""}${t ? `&t=${t}s` : ""}`;
    const wv = ensureWebview();
    if (P.ready) wv.loadURL(url); else wv.setAttribute("src", url);
  }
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
      <button class="btn ${i.subscribed ? "" : "primary"}" data-act="${i.subscribed ? "unsub" : "sub"}" data-cid="${i.channelId}">${i.subscribed ? "Inscrito" : "Inscrever-se"}</button></div>
      ${i.description ? `<div class="desc" id="pDesc">${linkify(i.description)}</div><button class="desc-more" data-act="desc">Mostrar mais</button>` : ""}`;
    $("#pNextTitle").textContent = P.list ? "Nesta playlist" : "A seguir";
    if (P.list) {
      if (!P.plItems) { const pl = await call("playlist", { id: P.list }).catch(() => null); if (pl && P.id === id) P.plItems = pl.items; }
      renderPlaylistPanel();
      return;
    }
    $("#pModeTag").textContent = `· ${MODE_NAME[MODE].toLowerCase()}`;
    $("#pRelated").innerHTML = d.related.length ? d.related.map((r) => card(r, { noHide: true })).join("") : '<p style="color:var(--label2)">Nada relacionado neste modo.</p>';
  } catch (e) {
    if (P.id === id) $("#pRelated").innerHTML = `<p style="color:var(--label2)">${esc(e.message)}</p>`;
  }
}

function linkify(t) {
  return esc(t || "").replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" data-ext="1">$1</a>')
    .replace(/(^|\s)((\d{1,2}:)?\d{1,2}:\d{2})(?=\s|$)/g, (m, sp, ts) => `${sp}<a href="#" data-seek="${ts}">${ts}</a>`);
}

function closePlayer() {
  try { P.wv?.send("cmd", "pause"); } catch {}
  P.id = null;
  $("#player").hidden = true;
  $("#player").classList.remove("idle");
  document.title = "Alterna.ai";
  invalidate("feed"); invalidate("history");
}
function togglePanel() {
  const on = $("#player").classList.toggle("panel-open");
  localStorage.setItem("panel", on ? "1" : "0");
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
    return;
  }
  if (!$("#player").hidden) closePlayer();
  if (baseRoute === r.key && view.childElementCount && !["later", "history", "channels", "settings"].includes(r.name)) {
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
  toast("Entre na sua conta Google na janela que abriu");
  const r = await call("login").catch((e) => ({ ok: false, error: e.message }));
  if (!r.ok) {
    toast(r.error || "Login não concluído. Se o Google bloqueou, use “Importar arquivo” em Ajustes → Conta.");
    if (!location.hash.startsWith("#/settings")) location.hash = "#/settings";
    return;
  }
  ACCOUNT = r.account;
  memo.clear();
  toast(`Conectado: ${r.channels} canais e ${r.history} vídeos do histórico`);
  await loadSidebar(); route();
}

// ------------------------------------------------------------------ eventos
document.addEventListener("click", async (e) => {
  const t = e.target;
  const win = t.closest("[data-win]");
  if (win) return call("win", { action: win.dataset.win });
  const modeBtn = t.closest(".seg-mode [data-mode]");
  if (modeBtn) return setMode(modeBtn.dataset.mode);
  if (t.closest("[data-ext]")) { e.preventDefault(); return call("open", { url: t.closest("[data-ext]").href }); }
  if (t.closest("[data-seek]")) {
    e.preventDefault();
    const s = t.closest("[data-seek]").dataset.seek.split(":").map(Number).reduce((a, b) => a * 60 + b);
    P.wv?.send("cmd", "seek", s); return;
  }
  const actEl = t.closest("[data-act]");
  const cardEl = t.closest(".card, .pl-row");
  const chEl = t.closest("[data-ch]");
  if (chEl && cardEl && !actEl) { e.preventDefault(); if (chEl.dataset.ch) location.hash = `#/channel?id=${chEl.dataset.ch}`; return; }
  if (cardEl && !actEl && cardEl.closest("#pRelated")) { e.preventDefault(); location.replace(cardEl.getAttribute("href")); return; }
  if (!actEl) return;
  const act = actEl.dataset.act;
  const id = cardEl?.dataset.id;
  const v = id && ITEMS.get(id);
  e.preventDefault(); e.stopPropagation();
  try {
    switch (act) {
      case "watched": {
        const vv = v || ITEMS.get(cardEl?.dataset.id) || { id };
        const r = await call("setWatched", { id: vv.id, done: !vv.done, item: vv, mode: MODE });
        vv.done = r.done;
        actEl.classList.toggle("on", r.done); actEl.title = r.done ? "Desmarcar assistido" : "Marcar como assistido";
        (cardEl || actEl.closest(".pl-row"))?.classList.toggle("done", r.done);
        if (P.plItems) { const it = P.plItems.find((x) => x.id === vv.id); if (it) it.done = r.done; }
        invalidate("feed"); invalidate("playlist"); invalidate("playlists"); invalidate("history");
        if (location.hash.startsWith("#/playlist?")) { memo.delete(`playlist:${parse().params.get("id")}`); route(); }
        toast(r.done ? "Marcado como assistido" : "Desmarcado");
        break;
      }
      case "pl-save": {
        const d = memo.get(`playlist:${actEl.dataset.pl}`)?.data;
        const i = d?.info || {};
        const r = await call("playlistSave", { id: actEl.dataset.pl, title: i.title, channel: i.channel, count: d?.items.length, firstVideo: d?.items[0]?.id });
        actEl.innerHTML = r.saved ? `${IC.check}Salva` : `${IC.plus}Salvar`;
        invalidate("playlists"); toast(r.saved ? "Playlist salva em Playlists" : "Removida das salvas"); break;
      }
      case "pl-refresh": memo.delete(`playlist:${actEl.dataset.pl}`); await call("playlist", { id: actEl.dataset.pl, force: true }); route(); break;
      case "search-type": localStorage.setItem("searchType", actEl.dataset.v); route(); break;
      case "later": {
        const r = await call("laterToggle", v);
        v.later = r.later; actEl.classList.toggle("on", r.later); actEl.innerHTML = r.later ? IC.check : IC.clock;
        invalidate("later"); toast(r.later ? "Guardado em Ver depois" : "Removido de Ver depois"); break;
      }
      case "hide":
        cardEl.style.transition = "opacity .2s, transform .2s"; cardEl.style.opacity = 0; cardEl.style.transform = "scale(.95)";
        setTimeout(() => cardEl.remove(), 200);
        await call("hide", { id }); invalidate("feed"); invalidate("discover"); toast("Não vai aparecer de novo"); break;
      case "refresh-feed": memo.delete(`feed:${MODE}`); call("feed", { mode: MODE, force: true }).then(() => route()); toast("Atualizando canais…"); break;
      case "refresh-discover": {
        const k = `discover:${MODE}`; memo.delete(k);
        view.innerHTML = page("Para você", "", '<span class="status"><span class="spin"></span>Buscando</span>', skeleton());
        const d = await call("discover", { mode: MODE, force: true }); memo.set(k, { data: d, t: Date.now() }); route(); break;
      }
      case "search-filter": localStorage.setItem("searchFilter", localStorage.getItem("searchFilter") === "1" ? "0" : "1"); route(); break;
      case "hist-mode": localStorage.setItem("histAll", localStorage.getItem("histAll") === "1" ? "0" : "1"); route(); break;
      case "flip-mode": {
        const h = ITEMS.get(id); const m = h.mode === "study" ? "daily" : "study";
        await call("historyMode", { id, mode: m }); h.mode = m; actEl.className = `pill ${m}`; actEl.textContent = `${MODE_NAME[m]} ⇄`;
        invalidate("discover"); toast(`Movido para ${MODE_NAME[m]}`); break;
      }
      case "forget": await call("historyRemove", { id }); cardEl.remove(); invalidate("discover"); break;
      case "clear-history":
        if (await ask("Limpar histórico?", "As sugestões do Alterna.ai recomeçam do zero. Seu histórico no YouTube não é apagado.", "Limpar", true)) {
          await call("historyRemove", { all: true }); memo.clear(); toast("Histórico limpo"); route();
        }
        break;
      case "ch-mode": {
        const seg = actEl.closest(".seg"); await call("channelMode", { id: seg.dataset.cid, mode: actEl.dataset.v });
        seg.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b === actEl));
        invalidate("feed"); invalidate("discover"); invalidate("channel"); memo.delete("channels");
        await loadSidebar();
        if (location.hash.startsWith("#/channels")) route(); break;
      }
      case "sub":
        actEl.textContent = "…"; await call("channelAdd", { id: actEl.dataset.cid });
        actEl.textContent = "Inscrito"; actEl.dataset.act = "unsub"; actEl.classList.remove("primary");
        invalidate("feed"); invalidate("channel"); await loadSidebar(); toast("Adicionado aos seus canais"); break;
      case "unsub":
        await call("channelRemove", { id: actEl.dataset.cid });
        invalidate("feed"); invalidate("channel"); memo.delete("channels"); await loadSidebar(); toast("Canal removido");
        if (!$("#player").hidden || location.hash.startsWith("#/channel?")) { actEl.textContent = "Inscrever-se"; actEl.dataset.act = "sub"; actEl.classList.add("primary"); } else route();
        break;
      case "block":
        if (await ask("Bloquear canal?", "Ele some de todas as sugestões e buscas.", "Bloquear", true)) {
          await call("block", { channelId: actEl.dataset.cid, name: actEl.dataset.name }); memo.clear(); toast("Canal bloqueado"); Tabs.back();
        }
        break;
      case "unblock": await call("block", { channelId: actEl.dataset.cid, unblock: true }); memo.clear(); route(); break;
      case "desc": { const d = $("#pDesc"); d.classList.toggle("open"); actEl.textContent = d.classList.contains("open") ? "Mostrar menos" : "Mostrar mais"; break; }
      case "reload": memo.clear(); route(); break;
      case "login": await doLogin(); break;
      case "account-menu": location.hash = "#/settings"; break;
      case "sync": {
        actEl.innerHTML = '<span class="spin"></span>Sincronizando'; const r = await call("sync");
        ACCOUNT = r.account || ACCOUNT; memo.clear(); toast(`Sincronizado: +${r.channels || 0} canais, +${r.history || 0} vídeos`); await loadSidebar(); route(); break;
      }
      case "logout":
        if (await ask("Sair da conta?", "O Alterna.ai continua com seus canais e histórico locais.", "Sair")) {
          await call("logout"); ACCOUNT = null; memo.clear(); if (P.wv) { P.wv.remove(); P.wv = null; P.ready = false; } renderSidebar(); route(); toast("Você saiu da conta");
        }
        break;
      case "export": await call("exportData"); break;
      case "relaunch": await call("relaunch"); break;
      case "color": await setColor(actEl.dataset.m, actEl.dataset.c); break;
    }
  } catch (err) { toast(err.message); }
});

$("#themeBtn").onclick = () => {
  const order = ["system", "dark", "light"];
  const next = order[(order.indexOf(SETTINGS.theme || "system") + 1) % 3];
  SETTINGS.theme = next; renderThemeBtn(); setTheme(next);
};
$("#back").onclick = () => Tabs.back();
$("#fwd").onclick = () => Tabs.forward();
$("#pBack").onclick = () => Tabs.back();
$("#pPanel").onclick = togglePanel;
$("#pExternal").onclick = () => { P.wv?.send("cmd", "pause"); call("open", { url: `https://www.youtube.com/watch?v=${P.id}` }); };
$("#pDone").onclick = async () => {
  const v = ITEMS.get(P.id) || { id: P.id, ...(P.info || {}) };
  const r = await call("setWatched", { id: P.id, done: !v.done, item: v, mode: MODE });
  v.done = r.done; $("#pDone").classList.toggle("on", r.done);
  if (r.done) markDoneLocally(P.id); else { const it = P.plItems?.find((x) => x.id === P.id); if (it) { it.done = false; renderPlaylistPanel(); } }
  invalidate("feed"); toast(r.done ? "Marcado como assistido" : "Desmarcado");
};
$("#pLater").onclick = async () => {
  const v = ITEMS.get(P.id) || { id: P.id, ...(P.info || {}) };
  const r = await call("laterToggle", v); v.later = r.later; setPlayerMeta(v); invalidate("later");
  toast(r.later ? "Guardado em Ver depois" : "Removido de Ver depois");
};
$("#hud").addEventListener("mousemove", wake);
$("#pPanelBox").addEventListener("mousemove", wake);
view.addEventListener("scroll", () => content.classList.toggle("scrolled", view.scrollTop > 30), { passive: true });

$("#search").addEventListener("submit", (e) => {
  e.preventDefault();
  const q = $("#q").value.trim();
  if (!q) return;
  const pl = q.match(/[?&]list=([\w-]{12,})/);
  const m = q.match(/(?:v=|youtu\.be\/|shorts\/|embed\/|live\/)([\w-]{11})/);
  if (pl && !/^(RD|LL|WL)/.test(pl[1])) { location.hash = m ? `#/watch?v=${m[1]}&list=${pl[1]}` : `#/playlist?id=${pl[1]}`; return; }
  if (m) { location.hash = `#/watch?v=${m[1]}`; return; }
  $("#q").blur();
  location.hash = `#/search?q=${encodeURIComponent(q)}`;
});

document.addEventListener("keydown", (e) => {
  if (!$("#sheet").hidden) return;
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
  if (typing) { if (e.key === "Escape") document.activeElement.blur(); return; }
  if (e.altKey && e.key === "ArrowLeft") { e.preventDefault(); return Tabs.back(); }
  if (e.altKey && e.key === "ArrowRight") { e.preventDefault(); return Tabs.forward(); }
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  const watching = !$("#player").hidden;
  const k = e.key.toLowerCase();
  if (watching) {
    if (e.key === "Escape") { e.preventDefault(); $("#pBack").click(); return; }
    if (k === "i") return togglePanel();
    if (k === "n") return playNext();
    if (k === " " || k === "k") { e.preventDefault(); return P.wv?.send("cmd", "toggle"); }
    if (k === "f") return call("win", { action: "fullscreen" });
    return;
  }
  if (e.key === "/") { e.preventDefault(); $("#q").focus(); $("#q").select(); }
  else if (k === "m") setMode(MODE === "study" ? "daily" : "study");
});

document.addEventListener("submit", async (e) => {
  if (e.target.id !== "addCh") return;
  e.preventDefault();
  const inp = e.target.q, q = inp.value.trim();
  if (!q) return;
  const btn = e.target.querySelector("button"); btn.innerHTML = '<span class="spin"></span>';
  try {
    const r = await call("channelAdd", { query: q });
    toast(`${r.channel.name || "Canal"} adicionado`); inp.value = "";
    memo.clear(); await loadSidebar(); route();
  } catch (err) { toast(err.message); btn.textContent = "Adicionar"; }
});
document.addEventListener("input", (e) => {
  const m = e.target.dataset?.color;
  if (m) { document.documentElement.style.setProperty(`--${m}`, e.target.value); document.documentElement.style.setProperty(`--on-${m}`, onColor(e.target.value)); }
});
document.addEventListener("change", async (e) => {
  const el = e.target;
  if (el.dataset.color) return setColor(el.dataset.color, el.value);
  if (el.id === "file" && el.files[0]) return importFile(el.files[0]);
  if (el.id === "cookieFile" && el.files[0]) {
    toast("Importando login…");
    try {
      const r = await call("importCookies", { text: await el.files[0].text() });
      ACCOUNT = r.account; memo.clear();
      toast(`Conectado como ${r.account?.name || "você"}: ${r.channels} canais e ${r.history} vídeos`);
      if (P.wv) { P.wv.remove(); P.wv = null; P.ready = false; }   // o player recarrega já logado
      await loadSidebar(); route();
    } catch (err) { toast(err.message); }
    el.value = "";
    return;
  }
  let patch = null;
  if (el.dataset.set) patch = { [el.dataset.set]: el.type === "checkbox" ? el.checked : (isNaN(+el.value) ? el.value : +el.value) };
  if (el.dataset.topics) patch = { topics: { ...SETTINGS.topics, [el.dataset.topics]: el.value.split("\n").map((s) => s.trim()).filter(Boolean) } };
  if ("terms" in el.dataset) patch = { studyTerms: el.value.split("\n").map((s) => s.trim()).filter(Boolean) };
  if (!patch) return;
  SETTINGS = await call("settingsSave", patch);
  memo.clear(); memo.set("settings", { data: SETTINGS, t: Date.now() });
  renderThemeBtn();
  smoothScroll.setEnabled(SETTINGS.smoothScroll !== false);
  if ("gpu" in patch) { showGpuStatus(); toast("Reinicie o Alterna.ai para aplicar"); return; }
  toast("Salvo");
});
document.addEventListener("dragover", (e) => { const d = e.target.closest?.("#drop"); if (d) { e.preventDefault(); d.classList.add("over"); } });
document.addEventListener("dragleave", (e) => e.target.closest?.("#drop")?.classList.remove("over"));
document.addEventListener("drop", (e) => {
  e.preventDefault();
  const d = e.target.closest?.("#drop"); if (!d) return;
  d.classList.remove("over");
  if (e.dataTransfer.files[0]) importFile(e.dataTransfer.files[0]);
});
async function importFile(f) {
  const drop = $("#drop"); if (drop) drop.innerHTML = '<span class="spin"></span><span>Importando…</span>';
  try {
    const r = await call("importData", { bytes: new Uint8Array(await f.arrayBuffer()) });
    toast(`Importado: ${r.channels} canais e ${r.history} vídeos`);
    memo.clear(); await loadSidebar(); route();
  } catch (err) { toast(err.message); route(); }
}
document.addEventListener("mouseup", (e) => { if (e.button === 3) { e.preventDefault(); Tabs.back(); } if (e.button === 4) { e.preventDefault(); Tabs.forward(); } });

window.foco.on("win-focus", (f) => document.body.classList.toggle("blurred", !f));
window.foco.on("win-state", (st) => document.body.classList.toggle("maxed", !!(st.maximized || st.fullscreen)));
window.foco.on("player-key", (k) => { if (k === "Escape" && !$("#player").hidden) $("#pBack").click(); });
window.foco.on("channels-updated", () => { loadSidebar(); invalidate("feed"); });
window.foco.on("account-updated", () => { refreshAccount(); memo.clear(); loadSidebar(); });

// ------------------------------------------------------------------ início
(async () => {
  document.body.dataset.mode = MODE;
  INFO = await call("info");
  SETTINGS = await call("settings").catch(() => ({}));
  memo.set("settings", { data: SETTINGS, t: Date.now() });
  applyColors(); renderThemeBtn();
  for (const el of [view, $(".side-scroll"), $("#pPanelBox")]) smoothScroll.attach(el);
  smoothScroll.setEnabled(SETTINGS.smoothScroll !== false);
  call("win", { action: "state" }).then((st) => document.body.classList.toggle("maxed", !!(st.maximized || st.fullscreen)));
  await Promise.all([refreshAccount(), loadSidebar()]);
  Tabs.load();
  window.addEventListener("hashchange", route);
  route();
  setTimeout(prefetch, 600);
})();
