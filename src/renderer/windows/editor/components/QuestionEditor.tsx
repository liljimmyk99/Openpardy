import { useEffect, useRef, type KeyboardEvent } from 'react'
import type { DraftQuestion } from '../../../../core/board/draftModels'
import buttons from '../../../components/shared/buttons.module.css'
import { Dialog } from '../../../components/shared/Dialog'
import { LoggedButton } from '../../../components/shared/logging/LoggedButton'
import { UnfilledIndicator } from '../../../components/shared/UnfilledIndicator'
import { t } from '../../../i18n/t'
import { useLogCommit } from '../../../logging/hooks'
import styles from '../BoardEditor.module.css'
import { QuestionImageEditor } from './QuestionImageEditor'

const isPlainReturn = (event: KeyboardEvent) =>
  event.key === 'Enter' && !event.shiftKey && !event.altKey && !event.metaKey && !event.ctrlKey

/**
 * Edits one clue: its text, response, Daily Double and picture (Macpardy `QuestionEditorView`).
 * Changes are live; Done (or Esc) closes it. Tab or Return in the clue moves to the response;
 * Return in the response is Done; Tab and Shift-Tab in the response go back to the clue.
 */
export function QuestionEditor({
  question,
  location,
  clueUnfilled,
  answerUnfilled,
  onChange,
  onImportImage,
  onRemoveImage,
  onDone,
}: {
  readonly question: DraftQuestion
  readonly location: string
  readonly clueUnfilled: boolean
  readonly answerUnfilled: boolean
  readonly onChange: (question: DraftQuestion) => void
  readonly onImportImage: (data: Uint8Array, fileExtension: 'png' | 'jpg') => void
  readonly onRemoveImage: () => void
  readonly onDone: () => void
}) {
  const clue = useRef<HTMLTextAreaElement>(null)
  const response = useRef<HTMLTextAreaElement>(null)
  const commitClue = useLogCommit(`${location} clue`)
  const commitResponse = useLogCommit(`${location} response`)
  const value = t('common.dollars', [question.value])

  useEffect(() => {
    clue.current?.focus()
  }, [])

  return (
    <Dialog
      name={`${location} › Question editor`}
      title={value}
      onCancel={onDone}
      width={560}
      actions={
        <LoggedButton
          location={`${location} › Done`}
          className={`${buttons['button']} ${buttons['gold']}`}
          onClick={onDone}
        >
          {t('common.done')}
        </LoggedButton>
      }
    >
      <div className={styles['questionHeader']}>
        <LoggedButton
          location={`${location} › Daily Double`}
          className={`${buttons['button']} ${styles['toggle']}`}
          aria-pressed={question.isDailyDouble}
          onClick={() => {
            onChange({ ...question, isDailyDouble: !question.isDailyDouble })
          }}
        >
          ★ {t('create.question.daily_double')}
        </LoggedButton>
      </div>

      <label className={styles['field']}>
        <span className={styles['label']}>{t('create.question.clue_label')}</span>
        <UnfilledIndicator isUnfilled={clueUnfilled}>
          <textarea
            ref={clue}
            className={`${styles['textField']} ${styles['textArea']}`}
            value={question.clue}
            placeholder={t('create.question.clue_placeholder')}
            aria-label={t('create.question.clue_accessibility', [value])}
            onChange={(event) => {
              onChange({ ...question, clue: event.target.value })
            }}
            onBlur={(event) => {
              commitClue(event.target.value)
            }}
            onKeyDown={(event) => {
              if (isPlainReturn(event) || (event.key === 'Tab' && !event.shiftKey)) {
                event.preventDefault()
                response.current?.focus()
              }
            }}
          />
        </UnfilledIndicator>
      </label>

      <label className={styles['field']}>
        <span className={styles['label']}>{t('create.question.response_label')}</span>
        <UnfilledIndicator isUnfilled={answerUnfilled}>
          <textarea
            ref={response}
            className={`${styles['textField']} ${styles['textArea']}`}
            value={question.response}
            placeholder={t('create.question.response_placeholder')}
            aria-label={t('create.question.response_accessibility', [value])}
            onChange={(event) => {
              onChange({ ...question, response: event.target.value })
            }}
            onBlur={(event) => {
              commitResponse(event.target.value)
            }}
            onKeyDown={(event) => {
              if (isPlainReturn(event)) {
                event.preventDefault()
                onDone()
              } else if (event.key === 'Tab') {
                event.preventDefault()
                clue.current?.focus()
              }
            }}
          />
        </UnfilledIndicator>
      </label>

      <QuestionImageEditor
        image={question.image}
        location={location}
        onImport={onImportImage}
        onRemove={onRemoveImage}
      />
    </Dialog>
  )
}
