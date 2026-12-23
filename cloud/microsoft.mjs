// "Sign in with Microsoft", for school, work and personal accounts (docs/cloud.md, "Microsoft sign-in"). It is on when
// the Worker variable MICROSOFT_CLIENT_ID is set (the app's id in Microsoft Entra; public by nature, no secret needed).
//
// - GET /signin/microsoft?back=/path    sends the browser to Microsoft, with a cookie that names this one attempt
// - POST /signin/microsoft/done         Microsoft sends the browser back here with an ID token; it becomes the Worker's
//                                       own session (cloud/session.mjs), as a Google sign-in does
// - GET /signin/microsoft/school        for a school's IT: allows Desq for everyone in the school at once
//
// Who somebody is: the directory (tid) and the person in it (oid), the two ids Microsoft says never change or move to
// another person. NEVER the address. Whoever runs a directory can write any address into it, the owner's too, so an
// address from Microsoft is only shown, and a Microsoft account never opens the notebook of a Google account.
//
// Desq asks for `openid profile` only: no mail, no files, nothing in Teams, and Microsoft gives no key to any of them.

const AUTHORITY = 'https://login.microsoftonline.com'
const SCOPE = 'openid profile'
const PATH = '/signin/microsoft'
const GUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const TEN_MINUTES = 600

export const configured = (env) => Boolean(env.MICROSOFT_CLIENT_ID)
export const isMicrosoftPath = (path) => path === PATH || path.startsWith(PATH + '/')
export const signInPath = (back) => `${PATH}?back=${encodeURIComponent(back)}`

// DEV_MICROSOFT_URL (local tests only): the mock that stands in for login.microsoftonline.com
const authority = (env) => env.DEV_MICROSOFT_URL || AUTHORITY

const random = () => [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('')

// The attempt's cookie. Microsoft's answer is a POST from its own page, and only a SameSite=None cookie comes along
// with that. It opens nothing: it only proves that the answer belongs to an attempt this browser began.
const cookieName = (https) => (https ? '__Host-desq_ms' : 'desq_ms')
const attemptCookie = (value, https) => `${cookieName(https)}=${value}; Max-Age=${value ? TEN_MINUTES : 0}; Path=/; HttpOnly; Secure; SameSite=None`
function readAttempt(request, https) {
  const m = (request.headers.get('cookie') || '').match(new RegExp(`(?:^|;\\s*)${cookieName(https)}=([0-9a-f]{64})\\.([0-9a-f]{64})\\.([^;]*)`))
  return m ? { state: m[1], nonce: m[2], back: m[3] } : null
}

// where to go after the sign-in: a place on this site, or the start page
export function safeBack(back, origin) {
  try {
    if (typeof back !== 'string' || !back.startsWith('/') || back.length > 2500) return '/'
    const u = new URL(back, origin)
    return u.origin === origin && !isMicrosoftPath(u.pathname) && !u.pathname.startsWith('//') ? u.pathname + u.search : '/'
  } catch {
    return '/'
  }
}

// The account in an ID token's payload, or null. The signature, the end time and the key are checked by the caller.
export function accountOf(p) {
  const tid = String(p?.tid || '').toLowerCase()
  const oid = String(p?.oid || '').toLowerCase()
  if (!GUID.test(tid) || !GUID.test(oid)) return null
  return { account: `ms:${tid}:${oid}`, shown: String(p.preferred_username || p.name || 'Microsoft account').slice(0, 120) }
}
export const claimsHold = (p, { clientId, nonce }) => p.aud === clientId && p.ver === '2.0' && typeof p.nonce === 'string' && p.nonce === nonce && p.iss === `${AUTHORITY}/${p.tid}/v2.0`
// Microsoft says for each key whose tokens it may sign: every directory's, or one directory's only
export const keyHolds = (jwk, p) => typeof jwk.issuer === 'string' && jwk.issuer.replace(/\{tenantid\}/i, p.tid) === p.iss

// app: what the Worker lends: { origin, verify(token, keysUrl, claims, key), startSession({ account, shown, by }) -> cookie,
// page(title, html, status) }
export async function microsoftRoute(path, request, env, app) {
  if (!configured(env)) return new Response('Not found', { status: 404 })
  const url = new URL(request.url)
  // one address: it is the one Microsoft knows, and the cookie has to be there when the answer comes
  if (url.origin !== app.origin) return request.method === 'GET' ? Response.redirect(app.origin + path + url.search, 302) : new Response('Not found', { status: 404 })
  const https = url.protocol === 'https:'
  const done = app.origin + PATH + '/done'
  const go = (location, cookie) => new Response(null, { status: 303, headers: { location, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', ...(cookie ? { 'set-cookie': cookie } : {}) } })

  if (path === PATH && request.method === 'GET') {
    const state = random()
    const nonce = random()
    const q = new URLSearchParams({
      client_id: env.MICROSOFT_CLIENT_ID,
      response_type: 'id_token',
      response_mode: 'form_post',
      redirect_uri: done,
      scope: SCOPE,
      state,
      nonce,
      prompt: 'select_account', // a school's shared computer: never the last pupil's account without asking
    })
    const back = encodeURIComponent(safeBack(url.searchParams.get('back'), app.origin))
    return go(`${authority(env)}/common/oauth2/v2.0/authorize?${q}`, attemptCookie(`${state}.${nonce}.${back}`, https))
  }

  if (path === PATH + '/school' && request.method === 'GET') {
    const q = new URLSearchParams({ client_id: env.MICROSOFT_CLIENT_ID, scope: SCOPE, redirect_uri: done, state: 'school' })
    return go(`${authority(env)}/organizations/v2.0/adminconsent?${q}`)
  }

  if (path !== PATH + '/done') return new Response('Not found', { status: 404 })
  const tell = (title, text, { status = 400, again = null, school = false } = {}) => {
    const res = app.page(
      title,
      `  <h1>${title}</h1>\n  <p>${text}</p>\n${school ? `  <p class="muted allow-small"><span>If your school has to approve Desq first, send this address to its IT support:</span> <strong translate="no">${app.origin}${PATH}/school</strong></p>\n` : ''}  <div class="allow-acts">${again ? `<a class="btn primary" href="${signInPath(again).replace(/&/g, '&amp;').replace(/"/g, '&quot;')}">Try again</a>` : ''}<a class="btn" href="/">Open Desq</a></div>`,
      status,
    )
    res.headers.append('set-cookie', attemptCookie('', https))
    return res
  }

  // back from the school's page. The address could be written by anyone, so nothing is believed or stored: it only
  // thanks the one who reads it, and Microsoft keeps the approval
  if (request.method === 'GET') {
    if (url.searchParams.get('admin_consent') !== 'True') return go('/')
    if (url.searchParams.get('error')) return tell('Nothing was approved', 'Microsoft did not record an approval. Only an administrator of the school can give it.')
    return tell('Thank you', 'If you approved Desq for your school, everyone there can now sign in with their school account.', { status: 200 })
  }
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: { allow: 'GET, POST' } })

  if (Number(request.headers.get('content-length') || 0) > 100_000) return tell('The sign-in did not go through', 'Microsoft sent an answer that Desq could not read.')
  const form = await request.formData().catch(() => new FormData())
  const attempt = readAttempt(request, https)
  let back = '/'
  try {
    back = safeBack(decodeURIComponent(attempt?.back || '/'), app.origin)
  } catch {}
  // an answer nobody here asked for: another tab began again, ten minutes went by, or somebody else's sign-in was sent
  if (!attempt || form.get('state') !== attempt.state) return tell('The sign-in did not go through', 'It took too long or was started again in another tab.', { again: back })
  if (form.get('error')) {
    console.log('microsoft sign-in stopped', String(form.get('error')).slice(0, 60), (String(form.get('error_description') || '').match(/AADSTS\d+/) || [''])[0])
    return tell('You are not signed in', 'The sign-in was stopped at Microsoft.', { again: back, school: true })
  }
  const p = await app.verify(String(form.get('id_token') || ''), `${authority(env)}/common/discovery/v2.0/keys`, (x) => claimsHold(x, { clientId: env.MICROSOFT_CLIENT_ID, nonce: attempt.nonce }), keyHolds)
  const who = accountOf(p)
  if (!who) return tell('The sign-in did not go through', 'Desq could not check Microsoft’s answer.', { again: back })
  const res = go(back, await app.startSession({ ...who, by: 'microsoft' }))
  res.headers.append('set-cookie', attemptCookie('', https))
  return res
}
