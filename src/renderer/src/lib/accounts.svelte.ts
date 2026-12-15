import type { Account, AccountsInfo } from '@shared/types'
import { layout } from './layout.svelte'

let info = $state<AccountsInfo>({})
let loaded = $state(false)

/** Account noti per modulo (GitHub: quelli della CLI gh; gli altri: quelli salvati nelle credenziali). */
export const accounts = {
  get loaded() { return loaded },
  async load(): Promise<void> {
    info = await window.api.accounts()
    loaded = true
  },
  list(moduleId: string): Account[] { return info[moduleId] ?? [] },
  ids(moduleId: string): string[] { return (info[moduleId] ?? []).map((a) => a.id) },
  name(moduleId: string, id: string): string { return info[moduleId]?.find((a) => a.id === id)?.name ?? id }
}

/** Account mostrati da una card: quelli spuntati nelle sue opzioni che esistono ancora; nessuno spuntato = tutti. */
export function cardAccounts(cardId: string, moduleId: string): string[] {
  const all = accounts.ids(moduleId)
  const sel = layout.list(cardId, 'accounts').filter((id) => all.includes(id))
  return sel.length ? sel : all
}
