import type { OpenpardyBoard } from '../../../../../core/model/board'
import type { BoardPosition } from '../../../../../core/model/boardNavigator'
import { t } from '../../../../i18n/t'
import styles from './BoardView.module.css'

interface BoardViewProps {
  readonly board: OpenpardyBoard
  readonly highlightedTile: BoardPosition | undefined
}

/**
 * The board on the TV (Macpardy `BoardView`): a column per category, values in gold, played
 * clues blank, and the host's highlight in a 6 px gold border.
 */
export function BoardView({ board, highlightedTile }: BoardViewProps) {
  return (
    <div className={styles['board']}>
      {board.categories.map((category, column) => (
        <div key={category.id} className={styles['column']}>
          <div className={styles['header']}>{category.title}</div>
          {category.questions.map((question, row) => {
            const highlighted =
              !question.hasBeenPlayed &&
              highlightedTile?.column === column &&
              highlightedTile.row === row
            const className = question.hasBeenPlayed
              ? styles['played']
              : highlighted
                ? styles['highlighted']
                : ''
            return (
              <div
                key={question.id}
                className={`${styles['tile']} ${className}`}
                data-highlighted={highlighted || undefined}
              >
                {!question.hasBeenPlayed && (
                  <span className={styles['value']}>{t('common.dollars', [question.value])}</span>
                )}
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}
