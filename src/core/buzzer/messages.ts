// Phone protocol v10 (BuzzerCore `BuzzerMessage`). Wire contract shared with `buzzer.html`
// and the self-hosted server: server → phone messages are `{type, payload?}`; phone → server
// messages carry their fields at the top level next to `type`. Absent optional fields are
// left out, never `null`. Team ids are uppercase UUID strings.

import type { BuzzerPhoneState } from './engine'
import type { AnswerInfo, AnswerRejectReason } from './finalAnswerBook'
import type { WagerInfo, WagerRejectReason } from './finalWagerBook'
import { MAX_DEVICE_ID_LENGTH, PROTOCOL_VERSION } from './constants'
import { decodePhoneReport, type PhoneDisconnectReport } from './phoneReport'

/** A team as phones see it. */
export interface BuzzerTeam {
  readonly id: string
  readonly name: string
  /** Hex color, e.g. `#E63946`. */
  readonly color: string
  /** True while a phone holds the team; the phone disables its Join button. */
  readonly claimed: boolean
}

export type ClaimRejectReason = 'taken' | 'invalidTeam' | 'rateLimited'

export type JoinRejectReason =
  /** The Game PIN doesn't match this session (wrong, or from a finished game). */
  | 'invalidCode'
  /** Too many wrong PINs from this address. */
  | 'rateLimited'
  /** The page speaks a different protocol version. */
  | 'unsupportedVersion'
  /** A self-hosted server's room already has its most phones. */
  | 'roomFull'

/** Text sent as `reason`, for logs and older pages. */
export const JOIN_REJECT_MESSAGES: Readonly<Record<JoinRejectReason, string>> = {
  invalidCode: 'Invalid join code',
  rateLimited: 'Too many attempts. Try again shortly.',
  unsupportedVersion: 'Unsupported protocol version',
  roomFull: 'This game is full',
}

export interface ResponseTimerInfo {
  readonly teamId: string
  /** Seconds left when the message was sent. */
  readonly remaining: number
  /** The full response time, in seconds. */
  readonly total: number
}

/** Server → phone. */
export type ServerMessage =
  | { readonly type: 'joinAccepted'; readonly teams: readonly BuzzerTeam[] }
  | { readonly type: 'joinRejected'; readonly reason: JoinRejectReason }
  | { readonly type: 'sessionEnded' }
  | { readonly type: 'teams'; readonly teams: readonly BuzzerTeam[] }
  | { readonly type: 'claimAccepted'; readonly teamId: string }
  | { readonly type: 'claimRejected'; readonly reason: ClaimRejectReason }
  | { readonly type: 'removed' }
  | { readonly type: 'ping' }
  | { readonly type: 'state'; readonly phase: string }
  | { readonly type: 'buzzerState'; readonly state: BuzzerPhoneState }
  | { readonly type: 'wagerInfo'; readonly info: WagerInfo }
  | { readonly type: 'wagerRejected'; readonly reason: WagerRejectReason }
  | { readonly type: 'wagerLocked'; readonly wager: number }
  | { readonly type: 'wagerClosed' }
  | { readonly type: 'responseTimer'; readonly info: ResponseTimerInfo }
  | { readonly type: 'responseTimerStopped' }
  | { readonly type: 'answerInfo'; readonly info: AnswerInfo }
  | { readonly type: 'answerSaved'; readonly answer: string }
  | { readonly type: 'answerRejected'; readonly reason: AnswerRejectReason }
  | { readonly type: 'answerClosed' }

export type ServerMessageType = ServerMessage['type']

/** The wire object for a server message. */
export function serverMessageJson(message: ServerMessage): Record<string, unknown> {
  const withPayload = (payload: Record<string, unknown>): Record<string, unknown> => ({
    type: message.type,
    payload,
  })
  const teams = (list: readonly BuzzerTeam[]) =>
    list.map((team) => ({ id: team.id, name: team.name, color: team.color, claimed: team.claimed }))
  switch (message.type) {
    case 'joinAccepted':
      return withPayload({ teams: teams(message.teams), version: PROTOCOL_VERSION })
    case 'joinRejected':
      return withPayload({ reason: JOIN_REJECT_MESSAGES[message.reason], code: message.reason })
    case 'teams':
      return withPayload({ teams: teams(message.teams) })
    case 'claimAccepted':
      return withPayload({ teamID: message.teamId })
    case 'claimRejected':
    case 'wagerRejected':
    case 'answerRejected':
      return withPayload({ reason: message.reason })
    case 'state':
      return withPayload({ phase: message.phase })
    case 'buzzerState':
      return withPayload({ state: message.state })
    case 'wagerInfo':
      return withPayload({
        eligible: message.info.eligible,
        max: message.info.max,
        ...(message.info.wager === undefined ? {} : { wager: message.info.wager }),
      })
    case 'wagerLocked':
      return withPayload({ wager: message.wager })
    case 'responseTimer':
      return withPayload({
        teamID: message.info.teamId,
        // Tenths are plenty for a countdown the phone animates itself.
        remaining: roundHalfAwayFromZero(message.info.remaining * 10) / 10,
        total: message.info.total,
      })
    case 'answerInfo':
      return withPayload({
        open: message.info.open,
        maxLength: message.info.maxLength,
        ...(message.info.answer === undefined ? {} : { answer: message.info.answer }),
      })
    case 'answerSaved':
      return withPayload({ answer: message.answer })
    case 'sessionEnded':
    case 'removed':
    case 'ping':
    case 'wagerClosed':
    case 'responseTimerStopped':
    case 'answerClosed':
      return { type: message.type }
  }
}

/** JSON text ready to send. */
export function encodeServerMessage(message: ServerMessage): string {
  return JSON.stringify(serverMessageJson(message))
}

/** Swift's `.rounded()`: halves go away from zero. */
function roundHalfAwayFromZero(value: number): number {
  return Math.sign(value) * Math.round(Math.abs(value))
}

/** Phone → server. */
export type ClientMessage =
  /**
   * First message after the socket opens. `diag` reports how the previous connection ended;
   * `device` is a per-tab id so a phone that reconnects gets its team back.
   */
  | {
      readonly type: 'join'
      readonly code: string
      readonly version: number
      readonly diag?: PhoneDisconnectReport
      readonly device?: string
    }
  | { readonly type: 'claim'; readonly teamId: string }
  | { readonly type: 'pong' }
  | { readonly type: 'buzz' }
  | { readonly type: 'submitWager'; readonly amount: number }
  | { readonly type: 'submitAnswer'; readonly answer: string }
  /** Something that happened on the page, for the host's log. `at` is the page clock in ms. */
  | { readonly type: 'uiEvent'; readonly event: string; readonly at?: number }

export class ClientMessageError extends Error {
  override readonly name = 'ClientMessageError'
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Decodes a phone's JSON text. Throws `ClientMessageError` for anything malformed. */
export function decodeClientMessage(text: string): ClientMessage {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    throw new ClientMessageError('not JSON')
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new ClientMessageError('not an object')
  }
  const record = value as Record<string, unknown>
  const string = (key: string): string => {
    const field = record[key]
    if (typeof field !== 'string') throw new ClientMessageError(`missing ${key}`)
    return field
  }
  const integer = (key: string): number => {
    const field = record[key]
    if (typeof field !== 'number' || !Number.isSafeInteger(field)) {
      throw new ClientMessageError(`missing ${key}`)
    }
    return field
  }
  const type = string('type')
  switch (type) {
    case 'join': {
      const code = string('code')
      const version = integer('version')
      // Optional and best-effort: a malformed report or id never fails the join.
      const diag = decodePhoneReport(record['diag'])
      const device =
        typeof record['device'] === 'string' ? validDeviceId(record['device']) : undefined
      return {
        type,
        code,
        version,
        ...(diag === undefined ? {} : { diag }),
        ...(device === undefined ? {} : { device }),
      }
    }
    case 'claim': {
      const teamId = string('teamID')
      if (!UUID_PATTERN.test(teamId)) throw new ClientMessageError('bad teamID')
      return { type, teamId: teamId.toUpperCase() }
    }
    case 'pong':
    case 'buzz':
      return { type }
    case 'submitWager':
      return { type, amount: integer('amount') }
    case 'submitAnswer':
      return { type, answer: string('answer') }
    case 'uiEvent': {
      const event = string('event')
      const at = record['at']
      return typeof at === 'number' && Number.isFinite(at) ? { type, event, at } : { type, event }
    }
    default:
      throw new ClientMessageError(`unknown type ${type.slice(0, 32)}`)
  }
}

/** `id` if it's a usable device id: 1 to 64 ASCII letters, digits or dashes. */
export function validDeviceId(id: string): string | undefined {
  if (id.length < 1 || id.length > MAX_DEVICE_ID_LENGTH) return undefined
  return /^[A-Za-z0-9-]+$/.test(id) ? id : undefined
}

/** Page-only events phones report for the log (v10). */
export const PHONE_UI_EVENTS = {
  pageVisible: 'page visible',
  pageHidden: 'page hidden',
  disabledBuzzerTap: 'tapped the buzzer while it was disabled',
  teamPickerOpened: 'team picker opened',
  pinSubmitted: 'Game PIN submitted',
  pinRejected: 'Game PIN rejected',
  reconnecting: 'reconnect attempt',
} as const

export type PhoneUIEvent = keyof typeof PHONE_UI_EVENTS

/** The log text for a known page event, or undefined for an unknown one. */
export function phoneUIEventDescription(event: string): string | undefined {
  return Object.hasOwn(PHONE_UI_EVENTS, event) ? PHONE_UI_EVENTS[event as PhoneUIEvent] : undefined
}
