// A phone's user agent in a few words for the log (BuzzerCore `UserAgentSummary`):
// "Safari 18 on iOS 18.1".

/** Checked in order: most browsers also claim to be Safari and Chrome. */
const BROWSER_TOKENS: readonly (readonly [token: string, name: string])[] = [
  ['EdgiOS/', 'Edge'],
  ['EdgA/', 'Edge'],
  ['Edg/', 'Edge'],
  ['OPR/', 'Opera'],
  ['OPiOS/', 'Opera'],
  ['SamsungBrowser/', 'Samsung Internet'],
  ['CriOS/', 'Chrome'],
  ['FxiOS/', 'Firefox'],
  ['Firefox/', 'Firefox'],
  ['Chrome/', 'Chrome'],
]

export function shortenUserAgent(userAgent: string | undefined): string {
  if (userAgent === undefined || userAgent === '') return 'unknown browser'
  const browser = browserIn(userAgent) ?? 'Unknown browser'
  const os = operatingSystemIn(userAgent)
  return os === undefined ? browser : `${browser} on ${os}`
}

function browserIn(ua: string): string | undefined {
  for (const [token, name] of BROWSER_TOKENS) {
    const version = majorVersion(token, ua)
    if (version !== undefined) return `${name} ${version}`
  }
  if (ua.includes('Safari/')) {
    const version = majorVersion('Version/', ua)
    return version === undefined ? 'Safari' : `Safari ${version}`
  }
  return undefined
}

function operatingSystemIn(ua: string): string | undefined {
  const ipad = ua.includes('iPad') ? osVersion('CPU OS ', ua) : undefined
  if (ipad !== undefined) return `iPadOS ${ipad}`
  const ios = osVersion('iPhone OS ', ua)
  if (ios !== undefined) return `iOS ${ios}`
  const android = osVersion('Android ', ua)
  if (android !== undefined) return `Android ${android}`
  if (ua.includes('Android')) return 'Android'
  if (ua.includes('CrOS')) return 'ChromeOS'
  if (ua.includes('Mac OS X') || ua.includes('Macintosh')) return 'macOS'
  if (ua.includes('Windows')) return 'Windows'
  if (ua.includes('Linux')) return 'Linux'
  return undefined
}

/** "18" from "Version/18.1.1 …" when `token` is "Version/". */
function majorVersion(token: string, ua: string): string | undefined {
  const start = ua.indexOf(token)
  if (start < 0) return undefined
  const digits = /^[0-9]+/.exec(ua.slice(start + token.length))?.[0]
  return digits
}

/** "18.1" from "iPhone OS 18_1_1 like …" (major.minor, underscores as dots). */
function osVersion(token: string, ua: string): string | undefined {
  const start = ua.indexOf(token)
  if (start < 0) return undefined
  const raw = /^[0-9_.]*/.exec(ua.slice(start + token.length))?.[0] ?? ''
  const parts = raw
    .split(/[_.]/)
    .filter((part) => part !== '')
    .slice(0, 2)
  const [first, second] = parts
  if (first === undefined) return undefined
  return second !== undefined && second !== '0' ? `${first}.${second}` : first
}
