export function hms(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600)
  const m = Math.floor((totalSeconds % 3600) / 60)
  return `${h}h ${String(m).padStart(2, '0')}m`
}

export function ago(iso: string): string {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (mins < 60) return `${mins}m fa`
  if (mins < 1440) return `${Math.round(mins / 60)}h fa`
  return `${Math.round(mins / 1440)}g fa`
}

export const entryLabel = (description: string): string => description || '(senza descrizione)'

export const hhmm = (ms: number): string => {
  const d = new Date(ms)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** Stesso giorno di `dayMs` con l'orario HH:MM. */
export const withTime = (dayMs: number, time: string): number => {
  const [h, m] = time.split(':').map(Number)
  const d = new Date(dayMs)
  d.setHours(h, m, 0, 0)
  return d.getTime()
}

/** Testo scuro o chiaro leggibile sopra un colore esadecimale. */
export const readableOn = (hex: string): string => {
  const n = parseInt(hex.replace('#', ''), 16)
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255
  return lum > 0.6 ? '#14161b' : '#ffffff'
}

/** Durata breve per le entry: 20m, 1h 15m. */
export const durShort = (totalSeconds: number): string => {
  const m = Math.round(totalSeconds / 60)
  const h = Math.floor(m / 60)
  return h ? `${h}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`
}
