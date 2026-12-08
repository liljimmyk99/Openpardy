import { useEffect, useState } from 'react'
import {
  WALKTHROUGH_STEPS,
  isLastStep,
  nextStep,
  previousStep,
  stepTitleKey,
  type WalkthroughStep,
} from '../../../../core/walkthrough/steps'
import buttons from '../../../components/shared/buttons.module.css'
import { LoggedButton } from '../../../components/shared/logging/LoggedButton'
import { send } from '../../../hooks/useApp'
import { t } from '../../../i18n/t'
import { useLogPresentation } from '../../../logging/hooks'
import { ProgressDots } from './components/ProgressDots'
import { StepCard } from './components/StepCard'
import styles from './Walkthrough.module.css'

/**
 * The first-time tour (Macpardy `WalkthroughView`). Skip or Done marks it seen; it opens again
 * from "Take the tour". The buzzer page's "open network settings" button arrives with the
 * per-OS walkthrough content in #8.
 */
export function Walkthrough() {
  const [step, setStep] = useState<WalkthroughStep>('welcome')
  useLogPresentation('Walkthrough', true)
  const finish = () => {
    send({ type: 'finishWalkthrough' })
  }
  const next = nextStep(step)
  const previous = previousStep(step)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      send({ type: 'finishWalkthrough' })
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  return (
    <div className={styles['scrim']}>
      <section
        role="dialog"
        aria-modal="true"
        aria-label={t(stepTitleKey(step))}
        className={styles['sheet']}
      >
        <ProgressDots current={WALKTHROUGH_STEPS.indexOf(step)} total={WALKTHROUGH_STEPS.length} />
        <StepCard key={step} step={step} />
        <footer className={styles['footer']}>
          {!isLastStep(step) && (
            <LoggedButton
              location={`Walkthrough › ${step} › Skip`}
              className={`${buttons['button']} ${buttons['borderless']} ${styles['skip']}`}
              onClick={finish}
            >
              {t('walkthrough.button.skip')}
            </LoggedButton>
          )}
          <span className={styles['spacer']} />
          {previous !== undefined && (
            <LoggedButton
              location={`Walkthrough › ${step} › Back`}
              className={`${buttons['button']} ${buttons['large']}`}
              onClick={() => {
                setStep(previous)
              }}
            >
              {t('walkthrough.button.back')}
            </LoggedButton>
          )}
          {next !== undefined ? (
            <LoggedButton
              location={`Walkthrough › ${step} › Next`}
              className={`${buttons['button']} ${buttons['gold']} ${buttons['large']}`}
              autoFocus
              onClick={() => {
                setStep(next)
              }}
            >
              {t('walkthrough.button.next')}
            </LoggedButton>
          ) : (
            <LoggedButton
              location={`Walkthrough › ${step} › Done`}
              className={`${buttons['button']} ${buttons['gold']} ${buttons['large']}`}
              autoFocus
              onClick={finish}
            >
              {t('walkthrough.button.done')}
            </LoggedButton>
          )}
        </footer>
      </section>
    </div>
  )
}
