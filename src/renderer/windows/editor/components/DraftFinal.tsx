import { useEffect, useRef, type KeyboardEvent } from 'react'
import type { DraftFinalOpenpardy } from '../../../../core/board/draftModels'
import {
  containsField,
  FINAL_ROUND_INDEX,
  type UnfilledField,
} from '../../../../core/board/unfilledField'
import { UnfilledIndicator } from '../../../components/shared/UnfilledIndicator'
import { t } from '../../../i18n/t'
import { useLogCommit } from '../../../logging/hooks'
import styles from '../BoardEditor.module.css'

type FinalField = 'category' | 'clue' | 'response'
const ORDER: readonly FinalField[] = ['category', 'clue', 'response']

/** The field after `from` (Tab, Return) or before it (Shift-Tab), wrapping around. */
export function nextFinalField(from: FinalField, backwards: boolean): FinalField {
  const step = backwards ? -1 : 1
  return ORDER[(ORDER.indexOf(from) + step + ORDER.length) % ORDER.length] ?? 'category'
}

/**
 * Final's category, clue and response (Macpardy `DraftFinalMacpardyView`). Focus starts on the
 * category; Tab and Return move category → clue → response → category, Shift-Tab goes back.
 */
export function DraftFinal({
  final,
  fields,
  onChange,
}: {
  readonly final: DraftFinalOpenpardy
  readonly fields: readonly UnfilledField[]
  readonly onChange: (final: DraftFinalOpenpardy) => void
}) {
  const categoryRef = useRef<HTMLInputElement>(null)
  const clueRef = useRef<HTMLTextAreaElement>(null)
  const responseRef = useRef<HTMLTextAreaElement>(null)
  const commitCategory = useLogCommit('Editor Final category')
  const commitClue = useLogCommit('Editor Final clue')
  const commitResponse = useLogCommit('Editor Final response')
  const at = { round: FINAL_ROUND_INDEX }

  useEffect(() => {
    categoryRef.current?.focus()
  }, [])

  const move = (from: FinalField, event: KeyboardEvent) => {
    const plainReturn = event.key === 'Enter' && !event.shiftKey && !event.altKey
    if (event.key !== 'Tab' && !plainReturn) return
    event.preventDefault()
    const next = nextFinalField(from, event.key === 'Tab' && event.shiftKey)
    const target = next === 'category' ? categoryRef : next === 'clue' ? clueRef : responseRef
    target.current?.focus()
  }

  return (
    <div className={styles['final']}>
      <div className={styles['finalFields']}>
        <label className={styles['field']}>
          <span className={styles['label']}>{t('create.final_openpardy.category_label')}</span>
          <UnfilledIndicator
            isUnfilled={containsField(fields, 'finalCategory', at)}
            className={styles['finalCategory']}
          >
            <input
              ref={categoryRef}
              className={styles['textField']}
              value={final.category}
              placeholder={t('create.final_openpardy.category_placeholder')}
              aria-label={t('create.final_openpardy.category_accessibility')}
              onChange={(event) => {
                onChange({ ...final, category: event.target.value })
              }}
              onBlur={(event) => {
                commitCategory(event.target.value)
              }}
              onKeyDown={(event) => {
                move('category', event)
              }}
            />
          </UnfilledIndicator>
        </label>
        <label className={styles['field']}>
          <span className={styles['label']}>{t('create.question.clue_label')}</span>
          <UnfilledIndicator isUnfilled={containsField(fields, 'finalClue', at)}>
            <textarea
              ref={clueRef}
              className={`${styles['textField']} ${styles['textArea']}`}
              value={final.clue}
              placeholder={t('create.final_openpardy.clue_placeholder')}
              aria-label={t('create.final_openpardy.clue_accessibility')}
              onChange={(event) => {
                onChange({ ...final, clue: event.target.value })
              }}
              onBlur={(event) => {
                commitClue(event.target.value)
              }}
              onKeyDown={(event) => {
                move('clue', event)
              }}
            />
          </UnfilledIndicator>
        </label>
        <label className={styles['field']}>
          <span className={styles['label']}>{t('create.question.response_label')}</span>
          <UnfilledIndicator isUnfilled={containsField(fields, 'finalAnswer', at)}>
            <textarea
              ref={responseRef}
              className={`${styles['textField']} ${styles['textArea']}`}
              value={final.response}
              placeholder={t('create.final_openpardy.response_placeholder')}
              aria-label={t('create.final_openpardy.response_accessibility')}
              onChange={(event) => {
                onChange({ ...final, response: event.target.value })
              }}
              onBlur={(event) => {
                commitResponse(event.target.value)
              }}
              onKeyDown={(event) => {
                move('response', event)
              }}
            />
          </UnfilledIndicator>
        </label>
      </div>
    </div>
  )
}
