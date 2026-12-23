# CLAUDE.md

Guidance for Claude Code (and humans) working in this repo. Read this first, then
[`PORTING.md`](PORTING.md) for the architecture, the Swift → TypeScript mapping and the
phased plan.

## What this is

**Openpardy** is a cross-platform desktop app (macOS, Windows, Linux) for hosting a
Jeopardy-style trivia night. The host runs the game from a **Control** window and shows a
**Display** window on a TV or projector. Teams can buzz in from their phones through a web
page the app serves on the local network, or through a self-hosted buzzer server.

It is a port of [Macpardy](../Macpardy) (Swift/SwiftUI, macOS only) to **Electron +
TypeScript + React**. Macpardy and [Macpardy-Buzzer-Server](../Macpardy-Buzzer-Server) are the
reference implementation: when behaviour is unclear, read the Swift source and its tests,
and match them unless `PORTING.md` says otherwise.

- No backend and no accounts. Everything runs on the host's computer; the only outgoing
  connection is to a self-hosted buzzer server the host configured.
- The self-hosted server is **not** ported. It stays Swift in Macpardy-Buzzer-Server;
  Openpardy talks to it over host protocol v1.

## Docs map

| Doc | Read it when you're… |
|---|---|
| [`PORTING.md`](PORTING.md) | Starting any work: architecture, where a Swift type goes, current phase, parity checklist |
| `../Macpardy/docs/features.md` | Checking what a feature should do from the host's side |
| `../Macpardy/docs/architecture.md` | Checking how Macpardy wires state, phases, buzzers, logging |
| [`docs/board-format.md`](docs/board-format.md), [`docs/csv-import.md`](docs/csv-import.md) | Touching board files, images, the auto-save, recent boards or CSV import |
| [`docs/buzzer-protocol.md`](docs/buzzer-protocol.md), then `../Macpardy/docs/buzzer-protocol.md` | Touching the buzzer server, `buzzer.html`, or any WebSocket message |
| [`docs/troubleshooting.md`](docs/troubleshooting.md) | Changing buzzer log lines, the join address rule or anything a host would debug |
| [`docs/releasing.md`](docs/releasing.md) | Touching `electron-builder.yml`, the icon, file associations or the CI / Release workflows |
| [`docs/keyboard-shortcuts.md`](docs/keyboard-shortcuts.md) | Adding or changing a shortcut |
| [`docs/sounds.md`](docs/sounds.md) | Touching sound effects, music or soundtracks |
| [`docs/self-hosting.md`](docs/self-hosting.md), `../Macpardy-Buzzer-Server/README.md` | Touching the external server mode, the host token, or running the server for integration tests (`tests/e2e/externalServer.spec.ts`) |

As Openpardy's own `docs/` are written (Phase 9), they replace the Macpardy links here.

## Build, run, test

```sh
pnpm install
pnpm dev            # electron-vite dev: main + preload + renderer with HMR
pnpm typecheck      # tsc -b over the core, node (main/preload) and web (renderer) projects
pnpm lint           # ESLint, including the layering and logging guardrails
pnpm format         # Prettier: rewrite files (format:check only checks, as CI does)
pnpm test           # Vitest unit tests
pnpm test:e2e       # Playwright against the built app
pnpm dist           # electron-builder: dmg / nsis / AppImage into dist/
pnpm import:strings ../Macpardy/Macpardy/Localizable.xcstrings   # merge Macpardy strings
pnpm import:colors ../Macpardy/Macpardy/Assets.xcassets          # regenerate color tokens
```

Run `pnpm typecheck && pnpm lint && pnpm format:check && pnpm test` before saying a change works. If you can't
run something (no display for e2e, missing platform), say so instead of claiming it passes.

## Conventions

### Layers and processes

```
src/core/      pure TypeScript: no node:*, electron, DOM, timers or Date.now() of its own
src/shared/    IPC contract types only (imports types from core)
src/main/      Electron main process: windows, menus, I/O, servers, persistence, logging
src/preload/   contextBridge exposing the typed `window.openpardy` API, nothing else
src/renderer/  React windows: control, display, editor, logs, settings, shortcuts
```

- `core` imports only `core`. `renderer` never imports `main`. ESLint
  (`no-restricted-imports`) and the separate tsconfigs enforce this; don't disable them.
- **Main owns the state.** `GameStore` and `BuzzerState` live in main. Windows render the
  snapshots they receive and send intents; they never keep a second copy of game state. Add a
  game action as a `GameStore` method + an IPC intent, never as renderer-side mutation.
- **Rules live in `core`, I/O lives in `main`.** Game rules, buzzer rules (`core/buzzer`),
  file schemas, CSV, undo history, filters and command availability are pure and tested.
  Views and main-process modules call into them.
- **Inject time, randomness and paths.** Use `core/util/clock`, `scheduler` and `random`; take
  directories as constructor arguments (`SaveStore({ baseDirectory })`). Never call
  `Date.now()`, `setTimeout` or `Math.random()` directly in `core`.
- Modules in main with async state (`BuzzerHttpServer`, `RemoteBackend`, `SaveStore`,
  `LogFileStore`) serialize their work through a `SerialQueue`, as the Swift actors did.
- Timers are anchor-based (start time + remaining), not tick counters. Renderers animate
  countdowns locally; main sends only state changes, not ticks.

### TypeScript

- `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`. No `any`; use
  `unknown` and narrow.
- Validate everything that crosses a trust boundary with zod: files, IPC payloads, WebSocket
  messages. Error messages for board files keep JSON field paths (`boards[0].categories[2].title`).
- Prefer plain objects + functions and discriminated unions over classes for data. Use a
  class when something owns resources or lifecycle (servers, stores, windows).
- Stateless services are modules of functions (`csvBoardImporter.importBoards(...)`), like the
  Swift `enum` namespaces.

### Renderer (React)

Each screen is a folder:

```
SomeView/
  SomeView.tsx            the component, its local state, a short render
  components/             subcomponents used only here
  someView.helpers.ts     derived values and render helpers
  model/                  (optional) view-specific pure types; move them to core/ if main needs them
```

- Shared pieces go in `renderer/components/shared/`.
- Colors and fonts come from `renderer/theme` (CSS variables in `tokens.css`, sizes in
  `theme.ts`), never literals. To add a color, add it to the tokens (light and dark), then
  use the variable.
- Animations go through `components/shared/motion` and `useShouldAnimate()`, which respects
  the Display animations setting and `prefers-reduced-motion`.
- Keyboard shortcuts are defined once in `core/shortcuts/catalog.ts`. Menus and in-window key
  handlers read from it; never hard-code an accelerator or key combo elsewhere. When you add
  or change one, update the tables in `docs/keyboard-shortcuts.md`.

### Strings and localization

- **All user-facing text goes in `locales/en.json`** and is read with `t('key', args)`.
  Keys are dotted and scoped by screen, as in Macpardy: `launch.button.new_game`,
  `control.question.button.reveal_answer`, shared ones under `common.*`. Reuse the imported
  Macpardy key when the text is the same.
- English only for now; don't hardcode English in new UI code.
- Exceptions: CSV column headers are fixed English identifiers; log text is developer
  English, not localized.

### Naming

- The brand is **Openpardy** in UI, code identifiers and docs: rounds are "Openpardy",
  "Double Openpardy", "Final Openpardy".
- **`macpardy<Name>` → `openpardy<Name>`.** Anything ported from Macpardy whose Swift name
  contains `Macpardy` / `macpardy` (a file, folder, module, type, function, variable,
  i18n key or resource file) takes `Openpardy` / `openpardy` in its place:
  `MacpardyBoard` → `OpenpardyBoard`, `FinalMacpardyView` → `FinalOpenpardyView`,
  `finalMacpardyWagers` → `finalOpenpardyWagers`, `round.final_macpardy` →
  `round.final_openpardy`, `final_macpardy.wav` → `final_openpardy.wav`. The only
  exceptions are the contract values below.
- Macpardy names survive **only as contract values**, and must not be renamed:
  - board files: `round` values `macpardy | doubleMacpardy | finalMacpardy`; `.macpardy`
    packages are still read
  - phone protocol: phase strings like `finalMacpardyCategory`, page storage keys
    `macpardy.deviceId` / `macpardy.lastDisconnect`
  - snapshot `phase` values (`"Final Macpardy Category"`)
  Wrap these in one place (`core/model/round.ts`, `core/model/phase.ts`) and use Openpardy
  names everywhere else.

### Logging

Use `AppLogger` (main) or `log` from `renderer/logging` (renderers, forwarded over IPC), with
the matching category: `control`, `display`, `database` (shown as Storage), `buzzer`,
`network`. Don't use `console.*` in app code. Logs stay on the user's machine unless they
export them, so the content rules matter:

- **Never log** clue text, answer/response text, text typed in the editor, Final answers, the
  Game PIN, the host token or the resume token. Log IDs, titles, team names, scores, wagers,
  file names, local IPs and browser versions only. Text fields log their **length** when
  committed, never per keystroke.
- Pass `team` / `remote` on buzzer lines about one phone so the Logs window can filter them.
- **Verbose log:** every user action and state change also gets a `debug` line with a
  searchable prefix: `tap:`, `menu:`, `shortcut:`, `nav:`, `app:`, `state:`, `phone:`.
  - In `src/renderer`, use `<LoggedButton location="Control › Timer › Pause">` (or
    `LoggedPressable`) instead of `<button onClick>` / `onClick` on intrinsic elements. The
    ESLint rule `openpardy/logged-press` fails the build otherwise. Opt out only with
    `// eslint-disable-next-line openpardy/logged-press -- <reason>`. `renderer/windows/logs/`
    is exempt.
  - Use `useLogPresentation(name, isOpen)` on dialogs, popovers, menus and file pickers, and
    `useLogCommit(name, value)` on text fields.
  - Log model changes where they happen with `log.change('Type.field', from, to, { reason })`
    (skipped when equal) or `log.state('…')`. Give models a safe one-line `describe()`.
  - Commit points only: no per-tick or per-keystroke lines.
- Tests assert on logging with `captureLogs(() => …)`; any new code that handles answers,
  PINs or tokens gets a test that they don't appear in the captured lines.

### Tests

- Vitest, colocated: `<module>.test.ts` next to the module, one file per module under test.
- Port the matching Macpardy XCTest (or Macpardy-Buzzer-Server test) when you port a type;
  keep its cases and assertions, not just its name. The mapping is in `PORTING.md` §6.7.
- Add tests for any new parsing, validation, game rule or buzzer rule.
- Use fakes, not mocks of internals: `TestScheduler` for time, a fixed `random`, temp
  directories, `FakeBuzzerBackend` for `BuzzerState`, `FakeHostServer` for `RemoteBackend`,
  real `ws` sockets on `127.0.0.1` for the HTTP/WebSocket server.
- E2E (Playwright `_electron`) covers flows across windows and processes: a full game, phones
  joining via `buzzer.html`, resume after kill, editor save/close prompts.

### Electron security

- Every `BrowserWindow`: `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`,
  a strict CSP, no remote URLs, `setWindowOpenHandler` → deny, block `will-navigate`.
- The preload exposes a narrow typed API; never expose `ipcRenderer` itself. Main validates
  every IPC payload.
- The buzzer server serves only `buzzer.html` and `/ws`. Cap WebSocket payloads (64 KB from
  phones), as the Swift server does.
- The host token lives in `safeStorage` only, travels only over `wss://` (`ws://` for
  loopback), and is never logged or sent to a renderer after it's saved.
- Don't add outgoing network features beyond the configured self-hosted server, and don't add
  native modules beyond `sharp` without calling it out in the PR.

### File formats and protocols are contracts

Saved boards, auto-saves and the buzzer protocols outlive app versions and are shared with
Macpardy and its server. When changing a board, snapshot or message type:

- Keep old files and messages decoding (new fields optional or defaulted). Board files must
  still open in Macpardy: always write `hasBeenPlayed` and `isDailyDouble`, uppercase UUIDs,
  sorted keys, two-space indent.
- Bump `formatVersion` (board), `SNAPSHOT_SCHEMA_VERSION` or a protocol version only for
  breaking changes, and only in step with Macpardy / Macpardy-Buzzer-Server.
- `buzzer.html` is vendored unchanged from Macpardy-Buzzer-Server at the tag in
  `resources/buzzer/VERSION`; update it with `scripts/sync-buzzer-page.ts`, never by hand.
  Page changes go upstream first.
- Add a fixture test for the old format, and update the format/protocol doc in the same PR.

## Porting workflow

- Work phase by phase as listed in `PORTING.md` §7. A phase is done when its exit criteria
  hold on macOS, Windows and Linux in CI.
- When you port a Swift type, put it where `PORTING.md` §6 says. If it needs to go somewhere
  else, update the mapping table in the same PR.
- Tick parity checklist rows (`PORTING.md` §8) in the PR that makes them true, and only when
  they're tested.
- Behaviour differences from Macpardy are allowed only when a platform forces them
  (see `PORTING.md` §5) or a decision in §2 says so; note each one in the PR.

## Workflow

- Work is tracked in GitHub issues. Branches: `feat/<short-name>` (or
  `feat/<short-name>-<issue>`); docs-only `docs/<short-name>`. The default branch is `master`.
- Commit messages and PR titles follow Conventional Commits: `feat: …`, `fix: …`, `docs: …`,
  `chore: …`, `test: …`.
- PR descriptions: start with `Closes #<n>.` when there is an issue, then **What changed**,
  behaviour changes the reviewer should know about (including differences from Macpardy), and
  anything deliberately left out.
- Update docs in the same PR as the behaviour they describe, including this file when a
  convention changes.
- Don't commit generated or build output (`out/`, `dist/`, `node_modules/`, coverage).
- Releases: bump `version` in `package.json` in its own PR, merge, then run the **Release**
  workflow on `master` by hand (`docs/releasing.md`). Don't create release tags by hand.
