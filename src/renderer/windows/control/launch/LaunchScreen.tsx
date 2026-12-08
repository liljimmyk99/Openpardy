import { useState } from 'react'
import { formatShortcut } from '../../../../core/shortcuts/formatter'
import type { AppView, BuiltInGameItem, LoadProblemItem } from '../../../../shared/ipc'
import buttons from '../../../components/shared/buttons.module.css'
import { Dialog } from '../../../components/shared/Dialog'
import { LaunchTitle } from '../../../components/shared/LaunchTitle'
import { LoggedButton } from '../../../components/shared/logging/LoggedButton'
import { isMac, send } from '../../../hooks/useApp'
import { t } from '../../../i18n/t'
import { useLog } from '../../../logging/LogContext'
import { BoardLoadErrorDialog } from '../dialogs/BoardLoadErrorDialog'
import { BuiltInGamePicker } from './components/BuiltInGamePicker'
import { LaunchActionTile } from './components/LaunchActionTile'
import { ResumeGameBanner } from './components/ResumeGameBanner'
import styles from './LaunchScreen.module.css'

type Sheet =
  | { readonly kind: 'none' }
  | { readonly kind: 'resumeAlert' }
  | { readonly kind: 'discardConfirm' }
  | { readonly kind: 'picker'; readonly games: readonly BuiltInGameItem[] }
  | {
      readonly kind: 'loadError'
      readonly fileName: string
      readonly problems: readonly LoadProblemItem[]
    }

const NONE: Sheet = { kind: 'none' }

/**
 * The Control window before a game is picked (Macpardy `LaunchScreenView`): Play, New Board,
 * Edit Board, the resume banner and the tour link. New and Edit open the editor, which comes
 * with #6, so they're disabled until then.
 */
export function LaunchScreen({ view }: { readonly view: AppView }) {
  const logger = useLog()
  const [sheet, setSheet] = useState<Sheet>(NONE)
  const close = () => {
    setSheet(NONE)
  }

  const playFile = async () => {
    const result = await window.openpardy.launch.playFile()
    if (result.kind === 'failed') {
      setSheet({ kind: 'loadError', fileName: result.fileName, problems: result.problems })
    }
  }

  const openPicker = async () => {
    const games = await window.openpardy.launch.builtInGames()
    if (games.length === 0) {
      logger.nav('No built-in games: opening the file picker')
      await playFile()
      return
    }
    setSheet({ kind: 'picker', games })
  }

  const handlePlay = () => {
    if (view.savedGame !== undefined) setSheet({ kind: 'resumeAlert' })
    else void openPicker()
  }

  return (
    <main className={styles['root']}>
      <div className={styles['titleBlock']}>
        <LaunchTitle />
        <p className={styles['subtitle']}>{t('launch.subtitle')}</p>
      </div>

      <div className={styles['tiles']}>
        <LaunchActionTile
          title={t('launch.tile.play')}
          caption={t('launch.tile.play.caption')}
          icon="▶"
          shortcut={formatShortcut('importBoard', isMac)}
          location="Launch › Play"
          onPress={handlePlay}
        />
        <LaunchActionTile
          title={t('launch.tile.new')}
          caption={t('launch.tile.new.caption')}
          icon="+"
          shortcut={formatShortcut('newBoard', isMac)}
          location="Launch › New Board"
          disabled
          onPress={() => undefined}
        />
        <LaunchActionTile
          title={t('launch.tile.edit')}
          caption={t('launch.tile.edit.caption')}
          icon="✎"
          location="Launch › Edit Board"
          disabled
          onPress={() => undefined}
        />
      </div>

      {view.savedGame !== undefined && (
        <ResumeGameBanner
          saved={view.savedGame}
          onResume={() => {
            send({ type: 'resumeSavedGame' })
          }}
          onDiscard={() => {
            setSheet({ kind: 'discardConfirm' })
          }}
        />
      )}

      <LoggedButton
        location="Launch › Take the tour"
        className={`${buttons['button']} ${buttons['borderless']} ${styles['tour']}`}
        onClick={() => {
          send({ type: 'requestWalkthrough' })
        }}
      >
        ⓘ {t('launch.take_tour')}
      </LoggedButton>

      {sheet.kind === 'resumeAlert' && (
        <Dialog
          name="Launch › Resume alert"
          title={t('launch.alert.resume_title')}
          message={t('launch.alert.resume_message')}
          onCancel={close}
          actions={
            <>
              <LoggedButton
                location="Launch › Resume alert › Cancel"
                className={buttons['button']}
                onClick={close}
              >
                {t('common.cancel')}
              </LoggedButton>
              <LoggedButton
                location="Launch › Resume alert › New Game"
                className={`${buttons['button']} ${buttons['destructive']}`}
                onClick={() => {
                  send({ type: 'discardSavedGame' })
                  close()
                  void openPicker()
                }}
              >
                {t('launch.alert.new_game_action')}
              </LoggedButton>
              <LoggedButton
                location="Launch › Resume alert › Resume"
                className={`${buttons['button']} ${buttons['gold']}`}
                autoFocus
                onClick={() => {
                  close()
                  send({ type: 'resumeSavedGame' })
                }}
              >
                {t('launch.alert.resume_action')}
              </LoggedButton>
            </>
          }
        />
      )}

      {sheet.kind === 'discardConfirm' && (
        <Dialog
          name="Launch › Discard confirmation"
          title={t('launch.resume.discard_confirm.title')}
          message={t('launch.resume.discard_confirm.message')}
          onCancel={close}
          actions={
            <>
              <LoggedButton
                location="Launch › Discard confirmation › Cancel"
                className={buttons['button']}
                autoFocus
                onClick={close}
              >
                {t('common.cancel')}
              </LoggedButton>
              <LoggedButton
                location="Launch › Discard confirmation › Discard"
                className={`${buttons['button']} ${buttons['destructive']}`}
                onClick={() => {
                  close()
                  send({ type: 'discardSavedGame' })
                }}
              >
                {t('launch.resume.discard')}
              </LoggedButton>
            </>
          }
        />
      )}

      {sheet.kind === 'picker' && (
        <BuiltInGamePicker
          games={sheet.games}
          onCancel={close}
          onPick={(game) => {
            close()
            send({ type: 'playBuiltIn', gameId: game.id })
          }}
          onLoadFile={() => {
            // The open panel comes up once the sheet is gone, as in Macpardy.
            close()
            void playFile()
          }}
        />
      )}

      {sheet.kind === 'loadError' && (
        <BoardLoadErrorDialog
          fileName={sheet.fileName}
          problems={sheet.problems}
          onDismiss={close}
        />
      )}
    </main>
  )
}
