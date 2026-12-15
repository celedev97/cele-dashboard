import { app, safeStorage } from 'electron'
import { join } from 'node:path'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { MODULES, type ModuleField } from '../shared/modules'
import type { Account, CredentialsInfo, CredentialsInput, ModuleCredentials } from '../shared/types'

/**
 * Credenziali dei moduli in `credentials.json` dentro userData: { modulo: { campo: valore } }.
 * I campi e quali sono segreti li dichiara il modulo (shared/modules.ts). I segreti sono cifrati
 * con safeStorage (DPAPI di Windows, legato all'utente) quando disponibile e non arrivano mai al renderer.
 * Se un valore manca nel file si ricade sul .env (migrazione morbida, vedi migrateFromEnv).
 *
 * Piu' account per modulo: l'account `default` e' il record `modulo` (come nelle vecchie versioni), gli altri sono `modulo#id`;
 * il nome scelto dall'utente sta nel campo `_name`. GitHub non ha record: i suoi account sono quelli della CLI gh.
 */
type Stored = Record<string, Record<string, string>>

export const DEFAULT_ACCOUNT = 'default'
const ACCOUNT_ID = /^[A-Za-z0-9_-]{1,32}$/
const recKey = (moduleId: string, account: string): string => (account === DEFAULT_ACCOUNT ? moduleId : `${moduleId}#${account}`)
/** Modulo di una chiave di record (`jira` o `jira#lavoro`), se esiste. */
const moduleOfKey = (k: string): string | undefined => MODULES.find((m) => m.id === k.split('#')[0])?.id

const file = (): string => join(app.getPath('userData'), 'credentials.json')

const enc = (plain: string): string =>
  safeStorage.isEncryptionAvailable() ? 'enc:' + safeStorage.encryptString(plain).toString('base64') : 'raw:' + plain

function dec(v: string | undefined): string {
  if (!v) return ''
  try {
    if (v.startsWith('enc:')) return safeStorage.decryptString(Buffer.from(v.slice(4), 'base64'))
    if (v.startsWith('raw:')) return v.slice(4)
  } catch {
    // cifrato con un altro utente/macchina: come se mancasse
  }
  return ''
}

/** Formato della prima versione (campi piatti jiraBaseUrl...): convertito al volo. */
const LEGACY: Record<string, [string, string]> = {
  jiraBaseUrl: ['jira', 'baseUrl'],
  jiraEmail: ['jira', 'email'],
  jiraJql: ['jira', 'jql'],
  jiraToken: ['jira', 'token'],
  togglToken: ['toggl', 'token']
}

function read(): { data: Stored; legacy: boolean } {
  let raw: any
  try {
    raw = JSON.parse(readFileSync(file(), 'utf8'))
  } catch {
    return { data: {}, legacy: false }
  }
  if (!raw || typeof raw !== 'object') return { data: {}, legacy: false }
  const data: Stored = {}
  let legacy = false
  for (const [k, v] of Object.entries(raw)) {
    if (LEGACY[k] && typeof v === 'string') {
      const [m, f] = LEGACY[k]
      ;(data[m] ??= {})[f] = v
      legacy = true
    } else if (v && typeof v === 'object') {
      const clean: Record<string, string> = {}
      for (const [fk, fv] of Object.entries(v)) if (typeof fv === 'string') clean[fk] = fv
      data[k] = clean
    }
  }
  return { data, legacy }
}

function write(s: Stored): void {
  mkdirSync(app.getPath('userData'), { recursive: true })
  writeFileSync(file(), JSON.stringify(s, null, 2), 'utf8')
}

function fieldOf(moduleId: string, key: string): ModuleField {
  const f = MODULES.find((m) => m.id === moduleId)?.fields.find((x) => x.key === key)
  if (!f) throw new Error(`Campo sconosciuto: ${moduleId}.${key}`)
  return f
}

/** Valore effettivo (in chiaro): file, altrimenti .env. Stringa vuota se manca. */
export function optionalCredential(moduleId: string, key: string, account = DEFAULT_ACCOUNT): string {
  const f = fieldOf(moduleId, key)
  const stored = read().data[recKey(moduleId, account)]?.[key]
  const v = f.secret ? dec(stored) : (stored ?? '')
  // il .env vale solo per l'account principale
  return v || (account === DEFAULT_ACCOUNT && f.env ? (process.env[f.env] ?? '') : '')
}

export function getCredential(moduleId: string, key: string, account = DEFAULT_ACCOUNT): string {
  const v = optionalCredential(moduleId, key, account)
  if (!v) {
    const name = MODULES.find((m) => m.id === moduleId)?.name ?? moduleId
    const acc = account === DEFAULT_ACCOUNT ? '' : ` (account "${accountsOf(moduleId).find((a) => a.id === account)?.name ?? account}")`
    throw new Error(`Manca "${fieldOf(moduleId, key).label}" di ${name}${acc}: impostalo in Impostazioni > Moduli`)
  }
  return v
}

/** Account salvati di un modulo con credenziali: `default` sempre per primo, poi gli altri. (GitHub: vedi accounts.ts.) */
export function accountsOf(moduleId: string): Account[] {
  const data = read().data
  const out: Account[] = [{ id: DEFAULT_ACCOUNT, name: data[moduleId]?._name?.trim() || 'Principale' }]
  for (const [k, rec] of Object.entries(data)) {
    const [m, id] = k.split('#')
    if (m === moduleId && id && ACCOUNT_ID.test(id)) out.push({ id, name: rec._name?.trim() || id })
  }
  return out
}

export function credentialsInfo(): CredentialsInfo {
  const modules: CredentialsInfo['modules'] = {}
  for (const m of MODULES) {
    modules[m.id] = m.fields.length
      ? accountsOf(m.id).map((a): ModuleCredentials => {
          const info: ModuleCredentials = { id: a.id, name: a.name, values: {}, secretSet: {} }
          for (const f of m.fields) {
            const v = optionalCredential(m.id, f.key, a.id)
            if (f.secret) info.secretSet[f.key] = !!v
            else info.values[f.key] = v
          }
          return info
        })
      : []
  }
  return { modules, encrypted: safeStorage.isEncryptionAvailable() }
}

export function saveCredentials(input: CredentialsInput): CredentialsInfo {
  const { data } = read()
  for (const m of MODULES) {
    for (const [account, given] of Object.entries(input?.[m.id] ?? {})) {
      if (!ACCOUNT_ID.test(account)) throw new Error(`Id account non valido: ${account}`)
      if (given === null) {
        if (account !== DEFAULT_ACCOUNT) delete data[recKey(m.id, account)]
        continue
      }
      const cur = (data[recKey(m.id, account)] ??= {})
      if (typeof given._name === 'string') cur._name = given._name.trim().slice(0, 40)
      for (const f of m.fields) {
        const v = given[f.key]
        if (f.secret) {
          if (v === null) cur[f.key] = ''
          else if (typeof v === 'string' && v.trim()) cur[f.key] = enc(v.trim())
        } else if (typeof v === 'string') {
          let t = v.trim()
          if (/url$/i.test(f.key)) {
            t = t.replace(/\/+$/, '')
            if (t && !/^https?:\/\//i.test(t)) throw new Error(`"${f.label}" deve iniziare con https://`)
          }
          cur[f.key] = t
        }
      }
    }
  }
  write(data)
  return credentialsInfo()
}

/** Primo avvio dopo l'introduzione: copia nel file i valori presenti solo nel .env (poi il .env si puo' togliere) e converte il vecchio formato. */
export function migrateFromEnv(): void {
  const { data, legacy } = read()
  let changed = legacy
  for (const m of MODULES) {
    for (const f of m.fields) {
      const fromEnv = f.env ? process.env[f.env] : undefined
      if (!data[m.id]?.[f.key] && fromEnv) {
        ;(data[m.id] ??= {})[f.key] = f.secret ? enc(fromEnv) : fromEnv
        changed = true
      }
    }
  }
  if (changed) write(data)
}

/** Tutte le credenziali dei moduli in chiaro, account compresi (solo per il backup cifrato con passphrase: non esce mai verso il renderer). */
export function exportCredentialsPlain(): Stored {
  const out: Stored = {}
  for (const [k, rec] of Object.entries(read().data)) {
    const mod = MODULES.find((m) => m.id === moduleOfKey(k))
    if (!mod) continue
    for (const f of mod.fields) {
      const v = f.secret ? dec(rec[f.key]) : (rec[f.key] ?? '')
      if (v) (out[k] ??= {})[f.key] = v
    }
    if (out[k] && rec._name) out[k]._name = rec._name
  }
  return out
}

/** Scrive credenziali in chiaro nel file locale (i segreti vengono cifrati qui, per questo PC); i campi non presenti nel backup restano invariati. */
export function importCredentialsPlain(input: Stored): void {
  const { data } = read()
  for (const [k, rec] of Object.entries(input ?? {})) {
    const mod = MODULES.find((m) => m.id === moduleOfKey(k))
    const id = k.split('#')[1]
    if (!mod || !rec || (id !== undefined && !ACCOUNT_ID.test(id))) continue
    for (const f of mod.fields) {
      const v = rec[f.key]
      if (typeof v === 'string' && v) (data[k] ??= {})[f.key] = f.secret ? enc(v) : v
    }
    if (typeof rec._name === 'string' && rec._name) (data[k] ??= {})._name = rec._name
  }
  write(data)
}
