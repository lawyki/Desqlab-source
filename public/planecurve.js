// What is drawn of a formula that is no function of x: the places where an equation holds (x² + y² = 9), the area where
// an inequality holds, and the way of a point (cos t, sin t). Everything in the axes' numbers. No DOM: shared by the
// builder's paper, the picture in the answer, the frame and the grader.
//
//   { kind: 'set', rels: [{ f(x, y): above zero where it holds, eq: is it an equation, strict }] }    all of them hold
//   { kind: 'path', at(u) -> [x, y], lo, hi, closed }
//   view: { x0, x1, y0, y1, w, h }: a part of the plane and its size in pixels

const CELL = 6 // pixels: a circle of 20 px drawn with sides this long is off by 0.2 px
const MOST = 170 // cells along one side, whatever the size

// the border between where f is above zero and where not, as lines of points; closed: the edge of the view counts as a
// border too, so every line comes back to its beginning and can be filled. A place without a value is outside
function border(f, view, cell, closed, ok) {
  const { x0, x1, y0, y1, w, h } = view
  const nx = Math.max(4, Math.min(MOST, Math.round(w / cell)))
  const ny = Math.max(4, Math.min(MOST, Math.round(h / cell)))
  const pad = closed ? 1 : 0
  const [W, H] = [nx + 1 + 2 * pad, ny + 1 + 2 * pad]
  const at = (i, n, a, b) => a + ((b - a) * Math.max(0, Math.min(n, i - pad))) / n
  const xs = Array.from({ length: W }, (_, i) => at(i, nx, x0, x1))
  const ys = Array.from({ length: H }, (_, j) => at(j, ny, y0, y1))
  const v = new Float64Array(W * H)
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const out = pad && (!i || !j || i === W - 1 || j === H - 1)
      const q = out ? -1 : f(xs[i], ys[j])
      v[j * W + i] = closed ? (q > 0 ? q : -1) : Number.isFinite(q) ? q : NaN
    }
  }
  // the place on an edge of the grid where f changes its sign, or null when it only jumps there
  const known = new Map()
  const crossing = (a, b) => {
    const key = a * W * H + b
    if (known.has(key)) return known.get(key)
    const [ax, ay, bx, by] = [xs[a % W], ys[(a / W) | 0], xs[b % W], ys[(b / W) | 0]]
    let [l, r, fl, fr] = [0, 1, v[a], v[b]]
    const up = fr > 0
    const was = Math.abs(fl) + Math.abs(fr)
    let p = null
    if (ax === bx && ay === by) p = [ax, ay]
    else {
      for (let k = 0; k < 40 && (r - l) * cell > 1e-3; k++) {
        const near = !closed && k % 3 !== 2 ? l + ((r - l) * Math.abs(fl)) / (Math.abs(fl) + Math.abs(fr)) : (l + r) / 2
        const m = near > l && near < r ? near : (l + r) / 2
        const q = f(ax + (bx - ax) * m, ay + (by - ay) * m)
        if (q > 0 === up) (r = m), (fr = q)
        else (l = m), (fl = q)
        if (q === 0) break
      }
      const m = fl === 0 ? l : fr === 0 ? r : (l + r) / 2
      // where f has a jump or runs away to both sides nothing is zero
      const zero = closed || Math.min(Math.abs(fl), Math.abs(fr)) < 0.05 * was || fl === 0 || fr === 0
      if (zero) p = [ax + (bx - ax) * m, ay + (by - ay) * m]
    }
    if (p) p.id = key
    known.set(key, p)
    return p
  }
  const next = new Map() // a place -> the places it is joined with
  const join = (p, q) => {
    if (!p || !q || p === q) return
    for (const [a, b] of [[p, q], [q, p]]) next.has(a) ? next.get(a).push(b) : next.set(a, [b])
  }
  for (let j = 0; j < H - 1; j++) {
    for (let i = 0; i < W - 1; i++) {
      const c = [j * W + i, j * W + i + 1, (j + 1) * W + i + 1, (j + 1) * W + i]
      const s = c.map((k) => v[k] > 0)
      if (s[0] === s[1] && s[1] === s[2] && s[2] === s[3]) continue
      if (c.some((k) => Number.isNaN(v[k]))) {
        // half of the cell has no value: the edge that still has two goes on
        const own = [[0, 1], [1, 2], [3, 2], [0, 3]].filter(([a, b]) => s[a] !== s[b] && !Number.isNaN(v[c[a]]) && !Number.isNaN(v[c[b]])).map(([a, b]) => crossing(c[a], c[b]))
        if (own.length === 2) join(own[0], own[1])
        continue
      }
      const e = [[0, 1], [1, 2], [3, 2], [0, 3]].map(([a, b]) => (s[a] !== s[b] ? crossing(c[a], c[b]) : undefined))
      const on = e.filter((p) => p !== undefined)
      if (on.length === 2) join(on[0], on[1])
      else {
        const mid = f((xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2) > 0
        if (mid === s[0]) join(e[0], e[1]), join(e[2], e[3])
        else join(e[0], e[3]), join(e[1], e[2])
      }
    }
  }
  const lines = []
  const left = new Set(next.keys())
  const walk = (from) => {
    const line = [from]
    left.delete(from)
    for (let p = from; ; ) {
      const q = next.get(p).find((n) => left.has(n))
      if (!q) {
        if (line.length > 2 && next.get(p).includes(from)) line.push(from)
        break
      }
      left.delete(q)
      line.push((p = q))
    }
    lines.push(line)
  }
  for (const [p, to] of next) if (to.length === 1 && left.has(p)) walk(p)
  for (const p of next.keys()) if (left.has(p)) walk(p)
  // (the parts of a line where something else holds too are looked for between its points: ok, before it is made simpler)
  return lines.flatMap((l) => (ok ? kept(l, ok) : [l])).map((l) => straightened(l, (x1 - x0) / w, (y1 - y0) / h)).filter((l) => l.length > 1)
}
// without the points that lie on a straight line between their neighbours (0.04 px)
function straightened(line, px, py) {
  const out = [line[0]]
  let first = 1
  for (let k = 1; k < line.length - 1; k++) {
    const [a, b] = [out.at(-1), line[k + 1]]
    const [dx, dy] = [(b[0] - a[0]) / px, (b[1] - a[1]) / py]
    const long = Math.hypot(dx, dy)
    const off = (q) => (long < 1e-9 ? Math.hypot((q[0] - a[0]) / px, (q[1] - a[1]) / py) : Math.abs(((q[0] - a[0]) / px) * dy - ((q[1] - a[1]) / py) * dx) / long)
    let far = k - first > 60
    for (let m = first; m <= k && !far; m++) far = off(line[m]) > 0.04
    if (far) out.push(line[k]), (first = k + 1)
  }
  out.push(line.at(-1))
  return out
}
// the parts of a line where ok(x, y) holds, cut at their ends
function kept(line, ok) {
  const out = []
  let cur = null
  const end = () => (cur?.length > 1 && out.push(cur), (cur = null))
  line.forEach((p, k) => {
    const [is, was] = [ok(...p), k > 0 && ok(...line[k - 1])]
    if (k && is !== was) {
      let [l, r] = [0, 1]
      const q = line[k - 1]
      const at = (t) => [q[0] + (p[0] - q[0]) * t, q[1] + (p[1] - q[1]) * t]
      for (let i = 0; i < 14; i++) ok(...at((l + r) / 2)) === was ? (l = (l + r) / 2) : (r = (l + r) / 2)
      if (was) cur?.push(at(l)), end()
      else cur = [at(r)]
    }
    if (is) (cur ||= []).push(p)
  })
  end()
  return out
}
// a line as far as it is inside the view
function clipped(line, { x0, x1, y0, y1 }) {
  const out = []
  let cur = null
  for (let k = 1; k < line.length; k++) {
    const [p, q] = [line[k - 1], line[k]]
    const [dx, dy] = [q[0] - p[0], q[1] - p[1]]
    let [a, b] = [0, 1]
    for (const [d, s] of [[-dx, p[0] - x0], [dx, x1 - p[0]], [-dy, p[1] - y0], [dy, y1 - p[1]]]) {
      if (d === 0) b = s < 0 ? -1 : b
      else if (d < 0) a = Math.max(a, s / d)
      else b = Math.min(b, s / d)
    }
    if (a > b) {
      cur = null
      continue
    }
    const at = (t) => (t === 0 ? p : t === 1 ? q : [p[0] + dx * t, p[1] + dy * t])
    if (!cur || a > 0) out.push((cur = [at(a)]))
    cur.push(at(b))
    if (b < 1) cur = null
  }
  return out.filter((l) => l.length > 1)
}

const near = (p, q, px, py) => Math.hypot((p[0] - q[0]) / px, (p[1] - q[1]) / py)
// the way of a point, close enough where it bends, and broken where it jumps
function way({ at }, lo, hi, view) {
  const [px, py] = [(view.x1 - view.x0) / view.w, (view.y1 - view.y0) / view.h]
  const pt = (u) => {
    const p = at(u)
    return p.every(Number.isFinite) ? p : null
  }
  const inside = (p) => p && p[0] >= view.x0 - 40 * px && p[0] <= view.x1 + 40 * px && p[1] >= view.y0 - 40 * py && p[1] <= view.y1 + 40 * py
  const out = []
  let cur = null
  let room = 14000
  const put = (p) => (cur ? cur.push(p) : out.push((cur = [p])))
  const step = (a, b, p, q, deep) => {
    room--
    if (!p && !q) return
    const m = (a + b) / 2
    if (!p || !q) {
      if (deep > 22 || room < 0) return void (cur = q ? null : cur)
      const r = pt(m)
      return step(a, m, p, r, deep + 1), step(m, b, r, q, deep + 1)
    }
    const d = near(p, q, px, py)
    if (d > 5 && deep < 26 && room > 0 && (deep < 5 || inside(p) || inside(q))) {
      const r = pt(m)
      return step(a, m, p, r, deep + 1), step(m, b, r, q, deep + 1)
    }
    if (d > 5 && deep >= 26) return void (cur = null)
    if (!cur) put(p)
    put(q)
  }
  const n = 480
  let [u, p] = [lo, pt(lo)]
  for (let k = 1; k <= n; k++) {
    const next = lo + ((hi - lo) * k) / n
    const q = pt(next)
    step(u, next, p, q, 0)
    if (!q) cur = null
    ;[u, p] = [next, q]
  }
  return out.map((l) => straightened(l, px, py))
}

// what is seen of it: { lines: [{ pts, dash }], fill: [closed lines] } (even and odd: a hole in an area is a line in it).
// from, to: the ends that were set for it: of the letter of a way, else of x
export function outline(plane, view, { from = null, to = null, share = 1 } = {}) {
  if (plane.kind === 'path') {
    const [lo, hi] = [from ?? plane.lo, to ?? plane.hi]
    return { lines: hi > lo ? way(plane, lo, lo + (hi - lo) * share, view).flatMap((l) => clipped(l, view)).map((pts) => ({ pts, dash: false })) : [], fill: [] }
  }
  const v = { ...view, x0: Math.max(view.x0, from ?? -Infinity), x1: Math.min(view.x1, to ?? Infinity) }
  if (!(v.x1 > v.x0)) return { lines: [], fill: [] }
  v.w = (view.w * (v.x1 - v.x0)) / (view.x1 - view.x0)
  const rels = plane.rels
  const lines = []
  const eqs = rels.some((r) => r.eq)
  for (const r of rels) {
    if (eqs && !r.eq) continue
    const others = rels.filter((o) => o !== r && !(eqs && o.eq))
    for (const pts of border(r.f, v, CELL, false, others.length ? (x, y) => others.every((o) => o.f(x, y) >= 0) : null)) lines.push({ pts, dash: !r.eq && r.strict })
  }
  const all = rels.length === 1 ? rels[0].f : (x, y) => {
    let least = Infinity
    for (const r of rels) {
      const q = r.f(x, y)
      if (!(q > 0)) return -1
      if (q < least) least = q
    }
    return least
  }
  // (a corner between two borders is cut off by one cell, so the cells are small there)
  return { lines, fill: eqs ? [] : border(all, v, rels.length > 1 ? CELL / 2 : CELL, true) }
}
// how far a way in polar coordinates has to go until it comes back to where it began: whole turns, else one
export function turnsOf(at) {
  const full = 2 * Math.PI
  const us = [0.3, 1.1, 2.7, 4.9, 6.1]
  const same = (k) => us.every((u) => {
    const [p, q] = [at(u), at(u + k * full)]
    return !Number.isFinite(p[0] + p[1]) || Math.hypot(p[0] - q[0], p[1] - q[1]) <= 1e-9 * (1 + Math.hypot(...p))
  })
  for (let k = 1; k <= 12; k++) if (same(k)) return k
  return 0
}
