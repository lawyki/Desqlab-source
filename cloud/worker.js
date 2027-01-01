// Desq in the cloud: the Worker keeps the data in R2, checks who is signed in, serves the pages and calls Claude.
// The container (Dockerfile) draws formulas, checks steps and runs pdflatex; it keeps no data and may sleep.
import { Container, getContainer } from '@cloudflare/containers'
import { Buffer } from 'node:buffer'
import { translateHtml, sha256Hex } from '../server/translate.mjs'
import { translateGuide, GUIDE_MAX_CHARS } from '../server/guide.mjs'
import { extractTasks, statementToHtml } from '../server/extract.mjs'
import {
  newSet, updateSet, importedSet, setTaskOps, applyTaskEdit, importedParts, partsTotal, taskStatus,
  gradeParts, recordGrading, callOff, wasCalledOff, checksLocked, protectScored, modeChange, effectiveMode, creationFields, gradingWaits, GRADING_WAITS,
  SUMMARY_VERSION, lobbySetKey, newId, isReadyMade,
  taskLeanSummary, leanState, plainValues, tutorHeld,
} from '../public/sets.js'
import { MOST } from '../public/addmany.js'
import { markHelp, migrateTask, settleHelp, isMechanical, levelOf } from '../public/learning.js'
import { SUBJECTS, cleanRecord, cleanChange, withChange } from '../public/academy.js'
import * as Templates from '../public/templates.js'
import { dedupeKey, originSetKey, cleanOrigin, withGuideSource, cleanAssigned, cleanTraining, takeAssigned } from '../public/origins.js'
import * as DriveToken from './drivetoken.mjs'
import * as Session from './session.mjs'
import * as Microsoft from './microsoft.mjs'
import * as LinkPreview from './linkpreview.mjs'
import { driveClient, syncPass } from '../public/drivesync.js'
import { FIELDS as VERSION_FIELDS, KEY_RE, isFork, keyToIso, planSave, pruneKeys } from '../public/versions.js'
import { searchDoc } from '../public/search.js'
import { cleanTitles, titlesOf, needsTitles } from '../public/titles.js'
import { cleanTools } from '../public/tasktools.js'
import { isPhysics, toolUse } from '../public/calcrule.js'
import { makeTitles, TITLES_AT_ONCE } from '../server/titles.mjs'
import { readDerived } from './derived.mjs'
import { overStorage, fullMessage, noteStored, sizeOf } from './storage.mjs'
import { isAppPath } from '../public/paths.js'
import { sentMatchesSaved, NOT_SAVED, promptMatchesSaved, STATEMENT_CHANGED } from '../public/answer.js'
import { progressDoc, progressModel, topicItems, withoutHeld } from '../public/progress.js'
import { repairStamp } from '../public/drillrepair.js'
import { groupIssues, topicsKey } from '../server/topics.mjs'
import { leanAction } from '../server/leanflow.mjs'
import { typesetTask } from '../server/typeset.mjs'
import { gradeAnswer } from '../server/grade.mjs'
import { cleanContext, guideOpen, heldGrading, previousOf, workMark } from '../public/ways.js'
import { keepOpened, sealedRef } from '../public/sealed.js'
import * as Another from '../server/another.mjs'
import { workStep } from '../server/onestep.mjs'
import { mayStep, NO_STEP } from '../public/onestep.js'
import { WAYS as WAY_RECORDS, publicWay } from '../public/methods.js'
import { hear, HearError, HEAR_BODY_MAX } from '../server/hear.mjs'
import { tutorReply, readRequest as readTutorRequest, TutorError, EXAM_CLOSED as TUTOR_EXAM, BODY_MAX as TUTOR_BODY_MAX } from '../server/tutor.mjs'
import { render as renderFigure, clean as cleanFigure, picturesOfFigure, workOf } from '../public/figure.js'
import { typeOfBytes } from '../public/picfile.js'
import { cleanWork } from '../public/calc.js'
import * as Typeset from '../public/typeset.js'
import { cleanDeck } from '../public/slides.js'
import { clientKey, crossSiteWrite, staticCacheControl, gradeTooLarge, withoutTestSettings, plainPath, limitedBody, TooLarge } from './guard.mjs'
import * as Human from './human.mjs'
import * as Allow from './allowances.mjs'
import { LimitError, underDailyLimit, dailyLimit } from './allowances.mjs'
import * as Account from './account.mjs'
import * as Connector from './connector.mjs'
import * as Calendar from './calendar.mjs'
import * as Console from './console.mjs'
import { formulaFile } from './lobbyformulas.mjs'
import { USED, countUnder, takeOne, takeShared, cleanUp } from './housekeeping.mjs'

export class DesqCompute extends Container {
  defaultPort = 8080
  sleepAfter = '15m'
  // The container has no API key and no internet: if somebody got past the LaTeX walls, there is nothing to read and
  // nowhere to send it.
  enableInternet = false

  constructor(ctx, env) {
    super(ctx, env)
    this.envVars = {
      PORT: '8080',
      HOST: '0.0.0.0',
      ALLOW_PUBLIC: '1', // the Worker has already checked the login
      DATA_DIR: '/tmp/desq-data',
      WARM: '1',
    }
  }
}

// The Lean checker (checker/lean) in a container of its own, the largest, since Mathlib needs it. It takes minutes to
// load, so the page wakes it when the Lean tab opens.
export class LeanCompute extends Container {
  defaultPort = 8080
  sleepAfter = '10m'
  enableInternet = false // it checks proofs with what is in its image: nothing in it needs the network
}

// env.watch: only while a request of the owner's is recorded for the console (cloud/console.mjs)
const watchedBox = (env, name, box) => (env.watch ? env.watch.box(name, box) : box)

// DEV_LEAN_URL (local tests under wrangler dev only): a checker/lean/server.mjs running elsewhere
const leanBox = (env) => watchedBox(env, 'Lean', leanBoxOf(env))
const leanBoxOf = (env) =>
  env.DEV_LEAN_URL
    ? {
        fetch: async (req) => {
          const u = new URL(req.url)
          const body = ['GET', 'HEAD'].includes(req.method) ? undefined : await req.text()
          return fetch(env.DEV_LEAN_URL + u.pathname, { method: req.method, headers: req.headers, body })
        },
      }
    : getContainer(env.LEAN_COMPUTE, 'lean')
// Claude for the Lean flow; DEV_ANTHROPIC_URL (wrangler dev only) is a mock of the Messages API for local tests
const leanApi = (env) => ({ apiKey: env.ANTHROPIC_API_KEY || (env.DEV_ANTHROPIC_URL ? 'dev' : ''), baseUrl: env.DEV_ANTHROPIC_URL, model: env.LEAN_MODEL, fetchImpl: env.watch?.fetch })
const leanAvailable = (env) => Boolean((env.LEAN_COMPUTE || env.DEV_LEAN_URL) && leanApi(env).apiKey)

async function leanHealth(env) {
  try {
    const res = await leanBox(env).fetch(new Request('http://lean/health'))
    const data = await res.json().catch(() => ({}))
    return res.ok ? data : { ready: false, starting: true, error: data.error || `Lean ${res.status}` }
  } catch (e) {
    // the container is still starting (or failed to): the page asks again
    return { ready: false, starting: true, error: String(e.message || e) }
  }
}
const leanCheck = (env) => async (source, theorem) => {
  const res = await leanBox(env).fetch(new Request('http://lean/check', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ source, theorem }) }))
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || `Lean ${res.status}`)
  return data
}
const LEAN_STARTING = 'Lean is starting (loading Mathlib takes a few minutes after a pause). Desq tries again by itself.'

// DEV_COMPUTE_URL (only for local tests under wrangler dev, never set in production): the stateless grader and step
// checker of a local server/index.js instead of the container
const compute = (env) => watchedBox(env, 'container', computeOf(env))
const computeOf = (env) =>
  env.DEV_COMPUTE_URL
    ? {
        fetch: async (req) => {
          const u = new URL(req.url)
          const body = ['GET', 'HEAD'].includes(req.method) ? undefined : await req.text()
          return fetch(env.DEV_COMPUTE_URL + u.pathname + u.search, { method: req.method, headers: req.headers, body })
        },
      }
    : getContainer(env.DESQ_COMPUTE, 'desq')

// a stand-in formula image while the renderer is away: the LaTeX source, typeset plainly
function latexFallbackSvg(latex) {
  const text = String(latex).slice(0, 400)
  const esc = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  const w = Math.max(16, Math.round(text.length * 8.4) + 8)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="24" viewBox="0 0 ${w} 24" role="img" aria-label="${esc}"><text x="4" y="17" font-family="'Times New Roman', Times, serif" font-style="italic" font-size="16" fill="#1f2328">${esc}</text></svg>`
  return new Response(svg, { headers: { 'content-type': 'image/svg+xml; charset=utf-8', 'cache-control': 'no-store', 'x-desq-formula': 'fallback' } })
}

// A formula image is a picture and nothing more. Opened as a page of its own (its address in the address bar) it
// runs no script and loads nothing, whatever the LaTeX made the renderer write into it.
const SVG_CSP = "default-src 'none'; style-src 'unsafe-inline'; sandbox"
function formulaSvg(res) {
  const out = new Response(res.body, res)
  out.headers.set('content-security-policy', SVG_CSP)
  return out
}
const MATH_MAX_LATEX = 4000
// new formula images a minute for one address (wrangler.jsonc "ratelimits", MATH_LIMIT); images already drawn come
// from the edge cache and are not counted. Without the binding, or if the limiter fails, nothing is limited.
async function underMathLimit(env, request, weight = 1) {
  if (!env.MATH_LIMIT?.limit) return true
  try {
    return (await env.MATH_LIMIT.limit({ key: clientKey(request), delta: weight })).success
  } catch {
    return true
  }
}

// a formula of the ready-made lobbies: drawn when the site was built, so it never waits for the container
async function readyFormula(env, latex) {
  if (!env.ASSETS || !latex) return null
  try {
    const res = await env.ASSETS.fetch(new Request(`https://desq.assets/${await formulaFile(latex)}`))
    return res.ok ? res : null
  } catch {
    return null
  }
}
// The container sleeps after a quiet while and takes seconds to wake, and MathJax two more to start. Somebody who
// opens the app will soon want a formula of their own, so it is woken then, with a formula everybody has.
const wakeFormulas = (env, ctx) => ctx?.waitUntil?.(Promise.resolve().then(() => compute(env).fetch(new Request('https://desq.compute/math.svg?latex=x'))).catch(() => {}))

// ---------------------------------------------------------------- the address: www.desqlab.com
// The old addresses (desqlab.com, desq.lwyki.com) answer for good: pages go on with a 301, once a notebook kept only in
// that browser is handed over (public/moved.html -> /api/handoff -> public/handoff.html). Their /api, images and
// scripts keep working for open tabs and the owner's backup. MOVE_LIVE turns the redirects on; tests set the addresses.
const MOVE_LIVE = true
function moveConfig(env) {
  const origin = env.DESQ_ORIGIN || 'https://www.desqlab.com'
  const host = new URL(origin).host
  const old = String(env.DESQ_OLD_HOSTS ?? 'desq.lwyki.com,desqlab.com').split(',').map((h) => h.trim()).filter((h) => h && h !== host)
  const twin = host.startsWith('www.') ? host.slice(4) : 'www.' + host
  return { origin, host, twin: old.includes(twin) ? null : twin, old, live: env.DESQ_MOVED != null ? env.DESQ_MOVED === '1' : MOVE_LIVE }
}
const HANDOFF_MAX = 50 * 1024 * 1024
const HANDOFFS_PER_DAY = 200
const handoffKey = (token) => `moves/${token}.json`
const newToken = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

async function handoffRoute(path, request, env, mv, onOld) {
  if (path === '/api/handoff') {
    // only the old address hands notebooks over
    if (request.method !== 'POST' || !onOld) return json({ error: 'not found' }, 404)
    // anyone can reach this without signing in and it stores up to 50 MB: a few a minute for each address
    if (!(await underRateLimit(env, request, 24))) return json({ error: TOO_MANY }, 429)
    if (Number(request.headers.get('content-length') || 0) > HANDOFF_MAX) return json({ error: 'The notebook is too large to move this way: download it instead.' }, 413)
    const text = await request.text()
    if (text.length > HANDOFF_MAX) return json({ error: 'The notebook is too large to move this way: download it instead.' }, 413)
    let b = null
    try {
      b = JSON.parse(text)
    } catch {}
    if (!b || typeof b !== 'object' || !b.stores || typeof b.stores !== 'object') return json({ error: 'not a notebook' }, 400)
    // kept for 30 days and open to anyone: so many a day in all, whatever addresses they come from
    if (!(await takeOne(env.DATA, `${USED}handoff/${new Date().toISOString().slice(0, 10)}/`, HANDOFFS_PER_DAY)).ok) return json({ error: 'Too many notebooks were moved today. Download yours instead, or try again tomorrow.' }, 429)
    const token = newToken()
    await env.DATA.put(handoffKey(token), text, { httpMetadata: { contentType: 'application/json' }, customMetadata: { at: new Date().toISOString(), from: new URL(request.url).host } })
    return json({ token })
  }
  const m = path.match(/^\/api\/handoff\/([A-Za-z0-9_-]{24,64})(\/done)?$/)
  if (!m) return null
  const [, token, done] = m
  const obj = await env.DATA.get(handoffKey(token))
  if (!done) {
    if (request.method !== 'GET') return json({ error: 'not found' }, 404)
    if (!obj) return json({ error: 'not found' }, 404)
    return new Response(obj.body, { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
  }
  if (request.method !== 'POST') return json({ error: 'not found' }, 404)
  if (!obj) return json({ ok: true })
  // taken: moved aside, never deleted outright
  const text = await obj.text()
  await env.DATA.put(`moves/done/${token}.json`, text, { httpMetadata: { contentType: 'application/json' }, customMetadata: { ...(obj.customMetadata || {}), takenAt: new Date().toISOString() } })
  await env.DATA.delete(handoffKey(token))
  return json({ ok: true })
}

// an answer of the API: somebody's notebook or a passing state, so no browser, proxy or edge keeps a copy
const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } })

// ---------------------------------------------------------------- who is asking (Google sign-in, then a session)
const certsCache = {}

// fresh: ask again even though the keys are less than an hour old. When the key server cannot be reached, the keys
// already held keep working.
async function jwks(url, { fresh = false } = {}) {
  const c = certsCache[url]
  if (!fresh && c && Date.now() - c.at < 3600_000 && c.keys.length) return c.keys
  try {
    const res = await fetch(url)
    if (!res.ok) throw new Error(`keys ${res.status}`)
    const { keys = [] } = await res.json()
    if (!keys.length) throw new Error('no keys')
    certsCache[url] = { at: Date.now(), keys }
    return keys
  } catch (e) {
    if (c?.keys.length) return c.keys
    throw e
  }
}

const b64urlBytes = (s) => Uint8Array.from(Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64'))
const b64urlJson = (s) => JSON.parse(Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'))

// check: whether the token's claims hold; keyOk: whether this key may sign such a token
async function verifyJwt(token, certsUrl, check, keyOk = () => true) {
  try {
    const [h, p, sig] = token.split('.')
    const header = b64urlJson(h)
    const payload = b64urlJson(p)
    if (!(payload.exp > Math.floor(Date.now() / 1000)) || !check(payload)) return null
    let jwk = (await jwks(certsUrl)).find((k) => k.kid === header.kid)
    // a key we have not seen: the signer may have changed keys since we last asked (at most one more ask a minute)
    if (!jwk && Date.now() - (certsCache[certsUrl]?.at || 0) > 60_000) jwk = (await jwks(certsUrl, { fresh: true })).find((k) => k.kid === header.kid)
    if (!jwk || !keyOk(jwk, payload)) return null
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify'])
    const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlBytes(sig), new TextEncoder().encode(`${h}.${p}`))
    return ok ? payload : null
  } catch {
    return null
  }
}

// Google ID tokens are accepted only for our own OAuth client (the in-app "Sign in with Google")
// and for the audiences listed in GOOGLE_EXTRA_AUDS (comma-separated, e.g. the Apps Script backup).
const allowedGoogleAuds = (env) =>
  [env.GOOGLE_CLIENT_ID, ...String(env.GOOGLE_EXTRA_AUDS || '').split(',')].map((a) => String(a || '').trim()).filter(Boolean)

// Who is asking: { email, shown, via, by } or null. email is the account, a Google address or ms:<directory>:<person>;
// shown is the address to show, never to decide by.
// Taken from a Google ID token ("Authorization: Bearer", also for backups from Apps Script) or the desq_session cookie.
// DEV_GOOGLE_CERTS_URL: tests only.
const googleIdentity = async (token, env) => {
  const auds = allowedGoogleAuds(env)
  const p = await verifyJwt(token, env.DEV_GOOGLE_CERTS_URL || 'https://www.googleapis.com/oauth2/v3/certs', (x) =>
    ['https://accounts.google.com', 'accounts.google.com'].includes(x.iss) && // only a plain yes counts: any other value (the word "false" too) is a no
    (x.email_verified === true || x.email_verified === 'true') && auds.includes(x.aud),
  )
  return typeof p?.email === 'string' && p.email ? { email: String(p.email).toLowerCase(), via: 'google' } : null
}
async function identify(request, env, ctx) {
  const bearer = (request.headers.get('authorization') || '').match(/^Bearer\s+(.+)$/i)
  const fromToken = bearer ? await googleIdentity(bearer[1].trim(), env) : null
  const sid = Session.readCookie(request)
  const fromSession = sid ? await Session.open(env.DATA, sid, { later: ctx?.waitUntil ? (p) => ctx.waitUntil(p) : undefined }).catch(() => null) : null
  // the same person both ways: the session counts (so the app does not start another); a token for someone
  // else wins (another account signed in)
  if (fromSession && (!fromToken || fromToken.email === fromSession.email)) return { ...fromSession, via: 'session', sid }
  if (fromToken) return fromToken
  // local tests only: guard.mjs withoutTestSettings takes this away at any other address
  if (env.ALLOW_PUBLIC === '1') return { email: ownerEmails(env)[0] || 'public', via: 'public' }
  return null
}

const randomHex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('')

const sha256hex = async (s) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')

// The owner's data stays at the bucket root (tasks/, images/, trash/); every other user gets u/<hash>/.
// OWNER_EMAIL may list several addresses (comma-separated) that all open the owner's notebook.
const ownerEmails = (env) =>
  String(env.OWNER_EMAIL || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)

async function prefixFor(email, env) {
  if (ownerEmails(env).includes(email)) return ''
  return 'u/' + (await sha256hex(email)).slice(0, 24) + '/'
}

function scoped(bucket, prefix) {
  return {
    get: (k) => bucket.get(prefix + k),
    head: (k) => bucket.head(prefix + k),
    async put(k, v, o) {
      const put = await bucket.put(prefix + k, v, o)
      if (prefix && put !== null) noteStored(prefix, v) // a guest's room (cloud/storage.mjs)
      return put
    },
    delete: (k) => bucket.delete(prefix + k),
    async list(opts = {}) {
      const page = await bucket.list({ ...opts, prefix: prefix + (opts.prefix || '') })
      return {
        truncated: page.truncated,
        cursor: page.cursor,
        objects: page.objects.map((o) => ({ key: o.key.slice(prefix.length), size: o.size, uploaded: o.uploaded, etag: o.etag, customMetadata: o.customMetadata })),
      }
    },
  }
}

// ---------------------------------------------------------------- storage (R2)
const ID_RE = /^[a-z0-9-]+$/i
const taskKey = (id) => {
  if (!ID_RE.test(id)) throw new Error('bad id')
  return `tasks/${id}.json`
}

function summary(t) {
  const last = (t.gradings || []).at(-1)
  const steps = t.lastCheck?.results || []
  return {
    id: t.id,
    title: t.title,
    subject: t.subject,
    source: t.source,
    maxPoints: t.maxPoints,
    updatedAt: t.updatedAt,
    createdAt: t.createdAt,
    lastScore: last ? last.result.points : null,
    gradedAt: last ? last.at : null,
    stepErrors: steps.filter((r) => r.status === 'error').length,
    stepWarnings: steps.filter((r) => r.status === 'warn').length,
    driveFileId: t.origin?.driveFileId || undefined,
    driveNumber: t.origin?.number || undefined,
    driveConflict: t.driveConflict ? true : undefined,
    setId: t.setId || undefined,
    copyOf: t.copyOf || undefined,
    ...taskStatus(t),
  }
}

async function readTask(env, id) {
  const obj = await env.DATA.get(taskKey(id))
  if (!obj) return null
  return obj.json()
}

// etag: write only if the stored task is still the one that was read (false when it has changed meanwhile)
async function writeTask(env, task, { etag } = {}) {
  plainValues(task)
  // the list view reads this summary from the object metadata, without opening every task
  const meta = JSON.stringify(summary(task))
  const put = await env.DATA.put(taskKey(task.id), JSON.stringify(task, null, 2), {
    httpMetadata: { contentType: 'application/json' },
    customMetadata: meta.length < 1900 ? { summary: meta } : {},
    ...(etag ? { onlyIf: { etagMatches: etag } } : {}),
  })
  return put !== null
}

// Changes a stored task without losing what another request saves at the same moment: read, apply, write only if nobody
// wrote in between, else again. apply(task) changes it in place; it may return a Response (stop) or false (no change).
// Returns { task }, { task, same: true }, { response } or { missing: true }.
const saveTask = (env, id, apply) => saveObject(env, taskKey(id), apply, (task, etag) => writeTask(env, task, { etag }), 'task')

// a task that came again with "assigned: teacher" gives its mark to the one that is here; null when nothing changed
async function markAssigned(env, id, from) {
  if (!cleanAssigned(from?.assigned)) return null
  const saved = await saveTask(env, id, (t) => {
    if (takeAssigned(t, from) === false) return false
    t.updatedAt = new Date().toISOString() // its file in Drive gets the line too
  })
  return saved.task && !saved.same ? { ...saved.task, marked: true } : null
}

// The same for any stored object. Writers that arrive together wait a little longer each time (and not equally long),
// so each gets its turn; R2 itself refuses writes to one object that come too fast, which is waited out the same way.
const ACADEMY_KEY = 'meta/academy.json'
const TEMPLATES_KEY = 'meta/templates.json'
const WRITE_TRIES = 14
async function saveObject(env, key, apply, write, kind) {
  let refused = null
  let refusals = 0
  for (let attempt = 0; attempt < WRITE_TRIES; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, Math.min(600, 15 * 2 ** attempt) * (0.4 + Math.random())))
    const obj = await env.DATA.get(key)
    if (!obj) return { missing: true }
    const x = await obj.json()
    const out = await apply(x)
    if (out instanceof Response) return { response: out }
    if (out === false) return { [kind]: x, same: true }
    try {
      refused = null
      if (await write(out && typeof out === 'object' ? out : x, obj.etag)) return { [kind]: out && typeof out === 'object' ? out : x }
    } catch (e) {
      refused = e
      if (++refusals > 5) break
    }
  }
  throw refused || new Error(`The ${kind} is being changed by another request. Try again in a moment.`)
}

// The progress docs and the search index of every task, from the cache in cloud/derived.mjs: only tasks changed since
// the last request are opened (a full read took 4–5 s for a notebook of several hundred tasks)
// What they are made with has a name of its own (cloud/build-assets.js, derive-ids.json), so a deploy that leaves that
// code alone keeps them: with the deployment's id every deploy cost the next visit 18 s.
let deriveIds = null
async function codeOf(env, name) {
  if (!deriveIds) {
    const res = await env.ASSETS?.fetch(new Request('https://desq.assets/derive-ids.json')).catch(() => null)
    deriveIds = res?.ok ? await res.json().catch(() => null) : null
  }
  return deriveIds?.[name] || String(env.CF_VERSION?.id || 'dev')
}
const AS_IT_IS = '1' // the version of a cache that keeps the objects themselves
const progressDocs = async (env, later) => {
  const docs = await readDerived(env.DATA, { prefix: 'tasks/', name: 'progress-docs', version: await codeOf(env, 'progress'), derive: (t) => (t?.id ? progressDoc(t) : null), later })
  return env.isOwner ? docs : withoutHeld(docs)
}
const searchDocs = async (env, later) => readDerived(env.DATA, { prefix: 'tasks/', name: 'search-docs', version: await codeOf(env, 'search'), derive: (t) => (t?.id ? searchDoc(t) : null), later })

// every task whole, for /api/export: the Drive sync asks for it every few minutes, and opening them one by one took 16 s
const wholeTasks = (env, later) => readDerived(env.DATA, { prefix: 'tasks/', name: 'tasks', version: AS_IT_IS, derive: (t) => t, later, parts: 16 })

// the objects under these keys, 25 at a time and in the same order; one that is missing or unreadable is left out
async function readJsonKeys(env, keys) {
  const out = []
  for (let i = 0; i < keys.length; i += 25) {
    const batch = await Promise.all(keys.slice(i, i + 25).map(async (k) => (await env.DATA.get(k))?.json().catch(() => null)))
    for (const x of batch) if (x) out.push(x)
  }
  return out
}

// ---------------------------------------------------------------- the trash: trash/<taskId>.json, trash/sets/<setId>.json
const trashMeta = (x) => ({
  title: String(x?.title || '').slice(0, 300),
  subject: String(x?.subject || '').slice(0, 60),
  course: String(x?.course || '').slice(0, 40),
  setId: ID_RE.test(x?.setId || '') ? x.setId : '',
  taskCount: Array.isArray(x?.taskIds) ? String(x.taskIds.length) : '',
  deletedAt: new Date().toISOString(),
})
async function listTrash(env) {
  const tasks = []
  const sets = []
  let cursor
  let opened = 0
  do {
    const page = await env.DATA.list({ prefix: 'trash/', cursor, include: ['customMetadata'] })
    for (const o of page.objects) {
      const mt = o.key.match(/^trash\/([a-z0-9-]+)\.json$/i)
      const ms = o.key.match(/^trash\/sets\/([a-z0-9-]+)\.json$/i)
      if (!mt && !ms) continue
      let md = o.customMetadata || {}
      // deleted before the trash view: open it once for its title (a few hundred at most)
      if (!md.title && opened < 300) {
        opened++
        const x = await (await env.DATA.get(o.key))?.json().catch(() => null)
        if (x) md = { ...trashMeta(x), deletedAt: '' }
      }
      const base = { title: md.title || 'Untitled', deletedAt: md.deletedAt || (o.uploaded ? new Date(o.uploaded).toISOString() : '') }
      if (mt) tasks.push({ id: mt[1], ...base, subject: md.subject || '', setId: md.setId || undefined })
      else sets.push({ id: ms[1], ...base, course: md.course || '', subject: md.subject || '', taskCount: Number(md.taskCount) || 0 })
    }
    cursor = page.truncated ? page.cursor : undefined
  } while (cursor)
  const newest = (a, b) => (b.deletedAt || '').localeCompare(a.deletedAt || '')
  return { tasks: tasks.sort(newest), sets: sets.sort(newest) }
}

// ---------------------------------------------------------------- version history (B2, public/versions.js)
// history/<taskId>/<key>.json, the last 50 per task; the object metadata carries what the list needs.
const historyPrefix = (id) => {
  if (!ID_RE.test(id)) throw new Error('bad id')
  return `history/${id}/`
}
async function listVersions(env, id) {
  const prefix = historyPrefix(id)
  const out = []
  let cursor
  do {
    const page = await env.DATA.list({ prefix, cursor, include: ['customMetadata'] })
    for (const o of page.objects) {
      const key = o.key.slice(prefix.length).replace(/\.json$/, '')
      if (!KEY_RE.test(key)) continue
      const md = o.customMetadata || {}
      const at = md.at || keyToIso(key)
      out.push({ key, at, savedAt: md.savedAt || at, via: md.via || 'edit', hash: md.hash || '', title: md.title || '' })
    }
    cursor = page.truncated ? page.cursor : undefined
  } while (cursor)
  return out.sort((a, b) => a.key.localeCompare(b.key))
}
// after a save of the editable fields; prev: the task before it. Never blocks the save itself.
async function recordVersion(env, task, { prev = null, via = 'edit', base } = {}) {
  try {
    const stored = await listVersions(env, task.id)
    const { writes } = await planSave({ latest: stored.at(-1) || null, prev, task, via, fork: isFork(prev, { base }) })
    for (const w of writes) {
      await env.DATA.put(`${historyPrefix(task.id)}${w.key}.json`, JSON.stringify({ taskId: task.id, ...w }), {
        httpMetadata: { contentType: 'application/json' },
        customMetadata: { at: w.at, savedAt: w.savedAt, via: w.via, hash: w.hash, title: w.title.slice(0, 300) },
      })
    }
    if (writes.length) {
      const keys = new Set([...stored.map((v) => v.key), ...writes.map((w) => w.key)])
      for (const k of pruneKeys(keys)) await env.DATA.delete(`${historyPrefix(task.id)}${k}.json`)
    }
  } catch (e) {
    console.error('version history', task.id, e)
  }
}

// ---------------------------------------------------------------- task sets (docs/roadmap-sets-polish-lean.md, A)
const setKey = (id) => {
  if (!ID_RE.test(id)) throw new Error('bad id')
  return `sets/${id}.json`
}
async function readSet(env, id) {
  const obj = await env.DATA.get(setKey(id))
  return obj ? obj.json() : null
}
async function writeSet(env, set, { etag } = {}) {
  const put = await env.DATA.put(setKey(set.id), JSON.stringify(set, null, 2), { httpMetadata: { contentType: 'application/json' }, ...(etag ? { onlyIf: { etagMatches: etag } } : {}) })
  return put !== null
}
// change a stored set without losing what another request does to it at the same moment (as saveTask): apply(set)
// changes it in place or returns the new set. Returns { set }, or { missing: true }.
const saveSet = (env, id, apply) => saveObject(env, setKey(id), apply, (set, etag) => writeSet(env, set, { etag }), 'set')
const leaveSet = (env, setId, ids) =>
  saveSet(env, setId, (s) => {
    const left = (s.taskIds || []).filter((x) => !ids.includes(x))
    if (left.length === (s.taskIds || []).length) return false
    Object.assign(s, { taskIds: left, updatedAt: new Date().toISOString() })
  })
// run fn for every item, ten at a time
async function eachOf(list, fn, n = 10) {
  for (let i = 0; i < list.length; i += n) await Promise.all(list.slice(i, i + n).map(fn))
}
async function listSets(env, later) {
  const out = await readDerived(env.DATA, { prefix: 'sets/', name: 'sets', version: AS_IT_IS, derive: (s) => s, later })
  return out.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''))
}

// add, remove or reorder the tasks of a set; tasks that join leave their old set, and task.setId follows
async function changeSetTasks(env, set, ops) {
  // only tasks that exist can join
  const { added: wanted } = setTaskOps(set, ops)
  const there = new Set(set.taskIds || [])
  await eachOf(wanted, async (id) => (await env.DATA.head(taskKey(id))) && there.add(id), 25)
  let added = []
  let removed = []
  const saved = await saveSet(env, set.id, (fresh) => {
    const out = setTaskOps(fresh, ops)
    added = out.added.filter((id) => there.has(id))
    removed = out.removed
    return { ...out.set, taskIds: out.set.taskIds.filter((id) => there.has(id) || !out.added.includes(id)), updatedAt: new Date().toISOString() }
  })
  if (saved.missing) return set // the set was deleted meanwhile
  const next = saved.set
  // each task as it is at that moment: its answer may be saved while it moves
  const left = new Map() // old set -> the tasks that leave it
  await eachOf(added, async (id) => {
    let old = null
    await saveTask(env, id, (t) => {
      old = t.setId && t.setId !== next.id ? t.setId : null
      if (t.setId === next.id) return false
      t.setId = next.id
    })
    if (old) left.set(old, [...(left.get(old) || []), id])
  })
  await dropMembership(env, removed, next.id)
  for (const [id, ids] of left) await leaveSet(env, id, ids)
  return next
}
// these tasks no longer belong to the set (one that joined another set meanwhile stays there)
const dropMembership = (env, ids, setId) =>
  eachOf(ids, (id) =>
    saveTask(env, id, (t) => {
      if (t.setId !== setId) return false
      delete t.setId
    }),
  )

// a new task from what the page or a helper sent; not written yet
async function newTask(env, body, { id, now = new Date().toISOString(), files } = {}) {
  const task = {
    id: id || newId(now),
    title: body.title || 'Untitled task',
    subject: body.subject || 'Mathematics (long)',
    source: body.source || '',
    maxPoints: body.maxPoints ?? 12,
    promptHtml: body.promptHtml || '',
    promptHtmlFi: '',
    promptFiSourceHash: null,
    promptFiHash: null,
    guidelines: body.guidelines || '',
    answerHtml: '',
    answerText: '',
    createdAt: now,
    updatedAt: now,
    lastCheck: null,
    gradings: [],
  }
  if (body.parts) applyTaskEdit(task, { parts: body.parts }, ['parts'])
  creationFields(task, body)
  await adoptFinnish(task, body)
  return withOpened(env, task, undefined, files) // the owner's have the text from the start
}
// New tasks that were written with this set's id get their place in it. A set deleted meanwhile lets them go.
async function joinSet(env, setId, ids, at = {}) {
  const saved = await saveSet(env, setId, (s) => {
    const { set, added } = setTaskOps(s, { add: ids, ...at })
    return added.length ? { ...set, updatedAt: new Date().toISOString() } : false
  })
  if (saved.missing) await dropMembership(env, ids, setId)
}
// { tasks: [body with its own id and setId], sets: [fields of new sets, with their ids], again }. Each task is written
// once, then each set once. again: sent once more, as the first answer got lost; what is here already stays as it is.
async function addMany(env, { tasks, sets, again }) {
  const from = Date.now()
  const files = new Map()
  const bodies = tasks.filter((t) => t && typeof t === 'object' && ID_RE.test(t.id || ''))
  const made = new Map()
  for (const s of Array.isArray(sets) ? sets : []) if (s && typeof s === 'object' && ID_RE.test(s.id || '')) made.set(s.id, newSet(s))
  const here = new Set()
  await eachOf([...new Set(bodies.map((t) => t.setId))].filter((id) => typeof id === 'string' && ID_RE.test(id)), async (id) => (await env.DATA.head(setKey(id))) && here.add(id))
  const members = new Map() // set id -> its new tasks that are written, in the order sent
  let failed = null
  await eachOf([...bodies.entries()], async ([i, body]) => {
    try {
      const old = await env.DATA.head(taskKey(body.id))
      if (old && !again) throw Object.assign(new Error('Another task has this id. Try again.'), { taken: true })
      const setId = here.has(body.setId) || made.has(body.setId) ? body.setId : null
      if (!old) {
        const task = await newTask(env, body, { id: body.id, now: new Date(from + i).toISOString(), files }) // in order, also by time
        if (setId) task.setId = setId
        await writeTask(env, task)
      }
      if (setId) members.set(setId, [...(members.get(setId) || []), [i, body.id]])
    } catch (e) {
      failed ||= e
    }
  })
  // also after a failure: what was written is never left outside its set
  await eachOf([...members], async ([id, list]) => {
    const ids = list.sort((a, b) => a[0] - b[0]).map((x) => x[1])
    if (here.has(id)) return joinSet(env, id, ids, made.has(id) ? { order: ids } : {})
    await writeSet(env, { ...made.get(id), taskIds: ids })
  })
  if (failed) throw failed
  return { added: bodies.length }
}

// The list comes from the cache too: listing 1200 tasks with their metadata took 2.7 s. Its version is that of the
// summaries, so it goes stale exactly when they do.
async function listTasks(env, { later } = {}) {
  const out = await readDerived(env.DATA, { prefix: 'tasks/', name: 'summaries', version: `s${SUMMARY_VERSION}`, derive: (t) => (t?.id ? summary(t) : null), later, bulk: () => listedSummaries(env, { later }) })
  return out.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
}

// Every summary from the objects' metadata, by key with the etag. Old or missing summaries are made again in batches of
// 25 and written back after the answer (later): one by one inside the request, 140 tasks took 24 s.
async function listedSummaries(env, { later } = {}) {
  const out = new Map()
  const stale = []
  let cursor
  do {
    const page = await env.DATA.list({ prefix: 'tasks/', cursor, include: ['customMetadata'] })
    for (const o of page.objects) {
      let s = null
      try {
        s = JSON.parse(o.customMetadata?.summary || 'null')
      } catch {}
      if (s && s.sv === SUMMARY_VERSION) out.set(o.key, { e: o.etag, d: s })
      else stale.push(o.key)
    }
    cursor = page.truncated ? page.cursor : undefined
  } while (cursor)
  const writes = []
  for (let i = 0; i < stale.length; i += 25) {
    const batch = await Promise.all(
      stale.slice(i, i + 25).map(async (k) => {
        const obj = await env.DATA.get(k)
        const t = await obj?.json().catch(() => null)
        return t ? { k, t, etag: obj.etag } : null
      }),
    )
    for (const x of batch) {
      if (!x) continue
      const { k, t, etag } = x
      out.set(k, { e: etag, d: summary(t) })
      // (a summary too long for the metadata is read from the task every time, as before: nothing to write)
      if (migrateTask(t) || JSON.stringify(summary(t)).length < 1900) writes.push({ t, etag })
    }
  }
  if (writes.length) {
    const writeAll = async () => {
      for (let i = 0; i < writes.length; i += 10) {
        await Promise.all(writes.slice(i, i + 10).map(({ t, etag }) => writeTask(env, t, { etag }).catch(() => {})))
      }
    }
    // without a later (Drive pass, tests) the writes finish before the list is returned
    if (later) later(writeAll())
    else await writeAll()
  }
  return out
}


// Images pasted into tasks are stored as images/<name>; for grading they are sent inline. One request holds at most `room`
// bytes of them: this Worker shares 128 MB among its requests, and Claude refuses a picture over 10 MB in base64. One
// that is left out keeps its address, and the grader is told so.
const INLINE_ONE = 7.5 * 1024 * 1024
const INLINE_ALL = 16 * 1024 * 1024
async function inlineImages(env, list, room = { left: INLINE_ALL }) {
  for (const it of list) {
    if (it.kind !== 'image') continue
    const m = String(it.value || '').match(/(?:^|\/)images\/([A-Za-z0-9._-]+)$/)
    if (!m) continue
    const obj = await env.DATA.get('images/' + m[1])
    if (!obj) continue
    if (obj.size > INLINE_ONE || obj.size > room.left) {
      await obj.body?.cancel().catch(() => {})
      continue
    }
    room.left -= obj.size
    const type = obj.httpMetadata?.contentType || 'image/png'
    it.value = `data:${type};base64,${Buffer.from(await obj.arrayBuffer()).toString('base64')}`
  }
  return list
}

// asIs: an answer that went well is handed on without being read. A big deck's PDF and pages are some 40 MB, and
// reading and writing them anew would take several times that of the 128 MB this Worker shares among its requests.
async function callCompute(env, path, body, { asIs = false } = {}) {
  const res = await compute(env).fetch(
    new Request('http://container' + path, {
      method: 'POST',
      // whose work it is (a hash or a folder name, never an address or an e-mail): the container lets people take
      // turns (server/fairqueue.js), so one of them sending a lot does not hold up the others
      headers: { 'content-type': 'application/json', 'x-desq-who': env.who || '' },
      body: JSON.stringify(body),
    }),
  )
  if (asIs && res.ok) return new Response(res.body, { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
  const data = await res.json().catch(() => ({}))
  if (res.status === 429) throw new LimitError(data.error || 'The server is busy. Try again in a moment.')
  if (!res.ok) throw new Error(data.error || `compute ${res.status}`)
  return data
}

const EDITABLE = ['title', 'subject', 'source', 'maxPoints', 'promptHtml', 'promptHtmlFi', 'guidelines', 'answerHtml', 'answerText', 'parts', 'gradingMode', 'packRef', 'skills', 'tools', 'originKind', 'assigned', 'training', 'help', 'moveOn', 'doc', 'deck']

// The English (promptHtml) and Finnish (promptHtmlFi) statements are "in sync" when
// promptFiSourceHash = sha256(promptHtml) and promptFiHash = sha256(promptHtmlFi): then neither is translated again.
async function markInSync(task) {
  task.promptFiSourceHash = await sha256Hex(task.promptHtml || '')
  task.promptFiHash = await sha256Hex(task.promptHtmlFi || '')
}

// what changed on the task besides the new grading: its official grade and step checks made with the grading
const afterGrading = (t, set) => ({
  officialGrade: t.officialGrade || null,
  firstTry: t.firstTry || null,
  mode: effectiveMode(t, set),
  lastCheck: t.lastCheck || null,
  partChecks: (t.parts || []).map((p) => ({ id: p.id, lastCheck: p.lastCheck || null })),
})

// A Finnish statement that comes with the task (import, task-writing chats) counts as the translation
// of the English one, so it is not translated again until one of them is edited.
async function adoptFinnish(task, body) {
  if (typeof body.promptHtmlFi === 'string' && body.promptHtmlFi.trim()) {
    task.promptHtmlFi = body.promptHtmlFi
    await markInSync(task)
  }
}

// Guests share the owner's API key: a daily allowance for each and a ceiling for all together (cloud/allowances.mjs)
// The person check (cloud/human.mjs) stands before a new notebook only: free accounts are easy to make in bulk. Whoever has
// a notebook is never asked again, on any browser; what they use is held by the daily limits below.
async function newAccountNeedsPass(env, request) {
  if (env.isOwner || !Human.enabled(env) || (await Human.hasPass(env, request, clientKey(request)))) return null
  return json({ error: 'Confirm that you are a person first.', code: 'human' }, 403)
}

// A grading that Claude never answered, because it was away or refused for a reason of Desq's own, costs nobody a use. One
// that Claude did answer, or found too large or wrong, stays counted: it may have cost money.
const unspent = (giveBack) => async (e) => {
  if (e?.api !== undefined && ![200, 400, 413].includes(e.api)) await giveBack().catch(() => {})
  throw e
}

// ---------------------------------------------------------------- the marking guidelines in the other language
// For reading only (server/guide.mjs), made when somebody opens them and kept by their text: a ready-made task's once
// for everybody, one's own in one's own notebook.
const guideKey = async (guidelines, to) => `meta/guides/${to}/${await sha256Hex(guidelines || '')}.json`
const canTranslateGuides = (env) => Boolean(env.ANTHROPIC_API_KEY || env.DEV_ANTHROPIC_URL)
// the ready-made task with this packRef, or null. planned: also one that only the owner has
async function readyTask(env, ref, planned = false) {
  const lobby = /^([a-z0-9][a-z0-9-]*)\//.exec(String(ref || ''))?.[1]
  if (!lobby || !env.ASSETS) return null
  for (const dir of planned ? ['', 'planned/'] : ['']) {
    const r = await env.ASSETS.fetch(new Request(`https://desq.assets/lobby-data/${dir}${lobby}.json`))
    const l = r.ok ? await r.json().catch(() => null) : null
    const t = (l?.topics || []).flatMap((tp) => tp.sets || []).flatMap((s) => s.tasks || []).find((x) => x.packRef === ref)
    if (t) return dir && !sealedRef(t.guidelines) ? t : { ...t, guidelines: await readyGuidelines(env, ref) }
  }
  return null
}
// a ready-made task's marking guidelines ('' when there is none): the site's own files hold them, never served
// files: a Map to keep the read files in, for a request that asks for many
async function readyGuidelines(env, ref, files = new Map()) {
  if (!ref || !env.ASSETS) return ''
  const lobby = ref.split('/')[0]
  if (!files.has(lobby)) files.set(lobby, env.ASSETS.fetch(new Request(`https://desq.assets/lobby-data/keys/${lobby}.json`)).then((r) => (r.ok ? r.json().catch(() => null) : null)))
  const keys = await files.get(lobby)
  return keys && Object.hasOwn(keys, ref) ? keys[ref] : ''
}
// the task with its guidelines in the place of the line that stands for them (public/sealed.js), when they may open
async function withOpened(env, t, lock, files) {
  const ref = sealedRef(t?.guidelines)
  if (ref && (env.isOwner || (await earnedOpen(env, ref, t, lock ?? (await Allow.lockOf(env)))))) t.guidelines = (await readyGuidelines(env, ref, files)) || t.guidelines
  return t
}
// A ready-made task's grading detail is held back the same way its guidelines are (heldGrading in ways.js): until the task
// is earned, a non-owner gets only the first view of each grading. The full grading stays stored and opens with the lock.
// `open` is the same decision withOpened made: the owner, a task that is not sealed, or one whose guidelines have opened.
const holdResult = (open, r) => (open ? r : heldGrading(r))
// the ref a grading was made under, even after the task's guidelines field was edited (public/sets.js stamps it)
const stampedRef = (t) => t?.officialGrade?.sealed || (Array.isArray(t?.gradings) ? t.gradings.find((g) => g?.sealed)?.sealed : '') || ''
// Hold back the full detail of the gradings that were made while the task was sealed, below the lock. Which gradings
// those are is decided per grading, by the seal stamped on it when it was made (public/sets.js) or, for one made before
// stamps, by the sealed line still being there — never by the task's current guidelines field alone, which the owner of
// a copy can edit. So replacing the sealed line does not un-hold a grading made while it was sealed (the line's departure
// stamps them, stampDeparting), and a fresh grading made afterwards on one's own guidelines is shown in full. The owner
// sees everything, and an earned open (by real points, keepShare) opens the whole task as before.
async function holdGradings(env, t, lock) {
  if (!t || env.isOwner) return t
  const line = sealedRef(t.guidelines)
  const ref = line || stampedRef(t)
  if (!ref) return t
  if (await earnedOpen(env, ref, t, lock ?? (await Allow.lockOf(env)))) return t
  const wasSealed = (g) => Boolean(g?.sealed || line)
  if (Array.isArray(t.gradings)) t.gradings = t.gradings.map((e) => (e?.result && wasSealed(e) ? { ...e, result: heldGrading(e.result) } : e))
  if (t.officialGrade && wasSealed(t.officialGrade)) t.officialGrade = heldGrading(t.officialGrade)
  return t
}
// A non-owner removing the sealed line stamps the ref onto the gradings that were made while it was there (hadRef), so
// those gradings stay held by the stamp afterwards. Gradings made before this deploy carry no stamp, so this is what
// keeps them held once the line is gone. A save that keeps the line (or adds a corrected one) changes nothing.
function stampDeparting(task, hadRef) {
  if (!hadRef || sealedRef(task?.guidelines)) return
  for (const g of task.gradings || []) if (g && !g.sealed) g.sealed = hadRef
  if (task.officialGrade && !task.officialGrade.sealed) task.officialGrade.sealed = hadRef
}
// the items a grading was made on, small enough to keep: text/math by value, a figure or picture by its mark (the same one
// or not). Kept on a sealed grading so the next grading can tell which rows had the same work, without the browser's word.
const workItemsOf = (lists) =>
  lists.flat().filter(Boolean).map((i) => (i.kind === 'image' || i.kind === 'figure' ? { kind: i.kind, mark: i.mark || workMark(i.value) } : { kind: i.kind, value: i.value }))
// the previous grading a sealed task is graded against, built from the server's own last grading, never the browser's
// context: its points, its rows (with their places), and the work snapshot kept with it (server/rows.mjs sameWork).
function serverPrevious(last) {
  if (!last?.result) return undefined
  const prev = previousOf(last)
  // the same guard rowsBefore (public/ways.js) makes: rows keep their points only when every row has its id and a work
  // snapshot is kept, so the two stay in step
  if (last.result.asked && Array.isArray(last.result.criteria) && last.result.criteria.every((c) => c?.row) && Array.isArray(last.work)) {
    prev.asked = last.result.asked
    prev.rows = last.result.criteria
    prev.work = last.work
  }
  return prev
}
// On import, only the grade route may write a grading's seal stamp and work snapshot (serverPrevious trusts them). A
// grading whose id the notebook already has is replaced by the stored one; any other loses its stamp and work, so a
// sender cannot plant forged earlier points. The owner imports freely.
function trustImportedGradings(task, old, isOwner) {
  if (isOwner || !Array.isArray(task.gradings)) return
  const stored = new Map((old?.gradings || []).map((g) => [g.id, g]))
  task.gradings = task.gradings.map((g) => {
    if (g && stored.has(g.id)) return stored.get(g.id)
    if (g && typeof g === 'object') { const { sealed, work, ...rest } = g; return rest }
    return g
  })
}
// Points in a saved task can be anybody's words (an import, a changed maxPoints). So the best share of a ready-made task's
// real points that a grading made here has reached is kept beside the notebook, and only that opens its guidelines.
const sharePath = (ref) => `meta/opened/${ref}.json`
async function earnedOpen(env, ref, t, lock) {
  if (!guideOpen(t, lock)) return false
  const kept = await (await env.DATA.get(sharePath(ref)))?.json().catch(() => null)
  return reaches(kept?.points, kept?.max, lock)
}
const reaches = (points, max, lock) => max > 0 && guideOpen({ gradings: [{ result: { points, max_points: max } }] }, lock)
async function keepShare(env, ref, grade) {
  const max = Math.max(Number((await readyTask(env, ref))?.maxPoints) || 0, Number(grade?.max_points) || 0)
  const points = Number(grade?.points) || 0
  const kept = await (await env.DATA.get(sharePath(ref)))?.json().catch(() => null)
  if (max && !(kept?.max > 0 && kept.points / kept.max >= points / max)) await env.DATA.put(sharePath(ref), JSON.stringify({ points, max }))
}
// allowed: a Response that says no, asked only when Claude has to be; bucket: where the translation is kept
async function guideRoute(env, bucket, task, to, allowed) {
  const key = await guideKey(task.guidelines, to)
  const kept = await bucket.get(key)
  if (kept) return json(await kept.json())
  if (!canTranslateGuides(env)) return json({ error: 'Translation is not set up on this server.' }, 503)
  const no = await allowed()
  if (no) return no
  const texts = await translateGuide(task, { to, apiKey: env.ANTHROPIC_API_KEY || 'dev', model: env.TRANSLATE_MODEL || env.CLAUDE_MODEL, baseUrl: env.DEV_ANTHROPIC_URL, fetchImpl: env.watch?.fetch })
  await bucket.put(key, JSON.stringify({ texts }), { httpMetadata: { contentType: 'application/json' } })
  return json({ texts })
}
const GUIDES_USED_UP = 'Today\'s translations of marking guidelines are used up. They show as they were written.'

// ---------------------------------------------------------------- Desq AI (server/tutor.mjs)
// Its own key when there is one (TUTOR_API_KEY), so what the tutor spends is seen and capped by itself.
const tutorKey = (env) => env.TUTOR_API_KEY || env.ANTHROPIC_API_KEY || (env.DEV_ANTHROPIC_URL ? 'dev' : '')
// who has it: the owner at first; TUTOR=all everyone signed in, within the limits below; TUTOR=off nobody
const tutorOpen = (env, isOwner) => Boolean(tutorKey(env)) && env.TUTOR !== 'off' && (isOwner || env.TUTOR === 'all')

// ---------------------------------------------------------------- Another way (server/another.mjs)
// Solved level III tasks with a quicker way. Who has it: the owner at first; WAYS=all everyone signed in, WAYS=off nobody.
const waysOpen = (env, isOwner) => Boolean(tutorKey(env)) && env.WAYS !== 'off' && (isOwner || env.WAYS === 'all')
const waysCall = (env) => ({ apiKey: tutorKey(env), baseUrl: env.DEV_ANTHROPIC_URL, fetchImpl: env.watch?.fetch })
const wayRecords = (env, later) => readDerived(env.DATA, { prefix: WAY_RECORDS, name: 'ways', version: AS_IT_IS, derive: (r) => r, later })

async function waysApi(path, request, env, later) {
  if (path === '/api/ways' && request.method === 'GET') {
    if (!waysOpen(env, env.isOwner)) return json([])
    return json((await wayRecords(env, later)).map(publicWay).filter(Boolean))
  }
  const m = path.match(/^\/api\/ways\/([a-zA-Z0-9-]{1,64})\/(hint|later|found)$/)
  if (!m || request.method !== 'POST') return json({ error: 'not found' }, 404)
  if (!waysOpen(env, env.isOwner)) return json({ error: 'not found' }, 404)
  const [, id, what] = m
  if (what !== 'found') {
    const way = await (what === 'hint' ? Another.giveHint : Another.putOff)(env.DATA, id)
    return way ? json(way) : json({ error: 'not found' }, 404)
  }
  // a second solution was graded: is it the quicker way? One Claude call, kept with the record
  const body = await request.json().catch(() => ({}))
  const [first, second] = await Promise.all([readTask(env, id), readTask(env, String(body.taskId || ''))])
  if (!first || !second || second.copyOf !== first.id || !second.way) return json({ error: 'not found' }, 404)
  if (await Another.needsJudge(env.DATA, first, second)) {
    if (!(await underDailyLimit(env, 'ways'))) return json({ error: 'Daily limit for comparing two ways reached. It opens again tomorrow.', code: 'limit' }, 429)
  }
  return json(await Another.judge(env.DATA, first, second, waysCall(env), { model: env.CLAUDE_MODEL }))
}

// the night's look, for every notebook that has the feature (called every ten minutes, starts one batch a day)
async function lookForWays(env, now) {
  if (!waysOpen(env, true)) return { off: true }
  const root = env.DATA
  const book = (prefix) => {
    const mine = { ...env, DATA: scoped(root, prefix), isOwner: prefix === '', userPrefix: prefix, ROOT_DATA: root }
    return { prefix, bucket: mine.DATA, rows: () => listTasks(mine), sets: () => listSets(mine), known: () => wayRecords(mine), task: (id) => readTask(mine, id) }
  }
  const books = async () => {
    const out = ['']
    let cursor
    while (env.WAYS === 'all') {
      const page = await root.list({ prefix: 'u/', delimiter: '/', cursor })
      out.push(...(page.delimitedPrefixes || []))
      cursor = page.truncated ? page.cursor : undefined
      if (!cursor) break
    }
    // the owner first, then the guests in an order that changes from night to night, so the last ones get their turn
    const blocked = await Allow.blockedBooks(root)
    const [owner, ...guests] = out.filter((prefix) => !blocked.has(prefix))
    const turn = guests.length ? Math.floor(now / 864e5) % guests.length : 0
    return [owner, ...guests.slice(turn), ...guests.slice(0, turn)].map(book)
  }
  const total = Number(env.WAYS_PER_NIGHT || 60)
  const deps = { books, total, perBook: (prefix) => (prefix === '' ? total : Number(env.GUEST_WAYS_PER_NIGHT || 5)) }
  return Another.nightLook(root, deps, waysCall(env), { now, model: env.CLAUDE_MODEL, checkModel: env.TUTOR_GUARD_MODEL })
}

async function tutorApi(request, env, later) {
  if (!tutorOpen(env, env.isOwner)) return json({ error: 'Desq AI is not open for this account yet.' }, 403)
  const text = await request.text()
  if (text.length > TUTOR_BODY_MAX) return json({ error: 'That is too long to send at once.' }, 413)
  let body = null
  let asked
  try {
    body = JSON.parse(text)
    asked = readTutorRequest(body)
  } catch (e) {
    return json({ error: e instanceof TutorError ? e.message : 'not JSON' }, 400)
  }
  // closed while an exam runs, and for the tasks of an exam that is not submitted, whatever the page says
  if (tutorHeld(await listSets(env, later), asked.taskId)) return json({ error: TUTOR_EXAM, code: 'exam' }, 403)
  const limit = await dailyLimit(env, 'tutor')
  if (!(await underDailyLimit(env, 'tutor'))) return json({ error: `That was today's last message (${limit} a day). Desq AI is back tomorrow.` }, 429)
  // one JSON object per line: what it is doing as it happens, then the reply
  const { readable, writable } = new TransformStream()
  const out = writable.getWriter()
  const say = (o) => out.write(new TextEncoder().encode(JSON.stringify(o) + '\n')).catch(() => {})
  const work = tutorReply({ request: body, apiKey: tutorKey(env), baseUrl: env.DEV_ANTHROPIC_URL, fetchImpl: env.watch?.fetch, model: env.TUTOR_MODEL, guardModel: env.TUTOR_GUARD_MODEL, onStage: (stage) => say({ stage }) })
    .then((r) => say({ parts: r.parts }), (e) => say({ error: e instanceof TutorError ? e.message : 'Desq AI could not answer. Try again.' }))
    .finally(() => out.close().catch(() => {}))
  later?.(work)
  return new Response(readable, { headers: { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store' } })
}

// Dictation in the chat (server/hear.mjs): on Cloudflare's own model, so it costs about 0.05 cents a minute and needs no
// key, only the binding AI in wrangler.jsonc. Without it the microphone is not offered.
const hearOpen = (env, isOwner) => tutorOpen(env, isOwner) && Boolean(env.AI || env.DEV_HEAR)

async function hearApi(request, env, later) {
  if (!hearOpen(env, env.isOwner)) return json({ error: 'not found' }, 404)
  const { searchParams: q } = new URL(request.url)
  if (tutorHeld(await listSets(env, later), q.get('task') || '')) return json({ error: TUTOR_EXAM, code: 'exam' }, 403)
  const bytes = new Uint8Array(await (await limitedBody(request, HEAR_BODY_MAX)).arrayBuffer())
  if (!(await underDailyLimit(env, 'dictations'))) return json({ error: 'That was today’s last dictation. You can still write.' }, 429)
  try {
    return json({ text: await hear({ ai: env.AI, bytes, lang: q.get('lang'), mock: !env.AI }) })
  } catch (e) {
    if (e instanceof HearError) return json({ error: e.message }, 400)
    console.error('dictation', e?.message)
    return json({ error: 'The words could not be made out. Try again.' }, 502)
  }
}

// ---------------------------------------------------------------- free use without signing in
// The notebook is in the visitor's browser; the Worker only checks steps and grades (FREE_GRADES_PER_DAY, default 6).
// The most a visitor may send at once:
const PUBLIC_MAX = { '/api/public/typeset': 16 * 1024 * 1024, '/api/public/compile': 16 * 1024 * 1024, '/api/public/slides': 1024 * 1024, '/api/public/check': 512 * 1024, '/api/public/calc': 64 * 1024, '/api/public/lean': 1024 * 1024, '/api/public/grade': 12 * 1024 * 1024, '/api/public/human': 16 * 1024, '/api/public/guide': 4 * 1024 }
const TOO_MANY = 'Too many requests at once. Wait a minute and try again.'
const shortItems = (list, n) => (Array.isArray(list) ? list.slice(0, n) : []).filter((i) => i && typeof i === 'object').map((i) => (i.kind === 'math' || i.kind === 'text' ? { ...i, value: String(i.value ?? '').slice(0, 4000) } : i))

async function handlePublic(path, request, env) {
  if (request.method !== 'POST') return null
  const most = PUBLIC_MAX[path]
  if (!most) return null
  // counted before a byte of the body is read
  if (!(await underRateLimit(env, request))) return json({ error: TOO_MANY }, 429)
  const text = await (await limitedBody(request, most)).text()
  let body = {}
  try {
    const parsed = JSON.parse(text)
    if (parsed && typeof parsed === 'object') body = parsed
  } catch {}
  // a grading or a Lean run costs far more than a step check, so it counts for more of the minute's allowance
  const heavy = path === '/api/public/grade' || path === '/api/public/typeset' || (path === '/api/public/lean' && (body.action === 'statement' || body.action === 'run'))
  const more = heavy ? 11 : path === '/api/public/compile' ? 2 : path === '/api/public/slides' ? slidesCost(body) - 1 : 0
  if (more && !(await underRateLimit(env, request, more))) return json({ error: TOO_MANY }, 429)
  // a person, not a script (cloud/human.mjs): the visitor's Turnstile token becomes a pass for a few hours
  if (path === '/api/public/human') {
    if (!Human.enabled(env)) return json({ ok: true, off: true })
    const host = new URL(request.url).host
    const v = await Human.verifyToken(env, body.token, { ip: request.headers.get('cf-connecting-ip'), host })
    if (!v.ok) return json({ error: 'The check that you are a person did not pass. Try again.', code: 'human', why: v.why }, 403)
    const pass = await Human.makePass(env, clientKey(request))
    return json({ ok: true }, 200, { 'set-cookie': Human.cookieHeader(pass, { secure: new URL(request.url).protocol === 'https:' }) })
  }
  if (Human.enabled(env) && Human.needsPass(path, body) && !(await Human.hasPass(env, request, clientKey(request)))) {
    return json({ error: 'Confirm that you are a person first.', code: 'human' }, 403)
  }
  // the marking guidelines of a ready-made task in the other language: only for a browser that has them already,
  // because what comes back holds the text
  if (path === '/api/public/guide') {
    const t = await readyTask(env, body.ref)
    if (!t?.guidelines || body.text !== t.guidelines) return json({ error: 'not found' }, 404)
    return guideRoute(env, env.DATA, t, body.to === 'fi' ? 'fi' : 'en', async () => {
      if (Human.enabled(env) && !(await Human.hasPass(env, request, clientKey(request)))) return json({ error: 'Confirm that you are a person first.', code: 'human' }, 403)
      if (!(await underRateLimit(env, request, 5))) return json({ error: TOO_MANY }, 429)
      const day = new Date().toISOString().slice(0, 10)
      const who = (await sha256hex('desq-free:' + clientKey(request))).slice(0, 24)
      const got = await takeShared(env.DATA, `${USED}free-guides/${day}/${who}/`, Number(env.FREE_GUIDES_PER_DAY || 15), env.DATA, `${USED}free-guides-all/${day}/`, Number(env.FREE_GUIDES_TOTAL_PER_DAY || 150))
      return got.ok ? null : json({ error: GUIDES_USED_UP }, 429)
    })
  }
  if (path === '/api/public/check') {
    const { items = [] } = body
    return json(await callCompute(env, '/internal/check', { items: shortItems(items, 400), physics: body.physics === true }))
  }
  if (path === '/api/public/calc') return json(await callCompute(env, '/internal/calc', cleanWork(body)))
  if (path === '/api/public/grade') {
    const src = body.task || {}
    const ref = sealedRef(src.guidelines)
    const str = (v, n) => String(v ?? '').slice(0, n)
    const task = {
      title: str(src.title, 200) || 'Untitled task',
      subject: str(src.subject, 60) || 'Mathematics (long)',
      source: str(src.source, 200),
      maxPoints: Math.max(1, Math.min(60, Number(src.maxPoints) || 12)),
      guidelines: ref ? await readyGuidelines(env, ref) : str(src.guidelines, 20000),
      lastCheck: src.lastCheck && Array.isArray(src.lastCheck.results) ? { results: src.lastCheck.results.slice(0, 400) } : null,
      leanSummary: str(src.leanSummary, 4000),
      toolUse: ['accepted', 'graph', 'grapher', 'none', 'partA'].includes(src.toolUse) ? src.toolUse : 'allowed', // whether the task allows CAS (public/calcrule.js)
      mechanical: src.mechanical === true, // a mechanical drill (level m or m2): graded for precision, the result and no wrong step
    }
    // a task in parts: labels and points from the task, the statement and answer of each part from body.parts
    const list = (v, n) => (Array.isArray(v) ? v.slice(0, n) : [])
    const parts = list(src.parts, 26).map((p, i) => ({
      label: str(p?.label, 8) || 'abcdefghijklmnopqrstuvwxyz'[i],
      maxPoints: Math.max(0, Math.min(60, Math.round(Number(p?.maxPoints)) || 0)),
      promptItems: list(body.parts?.[i]?.promptItems, 2000),
      items: list(body.parts?.[i]?.items, 4000),
      lastCheck: p?.lastCheck && Array.isArray(p.lastCheck.results) ? { results: p.lastCheck.results.slice(0, 400) } : null,
      leanSummary: str(p?.leanSummary, 4000),
    }))
    const input = { task, items: list(body.items, 4000), promptItems: list(body.promptItems, 2000), parts: parts.length ? parts : undefined }
    const tooLarge = gradeTooLarge(input)
    if (tooLarge) return json({ error: tooLarge }, 413)
    // a ready-made task's statement is the stored one, so a forged question cannot make a trivial answer earn its guidelines
    if (ref) {
      const real = await readyTask(env, ref)
      // a ref that is in no public lobby (a planned or owner-only task) is refused: its guidelines never reach the grader
      if (!real) return json({ error: 'not found' }, 404)
      // the sent parts must be exactly the original's, and each statement the stored one
      const okStatement = parts.length === (real.parts || []).length &&
        promptMatchesSaved({ promptHtml: real.promptHtml, promptHtmlFi: real.promptHtmlFi }, input.promptItems, null) &&
        (real.parts || []).every((p, i) => promptMatchesSaved({ promptHtml: p.promptHtml, promptHtmlFi: p.promptHtmlFi }, parts[i]?.promptItems, null))
      if (!okStatement) return json({ error: STATEMENT_CHANGED, code: 'statement-changed' }, 409)
    }
    const free = await useFreeGrade(env, request)
    if (!free.ok) {
      return json({ error: freeUsedUp(free, 'gradings') }, 429)
    }
    // the grading runs here in the Worker (the key lives here, never in the container); the visitor's browser sends
    // its pictures inline as data: URLs, so no image needs reading from storage
    // a sealed task's "earlier points" never come from the visitor's browser (the row-keeping fallback would trust them)
    const result = await gradeAnswer({ ...input, context: cleanContext(ref ? { ...body.context, previous: undefined } : body.context), lang: body.lang === 'fi' ? 'fi' : 'en', apiKey: env.ANTHROPIC_API_KEY || (env.DEV_ANTHROPIC_URL ? 'dev' : ''), model: env.CLAUDE_MODEL, checkModel: env.GRADE_CHECK_MODEL, baseUrl: env.DEV_ANTHROPIC_URL, mock: env.GRADER_MOCK === '1' }).catch(unspent(free.giveBack))
    // the guidelines come with a grading that opens them, by the points the task really has
    const max = ref ? (await readyTask(env, ref))?.maxPoints : 0
    const opened = max && guideOpen({ gradings: [{ result: { points: result.grade?.points, max_points: max } }] }, await Allow.lockOf(env, env.DATA)) ? task.guidelines : ''
    return json({ at: new Date().toISOString(), model: result.model, usage: result.usage, result: holdResult(!ref || Boolean(opened), result.grade), freeLeft: free.left, ...(opened ? { guidelines: opened } : {}) })
  }
  // Typeset for a visitor: the browser keeps the task and sends it as typeset input; FREE_TYPESETS_PER_DAY a day per
  // address (default 3), FREE_TYPESETS_TOTAL_PER_DAY (default 100) for all visitors together
  if (path === '/api/public/typeset') {
    const input = Typeset.cleanInput(body.input)
    if (!Typeset.hasAnswer(input)) return json({ error: 'Write an answer first: Typeset lays out your answer.' }, 400)
    if (!env.ANTHROPIC_API_KEY && !env.DEV_ANTHROPIC_URL) return json({ error: 'Typesetting with Claude is not set up on this server.' }, 503)
    const free = await useFreeTypeset(env, request)
    if (!free.ok) return json({ error: free.full ? 'Desq has reached today\'s typesetting limit for visitors. Sign in, or try again tomorrow; compiling your own LaTeX still works.' : `You have used today's ${free.limit} free typesets. Sign in for more; compiling your own LaTeX still works.` }, 429)
    const out = await typesetTask({
      input, apiKey: env.ANTHROPIC_API_KEY || 'dev', baseUrl: env.DEV_ANTHROPIC_URL, model: env.TYPESET_MODEL,
      compile: (latex) => callCompute(env, '/internal/compile', { latex, pictures: sentPictures(body.pictures, latex) }),
    })
    return json({ latex: out.latex, model: out.model, at: new Date().toISOString(), compiled: out.compiled, freeLeft: free.left })
  }
  if (path === '/api/public/slides') return slidesRoute(env, body)
  if (path === '/api/public/compile') return compileRoute(env, body, async (latex) => sentPictures(body.pictures, latex))
  // Lean (part C) without signing in: the browser keeps the task and its Lean statement; each formalisation and each
  // run counts as one of the day's free gradings
  if (path === '/api/public/lean') {
    if (!leanAvailable(env)) return json({ error: 'Lean checking is not set up on this server.' }, 503)
    if (body.action === 'status') return json({ available: true, ...(await leanHealth(env)) })
    if (body.action === 'statement' || body.action === 'run') {
      const h = await leanHealth(env)
      if (!h.ready) return json({ error: LEAN_STARTING, starting: true }, 503)
    }
    const src = body.lean && typeof body.lean === 'object' ? body.lean : {}
    const s = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '')
    const lean = src.statement ? { suitable: true, statement: s(src.statement, 2000), readable: s(src.readable, 1200), answerType: s(src.answerType, 60), approvedAt: s(src.approvedAt, 40) || null, sig: s(src.sig, 80) } : null
    // the browser keeps the statement, so it comes back with the signature this server gave it: a statement made
    // anywhere else is never approved or run
    if ((body.action === 'approve' || body.action === 'run') && !(lean && sameText(lean.sig, await leanSig(env, lean)))) {
      return json({ error: 'This Lean statement was not made here. Make the statement again.' }, 409)
    }
    let free = null
    if (body.action === 'statement' || body.action === 'run') {
      free = await useFreeGrade(env, request)
      if (!free.ok) return json({ error: freeUsedUp(free, 'gradings and Lean runs') }, 429)
    }
    try {
      const out = await leanAction({ action: String(body.action || ''), lean, body, lang: body.lang === 'fi' ? 'fi' : 'en', check: leanCheck(env), ...leanApi(env) })
      if (body.action === 'statement' && out?.statement) out.sig = await leanSig(env, out)
      return json({ lean: out, ...(free ? { freeLeft: free.left } : {}) })
    } catch (e) {
      return json({ error: String(e.message || e) }, e.status || 500)
    }
  }
  return null
}

// The signature of a Lean statement made for a visitor (HMAC-SHA256 under a key only this Worker can derive).
async function leanSig(env, lean) {
  const enc = new TextEncoder()
  const seed = await crypto.subtle.digest('SHA-256', enc.encode('desq-lean-statement-v1:' + (env.LEAN_SIGN_KEY || env.DRIVE_TOKEN_KEY || env.ANTHROPIC_API_KEY || 'dev')))
  const key = await crypto.subtle.importKey('raw', seed, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const mac = await crypto.subtle.sign('HMAC', key, enc.encode(`${lean.statement}\n${lean.answerType || ''}`))
  return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, '0')).join('')
}
// equal strings, compared without stopping at the first difference
function sameText(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

// Requests a minute from one visitor (wrangler.jsonc "ratelimits"); weight: how much of the allowance this one uses.
// Without the binding nothing is limited.
async function underRateLimit(env, request, weight = 1, key = clientKey(request)) {
  if (!env.ANON_LIMIT?.limit) return true
  try {
    return (await env.ANON_LIMIT.limit({ key, delta: weight })).success
  } catch {
    return true // the limiter itself failing never stops a visitor
  }
}

// what one request may carry: a whole notebook in an import, otherwise at most a study file or a task full of pictures
const IMPORT_BODY_MAX = 50 * 1024 * 1024
const BODY_MAX = 25 * 1024 * 1024

// saves a minute for one signed-in guest (wrangler.jsonc "ratelimits", WRITE_LIMIT); the owner is not counted
async function underWriteLimit(env, prefix) {
  if (!env.WRITE_LIMIT?.limit) return true
  try {
    return (await env.WRITE_LIMIT.limit({ key: prefix })).success
  } catch {
    return true
  }
}

// One of a visitor's free gradings for today, and one of all visitors' together (FREE_GRADES_TOTAL_PER_DAY, default 300),
// so the owner's bill has a ceiling.
async function useFreeGrade(env, request) {
  const limit = Number(env.FREE_GRADES_PER_DAY || 6)
  const day = `${FREE_USED}${new Date().toISOString().slice(0, 10)}/`
  // meta/used/free/<day>/<visitor>/<one object for each grading>: the visitor's own count, then everybody's
  const mine = await takeOne(env.DATA, `${day}${(await sha256hex('desq-free:' + clientKey(request))).slice(0, 24)}/`, limit)
  if (!mine.ok) return { ok: false, limit, left: 0 }
  const totalLimit = Number(env.FREE_GRADES_TOTAL_PER_DAY || 300)
  if ((await countUnder(env.DATA, day, totalLimit)) > totalLimit) {
    await env.DATA.delete(mine.key)
    return { ok: false, limit, left: 0, full: true }
  }
  return { ok: true, limit, left: limit - mine.used, giveBack: () => env.DATA.delete(mine.key) }
}
const FREE_USED = USED + 'free/'

// a visitor's free typesets for today, counted like useFreeGrade under meta/used/free-typeset/<day>/
async function useFreeTypeset(env, request) {
  const limit = Number(env.FREE_TYPESETS_PER_DAY || 3)
  const day = `${USED}free-typeset/${new Date().toISOString().slice(0, 10)}/`
  const mine = await takeOne(env.DATA, `${day}${(await sha256hex('desq-free:' + clientKey(request))).slice(0, 24)}/`, limit)
  if (!mine.ok) return { ok: false, limit, left: 0 }
  const totalLimit = Number(env.FREE_TYPESETS_TOTAL_PER_DAY || 100)
  if ((await countUnder(env.DATA, day, totalLimit)) > totalLimit) {
    await env.DATA.delete(mine.key)
    return { ok: false, limit, left: 0, full: true }
  }
  return { ok: true, limit, left: limit - mine.used }
}

// pdflatex in the container on a LaTeX body (public/typeset.js checkBody first, here and in the container);
// pictures(latex) -> [{ n, data }] the pictures it asks for
async function compileRoute(env, body, pictures) {
  const latex = String(body?.latex ?? '')
  const why = Typeset.checkBody(latex)
  // a LaTeX error is an answer, not a failure of the request: { ok: false, error, log }
  if (why) return json({ ok: false, error: why })
  return json(await callCompute(env, '/internal/compile', { latex, pictures: await pictures(latex) }))
}

// Slides (public/slides.js): a pasted deck, or one slide of it, compiled in the container. No Claude, only time: a
// whole deck counts for more of the minute's allowance than the one slide that is being written.
const slidesCost = (body) => (Number.isInteger(body?.only) ? 3 : 8)
async function slidesRoute(env, body) {
  const deck = cleanDeck({ tex: body?.tex, look: body?.look })
  if (!deck) return json({ ok: false, error: 'There are no slides in this LaTeX.' })
  try {
    return await callCompute(env, '/internal/slides', { ...deck, only: Number.isInteger(body.only) ? body.only : undefined, handout: body.handout === true, pages: body.pages !== false }, { asIs: true })
  } catch (e) {
    // for some minutes after a deploy the container before this one still answers, and it knows no slides
    if (/compute 404/.test(String(e?.message))) return json({ error: 'Desq is being updated. Try again in a few minutes.' }, 503)
    throw e
  }
}

// The pictures of a stored task that a LaTeX body asks for (\dqpicture{N}): pasted images from R2 (images/<name>)
// or kept in the answer as data: URLs. [{ n, data (base64) }]
async function taskPictures(env, task, lang, latex) {
  const srcs = Typeset.picturesOf(task, lang)
  const out = []
  let total = 0
  for (const n of Typeset.picturesUsed(latex)) {
    const src = srcs[n - 1] || ''
    let data = src.match(/^data:image\/[a-z+]+;base64,(.*)$/)?.[1] || null
    const name = src.match(/(?:^|\/)images\/([A-Za-z0-9._-]+)$/)?.[1]
    if (!data && name) {
      const obj = await env.DATA.get('images/' + name)
      if (obj && obj.size <= Typeset.MAX_PICTURE_BYTES) data = Buffer.from(await obj.arrayBuffer()).toString('base64')
    }
    if (!data || (total += data.length) > PICTURES_MAX) continue
    out.push({ n, data })
  }
  return out
}
// pictures a visitor's browser sent ([{ n, data }]): only those the body asks for, within the limits
const PICTURES_MAX = 16 * 1024 * 1024 // base64 characters to the container in one compile
function sentPictures(list, latex) {
  const used = new Set(Typeset.picturesUsed(latex))
  const out = []
  let total = 0
  for (const p of Array.isArray(list) ? list.slice(0, Typeset.MAX_PICTURES) : []) {
    const n = Number(p?.n)
    if (!used.has(n) || typeof p?.data !== 'string' || p.data.length > (Typeset.MAX_PICTURE_BYTES * 4) / 3 + 4) continue
    if ((total += p.data.length) > PICTURES_MAX) break
    out.push({ n, data: p.data })
  }
  return out
}

const freeUsedUp = (free, what) =>
  free.full
    ? `Today's free ${what} for visitors are used up. Sign in (free) to carry on; step checks still work.`
    : `You have used today's ${free.limit} free ${what}. Sign in (free) for more; step checks still work.`

// what a guest's study file may hold, in characters as sent (base64 for a PDF or a picture)
// (text is cut to 400 000 characters for everyone, server/extract.mjs)
const IMPORT_MAX = { pdf: 14 * 1024 * 1024, image: 7 * 1024 * 1024 }
const importTooLarge = (body) => {
  const len = (v) => (typeof v === 'string' ? v.length : 0)
  return len(body?.pdf) > IMPORT_MAX.pdf || len(body?.image?.data) > IMPORT_MAX.image
}

const IMAGE_TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' }

async function handleData(path, request, env, ctx) {
  const method = request.method
  let m
  // work that may finish after the answer (cache and summary write-backs)
  const later = ctx?.waitUntil ? (p) => ctx.waitUntil(p) : undefined

  // a guest's notebook has a size (cloud/storage.mjs); asked here, so the connector and the Drive pass keep to it too
  const full = await overStorage(env, method, path, request.headers.get('content-length'), { later })
  if (full) return json({ error: fullMessage(full), code: 'full' }, 413)

  if (path === '/api/tasks' && method === 'GET') return json(await listTasks(env, { later }))

  if (path === '/api/tasks' && method === 'POST') {
    const body = await request.json().catch(() => ({}))
    // dedupe: a task from a book, a YO exam or the web (public/origins.js) whose origin and source the notebook
    // already has is not made again: the task it has comes back, with duplicate: true (the Inbox)
    const dk = body.dedupe === true ? dedupeKey(body) : null
    if (dk) {
      const have = (await listTasks(env)).find((x) => dedupeKey(x) === dk)
      const old = have ? await readTask(env, have.id) : null
      // the same holding GET does, so a sealed task's full grading is not handed back below the lock through this path
      if (old) {
        const out = (await markAssigned(env, old.id, body)) || old
        const shown = await holdGradings(env, await withOpened(env, out))
        return json({ ...shown, duplicate: true })
      }
    }
    const task = await newTask(env, body)
    // a new task made inside a set
    const set = typeof body.setId === 'string' && ID_RE.test(body.setId) ? await readSet(env, body.setId) : null
    if (set) task.setId = set.id
    await writeTask(env, task)
    if (set) await joinSet(env, set.id, [task.id], { index: body.index })
    return json(task)
  }

  // many new tasks in one request (public/addmany.js); goes on to its end also when the page is closed meanwhile
  if (path === '/api/tasks/many' && method === 'POST') {
    const body = await request.json().catch(() => ({}))
    if (!Array.isArray(body.tasks) || body.tasks.length > MOST || (body.sets?.length || 0) > MOST) return json({ error: `Up to ${MOST} tasks at a time.` }, 400)
    const work = addMany(env, body)
    if (later) later(work.catch(() => {}))
    try {
      return json(await work)
    } catch (e) {
      if (e.taken) return json({ error: e.message }, 409)
      throw e
    }
  }

  if ((m = path.match(/^\/api\/tasks\/([^/]+)$/))) {
    const id = m[1]
    if (method === 'GET') {
      const t = await withOpened(env, await readTask(env, id))
      return t ? json(await holdGradings(env, t)) : new Response('Not found', { status: 404 })
    }
    if (method === 'PUT') {
      let body
      try {
        body = await request.json()
      } catch {
        return json({ error: 'not JSON' }, 400)
      }
      let prev = null
      const via = new URL(request.url).searchParams.get('via')
      const saved = await saveTask(env, id, async (t) => {
        prev = structuredClone(t)
        const before = { en: t.promptHtml || '', fi: t.promptHtmlFi || '' }
        // (a correction of a ready-made task's guidelines comes as the line, and does take the place of the old text)
        applyTaskEdit(t, via === 'repair' ? body : keepOpened(t, body), EDITABLE)
        // a non-owner who replaces the sealed line keeps the ref on the gradings made while it was there (they stay held)
        if (!env.isOwner) stampDeparting(t, sealedRef(prev.guidelines))
        // (what the saved task says about its old text and its points opens nothing: only the record of the server's own gradings)
        if (via === 'repair') await withOpened(env, t)
        // both statements sent changed in one request (e.g. a task-writing chat): they belong together
        if ((t.promptHtml || '') !== before.en && (t.promptHtmlFi || '') !== before.fi && (t.promptHtmlFi || '').trim()) {
          await markInSync(t)
        }
        t.updatedAt = via === 'repair' ? repairStamp(prev.updatedAt) : new Date().toISOString()
      })
      if (saved.missing) return json({ error: 'not found' }, 404)
      const t = saved.task
      await recordVersion(env, t, { prev, via: via === 'drive' ? 'drive' : 'edit', base: body?.base })
      const refused = 'gradingMode' in body ? modeChange(t, body.gradingMode) : null
      return json({ ok: true, updatedAt: t.updatedAt, gradingMode: t.gradingMode || 'drill', leanState: leanState(t), ...(via === 'repair' && sealedRef(body?.guidelines) ? { guidelines: t.guidelines } : {}), ...(refused && !refused.ok ? { refused: refused.error } : {}) })
    }
    if (method === 'DELETE') {
      // never deleted outright: moved to trash/
      const obj = await env.DATA.get(taskKey(id))
      if (!obj) return json({ error: 'not found' }, 404)
      const text = await obj.text()
      // it leaves its set (the trashed copy keeps setId, so a restore can put it back)
      let t = {}
      try {
        t = JSON.parse(text)
      } catch {}
      await env.DATA.put(`trash/${id}.json`, text, { customMetadata: trashMeta(t) })
      await env.DATA.delete(taskKey(id))
      if (t.setId && ID_RE.test(t.setId)) await leaveSet(env, t.setId, [id])
      return json({ ok: true })
    }
  }

  // ---------------------------------------------------------------- version history and the trash (B2)
  if ((m = path.match(/^\/api\/tasks\/([^/]+)\/versions$/)) && method === 'GET') {
    if (!ID_RE.test(m[1])) return json({ error: 'not found' }, 404)
    return json((await listVersions(env, m[1])).reverse().map(({ hash, ...v }) => v))
  }
  if ((m = path.match(/^\/api\/tasks\/([^/]+)\/versions\/([^/]+)$/)) && method === 'GET') {
    if (!ID_RE.test(m[1]) || !KEY_RE.test(m[2])) return json({ error: 'not found' }, 404)
    const obj = await env.DATA.get(`${historyPrefix(m[1])}${m[2]}.json`)
    return obj ? json(await obj.json()) : json({ error: 'not found' }, 404)
  }
  // the version's fields go back into the task, which makes a new version ('restore'); the gradings, the official
  // grade and the step checks stay as they are
  if ((m = path.match(/^\/api\/tasks\/([^/]+)\/versions\/([^/]+)\/restore$/)) && method === 'POST') {
    if (!ID_RE.test(m[1]) || !KEY_RE.test(m[2])) return json({ error: 'not found' }, 404)
    const obj = await env.DATA.get(`${historyPrefix(m[1])}${m[2]}.json`)
    if (!obj) return json({ error: 'not found' }, 404)
    const v = await obj.json()
    let prev = null
    const saved = await saveTask(env, m[1], async (t) => {
      prev = structuredClone(t)
      applyTaskEdit(t, { ...v.fields, parts: v.fields.parts || [] }, VERSION_FIELDS)
      // restoring a version whose guidelines have no sealed line keeps the old ref on gradings made while it did
      if (!env.isOwner) stampDeparting(t, sealedRef(prev.guidelines))
      if ((t.promptHtml || '') !== (prev.promptHtml || '') && (t.promptHtmlFi || '') !== (prev.promptHtmlFi || '') && (t.promptHtmlFi || '').trim()) await markInSync(t)
      t.updatedAt = new Date().toISOString()
    })
    if (saved.missing) return json({ error: 'not found' }, 404)
    const t = saved.task
    await recordVersion(env, t, { prev, via: 'restore' })
    // (what goes out is what GET gives: closed guidelines and gradings stay here)
    await withOpened(env, t)
    return json(await holdGradings(env, t))
  }
  if (path === '/api/trash' && method === 'GET') return json(await listTrash(env))
  if ((m = path.match(/^\/api\/trash\/tasks\/([^/]+)\/restore$/)) && method === 'POST') {
    const id = m[1]
    if (!ID_RE.test(id)) return json({ error: 'not found' }, 404)
    const obj = await env.DATA.get(`trash/${id}.json`)
    if (!obj) return json({ error: 'not found' }, 404)
    if (await env.DATA.head(taskKey(id))) return json({ error: 'A task with this id is already in the notebook.' }, 409)
    const t = await obj.json()
    const setId = t.setId
    delete t.setId
    t.updatedAt = new Date().toISOString()
    await writeTask(env, t)
    await env.DATA.delete(`trash/${id}.json`)
    // back into its set; a set that is in the trash too gets it back when the set is restored
    let set = setId ? await readSet(env, setId) : null
    if (set) set = await changeSetTasks(env, set, { add: [id] })
    else if (setId && ID_RE.test(setId)) {
      const tobj = await env.DATA.get(`trash/sets/${setId}.json`)
      const ts = tobj ? await tobj.json().catch(() => null) : null
      if (ts && !(ts.taskIds || []).includes(id)) {
        ts.taskIds = [...(ts.taskIds || []), id]
        await env.DATA.put(`trash/sets/${setId}.json`, JSON.stringify(ts, null, 2), { customMetadata: { ...(tobj.customMetadata || {}), ...trashMeta(ts) } })
      }
    }
    return json({ ok: true, task: summary(set ? { ...t, setId: set.id } : t), set: set ? { id: set.id, title: set.title } : null })
  }
  if ((m = path.match(/^\/api\/trash\/sets\/([^/]+)\/restore$/)) && method === 'POST') {
    const id = m[1]
    if (!ID_RE.test(id)) return json({ error: 'not found' }, 404)
    const obj = await env.DATA.get(`trash/sets/${id}.json`)
    if (!obj) return json({ error: 'not found' }, 404)
    if (await readSet(env, id)) return json({ error: 'A set with this id is already in the notebook.' }, 409)
    const set = await obj.json()
    const ids = (set.taskIds || []).filter((x) => ID_RE.test(x))
    let next = { ...set, taskIds: [], updatedAt: new Date().toISOString() }
    await writeSet(env, next)
    await env.DATA.delete(`trash/sets/${id}.json`)
    // its tasks come back to it, unless they are in the trash or in another set now
    const back = []
    for (const tid of ids) {
      const t = await readTask(env, tid)
      if (t && !t.setId) back.push(tid)
    }
    if (back.length) next = await changeSetTasks(env, next, { add: back })
    return json({ ok: true, set: next, tasks: back.length, left: ids.length - back.length })
  }

  // ---------------------------------------------------------------- sets
  // for the owner only: a planned lobby in full, a live one with the tasks nobody else sees, and the catalog of them all
  if ((m = path.match(/^\/api\/planned-lobby\/([a-z0-9][a-z0-9-]*)$/)) && method === 'GET') {
    if (!env.isOwner || !env.ASSETS) return json({ error: 'not found' }, 404)
    const r = await env.ASSETS.fetch(new Request(`https://desq.assets/lobby-data/planned/${m[1]}.json`))
    return r.ok ? json(await r.json()) : json({ error: 'not found' }, 404)
  }
  if (path === '/api/tutor' && method === 'POST') return tutorApi(request, env, later)
  if (path === '/api/tutor/hear' && method === 'POST') return hearApi(request, env, later)
  if (path === '/api/ways' || path.startsWith('/api/ways/')) return waysApi(path, request, env, later)
  if (path === '/api/sets' && method === 'GET') return json(await listSets(env, later))
  if (path === '/api/sets' && method === 'POST') {
    const body = await request.json().catch(() => ({}))
    let set = newSet({ ...body, id: undefined })
    await writeSet(env, set)
    if (Array.isArray(body.taskIds) && body.taskIds.length) set = await changeSetTasks(env, set, { add: body.taskIds })
    return json(set)
  }
  if ((m = path.match(/^\/api\/sets\/([^/]+)$/))) {
    const set = await readSet(env, m[1])
    if (!set) return json({ error: 'not found' }, 404)
    if (method === 'GET') return json(set)
    if (method === 'PUT') {
      const body = await request.json().catch(() => ({}))
      const saved = await saveSet(env, set.id, (fresh) => updateSet(fresh, body))
      return saved.missing ? json({ error: 'not found' }, 404) : json(saved.set)
    }
    if (method === 'DELETE') {
      // moved to trash/sets/; its tasks stay, ungrouped
      await env.DATA.put(`trash/sets/${set.id}.json`, JSON.stringify(set, null, 2), { customMetadata: trashMeta(set) })
      await dropMembership(env, set.taskIds || [], set.id)
      await env.DATA.delete(setKey(set.id))
      return json({ ok: true })
    }
  }
  if ((m = path.match(/^\/api\/sets\/([^/]+)\/tasks$/)) && method === 'POST') {
    const set = await readSet(env, m[1])
    if (!set) return json({ error: 'not found' }, 404)
    return json(await changeSetTasks(env, set, await request.json().catch(() => ({}))))
  }

  // two-way Drive sync: the task was edited in Drive and in Desq between two passes, and the Drive version was
  // saved as a copy ({ fileId, name, at }); null clears it ("Dismiss"). Sync bookkeeping, so updatedAt stays.
  if ((m = path.match(/^\/api\/tasks\/([^/]+)\/drive-conflict$/)) && method === 'PUT') {
    const body = await request.json().catch(() => null)
    const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : null)
    const saved = await saveTask(env, m[1], (t) => {
      if (body && str(body.fileId, 200)) t.driveConflict = { fileId: str(body.fileId, 200), name: str(body.name, 300), at: str(body.at, 40) }
      else delete t.driveConflict
    })
    if (saved.missing) return json({ error: 'not found' }, 404)
    const t = saved.task
    return json({ ok: true, driveConflict: t.driveConflict || null, updatedAt: t.updatedAt })
  }

  // the calculator in an answer (public/calcui.js): bounded like a step check, and like it counted for the account
  if (path === '/api/calc' && method === 'POST') {
    if (!env.isOwner && !(await underRateLimit(env, request, 1, 'user:' + env.userPrefix))) return json({ error: TOO_MANY }, 429)
    const body = await (await limitedBody(request, 64 * 1024)).json().catch(() => ({}))
    return json(await callCompute(env, '/internal/calc', cleanWork(body)))
  }

  if ((m = path.match(/^\/api\/tasks\/([^/]+)\/check$/)) && method === 'POST') {
    const t = await readTask(env, m[1])
    if (!t) return json({ error: 'not found' }, 404)
    const { items = [], partId, auto } = await request.json()
    const part = partId ? (t.parts || []).find((p) => p.id === partId) : null
    if (partId && !part) return json({ error: 'not found' }, 404)
    const set = t.setId ? await readSet(env, t.setId) : null
    if (checksLocked(t, set)) return json({ error: 'Scored task: step checks open after the official grading.' }, 403)
    // a guest's check is bounded like a visitor's (so many formulas of a sane length, two a second at most, counted for the account, not the address: a classroom shares one address): the
    // checker is shared by everyone
    const sent = env.isOwner ? items : shortItems(items, 400)
    if (!env.isOwner && !(await underRateLimit(env, request, 1, 'user:' + env.userPrefix))) return json({ error: TOO_MANY }, 429)
    const out = await callCompute(env, '/internal/check', { items: sent, physics: isPhysics(t) })
    const check = { at: new Date().toISOString(), items: sent, results: out.results || [] }
    // onto the task as it is now: the answer may have been saved again while the checker worked
    const saved = await saveTask(env, m[1], (fresh) => {
      const p = partId ? (fresh.parts || []).find((x) => x.id === partId) : null
      if (partId && !p) return json({ error: 'not found' }, 404)
      settleHelp(fresh)
      if (p) p.lastCheck = check
      else fresh.lastCheck = check
      if (auto !== true) markHelp(fresh, 'steps', check.at) // Check steps before the first try is help, the check that Grade makes is not
    })
    if (saved.missing) return json({ error: 'not found' }, 404)
    if (saved.response) return saved.response
    return json(check)
  }

  // the grading that runs was started by mistake: its result is not kept
  if ((m = path.match(/^\/api\/tasks\/([^/]+)\/grade\/stop$/)) && method === 'POST') {
    const { run } = await request.json().catch(() => ({}))
    const saved = await saveTask(env, m[1], (fresh) => (callOff(fresh, run) ? undefined : false))
    if (saved.missing) return json({ error: 'not found' }, 404)
    return json({ stopped: !saved.same })
  }

  if ((m = path.match(/^\/api\/tasks\/([^/]+)\/grade$/)) && method === 'POST') {
    const t = await readTask(env, m[1])
    if (!t) return json({ error: 'not found' }, 404)
    const sealed = sealedRef(t.guidelines)
    if (sealed) t.guidelines = await readyGuidelines(env, sealed)
    const body = await request.json()
    const lang = body.lang === 'fi' ? 'fi' : 'en'
    const set = t.setId ? await readSet(env, t.setId) : null
    if (gradingWaits(set)) return json({ error: GRADING_WAITS }, 403)
    const parts = gradeParts(t, body.parts)
    // a grading runs on the saved answer only: what was sent must hold the formulas of what is stored
    if (!sentMatchesSaved(t, body.items, parts)) return json({ error: NOT_SAVED, code: 'answer-not-saved' }, 409)
    // A ready-made task is graded against the ready-made original's statement, never one the page could have changed (the
    // same binding the public path uses). A personal copy is a different, unsealed task (no packRef), so editing stays free;
    // this only stops a non-owner earning the seal or inflating the grade on a changed question. Owner exempt.
    if (sealed && !env.isOwner) {
      const original = await readyTask(env, sealed)
      // a ref a non-owner cannot see in the public lobby (a planned or owner-only task) is refused: its guidelines are
      // never handed to the grader on a guessed name
      if (!original) return json({ error: 'not found' }, 404)
      // the sent parts must be exactly the original's (none when it has none), so added parts bring no question of their own
      const bound = (parts || []).length === (original.parts || []).length &&
        promptMatchesSaved({ promptHtml: original.promptHtml, promptHtmlFi: original.promptHtmlFi }, body.promptItems, null) &&
        (original.parts || []).every((p, i) => promptMatchesSaved({ promptHtml: p.promptHtml, promptHtmlFi: p.promptHtmlFi }, (parts || [])[i]?.promptItems, null))
      if (!bound) return json({ error: STATEMENT_CHANGED, code: 'statement-changed' }, 409)
    }
    const version = { key: (await listVersions(env, t.id).catch(() => [])).at(-1)?.key || null, at: t.updatedAt }
    const tooLarge = env.isOwner ? null : gradeTooLarge({ task: t, items: body.items, promptItems: body.promptItems, parts })
    if (tooLarge) return json({ error: tooLarge }, 413)
    const limit = await dailyLimit(env, 'grades')
    const use = await underDailyLimit(env, 'grades')
    if (!use) {
      return json({ error: `Daily grading limit reached (${limit}). Step checks still work.` }, 429)
    }
    // a scored task's step checks wait for the official grading: the grader still gets one, made here
    const checkHere = checksLocked(t, set)
    if (checkHere) {
      // a step check that fails or times out never stops the grading: the grader then works without it
      const check = async (list) => {
        if (!list.some((i) => i.kind === 'math')) return null
        try {
          const out = await callCompute(env, '/internal/check', { items: list, physics: isPhysics(t) })
          return { at: new Date().toISOString(), items: list, results: out.results || [] }
        } catch (e) {
          console.error('step check before grading failed:', String(e.message || e))
          return null
        }
      }
      if (parts) {
        for (const p of parts) {
          p.lastCheck = (await check(p.items)) || p.lastCheck
          const stored = t.parts.find((x) => x.id === p.id)
          if (stored) stored.lastCheck = p.lastCheck
        }
      } else t.lastCheck = (await check(body.items || [])) || t.lastCheck
    }
    const room = { left: INLINE_ALL }
    const items = await inlineImages(env, body.items || [], room)
    const promptItems = await inlineImages(env, body.promptItems || [], room)
    for (const p of parts || []) {
      p.items = await inlineImages(env, p.items, room)
      p.promptItems = await inlineImages(env, p.promptItems, room)
    }
    // A non-owner cannot hand in "earlier points" for a sealed task: the row-keeping fallback (server/rows.mjs) would
    // otherwise trust forged points. Their real earlier grading is on the server, so the previous is rebuilt from it —
    // its points, rows and the work snapshot kept with it — and the browser's own context is used only for an unsealed
    // task of one's own. "Same work keeps its points" and "You found it yourself" still hold.
    const context = cleanContext(sealed && !env.isOwner ? { ...body.context, previous: undefined } : body.context)
    if (sealed && !env.isOwner) {
      const prev = serverPrevious((t.gradings || []).at(-1))
      if (prev) context.previous = prev
    }
    const result = await gradeAnswer({ task: { ...t, leanSummary: taskLeanSummary(t, body.items || []), mechanical: isMechanical(t, set), toolUse: toolUse(t, { set }) }, items, promptItems, parts, lang, context, apiKey: env.ANTHROPIC_API_KEY || (env.DEV_ANTHROPIC_URL ? 'dev' : ''), model: env.CLAUDE_MODEL, checkModel: env.GRADE_CHECK_MODEL, baseUrl: env.DEV_ANTHROPIC_URL, fetchImpl: env.watch?.fetch, mock: env.GRADER_MOCK === '1' }).catch(unspent(use))
    // read again: the task may have been saved while Claude was grading (step checks made above go with it)
    // a sealed grading keeps a small snapshot of the work it graded, so the next grading can rebuild its previous (above)
    const graded = { model: result.model, usage: result.usage, result: result.grade, lang, version, run: body.run, sealed: sealed || undefined, work: sealed ? workItemsOf([items, ...(parts || []).map((p) => p.items || [])]) : undefined }
    let entry
    let stopped
    let opened = ''
    const lock = sealed ? await Allow.lockOf(env) : null
    if (sealed && !env.isOwner) await keepShare(env, sealed, result.grade)
    const earned = sealed && (env.isOwner || (await earnedOpen(env, sealed, { gradings: [{ result: result.grade }] }, lock)))
    const saved = await saveTask(env, m[1], (fresh) => {
      stopped = wasCalledOff(fresh, body.run)
      if (stopped) return
      if (checkHere) {
        fresh.lastCheck = t.lastCheck
        for (const p of fresh.parts || []) p.lastCheck = (t.parts || []).find((x) => x.id === p.id)?.lastCheck ?? p.lastCheck
      }
      entry = recordGrading(fresh, graded, set, undefined, t)
      if (sealed && sealedRef(fresh.guidelines) === sealed && t.guidelines && earned) opened = fresh.guidelines = t.guidelines
    })
    // deleted while Claude was grading: the grading is shown, the task stays in the trash
    if (saved.missing) {
      const gone = recordGrading(t, graded, set, undefined, t)
      const open = env.isOwner || !sealed || earned || guideOpen(t, lock)
      return json({ ...gone, result: holdResult(open, gone.result), after: afterGrading(t, set) })
    }
    if (stopped) return json({ stopped: true })
    // what the grader noted about a quicker way stays on the server (never in the answer to the page)
    if ((result.priv || result.grade.way?.deeper) && waysOpen(env, env.isOwner) && levelOf(saved.task, set) === 'pink') await Another.saveWay(env.DATA, saved.task, entry, result.priv).catch((e) => console.error('another way:', String(e.message || e)))
    const open = env.isOwner || !sealed || guideOpen(saved.task, lock)
    return json({ ...entry, result: holdResult(open, entry.result), after: { ...afterGrading(saved.task, set), ...(opened ? { guidelines: opened } : {}) } })
  }

  // the one worked step for a student who is stuck (server/onestep.mjs): made once, then kept with the task
  if ((m = path.match(/^\/api\/tasks\/([^/]+)\/step$/)) && method === 'POST') {
    const t = await readTask(env, m[1])
    if (!t) return json({ error: 'not found' }, 404)
    if (t.step) return json(t.step)
    const { lang } = await request.json().catch(() => ({}))
    const set = t.setId ? await readSet(env, t.setId) : null
    if (!mayStep(t, set, await Allow.lockOf(env))) return json({ error: NO_STEP }, 403)
    const use = await underDailyLimit(env, 'ways')
    if (!use) return json({ error: 'The daily limit for worked steps is reached. It opens again tomorrow.', code: 'limit' }, 429)
    const ref = sealedRef(t.guidelines)
    const step = await workStep({ task: ref ? { ...t, guidelines: await readyGuidelines(env, ref) } : t, lang: lang === 'fi' ? 'fi' : 'en', call: { ...waysCall(env), apiKey: env.ANTHROPIC_API_KEY || (env.DEV_ANTHROPIC_URL ? 'dev' : '') }, model: env.CLAUDE_MODEL, checkModel: env.TUTOR_GUARD_MODEL, mock: env.GRADER_MOCK === '1' }).catch(unspent(use))
    const saved = await saveTask(env, m[1], (fresh) => (fresh.step ? false : void (fresh.step = step)))
    return saved.missing ? json({ error: 'not found' }, 404) : json(saved.task.step)
  }

  // Typeset (public/typeset.js): Claude lays the saved answer out as LaTeX, the container compiles it. Counted like
  // gradings: guests GUEST_TYPESETS_PER_DAY (default 10), all guests together 300 a day; the owner has no limit.
  if ((m = path.match(/^\/api\/tasks\/([^/]+)\/typeset$/)) && method === 'POST') {
    const t = await readTask(env, m[1])
    if (!t) return json({ error: 'not found' }, 404)
    const body = await request.json().catch(() => ({}))
    const lang = body.lang === 'fi' ? 'fi' : 'en'
    const input = Typeset.typesetInput(t, lang)
    if (!Typeset.hasAnswer(input)) return json({ error: 'Write an answer first: Typeset lays out your answer.' }, 400)
    if (!env.ANTHROPIC_API_KEY && !env.DEV_ANTHROPIC_URL) return json({ error: 'Typesetting with Claude is not set up on this server.' }, 503)
    if (!env.isOwner && !(await underRateLimit(env, request, 12))) return json({ error: TOO_MANY }, 429)
    const limit = await dailyLimit(env, 'typesets')
    if (!(await underDailyLimit(env, 'typesets'))) return json({ error: `Daily typesetting limit reached (${limit}). Editing the LaTeX and compiling still work.` }, 429)
    const out = await typesetTask({
      input, apiKey: env.ANTHROPIC_API_KEY || 'dev', fetchImpl: env.watch?.fetch, baseUrl: env.DEV_ANTHROPIC_URL, model: env.TYPESET_MODEL,
      compile: async (latex) => callCompute(env, '/internal/compile', { latex, pictures: await taskPictures(env, t, lang, latex) }),
    })
    const typeset = { latex: out.latex, stamp: Typeset.stampOf(t, lang), lang, at: new Date().toISOString(), model: out.model, edited: false }
    const saved = await saveTask(env, m[1], (fresh) => {
      fresh.typeset = typeset
    })
    if (saved.missing) return json({ error: 'not found' }, 404)
    return json({ typeset, compiled: out.compiled })
  }
  if ((m = path.match(/^\/api\/tasks\/([^/]+)\/typeset$/)) && method === 'PUT') {
    const body = await request.json().catch(() => ({}))
    const latex = String(body.latex ?? '')
    if (latex.length > Typeset.MAX_LATEX) return json({ error: 'The LaTeX is too long.' }, 413)
    let typeset
    // the first save of a plain layout (made in the browser, no AI) starts the typeset
    const start = { stamp: String(body.stamp ?? '').slice(0, 20), lang: body.lang === 'fi' ? 'fi' : 'en', at: new Date().toISOString(), model: 'plain layout (no AI)' }
    const saved = await saveTask(env, m[1], (fresh) => {
      fresh.typeset = typeset = { ...(fresh.typeset || start), latex, edited: true, editedAt: new Date().toISOString() }
    })
    if (saved.missing) return json({ error: 'not found' }, 404)
    if (saved.response) return saved.response
    return json({ typeset })
  }
  if (path === '/api/slides/compile' && method === 'POST') {
    const body = await request.json().catch(() => ({}))
    if (!env.isOwner && !(await underRateLimit(env, request, slidesCost(body)))) return json({ error: 'Too many compiles at once. Wait a moment.' }, 429)
    return slidesRoute(env, body)
  }
  // compiling costs no Claude, only the container's time: a few a minute for anyone but the owner
  if (path === '/api/typeset/compile' && method === 'POST') {
    if (!env.isOwner && !(await underRateLimit(env, request, 3))) return json({ error: 'Too many compiles at once. Wait a moment.' }, 429)
    // { latex, taskId, lang }: the pictures come from that task of this notebook
    const body = await request.json().catch(() => ({}))
    const t = typeof body.taskId === 'string' && ID_RE.test(body.taskId) ? await readTask(env, body.taskId) : null
    return compileRoute(env, body, async (latex) => (t ? taskPictures(env, t, body.lang === 'fi' ? 'fi' : 'en', latex) : []))
  }

  // Lean (part C): is the checker awake? Opening the Lean tab asks, which also wakes it.
  if (path === '/api/lean/status' && method === 'GET') {
    if (!leanAvailable(env)) return json({ available: false })
    return json({ available: true, ...(await leanHealth(env)) })
  }

  // Lean: formalise the statement, approve it, or check the answer (public/lean.js, server/leanflow.mjs).
  // partId: one part of a task in parts. Each formalisation and each run counts against a guest's daily gradings.
  if ((m = path.match(/^\/api\/tasks\/([^/]+)\/lean$/)) && method === 'POST') {
    if (!leanAvailable(env)) return json({ error: 'Lean checking is not set up on this server.' }, 503)
    const t = await readTask(env, m[1])
    if (!t) return json({ error: 'not found' }, 404)
    const body = await request.json().catch(() => ({}))
    const action = String(body.action || '')
    const partId = typeof body.partId === 'string' ? body.partId : null
    const target = (task) => (partId ? (task.parts || []).find((p) => p.id === partId) : task)
    const x = target(t)
    if (!x) return json({ error: 'not found' }, 404)
    const set = t.setId ? await readSet(env, t.setId) : null
    if (action === 'run' && checksLocked(t, set)) return json({ error: 'Scored task: Lean opens after the official grading, like the step checks.' }, 403)
    if (action === 'statement' || action === 'run') {
      const h = await leanHealth(env)
      if (!h.ready) return json({ error: LEAN_STARTING, starting: true }, 503)
      const limit = await dailyLimit(env, 'grades')
      if (!(await underDailyLimit(env, 'grades'))) return json({ error: `Daily limit reached (${limit} gradings and Lean runs). Step checks still work.` }, 429)
    }
    let lean
    try {
      lean = await leanAction({ action, lean: x.lean, body, lang: body.lang === 'fi' ? 'fi' : 'en', check: leanCheck(env), ...leanApi(env) })
    } catch (e) {
      return json({ error: String(e.message || e) }, e.status || 500)
    }
    // read again just before writing: the task may have been saved meanwhile
    const saved = await saveTask(env, m[1], (fresh) => {
      const y = target(fresh)
      if (!y) return json({ error: 'not found' }, 404)
      if (action === 'statement' && ((y.promptHtml || '') !== (x.promptHtml || '') || (t.promptHtml || '') !== (fresh.promptHtml || ''))) return json({ error: 'The task statement was edited meanwhile. Formalise it again.' }, 409)
      if (action !== 'statement' && (y.lean?.statement !== x.lean?.statement || (action === 'run' && !y.lean?.approvedAt))) return json({ error: 'The Lean statement changed meanwhile. Approve it again.' }, 409)
      y.lean = lean
    })
    if (saved.missing) return json({ error: 'not found' }, 404)
    if (saved.response) return saved.response
    return json({ lean })
  }

  // the other language's statement, made ahead of time after one of them is saved (never on the EN/FI click).
  // Only for the owner. from: 'en' (English edited -> make the Finnish) or 'fi' (Finnish edited -> make the English)
  if ((m = path.match(/^\/api\/tasks\/([^/]+)\/translate$/)) && method === 'POST') {
    if (!env.isOwner) return json({ error: 'Translation is only available to the notebook owner.' }, 403)
    const t = await readTask(env, m[1])
    if (!t) return json({ error: 'not found' }, 404)
    const body = await request.json().catch(() => ({}))
    const from = body.from === 'fi' ? 'fi' : 'en'
    // partId: one part's statement (each part has its own EN/FI pair); otherwise the task's own (the introduction)
    const partId = typeof body.partId === 'string' ? body.partId : null
    const target = (task) => (partId ? (task.parts || []).find((p) => p.id === partId) : task)
    const x0 = target(t)
    if (!x0) return json({ error: 'not found' }, 404)
    const source = (from === 'en' ? x0.promptHtml : x0.promptHtmlFi) || ''
    const hash = await sha256Hex(source)
    const pair = (x, extra = {}) => json({ partId, promptHtml: x.promptHtml || '', promptHtmlFi: x.promptHtmlFi || '', promptFiSourceHash: x.promptFiSourceHash, promptFiHash: x.promptFiHash, ...extra })
    if ((from === 'en' ? x0.promptFiSourceHash : x0.promptFiHash) === hash) return pair(x0, { cached: true })
    const out = source.trim()
      ? await translateHtml(source, { from, apiKey: env.ANTHROPIC_API_KEY, model: env.TRANSLATE_MODEL || env.CLAUDE_MODEL, fetchImpl: env.watch?.fetch })
      : ''
    // read again just before writing, so an edit saved during the translation is not lost
    const saved = await saveTask(env, m[1], async (fresh) => {
      const x = target(fresh)
      if (!x) return json({ error: 'not found' }, 404)
      const freshSource = (from === 'en' ? x.promptHtml : x.promptHtmlFi) || ''
      if ((await sha256Hex(freshSource)) !== hash) return pair(x, { stale: true })
      if (from === 'en') x.promptHtmlFi = out
      else x.promptHtml = out
      await markInSync(x)
    })
    if (saved.missing) return json({ error: 'not found' }, 404)
    if (saved.response) return saved.response
    await recordVersion(env, saved.task, { via: 'edit' }) // the translation joins the edit it follows
    return pair(target(saved.task))
  }

  if ((m = path.match(/^\/api\/tasks\/([^/]+)\/guide$/)) && method === 'POST') {
    const t = await withOpened(env, await readTask(env, m[1]))
    if (!t || sealedRef(t.guidelines)) return json({ error: 'not found' }, 404)
    const to = (await request.json().catch(() => ({}))).to === 'fi' ? 'fi' : 'en'
    if (!env.isOwner && String(t.guidelines || '').length > GUIDE_MAX_CHARS) return json({ error: 'These marking guidelines are too long to translate.' }, 413)
    // only guidelines that are still the ready-made ones, with that task's own statement, are shared with everybody
    const ready = t.packRef ? await readyTask(env, t.packRef, env.isOwner) : null
    const shared = Boolean(ready) && ready.guidelines === t.guidelines
    return guideRoute(env, shared ? env.ROOT_DATA : env.DATA, shared ? ready : t, to, async () => {
      return (await underDailyLimit(env, 'guides')) ? null : json({ error: GUIDES_USED_UP }, 429)
    })
  }

  // the titles of these tasks in English and Finnish (public/titles.js), for those that have only one. The title itself
  // and updatedAt stay as they are: nothing is synced to Drive again, and an edit being typed is not a clash.
  if (path === '/api/titles' && method === 'POST') {
    if (!env.isOwner) return json({ error: 'Translation is only available to the notebook owner.' }, 403)
    const body = await request.json().catch(() => ({}))
    const ids = [...new Set(Array.isArray(body.ids) ? body.ids : [])].filter((id) => typeof id === 'string' && ID_RE.test(id)).slice(0, TITLES_AT_ONCE)
    const tasks = (await readJsonKeys(env, ids.map(taskKey))).filter((t) => t?.id)
    const made = await makeTitles(tasks.filter(needsTitles), { apiKey: env.ANTHROPIC_API_KEY || (env.DEV_ANTHROPIC_URL ? 'dev' : ''), model: env.TRANSLATE_MODEL || env.CLAUDE_MODEL, baseUrl: env.DEV_ANTHROPIC_URL, fetchImpl: env.watch?.fetch })
    const titles = {}
    for (const t of tasks) if (!needsTitles(t) && titlesOf(t)) titles[t.id] = titlesOf(t)
    await eachOf([...made.keys()], async (id) => {
      const saved = await saveTask(env, id, (t) => {
        const now = cleanTitles(made.get(id), t.title) // the title was edited meanwhile: these are not its titles
        if (!now) return false
        t.titles = now
      })
      if (saved.task && titlesOf(saved.task)) titles[id] = titlesOf(saved.task)
    })
    return json({ titles })
  }

  // a study file from the user's own Google Drive -> separate tasks (the browser reads the file and sends its content)
  if (path === '/api/drive-import' && method === 'POST') {
    const body = await request.json().catch(() => ({}))
    const file = body.file || {}
    if (!file.id || !file.name) return json({ error: 'No file.' }, 400)
    // a guest's file is read with the owner's key: a file of a sane size only (a study file is a few megabytes)
    if (!env.isOwner && importTooLarge(body)) return json({ error: 'This file is too large to read into tasks (at most about 10 MB). Split it into smaller files.' }, 413)
    const limit = await dailyLimit(env, 'imports')
    if (!(await underDailyLimit(env, 'imports'))) return json({ error: `Daily limit of ${limit} files reached.` }, 429)
    const found = await extractTasks({
      name: file.name,
      text: body.text,
      pdfBase64: body.pdf,
      image: body.image,
      bilingual: env.isOwner, // English + Finnish for the owner; others get the statement as written
      apiKey: env.ANTHROPIC_API_KEY || (env.DEV_ANTHROPIC_URL ? 'dev' : ''),
      model: env.CLAUDE_MODEL,
      baseUrl: env.DEV_ANTHROPIC_URL, // only for local tests under wrangler dev (a mock of the Messages API)
      fetchImpl: env.watch?.fetch,
    })
    const have = new Set((await listTasks(env)).filter((t) => t.driveFileId === file.id).map((t) => t.driveNumber))
    const created = []
    let skipped = 0
    for (const x of found) {
      if (have.has(x.number)) {
        skipped++
        continue
      }
      const now = new Date().toISOString()
      const task = {
        id: newId(now),
        title: x.title,
        subject: x.subject,
        source: `${file.name.replace(/\.[a-z0-9]{1,5}$/i, '')} · ${x.number}`.slice(0, 200),
        maxPoints: x.maxPoints,
        promptHtml: statementToHtml(x.statement),
        promptHtmlFi: statementToHtml(x.statementFi),
        promptFiSourceHash: null,
        promptFiHash: null,
        guidelines: x.solution ? `From the file (${file.name}):\n${x.solution}` : '',
        answerHtml: '',
        answerText: '',
        createdAt: now,
        updatedAt: now,
        lastCheck: null,
        gradings: [],
        origin: { driveFileId: file.id, name: file.name, link: typeof file.link === 'string' ? file.link.slice(0, 300) : null, number: x.number },
      }
      // an exercise with sub-parts a), b) ... is one task in parts (the statement is their shared introduction)
      if (x.parts?.length) {
        applyTaskEdit(task, { parts: x.parts.map((p) => ({ label: p.label, maxPoints: p.maxPoints, promptHtml: statementToHtml(p.statement), promptHtmlFi: statementToHtml(p.statementFi) })) }, ['parts'])
        for (const p of task.parts || []) {
          if (!p.promptHtmlFi) continue
          p.promptFiSourceHash = await sha256Hex(p.promptHtml)
          p.promptFiHash = await sha256Hex(p.promptHtmlFi)
        }
      }
      const titles = x.titleFi ? cleanTitles({ en: x.title, fi: x.titleFi }, x.title) : null
      if (titles) task.titles = titles
      if (task.promptHtmlFi) await markInSync(task)
      await writeTask(env, task)
      created.push(summary(task))
    }
    // "Put them in a new set": the new tasks become a set named after the file (or setTitle, for several files at
    // once). addToSet: the set an earlier file of the same batch made, so the whole batch lands in one set.
    let set = null
    const into = typeof body.addToSet === 'string' && ID_RE.test(body.addToSet) ? await readSet(env, body.addToSet) : null
    if (into && !isReadyMade(into) && created.length) {
      set = await changeSetTasks(env, into, { add: created.map((t) => t.id) })
    } else if (body.newSet === true && created.length) {
      const counts = {}
      for (const t of created) counts[t.subject] = (counts[t.subject] || 0) + 1
      const subject = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0]
      const title = typeof body.setTitle === 'string' && body.setTitle.trim() ? body.setTitle.trim() : file.name.replace(/\.[a-z0-9]{1,5}$/i, '')
      set = newSet({ title: title.slice(0, 200) || 'Untitled set', subject })
      await writeSet(env, set)
      set = await changeSetTasks(env, set, { add: created.map((t) => t.id) })
    }
    return json({ found: found.length, created, skipped, set })
  }

  if (path === '/api/images' && method === 'POST') {
    // pasted pictures only: the stored type is one of these, never what the request claims (no HTML or SVG from here)
    const claimed = (request.headers.get('content-type') || 'image/png').split(';')[0].trim().toLowerCase()
    const type = IMAGE_TYPES[claimed] ? claimed : null
    if (!type) return json({ error: 'Only PNG, JPEG, GIF and WebP pictures can be pasted.' }, 415)
    const bytes = await request.arrayBuffer()
    if (typeOfBytes(bytes) !== type) return json({ error: 'This file is not the picture it says it is.' }, 415)
    if (bytes.byteLength > 20 * 1024 * 1024) return json({ error: 'image too large' }, 413)
    if (!(await underDailyLimit(env, 'pictures'))) return json({ error: 'Today\'s limit of new pictures is reached. It opens again tomorrow.' }, 429)
    const ext = IMAGE_TYPES[type]
    const digest = await crypto.subtle.digest('SHA-1', bytes)
    const name = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16) + '.' + ext
    await env.DATA.put('images/' + name, bytes, { httpMetadata: { contentType: type } })
    return json({ src: '/images/' + name })
  }

  // a figure with a picture under it (public/figure.js): drawn with the pictures of this notebook, so never at the edge
  if (path === '/images/figure.svg' && method === 'GET') {
    const f = new URL(request.url).searchParams.get('f') || ''
    const fig = f && f.length <= 12000 ? cleanFigure(f) : null
    if (!fig) return new Response('Bad figure', { status: 400 })
    const names = picturesOfFigure(fig)
    const list = names.map((name) => ({ kind: 'image', name, value: '/images/' + name }))
    await inlineImages(env, list)
    const pictures = new Map(list.filter((it) => it.value.startsWith('data:')).map((it) => [it.name, it.value]))
    return new Response(renderFigure(fig, { pictures }), {
      headers: {
        'content-type': 'image/svg+xml; charset=utf-8',
        'content-security-policy': SVG_CSP.replace(';', '; img-src data:;'),
        'cache-control': pictures.size === names.length ? 'private, max-age=31536000, immutable' : 'no-store',
      },
    })
  }

  // /api/export/image/<name> is the same as /images/<name>, under the backup path (see README)
  if ((m = path.match(/^\/(?:api\/export\/image|images)\/([A-Za-z0-9._-]+)$/)) && method === 'GET') {
    const obj = await env.DATA.get('images/' + m[1])
    if (!obj) return new Response('Not found', { status: 404 })
    // a picture, or a download: an older upload with any other type is never shown as a page
    const stored = String(obj.httpMetadata?.contentType || '').split(';')[0].trim().toLowerCase()
    return new Response(obj.body, {
      headers: {
        'content-type': IMAGE_TYPES[stored] ? stored : 'application/octet-stream',
        ...(IMAGE_TYPES[stored] ? {} : { 'content-disposition': 'attachment' }),
        'content-security-policy': "default-src 'none'; sandbox",
        'cache-control': 'private, max-age=31536000, immutable',
      },
    })
  }

  // the reader's own settings that follow the account (the Arrange layout, quick actions): one small JSON object
  if (path === '/api/prefs' && method === 'GET') {
    const obj = await env.DATA.get('meta/prefs.json')
    return json(obj ? await obj.json().catch(() => ({})) : {})
  }
  if (path === '/api/prefs' && method === 'PUT') {
    const text = await request.text()
    if (text.length > 64 * 1024) return json({ error: 'settings too large' }, 413)
    let body
    try {
      body = JSON.parse(text)
    } catch {
      return json({ error: 'not JSON' }, 400)
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ error: 'not an object' }, 400)
    await env.DATA.put('meta/prefs.json', JSON.stringify(body), { httpMetadata: { contentType: 'application/json' } })
    return json({ ok: true })
  }

  // where the road of Academy begins and the courses that count as known (public/academy.js), the same on every device
  if (path === '/api/academy' && method === 'GET') {
    const obj = await env.DATA.get(ACADEMY_KEY)
    return json(cleanRecord(obj ? await obj.json().catch(() => ({})) : {}))
  }
  if (path === '/api/academy' && method === 'PUT') {
    const body = await request.json().catch(() => null)
    const change = cleanChange(body)
    if (!SUBJECTS.includes(body?.space) || !Object.keys(change).length) return json({ error: 'no change' }, 400)
    let record = null
    const apply = (r) => (record = { ...cleanRecord(r), [body.space]: withChange(r?.[body.space], change) })
    const write = (r, etag) => env.DATA.put(ACADEMY_KEY, JSON.stringify(r), { httpMetadata: { contentType: 'application/json' }, onlyIf: etag ? { etagMatches: etag } : new Headers({ 'if-none-match': '*' }) })
    // the first one of a notebook makes the file; whoever comes second changes it
    if ((await saveObject(env, ACADEMY_KEY, apply, write, 'record')).missing && !(await write(apply({})))) await saveObject(env, ACADEMY_KEY, apply, write, 'record')
    return json(record)
  }

  // the student's own templates of the figure builder (public/templates.js), the same on every device
  if (path === '/api/templates' && method === 'GET') {
    const obj = await env.DATA.get(TEMPLATES_KEY)
    return json(obj ? await obj.json() : {})
  }
  if (path === '/api/templates' && method === 'PUT') {
    const change = Templates.cleanChange(await request.json().catch(() => null))
    if (!Object.keys(change).length) return json({ error: 'no change' }, 400)
    const apply = (r) => Templates.withChange(r, change)
    const write = (r, etag) => env.DATA.put(TEMPLATES_KEY, JSON.stringify(r), { httpMetadata: { contentType: 'application/json' }, onlyIf: etag ? { etagMatches: etag } : new Headers({ 'if-none-match': '*' }) })
    if ((await saveObject(env, TEMPLATES_KEY, apply, write, 'record')).missing && !(await write(apply({})))) await saveObject(env, TEMPLATES_KEY, apply, write, 'record')
    return json({ ok: true })
  }

  // two-way Drive sync state (docs/drive-two-way-sync.md): folder ids, one record per task file, Inbox files done
  if (path === '/api/drive/sync-state' && method === 'GET') {
    const obj = await env.DATA.get('meta/drive-sync.json')
    return json(obj ? await obj.json() : {})
  }
  if (path === '/api/drive/sync-state' && method === 'PUT') {
    const text = await request.text()
    if (text.length > 4 * 1024 * 1024) return json({ error: 'sync state too large' }, 413)
    let body
    try {
      body = JSON.parse(text)
    } catch {
      return json({ error: 'not JSON' }, 400)
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ error: 'not an object' }, 400)
    await env.DATA.put('meta/drive-sync.json', JSON.stringify(body), { httpMetadata: { contentType: 'application/json' } })
    // a pass that holds the sync lock keeps it while it saves its progress
    const holder = request.headers.get('x-desq-lock') || new URL(request.url).searchParams.get('lock')
    if (holder) await DriveToken.takeLock(env.DATA, holder)
    return json({ ok: true })
  }

  // phase 2: the lasting Drive permission (cloud/drivetoken.mjs). The browser sends the one-time code from Google
  // once; afterwards it asks here for access tokens, and the scheduled pass makes its own.
  if (path.startsWith('/api/drive/') && ['connect', 'token', 'disconnect'].includes(path.slice(11))) {
    if (!DriveToken.offlineReady(env)) return json({ error: 'Lasting Drive access is not set up on this server.' }, 501)
    try {
      if (path === '/api/drive/connect' && method === 'POST') {
        const body = await request.json().catch(() => ({}))
        return json(await DriveToken.connect(env, body.code, new URL(request.url).origin))
      }
      if (path === '/api/drive/token' && method === 'GET') {
        const t = await DriveToken.accessToken(env, { fresh: new URL(request.url).searchParams.get('fresh') === '1' })
        return t ? json(t) : json({ error: 'Drive is not connected.', code: 'not_connected' }, 404)
      }
      if (path === '/api/drive/disconnect' && method === 'POST') {
        await DriveToken.disconnect(env)
        return json({ ok: true })
      }
    } catch (e) {
      if (e instanceof DriveToken.TokenError) return json({ error: e.message, code: e.code }, e.status)
      throw e
    }
  }
  // the last pass was made by a tab that has now closed: the next scheduled pass goes ahead (another open tab
  // syncs again within 5 minutes and takes over)
  if (path === '/api/drive/tab-closed' && method === 'POST') {
    // only between passes (a pass in progress sets lastPassBy itself), so no saved progress is overwritten
    const holder = 'closing-' + randomHex(4)
    if (!(await DriveToken.takeLock(env.DATA, holder))) return json({ ok: false })
    try {
      const obj = await env.DATA.get('meta/drive-sync.json')
      const s = obj ? await obj.json() : null
      if (s && s.lastPassBy === 'browser') {
        s.lastPassBy = 'closed tab'
        await env.DATA.put('meta/drive-sync.json', JSON.stringify(s), { httpMetadata: { contentType: 'application/json' } })
      }
    } finally {
      await DriveToken.dropLock(env.DATA, holder)
    }
    return json({ ok: true })
  }
  // one pass at a time across tabs, devices and the scheduled pass
  if (path === '/api/drive/lock' && method === 'POST') {
    const body = await request.json().catch(() => ({}))
    if (body.release) {
      await DriveToken.dropLock(env.DATA, body.holder)
      return json({ ok: true })
    }
    const ok = await DriveToken.takeLock(env.DATA, body.holder)
    return json({ ok }, ok ? 200 : 409)
  }

  // everything, for extras/sync-from-cloud.js and the Drive sync; trash: the ids of deleted tasks, so "deleted" and
  // "missing" differ. Then the text of every task, for searching (public/search.js)
  if (path === '/api/search-index' && method === 'GET') return json(await searchDocs(env, later))

  // the progress page (B5, public/progress.js): scores and the graders' issues of every task
  if (path === '/api/progress-data' && method === 'GET') return json(await progressDocs(env, later))
  // the graders' comments grouped by topic: one Claude call, kept until the comments change
  if (path === '/api/progress/topics' && method === 'POST') {
    const body = await request.json().catch(() => ({}))
    const lang = body.lang === 'fi' ? 'fi' : 'en'
    const model = progressModel(await progressDocs(env, later), await listSets(env, later))
    const items = topicItems(model.issues)
    if (!items.length) return json({ topics: [], at: null })
    const key = await topicsKey(items, lang)
    const cacheKey = `meta/progress-topics-${lang}.json`
    const cached = await (await env.DATA.get(cacheKey))?.json().catch(() => null)
    if (cached?.key === key) return json({ topics: cached.topics, at: cached.at, cached: true })
    const apiKey = env.ANTHROPIC_API_KEY || (env.DEV_ANTHROPIC_URL ? 'dev' : '')
    if (!apiKey) return json({ error: 'Grouping by topic needs the Claude API.', code: 'off' }, 501)
    if (!(await underDailyLimit(env, 'topics'))) return json({ error: 'Daily limit for grouping the comments reached.', code: 'limit' }, 429)
    const topics = await groupIssues(items, { lang, apiKey, model: env.CLAUDE_MODEL, baseUrl: env.DEV_ANTHROPIC_URL, fetchImpl: env.watch?.fetch })
    const at = new Date().toISOString()
    await env.DATA.put(cacheKey, JSON.stringify({ key, topics, at }))
    return json({ topics, at })
  }

  if (path === '/api/export' && method === 'GET') {
    const images = []
    const trash = []
    const list = async (prefix) => {
      let cursor
      do {
        const page = await env.DATA.list({ prefix, cursor })
        for (const o of page.objects) {
          if (prefix === 'images/') images.push({ name: o.key.slice(7), size: o.size })
          else if (/^trash\/[a-z0-9-]+\.json$/i.test(o.key)) trash.push(o.key.slice(6, -5))
        }
        cursor = page.truncated ? page.cursor : undefined
      } while (cursor)
    }
    const [tasks] = await Promise.all([wholeTasks(env, later), list('images/')])
    // after the tasks: one deleted in between is in the trash too, and a new one's set is there
    const [sets] = await Promise.all([listSets(env, later), list('trash/')])
    const files = new Map()
    const lock = tasks.some((t) => sealedRef(t?.guidelines)) ? await Allow.lockOf(env) : null
    for (const t of tasks) await holdGradings(env, await withOpened(env, t, lock, files), lock)
    return json({ exportedAt: new Date().toISOString(), tasks, sets, images, trash })
  }

  // Tasks from a local Desq, the browser notebook or a course chat. sets: whole sets, as /api/export gives them;
  // set or setId: one set, new or existing, that gets all of them. A task's own setId is kept when that set exists.
  if (path === '/api/import' && method === 'POST') {
    const body = await request.json()
    const now = new Date().toISOString()
    const sets = new Map()
    for (const s of Array.isArray(body.sets) ? body.sets : []) {
      if (!s || typeof s !== 'object') continue
      const set = importedSet(s, now)
      await writeSet(env, set)
      sets.set(set.id, set)
    }
    let target = null
    if (body.set && typeof body.set === 'object') {
      // a lobby level set (lobby, topic, level) is found by that key, so tasks land in the set the notebook has
      // so is the Book / YO / Web set of a topic (origin, place: public/origins.js)
      const key = lobbySetKey(body.set)
      const okey = key ? null : originSetKey(body.set)
      const existing = ID_RE.test(body.set.id || '') ? await readSet(env, body.set.id) : key || okey ? (await listSets(env)).find((x) => (key ? lobbySetKey(x) === key : originSetKey(x) === okey)) || null : null
      target = existing ? updateSet(existing, body.set, now) : newSet(body.set, now)
      await writeSet(env, target)
    } else if (typeof body.setId === 'string' && ID_RE.test(body.setId)) target = await readSet(env, body.setId)
    let n = 0
    const ids = []
    // dedupe by origin and source (public/origins.js): a task the notebook already has under another id is skipped,
    // so a helper may send the same Book or YO tasks again. A task with an origin may come without an id.
    const incoming = (Array.isArray(body.tasks) ? body.tasks : []).filter((t) => t && typeof t === 'object')
    const known = new Map()
    if (incoming.some((t) => dedupeKey(t))) for (const x of await listTasks(env)) if (dedupeKey(x)) known.set(dedupeKey(x), x.id)
    const skipped = []
    for (const t of incoming) {
      const dk = dedupeKey(t)
      if (dk && !t.id) t.id = newId(now)
      if (!ID_RE.test(t.id || '')) continue
      if (dk && known.has(dk) && known.get(dk) !== t.id) {
        const marked = await markAssigned(env, known.get(dk), t)
        skipped.push({ id: known.get(dk), source: t.source, ...(marked ? { marked: true } : {}) })
        continue
      }
      if (dk) known.set(dk, t.id)
      // a task sent by a helper may be only its content: the rest a task needs
      if (!Array.isArray(t.gradings)) {
        t.gradings = []
        if (cleanOrigin(t.originKind) && typeof t.guidelines === 'string') t.guidelines = withGuideSource(t.guidelines)
      }
      t.title = typeof t.title === 'string' && t.title.trim() ? t.title : 'Untitled task'
      t.subject = typeof t.subject === 'string' && t.subject ? t.subject : 'Mathematics (long)'
      t.createdAt = typeof t.createdAt === 'string' ? t.createdAt : now
      t.updatedAt = typeof t.updatedAt === 'string' ? t.updatedAt : now
      if (cleanOrigin(t.originKind)) t.originKind = cleanOrigin(t.originKind)
      else delete t.originKind
      if (cleanAssigned(t.assigned)) t.assigned = cleanAssigned(t.assigned)
      else delete t.assigned
      if (cleanTraining(t.training)) t.training = cleanTraining(t.training)
      else delete t.training
      // Today's activity: the last time an import brought this task (not the browser notebook moving into the account)
      if (body.source !== 'browser') t.importedAt = now
      // a task that brings its own Finnish statement skips the translation
      if (t.promptHtmlFi && !t.promptFiSourceHash) await markInSync(t)
      if (t.parts) {
        t.parts = importedParts(t.parts)
        if (!t.parts) delete t.parts
        else t.maxPoints = partsTotal(t.parts)
      }
      const old = await readTask(env, t.id)
      if (t.gradingMode !== 'scored') delete t.gradingMode
      if (t.allowStepCheck !== true) delete t.allowStepCheck
      if (cleanTools(t.tools)) t.tools = cleanTools(t.tools)
      else delete t.tools
      const titles = cleanTitles(t.titles, t.title) || cleanTitles(old?.titles, t.title)
      if (titles) t.titles = titles
      else delete t.titles
      protectScored(old, t) // an official grading can't be changed or cleared
      // a non-owner's import may not plant forged seal stamps or work, and removing a sealed line keeps the stored
      // gradings held (the same as a PUT): so they cannot open a sealed task's detail through the import route
      trustImportedGradings(t, old, env.isOwner)
      if (!env.isOwner) stampDeparting(t, sealedRef(old?.guidelines))
      // membership comes from the sets: keep the stored one unless this import says otherwise
      if (!t.setId && old?.setId) t.setId = old.setId
      if (t.setId && !sets.has(t.setId) && !(await readSet(env, t.setId))) delete t.setId
      await writeTask(env, t)
      if (old) await recordVersion(env, t, { prev: old, via: 'import' })
      ids.push(t.id)
      n++
    }
    if (target) target = await changeSetTasks(env, target, { add: ids, order: [...(target.taskIds || []).filter((id) => !ids.includes(id)), ...ids] })
    return json({ imported: n, skipped: skipped.length, duplicates: skipped, sets: sets.size, set: target ? { id: target.id, title: target.title } : null })
  }

  return null
}

// ---------------------------------------------------------------- Drive sync with no tab open
// Every 10 minutes, the same pass as the browser's (public/drivesync.js), through the same routes (handleData).
// Skipped while another pass holds the lock, or a browser synced in the last 7 minutes.
const BROWSER_ACTIVE_MS = 7 * 60 * 1000

function internalDesq(env, holder) {
  const call = async (method, path, body, raw) => {
    const headers = { 'x-desq-lock': holder }
    let payload
    if (raw) {
      payload = raw.bytes
      headers['content-type'] = raw.type
    } else if (body !== undefined) {
      payload = JSON.stringify(body)
      headers['content-type'] = 'application/json'
    }
    if (payload !== undefined) headers['content-length'] = String(sizeOf(payload))
    const url = new URL('https://desq.internal' + path)
    const res = await handleData(url.pathname, new Request(url, { method, headers, body: payload }), env)
    if (!res) throw new Error(`no route ${method} ${path}`)
    if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${(await res.text()).slice(0, 200)}`)
    return res
  }
  const j = async (...a) => (await call(...a)).json()
  return {
    exportAll: () => j('GET', '/api/export'),
    updateTask: (id, fields) => j('PUT', `/api/tasks/${id}?via=drive`, fields),
    deleteTask: (id) => j('DELETE', `/api/tasks/${id}`),
    setConflict: (id, conflict) => j('PUT', `/api/tasks/${id}/drive-conflict`, conflict),
    async createTask(body) {
      const { answerHtml, answerText, ...rest } = body
      const t = await j('POST', '/api/tasks', rest)
      if (t.duplicate) return t // already in the notebook (origin and source): left as it is
      if (answerHtml) await j('PUT', `/api/tasks/${t.id}?via=drive`, { answerHtml, answerText })
      return t
    },
    driveImport: (body) => j('POST', '/api/drive-import', body),
    uploadImage: (bytes, type) => j('POST', '/api/images', undefined, { bytes, type }),
    image: async (name) => (await call('GET', `/images/${name}`)).blob(),
    saveState: (s) => j('PUT', '/api/drive/sync-state', s), // also renews the lock (x-desq-lock)
    setTasks: (id, ops) => j('POST', `/api/sets/${id}/tasks`, ops),
    listSets: () => j('GET', '/api/sets'),
    createSet: (body) => j('POST', '/api/sets', body),
    inboxLimit: 40, // one run may only make so many requests; the rest comes ten minutes later
    // the lobby catalog (built into the assets by cloud/build-assets.js): an Inbox file naming a lobby level set
    lobbyCatalog: async () => {
      if (!env.ASSETS) return null
      const get = async (name) => {
        const r = await env.ASSETS.fetch(new Request(`https://desq.assets/lobby-data/${name}.json`))
        return r.ok ? r.json() : null
      }
      // the planned lobbies too: a file of one's own may already name one of them (lobbies/README.md)
      const [live, planned] = await Promise.all([get('index'), get('planned').catch(() => null)])
      return live ? [...live, ...(planned || [])] : null
    },
  }
}

// One person's notebook for the connector's tools: the same data routes, called from inside, on that person's part of
// the bucket only.
function connectorNotebook(rootEnv, prefix, ctx) {
  const env = { ...rootEnv, DATA: scoped(rootEnv.DATA, prefix), isOwner: prefix === '', userPrefix: prefix, ROOT_DATA: rootEnv.DATA }
  return {
    data: env.DATA,
    lock: () => Allow.lockOf(env),
    async fetch(method, path, body) {
      if (method !== 'GET' && (await Allow.isBlocked(env))) throw Object.assign(new Error(Allow.BLOCKED.error), { code: 'blocked' })
      const url = new URL('https://desq.internal' + path)
      const res = await handleData(url.pathname, new Request(url, { method, ...(body ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}) }), env, ctx)
      if (res?.status === 404) return null
      if (!res?.ok) {
        const why = await res?.json().catch(() => null)
        throw Object.assign(new Error(why?.code === 'full' ? why.error : `${method} ${path}: ${res?.status}`), { code: why?.code })
      }
      return res.json()
    },
  }
}

export async function serverPass(rootEnv, prefix, { force = false } = {}) {
  const env = { ...rootEnv, DATA: scoped(rootEnv.DATA, prefix), isOwner: prefix === '', userPrefix: prefix, ROOT_DATA: rootEnv.DATA }
  const readState = async () => {
    const obj = await env.DATA.get('meta/drive-sync.json')
    return obj ? obj.json() : {}
  }
  const state = await readState()
  if (!state.folderId) return { skipped: 'no Desq folder' }
  if (await Allow.isBlocked(env)) return { skipped: 'blocked' }
  if (!force && state.lastPassBy === 'browser' && state.lastSync && Date.now() - Date.parse(state.lastSync) < BROWSER_ACTIVE_MS) {
    return { skipped: 'a browser is syncing' }
  }
  const holder = 'server-' + randomHex(6)
  if (!(await DriveToken.takeLock(env.DATA, holder))) return { skipped: 'another pass is running' }
  try {
    const t = await DriveToken.accessToken(env, { fresh: true })
    if (!t) return { skipped: 'Drive not connected' }
    // DEV_GOOGLE_URL (local tests only): a fake Google Drive instead of www.googleapis.com
    const fetchImpl = env.DEV_GOOGLE_URL ? (url, init) => fetch(String(url).replace('https://www.googleapis.com', env.DEV_GOOGLE_URL), init) : (url, init) => fetch(url, init)
    const drive = driveClient(fetchImpl, () => t.access_token)
    const { report } = await syncPass({ drive, desq: internalDesq(env, holder), state: { ...state, lastPassBy: 'server', serverError: null }, canRead: true })
    return { report }
  } catch (e) {
    // shown in the sidebar until a pass works again
    const s = await readState()
    s.serverError = { at: new Date().toISOString(), message: String(e.message || e).slice(0, 300) }
    await env.DATA.put('meta/drive-sync.json', JSON.stringify(s), { httpMetadata: { contentType: 'application/json' } })
    return { error: s.serverError.message }
  } finally {
    await DriveToken.dropLock(env.DATA, holder)
  }
}

export default {
  async scheduled(controller, env, ctx) {
    env = withoutTestSettings(env)
    // once a night (the first pass after 03:00 UTC): what nobody needs any more is removed
    const at = new Date(controller.scheduledTime || Date.now())
    if (at.getUTCHours() === 3 && at.getUTCMinutes() < 10) ctx.waitUntil(cleanUp(env.DATA, at.getTime()).then((r) => console.log('clean-up', JSON.stringify(r))).catch((e) => console.error('clean-up failed', String(e.message || e))))
    if (at.getUTCHours() === 3 && at.getUTCMinutes() < 10) ctx.waitUntil(Connector.cleanUpConnector(env, moveConfig(env).origin).catch((e) => console.error('connector clean-up failed', String(e.message || e))))
    ctx.waitUntil(lookForWays(env, at.getTime()).then((r) => (r.started || r.looked) && console.log('another way', JSON.stringify(r))).catch((e) => console.error('another way failed', String(e.message || e))))
    ctx.waitUntil(Console.trim(env.DATA, at.getTime()).catch((e) => console.error('console', String(e.message || e))))
    if (!DriveToken.offlineReady(env)) return
    ctx.waitUntil(
      (async () => {
        for (const u of await DriveToken.listDriveUsers(env.DATA)) {
          const began = Date.now()
          const r = await serverPass(env, u.prefix).catch((e) => ({ error: String(e.message || e) }))
          if (!u.prefix && (r.error || r.report)) await Console.note(env, { kind: 'Drive', path: 'Drive sync with no tab open', at: began, result: r.report, error: r.error })
          if (r.error) console.log('drive pass failed', u.prefix ? 'user' : 'owner', r.error)
        }
      })(),
    )
  },

  // every response leaves with the security headers (secure, below)
  fetch: (request, env, ctx) => route(request, (env = withoutTestSettings(env, new URL(request.url).hostname)), ctx).then(secure).then((res) => canonical(res, request, env)),
}

// Headers on every response. The app is never shown inside another site's frame (clickjacking), browsers do not
// guess content types, other sites get only the origin as the referrer, and the browser keeps to HTTPS.
const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'strict-transport-security': 'max-age=31536000',
  // Desq uses only the microphone, for dictation in the chat; a script slipped into a page cannot ask for the others either
  'permissions-policy': 'camera=(), microphone=(self), geolocation=(), payment=(), usb=(), serial=(), hid=(), bluetooth=()',
}
// pages: no framing, no <base> or plugin tricks (what a page may run, call and frame is written into the page itself
// when it is built: cloud/pages.mjs). The only outside form is Typeset's "Open in Overleaf" (public/overleaf.js).
const PAGE_CSP = "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self' https://www.overleaf.com"
// Every page names its one real address (rel="canonical"), so search engines never count two copies.
export function canonicalFor(origin, pathname) {
  let p = pathname.replace(/\/index\.html$/, '/').replace(/\.html$/, '')
  if (p.length > 1) p = p.replace(/\/+$/, '')
  return origin + (p || '/')
}
function canonical(res, request, env) {
  if (request.method !== 'GET' || res.status !== 200 || !(res.headers.get('content-type') || '').includes('text/html')) return res
  const { pathname } = new URL(request.url)
  if (/^\/(handoff|moved)/.test(pathname)) return res
  res.headers.append('link', `<${canonicalFor(moveConfig(env).origin, pathname)}>; rel="canonical"`)
  return res
}
function secure(res) {
  // a response from the assets, a redirect or the container may have immutable headers: copy it
  const out = new Response(res.body, res)
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) if (!out.headers.has(k)) out.headers.set(k, v)
  if ((out.headers.get('content-type') || '').includes('text/html') && !out.headers.has('content-security-policy')) out.headers.set('content-security-policy', PAGE_CSP)
  return out
}

// the public lobbies (lobby-data/index.json), or none when it cannot be read
async function publicCatalog(request, env) {
  try {
    const u = new URL(request.url)
    u.pathname = '/lobby-data/index.json'
    u.search = ''
    const res = env.ASSETS ? await env.ASSETS.fetch(new Request(u)) : null
    const list = res?.ok ? await res.json() : []
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

// the build of this Worker's own files (cloud/build-assets.js); asked again when it could not be read
let ownBuild = null
async function buildOf(env) {
  if (!ownBuild) {
    const res = await env.ASSETS.fetch(new Request('https://desq.assets/build-id.txt')).catch(() => null)
    ownBuild = res?.status === 200 ? (await res.text()).trim() : null
  }
  return ownBuild
}

async function route(request, env, ctx) {
  const url = new URL(request.url)
  let path = url.pathname
  // plain http on a public address goes to https on the same host first (308 keeps the method and the body); local
  // runs (localhost, 127.0.0.1) stay on http
  if (url.protocol === 'http:' && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(url.hostname)) return Response.redirect('https://' + url.host + url.pathname + url.search, 308)
  const mv = moveConfig(env)
  if (mv.twin && url.host === mv.twin) return Response.redirect(mv.origin + url.pathname + url.search, 301)
  const onOld = mv.old.includes(url.host)
  const BASE = '/desq'
  if (path === BASE) return Response.redirect(url.origin + BASE + '/' + url.search, 301)
  if (path.startsWith(BASE + '/')) path = path.slice(BASE.length)
  // /v/<build>/app.js is app.js under a name that changes with every deploy (cloud/build-assets.js writes these
  // names into the pages), so the browser may keep it for good
  const versioned = path.match(/^\/v\/([a-z0-9]{6,20})(\/.+)$/)
  if (versioned) path = versioned[2]
  // one spelling of an address, so that a rule about a path cannot be walked around with // or %61
  path = plainPath(path)
  if (path === null) return new Response('Not found', { status: 404 })

  // nothing in the notebook is changed by a request another site's page made the browser send
  if (path.startsWith('/api/') && crossSiteWrite(request, url.host)) return json({ error: 'This request came from another site.' }, 403)

  // the connector for Claude and ChatGPT (cloud/connector.mjs): the MCP server, its keys and its Allow page
  if (Connector.isConnectorPath(path)) {
    return Connector.connectorRoute(path, request, env, ctx, {
      origin: mv.origin,
      identify: () => identify(request, env, ctx),
      prefixFor: (email) => prefixFor(email, env),
      notebook: (prefix) => connectorNotebook(env, prefix, ctx),
      hasNotebook: (prefix) => Account.hasNotebook({ DATA: scoped(env.DATA, prefix), isOwner: prefix === '', userPrefix: prefix }),
      underRateLimit: (weight, key) => underRateLimit(env, request, weight, key),
    })
  }

  // Sign in with Microsoft (cloud/microsoft.mjs); a Google sign-in happens in the page and comes to /api/session
  if (Microsoft.isMicrosoftPath(path)) {
    return Microsoft.microsoftRoute(path, request, env, {
      origin: mv.origin,
      verify: verifyJwt,
      page: (title, html, status) => Connector.page(title, html, { status }),
      startSession: async ({ account, shown, by }) => {
        const { id } = await Session.create(env.DATA, account, Date.now(), { shown, by })
        return Session.cookieHeader(id, { secure: url.protocol === 'https:' })
      },
    })
  }

  // the private calendar link (cloud/calendar.mjs): no sign-in, a calendar app has none
  if (Calendar.isCalendarPath(path)) {
    const later = ctx?.waitUntil ? (p) => ctx.waitUntil(p) : () => {}
    return Calendar.calendarRoute(path, request, env, {
      origin: mv.origin,
      scoped: (prefix) => scoped(env.DATA, prefix),
      rows: (bucket) => listTasks({ ...env, DATA: bucket }, { later }),
      sets: (bucket) => listSets({ ...env, DATA: bucket }, later),
      allowed: (key) => underRateLimit(env, request, 1, key),
      later,
    })
  }

  // search engines: one address is the real one. robots.txt names the sitemap, the sitemap lists the public pages at
  // the home address, and every page says which address is canonical (canonical(), below)
  if ((path === '/robots.txt' || path === '/sitemap.xml') && request.method === 'GET') {
    if (url.host !== mv.host && mv.live && (mv.old.includes(url.host))) return Response.redirect(mv.origin + path, 301)
    if (path === '/robots.txt') return new Response(`User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /images/\nDisallow: /handoff\nDisallow: /signin/\n\nSitemap: ${mv.origin}/sitemap.xml\n`, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } })
    const ids = (await publicCatalog(request, env)).map((l) => String(l?.id || '')).filter((id) => /^[a-z0-9-]+$/.test(id))
    const locs = ['/', '/lobbies', ...ids.map((id) => `/lobby/${id}`), '/about', '/privacy', '/terms']
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${locs.map((l) => `  <url><loc>${mv.origin}${l}</loc></url>`).join('\n')}\n</urlset>\n`
    return new Response(xml, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } })
  }

  if (path === '/api/handoff' || path.startsWith('/api/handoff/')) return (await handoffRoute(path, request, env, mv, onOld)) || json({ error: 'not found' }, 404)
  // the old address: its pages go to the same path on the new one; the app page first hands over a notebook kept
  // in this browser (once; then the cookie sends the browser straight on)
  if (onOld && mv.live && (request.method === 'GET' || request.method === 'HEAD')) {
    const appPage = path === '' || path === '/index.html' || isAppPath(path)
    const page = appPage || /^\/(privacy|terms|about|licenses|welcome)(\.html)?$/.test(path) || /^\/lobbies\/?$/.test(path) || /^\/lobby\/[a-z0-9-]+\/?$/.test(path) || /^\/packs\/[a-z0-9-]+(\.html)?$/.test(path)
    if (page) {
      const to = mv.origin + url.pathname + url.search
      const handedOver = /(?:^|;\s*)desq_moved=1(?:;|$)/.test(request.headers.get('cookie') || '')
      // a search engine has no notebook to hand over: it gets the permanent redirect at once, so the old address
      // passes its standing on to the home address
      const crawler = /bot\b|crawl|spider|slurp|bingpreview|facebookexternalhit|embedly|preview/i.test(request.headers.get('user-agent') || '')
      if (!appPage || handedOver || crawler || !env.ASSETS) return Response.redirect(to, 301)
      const u = new URL(request.url)
      u.pathname = '/moved.html'
      let res = await env.ASSETS.fetch(new Request(u, request))
      const loc = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null
      if (loc) res = await env.ASSETS.fetch(new Request(new URL(loc, u), request))
      const html = (await res.text()).replaceAll('__DESQ_NEW_ORIGIN__', mv.origin)
      return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } })
    }
  }

  // public page (Google needs it for the Drive sign-in screen)
  if (path === '/privacy.html' && env.ASSETS) {
    const u = new URL(request.url)
    u.pathname = '/privacy.html'
    return env.ASSETS.fetch(new Request(u, request))
  }

  // lobbies: the public catalog (/lobbies) and one lobby (/lobby/<id>) are static pages that read lobby-data/;
  // the old pack pages lead to their lobby
  const base = url.pathname.startsWith(BASE + '/') ? BASE : ''
  if (/^\/lobby\/[a-z0-9-]+\/$/.test(path)) return Response.redirect(url.origin + base + path.slice(0, -1) + url.search, 301)
  const pack = path.match(/^\/packs\/([a-z0-9-]+)(\.html)?$/)
  if (pack) return Response.redirect(`${url.origin}${base}/lobby/${pack[1]}`, 301)
  // the public page of one lobby (every task without its answer, Finnish on a click) stays at /lobby/<id>; /lobbies is
  // the app's Lobbies page now (public/paths.js), which works without signing in
  if (path === '/lobbies/') return Response.redirect(`${url.origin}${base}/lobbies${url.search}`, 301)
  if (/^\/lobby\/[a-z0-9-]+$/.test(path) && env.ASSETS && request.method === 'GET') {
    // the assets may answer "x.html" with a redirect to "x" (html_handling); follow it inside, not in the browser
    const u = new URL(request.url)
    u.pathname = '/lobby.html'
    let res = await env.ASSETS.fetch(new Request(u, request))
    const to = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null
    if (to) res = await env.ASSETS.fetch(new Request(new URL(to, u), request))
    return res
  }
  // the app's clean addresses (/, /review, /alg1/01/m2/3, /t/6254cb …) all get the app page, with a <base> naming
  // the site's root so its relative links (app.js, api/…) hold on a deep address
  if ((path === '' || isAppPath(path)) && env.ASSETS && (request.method === 'GET' || request.method === 'HEAD')) {
    const u = new URL(request.url)
    u.pathname = '/'
    u.search = ''
    let res = await env.ASSETS.fetch(new Request(u, request))
    const to = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null
    if (to) res = await env.ASSETS.fetch(new Request(new URL(to, u), request))
    if (res.status !== 200) return res
    // what a chat shows for the link (cloud/linkpreview.mjs)
    const catalog = LinkPreview.mayName(path) ? await publicCatalog(request, env) : []
    const card = LinkPreview.previewTags(LinkPreview.previewOf(path, catalog), mv.origin, path || '/')
    const html = (await res.text()).replace('<head>', () => `<head>\n  <base href="${base}/" />\n${card}`)
    const out = new Response(request.method === 'HEAD' ? null : html, res)
    out.headers.delete('content-length')
    return out
  }

  // container-only routes are never reachable from outside (they would skip the guest limits)
  if (path.startsWith('/internal/')) return new Response('Not found', { status: 404 })
  // the page, styles, editor bundle, privacy page and formula images load without signing in;
  // the stored notebook (/api/*, pasted images) needs an identity
  const needsIdentity = path.startsWith('/api/') || path.startsWith('/images/')
  // what only the owner sees of the lobbies (/api/planned-lobby/<id>), and the guidelines (keys) are the graders': never
  // served as files
  if (/^\/lobby-data\/(planned|keys)\//.test(path) || path.startsWith('/formula-svg/')) return new Response('Not found', { status: 404 })
  if (!needsIdentity && env.ASSETS && request.method === 'GET') {
    const u = new URL(request.url)
    u.pathname = path === '' ? '/' : path
    const res = await env.ASSETS.fetch(new Request(u, request))
    if (res.status !== 404) {
      // fonts and pictures are kept by the browser; everything else is checked on each load (the assets' default)
      const keep = res.status === 200 ? staticCacheControl(path, { versioned: Boolean(versioned), other: Boolean(versioned) && versioned[1] !== (await buildOf(env)) }) : null
      if (!keep) return res
      const out = new Response(res.body, res)
      out.headers.set('cache-control', keep)
      return out
    }
  }

  // figures (public/figure.js): drawn here from the JSON in the address, no container and no sign-in; the picture
  // of a figure never changes, so the browser and the edge keep it
  if (path === '/figure.svg' && ['GET', 'HEAD'].includes(request.method)) {
    const f = url.searchParams.get('f') || ''
    if (!f || f.length > 12000) return new Response('Bad figure', { status: 400 })
    if (request.method === 'HEAD') return new Response(null, { headers: { 'content-type': 'image/svg+xml; charset=utf-8', 'content-security-policy': SVG_CSP } })
    // the same figure is always the same picture: the edge keeps it, and drawing new ones counts toward the same
    // per-address minute as new formula images (anyone can ask for one)
    const cache = globalThis.caches?.default
    const hit = cache ? await cache.match(request).catch(() => null) : null
    if (hit) return hit
    const fig = cleanFigure(f)
    if (!(await underMathLimit(env, request, Math.ceil(workOf(fig))))) return new Response('Too many new figures at once. Wait a minute.', { status: 429, headers: { 'retry-after': '60' } })
    const out = new Response(renderFigure(fig), {
      headers: { 'content-type': 'image/svg+xml; charset=utf-8', 'cache-control': 'public, max-age=31536000, immutable', 'content-security-policy': SVG_CSP },
    })
    if (cache && ctx?.waitUntil) ctx.waitUntil(cache.put(request, out.clone()).catch(() => {}))
    return out
  }

  if (!needsIdentity) {
    // the owner's console (cloud/console.mjs); for anybody else this is an address that does not exist, as below
    if (path === '/console' && request.method === 'GET') {
      const who = await identify(request, env, ctx)
      if (who && Console.mayWatch(who, (await prefixFor(who.email, env)) === '')) return Console.pageResponse()
    }
    // formula images (MathJax) come from the container; nothing else of it is reachable
    if (path !== '/math.svg' || !['GET', 'HEAD'].includes(request.method)) return new Response('Not found', { status: 404 })
    const latex = url.searchParams.get('latex') || ''
    // The same LaTeX always gives the same image, so it is kept at the edge. The key is the formula alone; raise the
    // number when older pictures must not be used any more.
    const cache = request.method === 'GET' ? globalThis.caches?.default : null
    const drawn = `${url.origin}/math.svg?latex=${encodeURIComponent(latex)}`
    const cacheKey = drawn + '&edge=3'
    const hit = cache ? await cache.match(cacheKey).catch(() => null) : null
    if (hit) return hit
    const ready = await readyFormula(env, latex)
    if (ready) {
      const out = new Response(request.method === 'HEAD' ? null : ready.body, {
        headers: { 'content-type': 'image/svg+xml; charset=utf-8', 'cache-control': 'public, max-age=31536000, immutable', 'content-security-policy': SVG_CSP },
      })
      if (cache && ctx?.waitUntil) ctx.waitUntil(cache.put(cacheKey, out.clone()).catch(() => {}))
      return out
    }
    // A new formula costs the container work and anyone can ask: a sane length only, and so many a minute per address
    // (underMathLimit). Past that the answer is the formula's own text; the picture follows later.
    if (latex.length > MATH_MAX_LATEX || !(await underMathLimit(env, request, 1 + Math.floor(latex.length / 400)))) return formulaSvg(latexFallbackSvg(latex))
    // the container restarts after each deploy and can be slow to wake: wait a few seconds at most, then answer
    // with the formula's own text so the page never shows a broken image (not cached, so the real one follows)
    let res = null
    try {
      // only the address goes to the container: no cookie or sign-in of the visitor's
      res = await Promise.race([compute(env).fetch(new Request(drawn, { method: request.method })), new Promise((resolve) => setTimeout(() => resolve(null), 6000))])
    } catch {
      res = null
    }
    if (res && res.ok) {
      const out = formulaSvg(res)
      if (cache && ctx?.waitUntil) ctx.waitUntil(cache.put(cacheKey, out.clone()).catch(() => {}))
      return out
    }
    return formulaSvg(latexFallbackSvg(latex))
  }

  if (path.startsWith('/api/public/')) {
    try {
      const visitor = (await sha256hex('desq-visitor:' + clientKey(request))).slice(0, 24)
      return (await handlePublic(path, request, { ...env, who: visitor })) || json({ error: 'not found' }, 404)
    } catch (e) {
      return json({ error: String(e.message || e) }, e instanceof LimitError || e instanceof TooLarge ? e.status : 500)
    }
  }

  const https = url.protocol === 'https:'
  // signing out ends the Worker session even when nothing else identifies the browser any more
  if (path === '/api/session/end' && request.method === 'POST') {
    await Session.end(env.DATA, Session.readCookie(request)).catch(() => {})
    return json({ ok: true }, 200, { 'set-cookie': Session.cookieHeader(null, { secure: https }) })
  }
  const who = await identify(request, env, ctx)
  const common = {
    googleClientId: env.GOOGLE_CLIENT_ID || null,
    microsoft: Microsoft.configured(env), // the button "Sign in with Microsoft"
    // the browser key of the Google Cloud project for Google's file window (the Picker); public by nature, limited
    // to this site in the Google Cloud console. Without it "Open from Drive" and "Inbox: pick files" are away.
    pickerKey: env.GOOGLE_PICKER_KEY || null,
    hasApiKey: Boolean(env.ANTHROPIC_API_KEY || env.DEV_COMPUTE_URL), // under wrangler dev the local grader has its own
    model: env.CLAUDE_MODEL || 'claude-opus-5-6',
    freeGradesPerDay: Number(env.FREE_GRADES_PER_DAY || 6),
    canLean: leanAvailable(env),
    canTypeset: true,
    canTranslateGuides: canTranslateGuides(env), // the marking guidelines, for everybody (server/guide.mjs)
    freeTypesetsPerDay: Number(env.FREE_TYPESETS_PER_DAY || 3),
    // Cloudflare Turnstile for signed-out visitors (cloud/human.mjs); null when it is off
    turnstileKey: Human.enabled(env) ? env.TURNSTILE_SITE_KEY : null,
  }
  if (path === '/api/config' && !who) return json({ ...common, user: null, canTranslate: false, lock: await Allow.lockOf(env, env.DATA) })
  if (path === '/api/lock' && !who) return json({ lock: await Allow.lockOf(env, env.DATA) })
  if (!who) return json({ error: 'Sign in first.' }, 401)
  const email = who.email
  const prefix = await prefixFor(email, env)
  const isOwner = prefix === ''
  // the rest of the code sees only this user's part of the bucket
  const scopedEnv = { ...env, DATA: scoped(env.DATA, prefix), isOwner, userPrefix: prefix, ROOT_DATA: env.DATA, who: prefix || 'owner' }

  // a fresh Google sign-in becomes a Worker session (60 days, renewed on use), so the hourly ID token no longer matters
  if (path === '/api/session' && request.method === 'POST') {
    if (who.via === 'session') return json({ ok: true, via: 'session' }, 200, { 'set-cookie': Session.cookieHeader(who.sid, { secure: https }) })
    if (who.via !== 'google') return json({ ok: false, error: 'A Google sign-in is needed for a session.' }, 400)
    const { id, expires } = await Session.create(env.DATA, email)
    return json({ ok: true, via: 'session', expires: new Date(expires).toISOString() }, 200, { 'set-cookie': Session.cookieHeader(id, { secure: https }) })
  }
  // Settings, "Sign out everywhere": every session of this person ends, on this device and all others
  if (path === '/api/session/end-all' && request.method === 'POST') {
    const ended = await Session.endAll(env.DATA, email)
    return json({ ok: true, ended }, 200, { 'set-cookie': Session.cookieHeader(null, { secure: https }) })
  }

  // what opens the full grading (cloud/allowances.mjs): a page that is open asks again when somebody comes back to it
  if (path === '/api/lock') return json({ lock: await Allow.lockOf(scopedEnv) })
  if (path === '/api/config') {
    wakeFormulas(env, ctx)
    const res = json({
      ...common,
      user: who.shown || email,
      account: email, // which notebook this is: two accounts can show the same address
      signedInBy: who.by || 'google',
      isOwner,
      ...(await Account.accountConfig(scopedEnv)), // profile, newAccount: signed in, but no notebook made yet
      canTranslate: isOwner && Boolean(env.ANTHROPIC_API_KEY),
      canGroupTopics: Boolean(env.ANTHROPIC_API_KEY || env.DEV_ANTHROPIC_URL),
      signedInWith: who.via,
      // Claude can be connected to this account's notebook (cloud/connector.mjs)
      connector: Connector.openFor(env, isOwner),
      tutor: tutorOpen(env, isOwner),
      hear: hearOpen(env, isOwner), // dictation in the chat
      both: isOwner && who.via !== 'public', // Ada and Alan on the page together: the owner alone, never in the open test mode
      ways: waysOpen(env, isOwner),
      lock: await Allow.lockOf(scopedEnv),
      // pages of the owner's own; nobody else's answer has the field
      ...(Console.mayWatch(who, isOwner) ? { pages: [{ label: 'Console', path: 'console', words: 'console log logs requests debug commands server status' }] } : {}),
      calendar: true, // exam days and reviews as a calendar link (cloud/calendar.mjs)
      // Drive sync with no tab open: set up on this server, and connected for this user
      driveOffline: DriveToken.offlineReady(env),
      driveConnected: DriveToken.offlineReady(env) && (await DriveToken.hasStoredToken(scopedEnv)),
    })
    // each app load moves the cookie's end 60 days on, as the record's
    if (who.via === 'session') res.headers.set('set-cookie', Session.cookieHeader(who.sid, { secure: https }))
    return res
  }

  // Each of the owner's requests is recorded for their console, which only they can open: for anybody else its addresses
  // go on below and end as every address that does not exist
  const later = ctx?.waitUntil ? (p) => ctx.waitUntil(p) : undefined
  if (Console.mayWatch(who, isOwner)) {
    const run = (req, at) => Console.watched(req, at, { env: scopedEnv, later }, (watch) => personRoute(at, req, { ...scopedEnv, watch }, ctx, mv))
    if (!Console.isConsolePath(path)) return run(request, path)
    const res = await Console.consoleRoute(path, request, consoleDeps(scopedEnv, { who, later, run: (req) => run(req, plainPath(new URL(req.url).pathname)) })).catch((e) => json({ error: String(e?.message || e) }, 500))
    if (res) return res
  }
  return personRoute(path, request, scopedEnv, ctx, mv)
}

// what the owner's console may ask the Worker (cloud/console.mjs)
const consoleDeps = (env, { who, later, run }) => ({
  env, later, run,
  build: () => buildOf(env).catch(() => null),
  container: async () => {
    const res = await compute(env).fetch(new Request('https://desq.compute/math.svg?latex=x'))
    await res.body?.cancel()
    if (!res.ok) throw new Error(`status ${res.status}`)
  },
  claude: (kind) => ({ apiKey: ['Desq AI', 'another way'].includes(kind) ? tutorKey(env) : env.ANTHROPIC_API_KEY || (env.DEV_ANTHROPIC_URL ? 'dev' : ''), baseUrl: env.DEV_ANTHROPIC_URL }),
  async notebook() {
    const [tasks, sets, sync] = await Promise.all([listTasks(env, { later }), listSets(env, later), env.DATA.get('meta/drive-sync.json').then((o) => o?.json()).catch(() => null)])
    const day = new Date().toISOString().slice(0, 10)
    return {
      Account: { 'signed in as': who.shown || who.email, with: who.by || 'google', 'this request came by': who.via, notebook: 'the owner\'s' },
      Notebook: { tasks: tasks.length, sets: sets.length, 'changed today': tasks.filter((t) => String(t.updated || t.updatedAt || '').startsWith(day)).length },
      'Google Drive': { 'connected for sync with no tab open': (await DriveToken.hasStoredToken(env)) ? 'yes' : 'no', 'last sync': sync?.lastSync || 'never', 'last sync by': sync?.lastPassBy || '-', 'last error': sync?.serverError?.message || 'none' },
    }
  },
  accounts: () => Allow.accounts(env, (email) => prefixFor(email, env)),
  setAccount: (asked) => Allow.change(env, (email) => prefixFor(email, env), asked, ownerEmails(env)),
  lock: (asked) => Allow.lockOfAll(env, asked),
  // counts only: what others write is not for the console
  async people() {
    const root = env.ROOT_DATA
    const day = new Date().toISOString().slice(0, 10)
    let notebooks = 0
    let cursor
    do {
      const page = await root.list({ prefix: 'u/', delimiter: '/', cursor })
      notebooks += (page.delimitedPrefixes || []).length
      cursor = page.truncated ? page.cursor : undefined
    } while (cursor)
    const kinds = Object.keys(Allow.KINDS).filter((k) => Allow.KINDS[k].total)
    const used = await Promise.all(kinds.map((k) => countUnder(root, `${USED}guests/${k}/${day}/`, 1000)))
    return { 'notebooks besides yours': notebooks, ...Object.fromEntries(kinds.map((k, i) => [`${k} today (UTC), all others together`, used[i]])) }
  },
})

// the notebook's routes, for whoever is signed in
async function personRoute(path, request, scopedEnv, ctx, mv) {
  const { isOwner, userPrefix: prefix } = scopedEnv
  const env = { ...scopedEnv, DATA: scopedEnv.ROOT_DATA }
  try {
    if (!['GET', 'HEAD'].includes(request.method)) {
      // far more than a person or their Drive sync writes; without it one free account could write without end
      if (!isOwner && !(await underWriteLimit(env, prefix))) return json({ error: TOO_MANY }, 429)
      request = await limitedBody(request, path === '/api/import' ? IMPORT_BODY_MAX : BODY_MAX)
    }
    if (path === '/api/account') {
      return await Account.accountApi(request, scopedEnv, { needsPass: () => newAccountNeedsPass(scopedEnv, request), address: (await sha256hex('desq-new-account:' + clientKey(request))).slice(0, 24) })
    }
    // signed in, but the notebook is not made yet (cloud/account.mjs): there is nothing to read, and nothing is stored
    if (!(await Account.hasNotebook(scopedEnv))) return json(Account.NO_ACCOUNT, 403)
    // blocked in the owner's console: their notebook can be read, and nothing else (waking Lean costs money too)
    if (!isOwner && (!['GET', 'HEAD'].includes(request.method) || path === '/api/lean/status') && (await Allow.isBlocked(scopedEnv))) return json(Allow.BLOCKED, 403)
    if (path === '/api/connector' || path.startsWith('/api/connector/')) return await Connector.connectorApi(path, request, env, mv.origin, prefix)
    if (path === '/api/calendar' || path.startsWith('/api/calendar/')) return await Calendar.calendarApi(path, request, scopedEnv, mv.origin)
    if (path === '/api/exam-days' || path.startsWith('/api/exam-days/')) return await Calendar.examDaysApi(path, request, scopedEnv)
    const res = await handleData(path, request, scopedEnv, ctx)
    if (res) return res
  } catch (e) {
    return json({ error: String(e.message || e) }, e instanceof LimitError || e instanceof TooLarge ? e.status : 500)
  }
  return json({ error: 'not found' }, 404)
}
