import { useEffect, useRef, useState } from 'react'
import { formatShortcut } from '../../../../../../core/shortcuts/formatter'
import type { Team } from '../../../../../../core/model/team'
import type { AppView, BuzzerView } from '../../../../../../shared/ipc'
import { BuzzerReconnectingBanner } from '../../../../../components/shared/buzzers/BuzzerReconnectingBanner'
import { JoinQrCode } from '../../../../../components/shared/buzzers/JoinQrCode'
import buttons from '../../../../../components/shared/buttons.module.css'
import { LoggedButton } from '../../../../../components/shared/logging/LoggedButton'
import { isMac, send } from '../../../../../hooks/useApp'
import { openSettings } from '../../../../../hooks/useSettings'
import { t } from '../../../../../i18n/t'
import { useLogPresentation } from '../../../../../logging/hooks'
import { teamColor } from '../../../../../theme/teamColors'
import { buzzerButtonTitle, buzzerStatusTone, phoneStatus } from './buzzerStatus.helpers'
import styles from './BuzzerStatus.module.css'

/**
 * The toolbar's Buzzers button and its popover (Macpardy `BuzzerStatusButton`): the Game PIN
 * and phones at a glance, the join screen toggle, and each team's phone.
 */
export function BuzzerStatusButton({
  view,
  isOpen,
  onOpenChange,
}: {
  readonly view: AppView
  readonly isOpen: boolean
  readonly onOpenChange: (open: boolean) => void
}) {
  const { buzzer } = view
  const teams = view.game.game.teams
  const anchor = useRef<HTMLDivElement>(null)
  useLogPresentation("popover 'Buzzers'", isOpen)

  // Close on Esc and on a click outside, like a popover.
  useEffect(() => {
    if (!isOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onOpenChange(false)
    }
    const onPointerDown = (event: PointerEvent) => {
      if (!anchor.current?.contains(event.target as Node)) onOpenChange(false)
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('pointerdown', onPointerDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('pointerdown', onPointerDown)
    }
  }, [isOpen, onOpenChange])

  return (
    <div className={styles['anchor']} ref={anchor}>
      <LoggedButton
        location="Control › Toolbar › Buzzers"
        className={buttons['button']}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        title={`${t('control.toolbar.buzzers.help')} (${formatShortcut('buzzers', isMac)})`}
        onClick={() => {
          onOpenChange(!isOpen)
        }}
      >
        <span
          className={`${styles['statusDot']} ${styles[`tone-${buzzerStatusTone(teams, buzzer)}`] ?? ''}`}
          aria-hidden="true"
        />
        {buzzerButtonTitle(teams, buzzer)}
        {buzzer.isJoinScreenOnDisplay && (
          // The room is looking at the join screen, not the game.
          <span className={styles['tv']} title={t('control.toolbar.buzzers.join_screen_on')}>
            🖵
          </span>
        )}
      </LoggedButton>
      {isOpen && <BuzzerPopover view={view} />}
    </div>
  )
}

function BuzzerPopover({ view }: { readonly view: AppView }) {
  const { buzzer, availability } = view
  const [showLogsNote, setShowLogsNote] = useState(false)
  const canShowJoinScreen = availability.canShowJoinScreen
  const shown = buzzer.isJoinScreenOnDisplay
  return (
    <section className={styles['popover']} role="dialog" aria-label={t('menu.game.buzzers')}>
      {buzzer.isReconnecting && (
        <div className={styles['section']}>
          <BuzzerReconnectingBanner />
        </div>
      )}
      <div className={styles['section']}>
        <JoinHeader buzzer={buzzer} />
        <LoggedButton
          location={`Buzzers popover › ${shown ? 'Hide' : 'Show'} join screen`}
          className={`${buttons['button']} ${buttons['large']} ${styles['fullWidth']}`}
          disabled={!canShowJoinScreen}
          title={`${t(
            canShowJoinScreen
              ? 'control.buzzer.popover.join_screen.help'
              : 'control.buzzer.popover.join_screen.setup_help',
          )} (${formatShortcut('joinScreen', isMac)})`}
          onClick={() => {
            send({ type: 'buzzerSetJoinScreen', visible: !shown })
          }}
        >
          🖵{' '}
          {t(
            shown
              ? 'control.buzzer.popover.hide_join_screen'
              : 'control.buzzer.popover.show_join_screen',
          )}
        </LoggedButton>
      </div>
      <div className={styles['divider']} />
      <div className={styles['rows']}>
        {view.game.game.teams.map((team) => (
          <BuzzerPhoneRow key={team.id} team={team} buzzer={buzzer} />
        ))}
      </div>
      <p className={styles['note']}>{t('control.buzzer.popover.remove_note')}</p>
      <div className={styles['footer']}>
        {/* Why a phone dropped is in the logs; the Logs window comes with #9. */}
        <LoggedButton
          location="Buzzers popover › View logs"
          className={`${buttons['button']} ${buttons['borderless']}`}
          onClick={() => {
            setShowLogsNote(true)
          }}
        >
          {t('control.buzzer.popover.view_logs')}
        </LoggedButton>
        <LoggedButton
          location="Buzzers popover › Buzzer settings"
          className={`${buttons['button']} ${buttons['borderless']}`}
          title={formatShortcut('settings', isMac)}
          onClick={openSettings}
        >
          {t('control.buzzer.button.settings')}
        </LoggedButton>
        {showLogsNote && (
          <p className={styles['caption']} role="status">
            {t('control.buzzer.popover.view_logs_later')}
          </p>
        )}
      </div>
    </section>
  )
}

/** The QR, PIN and copy-link button; or the error, or "Starting…". */
function JoinHeader({ buzzer }: { readonly buzzer: BuzzerView }) {
  if (buzzer.isRunning && buzzer.baseUrl !== undefined) {
    return (
      <div className={styles['joinHeader']}>
        {buzzer.qrDataUrl !== undefined && <JoinQrCode src={buzzer.qrDataUrl} size={112} />}
        <div className={styles['joinDetails']}>
          <span className={styles['caption']}>{t('control.setup.buzzer.join_code')}</span>
          <span className={styles['code']}>{buzzer.joinCode}</span>
          <LoggedButton
            location="Buzzers popover › Copy join link"
            className={buttons['button']}
            title={t('control.setup.buzzer.copy_url')}
            onClick={() => {
              // Copies the full link (with the PIN) so it joins straight away.
              send({ type: 'buzzerCopyJoinLink' })
            }}
          >
            <span className={styles['link']}>{buzzer.baseUrl}</span>⧉
          </LoggedButton>
        </div>
      </div>
    )
  }
  if (buzzer.startError !== undefined) {
    return (
      <div className={styles['error']} role="alert">
        ⚠ {t('control.setup.buzzer.error', [buzzer.startError])}
        <div>
          <LoggedButton
            location="Buzzers popover › Retry"
            className={buttons['button']}
            onClick={() => {
              send({ type: 'buzzerRestart' })
            }}
          >
            {t('control.buzzer.retry')}
          </LoggedButton>
        </div>
      </div>
    )
  }
  return (
    <div className={styles['starting']} role="status">
      {t('control.setup.buzzer.starting')}
    </div>
  )
}

function BuzzerPhoneRow({ team, buzzer }: { readonly team: Team; readonly buzzer: BuzzerView }) {
  const status = phoneStatus(team.id, buzzer)
  const label =
    status === 'connected'
      ? t('control.buzzer.team.connected')
      : status === 'disconnected'
        ? t('control.team.disconnected')
        : t('control.buzzer.team.waiting')
  return (
    <div
      className={`${styles['row']} ${status === 'disconnected' ? styles['rowDisconnected'] : ''}`}
    >
      <span className={styles['rowBar']} style={{ background: teamColor(team.color) }} />
      <div className={styles['rowText']}>
        <span className={styles['rowName']}>{team.name}</span>
        <span className={styles[`status-${status}`]}>{label}</span>
      </div>
      {status === 'connected' && (
        <LoggedButton
          location={`Buzzers popover › '${team.name}' › Remove phone`}
          className={buttons['button']}
          title={t('control.team.remove_phone.help')}
          onClick={() => {
            send({ type: 'buzzerRemovePhone', teamId: team.id })
          }}
        >
          {t('control.team.remove_phone')}
        </LoggedButton>
      )}
    </div>
  )
}
