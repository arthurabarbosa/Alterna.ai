// Alterna.ai — processo principal do Electron: janela, login do YouTube, dados e API para a interface.
const { app, BrowserWindow, ipcMain, session, shell, nativeTheme, dialog, screen, Menu, clipboard } = require("electron");
const path = require("path");
const fs = require("fs");
const { Store } = require("./store");
const { YT } = require("./yt");
const { Engine } = require("./engine");
const { parseLink } = require("./links");
const { dataDir } = require("./datadir");

const PARTITION = "persist:foco";
const ROOT = path.join(__dirname, "..");
const SHOT = process.argv.includes("--shot");          // modo de teste: tira prints e fecha
// dados (canais, histórico, login) em %APPDATA%\Alterna.ai; FOCO_DATA aponta para uma pasta de teste
app.setPath("userData", process.env.FOCO_DATA || dataDir(app.getPath("appData")));
app.setName("Alterna.ai");

// Uma janela só: abrir de novo (ou clicar num link alterna://) entrega o link para a que já está aberta.
if (!app.requestSingleInstanceLock()) app.exit(0);
if (app.isPackaged) app.setAsDefaultProtocolClient("alterna");   // links do navegador → app
const linkArg = (argv) => argv.slice(1).find((a) => /^(alterna:|https?:\/\/)/i.test(a));
let pendingLink = linkArg(process.argv) || null, uiReady = false;
app.on("second-instance", (_e, argv) => {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show(); win.focus();
  const link = linkArg(argv);
  if (link) deliverLink(link);
});

/** link → { hash } ou { music } (resolve @canal); null se não for um link do YouTube */
async function resolveLink(text) {
  const r = parseLink(text);
  if (r?.handle) {
    try { return { hash: `#/channel?id=${await yt.resolveChannel(r.handle)}` }; } catch { return null; }
  }
  return r;
}
async function deliverLink(link) {
  if (!uiReady) { pendingLink = link; return; }
  const r = await resolveLink(link);
  if (r) send("open-link", r);
}

// User-Agent de Chrome "puro" (sem o token Electron): o Google aceita o login e o YouTube trata como navegador normal
const CHROME_UA = `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${process.versions.chrome} Safari/537.36`;
app.userAgentFallback = CHROME_UA;
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
app.commandLine.appendSwitch("disable-features", "MediaRouter,Translate");

// Aceleração de hardware: lida antes de o app iniciar (mudar exige reiniciar).
const EARLY = (() => {
  try { return JSON.parse(fs.readFileSync(path.join(app.getPath("userData"), "data.json"), "utf8")).settings || {}; } catch { return {}; }
})();
if (EARLY.gpu === false) {
  app.disableHardwareAcceleration();
} else {
  app.commandLine.appendSwitch("ignore-gpu-blocklist");        // usa a GPU mesmo em drivers que o Chromium trata com cautela
  app.commandLine.appendSwitch("enable-gpu-rasterization");    // desenha a interface na GPU
  app.commandLine.appendSwitch("enable-zero-copy");            // menos cópias de memória entre CPU e GPU
}

let win, store, yt, engine, ses;
const L = (pt, en) => (store?.settings.lang === "en" ? en : pt);

function send(ch, ...a) { if (win && !win.isDestroyed()) win.webContents.send(ch, ...a); }

async function ytCookies() {
  const list = await ses.cookies.get({ url: "https://www.youtube.com" });
  return Object.fromEntries(list.map((c) => [c.name, c.value]));
}

function createWindow() {
  const st = store.data.window || {};
  const area = screen.getPrimaryDisplay().workAreaSize;
  win = new BrowserWindow({
    width: st.width || Math.min(1480, area.width - 80), height: st.height || Math.min(940, area.height - 60),
    x: st.x, y: st.y, minWidth: 860, minHeight: 560,
    title: "Alterna.ai", show: false,
    titleBarStyle: "hidden",                 // sem barra do Windows: usamos os "semáforos" estilo macOS
    backgroundMaterial: "acrylic",           // fundo translúcido (Windows 11) atrás da barra lateral
    backgroundColor: "#00000000",
    icon: path.join(ROOT, "build", "icon.ico"),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      webviewTag: true, contextIsolation: true, nodeIntegration: false,
      spellcheck: false, backgroundThrottling: false,
    },
  });
  if (st.maximized && !SHOT) win.maximize();
  win.loadFile(path.join(ROOT, "ui", "index.html"));
  // em modo de teste a janela fica fora da tela (não atrapalha nem recebe cliques de verdade)
  win.once("ready-to-show", () => { if (!SHOT || process.env.FOCO_VISIBLE) return win.show(); win.unmaximize(); win.setBounds({ x: -6000, y: 0, width: 1508, height: 852 }); win.showInactive(); });
  const saveBounds = () => {
    if (win.isDestroyed() || SHOT) return;
    store.data.window = { ...(win.isMaximized() ? store.data.window : win.getNormalBounds()), maximized: win.isMaximized() };
    store.mark("data");
  };
  win.on("resize", saveBounds); win.on("move", saveBounds);
  for (const ev of ["maximize", "unmaximize", "enter-full-screen", "leave-full-screen"])
    win.on(ev, () => send("win-state", { maximized: win.isMaximized(), fullscreen: win.isFullScreen() }));
  win.on("focus", () => send("win-focus", true)); win.on("blur", () => send("win-focus", false));

  // links externos (target=_blank) vão para o navegador padrão
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: "deny" }; });

  // o <webview> do player: tecla Esc e controle de navegação
  win.webContents.on("did-attach-webview", (_e, guest) => {
    guest.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: "deny" }; });
    guest.on("before-input-event", (e, input) => {
      if (input.type === "keyDown" && input.key === "Escape" && !win.isFullScreen()) { e.preventDefault(); send("player-key", "Escape"); }
    });
  });
}

// ------------------------------------------------------------------ login
// O Google recusa login em navegadores "embutidos" (como o do Electron) ao perceber que ele se diz Chrome
// mas não é o Chrome. A janela de login se apresenta como Firefox de forma consistente (cabeçalho,
// dicas de cliente e propriedades do navigator) — mesma técnica de apps como Ferdium/Rambox.
const FIREFOX_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0";
const loginContents = new Set();
function setupLoginHeaders() {
  ses.webRequest.onBeforeSendHeaders((d, cb) => {
    if (!loginContents.has(d.webContentsId)) return cb({});
    const h = {};
    for (const [k, v] of Object.entries(d.requestHeaders)) if (!/^sec-ch-ua/i.test(k)) h[k] = v;
    h["User-Agent"] = FIREFOX_UA;
    cb({ requestHeaders: h });
  });
}

function openLogin() {
  return new Promise((resolve) => {
    const w = new BrowserWindow({
      parent: win, modal: true, width: 480, height: 680, title: L("Entrar no YouTube", "Sign in to YouTube"), autoHideMenuBar: true,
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
    if (SHOT) w.webContents.on("did-finish-load", () => w.webContents.executeJavaScript(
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

// ------------------------------------------------------------------ API (interface → processo principal)
const api = {
  feed: (a) => engine.feed(a),
  discover: async (a) => {
    const d = await engine.discover(a);
    return { ...d, items: engine.annotate(d.items), sections: d.sections.map((sec) => ({ ...sec, items: engine.annotate(sec.items) })) };
  },
  search: async ({ q, mode, filter }) => {
    let items = engine.baseFilter(await engine.searchRaw(q), false);
    if (filter && mode) { const ctx = engine.modeCtx(); items = items.filter((v) => engine.fitsMode(v, mode, ctx)); }
    return { items: engine.annotate(items) };
  },
  video: async ({ id, mode }) => {
    const { info, related } = await yt.video(id);
    store.cache.rel[id] = { t: Date.now(), items: related }; store.mark("cache");
    let rel = engine.baseFilter(related);
    if (mode) { const ctx = engine.modeCtx(); rel = rel.filter((v) => engine.fitsMode(v, mode, ctx)); }
    info.subscribed = !!store.data.channels[info.channelId];
    return { info, related: engine.annotate(rel) };
  },
  channel: async ({ id, force }) => {
    const c0 = store.cache.ch[id];
    if (!c0 || force || Date.now() - c0.t > 20 * 60e3) await engine.refreshChannel(id);
    const c = store.cache.ch[id] || { videos: [], info: { id } };
    const ch = store.data.channels[id];
    return { info: c.info, subscribed: !!ch, mode: ch?.mode || null, items: engine.annotate(engine.baseFilter(c.videos, false)) };
  },
  channels: () => {
    const list = Object.values(store.data.channels).map((ch) => {
      const c = store.cache.ch[ch.id];
      return { ...ch, resolved: engine.channelModes(ch), ratio: Math.round((c?.ratio || 0) * 100) / 100, loaded: !!c };
    }).sort((a, b) => (a.name || "").localeCompare(b.name || "", "pt"));
    return { channels: list, blocked: store.data.blocked, refreshing: engine.refreshing.size };
  },
  channelAdd: async ({ query, id, name, mode }) => {
    const cid = query ? await yt.resolveChannel(query) : id;
    store.data.channels[cid] ||= { id: cid, name: name || "", avatar: "", handle: "", mode: mode || "auto", added: Date.now() };
    store.mark("data");
    await engine.refreshChannel(cid);
    engine.discoverMem = {};
    return { ok: true, channel: store.data.channels[cid] };
  },
  channelMode: ({ id, mode }) => { store.data.channels[id].mode = mode; store.mark("data"); engine.discoverMem = {}; return { ok: true }; },
  channelRemove: ({ id }) => { delete store.data.channels[id]; store.mark("data"); engine.discoverMem = {}; return { ok: true }; },
  watch: (b) => {
    const h = store.data.history[b.id] || { pos: 0, dur: 0, done: false };
    for (const k of ["id", "title", "channel", "channelId", "length", "seconds"]) if (b[k]) h[k] = b[k];
    h.mode = b.mode || h.mode || "daily"; h.t = Date.now(); delete h.imported;
    store.data.history[b.id] = h;
    const keys = Object.keys(store.data.history);
    if (keys.length > 20000) keys.sort((a, b2) => store.data.history[a].t - store.data.history[b2].t).slice(0, 2000).forEach((k) => delete store.data.history[k]);
    store.mark("data");
    return { ok: true };
  },
  progress: ({ id, pos, dur, ended }) => {
    const h = store.data.history[id];
    if (h) {
      h.pos = Math.floor(pos || 0); h.dur = Math.floor(dur || 0);
      if (ended || (h.dur && h.pos / h.dur > 0.9)) { if (!h.done) delete engine.discoverMem[h.mode]; h.done = true; }
      store.mark("data");
    }
    return { ok: true };
  },
  history: ({ mode, all }) => {
    let items = Object.values(store.data.history).sort((a, b) => (b.t || 0) - (a.t || 0));
    if (mode && !all) items = items.filter((h) => h.mode === mode);
    return { items: engine.annotate(items.slice(0, 300)), total: Object.keys(store.data.history).length };
  },
  historyRemove: ({ id, all }) => { if (all) store.data.history = {}; else delete store.data.history[id]; store.mark("data"); engine.discoverMem = {}; return { ok: true }; },
  historyMode: ({ id, mode }) => { const h = store.data.history[id]; if (h) h.mode = mode; store.mark("data"); engine.discoverMem = {}; return { ok: true }; },
  later: () => ({ items: engine.annotate(store.data.later) }),

  // ---------------------------------------------------------------- playlists
  playlist: async ({ id, force }) => {
    let c = store.cache.pl[id];
    if (!c || force || Date.now() - c.t > 3600e3) {
      const p = await yt.playlist(id);
      c = store.cache.pl[id] = { t: Date.now(), ...p };
      const keys = Object.keys(store.cache.pl);
      if (keys.length > 80) keys.sort((a, b) => store.cache.pl[a].t - store.cache.pl[b].t).slice(0, 20).forEach((k) => delete store.cache.pl[k]);
      store.mark("cache");
    }
    const items = engine.annotate(c.videos);
    const stats = playlistStats(items);
    const saved = store.data.playlists[id];
    if (saved) { Object.assign(saved, { title: c.info.title, channel: c.info.channel, count: items.length, firstVideo: items[0]?.id || saved.firstVideo, ...stats }); store.mark("data"); }
    return { info: c.info, items, ...stats, saved: !!saved };
  },
  playlists: async () => {
    const saved = Object.values(store.data.playlists).sort((a, b) => (b.added || 0) - (a.added || 0));
    const account = store.data.account ? await engine.cached("feeds", "accpl", 30 * 60e3, () => yt.accountPlaylists()) : [];
    return { saved, account, loggedIn: !!store.data.account };
  },
  playlistSave: ({ id, title, channel, count, firstVideo }) => {
    if (store.data.playlists[id]) delete store.data.playlists[id];
    else store.data.playlists[id] = { id, title, channel, count, firstVideo, added: Date.now() };
    store.mark("data");
    return { saved: !!store.data.playlists[id] };
  },
  searchPlaylists: async ({ q }) => ({ items: await engine.cached("q", "pl:" + q.trim().toLowerCase(), 30 * 60e3, () => yt.searchPlaylists(q)) }),
  channelPlaylists: async ({ id }) => ({ items: await engine.cached("q", "cpl:" + id, 3600e3, () => yt.channelPlaylists(id)) }),

  // marcar/desmarcar como assistido (vale para feed, playlists e sugestões)
  setWatched: ({ id, done, item, mode }) => {
    let h = store.data.history[id];
    if (!h && !done) return { done: false };
    if (!h) h = store.data.history[id] = { id, title: item?.title || "", channel: item?.channel || "", channelId: item?.channelId || "", mode: mode || "daily", t: Date.now(), pos: 0, dur: 0, manual: true };
    const dur = h.dur || item?.seconds || 0;
    h.done = !!done;
    h.pos = done ? dur : 0;
    if (dur) h.dur = dur;
    store.mark("data");
    if (done) engine.forget(id);
    return { done: h.done };
  },
  laterToggle: (v) => {
    const on = !store.data.later.some((x) => x.id === v.id);
    store.data.later = on ? [pick(v, ["id", "title", "channel", "channelId", "length", "seconds", "views", "ago", "ts"]), ...store.data.later] : store.data.later.filter((x) => x.id !== v.id);
    store.mark("data");
    return { later: on };
  },
  hide: ({ id }) => {
    store.data.hidden[id] = Date.now(); store.mark("data");
    engine.forget(id);
    return { ok: true };
  },
  block: ({ channelId, name, unblock }) => {
    if (unblock) delete store.data.blocked[channelId]; else store.data.blocked[channelId] = name || "";
    store.mark("data"); engine.discoverMem = {}; return { ok: true };
  },
  settings: () => store.settings,
  settingsSave: (patch) => {
    Object.assign(store.settings, patch);
    if (patch.lang) applyLanguage();
    if (patch.theme) nativeTheme.themeSource = patch.theme;
    store.mark("data"); engine.discoverMem = {};
    return store.settings;
  },
  importData: ({ bytes }) => engine.importBlob(Buffer.from(bytes)),
  exportData: async () => {
    const r = await dialog.showSaveDialog(win, { defaultPath: "alterna-backup.json", filters: [{ name: "JSON", extensions: ["json"] }] });
    if (!r.canceled) fs.writeFileSync(r.filePath, JSON.stringify(store.data, null, 1));
    return { ok: !r.canceled };
  },
  open: ({ url }) => {
    if (/^https?:\/\//.test(url)) {
      // o "#alterna-skip" avisa o script do navegador para não mandar este link de volta ao app
      if (/^https:\/\/(www\.)?youtube\.com\//.test(url) && !url.includes("#")) url += "#alterna-skip";
      shell.openExternal(url);
    }
    return { ok: true };
  },

  // ---------------------------------------------------------------- links e retomada
  position: ({ id }) => {
    const h = store.data.history[id];
    if (!h || h.done || !(h.pos > 5) || (h.dur && h.pos > h.dur - 20)) return 0;
    return h.pos;
  },
  parseLink: ({ text }) => resolveLink(text),
  pendingLink: async () => {
    uiReady = true;
    const link = pendingLink; pendingLink = null;
    return link ? resolveLink(link) : null;
  },
  copy: ({ what }) => {
    const script = fs.readFileSync(path.join(ROOT, "browser", "alterna.user.js"), "utf8");
    const bookmarklet = "javascript:location.href='alterna://open?url='+encodeURIComponent(location.href)";
    clipboard.writeText(what === "bookmarklet" ? bookmarklet : script);
    return { ok: true };
  },
  account: () => ({ account: store.data.account }),
  login: async () => {
    // Cookies que sobraram de uma tentativa anterior faziam a janela de login fechar sozinha na hora.
    const old = await ytCookies();
    if (old.SAPISID || old["__Secure-3PAPISID"]) {
      yt.cfg = null;
      const r = await engine.syncAccount().catch(() => ({ ok: false }));
      if (r.ok) return r;                                       // a sessão salva ainda vale
      await ses.clearStorageData({ storages: ["cookies"] });    // não vale: começa um login limpo
      await setPlayerPrefs();
      yt.cfg = null;
    }
    const ok = await openLogin();
    if (!ok) return { ok: false };
    yt.cfg = null;
    return engine.syncAccount();
  },
  sync: () => engine.syncAccount(),
  // Plano B do login: cookies exportados do navegador (cookies.txt do formato Netscape, ou JSON)
  importCookies: async ({ text }) => {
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
    if (!n) throw new Error("Nenhum cookie do YouTube/Google encontrado no arquivo");
    yt.cfg = null;
    const r = await engine.syncAccount();
    if (!r.ok) throw new Error("Os cookies foram importados, mas o YouTube não reconheceu o login (exporte de novo com o YouTube aberto e logado)");
    return { cookies: n, ...r };
  },
  logout: async () => {
    await ses.clearStorageData({ origins: ["https://www.youtube.com", "https://accounts.google.com", "https://www.google.com"] });
    await ses.clearStorageData({ storages: ["cookies"] });
    yt.cfg = null; store.data.account = null; delete store.cache.feeds.home;
    engine.discoverMem = {}; store.mark("data", "cache");
    return { ok: true };
  },
  win: ({ action }) => {
    if (action === "close") win.close();
    else if (action === "minimize") win.minimize();
    else if (action === "zoom") win.isFullScreen() ? win.setFullScreen(false) : win.isMaximized() ? win.unmaximize() : win.maximize();
    else if (action === "fullscreen") win.setFullScreen(!win.isFullScreen());
    return { maximized: win.isMaximized(), fullscreen: win.isFullScreen() };
  },
  gpuStatus: () => {
    const st = app.getGPUFeatureStatus();
    const on = (k) => /^enabled/.test(st[k] || "");
    return { enabled: EARLY.gpu !== false, compositing: on("gpu_compositing"), raster: on("rasterization"), video: on("video_decode") };
  },
  relaunch: () => { store.flush(); app.relaunch(); app.exit(0); },
  info: () => ({
    playerPreload: "file:///" + path.join(__dirname, "player-preload.js").replace(/\\/g, "/"),
    musicPreload: "file:///" + path.join(__dirname, "music-preload.js").replace(/\\/g, "/"),
    partition: PARTITION, ua: CHROME_UA, platform: process.platform, shot: SHOT,
  }),
};
const pick = (o, ks) => Object.fromEntries(ks.map((k) => [k, o[k]]));

/** tempo total da playlist, quanto já foi assistido e qual o próximo vídeo não visto */
function playlistStats(items) {
  let total = 0, watched = 0, doneCount = 0, next = null;
  for (const v of items) {
    const sec = v.seconds || 0;
    total += sec;
    if (v.done) { watched += sec; doneCount++; continue; }
    if (v.dur && v.pos) watched += Math.min(1, v.pos / v.dur) * sec;
    if (!next) next = v.id;
  }
  return { total, watched: Math.round(watched), doneCount, next };
}

// o player (página do YouTube) pergunta se o bloqueador está ligado
const AB_LAYERS = (process.env.FOCO_AB || "prune,skip,net").split(",");   // (para testes)
ipcMain.on("adblock-enabled", (e) => { e.returnValue = store?.settings.adblock !== false ? AB_LAYERS : false; });

// 3ª camada do bloqueador: corta os servidores de anúncio/rastreio de anúncios na rede
const AD_URLS = [
  "*://*.doubleclick.net/*", "*://*.googlesyndication.com/*", "*://*.googleadservices.com/*",
  "*://*.google-analytics.com/*", "*://www.youtube.com/pagead/*", "*://www.youtube.com/api/stats/ads*",
  "*://www.youtube.com/get_midroll_info*", "*://www.youtube.com/youtubei/v1/player/ad_break*",
  "*://*.youtube.com/pcs/activeview*", "*://www.youtube.com/pagead/adview*",
];
function setupAdblock() {
  ses.webRequest.onBeforeRequest({ urls: AD_URLS }, (_d, cb) => cb({ cancel: store.settings.adblock !== false && AB_LAYERS.includes("net") }));
}

// idioma do YouTube (títulos traduzidos, contagens, player) acompanha o idioma do app
const hlTag = () => L("pt-BR", "en");
function setPlayerPrefs() {
  return ses.cookies.set({ url: "https://www.youtube.com", domain: ".youtube.com", name: "PREF", value: `f6=400&f7=100&hl=${hlTag()}&autoplay=false`,
    path: "/", secure: true, expirationDate: Date.now() / 1000 + 3.15e7 }).catch(() => {});
}
function applyLanguage() {
  yt.hl = store.settings.lang === "en" ? "en" : "pt";
  yt.cfg = null;
  ses.setUserAgent(CHROME_UA, `${hlTag()},${yt.hl};q=0.9,en;q=0.8`);
  setPlayerPrefs();
  for (const c of Object.values(store.cache.ch)) c.t = 0;   // mantém os vídeos, mas recarrega no idioma novo
  store.cache.rel = {}; store.cache.q = {}; store.cache.feeds = {}; store.cache.pl = {};
  engine.discoverMem = {};
  store.mark("cache");
}

ipcMain.handle("api", async (_e, name, arg) => {
  const fn = api[name];
  if (!fn) throw new Error(`rota desconhecida: ${name}`);
  return fn(arg || {});
});

// ------------------------------------------------------------------ inicialização
app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);   // sem o menu padrão do Electron (Ctrl+W fecharia a janela em vez da aba)
  store = new Store(app.getPath("userData"));
  for (const h of Object.values(store.data.history)) if (h.t && h.t < 1e11) h.t *= 1000;   // dados da versão anterior
  nativeTheme.themeSource = store.settings.theme || "system";
  ses = session.fromPartition(PARTITION);
  ses.setUserAgent(CHROME_UA, `${hlTag()},pt;q=0.9,en;q=0.8`);
  // modo cinema do YouTube + tema escuro na página do player
  await ses.cookies.set({ url: "https://www.youtube.com", domain: ".youtube.com", name: "wide", value: "1", path: "/", secure: true, expirationDate: Date.now() / 1000 + 3.15e7 }).catch(() => {});
  await setPlayerPrefs();
  setupAdblock();
  setupLoginHeaders();
  yt = new YT({ fetch: (u, o) => ses.fetch(u, o), cookies: ytCookies, ua: CHROME_UA }, store.settings.lang === "en" ? "en" : "pt");
  engine = new Engine(store, yt, (ev) => send(ev));
  createWindow();

  // ao abrir: atualiza canais, sincroniza a conta (se logado) e pré-calcula as recomendações
  setTimeout(async () => {
    engine.reclassify();   // aplica o classificador atual a canais e histórico importado
    engine.scheduleRefresh(Object.keys(store.data.channels));
    if (store.data.account && Date.now() - (store.data.account.syncedAt || 0) > 3 * 3600e3) {
      try { await engine.syncAccount(); send("account-updated"); } catch (e) { console.error("sync", e.message); }
    }
    for (const m of ["study", "daily"]) engine.discover({ mode: m }).catch(() => {});
  }, 300);

  if (SHOT) runShots();
});

app.on("window-all-closed", () => { store?.flush(); app.quit(); });
app.on("before-quit", () => store?.flush());

// ------------------------------------------------------------------ prints de teste (npm run shot)
async function runShots() {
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
