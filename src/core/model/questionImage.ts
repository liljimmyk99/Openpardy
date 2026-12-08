/**
 * The optional picture shown with a question's clue on the Display only. `path` is its place
 * in a board package (`images/<name>`); `data` holds the encoded bytes once loaded, and is
 * missing when the package referenced an image that wasn't there (the Display then shows a
 * placeholder). Decoding happens in the renderer. Board files write only the path
 * (`boardFile.ts`); auto-saves embed the bytes as base64 (`snapshotCodec.ts`).
 */
export interface QuestionImage {
  readonly path: string
  readonly data?: Uint8Array
}
