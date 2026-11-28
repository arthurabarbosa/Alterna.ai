<p align="center"><img src="docs/icon.png" width="96" alt=""></p>

<h1 align="center">Alterna.ai</h1>

<p align="center">Um cliente de YouTube para desktop, sem Shorts e sem distração, com dois modos: <b>Estudo</b> e <b>Standard</b>.</p>

<p align="center"><img src="docs/screenshots/inscricoes.png" alt="Tela de inscrições no modo Estudo"></p>

## Nota importante
Por motivos de transparência, o aplicativo foi desenvolvido com grande auxílio de ferramentas de IA, sendo voltado APENAS para propósitos de estudo e uso pessoal. Não houve ou há qualquer tipo de intenção em comercializar o Alterna, apenas considerei que a ideia era boa demais para ser reservada só ao meu workspace pessoal.

## Por quê

O YouTube é ótimo para aprender programação, mas a página inicial mistura tudo: um tutorial de Rust ao lado de Shorts, gameplay e futebol. O Alterna.ai separa o que é estudo do que é lazer e tira o que atrapalha.

## Funcionalidades

- **Sem Shorts** em lugar nenhum: inscrições, busca, sugestões e player.
- **Dois modos** (tecla `M`):
  - **Estudo**: só programação e tecnologia. Um classificador por pontos lê os títulos (termos de programação somam pontos, termos de jogos, esportes e review de hardware tiram).
  - **Standard**: todo o resto.
  - Cada canal fica num modo automaticamente, e dá para ajustar.
- **Para você**: recomendações a partir do seu histórico em cada modo, da página inicial da sua conta e de tópicos que você escolhe.
- **Login com a conta do YouTube**: traz inscrições e histórico, e o que você assiste conta no seu histórico (e ensina o algoritmo).
- **Player tipo cinema**: o vídeo ocupa a janela inteira, sem comentários nem sugestões em volta.
- **Bloqueador de anúncios** no player (dá para desligar).
- **Playlists** com tempo total, tempo assistido, quanto falta e "continuar de onde parei".
- **Marcar como assistido** em qualquer vídeo.
- **Abas** estilo navegador (`Ctrl+T`, `Ctrl+W`, `Ctrl+Tab`, clique do meio).
- Visual inspirado no macOS, tema claro/escuro, cor de cada modo personalizável, rolagem suave.

| Para você (Estudo) | Modo Standard |
|---|---|
| ![](docs/screenshots/para-voce.png) | ![](docs/screenshots/modo-standard.png) |

| Playlist | Player |
|---|---|
| ![](docs/screenshots/playlist.png) | ![](docs/screenshots/player.png) |

## Como rodar

Precisa do [Node.js](https://nodejs.org) (versão 20 ou mais nova). No momento, o app só foi testado no Windows.

```bash
npm install
npm start
```

Para instalar como app no Windows (gera o `Alterna.ai.exe` e cria o atalho no Menu Iniciar), rode o `Instalar.cmd`.

## Como funciona

- **Electron**, com HTML, CSS e JavaScript puros na interface (sem framework).
- `main/yt.js`: cliente da API interna do YouTube (InnerTube), o mesmo caminho usado por projetos como FreeTube e NewPipe. Não precisa de chave de API.
- `main/engine.js`: feeds por modo, recomendações, sincronização da conta, importação do Google Takeout.
- `main/classify.js`: o classificador de "isso é estudo?".
- `main/player-preload.js`: transforma a página do YouTube num player de cinema e bloqueia anúncios.
- `ui/`: a interface.

Os dados ficam só no seu computador (`%APPDATA%\Foco`).

## Sobre o projeto

Projeto pessoal, construído com ajuda de IA. A ideia, as funcionalidades e as decisões de produto são minhas.

O app não tem vínculo com o YouTube nem com o Google. Ele usa APIs não oficiais e bloqueia anúncios, o que vai contra os termos de uso do YouTube. Use por sua conta e risco.

## Licença

[MIT](LICENSE)
