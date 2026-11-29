// ==UserScript==
// @name         Abrir no Alterna.ai
// @name:en      Open in Alterna.ai
// @namespace    https://github.com/arthurabarbosa/Alterna.ai
// @version      1.0.0
// @description  Links do YouTube abertos no navegador vão para o app Alterna.ai.
// @description:en  Sends YouTube links opened in the browser to the Alterna.ai app.
// @match        https://www.youtube.com/*
// @match        https://youtube.com/*
// @run-at       document-start
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// ==/UserScript==
(function () {
  "use strict";
  const url = new URL(location.href);
  const pt = (navigator.language || "").toLowerCase().startsWith("pt");
  const auto = GM_getValue("auto", true);
  GM_registerMenuCommand(
    auto ? (pt ? "Desligar envio automático" : "Turn off automatic opening") : (pt ? "Ligar envio automático" : "Turn on automatic opening"),
    () => { GM_setValue("auto", !auto); location.reload(); },
  );

  // o próprio app abre links com "#alterna-skip" quando você quer ver no navegador
  if (url.hash.includes("alterna-skip")) sessionStorage.setItem("alternaSkip", "1");
  const skip = sessionStorage.getItem("alternaSkip") === "1";

  const isTarget = () => /^\/(watch|playlist|shorts\/|live\/)/.test(location.pathname);
  const open = () => {
    document.querySelectorAll("video").forEach((v) => v.pause());
    location.href = "alterna://open?url=" + encodeURIComponent(location.href.split("#")[0]);
  };

  // automático só quando o link veio de fora do YouTube (navegar dentro do site continua no navegador)
  const fromOutside = !/^https:\/\/(www\.|m\.)?youtube\.com\//.test(document.referrer);
  if (auto && !skip && fromOutside && isTarget()) {
    open();
    let tries = 0;
    const timer = setInterval(() => {
      document.querySelectorAll("video").forEach((v) => v.pause());
      if (++tries > 16) clearInterval(timer);
    }, 500);
  }

  // botão flutuante (também serve se o navegador bloquear a abertura automática)
  const addButton = () => {
    let b = document.getElementById("alterna-open");
    if (!b) {
      b = document.createElement("button");
      b.id = "alterna-open";
      b.textContent = pt ? "Abrir no Alterna.ai" : "Open in Alterna.ai";
      b.style.cssText = "position:fixed;right:20px;bottom:20px;z-index:99999;padding:10px 16px;border:0;border-radius:999px;" +
        "background:#fff;color:#111;font:600 13px system-ui;box-shadow:0 4px 16px rgba(0,0,0,.35);cursor:pointer";
      b.addEventListener("click", open);
      document.body.appendChild(b);
    }
    b.style.display = isTarget() ? "block" : "none";
  };
  document.addEventListener("DOMContentLoaded", addButton);
  document.addEventListener("yt-navigate-finish", addButton);
})();
