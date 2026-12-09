import { describe, expect, it } from 'vitest'
import { captureLogs } from '../../core/logging/captureLogs'
import { createLogger, discardLogs } from '../../core/logging/logger'
import { fixedClock } from '../../core/util/clock'
import { makeTestDraft } from '../testing/boards'
import { EditorSession } from './EditorSession'

const makeSession = () =>
  new EditorSession(createLogger('control', { clock: fixedClock(), sink: discardLogs }))

describe('EditorSession', () => {
  it('hands a queued board to the editor once', () => {
    const session = makeSession()
    const draft = makeTestDraft()
    session.edit({ draft, isExisting: true, suggestedFilename: 'A copy.json' })
    expect(session.takePending()).toEqual({
      draft,
      isExisting: true,
      suggestedFilename: 'A copy.json',
    })
    expect(session.takePending()).toBeUndefined()
  })

  it('keeps one close request at a time and answers a quit', () => {
    const session = makeSession()
    const answers: boolean[] = []
    expect(session.requestClose('quitApp', (proceed) => answers.push(proceed))).toBe(true)
    expect(session.requestClose('closeWindow')).toBe(false)
    expect(session.finishClose(false)).toBe('quitApp')
    expect(answers).toEqual([false])
    expect(session.closeRequest).toBeUndefined()
  })

  it('a close that goes ahead clears unsaved edits', () => {
    const session = makeSession()
    session.setUnsavedEdits(true)
    session.requestClose('closeWindow')
    session.finishClose(true)
    expect(session.hasUnsavedEdits).toBe(false)
  })

  it('hands the saved boards to Play Now once', () => {
    const session = makeSession()
    session.noteSaved([])
    expect(session.takeSavedBoards()).toEqual([])
    expect(session.takeSavedBoards()).toBeUndefined()
  })

  it('logs titles, never clue text', () => {
    const session = makeSession()
    const draft = makeTestDraft()
    const log = captureLogs(() => {
      session.edit({ draft, isExisting: false })
    })
    const clue = draft.round1Categories[0]?.questions[0]?.clue ?? ''
    expect(clue).not.toBe('')
    expect(log.messages.some((message) => message.includes(clue))).toBe(false)
  })
})
