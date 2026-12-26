// Figures: drawings with meaning (a force diagram, a circuit, a ray diagram, a measured graph, a wave), stored as
// JSON and drawn as SVG. Shared by the page (the Figure editor, public/figureui.js), the Worker and the local server
// (/figure.svg draws one for an <img>), the grader (server/grade.mjs reads the figure as a list and checks it against
// the marking guidelines), and the task files (mdconv.js: a "## Figure" section holds the JSON on one line).
//
// A figure sits in any task HTML (statement or answer) as <img src="/figure.svg?f=<the JSON>" alt="Figure: ...">,
// exactly like a formula sits there as /math.svg?latex=. Nothing else is needed to save, sync, print or grade it.
//
// Coordinates are grid units with y up (one unit = 24 px when drawn); directions are degrees counter-clockwise from
// the right: 0 right, 90 up, 180 left, 270 down. Plain JavaScript, no DOM.

import { isTex, texSvg, measure } from './minitex.js'
import { tryRead, trace, varOf, lettersOf, isParam, MAX_FORMULA } from './realfn.js'

export const UNIT = 24
const PAD = 14
export const MAX_JSON = 6000
export const MAX_LETTERS = 8
export const MAX_ITEMS = 160
export const MAX_CURVES = 12 // twice what the graph builder draws: each one costs hundreds of values, and anyone can ask for a picture
export const TOLERANCE = 10 // degrees: a direction further off than this is wrong
export const COMPONENTS = ['battery', 'source', 'resistor', 'lamp', 'capacitor', 'diode', 'switch', 'ammeter', 'voltmeter']
export const COMPONENT_NAME = { battery: 'battery', source: 'voltage source', resistor: 'resistor', lamp: 'lamp', capacitor: 'capacitor', diode: 'diode', switch: 'switch', ammeter: 'ammeter', voltmeter: 'voltmeter' }
const TYPES = ['body', 'point', 'arrow', 'line', 'poly', 'incline', 'angle', 'axes', 'data', 'fit', 'curve', 'area', 'circle', 'arc', 'text', 'comp', 'wire', 'ray', 'mirror', 'interface', 'lens', 'wave']
const EXTRAS = ['h0', 'h1', 'h2', 'm0', 'm1', 'm2', 'b0', 'b1', 'b2', 'o', 'i']
const ARROW_KINDS = ['force', 'velocity', 'acceleration', 'vector', 'other']
export const MAX_CORNERS = 12
export const MAX_TEXT = 160
export { isTex }
export const sizeOf = (it) => it.s || (it.m ? 16 : 14) // of a text
// how a thing can look (the number keys of the Figure editor): its colour (`c`, 0 is ink), dashed, thick, shaded
export const INK_COLORS = ['#1d2433', '#2f6bd8', '#c62a47', '#1c8248', '#7a4fd0', '#d4621c']
export const COLOR_NAMES = ['black', 'blue', 'red', 'green', 'violet', 'orange']
export const LOOKS = {
  dash: ['line', 'poly', 'circle', 'arc', 'arrow', 'wave', 'body'],
  bold: ['line', 'poly', 'circle', 'arc', 'arrow', 'wave', 'body', 'incline', 'wire', 'ray', 'angle'],
  fill: ['poly', 'circle', 'body'],
}
export const canLook = (it, k) => (k === 'c' ? !['axes', 'data', 'fit', 'curve', 'area', 'interface'].includes(it.t) : LOOKS[k].includes(it.t))

// ---------------------------------------------------------------- numbers and angles
const r2 = (v) => Math.round(v * 100) / 100
const r4 = (v) => Math.round(v * 1e4) / 1e4
const num = (v, lo, hi, dflt) => {
  const n = Number(v)
  return Number.isFinite(n) ? r2(Math.max(lo, Math.min(hi, n))) : dflt
}
export const norm360 = (a) => ((Number(a) % 360) + 360) % 360
// the smallest difference of two directions, 0..180
export const angDiff = (a, b) => {
  const d = Math.abs(norm360(a) - norm360(b))
  return d > 180 ? 360 - d : d
}
const rad = (d) => (d * Math.PI) / 180
const p6 = (v) => Number(Number(v).toPrecision(6))
const fmt = (v, d = 2) => String(Number(Number(v).toFixed(d)))
// an angle in degrees as it is written on a figure: 30°, or in radians π/6 (0.52 rad when it is no plain part of π)
export function angText(d, radians = false) {
  if (!radians) return `${fmt(d, 1)}°`
  if (Math.abs(d) < 0.005) return '0'
  const minus = d < 0 ? '−' : ''
  for (const n of [1, 2, 3, 4, 5, 6, 8, 10, 12]) {
    const k = Math.round((Math.abs(d) * n) / 180)
    if (k && Math.abs(Math.abs(d) - (k * 180) / n) < 0.011) return `${minus}${k === 1 ? '' : k}π${n === 1 ? '' : '/' + n}`
  }
  return `${fmt(rad(d))} rad`
}
// what someone typed for an angle -> degrees, or null: 30, 30°, 22,5, π/6, 2pi/3, 0.5 rad. A bare number is in the
// figure's own unit; one too large for radians was meant in degrees.
export function parseAngle(text, radians = false) {
  const t = String(text ?? '').toLowerCase().replace(/[\s*·]/g, '').replace(/−/g, '-').replace(/,/g, '.').replace(/\\?pi/g, 'π')
  const m = t.match(/^(-?)(\d*\.?\d*)(π?)(?:\/(\d+\.?\d*))?(°|deg|rad)?$/)
  if (!m || (!m[3] && !/\d/.test(m[2]))) return null
  const v = ((m[1] ? -1 : 1) * (m[2] ? Number(m[2]) : 1) * (m[3] ? Math.PI : 1)) / (m[4] ? Number(m[4]) : 1)
  const inRad = m[5] ? m[5] === 'rad' : Boolean(m[3]) || (radians && Math.abs(v) <= 2 * Math.PI + 1e-9)
  const d = inRad ? (v * 180) / Math.PI : v
  return Number.isFinite(d) && Math.abs(d) <= 720 ? d : null
}
const str = (v, max = 24) => String(v ?? '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, max)

// ---------------------------------------------------------------- labels
// "F_μ", "F_{\mu}", "F_mu" -> the same label; for comparing what the guidelines name with what the figure says
const GREEK = { alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', theta: 'θ', lambda: 'λ', mu: 'μ', nu: 'ν', rho: 'ρ', sigma: 'σ', tau: 'τ', phi: 'φ', omega: 'ω', Delta: 'Δ', Omega: 'Ω' }
export function labelKey(s) {
  let t = String(s ?? '').trim()
  t = t.replace(/\\([A-Za-z]+)/g, (m, w) => GREEK[w] || w)
  t = t.replace(/_(?:\{([^}]*)\}|(\S+))/g, (m, a, b) => '_' + (a ?? b))
  t = t.replace(/_([A-Za-z]+)/g, (m, w) => '_' + (GREEK[w] || w))
  t = t.replace(/^([A-Za-z])(mu|my)$/i, (m, a) => a + 'μ')
  return t.replace(/[\s_{}\\$]/g, '').replace(/[→⃗]/g, '')
}
export const sameLabel = (a, b) => labelKey(a) !== '' && (labelKey(a) === labelKey(b) || labelKey(a).toLowerCase() === labelKey(b).toLowerCase())
// a label as shown: "F_μ" -> F with μ below; "\mu" -> μ
function labelParts(s) {
  const t = String(s ?? '').replace(/\\([A-Za-z]+)/g, (m, w) => GREEK[w] || w)
  const m = t.match(/^([^_^]*)(?:_(?:\{([^}]*)\}|(\S+)))?$/)
  if (!m) return { main: t, sub: '' }
  const sub = (m[2] ?? m[3] ?? '').replace(/^([A-Za-z]+)$/, (w) => GREEK[w] || w)
  return { main: m[1], sub }
}

// ---------------------------------------------------------------- cleaning (every figure that comes in goes through here)
const KEY = /^[a-z0-9]{4,8}$/
const pt = (p) => [num(p?.[0], -200, 400, 0), num(p?.[1], -200, 400, 0)]
// any value -> a figure made only of the known fields within their ranges, or null when nothing is left
export function clean(input) {
  let f = input
  if (typeof f === 'string') {
    if (f.length > MAX_JSON * 2) return null
    try {
      f = JSON.parse(f)
    } catch {
      return null
    }
  }
  if (!f || typeof f !== 'object' || !Array.isArray(f.items)) return null
  const out = { v: 1, w: num(f.w, 4, 60, 16), h: num(f.h, 3, 40, 10), items: [] }
  // what is shown of the page, in its pixels [x, y, w, h]: the builders cut the empty edges off (cropOf in figureui.js)
  if (Array.isArray(f.crop) && f.crop.length === 4 && f.crop.every((v) => Number.isFinite(Number(v))) && f.crop[2] >= 24 && f.crop[3] >= 24) out.crop = f.crop.map((v) => Math.round(num(v, -4800, 4800, 0)))
  const title = str(f.title, 60)
  if (title) out.title = title
  if (f.rad) out.rad = true // angles are written in radians
  const ids = new Set()
  let n = 0
  for (const raw of f.items.slice(0, MAX_ITEMS)) {
    if (!raw || !TYPES.includes(raw.t)) continue
    let id = str(raw.id, 12).replace(/[^A-Za-z0-9_-]/g, '')
    while (!id || ids.has(id)) id = raw.t[0] + ++n
    ids.add(id)
    const it = { t: raw.t, id }
    const label = str(raw.label, 80)
    const X = (k, d = 0) => num(raw[k], -200, 400, d)
    switch (raw.t) {
      case 'body':
        Object.assign(it, { x: X('x'), y: X('y'), w: num(raw.w, 0.4, 20, 2), h: num(raw.h, 0.4, 20, 1.2), rot: r2(norm360(num(raw.rot, -720, 720, 0))) })
        break
      case 'point':
        Object.assign(it, { x: X('x'), y: X('y') })
        break
      case 'arrow':
        if (raw.from != null && str(raw.from, 12)) it.from = str(raw.from, 12)
        Object.assign(it, { x: X('x'), y: X('y'), dir: r2(norm360(num(raw.dir, -720, 720, 0))), len: num(raw.len, 0.2, 40, 2) })
        if (raw.lock) it.lock = true // its direction was set by hand and stays
        if (ARROW_KINDS.includes(raw.kind) && raw.kind !== 'force') it.kind = raw.kind
        break
      case 'line':
      case 'mirror':
      case 'interface':
        Object.assign(it, { x1: X('x1'), y1: X('y1'), x2: X('x2', 2), y2: X('y2') })
        if (raw.t === 'line' && raw.surface) it.surface = true
        if (raw.t === 'line' && [1, 2].includes(raw.ends)) it.ends = raw.ends // arrowheads: at its end, at both
        if (raw.t === 'line' && [1, 2, 3].includes(raw.ticks)) it.ticks = raw.ticks // marks of equal length
        if (raw.t === 'interface') {
          const n1 = str(raw.n1, 12)
          const n2 = str(raw.n2, 12)
          if (n1) it.n1 = n1
          if (n2) it.n2 = n2
        }
        break
      case 'incline':
        Object.assign(it, { x: X('x'), y: X('y'), len: num(raw.len, 1, 60, 8), angle: num(raw.angle, 1, 80, 30) })
        if (raw.left) it.left = true
        if (raw.lock) it.lock = true // its angle was set by hand and stays
        if (raw.plain) it.plain = true // the triangle alone: no ground, no shade, no angle mark
        break
      case 'poly': {
        // a triangle or another shape with corners, and what is written at them. Its places have four decimals, so
        // that an angle that was set stays that angle.
        const pts = (Array.isArray(raw.pts) ? raw.pts : []).slice(0, MAX_CORNERS).map((p) => [0, 1].map((k) => (Number.isFinite(Number(p?.[k])) ? r4(Math.max(-200, Math.min(400, Number(p[k])))) : 0)))
        if (pts.length < 3) continue
        it.pts = pts
        const list = (k, of) => {
          const l = Array.isArray(raw[k]) ? pts.map((_, i) => of(raw[k][i])) : []
          if (l.some(Boolean)) it[k] = l
        }
        list('names', (v) => str(v, 40))
        list('sides', (v) => str(v, 80))
        list('ang', (v) => (v === true || v === 1 ? 1 : (v && str(v, 40)) || 0)) // 1: the angle's size, a text: that text
        if (pts.length === 3) list('lock', (v) => (Number(v) > 0 && Number(v) < 180 ? r4(v) : 0))
        if (pts.length === 3 && Array.isArray(raw.extra)) {
          // what belongs to a triangle and follows it: the height, median and bisector of a corner, the circles
          const extra = EXTRAS.filter((x) => raw.extra.includes(x))
          if (extra.length) it.extra = extra
        }
        if (pts.length === 4 && raw.rect) it.rect = true
        break
      }
      case 'angle':
        Object.assign(it, { x: X('x'), y: X('y'), a1: r2(norm360(num(raw.a1, -720, 720, 0))), a2: r2(norm360(num(raw.a2, -720, 720, 30))), r: num(raw.r, 0.3, 20, 1.2) })
        break
      case 'axes':
        Object.assign(it, {
          x: X('x', 1), y: X('y', 1), w: num(raw.w, 2, 58, 12), h: num(raw.h, 2, 38, 7),
          xl: str(raw.xl, 12) || 'x', xu: str(raw.xu, 12), yl: str(raw.yl, 12) || 'y', yu: str(raw.yu, 12),
          xmin: num(raw.xmin, -1e6, 1e6, 0), xmax: num(raw.xmax, -1e6, 1e6, 10), ymin: num(raw.ymin, -1e6, 1e6, 0), ymax: num(raw.ymax, -1e6, 1e6, 10),
        })
        if (!(it.xmax > it.xmin)) it.xmax = it.xmin + 1
        if (!(it.ymax > it.ymin)) it.ymax = it.ymin + 1
        // graph paper (the graph builder, public/graphui.js): a grid, axes that cross at zero, a step of one's own
        if (raw.graph) {
          it.graph = true
          if (raw.nogrid) it.nogrid = true
          if (KEY.test(raw.link)) it.link = raw.link // the spreadsheet of a calculator that it follows (public/sheet.js)
          for (const [lo, hi, step] of [['xmin', 'xmax', 'sx'], ['ymin', 'ymax', 'sy']]) {
            const [a, b, s] = [raw[lo], raw[hi], raw[step]].map(Number)
            if (Math.abs(a) <= 1e12 && Math.abs(b) <= 1e12 && p6(b) > p6(a)) (it[lo] = p6(a)), (it[hi] = p6(b))
            const n = (it[hi] - it[lo]) / s
            if (s > 0 && n >= 1 && n <= 50) it[step] = p6(s)
          }
          // the letters of the formulas: [letter, its value, and from where to where its slider goes]
          const seen = new Set()
          const p = (Array.isArray(raw.p) ? raw.p : []).slice(0, MAX_LETTERS).filter((q) => isParam(String(q?.[0])) && !seen.has(q[0]) && seen.add(q[0]) && q.slice(1, 4).length === 3 && q.slice(1, 4).every((v) => Number.isFinite(v) && Math.abs(v) <= 1e9) && q[3] > q[2])
          if (p.length) it.p = p.map((q) => [q[0], p6(q[1]), p6(q[2]), p6(q[3])])
        }
        break
      case 'data':
        it.axes = str(raw.axes, 12)
        it.pts = (Array.isArray(raw.pts) ? raw.pts : []).slice(0, 60).map((p) => [Number(p?.[0]), Number(p?.[1]), str(p?.[2], 12)]).filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1])).map(([a, b, name]) => [p6(a), p6(b), ...(name ? [name] : [])])
        // "2,50" stays as it was typed: its last zero is a measured one
        it.pts.forEach((p) => {
          const typed = raw.pts.find((q) => q?.[0] === p[0] && q?.[1] === p[1] && (str(q?.[2], 12) || '') === (p[2] || ''))?.slice(3, 5).map((t, i) => (typedAs(t, p[i]) ? String(t) : ''))
          if (typed?.some(Boolean)) p.push(...(p[2] ? [] : ['']), ...(typed[1] ? [typed[0], typed[1]] : [typed[0]]))
        })
        if (raw.join) it.join = true
        if (raw.names) it.names = true
        break
      case 'curve':
        // a function's graph: its formula as it was typed, over the whole axis or from one value to another
        it.axes = str(raw.axes, 12)
        it.f = str(raw.f, MAX_FORMULA)
        if (!it.f || out.items.filter((i) => i.t === 'curve').length >= MAX_CURVES) continue
        if (raw.off) it.off = true
        if (Number.isInteger(raw.c) && raw.c >= 0 && raw.c < CURVE_COLORS.length) it.c = raw.c
        for (const k of ['from', 'to']) if (raw[k] != null && raw[k] !== '' && Number.isFinite(Number(raw[k]))) it[k] = p6(raw[k])
        break
      case 'area':
        // between a curve and the horizontal axis
        it.axes = str(raw.axes, 12)
        it.curve = str(raw.curve, 12)
        for (const k of ['from', 'to']) it[k] = Number.isFinite(Number(raw[k])) ? p6(raw[k]) : 0
        if (!(it.to > it.from)) continue
        break
      case 'fit':
        it.axes = str(raw.axes, 12)
        it.data = str(raw.data, 12)
        it.slope = Number.isFinite(Number(raw.slope)) ? Number(Number(raw.slope).toPrecision(6)) : 0
        it.intercept = Number.isFinite(Number(raw.intercept)) ? Number(Number(raw.intercept).toPrecision(6)) : 0
        if (raw.show) it.show = true
        break
      case 'circle':
        Object.assign(it, { x: X('x'), y: X('y'), r: num(raw.r, 0.2, 30, 2) })
        break
      case 'arc':
        Object.assign(it, { x: X('x'), y: X('y'), r: num(raw.r, 0.2, 30, 2), a1: r2(norm360(num(raw.a1, -720, 720, 0))), a2: r2(norm360(num(raw.a2, -720, 720, 90))) })
        break
      case 'text':
        Object.assign(it, { x: X('x'), y: X('y'), text: str(raw.text, MAX_TEXT) })
        if (!it.text) continue
        if (raw.s) it.s = num(raw.s, 8, 48, 14)
        if (raw.m) it.m = true // a letter of mathematics (a quick label), around its place
        break
      case 'comp':
        if (!COMPONENTS.includes(raw.kind)) continue
        Object.assign(it, { kind: raw.kind, x1: X('x1'), y1: X('y1'), x2: X('x2', 2), y2: X('y2') })
        if (raw.kind === 'switch' && raw.open) it.open = true
        break
      case 'wire':
      case 'ray': {
        const pts = (Array.isArray(raw.pts) ? raw.pts : []).slice(0, 40).map(pt)
        if (pts.length < 2) continue
        it.pts = pts
        break
      }
      case 'lens':
        Object.assign(it, { x: X('x'), y: X('y'), h: num(raw.h, 1, 30, 5), kind: raw.kind === 'concave' ? 'concave' : 'convex' })
        if (raw.f != null && Number(raw.f) > 0) it.f = num(raw.f, 0.2, 60, 3)
        break
      case 'wave':
        Object.assign(it, { x: X('x'), y: X('y'), len: num(raw.len, 1, 60, 10), amp: num(raw.amp, 0.1, 10, 1), lambda: num(raw.lambda, 0.3, 60, 4) })
        break
    }
    if (label && !['text', 'data', 'fit', 'curve', 'area', 'wire', 'poly'].includes(raw.t)) it.label = label
    if (Number.isInteger(raw.c) && raw.c > 0 && raw.c < INK_COLORS.length && canLook(it, 'c')) it.c = raw.c
    for (const k of Object.keys(LOOKS)) if (raw[k] && canLook(it, k)) it[k] = true
    out.items.push(it)
  }
  // links that point nowhere are dropped (an arrow then starts where it is drawn)
  const byId = new Map(out.items.map((i) => [i.id, i]))
  for (const it of out.items) {
    if (it.t === 'arrow' && it.from && !['body', 'point'].includes(byId.get(it.from)?.t)) delete it.from
  }
  out.items = out.items.filter((it) => !['data', 'fit', 'curve', 'area'].includes(it.t) || byId.get(it.axes)?.t === 'axes')
  out.items = out.items.filter((it) => it.t !== 'area' || (byId.get(it.curve)?.t === 'curve' && byId.get(it.curve).axes === it.axes))
  if (!out.items.length) return null
  return out
}
export const toJson = (f) => JSON.stringify(f)

// ---------------------------------------------------------------- where things are
const byIdOf = (f) => new Map(f.items.map((i) => [i.id, i]))
// where an arrow starts: the centre of its body or point, else its own x, y
export function arrowStart(a, byId) {
  const from = a.from ? byId.get(a.from) : null
  return from ? [from.x, from.y] : [a.x, a.y]
}
export const arrowEnd = (a, byId) => {
  const [x, y] = arrowStart(a, byId)
  return [x + a.len * Math.cos(rad(a.dir)), y + a.len * Math.sin(rad(a.dir))]
}
// an incline's corners and its directions: up the slope, down the slope, away from the surface
export function inclineGeom(i) {
  const t = rad(i.angle)
  const rise = i.len * Math.tan(t)
  const A = [i.x, i.y]
  const B = [i.x + i.len, i.y]
  const C = i.left ? [i.x, i.y + rise] : [i.x + i.len, i.y + rise]
  const up = i.left ? 180 - i.angle : i.angle
  return { A, B, C, up: norm360(up), down: norm360(up + 180), normal: norm360(i.left ? 90 - i.angle : 90 + i.angle), corner: i.left ? B : A, top: C, low: i.left ? B : A }
}
// a poly's corners in counter-clockwise order? and the angle inside it at corner i
export const isCcw = (pts) => pts.reduce((s, p, i) => s + p[0] * pts[(i + 1) % pts.length][1] - pts[(i + 1) % pts.length][0] * p[1], 0) >= 0
const dirTo = (a, b) => (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI
export function cornerAngle(pts, i) {
  const n = pts.length
  const [p, a, b] = [pts[i], pts[(i + n - 1) % n], pts[(i + 1) % n]]
  const v = norm360(dirTo(p, a) - dirTo(p, b))
  return isCcw(pts) ? v : norm360(360 - v)
}
// where the angle at corner i begins (counter-clockwise), and the direction out of the shape there
export function cornerDirs(pts, i) {
  const n = pts.length
  const from = dirTo(pts[i], pts[(i + (isCcw(pts) ? 1 : n - 1)) % n])
  const size = cornerAngle(pts, i)
  return { from: norm360(from), size, out: norm360(from + size / 2 + 180) }
}
export const centreOf = (pts) => [0, 1].map((k) => pts.reduce((s, p) => s + p[k], 0) / pts.length)
export function insidePoly(pts, [x, y]) {
  let inside = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [a, b] = [pts[i], pts[j]]
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside
  }
  return inside
}
// a triangle's height, median or bisector from corner i: where it meets the opposite side (or its line)
export function cevian(pts, kind, i) {
  const [p, a, b] = [pts[i], pts[(i + 1) % 3], pts[(i + 2) % 3]]
  const L = Math.hypot(b[0] - a[0], b[1] - a[1])
  const [da, db] = [a, b].map((q) => Math.hypot(q[0] - p[0], q[1] - p[1]))
  const t = kind === 'm' ? 0.5 : kind === 'b' ? da / (da + db) : ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (L * L)
  return { at: [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])], t, a, b }
}
// its circle around ('o') or inside ('i'): { at, r }
export function triangleCircle(pts, kind) {
  const [[ax, ay], [bx, by], [cx, cy]] = pts
  const [a, b, c] = [Math.hypot(bx - cx, by - cy), Math.hypot(ax - cx, ay - cy), Math.hypot(ax - bx, ay - by)]
  const area = Math.abs((bx - ax) * (cy - ay) - (cx - ax) * (by - ay)) / 2
  if (kind === 'i') return { at: [(a * ax + b * bx + c * cx) / (a + b + c), (a * ay + b * by + c * cy) / (a + b + c)], r: (2 * area) / (a + b + c) }
  const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by))
  const [u, v, w] = pts.map(([x, y]) => x * x + y * y)
  return { at: [(u * (by - cy) + v * (cy - ay) + w * (ay - by)) / d, (u * (cx - bx) + v * (ax - cx) + w * (bx - ax)) / d], r: (a * b * c) / (4 * area) }
}
const EXTRA_NAME = { h: 'height', m: 'median', b: 'angle bisector', o: 'circumscribed circle', i: 'inscribed circle' }
const shapeName = (it) => {
  if (it.rect) return 'rectangle'
  const n = it.pts.length
  if (n === 3) return it.pts.some((_, i) => Math.abs(cornerAngle(it.pts, i) - 90) < 0.05) ? 'right triangle' : 'triangle'
  return n === 4 ? 'quadrilateral' : `polygon with ${n} corners`
}
const distToSeg = (p, a, b) => {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const L = dx * dx + dy * dy || 1
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L))
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)
}
// the incline a body rests on (the nearest within reach), or the only incline of the figure
export function inclineOf(f, body) {
  const ins = f.items.filter((i) => i.t === 'incline')
  if (!ins.length) return null
  if (!body) return ins.length === 1 ? ins[0] : null
  let best = null
  let bd = Infinity
  for (const i of ins) {
    const g = inclineGeom(i)
    const d = distToSeg([body.x, body.y], g.low, g.top)
    if (d < bd) (bd = d), (best = i)
  }
  return bd <= Math.max(body.w || 1, body.h || 1) * 1.6 + 1 || ins.length === 1 ? best : null
}
// the angles a figure offers for snapping: 0, 30, 45, 60, 90 and their turns, and each incline's own slope
export function snapAngles(f) {
  const out = new Set()
  for (let a = 0; a < 360; a += 15) if (a % 30 === 0 || a % 45 === 0) out.add(a)
  for (const i of (f?.items || []).filter((x) => x.t === 'incline')) {
    const g = inclineGeom(i)
    for (const a of [g.up, g.down, g.normal, g.normal + 180]) out.add(r2(norm360(a)))
  }
  // and the sides of each triangle, with what is square to them
  for (const i of (f?.items || []).filter((x) => x.t === 'poly' && x.pts.length <= 4)) {
    i.pts.forEach((p, k) => {
      const a = dirTo(p, i.pts[(k + 1) % i.pts.length])
      for (const t of [0, 90, 180, 270]) out.add(r2(norm360(a + t)))
    })
  }
  return [...out].sort((a, b) => a - b)
}
export function snapAngle(a, f, within = 6) {
  let best = norm360(a)
  let bd = within
  for (const s of snapAngles(f)) {
    const d = angDiff(a, s)
    if (d <= bd) (bd = d), (best = s)
  }
  return r2(best)
}

// ---------------------------------------------------------------- graphs
export function leastSquares(pts) {
  const n = pts.length
  if (n < 2) return null
  const sx = pts.reduce((a, p) => a + p[0], 0)
  const sy = pts.reduce((a, p) => a + p[1], 0)
  const sxx = pts.reduce((a, p) => a + p[0] * p[0], 0)
  const sxy = pts.reduce((a, p) => a + p[0] * p[1], 0)
  const d = n * sxx - sx * sx
  if (!d) return null
  const slope = (n * sxy - sx * sy) / d
  return { slope: Number(slope.toPrecision(6)), intercept: Number(((sy - slope * sx) / n).toPrecision(6)) }
}
// a nice tick step for a range: 1, 2 or 5 times a power of ten, about 5 ticks
export function niceStep(range) {
  const raw = Math.abs(range) / 5 || 1
  const p = 10 ** Math.floor(Math.log10(raw))
  const m = raw / p
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p
}
// data coordinates -> figure units on axes a, and back
export const toFig = (a, dx, dy) => [a.x + ((dx - a.xmin) / (a.xmax - a.xmin)) * a.w, a.y + ((dy - a.ymin) / (a.ymax - a.ymin)) * a.h]
export const toData = (a, fx, fy) => [a.xmin + ((fx - a.x) / a.w) * (a.xmax - a.xmin), a.ymin + ((fy - a.y) / a.h) * (a.ymax - a.ymin)]
// the step of graph paper: 1, 2 or 5 times a power of ten, about ten squares across; and how many small ones it holds
export function gridStep(range) {
  const raw = Math.abs(range) / 10 || 1
  const p = 10 ** Math.floor(Math.log10(raw) + 1e-9)
  const m = raw / p
  return p6((m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p)
}
export const stepOf = (a, axis) => (axis === 'x' ? a.sx || gridStep(a.xmax - a.xmin) : a.sy || gridStep(a.ymax - a.ymin))
export const minorOf = (step) => (Math.abs(Number(step.toExponential(4).split('e')[0]) - 2) < 1e-9 ? 4 : 5)
// the multiples of a step within [lo, hi]
export function multiples(lo, hi, step) {
  const out = []
  const slack = (hi - lo) * 1e-9
  for (let k = Math.ceil((lo - slack) / step); k * step <= hi + slack && out.length < 400; k++) out.push(p6(k * step) + 0)
  return out
}
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹'
// a number as an axis writes it, with a decimal comma as everywhere in Desq: −2,5, 40000, 2·10⁻⁵
export function tickText(v) {
  const a = Math.abs(v)
  if (a && (a >= 1e6 || a < 1e-3)) {
    const [m, e] = p6(a).toExponential().split('e')
    return `${v < 0 ? '−' : ''}${m.replace('.', ',')}·10${e[0] === '-' ? '⁻' : ''}${[...e.slice(1)].map((d) => SUP[d]).join('')}`
  }
  return `${v < 0 ? '−' : ''}${String(p6(a)).replace('.', ',')}`
}
// what a point is called when names are shown: its own name, or the next small letter that no point has
export function namesOf(pts) {
  const taken = new Set(pts.map((p) => p[2]).filter(Boolean))
  let n = 0
  return pts.map((p) => {
    if (p[2]) return p[2]
    for (;;) {
      const name = 'abcdefghijklmnopqrstuvwxyz'[n % 26] + (n >= 26 ? `_${Math.floor(n / 26)}` : '')
      n++
      if (!taken.has(name)) return name
    }
  })
}
// a coordinate that was typed with zeros at its end ("2,50") still reads so, as long as the point stands there
const typedAs = (t, v) => /^[-−]?\d{1,9},\d{0,8}0$/.test(String(t ?? '')) && Number(String(t).replace('−', '-').replace(',', '.')) === v
const typedOr = (p, i) => (typedAs(p[3 + i], p[i]) ? p[3 + i] : String(p[i]))
export const coordText = (p, i) => (typedAs(p[3 + i], p[i]) ? p[3 + i].replace('-', '−') : tickText(p[i]))
export const coordsText = (p) => `(${coordText(p, 0)}; ${coordText(p, 1)})`
// Where the texts beside the points go: right above, or the first corner where a text covers no other text, point or
// line and stays inside the frame. pts: [x, y, width] in pixels, lines: functions x -> y, box: [left, top, right, bottom]
export function placeTexts(pts, high, gap, lines, [l, t, r, b]) {
  const put = []
  const hit = (p, q) => p[0] < q[2] && p[2] > q[0] && p[1] < q[3] && p[3] > q[1]
  return pts.map(([x, y, w], k) => {
    let best = null
    const near = gap * 0.75
    const spots = [[near, -gap - high / 2], [-near - w, -gap - high / 2], [near, gap + high / 2], [-near - w, gap + high / 2], [gap * 1.3, 0], [-gap * 1.3 - w, 0], [-w / 2, -gap * 1.3 - high / 2], [-w / 2, gap * 1.3 + high / 2]]
    spots.forEach(([dx, dy], i) => {
      const q = [x + dx, y + dy - high / 2, x + dx + w, y + dy + high / 2]
      let bad = i * 0.1
      if (q[0] < l || q[1] < t || q[2] > r || q[3] > b) bad += 40
      for (const o of put) if (hit(q, o)) bad += 20
      pts.forEach((o, j) => j !== k && hit(q, [o[0] - 5, o[1] - 5, o[0] + 5, o[1] + 5]) && (bad += 8))
      for (const line of lines) {
        const side = [0, 0.25, 0.5, 0.75, 1].map((m) => line(q[0] + m * w)).filter(Number.isFinite).map((v) => (v < q[1] - 1 ? -1 : v > q[3] + 1 ? 1 : 0))
        if (side.some((v, m) => !v || (m && v !== side[m - 1]))) bad += 4
      }
      if (!best || bad < best.bad) best = { bad, q }
    })
    put.push(best.q)
    return [best.q[0], (best.q[1] + best.q[3]) / 2]
  })
}
// the straight lines through points in their order from the left, as a function
export const joined = (pts) => {
  const q = [...pts].sort((a, b) => a[0] - b[0])
  return (x) => {
    const k = q.findIndex((p) => p[0] >= x)
    if (k < 0 || (!k && q[0][0] > x)) return NaN
    if (!k) return q[0][1]
    return q[k - 1][1] + ((q[k][1] - q[k - 1][1]) * (x - q[k - 1][0])) / (q[k][0] - q[k - 1][0] || 1)
  }
}
// the function a curve shows, read against its axes; null when its formula can't be read
export const curveOf = (c, a) => tryRead(c.f, varLetter(a), a.yl, a.p && Object.fromEntries(a.p))
const varLetter = (a) => varOf(a.xl)
// the colours of a graph's functions, in their order (what goes through its points is ink)
export const CURVE_COLORS = ['#2f6bd8', '#c42671', '#1c8248', '#7a4fd0', '#d4621c', '#0c8494']
const colorOf = (it, f) => CURVE_COLORS[it.c ?? f.items.filter((i) => i.t === 'curve').indexOf(it) % CURVE_COLORS.length]
// a graph the graph builder can open: one pair of graph-paper axes and only what belongs to them
export const isGraph = (f) => Boolean(f?.items?.length) && f.items.filter((i) => i.t === 'axes').length === 1 && f.items.every((i) => (i.t === 'axes' ? i.graph : ['data', 'fit', 'curve', 'area'].includes(i.t))) && ['data', 'area'].every((t) => f.items.filter((i) => i.t === t).length <= 1)
// a curve that is a straight line: { slope, intercept }, else null
function lineOfCurve(c, a) {
  const r = curveOf(c, a)
  if (!r || r.vertical != null) return null
  const lo = c.from ?? a.xmin
  const hi = c.to ?? a.xmax
  const [p, q] = [r.at(lo), r.at(hi)]
  if (!(hi > lo) || !Number.isFinite(p) || !Number.isFinite(q)) return null
  const slope = (q - p) / (hi - lo)
  const size = Math.max(Math.abs(p), Math.abs(q), 1e-12)
  for (const t of [0.17, 0.39, 0.5, 0.71, 0.93]) if (!(Math.abs(r.at(lo + (hi - lo) * t) - (p + (q - p) * t)) <= 1e-6 * size)) return null
  return { slope: p6(slope), intercept: p6(p - slope * lo) }
}
// the units of a slope and of an area under a graph
const PER = { 'm/s|s': 'm/s²', 'km/h|h': 'km/h²' }
const TIMES = { 'm/s|s': 'm', 'm/s²|s': 'm/s', 'km/h|h': 'km', 'N|m': 'J', 'W|s': 'J', 'kW|h': 'kWh', 'A|s': 'C', 'V|A': 'W', 'Pa|m³': 'J', 'C|V': 'J', 'V|C': 'J' }
export const slopeUnit = (a) => (a.yu && a.xu ? PER[`${a.yu}|${a.xu}`] || `${a.yu}/${a.xu}` : a.yu || (a.xu ? `1/${a.xu}` : ''))
export const areaUnit = (a) => (a.yu && a.xu ? TIMES[`${a.yu}|${a.xu}`] || `${a.yu}·${a.xu}` : a.yu || a.xu || '')
// the integral of f from a to b (Simpson's rule), below the axis counted as negative; NaN when f has no value there
export function integral(f, a, b, n = 400) {
  const h = (b - a) / n
  let s = 0
  for (let i = 0; i <= n; i++) s += f(a + i * h) * (i === 0 || i === n ? 1 : i % 2 ? 4 : 2)
  const v = (s * h) / 3
  return Math.abs(v) < 1e-12 ? 0 : v
}
// an area item -> { r: its curve as a function, from, to, value }, cut where the curve begins and ends; or null
export function areaOf(it, f) {
  const byId = byIdOf(f)
  const [c, a] = [byId.get(it.curve), byId.get(it.axes)]
  const r = c && !c.off && a ? curveOf(c, a) : null
  if (!r || r.vertical != null) return null
  const [from, to] = [Math.max(it.from, c.from ?? -Infinity), Math.min(it.to, c.to ?? Infinity)]
  const value = to > from ? integral(r.at, from, to) : NaN
  return Number.isFinite(value) ? { r, c, a, from, to, value: Number(value.toPrecision(4)) } : null
}
const areaText = (v, a) => `${tickText(v)}${areaUnit(a) ? ' ' + areaUnit(a) : ''}`

// ---------------------------------------------------------------- circuits
// nodes: grid points joined by wires (a wire end touching another wire joins it); every component joins two nodes
export function circuitGraph(f) {
  const key = (p) => `${r2(p[0])},${r2(p[1])}`
  const parent = new Map()
  const find = (k) => {
    if (!parent.has(k)) parent.set(k, k)
    let r = k
    while (parent.get(r) !== r) r = parent.get(r)
    parent.set(k, r)
    return r
  }
  const join = (a, b) => parent.set(find(a), find(b))
  const wires = f.items.filter((i) => i.t === 'wire')
  const comps = f.items.filter((i) => i.t === 'comp')
  const segs = []
  for (const w of wires) {
    for (let i = 1; i < w.pts.length; i++) {
      join(key(w.pts[i - 1]), key(w.pts[i]))
      segs.push([w.pts[i - 1], w.pts[i], key(w.pts[i])])
    }
  }
  // a point (wire end or component terminal) on a wire segment joins that wire
  const ends = [...wires.flatMap((w) => [w.pts[0], w.pts.at(-1)]), ...comps.flatMap((c) => [[c.x1, c.y1], [c.x2, c.y2]])]
  for (const p of ends) for (const [a, b, k] of segs) if (distToSeg(p, a, b) < 0.05) join(key(p), k)
  const node = (x, y) => find(key([x, y]))
  const edges = comps.map((c) => ({ c, a: node(c.x1, c.y1), b: node(c.x2, c.y2) }))
  // a node's degree: the component terminals at it
  const degree = new Map()
  for (const e of edges) for (const n of [e.a, e.b]) degree.set(n, (degree.get(n) || 0) + 1)
  return { edges, degree, node }
}
const pairOf = (e) => [e.a, e.b].sort().join('|')
// what a circuit does wrong by the rules of measurement: an ammeter in parallel, a voltmeter in series, a short
export function circuitProblems(f) {
  const { edges, degree } = circuitGraph(f)
  const out = []
  const nameOf = (c) => `${COMPONENT_NAME[c.kind]}${c.label ? ' ' + c.label : ''}`
  for (const e of edges) {
    const others = edges.filter((x) => x !== e && pairOf(x) === pairOf(e))
    if (e.a === e.b) out.push(`the ${nameOf(e.c)} is shorted (both ends on the same wire)`)
    else if (e.c.kind === 'ammeter' && others.length) out.push(`the ammeter${e.c.label ? ' ' + e.c.label : ''} is in parallel with the ${others.map((x) => nameOf(x.c)).join(' and the ')}: an ammeter goes in series`)
    else if (e.c.kind === 'voltmeter' && !others.length && (degree.get(e.a) === 2 || degree.get(e.b) === 2)) out.push(`the voltmeter${e.c.label ? ' ' + e.c.label : ''} is in series: a voltmeter goes in parallel with what it measures`)
  }
  return out
}

// ---------------------------------------------------------------- rays
// where a ray meets a mirror or an interface: the angle to the normal coming in and going out
function rayHits(f) {
  const surfaces = f.items.filter((i) => i.t === 'mirror' || i.t === 'interface')
  const out = []
  for (const r of f.items.filter((i) => i.t === 'ray')) {
    for (let k = 1; k < r.pts.length - 1; k++) {
      const p = r.pts[k]
      const s = surfaces.find((m) => distToSeg(p, [m.x1, m.y1], [m.x2, m.y2]) < 0.15)
      if (!s) continue
      const along = Math.atan2(s.y2 - s.y1, s.x2 - s.x1) * (180 / Math.PI)
      const nrm = norm360(along + 90)
      const dirIn = Math.atan2(p[1] - r.pts[k - 1][1], p[0] - r.pts[k - 1][0]) * (180 / Math.PI)
      const dirOut = Math.atan2(r.pts[k + 1][1] - p[1], r.pts[k + 1][0] - p[0]) * (180 / Math.PI)
      // the angle of a direction to the normal line (0..90)
      const toNormal = (d) => {
        const x = angDiff(d, nrm)
        return x > 90 ? 180 - x : x
      }
      out.push({ ray: r, at: p, surface: s, normal: nrm, inc: r2(toNormal(dirIn)), out: r2(toNormal(dirOut)) })
    }
  }
  return out
}

// ---------------------------------------------------------------- the figure in words (for the grader and for screen readers)
const dirWords = (d) => {
  const n = norm360(d)
  const named = { 0: 'right', 90: 'up', 180: 'left', 270: 'down' }
  for (const [k, w] of Object.entries(named)) if (angDiff(n, Number(k)) < 0.5) return `${fmt(n, 0)}° (${w})`
  return `${fmt(n, 1)}°`
}
// how an arrow lies against an incline, in words (within the tolerance), or ''
function relToIncline(dir, inc) {
  if (!inc) return ''
  const g = inclineGeom(inc)
  const rel = [
    [g.normal, 'perpendicular to the incline, away from the surface'],
    [g.normal + 180, 'perpendicular to the incline, into the surface'],
    [g.up, 'along the incline, up the slope'],
    [g.down, 'along the incline, down the slope'],
  ]
  for (const [a, words] of rel) {
    const d = angDiff(dir, a)
    if (d <= TOLERANCE) return d < 0.5 ? words : `${words} (${fmt(d, 1)}° off)`
  }
  return ''
}
export const arrowKind = (a) => a.kind || (/^(v|v_?\d|v0|velocity|u)$/i.test(labelKey(a.label)) ? 'velocity' : /^(a|acc)$/i.test(labelKey(a.label)) ? 'acceleration' : 'force')
export function describe(input) {
  const f = clean(input)
  if (!f) return []
  const byId = byIdOf(f)
  const nameOf = (id) => {
    const x = byId.get(id)
    return x ? `${x.t}${x.label ? ' ' + x.label : ''}` : id
  }
  const lines = []
  // what the look says, when it is not the usual one
  const look = (it) => [it.c && COLOR_NAMES[it.c], it.dash && it.t !== 'line' && 'dashed', it.fill && 'shaded'].filter(Boolean).join(', ')
  for (const it of f.items) {
    const had = lines.length
    switch (it.t) {
      case 'poly': {
        const n = it.pts.length
        const at = (p) => `(${fmt(p[0])}, ${fmt(p[1])})`
        const name = (i) => it.names?.[i] || ''
        const named = it.pts.every((_, i) => name(i)) ? ' ' + it.pts.map((_, i) => name(i)).join('') : ''
        lines.push(`${shapeName(it)}${named} with corners ${it.pts.map((p, i) => `${name(i) ? name(i) + ' ' : ''}${at(p)}`).join(', ')}; angles ${it.pts.map((_, i) => `${fmt(cornerAngle(it.pts, i), 1)}°${it.ang?.[i] ? ` (marked${it.ang[i] === 1 ? '' : ' ' + it.ang[i]})` : ''}`).join(', ')}; side lengths ${it.pts.map((p, i) => `${fmt(Math.hypot(it.pts[(i + 1) % n][0] - p[0], it.pts[(i + 1) % n][1] - p[1]))}${it.sides?.[i] ? ` (labelled ${it.sides[i]})` : ''}`).join(', ')}${it.extra ? `; with ${it.extra.map((x) => (x[1] ? `the ${EXTRA_NAME[x[0]]} from ${name(Number(x[1])) || `corner ${Number(x[1]) + 1}`}` : `the ${EXTRA_NAME[x]}`)).join(', ')}` : ''}`)
        break
      }
      case 'body': {
        const inc = inclineOf(f, it)
        lines.push(`body${it.label ? ' ' + it.label : ''} at (${fmt(it.x)}, ${fmt(it.y)})${it.rot ? `, tilted ${fmt(it.rot, 1)}°` : ''}${inc ? ', resting on the incline' : ''}`)
        break
      }
      case 'point':
        lines.push(`point${it.label ? ' ' + it.label : ''} at (${fmt(it.x)}, ${fmt(it.y)})`)
        break
      case 'arrow': {
        const from = it.from ? byId.get(it.from) : null
        const inc = inclineOf(f, from?.t === 'body' ? from : null)
        const rel = relToIncline(it.dir, inc)
        const kind = arrowKind(it)
        lines.push(`${kind === 'force' ? 'arrow' : kind === 'vector' ? 'vector' : kind + ' arrow'} ${it.label ? it.label : '(no label)'} from ${from ? nameOf(it.from) : `(${fmt(it.x)}, ${fmt(it.y)})`}, ${dirWords(it.dir)}${rel ? ', ' + rel : ''}, length ${fmt(it.len)}`)
        break
      }
      case 'incline': {
        const g = inclineGeom(it)
        lines.push(`incline${it.plain ? ' (drawn as a plain triangle)' : ''} at ${fmt(it.angle, 1)}° to the horizontal, rising to the ${it.left ? 'left' : 'right'} (up the slope = ${fmt(g.up, 1)}°, perpendicular away from the surface = ${fmt(g.normal, 1)}°)`)
        break
      }
      case 'line':
        lines.push(`${it.surface ? 'surface' : it.dash ? 'dashed line' : 'line'}${it.label ? ' ' + it.label : ''} from (${fmt(it.x1)}, ${fmt(it.y1)}) to (${fmt(it.x2)}, ${fmt(it.y2)}), direction ${fmt(norm360(Math.atan2(it.y2 - it.y1, it.x2 - it.x1) * (180 / Math.PI)), 1)}°${it.ends ? `, arrowhead at ${it.ends === 2 ? 'both ends' : 'its end'}` : ''}${it.ticks ? `, marked with ${it.ticks} tick${it.ticks > 1 ? 's' : ''}` : ''}`)
        break
      case 'angle':
        lines.push(`angle mark${it.label ? ' ' + it.label : ''} at (${fmt(it.x)}, ${fmt(it.y)}) from ${fmt(it.a1, 1)}° to ${fmt(it.a2, 1)}° (${fmt(norm360(it.a2 - it.a1), 1)}°)`)
        break
      case 'axes':
        lines.push(`axes: horizontal ${it.xl}${it.xu ? ` (${it.xu})` : ''} from ${fmt(it.xmin, 4)} to ${fmt(it.xmax, 4)}, vertical ${it.yl}${it.yu ? ` (${it.yu})` : ''} from ${fmt(it.ymin, 4)} to ${fmt(it.ymax, 4)}`)
        break
      case 'data':
        lines.push(`data points on the (${byId.get(it.axes).xl}, ${byId.get(it.axes).yl}) axes: ${it.pts.map((p, k, all) => `${it.names ? namesOf(all)[k] + ' ' : p[2] ? p[2] + ' ' : ''}(${typedOr(p, 0).replace(',', '.')}, ${typedOr(p, 1).replace(',', '.')})`).join(', ') || 'none'}${it.join ? '; joined from left to right with straight lines' : ''}`)
        break
      case 'curve': {
        const a = byId.get(it.axes)
        if (it.off) break
        const r = curveOf(it, a)
        const v = varLetter(a)
        const letters = a.p ? lettersOf(it.f, v, a.yl).map((k) => a.p.find((q) => q[0] === k)).filter(Boolean) : []
        const withLetters = letters.length ? ` with ${letters.map((q) => `${q[0]} = ${q[1]}`).join(', ')}` : ''
        if (!r) lines.push(`graph of a formula that can't be read: "${it.f}"`)
        else if (r.vertical != null) lines.push(`vertical line ${v} = ${p6(r.vertical)}`)
        else {
          const [lo, hi] = [Math.max(it.from ?? a.xmin, a.xmin), Math.min(it.to ?? a.xmax, a.xmax)]
          const n = 8
          const at = hi > lo ? Array.from({ length: n + 1 }, (_, k) => p6(lo + ((hi - lo) * k) / n)) : []
          const values = at.map((x) => [x, r.at(x)]).filter((p) => Number.isFinite(p[1]))
          const L = lineOfCurve(it, a)
          lines.push(`graph of the function ${it.f.includes('=') ? it.f : `${a.yl} = ${it.f}`}${withLetters}, drawn from ${v} = ${p6(lo)} to ${v} = ${p6(hi)}${L ? `; a straight line with slope ${L.slope}${slopeUnit(a) ? ' ' + slopeUnit(a) : ''}` : ''}; passes through ${values.map((p) => `(${p[0]}, ${p6(p[1])})`).join(', ') || 'nothing here'}`)
        }
        break
      }
      case 'area': {
        const A = areaOf(it, f)
        if (A) lines.push(`shaded area between the graph of ${A.c.f} and the horizontal axis from ${varLetter(A.a)} = ${p6(A.from)} to ${varLetter(A.a)} = ${p6(A.to)}: ${A.value}${areaUnit(A.a) ? ' ' + areaUnit(A.a) : ''}${A.value < 0 ? ' (below the axis counts as negative)' : ''}`)
        break
      }
      case 'fit': {
        const a = byId.get(it.axes)
        const u = slopeUnit(a)
        lines.push(`fitted line ${a.yl} = ${fmt(it.slope, 4)}·${a.xl} ${it.intercept < 0 ? '−' : '+'} ${fmt(Math.abs(it.intercept), 4)}: slope ${fmt(it.slope, 4)}${u ? ' ' + u : ''}, intercept ${fmt(it.intercept, 4)}${a.yu ? ' ' + a.yu : ''}`)
        break
      }
      case 'circle':
        lines.push(`circle${it.label ? ' ' + it.label : ''} centre (${fmt(it.x)}, ${fmt(it.y)}), radius ${fmt(it.r)}`)
        break
      case 'arc':
        lines.push(`arc${it.label ? ' ' + it.label : ''} centre (${fmt(it.x)}, ${fmt(it.y)}), radius ${fmt(it.r)}, from ${fmt(it.a1, 1)}° to ${fmt(it.a2, 1)}°`)
        break
      case 'text':
        lines.push(`text "${it.text}" at (${fmt(it.x)}, ${fmt(it.y)})`)
        break
      case 'comp':
        lines.push(`${COMPONENT_NAME[it.kind]}${it.label ? ' ' + it.label : ''}${it.kind === 'switch' ? (it.open ? ' (open)' : ' (closed)') : ''} between (${fmt(it.x1)}, ${fmt(it.y1)}) and (${fmt(it.x2)}, ${fmt(it.y2)})`)
        break
      case 'wire':
        lines.push(`wire through ${it.pts.map((p) => `(${fmt(p[0])}, ${fmt(p[1])})`).join(' → ')}`)
        break
      case 'ray':
        lines.push(`ray${it.label ? ' ' + it.label : ''} through ${it.pts.map((p) => `(${fmt(p[0])}, ${fmt(p[1])})`).join(' → ')}`)
        break
      case 'mirror':
        lines.push(`mirror${it.label ? ' ' + it.label : ''} from (${fmt(it.x1)}, ${fmt(it.y1)}) to (${fmt(it.x2)}, ${fmt(it.y2)})`)
        break
      case 'interface':
        lines.push(`interface between media${it.n1 || it.n2 ? ` (${it.n1 || '?'} | ${it.n2 || '?'})` : ''} from (${fmt(it.x1)}, ${fmt(it.y1)}) to (${fmt(it.x2)}, ${fmt(it.y2)})`)
        break
      case 'lens':
        lines.push(`${it.kind} lens${it.label ? ' ' + it.label : ''} at x = ${fmt(it.x)}${it.f ? `, focal length ${fmt(it.f)} (focal points marked)` : ''}`)
        break
      case 'wave':
        lines.push(`wave${it.label ? ' ' + it.label : ''} from (${fmt(it.x)}, ${fmt(it.y)}), length ${fmt(it.len)}, amplitude ${fmt(it.amp)}, wavelength ${fmt(it.lambda)}`)
        break
    }
    if (lines.length > had && look(it)) lines[had] += ` (${look(it)})`
  }
  // what follows from the parts together
  if (f.items.some((i) => i.t === 'comp')) {
    const { edges } = circuitGraph(f)
    const names = new Map()
    let k = 0
    for (const e of edges) for (const n of [e.a, e.b]) if (!names.has(n)) names.set(n, `node ${++k}`)
    lines.push(`circuit connections: ${edges.map((e) => `${COMPONENT_NAME[e.c.kind]}${e.c.label ? ' ' + e.c.label : ''} joins ${names.get(e.a)} and ${names.get(e.b)}`).join('; ')}`)
    for (const p of circuitProblems(f)) lines.push(`circuit problem: ${p}`)
  }
  for (const h of rayHits(f)) lines.push(`ray${h.ray.label ? ' ' + h.ray.label : ''} meets the ${h.surface.t} at (${fmt(h.at[0])}, ${fmt(h.at[1])}): ${fmt(h.inc, 1)}° to the normal coming in, ${fmt(h.out, 1)}° going out`)
  return lines
}
// a short summary for the alt text and for lists: "Figure: force diagram (G, N, F_μ)"
export function summary(input) {
  const f = clean(input)
  if (!f) return 'Figure'
  const has = (t) => f.items.some((i) => i.t === t)
  const labels = f.items.filter((i) => i.t === 'arrow' && i.label).map((i) => i.label)
  const what = has('comp') ? 'circuit' : has('ray') || has('lens') || has('mirror') ? 'ray diagram' : has('axes') ? 'graph' : has('wave') ? 'wave' : has('arrow') ? 'force diagram' : 'drawing'
  return `Figure: ${f.title || what}${labels.length && what === 'force diagram' ? ` (${labels.slice(0, 8).join(', ')})` : ''}`
}

// ---------------------------------------------------------------- figures in task HTML
const FIG_SRC_RE = /(?:^|\/)figure\.svg\?f=([^"'\s>]*)/
export const isFigureSrc = (src) => FIG_SRC_RE.test(String(src || ''))
export function figureOfSrc(src) {
  const m = String(src || '').match(FIG_SRC_RE)
  if (!m) return null
  let json = m[1].replace(/&amp;/g, '&')
  try {
    json = decodeURIComponent(json)
  } catch {
    return null
  }
  return clean(json)
}
const escAttr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
export const figureSrc = (f, base = '') => `${base}/figure.svg?f=${encodeURIComponent(toJson(f))}`
export function figureImgHtml(input, base = '') {
  const f = clean(input)
  return f ? `<img src="${escAttr(figureSrc(f, base))}" alt="${escAttr(summary(f))}">` : ''
}
// every figure in a piece of HTML, in order (as JSON objects)
export function figuresIn(html) {
  const out = []
  for (const m of String(html || '').matchAll(/<img\b[^>]*\bsrc="([^"]*figure\.svg\?f=[^"]*)"/gi)) {
    const f = figureOfSrc(m[1])
    if (f) out.push(f)
  }
  return out
}

// ---------------------------------------------------------------- drawing (SVG)
const INK = '#1d2433'
const SOFT = '#5b6474'
const ACCENT = '#2f6bd8'
const HALO = ' stroke="#ffffff" stroke-width="3.5" stroke-linejoin="round" paint-order="stroke"'
const escText = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
function labelSvg(text, x, y, { size = 15, anchor = 'middle', italic = true, color = INK, halo = false, prose = false } = {}) {
  if (!text) return ''
  if (isTex(text)) return texSvg(text, x, y, { size, anchor, color, prose })
  const { main, sub } = labelParts(text)
  const style = `font-family="'Times New Roman', Times, serif"${italic ? ' font-style="italic"' : ''} font-size="${size}" fill="${color}" text-anchor="${anchor}" dominant-baseline="central"${halo ? HALO : ''}`
  return `<text x="${fmt(x)}" y="${fmt(y)}" ${style}>${escText(main)}${sub ? `<tspan font-size="${fmt(size * 0.7)}" dy="${fmt(size * 0.3)}">${escText(sub)}</tspan>` : ''}</text>`
}
function plainText(text, x, y, { size = 11, anchor = 'middle', color = SOFT, halo = false } = {}) {
  return `<text x="${fmt(x)}" y="${fmt(y)}" font-family="system-ui, -apple-system, 'Segoe UI', sans-serif" font-size="${size}" fill="${color}" text-anchor="${anchor}" dominant-baseline="central"${halo ? HALO : ''}>${escText(text)}</text>`
}
// head: a filled arrowhead at (x, y) pointing along svg angle a (radians, y down)
const head = (x, y, a, size = 9, color = INK) => {
  const p = (d, s) => [x - size * Math.cos(a) + s * (size * 0.42) * Math.sin(a), y - size * Math.sin(a) - s * (size * 0.42) * Math.cos(a)]
  const [l, r] = [p(0, 1), p(0, -1)]
  return `<path d="M${fmt(x)} ${fmt(y)}L${fmt(l[0])} ${fmt(l[1])}L${fmt(r[0])} ${fmt(r[1])}Z" fill="${color}"/>`
}

// the part of the line p-q inside a box, or null
function clipped(p, q, l, t, r, b) {
  let [t0, t1] = [0, 1]
  const d = [q[0] - p[0], q[1] - p[1]]
  for (const [i, lo, hi] of [[0, l, r], [1, t, b]]) {
    if (!d[i]) {
      if (p[i] < lo || p[i] > hi) return null
      continue
    }
    const [u, w] = [(lo - p[i]) / d[i], (hi - p[i]) / d[i]]
    t0 = Math.max(t0, Math.min(u, w))
    t1 = Math.min(t1, Math.max(u, w))
  }
  if (t0 >= t1) return null
  const at = (k) => [p[0] + d[0] * k, p[1] + d[1] * k]
  return [at(t0), at(t1)]
}

// graph paper: small and big squares, the axes through zero (or along the edge nearest to it), numbers beside them
function paperSvg(a, X, Y) {
  const [l, r, t, b] = [X(a.x), X(a.x + a.w), Y(a.y + a.h), Y(a.y)]
  const px = (v) => l + ((v - a.xmin) / (a.xmax - a.xmin)) * (r - l)
  const py = (v) => b - ((v - a.ymin) / (a.ymax - a.ymin)) * (b - t)
  const [sx, sy] = [stepOf(a, 'x'), stepOf(a, 'y')]
  const xs = multiples(a.xmin, a.xmax, sx)
  const ys = multiples(a.ymin, a.ymax, sy)
  const cw = (sx / (a.xmax - a.xmin)) * (r - l)
  const ch = (sy / (a.ymax - a.ymin)) * (b - t)
  const grid = (vx, vy, color, w) => `<path d="${vx.map((v) => `M${fmt(px(v))} ${fmt(t)}V${fmt(b)}`).join('')}${vy.map((v) => `M${fmt(l)} ${fmt(py(v))}H${fmt(r)}`).join('')}" stroke="${color}" stroke-width="${w}" fill="none"/>`
  let s = ''
  if (!a.nogrid) {
    const [mx, my] = [minorOf(sx), minorOf(sy)]
    if (cw / mx >= 4 && ch / my >= 4) s += grid(multiples(a.xmin, a.xmax, sx / mx), multiples(a.ymin, a.ymax, sy / my), '#e9edf4', 0.6)
    s += grid(xs, ys, '#cdd5e1', 0.8)
  }
  const x0 = px(Math.max(a.xmin, Math.min(a.xmax, 0)))
  const y0 = py(Math.max(a.ymin, Math.min(a.ymax, 0)))
  s += `<path d="M${fmt(l)} ${fmt(y0)}H${fmt(r + 8)}M${fmt(x0)} ${fmt(b)}V${fmt(t - 8)}" stroke="${INK}" stroke-width="1.4" fill="none"/>` + head(r + 14, y0, 0, 8) + head(x0, t - 14, -Math.PI / 2, 8)
  // numbers: every one that has room, and one zero where the axes cross
  const every = (n) => (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10 * Math.ceil(n / 10))
  const wide = Math.max(...xs.map((v) => tickText(v).length), 1) * 5.8 + 7
  const [ex, ey] = [every(wide / cw), every(13 / ch)]
  const crossed = a.xmin < 0 && a.xmax > 0 && a.ymin < 0 && a.ymax > 0
  const shown = (v, step, n) => Math.round(v / step) % n === 0
  for (const v of xs) {
    const x = px(v)
    if ((crossed && v === 0) || (x > r - 1 && y0 < b - 1 && xs.length > 6)) continue
    s += `<path d="M${fmt(x)} ${fmt(y0 - 2.5)}V${fmt(y0 + 2.5)}" stroke="${INK}" stroke-width="1"/>`
    if (shown(v, sx, ex)) s += plainText(tickText(v), x, y0 + 11, { size: 10, halo: true })
  }
  for (const v of ys) {
    const y = py(v)
    if (crossed && v === 0) continue
    s += `<path d="M${fmt(x0 - 2.5)} ${fmt(y)}H${fmt(x0 + 2.5)}" stroke="${INK}" stroke-width="1"/>`
    if (shown(v, sy, ey)) s += plainText(tickText(v), x0 - 6, y, { size: 10, anchor: 'end', halo: true })
  }
  if (crossed) s += plainText('0', x0 - 6, y0 + 11, { size: 10, anchor: 'end', halo: true })
  // the quantities and their units, at the ends of the axes
  const unit = (u, x, y, anchor) => (u ? plainText(`(${u})`, x, y, { size: 11, anchor, halo: true }) : '')
  const wideOf = (q) => {
    const { main, sub } = labelParts(q)
    return main.length * 7.5 + sub.length * 5 + 4
  }
  s += labelSvg(a.xl, r + 8, y0 - 15, { size: 14, anchor: 'start', halo: true }) + unit(a.xu, r + 8 + wideOf(a.xl), y0 - 15, 'start')
  return s + labelSvg(a.yl, x0 + 10, t - 11, { size: 14, anchor: 'start', halo: true }) + unit(a.yu, x0 + 10 + wideOf(a.yl), t - 11, 'start')
}

// a figure -> an SVG document (string); opts.grid draws the editor's grid, opts.ids marks items for the editor
export function render(input, opts = {}) {
  const f = clean(input)
  if (!f) return `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="40" viewBox="0 0 120 40">${plainText('No figure', 60, 20)}</svg>`
  const W = f.w * UNIT + 2 * PAD
  const H = f.h * UNIT + 2 * PAD
  const X = (x) => PAD + x * UNIT
  const Y = (y) => PAD + (f.h - y) * UNIT
  const byId = byIdOf(f)
  const out = []
  // the look is put on what was drawn: every line of a thing is ink or the one accent colour
  const looked = (it, s) => {
    if (it.c) s = s.replaceAll(INK, INK_COLORS[it.c]).replaceAll(ACCENT, INK_COLORS[it.c])
    if (it.bold) s = s.replace(/stroke-width="(1\.6|2|1\.1)"/g, (m, w) => `stroke-width="${{ 1.6: 2.8, 2: 3.4, 1.1: 1.8 }[w]}"`)
    return s
  }
  const g = (it, body) => out.push(opts.ids ? `<g data-id="${escAttr(it.id)}">${looked(it, body)}</g>` : looked(it, body))
  const dashOf = (it) => (it.dash ? ' stroke-dasharray="6 5"' : '')
  const fillOf = (it, none = 'none') => (it.fill ? `"${INK}" fill-opacity="0.13"` : `"${none}"`)
  // the arc of an angle at a corner with its size, or a small square for a right one
  const wideLabel = (t, size) => (isTex(t) ? measure(t, size).w : t.length * size * 0.5) / UNIT
  const cornerMark = ([cx, cy], from, size, r, text) => {
    const at = (a, d) => [cx + d * Math.cos(rad(a)), cy + d * Math.sin(rad(a))]
    const path = (d) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="1.1"/>`
    const P = (p) => `${fmt(X(p[0]))} ${fmt(Y(p[1]))}`
    if (Math.abs(size - 90) < 0.05 && !text) {
      const q = Math.min(0.42, r)
      return path(`M${P(at(from, q))}L${P(at(from + 45, q * Math.SQRT2))}L${P(at(from + 90, q))}`)
    }
    const t = text || angText(size, f.rad)
    // a narrow angle has its text further out, where there is room for it
    const far = r + 0.35 + Math.min(1.1, wideLabel(t, 13) * 0.35 + 6 / Math.max(8, size))
    const m = at(from + size / 2, far)
    return path(`M${P(at(from, r))}A${fmt(r * UNIT)} ${fmt(r * UNIT)} 0 ${size > 180 ? 1 : 0} 0 ${P(at(from + size, r))}`) + labelSvg(t, X(m[0]), Y(m[1]), { size: 13, italic: !/[°\d]/.test(t) })
  }
  if (opts.grid) {
    let d = ''
    for (let i = 0; i <= f.w; i++) d += `M${X(i)} ${Y(0)}V${Y(f.h)}`
    for (let j = 0; j <= f.h; j++) d += `M${X(0)} ${Y(j)}H${X(f.w)}`
    out.push(`<path d="${d}" stroke="#d9dee8" stroke-width="0.6" fill="none"/>`)
  }
  const line = (x1, y1, x2, y2, { w = 1.6, color = INK, dash = '' } = {}) => `<line x1="${fmt(X(x1))}" y1="${fmt(Y(y1))}" x2="${fmt(X(x2))}" y2="${fmt(Y(y2))}" stroke="${color}" stroke-width="${w}" stroke-linecap="round"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`
  // hatching under a surface from a to b (the side below / to the right of the direction a -> b)
  const hatch = (a, b) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (!L) return ''
    const ux = (b[0] - a[0]) / L
    const uy = (b[1] - a[1]) / L
    let s = ''
    for (let t = 0.25; t < L; t += 0.45) {
      const p = [a[0] + ux * t, a[1] + uy * t]
      const q = [p[0] + uy * 0.35 - ux * 0.25, p[1] - ux * 0.35 - uy * 0.25]
      s += line(p[0], p[1], q[0], q[1], { w: 0.9, color: SOFT })
    }
    return s
  }
  // draw order: surfaces and frames first, then bodies, then arrows and labels on top
  const order = ['incline', 'poly', 'line', 'interface', 'mirror', 'axes', 'wave', 'circle', 'arc', 'angle', 'wire', 'comp', 'lens', 'ray', 'area', 'curve', 'fit', 'data', 'body', 'point', 'arrow', 'text']
  const items = [...f.items].sort((a, b) => order.indexOf(a.t) - order.indexOf(b.t))
  const nodeDots = new Set()
  if (f.items.some((i) => i.t === 'comp' || i.t === 'wire')) {
    const { node } = circuitGraph(f)
    const count = new Map()
    const at = new Map()
    const touch = (p) => {
      const n = node(p[0], p[1])
      count.set(n, (count.get(n) || 0) + 1)
      at.set(`${n}@${r2(p[0])},${r2(p[1])}`, p)
    }
    for (const w of f.items.filter((i) => i.t === 'wire')) for (const p of w.pts) touch(p)
    for (const c of f.items.filter((i) => i.t === 'comp')) touch([c.x1, c.y1]), touch([c.x2, c.y2])
    // a dot where three or more wires or terminals meet at one point
    const perPoint = new Map()
    for (const [k, p] of at) perPoint.set(k, p)
    const hits = new Map()
    const add = (p) => {
      const k = `${r2(p[0])},${r2(p[1])}`
      hits.set(k, (hits.get(k) || 0) + 1)
    }
    for (const w of f.items.filter((i) => i.t === 'wire')) w.pts.forEach((p, i) => add(p) || (i > 0 && i < w.pts.length - 1 && add(p)))
    for (const c of f.items.filter((i) => i.t === 'comp')) add([c.x1, c.y1]), add([c.x2, c.y2])
    for (const [k, n] of hits) if (n >= 3) nodeDots.add(k)
  }
  for (const it of items) {
    switch (it.t) {
      case 'incline': {
        const G = inclineGeom(it)
        const tri = `<path d="M${fmt(X(G.A[0]))} ${fmt(Y(G.A[1]))}L${fmt(X(G.B[0]))} ${fmt(Y(G.B[1]))}L${fmt(X(G.C[0]))} ${fmt(Y(G.C[1]))}Z" fill="#eef1f6" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>`
        // the angle at the low corner, with its value
        const c = G.corner
        const a1 = it.left ? 180 - it.angle : 0
        const a2 = it.left ? 180 : it.angle
        const rr = Math.min(1.6, it.len * 0.25)
        const p1 = [c[0] + rr * Math.cos(rad(a1)), c[1] + rr * Math.sin(rad(a1))]
        const p2 = [c[0] + rr * Math.cos(rad(a2)), c[1] + rr * Math.sin(rad(a2))]
        const mid = rad((a1 + a2) / 2)
        const arc = `<path d="M${fmt(X(p1[0]))} ${fmt(Y(p1[1]))}A${fmt(rr * UNIT)} ${fmt(rr * UNIT)} 0 0 0 ${fmt(X(p2[0]))} ${fmt(Y(p2[1]))}" fill="none" stroke="${INK}" stroke-width="1.1"/>`
        if (it.plain) {
          g(it, tri.replace('#eef1f6', 'none') + (it.label ? arc + labelSvg(it.label, X(c[0] + (rr + 0.7) * Math.cos(mid)), Y(c[1] + (rr + 0.55) * Math.sin(mid)), { size: 13 }) : ''))
          break
        }
        const lab = labelSvg(it.label || angText(it.angle, f.rad), X(c[0] + (rr + 0.7) * Math.cos(mid)), Y(c[1] + (rr + 0.55) * Math.sin(mid)), { size: 13, italic: Boolean(it.label) })
        g(it, tri + hatch(G.A, G.B) + arc + lab)
        break
      }
      case 'poly': {
        const n = it.pts.length
        const short = Math.min(...it.pts.map((p, i) => Math.hypot(it.pts[(i + 1) % n][0] - p[0], it.pts[(i + 1) % n][1] - p[1])))
        let s = `<path d="${it.pts.map((p, i) => `${i ? 'L' : 'M'}${fmt(X(p[0]))} ${fmt(Y(p[1]))}`).join('')}Z" fill=${fillOf(it)} stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"${dashOf(it)}/>`
        for (const x of it.extra || []) {
          if (x[1] === undefined) {
            const { at, r } = triangleCircle(it.pts, x)
            s += `<circle cx="${fmt(X(at[0]))}" cy="${fmt(Y(at[1]))}" r="${fmt(r * UNIT)}" fill="none" stroke="${INK}" stroke-width="1.1"/>`
            continue
          }
          const p = it.pts[Number(x[1])]
          const { at, t, a, b } = cevian(it.pts, x[0], Number(x[1]))
          if (Math.hypot(at[0] - p[0], at[1] - p[1]) < 0.05) continue
          s += line(p[0], p[1], at[0], at[1], { w: 1.1, dash: x[0] === 'h' ? '5 4' : '' })
          if (x[0] === 'h') {
            // the foot of a height may lie outside the side: its line is drawn on to it
            const near = t < 0 ? a : t > 1 ? b : null
            if (near) s += line(near[0], near[1], at[0], at[1], { w: 1.1, dash: '5 4' })
            if (Math.abs(t) > 0.02 && Math.abs(t - 1) > 0.02) {
              const up = dirTo(at, p)
              const side = dirTo(at, t < 0.5 ? b : a)
              s += cornerMark(at, norm360(side - up) < 180 ? up : up - 90, 90, 0.32)
            }
          }
        }
        it.pts.forEach((p, i) => {
          const { from, size, out: away } = cornerDirs(it.pts, i)
          if (it.ang?.[i]) s += cornerMark(p, from, size, Math.min(0.9, short * 0.3), it.ang[i] === 1 ? '' : it.ang[i])
          if (it.names?.[i]) s += labelSvg(it.names[i], X(p[0] + 0.55 * Math.cos(rad(away))), Y(p[1] + 0.55 * Math.sin(rad(away))))
          if (it.sides?.[i]) {
            const q = it.pts[(i + 1) % n]
            const nrm = dirTo(p, q) + (isCcw(it.pts) ? -90 : 90)
            const off = 0.5 + Math.abs(Math.cos(rad(nrm))) * Math.max(0, wideLabel(it.sides[i], 15) - 0.3) * 0.5
            s += labelSvg(it.sides[i], X((p[0] + q[0]) / 2 + off * Math.cos(rad(nrm))), Y((p[1] + q[1]) / 2 + off * Math.sin(rad(nrm))), { italic: !/^\d/.test(it.sides[i]) })
          }
        })
        g(it, s)
        break
      }
      case 'line': {
        const [dx, dy] = [it.x2 - it.x1, it.y2 - it.y1]
        const L = Math.hypot(dx, dy) || 1
        const [mx, my] = [(it.x1 + it.x2) / 2, (it.y1 + it.y2) / 2]
        const a = Math.atan2(-dy, dx)
        // a head covers the end of its line
        const cut = (v) => (it.ends && L > 0.6 ? v * 0.16 : 0)
        const from = it.ends === 2 ? [it.x1 + cut(dx / L), it.y1 + cut(dy / L)] : [it.x1, it.y1]
        let s = line(from[0], from[1], it.x2 - cut(dx / L), it.y2 - cut(dy / L), { dash: it.dash ? '6 5' : '' })
        if (it.ends) s += head(X(it.x2), Y(it.y2), a, 9) + (it.ends === 2 ? head(X(it.x1), Y(it.y1), a + Math.PI, 9) : '')
        for (let k = 0; k < (it.ticks || 0); k++) {
          const t = (k - (it.ticks - 1) / 2) * 0.17
          const [cx, cy] = [mx + (t * dx) / L, my + (t * dy) / L]
          s += line(cx - (dy / L) * 0.2, cy + (dx / L) * 0.2, cx + (dy / L) * 0.2, cy - (dx / L) * 0.2, { w: 1.4 })
        }
        if (it.surface) s += hatch([it.x1, it.y1], [it.x2, it.y2])
        if (it.label) {
          // on the upper side of the line, clear of it whatever its slope and the label's size
          let n = [-dy / L, dx / L]
          if (n[1] < 0 || (!n[1] && n[0] < 0)) n = [-n[0], -n[1]]
          const { w, h } = isTex(it.label) ? measure(it.label, 15) : { w: wideLabel(it.label, 15) * UNIT, h: 15 }
          const off = (Math.abs(n[0]) * w + Math.abs(n[1]) * h) / 2 + (it.ticks ? 9 : 5)
          s += labelSvg(it.label, X(mx) + n[0] * off, Y(my) - n[1] * off)
        }
        g(it, s)
        break
      }
      case 'interface': {
        let s = `<line x1="${fmt(X(it.x1))}" y1="${fmt(Y(it.y1))}" x2="${fmt(X(it.x2))}" y2="${fmt(Y(it.y2))}" stroke="${INK}" stroke-width="1.6"/>`
        const L = Math.hypot(it.x2 - it.x1, it.y2 - it.y1) || 1
        const nx = -(it.y2 - it.y1) / L
        const ny = (it.x2 - it.x1) / L
        const mx = (it.x1 + it.x2) / 2
        const my = (it.y1 + it.y2) / 2
        if (it.n1) s += plainText(it.n1, X(it.x1 + (it.x2 - it.x1) * 0.12 + nx * 0.7), Y(it.y1 + (it.y2 - it.y1) * 0.12 + ny * 0.7), { size: 12 })
        if (it.n2) s += plainText(it.n2, X(it.x1 + (it.x2 - it.x1) * 0.12 - nx * 0.7), Y(it.y1 + (it.y2 - it.y1) * 0.12 - ny * 0.7), { size: 12 })
        if (it.label) s += labelSvg(it.label, X(mx + nx * 0.6), Y(my + ny * 0.6))
        g(it, s)
        break
      }
      case 'mirror': {
        const L = Math.hypot(it.x2 - it.x1, it.y2 - it.y1) || 1
        const back = [(it.y2 - it.y1) / L, -(it.x2 - it.x1) / L]
        let s = line(it.x1, it.y1, it.x2, it.y2, { w: 2.6 })
        for (let t = 0.2; t < L; t += 0.4) {
          const p = [it.x1 + ((it.x2 - it.x1) * t) / L, it.y1 + ((it.y2 - it.y1) * t) / L]
          s += line(p[0], p[1], p[0] + back[0] * 0.3 + ((it.x2 - it.x1) / L) * 0.2, p[1] + back[1] * 0.3 + ((it.y2 - it.y1) / L) * 0.2, { w: 0.9, color: SOFT })
        }
        g(it, s + (it.label ? labelSvg(it.label, X(it.x2) + 10, Y(it.y2) - 8) : ''))
        break
      }
      case 'axes': {
        if (it.graph) {
          g(it, paperSvg(it, X, Y))
          break
        }
        const x0 = X(it.x)
        const y0 = Y(it.y)
        const x1 = X(it.x + it.w)
        const y1 = Y(it.y + it.h)
        let s = `<path d="M${fmt(x0)} ${fmt(y0)}H${fmt(x1 + 10)}M${fmt(x0)} ${fmt(y0)}V${fmt(y1 - 10)}" stroke="${INK}" stroke-width="1.4" fill="none"/>` + head(x1 + 14, y0, 0, 8) + head(x0, y1 - 14, -Math.PI / 2, 8)
        const sx = niceStep(it.xmax - it.xmin)
        const sy = niceStep(it.ymax - it.ymin)
        const dec = (st) => Math.max(0, -Math.floor(Math.log10(st) + 1e-9))
        for (let v = Math.ceil(it.xmin / sx) * sx; v <= it.xmax + 1e-9; v += sx) {
          const [fx] = toFig(it, v, it.ymin)
          s += `<line x1="${fmt(X(fx))}" y1="${fmt(y0)}" x2="${fmt(X(fx))}" y2="${fmt(y0 + 4)}" stroke="${INK}" stroke-width="1"/>` + plainText(Number(v.toFixed(dec(sx))).toString(), X(fx), y0 + 12, { size: 10 })
        }
        for (let v = Math.ceil(it.ymin / sy) * sy; v <= it.ymax + 1e-9; v += sy) {
          const [, fy] = toFig(it, it.xmin, v)
          s += `<line x1="${fmt(x0 - 4)}" y1="${fmt(Y(fy))}" x2="${fmt(x0)}" y2="${fmt(Y(fy))}" stroke="${INK}" stroke-width="1"/>` + plainText(Number(v.toFixed(dec(sy))).toString(), x0 - 7, Y(fy), { size: 10, anchor: 'end' })
        }
        s += labelSvg(it.xl, x1 + 12, y0 + 14, { size: 14, anchor: 'start' }) + (it.xu ? plainText(`(${it.xu})`, x1 + 12 + 9 * labelParts(it.xl).main.length + 6, y0 + 14, { size: 11, anchor: 'start' }) : '')
        s += labelSvg(it.yl, x0 + 10, y1 - 12, { size: 14, anchor: 'start' }) + (it.yu ? plainText(`(${it.yu})`, x0 + 10 + 9 * labelParts(it.yl).main.length + 6, y1 - 12, { size: 11, anchor: 'start' }) : '')
        g(it, s)
        break
      }
      case 'data': {
        const a = byId.get(it.axes)
        // on graph paper a point outside the axes is not drawn
        const inside = ([dx, dy]) => !a.graph || (dx >= a.xmin && dx <= a.xmax && dy >= a.ymin && dy <= a.ymax)
        let s = ''
        if (it.join) {
          const pts = [...it.pts].sort((p, q) => p[0] - q[0]).map(([dx, dy]) => toFig(a, dx, dy)).map(([fx, fy]) => [X(fx), Y(fy)])
          s += pts.slice(1).map((q, k) => clipped(pts[k], q, X(a.x), Y(a.y + a.h), X(a.x + a.w), Y(a.y))).filter(Boolean).map(([p, q]) => `<path d="M${fmt(p[0])} ${fmt(p[1])}L${fmt(q[0])} ${fmt(q[1])}" stroke="${INK}" stroke-width="1.6" stroke-linecap="round" fill="none"/>`).join('')
        }
        // names with coordinates, a (2; 12), each where it covers nothing
        const said = new Map()
        if (it.names) {
          const names = namesOf(it.pts)
          const at = (v) => a.xmin + ((v - X(a.x)) / (X(a.x + a.w) - X(a.x))) * (a.xmax - a.xmin)
          const py = (v) => Y(toFig(a, 0, v)[1])
          const others = f.items.filter((i) => i.axes === it.axes)
          const lines = others.filter((i) => i.t === 'curve' && !i.off).map((c) => [c, curveOf(c, a)]).filter(([, r]) => r && r.vertical == null).map(([c, r]) => (v) => {
            const x = at(v)
            return x < (c.from ?? -Infinity) || x > (c.to ?? Infinity) ? NaN : py(r.at(x))
          })
          const fit = others.find((i) => i.t === 'fit')
          if (fit) lines.push((v) => py(fit.slope * at(v) + fit.intercept))
          const seen = it.pts.map((p, k) => [p, k]).filter(([p]) => inside(p)).map(([p, k]) => {
            const { main, sub } = labelParts(names[k])
            const first = main.length * 7 + sub.length * 5 + 2
            const [fx, fy] = toFig(a, p[0], p[1])
            return { k, name: names[k], text: coordsText(p), first, x: X(fx), y: Y(fy), w: first + coordsText(p).length * 5.9 }
          })
          if (it.join) lines.push(joined(it.pts.map((p) => toFig(a, p[0], p[1])).map(([fx, fy]) => [X(fx), Y(fy)])))
          placeTexts(seen.map((q) => [q.x, q.y, q.w]), 14, 8, lines, [X(a.x), Y(a.y + a.h), X(a.x + a.w) + 24, Y(a.y)]).forEach(([x, y], i) => said.set(seen[i].k, labelSvg(seen[i].name, x, y, { size: 14, anchor: 'start', halo: true }) + plainText(seen[i].text, x + seen[i].first, y, { size: 11.5, anchor: 'start', color: INK, halo: true })))
        }
        s += it.pts.map((p, k) => {
          if (!inside(p)) return ''
          const [fx, fy] = toFig(a, p[0], p[1])
          return `<circle${opts.ids ? ` data-pt="${k}"` : ''} cx="${fmt(X(fx))}" cy="${fmt(Y(fy))}" r="3.2" fill="${INK}"/>${it.names ? said.get(k) : p[2] ? labelSvg(p[2], X(fx) + 7, Y(fy) - 10, { size: 13, anchor: 'start', halo: true }) : ''}`
        }).join('')
        g(it, s)
        break
      }
      case 'area': {
        const A = areaOf(it, f)
        if (!A) break
        const a = A.a
        const color = colorOf(A.c, f)
        const [lo, hi] = [Math.max(A.from, a.xmin), Math.min(A.to, a.xmax)]
        if (!(hi > lo)) break
        const px = (v) => X(a.x + ((v - a.xmin) / (a.xmax - a.xmin)) * a.w)
        const py = (v) => Y(a.y + ((Math.max(a.ymin, Math.min(a.ymax, v)) - a.ymin) / (a.ymax - a.ymin)) * a.h)
        const at = Array.from({ length: 121 }, (_, k) => lo + ((hi - lo) * k) / 120)
        let s = `<path d="M${fmt(px(lo))} ${fmt(py(0))}${at.map((v) => `L${fmt(px(v), 1)} ${fmt(py(A.r.at(v)), 1)}`).join('')}L${fmt(px(hi))} ${fmt(py(0))}Z" fill="${color}" fill-opacity="0.14"/>`
        for (const v of [lo, hi]) s += `<path d="M${fmt(px(v))} ${fmt(py(0))}V${fmt(py(A.r.at(v)))}" stroke="${color}" stroke-width="1" fill="none"/>`
        // its size, in the tallest part of it, when it fits
        const m = at.slice(20, 101).reduce((b, v) => (Math.abs(A.r.at(v)) > Math.abs(A.r.at(b)) * 1.05 ? v : b), (lo + hi) / 2)
        const text = areaText(A.value, a)
        if (Math.abs(py(A.r.at(m)) - py(0)) > 24 && px(hi) - px(lo) > text.length * 6.6 + 8) {
          const half = text.length * 3.3 + 4
          s += plainText(text, Math.max(px(lo) + half, Math.min(px(hi) - half, px(m))), (py(A.r.at(m)) + py(0)) / 2, { size: 12, color })
        }
        g(it, s)
        break
      }
      case 'curve': {
        const a = byId.get(it.axes)
        const r = it.off ? null : curveOf(it, a)
        if (!r) break
        const curves = f.items.filter((i) => i.t === 'curve')
        const color = colorOf(it, f)
        const px = (v) => X(a.x + ((v - a.xmin) / (a.xmax - a.xmin)) * a.w)
        const py = (v) => Y(a.y + ((v - a.ymin) / (a.ymax - a.ymin)) * a.h)
        const [top, bottom] = [Y(a.y + a.h), Y(a.y)]
        let pieces = []
        if (r.vertical != null) {
          if (r.vertical >= a.xmin && r.vertical <= a.xmax) pieces = [[[px(r.vertical), bottom], [px(r.vertical), top]]]
        } else {
          const [lo, hi] = [Math.max(it.from ?? a.xmin, a.xmin), Math.min(it.to ?? a.xmax, a.xmax)]
          if (hi > lo) pieces = trace(r.at, lo, hi, px, py, top, bottom)
        }
        const d = pieces.map((ps) => ps.map((p, k) => `${k ? 'L' : 'M'}${fmt(p[0], 1)} ${fmt(p[1], 1)}`).join('')).join('')
        let s = d ? `<path d="${d}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>` : ''
        // its name (f, v_1) beside its right end, a little inside the axes; not when the axis already says it
        if (r.name && !(sameLabel(r.name, a.yl) && curves.filter((c) => !c.off && curveOf(c, a)).length === 1) && pieces.length) {
          const last = pieces.at(-1)
          const x = Math.min(last.at(-1)[0], px(a.xmax) - 14)
          const p = last.reduce((m, q) => (Math.abs(q[0] - x) < Math.abs(m[0] - x) ? q : m))
          const before = last[Math.max(0, last.indexOf(p) - 6)]
          const up = before[1] >= p[1]
          s += labelSvg(r.name, Math.max(px(a.xmin) + 8, p[0] - 9), Math.max(top + 9, Math.min(bottom - 9, p[1] + (up ? -9 : -13))), { size: 14, color, halo: true })
        }
        if (s) g(it, s)
        break
      }
      case 'fit': {
        const a = byId.get(it.axes)
        // the line across the axes, clipped to their box
        const ys = (x) => it.slope * x + it.intercept
        let xa = a.xmin
        let xb = a.xmax
        const clip = (x) => Math.max(a.xmin, Math.min(a.xmax, x))
        if (it.slope) {
          const xlo = (a.ymin - it.intercept) / it.slope
          const xhi = (a.ymax - it.intercept) / it.slope
          xa = clip(Math.max(xa, Math.min(xlo, xhi)))
          xb = clip(Math.min(xb, Math.max(xlo, xhi)))
        }
        const [p1x, p1y] = toFig(a, xa, ys(xa))
        const [p2x, p2y] = toFig(a, xb, ys(xb))
        const color = a.graph ? INK : ACCENT
        let s = `<line x1="${fmt(X(p1x))}" y1="${fmt(Y(p1y))}" x2="${fmt(X(p2x))}" y2="${fmt(Y(p2y))}" stroke="${color}" stroke-width="1.6"/>`
        if (it.show) s += plainText(`slope ${a.graph ? tickText(Number(fmt(it.slope, 3))) : fmt(it.slope, 3)}${slopeUnit(a) ? ' ' + slopeUnit(a) : ''}`, X(p2x) - (a.graph ? 12 : 4), Y(p2y) + (a.graph && p2y > a.y + a.h - 0.8 ? 10 : -12), { size: 11, anchor: 'end', color, halo: a.graph })
        g(it, s)
        break
      }
      case 'wave': {
        let d = ''
        const steps = Math.max(24, Math.round((it.len / it.lambda) * 24))
        for (let k = 0; k <= steps; k++) {
          const x = it.x + (it.len * k) / steps
          const y = it.y + it.amp * Math.sin((2 * Math.PI * (x - it.x)) / it.lambda)
          d += `${k ? 'L' : 'M'}${fmt(X(x))} ${fmt(Y(y))}`
        }
        g(it, `<path d="${d}" fill="none" stroke="${INK}" stroke-width="1.6"${dashOf(it)}/>` + line(it.x, it.y, it.x + it.len, it.y, { w: 0.8, color: SOFT, dash: '3 4' }) + (it.label ? labelSvg(it.label, X(it.x + it.len) + 10, Y(it.y)) : ''))
        break
      }
      case 'circle':
        g(it, `<circle cx="${fmt(X(it.x))}" cy="${fmt(Y(it.y))}" r="${fmt(it.r * UNIT)}" fill=${fillOf(it)} stroke="${INK}" stroke-width="1.6"${dashOf(it)}/>` + (it.label ? labelSvg(it.label, X(it.x + it.r * 0.75) + 8, Y(it.y + it.r * 0.75) - 8) : ''))
        break
      case 'arc':
      case 'angle': {
        const span = norm360(it.a2 - it.a1) || 360
        const p1 = [it.x + it.r * Math.cos(rad(it.a1)), it.y + it.r * Math.sin(rad(it.a1))]
        const p2 = [it.x + it.r * Math.cos(rad(it.a2)), it.y + it.r * Math.sin(rad(it.a2))]
        const s = `<path d="M${fmt(X(p1[0]))} ${fmt(Y(p1[1]))}A${fmt(it.r * UNIT)} ${fmt(it.r * UNIT)} 0 ${span > 180 ? 1 : 0} 0 ${fmt(X(p2[0]))} ${fmt(Y(p2[1]))}" fill="none" stroke="${INK}" stroke-width="${it.t === 'angle' ? 1.1 : 1.6}"${dashOf(it)}/>`
        const mid = rad(it.a1 + span / 2)
        const lab = it.label ? labelSvg(it.label, X(it.x + (it.r + 0.6) * Math.cos(mid)), Y(it.y + (it.r + 0.6) * Math.sin(mid)), { size: 13, italic: !/°/.test(it.label) }) : ''
        g(it, s + lab)
        break
      }
      case 'wire': {
        const d = it.pts.map((p, i) => `${i ? 'L' : 'M'}${fmt(X(p[0]))} ${fmt(Y(p[1]))}`).join('')
        g(it, `<path d="${d}" fill="none" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>`)
        break
      }
      case 'comp':
        g(it, compSvg(it, X, Y))
        break
      case 'lens': {
        const top = it.y + it.h / 2
        const bot = it.y - it.h / 2
        let s = line(it.x, bot, it.x, top, { w: 1.8 })
        if (it.kind === 'convex') s += head(X(it.x), Y(top), -Math.PI / 2, 8) + head(X(it.x), Y(bot), Math.PI / 2, 8)
        else s += head(X(it.x), Y(top) + 8, Math.PI / 2, 8) + head(X(it.x), Y(bot) - 8, -Math.PI / 2, 8)
        if (it.f) for (const s2 of [-1, 1]) s += `<circle cx="${fmt(X(it.x + s2 * it.f))}" cy="${fmt(Y(it.y))}" r="2.4" fill="${INK}"/>` + labelSvg('F', X(it.x + s2 * it.f), Y(it.y) + 12, { size: 13 })
        s += line(it.x - Math.max(it.h, (it.f || 0) * 1.6), it.y, it.x + Math.max(it.h, (it.f || 0) * 1.6), it.y, { w: 0.8, color: SOFT, dash: '8 4 2 4' })
        if (it.label) s += labelSvg(it.label, X(it.x) + 12, Y(top) + 4)
        g(it, s)
        break
      }
      case 'ray': {
        let s = `<path d="${it.pts.map((p, i) => `${i ? 'L' : 'M'}${fmt(X(p[0]))} ${fmt(Y(p[1]))}`).join('')}" fill="none" stroke="${ACCENT}" stroke-width="1.6" stroke-linejoin="round"/>`
        for (let k = 1; k < it.pts.length; k++) {
          const [a, b] = [it.pts[k - 1], it.pts[k]]
          const ang = Math.atan2(-(b[1] - a[1]), b[0] - a[0])
          s += head(X((a[0] + b[0]) / 2) + 4 * Math.cos(ang), Y((a[1] + b[1]) / 2) + 4 * Math.sin(ang), ang, 8, ACCENT)
        }
        if (it.label) s += labelSvg(it.label, X(it.pts[0][0]) - 4, Y(it.pts[0][1]) - 12, { color: ACCENT })
        g(it, s)
        break
      }
      case 'body': {
        const s = `<rect x="${fmt(X(it.x - it.w / 2))}" y="${fmt(Y(it.y + it.h / 2))}" width="${fmt(it.w * UNIT)}" height="${fmt(it.h * UNIT)}" rx="2" fill=${fillOf(it, '#f6f2e4')} stroke="${INK}" stroke-width="1.6"${dashOf(it)}${it.rot ? ` transform="rotate(${fmt(-it.rot)} ${fmt(X(it.x))} ${fmt(Y(it.y))})"` : ''}/>`
        g(it, s + (it.label ? labelSvg(it.label, X(it.x), Y(it.y), { size: 14 }) : '') + `<circle cx="${fmt(X(it.x))}" cy="${fmt(Y(it.y))}" r="2" fill="${INK}" opacity="${it.label ? 0 : 0.7}"/>`)
        break
      }
      case 'point':
        g(it, `<circle cx="${fmt(X(it.x))}" cy="${fmt(Y(it.y))}" r="3.4" fill="${INK}"/>` + (it.label ? labelSvg(it.label, X(it.x) + 10, Y(it.y) - 10) : ''))
        break
      case 'arrow': {
        const [sx, sy] = arrowStart(it, byId)
        const [ex, ey] = arrowEnd(it, byId)
        const kind = arrowKind(it)
        const solid = kind === 'force' || kind === 'vector'
        const color = solid ? INK : ACCENT
        const a = Math.atan2(-(ey - sy), ex - sx)
        const len = Math.hypot(X(ex) - X(sx), Y(ey) - Y(sy))
        const ex2 = X(ex) - 4 * Math.cos(a)
        const ey2 = Y(ey) - 4 * Math.sin(a)
        let s = `<line x1="${fmt(X(sx))}" y1="${fmt(Y(sy))}" x2="${fmt(len > 8 ? ex2 : X(ex))}" y2="${fmt(len > 8 ? ey2 : Y(ey))}" stroke="${color}" stroke-width="${solid ? 2 : 1.6}"${it.dash ? dashOf(it) : solid ? '' : ' stroke-dasharray="5 3"'}/>` + head(X(ex), Y(ey), a, solid ? 10 : 8, color)
        // the label beside the tip, pushed out along the arrow and a little to its left
        const lx = X(ex) + 13 * Math.cos(a) - 9 * Math.sin(a)
        const ly = Y(ey) + 13 * Math.sin(a) + 9 * Math.cos(a)
        s += labelSvg(it.label || '', lx, ly, { color })
        g(it, s)
        break
      }
      case 'text':
        if (it.m) g(it, labelSvg(it.text, X(it.x), Y(it.y), { size: sizeOf(it), italic: /^\\?\p{L}+(?:['′]|$|_)/u.test(it.text) && !/\s/.test(it.text) }))
        else g(it, labelSvg(it.text, X(it.x), Y(it.y), { size: sizeOf(it), italic: false, anchor: 'start', prose: true }))
        break
    }
  }
  // the normals where rays meet a surface, dashed
  for (const h of rayHits(f)) {
    const L = 1.4
    const n = rad(h.normal)
    out.push(line(h.at[0] - L * Math.cos(n), h.at[1] - L * Math.sin(n), h.at[0] + L * Math.cos(n), h.at[1] + L * Math.sin(n), { w: 0.9, color: SOFT, dash: '4 3' }))
  }
  for (const k of nodeDots) {
    const [x, y] = k.split(',').map(Number)
    out.push(`<circle cx="${fmt(X(x))}" cy="${fmt(Y(y))}" r="3" fill="${INK}"/>`)
  }
  // the builders (ids) and a measurement (whole) see the page as it is
  const [x, y, w, h] = f.crop && !opts.ids && !opts.whole ? f.crop : [0, 0, W, H]
  const bg = opts.transparent ? '' : `<rect${x || y ? ` x="${x}" y="${y}"` : ''} width="${w}" height="${h}" fill="#ffffff"/>`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${x} ${y} ${w} ${h}" role="img"><title>${escText(summary(f))}</title>${bg}${out.join('')}</svg>`
}

// one circuit component between its two terminals: leads, then the symbol in the middle
function compSvg(c, X, Y) {
  const x1 = X(c.x1)
  const y1 = Y(c.y1)
  const x2 = X(c.x2)
  const y2 = Y(c.y2)
  const L = Math.hypot(x2 - x1, y2 - y1)
  const cx = (x1 + x2) / 2
  const cy = (y1 + y2) / 2
  const ang = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI
  const half = Math.min(L / 2, { battery: 6, capacitor: 6, resistor: 18, lamp: 11, source: 12, diode: 9, switch: 13, ammeter: 12, voltmeter: 12 }[c.kind])
  const ux = (x2 - x1) / (L || 1)
  const uy = (y2 - y1) / (L || 1)
  const lead = (s, e) => `<line x1="${fmt(s[0])}" y1="${fmt(s[1])}" x2="${fmt(e[0])}" y2="${fmt(e[1])}" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"/>`
  let s = lead([x1, y1], [cx - ux * half, cy - uy * half]) + lead([cx + ux * half, cy + uy * half], [x2, y2])
  const st = `stroke="${INK}" stroke-width="1.6" fill="none"`
  let sym = ''
  switch (c.kind) {
    case 'resistor':
      sym = `<rect x="-18" y="-7" width="36" height="14" fill="#fff" stroke="${INK}" stroke-width="1.6"/>`
      break
    case 'lamp':
      sym = `<circle r="11" fill="#fff" ${st.replace('fill="none"', '')}/><path d="M-7.8 -7.8L7.8 7.8M-7.8 7.8L7.8 -7.8" ${st}/>`
      break
    case 'battery':
      sym = `<path d="M-6 -13V13" ${st}/><path d="M6 -6.5V6.5" stroke="${INK}" stroke-width="4"/><text x="-12" y="-14" font-size="11" font-family="system-ui, sans-serif" fill="${INK}" text-anchor="middle">+</text>`
      break
    case 'source':
      sym = `<circle r="12" fill="#fff" ${st.replace('fill="none"', '')}/><path d="M-7 0C-4.5 -6 -2 -6 0 0S4.5 6 7 0" ${st}/>`
      break
    case 'capacitor':
      sym = `<path d="M-6 -12V12M6 -12V12" ${st}/>`
      break
    case 'diode':
      sym = `<path d="M-9 -8L7 0L-9 8Z" fill="#fff" stroke="${INK}" stroke-width="1.6"/><path d="M8 -8V8" ${st}/>`
      break
    case 'switch':
      sym = `<circle cx="-13" r="2.4" fill="${INK}"/><circle cx="13" r="2.4" fill="${INK}"/><path d="M-13 0L${c.open ? '10 -11' : '13 0'}" ${st}/>`
      break
    case 'ammeter':
    case 'voltmeter':
      sym = `<circle r="12" fill="#fff" ${st.replace('fill="none"', '')}/><text font-size="13" font-family="system-ui, sans-serif" font-weight="600" fill="${INK}" text-anchor="middle" dominant-baseline="central" transform="rotate(${fmt(-ang)})">${c.kind === 'ammeter' ? 'A' : 'V'}</text>`
      break
  }
  s += `<g transform="translate(${fmt(cx)} ${fmt(cy)}) rotate(${fmt(ang)})">${sym}</g>`
  if (c.label) {
    // beside the symbol, on its upper (or left) side
    let nx = uy
    let ny = -ux
    if (ny > 0.01 || (Math.abs(ny) <= 0.01 && nx > 0)) (nx = -nx), (ny = -ny)
    s += labelSvg(c.label, cx + nx * (half > 10 ? 22 : 20), cy + ny * (half > 10 ? 20 : 20), { size: 14 })
  }
  return s
}

// ---------------------------------------------------------------- what the marking guidelines ask of a figure
// A guideline line that names a figure step: "figure 2 p: G down, N perpendicular to the slope, F_μ along the slope
// against the motion; no extra forces" (also "a) figure 2 p: ...", "- Figure (2 p): ..."). -> [{ part, points, text }]
const FIG_LINE = /^\s*(?:[-*•]\s*)?(?:([A-Za-z0-9]{1,8})\)\s*)?(?:the\s+)?(?:figure|kuvio|kuva|diagram)\b[^:\n]*?\(?\s*(\d{1,2})\s*p(?:oints?|istettä|\.)?\s*\)?\s*:\s*(.+)$/i
export function figureSteps(guidelines) {
  const out = []
  for (const l of String(guidelines || '').split('\n')) {
    const m = l.match(FIG_LINE)
    if (m) out.push({ part: m[1] || null, points: Number(m[2]), text: m[3].trim() })
  }
  return out
}
const COMP_WORDS = { battery: /\bbatter(y|ies)|paristo/i, resistor: /\bresistors?\b|vastus/i, lamp: /\blamps?\b|\bbulbs?\b|lamppu/i, capacitor: /\bcapacitors?\b|kondensaattori/i, diode: /\bdiodes?\b/i, switch: /\bswitch(es)?\b|kytkin/i, ammeter: /\bammeters?\b|virtamittari/i, voltmeter: /\bvoltmeters?\b|jännitemittari/i, source: /\b(voltage )?source\b|jännitelähde/i }
// the requirement text -> what it asks: { kind: 'forces'|'circuit'|'graph'|'other', forces: [{label, want}], noExtra, ... }
export function parseRequirement(text) {
  const t = String(text || '')
  const parts = t.split(/[;,]|\s+and\s+(?=[A-Z])/).map((s) => s.trim()).filter(Boolean)
  const req = { text: t, kind: 'other', forces: [], noExtra: /\bno (other|extra|additional) forces?\b|\bno extra\b|ei muita voimia/i.test(t), comps: [], across: [], graph: null, motion: null }
  if (/\bmov(es|ing)\s+up\b|\bslides?\s+up\b|\bup the slope\b.*\bmotion\b/i.test(t)) req.motion = 'up'
  if (/\bmov(es|ing)\s+down\b|\bslides?\s+down\b/i.test(t)) req.motion = 'down'
  if (Object.values(COMP_WORDS).some((re) => re.test(t)) || /\bcircuit\b|kytkentä/i.test(t)) {
    req.kind = 'circuit'
    for (const [k, re] of Object.entries(COMP_WORDS)) if (re.test(t)) req.comps.push(k)
    for (const m of t.matchAll(/voltmeter\s+(?:across|in parallel (?:with|to)|parallel to|over)\s+(?:the\s+)?([A-Za-zÅÄÖåäö0-9_]+)/gi)) req.across.push(m[1])
    req.ammeterSeries = /ammeter[^;,]*\bseries\b/i.test(t)
    return req
  }
  if (/\(\s*[^,()]+,\s*[^,()]+\)\s*-?\s*(graph|kuvaaja|diagram)|\bgraph\b|\baxes\b|\bfitted line\b|\bline of best fit\b|kuvaaja|sovite/i.test(t)) {
    const ax = t.match(/\(\s*([^,()]+?)\s*,\s*([^,()]+?)\s*\)/)
    const sl = t.match(/slope\s*(?:≈|=|about|of)?\s*(-?\d+(?:[.,]\d+)?)/i)
    req.kind = 'graph'
    req.graph = { x: ax?.[1] || null, y: ax?.[2] || null, fit: /fitted|fit\b|line|sovite|suora/i.test(t), slope: sl ? Number(sl[1].replace(',', '.')) : null }
    return req
  }
  for (const p of parts) {
    const m = p.match(/^(?:the\s+)?([A-Za-zΑ-Ωα-ω](?:_?\{?[A-Za-zΑ-Ωα-ω0-9\\]+\}?)?)\s+(.+)$/)
    if (!m || /^(no|ei)$/i.test(m[1])) continue
    const w = m[2].toLowerCase()
    let want = null
    const deg = w.match(/(-?\d+(?:\.\d+)?)\s*°/)
    if (/perpendicular|normal to|kohtisuoraan/.test(w)) want = { rel: 'normal' }
    else if (/along|parallel to the (slope|incline|surface)|pinnan suuntaisesti|rinteen suuntaisesti/.test(w)) {
      want = { rel: 'along' }
      if (/against|opposite|vastakkais/.test(w)) want.sense = 'against'
      else if (/up the (slope|incline)|uphill|ylös/.test(w)) want.sense = 'up'
      else if (/down the (slope|incline)|downhill|alas/.test(w)) want.sense = 'down'
      else if (/with the motion|direction of (the )?motion|liikkeen suuntaan/.test(w)) want.sense = 'with'
    } else if (deg) want = { dir: norm360(Number(deg[1])) }
    else if (/\b(straight |vertically )?down(ward)?s?\b|alaspäin/.test(w)) want = { dir: 270 }
    else if (/\b(straight |vertically )?up(ward)?s?\b|ylöspäin/.test(w)) want = { dir: 90 }
    else if (/\bleft\b|vasemmalle/.test(w)) want = { dir: 180 }
    else if (/\bright\b|oikealle/.test(w)) want = { dir: 0 }
    else if (/toward|centre|center|keskipiste/.test(w)) want = { rel: 'centre' }
    req.forces.push({ label: m[1], want })
  }
  if (req.forces.length || req.noExtra) req.kind = 'forces'
  return req
}

// one figure against one requirement -> { ok, problems: [..], notes: [..] }
export function checkFigure(input, requirement) {
  const f = clean(input)
  const req = typeof requirement === 'string' ? parseRequirement(requirement) : requirement
  const problems = []
  const notes = []
  if (!f) return { ok: false, problems: ['there is no figure'], notes }
  const byId = byIdOf(f)
  if (req.kind === 'forces') {
    const arrows = f.items.filter((i) => i.t === 'arrow')
    const forces = arrows.filter((a) => arrowKind(a) === 'force')
    // the body the forces act on: the one most arrows start from
    const count = new Map()
    for (const a of forces) if (a.from) count.set(a.from, (count.get(a.from) || 0) + 1)
    const bodyId = [...count].sort((a, b) => b[1] - a[1])[0]?.[0] || null
    const body = bodyId ? byId.get(bodyId) : null
    const onBody = forces.filter((a) => !bodyId || a.from === bodyId)
    const inc = inclineOf(f, body?.t === 'body' ? body : null)
    const G = inc ? inclineGeom(inc) : null
    // which way the body moves: a velocity (or acceleration) arrow along the slope, or the guideline's words
    let motion = req.motion
    if (!motion && G) {
      const v = arrows.find((a) => arrowKind(a) === 'velocity') || arrows.find((a) => arrowKind(a) === 'acceleration')
      if (v) motion = angDiff(v.dir, G.up) < 90 ? 'up' : 'down'
    }
    for (const a of onBody) if (!a.label) problems.push(`an arrow at ${fmt(a.dir, 0)}° has no label`)
    for (const need of req.forces) {
      const found = onBody.filter((a) => sameLabel(a.label, need.label))
      if (!found.length) {
        problems.push(`${need.label} is missing`)
        continue
      }
      if (found.length > 1) problems.push(`${need.label} is drawn ${found.length} times`)
      const a = found[0]
      const w = need.want
      if (!w) continue
      let ok = []
      let say = ''
      if (w.dir != null) {
        ok = [w.dir]
        say = `${fmt(w.dir, 0)}°`
      } else if (w.rel === 'normal') {
        if (!G) {
          notes.push(`${need.label}: no incline or surface in the figure to be perpendicular to`)
          continue
        }
        ok = [G.normal]
        say = `perpendicular to the incline (${fmt(G.normal, 0)}°)`
      } else if (w.rel === 'along') {
        if (!G) {
          notes.push(`${need.label}: no incline in the figure to be along`)
          continue
        }
        const up = G.up
        const down = G.down
        if (w.sense === 'up') (ok = [up]), (say = `up the slope (${fmt(up, 0)}°)`)
        else if (w.sense === 'down') (ok = [down]), (say = `down the slope (${fmt(down, 0)}°)`)
        else if ((w.sense === 'against' || w.sense === 'with') && motion) {
          const against = motion === 'up' ? down : up
          ok = [w.sense === 'against' ? against : motion === 'up' ? up : down]
          say = `along the slope ${w.sense === 'against' ? 'against' : 'with'} the motion (${fmt(ok[0], 0)}°)`
        } else {
          ok = [up, down]
          say = 'along the slope'
          if (w.sense) notes.push(`${need.label}: the figure does not show which way the body moves, so only "along the slope" was checked`)
        }
      } else continue
      const off = Math.min(...ok.map((d) => angDiff(a.dir, d)))
      if (off > TOLERANCE) problems.push(`${need.label} points at ${fmt(a.dir, 0)}°, but it should be ${say}: ${fmt(off, 0)}° off (more than ±${TOLERANCE}°)`)
    }
    const extra = onBody.filter((a) => a.label && !req.forces.some((n) => sameLabel(a.label, n.label)))
    if (extra.length) (req.noExtra ? problems : notes).push(`${req.noExtra ? 'extra force' : 'also drawn'}: ${extra.map((a) => a.label).join(', ')}`)
  } else if (req.kind === 'circuit') {
    const comps = f.items.filter((i) => i.t === 'comp')
    if (!comps.length) problems.push('the figure is not a circuit')
    for (const k of req.comps) if (!comps.some((c) => c.kind === k || (k === 'source' && c.kind === 'battery') || (k === 'battery' && c.kind === 'source'))) problems.push(`no ${COMPONENT_NAME[k]} in the circuit`)
    problems.push(...circuitProblems(f))
    const { edges } = circuitGraph(f)
    for (const target of req.across) {
      const vm = edges.filter((e) => e.c.kind === 'voltmeter')
      const tg = edges.filter((e) => e.c.kind !== 'voltmeter' && (sameLabel(e.c.label, target) || e.c.kind === target.toLowerCase() || COMP_WORDS[e.c.kind]?.test(target)))
      if (!vm.length || !tg.length) continue
      if (!vm.some((v) => tg.some((x) => pairOf(x) === pairOf(v)))) problems.push(`the voltmeter is not across the ${target}`)
    }
    // a circuit must be closed: every component end meets at least one other terminal
    const { degree } = circuitGraph(f)
    for (const e of edges) for (const n of [e.a, e.b]) if ((degree.get(n) || 0) < 2) {
      problems.push(`the ${COMPONENT_NAME[e.c.kind]}${e.c.label ? ' ' + e.c.label : ''} has an end that is not connected`)
      break
    }
  } else if (req.kind === 'graph') {
    const ax = f.items.filter((i) => i.t === 'axes')
    if (!ax.length) problems.push('the figure has no axes')
    const a = ax[0]
    if (a && req.graph) {
      if (req.graph.x && !sameLabel(a.xl, req.graph.x)) problems.push(`the horizontal axis is ${a.xl}, not ${req.graph.x}`)
      if (req.graph.y && !sameLabel(a.yl, req.graph.y)) problems.push(`the vertical axis is ${a.yl}, not ${req.graph.y}`)
      if (!a.xu || !a.yu) problems.push('an axis has no unit')
      const data = f.items.filter((i) => i.t === 'data' && i.axes === a.id)
      // a graph drawn from its formula needs no points, unless the guidelines name them
      const curves = f.items.filter((i) => i.t === 'curve' && !i.off && i.axes === a.id)
      const drawn = curves.some((c) => curveOf(c, a))
      if ((!drawn || /\b(points?|measured|measurements?|data)\b|pistee|mittau/i.test(req.text)) && !data.some((d) => d.pts.length >= 2)) problems.push('the measured points are not plotted')
      // the line: fitted to the points, or drawn from its formula when nothing had to be fitted
      const lines = /fit|sovite/i.test(req.text) ? [] : curves.map((c) => lineOfCurve(c, a)).filter(Boolean)
      const near = (l) => Math.abs(l.slope - req.graph.slope)
      const fit = f.items.find((i) => i.t === 'fit' && i.axes === a.id) || (req.graph.slope != null ? lines.sort((p, q) => near(p) - near(q))[0] : lines[0]) || (/fit|sovite/i.test(req.text) ? null : data.filter((d) => d.join).map((d) => leastSquares(d.pts))[0])
      if (req.graph.fit && !fit) problems.push('there is no fitted line')
      if (fit && req.graph.slope != null && Math.abs(fit.slope - req.graph.slope) > Math.abs(req.graph.slope) * 0.1) problems.push(`the line's slope is ${fmt(fit.slope, 3)}, the guidelines expect about ${req.graph.slope}`)
    }
  }
  return { ok: problems.length === 0, problems, notes }
}

// The figure steps of a task's guidelines, each checked against the figures of the answer (of its part):
// answers: [{ part: label or null, figures: [figure] }]. -> [{ part, points, text, ok, problems, notes, figure (index) }]
export function checkSteps(guidelines, answers) {
  const steps = figureSteps(guidelines)
  return steps.map((s) => {
    const pool = answers.filter((a) => !s.part || String(a.part) === s.part).flatMap((a) => a.figures.map((fig) => ({ fig, part: a.part })))
    if (!pool.length) return { ...s, ok: false, problems: ['the answer has no figure'], notes: [], figure: -1 }
    const req = parseRequirement(s.text)
    // the answer's figure that fits best (fewest problems); a step without a part takes the part of that figure
    let best = null
    pool.forEach(({ fig, part }, i) => {
      const r = checkFigure(fig, req)
      if (!best || r.problems.length < best.problems.length) best = { ...r, figure: i, part: s.part || part || null }
    })
    return { ...s, ...best }
  })
}
