import { contextBridge } from 'electron'
import type { OpenpardyApi } from '../shared/api'

const api: OpenpardyApi = {
  platform: process.platform,
}

contextBridge.exposeInMainWorld('openpardy', api)
