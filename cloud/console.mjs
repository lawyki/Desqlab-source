// The owner's console (/console): what the server did with each of the owner's own requests, and a few fixed commands.
// Only the signed-in owner gets here (mayWatch, asked by cloud/worker.js for every single request); everybody else gets
// the answer of an address that does not exist. Recorded are the owner's requests alone, never a visitor's or a guest's.
// No header is ever read, so no cookie and no key; what looks like a secret inside a body is blanked before it is stored.
import page from './console.html'
import { TUTOR_MODEL, GUARD_MODEL } from '../server/tutor.mjs'
import { secondModel } from '../server/model.mjs'
import { TYPESET_MODEL } from '../server/typeset.mjs'

const FOLDER = 'sys/console/'
const KEEP_MS = 24 * 3600 * 1000
export const KEEP_ROWS = 1000
const SHOWN = 300
const BODY_CAP = 200 * 1024 // what is kept of one body
const CALL_CAP = 400 * 1024 // of one request to Claude: a prompt is long, and it is what one wants to see
const RECORD_CAP = 2 * 1024 * 1024
const READ_MAX = 2 * 1024 * 1024 // a bigger body is not read at all
const RUNNING_AFTER = 1200 // a request that takes longer is shown while it runs

export const mayWatch = (who, isOwner) => Boolean(isOwner && who && ['google', 'session'].includes(who.via))
export const isConsolePath = (path) => path.startsWith('/api/console/')

// ---------------------------------------------------------------- no secrets
const BLANK = '[secret, not kept]'
const SECRET_NAME = /(token|secret|passw|credential|api_?key|authorization|cookie|private_?key)/i
const SECRET_LOOKS = [
  /sk-ant-[\w-]{8,}/g, /ya29\.[\w-]{10,}/g, /\b1\/\/[\w-]{20,}/g, /\beyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]*/g, /GOCSPX-[\w-]{8,}/g, /AIza[\w-]{30,}/g,
  /\bgh[a-z]_\w{20,}/g, /\bgithub_pat_\w{20,}/g, /\bBearer\s+[\w.~+/=-]{16,}/gi, /desq_(?:session|human)=[^;\s"]+/g,
]
const IN_TEXT = /("[^"\\]*(?:token|secret|passw|credential|api_?key|authorization|cookie|private_?key)[^"\\]*"\s*:\s*)"(?:[^"\\]|\\.)*"?/gi
// these carry keys or private links, so nothing of their bodies is kept
const SECRET_ROUTES = /^\/api\/(session|connector|calendar|drive\/(connect|token|disconnect))(\/|$)/
export const secretsOf = (env) => Object.entries(env).filter(([k, v]) => typeof v === 'string' && v.length >= 8 && /KEY|SECRET|TOKEN|PASS/i.test(k)).map(([, v]) => v)

const size = (n) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)

// A value as it may be stored. cuts: why it is not word for word what was sent (such a request is never sent again).
export function clean(value, secrets = [], cuts = new Set()) {
  const text = (s) => {
    if (s.length > 1000 && /^[A-Za-z0-9+/=_\s-]+$/.test(s) && !/\s/.test(s.slice(0, 500))) {
      cuts.add('a picture or file')
      return `[picture or file, ${size(s.length * 0.75)}, not kept]`
    }
    let out = s.replace(/data:([\w/+.-]+);base64,[A-Za-z0-9+/=]{200,}/g, (all, type) => {
      cuts.add('a picture or file')
      return `[${type}, ${size(all.length * 0.75)}, not kept]`
    })
    const before = out
    for (const x of secrets) if (out.includes(x)) out = out.replaceAll(x, BLANK)
    for (const re of SECRET_LOOKS) out = out.replace(re, BLANK)
    out = out.replace(IN_TEXT, `$1"${BLANK}"`)
    if (out !== before) cuts.add('a secret')
    return out
  }
  const walk = (v, name) => {
    if (typeof v === 'string') {
      if (v && SECRET_NAME.test(name)) {
        cuts.add('a secret')
        return BLANK
      }
      return text(v)
    }
    if (Array.isArray(v)) return v.map((x) => walk(x, name))
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, k)]))
    return v
  }
  return walk(value, '')
}

// A body as it is kept: { json } or { text }, with { cut } when something was left out
export function kept(raw, { type = '', secrets = [], cap = BODY_CAP, partial = false } = {}) {
  if (!raw) return null
  const cuts = new Set()
  if (partial) cuts.add('the end')
  let json
  try {
    json = JSON.parse(raw)
  } catch {
    if (type.includes('ndjson') && !partial) {
      try {
        json = raw.trim().split('\n').map((l) => JSON.parse(l))
      } catch {}
    }
  }
  const out = {}
  if (json !== undefined) {
    out.json = clean(json, secrets, cuts)
    const long = JSON.stringify(out.json)
    if (long.length > cap) {
      cuts.add('the end')
      delete out.json
      out.text = long.slice(0, cap)
    }
  } else {
    out.text = clean(raw, secrets, cuts)
    if (out.text.length > cap) {
      cuts.add('the end')
      out.text = out.text.slice(0, cap)
    }
  }
  if (cuts.size) out.cut = [...cuts]
  return out
}

// at most `max` bytes of a stream as text; what comes after is let go
async function readUpTo(body, max) {
  if (!body) return { raw: '', partial: false }
  const reader = body.getReader()
  const parts = []
  let n = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    parts.push(value)
    n += value.byteLength
    if (n > max) {
      reader.cancel().catch(() => {})
      break
    }
  }
  const all = new Uint8Array(n)
  let at = 0
  for (const p of parts) {
    all.set(p, at)
    at += p.byteLength
  }
  return { raw: new TextDecoder().decode(all), partial: n > max }
}
const isText = (type) => !type || /json|text|xml|javascript|urlencoded/i.test(type)
async function bodyOf(message, secrets) {
  const type = message.headers.get('content-type') || ''
  const says = Number(message.headers.get('content-length')) || 0
  if (!isText(type)) {
    message.body?.cancel().catch(() => {})
    return { text: `[${type}${says ? ', ' + size(says) : ''}, not kept]`, cut: ['a picture or file'] }
  }
  const { raw, partial } = await readUpTo(message.body, READ_MAX)
  return kept(raw, { type, secrets, partial })
}

// ---------------------------------------------------------------- what a call costs
// dollars for a million tokens: in, out, read from the cache (writing to it: 1.25 times "in").
// platform.claude.com/docs/en/about-claude/pricing, 28 Dec 2026. A model that is not here shows its tokens only.
const PRICES = { 'claude-opus-5-6': [4, 20, 0.2], 'claude-opus-5-5': [4, 20, 0.2], 'claude-sonnet-5-6': [2, 10, 0.1], 'claude-sonnet-5-5': [2, 10, 0.1], 'claude-fable-5-2': [8, 40, 0.2], 'claude-haiku-5-5': [0.1, 0.5, 0.01] }
export function costOf(model, u) {
  const p = PRICES[Object.keys(PRICES).find((m) => String(model || '').startsWith(m))]
  if (!p || !u) return null
  const [input, read, write] = [u.input_tokens || 0, u.cache_read_input_tokens || 0, u.cache_creation_input_tokens || 0]
  const more = /haiku-5-5/.test(model) && input + read + write > 100000 ? 5 : 1
  return (more * (input * p[0] + write * p[0] * 1.25 + read * p[2] + (u.output_tokens || 0) * p[1])) / 1e6
}

// ---------------------------------------------------------------- recording
const KINDS = [
  [/\/grade(\/stop)?$/, 'grading'], [/^\/api\/tutor\/hear/, 'dictation'], [/^\/api\/tutor/, 'Desq AI'], [/^\/api\/calc$/, 'calculator'], [/\/check$/, 'step check'],
  [/typeset|slides/, 'typeset'], [/\/(translate|guide)$|^\/api\/titles/, 'translation'], [/\/lean/, 'Lean'], [/^\/api\/ways/, 'another way'], [/^\/api\/drive-import|^\/api\/import/, 'import'],
  [/^\/api\/drive|drive-conflict$/, 'Drive'], [/^\/images\/|^\/api\/images/, 'picture'], [/^\/api\/progress\/topics/, 'topics'],
]
export const kindOf = (method, path) => KINDS.find(([re]) => re.test(path))?.[1] || (method === 'GET' || method === 'HEAD' ? 'reading' : 'saving')

const newKey = (now) => String(9e15 - now).padStart(16, '0') + '-' + [...crypto.getRandomValues(new Uint8Array(3))].map((b) => b.toString(16).padStart(2, '0')).join('')
export const ID = /^\d{16}-[0-9a-f]{6}$/ // counts down, so a listing begins with the newest

function errorOf(rec) {
  if (rec.error) return rec.error
  const j = rec.response?.json
  const said = Array.isArray(j) ? j.find((x) => x?.error)?.error : rec.status >= 400 ? j?.error : null
  return typeof said === 'string' ? said : rec.status >= 400 ? rec.response?.text?.trim().slice(0, 160) || `Status ${rec.status}` : null
}
export function summaryOf(rec) {
  const claude = rec.calls.filter((c) => c.to === 'Claude')
  const sum = (f) => claude.reduce((n, c) => n + (f(c) || 0), 0)
  const err = errorOf(rec)
  return {
    at: rec.at, ms: rec.ms, method: rec.method, path: rec.path.slice(0, 200), kind: rec.kind, state: rec.state, status: rec.status,
    ...(claude.length ? { model: claude[0].model, asked: claude.length, in: sum((c) => (c.usage?.input_tokens || 0) + (c.usage?.cache_read_input_tokens || 0) + (c.usage?.cache_creation_input_tokens || 0)), out: sum((c) => c.usage?.output_tokens), cost: sum((c) => c.cost) } : {}),
    ...(rec.calls.some((c) => c.error || c.status >= 400) ? { failed: rec.calls.filter((c) => c.error || c.status >= 400).length } : {}),
    ...(err ? { err: err.slice(0, 160) } : {}),
  }
}
async function store(bucket, rec) {
  // one record never grows without end: the later calls keep their numbers and lose their texts
  let room = RECORD_CAP
  const calls = rec.calls.map((c) => {
    const n = JSON.stringify(c).length
    room -= n
    return room > 0 ? c : { ...c, request: null, response: null, left: true }
  })
  await bucket.put(FOLDER + rec.id + '.json', JSON.stringify({ ...rec, calls }), {
    httpMetadata: { contentType: 'application/json' },
    customMetadata: { s: encodeURIComponent(JSON.stringify(summaryOf(rec))) },
  })
}

// The hands a watched request gets: fetch for Claude (fetchImpl of server/*.mjs) and box() around a container.
function watcher(rec, secrets) {
  const begin = (call) => {
    rec.calls.push(call)
    const t = Date.now()
    call.after = t - rec.at
    return (more) => Object.assign(call, { ms: Date.now() - t }, more)
  }
  return {
    async fetch(url, init = {}) {
      const u = new URL(url)
      const call = { to: 'Claude', path: u.pathname, method: init.method || 'GET', request: kept(typeof init.body === 'string' ? init.body : '', { secrets, cap: CALL_CAP }) }
      call.model = call.request?.json?.model
      const end = begin(call)
      try {
        const res = await fetch(url, init)
        const raw = await res.text()
        const response = kept(raw, { type: res.headers.get('content-type') || '', secrets })
        const usage = response?.json?.usage
        end({ status: res.status, response, usage, cost: costOf(response?.json?.model || call.model, usage), requestId: res.headers.get('request-id') || undefined })
        const headers = new Headers(res.headers)
        for (const h of ['content-encoding', 'content-length']) headers.delete(h) // the text is unpacked already
        return new Response(raw, { status: res.status, statusText: res.statusText, headers })
      } catch (e) {
        end({ error: clean(String(e?.message || e), secrets) })
        throw e
      }
    },
    box: (name, inner) => ({
      async fetch(req) {
        const end = begin({ to: name, path: new URL(req.url).pathname, method: req.method })
        try {
          const res = await inner.fetch(req)
          end({ status: res.status })
          return res
        } catch (e) {
          end({ error: clean(String(e?.message || e), secrets) })
          throw e
        }
      },
    }),
  }
}

// Runs `run(watch)` and records it behind the answer. Nothing in here may ever slow down or break the request itself.
export async function watched(request, path, { env, later = () => {}, kind }, run) {
  const url = new URL(request.url)
  const secrets = secretsOf(env)
  const now = Date.now()
  const query = [...url.searchParams].map(([k, v]) => `${k}=${SECRET_NAME.test(k) || k === 'code' ? BLANK : v}`).join('&')
  const rec = { id: newKey(now), at: now, method: request.method, path: clean(path + (query ? '?' + query : ''), secrets), kind: kind || kindOf(request.method, path), state: 'running', colo: request.cf?.colo, calls: [] }
  const secret = SECRET_ROUTES.test(path)
  const hidden = { text: '[carries keys or a private link, not kept]', cut: ['a secret'] }
  let sent = Promise.resolve()
  if (request.body) {
    if (secret) rec.request = hidden
    else if (Number(request.headers.get('content-length')) > READ_MAX) rec.request = { text: `[${size(Number(request.headers.get('content-length')))}, too big to keep]`, cut: ['everything'] }
    else sent = bodyOf(request.clone(), secrets).then((b) => (rec.request = b)).catch(() => {})
  }
  let early = null
  let earlyAt = 0
  const timer = setTimeout(() => {
    earlyAt = Date.now()
    early = sent.then(() => store(env.DATA, rec)).catch(() => {})
  }, RUNNING_AFTER)
  const finish = async (res) => {
    try {
      if (res) {
        rec.status = res.status
        if (secret) rec.response = hidden
        else rec.response = await bodyOf(res, secrets)
      }
      await sent
    } catch (e) {
      rec.error ||= 'The answer stopped on its way: ' + String(e?.message || e).slice(0, 200)
    }
    clearTimeout(timer)
    rec.ms = Date.now() - rec.at
    rec.state = 'done'
    if (early) {
      await early
      // R2 takes one write a second to the same name
      await new Promise((r) => setTimeout(r, Math.max(0, 1100 - (Date.now() - earlyAt))))
    }
    await store(env.DATA, rec).catch((e) => console.error('console', String(e?.message || e)))
  }
  try {
    const res = await run(watcher(rec, secrets))
    later(finish(res ? res.clone() : null))
    return res
  } catch (e) {
    rec.error = clean(String(e?.message || e), secrets).slice(0, 500)
    later(finish(null))
    throw e
  }
}

// something of the owner's that no request started: the Drive sync with no tab open
export async function note(env, { kind, path, at, result, error }) {
  const secrets = secretsOf(env)
  const rec = { id: newKey(at), at, ms: Date.now() - at, method: 'CRON', path, kind, state: 'done', calls: [], ...(error ? { error: clean(String(error), secrets) } : {}), response: kept(JSON.stringify(result ?? null), { secrets }) }
  await store(env.DATA, rec).catch(() => {})
}

async function listed(bucket, max = Infinity) {
  const out = []
  let cursor
  do {
    const page = await bucket.list({ prefix: FOLDER, cursor, limit: Math.min(1000, max), include: ['customMetadata'] })
    out.push(...page.objects)
    cursor = page.truncated ? page.cursor : undefined
  } while (cursor && out.length < max)
  return out.slice(0, max)
}
async function removeAll(bucket, objects) {
  for (let i = 0; i < objects.length; i += 1000) await bucket.delete(objects.slice(i, i + 1000).map((o) => o.key))
  return objects.length
}
// a day at most and the newest 1000 (from the Worker's cron, every ten minutes)
export async function trim(bucket, now = Date.now()) {
  const all = await listed(bucket)
  return removeAll(bucket, all.filter((o, i) => i >= KEEP_ROWS || now - (9e15 - Number(o.key.slice(FOLDER.length, FOLDER.length + 16))) > KEEP_MS))
}

// ---------------------------------------------------------------- the page and its commands
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })

export function pageResponse() {
  const nonce = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('')
  return new Response(page.replaceAll('__NONCE__', nonce), {
    headers: {
      'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex',
      'content-security-policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'self' 'nonce-${nonce}'; font-src 'self'; img-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`,
    },
  })
}

async function readRecord(bucket, id) {
  if (!ID.test(id)) return null
  const obj = await bucket.get(FOLDER + id + '.json')
  return obj ? obj.json() : null
}

// Only what this server recorded can be sent again, word for word, never something the page made up. To Claude it costs
// money, so the page asks first (`yes`). The rest only reads or calculates: nothing in the notebook ever changes.
const FREE = (rec) => !SECRET_ROUTES.test(rec.path) && !rec.path.includes(BLANK) && (rec.method === 'GET' || (rec.method === 'POST' && rec.path === '/api/calc'))
async function repeat(body, { env, later, run, claude }) {
  const rec = await readRecord(env.DATA, String(body.id || ''))
  if (!rec) return json({ error: 'That request is no longer in the log.' }, 404)
  if (body.call === undefined) {
    if (!FREE(rec)) return json({ error: 'Only reading and calculating can be repeated as a whole. For a grading, open one of its calls to Claude and send that again.' }, 400)
    if (rec.request?.cut) return json({ error: `This request was not kept word for word (${rec.request.cut.join(', ')} left out), so it cannot be sent again.` }, 400)
    const again = new Request('https://desq.internal' + encodeURI(rec.path), { method: rec.method, ...(rec.request ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(rec.request.json ?? rec.request.text) } : {}) })
    const res = await run(again)
    await res.body?.cancel().catch(() => {})
    return json({ ok: true, status: res.status })
  }
  const call = rec.calls[Number(body.call)]
  if (call?.to !== 'Claude' || call.path !== '/v1/messages' || !call.request?.json) return json({ error: 'There is no such call to Claude in this request.' }, 400)
  if (call.request.cut) return json({ error: `This call was not kept word for word (${call.request.cut.join(', ')} left out), so it cannot be sent again.` }, 400)
  if (body.yes !== true) return json({ error: 'This costs money: say yes first.', cost: call.cost ?? null }, 409)
  const { apiKey, baseUrl } = claude(rec.kind)
  if (!apiKey) return json({ error: 'This server has no Claude key.' }, 503)
  const text = JSON.stringify(call.request.json)
  // recorded like any other request, so the answer is in the list
  return watched(new Request('https://desq.internal/claude/again', { method: 'POST' }), `/claude/again (${rec.kind} ${rec.id.slice(-6)})`, { env, later, kind: 'repeated' }, async (watch) => {
    const res = await watch.fetch(`${baseUrl || 'https://api.anthropic.com'}/v1/messages`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' }, body: text,
    })
    const said = await res.json().catch(() => ({}))
    return res.ok ? json({ ok: true, status: res.status }) : json({ error: said?.error?.message || `Claude ${res.status}` }, 502)
  })
}

const timed = async (f) => {
  const t = Date.now()
  try {
    const said = await Promise.race([f(), new Promise((_, no) => setTimeout(() => no(new Error('no answer in 15 s')), 15000))])
    return `${said || 'works'} (${Date.now() - t} ms)`
  } catch (e) {
    return `FAILS: ${String(e?.message || e).slice(0, 200)} (${Date.now() - t} ms)`
  }
}

// deps, from the Worker: who, build(), container(), notebook(), run(request), claude(kind), people(), accounts(), setAccount(asked), lock(asked)
export async function consoleRoute(path, request, { env, later, ...deps }) {
  const method = request.method
  const what = path.slice('/api/console/'.length)
  if (what === 'requests' && method === 'GET') {
    const rows = (await listed(env.DATA, SHOWN)).map((o) => {
      try {
        return { id: o.key.slice(FOLDER.length, -5), ...JSON.parse(decodeURIComponent(o.customMetadata.s)) }
      } catch {
        return null
      }
    })
    return json({ now: Date.now(), rows: rows.filter(Boolean) })
  }
  if (what === 'requests' && method === 'DELETE') return json({ removed: await removeAll(env.ROOT_DATA, await listed(env.DATA)) }) // the owner's part is the whole bucket; scoped() deletes one name at a time
  if (what.startsWith('requests/') && method === 'GET') {
    const rec = await readRecord(env.DATA, what.slice(9))
    return rec ? json(rec) : json({ error: 'That request is no longer in the log.' }, 404)
  }
  if (what === 'repeat' && method === 'POST') {
    const body = await request.json().catch(() => null)
    return repeat(body && typeof body === 'object' ? body : {}, { env, later, ...deps })
  }
  // other accounts: today's use as numbers, limits and blocks (cloud/allowances.mjs), never what somebody wrote
  if (what === 'accounts' && method === 'GET') return json(await deps.accounts())
  if (what === 'accounts' && method === 'POST') {
    const body = await request.json().catch(() => null)
    const { status, body: said } = await deps.setAccount(body && typeof body === 'object' ? body : {})
    return json(said, status)
  }
  // the share of the points that opens the full grading, for everyone
  if (what === 'lock' && (method === 'GET' || method === 'POST')) {
    const body = method === 'POST' ? await request.json().catch(() => null) : null
    const { status, body: said } = await deps.lock(method === 'POST' ? { lock: body?.lock ?? null } : null)
    return json(said, status)
  }
  if (what === 'account' && method === 'GET') return json(await deps.notebook())
  if (what === 'status' && method === 'GET') {
    const has = (k) => (env[k] ? 'set' : 'not set')
    const { apiKey, baseUrl } = deps.claude('grading')
    const model = env.CLAUDE_MODEL || 'claude-opus-5-6'
    const [storage, container, claude, people, build] = await Promise.all([
      timed(async () => void (await env.DATA.head('meta/account.json'))),
      timed(deps.container),
      // asking about a model is free
      apiKey ? timed(async () => {
        const res = await fetch(`${baseUrl || 'https://api.anthropic.com'}/v1/models/${model}`, { headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' } })
        if (!res.ok) throw new Error(`Claude ${res.status}`)
      }) : 'no key',
      deps.people(),
      deps.build(),
    ])
    return json({
      Version: { build, deploy: env.CF_VERSION?.id || 'unknown', deployed: env.CF_VERSION?.timestamp || 'unknown', 'data centre': request.cf?.colo || 'unknown' },
      Works: { 'storage (R2)': storage, 'container (formulas, checks)': container, 'Claude API': claude },
      Models: { grading: model, 'second grader': secondModel(model, env.GRADE_CHECK_MODEL), 'Desq AI': env.TUTOR_MODEL || TUTOR_MODEL, 'check of its replies': env.TUTOR_GUARD_MODEL || GUARD_MODEL, typeset: env.TYPESET_MODEL || TYPESET_MODEL, translation: env.TRANSLATE_MODEL || model },
      Switches: { 'Desq AI': env.TUTOR || 'owner', 'another way': env.WAYS || 'owner', connector: env.CONNECTOR || 'owner' },
      // only whether each is there: the value never leaves the Worker
      Secrets: Object.fromEntries(['ANTHROPIC_API_KEY', 'TUTOR_API_KEY', 'GOOGLE_CLIENT_SECRET', 'DRIVE_TOKEN_KEY', 'TURNSTILE_SECRET'].map((k) => [k, has(k)])),
      'Everybody, numbers only': people,
    })
  }
  return null
}
