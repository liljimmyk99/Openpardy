# Files saved by Macpardy

The round-trip test (`src/main/boards/macpardyFixtures.test.ts`) reads every `.macpardy` and
`.json` file in this folder. They must be saved by Macpardy itself, unchanged, so the test can
check that Openpardy reads them and writes `board.json` back byte for byte.

To add one: in Macpardy, build a game (add a picture to at least one clue for a `.macpardy`
package) and save it here. Text-only games can be saved as `.json`.

Until files are added, the test only checks the built-in games in `resources/games/`, which
Macpardy also wrote.
