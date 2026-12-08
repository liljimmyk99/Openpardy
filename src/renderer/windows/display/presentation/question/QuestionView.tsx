import { useEffect } from 'react'
import type { GameTimerState } from '../../../../../core/game/gameTimer'
import type { Question } from '../../../../../core/model/question'
import { send } from '../../../../hooks/useApp'
import { useImageUrl } from '../../../../hooks/useImageUrl'
import { t } from '../../../../i18n/t'
import shared from '../Presentation.module.css'
import { Countdown } from '../timer/Countdown'
import styles from './QuestionView.module.css'

interface QuestionViewProps {
  readonly question: Question
  readonly categoryTitle: string | undefined
  readonly timer: GameTimerState
}

/**
 * A clue on the TV (Macpardy `QuestionView`): category, value, the picture if any, the clue and
 * the timer, which starts when the clue appears here.
 */
export function QuestionView({ question, categoryTitle, timer }: QuestionViewProps) {
  useEffect(() => {
    send({ type: 'startTimer' })
  }, [])
  const hasImage = question.image !== undefined
  return (
    <div className={`${shared['cluePanel']} ${hasImage ? styles['withImage'] : ''}`}>
      {categoryTitle !== undefined && <span className={styles['category']}>{categoryTitle}</span>}
      <span className={styles['value']}>{t('common.dollars', [question.value])}</span>
      {hasImage && <QuestionImage questionId={question.id} />}
      <p className={`${shared['bigText']} ${hasImage ? styles['clueWithImage'] : ''}`}>
        {question.clue}
      </p>
      <Countdown timer={timer} />
    </div>
  )
}

function QuestionImage({ questionId }: { readonly questionId: string }) {
  const image = useImageUrl(questionId, true)
  return (
    <div className={styles['imageBox']}>
      {image.status === 'ready' && (
        <img
          className={styles['image']}
          src={image.url}
          alt={t('display.question.image_accessibility')}
        />
      )}
      {image.status === 'unavailable' && (
        <div className={styles['placeholder']}>
          <span aria-hidden="true">🖼</span>
          {t('question.image_unavailable')}
        </div>
      )}
    </div>
  )
}
