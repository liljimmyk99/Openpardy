// Why a phone's connection ended, for the log (BuzzerCore `DisconnectReason`).

import type { LogLevel } from '../logging/logEntry'
import { describeCloseCode } from './closeCode'
import { MAX_PHONE_MESSAGE_BYTES } from './constants'
import { formatSeconds } from './logDuration'
import type { JoinRejectReason } from './messages'

export type DisconnectReason =
  /** The phone sent a WebSocket close frame, with its status code if it had one. */
  | { readonly kind: 'phoneClosed'; readonly code?: number }
  /** The TCP connection ended without a WebSocket close frame. */
  | { readonly kind: 'connectionEnded' }
  /** The transport reported an error, already described. */
  | { readonly kind: 'networkError'; readonly detail: string }
  /** No pong within the heartbeat TTL. */
  | { readonly kind: 'heartbeatTimeout'; readonly sinceLastPongMs: number }
  /** The socket connected but never sent a valid `join`. */
  | { readonly kind: 'neverJoined'; readonly afterMs: number }
  | { readonly kind: 'invalidFrame' }
  | { readonly kind: 'oversizedMessage' }
  | { readonly kind: 'joinRejected'; readonly reason: JoinRejectReason }
  | { readonly kind: 'removedByHost' }
  /** The server stopped (game completed, resumed or left). */
  | { readonly kind: 'serverStopped' }
  /** The same phone rejoined on a new connection and took its team back. */
  | { readonly kind: 'replacedByNewConnection' }
  /** A self-hosted server already had its most connections waiting to join. */
  | { readonly kind: 'serverBusy' }

export function describeDisconnect(reason: DisconnectReason): string {
  switch (reason.kind) {
    case 'phoneClosed':
      return `phone closed the connection (${describeCloseCode(reason.code)})`
    case 'connectionEnded':
      return 'the connection ended without a WebSocket close (phone browser or network dropped it)'
    case 'networkError':
      return `network error: ${reason.detail}`
    case 'heartbeatTimeout':
      return `no pong for ${formatSeconds(reason.sinceLastPongMs)} (heartbeat timeout; phone locked, in the background, or off Wi-Fi)`
    case 'neverJoined':
      return `never sent a join within ${formatSeconds(reason.afterMs)}`
    case 'invalidFrame':
      return 'sent an invalid WebSocket frame'
    case 'oversizedMessage':
      return `sent a message larger than ${MAX_PHONE_MESSAGE_BYTES / 1024} KB`
    case 'joinRejected':
      return `join rejected (${reason.reason})`
    case 'removedByHost':
      return 'removed by the host'
    case 'serverStopped':
      return 'the buzzer server stopped'
    case 'serverBusy':
      return 'the server has too many connections waiting to join'
    case 'replacedByNewConnection':
      return 'the same phone reconnected and took its team back'
  }
}

/** Expected endings are `info`; ones that point at a problem are `warning`. */
export function disconnectLogLevel(reason: DisconnectReason): LogLevel {
  switch (reason.kind) {
    case 'removedByHost':
    case 'serverStopped':
    case 'joinRejected':
    case 'replacedByNewConnection':
      return 'info'
    case 'phoneClosed':
      return reason.code === 1000 || reason.code === 1001 ? 'info' : 'warning'
    default:
      return 'warning'
  }
}
