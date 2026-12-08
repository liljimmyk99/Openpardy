import type { Question } from './question'

export interface Category {
  readonly id: string
  readonly title: string
  readonly questions: readonly Question[]
}

/** "'Rivers' (5 clues)". */
export function describeCategory(category: Category): string {
  return `'${category.title}' (${category.questions.length} clues)`
}
