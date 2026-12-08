import type { GameStoreState } from '../../../../../../core/game/gameStore'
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
 * for the host only, Reveal Answer, and the timer. Scoring is in the strip below.
 */
export function QuestionPhase({ state }: { readonly state: GameStoreState }) {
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
        <TimerControls timer={state.timer} />
      </aside>
    </div>
  )
}
