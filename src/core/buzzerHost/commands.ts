// Host → server messages (BuzzerHostProtocol `HostCommand`). After `hello`, the app sends the
// same game changes `BuzzerBackend` forwards to the built-in room.

import { z } from 'zod'
import type { BuzzerMode } from '../buzzer/engine'
import type { FinalAnswerWindow } from '../buzzer/finalAnswerBook'
import type { BuzzerTeam } from '../buzzer/messages'
import { HOST_PROTOCOL_VERSION } from './constants'
import {
  answerWindowSchema,
  buzzerModeSchema,
  defined,
  envelope,
  intSchema,
  readEnvelope,
  teamIdSchema,
  teamMapSchema,
} from './wire'

/** The `hello` payload. */
export interface HostHello {
  /** The host token configured on the server. Never logged. */
  readonly token: string
  /** The host protocol version the app speaks. */
  readonly version: number
  /** From an earlier `roomOpened`, to take that room back after a drop. Never logged. */
  readonly resumeToken?: string | undefined
  /** The app's name and version, for the server's log. */
  readonly client?: string | undefined
}

export type HostCommand =
  /** First message on a connection: authenticates and opens a room, or takes one back. */
  | { readonly type: 'hello'; readonly hello: HostHello }
  /** Answer to the server's `ping`. */
  | { readonly type: 'pong' }
  /** Ends the room: phones get `sessionEnded` and the server forgets it. */
  | { readonly type: 'closeRoom' }
  | { readonly type: 'updateTeams'; readonly teams: readonly BuzzerTeam[] }
  | { readonly type: 'updateScores'; readonly scores: Readonly<Record<string, number>> }
  | { readonly type: 'setBuzzerMode'; readonly mode: BuzzerMode }
  | { readonly type: 'markWrong'; readonly teamId: string }
  | { readonly type: 'markCorrect' }
  | {
      readonly type: 'setResponseTimer'
      readonly teamId: string | undefined
      /** Seconds, as on the wire. */
      readonly seconds: number
    }
  | {
      readonly type: 'openWagering'
      readonly limits: Readonly<Record<string, number>>
      readonly wagers: Readonly<Record<string, number>>
    }
  | { readonly type: 'closeWagering' }
  | { readonly type: 'setWager'; readonly teamId: string; readonly amount: number | undefined }
  | {
      readonly type: 'setAnswering'
      readonly window: FinalAnswerWindow
      readonly answers: Readonly<Record<string, string>>
    }
  | { readonly type: 'removePhone'; readonly teamId: string }
  | { readonly type: 'broadcastPhase'; readonly phase: string }

/** A `hello` for this build's protocol version. */
export function makeHello(
  token: string,
  options: { readonly resumeToken?: string | undefined; readonly client?: string | undefined } = {},
): HostCommand {
  return {
    type: 'hello',
    hello: {
      token,
      version: HOST_PROTOCOL_VERSION,
      resumeToken: options.resumeToken,
      client: options.client,
    },
  }
}

/** JSON text ready to send. */
export function encodeHostCommand(command: HostCommand): string {
  switch (command.type) {
    case 'hello':
      return envelope(
        'hello',
        defined({
          token: command.hello.token,
          version: command.hello.version,
          resumeToken: command.hello.resumeToken,
          client: command.hello.client,
        }),
      )
    case 'pong':
    case 'closeRoom':
    case 'markCorrect':
    case 'closeWagering':
      return envelope(command.type)
    case 'updateTeams':
      return envelope('updateTeams', {
        teams: command.teams.map((team) => ({
          id: team.id,
          name: team.name,
          color: team.color,
          claimed: team.claimed,
        })),
      })
    case 'updateScores':
      return envelope('updateScores', { scores: command.scores })
    case 'setBuzzerMode':
      return envelope('setBuzzerMode', { mode: command.mode })
    case 'markWrong':
    case 'removePhone':
      return envelope(command.type, { teamID: command.teamId })
    case 'setResponseTimer':
      return envelope(
        'setResponseTimer',
        defined({ teamID: command.teamId, seconds: command.seconds }),
      )
    case 'openWagering':
      return envelope('openWagering', { limits: command.limits, wagers: command.wagers })
    case 'setWager':
      return envelope('setWager', defined({ teamID: command.teamId, amount: command.amount }))
    case 'setAnswering':
      return envelope('setAnswering', { window: command.window, answers: command.answers })
    case 'broadcastPhase':
      return envelope('broadcastPhase', { phase: command.phase })
  }
}

const teamSchema = z.object({
  id: teamIdSchema,
  name: z.string(),
  color: z.string(),
  claimed: z.boolean(),
})

const payloadSchemas = {
  hello: z.object({
    token: z.string(),
    version: intSchema,
    resumeToken: z.string().optional(),
    client: z.string().optional(),
  }),
  updateTeams: z.object({ teams: z.array(teamSchema) }),
  updateScores: z.object({ scores: teamMapSchema(intSchema) }),
  setBuzzerMode: z.object({ mode: buzzerModeSchema }),
  team: z.object({ teamID: teamIdSchema }),
  setResponseTimer: z.object({ teamID: teamIdSchema.optional(), seconds: z.number() }),
  openWagering: z.object({ limits: teamMapSchema(intSchema), wagers: teamMapSchema(intSchema) }),
  setWager: z.object({ teamID: teamIdSchema, amount: intSchema.optional() }),
  setAnswering: z.object({ window: answerWindowSchema, answers: teamMapSchema(z.string()) }),
  broadcastPhase: z.object({ phase: z.string() }),
}

/**
 * Reads a host command; undefined when it isn't one. The app never receives commands: this
 * is for the fake server in tests and for checking the wire shape both ways.
 */
export function decodeHostCommand(text: string): HostCommand | undefined {
  const message = readEnvelope(text)
  if (message === undefined) return undefined
  const { type, payload } = message
  const read = <T extends z.ZodType>(schema: T): z.output<T> | undefined => {
    const result = schema.safeParse(payload)
    return result.success ? result.data : undefined
  }
  switch (type) {
    case 'hello': {
      const hello = read(payloadSchemas.hello)
      return hello && { type, hello }
    }
    case 'pong':
    case 'closeRoom':
    case 'markCorrect':
    case 'closeWagering':
      return { type }
    case 'updateTeams': {
      const body = read(payloadSchemas.updateTeams)
      return body && { type, teams: body.teams }
    }
    case 'updateScores': {
      const body = read(payloadSchemas.updateScores)
      return body && { type, scores: body.scores }
    }
    case 'setBuzzerMode': {
      const body = read(payloadSchemas.setBuzzerMode)
      return body && { type, mode: body.mode }
    }
    case 'markWrong':
    case 'removePhone': {
      const body = read(payloadSchemas.team)
      return body && { type, teamId: body.teamID }
    }
    case 'setResponseTimer': {
      const body = read(payloadSchemas.setResponseTimer)
      return body && { type, teamId: body.teamID, seconds: body.seconds }
    }
    case 'openWagering': {
      const body = read(payloadSchemas.openWagering)
      return body && { type, limits: body.limits, wagers: body.wagers }
    }
    case 'setWager': {
      const body = read(payloadSchemas.setWager)
      return body && { type, teamId: body.teamID, amount: body.amount }
    }
    case 'setAnswering': {
      const body = read(payloadSchemas.setAnswering)
      return body && { type, window: body.window, answers: body.answers }
    }
    case 'broadcastPhase': {
      const body = read(payloadSchemas.broadcastPhase)
      return body && { type, phase: body.phase }
    }
    default:
      return undefined
  }
}

/** A one-line form for logs: the message type and sizes, never the host token or answers. */
export function describeHostCommand(command: HostCommand): string {
  switch (command.type) {
    case 'hello':
      return `hello v${command.hello.version}${command.hello.resumeToken === undefined ? '' : ' (resume)'}`
    case 'updateTeams':
      return `updateTeams (${command.teams.length})`
    case 'updateScores':
      return `updateScores (${Object.keys(command.scores).length})`
    case 'setBuzzerMode':
      return `setBuzzerMode ${command.mode}`
    case 'setResponseTimer':
      return command.teamId === undefined ? 'setResponseTimer stop' : 'setResponseTimer start'
    case 'openWagering':
      return `openWagering (${Object.keys(command.limits).length})`
    case 'setAnswering':
      return `setAnswering ${command.window} (${Object.keys(command.answers).length} answers)`
    case 'broadcastPhase':
      return `broadcastPhase '${command.phase.slice(0, 32)}'`
    default:
      return command.type
  }
}
