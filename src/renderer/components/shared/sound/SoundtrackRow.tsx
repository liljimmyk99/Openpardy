import type { Soundtrack } from '../../../../core/sound/soundtrack'
import { SOUNDTRACK_STRINGS } from '../../../../core/sound/soundtrack'
import { sendSettings } from '../../../hooks/useSettings'
import { t } from '../../../i18n/t'
import { LoggedButton } from '../logging/LoggedButton'
import styles from './sound.module.css'

const SWATCHES: Readonly<Record<Soundtrack, string>> = {
  boardRoom: 'var(--color-soundtrack-board-room)',
  thinkingRoom: 'var(--color-soundtrack-thinking-room)',
  suddenDeathFinale: 'var(--color-soundtrack-sudden-death-finale)',
  lastTally: 'var(--color-soundtrack-last-tally)',
  loungeKeys: 'var(--color-soundtrack-lounge-keys)',
  retroArcade: 'var(--color-soundtrack-retro-arcade)',
  countdownPulse: 'var(--color-soundtrack-countdown-pulse)',
  custom: 'var(--color-soundtrack-custom)',
}

/**
 * One soundtrack choice (Macpardy `SoundtrackRow`, drawn as in the picker design): the swatch
 * plays or stops a preview, the rest of the row chooses the track.
 */
export function SoundtrackRow({
  track,
  name,
  selected,
  previewing,
  location,
  onPick,
  onPreview,
}: {
  readonly track: Soundtrack
  /** Shown instead of the track's title: the file name of the host's own track. */
  readonly name?: string | undefined
  readonly selected: boolean
  readonly previewing: boolean
  /** `Control › Toolbar › Sound` or `Settings › Sound`; the row adds the track. */
  readonly location: string
  readonly onPick: () => void
  readonly onPreview: () => void
}) {
  const title = name ?? t(SOUNDTRACK_STRINGS[track].title)
  return (
    <div className={styles['row']} data-selected={selected}>
      <LoggedButton
        location={`${location} › ${previewing ? 'Stop preview' : 'Preview'} ${track}`}
        className={styles['swatch']}
        style={{ background: SWATCHES[track] }}
        aria-label={`${t(previewing ? 'settings.sound.stop_preview' : 'settings.sound.preview')}: ${title}`}
        onClick={onPreview}
      >
        <span aria-hidden="true">{previewing ? '❚❚' : '▶'}</span>
      </LoggedButton>
      <LoggedButton
        location={`${location} › Soundtrack › ${track}`}
        className={styles['pick']}
        aria-pressed={selected}
        onClick={onPick}
      >
        <span className={styles['names']}>
          <span className={styles['title']}>{title}</span>
          <span className={styles['caption']}>{t(SOUNDTRACK_STRINGS[track].caption)}</span>
        </span>
        <span className={styles['check']} aria-hidden="true">
          {selected ? '✓' : ''}
        </span>
      </LoggedButton>
    </div>
  )
}

/** A list of soundtrack choices; previews go through main so every window shows them. */
export function SoundtrackList({
  tracks,
  customTrackName,
  selected,
  previewing,
  location,
  disabled = false,
  onPick,
}: {
  readonly tracks: readonly Soundtrack[]
  /** When set, the host's own track is offered after `tracks`. */
  readonly customTrackName?: string | undefined
  readonly selected: Soundtrack
  readonly previewing: Soundtrack | null
  readonly location: string
  readonly disabled?: boolean
  readonly onPick: (track: Soundtrack) => void
}) {
  return (
    <div className={styles['list']} data-disabled={disabled}>
      {[...tracks, ...(customTrackName === undefined ? [] : ['custom' as const])].map((track) => (
        <SoundtrackRow
          key={track}
          track={track}
          name={track === 'custom' ? customTrackName : undefined}
          selected={track === selected}
          previewing={track === previewing}
          location={location}
          onPick={() => {
            onPick(track)
          }}
          onPreview={() => {
            sendSettings({ type: 'togglePreview', track })
          }}
        />
      ))}
    </div>
  )
}
