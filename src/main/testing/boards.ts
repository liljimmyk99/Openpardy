// Board fixtures shared by the main-process board tests (Macpardy BoardLoaderTests helpers).
import { makeBoards, type BoardDraft } from '../../core/board/boardDraft'
import type { DraftCategory } from '../../core/board/draftModels'
import { testTranslate } from '../../core/game/testing'
import type { OpenpardyBoard } from '../../core/model/board'
import { ROUND1_VALUES, ROUND2_VALUES } from '../../core/model/boardDefaults'
import { sequentialIds } from '../../core/util/ids'

export const t = testTranslate
export const deps = () => ({ t, newId: sequentialIds() })

/** A full editor game. Daily Doubles on round 1 (0, 2) and round 2 (3, 4). */
export function makeTestDraft(title = 'Trivia Night', image?: Uint8Array): BoardDraft {
  const newId = sequentialIds('AAAAAAAA')
  const categories = (round: number, values: readonly number[]): DraftCategory[] =>
    [1, 2, 3, 4, 5, 6].map((c) => ({
      id: newId(),
      title: `R${round} Cat ${c}`,
      questions: values.map((value, row) => ({
        value,
        clue: `Clue ${round}-${c}-${value}`,
        response: `Answer ${round}-${c}-${value}`,
        isDailyDouble:
          (round === 1 && c === 1 && row === 2) || (round === 2 && c === 4 && row === 4),
        ...(image !== undefined && round === 1 && c === 2 && row === 3
          ? { image: { path: 'images/source.png', data: image } }
          : {}),
      })),
    }))
  return {
    title,
    round1Title: 'Warm Up',
    round1Categories: categories(1, ROUND1_VALUES),
    round1Values: ROUND1_VALUES,
    round2Title: 'Turning Up the Heat',
    round2Categories: categories(2, ROUND2_VALUES),
    round2Values: ROUND2_VALUES,
    finalTitle: 'The Last Word',
    finalOpenpardy: { category: 'Final Cat', clue: 'Final clue', response: 'Final answer' },
  }
}

export const makeTestBoards = (image?: Uint8Array): OpenpardyBoard[] =>
  makeBoards(makeTestDraft('Trivia Night', image), deps())

/** Board content without ids, so boards built at different times compare. */
export function content(boards: readonly OpenpardyBoard[]): string[] {
  return boards.flatMap((board) => [
    `board ${board.title} ${board.round}`,
    ...board.categories.flatMap((category) => [
      `  category ${category.title}`,
      ...category.questions.map(
        (q) =>
          `    ${q.value} | ${q.clue} | ${q.response} | dd=${q.isDailyDouble} | image=${q.image?.data?.length ?? -1}`,
      ),
    ]),
  ])
}

/** Replaces one question, by board, category and question index. */
export function withQuestion(
  boards: readonly OpenpardyBoard[],
  [b, c, q]: readonly [number, number, number],
  change: (
    question: OpenpardyBoard['categories'][number]['questions'][number],
  ) => OpenpardyBoard['categories'][number]['questions'][number],
): OpenpardyBoard[] {
  return boards.map((board, bi) =>
    bi !== b
      ? board
      : {
          ...board,
          categories: board.categories.map((category, ci) =>
            ci !== c
              ? category
              : {
                  ...category,
                  questions: category.questions.map((question, qi) =>
                    qi === q ? change(question) : question,
                  ),
                },
          ),
        },
  )
}
