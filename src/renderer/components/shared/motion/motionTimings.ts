// The Display's motion timings (Macpardy `MacpardyMotion`), in seconds unless named `Ms`.

/** Between one category title and the next in the board intro. */
export const CATEGORY_INTERVAL_MS = 800
/** After the last category title, before the clue tiles turn over. */
export const PAUSE_BEFORE_CLUES_MS = 600
/** After the tiles start turning, until the intro counts as finished. */
export const CLUES_SETTLE_MS = 1000
/** Each row of tiles starts this much after the one above. */
export const TILE_ROW_DELAY = 0.12
export const TILE_REVEAL_DURATION = 0.4
/** Category title: a bouncy 0.6 s spring (bounce 0.35). */
export const CATEGORY_APPEAR = { type: 'spring', duration: 0.6, bounce: 0.35 } as const
/** Phase fades. */
export const QUICK = { duration: 0.3, ease: 'easeInOut' } as const
/** A clue or answer turning to face the room. */
export const FLIP = { duration: 0.5, ease: 'easeOut', delay: 0.15 } as const
export const SCORE_PULSE = { duration: 0.2, ease: 'easeOut' } as const
/** How long a score stays gold (rise) or red (fall). */
export const SCORE_FLASH_MS = 700
export const DAILY_DOUBLE_FLASH = { duration: 1.2, ease: 'easeOut' } as const
