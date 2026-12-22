// Local stand-in for the Supabase board, for development and the real-browser checks. DEV TOOL ONLY:
// never deployed, never given a real key. It runs supabase/schema.sql, items.sql and test-clock.sql in
// PGlite (in-memory Postgres) and answers POST /rest/v1/rpc/<fn> like PostgREST does, calling every
// function as `anon` exactly as production does. Only the five board_* functions can be called.
//
//   npm run board:dev                       (port 54321, key "dev", memory only)
//   node scripts/dev-board-server.mjs 4500 --key dev --data /tmp/board-data   (keep rows between runs)
//
// Environment alternatives: BOARD_DEV_PORT, BOARD_DEV_KEY, BOARD_DEV_DATA, BOARD_DEV_ORIGIN
// (the page origin allowed by CORS; default: any http://127.0.0.1 or http://localhost origin).
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'

const read = (name) => readFileSync(fileURLToPath(new URL(`../supabase/${name}`, import.meta.url)), 'utf8')

const args = process.argv.slice(2)
const flag = (name) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : undefined
}
const port = Number(args.find((a) => /^\d+$/.test(a)) ?? flag('port') ?? process.env.BOARD_DEV_PORT ?? 54321)
const key = flag('key') ?? process.env.BOARD_DEV_KEY ?? 'dev'
const dataDir = flag('data') ?? process.env.BOARD_DEV_DATA
const allowedOrigin = flag('origin') ?? process.env.BOARD_DEV_ORIGIN

const FUNCTIONS = new Set(['board_join', 'board_submit', 'board_rename', 'board_leave', 'board_top'])
// Argument names and SQL casts, in the order of each function's signature.
const SIGNATURES = {
  board_join: [['p_token', 'text'], ['p_nickname', 'text'], ['p_class', 'text']],
  board_submit: [['p_token', 'text'], ['p_items', 'jsonb'], ['p_backfill', 'boolean']],
  board_rename: [['p_token', 'text'], ['p_nickname', 'text'], ['p_class', 'text']],
  board_leave: [['p_token', 'text']],
  board_top: [['p_period', 'text'], ['p_class', 'text'], ['p_token', 'text']],
}

const db = new PGlite(dataDir)
await db.waitReady
const fresh = (await db.query("select to_regclass('public.players') as t")).rows[0].t === null
if (fresh) {
  await db.exec('create role anon nologin; create role authenticated nologin;')
  await db.exec(read('schema.sql'))
  await db.exec(read('items.sql'))
  await db.exec(read('test-clock.sql'))
}

// PGlite runs one statement at a time: queue calls so each `set role anon` ... `reset role` pair is whole.
let queue = Promise.resolve()
const asAnon = (fn, body) => {
  const run = async () => {
    const sig = SIGNATURES[fn]
    const params = sig.map(([name, type]) => {
      const v = body[name]
      if (v === undefined || v === null) return null
      return type === 'jsonb' ? JSON.stringify(v) : v
    })
    const placeholders = sig.map(([, type], i) => `$${i + 1}::${type}`).join(', ')
    await db.exec('set role anon')
    try {
      return (await db.query(`select public.${fn}(${placeholders}) as r`, params)).rows[0].r
    } finally {
      await db.exec('reset role')
    }
  }
  const next = queue.then(run, run)
  queue = next.catch(() => {})
  return next
}

const corsFor = (origin) => {
  if (!origin) return {}
  const ok = allowedOrigin ? origin === allowedOrigin : /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin)
  if (!ok) return {}
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'apikey, authorization, content-type, accept, prefer',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Max-Age': '600',
    Vary: 'Origin',
  }
}

const send = (res, status, cors, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...cors })
  res.end(body === undefined ? '' : JSON.stringify(body))
}

const server = createServer((req, res) => {
  const cors = corsFor(req.headers.origin)
  const match = /^\/rest\/v1\/rpc\/([a-z_]+)$/.exec((req.url ?? '').split('?')[0])
  if (req.method === 'OPTIONS') return send(res, 204, cors)
  if (!match || !FUNCTIONS.has(match[1])) return send(res, 404, cors, { message: 'Not found' })
  if (req.method !== 'POST') return send(res, 405, cors, { message: 'Method not allowed' })
  if (req.headers.apikey !== key) return send(res, 401, cors, { message: 'Invalid API key' })
  const chunks = []
  let size = 0
  req.on('data', (c) => {
    size += c.length
    if (size > 1_000_000) req.destroy()
    else chunks.push(c)
  })
  req.on('end', async () => {
    let body
    try {
      body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
      if (body === null || typeof body !== 'object' || Array.isArray(body)) throw new Error('shape')
    } catch {
      return send(res, 400, cors, { message: 'Bad request' })
    }
    try {
      const result = await asAnon(match[1], body)
      if (process.env.BOARD_DEV_LOG) console.log(match[1], JSON.stringify(result).slice(0, 120))
      send(res, 200, cors, result)
    } catch (e) {
      send(res, 400, cors, { message: String(e?.message ?? e) })
    }
  })
})

server.listen(port, '127.0.0.1', () => {
  console.log(`Local board listening on http://127.0.0.1:${port} (key "${key}", ${dataDir ? `data in ${dataDir}` : 'memory only'})`)
})

const stop = () => server.close(() => db.close().finally(() => process.exit(0)))
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
