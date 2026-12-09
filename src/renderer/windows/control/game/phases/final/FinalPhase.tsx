import type { GameStoreState } from '../../../../../../core/game/gameStore'
import type { BuzzerView } from '../../../../../../shared/ipc'
import { formatShortcut } from '../../../../../../core/shortcuts/formatter'
import buttons from '../../../../../components/shared/buttons.module.css'
import { LoggedButton } from '../../../../../components/shared/logging/LoggedButton'
import { isMac, send } from '../../../../../hooks/useApp'
import { t } from '../../../../../i18n/t'
import { ScoreControls } from '../../components/scoreControls/ScoreControls'
import { TimerControls } from '../../components/timerControls/TimerControls'
import game from '../../game.module.css'
import styles from './FinalPhase.module.css'

/**
 * The Final Openpardy clue and answer (Macpardy `FinalMacpardyControlView`): the clue with the
 * host-only response, Reveal Answer, the timer, and each team's wager to score. Complete Game
 * ends the game once the answer is out.
 */
export function FinalPhase({
  state,
  buzzer,
}: {
  readonly state: GameStoreState
  /** Undefined when buzzers are off. */
  readonly buzzer?: BuzzerView | undefined
}) {
  const question = state.currentQuestion
  const isRevealed = state.phase === 'finalOpenpardyAnswer'
  return (
    <div className={styles['root']}>
      <section className={styles['main']}>
        <header className={styles['header']}>
          <div className={styles['headerText']}>
            <span className={styles['caption']}>{t('control.final_openpardy.clue_header')}</span>
            <span className={styles['category']}>{state.currentCategoryTitle ?? ''}</span>
          </div>
          {isRevealed && (
            <LoggedButton
              location="Control › Final › Complete game"
              className={`${buttons['button']} ${buttons['gold']} ${buttons['large']}`}
              onClick={() => {
                send({ type: 'completeGame' })
              }}
            >
              {t('control.final_openpardy.button.complete_game')}
            </LoggedButton>
          )}
        </header>
        <section className={game['groupBox']}>
          <h3 className={game['groupTitle']}>
            {t('control.final_openpardy.clue_and_answer_group')}
          </h3>
          <p className={styles['clue']}>{question?.clue ?? ''}</p>
          {question?.image !== undefined && (
            <span className={game['secondary']}>🖼 {t('control.question.has_picture')}</span>
          )}
          <div className={styles['response']}>
            <span className={styles['responseHeader']}>
              {t('control.question.response_host_only')}
            </span>
            <span className={styles['responseText']}>{question?.response ?? ''}</span>
          </div>
          <LoggedButton
            location="Control › Final › Reveal answer"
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
        </section>
        <TimerControls timer={state.timer} />
      </section>
      <aside className={styles['side']}>
        <ScoreControls state={state} buzzer={buzzer} />
      </aside>
    </div>
  )
}
