import type { UpdateInfo } from '@shared/types'
import { views } from './views.svelte'

let info = $state<UpdateInfo | null>(null)
let checking = $state(false)
let error = $state<string | null>(null)
let installing = $state(false)
let progress = $state(0)
/** il dialogo si apre da solo all'avvio (se non saltata) o su richiesta */
let dialog = $state(false)

// versione installata: disponibile subito, senza rete
let version = $state('')
void window.api.appVersion().then((v) => { version = v })

window.api.onUpdateProgress((p) => { progress = p })

async function check(manual: boolean): Promise<void> {
  if (checking) return
  checking = true
  const res = await window.api.checkUpdate()
  checking = false
  if (!res.ok) { error = manual ? res.error : null; return }
  error = null
  info = res.data
  const skipped = views.settings?.updates.ignored === res.data.latest
  if (res.data.available && (manual || !skipped)) dialog = true
}

export const update = {
  get version() { return version },
  get info() { return info },
  get checking() { return checking },
  get error() { return error },
  get installing() { return installing },
  get progress() { return progress },
  get dialog() { return dialog },
  set dialog(v: boolean) { dialog = v },
  /** all'avvio: solo se attivo nelle impostazioni (le build di sviluppo non controllano) */
  checkOnStart(): void { if (views.settings?.updates.auto !== false) void check(false) },
  checkNow: () => check(true),
  async install(): Promise<void> {
    installing = true
    progress = 0
    error = null
    const res = await window.api.installUpdate()
    // a installazione riuscita l'app si chiude da sola
    if (!res.ok) { error = res.error; installing = false }
  },
  async skip(): Promise<void> {
    const s = views.settings
    if (!s || !info) return
    s.updates.ignored = info.latest
    dialog = false
    const res = await window.api.saveSettings($state.snapshot(s))
    if (res.ok) views.set(res.data)
  }
}
