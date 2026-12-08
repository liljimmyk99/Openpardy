/** The first-time walkthrough's pages, in order (Macpardy `WalkthroughStep`). */
import type { TranslationKey } from '../i18n/translator'

export type WalkthroughStep = 'welcome' | 'startGame' | 'connectBuzzers' | 'runGame' | 'createBoard'

export const WALKTHROUGH_STEPS: readonly WalkthroughStep[] = [
  'welcome',
  'startGame',
  'connectBuzzers',
  'runGame',
  'createBoard',
]

const STEMS: Readonly<Record<WalkthroughStep, string>> = {
  welcome: 'walkthrough.welcome',
  startGame: 'walkthrough.start_game',
  connectBuzzers: 'walkthrough.buzzers',
  runGame: 'walkthrough.run_game',
  createBoard: 'walkthrough.create',
}

const TIP_COUNTS: Readonly<Record<WalkthroughStep, number>> = {
  welcome: 0,
  startGame: 3,
  connectBuzzers: 4,
  runGame: 3,
  createBoard: 2,
}

export function stepTitleKey(step: WalkthroughStep): TranslationKey {
  return `${STEMS[step]}.title` as TranslationKey
}

export function stepBodyKey(step: WalkthroughStep): TranslationKey {
  return `${STEMS[step]}.body` as TranslationKey
}

export function stepTipKeys(step: WalkthroughStep): TranslationKey[] {
  return Array.from(
    { length: TIP_COUNTS[step] },
    (_, index) => `${STEMS[step]}.tip${index + 1}` as TranslationKey,
  )
}

/** Only the buzzer page offers to open the OS network / firewall settings. */
export function hasFirewallAction(step: WalkthroughStep): boolean {
  return step === 'connectBuzzers'
}

export function nextStep(step: WalkthroughStep): WalkthroughStep | undefined {
  return WALKTHROUGH_STEPS[WALKTHROUGH_STEPS.indexOf(step) + 1]
}

export function previousStep(step: WalkthroughStep): WalkthroughStep | undefined {
  const index = WALKTHROUGH_STEPS.indexOf(step)
  return index > 0 ? WALKTHROUGH_STEPS[index - 1] : undefined
}

export function isFirstStep(step: WalkthroughStep): boolean {
  return previousStep(step) === undefined
}

export function isLastStep(step: WalkthroughStep): boolean {
  return nextStep(step) === undefined
}
