import { useRef } from 'react'
import type { GameStoreState } from '../../../../../../core/game/gameStore'
import { isFinalEligible, maxFinalWager } from '../../../../../../core/game/finalRules'
import type { Team } from '../../../../../../core/model/team'
import buttons from '../../../../../components/shared/buttons.module.css'
import { LoggedButton } from '../../../../../components/shared/logging/LoggedButton'
import { send } from '../../../../../hooks/useApp'
import { t } from '../../../../../i18n/t'
import { useLogCommit } from '../../../../../logging/hooks'
import { teamColor } from '../../../../../theme/teamColors'
import { parseWager } from '../../controlView.helpers'
import game from '../../game.module.css'
import styles from './FinalCategoryPhase.module.css'

/** Sends a team's typed wager: empty clears it, anything else is set (the store clamps it). */
function commitWager(team: Team, text: string, current: number | undefined): void {
  if (text.trim() === '') {
    if (current !== undefined) send({ type: 'clearFinalWager', teamId: team.id })
    return
  }
  const amount = parseWager(text, current ?? 0)
  if (amount === current) return
  send({ type: 'setFinalWager', teamId: team.id, amount })
}

/**
 * The Final Openpardy category (Macpardy `FinalMacpardyCategoryControlView`): the category is on
 * the Display while the host collects each team's wager. Teams at $0 or less are excluded.
 */
export function FinalCategoryPhase({ state }: { readonly state: GameStoreState }) {
  const inputs = useRef(new Map<string, HTMLInputElement>())
  const teams = state.game.teams

  const revealQuestion = () => {
    for (const team of teams) {
      const input = inputs.current.get(team.id)
      if (input && isFinalEligible(team)) {
        commitWager(team, input.value, state.finalOpenpardyWagers[team.id])
      }
    }
    send({ type: 'revealFinalOpenpardyQuestion' })
  }

  return (
    <div className={game['scroll']}>
      <header className={styles['heading']}>
        <h2 className={styles['title']}>{t('control.final_openpardy.category_title')}</h2>
        <span className={styles['category']}>{state.currentCategoryTitle ?? ''}</span>
        <span className={game['secondary']}>
          {t('control.final_openpardy.category_instructions')}
        </span>
        <span className={game['secondary']}>{t('control.final_openpardy.subtitle_status')}</span>
      </header>

      <section className={`${game['groupBox']} ${styles['box']}`}>
        <h3 className={game['groupTitle']}>{t('control.final_openpardy.team_wagers_group')}</h3>
        {teams.map((team) => (
          <WagerRow
            key={team.id}
            team={team}
            wager={state.finalOpenpardyWagers[team.id]}
            inputRef={(element) => {
              if (element) inputs.current.set(team.id, element)
              else inputs.current.delete(team.id)
            }}
          />
        ))}
      </section>

      <LoggedButton
        location="Control › Final category › Reveal question"
        className={`${buttons['button']} ${buttons['gold']} ${buttons['extraLarge']}`}
        onClick={revealQuestion}
      >
        {t('control.final_openpardy.button.reveal_question')}
      </LoggedButton>
    </div>
  )
}

interface WagerRowProps {
  readonly team: Team
  readonly wager: number | undefined
  readonly inputRef: (element: HTMLInputElement | null) => void
}

function WagerRow({ team, wager, inputRef }: WagerRowProps) {
  const logCommit = useLogCommit(`Control › Final category › ${team.name} › Wager`)
  const eligible = isFinalEligible(team)
  const status = !eligible
    ? t('control.final_openpardy.wager_status.excluded')
    : wager === undefined
      ? t('control.final_openpardy.wager_status.waiting')
      : t('control.final_openpardy.wager_status.submitted', [wager])
  const commit = (text: string) => {
    logCommit(text)
    commitWager(team, text, wager)
  }
  return (
    <div className={`${styles['row']} ${eligible ? '' : styles['excluded']}`}>
      <span
        className={game['dot']}
        style={{ width: 12, height: 12, background: teamColor(team.color) }}
      />
      <div className={styles['team']}>
        <strong>{team.name}</strong>
        <span className={game['secondary']}>
          {t('control.final_openpardy.current_score', [team.score])}
        </span>
      </div>
      <span className={styles['status']}>{status}</span>
      {eligible && (
        <input
          // Remount when the store sets (and maybe clamps) the wager, to show its value.
          key={wager ?? 'none'}
          ref={inputRef}
          className={`${game['textField']} ${styles['wager']}`}
          inputMode="numeric"
          aria-label={t('control.daily_double.wager_placeholder')}
          placeholder={String(maxFinalWager(team))}
          defaultValue={wager === undefined ? '' : String(wager)}
          onBlur={(event) => {
            commit(event.currentTarget.value)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') commit(event.currentTarget.value)
          }}
        />
      )}
    </div>
  )
}
