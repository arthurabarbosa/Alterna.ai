"use strict";
/* As telas (cada função em views.* desenha uma rota). */

const views = {};

views.music = () => { page("YouTube Music", ""); view.innerHTML = ""; };   // a página do Music fica por cima

views.feed = () => {
  const key = `feed:${MODE}`;
  if (!memo.has(key)) view.innerHTML = page(tr("Inscrições"), "", "", skeleton());
  swr(key, "feed", { mode: MODE }, (d) => {
    if (!d.channels) return (view.innerHTML = page(tr("Bem-vindo ao Alterna.ai"), "", "", onboarding()));
    const busy = d.refreshing ? `<span class="status"><span class="spin"></span>${tr("Atualizando {n} canais", { n: d.refreshing })}</span>` : "";
    view.innerHTML = page(tr("Inscrições"), tr("{n} vídeos", { n: d.items.length }),
      `${busy}<button class="icon-btn" data-act="refresh-feed" title="${tr("Atualizar")}">${IC.refresh}</button>`,
      (SETTINGS.profile?.done ? "" : `<div class="group" style="margin-bottom:28px"><div class="frow"><span class="lbl">${tr("Ajuste o app ao que você estuda e curte")}<small>${tr("Leva um minuto e dá para mudar depois.")}</small></span><a class="btn primary" href="#/profile">${tr("Montar meu perfil")}</a></div></div>`) +
      (d.items.length ? `<div class="grid">${grouped(d.items)}</div>` :
        emptyState(IC.tray, d.refreshing ? tr("Carregando seus canais…") : tr("Tudo em dia"), d.refreshing ? tr("Só um instante.") :
          tr("Nenhum vídeo novo nos canais de <b>{m}</b>. Ajuste quais canais aparecem aqui em Canais.", { m: MODE_NAME[MODE] }), d.refreshing ? "" : `<a class="btn" href="#/channels">${tr("Gerenciar canais")}</a>`)));
    if (d.refreshing) pollFeed(key);
  }, 20000);
};
function pollFeed(key) {
  const tok = navToken;
  clearTimeout(pollFeed.h);
  pollFeed.h = setTimeout(async () => {
    if (tok !== navToken) return;
    const d = await call("feed", { mode: MODE }).catch(() => null);
    if (!d || tok !== navToken) return;
    memo.set(key, { data: d, t: Date.now() });
    const y = view.scrollTop; views.feed(); view.scrollTop = y;
    loadSidebar();
  }, 1500);
}

function forYouBlocks(d) {
  const title = (sec) => sec.kind === "channel" ? tr("Mais de {t}", { t: esc(sec.name) }) : esc(LANG === "en" ? sec.en : sec.pt);
  const open = JSON.parse(sessionStorage.getItem("openTopics") || "[]");
  const blocks = (d.sections || []).filter((sec) => sec.items.length >= 1).map((sec) => {
    const isOpen = open.includes(`${MODE}:${sec.key}`);
    return `<section class="topic${isOpen ? " open" : ""}" data-topic="${esc(sec.key)}">
      <header><h2>${title(sec)}</h2>${sec.items.length > 2 ? `<button class="topic-more" data-act="topic-more">${isOpen ? tr("Ver menos") : tr("Ver mais")}</button>` : ""}</header>
      <div class="topic-grid">${sec.items.map((v) => card(v)).join("")}</div></section>`;
  }).join("");
  const rest = d.items.length ? `${blocks ? `<h2 class="foryou-title">${tr("Achamos que você pode gostar disso")}</h2>` : ""}<div class="grid">${d.items.map((v) => card(v)).join("")}</div>` : "";
  return (blocks ? `<div class="topics">${blocks}</div>` : "") + rest;
}

views.discover = () => {
  const key = `discover:${MODE}`;
  const sub = MODE === "study" ? (SETTINGS.profile?.topics?.length ? tr("A partir do que você estuda") : tr("Programação, a partir do que você estuda")) : tr("Todo o resto, a partir do que você assiste");
  if (!memo.has(key)) view.innerHTML = page(tr("Para você"), sub, `<span class="status"><span class="spin"></span>${tr("Montando sugestões")}</span>`, skeleton());
  swr(key, "discover", { mode: MODE }, (d) => {
    const body = forYouBlocks(d);
    view.innerHTML = page(tr("Para você"), sub + (d.account ? tr(" e da sua conta") : ""), `<button class="btn" data-act="refresh-discover">${IC.refresh}${tr("Outras sugestões")}</button>`,
      body || emptyState(IC.spark, tr("Ainda sem base para sugerir"), tr("Entre com sua conta do YouTube, assista alguns vídeos no modo <b>{m}</b> ou adicione tópicos em Ajustes.", { m: MODE_NAME[MODE] }),
          `${ACCOUNT ? "" : `<button class="btn primary" data-act="login">${tr("Entrar com YouTube")}</button>`}<a class="btn" href="#/settings">${tr("Tópicos")}</a>`));
  }, 5 * 60000);
};

views.search = (p) => {
  const q = p.get("q") || "";
  $("#q").value = q;
  if (localStorage.getItem("searchType") === "playlists") {
    const kind = `<div class="seg"><button data-act="search-type" data-v="videos">${tr("Vídeos")}</button><button class="on">Playlists</button></div>`;
    const key = `searchpl:${q}`;
    if (!memo.has(key)) view.innerHTML = page(`“${esc(q)}”`, "Playlists", kind, skeleton(8));
    return swr(key, "searchPlaylists", { q }, (d) => {
      view.innerHTML = page(`“${esc(q)}”`, tr("{n} playlists", { n: d.items.length }), kind,
        d.items.length ? `<div class="grid">${d.items.map(plCard).join("")}</div>` : emptyState(IC.search, tr("Nenhuma playlist"), tr("Tente outras palavras.")));
    }, 10 * 60000);
  }
  const filt = localStorage.getItem("searchFilter") === "1";
  const key = `search:${q}:${MODE}:${filt}`;
  const actions = `<button class="btn ${filt ? "on" : ""}" data-act="search-filter">${filt ? IC.check : ""}${tr("Só {m}", { m: MODE_NAME[MODE] })}</button>
    <div class="seg"><button class="on">${tr("Vídeos")}</button><button data-act="search-type" data-v="playlists">Playlists</button></div>`;
  if (!memo.has(key)) view.innerHTML = page(`“${esc(q)}”`, tr("Resultados da busca"), actions, skeleton(8));
  swr(key, "search", { q, mode: MODE, filter: filt }, (d) => {
    view.innerHTML = page(`“${esc(q)}”`, tr("{n} vídeos", { n: d.items.length }), actions,
      d.items.length ? `<div class="grid">${d.items.map((v) => card(v)).join("")}</div>` : emptyState(IC.search, tr("Nada encontrado"), tr("Tente outras palavras.")));
  }, 10 * 60000);
};

views.later = () => {
  swr("later", "later", {}, (d) => {
    view.innerHTML = page(tr("Ver depois"), d.items.length ? tr("{n} vídeos guardados", { n: d.items.length }) : "", "",
      d.items.length ? `<div class="grid">${d.items.map((v) => card(v, { noHide: true })).join("")}</div>` :
        emptyState(IC.clock, tr("Nada guardado"), tr("Passe o mouse num vídeo e clique no relógio para guardar aqui.")));
  }, 0);
};

views.history = () => {
  const all = localStorage.getItem("histAll") === "1";
  swr(`history:${MODE}:${all}`, "history", { mode: MODE, all }, (d) => {
    const extra = (v) => `<div class="why"><span class="pill ${v.mode}" data-act="flip-mode" title="${tr("Mover para o outro modo (muda as sugestões)")}">${MODE_NAME[v.mode] || "?"} ⇄</span> &nbsp;<span data-act="forget" title="${tr("Remover do histórico")}">${tr("Remover")}</span></div>`;
    view.innerHTML = page(tr("Histórico"), tr("{n} vídeos. É daqui que saem as sugestões de cada modo.", { n: d.total }),
      `<div class="seg"><button data-act="hist-mode" class="${all ? "" : "on"}">${MODE_NAME[MODE]}</button><button data-act="hist-mode" class="${all ? "on" : ""}">${tr("Todos")}</button></div>
       <button class="icon-btn" data-act="clear-history" title="${tr("Limpar histórico")}">${IC.x}</button>`,
      d.items.length ? `<div class="grid">${d.items.map((v) => card(v, { noHide: true, extra })).join("")}</div>` :
        emptyState(IC.clock, tr("Nada por aqui"), tr("Os vídeos que você assistir aparecem aqui.")));
  }, 0);
};

views.channel = (p) => {
  const id = p.get("id");
  const key = `channel:${id}`;
  if (!memo.has(key)) view.innerHTML = page("", "", "", skeleton());
  swr(key, "channel", { id }, (d) => {
    const i = d.info || {};
    $("#tbTitle").textContent = i.name || tr("Canal"); Tabs.setTitle(i.name || tr("Canal"));
    $("#tbActions").innerHTML = `${d.subscribed ? modeSeg(id, d.mode) : ""}
      <button class="btn ${d.subscribed ? "" : "primary"}" data-act="${d.subscribed ? "unsub" : "sub"}" data-cid="${id}">${d.subscribed ? tr("Inscrito") : tr("Inscrever-se")}</button>
      <button class="icon-btn" data-act="block" data-cid="${id}" data-name="${esc(i.name)}" title="${tr("Bloquear canal")}">${IC.x}</button>`;
    const tab = p.get("tab") === "playlists" ? "playlists" : "videos";
    const tabs = `<div class="seg ch-tabs"><a class="${tab === "videos" ? "on" : ""}" href="#/channel?id=${id}">${tr("Vídeos")}</a><a class="${tab === "playlists" ? "on" : ""}" href="#/channel?id=${id}&tab=playlists">Playlists</a></div>`;
    view.innerHTML = `<div><div class="chhead">${i.avatar ? `<img src="${esc(i.avatar)}" alt="">` : ""}<div><h1>${esc(i.name || tr("Canal"))}</h1><p>${esc(i.handle || "")}</p></div><span class="flex"></span>${tabs}</div>
      <div class="grid" id="chGrid">${tab === "videos" ? d.items.map((v) => card(v, { noChannel: true })).join("") : skeleton(8).replace(/^<div class="grid">|<\/div>$/g, "")}</div></div>`;
    if (tab === "playlists") swr(`chpl:${id}`, "channelPlaylists", { id }, (r) => {
      const g = $("#chGrid"); if (g) g.innerHTML = r.items.length ? r.items.map(plCard).join("") : `<p style="color:var(--label2)">${tr("Este canal não tem playlists públicas.")}</p>`;
    }, 30 * 60000);
  }, 5 * 60000);
};

views.playlists = () => {
  swr("playlists", "playlists", {}, (d) => {
    const sec = (title, list, empty) => `<div class="sec">${title}</div>${list.length ? list.map(plCard).join("") : `<p class="sec-empty">${empty}</p>`}`;
    view.innerHTML = page("Playlists", tr("Cursos e séries com tempo total e quanto você já assistiu"), "",
      `<div class="grid">${sec(tr("Salvas no app"), d.saved, tr("Abra uma playlist e clique em “Salvar” para acompanhar o progresso aqui. Dica: cole o link de uma playlist na busca."))}
       ${d.loggedIn ? sec(tr("Da sua conta"), d.account, tr("Nenhuma playlist encontrada na sua conta.")) : ""}</div>`);
  }, 60000);
};

views.playlist = (p) => {
  const id = p.get("id");
  const key = `playlist:${id}`;
  if (!memo.has(key)) view.innerHTML = page("Playlist", "", "", skeleton(6));
  swr(key, "playlist", { id }, (d) => {
    const i = d.info;
    const pct = d.total ? Math.min(100, (d.watched / d.total) * 100) : 0;
    const start = d.next || d.items[0]?.id;
    const actions = `${start ? `<a class="btn primary" href="#/watch?v=${start}&list=${id}">${IC.list}${d.doneCount ? tr("Continuar") : tr("Assistir")}</a>` : ""}
      <button class="btn" data-act="pl-save" data-pl="${id}">${d.saved ? `${IC.check}${tr("Salva")}` : `${IC.plus}${tr("Salvar")}`}</button>
      <button class="icon-btn" data-act="pl-refresh" data-pl="${id}" title="${tr("Atualizar")}">${IC.refresh}</button>`;
    const rows = d.items.map((v, n) => {
      ITEMS.set(v.id, v);
      const vp = v.done ? 100 : v.dur ? Math.min(100, (v.pos / v.dur) * 100) : 0;
      return `<a class="pl-row${v.done ? " done" : ""}${v.id === d.next ? " next" : ""}" href="#/watch?v=${v.id}&list=${id}" data-id="${v.id}" draggable="false">
        <span class="pl-n">${n + 1}</span>
        <div class="thumb"><img loading="lazy" decoding="async" alt="" src="https://i.ytimg.com/vi/${v.id}/mqdefault.jpg">${v.length ? `<span class="badge">${esc(v.length)}</span>` : ""}${vp > 1 ? `<div class="prog"><i style="width:${vp}%"></i></div>` : ""}</div>
        <div class="meta"><div class="title">${esc(v.title)}</div><div class="sub">${esc(v.channel)}</div></div>
        <button class="pl-check ${v.done ? "on" : ""}" data-act="watched" title="${v.done ? tr("Desmarcar") : tr("Marcar como assistido")}">${IC.done}</button></a>`;
    }).join("");
    view.innerHTML = page(esc(i.title), [esc(i.channel), tr("{n} vídeos", { n: d.items.length })].filter(Boolean).join(" · "), actions,
      `<div class="pl-stats">
        <div><b>${fmtDur(d.total)}</b><span>${tr("tempo total")}</span></div>
        <div><b>${fmtDur(d.watched)}</b><span>${tr("assistido")}</span></div>
        <div><b>${fmtDur(Math.max(0, d.total - d.watched))}</b><span>${tr("falta")}</span></div>
        <div><b>${d.doneCount}/${d.items.length}</b><span>${tr("vídeos vistos")}</span></div>
        <div class="pl-bar"><i style="width:${pct}%"></i></div><em>${Math.round(pct)}%</em>
      </div>
      <div class="pl-list">${rows}</div>`);
  }, 5 * 60000);
};

const modeSeg = (id, m) => `<div class="seg" data-cid="${id}">${[["auto", "Auto"], ["study", "Focus"], ["daily", "Standard"], ["both", tr("Ambos")]].map(([v, l]) => `<button data-act="ch-mode" data-v="${v}" class="${(m || "auto") === v ? "on" : ""}">${l}</button>`).join("")}</div>`;

views.channels = () => {
  swr("channels", "channels", {}, (d) => {
    const rows = d.channels.map((c) => {
      const res = c.resolved.map((m) => `<span class="pill ${m}">${MODE_NAME[m]}</span>`).join(" ");
      const auto = c.mode === "auto" ? (c.loaded ? ` · ${tr("{n}% programação", { n: Math.round(c.ratio * 100) })}` : ` · ${tr("analisando…")}`) : "";
      return `<div class="frow crow">${c.avatar ? `<img loading="lazy" src="${esc(c.avatar)}" alt="">` : '<div class="av"></div>'}
        <div class="lbl"><a href="#/channel?id=${c.id}"><b>${esc(c.name || c.id)}</b></a><small>${res}${auto}</small></div>
        ${modeSeg(c.id, c.mode)}<button class="x" data-act="unsub" data-cid="${c.id}" title="${tr("Remover canal")}">${IC.x}</button></div>`;
    }).join("");
    const blocked = Object.entries(d.blocked || {});
    view.innerHTML = page(tr("Canais"), tr("{n} inscrições", { n: d.channels.length }), "", `<div>
      ${accountGroup()}
      <div class="group-h">${tr("Adicionar canal")}</div>
      <div class="group"><form class="frow" id="addCh"><input class="input" name="q" placeholder="${tr("@handle, link do canal ou ID")}"><button class="btn primary">${tr("Adicionar")}</button></form></div>
      <div class="group-h">${tr("Seus canais")}</div>
      <div class="group">${rows || `<div class="frow"><span class="lbl" style="color:var(--label2)">${tr("Nenhum canal ainda.")}</span></div>`}</div>
      <p class="hint">${tr("<b>Auto</b> decide pelo conteúdo do canal (programação → Focus). <b>Ambos</b> aparece nos dois modos.")}</p>
      <div class="group-h">${tr("Importar do Google Takeout")}</div>
      <div class="group"><div class="frow col"><label class="drop" id="drop"><input type="file" id="file" accept=".zip,.csv,.json,.html" hidden>${IC.tray}<span>${tr("Solte aqui o <b>.zip</b> do Takeout, ou clique para escolher")}</span></label></div></div>
      <p class="hint">${tr("Alternativa ao login: em takeout.google.com marque só “YouTube e YouTube Music”, histórico em JSON.")}</p>
      ${blocked.length ? `<div class="group-h">${tr("Bloqueados")}</div><div class="group">${blocked.map(([id, n]) => `<div class="frow"><span class="lbl">${esc(n || id)}</span><button class="btn" data-act="unblock" data-cid="${id}">${tr("Desbloquear")}</button></div>`).join("")}</div>` : ""}
      </div>`, true);
    if (d.refreshing) setTimeout(() => { if (location.hash.startsWith("#/channels")) { memo.delete("channels"); route(); } }, 2000);
  }, 0);
};

function accountGroup() {
  if (!ACCOUNT) return `<div class="group-h">${tr("Conta do YouTube")}</div><div class="group"><div class="frow">
    <div class="lbl">${tr("Entrar com sua conta")}<small>${tr("Traz suas inscrições e seu histórico, as sugestões passam a usar o algoritmo da sua conta, e o que você assistir aqui entra no seu histórico do YouTube.")}</small></div>
    <button class="btn primary" data-act="login">${tr("Entrar")}</button></div>
    <div class="frow"><div class="lbl">${tr("Não conseguiu entrar? Importe o login do seu navegador")}<small>${tr("No Chrome/Edge, com o YouTube aberto e logado, exporte os cookies de youtube.com com a extensão “Get cookies.txt LOCALLY” e escolha o arquivo aqui. Ele fica só neste PC; depois apague o arquivo exportado.")}</small></div>
    <label class="btn">${tr("Importar arquivo")}<input type="file" id="cookieFile" accept=".txt,.json" hidden></label></div></div>`;
  return `<div class="group-h">${tr("Conta do YouTube")}</div><div class="group"><div class="frow crow">
    ${ACCOUNT.avatar ? `<img src="${esc(ACCOUNT.avatar)}" alt="">` : '<div class="av"></div>'}
    <div class="lbl"><b>${esc(ACCOUNT.name)}</b><small>${esc(ACCOUNT.handle || "")} · ${tr("sincronizado {t}", { t: relTime(ACCOUNT.syncedAt) })}</small></div>
    <button class="btn" data-act="sync">${IC.refresh}${tr("Sincronizar")}</button><button class="btn" data-act="logout">${tr("Sair")}</button></div></div>`;
}

views.settings = () => {
  swr("settings", "settings", {}, (s) => {
    SETTINGS = s;
    const sw = (k, t, h) => `<label class="frow"><span class="lbl">${t}<small>${h}</small></span><input type="checkbox" class="switch" data-set="${k}" ${s[k] ? "checked" : ""}></label>`;
    const sel = (k, t, h, opts) => `<label class="frow"><span class="lbl">${t}${h ? `<small>${h}</small>` : ""}</span><select data-set="${k}">${opts.map(([v, l]) => `<option value="${v}" ${String(s[k]) === String(v) ? "selected" : ""}>${l}</option>`).join("")}</select></label>`;
    const topicsBox = (m, rows) => `<div class="frow col"><span class="lbl">${tr("Tópicos de")} <b style="color:var(--${m})">${MODE_NAME[m]}</b>${m === "study" ? `<small>${tr("Um por linha. O Alterna.ai busca esses temas além do seu histórico.")}</small>` : ""}</span><textarea data-topics="${m}" rows="${rows}">${esc((s.topics?.[m] || []).join("\n"))}</textarea></div>`;
    view.innerHTML = page(tr("Ajustes"), "", "", `<div>
      ${accountGroup()}
      <div class="group-h">${tr("Aparência")}</div>
      <div class="group">
        ${sel("theme", tr("Tema"), tr("Também dá para trocar pelo botão ao lado da sua conta."), [["system", tr("Automático (segue o Windows)")], ["dark", tr("Escuro")], ["light", tr("Claro")]])}
        ${sel("lang", tr("Idioma"), tr("Idioma do app e do YouTube."), [["pt", "Português"], ["en", "English"]])}
      </div>
      <div class="group-h">${tr("Cor de cada modo")}</div>
      <div class="group">${colorRow("study")}${colorRow("daily")}</div>
      <div class="group-h">${tr("Links do navegador")}</div>
      <div class="group">
        <div class="frow"><span class="lbl">${tr("Abrir links do YouTube no Alterna.ai")}<small>${tr("Instale a extensão Violentmonkey ou Tampermonkey no navegador, crie um script novo e cole o conteúdo copiado. Links do YouTube passam a abrir aqui.")}</small></span><button class="btn" data-act="copy-script">${tr("Copiar script")}</button></div>
        <div class="frow"><span class="lbl">${tr("Sem extensão: favorito de um clique")}<small>${tr("Crie um favorito no navegador com o endereço copiado. Clicar nele numa página do YouTube abre o vídeo aqui.")}</small></span><button class="btn" data-act="copy-bookmarklet">${tr("Copiar favorito")}</button></div>
      </div>
      <p class="hint">${tr("Também funciona arrastar um link para a janela ou colar com Ctrl+V.")}</p>
      <div class="group-h">${tr("Desempenho")}</div>
      <div class="group">
        ${sw("smoothScroll", tr("Rolagem suave"), tr("A roda do mouse rola com animação, como no Mac. Touchpads continuam com a rolagem do Windows."))}
        <label class="frow"><span class="lbl">${tr("Aceleração de hardware")}<small id="gpuInfo">${tr("Usa a placa de vídeo para desenhar a interface e os vídeos.")}</small></span>
          <button class="btn" data-act="relaunch" id="gpuRestart" hidden>${tr("Reiniciar")}</button><input type="checkbox" class="switch" data-set="gpu" ${s.gpu !== false ? "checked" : ""}></label>
      </div>
      <div class="group-h">${tr("Feed")}</div>
      <div class="group">
        ${sw("hideWatched", tr("Esconder vídeos já assistidos"), tr("Saem do feed quando você vê mais de 90%."))}
        ${sw("originalTitles", tr("Títulos originais"), tr("Evita os títulos traduzidos automaticamente pelo YouTube nas inscrições."))}
        ${sel("minSeconds", tr("Duração mínima"), tr("Shorts nunca aparecem; isso esconde também vídeos curtos."), [[0, tr("Sem limite")], [61, "1 min"], [180, "3 min"], [300, "5 min"], [600, "10 min"]])}
      </div>
      <div class="group-h">${tr("Player")}</div>
      <div class="group">${sw("adblock", tr("Bloquear anúncios"), tr("Remove propagandas antes, durante e depois dos vídeos. Vale para o próximo vídeo que você abrir."))}</div>
      <div class="group-h">${tr("Sugestões")}</div>
      <div class="group">
        <div class="frow"><span class="lbl">${tr("Meu perfil")}<small>${tr("O que você estuda e o que curte.")}</small></span><a class="btn" href="#/profile">${tr("Editar")}</a></div>
        ${sw("useAccountHome", tr("Usar as recomendações da conta"), tr("Com login, pega a página inicial do YouTube, tira os Shorts e separa por modo."))}
        ${s.profile?.topics?.length ? "" : sw("studyStrict", tr("Focus estrito"), tr("No modo Focus, só vídeos que parecem de programação."))}
        ${sw("autoplayNext", tr("Tocar o próximo automaticamente"), tr("Ao terminar, toca o primeiro de “A seguir”, do mesmo modo."))}
        ${s.profile?.topics?.length ? "" : `${topicsBox("study", 4)}${topicsBox("daily", 3)}`}
        <div class="frow col" ${s.profile?.topics?.length ? "hidden" : ""}><span class="lbl">${tr("Palavras que contam como estudo")}<small>${tr("Temas ou canais que o detector não reconhece.")}</small></span><textarea data-terms rows="2">${esc((s.studyTerms || []).join("\n"))}</textarea></div>
      </div>
      <div class="group-h">${tr("Dados")}</div>
      <div class="group"><div class="frow"><span class="lbl">${tr("Seus dados ficam só neste PC")}<small>%APPDATA%\\Alterna.ai</small></span><button class="btn" data-act="export">${tr("Exportar backup")}</button><button class="btn danger" data-act="clear-history">${tr("Limpar histórico")}</button></div></div>
      <div class="group-h">${tr("Atalhos")}</div>
      <div class="group"><div class="kbd-list">
        <kbd>M</kbd><span>${tr("Alternar Focus / Standard")}</span><kbd>/</kbd><span>${tr("Buscar")}</span><kbd>Esc</kbd><span>${tr("Voltar no player (o vídeo vira aba)")}</span>
        <kbd>Ctrl T · W · Tab</kbd><span>${tr("Nova aba / fechar aba / trocar de aba")}</span>
        <kbd>I</kbd><span>${tr("Informações e “A seguir” no player")}</span><kbd>N</kbd><span>${tr("Próximo vídeo")}</span><kbd>F</kbd><span>${tr("Tela cheia")}</span>
        <kbd>K · J · L</kbd><span>${tr("Pausar, voltar e avançar 10 s (atalhos do YouTube)")}</span></div></div>
      </div>`, true);
    showGpuStatus();
  }, 0);
};

async function showGpuStatus() {
  const st = await call("gpuStatus").catch(() => null);
  const el = $("#gpuInfo"), btn = $("#gpuRestart");
  if (!st || !el) return;
  const want = SETTINGS.gpu !== false;
  if (want !== st.enabled) { el.textContent = tr("Reinicie o Alterna.ai para aplicar."); btn.hidden = false; return; }
  const parts = [st.compositing && tr("interface"), st.raster && tr("desenho"), st.video && tr("vídeo")].filter(Boolean);
  el.textContent = st.enabled
    ? (parts.length ? tr("Ativa na GPU: {p}.", { p: parts.join(", ") }) : tr("Ligada, mas o Windows/driver não liberou a GPU (rodando no processador)."))
    : tr("Desligada: tudo é desenhado pelo processador.");
}

const onboarding = () => `<div class="empty"><div class="ic">${IC.yt}</div><h2>${tr("YouTube, do seu jeito")}</h2>
  <p>${tr('Sem Shorts e sem página inicial maluca. Só os seus canais, separados em <b style="color:var(--study)">Focus</b> e <b style="color:var(--daily)">Standard</b>.')}</p>
  <div class="steps"><div><b>1</b>${tr("Entre com sua conta: inscrições e histórico vêm sozinhos.")}</div><div><b>2</b>${tr("O Alterna.ai separa os canais por modo (dá para ajustar).")}</div><div><b>3</b>${tr("Aperte M para alternar entre os modos.")}</div></div>
  <div class="row"><button class="btn primary" data-act="login">${tr("Entrar com YouTube")}</button><a class="btn" href="#/channels">${tr("Adicionar canais manualmente")}</a></div></div>`;
