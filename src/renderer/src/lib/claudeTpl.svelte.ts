import { views } from './views.svelte'

export type TplKind = 'issue' | 'pr'

/** Template in uso per un progetto (regola del progetto, altrimenti il default). */
export function currentTemplate(kind: TplKind, project: string): string {
  const c = views.settings?.claude
  if (!c) return ''
  const rule = c.projects.find((p) => p.key === project)
  return kind === 'pr' ? rule?.prPrompt.trim() || c.defaultPrPrompt : rule?.prompt.trim() || c.defaultPrompt
}

/** Cartella in uso per un progetto (regola del progetto, altrimenti il default). */
export function currentFolder(project: string): string {
  const c = views.settings?.claude
  if (!c) return ''
  return c.projects.find((p) => p.key === project)?.folder.trim() || c.defaultFolder
}

/** Salva il template nella regola del progetto (la crea se manca); senza progetto aggiorna il default. */
export async function saveTemplate(kind: TplKind, project: string, text: string, folder: string): Promise<string | null> {
  const s = views.settings
  if (!s) return 'Impostazioni non caricate'
  const c = s.claude
  const f = folder.trim()
  if (!project) {
    if (kind === 'pr') c.defaultPrPrompt = text
    else c.defaultPrompt = text
    c.defaultFolder = f
  } else {
    let rule = c.projects.find((p) => p.key === project)
    if (!rule) {
      rule = { key: project, folder: '', prompt: '', prPrompt: '' }
      c.projects.push(rule)
      rule = c.projects[c.projects.length - 1] // il proxy reattivo, non l'oggetto grezzo
    }
    if (kind === 'pr') rule.prPrompt = text
    else rule.prompt = text
    rule.folder = f === c.defaultFolder.trim() ? '' : f // uguale al default: nessuna regola propria
  }
  const res = await window.api.saveSettings($state.snapshot(s))
  if (!res.ok) return res.error
  views.set(res.data)
  return null
}
