"use strict";
/* Cores dos modos e tema claro/escuro. */

// ------------------------------------------------------------------ cores e tema
const PALETTE = [["#12c4c9", "Aqua"], ["#0a84ff", "Azul"], ["#5e5ce6", "Índigo"], ["#bf5af2", "Roxo"], ["#ff375f", "Rosa"], ["#ff453a", "Vermelho"],
  ["#ff9f0a", "Laranja"], ["#ffd60a", "Amarelo"], ["#30d158", "Verde"], ["#63e6e2", "Menta"], ["#64d2ff", "Ciano"], ["#8e8e93", "Grafite"]];
function onColor(hex) {   // texto preto em cores claras (ex.: amarelo), branco no resto
  const n = parseInt(hex.slice(1), 16), [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45 ? "#000" : "#fff";
}
function applyColors() {
  const c = SETTINGS.colors || {};
  for (const m of ["study", "daily"]) {
    if (!c[m]) continue;
    document.documentElement.style.setProperty(`--${m}`, c[m]);
    document.documentElement.style.setProperty(`--on-${m}`, onColor(c[m]));
  }
}
const THEMES = { system: ["Automático", IC.auto], dark: ["Escuro", IC.moon], light: ["Claro", IC.sun] };
function renderThemeBtn() {
  const t = SETTINGS.theme || "system";
  const b = $("#themeBtn"); b.innerHTML = THEMES[t][1]; b.title = tr("Tema: {t} (clique para trocar)", { t: tr(THEMES[t][0]) });
}
async function setTheme(t) {
  SETTINGS = await call("settingsSave", { theme: t });
  memo.set("settings", { data: SETTINGS, t: Date.now() });
  renderThemeBtn();
  toast(tr("Tema {t}", { t: tr(THEMES[t][0]) }));
}
async function setColor(mode, color) {
  SETTINGS = await call("settingsSave", { colors: { ...(SETTINGS.colors || {}), [mode]: color } });
  memo.set("settings", { data: SETTINGS, t: Date.now() });
  applyColors();
  document.querySelectorAll(`.swatches[data-mode-color="${mode}"] .sw, .swatches[data-mode-color="${mode}"] .sw-custom`).forEach((el) =>
    el.classList.toggle("on", el.classList.contains("sw-custom") ? !PALETTE.some(([h]) => h === color) : el.dataset.c === color));
  const cus = document.querySelector(`.swatches[data-mode-color="${mode}"] .sw-custom`); if (cus) cus.style.setProperty("--c", color);
  const dot = document.querySelector(`.mode-dot[data-m="${mode}"]`); if (dot) dot.style.setProperty("--c", color);
}
function colorRow(mode) {
  const cur = (SETTINGS.colors || {})[mode] || (mode === "study" ? "#12c4c9" : "#ff9f0a");
  const custom = !PALETTE.some(([h]) => h === cur);
  return `<div class="frow"><span class="lbl"><span class="mode-dot" data-m="${mode}" style="--c:${cur}"></span>${MODE_NAME[mode]}</span>
    <div class="swatches" data-mode-color="${mode}">${PALETTE.map(([h, n]) => `<button class="sw ${h === cur ? "on" : ""}" data-act="color" data-m="${mode}" data-c="${h}" style="--c:${h}" title="${tr(n)}"></button>`).join("")}
    <label class="sw-custom ${custom ? "on" : ""}" style="--c:${cur}" title="${tr("Outra cor")}"><input type="color" data-color="${mode}" value="${cur}"></label></div></div>`;
}
