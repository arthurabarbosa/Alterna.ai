"use strict";
/* Meu perfil: o que a pessoa estuda e o que curte. Sugerido pelo histórico, sempre editável. */
(() => {
  let draft = null, note = "", busy = false, avoid = "";

  const examplesOf = (t) => (t.examples || []).slice(0, 2).map((e) => `<small title="${esc(e)}">${esc(e.split(" | ")[0])}</small>`).join("");
  const row = (t, i) => `<div class="frow prof-row"><span class="lbl"><b>${esc(t.name)}</b>${t.count ? `<em>${tr("{n} vídeos", { n: t.count })}</em>` : ""}${examplesOf(t)}</span>
      <button class="btn" data-prof="move" data-i="${i}">${t.mode === "study" ? tr("Mover para Standard") : tr("Mover para Focus")}</button>
      <button class="x" data-prof="del" data-i="${i}" title="${tr("Remover")}">${IC.x}</button></div>`;
  const column = (mode, title, hint) => `<div class="group-h">${title}</div><div class="group">
      ${draft.map((t, i) => (t.mode === mode ? row(t, i) : "")).join("")}
      <form class="frow" data-prof-add="${mode}"><input type="text" class="lbl" maxlength="60" placeholder="${hint}"><button class="btn">${tr("Adicionar")}</button></form></div>`;

  function draw() {
    if (parse().name !== "profile") return;
    view.innerHTML = page(tr("Meu perfil"), tr("Os temas abaixo decidem o que aparece em Focus e em Standard."), "", `
      <div class="group"><div class="frow"><span class="lbl">${tr("Sugerir pelo meu histórico")}<small>${note || tr("Analisado só neste computador. Nada muda até você salvar.")}</small></span>
        <button class="btn" data-prof="suggest" ${busy ? "disabled" : ""}>${busy ? tr("Analisando…") : tr("Sugerir")}</button></div></div>
      ${column("study", tr("O que você estuda"), tr("Ex.: ENEM, enfermagem, violão"))}
      ${column("daily", tr("O que você curte no tempo livre"), tr("Ex.: futebol, maquiagem, xadrez"))}
      <div class="group-h">${tr("Não quero ver")}</div><div class="group"><div class="frow"><input type="text" class="lbl" data-prof-avoid maxlength="300" value="${esc(avoid)}" placeholder="${tr("Palavras separadas por vírgula. Ex.: ENEM, react")}"></div></div>
      <div class="row"><button class="btn primary" data-prof="save" ${busy ? "disabled" : ""}>${tr("Está certo, salvar")}</button></div>`, true);
  }

  async function suggest() {
    busy = true; note = ""; draw();
    try {
      const r = await call("profileSuggest");
      draft = draft.filter((t) => (!t.auto && !t.examples?.length) || t.fixes || t.fixed?.length);   // refaz as sugestões; o que foi escrito à mão fica
      const have = new Set(draft.map((t) => t.name.toLowerCase()));
      const fresh = r.topics.filter((t) => !have.has(t.name.toLowerCase()));
      draft.push(...fresh);
      note = fresh.length ? tr("Confira os temas sugeridos, mova ou apague o que estiver errado.") : tr("Ainda não há histórico suficiente. Escreva os temas abaixo.");
    } catch (e) { note = esc(e.message); }
    busy = false; draw();
  }

  views.profile = () => {
    draft = (SETTINGS.profile?.topics || []).map((t) => ({ ...t }));
    note = ""; busy = false;
    avoid = (SETTINGS.profile?.avoid || []).join(", ");
    draw();
    if (!draft.length) suggest();
  };

  document.addEventListener("input", (e) => { if (e.target.matches?.("[data-prof-avoid]")) avoid = e.target.value; });

  document.addEventListener("submit", (e) => {
    const mode = e.target.dataset.profAdd;
    if (!mode) return;
    e.preventDefault();
    const name = e.target.querySelector("input").value.trim();
    if (name) { draft.push({ name, mode, examples: [] }); draw(); }
  });

  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-prof]");
    if (!b) return;
    e.preventDefault();
    const i = +b.dataset.i;
    if (b.dataset.prof === "move") { draft[i].mode = draft[i].mode === "study" ? "daily" : "study"; draw(); }
    if (b.dataset.prof === "del") { draft.splice(i, 1); draw(); }
    if (b.dataset.prof === "suggest") suggest();
    if (b.dataset.prof === "save") {
      // o que ficou digitado e não foi adicionado também vale
      document.querySelectorAll("[data-prof-add] input").forEach((input) => {
        const name = input.value.trim();
        if (name) draft.push({ name, mode: input.closest("form").dataset.profAdd, examples: [] });
      });
      busy = true; draw();
      try {
        await call("profileSave", { topics: draft, avoid: avoid.split(",") });
        SETTINGS = await call("settings");
        memo.clear();
        toast(tr("Perfil salvo"));
        location.hash = "#/feed";
      } catch (err) { busy = false; note = esc(err.message); draw(); }
    }
  });
})();
