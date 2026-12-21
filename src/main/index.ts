import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { join } from 'node:path'
import icon from '../../build/icon.png?asset'
import type { Section } from '../shared/types'
import { loadEnv } from './env'
import { fetchJiraIssues, jiraTransition, jiraTransitions } from './services/jira'
import { fetchTogglToday, fetchTogglMeta, createTogglEntry, updateTogglEntry } from './services/toggl'
import { fetchPullRequests } from './services/github'
import { fetchForgejoPrs } from './services/forgejo'
import { fetchTrello, trelloChecklists, updateTrelloCard, createTrelloCard, trelloChecklistOp } from './services/trello'
import { exportBackup, importBackup } from './backup'
import { checkUpdate, installUpdate } from './services/update'
import { openInClaude, openMultiInClaude, openPrInClaude, openTrelloInClaude, openTrelloMultiInClaude } from './services/claude'
import { loadSettings, saveSettings } from './settings'
import { credentialsInfo, saveCredentials, migrateFromEnv } from './credentials'
import { listAccounts } from './accounts'

async function wrap<T>(fn: () => Promise<T>): Promise<Section<T>> {
  try {
    return { ok: true, data: await fn() }
  } catch (e: any) {
    return { ok: false, error: e?.message ?? String(e) }
  }
}

/** Id account dal renderer: stringa breve, valida con i caratteri degli id (login GitHub inclusi). */
function acc(a: unknown): string {
  if (typeof a !== 'string' || !/^[A-Za-z0-9_-]{1,39}$/.test(a)) throw new Error('Account non valido')
  return a
}

function registerIpc(): void {
  ipcMain.handle('settings:get', () => loadSettings())
  ipcMain.handle('settings:save', (_e, s) => wrap(async () => saveSettings(s)))
  ipcMain.handle('credentials:get', () => credentialsInfo())
  ipcMain.handle('credentials:save', (_e, c) => wrap(async () => saveCredentials(c)))
  ipcMain.handle('backup:export', (e, pass, withSettings) => wrap(() => exportBackup(BrowserWindow.fromWebContents(e.sender), pass, withSettings === true)))
  ipcMain.handle('backup:import', (e, pass) => wrap(() => importBackup(BrowserWindow.fromWebContents(e.sender), pass)))
  ipcMain.handle('app:version', () => (app.isPackaged ? app.getVersion() : 'dev'))
  ipcMain.handle('update:check', () => wrap(checkUpdate))
  ipcMain.handle('update:install', (e) => wrap(async () => { await installUpdate(BrowserWindow.fromWebContents(e.sender)); return null }))
  ipcMain.handle('pick-folder', async () => {
    const r = await dialog.showOpenDialog({ properties: ['openDirectory'] })
    return r.canceled ? null : r.filePaths[0]
  })
  ipcMain.handle('claude:open', (_e, issue) => wrap(async () => { await openInClaude(issue); return null }))
  ipcMain.handle('claude:open-multi', (_e, ref) => wrap(async () => { await openMultiInClaude(ref); return null }))
  ipcMain.handle('claude:open-pr', (_e, pr) => wrap(async () => { await openPrInClaude(pr); return null }))
  ipcMain.handle('claude:open-trello-multi', (_e, ref) => wrap(async () => { await openTrelloMultiInClaude(ref); return null }))
  ipcMain.handle('claude:open-trello', (_e, c) => wrap(async () => { await openTrelloInClaude(c); return null }))
  ipcMain.handle('accounts', () => listAccounts())
  ipcMain.handle('jira', (_e, a) => wrap(() => fetchJiraIssues(acc(a))))
  ipcMain.handle('jira:transitions', (_e, a, k) => wrap(() => jiraTransitions(acc(a), k)))
  ipcMain.handle('jira:transition', (_e, a, k, t) => wrap(async () => { await jiraTransition(acc(a), k, t); return null }))
  ipcMain.handle('toggl', (_e, a) => wrap(() => fetchTogglToday(acc(a))))
  ipcMain.handle('prs', (_e, a) => wrap(() => fetchPullRequests(acc(a))))
  ipcMain.handle('forgejo:prs', (_e, a) => wrap(() => fetchForgejoPrs(acc(a))))
  ipcMain.handle('trello', (_e, a) => wrap(() => fetchTrello(acc(a))))
  ipcMain.handle('trello:checklists', (_e, a, id) => wrap(() => trelloChecklists(acc(a), id)))
  ipcMain.handle('trello:update', (_e, a, i) => wrap(async () => { await updateTrelloCard(acc(a), i); return null }))
  ipcMain.handle('trello:create', (_e, a, l, n, m) => wrap(async () => { await createTrelloCard(acc(a), l, n, m); return null }))
  ipcMain.handle('trello:checklist-op', (_e, a, op) => wrap(() => trelloChecklistOp(acc(a), op)))
  ipcMain.handle('toggl:meta', (_e, a, force) => wrap(() => fetchTogglMeta(acc(a), force === true)))
  ipcMain.handle('toggl:create', (_e, a, input) => wrap(() => createTogglEntry(acc(a), input)))
  ipcMain.handle('toggl:update', (_e, a, input) => wrap(() => updateTogglEntry(acc(a), input)))
  ipcMain.handle('open-external', (_e, url: string) => {
    if (/^https:\/\//.test(url)) return shell.openExternal(url)
  })
}

let mainWindow: BrowserWindow | null = null

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1100,
    height: 760,
    autoHideMenuBar: true,
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#101217', symbolColor: '#e6e8eb', height: 36 },
    backgroundColor: '#14161b',
    icon,
    webPreferences: { preload: join(__dirname, '../preload/index.js'), sandbox: true, contextIsolation: true }
  })
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  mainWindow = win
  win.on('closed', () => { mainWindow = null })
  if (process.env['ELECTRON_RENDERER_URL']) win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  else win.loadFile(join(__dirname, '../renderer/index.html'))
}

// dati utente sempre in %APPDATA%\cele-work, qualunque sia il nome del prodotto (Cele Dashboard)
app.setPath('userData', join(app.getPath('appData'), 'cele-work'))

// una sola istanza: se ce n'e' gia' una, questa esce e quella aperta torna in primo piano
// Dopo un aggiornamento l'installer rilancia l'app (--force-run) mentre la vecchia si sta ancora chiudendo: in quel caso
// si riprova per qualche secondo invece di uscire, altrimenti l'app si chiuderebbe e non ripartirebbe piu'.
async function acquireLock(): Promise<boolean> {
  if (app.requestSingleInstanceLock()) return true
  if (!process.argv.some((a) => a === '--force-run' || a === '--updated')) return false
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 500))
    if (app.requestSingleInstanceLock()) return true
  }
  return false
}
const lock = acquireLock()
app.on('second-instance', () => {
  if (!mainWindow) return
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.show()
  mainWindow.focus()
})

app.whenReady().then(async () => {
  if (!(await lock)) { app.quit(); return }
  loadEnv()
  migrateFromEnv()
  registerIpc()
  createWindow()
})
app.on('window-all-closed', () => app.quit())
