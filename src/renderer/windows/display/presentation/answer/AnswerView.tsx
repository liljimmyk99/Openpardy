import type { Question } from '../../../../../core/model/question'
import shared from '../Presentation.module.css'
import styles from './AnswerView.module.css'

/** The correct response on the TV (Macpardy `AnswerView`). */
export function AnswerView({ question }: { readonly question: Question }) {
  return (
    <div className={shared['cluePanel']}>
      <p className={`${shared['bigText']} ${styles['response']}`}>{question.response}</p>
    </div>
  )
}
