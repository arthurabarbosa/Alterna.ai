"use strict";
/* Estado global, ícones e utilitários usados por todas as telas. */

/* A interface é feita sem framework: cada tela monta HTML em texto e os cliques são tratados
   num só lugar (events.js), pelo atributo data-act do elemento clicado. */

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

const MODE_NAME = { study: "Focus", daily: "Standard" };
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
  const s = Date.now() / 1000 - v.ts, en = LANG === "en";
  const say = (n, pt, enText) => (en ? `${n} ${enText} ago` : `há ${n} ${pt}`);
  if (s < 0) return en ? "scheduled" : "agendado";
  if (s < 3600) return say(Math.max(1, Math.round(s / 60)), "min", "min");
  if (s < 86400) return say(Math.round(s / 3600), "h", "h");
  const d = Math.floor(s / 86400);
  if (d === 1) return en ? "yesterday" : "ontem";
  if (d < 7) return say(d, "dias", "days");
  if (d < 30) return say(Math.floor(d / 7), "sem.", "wk");
  if (d < 365) { const m = Math.floor(d / 30); return say(m, m > 1 ? "meses" : "mês", m > 1 ? "months" : "month"); }
  const y = Math.floor(d / 365); return say(y, y > 1 ? "anos" : "ano", y > 1 ? "years" : "year");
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
      <div class="row"><button class="btn" data-a="0">${tr("Cancelar")}</button><button class="btn primary ${danger ? "danger-bg" : ""}" data-a="1">${esc(ok)}</button></div></div>`;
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
const errorBox = (e) => `<div class="empty"><div class="ic">${IC.x}</div><h2>${tr("Não deu para carregar")}</h2><p>${esc(tr(e.message))}</p><div class="row"><button class="btn" data-act="reload">${tr("Tentar de novo")}</button></div></div>`;
const invalidate = (prefix) => { for (const [k, m] of memo) if (k.startsWith(prefix)) m.t = 0; };
