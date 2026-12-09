import { useState } from 'react'
import { formatShortcut } from '../../../../core/shortcuts/formatter'
import type {
  AppView,
  BuiltInGameItem,
  EditorOpenRequest,
  LoadProblemItem,
} from '../../../../shared/ipc'
import buttons from '../../../components/shared/buttons.module.css'
import { Dialog } from '../../../components/shared/Dialog'
import { LaunchTitle } from '../../../components/shared/LaunchTitle'
import { LoggedButton } from '../../../components/shared/logging/LoggedButton'
import { isMac, send } from '../../../hooks/useApp'
import { t } from '../../../i18n/t'
import { useLog } from '../../../logging/LogContext'
import { BoardLoadErrorDialog } from '../dialogs/BoardLoadErrorDialog'
import { NewGameDialog } from '../newGame/NewGameDialog'
import { BuiltInGamePicker } from './components/BuiltInGamePicker'
import { LaunchActionTile } from './components/LaunchActionTile'
import { ResumeGameBanner } from './components/ResumeGameBanner'
import styles from './LaunchScreen.module.css'

type Sheet =
  | { readonly kind: 'none' }
  | { readonly kind: 'resumeAlert' }
  | { readonly kind: 'discardConfirm' }
  | {
      readonly kind: 'picker'
      readonly mode: 'play' | 'edit'
      readonly games: readonly BuiltInGameItem[]
    }
  | { readonly kind: 'newGame' }
  /** The editor has unsaved edits; opening this board replaces them. */
  | { readonly kind: 'discardEdits'; readonly request: EditorOpenRequest }
  | {
      readonly kind: 'loadError'
      readonly fileName: string
      readonly problems: readonly LoadProblemItem[]
    }

const NONE: Sheet = { kind: 'none' }

/**
 * The Control window before a game is picked (Macpardy `LaunchScreenView`): Play, New Board
 * (the New Game sheet), Edit Board (a built-in copy or a file, in the editor), the resume
 * banner and the tour link.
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

  const openInEditor = async (request: EditorOpenRequest) => {
    const result = await window.openpardy.editor.open(request)
    if (result.kind === 'needsConfirmReplace') setSheet({ kind: 'discardEdits', request })
    else if (result.kind === 'failed') {
      setSheet({ kind: 'loadError', fileName: result.fileName, problems: result.problems })
    }
  }

  /** Offers the built-in games before the file picker; with none, goes straight to the picker. */
  const openPicker = async (mode: 'play' | 'edit' = 'play') => {
    const games = await window.openpardy.launch.builtInGames()
    if (games.length === 0) {
      logger.nav('No built-in games: opening the file picker')
      if (mode === 'play') await playFile()
      else await openInEditor({ kind: 'file', force: false })
      return
    }
    setSheet({ kind: 'picker', mode, games })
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
          onPress={() => {
            setSheet({ kind: 'newGame' })
          }}
        />
        <LaunchActionTile
          title={t('launch.tile.edit')}
          caption={t('launch.tile.edit.caption')}
          icon="✎"
          location="Launch › Edit Board"
          onPress={() => {
            void openPicker('edit')
          }}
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

      {sheet.kind === 'picker' && sheet.mode === 'play' && (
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

      {sheet.kind === 'picker' && sheet.mode === 'edit' && (
        <BuiltInGamePicker
          name="Launch › Edit picker"
          title={t('launch.picker.edit_title')}
          games={sheet.games}
          onCancel={close}
          onPick={(game) => {
            close()
            void openInEditor({ kind: 'builtIn', gameId: game.id, force: false })
          }}
          onLoadFile={() => {
            close()
            void openInEditor({ kind: 'file', force: false })
          }}
        />
      )}

      {sheet.kind === 'newGame' && (
        <NewGameDialog
          onCancel={close}
          onBuildInEditor={() => {
            close()
            void openInEditor({ kind: 'new' })
          }}
        />
      )}

      {sheet.kind === 'discardEdits' && (
        <Dialog
          name="Launch › Replace editor changes"
          title={t('board_open.discard_edits.title')}
          message={t('board_open.discard_edits.message')}
          onCancel={close}
          actions={
            <>
              <LoggedButton
                location="Launch › Replace editor changes › Cancel"
                className={buttons['button']}
                autoFocus
                onClick={close}
              >
                {t('common.cancel')}
              </LoggedButton>
              <LoggedButton
                location="Launch › Replace editor changes › Replace"
                className={`${buttons['button']} ${buttons['destructive']}`}
                onClick={() => {
                  const { request } = sheet
                  close()
                  if (request.kind !== 'new') void openInEditor({ ...request, force: true })
                }}
              >
                {t('board_open.discard_edits.confirm')}
              </LoggedButton>
            </>
          }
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
