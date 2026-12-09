import buttons from './buttons.module.css'
import { LoggedButton } from './logging/LoggedButton'
import styles from './Stepper.module.css'

export interface StepperProps {
  /** The text beside the buttons, value included: "Question timer: 15 s". */
  readonly label: string
  readonly value: number
  readonly min: number
  readonly max: number
  readonly step?: number
  /** For the `tap:` lines: `Settings › Game › Question timer`. */
  readonly location: string
  readonly onChange: (value: number) => void
}

/** A labelled − / + stepper (SwiftUI `Stepper`). The value stays in `min...max`. */
export function Stepper({ label, value, min, max, step = 1, location, onChange }: StepperProps) {
  return (
    <div className={styles['stepper']} role="group" aria-label={label}>
      <span className={styles['label']}>{label}</span>
      <span className={styles['buttons']}>
        <LoggedButton
          location={`${location} › Decrease`}
          className={`${buttons['button']} ${styles['button']}`}
          aria-label={`${label} −`}
          disabled={value <= min}
          onClick={() => {
            onChange(Math.max(min, value - step))
          }}
        >
          −
        </LoggedButton>
        <LoggedButton
          location={`${location} › Increase`}
          className={`${buttons['button']} ${styles['button']}`}
          aria-label={`${label} +`}
          disabled={value >= max}
          onClick={() => {
            onChange(Math.min(max, value + step))
          }}
        >
          +
        </LoggedButton>
      </span>
    </div>
  )
}
