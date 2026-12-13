import { mkdir, readFile, readdir } from 'node:fs/promises'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const JSON_TYPES = new Set([114, 3802])

const state = { config: {}, admins: new Set() }

export let db

export const config = {
  get(key) {
    return state.config[key]
  }
}

export function isAdmin(email) {
  return state.admins.has(String(email || '').toLowerCase())
}

function normalize(result) {
  for (const row of result.rows) {
    for (const field of result.fields || []) {
      const value = row[field.name]
      if (JSON_TYPES.has(field.dataTypeID) && typeof value === 'string') {
        try { row[field.name] = JSON.parse(value) } catch { /* keep text */ }
      } else if (field.dataTypeID === 20 && typeof value === 'bigint') {
        row[field.name] = value.toString()
      }
    }
  }
  return result
}

export async function init() {
  const raw = JSON.parse(await readFile(join(root, 'studio.config.json'), 'utf8'))
  state.config = {
    enquiries_enabled: raw.enquiries_enabled === true,
    business_identity: typeof raw.business_identity === 'string' ? raw.business_identity : '',
    privacy_email: typeof raw.privacy_email === 'string' ? raw.privacy_email : '',
    retention_notice: typeof raw.retention_notice === 'string' ? raw.retention_notice : ''
  }
  state.admins = new Set((Array.isArray(raw.admins) ? raw.admins : []).map(email => String(email).trim().toLowerCase()).filter(Boolean))

  const dataDir = join(root, 'data', 'pglite')
  await mkdir(dataDir, { recursive: true })
  const pg = new PGlite(dataDir)
  await pg.waitReady

  await pg.exec('CREATE TABLE IF NOT EXISTS schema_migrations (id TEXT PRIMARY KEY)')
  const files = (await readdir(join(root, 'migrations'))).filter(name => name.endsWith('.sql')).sort()
  for (const file of files) {
    const applied = await pg.query('SELECT 1 FROM schema_migrations WHERE id = $1', [file])
    if (applied.rows.length) continue
    await pg.exec(await readFile(join(root, 'migrations', file), 'utf8'))
    await pg.query('INSERT INTO schema_migrations (id) VALUES ($1)', [file])
  }

  await pg.exec(`
    CREATE TABLE IF NOT EXISTS invited_users (
      email TEXT PRIMARY KEY,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS login_codes (
      email TEXT PRIMARY KEY,
      code TEXT NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL
    );
  `)

  db = {
    query(text, params) {
      const pending = params === undefined ? pg.query(text) : pg.query(text, params)
      return pending.then(normalize)
    }
  }
}
