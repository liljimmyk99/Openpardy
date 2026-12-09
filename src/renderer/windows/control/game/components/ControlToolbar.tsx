import { formatShortcut } from '../../../../../core/shortcuts/formatter'
import type { AppView } from '../../../../../shared/ipc'
import buttons from '../../../../components/shared/buttons.module.css'
import { LoggedButton } from '../../../../components/shared/logging/LoggedButton'
import { isMac, send } from '../../../../hooks/useApp'
import { t } from '../../../../i18n/t'
import { navSubtitle, navTitle } from '../controlView.helpers'
import { BuzzerStatusButton } from './buzzerStatus/BuzzerStatusButton'
import styles from './ControlToolbar.module.css'
import { SoundMenu } from './SoundMenu'

/**
 * The Control window's toolbar (Macpardy `ControlToolbar`): Return to Board on a clue, the round
 * title and progress, the Buzzers button, the Sound menu, Shortcuts, Show Display, and Final /
 * Next Round on the board. Its buttons have no shortcuts of their own: those are the menus'.
 */
export function ControlToolbar({
  view,
  buzzersOpen,
  onBuzzersOpenChange,
}: {
  readonly view: AppView
  readonly buzzersOpen: boolean
  readonly onBuzzersOpenChange: (open: boolean) => void
}) {
  const { game: state, availability } = view
  return (
    <header className={styles['toolbar']}>
      <div className={styles['leading']}>
        {availability.canReturnToBoard && (
          <LoggedButton
            location="Control › Toolbar › Return to board"
            className={buttons['button']}
            title={formatShortcut('returnToBoard', isMac)}
            onClick={() => {
              send({ type: 'showBoard' })
            }}
          >
            ‹ {t('control.question.button.return_to_board')}
          </LoggedButton>
        )}
        <div className={styles['titles']}>
          <h1 className={styles['title']}>{navTitle(state)}</h1>
          <span className={styles['subtitle']}>{navSubtitle(state)}</span>
        </div>
      </div>
      <div className={styles['trailing']}>
        {availability.canOpenBuzzers && (
          <BuzzerStatusButton view={view} isOpen={buzzersOpen} onOpenChange={onBuzzersOpenChange} />
        )}
        <SoundMenu />
        <LoggedButton
          location="Control › Toolbar › Shortcuts"
          className={buttons['button']}
          title={`${t('shortcuts.toolbar.help')} (${formatShortcut('keyboardShortcuts', isMac)})`}
          onClick={() => {
            window.openpardy.shortcuts.open()
          }}
        >
          ⌨ {t('shortcuts.toolbar')}
        </LoggedButton>
        <LoggedButton
          location="Control › Toolbar › Show display"
          className={buttons['button']}
          title={`${t('control.toolbar.show_display.help')} (${formatShortcut('showDisplay', isMac)})`}
          onClick={() => {
            send({ type: 'showDisplay' })
          }}
        >
          🖵 {t('control.toolbar.show_display')}
        </LoggedButton>
        {availability.canGoToFinal && (
          <>
            <span className={styles['gap']} />
            <LoggedButton
              location="Control › Toolbar › Final"
              className={`${buttons['button']} ${buttons['goldTint']}`}
              title={formatShortcut('finalOpenpardy', isMac)}
              onClick={() => {
                send({ type: 'showFinalOpenpardy' })
              }}
            >
              ⚑ {t('round.final_openpardy')}
            </LoggedButton>
            <LoggedButton
              location="Control › Toolbar › Next round"
              className={`${buttons['button']} ${buttons['gold']}`}
              title={formatShortcut('nextRound', isMac)}
              onClick={() => {
                send({ type: 'advanceRound' })
              }}
            >
              ⏭ {t('control.board.button.next_round')}
            </LoggedButton>
          </>
        )}
      </div>
    </header>
  )
}
