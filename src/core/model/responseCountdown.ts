/** The answering team's response time as the Control window, the Display and phones show it. */
export interface ResponseCountdown {
  /** The team that buzzed in and is answering. */
  readonly teamId: string
  /** Whole seconds left, rounded up so the last second shows until zero. 0 once time is up. */
  readonly secondsLeft: number
  /** The full response time, in seconds. */
  readonly totalSeconds: number
}

export function makeResponseCountdown(
  teamId: string,
  remainingSeconds: number,
  totalSeconds: number,
): ResponseCountdown {
  // Snap to tenths first: float drift (4.0000001) would otherwise round up and hold a second
  // too long.
  const tenths = Math.round(remainingSeconds * 10) / 10
  return {
    teamId,
    secondsLeft: Math.max(0, Math.ceil(tenths)),
    totalSeconds: Math.max(0, Math.ceil(totalSeconds)),
  }
}

export function isResponseExpired(countdown: ResponseCountdown): boolean {
  return countdown.secondsLeft <= 0
}
