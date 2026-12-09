// One phone's WebSocket, as the room sees it (Macpardy `ClientSession`). `ws` does the framing,
// ping/pong frames and the payload cap; this class turns its events into room calls.

import { randomUUID } from 'node:crypto'
import WebSocket from 'ws'
import type { DisconnectReason } from '../../core/buzzer/disconnectReason'
import { encodeServerMessage, type ServerMessage } from '../../core/buzzer/messages'
import type { BuzzerConnection } from '../../core/buzzer/room/BuzzerConnection'
import type { BuzzerRoom } from '../../core/buzzer/room/BuzzerRoom'
import { AppLogger } from '../logging/AppLogger'
import { describeNodeError } from './disconnectReasonNode'

/** Close codes the server sends; phones only read the message before them. */
const CLOSE_NORMAL = 1000
const CLOSE_GOING_AWAY = 1001
const CLOSE_TOO_BIG = 1009

/** The close code for a reason the room ends a connection with. */
function closeCode(reason: DisconnectReason): number {
  switch (reason.kind) {
    case 'serverStopped':
      return CLOSE_GOING_AWAY
    case 'oversizedMessage':
      return CLOSE_TOO_BIG
    default:
      return CLOSE_NORMAL
  }
}

export class WsPhoneConnection implements BuzzerConnection {
  readonly id = randomUUID().toUpperCase()
  /** Set when the room or the server ended the connection, so the close isn't reported twice. */
  #endedByServer = false
  /** A transport problem seen before the close event (oversized message, socket error). */
  #pendingReason: DisconnectReason | undefined

  constructor(
    private readonly socket: WebSocket,
    readonly remoteKey: string,
    readonly userAgent: string | undefined,
  ) {}

  /** Connects the socket's events to `room`. Call once, right after `room.connect(this)`. */
  attach(room: BuzzerRoom): void {
    this.socket.on('message', (data, isBinary) => {
      if (isBinary) {
        AppLogger.buzzer.warning(`Ignored a binary message from ${this.remoteKey}`, {
          remote: this.remoteKey,
        })
        return
      }
      const text = Array.isArray(data)
        ? Buffer.concat(data).toString('utf8')
        : Buffer.from(data as ArrayBuffer).toString('utf8')
      room.receiveText(text, this.id)
    })
    this.socket.on('pong', () => {
      room.receivedPong(this.id)
    })
    this.socket.on('error', (error: Error & { code?: string }) => {
      this.#pendingReason =
        error.code === 'WS_ERR_UNSUPPORTED_MESSAGE_LENGTH'
          ? { kind: 'oversizedMessage' }
          : error.code?.startsWith('WS_ERR_') === true
            ? { kind: 'invalidFrame' }
            : { kind: 'networkError', detail: describeNodeError(error) }
    })
    this.socket.on('close', (code) => {
      if (this.#endedByServer) return
      const reason: DisconnectReason =
        this.#pendingReason ??
        // 1006: the socket dropped without a close frame. 1005: a close frame with no code.
        (code === 1006
          ? { kind: 'connectionEnded' }
          : code === 1005
            ? { kind: 'phoneClosed' }
            : { kind: 'phoneClosed', code })
      room.disconnect(this.id, reason)
    })
  }

  send(message: ServerMessage, closeAfterSending = false): void {
    if (this.socket.readyState !== WebSocket.OPEN) return
    this.socket.send(encodeServerMessage(message), (error) => {
      if (error) {
        AppLogger.buzzer.warning(
          `Couldn't send ${message.type} to ${this.remoteKey}: ${describeNodeError(error)}`,
          { remote: this.remoteKey },
        )
      }
    })
    if (closeAfterSending) {
      this.#endedByServer = true
      // `close` queues the close frame after the message, so the phone reads both.
      this.socket.close(CLOSE_NORMAL)
    }
  }

  close(reason: DisconnectReason): void {
    this.#endedByServer = true
    if (reason.kind === 'heartbeatTimeout' || reason.kind === 'networkError') {
      // The phone isn't answering: don't wait for its close frame.
      this.socket.terminate()
      return
    }
    if (this.socket.readyState === WebSocket.OPEN) this.socket.close(closeCode(reason))
    else this.socket.terminate()
  }
}
