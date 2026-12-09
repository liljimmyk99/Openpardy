// Stands in for a self-hosted buzzer server on the host protocol, so `RemoteBackend` can be
// tested without a network (Macpardy `FakeHostServer`).

import {
  decodeHostCommand,
  type HostCommand,
  type HostHello,
} from '../../../core/buzzerHost/commands'
import { HOST_PROTOCOL_VERSION } from '../../../core/buzzerHost/constants'
import {
  encodeHostEvent,
  type HostErrorCode,
  type HostEvent,
} from '../../../core/buzzerHost/events'
import type { HostSocket } from '../HostSocket'

/** Runs `work` after the current task, as a message from the network would arrive. */
const later = (work: () => void): void => {
  setImmediate(work)
}

export class FakeHostServer {
  readonly token = 'test-host-token-0123456789'
  roomCode = 'ABC123'
  resumeToken = 'resume-1'
  /** Seconds, as on the wire. */
  gracePeriod = 30

  /** When false, `connect()` rejects. */
  reachable = true
  /** Fail this many `connect()` calls, then work again. */
  failingConnects = 0
  /** Answers every `hello` with this error. */
  helloError: HostErrorCode | undefined
  /** Whether a resume token still names a room. */
  roomExists = true

  readonly urls: string[] = []
  readonly hellos: HostHello[] = []
  commands: HostCommand[] = []
  readonly sockets: FakeHostSocket[] = []

  get currentSocket(): FakeHostSocket | undefined {
    return this.sockets.at(-1)
  }

  clearCommands(): void {
    this.commands = []
  }

  makeSocket = (url: string): FakeHostSocket => {
    this.urls.push(url)
    const socket = new FakeHostSocket(this)
    this.sockets.push(socket)
    return socket
  }

  /** Sends an event to the app, as the server would. */
  push(event: HostEvent): void {
    this.currentSocket?.deliver(event)
  }

  /** Cuts the connection without a close message, as a network drop does. */
  dropConnection(): void {
    this.currentSocket?.fail('network connection lost')
  }

  /** @internal */
  connect(): void {
    if (this.failingConnects > 0) {
      this.failingConnects -= 1
      throw new Error('cannot connect to host')
    }
    if (!this.reachable) throw new Error('cannot connect to host')
  }

  /** @internal */
  received(text: string, socket: FakeHostSocket): void {
    const command = decodeHostCommand(text)
    if (command === undefined) return
    if (command.type === 'hello') {
      this.hellos.push(command.hello)
      socket.deliver(this.#reply(command.hello))
    } else {
      this.commands.push(command)
    }
  }

  #reply(hello: HostHello): HostEvent {
    const error = (code: HostErrorCode): HostEvent => ({
      type: 'error',
      error: { code, message: 'test' },
    })
    if (this.helloError !== undefined) return error(this.helloError)
    if (hello.token !== this.token) return error('badToken')
    if (hello.resumeToken !== undefined && !this.roomExists) return error('roomNotFound')
    return {
      type: 'roomOpened',
      opened: {
        code: this.roomCode,
        resumeToken: this.resumeToken,
        resumed: hello.resumeToken !== undefined,
        gracePeriod: this.gracePeriod,
        hostProtocolVersion: HOST_PROTOCOL_VERSION,
      },
    }
  }
}

export class FakeHostSocket implements HostSocket {
  onMessage: ((text: string) => void) | undefined
  onClose: ((reason: string) => void) | undefined
  isClosed = false

  constructor(private readonly server: FakeHostServer) {}

  deliver(event: HostEvent): void {
    const text = encodeHostEvent(event)
    later(() => {
      if (!this.isClosed) this.onMessage?.(text)
    })
  }

  fail(reason: string): void {
    if (this.isClosed) return
    this.isClosed = true
    later(() => this.onClose?.(reason))
  }

  connect(): Promise<void> {
    try {
      this.server.connect()
      return Promise.resolve()
    } catch (error) {
      return Promise.reject(error instanceof Error ? error : new Error(String(error)))
    }
  }

  send(text: string): Promise<void> {
    if (this.isClosed) return Promise.reject(new Error('network connection lost'))
    this.server.received(text, this)
    return Promise.resolve()
  }

  close(): void {
    this.isClosed = true
  }
}
