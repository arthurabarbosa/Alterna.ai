// Catálogo amplo de assuntos. Serve para dar nomes legíveis aos temas e para reconhecer o que um vídeo é
// mesmo quando o assunto não está no perfil (sem isso, um vídeo de xadrez "sobra" para o tema de estudo
// menos diferente). Não é o perfil de ninguém: só entra no perfil o que a pessoa confirmar.
// [lado sugerido, nome em português, nome em inglês, frases que descrevem o assunto separadas por ";"]
const RAW = [
  ["study", "Matemática", "Math", "aula de matemática; cálculo, derivadas e integrais; álgebra e geometria; séries e equações; math lecture"],
  ["study", "Física", "Physics", "aula de física; mecânica e eletromagnetismo; physics lecture"],
  ["study", "Química", "Chemistry", "aula de química; ligações químicas e reações; chemistry lesson"],
  ["study", "Biologia", "Biology", "aula de biologia; genética e célula; biology lesson"],
  ["study", "História e geografia", "History and geography", "aula de história; revolução e guerras resumo para prova; aula de geografia"],
  ["study", "Português e redação", "Writing", "aula de português e gramática; como escrever redação nota mil; literatura para vestibular"],
  ["study", "ENEM e vestibular", "University entrance exams", "preparação para o ENEM; revisão para vestibular; questões resolvidas da prova"],
  ["study", "Concursos públicos", "Civil service exams", "aula para concurso público; questões de banca"],
  ["study", "Programação e computação", "Programming and computing", "aula de programação; curso de Python, JavaScript ou Java; como programar; programming tutorial; arquitetura de software e system design; carreira de desenvolvedor; banco de dados, APIs, servidores e Docker; algoritmos e estruturas de dados; como o computador e o processador funcionam; notícias de programação, IA e empresas de software; opinião de desenvolvedor sobre linguagens e ferramentas; software, código e bugs"],
  ["study", "Inteligência artificial", "Artificial intelligence", "inteligência artificial e machine learning; usar agentes de IA para trabalhar; modelos de linguagem"],
  ["study", "Saúde e enfermagem", "Health and nursing", "aula de enfermagem; anatomia e fisiologia; farmacologia; procedimentos clínicos"],
  ["study", "Direito", "Law", "aula de direito; direito constitucional e penal; exame da OAB"],
  ["study", "Administração e economia", "Business and economics", "aula de administração, contabilidade e economia; gestão de empresas"],
  ["study", "Idiomas", "Languages", "aula de inglês; aprender um idioma; gramática e pronúncia em outra língua"],
  ["study", "Design e edição", "Design and editing", "curso de design gráfico; aprender Blender e modelagem 3D; aula de edição de vídeo"],
  ["daily", "Roblox", "Roblox", "jogando Roblox; Roblox gameplay"],
  ["daily", "Minecraft", "Minecraft", "Minecraft gameplay; mods de Minecraft; speedrun de Minecraft MCSR"],
  ["daily", "Jogos de tiro", "Shooters", "gameplay de Call of Duty Warzone e MW4; desbloquear camuflagens de armas; Valorant e Counter-Strike; Battlefield e Fortnite"],
  ["daily", "GTA", "GTA", "GTA gameplay; Grand Theft Auto"],
  ["daily", "Jogos", "Games", "gameplay de videogame; jogando um jogo novo; review de jogos; speedrun; notícias e lançamentos de jogos"],
  ["daily", "Xadrez", "Chess", "partida de xadrez; táticas e aberturas no xadrez; xeque-mate e sacrifício de peças; chess game"],
  ["daily", "Futebol", "Football", "melhores momentos do futebol; gols da rodada; football highlights"],
  ["daily", "Esportes", "Sports", "basquete NBA; lutas UFC; corrida de Fórmula 1"],
  ["daily", "Periféricos e computadores", "Peripherals and PCs", "review de mouse, teclado e fone; placa de vídeo e FPS no PC; unboxing de periférico"],
  ["daily", "Celulares e tecnologia", "Phones and gadgets", "review de celular e smartphone; lançamento de iPhone e Android; compras no AliExpress"],
  ["daily", "Música", "Music", "clipe oficial; música ao vivo; official music video"],
  ["daily", "Filmes, séries e animes", "Movies, series and anime", "trailer de filme no cinema; temporada de série na Netflix; episódio de anime"],
  ["daily", "Humor e reacts", "Comedy and reactions", "vídeo engraçado; react a memes; streamer reagindo; pegadinhas"],
  ["daily", "Podcasts e vlogs", "Podcasts and vlogs", "podcast entrevista; vlog do meu dia"],
  ["daily", "Notícias e política", "News and politics", "notícias de hoje; debate político"],
  ["daily", "Viagens e lugares", "Travel and places", "viajando por outro país; conhecendo uma cidade; como é morar em outro lugar"],
  ["daily", "Jogos de mesa e festa", "Board and party games", "jogando jogo de tabuleiro com amigos; desafio em grupo"],
  ["daily", "Curiosidades", "Curiosities", "curiosidades e mistérios; documentário para assistir no tempo livre"],
  ["daily", "Culinária", "Cooking", "receita fácil; cozinhando"],
  ["daily", "Beleza e moda", "Beauty and fashion", "tutorial de maquiagem; cabelo, moda e skincare"],
  ["daily", "Treino e academia", "Fitness", "treino de academia; musculação"],
  ["daily", "Carros e motos", "Cars and bikes", "review de carro; motos e drift"],
];

const CATALOG = RAW.map(([kind, pt, en, d]) => ({ kind, pt, en, phrases: d.split(";").map((s) => s.trim()) }));
module.exports = { CATALOG };
