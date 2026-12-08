import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react'
import buttons from '../../../../../components/shared/buttons.module.css'
import { LoggedButton } from '../../../../../components/shared/logging/LoggedButton'
import { t } from '../../../../../i18n/t'
import { useLogPresentation } from '../../../../../logging/hooks'
import styles from './TeamScoreStrip.module.css'

interface Point {
  readonly x: number
  readonly y: number
}

/** Right-click state for a score: where the menu is, if open. */
export function useContextMenu() {
  const [position, setPosition] = useState<Point>()
  const open = useCallback((event: MouseEvent) => {
    event.preventDefault()
    setPosition({ x: event.clientX, y: event.clientY })
  }, [])
  const close = useCallback(() => {
    setPosition(undefined)
  }, [])
  return { position, open, close }
}

/** The score's context menu: Reset (Macpardy's `.contextMenu` on score cards). */
export function ScoreContextMenu({
  position,
  teamName,
  onReset,
  onDismiss,
}: {
  readonly position: Point
  readonly teamName: string
  readonly onReset: () => void
  readonly onDismiss: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  useLogPresentation(`Control › Score menu › ${teamName}`, true)
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (ref.current?.contains(event.target as Node) !== true) onDismiss()
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onDismiss()
    }
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [onDismiss])
  return (
    <div
      ref={ref}
      role="menu"
      className={styles['menu']}
      style={{ left: position.x, top: position.y }}
    >
      <LoggedButton
        role="menuitem"
        location={`Control › Score menu › ${teamName} › Reset`}
        className={`${buttons['button']} ${buttons['borderless']}`}
        autoFocus
        onClick={onReset}
      >
        {t('control.score.button.reset')}
      </LoggedButton>
    </div>
  )
}
