// Which phone session holds each team (BuzzerCore `TeamClaimRegistry`). A team is held by at
// most one session, and a claim lives exactly as long as its session. Scores are never kept
// here, so a freed team keeps its score.
//
// Phones that send a `device` id are also remembered by it: the team a device last held is
// restored when it rejoins, and a device can take its own team back from an older connection
// the server hasn't timed out yet.

export type ClaimResult =
  | { readonly kind: 'claimed' }
  /** The same device held the team on an older session, which the caller should close. */
  | { readonly kind: 'reclaimed'; readonly fromSessionId: string }
  | { readonly kind: 'alreadyHeld' }
  | { readonly kind: 'taken' }
  | { readonly kind: 'invalidTeam' }

export class TeamClaimRegistry {
  /** team id → session id */
  readonly #claims = new Map<string, string>()
  /** claiming session id → device id */
  readonly #deviceBySession = new Map<string, string>()
  /** device id → team it last held */
  readonly #lastTeamByDevice = new Map<string, string>()

  get claims(): ReadonlyMap<string, string> {
    return this.#claims
  }

  get claimedTeamIds(): Set<string> {
    return new Set(this.#claims.keys())
  }

  isClaimed(teamId: string): boolean {
    return this.#claims.has(teamId)
  }

  teamId(forSession: string): string | undefined {
    for (const [teamId, sessionId] of this.#claims) {
      if (sessionId === forSession) return teamId
    }
    return undefined
  }

  sessionId(forTeam: string): string | undefined {
    return this.#claims.get(forTeam)
  }

  /**
   * Claims `teamId` for `sessionId`. A session holds at most one team, so any team it held
   * before is released when the new claim succeeds. A team held by another session is taken
   * over only when both share `deviceId`.
   */
  claim(
    teamId: string,
    sessionId: string,
    deviceId: string | undefined,
    validTeamIds: ReadonlySet<string>,
  ): ClaimResult {
    if (!validTeamIds.has(teamId)) return { kind: 'invalidTeam' }
    let result: ClaimResult = { kind: 'claimed' }
    const holder = this.#claims.get(teamId)
    if (holder !== undefined) {
      if (holder === sessionId) return { kind: 'alreadyHeld' }
      if (deviceId === undefined || this.#deviceBySession.get(holder) !== deviceId) {
        return { kind: 'taken' }
      }
      this.release(holder)
      result = { kind: 'reclaimed', fromSessionId: holder }
    }
    this.release(sessionId)
    this.#claims.set(teamId, sessionId)
    if (deviceId !== undefined) {
      this.#deviceBySession.set(sessionId, deviceId)
      this.#lastTeamByDevice.set(deviceId, teamId)
    }
    return result
  }

  /** The team `deviceId` last held, if it still exists and no other device holds it now. */
  teamToRestore(deviceId: string, validTeamIds: ReadonlySet<string>): string | undefined {
    const teamId = this.#lastTeamByDevice.get(deviceId)
    if (teamId === undefined || !validTeamIds.has(teamId)) return undefined
    const holder = this.#claims.get(teamId)
    if (holder === undefined) return teamId
    return this.#deviceBySession.get(holder) === deviceId ? teamId : undefined
  }

  /** Frees whatever team the session holds and returns its id. */
  release(sessionId: string): string | undefined {
    const teamId = this.teamId(sessionId)
    if (teamId === undefined) return undefined
    this.#claims.delete(teamId)
    this.#deviceBySession.delete(sessionId)
    return teamId
  }

  /**
   * Frees the team whoever holds it, and forgets it as the holder's device's team so it isn't
   * restored on rejoin. Returns the previous holder.
   */
  remove(teamId: string): string | undefined {
    const holder = this.#claims.get(teamId)
    if (holder === undefined) return undefined
    this.#claims.delete(teamId)
    const deviceId = this.#deviceBySession.get(holder)
    this.#deviceBySession.delete(holder)
    if (deviceId !== undefined && this.#lastTeamByDevice.get(deviceId) === teamId) {
      this.#lastTeamByDevice.delete(deviceId)
    }
    return holder
  }

  /** Drops claims on teams that no longer exist. Returns the evicted sessions. */
  prune(validTeamIds: ReadonlySet<string>): string[] {
    const evicted: string[] = []
    for (const [teamId, sessionId] of [...this.#claims]) {
      if (validTeamIds.has(teamId)) continue
      this.#claims.delete(teamId)
      this.#deviceBySession.delete(sessionId)
      evicted.push(sessionId)
    }
    return evicted
  }

  /** Frees every claim whose session is not in `liveSessionIds`. Returns the freed teams. */
  sweep(liveSessionIds: ReadonlySet<string>): string[] {
    const freed: string[] = []
    for (const [teamId, sessionId] of [...this.#claims]) {
      if (liveSessionIds.has(sessionId)) continue
      this.#claims.delete(teamId)
      this.#deviceBySession.delete(sessionId)
      freed.push(teamId)
    }
    return freed
  }
}
