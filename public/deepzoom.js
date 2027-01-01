// The page's side of a deep zoom (iterui.js): where the picture is, and the reference orbits (deep-worker.js).
//
//   createPlace()   -> the anchor all positions are measured from: 0 near the surface, further in it moves with the
//                      view, so a position stays a small number with all its digits
//   createRefs(onReady) -> { want(question), current, failed }: the reference orbit to draw with

import { toFix, fromFix, createDesk } from './deep.js'

const SURFACE = 1e-5 // closer in than this the anchor moves

export function createPlace() {
  let at = [0n, 0n]
  const far = (v) => fromFix(v)
  return {
    // plain coordinates of a position (about 16 digits of it)
    x: (x) => far(at[0]) + x,
    y: (y) => far(at[1]) + y,
    abs(view) {
      return { cx: far(at[0]) + view.cx, cy: far(at[1]) + view.cy, r: view.r }
    },
    // plain coordinates to a position
    rel(p) {
      return at[0] || at[1] ? { ...p, cx: fromFix(toFix(p.cx) - at[0]), cy: fromFix(toFix(p.cy) - at[1]) } : { ...p }
    },
    long: (x, y) => [at[0] + toFix(x), at[1] + toFix(y)],
    // how far a long place is from the position (x, y)
    from: (x, y, place) => [fromFix(at[0] + toFix(x) - place[0]), fromFix(at[1] + toFix(y) - place[1])],
    // the anchor goes to a long place, so that place is the position (0, 0) to the last digit: what to add to every
    // position
    anchor(long) {
      const by = [fromFix(at[0] - long[0]), fromFix(at[1] - long[1])]
      at = [...long]
      return by
    },
    // moves the anchor when the view needs it: what to add to every position, or null. hold: near the surface too it
    // stays where it is (on the way to a long place, whose digits would be lost)
    follow(view, hold = false) {
      let to = null
      if (view.r > SURFACE) {
        if (!hold && (at[0] || at[1])) to = [0n, 0n]
      } else if (Math.max(Math.abs(view.cx), Math.abs(view.cy)) > 2 ** 18 * view.r) to = [at[0] + toFix(view.cx), at[1] + toFix(view.cy)]
      if (!to) return null
      const by = [fromFix(at[0] - to[0]), fromFix(at[1] - to[1])]
      at = to
      return by
    },
    reset() {
      at = [0n, 0n]
    },
    // the middle of the view as text, to be kept; null near the surface, where plain numbers say it all
    keep: (view) => (view.r > SURFACE ? null : [at[0] + toFix(view.cx), at[1] + toFix(view.cy)].map((v) => v.toString(16))),
    // back from the text: the view is then in the middle of the anchor
    load(text) {
      at = text.map((s) => {
        if (!/^-?[0-9a-f]{1,400}$/.test(s)) throw new Error('not a place')
        return s[0] === '-' ? -BigInt('0x' + s.slice(1)) : BigInt('0x' + s)
      })
    },
  }
}

// The reference orbits. A question that comes while another one is being worked out waits; only the last one does.
export function createRefs(onReady) {
  let worker = null
  let desk = null // without a worker (an old browser) the page does it itself, a little at a time
  let asked = null
  let next = null
  let id = 0
  const answer = (a) => {
    if (!asked || a.id !== asked.id) return
    const q = asked
    asked = null
    if (a.error) {
      refs.failed = q.key
      console.warn('deep zoom:', a.error)
    } else refs.current = { ...a, key: q.key, fine: q.fine }
    if (next) {
      const n = next
      next = null
      send(n)
    }
    onReady()
  }
  const bySelf = () => {
    let a = null
    try {
      a = desk.work(performance.now() + 8)
    } catch (e) {
      a = { id: desk.drop(), error: String(e) }
    }
    if (a) answer(a)
    else if (desk.busy) setTimeout(bySelf)
  }
  const send = (q) => {
    asked = { ...q, id: ++id }
    if (!worker && !desk) {
      try {
        worker = new Worker(new URL('./deep-worker.js', import.meta.url), { type: 'module' })
        worker.onmessage = (e) => answer(e.data)
        worker.onerror = () => {
          worker = null
          desk = createDesk()
          if (asked) send(asked)
        }
      } catch (e) {
        desk = createDesk()
      }
    }
    const { key, ...rest } = asked
    if (worker) worker.postMessage(rest)
    else {
      desk.ask(rest)
      setTimeout(bySelf)
    }
  }
  const refs = {
    current: null,
    failed: null, // the rule that could not be followed
    // question: as deep.js's desk takes it, with key: the rule in a word
    want(q) {
      if (asked && same(asked, q)) return
      if (asked) next = q
      else send(q)
    },
  }
  const same = (a, b) => a.key === b.key && a.at[0] === b.at[0] && a.at[1] === b.at[1] && a.r === b.r && a.fine <= b.fine && a.reach >= b.reach && a.max >= b.max
  return refs
}
