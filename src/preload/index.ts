import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { OpenpardyApi } from '../shared/api'
import { IpcChannel, type BuiltInGameItem, type PlayFileResult } from '../shared/ipc'

/** Adds a listener for a main → window channel; returns a function that removes it. */
function listen(channel: string, listener: (payload: never) => void): () => void {
  // Main is the only sender on these channels, so the payload has the channel's type.
  const handler = (_event: IpcRendererEvent, payload: unknown) => {
    listener(payload as never)
  }
  ipcRenderer.on(channel, handler)
  return () => {
    ipcRenderer.removeListener(channel, handler)
  }
}

const api: OpenpardyApi = {
  platform: process.platform,
  app: {
    subscribe(listener) {
      const remove = listen(IpcChannel.view, listener)
      ipcRenderer.send(IpcChannel.subscribe)
      return remove
    },
    send(intent) {
      ipcRenderer.send(IpcChannel.intent, intent)
    },
  },
  game: {
    questionImage: (questionId) =>
      ipcRenderer.invoke(IpcChannel.questionImage, questionId) as Promise<Uint8Array | undefined>,
  },
  launch: {
    builtInGames: () =>
      ipcRenderer.invoke(IpcChannel.builtInGames) as Promise<readonly BuiltInGameItem[]>,
    playFile: () => ipcRenderer.invoke(IpcChannel.playFile) as Promise<PlayFileResult>,
  },
  sound: {
    onCommand: (listener) => listen(IpcChannel.sound, listener),
  },
  settings: {
    subscribe(listener) {
      const remove = listen(IpcChannel.settingsView, listener)
      ipcRenderer.send(IpcChannel.settingsSubscribe)
      return remove
    },
    send(intent) {
      ipcRenderer.send(IpcChannel.settingsIntent, intent)
    },
    open() {
      ipcRenderer.send(IpcChannel.openSettings)
    },
  },
  log(entry) {
    ipcRenderer.send(IpcChannel.log, entry)
  },
}

contextBridge.exposeInMainWorld('openpardy', api)
