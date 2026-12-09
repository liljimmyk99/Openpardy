// Timings, limits and protocol versions of the buzzer (BuzzerCore `BuzzerConstants`).
// Durations are in milliseconds; Swift keeps them in seconds.

/** TCP port the built-in buzzer server listens on unless the host changes it in Settings. */
export const DEFAULT_BUZZER_PORT = 8472

/**
 * How long a joined phone can go without a pong before it is disconnected. Long on purpose:
 * a phone's browser stops answering while it's in the background or locked, and a short
 * Wi-Fi hiccup shouldn't cost a team its slot.
 */
export const HEARTBEAT_TTL_MS = 60_000

/** How long a socket gets to send a valid `join` before it is closed. */
export const JOIN_TTL_MS = 5_000

/** Longest `device` id accepted in a `join`. */
export const MAX_DEVICE_ID_LENGTH = 64

/** How often the server pings each joined phone. */
export const PING_INTERVAL_MS = 2_000

/** Phone protocol version sent in `joinAccepted`. */
export const PROTOCOL_VERSION = 10

/** Oldest page version still allowed to join (v9 pages only lack `uiEvent`). */
export const MINIMUM_PROTOCOL_VERSION = 9

/** Whether a page speaking `version` may join. */
export function isSupportedVersion(version: number): boolean {
  return version >= MINIMUM_PROTOCOL_VERSION && version <= PROTOCOL_VERSION
}

/** `uiEvent` messages one phone may send within `UI_EVENT_WINDOW_MS`; extras are dropped. */
export const MAX_UI_EVENTS = 30
export const UI_EVENT_WINDOW_MS = 10_000

/** Buzzes received within this long of the first one count as a tie. */
export const TIE_WINDOW_MS = 75

/** Wrong join codes allowed from one address within `CODE_ATTEMPT_WINDOW_MS`. */
export const MAX_CODE_ATTEMPTS = 5
export const CODE_ATTEMPT_WINDOW_MS = 60_000

/** Team claims allowed from one address within `CLAIM_ATTEMPT_WINDOW_MS`. */
export const MAX_CLAIM_ATTEMPTS = 10
export const CLAIM_ATTEMPT_WINDOW_MS = 10_000

/** How long an address stays blocked after going over an attempt limit. */
export const RATE_LIMIT_LOCKOUT_MS = 30_000

/** Largest WebSocket message accepted from a phone, in bytes. */
export const MAX_PHONE_MESSAGE_BYTES = 65_536
