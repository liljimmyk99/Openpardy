// WsHostSocket against a real `ws` server on 127.0.0.1.
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it } from 'vitest'
import { WebSocketServer, type WebSocket } from 'ws'
import { WsHostSocket } from './HostSocket'

let http: Server | undefined
let wss: WebSocketServer | undefined
const sockets: WsHostSocket[] = []

afterEach(async () => {
  for (const socket of sockets.splice(0)) socket.close()
  for (const client of wss?.clients ?? []) client.terminate()
  wss?.close()
  await new Promise<void>((resolve) => {
    if (http === undefined) resolve()
    else
      http.close(() => {
        resolve()
      })
  })
  http = undefined
  wss = undefined
})

/** A server on `/host` that hands each new connection to `onConnection`. */
async function startServer(onConnection: (socket: WebSocket) => void): Promise<number> {
  const server = createServer((_request, response) => {
    response.writeHead(401)
    response.end()
  })
  const sockets = new WebSocketServer({ noServer: true })
  server.on('upgrade', (request, socket, head) => {
    if (request.url !== '/host') {
      socket.destroy()
      return
    }
    sockets.handleUpgrade(request, socket, head, onConnection)
  })
  http = server
  wss = sockets
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  return (server.address() as AddressInfo).port
}

function socketTo(url: string): WsHostSocket {
  const socket = new WsHostSocket(url)
  sockets.push(socket)
  return socket
}

describe('WsHostSocket', () => {
  it('exchanges text messages with the server', async () => {
    const port = await startServer((client) => {
      client.on('message', (data: Buffer) => {
        client.send(`echo ${data.toString('utf8')}`)
      })
    })
    const socket = socketTo(`ws://127.0.0.1:${port}/host`)
    const received = new Promise<string>((resolve) => {
      socket.onMessage = resolve
    })
    await socket.connect()
    await socket.send('hello')
    expect(await received).toBe('echo hello')
  })

  it('reports a connection the server drops', async () => {
    let serverSide: WebSocket | undefined
    const port = await startServer((client) => {
      serverSide = client
    })
    const socket = socketTo(`ws://127.0.0.1:${port}/host`)
    const closed = new Promise<string>((resolve) => {
      socket.onClose = resolve
    })
    await socket.connect()
    await expect.poll(() => serverSide).toBeDefined()
    serverSide?.terminate()
    expect(await closed).not.toBe('')
    await expect(socket.send('late')).rejects.toThrow()
  })

  it('does not report a close the app asked for', async () => {
    const port = await startServer(() => undefined)
    const socket = socketTo(`ws://127.0.0.1:${port}/host`)
    let reported = false
    socket.onClose = () => {
      reported = true
    }
    await socket.connect()
    socket.close()
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(reported).toBe(false)
  })

  it('rejects when the server refuses the upgrade or is not there', async () => {
    const port = await startServer(() => undefined)
    await expect(socketTo(`ws://127.0.0.1:${port}/elsewhere`).connect()).rejects.toThrow()
    await expect(socketTo(`ws://127.0.0.1:1/host`).connect()).rejects.toThrow()
  })
})
