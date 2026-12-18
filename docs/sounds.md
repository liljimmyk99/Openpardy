# Sounds

The Control window plays sound effects and board music through the host's computer. The
Display window and the phones are silent.

| Sound | File | When it plays |
|---|---|---|
| Wrong answer | `incorrect.wav` | A team is marked wrong (clue, Daily Double, or Final) |
| Timer running out | `timer_warning.wav` | The last 5 seconds of the clue timer |
| Daily Double | `daily_double.wav` | The game enters the Daily Double phase |
| Final Openpardy | `final_openpardy.wav` | The Final Openpardy category is revealed |
| Background music | the chosen soundtrack | Looping while the board is showing |

The timer warning stops when the timer is paused or reset or the phase changes. Pausing and
resuming inside the last 5 seconds picks the ticks up at the matching point.

## Soundtracks

The host picks the board music (as Macpardy #123):

| Soundtrack | File |
|---|---|
| Board Room (default) | `background_music.wav` |
| Lounge Keys | `music_lounge_keys.wav` |
| Retro Arcade | `music_retro_arcade.wav` |
| Countdown Pulse | `music_countdown_pulse.wav` |

Picking a track while the board music plays switches it straight away. The ▶ button on a
track plays it once through as a preview; the board music waits until the preview ends, is
stopped, or the screen that started it closes (the Sound menu or the Settings window).

## Settings

The toolbar's **Sound** menu (shown as **Music: <track>**, or **Music: Off**) and
**Settings › Sound** have the same settings: *Background Music* and *Sound Effects*, the
*Soundtrack* and the *Music Volume* (25% by default). Picking a track in the menu also turns
the music on. All of it is stored in `settings.json` under Macpardy's `UserDefaults` keys:

| Key | Value |
|---|---|
| `sound.effectsEnabled`, `sound.musicEnabled` | `true` / `false` |
| `sound.soundtrack` | a `Soundtrack` raw value (`boardRoom`, `loungeKeys`, …); anything else reads as the default |
| `sound.musicVolume` | 0…1, in whole percents |

The music follows the volume slider while it moves; the value is saved and logged once, when
it's released.

## Files

`resources/sounds/*.wav` are the synthesized placeholders from Macpardy (generated from sine,
square and noise, so nothing to license), not recordings.

To use your own recording, replace the file with one of the same name and format. To add a
soundtrack, add its file, a `Soundtrack` value in `core/sound/soundtrack.ts` (file, strings,
`BOARD_SOUNDTRACKS`), its import in `renderer/sound/soundUrls.ts`, its swatch token in
`tokens.css`, and its `sound.soundtrack.*` strings.

## Code

- `core/sound/soundtrack.ts`: the tracks, lists and defaults. `core/sound/soundCue.ts`: what
  each phase plays.
- `main/settings/SettingsHost.ts`: stores the choices and holds the preview, so both windows
  show it.
- `renderer/sound/SoundPlayer.ts`: one `<audio>` per effect, the music loop and the preview,
  in the Control window. It tells main when a preview ends.
