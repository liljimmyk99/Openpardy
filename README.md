<div align="center">

<img src="build/icon.png" alt="Openpardy icon" width="128" height="128">

# Openpardy

**Host a Jeopardy-style trivia night from your computer. Teams buzz in from their phones.**

[![CI](https://github.com/liljimmyk99/Openpardy/actions/workflows/ci.yml/badge.svg)](https://github.com/liljimmyk99/Openpardy/actions/workflows/ci.yml)
[![Latest release](https://img.shields.io/github/v/release/liljimmyk99/Openpardy?sort=semver)](https://github.com/liljimmyk99/Openpardy/releases/latest)
![Platform](https://img.shields.io/badge/platform-macOS%20%7C%20Windows%20%7C%20Linux-blue)
[![License: PolyForm Noncommercial](https://img.shields.io/badge/license-PolyForm%20Noncommercial-green.svg)](LICENSE)

[**Download**](#install) · [Features](#features) · [Keyboard shortcuts](docs/keyboard-shortcuts.md) · [Contributing](CONTRIBUTING.md)

<img src="docs/images/display-board.png" alt="The Display window mid-game: six categories, dollar values and three teams' scores" width="860">

</div>

Put the board on the TV, keep the answers on your laptop, and turn every phone in the room into
a buzzer. Openpardy runs the whole show: two rounds, Daily Doubles, a final wager, timers,
scores and music. Players install nothing, and there are no accounts. A game on your own
network doesn't need the internet.

## How a game works

1. **Pick a board.** Play one of the three built-in games, or make your own.
2. **Show the Display** on a TV or projector. You keep the **Control** window to yourself.
3. **Teams scan the QR code**, pick their team and get a buzzer.
4. **Play.** You open the clues and judge the answers. Openpardy handles the rest.

## Features

### Two windows: one for the room, one for you

The room sees the clue, the timer and the scores. You see the correct response, who buzzed
first, and a button for right or wrong.

<table>
  <tr>
    <th width="50%">Control (your laptop)</th>
    <th width="50%">Display (the TV)</th>
  </tr>
  <tr>
    <td><img src="docs/images/control-clue.png" alt="The Control window during a clue, with the correct response, the timer and the team that buzzed first"></td>
    <td><img src="docs/images/display-clue.png" alt="The Display window showing the same clue, the timer and the scores"></td>
  </tr>
</table>

- Up to six teams, each with its own name and color
- Daily Doubles are marked on your board only, with quick wager buttons
- Undo and redo for score mistakes
- Auto-save, so you can resume after a quit or a crash
- [Keyboard shortcuts](docs/keyboard-shortcuts.md) for running the game without the mouse

<table>
  <tr>
    <td width="50%"><img src="docs/images/control-board.png" alt="The host's board, with a Daily Double badge only the host can see"></td>
    <td width="50%"><img src="docs/images/display-dd.png" alt="The Daily Double splash on the Display"></td>
  </tr>
</table>

### Every phone is a buzzer

Openpardy serves a small web page on your network. Players scan the code or type the Game PIN,
and they're in. No app to install.

<img src="docs/images/display-join.png" alt="The join screen on the Display, with a QR code, a Game PIN and each team's connection status" width="860">

<table>
  <tr>
    <th width="25%">Pick a team</th>
    <th width="25%">Buzz in</th>
    <th width="25%">Beat the clock</th>
    <th width="25%">Bet it all</th>
  </tr>
  <tr>
    <td><img src="docs/images/phone-join.png" alt="Phone: the list of teams to join"></td>
    <td><img src="docs/images/phone-buzz.png" alt="Phone: a big green BUZZ button"></td>
    <td><img src="docs/images/phone-up.png" alt="Phone: You're up, with five seconds to answer"></td>
    <td><img src="docs/images/phone-wager.png" alt="Phone: the final wager screen"></td>
  </tr>
</table>

- The first buzz wins. In a near tie, the team with the lower score gets it
- A wrong answer locks that team out and gives the others another chance
- A phone that drops out gets its team back when it reconnects
- No phones? Turn buzzers off and play out loud

Phones need to be on the same network as your computer. For players elsewhere, run the optional
[self-hosted buzzer server](docs/self-hosting.md). If a phone can't connect, see
[troubleshooting](docs/troubleshooting.md). The phone page is shared with
[Macpardy](https://github.com/liljimmyk99/Macpardy), which is why it carries that name.

### Final Openpardy

Teams wager and type their answers on their phones. Only you see them, until you put them on
the big screen one team at a time.

<img src="docs/images/display-final.png" alt="The Final Openpardy clue on the Display with the timer running" width="860">

### Make your own boards

Write categories and clues in the board editor, add pictures and choose the Daily Doubles.
Prefer a spreadsheet? Fill in the [CSV template](docs/csv-import.md) and import it. Boards are
files you can reuse and share, and boards made in Macpardy open as they are.

<img src="docs/images/editor-clue.png" alt="The board editor with a clue open for editing" width="860">

### Set the mood

Choose from five board soundtracks and two for the final, or add an audio file of your own. Timers,
team names, sound effects and Display animations are all in Settings.

<img src="docs/images/settings.png" alt="Sound settings with the list of soundtracks and a volume slider" width="480">

## Install

Download the installer for your computer from the
[latest release](https://github.com/liljimmyk99/Openpardy/releases/latest):

| OS | File | Install |
|---|---|---|
| macOS (Apple silicon) | `Openpardy-<version>-mac-arm64.dmg` | Open the dmg and drag Openpardy to Applications |
| macOS (Intel) | `Openpardy-<version>-mac-x64.dmg` | Same |
| Windows | `Openpardy-<version>-win-x64.exe` | Run the installer |
| Linux | `Openpardy-<version>-linux-x86_64.AppImage` | `chmod +x` it, then run it |
| Debian, Ubuntu | `Openpardy-<version>-linux-amd64.deb` | `sudo apt install ./Openpardy-<version>-linux-amd64.deb` |

The builds aren't signed yet, so the first launch needs one extra step:

- **macOS:** Control-click Openpardy in Applications, choose **Open**, then **Open** again. If
  there's no Open button, go to **System Settings › Privacy & Security** and click **Open
  Anyway** next to the message about Openpardy.
- **Windows:** when SmartScreen says "Windows protected your PC", click **More info**, then
  **Run anyway**.

Once installed, double-click a `.openpardy` or `.macpardy` board (or drop it on the app icon)
to open it. Macpardy boards open as they are; see [`docs/releasing.md`](docs/releasing.md) for
how the file types are registered on each OS.

## Documentation

| For hosts | For developers |
|---|---|
| [Keyboard shortcuts](docs/keyboard-shortcuts.md) | [Contributing: build, run and test](CONTRIBUTING.md) |
| [Phones that can't connect](docs/troubleshooting.md) | [Conventions](AGENTS.md) |
| [Importing a CSV](docs/csv-import.md) | [Architecture and parity checklist](PORTING.md) |
| [Self-hosted buzzer server](docs/self-hosting.md) | [Board file format](docs/board-format.md) |
| [Sounds and soundtracks](docs/sounds.md) | [Buzzer protocol](docs/buzzer-protocol.md) |
| | [Releasing](docs/releasing.md) |

Openpardy is an Electron, TypeScript and React port of
[Macpardy](https://github.com/liljimmyk99/Macpardy), the native macOS app. To run it from source:

```sh
corepack enable
pnpm install
pnpm dev
```

## License

[PolyForm Noncommercial 1.0.0](LICENSE). You can use, change and share Openpardy for any
noncommercial purpose, such as a game night at home, at school or for a charity. Commercial use
isn't covered. Version 1.0.0 was released under the MIT license and stays available under it.

Openpardy is a fan project. It isn't affiliated with or endorsed by the makers of *Jeopardy!*
