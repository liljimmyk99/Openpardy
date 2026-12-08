/**
 * The API the preload exposes as `window.openpardy`. Type-only: the IPC contract lives in
 * src/shared so main, preload and renderer agree on it.
 */
export interface OpenpardyApi {
  /** `process.platform` of the host: `darwin`, `win32` or `linux`. */
  readonly platform: string
}
