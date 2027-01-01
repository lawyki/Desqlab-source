// Small request checks for the Worker (cloud/worker.js), kept apart so they can be tested on their own.

// Who a signed-out visitor is, for the limits: the IPv4 address, or the /64 of an IPv6 one (a home owns a whole /64).
export function clientKey(request) {
  const ip = String(request.headers.get('cf-connecting-ip') || 'unknown').trim().toLowerCase()
  if (!ip.includes(':') || ip.includes('.')) return ip
  const [head, tail] = ip.split('::')
  const h = head ? head.split(':') : []
  const t = tail ? tail.split(':') : []
  const groups = ip.includes('::') ? [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t] : h
  return groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '')).join(':') + '::/64'
}

// Requests sent by another site's page: server/crosssite.mjs, shared with the local server.
export { crossSiteWrite } from '../server/crosssite.mjs'

// How long a browser may keep a file without asking. Fonts and pictures: long. Pages, scripts and styles: always
// checked, except under /v/<build>/ (versioned), where the name changes with every deploy. other: the name is of another
// build than this Worker's (an old Worker asked for a new page's files while a deploy spreads), so nobody may keep it.
export function staticCacheControl(path, { versioned = false, other = false } = {}) {
  if (versioned && other) return 'no-store'
  if (versioned && /\.(js|mjs|css|woff2?|ttf|otf|eot|png|svg|gif)$/i.test(path) && path !== '/math.svg') return 'public, max-age=31536000, immutable'
  if (/\.(woff2?|ttf|otf|eot)$/i.test(path)) return 'public, max-age=2592000'
  if (/\.(png|ico|svg|jpe?g|gif|webp)$/i.test(path) && path !== '/math.svg') return 'public, max-age=604800'
  return null
}

// The most one grading paid by the owner may send to Claude (text and pictures), far above any real task (about 40 pages).
// Each grading is read by two graders and sometimes a third, so what one costs counts three times.
// Returns an error message or null.
export const GRADE_MAX_CHARS = 100000
export const GRADE_MAX_IMAGES = 12
export function gradeTooLarge({ task, items, promptItems, parts } = {}) {
  let chars = 0
  let images = 0
  const text = (v) => (chars += typeof v === 'string' ? v.length : v == null ? 0 : String(v).length)
  const list = (l) => {
    for (const it of Array.isArray(l) ? l : []) {
      if (it?.kind === 'image') images++
      else {
        text(it?.value)
        for (const t of Array.isArray(it?.cas) ? it.cas : []) text(t) // what the calculator filled in goes with it
        if (it?.kind === 'figure' && it.png) images++ // a figure goes with its picture
      }
    }
  }
  const check = (c) => {
    for (const r of Array.isArray(c?.results) ? c.results : []) {
      text(r?.latex)
      text(r?.message)
    }
  }
  for (const k of ['title', 'subject', 'source', 'guidelines', 'leanSummary']) text(task?.[k])
  check(task?.lastCheck)
  list(items)
  list(promptItems)
  for (const p of Array.isArray(parts) ? parts : []) {
    text(p?.label)
    text(p?.leanSummary)
    check(p?.lastCheck)
    list(p?.items)
    list(p?.promptItems)
  }
  if (chars > GRADE_MAX_CHARS) return 'This task and its answer are too long to grade in one go. Shorten the answer or the marking guidelines, or split the task.'
  if (images > GRADE_MAX_IMAGES) return `A grading can read at most ${GRADE_MAX_IMAGES} pictures. Remove some pictures and grade again.`
  return null
}

// Settings for the browser tests: everybody is the owner, Claude and Google are stand-ins. Left on a live Worker they
// would open the owner's notebook, so they only work on this computer, with stand-ins on this computer.
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/
const localUrl = (v) => {
  try {
    return LOCAL.test(new URL(v).hostname)
  } catch {
    return false
  }
}
export function withoutTestSettings(env, hostname = null) {
  const local = hostname === null || LOCAL.test(hostname)
  const stray = Object.keys(env).filter((k) => (/^DEV_/.test(k) ? !local || (/_URL$/.test(k) && !localUrl(env[k])) : ['ALLOW_PUBLIC', 'GRADER_MOCK', 'TURNSTILE_TEST'].includes(k) && !local))
  if (!stray.length) return env
  const out = { ...env }
  for (const k of stray) delete out[k]
  return out
}

// The path of a request in its one plain spelling: %61 is a, // is /. null for one that hides a slash or cannot be read.
// The static-assets layer canonicalises the path again (it decodes percent-escapes and resolves "." and ".."), so the
// folder guards below, which run on the spelling returned here, must see that same final form. A path that is still
// percent-encoded, or still a "." or ".." segment, after this one decoding has no single spelling here and is refused.
export function plainPath(path) {
  if (/%2f|%5c|%00/i.test(path)) return null
  let out
  try {
    out = decodeURIComponent(path).replace(/[\\/]+/g, '/')
  } catch {
    return null
  }
  if (out.includes('%')) return null
  if (out.split('/').some((seg) => seg === '.' || seg === '..')) return null
  return out
}

// A request whose body is at most `max` bytes, or TooLarge. One that says how long it is, is believed only to refuse
// it early; one that does not say is read only until it is too long.
export class TooLarge extends Error {
  status = 413
  constructor() {
    super('That is too much to send at once.')
  }
}
export async function limitedBody(request, max) {
  const says = request.headers.get('content-length')
  if (says && Number(says) > max) throw new TooLarge()
  if (says || !request.body) return request // the network layer delivers no more than the length it announced
  const chunks = []
  let size = 0
  for await (const c of request.body) {
    size += c.byteLength
    if (size > max) throw new TooLarge()
    chunks.push(c)
  }
  const bytes = new Uint8Array(size)
  let at = 0
  for (const c of chunks) {
    bytes.set(c, at)
    at += c.byteLength
  }
  const headers = new Headers(request.headers)
  headers.set('content-length', String(size)) // known now, and asked for by the storage limit
  return new Request(request.url, { method: request.method, headers, body: bytes })
}
