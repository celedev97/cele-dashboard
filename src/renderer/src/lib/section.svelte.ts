import type { Section } from '@shared/types'

/** Stato reattivo di una sezione: carica, gestisce errore, permette refresh. */
export function createSection<T>(fetcher: () => Promise<Section<T>>) {
  let data = $state<T | null>(null)
  let error = $state<string | null>(null)
  let loading = $state(false)
  let updatedAt = $state(0)

  async function refresh(): Promise<void> {
    loading = true
    const res = await fetcher()
    if (res.ok) {
      data = res.data
      error = null
    } else {
      error = res.error
    }
    updatedAt = Date.now()
    loading = false
  }

  return {
    get data() { return data },
    get error() { return error },
    get loading() { return loading },
    get updatedAt() { return updatedAt },
    refresh,
    /** modifica locale dei dati (es. dopo una scrittura riuscita) senza rifare il fetch */
    update(fn: (d: T) => T): void {
      if (data) data = fn(data)
    }
  }
}
