import type { Question } from '../../../../../../core/model/question'
import { LoggedButton } from '../../../../../components/shared/logging/LoggedButton'
import { send } from '../../../../../hooks/useApp'
import { t } from '../../../../../i18n/t'
import styles from './BoardPhase.module.css'

interface ControlQuestionTileProps {
  readonly question: Question
  readonly categoryTitle: string
  readonly column: number
  readonly row: number
  readonly isHighlighted: boolean
}

/** One clue on the host's board (Macpardy `ControlQuestionTile`). */
export function ControlQuestionTile({
  question,
  categoryTitle,
  column,
  row,
  isHighlighted,
}: ControlQuestionTileProps) {
  const position = { gridColumn: column + 1, gridRow: row + 2 }
  if (question.hasBeenPlayed) {
    return (
      <div
        className={`${styles['tile']} ${styles['played']}`}
        style={position}
        aria-label={t('control.board.tile.played')}
      />
    )
  }
  return (
    <LoggedButton
      location={`Control › Board › C${column + 1} row ${row + 1}`}
      className={`${styles['tile']} ${isHighlighted ? styles['highlighted'] : ''}`}
      style={position}
      aria-label={t('control.board.tile.accessibility', [categoryTitle, question.value])}
      onMouseEnter={() => {
        if (!isHighlighted) send({ type: 'highlightTile', position: { column, row } })
      }}
      onClick={() => {
        send({ type: 'selectQuestion', questionId: question.id, categoryTitle })
      }}
    >
      <span className={styles['value']}>{t('common.dollars', [question.value])}</span>
      {question.isDailyDouble && (
        <span
          className={styles['badge']}
          title={t('control.board.tile.daily_double.accessibility')}
        >
          {t('control.board.tile.daily_double')}
        </span>
      )}
      {question.image !== undefined && (
        <span className={styles['picture']} title={t('control.question.has_picture')}>
          🖼
        </span>
      )}
    </LoggedButton>
  )
}
