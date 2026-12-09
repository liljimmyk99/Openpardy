// The window list in the Dock menu and the Window menu (Macpardy `DockMenuBuilder`): every
// titled window that's visible or minimized, in the order given, the focused one marked.

/** What the list needs to know about an open window. */
export interface WindowInfo {
  /** The window's id, handed back so a click can find it. */
  readonly id: number
  readonly title: string
  readonly isVisible: boolean
  readonly isMinimized: boolean
  readonly isFocused: boolean
  /** Panels and sheets (open/save dialogs) are never listed. */
  readonly isPanel: boolean
}

export interface WindowEntry {
  /** Position in the input list. */
  readonly index: number
  readonly id: number
  readonly title: string
  readonly isFocused: boolean
  readonly isMinimized: boolean
}

export function dockMenuEntries(windows: readonly WindowInfo[]): WindowEntry[] {
  return windows.flatMap((window, index) => {
    if (window.isPanel || window.title === '' || !(window.isVisible || window.isMinimized)) {
      return []
    }
    return [
      {
        index,
        id: window.id,
        title: window.title,
        isFocused: window.isFocused,
        isMinimized: window.isMinimized,
      },
    ]
  })
}
