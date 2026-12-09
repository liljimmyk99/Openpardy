// Test doubles for the buzzer room (BuzzerCoreTests `RoomTestDoubles`). Used by tests only.

import type { LogEntry } from '../logging/logEntry'
import { createLogger, type Logger } from '../logging/logger'
import type { Clock } from '../util/clock'
import type { DisconnectReason } from './disconnectReason'
import type { ServerMessage } from './messages'
import type { BuzzerConnection } from './room/BuzzerConnection'

export interface SentMessage {
  readonly message: ServerMessage
  readonly closeAfterSending: boolean
}

let nextConnection = 0

/** A phone connection that records what the room sends it. */
export class FakeConnection implements BuzzerConnection {
  readonly id: string
  readonly sent: SentMessage[] = []
  isClosed = false
  closeReason: DisconnectReason | undefined

  constructor(
    readonly remoteKey = '192.168.1.10',
    readonly userAgent?: string,
  ) {
    const n = (nextConnection++).toString(16).padStart(12, '0').toUpperCase()
    this.id = `C0FFEE${n.slice(0, 2)}-0000-4000-8000-${n}`
  }

  get messages(): ServerMessage[] {
    return this.sent.map((entry) => entry.message)
  }

  get lastMessage(): ServerMessage | undefined {
    return this.sent.at(-1)?.message
  }

  send(message: ServerMessage, closeAfterSending = false): void {
    this.sent.push({ message, closeAfterSending })
    if (closeAfterSending) this.isClosed = true
  }

  close(reason: DisconnectReason): void {
    this.isClosed = true
    this.closeReason = reason
  }

  clear(): void {
    this.sent.length = 0
  }
}

/** A `buzzer` logger that keeps every line, for assertions. */
export function recordingLogger(clock: Clock): { logger: Logger; lines: LogEntry[] } {
  const lines: LogEntry[] = []
  const logger = createLogger('buzzer', {
    clock,
    sink: (entry) => {
      lines.push(entry)
    },
  })
  return { logger, lines }
}
