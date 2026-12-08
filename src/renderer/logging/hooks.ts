// Verbose-log hooks (Macpardy `View+Logging`): presentation of dialogs and menus, and text
// fields that log their length when committed, never their text.
import { useCallback, useEffect, useRef } from 'react'
import { lengthOf } from '../../core/logging/verbose'
import { useLog } from './LogContext'

/** Logs `nav: <name> shown` / `dismissed` when `isOpen` changes (not on first render). */
export function useLogPresentation(name: string, isOpen: boolean): void {
  const logger = useLog()
  const previous = useRef(isOpen)
  useEffect(() => {
    if (previous.current === isOpen) return
    previous.current = isOpen
    logger.nav(`${name} ${isOpen ? 'shown' : 'dismissed'}`)
  }, [logger, name, isOpen])
}

/**
 * Returns a function to call when a text field is committed (blur, Return). It logs the field's
 * name and the text's length only.
 */
export function useLogCommit(name: string): (value: string) => void {
  const logger = useLog()
  return useCallback(
    (value: string) => {
      logger.debug(`state: ${name} committed (${lengthOf(value)})`)
    },
    [logger, name],
  )
}
