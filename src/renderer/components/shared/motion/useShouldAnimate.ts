// Whether the Display animates (Macpardy `AppSettings.shouldAnimate`): the Settings switch is on
// and the OS doesn't ask for reduced motion. Both are followed live.
import { useSyncExternalStore } from 'react'
import { shouldAnimate } from '../../../../core/settings/appSettings'
import { useSettingsView } from '../../../hooks/useSettings'

const REDUCE_MOTION = '(prefers-reduced-motion: reduce)'

function subscribeReduceMotion(listener: () => void): () => void {
  const query = window.matchMedia(REDUCE_MOTION)
  query.addEventListener('change', listener)
  return () => {
    query.removeEventListener('change', listener)
  }
}

const reduceMotion = (): boolean => window.matchMedia(REDUCE_MOTION).matches

export function useShouldAnimate(): boolean {
  // Until main sends the settings, the default (on) applies.
  const setting = useSettingsView()?.display.animationsEnabled ?? true
  return shouldAnimate(setting, useSyncExternalStore(subscribeReduceMotion, reduceMotion))
}
