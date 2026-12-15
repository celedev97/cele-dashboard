import { MODULES, moduleOfCard } from '@shared/modules'
import { views } from './views.svelte'
import { layout } from './layout.svelte'

/** Modulo attivo (assente nelle impostazioni = attivo). */
export const moduleEnabled = (id: string): boolean => views.settings?.modules?.[id] !== false

/** Modulo attivo e con almeno una card sulla dashboard: solo questi scaricano dati. */
export function moduleNeeded(id: string): boolean {
  return !!views.settings && moduleEnabled(id) && layout.shownCards.some((c) => moduleOfCard(c.type)?.id === id)
}

export const cardEnabled = (type: string): boolean => {
  const m = moduleOfCard(type)
  return !m || moduleEnabled(m.id)
}

export const moduleName = (type: string): string => moduleOfCard(type)?.name ?? ''
export { MODULES }
