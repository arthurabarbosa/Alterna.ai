// Perfil da pessoa: os temas que ela estuda e os que curte, comparados por significado.
// O modelo (models/, incluído no app) roda no próprio computador; nada é enviado para fora.
const fs = require("fs");
const path = require("path");
const { norm } = require("./classify");
const { CATALOG } = require("./catalog");

const MIN_STUDY = 0.33;   // para entrar no Focus o vídeo precisa se parecer de verdade com um tema estudado
const MIN_DAILY = 0.25;
const MARGIN = 0.02;      // e se parecer mais com ele do que com qualquer assunto de lazer
const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const avg = (a) => a.reduce((s, x) => s + x, 0) / (a.length || 1);
const textOf = (v) => (v.channel ? `${v.title} | ${v.channel}` : v.title || "");

const DIM = 384, LIMIT = 30000;
const vectors = new Map();

// ------------------------------------------------------------ processo do modelo
let child = null, seq = 0;
const waiting = new Map();
function compute(texts) {
  const { utilityProcess } = require("electron");
  if (!utilityProcess) return require("./embedder").run(texts);   // Node puro (testes)
  if (!child) {
    child = utilityProcess.fork(path.join(__dirname, "embedder.js"), [], { serviceName: "Alterna.ai perfil" });
    child.on("message", ({ id, data, error }) => {
      const w = waiting.get(id);
      if (!w) return;
      waiting.delete(id);
      if (error) w.reject(new Error(error)); else w.resolve(data);
    });
    child.on("exit", () => {
      child = null;
      for (const w of waiting.values()) w.reject(new Error("o processo do modelo parou"));
      waiting.clear();
    });
  }
  return new Promise((resolve, reject) => { const id = ++seq; waiting.set(id, { resolve, reject }); child.postMessage({ id, texts }); });
}

// ------------------------------------------------------------ vetores guardados em disco
let file = null, timer = null;
/** reaproveita entre aberturas o que já foi calculado */
function open(dir) {
  file = path.join(dir, "vectors.bin");
  try {
    const buf = fs.readFileSync(file);
    const head = buf.readUInt32LE(0);
    const keys = JSON.parse(buf.toString("utf8", 4, 4 + head));
    const data = new Float32Array(new Uint8Array(buf.subarray(4 + head)).buffer);
    if (data.length === keys.length * DIM) keys.forEach((k, i) => vectors.set(k, data.slice(i * DIM, (i + 1) * DIM)));
  } catch {}
}
function save() {
  timer = null;
  if (!file) return;
  const keys = [...vectors.keys()];
  const head = Buffer.from(JSON.stringify(keys));
  const data = new Float32Array(keys.length * DIM);
  keys.forEach((k, i) => data.set(vectors.get(k), i * DIM));
  const len = Buffer.alloc(4); len.writeUInt32LE(head.length);
  fs.promises.writeFile(file + ".tmp", Buffer.concat([len, head, Buffer.from(data.buffer)]))
    .then(() => fs.promises.rename(file + ".tmp", file)).catch((e) => console.error("vetores", e.message));
}

const pending = new Map();
/** calcula (e guarda) os vetores que ainda faltam; pedidos simultâneos do mesmo texto são feitos uma vez só */
async function embed(texts) {
  const missing = [...new Set(texts)].filter((t) => t && !vectors.has(t) && !pending.has(t));
  for (let i = 0; i < missing.length; i += 32) {
    const part = missing.slice(i, i + 32);
    const job = (i ? pending.get(missing[i - 1]) : Promise.resolve()).then(() => compute(part)).then((data) => {
      part.forEach((t, j) => vectors.set(t, data.slice(j * DIM, (j + 1) * DIM)));
    }).finally(() => part.forEach((t) => pending.delete(t)));
    part.forEach((t) => pending.set(t, job));
  }
  const jobs = new Set(texts.map((t) => pending.get(t)).filter(Boolean));
  if (jobs.size) {
    await Promise.all(jobs);
    for (const k of vectors.keys()) { if (vectors.size <= LIMIT) break; vectors.delete(k); }
    if (file && !timer) timer = setTimeout(save, 3000);
  }
  return texts.map((t) => vectors.get(t));
}

const describe = (t) => (t.mode === "study" ? `aula sobre ${t.name}` : `vídeos de ${t.name}`);
const plain = (name) => norm(name || "").replace(/^(outros|other) /, "");   // perfis antigos tinham "Outros jogos"
const catalogOf = (name) => CATALOG.find((c) => norm(c.pt) === plain(name) || norm(c.en) === plain(name));

// provas têm público próprio: um vídeo de matemática "para o ENEM" não interessa a quem não vai fazer o ENEM
const EXAMS = [
  [/\benem\b|vestibular|\bfuvest\b|\bunicamp\b/, "ENEM e vestibular"],
  [/\bconcursos?\b/, "Concursos públicos"],
  [/\boab\b/, "Direito"],
];
const escapeRe = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** a pessoa não quer ver: prova que não está no perfil, ou palavra que ela pediu para esconder */
function excluded(v, topics, avoid = []) {
  const title = norm(v.title);
  if (avoid.some((w) => w.trim() && new RegExp(`(^|[^a-z0-9])${escapeRe(norm(w.trim()))}($|[^a-z0-9])`).test(title))) return true;
  if (topics.some((t) => t.fixed?.includes(textOf(v)))) return false;   // marcado à mão
  return EXAMS.some(([re, name]) => re.test(title) && !topics.some((t) => catalogOf(t.name) === catalogOf(name) || re.test(norm(t.name))));
}

/** assunto do catálogo que mais combina com o vídeo, ou null */
const categories = new Map();
function category(v) {
  if (categories.has(v.title)) return categories.get(v.title);
  const y = vectors.get(v.title);
  if (!y || !vectors.has(CATALOG_PHRASES[0])) return null;
  let found = null, score = 0.36, second = 0;
  for (const c of CATALOG) {
    const exam = EXAMS.find(([, name]) => name === c.pt);
    if (exam && !exam[0].test(norm(v.title))) continue;
    const sc = best(y, c.phrases);
    if (sc > score) { second = score; found = c; score = sc; } else if (sc > second) second = sc;
  }
  // empate entre dois assuntos (ex.: "favela na Índia" lembra viagem e esporte): melhor não afirmar nenhum
  if (found && score - second < 0.02 && second > 0.36) found = null;
  if (categories.size > LIMIT) { categories.clear(); certainty.clear(); }
  categories.set(v.title, found);
  certainty.set(v.title, found ? score : 0);
  return found;
}
const certainty = new Map();   // título → quão parecido ele é com o assunto encontrado
// temas amplos também aceitam os específicos (futebol é esporte; Roblox é jogo)
const FAMILY = { Esportes: ["Futebol"], Jogos: ["Roblox", "Minecraft", "Jogos de tiro", "GTA", "Jogos de mesa e festa"] };
/** o vídeo pode aparecer sob o título deste tema? Precisa ser reconhecidamente do mesmo assunto. */
function agrees(v, name) {
  const mine = catalogOf(name);
  if (!mine) return true;   // tema escrito pela pessoa: vale a comparação do match()
  const seen = category(v);
  // para ir para um bloco com nome, o vídeo precisa ser claramente do assunto; na dúvida fica só na mistura
  if (!seen || certainty.get(v.title) < 0.45) return false;
  return seen === mine || !!FAMILY[mine.pt]?.includes(seen.pt);
}
const phrasesOf = (t) => catalogOf(t.name)?.phrases || [describe(t)];
const titleOf = (e) => e.split(" | ")[0];
const CATALOG_PHRASES = CATALOG.flatMap((c) => c.phrases);
/** tudo o que precisa de vetor antes de chamar match() */
const topicTexts = (topics) => [...CATALOG_PHRASES, ...topics.flatMap((t) => [...phrasesOf(t), ...(t.examples || [])])];

const best = (x, texts) => texts.reduce((m, t) => { const v = vectors.get(t); return v ? Math.max(m, dot(x, v)) : m; }, 0);
function scoreOf(x, t) {
  const near = (t.examples || []).map((e) => vectors.get(e)).filter(Boolean).map((e) => dot(x, e)).sort((a, b) => b - a).slice(0, 2);
  return Math.max(best(x, phrasesOf(t)), near.length === 2 ? avg(near) * 0.85 : 0);
}

/** tema do perfil a que o vídeo pertence, ou null (vai para o Standard). Os vetores já passaram por embed(). */
const results = new WeakMap();   // lista de temas → (vídeo → tema)
let mineCache = new WeakMap();
function match(v, topics) {
  const text = textOf(v);
  let memo = results.get(topics);
  if (!memo) results.set(topics, (memo = new Map()));
  if (memo.has(text)) return memo.get(text);
  const ready = vectors.has(text) && vectors.has(v.title);
  const found = classifyVideo(v, text, topics);
  if (ready) memo.set(text, found);
  return found;
}
/** chamar quando a lista de temas for alterada no lugar */
const invalidate = (topics) => { results.delete(topics); mineCache.delete(topics); };
function classifyVideo(v, text, topics) {
  // correção feita pela pessoa decide sozinha
  const taught = topics.find((t) => t.fixed?.includes(text));
  if (taught) return taught;
  const x = vectors.get(text), y = vectors.get(v.title);
  if (!x || !y) return null;
  let study = null, daily = null, sStudy = 0, sDaily = 0;
  for (const t of topics) {
    // canal que já aparece nos exemplos do tema ganha um empurrão (ex.: "Go in 100 Seconds", do Fireship, é a linguagem Go, não o jogo)
    const sameChannel = v.channel ? (t.examples || []).filter((e) => e.endsWith(` | ${v.channel}`)).length : 0;
    const sc = Math.max(scoreOf(x, t), scoreOf(y, t)) + (sameChannel >= 2 ? 0.08 : 0);
    if (t.mode === "study") { if (sc > sStudy) { study = t; sStudy = sc; } }
    else if (sc > sDaily) { daily = t; sDaily = sc; }
  }
  // assuntos de lazer fora do perfil também competem (xadrez não vira "cálculo" só por falta de opção)
  let other = 0;
  let mine = mineCache.get(topics);
  if (!mine) mineCache.set(topics, (mine = new Set(topics.map((t) => catalogOf(t.name)).filter(Boolean))));
  for (const c of CATALOG) if (c.kind === "daily" && !mine.has(c)) other = Math.max(other, best(y, c.phrases));
  // empate com um assunto de fora não derruba uma semelhança forte ("Série de Taylor" também lembra carros)
  const beatsOther = sStudy > other + MARGIN || (sStudy >= 0.55 && sStudy >= other - 0.03);
  if (study && sStudy >= MIN_STUDY && sStudy > sDaily + MARGIN && beatsOther) return study;
  return sDaily >= MIN_DAILY ? daily : null;
}

// ------------------------------------------------------------ montar o perfil a partir do histórico
// pistas de que um grupo de vídeos é de estudo, quando o catálogo não reconhece o assunto
const STUDY_CUE = /\baula|\bcurso|resumo|exercicio|passo a passo|explica|tutorial|como (fazer|funciona)|introducao|fundamentos|na pratica|revisao|lecture|course|lesson|explained|how to/;
const STOP = new Set(("a o os as um uma de da do das dos e em no na nos nas para pra por com sem como que se eu voce meu minha seu sua mais muito " +
  "video videos aula aulas aulao parte the an of to in on and for with you your my is are how this that vs ep novo nova " +
  "curso completo tutorial resumo pratica passo dicas dica iniciantes iniciante facil aprenda").split(" "));

/** nome legível para um grupo: a dupla de palavras (ou a palavra) que mais se repete nos títulos */
function nameOf(titles) {
  const count = new Map(), shown = new Map();
  for (const title of titles) {
    const words = (title.match(/[\p{L}\p{N}+#]{2,}/gu) || []).map((w) => [norm(w), w]);
    const seen = new Set();
    words.forEach(([k, w], i) => {
      const grams = [[k, w]];
      const next = words[i + 1];
      if (next && !STOP.has(k) && !STOP.has(next[0])) grams.push([k + " " + next[0], w + " " + next[1]]);
      for (const [gk, gw] of grams) {
        if (STOP.has(gk) || /^\d+$/.test(gk) || seen.has(gk)) continue;
        seen.add(gk);
        count.set(gk, (count.get(gk) || 0) + (gk.includes(" ") ? 1.2 : 1));   // dupla vale um pouco mais
        if (!shown.has(gk)) shown.set(gk, gw);
      }
    });
  }
  const [top] = [...count].sort((a, b) => b[1] - a[1])[0] || [];
  const name = top ? shown.get(top).toLowerCase() : titles[0].slice(0, 30);
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** agrupa o histórico por assunto do catálogo; o que não se encaixa fica de fora (a pessoa pode escrever) */
async function suggest(history, lang = "pt") {
  const seen = new Set();
  const H = history.filter((v) => v.title && !seen.has(v.title) && seen.add(v.title)).slice(0, 400);
  if (H.length < 8) return [];
  const V = await embed(H.map((v) => v.title));
  await embed(CATALOG_PHRASES);
  // 1) assunto de cada vídeo pelo catálogo (null quando nenhum combina)
  const cats = H.map((v, i) => {
    let cat = null, score = 0.36;
    for (const c of CATALOG) {
      const exam = EXAMS.find(([, name]) => name === c.pt);
      if (exam && !exam[0].test(norm(v.title))) continue;   // só é "ENEM" se o título falar disso
      const sc = best(V[i], c.phrases);
      if (sc > score) { cat = c; score = sc; }
    }
    return cat;
  });
  // 2) grupos de vídeos muito parecidos entre si (ex.: várias aulas de "punção venosa")
  const parent = H.map((_, i) => i);
  const root = (i) => (parent[i] === i ? i : (parent[i] = root(parent[i])));
  for (let i = 0; i < H.length; i++) for (let j = i + 1; j < H.length; j++) if (dot(V[i], V[j]) > 0.62) parent[root(i)] = root(j);
  const groupsOf = new Map();
  H.forEach((_, i) => { const r = root(i); if (!groupsOf.has(r)) groupsOf.set(r, []); groupsOf.get(r).push(i); });

  // 3) cada grupo vira um tema: do catálogo, se a maioria concorda; senão, com o nome tirado dos próprios títulos.
  //    O modelo não conhece todo termo ("punção venosa" ele confunde com treino), e o nome dos títulos acerta isso.
  const found = new Map();
  const add = (key, info, i) => {
    if (!found.has(key)) found.set(key, { ...info, items: [] });
    found.get(key).items.push({ text: textOf(H[i]), vec: V[i], score: info.cat ? best(V[i], info.cat.phrases) : 1 });
  };
  for (const members of groupsOf.values()) {
    const votes = new Map();
    for (const i of members) if (cats[i]) votes.set(cats[i], (votes.get(cats[i]) || 0) + 1);
    const [top, n] = [...votes].sort((x, y) => y[1] - x[1])[0] || [null, 0];
    if (members.length < 3 || n / members.length >= 0.6) {
      for (const i of members) { const c = members.length < 3 ? cats[i] : top; if (c) add(c, { cat: c }, i); }
    } else {
      const titles = members.map((i) => H[i].title);
      const study = titles.filter((t) => STUDY_CUE.test(norm(t))).length >= titles.length / 2;
      const name = nameOf(titles);
      for (const i of members) add("words:" + norm(name), { name, mode: study ? "study" : "daily" }, i);
    }
  }
  const minSize = H.length < 60 ? 3 : Math.max(4, Math.round(H.length * 0.02));
  // grupo pequeno cujos vídeos são quase iguais aos de um grupo bem maior é parte dele
  // (ex.: aulas de punção venosa que caíram em "Direito" ficam em "Saúde")
  const groups = [...found.values()].map((g) => [g, g.items]).sort((a, b) => b[1].length - a[1].length);
  for (let i = groups.length - 1; i > 0; i--) {
    const small = groups[i][1];
    for (let j = 0; j < i; j++) {
      const big = groups[j][1];
      if (big.length < small.length * 2) continue;
      const alike = small.filter((x) => big.some((y) => dot(x.vec, y.vec) > 0.7)).length;
      if (alike / small.length >= 0.6) { big.push(...small); groups.splice(i, 1); break; }
    }
  }
  return groups.filter(([, l]) => l.length >= minSize).sort((a, b) => b[1].length - a[1].length).map(([g, l]) => ({
    name: g.cat ? (lang === "en" ? g.cat.en : g.cat.pt) : g.name,
    mode: g.cat ? g.cat.kind : g.mode,
    examples: l.sort((a, b) => b.score - a.score).slice(0, 8).map((x) => x.text),
    count: l.length,
    auto: true,
  }));
}

module.exports = { excluded, category, agrees, open, embed, match, invalidate, suggest, textOf, titleOf, topicTexts };
