# Porting Macpardy to Openpardy (Electron + TypeScript)

Openpardy is a cross-platform (macOS, Windows, Linux) port of
[Macpardy](../Macpardy), the native SwiftUI app for hosting a Jeopardy-style trivia night with
a host **Control** window, an audience **Display** window, and phone buzzers served on the
local network. This document is the plan: the target architecture, where every Swift type and
view goes, the order to build it in, and the checklist that says when the port has parity.

Sources read for this plan: Macpardy `AGENTS.md`, `docs/*` and `Macpardy/**/*.swift` (app
0.7.0, 49 test files), and Macpardy-Buzzer-Server (package 0.1.0: `BuzzerCore`,
`BuzzerHostProtocol`, `BuzzerHub`, `BuzzerServerNIO`, `buzzer.html`, phone protocol v10,
host protocol v1).

## Contents

1. [Goals and non-goals](#1-goals-and-non-goals)
2. [Decisions to confirm](#2-decisions-to-confirm)
3. [Architecture](#3-architecture)
4. [Compatibility contracts](#4-compatibility-contracts)
5. [Platform mapping (AppKit/Apple APIs → Electron/Node)](#5-platform-mapping)
6. [Type and view mapping](#6-type-and-view-mapping)
7. [Phased plan](#7-phased-plan)
8. [Parity checklist](#8-parity-checklist)
9. [Risks](#9-risks)

---

## 1. Goals and non-goals

**Goals**

- Feature parity with Macpardy 0.7.0 as described in its `docs/features.md`, on macOS,
  Windows and Linux.
- Byte-compatible board files: a board saved by either app opens in the other.
- Wire-compatible phone buzzers: the same `buzzer.html` and phone protocol v10, so the
  built-in server behaves like Macpardy's to a phone.
- Wire-compatible with the existing self-hosted server (host protocol v1): Openpardy connects
  to an unmodified `macpardy-buzzer-server` Docker image.
- The same engineering habits: rules separated from I/O, injected clock/randomness/paths,
  verbose but privacy-safe logging, file formats treated as contracts.

**Non-goals (for the port)**

- Rewriting the self-hosted server. It stays Swift/SwiftNIO in Macpardy-Buzzer-Server; Openpardy
  is only a host-protocol client of it. (Once `BuzzerCore` exists in TypeScript a Node server
  becomes possible, but that's a separate project.)
- Reading Macpardy's auto-save (`saved_game.json` in Macpardy's sandbox container). Openpardy
  keeps its own save; see [§4.3](#43-auto-save).
- Mac App Store sandboxing. Openpardy ships as a regular, unsandboxed desktop app.
- New features. Anything in Macpardy's "Not built yet" list stays out of scope until parity.

## 2. Decisions to confirm

These are recommendations the plan is built on. Each is cheap to change now and expensive
later.

| # | Decision | Recommendation | Why |
|---|---|---|---|
| D1 | UI framework | **React 19 + TypeScript (strict)**, bundled by **electron-vite** | Mature, best Electron tooling, easy component-per-file mapping from SwiftUI views |
| D2 | Where game state lives | **Main process** owns `GameStore` and `BuzzerState`; windows are views that receive snapshots and send intents over IPC | Mirrors Macpardy's one-process `@Observable` objects shared by every window; no state can diverge between Control and Display |
| D3 | Brand vs. data names | UI, code identifiers and docs say **Openpardy** ("Double Openpardy", "Final Openpardy"). Values that are part of a file or wire contract keep their Macpardy spelling (see [§4](#4-compatibility-contracts)) | Keeps board files and phones compatible |
| D4 | Board package extension | Write **`.openpardy`** (identical zip contents, `formatVersion` 2); read `.openpardy`, `.macpardy`, `.zip`, `.json`, `.csv`; register both extensions | Own identity without breaking import. Macpardy opens an `.openpardy` file once it's renamed to `.macpardy` or `.zip` |
| D5 | Phone page | Serve **`buzzer.html` unchanged**, vendored from a pinned Macpardy-Buzzer-Server tag | Built-in and self-hosted modes look the same; page fixes keep happening in one place |
| D6 | Image processing | **sharp** for decode/resize/encode, plus `heic-decode` (libheif WASM) for HEIC/HEIF and a BMP fallback decoder | sharp's prebuilt binaries cover PNG, JPEG, GIF, WebP, TIFF but not HEIC or BMP |
| D7 | Settings storage | A JSON file in `userData` with Macpardy's dotted keys (`settings.game.questionTimerSeconds`, `settings.game.finalTimerSeconds`, …), behind a typed `SettingsStore` | Same keys, clamps and defaults as `AppSettings`; easy to diff for `SettingsChangeLog` |
| D8 | Host token storage | Electron **`safeStorage`** (Keychain / DPAPI / libsecret), encrypted blob in `userData` | Closest cross-platform equivalent of the Keychain. On Linux without a secret service, refuse to store and say so (don't fall back to plaintext) |
| D9 | Signing | Unsigned / ad-hoc for now, like Macpardy's `export.sh`; Developer ID + notarization and Windows signing are a later decision | Parity with today's distribution |
| D10 | Package manager / Node | **pnpm**, Node 22 LTS, Electron current stable | `ws`, `sharp`, `fflate` all support it |

## 3. Architecture

### 3.1 Process model

```
┌──────────────────────────── Electron main process (Node) ───────────────────────────────┐
│  app/            lifecycle, single-instance lock, open-file/argv, quit guard, dock menu  │
│  windows/        WindowManager: control, display, editor, logs, shortcuts, settings      │
│  menu/           application menu built from the shortcut catalog + command availability │
│  game/GameHost   owns GameStore (src/core) + score undo; wires GameStore ⇄ BuzzerState   │
│  buzzer/         BuzzerState ── BuzzerBackend ─┬─ EmbeddedBackend ── BuzzerHttpServer    │
│                                                │       (node:http + ws on :8472)  ── BuzzerRoom (src/core)
│                                                └─ RemoteBackend ── ws client ──▶ self-hosted server /host
│  boards/         BoardPackage (zip), BoardLoader I/O, ImageImporter (sharp), recents,    │
│                  bundled games, BoardOpenCoordinator, EditorSession                      │
│  persistence/    SaveStore (saved_game.json), SettingsStore, HostTokenStore              │
│  logging/        AppLogger → LogCenter (ring buffer) + LogFileStore (JSONL), exporter    │
│  ipc/            typed router: intents in, state snapshots / events out                  │
└───────────────▲────────────────────────────────────────────────────────▲────────────────┘
                │ contextBridge (preload: window.openpardy, typed)        │
   ┌────────────┴───────────┐ ┌──────────────┐ ┌─────────────┐ ┌──────────┴──┐ ┌──────────┐
   │ Control (React)        │ │ Display      │ │ Editor      │ │ Logs        │ │ Settings │
   │ LaunchScreen/Control   │ │ Presentation │ │ BoardDraft  │ │ LogFilter   │ │ Shortcuts│
   │ SoundPlayer (<audio>)  │ │ animations   │ │ editor undo │ │ live tail   │ │          │
   └────────────────────────┘ └──────────────┘ └─────────────┘ └─────────────┘ └──────────┘
```

- **One renderer bundle, one window kind per route.** Each `BrowserWindow` loads
  `index.html#/<window>`; `src/renderer/windows/<window>/` is its root. All windows share
  theme, i18n, logging helpers and the state hooks.
- **State flows one way.** Main holds the truth. Each window subscribes to the slices it needs
  (`game`, `buzzer`, `editorSession`, `settings`, `logs`) and gets a full immutable snapshot on
  every change (the game state is a few hundred KB at most, and only with images; images are
  sent once by id and cached as `blob:` URLs). Renderers call intents
  (`game.selectQuestion(id)`, `buzzer.removePhone(teamId)`, …) that map 1:1 to `GameState` /
  `BuzzerState` methods.
- **Timers are anchors, not ticks.** `GameTimer` stores `{startingMs, remainingAtAnchorMs,
  anchorAt, running}` using an injected clock. Main schedules only the events that matter
  (expiry, warning start); renderers draw the countdown with `requestAnimationFrame`. This
  replaces Macpardy's 0.1 s `Timer` decrement without per-tick IPC, and is how the phones
  already count down.
- **Editor state lives in the editor renderer.** `BoardDraft` and its undo history are local
  to the editor window (as in SwiftUI `@State`); main is involved only to load/save files and
  for the "save before closing/quitting?" handshake (`EditorSession`).
- **Sound plays in the Control renderer.** Main emits sound cues (`play`, `playFrom(offset)`,
  `stop`, `stopAll`, music on/off) to the Control window, which plays them with one
  `<audio>` element per sound (the packaged pages load from `file://`, where `fetch` can't
  read the files for Web Audio to decode).
  The Control window is always open (closing it quits), so cues are never lost.

### 3.2 Source layout

```
openpardy/
├── CLAUDE.md, PORTING.md, README.md, LICENSE
├── package.json, pnpm-lock.yaml
├── electron.vite.config.ts        main / preload / renderer builds
├── electron-builder.yml           dmg, nsis, AppImage/deb; file associations
├── build/icon.png                 app icon (Macpardy's artwork), also used for board files
├── tsconfig.{base,core,node,web}.json
├── eslint.config.js               includes the architecture and logging guardrails
├── vitest.config.ts, playwright.config.ts
├── locales/en.json                all UI strings (imported from Localizable.xcstrings)
├── resources/
│   ├── sounds/*.wav               copied from Macpardy, same names
│   ├── games/*.json               built-in games, same format
│   └── buzzer/buzzer.html         vendored from Macpardy-Buzzer-Server (pinned tag + sha256)
├── scripts/
│   ├── import-xcstrings.ts        Localizable.xcstrings → locales/en.json
│   ├── import-colors.ts           Assets.xcassets color sets → src/renderer/theme/tokens.css
│   └── sync-buzzer-page.ts        fetches buzzer.html at a tag, verifies, records the tag
├── docs/                          adapted from Macpardy docs (features, architecture, formats, protocol)
├── src/
│   ├── core/                      PURE TypeScript: no node:*, electron, DOM. Runs anywhere.
│   │   ├── model/                 game, team, question, questionImage, board, category, round, phase,
│   │   │                          snapshot, boardDefaults, boardNavigator, responseCountdown
│   │   ├── game/                  gameStore, gameTimer, scoreUndo, commandAvailability, labels (log)
│   │   ├── board/                 boardFile (schema + decode/encode), boardDraft, unfilledField,
│   │   │                          editorUndoHistory, boardLoadErrors, bundledGameIds
│   │   ├── csv/                   csvParser, csvBoardImporter, csvBoardTemplate
│   │   ├── buzzer/                BuzzerCore port: room/, engine, tieResolver, claimRegistry,
│   │   │                          finalWagerBook, finalAnswerBook, rateLimiter, joinCode, messages,
│   │   │                          disconnectReason, closeCode, phoneReport, userAgent, logDuration,
│   │   │                          constants, logging
│   │   ├── buzzerHost/            BuzzerHostProtocol port: commands, events, constants
│   │   ├── logging/               logEntry, logLevel, logFilter, ringBuffer, verbose (change/describe)
│   │   ├── settings/              appSettings (keys, defaults, clamps, externalServerURL)
│   │   ├── shortcuts/             catalog, formatter, groups
│   │   ├── sound/                 soundEffect, soundCue
│   │   ├── i18n/                  translator (`createTranslator`, injected `Translate`)
│   │   ├── text/                  graphemes (Swift `String.count` / `prefix` semantics)
│   │   └── util/                  clock, scheduler, random, ids
│   ├── main/                      Electron main process (Node APIs allowed)
│   │   ├── index.ts               entry: OpenpardyApp
│   │   ├── app/  windows/  menu/  ipc/  game/  buzzer/  boards/  persistence/  logging/
│   ├── preload/index.ts           contextBridge: typed `window.openpardy` API, nothing else
│   ├── shared/                    IPC contract: channel names, DTOs (type-only, imports core types)
│   └── renderer/
│       ├── windows/               control/, display/, editor/, logs/, shortcuts/, settings/, waiting/
│       ├── components/shared/     theme, LoggedButton, headers, placeholders, motion
│       ├── hooks/                 useGame(), useBuzzer(), useSettings(), useLogs()
│       ├── i18n/                  t(), plural/format helpers
│       ├── sound/                 SoundPlayer (<audio>), useSoundPlayer
│       └── theme/                 tokens.css (CSS custom properties), fonts
└── tests/e2e/                     Playwright against the packaged Electron app
```

**Layering rule (enforced by ESLint `no-restricted-imports` and separate tsconfigs):**
`core` imports nothing outside `core`; `shared` imports only types from `core`; `main` may
import `core` and `shared`; `renderer` may import `core` (pure helpers such as
`commandAvailability`, `logFilter`, `boardDraft`) and `shared`, never `main`. This is the
TypeScript version of Macpardy's "Foundation-only `BuzzerCore`" and "`nonisolated` pure
types" rules.

### 3.3 Concurrency and I/O

Swift actors become single-owner modules in main. Node is single-threaded, so the actor
guarantees (`BuzzerRoom`, `BuzzerServer`, `GameSaveStore`, `LogFileStore`) hold as long as
each module serializes its own async work. Rule: **an I/O module that has async state
transitions owns a promise queue** (`SerialQueue`) so `start`/`stop`/`save` can't interleave.
Heavy work that would block the main loop (zip export of logs, image resize) runs in a
`worker_threads` worker or in sharp's own thread pool.

### 3.4 Key libraries

| Need | Library | Replaces |
|---|---|---|
| WebSocket server and client | `ws` | Manual RFC 6455 framing over `NWListener` / `URLSessionWebSocketTask` |
| HTTP for `buzzer.html` | `node:http` | `BuzzerServer` HTTP handling |
| Zip read/write | `fflate` (streaming, size checks) | ZIPFoundation |
| Images | `sharp` (+ `heic-decode`, BMP fallback) | ImageIO / CoreGraphics |
| QR codes | `qrcode` | CoreImage `CIQRCodeGenerator` |
| Validation of files and IPC payloads | `zod` | `Codable` decoding with field paths |
| UI | React, CSS Modules + CSS variables | SwiftUI, `MacpardyTheme` |
| Animations | CSS transitions/keyframes, `motion` for orchestration | `MacpardyMotion`, `matchedGeometryEffect` |
| i18n | small in-house `t()` over `locales/en.json` with ICU-style placeholders | String Catalog |
| Unit tests | Vitest (fake timers + injected clock) | XCTest |
| E2E | Playwright `_electron` | — (new) |
| Packaging | electron-builder | Tuist + `export.sh` |

## 4. Compatibility contracts

### 4.1 Board files

Read and write exactly the shapes in Macpardy `docs/board-format.md`:

- Package: zip with `board.json` = `{ "formatVersion": 2, "title"?: string, "boards": Board[] }`
  and `images/<file>`; an image is referenced as `"image": { "path": "images/<name>" }`, bytes
  never inlined. Only `images/<name>` paths are read (no `../`). Limits: `board.json` ≤ 10 MB,
  each image entry ≤ 25 MB, a missing/corrupt image becomes a placeholder, `formatVersion` > 2
  is rejected.
- Plain JSON: format 2 object, or legacy format 1 `Board[]`.
- Field names and enum values are unchanged: `id` (UUID, written uppercase like Swift),
  `title`, `round` ∈ `macpardy | doubleMacpardy | finalMacpardy`, `categories[].questions[]`
  with `value`, `clue`, `response`, `hasBeenPlayed`, `isDailyDouble`, optional `image`.
- **Swift requires `hasBeenPlayed` and `isDailyDouble`** (synthesized `Codable` with default
  values still requires the keys). Openpardy must always write them; it may be lenient when
  reading.
- Output JSON uses Swift's `.prettyPrinted, .sortedKeys` style (two-space indent, sorted
  keys) so diffs between the two apps are clean.
- Fixture test: every bundled game and a set of files written by Macpardy round-trip
  unchanged through Openpardy's reader and writer (`main/boards/macpardyFixtures.test.ts`,
  files in `tests/fixtures/macpardy/`).
- Differences from Macpardy: Openpardy writes `.openpardy` packages (D4), and CSV imports
  name their rounds `<file> - Openpardy`, `- Double Openpardy`, `- Final Openpardy`; both
  apps' suffixes are recognized when recovering a game title. The full format, as
  Openpardy implements it, is in [`docs/board-format.md`](docs/board-format.md).

### 4.2 Phone protocol v10 and `buzzer.html`

- Same paths on the built-in server: `GET /` and `/index.html` serve the page, WebSocket on
  `/ws`, default port 8472.
- Client → server messages carry their fields **at the top level** (`{"type":"join","version":10,"code":…}`,
  `{"type":"claim","teamID":…}`); server → client messages use `payload`. Keep both shapes
  exactly; port `BuzzerMessage.swift` encoders/decoders and its tests verbatim.
- Heartbeat is application-level JSON `ping`/`pong` (not WebSocket ping frames): ping every
  2 s, TTL 60 s, join TTL 5 s, tie window 75 ms, rate limits as `BuzzerConstants`.
- Page-side storage keys (`macpardy.deviceId`, `macpardy.lastDisconnect`) belong to the page;
  don't change them.
- The reserved `state` message's phase strings (`finalMacpardyCategory`, …) are wire values.

### 4.3 Auto-save

Openpardy's save is its own file (`<userData>/saved_game.json`) and needs no compatibility with
Macpardy's. Keep the same shape anyway (`schemaVersion` 1, `savedAt` ISO 8601, `game`,
`phase`, …) with these TypeScript-side choices, decided once and tested:

- UUID-keyed maps (`finalMacpardyWagers`, `finalMacpardyAnswers`) are written as **JSON
  objects keyed by UUID string**. (Swift's `JSONEncoder` writes `[UUID: Int]` as a flat
  `["<uuid>", 5, …]` array; Openpardy accepts that form when reading too, so a Macpardy save
  copied over by hand would still load.)
- `GamePhase` values are written as Swift raw values (`"Setup"`, `"Final Macpardy Category"`, …).
- Images embedded as base64 `data`, as Macpardy does, so a resume never needs the board file.

### 4.4 Host protocol v1

Openpardy's `RemoteBackend` speaks the host protocol in Macpardy `docs/buzzer-protocol.md`
("Host protocol — v1") to an unmodified server: `hello` (token, version, `resumeToken`,
`client`), `roomOpened`, the command and event tables, `ping`/`pong` every 5 s (20 s TTL),
grace period resume, and the error codes. `client` sends `openpardy/<version>`.

## 5. Platform mapping

| Macpardy (Apple API) | Openpardy (Electron / Node) | Notes |
|---|---|---|
| SwiftUI `Window` scenes, `.defaultLaunchBehavior(.suppressed)`, `.restorationBehavior(.disabled)` | `WindowManager` creating `BrowserWindow`s on demand; no restoration | Only Control opens at launch |
| `MacpardyAppDelegate.controlWindow` close → terminate | Control `closed` → `app.quit()` | On every platform, not just macOS |
| `applicationShouldTerminate` + `.terminateLater` | `app.on('before-quit')` → `preventDefault()`, ask the editor renderer, then `app.quit()` again | Same three-way prompt |
| `WindowCloseGuard` (NSWindowDelegate) | `BrowserWindow` `close` event → `preventDefault()` → renderer prompt → `destroy()` | Editor window |
| `applicationDockMenu` + `DockMenuBuilder` | `app.dock.setMenu()` (macOS); Windows: `app.setJumpList` is not a window list, so expose a **Window** menu instead | Window menu exists on all platforms |
| `.commands` (`GameCommands`, `FileCommands`, `HelpCommands`) | `Menu.setApplicationMenu` rebuilt on state change; items `enabled` from `commandAvailability` | Accelerators from the shortcut catalog (`CmdOrCtrl`) |
| `.keyboardShortcut` on buttons (board arrows, Return, ⌘S) | Renderer `keydown` handlers registered from the catalog | Not global shortcuts |
| `Settings` scene (⌘,) | Settings `BrowserWindow`; app menu "Settings…" (macOS) / Edit ▸ Settings (Win/Linux) | |
| `UndoManager` per window, Edit menu names | Custom Edit ▸ Undo/Redo items that route to the focused window's undo stack; native text undo inside focused inputs | See [Risks](#9-risks) |
| `UserDefaults` / `@AppStorage` | `SettingsStore` (JSON in `userData`) broadcast to windows | |
| Keychain (`KeychainHostTokenStore`) | `safeStorage` (`HostTokenStore`) | D8 |
| `NSDocumentController` recents, security-scoped bookmarks | `RecentBoards` JSON list (10, newest first) + `app.addRecentDocument` | No sandbox, so no bookmarks |
| Finder double-click / `.onOpenURL` | `open-file` (macOS), argv + `second-instance` (Win/Linux) | File associations via electron-builder |
| `FileDocument` + `.fileExporter`/`.fileImporter` | `dialog.showSaveDialog` / `showOpenDialog` in main, invoked by intents | |
| `NWListener` / `NWConnection` | `node:http` server + `ws` `WebSocketServer({ noServer })` on upgrade `/ws` | Bind `0.0.0.0` |
| `URLSessionWebSocketTask` (`HostSocket`) | `ws` client behind the same `HostSocket` interface | |
| `NWPathMonitor` (`NetworkPathSummary`) | `NetworkWatcher`: poll `os.networkInterfaces()` every 5 s and diff | Logs "Mac network changed" as "Network changed" |
| `getifaddrs` (`LocalNetworkInterfaces`) | `os.networkInterfaces()` with the same preference rules | |
| `ProcessInfo.beginActivity` (App Nap / idle sleep) | `powerSaveBlocker.start('prevent-app-suspension')` while the server runs | Plus `backgroundThrottling: false` on Control/Display |
| `os.Logger` + Console.app | stdout + own JSONL log in `<userData>/Logs`; no system log | Run files are `openpardy-<UTC>.jsonl`; `system-info.txt` has `OS:` / `Machine:` instead of `macOS:` / `Mac model:`; the save panel's privacy note shows on macOS only, so the Logs window shows it on Windows and Linux |
| `AVAudioPlayer` (`SoundPlayer`) | `HTMLAudioElement` in the Control renderer | `currentTime = offset` for the warning; the host's own track is checked by its first bytes and served over `openpardy-music:`, and AIFF isn't accepted (Chromium can't play it) |
| CoreImage QR | `qrcode` → data URL | |
| ImageIO decode/downscale/re-encode | sharp (+ HEIC, BMP fallbacks) | D6 |
| ZIPFoundation | fflate | |
| `Locale`/String Catalog | `locales/en.json` + `t()` | |
| `accessibilityReduceMotion` | `prefers-reduced-motion` media query | |
| Sandbox entitlements (`network.server`/`client`, user-selected files) | None. Firewall prompts instead: macOS Application Firewall, Windows Defender Firewall on first listen | Walkthrough text per platform |

## 6. Type and view mapping

Paths are relative to `src/`. `core/` = pure; `main/` = main process; `renderer/` = React.
Nested private types move with their parent unless listed.

### 6.1 App (`Macpardy/App/`)

| Swift | Openpardy |
|---|---|
| `MacpardyApp` (scenes, `hasSelectedGame`, all `.onChange` wiring) | `main/index.ts` (lifecycle) + `main/windows/WindowManager.ts` (scenes) + `main/game/GameHost.ts` (`hasSelectedGame`, start/resume/complete, auto-save, phase → sound cue; the buzzer `.onChange` wiring joins in #5) + `main/ipc/registerIpc.ts` (channels from `shared/ipc.ts`, payloads checked by `main/ipc/schemas.ts`) |
| `MacpardyAppDelegate` | `main/index.ts` (quit guard, open-file, argv, second instance), `WindowManager` (Control quits), `main/menu/applicationMenu.ts` (Dock menu) |
| `ClosureMenuItem` | not needed (Electron `MenuItem.click`) |
| `CompleteGameAction` (`\.completeGame`) | `GameHost.completeGame()` intent |
| `DockMenuBuilder` (+ `WindowInfo`, `Entry`) | `core/windows/dockMenuEntries.ts` (pure, tested); the Dock menu is built in `main/menu/applicationMenu.ts` |
| `Commands/GameCommands`, `FileCommands`, `HelpCommands` (+ the stock app, Edit, View, Window menus) | `core/menu/menuModel.ts` (the menus as data, tested) + `main/menu/applicationMenu.ts` (Electron menu, commands, rebuild on change) |
| `Commands/GameCommandAvailability` | `core/game/commandAvailability.ts` (used by menus and `ControlToolbar`) |
| `Commands/ShortcutCatalog` (`ShortcutArea`, `AppShortcut`, `ShortcutGroups`) | `core/shortcuts/catalog.ts` (`ShortcutArea`, `AppShortcut`, `shortcutGroups`), with per-platform accelerators |
| `Commands/ShortcutFormatter` | `core/shortcuts/formatter.ts` (⌘ glyphs on macOS, `Ctrl+` text elsewhere) |

### 6.2 Models (`Macpardy/Models/`)

| Swift | Openpardy |
|---|---|
| `Game` | `core/model/game.ts` (`Game`, `currentBoard()`) |
| `MacpardyBoard` (+ `sample`) | `core/model/board.ts` (`OpenpardyBoard`); sample in `core/model/fixtures.ts` (`sampleBoard(newId)`) |
| `MacpardyRound` | `core/model/round.ts` (`RoundKind` = `openpardy`/`doubleOpenpardy`/`finalOpenpardy`, `ROUND_WIRE` ↔ `macpardy`/`doubleMacpardy`/`finalMacpardy`, display-name keys) |
| `Category` | `core/model/category.ts` |
| `Question` | `core/model/question.ts` |
| `QuestionImage` (+ `omitQuestionImageData`) | `core/model/questionImage.ts` (`{path, data?: Uint8Array}`; encode with/without bytes); `nsImage` → renderer `useImageUrl()` |
| `Team` (`maxCount`, colors, `nextColor`, `defaultNewTeams`) | `core/model/team.ts`; `displayColor` → `renderer/theme/teamColors.ts` |
| `GamePhase` | `core/model/phase.ts` (`finalOpenpardyCategory`/`Question`/`Answer` ids; `PHASE_WIRE` ↔ Swift raw values) |
| `GameSnapshot` | `core/model/snapshot.ts` (in-memory shape with `finalOpenpardy*` fields, schema version) + `core/model/snapshotCodec.ts` (JSON with Macpardy keys, base64 images) |
| `GameState` (+ `ScoreReason`) | `core/game/gameStore.ts` (all intents, Final rules, buzz-in response); log labels in `core/game/labels.ts`; undo in `core/game/scoreUndo.ts`; debounced save trigger in `main/game/AutoSaver.ts` (wired by `GameHost`) |
| `ResponseCountdown` | `core/model/responseCountdown.ts` |
| `BoardNavigator`, `BoardPosition`, `BoardDirection` | `core/model/boardNavigator.ts` |
| `BoardDefaults` | `core/model/boardDefaults.ts` (strings via injected `t`) |
| `BoardEditorSession` (+ `CloseRequest`) | `main/boards/EditorSession.ts` (mailbox: pending draft, boards to play, close requests) |
| `BoardOpenCoordinator` (+ `PendingBoard`, `PendingReplacement`, `PendingEdit`) | `main/boards/BoardOpenCoordinator.ts`; its dialogs rendered by `renderer/windows/control/dialogs/BoardOpenDialogs.tsx`; OS open paths picked by `core/board/openableBoard.ts` |
| `WalkthroughCoordinator` | `core/walkthrough/coordinator.ts` (pure: availability + "seen" store injected), hosted by `main/game/GameHost.ts`; seen flag in `SettingsStore` |

### 6.3 Services (`Macpardy/Services/`)

| Swift | Openpardy |
|---|---|
| `GameTimer` (`GameTimerService.swift`) | `core/game/gameTimer.ts` (anchor-based, injected clock/scheduler, warning cue events) |
| `GameSaveStore` | `main/persistence/SaveStore.ts` (atomic write via temp + rename, `baseDirectory` injectable) |
| `AppSettings` (+ `Key`, `BuzzerServerMode`) | `core/settings/appSettings.ts` (keys, ranges, clamps, `externalServerURL`; game keys + `GameSettings` since Phase 2) + `main/persistence/SettingsStore.ts` |
| `FileManagerService`, `MacpardyBoardsDocument` | `main/boards/FileService.ts` (read, sanitized default names, save dialogs) |
| `BoardPackage` (+ `PackageError`, `BoardFile`, `GameFile`, `UTType.macpardyBoard`) | `core/board/boardFile.ts` (JSON schema, decode/encode, path safety), `core/board/swiftJson.ts` (Swift's pretty-printed sorted-key style), `core/board/imageType.ts` + `main/boards/BoardPackage.ts` (zip, limits) over `main/boards/zipArchive.ts` (fflate; size + CRC checked) |
| `BoardLoader` (+ `FileKind`, `JSONProblem`, `LoadError`) | `main/boards/BoardLoader.ts` (by extension) + `core/board/boardLoadErrors.ts` (field paths from zod issues) |
| `BoardLoader+Messages` (`BoardLoadProblem`, `BoardLoadReport`) | `core/board/boardLoadReport.ts` (messages via `t`) |
| `BundledGameLibrary`, `BundledGame` | `main/boards/BundledGames.ts` (lists `resources/games`; path from `main/boards/resourcePaths.ts`) |
| `ImageImporter` (+ `ImportError`, `Output`) | `main/boards/ImageImporter.ts` (sharp + `heic-decode` + `main/boards/bmp.ts`; same limits: 25 MB, 1920 px, PNG if alpha else JPEG 85%, metadata stripped) |
| `RecentBoards`, `RecentBoardsStorage`, `DocumentControllerRecentsStorage` | `main/boards/RecentBoards.ts` with a `RecentsStorage` interface (JSON file; in-memory for tests) + `main/boards/electronRecents.ts` (`app.addRecentDocument`) |
| `CSVImport/CSVParser` | `core/csv/csvParser.ts` |
| `CSVImport/CSVBoardImporter` (+ messages) | `core/csv/csvBoardImporter.ts` + `core/csv/csvIssueMessages.ts` |
| `CSVImport/CSVBoardTemplate` | `core/csv/csvBoardTemplate.ts` |
| `CSVImport/CSVImportDocuments` (`CSVTemplateDocument`, `MacpardyJSONBoardDocument`) | save-dialog helpers in `main/boards/FileService.ts` |
| `Sound/SoundEffect`, `SoundCue` | `core/sound/soundEffect.ts` (+ `SoundSink`; `final_macpardy.wav` becomes `final_openpardy.wav`), `core/sound/soundCue.ts` |
| `Sound/Soundtrack` | `core/sound/soundtrack.ts` (tracks, lists, defaults, volume clamp) |
| `SoundPlayer.importCustomTrack` / `removeCustomTrack` | `main/sound/CustomTrackStore.ts` (`<userData>/Music`) + `core/sound/audioSniff.ts` (stands in for `AVAudioPlayer`'s check; no AIFF) + `main/sound/musicUrl.ts` (`openpardy-music:` scheme to the Control window) |
| `Sound/SoundPlayer` | `renderer/sound/SoundPlayer.ts` (`<audio>`) + `useSoundPlayer.ts`; the settings (`sound.effectsEnabled`, `sound.musicEnabled`, `sound.soundtrack`, `sound.musicVolume`) are in `SettingsStore`, the preview in `main/settings/SettingsHost.ts` |
| `AppLogger`, `MacpardyLogger` | `main/logging/AppLogger.ts` (`AppLogger.control/display/database/buzzer/network`); renderers log through `renderer/logging/log.ts` → IPC |
| `Logging/LogEntry` (`LogLevel`, `LogCategory`) | `core/logging/logEntry.ts` |
| `Logging/LogRingBuffer` | `core/logging/ringBuffer.ts` |
| `Logging/LogCenter` | `main/logging/LogCenter.ts` (5,000-line buffer, pushes to the Logs window) |
| `Logging/LogFileStore`, `LogRun` | `main/logging/LogFileStore.ts` (JSONL per launch, ~1 s flush / 64 KB, 5 MB run cap, prune to 9 runs + 15 MB at launch) |
| `Logging/LogExporter`, `LogArchiveDocument` | `main/logging/LogExporter.ts` (zip `logs/*.log`, `raw/*.jsonl`, `system-info.txt`, compressed off the main thread by fflate's async `zip`); JSONL coding, text lines and file names in `core/logging/logLine.ts`; the save flow in `main/logging/LogsHost.ts` |
| `Logging/SystemInfoReport` | `core/logging/systemInfoReport.ts` (app, OS, machine, port, protocol, IPs, teams); main gathers the values in `index.ts` |
| `Logging/VerboseLogging` (`LogDescribable`, `LogValue`, `LogLabel`, `LogCapture`) | `core/logging/verbose.ts` (`describe()`, `logLabel()`, `lengthOf`), `core/logging/logger.ts` (`Logger` with `change`/`state`/`tap`/… helpers), `core/logging/captureLogs.ts` (test sink) |
| `Logging/SettingsChangeLog` | `main/settings/SettingsHost.ts` (logs each change it applies) |
| `Buzzer/BuzzerState` | `main/buzzer/BuzzerState.ts` (same public API; observable via an event emitter → IPC slice) |
| `Buzzer/BuzzerBackend` (`BuzzerBackendSession`, `BuzzerConnectionStatus`, `BuzzerBackendError`) | `main/buzzer/BuzzerBackend.ts` (interface + error type with i18n keys) |
| `Buzzer/EmbeddedBuzzerBackend` | `main/buzzer/EmbeddedBackend.ts` |
| `Buzzer/BuzzerServer` | `main/buzzer/BuzzerHttpServer.ts` (http + ws, power save blocker) |
| `Buzzer/ClientSession` | `main/buzzer/WsPhoneConnection.ts` (implements `core/buzzer/room/BuzzerConnection`) |
| `Buzzer/DisconnectReason+Network` | `main/buzzer/disconnectReasonNode.ts` (Node `errno` codes → reason text) |
| `Buzzer/RemoteBuzzerBackend` | `main/buzzer/RemoteBackend.ts` (reconnect with backoff inside the grace period) |
| `Buzzer/HostSocket`, `URLSessionHostSocket`, `BuzzerHostLimits` | `main/buzzer/HostSocket.ts` (`ws` client; fake in tests) |
| `Buzzer/HostTokenStore` (Keychain / in-memory) | `main/persistence/HostTokenStore.ts` (async `safeStorage` / in-memory; refuses to save when Linux has no keyring (`isKeystoreBacked`)) |
| `MacpardyApp` buzzer backend factory, settings bindings | `main/index.ts` (`createBackend` by `serverMode`) + `main/settings/SettingsHost.ts` (`SettingsView` / `SettingsIntent` over IPC) |
| `Buzzer/AppBuzzerLogger` | not needed: the room logs straight to `AppLogger.buzzer` through the core `Logger` |
| `Buzzer/QRCodeGenerator` | `main/buzzer/qr.ts` |
| `Buzzer/LocalNetworkInterfaces` (+ `Address`) | `main/buzzer/LocalNetworkInterfaces.ts` (preference rule extracted to `core/buzzer/preferredAddress.ts`) |
| `Buzzer/NetworkPathSummary` | `main/buzzer/NetworkWatcher.ts` |

### 6.4 Buzzer package (Macpardy-Buzzer-Server)

| Swift | Openpardy |
|---|---|
| `BuzzerCore/Room/BuzzerRoom` (+ `PhoneSession`) | `core/buzzer/room/BuzzerRoom.ts` (synchronous: Node runs one handler at a time, so no queue; events through `onEvent(listener)` instead of an `AsyncStream`) |
| `Room/BuzzerConnection` | `core/buzzer/room/BuzzerConnection.ts` |
| `Room/BuzzerScheduler`, `ScheduledWork`, `SystemBuzzerScheduler` | `core/util/scheduler.ts` (`Scheduler`, `testScheduler`) + `main/util/systemScheduler.ts` |
| `Room/BuzzerRoomEvent` | `core/buzzer/room/BuzzerRoomEvent.ts` |
| `BuzzerEngine`, `BuzzerMode`, `BuzzerPhoneState` | `core/buzzer/engine.ts` |
| `BuzzTieResolver`, `Buzz` | `core/buzzer/tieResolver.ts` |
| `TeamClaimRegistry` | `core/buzzer/claimRegistry.ts` |
| `FinalWagerBook` (+ `WagerInfo`, `WagerSubmission`, `WagerRejectReason`) | `core/buzzer/finalWagerBook.ts` |
| `FinalAnswerBook` (+ `FinalAnswerWindow`, `AnswerInfo`, `AnswerSubmission`, `AnswerRejectReason`) | `core/buzzer/finalAnswerBook.ts` (`FinalAnswerWindow`, max length and `normalize` since Phase 2; the book in Phase 5) |
| `AttemptRateLimiter` | `core/buzzer/rateLimiter.ts` |
| `JoinCodeGenerator` | `core/buzzer/joinCode.ts` (same alphabet, injected random) |
| `BuzzerMessage` (`BuzzerTeam`, `ServerMessage`, `ClientMessage`, `PhoneUIEvent`, reject reasons, `ResponseTimerInfo`) | `core/buzzer/messages.ts` |
| `DisconnectReason` | `core/buzzer/disconnectReason.ts` |
| `WebSocketCloseCode` | `core/buzzer/closeCode.ts` |
| `WebSocketFrameParser`, `WebSocketFrame` | not ported (`ws` does framing) |
| (new) | `core/buzzer/preferredAddress.ts`: which local IPv4 the join link uses, with Windows and Linux adapter names |
| `PhoneDisconnectReport` | `core/buzzer/phoneReport.ts` |
| `UserAgentSummary` | `core/buzzer/userAgent.ts` |
| `LogDuration` | `core/buzzer/logDuration.ts` |
| `BuzzerConstants` | `core/buzzer/constants.ts` |
| `Logging/BuzzerLogging` (`BuzzerLogLevel`, `BuzzerLogKind`, `NoBuzzerLogging`, …) | not ported: the room takes the core `Logger` (`core/logging/logger.ts`) with `team` / `remote` metadata; main passes `AppLogger.buzzer` |
| `BuzzerHostProtocol` (`HostCommand`, `HostHello`, `HostEvent`, `RoomOpened`, `HostError`, `BuzzerHostConstants`, `HostWire`) | `core/buzzerHost/{commands,events,constants,wire}.ts` |
| `BuzzerWebPage` + `buzzer.html` | `resources/buzzer/buzzer.html` (vendored, D5) |
| `BuzzerHub`, `ServerConfiguration`, `ForwardedFor`, `SecureToken`, `StreamBuzzerLogger` | not ported (server stays Swift) |
| `BuzzerServerNIO`, `MacpardyBuzzerServer` | not ported; Openpardy's CI runs the Docker image for integration tests |

### 6.5 Views (`Macpardy/Views/`) → `renderer/`

Each SwiftUI screen folder (`SomeView.swift`, `Components/`, `Extensions/`, `Models/`) becomes
a component folder (`SomeView.tsx`, `components/`, `someView.helpers.ts`, `model/`). Paths
below are under `renderer/windows/` unless they start with `components/`.

**Launch, walkthrough, dialogs**

| Swift | Openpardy |
|---|---|
| `LaunchScreenView` (+ `GamePickerMode`, `+Extension`) | `control/launch/LaunchScreen.tsx` |
| `LaunchScreenView/Components/LaunchActionTile` | `control/launch/components/LaunchActionTile.tsx` |
| `…/BuiltInGamePicker` | `control/launch/components/BuiltInGamePicker.tsx` |
| `…/ResumeGameBanner` | `control/launch/components/ResumeGameBanner.tsx` |
| `BoardLoadErrorView` | `control/dialogs/BoardLoadErrorDialog.tsx` |
| `Shared/BoardOpenDialogs` | `control/dialogs/BoardOpenDialogs.tsx` |
| `Walkthrough/WalkthroughView` (+ `WalkthroughStep`, `WalkthroughStepCard`, `WalkthroughProgressDots`) | `control/walkthrough/Walkthrough.tsx` + `components/`; steps in `core/walkthrough/steps.ts` |
| `Control/NewGameView` (+ `BuildInEditorOption`, `CSVImportOption`, `NewGameOptionCard`, `ReadyToPlayView`, `DefaultTextWarningView`, `CSVIssueList`) | `control/newGame/NewGameDialog.tsx` + `components/` (one file each) |

**Control window**

| Swift | Openpardy |
|---|---|
| `ControlView` (+ `+Extension`) | `control/game/ControlView.tsx` |
| `ControlViewContent` | `PhaseContent` in `control/game/ControlView.tsx` |
| `ControlToolbar` | `control/game/components/ControlToolbar.tsx` |
| `SoundMenu` | `control/game/components/SoundMenu.tsx` (the music popover from the soundtrack picker design) |
| `SoundtrackRow` | `components/shared/sound/SoundtrackRow.tsx` (+ `SoundtrackList`, `MusicVolumeSlider.tsx`) |
| `BuzzerStatusButton` (+ `BuzzerPopoverContent`, `BuzzerPhoneRow`, `+Extension`) | `control/game/components/buzzerStatus/` |
| `TeamScoreStripView` (+ `TeamScoreStripMode`, `TeamScoreCard`) | `control/game/components/teamScoreStrip/` |
| `ScoreControlsView` (+ `ScoreContent`) | `control/game/components/scoreControls/` |
| `TimerControlsView` (+ `TimerDisplayRow`, `TimerPlaybackControls`) | `control/game/components/timerControls/` |
| `Phases/SetupControlView` (+ `TeamSetupCard`, `BuzzerJoinInfoView`, `TeamSlot`) | `control/game/phases/setup/` |
| `Phases/BoardControlView` (+ `ControlBoardGrid`, `ControlQuestionTile`) | `control/game/phases/board/` |
| `Phases/QuestionControlView` (+ `QuestionPanels`) | `control/game/phases/question/` |
| `Phases/DailyDoubleControlView` | `control/game/phases/dailyDouble/` |
| `Phases/FinalMacpardyCategoryControlView` (+ content) | `control/game/phases/finalCategory/` |
| `Phases/FinalMacpardyControlView` (+ content) | `control/game/phases/final/` |

**Display window**

| Swift | Openpardy |
|---|---|
| `WaitingForGameView` | `display/WaitingForGame.tsx` |
| `PresentationView` (+ `+Extension.phaseContent`, `buzzerJoinContent`) | `display/presentation/Presentation.tsx` |
| `BoardView` (+ `BoardGrid`, `BoardView+Intro`, `CategoryColumnView`, `QuestionTileView`) | `display/presentation/board/` |
| `QuestionView` (+ `QuestionContent`, `QuestionClue`, `QuestionHeading`, `QuestionImageDisplay`) | `display/presentation/question/` |
| `AnswerView` (+ `AnswerContent`, `AnswerResponse`) | `display/presentation/answer/` |
| `DailyDoubleView` (+ `DailyDoubleContent`, `DailyDoubleFlash`, `DailyDoubleTitle`, `DailyDoubleMotion`) | `display/presentation/dailyDouble/` |
| `FinalMacpardyView` (+ `Header`, `Content`, `Category`, `Question`, `Answer`, `TeamReveal`, `PhaseContent`) | `display/presentation/final/` |
| `ScoreboardView` (+ `ScoreboardContent`, `TeamScoreView`, `TeamScoreContent`) | `display/presentation/scoreboard/` |
| `TimerView` (+ `CountdownView`, `CountdownContent`, `CountdownText`) | `display/presentation/timer/` |
| `SetupPhase/SetupPhaseContent` (+ `DisplayBuzzerJoinPanel`, `DisplayTeamConnectionRow`) | `display/presentation/setup/` |
| `JoinScreen/JoinScreenContent` | `display/presentation/joinScreen/JoinScreen.tsx` |

**Editor window**

| Swift | Openpardy |
|---|---|
| `CreateMacpardyGameView` (+ `+Extension`) | `editor/BoardEditor.tsx` |
| `Models/BoardDraft` (+ `ShapeError`) | `core/board/boardDraft.ts` (pure; `makeBoards` since Phase 2 for `BoardDefaults`; `boardDraftFromBoards` + shape errors since #3, for the board loader) |
| `Models/CreateMacpardyGameModels` (`DraftCategory`, `DraftQuestion`, `EditingQuestion`, `DraftFinalMacpardy`) | `core/board/draftModels.ts` (`DraftFinalOpenpardy`) |
| `Models/UnfilledField` (+ `Kind`) | `core/board/unfilledField.ts` |
| `Models/EditorUndoHistory` (`EditorChange`, `Decision`) | `core/board/editorUndoHistory.ts` |
| `Models/EditorUndoController` | `core/board/editorUndoController.ts` (the stacks) + `editor/useEditorUndo.ts` |
| `BoardDraft` `Equatable` | `core/board/draftEquality.ts` (`draftsEqual`) |
| `Components/DraftBoard`, `BoardRow`, `CategoryRow`, `QuestionTileButtonView` | `editor/components/draftBoard/` |
| `Components/DraftBoardControls` (+ `UnfilledSummary`), `RoundIndictator` | `editor/components/DraftBoardControls.tsx`, `RoundIndicator.tsx` |
| `Components/EditableCategoryHeaderView`, `GameTitleEditor`, `RoundTitleEditor` | `editor/components/titles/` |
| `Components/QuestionEditorView`, `MultilineTextEditor` | `editor/components/QuestionEditor.tsx`, `MultilineTextField.tsx` |
| `Components/QuestionImageEditor` | `editor/components/QuestionImageEditor.tsx` |
| `Components/DraftFinalMacpardyView` | `editor/components/DraftFinal.tsx` |

**Logs, settings, shortcuts**

| Swift | Openpardy |
|---|---|
| `Logs/LogsView` (+ `+Extension`, `LogRow`) | `logs/LogsWindow.tsx` + `components/LogRow.tsx`, `components/LogsToolbar.tsx` (rows use `content-visibility: auto` instead of a virtualization library); live lines from `hooks/useLogs.ts` |
| `Logs/LogsView/Models/LogFilter` (+ `LogSource`) | `core/logging/logFilter.ts` |
| `Settings/SettingsView` | `settings/SettingsWindow.tsx` (tabs) |
| `SoundSettingsPane`, `GameSettingsPane` (+ `TeamNameField`) | `settings/sound/SoundSettingsPane.tsx`, `settings/game/GameSettingsPane.tsx` (+ `components/TeamNameField.tsx`); the Display switch is a section of the Game tab, as in Macpardy |
| `BuzzerSettingsPane` | `settings/buzzers/BuzzerSettingsPane.tsx` (#5) |
| `Shortcuts/KeyboardShortcutsView` (+ `ShortcutRow`) | `shortcuts/ShortcutsWindow.tsx` + `components/ShortcutRow.tsx` |

**Shared**

| Swift | Openpardy |
|---|---|
| `MacpardyTheme` (+ `Assets.xcassets` Theme/Team color sets) | `renderer/theme/tokens.css` (generated) + `renderer/theme/theme.ts` (sizes, weights) |
| `MacpardyMotion`, `BoardReveal`, `FlipEffect` | `components/shared/motion/` (`motionTimings`, `useShouldAnimate()`, `FlipIn`, `PhaseTransition`); `BoardReveal` + the intro in `display/presentation/board/` (`boardIntro.helpers.ts`, `useBoardIntro.ts`) |
| `LargeButton`, `GameTitleView`, `CategoryHeaderView`, `QuestionValueView`, `QuestionImagePlaceholder`, `ResponseTimerDots`, `UnfilledIndicator`/`UnfilledIcon`, `BuzzerReconnectingBanner` | `components/shared/<Name>.tsx` (one each) |
| `WindowCloseGuard` (+ `Coordinator`, `WindowReportingView`) | `WindowManager.setCloseGuard` + `main/ipc/registerEditorIpc.ts` (close / quit handshake with the editor) |
| `Logging/LoggedButton` | `components/shared/logging/LoggedButton.tsx` |
| `Logging/UIActionLog` (`UIActionSource`) | `renderer/logging/uiActionLog.ts` |
| `Logging/View+Logging` (`.logPresentation`, `.logCommit`, `.onLoggedTapGesture`, `.logWindowLifecycle`) | `renderer/logging/hooks.ts` (`useLogPresentation`, `useLogCommit`, `LoggedPressable`, window lifecycle logged in main) |

### 6.6 Resources and build

| Macpardy | Openpardy |
|---|---|
| `Localizable.xcstrings` (499 keys) | `locales/en.json` via `scripts/import-xcstrings.ts` (keys kept; `%lld`/`%@` → `{0}`, `{1}`) |
| `Assets.xcassets` (AccentColor, 16 Theme + 6 Team color sets, AppIcon) | `tokens.css` via `scripts/import-colors.ts` (light/dark variants); icons from `Macpardy-icon.svg` |
| `Resources/Sounds/*.wav`, `*.mp3` | `resources/sounds/` |
| `Resources/Games/*.json` | `resources/games/` |
| `Project.swift` (Tuist), Info.plist UTI + document types | `package.json` + `electron-builder.yml` (`fileAssociations` for `.openpardy`, `.macpardy`) |
| `Config/Macpardy.entitlements` | none (see §5) |
| `.swiftlint.yml` (`unlogged_tap`) | ESLint rule `openpardy/logged-press` (see CLAUDE.md) |
| `scripts/export.sh`, `EXPORTING.md` | `pnpm dist` (electron-builder) + `docs/releasing.md` |
| `.github/workflows/ci.yml`, `release.yml` | CI matrix macOS/Windows/Linux: typecheck, lint, Vitest, Playwright, `dist`; manual Release workflow |

### 6.7 Tests

Every XCTest file gets a Vitest counterpart next to the module it tests
(`<module>.test.ts`). Port the assertions, not just the names.

| Macpardy tests | Openpardy tests |
|---|---|
| `BoardPackageTests`, `BoardLoaderTests`, `BundledGameLibraryTests`, `ImageImporterTests`, `QuestionImageAutoSaveTests`, `BoardDefaultsTests`, `BoardIntroTests`, `BoardNavigatorTests`, `BoardHighlightTests`, `RecentBoardsTests`, `BoardOpenCoordinatorTests` | `main/boards/*.test.ts`, `core/board/*.test.ts`, `core/model/*.test.ts` |
| `CSVParserTests`, `CSVBoardImporterTests` | `core/csv/*.test.ts` |
| `GameStateUndoTests`, `GameStateEndGameTests`, `GameStateLoggingTests`, `FinalWagerDefaultsTests`, `FinalAnswerGameStateTests`, `ResponseTimerTests`, `GameTimerLoggingTests`, `GameCommandAvailabilityTests`, `TeamTests`, `SessionLifecycleTests` | `core/game/*.test.ts`, `core/model/team.test.ts`, `main/game/GameHost.test.ts` |
| `EditorUndoHistoryTests`, `EditorUndoLoggingTests`, `UnfilledFieldTests` | `core/board/*.test.ts` |
| `BuzzerStateTests` (+ `FakeBuzzerBackend`), `BuzzerStateLoggingTests`, `BuzzerServerTests`, `RemoteBuzzerBackendTests` (+ `FakeHostServer`), `LocalNetworkInterfacesTests`, `DisconnectReasonTests`, `AppBuzzerLoggerTests` | `main/buzzer/*.test.ts` (real sockets on localhost for the server) |
| Buzzer package `BuzzerCoreTests/*` (16 files) and `BuzzerHostProtocolTests` | `core/buzzer/**/*.test.ts`, `core/buzzerHost/*.test.ts` |
| `LogRingBufferTests`, `LogFileStoreTests`, `LogFilterTests`, `LogExporterTests`, `VerboseLoggingTests`, `LogVolumeTests`, `SettingsChangeLogTests` | `core/logging/*.test.ts`, `main/logging/*.test.ts` |
| `AppSettingsTests`, `ShortcutCatalogTests`, `ShortcutFormatterTests`, `DockMenuBuilderTests`, `SoundPlayerTests`, `WalkthroughTests` | `core/settings`, `core/shortcuts`, `core/windows`, `renderer/sound`, `core/walkthrough` |
| — | `tests/e2e/`: play a game end to end with two simulated phones; resume after kill; editor save/close prompts |

## 7. Phased plan

Each phase ends in a working, tested state on all three OSes in CI. The GitHub issues are
cut differently ("Phase 1: Project scaffold…" is Phase 0 here); the issues track the work, and
this section sets the order. Don't start a phase
before the previous one's exit criteria hold. Phases 5 and 6 are independent and can run in
parallel once phase 4 is done.

### Phase 0: Scaffold

- electron-vite project (main, preload, renderer), TypeScript strict, pnpm, ESLint with the
  layering and logging rules, Vitest, Playwright `_electron`, electron-builder producing an
  unsigned dmg / nsis / AppImage.
- Secure defaults: `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, strict
  CSP, no remote content, `setWindowOpenHandler` denying everything, navigation locked.
- The import scripts moved out of Phase 0 into the phase that first uses each import:
  strings → `locales/en.json` and colors → `tokens.css` in Phase 3; sounds and games in
  Phase 4; `buzzer.html` (pinned tag recorded in `resources/buzzer/VERSION`) in Phase 5;
  icons in Phase 9. Phase 0 ships a stub `locales/en.json` and `tokens.css`.
- CI matrix (macos, windows, ubuntu): typecheck, lint, unit, e2e smoke, `dist`.

**Exit:** empty Control window launches on all three OSes from CI artifacts.

### Phase 1: Core models and file formats

- `core/model/*`, `core/board/boardFile.ts`, `core/csv/*`, `boardDefaults`, `boardNavigator`.
- `main/boards/BoardPackage`, `BoardLoader`, `BundledGames`, `ImageImporter`, `FileService`.
- `main/persistence/SaveStore` and snapshot encode/decode.
- Port the board, CSV, image and snapshot tests. Add Macpardy-written fixture files.

**Exit:** every Macpardy board fixture and bundled game round-trips; CSV errors match
Macpardy's row/column reports; image limits enforced.

### Phase 2: Game engine

- `core/game/gameStore.ts` with every `GameState` intent, Final wager defaults and limits,
  Final answer window, buzz-in response, highlight, end game; `gameTimer`; `scoreUndo`;
  `commandAvailability`; `soundCue`; log labels.
- `core/logging` verbose helpers so the engine logs from day one.

**Exit:** ported `GameState*`, `ResponseTimer`, `FinalWager*`, `FinalAnswer*`, `GameTimer*`,
`GameCommandAvailability` tests pass with a fake clock.

### Phase 3: Shell, IPC, logging, settings

- `WindowManager`, Control-closes-app, typed IPC contract (`shared/ipc.ts`) with zod-checked
  payloads, preload API, `GameHost` holding the store, renderer `useGame()` hook.
- Application menu from the shortcut catalog, enabled state from `commandAvailability`.
- `AppLogger`, `LogCenter`, `LogFileStore` (retention, caps, flush on quit), renderer logging
  bridge, `LoggedButton`, `SettingsStore` + `SettingsChangeLog`.

**Exit:** menu items enable/disable per phase in a scripted e2e; a run's JSONL log
reconstructs that session; settings persist and clamp.

### Phase 4: Control + Display (no phones)

- Launch screen, built-in game picker, resume banner, walkthrough shell.
- Setup, Board (arrow highlight mirrored on Display), Question, Daily Double, Answer, Final
  category/question/answer, scoreboard, timer ring, score strip with undo, toolbar, Sound menu.
- Display: all phases, waiting screen, animations (board intro, clue flip, Daily Double
  burst, Final slide, score roll) with the Settings toggle and `prefers-reduced-motion`.
- `SoundPlayer`, `BoardOpenCoordinator` (Import, Open Recent, Finder/argv open, Play/Edit,
  "end current game?"), auto-save debounce and resume.

Issue #4 split this phase: the Sound menu, `SoundPlayer` and Display animations moved to #7
(done there, with the Sound and Game settings panes),
and `BoardOpenCoordinator` (Import, Open Recent, OS open) and the app menus to #8 (done
there: the menus own every shortcut except the board's plain keys and the editor's ⌘S, ⌘Z and
⇧⌘Z).

**Exit (milestone A):** a full three-round game with buzzers off can be hosted on each OS;
kill-and-resume works; checklist sections 1, 3, 5 (non-buzzer rows) ticked.

### Phase 5: Phone buzzers (built-in server)

> Tracked in issue #5, which also covers Phase 7: the built-in server landed first (this
> phase), the self-hosted server and the Buzzers settings pane follow in a second PR.

- Port `BuzzerCore` to `core/buzzer` with all its tests (room tests on `TestScheduler`).
- `BuzzerHttpServer` (http + ws, `/`, `/index.html`, `/ws`), `WsPhoneConnection`,
  `EmbeddedBackend` (local IP choice, port from Settings, PIN, network watcher, power save
  blocker), `BuzzerState` with `resync()`, `FakeBuzzerBackend` tests.
- `GameHost` wiring identical to `MacpardyApp`'s `.onChange` block: teams, scores, mode,
  wagering, answering, first buzz → response timer, response timer → phones, buzzers on/off
  mid-game, stop on leaving a game.
- UI: setup join panel, Buzzers popover (QR, PIN, copy link, phone rows, remove phone, View
  Logs), join screen on Display (⌘J), disconnected team flags, response dots.
- E2E with two headless phone clients driving `buzzer.html` in Playwright.

**Exit (milestone B):** phones on the LAN join, claim, buzz (ties resolved), Final wager and
answer, reconnect with their team; Swift `BuzzerRoomTests` scenarios all pass in TS.

### Phase 6: Board editor and New Game

- `BoardDraft`, unfilled fields, editor undo history + controller, image editor (sharp
  import), title editors, Final editor, save flows (`.openpardy` vs `.json`), Play Now,
  close-window and quit guards, "replace editor changes?".
- New Game dialog: build in editor, CSV template download, CSV upload with issue list and
  default-text warning, Save and Play.

**Exit:** editor checklist rows ticked; editor undo tests pass; a board created in Openpardy
opens in Macpardy (after rename, D4) and vice versa.

### Phase 7: External buzzer server

- `core/buzzerHost` port with tests; `HostSocket`, `RemoteBackend` (hello, resume token,
  backoff within the grace period, status → `isReconnecting`, resync on `roomOpened`),
  `HostTokenStore` on `safeStorage`; Buzzer settings pane (mode, URL validation, token).
- CI job that runs the `ghcr.io/liljimmyk99/macpardy-buzzer-server` image and plays a game
  through it (reuse `scripts/smoke-test.mjs` logic for the phone side).

Done in #5 (with Phase 5). The CI job builds the server image from its `0.1.0` tag instead of
pulling it, because the GHCR package isn't public; `tests/e2e/externalServer.spec.ts` plays
through it with a Playwright phone. The Settings window holds only the Buzzers pane; the other
panes come with Phase 8.

**Exit:** reconnect within grace keeps PIN and phones; expiry shows the error; token never in
logs (asserted by a log-capture test).

### Phase 8: Logs, settings, shortcuts, polish

- Logs window (run picker, category/level/team filters, search, follow latest, Jump to
  Latest, copy), Export Logs… zip with system info and the privacy note.
- Settings window panes (Sound, Game, Display, Buzzers), Keyboard Shortcuts window, Window
  menu / dock menu, walkthrough content per OS (firewall prompts), Help menu.
- Accessibility pass (keyboard focus, contrast with the board palette, screen-reader labels).

**Exit:** whole parity checklist ticked.

### Phase 9: Release

- Icons and document icons, file associations, single-instance handling verified per OS.
- Release workflow (manual, version from `package.json`, tag, attach dmg/exe/AppImage).
- Port docs: README, features, architecture (this structure), board format, CSV import,
  sounds, buzzer protocol (pointer + Openpardy deltas), troubleshooting per OS.
- Decide on signing/notarization (D9).

Packaging done in #10: `build/icon.png` (Macpardy's artwork) for every OS, a `.deb` next to the
AppImage, `.openpardy` (owner) and `.macpardy` (alternate) associations with macOS UTI
declarations and Linux MIME types, About showing the version, and
`.github/workflows/release.yml`. The issue asked for a release on a pushed tag; the workflow is
started by hand on `master` and creates the tag itself instead, as Macpardy's does and
AGENTS.md requires. macOS ships two dmgs (arm64 and x64, each built on its own runner, since
sharp's binary is per architecture). Builds stay unsigned (D9); `docs/releasing.md` has the
open-anyway steps.

## 8. Parity checklist

Tick a row only when it works on macOS, Windows and Linux and has a test (unit or e2e) where
one is possible.

### Getting a game
- [x] Launch screen tiles: Play, New Board, Edit Board; "Take the tour" link
- [ ] Resume banner (round, team count) with Resume / Discard (Discard confirms)
- [ ] Play: built-in game picker + "Load my own file…"; resume-or-new prompt when a save exists
- [x] File ▸ New Board (⌘N), Import Board… (⌘O) for `.openpardy`/`.macpardy`/`.json`/`.zip`/`.csv`
- [x] File ▸ Open Recent: last 10, newest first, Clear Menu, "No Recent Boards", missing file → error + removed
- [x] Play / Edit / Cancel after picking a file; "End the current game and open this board?" mid-game
- [ ] Opening a board from the OS (double-click, drag to dock/taskbar, argv on Win/Linux)
- [x] Edit Board: built-in opens as a copy (`<Title> copy.json`), originals never written
- [ ] Load error sheet listing every problem with JSON field path or CSV row/column; nothing partly loaded

### Board editor
- [x] New board fully filled with default text, standard values, Daily Doubles pre-placed (1 + 2)
- [x] Unfilled/default fields outlined live, running count, warn-on-save with Keep Editing / Save Anyway
- [x] Game title and per-round titles (blank = round name)
- [ ] 6 × 5 per round with editable values; Final category + clue (Macpardy's editor has no value editing either: values are kept as loaded)
- [x] Per clue: clue, response, Daily Double toggle, picture (PNG, JPEG, HEIC/HEIF, GIF, TIFF, BMP, WebP; ≤ 25 MB; 1920 px; PNG if alpha else JPEG 85%)
- [x] Tile states: complete, incomplete, has image
- [x] Save: new → package; edited → `.json`, or package if any picture; Play Now after save
- [x] Close window / quit with unsaved edits to a loaded board → Save… / Don't Save / Cancel
- [x] Tab / Shift-Tab between clue and response (and Final category); ⌘S
- [x] Undo/redo steps named (Edit Title, Rename Round, Edit Category, Edit Clue, Edit Answer, Change Value, Toggle Daily Double, Add Image, Remove Image), 1 s typing coalescing, undo to saved clears dirty state, history cleared on close/load

### New Game / CSV
- [x] New Board dialog: Build in the editor / Import from CSV; Esc cancels
- [x] Download Template (matches `csv-import-example.csv` and `BoardDefaults`)
- [x] CSV rules: columns any order, case-insensitive headers, extra columns ignored, `round`/`category`/`value`/`question`/`answer`/`daily_double`, `$1,000` values, 6 × 5 per round, exactly one Final row, BOM, RFC 4180 quoting, spreadsheet row numbers
- [x] Every issue listed; default-text warning with Cancel / Play Anyway; Save and Play writes `.json`; title from file name

### Running a game
- [ ] Control toolbar: round title + progress, Buzzers (hidden when off), Show Display, Final, Next Round, Sound menu, Shortcuts button, Return to Board on clues
- [x] Setup: up to 6 team cards (rename ≤ 100 chars, color swatch, remove, Add Team), Start Game
- [x] Board: click or arrows + Return/Space; highlight skips played tiles and shows on Display; mouse hover moves it; DD badge and picture marker host-only
- [x] Daily Double: team picker, wager, quick wagers, Show Question; default wager max(value, 1000)
- [ ] Question: clue tile, host-only response, Reveal Answer (⌘R), first buzz + response dots, timer ring with start/pause (⌘T), reset (⌘←), ±5 s (⌘−/⌘+), Return to Board (⌘B)
- [ ] Scoring: correct/wrong for value or wager; ±100/±200 with no clue; reset via context menu; wrong locks out that team and re-arms others; correct stops buzzers; DD/Final never touch buzzers
- [ ] Response timer: question timer pauses on buzz, 5 s (setting), wrong resumes question timer, correct leaves it stopped, reveal/return cancels, nothing auto-scored
- [ ] Final: category (⌘F, also from last round's Next Round) → wager status/edit per team → Reveal Question (defaults: ≤ $0 excluded at 0, no wager = all in) → answers from phones per team → reveal → Show on Display one team at a time → Complete Game
- [ ] Complete Game clears the save, returns Control to launch, Display to waiting, stops server (phones "Game over")
- [ ] Next Round (⌘→) with board intro per round; not on resume or returning from a clue
- [ ] Score undo/redo (Award Points, Deduct Points, Reset Score) syncs phones; cleared on start/resume/round advance
- [ ] Display window (⌘D) from launch screen or game: waiting screen, every phase full-screen with scoreboard; can be moved to a second screen and made full-screen
- [x] Window list in dock menu (macOS) / Window menu (all), active one checked, brings minimized windows forward
- [ ] Closing Control quits the app (with the editor prompt if needed)

### Sound
- [x] Wrong answer, timer warning (last 5 s, resumes at offset, stops on pause/reset/phase, cut by added time), Daily Double, Final, board music (looped, quiet), Final question music
- [x] Sound Effects / Background Music switches in toolbar menu and Settings stay in sync and persist
- [x] Soundtrack choice (Board Room, Lounge Keys, Retro Arcade, Countdown Pulse), previews and music volume in the Sound menu and Settings, persisted
- [x] Your own audio file: add (copied in, replaces, non-audio refused), remove (falls back), survives a restart
- [x] The Thinking Room board track; Final Openpardy music (Sudden Death Finale default, The Last Tally, your file) loops during the Final question, chosen in the Sound menu and Settings

### Display animations
- [ ] Board intro, clue flip, phase transitions (fade, DD scale + burst, Final slide), score roll with gold/red flash
- [ ] Off when the setting is off or the OS reduce-motion preference is on

### Phone buzzers (built-in)
- [x] Server starts when a game is selected (if enabled), stops on leaving, new PIN on resume; port setting (1024–65535) applied on next start; port-in-use error names the port
- [x] Join URL from the preferred local IPv4; QR, Game PIN, page address, Copy link with `?code=`
- [x] `buzzer.html` served unchanged; PIN screen, `?code=` auto-join, wrong PIN messages per `code`
- [x] Claims: one phone per team, `taken` / `invalidTeam` / `rateLimited`, device-id restore on rejoin, older connection replaced
- [x] Buzzing: armed only on normal clues, `tooEarly`, `unavailable` on DD, 75 ms tie → lowest score → random, lockout after wrong
- [x] Response timer broadcast and stop; phones count down themselves
- [x] Final wagers: `wagerInfo` limits, first submission locks, host edits, `wagerClosed`; max follows scores while open
- [x] Final answers: open while clue up and timer > 0, lock on expiry or reveal, reopen on add time/reset, trimmed, ≤ 200 chars, host-only until shown
- [x] Heartbeat 2 s / TTL 60 s / join TTL 5 s; `sessionEnded` on stop; `removed` by host keeps score
- [x] Rate limits: wrong PINs (5 / 60 s → 30 s), claims (10 / 10 s → 30 s), `uiEvent` (30 / 10 s)
- [x] Disconnect lines with team/IP, 4-char id, duration, reason; phone `diag` report line; network-change line
- [ ] Join screen on Display (⌘J) after setup; cleared on phase change and server stop; Buzzers popover (⌘⇧B) with remove phone and View Logs
- [x] Disconnected teams flagged on Control and Display; orange dot when a phone stops responding
- [x] Buzzers off: no server, no PIN/QR, no Buzzers button or ⌘⇧B; toggling mid-game drops / restarts with new PIN
- [x] App keeps answering phones while in the background (no suspension / throttling)
- [ ] Android Chrome `ERR_TOO_MANY_RETRIES` tip on both join panels

### External buzzer server
- [x] Settings: Built-in / External, URL validation (https/wss, http only for loopback, bare host gets https), token stored encrypted, never shown again
- [x] Opens a room, shows server PIN, join link from the entered URL
- [x] Drop → "Reconnecting to the buzzer server…" banner → resume with same PIN and phones, resync; expiry → error, can restart
- [x] Error codes mapped to messages (`badToken`, `rateLimited`, `unsupportedVersion`, `serverFull`, `roomNotFound`, unreachable)
- [x] Token never logged; only sent over `wss://` (or loopback `ws://`)

### Saving and resuming
- [ ] Auto-save after every action once past setup, debounced 300 ms, atomic write, images embedded
- [x] Corrupt or other-schema save discarded; resumes even if the board file is gone; built-in games resume after update

### Settings
- [x] Sound pane; Game pane (question timer 5–60 step 5, Final Openpardy timer 5–60 step 5 default 30 and used in the Final phases (also by reset), response 3–30, team count 1–6, team names; Display section: animations); Buzzers pane (enabled, mode, URL, token, port)
- [x] Every stored value clamped on read; every change logged as `state: AppSettings.<name>: old → new`

### Logs
- [x] Help ▸ Show Logs (⌥⌘L / Ctrl+Alt+L) and from Buzzers popover; opens on All, Info+
- [x] Run picker (live + earlier launches), category, level, team, search; selectable text; follow latest / Jump to Latest
- [x] One JSONL file per launch, 5 MB cap, keep 10 runs / 20 MB
- [x] Export Logs… zip (`logs/*.log`, `raw/*.jsonl`, `system-info.txt`) with privacy note
- [x] Verbose `.debug` lines with prefixes `tap:`, `menu:`, `shortcut:`, `nav:`, `app:`, `state:`, `phone:`; no clue/answer/editor text/Final answers/PIN/token ever (tested)
- [ ] Log volume for a scripted 4-team game within the same order as Macpardy (~1,700 lines)

### Keyboard shortcuts and help
- [x] Every shortcut from Macpardy `features.md` §7, defined once in the catalog, no collisions or reserved keys (tested per platform)
- [x] Keyboard Shortcuts window (⌘/) grouped by area, built from the catalog, platform glyphs
- [ ] First-launch walkthrough, Help ▸ Show Walkthrough, `walkthroughSeen` setting

### Distribution
- [ ] dmg (macOS), nsis installer (Windows), AppImage + deb (Linux) from CI; file associations registered
- [ ] Version shown in About / system info; release workflow tags and publishes

## 9. Risks

| Risk | Mitigation |
|---|---|
| Two implementations of the buzzer rules (Swift in the server, TS in the app) drift | Port tests 1:1; add a shared conformance suite (JSON message transcripts) and run it against both the TS room and the Swift server in CI; protocol changes land in both in the same release |
| Timer drift and responsiveness when the app is in the background | Anchor-based timers, `backgroundThrottling: false` on Control/Display, power save blocker while the server runs |
| Edit ▸ Undo routing (score undo, editor undo, text-field undo) | Custom Edit menu items: if a text input has focus and the editor isn't coalescing typing, use `webContents.undo()`; otherwise route to the window's stack. Port `EditorUndoController.registersTypingSteps` behaviour and cover with e2e. Done in #8: Control runs a focused field's own undo, else the score steps; the editor keeps handling ⌘Z / ⇧⌘Z itself, in text fields too (its steps coalesce typing, so the field's own undo is skipped), tells main the step names for the menu, and keeps its Undo / Redo buttons; other windows use `webContents.undo()` |
| HEIC/BMP decoding outside macOS | D6 fallbacks; tests with fixtures for every accepted format on all three OSes |
| Firewall prompts block phones on Windows | Walkthrough and setup panel explain the prompt; troubleshooting doc per OS; log listener start with bound addresses |
| Linux secret storage unavailable | `safeStorage.isEncryptionAvailable()` false → external server disabled with an explanation |
| IPC snapshot size with many images | Send images once by question id, cache as `blob:` URLs in each renderer; snapshots carry paths only |
| Security of an Electron app that serves a LAN page | The page is static; `ws` max payload 64 KB; renderers never load remote content; IPC payloads validated with zod |
