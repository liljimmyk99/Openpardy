import type { UnfilledField } from '../../../../core/board/unfilledField'
import { formatShortcut } from '../../../../core/shortcuts/formatter'
import buttons from '../../../components/shared/buttons.module.css'
import { LoggedButton } from '../../../components/shared/logging/LoggedButton'
import { isMac } from '../../../hooks/useApp'
import { t } from '../../../i18n/t'
import styles from '../BoardEditor.module.css'
import { unfilledBreakdown, unfilledCountText, type EditorRoundIndex } from '../boardEditor.helpers'

const PREVIOUS_KEY = {
  1: 'create.draft.previous_round.openpardy',
  2: 'create.draft.previous_round.double_openpardy',
} as const
const NEXT_KEY = {
  0: 'create.draft.next_round.double_openpardy',
  1: 'create.draft.next_round.final_openpardy',
} as const

/** The running count of unfilled fields; hover for the breakdown by round (Macpardy `UnfilledSummary`). */
function UnfilledSummary({ fields }: { readonly fields: readonly UnfilledField[] }) {
  if (fields.length === 0) {
    return (
      <span className={styles['summary']} role="status">
        ✓ {t('create.unfilled.none')}
      </span>
    )
  }
  return (
    <span
      className={`${styles['summary']} ${styles['summaryWarning']}`}
      role="status"
      title={unfilledBreakdown(fields, t)}
    >
      ⚠ {unfilledCountText(fields.length, t)}
    </span>
  )
}

/**
 * Previous / next round, Undo / Redo, the unfilled count and Save Game (Macpardy
 * `DraftBoardControls`). Undo and Redo are also in the Edit menu, named by the same step.
 */
export function DraftBoardControls({
  round,
  fields,
  undoName,
  redoName,
  onRound,
  onUndo,
  onRedo,
  onSave,
}: {
  readonly round: EditorRoundIndex
  readonly fields: readonly UnfilledField[]
  /** The step Undo reverts, or undefined when there's none. */
  readonly undoName: string | undefined
  readonly redoName: string | undefined
  readonly onRound: (round: EditorRoundIndex) => void
  readonly onUndo: () => void
  readonly onRedo: () => void
  readonly onSave: () => void
}) {
  return (
    <div className={styles['controls']}>
      {round > 0 && (
        <LoggedButton
          location="Editor › Previous round"
          className={buttons['button']}
          onClick={() => {
            onRound(round === 2 ? 1 : 0)
          }}
        >
          ← {t(PREVIOUS_KEY[round === 2 ? 2 : 1])}
        </LoggedButton>
      )}
      {round < 2 && (
        <LoggedButton
          location="Editor › Next round"
          className={buttons['button']}
          onClick={() => {
            onRound(round === 0 ? 1 : 2)
          }}
        >
          {t(NEXT_KEY[round === 0 ? 0 : 1])} →
        </LoggedButton>
      )}
      <LoggedButton
        location="Editor › Undo"
        className={`${buttons['button']} ${buttons['borderless']}`}
        disabled={undoName === undefined}
        title={formatShortcut('undo', isMac)}
        onClick={onUndo}
      >
        ↶ {undoName === undefined ? t('menu.edit.undo') : t('create.undo.named', [undoName])}
      </LoggedButton>
      <LoggedButton
        location="Editor › Redo"
        className={`${buttons['button']} ${buttons['borderless']}`}
        disabled={redoName === undefined}
        title={formatShortcut('redo', isMac)}
        onClick={onRedo}
      >
        ↷ {redoName === undefined ? t('menu.edit.redo') : t('create.redo.named', [redoName])}
      </LoggedButton>
      <span className={styles['spacer']} />
      <UnfilledSummary fields={fields} />
      <LoggedButton
        location="Editor › Save Game"
        className={`${buttons['button']} ${buttons['gold']} ${buttons['large']}`}
        title={formatShortcut('saveGame', isMac)}
        onClick={onSave}
      >
        {t('create.button.save_game')}
      </LoggedButton>
    </div>
  )
}
