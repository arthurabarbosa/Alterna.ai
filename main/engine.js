// Regras do app: feeds por modo, recomendações, histórico, sincronização com a conta.
const zlibSync = require("zlib");
const classify = require("./classify");
const topics = require("./topics");

const CHANNEL_TTL = 20 * 60e3, RELATED_TTL = 12 * 3600e3, SEARCH_TTL = 30 * 60e3, DISCOVER_TTL = 15 * 60e3, HOME_TTL = 30 * 60e3;
const MODES = ["study", "daily"];
const now = () => Date.now();

class Engine {
  constructor(store, yt, notify) {
    this.s = store; this.yt = yt; this.notify = notify || (() => {});
    this.refreshing = new Set(); this.queue = []; this.active = 0;
    this.discoverMem = {};
  }
  get d() { return this.s.data; }
  get c() { return this.s.cache; }
  get st() { return this.s.settings; }

  // ------------------------------------------------------------ canais
  channelModes(ch) {
    const m = ch.mode || "auto";
    if (m === "both") return MODES;
    if (MODES.includes(m)) return [m];
    const c = this.c.ch[ch.id];
    if (!c) return [];
    return [c.ratio >= 0.3 ? "study" : "daily"];
  }

  /** Pontos que o CANAL soma à nota de "programação" de um vídeo (ver classify.js). */
  modeCtx() {
    const bonus = new Map();
    for (const ch of Object.values(this.d.channels)) {
      const m = ch.mode || "auto";
      if (m === "study" || m === "both") bonus.set(ch.id, 2);
      else if (m === "daily") bonus.set(ch.id, -3);
      else {
        const r = this.c.ch[ch.id]?.ratio || 0;
        bonus.set(ch.id, r >= 0.5 ? 2 : r >= 0.3 ? 1 : 0);
      }
    }
    // canais que você assiste bastante no modo Estudo (dentro do app) ganham +1
    const n = {};
    for (const h of Object.values(this.d.history)) if (h.mode === "study" && !h.imported && !h.source && h.channelId) n[h.channelId] = (n[h.channelId] || 0) + 1;
    for (const [c, k] of Object.entries(n)) if (k >= 3) bonus.set(c, Math.min(2, (bonus.get(c) || 0) + 1));
    return { bonus, extra: this.st.studyTerms || [] };
  }

  /** Nota final: título + canal. Estudo = 2 ou mais. */
  studyScore(v, ctx = this.modeCtx()) {
    return classify.score(v.title, ctx.extra) + (ctx.bonus.get(v.channelId) || 0);
  }

  /** Recalcula canais e histórico importado com o classificador atual. */
  reclassify() {
    for (const c of Object.values(this.c.ch)) if (c.videos) c.ratio = this.score(c.info || {}, c.videos);
    const ctx = this.modeCtx();
    for (const h of Object.values(this.d.history))
      if (h.imported || h.source === "account") h.mode = this.studyScore(h, ctx) >= 2 ? "study" : "daily";
    this.discoverMem = {};
    this.s.mark("data", "cache");
  }

  score(info, videos) {
    let r = classify.programmingRatio(videos.map((v) => v.title));
    if (classify.isProgramming(info.about || "")) r += 0.25;
    return Math.min(1, r);
  }

  async refreshChannel(id) {
    try {
      const [{ info, videos }, orig] = await Promise.all([this.yt.channel(id), this.yt.rss(id)]);
      const prev = Object.fromEntries((this.c.ch[id]?.videos || []).map((v) => [v.id, v.ts]));
      for (const v of videos) {
        if (orig[v.id]) { if (this.st.originalTitles) v.title = orig[v.id][0]; v.ts = orig[v.id][1]; }
        else if (prev[v.id]) v.ts = Math.min(v.ts, prev[v.id]);
      }
      this.c.ch[id] = { t: now(), info, videos, ratio: this.score(info, videos) };
      const ch = this.d.channels[id];
      if (ch) { for (const k of ["name", "avatar", "handle"]) if (info[k]) ch[k] = info[k]; this.s.mark("data"); }
      this.s.mark("cache");
    } catch (e) { console.error("canal", id, e.message); }
  }

  scheduleRefresh(ids, force = false) {
    for (const id of ids) {
      const c = this.c.ch[id];
      if (!force && c && now() - c.t < CHANNEL_TTL) continue;
      if (this.refreshing.has(id)) continue;
      this.refreshing.add(id); this.queue.push(id);
    }
    this.pump();
  }
  pump() {
    while (this.active < 10 && this.queue.length) {
      const id = this.queue.shift(); this.active++;
      this.refreshChannel(id).finally(() => {
        this.active--; this.refreshing.delete(id); this.pump();
        if (!this.refreshing.size) this.notify("channels-updated");
      });
    }
  }

  // ------------------------------------------------------------ filtros
  watchedIds() { return new Set(Object.values(this.d.history).filter((h) => h.done).map((h) => h.id)); }

  annotate(items) {
    const later = new Set(this.d.later.map((x) => x.id));
    return items.map((v) => {
      const h = this.d.history[v.id];
      const o = { ...v, later: later.has(v.id) };
      if (h) Object.assign(o, { pos: h.pos || 0, dur: h.dur || 0, done: !!h.done });
      else if (v.watchedPct) Object.assign(o, { pos: v.watchedPct, dur: 100, done: v.watchedPct >= 90 });
      return o;
    });
  }

  baseFilter(items, hideWatched = this.st.hideWatched) {
    const done = hideWatched ? this.watchedIds() : new Set();
    const min = +this.st.minSeconds || 0;
    return items.filter((v) => {
      if (this.d.hidden[v.id] || this.d.blocked[v.channelId]) return false;
      if (hideWatched && (done.has(v.id) || v.watchedPct >= 90)) return false;
      if (/#shorts?\b/i.test(v.title)) return false;
      if (v.seconds && v.seconds < min) return false;
      if (!v.seconds && !v.live && !v.upcoming) return false;   // sem duração = Short/clip
      return true;
    });
  }

  fitsMode(v, mode, ctx = this.modeCtx()) {
    const s = this.studyScore(v, ctx);
    if (mode === "study") return s >= (this.st.studyStrict === false ? 1 : 2);
    return s < 2;
  }

  // ------------------------------------------------------------ feeds
  feed({ mode, force }) {
    this.scheduleRefresh(Object.keys(this.d.channels), !!force);
    let items = [];
    for (const ch of Object.values(this.d.channels))
      if (this.channelModes(ch).includes(mode)) {
        let vids = this.c.ch[ch.id]?.videos || [];
        // canal "auto" no Estudo: tira o que é claramente jogo/esporte/review (ex.: review de mouse)
        if (mode === "study" && (ch.mode || "auto") === "auto") vids = vids.filter((v) => !classify.isClearlyOther(v.title));
        items.push(...vids);
      }
    items = this.baseFilter(items).sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 400);
    return { items: this.annotate(items), refreshing: this.refreshing.size, channels: Object.keys(this.d.channels).length };
  }

  async cached(bucket, key, ttl, fn) {
    const c = this.c[bucket][key];
    if (c && now() - c.t < ttl) return c.items;
    try {
      const items = await fn();
      this.c[bucket][key] = { t: now(), items };
      const keys = Object.keys(this.c[bucket]);
      if (keys.length > 600) keys.sort((a, b) => this.c[bucket][a].t - this.c[bucket][b].t).slice(0, 200).forEach((k) => delete this.c[bucket][k]);
      this.s.mark("cache");
      return items;
    } catch (e) { return c ? c.items : []; }
  }
  related(id) { return this.cached("rel", id, RELATED_TTL, async () => (await this.yt.video(id)).related); }
  searchRaw(q) { return this.cached("q", q.trim().toLowerCase(), SEARCH_TTL, () => this.yt.search(q)); }
  home() { return this.d.account && this.st.useAccountHome ? this.cached("feeds", "home", HOME_TTL, () => this.yt.feedPages("FEwhat_to_watch", 3)) : Promise.resolve([]); }

  // ------------------------------------------------------------ interesses
  /** assunto dominante de um canal (35% ou mais dos vídeos recentes), para títulos sem palavra-chave */
  channelTopics(mode) {
    const out = new Map();
    for (const [id, c] of Object.entries(this.c.ch)) {
      if (!c.videos?.length) continue;
      const n = {};
      for (const v of c.videos) for (const k of topics.match(v.title, mode)) n[k] = (n[k] || 0) + 1;
      const best = Object.entries(n).sort((a, b) => b[1] - a[1])[0];
      if (best && best[1] >= 3 && best[1] / c.videos.length >= 0.35) out.set(id, best[0]);
    }
    return out;
  }
  keysOf(v, mode, chTopics) {
    const keys = topics.match(v.title, mode);
    if (keys.length) return keys;
    const k = chTopics.get(v.channelId);
    return k ? [k] : [];
  }

  /** quanto você usa cada assunto: histórico recente pesa mais; o que você viu no app pesa mais que o importado */
  interests(mode, hist, chTopics, subs) {
    const map = new Map();
    const get = (k) => map.get(k) || map.set(k, { key: k, score: 0, seeds: [] }).get(k);
    for (const h of hist.slice(0, 600)) {
      const ageDays = Math.max(0, (now() - (h.t || 0)) / 86400e3);
      const w = Math.max(0.15, 0.5 ** (ageDays / 45)) * (h.imported || h.source ? 0.6 : 1) + (h.done && !h.imported ? 0.2 : 0);
      for (const k of this.keysOf(h, mode, chTopics)) {
        const it = get(k);
        it.score += w;
        if (it.seeds.length < 3) it.seeds.push(h.id);
      }
    }
    for (const id of subs) { const k = chTopics.get(id); if (k) get(k).score += 0.35; }
    return [...map.values()].filter((i) => i.seeds.length >= 2 || i.score >= 1.6).sort((a, b) => b.score - a.score);
  }

  // ------------------------------------------------------------ para você
  async discover({ mode, force }) {
    const mem = this.discoverMem[mode];
    if (mem && !force && now() - mem.t < DISCOVER_TTL) return mem.data;
    if (force) { delete this.c.feeds.home; }
    const ctx = this.modeCtx();
    // sementes: vídeos do histórico deste modo que realmente combinam com ele (evita "porque você viu" errado)
    const hist = Object.values(this.d.history).filter((h) => h.mode === mode && this.fitsMode(h, mode, ctx)).sort((a, b) => (b.t || 0) - (a.t || 0));
    const seeds = hist.slice(0, 14).map((h) => h.id);
    const older = hist.slice(14, 250).map((h) => h.id);
    for (let i = 0; i < 6 && older.length; i++) seeds.push(older.splice(Math.floor(Math.random() * older.length), 1)[0]);
    const myTopics = (this.st.topics?.[mode] || []).filter((t) => t.trim());
    const en = this.st.lang === "en";

    const subs = new Set(Object.values(this.d.channels).filter((ch) => this.channelModes(ch).includes(mode)).map((c) => c.id));
    const chTopics = this.channelTopics(mode);
    const top = this.interests(mode, hist, chTopics, subs).slice(0, 4);

    // poucos assuntos reconhecidos: completa com os canais que você mais assiste
    const byCh = {};
    for (const h of hist.slice(0, 300)) if (h.channelId) (byCh[h.channelId] ||= []).push(h);
    const favChannels = Object.entries(byCh).filter(([, l]) => l.length >= 2).sort((a, b) => b[1].length - a[1].length)
      .slice(0, Math.max(0, 4 - top.length)).map(([id, l]) => ({ key: "ch:" + id, channelId: id, name: l.find((h) => h.channel)?.channel || this.d.channels[id]?.name || "", seeds: l.slice(0, 3).map((h) => h.id) }))
      .filter((c) => c.name);

    const blocks = [...top, ...favChannels];
    const blockSeeds = blocks.flatMap((b) => b.seeds);
    const allSeeds = [...new Set([...seeds, ...blockSeeds])];

    const [relLists, searchLists, myLists, home] = await Promise.all([
      Promise.all(allSeeds.map((id) => this.related(id))),
      Promise.all(top.map((i) => this.searchRaw(en ? topics.BY_KEY[i.key].qen : topics.BY_KEY[i.key].qpt))),
      Promise.all(myTopics.map((t) => this.searchRaw(t))),
      this.home(),
    ]);
    const rel = Object.fromEntries(allSeeds.map((id, i) => [id, relLists[i]]));
    const subVideos = [];
    for (const id of subs) subVideos.push(...(this.c.ch[id]?.videos || []).slice(0, 8));

    const histIds = new Set(Object.keys(this.d.history));
    const familiar = {};
    for (const h of hist.slice(0, 300)) if (h.channelId) familiar[h.channelId] = (familiar[h.channelId] || 0) + 1;
    const bonus = (v) => Math.min(0.4, 0.08 * (familiar[v.channelId] || 0)) + (subs.has(v.channelId) ? 0.2 : 0) +
      (v.ts && now() / 1000 - v.ts < 45 * 86400 ? 0.15 : 0);
    const usable = (v) => !histIds.has(v.id) && this.fitsMode(v, mode, ctx);

    // ---- blocos por assunto
    const used = new Set();
    const sections = [];
    for (const [bi, b] of blocks.entries()) {
      const pool = new Map();
      const add = (v, w) => {
        if (used.has(v.id) || !usable(v)) return;
        const ok = b.channelId ? v.channelId === b.channelId : this.keysOf(v, mode, chTopics).includes(b.key);
        if (!ok) return;
        const cur = pool.get(v.id) || { v, s: bonus(v) };
        cur.s += w; pool.set(v.id, cur);
      };
      b.seeds.forEach((id) => (rel[id] || []).forEach((v, r) => add(v, 1 / (1 + 0.12 * r))));
      if (!b.channelId) (searchLists[bi] || []).forEach((v, r) => add(v, 0.6 / (1 + 0.1 * r)));
      home.forEach((v, r) => add(v, 0.8 / (1 + 0.05 * r)));
      subVideos.forEach((v) => add(v, 0.45));
      if (b.channelId) (this.c.ch[b.channelId]?.videos || []).forEach((v, r) => add(v, 0.9 / (1 + 0.1 * r)));

      const perCh = {};
      let list = [...pool.values()].sort((a, z) => z.s - a.s).map((x) => x.v)
        .filter((v) => b.channelId || (perCh[v.channelId] = (perCh[v.channelId] || 0) + 1) <= 2);
      list = this.baseFilter(list, true).slice(0, 10);
      if (list.length < 2) continue;
      list.forEach((v) => used.add(v.id));
      const t = topics.BY_KEY[b.key];
      sections.push({ key: b.key, kind: b.channelId ? "channel" : "topic", name: b.channelId ? b.name : null, pt: t?.pt, en: t?.en, items: list });
    }

    // ---- mistura geral, com variedade
    const score = {}, items = {}, why = {};
    const add = (v, w, reason) => {
      if (used.has(v.id) || histIds.has(v.id)) return;
      score[v.id] = (score[v.id] || 0) + w; items[v.id] ||= v; why[v.id] ||= reason;
    };
    seeds.forEach((id, i) => {
      const t = this.d.history[id]?.title || "";
      (rel[id] || []).forEach((v, r) => add(v, 0.96 ** i / (1 + 0.12 * r), t ? { k: "Porque você viu “{t}”", t: t.slice(0, 60) } : null));
    });
    home.forEach((v, r) => add(v, 0.9 / (1 + 0.04 * r), { k: "Do seu YouTube" }));
    myTopics.forEach((t, i) => (myLists[i] || []).forEach((v, r) => add(v, 0.45 / (1 + 0.1 * r), { k: "Tópico: {t}", t })));
    subVideos.forEach((v) => add(v, 0.25, { k: "Das suas inscrições" }));

    const cands = Object.values(items).filter((v) => this.fitsMode(v, mode, ctx))
      // um pouco de sorte para a lista não ser sempre igual
      .map((v) => ({ v, s: (score[v.id] + bonus(v)) * (0.85 + Math.random() * 0.3), group: this.keysOf(v, mode, chTopics)[0] || "outro:" + (v.channelId || v.channel) }))
      .sort((a, b) => b.s - a.s).slice(0, 400);

    // escolha gulosa: cada vez que um assunto/canal já apareceu, o próximo dele vale menos
    const inGroup = {}, perCh = {}, mixed = [];
    while (mixed.length < 80 && cands.length) {
      let best = 0, bestScore = -1;
      for (let i = 0; i < cands.length; i++) {
        const e = cands[i].s / (1 + 0.45 * (inGroup[cands[i].group] || 0));
        if (e > bestScore) { best = i; bestScore = e; }
      }
      const [c] = cands.splice(best, 1);
      const ch = c.v.channelId || c.v.channel;
      if ((perCh[ch] = (perCh[ch] || 0) + 1) > 2) continue;
      inGroup[c.group] = (inGroup[c.group] || 0) + 1;
      mixed.push({ ...c.v, why: why[c.v.id] || null });
    }

    const data = { sections, items: this.baseFilter(mixed, true), seeds: seeds.length, account: !!this.d.account };
    this.discoverMem[mode] = { t: now(), data };
    return data;
  }

  /** tira um vídeo das sugestões já calculadas (assistido / "não tenho interesse") */
  forget(id) {
    for (const m of Object.values(this.discoverMem)) {
      m.data.items = m.data.items.filter((v) => v.id !== id);
      for (const sec of m.data.sections) sec.items = sec.items.filter((v) => v.id !== id);
    }
  }

  // ------------------------------------------------------------ conta
  async syncAccount() {
    const acc = await this.yt.account();
    if (!acc) { this.d.account = null; this.s.mark("data"); return { ok: false }; }
    this.d.account = { ...acc, syncedAt: now() };
    let newCh = 0, newHist = 0;
    const subs = await this.yt.subscriptions();
    for (const c of subs) {
      if (this.d.channels[c.id]) continue;
      this.d.channels[c.id] = { id: c.id, name: c.name, avatar: c.avatar, handle: "", mode: "auto", added: now(), source: "account" };
      newCh++;
    }
    try {
      const hist = await this.yt.feedPages("FEhistory", 4);
      const base = now();
      hist.forEach((v, i) => { newHist += this.addHistory(v.id, v.title, v.channel, v.channelId, (base - i * 60e3) / 1000, { done: (v.watchedPct ?? 100) >= 90, source: "account" }); });
    } catch (e) { console.error("histórico da conta", e.message); }
    delete this.c.feeds.home;
    this.discoverMem = {};
    this.s.mark("data", "cache");
    this.scheduleRefresh(Object.keys(this.d.channels));
    return { ok: true, channels: newCh, history: newHist, account: this.d.account };
  }

  addHistory(id, title, channel, channelId, tsSec, extra = {}) {
    if (!id || this.d.history[id]) return 0;
    const mode = this.studyScore({ title, channelId }) >= 2 ? "study" : "daily";
    this.d.history[id] = { id, title, channel, channelId, mode, t: tsSec * 1000, pos: 0, dur: 0, done: true, imported: true, ...extra };
    return 1;
  }

  // ------------------------------------------------------------ importação Takeout
  importBlob(buf) {
    const files = buf[0] === 0x50 && buf[1] === 0x4b ? unzip(buf).filter(([n]) => /\.(csv|json|html)$/i.test(n) && /inscri|subscri|hist|watch/i.test(n) && !/search|pesquisa/i.test(n)) : [["upload", buf]];
    const res = { channels: 0, history: 0 };
    for (const [name, data] of files) {
      const text = data.toString("utf8").replace(/^﻿/, "");
      if (text.trimStart().startsWith("[") || /\.json$/i.test(name)) {
        try {
          for (const e of JSON.parse(text)) {
            const id = (e.titleUrl || "").match(/v=([\w-]{11})/)?.[1];
            if (!id) continue;
            const sub = (e.subtitles || [{}])[0] || {};
            res.history += this.addHistory(id, (e.title || "").replace(/^(Watched|Assistiu a|Assistiu)\s+/, ""), sub.name || "", (sub.url || "").match(/(UC[\w-]{22})/)?.[1] || "", Date.parse(e.time || 0) / 1000 || 0);
          }
        } catch {}
      } else if (/<html/i.test(text.slice(0, 2000)) || /\.html$/i.test(name)) {
        const re = /href="https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})">([^<]*)<\/a><br>(?:<a href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})">([^<]*)<\/a>)?/g;
        let i = 0;
        for (const m of text.matchAll(re)) res.history += this.addHistory(m[1], decode(m[2]), decode(m[4] || ""), m[3] || "", now() / 1000 - i++);
      } else {
        for (const line of text.split(/\r?\n/)) {
          const cols = line.split(",");
          const id = cols[0]?.trim();
          if (!/^UC[\w-]{22}$/.test(id) || this.d.channels[id]) continue;
          this.d.channels[id] = { id, name: (cols[2] || id).trim(), avatar: "", handle: "", mode: "auto", added: now() };
          res.channels++;
        }
      }
    }
    this.s.mark("data"); this.discoverMem = {};
    this.scheduleRefresh(Object.keys(this.d.channels));
    return res;
  }
}

const decode = (s) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");

// leitor mínimo de .zip (deflate/store), suficiente para o Takeout
function unzip(buf) {
  const out = [];
  let eocd = buf.length - 22;
  while (eocd >= 0 && buf.readUInt32LE(eocd) !== 0x06054b50) eocd--;
  if (eocd < 0) return out;
  let p = buf.readUInt32LE(eocd + 16);
  const n = buf.readUInt16LE(eocd + 10);
  for (let i = 0; i < n; i++) {
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20);
    const nlen = buf.readUInt16LE(p + 28), elen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.slice(p + 46, p + 46 + nlen).toString("utf8");
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = buf.slice(start, start + csize);
    try { out.push([name, method === 8 ? zlibSync.inflateRawSync(raw) : raw]); } catch {}
    p += 46 + nlen + elen + clen;
  }
  return out;
}

module.exports = { Engine, MODES };
