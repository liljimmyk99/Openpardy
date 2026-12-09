// Which files the app opens as boards when the OS hands it one (double-click, a drop on the
// Dock or taskbar icon, or a path on the command line on Windows and Linux).

/** Extensions File ▸ Import Board… and the OS open, lowercased, without the dot. */
export const OPENABLE_BOARD_EXTENSIONS: readonly string[] = [
  'openpardy',
  'macpardy',
  'json',
  'zip',
  'csv',
]

/** True for a path the app can open as a board, judged by its extension. */
export function isOpenableBoardPath(filePath: string): boolean {
  const name = filePath.split(/[\\/]/).pop() ?? ''
  const dot = name.lastIndexOf('.')
  if (dot <= 0) return false
  return OPENABLE_BOARD_EXTENSIONS.includes(name.slice(dot + 1).toLowerCase())
}

/**
 * The board file in a launch's arguments, if any: the last argument that isn't a flag and has
 * a board extension. Electron's own arguments (the app path, `--flags`) are skipped.
 */
export function boardPathFromArgv(argv: readonly string[]): string | undefined {
  // argv[0] is the executable; in development argv[1] is the app folder.
  for (const arg of [...argv.slice(1)].reverse()) {
    if (arg.startsWith('-')) continue
    if (isOpenableBoardPath(arg)) return arg
  }
  return undefined
}
