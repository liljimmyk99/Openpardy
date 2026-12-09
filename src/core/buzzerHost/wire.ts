// Shared encoding for the host protocol (BuzzerHostProtocol `HostWire`). Messages are
// `{ "type": "…", "payload": { … } }` with `payload` left out when empty; maps keyed by team are
// JSON objects keyed by the team's UUID string. Team ids are uppercase, as Swift writes them.

import { z } from 'zod'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** A team UUID, read in any case and kept uppercase. */
export const teamIdSchema = z
  .string()
  .regex(UUID_PATTERN)
  .transform((id) => id.toUpperCase())

/** A whole number, as Swift's `Int` decodes it. */
export const intSchema = z.number().int().refine(Number.isSafeInteger)

/** A JSON object keyed by team UUID. Any other key fails, as in Swift. */
export function teamMapSchema<T extends z.ZodType>(value: T) {
  return z.record(z.string(), value).transform((map, context) => {
    const result: Record<string, z.output<T>> = {}
    for (const [key, entry] of Object.entries(map)) {
      if (!UUID_PATTERN.test(key)) {
        context.addIssue({ code: 'custom', message: 'Map key is not a team UUID' })
        return z.NEVER
      }
      result[key.toUpperCase()] = entry
    }
    return result
  })
}

export const buzzerModeSchema = z.enum(['disabled', 'unavailable', 'armed'])
export const answerWindowSchema = z.enum(['closed', 'open', 'locked'])

/** `{type}` or `{type, payload}`, ready to send. */
export function envelope(type: string, payload?: Record<string, unknown>): string {
  return JSON.stringify(payload === undefined ? { type } : { type, payload })
}

/** Reads `{type, payload?}`; undefined when the text isn't that shape. */
export function readEnvelope(
  text: string,
): { readonly type: string; readonly payload: unknown } | undefined {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return undefined
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined
  const record = value as Record<string, unknown>
  const type = record['type']
  if (typeof type !== 'string') return undefined
  return { type, payload: record['payload'] }
}

/** Leaves out undefined values, so optional fields are absent rather than `null`. */
export function defined(fields: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined))
}
