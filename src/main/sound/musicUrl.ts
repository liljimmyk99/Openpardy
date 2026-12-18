// The `openpardy-music:` scheme that serves the host's own track to the Control window (pages
// can't read `<userData>`). It serves that one file and nothing else.

export const MUSIC_SCHEME = 'openpardy-music'

/** The address the Control window plays the custom track from; `revision` busts the cache. */
export function customTrackUrl(revision: number): string {
  return `${MUSIC_SCHEME}://custom/${revision}`
}

/** The file to serve for `requestUrl`: the kept track for a custom-track address, else none. */
export function musicFileFor(
  requestUrl: string,
  trackPath: string | undefined,
): string | undefined {
  try {
    const url = new URL(requestUrl)
    return url.protocol === `${MUSIC_SCHEME}:` && url.host === 'custom' ? trackPath : undefined
  } catch {
    return undefined
  }
}
