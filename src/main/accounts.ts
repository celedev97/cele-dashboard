import { MODULES } from '../shared/modules'
import type { AccountsInfo } from '../shared/types'
import { accountsOf } from './credentials'
import { ghAccounts } from './services/github'

/** Account noti per modulo: GitHub dalla CLI gh, gli altri dalle credenziali salvate (i moduli senza credenziali non ne hanno). */
export async function listAccounts(): Promise<AccountsInfo> {
  const out: AccountsInfo = {}
  for (const m of MODULES) out[m.id] = m.id === 'github' ? await ghAccounts() : m.fields.length ? accountsOf(m.id) : []
  return out
}
