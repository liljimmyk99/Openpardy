import type { GameStoreState } from '../../../../core/game/gameStore'
import { currentBoard } from '../../../../core/model/game'
import { AnswerView } from './answer/AnswerView'
import { BoardView } from './board/BoardView'
import { DailyDoubleView } from './dailyDouble/DailyDoubleView'
import { FinalView } from './final/FinalView'
import { QuestionView } from './question/QuestionView'
import { Scoreboard } from './scoreboard/Scoreboard'
import { SetupContent } from './setup/SetupContent'
import styles from './Presentation.module.css'

/**
 * What the players see during a game (Macpardy `PresentationView`): the phase on top and the
 * scoreboard below. Static for now; the transitions come with the animations setting (#7).
 */
export function Presentation({ state }: { readonly state: GameStoreState }) {
  return (
    <main className={styles['root']} data-phase={state.phase}>
      <div className={styles['content']}>
        <PhaseContent state={state} />
      </div>
      <Scoreboard teams={state.game.teams} />
    </main>
  )
}

function PhaseContent({ state }: { readonly state: GameStoreState }) {
  switch (state.phase) {
    case 'setup':
      return <SetupContent teams={state.game.teams} />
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
