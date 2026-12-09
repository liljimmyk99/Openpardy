// The built-in server's transport (Macpardy `BuzzerServer`): `node:http` serves the phone page
// and `ws` runs the WebSocket on `/ws`. Nothing else is served. The room holds every rule; this
// only moves bytes, logs requests and keeps the computer awake while phones may connect.

import { readFile } from 'node:fs/promises'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { Duplex } from 'node:stream'
import { WebSocketServer } from 'ws'
import { MAX_PHONE_MESSAGE_BYTES } from '../../core/buzzer/constants'
import type { BuzzerRoom } from '../../core/buzzer/room/BuzzerRoom'
import { shortenUserAgent } from '../../core/buzzer/userAgent'
import { AppLogger } from '../logging/AppLogger'
import { SerialQueue } from '../util/SerialQueue'
import { describeNodeError, remoteKey } from './disconnectReasonNode'
import { WsPhoneConnection } from './WsPhoneConnection'

/** Keeps the computer from sleeping; returns the function that lets it sleep again. */
export type KeepAwake = () => () => void

/** Request headers larger than this are refused, as in Macpardy. */
const MAX_HEADER_BYTES = 16 * 1024
/** How long `stop()` waits for phones to read `sessionEnded` before cutting them off. */
const STOP_GRACE_MS = 1000

export interface BuzzerHttpServerOptions {
  readonly room: BuzzerRoom
  /** 0 picks a free port (tests). */
  readonly port: number
  readonly pagePath: string
  /** `0.0.0.0` in the app so phones on the network can connect; `127.0.0.1` in tests. */
  readonly host?: string
  readonly keepAwake?: KeepAwake
}

export class BuzzerHttpServer {
  readonly #queue = new SerialQueue()
  readonly #room: BuzzerRoom
  readonly #options: BuzzerHttpServerOptions
  #server: Server | undefined
  #sockets: WebSocketServer | undefined
  #allowSleep: (() => void) | undefined
  #page: Buffer | undefined

  constructor(options: BuzzerHttpServerOptions) {
    this.#room = options.room
    this.#options = options
  }

  /** Starts listening; resolves with the port. Rejects when the port can't be opened. */
  start(): Promise<number> {
    return this.#queue.run(async () => {
      if (this.#server) throw new Error('The buzzer server is already running.')
      try {
        this.#page = await readFile(this.#options.pagePath)
      } catch (error) {
        AppLogger.buzzer.error(
          `buzzer.html not found at ${this.#options.pagePath}: ${describeNodeError(error)}. Phones will get an error page`,
        )
      }
      const sockets = new WebSocketServer({ noServer: true, maxPayload: MAX_PHONE_MESSAGE_BYTES })
      const server = createServer({ maxHeaderSize: MAX_HEADER_BYTES }, (request, response) => {
        this.#handleRequest(request, response)
      })
      server.on('upgrade', (request: IncomingMessage, socket: Duplex, head: Buffer) => {
        this.#handleUpgrade(sockets, request, socket, head)
      })
      server.on('clientError', (error, socket) => {
        AppLogger.buzzer.debug(`Bad request from a phone: ${describeNodeError(error)}`)
        socket.destroy()
      })
      const port = await new Promise<number>((resolve, reject) => {
        const failed = (error: Error) => {
          reject(error)
        }
        server.once('error', failed)
        server.listen(this.#options.port, this.#options.host ?? '0.0.0.0', () => {
          server.off('error', failed)
          const address = server.address()
          resolve(typeof address === 'object' && address !== null ? address.port : 0)
        })
      })
      server.on('error', (error) => {
        const detail = describeNodeError(error)
        AppLogger.buzzer.error(`Listener on port ${port} failed: ${detail}`)
        this.#room.reportFailure(detail)
      })
      this.#server = server
      this.#sockets = sockets
      this.#allowSleep = this.#options.keepAwake?.()
      this.#room.start()
      AppLogger.buzzer.info(`Listener ready on port ${port}`)
      return port
    })
  }

  /** Ends the room (phones get `sessionEnded`), then closes every socket and the listener. */
  stop(): Promise<void> {
    return this.#queue.run(async () => {
      const server = this.#server
      const sockets = this.#sockets
      if (!server || !sockets) return
      this.#server = undefined
      this.#sockets = undefined
      const closed = this.#room.stop()
      await waitForClients(sockets)
      for (const client of sockets.clients) client.terminate()
      sockets.close()
      server.closeAllConnections()
      await new Promise<void>((resolve) => {
        server.close(() => {
          resolve()
        })
      })
      this.#allowSleep?.()
      this.#allowSleep = undefined
      AppLogger.buzzer.info(`Buzzer server stopped (${closed} connection(s) closed)`)
    })
  }

  #handleRequest(request: IncomingMessage, response: ServerResponse): void {
    const remote = remoteKey(request.socket.remoteAddress)
    const path = requestPath(request)
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      AppLogger.buzzer.warning(`Unrecognized request from ${remote}; closing`, { remote })
      request.socket.destroy()
      return
    }
    response.setHeader('Connection', 'close')
    response.setHeader('X-Content-Type-Options', 'nosniff')
    response.setHeader('Referrer-Policy', 'no-referrer')
    response.setHeader('Cache-Control', 'no-store')
    if (path !== '/' && path !== '/index.html') {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
      response.end('Not found')
      return
    }
    const browser = shortenUserAgent(request.headers['user-agent'])
    AppLogger.buzzer.info(`Page requested by ${remote} (${browser})`, { remote })
    if (this.#page === undefined) {
      response.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' })
      response.end('The buzzer page is missing from this copy of Openpardy.')
      return
    }
    response.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Length': this.#page.length,
    })
    response.end(request.method === 'HEAD' ? undefined : this.#page)
  }

  #handleUpgrade(
    sockets: WebSocketServer,
    request: IncomingMessage,
    socket: Duplex,
    head: Buffer,
  ): void {
    const remote = remoteKey(request.socket.remoteAddress)
    if (requestPath(request) !== '/ws' || this.#server === undefined) {
      AppLogger.buzzer.warning(`WebSocket upgrade from ${remote} refused: not /ws`, { remote })
      socket.destroy()
      return
    }
    sockets.handleUpgrade(request, socket, head, (ws) => {
      const connection = new WsPhoneConnection(ws, remote, request.headers['user-agent'])
      this.#room.connect(connection)
      if (this.#room.isConnected(connection.id)) connection.attach(this.#room)
    })
  }
}

function requestPath(request: IncomingMessage): string {
  try {
    return new URL(request.url ?? '/', 'http://buzzer.invalid').pathname
  } catch {
    return ''
  }
}

/** Resolves once every client has closed, or after the grace period. */
function waitForClients(sockets: WebSocketServer): Promise<void> {
  const open = [...sockets.clients]
  if (open.length === 0) return Promise.resolve()
  return new Promise((resolve) => {
    let remaining = open.length
    const timer = setTimeout(resolve, STOP_GRACE_MS)
    for (const client of open) {
      client.once('close', () => {
        remaining -= 1
        if (remaining === 0) {
          clearTimeout(timer)
          resolve()
        }
      })
    }
  })
}
