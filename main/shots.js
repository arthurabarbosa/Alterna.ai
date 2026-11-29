// Modo de teste (electron . --shot): abre a janela fora da tela, percorre rotas e salva um print de cada.
//   FOCO_ROUTES  rotas separadas por "|"; cada uma pode ter "@ms" de espera. Tipos:
//                #/rota · js:código · in:left|middle|right|ctrl|move:seletor CSS (clique de verdade)
//   FOCO_SHOTS   pasta dos prints · FOCO_DATA pasta de dados de teste (nunca os dados reais)
const { app, BrowserWindow } = require("electron");
const fs = require("fs");
const path = require("path");

async function runShots(win, store) {
  const out = process.env.FOCO_SHOTS || path.join(app.getPath("temp"), "foco-shots");
  fs.mkdirSync(out, { recursive: true });
  const routes = (process.env.FOCO_ROUTES || "#/feed").split("|");
  win.webContents.on("console-message", (e) => console.log("[ui]", e.level, e.message, e.sourceId?.split("/").pop(), e.lineNumber));
  await new Promise((r) => win.webContents.once("did-finish-load", r));
  for (const [i, r] of routes.entries()) {
    const [hash, wait] = r.split("@");
    if (hash.startsWith("in:")) {   // mouse de verdade: in:left|middle|right|ctrl|move:seletor CSS
      const [, kind, ...rest] = hash.split(":");
      const p = await win.webContents.executeJavaScript(`(() => { const r = document.querySelector(${JSON.stringify(rest.join(":"))})?.getBoundingClientRect(); return r ? { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + Math.min(r.height / 2, 40)) } : null; })()`);
      if (!p) console.log("[ui] sem elemento para", hash);
      else {
        const button = kind === "middle" || kind === "right" ? kind : "left", modifiers = kind === "ctrl" ? ["control"] : [];
        win.webContents.sendInputEvent({ type: "mouseMove", ...p });
        if (kind !== "move") for (const type of ["mouseDown", "mouseUp"]) win.webContents.sendInputEvent({ type, ...p, button, modifiers, clickCount: 1 });
      }
    } else if (hash.startsWith("js:")) await win.webContents.executeJavaScript(hash.slice(3)).catch((e) => console.error(e));
    else await win.webContents.executeJavaScript(`location.hash = ${JSON.stringify(hash)}`);
    await new Promise((res) => setTimeout(res, +(wait || 3500)));
    await win.webContents.capturePage().then((img) => fs.writeFileSync(path.join(out, `${i}.png`), img.toPNG())).catch((e) => console.log("[ui] sem print", e.message));
    for (const [j, w] of BrowserWindow.getAllWindows().filter((w) => w !== win).entries())
      fs.writeFileSync(path.join(out, `${i}-w${j}.png`), (await w.webContents.capturePage()).toPNG());
    console.log("shot", i, hash, BrowserWindow.getAllWindows().map((w) => `${w.getTitle()} <${w.webContents.getURL().slice(0, 80)}>`).join(" | "));
  }
  store.flush();
  app.quit();
}

module.exports = { runShots };
