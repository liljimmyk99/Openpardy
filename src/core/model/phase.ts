import type { LogDescribable } from '../logging/verbose'

/** Where the game is. Openpardy names; `PHASE_WIRE` holds the values written to saves. */
export type GamePhase =
  | 'setup'
  | 'board'
  | 'question'
  | 'answer'
  | 'dailyDouble'
  | 'finalOpenpardyCategory'
  | 'finalOpenpardyQuestion'
  | 'finalOpenpardyAnswer'

export const ALL_PHASES: readonly GamePhase[] = [
  'setup',
  'board',
  'question',
  'answer',
  'dailyDouble',
  'finalOpenpardyCategory',
  'finalOpenpardyQuestion',
  'finalOpenpardyAnswer',
]

/** Swift `GamePhase` raw values, as written in saves. A contract: never rename. */
export const PHASE_WIRE = {
  setup: 'Setup',
  board: 'Board',
  question: 'Question',
  answer: 'Answer',
  dailyDouble: 'Daily Double',
  finalOpenpardyCategory: 'Final Macpardy Category',
  finalOpenpardyQuestion: 'Final Macpardy Question',
  finalOpenpardyAnswer: 'Final Macpardy Answer',
} as const satisfies Record<GamePhase, string>

/** The Final Openpardy phases, which use the Final timer length. */
export function isFinalPhase(phase: GamePhase): boolean {
  return (
    phase === 'finalOpenpardyCategory' ||
    phase === 'finalOpenpardyQuestion' ||
    phase === 'finalOpenpardyAnswer'
  )
}

export function phaseFromWire(value: string): GamePhase | undefined {
  return ALL_PHASES.find((phase) => PHASE_WIRE[phase] === value)
}

/** The phase as log lines show it: its id, e.g. `finalOpenpardyQuestion`. */
export function phaseLabel(phase: GamePhase): LogDescribable {
  return { logDescription: phase }
}
