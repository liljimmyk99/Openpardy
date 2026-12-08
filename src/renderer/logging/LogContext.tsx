import { createContext, useContext, type ReactNode } from 'react'
import type { Logger } from '../../core/logging/logger'
import { log } from './log'

const LogContext = createContext<Logger>(log.control)

/** Sets the logger for a window's components (Control or Display). */
export function LogProvider({ logger, children }: { logger: Logger; children: ReactNode }) {
  return <LogContext.Provider value={logger}>{children}</LogContext.Provider>
}

/** The logger of the window this component is in. */
export function useLog(): Logger {
  return useContext(LogContext)
}
