import type { GameTimerState } from '../../../../../../core/game/gameTimer'
import { formatShortcut } from '../../../../../../core/shortcuts/formatter'
import buttons from '../../../../../components/shared/buttons.module.css'
import { LoggedButton } from '../../../../../components/shared/logging/LoggedButton'
import { isMac, send } from '../../../../../hooks/useApp'
import { useTimerRemaining } from '../../../../../hooks/useTimerRemaining'
import { t } from '../../../../../i18n/t'
import { timerProgress } from '../../controlView.helpers'
import styles from './TimerControls.module.css'

const SIZE = 150
const STROKE = 12
const RADIUS = (SIZE - STROKE) / 2
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

/** The question timer's ring and buttons (Macpardy `TimerControlsView`). */
export function TimerControls({ timer }: { readonly timer: GameTimerState }) {
  const remaining = useTimerRemaining(timer)
  const seconds = Math.ceil(remaining / 1000)
  const progress = timerProgress(timer.startingMs, remaining)
  return (
    <section className={styles['panel']}>
      <div
        className={styles['ring']}
        role="timer"
        aria-label={t('control.timer.seconds_left', [seconds])}
      >
        <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true">
          <circle
            className={styles['track']}
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            strokeWidth={STROKE}
          />
          <circle
            className={styles['progress']}
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            strokeWidth={STROKE}
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={CIRCUMFERENCE * (1 - progress)}
            transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
          />
        </svg>
        <span className={styles['seconds']}>{seconds}</span>
      </div>
      <div className={styles['buttons']}>
        <LoggedButton
          location="Control › Timer › −5"
          className={`${buttons['button']} ${buttons['large']}`}
          title={`${t('menu.game.timer.minus_5')} (${formatShortcut('timerMinus5', isMac)})`}
          onClick={() => {
            send({ type: 'addTimerSeconds', seconds: -5 })
          }}
        >
          {t('control.timer.adjustment.minus_5')}
        </LoggedButton>
        <LoggedButton
          location={`Control › Timer › ${timer.running ? 'Pause' : 'Start'}`}
          className={`${buttons['button']} ${buttons['large']}`}
          aria-label={t(timer.running ? 'control.timer.pause' : 'control.timer.start')}
          title={`${t(timer.running ? 'menu.game.timer.pause' : 'menu.game.timer.start')} (${formatShortcut('toggleTimer', isMac)})`}
          onClick={() => {
            send({ type: timer.running ? 'pauseTimer' : 'startTimer' })
          }}
        >
          {timer.running ? '❚❚' : '▶'}
        </LoggedButton>
        <LoggedButton
          location="Control › Timer › Reset"
          className={`${buttons['button']} ${buttons['large']}`}
          aria-label={t('control.timer.reset')}
          title={`${t('menu.game.timer.reset')} (${formatShortcut('resetTimer', isMac)})`}
          onClick={() => {
            send({ type: 'resetTimer' })
          }}
        >
          ↺
        </LoggedButton>
        <LoggedButton
          location="Control › Timer › +5"
          className={`${buttons['button']} ${buttons['large']}`}
          title={`${t('menu.game.timer.plus_5')} (${formatShortcut('timerPlus5', isMac)})`}
          onClick={() => {
            send({ type: 'addTimerSeconds', seconds: 5 })
          }}
        >
          {t('control.timer.adjustment.plus_5')}
        </LoggedButton>
      </div>
    </section>
  )
}
