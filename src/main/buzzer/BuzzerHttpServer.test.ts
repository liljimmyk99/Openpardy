// Port of Macpardy's BuzzerServerTests (the real-transport cases) against real sockets on
// 127.0.0.1. The frame and handshake cases aren't ported: `ws` does the framing.

import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import WebSocket from 'ws'
import { PROTOCOL_VERSION } from '../../core/buzzer/constants'
import { BuzzerRoom } from '../../core/buzzer/room/BuzzerRoom'
import type { BuzzerRoomEvent } from '../../core/buzzer/room/BuzzerRoomEvent'
import { AppLogger } from '../logging/AppLogger'
import { systemClock } from '../util/systemClock'
import { systemScheduler } from '../util/systemScheduler'
import { BuzzerHttpServer } from './BuzzerHttpServer'

const pagePath = join(import.meta.dirname, '..', '..', '..', 'resources', 'buzzer', 'buzzer.html')

const running: BuzzerHttpServer[] = []
const sockets: WebSocket[] = []

afterEach(async () => {
  for (const socket of sockets.splice(0)) socket.terminate()
  for (const server of running.splice(0)) await server.stop()
})

function makeRoom(joinCode: string): BuzzerRoom {
  return new BuzzerRoom({
    joinCode,
    logger: AppLogger.buzzer,
    clock: systemClock,
    scheduler: systemScheduler,
    randomIndex: () => 0,
  })
}

async function startServer(
  room: BuzzerRoom,
  options: { keepAwake?: () => () => void } = {},
): Promise<{ server: BuzzerHttpServer; port: number }> {
  const server = new BuzzerHttpServer({ room, port: 0, pagePath, host: '127.0.0.1', ...options })
  const port = await server.start()
  running.push(server)
  return { server, port }
}

/** Opens a socket and collects its JSON messages, skipping heartbeat pings. */
async function openSocket(port: number, path = '/ws') {
  const socket = new WebSocket(`ws://127.0.0.1:${port}${path}`)
  sockets.push(socket)
  const messages: Record<string, unknown>[] = []
  const waiters: (() => void)[] = []
  socket.on('message', (data: Buffer) => {
    const json = JSON.parse(data.toString('utf8')) as Record<string, unknown>
    if (json['type'] === 'ping') return
    messages.push(json)
    for (const wake of waiters.splice(0)) wake()
  })
  const closed = new Promise<number>((resolve) => {
    socket.on('close', (code) => {
      resolve(code)
    })
  })
  await new Promise<void>((resolve, reject) => {
    socket.once('open', () => {
      resolve()
    })
    socket.once('error', reject)
  })
  const next = async (): Promise<Record<string, unknown>> => {
    const deadline = Date.now() + 3000
    while (messages.length === 0) {
      if (Date.now() > deadline) throw new Error('Timed out waiting for a message')
      await new Promise<void>((resolve) => {
        waiters.push(resolve)
        setTimeout(resolve, 100)
      })
    }
    return messages.shift() ?? {}
  }
  return { socket, next, closed }
}

describe('BuzzerHttpServer', () => {
  it('serves the buzzer page and 404s everything else', async () => {
    const { port } = await startServer(makeRoom('PAGE01'))
    const page = await fetch(`http://127.0.0.1:${port}/`)
    const missing = await fetch(`http://127.0.0.1:${port}/nope`)
    expect(page.status).toBe(200)
    expect(page.headers.get('content-type')).toBe('text/html; charset=utf-8')
    expect(await page.text()).toContain('<html')
    expect(missing.status).toBe(404)
    await missing.text()
  })

  it('refuses WebSocket upgrades on other paths', async () => {
    const { port } = await startServer(makeRoom('PATH01'))
    await expect(openSocket(port, '/other')).rejects.toThrow()
  })

  it('lets a phone join and tells it when the server stops', async () => {
    const room = makeRoom('JOIN42')
    const events: BuzzerRoomEvent[] = []
    room.onEvent((event) => events.push(event))
    const { server, port } = await startServer(room)
    const phone = await openSocket(port)
    phone.socket.send(
      JSON.stringify({ type: 'join', code: 'JOIN42', version: PROTOCOL_VERSION, device: 'test' }),
    )
    expect((await phone.next())['type']).toBe('joinAccepted')

    // A WebSocket ping frame gets a pong back.
    await new Promise<void>((resolve) => {
      phone.socket.once('pong', () => {
        resolve()
      })
      phone.socket.ping()
    })

    await server.stop()
    expect((await phone.next())['type']).toBe('sessionEnded')
    await phone.closed
    expect(events).toContainEqual({ kind: 'connectedCount', count: 1 })
  })

  it('rejects a wrong PIN over the wire', async () => {
    const { port } = await startServer(makeRoom('RIGHT1'))
    const phone = await openSocket(port)
    phone.socket.send(JSON.stringify({ type: 'join', code: 'WRONG1', version: PROTOCOL_VERSION }))
    const rejected = await phone.next()
    expect(rejected['type']).toBe('joinRejected')
    expect(rejected['payload']).toMatchObject({ code: 'invalidCode' })
    await phone.closed
  })

  it('closes a phone that sends more than 64 KB', async () => {
    const room = makeRoom('BIG001')
    const { port } = await startServer(room)
    const phone = await openSocket(port)
    phone.socket.send('x'.repeat(70_000))
    expect(await phone.closed).toBe(1009)
  })

  it('keeps the computer awake only while running', async () => {
    let awake = 0
    const keepAwake = () => {
      awake += 1
      return () => {
        awake -= 1
      }
    }
    const { server } = await startServer(makeRoom('WAKE01'), { keepAwake })
    expect(awake).toBe(1)
    await server.stop()
    expect(awake).toBe(0)
  })

  it('rejects when the port is taken', async () => {
    const { port } = await startServer(makeRoom('FIRST1'))
    const second = new BuzzerHttpServer({
      room: makeRoom('SECND1'),
      port,
      pagePath,
      host: '127.0.0.1',
    })
    await expect(second.start()).rejects.toMatchObject({ code: 'EADDRINUSE' })
  })
})
