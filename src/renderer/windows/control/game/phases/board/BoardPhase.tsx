import { useEffect } from 'react'
import type { GameStoreState } from '../../../../../../core/game/gameStore'
import type { BoardDirection } from '../../../../../../core/model/boardNavigator'
import { currentBoard } from '../../../../../../core/model/game'
import { isPlainKey, keyFromEvent } from '../../../../../../core/shortcuts/catalog'
import { send } from '../../../../../hooks/useApp'
import { isEditable } from '../../../../../hooks/useShortcuts'
import { t } from '../../../../../i18n/t'
import { useLog } from '../../../../../logging/LogContext'
import { ControlQuestionTile } from './ControlQuestionTile'
import styles from './BoardPhase.module.css'

const ARROWS: Readonly<Record<string, BoardDirection>> = {
  up: 'up',
  down: 'down',
  left: 'left',
  right: 'right',
}

/**
 * The host's board (Macpardy `BoardControlView`): every clue with its value, Daily Doubles and
 * pictures marked for the host only. Click a tile, or move the highlight with the arrow keys and
 * open it with Return or Space; the highlight shows on the Display too.
 */
export function BoardPhase({ state }: { readonly state: GameStoreState }) {
  const logger = useLog()
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isEditable(event.target) || !isPlainKey(event)) return
      const key = keyFromEvent(event.key)
      const direction = ARROWS[key]
      if (direction !== undefined) {
        event.preventDefault()
        logger.shortcut(key, 'board.moveHighlight')
        send({ type: 'moveHighlight', direction })
      } else if (key === 'return' || key === 'space') {
        // Space on a focused button would press it as well.
        event.preventDefault()
        logger.shortcut(key, 'board.openHighlighted')
        send({ type: 'openHighlightedQuestion' })
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [logger])

  const board = currentBoard(state.game)
  if (!board) {
    return <div className={styles['empty']}>{t('control.board.no_board_available')}</div>
  }
  const rows = Math.max(0, ...board.categories.map((category) => category.questions.length))
  return (
    <div
      className={styles['grid']}
      style={{
        gridTemplateColumns: `repeat(${board.categories.length}, minmax(0, 1fr))`,
        gridTemplateRows: `64px repeat(${rows}, minmax(0, 1fr))`,
      }}
    >
      {board.categories.map((category, column) => (
        <div key={category.id} className={styles['header']} style={{ gridColumn: column + 1 }}>
          {category.title}
        </div>
      ))}
      {board.categories.map((category, column) =>
        category.questions.map((question, row) => (
          <ControlQuestionTile
            key={question.id}
            question={question}
            categoryTitle={category.title}
            column={column}
            row={row}
            isHighlighted={
              state.highlightedTile?.column === column && state.highlightedTile.row === row
            }
          />
        )),
      )}
    </div>
  )
}
