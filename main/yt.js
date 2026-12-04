// Cliente da API interna do YouTube (InnerTube). Sem chave de API.
// Se você estiver logado (cookies da sessão do app), as chamadas vão autenticadas:
// recomendações, relacionados e histórico passam a ser os da SUA conta.
const crypto = require("crypto");

const ORIGIN = "https://www.youtube.com";
const FALLBACK_VERSION = "2.20261125.00.00";
const VIDEOS_TAB = "EgZ2aWRlb3PyBgQKAjoA";     // aba "Vídeos" (não tem Shorts)
const SEARCH_VIDEOS_ONLY = "EgIQAQ%3D%3D";

class YT {
  /** @param {{fetch: Function, cookies: () => Promise<Record<string,string>>, ua: string}} io */
  constructor(io, hl = "pt", gl = "BR") {
    this.io = io; this.hl = hl; this.gl = gl;
    this.cfg = null; this.cfgAt = 0; this.cfgFor = null;
  }

  async cookieHeader() {
    const c = await this.io.cookies();
    return { map: c, header: Object.entries(c).map(([k, v]) => `${k}=${v}`).join("; ") };
  }

  loggedIn(map) { return !!(map.SAPISID || map["__Secure-3PAPISID"]); }

  authHeader(map) {
    const ts = Math.floor(Date.now() / 1000);
    const h = (name, val) => val ? `${name} ${ts}_${crypto.createHash("sha1").update(`${ts} ${val} ${ORIGIN}`).digest("hex")}` : null;
    return [h("SAPISIDHASH", map.SAPISID || map["__Secure-3PAPISID"]),
      h("SAPISID1PHASH", map["__Secure-1PAPISID"]),
      h("SAPISID3PHASH", map["__Secure-3PAPISID"])].filter(Boolean).join(" ");
  }

  async request(path, { method = "GET", body, headers = {} } = {}) {
    const { map, header } = await this.cookieHeader();
    const h = {
      "User-Agent": this.io.ua,
      "Accept-Language": `${this.hl}-${this.gl},${this.hl};q=0.9`,
      Cookie: [header, "SOCS=CAI"].filter(Boolean).join("; "),
      ...headers,
    };
    if (this.loggedIn(map) && path.startsWith("/youtubei/")) {
      h.Authorization = this.authHeader(map);
      h["X-Origin"] = ORIGIN; h.Origin = ORIGIN; h["X-Goog-AuthUser"] = "0";
      if (this.cfg?.visitor) h["X-Goog-Visitor-Id"] = this.cfg.visitor;
      if (this.cfg?.pageId) h["X-Goog-PageId"] = this.cfg.pageId;
    }
    const r = await this.io.fetch(ORIGIN + path, { method, body, headers: h, credentials: "omit", redirect: "follow" });
    return r;
  }

  /** versão do cliente + dados da conta, lidos do HTML da home (cache de 6 h) */
  async config(force = false) {
    const { map } = await this.cookieHeader();
    const who = map.SAPISID || "anon";
    if (!force && this.cfg && this.cfgFor === who && Date.now() - this.cfgAt < 6 * 3600e3) return this.cfg;
    let cfg = { version: FALLBACK_VERSION, loggedIn: false };
    try {
      const html = await (await this.request("/")).text();
      const g = (re) => (html.match(re) || [])[1];
      cfg = {
        version: g(/"INNERTUBE_CLIENT_VERSION":"([^"]+)"/) || FALLBACK_VERSION,
        visitor: g(/"VISITOR_DATA":"([^"]+)"/),
        pageId: g(/"DELEGATED_SESSION_ID":"([^"]+)"/),
        loggedIn: g(/"LOGGED_IN":(true|false)/) === "true",
      };
    } catch {}
    this.cfg = cfg; this.cfgAt = Date.now(); this.cfgFor = who;
    return cfg;
  }

  async call(endpoint, payload) {
    const cfg = await this.config();
    const body = { ...payload, context: { client: { clientName: "WEB", clientVersion: cfg.version, hl: this.hl, gl: this.gl, ...(cfg.visitor ? { visitorData: cfg.visitor } : {}) }, user: {} } };
    const r = await this.request(`/youtubei/v1/${endpoint}?prettyPrint=false`, {
      method: "POST", body: JSON.stringify(body),
      headers: { "Content-Type": "application/json", "X-Youtube-Client-Name": "1", "X-Youtube-Client-Version": cfg.version },
    });
    if (!r.ok) throw new Error(`YouTube respondeu ${r.status} (${endpoint})`);
    return r.json();
  }

  // ------------------------------------------------------------------ público
  async account() {
    const cfg = await this.config(true);
    if (!cfg.loggedIn) return null;
    try {
      const r = await this.call("account/account_menu", {});
      const h = find(r, "activeAccountHeaderRenderer") || {};
      return {
        name: txt(h.accountName), handle: txt(h.channelHandle),
        avatar: h.accountPhoto?.thumbnails?.at(-1)?.url || "",
      };
    } catch { return { name: "Conta do YouTube", handle: "", avatar: "" }; }
  }

  async resolveChannel(text) {
    text = text.trim();
    const m = text.match(/(UC[\w-]{22})/);
    if (m) return m[1];
    let url = text.startsWith("@") ? `${ORIGIN}/${text}` : text.startsWith("http") ? text : !text.includes("/") ? `${ORIGIN}/@${text}` : "https://" + text.replace(/^\/+/, "");
    const r = await this.call("navigation/resolve_url", { url });
    const b = find(r, "browseEndpoint");
    if (b?.browseId?.startsWith("UC")) return b.browseId;
    throw new Error("Canal não encontrado");
  }

  async channel(id) {
    const r = await this.call("browse", { browseId: id, params: VIDEOS_TAB });
    const m = r.metadata?.channelMetadataRenderer || {};
    const info = {
      id, name: m.title || "", avatar: m.avatar?.thumbnails?.[0]?.url || "",
      handle: (m.vanityChannelUrl || "").split("/").pop(),
      about: `${m.description || ""} ${m.keywords || ""}`.slice(0, 1500),
    };
    const videos = extractVideos(r).map((v) => ({ ...v, channel: v.channel || info.name, channelId: id }));
    return { info, videos };
  }

  /** títulos originais (sem tradução automática) + datas exatas */
  async rss(id) {
    try {
      const r = await this.request(`/feeds/videos.xml?channel_id=${id}`);
      if (!r.ok) return {};
      const xml = await r.text(), out = {};
      for (const e of xml.split("<entry>").slice(1)) {
        const vid = e.match(/<yt:videoId>([^<]+)</)?.[1];
        const title = e.match(/<title>([^<]*)<\/title>/)?.[1];
        const pub = e.match(/<published>([^<]+)</)?.[1];
        if (vid && title != null && pub) out[vid] = [unescapeXml(title), Math.floor(Date.parse(pub) / 1000)];
      }
      return out;
    } catch { return {}; }
  }

  async search(q) { return extractVideos(await this.call("search", { query: q, params: SEARCH_VIDEOS_ONLY })); }

  async video(id) {
    const r = await this.call("next", { videoId: id });
    const res = r.contents?.twoColumnWatchNextResults || {};
    const prim = find(res, "videoPrimaryInfoRenderer") || {};
    const sec = find(res, "videoSecondaryInfoRenderer") || {};
    const owner = sec.owner?.videoOwnerRenderer || {};
    const info = {
      id, title: txt(prim.title), channel: txt(owner.title),
      channelId: find(owner.navigationEndpoint || {}, "browseEndpoint")?.browseId || "",
      avatar: owner.thumbnail?.thumbnails?.[0]?.url || "",
      subs: txt(owner.subscriberCountText), views: txt(find(prim.viewCount || {}, "viewCount")),
      date: txt(prim.dateText), description: sec.attributedDescription?.content || "",
    };
    return { info, related: extractVideos(res.secondaryResults || {}) };
  }

  /** feeds da conta: FEwhat_to_watch (home), FEhistory, FEsubscriptions */
  async feedPages(browseId, pages = 1) {
    let r = await this.call("browse", { browseId });
    let out = extractVideos(r);
    for (let i = 1; i < pages; i++) {
      const token = continuation(r);
      if (!token) break;
      r = await this.call("browse", { continuation: token });
      out = out.concat(extractVideos(r));
    }
    return dedupe(out);
  }

  // ------------------------------------------------------------------ playlists
  async playlist(id) {
    let r = await this.call("browse", { browseId: "VL" + id });
    const hdr = find(r, "pageHeaderViewModel") || {};
    const meta = r.metadata?.playlistMetadataRenderer || {};
    const texts = (hdr.metadata?.contentMetadataViewModel?.metadataRows || [])
      .flatMap((row) => (row.metadataParts || []).map((p) => p.text?.content || p.avatarStack?.avatarStackViewModel?.text?.content || ""))
      .filter(Boolean);
    const owner = (texts.find((t) => /^(por|by) /i.test(t)) || "").replace(/^(por|by) /i, "");
    const countText = texts.find((t) => /v[ií]deos?\b|videos?\b/i.test(t)) || "";
    let videos = extractVideos(r);
    for (let i = 0; i < 40; i++) {   // páginas seguintes (100 vídeos por página)
      const c = find(r, "continuationItemViewModel") || find(r, "continuationItemRenderer");
      const tok = c && JSON.stringify(c).match(/"token":"([^"]+)"/)?.[1];
      if (!tok) break;
      r = await this.call("browse", { continuation: tok });
      const more = extractVideos(r);
      if (!more.length) break;
      videos = videos.concat(more);
    }
    videos = dedupe(videos);
    return {
      info: { id, title: meta.title || txt(hdr.title?.dynamicTextViewModel?.text) || "Playlist", channel: owner,
        count: parseInt(countText.replace(/\D/g, "")) || videos.length, description: meta.description || "" },
      videos,
    };
  }
  async searchPlaylists(q) { return extractPlaylists(await this.call("search", { query: q, params: "EgIQAw%3D%3D" })); }
  async channelPlaylists(id) { return extractPlaylists(await this.call("browse", { browseId: id, params: "EglwbGF5bGlzdHPyBgQKAkIA" })); }
  async accountPlaylists() {
    let out = [];
    for (const b of ["FEplaylist_aggregation", "FElibrary"]) {
      try { out = extractPlaylists(await this.call("browse", { browseId: b })); } catch {}
      if (out.length) break;
    }
    return out;
  }

  /** canais em que a conta está inscrita */
  async subscriptions() {
    const out = new Map();
    const grab = (r) => {
      walk(r, (k, v) => {
        if (k === "channelRenderer" || k === "gridChannelRenderer") {
          if (v.channelId) out.set(v.channelId, { id: v.channelId, name: txt(v.title), avatar: fixUrl(v.thumbnail?.thumbnails?.at(-1)?.url) });
          return true;
        }
        if (k === "guideEntryRenderer") {
          const id = v.navigationEndpoint?.browseEndpoint?.browseId;
          if (id?.startsWith("UC")) out.set(id, { id, name: v.formattedTitle?.simpleText || txt(v.title) || "", avatar: fixUrl(v.thumbnail?.thumbnails?.at(-1)?.url) });
        }
      });
    };
    try {
      let r = await this.call("browse", { browseId: "FEchannels" });
      grab(r);
      for (let i = 0; i < 20; i++) {
        const token = continuation(r);
        if (!token) break;
        r = await this.call("browse", { continuation: token });
        grab(r);
      }
    } catch {}
    if (!out.size) { try { grab(await this.call("guide", {})); } catch {} }
    return [...out.values()];
  }
}

// ======================================================================== parsing
const SKIP = new Set(["shortsLockupViewModel", "reelItemRenderer", "reelShelfRenderer", "richShelfRenderer",
  "adSlotRenderer", "promotedSparklesWebRenderer", "engagementPanels", "playerOverlays", "topbar", "header",
  "statementBannerRenderer", "brandVideoShelfRenderer"]);

function walk(o, fn) {
  if (Array.isArray(o)) { for (const v of o) walk(v, fn); return; }
  if (!o || typeof o !== "object") return;
  for (const [k, v] of Object.entries(o)) {
    if (SKIP.has(k)) continue;
    if (fn(k, v) === true) continue;
    walk(v, fn);
  }
}

function extractVideos(root, now = Date.now() / 1000) {
  const out = [], seen = new Set();
  walk(root, (k, v) => {
    let item;
    // playlistVideoRenderer: formato das playlists que são da própria conta (as editáveis)
    if (k === "videoRenderer" || k === "compactVideoRenderer" || k === "gridVideoRenderer" || k === "playlistVideoRenderer") item = parseVideoRenderer(v, now);
    else if (k === "lockupViewModel") item = parseLockup(v, now);
    else return;
    if (item && !seen.has(item.id)) { seen.add(item.id); out.push(item); }
    return true;
  });
  return out;
}

function extractPlaylists(root) {
  const out = [], seen = new Set();
  const push = (p) => { if (p && p.id && !seen.has(p.id) && !/^(RD|UU|LL|WL)/.test(p.id)) { seen.add(p.id); out.push(p); } };
  walk(root, (k, v) => {
    if (k === "lockupViewModel") {
      if (!/PLAYLIST|PODCAST/.test(v.contentType || "")) return;
      const raw = JSON.stringify(v);
      const md = v.metadata?.lockupMetadataViewModel || {};
      const row = md.metadata?.contentMetadataViewModel?.metadataRows?.[0]?.metadataParts || [];
      const badge = raw.match(/"text":"([\d.,]+\s*(?:v[ií]deos?|videos?|aulas?|epis[oó]dios?|episodes?))"/i)?.[1] || "";
      const by = row[0]?.text?.content || "";
      push({
        id: v.contentId, title: md.title?.content || "", channel: /^(playlist|podcast|curso|course|mix)$/i.test(by) ? "" : by,
        count: parseInt(badge.replace(/\D/g, "")) || 0, countText: badge,
        thumb: raw.match(/"url":"(https:\/\/i\.ytimg\.com\/[^"]+)"/)?.[1] || "",
        firstVideo: raw.match(/"watchEndpoint":\{"videoId":"([\w-]{11})"/)?.[1] || "",
      });
      return true;
    }
    if (k === "gridPlaylistRenderer" || k === "playlistRenderer") {
      const count = txt(v.videoCountShortText) || txt(v.videoCountText) || String(v.videoCount || "");
      push({
        id: v.playlistId, title: txt(v.title), channel: txt(v.shortBylineText) || txt(v.longBylineText),
        count: parseInt(count.replace(/\D/g, "")) || 0, countText: count,
        thumb: (v.thumbnail?.thumbnails || v.thumbnails?.[0]?.thumbnails || []).at(-1)?.url || "",
        firstVideo: find(v.navigationEndpoint || {}, "videoId") || "",
      });
      return true;
    }
  });
  return out;
}

function parseVideoRenderer(v, now) {
  if (!v.videoId) return null;
  const nav = JSON.stringify(v.navigationEndpoint || {});
  if (nav.includes("reelWatchEndpoint") || nav.includes("/shorts/")) return null;
  const owner = v.ownerText || v.shortBylineText || v.longBylineText || {};
  const length = txt(v.lengthText);
  const badges = JSON.stringify(v.badges || []) + JSON.stringify(v.thumbnailOverlays || []);
  const pct = find(v.thumbnailOverlays || [], "percentDurationWatched");
  return item(v.videoId, txt(v.title), txt(owner), find(owner, "browseEndpoint")?.browseId || "", length,
    txt(v.shortViewCountText) || txt(v.viewCountText), txt(v.publishedTimeText), now,
    { live: /LIVE/.test(badges) && !length, upcoming: !!v.upcomingEventData, watchedPct: pct });
}

function parseLockup(lk, now) {
  if (lk.contentType !== "LOCKUP_CONTENT_TYPE_VIDEO") return null;
  const raw = JSON.stringify(lk);
  if (raw.includes("reelWatchEndpoint") || raw.includes('"/shorts/')) return null;
  const md = lk.metadata?.lockupMetadataViewModel || {};
  const rows = md.metadata?.contentMetadataViewModel?.metadataRows || [];
  let channel = "", views = "", ago = "";
  for (const row of rows) for (const p of row.metadataParts || []) {
    const t = (p.text?.content || "").trim();
    const label = (p.accessibilityLabel || t).toLowerCase();
    if (!t) continue;
    if (/visualiza|view|assistindo|watching/.test(label)) views ||= t;
    else if (/^(há|transmitido|streamed|estreia|premiere)/.test(label) || label.endsWith("ago")) ago ||= t;
    else if (!channel && !views) channel = t;
  }
  let length = "", live = false;
  for (const m of raw.matchAll(/"thumbnailBadgeViewModel":\{"text":"([^"]*)"[^}]*?"badgeStyle":"([A-Z_]+)"/g)) {
    if (/^\d+(:\d+)+$/.test(m[1])) length = m[1];
    else if (m[2].includes("LIVE")) live = true;
  }
  const pct = raw.match(/"startPercent":(\d+)/)?.[1];
  const cid = raw.match(/"browseId":"(UC[\w-]{22})"/)?.[1] || "";
  return item(lk.contentId, md.title?.content || "", channel, cid, length, views, ago, now,
    { live, upcoming: raw.includes("UPCOMING") && !length, watchedPct: pct ? +pct : undefined });
}

function item(id, title, channel, channelId, length, views, ago, now, extra) {
  return { id, title, channel, channelId, length, seconds: parseDuration(length), views, ago,
    ts: ago ? Math.floor(now - parseAgo(ago)) : 0, live: !!extra.live, upcoming: !!extra.upcoming,
    ...(extra.watchedPct != null ? { watchedPct: extra.watchedPct } : {}) };
}

function parseDuration(s) {
  if (!s || !/^\d+(:\d+)+$/.test(s)) return 0;
  return s.split(":").reduce((a, b) => a * 60 + +b, 0);
}

// sem \b: no "mês" o JS trata o "ê" como fim de palavra e leria "m" (minuto)
const UNITS = [[/^(m[eê]s|meses|months?)/, 2592000], [/^(seg|sec|s$)/, 1], [/^(min|m$)/, 60], [/^(hora|hour|hr|h$)/, 3600],
  [/^(dia|day|d$)/, 86400], [/^(sem|week|wk|w$)/, 604800], [/^(ano|year|yr|a$|y$)/, 31536000]];
function parseAgo(text) {
  const m = (text || "").toLowerCase().replace(/ /g, " ").match(/(\d+)\s*([a-zêç]+)/);
  if (!m) return 0;
  const u = UNITS.find(([re]) => re.test(m[2]));
  return u ? +m[1] * u[1] : 0;
}

function txt(o) {
  if (!o) return "";
  if (typeof o === "string") return o;
  if (o.simpleText) return o.simpleText;
  if (o.runs) return o.runs.map((r) => r.text || "").join("");
  if (o.content) return o.content;
  return "";
}
function find(o, key) {
  if (Array.isArray(o)) { for (const v of o) { const r = find(v, key); if (r !== undefined) return r; } return undefined; }
  if (!o || typeof o !== "object") return undefined;
  if (key in o) return o[key];
  for (const v of Object.values(o)) { const r = find(v, key); if (r !== undefined) return r; }
  return undefined;
}
function continuation(r) {
  let tok = null;
  walk(r, (k, v) => { if (!tok && k === "continuationCommand" && v.token) { tok = v.token; return true; } });
  return tok;
}
const dedupe = (arr) => { const s = new Set(); return arr.filter((v) => !s.has(v.id) && s.add(v.id)); };
const fixUrl = (u) => (u && u.startsWith("//") ? "https:" + u : u || "");
const unescapeXml = (s) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");

module.exports = { YT, extractVideos, extractPlaylists, parseAgo };
