"use strict";
/* Rolagem suave para a roda do mouse (estilo macOS).
   Touchpads já mandam movimentos pequenos e contínuos: esses ficam com a rolagem nativa. */
window.smoothScroll = (() => {
  let enabled = true;
  const els = new Set();

  function attach(el) {
    if (els.has(el)) return;
    els.add(el);
    let target = null, raf = 0, last = 0, mine = -1;

    const stop = () => { if (raf) cancelAnimationFrame(raf); raf = 0; target = null; };
    el._stopSmooth = stop;

    function step(t) {
      const dt = Math.min(48, t - (last || t)) || 16.7;
      last = t;
      const cur = el.scrollTop, d = target - cur;
      if (Math.abs(d) < 1) { el.scrollTop = target; stop(); return; }
      // aproximação exponencial independente da taxa de quadros
      let move = d * (1 - Math.pow(0.8, dt / 16.7));
      if (Math.abs(move) < 1) move = Math.sign(d);
      el.scrollTop = cur + move;
      mine = el.scrollTop;
      raf = requestAnimationFrame(step);
    }

    el.addEventListener("wheel", (e) => {
      if (!enabled || e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const mouse = e.deltaMode === 1 || (Math.abs(e.deltaY) >= 50 && Number.isInteger(e.deltaY));
      if (!mouse) { stop(); return; }
      // deixa elementos internos que rolam (ex.: textarea) tratarem a própria rolagem
      const inner = e.target.closest?.("textarea, select");
      if (inner && inner !== el) return;
      const max = el.scrollHeight - el.clientHeight;
      if (max <= 0) return;
      e.preventDefault();
      const delta = (e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY) * 1.1;
      target = Math.max(0, Math.min(max, (target ?? el.scrollTop) + delta));
      if (!raf) { last = 0; raf = requestAnimationFrame(step); }
    }, { passive: false });

    // se a rolagem mudou por outro motivo (barra de rolagem, teclado, código), para a animação
    el.addEventListener("scroll", () => { if (raf && Math.abs(el.scrollTop - mine) > 2 && mine !== -1) stop(); }, { passive: true });
    el.addEventListener("mousedown", stop);
    el.addEventListener("keydown", stop);
  }

  return {
    attach,
    setEnabled(v) { enabled = !!v; if (!enabled) els.forEach((el) => el._stopSmooth?.()); },
  };
})();
