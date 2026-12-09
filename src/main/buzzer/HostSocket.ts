// The WebSocket `RemoteBackend` talks to a self-hosted server through (Macpardy `HostSocket`),
// behind an interface so tests can stand in for the server.

import WebSocket from 'ws'
import { HELLO_TIMEOUT_MS, MAX_HOST_MESSAGE_BYTES } from '../../core/buzzerHost/constants'
import { describeNodeError } from './disconnectReasonNode'

export interface HostSocket {
  /** Called with each text message. Set it before `connect()`. */
  onMessage: ((text: string) => void) | undefined
  /** Called once when the connection ends by itself (not after `close()`), with a reason. */
  onClose: ((reason: string) => void) | undefined
  /** Opens the connection. Rejects when the server can't be reached. */
  connect(): Promise<void>
  /** Sends a text message. Rejects when the connection is closed. */
  send(text: string): Promise<void>
  /** Closes the connection; `onClose` is not called. */
  close(): void
}

/** Makes a socket for a `wss://…/host` URL. */
export type HostSocketFactory = (url: string) => HostSocket

/** A `ws` client. Follows no redirects; messages over 1 MiB close the connection. */
export class WsHostSocket implements HostSocket {
  onMessage: ((text: string) => void) | undefined
  onClose: ((reason: string) => void) | undefined
  #socket: WebSocket | undefined
  #closedByApp = false

  constructor(private readonly url: string) {}

  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      const socket = new WebSocket(this.url, {
        maxPayload: MAX_HOST_MESSAGE_BYTES,
        handshakeTimeout: HELLO_TIMEOUT_MS,
        followRedirects: false,
        perMessageDeflate: false,
      })
      this.#socket = socket
      let opened = false
      let lastError: string | undefined
      socket.on('open', () => {
        opened = true
        resolve()
      })
      socket.on('message', (data, isBinary) => {
        if (isBinary) return
        const text = Array.isArray(data)
          ? Buffer.concat(data).toString('utf8')
          : Buffer.from(data as ArrayBuffer).toString('utf8')
        this.onMessage?.(text)
      })
      socket.on('error', (error) => {
        lastError = describeNodeError(error)
      })
      socket.on('unexpected-response', (_request, response) => {
        lastError = `the server answered HTTP ${response.statusCode ?? '?'}`
        socket.terminate()
      })
      socket.on('close', (code) => {
        const reason = lastError ?? `connection closed (code ${code})`
        if (!opened) {
          reject(new Error(reason))
          return
        }
        if (!this.#closedByApp) this.onClose?.(reason)
      })
    })
  }

  send(text: string): Promise<void> {
    const socket = this.#socket
    if (socket?.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error('not connected'))
    }
    return new Promise((resolve, reject) => {
      socket.send(text, (error) => {
        if (error) reject(error)
        else resolve()
      })
    })
  }

  close(): void {
    if (this.#closedByApp) return
    this.#closedByApp = true
    const socket = this.#socket
    if (socket === undefined) return
    if (socket.readyState === WebSocket.CONNECTING) {
      socket.terminate()
      return
    }
    socket.close(1001)
    // Don't wait out a server that never answers the close handshake.
    const timer = setTimeout(() => {
      socket.terminate()
    }, 1_000)
    socket.once('close', () => {
      clearTimeout(timer)
    })
  }
}
