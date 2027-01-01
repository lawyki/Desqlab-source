// The graph builder: write functions, set points, choose what the axes show, their units and their scale. It makes a
// figure (public/figure.js: graph-paper axes, curves, data points, a fitted line, an area), so the graph sits in an
// answer, is saved, printed and graded like any other figure. It opens from the ribbon's Graph button, Ctrl+G, ⌘K or
// a click on such a graph in an editor.
//
// The paper fills the window (public/graphpaper.js) and the controls float over it. A letter in a formula becomes a
// slider. On the paper: a click sets a point (on the small squares, or on a curve that is near; Alt: anywhere), a
// point can be dragged and moved with the arrow keys, dragging the paper moves the view, the wheel zooms where the
// pointer is, dragging the numbers of an axis stretches it. Zeros, turning points and crossings of the function in
// hand show as quiet rings, and the pointer and a new point settle on them (public/graphmarks.js). A second picture
// opens below (public/graphmore.js).
// A function is written in a formula field (public/mathline.js) that keeps its LaTeX in the plain input beside it.
// The tools in the bar draw lines, shapes and marks on the paper (public/graphdraw.js).
// The points are a sheet (public/sheetgrid.js), and one of the curves of public/curvefit.js goes through them. Every graph
// is drawn in full until the student cuts it. The answer gets it framed around what is drawn (public/graphframe.js).

import { read as readSpace } from './spaceread.js'
import * as F from './figure.js'
import { strayKey } from './builderkeys.js'
import { ZEROS, crossAt } from './graphsnap.js'
import { askFor, shorter, shorterIn } from './graphsimple.js'
import { hold as holdFull, quietly, touchFirst } from './fullview.js'
import { flick, glass, papers, slop, speedOf } from './paperhand.js'
import * as R from './realfn.js'
import { backwards, between, converted } from './graphunits.js'
import { colour, functionIn, nameIn, wordsOf } from './units.js'
import { mathHtml } from './texmath.js'
import { raised } from './minitex.js'
import { nameHtml } from './colname.js'
import { dressSlider } from './slider.js'
import { Paper, tween, stop, still, out as easeOut } from './graphpaper.js'
import { More } from './graphmore.js'
import { cropped } from './figureui.js'
import { mathLine } from './mathline.js'
import { trimTex } from './display.js'
import * as Marks from './graphmarks.js'
import { pictures } from './graphpics.js'
import * as Pick from './graphpick.js'
import { picturesOf } from './pictures.js'
import { check, measured } from './graphcheck.js'
import { drawing, nameIn as saidIn, TOOLS } from './graphdraw.js'
import * as Tools from './graphtools.js'
import * as Steps from './graphsteps.js'
import { t as word } from './i18n.js'
import { endsOf as pieceEnds, hasCases } from './cases.js'
import { canJoin, joined } from './graphjoin.js'
import * as MatrixKeys from './matrixkeys.js'
import { nextPlace } from './places.js'
import * as G from './graphgeo.js'
import { cutEnds, frameOf } from './graphframe.js'
import { atOf, canLeave, canPin, cleanFix, fitOf as fitThrough, formOf, KINDS, nearness, nearText, texOf, whyNot } from './curvefit.js'
import { cleanSays, fitLetters, nameTex, onAxis, sayings } from './fitlabel.js'
import { mount as gridOf } from './sheetgrid.js'
import { values as cellsOf, withFit } from './sheet.js'
import { otherEnd, swapped } from './graphswap.js'
import { flies, fliesHome, follow, goesTo, lands, fades } from './motion.js'
import { QUANTITIES, quantityOf, said as saidOf, unitOf } from './quantities.js'

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const p6 = (v) => Number(Number(v).toPrecision(6))
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const MAX_CURVES = 6
const MAX_POINTS = 60
// "2,5" and "−3" as numbers; '' and half-typed ones are null
const numberOf = (s) => {
  const t = String(s ?? '').trim().replace(',', '.').replace(/^[−–]/, '-')
  return t && Number.isFinite(Number(t)) ? p6(t) : null
}
const shown = (v) => (v == null ? '' : String(v).replace('-', '−').replace('.', ','))
const coord = (p, i) => (p[i] == null ? '' : F.coordText(p, i))
// a part of the panel that folds away, with what it holds in short beside its name
const foldHead = (key, name) => `<h3><button type="button" class="gr-fo" data-gr="fold" data-fold="${key}" aria-expanded="true"><span>${name}</span>${ICON.down}</button></h3>
        <span class="gr-short" data-short="${key}" aria-hidden="true">${key === 'axes' ? '<b data-of="x" translate="no"></b><b data-of="y" translate="no"></b>' : ''}</span>`
const FOLDED = 'desq-graph-folded' // the parts that are folded: Points and Axes, until the student opens them
const foldedParts = () => {
  try {
    return new Set(JSON.parse(localStorage.getItem(FOLDED) || '["points","axes"]'))
  } catch {
    return new Set(['points', 'axes'])
  }
}
const digits = (v, n = 2) => F.tickText(Number(v.toFixed(n)) + 0)

// a field that is written in; a tick or a slider is none
const NUMBERS = '[data-w], [data-d="num"], [data-d="ask"], [data-c="from"], [data-c="to"], [data-s], [data-t], [data-v="value"], [data-a="xmin"], [data-a="xmax"], [data-a="ymin"], [data-a="ymax"], [data-a="sx"], [data-a="sy"]'
const typing = (el) => el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !['checkbox', 'range'].includes(el.type))

const FRESH = {
  math: { x: 1.5, y: 1, w: 12, h: 8, xl: 'x', yl: 'y', xmin: -6, xmax: 6, ymin: -4, ymax: 4 },
  physics: { x: 1.5, y: 1, w: 12, h: 8, xl: 't', xu: 's', yl: 'v', yu: 'm/s', xmin: 0, xmax: 10, ymin: 0, ymax: 10 },
}
const icon = (d) => `<svg viewBox="0 0 16 16" aria-hidden="true">${d}</svg>`
const ICON = {
  piece: icon('<path d="M4 3v6h8.5M9.8 6.200l2.700 2.800-2.700 2.800"/>'),
  x: icon('<path d="m4.5 4.5 7 7m0-7-7 7"/>'),
  plus: icon('<path d="M8 3.5v9M3.5 8h9"/>'),
  swap: icon('<path d="M4.5 12.5v-9M2 6l2.5-2.5L7 6M3.5 12.5H13M10.5 10l2.5 2.5-2.5 2.5"/>'),
  minus: icon('<path d="M3.5 8h9"/>'),
  play: icon('<path d="M5 3.2v9.6l7.5-4.8z"/>'),
  pause: icon('<path d="M5.5 3.5v9M10.5 3.5v9"/>'),
  tan: icon('<path d="M3 3q5 12 10 0M4 12.4l10-7.2"/>'),
  fit: icon('<path d="M2 12.5c3.5-8.5 7.5-9.5 12-7"/><g fill="currentColor" stroke="none"><circle cx="3.2" cy="8.2" r="1.2"/><circle cx="7.2" cy="7.6" r="1.2"/><circle cx="11.5" cy="3" r="1.2"/></g>'),
  down: icon('<path d="m4.5 6.5 3.5 3.5 3.5-3.5"/>'),
  label: icon('<rect x="1.5" y="3" width="13" height="10" rx="2.5"/><path d="M4 6.5h2.5M8.5 6.5H12M8.5 9.7H12"/>'),
  copy: icon('<rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 5.5V4A1.5 1.5 0 0 0 9 2.5H4A1.5 1.5 0 0 0 2.5 4v5A1.5 1.5 0 0 0 4 10.5h1.5"/>'),
  redo: icon('<path d="m10.5 3 3 3-3 3M13.5 6H6a3.5 3.5 0 0 0 0 7h4"/>'),
  more: icon('<rect x="2.5" y="2.5" width="11" height="5" rx="1.5"/><rect x="2.5" y="9.5" width="11" height="4" rx="1.5"/>'),
  find: icon('<circle cx="7" cy="7" r="4.2"/><path d="m10.2 10.2 3.3 3.3"/>'),
  all: icon('<path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10"/>'),
  eye: icon('<path d="M1.8 8S4 3.8 8 3.8 14.2 8 14.2 8 12 12.2 8 12.2 1.8 8 1.8 8z"/><circle cx="8" cy="8" r="1.9"/>'),
  shut: icon('<path d="M1.8 6.5S4 10.7 8 10.7s6.2-4.2 6.2-4.2M4 9.4l-1.3 1.9M8 10.7v2.2M12 9.4l1.3 1.9"/>'),
  undo: icon('<path d="M5.5 3 2.5 6l3 3M2.5 6H10a3.5 3.5 0 0 1 0 7H6"/>'),
}
const VIEW = ['xmin', 'xmax', 'ymin', 'ymax']
const PAUSE = 900 // ms without a change that end a step of typing, as in the answer (public/edithistory.js)
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }
const MARK_NAMES = { zero: 'zero', max: 'maximum', min: 'minimum', meet: 'crossing' }
const HINT_TOUCH = 'Write a function, or choose a tool below. One finger moves the paper, two also zoom.'
const HINT = 'Write a function on the left, or choose a tool below. The wheel zooms, and a pull moves the paper.'

let open = false
let told = false // the hint is read once per visit
export const isOpen = () => open
let leaveNow = null
// what the Catalog of ⌘K shows while a graph is being drawn (public/palette.js), also inside another window
const catalogs = []
export const catalog = () => catalogs.findLast((c) => c.here()) || null
// the page goes elsewhere (Back): closes with what is drawn, or without when nothing was changed
// a drawing for the 3D builder that the graph was left with (toSpace), once
let space = null
export const takeSpace = () => [space, (space = null)][0]
export const leave = () => leaveNow?.()

// What is being drawn is kept in this tab, so a reload, a Cancel by mistake or an answer that went away never costs it:
// { from: the graph it began as ('' for a new one), fig }. It goes when the graph stands in the answer (settled).
const DRAFT = 'desq-graph-draft'
function draft() {
  try {
    const d = JSON.parse(sessionStorage.getItem(DRAFT))
    const fig = F.clean(d?.fig)
    return F.isGraph(fig) ? { from: d.from, fig } : null
  } catch {
    return null
  }
}
const keepDraft = (from, fig) => {
  try {
    sessionStorage.setItem(DRAFT, JSON.stringify({ from, fig }))
  } catch {}
}
export const settled = () => {
  try {
    sessionStorage.removeItem(DRAFT)
  } catch {}
}
// a graph that had nowhere to go: the next new one offers it
export const keep = (fig) => keepDraft('', fig)

// Opens the builder. figure: a graph to change, or null for a new one; physics: a new one starts with time and speed;
// from: the element it grows out of. Resolves with the figure when it is inserted, or null when it is closed without.
// Part A of a maths exam never gets here (mayGraph in public/app.js).
// copy(tex): puts a formula on the clipboard, resolves with whether it could. plain: a maths task that the graph must not
// solve (graphRule in public/calcrule.js): it marks and measures nothing, and settles on no zero, peak or crossing.
// into: the graph goes into a figure that is being drawn (public/figureui.js) instead of an answer: { takes(figure) -> why it
// can't, or '', put(figure or null) -> the element it stands in, for the window to land on }
// ask(work): the calculator (createAsker in public/calcahead.js), for Enter on a function
// solid: may a formula go on in the 3D builder? cas: may a formula solve, derive or integrate? Without it zeros, peaks and
// crossings are still marked: they are read off what is drawn.
// page: no answer waits for it, so it goes into a new task. figure is then a pattern to begin with, and no graph to change
// own: { u: 1 where m and s are units, set: what the student has set in the task (allSet in public/realfn.js) }
export function edit(figure = null, { physics = false, from = null, copy = null, plain = false, into = null, own = null, ask = null, solid = false, page = false, cas = !plain } = {}) {
  if (open) return Promise.resolve(null)
  open = true
  return new Promise((resolve) =>
    mount(F.clean(figure), physics, from, copy, plain, (out) => {
      open = false
      leaveNow = null
      resolve(out)
    }, null, into, own, ask, solid, page, cas)
  )
}

// The same builder as a part of another window (the spreadsheet, public/sheetui.js): it fills host. The first points and
// the fit are the table's: feed() brings them as they are now, and changed(figure) tells what was done here.
// copy(tex) as above; leave(): Escape with nothing left to end; table: its columns on the axes (public/sheetui.js). -> { feed, figure, touched, focus, history, close }
export function embed(host, figure, { copy = null, fixed = 0, changed = () => {}, leave = () => {}, table = null, own = null, ask = null } = {}) {
  let handle = null
  mount(F.clean(figure), true, null, copy, false, () => {}, { host, changed, leave, fixed, table, ready: (h) => (handle = h) }, null, own, ask)
  return handle
}

// the points as a sheet of three columns (public/sheetgrid.js) and back: numbers keep the zeros that were typed
const sheetOf = (pts) => ({ n: ['', '', ''], c: [0, 1, 2].map((i) => pts.map((p) => (i === 2 ? p[2] || '' : coord(p, i).replace('−', '-').replace(',', '.')))) })
// what stands between the points without being fitted to them
const JOINS = { join: 'Straight lines', smooth: 'Smooth curve' }
const PULLED = ['pt', 'end', 'tan', 'cut', 'fn', 'pic', 'label'] // what a pull on the paper changes: each is one step of undo

// nest: it stands in another window (embed)
function mount(start, physics, opener, copy, plain, done, nest = null, into = null, own = null, reckon = null, solid = false, page = false, cas = true) {
  const existing = Boolean(start) && !page
  const [marksOf, meetings] = plain ? [() => [], () => []] : [Marks.marksOf, Marks.meetings]
  const back = document.activeElement
  // ---- the graph: axes, functions as typed, letters with their values, points, what goes through them, an area
  let ids = 0
  const color = () => F.CURVE_COLORS.findIndex((_, c) => !g?.curves.some((q) => q.c === c))
  let g = null
  // the ends of the axes that were typed: they stay while the points fit, and in the answer
  const byHand = new Set()
  const typedNow = new Set() // typed since the builder opened
  const hold = (ends = []) => (byHand.clear(), ends.forEach((k) => byHand.add(k)))
  const known = new Map() // the pictures' addresses by their names
  const read = (raw, same = []) => {
    // (the fit of a spreadsheet's graph was once a function that followed nothing)
    const fig = raw.items.some((i) => i.link) ? withFit(raw) : raw
    const one = (t) => fig.items.find((i) => i.t === t)
    const [data, fit, area, tan, geo] = ['data', 'fit', 'area', 'tangent', 'geo'].map(one)
    const { p = [], set, ...axes } = one('axes')
    hold(set)
    const all = fig.items.filter((i) => i.t === 'curve')
    // the place the fit was made to go through: the origin, one of the points, or just a place
    const way = fit && F.fitParts(fit)
    const pin = way?.k === 'origin' ? [0, 0] : way?.pin
    const held = pin && data?.pts.findIndex((q) => q[0] === pin[0] && q[1] === pin[1])
    const curves = all.map((c, k) => ({ id: same[k] ?? 'f' + ++ids, c: c.c ?? k, f: c.f, from: c.from ?? null, to: c.to ?? null, off: Boolean(c.off) }))
    const idOf = (it) => curves[all.findIndex((c) => c.id === it.curve)].id
    picturesOf(fig).then((all) => (all.forEach((address, src) => known.set(src, address)), all.size && draw()))
    return {
      axes,
      curves,
      pics: fig.items.filter((i) => i.t === 'picture').map(({ src, x, y, w, h, o }) => ({ src, x, y, w, h, o: o ?? 1 })),
      pts: (data?.pts || []).map((q, k) => [q[0], q[1], q[2] || '', q[3], q[4], ...(data.out?.includes(k) || k === held ? [null, data.out?.includes(k), k === held] : [])]),
      names: data?.names || false,
      pin: !pin ? null : !pin[0] && !pin[1] ? 'o' : held >= 0 ? 'pt' : pin,
      through: way ? (way.k === 'origin' ? 'line' : way.k) : data?.join === 'smooth' ? 'smooth' : data?.join ? 'join' : 'none',
      cut: { from: (fit || data)?.from ?? null, to: (fit || data)?.to ?? null },
      slope: Boolean(fit?.show),
      fix: way?.fix || null,
      eq: cleanSays(fit?.eq),
      eqAt: fit?.eqAt || null,
      title: fig.title,
      exact: Boolean(fig.exact),
      par: Object.fromEntries(p.map(([k, v, min, max]) => [k, { v, min, max }])),
      area: area ? { id: [data?.id, fit?.id].includes(area.curve) ? 'pts' : idOf(area), from: area.from, to: area.to } : null,
      tan: tan ? { id: [data?.id, fit?.id].includes(tan.curve) ? 'pts' : idOf(tan), x: tan.x } : null,
      geo: geo ? G.rehang(geo, { curve: (id) => curves[all.findIndex((c) => c.id === id)]?.id ?? null }) : null,
    }
  }
  if (start) g = read(start)
  else g = { axes: { t: 'axes', id: 'ax', graph: true, ...FRESH[physics ? 'physics' : 'math'] }, curves: [], pts: [], names: false, through: 'none', pin: null, cut: { from: null, to: null }, slope: false, fix: null, eq: null, eqAt: null, par: {}, area: null, tan: null, geo: null, pics: [] }
  // what the task adds to the formulas: the units of physics, and the functions and values that the student has set
  const knownSet = R.allSet(own?.set || [], (g.axes.d || []).filter(([t]) => !g.curves.some((c) => c.f === t)))
  delete g.axes.d
  // in physics a unit or a constant is never a slider, also in a graph from before that was so
  if (own?.u) {
    g.axes.u = 1
    const names = new Set(g.curves.flatMap((c) => R.lettersOf(c.f, R.varOf(g.axes.xl), g.axes.yl, ownNow())))
    for (const l of Object.keys(g.par)) if (!names.has(l)) delete g.par[l]
  }
  // … and what the rows set themselves: c is the one that is being read
  function setNow(c = null) {
    const rows = g.curves.filter((q) => q !== c).map((q) => q.f.trim())
    return rows.some((t) => t.includes(':=')) ? R.withRows(knownSet, rows, c?.f, g.axes.u ? 1 : 0) : knownSet
  }
  function ownNow(c = null) {
    return R.ownOf({ ...g.axes, d: setNow(c) })
  }
  const newCurve = () => ({ id: 'f' + ++ids, c: Math.max(0, color()), f: '', from: null, to: null, off: false })
  if (!g.curves.length) g.curves.push(newCurve())
  const varNow = () => R.varOf(g.axes.xl)
  const ready = (p) => p[0] != null && p[1] != null
  // the points a fit is made of: a seventh place says that the student left this one out
  const leaves = () => g.through !== 'join' && g.through !== 'smooth'
  const fitPts = () => g.pts.filter((p) => ready(p) && !p[6])
  // the place it has to go through: 'o' the origin, 'pt' the point with a mark in its eighth place, or a place
  const pinNow = (at = (k) => g.pts[k]) => {
    if (g.pin !== 'pt') return g.pin === 'o' ? [0, 0] : g.pin || null
    const k = g.pts.findIndex((q) => q[7] && ready(q))
    return k < 0 ? null : at(k).slice(0, 2)
  }
  const fitOf = (k, pts, at) => fitThrough(k, pts, pinNow(at), g.fix)

  // ---- the functions as they are read: id -> { r, at, tex, err, names, now(x), p (how much of it is drawn), … }
  const live = new Map()
  const values = () => Object.fromEntries(Object.entries(g.par).map(([k, q]) => [k, q.v]))
  // reads every function again; one that changed goes over into its new shape
  function sync({ morph = true } = {}) {
    const seen = new Set()
    const changed = new Set()
    for (const c of g.curves) {
      seen.add(c.id)
      const L = live.get(c.id) || { p: 0, m: 1, names: [] }
      live.set(c.id, L)
      const src = c.f.trim()
      if (src) dressFor(c, src)
      const names = src ? R.lettersOf(src, varNow(), g.axes.yl, ownNow(c)) : []
      const all = new Set([...names, ...g.curves.filter((q) => q !== c).flatMap((q) => live.get(q.id)?.names || [])])
      const key = JSON.stringify([src, varNow(), g.axes.yl, g.axes.u && [g.axes.xu, g.axes.yu], names.map((n) => g.par[n]?.v ?? null), src && R.needed([src], varNow(), g.axes.yl, ownNow(c))])
      if (key === L.key) continue
      L.key = key
      changed.add(c.id)
      if (!src) {
        Object.assign(L, { r: null, now: null, err: '', tex: '', names: [], want: [], p: 0 })
        continue
      }
      let r
      L.want = []
      try {
        if (all.size > F.MAX_LETTERS) throw new R.RealError(`A graph holds at most ${F.MAX_LETTERS} letters with a slider.`)
        L.want = names.filter((n) => !g.par[n])
        if (L.want.length) L.names = names.filter((n) => g.par[n])
        if (L.want.length) throw new R.RealError(`“${L.want[0]}” has no value yet.`)
        const go = () => R.read(src, varNow(), g.axes.yl, values(), ownNow(c))
        try {
          r = go()
        } catch (e) {
          if (!(e instanceof R.UnitError) || e.units.mixed || !dressUp(c, e.r)) throw e
        }
        if (!r || dressUp(c, r)) r = go()
        if (!cas && r.solves === 'equation') throw new R.RealError('In this task the graph doesn’t solve equations. Draw each side as a function.')
        if (!cas && r.solves) throw new R.RealError('In this task the graph doesn’t work out derivatives or integrals.')
        L.units = null
      } catch (e) {
        L.units = e.units || null
        // (while it is written the last graph stays, pale; on other axes it would be wrong)
        if ((e.units && L.of === src) || e.space) L.now = null
        L.of = src
        L.err = e.message
        L.soft = Boolean(e.soft)
        L.space = e.space && solid ? spaceOf_(e.space, names) : null
        continue
      }
      const old = L.now
      L.of = src
      // a circle is round, unless the axes measure different things or somebody has already chosen
      if (r.plane && !squared && !nest && (g.axes.xu || '') === (g.axes.yu || '')) (squared = true), queueMicrotask(() => root.isConnected && pap.W && square(true))
      Object.assign(L, { r, err: '', tex: r.tex, names })
      if (r.vertical != null) L.now = r.at
      else if (old && morph && L.p >= 1 && !still()) {
        const from = L.blend ? L.blend(L.m) : old
        const at = r.at
        L.blend = (m) => (x) => {
          const [a, b] = [from(x), at(x)]
          return Number.isFinite(a) && Number.isFinite(b) ? a + (b - a) * m : m > 0.5 ? b : a
        }
        if (L.tween) stop(L.tween)
        L.m = 0
        L.now = (x) => (L.m >= 1 ? at(x) : L.blend(L.m)(x))
        L.now.cuts = at.cuts
        L.tween = tween(380, (k) => ((L.m = k), draw()), { done: () => ((L.blend = null), (L.now = at)) }) // (or the next change would ask itself)
      } else {
        if (L.tween) stop(L.tween)
        Object.assign(L, { now: r.at, blend: null, m: 1 })
      }
      if (!old) appear(c.id)
    }
    for (const id of live.keys()) if (!seen.has(id)) live.delete(id)
    // a point that was set on a function stays on it
    let moved = false
    g.pts.forEach((p) => {
      if (p[5] == null) return
      if (!seen.has(p[5])) return void (p[5] = null)
      const y = changed.has(p[5]) && good(g.curves.find((c) => c.id === p[5])) ? live.get(p[5]).r.at(p[0]) : NaN
      if (Number.isFinite(y)) (p[1] = p6(y)), (p[4] = ''), (moved = true)
    })
    if (moved) pointValues()
    if (g.area && g.area.id !== 'pts' && !seen.has(g.area.id)) g.area = null
    if (g.tan && g.tan.id !== 'pts' && !seen.has(g.tan.id)) g.tan = null
    if (g.geo?.nodes.some((q) => G.curvesOf(q).some((id) => !seen.has(id)))) g.geo = G.rehang(g.geo, { curve: (id) => (seen.has(id) ? id : null) }, null)
  }
  // Axes that nobody has touched take what the first function with units is about: s(t) in metres gives s (m) over t (s)
  const AXES = ['xl', 'xu', 'yl', 'yu']
  let squared = Boolean(start)
  const onAxes = () => JSON.stringify(AXES.map((k) => g.axes[k] || ''))
  const free = new Set(start || nest ? [] : [onAxes()])
  const emptyBut = (c) => g.axes.u && free.has(onAxes()) && !g.pts.some(ready) && !g.geo && !g.pics.length && g.curves.every((q) => q === c || !q.f.trim())
  const opened = { yl: g.axes.yl, yu: g.axes.yu }
  const dress = (to) => (Object.assign(g.axes, to), free.add(onAxes()), (labels = { x: g.axes.xl, y: g.axes.yl }), axesSoon())
  let undressed = false
  function axesSoon() {
    if (undressed) return
    undressed = true
    queueMicrotask(() => ((undressed = false), axesPanel(), pointsPanel()))
  }
  function dressFor(c, src) {
    const arg = emptyBut(c) && R.argOf(src, ownNow(c))
    if (arg && arg !== g.axes.xl) dress({ xl: arg, xu: quantityOf(arg, '')?.units[0] || '' })
  }
  // 30 m at the start is above a paper of 10: it gets the room, once the typing rests
  let roomTimer = 0
  function startInSight(c) {
    if (root.isConnected && good(c) && emptyBut(c) && !hardlyInSight(c)) bringIn(c)
  }
  // where a function is, for one that is out of sight: at the start, or else at the first place where it has a value
  function whereIs(c) {
    const at = live.get(c.id).r.at
    const some = [Math.max(0, g.axes.xmin), 0, c.from, c.to, ...Array.from({ length: 33 }, (_, k) => 10 ** (k / 8)).flatMap((x) => [x, -x])]
    return some.find((x) => x != null && x >= (c.from ?? -Infinity) && x <= (c.to ?? Infinity) && Math.abs(at(x)) < 1e9) ?? null
  }
  function bringIn(c) {
    const x = whereIs(c)
    if (x == null) return
    const at = live.get(c.id).r.at
    const cuts = at.cuts || []
    const room = [[x, at(x)], ...(cuts.length ? pieceEnds(at, cuts[0], cuts.at(-1), () => false).map((e) => [e.x, e.y]) : [])].filter(([v, y]) => Math.abs(v) < 1e9 && Math.abs(y) < 1e9)
    if (room.length) makeRoom(room)
    if (untouched) untouched = VIEW.map((k) => ({ ...g.axes, ...dest })[k])
  }
  // the view as it was opened or moved here by the page itself: then a first function out of sight gets its room by itself
  let untouched = start ? null : VIEW.map((k) => g.axes[k])
  const alone = (c) => untouched && VIEW.every((k, i) => g.axes[k] === untouched[i]) && !dest && !g.pts.some(ready) && !g.geo && !g.pics.length && g.curves.every((q) => q === c || !q.f.trim())
  function outOfSight(c) {
    const { r } = live.get(c.id)
    const { xmin, xmax, ymin, ymax } = g.axes
    if (r.vertical != null) return Number.isFinite(r.vertical) && (r.vertical < xmin || r.vertical > xmax)
    const [lo, hi] = [Math.max(xmin, c.from ?? -Infinity), Math.min(xmax, c.to ?? Infinity)]
    let was = null
    for (let i = 0; i <= 240 && hi >= lo; i++) {
      const y = r.at(lo + ((hi - lo) * i) / 240)
      if (!Number.isFinite(y)) was = null
      else if ((y >= ymin && y <= ymax && (i % 240 || (y > ymin && y < ymax) || lo === hi)) || (i % 240 && was != null && was > ymax !== y > ymax)) return false
      else was = y
    }
    return whereIs(c) != null
  }
  // Physics: a first function that leaves the view after a tenth of it gets room for its turning points, or else for its
  // start and its end: a throw is seen up to its top, 9.81 t over all of the time, and a fall no further than the ground
  function hardlyInSight(c) {
    const { r } = live.get(c.id)
    if (!g.axes.u || r.vertical != null) return false
    const { xmin, xmax, ymin, ymax } = g.axes
    const [lo, hi] = [Math.max(xmin, c.from ?? -Infinity), Math.min(xmax, c.to ?? Infinity)]
    if (!(hi > lo)) return false
    const at = (i) => [lo + ((hi - lo) * i) / 240, r.at(lo + ((hi - lo) * i) / 240)]
    const pts = Array.from({ length: 241 }, (_, i) => at(i))
    const turns = pts.filter(([, y], i) => i && i < 240 && (y - pts[i - 1][1]) * (pts[i + 1][1] - y) < 0)
    // a wave whose lower half lies under the tools is not seen either (a pole is no turn: there it jumps)
    const ys = pts.map(([, y]) => y).filter(Number.isFinite)
    const step = (Math.max(...ys) - Math.min(...ys)) / 4
    const tops = turns.filter(([x, y]) => [-1, 1].every((d) => Math.abs(r.at(x + (d * (hi - lo)) / 240) - y) < step))
    const wave = tops.length > 2 && tops.filter(([, y]) => y < ymin || y > ymax).length * 3 > tops.length
    if (!wave && pts.filter(([, y]) => y >= ymin && y <= ymax).length > 60) return false
    const out = [...(turns.length ? turns.slice(0, 5) : [pts[0], ...(pts[0][1] * pts[240][1] < 0 ? [] : [pts[240]])])].filter(([, y]) => Number.isFinite(y) && Math.abs(y) < 1e9 && (y < ymin || y > ymax))
    if (!out.length) return false
    makeRoom(turns.length ? out : out.map(([, y]) => [(xmin + xmax) / 2, y]))
    untouched = VIEW.map((k) => ({ ...g.axes, ...dest })[k])
    return true
  }
  function dressUp(c, r) {
    if (r.vertical != null || !emptyBut(c)) return false
    if (!r.units?.dim) {
      // "3s" was the beginning of 3 sin(2t), and x(t) = 3t + 2 is a place
      const named = r.name && r.name !== g.axes.xl && quantityOf(r.name.replace(/_.*|'/g, ''), '')?.units[0]
      const to = named ? { yl: r.name.replace(/_.*/, ''), yu: named } : opened
      if (g.axes.yl !== to.yl || (g.axes.yu || '') !== (to.yu || '')) dress({ yl: to.yl, yu: to.yu || '' })
      return false
    }
    clearTimeout(roomTimer)
    roomTimer = setTimeout(() => startInSight(c), 500)
    const name = (r.name || (R.argOf(c.f, ownNow(c)) && c.f.trim()[0]) || '').replace(/_.*|'/g, '')
    const yl = name && name !== g.axes.xl ? name : r.units.letter && r.units.letter !== g.axes.xl ? r.units.letter : 'y'
    if (g.axes.yl === yl && (g.axes.yu || '') === r.units.unit) return false
    dress({ yl, yu: r.units.unit })
    return true
  }
  // a function that is new draws itself from left to right
  function appear(id, wait = 0) {
    const L = live.get(id)
    if (!L) return
    if (L.coming) stop(L.coming)
    L.p = 0
    L.coming = tween(820, (k) => ((L.p = k), draw()), { wait })
  }
  const visible = () => g.curves.filter((c) => !c.off && live.get(c.id)?.now)
  const good = (c) => c && !c.off && live.get(c.id)?.r && (!live.get(c.id).err || held(c.id)) && live.get(c.id).r.vertical == null
  // While a function is being written, half of it is no mistake: its last graph stays as it was with all that hangs on it,
  // and what is wrong is said at a pause. "" while nobody writes
  let writing = ''
  let writingTimer = 0
  const held = (id) => writing === id && Boolean(live.get(id)?.now) && !live.get(id).pale
  function writes(id) {
    writing = id
    clearTimeout(writingTimer)
    writingTimer = setTimeout(rested, 500)
  }
  function rested() {
    if (!writing) return
    const id = writing
    clearTimeout(writingTimer)
    writing = ''
    if (!root.isConnected) return
    readings()
    if (live.get(id)?.err) areaPanel(), tanPanel(), draw()
  }
  // the function that the area, the motion and the second picture are about: the one last touched
  let sel = null
  const active = () => {
    const c = g.curves.find((q) => q.id === (g.area?.id ?? sel))
    return good(c) ? c : g.curves.find(good) || null
  }
  // what goes through the points, as a function with its ends; null while nothing does. whole: without the student's cut
  function lines(at = (k) => g.pts[k], way = g.through, whole = false) {
    const pts = g.pts.map((p, k) => (ready(p) && !(KINDS[way] && p[6]) ? at(k) : null)).filter(Boolean)
    if (pts.length < (KINDS[way] ? 1 : 2) || way === 'none') return null
    const by = KINDS[way] ? fitOf(way, pts, at) : way
    const T = by && F.cutTo(F.through(pts, by), whole ? {} : g.cut)
    return T && { ...T, pts, from: T.lo, to: T.hi }
  }
  const under = (T, from, to) => (g.through === 'join' ? F.areaUnder(T.pts, from, to) : F.integral(T.at, from, to))
  // a function, or what goes through the points ('pts'): { id, at, now, from, to, color }; null when it can't be read
  function graphOf(id, whole = false) {
    const T = id === 'pts' && lines(undefined, g.through, whole)
    if (id === 'pts') return T && { id, at: T.at, now: (lines(spot, g.through, whole) || T).at, from: T.from, to: T.to, color: 5 }
    const c = g.curves.find((q) => q.id === id)
    return good(c) && live.get(id).p >= 1 ? { id, at: live.get(id).r.at, now: live.get(id).now, from: (whole ? null : c.from) ?? -Infinity, to: (whole ? null : c.to) ?? Infinity, color: c.c } : null
  }
  const allGraphs = (whole) => [...g.curves.map((c) => c.id), 'pts'].map((id) => graphOf(id, whole)).filter(Boolean)
  // the one that lies nearest above or below a place, or null
  const graphAt = (p, whole) => allGraphs(whole).reduce((best, c) => {
    const d = p.x >= c.from && p.x <= c.to ? Math.abs(pap.Y(c.now(p.x)) - p.py) : NaN
    return d < (best?.d ?? Infinity) ? { ...c, d } : best
  }, null)
  // what an area can lie between. all: as if the points were joined; eased: as the paper draws them now
  function graphs(all = false, eased = false) {
    const T = lines(eased ? spot : undefined, all ? 'join' : g.through)
    return [...g.curves.filter(good).map((c) => ({ at: eased ? live.get(c.id).now : live.get(c.id).r.at, lo: c.from ?? -Infinity, hi: c.to ?? Infinity, name: '' })), ...(T ? [T] : [])]
  }
  // where that function is drawn; time starts at zero when zero is on the axis
  function range(c = active()) {
    const a = { ...g.axes, ...dest }
    const s = F.stepOf(a, 'x')
    let [lo, hi] = [Math.ceil(a.xmin / s - 1e-9) * s, Math.floor(a.xmax / s + 1e-9) * s]
    if (lo < 0 && hi > 0) lo = 0
    if (!(hi > lo)) [lo, hi] = [a.xmin, a.xmax]
    ;[lo, hi] = [Math.max(lo, c?.from ?? -Infinity), Math.min(hi, c?.to ?? Infinity)]
    // a function in pieces has no values outside of them
    const at = good(c) && live.get(c.id).r.at
    const there = (x, e) => Number.isFinite(at(x + e * (hi - lo) * 1e-6))
    if (at?.cuts && !there(lo, 1)) lo = at.cuts.find((x) => x > lo && x < hi && there(x, 1)) ?? lo
    if (at?.cuts && !there(hi, -1)) hi = at.cuts.findLast((x) => x > lo && x < hi && there(x, -1)) ?? hi
    return [lo, hi].map(p6)
  }

  function figure(geo = g.geo) {
    const used = new Set(g.curves.flatMap((c) => live.get(c.id)?.names || []))
    const p = Object.entries(g.par).filter(([k]) => used.has(k)).map(([k, q]) => [k, q.v, q.min, q.max])
    const ax = { ...g.axes, ...dest, ...(p.length ? { p } : {}), set: [...byHand], d: undefined }
    const uses = new Set(g.curves.flatMap((c) => (c.f.trim() ? R.needed([c.f], varNow(), g.axes.yl, ownNow(c)).map((q) => q[0]) : [])))
    const d = uses.size ? setNow().filter(([t]) => uses.has(t)) : []
    if (d.length) ax.d = d
    if (!start) ax.h = ax.w > 12 ? tall * 1.25 : tall
    if (ax.eq) Object.assign(ax, shaped(ax))
    const curves = g.curves.filter((c) => c.f.trim())
    const items = [ax, ...g.pics.map((q, k) => ({ t: 'picture', id: 'b' + (k + 1), axes: ax.id, ...q, ...(q.o === 1 ? { o: undefined } : {}) })), ...curves.map((c, k) => ({ t: 'curve', id: 'c' + (k + 1), axes: ax.id, f: c.f.trim(), from: c.from, to: c.to, off: c.off, ...(c.c === k ? {} : { c: c.c }) }))]
    const k = g.area ? curves.findIndex((c) => c.id === g.area.id) : -1
    if (k >= 0) items.push({ t: 'area', id: 's1', axes: ax.id, curve: 'c' + (k + 1), from: g.area.from, to: g.area.to })
    const t = g.tan ? curves.findIndex((c) => c.id === g.tan.id) : -1
    if (t >= 0) items.push({ t: 'tangent', id: 't1', axes: ax.id, curve: 'c' + (t + 1), x: g.tan.x })
    const pts = g.pts.filter(ready)
    const T = lines()
    const cut = T ? g.cut : {}
    if (pts.length) items.push({ t: 'data', id: 'd1', axes: ax.id, pts, join: g.through === 'join' || (g.through === 'smooth' && 'smooth'), ...cut, names: g.names, out: leaves() ? pts.flatMap((p, k) => (p[6] ? [k] : [])) : [] })
    const fitted = T && KINDS[g.through]
    if (fitted) items.push({ t: 'fit', id: 'f1', axes: ax.id, data: 'd1', ...F.fitItem(fitOf(g.through, fitPts())), ...cut, eq: g.eq, eqAt: g.eqAt, show: g.slope && g.through === 'line' })
    const on = fitted ? 'f1' : 'd1'
    if (T && g.area?.id === 'pts') items.push({ t: 'area', id: 's1', axes: ax.id, curve: on, from: g.area.from, to: g.area.to })
    if (T && g.tan?.id === 'pts') items.push({ t: 'tangent', id: 't1', axes: ax.id, curve: on, x: g.tan.x })
    if (geo?.shapes.length) {
      const at = G.placesOf(geo, { pts: g.pts, curve: (id) => live.get(id)?.r?.at })
      const here = { shapes: geo.shapes, nodes: geo.nodes.map((q, i) => (at[i] ? Object.assign([...q], { 0: p6(at[i][0]), 1: p6(at[i][1]) }) : q)) }
      const hung = G.rehang(here, { pt: (k) => (g.pts[k] && ready(g.pts[k]) ? pts.indexOf(g.pts[k]) : null), curve: (id) => (curves.some((c) => c.id === id) ? 'c' + (curves.findIndex((c) => c.id === id) + 1) : null) }, at)
      items.push({ t: 'geo', id: 'g1', axes: ax.id, ...hung })
    }
    // room for the quantity and the unit at the end of the horizontal axis
    const right = Math.min(6, 0.6 + (ax.xl.length * 8 + (ax.xu ? ax.xu.length * 6.5 + 14 : 0)) / F.UNIT)
    return F.clean({ v: 1, title: g.title, exact: g.exact, w: ax.x + ax.w + right, h: ax.y + ax.h + 1.2, items })
  }

  // the frame in the answer with the same scale on both axes: as wide or as high as before
  function shaped(a) {
    const k = (a.ymax - a.ymin) / (a.xmax - a.xmin)
    if (Math.abs(a.h / a.w / k - 1) < 0.01) return { w: a.w, h: a.h } // (it can have been stretched in the answer)
    const [w, h] = [Math.max(12, a.w), Math.max(12, start?.crop ? a.h : 0)]
    return k <= h / w ? { w, h: Math.max(w * k, 2) } : { w: Math.max(h / k, 2), h }
  }

  const root = document.createElement('div')
  root.className = nest ? 'gr-modal gr-nest' : 'fig-modal gr-modal'
  root.innerHTML = `<div class="gr-dialog" ${nest ? 'role="group" aria-label="Graph"' : 'role="dialog" aria-modal="true" aria-labelledby="gr-title"'}>
    <div class="gr-stage">
      <div class="gr-paper" tabindex="0" role="application" aria-label="The graph. The arrow keys move what is chosen, Delete removes it.">
        <div class="gr-tip" aria-hidden="true"><div></div><div class="gr-deep"><div></div></div></div>${nest ? '' : `<div class="gr-frame" hidden>${VIEW.map((k) => `<i data-fr="${k}" aria-hidden="true"></i>`).join('')}<div class="gr-framed"><span>In the answer</span><button type="button" data-gr="fit" hidden>Fit to graph</button></div></div>`}</div>
      <button type="button" class="gr-axl" data-gr="ask-x" aria-label="Horizontal axis: quantity, unit and scale"></button>
      <button type="button" class="gr-axl" data-gr="ask-y" aria-label="Vertical axis: quantity, unit and scale"></button>
      <div class="gr-dock"><p class="gr-hint" aria-live="polite"></p>
        <div class="gr-bar"><div class="gr-draw"></div><div class="gr-draw gr-pic"></div><div class="gr-tools" role="toolbar" aria-label="The graph"></div></div></div>
    </div>
    <div class="gr-more"></div>
    <div class="gr-side">
      <div class="gr-last"></div>
      <section><header><h3>Functions</h3><button type="button" class="gr-add" data-gr="curve">${ICON.plus}<span>Function</span></button></header>
        <div class="gr-fits"></div><div class="gr-curves"></div><div class="gr-known" hidden><span>In your answer</span><div class="gr-few" translate="no"></div></div><div class="gr-joins" hidden><button type="button" class="gr-copy" data-gr="join">Join into one function</button></div><div class="gr-letters"></div></section>
      ${plain ? `<section class="gr-own"><header><h3>Check a solution</h3></header>
        <div class="gr-try"><input data-own="eq" maxlength="${R.MAX_FORMULA}" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="Equation" placeholder="x^2 - 3x = 4" translate="no"><span class="gr-own-x" translate="no"></span><input data-own="at" maxlength="40" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="Your solution" translate="no"></div>
        <p class="gr-own-say" aria-live="polite"></p></section>` : ''}
      <section class="gr-dots"><header>${foldHead(nest ? 'fit' : 'points', nest ? 'Fit' : 'Points')}<button type="button" class="gr-add" data-gr="point">${ICON.plus}<span>Point</span></button></header>
        <button type="button" class="gr-copy gr-fits-now" data-gr="fits" hidden></button><div class="gr-fold"><div><div class="gr-pts"></div><button type="button" class="gr-copy gr-all" data-gr="points" hidden></button><div class="gr-through"></div></div></div></section>
      <section class="gr-found"><header><h3>Measured</h3></header><div class="gr-area"></div><div class="gr-tan"></div></section>
      <section><header>${foldHead('axes', 'Axes')}<button type="button" class="gr-add" data-gr="swap">${ICON.swap}<span>Swap axes</span></button></header>
        <div class="gr-fold"><div><div class="gr-axes">${[['x', 'Horizontal'], ['y', 'Vertical']].map(([k, name]) => `<button type="button" data-gr="ask-${k}"><span>${name}</span><b class="gr-of" data-of="${k}" translate="no"></b></button>`).join('')}</div><label class="gr-check"><input type="checkbox" data-a="exact"><span>The grader gets the exact numbers and formulas</span></label></div></div></section>
    </div>
    ${nest ? '' : `<header class="gr-head"><h2 id="gr-title">Graph</h2><span class="grow"></span>
      <button type="button" class="btn small ghost" data-gr="cancel">Cancel</button><button type="button" class="btn small primary" data-gr="done">${existing ? 'Update graph' : page ? 'To a new task' : into ? 'Place in figure' : 'Place in answer'}</button></header>`}
  </div>`
  ;(nest?.host || document.body).appendChild(root)
  if (!nest) document.documentElement.classList.add('fig-open')
  const release = nest ? () => {} : holdFull(root)
  const $ = (s) => root.querySelector(s)
  const dialog = $('.gr-dialog')
  const paper = $('.gr-paper')
  let sayTimer = 0
  const say = (t = '', bad = false) => {
    const h = $('.gr-hint')
    clearTimeout(sayTimer)
    if (t) h.textContent = t
    h.classList.toggle('bad', bad)
    h.classList.toggle('on', Boolean(t))
    // it has been read by then, and the graph under it is seen again
    if (t) sayTimer = setTimeout(() => h.classList.remove('on'), bad ? 6000 : 9000)
  }

  // ---- history: one press takes back one step. A run of typing ends at a pause, a drag of a slider when it is let go.
  // Moving the view is no step, and going back leaves the view where it is, unless its ends were typed.
  const undo = []
  const redo = []
  let step = null
  let stepAt = 0
  let same = false // within one press everything is one step
  let holding = false
  const SQUARES = ['sx', 'sy', 'kx', 'ky'] // one square of each axis, and the unit it is said in (public/graphsteps.js)
  const LOOK = [...VIEW, ...SQUARES]
  const now = (typed = false) => {
    const axes = { ...g.axes, ...dest }
    const look = Object.fromEntries(LOOK.map((k) => [k, axes[k]]))
    for (const k of LOOK) delete axes[k]
    return { s: JSON.stringify({ ...g, axes }), look, typed, set: [...byHand] }
  }
  const note = (what = null) => {
    const at = performance.now()
    const goesOn = same || (what && what === step && (holding || at - stepAt < PAUSE))
    stepAt = at
    if (!same) step = what
    if (goesOn) return
    same = true
    queueMicrotask(() => (same = false))
    if ([HINT, HINT_TOUCH].includes($('.gr-hint').textContent)) say()
    undo.push({ ...now(LOOK.includes(what) || /^[xy]u$/.test(what)), still: /^[xy]u$/.test(what) })
    if (undo.length > 200) undo.shift()
    redo.length = 0
    if (offer) lastPanel((offer = null))
    keepSoon()
    bar()
  }
  root.addEventListener('pointerdown', (e) => {
    holding = true
    // the row that is written in folds only after the press, or what stands under it moves away from the pointer
    const row = document.activeElement?.closest?.('.gr-curve')
    if (!row || !e.target.closest('.gr-side')) return
    row.classList.add('held')
    const free = () => setTimeout(() => row.classList.remove('held'), 60)
    for (const end of ['pointerup', 'pointercancel']) window.addEventListener(end, free, { once: true })
  }, true)
  for (const end of ['pointerup', 'pointercancel']) root.addEventListener(end, () => (holding = false), true)
  root.addEventListener('focusout', () => (step = null))
  // the graph is kept a moment after each change
  const kept = nest ? null : draft()
  const last = plain && measured(kept?.fig) ? null : kept
  const began = existing ? F.toJson(start) : ''
  let offer = last && (existing ? last.from === began : true) && F.toJson(last.fig) !== began ? last.fig : null
  let keepTimer = 0
  const keepSoon = () => {
    clearTimeout(keepTimer)
    keepTimer = setTimeout(keepNow, 400)
  }
  function keepNow() {
    clearTimeout(keepTimer)
    keepTimer = 0
    if (nest) return nest.changed()
    const fig = undo.length ? figure() : null
    if (fig && (g.curves.some((c) => c.f.trim()) || g.pts.some(ready) || g.geo?.shapes.length || g.pics.length)) keepDraft(began, fig)
  }
  // what never reached the answer is offered until something new is drawn
  function lastPanel() {
    $('.gr-last').innerHTML = offer ? `${existing ? '<span>Your last changes did not reach the answer.</span>' : ''}<button type="button" class="gr-add" data-gr="last">${ICON.undo}<span>${existing ? 'Bring them back' : 'Your last graph'}</span></button>` : ''
  }
  const go = (from, to) => {
    // (a step that changed nothing in the end is passed over)
    while (from.length && !from.at(-1).typed && !from.at(-1).f && from.at(-1).s === now().s) from.pop()
    if (!from.length) return bar()
    const row = document.activeElement?.closest('.gr-curve')?.dataset.k
    const was = from.pop()
    if (was.f) nest.changed()
    to.push({ ...now(was.typed), still: was.still, ...(was.f && columnsNow()) })
    const { look } = now()
    halt()
    const eq = g.axes.eq
    g = JSON.parse(was.s)
    Object.assign(g.axes, look)
    if (was.typed || g.axes.eq !== eq) {
      if (was.typed) hold(was.set)
      for (const k of SQUARES) g.axes[k] = was.look[k]
      if (was.still) Object.assign(g.axes, Object.fromEntries(VIEW.map((k) => [k, was.look[k]])))
      else if (VIEW.some((k) => was.look[k] !== look[k])) glide(Object.fromEntries(VIEW.map((k) => [k, was.look[k]])))
    }
    if (was.f) {
      Object.assign(g.axes, was.names)
      sync({ morph: false })
      nest.table.use(was.f)
      hold(was.set)
      for (const k of SQUARES) g.axes[k] = was.look[k]
      glide(was.look)
    }
    for (const k of SQUARES) if (g.axes[k] === undefined) delete g.axes[k]
    step = null
    chosen = -1
    time = null
    playing = false
    askTurn(null)
    sync()
    pen.reset()
    pics.reset()
    panel()
    keepSoon()
    if (row != null) focusCurve(Math.min(row, g.curves.length - 1))
    draw()
  }
  function bringBack() {
    const fig = offer
    note()
    halt()
    g = read(fig)
    if (!g.curves.length) g.curves.push(newCurve())
    sync()
    pen.reset()
    pics.reset()
    panel()
    draw()
    paper.focus()
  }

  // ---- the paper
  let chosen = -1 // the point that was clicked last
  let over = -1 // the point under the pointer
  let ghost = null // where a click would set one
  let near = null // the curve under the pointer: { c, x }
  let drag = null
  let pop = null
  let shade = 0 // what the answer leaves out, shown while its button is pointed at
  let frame = null // the ends the axes will have in the answer
  let throughIn = 1
  let namesIn = 1
  let areaIn = 1
  let tanIn = 1
  let tall = g.axes.h
  const small = () => dialog.clientWidth <= 760
  const room = (W) => (small() ? [104, 26, 150, 46] : [74, 56, 186, Math.min(W * 0.45, (parseFloat($('.gr-side').style.getPropertyValue('--gr-w')) || $('.gr-side').offsetWidth) + 14 + 52)])
  // the panels' room, and with the same scale on both axes (eqIn: how much of it, while it comes) what is left over
  let eqIn = 1
  function inset(W, H) {
    const [t, r, b, l] = room(W)
    if (!g.axes.eq || !W || !H) return [t, r, b, l]
    const [w, h] = [Math.max(60, W - l - r), Math.max(60, H - t - b)]
    const [dx, dy] = [g.axes.xmax - g.axes.xmin, g.axes.ymax - g.axes.ymin]
    const u = Math.min(w / dx, h / dy)
    const [px, py] = [((w - u * dx) / 2) * eqIn, ((h - u * dy) / 2) * eqIn]
    return [t + py, r + px, b + py, l + px]
  }

  // ---- what jumps from square to square glides there on the screen: what is left of the way, by its name
  const slips = new Map()
  const slip = (key) => slips.get(key) || null
  function slide(key, from, to) {
    if (still()) return
    const was = slips.get(key) || [0, 0]
    slips.set(key, [from[0] + was[0] - to[0], from[1] + was[1] - to[1]])
  }
  function ease(dt) {
    if (!slips.size) return false
    const k = Math.exp(-dt / 38)
    const [ux, uy] = [Math.abs(pap.X(1) - pap.X(0)), Math.abs(pap.Y(1) - pap.Y(0))]
    for (const [key, [x, y]] of slips) {
      if (Math.hypot(x * ux, y * uy) * k < 0.3) slips.delete(key)
      else slips.set(key, [x * k, y * k])
    }
    pap.touch()
    return slips.size > 0
  }
  const spot = (k) => {
    const [p, s] = [g.pts[k], slip('p' + k)]
    return s ? [p[0] + s[0], p[1] + s[1]] : [p[0], p[1]]
  }

  const drawn = (c) => {
    const { now, r, p, err } = live.get(c.id)
    // (a graph that is pulled glides from square to square)
    const s = slip('c' + c.id)
    const at = s ? (x) => now(x - s[0]) + s[1] : now
    return { id: c.id, now: at, vertical: r?.vertical ?? null, turn: r?.turn, plane: r?.plane, name: r?.name, p, dim: Boolean(err) && !held(c.id), color: c.c, from: c.from, to: c.to }
  }
  // the area as it is now: up to the moment that plays
  function areaNow() {
    const c = g.area && g.curves.find((q) => q.id === g.area.id)
    const T = g.area?.id === 'pts' ? lines(spot) : null
    if (g.area?.id === 'pts' && !T) return null
    if (!T && (!good(c) || live.get(c.id).p < 1)) return null
    const span = T || c
    const [from, to] = [Math.max(g.area.from + (slip('e0')?.[0] || 0), span.from ?? -Infinity), Math.min(g.area.to + (slip('e1')?.[0] || 0), span.to ?? Infinity)]
    if (!(to > from)) return null
    const till = time != null && !T ? clamp(time, from, to) : from + (to - from) * areaIn
    const v = till > from ? (T ? under(T, from, till) : F.integral(live.get(c.id).now, from, till)) : 0
    return { c: T ? { now: T.at, color: 5 } : drawn(c), from, to, till, value: v, text: Number.isFinite(v) ? F.tickText(Number(v.toPrecision(3))) : '', unit: F.areaUnit(g.axes), held: drag?.kind === 'end' ? drag.k : null }
  }
  // the tangent as it is now: while the time runs it goes along
  function tanNow() {
    const c = g.tan && graphOf(g.tan.id)
    if (!c) return null
    const at = c.now
    const x = time != null && c.id === active()?.id ? time : clamp(g.tan.x + (slip('tan')?.[0] || 0), c.from, c.to)
    if (x < c.from || x > c.to) return null
    const y = at(x)
    const k = F.slopeAt(at, x, g.axes)
    if (k == null || !Number.isFinite(y)) return null
    const n = F.tickText(Number(F.near0(k, g.axes).toPrecision(3)))
    const unit = F.slopeUnit(g.axes)
    return { x, y, k, at, color: c.color, text: [unit ? n : `k = ${n}`, unit], grow: tanIn, held: drag?.kind === 'tan' }
  }
  // the zeros, turning points and crossings of the function in hand: the one under the pointer, or last written in
  let found = { of: '', view: '', list: [] }
  function marksNow() {
    const c = g.curves.find((q) => q.id === near?.id) || g.curves.find((q) => q.id === sel)
    const L = c && live.get(c.id)
    if (!good(c) || L.p < 1 || L.m < 1 || time != null) return []
    const of = JSON.stringify([c.id, g.curves.map((q) => [live.get(q.id)?.key, q.off, q.from, q.to])])
    const seen = VIEW.map((k) => g.axes[k]).join()
    // while the view moves, what was found moves along
    if (of === found.of && (seen === found.view || dest || drag)) return found.list
    const [lo, hi] = [Math.max(pap.x(0), c.from ?? -Infinity), Math.min(pap.x(pap.W), c.to ?? Infinity)]
    const list = marksOf(L.r.at, lo, hi)
    for (const q of g.curves) if (q !== c && good(q)) list.push(...meetings(L.r.at, live.get(q.id).r.at, Math.max(lo, q.from ?? -Infinity), Math.min(hi, q.to ?? Infinity)))
    found = { of, view: seen, list: list.length > 30 ? [] : list }
    return found.list
  }
  const markAt = (p, reach = 11) => {
    let [best, bd] = [null, reach]
    for (const m of marksNow()) {
      const d = Math.hypot(pap.X(m.x) - p.px, pap.Y(m.y) - p.py)
      if (d < bd) (bd = d), (best = m)
    }
    return best
  }
  let stepping = false // Shift is held
  let hovered = null // where the pointer was last
  function shiftNow(on) {
    if (on === stepping) return
    stepping = on
    if (!drag && hovered) (near = on || over < 0 ? nearest(hovered) : null), draw()
  }
  function traced() {
    const c = time != null ? graphOf(active()?.id) : near && graphOf(near.id)
    if (!c || ['pt', 'tan', 'cut'].includes(drag?.kind)) return null
    const m = time == null && near.mark
    // (from step to step it glides, and what is read is the step already)
    const is = time ?? (m ? m.x : near.x)
    const x = is + (time == null && stepping ? slip('read')?.[0] || 0 : 0)
    const f = c.now
    const y = m ? m.y : f(x)
    return Number.isFinite(y) && Number.isFinite(f(is)) ? { x, y, is: [is, m ? m.y : f(is)], k: F.slopeAt(f, is, g.axes), color: c.color, mark: m || null, id: c.id } : null
  }
  // ---- where a graph begins and ends. A function or a fit goes on for ever until the student cuts it: its ends are
  // then the last places in sight, and one that is pulled off the paper is gone again
  // (a graph often begins right where the axes do, so what counts as in sight goes on a little past them)
  const inSight = () => ({ l: pap.box.l - 32, r: pap.box.r + 32, t: pap.box.t - 24, b: pap.box.b + 24 })
  const endsOf = (c) => {
    const { l, r, t, b } = inSight()
    const [lo, hi] = [Math.max(c.from, pap.x(l)), Math.min(c.to, pap.x(r))]
    const seen = (x) => pap.Y(c.now(x)) >= t - 1 && pap.Y(c.now(x)) <= b + 1
    const out = []
    for (const k of [0, 1]) {
      for (let i = 0; i <= 240 && hi > lo; i++) {
        const x = k ? hi - ((hi - lo) * i) / 240 : lo + ((hi - lo) * i) / 240
        if (!seen(x)) continue
        out.push({ id: c.id, k, x, y: c.now(x), color: c.id === 'pts' ? null : c.color, own: !i && x === (k ? c.to : c.from) })
        break
      }
    }
    return out
  }
  const cutOf = (id) => (id === 'pts' ? g.cut : g.curves.find((c) => c.id === id))
  const isCut = (e) => e.own && cutOf(e.id)?.[e.k ? 'to' : 'from'] != null
  // with Cut in hand every end can be taken; else one that was cut, while the pointer is on it
  let overEnd = null
  const endsNow = () => {
    if (drag?.kind !== 'cut' && pen.tool !== 'cut' && !overEnd) return []
    const same = (e, q) => q && e.id === q.id && e.k === q.k
    return allGraphs().flatMap(endsOf).map((e) => ({ ...e, held: same(e, drag?.kind === 'cut' ? drag : overEnd) })).filter((e) => pen.tool === 'cut' || e.held)
  }
  const endAt = (p, reach) => {
    let [best, bd] = [null, reach]
    for (const e of allGraphs().flatMap(endsOf)) {
      if (pen.tool !== 'cut' && !isCut(e)) continue
      const d = Math.hypot(pap.X(e.x) - p.px, pap.Y(e.y) - p.py)
      if (d < bd) (bd = d), (best = { kind: 'cut', id: e.id, k: e.k })
    }
    return best
  }
  // the places an end settles on: zeros, turning points, crossings and the measured points
  function catches(id) {
    const c = graphOf(id, true)
    if (!c) return []
    const [lo, hi] = [Math.max(pap.x(0), c.from), Math.min(pap.x(pap.W), c.to)]
    const list = marksOf(c.at, lo, hi)
    for (const q of allGraphs(true)) if (q.id !== id) list.push(...meetings(c.at, q.at, Math.max(lo, q.from), Math.min(hi, q.to)))
    if (!plain) for (const o of catchers()) if (o.v > lo && o.v < hi) list.push({ x: o.v })
    return [...list.map((m) => tidy(m.x, 'x')), ...g.pts.filter(ready).map((q) => q[0])]
  }
  function pullEnd(p, free) {
    const of = cutOf(drag.id)
    const whole = graphOf(drag.id, true)
    if (!of || !whole) return
    const name = drag.k ? 'to' : 'from'
    drag.catches ??= catches(drag.id)
    const near = drag.catches.reduce((b, x) => (Math.abs(pap.X(x) - p.px) < Math.abs(pap.X(b) - p.px) ? x : b), Infinity)
    const x = free ? Number(p.x.toPrecision(4)) : Math.abs(pap.X(near) - p.px) < 9 ? near : p6(Math.round(p.x / minor('x')) * minor('x')) + 0
    const off = drag.k ? p.px > inSight().r - 3 || x >= whole.to : p.px < inSight().l + 3 || x <= whole.from
    const other = of[drag.k ? 'from' : 'to']
    if (!off && other != null && (drag.k ? x <= other : x >= other)) return
    of[name] = off ? null : x
    cutValues()
    areaValues()
    tanValues()
  }
  // Cut pressed on a graph: the nearer end comes there
  function cutAt(p) {
    const c = graphAt(p, true)
    if (!c || c.d > 60) return say(allGraphs().length ? 'Press on a graph, or pull one of its ends.' : 'Write a function first, or set points and what goes through them.', true)
    const ends = endsOf(graphOf(c.id) || c)
    if (!ends.length) return
    const e = ends.reduce((a, b) => (Math.abs(pap.X(b.x) - p.px) < Math.abs(pap.X(a.x) - p.px) ? b : a))
    note()
    return { kind: 'cut', id: c.id, k: e.k, fresh: true }
  }
  // where the task's window lies on the paper
  const cardBox = () => {
    const card = document.querySelector('.task-pin:not(.hidden)')
    if (!card) return null
    const [q, r] = [paper.getBoundingClientRect(), card.getBoundingClientRect()]
    return [r.left - q.left, r.top - q.top, r.right - q.left, r.bottom - q.top]
  }
  // the label of the fit: what it is made of, or null. The letters that mean something on this graph are not used in it
  const axesNow = () => ({ ...g.axes, p: [...new Set(g.curves.flatMap((c) => live.get(c.id)?.names || []))].map((k) => [k]) })
  const nearNow = (fit) => nearness(fit.k, fitPts(), atOf(fit), fit.pin || fit.fix)
  const labelNow = () => {
    const fit = g.eq && lines() && KINDS[g.through] && fitOf(g.through, fitPts())
    return fit ? { fit, near: nearNow(fit), axes: axesNow(), says: g.eq, at: g.eqAt, on: drag ? drag.kind === 'label' : overLabel } : null
  }
  let overLabel = false
  const pap = new Paper(paper, {
    inset,
    axes: () => g.axes,
    scene: () => ({
      axes: g.axes, curves: visible().map(drawn), pts: g.pts, names: g.names ? namesIn : 0, bare: g.names === 'only', chosen, over, pop, ghost: drag ? null : ghost, caught: drag?.kind === 'pt' && drag.caught ? g.pts[drag.k] : !drag && ghost?.[3] ? ghost : null, through: g.through, throughIn,
      leaves: leaves(), label: labelNow(), cover: g.eq ? cardBox() : null, line: lines(spot), ends: endsNow(), area: areaNow(), tangent: tanNow(), marks: { list: marksNow(), on: near?.mark, alpha: 1 - shade }, trace: traced(), shade, frame, framed: frameShown(), move: (dt) => [move(dt), ease(dt)].some(Boolean), at: spot,
      geo: g.geo || pen.shows ? pen.scene() : null, held: pen.holds, pics: g.pics.length ? pics.scene(slip('pic')) : null,
    }),
    after: painted,
  })
  const pen = drawing({
    tween, geo: () => g.geo, set: (geo) => (g.geo = geo), axes: () => g.axes, pap, slide, slip, minor: (axis) => minor(axis),
    pts: () => g.pts, eased: () => g.pts.map((p, k) => (ready(p) ? spot(k) : p)),
    curves: () => g.curves.filter(good).map((c) => ({ id: c.id, now: live.get(c.id).now, from: c.from, to: c.to })),
    plain, markAt: (p) => markAt(p), marks: () => marksNow(), crossing: (p) => crossing(p), note, draw: () => draw(), say, bar: () => bar(), focus: () => paper.focus({ preventScroll: true }),
    panel: $('.gr-draw:not(.gr-pic)'), picture: () => pics.choose(), stage: $('.gr-stage'), square: () => square(true), fits: (geo) => F.fits(figure(geo)),
    graphs, canJoin: () => g.through === 'none' && g.pts.filter(ready).length > 1, join, span: areaFrom,
    chosen: () => (ready(g.pts[chosen] || []) ? chosen : -1), choose: (k) => ((chosen = k), markRow()),
    takePoints, movePoints, formulas, moveCurves, paintCurves, twinCurves, curveAt: (p) => curveUnder(p)?.id ?? null, curveInk: (id) => g.curves.find((q) => q.id === id)?.c ?? null, wholes: () => allGraphs(), dropGraphs, turn: askTurn, takeBack: () => (go(undo, redo), redo.pop(), bar()),
    room: (n) => g.pts.filter(ready).length + n <= MAX_POINTS || (say(`A graph holds at most ${MAX_POINTS} points.`, true), false),
    addPoints: (list) => {
      note()
      g.pts = g.pts.filter((q) => ready(q) || q[2])
      const at = g.pts.length
      g.pts.push(...list.map(([x, y]) => [x, y, '']))
      pointsPanel()
      return list.map((_, k) => at + k)
    },
  })
  const pics = pictures({
    root, stage: paper, panel: $('.gr-pic'), pap, known, list: () => g.pics, note: (what) => note(what), say: (...a) => say(...a), draw: () => draw(), step: (axis) => minor(axis),
    full: () => !F.fits(figure()), takeBack: () => (go(undo, redo), redo.pop(), bar()), focus: () => paper.focus({ preventScroll: true }), gone: () => !root.isConnected || root.classList.contains('closing'),
    taken: () => (pen.tool === 'move' || pen.pick('move'), pen.letGo(), (chosen = -1), markRow()),
  })
  // the panel and the dock make room by gliding when something in them comes, grows or goes
  for (const box of [$('.gr-side'), ...root.querySelectorAll('.gr-side > section')]) follow(box, { quiet: 600 })
  follow($('.gr-curves'), { quiet: 600, key: (el) => g.curves[el.dataset.k]?.id ?? el })
  for (const box of [$('.gr-dock'), $('.gr-bar')]) follow(box, { quiet: 600, end: true })
  const more = new More($('.gr-more'), pap, () => {
    const c = active()
    const a = g.axes
    const kind = second()
    const L = c && live.get(c.id)
    const place = (t) => (kind === 'speed' ? F.integral(L.now, range(c)[0], t, 120) : L.now(t))
    place.summed = kind === 'speed'
    place.letter = kind === 'speed' ? (a.yl === 's' ? 'x' : 's') : a.yl
    place.unit = kind === 'speed' ? F.areaUnit(a) : a.yu
    return {
      kind: kind === 'plane' ? 'plane' : 'motion', curve: c && drawn(c), plain: kind === 'plane' && c ? L.r.plain() : null, at: time ?? (near && c && near.id === c.id ? near.x : null), range: range(c), axes: a, place,
      speed: (t) => (kind === 'speed' ? L.now(t) : (L.now(t + 1e-4) - L.now(t - 1e-4)) / 2e-4),
    }
  })
  const draw = () => {
    pap.touch()
    more.touch()
  }
  // which second picture fits these axes: speed or place against time, the plane for pure numbers, or none
  function second() {
    const { xl, xu = '', yl, yu = '' } = g.axes
    if (xl === 't') {
      if (/^(m|km|cm)\/(s|h)$/.test(yu) || (/^v/.test(yl) && !yu)) return 'speed'
      if (/^(m|km|cm|mm)$/.test(yu) || (/^[sxyh]$/.test(yl) && !yu)) return 'place'
    }
    return xu || yu || plain ? null : 'plane'
  }
  // after each drawing: what stands on the paper as elements, and the numbers of the view for whoever reads the page
  let tipHtml = ''
  let moreHtml = ''
  // what Shift adds under the reading: the step, the measured value there and how far it is from the graph
  function readMore(at, fine, q) {
    const [x, y] = at.is
    const u = g.axes.yu
    const out = [`<span class="gr-sl"><span>step</span> ${mathHtml(F.tickOn(g.axes, 'x', stepNow()))}${g.axes.xu ? `<span class="gr-u">${esc(raised(g.axes.xu))}</span>` : ''}</span>`]
    const pts = at.id === 'pts' ? fitPts() : g.pts.filter(ready)
    const there = pts.find((p) => Math.abs(p[0] - x) < 1e-9 * Math.max(1, Math.abs(x)))
    if (there) {
      const off = there[1] - y
      const value = (v) => `${mathHtml(v)}${u ? `<span class="gr-u">${esc(raised(u))}</span>` : ''}`
      out.push(`<span class="gr-sl"><span>measured</span> ${value(fine(there[1], 1))}</span>`, `<span class="gr-sl"><span>difference</span> ${value((off > 0 ? '+' : '') + fine(off, 1))}</span>`)
    } else if (at.id === 'pts' && pts.length > 1) {
      const xs = pts.map((p) => p[0])
      out.push(`<span class="gr-sl"><span>${x < Math.min(...xs) || x > Math.max(...xs) ? 'outside the points' : 'between the points'}</span></span>`)
    }
    return out.join('')
  }
  // the slope in short: Δv/Δt of a straight line, v′ of anything else, and the name of the function where it has one
  function slopeTex(at) {
    const f = graphOf(at.id)?.now
    const { xmin, xmax } = g.axes
    const all = f ? [0.1, 0.35, 0.6, 0.85].map((t) => F.slopeAt(f, xmin + (xmax - xmin) * t, g.axes)) : [null]
    const line = all.every((k) => k != null && Math.abs(k - at.k) <= 1e-4 * (Math.abs(at.k) + (g.axes.ymax - g.axes.ymin) / (xmax - xmin)))
    const own = String(live.get(at.id)?.r?.name || '').replace(/'$/, '')
    const y = R.paramTex(own || g.axes.yl || 'y')
    return line ? `\\Delta ${y}/\\Delta ${R.paramTex(g.axes.xl || 'x')}` : `${y}'`
  }
  // as many decimals as can be told apart on the screen
  const placesOn = (axis) => clamp(Math.ceil(-Math.log10(Math.abs(axis ? pap.y(1) - pap.y(0) : pap.x(1) - pap.x(0)))), 2, 9)
  const fineAt = (v, axis) => Number(v.toFixed(placesOn(axis))) + 0
  function painted() {
    sightSoon()
    const pick = offering()
    if (pick) ghosted.show(pick.box, pick)
    else ghosted.hide()
    const [ax, ay] = pap.cross
    const { l, r, t, b } = pap.box
    const place = (el, tex, u, x, y) => {
      const html = mathHtml(R.paramTex(tex || '')) + (u ? `<span class="gr-u" translate="no">(${esc(raised(u))})</span>` : '')
      if (el.h !== html) (el.h = html), (el.innerHTML = html), root.querySelectorAll(`[data-of="${el.dataset.gr.at(-1)}"]`).forEach((b) => (b.innerHTML = html))
      el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`
    }
    const [bx, by] = root.querySelectorAll('.gr-axl')
    place(bx, g.axes.xl, g.axes.xu, pap.W - bx.offsetWidth - 6, clamp(ay - 40, 60, pap.H - 90))
    place(by, g.axes.yl, g.axes.yu, clamp(ax + 8, 4, pap.W - by.offsetWidth - (small() ? 6 : 230)), small() ? 56 : 6)
    const tip = $('.gr-tip')
    const end = drag?.kind === 'cut' && allGraphs().flatMap(endsOf).find((e) => e.id === drag.id && e.k === drag.k)
    // on a measured point: its own numbers
    const dot = (!drag || drag.kind === 'pick') && !stepping && g.pts[over]
    const at = end ? { ...end, k: null } : dot && ready(dot) ? { x: dot[0], y: dot[1], k: null } : traced()
    tip.classList.toggle('on', Boolean(at))
    if (at) {
      const per = F.slopeUnit(g.axes)
      const q = (tex, u, axis) => `<span${pick?.axis === axis ? ' class="pick"' : ''}>${mathHtml(tex)}${u ? `<span class="gr-u">${esc(raised(u))}</span>` : ''}</span>`
      const [vx, vy] = at.is || [at.x, at.y]
      const fine = (v, axis) => digits(v, placesOn(axis))
      const html = q(`${R.paramTex(g.axes.xl)} = ${fine(vx, 0)}`, g.axes.xu, 0) + q(`${R.paramTex(g.axes.yl)} = ${fine(vy, 1)}`, g.axes.yu, 1) + (at.mark ? `<span class="gr-sl">${MARK_NAMES[at.mark.kind]}</span>` : at.k == null || plain ? '' : `<span class="gr-sl">${mathHtml(`${slopeTex(at)} = ${F.tickText(Number(F.near0(at.k, g.axes).toPrecision(3)))}`)}${per ? `<span class="gr-u">${esc(per)}</span>` : ''}</span>`)
      if (html !== tipHtml) tip.firstElementChild.innerHTML = tipHtml = html
      const deeper = stepping && at.id ? readMore(at, fine, q) : ''
      if (deeper && deeper !== moreHtml) tip.lastElementChild.firstElementChild.innerHTML = moreHtml = deeper
      tip.classList.toggle('deep', Boolean(deeper))
      const [px, py, w] = [pap.X(at.x), pap.Y(at.y), tip.offsetWidth]
      let x = px + 18
      if (x + w > pap.W - 10) x = px - w - 18
      const y = py + (tip.classList.contains('deep') ? 92 : 62) > b ? py - (tip.classList.contains('deep') ? 88 : 56) : py + 20
      tip.style.transform = `translate(${Math.round(Math.max(small() ? 8 : l - 30, x))}px, ${Math.round(clamp(y, 56, pap.H - 60))}px)`
    }
    // a new graph gets the shape of its frame, from before the second picture opened
    if (!root.querySelector('.gr-dialog.two')) tall = clamp(Math.round((24 * (b - t)) / (r - l)) / 2, 6, 9)
    paper.dataset.label = pap.card ? pap.card.map(Math.round).join(' ') : ''
    paper.dataset.view = VIEW.map((k) => p6(g.axes[k])).join(' ')
    paper.dataset.frame = [l, r, t, b].map(Math.round).join(' ')
    paper.dataset.curves = visible().filter((c) => live.get(c.id).p >= 1 && !live.get(c.id).err).length
    paper.dataset.rest = !dest && !playing && !drag ? '1' : ''
    if (!nest) placeFrame()
  }
  // the pointer in the axes' own numbers
  const where = (ev) => {
    const q = paper.getBoundingClientRect()
    const [px, py] = [ev.clientX - q.left, ev.clientY - q.top]
    return { px, py, x: pap.x(px), y: pap.y(py) }
  }
  const minor = (axis) => {
    const s = F.stepOf(g.axes, axis)
    return s / F.minorOf(g.axes, axis, s)
  }
  // what lies under the pointer: an end of the area, a point, the numbers of an axis, or the paper
  // with a tool in hand the paper is the tool's. Point also takes hold of the points there are, Area of the ends of one,
  // Tangent of its own
  const handOn = (p, touch) => {
    const what = lies(p, touch)
    // Point sets one wherever it is pressed, also on the end of a graph and on the numbers of an axis
    if (pen.tool === 'dot' && what.kind !== 'pt') return { kind: 'pan' }
    if (what.kind === 'label') return pen.tool === 'move' ? what : { kind: 'pen' }
    return ['move', 'dot'].includes(pen.tool) || { area: 'end', tan: 'tan', cut: 'cut' }[pen.tool] === what.kind ? what : { kind: 'pen' }
  }
  const lies = (p, touch = false) => {
    const [ax, ay] = pap.cross
    const reach = touch ? 22 : 13
    if (pen.tool === 'cut') return endAt(p, reach + 3) || { kind: 'pan' }
    const A = areaNow()
    if (A) for (const k of [0, 1]) if (Math.hypot(pap.X([A.from, A.to][k]) - p.px, ay - p.py) < reach) return { kind: 'end', k }
    const T = tanNow()
    if (T && Math.hypot(pap.X(T.x) - p.px, pap.Y(T.y) - p.py) < reach) return { kind: 'tan' }
    let best = -1
    let bd = reach
    g.pts.forEach((q, k) => {
      const d = ready(q) ? Math.hypot(pap.X(q[0]) - p.px, pap.Y(q[1]) - p.py) : Infinity
      if (d < bd) (bd = d), (best = k)
    })
    if (best >= 0) return { kind: 'pt', k: best }
    const e = endAt(p, reach)
    if (e) return e
    const c = pap.card
    if (c && pen.tool === 'move' && p.px > c[0] && p.px < c[2] && p.py > c[1] && p.py < c[3]) return { kind: 'label', off: [(c[0] + c[2]) / 2 - p.px, (c[1] + c[3]) / 2 - p.py] }
    if (p.py > ay + 5 && p.py < ay + 27 && Math.abs(p.px - pap.X(0)) > 20) return { kind: 'x' }
    if (p.px < ax - 5 && p.px > ax - 34 && Math.abs(p.py - pap.Y(0)) > 20) return { kind: 'y' }
    return { kind: 'pan' }
  }
  // a place that was worked out, to a thousandth of what a small square is about
  const tidy = (v, axis) => p6(Number(v.toFixed(clamp(2 - Math.floor(Math.log10(minor(axis))), 0, 12)))) + 0
  // Select on a function: the graph is pulled, and its formula follows
  const curveUnder = (p, reach = 8) => {
    let [best, bd] = [null, reach]
    for (const c of allGraphs()) {
      if (c.id === 'pts' || p.x < c.from || p.x > c.to) continue
      const [y0, y1, y] = [pap.Y(c.now(pap.x(p.px - 1))), pap.Y(c.now(pap.x(p.px + 1))), pap.Y(c.now(p.x))]
      const d = Math.abs(y - p.py) / Math.hypot(1, Number.isFinite(y1 - y0) ? (y1 - y0) / 2 : 0)
      if (d < bd) (bd = d), (best = { kind: 'fn', id: c.id })
    }
    return best
  }
  // the functions of a group, before they are carried and where they are taken
  function formulas(ids) {
    return new Map(g.curves.filter((c) => ids?.has(c.id)).map((c) => [c.id, { f: c.f, from: c.from, to: c.to, by: [0, 0] }]))
  }
  function moveCurves(olds, h, up) {
    for (const [id, old] of olds) moveCurve(id, old, h, up)
  }
  function pullCurve(p, free) {
    const c = g.curves.find((q) => q.id === drag.id)
    drag.old ??= formulas(new Set([c.id])).get(c.id)
    const by = (axis) => {
      const v = p[axis] - drag.p[axis]
      return p6(free ? Number(v.toPrecision(3)) : Math.round(v / minor(axis)) * minor(axis)) + 0
    }
    moveCurve(c.id, drag.old, by('x'), by('y'))
  }
  function moveCurve(id, old, h, up) {
    const k = g.curves.findIndex((c) => c.id === id)
    const c = g.curves[k]
    const was = old.by
    if (!c || (h === was[0] && up === was[1])) return
    const f = R.carried(old.f, varNow(), g.axes.yl, values(), h, up, ownNow())
    if (f == null) return say('This graph can’t be moved by hand. Change its formula on the left.', true)
    old.by = [h, up]
    sel = c.id
    c.f = f
    for (const e of ['from', 'to']) if (old[e] != null) c[e] = p6(old[e] + h)
    carrying = true
    fields[k]?.latex(f)
    if (fields[k]) c.f = trimTex(fields[k].latex())
    carrying = false
    const row = root.querySelectorAll('.gr-curve')[k]
    row.querySelector('.gr-f').value = c.f
    if (fields[k]) fitField(row.querySelector('.gr-mf'))
    sync({ morph: false })
    slide('c' + c.id, was, [h, up])
    readings()
    cutValues()
    areaValues()
    tanValues()
  }
  // what a point can be caught on: functions, the fit, upright lines, functions of the other axis, what was drawn, the axes.
  // A point in the hand is not caught by what hangs on it
  function catchers() {
    const own = drag?.kind === 'pt'
    const list = allGraphs().filter((c) => c.id !== 'pts' || !own).map((c) => ({ id: c.id, f: c.now, lo: c.from, hi: c.to }))
    for (const c of g.curves) {
      const L = !c.off && live.get(c.id)
      if (!L?.r || L.err || good(c)) continue
      if (Number.isFinite(L.r.vertical)) list.push({ v: L.r.vertical })
      else if (L.r.turn) list.push({ turn: L.r.turn })
      else if (L.r.plane?.rels) for (const q of L.r.plane.rels) if (q.eq || L.r.plane.area) list.push({ rel: q.f })
    }
    const at = g.geo ? pen.placesNow() : []
    for (const s of g.geo?.shapes || []) {
      const form = !(own && s.n.some((n) => g.geo.nodes[n]?.[3])) && G.formAt(s, at)
      if (form) list.push({ form })
    }
    return list
  }
  // the crossing beside a place, before everything else: { x, y, id: the function it stays on }
  function crossing(p) {
    if (plain) return null
    const m = crossAt([...catchers(), ...ZEROS], p, pap)
    return m && { x: tidy(m.x, 'x') + 0, y: tidy(m.y, 'y') + 0, id: m.of.find((o) => o.id && o.id !== 'pts')?.id }
  }
  // the place on an upright line or a function of the other axis: [x, y], or null
  function besideLine(p) {
    let [best, bd] = [null, 11]
    const y = p6(Math.round(p.y / minor('y')) * minor('y')) + 0
    for (const o of catchers()) {
      const x = o.v ?? o.turn?.(y)
      const d = Number.isFinite(x) ? Math.abs(pap.X(x) - p.px) : Infinity
      if (d < bd) (bd = d), (best = [p6(x), y])
      if (!o.rel) continue
      // over or under the place, at a whole x; where it is upright, beside it at a whole y
      const at = [p6(Math.round(p.x / minor('x')) * minor('x')) + 0, y]
      for (const k of [1, 0]) {
        const f = k ? (v) => o.rel(at[0], pap.y(p.py + v)) : (v) => o.rel(pap.x(p.px + v), at[1])
        for (const far of [-11, 11]) {
          let [l, r] = [0, far]
          if (!(f(l) * f(r) <= 0)) continue
          for (let i = 0; i < 40; i++) f((l + r) / 2) * f(l) > 0 ? (l = (l + r) / 2) : (r = (l + r) / 2)
          if (Math.abs(l) < bd) (bd = Math.abs(l)), (best = k ? [at[0], p6(pap.y(p.py + l))] : [p6(pap.x(p.px + l)), at[1]])
        }
      }
    }
    return best
  }
  // where a click sets its point: a crossing, a mark of the function in hand, else the nearest small square, or the curve above or
  // below it
  const settle = (p, free) => {
    if (free) return [Number(p.x.toPrecision(3)), Number(p.y.toPrecision(3))]
    const cross = crossing(p)
    if (cross) return [cross.x, cross.y, cross.id, true]
    const m = markAt(p)
    if (m) return [tidy(m.x, 'x'), tidy(m.y, 'y'), g.curves.find((c) => good(c) && Math.abs(pap.Y(live.get(c.id).now(m.x)) - pap.Y(m.y)) < 1)?.id]
    const e = allGraphs().filter((c) => c.id !== 'pts').flatMap(endsOf).find((e) => e.own && Math.hypot(pap.X(e.x) - p.px, pap.Y(e.y) - p.py) < 13)
    if (e) return [p6(e.x), p6(e.y), e.id]
    // the corners, lines and crossings that were drawn
    const q = pen.tool === 'dot' && drag?.kind !== 'pt' && g.geo ? pen.place(p) : null
    if (q?.on && q.q[3] !== 'c') return [p6(q.x), p6(q.y)]
    let on
    const x = p6(Math.round(p.x / minor('x')) * minor('x')) + 0
    let y = p6(Math.round(p.y / minor('y')) * minor('y')) + 0
    let bd = 11
    for (const c of g.curves.filter(good)) {
      if (x < (c.from ?? -Infinity) || x > (c.to ?? Infinity)) continue
      const v = live.get(c.id).now(x)
      const d = Number.isFinite(v) ? Math.abs(pap.Y(v) - p.py) : Infinity
      if (d < bd) (bd = d), (y = p6(v)), (on = c.id)
    }
    return (on == null && besideLine(p)) || [x, y, on]
  }
  // a point that stands on a function keeps its number, in its sixth place
  const holdOn = (q, id) => {
    const [left, held] = [q[6], q[7]]
    q.length = Math.min(q.length, 3)
    if (left) q[6] = true
    if (held) q[7] = true
    if (id != null) Object.assign(q, { 3: '', 4: '', 5: id })
  }
  // Shift: whole steps, finer the closer one looks: 1, 2 or 5 times a power of ten, at least 13 pixels long
  const stepNow = () => {
    const per = Math.abs(pap.x(1) - pap.x(0)) * 13
    const u = F.unitIn(g.axes, 'x')
    const r = u?.rungs.find((v) => v * u.one >= per * 0.999)
    if (r) return r * u.one
    const ten = 10 ** Math.floor(Math.log10(per))
    return p6([1, 2, 5, 10].map((k) => k * ten).find((v) => v >= per * 0.999))
  }
  function stepOn(p) {
    const s = stepNow()
    const x = p6(Math.round(p.x / s) * s) + 0
    const c = allGraphs().reduce((b, q) => {
      const d = x >= q.from && x <= q.to ? Math.abs(pap.Y(q.now(x)) - p.py) : NaN
      return d < (b?.d ?? Infinity) ? { id: q.id, d } : b
    }, null)
    if (near && c?.id === near.id && near.x !== x) slide('read', [near.x, 0], [x, 0])
    return (near = c && { id: c.id, x, mark: null })
  }
  // the function whose graph is close to the pointer
  const nearest = (p) => {
    let [best, bd] = [null, 44]
    // beside a measured point it stands exactly where the point does
    // with Shift it goes from step to step of the axis, and follows the nearest graph from anywhere
    if (stepping) return stepOn(p)
    const beside = g.pts.filter((q) => ready(q) && Math.abs(pap.X(q[0]) - p.px) < 9 && Math.abs(pap.Y(q[1]) - p.py) < 90)
    const at = beside.reduce((b, q) => (Math.abs(pap.X(q[0]) - p.px) < Math.abs(pap.X(b) - p.px) ? q[0] : b), beside[0]?.[0] ?? p.x)
    for (const c of allGraphs()) {
      const x = at < c.from || at > c.to ? p.x : at
      if (x < c.from || x > c.to) continue
      const v = c.now(x)
      const d = Number.isFinite(v) ? Math.abs(pap.Y(v) - p.py) : Infinity
      if (d < bd) (bd = d), (best = { id: c.id, x })
    }
    if (best) {
      near = best
      best.mark = best.id === 'pts' ? null : markAt(p)
    }
    return best
  }

  // ---- a box that is being written in takes a number from the graph: that of the place under the pointer, across, or up
  // with Ctrl
  let ctrl = false
  let given = '' // what was just written in, until the pointer goes elsewhere
  const ghosted = Pick.createGhost()
  const boxNow = () => Pick.boxNow(root, (el) => fields[[...root.querySelectorAll('.gr-mf')].indexOf(el)])
  function offering() {
    if ((drag && drag.kind !== 'pick') || time != null || pen.tool !== 'move' || !hovered) return null
    const dot = !stepping && g.pts[over]
    const m = !dot && near?.mark
    const step = !dot && !m && stepping && near ? traced()?.is : null
    const at = dot && ready(dot) ? [dot[0], dot[1]] : m ? [m.x, m.y] : step
    const box = at && boxNow()
    if (!box || !Pick.wants(box)) return null
    const v = ctrl ? 1 : 0
    const key = `${at} ${v}`
    if (given && given !== key) given = ''
    const n = dot ? p6(at[v]) : Number(fineAt(at[v], v))
    return given ? null : { box, key, axis: v, v: shown(n), plain: String(n), unit: v ? g.axes.yu : g.axes.xu }
  }
  // ---- moving the view: it glides after the hand and comes to rest on whole squares
  let gliding = null
  let chasing = null
  let dest = null // where the view is going
  let idle = 0
  const halt = () => {
    if (gliding) stop(gliding)
    clearTimeout(idle)
    gliding = chasing = dest = target = null
  }
  // every frame: the view goes most of the way that is left
  function move(dt) {
    if (!chasing) return false
    const k = still() ? 1 : 1 - Math.exp(-dt / 60)
    let far = false
    for (const [lo, hi] of [['xmin', 'xmax'], ['ymin', 'ymax']]) {
      const size = chasing[hi] - chasing[lo]
      for (const v of [lo, hi]) {
        g.axes[v] += (chasing[v] - g.axes[v]) * k
        if (Math.abs(chasing[v] - g.axes[v]) > size * 5e-4) far = true
      }
    }
    if (!far) Object.assign(g.axes, chasing), (chasing = null)
    draw()
    return far
  }
  function chase(to) {
    if (gliding) stop(gliding)
    gliding = target = null
    dest = to
    chasing = to
    dropSquares()
    draw()
    clearTimeout(idle)
    idle = setTimeout(rest, 260)
  }
  // an own square that no longer fits the scale is given up
  function dropSquares() {
    const a = { ...g.axes, ...dest }
    // (one in a chosen unit gives way sooner, to the next finer or wider one of that unit)
    for (const [s, lo, hi] of [['sx', 'xmin', 'xmax'], ['sy', 'ymin', 'ymax']]) {
      const [most, least] = a['k' + lo[0]] ? [22, 6.5] : [40, 2]
      if (a[s] && ((a[hi] - a[lo]) / a[s] > most || (a[hi] - a[lo]) / a[s] < least)) delete g.axes[s]
    }
  }
  // the ends go to the nearest small squares
  function rest() {
    if (!root.isConnected || drag) return
    const a = { ...g.axes, ...dest }
    const to = {}
    for (const [axis, lo, hi] of [['x', 'xmin', 'xmax'], ['y', 'ymin', 'ymax']]) {
      const s = F.stepOf(a, axis)
      const q = s / F.minorOf(a, axis, s)
      for (const k of [lo, hi]) to[k] = p6(Math.round(a[k] / q) * q) + 0
    }
    glide(to)
  }
  function glide(to, after) {
    clearTimeout(idle)
    if (gliding) stop(gliding)
    chasing = null
    const from = Object.fromEntries(VIEW.map((k) => [k, g.axes[k]]))
    dest = Object.fromEntries(VIEW.map((k) => [k, to[k] ?? g.axes[k]]))
    axesPanel()
    const goal = dest
    gliding = tween(280, (k) => {
      for (const v of VIEW) g.axes[v] = from[v] + (goal[v] - from[v]) * k
      draw()
    }, {
      done: () => {
        Object.assign(g.axes, goal)
        gliding = dest = null
        after?.()
        draw()
      },
    })
  }
  let target = null // where a zoom on its way is going, so that quick steps add up
  function zoom(way) {
    const a = target || { ...g.axes, ...dest }
    const to = {}
    for (const [axis, lo, hi, own] of [['x', 'xmin', 'xmax', 'sx'], ['y', 'ymin', 'ymax', 'sy']]) {
      const unit = F.unitIn(a, axis)
      const s = unit ? F.stepOf(a, axis) : p6(a[own] || F.gridStep(a[hi] - a[lo]))
      const [m, e] = s.toExponential(5).split('e').map(Number)
      const steps = [1, 2, 5, 10]
      const next = unit ? Steps.next(unit, s, way) : p6((way > 0 ? steps.find((v) => v > m + 1e-6) : m > 1 + 1e-6 ? steps.findLast((v) => v < m - 1e-6) : 0.5) * 10 ** e)
      const mid = a[lo] <= 0 && a[hi] >= 0 ? 0 : Math.round((a[lo] + a[hi]) / 2 / next) * next
      to[lo] = p6(mid + ((a[lo] - (mid && Math.round((a[lo] + a[hi]) / 2 / s) * s)) / s) * next)
      to[hi] = p6(mid + ((a[hi] - (mid && Math.round((a[lo] + a[hi]) / 2 / s) * s)) / s) * next)
      if (!(to[hi] > to[lo]) || Math.abs(to[hi]) > 1e9 || Math.abs(to[lo]) > 1e9 || next < 1e-9) return
      to[own] = a[own] && !unit ? next : undefined
    }
    byHand.clear()
    target = to
    for (const own of ['sx', 'sy']) {
      if (to[own]) g.axes[own] = to[own]
      else delete g.axes[own]
      delete to[own]
    }
    target = { ...to, ...Object.fromEntries(SQUARES.map((k) => [k, g.axes[k]])) }
    glide(to, () => (target = null))
  }
  // room for a point that lies outside or right at the end of an axis: a quarter more than it needs, in whole squares.
  // Nothing goes below zero when everything is above it, and an end typed by hand stays while the points fit.
  function makeRoom(which = g.pts) {
    const a = { ...g.axes, ...dest }
    const to = Object.fromEntries(VIEW.map((k) => [k, a[k]]))
    for (const [i, lo, hi, own] of [[0, 'xmin', 'xmax', 'sx'], [1, 'ymin', 'ymax', 'sy']]) {
      const vs = which.filter((p) => p[0] != null && p[1] != null).map((p) => p[i])
      if (!vs.length) continue
      const [min, max] = [Math.min(...vs), Math.max(...vs)]
      const edge = (a[hi] - a[lo]) * 1e-6
      const up = max > a[hi] + edge || (!byHand.has(hi) && max >= a[hi] - edge)
      const down = min < a[lo] - edge || (!byHand.has(lo) && min && min <= a[lo] + edge)
      if (!up && !down) continue
      let [l, h] = [Math.min(a[lo], min), Math.max(a[hi], max)]
      const more = (h - l) / 4
      if (up) h = max < 0 ? Math.min(0, max + more) : max + more
      if (down) l = min > 0 ? Math.max(0, min - more) : min - more
      if (g.axes[own] && (h - l) / g.axes[own] > 40) delete g.axes[own]
      for (const wide of [1.6, 1]) {
        const q = F.stepFor(g.axes, lo[0], (h - l) * wide)
        if (up) h = Math.ceil(h / q - 1e-9) * q
        if (down) l = Math.floor(l / q + 1e-9) * q
      }
      if (up) to[hi] = p6(h)
      if (down) to[lo] = p6(l) + 0
    }
    if (VIEW.some((k) => to[k] !== a[k])) glide(to)
  }

  // everything there is, with room around it: the points, and the functions over the part of the axis that is seen
  function showAll() {
    const pts = [...g.pts.filter(ready), ...(g.geo ? G.placesOf(g.geo, { pts: g.pts, curve: (id) => live.get(id)?.now }).filter(Boolean) : [])]
    const a = { ...g.axes, ...dest }
    let [x0, x1] = pts.length ? [Math.min(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[0]))] : [a.xmin, a.xmax]
    if (pts.length) {
      if (x0 > 0 && x0 < x1) x0 = 0
      if (x1 < 0 && x0 < x1) x1 = 0
      const more = (x1 - x0) * 0.12 || (a.xmax - a.xmin) / 2
      if (x0) x0 -= more
      if (x1) x1 += more
    }
    const ys = []
    for (const c of g.curves.filter(good)) {
      const f = live.get(c.id).r.at
      const [lo, hi] = [Math.max(x0, c.from ?? -Infinity), Math.min(x1, c.to ?? Infinity)]
      for (let i = 0; i <= 100 && hi > lo; i++) ys.push(f(lo + ((hi - lo) * i) / 100))
    }
    const seen = ys.filter(Number.isFinite).sort((p, q) => p - q)
    // a function that runs off to infinity does not take the whole scale with it
    const [q1, q3] = [seen[Math.floor(seen.length * 0.15)], seen[Math.floor(seen.length * 0.85)]]
    const far = 3 * (q3 - q1)
    const all = [...pts.map((p) => p[1]), ...seen.filter((y) => !(far > 0) || (y >= q1 - far && y <= q3 + far)), 0]
    let [y0, y1] = [Math.min(...all), Math.max(...all)]
    if (!(y1 > y0)) [y0, y1] = [a.ymin, a.ymax]
    else {
      const more = (y1 - y0) * 0.12
      if (y0) y0 -= more
      if (y1) y1 += more
    }
    byHand.clear()
    for (const s of ['sx', 'sy']) delete g.axes[s]
    const [sx, sy] = [['x', x1 - x0], ['y', y1 - y0]].map(([k, wide]) => smallest(k, wide))
    glide(filled({ xmin: p6(Math.floor(x0 / sx + 1e-6) * sx) + 0, xmax: p6(Math.ceil(x1 / sx - 1e-6) * sx) + 0, ymin: p6(Math.floor(y0 / sy + 1e-6) * sy) + 0, ymax: p6(Math.ceil(y1 / sy - 1e-6) * sy) + 0 }))
  }

  // ---- the hand on the paper
  // the same scale on both axes. By itself (kindly) only where the graph changes little by it.
  function square(kindly = false) {
    const { l, r, t, b } = pap.box
    const a = { ...g.axes, ...dest }
    const wide = (r - l) / (a.xmax - a.xmin) / ((b - t) / (a.ymax - a.ymin))
    if (g.axes.eq || (kindly && (wide > 2 || wide < 0.5))) return
    g.axes.eq = true
    eqIn = 0
    tween(320, (k) => ((eqIn = k), draw()))
    if (kindly) return
    glide(filled(a))
  }
  // a small square of an axis that is so long
  const smallest = (axis, wide) => {
    const s = F.stepFor({ ...g.axes, sx: 0, sy: 0 }, axis, wide)
    return s / F.minorOf(g.axes, axis, s)
  }
  // with one scale the shorter axis is drawn on until the frame is full, in whole squares
  function filled(a) {
    if (!g.axes.eq) return a
    const [t, r, b, l] = room(pap.W)
    const [w, h] = [pap.W - l - r, pap.H - t - b]
    const to = Object.fromEntries(VIEW.map((k) => [k, a[k]]))
    const [dx, dy] = [a.xmax - a.xmin, a.ymax - a.ymin]
    const [lo, hi, more] = dx / dy < w / h ? ['xmin', 'xmax', (dy * w) / h - dx] : ['ymin', 'ymax', (dx * h) / w - dy]
    const s = smallest(lo[0], a[hi] - a[lo] + more)
    to[lo] = p6(Math.ceil((a[lo] - more / 2) / s) * s) + 0
    to[hi] = p6(Math.floor((a[hi] + more / 2) / s) * s) + 0
    return to[hi] > to[lo] ? to : a
  }
  // the view that keeps the place (x, y) under the pixel (px, py), z times as wide and high
  const around = (v, x, y, px, py, zx, zy) => {
    const { l, r, t, b } = pap.box
    const [w, h] = [(v.xmax - v.xmin) * zx, (v.ymax - v.ymin) * zy]
    const xmin = x - ((px - l) / (r - l)) * w
    const ymin = y - ((b - py) / (b - t)) * h
    return { xmin, xmax: xmin + w, ymin, ymax: ymin + h }
  }
  const sane = (v) => v.xmax - v.xmin > 1e-6 && v.ymax - v.ymin > 1e-6 && Math.max(...VIEW.map((k) => Math.abs(v[k]))) < 1e9
  // two fingers: the paper goes with them, and what the first one had begun is taken back
  let stopFlick = () => {}
  const lens = glass($('.gr-stage'))
  const glassAt = (p, ev) => {
    if (ev.pointerType !== 'touch') return
    lens.show(p.px, p.py, (box, x, y, size) => {
      const from = $('.gr-paper canvas')
      const to = box.querySelector('canvas') || box.appendChild(document.createElement('canvas'))
      const k = from.width / from.clientWidth
      const part = size / 1.7
      if (to.width !== Math.round(size * k)) to.width = to.height = Math.round(size * k)
      const c = to.getContext('2d')
      c.clearRect(0, 0, to.width, to.height)
      c.drawImage(from, (x - part / 2) * k, (y - part / 2) * k, part * k, part * k, 0, 0, to.width, to.height)
    })
  }
  function takeBack() {
    lens.hide()
    pulling?.back()
    const d = drag
    drag = null
    pen.drop()
    if (!d) return
    chosen = d.was ?? chosen
    // (a step that changed nothing in the end is only thrown away)
    while (undo.length > d.depth && undo.at(-1).s === now().s) undo.pop()
    if (undo.length > d.depth) go(undo, [])
    redo.splice(0, redo.length, ...d.redo)
    bar()
  }
  papers(paper, {
    inks: () => pen.inks(),
    cancel: takeBack,
    view({ from, to, scale }) {
      if (!drag) {
        stopFlick()
        halt()
        pause(true)
        near = ghost = null
        closeAsk()
        byHand.clear()
        drag = { kind: 'pinch', moved: true, depth: undo.length, redo: [...redo] }
        paper.focus({ preventScroll: true })
      }
      const v = around(g.axes, pap.x(from[0]), pap.y(from[1]), to[0], to[1], 1 / scale, 1 / scale)
      if (sane(v)) Object.assign(g.axes, v)
      if (scale !== 1) dropSquares()
      draw()
    },
    end(speed) {
      if (drag?.kind !== 'pinch') return
      drag = null
      slideOn(speed)
    },
    // Select and a finger that rests on the paper: a box round several things, as with Ctrl
    still(ev) {
      if (pen.tool !== 'move' || drag?.kind !== 'pan' || drag.moved) return
      pen.boxFrom(drag.p)
      drag = { ...drag, kind: 'pen' }
      say('Pull a box round what you want to select.')
      draw()
    },
  })
  function slideOn(speed) {
    stopFlick = flick(speed, (dx, dy) => {
      const { l, r, t, b } = pap.box
      const [x, y] = [(dx / (r - l)) * (g.axes.xmax - g.axes.xmin), (dy / (b - t)) * (g.axes.ymax - g.axes.ymin)]
      Object.assign(g.axes, { xmin: g.axes.xmin - x, xmax: g.axes.xmax - x, ymin: g.axes.ymin + y, ymax: g.axes.ymax + y })
      draw()
    }, rest)
  }
  const CURSOR = { box: 'crosshair', pt: 'grab', label: 'grab', hold: 'grab', end: 'ew-resize', tan: 'ew-resize', cut: 'ew-resize', x: 'ew-resize', y: 'ns-resize' }
  paper.addEventListener('pointerdown', (ev) => {
    ctrl = ev.ctrlKey || ev.metaKey
    const pick = ev.button === 0 && ev.pointerType === 'mouse' && !drag && offering()
    if (!pick) return press(ev)
    // the box keeps its cursor. A pull from here is one of the paper as always
    paper.setPointerCapture(ev.pointerId)
    drag = { kind: 'pick', pick, down: ev, x: ev.clientX, y: ev.clientY, p: where(ev) }
  })
  function press(ev) {
    // the middle button moves the view, whatever is in hand
    const middle = ev.button === 1
    if ((ev.button !== 0 && !middle) || drag?.kind === 'pen') return
    paper.focus({ preventScroll: true })
    closeAsk()
    if (!told) say()
    told = true
    pause(true)
    stopFlick()
    const depth = undo.length
    const later = [...redo]
    const p = where(ev)
    paper.setPointerCapture(ev.pointerId)
    let what = middle ? { kind: 'pan', held: true } : handOn(p, ev.pointerType !== 'mouse')
    const onPic = !middle && pen.tool === 'move' && what.kind !== 'pt' && !(ev.ctrlKey || ev.metaKey) && pics.hold(p, ev.pointerType !== 'mouse')
    // Ctrl with Select draws a box, and one of several that are selected takes the others along
    const pt = what.kind === 'pt' ? what.k : null
    if (!middle && pen.tool === 'move' && (ev.ctrlKey || ev.metaKey || pen.holds(pt) || (pt == null && pen.holds(null, curveUnder(p)?.id)))) what = { kind: 'pen', pt }
    if (what.kind === 'pen' && pen.tool === 'tan' && pen.circleAt(p) == null) what = touchAt(p) ? { kind: 'tan' } : { kind: 'pan', held: true }
    else if (what.kind === 'pen' && pen.tool === 'cut') what = cutAt(p) || { kind: 'pan', held: true }
    else if (what.kind === 'pen' && pen.tool === 'keys') keysAt(p), (what = { kind: 'pan', held: true })
    else if (what.kind === 'pan' && pen.tool === 'dot') what.add = true
    const taken = !middle && !what.held && !what.add && ['pen', 'pan'].includes(what.kind) && pen.down(p, ev, what.pt)
    // a filled place is selected, and the paper moves under the hand
    if (what.kind === 'pan' && !what.held && !what.add && !taken && pen.tool === 'move') what = curveUnder(p, ev.pointerType === 'mouse' ? 8 : 12) || what
    if (what.kind === 'pan' && !taken && onPic) what = onPic
    if (taken || !['pan', 'pic'].includes(what.kind)) pics.select(-1)
    if (taken) what = taken === 'still' ? { kind: 'pan', held: true } : { kind: 'pen' }
    else if (middle) pen.hoverAt(null)
    else if (what.kind !== 'pan') pen.letGo()
    const was = chosen
    chosen = what.kind === 'pt' ? what.k : what.pt === undefined ? -1 : chosen
    drag = { ...what, was, p, moved: false, x: ev.clientX, y: ev.clientY, depth, redo: later, track: [[performance.now(), ev.clientX, ev.clientY]] }
    if (what.kind === 'pen' && pen.aims()) glassAt(p, ev)
    ghost = null
    if (what.fresh) (drag.moved = true), pullEnd(p, ev.altKey)
    markRow()
    draw()
  }
  function takePick({ box, key, ...at }) {
    given = key
    step = null
    Pick.put(box, at)
    step = null
    if (inGrid()) grid.commit()
    draw()
  }
  paper.addEventListener('pointermove', (ev) => {
    const p = where(ev)
    if (drag?.kind === 'pick') {
      if (Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y) < slop(ev)) return
      const { down } = drag
      drag = null
      ghosted.hide()
      press(down)
    }
    if (!drag) {
      if (ev.pointerType !== 'mouse') return
      ctrl = ev.ctrlKey || ev.metaKey
      const what = handOn(p)
      hovered = p
      const takes = ctrl && pen.tool === 'move' && boxNow() && (what.kind === 'pt' || nearest(p)?.mark)
      ctrlNow(ctrl && !takes)
      if (pen.tool === 'move' && ctrl && !takes) what.kind = 'box'
      if (what.kind === 'pen' && ['tan', 'keys', 'cut'].includes(pen.tool)) what.kind = 'look'
      if (what.kind === 'pan' && pen.tool === 'move' && (pen.hoverAt(p, ev) || curveUnder(p) || pics.hold(p))) what.kind = 'hold'
      else if (what.kind === 'box') pen.hoverAt(p, ev)
      else if (what.kind === 'pen') pen.move(p, ev)
      else if (what.kind !== 'pan' && pen.tool === 'move') pen.hoverAt(null)
      over = what.kind === 'pt' ? what.k : -1
      overEnd = what.kind === 'cut' ? what : null
      overLabel = what.kind === 'label'
      paper.style.cursor = CURSOR[what.kind] || ''
      hovered = ['pan', 'look', 'hold', 'pt'].includes(what.kind) && time == null ? p : null
      stepping = ev.shiftKey
      near = hovered && (stepping || what.kind !== 'pt') ? nearest(p) : null
      ghost = what.kind === 'pan' && pen.tool === 'dot' ? settle(p, ev.altKey) : null
      if (given && !(what.kind === 'pt' || near?.mark)) given = ''
      if (offering()) paper.style.cursor = 'copy'
      return draw()
    }
    if (drag.kind === 'pen') return pen.move(p, ev, (ev.getCoalescedEvents?.() || []).map(where)), pen.aims() && glassAt(p, ev), pen.tool === 'move' && !pen.boxing && (paper.style.cursor = 'grabbing')
    if (drag.kind === 'pinch') return
    if (!drag.moved) {
      if (Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y) < slop(ev)) return
      drag.moved = true
      // the paper starts from under the finger, not a step behind it
      if (drag.kind === 'pan' && ev.pointerType !== 'mouse') drag.p = p
      if (PULLED.includes(drag.kind)) note()
      halt()
      drag.view = { ...g.axes }
      if (!PULLED.includes(drag.kind)) byHand.clear()
      paper.style.cursor = ['pan', 'pt', 'fn', 'pic', 'label'].includes(drag.kind) ? 'grabbing' : ''
      near = null
    }
    const v = drag.view
    if (drag.kind === 'pt') {
      const q = g.pts[drag.k]
      const was = [q[0], q[1]]
      const [x, y, on, caught] = settle(p, ev.altKey)
      drag.caught = caught
      ;[q[0], q[1]] = [x, y]
      holdOn(q, on)
      slide('p' + drag.k, was, q)
      pointValues()
      fitNow()
    } else if (drag.kind === 'end') {
      const x = p6(Math.round(p.x / minor('x')) * minor('x')) + 0
      const [lo, hi] = [g.area.from, g.area.to]
      if (drag.k ? x > lo : x < hi) slide('e' + drag.k, [drag.k ? hi : lo, 0], [x, 0]), (g.area[drag.k ? 'to' : 'from'] = x)
      areaValues()
    } else if (drag.kind === 'label') {
      g.eqAt = [p6(pap.x(p.px + drag.off[0])), p6(pap.y(p.py + drag.off[1]))]
    } else if (drag.kind === 'cut') {
      pullEnd(p, ev.altKey)
    } else if (drag.kind === 'pic') {
      const was = pics.pull(drag, p, ev.altKey)
      if (was && !ev.altKey) slide('pic', was, pics.at())
    } else if (drag.kind === 'fn') {
      pullCurve(p, ev.altKey)
    } else if (drag.kind === 'tan') {
      const c = graphOf(g.tan.id)
      if (!c) return
      if (c.id !== 'pts') sel = c.id
      const m = c.id !== 'pts' && markAt(p, 9)
      const was = g.tan.x
      g.tan.x = clamp(m ? tidy(m.x, 'x') : p6(Math.round(p.x / minor('x')) * minor('x')) + 0, c.from, c.to)
      slide('tan', [was, 0], [g.tan.x, 0])
      tanValues()
    } else if (drag.kind === 'pan') {
      const { l, r, t, b } = pap.box
      const dx = ((p.px - drag.p.px) / (r - l)) * (v.xmax - v.xmin)
      const dy = ((p.py - drag.p.py) / (b - t)) * (v.ymax - v.ymin)
      Object.assign(g.axes, { xmin: v.xmin - dx, xmax: v.xmax - dx, ymin: v.ymin + dy, ymax: v.ymax + dy })
      drag.track.push([performance.now(), ev.clientX, ev.clientY])
    } else {
      // an axis is stretched from the place where the axes cross
      const [ax, ay] = pap.cross
      const [a0, a1] = drag.kind === 'x' ? [drag.p.px - ax, p.px - ax] : [drag.p.py - ay, p.py - ay]
      if (a0 * a1 <= 0) return
      const z = clamp(a0 / a1, 0.05, 20)
      drag.o ??= [pap.x(ax), pap.y(ay)]
      const to = around(v, ...drag.o, ax, ay, drag.kind === 'x' || v.eq ? z : 1, drag.kind === 'y' || v.eq ? z : 1)
      if (sane(to)) Object.assign(g.axes, to)
      dropSquares()
    }
    draw()
    if (['pt', 'end', 'cut', 'tan', 'fn'].includes(drag.kind)) glassAt(p, ev)
  })
  const lift = (ev) => {
    lens.hide()
    const d = drag
    if (!d || d.kind === 'pinch') return
    drag = null
    if (d.kind === 'pick') return ev.type === 'pointerup' && takePick(d.pick)
    paper.style.cursor = ''
    draw()
    if (d.kind === 'pen') {
      if (ev.type === 'pointercancel') pen.cancel()
      else pen.up(where(ev), ev)
      return keepSoon()
    }
    // (a slow drag was kept halfway; the table beside it gets a pulled point at once)
    if (d.moved) nest && d.kind === 'pt' ? keepNow() : keepSoon()
    if (d.moved && d.kind === 'pan') {
      const speed = ev.pointerType === 'touch' ? speedOf(d.track, performance.now()) : null
      if (speed && Math.hypot(speed.x, speed.y) > 0.25) return slideOn(speed)
      // to whole squares, as far as the view moved
      const to = {}
      for (const [lo, hi, axis] of [['xmin', 'xmax', 'x'], ['ymin', 'ymax', 'y']]) {
        const s = F.stepOf(d.view, axis)
        const by = Math.round((g.axes[lo] - d.view[lo]) / s) * s
        to[lo] = p6(d.view[lo] + by) + 0
        to[hi] = p6(d.view[hi] + by) + 0
      }
      return glide(to)
    }
    if (d.moved && 'x y'.includes(d.kind)) return rest()
    if (!d.moved && d.kind === 'fn') return pen.letGo(), draw()
    if (d.moved || PULLED.includes(d.kind) || ev.type === 'pointercancel') return
    if (d.held) return
    // Select only selects: a press on the empty paper lets go
    if (!d.add) {
      const pic = pics.under(d.p)
      if (pic >= 0 && !pics.selected) return pics.select(pic)
      if (pics.selected) return pics.select(-1)
      if (!pen.letGo() && d.was < 0 && !near) {
        say('Set a point here')
        const b = document.createElement('button')
        Object.assign(b, { type: 'button', className: 'gr-add', innerHTML: `${ICON.plus}<span>Set a point here</span>`, onclick: () => (say(), setPoint(d.p, ev.altKey), paper.focus({ preventScroll: true })) })
        $('.gr-hint').replaceChildren(b)
      }
      return draw()
    }
    setPoint(d.p, ev.altKey)
  }
  function setPoint(p, free = false) {
    if (g.pts.length >= MAX_POINTS) return say(`A graph holds at most ${MAX_POINTS} points.`, true)
    note()
    const [x, y, on] = settle(p, free)
    const empty = g.pts.findIndex((q) => q[0] == null && q[1] == null)
    if (empty >= 0) g.pts[empty] = [x, y, g.pts[empty][2]]
    else g.pts.push([x, y, ''])
    chosen = empty >= 0 ? empty : g.pts.length - 1
    holdOn(g.pts[chosen], on)
    pointsPanel()
    land(chosen)
  }
  // a new point lands with a small swell
  function land(k) {
    tween(300, (_, t) => ((pop = { k, s: t < 1 ? 1 + 1.3 * Math.sin(t * Math.PI) * (1 - t) - (1 - t) ** 3 : 1 }), draw()), { done: () => (pop = null) })
  }
  // (Ctrl+click opens a menu on a Mac)
  paper.addEventListener('contextmenu', (ev) => ev.ctrlKey && ev.preventDefault())
  // (or the browser starts its own scrolling,
  // and a press that gives a number leaves the cursor in its box)
  paper.addEventListener('mousedown', (ev) => (ev.button === 1 || drag?.kind === 'pick') && ev.preventDefault())
  paper.addEventListener('pointerup', lift)
  paper.addEventListener('pointercancel', lift)
  paper.addEventListener('pointerleave', () => {
    if (drag) return
    near = ghost = overEnd = hovered = null
    overLabel = false
    over = -1
    pen.hoverAt(null)
    draw()
  })
  paper.addEventListener('wheel', (ev) => {
    ev.preventDefault()
    if (drag) return
    const turn = clamp(ev.deltaMode ? ev.deltaY * 30 : ev.deltaY, -90, 90)
    const v = { ...g.axes, ...dest }
    const p = where(ev)
    const { l, r, t, b } = pap.box
    const z = Math.exp(turn * 0.0026)
    const to = around(v, v.xmin + ((p.px - l) / (r - l)) * (v.xmax - v.xmin), v.ymin + ((b - p.py) / (b - t)) * (v.ymax - v.ymin), p.px, p.py, z, z)
    if (!sane(to)) return
    byHand.clear()
    near = null
    chase(to)
  }, { passive: false })
  // the arrow keys: the chosen point goes one small square, with Shift a tenth of it. A point that was only just added
  // from the panel starts from the middle of the paper. Without a point they move the view.
  function nudge(by, fine) {
    const p = g.pts[chosen]
    if (!p) return
    note('nudge' + chosen)
    const k = fine ? 0.1 : 1
    const mid = (lo, hi, axis) => Math.round((g.axes[lo] + g.axes[hi]) / 2 / minor(axis)) * minor(axis)
    const fresh = p[0] == null && p[1] == null
    const was = [p[0], p[1]]
    p[0] = p6((p[0] ?? mid('xmin', 'xmax', 'x')) + (fresh ? 0 : by[0] * k * minor('x'))) + 0
    p[1] = p6((p[1] ?? mid('ymin', 'ymax', 'y')) + (fresh ? 0 : by[1] * k * minor('y'))) + 0
    // along the function it stands on; up or down it leaves it
    const on = !by[1] && p[5] != null ? graphOf(p[5]) : null
    const y = on && p[0] >= on.from && p[0] <= on.to ? on.at(p[0]) : NaN
    if (Number.isFinite(y)) (p[1] = p6(y)), (p[4] = ''), (p[3] = '')
    else holdOn(p)
    if (!fresh && was[0] != null && was[1] != null) slide('p' + chosen, was, p)
    draw()
    pointValues()
    if (fresh) throughPanel(), paper.focus()
    else fitNow()
    makeRoom([p])
  }
  function walk(by) {
    const a = { ...g.axes, ...dest }
    const [dx, dy] = [by[0] * F.stepOf(a, 'x'), by[1] * F.stepOf(a, 'y')]
    glide({ xmin: p6(a.xmin + dx) + 0, xmax: p6(a.xmax + dx) + 0, ymin: p6(a.ymin + dy) + 0, ymax: p6(a.ymax + dy) + 0 })
  }
  // the keys of the tools, wherever the focus is: only a field where the letter can be written keeps it
  function toolKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    const letter = /^[a-z]$/i.test(e.key)
    // (in the grid only a name takes letters, and what is being written)
    const cell = e.target.matches?.('.cs-in') && !grid.editing() && grid.chosen().c1 < 2
    if (typing(e.target) && !(letter && (cell || e.target.matches(NUMBERS)))) return
    if (e.target.closest?.('button') && (e.key === ' ' || e.key === 'Enter')) return
    if (pics.selected && (e.key === 'Delete' || e.key === 'Backspace')) return e.preventDefault(), pics.remove()
    if ((!g.pts[chosen] || letter) && pen.key(e)) return e.preventDefault(), e.stopPropagation()
    // the numbers of the point that is chosen: 1, Tab, 2 go into its row, whatever is folded
    if (/^[\d.,]$/.test(e.key) && g.pts[chosen] && !typing(e.target) && !nest) {
      e.preventDefault()
      fold('points', false)
      grid.choose(0, chosen)
      return grid.write(e.key)
    }
    if (e.key === '+' || e.key === '-') return e.preventDefault(), zoom(e.key === '-' ? 1 : -1)
    if (e.key === '/') return e.preventDefault(), e.stopPropagation(), findTool()
    if (e.key === ' ' && g.axes.xl === 't') return e.preventDefault(), play()
    if (!g.pts[chosen] || (e.key !== 'Delete' && e.key !== 'Backspace')) return
    e.preventDefault()
    removePoint(chosen)
  }

  // ---- time: it runs along the axis of t, the dot, the area and the second picture follow
  let time = null
  let playing = false
  let run = null
  function play() {
    if (playing) return pause()
    const c = active()
    if (!c) return
    const A = g.area?.id !== 'pts' && areaNow()
    const [a, b] = A ? [A.from, A.to] : range(c)
    if (!(b > a)) return
    const from = time == null || time >= b || time < a ? a : time
    playing = true
    near = null
    time = from
    // seconds are seconds, up to eight of them
    const whole = g.axes.xu === 's' ? clamp((b - a) * 1000, 2500, 8000) : 5000
    run = tween((whole * (b - from)) / (b - a), (k) => ((time = from + (b - from) * k), draw()), {
      ease: (k) => k,
      done: () => {
        playing = false
        bar()
        run = setTimeout(() => ((time = null), draw()), 1500)
      },
    })
    bar()
  }
  function pause(clear = false) {
    if (typeof run === 'number') clearTimeout(run)
    else if (run) stop(run)
    run = null
    playing = false
    if (clear) time = null
    bar()
  }

  // ---- the bar under the paper
  let barHtml = ''
  // on a narrow window a tool that was just taken comes into sight, also from behind the search that stands at the end
  let reached = null
  function reachTool() {
    const id = pen.tool
    if (id === reached) return
    reached = id
    const el = $(`.gr-low [data-tool="${id}"]`)
    if (!el) return
    const row = el.parentElement
    const [r, q, end] = [row, el, row.lastElementChild].map((x) => x.getBoundingClientRect())
    if (q.right > end.left) row.scrollLeft += q.right - end.left + 4
    else if (q.left < r.left) row.scrollLeft -= r.left - q.left + 4
  }
  function bar() {
    const c = active()
    const kind = second()
    const b = (id, name, svg, { on = null, off = false, bare = false } = {}) => `<button type="button" data-gr="${id}"${on == null ? '' : ` aria-pressed="${on}"`}${off ? ' disabled' : ''}${bare ? ` aria-label="${name}"` : ''}>${svg}${bare ? '' : `<span>${name}</span>`}</button>`
    const wide = (id, name, svg, o) => b(id, name, svg, o).replace('<button', '<button class="fig-tool"').replace('<span>', '<span class="tn">')
    const [first, drawing_] = pen.rows()
    const html = `<div class="gr-row">${first}${c ? '<i></i>' : ''}${[
      c && g.axes.xl === 't' ? wide('play', playing ? 'Pause' : 'Play', playing ? ICON.pause : ICON.play) : '',
      c && kind ? wide('more', kind === 'plane' ? 'Complex plane' : 'Motion', ICON.more, { on: dialog.classList.contains('two') }) : '',
      '<i></i>',
      b('out', 'Show more', ICON.minus, { bare: true }), b('in', 'Show less', ICON.plus, { bare: true }), b('all', 'Show all', ICON.all, { bare: true }),
      '<i></i>',
      b('undo', 'Undo', ICON.undo, { off: !undo.length, bare: true }), b('redo', 'Redo', ICON.redo, { off: !redo.length, bare: true }),
    ].join('')}</div><div class="gr-row gr-low"><span></span>${drawing_}<span>${b('find', 'Find a tool', ICON.find, { bare: true })}</span></div>`
    if (html === barHtml) return
    const host = $('.gr-tools')
    const had = host.contains(document.activeElement) && document.activeElement.dataset.gr
    const along = [...host.children].map((q) => q.scrollLeft)
    host.innerHTML = barHtml = html
    along.forEach((v, i) => v && (host.children[i].scrollLeft = v))
    requestAnimationFrame(reachTool) // (after the names are in the page's language)
    if (had) host.querySelector(`[data-gr="${had}"]:not(:disabled)`)?.focus()
    if (!(c && kind) && dialog.classList.contains('two')) twoPictures(false)
  }
  function twoPictures(on = !dialog.classList.contains('two')) {
    dialog.classList.toggle('two', on)
    if (on) more.show()
    bar()
  }
  // the points are joined, because an area was asked for under them
  function join(way = 'join') {
    note()
    g.through = way
    g.fix = null
    tween(420, (k) => ((throughIn = k), draw()))
    throughPanel()
  }
  // Area, pulled from one place to another: under the function, or the lines through the points, that lie nearest to
  // where the pull began
  function areaFrom(x0, x1, y0, last = true) {
    const near = (v) => p6(Math.round(v / minor('x')) * minor('x')) + 0
    const [from, to] = [near(Math.min(x0, x1)), near(Math.max(x0, x1))]
    if (!(to > from)) return
    if (last && g.through === 'none' && !g.curves.some(good) && new Set(g.pts.filter(ready).map((p) => p[0])).size > 1) join()
    const pts = lines()
    const far = (at) => Math.abs((at(x0) ?? Infinity) - y0)
    let c = g.curves.filter(good).reduce((a, b) => (a && !(far(live.get(b.id).r.at) < far(live.get(a.id).r.at)) ? a : b), null)
    if (c && pts && x0 >= pts.from && x0 <= pts.to && far(pts.at) < far(live.get(c.id).r.at)) c = null
    if (!c && !pts) return last && say('Write a function or set points first: the area lies under them.', true)
    if (g.area?.from === from && g.area.to === to && g.area.id === (c ? c.id : 'pts')) return
    note('span')
    areaIn = 1
    g.area = { id: c ? c.id : 'pts', from, to }
    areaPanel()
    draw()
  }
  function dropArea() {
    note()
    g.area = null
    areaPanel()
    draw()
  }

  // Tangent: on the graph nearest to the press. Points that nothing goes through yet get a smooth curve
  function touchAt(p) {
    if (!graphAt(p) && g.through === 'none' && g.pts.filter(ready).length > 2 && !g.curves.some(good)) join('smooth')
    const c = graphAt(p)
    if (!c) return say(allGraphs().length ? 'No graph goes above or below this place.' : 'Write a function first, or set points: the tangent touches a graph.', true)
    const m = c.id !== 'pts' && markAt(p, 9)
    const x = clamp(m ? tidy(m.x, 'x') : p6(Math.round(p.x / minor('x')) * minor('x')) + 0, c.from, c.to)
    if (F.slopeAt(c.at, x, g.axes) == null) return say('The graph has no tangent here.', true)
    const was = g.tan
    note()
    g.tan = { id: c.id, x }
    if (was?.id === c.id) slide('tan', [was.x, 0], [x, 0])
    else tween(420, (k) => ((tanIn = k), draw()), { ease: easeOut })
    tanPanel()
    return true
  }
  function dropTan() {
    note()
    g.tan = null
    tanPanel()
    draw()
  }
  // Zeros and peaks: each becomes a point of the list, with its coordinates written beside it
  function keysAt(p) {
    const c = graphAt(p)
    if (!c) return say(allGraphs().length ? 'No graph goes above or below this place.' : 'Write a function first, or set points and what goes through them.', true)
    const [lo, hi] = [Math.max(pap.x(0), c.from), Math.min(pap.x(pap.W), c.to)]
    const list = marksOf(c.at, lo, hi)
    for (const q of allGraphs()) if (q.id !== c.id) list.push(...meetings(c.at, q.at, Math.max(lo, q.from), Math.min(hi, q.to)))
    if (!plain) for (const o of catchers()) if (o.v >= lo && o.v <= hi && Number.isFinite(c.at(o.v))) list.push({ x: o.v, y: c.at(o.v) })
    const fresh = list.filter((m) => pap.Y(m.y) > 0 && pap.Y(m.y) < pap.H).map((m) => [tidy(m.x, 'x'), tidy(m.y, 'y')]).filter(([x, y], i, all) => all.findIndex((q) => q[0] === x && q[1] === y) === i)
    if (!fresh.length) return say('This graph has no zeros, peaks or crossings in sight.', true)
    if (fresh.length > 12 || g.pts.length + fresh.length > MAX_POINTS) return say('There are too many of them in sight. Zoom in first.', true)
    note()
    g.pts = g.pts.filter((q) => ready(q) || q[2])
    for (const [x, y] of fresh) if (!g.pts.some((q) => q[0] === x && q[1] === y)) g.pts.push([x, y, '', '', '', ...(c.id === 'pts' ? [] : [c.id])])
    if (!g.names) (g.names = true), tween(260, (k) => ((namesIn = k), draw()))
    pointsPanel()
    draw()
  }

  // ---- the panel: functions
  let carrying = false // a graph is being pulled: its field is written from here
  const fields = [] // the formula field of each row, or null without the editor package
  const focusCurve = (k) => (fields[k] ? fields[k].focus() : root.querySelectorAll('.gr-f')[k]?.focus({ preventScroll: true }))
  // a long formula gets a wider panel first, then smaller letters: it is never cut while there is room
  const long = new WeakMap() // the width of each formula at its full size
  const fitField = (el) => {
    const block = el.querySelector('.mq-root-block')
    if (!block) return
    el.style.fontSize = ''
    const [a, z] = [block.firstElementChild, block.lastElementChild]
    long.set(el, a ? z.offsetLeft + z.offsetWidth - a.offsetLeft + 8 : 0)
    const all = [...root.querySelectorAll('.gr-mf')].filter((q) => long.has(q))
    const side = $('.gr-side')
    const edge = side.offsetWidth - block.clientWidth
    const free = nest || small()
    const most = Math.max(...all.map((q) => long.get(q)))
    // (in steps, so that it doesn't follow each letter)
    const wide = free ? side.offsetWidth : clamp(306 + Math.ceil(Math.max(0, (most * 15) / 18 + edge - 306) / 48) * 48, 306, Math.max(306, Math.min(594, root.clientWidth * 0.4)))
    if (!free) side.style.setProperty('--gr-w', wide + 'px')
    for (const q of all) {
      const size = Math.floor(((18 * (wide - edge)) / long.get(q)) * 2) / 2
      q.style.fontSize = size < 18 ? Math.max(10, size) + 'px' : ''
    }
  }
  const stopped = (e) => (e.preventDefault(), e.stopPropagation())
  const plainly = new Set() // functions whose colon the student took away
  function writeIn(row, k) {
    const input = row.querySelector('.gr-f')
    const el = row.querySelector('.gr-mf')
    let quiet = true
    const step = (by) => {
      const to = k + by
      if (g.curves[to]) focusCurve(to)
    }
    const units = g.axes.u // the box of the calculator of physics, with its colours
    const tint = (f) => (units ? letters_(f) : el.querySelectorAll('.mq-binary-operator').forEach((q) => q.textContent === '=' && q.classList.toggle('dq-set', q.previousElementSibling?.textContent === ':'))) // “:=” is one sign
    const letters_ = (f) => colour(el, f.latex(), { time: varNow() === 't', own: new Map(setNow().map(([t]) => [nameIn(t), t]).filter(([n]) => n)), funcs: setNow().map(([t]) => functionIn(t)).filter(Boolean), words: wordsOf(setNow().map(([t]) => t)) })
    const field = mathLine(el, {
      flow: Boolean(units),
      where: true,
      edit(f) {
        fitField(el)
        tint(f)
        const tex = trimTex(f.latex())
        if (quiet || carrying || tex === input.value) return
        written.add(g.curves[k].id)
        if (input.value.includes(':=') && /^[^:=]*=/.test(tex)) plainly.add(g.curves[k].id)
        input.value = tex
        input.dispatchEvent(new Event('input', { bubbles: true }))
      },
      enter: () => simplify(k, () => nextCurve(k)),
      upOutOf: () => step(-1),
      downOutOf: () => step(1),
    })
    fields[k] = field
    if (!field) return el.remove()
    if (!units) field.config({ autoOperatorNames: 'sin cos tan cot arcsin arccos arctan sinh cosh tanh ln lg log exp abs cbrt max min' }) // (a sin x is a product, so no asin)
    input.hidden = true
    el.parentNode.classList.remove('plain')
    field.latex(R.fieldTex(g.curves[k].f, varNow(), g.axes.yl))
    fitField(el)
    tint(field)
    quiet = false
    Object.assign(el.querySelector('textarea') || {}, { ariaLabel: 'Function', className: 'gr-keys' })
    // a space, / and * end an index, as they end a power (mathline.js): v_0 t, not v with the index 0t. Who goes back
    // into one writes on in it
    let back = false
    // a name and "=" set the function: car(t) := . Who takes the colon away keeps a plain "="
    const id = g.curves[k].id
    el.addEventListener('beforeinput', (e) => {
      if (e.data !== '=' || e.isComposing || plainly.has(id) || el.querySelector('.mq-selection')) return
      let at = el.querySelector('.mq-cursor')
      if (at && !back && !at.nextElementSibling && at.parentElement.matches('.mq-sub') && at.previousElementSibling) field.keystroke('Right')
      at = el.querySelector('.mq-cursor')
      if (!at?.parentElement.matches('.mq-root-block')) return
      let before = ''
      for (let n = at.previousElementSibling; n; n = n.previousElementSibling) {
        if (n.matches('.mq-operator-name') || n.querySelector('.mq-sup')) return // sin x = ½ and x² = 4 are equations
        before = n.textContent + before
      }
      before = before.replace(/[\u200b\s]/g, '')
      // (x = 3 is an upright line and names nothing)
      if (before === varNow() || (before.length > 1 && [...before].every((l) => [varNow(), 'x', g.axes.yl || 'y'].includes(l))) || !/^\p{L}{1,12}[\p{L}\d]{0,8}['′]?(\(\p{L}\))?$/u.test(before)) return
      e.preventDefault()
      field.typedText(':=')
    }, true)
    el.addEventListener('keydown', (e) => e.key.length === 1 && !e.ctrlKey && !e.metaKey && waits?.(), true)
    el.addEventListener('pointerdown', () => (back = true))
    el.addEventListener('keydown', (e) => {
      if (/^(Arrow|Home|End)/.test(e.key)) back = true
      const typing = el.querySelector('.mq-latex-command-input')
      const inside = !typing && !e.ctrlKey && !e.metaKey && !e.altKey && MatrixKeys.inside(el)
      if (/^(Enter|Tab)$/.test(e.key)) field.finish?.() // mu at the end of the line
      if (e.key === 'Enter' && e.shiftKey && !typing) return stopped(e), inPieces(k)
      if (inside && e.key === 'Enter') return stopped(e), simplify(k, () => nextCurve(k)) // the box would make a new row of it
      if (inside && !e.shiftKey && [';', 'Tab'].includes(e.key) && MatrixKeys.press(field, el, e.key)) return stopped(e)
      if (e.key.length > 1 || e.ctrlKey || e.metaKey) return
      const at = el.querySelector('.mq-cursor')
      if (!back && ' /*('.includes(e.key) && at?.previousElementSibling && !at.nextElementSibling && at.parentElement.matches('.mq-sub')) {
        field.keystroke('Right')
        if (e.key === ' ') e.preventDefault(), e.stopPropagation()
      }
      back = false
    }, true)
    el.addEventListener('focusout', () => input.dispatchEvent(new Event('change', { bubbles: true })))
  }
  // Shift+Enter or the button: the next piece. x² becomes the first one, on the interval that the graph was cut to
  function inPieces(k) {
    const [c, field] = [g.curves[k], fields[k]]
    const el = root.querySelectorAll('.gr-mf')[k]
    if (!field) return
    if (hasCases(c.f)) {
      if (!MatrixKeys.pieceAt(el)) {
        field.focus()
        field.moveToRightEnd()
        field.keystroke('Left')
      }
      return MatrixKeys.pieceAt(el) && MatrixKeys.nextPiece(field, el)
    }
    const brace = R.inBrace(c.f, varNow(), g.axes.yl, ownNow(c)) // 4t, t < 2 says already where it holds
    const [, head, body] = /^(.*?=)?(.*)$/s.exec(c.f)
    const unit = live.get(c.id)?.r?.units && g.axes.xu ? R.unitTex(g.axes.xu) : ''
    const end = (v) => (v ? String(v).replace('.', /\d\.\d/.test(body) ? '.' : ',') + unit : '0')
    const [from, to, x] = [c.from, c.to, varNow()]
    const on = from != null ? (to != null ? `${end(from)}\\le ${x}<${end(to)}` : `${x}\\ge ${end(from)}`) : to != null ? `${x}<${end(to)}` : ''
    note()
    Object.assign(c, { from: null, to: null })
    rewrite(k, brace ? brace.replace(/\\end\{cases\}$/, '\\\\&$&') : `${head || ''}\\begin{cases}${body}&${on}\\\\&\\end{cases}`, { quiet: true })
    for (const q of root.querySelectorAll('.gr-curve')[k].querySelectorAll('.gr-span input')) q.value = ''
    field.focus()
    field.moveToLeftEnd()
    nextPlace(field, el)
    say('Tab goes to the next place, Shift+Enter to the next piece.')
  }
  // the functions that are drawn on an interval of their own each, as one that can be named in the whole task
  const parts = () => g.curves.filter((c) => good(c) && (c.from != null || c.to != null)).map((c) => ({ c, f: c.f, from: c.from, to: c.to, at: live.get(c.id).r.at, units: Boolean(live.get(c.id).r.units) }))
  function unite() {
    const list = parts()
    if (!canJoin(list)) return
    const gone = new Set(list.slice(1).map((q) => q.c.id))
    const [keep, x] = [list[0].c, varNow()]
    const taken = new Set([...knownSet.map(([t]) => nameIn(t)), ...g.curves.filter((c) => !list.some((q) => q.c === c)).map((c) => live.get(c.id)?.r?.name)].filter(Boolean).map((n) => n.replace(/[{}]/g, '')))
    const letter = R.varOf(g.axes.yl) === g.axes.yl && g.axes.yl !== x ? g.axes.yl : 'f'
    let name = letter
    for (let n = 1; taken.has(name); n++) name = `${letter}_${n}`
    const f = joined(list, { name: R.paramTex(name), x, y: g.axes.yl, xu: g.axes.xu, exact: !plain })
    note()
    const to = (id) => (gone.has(id) ? keep.id : id)
    g.curves = g.curves.filter((c) => !gone.has(c.id))
    Object.assign(keep, { f, from: null, to: null })
    for (const p of g.pts) if (p[5] != null) p[5] = to(p[5])
    if (g.area) g.area.id = to(g.area.id)
    if (g.tan) g.tan.id = to(g.tan.id)
    if (g.geo) g.geo = G.rehang(g.geo, { curve: to }, null)
    sel = keep.id
    sync({ morph: false })
    panel()
    draw()
    say('One function now. It is known in the whole task when the graph is in your answer.')
  }
  // another formula in the same field, as one step of undo
  function rewrite(k, f, { morph = false, quiet = false } = {}) {
    const c = g.curves[k]
    if (!quiet) note()
    fields[k].latex(f)
    c.f = trimTex(fields[k].latex())
    root.querySelectorAll('.gr-f')[k].value = c.f
    sync({ morph })
    readings()
    lettersPanel()
    draw()
    fields[k].moveToRightEnd()
  }
  // z = x² + y² as a drawing for the 3D builder, its letters as their numbers, or null
  function spaceOf_(f, names) {
    const it = readSpace(R.relettered(f, Object.fromEntries([...names, ...Object.keys(g.par)].filter((n) => n.length === 1 && !'xyz'.includes(n)).map((n) => [n, `(${g.par[n].v})`]))))
    return it && !it.say ? F.clean({ v: 1, items: [{ id: 'sp', t: 'space', o: [{ ...it, id: 'i1' }] }] }) : null
  }
  // what else is on the graph goes into the answer first
  function toSpace(k) {
    const fig = live.get(g.curves[k].id)?.space
    if (!fig) return
    const rest = g.pts.some(ready) || g.geo || g.pics.length || g.curves.some((c, i) => i !== k && c.f.trim())
    if (rest) note(), g.curves.splice(k, 1), g.curves.length || g.curves.push(newCurve()), sync(), panel()
    else warned = true
    space = fig
    finish(Boolean(rest))
  }
  function giveUnit(k) {
    const offer = live.get(g.curves[k].id)?.offer?.is
    if (!offer) return
    if (offer.axis) {
      note(offer.axis + 'u')
      step = null
      return setUnit(offer.axis, offer.unit), panel(), keepSoon(), draw()
    }
    rewrite(k, offer.src, { morph: true })
    if (!touchFirst()) fields[k].focus()
  }
  // Enter writes the function shorter where it can, and goes on where it can't. Not where a unit stands in it: the letters
  // are only letters there
  const SLOW = 1500 // ms that Enter waits for an answer
  const simplest = new Map() // id -> the formula that has nothing left to make shorter
  const shortAsk = (k) => {
    const c = g.curves[k]
    if (!reckon || plain || !good(c) || live.get(c.id).err || simplest.get(c.id) === c.f || root.querySelectorAll('.gr-curve')[k]?.querySelector('.dq-unit, .dq-const')) return null
    return R.loose(c.f, varNow(), g.axes.yl, ownNow(c)) ? askFor(c.f) : null
  }
  let waits = null // goes on without the answer: who writes on after Enter writes in the next function
  function simplify(k, then) {
    if (waits) return waits()
    const unit = !plain && g.axes.u && good(g.curves[k]) && !live.get(g.curves[k].id).err && simplest.get(g.curves[k].id) !== g.curves[k].f && R.inOneUnit(g.curves[k].f, varNow(), g.axes.yl, ownNow(g.curves[k]))
    const short = unit && shorterIn(g.curves[k].f, unit, (tex) => R.read(tex, varNow(), g.axes.yl, values(), ownNow()).at)
    if (short) return rewrite(k, short), void simplest.set(g.curves[k].id, g.curves[k].f)
    const [c, work] = [g.curves[k], shortAsk(k)]
    if (!work) return then()
    const was = c.f
    let over = false
    const done = (answer) => {
      if (over) return
      over = true
      waits = null
      if (!root.isConnected || c.f !== was || g.curves[k] !== c) return
      const f = shorter(was, answer, (tex) => R.read(tex, varNow(), g.axes.yl, values(), ownNow()).at)
      if (f == null) return answer && simplest.set(c.id, was), then()
      rewrite(k, f)
      simplest.set(c.id, c.f)
    }
    waits = () => done()
    setTimeout(done, SLOW)
    reckon(work).then(done, () => done())
  }
  const nextCurve = (k) => {
    lettersPanel()
    if (g.curves[k].f.trim() && k === g.curves.length - 1) addCurve()
    else if (g.curves[k + 1]) focusCurve(k + 1)
  }

  const copyButton = copy ? `<button type="button" class="gr-copy" data-gr="copy" aria-label="Copy LaTeX">${ICON.copy}</button>` : ''
  function curvesPanel() {
    $('.gr-curves').innerHTML = g.curves.map((c, k) => `<div class="gr-curve" data-k="${k}">
      <button type="button" class="gr-dot" data-gr="hide" aria-label="${c.off ? 'Show this function' : 'Hide this function'}">${c.off ? ICON.shut : ICON.eye}</button>
      <div class="gr-line plain"><input class="gr-f" data-c="f" value="${esc(c.f)}" maxlength="${R.MAX_PIECES}" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="Function" translate="no"><span class="gr-mf math-editor-equation-field" translate="no"></span><span class="gr-ph" aria-hidden="true"></span></div>
      <button type="button" class="gr-x" data-gr="del-curve" aria-label="Remove this function">${ICON.x}</button>
      <span class="gr-err"></span>
      <div class="gr-want" hidden></div>
      <div class="gr-span"><span>from</span><input data-c="from" inputmode="text" autocomplete="off" value="${esc(shown(c.from))}" aria-label="The graph begins at"><span>to</span><input data-c="to" inputmode="text" autocomplete="off" value="${esc(shown(c.to))}" aria-label="The graph ends at"><button type="button" class="gr-copy gr-piece" data-gr="piece">${ICON.piece}<span>Piece</span></button>${copyButton}</div></div>`).join('')
    fields.length = 0
    root.querySelectorAll('.gr-curve').forEach(writeIn)
    $('[data-gr="curve"]').hidden = g.curves.length >= MAX_CURVES
    readings()
  }
  // the functions that the answer sets and this graph has not drawn: one press draws one
  const flatName = (tex) => tex.replace(/\\(?:left|right|mathrm|text)|[\s{}]/g, '')
  function knownPanel() {
    const box = $('.gr-known')
    const drawn = new Set(g.curves.map((c) => flatName(c.f).replace(/:?=.*$/, '')))
    const first = !g.curves.some((c) => c.f.trim()) && !g.pts.some(ready) && !g.geo
    const full = g.curves.length >= MAX_CURVES && g.curves.at(-1).f.trim()
    const list = full ? [] : R.functionsSet({ u: g.axes.u ? 1 : 0, set: knownSet }).filter((q) => !drawn.has(flatName(q.tex)) && (first || q.of === varNow())).slice(-6)
    const html = list.map((q) => `<button type="button" data-known="${esc(q.tex)}" aria-label="Draw ${esc(q.tex.replace(/\\(?:left|right)/g, ''))}">${mathHtml(q.tex)}</button>`).join('')
    if (box.h !== html) (box.h = html), (box.lastElementChild.innerHTML = html)
    box.hidden = !list.length
  }
  function drawKnown(tex) {
    note()
    step = null
    if (g.curves.at(-1).f.trim()) g.curves.push(newCurve())
    const c = g.curves.at(-1)
    c.f = tex
    sel = c.id
    sync()
    curvesPanel()
    lettersPanel()
    axesPanel()
    paper.focus({ preventScroll: true })
    keepSoon()
    draw()
  }
  // each function as it was understood, or what is wrong with it
  function readings() {
    root.querySelectorAll('.gr-curve').forEach((row, k) => {
      const c = g.curves[k]
      const L = live.get(c.id) || {}
      row.style.setProperty('--c', F.CURVE_COLORS[c.c])
      row.style.setProperty('--c-night', `var(--gr-c${c.c})`)
      const f = row.querySelector('.gr-f')
      const ph = row.querySelector('.gr-ph')
      const like = `${R.paramTex(g.axes.yl || 'y')} = 2${varNow()} + 1`
      if (ph.dataset.src !== like) (ph.dataset.src = like), (ph.innerHTML = `<span>such as</span> <span translate="no">${mathHtml(like)}</span>`)
      const err = L.err || (c.from != null && c.to != null && c.from >= c.to ? 'The start has to come before the end.' : '')
      row.classList.toggle('blank', !c.f.trim())
      row.classList.toggle('off', c.off)
      row.classList.toggle('cut', c.from != null || c.to != null)
      const box = row.querySelector('.gr-err')
      const wants = L.want?.length > 0
      const soft = L.err && L.soft
      if (writing !== c.id) L.pale = Boolean(L.err)
      else if (!L.err) L.pale = false
      row.classList.toggle('bad', Boolean(err) && !wants && !soft && !L.units)
      if (!wants) wantsNow(row, [])
      const units = !wants && L.units
      const twice = !err && !wants && L.r?.overlap && !c.off ? 'Two pieces overlap. The upper one counts there.' : !err && !wants && !c.off ? noteOf(L.r, L, c) || (arcOf(c) ? `Read as “a · ${arcOf(c)}”.` : '') : ''
      const told = wants ? '' : units ? unitsSaid(units, c) : err || twice
      box.classList.toggle('drawn', !told || told === twice)
      box.classList.toggle('told', !err || Boolean(soft || units))
      // the unit that an axis or one number lacks is there at a press
      const offer = units && !c.off ? offerOf(c, L) : null
      const deep = !c.off && L.err && L.space
      const say = deep ? 'This is a 3D graph.' : offer?.number ? `“${offer.number}” needs a unit.` : offer?.axis === 'x' ? `“${g.axes.xl}” can’t be in “${g.axes.xu}” here.` : told
      const press = !offer ? '' : offer.number ? `${offer.number} ${offer.unit}` : `${g.axes[offer.axis + 'l']} (${offer.unit})`
      const see = say === 'This is out of sight.' && L.unseen && good(c)
      const arc = say.startsWith('Read as') ? arcOf(c) : ''
      const now = say + press + Boolean(deep)
      if (box.dataset.en !== now && say && writing === c.id) {
        // (another thing is wrong now: that waits for the pause, and what was said before is gone)
        box.dataset.en = box.textContent = ''
        row.classList.remove('bad')
        return f.removeAttribute('aria-invalid')
      }
      if (box.dataset.en !== now) {
        box.dataset.en = now
        box.textContent = say
        if (offer) box.insertAdjacentHTML('beforeend', ` <button type="button" data-gr="unit" translate="no">${esc(press)}</button>`)
        if (deep) box.insertAdjacentHTML('beforeend', ' <button type="button" data-gr="solid">Open it in 3D?</button>')
        if (see) box.insertAdjacentHTML('beforeend', ' <button type="button" data-gr="see">Show it</button>')
        if (arc) box.insertAdjacentHTML('beforeend', ` <button type="button" data-gr="arc" translate="no">arc${arc}</button>`)
      }
      f.toggleAttribute('aria-invalid', Boolean(err) && !wants && !soft)
    })
    $('.gr-joins').hidden = !canJoin(parts())
    knownPanel()
    ownSay()
    bar()
  }

  // what the graph of an integral without limits is, and a formula that asks for more than a page can do
  const noteOf = (r, L, c) => {
    if (L.unseen && !r?.plane) return 'This is out of sight.'
    if (!r?.plane) return workNote(r)
    if (L.unseen) return 'Nothing of this is in sight.'
    const q = r.plane
    if (q.kind !== 'path' || (c.from != null && c.to != null)) return ''
    const n = (v) => (q.round && v ? `${Math.round(v / Math.PI)}π` : F.tickText(p6(v)))
    return `“${q.letter}” goes from ${c.from == null ? n(q.lo) : F.tickText(c.from)} to ${c.to == null ? n(q.hi) : F.tickText(c.to)}.`
  }
  // is anything of an equation in the view? Looked at when the view has come to rest
  let sightTimer = 0
  function sightSoon() {
    clearTimeout(sightTimer)
    if (g.curves.some((c) => live.get(c.id)?.r)) sightTimer = setTimeout(sight, 450)
  }
  function sight() {
    if (!root.isConnected) return
    if (drag || dest || playing) return sightSoon()
    let other = false
    for (const c of g.curves) {
      const L = live.get(c.id)
      const seen = L?.r?.plane && !c.off && pap.planes.get(L.r.plane)
      const plainOne = L?.r && !L.err && !L.r.plane && !c.off && c.f.trim() && !Number.isNaN(L.r.vertical)
      const unseen = plainOne ? outOfSight(c) : Boolean(seen && L.p >= 1 && !seen.lines.length && !seen.fill.length)
      if (plainOne && good(c) && alone(c)) {
        if (hardlyInSight(c)) return
        if (unseen) return bringIn(c)
      }
      other ||= Boolean(L) && unseen !== Boolean(L.unseen)
      if (L) L.unseen = unseen
    }
    if (other) readings()
  }
  const workNote = (r) => (r?.work?.out ? 'This takes too long to work out, so parts of it are missing.' : r?.from != null ? `Without limits the integral begins from 0 at “${varNow()} = ${r.from}”.` : '')
  const offerOf = (c, L) => {
    if (L.offer?.of !== L.key) {
      const all = [c.f, varNow(), g.axes.yl, values(), ownNow(c)]
      L.offer = { of: L.key, is: R.axisOffer(...all) || R.unitOffer(...all) }
    }
    return L.offer.is
  }
  // why a function with units isn't drawn
  function unitsSaid(u, c) {
    if (c.off) return ''
    if (u.odd) return `The graph doesn’t know the unit “${u.odd}”.`
    if (u.where === 'piece') return u.mixed.every(Boolean) ? `One piece is in “${u.mixed[0]}” and another in “${u.mixed[1]}”.` : `One piece is in “${u.mixed.find(Boolean)}” and another has no unit.`
    if (u.where === 'sides') return u.mixed.every(Boolean) ? `One side is in “${u.mixed[0]}” and the other in “${u.mixed[1]}”.` : `One side is in “${u.mixed.find(Boolean)}” and the other has no unit.`
    if (u.axis && !u.mixed) return `“${g.axes[u.axis + 'l']}” is in “${u.unit || '1'}” here, but the axis is in “${g.axes[u.axis + 'u']}”.`
    if (u.where === 'border') return `Write where the pieces hold in “${g.axes.xu || u.mixed.find(Boolean)}”.`
    if (u.mixed) return u.mixed.every(Boolean) ? `“${u.mixed[0]}” and “${u.mixed[1]}” can’t be added.` : `“${u.mixed.find(Boolean)}” can’t be added to a number without a unit.`
    return u.unit ? `This is in “${u.unit}”, but the axis is in “${g.axes.yu}”.` : `This has no unit, but the axis is in “${g.axes.yu}”.`
  }
  // a letter without a value gets a slider only when it is asked for. The offer stands where the ends of the graph do, so
  // nothing moves
  // "asin x" is a times sin x, as in the calculator. Who meant arcsin sees how it was read and has the other one press away
  const ARC = /(^|[^A-Za-z\\])a\s*\\(sin|cos|tan)(?![a-z])/
  const written = new Set() // ids of the functions that were written now
  const products = new Set() // and of those whose a got its slider: that says it
  const arcOf = (c) => (written.has(c?.id) && !products.has(c.id) && ARC.exec(c.f)?.[2]) || ''
  function toArc(k) {
    rewrite(k, g.curves[k].f.replace(ARC, '$1\\arc$2 '), { morph: true })
    if (!touchFirst()) fields[k].focus()
  }
  function wantsNow(row, names) {
    const box = row.querySelector('.gr-want')
    const arc = names.includes('a') ? arcOf(g.curves[row.dataset.k]) : ''
    if (box.dataset.of === names.join() + arc) return
    box.dataset.of = names.join() + arc
    box.hidden = !names.length
    row.classList.toggle('wants', names.length > 0)
    box.innerHTML = names.length ? `<span>Add a slider</span>${names.map((n) => `<button type="button" data-gr="letter" data-n="${esc(n)}" translate="no">${mathHtml(R.paramTex(n))}</button>`).join('')}${names.length > 1 ? '<button type="button" data-gr="letter">All</button>' : ''}${arc ? `<span>or</span><button type="button" data-gr="arc" translate="no">arc${arc}</button>` : ''}` : ''
  }
  function addLetters(names) {
    note()
    if (names.includes('a')) for (const c of g.curves) if (ARC.test(c.f)) products.add(c.id)
    for (const n of names) g.par[n] ??= { v: 1, min: -5, max: 5 }
    sync()
    readings()
    lettersPanel()
    draw()
  }
  // ---- the panel: a slider for every letter that has one
  let lettersTimer = 0
  let cycle = null // the letter that runs by itself
  const lettersNow = () => [...new Set(g.curves.flatMap((c) => (c.off ? [] : live.get(c.id)?.names || [])))]
  // while a name such as sin is being typed, its letters are not letters yet
  function lettersSoon() {
    clearTimeout(lettersTimer)
    lettersTimer = setTimeout(lettersPanel, 450)
  }
  function lettersPanel() {
    clearTimeout(lettersTimer)
    root.querySelectorAll('.gr-curve').forEach((row, k) => wantsNow(row, live.get(g.curves[k]?.id)?.want || []))
    const box = $('.gr-letters')
    const names = lettersNow()
    if (box.dataset.of !== names.join()) {
      box.dataset.of = names.join()
      if (cycle && !names.includes(cycle.n)) endCycle()
      box.innerHTML = names.map((n) => `<div class="gr-letter" data-l="${esc(n)}"><label><span class="gr-n">${mathHtml(`${R.paramTex(n)} =`)}</span><input data-v="value" inputmode="text" autocomplete="off" aria-label="Value of “${esc(n)}”"></label><input type="range" data-v="slide" aria-label="${esc(n)}"><button type="button" class="gr-x" data-gr="cycle" aria-pressed="false" aria-label="Run through the values">${ICON.play}</button></div>`).join('')
      for (const r of box.querySelectorAll('input[type="range"]')) dressSlider(r)
    }
    letterValues()
  }
  // the student's own solution, put into both sides of an equation (public/graphcheck.js)
  function ownSay() {
    if (!plain) return
    const [eq, at] = root.querySelectorAll('[data-own]')
    const name = mathHtml(`${R.paramTex(varNow())} =`)
    if ($('.gr-own-x').dataset.is !== varNow()) ($('.gr-own-x').dataset.is = varNow()), ($('.gr-own-x').innerHTML = name)
    const given = g.curves.filter(good).map((c) => ({ name: live.get(c.id).r.name, at: live.get(c.id).r.at })).filter((q) => q.name)
    const got = check(eq.value, at.value, { x: varNow(), y: g.axes.yl || 'y', values: values(), given, own: ownNow() })
    const n = (v) => F.tickText(Number(v.toPrecision(5)))
    const said = !got ? 'Each side is worked out with your number.' : got.error || (got.same === 'yes' ? `Equal: both sides are ${n(got.left)}.` : `${got.same === 'nearly' ? 'Nearly equal' : 'Not equal'}: ${n(got.left)} and ${n(got.right)}.`)
    const box = $('.gr-own-say')
    if (box.dataset.en !== said) (box.dataset.en = said), (box.textContent = said), (box.dataset.same = got?.same || '')
  }
  function letterValues() {
    ownSay()
    for (const row of root.querySelectorAll('.gr-letter')) {
      const q = g.par[row.dataset.l]
      if (!q) continue
      const [text, slide] = row.querySelectorAll('input')
      if (text !== document.activeElement) text.value = shown(q.v)
      if (+slide.min !== q.min || +slide.max !== q.max || !slide.step) Object.assign(slide, { min: q.min, max: q.max, step: F.gridStep((q.max - q.min) / 20) })
      if (+slide.value !== q.v) slide.value = q.v
    }
  }
  function setLetter(n, v) {
    g.par[n].v = p6(v)
    sync({ morph: false })
    readings()
    areaValues()
    tanValues()
    draw()
  }
  // a value that was typed gets a slider that reaches around it
  function reachFor(q) {
    const a = Math.abs(q.v)
    if (q.v <= q.max && q.v >= q.min && !(a && a < q.max / 50)) return
    const m = F.gridStep(a * 20)
    q.max = m
    q.min = -m
  }
  function endCycle() {
    if (cycle?.w) stop(cycle.w)
    cycle = null
    root.querySelectorAll('[data-gr="cycle"]').forEach((b) => (b.setAttribute('aria-pressed', 'false'), (b.innerHTML = ICON.play)))
  }
  function cycleLetter(n, button) {
    const same = cycle?.n === n
    endCycle()
    if (same || still()) return
    note()
    const { min, max, v } = g.par[n]
    const s = F.gridStep((max - min) / 20)
    // a wave through all of them, from where it stands
    const phase = Math.asin(clamp((2 * (v - min)) / (max - min) - 1, -1, 1))
    cycle = { n }
    const round = (from) => {
      if (cycle?.n !== n || !root.isConnected) return
      cycle.w = tween(6000, (k) => {
        setLetter(n, Math.round((min + ((max - min) * (1 + Math.sin(from + 2 * Math.PI * k))) / 2) / s) * s)
        letterValues()
      }, { ease: (k) => k, done: () => round(from) })
    }
    round(phase)
    button.setAttribute('aria-pressed', 'true')
    button.innerHTML = ICON.pause
  }

  // ---- the panel: the area
  function areaPanel() {
    const A = g.area
    $('.gr-area').innerHTML = A ? `<span>Area from</span><input data-s="from" inputmode="text" autocomplete="off" value="${esc(shown(A.from))}" aria-label="The area begins at"><span>to</span><input data-s="to" inputmode="text" autocomplete="off" value="${esc(shown(A.to))}" aria-label="The area ends at"><b class="gr-size"></b><button type="button" class="gr-x" data-gr="del-area" aria-label="Remove this area">${ICON.x}</button>` : ''
    $('.gr-found').hidden = !g.area && !g.tan
    areaValues()
  }
  function areaValues() {
    const box = $('.gr-area .gr-size')
    if (!box || !g.area) return
    for (const k of ['from', 'to']) {
      const i = $(`[data-s="${k}"]`)
      if (i !== document.activeElement) i.value = shown(g.area[k])
    }
    const c = g.curves.find((q) => q.id === g.area.id)
    const T = g.area.id === 'pts' ? lines() : null
    const v = T ? under(T, Math.max(g.area.from, T.from), Math.min(g.area.to, T.to)) : good(c) ? F.integral(live.get(c.id).r.at, Math.max(g.area.from, c.from ?? -Infinity), Math.min(g.area.to, c.to ?? Infinity)) : NaN
    box.innerHTML = Number.isFinite(v) ? mathHtml(`= ${F.tickText(Number(v.toPrecision(4)))}`) + (F.areaUnit(g.axes) ? `<span class="gr-u" translate="no">${esc(raised(F.areaUnit(g.axes)))}</span>` : '') : ''
  }

  // ---- the panel: the tangent
  function tanPanel() {
    $('.gr-tan').innerHTML = g.tan ? `<span>Tangent at</span><input data-t="x" inputmode="text" autocomplete="off" value="${esc(shown(g.tan.x))}" aria-label="The tangent touches at"><button type="button" class="gr-x" data-gr="del-tan" aria-label="Remove the tangent">${ICON.x}</button><b class="gr-size"></b>` : ''
    $('.gr-found').hidden = !g.area && !g.tan
    tanValues()
  }
  function tanValues() {
    const box = $('.gr-tan .gr-size')
    if (!box || !g.tan) return
    const i = $('[data-t="x"]')
    if (i !== document.activeElement) i.value = shown(g.tan.x)
    const c = g.tan.id === 'pts' ? graphOf('pts') : g.curves.find((q) => q.id === g.tan.id)
    const f = g.tan.id === 'pts' ? c?.at : good(c) && live.get(c.id).r.at
    const inside = f && g.tan.x >= (c.from ?? -Infinity) && g.tan.x <= (c.to ?? Infinity)
    const k = inside ? F.slopeAt(f, g.tan.x, g.axes) : null
    box.classList.toggle('none', k == null)
    if (k == null) return (box.textContent = 'The graph has no tangent here.')
    const slope = F.near0(k, g.axes)
    box.innerHTML = lineHtml(slope, f(g.tan.x) - slope * g.tan.x)
  }

  // ---- the panel: points, in the spreadsheet's grid (public/sheetgrid.js)
  let grid = null
  const heads = ['', '', 'Name'] // (the grid reads them again whenever it is made anew)
  let quiet = false // the grid is being told something
  const tellGrid = (does) => {
    quiet = true
    does()
    quiet = false
  }
  const inGrid = () => $('.gr-pts').contains(document.activeElement)
  function mountGrid() {
    grid = gridOf($('.gr-pts'), {
      sheet: sheetOf(g.pts), comma: true, cols: 3, rows: MAX_POINTS, heads, labels: ['Horizontal coordinate', 'Vertical coordinate', 'Name of the point'], history: false,
      change: takeSheet, removed: takeOut, writes: tryCell,
      chosen(at) {
        if (quiet || !inGrid() || chosen === at.r) return
        chosen = ready(g.pts[at.r] || []) ? at.r : -1
        draw()
      },
    })
    // on a phone the paper needs the room; another width moves the field over its cell
    let wide = 0
    new ResizeObserver(([e]) => {
      if (e.contentRect.width === wide) return
      wide = e.contentRect.width
      tellGrid(() => grid.size({ rows: small() ? 2 : 5 }))
    }).observe($('.gr-pts'))
    grid.size({ rows: small() ? 2 : 5 })
  }
  // A cell is being written: its point goes along, and is where it was again when the cell is left as it was. loan: the
  // row as the grid has it
  let loan = null
  const steady = () => (loan ? g.pts.flatMap((p, k) => (k !== loan.k ? [p] : loan.p ? [loan.p] : [])) : g.pts)
  function tryCell(sheet) {
    if (loan) g.pts = steady()
    loan = null
    const k = sheet ? grid.chosen().r1 : -1
    const at = sheet && cellsOf(sheet)
    const p = sheet && [0, 1].map((i) => (typeof at(i, k).v === 'number' ? p6(at(i, k).v) : null))
    if (sheet && p.every((v) => v != null) && k <= g.pts.length) {
      const was = g.pts[k]
      loan = { k, p: was }
      g.pts = g.pts.slice()
      g.pts[k] = [...p, was?.[2] || '', '', '', ...(was || []).slice(5)]
      if (g.pts[k][5] != null) g.pts[k][5] = null
    }
    draw()
  }
  // what was written in the grid: each row is a point
  function takeSheet(sheet) {
    if (loan) g.pts = steady()
    loan = null
    note()
    const at = grid.values()
    const rows = Math.max(0, ...(sheet?.c || []).map((c) => c.length))
    const old = g.pts
    const where = g.geo && G.placesOf(g.geo, { pts: old, curve: (id) => live.get(id)?.now })
    g.pts = Array.from({ length: rows }, (_, k) => {
      const text = [0, 1].map((i) => sheet.c[i]?.[k] || '')
      const p = [0, 1].map((i) => (typeof at(i, k).v === 'number' ? p6(at(i, k).v) : null))
      const typed = text.map((t) => (/^=/.test(t) ? '' : t.replace('.', ',')))
      const was = old[k]
      // (one that did not move stays on its function)
      const on = was && was[0] === p[0] && was[1] === p[1] && was[5] != null ? [was[5]] : was?.[6] || was?.[7] ? [null] : []
      if (was?.[6] || was?.[7]) on.push(Boolean(was[6]), Boolean(was[7]))
      return [...p, String(sheet.c[2]?.[k] || '').slice(0, 12), ...typed, ...on]
    })
    if (g.geo) g.geo = G.rehang(g.geo, { pt: (i) => (g.pts[i] && ready(g.pts[i]) ? i : null) }, where)
    if (g.pts[chosen] == null) chosen = -1
    nameColumn()
    shorten()
    throughPanel()
    draw()
    makeRoom(g.pts.filter((p, k) => p[0] !== old[k]?.[0] || p[1] !== old[k]?.[1]))
  }
  const nameColumn = () => grid.hide(2, !g.names && !g.pts.some((p) => p[2]))
  function pointsPanel() {
    if (!grid) mountGrid()
    root.querySelectorAll('.gr-pts thead th[data-c]').forEach((th, i) => {
      const [l, u] = [[g.axes.xl, g.axes.xu], [g.axes.yl, g.axes.yu]][i] || []
      if (i < 2) th.firstElementChild.innerHTML = heads[i] = `<span translate="no">${mathHtml(R.paramTex(l || ''))}${u ? `<span class="gr-u">(${esc(raised(u))})</span>` : ''}</span>`
    })
    nameColumn()
    pointValues()
    markRow()
    throughPanel()
  }
  // Points and Axes fold away, and stay so in the next graph
  function fold(key, on, keep = true) {
    const button = $(`[data-fold="${key}"]`)
    if (!button) return
    button.setAttribute('aria-expanded', String(!on))
    button.closest('section').classList.toggle('folded', on)
    if (!keep) return
    const all = foldedParts()
    all[on ? 'add' : 'delete'](key)
    try {
      localStorage.setItem(FOLDED, JSON.stringify([...all]))
    } catch {}
  }
  for (const key of foldedParts()) fold(key, true, false)
  // the row being written in is taller: left at the press, it would pull the headings away from under the pointer
  $('.gr-side').addEventListener('mousedown', (e) => e.target.closest('header button, .gr-want button') && e.preventDefault())
  // the point that is chosen on the paper is the chosen row
  const markRow = () => {
    root.querySelectorAll('.gr-pts tbody tr').forEach((r, k) => r.classList.toggle('sel', k === chosen))
    if (chosen >= 0 && !inGrid()) tellGrid(() => grid.choose(0, chosen, { focus: false }))
    leaveButton()
  }
  // a long list is a few rows that fade out, so that what is done with the points stands right under it
  let allPoints = false
  function shorten() {
    const n = g.pts.filter(ready).length
    const long = n > 5
    $('.gr-pts').classList.toggle('few', long && !allPoints)
    const short = $('[data-short="points"]')
    if (short) short.textContent = n ? (n === 1 ? '1 point' : `${n} points`) : ''
    const b = $('.gr-all')
    b.hidden = !long
    b.setAttribute('aria-expanded', String(allPoints))
    const text = allPoints ? 'Fewer points' : `All ${n} points`
    // (written anew under a press, by the cell that ends then, it would lose the click)
    if (b.dataset.said !== text) b.innerHTML = `<span>${(b.dataset.said = text)}</span>${ICON.down}`
  }
  const pointValues = () => grid && (shorten(), tellGrid(() => grid.set({ ...sheetOf(steady()), ...(KINDS[g.through] ? { f: { x: 0, y: 1, k: 'line', s: g.pts.flatMap((p, k) => (p[6] ? [k] : [])).join('~') || undefined } } : {}) })))

  // ---- what goes through the points: one button holds every kind, in an order that says nothing about them
  let kindsOpen = false
  // what is asked for now and then is folded; what is in use stays in sight (.used)
  let optsOpen = false
  function throughPanel() {
    const has = g.pts.filter(ready).length >= 2
    const way = g.through
    const now = $('.gr-fits-now')
    now.hidden = !has
    now.innerHTML = `${ICON.fit}<span>${way === 'none' ? 'Fit a curve' : JOINS[way] || KINDS[way].name}</span>`
    const kind = (id, name) => `<button type="button" data-through="${id}" aria-pressed="${way === id}">${name}</button>`
    $('.gr-through').innerHTML = has
      ? `<button type="button" class="gr-pick" data-gr="kinds" aria-expanded="${kindsOpen}">${ICON.fit}<span>${way === 'none' ? 'Fit a curve' : JOINS[way] || KINDS[way].name}</span>${ICON.down}</button>
        <div class="gr-ways"${kindsOpen ? '' : ' hidden'}><div role="group" aria-label="Fit a curve">${Object.entries(KINDS).map(([id, q]) => (id === 'origin' ? '' : kind(id, q.name))).join('')}</div><h4>Only join the points</h4><div role="group" aria-label="Only join the points">${Object.entries(JOINS).map(([id, name]) => kind(id, name)).join('')}</div>${way === 'none' ? '' : `<div>${kind('none', 'No curve')}</div>`}</div>
        ${KINDS[way] ? `<div class="gr-fit"></div><div class="gr-near"></div><div class="gr-label"><button type="button" class="gr-copy" data-gr="label" aria-pressed="false">${ICON.label}<span>Show on the graph</span></button><div class="gr-says" role="group" aria-label="What stands on the graph" hidden></div></div>` : ''}`
      : ''
    const check = (a, name, on) => `<label class="gr-check gr-opt${on ? ' used' : ''}"><input type="checkbox" data-a="${a}"${on ? ' checked' : ''}><span>${name}</span></label>`
    if (g.pts.some(ready)) $('.gr-through').insertAdjacentHTML('beforeend', `${has && canPin(way) ? `<div class="gr-pins" role="group" aria-label="The fit goes through"><button type="button" class="gr-copy" data-gr="pin-o" aria-pressed="false">Through the origin</button><button type="button" class="gr-copy" data-gr="pin-pt" aria-pressed="false">Through a point</button></div>` : ''}<div class="gr-foot"><button type="button" class="gr-copy gr-opts" data-gr="opts" aria-expanded="${optsOpen}"><span>Options</span>${ICON.down}</button>${has && KINDS[way] ? copyButton : ''}</div>
        ${has && way !== 'none' ? `<div class="gr-span gr-opt"><span>from</span><input data-w="from" inputmode="text" autocomplete="off" aria-label="The graph begins at"><span>to</span><input data-w="to" inputmode="text" autocomplete="off" aria-label="The graph ends at"></div>` : ''}
        ${has && KINDS[way] ? `<button type="button" class="gr-copy gr-leave gr-opt" data-gr="leave"></button><div class="gr-terms gr-opt${g.fix ? ' used' : ''}" role="group" aria-label="Terms of the equation"></div>` : ''}
        ${has && way === 'line' ? check('slope', 'Write its slope', g.slope) : ''}
        ${check('names', 'Write names and coordinates', g.names === true)}
        ${check('only', 'Write only the names', g.names === 'only')}`)
    cutValues()
    leaveButton()
    fitNow()
  }
  // a point that is off can be left out of the fit; it stays on the graph as a ring
  function leaveButton() {
    const b = $('.gr-leave')
    b?.classList.toggle('used', ready(g.pts[chosen] || []))
    if (b) b.innerHTML = `<span>${g.pts[chosen]?.[6] ? 'Take this point back into the fit' : 'Leave a point out of the fit'}</span>`
  }
  // the fit has to go through the origin, or through the chosen point; the same press again lets it go
  function pinTo(what) {
    const p = g.pts[chosen]
    const let_ = what === 'o' ? g.pin === 'o' : g.pin && g.pin !== 'o' && (!p || !ready(p) || p[7])
    if (what === 'pt' && !let_ && (!p || !ready(p))) return say('Choose the point first: press it on the graph or in the table.', true)
    note()
    for (const q of g.pts) if (q[7]) q[7] = false
    g.pin = let_ ? null : what
    if (g.pin === 'pt') p[7] = true
    areaValues()
    tanValues()
    fitNow()
    draw()
  }
  function leaveOut() {
    const p = g.pts[chosen]
    if (!p || !ready(p)) return say('Choose the point first: press it on the graph or in the table.', true)
    note()
    p[6] = !p[6]
    pointValues()
    leaveButton()
    areaValues()
    tanValues()
    fitNow()
    draw()
  }
  // the ends of the graphs in their fields; the one that is being typed in stays as it is
  function cutValues() {
    const put = (el, v) => el && el !== document.activeElement && (el.value = shown(v))
    root.querySelectorAll('.gr-curve').forEach((row, k) => {
      for (const e of ['from', 'to']) put(row.querySelector(`[data-c="${e}"]`), g.curves[k][e])
      row.classList.toggle('cut', g.curves[k].from != null || g.curves[k].to != null)
    })
    for (const e of ['from', 'to']) put($(`[data-w="${e}"]`), g.cut[e])
    $('.gr-through .gr-span')?.classList.toggle('used', g.cut.from != null || g.cut.to != null)
  }
  // the equation of a function or of the fit, for the clipboard
  async function copyTex(k) {
    const c = g.curves[k]
    const y = c ? R.paramTex(g.axes.yl || 'y') : nameTex(g.axes.yl)
    const right = c ? trimTex(R.fieldTex(c.f, varNow(), g.axes.yl)) : fitOf(g.through, fitPts()) && onAxis(g.axes.xl, (x) => texOf(fitOf(g.through, fitPts()), x))
    if (!right || !copy) return
    const did = await copy(right.includes('=') ? right : `${y}=${right}`)
    say(did ? 'Copied. Paste it in the answer, the calculator or a function here.' : 'Could not copy: the browser did not allow it.', !did)
  }
  async function copyNear(id) {
    const pts = fitPts()
    const v = nearness(g.through, pts, atOf(fitOf(g.through, pts)), pinNow() || g.fix)[id]
    if (!copy) return
    const did = await copy(`${id === 'r' ? 'r' : 'R^{2}'}=${nearText(v).replace('.', '{,}')}`)
    say(did ? 'Copied. Paste it in the answer.' : 'Could not copy: the browser did not allow it.', !did)
  }
  // a straight line as a formula, and its slope with the unit
  function lineHtml(k, b) {
    const n = (v) => F.tickText(Number(v.toPrecision(3)) + 0)
    const per = F.slopeUnit(g.axes)
    const [slope, end] = [n(k), n(Math.abs(b))]
    const parts = [slope === '0' ? '' : `${{ 1: '', '−1': '−' }[slope] ?? slope}${onAxis(g.axes.xl, (x) => x)}`, end === '0' || Math.abs(b) < (g.axes.ymax - g.axes.ymin) * 1e-6 ? '' : end]
    const right = parts[0] && parts[1] ? `${parts[0]} ${b < 0 ? '−' : '+'} ${parts[1]}` : parts[0] || (parts[1] ? (b < 0 ? '−' : '') + parts[1] : '0')
    return mathHtml(`${nameTex(g.axes.yl)} = ${right}`) + (per ? `<span class="gr-u">${esc(slope)} ${esc(raised(per))}</span>` : '')
  }
  // a long one is written smaller rather than on two lines
  const fitting = (box, size) => {
    box.style.fontSize = ''
    if (box.scrollWidth > box.clientWidth) box.style.fontSize = Math.max(11.5, Math.floor((2 * size * box.clientWidth) / box.scrollWidth) / 2) + 'px'
  }
  // what stands on the graph with the fit: one button brings its equation, and each thing beside it is a press
  let saysWas = null
  function labelValues(fit, near) {
    const box = $('.gr-label')
    if (!box) return
    box.hidden = !fit
    box.firstElementChild.setAttribute('aria-pressed', String(Boolean(g.eq)))
    const row = $('.gr-says')
    row.hidden = !g.eq || !fit
    if (row.hidden) return
    const list = sayings(fit, near, axesNow())
    const words = { eq: '<span>Equation</span>', form: '<span>With letters</span>' }
    const html = list.map((q) => `<button type="button" data-say="${q.id}">${words[q.id] || mathHtml(q.left)}</button>${q.id === 'form' ? '<i></i>' : ''}`).join('')
    if (row.h !== html) (row.h = html), (row.innerHTML = html)
    for (const b of row.querySelectorAll('button')) b.setAttribute('aria-pressed', String(g.eq.includes(b.dataset.say)))
  }
  function sayOn(id) {
    note()
    if (id) g.eq = cleanSays((g.eq || []).includes(id) ? g.eq.filter((q) => q !== id) : [...(g.eq || []), id])
    else if (g.eq) (saysWas = g.eq), (g.eq = null)
    else g.eq = saysWas || ['eq']
    if (!g.eq) g.eqAt = null
    fitNow()
    draw()
  }
  // the numbers of the fit under Options: one that is typed stays as it is, a term can be left out, and the rest is fitted
  function termValues(fit) {
    const box = $('.gr-terms')
    if (!box) return
    const way = g.through
    const letters = fitLetters({ k: way, c: [] }, axesNow())
    const html = `<div class="gr-form"><span>Terms of the equation</span>${mathHtml(`${nameTex(g.axes.yl)} = ${onAxis(g.axes.xl, (x) => formOf({ k: way, c: letters }, x, letters))}`)}</div>` + letters.map((l, i) => `<div class="gr-term"><label><span class="gr-n">${mathHtml(`${l} =`)}</span><input data-term="${i}" inputmode="text" autocomplete="off" aria-label="Value of ${esc(l)}"></label>${canLeave(way, i) ? `<button type="button" class="gr-copy" data-leave="${i}" aria-pressed="false">Leave out</button>` : ''}</div>`).join('')
    if (box.h !== html) (box.h = html), (box.innerHTML = html)
    box.classList.toggle('used', Boolean(g.fix))
    box.querySelectorAll('input').forEach((el, i) => {
      const v = g.fix?.[i] ?? null
      const out = v === 0 && canLeave(way, i)
      el.placeholder = out ? '0' : fit ? shown(Number(fit.c[i].toPrecision(4))) : ''
      if (el !== document.activeElement) el.value = out ? '' : shown(v)
      el.classList.toggle('held', v !== null && !out)
      el.closest('.gr-term').classList.toggle('out', out)
      el.closest('.gr-term').querySelector('button')?.setAttribute('aria-pressed', String(out))
    })
  }
  function setTerm(i, v) {
    const all = g.fix ? [...g.fix] : fitLetters({ k: g.through, c: [] }, axesNow()).map(() => null)
    all[i] = v
    g.fix = cleanFix(g.through, all)
    areaValues()
    tanValues()
    fitNow()
    draw()
  }
  function fitNow() {
    bar()
    if (g.area?.id === 'pts') areaValues()
    if (g.tan?.id === 'pts') tanValues()
    const box = $('.gr-fit')
    const top = $('.gr-fits')
    const pts = fitPts()
    const fit = KINDS[g.through] && pts.length ? fitOf(g.through, pts) : null
    // the fit is a function of the graph too: it stands with them, above the ones that are written
    if (Boolean(fit) !== Boolean(top.firstChild)) top.innerHTML = fit ? `<span class="gr-ink" aria-hidden="true"></span><button type="button" class="gr-eq" data-gr="copy" translate="no"></button><button type="button" class="gr-x" data-gr="no-fit" aria-label="Remove the fit">${ICON.x}</button>` : ''
    if (!box) return
    const near = fit && nearNow(fit)
    termValues(fit)
    labelValues(fit, near)
    const said = (id, tex, v) => `<button type="button" class="gr-copy" data-gr="near" data-near="${id}" translate="no" aria-label="Copy ${id === 'r' ? 'r' : 'R²'}">${mathHtml(`${tex} = ${nearText(v).replace('.', '{,}')}`)}</button>`
    const html = near ? said('r2', 'R^{2}', near.r2) + (near.r == null ? '' : said('r', 'r', near.r)) : ''
    const row = $('.gr-near')
    if (row.h !== html) (row.h = html), (row.innerHTML = html)
    const pinned = { 'pin-o': g.pin === 'o', 'pin-pt': Boolean(g.pin && g.pin !== 'o' && pinNow()) }
    for (const b of root.querySelectorAll('.gr-pins button')) b.setAttribute('aria-pressed', String(pinned[b.dataset.gr]))
    $('.gr-through .gr-span [data-gr="copy"]')?.toggleAttribute('hidden', !fit)
    if (!fit) return (box.innerHTML = `<span class="gr-why">${whyNot(g.through, pts, pinNow(), g.fix)}</span>`)
    const [a, b = 0] = fit.c
    const eq = mathHtml(`${nameTex(g.axes.yl)} = ${onAxis(g.axes.xl, (x) => texOf(fit, x, 3))}`)
    box.innerHTML = `<button type="button" class="gr-eq" data-gr="copy" translate="no">${fit.k === 'line' ? lineHtml(a, b) : eq}</button>`
    top.children[1].innerHTML = eq
    fitting(box.firstChild, 16)
    fitting(top.children[1], 18)
  }
  const removePoint = (k) => removePoints(k, k)
  const removePoints = (from, to) => takeOut(Array.from({ length: to - from + 1 }, (_, k) => from + k))
  function takeOut(list) {
    list = list.filter((k) => k < g.pts.length)
    if (!list.length) return
    note()
    pen.letGo()
    takePoints(list)
  }
  function takePoints(list) {
    if (nest && list.some((k) => k < nest.fixed)) {
      say('A point of the table is removed in the table.', true)
      list = list.filter((k) => k >= nest.fixed)
      if (!list.length) return
    }
    const out = new Set(list)
    const to = new Map([...g.pts.keys()].filter((k) => !out.has(k)).map((k, i) => [k, i]))
    if (g.geo) g.geo = G.rehang(g.geo, { pt: (i) => to.get(i) ?? null }, G.placesOf(g.geo, { pts: g.pts, curve: (id) => live.get(id)?.now }))
    g.pts = g.pts.filter((_, k) => !out.has(k))
    chosen = -1
    pointsPanel()
    draw()
  }

  // several points go along together, from where they were
  function movePoints(list) {
    if (!list.length) return
    for (const [k, x, y] of list) {
      const q = g.pts[k]
      const was = [q[0], q[1]]
      ;[q[0], q[1]] = [p6(x), p6(y)]
      holdOn(q)
      slide('p' + k, was, q)
    }
    pointValues()
    fitNow()
  }
  // the eraser went over a graph: a piece of it can only go when it becomes a drawing. Nothing has to be answered:
  // whoever goes on leaves it whole
  let turning = null
  function askTurn(ids) {
    turning?.remove()
    turning = null
    if (!ids) return
    turning = document.createElement('div')
    turning.className = 'gr-turn'
    turning.setAttribute('role', 'group')
    turning.setAttribute('aria-label', 'Make the graph a drawing?')
    turning.innerHTML = '<p><b>Make the graph a drawing?</b><span>Then only the piece you rubbed goes, but the graph has no equation any more.</span></p><button type="button" class="btn small primary" data-gr="turn">Make it a drawing</button><button type="button" class="btn small" data-gr="spare">Keep the graph</button>'
    say()
    $('.gr-dock').prepend(turning)
  }
  function dropFit() {
    g.through = 'none'
    g.fix = null
    g.cut = { from: null, to: null }
    if (g.area?.id === 'pts') g.area = null
    if (g.tan?.id === 'pts') g.tan = null
  }
  // functions that became drawings, or the curve through the points
  function paintCurves(ids, ink) {
    note()
    for (const c of g.curves) if (ids.includes(c.id)) c.c = ink
    sync()
    readings()
    draw()
  }
  function twinCurves(ids) {
    const list = g.curves.filter((c) => ids.includes(c.id))
    if (g.curves.length + list.length > MAX_CURVES) return say(`A graph holds at most ${MAX_CURVES} functions.`, true), ids
    note()
    const added = list.map(({ f, from, to }) => Object.assign(newCurve(), { f, from, to }))
    g.curves.push(...added)
    sync()
    panel()
    draw()
    return added.map((c) => c.id)
  }
  function dropGraphs(ids) {
    note()
    g.curves = g.curves.filter((c) => !ids.includes(c.id))
    if (!g.curves.length) g.curves.push(newCurve())
    if (ids.includes('pts')) dropFit()
    sync()
    panel()
  }

  // ---- an axis: a click on its quantity opens its quantity, unit and scale
  let asked = null
  let labels = { x: 'x', y: 'y' } // the quantities as the functions have them
  function ask(axis, button) {
    if (asked === axis) return closeAsk(), button.focus()
    closeAsk()
    $('.gr-ask')?.remove() // one on its way out would be found first
    asked = axis
    labels = { x: g.axes.xl, y: g.axes.yl }
    unitWas = { x: unitOn('x'), y: unitOn('y') }
    turned = null
    const a = { ...g.axes, ...dest }
    const [q, u, lo, hi, s] = axis === 'x' ? ['xl', 'xu', 'xmin', 'xmax', 'sx'] : ['yl', 'yu', 'ymin', 'ymax', 'sy']
    const box = document.createElement('div')
    box.className = 'gr-ask'
    box.innerHTML = `${nest?.table?.columns() ? '<div class="gr-from"><h4>Column of the table</h4><div class="gr-few gr-cols" role="group" aria-label="Column of the table" translate="no"></div></div>' : ''}<label><span>Quantity</span><input data-a="${q}" maxlength="12" autocomplete="off" value="${esc(a[q])}"></label><label><span>Unit</span><input data-a="${u}" maxlength="12" autocomplete="off" value="${esc(a[u] || '')}" placeholder="none"></label>
      <label><span>From</span><input data-a="${lo}" autocomplete="off" value="${esc(endText(a, lo))}"></label><label><span>To</span><input data-a="${hi}" autocomplete="off" value="${esc(endText(a, hi))}"></label><label><span>One square</span><input data-a="${s}" autocomplete="off" value="${esc(squareText(a, axis))}" placeholder="${esc(shown(F.gridStep(a[hi] - a[lo])))}"></label><div class="gr-few gr-steps" role="group" aria-label="One square"></div>
      <label class="gr-check"><input type="checkbox" data-a="grid"${a.nogrid ? '' : ' checked'}><span>Show the grid</span></label>${(a.xu || '') === (a.yu || '') ? `<label class="gr-check"><input type="checkbox" data-a="eq"${a.eq ? ' checked' : ''}><span>Same scale on both axes</span></label>` : ''}`
    // in physics one chooses what the axis shows, or types it: the units of the quantity stand below, then all quantities
    if (physics || a.xu || a.yu) {
      box.querySelectorAll('label')[1].insertAdjacentHTML('afterend', '<p class="gr-said" aria-live="polite" translate="no"></p><div class="gr-few gr-units" role="group" translate="no"></div><div class="gr-few gr-names" role="group" translate="no"></div>')
    }
    $('.gr-stage').append(box)
    columnsPanel()
    stepsNow()
    if (physics || a.xu || a.yu) fewNow(), saidNow()
    button.setAttribute('aria-expanded', 'true')
    const [r, h] = [button.getBoundingClientRect(), $('.gr-stage').getBoundingClientRect()]
    const side = button.closest('.gr-side') && !small()
    box.style.left = clamp(side ? $('.gr-side').getBoundingClientRect().right - h.left + 10 : axis === 'x' ? r.right - h.left - box.offsetWidth : r.left - h.left, 8, h.width - box.offsetWidth - 8) + 'px'
    box.style.top = clamp(side ? r.bottom - h.top - box.offsetHeight : axis === 'x' ? r.top - h.top - box.offsetHeight - 8 : r.bottom - h.top + 6, 8, Math.max(8, h.height - box.offsetHeight - 8)) + 'px'
    const first = box.querySelector('input')
    first.focus()
    first.select()
  }
  // a view that was moved by hand ends anywhere: its ends are said as finely as they can be seen, a typed one as it was typed
  const endText = (a, k) => {
    const u = F.unitIn(a, k[0])
    const at = u && F.tickOn(a, k[0], Steps.exact(a[k], F.stepOf(a, k[0]) / F.minorOf(a, k[0])))
    if (u && u.kind !== 'number' && /[^\d−,]$|\/\d+$/.test(at)) return at
    if (byHand.has(k)) return shown(p6(a[k]))
    const wide = a[k[0] + 'max'] - a[k[0] + 'min']
    return shown(p6(Number(a[k].toFixed(clamp(2 - Math.floor(Math.log10(wide)), 0, 12)))) + 0)
  }
  // ---- the columns of the table, for the axis that is open
  const columnHtml = ({ q, u, name }) => nameHtml(q ? q + (u ? ` (${u})` : '') : name)
  function columnsPanel() {
    const box = $('.gr-cols')
    const all = box && nest.table.columns(g.axes.sw)
    if (!all) return
    const html = all.list.map((q) => `<button type="button" data-col="${q.c}" aria-pressed="${q.c === all[asked]}">${columnHtml(q)}</button>`).join('')
    if (box.h !== html) (box.h = html), (box.innerHTML = html)
  }
  const columnsNow = () => ({ f: nest.table.f(), names: Object.fromEntries(['xl', 'xu', 'yl', 'yu'].map((k) => [k, g.axes[k]])) })
  // Another column on the axis that is open: one step, with its quantity, unit, ends and squares, and the fit made anew. What was
  // measured on the old numbers goes.
  function takeColumn(c) {
    if (nest.table.columns(g.axes.sw)[asked] === c) return
    step = null
    keepNow() // (what was just done here is the table's too)
    note()
    Object.assign(undo.at(-1), columnsNow())
    const fit = KINDS[g.through] && lines()
    const lost = g.area || g.tan || g.cut.from != null || g.cut.to != null || g.fix || (g.pin && g.pin !== 'o')
    if (g.pin !== 'o') g.pin = null
    Object.assign(g, { area: null, tan: null, cut: { from: null, to: null }, fix: null, eqAt: null })
    for (const k of ['min', 'max']) byHand.delete(asked + k), typedNow.delete(asked + k)
    $('.gr-cols [aria-pressed="true"]').focus() // (or the open field would keep what it said)
    nest.table.choose(asked, c, g.axes.sw)
    if (fit && !lines()) say('This kind of fit can’t be made of these numbers. Undo brings it back.')
    else if (lost) say('The axis shows another column. What was measured on the old one was taken away. Undo brings it back.')
    $('.gr-cols [aria-pressed="true"]')?.focus()
  }
  const lang = () => document.documentElement.lang
  const quantityNow = () => quantityOf(g.axes[asked + 'l'], g.axes[asked + 'u'])
  // what can be pressed under the two fields: the units of the quantity that stands there, and the quantities
  function fewNow() {
    if (!$('.gr-names')) return
    const now = quantityNow()
    const fi = lang() === 'fi'
    const [units, names] = [$('.gr-units'), $('.gr-names')]
    units.setAttribute('aria-label', fi ? 'Yksikkö' : 'Unit')
    names.setAttribute('aria-label', fi ? 'Suure' : 'Quantity')
    units.innerHTML = (now?.units || []).map((u) => `<button type="button" data-unit="${esc(u)}" aria-pressed="${(g.axes[asked + 'u'] || '') === u}">${esc(u)}</button>`).join('')
    names.innerHTML = QUANTITIES.map((q, k) => `<button type="button" data-few="${k}" aria-pressed="${now === q}"><i>${esc(q.letters[0])}</i> ${esc(q.names[fi ? 1 : 0])}</button>`).join('')
  }
  // An axis gets another unit. One of the same kind (m, then cm) is the same graph in other numbers, as the calculator has it
  let unitWas = null // { x, y }: the last real units, or cm would pass c on its way
  let turned = null // what was just converted: { axis, by, from, to }
  // the unit that the numbers on an axis are in: while a function isn't drawn for its units, the one it was last drawn with
  const lastFit = {}
  function unitOn(axis) {
    const now = g.axes[axis + 'u'] || ''
    if (!g.curves.some((c) => live.get(c.id)?.units)) lastFit[axis] = now
    return lastFit[axis] ?? now
  }
  function setUnit(axis, unit) {
    const key = axis + 'u'
    const from = unitWas?.[axis] ?? unitOn(axis)
    g.axes[key] = unit
    if ((g.axes.xu || '') !== (g.axes.yu || '')) delete g.axes.eq
    const by = !nest && physics && between(from, unit)
    if (by && turn(axis, by)) turned = g.pts.some(ready) ? { axis, by, from, to: unit } : null
    else if (turned?.axis === axis) turned = null
    if (unitWas && (by || unitWas[axis] === unit)) unitWas[axis] = unit
    sync({ morph: false })
  }
  const united = (id) => Boolean((live.get(id)?.units || live.get(id)?.r?.units)?.dim)
  function turn(axis, by) {
    if (!g.pts.some(ready) && !g.geo && !g.pics.length && !g.curves.some((c) => united(c.id))) return false
    const a = { ...g.axes, ...dest }
    halt()
    g.axes = a
    Object.assign(g, converted(g, axis, by, united))
    pen.reset()
    pics.reset()
    return true
  }
  // the numbers were right and only the unit was not
  function turnBack() {
    note(turned.axis + 'u')
    step = null
    turn(turned.axis, backwards(turned.by))
    turned = null
    sync({ morph: false })
    panel()
    saidNow()
    keepSoon()
    draw()
  }
  // whether the unit belongs to the quantity: it is said, and nothing is changed or held back
  function saidNow() {
    const p = $('.gr-said')
    if (!p) return
    const q = saidOf(g.axes[asked + 'l'], g.axes[asked + 'u'], lang())
    p.textContent = q?.text || ''
    if (q?.kind !== 'other' && turned?.axis === asked) {
      p.textContent = lang() === 'fi' ? `Luvut muutettiin yksiköstä ${turned.from} yksikköön ${turned.to}.` : `The numbers were changed from ${turned.from} to ${turned.to}.`
      p.insertAdjacentHTML('beforeend', ` <button type="button" data-gr="keep-numbers">${lang() === 'fi' ? 'Pidä luvut ennallaan' : 'Keep the numbers'}</button>`)
    }
    p.classList.toggle('other', q?.kind === 'other')
  }
  function takeFew({ unit, few }) {
    const write = (k, v) => {
      const el = $(`.gr-ask [data-a="${asked}${k}"]`)
      el.value = v
      el.dispatchEvent(new Event('input', { bubbles: true }))
    }
    step = null
    if (unit) write('u', unit)
    else {
      const q = QUANTITIES[few]
      const now = unitOf(g.axes[asked + 'u'])
      if (!q.letters.includes(g.axes[asked + 'l'])) write('l', q.letters[0])
      if (!now || !q.dim.every((v, i) => v === now[i])) write('u', q.units[0])
    }
    step = null
    $(`.${unit ? 'gr-units' : 'gr-names'} [aria-pressed="true"]`)?.focus()
  }
  // the axes change places, and everything on the graph with them: one step
  function swapAxes() {
    closeAsk()
    step = null
    note('xmin')
    step = null
    const a = { ...g.axes, ...dest }
    halt()
    g.axes = a
    const seen = g.pts.map((p) => ready(p) && [(p[0] - a.xmin) / (a.xmax - a.xmin), (p[1] - a.ymin) / (a.ymax - a.ymin)])
    const { g: to, lost } = swapped(g, { through: lines()?.at, values: values(), set: setNow() })
    Object.assign(g, to)
    for (const ends of [byHand, typedNow]) {
      const all = [...ends].map(otherEnd)
      ends.clear()
      all.forEach((k) => ends.add(k))
    }
    time = null
    sync({ morph: false })
    pen.reset()
    pics.reset()
    panel()
    // each point goes over to its new place, and the curves are drawn again
    const b = g.axes
    seen.forEach((q, k) => q && slide('p' + k, [b.xmin + q[0] * (b.xmax - b.xmin), b.ymin + q[1] * (b.ymax - b.ymin)], g.pts[k]))
    for (const c of visible()) appear(c.id)
    if (g.through !== 'none') tween(420, (k) => ((throughIn = k), draw()))
    if (lost.length) say('The axes are swapped. What means something else this way round was taken away: an area, a tangent, an end or a chosen term. Undo brings it back.')
    keepSoon()
    draw()
  }
  function closeAsk() {
    if (!asked) return
    asked = unitWas = turned = null
    const box = $('.gr-ask:not([inert])')
    if (box) fades(box)
    root.querySelectorAll('[data-gr^="ask-"]').forEach((b) => b.setAttribute('aria-expanded', 'false'))
  }
  // the open fields follow the view; the one that is being typed in stays as it is
  function axesPanel() {
    if (!asked) return
    const a = { ...g.axes, ...dest }
    columnsPanel()
    for (const k of ['l', 'u']) {
      const f = $(`.gr-ask [data-a="${asked}${k}"]`)
      if (f !== document.activeElement) f.value = a[asked + k] || ''
    }
    for (const k of LOOK) {
      const f = $(`.gr-ask [data-a="${k}"]`)
      if (!f) continue
      if (f !== document.activeElement) f.value = k[0] === 's' ? squareText(a, k[1]) : endText(a, k)
      if (k[0] === 's') f.placeholder = shown(k === 'sx' ? F.gridStep(a.xmax - a.xmin) : F.gridStep(a.ymax - a.ymin))
    }
    stepsNow()
  }
  // one square of an axis as it was chosen: a number, or π/2 and what it has become by zooming
  const squareText = (a, axis) => (a['k' + axis] ? F.tickOn(a, axis, F.stepOf(a, axis)) : shown(a['s' + axis]))
  const placeIn = (axis, text) => {
    const [, minus, of] = /^\s*([-−–]?)(.*)$/s.exec(text)
    const v = /[^\d\s]$|\/\d+$/.test(of) ? F.unitIn(g.axes, axis, of)?.v : null
    return v ? (minus ? -v : v) : null
  }
  // the usual steps of an axis that shows numbers or angles; any other is typed
  const UNITS = ['1', 'π/2', '90°', 'e']
  function stepsNow() {
    const box = $('.gr-steps')
    if (!box) return
    const a = g.axes
    const unit = a[asked + 'u'] || ''
    const now = F.unitIn(a, asked)
    const at = !now ? (a['s' + asked] ? '' : '1') : now.kind === 'turn' ? '90°' : now.sym === 'π' ? 'π/2' : now.sym === 'e' ? 'e' : ''
    const html = (unit === '' || unit === 'rad' ? UNITS : unit === '°' ? ['1', '90°'] : a['k' + asked] ? ['1'] : []).map((u) => `<button type="button" data-steps="${u}" aria-pressed="${u === at}" translate="no">${u}</button>`).join('')
    if (box.h !== html) (box.h = html), (box.innerHTML = html)
  }
  // Another step on the axis that is open. It is held as it is until the view is zoomed; 1 is the usual numbers again.
  function setStep(axis, text) {
    const a = { ...g.axes, ...dest }
    const [s, k] = ['s' + axis, 'k' + axis]
    const wide = a[axis + 'max'] - a[axis + 'min']
    const u = F.unitIn(a, axis, text.trim())
    delete g.axes[s]
    delete g.axes[k]
    const n = u ? wide / u.v : 0
    if (!u || (Steps.isPlain(u) && !(n >= 1 && n <= 50))) return false
    if (!Steps.isPlain(u)) g.axes[k] = u.text
    if (n >= 1 && n <= 50) g.axes[s] = p6(u.v)
    else if (n > 50) say(`So close together the steps of ${u.text} can’t be told apart. Zoom in and they come.`)
    else say(`One step of ${u.text} is longer than the axis. Zoom out and it comes.`)
    return true
  }
  function panel() {
    $('[data-a="exact"]').checked = Boolean(g.exact)
    curvesPanel()
    lettersPanel()
    areaPanel()
    tanPanel()
    pen.panel()
    pointsPanel()
    axesPanel()
    lastPanel()
    bar()
  }

  root.addEventListener('input', (e) => {
    const el = e.target
    const { c, w: cut, a, v: letter, s: end, t: touch, term } = el.dataset
    if (el.dataset.own) return ownSay()
    const k = Number(el.closest('[data-k]')?.dataset.k)
    if (c) {
      note(`c${k}${c}`)
      g.curves[k][c] = c === 'f' ? el.value : numberOf(el.value)
      if (c === 'f') writes(g.curves[k].id)
      sel = g.curves[k].id
      sync()
      readings()
      areaPanel()
      tanPanel()
      if (c === 'f') lettersSoon(), reckon?.guess?.(shortAsk(k))
    } else if (letter) {
      const n = el.closest('[data-l]').dataset.l
      const v = letter === 'slide' ? Number(el.value) : numberOf(el.value)
      el.toggleAttribute('aria-invalid', v == null)
      if (v == null) return
      endCycle()
      note(`l${n}`)
      setLetter(n, v)
      if (letter === 'value') reachFor(g.par[n])
      letterValues()
    } else if (end) {
      const v = numberOf(el.value)
      const ok = v != null && (end === 'from' ? v < g.area.to : v > g.area.from)
      el.toggleAttribute('aria-invalid', !ok)
      if (!ok) return
      note(`s${end}`)
      g.area[end] = v
      areaValues()
    } else if (touch) {
      const v = numberOf(el.value)
      el.toggleAttribute('aria-invalid', v == null)
      if (v == null) return
      note('tan')
      g.tan.x = v
      tanValues()
    } else if (term) {
      const v = numberOf(el.value)
      const ok = v != null || !el.value.trim()
      el.toggleAttribute('aria-invalid', !ok)
      if (!ok) return
      note(`term${term}`)
      setTerm(Number(term), v)
    } else if (cut) {
      const v = numberOf(el.value)
      const ok = v == null ? !el.value.trim() : cut === 'from' ? v < (g.cut.to ?? Infinity) : v > (g.cut.from ?? -Infinity)
      el.toggleAttribute('aria-invalid', !ok)
      if (!ok) return
      note(`w${cut}`)
      g.cut[cut] = v
      areaValues()
      tanValues()
    } else if (a === 'eq') {
      note()
      if (el.checked) square()
      else tween(320, (k) => ((eqIn = 1 - k), draw()), { done: () => (delete g.axes.eq, (eqIn = 1), draw()) })
    } else if (a === 'exact') {
      note()
      g.exact = el.checked
    } else if (a === 'grid' || a === 'slope' || a === 'names' || a === 'only') {
      note()
      if (a === 'names' || a === 'only') {
        const had = g.names
        g.names = el.checked && (a === 'only' ? 'only' : true)
        // (one of the two, or neither)
        for (const k of ['names', 'only']) { const box = $(`[data-a="${k}"]`); if (box !== el) box.checked = false }
        nameColumn()
        if (had && g.names) return draw()
        tween(260, (k) => ((namesIn = k), draw()))
      } else if (a === 'slope') g.slope = el.checked
      else if (el.checked) delete g.axes.nogrid
      else g.axes.nogrid = true
    } else if (a) {
      note(a)
      const ax = g.axes
      if (/^[xy][lu]$/.test(a)) {
        if (a[1] === 'u') setUnit(a[0], el.value.trim()), axesPanel(), pen.check()
        else ax[a] = el.value.trim()
        // the functions follow the new letter (an empty field is one that is being written again)
        if (a[1] === 'l' && ax[a]) {
          const next = { x: ax.xl || labels.x, y: ax.yl || labels.y }
          for (const cv of g.curves) cv.f = R.renamed(cv.f, labels, next)
          labels = next
        }
        sync({ morph: false })
        curvesPanel()
        lettersPanel()
        areaPanel()
        tanPanel()
        pointsPanel()
        saidNow()
        if (el.matches('.gr-ask input')) fewNow()
      } else {
        // (−2π and 360° are numbers too)
        const v = numberOf(el.value) ?? placeIn(a[0], el.value)
        const next = { ...ax, ...dest, [a]: v }
        if (/^s/.test(a)) {
          say()
          el.toggleAttribute('aria-invalid', !setStep(a[1], el.value) && Boolean(el.value.trim()))
          stepsNow()
          keepSoon()
          return draw()
        } else {
          const ok = v != null && next.xmax > next.xmin && next.ymax > next.ymin
          el.toggleAttribute('aria-invalid', !ok)
          if (!ok) return
          byHand.add(a)
          typedNow.add(a)
          for (const [s, lo, hi] of [['sx', 'xmin', 'xmax'], ['sy', 'ymin', 'ymax']]) if (ax[s] && ((next[hi] - next[lo]) / ax[s] > 50 || (next[hi] - next[lo]) / ax[s] < 1)) delete ax[s]
          glide(Object.fromEntries(VIEW.map((q) => [q, next[q]])))
        }
      }
    } else return
    if (told) say()
    keepSoon()
    draw()
  })
  root.addEventListener('change', (e) => {
    step = null
    if (e.target.dataset.c === 'f') rested(), lettersPanel()
  })
  root.addEventListener('focusin', (e) => {
    const k = e.target.closest?.('.gr-curve')?.dataset.k
    if (k == null) return
    sel = g.curves[k].id
    more.touch()
  })
  const addCurve = () => {
    // an empty line at the end is the new one already
    if (!g.curves.at(-1)?.f.trim()) return focusCurve(g.curves.length - 1)
    if (g.curves.length >= MAX_CURVES) return
    note()
    g.curves.push(newCurve())
    sync()
    curvesPanel()
    draw()
    focusCurve(g.curves.length - 1)
  }
  // a new point stands in the middle of the paper, and the arrow keys move it
  const addPoint = () => {
    const free = g.pts.findIndex((p) => p[0] == null && p[1] == null)
    if (free < 0 && g.pts.length >= MAX_POINTS) return say(`A graph holds at most ${MAX_POINTS} points.`, true)
    note()
    const mid = (lo, hi, axis) => p6(Math.round((g.axes[lo] + g.axes[hi]) / 2 / minor(axis)) * minor(axis)) + 0
    chosen = free < 0 ? g.pts.length : free
    g.pts[chosen] = [mid('xmin', 'xmax', 'x'), mid('ymin', 'ymax', 'y'), g.pts[chosen]?.[2] || '']
    paper.focus({ preventScroll: true })
    pointsPanel()
    land(chosen)
    say('Type its numbers, or move it with the arrow keys.')
  }
  // ---- every tool, also those that have no button: the Catalog of ⌘K
  const takeTool = (id) => {
    closeAsk()
    chosen = -1
    near = ghost = null
    markRow()
    pen.pick(id)
  }
  const findTool = () => window.dispatchEvent(new Event('dq-catalog'))
  // what is a button of the bar or the panel, and stands in the Catalog only while the button is there
  const actOf = (id) => {
    const b = root.querySelector(`[data-gr="${Tools.ACTS[id].press}"]`)
    return b && !b.disabled && b.getClientRects().length ? b : null
  }
  const toolsNow = () => Tools.ORDER.filter((id) => (Tools.ACTS[id] ? id === 'kinds' || (id === 'more' ? second() && actOf(id) : actOf(id)) : pen.usables([id]).length))
  const nameOf = (id) => (id === 'more' && second() === 'plane' ? 'Complex plane' : (Tools.ACTS[id] || TOOLS[id]).name)
  const toolOf = (id) => ({ id, name: nameOf(id), said: saidIn(nameOf(id)), picture: icon((Tools.ACTS[id] || TOOLS[id]).icon) })
  const tools = {
    tools: true,
    here: () => root.isConnected && root.getClientRects().length > 0 && !root.classList.contains('closing'),
    groups: () => {
      const now = new Set(toolsNow())
      return Object.entries(Tools.GROUPS).map(([name, ids]) => ({ name, parts: ids.filter((id) => now.has(id)).map(toolOf) })).filter((q) => q.parts.length)
    },
    find: (typed) => Tools.search(typed, (id) => [nameOf(id), saidIn(nameOf(id)) || word(nameOf(id))], toolsNow())?.map(toolOf) || null,
    take(id) {
      if (!Tools.ACTS[id]) return takeTool(id), paper.focus({ preventScroll: true })
      const b = actOf(id)
      if (!b) return say('Set at least two points first: the curve goes through them.', true)
      b.scrollIntoView({ block: 'nearest' })
      b.click()
    },
  }
  catalogs.push(tools)
  root.addEventListener('click', (e) => {
    const through = e.target.closest('[data-through]')?.dataset.through
    if (through) {
      note()
      if (g.through !== through) g.fix = null
      g.through = through
      kindsOpen = through !== 'none'
      // lines between the points have nothing outside them to cut
      const all = g.pts.filter(ready).map((p) => p[0])
      if (through === 'none' || (JOINS[through] && !((g.cut.to ?? Infinity) > Math.min(...all) && (g.cut.from ?? -Infinity) < Math.max(...all)))) g.cut = { from: null, to: null }
      if (through === 'none') {
        if (g.area?.id === 'pts') g.area = null
        if (g.tan?.id === 'pts') g.tan = null
      }
      areaPanel()
      tanPanel()
      throughPanel()
      root.querySelector(through === 'none' ? '.gr-pick' : `[data-through="${through}"]`)?.focus()
      tween(420, (k) => ((throughIn = k), draw()))
      return
    }
    const drawTool = e.target.closest('[data-tool]')
    if (drawTool) {
      return takeTool(drawTool.dataset.tool)
    }
    const { say: one, leave } = e.target.closest('[data-say], [data-leave]')?.dataset || {}
    if (one) return sayOn(one)
    if (leave) return note(), setTerm(Number(leave), g.fix?.[leave] === 0 ? null : 0)
    const button = e.target.closest('[data-gr]')
    const what = button?.dataset.gr
    const few = e.target.closest('[data-few], [data-unit]')
    if (few) return takeFew(few.dataset)
    const col = e.target.closest('[data-col]')
    if (col) return takeColumn(Number(col.dataset.col))
    const set = e.target.closest('[data-known]')?.dataset.known
    if (set) return drawKnown(set)
    const steps = e.target.closest('[data-steps]')?.dataset.steps
    if (steps) {
      note('s' + asked)
      step = null
      say()
      if (steps === '1') setStep(asked, '')
      else setStep(asked, steps)
      $(`.gr-steps [data-steps="${steps}"]`).focus()
      axesPanel()
      $(`.gr-steps [data-steps="${steps}"]`)?.focus()
      keepSoon()
      return draw()
    }
    const k = Number(button?.closest('[data-k]')?.dataset.k)
    if (!what) return
    if (what === 'ask-x' || what === 'ask-y') return ask(what.at(-1), button)
    if (what === 'keep-numbers') return turnBack()
    closeAsk()
    if (what === 'cancel') return finish(false)
    if (what === 'done') return finish(true)
    if (what === 'swap') return swapAxes()
    if (what === 'curve') return addCurve()
    if (what === 'piece') return inPieces(Number(button.closest('[data-k]').dataset.k))
    if (what === 'join') return unite()
    if (what === 'solid') return toSpace(Number(button.closest('[data-k]').dataset.k))
    if (what === 'see') return bringIn(g.curves[Number(button.closest('[data-k]').dataset.k)])
    if (what === 'fits') return fold(nest ? 'fit' : 'points', false), kindsOpen || (kindsOpen = g.through === 'none'), throughPanel(), $('.gr-pick')?.focus({ preventScroll: true })
    if (what === 'unit') return giveUnit(Number(button.closest('[data-k]').dataset.k))
    if (what === 'arc') return toArc(Number(button.closest('[data-k]').dataset.k))
    if (what === 'letter') return addLetters(button.dataset.n ? [button.dataset.n] : live.get(g.curves[Number(button.closest('[data-k]').dataset.k)].id).want)
    if (what === 'fold') return fold(button.dataset.fold, button.getAttribute('aria-expanded') === 'true')
    if (what === 'point') return fold(nest ? 'fit' : 'points', false), addPoint()
    if (what === 'in' || what === 'out') return zoom(what === 'out' ? 1 : -1)
    if (what === 'all') return showAll()
    if (what === 'find') return findTool()
    if (what === 'undo') return go(undo, redo)
    if (what === 'redo') return go(redo, undo)
    if (what === 'last') return bringBack()
    if (what === 'del-tan') return dropTan()
    if (what === 'play') return play()
    if (what === 'del-area') return dropArea()
    if (what === 'more') return twoPictures()
    if (what === 'cycle') return cycleLetter(button.closest('[data-l]').dataset.l, button)
    if (what === 'kinds') {
      kindsOpen = !kindsOpen
      throughPanel()
      if (kindsOpen) $('.gr-ways').scrollIntoView({ block: 'nearest' })
      return $('.gr-pick').focus({ preventScroll: true })
    }
    if (what === 'opts') {
      optsOpen = !optsOpen
      throughPanel()
      if (optsOpen) $('.gr-through').lastElementChild.scrollIntoView({ block: 'nearest' })
      return $('.gr-opts').focus({ preventScroll: true })
    }
    if (what === 'points') {
      allPoints = !allPoints
      shorten()
      return tellGrid(grid.show)
    }
    if (what === 'leave') return leaveOut()
    if (what === 'pin-o' || what === 'pin-pt') return pinTo(what.slice(4))
    if (what === 'no-fit') {
      note()
      dropFit()
      sync()
      panel()
      return draw()
    }
    if (what === 'label') return sayOn()
    if (what === 'near') return copyNear(button.dataset.near)
    if (what === 'copy') return copyTex(button.closest('.gr-curve') ? k : -1)
    if (what === 'hide') {
      const c = g.curves[k]
      if (!c.f.trim()) return
      note()
      c.off = !c.off
      if (!c.off) appear(c.id)
      curvesPanel()
      lettersPanel()
      root.querySelectorAll('.gr-dot')[k].focus()
      return draw()
    }
    if (what === 'turn' || what === 'spare') {
      askTurn(null)
      pen.turned(what === 'turn')
      return paper.focus({ preventScroll: true })
    }
    if (what === 'del-curve') {
      note()
      g.curves.splice(k, 1)
      if (!g.curves.length) g.curves.push(newCurve())
      sync()
      panel()
      draw()
    }
  })
  root.addEventListener('pointerdown', (e) => {
    if (asked && drag?.kind !== 'pick' && !e.target.closest('.gr-ask, .gr-axl')) closeAsk()
  })
  // what the answer gets: the rest of the paper steps back while the button is pointed at
  const doneButton = $('[data-gr="done"]')
  const reveal = (on) => {
    const from = shade
    if (on && !pulling) frame = framed(true)
    if (root.reveal) stop(root.reveal)
    root.reveal = tween(200, (k) => ((shade = from + (on - from) * k), pap.touch()))
  }
  doneButton?.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && reveal(1))
  doneButton?.addEventListener('pointerleave', () => reveal(0))
  // ---- the frame of the answer on the paper: its edges are pulled to choose what the answer shows. An end that was pulled
  // (g.frame) stays, wherever the view goes; the others follow what is drawn.
  let frameTimer = 0
  let pulling = null
  function frameShown() {
    return Boolean(!nest && frame && something())
  }
  const something = () => g.curves.some((c) => good(c)) || g.pts.some(ready) || g.geo?.shapes.length || g.pics.length
  // what is drawn on the paper as the edge of the picture: the numbers and names stand inside it
  const edgeOf = () => [pap.X(frame.xmin) - 34, pap.X(frame.xmax) + 34, pap.Y(frame.ymax) - 36, pap.Y(frame.ymin) + 30]
  function placeFrame() {
    const el = $('.gr-frame')
    clearTimeout(frameTimer)
    if (!pulling) frameTimer = setTimeout(() => {
      if (drag || dest || playing || !root.isConnected || !something()) return
      const next = framed(true)
      if (frame && VIEW.every((k) => frame[k] === next[k])) return
      frame = next
      draw()
    }, 120)
    const comes = el.hidden
    el.hidden = !frameShown()
    if (el.hidden) return
    if (comes) lands(el, { y: 0, ms: 380 })
    const [l, r, t, b] = edgeOf()
    const [L, R, T, B] = [Math.max(l, small() ? 0 : pap.box.l - 40), Math.min(r, pap.W), Math.max(t, 0), Math.min(b, pap.H)]
    const [mx, my] = [(L + R) / 2, (T + B) / 2]
    const at = { xmin: [l, my, l >= L], xmax: [r, my, r <= R], ymin: [mx, b, b <= B], ymax: [mx, t, t >= T] }
    // a grip keeps off the points, or it would take the finger that wants one: it goes along its edge
    const pts = g.pts.filter(ready).map((p) => [pap.X(numberOf(p[0])), pap.Y(numberOf(p[1]))])
    for (const b of root.querySelectorAll('.gr-axl')) {
      const at = /translate\((-?\d+)px, (-?\d+)px\)/.exec(b.style.transform)
      if (at) pts.push([Number(at[1]) + b.offsetWidth / 2, Number(at[2]) + b.offsetHeight / 2])
    }
    const free = (x, y) => pts.every((p) => Math.abs(p[0] - x) > 38 || Math.abs(p[1] - y) > 38)
    for (const i of el.querySelectorAll('i')) {
      let [x, y, inside] = at[i.dataset.fr]
      const [lo, hi, flat] = i.dataset.fr[0] === 'y' ? [L + 24, R - 24, true] : [T + 24, B - 24, false]
      const from = flat ? x : y
      for (let d = 0; d < hi - lo && !free(x, y); d += 8) {
        const to = [from - d, from + d].find((v) => v >= lo && v <= hi && (flat ? free(v, y) : free(x, v)))
        if (to !== undefined) flat ? (x = to) : (y = to)
      }
      i.style.visibility = R > L && B > T && inside ? '' : 'hidden'
      i.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`
    }
    const words = el.lastElementChild
    words.lastElementChild.hidden = !(byHand.size || Object.keys(g.frame || {}).length || (start?.crop && !g.fit && start.items.find((i) => i.t === 'axes').set?.length))
    words.style.transform = `translate(${Math.round(clamp(L, 0, pap.W - 220))}px, ${Math.round(clamp(b, 40, Math.max(40, (pap.box.b || pap.H) - 44)))}px)`
  }
  $('.gr-frame')?.addEventListener('pointerdown', (e) => {
    if (e.button !== 1) e.stopPropagation() // (it lies on the paper, which would take the press)
    const k = e.target.dataset.fr
    if (!k || e.button) return
    e.preventDefault()
    e.target.setPointerCapture(e.pointerId)
    halt()
    frame = framed(true)
    const from = { ...frame }
    const [axis, i] = [k[0], VIEW.indexOf(k)]
    const other = VIEW[i ^ 1]
    const low = !(i % 2)
    const s = F.stepOf(g.axes, axis)
    const q = s / F.minorOf(g.axes, axis, s)
    const [depth, before] = [undo.length, [...redo]]
    // (a second finger moves the paper, and what the first one pulled is taken back)
    pulling = { k, back: () => {
      end()
      if (undo.length > depth) go(undo, []), redo.splice(0, redo.length, ...before)
      frame = framed(true)
      bar()
    } }
    reveal(1)
    const move = (ev) => {
      ev.stopPropagation()
      const d = axis === 'x' ? pap.x(ev.clientX) - pap.x(e.clientX) : pap.y(ev.clientY) - pap.y(e.clientY)
      let v = ev.altKey ? p6(from[k] + d) : p6(Math.round((from[k] + d) / q) * q) + 0
      v = low ? Math.min(v, p6(from[other] - 2 * q)) : Math.max(v, p6(from[other] + 2 * q))
      if (v === frame[k]) return
      if (!pulling.moved) note()
      pulling.moved = true
      g.frame = { ...g.frame, [k]: v }
      frame = { ...frame, [k]: v }
      draw()
    }
    const end = () => {
      for (const [t, f] of [['pointermove', move], ['pointerup', end], ['pointercancel', end]]) e.target.removeEventListener(t, f)
      pulling = null
      reveal(0)
      bar()
      keepSoon()
      draw()
    }
    for (const [t, f] of [['pointermove', move], ['pointerup', end], ['pointercancel', end]]) e.target.addEventListener(t, f)
  })
  $('[data-gr="fit"]')?.addEventListener('click', (e) => {
    e.stopPropagation()
    note()
    byHand.clear()
    g.frame = {}
    g.fit = true
    frame = framed(true)
    bar()
    keepSoon()
    draw()
  })
  // Ctrl+Z and Ctrl+Y, wherever the focus is (public/edithistory.js)
  root.addEventListener('dq-history', (e) => (grid.editing() ? grid.cancel() : e.detail === 'redo' ? go(redo, undo) : go(undo, redo)))
  // Ctrl held a moment, not as a part of Ctrl+Z: the tool in hand shows what it is now
  let ctrlTimer = 0
  const ctrlNow = (on) => {
    clearTimeout(ctrlTimer)
    pen.setCtrl(on)
  }
  // (beside a table the keys are the graph's only while it has the focus)
  const mine = () => !nest || root.contains(document.activeElement)
  const onCtrl = (e) => {
    if (e.key === 'Control' || e.key === 'Meta') {
      ctrl = e.type === 'keydown'
      if (hovered && !drag && boxNow()) draw()
      if (offering()) return pen.setCtrl(false)
    }
    if (!mine()) return ctrlNow(false)
    if (e.key === 'Shift') return shiftNow(e.type === 'keydown')
    if (e.key !== 'Control' && e.key !== 'Meta') return ctrlNow(false)
    clearTimeout(ctrlTimer)
    if (e.type === 'keyup') pen.setCtrl(false)
    else ctrlTimer = setTimeout(() => pen.setCtrl(true), 90)
  }
  const offCtrl = () => (shiftNow(false), ctrlNow(false))
  window.addEventListener('keydown', onCtrl, true)
  window.addEventListener('keyup', onCtrl, true)
  window.addEventListener('blur', offCtrl)
  const pasted = (e) => {
    if (!mine()) return
    if (pics.onPaste(e) || typing(e.target)) return
    if (pen.paste()) e.preventDefault(), e.stopPropagation()
  }
  window.addEventListener('paste', pasted, true)
  const keys = (e) => {
    const mod = e.ctrlKey || e.metaKey
    if (mod && !typing(e.target) && pen.combo(e)) return e.preventDefault(), e.stopPropagation()
    if (mod && e.key === 'Enter' && !nest) return e.preventDefault(), finish(true)
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      if (asked) return closeAsk(), paper.focus()
      if (turning) return askTurn(null), pen.turned(false)
      if (grid.editing()) return grid.cancel()
      if (typing(e.target)) return paper.focus()
      if (kindsOpen && e.target.closest('.gr-through')) return (kindsOpen = false), throughPanel(), $('.gr-pick').focus()
      if (pics.selected) return pics.select(-1)
      if (pen.key(e)) return
      return nest ? nest.leave() : finish(false)
    }
    const by = !mod && !e.altKey && ARROWS[e.key]
    if (by) {
      if (e.target.type === 'range') return
      if (!typing(e.target) && (g.pts[chosen] || pen.selected || pics.selected || !root.contains(e.target) || e.target === paper)) {
        e.preventDefault()
        if (g.pts[chosen]) nudge(by, e.shiftKey)
        else if (pics.nudge(by, e.shiftKey) || pen.nudge(by, e.shiftKey)) return
        else walk(by)
      }
      return
    }
    if (e.key === 'Enter' && e.target.tagName === 'INPUT') {
      e.preventDefault()
      const { c, a } = e.target.dataset
      const k = Number(e.target.closest('[data-k]')?.dataset.k)
      if (a && asked) return closeAsk(), paper.focus()
      if (c) return nextCurve(k)
      return paper.focus()
    }
    // Tab stays in the dialog (and may go to the task that floats beside it)
    if (e.key === 'Tab') {
      if (nest) return
      const all = [...root.querySelectorAll('button, input, textarea, .gr-paper')].filter((x) => (x.offsetParent || x.tagName === 'TEXTAREA') && !x.disabled && !x.hidden)
      const [first, last] = [all[0], all.at(-1)]
      if (e.shiftKey ? e.target === first : e.target === last) e.preventDefault(), (e.shiftKey ? last : first).focus()
      return
    }
    toolKey(e)
  }
  root.addEventListener('keydown', keys)
  // a button that is gone leaves the focus on the page behind: the keys are still the graph's
  const lost = (e) => {
    if (!strayKey(e, root)) return
    paper.focus({ preventScroll: true })
    keys(e)
    if (e.defaultPrevented) e.stopPropagation()
  }
  if (!nest) window.addEventListener('keydown', lost, true)

  // ---- opening and closing: the window grows out of what was pressed, and goes back into its place in the answer
  const fly = (rect, away, after) => flies(dialog, rect, away, after)
  let warned = false
  let passed = null // the functions as they were when it was said that one can't be read
  function finish(save) {
    pen.closed()
    if (save) grid.commit()
    if (save) {
      // a function that can't be read holds nothing back: it is said once, and its text stays in the graph
      const k = [...root.querySelectorAll('.gr-err')].findIndex((x) => x.dataset.en && !x.classList.contains('drawn'))
      const unread = k >= 0 && JSON.stringify(g.curves.map((c) => c.f))
      if (unread && unread !== passed) {
        passed = unread
        focusCurve(k)
        return say('One function can’t be read, so it isn’t drawn. Press again to go on without it.', true)
      }
      Object.assign(g.axes, dest)
      halt()
    } else if (undo.length && !warned) {
      warned = true
      return say('This closes the graph without your changes. Press Cancel again to close it.', true)
    }
    const out = save ? framed() : null
    const no = out && into?.takes(out)
    if (no) return say(no, true)
    // it goes once it stands in the answer
    if (undo.length) keepNow()
    quit()
    dialog.inert = true
    root.classList.add('closing', ...(out && !still() ? ['home'] : []))
    if (!into) document.documentElement.classList.remove('fig-open')
    release()
    const gone = () => root.remove()
    if (!into && back?.focus) quietly(back)
    done(out)
    const place = into?.put(out)
    if (still() || !(out || place)) return setTimeout(gone, 160)
    if (into) return goesTo(dialog, place?.getBoundingClientRect(), gone)
    fliesHome(dialog, encodeURIComponent(F.toJson(out)), gone)
  }

  // nothing of it goes on once it is closed
  function quit() {
    catalogs.splice(catalogs.indexOf(tools), 1)
    clearTimeout(keepTimer)
    clearTimeout(frameTimer)
    window.removeEventListener('pagehide', keepNow)
    window.removeEventListener('keydown', lost, true)
    window.removeEventListener('keydown', onCtrl, true)
    window.removeEventListener('keyup', onCtrl, true)
    window.removeEventListener('blur', offCtrl)
    window.removeEventListener('paste', pasted, true)
    offCtrl()
    endCycle()
    pause(true)
    halt()
    clearTimeout(lettersTimer)
    clearTimeout(sayTimer)
    pap.close()
    more.close()
  }
  // The paper was moved freely while the graph was drawn: the answer gets it framed around what is there.
  // One that comes from the answer was given a frame there (figurecut.js). Without a change it keeps all of it; with
  // one it keeps the ends that were cut, also when the view was moved meanwhile. The view here stays as it is.
  // only: just the ends of the axes, to be shown on the paper
  function framed(only = false) {
    const [view, ends, going] = [g.axes, [...byHand], dest]
    g.axes = { ...g.axes, ...dest }
    dest = null
    const was = start?.crop && start.items.find((i) => i.t === 'axes')
    if (was && !undo.length) {
      hold(was.set)
      Object.assign(g.axes, Object.fromEntries(LOOK.map((k) => [k, was[k]])))
    } else {
      // a new graph is drawn as wide as the line; on a phone and in a figure it is smaller
      if (!start?.crop && !into && g.axes.w === 12 && innerWidth > 700) Object.assign(g.axes, { w: 18, h: 10 })
      const kept = was && !g.fit ? cutEnds(start, figure()) : {}
      for (const k in kept) if (!byHand.has(k) && !typedNow.has(k)) (g.axes[k] = kept[k]), byHand.add(k)
      const auto = { ...g.axes }
      const set = [...byHand]
      for (const k in g.frame) (g.axes[k] = g.frame[k]), byHand.add(k)
      Object.assign(g.axes, { sx: undefined, sy: undefined }, frameOf(figure(), { plain }))
      // (what was pulled can come to lie on the wrong side of what is drawn now)
      if (!(g.axes.xmax > g.axes.xmin && g.axes.ymax > g.axes.ymin)) {
        hold(set)
        g.axes = { ...auto, sx: undefined, sy: undefined, ...frameOf({ ...figure(), items: figure().items.map((i) => (i.t === 'axes' ? { ...i, ...auto, set } : i)) }, { plain }) }
      }
    }
    const drawn = only ? Object.fromEntries(VIEW.map((k) => [k, g.axes[k]])) : figure()
    g.axes = view
    hold(ends)
    dest = going
    return only ? drawn : drawn && cropped(drawn)
  }
  // What the table says now. The first `fixed` points are its rows; functions, drawings and the view stay, and so does
  // each step of undo, which only gets the new points: going back here never changes the table behind its back.
  // ends: of an axis that got another column
  function feed(fig, fixed, ends = null) {
    const old = figure()?.items.filter((i) => i.t === 'curve') || []
    const own = g.curves.filter((c) => c.f.trim())
    const next = read(fig, fig.items.filter((i) => i.t === 'curve').map((c) => own[old.findIndex((o) => o.f === c.f)]?.id))
    const look = Object.fromEntries(LOOK.map((k) => [k, next.axes[k]]))
    Object.assign(next.axes, Object.fromEntries(LOOK.map((k) => [k, g.axes[k]])))
    const table = { pts: next.pts.slice(0, fixed), through: next.through, pin: next.pin, fix: next.fix }
    const turned = table.through !== g.through || String(table.pin) !== String(g.pin) || String(table.fix) !== String(g.fix)
    const names = ['xl', 'xu', 'yl', 'yu'].map((k) => [k, next.axes[k]])
    for (const q of [undo, redo]) q.forEach((was) => {
      const x = JSON.parse(was.s)
      // (a step from before the axes were swapped has the table the other way round)
      const over = Boolean(x.axes.sw) !== Boolean(next.axes.sw)
      const flip = ([a, b, name, ta, tb, ...rest]) => [b, a, name, tb, ta, ...rest]
      x.pts = [...(over ? table.pts.map(flip) : table.pts), ...x.pts.slice(nest.fixed)]
      if (turned) Object.assign(x, { through: table.through, pin: over && Array.isArray(table.pin) ? [table.pin[1], table.pin[0]] : table.pin, fix: over ? null : table.fix })
      for (const [k, v] of names) x.axes[over ? otherEnd(k) : k] = v
      was.s = JSON.stringify(x)
    })
    nest.fixed = fixed
    const [before, after] = [g.axes, next.axes].map((a) => ({ x: a.xl, y: a.yl }))
    if (ends && (before.x !== after.x || before.y !== after.y)) for (const c of next.curves) c.f = R.renamed(c.f, before, after)
    if (ends && (next.axes.xu || '') !== (next.axes.yu || '')) delete next.axes.eq
    const blank = g.curves.filter((c) => !c.f.trim()).slice(0, 1)
    g = next
    if (!g.curves.length) g.curves.push(...(blank.length ? blank : [newCurve()]))
    if (chosen >= g.pts.length) chosen = -1
    if (ends) {
      labels = after
      for (const k of ['sx', 'sy']) if (k in ends) (g.axes[k] = ends[k]), delete g.axes['k' + k[1]]
      if (asked) fewNow(), saidNow()
    }
    sync({ morph: !ends })
    panel()
    draw()
    if (ends) return glide({ ...g.axes, ...ends })
    // what is new and out of sight comes into sight
    const { l, r, t, b } = pap.box
    const away = g.pts.slice(0, fixed).some((p) => ready(p) && (pap.X(p[0]) < l - 1 || pap.X(p[0]) > r + 1 || pap.Y(p[1]) < t - 1 || pap.Y(p[1]) > b + 1))
    if (away) glide(look)
  }

  if (!nest) leaveNow = () => {
    if (undo.length) keepNow(), finish(true)
    warned = true
    if (open) finish(false)
  }
  if (!nest) window.addEventListener('pagehide', keepNow)
  sync({ morph: false })
  panel()
  g.curves.forEach((c, k) => live.get(c.id).now && appear(c.id, 220 + k * 140))
  if (!told && !nest) say(touchFirst() ? HINT_TOUCH : HINT)
  draw()
  if (nest)
    return nest.ready({
      root, feed, figure: framed,
      touched: () => undo.length > 0,
      // what still waits goes into the table now
      flush: () => keepTimer && keepNow(),
      focus: () => paper.focus({ preventScroll: true }),
      history: (kind) => root.dispatchEvent(new CustomEvent('dq-history', { detail: kind })),
      close: () => (pen.closed(), quit(), root.remove()),
    })
  // (the grid measured its cells while the window was still small)
  fly(opener?.getBoundingClientRect?.(), false, () => tellGrid(grid.show))
  // at once, so the first key is the graph's, and again after what opened it (⌘K) has put the focus back
  const first = () => (start || touchFirst() ? paper.focus({ preventScroll: true }) : focusCurve(0))
  first()
  requestAnimationFrame(first)
}
