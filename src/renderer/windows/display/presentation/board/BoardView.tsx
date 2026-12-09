import type { OpenpardyBoard } from '../../../../../core/model/board'
import type { BoardPosition } from '../../../../../core/model/boardNavigator'
import type { CSSProperties } from 'react'
import { useShouldAnimate } from '../../../../components/shared/motion/useShouldAnimate'
import { t } from '../../../../i18n/t'
import styles from './BoardView.module.css'
import { useBoardIntro } from './useBoardIntro'

interface BoardViewProps {
  readonly board: OpenpardyBoard
  readonly highlightedTile: BoardPosition | undefined
  /** The game wants the intro (a new game or round, not a return from a clue). */
  readonly introPending: boolean
}

/**
 * The board on the TV (Macpardy `BoardView`): a column per category, values in gold, played
 * clues blank, and the host's highlight in a 6 px gold border. With animations on, each round
 * opens with the intro: titles one by one, then the tiles turn over row by row.
 */
export function BoardView({ board, highlightedTile, introPending }: BoardViewProps) {
  const animates = useShouldAnimate()
  const reveal = useBoardIntro(introPending, animates, board.categories.length, board.id)
  return (
    <div
      className={`${styles['board']} ${animates ? styles['animated'] : ''}`}
      data-clues-shown={reveal.cluesShown}
    >
      {board.categories.map((category, column) => (
        <div key={category.id} className={styles['column']}>
          <div className={styles['header']} data-shown={column < reveal.categoriesShown}>
            {category.title}
          </div>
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
                style={{ '--row': row } as CSSProperties}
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
