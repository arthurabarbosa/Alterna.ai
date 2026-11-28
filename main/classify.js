// "Isso é vídeo de programação?" — por pontos, a partir do título (sem acento, minúsculo).
//   termo forte de programação: +2   termo fraco (IA, software, tecnologia…): +1
//   jogo / esporte / review de hardware / música: −3
// É estudo com 2 pontos ou mais (o canal pode somar pontos: veja engine.fitsMode).
const alt = (s) => new RegExp(s.split("|").map((x) => x.trim()).filter(Boolean).join("|"));

const STRONG = alt(String.raw`
programa(cao|dor|dora|dores|r)\b | programming | programmer | \bcoding\b | \bcode\b | \bcodigo | \bcodar\b |
desenvolvedor | developer | \bdevs?\b | engenharia de software | software engineer | fullstack | full[ -]stack |
front[ -]?end | back[ -]?end | devops | \bsre\b |
javascript | typescript | \bjs\b | python | \brust\b | rustlang | golang | \bgo lang | \bjava\b | kotlin | \bswift(ui)?\b |
c\+\+ | \bc#|csharp | \.net\b | dotnet | \bphp\b | laravel | ruby on rails | \bruby\b | \belixir\b | \berlang\b | haskell | \bzig\b |
\bocaml\b | clojure | \bscala\b | \bluau\b | linguagem lua | lua script | \bbash\b | shell script | powershell | webassembly | \bwasm\b |
\bsql\b | postgres | mysql | sqlite | mongodb | \bredis\b | kafka | rabbitmq | graphql | \bgrpc\b | \brest api | \bapis?\b |
react ?js | react\.js | react native | react hooks | react query | react router | next\.?js | \bvue(\.?js)?\b | nuxt | angular ?js | \bangular\b | svelte | htmx | node\.?js | \bdeno\b | \bbun\b | \bvite\b |
tailwind | \bhtml\b | \bcss\b | webpack | docker | kubernetes | \bk8s\b | terraform | ansible | nginx |
\blinux\b | ubuntu | arch linux | \bunix\b | \bkernel\b | \bvim\b | neovim | emacs | vscode | vs code | \bide\b | \bgit\b | github | gitlab |
algoritmos? e estrutura | estrutura de dados | data structures? | leetcode | big o\b | recursao | recursion |
compilador | compiler | interpreter | interpretador | \bparser\b | \bllvm\b | garbage collect |
system design | design de sistemas | arquitetura de software | software architecture | microservi | monolito | design patterns? | \bsolid\b |
clean code | refactor | refatora | \bdebug | testes? (unitarios|automatizados) | unit test | \btdd\b |
machine learning | deep learning | redes? neura | neural net | \bllms?\b | pytorch | tensorflow |
\baws\b | \bazure\b | \bgcp\b | cloud computing | serverless | ponteiros? | \bpointers?\b |
open source | codigo aberto | ciberseguranca | cybersecurity | \bctf\b | criptografia | cryptography |
framework | \bsdk\b | \bcli\b | regex | \bhttps?\b | \btcp\b | websocket | web server |
banco de dados | database | mercado dev | carreira (dev|em ti|tech) | entrevista tecnica | tech interview |
inteligencia artificial | chatgpt | claude code | copilot | cursor ai | agentes? de ia | \bmcp\b |
ciencia da computacao | computer science | \bfde\b | \bbackend | \bfrontend | game engine | godot | unreal engine 5? c\+\+`);

const WEAK = alt(String.raw`software | \balgoritmo | tecnologia | \btech\b | startup | computacao | hacker | \bprompt\b | automacao | \bapp\b`);
const WEAK_CASED = /\b(AI|IA|LLMs?|GPT|TI)\b/;   // só em maiúsculas (ex.: "IA", não "ia" de "eu ia")

const NEG = alt(String.raw`
roblox | minecraft | fortnite | \bgta\b | gameplay | warzone | \bdmz\b | \bmw ?\d\b | modern warfare | black ops | call of duty | \bcod\b |
valorant | counter.strike | \bcs ?2\b | league of legends | free fire | tower defense | speedrun | \bboss\b | zerei | detonado |
sobrevivi | sobrevivemos | sobrevivendo | \bsurviv | \braid(ei|amos|ing)?\b | \bwipe\b | \bbunker\b | base secreta |
\bps5\b | \bxbox\b | nintendo | \bswitch 2\b | steam deck | elden ring | pokemon | \bfifa\b | \bea fc\b |
futebol | champions | libertadores | brasileirao | premier league | escalacao | rodada | \bgols?\b | campeonato | \bnba\b | \bufc\b |
\bmouse\b | teclado | headset | \bfones?\b | \bmonitor\b | unboxing | (?<!code )review | setup gamer | placa de video | \brtx\b | \bfps\b | 720hz | \bhz\b |
clipe oficial | videoclipe | \bft\.? | \bfeat\b | ao vivo no | \breact\b(?! ?(js|\.js|native|hooks|query|router))`);

function norm(t) {
  return (t || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

function score(title, extra = []) {
  const t = norm(title);
  let s = 0;
  if (STRONG.test(t) || extra.some((x) => x && t.includes(norm(x)))) s += 2;
  if (WEAK.test(t) || WEAK_CASED.test(title || "")) s += 1;
  if (NEG.test(t)) s -= 3;
  return s;
}

const isProgramming = (title, extra = []) => score(title, extra) >= 2;
const isClearlyOther = (title) => NEG.test(norm(title)) && !STRONG.test(norm(title));

function programmingRatio(titles) {
  const ts = titles.filter(Boolean);
  if (!ts.length) return 0;
  return ts.filter((t) => isProgramming(t)).length / ts.length;
}

module.exports = { score, isProgramming, isClearlyOther, programmingRatio, norm };
