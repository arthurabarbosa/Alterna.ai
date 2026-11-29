"use strict";
/* Cliques, teclado e eventos vindos do processo principal. */

// ------------------------------------------------------------------ eventos
document.addEventListener("click", async (e) => {
  const t = e.target;
  const win = t.closest("[data-win]");
  if (win) return call("win", { action: win.dataset.win });
  const modeBtn = t.closest("[data-setmode]");
  if (modeBtn) return setMode(modeBtn.dataset.setmode);
  if (t.closest("[data-ext]")) { e.preventDefault(); return call("open", { url: t.closest("[data-ext]").href }); }
  if (t.closest("[data-seek]")) {
    e.preventDefault();
    const s = t.closest("[data-seek]").dataset.seek.split(":").map(Number).reduce((a, b) => a * 60 + b);
    guestCmd("seek", s); return;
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
        actEl.classList.toggle("on", r.done); actEl.title = r.done ? tr("Desmarcar assistido") : tr("Marcar como assistido");
        (cardEl || actEl.closest(".pl-row"))?.classList.toggle("done", r.done);
        if (P.plItems) { const it = P.plItems.find((x) => x.id === vv.id); if (it) it.done = r.done; }
        invalidate("feed"); invalidate("playlist"); invalidate("playlists"); invalidate("history");
        if (location.hash.startsWith("#/playlist?")) { memo.delete(`playlist:${parse().params.get("id")}`); route(); }
        toast(r.done ? tr("Marcado como assistido") : tr("Desmarcado"));
        break;
      }
      case "pl-save": {
        const d = memo.get(`playlist:${actEl.dataset.pl}`)?.data;
        const i = d?.info || {};
        const r = await call("playlistSave", { id: actEl.dataset.pl, title: i.title, channel: i.channel, count: d?.items.length, firstVideo: d?.items[0]?.id });
        actEl.innerHTML = r.saved ? `${IC.check}${tr("Salva")}` : `${IC.plus}${tr("Salvar")}`;
        invalidate("playlists"); toast(r.saved ? tr("Playlist salva em Playlists") : tr("Removida das salvas")); break;
      }
      case "pl-refresh": memo.delete(`playlist:${actEl.dataset.pl}`); await call("playlist", { id: actEl.dataset.pl, force: true }); route(); break;
      case "search-type": localStorage.setItem("searchType", actEl.dataset.v); route(); break;
      case "later": {
        const r = await call("laterToggle", v);
        v.later = r.later; actEl.classList.toggle("on", r.later); actEl.innerHTML = r.later ? IC.check : IC.clock;
        invalidate("later"); toast(r.later ? tr("Guardado em Ver depois") : tr("Removido de Ver depois")); break;
      }
      case "teach": {
        const to = MODE === "study" ? "daily" : "study";
        await call("profileTeach", { video: { title: v.title, channel: v.channel }, mode: to });
        SETTINGS = await call("settings"); memo.clear(); cardEl.remove();
        toast(to === "study" ? tr("Marcado como estudo") : tr("Marcado como lazer"));
        break;
      }
      case "hide":
        cardEl.style.transition = "opacity .2s, transform .2s"; cardEl.style.opacity = 0; cardEl.style.transform = "scale(.95)";
        setTimeout(() => cardEl.remove(), 200);
        await call("hide", { id }); invalidate("feed"); invalidate("discover"); toast(tr("Não vai aparecer de novo")); break;
      case "refresh-feed": memo.delete(`feed:${MODE}`); call("feed", { mode: MODE, force: true }).then(() => route()); toast(tr("Atualizando canais…")); break;
      case "refresh-discover": {
        const k = `discover:${MODE}`; memo.delete(k);
        view.innerHTML = page(tr("Para você"), "", `<span class="status"><span class="spin"></span>${tr("Buscando")}</span>`, skeleton());
        const d = await call("discover", { mode: MODE, force: true }); memo.set(k, { data: d, t: Date.now() }); route(); break;
      }
      case "search-filter": localStorage.setItem("searchFilter", localStorage.getItem("searchFilter") === "1" ? "0" : "1"); route(); break;
      case "hist-mode": localStorage.setItem("histAll", localStorage.getItem("histAll") === "1" ? "0" : "1"); route(); break;
      case "flip-mode": {
        const h = ITEMS.get(id); const m = h.mode === "study" ? "daily" : "study";
        await call("historyMode", { id, mode: m }); h.mode = m; actEl.className = `pill ${m}`; actEl.textContent = `${MODE_NAME[m]} ⇄`;
        invalidate("discover"); toast(tr("Movido para {m}", { m: MODE_NAME[m] })); break;
      }
      case "forget": await call("historyRemove", { id }); cardEl.remove(); invalidate("discover"); break;
      case "clear-history":
        if (await ask(tr("Limpar histórico?"), tr("As sugestões do Alterna.ai recomeçam do zero. Seu histórico no YouTube não é apagado."), tr("Limpar"), true)) {
          await call("historyRemove", { all: true }); memo.clear(); toast(tr("Histórico limpo")); route();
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
        actEl.textContent = tr("Inscrito"); actEl.dataset.act = "unsub"; actEl.classList.remove("primary");
        invalidate("feed"); invalidate("channel"); await loadSidebar(); toast(tr("Adicionado aos seus canais")); break;
      case "unsub":
        await call("channelRemove", { id: actEl.dataset.cid });
        invalidate("feed"); invalidate("channel"); memo.delete("channels"); await loadSidebar(); toast(tr("Canal removido"));
        if (!$("#player").hidden || location.hash.startsWith("#/channel?")) { actEl.textContent = tr("Inscrever-se"); actEl.dataset.act = "sub"; actEl.classList.add("primary"); } else route();
        break;
      case "block":
        if (await ask(tr("Bloquear canal?"), tr("Ele some de todas as sugestões e buscas."), tr("Bloquear"), true)) {
          await call("block", { channelId: actEl.dataset.cid, name: actEl.dataset.name }); memo.clear(); toast(tr("Canal bloqueado")); Tabs.back();
        }
        break;
      case "unblock": await call("block", { channelId: actEl.dataset.cid, unblock: true }); memo.clear(); route(); break;
      case "desc": { const d = $("#pDesc"); d.classList.toggle("open"); actEl.textContent = d.classList.contains("open") ? tr("Mostrar menos") : tr("Mostrar mais"); break; }
      case "reload": memo.clear(); route(); break;
      case "login": await doLogin(); break;
      case "account-menu": location.hash = "#/settings"; break;
      case "sync": {
        actEl.innerHTML = `<span class="spin"></span>${tr("Sincronizando")}`; const r = await call("sync");
        ACCOUNT = r.account || ACCOUNT; memo.clear(); toast(tr("Sincronizado: +{c} canais, +{h} vídeos", { c: r.channels || 0, h: r.history || 0 })); await loadSidebar(); route(); break;
      }
      case "logout":
        if (await ask(tr("Sair da conta?"), tr("O Alterna.ai continua com seus canais e histórico locais."), tr("Sair"))) {
          await call("logout"); ACCOUNT = null; memo.clear(); destroyWebview(); Music.reset(); renderSidebar(); route(); toast(tr("Você saiu da conta"));
        }
        break;
      case "export": await call("exportData"); break;
      case "copy-script": await call("copy", { what: "script" }); toast(tr("Script copiado")); break;
      case "copy-bookmarklet": await call("copy", { what: "bookmarklet" }); toast(tr("Endereço do favorito copiado")); break;
      case "topic-more": {
        const box = actEl.closest(".topic"), on = box.classList.toggle("open");
        actEl.textContent = on ? tr("Ver menos") : tr("Ver mais");
        const key = `${MODE}:${box.dataset.topic}`;
        const open = JSON.parse(sessionStorage.getItem("openTopics") || "[]").filter((k) => k !== key);
        sessionStorage.setItem("openTopics", JSON.stringify(on ? [...open, key] : open));
        break;
      }
      case "relaunch": await call("relaunch"); break;
      case "color": await setColor(actEl.dataset.m, actEl.dataset.c); break;
    }
  } catch (err) { toast(tr(err.message)); }
});

$("#themeBtn").onclick = () => {
  const order = ["system", "dark", "light"];
  const next = order[(order.indexOf(SETTINGS.theme || "system") + 1) % 3];
  SETTINGS.theme = next; renderThemeBtn(); setTheme(next);
};
$("#back").onclick = () => Tabs.back();
$("#fwd").onclick = () => Tabs.forward();
view.addEventListener("scroll", () => {
  content.classList.toggle("scrolled", view.scrollTop > 30);
  if (view.scrollTop < 400) content.style.setProperty("--scroll", view.scrollTop + "px");   // faixa atrás da barra de rolagem
}, { passive: true });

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
    if (e.key === "Escape") { e.preventDefault(); Tabs.minimizeVideo(); return; }
    if (k === "i") return togglePanel();
    if (k === "n") return playNext();
    if (k === " " || k === "k") { e.preventDefault(); return guestCmd("toggle"); }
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
    toast(tr("{n} adicionado", { n: r.channel.name || tr("Canal") })); inp.value = "";
    memo.clear(); await loadSidebar(); route();
  } catch (err) { toast(tr(err.message)); btn.textContent = tr("Adicionar"); }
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
    toast(tr("Importando login…"));
    try {
      const r = await call("importCookies", { text: await el.files[0].text() });
      ACCOUNT = r.account; memo.clear();
      toast(tr("Conectado como {n}: {c} canais e {h} vídeos", { n: r.account?.name || "YouTube", c: r.channels, h: r.history }));
      destroyWebview(); Music.reset();   // recarregam já logados
      await loadSidebar(); route();
    } catch (err) { toast(tr(err.message)); }
    el.value = "";
    return;
  }
  let patch = null;
  if (el.dataset.set) patch = { [el.dataset.set]: el.type === "checkbox" ? el.checked : (isNaN(+el.value) ? el.value : +el.value) };
  if (el.dataset.topics) patch = { topics: { ...SETTINGS.topics, [el.dataset.topics]: el.value.split("\n").map((s) => s.trim()).filter(Boolean) } };
  if ("terms" in el.dataset) patch = { studyTerms: el.value.split("\n").map((s) => s.trim()).filter(Boolean) };
  if (!patch) return;
  SETTINGS = await call("settingsSave", patch);
  if (patch.lang) return changeLanguage(patch.lang);
  memo.clear(); memo.set("settings", { data: SETTINGS, t: Date.now() });
  renderThemeBtn();
  smoothScroll.setEnabled(SETTINGS.smoothScroll !== false);
  if ("gpu" in patch) { showGpuStatus(); toast(tr("Reinicie o Alterna.ai para aplicar")); return; }
  toast(tr("Salvo"));
});
document.addEventListener("dragover", (e) => {
  const d = e.target.closest?.("#drop");
  if (d) { e.preventDefault(); d.classList.add("over"); }
  else if (e.dataTransfer.types.includes("text/uri-list") || e.dataTransfer.types.includes("text/plain")) e.preventDefault();
});
document.addEventListener("dragleave", (e) => e.target.closest?.("#drop")?.classList.remove("over"));
document.addEventListener("drop", (e) => {
  e.preventDefault();
  const d = e.target.closest?.("#drop");
  if (!d) { const link = e.dataTransfer.getData("text/uri-list") || e.dataTransfer.getData("text/plain"); if (link) openText(link.split("\n")[0]); return; }
  d.classList.remove("over");
  if (e.dataTransfer.files[0]) importFile(e.dataTransfer.files[0]);
});
