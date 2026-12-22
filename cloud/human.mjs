// A check that a signed-out visitor is a person, before the Worker spends the owner's Claude key on them
// (Cloudflare Turnstile). The site stays open to everyone: a person sees nothing or one click, a script that
// calls /api/public/grade straight away is turned back.
//
// - on only when both TURNSTILE_SITE_KEY (a variable, public) and TURNSTILE_SECRET (a secret) are set
// - the page asks Turnstile for a token (public/human.js) and sends it to POST /api/public/human
// - the Worker checks it with Cloudflare (siteverify: success, our action, our host, fresh) and answers with a pass:
//   the desq_human cookie, HttpOnly, PASS_MS long, signed with HMAC-SHA256 and tied to the visitor's address
//   (cloud/guard.mjs clientKey), so one solved check does not serve a crowd of addresses
// - the requests that cost the owner money (a grading, a typeset, anything that wakes Lean) need the pass; the step
//   check, compiling the visitor's own LaTeX and everything else stay as they are
// - signed-in guests need it too for their Claude uses (cloud/worker.js guestNeedsPass): Google accounts are easy
//   to make in bulk. The owner never needs it, nor do the server's own Drive passes

export const COOKIE = 'desq_human'
export const ACTION = 'desq-visitor'
export const PASS_MS = 6 * 3600 * 1000
const MAX_TOKEN_AGE_MS = 5 * 60 * 1000
const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

export const enabled = (env) => Boolean(env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET)

const enc = new TextEncoder()
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

async function hmacKey(env) {
  // a key of its own, derived from the Turnstile secret (never the secret itself)
  const seed = await crypto.subtle.digest('SHA-256', enc.encode('desq-human-pass-v1:' + env.TURNSTILE_SECRET))
  return crypto.subtle.importKey('raw', seed, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
}
async function sign(env, expires, who) {
  return b64url(await crypto.subtle.sign('HMAC', await hmacKey(env), enc.encode(`${expires}.${who}`)))
}
function same(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false
  let d = 0
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return d === 0
}

// the cookie value of a new pass for this address
export async function makePass(env, who, now = Date.now()) {
  const expires = now + PASS_MS
  return `${expires}.${await sign(env, expires, who)}`
}

// true when the request carries a live pass made for this address
export async function hasPass(env, request, who, now = Date.now()) {
  const m = (request.headers.get('cookie') || '').match(/(?:^|;\s*)desq_human=(\d{10,16})\.([A-Za-z0-9_-]{43})(?:;|$)/)
  if (!m) return false
  const expires = Number(m[1])
  if (!(expires > now) || expires > now + PASS_MS + 60000) return false
  return same(m[2], await sign(env, expires, who))
}

export function cookieHeader(value, { secure = true } = {}) {
  const flags = `Path=/; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`
  return value ? `${COOKIE}=${value}; Max-Age=${Math.floor(PASS_MS / 1000)}; ${flags}` : `${COOKIE}=; Max-Age=0; ${flags}`
}

// Asks Cloudflare whether the token is good for this site. Returns { ok, why }.
export async function verifyToken(env, token, { ip, host, now = Date.now(), fetchImpl = fetch } = {}) {
  if (typeof token !== 'string' || !token || token.length > 2048) return { ok: false, why: 'no-token' }
  let data
  try {
    const res = await fetchImpl(VERIFY_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ secret: env.TURNSTILE_SECRET, response: token, ...(ip && ip !== 'unknown' ? { remoteip: ip } : {}), idempotency_key: crypto.randomUUID() }),
    })
    data = await res.json()
  } catch {
    return { ok: false, why: 'unreachable' }
  }
  if (!data?.success) return { ok: false, why: (data?.['error-codes'] || []).join(',') || 'failed' }
  // (Cloudflare's test keys answer without an action)
  if (data.action !== ACTION && !(env.TURNSTILE_TEST && !data.action)) return { ok: false, why: 'action' }
  // the test keys answer with "example.com"; a real widget answers with the host it ran on
  if (host && data.hostname && data.hostname !== host && data.hostname !== 'example.com') return { ok: false, why: 'hostname' }
  if (data.hostname === 'example.com' && !env.TURNSTILE_TEST) return { ok: false, why: 'hostname' }
  const at = Date.parse(data.challenge_ts || '')
  if (Number.isFinite(at) && now - at > MAX_TOKEN_AGE_MS) return { ok: false, why: 'stale' }
  return { ok: true }
}

// the requests of a signed-out visitor that spend the owner's Claude key or wake the Lean checker (a large machine that
// is paid for by the minute; asking for its status wakes it)
export function needsPass(path, body) {
  return path === '/api/public/grade' || path === '/api/public/typeset' || (path === '/api/public/lean' && ['statement', 'run', 'status'].includes(body?.action))
}
