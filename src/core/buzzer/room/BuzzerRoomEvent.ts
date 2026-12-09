import type { AnswerSubmission } from '../finalAnswerBook'
import type { WagerSubmission } from '../finalWagerBook'

/**
 * What a room tells its host, in order (BuzzerCore `BuzzerRoomEvent`). The app turns these
 * into `BuzzerState`; a self-hosted server forwards them over the host protocol.
 */
export type BuzzerRoomEvent =
  /** The teams a phone holds now. Sent whenever claims or teams change. */
  | { readonly kind: 'claimedTeams'; readonly teamIds: ReadonlySet<string> }
  /** The team answering after a buzz, or undefined when none is. */
  | { readonly kind: 'firstBuzz'; readonly teamId: string | undefined }
  /** A phone submitted a valid Final wager. */
  | { readonly kind: 'wager'; readonly submission: WagerSubmission }
  /** A phone saved a Final answer. */
  | { readonly kind: 'answer'; readonly submission: AnswerSubmission }
  /** How many phones have joined with the Game PIN. */
  | { readonly kind: 'connectedCount'; readonly count: number }
  /** The transport failed after it started; phones can no longer connect. */
  | { readonly kind: 'failed'; readonly description: string }
