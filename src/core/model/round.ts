import type { TranslationKey } from '../i18n/translator'
import type { LogDescribable } from '../logging/verbose'

/** A board's round. Openpardy names; `ROUND_WIRE` holds the values written to board files. */
export type RoundKind = 'openpardy' | 'doubleOpenpardy' | 'finalOpenpardy'

export const ROUND_KINDS: readonly RoundKind[] = ['openpardy', 'doubleOpenpardy', 'finalOpenpardy']

/**
 * The `round` values in board files and saves. A contract shared with Macpardy: never rename.
 */
export const ROUND_WIRE = {
  openpardy: 'macpardy',
  doubleOpenpardy: 'doubleMacpardy',
  finalOpenpardy: 'finalMacpardy',
} as const satisfies Record<RoundKind, string>

export type RoundWireValue = (typeof ROUND_WIRE)[RoundKind]

export function roundFromWire(value: string): RoundKind | undefined {
  return ROUND_KINDS.find((kind) => ROUND_WIRE[kind] === value)
}

/** The round's name on screen ("Double Openpardy"). */
export const ROUND_DISPLAY_NAME_KEY = {
  openpardy: 'round.openpardy',
  doubleOpenpardy: 'round.double_openpardy',
  finalOpenpardy: 'round.final_openpardy',
} as const satisfies Record<RoundKind, TranslationKey>

/** "R1", "R2" or "Final". */
export function describeRound(round: RoundKind): string {
  switch (round) {
    case 'openpardy':
      return 'R1'
    case 'doubleOpenpardy':
      return 'R2'
    case 'finalOpenpardy':
      return 'Final'
  }
}

export function roundLabel(round: RoundKind): LogDescribable {
  return { logDescription: describeRound(round) }
}
