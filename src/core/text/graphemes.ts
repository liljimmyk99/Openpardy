/**
 * User-perceived characters, as Swift's `String.count` and `prefix(_:)` count them, so limits
 * and logged lengths match Macpardy (an emoji or an accented letter counts once).
 */
const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' })

export function graphemeLength(text: string): number {
  return Array.from(segmenter.segment(text)).length
}

/** The first `max` characters of `text`. */
export function prefixGraphemes(text: string, max: number): string {
  if (max <= 0) return ''
  let result = ''
  let count = 0
  for (const { segment } of segmenter.segment(text)) {
    if (count === max) break
    result += segment
    count++
  }
  return result
}
