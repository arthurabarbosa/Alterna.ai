// Login do YouTube. Caminho principal: janela de login do Google. Plano B: importar cookies do navegador.
const { BrowserWindow } = require("electron");
const path = require("path");

const PARTITION = "persist:foco";

// O Google recusa login em navegadores "embutidos" (como o do Electron) ao perceber que ele se diz Chrome
// mas não é o Chrome. A janela de login se apresenta como Firefox de forma consistente (cabeçalho,
// dicas de cliente e propriedades do navigator) — mesma técnica de apps como Ferdium/Rambox.
const FIREFOX_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0";
const loginContents = new Set();
/** troca o cabeçalho das requisições feitas pela janela de login */
function setupLoginHeaders(ses) {
  ses.webRequest.onBeforeSendHeaders((d, cb) => {
    if (!loginContents.has(d.webContentsId)) return cb({});
    const h = {};
    for (const [k, v] of Object.entries(d.requestHeaders)) if (!/^sec-ch-ua/i.test(k)) h[k] = v;
    h["User-Agent"] = FIREFOX_UA;
    cb({ requestHeaders: h });
  });
}

/** abre a janela de login; resolve true quando o YouTube passa a ter os cookies da conta */
function openLogin({ parent, ses, lang, shot, ytCookies }) {
  const L = (pt, en) => (lang === "en" ? en : pt);
  return new Promise((resolve) => {
    const w = new BrowserWindow({
      parent, modal: true, width: 480, height: 680, title: L("Entrar no YouTube", "Sign in to YouTube"), autoHideMenuBar: true,
      backgroundColor: "#ffffff",
      webPreferences: { partition: PARTITION, contextIsolation: true, sandbox: true, preload: path.join(__dirname, "login-preload.js") },
    });
    const id = w.webContents.id;
    loginContents.add(id);
    w.on("closed", () => loginContents.delete(id));
    w.webContents.setUserAgent(FIREFOX_UA);
    const url = "https://accounts.google.com/ServiceLogin?service=youtube&uilel=3&passive=true&hl=" + L("pt-BR", "en") +
      "&continue=" + encodeURIComponent(`https://www.youtube.com/signin?action_handle_signin=true&app=desktop&hl=${L("pt-BR", "en")}&next=%2F`);
    w.loadURL(url).catch((e) => console.error("login load", e.message));
    if (shot) w.webContents.on("did-finish-load", () => w.webContents.executeJavaScript(
      "JSON.stringify({ua:navigator.userAgent,uad:typeof navigator.userAgentData,vendor:navigator.vendor,chrome:typeof window.chrome})").then((r) => console.log("login env", r)));
    let done = false;
    const check = async () => {
      const c = await ytCookies();
      if (!done && (c.SAPISID || c["__Secure-3PAPISID"]) && /youtube\.com/.test(w.webContents.getURL())) {
        done = true; w.close(); resolve(true);
      }
    };
    w.webContents.on("did-navigate", check);
    w.webContents.on("did-navigate-in-page", check);
    w.on("closed", () => { if (!done) resolve(false); });
  });
}

/** lê cookies.txt (formato Netscape) ou JSON exportado por extensões de navegador; só YouTube/Google */
async function importCookies(ses, text) {
  let list = [];
  const t = (text || "").trim();
  if (t.startsWith("[")) {
    try { list = JSON.parse(t).map((c) => ({ domain: c.domain, path: c.path || "/", secure: !!c.secure, httpOnly: !!c.httpOnly, exp: c.expirationDate, name: c.name, value: c.value })); } catch {}
  } else {
    for (const line of t.split(/\r?\n/)) {
      const httpOnly = line.startsWith("#HttpOnly_");
      if (!line || (line.startsWith("#") && !httpOnly)) continue;
      const c = (httpOnly ? line.slice(10) : line).split("\t");
      if (c.length >= 7) list.push({ domain: c[0], path: c[2], secure: c[3] === "TRUE", httpOnly, exp: +c[4], name: c[5], value: c[6] });
    }
  }
  let n = 0;
  for (const c of list) {
    const host = (c.domain || "").replace(/^\./, "");
    if (!/(^|\.)(youtube\.com|google\.com(\.[a-z]{2})?)$/.test(host) || !c.name) continue;
    const hostOnly = c.name.startsWith("__Host-") || !c.domain.startsWith(".");
    await ses.cookies.set({
      url: `https://${host}${c.path || "/"}`, name: c.name, value: c.value, path: c.path || "/",
      ...(hostOnly ? {} : { domain: c.domain }), secure: c.secure || c.name.startsWith("__Secure-") || c.name.startsWith("__Host-"),
      httpOnly: c.httpOnly, ...(c.exp > 0 ? { expirationDate: c.exp } : {}),
    }).then(() => n++).catch(() => {});
  }
  return n;
}

module.exports = { PARTITION, setupLoginHeaders, openLogin, importCookies };
