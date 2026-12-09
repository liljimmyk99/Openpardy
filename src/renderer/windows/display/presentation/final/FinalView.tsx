import { useEffect } from 'react'
import type { GameStoreState } from '../../../../../core/game/gameStore'
import type { GameTimerState } from '../../../../../core/game/gameTimer'
import { send } from '../../../../hooks/useApp'
import { t } from '../../../../i18n/t'
import { FlipIn } from '../../../../components/shared/motion/FlipIn'
import { teamColor } from '../../../../theme/teamColors'
import shared from '../Presentation.module.css'
import { Countdown } from '../timer/Countdown'
import styles from './FinalView.module.css'

/**
 * Final Openpardy on the TV (Macpardy `FinalMacpardyView`): the header and category, then the
 * clue with its timer, then the response and the team the host is revealing.
 */
export function FinalView({ state }: { readonly state: GameStoreState }) {
  const question = state.currentQuestion
  return (
    <div className={shared['cluePanel']}>
      <span className={styles['header']}>{t('display.final_openpardy.header')}</span>
      {state.currentCategoryTitle !== undefined && (
        <div className={styles['category']}>
          <span className={styles['categoryLabel']}>
            {t('display.final_openpardy.category_label')}
          </span>
          <span className={styles['categoryTitle']}>{state.currentCategoryTitle}</span>
        </div>
      )}
      {state.phase === 'finalOpenpardyQuestion' && question !== undefined && (
        <>
          <p className={shared['bigText']}>{question.clue}</p>
          <FinalCountdown timer={state.timer} />
        </>
      )}
      {state.phase === 'finalOpenpardyAnswer' && question !== undefined && (
        <>
          <p className={`${shared['bigText']} ${styles['response']}`}>{question.response}</p>
          <TeamReveal key={state.finalOpenpardyRevealedTeamId ?? 'none'} state={state} />
        </>
      )}
    </div>
  )
}

/** The Final timer starts when the clue appears here, as Macpardy's `onAppear` does. */
function FinalCountdown({ timer }: { readonly timer: GameTimerState }) {
  useEffect(() => {
    send({ type: 'startTimer' })
  }, [])
  return <Countdown timer={timer} />
}

function TeamReveal({ state }: { readonly state: GameStoreState }) {
  const team = state.game.teams.find(
    (candidate) => candidate.id === state.finalOpenpardyRevealedTeamId,
  )
  if (team === undefined) return null
  const answer = state.finalOpenpardyAnswers[team.id]
  const color = teamColor(team.color)
  // Each team's reveal turns to face the room (Macpardy `FinalMacpardyTeamReveal`).
  return (
    <FlipIn>
      <div className={styles['reveal']} style={{ borderColor: color }}>
        <div className={styles['revealTeam']}>
          <span className={styles['dot']} style={{ background: color }} />
          <span className={styles['revealName']}>{team.name}</span>
        </div>
        <span className={answer === undefined ? styles['noAnswer'] : styles['answer']}>
          {answer ?? t('display.final_openpardy.team_answer.none')}
        </span>
        <span className={styles['wager']}>
          {t('display.final_openpardy.team_wager', [state.finalOpenpardyWagers[team.id] ?? 0])}
        </span>
      </div>
    </FlipIn>
  )
}
