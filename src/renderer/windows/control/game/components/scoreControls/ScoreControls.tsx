import type { GameStoreState } from '../../../../../../core/game/gameStore'
import buttons from '../../../../../components/shared/buttons.module.css'
import { LoggedButton } from '../../../../../components/shared/logging/LoggedButton'
import { send } from '../../../../../hooks/useApp'
import { t } from '../../../../../i18n/t'
import { teamColor } from '../../../../../theme/teamColors'
import game from '../../game.module.css'
import styles from './ScoreControls.module.css'

/**
 * Final Openpardy scoring (Macpardy `ScoreControlsView` in the Final phases): each team's wager
 * with Correct / Wrong for that wager. A team's answer shows when its phone sent one (#5), with
 * Show on Display once the response is revealed.
 */
export function ScoreControls({ state }: { readonly state: GameStoreState }) {
  const isAnswerPhase = state.phase === 'finalOpenpardyAnswer'
  return (
    <section className={game['groupBox']}>
      <h3 className={game['groupTitle']}>{t('control.score.group_title')}</h3>
      {state.game.teams.map((team) => {
        const wager = state.finalOpenpardyWagers[team.id] ?? 0
        const answer = state.finalOpenpardyAnswers[team.id]
        const isRevealed = state.finalOpenpardyRevealedTeamId === team.id
        return (
          <div key={team.id} className={styles['row']}>
            <div className={styles['header']}>
              <span
                className={game['dot']}
                style={{ width: 12, height: 12, background: teamColor(team.color) }}
              />
              <span className={styles['name']}>{team.name}</span>
              <span className={styles['score']}>{t('common.dollars', [team.score])}</span>
            </div>
            <span className={styles['wager']}>{t('control.score.fj_wager', [wager])}</span>
            <div className={styles['buttons']}>
              <LoggedButton
                location={`Control › Final scores › ${team.name} › Correct`}
                className={`${buttons['button']} ${buttons['correct']}`}
                onClick={() => {
                  send({ type: 'adjustScore', teamId: team.id, amount: wager, reason: 'correct' })
                }}
              >
                {t('control.score.button.correct_wager', [wager])}
              </LoggedButton>
              <LoggedButton
                location={`Control › Final scores › ${team.name} › Wrong`}
                className={`${buttons['button']} ${buttons['wrong']}`}
                onClick={() => {
                  send({
                    type: 'adjustScore',
                    teamId: team.id,
                    amount: -wager,
                    reason: 'incorrect',
                  })
                }}
              >
                {t('control.score.button.wrong_wager', [wager])}
              </LoggedButton>
            </div>
            {answer !== undefined && (
              <div className={styles['answer']}>
                <span aria-hidden="true">💬</span>
                <span className={styles['answerText']}>
                  {answer === '' ? t('control.score.fj_answer.none') : answer}
                </span>
                {isAnswerPhase && (
                  <LoggedButton
                    location={`Control › Final scores › ${team.name} › ${isRevealed ? 'Hide' : 'Show'} answer`}
                    className={`${buttons['button']} ${isRevealed ? buttons['goldTint'] : ''}`}
                    onClick={() => {
                      send({ type: 'revealFinalAnswer', teamId: isRevealed ? null : team.id })
                    }}
                  >
                    {t(
                      isRevealed
                        ? 'control.score.button.hide_fj_answer'
                        : 'control.score.button.show_fj_answer',
                    )}
                  </LoggedButton>
                )}
              </div>
            )}
          </div>
        )
      })}
    </section>
  )
}
