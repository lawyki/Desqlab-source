// The Figure editor: draws a figure (public/figure.js) with meaning, not pixels. It opens over the page from the
// ribbon's Figure button, Ctrl+F on a task's page, ⌘K, or a click on a figure in an editor, and hands back the figure's
// JSON; the page puts it in the answer as <img src="/figure.svg?f=…">.
//
// What is placed is selected and in hand at once: the tool goes back to Select, and the thing has handles to size and
// turn it (public/figureshape.js). Shift while placing keeps the tool; arrows, wires, rays and data points keep it
// anyway, since they come in numbers.
//
// The mouse: drag a thing to move it, drag from an empty place (or with Ctrl from anywhere) for a box, Ctrl or Shift
// with a click adds to the selection, Ctrl and the wheel zooms, the wheel, the middle button or Space with a drag moves
// the view. The keys: letters are the everyday tools, numbers are the look (1–6 colours, 7 dashed, 8 thick, 9 shaded,
// 0 plain); the rare parts have a key (with Shift) only when Settings turns it on. Enter types the label or the angle,
// the arrow keys move, [ and ] turn, M mirrors (Shift+M upside down), + and − grow and shrink, Tab walks through the drawing, Ctrl+A/C/X/V/D, Delete,
// Ctrl+Enter inserts, Esc closes. Ctrl+Z / Ctrl+Shift+Z work on the drawing wherever the caret is. Points snap to the
// half grid (circuits to the whole grid, where wires meet); directions snap to 0, 30, 45, 60, 90 … and to each
// incline's own angle. Alt while dragging turns snapping off.
//
// Mathematics and physics have their own tools and starters (SETS). An angle that is typed and closed with Enter is
// locked: sizing the triangle, the slope or the arrow keeps it.

import * as F from './figure.js'
import * as Shape from './figureshape.js'

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const r2 = (v) => Math.round(v * 100) / 100
const PAD = 14

// Circle and Lens end in an invisible space: as plain words they are a topic and Desq's own Lens in the dictionary.
// tools: id, key, name, and the key (with Shift) that Settings can turn on for a part that has none
const TOOLS = [
  ['select', 'v', 'Select'],
  ['body', 'b', 'Body'],
  ['point', 'p', 'Point'],
  ['arrow', 'a', 'Arrow (force)'],
  ['line', 'l', 'Line'],
  ['incline', 'i', 'Incline'],
  ['triangle', 'g', 'Triangle'],
  ['right', '', 'Right triangle', 't'],
  ['rect', 'r', 'Rectangle'],
  ['polygon', '', 'Polygon', 'g'],
  ['circle', 'c', 'Circle\u200b'],
  ['arc', '', 'Arc', 'h'],
  ['label', 'q', 'Label (A, B, C)'],
  ['angle', 'n', 'Angle mark'],
  ['text', 't', 'Text'],
  ['axes', 'x', 'Axes'],
  ['data', '', 'Data point', 'p'],
  ['fit', '', 'Fit a line', 'f'],
  ['wire', 'w', 'Wire'],
  ['battery', '', 'Battery', 'b'],
  ['resistor', '', 'Resistor', 'r'],
  ['lamp', '', 'Lamp', 'l'],
  ['capacitor', '', 'Capacitor', 'c'],
  ['diode', '', 'Diode', 'd'],
  ['switch', '', 'Switch', 's'],
  ['ammeter', '', 'Ammeter', 'a'],
  ['voltmeter', '', 'Voltmeter', 'v'],
  ['source', '', 'Voltage source', 'u'],
  ['ray', '', 'Ray', 'y'],
  ['mirror', '', 'Mirror', 'k'],
  ['interface', '', 'Interface', 'i'],
  ['lens', '', 'Lens\u200b', 'n'],
  ['wave', '', 'Wave', 'w'],
]
const toolOf = (id) => TOOLS.find((t) => t[0] === id)
// What each subject has on its tool bar, in groups: the everyday tools first. The groups in FOLDED hold the parts of
// one kind of task; they are shut until they are opened (and stay as they were left).
const EVERYDAY = ['select', 'line', 'arrow', 'text', 'label', 'point']
const SHAPES = ['triangle', 'right', 'rect', 'polygon', 'circle', 'arc', 'angle']
const SETS = {
  maths: {
    groups: { Draw: EVERYDAY, Shapes: SHAPES, Graph: ['axes', 'data', 'fit'] },
    names: { arrow: 'Vector' },
    starters: ['abc', 'right', 'circle', 'xy', 'blank'],
  },
  physics: {
    groups: { Draw: EVERYDAY, Forces: ['body', 'incline'], Shapes: SHAPES, Graph: ['axes', 'data', 'fit'], Circuit: ['wire', 'battery', 'resistor', 'lamp', 'capacitor', 'diode', 'switch', 'ammeter', 'voltmeter', 'source'], 'Light and waves': ['ray', 'mirror', 'interface', 'lens', 'wave'] },
    names: {},
    starters: ['incline', 'forces', 'circuit', 'graph', 'rays', 'blank'],
  },
}
const FOLDED = ['Graph', 'Circuit', 'Light and waves']
const TWO_POINT = new Set(['line', 'mirror', 'interface', ...F.COMPONENTS])
const POLY = new Set(['wire', 'ray', 'polygon'])
const KEEPS = new Set(['arrow', 'wire', 'ray', 'data', 'label']) // tools that stay in hand after one
// the look, by number key: a colour, or a way to draw
const LOOK_KEYS = { 7: 'dash', 8: 'bold', 9: 'fill' }
const LOOK_NAMES = { dash: 'Dashed', bold: 'Thick', fill: 'Shaded' }
const LOOK_ICONS = { dash: '<path d="M2 8h3m2.5 0h3M13 8h1"/>', bold: '<path d="M2.5 8h11" stroke-width="3.4"/>', fill: '<rect x="3" y="4" width="10" height="8" rx="1" fill="currentColor" fill-opacity="0.3"/>' }
const COLOR_TITLES = ['Black', 'Blue', 'Red', 'Green', 'Violet', 'Orange']
const PADLOCK = '<rect x="3.5" y="7" width="9" height="6.5" rx="1.4" fill="currentColor"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/>'
const PADLOCK_OPEN = '<rect x="3.5" y="7" width="9" height="6.5" rx="1.4"/><path d="M5.5 7V4.6a2.5 2.5 0 0 1 4.8-1"/>'
const EXTRA_ICONS = { h: '<path d="M2 13h12L6 3z"/><path d="M6 3v10" stroke-dasharray="1.6 1.4"/>', m: '<path d="M2 13h12L6 3zM6 3l2 10"/>', b: '<path d="M14 13H2L6 3zM2 13l7.5-5"/>' }
const NOTHING = '\u200b' // a text that has no letters yet, while it is typed

// choices of this browser: radians in physics figures and the keys of the rare parts (Settings), the last unit used in
// mathematics, and the tools of a page that is neither subject
export const PREF = { rad: 'desq-figure-rad', physicsRad: 'desq-figure-rad-physics', keys: 'desq-figure-keys', set: 'desq-figure-set', open: 'desq-figure-open' }
const stored = (k) => {
  try {
    return localStorage.getItem(k) || ''
  } catch {
    return ''
  }
}
const store = (k, v) => {
  try {
    localStorage.setItem(k, v)
  } catch {}
}
const ZOOM = { min: 0.4, max: 6, start: 1.35 }
let clip = null // what was cut or copied, also for the next figure
// a small picture per tool, 16 × 16
const ICONS = {
  select: '<path d="M4 2.5v10l3-3 2 4.5 1.6-.7-2-4.4H13z"/>',
  body: '<rect x="3" y="5" width="10" height="6" rx="1"/>',
  point: '<circle cx="8" cy="8" r="2.4" fill="currentColor"/>',
  arrow: '<path d="M3 13 12.5 3.5M8 3.5h4.5V8"/>',
  line: '<path d="M3 13 13 3"/>',
  incline: '<path d="M2.5 12.5h11v-8z"/><path d="m4 14.5 1.4-2m2 2 1.4-2m2 2 1.4-2" stroke-width="1"/>',
  triangle: '<path d="M2 13h12L6 3.5z"/>',
  right: '<path d="M2.5 13h11V3.5z"/><path d="M11 13v-2.5h2.5" stroke-width="1"/>',
  rect: '<path d="M2.5 4h11v8h-11z"/>',
  polygon: '<path d="M8 2.5 13.5 7l-2.2 6H4.7L2.5 7z"/>',
  label: '<path d="m2.5 12.5 3.2-9 3.2 9M3.6 9.5h4.2M11 6h3M12.5 4.5v3"/>',
  angle: '<path d="M3 12.5h10M3 12.5 11 5M7 12.5a4 4 0 0 0-1-2.8"/>',
  circle: '<circle cx="8" cy="8" r="5"/>',
  arc: '<path d="M3 11a5 5 0 0 1 10 0"/>',
  text: '<path d="M4 4h8M8 4v9"/>',
  axes: '<path d="M3.5 2.5v10h10"/>',
  data: '<circle cx="5.5" cy="10" r="1.3" fill="currentColor"/><circle cx="8.5" cy="7.5" r="1.3" fill="currentColor"/><circle cx="11.5" cy="4.5" r="1.3" fill="currentColor"/>',
  fit: '<path d="M2.5 13 13.5 3"/><circle cx="5.5" cy="9" r="1.2" fill="currentColor"/><circle cx="10" cy="7" r="1.2" fill="currentColor"/>',
  wire: '<path d="M2.5 11.5h5v-7h6"/>',
  battery: '<path d="M2 8h4.5M6.5 4v8M9.5 6v4M9.5 8H14"/>',
  resistor: '<path d="M1.5 8h3M11.5 8h3"/><rect x="4.5" y="6" width="7" height="4"/>',
  lamp: '<circle cx="8" cy="8" r="4"/><path d="m5.2 5.2 5.6 5.6m0-5.6-5.6 5.6"/>',
  capacitor: '<path d="M2 8h4.5M9.5 8H14M6.5 4v8M9.5 4v8"/>',
  diode: '<path d="M2 8h3.5M11 8h3M5.5 4.5 11 8l-5.5 3.5zM11 4.5v7"/>',
  switch: '<path d="M2 8h3M11 8h3M5 8l5.5-3.5"/>',
  ammeter: '<circle cx="8" cy="8" r="4.6"/><path d="m6.2 10.2 1.8-4.6 1.8 4.6M6.8 8.8h2.4"/>',
  voltmeter: '<circle cx="8" cy="8" r="4.6"/><path d="m6.3 5.8 1.7 4.4 1.7-4.4"/>',
  source: '<circle cx="8" cy="8" r="4.6"/><path d="M5.5 8c.8-2 1.7-2 2.5 0s1.7 2 2.5 0"/>',
  ray: '<path d="M2.5 12 8 7l5.5 5"/><path d="M5 9.3 5.6 10.6 4.2 10.4" fill="currentColor"/>',
  mirror: '<path d="M3 13 13 3" stroke-width="2.2"/><path d="m6 13 1.5-1.5m1.5-1.5 1.5-1.5"/>',
  interface: '<path d="M2 8h12"/><path d="M8 3v10" stroke-dasharray="1.6 1.6"/>',
  lens: '<path d="M8 2.5v11M6 4.5 8 2.5l2 2M6 11.5l2 2 2-2"/>',
  wave: '<path d="M1.5 8c1.6-4 3.3-4 4.9 0s3.3 4 4.9 0 2.4-2.6 3.2-1.6"/>',
}
// starters for a new figure
const STARTERS = [
  { id: 'incline', name: 'Forces on an incline', fig: { w: 16, h: 10, items: [{ t: 'incline', id: 'i1', x: 4, y: 2, len: 8, angle: 30 }, { t: 'body', id: 'b1', x: 7.78, y: 4.65, w: 1.2, h: 0.8, rot: 30, label: 'm' }] } },
  { id: 'forces', name: 'Forces on a body', fig: { w: 14, h: 10, items: [{ t: 'line', id: 's1', x1: 4, y1: 4, x2: 10, y2: 4, surface: true }, { t: 'body', id: 'b1', x: 7, y: 4.4, w: 1.2, h: 0.8, label: 'm' }] } },
  { id: 'circuit', name: 'Circuit', fig: { w: 16, h: 10, items: [{ t: 'comp', id: 'e1', kind: 'battery', x1: 2, y1: 3, x2: 2, y2: 7 }, { t: 'wire', id: 'w1', pts: [[2, 7], [2, 9], [14, 9], [14, 1], [2, 1], [2, 3]] }] } },
  { id: 'graph', name: 'Graph with a fitted line', fig: { w: 16, h: 10, items: [{ t: 'axes', id: 'ax', x: 4, y: 2.5, w: 8, h: 5, xl: 't', xu: 's', yl: 'v', yu: 'm/s', xmin: 0, xmax: 5, ymin: 0, ymax: 12 }] } },
  { id: 'rays', name: 'Ray diagram', fig: { w: 16, h: 10, items: [{ t: 'interface', id: 'if', x1: 1, y1: 5, x2: 15, y2: 5, n1: 'air', n2: 'water' }] } },
  { id: 'abc', name: 'Triangle ABC', fig: { w: 14, h: 10, items: [{ t: 'poly', id: 'p1', pts: [[3, 2.5], [11, 2.5], [5, 7.5]], names: ['A', 'B', 'C'] }] } },
  { id: 'right', name: 'Right triangle', fig: { w: 14, h: 10, items: [{ t: 'poly', id: 'p1', pts: [[3, 2.5], [10, 2.5], [10, 6.5]], lock: [0, 90, 0], ang: [0, 1, 0] }] } },
  { id: 'circle', name: 'Circle\u200b', fig: { w: 12, h: 10, items: [{ t: 'circle', id: 'c1', x: 6, y: 5, r: 3 }, { t: 'point', id: 'p1', x: 6, y: 5, label: 'O' }] } },
  { id: 'xy', name: 'Axes', fig: { w: 12, h: 10, items: [{ t: 'axes', id: 'ax', x: 2, y: 2, w: 8, h: 6, xl: 'x', yl: 'y', xmin: 0, xmax: 8, ymin: 0, ymax: 6 }] } },
  { id: 'blank', name: 'Blank', fig: { w: 16, h: 10, items: [] } },
]

// a figure -> a PNG data URL (for the grader, which reads pictures as PNG), or null
export async function toPng(figure, scale = 2) {
  const svg = F.render(figure)
  const w = Number(svg.match(/width="(\d+)/)?.[1] || 400)
  const h = Number(svg.match(/height="(\d+)/)?.[1] || 300)
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const c = document.createElement('canvas')
    c.width = w * scale
    c.height = h * scale
    const g = c.getContext('2d')
    g.scale(scale, scale)
    g.drawImage(img, 0, 0, w, h)
    return c.toDataURL('image/png')
  } catch {
    return null
  } finally {
    URL.revokeObjectURL(url)
  }
}

// The figure without the empty edges of its page: what is drawn is measured by the browser, letters and all, and that
// box is what is shown of it. The page itself stays, so the figure opens again as it was drawn.
const EDGE = 12
export function cropped(figure) {
  const box = document.createElement('div')
  box.style.cssText = 'position:fixed;left:-9999px;top:0;visibility:hidden'
  box.innerHTML = F.render(figure, { whole: true, transparent: true })
  document.body.append(box)
  try {
    const b = box.firstChild.getBBox()
    if (!(b.width || b.height)) return figure
    const [x, y] = [Math.floor(b.x - EDGE), Math.floor(b.y - EDGE)]
    return { ...figure, crop: [x, y, Math.ceil(b.x + b.width + EDGE) - x, Math.ceil(b.y + b.height + EDGE) - y] }
  } catch {
    return figure
  } finally {
    box.remove()
  }
}

let open = null
export const isOpen = () => Boolean(open)
// the page goes elsewhere (Back): closes with what is drawn, or without when nothing was changed
export const leave = () => open?.leave()

// What is being drawn is kept in this tab while it is drawn, so a reload, a Cancel by mistake or an answer that went
// away never costs it: { from: the figure it began as ('' for a new one), fig }. It goes when the figure stands in the
// answer (settled).
const DRAFT = 'desq-figure-draft'
export function draft() {
  try {
    const d = JSON.parse(sessionStorage.getItem(DRAFT))
    return d && F.clean(d.fig) ? d : null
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
// a figure that had nowhere to go: Ctrl+V, or "Your last drawing", brings it back in the next one
export const keep = (fig) => {
  clip = { times: -1, items: structuredClone(fig.items) }
  keepDraft('', fig)
}

// Opens the editor. figure: a figure to change, or null for a new one. Resolves with the figure (JSON object) when
// it is inserted, or null when it is closed without. set: 'maths' or 'physics', the subject whose tools are shown.
export function edit(figure = null, { title = '', set = '' } = {}) {
  if (open) return Promise.resolve(null)
  return new Promise((resolve) => {
    open = mount(F.clean(figure), Boolean(figure), title, set, (out) => {
      open = null
      resolve(out)
    })
  })
}

function mount(start, existing, title, subject, done) {
  let set = SETS[subject] ? subject : SETS[stored(PREF.set)] ? stored(PREF.set) : 'physics'
  const back = document.activeElement
  let fig = start ? structuredClone(start) : { v: 1, w: 16, h: 10, items: [] }
  let tool = 'select'
  let sels = [] // the ids that are selected
  let sel = null // the one selected item's id, when it is only one
  let op = null // the drag or the polyline being drawn
  let armedEsc = false
  const pick = (...ids) => {
    sels = [...new Set(ids)].filter(Boolean)
    sel = sels.length === 1 ? sels[0] : null
  }
  let pen = {} // the look of what is drawn next
  let typing = null // the text that is being typed on the drawing
  // a new figure begins in the unit that was chosen for its subject
  const usualUnit = () => {
    if (stored(set === 'maths' ? PREF.rad : PREF.physicsRad) === '1') fig.rad = true
    else delete fig.rad
  }
  if (!existing) usualUnit()
  const undo = []
  const redo = []
  let n = fig.items.length
  const newId = (t) => {
    let id
    do id = t[0] + ++n
    while (fig.items.some((i) => i.id === id))
    return id
  }
  const startJson = JSON.stringify(fig)
  const changed = () => JSON.stringify(fig) !== startJson
  const from = existing ? startJson : ''
  // a drawing that never reached the answer: this figure's own, or for a new figure whichever was last
  const last = draft()
  let offer = last && (existing ? last.from === from : true) && JSON.stringify(F.clean(last.fig)) !== startJson ? last.fig : null
  let draftTimer = 0
  const flushDraft = () => {
    clearTimeout(draftTimer)
    draftTimer = 0
    if (fig.items.length && changed()) keepDraft(from, fig)
  }

  const root = document.createElement('div')
  root.className = 'fig-modal'
  root.innerHTML = `<div class="fig-dialog" role="dialog" aria-modal="true" aria-labelledby="fig-title">
    <header class="fig-head"><h2 id="fig-title">${esc(title || (existing ? 'Change the figure' : 'New figure'))}</h2><span class="fig-keys" aria-hidden="true"><kbd>Enter</kbd> label or angle<i></i><kbd>[</kbd><kbd>]</kbd> turn<i></i><kbd>M</kbd> mirror<i></i><kbd>+</kbd><kbd>−</kbd> size<i></i><kbd>1</kbd>–<kbd>6</kbd> color<i></i><kbd>Ctrl</kbd><kbd>Enter</kbd> insert</span><span class="grow"></span>
      <div class="fig-seg fig-unit" role="group" aria-label="Unit of angles"><button type="button" data-rad="0">°</button><button type="button" data-rad="1">rad</button></div>
      <div class="fig-back"><button type="button" data-fig="undo" aria-label="Undo (Ctrl+Z)"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3 2.5 6.5 6 10M3 6.5h6.5a3.5 3.5 0 0 1 0 7H7"/></svg></button><button type="button" data-fig="redo" aria-label="Redo (Ctrl+Shift+Z)"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m10 3 3.5 3.5L10 10M13 6.5H6.5a3.5 3.5 0 0 0 0 7H9"/></svg></button></div>
      <button type="button" class="btn small ghost" data-fig="cancel">Cancel</button><button type="button" class="btn small primary" data-fig="done">${existing ? 'Update figure' : 'Insert figure'}</button></header>
    <div class="fig-body">
      <nav class="fig-tools" aria-label="Tools"></nav>
      <div class="fig-stage"><div class="fig-starters" hidden></div><div class="fig-canvas" data-own-zoom tabindex="0" role="application" aria-label="Drawing area. Tools have one-key shortcuts; the list on the right reads the drawing."></div><div class="fig-look" role="group" aria-label="Color and line">${COLOR_TITLES.map((c, k) => `<button type="button" class="swatch" data-look="${k + 1}" aria-label="${c} (${k + 1})" style="--c: ${F.INK_COLORS[k]}">${k + 1}</button>`).join('')}<i></i>${Object.entries(LOOK_KEYS).map(([key, k]) => `<button type="button" data-look="${key}" aria-label="${LOOK_NAMES[k]} (${key})"><svg viewBox="0 0 16 16" aria-hidden="true">${LOOK_ICONS[k]}</svg><span>${key}</span></button>`).join('')}</div><div class="fig-zoom"><button type="button" data-fig="out" aria-label="Zoom out">−</button><button type="button" data-fig="fitview" aria-label="Show the whole figure">100 %</button><button type="button" data-fig="in" aria-label="Zoom in">+</button></div><p class="fig-hint" aria-live="polite"></p></div>
      <aside class="fig-side"><div class="fig-insp"></div><section class="fig-reads"><h3>What the grader reads</h3><ol></ol></section></aside>
    </div></div>`
  document.body.appendChild(root)
  document.documentElement.classList.add('fig-open')
  const $ = (s) => root.querySelector(s)
  const canvas = $('.fig-canvas')
  const hint = $('.fig-hint')

  // ---- the tool bar: the subject's own tools, grouped
  const allKeys = stored(PREF.keys) === '1'
  const nameOf = (t) => SETS[set].names[t] || toolOf(t)[2]
  const keyOf = (t) => toolOf(t)[1].toUpperCase() || (allKeys && toolOf(t)[3] ? '⇧' + toolOf(t)[3].toUpperCase() : '')
  const inSet = (t) => Object.values(SETS[set].groups).some((g) => g.includes(t))
  // a folded group is open when it was left open, or while one of its tools is in hand or on the drawing
  const unfolded = new Set(stored(PREF.open).split('|').filter(Boolean))
  const groupOf = (t) => Object.entries(SETS[set].groups).find(([, ids]) => ids.includes(t))?.[0]
  const isUnfolded = (g) => !FOLDED.includes(g) || unfolded.has(g)
  const unfold = (g, on = true) => {
    on ? unfolded.add(g) : unfolded.delete(g)
    toolBar()
  }
  for (const it of fig.items) unfolded.add(groupOf(it.t === 'comp' ? it.kind : it.t))
  function toolBar() {
    const at = document.activeElement // drawn again below: the keys go on to the drawing
    const held = at && root.contains(at) && at.closest('.fig-tools, .fig-starters') && (at.dataset.group ? `[data-group="${at.dataset.group}"]` : at.dataset.set ? `[data-set="${at.dataset.set}"]` : '.fig-canvas')
    $('.fig-tools').innerHTML = `<div class="fig-seg fig-set" role="group" aria-label="Tools for">${[['maths', 'Maths'], ['physics', 'Physics']].map(([id, name]) => `<button type="button" data-set="${id}" aria-pressed="${id === set}">${name}</button>`).join('')}</div>`
      + Object.entries(SETS[set].groups).map(([g, ids]) => `<div class="fig-group">${FOLDED.includes(g) ? `<button type="button" class="fg-name" data-group="${esc(g)}" aria-expanded="${isUnfolded(g)}"><span>${esc(g)}</span><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m6 4 4 4-4 4"/></svg></button>` : `<span class="fg-name">${esc(g)}</span>`}${(isUnfolded(g) ? ids : []).map((id) => `<button type="button" class="fig-tool" data-tool="${id}" aria-pressed="${id === tool}"><svg viewBox="0 0 16 16" aria-hidden="true">${ICONS[id] || ''}</svg><span class="tn">${esc(nameOf(id))}</span>${keyOf(id) ? `<kbd>${esc(keyOf(id))}</kbd>` : ''}</button>`).join('')}</div>`).join('')
    if (held) $(held)?.focus()
    $('.fig-starters').innerHTML = existing ? '<p>Your last changes did not reach the answer.</p><button type="button" class="btn small" data-fig="last">Bring them back</button>' : `<p>Start from</p>${offer ? '<button type="button" class="btn small primary" data-fig="last">Your last drawing</button>' : ''}${SETS[set].starters.map((id) => STARTERS.find((s) => s.id === id)).map((s) => `<button type="button" class="btn small" data-starter="${s.id}">${esc(s.name)}</button>`).join('')}`
  }
  const setSubject = (to) => {
    if (to === set) return
    set = to
    if (!SETS[subject]) store(PREF.set, set)
    if (!existing && !fig.items.length) usualUnit()
    toolBar()
    setTool(inSet(tool) ? tool : 'select')
    inspect()
  }

  const setTool = (t) => {
    if (t === 'fit') return fitLine()
    tool = t
    op = null
    if (!isUnfolded(groupOf(t))) unfold(groupOf(t))
    // the handles of something else would be in the way of the new one
    if (t !== 'select' && sels.length) pick(), inspect()
    canvas.classList.toggle('placing', t !== 'select')
    for (const b of root.querySelectorAll('[data-tool]')) b.setAttribute('aria-pressed', String(b.dataset.tool === t))
    say(TOOL_HINT[t] || '')
    draw()
  }
  const TOOL_HINT = {
    select: 'Drag to move, pull a handle to size or turn, drag over an empty place to select many. Ctrl and scroll zooms, Space and drag moves the view.',
    body: 'Click to place a body. Near an incline or a surface it sits on it.',
    arrow: 'Drag from a body (or anywhere) to draw an arrow; it snaps to 0, 30, 45, 60, 90° and the incline. Then type its label.',
    line: 'Drag to draw a line.',
    incline: 'Click to place an incline, or drag to its top.',
    wire: 'Click grid points to lay a wire; Enter or a double click ends it.',
    ray: 'Click points along the ray; Enter or a double click ends it.',
    data: 'Click inside the axes to add a measured point, or type the points on the right.',
    axes: 'Click where the origin goes, or drag to the size; set the quantities and units on the right.',
    text: 'Click where the text goes and type it there. Two spaces open a formula.',
    label: 'Click to put down the next letter; type to write something else, two spaces for a formula. Esc puts the tool away.',
    triangle: 'Click where its first corner goes. Then pull a corner, or click an angle to type it.',
    right: 'Click where its first corner goes. The right angle stays while you pull the corners.',
    rect: 'Click, or drag to the size.',
    polygon: 'Click the corners; Enter, a double click or the first corner closes the shape.',
    angle: 'Click near a corner of a triangle to mark its angle, or anywhere to place an angle mark.',
  }
  for (const c of F.COMPONENTS) TOOL_HINT[c] = 'Drag from one grid point to another: the component sits between them. Wires join at grid points.'
  TOOL_HINT.mirror = TOOL_HINT.interface = 'Drag to draw it.'
  const say = (t) => (hint.textContent = t)

  // ---- history
  const snapshot = () => {
    undo.push(JSON.stringify(fig))
    if (undo.length > 200) undo.shift()
    redo.length = 0
  }
  const restore = (json) => {
    fig = JSON.parse(json)
    pick(...sels.filter((id) => fig.items.some((i) => i.id === id)))
    draw()
    inspect()
  }
  // One step back or forward. Ctrl+Z comes here wherever the focus is (public/edithistory.js), also from a name field.
  function step(from, to) {
    if (op && op.kind !== 'poly') return cancelOp()
    if (op) {
      // a line that is drawn point by point goes back a point at a time
      if (from === redo) return
      op.pts.pop()
      if (!op.pts.length) op = null
      return draw()
    }
    endTyping()
    snapPending = false
    base = null
    if (from.length) {
      const had = new Set(fig.items.map((i) => i.id))
      to.push(JSON.stringify(fig))
      restore(from.pop())
      // what came back is in hand again
      const back = fig.items.map((i) => i.id).filter((id) => !had.has(id))
      if (back.length) {
        pick(...back)
        draw()
        inspect()
      }
    }
    canvas.focus()
  }
  root.addEventListener('dq-history', (e) => (e.detail === 'redo' ? step(redo, undo) : step(undo, redo)))

  // ---- coordinates
  const toUnits = (ev) => {
    const svg = canvas.querySelector('svg')
    const r = svg.getBoundingClientRect()
    const k = r.width / (fig.w * F.UNIT + 2 * PAD)
    return [(ev.clientX - r.left) / k / F.UNIT - PAD / F.UNIT, fig.h - ((ev.clientY - r.top) / k - PAD) / F.UNIT]
  }
  const snapPt = (p, step = 0.5, free = false) => (free ? p.map(r2) : p.map((v) => Math.round(v / step) * step))
  // the thing under the pointer, or a few pixels from it (a thin line is hard to hit), or the one it is inside of
  const itemAt = (ev, p = null) => {
    for (const d of [0, 2, 4, 6, 8]) {
      for (const [x, y] of d ? [[d, 0], [-d, 0], [0, d], [0, -d], [d, d], [-d, d], [d, -d], [-d, -d]] : [[0, 0]]) {
        const at = d ? under(ev, x, y) : ev.target
        const id = canvas.contains(at) && at.closest('[data-id]')?.dataset.id
        if (id) return id
      }
    }
    return p && Shape.insideOf(fig, p)
  }
  const under = (ev, x, y) => document.elementFromPoint(ev.clientX + x, ev.clientY + y)

  // ---- the view: z is the zoom, x and y where the page's corner is on the stage; mine: moved by hand, so left alone
  const view = { z: 1, x: 0, y: 0, mine: false }
  const pageSize = () => [fig.w * F.UNIT + 2 * PAD, fig.h * F.UNIT + 2 * PAD]
  const showView = () => {
    const svg = canvas.querySelector('svg')
    if (svg) {
      svg.style.width = pageSize()[0] * view.z + 'px'
      svg.style.transform = `translate(${view.x}px, ${view.y}px)`
    }
    $('[data-fig="fitview"]').textContent = `${Math.round(view.z * 100)} %`
    placeTyping()
  }
  const wholeView = () => {
    const [w, h] = pageSize()
    const [W, H] = [canvas.clientWidth, canvas.clientHeight]
    view.z = Math.max(0.2, Math.min(ZOOM.start, (W - 36) / w, (H - 36) / h))
    view.x = (W - w * view.z) / 2
    view.y = (H - h * view.z) / 2
    view.mine = false
  }
  // zoom about a place on the stage (its middle when none is given)
  const zoomBy = (k, ev = null) => {
    const r = canvas.getBoundingClientRect()
    const [cx, cy] = ev ? [ev.clientX - r.left, ev.clientY - r.top] : [r.width / 2, r.height / 2]
    const z = Math.max(ZOOM.min, Math.min(ZOOM.max, view.z * k))
    pan(cx - ((cx - view.x) / view.z) * z - view.x, cy - ((cy - view.y) / view.z) * z - view.y, z)
    draw() // the handles keep their size on the screen
  }
  const pan = (dx, dy, z = view.z) => {
    const [w, h] = pageSize()
    view.z = z
    // a corner of the page always stays in sight
    view.x = Math.max(60 - w * z, Math.min(canvas.clientWidth - 60, view.x + dx))
    view.y = Math.max(60 - h * z, Math.min(canvas.clientHeight - 60, view.y + dy))
    view.mine = true
    showView()
  }
  const get = (id) => fig.items.find((i) => i.id === id)
  const nearBodyOrPoint = (p) => {
    let best = null
    let bd = 1.2
    for (const i of fig.items) {
      if (i.t !== 'body' && i.t !== 'point') continue
      const d = Math.hypot(i.x - p[0], i.y - p[1]) - (i.t === 'body' ? Math.max(i.w, i.h) / 2 : 0)
      if (d < bd) (bd = d), (best = i)
    }
    return best
  }

  // ---- drawing
  function draw() {
    // an empty figure is still a page with its grid (render draws "No figure" for one, at another size)
    const empty = !fig.items.length
    let svg = F.render(empty ? { ...fig, items: [{ t: 'point', id: 'none', x: 0, y: 0 }] } : fig, { grid: true, ids: true, transparent: true })
    if (empty) svg = svg.replace(/<g data-id="none">.*?<\/g>/, '')
    // the selection, the handles and what is being drawn, on top
    const X = (x) => PAD + x * F.UNIT
    const Y = (y) => PAD + (fig.h - y) * F.UNIT
    let over = ''
    const it = sel ? get(sel) : null
    const px = 1 / view.z
    if (it && op?.kind !== 'poly' && op?.kind !== 'box') {
      for (const h of Shape.handlesOf(fig, it, px / F.UNIT)) {
        const [x, y] = [X(h.x), Y(h.y)]
        if (h.stem) over += `<path class="fig-stem" d="M${X(h.stem[0])} ${Y(h.stem[1])}L${x} ${y}"/>`
        over += `<g class="fig-h ${h.kind}" data-handle="${h.h}"><circle class="hit" cx="${x}" cy="${y}" r="${10 * px}"/><circle cx="${x}" cy="${y}" r="${(h.kind === 'size' ? 4.5 : 5.5) * px}"/></g>`
      }
    }
    // many things have one handle to turn them all
    if (sels.length > 1 && (!op || op.kind === 'spin')) {
      const b = groupBox()
      if (b) {
        const [x, y] = op ? [X(op.grip[0]), Y(op.grip[1])] : [X((b[0] + b[2]) / 2), Y(b[3]) - 34 * px]
        const from = op ? [X(op.c[0]), Y(op.c[1])] : [x, y + 26 * px]
        over += `<path class="fig-stem" d="M${from[0]} ${from[1]}L${x} ${y}"/><g class="fig-h turn" data-handle="spin"><circle class="hit" cx="${x}" cy="${y}" r="${10 * px}"/><circle cx="${x}" cy="${y}" r="${5.5 * px}"/></g>`
      }
    }
    if (it && !op) over += angleNotes(it, X, Y, px)
    if (op?.kind === 'box' && op.to) {
      const [[ax, ay], [bx, by]] = [op.p, op.to]
      over += `<rect class="fig-box" x="${X(Math.min(ax, bx))}" y="${Y(Math.max(ay, by))}" width="${Math.abs(bx - ax) * F.UNIT}" height="${Math.abs(by - ay) * F.UNIT}"/>`
    }
    if (op?.note) over += `<text class="fig-note" x="${X(op.at[0]) + 16 * px}" y="${Y(op.at[1]) - 14 * px}" font-size="${12.5 * px}" stroke-width="${4 * px}">${esc(op.note)}</text>`
    if (op?.kind === 'poly' && op.pts.length) {
      const pts = [...op.pts, op.hover || op.pts.at(-1)]
      over += `<path class="fig-ghost" d="${pts.map((p, k) => `${k ? 'L' : 'M'}${X(p[0])} ${Y(p[1])}`).join('')}"/>`
      if (op.t === 'polygon') over += `<circle class="fig-cross" cx="${X(pts[0][0])}" cy="${Y(pts[0][1])}" r="${4 * px}"/>`
    }
    if (op?.kind === 'hover' && op.p) over += `<circle class="fig-cross" cx="${X(op.p[0])}" cy="${Y(op.p[1])}" r="3"/>`
    svg = svg.replace('</svg>', `<g class="fig-over">${over}</g></svg>`)
    canvas.innerHTML = svg
    showView()
    for (const id of sels) canvas.querySelector(`[data-id="${CSS.escape(id)}"]`)?.classList.add('sel')
    if (!op?.moved) readOut() // in words again when the hand lets go
    if (changed() && !typing) {
      if (existing) offer = null
      if (!op?.moved) {
        clearTimeout(draftTimer)
        draftTimer = setTimeout(flushDraft, 300)
      }
    }
    $('.fig-starters').hidden = existing ? !offer : fig.items.length > 0
    if (typing && !typing.input.classList.contains('tex')) canvas.querySelector(`[data-id="${CSS.escape(typing.id)}"]`)?.classList.add('typing')
    $('[data-fig="undo"]').disabled = !undo.length && op?.kind !== 'poly'
    $('[data-fig="redo"]').disabled = !redo.length
    $('.fig-unit').hidden = set !== 'maths' && !fig.rad && stored(PREF.physicsRad) !== '1'
    for (const b of root.querySelectorAll('[data-rad]')) b.setAttribute('aria-pressed', String(Boolean(fig.rad) === (b.dataset.rad === '1')))
    const now = lookNow()
    for (const b of root.querySelectorAll('[data-look]')) {
      const k = LOOK_KEYS[b.dataset.look]
      b.setAttribute('aria-pressed', String(k ? Boolean(now[k]) : (now.c || 0) === Number(b.dataset.look) - 1))
    }
  }
  const readOut = () => ($('.fig-reads ol').innerHTML = F.describe(fig).map((l) => `<li>${esc(l)}</li>`).join('') || '<li class="muted">Nothing drawn yet.</li>')
  // on a triangle in hand each corner says its angle (a click there types it) and shows a padlock when it is locked
  const padlock = (x, y, px) => `<g class="fig-lock" transform="translate(${x} ${y}) scale(${px * 0.82}) translate(-8 -8)">${PADLOCK}</g>`
  function angleNotes(it, X, Y, px) {
    if (it.t === 'incline' && it.lock) {
      const [x, y] = F.inclineGeom(it).low
      return padlock(X(x), Y(y) + 16 * px, px)
    }
    if (it.t === 'arrow' && it.lock) {
      const byId = new Map(fig.items.map((i) => [i.id, i]))
      const [a, b] = [F.arrowStart(it, byId), F.arrowEnd(it, byId)]
      return padlock(X((a[0] + b[0]) / 2) + 12 * px, Y((a[1] + b[1]) / 2) + 12 * px, px)
    }
    if (it.t !== 'poly' || it.pts.length !== 3) return ''
    return it.pts.map((p, i) => {
      const { out, size } = F.cornerDirs(it.pts, i)
      const at = (d) => [X(p[0]) - d * px * Math.cos((out * Math.PI) / 180), Y(p[1]) + d * px * Math.sin((out * Math.PI) / 180)]
      const marked = it.ang?.[i]
      const lock = it.lock?.[i]
      if (marked) return lock ? padlock(...at(it.names?.[i] ? -42 : -18), px) : ''
      const [x, y] = at(26 + Math.min(26, 420 / size))
      const text = F.angText(size, fig.rad)
      return `<g class="fig-angle" data-angle="${i}"><circle class="hit" cx="${x}" cy="${y}" r="${13 * px}"/><text x="${x}" y="${y}" font-size="${11.5 * px}" stroke-width="${3.5 * px}">${esc(text)}</text></g>${lock ? padlock(x, y - 14 * px, px) : ''}`
    }).join('')
  }

  // ---- turning and mirroring what is selected
  const groupBox = () => Shape.boxOf(Shape.together(fig, sels).map(get))
  // the buttons for it, the same for one thing and for many
  const TURNS = [['left', 'Turn left (])', '<path d="M4 3v3.5h3.5M4.3 6.3a5 5 0 1 1-.9 3.7"/>'], ['rightturn', 'Turn right ([)', '<path d="M12 3v3.5H8.5M11.7 6.3a5 5 0 1 0 .9 3.7"/>'], ['flip', 'Mirror (M)', '<path d="M8 2v12" stroke-dasharray="1.8 1.6"/><path d="M6 4.5v7H1.8zM10 4.5v7h4.2z"/>'], ['flipdown', 'Mirror upside down (Shift+M)', '<path d="M2 8h12" stroke-dasharray="1.8 1.6"/><path d="M4.5 6h7V1.8zM4.5 10h7v4.2z"/>']]
  const turnRow = () => `<div class="fi-turns" role="group" aria-label="Turn and mirror">${TURNS.map(([id, name, d]) => `<button type="button" class="fi-lock" data-fig="${id}" aria-label="${name}"><svg viewBox="0 0 16 16" aria-hidden="true">${d}</svg></button>`).join('')}</div>`
  function turnBy(way) {
    const it = sel ? get(sel) : null
    const before = JSON.stringify(fig)
    if (it) {
      const held = Shape.riders(fig, it.id)
      if (!Shape.turn(fig, it, way)) return say(it.lock ? 'This angle is locked: the padlock on the right lets it go.' : 'This one always stands upright.')
      Shape.reseat(fig, it.id, held)
    } else {
      const items = Shape.together(fig, sels).map(get)
      if (!items.length) return
      const step = items.some((i) => i.t === 'comp' || i.t === 'wire') ? 90 : 15
      Shape.spin(items, way * step, Shape.pivotOf(items))
    }
    fig = F.clean(fig) || fig
    commit(before)
    draw()
    inspect()
    if (it?.t === 'arrow') say(`${it.label || 'Arrow'}: ${F.angText(it.dir, fig.rad)}`)
  }
  function mirror(down) {
    if (!sels.length) return say('Select what to mirror first.')
    const before = JSON.stringify(fig)
    Shape.flip(Shape.together(fig, sels, true).map(get), down)
    fig = F.clean(fig) || fig
    commit(before)
    draw()
    inspect()
  }

  // ---- the look: of what is selected, else of what is drawn next
  const lookNow = () => (sels.length ? get(sels[0]) || {} : pen)
  const inked = (it) => {
    for (const [k, v] of Object.entries(pen)) if (v && F.canLook(it, k)) it[k] = v
    return it
  }
  function setLook(key) {
    const k = LOOK_KEYS[key]
    const c = Number(key) - 1
    const plain = String(key) === '0'
    const on = sels.map(get).filter((it) => plain || F.canLook(it, k || 'c'))
    if (sels.length && !on.length) return say(k ? 'This has no such line or shade.' : 'This keeps its own colors.')
    const all = sels.length ? on : [pen]
    if (sels.length) snapshot()
    const to = k && !all.every((it) => it[k])
    for (const it of all) {
      if (plain) for (const x of ['c', 'dash', 'bold', 'fill']) delete it[x]
      else if (k) to ? (it[k] = true) : delete it[k]
      else if (c) it.c = c
      else delete it.c
    }
    draw()
    if (sels.length) return inspect()
    const words = [pen.c && COLOR_TITLES[pen.c], ...Object.keys(LOOK_NAMES).filter((x) => pen[x]).map((x) => LOOK_NAMES[x])].filter(Boolean)
    say(words.length ? `Drawn next: ${words.join(', ').toLowerCase()}. 0 makes it plain again.` : 'What you draw next is plain black.')
  }

  // ---- the formula editor of the answers in any field for words: two spaces open it, two more (or Enter) close it.
  // The field keeps the LaTeX and hears about every change, so the drawing follows. For a text the formula stands
  // between $ signs among its words; a label is one formula.
  let formula = null // { field, box, mf, end() }
  function openFormula(field, { words = false, latex = '', at = null } = {}) {
    const MQ = window.MathQuill?.getInterface?.(2)
    if (!MQ) return false
    formula?.end()
    const [left, right] = at || [field.value, '']
    const box = document.createElement('span')
    box.className = `fig-formula${field.classList.contains('fig-type') ? ` ${field.className}` : ''}`
    box.innerHTML = '<span class="ff-words"></span><span class="ff-field math-editor-equation-field" translate="no"></span><span class="ff-words"></span>'
    const [before, host, after] = box.children
    if (words) (before.textContent = left), (after.textContent = right)
    field.before(box)
    formula = { field, box, end: (done) => end(done) } // before the field goes: losing the cursor here is no end
    field.hidden = true
    const write = () => {
      const tex = mf.latex().trim()
      field.value = words ? `${left}${tex && `$${tex}$`}${right}` : tex
      field.dispatchEvent(new Event('input', { bubbles: true }))
    }
    let ready = false
    const mf = MQ.MathField(host, {
      spaceBehavesLikeTab: false,
      sumStartsWithNEquals: false,
      autoCommands: 'pi sqrt sum int infty',
      handlers: { edit: () => ready && write(), enter: () => end(true), deleteOutOf: () => !mf.latex().trim() && end() },
    })
    if (latex) mf.latex(latex)
    ready = true
    let gone = false
    // done: Enter, the words are finished too
    const end = (done = false) => {
      if (gone) return
      gone = true
      formula = null
      field.hidden = false
      box.remove()
      if (!field.isConnected) return
      field.focus()
      if (done) field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
      else if (words) field.setSelectionRange(...Array(2).fill(field.value.length - right.length))
    }
    let spaced = false
    host.addEventListener('keydown', (e) => {
      const was = spaced
      spaced = e.key === ' ' && !e.repeat
      if (e.key === 'Escape') end()
      else if (was && spaced) {
        mf.keystroke('Backspace')
        end(!words)
      } else return
      e.preventDefault()
      e.stopPropagation()
    }, true)
    // a click elsewhere finishes it, as it finishes the field
    host.addEventListener('focusout', () => setTimeout(() => {
      if (gone || box.contains(document.activeElement)) return
      gone = true
      formula = null
      field.hidden = false
      box.remove()
      if (typing?.input === field) endTyping()
      else field.dispatchEvent(new Event('change', { bubbles: true }))
    }, 0))
    placeTyping()
    mf.focus()
    return true
  }
  // two spaces in a field for words: a formula begins there (a Mac makes a full stop of the first one)
  const takesFormula = (f) => f.matches?.('.fig-type, .fig-insp input[data-k="label"], .fig-insp input[data-k="text"], .fig-insp input[data-list]')
  root.addEventListener('input', (e) => {
    const f = e.target
    if (!takesFormula(f) || stored('desq-double-space') === '0') return
    const c = f.selectionStart
    const two = f.value.slice(0, c).match(/( {2}|\. )$/)
    if (!e.data || !two || (two[0] !== '  ' && e.data !== '. ')) return
    const words = f.classList.contains('fig-type') ? !f.classList.contains('m') : f.dataset.k === 'text' && !get(sel)?.m
    const left = f.value.slice(0, c - 2)
    const right = f.value.slice(c)
    e.stopImmediatePropagation()
    // in a label all of it is the formula: what was typed so far begins it
    if (!openFormula(f, words ? { words, at: [left ? left + ' ' : '', right ? ' ' + right.trimStart() : ''] } : { latex: (left + right).trim() })) f.value = left + ' ' + right
  }, true)

  // ---- words typed on the drawing itself: a quick label or a text
  function typeAt(id, fresh = false) {
    endTyping()
    const it = get(id)
    if (it?.t !== 'text') return
    const input = document.createElement('input')
    input.className = `fig-type${it.m ? ' m' : ''}`
    input.setAttribute('aria-label', it.m ? 'Label' : 'Text')
    input.maxLength = F.MAX_TEXT
    input.value = it.text === NOTHING ? '' : it.text
    typing = { id, input, before: fresh ? null : JSON.stringify(fig) }
    input.oninput = () => {
      get(id).text = input.value || NOTHING
      const f = $('.fig-insp [data-k="text"]')
      if (f) f.value = input.value
      placeTyping()
      draw()
    }
    input.onblur = () => formula?.field !== input && endTyping()
    input.onkeydown = (e) => {
      if (!['Enter', 'Tab'].includes(e.key) || e.ctrlKey || e.metaKey) return
      e.preventDefault()
      e.stopPropagation()
      canvas.focus()
    }
    $('.fig-stage').append(input)
    draw()
    input.focus()
    input.select()
    // a label that is a formula opens as one
    if (it.m && F.isTex(input.value)) openFormula(input, { latex: input.value.replace(/^\$|\$$/g, '') })
  }
  function placeTyping() {
    const it = typing && get(typing.id)
    if (!it) return
    const k = view.z
    const open = formula?.field === typing.input
    const input = open ? formula.box : typing.input
    const tex = !open && F.isTex(input.value)
    typing.input.classList.toggle('tex', tex)
    if (tex) {
      // LaTeX is drawn as it is typed, with its source under it
      input.style.left = view.x + (PAD + it.x * F.UNIT) * k + 'px'
      input.style.top = view.y + (PAD + (fig.h - it.y) * F.UNIT) * k + 24 * k + 16 + 'px'
      input.style.fontSize = '13px'
      input.style.width = `calc(${Math.max(8, input.value.length + 2)}ch + 14px)`
      return
    }
    input.style.left = view.x + (PAD + it.x * F.UNIT) * k + 'px'
    input.style.top = view.y + (PAD + (fig.h - it.y) * F.UNIT) * k + 'px'
    input.style.fontSize = F.sizeOf(it) * k + 'px'
    if (!open) input.style.width = `calc(${Math.max(2, input.value.length + 1)}ch + 10px)`
  }
  function endTyping() {
    if (!typing) return
    const { id, input, before } = typing
    typing = null
    if (formula?.field === input) {
      formula.box.remove()
      formula = null
    }
    input.remove()
    const it = get(id)
    if (it && !it.text.replace(NOTHING, '').trim()) {
      // nothing was typed: nothing is left, also not a step to undo
      if (before) commit(before)
      else undo.pop()
      fig.items = fig.items.filter((i) => i !== it)
      pick()
    } else if (before) commit(before)
    draw()
    inspect()
  }
  // the next capital letter that nothing in the figure has yet
  function nextLetter() {
    const taken = new Set(fig.items.flatMap((i) => [i.label, i.t === 'text' && i.text, ...(i.names || [])]).filter(Boolean))
    for (let k = 0; ; k++) {
      const l = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[k % 26] + (k >= 26 ? `_${Math.floor(k / 26)}` : '')
      if (!taken.has(l)) return l
    }
  }

  // ---- the inspector: the selected item's numbers and words, or the figure's own size
  const FIELDS = {
    body: [['label', 'Label', 'text'], ['w', 'Width', 'num'], ['h', 'Height', 'num'], ['rot', 'Tilt (°)', 'ang']],
    point: [['label', 'Label', 'text'], ['x', 'x', 'num'], ['y', 'y', 'num']],
    arrow: [['label', 'Label', 'text'], ['dir', 'Direction (°)', 'ang'], ['len', 'Length', 'num'], ['kind', 'Kind', ['force', 'velocity', 'acceleration', 'vector', 'other']]],
    line: [['label', 'Label', 'text'], ['ends', 'Arrowheads', { 0: 'None', 1: 'One end', 2: 'Both ends' }], ['ticks', 'Marks of equal length', { 0: '0', 1: '1', 2: '2', 3: '3' }], ['dash', 'Dashed', 'bool'], ['surface', 'Surface (hatched)', 'bool']],
    incline: [['angle', 'Angle (°)', 'ang'], ['len', 'Base length', 'num'], ['left', 'Rises to the left', 'bool'], ['label', 'Angle label', 'text'], ['plain', 'Only the triangle', 'bool']],
    angle: [['label', 'Label', 'text'], ['a1', 'From (°)', 'ang'], ['a2', 'To (°)', 'ang'], ['r', 'Radius', 'num']],
    circle: [['label', 'Label', 'text'], ['r', 'Radius', 'num']],
    arc: [['label', 'Label', 'text'], ['r', 'Radius', 'num'], ['a1', 'From (°)', 'ang'], ['a2', 'To (°)', 'ang']],
    text: [['text', 'Text', 'text']],
    poly: [],
    axes: [['xl', 'Horizontal quantity', 'text'], ['xu', 'its unit', 'text'], ['yl', 'Vertical quantity', 'text'], ['yu', 'its unit', 'text'], ['xmin', 'x from', 'num'], ['xmax', 'x to', 'num'], ['ymin', 'y from', 'num'], ['ymax', 'y to', 'num'], ['w', 'Width', 'num'], ['h', 'Height', 'num']],
    comp: [['label', 'Label', 'text'], ['kind', 'Component', F.COMPONENTS], ['open', 'Open (switch)', 'bool']],
    mirror: [['label', 'Label', 'text']],
    interface: [['n1', 'Medium above', 'text'], ['n2', 'Medium below', 'text'], ['label', 'Label', 'text']],
    lens: [['label', 'Label', 'text'], ['kind', 'Kind', ['convex', 'concave']], ['f', 'Focal length', 'num'], ['h', 'Height', 'num']],
    wave: [['label', 'Label', 'text'], ['amp', 'Amplitude', 'num'], ['lambda', 'Wavelength', 'num'], ['len', 'Length', 'num']],
    ray: [['label', 'Label', 'text']],
    wire: [],
    data: [],
    fit: [['show', 'Show the slope on the figure', 'bool']],
  }
  const LOCKS = { incline: 'angle', arrow: 'dir' } // the angle of each that Enter locks
  const angValue = (d) => (fig.rad ? F.angText(d, true).replace(' rad', '') : String(r2(d)))
  const lockButton = (on, attr, name) => `<button type="button" class="fi-lock" ${attr} aria-pressed="${Boolean(on)}" aria-label="${name}"><svg viewBox="0 0 16 16" aria-hidden="true">${on ? PADLOCK : PADLOCK_OPEN}</svg></button>`
  // a triangle or another shape: a row for each corner with its name, its angle, the lock and the mark
  function cornerRows(it) {
    const three = it.pts.length === 3
    const name = (i) => it.names?.[i] || ''
    let html = `<div class="fi-corners${three ? '' : ' many'}"><span>Name</span><span>${fig.rad ? 'Angle (rad)' : 'Angle (°)'}</span>${three ? '<span>Lock</span>' : ''}<span>Mark</span>`
    it.pts.forEach((_, i) => {
      const v = F.cornerAngle(it.pts, i)
      html += `<input data-list="names" data-i="${i}" value="${esc(name(i))}" maxlength="40" aria-label="Name of corner ${i + 1}">`
      html += three ? `<input data-ang="${i}" inputmode="decimal" value="${esc(angValue(v))}" aria-label="Angle at corner ${i + 1}">${lockButton(it.lock?.[i], `data-lock="${i}"`, 'Keep this angle')}` : `<output data-size="${i}">${esc(angValue(v))}</output>`
      html += `<button type="button" class="fi-lock" data-mark="${i}" aria-pressed="${Boolean(it.ang?.[i])}" aria-label="Show this angle"><svg viewBox="0 0 16 16" aria-hidden="true">${ICONS.angle}</svg></button>`
      if (it.ang?.[i]) html += `<label class="fi-as"><span>written as</span><input data-list="ang" data-i="${i}" maxlength="40" value="${it.ang[i] === 1 ? '' : esc(it.ang[i])}" placeholder="${esc(F.angText(v, fig.rad))}"></label>`
    })
    html += `</div><div class="fi-sides"><span>Sides</span>${it.pts.map((_, i) => `<input data-list="sides" data-i="${i}" value="${esc(it.sides?.[i] || '')}" maxlength="40" placeholder="${esc(name(i) && name((i + 1) % it.pts.length) ? name(i) + name((i + 1) % it.pts.length) : String(i + 1))}" aria-label="Name of side ${i + 1}">`).join('')}</div>`
    if (three) {
      const rows = [['h', 'Height'], ['m', 'Median'], ['b', 'Bisector']]
      html += `<div class="fi-extra"><span>From corner</span>${it.pts.map((_, i) => `<b>${esc(name(i) || String(i + 1))}</b>`).join('')}${rows.map(([k, n]) => `<span>${n}</span>${it.pts.map((_, i) => `<button type="button" class="fi-lock" data-extra="${k}${i}" aria-pressed="${Boolean(it.extra?.includes(k + i))}" aria-label="${n}: ${esc(name(i) || String(i + 1))}"><svg viewBox="0 0 16 16" aria-hidden="true">${EXTRA_ICONS[k]}</svg></button>`).join('')}`).join('')}</div>
        <div class="fi-quick">${[['o', 'Circle around'], ['i', 'Circle inside']].map(([k, n]) => `<button type="button" class="btn small fi-toggle" data-extra="${k}" aria-pressed="${Boolean(it.extra?.includes(k))}">${n}</button>`).join('')}</div>`
    }
    return html + `<div class="fi-quick"><button type="button" class="btn small" data-fig="corners">Name the corners</button>${three ? '<button type="button" class="btn small" data-fig="sides">Name the sides</button>' : ''}</div>`
  }
  function inspect(focusLabel = false) {
    fillInspector(focusLabel)
    // the button that was pressed is gone with the old rows: the keys belong to the drawing again
    if (document.activeElement === document.body) canvas.focus()
  }
  function fillInspector(focusLabel) {
    const it = sel ? get(sel) : null
    const box = $('.fig-insp')
    if (box.contains(formula?.box)) formula = null
    base = null
    if (sels.length > 1) {
      box.innerHTML = `<h3>${sels.length} selected</h3><p class="muted small">Drag one of them to move them all, or the round handle to turn them.</p>${turnRow()}<button type="button" class="btn small" data-fig="copies">Duplicate (Ctrl+D)</button> <button type="button" class="btn small ghost fi-del" data-fig="delete">Remove (Del)</button>`
      return
    }
    if (!it) {
      box.innerHTML = `<h3>Figure</h3><label class="fi-row"><span>Title</span><input data-f="title" value="${esc(fig.title || '')}" placeholder="for example Forces on the block"></label>
        <label class="fi-row"><span>Width</span><input data-f="w" type="number" step="1" value="${fig.w}"></label><label class="fi-row"><span>Height</span><input data-f="h" type="number" step="1" value="${fig.h}"></label>
        <p class="muted small">Pick a tool on the left, or press its key. Numbers color what is selected.</p>`
      return
    }
    const name = it.t === 'comp' ? F.COMPONENT_NAME[it.kind] : it.t === 'poly' ? (it.rect ? 'Rectangle' : it.pts.length === 3 ? 'Triangle' : 'Polygon') : it.t === 'text' && it.m ? 'Label' : toolOf(it.t) ? nameOf(it.t) : it.t
    let html = `<h3>${esc(name[0].toUpperCase() + name.slice(1))}</h3>`
    for (const [k, label, type] of FIELDS[it.t] || []) {
      if (k === 'open' && it.kind !== 'switch') continue
      if (k === 'kind' && it.t === 'arrow' && set === 'maths') continue
      if (Array.isArray(type)) html += `<label class="fi-row"><span>${esc(label)}</span><select data-k="${k}">${type.map((o) => `<option value="${esc(o)}"${(it[k] || type[0]) === o ? ' selected' : ''}>${esc(type === F.COMPONENTS ? toolOf(o)[2] : o)}</option>`).join('')}</select></label>`
      else if (type === 'bool') html += `<label class="fi-row fi-check"><input type="checkbox" data-k="${k}"${it[k] ? ' checked' : ''}><span>${esc(label)}</span></label>`
      else if (typeof type === 'object') html += `<div class="fi-row fi-pick"><span>${esc(label)}</span><div class="fig-seg" role="group" aria-label="${esc(label)}">${Object.entries(type).map(([v, name]) => `<button type="button" data-seg="${k}" data-v="${v}" aria-pressed="${(it[k] || 0) === Number(v)}">${esc(name)}</button>`).join('')}</div></div>`
      else if (type === 'ang') {
        const lock = LOCKS[it.t] === k
        html += `<div class="fi-row${lock ? ' locks' : ''}"><label for="fi-${k}">${esc(fig.rad ? label.replace('°', 'rad') : label)}</label><input id="fi-${k}" data-k="${k}" data-ang="${k}" inputmode="decimal" value="${esc(angValue(it[k] || 0))}">${lock ? lockButton(it.lock, 'data-lock="it"', 'Keep this angle') : ''}</div>`
      } else html += `<label class="fi-row"><span>${esc(label)}</span><input data-k="${k}"${type === 'num' ? ' type="number" step="any"' : ''} value="${esc(it[k] ?? '')}"${k === 'label' ? ` placeholder="${['incline', 'angle'].includes(it.t) ? 'α' : 'F_μ'}"` : ''}></label>`
    }
    if (it.t === 'poly') html += cornerRows(it)
    if (it.t === 'incline' || (it.t === 'poly' && it.pts.length === 3)) html += '<p class="muted small">Type an angle and press Enter: it stays when you resize.</p>'
    if (it.t === 'data') html += `<label class="fi-row fi-col"><span>Points, one “x, y” per line</span><textarea data-k="pts" rows="6">${esc(it.pts.map((p) => `${p[0]}, ${p[1]}`).join('\n'))}</textarea></label><button type="button" class="btn small" data-fig="fit">Fit a line</button>`
    if (it.t === 'fit') {
      const a = get(it.axes)
      html += `<p class="fi-val">slope <b>${esc(String(Number(it.slope.toPrecision(4))))}</b>${a?.yu && a?.xu ? ` ${esc(a.yu)}/${esc(a.xu)}` : ''}<br>intercept <b>${esc(String(Number(it.intercept.toPrecision(4))))}</b>${a?.yu ? ' ' + esc(a.yu) : ''}</p><button type="button" class="btn small" data-fig="fit">Fit again</button>`
    }
    if (it.t === 'text') html += '<p class="muted small">+ and − change its size. Two spaces open a formula.</p>'
    if (it.t === 'arrow') html += `<p class="muted small">Snap: ${F.snapAngles(fig).slice(0, 30).map((a) => F.angText(a, fig.rad)).join(' ')}</p>`
    if (!['data', 'fit', 'axes'].includes(it.t)) html += turnRow()
    html += `<button type="button" class="btn small ghost fi-del" data-fig="delete">Remove (Del)</button>`
    box.innerHTML = html
    if (focusLabel) {
      if (it.t === 'text') return typeAt(it.id)
      const f = box.querySelector(['incline', 'poly'].includes(it.t) ? '[data-ang], [data-list]' : '[data-k="label"]')
      f?.focus()
      f?.select?.()
    }
  }
  // An angle that is typed is always made from the figure as it was before the typing, so "4" on the way to "45"
  // leaves no trace. lock: Enter was pressed.
  let base = null
  function typeAngle(f, lock = false) {
    const v = F.parseAngle(f.value, fig.rad)
    if (v === null) return lock && say('Type an angle, for example 30 or π/6.')
    if (!base) {
      snapshotOnce()
      base = { json: JSON.stringify(fig), riders: Shape.riders(fig, sel) }
    }
    const now = fig
    fig = JSON.parse(base.json)
    const it = get(sel)
    const k = f.dataset.ang
    if (it.t === 'poly') {
      const i = Number(k)
      const had = it.lock?.[i]
      // what already stands there is not made again: 36.87° reads 36.87 but is a little more
      const same = f.value === angValue(F.cornerAngle(it.pts, i))
      if (!same && !Shape.setCorner(it, i, v)) {
        fig = now
        return say('There is no such triangle: its angles make 180° together.')
      }
      if (lock || had) Shape.lockCorner(it, i)
    } else {
      it[k] = it.t === 'incline' ? Math.max(1, Math.min(80, r2(v))) : r2(F.norm360(v))
      if (lock && LOCKS[it.t] === k) it.lock = true
    }
    Shape.reseat(fig, it.id, base.riders)
    draw()
    for (const o of root.querySelectorAll('.fig-insp input[data-ang], .fig-insp [data-size]')) if (o !== f && it.t === 'poly') o.value = angValue(F.cornerAngle(it.pts, Number(o.dataset.ang ?? o.dataset.size)))
    if (lock && (it.t === 'poly' || LOCKS[it.t] === k)) say(`Locked at ${F.angText(it.t === 'poly' ? F.cornerAngle(it.pts, Number(k)) : it[k], fig.rad)}. It stays when you resize; the padlock lets it go.`)
  }
  function toggleLock(which) {
    const it = get(sel)
    snapshot()
    if (which === 'it') it.lock ? delete it.lock : (it.lock = true)
    else Shape.lockCorner(it, Number(which), !it.lock?.[which])
    draw()
    inspect()
  }
  // names, sides and marks of a shape's corners
  const setList = (it, k, i, v) => {
    const list = it.pts.map((_, j) => it[k]?.[j] || (k === 'ang' ? 0 : ''))
    list[i] = v
    if (list.some(Boolean)) it[k] = list
    else delete it[k]
  }
  function markCorner(it, i) {
    snapshot()
    setList(it, 'ang', i, it.ang?.[i] ? 0 : 1)
    draw()
    inspect()
  }
  function nameAll(it, k) {
    snapshot()
    const n = it.pts.length
    const free = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
    if (k === 'names') {
      delete it.names
      const names = []
      const taken = new Set(fig.items.flatMap((i) => [i.label, i.t === 'text' && i.text, ...(i.names || [])]))
      for (const l of free) if (names.length < n && !taken.has(l)) names.push(l)
      it.names = names
    } else {
      // side a lies across from corner A
      const of = it.pts.map((_, i) => it.names?.[i] || free[i])
      it.sides = it.pts.map((_, i) => of[(i + 2) % 3].toLowerCase())
    }
    draw()
    inspect()
  }
  $('.fig-insp').addEventListener('input', (e) => {
    const f = e.target
    if (f.dataset.ang) return typeAngle(f)
    if (f.dataset.list) {
      const it = get(sel)
      snapshotOnce()
      setList(it, f.dataset.list, Number(f.dataset.i), f.value.trim() || (f.dataset.list === 'ang' ? 1 : ''))
      return draw()
    }
    if (f.dataset.f) {
      snapshotOnce()
      if (f.dataset.f === 'title') fig.title = f.value.slice(0, 60)
      else fig[f.dataset.f] = Math.max(f.dataset.f === 'w' ? 4 : 3, Math.min(f.dataset.f === 'w' ? 60 : 40, Number(f.value) || fig[f.dataset.f]))
      return draw()
    }
    const it = sel ? get(sel) : null
    if (!it || !f.dataset.k) return
    snapshotOnce()
    const k = f.dataset.k
    if (f.type === 'checkbox') it[k] = f.checked || undefined
    else if (k === 'pts') {
      it.pts = f.value.split('\n').map((l) => l.split(/[,;\t ]+/).filter(Boolean).map((v) => Number(v.replace(',', '.')))).filter((p) => p.length >= 2 && p.every(Number.isFinite)).map((p) => [p[0], p[1]])
      refit(it.axes)
    } else if (f.type === 'number') {
      if (f.value === '' || !Number.isFinite(Number(f.value))) return
      it[k] = Number(f.value)
      if (it.t === 'axes') refit(it.id)
    } else it[k] = it.t === 'text' ? f.value || NOTHING : f.value
    fig = F.clean(fig) || fig
    draw()
  })
  $('.fig-insp').addEventListener('change', () => {
    snapPending = false
    base = null
  })
  $('.fig-insp').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && e.target.tagName !== 'TEXTAREA') {
      e.preventDefault()
      const lock = e.target.dataset.ang
      if (lock) typeAngle(e.target, true)
      snapPending = false
      canvas.focus()
      if (lock) inspect()
    }
  })
  // typing in the inspector is one undo step per field
  let snapPending = false
  const snapshotOnce = () => {
    if (snapPending) return
    snapPending = true
    snapshot()
  }

  // ---- making things
  const add = (it, { label = true } = {}) => {
    snapshot()
    fig.items.push(inked(it))
    fig = F.clean(fig) || fig
    pick(it.id)
    draw()
    inspect(label)
  }
  // after one is placed the tool goes back to Select, unless it is a tool for many or Shift is held
  const placed = (ev) => {
    if (!KEEPS.has(tool) && !ev?.shiftKey) setTool('select')
    const it = sel && get(sel)
    say(tool === 'label' ? TOOL_HINT.label : ['incline', 'poly'].includes(it?.t) ? PLACED.replace('label', 'angle') : PLACED)
  }
  const PLACED = 'Placed. Drag it to move it, pull a handle to size or turn it, Enter types its label.'
  function place(p, ev) {
    const free = ev?.altKey
    const q = snapPt(p, 0.5, free)
    switch (tool) {
      case 'body': {
        const body = { t: 'body', id: newId('body'), x: q[0], y: q[1], ...Shape.START.body }
        if (!free) Shape.seat(fig, body, 1)
        return add(body, { label: false })
      }
      case 'label': {
        // just outside a corner or beside a point when one is near, else where the click was
        const c = Shape.cornerNear(fig, p)
        const dot = fig.items.find((i) => i.t === 'point' && Math.hypot(i.x - p[0], i.y - p[1]) < 0.6)
        const out = c ? c.out : 45
        const at = c ? c.at : dot && [dot.x, dot.y]
        const [x, y] = at && !free ? [0, 1].map((k) => r2(at[k] + 0.55 * (k ? Math.sin : Math.cos)((out * Math.PI) / 180))) : snapPt(p, 0.25, free)
        return add({ t: 'text', id: newId('text'), x, y, text: nextLetter(), m: true }, { label: false })
      }
      case 'triangle': case 'right': case 'rect': {
        const s = structuredClone(Shape.START[tool])
        return add({ t: 'poly', id: newId('poly'), ...s, pts: s.pts.map((o) => [r2(o[0] + q[0]), r2(o[1] + q[1])]) }, { label: false })
      }
      case 'text':
        return add({ t: 'text', id: newId('text'), x: q[0], y: q[1], text: NOTHING }, { label: false })
      case 'axes':
        return add({ t: 'axes', id: newId('axes'), x: q[0], y: q[1], ...Shape.START.axes, ...(set === 'maths' ? { xl: 'x', xu: '', yl: 'y', yu: '' } : {}) }, { label: false })
      case 'point': case 'incline': case 'angle': case 'arc': case 'circle': case 'lens': case 'wave':
        return add({ t: tool, id: newId(tool), x: q[0], y: q[1], ...Shape.START[tool], ...(tool === 'angle' ? { label: 'α' } : {}) }, { label: false })
      case 'data': {
        const a = fig.items.find((i) => i.t === 'axes' && p[0] >= i.x - 0.5 && p[0] <= i.x + i.w + 0.5 && p[1] >= i.y - 0.5 && p[1] <= i.y + i.h + 0.5) || fig.items.find((i) => i.t === 'axes')
        if (!a) return say('Draw the axes first (X).')
        const [dx, dy] = F.toData(a, p[0], p[1]).map((v) => Number(v.toPrecision(3)))
        snapshot()
        let d = fig.items.find((i) => i.t === 'data' && i.axes === a.id)
        if (!d) fig.items.push((d = { t: 'data', id: newId('data'), axes: a.id, pts: [] }))
        d.pts.push([dx, dy])
        refit(a.id)
        pick(d.id)
        draw()
        return inspect()
      }
    }
  }
  // the fitted line of axes a follows its points
  function refit(axesId) {
    const f = fig.items.find((i) => i.t === 'fit' && i.axes === axesId)
    const d = fig.items.find((i) => i.t === 'data' && i.axes === axesId)
    if (!f || !d) return
    const ls = F.leastSquares(d.pts)
    if (ls) Object.assign(f, ls)
  }
  function fitLine() {
    const a = (sel && ['axes', 'data', 'fit'].includes(get(sel)?.t) && get(get(sel).t === 'axes' ? sel : get(sel).axes)) || fig.items.find((i) => i.t === 'axes')
    const d = a && fig.items.find((i) => i.t === 'data' && i.axes === a.id)
    const ls = d && F.leastSquares(d.pts)
    if (!ls) return say('A fitted line needs axes with at least two points.')
    snapshot()
    let f = fig.items.find((i) => i.t === 'fit' && i.axes === a.id)
    if (!f) fig.items.push((f = { t: 'fit', id: newId('fit'), axes: a.id, data: d.id }))
    Object.assign(f, ls)
    pick(f.id)
    draw()
    inspect()
    say(`Fitted: slope ${Number(ls.slope.toPrecision(4))}${a.yu && a.xu ? ` ${a.yu}/${a.xu}` : ''}.`)
  }

  // ---- pointer
  const stepOf = (ids) => (ids.some((id) => ['comp', 'wire'].includes(get(id)?.t)) ? 1 : 0.5)
  // one undo step for a drag, and none when nothing changed
  const commit = (before) => {
    if (JSON.stringify(fig) === before) return
    undo.push(before)
    if (undo.length > 200) undo.shift()
    redo.length = 0
  }
  const cancelOp = () => {
    const before = op?.before
    op = null
    canvas.classList.remove('panning')
    return before ? restore(before) : draw()
  }
  const hold = (o, ev) => {
    op = { before: JSON.stringify(fig), at: [0, 0], px: [ev.clientX, ev.clientY], ...o }
    canvas.setPointerCapture(ev.pointerId)
  }
  const holdHandle = (h, ev, more = {}) => hold({ kind: 'handle', h, id: sel, o: structuredClone(get(sel)), riders: Shape.riders(fig, sel), ...more }, ev)
  const holdMove = (p, ev, more = {}) => {
    const ids = Shape.movers(fig, sels)
    const one = ids.length === 1 && get(ids[0]).t === 'body' ? get(ids[0]) : null
    hold({ kind: 'move', ids, step: stepOf(ids), from: p, orig: new Map(ids.map((id) => [id, structuredClone(get(id))])), body: one?.id, sat: Boolean(one && Shape.seatOf(fig, one)), ...more }, ev)
  }

  canvas.addEventListener('pointerdown', (ev) => {
    catchUp()
    if (op && op.kind !== 'poly') return
    if (ev.button === 1 || (ev.button === 0 && space)) {
      ev.preventDefault()
      const poly = op
      hold({ kind: 'pan', before: null, poly }, ev)
      return canvas.classList.add('panning')
    }
    if (ev.button !== 0) return
    if (sel && !op && ev.target.closest?.('[data-angle]')) return // the click types that angle
    canvas.focus()
    const p = toUnits(ev)
    const free = ev.altKey
    const mod = ev.ctrlKey || ev.metaKey
    // Ctrl: a box from anywhere; without a drag it adds the thing under the pointer to the selection, or takes it out
    if (mod && op?.kind !== 'poly') return hold({ kind: 'box', p, toggle: itemAt(ev, p), keep: sels }, ev)
    const h = op ? null : ev.target.closest?.('[data-handle]')?.dataset.handle
    if (h === 'spin') {
      const ids = Shape.together(fig, sels)
      const c = Shape.pivotOf(ids.map(get))
      return hold({ kind: 'spin', ids, c, grip: p, from: Math.atan2(p[1] - c[1], p[0] - c[0]), orig: new Map(ids.map((id) => [id, structuredClone(get(id))])) }, ev)
    }
    if (h && sel) return holdHandle(h, ev, { poly: POLY.has(tool) })
    if (tool === 'select') {
      const id = itemAt(ev, p)
      if (id && ev.shiftKey) {
        pick(...(sels.includes(id) ? sels.filter((x) => x !== id) : [...sels, id]))
        draw()
        return inspect()
      }
      if (!id) return hold({ kind: 'box', p, keep: ev.shiftKey ? sels : [] }, ev)
      const many = sels.length > 1 && sels.includes(id)
      if (!many) pick(id)
      const it = get(id)
      // an arrow that starts from its body cannot move away from it: a drag turns it
      if (sel && it.t === 'arrow' && it.from) holdHandle('turn', ev)
      else holdMove(p, ev, { only: many ? id : null })
      draw()
      return inspect()
    }
    if (tool === 'label' || tool === 'text') {
      // on words that are there already: those are typed
      const id = itemAt(ev)
      if (id && get(id).t === 'text') {
        pick(id)
        return holdMove(p, ev, { ask: true })
      }
    }
    if (tool === 'angle') {
      const c = Shape.cornerNear(fig, p, 0.9)
      if (c?.it.t === 'poly') {
        pick(c.it.id)
        if (!ev.shiftKey) setTool('select')
        return markCorner(c.it, c.i)
      }
    }
    if (tool === 'arrow') {
      const b = nearBodyOrPoint(p)
      const s = b ? [b.x, b.y] : snapPt(p, 0.5, free)
      const before = JSON.stringify(fig)
      const a = { t: 'arrow', id: newId('arrow'), ...(b ? { from: b.id } : {}), x: s[0], y: s[1], dir: 270, len: 0.01, ...(set === 'maths' ? { kind: 'vector' } : {}) }
      fig.items.push(inked(a))
      pick(a.id)
      holdHandle('tip', ev, { fresh: true, before })
      return draw()
    }
    if (TWO_POINT.has(tool)) {
      const comp = F.COMPONENTS.includes(tool)
      const s = snapPt(p, comp ? 1 : 0.5, free)
      const before = JSON.stringify(fig)
      const it = { t: comp ? 'comp' : tool, id: newId(comp ? 'comp' : tool), ...(comp ? { kind: tool } : {}), x1: s[0], y1: s[1], x2: s[0], y2: s[1] }
      fig.items.push(inked(it))
      pick(it.id)
      holdHandle('p2', ev, { fresh: true, before })
      return draw()
    }
    if (POLY.has(tool)) return polyPoint(p, free)
    const before = JSON.stringify(fig)
    const had = fig.items.length
    place(p, ev)
    if (tool === 'data' || fig.items.length === had) return
    // still held down: a drag now gives the new thing its size, or its place
    const ask = tool === 'text' || tool === 'label'
    const grip = { incline: 'top', axes: 'ne', wave: 'len', circle: 'r', rect: 'c2' }[tool]
    placed(ev)
    undo.pop()
    if (grip) holdHandle(grip, ev, { before })
    else holdMove(p, ev, { before, ask, isNew: true })
    draw()
  })
  function polyPoint(p, free) {
    const step = tool === 'wire' ? 1 : 0.5
    const q = snapPt(p, step, free)
    if (op?.kind !== 'poly') op = { kind: 'poly', t: tool, pts: [], step }
    const last = op.pts.at(-1)
    const first = op.pts[0]
    if (last && last[0] === q[0] && last[1] === q[1]) return finishPoly()
    if (tool === 'polygon' && ((op.pts.length > 2 && Math.hypot(first[0] - p[0], first[1] - p[1]) < 0.4) || op.pts.length === F.MAX_CORNERS)) return finishPoly()
    op.pts.push(q)
    draw()
  }

  // A mouse can report far more often than the screen draws: the picture is made once a frame, from the last place.
  let nextMove = 0
  let lastMove = null
  const catchUp = () => {
    cancelAnimationFrame(nextMove)
    nextMove = 0
    const ev = lastMove
    lastMove = null
    if (ev) moved(ev)
  }
  canvas.addEventListener('pointermove', (ev) => {
    if (!op) return
    if (op.kind === 'pan') return moved(ev)
    lastMove = ev
    nextMove ||= requestAnimationFrame(catchUp)
  })
  function moved(ev) {
    if (!op) return
    const p = toUnits(ev)
    const free = ev.altKey
    if (op.kind === 'poly') {
      op.hover = snapPt(p, op.step, free)
      return draw()
    }
    if (op.kind === 'pan') {
      pan(ev.clientX - op.px[0], ev.clientY - op.px[1])
      op.px = [ev.clientX, ev.clientY]
      return
    }
    // a click with an unsteady hand is not a drag
    if (!op.moved && Math.hypot(ev.clientX - op.px[0], ev.clientY - op.px[1]) < 4) return
    op.moved = true
    op.at = p
    if (op.kind === 'box') {
      op.to = p
      return draw()
    }
    if (op.kind === 'spin') {
      const now = Math.atan2(p[1] - op.c[1], p[0] - op.c[0])
      const items = [...op.orig.values()].map((i) => structuredClone(i))
      let a = F.norm360(((now - op.from) * 180) / Math.PI)
      if (a > 180) a -= 360
      a = Shape.turnStep(items, a, free)
      op.grip = p
      op.note = F.angText(a, fig.rad)
      Shape.spin(items, a, op.c)
      for (const i of items) Object.assign(get(i.id), i)
    } else if (op.kind === 'handle') {
      const it = get(op.id)
      op.note = Shape.dragHandle(fig, it, op.h, p, op.o, free)
      Shape.reseat(fig, op.id, op.riders)
      if (it.t === 'data') refit(it.axes)
    } else if (op.kind === 'move') {
      const [dx, dy] = free ? [p[0] - op.from[0], p[1] - op.from[1]] : [p[0] - op.from[0], p[1] - op.from[1]].map((v) => Math.round(v / op.step) * op.step)
      for (const id of op.ids) Object.assign(get(id), Shape.shifted(structuredClone(op.orig.get(id)), dx, dy))
      if (op.body && !free) {
        // a body dragged near a slope sits down on it, and stands straight again when it is taken off
        const b = get(op.body)
        const on = Object.assign(structuredClone(b), { x: op.orig.get(b.id).x + p[0] - op.from[0], y: op.orig.get(b.id).y + p[1] - op.from[1] })
        if (Shape.seat(fig, on, 0.4)) Object.assign(b, on)
        else if (op.sat) b.rot = 0
      }
    }
    draw()
  }

  canvas.addEventListener('pointerup', (ev) => {
    catchUp()
    if (!op || op.kind === 'poly') return
    const o = op
    op = null
    if (o.kind === 'pan') {
      canvas.classList.remove('panning')
      op = o.poly?.kind === 'poly' ? o.poly : null
      return
    }
    if (o.kind === 'box') {
      if (o.moved && o.to) pick(...o.keep, ...inBox(o.p, o.to))
      else if (o.toggle) pick(...(o.keep.includes(o.toggle) ? o.keep.filter((x) => x !== o.toggle) : [...o.keep, o.toggle]))
      else if (!ev.shiftKey) pick()
      if (tool !== 'select') setTool('select')
      draw()
      return inspect()
    }
    // with the wire or the ray in hand, a click on an end starts the next one there
    if (o.poly && !o.moved) return polyPoint(toUnits(ev), ev.altKey)
    // a click, not a drag, on one of many: only that one from now on
    if (o.only && !o.moved) pick(o.only)
    const it = get(o.id)
    if (o.fresh && it) {
      if (it.t === 'arrow') {
        // a click without a drag: straight down (the weight is the usual first force)
        if (!o.moved) Object.assign(it, { dir: 270, len: Shape.START_LENGTH.arrow })
      } else if (it.x1 === it.x2 && it.y1 === it.y2) it.x2 += Shape.START_LENGTH[it.t]
    }
    fig = F.clean(fig) || fig
    commit(o.before)
    draw()
    if (o.ask) {
      inspect()
      return typeAt(sel, o.isNew)
    }
    inspect(o.fresh && it?.t === 'arrow')
    if (o.fresh) placed(ev)
  })
  canvas.addEventListener('pointercancel', () => op && op.kind !== 'poly' && cancelOp())
  // the middle button would start the browser's own scrolling, and Ctrl+click opens a menu on a Mac
  canvas.addEventListener('mousedown', (ev) => ev.button === 1 && ev.preventDefault())
  canvas.addEventListener('contextmenu', (ev) => ev.ctrlKey && ev.preventDefault())
  // what lies (mostly) in the box from a to b
  const inBox = (a, b) => {
    const X = [a[0], b[0]].map((v) => PAD + v * F.UNIT).sort((m, n) => m - n)
    const Y = [a[1], b[1]].map((v) => PAD + (fig.h - v) * F.UNIT).sort((m, n) => m - n)
    return [...canvas.querySelectorAll('[data-id]')].filter((g) => {
      const r = g.getBBox()
      const [w, h] = [Math.max(1, r.width), Math.max(1, r.height)]
      const part = Math.max(0, Math.min(X[1], r.x + w) - Math.max(X[0], r.x)) * Math.max(0, Math.min(Y[1], r.y + h) - Math.max(Y[0], r.y))
      return part >= 0.6 * w * h
    }).map((g) => g.dataset.id)
  }
  canvas.addEventListener('wheel', (ev) => {
    ev.preventDefault()
    const k = ev.deltaMode === 1 ? 32 : ev.deltaMode === 2 ? 400 : 1
    // a pinch on a trackpad comes as small steps with Ctrl, a wheel as large ones
    if (ev.ctrlKey || ev.metaKey) return zoomBy(Math.exp(-Math.max(-120, Math.min(120, ev.deltaY * k)) * (Math.abs(ev.deltaY) < 40 ? 0.01 : 0.0018)), ev)
    pan(...(ev.shiftKey && !ev.deltaX ? [-ev.deltaY * k, 0] : [-ev.deltaX * k, -ev.deltaY * k]))
  }, { passive: false })
  canvas.addEventListener('click', (ev) => {
    const i = ev.target.closest?.('[data-angle]')?.dataset.angle
    const f = i && $(`.fig-insp [data-ang="${i}"]`)
    f?.focus()
    f?.select()
  })
  canvas.addEventListener('dblclick', (ev) => {
    if (op?.kind === 'poly') return finishPoly()
    // a double click on a thing types its label
    if (tool === 'select' && sel && itemAt({ target: under(ev, 0, 0), clientX: ev.clientX, clientY: ev.clientY }, toUnits(ev)) === sel) inspect(true)
  })
  canvas.addEventListener('pointerleave', () => {
    if (op?.kind === 'poly') {
      op.hover = null
      draw()
    }
  })
  function finishPoly() {
    const o = op
    op = null
    const shape = o?.t === 'polygon'
    if (!o || o.pts.length < (shape ? 3 : 2)) return draw()
    add({ t: shape ? 'poly' : o.t, id: newId(shape ? 'poly' : o.t), pts: o.pts }, { label: false })
    if (shape) placed()
  }

  // ---- keys
  let space = false // held down: a drag moves the view
  const setSpace = (on) => {
    space = on
    canvas.classList.toggle('hand', on)
  }
  root.addEventListener('keyup', (e) => e.key === ' ' && setSpace(false))
  canvas.addEventListener('blur', () => setSpace(false))
  root.addEventListener('keydown', (e) => {
    const inField = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || Boolean(e.target.closest('.fig-formula'))
    const mod = e.ctrlKey || e.metaKey
    if (mod && e.key === 'Enter') {
      e.preventDefault()
      return finish(true)
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      if (typing) return setTool('select'), canvas.focus()
      if (inField) return canvas.focus()
      if (op && op.kind !== 'poly') return cancelOp()
      if (op) {
        if (op.kind === 'poly' && op.pts.length >= 2) return finishPoly()
        op = null
        return draw()
      }
      if (tool !== 'select') return setTool('select')
      if (sels.length) {
        pick()
        draw()
        return inspect()
      }
      if (changed() && !armedEsc) {
        armedEsc = true
        return say('Press Esc again to close without the changes, or Ctrl+Enter to insert.')
      }
      return finish(false)
    }
    armedEsc = false
    if (e.key === 'Tab' && !inField && e.target === canvas) {
      if (!fig.items.length) return
      e.preventDefault()
      const ids = fig.items.map((i) => i.id)
      const k = ids.indexOf(sel)
      pick(ids[(k + (e.shiftKey ? -1 : 1) + ids.length + (k < 0 && e.shiftKey ? 1 : 0)) % ids.length])
      draw()
      inspect()
      return say(F.describe({ ...fig, items: [get(sel)] })[0] || '')
    }
    // in the empty label field of a new arrow these are still about the drawing
    const letter = e.key.toLowerCase()
    if (mod && !e.altKey && !e.shiftKey && 'axcvd'.includes(letter) && (!inField || (letter !== 'v' && e.target.matches('input[data-k="label"]') && !e.target.value))) {
      e.preventDefault()
      return commands[letter]()
    }
    const emptyLabel = e.key.startsWith('Arrow') && e.target.matches('input[data-k="label"]') && !e.target.value
    if (inField && !emptyLabel) return
    if (op && op.kind !== 'poly') return
    if (mod) return
    const it = sel ? get(sel) : null
    if (e.key === ' ' && e.target === canvas) {
      e.preventDefault()
      return setSpace(true)
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      if (op?.kind === 'poly') return finishPoly()
      if (it) return inspect(true)
      return
    }
    if ((e.key === 'Delete' || e.key === 'Backspace') && sels.length) {
      e.preventDefault()
      return remove(sels)
    }
    if (sels.length && e.key.startsWith('Arrow')) {
      e.preventDefault()
      if (it?.t === 'arrow' && it.from) return say('This arrow starts from its body: move the body, or turn the arrow with [ and ].')
      const ids = Shape.movers(fig, sels)
      const step = e.shiftKey ? 0.1 : stepOf(ids)
      const [dx, dy] = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key]
      snapshot()
      for (const id of ids) Shape.shifted(get(id), dx, dy)
      return draw()
    }
    if (sels.length && '[]'.includes(e.key)) {
      e.preventDefault()
      return turnBy(e.key === ']' ? 1 : -1)
    }
    if (e.key.toLowerCase() === 'm' && !e.altKey) {
      e.preventDefault()
      return mirror(e.shiftKey)
    }
    if (it && '+=-−'.includes(e.key)) {
      e.preventDefault()
      const before = JSON.stringify(fig)
      const held = Shape.riders(fig, it.id)
      const on = it.t === 'body' && Shape.seatOf(fig, it)
      if (!Shape.grow(it, '-−'.includes(e.key) ? -1 : 1)) return
      Shape.reseat(fig, it.id, held)
      if (on) Shape.seat(fig, it)
      commit(before)
      draw()
      return inspect()
    }
    if (/^\d$/.test(e.key) && !e.altKey) {
      e.preventDefault()
      return setLook(e.key)
    }
    if (e.key.length === 1 && !e.altKey) {
      const key = e.key.toLowerCase()
      const t = (e.shiftKey && allKeys && TOOLS.find((x) => x[3] === key && inSet(x[0]))) || TOOLS.find((x) => x[1] === key && inSet(x[0]))
      if (t) {
        e.preventDefault()
        setTool(t[0])
      }
    }
  })
  function remove(ids) {
    snapshot()
    // an arrow that starts from the body goes with it; data and its fitted line go with their axes
    const gone = new Set(ids)
    fig.items = fig.items.filter((i) => !gone.has(i.id) && !gone.has(i.from) && !gone.has(i.axes))
    pick()
    fig = F.clean(fig) || { ...fig, items: [] }
    draw()
    inspect()
    canvas.focus()
  }

  // ---- Ctrl+A, C, X, V, D
  const commands = {
    a() {
      canvas.focus()
      setTool('select')
      pick(...fig.items.map((i) => i.id))
      draw()
      inspect()
    },
    c() {
      if (!sels.length) return
      const ids = new Set(sels)
      clip = { times: 0, items: structuredClone(fig.items.filter((i) => ids.has(i.id) || ids.has(i.from) || ids.has(i.axes))) }
    },
    x() {
      if (!sels.length) return
      commands.c()
      clip.times = -1 // what was cut comes back where it was
      remove(sels)
    },
    v() {
      if (!clip) return
      const off = ++clip.times
      const names = new Map(clip.items.map((i) => [i.id, newId(i.t)]))
      const copies = structuredClone(clip.items).map((i) => {
        i.id = names.get(i.id)
        // an arrow copied without its body starts where the body is
        if (i.from && names.has(i.from)) i.from = names.get(i.from)
        for (const k of ['axes', 'data']) if (names.has(i[k])) i[k] = names.get(i[k])
        return Shape.shifted(i, off, -off)
      })
      snapshot()
      const all = [...fig.items, ...copies]
      if (all.length > F.MAX_ITEMS) return say('The figure is full.')
      fig.items = all
      fig = F.clean(fig) || fig
      setTool('select')
      pick(...copies.map((i) => i.id).filter(get))
      draw()
      inspect()
    },
    d() {
      const kept = clip
      commands.c()
      if (sels.length) commands.v()
      clip = kept
    },
  }

  // ---- buttons
  root.addEventListener('click', (e) => {
    const t = e.target.closest('[data-tool]')
    if (t) return setTool(t.dataset.tool)
    const on = e.target.closest('[data-group], [data-seg], [data-extra], [data-set], [data-rad], [data-look], [data-lock], [data-mark]')?.dataset
    if (on?.group) {
      unfold(on.group, !unfolded.has(on.group))
      store(PREF.open, FOLDED.filter((g) => unfolded.has(g)).join('|'))
      return $(`[data-group="${on.group}"]`).focus()
    }
    if (on?.seg) {
      const it = get(sel)
      snapshot()
      if (Number(on.v)) it[on.seg] = Number(on.v)
      else delete it[on.seg]
      return draw(), inspect()
    }
    if (on?.extra) {
      const it = get(sel)
      snapshot()
      const had = it.extra || []
      const now = had.includes(on.extra) ? had.filter((x) => x !== on.extra) : [...had, on.extra]
      if (now.length) it.extra = now
      else delete it.extra
      return draw(), inspect()
    }
    if (on?.set) return setSubject(on.set), canvas.focus()
    if (on?.look) return setLook(on.look), canvas.focus()
    if (on?.lock) return toggleLock(on.lock)
    if (on?.mark) return markCorner(get(sel), Number(on.mark))
    if (on?.rad) {
      canvas.focus()
      if (set === 'maths') store(PREF.rad, on.rad)
      if (Boolean(fig.rad) === (on.rad === '1')) return
      snapshot()
      if (on.rad === '1') fig.rad = true
      else delete fig.rad
      draw()
      return inspect()
    }
    const a = e.target.closest('[data-fig]')?.dataset.fig
    if (a === 'left' || a === 'rightturn') return turnBy(a === 'left' ? 1 : -1)
    if (a === 'flip' || a === 'flipdown') return mirror(a === 'flipdown')
    if (a === 'undo') return step(undo, redo)
    if (a === 'redo') return step(redo, undo)
    if (a === 'corners') return nameAll(get(sel), 'names')
    if (a === 'sides') return nameAll(get(sel), 'sides')
    if (a === 'cancel') return finish(false)
    if (a === 'done') return finish(true)
    if (a === 'delete' && sels.length) return remove(sels)
    if (a === 'copies') return commands.d()
    if (a === 'in' || a === 'out') return zoomBy(a === 'in' ? 1.25 : 0.8)
    if (a === 'fitview') return wholeView(), draw()
    if (a === 'fit') return fitLine()
    if (a === 'last' && offer) {
      snapshot()
      fig = F.clean(offer)
      n = fig.items.length
      offer = null
      pick()
      if (!view.mine) wholeView()
      draw()
      inspect()
      return canvas.focus()
    }
    const s = e.target.closest('[data-starter]')
    if (s) {
      const st = STARTERS.find((x) => x.id === s.dataset.starter)
      snapshot()
      const { rad } = fig
      fig = F.clean(st.fig) || { v: 1, w: 16, h: 10, items: [] }
      if (rad) fig.rad = true
      if (fig.items.length === 1 && fig.items[0].t === 'poly') pick(fig.items[0].id)
      n = fig.items.length
      setTool(st.id === 'graph' ? 'data' : st.id === 'rays' ? 'ray' : 'select')
      inspect()
      if (!view.mine) wholeView(), draw()
      canvas.focus()
    }
  })
  root.addEventListener('mousedown', (e) => {
    if (e.target === root) e.preventDefault()
  })

  // what was drawn past the page's edge is not cut off: the page grows to hold it
  function roomForAll() {
    const u = F.UNIT
    const [W, H] = pageSize()
    const over = [0, 0, 0, 0] // left, bottom, right, top, in whole units
    for (const g of canvas.querySelectorAll('[data-id]')) {
      const b = g.getBBox()
      if (!b.width && !b.height) continue
      ;[-b.x, b.y + b.height - H, b.x + b.width - W, -b.y].forEach((v, k) => v > 2 && (over[k] = Math.max(over[k], Math.ceil(v / u))))
    }
    if (!over.some(Boolean)) return
    for (const it of fig.items) Shape.shifted(it, over[0], over[1])
    fig.w = Math.min(60, fig.w + over[0] + over[2])
    fig.h = Math.min(40, fig.h + over[1] + over[3])
  }

  function finish(save) {
    endTyping()
    if (op?.kind === 'poly') finishPoly()
    if (save) roomForAll()
    const out = save ? F.clean(fig) : null
    if (save && !out) return say('The figure is empty: draw something first, or Cancel.')
    flushDraft()
    if (out) keepDraft(from, out)
    window.removeEventListener('pagehide', flushDraft)
    sized.disconnect()
    root.classList.add('closing')
    document.documentElement.classList.remove('fig-open')
    setTimeout(() => root.remove(), 160)
    back?.focus?.()
    done(out && cropped(out))
  }

  toolBar()
  setTool('select')
  inspect()
  wholeView()
  draw()
  const sized = new ResizeObserver(() => {
    if (!view.mine) wholeView()
    draw()
  })
  sized.observe(canvas)
  window.addEventListener('pagehide', flushDraft)
  requestAnimationFrame(() => ((fig.items.length || existing ? canvas : root.querySelector('[data-starter]'))?.focus()))
  const leave = () => {
    if (op && op.kind !== 'poly') cancelOp()
    if (changed()) finish(true)
    if (open) finish(false)
  }
  return { root, leave }
}
