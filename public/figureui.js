// The Figure editor: draws a figure (public/figure.js) with meaning, not pixels. It opens over the page from the
// ribbon's Figure button, Ctrl+F on a task's page, ⌘K, or a click on a figure in an editor, and hands back the figure's
// JSON; the page puts it in the answer as <img src="/figure.svg?f=…">.
//
// What is placed is selected and in hand at once: the tool goes back to Select, and the thing has handles to size and
// turn it (public/figureshape.js). Shift while placing keeps the tool; arrows, wires, rays and data points keep it
// anyway, since they come in numbers.
//
// The mouse: drag a thing to move it, drag from an empty place (or with Ctrl from anywhere) for a box, Ctrl or Shift
// with a click adds to the selection, Ctrl and the wheel zooms, the wheel or the middle button moves the view.
// The keys: one per tool (shown on its button), Enter types the label, the arrow keys move, [ and ] turn, + and −
// grow and shrink, Tab walks through the drawing, Ctrl+A/C/X/V/D, Delete, Ctrl+Z / Ctrl+Shift+Z, Ctrl+Enter inserts,
// Esc closes. Points snap to the half grid (circuits to the whole grid, where wires meet); directions snap to
// 0, 30, 45, 60, 90 … and to each incline's own angle. Alt while dragging turns snapping off.

import * as F from './figure.js'
import * as Shape from './figureshape.js'

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const r2 = (v) => Math.round(v * 100) / 100
const PAD = 14

// tools: id, key, name, group; what a click (or a drag) on the canvas makes
const TOOLS = [
  ['select', 'v', 'Select', 'Draw'],
  ['body', 'b', 'Body', 'Draw'],
  ['point', 'p', 'Point', 'Draw'],
  ['arrow', 'a', 'Arrow (force)', 'Draw'],
  ['line', 'l', 'Line', 'Draw'],
  ['incline', 'i', 'Incline', 'Draw'],
  ['angle', 'n', 'Angle mark', 'Draw'],
  ['circle', 'c', 'Circle', 'Draw'],
  ['arc', 'h', 'Arc', 'Draw'],
  ['text', 't', 'Text', 'Draw'],
  ['axes', 'x', 'Axes', 'Graph'],
  ['data', 'd', 'Data point', 'Graph'],
  ['fit', 'f', 'Fit a line', 'Graph'],
  ['wire', 'w', 'Wire', 'Circuit'],
  ['battery', '1', 'Battery', 'Circuit'],
  ['resistor', '2', 'Resistor', 'Circuit'],
  ['lamp', '3', 'Lamp', 'Circuit'],
  ['capacitor', '4', 'Capacitor', 'Circuit'],
  ['diode', '5', 'Diode', 'Circuit'],
  ['switch', '6', 'Switch', 'Circuit'],
  ['ammeter', '7', 'Ammeter', 'Circuit'],
  ['voltmeter', '8', 'Voltmeter', 'Circuit'],
  ['source', '9', 'Voltage source', 'Circuit'],
  ['ray', 'y', 'Ray', 'Light and waves'],
  ['mirror', 'm', 'Mirror', 'Light and waves'],
  ['interface', 'o', 'Interface', 'Light and waves'],
  ['lens', 'j', 'Lens', 'Light and waves'],
  ['wave', 'z', 'Wave', 'Light and waves'],
]
const TWO_POINT = new Set(['line', 'mirror', 'interface', ...F.COMPONENTS])
const POLY = new Set(['wire', 'ray'])
const KEEPS = new Set(['arrow', 'wire', 'ray', 'data']) // tools that stay in hand after one
const ZOOM = { min: 0.4, max: 6, start: 1.35 }
let clip = null // what was cut or copied, also for the next figure
// a small picture per tool, 16 × 16
const ICONS = {
  select: '<path d="M4 2.5v10l3-3 2 4.5 1.6-.7-2-4.4H13z"/>',
  body: '<rect x="3" y="5" width="10" height="6" rx="1"/>',
  point: '<circle cx="8" cy="8" r="2.4" fill="currentColor"/>',
  arrow: '<path d="M3 13 12.5 3.5M8 3.5h4.5V8"/>',
  line: '<path d="M3 13 13 3"/>',
  incline: '<path d="M2.5 12.5h11v-8z"/>',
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
// it is inserted, or null when it is closed without.
export function edit(figure = null, { title = '' } = {}) {
  if (open) return Promise.resolve(null)
  return new Promise((resolve) => {
    open = mount(F.clean(figure), Boolean(figure), title, (out) => {
      open = null
      resolve(out)
    })
  })
}

function mount(start, existing, title, done) {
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
    <header class="fig-head"><h2 id="fig-title">${esc(title || (existing ? 'Change the figure' : 'New figure'))}</h2><span class="fig-keys" aria-hidden="true"><kbd>Enter</kbd> label<i></i><kbd>[</kbd><kbd>]</kbd> turn<i></i><kbd>+</kbd><kbd>−</kbd> size<i></i><kbd>Del</kbd> remove<i></i><kbd>Ctrl</kbd><kbd>Enter</kbd> insert</span><span class="grow"></span>
      <button type="button" class="btn small ghost" data-fig="cancel">Cancel</button><button type="button" class="btn small primary" data-fig="done">${existing ? 'Update figure' : 'Insert figure'}</button></header>
    <div class="fig-body">
      <nav class="fig-tools" aria-label="Tools"></nav>
      <div class="fig-stage"><div class="fig-starters" hidden></div><div class="fig-canvas" data-own-zoom tabindex="0" role="application" aria-label="Drawing area. Tools have one-key shortcuts; the list on the right reads the drawing."></div><div class="fig-zoom"><button type="button" data-fig="out" aria-label="Zoom out">−</button><button type="button" data-fig="fitview" aria-label="Show the whole figure">100 %</button><button type="button" data-fig="in" aria-label="Zoom in">+</button></div><p class="fig-hint" aria-live="polite"></p></div>
      <aside class="fig-side"><div class="fig-insp"></div><section class="fig-reads"><h3>What the grader reads</h3><ol></ol></section></aside>
    </div></div>`
  document.body.appendChild(root)
  document.documentElement.classList.add('fig-open')
  const $ = (s) => root.querySelector(s)
  const canvas = $('.fig-canvas')
  const hint = $('.fig-hint')

  // ---- the tool bar, grouped
  const groups = [...new Set(TOOLS.map((t) => t[3]))]
  $('.fig-tools').innerHTML = groups.map((g) => `<div class="fig-group"><span class="fg-name">${esc(g)}</span>${TOOLS.filter((t) => t[3] === g).map(([id, key, name]) => `<button type="button" class="fig-tool" data-tool="${id}" title="${esc(name)} (${key.toUpperCase()})" aria-pressed="false"><svg viewBox="0 0 16 16" aria-hidden="true">${ICONS[id] || ''}</svg><span class="tn">${esc(name)}</span><kbd>${esc(key.toUpperCase())}</kbd></button>`).join('')}</div>`).join('')

  const setTool = (t) => {
    if (t === 'fit') return fitLine()
    tool = t
    op = null
    // the handles of something else would be in the way of the new one
    if (t !== 'select' && sels.length) pick(), inspect()
    canvas.classList.toggle('placing', t !== 'select')
    for (const b of root.querySelectorAll('[data-tool]')) b.setAttribute('aria-pressed', String(b.dataset.tool === t))
    say(TOOL_HINT[t] || '')
    draw()
  }
  const TOOL_HINT = {
    select: 'Drag to move, pull a handle to size or turn. Drag over an empty place to select many. Ctrl and scroll zooms, the middle button moves the view.',
    body: 'Click to place a body. Near an incline or a surface it sits on it.',
    arrow: 'Drag from a body (or anywhere) to draw an arrow; it snaps to 0, 30, 45, 60, 90° and the incline. Then type its label.',
    line: 'Drag to draw a line.',
    incline: 'Click to place an incline, or drag to its top.',
    wire: 'Click grid points to lay a wire; Enter or a double click ends it.',
    ray: 'Click points along the ray; Enter or a double click ends it.',
    data: 'Click inside the axes to add a measured point, or type the points on the right.',
    axes: 'Click where the origin goes, or drag to the size; set the quantities and units on the right.',
    text: 'Click where the text goes, then type it.',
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
    snapPending = false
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
    if (op?.kind === 'box' && op.to) {
      const [[ax, ay], [bx, by]] = [op.p, op.to]
      over += `<rect class="fig-box" x="${X(Math.min(ax, bx))}" y="${Y(Math.max(ay, by))}" width="${Math.abs(bx - ax) * F.UNIT}" height="${Math.abs(by - ay) * F.UNIT}"/>`
    }
    if (op?.note) over += `<text class="fig-note" x="${X(op.at[0]) + 16 * px}" y="${Y(op.at[1]) - 14 * px}" font-size="${12.5 * px}" stroke-width="${4 * px}">${esc(op.note)}</text>`
    if (op?.kind === 'poly' && op.pts.length) {
      const pts = [...op.pts, op.hover || op.pts.at(-1)]
      over += `<path class="fig-ghost" d="${pts.map((p, k) => `${k ? 'L' : 'M'}${X(p[0])} ${Y(p[1])}`).join('')}"/>`
    }
    if (op?.kind === 'hover' && op.p) over += `<circle class="fig-cross" cx="${X(op.p[0])}" cy="${Y(op.p[1])}" r="3"/>`
    svg = svg.replace('</svg>', `<g class="fig-over">${over}</g></svg>`)
    canvas.innerHTML = svg
    showView()
    for (const id of sels) canvas.querySelector(`[data-id="${CSS.escape(id)}"]`)?.classList.add('sel')
    $('.fig-reads ol').innerHTML = F.describe(fig).map((l) => `<li>${esc(l)}</li>`).join('') || '<li class="muted">Nothing drawn yet.</li>'
    if (changed()) {
      if (existing) offer = null
      if (!op?.moved) {
        clearTimeout(draftTimer)
        draftTimer = setTimeout(flushDraft, 300)
      }
    }
    $('.fig-starters').hidden = existing ? !offer : fig.items.length > 0
  }

  // ---- the inspector: the selected item's numbers and words, or the figure's own size
  const FIELDS = {
    body: [['label', 'Label', 'text'], ['w', 'Width', 'num'], ['h', 'Height', 'num'], ['rot', 'Tilt (°)', 'num']],
    point: [['label', 'Label', 'text'], ['x', 'x', 'num'], ['y', 'y', 'num']],
    arrow: [['label', 'Label', 'text'], ['dir', 'Direction (°)', 'num'], ['len', 'Length', 'num'], ['kind', 'Kind', ['force', 'velocity', 'acceleration', 'other']]],
    line: [['label', 'Label', 'text'], ['dash', 'Dashed', 'bool'], ['surface', 'Surface (hatched)', 'bool']],
    incline: [['angle', 'Angle (°)', 'num'], ['len', 'Base length', 'num'], ['left', 'Rises to the left', 'bool'], ['label', 'Angle label', 'text']],
    angle: [['label', 'Label', 'text'], ['a1', 'From (°)', 'num'], ['a2', 'To (°)', 'num'], ['r', 'Radius', 'num']],
    circle: [['label', 'Label', 'text'], ['r', 'Radius', 'num']],
    arc: [['label', 'Label', 'text'], ['r', 'Radius', 'num'], ['a1', 'From (°)', 'num'], ['a2', 'To (°)', 'num']],
    text: [['text', 'Text', 'text']],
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
  function inspect(focusLabel = false) {
    fillInspector(focusLabel)
    // the button that was pressed is gone with the old rows: the keys belong to the drawing again
    if (document.activeElement === document.body) canvas.focus()
  }
  function fillInspector(focusLabel) {
    const it = sel ? get(sel) : null
    const box = $('.fig-insp')
    if (sels.length > 1) {
      box.innerHTML = `<h3>${sels.length} selected</h3><p class="muted small">Drag one of them to move them all.</p><button type="button" class="btn small" data-fig="copies">Duplicate (Ctrl+D)</button> <button type="button" class="btn small ghost fi-del" data-fig="delete">Remove (Del)</button>`
      return
    }
    if (!it) {
      box.innerHTML = `<h3>Figure</h3><label class="fi-row"><span>Title</span><input data-f="title" value="${esc(fig.title || '')}" placeholder="for example Forces on the block"></label>
        <label class="fi-row"><span>Width</span><input data-f="w" type="number" step="1" value="${fig.w}"></label><label class="fi-row"><span>Height</span><input data-f="h" type="number" step="1" value="${fig.h}"></label>
        <p class="muted small">Pick a tool on the left, or press its key.</p>`
      return
    }
    const name = it.t === 'comp' ? F.COMPONENT_NAME[it.kind] : TOOLS.find((t) => t[0] === it.t)?.[2] || it.t
    let html = `<h3>${esc(name[0].toUpperCase() + name.slice(1))}</h3>`
    for (const [k, label, type] of FIELDS[it.t] || []) {
      if (k === 'open' && it.kind !== 'switch') continue
      if (Array.isArray(type)) html += `<label class="fi-row"><span>${esc(label)}</span><select data-k="${k}">${type.map((o) => `<option${(it[k] || type[0]) === o ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`
      else if (type === 'bool') html += `<label class="fi-row fi-check"><input type="checkbox" data-k="${k}"${it[k] ? ' checked' : ''}><span>${esc(label)}</span></label>`
      else html += `<label class="fi-row"><span>${esc(label)}</span><input data-k="${k}"${type === 'num' ? ' type="number" step="any"' : ''} value="${esc(it[k] ?? '')}"${k === 'label' ? ' placeholder="for example F_μ"' : ''}></label>`
    }
    if (it.t === 'data') html += `<label class="fi-row fi-col"><span>Points, one “x, y” per line</span><textarea data-k="pts" rows="6">${esc(it.pts.map((p) => `${p[0]}, ${p[1]}`).join('\n'))}</textarea></label><button type="button" class="btn small" data-fig="fit">Fit a line (F)</button>`
    if (it.t === 'fit') {
      const a = get(it.axes)
      html += `<p class="fi-val">slope <b>${esc(String(Number(it.slope.toPrecision(4))))}</b>${a?.yu && a?.xu ? ` ${esc(a.yu)}/${esc(a.xu)}` : ''}<br>intercept <b>${esc(String(Number(it.intercept.toPrecision(4))))}</b>${a?.yu ? ' ' + esc(a.yu) : ''}</p><button type="button" class="btn small" data-fig="fit">Fit again</button>`
    }
    if (it.t === 'arrow') html += `<p class="muted small">Snap: ${F.snapAngles(fig).slice(0, 30).map((a) => `${a}°`).join(' ')}</p>`
    html += `<button type="button" class="btn small ghost fi-del" data-fig="delete">Remove (Del)</button>`
    box.innerHTML = html
    if (focusLabel) {
      const f = box.querySelector('[data-k="label"], [data-k="text"]')
      f?.focus()
      f?.select?.()
    }
  }
  $('.fig-insp').addEventListener('input', (e) => {
    const f = e.target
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
    } else it[k] = f.value
    fig = F.clean(fig) || fig
    draw()
  })
  $('.fig-insp').addEventListener('change', () => (snapPending = false))
  $('.fig-insp').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && e.target.tagName !== 'TEXTAREA') {
      e.preventDefault()
      snapPending = false
      canvas.focus()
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
    fig.items.push(it)
    fig = F.clean(fig) || fig
    pick(it.id)
    draw()
    inspect(label)
  }
  // after one is placed the tool goes back to Select, unless it is a tool for many or Shift is held
  const placed = (ev) => {
    if (!KEEPS.has(tool) && !ev?.shiftKey) setTool('select')
    say(PLACED)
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
      case 'point': case 'incline': case 'angle': case 'arc': case 'circle': case 'text': case 'axes': case 'lens': case 'wave':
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
    if (op && op.kind !== 'poly') return
    if (ev.button === 1) {
      ev.preventDefault()
      const poly = op
      hold({ kind: 'pan', before: null, poly }, ev)
      return canvas.classList.add('panning')
    }
    if (ev.button !== 0) return
    canvas.focus()
    const p = toUnits(ev)
    const free = ev.altKey
    const mod = ev.ctrlKey || ev.metaKey
    // Ctrl: a box from anywhere; without a drag it adds the thing under the pointer to the selection, or takes it out
    if (mod && op?.kind !== 'poly') return hold({ kind: 'box', p, toggle: itemAt(ev, p), keep: sels }, ev)
    const h = op ? null : ev.target.closest?.('[data-handle]')?.dataset.handle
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
    if (tool === 'arrow') {
      const b = nearBodyOrPoint(p)
      const s = b ? [b.x, b.y] : snapPt(p, 0.5, free)
      const before = JSON.stringify(fig)
      const a = { t: 'arrow', id: newId('arrow'), ...(b ? { from: b.id } : {}), x: s[0], y: s[1], dir: 270, len: 0.01 }
      fig.items.push(a)
      pick(a.id)
      holdHandle('tip', ev, { fresh: true, before })
      return draw()
    }
    if (TWO_POINT.has(tool)) {
      const comp = F.COMPONENTS.includes(tool)
      const s = snapPt(p, comp ? 1 : 0.5, free)
      const before = JSON.stringify(fig)
      const it = { t: comp ? 'comp' : tool, id: newId(comp ? 'comp' : tool), ...(comp ? { kind: tool } : {}), x1: s[0], y1: s[1], x2: s[0], y2: s[1] }
      fig.items.push(it)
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
    const ask = tool === 'text'
    const grip = { incline: 'top', axes: 'ne', wave: 'len', circle: 'r' }[tool]
    placed(ev)
    undo.pop()
    if (grip) holdHandle(grip, ev, { before })
    else holdMove(p, ev, { before, ask })
    draw()
  })
  function polyPoint(p, free) {
    const step = tool === 'wire' ? 1 : 0.5
    const q = snapPt(p, step, free)
    if (op?.kind !== 'poly') op = { kind: 'poly', t: tool, pts: [], step }
    const last = op.pts.at(-1)
    if (last && last[0] === q[0] && last[1] === q[1]) return finishPoly()
    op.pts.push(q)
    draw()
  }

  canvas.addEventListener('pointermove', (ev) => {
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
    if (op.kind === 'handle') {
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
  })

  canvas.addEventListener('pointerup', (ev) => {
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
    inspect(o.ask || (o.fresh && it?.t === 'arrow'))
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
    if (!o || o.pts.length < 2) return draw()
    add({ t: o.t, id: newId(o.t), pts: o.pts }, { label: false })
  }

  // ---- keys
  root.addEventListener('keydown', (e) => {
    const inField = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)
    const mod = e.ctrlKey || e.metaKey
    if (mod && e.key === 'Enter') {
      e.preventDefault()
      return finish(true)
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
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
    if (it && ('[]+=-−'.includes(e.key))) {
      e.preventDefault()
      const before = JSON.stringify(fig)
      const held = Shape.riders(fig, it.id)
      const on = it.t === 'body' && Shape.seatOf(fig, it)
      const turning = e.key === '[' || e.key === ']'
      if (!(turning ? Shape.turn(fig, it, e.key === ']' ? 1 : -1) : Shape.grow(it, '-−'.includes(e.key) ? -1 : 1))) return
      Shape.reseat(fig, it.id, held)
      if (on && !turning) Shape.seat(fig, it)
      commit(before)
      draw()
      inspect()
      return it.t === 'arrow' && turning && say(`${it.label || 'Arrow'}: ${it.dir}°`)
    }
    if (e.key.length === 1 && !e.altKey) {
      const t = TOOLS.find((x) => x[1] === e.key.toLowerCase())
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
    const a = e.target.closest('[data-fig]')?.dataset.fig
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
      fig = F.clean(st.fig) || { v: 1, w: 16, h: 10, items: [] }
      n = fig.items.length
      setTool(st.id === 'graph' ? 'data' : st.id === 'rays' ? 'ray' : 'select')
      if (!view.mine) wholeView(), draw()
      canvas.focus()
    }
  })
  root.addEventListener('mousedown', (e) => {
    if (e.target === root) e.preventDefault()
  })
  $('.fig-starters').innerHTML = existing ? '<p>Your last changes did not reach the answer.</p><button type="button" class="btn small" data-fig="last">Bring them back</button>' : `<p>Start from</p>${offer ? '<button type="button" class="btn small primary" data-fig="last">Your last drawing</button>' : ''}${STARTERS.map((s) => `<button type="button" class="btn small" data-starter="${s.id}">${esc(s.name)}</button>`).join('')}`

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
    if (op?.kind === 'poly' && op.pts.length >= 2) finishPoly()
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
