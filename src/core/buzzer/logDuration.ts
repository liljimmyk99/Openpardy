// Durations in log lines (BuzzerCore `LogDuration`). Arguments are in milliseconds.

/** Seconds with one decimal under a minute ("6.1s"), otherwise as `formatDuration`. */
export function formatSeconds(ms: number): string {
  if (ms >= 60_000) return formatDuration(ms)
  return `${(Math.max(0, ms) / 1000).toFixed(1)}s`
}

/** "41s", "12m 3s", "1h 5m". */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  if (hours > 0) return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`
  if (minutes > 0) return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`
  return `${seconds}s`
}
