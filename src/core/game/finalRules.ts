// Who plays Final Openpardy and how much they can bet (Macpardy `GameState.isFinalEligible`,
// `maxFinalWager`). Pure, so the Control window shows the same limits the store enforces.
import type { Team } from '../model/team'

/** Teams with a score above zero play Final; the others are excluded and bet 0. */
export function isFinalEligible(team: Team): boolean {
  return team.score > 0
}

/** A team can bet anything from 0 to its score. */
export function maxFinalWager(team: Team): number {
  return Math.max(0, team.score)
}
