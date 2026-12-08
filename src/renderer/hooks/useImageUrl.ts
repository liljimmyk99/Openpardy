import { useEffect, useState } from 'react'

/** Blob URLs by question id; a board's pictures are fetched once per window. */
const urls = new Map<string, Promise<string | undefined>>()

function imageUrl(questionId: string): Promise<string | undefined> {
  let url = urls.get(questionId)
  if (url === undefined) {
    url = window.openpardy.game
      .questionImage(questionId)
      .then((bytes) =>
        bytes === undefined ? undefined : URL.createObjectURL(new Blob([new Uint8Array(bytes)])),
      )
      .catch(() => undefined)
    urls.set(questionId, url)
  }
  return url
}

export type ImageState =
  | { readonly status: 'none' }
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly url: string }
  | { readonly status: 'unavailable' }

/**
 * The picture of a question that has one. `unavailable` when the board named a picture that
 * wasn't in the file; the Display then shows a placeholder.
 */
export function useImageUrl(questionId: string | undefined, hasImage: boolean): ImageState {
  const [loaded, setLoaded] = useState<{ id: string; url: string | undefined }>()
  const wanted = hasImage ? questionId : undefined
  useEffect(() => {
    if (wanted === undefined) return
    let active = true
    void imageUrl(wanted).then((url) => {
      if (active) setLoaded({ id: wanted, url })
    })
    return () => {
      active = false
    }
  }, [wanted])
  if (wanted === undefined) return { status: 'none' }
  if (loaded?.id !== wanted) return { status: 'loading' }
  return loaded.url === undefined ? { status: 'unavailable' } : { status: 'ready', url: loaded.url }
}
