<div align="center">

# Openpardy

**Host a Jeopardy-style trivia night from macOS, Windows or Linux. Teams buzz in from their phones.**

[![CI](https://github.com/liljimmyk99/Openpardy/actions/workflows/ci.yml/badge.svg)](https://github.com/liljimmyk99/Openpardy/actions/workflows/ci.yml)
![Platform](https://img.shields.io/badge/platform-macOS%20%7C%20Windows%20%7C%20Linux-blue)
![Electron](https://img.shields.io/badge/Electron-TypeScript%20%2B%20React-47848f)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

</div>

Openpardy is a cross-platform port of [Macpardy](https://github.com/liljimmyk99/Macpardy), the
native macOS app for running a Jeopardy-style game for a room of people. You run the game from
a **Control** window, the room watches the **Display** window on a TV or projector, and teams
buzz in from their phones through a web page the app serves on your network. No accounts, no
backend, no internet needed.

> **Status: early port.** The app builds and opens an empty Control window on all three
> platforms. Game features arrive phase by phase; see [`PORTING.md`](PORTING.md) for the plan
> and the parity checklist. Until then, use Macpardy on a Mac.

## Contents

- [Requirements](#requirements)
- [Build and run](#build-and-run)
- [Project layout](#project-layout)
- [Documentation](#documentation)
- [License](#license)

## Requirements

- [Node.js](https://nodejs.org/) 22 LTS (see [`.nvmrc`](.nvmrc))
- [pnpm](https://pnpm.io/) 10, through Corepack: `corepack enable` (the version is pinned in
  `package.json`)
- On Linux, to run the e2e tests without a display: `xvfb-run`

## Build and run

```sh
corepack enable
pnpm install
pnpm dev            # run the app with hot reload
```

| Command | What it does |
|---|---|
| `pnpm dev` | electron-vite dev: main, preload and renderer with HMR |
| `pnpm build` | Build main, preload and renderer into `out/` |
| `pnpm typecheck` | `tsc -b` over the core, node (main/preload) and web (renderer) projects |
| `pnpm lint` | ESLint, including the layering and logging guardrails |
| `pnpm format` / `pnpm format:check` | Prettier: rewrite / check formatting |
| `pnpm test` | Vitest unit tests |
| `pnpm test:e2e` | Build, then Playwright against the Electron app |
| `pnpm dist` | Build an unsigned installer into `dist/`: dmg (macOS), nsis (Windows), AppImage (Linux) |
| `pnpm import:strings <Localizable.xcstrings>` | Merge Macpardy's strings into `locales/en.json` (keys kept, `{0}` placeholders, Openpardy names) |
| `pnpm import:colors <Assets.xcassets>` | Regenerate Macpardy's color sets in `src/renderer/theme/tokens.css` |

Before you open a pull request, run:

```sh
pnpm typecheck && pnpm lint && pnpm format:check && pnpm test && pnpm test:e2e
```

CI runs the same steps on macOS, Windows and Linux for every pull request and attaches the
installers to the run.

Builds are unsigned for now. On macOS, the first time you open the app, right-click it and
choose **Open**. On Windows, choose **More info › Run anyway** in SmartScreen.

## Project layout

```
src/core/      pure TypeScript: game and buzzer rules, file formats (no Node, Electron or DOM)
src/shared/    IPC contract types
src/main/      Electron main process: windows, I/O, servers, persistence
src/preload/   the typed `window.openpardy` bridge
src/renderer/  React windows (Control, Display, …)
locales/       user-facing strings
tests/e2e/     Playwright tests against the built app
```

The layering is enforced by ESLint and separate tsconfigs. [`AGENTS.md`](AGENTS.md) has the
full conventions.

## Documentation

- [`AGENTS.md`](AGENTS.md) (also read as `CLAUDE.md`): conventions for people and coding agents
- [`PORTING.md`](PORTING.md): architecture, Swift → TypeScript mapping, phased plan, parity checklist
- [Macpardy docs](https://github.com/liljimmyk99/Macpardy/tree/master/docs): the reference
  behaviour until Openpardy's own docs are written

## License

[MIT](LICENSE)
