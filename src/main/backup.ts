import { BrowserWindow, dialog } from 'electron'
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { exportCredentialsPlain, importCredentialsPlain } from './credentials'
import { loadSettings, saveSettings } from './settings'

/**
 * Backup trasportabile: le credenziali nel file locale sono cifrate con DPAPI (legate a utente e macchina),
 * quindi per spostarle si esportano in un file cifrato con una passphrase (scrypt + AES-256-GCM).
 */
interface Payload {
  credentials: Record<string, Record<string, string>>
  settings?: unknown
}

const MIN_PASS = 8
const key = (pass: string, salt: Buffer): Buffer => scryptSync(pass, salt, 32, { N: 2 ** 15, r: 8, p: 1, maxmem: 128 * 1024 * 1024 })

function seal(p: Payload, pass: string): string {
  const salt = randomBytes(16)
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', key(pass, salt), iv)
  const data = Buffer.concat([c.update(JSON.stringify(p), 'utf8'), c.final()])
  return JSON.stringify({ app: 'cele-work', v: 1, kdf: 'scrypt', salt: salt.toString('base64'), iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: data.toString('base64') }, null, 2)
}

function open(text: string, pass: string): Payload {
  let f: any
  try {
    f = JSON.parse(text)
  } catch {
    throw new Error('Il file non e\' un backup di Cele Dashboard')
  }
  if (f?.app !== 'cele-work' || f.v !== 1) throw new Error('Il file non e\' un backup di Cele Dashboard (o e\' di una versione piu\' nuova)')
  try {
    const d = createDecipheriv('aes-256-gcm', key(pass, Buffer.from(f.salt, 'base64')), Buffer.from(f.iv, 'base64'))
    d.setAuthTag(Buffer.from(f.tag, 'base64'))
    return JSON.parse(Buffer.concat([d.update(Buffer.from(f.data, 'base64')), d.final()]).toString('utf8'))
  } catch {
    throw new Error('Passphrase errata o file danneggiato')
  }
}

/** null = annullato dall'utente nel selettore di file */
export async function exportBackup(win: BrowserWindow | null, pass: string, withSettings: boolean): Promise<string | null> {
  if (typeof pass !== 'string' || pass.length < MIN_PASS) throw new Error(`La passphrase deve avere almeno ${MIN_PASS} caratteri`)
  const opts = { title: 'Esporta backup', defaultPath: 'cele-dashboard-backup.cwbackup', filters: [{ name: 'Backup Cele Dashboard', extensions: ['cwbackup'] }] }
  const r = win ? await dialog.showSaveDialog(win, opts) : await dialog.showSaveDialog(opts)
  if (r.canceled || !r.filePath) return null
  writeFileSync(r.filePath, seal({ credentials: exportCredentialsPlain(), ...(withSettings ? { settings: loadSettings() } : {}) }, pass), 'utf8')
  return r.filePath
}

/** null = annullato; altrimenti cosa e' stato ripristinato */
export async function importBackup(win: BrowserWindow | null, pass: string): Promise<{ credentials: boolean; settings: boolean } | null> {
  const opts = { title: 'Importa backup', filters: [{ name: 'Backup Cele Dashboard', extensions: ['cwbackup'] }], properties: ['openFile' as const] }
  const r = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
  if (r.canceled || !r.filePaths[0]) return null
  const p = open(readFileSync(r.filePaths[0], 'utf8'), String(pass ?? ''))
  importCredentialsPlain(p.credentials ?? {})
  if (p.settings) saveSettings(p.settings)
  return { credentials: true, settings: !!p.settings }
}
