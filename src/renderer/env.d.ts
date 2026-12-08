/// <reference types="vite/client" />
import type { OpenpardyApi } from '../shared/api'

declare global {
  interface Window {
    readonly openpardy: OpenpardyApi
  }
}

export {}
