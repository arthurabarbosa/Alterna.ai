"use strict";
/* YouTube Music dentro do app. A página fica viva quando você muda de tela (a música continua)
   e um mini player na barra lateral controla a faixa. */
const Music = (() => {
  let wv = null, ready = false, state = {};
  const HOME = "https://music.youtube.com/";

  function ensure(url) {
    if (wv) { if (url) wv.loadURL(url).catch(() => {}); return; }
    wv = document.createElement("webview");
    wv.setAttribute("partition", INFO.partition);   // mesma sessão: já entra com a sua conta
    wv.setAttribute("preload", INFO.musicPreload);
    wv.setAttribute("useragent", INFO.ua);
    wv.setAttribute("src", url || HOME);
    wv.addEventListener("dom-ready", () => { ready = true; });
    wv.addEventListener("ipc-message", (e) => {
      if (e.channel === "track") { state = e.args[0]; renderMini(); }
    });
    document.getElementById("musicHost").appendChild(wv);
  }
  const cmd = (c) => { if (wv && ready) try { wv.send("cmd", c); } catch {} };

  function renderMini() {
    const el = document.getElementById("miniMusic");
    el.hidden = !state.title;
    if (!state.title) return;
    el.querySelector("img").src = state.cover || "";
    el.querySelector("b").textContent = state.title;
    el.querySelector("small").textContent = state.artist || "YouTube Music";
    el.classList.toggle("playing", !!state.playing);
  }
  document.getElementById("miniMusic").addEventListener("click", (e) => {
    const b = e.target.closest("[data-music]");
    if (b?.dataset.music === "close") return close();
    if (b) cmd(b.dataset.music); else location.hash = "#/music";
  });

  /** fecha de vez: para o som, descarta a página e esconde o mini player */
  function close() {
    wv?.remove(); wv = null; ready = false; state = {}; renderMini();
    if (location.hash.startsWith("#/music")) Tabs.back();
  }

  return {
    open: (url) => ensure(url),
    show(visible) { if (visible) ensure(); document.querySelector(".content").classList.toggle("music-on", visible); },
    pause: () => { if (state.playing) cmd("pause"); },
    reset: close,
  };
})();
