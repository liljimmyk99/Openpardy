import { randomUUID } from 'node:crypto'
import type { IdGenerator } from '../../core/util/ids'

/** Uppercase UUIDs, as Macpardy writes them (AGENTS.md › File formats). */
export const uuid: IdGenerator = () => randomUUID().toUpperCase()
