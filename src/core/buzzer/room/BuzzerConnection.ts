import type { DisconnectReason } from '../disconnectReason'
import type { ServerMessage } from '../messages'

/**
 * One phone's connection, as the room sees it (BuzzerCore `BuzzerConnection`). The transport
 * implements it; the room never touches sockets or WebSocket frames.
 */
export interface BuzzerConnection {
  /** Unique for the connection's lifetime; its first 4 characters tell apart phones on one IP. */
  readonly id: string
  /** The phone's IP address, used to key rate limits and in log lines. */
  readonly remoteKey: string
  /** The browser's User-Agent from the WebSocket handshake, if it sent one. */
  readonly userAgent?: string | undefined
  /**
   * Sends one message. With `closeAfterSending`, the connection closes once the message has
   * gone out, so the phone sees it before the close.
   */
  send(message: ServerMessage, closeAfterSending?: boolean): void
  /** Closes the connection now. `reason` is why the room dropped it. */
  close(reason: DisconnectReason): void
}
