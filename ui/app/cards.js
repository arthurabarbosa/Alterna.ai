"use strict";
/* Cartões de vídeo e esqueletos de carregamento. */

// ------------------------------------------------------------------ cards
function card(v, opts = {}) {
  ITEMS.set(v.id, v);
  const pct = v.dur ? Math.min(100, (v.pos / v.dur) * 100) : 0;
  const badge = v.live ? `<span class="badge live">${tr("AO VIVO")}</span>` : v.upcoming ? `<span class="badge">${tr("EM BREVE")}</span>` : v.length ? `<span class="badge">${esc(v.length)}</span>` : "";
  const sub = [opts.noChannel ? "" : `<span class="ch" data-ch="${esc(v.channelId)}">${esc(v.channel)}</span>`, esc(shortViews(v.views)), esc(ago(v))].filter(Boolean).join(" · ");
  const href = `#/watch?v=${v.id}${opts.list ? `&list=${opts.list}` : ""}`;
  return `<a class="card${v.done ? " done" : ""}" href="${href}" data-id="${v.id}" draggable="false">
    <div class="thumb"><img loading="lazy" decoding="async" alt="" draggable="false" src="https://i.ytimg.com/vi/${v.id}/mqdefault.jpg"
      srcset="https://i.ytimg.com/vi/${v.id}/mqdefault.jpg 320w, https://i.ytimg.com/vi/${v.id}/hqdefault.jpg 480w" sizes="300px">
      ${badge}${pct > 1 ? `<div class="prog"><i style="width:${pct}%"></i></div>` : ""}
      <div class="acts">
        <button data-act="watched" class="${v.done ? "on" : ""}" title="${v.done ? tr("Desmarcar assistido") : tr("Marcar como assistido")}" aria-label="${tr("Assistido")}">${IC.done}</button>
        <button data-act="later" class="${v.later ? "on" : ""}" title="${tr("Ver depois")}" aria-label="${tr("Ver depois")}">${v.later ? IC.check : IC.clock}</button>
        ${SETTINGS.profile?.topics?.length ? `<button data-act="teach" title="${MODE === "study" ? tr("Isso não é estudo") : tr("Isso é estudo")}">⇄</button>` : ""}
        ${opts.noHide ? "" : `<button data-act="hide" title="${tr("Não tenho interesse")}" aria-label="${tr("Não tenho interesse")}">${IC.x}</button>`}
      </div></div>
    <div class="meta"><div class="title" title="${esc(v.title)}">${esc(v.title)}</div><div class="sub">${sub}</div>
    ${v.why ? `<div class="why">${esc(typeof v.why === "string" ? v.why : tr(v.why.k, { t: v.why.t }))}</div>` : ""}${opts.extra ? opts.extra(v) : ""}</div></a>`;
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
  const sub = [esc(p.channel), p.total ? tr("{a} de {b}", { a: fmtDur(p.watched), b: fmtDur(p.total) }) : ""].filter(Boolean).join(" · ");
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
  for (const v of items) { const l = label(v); if (l !== last) { out += `<div class="sec">${tr(l)}</div>`; last = l; } out += card(v); }
  return out;
}

/** seletor Focus / Standard, no topo de cada tela */
const modeSwitch = () => `<div class="hero-sw no-drag" role="tablist">${["study", "daily"].map((m) => `<button data-setmode="${m}" class="${MODE === m ? "on" : ""}" title="${MODE_NAME[m]}  (M)">${MODE_NAME[m]}</button>`).join("")}</div>`;

function page(title, subtitle, actions = "", body = "", narrow = false) {
  $("#tbTitle").textContent = title.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, '"');
  Tabs.setTitle($("#tbTitle").textContent);
  $("#tbActions").innerHTML = actions;
  const home = ["feed", "discover"].includes(parse().name);   // nas telas iniciais, uma pergunta no lugar do nome
  const kicker = home ? `<small>${title} · ${MODE === "study" ? tr("Modo focus") : tr("Modo standard")}</small>` : "";
  const heading = home ? (MODE === "study" ? tr("O que vamos aprender hoje?") : tr("O que vamos ver hoje?")) : title;
  return `<div class="${narrow ? "form" : ""}"><div class="hero"><div>${kicker}<h1>${heading}</h1>${subtitle ? `<p>${subtitle}</p>` : ""}</div>${modeSwitch()}</div>${body}</div>`;
}
const emptyState = (icon, title, text, buttons = "") => `<div class="empty"><div class="ic">${icon}</div><h2>${title}</h2><p>${text}</p>${buttons ? `<div class="row">${buttons}</div>` : ""}</div>`;
