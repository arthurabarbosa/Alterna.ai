// Dados locais em JSON (%APPDATA%\Alterna.ai). Salva em segundo plano, com escrita atômica.
const fs = require("fs");
const path = require("path");

const DEFAULT_SETTINGS = {
  lang: "pt",
  theme: "system",
  colors: { study: "#12c4c9", daily: "#ff9f0a" },
  originalTitles: true,
  hideWatched: true,
  minSeconds: 61,
  studyStrict: true,
  autoplayNext: false,
  adblock: true,
  gpu: true,
  smoothScroll: true,
  useAccountHome: true,
  topics: {
    study: ["programação", "system design", "arquitetura de software", "linux", "rust programming", "typescript"],
    daily: ["gameplay", "review de jogos", "jogos indie"],
  },
  studyTerms: [],
};

class Store {
  constructor(dir) {
    this.dir = dir;
    fs.mkdirSync(dir, { recursive: true });
    this.data = this.load("data.json", {});
    this.cache = this.load("cache.json", {});
    for (const [k, v] of Object.entries({ channels: {}, history: {}, later: [], hidden: {}, blocked: {}, settings: {}, account: null, window: null, playlists: {} }))
      if (this.data[k] === undefined) this.data[k] = v;
    for (const k of ["ch", "rel", "q", "feeds", "pl"]) this.cache[k] ||= {};
    this.data.settings = { ...DEFAULT_SETTINGS, ...this.data.settings, topics: { ...DEFAULT_SETTINGS.topics, ...(this.data.settings.topics || {}) }, colors: { ...DEFAULT_SETTINGS.colors, ...(this.data.settings.colors || {}) } };
    // tópicos ambíguos dos padrões antigos ("rust" também é jogo)
    const st = this.data.settings.topics.study;
    if (Array.isArray(st)) this.data.settings.topics.study = st.map((t) => (t.trim().toLowerCase() === "rust" ? "rust programming" : t));
    if (!this.data.themeV2) {   // visual novo: o azul padrão antigo do Study vira aqua (uma vez só)
      if (this.data.settings.colors.study === "#0a84ff") this.data.settings.colors.study = "#12c4c9";
      this.data.themeV2 = true;
    }
    this.dirty = new Set();
    this.timer = setInterval(() => this.flush(), 1500);
  }
  get settings() { return this.data.settings; }
  load(name, def) {
    try { return JSON.parse(fs.readFileSync(path.join(this.dir, name), "utf8")); } catch { return def; }
  }
  mark(...names) { names.forEach((n) => this.dirty.add(n)); }
  flush() {
    for (const n of this.dirty) {
      const file = path.join(this.dir, `${n}.json`);
      try {
        fs.writeFileSync(file + ".tmp", JSON.stringify(n === "data" ? this.data : this.cache));
        fs.renameSync(file + ".tmp", file);
      } catch (e) { console.error("save", n, e.message); }
    }
    this.dirty.clear();
  }
}

module.exports = { Store, DEFAULT_SETTINGS };
