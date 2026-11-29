// Motor do app: canais, feeds de cada modo, filtros e o perfil (o que é Focus e o que é Standard).
// "Para você" fica em discover.js; conta do YouTube e importação, em account.js.
const classify = require("./classify");
const topics = require("./topics");
const profile = require("./profile");

const CHANNEL_TTL = 20 * 60e3, RELATED_TTL = 12 * 3600e3, SEARCH_TTL = 30 * 60e3, HOME_TTL = 30 * 60e3;
const MODES = ["study", "daily"];
const now = () => Date.now();

class EngineCore {
  constructor(store, yt, notify) {
    this.s = store; this.yt = yt; this.notify = notify || (() => {});
    this.refreshing = new Set(); this.queue = []; this.active = 0;
    this.discoverMem = {};
    profile.open(store.dir);
  }
  get d() { return this.s.data; }
  get c() { return this.s.cache; }
  get st() { return this.s.settings; }

  // ------------------------------------------------------------ perfil
  /** temas da pessoa; enquanto ela não montar o perfil, vale o classificador antigo */
  get mine() { return this.st.profile?.topics?.length ? this.st.profile.topics : null; }

  /** calcula os vetores antes de filtrar (o resto do motor é síncrono) */
  async prepare(videos) {
    if (!this.mine) return;
    await profile.embed([...profile.topicTexts(this.mine), ...videos.filter(Boolean).flatMap((v) => [profile.textOf(v), v.title])]);
  }
  allKnown() { return [...Object.values(this.c.ch).flatMap((c) => c.videos || []), ...Object.values(this.d.history)]; }   // o feed primeiro

  topicInfo(key) {
    const t = this.mine?.find((x) => x.id === key);
    if (t) {
      const name = t.name.replace(/^(outros|other) /i, "").replace(/^./, (c) => c.toUpperCase());
      return { pt: name, en: name, qpt: name, qen: name };
    }
    return topics.BY_KEY[key];
  }
  topicKeys(v, mode) {
    if (!this.mine) return topics.match(v.title, mode);
    const t = profile.match(v, this.mine);
    return t && t.mode === mode ? [t.id] : [];
  }

  /** sugestão de temas a partir do histórico (a pessoa confirma antes de valer) */
  suggestProfile() {
    return profile.suggest(Object.values(this.d.history).sort((a, b) => (b.t || 0) - (a.t || 0)), this.st.lang);
  }

  /** correção manual: o vídeo vira exemplo de um tema do modo escolhido */
  async teach(video, mode) {
    if (!this.mine) return false;
    const text = profile.textOf(video);
    for (const t of this.mine) { t.examples = (t.examples || []).filter((e) => e !== text); t.fixed = (t.fixed || []).filter((e) => e !== text); }
    await this.prepare([video]);
    profile.invalidate(this.mine);
    let t = profile.match(video, this.mine.filter((x) => x.mode === mode)) || this.mine.find((x) => x.mode === mode && x.fixes);
    if (!t) { t = { id: "fix-" + mode, name: mode === "study" ? "outros estudos" : "outros vídeos", mode, examples: [], fixes: true }; this.mine.push(t); }
    t.fixed = [text, ...(t.fixed || [])].slice(0, 200);
    t.examples = [...(t.examples || []), text].slice(-40);
    profile.invalidate(this.mine);
    this.s.mark("data");
    await this.reclassify();
    return true;
  }

  // ------------------------------------------------------------ canais
  channelModes(ch) {
    const m = ch.mode || "auto";
    if (m === "both") return MODES;
    if (MODES.includes(m)) return [m];
    const c = this.c.ch[ch.id];
    if (!c) return [];
    // canal automático aparece em todo modo em que tiver vídeos
    if (this.mine) return MODES.filter((x) => (c.videos || []).some((v) => this.fitsMode(v, x)));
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
  async reclassify() {
    await this.prepare(this.allKnown());
    for (const c of Object.values(this.c.ch)) if (c.videos) c.ratio = this.score(c.info || {}, c.videos);
    const ctx = this.modeCtx();
    for (const h of Object.values(this.d.history))
      if (h.imported || h.source === "account" || this.mine) h.mode = this.modeOf(h, ctx);
    this.discoverMem = {};
    this.s.mark("data", "cache");
  }

  modeOf(v, ctx = this.modeCtx()) {
    if (!this.mine) return this.studyScore(v, ctx) >= 2 ? "study" : "daily";
    const forced = this.d.channels[v.channelId]?.mode;
    if (MODES.includes(forced)) return forced;
    return profile.match(v, this.mine)?.mode || "daily";
  }

  score(info, videos) {
    if (this.mine) return videos.length ? videos.filter((v) => profile.match(v, this.mine)?.mode === "study").length / videos.length : 0;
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
      await this.prepare(videos);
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
    if (this.mine) return !profile.excluded(v, this.mine, this.st.profile.avoid) && this.modeOf(v, ctx) === mode;
    const s = this.studyScore(v, ctx);
    if (mode === "study") return s >= (this.st.studyStrict === false ? 1 : 2);
    return s < 2;
  }

  // ------------------------------------------------------------ feeds
  async feed({ mode, force }) {
    await this.prepare(Object.values(this.c.ch).flatMap((c) => c.videos || []));
    this.scheduleRefresh(Object.keys(this.d.channels), !!force);
    let items = [];
    for (const ch of Object.values(this.d.channels))
      if (this.channelModes(ch).includes(mode)) {
        let vids = this.c.ch[ch.id]?.videos || [];
        // canal "auto" no Estudo: tira o que é claramente jogo/esporte/review (ex.: review de mouse)
        if (this.mine) vids = vids.filter((v) => this.fitsMode(v, mode));
        else if (mode === "study" && (ch.mode || "auto") === "auto") vids = vids.filter((v) => !classify.isClearlyOther(v.title));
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

}

// o motor completo: núcleo (canais, feeds, filtros, perfil) + Para você + conta e importação
const Engine = require("./account")(require("./discover")(EngineCore));

module.exports = { Engine, MODES };
