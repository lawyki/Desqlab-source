// A notebook of one's own is made on purpose: signing in only says who somebody is, and nothing is stored for them
// until they press "Create my notebook" (public/account.js) and so accept the Terms. What they chose there is one
// small record, meta/account.json in their part of the bucket:
//   { v, role, school, subjects, maths, terms, acceptedAt, createdAt, updatedAt, ai }
// ai: the AI they chose, and what they told it (public/own-ai.js); not there for plain Desq AI.
//
// - Whoever had anything stored before these steps existed has a notebook already and never sees them; their record
//   appears the first time they change something in Settings.
// - Creating needs the person check (when it is on) and counts against a daily limit for each network address:
//   NEW_ACCOUNTS_PER_DAY, 200 by default, so that a whole school behind one address can sign up in a lesson.
import { clean, TERMS_VERSION } from '../public/profile.js'
import { cleanAi } from '../public/own-ai.js'
import { USED, takeOne } from './housekeeping.mjs'

const RECORD = 'meta/account.json'
export const PER_DAY = 200
export const NO_ACCOUNT = { error: 'Create your notebook first: open Desq and choose Create my notebook.', code: 'no-account' }
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })

// parts of the bucket known to hold a notebook: that never becomes untrue while a Worker lives
const known = new Set()
export const _forget = () => known.clear() // tests

export async function readRecord(data) {
  const obj = await data.get(RECORD)
  return obj ? obj.json().catch(() => ({})) : null
}
// env: with DATA scoped to the person, isOwner and userPrefix
export async function hasNotebook(env) {
  if (env.isOwner || known.has(env.userPrefix)) return true
  const page = await env.DATA.list({ limit: 1 })
  if (!page.objects.length) return false
  if (known.size > 20000) known.clear()
  known.add(env.userPrefix)
  return true
}

const shown = (r) => (r ? clean(r) : null)
// for /api/config
export async function accountConfig(env) {
  if (!(await hasNotebook(env))) return { profile: null, newAccount: true }
  const record = await readRecord(env.DATA)
  const ai = cleanAi(record?.ai)
  return { profile: shown(record), newAccount: false, ...(ai ? { ai } : {}) }
}

const put = (env, record, opts = {}) => env.DATA.put(RECORD, JSON.stringify(record), { ...opts, httpMetadata: { contentType: 'application/json' } })

// POST /api/account makes the notebook, PUT changes what was chosen.
// app: { needsPass() -> a Response or null, address -> a hash of the network address }
export async function accountApi(request, env, app) {
  if (request.method === 'GET') return json(await accountConfig(env))
  if (request.method !== 'POST' && request.method !== 'PUT') return json({ error: 'not found' }, 404)
  let body
  try {
    body = JSON.parse(await request.text())
  } catch {}
  if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ error: 'not an object' }, 400)
  const now = new Date().toISOString()
  const there = await hasNotebook(env)

  if (request.method === 'PUT') {
    if (!there) return json(NO_ACCOUNT, 403)
    const before = (await readRecord(env.DATA)) || {}
    const record = { v: 1, ...before, ...clean({ ...before, ...body }), updatedAt: now }
    if ('ai' in body) {
      record.ai = cleanAi(body.ai)
      if (!record.ai) delete record.ai // back to Desq AI: what it knew is forgotten
    }
    await put(env, record)
    return json({ ok: true, profile: clean(record), ai: record.ai || null })
  }

  // pressed twice, or made in another tab: it is there, and stays as it is
  if (there) return json({ ok: true, existed: true, profile: clean(await readRecord(env.DATA)) })
  if (body.terms !== TERMS_VERSION) return json({ error: 'The Terms of use have changed. Load the page again to read them.', code: 'terms' }, 409)
  const human = await app.needsPass()
  if (human) return human
  const limit = Number(env.NEW_ACCOUNTS_PER_DAY) || PER_DAY
  const used = await takeOne(env.ROOT_DATA, `${USED}new-accounts/${now.slice(0, 10)}/${app.address}/`, limit)
  if (!used.ok) return json({ error: 'Many notebooks were made from this network today. Try again tomorrow, or from another network.', code: 'too-many' }, 429)
  const record = { v: 1, ...clean(body), terms: TERMS_VERSION, acceptedAt: now, createdAt: now }
  // only the first of two presses writes
  const made = await put(env, record, { onlyIf: new Headers({ 'if-none-match': '*' }) })
  known.add(env.userPrefix)
  return json({ ok: true, existed: made === null, profile: clean(made === null ? await readRecord(env.DATA) : record) })
}
