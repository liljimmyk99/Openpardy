import type { GameStoreState } from '../../../../core/game/gameStore'
import type { BuzzerView } from '../../../../shared/ipc'
import { currentBoard } from '../../../../core/model/game'
import { AnswerView } from './answer/AnswerView'
import { BoardView } from './board/BoardView'
import { DailyDoubleView } from './dailyDouble/DailyDoubleView'
import { FinalView } from './final/FinalView'
import { JoinScreen } from './join/JoinScreen'
import { QuestionView } from './question/QuestionView'
import { Scoreboard } from './scoreboard/Scoreboard'
import { SetupContent } from './setup/SetupContent'
import styles from './Presentation.module.css'

/**
 * What the players see during a game (Macpardy `PresentationView`): the phase on top and the
 * scoreboard below. Static for now; the transitions come with the animations setting (#7). The
 * host can put the join screen over any phase but setup, which already shows it.
 */
export function Presentation({
  state,
  buzzer,
}: {
  readonly state: GameStoreState
  /** Undefined when buzzers are off. */
  readonly buzzer?: BuzzerView | undefined
}) {
  const showsJoinScreen = buzzer?.isJoinScreenOnDisplay === true && state.phase !== 'setup'
  return (
    <main className={styles['root']} data-phase={state.phase}>
      <div className={styles['content']}>
        <PhaseContent state={state} buzzer={buzzer} />
        {showsJoinScreen && <JoinScreen buzzer={buzzer} />}
      </div>
      <Scoreboard state={state} buzzer={buzzer} />
    </main>
  )
}

function PhaseContent({
  state,
  buzzer,
}: {
  readonly state: GameStoreState
  readonly buzzer: BuzzerView | undefined
}) {
  switch (state.phase) {
    case 'setup':
      return <SetupContent teams={state.game.teams} buzzer={buzzer} />
    case 'board': {
      const board = currentBoard(state.game)
      return board ? <BoardView board={board} highlightedTile={state.highlightedTile} /> : null
    }
    case 'question':
      return state.currentQuestion ? (
        // A new clue mounts a new view, which starts its timer (Macpardy `onAppear`).
        <QuestionView
          key={state.currentQuestion.id}
          question={state.currentQuestion}
          categoryTitle={state.currentCategoryTitle}
          timer={state.timer}
        />
      ) : null
    case 'answer':
      return state.currentQuestion ? <AnswerView question={state.currentQuestion} /> : null
    case 'dailyDouble':
      return <DailyDoubleView />
    case 'finalOpenpardyCategory':
    case 'finalOpenpardyQuestion':
    case 'finalOpenpardyAnswer':
      return <FinalView state={state} />
  }
}
