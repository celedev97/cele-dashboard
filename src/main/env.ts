import { app } from 'electron'
import { join } from 'node:path'
import dotenv from 'dotenv'

export function loadEnv(): void {
  // dev: root del repo; prod: accanto all'eseguibile
  dotenv.config({ path: join(app.getAppPath(), '.env') })
  dotenv.config({ path: join(process.cwd(), '.env') })
}

export function requireEnv(name: string): string {
  const v = process.env[name]
  if (!v) throw new Error(`Variabile ${name} mancante nel .env`)
  return v
}
