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
| Final Openpardy music | the chosen Final soundtrack | Looping while the Final Openpardy question is up |

The timer warning stops when the timer is paused or reset or the phase changes. Pausing and
resuming inside the last 5 seconds picks the ticks up at the matching point.

## Soundtracks

The host picks the board music and, separately, the Final Openpardy music (as Macpardy #123):

| Soundtrack | Plays on | File |
|---|---|---|
| Board Room (default) | Board | `background_music.wav` |
| The Thinking Room | Board | `music_thinking_room.mp3` |
| Lounge Keys | Board | `music_lounge_keys.wav` |
| Retro Arcade | Board | `music_retro_arcade.wav` |
| Countdown Pulse | Board | `music_countdown_pulse.wav` |
| *Your audio file* | Board or Final | a copy in `<userData>/Music/` |
| Sudden Death Finale (default) | Final Openpardy question | `final_sudden_death_finale.mp3` |
| The Last Tally | Final Openpardy question | `final_the_last_tally.mp3` |

`SoundCue.music` says which list a phase plays from. The Final music starts when the Final
question is revealed and stops when the game moves on to the answers. The *Background Music*
switch turns both off. A stored track from the wrong list reads as that list's default.

**Add Your Own…** (Sound menu) or **Settings › Sound › Your Track › Add Audio File…** takes one
MP3, M4A/AAC, WAV, Ogg or FLAC file. Main checks its first bytes (`core/sound/audioSniff.ts`;
anything else is refused with an alert), copies it into `<userData>/Music/` and chooses it, so
the original can move. Adding another replaces it; the new copy is staged in `Music-incoming`
first, so a failed copy leaves the old one. It can also be picked as the Final music. **Remove** deletes the copy and puts the board
and Final choices back to their defaults (Board Room, Sudden Death Finale) where it was chosen. A stored `custom` choice with no file reads as the default.
AIFF, which Macpardy takes, isn't offered: Chromium can't play it.

The Control window plays the copy from `openpardy-music://custom/<revision>`, a privileged
scheme that serves only that file (`main/sound/musicUrl.ts`; the CSP allows it as
`media-src`). The revision changes with the file, so a replaced track reloads. The file name
shows in the menu and Settings and is logged when picked; other log lines say only `custom`.

Picking a track while the board music plays switches it straight away. The ▶ button on a
track plays it once through as a preview; the board music waits until the preview ends, is
stopped, or the screen that started it closes (the Sound menu or the Settings window).

## Settings

The toolbar's **Sound** menu (shown as **Music: <track>**, or **Music: Off**) and
**Settings › Sound** have the same settings: *Background Music* and *Sound Effects*, the
*Soundtrack*, the *Final Openpardy Music* and the *Music Volume* (25% by default). Picking a track in the menu also turns
the music on. All of it is stored in `settings.json` under Macpardy's `UserDefaults` keys:

| Key | Value |
|---|---|
| `sound.effectsEnabled`, `sound.musicEnabled` | `true` / `false` |
| `sound.soundtrack` | a `Soundtrack` raw value (`boardRoom`, `loungeKeys`, …, `custom`); anything else reads as the default |
| `sound.finalSoundtrack` | the same, from the Final list (`suddenDeathFinale`, `lastTally`, `custom`) |
| `sound.musicVolume` | 0…1, in whole percents |

The music follows the volume slider while it moves; the value is saved and logged once, when
it's released.

## Files

`resources/sounds/*.wav` are the synthesized placeholders from Macpardy (generated from sine,
square and noise, so nothing to license), not recordings. The three `.mp3` soundtracks are
recordings by the maintainer, who has the rights to ship them with the app.

To use your own recording, replace the file with one of the same name and format. To add a
soundtrack, add its file, a `Soundtrack` value in `core/sound/soundtrack.ts` (file, strings,
`BOARD_SOUNDTRACKS` or `FINAL_SOUNDTRACKS`), its import in `renderer/sound/soundUrls.ts`, its swatch token in
`tokens.css`, and its `sound.soundtrack.*` strings.

## Code

- `core/sound/soundtrack.ts`: the tracks, lists and defaults. `core/sound/soundCue.ts`: what
  each phase plays.
- `main/settings/SettingsHost.ts`: stores the choices, holds the preview (so both windows show
  it) and adds or removes the host's own track.
- `main/sound/CustomTrackStore.ts`: the kept copy. `main/sound/musicUrl.ts`: its address.
- `renderer/sound/SoundPlayer.ts`: one `<audio>` per effect, the music loop and the preview,
  in the Control window. It tells main when a preview ends.
