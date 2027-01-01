// Keeps what is derived from every object under a prefix in one cache object, so a request need not open hundreds
// (reading them all took 4–5 s). An entry counts only while its object's etag is the same, so it is never stale.
//   readDerived(DATA, { prefix, name, derive, later }) -> [derive(object), in list order]
//   prefix 'tasks/' or 'sets/'; name: the cache's name; version: the deployment, as derive() may change with the code
//   derive (JSON) -> the value to keep, or null to leave it out; later: ctx.waitUntil, to write after the answer
//   bulk: () -> Map(key -> { e: etag, d: value }), a quicker way to many of them, used without a cache or when more than
//   MANY are missing; what it lacks is opened as usual
//   parts: the cache in so many objects, for values as big as whole tasks: a change writes one part anew, not all
const MANY = 40

const CACHE = (name, part, parts) => `cache/${name}${parts > 1 ? `-${part}` : ''}.json`
const partOf = (key, parts) => {
  let h = 0
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0
  return h % parts
}

export async function readDerived(DATA, { prefix, name, version = '', derive, later, bulk = null, parts = 1 }) {
  const readList = async () => {
    const listed = []
    let cursor
    do {
      const page = await DATA.list({ prefix, cursor })
      for (const o of page.objects) listed.push({ key: o.key, etag: o.etag })
      cursor = page.truncated ? page.cursor : undefined
    } while (cursor)
    return listed
  }
  const readCache = async (part) => {
    try {
      const obj = await DATA.get(CACHE(name, part, parts))
      const c = obj ? await obj.json() : null
      if (c && c.v === version && typeof c.items === 'object' && c.items) return c.items
    } catch {}
    return null
  }
  const [listed, ...kept] = await Promise.all([readList(), ...Array.from({ length: parts }, (_, part) => readCache(part))])
  const cached = Object.assign({}, ...kept)

  const items = {}
  let missing = []
  for (const { key, etag } of listed) {
    const hit = cached[key]
    if (etag && hit && hit.e === etag) items[key] = hit
    else missing.push(key)
  }
  const fresh = missing.length > 0
  const touched = new Set(missing.map((key) => partOf(key, parts)))
  if (bulk && fresh && (kept.every((x) => !x) || missing.length > MANY)) {
    const found = await bulk()
    missing = missing.filter((key) => {
      const x = found.get(key)
      if (x) items[key] = x
      return !x
    })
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
  for (const key of Object.keys(cached)) if (!items[key]) touched.add(partOf(key, parts))
  if (touched.size) {
    // written out here, before the answer: whoever gets the values may change them
    const bodies = [...touched].map((part) => [part, {}])
    const into = new Map(bodies)
    for (const key of Object.keys(items)) {
      const box = into.get(partOf(key, parts))
      if (box) box[key] = items[key]
    }
    const write = Promise.all(bodies.map(([part, own]) => DATA.put(CACHE(name, part, parts), JSON.stringify({ v: version, items: own }), { httpMetadata: { contentType: 'application/json' } }).catch(() => {})))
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

// A name for the code a derived value is made with: a file of public/ and all it imports. source(name) -> its text.
export async function deriveId(entry, source) {
  const seen = new Map()
  const add = (name) => {
    if (seen.has(name)) return
    const text = source(name)
    seen.set(name, text)
    for (const [, from] of text.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*['"]\.\/([^'"?]+)['"]/g)) add(from)
  }
  add(entry)
  const all = [...seen].sort(([a], [b]) => (a < b ? -1 : 1)).map(([name, text]) => `${name}\n${text}`).join('\0')
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(all))
  return [...new Uint8Array(hash)].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('')
}
