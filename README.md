<p align="center"><img src="docs/icon.png" width="96" alt=""></p>

<h1 align="center">Alterna.ai</h1>

<p align="center">A distraction-free desktop YouTube client with no Shorts and two modes: <b>Focus</b> and <b>Standard</b>.</p>

<p align="center"><img src="docs/screenshots/inscricoes.png" alt="Subscriptions screen in Focus mode"></p>

## Important note

**ENGLISH**

For transparency, I want to make it clear that this app was built with heavy assistance from AI tools and is intended ONLY for study purposes and personal use on your local machine. There was never, and there is no, intention of selling Alterna. I simply thought the idea was too good to keep only in my personal workspace.

**PORTUGUÊS**

Por motivos de transparência, quero deixar claro que o aplicativo foi desenvolvido com grande auxílio de ferramentas de IA, sendo voltado APENAS para propósitos de estudo e uso pessoal na sua máquina local. Não houve ou há qualquer tipo de intenção em comercializar o Alterna, apenas considerei que a ideia era boa demais para ser reservada só ao meu workspace pessoal.

## Why

YouTube is great for learning programming, but the home page mixes everything together: a Rust tutorial next to Shorts, gameplay and football. Alterna.ai separates study from leisure and removes what gets in the way.

## Features

- **No Shorts** anywhere: subscriptions, search, recommendations and player.
- **Two modes** (switch at the top of each screen, or the `M` key):
  - **Focus**: whatever you study, from programming to nursing or exam prep.
  - **Standard**: everything else.
  - Each channel can be pinned to a mode; otherwise each video is decided on its own.
- **Your profile**: the app looks at your history and suggests what you study and what you enjoy in your free time (or you type it in). You review it before it takes effect and can change it any time. You can also list words you never want to see, and fix any video with one click.
- **Recommendations by meaning, on your computer**: a small language model ships with the app and compares video titles with your topics. Nothing is sent to a server. It still gets confused by short or misspelled titles, which is what the one-click fix is for.
- **For you**: a block per topic ("Chess", "Football", "More from …"), followed by a varied mix from your history, account and topics.
- **YouTube account login**: brings in your subscriptions and history, and what you watch counts toward your history (and trains the algorithm).
- **Cinema-style player**: the video fills the whole window, with no comments or suggestions around it.
- **Ad blocker** in the player (can be turned off).
- **Playlists** with total time, watched time, time remaining and "continue where I left off".
- **Mark as watched** on any video.
- **Browser-style tabs** (`Ctrl+T`, `Ctrl+W`, `Ctrl+Tab`, middle click, right click). Going back from a video turns it into a tab that resumes where you stopped; move the mouse to the top of the player to switch tabs.
- **YouTube Music** built in, with a mini player in the sidebar that you can close when you're done.
- **Open browser links in the app** (see below).
- **Portuguese and English** interface.
- **Immersive look**: the color of the current mode flows down from the top of the screen (aqua for Focus, orange for Standard by default). Light and dark themes, customizable color per mode, smooth scrolling.
- **Resizable sidebar**: drag its edge; make it narrow enough and it shows only icons.

| For you (Focus) | Standard mode |
|---|---|
| ![For you screen in Focus mode](docs/screenshots/para-voce.png) | ![For you screen in Standard mode](docs/screenshots/modo-standard.png) |

| My profile | Playlist |
|---|---|
| ![Profile screen with what you study and what you enjoy](docs/screenshots/perfil.png) | ![Playlist with watched time and progress](docs/screenshots/playlist.png) |

| Player | Light theme |
|---|---|
| ![Cinema-style video player](docs/screenshots/player.png) | ![Subscriptions in light theme](docs/screenshots/tema-claro.png) |

## Getting started

Requires [Node.js](https://nodejs.org) 20 or newer. `npm install` also downloads the recommendation model (about 135 MB). So far the app has only been tested on Windows.

```bash
npm install
npm start
```

To install it as a Windows app (builds `Alterna.ai.exe` and adds a Start Menu shortcut), run `Instalar.cmd`.

A ready-to-run Windows build is also available on the [Releases](https://github.com/arthurabarbosa/Alterna.ai/releases) page. The executable is not code-signed, so Windows SmartScreen may warn you the first time: if you trust the download, click **More info** → **Run anyway**.

## Opening browser links in the app

The installed app registers the `alterna://` protocol. Pick one:

- **Automatic:** install [Violentmonkey](https://violentmonkey.github.io/) or Tampermonkey and add [`browser/alterna.user.js`](browser/alterna.user.js) (the app can copy it for you in Settings).
- **One click, no extension:** create a bookmark with the address `javascript:location.href='alterna://open?url='+encodeURIComponent(location.href)`.

You can also drag a YouTube link onto the window or paste it with `Ctrl+V`.

## How it works

**Electron**, with plain HTML, CSS and JavaScript (no framework). Every file starts with a short comment saying what it does.

**Main process (`main/`)**
- `main.js`: creates the window, stores data and answers the interface (the `api` object).
- `yt.js`: client for YouTube's internal API (InnerTube), the same approach used by FreeTube and NewPipe. No API key needed.
- `engine.js`: channels, per-mode feeds, filters and your profile. `discover.js` builds "For you"; `account.js` syncs your YouTube account and imports Google Takeout.
- `profile.js`, `catalog.js`, `embedder.js`: the profile. A small model ([paraphrase-multilingual-MiniLM-L12-v2](https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2), Apache-2.0) turns titles into vectors so videos can be compared by meaning. It runs on your computer, in a separate process, and is downloaded by `npm install` into `models/`.
- `classify.js`, `topics.js`: the old keyword classifier, used until you set up a profile.
- `login.js`, `adblock.js`, `player-preload.js`: sign-in, ad blocking and the cinema-style player.
- `links.js`: turns YouTube links into app screens. `shots.js`: screenshot test mode.

**Interface (`ui/`)**
- `app/`: state and helpers, video cards, screens, theme, sidebar and routes, events, profile screen, startup.
- `tabs.js`, `player.js`, `music.js`, `i18n.js` (Portuguese/English), `style.css`.

All data stays on your computer (`%APPDATA%\Alterna.ai`). Data from older versions (`%APPDATA%\Foco`) is moved there automatically on first launch.

## About

Personal project, built with AI assistance. The idea, features and product decisions are mine.

This app is not affiliated with YouTube or Google. It uses unofficial APIs and blocks ads, which goes against YouTube's Terms of Service. Use at your own risk.

## License

[MIT](LICENSE)
