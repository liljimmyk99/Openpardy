// Versions, paths and timings of the host protocol (BuzzerHostProtocol `BuzzerHostConstants`):
// the channel between the app (the game's host) and a self-hosted buzzer server. It has its own
// version, separate from the phone protocol, because the app and the server ship separately.

/** The host protocol version this build speaks, sent in `hello`. v1: first version. */
export const HOST_PROTOCOL_VERSION = 1

/** The oldest host protocol version a server accepts. */
export const MINIMUM_HOST_PROTOCOL_VERSION = 1

/** Whether a host (or server) speaking `version` can be used. */
export function isSupportedHostVersion(version: number): boolean {
  return version >= MINIMUM_HOST_PROTOCOL_VERSION && version <= HOST_PROTOCOL_VERSION
}

/** WebSocket path the host connects to. */
export const HOST_PATH = '/host'

/** WebSocket path phones connect to (same as the built-in server). */
export const PHONE_PATH = '/ws'

/** Health check path: answers 200 while the server runs. */
export const HEALTH_PATH = '/healthz'

/** Time a new host connection has to send `hello` (and the app waits for `roomOpened`). */
export const HELLO_TIMEOUT_MS = 10_000

/** How often the server pings the host. */
export const HOST_PING_INTERVAL_MS = 5_000

/** Time without any message before a connection counts as dropped, even if it looks open. */
export const HOST_TTL_MS = 20_000

/** Allowed range for the server's reconnect grace period, and its default. */
export const GRACE_PERIOD_MIN_MS = 30_000
export const GRACE_PERIOD_MAX_MS = 60_000
export const DEFAULT_GRACE_PERIOD_MS = 45_000

/** Largest host message the server reads (1 MiB): `setAnswering` carries every Final answer. */
export const MAX_HOST_MESSAGE_BYTES = 1 << 20
