import { ROUND_DISPLAY_NAME_KEY, type RoundKind } from '../../../../core/model/round'
import { LoggedButton } from '../../../components/shared/logging/LoggedButton'
import { t } from '../../../i18n/t'
import styles from '../BoardEditor.module.css'
import type { EditorRoundIndex } from '../boardEditor.helpers'

export const EDITOR_ROUNDS: readonly {
  readonly index: EditorRoundIndex
  readonly kind: RoundKind
  readonly icon: string
}[] = [
  { index: 0, kind: 'openpardy', icon: '①' },
  { index: 1, kind: 'doubleOpenpardy', icon: '②' },
  { index: 2, kind: 'finalOpenpardy', icon: '⚑' },
]

/** Which round the editor shows (Macpardy `RoundIndictator`). */
export function RoundIndicator({
  current,
  onSelect,
}: {
  readonly current: EditorRoundIndex
  readonly onSelect: (round: EditorRoundIndex) => void
}) {
  return (
    <div className={styles['row']}>
      <span className={styles['label']}>{t('create.round_label')}</span>
      <div className={styles['pills']}>
        {EDITOR_ROUNDS.map((round) => {
          const name = t(ROUND_DISPLAY_NAME_KEY[round.kind])
          return (
            <LoggedButton
              key={round.kind}
              location={`Editor › Round › ${name}`}
              className={styles['pill']}
              aria-pressed={current === round.index}
              onClick={() => {
                onSelect(round.index)
              }}
            >
              {round.icon} {name}
            </LoggedButton>
          )
        })}
      </div>
    </div>
  )
}
