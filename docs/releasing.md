# Building and releasing Openpardy

## Building an installer

```sh
pnpm dist
```

This builds the app and packages it for the computer you run it on, into `dist/`:

| OS | Files |
|---|---|
| macOS | `Openpardy-<version>-mac-<arch>.dmg` (arm64 on Apple silicon, x64 on Intel) |
| Windows | `Openpardy-<version>-win-x64.exe` (NSIS installer: choose the folder, Start menu shortcut) |
| Linux | `Openpardy-<version>-linux-x86_64.AppImage` and `Openpardy-<version>-linux-amd64.deb` |

electron-builder can't cross-build these reliably (sharp has a native binary per OS and
architecture), so each installer is built on its own OS, and each Mac dmg on a Mac of that
architecture (`pnpm dist --arm64` on Apple silicon, `pnpm dist --x64` on Intel).

The configuration is in [`electron-builder.yml`](../electron-builder.yml):

- **App icon:** `build/icon.png` (1024 × 1024), the same artwork as Macpardy's icon. The `.icns`,
  `.ico` and Linux icon sizes are made from it. Board files show the same icon (Macpardy has no
  separate document icon either).
- **File associations:** `.openpardy` (Openpardy owns it) and `.macpardy` (Openpardy is an
  alternative handler, so it doesn't take those files from Macpardy). On macOS the app declares
  the `app.openpardy.board` type and imports Macpardy's `jbkiv.macpardy.board`. On Linux the
  `.deb` registers the MIME types `application/x-openpardy-board` and
  `application/x-macpardy-board`; an AppImage registers nothing until it's integrated (for
  example with AppImageLauncher).
- **Signing:** none (PORTING.md D9). See [Sharing limits](#sharing-limits).

Every pull request runs [`.github/workflows/ci.yml`](../.github/workflows/ci.yml), which runs the
tests and `pnpm dist` on macOS, Windows and Linux and attaches the installers to the run, so a
broken package shows up before it is merged.

## Releasing

Releases are published by GitHub Actions
([`.github/workflows/release.yml`](../.github/workflows/release.yml)), but only when you start one.
Pushes to `master` never publish a release. To cut one:

1. Open a PR that bumps `version` in `package.json` (for example `0.4.1` → `0.5.0`) and merge
   it. You can merge any number of other PRs before releasing.
2. When you're ready, start the **Release** workflow on `master`: go to the Actions tab, choose
   **Release**, then **Run workflow**. Or from the terminal:

   ```sh
   gh workflow run release.yml --ref master
   ```

The workflow reads the version from `package.json`, then on macOS (Apple silicon and Intel),
Windows and Linux runs the typecheck, lint, unit and e2e tests and `pnpm dist`. When all four
pass, it creates the tag (the bare version, such as `0.5.0`) and a GitHub release with generated
notes and every installer attached. Don't create release tags by hand.

It refuses to run if it was started on a branch other than `master`, if the version isn't
`major.minor.patch`, or if that version is already tagged (bump the version first). Nothing is
published unless every build passes; if a release fails partway, for example on a flaky runner,
fix the cause and run it again.

## Sharing limits

The builds are unsigned, so each OS warns the first time the app is opened:

- **macOS:** "Openpardy can't be opened because Apple cannot check it for malicious software"
  (or "…is damaged" for a download). Control-click the app in Applications, choose **Open**,
  then **Open** again. If there is no Open button, open **System Settings › Privacy & Security**,
  scroll to the message about Openpardy and click **Open Anyway**. If macOS still says the app is
  damaged, run `xattr -dr com.apple.quarantine /Applications/Openpardy.app` once.
- **Windows:** SmartScreen shows "Windows protected your PC". Click **More info**, then **Run
  anyway**.
- **Linux:** the AppImage needs to be made executable (`chmod +x Openpardy-*.AppImage`); the
  `.deb` installs with `sudo apt install ./Openpardy-*.deb`.

For a smoother install for other people, the app has to be signed (an Apple Developer ID with
notarization, and a Windows code-signing certificate). That is a later decision (PORTING.md D9).
