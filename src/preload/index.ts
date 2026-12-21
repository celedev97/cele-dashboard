import { contextBridge, ipcRenderer } from 'electron'
import type { DashboardApi } from '../shared/types'

const api: DashboardApi = {
  accounts: () => ipcRenderer.invoke('accounts'),
  jira: (a) => ipcRenderer.invoke('jira', a),
  jiraTransitions: (a, k) => ipcRenderer.invoke('jira:transitions', a, k),
  jiraTransition: (a, k, t) => ipcRenderer.invoke('jira:transition', a, k, t),
  toggl: (a) => ipcRenderer.invoke('toggl', a),
  prs: (a) => ipcRenderer.invoke('prs', a),
  forgejoPrs: (a) => ipcRenderer.invoke('forgejo:prs', a),
  trello: (a) => ipcRenderer.invoke('trello', a),
  trelloChecklists: (a, id) => ipcRenderer.invoke('trello:checklists', a, id),
  trelloUpdateCard: (a, i) => ipcRenderer.invoke('trello:update', a, i),
  trelloCreateCard: (a, l, n, m) => ipcRenderer.invoke('trello:create', a, l, n, m),
  trelloChecklistOp: (a, op) => ipcRenderer.invoke('trello:checklist-op', a, op),
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  togglMeta: (a, force) => ipcRenderer.invoke('toggl:meta', a, force),
  togglCreate: (a, input) => ipcRenderer.invoke('toggl:create', a, input),
  togglUpdate: (a, input) => ipcRenderer.invoke('toggl:update', a, input),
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
  openMultiInClaude: (ref) => ipcRenderer.invoke('claude:open-multi', ref),
  openPrInClaude: (pr) => ipcRenderer.invoke('claude:open-pr', pr),
  openTrelloMultiInClaude: (ref) => ipcRenderer.invoke('claude:open-trello-multi', ref),
  openTrelloInClaude: (c) => ipcRenderer.invoke('claude:open-trello', c)
}

contextBridge.exposeInMainWorld('api', api)
