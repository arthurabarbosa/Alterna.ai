"use strict";
/* Abas, estilo navegador. Cada aba guarda sua rota, o próprio voltar/avançar e a posição da rolagem.
   Ctrl+T nova · Ctrl+W fecha · Ctrl+Tab alterna · Ctrl+1…9 · clique do meio, Ctrl+clique ou botão direito abrem em segundo plano. */
window.Tabs = (() => {
  const KEY = "tabs.v1";
  let tabs = [], active = 0, suppress = false, lastHash = "", pendingScroll = null, uid = 1;

  const cur = () => tabs[active];
  const newTab = (hash = "#/feed", title = "") => ({ id: uid++, hash, title, scroll: 0, back: [], fwd: [] });
  const isWatch = (h) => h.startsWith("#/watch");
  const videoOf = (h) => (h.match(/[?&]v=([\w-]{11})/) || [])[1];
  const watching = () => !document.getElementById("player").hidden;
  const viewEl = () => document.getElementById("view");

  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s?.tabs?.length) {
        tabs = s.tabs.map((t) => ({ ...newTab(t.hash, t.title), scroll: t.scroll || 0 }));
        active = Math.min(s.active || 0, tabs.length - 1);
      }
    } catch {}
    if (!tabs.length) tabs = [newTab(location.hash || "#/feed")];
    // o app não abre já tocando: se a aba ativa era um vídeo, ela continua lá e mostramos outra
    if (isWatch(cur().hash)) {
      const i = tabs.findIndex((t) => !isWatch(t.hash));
      if (i >= 0) active = i;
      else { tabs.push(newTab("#/feed")); active = tabs.length - 1; }
    }
    const h = cur().hash;
    if (location.hash !== h) { suppress = true; location.replace(h); }
    lastHash = h;
    pendingScroll = cur().scroll ? { hash: h, y: cur().scroll } : null;
    render();
  }
  function save() {
    localStorage.setItem(KEY, JSON.stringify({ active, tabs: tabs.map((t) => ({ hash: t.hash, title: t.title, scroll: t.scroll })) }));
  }

  /** chamado a cada mudança de rota (antes de renderizar) */
  function onHashChange() {
    if (!cur()) return;
    const h = location.hash || "#/feed";
    if (suppress) suppress = false;
    else if (h !== lastHash) { cur().back.push(lastHash); cur().fwd = []; if (cur().back.length > 50) cur().back.shift(); }
    if (videoOf(h) !== videoOf(cur().hash)) cur().title = "";
    cur().hash = h;
    lastHash = h;
    render(); save();
  }
  function go(hash) {
    if (location.hash === hash) { lastHash = hash; return false; }   // sem mudança não há evento
    suppress = true;
    location.replace(hash);
    return true;
  }

  function back() {
    if (watching()) return minimizeVideo();
    const t = cur();
    if (!t.back.length) { if (t.hash !== "#/feed") { t.fwd.push(t.hash); go("#/feed"); } return; }
    t.fwd.push(t.hash);
    go(t.back.pop());
  }
  function forward() {
    const t = cur();
    if (!t.fwd.length) return;
    t.back.push(t.hash);
    go(t.fwd.pop());
  }
  const skipVideos = (t) => { while (t.back.length && isWatch(t.back.at(-1))) t.back.pop(); };

  /** "Voltar" no player: o vídeo vira uma aba e você continua navegando */
  function minimizeVideo() {
    const t = cur();
    if (!isWatch(t.hash)) return;
    const hash = t.hash, title = t.title || document.getElementById("pTitle").textContent;
    skipVideos(t);
    if (t.back.length) {
      const prev = t.back.pop();
      t.fwd = [];
      if (!tabs.some((x, i) => i !== active && videoOf(x.hash) === videoOf(hash))) tabs.splice(active + 1, 0, newTab(hash, title));
      go(prev);
    } else {
      // a aba é só do vídeo: ela fica como está e vamos para uma aba de navegação
      let i = tabs.findIndex((x) => !isWatch(x.hash));
      if (i < 0) { tabs.splice(active, 0, newTab("#/feed")); i = active; active += 1; }
      select(i);
    }
    render(); save();
  }
  /** "Fechar vídeo": o vídeo some, sem deixar aba */
  function closeVideo() {
    const t = cur();
    if (!isWatch(t.hash)) return;
    skipVideos(t);
    if (t.back.length) { t.fwd = []; go(t.back.pop()); }
    else if (tabs.length > 1) close(active);
    else go("#/feed");
  }

  function show() {
    pendingScroll = { hash: cur().hash, y: cur().scroll };
    if (!go(cur().hash)) viewEl().scrollTop = cur().scroll || 0;
    render(); save();
  }
  function select(i) {
    if (i < 0 || i >= tabs.length || i === active) return;
    cur().scroll = viewEl().scrollTop;
    active = i;
    show();
  }
  function open(hash = "#/feed", background = false, title = "") {
    cur().scroll = viewEl().scrollTop;
    tabs.splice(active + 1, 0, newTab(hash, title));
    if (background) { render(); save(); window.toast?.(tr("Aberto em nova aba")); return; }
    select(active + 1);
  }
  function close(i = active) {
    if (tabs.length === 1) { if (watching()) closeVideo(); return; }
    const wasActive = i === active;
    tabs.splice(i, 1);
    if (i < active) active -= 1;
    active = Math.min(active, tabs.length - 1);
    if (wasActive) show(); else { render(); save(); }
  }
  function setTitle(title) {
    if (!title || !cur() || cur().title === title) return;
    cur().title = title; render(); save();
  }
  /** posição salva da aba — só vale se a rota for a mesma que a aba tinha */
  function takeScroll() { const s = pendingScroll; pendingScroll = null; return s && s.hash === (location.hash || "#/feed") ? s.y : 0; }

  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const PLAY = '<svg viewBox="0 0 20 20"><path d="M7 5.5 14.5 10 7 14.5z" class="fill"/></svg>';
  function render() {
    const html = tabs.map((t, i) =>
      `<div class="tab ${i === active ? "on" : ""}" data-tab="${i}" title="${esc(t.title)}">${isWatch(t.hash) ? PLAY : ""}<span>${esc(t.title || tr("Nova aba"))}</span><button class="tab-x" data-tabx="${i}" aria-label="${tr("Fechar aba")}">×</button></div>`).join("");
    document.body.classList.toggle("has-tabs", tabs.length > 1);
    const bar = document.getElementById("tabs"), over = document.getElementById("pTabs");
    if (bar) bar.innerHTML = html;
    if (over) over.innerHTML = tabs.length < 2 ? "" : html;
  }

  // ------------------------------------------------------------ mouse e teclado
  const linkTitle = (a) => (a.querySelector(".title")?.textContent || a.querySelector("span")?.textContent || a.textContent || "").trim().slice(0, 120);
  const menu = () => document.getElementById("ctx");
  const hideMenu = () => { if (menu()) menu().hidden = true; };

  document.addEventListener("click", (e) => {
    hideMenu();
    const x = e.target.closest("[data-tabx]");
    if (x) { e.stopPropagation(); close(+x.dataset.tabx); return; }
    const t = e.target.closest("[data-tab]");
    if (t) select(+t.dataset.tab);
    if (e.target.closest("#tabAdd")) open();
  });
  document.addEventListener("auxclick", (e) => {   // clique do meio: fecha a aba / abre o link em segundo plano
    if (e.button !== 1) return;
    const t = e.target.closest("[data-tab]");
    if (t) { e.preventDefault(); close(+t.dataset.tab); return; }
    const a = e.target.closest('a[href^="#/"]');
    if (a) { e.preventDefault(); open(a.getAttribute("href"), true, linkTitle(a)); }
  });
  document.addEventListener("mousedown", (e) => {
    if (e.button === 1) e.preventDefault();   // sem o "autoscroll" do botão do meio
    if (!e.target.closest("#ctx")) hideMenu();
  });
  document.addEventListener("click", (e) => {   // Ctrl+clique
    if (!(e.ctrlKey || e.metaKey) || e.button !== 0) return;
    const a = e.target.closest('a[href^="#/"]');
    if (a && !e.target.closest("[data-act]")) { e.preventDefault(); e.stopImmediatePropagation(); open(a.getAttribute("href"), true, linkTitle(a)); }
  }, true);
  document.addEventListener("contextmenu", (e) => {
    const a = e.target.closest('a[href^="#/"]');
    hideMenu();
    if (!a) return;
    e.preventDefault();
    const href = a.getAttribute("href"), v = videoOf(href), list = (href.match(/[?&](?:list|id)=([\w-]{12,})/) || [])[1];
    const url = v ? `https://www.youtube.com/watch?v=${v}` : href.startsWith("#/playlist") ? `https://www.youtube.com/playlist?list=${list}` : "";
    const m = menu();
    m.innerHTML = `<button data-m="tab">${tr("Abrir em nova aba")}</button>${url ? `<button data-m="browser">${tr("Abrir no navegador")}</button><button data-m="copy">${tr("Copiar link")}</button>` : ""}`;
    m.onclick = (ev) => {
      const b = ev.target.closest("[data-m]");
      if (!b) return;
      hideMenu();
      if (b.dataset.m === "tab") open(href, true, linkTitle(a));
      if (b.dataset.m === "browser") window.foco.call("open", { url });
      if (b.dataset.m === "copy") navigator.clipboard.writeText(url).then(() => window.toast?.(tr("Link copiado")));
    };
    m.hidden = false;
    m.style.left = Math.min(e.clientX, innerWidth - m.offsetWidth - 8) + "px";
    m.style.top = Math.min(e.clientY, innerHeight - m.offsetHeight - 8) + "px";
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") hideMenu();
    if (!e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === "t") { e.preventDefault(); if (watching()) minimizeVideo(); open(); }
    else if (k === "w") { e.preventDefault(); close(); }
    else if (k === "tab") { e.preventDefault(); select((active + (e.shiftKey ? -1 : 1) + tabs.length) % tabs.length); }
    else if (/^[1-9]$/.test(k)) { e.preventDefault(); select(k === "9" ? tabs.length - 1 : +k - 1); }
  }, true);
  window.addEventListener("beforeunload", () => { if (cur()) { cur().scroll = viewEl().scrollTop; save(); } });

  return { load, onHashChange, back, forward, open, close, select, setTitle, takeScroll, render, minimizeVideo, closeVideo };
})();
