// "Para você": interesses tirados do histórico, blocos por tema e a mistura de sugestões.
// É uma extensão do Engine (engine.js): os métodos abaixo usam o estado dele (this.d, this.c, this.st…).
const topics = require("./topics");
const profile = require("./profile");

const DISCOVER_TTL = 15 * 60e3;   // as sugestões são recalculadas a cada 15 min (ou ao pedir "Outras sugestões")
const now = () => Date.now();

module.exports = (Base) => class extends Base {
  // ------------------------------------------------------------ interesses
  /** assunto dominante de um canal (35% ou mais dos vídeos recentes), para títulos sem palavra-chave */
  channelTopics(mode) {
    const out = new Map();
    for (const [id, c] of Object.entries(this.c.ch)) {
      if (!c.videos?.length) continue;
      const n = {};
      for (const v of c.videos) for (const k of this.topicKeys(v, mode)) n[k] = (n[k] || 0) + 1;
      const best = Object.entries(n).sort((a, b) => b[1] - a[1])[0];
      if (best && best[1] >= 3 && best[1] / c.videos.length >= 0.35) out.set(id, best[0]);
    }
    return out;
  }
  keysOf(v, mode, chTopics) {
    const keys = this.topicKeys(v, mode);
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
    await this.prepare(this.allKnown());
    const ctx = this.modeCtx();
    // sementes: vídeos do histórico deste modo que realmente combinam com ele (evita "porque você viu" errado)
    const hist = Object.values(this.d.history).filter((h) => h.mode === mode && this.fitsMode(h, mode, ctx)).sort((a, b) => (b.t || 0) - (a.t || 0));
    const seeds = hist.slice(0, 14).map((h) => h.id);
    const older = hist.slice(14, 250).map((h) => h.id);
    for (let i = 0; i < 6 && older.length; i++) seeds.push(older.splice(Math.floor(Math.random() * older.length), 1)[0]);
    const myTopics = this.mine
      ? this.mine.filter((t) => t.mode === mode && !t.fixes).map((t) => t.name).slice(0, 8)
      : (this.st.topics?.[mode] || []).filter((t) => t.trim());
    const en = this.st.lang === "en";

    const subs = new Set(Object.values(this.d.channels).filter((ch) => this.channelModes(ch).includes(mode)).map((c) => c.id));
    const chTopics = this.channelTopics(mode);
    const top = this.interests(mode, hist, chTopics, subs).slice(0, 4);
    // tema novo, ainda sem histórico (ex.: começou a estudar agora): também ganha um bloco
    for (const t of this.mine || []) if (top.length < 4 && t.mode === mode && !t.fixes && !top.some((x) => x.key === t.id)) top.push({ key: t.id, score: 0, seeds: [] });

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
      Promise.all(top.map((i) => this.searchRaw(en ? this.topicInfo(i.key).qen : this.topicInfo(i.key).qpt))),
      Promise.all(myTopics.map((t) => this.searchRaw(t))),
      this.home(),
    ]);
    const rel = Object.fromEntries(allSeeds.map((id, i) => [id, relLists[i]]));
    const subVideos = [];
    for (const id of subs) subVideos.push(...(this.c.ch[id]?.videos || []).slice(0, 8));
    await this.prepare([...relLists.flat(), ...searchLists.flat(), ...myLists.flat(), ...home]);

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
        const ok = b.channelId ? v.channelId === b.channelId
          : this.mine ? this.topicKeys(v, mode).includes(b.key) && profile.agrees(v, this.topicInfo(b.key).pt)
          : this.keysOf(v, mode, chTopics).includes(b.key);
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
      const t = this.topicInfo(b.key);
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
      // o "porque você viu" só aparece quando os dois são do mesmo assunto; senão o motivo soa sem sentido
      const about = this.mine && t ? profile.category(this.d.history[id]) : null;
      (rel[id] || []).forEach((v, r) => add(v, 0.96 ** i / (1 + 0.12 * r),
        t && (!this.mine || (about && profile.category(v) === about)) ? { k: "Porque você viu “{t}”", t: t.slice(0, 60) } : null));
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

};
