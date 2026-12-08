import { useState } from 'react'
import type { GameStoreState } from '../../../../../../core/game/gameStore'
import { currentBoard } from '../../../../../../core/model/game'
import buttons from '../../../../../components/shared/buttons.module.css'
import { LoggedButton } from '../../../../../components/shared/logging/LoggedButton'
import { send } from '../../../../../hooks/useApp'
import { t } from '../../../../../i18n/t'
import { useLogCommit } from '../../../../../logging/hooks'
import { useLog } from '../../../../../logging/LogContext'
import { teamColor } from '../../../../../theme/teamColors'
import { clampDailyDoubleWager, dailyDoubleMaxWager, parseWager } from '../../controlView.helpers'
import game from '../../game.module.css'
import styles from './DailyDoublePhase.module.css'

/** Teams beyond this get a drop-down instead of a segmented picker (Macpardy). */
const SEGMENTED_TEAM_LIMIT = 4

/**
 * The Daily Double wager (Macpardy `DailyDoubleControlView`): pick the team, enter the wager
 * (a quick wager or typed), then Show Question, which clamps it to $5…max.
 */
export function DailyDoublePhase({ state }: { readonly state: GameStoreState }) {
  const logger = useLog()
  const logWagerCommit = useLogCommit('Control › Daily Double › Wager')
  const teams = state.game.teams
  const clueValue = state.currentQuestion?.value ?? 0
  const [teamId, setTeamId] = useState(state.dailyDoubleTeamId ?? teams[0]?.id)
  const [wagerText, setWagerText] = useState(String(clueValue))
  const team = teams.find((candidate) => candidate.id === teamId)
  const max = dailyDoubleMaxWager(team, currentBoard(state.game))

  const chooseTeam = (id: string) => {
    if (id === teamId) return
    logger.change('DailyDouble.team', teamId, id)
    setTeamId(id)
  }
  const showQuestion = () => {
    if (team === undefined) return
    const wager = clampDailyDoubleWager(parseWager(wagerText, clueValue), max)
    send({ type: 'submitDailyDoubleWager', teamId: team.id, wager })
  }
  const quickWagers = [
    { key: 'min', amount: 5, label: t('control.daily_double.quick_wager.min') },
    {
      key: 'clue',
      amount: clueValue,
      label: t('control.daily_double.quick_wager.clue_value', [clueValue]),
    },
    {
      key: 'true',
      amount: max,
      label: t('control.daily_double.quick_wager.true_daily_double', [max]),
    },
  ]

  return (
    <div className={game['scroll']}>
      <header className={styles['heading']}>
        <h2 className={styles['title']}>{t('control.daily_double.heading')}</h2>
        <span className={game['secondary']}>
          {t('control.daily_double.label_category', [state.currentCategoryTitle ?? ''])}
        </span>
        <span className={game['secondary']}>{t('control.daily_double.instructions')}</span>
      </header>

      <section className={`${game['groupBox']} ${styles['box']}`}>
        <h3 className={game['groupTitle']}>{t('control.daily_double.team_picker')}</h3>
        {teams.length <= SEGMENTED_TEAM_LIMIT ? (
          <div className={styles['segmented']} role="radiogroup">
            {teams.map((candidate) => (
              <LoggedButton
                key={candidate.id}
                location={`Control › Daily Double › Team ${candidate.name}`}
                role="radio"
                aria-checked={candidate.id === teamId}
                className={`${styles['segment']} ${candidate.id === teamId ? styles['selected'] : ''}`}
                onClick={() => {
                  chooseTeam(candidate.id)
                }}
              >
                <span
                  className={game['dot']}
                  style={{ width: 10, height: 10, background: teamColor(candidate.color) }}
                />
                {candidate.name}
              </LoggedButton>
            ))}
          </div>
        ) : (
          <label className={styles['row']}>
            <span>{t('control.daily_double.team_picker_label')}</span>
            <select
              className={game['textField']}
              value={teamId}
              onChange={(event) => {
                chooseTeam(event.currentTarget.value)
              }}
            >
              {teams.map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {candidate.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {team !== undefined && (
          <span className={game['secondary']}>
            {t('control.daily_double.current_score', [team.score])}
          </span>
        )}
      </section>

      <section className={`${game['groupBox']} ${styles['box']}`}>
        <h3 className={game['groupTitle']}>{t('control.daily_double.wager_group')}</h3>
        <label className={styles['row']}>
          <span>{t('control.daily_double.wager_amount_label')}</span>
          <input
            className={game['textField']}
            inputMode="numeric"
            aria-label={t('control.daily_double.wager_placeholder')}
            placeholder={t('control.daily_double.wager_placeholder')}
            value={wagerText}
            onChange={(event) => {
              setWagerText(event.currentTarget.value)
            }}
            onBlur={(event) => {
              logWagerCommit(event.currentTarget.value)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') showQuestion()
            }}
          />
        </label>
        <span className={styles['max']}>{t('control.daily_double.max_wager', [max])}</span>
        <div className={styles['quick']}>
          {quickWagers.map((quick) => (
            <LoggedButton
              key={quick.key}
              location={`Control › Daily Double › Quick wager ${quick.key}`}
              className={buttons['button']}
              onClick={() => {
                setWagerText(String(quick.amount))
              }}
            >
              {quick.label}
            </LoggedButton>
          ))}
        </div>
      </section>

      <LoggedButton
        location="Control › Daily Double › Show question"
        className={`${buttons['button']} ${buttons['gold']} ${buttons['extraLarge']}`}
        disabled={team === undefined}
        onClick={showQuestion}
      >
        {t('control.daily_double.button.show_question')}
      </LoggedButton>
    </div>
  )
}
