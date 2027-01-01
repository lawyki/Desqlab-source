// The pictures of statistics in an answer: histogram, bars, box plot, cumulative share, pie, and a distribution with a
// shaded probability. One item of a figure (public/figure.js, t: 'stat'), with axes of its own, because its numbers
// stand under bars and not on graph paper. What is drawn is worked out in public/stats.js. No DOM.

import { raised } from './minitex.js'
import { between, distBy, DISTS, normal, outside } from './stats.js'

export const STATS = ['hist', 'bars', 'box', 'cum', 'pie', 'dist']
export const MAX_BARS = 40
const MAX_ROWS = 6
const MAX_FAR = 40

const list = (v, most) => (Array.isArray(v) ? v.slice(0, most) : [])
const six = (v) => Number(Number(v).toPrecision(8))
const real = (v) => (typeof v === 'number' || (typeof v === 'string' && v.trim())) && Number.isFinite(Number(v)) && Math.abs(v) <= 1e12
const words = (v, n) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, n)

// any value -> only what these pictures know, or null
export function cleanStat(raw) {
  if (!STATS.includes(raw.k)) return null
  const size = (v, lo, hi, or) => (real(v) ? Math.max(lo, Math.min(hi, Math.round(v * 100) / 100)) : or)
  const it = { k: raw.k, x: size(raw.x, -200, 400, 1.6), y: size(raw.y, -200, 400, 1.6), w: size(raw.w, 4, 58, 13), h: size(raw.h, 2, 38, 7) }
  for (const [key, n] of [['xl', 40], ['xu', 12], ['yl', 40]]) if (words(raw[key], n)) it[key] = words(raw[key], n)
  if (/^[a-z0-9]{4,8}$/.test(raw.link)) {
    it.link = raw.link // the spreadsheet that it follows, and which picture of it this is
    const of = cleanView(raw.of)
    if (of) it.of = of
  }
  const counts = () => list(raw.n, MAX_BARS).map((v) => (real(v) && v > 0 ? six(v) : 0))
  if (raw.k === 'hist' || raw.k === 'cum') {
    // equal classes: where the first begins, how wide each is, how many are in each
    const n = counts()
    if (!real(raw.x0) || !real(raw.cw) || !(raw.cw > 0) || !n.some(Boolean)) return null
    Object.assign(it, { x0: six(raw.x0), cw: six(raw.cw), n })
    if (raw.share && raw.k === 'hist') it.share = true // per cent instead of how many
    const [m, s] = list(raw.normal, 2)
    if (raw.k === 'hist' && real(m) && real(s) && s > 0) it.normal = [six(m), six(s)]
  } else if (raw.k === 'bars' || raw.k === 'pie') {
    const n = counts()
    if (!n.some(Boolean)) return null
    Object.assign(it, { n, names: n.map((_, i) => words(raw.names?.[i], 24)) })
    if (raw.share && raw.k === 'bars') it.share = true
  } else if (raw.k === 'box') {
    // each row: [min, Q1, median, Q3, max], its name, and the values that stand apart
    it.rows = list(raw.rows, MAX_ROWS).flatMap((r) => {
      const five = list(r?.five, 5)
      if (five.length < 5 || !five.every(real) || five.some((v, i) => i && Number(v) < Number(five[i - 1]))) return []
      const far = list(r.far, MAX_FAR).filter(real).map(six)
      return [{ ...(words(r.name, 24) && { name: words(r.name, 24) }), five: five.map(six), ...(far.length && { far }) }]
    })
    if (!it.rows.length) return null
  } else {
    it.d = raw.d
    it.p = list(raw.p, 3).map((v) => (real(v) ? Number(Number(v).toPrecision(12)) : NaN))
    if (!drawable(it)) return null
    for (const e of ['from', 'to']) if (real(raw[e])) it[e] = six(raw[e]) // without an end it goes on for ever
    if (it.from > it.to) return null
    if (raw.out && it.from != null && it.to != null) it.out = true // the two tails and not what is between
    if (raw.cum) it.cum = true // P(X ≤ x) as a curve
    if (raw.quiet) it.quiet = true // the size of the shaded part is not written
  }
  return it
}

// how a picture is made of a spreadsheet (public/sheet.js, sheet.v). m: which, x: the column (-1 all of them), n: the
// column that says how many of each (-1 none), w and s: the width and start of the classes, sh: per cent, nc: the normal curve,
// far: outliers are not drawn apart; and for a distribution d, p, i: the kind of interval, a and b: its edges, cum
export const VIEWS = ['points', 'joined', 'res', 'hist', 'bars', 'box', 'pie', 'cum', 'dist']
export const INTERVALS = ['le', 'in', 'out', 'ge']
export function cleanView(raw) {
  if (!raw || typeof raw !== 'object' || !VIEWS.includes(raw.m)) return null
  const v = { m: raw.m }
  if (raw.m === 'dist') {
    v.d = raw.d
    v.p = list(raw.p, 3).map((x) => (real(x) ? Number(Number(x).toPrecision(12)) : NaN))
    if (!drawable(v)) return null
    if (INTERVALS.includes(raw.i)) v.i = raw.i
    for (const e of ['a', 'b']) if (real(raw[e])) v[e] = six(raw[e])
    if (raw.cum) v.cum = 1
    return v
  }
  for (const c of ['x', 'n']) if (Number.isInteger(raw[c]) && raw[c] >= -1 && raw[c] < 10) v[c] = raw[c]
  if (real(raw.w) && raw.w > 0) v.w = six(raw.w)
  if (real(raw.s)) v.s = six(raw.s)
  for (const k of ['sh', 'nc', 'far']) if (raw[k]) v[k] = 1
  return v
}

export const distOf = (it) => distBy(it.d, it.p)
// a picture needs a hill of some width: not every distribution that can be calculated with has one
function drawable(it) {
  const d = distOf(it)
  return Boolean(d) && (d.whole || Number.isFinite(d.inv(0.75) - d.inv(0.25)) && d.inv(0.75) > d.inv(0.25)) && viewOf({ k: 'dist', ...it }).hi < 1e13
}
// the shaded probability, or null when nothing is shaded
export const shareOf = (it) => (it.from == null && it.to == null ? null : it.out ? outside(distOf(it), it.from, it.to) : between(distOf(it), it.from ?? -Infinity, it.to ?? Infinity))

const round = (v) => Number(v.toPrecision(10))
// The whole numbers that get a bar between two edges, and how many each stands for: every one, or evenly chosen ones
// where there are more than a picture can show. A distribution can have millions, and anyone can ask for its picture.
const MAX_WHOLE = 1200
function wholes(lo, hi) {
  const by = Math.max(1, Math.ceil((hi - lo) / MAX_WHOLE))
  return { by, at: Array.from({ length: Math.max(0, Math.ceil((hi - lo - 0.5) / by)) }, (_, i) => lo + 0.5 + i * by) }
}
// a step that is easy to read: 1, 2 or 5 times a power of ten
export function easyStep(range, parts) {
  const raw = range / parts
  const p = 10 ** Math.floor(Math.log10(raw))
  return round([1, 2, 5, 10].map((k) => k * p).find((s) => s >= raw * 0.999))
}
const steps = (lo, hi, step) => Array.from({ length: Math.min(60, Math.floor(hi / step + 1e-9) - Math.ceil(lo / step - 1e-9) + 1) }, (_, i) => round((Math.ceil(lo / step - 1e-9) + i) * step))

// from where to where the picture goes: across, and up from 0
export function viewOf(it) {
  if (it.k === 'hist' || it.k === 'cum') {
    const all = it.n.reduce((s, v) => s + v, 0)
    const up = it.k === 'cum' ? 100 : Math.max(...it.n, it.normal ? (all * it.cw) / (it.normal[1] * Math.sqrt(2 * Math.PI)) : 0) * (it.share ? 100 / all : 1)
    return { lo: it.x0, hi: it.x0 + it.n.length * it.cw, up }
  }
  if (it.k === 'bars') return { lo: 0, hi: it.n.length, up: Math.max(...it.n) * (it.share ? 100 / it.n.reduce((s, v) => s + v, 0) : 1) }
  if (it.k === 'box') {
    const all = it.rows.flatMap((r) => [...r.five, ...(r.far || [])])
    const [lo, hi] = [Math.min(...all), Math.max(...all)]
    const step = easyStep(hi - lo || Math.abs(lo) || 1, 8)
    return { lo: round(Math.floor(lo / step) * step), hi: round(Math.max(Math.ceil(hi / step), Math.floor(lo / step) + 1) * step), step }
  }
  const d = distOf(it)
  let [lo, hi] = [d.inv(0.001), d.inv(0.999)]
  const mid = d.inv(0.5)
  const near = d.whole ? Math.max(d.sd, 0.5) : d.inv(0.75) - d.inv(0.25)
  if (it.d === 'normal') [lo, hi] = [d.mean - 4 * d.sd, d.mean + 4 * d.sd]
  else if (it.d === 'uniform') [lo, hi] = [it.p[0] - near / 2, it.p[1] + near / 2]
  else if (it.d === 'beta') [lo, hi] = [0, 1]
  else {
    // thin tails that go on for long would make a line of the hill
    ;[lo, hi] = [Math.max(lo, mid - 6 * near), Math.min(hi, mid + 6 * near)]
    if (lo > 0 && lo < 0.35 * hi && d.below(0) === 0) lo = 0
    if (d.below(-1e-9) === 0) lo = Math.max(0, lo)
  }
  // an edge that was set is in the picture, unless it is so far out that the hill would be a line
  for (const e of [it.from, it.to]) if (e != null && Math.abs(e - mid) < 8 * near) (lo = Math.min(lo, e)), (hi = Math.max(hi, e))
  if (d.whole) {
    lo = Math.max(0, Math.floor(lo - 0.5 * near)) - 0.5
    hi = Math.ceil(hi + 0.5 * near) + 0.5
    if (it.d === 'binomial') hi = Math.min(it.p[0] + 0.5, hi)
    if (it.d === 'hyper') hi = Math.min(Math.min(it.p[1], it.p[2]) + 0.5, hi)
  }
  if (it.cum) return { lo, hi, up: 1 }
  let up = 0
  if (d.whole) for (const k of wholes(lo, hi).at) up = Math.max(up, d.at(k))
  else {
    // a curve that goes up without end at an edge is cut
    const ys = Array.from({ length: 241 }, (_, i) => d.at(lo + ((hi - lo) * i) / 240))
    const tall = [ys[0], ys[240]].some((y) => y === Infinity)
    up = Math.max(...(tall ? ys.slice(4, 237) : ys).filter(Number.isFinite), it.d === 'normal' ? d.at(d.mean) : 0)
  }
  return { lo, hi, up }
}

const TINT = 0.22
const PIE = [0, 5, 4, 1, 2, 3] // colours of figure.js, neighbours far apart
export const percent = (share) => {
  const v = share * 100
  const text = v > 0 && v < 0.05 ? '< 0,1' : v < 100 && v > 99.95 ? '> 99,9' : String(Number(v.toFixed(1))).replace('.', ',')
  return `${text} %`
}

// kit: the pens of figure.js { X, Y, INK, SOFT, colors, fmt, plainText, head, tickText }
export function drawStat(it, kit) {
  const { X, Y, INK, SOFT, colors, fmt, plainText, head, tickText } = kit
  const main = colors[0]
  const [l, r, t, b] = [X(it.x), X(it.x + it.w), Y(it.y + it.h), Y(it.y)]
  if (it.k === 'pie') return pie(it, kit, [l, r, t, b])
  const V = viewOf(it)
  const px = (v) => l + ((v - V.lo) / (V.hi - V.lo)) * (r - l)
  let s = ''
  let py = null
  if (it.k !== 'box') {
    // whole numbers up the side where things are counted
    const count = ['hist', 'bars'].includes(it.k) && !it.share && it.n.every(Number.isInteger)
    const step = it.k === 'cum' ? 20 : Math.max(count ? 1 : 0, easyStep(V.up, Math.max(2, Math.min(6, (b - t) / 26))))
    const top = Math.ceil(V.up / step - 1e-9) * step
    py = (v) => b - (v / top) * (b - t)
    for (const v of steps(0, top, step)) {
      if (v) s += `<path d="M${fmt(l)} ${fmt(py(v))}H${fmt(r)}" stroke="#cdd5e1" stroke-width="0.8"/>`
      s += plainText(tickText(v) + (it.k === 'cum' || it.share ? ' %' : ''), l - 7, py(v), { size: 10, anchor: 'end' })
    }
  }
  // very narrow ones have no outline: it would be all there is to see
  const bar = (x1, x2, y, on = true) => `<path d="M${fmt(x1)} ${fmt(b)}V${fmt(y)}H${fmt(x2)}V${fmt(b)}" fill="${main}" ${x2 - x1 < 5 ? `fill-opacity="${on ? 0.7 : 0.25}"` : `fill-opacity="${on ? TINT : 0}" stroke="${main}" stroke-width="1.3" stroke-linejoin="round"`}/>`
  const path = (pts, more) => `<path d="${pts.map((p, i) => `${i ? 'L' : 'M'}${fmt(p[0])} ${fmt(p[1])}`).join('')}" ${more}/>`
  const curve = `fill="none" stroke="${main}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"`
  let marks = null // the numbers under the axis: [value, text]
  if (it.k === 'hist') {
    const all = it.n.reduce((a, v) => a + v, 0)
    const f = it.share ? 100 / all : 1
    s += it.n.map((v, i) => (v ? bar(px(it.x0 + i * it.cw), px(it.x0 + (i + 1) * it.cw), py(v * f)) : '')).join('')
    if (it.normal) {
      const d = normal(...it.normal)
      s += path(Array.from({ length: 121 }, (_, i) => V.lo + ((V.hi - V.lo) * i) / 120).map((x) => [px(x), py(d.at(x) * all * it.cw * f)]), curve.replace(main, colors[1]))
    }
    marks = it.n.map((_, i) => it.x0 + i * it.cw).concat(V.hi).map((v) => [round(v), tickText(round(v))])
  } else if (it.k === 'cum') {
    const all = it.n.reduce((a, v) => a + v, 0)
    let sum = 0
    const pts = [[px(it.x0), b], ...it.n.map((v, i) => [px(it.x0 + (i + 1) * it.cw), py((100 * (sum += v)) / all)])]
    s += path(pts, curve) + pts.map((p) => `<circle cx="${fmt(p[0])}" cy="${fmt(p[1])}" r="2.6" fill="${main}"/>`).join('')
    marks = it.n.map((_, i) => it.x0 + i * it.cw).concat(V.hi).map((v) => [round(v), tickText(round(v))])
  } else if (it.k === 'bars') {
    const all = it.n.reduce((a, v) => a + v, 0)
    const room = (r - l) / it.n.length
    s += it.n.map((v, i) => (v ? bar(l + room * (i + 0.18), l + room * (i + 0.82), py(it.share ? (100 * v) / all : v)) : '')).join('')
    marks = it.names.map((n, i) => [i + 0.5, n])
  } else if (it.k === 'box') {
    const named = it.rows.some((q) => q.name)
    const high = (b - t) / it.rows.length
    for (const v of steps(V.lo, V.hi, V.step)) s += `<path d="M${fmt(px(v))} ${fmt(t)}V${fmt(b)}" stroke="#cdd5e1" stroke-width="0.8"/>`
    it.rows.forEach((q, i) => {
      const y = t + high * (i + 0.5)
      const half = Math.min(26, high * 0.3)
      const [lo, q1, m, q3, hi] = q.five.map(px)
      const v = (x, d) => `M${fmt(x)} ${fmt(y - d)}V${fmt(y + d)}`
      s += `<path d="M${fmt(q1)} ${fmt(y - half)}H${fmt(q3)}V${fmt(y + half)}H${fmt(q1)}Z" fill="${main}" fill-opacity="${TINT}" stroke="${main}" stroke-width="1.5" stroke-linejoin="round"/>`
      s += `<path d="${v(lo, half * 0.5)}${v(hi, half * 0.5)}M${fmt(lo)} ${fmt(y)}H${fmt(q1)}M${fmt(q3)} ${fmt(y)}H${fmt(hi)}" fill="none" stroke="${main}" stroke-width="1.5"/><path d="${v(m, half)}" stroke="${INK}" stroke-width="2"/>`
      s += (q.far || []).map((x) => `<circle cx="${fmt(px(x))}" cy="${fmt(y)}" r="2.8" fill="#fff" stroke="${main}" stroke-width="1.4"/>`).join('')
      if (named) s += plainText(q.name || '', l - 7, y, { size: 11, anchor: 'end' })
    })
    marks = steps(V.lo, V.hi, V.step).map((v) => [v, tickText(v)])
  } else {
    const d = distOf(it)
    const [lo, hi] = [it.from ?? -Infinity, it.to ?? Infinity]
    const share = shareOf(it)
    const inside = (x) => (it.out ? x <= lo || x >= hi : x >= lo && x <= hi)
    const top = (y) => Math.max(t - 4, py(Math.min(y, 1e9)))
    if (it.cum) {
      const F = (x) => [px(x), py(d.below(x))]
      let at = Array.from({ length: 161 }, (_, i) => F(V.lo + ((V.hi - V.lo) * i) / 160))
      if (d.whole) {
        at = [F(V.lo)]
        for (const k of wholes(V.lo, V.hi).at) at.push([px(k), at.at(-1)[1]], F(k))
        at.push([r, at.at(-1)[1]])
      }
      // how high it is at the edges
      for (const e of [it.from, it.to]) if (e != null && e > V.lo && e < V.hi) s += `<path d="M${fmt(l)} ${fmt(F(e)[1])}H${fmt(px(e))}V${fmt(b)}" fill="none" stroke="${main}" stroke-width="1.2" stroke-dasharray="4 3"/><circle cx="${fmt(px(e))}" cy="${fmt(F(e)[1])}" r="3" fill="${main}"/>`
      s += path(at, curve)
    } else if (!d.whole) {
      const at = (x1, x2, n) => Array.from({ length: n + 1 }, (_, i) => x1 + ((x2 - x1) * i) / n).map((x) => [px(x), top(d.at(x))])
      const parts = share == null ? [] : it.out ? [[V.lo, Math.min(lo, V.hi)], [Math.max(hi, V.lo), V.hi]] : [[Math.max(lo, V.lo), Math.min(hi, V.hi)]]
      for (const [x1, x2] of parts) if (x2 > x1) s += path([[px(x1), b], ...at(x1, x2, 80), [px(x2), b]], `fill="${main}" fill-opacity="${TINT}"`)
      if (share != null) for (const e of [lo, hi]) if (e > V.lo && e < V.hi) s += `<path d="M${fmt(px(e))} ${fmt(b)}V${fmt(top(d.at(e)))}" stroke="${main}" stroke-width="1.5"/>`
      // the corners of an even one stand where they are
      if (it.d === 'uniform') s += path([[l, b], [px(it.p[0]), b], [px(it.p[0]), py(d.at(it.p[0]))], [px(it.p[1]), py(d.at(it.p[0]))], [px(it.p[1]), b], [r, b]], curve)
      else s += path(at(V.lo, V.hi, 240), curve)
    } else {
      const all = wholes(V.lo, V.hi)
      const wide = (r - l) / (V.hi - V.lo)
      const gap = wide > 9 ? wide * 0.12 : 0
      for (const k of all.at) if (d.at(k) > 0) s += bar(px(k - 0.5) + gap, px(Math.min(V.hi, k - 0.5 + all.by)) - gap, py(d.at(k)), share != null && inside(k))
    }
    const step = Math.max(d.whole ? 1 : 0, easyStep(V.hi - V.lo, 9))
    marks = steps(V.lo, V.hi, step).map((v) => [v, tickText(v)])
    // over the hill, where nothing is drawn
    if (share != null && !it.quiet) s += plainText(`${sayOf(it)} ≈ ${tickText(Number(share.toPrecision(4)))}`, (l + r) / 2, t - 14, { size: 13, color: INK })
  }
  s += `<path d="M${fmt(l)} ${fmt(b)}H${fmt(r + 8)}${py ? `M${fmt(l)} ${fmt(b)}V${fmt(t - 6)}` : ''}" stroke="${INK}" stroke-width="1.4" fill="none"/>`
  if (it.k !== 'bars') s += head(r + 13, b, 0, 8)
  if (py) s += head(l, t - 11, -Math.PI / 2, 8)
  // every number that has room; words are cut before they touch
  const every = it.k === 'bars' ? 1 : Math.max(1, Math.ceil(Math.max(...marks.map(([, x]) => x.length * 5.8 + 9)) / ((r - l) / Math.max(1, marks.length - 1))))
  const room = it.k === 'bars' ? Math.floor((r - l) / it.n.length / 5.6) : 99
  marks.forEach(([v, text], i) => {
    if (it.k !== 'bars') s += `<path d="M${fmt(px(v))} ${fmt(b)}V${fmt(b + 4)}" stroke="${INK}" stroke-width="1"/>`
    if (i % every === 0 && text) s += plainText(text.length > room ? `${text.slice(0, Math.max(1, room - 1))}…` : text, px(v), b + 13, { size: 10 })
  })
  const name = [it.xl, it.xu && `(${it.xu})`].filter(Boolean).join(' ')
  if (name) s += plainText(raised(name), r + 14, b + 30, { size: 12, anchor: 'end', color: SOFT })
  if (it.yl && py) s += plainText(raised(it.yl), l + 11, t - 13, { size: 12, anchor: 'start', color: SOFT })
  return s
}

// P(85 ≤ X ≤ 120)
export function sayOf(it) {
  const n = (v) => String(v).replace('-', '−').replace('.', ',')
  if (it.out) return `P(X ≤ ${n(it.from)}) + P(X ≥ ${n(it.to)})`
  if (it.from != null && it.from === it.to) return `P(X = ${n(it.from)})`
  return `P(${it.from != null && it.to != null ? `${n(it.from)} ≤ X ≤ ${n(it.to)}` : it.from != null ? `X ≥ ${n(it.from)}` : `X ≤ ${n(it.to)}`})`
}

function pie(it, { colors, fmt, plainText, INK }, [l, , t, b]) {
  const all = it.n.reduce((a, v) => a + v, 0)
  const R = (b - t) / 2
  const [cx, cy] = [l + R, t + R]
  const at = (a, d) => [cx + d * Math.sin(a), cy - d * Math.cos(a)]
  let s = ''
  let a = 0
  const few = it.n.filter(Boolean).length
  const row = Math.min(22, (b - t) / Math.max(1, few))
  let y = cy - (row * (few - 1)) / 2
  it.n.forEach((v, i) => {
    if (!v) return
    const color = colors[PIE[i % PIE.length]]
    const to = a + (2 * Math.PI * v) / all
    const [p, q] = [at(a, R), at(to, R)]
    const look = `fill="${color}" fill-opacity="${i < PIE.length ? 0.62 : i < 2 * PIE.length ? 0.38 : 0.2}" stroke="#fff" stroke-width="1.6"`
    s += few === 1 ? `<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(R)}" ${look}/>` : `<path d="M${fmt(cx)} ${fmt(cy)}L${fmt(p[0])} ${fmt(p[1])}A${fmt(R)} ${fmt(R)} 0 ${to - a > Math.PI ? 1 : 0} 1 ${fmt(q[0])} ${fmt(q[1])}Z" stroke-linejoin="round" ${look}/>`
    s += `<rect x="${fmt(cx + R + 26)}" y="${fmt(y - 6)}" width="12" height="12" rx="3" ${look}/>` + plainText(`${it.names[i] ? `${it.names[i]}  ` : ''}${percent(v / all)}`, cx + R + 46, y, { size: 12, anchor: 'start', color: INK })
    y += row
    a = to
  })
  return s
}

// "normal distribution with μ = 100 and σ = 15"
const DIST_SAID = { normal: 'normal', binomial: 'binomial', poisson: 'Poisson', t: "Student's t", uniform: 'uniform', exponential: 'exponential', chi2: 'chi-squared', f: 'F', gamma: 'gamma', beta: 'beta', weibull: 'Weibull', lognormal: 'log-normal', logistic: 'logistic', cauchy: 'Cauchy', pascal: 'Pascal (failures before the r-th success)', hyper: 'hypergeometric' }
export const distSaid = (it) => `${DIST_SAID[it.d]} distribution with ${DISTS[it.d].p.map(([k], i) => `${k} = ${it.p[i]}`).join(', ')}`

// for the grader: what the picture shows, in numbers
export function describeStat(it) {
  const of = it.xl ? ` of ${it.xl}${it.xu ? ` (${it.xu})` : ''}` : ''
  if (it.k === 'hist' || it.k === 'cum') {
    const rows = it.n.map((v, i) => `${round(it.x0 + i * it.cw)} to ${round(it.x0 + (i + 1) * it.cw)}: ${v}`).join(', ')
    return `${it.k === 'hist' ? 'histogram' : 'graph of the cumulative share'}${of}, how many in each class (the lower edge belongs to it): ${rows}${it.share ? '; drawn as per cent' : ''}${it.normal ? `; with the curve of the normal distribution with mean ${it.normal[0]} and standard deviation ${it.normal[1]}` : ''}`
  }
  if (it.k === 'bars' || it.k === 'pie') return `${it.k === 'bars' ? 'bar chart' : 'pie chart'}${of}: ${it.n.map((v, i) => `${it.names[i] || i + 1}: ${v}`).join(', ')}${it.share ? '; drawn as per cent' : ''}`
  if (it.k === 'box') return `box plot${of}: ${it.rows.map((r) => `${r.name ? r.name + ': ' : ''}whiskers from ${r.five[0]} to ${r.five[4]}, lower quartile ${r.five[1]}, median ${r.five[2]}, upper quartile ${r.five[3]}${r.far ? `, drawn apart as outliers ${r.far.join(', ')}` : ''}`).join('; ')}`
  const share = shareOf(it)
  return `${it.cum ? 'cumulative curve P(X ≤ x) of the ' : ''}${distSaid(it)}${share == null ? '' : `, ${it.cum ? 'marked' : 'shaded'} ${sayOf(it).replace(/,/g, '.')} = ${Number(share.toPrecision(4))}${it.quiet ? ' (the number is not written on the picture)' : ' (worked out by Desq and written on the picture)'}`}`
}

// one of these pictures as a whole figure, with room for its words
export function statFigure(raw) {
  const it = cleanStat(raw)
  if (!it) return null
  const long = it.k === 'box' ? Math.max(0, ...it.rows.map((r) => (r.name || '').length)) * 6.2 : it.k === 'pie' ? 0 : 38
  const x = Math.round(Math.max(it.k === 'pie' ? 0.3 : 0.8, long / 24 + 0.5) * 10) / 10
  const h = raw.h ? it.h : it.k === 'box' ? Math.max(3.2, it.rows.length * 2.1) : it.k === 'pie' ? 7 : 7.4
  const [below, above] = it.k === 'pie' ? [0.3, 0.3] : [it.xl || it.xu ? 1.7 : 0.9, it.k === 'box' ? 0.2 : 1.1]
  return { v: 1, w: Math.round((x + it.w + 1) * 10) / 10, h: Math.round((h + below + above) * 10) / 10, items: [{ t: 'stat', id: 's1', ...it, x, y: below, h }] }
}
