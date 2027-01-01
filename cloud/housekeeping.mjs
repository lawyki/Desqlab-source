// Use counters and the nightly clean-up of the Worker (cloud/worker.js), kept apart so they can be tested on their
// own. `bucket` is the R2 bucket, or one user's part of it.

// Counting that holds when requests arrive together: each use takes a numbered place (s0001 … the limit), written only
// if it is free, which R2 decides. A number read and written back, or names by time, let extra ones through.
export const USED = 'meta/used/'
export async function countUnder(bucket, prefix, max) {
  let n = 0
  let cursor
  do {
    const page = await bucket.list({ prefix, cursor, limit: Math.min(1000, max + 1 - n) })
    n += page.objects.length
    cursor = page.truncated && n <= max ? page.cursor : undefined
  } while (cursor)
  return n
}
const PLACE = /^s\d{4}$/
export async function takeOne(bucket, prefix, limit) {
  const max = Math.min(1000, limit)
  let clashes = 0
  for (;;) {
    const names = (await bucket.list({ prefix, limit: 1000 })).objects.map((o) => o.key.slice(prefix.length))
    const taken = new Set(names.filter((n) => PLACE.test(n)))
    const other = names.length - taken.size // uses counted under the earlier names, on the day this changed
    const free = []
    for (let n = 1; n <= max - other; n++) {
      const name = 's' + String(n).padStart(4, '0')
      if (!taken.has(name)) free.push({ n, name })
    }
    if (!free.length) return { ok: false, used: limit, key: null }
    // the first free place; after a clash, in a big allowance, one of the next few, so that a crowd spreads out
    const { n, name } = free[clashes ? Math.floor(Math.random() * Math.min(free.length, 1 + Math.floor(max / 10))) : 0]
    try {
      if (await bucket.put(prefix + name, '1', { onlyIf: new Headers({ 'if-none-match': '*' }) })) return { ok: true, used: n + other, key: prefix + name }
    } catch (e) {
      // R2 refuses two writes to one name within a second (429): the same as finding the place taken
      if (clashes >= 20) throw e
      await new Promise((r) => setTimeout(r, 25 * Math.random() * (clashes + 1)))
    }
    clashes++
  }
}

// One use, counted against the user's own allowance and what all users share (total 0 or no shared bucket: no ceiling).
// Returns { ok }, with full: true when the shared ceiling stopped it, and giveBack() that takes the count away again. A
// refused use leaves no count.
export async function takeShared(bucket, prefix, limit, shared, sharedPrefix, total) {
  const mine = await takeOne(bucket, prefix, limit)
  if (!mine.ok) return { ok: false }
  if (!shared || !(total > 0)) return { ok: true, giveBack: () => bucket.delete(mine.key) }
  const all = await takeOne(shared, sharedPrefix, Math.min(1000, total))
  if (all.ok) return { ok: true, giveBack: () => Promise.all([bucket.delete(mine.key), shared.delete(all.key)]) }
  await bucket.delete(mine.key)
  return { ok: false, full: true }
}

// What the nightly clean-up removes, none of it anybody's notebook: handed-over notebooks after 30 days, use counters of
// past days, sign-in sessions unused for 61 days, ended calendar links after 60 days.
// Tasks, sets, pictures, the trash and the history are never touched.
const HANDOFF_KEEP_MS = 30 * 24 * 3600 * 1000
const SESSION_OVER_MS = 61 * 24 * 3600 * 1000
const CALENDAR_KEEP_MS = 60 * 24 * 3600 * 1000
export async function cleanUp(bucket, now = Date.now()) {
  const today = new Date(now).toISOString().slice(0, 10)
  const yesterday = new Date(now - 24 * 3600 * 1000).toISOString().slice(0, 10)
  const removed = { handovers: 0, sessions: 0, calendars: 0, counters: 0 }
  // every key under the prefix that `old` says yes to, at most 20 000 a night
  const sweep = async (prefix, old) => {
    let n = 0
    let cursor
    do {
      const page = await bucket.list({ prefix, cursor })
      const keys = page.objects.filter(old).map((o) => o.key)
      if (keys.length) await bucket.delete(keys)
      n += keys.length
      cursor = page.truncated && n < 20000 ? page.cursor : undefined
    } while (cursor)
    return n
  }
  removed.handovers = await sweep('moves/', (o) => o.uploaded && now - new Date(o.uploaded).getTime() > HANDOFF_KEEP_MS)
  removed.sessions = await sweep('sys/sessions/', (o) => o.uploaded && now - new Date(o.uploaded).getTime() > SESSION_OVER_MS)
  removed.calendars = await sweep('sys/calendar-ended/', (o) => o.uploaded && now - new Date(o.uploaded).getTime() > CALENDAR_KEEP_MS)
  // a counter key names its day: .../<YYYY-MM-DD>/... or ...-<YYYY-MM-DD>
  const pastDay = (o) => {
    const day = o.key.match(/(\d{4}-\d{2}-\d{2})(?:\/|$)/)?.[1]
    return Boolean(day) && day < yesterday && day <= today
  }
  const users = ['']
  let cursor
  do {
    const page = await bucket.list({ prefix: 'u/', delimiter: '/', cursor })
    users.push(...(page.delimitedPrefixes || []))
    cursor = page.truncated ? page.cursor : undefined
  } while (cursor)
  for (const u of users.slice(0, 2000)) {
    removed.counters += await sweep(u + USED, pastDay)
    for (const kind of ['grades', 'imports', 'topics']) removed.counters += await sweep(`${u}meta/${kind}-`, pastDay)
  }
  removed.counters += await sweep('meta/free-grades/', pastDay)
  removed.counters += await sweep('meta/free-grades-total/', pastDay)
  return removed
}

