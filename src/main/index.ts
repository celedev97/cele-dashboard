import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { join } from 'node:path'
import icon from '../../build/icon.png?asset'
import type { Section } from '../shared/types'
import { loadEnv } from './env'
import { fetchJiraIssues } from './services/jira'
import { fetchTogglToday, fetchTogglMeta, createTogglEntry, updateTogglEntry } from './services/toggl'
import { fetchPullRequests } from './services/github'
import { fetchForgejoPrs } from './services/forgejo'
import { fetchTrello, trelloChecklists, updateTrelloCard, createTrelloCard, trelloChecklistOp } from './services/trello'
import { exportBackup, importBackup } from './backup'
import { checkUpdate, installUpdate } from './services/update'
import { openInClaude, openPrInClaude, openTrelloInClaude } from './services/claude'
import { loadSettings, saveSettings } from './settings'
import { credentialsInfo, saveCredentials, migrateFromEnv } from './credentials'

async function wrap<T>(fn: () => Promise<T>): Promise<Section<T>> {
  try {
    return { ok: true, data: await fn() }
  } catch (e: any) {
    return { ok: false, error: e?.message ?? String(e) }
  }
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
  ipcMain.handle('claude:open-pr', (_e, pr) => wrap(async () => { await openPrInClaude(pr); return null }))
  ipcMain.handle('claude:open-trello', (_e, c) => wrap(async () => { await openTrelloInClaude(c); return null }))
  ipcMain.handle('jira', () => wrap(fetchJiraIssues))
  ipcMain.handle('toggl', () => wrap(fetchTogglToday))
  ipcMain.handle('prs', () => wrap(fetchPullRequests))
  ipcMain.handle('forgejo:prs', () => wrap(fetchForgejoPrs))
  ipcMain.handle('trello', () => wrap(fetchTrello))
  ipcMain.handle('trello:checklists', (_e, id) => wrap(() => trelloChecklists(id)))
  ipcMain.handle('trello:update', (_e, i) => wrap(async () => { await updateTrelloCard(i); return null }))
  ipcMain.handle('trello:create', (_e, l, n, m) => wrap(async () => { await createTrelloCard(l, n, m); return null }))
  ipcMain.handle('trello:checklist-op', (_e, op) => wrap(() => trelloChecklistOp(op)))
  ipcMain.handle('toggl:meta', (_e, force) => wrap(() => fetchTogglMeta(force === true)))
  ipcMain.handle('toggl:create', (_e, input) => wrap(() => createTogglEntry(input)))
  ipcMain.handle('toggl:update', (_e, input) => wrap(() => updateTogglEntry(input)))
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

// dati utente sempre in %APPDATA%\cele-work, qualunque sia il nome del prodotto (Cele Work)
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
