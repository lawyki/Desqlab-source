// The Desq connector: an MCP server at /mcp that Claude and ChatGPT can be connected to (docs/cloud.md, "The connector").
// This file is the way in: who may connect, the Allow page and the access keys. The tools are in connect-tools.mjs.
//
// - An AI app opens /oauth/authorize; the person signs in to Desq as always, sees which app asks and what it may do,
//   and presses Allow. The app then gets a key for an hour and a renewal key; a connection unused for 60 days ends.
// - Keys, connections and Allow pages in progress are in the KV namespace OAUTH_KV (keys only as hashes).
// - Only apps in CLIENTS can ask. Each is known by the address of a file on its maker's own site (a Client ID Metadata
//   Document), which says where the answer may be sent; there is no open registration.
// - A connection belongs to one account. The account is in the key, never in what the AI app sends.
//
// CONNECTOR (Worker variable): unset, only the owner can connect; "all", everyone who signs in; "off", nobody.
import { OAuthAuthorizationServer, OAuthResourceServer, AuthorizationError, CimdFetchError } from '@cloudflare/workers-oauth-provider'
import { serveMcp } from './connect-tools.mjs'
import { crossSiteWrite } from './guard.mjs'
import * as Microsoft from './microsoft.mjs'
import { USED, takeOne } from './housekeeping.mjs'

const CHATGPT = 'https://chatgpt.com/oauth/client.json'
const CLIENTS = new Set([
  'https://claude.ai/oauth/mcp-oauth-client-metadata', // claude.ai, the desktop app and the phone apps
  'https://claude.ai/oauth/claude-code-client-metadata', // Claude Code, which answers on this computer (localhost)
  CHATGPT, // ChatGPT uses this one address because the answers here name their issuer (RFC 9207)
])
export const READ = 'notebook.read'
export const ADD = 'tasks.add'
const CALLS_PER_DAY = 1000
const ADDS_PER_DAY = 200
const DAY_S = 24 * 3600
const IDLE_S = 60 * DAY_S

export const configured = (env) => Boolean(env.OAUTH_KV) && env.CONNECTOR !== 'off'
export const openFor = (env, isOwner) => configured(env) && (isOwner || env.CONNECTOR === 'all')

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
// DEV_CONNECT_CLIENT (local tests only): one more client, stored in the local KV
const clientAllowed = (env, id) => CLIENTS.has(id) || Boolean(env.DEV_CONNECT_CLIENT && id === env.DEV_CONNECT_CLIENT)
// Which app a token request is from. An app that signs its requests (ChatGPT) may leave client_id out: then it is the
// issuer in the signed part, read here only to look the app up. The library checks the signature.
function clientOf(form) {
  if (form.has('client_id')) return form.get('client_id')
  try {
    const part = form.get('client_assertion').split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    return JSON.parse(atob(part)).iss
  } catch {
    return null
  }
}
// the account in the store's own names: no address, and ":" is not allowed in them
const userIdOf = (prefix) => (prefix === '' ? 'owner' : prefix.replace(/\W+/g, '-').replace(/-$/, ''))

const servers = new Map()
function authServer(origin) {
  if (!servers.has(origin)) {
    servers.set(
      origin,
      new OAuthAuthorizationServer({
        issuer: origin,
        authorizeEndpoint: '/oauth/authorize',
        tokenEndpoint: '/oauth/token',
        resources: [origin + '/mcp'],
        scopesSupported: [READ, ADD, 'offline_access'],
        accessTokenTTL: 3600,
        refreshTokenTTL: IDLE_S,
        refreshTokenIdleTTL: IDLE_S,
        clientIdMetadataDocumentEnabled: true,
        clientIdMetadataDocumentFallback: { eligible: (id) => CLIENTS.has(id) },
      }),
    )
  }
  return servers.get(origin)
}

// ---------------------------------------------------------------- the routes
export const isConnectorPath = (path) => path === '/mcp' || path === '/oauth/authorize' || path === '/oauth/token' || path.startsWith('/.well-known/oauth-')

// app: what the Worker lends: { origin, identify(), prefixFor(email), hasNotebook(prefix), notebook(prefix) -> { fetch(method, path, body), data },
// underRateLimit(weight, key) }
export async function connectorRoute(path, request, env, ctx, app) {
  if (!configured(env)) return new Response('Not found', { status: 404 })
  const url = new URL(request.url)
  // the address is part of every key, so there is exactly one
  if (url.origin !== app.origin) return json({ error: `The connector is at ${app.origin}/mcp` }, 404)
  if (path === '/oauth/authorize') return allowPage(request, env, app)
  if (path === '/mcp' || path.startsWith('/.well-known/oauth-protected-resource')) return resourceServer(request, env, ctx, app)
  if (path === '/oauth/token' && request.method === 'POST') {
    if (!(await app.underRateLimit(1))) return json({ error: 'temporarily_unavailable', error_description: 'Too many requests at once. Wait a minute.' }, 429)
    // the library would fetch the file of any client that is named: only the known ones get that far
    const text = await request.clone().text()
    if (text.length > 20000 || !clientAllowed(env, clientOf(new URLSearchParams(text)))) return json({ error: 'invalid_client', error_description: 'This app is not one Desq knows.' }, 401)
  }
  return authServer(app.origin).fetch(request, env, ctx)
}

function resourceServer(request, env, ctx, app) {
  const auth = authServer(app.origin)
  return new OAuthResourceServer({
    resourceMetadata: { resource: app.origin + '/mcp', authorization_servers: [app.origin], resource_name: 'Desq' },
    requiredScopes: [READ, ADD],
    validateToken: () => (resource, token) => auth.validateToken(resource, token, env),
    handler: { fetch: (req, e, c) => mcp(req, env, c, app) },
  }).fetch(request, env, ctx)
}

async function mcp(request, env, ctx, app) {
  if (new URL(request.url).pathname !== '/mcp') return new Response('Not found', { status: 404 })
  const { userId, scope } = ctx.auth
  const email = String(ctx.props?.email || '')
  const prefix = await app.prefixFor(email)
  // the key names its account twice; both have to agree, and the connector has to be open for it now
  if (!email || userIdOf(prefix) !== userId || !openFor(env, prefix === '') || !scope.includes(READ)) return json({ error: 'This connection is no longer open. Connect Desq again.' }, 403)
  if (!(await app.underRateLimit(1, 'mcp:' + userId))) return json({ error: 'Too many requests at once. Wait a minute and try again.' }, 429)
  const book = app.notebook(prefix)
  const today = `${USED}connector/${new Date().toISOString().slice(0, 10)}/`
  if (request.method === 'POST' && !(await takeOne(book.data, today + 'calls/', CALLS_PER_DAY)).ok) return json({ error: 'The limit of requests for today is reached. It opens again tomorrow (UTC).' }, 429)
  const get = (p) => book.fetch('GET', p)
  return serveMcp(request, {
    origin: app.origin,
    canAdd: scope.includes(ADD),
    list: () => get('/api/tasks'),
    sets: () => get('/api/sets'),
    search: () => get('/api/search-index'),
    progress: () => get('/api/progress-data'),
    task: (id) => get('/api/tasks/' + id),
    // new things only: both routes give a new id every time
    addTask: (body) => book.fetch('POST', '/api/tasks', body),
    addSet: (body) => book.fetch('POST', '/api/sets', body),
    takeAdd: async () => (await takeOne(book.data, today + 'adds/', ADDS_PER_DAY)).ok,
  })
}

// ---------------------------------------------------------------- the Allow page
// The page may send its form here and, after Allow, on to the app that asked; scripts are Desq's own and Google's
// sign-in, nothing inline.
const pageCsp = (to) =>
  [
    "default-src 'none'",
    "script-src 'self' https://accounts.google.com/gsi/client",
    "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self' https://accounts.google.com/gsi/",
    'frame-src https://accounts.google.com/gsi/',
    `form-action 'self'${to ? ' ' + to : ''}`,
    "frame-ancestors 'none'",
    "base-uri 'none'",
  ].join('; ')

export function page(title, body, { status = 200, headers = new Headers(), to = '' } = {}) {
  headers.set('content-type', 'text/html; charset=utf-8')
  headers.set('cache-control', 'no-store')
  headers.set('content-security-policy', pageCsp(to))
  // Google's sign-in needs the page's origin; the address with the app's request in it goes nowhere
  headers.set('referrer-policy', 'strict-origin')
  return new Response(
    `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${esc(title)}</title>
  <meta name="robots" content="noindex" />
  <meta name="color-scheme" content="light dark" />
  <link rel="icon" href="/favicon.svg?v=8" type="image/svg+xml" />
  <link rel="stylesheet" href="/public-pages.css" />
  <link rel="stylesheet" href="/allow.css" />
  <link rel="stylesheet" href="/corners.css" />
  <link rel="stylesheet" href="/wordmark.css" />
  <script type="module" src="/allow.js"></script>
</head>
<body>
<main class="allow">
  <a class="allow-brand wm" href="/" translate="no">Desq<i>lab</i></a>
${body}
</main>
</body>
</html>`,
    { status, headers },
  )
}
const message = (title, text, status) => page(title, `  <h1>${esc(title)}</h1>\n  <p>${esc(text)}</p>\n  <p><a class="btn" href="/connections">Open Desq</a></p>`, { status })

// signed in, but no notebook made yet (cloud/account.mjs)
const NO_NOTEBOOK = ['Create your notebook first', 'This account has no notebook yet. Open Desq, create it there, and start again from the app you want to connect.', 403]

async function allowPage(request, env, app) {
  if (request.method !== 'GET' && request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: { allow: 'GET, POST' } })
  if (!(await app.underRateLimit(4))) return message('One moment', 'Too many requests at once. Wait a minute and try again.', 429)
  if (request.method === 'POST' && crossSiteWrite(request)) return message('Nothing was connected', 'This request came from another site.', 403)
  const oauth = authServer(app.origin).getOAuthApi(env)
  try {
    const who = await app.identify()
    const prefix = who ? await app.prefixFor(who.email) : null
    if (request.method === 'POST') return await decide(request, env, oauth, who, prefix, app)

    if (!clientAllowed(env, new URL(request.url).searchParams.get('client_id'))) return message('Desq does not know this app', 'Only Claude and ChatGPT can be connected to Desq for now. Nothing was connected.', 400)
    const asked = await oauth.parseAuthRequest(request)
    if (!who) {
      return page(
        'Sign in to Desq',
        `  <h1>Sign in to Desq</h1>
  <p>Sign in to the notebook you want to connect. You choose what to allow on the next page.</p>
  <div id="google" data-client="${esc(env.GOOGLE_CLIENT_ID || '')}"></div>
${Microsoft.configured(env) ? `  <p><a class="btn" id="microsoft" href="${esc(Microsoft.signInPath(new URL(request.url).pathname + new URL(request.url).search))}">Sign in with Microsoft</a></p>\n` : ''}  <p id="problem" class="allow-problem" role="alert"></p>`,
      )
    }
    if (!openFor(env, prefix === '')) return message('Not open for this account yet', 'Connecting AI apps to Desq is being tried out first. Nothing was connected.', 403)
    if (!(await app.hasNotebook(prefix))) return message(...NO_NOTEBOOK)
    const d = await oauth.describeConsent(asked)
    const begun = await oauth.beginConsent(asked)
    const target = new URL(d.redirectUri)
    // an app that names no permissions is offered both
    const wantsAdd = !d.scope.length || d.scope.includes(ADD)
    return page(
      'Connect to Desq',
      `  <h1><span translate="no">${esc(d.clientName)}</span> <span>wants to use your Desq notebook</span></h1>
  <p class="muted"><span>Asked by</span> <strong translate="no">${esc(d.clientDomain || d.clientId)}</strong>. <span>The answer goes to</span> <strong translate="no">${esc(d.redirectHost)}</strong>.</p>
${d.redirectIsLoopback ? '  <p class="allow-warn">This connects a program on this computer. Go on only if you just started it yourself.</p>\n' : ''}  <form method="post" action="/oauth/authorize">
    <input type="hidden" name="handle" value="${esc(begun.handle)}" />
    <input type="hidden" name="account" value="${esc(who.email)}" />
    <ul class="allow-list">
      <li><span class="allow-tick" aria-hidden="true">✓</span><span><b>Read your notebook</b><small>Tasks, your answers, gradings, sets and progress. An exam stays closed until you submit it.</small></span></li>
${wantsAdd ? `      <li><label><input type="checkbox" name="add" value="1" checked /><span><b>Add new tasks and sets</b><small>It never changes or deletes what is already there.</small></span></label></li>\n` : ''}    </ul>
    <p class="muted allow-small">It cannot change your answers or scores. What it reads goes to the AI app you use and falls under that app's terms. You can disconnect it at any time under Connections.</p>
    <div class="allow-acts"><button class="btn primary" name="decision" value="allow">Allow</button><button class="btn" name="decision" value="deny">Cancel</button></div>
  </form>
  <p class="muted allow-small"><span>Signed in as</span> <strong translate="no">${esc(who.shown || who.email)}</strong>. <button type="button" class="allow-link" id="other">Use another account</button></p>`,
      { headers: begun.headers, to: target.origin },
    )
  } catch (e) {
    // back to the app only when the library has checked where that is
    if (e instanceof AuthorizationError && e.redirectTo) return new Response(null, { status: 302, headers: { location: e.redirectTo, 'cache-control': 'no-store' } })
    if (e instanceof AuthorizationError) return message('Nothing was connected', 'This page has run out or was already used. Start again from the app you want to connect.', 400)
    if (e instanceof CimdFetchError) return message('Nothing was connected', 'Desq could not check who made this app. Try again in a moment.', 502)
    throw e
  }
}

async function decide(request, env, oauth, who, prefix, app) {
  const form = await request.formData()
  const handle = String(form.get('handle') || '')
  if (form.get('decision') !== 'allow') {
    const no = await oauth.denyConsent(request, handle)
    return new Response(null, { status: 302, headers: no.headers })
  }
  // the account that presses Allow is the one the page named (another tab may have signed in as someone else)
  if (!who || who.email !== form.get('account')) return message('Nothing was connected', 'The account changed while this page was open. Start again from the app you want to connect.', 400)
  if (!openFor(env, prefix === '')) return message('Not open for this account yet', 'Connecting AI apps to Desq is being tried out first. Nothing was connected.', 403)
  if (!(await app.hasNotebook(prefix))) return message(...NO_NOTEBOOK)
  const yes = await oauth.approveConsent(request, handle, { scope: [READ, ...(form.get('add') === '1' ? [ADD] : [])] })
  const client = await oauth.lookupClient(yes.request.clientId)
  const { redirectTo } = await oauth.completeAuthorization({
    request: yes.request,
    userId: userIdOf(prefix),
    metadata: { name: String(client?.clientName || 'AI app').slice(0, 80) },
    scope: yes.request.scope,
    props: { email: who.email },
  })
  yes.headers.set('location', redirectTo)
  yes.headers.set('cache-control', 'no-store')
  return new Response(null, { status: 302, headers: yes.headers })
}

// ---------------------------------------------------------------- Connections in the app
// GET /api/connector: the address and the connected apps. DELETE /api/connector/<id>: disconnects one.
export async function connectorApi(path, request, env, origin, prefix) {
  if (!openFor(env, prefix === '')) return json({ open: false, connections: [] })
  const oauth = authServer(origin).getOAuthApi(env)
  const userId = userIdOf(prefix)
  if (path === '/api/connector' && request.method === 'GET') {
    const connections = []
    let cursor
    do {
      const { items, cursor: next } = await oauth.listUserGrants(userId, { cursor })
      connections.push(...items)
      cursor = next
    } while (cursor && connections.length < 1000)
    return json({
      open: true,
      url: origin + '/mcp',
      connections: connections
        // allowed, but the app never came to fetch its key: gone by itself in ten minutes
        .filter((g) => !g.expiresAt || g.expiresAt - g.createdAt > DAY_S)
        .sort((a, b) => b.createdAt - a.createdAt)
        .map((g) => ({ id: g.id, name: g.metadata?.name || 'AI app', chatgpt: g.clientId === CHATGPT, at: new Date(g.createdAt * 1000).toISOString(), canAdd: g.scope.includes(ADD) })),
    })
  }
  const m = path.match(/^\/api\/connector\/([A-Za-z0-9_-]{1,100})$/)
  if (m && request.method === 'DELETE') {
    await oauth.revokeGrant(m[1], userId)
    return json({ ok: true })
  }
  return json({ error: 'not found' }, 404)
}

// the nightly clean-up: keys and connections that have ended
export const cleanUpConnector = (env, origin) => (env.OAUTH_KV ? authServer(origin).purgeExpiredData(env) : Promise.resolve(null))
