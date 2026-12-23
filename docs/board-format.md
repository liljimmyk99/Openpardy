# Board file format

Openpardy reads and writes the same board files as Macpardy, so a board saved by either app
opens in the other. This is a contract: see "File formats and protocols are contracts" in
[`AGENTS.md`](../AGENTS.md).

## Packages

Boards with pictures are saved as `.openpardy` packages. Openpardy also opens Macpardy's
`.macpardy` packages and plain `.zip` files with the same contents. The three are identical
inside, so Macpardy opens an `.openpardy` file once it's renamed to `.macpardy` or `.zip`.

A package is a zip archive:

```
board.json      { "formatVersion": 2, "title": "Trivia Night", "boards": [ ...board... ] }
images/<file>   one file per question image
```

- A question's image is referenced from `board.json` by relative path:
  `"image": { "path": "images/<question-id>.jpeg" }`. Image bytes are never inlined in
  `board.json`. On save, each image is renamed from its question's id (lowercase) and the
  extension for its bytes (`png`, `jpeg`, …, or `img` when unknown).
- `board.json` is deflated; images are stored uncompressed, since they're already compressed.
- A package with only `board.json` (no `images/`) is valid.
- `title` is the game's name. It's optional: files saved before games had their own name don't
  have it. Each board's own `title` is that round's title (e.g. "Warm Up"); a blank one is
  saved as the round's name ("Openpardy", "Double Openpardy", "Final Openpardy").
- Only `images/<name>` paths are read; anything else (e.g. `../`) is ignored.
- `board.json` over 10 MB rejects the package. An image over 25 MB, missing, or corrupt
  doesn't stop the board loading; the question screen shows a placeholder. Sizes are enforced
  while inflating, and every entry's size and CRC-32 are checked, whatever the zip claims.
- Files with a `formatVersion` newer than 2 are rejected.

## JSON

```json
{
  "boards" : [
    {
      "categories" : [
        {
          "id" : "D8BD0D94-1980-4D7C-BA96-AD989921477C",
          "questions" : [
            {
              "clue" : "…",
              "hasBeenPlayed" : false,
              "id" : "A6EE8ADD-4C48-40AC-B553-06E4D4F27978",
              "isDailyDouble" : false,
              "response" : "…",
              "value" : 200
            }
          ],
          "title" : "Animal Kingdom"
        }
      ],
      "id" : "…",
      "round" : "macpardy",
      "title" : "Warm Up"
    }
  ],
  "formatVersion" : 2,
  "title" : "Trivia Night"
}
```

- `round` is `macpardy`, `doubleMacpardy` or `finalMacpardy`. These are Macpardy's names and
  stay as they are in files; on screen the rounds are Openpardy, Double Openpardy and Final
  Openpardy.
- Ids are UUIDs, written in uppercase. Any case is read.
- `hasBeenPlayed` and `isDailyDouble` are always written: Macpardy can't read a question
  without them.
- Files are written the way Macpardy writes them: two-space indent, `"key" : value`, keys
  sorted, `/` escaped as `\/`, no trailing newline. The built-in games and the files in
  `tests/fixtures/macpardy/` must re-encode byte for byte (`macpardyFixtures.test.ts`).

Boards without pictures (for example, ones imported from CSV) are saved as a plain `.json`
file in this shape.

### Legacy boards

Format 1 is a plain `.json` file containing just the boards array (`[board, …]`). These still
open, as does a bare `board.json` in the format 2 shape.

### Errors

A file that can't be read is never partly loaded. Every problem is listed with where it is:
the JSON field path (`boards[0].categories[2].title`; `[0].round` in a legacy file), or the
row and column for CSV. Problems are: not JSON, a missing field, a `null` value, a value of the
wrong type, an invalid value (an unknown `round`, an id that isn't a UUID, a fractional number),
an unreadable package, a package without `board.json`, and a newer format version.

## Images

Set in `main/boards/ImageImporter.ts`:

| | |
|---|---|
| Accepted formats | PNG, JPEG, HEIC/HEIF, GIF (first frame), TIFF, BMP, WebP, checked from file contents |
| Max source file | 25 MB (checked before reading the file, and again on its bytes) |
| Stored size | Turned upright, then the longest side downscaled to 1920 px (smaller images are not upscaled) |
| Stored encoding | PNG if the image has transparency, otherwise JPEG at 85% quality; metadata is dropped |

sharp decodes most formats. HEIC/HEIF go through `heic-decode` (libheif in WebAssembly) and
BMP through a small decoder in `main/boards/bmp.ts`, because sharp's prebuilt binaries read
neither.

## Auto-save

The auto-saved game is `saved_game.json` in the app's user-data folder. It isn't shared with
Macpardy, but keeps Macpardy's shape (`schemaVersion` 1, `savedAt`, `game`, `phase`,
`currentQuestionID`, `finalMacpardyWagers`, …):

- Image bytes are embedded as base64, so resuming works even if the board file was moved or
  deleted.
- Maps keyed by team id (`finalMacpardyWagers`, `finalMacpardyAnswers`) are written as JSON
  objects. Swift's `["<id>", value, …]` array form is read too.
- `phase` uses Macpardy's names (`"Final Macpardy Answer"`); `savedAt` is ISO 8601 in whole
  seconds.
- A save that can't be read, or has another `schemaVersion`, is discarded.
- Saves are written to a temporary file and renamed, 300 ms after the last game action once
  past setup.

## Built-in games

The games in `resources/games/*.json` are plain `.json` boards in this same format, copied
from Macpardy (with the round titles renamed to Openpardy) and read by the same loader as user files. They ship next to the app
(`resources/games` in packaged builds). Editing one saves a copy (`Classic Game 1 copy.json`);
the bundled file is never written. Auto-saves embed the whole board, so they don't depend on
it.

## Recent boards

File ▸ Open Recent lists the last 10 boards, newest first, with no duplicates. The list is
kept in `recent_boards.json` in the user-data folder and also given to the OS (Dock menu on
macOS, jump list on Windows).

## Editing an existing board

The editor opens `.json`, `.openpardy`, `.macpardy`, `.zip` and `.csv` boards. Loading picks
the reader by file extension.

- The editor needs one Openpardy round, one Double Openpardy round, and one Final Openpardy
  round with exactly one clue. The first two rounds must each be exactly 6 categories × 5
  clues, and every category in a round must have the same point values; any values are fine,
  not only the defaults. Anything else is rejected with the round, category and count that's
  wrong.
- The game title is the file's `title`. Files without one use round 1's title minus the
  " - Macpardy" (or " - Openpardy") suffix older versions added, or failing that the file
  name. Round titles load as saved.
- An edited board is saved as plain `.json` unless a clue has a picture, in which case it's
  an `.openpardy` package. A new board from the editor is always saved as a package.
- Every save asks where to put the file. A built-in game opens as a copy and suggests
  `<Title> copy.json` (`<Title> copy.openpardy` when it has pictures), so the bundled file is
  never changed. The save panel's name gets the format's extension if it's missing.
- Saving rebuilds the boards: new IDs, `hasBeenPlayed` false, text trimmed, blank round titles
  become the round's name and blank categories `Category N`.
- A new picture is stored as `images/<uuid>.png` or `.jpg` (PNG when it has transparency,
  otherwise JPEG at 85 %), at most 1920 px on its longest side, from a source of at most 25 MB.
