// The Figure editor: draws a figure (public/figure.js) with meaning, not pixels. It opens over the page from the
// ribbon's Figure button, Ctrl+G in an editor, ⌘K, or a click on a figure in an editor, and hands back the figure's
// JSON; the page puts it in the answer as <img src="/figure.svg?f=…">.
//
// Fast by keyboard: one key per tool (shown on its button), Enter types the label of what was just drawn, the arrow
// keys move, [ and ] turn an arrow to the next snap angle, + and − change its length, Tab walks through the drawing,
// Delete removes, Ctrl+Z / Ctrl+Shift+Z, Ctrl+Enter inserts, Esc closes. Points snap to the half grid (circuits to
// the whole grid, where wires meet); directions snap to 0, 30, 45, 60, 90 … and to each incline's own angle.
// Alt while dragging turns snapping off.

import * as F from './figure.js'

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
  { id: 'incline', name: 'Forces on an incline', fig: { w: 16, h: 10, items: [{ t: 'incline', id: 'i1', x: 1, y: 1, len: 12, angle: 30 }, { t: 'body', id: 'b1', x: 7.27, y: 5.02, w: 2, h: 1.2, rot: 30, label: 'm' }] } },
  { id: 'forces', name: 'Forces on a body', fig: { w: 14, h: 10, items: [{ t: 'line', id: 's1', x1: 2, y1: 3, x2: 12, y2: 3, surface: true }, { t: 'body', id: 'b1', x: 7, y: 3.75, w: 2.4, h: 1.5, label: 'm' }] } },
  { id: 'circuit', name: 'Circuit', fig: { w: 16, h: 10, items: [{ t: 'comp', id: 'e1', kind: 'battery', x1: 2, y1: 3, x2: 2, y2: 7 }, { t: 'wire', id: 'w1', pts: [[2, 7], [2, 9], [14, 9], [14, 1], [2, 1], [2, 3]] }] } },
  { id: 'graph', name: 'Graph with a fitted line', fig: { w: 16, h: 10, items: [{ t: 'axes', id: 'ax', x: 2, y: 1.5, w: 12, h: 7, xl: 't', xu: 's', yl: 'v', yu: 'm/s', xmin: 0, xmax: 5, ymin: 0, ymax: 12 }] } },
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

let open = null
export const isOpen = () => Boolean(open)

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
  let sel = null // the selected item's id
  let op = null // the drag or the polyline being drawn
  let armedEsc = false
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

  const root = document.createElement('div')
  root.className = 'fig-modal'
  root.innerHTML = `<div class="fig-dialog" role="dialog" aria-modal="true" aria-labelledby="fig-title">
    <header class="fig-head"><h2 id="fig-title">${esc(title || (existing ? 'Change the figure' : 'New figure'))}</h2><span class="fig-keys" aria-hidden="true"><kbd>Enter</kbd> label<i></i><kbd>[</kbd><kbd>]</kbd> turn<i></i><kbd>+</kbd><kbd>−</kbd> length<i></i><kbd>Del</kbd> remove<i></i><kbd>Ctrl</kbd><kbd>Enter</kbd> insert</span><span class="grow"></span>
      <button type="button" class="btn small ghost" data-fig="cancel">Cancel</button><button type="button" class="btn small primary" data-fig="done">${existing ? 'Update figure' : 'Insert figure'}</button></header>
    <div class="fig-body">
      <nav class="fig-tools" aria-label="Tools"></nav>
      <div class="fig-stage"><div class="fig-starters" hidden></div><div class="fig-canvas" tabindex="0" role="application" aria-label="Drawing area. Tools have one-key shortcuts; the list on the right reads the drawing."></div><p class="fig-hint" aria-live="polite"></p></div>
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
    for (const b of root.querySelectorAll('[data-tool]')) b.setAttribute('aria-pressed', String(b.dataset.tool === t))
    say(TOOL_HINT[t] || '')
    draw()
  }
  const TOOL_HINT = {
    select: 'Click to select, drag to move. Arrow keys move, [ ] turn an arrow, + − change its length.',
    body: 'Click to place a body. Near an incline it sits on the slope.',
    arrow: 'Drag from a body (or anywhere) to draw an arrow; it snaps to 0, 30, 45, 60, 90° and the incline. Then type its label.',
    line: 'Drag to draw a line.',
    incline: 'Click to place an incline; set its angle on the right.',
    wire: 'Click grid points to lay a wire; Enter or a double click ends it.',
    ray: 'Click points along the ray; Enter or a double click ends it.',
    data: 'Click inside the axes to add a measured point, or type the points on the right.',
    axes: 'Click where the origin goes; set the quantities and units on the right.',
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
    if (sel && !fig.items.some((i) => i.id === sel)) sel = null
    draw()
    inspect()
  }

  // ---- coordinates
  const toUnits = (ev) => {
    const svg = canvas.querySelector('svg')
    const r = svg.getBoundingClientRect()
    const k = r.width / (fig.w * F.UNIT + 2 * PAD)
    return [(ev.clientX - r.left) / k / F.UNIT - PAD / F.UNIT, fig.h - ((ev.clientY - r.top) / k - PAD) / F.UNIT]
  }
  const snapPt = (p, step = 0.5, free = false) => (free ? p.map(r2) : p.map((v) => Math.round(v / step) * step))
  const itemAt = (ev) => ev.target.closest?.('[data-id]')?.dataset.id || null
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
    let svg = F.render(fig, { grid: true, ids: true, transparent: true })
    // the selection, the handles and what is being drawn, on top
    const X = (x) => PAD + x * F.UNIT
    const Y = (y) => PAD + (fig.h - y) * F.UNIT
    let over = ''
    const it = sel ? get(sel) : null
    const byId = new Map(fig.items.map((i) => [i.id, i]))
    const handle = (x, y, h) => `<circle class="fig-h" data-handle="${h}" cx="${X(x)}" cy="${Y(y)}" r="6"/>`
    if (it) {
      if (it.t === 'arrow') {
        const e = F.arrowEnd(it, byId)
        over += handle(e[0], e[1], 'tip')
      } else if ('x1' in it) over += handle(it.x1, it.y1, 'p1') + handle(it.x2, it.y2, 'p2')
      else if (it.pts) over += it.pts.map((p, k) => handle(p[0], p[1], 'pt' + k)).join('')
    }
    if (op?.kind === 'poly' && op.pts.length) {
      const pts = [...op.pts, op.hover || op.pts.at(-1)]
      over += `<path class="fig-ghost" d="${pts.map((p, k) => `${k ? 'L' : 'M'}${X(p[0])} ${Y(p[1])}`).join('')}"/>`
    }
    if (op?.kind === 'hover' && op.p) over += `<circle class="fig-cross" cx="${X(op.p[0])}" cy="${Y(op.p[1])}" r="3"/>`
    svg = svg.replace('</svg>', `<g class="fig-over">${over}</g></svg>`)
    canvas.innerHTML = svg
    const g = it ? canvas.querySelector(`[data-id="${CSS.escape(it.id)}"]`) : null
    if (g) g.classList.add('sel')
    $('.fig-reads ol').innerHTML = F.describe(fig).map((l) => `<li>${esc(l)}</li>`).join('') || '<li class="muted">Nothing drawn yet.</li>'
    $('.fig-starters').hidden = fig.items.length > 0 || existing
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
    const it = sel ? get(sel) : null
    const box = $('.fig-insp')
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
    sel = it.id
    draw()
    inspect(label)
  }
  function place(p, ev) {
    const free = ev?.altKey
    const q = snapPt(p, 0.5, free)
    switch (tool) {
      case 'body': {
        const body = { t: 'body', id: newId('body'), x: q[0], y: q[1], w: 2, h: 1.2, rot: 0 }
        // near an incline: on the slope, tilted with it
        const inc = F.inclineOf({ items: fig.items }, { ...body, w: 2, h: 1.2 })
        if (inc) {
          const g = F.inclineGeom(inc)
          const [ax, ay] = g.low
          const u = [Math.cos((g.up * Math.PI) / 180), Math.sin((g.up * Math.PI) / 180)]
          const nrm = [Math.cos((g.normal * Math.PI) / 180), Math.sin((g.normal * Math.PI) / 180)]
          const t = Math.max(1, Math.min(Math.hypot(g.top[0] - ax, g.top[1] - ay) - 1, (q[0] - ax) * u[0] + (q[1] - ay) * u[1]))
          body.x = r2(ax + u[0] * t + nrm[0] * 0.6)
          body.y = r2(ay + u[1] * t + nrm[1] * 0.6)
          body.rot = r2(g.up > 90 && g.up < 270 ? g.up - 180 : g.up)
        }
        return add(body)
      }
      case 'point':
        return add({ t: 'point', id: newId('point'), x: q[0], y: q[1] })
      case 'incline':
        return add({ t: 'incline', id: newId('incline'), x: q[0], y: q[1], len: Math.min(10, Math.max(4, fig.w - q[0] - 1)), angle: 30 }, { label: false })
      case 'angle':
        return add({ t: 'angle', id: newId('angle'), x: q[0], y: q[1], a1: 0, a2: 30, r: 1.4, label: 'α' })
      case 'arc':
        return add({ t: 'arc', id: newId('arc'), x: q[0], y: q[1], r: 2, a1: 0, a2: 90 }, { label: false })
      case 'text':
        return add({ t: 'text', id: newId('text'), x: q[0], y: q[1], text: 'text' })
      case 'axes':
        return add({ t: 'axes', id: newId('axes'), x: q[0], y: q[1], w: Math.max(4, Math.min(12, fig.w - q[0] - 2)), h: Math.max(3, Math.min(7, fig.h - q[1] - 1.5)), xl: 't', xu: 's', yl: 'v', yu: 'm/s', xmin: 0, xmax: 10, ymin: 0, ymax: 10 }, { label: false })
      case 'lens':
        return add({ t: 'lens', id: newId('lens'), x: q[0], y: q[1], h: 5, kind: 'convex', f: 3 }, { label: false })
      case 'wave':
        return add({ t: 'wave', id: newId('wave'), x: q[0], y: q[1], len: Math.min(10, fig.w - q[0]), amp: 1, lambda: 4 }, { label: false })
      case 'data': {
        const a = fig.items.find((i) => i.t === 'axes' && p[0] >= i.x - 0.5 && p[0] <= i.x + i.w + 0.5 && p[1] >= i.y - 0.5 && p[1] <= i.y + i.h + 0.5) || fig.items.find((i) => i.t === 'axes')
        if (!a) return say('Draw the axes first (X).')
        const [dx, dy] = F.toData(a, p[0], p[1]).map((v) => Number(v.toPrecision(3)))
        snapshot()
        let d = fig.items.find((i) => i.t === 'data' && i.axes === a.id)
        if (!d) fig.items.push((d = { t: 'data', id: newId('data'), axes: a.id, pts: [] }))
        d.pts.push([dx, dy])
        refit(a.id)
        sel = d.id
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
    sel = f.id
    draw()
    inspect()
    say(`Fitted: slope ${Number(ls.slope.toPrecision(4))}${a.yu && a.xu ? ` ${a.yu}/${a.xu}` : ''}.`)
  }

  // ---- pointer
  canvas.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0) return
    canvas.focus()
    const p = toUnits(ev)
    const free = ev.altKey
    const h = ev.target.closest?.('[data-handle]')?.dataset.handle
    if (h && sel) {
      snapshot()
      op = { kind: 'handle', h, id: sel }
      canvas.setPointerCapture(ev.pointerId)
      return
    }
    if (tool === 'select') {
      const id = itemAt(ev)
      sel = id
      if (id) {
        snapshot()
        op = { kind: 'move', id, from: snapPt(p), orig: JSON.stringify(get(id)) }
        canvas.setPointerCapture(ev.pointerId)
      }
      draw()
      return inspect()
    }
    if (tool === 'arrow') {
      const b = nearBodyOrPoint(p)
      const s = b ? [b.x, b.y] : snapPt(p, 0.5, free)
      snapshot()
      const a = { t: 'arrow', id: newId('arrow'), ...(b ? { from: b.id } : {}), x: s[0], y: s[1], dir: 270, len: 0.01 }
      fig.items.push(a)
      sel = a.id
      op = { kind: 'arrow', id: a.id, s }
      canvas.setPointerCapture(ev.pointerId)
      return draw()
    }
    if (TWO_POINT.has(tool) || tool === 'circle') {
      const step = F.COMPONENTS.includes(tool) ? 1 : 0.5
      const s = snapPt(p, step, free)
      snapshot()
      const it = tool === 'circle'
        ? { t: 'circle', id: newId('circle'), x: s[0], y: s[1], r: 0.2 }
        : F.COMPONENTS.includes(tool)
          ? { t: 'comp', id: newId('comp'), kind: tool, x1: s[0], y1: s[1], x2: s[0], y2: s[1] }
          : { t: tool, id: newId(tool), x1: s[0], y1: s[1], x2: s[0], y2: s[1] }
      fig.items.push(it)
      sel = it.id
      op = { kind: 'two', id: it.id, s, step }
      canvas.setPointerCapture(ev.pointerId)
      return draw()
    }
    if (POLY.has(tool)) {
      const step = tool === 'wire' ? 1 : 0.5
      const q = snapPt(p, step, free)
      if (!op || op.kind !== 'poly') op = { kind: 'poly', t: tool, pts: [], step }
      const last = op.pts.at(-1)
      if (last && last[0] === q[0] && last[1] === q[1]) return finishPoly()
      op.pts.push(q)
      return draw()
    }
    place(p, ev)
  })
  canvas.addEventListener('pointermove', (ev) => {
    const p = toUnits(ev)
    const free = ev.altKey
    if (!op) return
    if (op.kind === 'poly') {
      op.hover = snapPt(p, op.step, free)
      return draw()
    }
    const it = get(op.id)
    if (!it) return
    if (op.kind === 'arrow' || (op.kind === 'handle' && op.h === 'tip')) {
      const s = F.arrowStart(it, new Map(fig.items.map((i) => [i.id, i])))
      let dir = (Math.atan2(p[1] - s[1], p[0] - s[0]) * 180) / Math.PI
      dir = free ? F.norm360(r2(dir)) : F.snapAngle(dir, fig)
      let len = Math.hypot(p[0] - s[0], p[1] - s[1])
      len = free ? r2(len) : Math.max(0.5, Math.round(len * 2) / 2)
      Object.assign(it, { dir, len })
    } else if (op.kind === 'two') {
      const q = snapPt(p, op.step, free)
      if (it.t === 'circle') it.r = Math.max(0.5, Math.round(Math.hypot(q[0] - it.x, q[1] - it.y) * 2) / 2)
      else Object.assign(it, { x2: q[0], y2: q[1] })
    } else if (op.kind === 'handle') {
      const step = it.t === 'comp' || it.t === 'wire' ? 1 : 0.5
      const q = snapPt(p, step, free)
      if (op.h === 'p1') Object.assign(it, { x1: q[0], y1: q[1] })
      else if (op.h === 'p2') Object.assign(it, { x2: q[0], y2: q[1] })
      else if (op.h.startsWith('pt')) it.pts[Number(op.h.slice(2))] = q
    } else if (op.kind === 'move') {
      const q = snapPt(p, it.t === 'comp' || it.t === 'wire' ? 1 : 0.5, free)
      const dx = q[0] - op.from[0]
      const dy = q[1] - op.from[1]
      Object.assign(it, shifted(JSON.parse(op.orig), dx, dy))
    }
    draw()
  })
  const shifted = (o, dx, dy) => {
    for (const k of ['x', 'x1', 'x2']) if (k in o) o[k] = r2(o[k] + dx)
    for (const k of ['y', 'y1', 'y2']) if (k in o) o[k] = r2(o[k] + dy)
    if (o.pts && o.t !== 'data') o.pts = o.pts.map((p) => [r2(p[0] + dx), r2(p[1] + dy)])
    return o
  }
  canvas.addEventListener('pointerup', () => {
    if (!op || op.kind === 'poly') return
    const it = get(op.id)
    const kind = op.kind
    op = null
    if (it && kind === 'arrow') {
      // a click without a drag: an arrow of length 2 straight down (the weight is the usual first force)
      if (it.len < 0.4) Object.assign(it, { dir: 270, len: 2 })
      fig = F.clean(fig) || fig
      draw()
      return inspect(true)
    }
    if (it && kind === 'two') {
      if (it.t === 'circle' && it.r < 0.5) it.r = 2
      if ('x1' in it && it.x1 === it.x2 && it.y1 === it.y2) it.x2 = r2(it.x1 + (it.t === 'comp' ? 2 : 4))
      fig = F.clean(fig) || fig
      draw()
      return inspect(it.t !== 'comp' || true)
    }
    fig = F.clean(fig) || fig
    draw()
    inspect()
  })
  canvas.addEventListener('dblclick', () => op?.kind === 'poly' && finishPoly())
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
    add({ t: o.t, id: newId(o.t), pts: o.pts }, { label: o.t === 'ray' })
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
      if (op) {
        if (op.kind === 'poly' && op.pts.length >= 2) return finishPoly()
        op = null
        return draw()
      }
      if (sel) {
        sel = null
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
      sel = ids[(k + (e.shiftKey ? -1 : 1) + ids.length + (k < 0 && e.shiftKey ? 1 : 0)) % ids.length]
      draw()
      inspect()
      return say(F.describe({ ...fig, items: [get(sel)] })[0] || '')
    }
    if (inField) return
    if (mod && (e.key === 'z' || e.key === 'Z')) {
      e.preventDefault()
      const from = e.shiftKey ? redo : undo
      const to = e.shiftKey ? undo : redo
      if (!from.length) return
      to.push(JSON.stringify(fig))
      return restore(from.pop())
    }
    if (mod && e.key === 'y') {
      e.preventDefault()
      if (!redo.length) return
      undo.push(JSON.stringify(fig))
      return restore(redo.pop())
    }
    if (mod) return
    const it = sel ? get(sel) : null
    if (e.key === 'Enter') {
      e.preventDefault()
      if (op?.kind === 'poly') return finishPoly()
      if (it) return inspect(true)
      return
    }
    if ((e.key === 'Delete' || e.key === 'Backspace') && it) {
      e.preventDefault()
      return remove(it.id)
    }
    if (it && e.key.startsWith('Arrow')) {
      e.preventDefault()
      const step = e.shiftKey ? 0.1 : it.t === 'comp' || it.t === 'wire' ? 1 : 0.5
      const [dx, dy] = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key]
      snapshot()
      if (it.t === 'arrow' && it.from) return say('This arrow starts from its body: move the body, or turn the arrow with [ and ].')
      Object.assign(it, shifted(structuredClone(it), dx, dy))
      return draw()
    }
    if (it?.t === 'arrow' && (e.key === '[' || e.key === ']')) {
      e.preventDefault()
      snapshot()
      const list = F.snapAngles(fig)
      const cur = F.norm360(it.dir)
      it.dir = e.key === ']' ? list.find((a) => a > cur + 0.01) ?? list[0] : [...list].reverse().find((a) => a < cur - 0.01) ?? list.at(-1)
      draw()
      inspect()
      return say(`${it.label || 'Arrow'}: ${it.dir}°`)
    }
    if (it?.t === 'arrow' && (e.key === '+' || e.key === '=' || e.key === '-' || e.key === '−')) {
      e.preventDefault()
      snapshot()
      it.len = Math.max(0.5, r2(it.len + (e.key === '-' || e.key === '−' ? -0.5 : 0.5)))
      draw()
      return inspect()
    }
    if (e.key.length === 1 && !e.altKey) {
      const t = TOOLS.find((x) => x[1] === e.key.toLowerCase())
      if (t) {
        e.preventDefault()
        setTool(t[0])
      }
    }
  })
  function remove(id) {
    snapshot()
    // an arrow that starts from the body goes with it; data and its fitted line go with their axes
    fig.items = fig.items.filter((i) => i.id !== id && i.from !== id && i.axes !== id)
    sel = null
    fig = F.clean(fig) || { ...fig, items: [] }
    draw()
    inspect()
  }

  // ---- buttons
  root.addEventListener('click', (e) => {
    const t = e.target.closest('[data-tool]')
    if (t) return setTool(t.dataset.tool)
    const a = e.target.closest('[data-fig]')?.dataset.fig
    if (a === 'cancel') return finish(false)
    if (a === 'done') return finish(true)
    if (a === 'delete' && sel) return remove(sel)
    if (a === 'fit') return fitLine()
    const s = e.target.closest('[data-starter]')
    if (s) {
      const st = STARTERS.find((x) => x.id === s.dataset.starter)
      snapshot()
      fig = F.clean(st.fig) || { v: 1, w: 16, h: 10, items: [] }
      n = fig.items.length
      setTool(st.id === 'circuit' ? 'wire' : st.id === 'graph' ? 'data' : st.id === 'rays' ? 'ray' : st.id === 'blank' ? 'select' : 'arrow')
      canvas.focus()
    }
  })
  root.addEventListener('mousedown', (e) => {
    if (e.target === root) e.preventDefault()
  })
  $('.fig-starters').innerHTML = `<p>Start from</p>${STARTERS.map((s) => `<button type="button" class="btn small" data-starter="${s.id}">${esc(s.name)}</button>`).join('')}`

  function finish(save) {
    if (op?.kind === 'poly' && op.pts.length >= 2) finishPoly()
    const out = save ? F.clean(fig) : null
    if (save && !out) return say('The figure is empty: draw something first, or Cancel.')
    root.classList.add('closing')
    document.documentElement.classList.remove('fig-open')
    setTimeout(() => root.remove(), 160)
    back?.focus?.()
    done(out)
  }

  setTool(fig.items.some((i) => i.t === 'comp') ? 'wire' : 'select')
  inspect()
  draw()
  requestAnimationFrame(() => ((fig.items.length || existing ? canvas : root.querySelector('[data-starter]'))?.focus()))
  return { root }
}
