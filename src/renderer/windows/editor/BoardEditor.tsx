import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { trimmedTitle, type BoardDraft } from '../../../core/board/boardDraft'
import type { DraftQuestion } from '../../../core/board/draftModels'
import { containsField, unfilledFields } from '../../../core/board/unfilledField'
import { makeDraft } from '../../../core/model/boardDefaults'
import { ROUND_DISPLAY_NAME_KEY } from '../../../core/model/round'
import type { EditorCloseReason, EditorLoad } from '../../../shared/ipc'
import { useShortcuts } from '../../hooks/useShortcuts'
import { t } from '../../i18n/t'
import { log } from '../../logging/log'
import { LogProvider, useLog } from '../../logging/LogContext'
import styles from './BoardEditor.module.css'
import {
  hasUnsavedEdits,
  newImagePath,
  questionAt,
  roundTitle,
  saveFormat,
  unfilledAlertLines,
  updateCategoryTitle,
  updateQuestion,
  withoutImage,
  withRoundTitle,
  type EditorRoundIndex,
  type QuestionPosition,
} from './boardEditor.helpers'
import { DraftBoard } from './components/draftBoard/DraftBoard'
import { DraftBoardControls } from './components/DraftBoardControls'
import { DraftFinal } from './components/DraftFinal'
import { EditorAlerts, type EditorAlert } from './components/EditorAlerts'
import { QuestionEditor } from './components/QuestionEditor'
import { EDITOR_ROUNDS, RoundIndicator } from './components/RoundIndicator'
import { GameTitleEditor } from './components/titles/GameTitleEditor'
import { RoundTitleEditor } from './components/titles/RoundTitleEditor'
import { useEditorUndo } from './useEditorUndo'

const newId = () => crypto.randomUUID().toUpperCase()
const NO_ALERT: EditorAlert = { kind: 'none' }

interface Document {
  readonly isExisting: boolean
  /** The draft as last saved or loaded; only for existing boards (a new game never asks on close). */
  readonly savedDraft: BoardDraft | undefined
  readonly suggestedFilename: string | undefined
}

/** The board editor window (Macpardy `CreateMacpardyGameView`). */
export function BoardEditorWindow() {
  return (
    <LogProvider logger={log.control}>
      <BoardEditor />
    </LogProvider>
  )
}

function BoardEditor() {
  const logger = useLog()
  const [draft, setDraft] = useState<BoardDraft>()
  const [document, setDocument] = useState<Document>({
    isExisting: false,
    savedDraft: undefined,
    suggestedFilename: undefined,
  })
  const [round, setRound] = useState<EditorRoundIndex>(0)
  const [selected, setSelected] = useState<QuestionPosition>()
  const [alert, setAlert] = useState<EditorAlert>(NO_ALERT)
  /** A close or quit waiting on the save that "Save…" started. */
  const pendingClose = useRef<EditorCloseReason>(undefined)
  const undo = useEditorUndo(draft, setDraft)
  const { reset: resetUndo, closeStep } = undo

  const load = useCallback(
    (pending: EditorLoad | undefined) => {
      const next = pending?.draft ?? makeDraft({ t, newId })
      const isExisting = pending?.isExisting ?? false
      logger.state(
        `Editor: loaded ${isExisting ? 'existing' : 'new'} board '${trimmedTitle(next)}'`,
      )
      resetUndo(next)
      setDraft(next)
      setDocument({
        isExisting,
        savedDraft: isExisting ? next : undefined,
        suggestedFilename: pending?.suggestedFilename,
      })
      setRound(0)
      setSelected(undefined)
      setAlert(NO_ALERT)
    },
    [logger, resetUndo],
  )

  // Take the queued board now and whenever another is queued while the editor is open.
  useEffect(() => {
    void window.openpardy.editor.takePending().then(load)
    return window.openpardy.editor.onLoadQueued(() => {
      void window.openpardy.editor.takePending().then((pending) => {
        if (pending !== undefined) load(pending)
      })
    })
  }, [load])

  const fields = useMemo(() => (draft === undefined ? [] : unfilledFields(draft, t)), [draft])
  const dirty =
    draft !== undefined && document.isExisting && hasUnsavedEdits(draft, document.savedDraft)

  useEffect(() => {
    window.openpardy.editor.setDirty(dirty)
  }, [dirty])

  // A new step starts when another round or clue is opened.
  useEffect(() => {
    closeStep()
  }, [round, selected, closeStep])

  const answerClose = useCallback((proceed: boolean) => {
    if (pendingClose.current === undefined) return
    pendingClose.current = undefined
    window.openpardy.editor.resolveClose(proceed)
  }, [])

  const save = useCallback(
    async (confirmedUnfilled: boolean) => {
      if (draft === undefined) return
      if (trimmedTitle(draft) === '') {
        setAlert({ kind: 'missingTitle' })
        answerClose(false)
        return
      }
      if (!confirmedUnfilled && fields.length > 0) {
        setAlert({ kind: 'unfilled', lines: unfilledAlertLines(fields, t) })
        return
      }
      setAlert(NO_ALERT)
      const format = saveFormat(draft, document.isExisting)
      const result = await window.openpardy.editor.save({
        draft,
        format,
        ...(document.suggestedFilename === undefined
          ? {}
          : { suggestedFilename: document.suggestedFilename }),
      })
      switch (result.kind) {
        case 'saved':
          logger.state(`Editor: saved ${result.fileName}`)
          setDocument((current) => ({
            ...current,
            savedDraft: current.isExisting ? draft : undefined,
          }))
          window.openpardy.editor.setDirty(false)
          if (pendingClose.current !== undefined) answerClose(true)
          else setAlert({ kind: 'saved' })
          break
        case 'cancelled':
          answerClose(false)
          break
        case 'failed':
          setAlert({ kind: 'saveFailed', message: result.message })
          answerClose(false)
          break
      }
    },
    [answerClose, document.isExisting, document.suggestedFilename, draft, fields, logger],
  )

  useEffect(
    () =>
      window.openpardy.editor.onCloseRequest((reason) => {
        logger.state(
          `Editor: asked to ${reason === 'quitApp' ? 'quit' : 'close'} with unsaved edits`,
        )
        pendingClose.current = reason
        setSelected(undefined)
        setAlert({ kind: 'unsaved', title: draft === undefined ? '' : trimmedTitle(draft) })
      }),
    [draft, logger],
  )

  useShortcuts(
    {
      saveGame: () => {
        void save(false)
      },
      undo: undo.undo,
      redo: undo.redo,
    },
    { inEditable: ['saveGame', 'undo', 'redo'] },
  )

  // Edit ▸ Undo / Redo name the editor's steps while it has focus, and run them when chosen.
  const { undoName, redoName, undo: runUndo, redo: runRedo } = undo
  useEffect(() => {
    window.openpardy.editor.setUndoState({
      canUndo: undoName !== undefined,
      canRedo: redoName !== undefined,
      ...(undoName === undefined ? {} : { undoName }),
      ...(redoName === undefined ? {} : { redoName }),
    })
  }, [undoName, redoName])
  useEffect(
    () =>
      window.openpardy.menu.onCommand((command) => {
        if (command.type === 'undo') runUndo()
        else if (command.type === 'redo') runRedo()
      }),
    [runUndo, runRedo],
  )

  if (draft === undefined) return null

  const change = (next: BoardDraft) => {
    setDraft(next)
  }
  const roundKind = EDITOR_ROUNDS[round]?.kind ?? 'openpardy'
  const roundName = t(ROUND_DISPLAY_NAME_KEY[roundKind])
  const selectedQuestion = selected === undefined ? undefined : questionAt(draft, selected)
  const selectedLocation =
    selected === undefined
      ? ''
      : `Editor › Round ${selected.round + 1} › Category ${selected.category + 1} › $${selectedQuestion?.value ?? 0}`

  const changeQuestion = (change: (question: DraftQuestion) => DraftQuestion) => {
    if (selected === undefined) return
    setDraft((current) =>
      current === undefined ? current : updateQuestion(current, selected, change),
    )
  }

  return (
    <div className={styles['root']}>
      <GameTitleEditor
        title={draft.title}
        isUnfilled={containsField(fields, 'gameTitle')}
        onChange={(title) => {
          change({ ...draft, title })
        }}
      />
      <RoundIndicator
        current={round}
        onSelect={(next) => {
          logger.change('Editor.round', round, next)
          setRound(next)
        }}
      />
      <RoundTitleEditor
        key={round}
        title={roundTitle(draft, round)}
        roundName={roundName}
        isUnfilled={round !== 2 && containsField(fields, 'roundTitle', { round })}
        onChange={(title) => {
          change(withRoundTitle(draft, round, title))
        }}
      />
      {round === 2 ? (
        <DraftFinal
          final={draft.finalOpenpardy}
          fields={fields}
          onChange={(finalOpenpardy) => {
            change({ ...draft, finalOpenpardy })
          }}
        />
      ) : (
        <DraftBoard
          draft={draft}
          round={round}
          fields={fields}
          onRenameCategory={(category, title) => {
            change(updateCategoryTitle(draft, round, category, title))
          }}
          onOpenQuestion={setSelected}
        />
      )}
      <DraftBoardControls
        round={round}
        fields={fields}
        undoName={undo.undoName}
        redoName={undo.redoName}
        onRound={(next) => {
          logger.change('Editor.round', round, next)
          setRound(next)
        }}
        onUndo={undo.undo}
        onRedo={undo.redo}
        onSave={() => {
          void save(false)
        }}
      />

      {selected !== undefined && selectedQuestion !== undefined && (
        <QuestionEditor
          question={selectedQuestion}
          location={selectedLocation}
          clueUnfilled={containsField(fields, 'clue', selected)}
          answerUnfilled={containsField(fields, 'answer', selected)}
          onChange={(question) => {
            if (question.isDailyDouble !== selectedQuestion.isDailyDouble) {
              logger.change(
                `${selectedLocation} isDailyDouble`,
                selectedQuestion.isDailyDouble,
                question.isDailyDouble,
              )
            }
            changeQuestion(() => question)
          }}
          onImportImage={(data, fileExtension) => {
            logger.state(`${selectedLocation}: image added (${data.byteLength} bytes)`)
            changeQuestion((question) => ({
              ...question,
              image: { path: newImagePath(newId(), fileExtension), data },
            }))
          }}
          onRemoveImage={() => {
            logger.state(`${selectedLocation}: image removed`)
            changeQuestion(withoutImage)
          }}
          onDone={() => {
            setSelected(undefined)
          }}
        />
      )}

      <EditorAlerts
        alert={alert}
        actions={{
          dismiss: () => {
            setAlert(NO_ALERT)
          },
          keepEditing: () => {
            setAlert(NO_ALERT)
            answerClose(false)
          },
          saveAnyway: () => {
            void save(true)
          },
          playNow: () => {
            setAlert(NO_ALERT)
            window.openpardy.editor.playNow()
          },
          notNow: () => {
            setAlert(NO_ALERT)
            window.openpardy.editor.close()
          },
          saveBeforeClose: () => {
            void save(false)
          },
          discardAndClose: () => {
            setAlert(NO_ALERT)
            answerClose(true)
          },
          cancelClose: () => {
            setAlert(NO_ALERT)
            answerClose(false)
          },
        }}
      />
    </div>
  )
}
