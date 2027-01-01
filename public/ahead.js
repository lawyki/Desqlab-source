// The task under the pointer is fetched before the press, so it is usually here when it is asked for. A copy is used
// once and only while it is fresh, and every write empties the store (api() in app.js): what opens is never older than
// the last thing this browser changed.
export const FRESH = 10000 // ms
const MOST = 4
export function createAhead(load, { fresh = FRESH, now = Date.now } = {}) {
  const kept = new Map()
  const good = (e) => Boolean(e) && now() - e.at <= fresh
  return {
    warm(id) {
      if (good(kept.get(id))) return
      kept.delete(id)
      if (kept.size >= MOST) kept.delete(kept.keys().next().value)
      const e = { at: now(), got: load(id) }
      kept.set(id, e)
      e.got.catch(() => kept.get(id) === e && kept.delete(id))
    },
    // the fetched copy (a promise), or null; whoever takes it handles a failure by asking again
    take(id) {
      const e = kept.get(id)
      kept.delete(id)
      return good(e) ? e.got : null
    },
    drop: () => kept.clear(),
  }
}

// A hand that stays on something for a moment, or presses it, is likely to open it: find(el) says what that is, and
// open(it) fetches it. A pointer that only passes over a list asks for nothing.
export function watchPointer(find, open, stay = 70) {
  let timer = 0
  let last = null
  const look = (e, wait) => {
    if (!(e.target instanceof Element)) return
    const it = find(e.target)
    if (it === last && wait) return
    last = it
    clearTimeout(timer)
    if (!it) return
    if (wait) timer = setTimeout(open, stay, it)
    else open(it)
  }
  document.addEventListener('pointerover', (e) => e.pointerType === 'mouse' && !e.buttons && look(e, true), { passive: true })
  document.addEventListener('pointerdown', (e) => e.button === 0 && look(e, false), { passive: true, capture: true })
}
