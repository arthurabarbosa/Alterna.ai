// Traduz um link do YouTube (ou alterna://…) para uma tela do app.
// Só devolve rotas montadas a partir de IDs validados: o link externo nunca é carregado direto.
const VIDEO = /^[\w-]{11}$/;
const LIST = /^[\w-]{12,64}$/;
const CHANNEL = /^UC[\w-]{22}$/;
const HANDLE = /^@[\w.\-]{2,40}$/;

const seconds = (t) => {
  if (!t) return 0;
  const m = String(t).match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/);
  return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0;
};

function parseLink(text, depth = 0) {
  let s = String(text || "").trim();
  if (!s || s.length > 2000) return null;
  if (/^alterna:/i.test(s)) {
    if (depth) return null;
    let u;
    try { u = new URL(s); } catch { return null; }
    const action = (u.host || u.pathname.replace(/^\/+/, "")).toLowerCase().replace(/\/$/, "");
    if (action === "open") return parseLink(u.searchParams.get("url"), 1);
    if (action === "watch") return parseLink("https://www.youtube.com/watch" + u.search, 1);
    return null;
  }
  if (/^(www\.|m\.|music\.)?(youtube\.com|youtu\.be)\//i.test(s)) s = "https://" + s;
  let u;
  try { u = new URL(s); } catch { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  const host = u.hostname.replace(/^(www|m)\./, "").toLowerCase();
  const q = u.searchParams;
  const parts = u.pathname.split("/").filter(Boolean);

  if (host === "music.youtube.com") {
    const v = q.get("v"), list = q.get("list");
    const query = new URLSearchParams();
    if (v && VIDEO.test(v)) query.set("v", v);
    if (list && LIST.test(list)) query.set("list", list);
    const path = query.has("v") ? "watch" : query.has("list") ? "playlist" : "";
    return { music: `https://music.youtube.com/${path}${path ? "?" + query : ""}` };
  }

  let video = null;
  if (host === "youtu.be") video = parts[0];
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (parts[0] === "watch") video = q.get("v");
    else if (["shorts", "live", "embed"].includes(parts[0])) video = parts[1];
  } else return null;

  const list = q.get("list");
  const goodList = list && LIST.test(list) && !/^(RD|LL|WL)/.test(list) ? list : null;
  if (video) {
    if (!VIDEO.test(video)) return null;
    const t = seconds(q.get("t") || q.get("start"));
    return { hash: `#/watch?v=${video}${goodList ? `&list=${goodList}` : ""}${t ? `&t=${t}` : ""}` };
  }
  if (host === "youtu.be") return null;
  if (parts[0] === "playlist" && goodList) return { hash: `#/playlist?id=${goodList}` };
  if (parts[0] === "channel" && CHANNEL.test(parts[1] || "")) return { hash: `#/channel?id=${parts[1]}` };
  if (parts[0] && HANDLE.test(decodeURIComponent(parts[0]))) return { handle: decodeURIComponent(parts[0]) };
  if (parts[0] === "results" && q.get("search_query")) return { hash: `#/search?q=${encodeURIComponent(q.get("search_query").slice(0, 200))}` };
  if (!parts.length) return { hash: "#/feed" };
  return null;
}

module.exports = { parseLink };
