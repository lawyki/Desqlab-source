// Something derived from every object under a prefix (the progress page's docs, the search index, the sets), kept in
// one cache object so a request does not open hundreds of objects one by one.
//
// Why (2026-12-18): /api/progress-data read every task 25 at a time on each visit to a space's home and took 4–5 s
// for an owner notebook of several hundred tasks; /api/sets took 2 s. Now a request lists the prefix (the list
// carries each object's etag), reads the cache object once, and opens only the objects whose etag changed since.
//
// The cache is never trusted over the store: an entry is used only while its object's etag is the same, so a task
// written by any path (saves, gradings, the Drive pass, imports) is read afresh the next time. Two requests writing
// the cache at once is harmless: the last one wins and both were correct for what they read.
//
//   readDerived(DATA, { prefix, name, derive, later }) -> [derive(object) for every object, in list order]
//   prefix  'tasks/' or 'sets/'
//   name    the cache's name
//   version the code's version (the deployment id): a cache from other code is not reused, since derive() may differ
//   derive  (parsed JSON) -> the value to keep (return null to leave the object out)
//   later   ctx.waitUntil, to write the cache after the answer (without it the write is awaited)

const CACHE = (name) => `cache/${name}.json`

export async function readDerived(DATA, { prefix, name, version = '', derive, later }) {
  const listed = []
  let cursor
  do {
    const page = await DATA.list({ prefix, cursor })
    for (const o of page.objects) listed.push({ key: o.key, etag: o.etag })
    cursor = page.truncated ? page.cursor : undefined
  } while (cursor)

  let cached = {}
  try {
    const obj = await DATA.get(CACHE(name))
    const c = obj ? await obj.json() : null
    if (c && c.v === version && typeof c.items === 'object' && c.items) cached = c.items
  } catch {}

  const items = {}
  const missing = []
  for (const { key, etag } of listed) {
    const hit = cached[key]
    if (etag && hit && hit.e === etag) items[key] = hit
    else missing.push(key)
  }
  for (let i = 0; i < missing.length; i += 25) {
    const batch = await Promise.all(
      missing.slice(i, i + 25).map(async (key) => {
        const obj = await DATA.get(key)
        if (!obj) return null
        const json = await obj.json().catch(() => null)
        if (!json) return null
        let d = null
        try {
          d = derive(json)
        } catch {}
        return { key, e: obj.etag, d }
      }),
    )
    for (const x of batch) if (x) items[x.key] = { e: x.e, d: x.d }
  }

  // write back when something was read afresh or something left (a deleted task)
  const changed = missing.length > 0 || Object.keys(cached).length !== Object.keys(items).length
  if (changed) {
    const write = DATA.put(CACHE(name), JSON.stringify({ v: version, items }), { httpMetadata: { contentType: 'application/json' } }).catch(() => {})
    if (later) later(write)
    else await write
  }
  const out = []
  for (const { key } of listed) {
    const d = items[key]?.d
    if (d != null) out.push(d)
  }
  return out
}
