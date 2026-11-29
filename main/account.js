// Conta do YouTube (inscrições e histórico) e importação do Google Takeout.
// Extensão do Engine (engine.js), como discover.js.
const zlibSync = require("zlib");

const now = () => Date.now();

module.exports = (Base) => class extends Base {
  // ------------------------------------------------------------ conta
  async syncAccount() {
    const acc = await this.yt.account();
    if (!acc) { this.d.account = null; this.s.mark("data"); return { ok: false }; }
    this.d.account = { ...acc, syncedAt: now() };
    let newCh = 0, newHist = 0;
    const before = new Set(Object.keys(this.d.history));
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
    if (this.mine) {
      const added = Object.values(this.d.history).filter((h) => !before.has(h.id));
      await this.prepare(added);
      for (const h of added) h.mode = this.modeOf(h);
    }
    this.discoverMem = {};
    this.s.mark("data", "cache");
    this.scheduleRefresh(Object.keys(this.d.channels));
    return { ok: true, channels: newCh, history: newHist, account: this.d.account };
  }

  addHistory(id, title, channel, channelId, tsSec, extra = {}) {
    if (!id || this.d.history[id]) return 0;
    const mode = this.modeOf({ title, channel, channelId });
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
};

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
