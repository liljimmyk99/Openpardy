/**
 * Makes new ids. Ids are UUIDs written in uppercase, as Swift writes them, so board files and
 * saves stay byte-compatible with Macpardy. Main passes one built on `crypto.randomUUID()`;
 * tests pass `sequentialIds()`.
 */
export type IdGenerator = () => string

/** Deterministic uppercase UUIDs: `00000000-0000-4000-8000-000000000001`, `…002`, … */
export function sequentialIds(prefix = '00000000'): IdGenerator {
  let next = 1
  return () => `${prefix}-0000-4000-8000-${(next++).toString(16).toUpperCase().padStart(12, '0')}`
}
