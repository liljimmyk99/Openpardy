import { describe, expect, it } from 'vitest'
import { FinalWagerBook } from './finalWagerBook'
import { decodeClientMessage, serverMessageJson } from './messages'

const rich = 'TEAM-RICH'
const broke = 'TEAM-BROKE'

function openBook(): FinalWagerBook {
  const book = new FinalWagerBook()
  book.open({ [rich]: 1200, [broke]: 0 }, {})
  return book
}

describe('FinalWagerBook', () => {
  it('rejects wagers while closed', () => {
    const book = new FinalWagerBook()
    expect(book.submit(rich, 100)).toEqual({ kind: 'rejected', reason: 'notOpen' })
  })

  it('accepts a wager up to the max', () => {
    expect(openBook().submit(rich, 1200)).toEqual({ kind: 'accepted', amount: 1200 })
  })

  it('rejects wagers above the max and below zero', () => {
    const book = openBook()
    expect(book.submit(rich, 1201)).toEqual({ kind: 'rejected', reason: 'overMax' })
    expect(book.submit(rich, -1)).toEqual({ kind: 'rejected', reason: 'negative' })
    expect(book.info(rich)?.wager).toBeUndefined()
  })

  it('locks the second submission but lets the host edit', () => {
    const book = openBook()
    book.submit(rich, 300)
    expect(book.submit(rich, 400)).toEqual({ kind: 'rejected', reason: 'locked' })
    expect(book.hostSet(rich, 400)).toBe(400)
    expect(book.info(rich)?.wager).toBe(400)
  })

  it('clamps a host wager to the max', () => {
    expect(openBook().hostSet(rich, 99_999)).toBe(1200)
  })

  it('does not let an excluded team wager', () => {
    const book = openBook()
    expect(book.submit(broke, 0)).toEqual({ kind: 'rejected', reason: 'notEligible' })
    expect(book.hostSet(broke, 10)).toBeUndefined()
    expect(book.info(broke)).toEqual({ eligible: false, max: 0 })
  })

  it('allows a new submission after the host clears the wager', () => {
    const book = openBook()
    book.submit(rich, 300)
    book.hostClear(rich)
    expect(book.submit(rich, 500)).toEqual({ kind: 'accepted', amount: 500 })
  })

  it('keeps existing wagers of eligible teams when reopened', () => {
    const book = new FinalWagerBook()
    book.open({ [rich]: 1200, [broke]: 0 }, { [rich]: 700, [broke]: 50 })
    expect(book.info(rich)?.wager).toBe(700)
    expect(book.info(broke)?.wager).toBeUndefined()
  })

  it('forgets everything when closed', () => {
    const book = openBook()
    book.close()
    expect(book.isOpen).toBe(false)
    expect(book.info(rich)).toBeUndefined()
  })

  describe('wire format', () => {
    it('decodes submitWager', () => {
      expect(decodeClientMessage('{"type":"submitWager","amount":250}')).toEqual({
        type: 'submitWager',
        amount: 250,
      })
    })

    it('encodes the wager messages', () => {
      expect(serverMessageJson({ type: 'wagerInfo', info: { eligible: true, max: 900 } })).toEqual({
        type: 'wagerInfo',
        payload: { eligible: true, max: 900 },
      })
      expect(serverMessageJson({ type: 'wagerRejected', reason: 'overMax' })).toEqual({
        type: 'wagerRejected',
        payload: { reason: 'overMax' },
      })
      expect(serverMessageJson({ type: 'wagerLocked', wager: 5 })).toEqual({
        type: 'wagerLocked',
        payload: { wager: 5 },
      })
      expect(serverMessageJson({ type: 'wagerClosed' })).toEqual({ type: 'wagerClosed' })
    })
  })
})
