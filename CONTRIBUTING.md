# Contributing

How to build, run and test Openpardy. [`AGENTS.md`](AGENTS.md) has the conventions (for people
and coding agents) and [`PORTING.md`](PORTING.md) the architecture and the parity checklist
with [Macpardy](https://github.com/liljimmyk99/Macpardy), the macOS app this is a port of.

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
| `pnpm dist` | Build an unsigned installer into `dist/`: dmg (macOS), nsis (Windows), AppImage and deb (Linux); see [`docs/releasing.md`](docs/releasing.md) |
| `pnpm import:strings <Localizable.xcstrings>` | Merge Macpardy's strings into `locales/en.json` (keys kept, `{0}` placeholders, Openpardy names) |
| `pnpm import:colors <Assets.xcassets>` | Regenerate Macpardy's color sets in `src/renderer/theme/tokens.css` |

Before you open a pull request, run:

```sh
pnpm typecheck && pnpm lint && pnpm format:check && pnpm test && pnpm test:e2e
```

CI runs the same steps on macOS, Windows and Linux for every pull request and attaches the
installers to the run.

Releases are cut by hand with the **Release** workflow; see
[`docs/releasing.md`](docs/releasing.md).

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
