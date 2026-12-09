// Derived values for the Buzzers toolbar button and popover (Macpardy `BuzzerStatusButton+Extension`).
import type { Team } from '../../../../../../core/model/team'
import type { BuzzerView } from '../../../../../../shared/ipc'
import { t } from '../../../../../i18n/t'

/** Teams in this game whose phone is joined now. */
export function connectedTeamCount(teams: readonly Team[], buzzer: BuzzerView): number {
  return teams.filter((team) => buzzer.claimedTeamIds.includes(team.id)).length
}

/** "Buzzers · PIN · 2/3", or "Buzzers" while the server isn't running. */
export function buzzerButtonTitle(teams: readonly Team[], buzzer: BuzzerView): string {
  if (!buzzer.isRunning) return t('control.toolbar.buzzers.off')
  return t('control.toolbar.buzzers', [
    buzzer.joinCode,
    connectedTeamCount(teams, buzzer),
    teams.length,
  ])
}

export type BuzzerStatusTone = 'error' | 'warning' | 'connected' | 'idle'

/** Red if the server failed, orange when reconnecting or a phone dropped, green with phones. */
export function buzzerStatusTone(teams: readonly Team[], buzzer: BuzzerView): BuzzerStatusTone {
  if (buzzer.startError !== undefined) return 'error'
  if (buzzer.isReconnecting) return 'warning'
  if (buzzer.disconnectedTeamIds.length > 0) return 'warning'
  if (connectedTeamCount(teams, buzzer) > 0) return 'connected'
  return 'idle'
}

export type PhoneStatus = 'connected' | 'disconnected' | 'waiting'

export function phoneStatus(teamId: string, buzzer: BuzzerView): PhoneStatus {
  if (buzzer.claimedTeamIds.includes(teamId)) return 'connected'
  if (buzzer.disconnectedTeamIds.includes(teamId)) return 'disconnected'
  return 'waiting'
}
