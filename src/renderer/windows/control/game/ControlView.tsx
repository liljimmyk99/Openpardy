import { useEffect, useState } from 'react'
import type { AppView } from '../../../../shared/ipc'
import { ControlToolbar } from './components/ControlToolbar'
import { TeamScoreStrip } from './components/teamScoreStrip/TeamScoreStrip'
import { teamStripMode } from './controlView.helpers'
import styles from './ControlView.module.css'
import { BoardPhase } from './phases/board/BoardPhase'
import { DailyDoublePhase } from './phases/dailyDouble/DailyDoublePhase'
import { FinalPhase } from './phases/final/FinalPhase'
import { FinalCategoryPhase } from './phases/finalCategory/FinalCategoryPhase'
import { QuestionPhase } from './phases/question/QuestionPhase'
import { SetupPhase } from './phases/setup/SetupPhase'

/** The Control window during a game (Macpardy `ControlView`): toolbar, phase, score strip. */
export function ControlView({ view }: { readonly view: AppView }) {
  const { game: state, availability } = view
  const mode = teamStripMode(state)
  const [buzzersOpenRequested, setBuzzersOpen] = useState(false)
  // The popover goes away with the Buzzers button when buzzers are turned off.
  const buzzersOpen = buzzersOpenRequested && availability.canOpenBuzzers

  // Game ▸ Buzzers… (⇧⌘B) opens and closes the popover; main checks availability first.
  useEffect(
    () =>
      window.openpardy.menu.onCommand((command) => {
        if (command.type === 'toggleBuzzers') setBuzzersOpen((open) => !open)
      }),
    [],
  )

  return (
    <div className={styles['root']} data-phase={state.phase}>
      <ControlToolbar view={view} buzzersOpen={buzzersOpen} onBuzzersOpenChange={setBuzzersOpen} />
      <div className={styles['content']}>
        <PhaseContent view={view} />
      </div>
      {mode !== undefined && <TeamScoreStrip state={state} mode={mode} buzzer={view.buzzer} />}
    </div>
  )
}

/** The screen for the current phase (Macpardy `ControlViewContent`). */
function PhaseContent({ view }: { readonly view: AppView }) {
  const state = view.game
  switch (state.phase) {
    case 'setup':
      return (
        <SetupPhase
          state={state}
          buzzer={view.availability.canOpenBuzzers ? view.buzzer : undefined}
        />
      )
    case 'board':
      return <BoardPhase state={state} />
    case 'question':
    case 'answer':
      return (
        <QuestionPhase
          state={state}
          buzzer={view.availability.canOpenBuzzers ? view.buzzer : undefined}
        />
      )
    case 'dailyDouble':
      return <DailyDoublePhase state={state} />
    case 'finalOpenpardyCategory':
      return <FinalCategoryPhase state={state} />
    case 'finalOpenpardyQuestion':
    case 'finalOpenpardyAnswer':
      return (
        <FinalPhase
          state={state}
          buzzer={view.availability.canOpenBuzzers ? view.buzzer : undefined}
        />
      )
  }
}
