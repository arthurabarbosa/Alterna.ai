// Interesses reconhecidos pelo "Para você". Cada um tem um nome (pt/en), um padrão para achar no título
// (sem acento, minúsculo) e a busca usada para trazer vídeos novos sobre o assunto.
const { norm } = require("./classify");

const def = (key, mode, pt, en, re, qpt = pt, qen = en) => ({ key, mode, pt, en, re, qpt, qen });

const TOPICS = [
  // ------------------------------------------------------------ Study
  def("python", "study", "Python", "Python", /\bpython\b|\bdjango\b|\bflask\b|\bpandas\b|\bfastapi\b/),
  def("web", "study", "desenvolvimento web", "web development", /javascript|typescript|\bjs\b|\breact\b|next\.?js|node\.?js|\bcss\b|\bhtml\b|front[ -]?end|full[ -]?stack|svelte|angular|\bvue\b/, "desenvolvimento web", "web development"),
  def("rust", "study", "Rust", "Rust", /\brust\b|rustlang/, "rust programação", "rust programming"),
  def("cpp", "study", "C e C++", "C and C++", /c\+\+|linguagem c\b|\bem c\b|\bin c\b|ponteiros?|\bpointers?\b/, "linguagem C", "C programming"),
  def("java", "study", "Java", "Java", /\bjava\b|\bkotlin\b|spring boot/),
  def("linux", "study", "Linux", "Linux", /\blinux\b|ubuntu|\bfedora\b|arch linux|\bkernel\b|\bbash\b|terminal|\bunix\b|neovim|\bvim\b/),
  def("ai", "study", "inteligência artificial", "artificial intelligence", /inteligencia artificial|machine learning|deep learning|redes? neura|neural|\bllms?\b|chatgpt|claude|copilot|\bai\b|\bia\b|agentes?/),
  def("design", "study", "system design e arquitetura", "system design and architecture", /system design|design de sistemas|arquitetura|architecture|microservi|escalabilidade|scalability/, "system design", "system design"),
  def("algorithms", "study", "algoritmos", "algorithms", /algoritmo|algorithm|estrutura de dados|data structure|leetcode|big o\b|recursao|recursion/),
  def("gamedev", "study", "criação de jogos", "game development", /\bgodot\b|\bunity\b|unreal|game ?dev|criar? (um )?jogos?|criando (um )?jogo|make (a )?game|roblox.*(lua|luau|script|dev|studio)|(lua|luau|script|studio).*roblox|game engine/, "como criar jogos", "game development"),
  def("data", "study", "bancos de dados", "databases", /\bsql\b|postgres|mysql|sqlite|mongodb|redis|banco de dados|database/),
  def("devops", "study", "DevOps e cloud", "DevOps and cloud", /docker|kubernetes|devops|terraform|\baws\b|\bazure\b|cloud/),
  def("career", "study", "carreira em tecnologia", "tech careers", /carreira|mercado|entrevista|interview|emprego|vaga|salario|programador junior/, "carreira programador", "programmer career"),

  // ------------------------------------------------------------ Standard
  def("chess", "daily", "xadrez", "chess", /xadrez|\bchess\b|gambito|gambit|magnus carlsen|hikaru|xeque.mate|checkmate|enxadrista|grande mestre/),
  def("roblox", "daily", "Roblox", "Roblox", /\broblox\b/),
  def("minecraft", "daily", "Minecraft", "Minecraft", /minecraft/),
  def("gta", "daily", "GTA", "GTA", /\bgta\b|grand theft auto/, "GTA 6 gameplay", "GTA 6 gameplay"),
  def("fps", "daily", "jogos de tiro", "shooters", /call of duty|warzone|black ops|\bmw ?\d\b|modern warfare|\bdmz\b|valorant|counter.strike|\bcs ?2\b|battlefield|fortnite|free fire/, "melhores momentos jogos de tiro", "shooter gameplay"),
  def("games", "daily", "jogos", "games", /gameplay|\bjogos?\b|\bgames?\b|zerei|detonado|speedrun|\bps5\b|\bxbox\b|nintendo|elden ring|pokemon|steam|indie/, "review de jogos", "game review"),
  def("football", "daily", "futebol", "football", /futebol|champions|libertadores|brasileirao|premier league|\bgols?\b|escalacao|rodada|flamengo|palmeiras|corinthians|real madrid|barcelona|football|soccer|\bfifa\b|\bea fc\b/, "futebol hoje", "football highlights"),
  def("hardware", "daily", "hardware e setup", "hardware and setups", /\bmouse\b|teclado|keyboard|headset|\bfones?\b|\bmonitor\b|\bsetup\b|placa de video|\brtx\b|\bpc gamer\b|perifericos|unboxing|720hz|\boled\b/, "periféricos review", "peripherals review"),
  def("gadgets", "daily", "tecnologia e gadgets", "tech and gadgets", /iphone|android|samsung|xiaomi|apple|\bmac\b|macbook|celular|smartphone|windows/, "tecnologia novidades", "tech news"),
  def("science", "daily", "ciência e matemática", "science and math", /ciencia|science|fisica|physics|matematica|\bmath\b|universo|espaco|\bnasa\b|riemann|geometria|calculo|biologia|quimica|historia d/, "curiosidades de ciência", "science explained"),
  def("movies", "daily", "filmes e séries", "movies and series", /filmes?\b|\bseries?\b|trailer|netflix|marvel|\bmovie|cinema|anime|manga|one piece|naruto|demon slayer/, "análise de filmes", "movie review"),
  def("music", "daily", "música", "music", /clipe|official (music )?video|lyric|\bmusica\b|\bmusic\b|\bfeat\b|\bft\.|cover|ao vivo|playlist de/, "música nova", "new music"),
  def("food", "daily", "comida", "food", /receita|cozinha|comida|recipe|cooking|\bfood\b|churrasco/, "receitas fáceis", "easy recipes"),
  def("cars", "daily", "carros e corridas", "cars and racing", /\bcarros?\b|\bcars?\b|formula 1|\bf1\b|moto(gp)?\b|drift|supercar/, "carros", "cars"),
  def("fitness", "daily", "treino", "fitness", /treino|academia|musculacao|hipertrofia|workout|\bgym\b|corrida de rua/, "treino academia", "workout"),
];

const BY_KEY = Object.fromEntries(TOPICS.map((t) => [t.key, t]));

/** chaves de interesse que aparecem num título, dentro de um modo */
function match(title, mode) {
  const s = norm(title);
  const keys = TOPICS.filter((t) => t.mode === mode && t.re.test(s)).map((t) => t.key);
  // "jogos" é o guarda-chuva: se já é um jogo específico, não conta duas vezes
  return keys.length > 1 ? keys.filter((k) => k !== "games") : keys;
}

module.exports = { TOPICS, BY_KEY, match };
