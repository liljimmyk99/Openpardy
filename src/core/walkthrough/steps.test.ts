import { describe, expect, it } from 'vitest'
import en from '../../../locales/en.json'
import {
  WALKTHROUGH_STEPS,
  hasFirewallAction,
  isFirstStep,
  isLastStep,
  nextStep,
  previousStep,
  stepBodyKey,
  stepTipKeys,
  stepTitleKey,
} from './steps'

const catalog: Readonly<Record<string, string>> = en

describe('walkthrough steps (WalkthroughTests)', () => {
  it('runs from welcome to create', () => {
    expect(WALKTHROUGH_STEPS[0]).toBe('welcome')
    expect(WALKTHROUGH_STEPS.at(-1)).toBe('createBoard')
  })

  it('stops navigation at both ends', () => {
    expect(previousStep('welcome')).toBeUndefined()
    expect(nextStep('welcome')).toBe('startGame')
    expect(nextStep('createBoard')).toBeUndefined()
    expect(isFirstStep('welcome')).toBe(true)
    expect(isLastStep('createBoard')).toBe(true)
  })

  it('has every key in the string catalog', () => {
    for (const step of WALKTHROUGH_STEPS) {
      for (const key of [stepTitleKey(step), stepBodyKey(step), ...stepTipKeys(step)]) {
        expect(catalog[key], key).toBeDefined()
      }
    }
  })

  it('gives only the buzzer step the firewall action', () => {
    expect(WALKTHROUGH_STEPS.filter(hasFirewallAction)).toEqual(['connectBuzzers'])
  })
})
