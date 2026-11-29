"use strict";
/* Largura da barra lateral: arraste a borda direita. Abaixo de um limite ela recolhe e mostra só os ícones.
   Dois cliques na borda alternam entre recolhida e aberta. A escolha fica salva. */
(() => {
  const KEY = "sidebar.width";
  const MIN = 168, MAX = 360, DEFAULT = 212, SNAP = 120;   // abaixo de SNAP: recolhida
  const root = document.documentElement;

  function apply(width) {
    const mini = width < SNAP;
    document.body.classList.toggle("side-mini", mini);
    if (!mini) root.style.setProperty("--side-w", `${Math.min(MAX, Math.max(MIN, width))}px`);
    localStorage.setItem(KEY, String(mini ? 0 : width));
  }

  // nomes dos itens viram dica (tooltip), para a barra recolhida
  function addTooltips() {
    document.querySelectorAll(".side-scroll > a").forEach((a) => { if (!a.title) a.title = a.textContent.trim(); });
  }

  const handle = document.createElement("div");
  handle.className = "side-resize";
  handle.title = tr("Arraste para ajustar a largura");
  document.querySelector(".sidebar").append(handle);

  handle.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    handle.setPointerCapture(e.pointerId);
    document.body.classList.add("side-resizing");
    const move = (ev) => apply(ev.clientX);
    const up = () => {
      document.body.classList.remove("side-resizing");
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", up);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", up);
  });
  handle.addEventListener("dblclick", () => {
    apply(document.body.classList.contains("side-mini") ? DEFAULT : 0);
  });

  const saved = localStorage.getItem(KEY);
  apply(saved === null ? DEFAULT : +saved);
  addTooltips();
})();
