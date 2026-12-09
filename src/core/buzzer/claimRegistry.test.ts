import { describe, expect, it } from 'vitest'
import { TeamClaimRegistry } from './claimRegistry'

const teamA = 'TEAM-A'
const teamB = 'TEAM-B'
const phone1 = 'SESSION-1'
const phone2 = 'SESSION-2'
const valid = new Set([teamA, teamB])
const deviceA = 'device-a'
const deviceB = 'device-b'

describe('TeamClaimRegistry', () => {
  it('claims a free team', () => {
    const registry = new TeamClaimRegistry()
    expect(registry.claim(teamA, phone1, undefined, valid)).toEqual({ kind: 'claimed' })
    expect(registry.isClaimed(teamA)).toBe(true)
    expect(registry.claimedTeamIds).toEqual(new Set([teamA]))
  })

  it('blocks a second phone from a claimed team', () => {
    const registry = new TeamClaimRegistry()
    registry.claim(teamA, phone1, undefined, valid)
    expect(registry.claim(teamA, phone2, undefined, valid)).toEqual({ kind: 'taken' })
    expect(registry.sessionId(teamA)).toBe(phone1)
  })

  it('treats the same phone claiming again as harmless', () => {
    const registry = new TeamClaimRegistry()
    registry.claim(teamA, phone1, undefined, valid)
    expect(registry.claim(teamA, phone1, undefined, valid)).toEqual({ kind: 'alreadyHeld' })
  })

  it('refuses an unknown team', () => {
    const registry = new TeamClaimRegistry()
    expect(registry.claim('TEAM-X', phone1, undefined, valid)).toEqual({ kind: 'invalidTeam' })
    expect(registry.claimedTeamIds.size).toBe(0)
  })

  it('lets a phone hold one team at a time', () => {
    const registry = new TeamClaimRegistry()
    registry.claim(teamA, phone1, undefined, valid)
    expect(registry.claim(teamB, phone1, undefined, valid)).toEqual({ kind: 'claimed' })
    expect(registry.isClaimed(teamA)).toBe(false)
    expect(registry.isClaimed(teamB)).toBe(true)
  })

  it('frees the slot on release so another phone can join', () => {
    const registry = new TeamClaimRegistry()
    registry.claim(teamA, phone1, undefined, valid)
    expect(registry.release(phone1)).toBe(teamA)
    expect(registry.claim(teamA, phone2, undefined, valid)).toEqual({ kind: 'claimed' })
  })

  it('sweeps claims of dead sessions', () => {
    const registry = new TeamClaimRegistry()
    registry.claim(teamA, phone1, undefined, valid)
    registry.claim(teamB, phone2, undefined, valid)
    expect(registry.sweep(new Set([phone2]))).toEqual([teamA])
    expect(registry.isClaimed(teamA)).toBe(false)
    expect(registry.isClaimed(teamB)).toBe(true)
  })

  it('removes a team and returns its holder', () => {
    const registry = new TeamClaimRegistry()
    registry.claim(teamA, phone1, undefined, valid)
    expect(registry.remove(teamA)).toBe(phone1)
    expect(registry.isClaimed(teamA)).toBe(false)
    expect(registry.remove(teamA)).toBeUndefined()
  })

  it('prunes claims on deleted teams', () => {
    const registry = new TeamClaimRegistry()
    registry.claim(teamA, phone1, undefined, valid)
    registry.claim(teamB, phone2, undefined, valid)
    expect(registry.prune(new Set([teamB]))).toEqual([phone1])
    expect(registry.claimedTeamIds).toEqual(new Set([teamB]))
  })

  describe('device ids', () => {
    it('lets the same device take its team back from an older session', () => {
      const registry = new TeamClaimRegistry()
      registry.claim(teamA, phone1, deviceA, valid)
      expect(registry.claim(teamA, phone2, deviceA, valid)).toEqual({
        kind: 'reclaimed',
        fromSessionId: phone1,
      })
      expect(registry.sessionId(teamA)).toBe(phone2)
      expect(registry.teamId(phone1)).toBeUndefined()
    })

    it('never lets another device, or none, take a held team', () => {
      const registry = new TeamClaimRegistry()
      registry.claim(teamA, phone1, deviceA, valid)
      expect(registry.claim(teamA, phone2, deviceB, valid)).toEqual({ kind: 'taken' })
      expect(registry.claim(teamA, phone2, undefined, valid)).toEqual({ kind: 'taken' })
      expect(registry.sessionId(teamA)).toBe(phone1)
    })

    it('never takes over a phone that sent no device id', () => {
      const registry = new TeamClaimRegistry()
      registry.claim(teamA, phone1, undefined, valid)
      expect(registry.claim(teamA, phone2, deviceA, valid)).toEqual({ kind: 'taken' })
    })

    it('restores a device to its last team after its session ends', () => {
      const registry = new TeamClaimRegistry()
      registry.claim(teamB, phone1, deviceA, valid)
      registry.release(phone1)
      expect(registry.teamToRestore(deviceA, valid)).toBe(teamB)
      expect(registry.teamToRestore(deviceB, valid)).toBeUndefined()
    })

    it('offers the restore while the same device still holds the team', () => {
      const registry = new TeamClaimRegistry()
      registry.claim(teamA, phone1, deviceA, valid)
      expect(registry.teamToRestore(deviceA, valid)).toBe(teamA)
    })

    it('does not restore when another phone took the team', () => {
      const registry = new TeamClaimRegistry()
      registry.claim(teamA, phone1, deviceA, valid)
      registry.release(phone1)
      registry.claim(teamA, phone2, deviceB, valid)
      expect(registry.teamToRestore(deviceA, valid)).toBeUndefined()
    })

    it('does not restore a deleted team', () => {
      const registry = new TeamClaimRegistry()
      registry.claim(teamA, phone1, deviceA, valid)
      registry.release(phone1)
      expect(registry.teamToRestore(deviceA, new Set([teamB]))).toBeUndefined()
    })

    it("forgets the device's team when the host removes it", () => {
      const registry = new TeamClaimRegistry()
      registry.claim(teamA, phone1, deviceA, valid)
      registry.remove(teamA)
      expect(registry.teamToRestore(deviceA, valid)).toBeUndefined()
    })

    it('updates the team to restore when the device switches teams', () => {
      const registry = new TeamClaimRegistry()
      registry.claim(teamA, phone1, deviceA, valid)
      registry.claim(teamB, phone1, deviceA, valid)
      expect(registry.teamToRestore(deviceA, valid)).toBe(teamB)
    })
  })
})
