import { Fragment } from 'react'
import type { BoardDraft } from '../../../../../core/board/boardDraft'
import { containsField, type UnfilledField } from '../../../../../core/board/unfilledField'
import styles from '../../BoardEditor.module.css'
import {
  roundCategories,
  tileIsUnfilled,
  tileStatus,
  type BoardRoundIndex,
  type QuestionPosition,
} from '../../boardEditor.helpers'
import { EditableCategoryHeader } from '../titles/EditableCategoryHeader'
import { QuestionTile } from './QuestionTile'

/** A round's 6 × 5 grid: category headers, then one row of tiles per value (Macpardy `DraftBoard`). */
export function DraftBoard({
  draft,
  round,
  fields,
  onRenameCategory,
  onOpenQuestion,
}: {
  readonly draft: BoardDraft
  readonly round: BoardRoundIndex
  readonly fields: readonly UnfilledField[]
  readonly onRenameCategory: (category: number, title: string) => void
  readonly onOpenQuestion: (at: QuestionPosition) => void
}) {
  const categories = roundCategories(draft, round)
  const rows = categories[0]?.questions.length ?? 0
  return (
    <div className={styles['boardScroll']}>
      <div className={styles['grid']} role="grid">
        {categories.map((category, c) => (
          <EditableCategoryHeader
            key={category.id}
            title={category.title}
            number={c + 1}
            isUnfilled={containsField(fields, 'category', { round, category: c })}
            onChange={(title) => {
              onRenameCategory(c, title)
            }}
          />
        ))}
        {Array.from({ length: rows }, (_, row) => (
          <Fragment key={row}>
            {categories.map((category, c) => {
              const question = category.questions[row]
              if (question === undefined) return null
              const at = { round, category: c, row }
              return (
                <QuestionTile
                  key={`${category.id}-${row}`}
                  question={question}
                  categoryTitle={category.title}
                  status={tileStatus(question, fields, at)}
                  isUnfilled={tileIsUnfilled(fields, at)}
                  location={`Editor › Round ${round + 1} › Category ${c + 1} › $${question.value}`}
                  onOpen={() => {
                    onOpenQuestion(at)
                  }}
                />
              )
            })}
          </Fragment>
        ))}
      </div>
    </div>
  )
}
