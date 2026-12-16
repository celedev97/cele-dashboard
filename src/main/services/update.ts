import { app, BrowserWindow } from 'electron'
import { spawn, execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync } from 'node:fs'
import { open } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import type { UpdateInfo } from '../../shared/types'

const run = promisify(execFile)

const OWNER = 'celedev97'
const REPO = 'cele-dashboard'
const API = `https://api.github.com/repos/${OWNER}/${REPO}/releases/latest`

const SEMVER = /v?(\d+)\.(\d+)\.(\d+)/
const parse = (v: string): [number, number, number] | null => {
  const m = SEMVER.exec(v)
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null
}
function isNewer(candidate: string, current: string): boolean {
  const a = parse(candidate)
  const b = parse(current)
  if (!a || !b) return false
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i]
  return false
}

/** Suffisso dell'asset della release per questa piattaforma (vedi artifactName in package.json). */
function assetSuffix(): string | null {
  if (process.platform === 'win32') return '-windows-x64-setup.exe'
  if (process.platform === 'darwin') return `-mac-${process.arch === 'arm64' ? 'arm64' : 'x64'}.dmg`
  if (process.platform === 'linux') return '-linux-x64.deb'
  return null
}

interface Found {
  info: UpdateInfo
  downloadUrl: string | null
  size: number
  sha256: string
}

async function find(): Promise<Found> {
  const current = app.isPackaged ? app.getVersion() : 'dev'
  const base: UpdateInfo = { packaged: app.isPackaged, current, latest: '', available: false, url: '', notes: '', assetName: null }
  if (!app.isPackaged) return { info: base, downloadUrl: null, size: 0, sha256: '' }
  const res = await fetch(API, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': `cele-dashboard/${current}` }, signal: AbortSignal.timeout(10_000) })
  if (res.status === 404) return { info: base, downloadUrl: null, size: 0, sha256: '' } // ancora nessuna release
  if (!res.ok) throw new Error(`GitHub ${res.status}`)
  const rel: any = await res.json()
  const latest = String(rel.tag_name ?? '')
  const suffix = assetSuffix()
  const asset = suffix ? (rel.assets ?? []).find((a: any) => String(a.name).endsWith(suffix)) : null
  return {
    info: { ...base, latest, available: isNewer(latest, current), url: String(rel.html_url ?? ''), notes: String(rel.body ?? '').slice(0, 4000), assetName: asset?.name ?? null },
    downloadUrl: asset?.browser_download_url ?? null,
    size: Number(asset?.size) || 0,
    sha256: /^sha256:([0-9a-f]{64})$/i.exec(String(asset?.digest ?? ''))?.[1].toLowerCase() ?? ''
  }
}

export const checkUpdate = async (): Promise<UpdateInfo> => (await find()).info

/** Scarica l'installer della release piu' recente (riletta qui: l'URL non arriva dal renderer), poi lo esegue e chiude l'app. */
export async function installUpdate(win: BrowserWindow | null): Promise<void> {
  const { info, downloadUrl, size, sha256 } = await find()
  if (!info.available) throw new Error('Nessun aggiornamento disponibile')
  if (!downloadUrl || !info.assetName) throw new Error('La release non ha un installer per questo sistema: scaricalo dalla pagina della release')
  if (!/^https:\/\/github\.com\/celedev97\/cele-dashboard\/releases\/download\//.test(downloadUrl)) throw new Error('URL di download non valido')

  const file = join(mkdtempSync(join(tmpdir(), 'cele-dashboard-update-')), info.assetName)
  // Il flusso Readable.fromWeb + pipeline nell'app pacchettizzata ha prodotto file della stessa dimensione ma con byte
  // sbagliati (l'installer NSIS poi falliva il controllo di integrita'): si scrive a mano, copiando ogni chunk, e si
  // verifica lo sha256 pubblicato da GitHub, riprovando se non torna.
  let ok = false
  for (let attempt = 0; attempt < 3 && !ok; attempt++) {
    const res = await fetch(downloadUrl, { headers: { 'User-Agent': `cele-dashboard/${info.current}` } })
    if (!res.ok || !res.body) throw new Error(`Download fallito (${res.status})`)
    const hash = createHash('sha256')
    const out = await open(file, 'w')
    let got = 0
    try {
      const reader = res.body.getReader()
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        const buf = Buffer.from(value)
        hash.update(buf)
        await out.write(buf)
        got += buf.length
        if (size > 0) win?.webContents.send('update:progress', Math.min(99, Math.round((got * 100) / size)))
      }
    } finally {
      await out.close()
    }
    ok = (size === 0 || got === size) && (!sha256 || hash.digest('hex') === sha256)
  }
  if (!ok) throw new Error('Download danneggiato: riprova piu\' tardi o scaricalo dalla pagina della release')
  win?.webContents.send('update:progress', 100)

  if (process.platform === 'win32') {
    // installer NSIS per utente: silenzioso, chiude l'app e la rilancia
    spawn(file, ['/S', '--force-run'], { detached: true, stdio: 'ignore' }).unref()
    app.quit()
  } else if (process.platform === 'darwin') {
    const mount = mkdtempSync(join(tmpdir(), 'cele-dashboard-mount-'))
    await run('hdiutil', ['attach', file, '-nobrowse', '-quiet', '-mountpoint', mount])
    try {
      const { stdout } = await run('ls', [mount])
      const name = stdout.split('\n').find((n) => n.endsWith('.app'))
      if (!name) throw new Error('App non trovata nel dmg')
      await run('cp', ['-Rf', join(mount, name), `/Applications/${name}`])
      spawn('open', [`/Applications/${name}`], { detached: true, stdio: 'ignore' }).unref()
    } finally {
      await run('hdiutil', ['detach', mount, '-quiet']).catch(() => undefined)
    }
    app.quit()
  } else {
    await run('pkexec', ['dpkg', '-i', file]).catch((e) => {
      throw new Error(`Installazione fallita: ${String(e.stderr || e.message).slice(0, 160)}. Installa a mano: sudo dpkg -i ${file}`)
    })
    app.relaunch()
    app.exit(0)
  }
}
