"use strict";
/* Abas, estilo navegador. Cada aba guarda sua rota, o próprio voltar/avançar e a posição da rolagem.
   Ctrl+T nova · Ctrl+W fecha · Ctrl+Tab / Ctrl+Shift+Tab alterna · Ctrl+1…9 · clique do meio ou Ctrl+clique abre em nova aba. */
window.Tabs = (() => {
  const KEY = "tabs.v1";
  let tabs = [], active = 0, suppress = false, lastHash = "", pendingScroll = null, uid = 1;

  const cur = () => tabs[active];
  const newTab = (hash = "#/feed", title = "") => ({ id: uid++, hash, title, scroll: 0, back: [], fwd: [] });

  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s?.tabs?.length) {
        tabs = s.tabs.map((t) => ({ ...newTab(t.hash, t.title), scroll: t.scroll || 0 }));
        active = Math.min(s.active || 0, tabs.length - 1);
      }
    } catch {}
    if (!tabs.length) tabs = [newTab(location.hash || "#/feed")];
    // a aba ativa abre onde ela estava (o player não reabre sozinho)
    let h = cur().hash;
    if (h.startsWith("#/watch")) h = cur().back.at(-1) || "#/feed";
    cur().hash = h;
    if (location.hash !== h) { suppress = true; location.replace(h); }
    lastHash = h;
    pendingScroll = cur().scroll ? { hash: h, y: cur().scroll } : null;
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
    cur().hash = h;
    lastHash = h;
    render(); save();
  }
  function go(hash) { suppress = true; location.replace(hash); }

  function back() {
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

  function select(i) {
    if (i < 0 || i >= tabs.length || i === active) return;
    cur().scroll = document.getElementById("view").scrollTop;
    active = i;
    pendingScroll = { hash: cur().hash, y: cur().scroll };
    go(cur().hash);
    render(); save();
  }
  function open(hash = "#/feed", background = false) {
    cur().scroll = document.getElementById("view").scrollTop;
    tabs.splice(active + 1, 0, newTab(hash, ""));
    if (background) { render(); save(); window.toast?.("Aberto em nova aba"); return; }
    select(active + 1);
  }
  function close(i = active) {
    if (tabs.length === 1) return;
    tabs.splice(i, 1);
    if (i < active || active >= tabs.length) active = Math.max(0, active - (i <= active ? 1 : 0));
    if (active >= tabs.length) active = tabs.length - 1;
    pendingScroll = { hash: cur().hash, y: cur().scroll };
    go(cur().hash);
    render(); save();
  }
  function setTitle(title) {
    if (!title || !cur() || cur().title === title) return;
    cur().title = title; render(); save();
  }
  /** posição salva da aba — só vale se a rota for a mesma que a aba tinha */
  function takeScroll() { const s = pendingScroll; pendingScroll = null; return s && s.hash === (location.hash || "#/feed") ? s.y : 0; }

  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function render() {
    const box = document.getElementById("tabs");
    if (!box) return;
    document.body.classList.toggle("has-tabs", tabs.length > 1);
    box.innerHTML = tabs.length < 2 ? "" : tabs.map((t, i) =>
      `<div class="tab ${i === active ? "on" : ""}" data-tab="${i}" title="${esc(t.title)}"><span>${esc(t.title || "Nova aba")}</span><button class="tab-x" data-tabx="${i}" aria-label="Fechar aba">×</button></div>`).join("");
  }

  document.addEventListener("click", (e) => {
    const x = e.target.closest("[data-tabx]");
    if (x) { e.stopPropagation(); close(+x.dataset.tabx); return; }
    const t = e.target.closest("[data-tab]");
    if (t) select(+t.dataset.tab);
    if (e.target.closest("#tabAdd")) open();
  });
  document.addEventListener("auxclick", (e) => {   // clique do meio: aba fecha / link abre em nova aba
    if (e.button !== 1) return;
    const t = e.target.closest("[data-tab]");
    if (t) { e.preventDefault(); close(+t.dataset.tab); return; }
    const a = e.target.closest('a[href^="#/"]');
    if (a) { e.preventDefault(); open(a.getAttribute("href"), true); }
  });
  document.addEventListener("mousedown", (e) => { if (e.button === 1) e.preventDefault(); });   // sem o "autoscroll" do botão do meio
  // Ctrl+clique em link também abre em nova aba
  document.addEventListener("click", (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.button !== 0) return;
    const a = e.target.closest('a[href^="#/"]');
    if (a && !e.target.closest("[data-act]")) { e.preventDefault(); e.stopImmediatePropagation(); open(a.getAttribute("href"), true); }
  }, true);
  document.addEventListener("keydown", (e) => {
    if (!e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === "t") { e.preventDefault(); open(); }
    else if (k === "w") { e.preventDefault(); close(); }
    else if (k === "tab") { e.preventDefault(); select((active + (e.shiftKey ? -1 : 1) + tabs.length) % tabs.length); }
    else if (/^[1-9]$/.test(k)) { e.preventDefault(); select(k === "9" ? tabs.length - 1 : +k - 1); }
  }, true);
  window.addEventListener("beforeunload", () => { cur().scroll = document.getElementById("view").scrollTop; save(); });

  return { load, onHashChange, back, forward, open, close, select, setTitle, takeScroll, render };
})();
