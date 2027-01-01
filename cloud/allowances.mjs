// What a guest may use in a day, and what the owner set for one account in the console: other limits, or a block.
// sys/accounts/<code>.json { limits: { tutor: 300 }, blocked: true, at }, where <code> is the name of the account's part of the bucket
// (u/<code>/), so no address is kept. `lock` is the share of the points that opens the full grading (public/ways.js): of
// everyone in everyone.json, of the owner's own notebook in owner.json, and an account's own comes first. It is read anew for each use, so a change counts at once.
import { USED, takeShared } from './housekeeping.mjs'
import { LOCK, lockAt } from '../public/ways.js'

const FOLDER = 'sys/accounts/'
const CODE = /^[0-9a-f]{24}$/
export const MOST = 1000 // places a day that takeOne can count
// per: for each guest a day (GUEST_<KIND>_PER_DAY), total: for all of them together (GUEST_<KIND>_TOTAL_PER_DAY)
export const KINDS = {
  tutor: { per: 30, total: 300, said: 'chat' }, grades: { per: 10, total: 600, said: 'gradings' }, typesets: { per: 10, total: 300, said: 'typesets' }, imports: { per: 5, total: 100, said: 'imports' },
  topics: { per: 5, total: 100, said: 'topics' }, ways: { per: 10, total: 100, said: 'ways' }, guides: { per: 30, total: 300, said: 'guides' }, dictations: { per: 200, total: 2000, said: 'dictations' }, pictures: { per: 1000, total: 0, said: 'pictures' },
}
export const BLOCKED = { error: 'This account is blocked. You can still read your notebook. If this is a mistake, write to contact@desqlab.com.', code: 'blocked' }

export class LimitError extends Error {
  status = 429
}
const codeOf = (prefix) => /^u\/([0-9a-f]{24})\/$/.exec(prefix || '')?.[1]
const usual = (env, kind) => Number(env[`GUEST_${kind.toUpperCase()}_PER_DAY`] || KINDS[kind].per)

async function read(root, code) {
  const obj = await root.get(`${FOLDER}${code}.json`)
  return (obj && (await obj.json().catch(() => null))) || {}
}
// once for each request: env is the request's own. Storage that fails for a moment must not stop a save
export function ruleOf(env) {
  const code = codeOf(env.userPrefix)
  return code ? (env.accountRule ||= read(env.ROOT_DATA, code).catch(() => ({}))) : {}
}
const EVERYONE = 'everyone'
const OWNER = 'owner'
// for a visitor env has no isOwner and no part of the bucket: what holds for everyone
export async function lockOf(env, root = env.ROOT_DATA) {
  const [own, all] = await Promise.all([env.isOwner ? read(root, OWNER) : ruleOf(env), read(root, EVERYONE)]).catch(() => [{}, {}])
  return lockAt(own.lock ?? all.lock)
}
export const isBlocked = async (env) => !env.isOwner && (await ruleOf(env)).blocked === true
export async function dailyLimit(env, kind) {
  const own = env.isOwner ? null : (await ruleOf(env)).limits?.[kind]
  return Number.isInteger(own) ? own : usual(env, kind)
}

// false, or a function that gives the use back. An account with a limit of its own is not counted among all guests.
export async function underDailyLimit(env, kind) {
  if (env.isOwner) return async () => {}
  const rule = await ruleOf(env)
  if (rule.blocked) return false
  const day = new Date().toISOString().slice(0, 10)
  const own = Number.isInteger(rule.limits?.[kind])
  const total = own ? 0 : Number(env[`GUEST_${kind.toUpperCase()}_TOTAL_PER_DAY`] || KINDS[kind].total)
  const got = await takeShared(env.DATA, `${USED}${kind}/${day}/`, await dailyLimit(env, kind), env.ROOT_DATA, `${USED}guests/${kind}/${day}/`, total)
  if (got.full) throw new LimitError('Desq has reached today\'s limit for everyone who is signed in. It opens again tomorrow; step checks still work.')
  return got.ok && got.giveBack
}

// ---------------------------------------------------------------- the console's part (cloud/console.mjs, the owner only)
const keys = async (bucket, opts) => {
  const out = { objects: [], delimitedPrefixes: [] }
  let cursor
  do {
    const page = await bucket.list({ ...opts, cursor })
    out.objects.push(...page.objects)
    out.delimitedPrefixes.push(...(page.delimitedPrefixes || []))
    cursor = page.truncated ? page.cursor : undefined
  } while (cursor)
  return out
}
async function inTurns(list, f, n = 40) {
  const out = []
  for (let i = 0; i < list.length; i += n) out.push(...(await Promise.all(list.slice(i, i + n).map(f))))
  return out
}
// an address as the owner sees it: enough to know one's own by, not to write to somebody
export const masked = (address) => {
  const [, name, host] = /^(.*)@([^@]+)$/.exec(String(address || '')) || []
  return host ? `${name.slice(0, 2)}…@${host}` : address ? `${String(address).slice(0, 2)}…` : 'signed out'
}
// { code, address, by, seen } of each account; the address only from its live sign-ins, never sent as it is
async function people(root, prefixFor) {
  const all = new Map((await keys(root, { prefix: 'u/', delimiter: '/' })).delimitedPrefixes.map((p) => [codeOf(p), { code: codeOf(p), seen: 0 }]).filter(([c]) => c))
  const sessions = await inTurns((await keys(root, { prefix: 'sys/sessions/' })).objects, async (o) => (await root.get(o.key))?.json().catch(() => null))
  for (const s of sessions) {
    if (!s?.email || !(s.expires > Date.now())) continue
    const p = all.get(codeOf(await prefixFor(s.email)))
    if (p && (s.seen || 0) >= p.seen) Object.assign(p, { address: String(s.shown || s.email).toLowerCase(), by: s.by || 'google', seen: s.seen || 0 })
  }
  return [...all.values()].sort((a, b) => b.seen - a.seen)
}
const shownRow = (env, p, rule, used, all = {}) => ({
  lock: lockAt(rule.lock ?? all.lock), ownLock: Number.isInteger(rule.lock),
  code: p.code.slice(0, 8), who: masked(p.address), with: p.by || '', seen: p.seen ? new Date(p.seen).toISOString().slice(0, 10) : '', blocked: rule.blocked === true,
  ...(used ? { used } : {}), limits: Object.fromEntries(Object.keys(KINDS).map((k) => [KINDS[k].said, rule.limits?.[k] ?? usual(env, k)])), own: Object.keys(rule.limits || {}).map((k) => KINDS[k]?.said).filter(Boolean),
})
const SHOWN = 100
export async function accounts(env, prefixFor) {
  const root = env.ROOT_DATA
  const [all, everyone] = await Promise.all([people(root, prefixFor), read(root, EVERYONE)])
  const day = new Date().toISOString().slice(0, 10)
  const rows = await inTurns(all.slice(0, SHOWN), async (p) => {
    const [rule, uses] = await Promise.all([read(root, p.code), keys(root, { prefix: `u/${p.code}/${USED}` })])
    const used = {}
    for (const o of uses.objects) {
      const [kind, at] = o.key.slice(`u/${p.code}/${USED}`.length).split('/')
      if (at === day && KINDS[kind]) used[KINDS[kind].said] = (used[KINDS[kind].said] || 0) + 1
    }
    return shownRow(env, p, rule, used, everyone)
  }, 20)
  return { rows, more: Math.max(0, all.length - SHOWN) }
}

// { account, set }: account is the beginning of a code or a part of the address, and has to mean one account only.
// set: { blocked: true | false } or { usual: true } (the limits) or { times: 10 } or { kind: 'chat', limit: 300 } or
// { lock: 80 } ('usual': as for everyone) or { reset: true } (limits and lock) or null, to look only. The owner's own
// notebook (me: the owner's addresses) has a lock and nothing else.
const NO_ACCOUNT = 'No account matches that. Type accounts to see them. An account is found by its address while it is signed in somewhere, otherwise by its number.'
const LOCK_RANGE = 'The lock is a whole number from 0 (always open) to 100 (only at full points), or usual.'
const lockFits = (v) => v === 'usual' || (Number.isInteger(v) && v >= 0 && v <= 100)
const write = (root, code, rule) => root.put(`${FOLDER}${code}.json`, JSON.stringify({ ...rule, at: new Date().toISOString() }), { httpMetadata: { contentType: 'application/json' } })
// the lock of everyone: { lock: 80 } sets it, 'usual' puts back the number in the code, nothing only shows it
export async function lockOfAll(env, set) {
  const root = env.ROOT_DATA
  if (set?.lock !== undefined) {
    if (!lockFits(set.lock)) return { status: 400, body: { error: LOCK_RANGE } }
    await write(root, EVERYONE, set.lock === 'usual' ? {} : { lock: set.lock })
  }
  const [all, mine] = await Promise.all([read(root, EVERYONE), read(root, OWNER)])
  return { status: 200, body: { lock: lockAt(all.lock), usual: LOCK, ...(Number.isInteger(mine.lock) ? { mine: mine.lock } : {}) } }
}
async function changeOwner(root, set) {
  if (set && set.lock === undefined && !set.reset) return { status: 400, body: { error: 'This is your own notebook: it has no limits and can\'t be blocked. Only its lock can be set.' } }
  if (set?.lock !== undefined && !lockFits(set.lock)) return { status: 400, body: { error: LOCK_RANGE } }
  if (set) await write(root, OWNER, set.reset || set.lock === 'usual' ? {} : { lock: set.lock })
  const [mine, all] = await Promise.all([read(root, OWNER), read(root, EVERYONE)])
  return { status: 200, body: { row: { code: 'me', who: 'your own notebook', lock: lockAt(mine.lock ?? all.lock), ownLock: Number.isInteger(mine.lock) } } }
}
export async function change(env, prefixFor, { account, set }, me = []) {
  const no = (error, status = 400, more = {}) => ({ status, body: { error, ...more } })
  const word = String(account || '').trim().toLowerCase()
  if (word === 'me') return changeOwner(env.ROOT_DATA, set)
  if (word.length < 4) return no('Which account? Give at least four signs of its number or its address.')
  const root = env.ROOT_DATA
  const [all, everyone] = await Promise.all([people(root, prefixFor), read(root, EVERYONE)])
  const byCode = all.filter((p) => p.code.startsWith(word))
  // a whole address names its account also when it is not signed in anywhere, and a longer one that contains it is another
  const whole = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(word)
  const code = whole ? codeOf(await prefixFor(word)) : ''
  const exact = whole ? all.filter((p) => p.code === code || p.address === word) : []
  const found = byCode.length ? byCode : whole ? exact : all.filter((p) => p.address?.includes(word))
  if (whole && me.includes(word)) {
    if (!exact.length) return changeOwner(root, set)
    return no('That address opens your own notebook and is another account too. Say me for your own, or use the number of the other.', 409, { rows: exact.map((p) => ({ code: p.code.slice(0, 8), who: masked(p.address), with: p.by || '' })) })
  }
  if (!found.length) return no(NO_ACCOUNT, 404)
  if (found.length > 1) return no(`${found.length} accounts match that. Use the number of the one you mean.`, 409, { rows: found.slice(0, 20).map((p) => ({ code: p.code.slice(0, 8), who: masked(p.address), with: p.by || '', seen: p.seen ? new Date(p.seen).toISOString().slice(0, 10) : '' })) })
  const [p] = found
  if (!CODE.test(p.code)) return no('No such account.', 404)
  const rule = await read(root, p.code)
  if (set === null) return { status: 200, body: { row: shownRow(env, p, rule, null, everyone) } }
  const limits = { ...rule.limits }
  const fits = (n) => Number.isInteger(n) && n >= 0 && n <= MOST
  if (typeof set?.blocked === 'boolean') rule.blocked = set.blocked
  else if (set?.lock !== undefined) {
    if (!lockFits(set.lock)) return no(LOCK_RANGE)
    rule.lock = set.lock === 'usual' ? undefined : set.lock
  } else if (set?.usual === true || set?.reset === true) {
    if (set.reset) rule.lock = undefined
    for (const k of Object.keys(limits)) delete limits[k]
  } else if (set?.times !== undefined) {
    if (!(Number.isInteger(set.times) && set.times >= 1 && set.times <= 100)) return no('Times a whole number from 1 to 100, for example x10.')
    for (const k of Object.keys(KINDS)) limits[k] = Math.min(MOST, usual(env, k) * set.times)
  } else {
    const kind = Object.keys(KINDS).find((k) => KINDS[k].said === set?.kind)
    if (!kind) return no(`Which limit? One of: ${Object.values(KINDS).map((k) => k.said).join(', ')}.`)
    if (!fits(set.limit)) return no(`A limit is a whole number from 0 to ${MOST}.`)
    limits[kind] = set.limit
  }
  const next = { ...(Object.keys(limits).length ? { limits } : {}), ...(rule.blocked ? { blocked: true } : {}), ...(Number.isInteger(rule.lock) ? { lock: rule.lock } : {}) }
  await write(root, p.code, next)
  return { status: 200, body: { row: shownRow(env, p, next, null, everyone) } }
}
// the accounts that are blocked, as parts of the bucket
export async function blockedBooks(root) {
  const codes = (await keys(root, { prefix: FOLDER })).objects.map((o) => o.key.slice(FOLDER.length, -5)).filter((c) => CODE.test(c))
  return new Set((await inTurns(codes, async (c) => ((await read(root, c)).blocked ? `u/${c}/` : null))).filter(Boolean))
}
