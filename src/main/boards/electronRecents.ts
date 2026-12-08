import { app } from 'electron'
import type { OsRecents } from './RecentBoards'

/** The OS recent-documents list (macOS Dock menu, Windows jump list). */
export const electronOsRecents: OsRecents = {
  add: (filePath) => {
    app.addRecentDocument(filePath)
  },
  clear: () => {
    app.clearRecentDocuments()
  },
}
