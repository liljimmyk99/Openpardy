# Keyboard shortcuts

Shortcuts use ⌘ on macOS and Ctrl on Windows and Linux. They are defined once in
`src/core/shortcuts/catalog.ts`, and Help ▸ Keyboard Shortcuts (⌘/ or Ctrl+/, or the
**Shortcuts** button in the Control toolbar) lists them all. Everything except the board's
arrow keys and the editor's own keys is in a menu, so it works from any window; the **Game**
menu greys out items that don't apply.

| Keys | Action |
|---|---|
| ⌘N / Ctrl+N | File ▸ New Board (opens the board editor) |
| ⌘O / Ctrl+O | File ▸ Import Board… (then Play or Edit); **Open Recent** lists the last 10 boards |
| ⌘, / Ctrl+, | Settings (Sound, Game, Buzzers); Edit ▸ Settings… on Windows and Linux |
| ⌘/ / Ctrl+/ | Keyboard Shortcuts window |
| ⌥⌘L / Ctrl+Alt+L | Help ▸ Show Logs |
| Arrow keys | Board: move the highlight (shown on the Display too) |
| Return / Space | Board: open the highlighted clue |
| ⌘B / Ctrl+B | Return to Board |
| ⌘→ / Ctrl+Right | Next Round |
| ⌘F / Ctrl+F | Final Openpardy |
| ⌘R / Ctrl+R | Reveal Answer |
| ⌘D / Ctrl+D | Show Display |
| ⌘J / Ctrl+J | Show or hide the join screen (QR and PIN) on the Display |
| ⇧⌘B / Ctrl+Shift+B | Open the Buzzers popover |
| ⌘T / Ctrl+T | Start / pause the timer |
| ⌘← / Ctrl+Left | Reset the timer |
| ⌘− / Ctrl+− | Timer −5 s |
| ⌘+ / Ctrl++ | Timer +5 s |
| ⌘Z / Ctrl+Z | Edit ▸ Undo: the score change (Control) or the text being typed |
| ⇧⌘Z / Ctrl+Shift+Z | Edit ▸ Redo |
| ⌃⌘F / F11 | Enter or leave full screen (put the Display on the TV first) |

In the board editor:

| Keys | Action |
|---|---|
| ⌘S / Ctrl+S | Save Game (also while typing in a field) |
| ⌘Z / Ctrl+Z | Undo the last edit (named, e.g. "Undo Edit Clue"); typing in one field within a second is one step |
| ⇧⌘Z / Ctrl+Shift+Z | Redo |
| Tab / Return | Clue → response; Return in the response closes the clue (Final: category → clue → response) |
| Shift+Tab | Back to the previous field |
| Esc | Close the clue editor |
