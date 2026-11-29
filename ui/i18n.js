"use strict";
/* Português / English. O texto em português é a chave: tr("Inscrições") → "Subscriptions" quando o idioma é inglês. */
let LANG = localStorage.getItem("lang") || "pt";

const EN = {
  // navegação e barra
  "Biblioteca": "Library", "Inscrições": "Subscriptions", "Para você": "For you", "Música": "Music", "Ver depois": "Watch later",
  "Histórico": "History", "Canais": "Channels", "Gerenciar": "Manage", "Ajustes": "Settings", "Buscar": "Search", "Voltar": "Back",
  "Avançar": "Forward", "Nova aba": "New tab", "Nova aba (Ctrl+T)": "New tab (Ctrl+T)", "Fechar aba": "Close tab", "Minimizar": "Minimize",
  "Maximizar": "Maximize", "Fechar": "Close", "Modo": "Mode", "Idioma": "Language", "Mudar para inglês": "Switch to Portuguese",
  "Entrar": "Sign in", "no YouTube": "to YouTube", "Conta do YouTube": "YouTube account", "Nenhum canal neste modo": "No channels in this mode",
  "Nenhum canal ainda": "No channels yet",
  // player
  "Voltar (Esc) — o vídeo vira uma aba": "Back (Esc) — the video becomes a tab", "Fechar vídeo": "Close video",
  "Marcar como assistido": "Mark as watched", "Abrir no navegador": "Open in browser", "Informações e próximos (I)": "Info and up next (I)",
  "A seguir": "Up next", "Nesta playlist": "In this playlist", "Nada relacionado neste modo.": "Nothing related in this mode.",
  "Inscrito": "Subscribed", "Inscrever-se": "Subscribe", "Mostrar mais": "Show more", "Mostrar menos": "Show less",
  "Shorts bloqueados": "Shorts are blocked", "{n} vistos": "{n} watched", "Guardado em Ver depois": "Saved to Watch later",
  "Removido de Ver depois": "Removed from Watch later", "Marcado como assistido": "Marked as watched", "Desmarcado": "Unmarked",
  "Desmarcar assistido": "Unmark as watched", "Desmarcar": "Unmark", "Assistido": "Watched", "Não tenho interesse": "Not interested",
  "AO VIVO": "LIVE", "EM BREVE": "UPCOMING", "Abrir em nova aba": "Open in new tab", "Aberto em nova aba": "Opened in a new tab",
  "Copiar link": "Copy link", "Link copiado": "Link copied", "Não é um link do YouTube": "That is not a YouTube link",
  // datas
  "Hoje": "Today", "Ontem": "Yesterday", "Esta semana": "This week", "Este mês": "This month", "Mais antigos": "Older",
  // perfil
  "Arraste para ajustar a largura": "Drag to resize",
  "Mais de {t}": "More from {t}", "Não quero ver": "Never show me", "Palavras separadas por vírgula. Ex.: ENEM, react": "Comma-separated words. E.g. exam prep, react",
  "A partir do que você estuda": "Based on what you study",
  "Meu perfil": "My profile", "Os temas abaixo decidem o que aparece em Focus e em Standard.": "These topics decide what shows up in Focus and in Standard.", "Mover para Standard": "Move to Standard", "Mover para Focus": "Move to Focus", "Sugerir pelo meu histórico": "Suggest from my history", "Analisado só neste computador. Nada muda até você salvar.": "Analysed only on this computer. Nothing changes until you save.", "Analisando…": "Analysing…", "Sugerir": "Suggest", "O que você estuda": "What you study", "Ex.: ENEM, enfermagem, violão": "E.g. calculus, nursing, guitar", "O que você curte no tempo livre": "What you enjoy in your free time", "Ex.: futebol, maquiagem, xadrez": "E.g. football, makeup, chess", "Está certo, salvar": "Looks right, save", "Confira os temas sugeridos, mova ou apague o que estiver errado.": "Check the suggested topics, move or delete what is wrong.", "Ainda não há histórico suficiente. Escreva os temas abaixo.": "Not enough history yet. Type your topics below.", "Perfil salvo": "Profile saved", "Isso não é estudo": "This is not study", "Isso é estudo": "This is study", "Marcado como estudo": "Marked as study", "Marcado como lazer": "Marked as leisure", "Ajuste o app ao que você estuda e curte": "Tune the app to what you study and enjoy", "Leva um minuto e dá para mudar depois.": "Takes a minute and you can change it later.", "Montar meu perfil": "Set up my profile", "O que você estuda e o que curte.": "What you study and what you enjoy.",
  // telas
  "Modo focus": "Focus mode", "Modo standard": "Standard mode", "O que vamos aprender hoje?": "What are we learning today?", "O que vamos ver hoje?": "What are we watching today?",
  "Bem-vindo ao Alterna.ai": "Welcome to Alterna.ai", "Atualizando {n} canais": "Updating {n} channels", "Modo {m} · {n} vídeos": "{m} mode · {n} videos",
  "Atualizar": "Refresh", "Carregando seus canais…": "Loading your channels…", "Tudo em dia": "All caught up", "Só um instante.": "Just a moment.",
  "Nenhum vídeo novo nos canais de <b>{m}</b>. Ajuste quais canais aparecem aqui em Canais.": "No new videos from your <b>{m}</b> channels. Choose which channels show up here in Channels.",
  "Gerenciar canais": "Manage channels",
  "Programação, a partir do que você estuda": "Programming, based on what you study",
  "Todo o resto, a partir do que você assiste": "Everything else, based on what you watch",
  " e da sua conta": " and your account", "Montando sugestões": "Building suggestions", "Outras sugestões": "Other suggestions",
  "Buscando": "Searching", "Porque você gosta de {t}": "Because you like {t}", "Porque você assiste {t}": "Because you watch {t}",
  "Achamos que você pode gostar disso": "We think you might like this", "Ver mais": "See more", "Ver menos": "See less",
  "Porque você viu “{t}”": "Because you watched “{t}”", "Do seu YouTube": "From your YouTube", "Tópico: {t}": "Topic: {t}",
  "Das suas inscrições": "From your subscriptions",
  "Ainda sem base para sugerir": "Nothing to go on yet",
  "Entre com sua conta do YouTube, assista alguns vídeos no modo <b>{m}</b> ou adicione tópicos em Ajustes.": "Sign in to YouTube, watch a few videos in <b>{m}</b> mode or add topics in Settings.",
  "Entrar com YouTube": "Sign in with YouTube", "Tópicos": "Topics",
  "Vídeos": "Videos", "Só {m}": "{m} only", "Resultados da busca": "Search results", "{n} vídeos": "{n} videos", "{n} playlists": "{n} playlists",
  "Nenhuma playlist": "No playlists", "Tente outras palavras.": "Try different words.", "Nada encontrado": "Nothing found",
  "{n} vídeos guardados": "{n} saved videos", "Nada guardado": "Nothing saved",
  "Passe o mouse num vídeo e clique no relógio para guardar aqui.": "Hover a video and click the clock to save it here.",
  "Mover para o outro modo (muda as sugestões)": "Move to the other mode (changes suggestions)", "Remover do histórico": "Remove from history",
  "Remover": "Remove", "{n} vídeos. É daqui que saem as sugestões de cada modo.": "{n} videos. Suggestions for each mode come from here.",
  "Todos": "All", "Limpar histórico": "Clear history", "Nada por aqui": "Nothing here", "Os vídeos que você assistir aparecem aqui.": "Videos you watch will show up here.",
  "Canal": "Channel", "Bloquear canal": "Block channel", "Este canal não tem playlists públicas.": "This channel has no public playlists.",
  "Cursos e séries com tempo total e quanto você já assistiu": "Courses and series with total time and how much you've watched",
  "Salvas no app": "Saved in the app",
  "Abra uma playlist e clique em “Salvar” para acompanhar o progresso aqui. Dica: cole o link de uma playlist na busca.": "Open a playlist and click “Save” to track it here. Tip: paste a playlist link into search.",
  "Da sua conta": "From your account", "Nenhuma playlist encontrada na sua conta.": "No playlists found in your account.",
  "Continuar": "Continue", "Assistir": "Watch", "Salva": "Saved", "Salvar": "Save", "tempo total": "total time", "assistido": "watched",
  "falta": "left", "vídeos vistos": "videos watched", "{a} de {b}": "{a} of {b}", "Playlist salva em Playlists": "Playlist saved",
  "Removida das salvas": "Removed from saved",
  "Ambos": "Both", "{n}% programação": "{n}% programming", "analisando…": "analyzing…", "Remover canal": "Remove channel",
  "{n} inscrições": "{n} subscriptions", "Adicionar canal": "Add channel", "@handle, link do canal ou ID": "@handle, channel link or ID",
  "Adicionar": "Add", "Seus canais": "Your channels", "Nenhum canal ainda.": "No channels yet.",
  "<b>Auto</b> decide pelo conteúdo do canal (programação → Focus). <b>Ambos</b> aparece nos dois modos.": "<b>Auto</b> decides from the channel's content (programming → Focus). <b>Both</b> shows up in both modes.",
  "Importar do Google Takeout": "Import from Google Takeout", "Solte aqui o <b>.zip</b> do Takeout, ou clique para escolher": "Drop the Takeout <b>.zip</b> here, or click to choose",
  "Alternativa ao login: em takeout.google.com marque só “YouTube e YouTube Music”, histórico em JSON.": "Alternative to signing in: on takeout.google.com select only “YouTube and YouTube Music”, history as JSON.",
  "Bloqueados": "Blocked", "Desbloquear": "Unblock",
  // conta
  "Entrar com sua conta": "Sign in with your account",
  "Traz suas inscrições e seu histórico, as sugestões passam a usar o algoritmo da sua conta, e o que você assistir aqui entra no seu histórico do YouTube.": "Brings in your subscriptions and history, suggestions use your account's algorithm, and what you watch here goes into your YouTube history.",
  "Não conseguiu entrar? Importe o login do seu navegador": "Couldn't sign in? Import your browser's login",
  "No Chrome/Edge, com o YouTube aberto e logado, exporte os cookies de youtube.com com a extensão “Get cookies.txt LOCALLY” e escolha o arquivo aqui. Ele fica só neste PC; depois apague o arquivo exportado.": "In Chrome/Edge, signed in to YouTube, export youtube.com cookies with the “Get cookies.txt LOCALLY” extension and pick the file here. It stays on this PC; delete the exported file afterwards.",
  "Importar arquivo": "Import file", "sincronizado {t}": "synced {t}", "Sincronizar": "Sync", "Sair": "Sign out",
  "Entre na sua conta Google na janela que abriu": "Sign in to your Google account in the window that opened",
  "Login não concluído. Se o Google bloqueou, use “Importar arquivo” em Ajustes → Conta.": "Sign-in not completed. If Google blocked it, use “Import file” in Settings → Account.",
  "Conectado: {c} canais e {h} vídeos do histórico": "Connected: {c} channels and {h} history videos",
  "Sincronizando": "Syncing", "Sincronizado: +{c} canais, +{h} vídeos": "Synced: +{c} channels, +{h} videos",
  "Sair da conta?": "Sign out?", "O Alterna.ai continua com seus canais e histórico locais.": "Alterna.ai keeps your local channels and history.",
  "Você saiu da conta": "Signed out", "Importando login…": "Importing login…", "Conectado como {n}: {c} canais e {h} vídeos": "Connected as {n}: {c} channels and {h} videos",
  // ajustes
  "Aparência": "Appearance", "Tema": "Theme", "Também dá para trocar pelo botão ao lado da sua conta.": "You can also switch it with the button next to your account.",
  "Automático (segue o Windows)": "Automatic (follows Windows)", "Escuro": "Dark", "Claro": "Light", "Automático": "Automatic",
  "Tema: {t} (clique para trocar)": "Theme: {t} (click to switch)", "Tema {t}": "{t} theme", "Idioma do app e do YouTube.": "Language for the app and YouTube.",
  "Cor de cada modo": "Color for each mode", "Outra cor": "Custom color",
  "Azul": "Blue", "Índigo": "Indigo", "Roxo": "Purple", "Rosa": "Pink", "Vermelho": "Red", "Laranja": "Orange", "Amarelo": "Yellow",
  "Verde": "Green", "Menta": "Mint", "Ciano": "Cyan", "Grafite": "Graphite",
  "Desempenho": "Performance", "Rolagem suave": "Smooth scrolling",
  "A roda do mouse rola com animação, como no Mac. Touchpads continuam com a rolagem do Windows.": "The mouse wheel scrolls with animation, like on a Mac. Touchpads keep Windows scrolling.",
  "Aceleração de hardware": "Hardware acceleration", "Usa a placa de vídeo para desenhar a interface e os vídeos.": "Uses the graphics card to draw the interface and videos.",
  "Reiniciar": "Restart", "Reinicie o Alterna.ai para aplicar.": "Restart Alterna.ai to apply.", "Reinicie o Alterna.ai para aplicar": "Restart Alterna.ai to apply",
  "Ativa na GPU: {p}.": "Active on the GPU: {p}.", "interface": "interface", "desenho": "rendering", "vídeo": "video",
  "Ligada, mas o Windows/driver não liberou a GPU (rodando no processador).": "On, but Windows/the driver didn't allow the GPU (running on the CPU).",
  "Desligada: tudo é desenhado pelo processador.": "Off: everything is drawn by the CPU.",
  "Feed": "Feed", "Esconder vídeos já assistidos": "Hide watched videos", "Saem do feed quando você vê mais de 90%.": "They leave the feed once you've seen over 90%.",
  "Títulos originais": "Original titles", "Evita os títulos traduzidos automaticamente pelo YouTube nas inscrições.": "Avoids YouTube's auto-translated titles in subscriptions.",
  "Duração mínima": "Minimum length", "Shorts nunca aparecem; isso esconde também vídeos curtos.": "Shorts never show up; this also hides short videos.",
  "Sem limite": "No limit", "Player": "Player", "Bloquear anúncios": "Block ads",
  "Remove propagandas antes, durante e depois dos vídeos. Vale para o próximo vídeo que você abrir.": "Removes ads before, during and after videos. Applies to the next video you open.",
  "Sugestões": "Suggestions", "Usar as recomendações da conta": "Use account recommendations",
  "Com login, pega a página inicial do YouTube, tira os Shorts e separa por modo.": "When signed in, takes YouTube's home page, removes Shorts and splits it by mode.",
  "Focus estrito": "Strict Focus", "No modo Focus, só vídeos que parecem de programação.": "In Focus mode, only videos that look like programming.",
  "Tocar o próximo automaticamente": "Autoplay next", "Ao terminar, toca o primeiro de “A seguir”, do mesmo modo.": "When a video ends, plays the first one in “Up next”, from the same mode.",
  "Tópicos de": "Topics for", "Um por linha. O Alterna.ai busca esses temas além do seu histórico.": "One per line. Alterna.ai searches these on top of your history.",
  "Palavras que contam como estudo": "Words that count as study", "Temas ou canais que o detector não reconhece.": "Topics or channels the detector doesn't recognize.",
  "Links do navegador": "Browser links", "Abrir links do YouTube no Alterna.ai": "Open YouTube links in Alterna.ai",
  "Instale a extensão Violentmonkey ou Tampermonkey no navegador, crie um script novo e cole o conteúdo copiado. Links do YouTube passam a abrir aqui.": "Install the Violentmonkey or Tampermonkey extension in your browser, create a new script and paste the copied content. YouTube links will open here.",
  "Copiar script": "Copy script", "Sem extensão: favorito de um clique": "No extension: one-click bookmark",
  "Crie um favorito no navegador com o endereço copiado. Clicar nele numa página do YouTube abre o vídeo aqui.": "Create a browser bookmark with the copied address. Clicking it on a YouTube page opens the video here.",
  "Copiar favorito": "Copy bookmark",
  "Também funciona arrastar um link para a janela ou colar com Ctrl+V.": "You can also drag a link onto the window or paste it with Ctrl+V.",
  "Script copiado": "Script copied", "Endereço do favorito copiado": "Bookmark address copied",
  "Dados": "Data", "Seus dados ficam só neste PC": "Your data stays on this PC", "Exportar backup": "Export backup",
  "Atalhos": "Shortcuts", "Alternar Focus / Standard": "Switch Focus / Standard", "Voltar no player (o vídeo vira aba)": "Back in the player (video becomes a tab)",
  "Informações e “A seguir” no player": "Info and “Up next” in the player", "Próximo vídeo": "Next video", "Tela cheia": "Full screen",
  "Pausar, voltar e avançar 10 s (atalhos do YouTube)": "Pause, back and forward 10 s (YouTube shortcuts)",
  "Nova aba / fechar aba / trocar de aba": "New tab / close tab / switch tabs", "Salvo": "Saved",
  // primeiros passos e erros
  "YouTube, do seu jeito": "YouTube, your way",
  "Sem Shorts e sem página inicial maluca. Só os seus canais, separados em <b style=\"color:var(--study)\">Focus</b> e <b style=\"color:var(--daily)\">Standard</b>.": "No Shorts and no chaotic home page. Just your channels, split into <b style=\"color:var(--study)\">Focus</b> and <b style=\"color:var(--daily)\">Standard</b>.",
  "Entre com sua conta: inscrições e histórico vêm sozinhos.": "Sign in: subscriptions and history come along.",
  "O Alterna.ai separa os canais por modo (dá para ajustar).": "Alterna.ai sorts channels by mode (you can adjust it).",
  "Aperte M para alternar entre os modos.": "Press M to switch modes.", "Adicionar canais manualmente": "Add channels manually",
  "Não deu para carregar": "Couldn't load", "Tentar de novo": "Try again", "Cancelar": "Cancel", "Limpar": "Clear", "Bloquear": "Block",
  "Limpar histórico?": "Clear history?", "As sugestões do Alterna.ai recomeçam do zero. Seu histórico no YouTube não é apagado.": "Alterna.ai suggestions start over. Your YouTube history isn't deleted.",
  "Histórico limpo": "History cleared", "Bloquear canal?": "Block channel?", "Ele some de todas as sugestões e buscas.": "It disappears from all suggestions and searches.",
  "Canal bloqueado": "Channel blocked", "Movido para {m}": "Moved to {m}", "Não vai aparecer de novo": "Won't show up again",
  "Atualizando canais…": "Updating channels…", "Adicionado aos seus canais": "Added to your channels", "Canal removido": "Channel removed",
  "{n} adicionado": "{n} added", "Importando…": "Importing…", "Importado: {c} canais e {h} vídeos": "Imported: {c} channels and {h} videos",
  "Canal não encontrado": "Channel not found", "Nenhum cookie do YouTube/Google encontrado no arquivo": "No YouTube/Google cookie found in the file",
  "Os cookies foram importados, mas o YouTube não reconheceu o login (exporte de novo com o YouTube aberto e logado)": "Cookies were imported, but YouTube didn't accept the login (export again while signed in)",
  // música
  "Faixa anterior": "Previous track", "Tocar ou pausar": "Play or pause", "Próxima faixa": "Next track", "Fechar música": "Close music",
};

function tr(s, vars) {
  let out = LANG === "en" ? (EN[s] ?? s) : s;
  if (vars) out = out.replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? m);
  return out;
}

/** textos fixos do HTML: data-i18n (texto), data-i18n-title (dica + rótulo), data-i18n-ph (placeholder) */
function applyStaticI18n() {
  document.documentElement.lang = LANG === "en" ? "en" : "pt-BR";
  for (const el of document.querySelectorAll("[data-i18n]")) el.textContent = tr(el.dataset.i18n);
  for (const el of document.querySelectorAll("[data-i18n-title]")) { el.title = tr(el.dataset.i18nTitle); el.setAttribute("aria-label", el.title); }
  for (const el of document.querySelectorAll("[data-i18n-ph]")) el.placeholder = tr(el.dataset.i18nPh);
}
applyStaticI18n();
