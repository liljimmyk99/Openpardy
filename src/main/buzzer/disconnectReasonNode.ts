// Describes Node socket errors for `DisconnectReason.networkError` and the server's own log
// lines (Macpardy `DisconnectReason+Network`). `DisconnectReason` itself lives in core, which
// can't see Node's error types.

/** A short description of a socket error, e.g. `read ECONNRESET (ECONNRESET)`. */
export function describeNodeError(error: unknown): string {
  if (!(error instanceof Error)) return String(error)
  const code = (error as NodeJS.ErrnoException).code
  return code === undefined || error.message.includes(`(${code})`)
    ? error.message
    : `${error.message} (${code})`
}

/** Strips the IPv4-mapped prefix and any zone from a socket's remote address. */
export function remoteKey(address: string | undefined): string {
  if (address === undefined || address === '') return 'unknown'
  const withoutZone = address.split('%')[0] ?? address
  return withoutZone.startsWith('::ffff:') ? withoutZone.slice('::ffff:'.length) : withoutZone
}
