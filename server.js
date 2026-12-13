import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import { db, init, isAdmin } from './lib/db.js'

const root = fileURLToPath(new URL('.', import.meta.url))
const publicDir = join(root, 'public')
const port = Number(process.env.PORT) || 3000
const sessionCookie = 'tezly_session'

const routes = new Map([
  ['/api/enquiry', () => import('./api/enquiry.js')],
  ['/api/workspace', () => import('./api/workspace.js')],
  ['/api/delivery', () => import('./api/delivery.js')],
  ['/api/content', () => import('./api/content.js')],
  ['/api/admin/enquiries', () => import('./api/admin/enquiries.js')],
  ['/api/admin/studio', () => import('./api/admin/studio.js')],
  ['/api/admin/delivery', () => import('./api/admin/delivery.js')],
  ['/api/admin/content', () => import('./api/admin/content.js')]
])

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8'
}

function jsonReplacer(_key, value) {
  return typeof value === 'bigint' ? value.toString() : value
}

function sendJson(raw, status, data, extra = {}) {
  const body = JSON.stringify(data, jsonReplacer)
  raw.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
    ...extra
  })
  raw.end(body)
}

function makeRes(raw) {
  let sent = false
  const headers = {}
  return {
    setHeader(name, value) {
      headers[name.toLowerCase()] = value
      return this
    },
    status(code) {
      this.statusCode = code
      return this
    },
    statusCode: 200,
    json(data) {
      if (sent) return this
      sent = true
      sendJson(raw, this.statusCode, data, headers)
      return this
    }
  }
}

function cookies(req) {
  const out = {}
  for (const part of String(req.headers.cookie || '').split(';')) {
    const index = part.indexOf('=')
    if (index === -1) continue
    out[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim())
  }
  return out
}

function sessionHeader(token, maxAge) {
  return `${sessionCookie}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}`
}

async function currentUser(req) {
  const token = cookies(req)[sessionCookie]
  if (!token) return null
  const { rows } = await db.query('SELECT email FROM sessions WHERE token = $1 AND expires_at > now()', [token])
  if (!rows.length) return null
  const email = rows[0].email
  return { email, admin: isAdmin(email) }
}

function loginUrl(req) {
  let next = '/workspace'
  const referer = req.headers.referer || req.headers.referrer
  if (referer) {
    try {
      const page = new URL(referer)
      const sameHost = !req.headers.host || page.host === req.headers.host
      if (sameHost && page.pathname.startsWith('/') && !page.pathname.startsWith('/api') && !page.pathname.startsWith('/login')) {
        next = page.pathname + page.search
      }
    } catch { /* keep the workspace default */ }
  }
  return '/login?next=' + encodeURIComponent(next)
}

async function readBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > 262144) {
      const error = new Error('Request is too large.')
      error.status = 413
      throw error
    }
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString('utf8')
}

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

async function handleAuth(req, res, url) {
  if (url.pathname === '/api/auth/session' && req.method === 'GET') {
    const user = await currentUser(req)
    return res.json({ user: user ? { email: user.email } : null })
  }
  if (url.pathname === '/api/auth/signout' && req.method === 'POST') {
    const token = cookies(req)[sessionCookie]
    if (token) await db.query('DELETE FROM sessions WHERE token = $1', [token])
    res.setHeader('set-cookie', sessionHeader('', 0))
    return res.json({ ok: true })
  }
  if (url.pathname !== '/api/auth/start' && url.pathname !== '/api/auth/verify') return null
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  const rawBody = await readBody(req)
  let body = {}
  if (rawBody) {
    try { body = JSON.parse(rawBody) } catch { return res.status(400).json({ error: 'Invalid request.' }) }
  }
  const email = String(body.email || '').trim().toLowerCase()
  if (!emailPattern.test(email)) return res.status(400).json({ error: 'Enter a valid email.' })
  if (url.pathname === '/api/auth/start') {
    const invited = await db.query('SELECT 1 FROM invited_users WHERE email = $1', [email])
    if (!invited.rows.length && !isAdmin(email)) return res.status(403).json({ error: 'This email has not been invited.' })
    const code = String(randomInt(0, 1000000)).padStart(6, '0')
    await db.query(`INSERT INTO login_codes (email, code, expires_at) VALUES ($1, $2, now() + interval '10 minutes')
      ON CONFLICT (email) DO UPDATE SET code = EXCLUDED.code, expires_at = EXCLUDED.expires_at`, [email, code])
    console.log(`Sign-in code for ${email}: ${code}`)
    return res.json({ ok: true, code })
  }
  const code = String(body.code || '').trim()
  if (!/^\d{6}$/.test(code)) return res.status(400).json({ error: 'Enter the six-digit code.' })
  const found = await db.query('SELECT code FROM login_codes WHERE email = $1 AND expires_at > now()', [email])
  const expected = found.rows[0]?.code || ''
  const valid = expected.length === code.length && timingSafeEqual(Buffer.from(expected), Buffer.from(code))
  if (!valid) return res.status(401).json({ error: 'That code is incorrect or has expired.' })
  await db.query('DELETE FROM login_codes WHERE email = $1', [email])
  const token = randomBytes(32).toString('hex')
  await db.query(`INSERT INTO sessions (token, email, expires_at) VALUES ($1, $2, now() + interval '14 days')`, [token, email])
  res.setHeader('set-cookie', sessionHeader(token, 60 * 60 * 24 * 14))
  return res.json({ user: { email } })
}

async function resolveStatic(pathname) {
  let rel = pathname
  try { rel = decodeURIComponent(pathname) } catch { return null }
  if (rel.includes('\0')) return null
  if (rel.length > 1 && rel.endsWith('/')) rel = rel.slice(0, -1)
  const candidates = rel === '/' ? ['index.html'] : [rel.slice(1), rel.slice(1) + '.html']
  for (const candidate of candidates) {
    const full = resolve(publicDir, candidate)
    if (full !== publicDir && !full.startsWith(publicDir + sep)) continue
    try {
      if ((await stat(full)).isFile()) return full
    } catch { /* try the next candidate */ }
  }
  return null
}

async function serveStatic(raw, pathname) {
  const file = await resolveStatic(pathname)
  const target = file || join(publicDir, '404.html')
  const body = await readFile(target)
  raw.writeHead(file ? 200 : 404, {
    'content-type': types[extname(target)] || 'application/octet-stream',
    'content-length': body.length
  })
  raw.end(body)
}

await init()

const server = createServer(async (req, raw) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`)
  try {
    if (url.pathname.startsWith('/api/auth/')) {
      const res = makeRes(raw)
      const handled = await handleAuth(req, res, url)
      if (handled === null) sendJson(raw, 404, { error: 'Not found' })
      return
    }
    const load = routes.get(url.pathname)
    if (load) {
      const res = makeRes(raw)
      const route = await load()
      const methods = route.methods || ['GET']
      if (!methods.includes(req.method)) return res.status(405).json({ error: 'Method not allowed' })
      const access = route.access || 'admin'
      const user = await currentUser(req)
      if (access !== 'public') {
        if (!user) return res.status(401).json({ error: 'Sign in required', login_url: loginUrl(req) })
        if (access === 'admin' && !user.admin) return res.status(403).json({ error: 'Administrator access required' })
      }
      let rawBody = ''
      let body = {}
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        rawBody = await readBody(req)
        if (rawBody && String(req.headers['content-type'] || '').toLowerCase().includes('application/json')) {
          try { body = JSON.parse(rawBody) } catch { return res.status(400).json({ error: 'Invalid request.' }) }
        }
      }
      const query = {}
      for (const [key, value] of url.searchParams) query[key] = value
      await route.default({ method: req.method, headers: req.headers, rawBody, body, query, user }, res)
      return
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return sendJson(raw, 404, { error: 'Not found' })
    await serveStatic(raw, url.pathname)
  } catch (error) {
    console.error(error)
    if (!raw.headersSent) sendJson(raw, error.status || 500, { error: error.status ? error.message : 'Something went wrong.' })
  }
})

server.listen(port, () => {
  console.log(`Tezly is running at http://localhost:${port}`)
})
