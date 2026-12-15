/** Stato condiviso tra Impostazioni e navigazione: modifiche non salvate e come salvarle. */
export const guard = $state<{ dirty: boolean; save: (() => Promise<boolean>) | null }>({ dirty: false, save: null })
