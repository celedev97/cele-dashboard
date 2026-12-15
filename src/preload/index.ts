import { contextBridge, ipcRenderer } from 'electron'
import type { DashboardApi } from '../shared/types'

const api: DashboardApi = {
  jira: () => ipcRenderer.invoke('jira'),
  toggl: () => ipcRenderer.invoke('toggl'),
  prs: () => ipcRenderer.invoke('prs'),
  forgejoPrs: () => ipcRenderer.invoke('forgejo:prs'),
  trello: () => ipcRenderer.invoke('trello'),
  trelloChecklists: (id) => ipcRenderer.invoke('trello:checklists', id),
  trelloUpdateCard: (i) => ipcRenderer.invoke('trello:update', i),
  trelloCreateCard: (l, n, m) => ipcRenderer.invoke('trello:create', l, n, m),
  trelloChecklistOp: (op) => ipcRenderer.invoke('trello:checklist-op', op),
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  togglMeta: (force) => ipcRenderer.invoke('toggl:meta', force),
  togglCreate: (input) => ipcRenderer.invoke('toggl:create', input),
  togglUpdate: (input) => ipcRenderer.invoke('toggl:update', input),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (s) => ipcRenderer.invoke('settings:save', s),
  getCredentials: () => ipcRenderer.invoke('credentials:get'),
  saveCredentials: (c) => ipcRenderer.invoke('credentials:save', c),
  exportBackup: (p, s) => ipcRenderer.invoke('backup:export', p, s),
  importBackup: (p) => ipcRenderer.invoke('backup:import', p),
  appVersion: () => ipcRenderer.invoke('app:version'),
  checkUpdate: () => ipcRenderer.invoke('update:check'),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  onUpdateProgress: (cb) => {
    const h = (_e: unknown, p: number): void => cb(p)
    ipcRenderer.on('update:progress', h)
    return () => ipcRenderer.removeListener('update:progress', h)
  },
  pickFolder: () => ipcRenderer.invoke('pick-folder'),
  openInClaude: (issue) => ipcRenderer.invoke('claude:open', issue),
  openPrInClaude: (pr) => ipcRenderer.invoke('claude:open-pr', pr),
  openTrelloInClaude: (c) => ipcRenderer.invoke('claude:open-trello', c)
}

contextBridge.exposeInMainWorld('api', api)
