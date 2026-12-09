import { useEffect, useState } from 'react'
import type { BoardOpenAnswer, BoardOpenPrompt } from '../../../../shared/ipc'
import buttons from '../../../components/shared/buttons.module.css'
import { Dialog } from '../../../components/shared/Dialog'
import { LoggedButton } from '../../../components/shared/logging/LoggedButton'
import { t } from '../../../i18n/t'
import { BoardLoadErrorDialog } from './BoardLoadErrorDialog'

/**
 * The questions main asks about a board being opened from File ▸ Import Board…, Open Recent or
 * the OS (Macpardy `BoardOpenDialogs`): Play / Edit / Cancel, "End the current game and open
 * this board?", "Replace unsaved changes in the editor?", or the load error. Shown over the
 * launch screen and the game alike.
 */
export function BoardOpenDialogs() {
  const [prompt, setPrompt] = useState<BoardOpenPrompt | undefined>(undefined)
  useEffect(() => window.openpardy.boardOpen.subscribe(setPrompt), [])
  if (prompt === undefined) return null

  const answer = (choice: BoardOpenAnswer['choice']) => {
    if (prompt.kind !== 'loadError') window.openpardy.boardOpen.answer({ id: prompt.id, choice })
    setPrompt(undefined)
  }
  const cancel = () => {
    answer('cancel')
  }
  const cancelButton = (where: string) => (
    <LoggedButton location={`${where} › Cancel`} className={buttons['button']} onClick={cancel}>
      {t('common.cancel')}
    </LoggedButton>
  )

  switch (prompt.kind) {
    case 'loadError':
      return (
        <BoardLoadErrorDialog
          fileName={prompt.fileName}
          problems={prompt.problems}
          onDismiss={() => {
            setPrompt(undefined)
          }}
        />
      )
    case 'choose':
      return (
        <Dialog
          name="Open board › Play or Edit"
          title={t('board_open.choice.title')}
          message={t('board_open.choice.message', [prompt.fileName])}
          onCancel={cancel}
          actions={
            <>
              {cancelButton('Open board › Play or Edit')}
              <LoggedButton
                location="Open board › Play or Edit › Edit"
                className={buttons['button']}
                onClick={() => {
                  answer('edit')
                }}
              >
                {t('board_open.choice.edit')}
              </LoggedButton>
              <LoggedButton
                location="Open board › Play or Edit › Play"
                className={`${buttons['button']} ${buttons['gold']}`}
                autoFocus
                onClick={() => {
                  answer('play')
                }}
              >
                {t('board_open.choice.play')}
              </LoggedButton>
            </>
          }
        />
      )
    case 'confirmReplace':
      return (
        <Dialog
          name="Open board › End current game"
          title={t('board_open.replace.title')}
          message={t('board_open.replace.message')}
          onCancel={cancel}
          actions={
            <>
              {cancelButton('Open board › End current game')}
              <LoggedButton
                location="Open board › End current game › End Game and Open"
                className={`${buttons['button']} ${buttons['destructive']}`}
                onClick={() => {
                  answer('confirm')
                }}
              >
                {t('board_open.replace.confirm')}
              </LoggedButton>
            </>
          }
        />
      )
    case 'confirmDiscardEdits':
      return (
        <Dialog
          name="Open board › Replace editor changes"
          title={t('board_open.discard_edits.title')}
          message={t('board_open.discard_edits.message')}
          onCancel={cancel}
          actions={
            <>
              {cancelButton('Open board › Replace editor changes')}
              <LoggedButton
                location="Open board › Replace editor changes › Replace Changes"
                className={`${buttons['button']} ${buttons['destructive']}`}
                onClick={() => {
                  answer('confirm')
                }}
              >
                {t('board_open.discard_edits.confirm')}
              </LoggedButton>
            </>
          }
        />
      )
  }
}
