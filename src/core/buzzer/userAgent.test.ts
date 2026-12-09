import { describe, expect, it } from 'vitest'
import { shortenUserAgent } from './userAgent'

describe('shortenUserAgent', () => {
  it('reads Safari on iPhone', () => {
    expect(
      shortenUserAgent(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1.1 Mobile/15E148 Safari/604.1',
      ),
    ).toBe('Safari 18 on iOS 18.1')
  })

  it('reads Chrome and Firefox on iPhone', () => {
    expect(
      shortenUserAgent(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0.6723.90 Mobile/15E148 Safari/604.1',
      ),
    ).toBe('Chrome 130 on iOS 17')
    expect(
      shortenUserAgent(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/132.0 Mobile/15E148 Safari/605.1.15',
      ),
    ).toBe('Firefox 132 on iOS 18.2')
  })

  it('reads an iPad', () => {
    expect(
      shortenUserAgent(
        'Mozilla/5.0 (iPad; CPU OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Mobile/15E148 Safari/604.1',
      ),
    ).toBe('Safari 17 on iPadOS 17.6')
  })

  it('reads Chrome and Samsung Internet on Android', () => {
    expect(
      shortenUserAgent(
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36',
      ),
    ).toBe('Chrome 130 on Android 14')
    expect(
      shortenUserAgent(
        'Mozilla/5.0 (Linux; Android 13; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36',
      ),
    ).toBe('Samsung Internet 26 on Android 13')
  })

  it('reads desktop browsers', () => {
    expect(
      shortenUserAgent(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0',
      ),
    ).toBe('Edge 130 on macOS')
    expect(
      shortenUserAgent(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:132.0) Gecko/20100101 Firefox/132.0',
      ),
    ).toBe('Firefox 132 on Windows')
  })

  it('handles a missing or unknown user agent', () => {
    expect(shortenUserAgent(undefined)).toBe('unknown browser')
    expect(shortenUserAgent('')).toBe('unknown browser')
    expect(shortenUserAgent('curl/8.4.0')).toBe('Unknown browser')
  })
})
