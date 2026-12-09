import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { OpenpardyApi } from '../shared/api'
import {
  IpcChannel,
  type BuiltInGameItem,
  type CsvSaveAndPlayResult,
  type CsvTemplateResult,
  type CsvUploadResult,
  type EditorImageResult,
  type EditorLoad,
  type EditorOpenResult,
  type EditorSaveResult,
  type LogLine,
  type LogRunView,
  type LogsExportResult,
  type PlayFileResult,
} from '../shared/ipc'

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
  editor: {
    open: (request) =>
      ipcRenderer.invoke(IpcChannel.editorOpen, request) as Promise<EditorOpenResult>,
    takePending: () =>
      ipcRenderer.invoke(IpcChannel.editorTakePending) as Promise<EditorLoad | undefined>,
    onLoadQueued: (listener) => listen(IpcChannel.editorLoadQueued, listener),
    setDirty(dirty) {
      ipcRenderer.send(IpcChannel.editorSetDirty, dirty)
    },
    pickImage: () => ipcRenderer.invoke(IpcChannel.editorPickImage) as Promise<EditorImageResult>,
    save: (request) =>
      ipcRenderer.invoke(IpcChannel.editorSave, request) as Promise<EditorSaveResult>,
    playNow() {
      ipcRenderer.send(IpcChannel.editorPlayNow)
    },
    close() {
      ipcRenderer.send(IpcChannel.editorClose)
    },
    onCloseRequest: (listener) => listen(IpcChannel.editorCloseRequest, listener),
    resolveClose(proceed) {
      ipcRenderer.send(IpcChannel.editorCloseResolved, { proceed })
    },
    setUndoState(state) {
      ipcRenderer.send(IpcChannel.editorUndoState, state)
    },
  },
  csv: {
    saveTemplate: () =>
      ipcRenderer.invoke(IpcChannel.csvSaveTemplate) as Promise<CsvTemplateResult>,
    upload: () => ipcRenderer.invoke(IpcChannel.csvUpload) as Promise<CsvUploadResult>,
    saveAndPlay: () =>
      ipcRenderer.invoke(IpcChannel.csvSaveAndPlay) as Promise<CsvSaveAndPlayResult>,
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
  menu: {
    onCommand: (listener) => listen(IpcChannel.menuCommand, listener),
  },
  shortcuts: {
    open() {
      ipcRenderer.send(IpcChannel.openShortcuts)
    },
  },
  boardOpen: {
    subscribe(listener) {
      const remove = listen(IpcChannel.boardOpenPrompt, listener)
      ipcRenderer.send(IpcChannel.boardOpenSubscribe)
      return remove
    },
    answer(answer) {
      ipcRenderer.send(IpcChannel.boardOpenAnswer, answer)
    },
  },
  logs: {
    open() {
      ipcRenderer.send(IpcChannel.openLogs)
    },
    subscribe(listener) {
      const remove = listen(IpcChannel.logsView, listener)
      ipcRenderer.send(IpcChannel.logsSubscribe)
      return remove
    },
    listRuns: () => ipcRenderer.invoke(IpcChannel.logsListRuns) as Promise<readonly LogRunView[]>,
    readRun: (fileName) =>
      ipcRenderer.invoke(IpcChannel.logsReadRun, fileName) as Promise<readonly LogLine[]>,
    exportLogs: () => ipcRenderer.invoke(IpcChannel.logsExport) as Promise<LogsExportResult>,
  },
  log(entry) {
    ipcRenderer.send(IpcChannel.log, entry)
  },
}

contextBridge.exposeInMainWorld('openpardy', api)
