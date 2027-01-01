// The closed place around a point of a graph: what lies above and below it is followed to both sides until the two
// meet, or something upright closes the place. No DOM. Used by public/graphgeo.js for the paper and for the picture.

const EPS = 1e-9
const inside = (c, x) => x >= c.lo && x <= c.hi
const value = (c, x) => (inside(c, x) ? c.at(x) : NaN)

// Simpson's rule, finer where a slice and its halves disagree (a corner, a root)
// left: how many more pieces may be cut. A function with poles or quick waves would ask for millions, and anyone can ask for a picture
const PIECES = 20000
function sum(h, a, b, left, deep = 18) {
  const three = (p, q) => ((q - p) / 6) * (h(p) + 4 * h((p + q) / 2) + h(q))
  const m = (a + b) / 2
  const [one, two] = [three(a, b), three(a, m) + three(m, b)]
  return deep && left.n-- > 0 && Math.abs(one - two) > 1e-9 * Math.abs(two) ? sum(h, a, m, left, deep - 1) + sum(h, m, b, left, deep - 1) : two
}

// [x, y]; curves: [{ at(x), lo, hi, name, corners: where it has corners }]; walls: [{ x, lo, hi }], upright lines; span: how far to look
// -> { from, to, size, mid: [x, y], outline: [[x, y], …], above, below: names }, or { open: 'above' | 'below' | 'left' | 'right' }
export function placeAt([x0, y0], curves, walls, [least, most]) {
  let [top, bottom] = [null, null]
  for (const c of curves) {
    const v = value(c, x0)
    if (!Number.isFinite(v)) continue
    if (v > y0 && !(v >= value(top || c, x0) && top)) top = c
    if (v <= y0 && !(v <= value(bottom || c, x0) && bottom)) bottom = c
  }
  if (!top) return { open: 'above' }
  if (!bottom) return { open: 'below' }
  const right = follow(1)
  if (right.open) return right
  const left = follow(-1)
  if (left.open) return left
  // the slices of both sides, from left to right
  const cuts = [...left.cuts.reverse().map((c) => ({ ...c, a: c.b, b: c.a })), ...right.cuts]
  let [size, mx] = [0, 0]
  const pieces = { n: PIECES }
  for (const { a, b, top: t, bottom: u } of cuts) {
    const v = sum((x) => t.at(x) - u.at(x), a, b, pieces)
    size += v
    mx += v * ((a + b) / 2)
  }
  if (!(size > 0)) return { open: 'above' }
  const x = mx / size
  const at = cuts.find((c) => x <= c.b) || cuts.at(-1)
  const outline = [...cuts.flatMap((c) => [[c.a, c.top.at(c.a)], [c.b, c.top.at(c.b)]]), ...cuts.toReversed().flatMap((c) => [[c.b, c.bottom.at(c.b)], [c.a, c.bottom.at(c.a)]])]
  const names = (k) => [...new Set(cuts.map((c) => c[k].name))]
  // (the noise of a crossing at 0 is not a number)
  const clean = (v) => (Math.abs(v) < 1e-9 * (cuts.at(-1).b - cuts[0].a) ? 0 : Number(v.toPrecision(10)))
  return { from: clean(cuts[0].a), to: clean(cuts.at(-1).b), size, mid: [x, (at.top.at(x) + at.bottom.at(x)) / 2], outline: outline.filter((p, i) => !i || p[0] !== outline[i - 1][0] || p[1] !== outline[i - 1][1]), above: names('top'), below: names('bottom') }

  function follow(way) {
    let [t, u] = [top, bottom]
    const cuts = []
    const end = way > 0 ? most : least
    const step = (most - least) / 900
    const events = [...new Set([...curves.flatMap((c) => [c.lo, c.hi, ...(c.corners || [])]), ...walls.map((w) => w.x)])].filter((v) => Number.isFinite(v) && (v - x0) * way > 0).sort((a, b) => (a - b) * way)
    let x = x0
    const go = (to) => {
      if (to !== x) cuts.push({ a: x, b: to, top: t, bottom: u })
      x = to
    }
    // where f, positive at a, stops being so before b
    const cross = (f, a, b) => {
      for (let i = 0; i < 50; i++) {
        const m = (a + b) / 2
        if (f(m) > 0) a = m
        else b = m
      }
      return b
    }
    // a line that ends here goes on in the one that begins where it ends, or the place is closed upright
    const onward = () => {
      const high = t.at(x) - u.at(x)
      for (const k of [0, 1]) {
        const now = k ? u : t
        if ((way > 0 ? now.hi : now.lo) !== x) continue
        const v = now.at(x)
        const on = curves.filter((c) => c !== now && (way > 0 ? c.hi > x && c.lo <= x : c.lo < x && c.hi >= x) && Math.abs(value(c, x) - v) <= 2e-3 * high)
        if (!on.length) return false
        const far = x + way * step * 0.5
        const by = (c) => value(c, inside(c, far) ? far : x)
        const c = on.reduce((p, q) => ((k ? by(q) > by(p) : by(q) < by(p)) ? q : p))
        if (k) u = c
        else t = c
      }
      return true
    }
    // (the press itself may stand right over a corner)
    if (!onward()) return { cuts }
    for (let turns = 0; turns < 4000; turns++) {
      while (events.length && (events[0] - x) * way <= 0) events.shift()
      let next = x + way * step
      if (events.length && (next - events[0]) * way > -step * 1e-6) next = events[0]
      if ((next - end) * way >= 0) return { open: way > 0 ? 'right' : 'left' }
      const gap = Math.abs(t.at(x) - u.at(x))
      const e = EPS * (Math.abs(t.at(x)) + Math.abs(u.at(x)) + 1e-9)
      const [t1, u1] = [value(t, next), value(u, next)]
      if (!Number.isFinite(t1) || !Number.isFinite(u1)) {
        // a function that has no value further on: the place ends there
        go(cross((v) => (Number.isFinite(value(t, v)) && Number.isFinite(value(u, v)) ? 1 : -1), x, next) - way * step * 1e-9)
        return Number.isFinite(value(t, x)) && Number.isFinite(value(u, x)) ? { cuts } : { open: way > 0 ? 'right' : 'left' }
      }
      if (Math.abs(t1) > 1e9 || Math.abs(u1) > 1e9) return { open: way > 0 ? 'right' : 'left' }
      // what comes first: the two meet, or another line comes in between them
      let best = null
      const offer = (at, act) => (!best || (at - best.at) * way < 0) && (best = { at, act })
      for (const c of curves) {
        if (c === t || c === u) continue
        const [c0, c1] = [value(c, x), value(c, next)]
        if (!Number.isFinite(c0) || !Number.isFinite(c1)) continue
        if (c0 >= t.at(x) - e && c1 < t1 - e) offer(c0 <= t.at(x) + e ? x : cross((v) => c.at(v) - t.at(v), x, next), () => (t = c))
        if (c0 <= u.at(x) + e && c1 > u1 + e) offer(c0 >= u.at(x) - e ? x : cross((v) => u.at(v) - c.at(v), x, next), () => (u = c))
      }
      if (t1 <= u1 + e) offer(gap <= e ? x : cross((v) => t.at(v) - u.at(v), x, next), null)
      if (best) {
        go(best.at)
        if (!best.act) return { cuts }
        best.act()
        continue
      }
      go(next)
      const [a, b] = [u1, t1]
      if (walls.some((w) => w.x === x && Math.min(w.hi, b) - Math.max(w.lo, a) > 0.95 * (b - a))) return { cuts }
      if (!onward()) return { cuts }
    }
    return { open: way > 0 ? 'right' : 'left' }
  }
}
