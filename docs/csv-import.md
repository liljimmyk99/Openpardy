# Creating a game from CSV

A game can be built in a spreadsheet and imported from a CSV file.

Start from the launch screen: **New Board** opens the New Game dialog, with **Build in the
Editor** on one side and **Import from SpreadSheet** on the other.

1. **Download Template** saves `openpardy-template.csv`: the headers and a complete game filled
   with default text (`Category N`, `Category N · $VALUE question` / `answer`, the Daily
   Doubles, and a Final row). It uses the same defaults as a new game in the editor
   (`core/model/boardDefaults.ts`). [`csv-import-example.csv`](csv-import-example.csv) is a
   filled-in example.
2. Edit it in any spreadsheet app and export it as **CSV (UTF-8)**.
3. **Upload SpreadSheet** to import it. **Save and Play** saves a valid file as a `.json`
   board and starts the game. A CSV can also be opened with Edit Board, to add pictures.

If the file imports but a category, question, or answer cell still has the template's default
text, a warning lists those cells (same row/column format), with **Cancel** and **Play
Anyway**. The warning never blocks.

If anything is wrong, nothing is imported and every problem is listed with its row and
column. The game's title comes from the CSV's file name, and the rounds are named
`<file name> - Openpardy`, `<file name> - Double Openpardy` and `<file name> - Final
Openpardy`. (Macpardy names them `… - Macpardy`; both suffixes are recognized when an older
file without a game title is opened.)

## Layout

One row per clue. Row 1 is the header. Columns can be in any order, headers are
case-insensitive, and extra columns (e.g. `notes`) are ignored. Header names are fixed
English identifiers and are not translated.

| Column | Required | Allowed values |
|---|---|---|
| `round` | yes | `single`, `double`, or `final` (case-insensitive) |
| `category` | yes | Category title. Rows with the same title (ignoring case) in the same round are one category. Categories appear in the order they're first used. |
| `value` | yes, except `final` | `single`: 200, 400, 600, 800, 1000. `double`: 400, 800, 1200, 1600, 2000. A leading `$` and thousands separators are allowed (`$1,000`). Leave empty for `final`. |
| `question` | yes | The clue shown to contestants. |
| `answer` | yes | The correct response. |
| `daily_double` | no | `yes`/`y`/`true`/`1`/`x`, or `no`/`n`/`false`/`0`/empty. Not allowed on `final`. |

A valid file has:

- `single` and `double` rounds with exactly **6 categories**, each with exactly **one clue per
  value** (5 clues). This matches the game editor.
- Exactly **one** `final` row.
- Any number of Daily Doubles in `single` and `double` (the template uses one and two).

Rows can be in any order; clues are sorted by value. Completely empty rows are skipped.

## Encoding and quoting

- UTF-8, with or without a byte-order mark. Any language works. The template is written with
  a byte-order mark so Excel reads non-English text correctly.
- Standard CSV quoting (RFC 4180): wrap a cell in `"` to include commas, line breaks, or
  quotes; write a quote inside a quoted cell as `""`. Spreadsheet apps do this for you.
- Row numbers in error messages are spreadsheet rows, so a cell with a line break still
  counts as one row.

## Not supported

- Pictures. Add them later in the editor (see [board-format.md](board-format.md)).
- Exporting an existing game to CSV.
- Partial imports, multiple sheets, or Excel/Numbers/Google Sheets files directly: export
  as CSV first.

## Code

- `core/csv/csvParser.ts`: CSV reading and writing.
- `core/csv/csvBoardImporter.ts`: schema, validation, conversion to boards, and
  `defaultTextWarnings`.
- `core/csv/csvIssueMessages.ts`: problem locations and messages.
- `core/csv/csvBoardTemplate.ts`: the downloadable template, built from `boardDefaults`.
