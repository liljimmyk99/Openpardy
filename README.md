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

> **Status: early port.** You can build and edit boards in the board editor (or import a
> CSV), then host a game on the Control and Display windows, with teams buzzing in from their
> phones over your Wi-Fi or through a self-hosted buzzer server. Sound effects, board music and
> Display animations play as in Macpardy, and Settings has its Sound, Game and Buzzers tabs.
> The app menus, Logs and Keyboard Shortcuts windows arrive next; see
> [`PORTING.md`](PORTING.md) for the plan and the parity checklist.

### Phone buzzers

When you open a game, Openpardy starts a small web server on your computer and shows a QR
code and a 6-character Game PIN on the Control and Display windows. Players scan the code (or
open the link and type the PIN), pick their team and get a big buzz button. The app decides
who buzzed first, runs the response countdown on the phones, and takes Final Openpardy wagers
and answers from them. Phones are optional: a team without one plays as before.

Phones must be on the same network as the computer. For players elsewhere, run the
[self-hosted buzzer server](docs/self-hosting.md) and point Settings › Buzzers at it. If phones
can't connect, see
[`docs/troubleshooting.md`](docs/troubleshooting.md) (firewall prompts on Windows and Linux,
guest Wi-Fi, Android Chrome's Nearby devices permission).

## Contents

- [Requirements](#requirements)
- [Build and run](#build-and-run)
- [Project layout](#project-layout)
- [Keyboard shortcuts](#keyboard-shortcuts)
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

## Keyboard shortcuts

During a game the Control window takes these keys (⌘ on macOS, Ctrl on Windows and Linux).
They are defined once in `src/core/shortcuts/catalog.ts`; the app menus take them over later.

| Keys | Action |
|---|---|
| Arrow keys | Move the board highlight (shown on the Display too) |
| Return / Space | Open the highlighted clue |
| ⌘B / Ctrl+B | Return to Board |
| ⌘→ / Ctrl+Right | Next Round |
| ⌘F / Ctrl+F | Final Openpardy |
| ⌘R / Ctrl+R | Reveal Answer |
| ⌘D / Ctrl+D | Show Display |
| ⌘J / Ctrl+J | Show or hide the join screen (QR and PIN) on the Display |
| ⇧⌘B / Ctrl+Shift+B | Open the Buzzers popover |
| ⌘, / Ctrl+, | Settings (Sound, Game, Buzzers) |
| ⌘T / Ctrl+T | Start / pause the timer |
| ⌘← / Ctrl+Left | Reset the timer |
| ⌘− / Ctrl+− | Timer −5 s |
| ⌘+ / Ctrl++ | Timer +5 s |
| ⌘Z / Ctrl+Z | Undo score change |
| ⇧⌘Z / Ctrl+Shift+Z | Redo score change |
| ⌘N / Ctrl+N | New Board (opens the board editor) |

In the board editor:

| Keys | Action |
|---|---|
| ⌘S / Ctrl+S | Save Game (also while typing in a field) |
| ⌘Z / Ctrl+Z | Undo the last edit (named, e.g. "Undo Edit Clue"); typing in one field within a second is one step |
| ⇧⌘Z / Ctrl+Shift+Z | Redo |
| Tab / Return | Clue → response; Return in the response closes the clue (Final: category → clue → response) |
| Shift+Tab | Back to the previous field |
| Esc | Close the clue editor |

## Documentation

- [`AGENTS.md`](AGENTS.md) (also read as `CLAUDE.md`): conventions for people and coding agents
- [`PORTING.md`](PORTING.md): architecture, Swift → TypeScript mapping, phased plan, parity checklist
- [`docs/troubleshooting.md`](docs/troubleshooting.md): phones that can't connect or keep dropping
- [`docs/buzzer-protocol.md`](docs/buzzer-protocol.md): the built-in buzzer server, the vendored phone page and the host protocol
- [`docs/self-hosting.md`](docs/self-hosting.md): connecting to a self-hosted buzzer server
- [`docs/board-format.md`](docs/board-format.md), [`docs/csv-import.md`](docs/csv-import.md): board files and CSV import
- [Macpardy docs](https://github.com/liljimmyk99/Macpardy/tree/master/docs): the reference
  behaviour until Openpardy's own docs are written

## License

[MIT](LICENSE)
