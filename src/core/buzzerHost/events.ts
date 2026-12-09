// Server → host messages (BuzzerHostProtocol `HostEvent`): the room opening, the same events
// the built-in room reports (`BuzzerRoomEvent`), errors and the heartbeat.

import { z } from 'zod'
import type { AnswerSubmission } from '../buzzer/finalAnswerBook'
import type { WagerSubmission } from '../buzzer/finalWagerBook'
import type { BuzzerRoomEvent } from '../buzzer/room/BuzzerRoomEvent'
import { lengthOf } from '../logging/verbose'
import { defined, envelope, intSchema, readEnvelope, teamIdSchema } from './wire'

/** The `roomOpened` payload. */
export interface RoomOpened {
  /** The Game PIN phones enter. */
  readonly code: string
  /** Send in `hello` to take the room back after a drop. Secret: never logged. */
  readonly resumeToken: string
  /** True when this connection took back an existing room; the app then resyncs. */
  readonly resumed: boolean
  /** Seconds the server keeps the room after the host drops (on the wire in seconds). */
  readonly gracePeriod: number
  /** The host protocol version the server speaks on this connection. */
  readonly hostProtocolVersion: number
  /** The server's public URL, if configured. Informational: the app uses the entered URL. */
  readonly publicURL?: string | undefined
}

export const HOST_ERROR_CODES = [
  /** The host token is missing or wrong. Fatal. */
  'badToken',
  /** Too many wrong tokens from this address; try again later. Fatal. */
  'rateLimited',
  /** The app's host protocol version isn't supported. Fatal. */
  'unsupportedVersion',
  /** The server already has its most rooms. Fatal. */
  'serverFull',
  /** The resume token doesn't name a room (wrong, or its grace period ran out). Fatal. */
  'roomNotFound',
  /** The first message wasn't `hello`, or `hello` came twice. Fatal. */
  'helloRequired',
  /** A message couldn't be decoded. Not fatal; the message is ignored. */
  'badMessage',
] as const

export type HostErrorCode = (typeof HOST_ERROR_CODES)[number]

/** Whether the server closes the connection after this error. */
export function isFatalHostError(code: HostErrorCode): boolean {
  return code !== 'badMessage'
}

/** The `error` payload. */
export interface HostError {
  readonly code: HostErrorCode
  /** Developer English, for logs. */
  readonly message: string
  /** For `unsupportedVersion`: the versions the server accepts. */
  readonly minimumVersion?: number | undefined
  readonly maximumVersion?: number | undefined
}

export type HostEvent =
  | { readonly type: 'roomOpened'; readonly opened: RoomOpened }
  /** The server closed the room (host sent `closeRoom`, or it is shutting down). */
  | { readonly type: 'roomClosed'; readonly reason: string }
  /** Something the app sent was refused. Fatal codes close the connection. */
  | { readonly type: 'error'; readonly error: HostError }
  /** The server's heartbeat; answer with `pong`. */
  | { readonly type: 'ping' }
  // Room events, as `BuzzerRoomEvent`.
  | { readonly type: 'claimedTeams'; readonly teamIds: ReadonlySet<string> }
  | { readonly type: 'firstBuzz'; readonly teamId: string | undefined }
  | { readonly type: 'wager'; readonly submission: WagerSubmission }
  | { readonly type: 'answer'; readonly submission: AnswerSubmission }
  | { readonly type: 'connectedCount'; readonly count: number }

/** The host message for a room event; undefined for events the host doesn't get. */
export function hostEventFromRoomEvent(event: BuzzerRoomEvent): HostEvent | undefined {
  switch (event.kind) {
    case 'claimedTeams':
      return { type: 'claimedTeams', teamIds: event.teamIds }
    case 'firstBuzz':
      return { type: 'firstBuzz', teamId: event.teamId }
    case 'wager':
      return { type: 'wager', submission: event.submission }
    case 'answer':
      return { type: 'answer', submission: event.submission }
    case 'connectedCount':
      return { type: 'connectedCount', count: event.count }
    case 'failed':
      return undefined
  }
}

/** The room event a message carries, for `BuzzerState`; undefined for the others. */
export function roomEventFromHostEvent(event: HostEvent): BuzzerRoomEvent | undefined {
  switch (event.type) {
    case 'claimedTeams':
      return { kind: 'claimedTeams', teamIds: event.teamIds }
    case 'firstBuzz':
      return { kind: 'firstBuzz', teamId: event.teamId }
    case 'wager':
      return { kind: 'wager', submission: event.submission }
    case 'answer':
      return { kind: 'answer', submission: event.submission }
    case 'connectedCount':
      return { kind: 'connectedCount', count: event.count }
    case 'roomOpened':
    case 'roomClosed':
    case 'error':
    case 'ping':
      return undefined
  }
}

/** JSON text ready to send (used by the fake server in tests). */
export function encodeHostEvent(event: HostEvent): string {
  switch (event.type) {
    case 'roomOpened':
      return envelope(
        'roomOpened',
        defined({
          code: event.opened.code,
          resumeToken: event.opened.resumeToken,
          resumed: event.opened.resumed,
          gracePeriod: event.opened.gracePeriod,
          hostProtocolVersion: event.opened.hostProtocolVersion,
          publicURL: event.opened.publicURL,
        }),
      )
    case 'roomClosed':
      return envelope('roomClosed', { reason: event.reason })
    case 'error':
      return envelope(
        'error',
        defined({
          code: event.error.code,
          message: event.error.message,
          minimumVersion: event.error.minimumVersion,
          maximumVersion: event.error.maximumVersion,
        }),
      )
    case 'ping':
      return envelope('ping')
    case 'claimedTeams':
      // Sorted so the same set always encodes the same way.
      return envelope('claimedTeams', { teamIDs: [...event.teamIds].sort() })
    case 'firstBuzz':
      return envelope('firstBuzz', defined({ teamID: event.teamId }))
    case 'wager':
      return envelope('wager', {
        teamID: event.submission.teamId,
        amount: event.submission.amount,
      })
    case 'answer':
      return envelope('answer', {
        teamID: event.submission.teamId,
        answer: event.submission.answer,
      })
    case 'connectedCount':
      return envelope('connectedCount', { count: event.count })
  }
}

const payloadSchemas = {
  roomOpened: z.object({
    code: z.string(),
    resumeToken: z.string(),
    resumed: z.boolean(),
    gracePeriod: z.number(),
    hostProtocolVersion: intSchema,
    publicURL: z.string().optional(),
  }),
  roomClosed: z.object({ reason: z.string() }),
  error: z.object({
    code: z.enum(HOST_ERROR_CODES),
    message: z.string(),
    minimumVersion: intSchema.optional(),
    maximumVersion: intSchema.optional(),
  }),
  claimedTeams: z.object({ teamIDs: z.array(teamIdSchema) }),
  firstBuzz: z.object({ teamID: teamIdSchema.optional() }),
  wager: z.object({ teamID: teamIdSchema, amount: intSchema }),
  answer: z.object({ teamID: teamIdSchema, answer: z.string() }),
  connectedCount: z.object({ count: intSchema }),
}

/** Reads a server message; undefined when it isn't one this build knows. */
export function decodeHostEvent(text: string): HostEvent | undefined {
  const message = readEnvelope(text)
  if (message === undefined) return undefined
  const { type, payload } = message
  const read = <T extends z.ZodType>(schema: T): z.output<T> | undefined => {
    const result = schema.safeParse(payload)
    return result.success ? result.data : undefined
  }
  switch (type) {
    case 'roomOpened': {
      const opened = read(payloadSchemas.roomOpened)
      return opened && { type, opened }
    }
    case 'roomClosed': {
      const body = read(payloadSchemas.roomClosed)
      return body && { type, reason: body.reason }
    }
    case 'error': {
      const error = read(payloadSchemas.error)
      return error && { type, error }
    }
    case 'ping':
      return { type }
    case 'claimedTeams': {
      const body = read(payloadSchemas.claimedTeams)
      return body && { type, teamIds: new Set(body.teamIDs) }
    }
    case 'firstBuzz': {
      // `payload` is left out when nobody is answering.
      if (payload === undefined) return { type, teamId: undefined }
      const body = read(payloadSchemas.firstBuzz)
      return body && { type, teamId: body.teamID }
    }
    case 'wager': {
      const body = read(payloadSchemas.wager)
      return body && { type, submission: { teamId: body.teamID, amount: body.amount } }
    }
    case 'answer': {
      const body = read(payloadSchemas.answer)
      return body && { type, submission: { teamId: body.teamID, answer: body.answer } }
    }
    case 'connectedCount': {
      const body = read(payloadSchemas.connectedCount)
      return body && { type, count: body.count }
    }
    default:
      return undefined
  }
}

/** A one-line form for logs, without answers or tokens. */
export function describeHostEvent(event: HostEvent): string {
  switch (event.type) {
    case 'roomOpened':
      return `roomOpened${event.opened.resumed ? ' (resumed)' : ''}`
    case 'roomClosed':
      return `roomClosed (${event.reason.slice(0, 64)})`
    case 'error':
      return `error ${event.error.code}`
    case 'claimedTeams':
      return `claimedTeams (${event.teamIds.size})`
    case 'firstBuzz':
      return event.teamId === undefined ? 'firstBuzz none' : 'firstBuzz'
    case 'answer':
      return `answer (${lengthOf(event.submission.answer)})`
    case 'connectedCount':
      return `connectedCount ${event.count}`
    default:
      return event.type
  }
}
