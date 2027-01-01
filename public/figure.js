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

import { boxOfKey, cleanKey, ROW, SAMPLE, wordsAt } from './figurekey.js'
import { hasOver, isAmount, isFormula, isTex, texSvg, measure, raised, withOver, withoutOver } from './minitex.js'
import { cleanGeo, cutLine, describeGeo, packPen, packPens, partsOf, placesOf, unpackPen } from './graphgeo.js'
import { cleanPart, isPart, NAMES, PARTS, partStrokes, partWords, threeEnds } from './figureparts.js'
import { atOf, canLeave, canPin, cleanFix, fitItem, fitParts, formOf, isFit, KINDS, nearness, nearText, texOf } from './curvefit.js'
import { cleanSays, fitLetters, heldIn, labelOf, onAxis } from './fitlabel.js'
import { boxAt, inkOf, placeLabel } from './figurelabels.js'
import { cleanStat, describeStat, drawStat } from './statfigure.js'
import { PICTURE_NAME } from './picfile.js'
import { cleanScene, describeScene, solve, titleOf } from './space.js'
import { build, framed, toSvg } from './spacedraw.js'
import { endsOf, stretches, within } from './cases.js'
import { outline } from './planecurve.js'
import * as Steps from './graphsteps.js'
import { tryRead, read as readFn, UnitError, trace, varOf, lettersOf, isParam, paramTex, MAX_PIECES, ownOf, allSet, needed } from './realfn.js'

export const UNIT = 24
export const PAD = 14
export const MAX_JSON = 6000
export const MAX_SET = 12 // lines of the task that a graph's functions take their names from
export const MAX_LETTERS = 8
export const MAX_ITEMS = 160
export const MAX_CURVES = 12 // twice what the graph builder draws: each one costs hundreds of values, and anyone can ask for a picture
export const TOLERANCE = 10 // degrees: a direction further off than this is wrong
export const COMPONENTS = ['battery', 'source', 'resistor', 'lamp', 'capacitor', 'diode', 'switch', 'ammeter', 'voltmeter', 'cell', 'adjustable', 'solar', 'rheostat', 'thermistor', 'ldr', 'varcap', 'coil', 'corecoil', 'fuse', 'led', 'twoway', 'motor', 'generator', 'ohmmeter', 'oscilloscope', 'device', 'crossing', 'ground']
export const COMPONENT_NAME = { battery: 'battery', source: 'voltage source', resistor: 'resistor', lamp: 'lamp', capacitor: 'capacitor', diode: 'diode', switch: 'switch', ammeter: 'ammeter', voltmeter: 'voltmeter', cell: 'battery with internal resistance', adjustable: 'adjustable voltage source', solar: 'solar cell', rheostat: 'variable resistor', thermistor: 'thermistor', ldr: 'light-dependent resistor', varcap: 'variable capacitor', coil: 'coil', corecoil: 'coil with an iron core', fuse: 'fuse', led: 'LED', twoway: 'two-way switch', motor: 'motor', generator: 'generator', ohmmeter: 'ohmmeter', oscilloscope: 'oscilloscope', device: 'component', crossing: 'wire that crosses another without touching it', ground: 'ground' }
// what a component counts as when the marking guidelines ask for the plain one
const COUNTS_AS = { cell: ['battery', 'source'], battery: ['source'], source: ['battery'], adjustable: ['source', 'battery'], solar: ['source'], generator: ['source'], rheostat: ['resistor'], thermistor: ['resistor'], ldr: ['resistor'], varcap: ['capacitor'], led: ['diode'], twoway: ['switch'] }
const countsAs = (c, k) => c.kind === k || Boolean(COUNTS_AS[c.kind]?.includes(k))
export const TYPES = ['body', 'point', 'arrow', 'line', 'poly', 'incline', 'angle', 'axes', 'data', 'fit', 'curve', 'area', 'tangent', 'geo', 'circle', 'arc', 'text', 'comp', 'wire', 'ray', 'mirror', 'interface', 'lens', 'wave', 'spring', 'pulley', 'solid', 'part', 'pen', 'scale', 'stat', 'picture', 'graph', 'space', 'key']
export const SOLIDS = ['box', 'cylinder', 'cone', 'pyramid', 'sphere', 'prism']
export const MAX_PICTURES = 4 // under one drawing
export const MAX_GRAPHS = 4 // from the grapher, in one drawing
const EXTRAS = ['h0', 'h1', 'h2', 'm0', 'm1', 'm2', 'b0', 'b1', 'b2', 'o', 'i']
const ARROW_KINDS = ['force', 'velocity', 'acceleration', 'vector', 'other']
export const MAX_CORNERS = 12
export const MAX_TEXT = 160
export { isTex, hasOver, withoutOver }
export const sizeOf = (it) => it.s || (it.m ? 16 : 14) // of a text
// how a thing can look (the number keys of the Figure editor): its colour (`c`, 0 is ink), dashed, thick, shaded
export const INK_COLORS = ['#1d2433', '#2f6bd8', '#c62a47', '#1c8248', '#7a4fd0', '#d4621c']
export const COLOR_NAMES = ['black', 'blue', 'red', 'green', 'violet', 'orange']
export const LOOKS = {
  dash: ['line', 'poly', 'circle', 'arc', 'arrow', 'wave', 'body', 'pen', 'part'],
  bold: ['line', 'poly', 'circle', 'arc', 'arrow', 'wave', 'body', 'incline', 'wire', 'ray', 'angle', 'spring', 'pulley', 'solid', 'pen', 'part', 'scale'],
  fill: ['poly', 'circle', 'body', 'pulley', 'solid', 'pen', 'part'],
}
export const canLook = (it, k) => (k === 'c' ? !['axes', 'data', 'fit', 'curve', 'area', 'tangent', 'geo', 'interface', 'stat', 'picture', 'graph', 'space', 'key'].includes(it.t) : LOOKS[k].includes(it.t) && (it.t !== 'part' || k === 'bold' || Boolean(PARTS[it.kind].shape)) && !(it.t === 'pen' && k === 'fill' && !it.close))
// whose label finds its place by itself (public/figurelabels.js) and can be moved by hand: then `lp` says where its middle
// stands, [right, up] from the thing's own place for it (the tip of an arrow)
export const canMoveLabel = (it) => ['arrow', 'body', 'point', 'part', 'line', 'spring', 'circle', 'pulley', 'arc', 'angle', 'comp', 'ray', 'pen', 'lens', 'wave', 'scale', 'mirror', 'interface', 'incline', 'solid'].includes(it?.t) && Boolean(it.label)
// what forces start from and what stands on a slope: a body, or a part like one (a car, a ball)
export const isBody = (it) => it?.t === 'body' || (it?.t === 'part' && Boolean(PARTS[it.kind].sits))
export const holdsArrow = (it) => it?.t === 'body' || it?.t === 'point' || it?.t === 'part'
export const MAX_PEN_POINTS = 1500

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
const p9 = (v) => Number(Number(v).toPrecision(9))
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
  let t = withoutOver(s).trim() // a vector's line says nothing about which force it is
  t = t.replace(/\\([A-Za-z]+)/g, (m, w) => GREEK[w] || w)
  t = t.replace(/_(?:\{([^}]*)\}|(\S+))/g, (m, a, b) => '_' + (a ?? b))
  t = t.replace(/_([A-Za-z]+)/g, (m, w) => '_' + (GREEK[w] || w))
  t = t.replace(/^([A-Za-z])(mu|my)$/i, (m, a) => a + 'μ')
  return t.replace(/[\s_{}\\$]/g, '').replace(/[→⃗]/g, '')
}
export const sameLabel = (a, b) => labelKey(a) !== '' && (labelKey(a) === labelKey(b) || labelKey(a).toLowerCase() === labelKey(b).toLowerCase())
// what is drawn for a label: the name of a vector has its line, which the label itself doesn't hold
const shown = (it) => (it.vec ? withOver(it.label) : it.label)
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
// where the student lets a graph begin and end
const cutAt = (it, raw) => ['from', 'to'].forEach((k) => raw[k] != null && raw[k] !== '' && Number.isFinite(Number(raw[k])) && (it[k] = p6(raw[k])))

export const MAX_TIES = 200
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
  // how large it is shown in the answer, times its own size (public/placing.js)
  if (Number.isFinite(Number(f.k)) && Number(f.k) > 0 && Number(f.k) !== 1) out.k = Math.round(Math.max(0.4, Math.min(2.5, Number(f.k))) * 1000) / 1000
  const title = str(f.title, 60)
  if (title) out.title = title
  if (f.rad) out.rad = true // angles are written in radians
  if (f.exact) out.exact = true // the grader gets its exact numbers too, not only what is seen (public/figureseen.js)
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
        if (raw.open) it.open = true // a ring: the end of an interval that is left out
        break
      case 'part':
        if (!isPart(raw.kind)) continue
        Object.assign(it, { kind: raw.kind, x: X('x'), y: X('y'), rot: r2(norm360(num(raw.rot, -720, 720, 0))) }, cleanPart(raw, num, str))
        break
      case 'pen': {
        // a line drawn by hand, or a smooth curve through a few points; written tightly in an address (toJson)
        const p = typeof raw.pts === 'string' ? unpackPen(raw.pts)?.p : raw.pts?.flat?.().map(Number)
        if (!p || p.length < 4 || p.length % 2 || !p.every(Number.isFinite)) continue
        it.pts = Array.from({ length: Math.min(MAX_PEN_POINTS, p.length / 2) }, (_, k) => [p[2 * k], p[2 * k + 1]].map((v) => r2(Math.max(-200, Math.min(400, v)))))
        if (raw.hand) it.hand = true
        else if (raw.bent) it.bent = true // straight from corner to corner
        if (raw.close && it.pts.length > 2) it.close = true
        else if ([1, 2].includes(raw.ends)) it.ends = raw.ends
        break
      }
      case 'scale': {
        // a number line
        Object.assign(it, { x: X('x'), y: X('y'), w: num(raw.w, 2, 58, 10), min: num(raw.min, -1e6, 1e6, -5), max: num(raw.max, -1e6, 1e6, 5) })
        if (!(it.max > it.min)) it.max = it.min + 1
        const s = Number(raw.step)
        const n = (it.max - it.min) / s
        if (s > 0 && n >= 1 && n <= 60) it.step = p6(s)
        break
      }
      case 'arrow':
        if (raw.from != null && str(raw.from, 12)) it.from = str(raw.from, 12)
        Object.assign(it, { x: X('x'), y: X('y'), dir: r2(norm360(num(raw.dir, -720, 720, 0))), len: num(raw.len, 0.2, 40, 2) })
        if (raw.lock) it.lock = true // its direction was set by hand and stays
        if ([1, 2, 3].includes(raw.parts)) it.parts = raw.parts // its components (componentsOf): level and upright, along a slope, by the figure's directions
        if (ARROW_KINDS.includes(raw.kind) && raw.kind !== 'force') it.kind = raw.kind
        break
      case 'line':
      case 'mirror':
      case 'interface':
      case 'spring':
        Object.assign(it, { x1: X('x1'), y1: X('y1'), x2: X('x2', 2), y2: X('y2') })
        if (raw.t === 'line' && raw.surface) it.surface = true
        if (raw.t === 'line' && [1, 2].includes(raw.ends)) it.ends = raw.ends // arrowheads: at its end, at both
        if (raw.t === 'line' && [1, 2, 3].includes(raw.ticks)) it.ticks = raw.ticks // marks of equal length
        if (raw.t === 'line' && raw.dim) it.dim = true // a distance: arrowheads between two end marks
        if (raw.t === 'line' && raw.plus) it.plus = true // an axis of one direction: + at its end, − where it begins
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
        if (raw.reg) it.reg = true // all sides equal: it keeps its shape when a corner is pulled
        break
      }
      case 'angle':
        Object.assign(it, { x: X('x'), y: X('y'), a1: r2(norm360(num(raw.a1, -720, 720, 0))), a2: r2(norm360(num(raw.a2, -720, 720, 30))), r: num(raw.r, 0.3, 20, 1.2) })
        break
      case 'picture': {
        // a stored picture under the drawing. Only its name is kept here, never the picture. x, y is its lower left
        // corner; with axes (a graph) all four count in the axes' own numbers
        if (!PICTURE_NAME.test(String(raw.src || '')) || picturesAt(out) >= MAX_PICTURES) continue
        const axes = str(raw.axes, 12)
        const most = axes ? 1e12 : 400
        const n8 = (v, lo) => Number(num(v, lo, most, 0).toPrecision(8))
        Object.assign(it, { src: String(raw.src), x: n8(raw.x, -most), y: n8(raw.y, -most), w: n8(raw.w, 0), h: n8(raw.h, 0) })
        if (!it.w || !it.h) continue
        const rot = Math.round(norm360(num(raw.rot, -720, 720, 0)) * 10) / 10
        if (axes) it.axes = axes
        else if (rot) it.rot = rot
        if (raw.o != null && Number(raw.o) < 1) it.o = Math.round(num(raw.o, 0.15, 1, 1) * 100) / 100
        break
      }
      case 'graph': {
        // a graph made in the grapher, whole, with x, y as its lower left corner. It keeps its proportions, and no graph
        // holds another one
        if (!Array.isArray(raw.g?.items) || raw.g.items.some((i) => i?.t === 'graph') || graphsOf(out).length >= MAX_GRAPHS) continue
        const g = clean(raw.g)
        if (!isGraph(g) || picturesAt(out) + picturesAt(g) > MAX_PICTURES) continue
        delete g.k
        const [, , cw, ch] = pageOf(g)
        const w = num(raw.w, 1, 60, r2(cw / UNIT))
        Object.assign(it, { x: X('x'), y: X('y'), w, h: r2((w * ch) / cw), g })
        break
      }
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
          if (raw.eq) it.eq = true // the same scale on both axes, so that a circle is round
          const set = ['xmin', 'xmax', 'ymin', 'ymax'].filter((k) => Array.isArray(raw.set) && raw.set.includes(k))
          if (set.length) it.set = set // the ends that were typed: they stay when the graph is framed (public/graphframe.js)
          if (KEY.test(raw.link)) it.link = raw.link // the spreadsheet of a calculator that it follows (public/sheet.js)
          if (raw.sw) it.sw = true // its axes were swapped: a sheet it follows is read that way round
          if (raw.of === 'res') it.of = 'res' // how far that sheet's points are from their fit (public/sheetstats.js)
          for (const [lo, hi, step] of [['xmin', 'xmax', 'sx'], ['ymin', 'ymax', 'sy']]) {
            const [a, b, s] = [raw[lo], raw[hi], raw[step]].map(Number)
            if (Math.abs(a) <= 1e12 && Math.abs(b) <= 1e12 && p6(b) > p6(a)) (it[lo] = p6(a)), (it[hi] = p6(b))
            const n = (it[hi] - it[lo]) / s
            if (s > 0 && n >= 1 && n <= 50) it[step] = p6(s)
            // the unit of its steps, π/2 or 90°: its ends stand exactly on a small square then
            const u = unitIn(raw, lo[0])
            if (!u) continue
            it['k' + lo[0]] = u.text
            const one = stepOf(it, lo[0]) / minorOf(it, lo[0])
            if (!(one > 0)) continue
            for (const k of [lo, hi]) it[k] = Steps.exact(it[k], one)
          }
          if (raw.u) it.u = 1 // physics: m and s in a formula are units (public/realfn.js)
          // what its formulas take from the task, x_2(t) := …: [the line, how its letters are read]
          const d = (Array.isArray(raw.d) ? raw.d : []).slice(0, MAX_SET).map((q) => [str(q?.[0], MAX_PIECES), [1, 2].includes(q?.[1]) ? q[1] : 0]).filter((q) => q[0])
          if (d.length) it.d = d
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
        if (raw.join) it.join = raw.join === 'smooth' ? 'smooth' : true
        if (raw.join) cutAt(it, raw)
        if (raw.names) it.names = raw.names === 'only' ? 'only' : true // only: without their coordinates
        // the points the student left out of the fit, by their place in the list
        if (Array.isArray(raw.out)) {
          const left = [...new Set(raw.out)].filter((k) => Number.isInteger(k) && k >= 0 && k < it.pts.length)
          if (left.length) it.out = left
        }
        break
      case 'curve':
        // a function's graph: its formula as it was typed, over the whole axis or from one value to another
        it.axes = str(raw.axes, 12)
        it.f = str(raw.f, MAX_PIECES)
        if (!it.f || out.items.filter((i) => i.t === 'curve').length >= MAX_CURVES) continue
        if (raw.off) it.off = true
        if (Number.isInteger(raw.c) && raw.c >= 0 && raw.c < CURVE_COLORS.length) it.c = raw.c
        cutAt(it, raw)
        break
      case 'area':
        // between a curve and the horizontal axis
        it.axes = str(raw.axes, 12)
        it.curve = str(raw.curve, 12)
        for (const k of ['from', 'to']) it[k] = Number.isFinite(Number(raw[k])) ? p6(raw[k]) : 0
        if (!(it.to > it.from)) continue
        break
      case 'tangent':
        // the line that touches a curve at one place
        it.axes = str(raw.axes, 12)
        it.curve = str(raw.curve, 12)
        it.x = Number.isFinite(Number(raw.x)) ? p6(raw.x) : 0
        break
      case 'stat': {
        // a picture of statistics with its own axes (public/statfigure.js)
        const stat = cleanStat(raw)
        if (!stat) continue
        Object.assign(it, stat)
        break
      }
      case 'geo': {
        // shapes and markings drawn on the graph (public/graphgeo.js)
        const geo = cleanGeo(raw, str)
        if (!geo) continue
        Object.assign(it, { axes: str(raw.axes, 12) }, geo)
        break
      }
      case 'fit':
        it.axes = str(raw.axes, 12)
        it.data = str(raw.data, 12)
        // a line, with `square` a parabola, or any other kind of public/curvefit.js with its numbers
        if (isFit(raw.k, raw.c)) Object.assign(it, { k: raw.k, c: raw.c.map(p9) })
        else {
          if (Number(raw.square) && Number.isFinite(Number(raw.square))) it.square = p9(raw.square)
          for (const k of ['slope', 'intercept']) it[k] = Number.isFinite(Number(raw[k])) ? p9(raw[k]) : 0
        }
        if (Array.isArray(raw.pin) && raw.pin.length === 2 && raw.pin.every((v) => Number.isFinite(v) && Math.abs(v) <= 1e12) && canPin(fitParts(it).k)) it.pin = raw.pin.map(p6)
        {
          const [fix, says] = [cleanFix(fitParts(it).k, raw.fix), cleanSays(raw.eq)]
          if (fix) it.fix = fix
          // its label: what stands on it, and where it was put
          if (says) it.eq = says
          if (says && Array.isArray(raw.eqAt) && raw.eqAt.length === 2 && raw.eqAt.every((v) => Number.isFinite(v) && Math.abs(v) <= 1e12)) it.eqAt = raw.eqAt.map(p6)
        }
        cutAt(it, raw)
        if (raw.show) it.show = true
        break
      case 'circle':
        Object.assign(it, { x: X('x'), y: X('y'), r: num(raw.r, 0.2, 30, 2) })
        break
      case 'pulley':
        Object.assign(it, { x: X('x'), y: X('y'), r: num(raw.r, 0.3, 10, 0.75) })
        break
      // a drawing in space (public/space.js). view: the two angles it is seen from, in degrees; then, when the builder
      // framed it, the pixels to a unit and where the origin stands
      case 'space': {
        const o = out.items.some((i) => i.t === 'space') ? [] : cleanScene(raw.o)
        if (!o.length) continue
        const v = Array.isArray(raw.view) ? raw.view : []
        it.view = [r2(norm360(num(v[0], -1080, 1080, 30))), num(v[1], -90, 90, 22)]
        if (v.length === 5) it.view.push(num(v[2], 2, 200, 40), num(v[3], -4000, 4000, 0), num(v[4], -4000, 4000, 0))
        if (raw.bare) it.bare = true // without its axes
        if (raw.open) it.open = true // without the floor
        it.o = o
        break
      }
      case 'solid':
        // x, y: the lower left corner of the box around it. la, lb, lh: what its base (radius), depth and height are called
        Object.assign(it, { kind: SOLIDS.includes(raw.kind) ? raw.kind : 'box', x: X('x'), y: X('y'), w: num(raw.w, 0.6, 40, 3), h: num(raw.h, 0.6, 40, 3) })
        if (it.kind === 'sphere') it.h = it.w
        for (const k of ['la', ...(['box', 'prism'].includes(it.kind) ? ['lb'] : []), ...(it.kind === 'sphere' ? [] : ['lh'])]) if (str(raw[k], 40)) it[k] = str(raw[k], 40)
        break
      case 'arc':
        Object.assign(it, { x: X('x'), y: X('y'), r: num(raw.r, 0.2, 30, 2), a1: r2(norm360(num(raw.a1, -720, 720, 0))), a2: r2(norm360(num(raw.a2, -720, 720, 90))) })
        if (raw.pie) it.pie = true // a sector
        else if ([1, 2].includes(raw.ends)) it.ends = raw.ends // a direction of turning: 1 counterclockwise, 2 clockwise
        break
      case 'key':
        Object.assign(it, { x: X('x'), y: X('y') }, cleanKey(raw, str))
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
        if (['switch', 'twoway'].includes(raw.kind) && raw.open) it.open = true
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
    if (label && !['text', 'graph', 'data', 'fit', 'curve', 'area', 'tangent', 'geo', 'wire', 'poly', 'stat', 'key'].includes(raw.t)) it.label = label
    if (raw.vec && raw.t === 'arrow' && label) it.vec = true // its name has a line over it
    if (canMoveLabel(it) && Array.isArray(raw.lp) && raw.lp.length === 2 && raw.lp.every((v) => Number.isFinite(Number(v)))) it.lp = raw.lp.map((v) => num(v, -60, 60, 0))
    if (Number.isInteger(raw.c) && raw.c > 0 && raw.c < INK_COLORS.length && canLook(it, 'c')) it.c = raw.c
    for (const k of Object.keys(LOOKS)) if (raw[k] && canLook(it, k)) it[k] = true
    out.items.push(it)
  }
  // links that point nowhere are dropped (an arrow then starts where it is drawn)
  const byId = new Map(out.items.map((i) => [i.id, i]))
  for (const it of out.items) {
    if (it.t === 'arrow' && it.from && !holdsArrow(byId.get(it.from))) delete it.from
  }
  out.items = out.items.filter((it) => it.t !== 'picture' || !it.axes || byId.get(it.axes)?.t === 'axes')
  out.items = out.items.filter((it) => !['data', 'fit', 'curve', 'area', 'tangent', 'geo'].includes(it.t) || byId.get(it.axes)?.t === 'axes')
  out.items = out.items.filter((it) => !['area', 'tangent'].includes(it.t) || ((['curve', 'fit'].includes(byId.get(it.curve)?.t) || byId.get(it.curve)?.join) && byId.get(it.curve).axes === it.axes))
  if (!out.items.length) return null
  // which things are joined, and at which of their places: [id, place, id, place] (public/figureties.js)
  const ties = (Array.isArray(f.ties) ? f.ties : []).slice(0, MAX_TIES).filter((t) => Array.isArray(t) && t.length === 4 && byId.has(t[0]) && byId.has(t[2]) && t[0] !== t[2] && [t[1], t[3]].every((k) => typeof k === 'string' && /^[a-z]{1,2}\d{0,2}$/.test(k)))
  if (ties.length) out.ties = ties.map((t) => [...t])
  return out
}
// (what the pen drew is written tightly: a graph has to fit in an address)
export const toJson = (f) => JSON.stringify(f, function (k, v) {
  if (k === 'pts' && this.t === 'pen') return packPen({ p: v.flat() }) || v
  return k === 'shapes' && Array.isArray(v) ? packPens(v) : v
})

// ---------------------------------------------------------------- where things are
const byIdOf = (f) => new Map(f.items.map((i) => [i.id, i]))
// where an arrow starts: the centre of its body or point, else its own x, y
export function arrowStart(a, byId) {
  const from = a.from ? byId.get(a.from) : null
  return from ? [from.x, from.y] : [a.x, a.y]
}
// The two components of an arrow, [{ dir, len, to, sub, name, along }], when they are drawn. parts 1: level and upright; 2: along
// the slope and square to it (without a slope as 1); 3: along x and y of the nearest "Directions x and y" in the figure, however
// it is turned (without one as 1). Drawn they are named like their vector: with its line,
// when it has one. An arrow that lies along one of them has none.
export function componentsOf(a, f) {
  if (!a.parts) return []
  const byId = byIdOf(f)
  const [x, y] = arrowStart(a, byId)
  const inc = a.parts === 2 ? inclineOf(f, byId.get(a.from)) || f.items.find((i) => i.t === 'incline') : null
  const far = (i) => Math.hypot(i.x - x, i.y - y)
  const mark = a.parts === 3 ? f.items.filter((i) => i.t === 'part' && i.kind === 'directions').sort((p, q) => far(p) - far(q))[0] : null
  const ways = inc ? [inclineGeom(inc).up, inclineGeom(inc).up + 90] : mark ? axesOf(mark) : [0, 90]
  const along = inc ? ['along the slope', 'square to the slope'] : mark ? ['along x', 'along y'] : ['horizontal', 'vertical']
  const both = ways.map((way, k) => {
    const v = a.len * Math.cos(rad(a.dir - way))
    const dir = norm360(way + (v < 0 ? 180 : 0))
    const len = Math.abs(v)
    const sub = k ? 'y' : 'x'
    return { dir, len, to: [x + len * Math.cos(rad(dir)), y + len * Math.sin(rad(dir))], sub, name: componentName(a.label, sub), drawn: componentName(shown(a), sub), along: along[k] }
  })
  return both.every((c) => c.len > 0.05) ? both : []
}
// where x and y of "Directions x and y" point (turned over, x points the other way)
export const axesOf = (m) => [(m.rot || 0) + (m.flip ? 180 : 0), (m.rot || 0) + 90]
// The name of a component: T gives T_x, T_1 and \overline{T}_1 get the x into their index (T_{1x}), and of "G = 49 N" only
// the name counts. A size alone ("5 N") names nothing.
export function componentName(label, sub) {
  const t = String(label ?? '').replace(/\$/g, '').split(/[=≈]|\\approx/)[0].trim()
  if (!t || isAmount(t)) return ''
  const own = t.match(/^(.*[^\\_])_(?:\{((?:[^{}]|\{[^{}]*\})*)\}|(\\[A-Za-z]+|[^\s{}]+))$/)
  if (own) {
    const had = own[2] ?? own[3]
    return `${own[1]}_{${GREEK[had] || had}${/\\[A-Za-z]+$/.test(had) ? ' ' : ''}${sub}}`
  }
  // all of it under one line or arrow: the index stands in there
  const over = t.match(/^(\\(?:vec|overrightarrow|overline|bar))\{([^{}]*_(?:\{[^{}]*\}|[^{}]+))\}$/)
  return over ? `${over[1]}{${componentName(over[2], sub)}}` : `${t}_${sub}`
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
export const EXTRA_NAME = { h: 'height', m: 'median', b: 'angle bisector', o: 'circumscribed circle', i: 'inscribed circle' }
export const shapeName = (it) => {
  if (it.rect) return 'rectangle'
  const n = it.pts.length
  if (n === 3) return it.pts.some((_, i) => Math.abs(cornerAngle(it.pts, i) - 90) < 0.05) ? 'right triangle' : 'triangle'
  return n === 4 ? 'quadrilateral' : `polygon with ${n} corners`
}
export const distToSeg = (p, a, b) => {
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
// does it lie on that slope? (inclineOf names the slope also for a body that is far from it: for the parts of its weight)
export const restsOn = (b, i) => {
  const g = inclineGeom(i)
  const [dx, dy] = [b.x - g.low[0], b.y - g.low[1]]
  const [u, n] = [g.up, g.normal].map((d) => (d * Math.PI) / 180)
  const [along, off] = [dx * Math.cos(u) + dy * Math.sin(u), dx * Math.cos(n) + dy * Math.sin(n)]
  return Math.abs(off - b.h / 2) < 0.15 && along > -0.1 && along < Math.hypot(g.top[0] - g.low[0], g.top[1] - g.low[1]) + 0.1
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
// the unit that somebody chose for the steps of an axis (π/2, 90°, e), or null
export const unitIn = (a, axis, text = a['k' + axis]) => (text ? Steps.read(String(text), a[axis + 'u'] === '°', valueOf) : null)
// a formula without a letter as a number: e^2, \ln 2
function valueOf(tex) {
  const r = tryRead(tex, 'x')
  return r && !r.plane && r.vertical == null && r.at(0) === r.at(1) ? r.at(0) : NaN
}
// one square when the axis is `range` long: as it was set, in the chosen unit, or by itself
export const stepFor = (a, axis, range) => {
  const u = unitIn(a, axis)
  return u ? Steps.step(u, range, a['s' + axis]) : a['s' + axis] || gridStep(range)
}
export const stepOf = (a, axis) => stepFor(a, axis, a[axis + 'max'] - a[axis + 'min'])
// how many small squares it holds
export const minorOf = (a, axis, step = stepOf(a, axis)) => {
  const u = unitIn(a, axis)
  return u ? Steps.minor(u, step) : Math.abs(Number(step.toExponential(4).split('e')[0]) - 2) < 1e-9 ? 4 : 5
}
// a number as that axis writes it: 3π/2, 270°, 2,5
export const tickOn = (a, axis, v) => {
  const u = unitIn(a, axis)
  return u ? Steps.say(u, v, tickText) : tickText(v)
}
// the multiples of a step within [lo, hi]
export function multiples(lo, hi, step) {
  const out = []
  const slack = (hi - lo) * 1e-9
  const as = near(p6(step), step) ? p6 : (v) => v // (π/2 isn't rounded)
  for (let k = Math.ceil((lo - slack) / step); k * step <= hi + slack && out.length < 400; k++) out.push(as(k * step) + 0)
  return out
}
const near = (a, b) => Math.abs(a - b) <= 1e-12 * Math.abs(b)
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
// a smooth curve through points in their order from the left. Between two of them it never goes above or below both
// (Fritsch and Carlson), so it shows no top that nobody measured.
export const smooth = (pts) => {
  const by = new Map()
  for (const [x, y] of pts) by.set(x, [...(by.get(x) || []), y])
  const q = [...by].map(([x, ys]) => [x, ys.reduce((a, b) => a + b, 0) / ys.length]).sort((a, b) => a[0] - b[0])
  const n = q.length
  if (n < 3) return joined(q)
  const h = q.slice(1).map((p, i) => p[0] - q[i][0])
  const d = h.map((w, i) => (q[i + 1][1] - q[i][1]) / w)
  const end = (h0, h1, d0, d1) => {
    const k = ((2 * h0 + h1) * d0 - h0 * d1) / (h0 + h1)
    return k * d0 <= 0 ? 0 : d0 * d1 <= 0 && Math.abs(k) > 3 * Math.abs(d0) ? 3 * d0 : k
  }
  const k = q.map((_, i) => {
    if (!i) return end(h[0], h[1], d[0], d[1])
    if (i === n - 1) return end(h[n - 2], h[n - 3], d[n - 2], d[n - 3])
    if (d[i - 1] * d[i] <= 0) return 0
    const [a, b] = [2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]]
    return (a + b) / (a / d[i - 1] + b / d[i])
  })
  return (x) => {
    if (!(x >= q[0][0] && x <= q[n - 1][0])) return NaN
    const i = Math.max(0, q.findIndex((p) => p[0] >= x) - 1)
    const t = (x - q[i][0]) / h[i]
    const [a, b] = [q[i], q[i + 1]]
    return a[1] * (1 + 2 * t) * (1 - t) ** 2 + h[i] * k[i] * t * (1 - t) ** 2 + b[1] * t * t * (3 - 2 * t) + h[i] * k[i + 1] * t * t * (t - 1)
  }
}
export { fitParts, fitItem }
// a fitted line, also the one through the origin: { slope, intercept }, else null
export const lineOfFit = (it) => (it.k === 'origin' ? { slope: it.c[0], intercept: 0 } : it.k || it.square ? null : it)
// what goes through the points of a graph, as a function with its ends. way: 'join', 'smooth', or a fit { k, c }
export function through(pts, way) {
  if (way?.k) return { at: atOf(way), lo: -Infinity, hi: Infinity, name: `the fitted ${KINDS[way.k].said}` }
  const xs = pts.map((p) => p[0])
  const [lo, hi] = [Math.min(...xs), Math.max(...xs)]
  if (!(hi > lo)) return null
  return way === 'smooth' ? { at: smooth(pts), lo, hi, corners: xs, name: 'the smooth curve through the points' } : { at: joined(pts), lo, hi, corners: xs, name: 'the lines through the points' }
}
// ... and as far as the student lets it go: { from, to }
export const cutTo = (T, { from, to }) => {
  const [lo, hi] = [Math.max(T?.lo, from ?? -Infinity), Math.min(T?.hi, to ?? Infinity)]
  return hi > lo ? { ...T, lo, hi } : null
}
export const throughOf = (it) => (it.t === 'fit' ? cutTo(through([], fitParts(it)), it) : it.t === 'data' && it.join ? cutTo(through(it.pts, it.join === 'smooth' ? 'smooth' : 'join'), it) : null)
// how near a fit goes to the points it was made of: { r2, r } or null
export const nearOf = (it, data) => {
  const { k, c, pin, fix } = fitParts(it)
  const pts = (data?.pts || []).filter((_, i) => !data.out?.includes(i))
  return pts.length > 1 ? nearness(k, pts, atOf({ k, c }), pin || fix) : null
}
// Where a block of w × h stands inside the frame: the corner (or the middle of an edge) where it covers the least.
// pts: [x, y] in pixels, lines: functions x -> y, up: where the vertical axis stands, over: a box that lies on top,
// near: the corner that somebody chose, kept unless something lies under it (the picture is smaller than the builder's paper)
export function placeBlock(w, h, [l, t, r, b], pts, lines, { up = NaN, over = null, near = null } = {}) {
  const gap = 12
  const [x0, x1, y0, y1] = [l + gap, r - gap - w, t + gap, b - gap - h]
  const steps = [0, -1, 1, -2, 2, -3, 3, -4, 4, -5, 5, -6, 6, -7, 7, -8, 8].map((k) => k * 14)
  const spots = near
    ? steps.flatMap((dy) => steps.map((dx) => [near[0] + dx, near[1] + dy])).filter(([x, y], i) => !i || (x >= l + 4 && x <= r - 4 - w && y >= t + 4 && y <= b - 4 - h))
    : [[x1, y0], [x0, y0], [x1, y1], [x0, y1], [(x0 + x1) / 2, y0], [(x0 + x1) / 2, y1]]
  const cost = ([x, y], i) => {
    const on = (px, py, m) => px > x - m && px < x + w + m && py > y - m && py < y + h + m
    let bad = near ? Math.hypot(x - near[0], y - near[1]) / 60 : i * 0.1
    // (its numbers stand to the left of it)
    if (up > x - 6 && up < x + w + 24) bad += 12
    if (over && x < over[2] && x + w > over[0] && y < over[3] && y + h > over[1]) bad += 40
    for (const p of pts) if (on(p[0], p[1], 8)) bad += 4
    for (const f of lines) {
      const hit = Array.from({ length: 13 }, (_, k) => x + (w * k) / 12).filter((q) => on(q, f(q), 5)).length
      bad += hit + (near && hit ? 6 : 0)
    }
    return bad
  }
  const costs = spots.map(cost)
  return spots[costs.indexOf(Math.min(...costs))]
}
// the function a curve shows, read against its axes; null when its formula can't be read
export const curveOf = (c, a) => tryRead(c.f, varLetter(a), a.yl, a.p && Object.fromEntries(a.p), ownOf(a))
// the figure after something was set anew in the task: its functions follow. set: as allSet() gives it, what is gone
// from the task stays as it was. The same figure when nothing changed
export function followSet(fig, set) {
  let changed = false
  const items = (fig?.items || []).map((it) => {
    if (it.t === 'graph') {
      const g = followSet(it.g, set)
      return g === it.g ? it : ((changed = true), { ...it, g })
    }
    if (it.t !== 'axes' || !it.d) return it
    const own = { ...ownOf(it), set: allSet(set, it.d) }
    const d = needed(fig.items.filter((c) => c.t === 'curve' && c.axes === it.id).map((c) => c.f), varLetter(it), it.yl, own)
    if (!d.length || d.length > MAX_SET || JSON.stringify(d) === JSON.stringify(it.d)) return it
    changed = true
    return { ...it, d }
  })
  return changed ? { ...fig, items } : fig
}
const varLetter = (a) => varOf(a.xl)
// ", drawn only from t = 0 to t = 1.53": where the student cut a graph
const cutText = (it, a) => (it.from == null && it.to == null ? '' : `, drawn only${it.from == null ? '' : ` from ${varLetter(a)} = ${it.from}`}${it.to == null ? '' : ` to ${varLetter(a)} = ${it.to}`}`)
// the terms of a fit that the student chose, for the grader
const heldText = (it, a) => {
  const fit = fitParts(it)
  if (!fit.fix) return ''
  const letters = fitLetters(fit, a)
  const said = fit.fix.flatMap((v, i) => (v === null ? [] : [v === 0 && canLeave(fit.k, i) ? `${letters[i]} left out` : `${letters[i]} = ${v} chosen`]))
  return `, fitted as ${a.yl} = ${onAxis(a.xl, (x) => formOf({ ...fit, fix: null }, x, letters))} with ${said.join(', ')} by the student`
}
// the colours of a graph's functions, in their order (what goes through its points is ink)
export const CURVE_COLORS = ['#2f6bd8', '#c42671', '#1c8248', '#7a4fd0', '#d4621c', '#0c8494']
const colorOf = (it, f) => CURVE_COLORS[it.c ?? f.items.filter((i) => i.t === 'curve').indexOf(it) % CURVE_COLORS.length]
// a graph the graph builder can open: one pair of graph-paper axes and only what belongs to them
export const spaceOf = (f) => f?.items?.find((i) => i.t === 'space') || null
export const isGraph = (f) => Boolean(f?.items?.length) && f.items.filter((i) => i.t === 'axes').length === 1 && f.items.every((i) => (i.t === 'axes' ? i.graph : i.t === 'picture' ? i.axes : ['data', 'fit', 'curve', 'area', 'tangent', 'geo'].includes(i.t))) && ['data', 'area', 'tangent', 'geo'].every((t) => f.items.filter((i) => i.t === t).length <= 1)
// the graphs from the grapher that stand in a figure (items `graph`), and what is seen of the page of one, in its pixels
export const graphsOf = (f) => (f?.items || []).filter((i) => i.t === 'graph').map((i) => i.g)
export const pageOf = (g) => g.crop || [0, 0, g.w * UNIT + 2 * PAD, g.h * UNIT + 2 * PAD]
// what is seen of an equation, an area or the way of a point on its axes
export const planeIn = (plane, a, it) => outline(plane, { x0: a.xmin, x1: a.xmax, y0: a.ymin, y1: a.ymax, w: a.w * UNIT, h: a.h * UNIT }, it)
// the same in words, for the grader
function planeText(r, it, a) {
  const { lines, fill } = planeIn(r.plane, a, it)
  const at = (l, n) => [...new Set(Array.from({ length: n }, (_, k) => l[Math.round((k * (l.length - 1)) / Math.max(1, n - 1))]))].map((p) => `(${Number(p[0].toPrecision(4))}, ${Number(p[1].toPrecision(4))})`).join(', ')
  const shown = [...lines].sort((p, q) => q.pts.length - p.pts.length).slice(0, 4)
  const through = shown.map((l) => at(l.pts, shown.length > 1 ? 4 : 8)).join(' and ')
  if (r.plane.kind === 'path') {
    const [v, lo, hi] = [r.plane.letter, it.from ?? r.plane.lo, it.to ?? r.plane.hi]
    return `${r.plane.polar ? 'polar curve' : 'curve given by its two coordinates'} ${it.f}, drawn from ${v} = ${p6(lo)} to ${v} = ${p6(hi)}; passes through ${through || 'nothing here'}`
  }
  const cut = it.from == null && it.to == null ? '' : `, drawn only${it.from == null ? '' : ` from ${varLetter(a)} = ${it.from}`}${it.to == null ? '' : ` to ${varLetter(a)} = ${it.to}`}`
  if (!r.plane.area) return `curve of the equation ${it.f}${cut}; passes through ${through || 'nothing here'}`
  const dash = lines.filter((l) => l.dash).length
  return `shaded area where ${it.f}${cut}${fill.length ? '' : ' (nothing of it is seen here)'}${lines.length ? `; its border ${dash === lines.length ? 'is dashed, so it does not belong to the area,' : dash ? 'is partly dashed' : 'belongs to it'} and passes through ${through}` : ''}`
}
// is it only for its units that a function isn't drawn?
function unitsOff(c, a) {
  try {
    readFn(c.f, varLetter(a), a.yl, a.p && Object.fromEntries(a.p), ownOf(a))
  } catch (e) {
    return e instanceof UnitError
  }
  return false
}
// a curve that is a straight line: { slope, intercept }, else null
export function lineOfCurve(c, a) {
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
const PER = { 'm/s|s': 'm/s²', 'km/h|h': 'km/h²', 's|m/s': 's²/m', 'h|km/h': 'h²/km' }
const TIMES = { 'm/s|s': 'm', 'm/s²|s': 'm/s', 'km/h|h': 'km', 'N|m': 'J', 'W|s': 'J', 'kW|h': 'kWh', 'A|s': 'C', 'V|A': 'W', 'Pa|m³': 'J', 'C|V': 'J', 'V|C': 'J' }
export const slopeUnit = (a) => (a.yu && a.xu ? PER[`${a.yu}|${a.xu}`] || `${a.yu}/${/[/·]/.test(a.xu) ? `(${a.xu})` : a.xu}` : a.yu || (a.xu ? `1/${/[/·]/.test(a.xu) ? `(${a.xu})` : a.xu}` : ''))
export const areaUnit = (a) => (a.yu && a.xu ? TIMES[`${a.yu}|${a.xu}`] || TIMES[`${a.xu}|${a.yu}`] || `${a.yu}·${a.xu}` : a.yu || a.xu || '')
// the integral of f from a to b (Simpson's rule), below the axis counted as negative; NaN when f has no value there
export function integral(f, a, b, n = 400) {
  const parts = stretches(f, a, b)
  if (parts.length > 1) return parts.reduce((sum, [p, q]) => sum + integral(within(f, p, q), p, q, n), 0)
  const h = (b - a) / n
  let s = 0
  for (let i = 0; i <= n; i++) s += f(a + i * h) * (i === 0 || i === n ? 1 : i % 2 ? 4 : 2)
  const v = (s * h) / 3
  return Math.abs(v) < 1e-12 ? 0 : v
}
// the area under the straight lines through points, from one place to another: exact, piece by piece
export function areaUnder(pts, from, to) {
  const at = joined(pts)
  const xs = [from, ...pts.map((p) => p[0]).filter((x) => x > from && x < to).sort((a, b) => a - b), to]
  const v = xs.slice(1).reduce((sum, x, k) => sum + ((at(xs[k]) + at(x)) / 2) * (x - xs[k]), 0)
  return Math.abs(v) < 1e-12 ? 0 : v
}
// an area item -> { r: its curve (or what goes through the points) as a function, from, to, value }, cut where the curve begins and ends; or null
export function areaOf(it, f) {
  const byId = byIdOf(f)
  const [c, a] = [byId.get(it.curve), byId.get(it.axes)]
  if (c && c.t !== 'curve') {
    const T = throughOf(c)
    const [from, to] = [Math.max(it.from, T?.lo), Math.min(it.to, T?.hi)]
    return a && to > from ? { r: T, c, a, from, to, value: Number((c.join === true ? areaUnder(c.pts, from, to) : integral(T.at, from, to)).toPrecision(4)) } : null
  }
  const r = c && !c.off && a ? curveOf(c, a) : null
  if (!r || r.vertical != null) return null
  const [from, to] = [Math.max(it.from, c.from ?? -Infinity), Math.min(it.to, c.to ?? Infinity)]
  const value = to > from ? integral(r.at, from, to) : NaN
  return Number.isFinite(value) ? { r, c, a, from, to, value: Number(value.toPrecision(4)) } : null
}
// the slope of f at x on these axes, or null where it has a corner or a break
export function slopeAt(f, x, a) {
  const h = (a.xmax - a.xmin) * 1e-5
  const [p, q, r] = [f(x - h), f(x), f(x + h)]
  const [l, k] = [(q - p) / h, (r - q) / h]
  const size = (a.ymax - a.ymin) / (a.xmax - a.xmin)
  return Number.isFinite(l + k) && Math.abs(l - k) < 0.02 * (size + Math.abs(l + k)) ? (l + k) / 2 : null
}
// a tangent item -> { r: its curve as a function, x, y, k }; null where the curve has no tangent
export function tangentOf(it, f) {
  const byId = byIdOf(f)
  const [c, a] = [byId.get(it.curve), byId.get(it.axes)]
  const T = c && c.t !== 'curve' ? throughOf(c) : null
  const r = T || (c && !c.off && a && c.t === 'curve' ? curveOf(c, a) : null)
  if (!r || r.vertical != null || it.x < (T?.lo ?? c.from ?? -Infinity) || it.x > (T?.hi ?? c.to ?? Infinity)) return null
  const k = slopeAt(r.at, it.x, a)
  return k == null ? null : { r, c, a, x: it.x, y: Number(r.at(it.x).toPrecision(4)), k: near0(k, a) }
}
// four digits; the noise of a level tangent is zero
export const near0 = (k, a) => (Math.abs(k) < ((a.ymax - a.ymin) / (a.xmax - a.xmin)) * 1e-6 ? 0 : Number(k.toPrecision(4)))
// what stands beside a tangent: its slope with its unit, or k = 2
export const slopeText = (k, a) => `${slopeUnit(a) ? '' : 'k = '}${tickText(Number(k.toPrecision(3)))}${slopeUnit(a) ? ' ' + slopeUnit(a) : ''}`
// what is drawn on a graph, with the measured points and the curves it hangs on: where each of its nodes stands
export const geoPlaces = (it, f) => {
  const byId = byIdOf(f)
  const reads = new Map()
  const curve = (id) => {
    if (!reads.has(id)) reads.set(id, byId.get(id)?.t === 'curve' ? curveOf(byId.get(id), byId.get(it.axes)) : null)
    const r = reads.get(id)
    return r && r.vertical == null ? r.at : null
  }
  return placesOf(it, { pts: f.items.find((i) => i.t === 'data' && i.axes === it.axes)?.pts, curve })
}
// what a filled area can lie between: the functions, the lines through the points and the fitted line
export const graphsIn = (it, f) => {
  const a = byIdOf(f).get(it.axes)
  return f.items.filter((i) => i.axes === a.id).flatMap((i) => {
    const T = throughOf(i)
    if (T) return [T]
    const r = i.t === 'curve' && !i.off ? curveOf(i, a) : null
    return r && r.vertical == null ? [{ at: r.at, lo: i.from ?? -Infinity, hi: i.to ?? Infinity, name: `the graph of ${i.f}`, of: i }] : []
  })
}
// a measured number as it is written beside what was drawn
export const sayNumber = (v, d) => tickText(Number(d != null ? v.toFixed(d) : Math.abs(v) >= 1 ? v.toFixed(2) : v.toPrecision(2)) + 0)
// is there room for the size of an area in it? it is written in the tallest part
const areaSpot = ({ r, a, from, to, value }) => {
  const [lo, hi] = [Math.max(from, a.xmin), Math.min(to, a.xmax)]
  const m = Array.from({ length: 81 }, (_, k) => lo + ((hi - lo) * (k + 20)) / 120).reduce((b, v) => (Math.abs(r.at(v)) > Math.abs(r.at(b)) * 1.05 ? v : b), (lo + hi) / 2)
  const high = (Math.abs(Math.max(a.ymin, Math.min(a.ymax, r.at(m))) - Math.max(a.ymin, Math.min(a.ymax, 0))) / (a.ymax - a.ymin)) * a.h * UNIT
  return { m, room: hi > lo && high > 24 && ((hi - lo) / (a.xmax - a.xmin)) * a.w * UNIT > areaText(value, a).length * 6.6 + 8 }
}
export const areaShown = (A) => areaSpot(A).room
// a graph travels in the address of its picture, and servers cut long ones off
export const fits = (f) => encodeURIComponent(toJson(f)).length < 12000
const areaText = (v, a) => `${tickText(v)}${areaUnit(a) ? ' ' + areaUnit(a) : ''}`

// ---------------------------------------------------------------- circuits
// nodes: grid points joined by wires (a wire end touching another wire joins it); every component joins two nodes
// the two contacts of a two-way switch: a square to each side of its far end, the one it stands on first
export function contactsOf(c) {
  const L = Math.hypot(c.x2 - c.x1, c.y2 - c.y1) || 1
  const [nx, ny] = [-(c.y2 - c.y1) / L, (c.x2 - c.x1) / L]
  const both = [1, -1].map((s) => [r2(c.x2 + s * nx), r2(c.y2 + s * ny)])
  return c.open ? both.reverse() : both
}
// the places where wires meet a component; the ground has one
const terminalsOf = (c) => (c.kind === 'ground' ? [[c.x1, c.y1]] : c.kind === 'twoway' ? [[c.x1, c.y1], ...contactsOf(c)] : [[c.x1, c.y1], [c.x2, c.y2]])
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
  const ends = [...wires.flatMap((w) => [w.pts[0], w.pts.at(-1)]), ...comps.flatMap(terminalsOf)]
  for (const p of ends) for (const [a, b, k] of segs) if (distToSeg(p, a, b) < 0.05) join(key(p), k)
  const node = (x, y) => find(key([x, y]))
  for (const c of comps) if (c.kind === 'crossing') join(key([c.x1, c.y1]), key([c.x2, c.y2]))
  const edges = comps.filter((c) => !['crossing', 'ground'].includes(c.kind)).map((c) => ({ c, a: node(c.x1, c.y1), b: node(...terminalsOf(c)[1]) }))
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
export function rayHits(f) {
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
      out.push({ ray: r, at: p, surface: s, normal: nrm, inc: r2(toNormal(dirIn)), out: r2(toNormal(dirOut)), back: Math.cos(rad(dirIn - nrm)) * Math.cos(rad(dirOut - nrm)) < 0 })
    }
  }
  return out
}

// ---------------------------------------------------------------- the figure in words (for the grader and for screen readers)
// a direction as one sees it, with no number: "straight down", "up to the left, closer to level"
export const ways = (d) => {
  const n = norm360(d)
  const [up, side] = [n < 180 ? 'up' : 'down', n < 90 || n > 270 ? 'right' : 'left']
  const off = Math.min(n % 180, 180 - (n % 180)) // from level, 0..90
  if (off <= 3) return `straight to the ${side}`
  if (off >= 87) return `straight ${up}`
  if (off < 12) return `to the ${side} and very slightly ${up}`
  if (off > 78) return `${up} and very slightly to the ${side}`
  return `${up} to the ${side}${off < 35 ? ', closer to level' : off > 55 ? ', steeply' : ''}`
}
const dirWords = (d) => {
  const n = norm360(d)
  const named = { 0: 'right', 90: 'up', 180: 'left', 270: 'down' }
  for (const [k, w] of Object.entries(named)) if (angDiff(n, Number(k)) < 0.5) return `${fmt(n, 0)}° (${w})`
  return `${fmt(n, 1)}°`
}
// how an arrow lies against an incline, in words (within the tolerance), or ''
export function relToIncline(dir, inc, seen = false) {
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
    if (d <= TOLERANCE) return d < 0.5 || seen ? words : `${words} (${fmt(d, 1)}° off)`
  }
  return ''
}
// (a name with a mark typed by hand has always been a plain arrow: a saved figure keeps its look)
export const arrowKind = (a) => a.kind || (hasOver(a.label) ? 'force' : /^(v|v_?\d|v0|velocity|u)$/i.test(labelKey(a.label)) ? 'velocity' : /^(a|acc)$/i.test(labelKey(a.label)) ? 'acceleration' : 'force')
// the looks a figure uses, one for each row of its key: every color, dashed apart from solid, black only where it is an
// arrow (nearly everything is black)
export function looksOf(f) {
  const out = new Map()
  for (const it of f.items) {
    if (!canLook(it, 'c')) continue
    const soft = it.t === 'arrow' && !['force', 'vector'].includes(arrowKind(it)) // drawn blue and dashed by itself
    const c = it.c || (soft ? 1 : 0)
    const arrow = it.t === 'arrow' || it.t === 'ray' || Boolean(it.ends || it.plus)
    if (!c && it.t !== 'arrow') continue
    const k = `${c}${soft || it.dash ? 'd' : ''}`
    const had = out.get(k)
    if (!had) out.set(k, { c, ...(soft || it.dash ? { d: 1 } : {}), ...(arrow ? {} : { l: 1 }) })
    else if (arrow) delete had.l
  }
  return [...out.values()]
}
export function describe(input) {
  const f = clean(input)
  if (!f) return []
  const byId = byIdOf(f)
  const nameOf = (id) => {
    const x = byId.get(id)
    return x ? `${x.t === 'part' ? PARTS[x.kind].said : x.t}${x.label ? ' ' + x.label : ''}` : id
  }
  const lines = []
  // what the look says, when it is not the usual one
  const look = (it) => [it.c && COLOR_NAMES[it.c], it.dash && it.t !== 'line' && 'dashed', it.fill && 'shaded'].filter(Boolean).join(', ')
  for (const it of f.items) {
    const had = lines.length
    switch (it.t) {
      case 'picture':
        lines.push(`a picture that the student put under the drawing, from (${fmt(it.x)}, ${fmt(it.y)}) to (${fmt(it.x + it.w)}, ${fmt(it.y + it.h)})${it.axes ? ' on the axes' : ''}${it.rot ? `, turned ${fmt(it.rot)}°` : ''}: what it shows is not in this list, see the figure as drawn`)
        break
      case 'graph':
        lines.push(`a graph made in the grapher, from (${fmt(it.x)}, ${fmt(it.y)}) to (${fmt(it.x + it.w)}, ${fmt(it.y + it.h)}); what stands in it, in the numbers of its own axes:`)
        for (const l of describe(it.g)) lines.push(`in the graph${it.g.title ? ` ${it.g.title}` : ''}: ${l}`)
        break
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
        lines.push(`body${it.label ? ' ' + it.label : ''} at (${fmt(it.x)}, ${fmt(it.y)})${it.rot ? `, tilted ${fmt(it.rot, 1)}°` : ''}${inc && restsOn(it, inc) ? ', resting on the incline' : ''}`)
        break
      }
      case 'part': {
        if (it.kind === 'three') {
          const ways = threeEnds(it).map(([x, y], i) => (i < 2 ? `points ${dirWords((Math.atan2(-y, x) * 180) / Math.PI + it.rot)}` : it.rc ? 'points into the page' : 'points out of the page, towards the reader'))
          lines.push(`${partWords(it)}, from (${fmt(it.x)}, ${fmt(it.y)}): ${ways.map((w, i) => `${it[NAMES[i]] || 'one without a name'} ${w}`).join('; ')}`)
          break
        }
        if (it.kind === 'directions') {
          lines.push(`the positive directions at (${fmt(it.x)}, ${fmt(it.y)}): ${axesOf(it).map((d, k) => `${'xy'[k]} points ${dirWords(norm360(d))}`).join(', ')}`)
          break
        }
        const inc = isBody(it) ? inclineOf(f, it) : null
        lines.push(`${partWords(it)}${it.label ? ' ' + it.label : ''} at (${fmt(it.x)}, ${fmt(it.y)}), ${fmt(it.w)} wide and ${fmt(it.h)} high${PARTS[it.kind].way ? `, ${PARTS[it.kind].way[0]} ${dirWords(it.rot + (it.flip ? 180 - PARTS[it.kind].way[1] : PARTS[it.kind].way[1]))}` : it.rot ? `, turned ${fmt(it.rot, 1)}° counterclockwise` : ''}${inc && restsOn(it, inc) ? ', resting on the incline' : ''}`)
        break
      }
      case 'pen': {
        const n = it.pts.length
        const some = n <= 9 ? it.pts : Array.from({ length: 9 }, (_, k) => it.pts[Math.round((k * (n - 1)) / 8)])
        lines.push(`${it.hand ? 'line drawn by hand' : it.bent ? 'broken line of straight pieces' : 'smooth curve'}${it.close ? ' (closed)' : ''}${it.label ? ' ' + it.label : ''} through ${some.map((p) => `(${fmt(p[0])}, ${fmt(p[1])})`).join(', ')}${it.ends ? `, arrowhead at ${it.ends === 2 ? 'both ends' : 'its end'}` : ''}`)
        break
      }
      case 'scale': {
        // what was put on it is told in its own numbers
        const at = (x) => p6(it.min + ((x - it.x) / it.w) * (it.max - it.min))
        const on = (x, y) => Math.abs(y - it.y) < 0.75 && x > it.x - 0.05 && x < it.x + it.w + 0.05
        const dots = f.items.filter((i) => i.t === 'point' && on(i.x, i.y)).map((i) => `${i.open ? 'an open ring' : 'a dot'} at ${fmt(at(i.x))}`)
        const parts = f.items.filter((i) => i.t === 'line' && Math.abs(i.y1 - i.y2) < 0.05 && on(i.x1, i.y1) && on(i.x2, i.y2)).map((i) => `a line from ${fmt(at(Math.min(i.x1, i.x2)))} to ${fmt(at(Math.max(i.x1, i.x2)))}`)
        lines.push(`number line${it.label ? ' ' + it.label : ''} from ${fmt(it.min, 4)} to ${fmt(it.max, 4)}${dots.length || parts.length ? `, on it ${[...dots, ...parts].join(', ')}` : ''}`)
        break
      }
      case 'point':
        lines.push(`${it.open ? 'open ' : ''}point${it.label ? ' ' + it.label : ''} at (${fmt(it.x)}, ${fmt(it.y)})`)
        break
      case 'arrow': {
        const from = it.from ? byId.get(it.from) : null
        const inc = inclineOf(f, isBody(from) ? from : null)
        const rel = relToIncline(it.dir, inc)
        const kind = arrowKind(it)
        const parts = componentsOf(it, f)
        lines.push(`${kind === 'force' ? 'arrow' : kind === 'vector' ? 'vector' : kind + ' arrow'} ${it.label ? it.label : '(no label)'}${it.vec ? ' (named as a vector)' : ''} from ${from ? nameOf(it.from) : `(${fmt(it.x)}, ${fmt(it.y)})`}, ${dirWords(it.dir)}${rel ? ', ' + rel : ''}, length ${fmt(it.len)}${parts.length ? `; its components are drawn dashed (they are no forces of their own): ${parts.map((c) => `${c.name ? c.name + ' ' : ''}${c.along} at ${fmt(c.dir, 1)}°, length ${fmt(c.len)}`).join(' and ')}` : ''}`)
        break
      }
      case 'incline': {
        const g = inclineGeom(it)
        lines.push(`incline${it.plain ? ' (drawn as a plain triangle)' : ''} at ${fmt(it.angle, 1)}° to the horizontal, rising to the ${it.left ? 'left' : 'right'} (up the slope = ${fmt(g.up, 1)}°, perpendicular away from the surface = ${fmt(g.normal, 1)}°)`)
        break
      }
      case 'line':
        if (it.plus) {
          lines.push(`axis with one direction${it.label ? ' ' + it.label : ''} from (${fmt(it.x1)}, ${fmt(it.y1)}) to (${fmt(it.x2)}, ${fmt(it.y2)}): the positive direction (marked +) is ${dirWords(norm360(Math.atan2(it.y2 - it.y1, it.x2 - it.x1) * (180 / Math.PI)))}, the other end is marked −`)
          break
        }
        lines.push(`${it.dim ? 'distance marked' : it.surface ? 'surface' : it.dash ? 'dashed line' : 'line'}${it.label ? ' ' + it.label : ''} from (${fmt(it.x1)}, ${fmt(it.y1)}) to (${fmt(it.x2)}, ${fmt(it.y2)}), direction ${fmt(norm360(Math.atan2(it.y2 - it.y1, it.x2 - it.x1) * (180 / Math.PI)), 1)}°${it.ends ? `, arrowhead at ${it.ends === 2 ? 'both ends' : 'its end'}` : ''}${it.ticks ? `, marked with ${it.ticks} tick${it.ticks > 1 ? 's' : ''}` : ''}`)
        break
      case 'angle':
        lines.push(`angle mark${it.label ? ' ' + it.label : ''} at (${fmt(it.x)}, ${fmt(it.y)}) from ${fmt(it.a1, 1)}° to ${fmt(it.a2, 1)}° (${fmt(norm360(it.a2 - it.a1), 1)}°)`)
        break
      case 'axes':
        lines.push(`axes: horizontal ${it.xl}${it.xu ? ` (${it.xu})` : ''} from ${fmt(it.xmin, 4)} to ${fmt(it.xmax, 4)}, vertical ${it.yl}${it.yu ? ` (${it.yu})` : ''} from ${fmt(it.ymin, 4)} to ${fmt(it.ymax, 4)}${['x', 'y'].filter((k) => it['k' + k]).map((k) => `; the ${k === 'x' ? 'horizontal' : 'vertical'} axis is marked in steps of ${tickOn(it, k, stepOf(it, k))}`).join('')}`)
        break
      case 'data':
        lines.push(`data points on the (${byId.get(it.axes).xl}, ${byId.get(it.axes).yl}) axes: ${it.pts.map((p, k, all) => `${it.names ? namesOf(all)[k] + ' ' : p[2] ? p[2] + ' ' : ''}(${typedOr(p, 0).replace(',', '.')}, ${typedOr(p, 1).replace(',', '.')})`).join(', ') || 'none'}${it.join ? `; joined from left to right with ${it.join === 'smooth' ? 'a smooth curve' : 'straight lines'}${cutText(it, byId.get(it.axes))}` : ''}${it.out ? `; left out of the fit by the student: ${it.out.map((k) => `(${it.pts[k][0]}, ${it.pts[k][1]})`).join(', ')}` : ''}`)
        break
      case 'curve': {
        const a = byId.get(it.axes)
        if (it.off) break
        const r = curveOf(it, a)
        const v = varLetter(a)
        const letters = a.p ? lettersOf(it.f, v, a.yl, ownOf(a)).map((k) => a.p.find((q) => q[0] === k)).filter(Boolean) : []
        const said = a.d && it.f ? needed([it.f], v, a.yl, ownOf(a)).map((q) => q[0]) : []
        const withLetters = (said.length ? ` (where the student has set ${said.join('; ')})` : '') + (letters.length ? ` with ${letters.map((q) => `${q[0]} = ${q[1]}`).join(', ')}` : '')
        if (!r && unitsOff(it, a)) lines.push(`the function ${it.f}${withLetters}, which is not drawn: its units do not fit together or do not fit the units of the axes`)
        else if (!r) lines.push(`graph of a formula that can't be read: "${it.f}"`)
        else if (r.plane) lines.push(`${planeText(r, it, a)}${withLetters}`)
        else if (r.turn) {
          const [lo, hi] = [Math.max(it.from ?? a.ymin, a.ymin), Math.min(it.to ?? a.ymax, a.ymax)]
          const at = hi > lo ? Array.from({ length: 9 }, (_, k) => p6(lo + ((hi - lo) * k) / 8)) : []
          lines.push(`graph of ${it.f}${withLetters}, whose variable ${a.yl} is on the vertical axis, drawn from ${a.yl} = ${p6(lo)} to ${a.yl} = ${p6(hi)}; passes through ${at.map((y) => [r.turn(y), y]).filter((p) => Number.isFinite(p[0])).map((p) => `(${p6(p[0])}, ${p[1]})`).join(', ') || 'nothing here'}`)
        } else if (r.vertical != null) lines.push(`vertical line ${v} = ${p6(r.vertical)}${it.from == null && it.to == null ? '' : `, drawn${it.from == null ? '' : ` from ${a.yl} = ${it.from}`}${it.to == null ? '' : ` to ${a.yl} = ${it.to}`}`}`)
        else {
          const [lo, hi] = [Math.max(it.from ?? a.xmin, a.xmin), Math.min(it.to ?? a.xmax, a.xmax)]
          const n = 8
          const at = hi > lo ? Array.from({ length: n + 1 }, (_, k) => lo + ((hi - lo) * k) / n) : []
          // (in steps of π the exact place counts: sin 2π is 0)
          const values = at.map((x) => [p6(x), r.at(a.kx ? x : p6(x))]).filter((p) => Number.isFinite(p[1])).map(([x, y]) => [x, a.kx && Math.abs(y) < 1e-12 * (a.ymax - a.ymin) ? 0 : y])
          const L = lineOfCurve(it, a)
          lines.push(`graph of the function ${it.f.includes('=') ? it.f : `${a.yl} = ${it.f}`}${withLetters}, drawn from ${v} = ${p6(lo)} to ${v} = ${p6(hi)}${L ? `; a straight line with slope ${L.slope}${slopeUnit(a) ? ' ' + slopeUnit(a) : ''}` : ''}; passes through ${values.map((p) => `(${p[0]}, ${p6(p[1])})`).join(', ') || 'nothing here'}`)
        }
        break
      }
      case 'area': {
        const A = areaOf(it, f)
        if (A) lines.push(`shaded area between ${A.r.name && A.c.t !== 'curve' ? A.r.name.replace('the points', 'the data points') : `the graph of ${A.c.f}`} and the horizontal axis from ${varLetter(A.a)} = ${p6(A.from)} to ${varLetter(A.a)} = ${p6(A.to)}: ${A.value}${areaUnit(A.a) ? ' ' + areaUnit(A.a) : ''}${A.value < 0 ? ' (below the axis counts as negative)' : ''}`)
        break
      }
      case 'tangent': {
        const T = tangentOf(it, f)
        if (T) lines.push(`tangent of ${T.c.t === 'curve' ? `the graph of ${T.c.f}` : T.r.name} at ${varLetter(T.a)} = ${T.x}, touching it at (${T.x}, ${T.y}): slope ${T.k}${slopeUnit(T.a) ? ' ' + slopeUnit(T.a) : ''}`)
        break
      }
      case 'geo': {
        const a = byId.get(it.axes)
        lines.push(...describeGeo(it, geoPlaces(it, f), a, areaUnit(a), graphsIn(it, f)).map((l) => `drawn on the graph: ${l}`))
        break
      }
      case 'fit': {
        const a = byId.get(it.axes)
        const u = slopeUnit(a)
        const sign = (v) => (v < 0 ? '−' : '+')
        const L = lineOfFit(it)
        const near = nearOf(it, byId.get(it.data))
        const cut = (it.pin ? `, made to go through (${it.pin.join(', ')})` : '') + heldText(it, a) + cutText(it, a) + (near ? `; R² = ${nearText(near.r2)}${near.r == null ? '' : `, r = ${nearText(near.r)}`}` : '')
        if (it.k && it.k !== 'origin') lines.push(`fitted ${KINDS[it.k].said} ${a.yl} = ${onAxis(a.xl, (x) => texOf(it, x)).replace(/\{,\}/g, '.')}${cut}`)
        else if (it.square) lines.push(`fitted parabola ${a.yl} = ${fmt(it.square, 4)}·${a.xl}² ${sign(it.slope)} ${fmt(Math.abs(it.slope), 4)}·${a.xl} ${sign(it.intercept)} ${fmt(Math.abs(it.intercept), 4)}${cut}`)
        else lines.push(`fitted line${it.k ? ' through the origin' : ''} ${a.yl} = ${fmt(L.slope, 4)}·${a.xl} ${sign(L.intercept)} ${fmt(Math.abs(L.intercept), 4)}: slope ${fmt(L.slope, 4)}${u ? ' ' + u : ''}, intercept ${fmt(L.intercept, 4)}${a.yu ? ' ' + a.yu : ''}${cut}`)
        break
      }
      case 'circle':
        lines.push(`circle${it.label ? ' ' + it.label : ''} centre (${fmt(it.x)}, ${fmt(it.y)}), radius ${fmt(it.r)}`)
        break
      case 'pulley':
        lines.push(`pulley${it.label ? ' ' + it.label : ''} centre (${fmt(it.x)}, ${fmt(it.y)}), radius ${fmt(it.r)}`)
        break
      case 'spring':
        lines.push(`spring${it.label ? ' ' + it.label : ''} from (${fmt(it.x1)}, ${fmt(it.y1)}) to (${fmt(it.x2)}, ${fmt(it.y2)}), length ${fmt(Math.hypot(it.x2 - it.x1, it.y2 - it.y1))}`)
        break
      case 'space':
        lines.push(`a drawing in space, seen from ${fmt(it.view[0])}° round the z axis and ${fmt(it.view[1])}° above the floor${it.bare ? '' : ', with x, y and z axes'}; what is hidden is dashed`, ...describeScene(it.o))
        break
      case 'solid': {
        const round = !['box', 'pyramid', 'prism'].includes(it.kind)
        const said = [it.la && `${round ? 'radius' : it.kind === 'pyramid' ? 'side of the base' : 'width'} ${it.la}`, it.lb && `depth ${it.lb}`, it.lh && `height ${it.lh}`].filter(Boolean)
        lines.push(`${it.kind === 'box' ? 'rectangular box' : it.kind === 'prism' ? 'triangular prism' : it.kind === 'pyramid' ? 'pyramid with a square base' : it.kind}${it.label ? ' ' + it.label : ''} at (${fmt(it.x)}, ${fmt(it.y)}), drawn ${fmt(it.w)} wide and ${fmt(it.h)} high${said.length ? `, marked ${said.join(', ')}` : ''}`)
        break
      }
      case 'arc':
        lines.push(`${it.pie ? 'sector' : it.ends ? `arrow for turning ${it.ends === 1 ? 'counterclockwise' : 'clockwise'},` : 'arc'}${it.label ? ' ' + it.label : ''} centre (${fmt(it.x)}, ${fmt(it.y)}), radius ${fmt(it.r)}, from ${fmt(it.a1, 1)}° to ${fmt(it.a2, 1)}°`)
        break
      case 'key': {
        const said = it.rows.filter((r) => r.s).map((r) => `${COLOR_NAMES[r.c]}${r.d ? ' dashed' : ''} ${r.l ? 'line' : 'arrow'} means "${r.s}"`)
        lines.push(`key of the colors${said.length ? `: ${said.join('; ')}` : ', nothing written in it yet'}`)
        break
      }
      case 'text':
        lines.push(`text "${it.text}" at (${fmt(it.x)}, ${fmt(it.y)})`)
        break
      case 'comp':
        lines.push(`${COMPONENT_NAME[it.kind]}${it.label ? ' ' + it.label : ''}${it.kind === 'switch' ? (it.open ? ' (open)' : ' (closed)') : ''} ${it.kind === 'ground' ? `at (${fmt(it.x1)}, ${fmt(it.y1)})` : `between (${fmt(it.x1)}, ${fmt(it.y1)}) and (${terminalsOf(it)[1].map((v) => fmt(v)).join(', ')})`}`)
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
      case 'stat':
        lines.push(describeStat(it))
        break
      case 'wave':
        lines.push(`wave${it.label ? ' ' + it.label : ''} from (${fmt(it.x)}, ${fmt(it.y)}), length ${fmt(it.len)}, amplitude ${fmt(it.amp)}, wavelength ${fmt(it.lambda)}`)
        break
    }
    if (lines.length > had && look(it)) lines[had] += ` (${look(it)})`
  }
  // what follows from the parts together
  if (f.items.some((i) => i.t === 'comp')) {
    const { edges, node } = circuitGraph(f)
    const names = new Map()
    let k = 0
    for (const e of edges) for (const n of [e.a, e.b]) if (!names.has(n)) names.set(n, `node ${++k}`)
    if (edges.length) lines.push(`circuit connections: ${edges.map((e) => `${COMPONENT_NAME[e.c.kind]}${e.c.label ? ' ' + e.c.label : ''} joins ${names.get(e.a)} and ${names.get(e.b)}`).join('; ')}`)
    for (const c of f.items) if (c.kind === 'ground' && c.t === 'comp') lines.push(`the ground is ${names.has(node(c.x1, c.y1)) ? `connected to ${names.get(node(c.x1, c.y1))}` : 'not connected to anything'}`)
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
  const space = spaceOf(f)
  if (space && !f.title) {
    const G = solve(space.o)
    return `Figure: 3D drawing (${[...new Set(space.o.filter((i) => !i.off && G.get(i.id)).map((i) => titleOf(i, G.get(i.id)).toLowerCase()))].slice(0, 6).join(', ')})`
  }
  const what = has('picture') && f.items.length === 1 ? 'picture' : has('comp') ? 'circuit' : has('ray') || has('lens') || has('mirror') ? 'ray diagram' : has('axes') || has('graph') ? 'graph' : has('stat') ? 'statistics' : has('wave') ? 'wave' : has('arrow') ? 'force diagram' : 'drawing'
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
export const picturesAt = (f) => f.items.reduce((n, i) => n + (i.t === 'picture' ? 1 : i.t === 'graph' ? picturesAt(i.g) : 0), 0)
export const picturesOfFigure = (f) => [...new Set((f?.items || []).flatMap((i) => (i.t === 'picture' ? [i.src] : i.t === 'graph' ? picturesOfFigure(i.g) : [])))]
// (a prime would end the address where it is read; one with a picture is drawn behind the sign-in, like the picture itself)
export const figureSrc = (f, base = '') => `${base}${picturesOfFigure(f).length ? '/images' : ''}/figure.svg?f=${encodeURIComponent(toJson(f)).replace(/'/g, '%27')}`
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
  if (isFormula(text)) {
    const s = texSvg(text, x, y, { size, anchor, color, prose })
    return halo ? `<g${HALO}>${s}</g>` : s
  }
  const { main, sub } = labelParts(text)
  const style = `font-family="'Times New Roman', Times, serif"${italic && !isAmount(text) ? ' font-style="italic"' : ''} font-size="${size}" fill="${color}" text-anchor="${anchor}" dominant-baseline="central"${halo ? HALO : ''}`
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

// one part of what is drawn on a graph (public/graphgeo.js; the builder's paper draws the same parts)
function partSvg(q) {
  const color = q.c ? CURVE_COLORS[q.c - 1] : INK
  const pen = q.w ? ` stroke="${color}" stroke-width="${fmt(q.w)}" stroke-linecap="round" stroke-linejoin="round"${q.dash ? ' stroke-dasharray="5 4"' : ''}` : ''
  const fill = q.fill ? ` fill="${color}" fill-opacity="${q.fill}"` : ' fill="none"'
  if (q.t === 'path') return `<path d="${pathOf(q)}"${fill}${pen}/>`
  if (q.t === 'oval') return `<ellipse cx="${fmt(q.x)}" cy="${fmt(q.y)}" rx="${fmt(q.rx)}" ry="${fmt(q.ry)}"${fill}${pen}/>`
  if (q.t === 'head') return head(q.x, q.y, q.a, q.size, color)
  if (q.t === 'dot' && q.open) return `<circle cx="${fmt(q.x)}" cy="${fmt(q.y)}" r="3.2" fill="#fff" stroke="${color}" stroke-width="1.5"/>`
  if (q.t === 'dot') return q.own && !q.on ? `<circle cx="${fmt(q.x)}" cy="${fmt(q.y)}" r="2.8" fill="${color}"/>` : ''
  return `<g${HALO}>${texSvg(q.tex, q.x, q.y, { size: q.size, anchor: q.side || 'middle', color, prose: q.words })}</g>`
}
// a hand's stroke goes softly through its points
function pathOf({ pts, close, smooth }) {
  const at = (p) => `${fmt(p[0], 1)} ${fmt(p[1], 1)}`
  if (!smooth || pts.length < 3) return `M${pts.map(at).join('L')}${close ? 'Z' : ''}`
  const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
  return `M${at(pts[0])}${pts.slice(1, -1).map((p, i) => `Q${at(p)} ${at(i === pts.length - 3 ? pts.at(-1) : mid(p, pts[i + 2]))}`).join('')}`
}

// graph paper: small and big squares, the axes through zero (or along the edge nearest to it), numbers beside them
// says of one box after another whether it keeps clear of those before it, and remembers the ones that do
export function roomFor(gap) {
  const boxes = []
  return (l, t, r, b) => {
    if (boxes.some((q) => l < q[2] + gap && r > q[0] - gap && t < q[3] && b > q[1])) return false
    boxes.push([l, t, r, b])
    return true
  }
}
// Where the name of a function stands: at its right end when there is room, else further back, over or under its line, and
// never on another line, a point or another name while there is a free place. line: its last piece; all: what is drawn as
// lists of pieces; taken: boxes, which get this one too.
function nameSpot(line, wide, [l, t, r, b], all, taken) {
  const near = [l, t, r, b].every(Number.isFinite) && all.flat().flatMap((ps) => ps.slice(1).flatMap((q, i) => {
    const p = ps[i]
    const n = Math.min(400, Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 4)))
    return Array.from({ length: n }, (_, k) => [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n])
  }))
  const long = line.at(-1)[0] - line[0][0]
  let best = null
  for (let k = 0; k <= 16; k++) {
    const x0 = line.at(-1)[0] - (long * k) / 16
    const p = line.reduce((m, q) => (Math.abs(q[0] - x0) < Math.abs(m[0] - x0) ? q : m))
    const y0 = line.length > 1 && Math.abs(p[0] - x0) > 1 ? between(line, x0) : p[1]
    for (const side of [-1, 1]) for (const by of [11, 17]) for (const off of [-0.5, 0, 0.5]) {
      const [x, y] = [Math.max(l + wide / 2 + 3, Math.min(r - wide / 2 - 3, x0 + off * (wide + 6))), y0 + side * by]
      const box = [x - wide / 2 - 2, y - 7, x + wide / 2 + 2, y + 7]
      if (box[1] < t || box[3] > b) continue
      const hits = near.reduce((s, q) => s + (q[0] > box[0] && q[0] < box[2] && q[1] > box[1] && q[1] < box[3] ? 1 : 0), 0)
      const over = taken.filter((q) => box[0] < q[2] && box[2] > q[0] && box[1] < q[3] && box[3] > q[1]).length
      const cost = hits * 3 + over * 12 + k * 0.35 + (side > 0 ? 1 : 0) + (by > 11 ? 0.8 : 0) + (off === -0.5 ? 0 : 0.3)
      if (!best || cost < best.cost) best = { cost, x, y, box }
    }
  }
  if (!best) return [Math.max(l + 8, line.at(-1)[0] - 9), Math.max(t + 9, Math.min(b - 9, line.at(-1)[1] - 11))]
  taken.push(best.box)
  return [best.x, best.y]
}
const between = (line, x) => {
  const i = Math.max(1, line.findIndex((q) => q[0] >= x))
  const [p, q] = [line[i - 1], line[i]]
  return q[0] > p[0] ? p[1] + ((q[1] - p[1]) * (x - p[0])) / (q[0] - p[0]) : q[1]
}
// the points on a pair of axes as boxes, and the straight lines drawn there as pieces
const dotsIn = (f, a, px, py) => f.items.filter((i) => i.t === 'data' && i.axes === a.id).flatMap((d) => d.pts.map((p) => [px(p[0]) - 5, py(p[1]) - 5, px(p[0]) + 5, py(p[1]) + 5]))
const linesIn = (f, a, px, py) => f.items.filter((i) => i.t === 'geo' && i.axes === a.id).map((g) => {
  const at = geoPlaces(g, f)
  return g.shapes.filter((s) => s.n?.length > 1 && s.k !== 'circle' && s.n.every((k) => at[k])).map((s) => s.n.map((k) => [px(at[k][0]), py(at[k][1])]))
})
// top: takes the numbers, which stand over what is drawn (a curve that runs through them would strike them out)
function paperSvg(a, X, Y, top) {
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
    const [mx, my] = [minorOf(a, 'x', sx), minorOf(a, 'y', sy)]
    if (cw / mx >= 4 && ch / my >= 4) s += grid(multiples(a.xmin, a.xmax, sx / mx), multiples(a.ymin, a.ymax, sy / my), '#e9edf4', 0.6)
    s += grid(xs, ys, '#cdd5e1', 0.8)
  }
  const x0 = px(Math.max(a.xmin, Math.min(a.xmax, 0)))
  const y0 = py(Math.max(a.ymin, Math.min(a.ymax, 0)))
  // an axis whose zero is out of sight stands at the edge, chopped into pieces: it is not really there
  const away = (v) => (Math.abs(v) > 0.75 ? ' stroke-dasharray="8 7"' : '')
  s += `<path d="M${fmt(l)} ${fmt(y0)}H${fmt(r + 8)}" stroke="${INK}" stroke-width="1.4"${away(py(0) - y0)}/><path d="M${fmt(x0)} ${fmt(b)}V${fmt(t - 8)}" stroke="${INK}" stroke-width="1.4"${away(px(0) - x0)}/>` + head(r + 14, y0, 0, 8) + head(x0, t - 14, -Math.PI / 2, 8)
  // numbers: every one that has room, and one zero where the axes cross
  const every = (n) => (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10 * Math.ceil(n / 10))
  const wide = Math.max(...xs.map((v) => tickOn(a, 'x', v).length), 1) * 5.8 + 7
  const [ex, ey] = [every(wide / cw), every(13 / ch)]
  const crossed = a.xmin < 0 && a.xmax > 0 && a.ymin < 0 && a.ymax > 0
  const shown = (v, step, n) => Math.round(v / step) % n === 0
  // where the axes cross, a number that would touch one that is there already is left out; its mark stays
  const put = roomFor(3)
  const number = (text, x, y, anchor) => {
    const w = text.length * 5.8
    const left = anchor === 'end' ? x - w : x - w / 2
    if (put(left, y - 5, left + w, y + 5)) top.push(plainText(text, x, y, { size: 10, anchor, halo: true }))
  }
  const corner = !crossed && x0 - l < 1 && b - y0 < 1 && !a.xmin && !a.ymin
  if (crossed || corner) number('0', x0 - 6, y0 + 11, 'end')
  for (const v of xs) {
    const x = px(v)
    if (((crossed || corner) && v === 0) || (x > r - 1 && y0 < b - 1 && xs.length > 6)) continue
    s += `<path d="M${fmt(x)} ${fmt(y0 - 2.5)}V${fmt(y0 + 2.5)}" stroke="${INK}" stroke-width="1"/>`
    if (!shown(v, sx, ex)) continue
    // (beside the other axis, never across it)
    const text = tickOn(a, 'x', v)
    if (y0 < b - 1 && Math.abs(x - x0) < text.length * 2.9 + 2) number(text, x0 - 6, y0 + 11, 'end')
    else number(text, x, y0 + 11)
  }
  for (const v of ys) {
    const y = py(v)
    if ((crossed || corner) && v === 0) continue
    s += `<path d="M${fmt(x0 - 2.5)} ${fmt(y)}H${fmt(x0 + 2.5)}" stroke="${INK}" stroke-width="1"/>`
    const off = x0 > l + 1 ? Math.abs(y - y0) : 9
    if (shown(v, sy, ey) && (off < 1 || off >= 7)) number(tickOn(a, 'y', v), x0 - 6, off < 1 ? y0 - 8 : y, 'end')
  }
  // the quantities and their units, at the ends of the axes
  const unit = (u, x, y, anchor) => (u ? plainText(`(${raised(u)})`, x, y, { size: 11, anchor, halo: true }) : '')
  const wideOf = (q) => {
    const { main, sub } = labelParts(q)
    const [base, power = ''] = main.replace(/[{}]/g, '').split('^')
    return base.length * 7.5 + (sub.length + power.length) * 5 + 4
  }
  s += labelSvg(a.xl, r + 8, y0 - 15, { size: 14, anchor: 'start', halo: true }) + unit(a.xu, r + 8 + wideOf(a.xl), y0 - 15, 'start')
  return s + labelSvg(a.yl, x0 + 10, t - 11, { size: 14, anchor: 'start', halo: true }) + unit(a.yu, x0 + 10 + wideOf(a.yl), t - 11, 'start')
}

// a figure -> an SVG document (string); opts.grid draws the editor's grid, opts.ids marks items for the editor
// a picture that would be longer than this is not drawn to its end: no real one comes near it
const MAX_SVG = 4e6
// how much work a picture is, counted in simple ones: for the limit of new pictures a minute (cloud/worker.js)
export const workOf = (f) => (f?.items || []).reduce((n, i) => n + (i.t === 'space' ? 2 * i.o.length + 15 * i.o.filter((o) => ['surface', 'turn', 'meet'].includes(o.t)).length : i.t === 'graph' ? workOf(i.g) : i.t === 'stat' ? 3 : i.t === 'geo' ? 2 * (i.shapes || []).filter((s) => s.k === 'area').length + 0.5 * (i.nodes || []).filter((q) => q[3] === 'i').length : i.t === 'curve' ? (/\\int|\\sum|\\prod/.test(i.f) ? 6 : /[<>≤≥]|\\[lg]e|[,;]|=.*=|^[^=]*[+*^\d-][^=]*=/.test(i.f) ? 3 : 1) : 0.1), 1)

export function render(input, opts = {}) {
  const f = clean(input)
  if (!f) return `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="40" viewBox="0 0 120 40">${plainText('No figure', 60, 20)}</svg>`
  const W = f.w * UNIT + 2 * PAD
  const H = f.h * UNIT + 2 * PAD
  const X = (x) => PAD + x * UNIT
  const Y = (y) => PAD + (f.h - y) * UNIT
  const byId = byIdOf(f)
  const out = []
  const top = []
  const names = {} // what the names of functions keep clear of, for each pair of axes
  const traced = new Map()
  // a function as it is drawn, in pixels
  const piecesOf = (it, a) => {
    if (traced.has(it)) return traced.get(it)
    const r = it.off || it.axes !== a.id ? null : curveOf(it, a)
    const px = (v) => X(a.x + ((v - a.xmin) / (a.xmax - a.xmin)) * a.w)
    const py = (v) => Y(a.y + ((v - a.ymin) / (a.ymax - a.ymin)) * a.h)
    let pieces = []
    if (r?.plane) pieces = planeIn(r.plane, a, it).lines.map((l) => Object.assign(l.pts.map(([x, y]) => [px(x), py(y)]), { dash: l.dash }))
    else if (r?.vertical != null) {
      // drawn along the vertical axis, with the sides of the paper as its top and bottom
      const [lo, hi] = [Math.max(it.from ?? a.ymin, a.ymin), Math.min(it.to ?? a.ymax, a.ymax)]
      if (hi > lo) pieces = trace(r.turn || (() => r.vertical), lo, hi, py, px, px(a.xmin), px(a.xmax)).map((ps) => ps.map(([y, x]) => [x, y]))
    } else if (r) {
      const [lo, hi] = [Math.max(it.from ?? a.xmin, a.xmin), Math.min(it.to ?? a.xmax, a.xmax)]
      if (hi > lo) pieces = trace(r.at, lo, hi, px, py, Y(a.y + a.h), Y(a.y))
    }
    traced.set(it, pieces)
    return pieces
  }
  // the look is put on what was drawn: every line of a thing is ink or the one accent colour
  const looked = (it, s) => {
    // (the c of a fit is its numbers, no colour)
    if (it.c && canLook(it, 'c')) s = s.replaceAll(INK, INK_COLORS[it.c]).replaceAll(ACCENT, INK_COLORS[it.c])
    if (it.bold) s = s.replace(/stroke-width="(1\.6|2|1\.1)"/g, (m, w) => `stroke-width="${{ 1.6: 2.8, 2: 3.4, 1.1: 1.8 }[w]}"`)
    return s
  }
  // over a picture words have a light edge, or they are lost in a photo
  const onPicture = f.items.some((i) => i.t === 'picture' && !i.axes)
  let long = 0
  // The label of a thing finds its place when all is drawn: until then a mark stands for it. at: where lp counts from,
  // in pixels; spots: the places it may take, the best first
  const [bodies, taken, labels] = [[], [], []]
  const sizeIn = (t, size) => {
    const { w, h, down } = measure(t, size)
    return isFormula(t) ? { w, up: h / 2, down: h / 2 } : { w, up: size * 0.4, down: Math.max(size * 0.4, down) }
  }
  const label = (it, at, spots, look = {}) => {
    if (!it.label) return ''
    const own = sizeIn(shown(it), look.size || 15)
    labels.push({ it, at, spots: typeof spots === 'function' ? spots(own) : spots, look, own })
    return `\u0001${labels.length - 1}\u0001`
  }
  // around a box (half as wide and high as w and h) in the order of the eight directions that are named
  const AROUND = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0], ne: [1, -1], nw: [-1, -1], se: [1, 1], sw: [-1, 1] }
  const around = (x, y, w, h, order, gap = 5) => (o) => order.map((k) => {
    const [a, b] = AROUND[k]
    return [x + a * (w + gap + o.w / 2), y + b * (h + gap) + (b < 0 ? -o.down : b ? o.up : 0)]
  })
  const g = (it, body) => {
    if ((long += body.length) > MAX_SVG) return
    if (it.t === 'graph') taken.push([X(it.x), Y(it.y + it.h), X(it.x + it.w), Y(it.y)])
    else if (it.t !== 'picture') bodies.push(body)
    if (onPicture && it.t !== 'picture' && it.t !== 'graph') body = body.replace(/<text (?![^>]*paint-order)/g, `<text${HALO} `)
    out.push(opts.ids ? `<g data-id="${escAttr(it.id)}">${looked(it, body)}</g>` : looked(it, body))
  }
  const dashOf = (it) => (it.dash ? ' stroke-dasharray="6 5"' : '')
  const fillOf = (it, none = 'none') => (it.fill ? `"${INK}" fill-opacity="0.13"` : `"${none}"`)
  // the arc of an angle at a corner with its size, or a small square for a right one
  const wideLabel = (t, size) => (isFormula(t) ? measure(t, size).w : t.length * size * 0.5) / UNIT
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
  // outside a circle, first at its upper right
  const roundIt = (it, dx, dy) => (o) => {
    const [x, y, q] = [X(it.x), Y(it.y), it.r * 0.75 * UNIT]
    const far = Math.max(dx, 1 + o.w / 2)
    return [...[[1, -1], [-1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + a * (q + far), y + b * (q + dy)]), ...around(x, y, it.r * UNIT, it.r * UNIT, ['e', 'w', 'n', 's'])(o)]
  }
  // beside a line from p to q (pixels), `off` from it: at its middle, then nearer its ends, on the side of n first
  const beside = (p, q, n, off) => (o) => [0.5, 0.25, 0.75].flatMap((t) => [1, -1].map((w) => {
    const d = w * (off + (Math.abs(n[0]) * o.w + Math.abs(n[1]) * (o.up + o.down)) / 2)
    return [p[0] + (q[0] - p[0]) * t + n[0] * d, p[1] + (q[1] - p[1]) * t + n[1] * d]
  }))
  if (opts.grid) {
    let d = ''
    for (let i = 0; i <= f.w; i++) d += `M${X(i)} ${Y(0)}V${Y(f.h)}`
    for (let j = 0; j <= f.h; j++) d += `M${X(0)} ${Y(j)}H${X(f.w)}`
    out.push(`<path d="${d}" stroke="#d9dee8" stroke-width="0.6" fill="none"/>`)
  }
  const line = (x1, y1, x2, y2, { w = 1.6, color = INK, dash = '' } = {}) => `<line x1="${fmt(X(x1))}" y1="${fmt(Y(y1))}" x2="${fmt(X(x2))}" y2="${fmt(Y(y2))}" stroke="${color}" stroke-width="${w}" stroke-linecap="round"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`
  // does a box of half the width w and half the height h around a place on the page touch the hatching of the ground?
  const grounds = f.items.flatMap((i) => (i.t === 'incline' && !i.plain ? [[inclineGeom(i).A, inclineGeom(i).B]] : i.t === 'line' && i.surface ? [[[i.x1, i.y1], [i.x2, i.y2]]] : []))
  const onGround = (x, y, w, h) => grounds.some(([p, q]) => {
    const [ax, ay, bx, by] = [X(p[0]), Y(p[1]), X(q[0]), Y(q[1])]
    const L = Math.hypot(bx - ax, by - ay)
    if (!L) return false
    const [ux, uy] = [(bx - ax) / L, (by - ay) / L]
    // along the ground, and how deep under it
    const [s, d] = [(x - ax) * ux + (y - ay) * uy, (y - ay) * ux - (x - ax) * uy]
    const [rs, rd] = [Math.abs(ux) * w + Math.abs(uy) * h, Math.abs(ux) * h + Math.abs(uy) * w]
    return s + rs > 0 && s - rs < L && d + rd > -1 && d - rd < 0.4 * UNIT
  })
  // hatching under a surface from a to b (the side below / to the right of the direction a -> b)
  const hatch = (a, b) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (!L) return ''
    const ux = (b[0] - a[0]) / L
    const uy = (b[1] - a[1]) / L
    let s = ''
    for (let t = 0.25; t < L; t += Math.max(0.45, L / 200)) {
      const p = [a[0] + ux * t, a[1] + uy * t]
      const q = [p[0] + uy * 0.35 - ux * 0.25, p[1] - ux * 0.35 - uy * 0.25]
      s += line(p[0], p[1], q[0], q[1], { w: 0.9, color: SOFT })
    }
    return s
  }
  // pictures lie under everything. opts.pictures: Map(src -> address the drawing may load); without one, a quiet frame
  f.items.filter((it) => it.t === 'picture').forEach((it, i) => {
    const a = it.axes && byId.get(it.axes)
    const [p, q] = a ? [toFig(a, it.x, it.y), toFig(a, it.x + it.w, it.y + it.h)] : [[it.x, it.y], [it.x + it.w, it.y + it.h]]
    // a graph's picture ends at its axes (a measurement of the page reads no clip path, so it gets what is left)
    if (a && opts.whole) for (const [k, lo, hi] of [[0, a.x, a.x + a.w], [1, a.y, a.y + a.h]]) [p[k], q[k]] = [p[k], q[k]].map((v) => Math.max(lo, Math.min(hi, v)))
    const [l, t, w, h] = [X(p[0]), Y(q[1]), (q[0] - p[0]) * UNIT, (q[1] - p[1]) * UNIT]
    const at = `x="${fmt(l)}" y="${fmt(t)}" width="${fmt(w)}" height="${fmt(h)}"`
    const href = opts.pictures?.get(it.src)
    const body = href ? `<image href="${escAttr(href)}" ${at} preserveAspectRatio="none"${it.o ? ` opacity="${it.o}"` : ''}/>` : `<rect ${at} fill="#eef1f4" stroke="#c9d1da"/>`
    const cut = a ? `<clipPath id="${opts.inside || ''}pic${i}"><rect x="${fmt(X(a.x))}" y="${fmt(Y(a.y + a.h))}" width="${fmt(a.w * UNIT)}" height="${fmt(a.h * UNIT)}"/></clipPath>` : ''
    g(it, cut ? `${cut}<g clip-path="url(#${opts.inside || ''}pic${i})">${body}</g>` : it.rot ? `<g transform="rotate(${-it.rot} ${fmt(l + w / 2)} ${fmt(t + h / 2)})">${body}</g>` : body)
  })
  // a graph from the grapher stands on white paper of its own over them, smaller or larger as a whole
  f.items.filter((it) => it.t === 'graph').forEach((it, i) => {
    const [x, y, w, h] = pageOf(it.g)
    const k = (it.w * UNIT) / w
    const body = render(it.g, { inside: `g${i}`, whole: opts.whole, pictures: opts.pictures })
    g(it, `<g transform="translate(${fmt(X(it.x) - x * k)} ${fmt(Y(it.y + it.h) - y * k)}) scale(${Number(k.toFixed(5))})"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#ffffff"/>${body}</g>`)
  })
  // draw order: surfaces and frames first, then bodies, then arrows and labels on top
  const order = ['space', 'incline', 'solid', 'poly', 'spring', 'line', 'interface', 'mirror', 'axes', 'stat', 'wave', 'circle', 'arc', 'angle', 'wire', 'comp', 'lens', 'ray', 'area', 'curve', 'tangent', 'geo', 'fit', 'data', 'scale', 'pulley', 'body', 'part', 'pen', 'point', 'arrow', 'text', 'key']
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
    for (const c of f.items.filter((i) => i.t === 'comp')) terminalsOf(c).forEach(touch)
    // a dot where three or more wires or terminals meet at one point
    const perPoint = new Map()
    for (const [k, p] of at) perPoint.set(k, p)
    const hits = new Map()
    const add = (p) => {
      const k = `${r2(p[0])},${r2(p[1])}`
      hits.set(k, (hits.get(k) || 0) + 1)
    }
    for (const w of f.items.filter((i) => i.t === 'wire')) w.pts.forEach((p, i) => add(p) || (i > 0 && i < w.pts.length - 1 && add(p)))
    for (const c of f.items.filter((i) => i.t === 'comp')) terminalsOf(c).forEach(add)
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
          g(it, tri.replace('#eef1f6', 'none') + (it.label ? arc + label(it, [X(c[0]), Y(c[1])], [[X(c[0] + (rr + 0.7) * Math.cos(mid)), Y(c[1] + (rr + 0.55) * Math.sin(mid))]], { size: 13 }) : ''))
          break
        }
        const where = [X(c[0] + (rr + 0.7) * Math.cos(mid)), Y(c[1] + (rr + 0.55) * Math.sin(mid))]
        const lab = it.label ? label(it, [X(c[0]), Y(c[1])], [where], { size: 13 }) : labelSvg(angText(it.angle, f.rad), ...where, { size: 13, italic: false })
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
        const cut = (v) => ((it.ends || it.dim || it.plus) && L > 0.6 ? v * 0.16 : 0)
        const from = it.ends === 2 || it.dim ? [it.x1 + cut(dx / L), it.y1 + cut(dy / L)] : [it.x1, it.y1]
        let s = line(from[0], from[1], it.x2 - cut(dx / L), it.y2 - cut(dy / L), { dash: it.dash ? '6 5' : '' })
        if (it.ends) s += head(X(it.x2), Y(it.y2), a, 9) + (it.ends === 2 ? head(X(it.x1), Y(it.y1), a + Math.PI, 9) : '')
        if (it.dim) {
          s += head(X(it.x2), Y(it.y2), a, 7) + head(X(it.x1), Y(it.y1), a + Math.PI, 7)
          for (const [x, y] of [[it.x1, it.y1], [it.x2, it.y2]]) s += line(x - (dy / L) * 0.22, y + (dx / L) * 0.22, x + (dy / L) * 0.22, y - (dx / L) * 0.22, { w: 1.1 })
        }
        for (let k = 0; k < (it.ticks || 0); k++) {
          const t = (k - (it.ticks - 1) / 2) * 0.17
          const [cx, cy] = [mx + (t * dx) / L, my + (t * dy) / L]
          s += line(cx - (dy / L) * 0.2, cy + (dx / L) * 0.2, cx + (dy / L) * 0.2, cy - (dx / L) * 0.2, { w: 1.4 })
        }
        if (it.surface) s += hatch([it.x1, it.y1], [it.x2, it.y2])
        if (it.plus) {
          // the signs stand on the line's own way, beyond its ends, so they never lie on it
          s += head(X(it.x2), Y(it.y2), a, 9)
          const sign = (x, y, way, plus) => {
            const [cx, cy] = [X(x) + (way * dx * 13) / L, Y(y) - (way * dy * 13) / L]
            return `<path d="M${fmt(cx - 5)} ${fmt(cy)}h10${plus ? `M${fmt(cx)} ${fmt(cy - 5)}v10` : ''}" stroke="${INK}" stroke-width="2" stroke-linecap="round" fill="none"/>`
          }
          s += sign(it.x2, it.y2, 1, true) + sign(it.x1, it.y1, -1, false)
        }
        if (it.label) {
          // on the upper side of the line, clear of it whatever its slope and the label's size
          let n = [-dy / L, dx / L]
          if (n[1] < 0 || (!n[1] && n[0] < 0)) n = [-n[0], -n[1]]
          const { w, h } = isFormula(it.label) ? measure(it.label, 15) : { w: wideLabel(it.label, 15) * UNIT, h: 15 }
          const off = (Math.abs(n[0]) * w + Math.abs(n[1]) * h) / 2 + (it.ticks ? 9 : 5)
          s += label(it, [X(mx), Y(my)], (o) => [[X(mx) + n[0] * off, Y(my) - n[1] * off], ...beside([X(it.x1), Y(it.y1)], [X(it.x2), Y(it.y2)], [n[0], -n[1]], it.ticks ? 9 : 5)(o)])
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
        if (it.label) s += label(it, [X(mx), Y(my)], (o) => [[X(mx + nx * 0.6), Y(my + ny * 0.6)], ...beside([X(it.x1), Y(it.y1)], [X(it.x2), Y(it.y2)], [nx, -ny], 5)(o)])
        g(it, s)
        break
      }
      case 'mirror': {
        const L = Math.hypot(it.x2 - it.x1, it.y2 - it.y1) || 1
        const back = [(it.y2 - it.y1) / L, -(it.x2 - it.x1) / L]
        let s = line(it.x1, it.y1, it.x2, it.y2, { w: 2.6 })
        for (let t = 0.2; t < L; t += Math.max(0.4, L / 200)) {
          const p = [it.x1 + ((it.x2 - it.x1) * t) / L, it.y1 + ((it.y2 - it.y1) * t) / L]
          s += line(p[0], p[1], p[0] + back[0] * 0.3 + ((it.x2 - it.x1) / L) * 0.2, p[1] + back[1] * 0.3 + ((it.y2 - it.y1) / L) * 0.2, { w: 0.9, color: SOFT })
        }
        g(it, s + label(it, [X(it.x2), Y(it.y2)], (o) => [[X(it.x2) + Math.max(10, 4 + o.w / 2), Y(it.y2) - 8], ...around(X(it.x2), Y(it.y2), 2, 3, ['nw', 'se', 'sw', 'n', 'e', 'w', 's'])(o)]))
        break
      }
      case 'stat':
        g(it, drawStat(it, { X, Y, INK, SOFT, colors: CURVE_COLORS, fmt, plainText, head, tickText }))
        break
      case 'axes': {
        if (it.graph) {
          g(it, paperSvg(it, X, Y, top))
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
        s += labelSvg(it.xl, x1 + 12, y0 + 14, { size: 14, anchor: 'start' }) + (it.xu ? plainText(`(${raised(it.xu)})`, x1 + 12 + 9 * labelParts(it.xl).main.length + 6, y0 + 14, { size: 11, anchor: 'start' }) : '')
        s += labelSvg(it.yl, x0 + 10, y1 - 12, { size: 14, anchor: 'start' }) + (it.yu ? plainText(`(${raised(it.yu)})`, x0 + 10 + 9 * labelParts(it.yl).main.length + 6, y1 - 12, { size: 11, anchor: 'start' }) : '')
        g(it, s)
        break
      }
      case 'data': {
        const a = byId.get(it.axes)
        // on graph paper a point outside the axes is not drawn
        const inside = ([dx, dy]) => !a.graph || (dx >= a.xmin && dx <= a.xmax && dy >= a.ymin && dy <= a.ymax)
        let s = ''
        if (it.join === 'smooth') {
          const T = throughOf(it)
          const [px, py] = [(v) => X(toFig(a, v, 0)[0]), (v) => Y(toFig(a, 0, v)[1])]
          const [lo, hi] = [Math.max(a.xmin, T?.lo), Math.min(a.xmax, T?.hi)]
          const d = hi > lo ? trace(T.at, lo, hi, px, py, Y(a.y + a.h), Y(a.y)).map((ps) => ps.map((p, k) => `${k ? 'L' : 'M'}${fmt(p[0], 1)} ${fmt(p[1], 1)}`).join('')).join('') : ''
          if (d) s += `<path d="${d}" stroke="${INK}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`
        } else if (it.join) {
          const T = throughOf(it)
          const end = (v) => X(toFig(a, Math.max(a.xmin, Math.min(a.xmax, v)), 0)[0])
          const box = T ? [end(T.lo), Y(a.y + a.h), end(T.hi), Y(a.y)] : [0, 0, 0, 0]
          const pts = [...it.pts].sort((p, q) => p[0] - q[0]).map(([dx, dy]) => toFig(a, dx, dy)).map(([fx, fy]) => [X(fx), Y(fy)])
          s += pts.slice(1).map((q, k) => cutLine(pts[k], q, box)).filter(Boolean).map(([p, q]) => `<path d="M${fmt(p[0])} ${fmt(p[1])}L${fmt(q[0])} ${fmt(q[1])}" stroke="${INK}" stroke-width="1.6" stroke-linecap="round" fill="none"/>`).join('')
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
          if (fit && throughOf(fit)) lines.push((v) => py(throughOf(fit).at(at(v))))
          const seen = it.pts.map((p, k) => [p, k]).filter(([p]) => inside(p)).map(([p, k]) => {
            const { main, sub } = labelParts(names[k])
            const first = main.length * 7 + sub.length * 5 + 2
            const [fx, fy] = toFig(a, p[0], p[1])
            const text = it.names === 'only' ? '' : coordsText(p)
            return { k, name: names[k], text, first, x: X(fx), y: Y(fy), w: first + text.length * 5.9 }
          })
          if (it.join === 'smooth') lines.push((v) => py(throughOf(it)?.at(at(v))))
          else if (it.join) lines.push(joined(it.pts.map((p) => toFig(a, p[0], p[1])).map(([fx, fy]) => [X(fx), Y(fy)])))
          placeTexts(seen.map((q) => [q.x, q.y, q.w]), 14, 8, lines, [X(a.x), Y(a.y + a.h), X(a.x + a.w) + 24, Y(a.y)]).forEach(([x, y], i) => said.set(seen[i].k, labelSvg(seen[i].name, x, y, { size: 14, anchor: 'start', halo: true }) + (seen[i].text && plainText(seen[i].text, x + seen[i].first, y, { size: 11.5, anchor: 'start', color: INK, halo: true }))))
        }
        // many points close together are drawn smaller, or they run into one thick line
        const spots = it.pts.filter(inside).map((p) => toFig(a, p[0], p[1])).sort((p, q) => p[0] - q[0])
        const gaps = spots.slice(1).map((p, k) => Math.hypot(p[0] - spots[k][0], p[1] - spots[k][1]) * UNIT).sort((p, q) => p - q)
        const dot = a.graph && gaps.length > 7 ? Math.max(1.7, Math.min(3.2, gaps[gaps.length >> 1] * 0.36)) : 3.2
        s += it.pts.map((p, k) => {
          if (!inside(p)) return ''
          const [fx, fy] = toFig(a, p[0], p[1])
          return `<circle${opts.ids ? ` data-pt="${k}"` : ''} cx="${fmt(X(fx))}" cy="${fmt(Y(fy))}" r="${fmt(dot)}" ${it.out?.includes(k) ? `fill="#fff" stroke="${INK}" stroke-width="1.3"` : `fill="${INK}"`}/>${it.names ? said.get(k) : p[2] ? labelSvg(p[2], X(fx) + 7, Y(fy) - 10, { size: 13, anchor: 'start', halo: true }) : ''}`
        }).join('')
        g(it, s)
        break
      }
      case 'tangent': {
        const T = tangentOf(it, f)
        if (!T) break
        const a = T.a
        const px = (v) => X(a.x + ((v - a.xmin) / (a.xmax - a.xmin)) * a.w)
        const py = (v) => Y(a.y + ((v - a.ymin) / (a.ymax - a.ymin)) * a.h)
        if (T.x < a.xmin || T.x > a.xmax || T.y < a.ymin || T.y > a.ymax) break
        const on = (v) => T.r.at(T.x) + T.k * (v - T.x)
        const q = cutLine([px(a.xmin), py(on(a.xmin))], [px(a.xmax), py(on(a.xmax))], [X(a.x), Y(a.y + a.h), X(a.x + a.w), Y(a.y)])
        let s = q ? `<path d="M${fmt(q[0][0])} ${fmt(q[0][1])}L${fmt(q[1][0])} ${fmt(q[1][1])}" stroke="${INK}" stroke-width="1.4" stroke-linecap="round" fill="none"/>` : ''
        s += `<circle cx="${fmt(px(T.x))}" cy="${fmt(py(T.y))}" r="3.4" fill="${T.c.t === 'curve' ? colorOf(T.c, f) : CURVE_COLORS[5]}"/>`
        const text = slopeText(T.k, a)
        const back = (v) => a.xmin + ((v - px(a.xmin)) / (px(a.xmax) - px(a.xmin))) * (a.xmax - a.xmin)
        // clear of the curves, the numbers of the axis and the points
        const others = f.items.filter((i) => i.t === 'curve' && !i.off).map((c) => curveOf(c, a)).filter((r) => r && r.vertical == null).map((r) => (v) => py(r.at(back(v))))
        const spots = f.items.filter((i) => i.t === 'data').flatMap((d) => d.pts.map((p) => [px(p[0]), py(p[1]), 0]))
        const [[tx, ty]] = placeTexts([[px(T.x), py(T.y), text.length * 6.2], ...spots], 14, 9, [(v) => py(on(back(v))), ...others, () => py(0), () => py(0) + 12], [X(a.x), Y(a.y + a.h), X(a.x + a.w), Y(a.y)])
        g(it, s + plainText(text, tx, ty, { size: 12, anchor: 'start', color: INK, halo: true }))
        break
      }
      case 'area': {
        const A = areaOf(it, f)
        if (!A) break
        const a = A.a
        const color = A.c.t === 'curve' ? colorOf(A.c, f) : CURVE_COLORS[5]
        const [lo, hi] = [Math.max(A.from, a.xmin), Math.min(A.to, a.xmax)]
        if (!(hi > lo)) break
        const px = (v) => X(a.x + ((v - a.xmin) / (a.xmax - a.xmin)) * a.w)
        const py = (v) => Y(a.y + ((Math.max(a.ymin, Math.min(a.ymax, v)) - a.ymin) / (a.ymax - a.ymin)) * a.h)
        const at = Array.from({ length: 121 }, (_, k) => lo + ((hi - lo) * k) / 120)
        let s = `<path d="M${fmt(px(lo))} ${fmt(py(0))}${at.map((v) => `L${fmt(px(v), 1)} ${fmt(py(A.r.at(v)), 1)}`).join('')}L${fmt(px(hi))} ${fmt(py(0))}Z" fill="${color}" fill-opacity="0.14"/>`
        for (const v of [lo, hi]) s += `<path d="M${fmt(px(v))} ${fmt(py(0))}V${fmt(py(A.r.at(v)))}" stroke="${color}" stroke-width="1" fill="none"/>`
        // its size, in the tallest part of it, when it fits
        const { m, room } = areaSpot(A)
        const text = areaText(A.value, a)
        if (room) {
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
        const pieces = piecesOf(it, a)
        const line = (all) => all.map((ps) => ps.map((p, k) => `${k ? 'L' : 'M'}${fmt(p[0], 1)} ${fmt(p[1], 1)}`).join('')).join('')
        const inks = [line(pieces.filter((q) => !q.dash)), line(pieces.filter((q) => q.dash))]
        let s = inks.map((d, k) => (d ? `<path d="${d}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" ${k ? 'stroke-dasharray="7 5"' : 'stroke-linecap="round"'}/>` : '')).join('')
        const inside = r.plane?.area ? line(planeIn(r.plane, a, it).fill.map((l) => l.map(([x, y]) => [px(x), py(y)]))) : ''
        if (inside) s = `<path d="${inside}" fill="${color}" fill-opacity=".14" fill-rule="evenodd"/>${s}`
        // the ends of its pieces: a dot where the value belongs to it, else a ring
        const up = r.vertical != null
        const [w0, w1, h0, h1] = up ? [a.ymin, a.ymax, a.xmin, a.xmax] : [a.xmin, a.xmax, a.ymin, a.ymax]
        const high = up ? px : py
        for (const e of r.plane ? [] : endsOf(up ? r.turn || r.at : r.at, Math.max(it.from ?? w0, w0), Math.min(it.to ?? w1, w1), (p, q) => Math.abs(high(p) - high(q)) < 1)) {
          if (e.y < h0 || e.y > h1) continue
          const [x, y] = up ? [px(e.y), py(e.x)] : [px(e.x), py(e.y)]
          s += `<circle cx="${fmt(x, 1)}" cy="${fmt(y, 1)}" r="3.4" fill="${e.on ? color : '#fff'}" stroke="${color}" stroke-width="1.6"/>`
        }
        // its name (f, v_1) beside its right end, a little inside the axes; not when the axis already says it
        if (r.name && !(sameLabel(r.name, a.yl) && curves.filter((c) => !c.off && curveOf(c, a)).length === 1) && pieces.length) {
          const { main, sub } = labelParts(r.name)
          const [x, y] = nameSpot(pieces.at(-1), main.length * 7 + sub.length * 5 + 2, [px(a.xmin), top, px(a.xmax), bottom], curves.map((c) => piecesOf(c, a)).concat(linesIn(f, a, px, py)), (names[a.id] ||= [...dotsIn(f, a, px, py), [px(a.xmin), py(0) - 2, px(a.xmax), py(0) + 18]]))
          s += labelSvg(r.name, x, y, { size: 14, color, halo: true })
        }
        if (s) g(it, s)
        break
      }
      case 'geo': {
        const a = byId.get(it.axes)
        const box = [X(a.x), Y(a.y + a.h), X(a.x + a.w), Y(a.y)]
        const px = (v) => box[0] + ((v - a.xmin) / (a.xmax - a.xmin)) * (box[2] - box[0])
        const py = (v) => box[3] - ((v - a.ymin) / (a.ymax - a.ymin)) * (box[3] - box[1])
        const foot = [Math.max(box[0], Math.min(box[2], px(0))), Math.max(box[1], Math.min(box[3], py(0)))]
        const parts = partsOf(it, geoPlaces(it, f), { X: px, Y: py, box, k: 0.85, say: sayNumber, axes: a, areaUnit: areaUnit(a), foot, graphs: graphsIn(it, f) })
        // the texts stand on top of the lines
        g(it, [...parts.filter((q) => q.t !== 'text'), ...parts.filter((q) => q.t === 'text')].map(partSvg).join(''))
        break
      }
      case 'fit': {
        const a = byId.get(it.axes)
        const T = throughOf(it)
        const L = lineOfFit(it)
        const color = a.graph ? INK : ACCENT
        const [lo, hi] = [Math.max(a.xmin, T?.lo), Math.min(a.xmax, T?.hi)]
        if (!(hi > lo)) break
        if (it.eq) {
          const [px, py] = [(v) => X(toFig(a, v, 0)[0]), (v) => Y(toFig(a, 0, v)[1])]
          const box = [X(a.x), Y(a.y + a.h), X(a.x + a.w), Y(a.y)]
          const at = (v) => a.xmin + ((v - box[0]) / (box[2] - box[0])) * (a.xmax - a.xmin)
          const data = byId.get(it.data)
          const card = labelOf(fitParts(it), nearOf(it, data), a, it.eq, measure, 12)
          const cut = (c, f) => (v) => (at(v) < (c.from ?? -Infinity) || at(v) > (c.to ?? Infinity) ? NaN : py(f(at(v))))
          const lines = [cut(it, T.at), () => py(0), ...f.items.filter((i) => i.t === 'curve' && i.axes === a.id && !i.off).map((c) => [c, curveOf(c, a)]).filter(([, r]) => r && r.vertical == null).map(([c, r]) => cut(c, r.at))]
          const pts = (data?.pts || []).flatMap((p) => [[px(p[0]), py(p[1])], ...(data.names ? [[px(p[0]) + 40, py(p[1]) - 12]] : [])])
          if (card) {
            const near = it.eqAt && heldIn(px(it.eqAt[0]), py(it.eqAt[1]), card.w, card.h, box)
            const [x, y] = placeBlock(card.w, card.h, box, pts, lines, { up: px(0), near })
            const stroke = ([x0, x1, h], width, o) => `<path d="M${fmt(x + x0)} ${fmt(y + h)}H${fmt(x + x1)}" stroke="${color}" stroke-width="${width}" stroke-opacity="${o}" stroke-linecap="round" fill="none"/>`
            // on top of the points and the curves
            top.push(`<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(card.w)}" height="${fmt(card.h)}" rx="6" fill="#f3f5f7"/>${stroke(card.line, 2, 1)}${card.rule ? stroke(card.rule, 1, 0.16) : ''}${card.words.map((q) => texSvg(q.tex, x + q.x, y + q.y, { size: 12, anchor: 'start', color, base: true })).join('')}`)
          }
        }
        if (!L) {
          const [px, py] = [(v) => X(toFig(a, v, 0)[0]), (v) => Y(toFig(a, 0, v)[1])]
          const d = trace(T.at, lo, hi, px, py, Y(a.y + a.h), Y(a.y)).map((ps) => ps.map((p, k) => `${k ? 'L' : 'M'}${fmt(p[0], 1)} ${fmt(p[1], 1)}`).join('')).join('')
          if (d) g(it, `<path d="${d}" stroke="${color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`)
          break
        }
        // a line, clipped to the box of the axes
        const [xlo, xhi] = L.slope ? [(a.ymin - L.intercept) / L.slope, (a.ymax - L.intercept) / L.slope].sort((p, q) => p - q) : [lo, hi]
        const [xa, xb] = [Math.max(lo, xlo), Math.min(hi, xhi)]
        if (!(xb > xa)) break
        const [p1x, p1y] = toFig(a, xa, T.at(xa))
        const [p2x, p2y] = toFig(a, xb, T.at(xb))
        let s = `<line x1="${fmt(X(p1x))}" y1="${fmt(Y(p1y))}" x2="${fmt(X(p2x))}" y2="${fmt(Y(p2y))}" stroke="${color}" stroke-width="1.6"/>`
        if (it.show) s += plainText(`slope ${a.graph ? tickText(Number(fmt(L.slope, 3))) : fmt(L.slope, 3)}${slopeUnit(a) ? ' ' + slopeUnit(a) : ''}`, X(p2x) - (a.graph ? 12 : 4), Y(p2y) + (a.graph && p2y > a.y + a.h - 0.8 ? 10 : -12), { size: 11, anchor: 'end', color, halo: a.graph })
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
        g(it, `<path d="${d}" fill="none" stroke="${INK}" stroke-width="1.6"${dashOf(it)}/>` + line(it.x, it.y, it.x + it.len, it.y, { w: 0.8, color: SOFT, dash: '3 4' }) + label(it, [X(it.x + it.len), Y(it.y)], (o) => [[X(it.x + it.len) + Math.max(10, 4 + o.w / 2), Y(it.y)], [X(it.x + it.len) + 4 + o.w / 2, Y(it.y) - 14], [X(it.x + it.len) + 4 + o.w / 2, Y(it.y) + 14]]))
        break
      }
      case 'circle':
        g(it, `<circle cx="${fmt(X(it.x))}" cy="${fmt(Y(it.y))}" r="${fmt(it.r * UNIT)}" fill=${fillOf(it)} stroke="${INK}" stroke-width="1.6"${dashOf(it)}/>` + label(it, [X(it.x), Y(it.y)], roundIt(it, 8, 8)))
        break
      case 'pulley': {
        // a wheel with the groove of its rope, and its axle
        const ring = (r, w, fill) => `<circle cx="${fmt(X(it.x))}" cy="${fmt(Y(it.y))}" r="${fmt(r)}" fill=${fill} stroke="${INK}" stroke-width="${w}"/>`
        const R = it.r * UNIT
        g(it, ring(R, 1.6, it.fill ? fillOf(it) : '"#ffffff"') + ring(R * 0.78, 1.1, '"none"') + `<circle cx="${fmt(X(it.x))}" cy="${fmt(Y(it.y))}" r="2.6" fill="${INK}"/>` + label(it, [X(it.x), Y(it.y)], roundIt(it, 9, 6)))
        break
      }
      case 'spring': {
        // the same number of coils however long it is, so a stretched one looks stretched
        const L = Math.hypot(it.x2 - it.x1, it.y2 - it.y1) || 0.01
        const [ux, uy] = [(it.x2 - it.x1) / L, (it.y2 - it.y1) / L]
        const lead = Math.min(0.35, L * 0.12)
        const at = (t, d) => `${fmt(X(it.x1 + ux * t - uy * d))} ${fmt(Y(it.y1 + uy * t + ux * d))}`
        const n = 16
        const wide = 0.3
        let d = `M${at(0, 0)}L${at(lead, 0)}`
        for (let k = 0; k < n; k++) d += `L${at(lead + ((L - 2 * lead) * (k + 0.5)) / n, k % 2 ? -wide : wide)}`
        d += `L${at(L - lead, 0)}L${at(L, 0)}`
        let s = `<path d="${d}" fill="none" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>`
        if (it.label) {
          let m = [-uy, ux]
          if (m[1] < 0 || (!m[1] && m[0] < 0)) m = [-m[0], -m[1]]
          const { w, h } = isFormula(it.label) ? measure(it.label, 15) : { w: wideLabel(it.label, 15) * UNIT, h: 15 }
          const off = wide * UNIT + (Math.abs(m[0]) * w + Math.abs(m[1]) * h) / 2 + 5
          const at = [X((it.x1 + it.x2) / 2), Y((it.y1 + it.y2) / 2)]
          s += label(it, at, (o) => [[at[0] + m[0] * off, at[1] - m[1] * off], ...beside([X(it.x1), Y(it.y1)], [X(it.x2), Y(it.y2)], [m[0], -m[1]], wide * UNIT + 5)(o)])
        }
        g(it, s)
        break
      }
      case 'space': {
        const angles = { yaw: rad(it.view[0]), pitch: rad(it.view[1]) }
        const show = { axes: !it.bare, floor: !it.open }
        const [, , s, x, y] = it.view
        const fit = s ? null : framed(it.o, angles, W - 2 * PAD, H - 2 * PAD, show)
        const view = fit ? { ...fit.view, x: fit.view.x + (W - fit.w) / 2, y: fit.view.y + (H - fit.h) / 2 } : { ...angles, s, x, y }
        out.push(toSvg(build(it.o, view, show), labelSvg, plainText))
        break
      }
      case 'solid':
        g(it, solidSvg(it, X, Y, fillOf(it)) + label(it, [X(it.x + it.w), Y(it.y + it.h)], (o) => [[X(it.x + it.w) + 6 + o.w / 2, Y(it.y + it.h) - 4], ...around(X(it.x + it.w / 2), Y(it.y + it.h / 2), (it.w * UNIT) / 2, (it.h * UNIT) / 2, ['nw', 'e', 'w', 'n', 'se', 'sw'])(o)]))
        break
      case 'arc':
      case 'angle': {
        if (it.t === 'angle' && !it.label && Math.abs(norm360(it.a2 - it.a1) - 90) < 0.05) {
          g(it, cornerMark([it.x, it.y], it.a1, 90, it.r))
          break
        }
        const span = norm360(it.a2 - it.a1) || 360
        const p1 = [it.x + it.r * Math.cos(rad(it.a1)), it.y + it.r * Math.sin(rad(it.a1))]
        const p2 = [it.x + it.r * Math.cos(rad(it.a2)), it.y + it.r * Math.sin(rad(it.a2))]
        const s = `<path d="M${fmt(X(p1[0]))} ${fmt(Y(p1[1]))}A${fmt(it.r * UNIT)} ${fmt(it.r * UNIT)} 0 ${span > 180 ? 1 : 0} 0 ${fmt(X(p2[0]))} ${fmt(Y(p2[1]))}${it.pie ? `L${fmt(X(it.x))} ${fmt(Y(it.y))}Z" stroke-linejoin="round` : ''}" fill=${it.pie ? fillOf(it) : '"none"'} stroke="${INK}" stroke-width="${it.t === 'angle' ? 1.1 : 1.6}"${dashOf(it)}/>`
          // the head of a turning arrow leans in a little, along the arc under it
          + (it.ends ? head(X(it.ends === 1 ? p2[0] : p1[0]), Y(it.ends === 1 ? p2[1] : p1[1]), it.ends === 1 ? -rad(it.a2 + 90 - 200 / (it.r * UNIT)) : -rad(it.a1 - 90 + 200 / (it.r * UNIT)), 9) : '')
        const mid = rad(it.a1 + span / 2)
        // (an angle's stays between its sides)
        const out = (d, by = 0) => [X(it.x + (it.r + d) * Math.cos(mid + by)), Y(it.y + (it.r + d) * Math.sin(mid + by))]
        const lab = label(it, [X(it.x), Y(it.y)], [out(0.6), ...[0.9, 1.2, 1.5].map((d) => out(d)), ...(it.r > 1.2 ? [out(-0.5)] : []), ...[1, -1].map((w) => out(0.6, (w * rad(span)) / 4))], { size: 13, italic: !/°/.test(it.label) })
        g(it, s + lab)
        break
      }
      case 'wire': {
        const d = it.pts.map((p, i) => `${i ? 'L' : 'M'}${fmt(X(p[0]))} ${fmt(Y(p[1]))}`).join('')
        g(it, `<path d="${d}" fill="none" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>`)
        break
      }
      case 'comp':
        g(it, compSvg(it, X, Y) + label(it, [X((it.x1 + it.x2) / 2), Y((it.y1 + it.y2) / 2)], (o) => {
          const [[x, y], [nx, ny], far] = besideComp(it, X, Y)
          // (a long one further out at the side of an upright component)
          const more = Math.max(0, Math.abs(nx) * o.w / 2 - 9)
          return [[1, 0], [1, more], [-1, more], [1, more + 8], [-1, more + 8]].map(([w, d]) => [x + w * nx * (far + d), y + w * ny * (far + d)])
        }, { size: 14 }))
        break
      case 'lens': {
        const top = it.y + it.h / 2
        const bot = it.y - it.h / 2
        let s = line(it.x, bot, it.x, top, { w: 1.8 })
        if (it.kind === 'convex') s += head(X(it.x), Y(top), -Math.PI / 2, 8) + head(X(it.x), Y(bot), Math.PI / 2, 8)
        else s += head(X(it.x), Y(top) + 8, Math.PI / 2, 8) + head(X(it.x), Y(bot) - 8, -Math.PI / 2, 8)
        if (it.f) for (const s2 of [-1, 1]) s += `<circle cx="${fmt(X(it.x + s2 * it.f))}" cy="${fmt(Y(it.y))}" r="2.4" fill="${INK}"/>` + labelSvg('F', X(it.x + s2 * it.f), Y(it.y) + 12, { size: 13 })
        s += line(it.x - Math.max(it.h, (it.f || 0) * 1.6), it.y, it.x + Math.max(it.h, (it.f || 0) * 1.6), it.y, { w: 0.8, color: SOFT, dash: '8 4 2 4' })
        if (it.label) s += label(it, [X(it.x), Y(top)], (o) => [[X(it.x) + Math.max(12, 7 + o.w / 2), Y(top) + 4], [X(it.x) - Math.max(12, 7 + o.w / 2), Y(top) + 4], [X(it.x), Y(top) - 9]])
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
        if (it.label) s += label(it, [X(it.pts[0][0]), Y(it.pts[0][1])], (o) => [[X(it.pts[0][0]) - 4, Y(it.pts[0][1]) - 12], ...around(X(it.pts[0][0]), Y(it.pts[0][1]), 1, 3, ['s', 'w', 'nw', 'sw', 'ne', 'se'])(o)], { color: ACCENT })
        g(it, s)
        break
      }
      case 'body': {
        const s = `<rect x="${fmt(X(it.x - it.w / 2))}" y="${fmt(Y(it.y + it.h / 2))}" width="${fmt(it.w * UNIT)}" height="${fmt(it.h * UNIT)}" rx="2" fill=${fillOf(it, '#f6f2e4')} stroke="${INK}" stroke-width="1.6"${dashOf(it)}${it.rot ? ` transform="rotate(${fmt(-it.rot)} ${fmt(X(it.x))} ${fmt(Y(it.y))})"` : ''}/>`
        g(it, s + label(it, [X(it.x), Y(it.y)], (o) => {
          // in it: in the middle, or in a corner where the forces leave room; else beside it
          const [c, n] = [Math.cos(rad(it.rot)), Math.sin(rad(it.rot))]
          const [dx, dy] = [(it.w * UNIT - o.w) / 2 - 4, (it.h * UNIT - o.up - o.down) / 2 - 3]
          const corners = dx > 0 && dy > 0 && !it.rot ? [[1, -1], [-1, -1], [1, 1], [-1, 1]].map(([p, q]) => [X(it.x) + p * dx, Y(it.y) + q * dy]) : []
          const [hw, hh] = [(Math.abs(it.w * c) + Math.abs(it.h * n)) * UNIT / 2, (Math.abs(it.w * n) + Math.abs(it.h * c)) * UNIT / 2]
          return [[X(it.x), Y(it.y)], ...corners, ...around(X(it.x), Y(it.y), hw, hh, ['ne', 'nw', 'se', 'sw', 'n', 'e', 'w', 's'], it.rot ? 0 : 4)(o)]
        }, { size: 14 }) + `<circle cx="${fmt(X(it.x))}" cy="${fmt(Y(it.y))}" r="2" fill="${INK}" opacity="${it.label ? 0 : 0.7}"/>`)
        break
      }
      case 'point':
        g(it, `<circle cx="${fmt(X(it.x))}" cy="${fmt(Y(it.y))}" r="${it.open ? 3.6 : 3.4}" ${it.open ? `fill="#ffffff" stroke="${INK}" stroke-width="1.6"` : `fill="${INK}"`}/>` + label(it, [X(it.x), Y(it.y)], (o) => [[X(it.x) + Math.max(10, 5 + o.w / 2), Y(it.y) - 10], ...around(X(it.x), Y(it.y), 2, 3, ['nw', 'se', 'sw', 'n', 's', 'e', 'w'])(o)]))
        break
      case 'arrow': {
        const [sx, sy] = arrowStart(it, byId)
        const [ex, ey] = arrowEnd(it, byId)
        const kind = arrowKind(it)
        const solid = kind === 'force' || kind === 'vector'
        const color = solid ? INK : ACCENT
        const a = Math.atan2(-(ey - sy), ex - sx)
        const len = Math.hypot(X(ex) - X(sx), Y(ey) - Y(sy))
        // its components, dashed, with the lines that complete the rectangle
        const parts = componentsOf(it, f)
        let under = ''
        for (const c of parts) {
          under += line(c.to[0], c.to[1], ex, ey, { w: 0.9, color: SOFT, dash: '3 4' })
          const b = rad(-c.dir)
          const tip = [X(c.to[0]), Y(c.to[1])]
          under += `<line x1="${fmt(X(sx))}" y1="${fmt(Y(sy))}" x2="${fmt(tip[0] - 4 * Math.cos(b))}" y2="${fmt(tip[1] - 4 * Math.sin(b))}" stroke="${color}" stroke-width="1.4" stroke-dasharray="6 4"/>` + head(tip[0], tip[1], b, 8, color)
        }
        const ex2 = X(ex) - 4 * Math.cos(a)
        const ey2 = Y(ey) - 4 * Math.sin(a)
        let s = `<line x1="${fmt(X(sx))}" y1="${fmt(Y(sy))}" x2="${fmt(len > 8 ? ex2 : X(ex))}" y2="${fmt(len > 8 ? ey2 : Y(ey))}" stroke="${color}" stroke-width="${solid ? 2 : 1.6}"${it.dash ? dashOf(it) : solid ? '' : ' stroke-dasharray="5 3"'}/>` + head(X(ex), Y(ey), a, solid ? 10 : 8, color)
        // Its label: past the tip, a little to one side, so far that no part of it lies on the arrow; else beside the arrow,
        // as near the tip as there is room, first on the side away from the corner of an incline
        s += label(it, [X(ex), Y(ey)], (o) => {
          const [c, n] = [Math.cos(a), Math.sin(a)]
          const wide = wideLabel(shown(it), 15) * UNIT
          const past = 13 + Math.max(0, (Math.abs(c) * wide + Math.abs(n) * 15) / 2 - 10)
          const side = Math.abs(n) * (o.w / 2) + Math.abs(c) * 8 + 9
          const low = f.items.filter((i) => i.t === 'incline' && !i.plain).map((i) => inclineGeom(i).low)[0]
          const way = low && (X(low[0]) - X(ex)) * -n + (Y(low[1]) - Y(ey)) * c > 0 ? -1 : 1
          const spots = [1, -1].map((w) => [X(ex) + past * c - w * 9 * n, Y(ey) + past * n + w * 9 * c])
          const step = Math.max(6, len / 24)
          for (let back = 6; back < len - 4; back += step) for (const w of [way, -way]) spots.push([X(ex) - back * c - w * side * n, Y(ey) - back * n + w * side * c])
          return spots
        }, { color })
        // the names of the components find their places after it: past the tip, a little to one side, else beside the line
        for (const c of parts) {
          const [p, q, b] = [X(c.to[0]), Y(c.to[1]), rad(-c.dir)]
          const [u, v] = [Math.cos(b), Math.sin(b)]
          s += label({ ...it, label: c.drawn, vec: false, lp: null }, [p, q], (o) => {
            const past = 13 + Math.max(0, Math.abs(u) * (o.w / 2 - 6))
            const side = Math.abs(v) * (o.w / 2) + Math.abs(u) * 8 + 6
            const spots = [1, -1].map((w) => [p + past * u + w * 9 * v, q + past * v - w * 9 * u])
            for (let back = 6; back < c.len * UNIT - 4; back += Math.max(6, (c.len * UNIT) / 12)) for (const w of [1, -1]) spots.push([p - back * u + w * side * v, q - back * v - w * side * u])
            return spots
          }, { size: 13, color, fixed: true })
        }
        g(it, under + s)
        break
      }
      case 'part': {
        const p = PARTS[it.kind]
        const [W, H] = [it.w * UNIT, it.h * UNIT]
        const upright = (x, y, s) => (it.rot ? `<g transform="rotate(${fmt(it.rot)} ${fmt(x)} ${fmt(y)})">${s}</g>` : s)
        const inside = partStrokes(it, W, H, {
          text: (t, x, y, size, anchor, plain) => upright(x, y, plain ? plainText(t, x, y, { size, anchor, color: INK }) : isFormula(t) || !/\^/.test(t) ? labelSvg(t, x, y, { size, anchor }) : labelSvg(`$${t}$`, x, y, { size, anchor })),
          head: (x, y, a) => head(x, y, a, 8),
          fill: it.fill ? `"${INK}" fill-opacity="0.13"` : '',
          dash: p.shape ? dashOf(it) : '',
        })
        let s = `<g transform="translate(${fmt(X(it.x))} ${fmt(Y(it.y))})${it.rot ? ` rotate(${fmt(-it.rot)})` : ''}">${inside}</g>`
        if (it.label) {
          // in it, or under it: as far down as it reaches when it is turned
          const down = p.mid ? 0 : (Math.abs(W * Math.sin(rad(it.rot))) + Math.abs(H * Math.cos(rad(it.rot)))) / 2 + (it.kind === 'bars' ? 32 : 13)
          const [hw, hh] = [(Math.abs(W * Math.cos(rad(it.rot))) + Math.abs(H * Math.sin(rad(it.rot)))) / 2, (Math.abs(W * Math.sin(rad(it.rot))) + Math.abs(H * Math.cos(rad(it.rot)))) / 2]
          s += label(it, [X(it.x), Y(it.y)], (o) => [[X(it.x), Y(it.y) + down], ...(p.mid ? [] : around(X(it.x), Y(it.y), hw, hh, ['n', 'e', 'w', 'ne', 'nw', 'se', 'sw'])(o))], { size: 14 })
        }
        g(it, s)
        break
      }
      case 'pen': {
        const pts = it.pts.map((p) => [X(p[0]), Y(p[1])])
        let s = `<path d="${it.bent ? `M${pts.map((p) => p.map((v) => fmt(v, 1)).join(' ')).join('L')}${it.close ? 'Z' : ''}` : softPath(pts, it.close)}" fill=${fillOf(it)} stroke="${INK}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"${dashOf(it)}/>`
        // the way the line has near its end, not of its last short piece
        const way = (list) => {
          const e = list.at(-1)
          const b = [...list].reverse().find((q) => Math.hypot(q[0] - e[0], q[1] - e[1]) > 6) || list[0]
          return head(e[0], e[1], Math.atan2(e[1] - b[1], e[0] - b[0]), 9)
        }
        if (it.ends) s += way(it.bent ? pts : along(pts)) + (it.ends === 2 ? way(it.bent ? [...pts].reverse() : along([...pts].reverse())) : '')
        if (it.label) {
          const e = pts.at(-1)
          s += label(it, e, (o) => [[e[0] + Math.max(11, 5 + o.w / 2), e[1] - 10], ...around(e[0], e[1], 3, 3, ['se', 'nw', 'sw', 'e', 'n', 's', 'w'])(o)])
        }
        g(it, s)
        break
      }
      case 'scale': {
        const [x0, x1, y] = [X(it.x), X(it.x + it.w), Y(it.y)]
        const step = it.step || niceStep((it.max - it.min) / 2)
        const dec = Math.max(0, -Math.floor(Math.log10(step) + 1e-9))
        let s = `<path d="M${fmt(x0 - 8)} ${fmt(y)}H${fmt(x1 + 12)}" stroke="${INK}" stroke-width="1.6"/>` + head(x1 + 18, y, 0, 8)
        const put = roomFor(3)
        for (let k = Math.ceil(it.min / step - 1e-9); k * step <= it.max + step * 1e-6; k++) {
          const v = k * step
          const x = x0 + ((v - it.min) / (it.max - it.min)) * (x1 - x0)
          const text = tickText(Number(v.toFixed(dec + 2)))
          s += `<path d="M${fmt(x)} ${fmt(y - 4)}V${fmt(y + 4)}" stroke="${INK}" stroke-width="1.1"/>`
          if (put(x - text.length * 3, y + 9, x + text.length * 3, y + 19)) s += plainText(text, x, y + 14, { size: 11, color: INK })
        }
        g(it, s + label(it, [x1 + 14, y + 15], [[x1 + 14, y + 15], [x1 + 14, y - 15]], { size: 14 }))
        break
      }
      case 'key': {
        const [x0, x1] = [X(it.x), X(it.x + SAMPLE)]
        const [, , right] = boxOfKey(it)
        // (in the builder every row can be pressed, also where nothing is written)
        const s = it.rows.map((r, k) => {
          const at = wordsAt(it, k)
          const [y, color] = [Y(at.y), INK_COLORS[r.c]]
          const words = r.s ? labelSvg(r.s, X(at.x), y, { size: 14, italic: false, anchor: 'start', prose: true }) : opts.ids ? `<path d="M${fmt(X(at.x))} ${fmt(y + 7)}h56" stroke="${SOFT}" stroke-width="1" stroke-dasharray="2 3"/>` : ''
          return `<g${opts.ids ? ` data-row="${k}"` : ''}>${opts.ids ? `<rect x="${fmt(x0)}" y="${fmt(y - (ROW * UNIT) / 2)}" width="${fmt((right - it.x) * UNIT)}" height="${fmt(ROW * UNIT)}" fill="transparent"/>` : ''}<path d="M${fmt(x0)} ${fmt(y)}H${fmt(r.l ? x1 : x1 - 4)}" stroke="${color}" stroke-width="2" fill="none"${r.d ? ' stroke-dasharray="5 3"' : ''}/>${r.l ? '' : head(x1, y, 0, 9, color)}<g class="kw">${words}</g></g>`
        }).join('')
        g(it, s)
        break
      }
      case 'text':
        if (it.m) g(it, labelSvg(it.text, X(it.x), Y(it.y), { size: sizeOf(it), italic: /^\\?\p{L}+(?:['′]|$|_)/u.test(it.text) && !/\s/.test(it.text) }))
        else g(it, labelSvg(it.text, X(it.x), Y(it.y), { size: sizeOf(it), italic: false, anchor: 'start', prose: true }))
        break
    }
  }
  if (labels.length) {
    const ink = labels.some((l) => !l.it.lp && l.spots.length > 1) ? inkOf(bodies) : { lines: [], words: [] }
    const page = opts.ids || opts.whole || opts.inside ? null : f.crop || [0, 0, W, H]
    const put = (l) => (l.p = l.it.lp ? [l.at[0] + l.it.lp[0] * UNIT, l.at[1] - l.it.lp[1] * UNIT] : l.p)
    for (const l of labels) if (put(l)) taken.push(boxAt(l.p, l.own))
    // a copy that lies exactly on its original has its label there too
    const same = new Map()
    const likeIt = (l) => {
      const key = JSON.stringify([shown(l.it), l.at, l.spots])
      const there = same.get(key)
      if (!there) same.set(key, l)
      return there?.p
    }
    for (const l of labels) l.p ||= likeIt(l) || placeLabel(l.spots, l.own, ink, taken, { page, bad: (x, y) => onGround(x, y, l.own.w / 2, 8) })
    const drawn = labels.map(({ it, at, p, look }) => {
      let s = looked(it, labelSvg(shown(it), p[0], p[1], look))
      if (onPicture) s = s.replace(/<text (?![^>]*paint-order)/g, `<text${HALO} `)
      return opts.ids && !look.fixed ? `<g class="name" data-name="${fmt((p[0] - at[0]) / UNIT, 3)} ${fmt((at[1] - p[1]) / UNIT, 3)}">${s}</g>` : s
    })
    out.forEach((s, k) => s.includes('\u0001') && (out[k] = s.replace(/\u0001(\d+)\u0001/g, (m, n) => drawn[n])))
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
  if (opts.inside) return out.join('') + top.join('') // a graph in another figure
  // the builders (ids) and a measurement (whole) see the page as it is
  const [x, y, w, h] = f.crop && !opts.ids && !opts.whole ? f.crop : [0, 0, W, H]
  const bg = opts.transparent ? '' : `<rect${x || y ? ` x="${x}" y="${y}"` : ''} width="${w}" height="${h}" fill="#ffffff"/>`
  const k = (!opts.ids && !opts.whole && f.k) || 1
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(w * k)}" height="${Math.round(h * k)}" viewBox="${x} ${y} ${w} ${h}" role="img" aria-label="${escText(summary(f)).replace(/"/g, '&quot;')}">${bg}${out.join('')}${top.join('')}</svg>`
}

// a smooth line through points (Catmull-Rom), as a path
function curvePieces(pts, close) {
  const n = pts.length
  const at = (k) => (close ? pts[(k + n) % n] : pts[Math.max(0, Math.min(n - 1, k))])
  return Array.from({ length: close ? n : n - 1 }, (_, k) => {
    const [a, b, c, d] = [at(k - 1), at(k), at(k + 1), at(k + 2)]
    return [b, [0, 1].map((i) => b[i] + (c[i] - a[i]) / 6), [0, 1].map((i) => c[i] - (d[i] - b[i]) / 6), c]
  })
}
const softPath = (pts, close) => `M${fmt(pts[0][0], 1)} ${fmt(pts[0][1], 1)}${curvePieces(pts, close).map(([, p, q, e]) => `C${[...p, ...q, ...e].map((v) => fmt(v, 1)).join(' ')}`).join('')}${close ? 'Z' : ''}`
// points on that line, close together
export const along = (pts, close = false, steps = 8) => [pts[0], ...curvePieces(pts, close).flatMap(([a, p, q, b]) => Array.from({ length: steps }, (_, i) => {
  const t = (i + 1) / steps
  const u = 1 - t
  return [0, 1].map((k) => u * u * u * a[k] + 3 * u * u * t * p[k] + 3 * u * t * t * q[k] + t * t * t * b[k])
}))]

// A solid in the box from (x, y), w wide and h high: what is behind is dashed. Its base and height are named at the
// lines they belong to.
function solidSvg(it, X, Y, fill) {
  const P = (x, y) => `${fmt(X(x))} ${fmt(Y(y))}`
  const seen = `fill="none" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"`
  const thin = `fill="none" stroke="${INK}" stroke-width="1.1"`
  const back = `${thin} stroke-dasharray="5 4"`
  const [x0, y0, x1, y1] = [it.x, it.y, it.x + it.w, it.y + it.h]
  const cx = (x0 + x1) / 2
  const say = (t, x, y, dx = 0, dy = 0, anchor = 'middle') => (t ? labelSvg(t, X(x) + dx, Y(y) + dy, { anchor }) : '')
  const dot = (x, y) => `<circle cx="${fmt(X(x))}" cy="${fmt(Y(y))}" r="2.2" fill="${INK}"/>`
  let s = ''
  if (it.kind === 'box') {
    const d = Math.min(it.w, it.h) * 0.32
    const [fx, fy] = [x1 - d, y1 - d]
    s = `<path d="M${P(x0, y0)}L${P(fx, y0)}L${P(x1, y0 + d)}L${P(x1, y1)}L${P(x0 + d, y1)}L${P(x0, fy)}Z" fill=${fill} stroke="none"/>`
      + `<path d="M${P(x0 + d, y0 + d)}L${P(x0, y0)}M${P(x0 + d, y0 + d)}L${P(x1, y0 + d)}M${P(x0 + d, y0 + d)}L${P(x0 + d, y1)}" ${back}/>`
      + `<path d="M${P(x0, y0)}L${P(fx, y0)}L${P(fx, fy)}L${P(x0, fy)}ZM${P(x0, fy)}L${P(x0 + d, y1)}L${P(x1, y1)}L${P(fx, fy)}M${P(x1, y1)}L${P(x1, y0 + d)}L${P(fx, y0)}" ${seen}/>`
      + say(it.la, (x0 + fx) / 2, y0, 0, 13) + say(it.lb, x1 - d / 2, y0 + d / 2, 7, 9, 'start') + say(it.lh, x0, (y0 + fy) / 2, -8, 0, 'end')
  } else if (it.kind === 'prism') {
    // a triangle in front and the same one behind it
    const d = Math.min(it.w, it.h) * 0.4
    const [fx, fy] = [x1 - d, y1 - d * 0.6]
    const front = [[x0, y0], [fx, y0], [(x0 + fx) / 2, fy]]
    const behind = front.map(([x, y]) => [x + d, y + d * 0.6])
    s = `<path d="M${P(...front[0])}L${P(...front[1])}L${P(...behind[1])}L${P(...behind[2])}L${P(...front[2])}Z" fill=${fill} stroke="none"/>`
      + `<path d="M${P(...front[0])}L${P(...behind[0])}L${P(...behind[1])}M${P(...behind[0])}L${P(...behind[2])}" ${back}/>`
      + `<path d="M${P(...front[0])}L${P(...front[1])}L${P(...front[2])}ZM${P(...front[1])}L${P(...behind[1])}L${P(...behind[2])}L${P(...front[2])}" ${seen}/>`
      + say(it.la, (x0 + fx) / 2, y0, 0, 13) + say(it.lb, x1 - d / 2, y0 + d * 0.3, 7, 9, 'start')
    if (it.lh) s += `<path d="M${P(...front[2])}L${P(front[2][0], y0)}" ${back}/>` + say(it.lh, front[2][0], (y0 + fy) / 2 - it.h * 0.08, -7, 0, 'end')
  } else if (it.kind === 'pyramid') {
    // the base as a parallelogram; the top stands over its middle
    const [d, up] = [it.w * 0.28, Math.min(it.w * 0.2, it.h * 0.4)]
    const base = [[x0, y0], [x1 - d, y0], [x1, y0 + up], [x0 + d, y0 + up]]
    const top = [cx, y1]
    s = `<path d="M${P(...base[0])}L${P(...base[1])}L${P(...base[2])}L${P(...top)}Z" fill=${fill} stroke="none"/>`
      + `<path d="M${P(...base[0])}L${P(...base[3])}L${P(...base[2])}M${P(...base[3])}L${P(...top)}" ${back}/>`
      + `<path d="M${P(...top)}L${P(...base[0])}L${P(...base[1])}L${P(...top)}L${P(...base[2])}L${P(...base[1])}" ${seen}/>`
    if (it.lh) s += `<path d="M${P(...top)}L${P(cx, y0 + up / 2)}" ${back}/>${dot(cx, y0 + up / 2)}` + say(it.lh, cx, y0 + it.h * 0.3, 5, 0, 'start')
    s += say(it.la, (x0 + x1 - d) / 2, y0, 0, 13)
  } else if (it.kind === 'sphere') {
    const [r, cy] = [it.w / 2, y0 + it.w / 2]
    const [rx, ry] = [r * UNIT, r * 0.3 * UNIT]
    s = `<circle cx="${fmt(X(cx))}" cy="${fmt(Y(cy))}" r="${fmt(rx)}" fill=${fill} stroke="${INK}" stroke-width="1.6"/>`
      + `<path d="M${P(x0, cy)}A${fmt(rx)} ${fmt(ry)} 0 0 1 ${P(x1, cy)}" ${back}/><path d="M${P(x0, cy)}A${fmt(rx)} ${fmt(ry)} 0 0 0 ${P(x1, cy)}" ${thin}/>${dot(cx, cy)}`
    if (it.la) s += `<path d="M${P(cx, cy)}L${P(x1, cy)}" ${thin}/>` + say(it.la, cx + r / 2, cy, 0, -ry * 0.87 - 9)
  } else {
    // a cylinder or a cone, on a circle seen from a little above
    const r = it.w / 2
    const ry = Math.min(r * 0.3, it.h * 0.2)
    const arc = (y, half) => `A${fmt(r * UNIT)} ${fmt(ry * UNIT)} 0 0 ${half} `
    const low = y0 + ry
    const high = it.kind === 'cone' ? y1 : y1 - ry
    const body = it.kind === 'cone' ? `M${P(x0, low)}L${P(cx, y1)}L${P(x1, low)}` : `M${P(x0, low)}L${P(x0, high)}${arc(high, 1)}${P(x1, high)}L${P(x1, low)}`
    s = `<path d="${body}${arc(low, 1)}${P(x0, low)}Z" fill=${fill} stroke="none"/>`
      + `<path d="M${P(x0, low)}${arc(low, 1)}${P(x1, low)}" ${back}/><path d="M${P(x0, low)}${arc(low, 0)}${P(x1, low)}" ${seen}/>`
      + (it.kind === 'cone' ? `<path d="${body}" ${seen}/>` : `<path d="M${P(x0, low)}L${P(x0, high)}M${P(x1, low)}L${P(x1, high)}M${P(x0, high)}${arc(high, 1)}${P(x1, high)}${arc(high, 1)}${P(x0, high)}" ${seen}/>`)
    if (it.la || it.lh) s += dot(cx, low) + (it.lh && it.kind === 'cylinder' ? dot(cx, high) : '')
    if (it.lh) s += `<path d="M${P(cx, low)}L${P(cx, high)}" ${back}/>` + say(it.lh, cx, (low + high) / 2, -7, 0, 'end')
    if (it.la) s += `<path d="M${P(cx, low)}L${P(x1, low)}" ${back}/>` + say(it.la, cx + r * 0.5, low, 0, -ry * 0.87 * UNIT - 9)
  }
  return s
}

// where its label stands: the middle of the symbol, the way to its upper (or left) side, and how far past what stands on it
function besideComp(c, X, Y) {
  const [x1, y1, x2, y2] = [X(c.x1), Y(c.y1), X(c.x2), Y(c.y2)]
  const L = Math.hypot(x2 - x1, y2 - y1) || 1
  const far = { solar: 37, ldr: 37, led: 30, cell: 27, adjustable: 27, rheostat: 27, varcap: 27 }[c.kind] || (Math.min(L / 2, { battery: 6, capacitor: 6, varcap: 6, diode: 9, crossing: 8, twoway: 0, ground: 0 }[c.kind] ?? 11) > 10 ? 22 : 20)
  let [nx, ny] = [(y2 - y1) / L, (x1 - x2) / L]
  if (ny > 0.01 || (Math.abs(ny) <= 0.01 && nx > 0)) [nx, ny] = [-nx, -ny]
  return [[(x1 + x2) / 2, (y1 + y2) / 2], [nx, ny], Math.max(20, far)]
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
  const half = Math.min(L / 2, { battery: 6, capacitor: 6, resistor: 18, lamp: 11, source: 12, diode: 9, switch: 13, ammeter: 12, voltmeter: 12, cell: 26, adjustable: 12, solar: 12, rheostat: 18, thermistor: 18, ldr: 18, varcap: 6, coil: 20, corecoil: 20, fuse: 18, led: 9, twoway: 0, motor: 12, generator: 12, ohmmeter: 12, oscilloscope: 15, device: 18, crossing: 8, ground: 0 }[c.kind])
  const ux = (x2 - x1) / (L || 1)
  const uy = (y2 - y1) / (L || 1)
  const lead = (s, e) => `<line x1="${fmt(s[0])}" y1="${fmt(s[1])}" x2="${fmt(e[0])}" y2="${fmt(e[1])}" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"/>`
  let s = c.kind === 'twoway' ? '' : c.kind === 'ground' ? lead([x1, y1], [x2, y2]) : lead([x1, y1], [cx - ux * half, cy - uy * half]) + lead([cx + ux * half, cy + uy * half], [x2, y2])
  // letters and arrows in a symbol stay upright however the component lies
  const upright = (body) => `<g transform="rotate(${fmt(-ang)})">${body}</g>`
  const letter = (t, size = 13) => upright(`<text font-size="${size}" font-family="system-ui, sans-serif" font-weight="600" fill="${INK}" text-anchor="middle" dominant-baseline="central">${t}</text>`)
  const ring = `<circle r="12" fill="#fff" stroke="${INK}" stroke-width="1.6"/>`
  const box = `<rect x="-18" y="-7" width="36" height="14" fill="#fff" stroke="${INK}" stroke-width="1.6"/>`
  // an arrow from (a, b) to (p, q) in the symbol
  const arrow = (a, b, p, q, size = 7) => `<path d="M${a} ${b}L${p} ${q}" stroke="${INK}" stroke-width="1.1" fill="none"/>` + head(p, q, Math.atan2(q - b, p - a), size)
  const loops = `<path d="M-20 0${[0, 1, 2, 3].map(() => 'a5 5.5 0 0 1 10 0').join('')}" stroke="${INK}" stroke-width="1.6" fill="none" stroke-linejoin="round"/>`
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
    case 'cell':
      // the battery and its own resistance in one dashed box
      sym = `<rect x="-26" y="-15" width="52" height="30" fill="none" stroke="${INK}" stroke-width="1.1" stroke-dasharray="4 3"/><path d="M-26 0H-15M-9 0H-1M21 0H26M-15 -10V10" ${st}/><path d="M-9 -5V5" stroke="${INK}" stroke-width="4"/><rect x="-1" y="-5" width="22" height="10" fill="#fff" stroke="${INK}" stroke-width="1.6"/>`
      break
    case 'adjustable':
      sym = `${ring}<path d="M-7 0C-4.5 -6 -2 -6 0 0S4.5 6 7 0" ${st}/>${arrow(-13, 14, 14, -15)}`
      break
    case 'solar':
      sym = `<circle r="12" fill="#fff" stroke="${INK}" stroke-width="1.1"/><path d="M-12 0H-3M-3 -7V7M3 0H12" ${st}/><path d="M3 -3.5V3.5" stroke="${INK}" stroke-width="4"/>${upright(arrow(-22, -20, -11, -12, 6) + arrow(-14, -25, -5, -15, 6))}`
      break
    case 'rheostat':
      sym = `${box}${arrow(-14, 14, 14, -15)}`
      break
    case 'thermistor':
      sym = `${box}<path d="M-18 13H-11L13 -13" stroke="${INK}" stroke-width="1.4" fill="none"/>`
      break
    case 'ldr':
      sym = `${box}${upright(arrow(-18, -23, -8, -11, 6) + arrow(-8, -25, 2, -13, 6))}`
      break
    case 'varcap':
      sym = `<path d="M-6 -12V12M6 -12V12" ${st}/>${arrow(-13, 14, 14, -15)}`
      break
    case 'coil':
      sym = loops
      break
    case 'corecoil':
      sym = `${loops}<path d="M-20 -9H20M-20 -12.5H20" stroke="${INK}" stroke-width="1.1"/>`
      break
    case 'fuse':
      sym = `${box}<path d="M-18 0H18" ${st}/>`
      break
    case 'led':
      sym = `<path d="M-9 -8L7 0L-9 8Z" fill="#fff" stroke="${INK}" stroke-width="1.6"/><path d="M8 -8V8" ${st}/>${arrow(0, -9, 7, -19, 6)}${arrow(7, -9, 14, -19, 6)}`
      break
    case 'twoway': {
      const at = ([x, y]) => [X(x), Y(y)]
      const [on, off] = contactsOf(c).map(at)
      const d = (p) => `<circle cx="${fmt(p[0])}" cy="${fmt(p[1])}" r="2.6" fill="${INK}"/>`
      s = lead([x1, y1], on) + [[x1, y1], on, off].map(d).join('')
      break
    }
    case 'motor': case 'generator': case 'ohmmeter':
      sym = ring + letter({ motor: 'M', generator: 'G', ohmmeter: 'Ω' }[c.kind])
      break
    case 'oscilloscope':
      sym = `<rect x="-15" y="-13" width="30" height="26" rx="3" fill="#fff" stroke="${INK}" stroke-width="1.6"/>${upright(`<path d="M-9 0C-6 -9 -3 -9 0 0S6 9 9 0" ${st}/>`)}`
      break
    case 'device':
      sym = `<rect x="-18" y="-10" width="36" height="20" fill="#fff" stroke="${INK}" stroke-width="1.6"/>`
      break
    case 'crossing':
      sym = `<path d="M-8 0A8 8 0 0 1 8 0" ${st}/>`
      break
    case 'ground':
      s += `<g transform="translate(${fmt(x2)} ${fmt(y2)}) rotate(${fmt(ang)})"><path d="M0 -10V10M4.5 -6.5V6.5M9 -3V3" ${st}/></g>`
      break
    case 'ammeter':
    case 'voltmeter':
      sym = `<circle r="12" fill="#fff" ${st.replace('fill="none"', '')}/><text font-size="13" font-family="system-ui, sans-serif" font-weight="600" fill="${INK}" text-anchor="middle" dominant-baseline="central" transform="rotate(${fmt(-ang)})">${c.kind === 'ammeter' ? 'A' : 'V'}</text>`
      break
  }
  s += `<g transform="translate(${fmt(cx)} ${fmt(cy)}) rotate(${fmt(ang)})">${sym}</g>`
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
// A force's name in a requirement is a symbol (G, F_μ, F_{AB}, T1, mg), never a word of the sentence: "rope tension T
// along the rope" names T. Read as a name, "rope" was missing from every right drawing.
const WORD2 = /^(?:an|as|at|by|he|if|in|is|it|no|of|on|or|so|to|we|ei|ja)$/i
const isForceName = (w) => /^[A-Za-zΑ-Ωα-ω](?:_\{?[^\s{}]+\}?|[0-9Α-Ωα-ω]{1,3}|mu|my)?$/.test(w) || /^(?:mg|q[Ee]|[A-Z][A-Za-z])$/.test(w) && !WORD2.test(w)
const DIRECTION = /^(?:=|-?\d|(?:straight |vertically |horizontally )?(?:down|up)|left|right|along|toward|away|perpendicular|parallel|normal to|opposite|against|at |horizontal|vertical)/i
// "G down", "rope tension T along the rope" -> [name, the rest]; null when the piece names no force
function forceIn(piece) {
  const w = piece.replace(/^the\s+/i, '').split(/\s+/)
  for (let i = 0; i < w.length - 1; i++) {
    const rest = w.slice(i + 1).join(' ')
    if (isForceName(w[i]) && (i === 0 && !/^a$/i.test(w[i]) || DIRECTION.test(rest))) return [w[i], rest]
  }
  return null
}
// the requirement text -> what it asks: { kind: 'forces'|'circuit'|'graph'|'other', forces: [{label, want}], noExtra, ... }
export function parseRequirement(text) {
  const t = String(text || '')
  const parts = t.split(/[;,]|\s+and\s+(?=[A-Z])/).flatMap((s) => {
    const two = s.match(/^(.+?)\s+and\s+(.+)$/)
    return two && forceIn(two[1]) && forceIn(two[2]) ? [two[1], two[2]] : [s]
  }).map((s) => s.trim()).filter(Boolean)
  const req = { text: t, kind: 'other', forces: [], noExtra: /\bno (other|extra|additional) forces?\b|\bno extra\b|ei muita voimia/i.test(t), comps: [], across: [], graph: null, motion: null }
  if (/\bmov(es|ing)\s+up\b|\bslides?\s+up\b|\bup the slope\b.*\bmotion\b/i.test(t)) req.motion = 'up'
  if (/\bmov(es|ing)\s+down\b|\bslides?\s+down\b/i.test(t)) req.motion = 'down'
  if (Object.values(COMP_WORDS).some((re) => re.test(t)) || /\bcircuit\b|kytkentä/i.test(t)) {
    req.kind = 'circuit'
    // "no ammeter" asks for none
    const asked = t.replace(/\b(?:no|without)\s+(?:an?\s+|the\s+)?[\wäö]+/gi, ' ')
    for (const [k, re] of Object.entries(COMP_WORDS)) if (re.test(asked)) req.comps.push(k)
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
  // a curve told in words ("potential curve: jumps at the sources")
  if (/\bcurves?\b|\bcharacteristic\b/i.test(t)) return req
  let words = false
  for (const [i, p] of parts.entries()) {
    // "N_A and N_B up": the first has the direction of the second
    const next = isForceName(p) && !/^a$/i.test(p) ? forceIn(parts[i + 1] || '') : null
    const m = next ? [p, next[1]] : forceIn(p)
    // a piece in words may stand for a force too ("wall force at A"): then nothing drawn can be called extra
    if (!m && !/^(?:no|ei|equal|same)\b/i.test(p) || / and (?!up\b|down\b|along\b|perpendicular\b)/.test(p)) words = true
    if (!m || req.forces.some((f) => sameLabel(f.label, m[0]))) continue
    const w = m[1].toLowerCase()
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
    req.forces.push({ label: m[0], want })
  }
  if (words) req.noExtra = false
  if (req.forces.length) req.kind = 'forces'
  return req
}

// The usual names of the same force: nobody loses points for writing mg where the guidelines say G. What is no
// name of a kind (F, F_D, F_b) has to be the one the guidelines say.
const SAME_FORCE = [
  ['weight', /^(?:G|W|F[gG]|[mM]\d?g)$/],
  ['normal', /^(?:N|n|F[Nn])$/],
  ['tension', /^(?:T|F[Tt])$/],
  ['friction', /^(?:Fμ|Ff|f|fμ|fk|Fk|Fkitka)$/],
]
function forceKind(label) {
  const key = labelKey(label)
  for (const [kind, re] of SAME_FORCE) {
    if (re.test(key)) return { kind, no: (kind === 'weight' && key.match(/^[mM](\d)g$/)?.[1]) || '' }
    const m = key.match(/^(.+?)(\d|[A-Z])$/)
    if (m && re.test(m[1])) return { kind, no: m[2] }
  }
  return null
}
// The arrows that stand for a force: the ones with its name, or else the ones with another usual name of it. Only while the
// guidelines have one force of that kind, and never an arrow with another number than theirs.
function arrowsOf(need, req, arrows) {
  const exact = arrows.filter((a) => sameLabel(a.label, need.label))
  const k = forceKind(need.label)
  if (!k || req.forces.filter((n) => forceKind(n.label)?.kind === k.kind).length > 1) return exact
  const other = arrows.filter((a) => {
    const h = !exact.includes(a) && !req.forces.some((n) => sameLabel(a.label, n.label)) && forceKind(a.label)
    return h && h.kind === k.kind && (!h.no || !k.no || h.no === k.no)
  })
  return exact.length ? exact : other
}

// one figure against one requirement -> { ok, problems: [..], notes: [..] }
export function checkFigure(input, requirement) {
  const f = clean(input)
  const req = typeof requirement === 'string' ? parseRequirement(requirement) : requirement
  const problems = []
  const notes = []
  if (!f) return { ok: false, problems: ['there is no figure'], notes }
  const byId = byIdOf(f)
  // a sketch is spoken of as it looks; degrees only when the student wants its numbers to count
  const way = (d) => (f.exact ? `${fmt(d, 0)}°` : ways(d))
  const degrees = (d) => (f.exact ? ` (${fmt(d, 0)}°)` : '')
  if (req.kind === 'forces') {
    const arrows = f.items.filter((i) => i.t === 'arrow')
    const forces = arrows.filter((a) => arrowKind(a) === 'force')
    // the body the forces act on: the one most arrows start from
    const count = new Map()
    for (const a of forces) if (a.from) count.set(a.from, (count.get(a.from) || 0) + 1)
    const bodyId = [...count].sort((a, b) => b[1] - a[1])[0]?.[0] || null
    const body = bodyId ? byId.get(bodyId) : null
    const onBody = forces.filter((a) => !bodyId || a.from === bodyId)
    const inc = inclineOf(f, isBody(body) ? body : null)
    const G = inc ? inclineGeom(inc) : null
    // which way the body moves: a velocity (or acceleration) arrow along the slope, or the guideline's words
    let motion = req.motion
    if (!motion && G) {
      const v = arrows.find((a) => arrowKind(a) === 'velocity') || arrows.find((a) => arrowKind(a) === 'acceleration')
      if (v) motion = angDiff(v.dir, G.up) < 90 ? 'up' : 'down'
    }
    for (const a of onBody) if (!a.label) problems.push(f.exact ? `an arrow at ${way(a.dir)} has no label` : `an arrow that points ${way(a.dir)} has no label`)
    const known = new Set()
    for (const need of req.forces) {
      const found = arrowsOf(need, req, onBody)
      for (const a of found) known.add(a)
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
        say = way(w.dir)
      } else if (w.rel === 'normal') {
        if (!G) {
          notes.push(`${need.label}: no incline or surface in the figure to be perpendicular to`)
          continue
        }
        ok = [G.normal]
        say = `perpendicular to the incline${degrees(G.normal)}`
      } else if (w.rel === 'along') {
        if (!G) {
          notes.push(`${need.label}: no incline in the figure to be along`)
          continue
        }
        const up = G.up
        const down = G.down
        if (w.sense === 'up') (ok = [up]), (say = `up the slope${degrees(up)}`)
        else if (w.sense === 'down') (ok = [down]), (say = `down the slope${degrees(down)}`)
        else if ((w.sense === 'against' || w.sense === 'with') && motion) {
          const against = motion === 'up' ? down : up
          ok = [w.sense === 'against' ? against : motion === 'up' ? up : down]
          say = `along the slope ${w.sense === 'against' ? 'against' : 'with'} the motion${degrees(ok[0])}`
        } else {
          ok = [up, down]
          say = 'along the slope'
          if (w.sense) notes.push(`${need.label}: the figure does not show which way the body moves, so only "along the slope" was checked`)
        }
      } else continue
      const off = Math.min(...ok.map((d) => angDiff(a.dir, d)))
      if (off > TOLERANCE) problems.push(f.exact ? `${need.label} points at ${way(a.dir)}, but it should be ${say}: ${fmt(off, 0)}° off (more than ±${TOLERANCE}°)` : `${need.label} points ${way(a.dir)}, but it should point ${say}`)
    }
    const extra = onBody.filter((a) => a.label && !known.has(a))
    if (extra.length) (req.noExtra ? problems : notes).push(`${req.noExtra ? 'extra force' : 'also drawn'}: ${extra.map((a) => a.label).join(', ')}`)
  } else if (req.kind === 'circuit') {
    const comps = f.items.filter((i) => i.t === 'comp')
    if (!comps.length) problems.push('the figure is not a circuit')
    for (const k of req.comps) if (!comps.some((c) => countsAs(c, k))) problems.push(`no ${COMPONENT_NAME[k]} in the circuit`)
    problems.push(...circuitProblems(f))
    const { edges } = circuitGraph(f)
    for (const target of req.across) {
      const vm = edges.filter((e) => e.c.kind === 'voltmeter')
      const tg = edges.filter((e) => e.c.kind !== 'voltmeter' && (sameLabel(e.c.label, target) || e.c.kind === target.toLowerCase() || Object.entries(COMP_WORDS).some(([k, re]) => countsAs(e.c, k) && re.test(target) && !['battery', 'source'].includes(k)) || COMP_WORDS[e.c.kind]?.test(target)))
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
      const fit = f.items.filter((i) => i.t === 'fit' && i.axes === a.id).map(lineOfFit).find(Boolean) || (req.graph.slope != null ? lines.sort((p, q) => near(p) - near(q))[0] : lines[0]) || (/fit|sovite/i.test(req.text) ? null : data.filter((d) => d.join === true).map((d) => leastSquares(d.pts))[0])
      if (req.graph.fit && !fit) problems.push('there is no fitted line')
      if (fit && req.graph.slope != null && Math.abs(fit.slope - req.graph.slope) > Math.abs(req.graph.slope) * 0.1) problems.push(f.exact ? `the line's slope is ${fmt(fit.slope, 3)}, the guidelines expect about ${req.graph.slope}` : `the line is ${Math.abs(fit.slope) > Math.abs(req.graph.slope) ? 'plainly steeper' : 'plainly less steep'} than the guidelines expect (a slope of about ${req.graph.slope})`)
    }
  }
  const own = { ok: problems.length === 0, problems, notes }
  // a graph that was asked for may be one from the grapher in the figure
  if (req.kind !== 'graph') return own
  return graphsOf(f).map((g) => checkFigure(g, req)).reduce((best, r) => (r.problems.length < best.problems.length ? r : best), own)
}

// The figure steps of a task's guidelines, each checked against the figures of the answer (of its part):
// answers: [{ part: label or null, figures: [figure], pictures: how many pictures }]. -> [{ part, points, text, ok, problems, notes, figure (index) }]
export function checkSteps(guidelines, answers) {
  const steps = figureSteps(guidelines)
  return steps.flatMap((s) => {
    const pool = answers.filter((a) => !s.part || String(a.part) === s.part).flatMap((a) => a.figures.map((fig) => ({ fig, part: a.part })))
    // a picture may hold the drawing (a photo of the paper): only the grader can see it, so nothing is decided here
    const seen = answers.some((a) => (!s.part || String(a.part) === s.part) && (a.pictures || a.figures.some((f) => picturesOfFigure(f).length)))
    if (!pool.length && seen) return []
    if (!pool.length) return { ...s, ok: false, problems: ['the answer has no figure'], notes: [], figure: -1 }
    const req = parseRequirement(s.text)
    // told in words only: nothing exact to compare, so the grader judges it from the figure's list
    if (req.kind === 'other') return []
    // the answer's figure that fits best (fewest problems); a step without a part takes the part of that figure
    let best = null
    pool.forEach(({ fig, part }, i) => {
      const r = checkFigure(fig, req)
      if (!best || r.problems.length < best.problems.length) best = { ...r, figure: i, part: s.part || part || null }
    })
    return !best.ok && seen ? [] : { ...s, ...best }
  })
}
