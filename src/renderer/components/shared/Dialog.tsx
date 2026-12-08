import { useEffect, useId, type ReactNode } from 'react'
import { useLogPresentation } from '../../logging/hooks'
import styles from './Dialog.module.css'

export interface DialogProps {
  /** For the `nav:` log line: `Launch › Resume alert`. */
  readonly name: string
  readonly title: string
  readonly message?: string
  /** Esc runs this, as `.cancelAction` does. */
  readonly onCancel: () => void
  readonly width?: number
  readonly children?: ReactNode
  /** Buttons, right-aligned at the bottom. */
  readonly actions: ReactNode
}

/** A modal sheet or alert over the window (SwiftUI `.sheet` / `.alert`). */
export function Dialog({ name, title, message, onCancel, width, children, actions }: DialogProps) {
  const titleId = useId()
  useLogPresentation(name, true)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      onCancel()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [onCancel])
  return (
    <div className={styles['scrim']}>
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={styles['dialog']}
        style={width === undefined ? undefined : { width }}
      >
        <h2 id={titleId} className={styles['title']}>
          {title}
        </h2>
        {message !== undefined && <p className={styles['message']}>{message}</p>}
        {children}
        <div className={styles['actions']}>{actions}</div>
      </section>
    </div>
  )
}
