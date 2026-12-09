import type { GameStoreState } from '../../../../../../core/game/gameStore'
import type { BuzzerView } from '../../../../../../shared/ipc'
import { ResponseTimerDots } from '../../../../../components/shared/buzzers/ResponseTimerDots'
import { useResponseCountdown } from '../../../../../components/shared/buzzers/useResponseCountdown'
import { formatShortcut } from '../../../../../../core/shortcuts/formatter'
import buttons from '../../../../../components/shared/buttons.module.css'
import { LoggedButton } from '../../../../../components/shared/logging/LoggedButton'
import { isMac, send } from '../../../../../hooks/useApp'
import { t } from '../../../../../i18n/t'
import { teamColor } from '../../../../../theme/teamColors'
import { TimerControls } from '../../components/timerControls/TimerControls'
import game from '../../game.module.css'
import styles from './QuestionPhase.module.css'

/**
 * A clue on the host's screen (Macpardy `QuestionControlView`): the clue, the correct response
 * for the host only, Reveal Answer, and the timer. Scoring is in the strip below. With phones,
 * a card shows who buzzed first and their response time.
 */
export function QuestionPhase({
  state,
  buzzer,
}: {
  readonly state: GameStoreState
  /** Undefined when buzzers are off. */
  readonly buzzer?: BuzzerView | undefined
}) {
  const question = state.currentQuestion
  const isRevealed = state.phase === 'answer'
  const dailyDoubleTeam =
    state.dailyDoubleTeamId === undefined
      ? undefined
      : state.game.teams.find((team) => team.id === state.dailyDoubleTeamId)
  return (
    <div className={styles['root']}>
      <section className={styles['main']}>
        <div className={styles['clue']}>
          <p className={styles['clueText']}>{question?.clue ?? ''}</p>
          {question?.image !== undefined && (
            <span className={styles['pictureNote']}>🖼 {t('control.question.has_picture')}</span>
          )}
        </div>
        <div className={styles['responseBar']}>
          <div className={styles['response']}>
            <span className={styles['responseHeader']}>
              {t('control.question.response_host_only')}
            </span>
            <span className={styles['responseText']}>{question?.response ?? ''}</span>
          </div>
          <LoggedButton
            location="Control › Question › Reveal answer"
            className={`${buttons['button']} ${buttons['gold']} ${buttons['large']}`}
            disabled={isRevealed}
            title={formatShortcut('revealAnswer', isMac)}
            onClick={() => {
              send({ type: 'revealAnswer' })
            }}
          >
            {t(
              isRevealed
                ? 'control.question.button.answer_revealed'
                : 'control.question.button.reveal_answer',
            )}
          </LoggedButton>
        </div>
      </section>
      <aside className={styles['side']}>
        {dailyDoubleTeam !== undefined && (
          <section className={`${game['groupBox']} ${styles['dailyDouble']}`}>
            <span className={styles['caption']}>{t('control.question.daily_double_caption')}</span>
            <div className={styles['ddTeam']}>
              <span
                className={game['dot']}
                style={{ width: 12, height: 12, background: teamColor(dailyDoubleTeam.color) }}
              />
              <strong>{dailyDoubleTeam.name}</strong>
            </div>
            <span className={styles['ddWager']}>
              {t('control.question.daily_double_wager', [state.dailyDoubleWager])}
            </span>
          </section>
        )}
        {dailyDoubleTeam === undefined && buzzer !== undefined && buzzer.connectedCount > 0 && (
          <BuzzCard state={state} buzzer={buzzer} />
        )}
        <TimerControls timer={state.timer} />
      </aside>
    </div>
  )
}

/** Who buzzed first, with their response time; or "Waiting for a buzz…". */
function BuzzCard({
  state,
  buzzer,
}: {
  readonly state: GameStoreState
  readonly buzzer: BuzzerView
}) {
  const countdown = useResponseCountdown(state)
  const team = state.game.teams.find((candidate) => candidate.id === buzzer.firstBuzzTeamId)
  if (team === undefined) {
    return <p className={styles['waiting']}>{t('control.question.waiting_for_buzz')}</p>
  }
  const color = teamColor(team.color)
  return (
    <section
      className={`${game['groupBox']} ${styles['buzzCard']}`}
      style={{ borderLeftColor: color }}
    >
      <span className={styles['caption']}>{t('control.question.buzzed_first_caption')}</span>
      <strong className={styles['buzzTeam']}>{team.name}</strong>
      {countdown !== undefined && countdown.teamId === team.id && (
        <div className={styles['responseRow']}>
          <ResponseTimerDots
            lit={countdown.secondsLeft}
            total={countdown.totalSeconds}
            dotSize={10}
          />
          {countdown.secondsLeft <= 0 ? (
            <span className={styles['timeUp']}>{t('control.question.response_time_up')}</span>
          ) : (
            <span className={styles['secondsLeft']}>
              {t('control.question.response_seconds_left', [countdown.secondsLeft])}
            </span>
          )}
        </div>
      )}
    </section>
  )
}
