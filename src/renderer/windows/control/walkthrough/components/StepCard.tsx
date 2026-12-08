import {
  stepBodyKey,
  stepTipKeys,
  stepTitleKey,
  type WalkthroughStep,
} from '../../../../../core/walkthrough/steps'
import { t } from '../../../../i18n/t'
import styles from './StepCard.module.css'

/** Symbols standing in for Macpardy's SF Symbols. */
const ICONS: Record<WalkthroughStep, string> = {
  welcome: '✦',
  startGame: '▶',
  connectBuzzers: '📱',
  runGame: '▦',
  createBoard: '✎',
}

/** One walkthrough page: icon, title, body and tips (Macpardy `WalkthroughStepCard`). */
export function StepCard({ step }: { readonly step: WalkthroughStep }) {
  const tips = stepTipKeys(step)
  return (
    <article className={styles['card']}>
      <span className={styles['icon']} aria-hidden="true">
        {ICONS[step]}
      </span>
      <h2 className={styles['title']}>{t(stepTitleKey(step))}</h2>
      <p className={styles['body']}>{t(stepBodyKey(step))}</p>
      {tips.length > 0 && (
        <ul className={styles['tips']}>
          {tips.map((key) => (
            <li key={key} className={styles['tip']}>
              <span className={styles['check']} aria-hidden="true">
                ✓
              </span>
              <span>{t(key)}</span>
            </li>
          ))}
        </ul>
      )}
    </article>
  )
}
