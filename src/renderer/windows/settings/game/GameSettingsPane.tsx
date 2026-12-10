import type { SettingsView } from '../../../../shared/ipc'
import { Stepper } from '../../../components/shared/Stepper'
import { sendSettings } from '../../../hooks/useSettings'
import { t } from '../../../i18n/t'
import { SettingToggle } from '../SettingToggle'
import styles from '../SettingsWindow.module.css'
import { TeamNameField } from './components/TeamNameField'

/**
 * The Game pane (Macpardy `GameSettingsPane`): timers, the Display animations switch, and the
 * team count and names for new games. Main clamps every value; timer changes apply the next
 * time a timer starts, team settings to new games.
 */
export function GameSettingsPane({
  game,
  display,
}: {
  readonly game: SettingsView['game']
  readonly display: SettingsView['display']
}) {
  return (
    <>
      <h2 className={styles['header']}>{t('settings.game.timers_header')}</h2>
      <section className={styles['section']}>
        <Stepper
          label={t('settings.game.timer', [game.questionTimerSeconds])}
          value={game.questionTimerSeconds}
          {...game.questionTimerRange}
          location="Settings › Game › Question timer"
          onChange={(seconds) => {
            sendSettings({ type: 'setQuestionTimerSeconds', seconds })
          }}
        />
        <Stepper
          label={t('settings.game.final_timer', [game.finalTimerSeconds])}
          value={game.finalTimerSeconds}
          {...game.finalTimerRange}
          location="Settings › Game › Final Openpardy timer"
          onChange={(seconds) => {
            sendSettings({ type: 'setFinalTimerSeconds', seconds })
          }}
        />
        <Stepper
          label={t('settings.game.response', [game.responseSeconds])}
          value={game.responseSeconds}
          {...game.responseRange}
          location="Settings › Game › Answer time"
          onChange={(seconds) => {
            sendSettings({ type: 'setResponseSeconds', seconds })
          }}
        />
        <p className={styles['footer']}>{t('settings.game.timers_footer')}</p>
      </section>

      <h2 className={styles['header']}>{t('settings.game.display_header')}</h2>
      <section className={styles['section']}>
        <SettingToggle
          label={t('settings.game.animations')}
          checked={display.animationsEnabled}
          location="Settings › Game › Animate the Display"
          onChange={(enabled) => {
            sendSettings({ type: 'setAnimationsEnabled', enabled })
          }}
        />
        <p className={styles['footer']}>{t('settings.game.animations_footer')}</p>
      </section>

      <h2 className={styles['header']}>{t('settings.game.teams_header')}</h2>
      <section className={styles['section']}>
        <Stepper
          label={t('settings.game.team_count', [game.defaultTeamCount])}
          value={game.defaultTeamCount}
          {...game.teamCountRange}
          location="Settings › Game › Starting teams"
          onChange={(count) => {
            sendSettings({ type: 'setDefaultTeamCount', count })
          }}
        />
        {game.teamNames.slice(0, game.defaultTeamCount).map((name, index) => (
          <TeamNameField
            // Remount when main stores (and maybe trims) the name, to show its value.
            key={`${String(index)}:${name}`}
            index={index}
            name={name}
            maxLength={game.teamNameMaxLength}
          />
        ))}
        <p className={styles['footer']}>{t('settings.game.teams_footer')}</p>
      </section>
    </>
  )
}
