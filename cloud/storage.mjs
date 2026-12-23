// How much a signed-in guest may store in the owner's bucket: 1 GB (GUEST_STORAGE_MB). Everything under the guest's
// prefix counts: tasks, history, trash and pictures. The owner has no limit.
//
// Two lines, so that pictures never stop anybody from writing: at the limit no new tasks, sets, files or pictures come
// in, while what is already there can still be written in; only 10 % above it (at least 50 MB) do those saves end too.
// Nothing is ever deleted to make room.
//
// The size is measured by listing the prefix (one R2 call for 1000 objects), so not at every save: the last measurement
// is kept in meta/storage.json and in memory, and what this Worker stores after it is added on top. A big request, and
// one that would be refused, is always decided on a fresh measurement. So the limit is not exact: requests under way
// at the same moment, and small saves of the last two minutes at another Cloudflare location, can go a little over it.
const KEPT = 'meta/storage.json'
const MB = 1024 * 1024
export const DEFAULT_MB = 1024
const FRESH_MS = 2 * 60 * 1000 // small saves use a measurement this old, then it is made again behind the save
const RETRY_MS = 5000 // somebody who is full and keeps trying is measured this often
const BIG = MB

const seen = new Map() // prefix -> { bytes, at, added, measuring }

export const sizeOf = (v) => (typeof v === 'string' ? v.length : v?.byteLength ?? v?.size ?? 0)

// scoped() in the Worker tells what it stored
export function noteStored(prefix, value) {
  const m = seen.get(prefix)
  if (m) m.added += sizeOf(value)
}

export async function measure(env, now = Date.now()) {
  const before = seen.get(env.userPrefix)?.added || 0
  let bytes = 0
  let cursor
  do {
    const page = await env.DATA.list({ cursor })
    for (const o of page.objects) bytes += o.size || 0
    cursor = page.truncated ? page.cursor : undefined
  } while (cursor)
  // what was stored while the list was read may be missing from it: it stays counted on top
  const added = Math.max(0, (seen.get(env.userPrefix)?.added || 0) - before)
  if (seen.size > 5000) seen.clear()
  const m = { bytes, at: now, added }
  seen.set(env.userPrefix, m)
  await env.DATA.put(KEPT, JSON.stringify({ bytes, at: now }), { httpMetadata: { contentType: 'application/json' } }).catch(() => {})
  return m
}

async function lastMeasured(env) {
  const m = seen.get(env.userPrefix)
  if (m) return m
  const x = await (await env.DATA.get(KEPT))?.json().catch(() => null)
  if (!Number.isFinite(x?.bytes) || !Number.isFinite(x?.at)) return null
  const kept = { bytes: x.bytes, at: x.at, added: 0 }
  seen.set(env.userPrefix, kept)
  return kept
}

// 'new': the request brings in something new. 'edit': it writes in what is there. null: it stores nothing that grows,
// or it moves things to the trash and back.
export function storing(method, path) {
  if (method === 'POST' && /^\/api\/(tasks|sets|images|import|drive-import)$/.test(path)) return 'new'
  if (['POST', 'PUT'].includes(method) && /^\/api\/(tasks|sets)\/|^\/api\/titles$/.test(path)) return 'edit'
  return null
}

// null when the request may go on, else { limitMb, kind }
export async function overStorage(env, method, path, bytes = 0, { later, now = Date.now() } = {}) {
  const kind = env.isOwner ? null : storing(method, path)
  if (!kind) return null
  const limitMb = Number(env.GUEST_STORAGE_MB) || DEFAULT_MB
  const limit = limitMb * MB
  const line = kind === 'new' ? limit : limit + Math.max(50 * MB, limit * 0.1)
  const size = Number(bytes) || 0
  const over = (x) => x.bytes + x.added + size > line
  try {
    let m = await lastMeasured(env)
    const age = m ? now - m.at : Infinity
    if (!m || size > BIG || (over(m) && age > RETRY_MS)) m = await measure(env, now)
    else if (age > FRESH_MS && !m.measuring) {
      m.measuring = true
      const again = measure(env, now).catch(() => (m.measuring = false))
      if (later) later(again)
      else await again
    }
    return over(m) ? { limitMb, kind } : null
  } catch (e) {
    // a count that fails never costs anybody a save
    console.error('storage', String(e?.message || e))
    return null
  }
}

export const fullMessage = ({ limitMb, kind }) => {
  const room = limitMb >= 1024 && limitMb % 1024 === 0 ? `${limitMb / 1024} GB` : `${limitMb} MB`
  return kind === 'new'
    ? `Your notebook is full (${room}). Nothing is lost, and you can go on writing in your tasks. For more room, write to contact@desqlab.com.`
    : `Your notebook is full (${room}), so this could not be saved. For more room, write to contact@desqlab.com.`
}
