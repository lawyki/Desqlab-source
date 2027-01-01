// The student's own templates in the figure builder: drawings they keep to begin with, beside the ready-made ones
// (STARTERS in public/figureui.js), which can be taken away too. No DOM.
// Kept in one record, { id: item }: a template is { name, set, fig, at, off? }, and a ready-made one that was taken away
// { off: true } under `r:<its id>`. Each change is one item (null: gone for good), so two devices never undo each other.

import * as F from './figure.js'

export const MAX_ITEMS = 120
export const MAX_NAME = 60
export const PLACES = 8 // in the row over the tools
const ID = /^t[a-z0-9]{6,24}$/
const READY = /^r:[a-z]{1,20}$/
export const readyKey = (id) => `r:${id}`

// what is kept of a drawing: all of it, in its usual size
export function figureOf(fig) {
  const f = F.clean(typeof fig === 'string' ? null : fig)
  if (!f) return null
  delete f.k
  delete f.exact // chosen for one answer, never by a template
  return F.fits(f) ? f : null
}
const nameOf = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME)
export function cleanItem(id, item) {
  if (!item || typeof item !== 'object') return null
  if (READY.test(id)) return item.off ? { off: true } : null
  const fig = ID.test(id) && figureOf(item.fig)
  const name = nameOf(item.name)
  if (!fig || !name) return null
  return { name, set: item.set === 'maths' ? 'maths' : 'physics', fig, at: Number.isFinite(item.at) ? item.at : 0, ...(item.off ? { off: true } : {}) }
}
// what came from outside: { id: item or null }, only what can be read
export function cleanChange(body) {
  const out = {}
  if (!body || typeof body !== 'object' || Array.isArray(body)) return out
  for (const [id, item] of Object.entries(body).slice(0, MAX_ITEMS)) {
    if (!ID.test(id) && !READY.test(id)) continue
    const c = cleanItem(id, item)
    if (c || item === null) out[id] = c
  }
  return out
}
// -> the record with the change in it. A new one that has no room is left out (see isFull).
export function withChange(record, change) {
  const out = { ...record }
  for (const [id, item] of Object.entries(change || {})) {
    if (item === null) delete out[id]
    else if (out[id] || Object.keys(out).length < MAX_ITEMS) out[id] = item
  }
  return out
}
export const isFull = (record) => Object.keys(record).length >= MAX_ITEMS
// the usual name of a new one: the first number that is free
export function freeName(record, word) {
  const taken = new Set(Object.values(record).map((x) => x.name))
  for (let n = 1; ; n++) if (!taken.has(`${word} ${n}`)) return `${word} ${n}`
}

// What the row shows for a subject. ready: its ready-made ones, [{ id, … }]. The own ones come first, the newest in front.
// -> { all, row, more, gone }: all that are in use, those of the row, how many are not in it, and those taken away.
// With more than there are places the last place leads to all of them; so it does when something was taken away.
export function rowOf(record, set, ready) {
  const own = Object.entries(record).filter(([id, x]) => ID.test(id) && x.set === set).map(([id, x]) => ({ id, own: true, ...x })).sort((a, b) => b.at - a.at || (a.id < b.id ? 1 : -1))
  const every = [...own, ...ready.map((r) => ({ ...r, off: Boolean(record[readyKey(r.id)]?.off) }))]
  const all = every.filter((x) => !x.off)
  const gone = every.filter((x) => x.off)
  const door = all.length > PLACES || gone.length > 0
  const row = all.slice(0, door ? PLACES - 1 : PLACES)
  return { all, row, door, more: all.length - row.length, gone }
}

// The record of this browser, and the notebook's behind it (/api/templates). What could not be sent waits (`wait`).
// h: { storage, api, owner(), synced() }, lent by app.js
const KEPT = 'desq-figure-templates'
export function createTemplates(h) {
  const read = (key) => {
    try {
      return JSON.parse(h.storage.getItem(key)) || null
    } catch {
      return null
    }
  }
  const write = (key, v) => {
    try {
      h.storage.setItem(key, JSON.stringify(v))
      return true
    } catch {
      return false
    }
  }
  // one store for each notebook; what a visitor made goes along into the notebook they open
  function keyOf() {
    const who = h.owner()
    if (who === 'browser') return KEPT
    const key = `${KEPT}:${who}`
    const mine = h.synced() && read(KEPT)
    if (mine?.items) {
      const was = read(key) || {}
      if (write(key, { items: withChange(was.items || {}, mine.items), wait: { ...was.wait, ...mine.items } })) h.storage.removeItem(KEPT)
    }
    return key
  }
  const store = () => read(keyOf()) || {}
  const list = () => store().items || {}
  let heard = () => {} // the open builder
  let line = Promise.resolve()
  const inLine = (fn) => (line = line.then(fn, fn).catch(() => {}))

  const send = () =>
    inLine(async () => {
      const key = keyOf()
      for (const id of Object.keys(store().wait || {})) {
        if (!h.synced() || keyOf() !== key) return
        const item = store().wait?.[id]
        if (item === undefined) continue
        let refused = false
        const r = await h.api('PUT', '/api/templates', { [id]: item }).catch((e) => void (refused = e?.status === 400))
        if (!r && !refused) return // no connection: it goes along next time
        const now = read(key) || {}
        if (JSON.stringify(now.wait?.[id]) !== JSON.stringify(item)) continue // changed again meanwhile
        delete now.wait[id]
        write(key, now)
      }
    })
  // -> whether this browser could keep it
  function change(id, item) {
    const c = cleanChange({ [id]: item })
    if (!(id in c)) return false
    const was = store()
    const waits = h.synced()
    if (!write(keyOf(), { ...was, items: withChange(was.items || {}, c), ...(waits ? { wait: { ...was.wait, ...c } } : {}) })) return false
    if (waits) void send()
    return true
  }
  function pull() {
    if (!h.synced()) return line
    return inLine(async () => {
      const key = keyOf()
      const got = await h.api('GET', '/api/templates').catch(() => null)
      if (!got || keyOf() !== key) return
      const was = store()
      const items = withChange(cleanChange(got), was.wait)
      const moved = JSON.stringify(items) !== JSON.stringify(was.items || {})
      if (moved && write(key, { ...was, items })) heard()
      if (Object.keys(was.wait || {}).length) void send()
    })
  }
  const forget = () => {
    for (const k of Object.keys(h.storage)) if (k.startsWith(`${KEPT}:`)) h.storage.removeItem(k)
  }
  return { list, change, pull, forget, hear: (fn) => (heard = fn || (() => {})) }
}
export const newTemplateId = () => 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
