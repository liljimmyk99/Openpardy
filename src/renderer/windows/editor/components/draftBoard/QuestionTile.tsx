import type { DraftQuestion } from '../../../../../core/board/draftModels'
import { LoggedButton } from '../../../../components/shared/logging/LoggedButton'
import { UnfilledIndicator } from '../../../../components/shared/UnfilledIndicator'
import { t } from '../../../../i18n/t'
import styles from '../../BoardEditor.module.css'
import type { TileStatus } from '../../boardEditor.helpers'

const STATUS_KEY = {
  complete: 'create.board.tile_completed',
  incomplete: 'create.board.tile_incomplete',
  defaultText: 'create.board.tile_default_text',
} as const

/** One clue on the editor's board (Macpardy `QuestionTileButtonView`). */
export function QuestionTile({
  question,
  categoryTitle,
  status,
  isUnfilled,
  location,
  onOpen,
}: {
  readonly question: DraftQuestion
  readonly categoryTitle: string
  readonly status: TileStatus
  readonly isUnfilled: boolean
  /** For the `tap:` line: `Editor › Round 1 › Category 2 › $400`. */
  readonly location: string
  readonly onOpen: () => void
}) {
  const value = t('common.dollars', [question.value])
  return (
    <UnfilledIndicator isUnfilled={isUnfilled} iconAlignment="leading">
      <LoggedButton
        location={location}
        className={`${styles['tile']} ${status === 'complete' ? styles['tileComplete'] : ''}`}
        aria-label={t('create.board.tile_accessibility', [
          categoryTitle,
          value,
          t(STATUS_KEY[status]),
        ])}
        onClick={onOpen}
      >
        <span className={styles['tileBadges']} aria-hidden="true">
          {question.image !== undefined && <span title={t('create.board.tile_has_image')}>🖼</span>}
          {question.isDailyDouble && <span title={t('create.question.daily_double')}>★</span>}
          {status === 'complete' && <span>✓</span>}
        </span>
        {value}
      </LoggedButton>
    </UnfilledIndicator>
  )
}
