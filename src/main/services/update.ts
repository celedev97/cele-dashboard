import { app, BrowserWindow } from 'electron'
import { spawn, execFile } from 'node:child_process'
import { createWriteStream, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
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
}

async function find(): Promise<Found> {
  const current = app.isPackaged ? app.getVersion() : 'dev'
  const base: UpdateInfo = { packaged: app.isPackaged, current, latest: '', available: false, url: '', notes: '', assetName: null }
  if (!app.isPackaged) return { info: base, downloadUrl: null, size: 0 }
  const res = await fetch(API, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': `cele-work/${current}` }, signal: AbortSignal.timeout(10_000) })
  if (res.status === 404) return { info: base, downloadUrl: null, size: 0 } // ancora nessuna release
  if (!res.ok) throw new Error(`GitHub ${res.status}`)
  const rel: any = await res.json()
  const latest = String(rel.tag_name ?? '')
  const suffix = assetSuffix()
  const asset = suffix ? (rel.assets ?? []).find((a: any) => String(a.name).endsWith(suffix)) : null
  return {
    info: { ...base, latest, available: isNewer(latest, current), url: String(rel.html_url ?? ''), notes: String(rel.body ?? '').slice(0, 4000), assetName: asset?.name ?? null },
    downloadUrl: asset?.browser_download_url ?? null,
    size: Number(asset?.size) || 0
  }
}

export const checkUpdate = async (): Promise<UpdateInfo> => (await find()).info

/** Scarica l'installer della release piu' recente (riletta qui: l'URL non arriva dal renderer), poi lo esegue e chiude l'app. */
export async function installUpdate(win: BrowserWindow | null): Promise<void> {
  const { info, downloadUrl, size } = await find()
  if (!info.available) throw new Error('Nessun aggiornamento disponibile')
  if (!downloadUrl || !info.assetName) throw new Error('La release non ha un installer per questo sistema: scaricalo dalla pagina della release')
  if (!/^https:\/\/github\.com\/celedev97\/cele-dashboard\/releases\/download\//.test(downloadUrl)) throw new Error('URL di download non valido')

  const file = join(mkdtempSync(join(tmpdir(), 'cele-work-update-')), info.assetName)
  const res = await fetch(downloadUrl, { headers: { 'User-Agent': `cele-work/${info.current}` } })
  if (!res.ok || !res.body) throw new Error(`Download fallito (${res.status})`)
  let got = 0
  const body = Readable.fromWeb(res.body as any)
  body.on('data', (chunk: Buffer) => {
    got += chunk.length
    if (size > 0) win?.webContents.send('update:progress', Math.min(99, Math.round((got * 100) / size)))
  })
  await pipeline(body, createWriteStream(file))
  if (size > 0 && got !== size) throw new Error('Download incompleto')
  win?.webContents.send('update:progress', 100)

  if (process.platform === 'win32') {
    // installer NSIS per utente: silenzioso, chiude l'app e la rilancia
    spawn(file, ['/S', '--force-run'], { detached: true, stdio: 'ignore' }).unref()
    app.quit()
  } else if (process.platform === 'darwin') {
    const mount = mkdtempSync(join(tmpdir(), 'cele-work-mount-'))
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
