// The Figure editor: draws a figure (public/figure.js) with meaning, not pixels. It opens over the page from the
// ribbon's Figure button, Ctrl+F on a task's page, ⌘K, or a click on a figure in an editor, and hands back the figure's
// JSON; the page puts it in the answer as <img src="/figure.svg?f=…">.
//
// What is placed is selected and in hand at once: the tool goes back to Select, and the thing has handles to size and
// turn it (public/figureshape.js). Shift while placing keeps the tool; arrows, wires, rays and data points keep it
// anyway, since they come in numbers.
//
// With Ctrl held a tool is another one (SECOND): the box, a free arrow, a free line, a ball, the eraser … Its button
// rolls over to it (.fig-two in figure.css).
//
// The mouse: drag a thing or its label to move both (with Shift only the one that is dragged), drag from an empty place (or with Ctrl from anywhere) for a box, Ctrl or Shift
// with a click adds to the selection, Ctrl and the wheel zooms, the wheel, the middle button or Space with a drag moves
// the view. The keys: letters are the everyday tools, numbers are the look (1–6 colours, 7 dashed, 8 thick, 9 shaded,
// 0 plain); the rare parts have a key (with Shift) only when Settings turns it on. The keys work wherever the focus is,
// except where the letter can be written: nothing placed takes the focus by itself. Enter types the label or the angle,
// the arrow keys move it (or the view), [ and ] turn, M mirrors (Shift+M upside down), + and − grow and shrink it (or zoom), Tab walks through the drawing, Ctrl+A/C/X/V/D, Delete,
// Ctrl+Enter inserts, Esc closes. Ctrl+Z / Ctrl+Shift+Z work on the drawing wherever the caret is. Points snap to the
// half grid (circuits to the whole grid, where wires meet); directions snap to 0, 30, 45, 60, 90 … and to each
// incline's own angle. Alt while dragging turns snapping off.
//
// What is put on a place of another thing (a cord's end on a lamp) is joined to it: one brings the other along
// (public/figureties.js, `together` here). Alt while dragging takes them apart; Ctrl does too, and keeps to the grid.
//
// The paper fills the window and the controls float over it, as in the graph builder (one pattern for both, see
// AGENTS.md): below, what is selected with its name, label, colours and words, over every tool with its name; at the top
// left its numbers. Only circuits, light and graphs in physics are folded. A new end or corner goes to the corners,
// ends, middles and centres of what is there (magnet in figureshape.js).
//
// Mathematics and physics have their own tools and starters (SETS). An angle that is typed and closed with Enter is
// locked: sizing the triangle, the slope or the arrow keeps it.

import * as F from './figure.js'
import { seen } from './figureseen.js'
import { trimTex } from './display.js'
import * as Shape from './figureshape.js'
import * as Ties from './figureties.js'
import { wipe } from './graphgroup.js'
import * as Key from './figurekey.js'
import { strayKey } from './builderkeys.js'
import { hold as holdFull, quietly, touchFirst } from './fullview.js'
import { flick, glass, papers, slop, speedOf } from './paperhand.js'
import * as Tools from './figuretools.js'
import { isPart, PARTS } from './figureparts.js'
import { simplify } from './graphgeo.js'
import { t as word } from './i18n.js'
import { addPicture, LONGEST, picturesHere, picturesOf } from './pictures.js'
import * as Templates from './templates.js'
import { fliesHome, follow, hush, still } from './motion.js'

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const r2 = (v) => Math.round(v * 100) / 100
const PAD = 14

// Circle and Lens end in an invisible space: as plain words they are a topic and Desq's own Lens in the dictionary.
// tools: id, key, name, and the key (with Shift) that Settings can turn on for a part that has none
const TOOLS = [
  ['select', 'v', 'Select'],
  ['body', 'b', 'Body'],
  ['point', 'p', 'Point'],
  ['arrow', 'a', 'Arrow'],
  ['line', 'l', 'Line'],
  ['incline', 'i', 'Incline'],
  ['spring', '', 'Spring', 'e'],
  ['pulley', '', 'Pulley', 'o'],
  ['triangle', 'g', 'Triangle'],
  ['right', '', 'Right triangle', 't'],
  ['rect', 'r', 'Rectangle'],
  ['polygon', '', 'Polygon', 'g'],
  ['circle', 'c', 'Circle\u200b'],
  ['arc', '', 'Arc', 'h'],
  ['label', 'q', 'Label'],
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
  ['box', '', 'Box', 'b'],
  ['cylinder', '', 'Cylinder', 'c'],
  ['cone', '', 'Cone', 'k'],
  ['pyramid', '', 'Pyramid', 'y'],
  ['sphere', '', 'Sphere', 's'],
  ...Object.entries(Tools.MORE).map(([id, [name]]) => [id, Tools.MORE_KEYS[id] || '', name]),
]
const toolOf = (id) => TOOLS.find((t) => t[0] === id)
// What each subject has in its dock. Every tool is in sight with its name, but for the folded groups, of which one at a
// time is open on the shelf. Everything else stands in "All parts" (public/figuretools.js), with a search.
const EVERYDAY = ['select', 'point', 'line', 'arrow', 'text', 'label']
const FREE = ['pen', 'curve', 'picture', 'grapher'] // beside them
const SHAPES = ['triangle', 'right', 'rect', 'polygon', 'circle', 'arc', 'angle']
const SETS = {
  maths: {
    groups: { Draw: EVERYDAY, Shapes: SHAPES, Solids: ['box', 'cylinder', 'cone', 'pyramid', 'sphere'], Graph: ['axes', 'data', 'fit'] },
    folded: [],
    names: { arrow: 'Vector' },
    starters: ['abc', 'right', 'circle', 'cylinder', 'xy'],
  },
  physics: {
    groups: { Draw: EVERYDAY, Forces: ['body', 'incline', 'spring', 'pulley'], Shapes: SHAPES, Graph: ['axes', 'data', 'fit'], Circuit: ['wire', 'battery', 'resistor', 'lamp', 'capacitor', 'diode', 'switch', 'ammeter', 'voltmeter', 'source'], 'Light and waves': ['ray', 'mirror', 'interface', 'lens', 'wave'] },
    folded: ['Graph', 'Circuit', 'Light and waves'],
    names: {},
    starters: ['incline', 'forces', 'pulley', 'circuit', 'graph', 'rays'],
  },
}
const GROUP_ICON = { Graph: 'axes', Circuit: 'lamp', 'Light and waves': 'wave' }
const GROUP_NAME = { 'Light and waves': 'Optics' } // where the whole name has no room
const PAUSE = 900 // ms without a change that end a step of typing, as in the answer (public/edithistory.js)
const TWO_POINT = new Set(['line', 'surface', 'distance', 'oneway', 'spring', 'mirror', 'interface', ...F.COMPONENTS])
const POLY = new Set(['wire', 'ray', 'polygon', 'curve'])
const MAKES = new Set(Shape.MAKES)
// What a tool is while Ctrl is held: [what it does, name, icon ('' for the picture of that tool), what is said]. Only
// where the two belong together; the graph builder has the same for Select and the pen (public/graphdraw.js).
const SECOND = {
  select: ['box select', 'Box\u200b', '<path d="M3 5V3h2M7 3h2M11 3h2v2M13 7v2M13 11v2h-2M9 13H7M5 13H3v-2M3 9V7"/>', 'Pull a box round what you want to select.'],
  arrow: ['free arrow', 'Free\u200b', '<path d="M2.5 10.8 13 5.2M8.6 4.6l4.4.6-1.9 4"/>', 'The arrow begins where you press and goes any way, without snapping.'],
  line: ['free line', 'Free\u200b', '<path d="M2.5 12.5 6 5l4 5.5 3.5-7"/>', 'Draw it by hand: it becomes a straight line, with a corner wherever you turn.'],
  point: ['ball', 'Ball', '<circle cx="8" cy="8" r="5.2"/><path d="M5.3 7.4A3 3 0 0 1 7.4 5.2" stroke-width="1"/>', 'Press where its middle goes and pull it to its size.'],
  pen: ['erase', 'Eraser', '<path d="M6.2 13.5h7.3M9.4 3 13 6.6l-6 6.1a1.6 1.6 0 0 1-2.3 0L3 11a1.6 1.6 0 0 1 0-2.3L8.2 3a.9.9 0 0 1 1.2 0zM6 5.4l4.6 4.6"/>', 'Rub over what should go. Lines lose only the piece you rub.'],
  text: ['formula', 'Formula', '<path d="M2 8.5h1.6l2 4.5L8.4 3H14M9.5 7l3.6 4.5m0-4.5-3.6 4.5"/>', 'Click where the formula goes and write it there.'],
  rect: ['square', 'Square', '', 'Click where the square goes, or drag to its size.'],
  circle: ['ellipse', 'Ellipse', '', 'Click where the ellipse goes, or drag to its size.'],
}
const KEEPS = new Set(['arrow', 'wire', 'ray', 'data', 'label', 'pen']) // tools that stay in hand after one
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
export const PREF = { rad: 'desq-figure-rad', physicsRad: 'desq-figure-rad-physics', keys: 'desq-figure-keys', set: 'desq-figure-set', open: 'desq-figure-open', placed: 'desq-figure-placed', names: 'desq-figure-names', joined: 'desq-figure-joined' }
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
  spring: '<path d="M1 8h1.8l1-3 1.7 6 1.7-6 1.7 6 1.7-6 1 3H15"/>',
  pulley: '<path d="M8 1.5v3"/><circle cx="8" cy="8" r="3.6"/><circle cx="8" cy="8" r="0.8" fill="currentColor"/><path d="M4.4 8v6.5M11.6 8v6.5"/>',
  box: '<path d="M2 6h8.5v8H2zM2 6l3.2-3.5H14L10.5 6M14 2.5v7.7L10.5 14"/>',
  cylinder: '<ellipse cx="8" cy="4" rx="4.6" ry="1.8"/><path d="M3.4 4v8c0 1 2 1.8 4.6 1.8s4.6-.8 4.6-1.8V4"/>',
  cone: '<path d="M3 12 8 2l5 10"/><ellipse cx="8" cy="12" rx="5" ry="1.8"/>',
  pyramid: '<path d="M8 2 1.8 11.5 9.5 14l4.7-4.2zM8 2l1.5 12"/>',
  sphere: '<circle cx="8" cy="8" r="5.6"/><path d="M2.4 8c0 1.2 2.5 2.1 5.6 2.1s5.6-.9 5.6-2.1"/>',
  pen: '<path d="m3 13 .8-3.2 7-7 2.4 2.4-7 7zM9.3 4.3l2.4 2.4"/>',
  grapher: '<path d="M2.5 2.5v11h11"/><path d="M4.5 11C7 11 6.5 4.5 9 4.5s2 4 4.5 4"/>',
  picture: '<rect x="2" y="3" width="12" height="10" rx="1.5"/><circle cx="5.6" cy="6.4" r="1.1"/><path d="m2.5 11.5 3.5-3 2.5 2 2.5-2.5 3 2.7"/>',
  curve: '<path d="M2 11.5C4.5 1 7 4 8 8s3.5 7 6-3.5"/>',
  wave: '<path d="M1.5 8c1.6-4 3.3-4 4.9 0s3.3 4 4.9 0 2.4-2.6 3.2-1.6"/>',
}
// starters for a new figure
const STARTERS = [
  { id: 'incline', name: 'Incline', fig: { w: 16, h: 10, items: [{ t: 'incline', id: 'i1', x: 4, y: 2, len: 8, angle: 30 }, { t: 'body', id: 'b1', x: 7.78, y: 4.65, w: 1.2, h: 0.8, rot: 30, label: 'm' }] } },
  { id: 'forces', name: 'Body on a surface', fig: { w: 14, h: 10, items: [{ t: 'line', id: 's1', x1: 4, y1: 4, x2: 10, y2: 4, surface: true }, { t: 'body', id: 'b1', x: 7, y: 4.4, w: 1.2, h: 0.8, label: 'm' }] } },
  { id: 'pulley', name: 'Pulley', fig: { w: 12, h: 10, items: [{ t: 'line', id: 's1', x1: 4, y1: 9, x2: 8, y2: 9, surface: true }, { t: 'line', id: 'l1', x1: 6, y1: 9, x2: 6, y2: 7.5 }, { t: 'pulley', id: 'p1', x: 6, y: 7.5, r: 0.75 }, { t: 'line', id: 'l2', x1: 5.25, y1: 7.5, x2: 5.25, y2: 4.4 }, { t: 'line', id: 'l3', x1: 6.75, y1: 7.5, x2: 6.75, y2: 2.9 }, { t: 'body', id: 'b1', x: 5.25, y: 4, w: 1.2, h: 0.8, label: 'm_1' }, { t: 'body', id: 'b2', x: 6.75, y: 2.5, w: 1.2, h: 0.8, label: 'm_2' }] } },
  { id: 'circuit', name: 'Circuit', fig: { w: 16, h: 10, items: [{ t: 'comp', id: 'e1', kind: 'battery', x1: 2, y1: 3, x2: 2, y2: 7 }, { t: 'wire', id: 'w1', pts: [[2, 7], [2, 9], [14, 9], [14, 1], [2, 1], [2, 3]] }] } },
  { id: 'graph', name: 'Graph', fig: { w: 16, h: 10, items: [{ t: 'axes', id: 'ax', x: 4, y: 2.5, w: 8, h: 5, xl: 't', xu: 's', yl: 'v', yu: 'm/s', xmin: 0, xmax: 5, ymin: 0, ymax: 12 }] } },
  { id: 'rays', name: 'Ray diagram', fig: { w: 16, h: 10, items: [{ t: 'interface', id: 'if', x1: 1, y1: 5, x2: 15, y2: 5, n1: 'air', n2: 'water' }] } },
  { id: 'abc', name: 'Triangle ABC', fig: { w: 14, h: 10, items: [{ t: 'poly', id: 'p1', pts: [[3, 2.5], [11, 2.5], [5, 7.5]], names: ['A', 'B', 'C'] }] } },
  { id: 'right', name: 'Right triangle', fig: { w: 14, h: 10, items: [{ t: 'poly', id: 'p1', pts: [[3, 2.5], [10, 2.5], [10, 6.5]], lock: [0, 90, 0], ang: [0, 1, 0] }] } },
  { id: 'circle', name: 'Circle\u200b', fig: { w: 12, h: 10, items: [{ t: 'circle', id: 'c1', x: 6, y: 5, r: 3 }, { t: 'point', id: 'p1', x: 6, y: 5, label: 'O' }] } },
  { id: 'xy', name: 'Axes', fig: { w: 12, h: 10, items: [{ t: 'axes', id: 'ax', x: 2, y: 2, w: 8, h: 6, xl: 'x', yl: 'y', xmin: 0, xmax: 8, ymin: 0, ymax: 6 }] } },
  { id: 'cylinder', name: 'Cylinder', fig: { w: 12, h: 10, items: [{ t: 'solid', id: 's1', kind: 'cylinder', x: 4, y: 2.5, w: 4, h: 5, la: 'r', lh: 'h' }] } },
]

// the small picture of a starter
const pictures = new Map()
function starterPicture(s) {
  if (!pictures.has(s.id)) pictures.set(s.id, F.render(cropped(F.clean(s.fig)), { transparent: true }).replace(/ role="img" aria-label="[^"]*"/, ''))
  return pictures.get(s.id)
}
// The student's own templates (public/templates.js), lent by the app. Without them only the ready-made ones are there.
let mine = { list: () => ({}), change: () => false, pull: () => {}, hear: () => {} }
export const lend = (templates) => (mine = templates)
// (what is shown of one was measured when it was kept, so its picture needs no measuring)
function ownPicture(fig) {
  const svg = F.render(fig, { transparent: true, pictures: picturesHere(fig) }).replace(/ role="img" aria-label="[^"]*"/, '')
  return F.picturesOfFigure(fig).length ? svg : onPaper(svg)
}
// While one works in the dark theme the paper is dark, as in the graph builder. Only on the screen: the picture in the
// answer is on white.
const NIGHT = { '#1d2433': '#e7e9ec', '#5b6474': '#9ba3ab', '#ffffff': '#16191d', '#fff': '#16191d', '#e9edf4': '#1f2429', '#cdd5e1': '#2d343b', '#c42671': '#f789c0', '#0c8494': '#5cc8d6', '#f6f2e4': '#2b2a24', '#eef1f6': '#20262d', '#2f6bd8': '#7fb0ff', '#c62a47': '#f789a0', '#1c8248': '#6dd18f', '#7a4fd0': '#b79bf5', '#d4621c': '#ffa26b' }
const night = () => document.documentElement.dataset.theme === 'dark'
export const onPaper = (svg) => (night() ? svg.replace(/="(#[0-9a-f]{3,6})"/g, (m, c) => (NIGHT[c] ? `="${NIGHT[c]}"` : m)) : svg)

// a figure -> a PNG data URL (for the grader, which reads pictures as PNG), or null
export async function toPng(figure, scale = 2) {
  const fig = F.clean(figure)
  const pictures = await picturesOf(fig, { data: true })
  if (pictures.size < F.picturesOfFigure(fig).length) return null // half of it would mislead
  const svg = F.render({ ...fig, k: 1 }, { pictures }) // the grader sees it at its own size
  const w = Number(svg.match(/width="(\d+)/)?.[1] || 400)
  const h = Number(svg.match(/height="(\d+)/)?.[1] || 300)
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    if (pictures.size) await new Promise((r) => setTimeout(r, 120)) // Safari has the pictures inside a moment later
    const c = document.createElement('canvas')
    if (pictures.size) scale = Math.min(scale, LONGEST / Math.max(w, h))
    c.width = w * scale
    c.height = h * scale
    const g = c.getContext('2d')
    g.scale(scale, scale)
    g.drawImage(img, 0, 0, w, h)
    return pictures.size ? c.toDataURL('image/jpeg', 0.88) : c.toDataURL('image/png')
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
    // no edge where a picture ends: a photo is no drawing on white paper
    const ends = [b.x, b.y, b.x + b.width, b.y + b.height]
    const [l, t, r, d] = ends.map((v, k) => (figure.items.some((i) => i.t === 'picture' && !i.axes && !i.rot && Math.abs([PAD + i.x * F.UNIT, PAD + (figure.h - i.y - i.h) * F.UNIT, PAD + (i.x + i.w) * F.UNIT, PAD + (figure.h - i.y) * F.UNIT][k] - v) < 1) ? 0 : EDGE))
    const [x, y] = [Math.floor(b.x - l), Math.floor(b.y - t)]
    return { ...figure, crop: [x, y, Math.ceil(ends[2] + r) - x, Math.ceil(ends[3] + d) - y] }
  } catch {
    return figure
  } finally {
    box.remove()
  }
}

// the keys that no button shows
const KEYS = [['/', 'all parts'], ['T T', 'a tool’s key twice: a click at the mouse'], ['Enter', 'label or angle'], ['[ ]', 'turn'], ['M', 'mirror'], ['+ −', 'size, or zoom'], ['1 – 6', 'color'], ['7', 'dashed'], ['8', 'thick'], ['9', 'shaded'], ['0', 'plain again'], ['Ctrl G', 'grapher'], ['Tab', 'next part'], ['Esc', 'one step out'], ['Alt', 'no snapping, takes joined things apart'], ['Ctrl', 'the second tool in a button'], ['Shift', 'keeps the tool, or drags a label or its thing alone'], ['Space', 'moves the paper'], ['Ctrl Z', 'one step back'], ['Ctrl D', 'duplicate'], ['Ctrl Shift D', 'duplicate in the same place'], ['Ctrl V', 'paste, also a picture'], ['Ctrl Enter', 'place in the answer']]

let open = null
export const isOpen = () => Boolean(open)
// the page goes elsewhere (Back): closes with what is drawn, or without when nothing was changed
export const leave = () => open?.leave()
// what the Catalog of ⌘K shows while this window is open (public/palette.js): { groups(), find(words), take(id) }
export const catalog = () => (open?.away() ? null : open?.catalog || null)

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
  clip = { times: -1, ties: structuredClone(fig.ties), items: structuredClone(fig.items) }
  keepDraft('', fig)
}

// Opens the editor. figure: a figure to change, or null for a new one. Resolves with the figure (JSON object) when
// it is inserted, or null when it is closed without. set: 'maths' or 'physics', the subject whose tools are shown.
// grapher: the graph builder over this one (public/app.js): { open(graph or null, { from, into }) -> whether it did, leave(), settled() }
// page: no answer waits for it, so it goes into a new task. figure is then a pattern to begin with
export function edit(figure = null, { title = '', set = '', grapher = null, page = false } = {}) {
  if (open) return Promise.resolve(null)
  return new Promise((resolve) => {
    open = mount(F.clean(figure), Boolean(figure) && !page, title, set, grapher, (out) => {
      open = null
      resolve(out)
    }, page)
  })
}

function mount(start, existing, title, subject, grapher, done, page = false) {
  let set = SETS[subject] ? subject : SETS[stored(PREF.set)] ? stored(PREF.set) : 'physics'
  const back = document.activeElement
  let fig = start ? structuredClone(start) : { v: 1, w: 16, h: 10, items: [] }
  let tool = 'select'
  let sels = [] // the ids that are selected
  let sel = null // the one selected item's id, when it is only one
  let op = null // the drag or the polyline being drawn
  let armedEsc = false
  let away = false // the grapher is open over this window, and the keys are its own
  const pick = (...ids) => {
    sels = [...new Set(ids)].filter(Boolean)
    sel = sels.length === 1 ? sels[0] : null
  }
  let pen = {} // the look of what is drawn next
  let ctrl = false // held: the tool in hand is its second one
  let later = false // something was placed with it: back to Select when Ctrl is let go
  let rubAt = null // where the eraser is
  const modded = (ev) => Boolean(ev?.ctrlKey || ev?.metaKey)
  let making = null // a construction that waits for its next place: { pressed, show, at }
  let lit = false // the paper stays light in the dark theme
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
  const icon = (d) => `<svg viewBox="0 0 16 16" aria-hidden="true">${d}</svg>`
  root.innerHTML = `<div class="fig-dialog" role="dialog" aria-modal="true" aria-labelledby="fig-title">
    <div class="fig-stage"><div class="fig-canvas" data-own-zoom tabindex="0" role="application" aria-label="Drawing area. Every tool has its name in the dock, most have a one-key shortcut."></div></div>
    <aside class="fig-side">
      <div class="fig-top"><div class="fig-seg fig-set" role="group" aria-label="Tools for"><button type="button" data-set="maths">Maths</button><button type="button" data-set="physics">Physics</button></div><div class="fig-seg fig-unit" role="group" aria-label="Unit of angles"><button type="button" data-rad="0">°</button><button type="button" data-rad="1">rad</button></div></div>
      <div class="fig-asks"><button type="button" class="fi-word" data-pop="reads" aria-expanded="false">What the grader reads</button><button type="button" class="fi-word" data-pop="keys" aria-expanded="false">Keys</button></div>
      <div class="fig-insp"></div>
    </aside>
    <header class="fig-head"><h2 id="fig-title">${esc(title || (existing ? 'Change the figure' : 'New figure'))}</h2><button type="button" class="btn small ghost fig-keep" data-fig="keep" hidden>${icon('<path d="M4 2.5h8v11L8 10.4 4 13.5z"/>')}<span>Save as template</span></button><span class="grow"></span>
      <button type="button" class="btn small ghost" data-fig="cancel">Cancel</button><button type="button" class="btn small primary" data-fig="done">${existing ? 'Update figure' : page ? 'To a new task' : 'Place in answer'}</button></header>
    <div class="fig-low"><p class="fig-hint" aria-live="polite"></p><div class="fig-starters" hidden></div><nav class="fig-tools" aria-label="Tools"><div class="fig-draw"></div><div class="fig-bar"></div></nav></div>
    <input class="fig-file" type="file" accept="image/*" hidden aria-label="Picture">
    <section class="fig-pop fig-reads"><h3>What the grader reads</h3><ol></ol><label class="fig-exact"><input type="checkbox" data-f="exact"><span>The grader gets the exact numbers</span></label><label class="fi-row"><span>Title</span><input data-f="title" placeholder="for example Forces on the block"></label></section>
    <section class="fig-pop fig-parts" aria-label="All parts"><div class="fig-seek"><input class="fig-find" type="search" placeholder="Find a part" aria-label="Find a part" autocomplete="off" spellcheck="false"><button type="button" class="fig-bare" data-fig="partsoff" aria-label="Close">${icon('<path d="m4.5 4.5 7 7m0-7-7 7"/>')}</button></div><div class="fig-all"></div></section>
    <section class="fig-pop fig-saved" aria-label="Template saved"><p class="fs-said" role="status"></p><label class="fi-row fi-col"><span>Name</span><input class="fs-name" maxlength="${Templates.MAX_NAME}" autocomplete="off" spellcheck="false"></label><div class="fs-acts"><button type="button" class="btn small primary" data-fig="named">Done</button><button type="button" class="fi-word" data-fig="over" hidden></button></div></section>
    <section class="fig-pop fig-parts fig-temps" aria-label="All templates"><div class="fig-seek"><h3>All templates</h3><button type="button" class="fig-bare" data-fig="tempsoff" aria-label="Close">${icon('<path d="m4.5 4.5 7 7m0-7-7 7"/>')}</button></div><div class="ft-all"></div></section>
    <section class="fig-pop fig-keys"><h3>Keys</h3><dl>${KEYS.map(([k, what]) => `<dt translate="no">${k.split(' ').map((x) => (x === '–' ? x : `<kbd>${x}</kbd>`)).join('')}</dt><dd>${what}</dd>`).join('')}</dl></section>
    </div>`
  document.body.appendChild(root)
  document.documentElement.classList.add('fig-open')
  const release = holdFull(root)
  const $ = (s) => root.querySelector(s)
  const canvas = $('.fig-canvas')
  const hint = $('.fig-hint')

  // ---- the tool bar: the subject's own tools, grouped
  const allKeys = stored(PREF.keys) === '1'
  const nameOf = (t) => SETS[set].names[t] || toolOf(t)[2]
  const keyOf = (t) => toolOf(t)[1].toUpperCase() || (allKeys && toolOf(t)[3] ? '⇧' + toolOf(t)[3].toUpperCase() : '')
  const inSet = (t) => FREE.includes(t) || Object.values(SETS[set].groups).some((g) => g.includes(t))
  const groupOf = (t) => Object.entries(SETS[set].groups).find(([, ids]) => ids.includes(t))?.[0] || Object.entries(Tools.ALL).find(([, ids]) => ids.includes(t))?.[0]
  // the folded group on the shelf ('' for none): the one of what is drawn, else the one that was left open
  const usualShelf = () => {
    const { folded } = SETS[set]
    const drawn = fig.items.map((it) => groupOf(it.t === 'comp' || it.t === 'part' ? it.kind : it.t)).find((g) => folded.includes(g))
    const left = stored(PREF.open)
    return drawn || (folded.includes(left) ? left : '')
  }
  let shelf = usualShelf()
  const setShelf = (g) => {
    const more = g && !SETS[set].folded.includes(g)
    if (g === shelf || (more && (SETS[set].groups[g] ? SETS[set].groups[g].includes(tool) : !Tools.ALL[g]))) return
    shelf = g
    toolBar()
  }
  const pictureFor = (id) => (ICONS[id] ? icon(ICONS[id]) : onPaper(Tools.picture(id) || ''))
  // what stands on the shelf: a folded group as it is in the dock, any other whole, and always the tool in hand
  const onShelf = (g) => {
    const list = SETS[set].folded.includes(g) ? SETS[set].groups[g] : Tools.ALL[g]
    return list.includes(tool) || tool === 'select' || !Tools.ALL[g].includes(tool) ? list : [...list, tool]
  }
  // both faces are there, so nothing changes its width when Ctrl rolls the button over
  const second = (id) => (SECOND[id] ? `<span class="tn-2" aria-hidden="true">${SECOND[id][2] ? icon(SECOND[id][2]) : pictureFor(SECOND[id][0])}<span class="tn">${SECOND[id][1]}</span></span>` : '')
  const toolButton = (id) => `<button type="button" class="fig-tool${SECOND[id] ? ' fig-two' : ''}" data-tool="${id}" aria-pressed="${id === tool}">${pictureFor(id)}<span class="tn">${esc(nameOf(id))}</span>${second(id)}${keyOf(id) ? `<kbd>${esc(keyOf(id))}</kbd>` : ''}</button>`
  function toolBar() {
    const at = document.activeElement // drawn again below: the keys go on to the drawing
    const held = at && root.contains(at) && at.closest('.fig-bar, .fig-starters') && (at.dataset.group ? `[data-group="${at.dataset.group}"]` : '.fig-canvas')
    const slid = [...root.querySelectorAll('.fig-row')].map((x) => x.scrollLeft) // on a phone the rows are wider than the window
    const { groups, folded } = SETS[set]
    const tools = (...lists) => lists.map((ids) => ids.map(toolButton).join('')).join('<i></i>')
    const small = (id, name, d) => `<button type="button" class="fig-bare" data-fig="${id}" aria-label="${name}">${icon(d)}</button>`
    $('.fig-bar').innerHTML = `${shelf ? `<div class="fig-row fig-shelf" role="group" aria-label="${esc(shelf)}">${tools(onShelf(shelf))}<i></i>${folded.includes(shelf) ? `<button type="button" class="fi-word" data-parts="${esc(shelf)}"><span>More parts</span></button>` : ''}${small('shelfoff', 'Put this row away', '<path d="m4.5 4.5 7 7m0-7-7 7"/>')}</div>` : ''}<div class="fig-row">${tools(EVERYDAY.slice(0, 2), EVERYDAY.slice(2, 4), EVERYDAY.slice(4), FREE)}<i></i><button type="button" class="fig-tool" data-parts="" aria-expanded="false">${icon('<rect x="2.5" y="2.5" width="4.4" height="4.4" rx="1"/><circle cx="11.3" cy="4.7" r="2.2"/><path d="m4.7 9.2 2.4 4.3H2.3zM9.2 11.4h4.4M11.4 9.2v4.4"/>')}<span class="tn">All parts</span><kbd>/</kbd></button><span class="fig-zoom"><i></i>${small('out', 'Zoom out', '<path d="M3.5 8h9"/>')}${small('in', 'Zoom in', '<path d="M8 3.5v9M3.5 8h9"/>')}${small('fitview', 'Show the whole figure', '<path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10"/>')}</span><span class="fig-back"><i></i>${small('undo', 'Undo (Ctrl+Z)', '<path d="M5.5 3 2.5 6l3 3M2.5 6H10a3.5 3.5 0 0 1 0 7H6"/>')}${small('redo', 'Redo (Ctrl+Shift+Z)', '<path d="m10.5 3 3 3-3 3M13.5 6H6a3.5 3.5 0 0 0 0 7h4"/>')}</span></div><div class="fig-row">${tools(...Object.keys(groups).filter((g) => g !== 'Draw' && !folded.includes(g)).map((g) => groups[g]))}${folded.length ? '<i></i>' : ''}${folded.map((g) => `<button type="button" class="fig-tool" data-group="${esc(g)}" aria-expanded="${g === shelf}">${icon(ICONS[GROUP_ICON[g]])}<span class="tn">${esc(GROUP_NAME[g] || g)}</span><svg class="fold" viewBox="0 0 16 16" aria-hidden="true"><path d="m4 10 4-4 4 4"/></svg></button>`).join('')}</div>`
    slid.forEach((x, k) => x && root.querySelectorAll('.fig-row')[k] && (root.querySelectorAll('.fig-row')[k].scrollLeft = x))
    marks()
    for (const b of root.querySelectorAll('[data-set]')) b.setAttribute('aria-pressed', String(b.dataset.set === set))
    if (held) $(held)?.focus()
    starterRow()
  }
  // ---- the templates to begin with: the student's own first, then the ready-made ones (rowOf in public/templates.js)
  const ready = () => SETS[set].starters.map((id) => STARTERS.find((s) => s.id === id))
  const CROSS = '<path d="m4.5 4.5 7 7m0-7-7 7"/>'
  function starterTile(s, gone = false) {
    const id = s.own ? s.id : Templates.readyKey(s.id)
    const small = (act, name, d) => `<button type="button" class="fs-small" data-temp="${act}" data-id="${id}" aria-label="${name}">${icon(d)}</button>`
    return `<div class="fig-st${gone ? ' gone' : ''}"><button type="button" class="fig-starter" ${gone ? `data-temp="back" data-id="${id}"` : s.own ? `data-own="${id}"` : `data-starter="${s.id}"`}>${s.own ? ownPicture(s.fig) : onPaper(starterPicture(s))}<span${s.own ? ' translate="no"' : ''}>${esc(s.name)}</span></button><span class="fs-tools">${s.own && !gone ? small('name', 'Rename', '<path d="m3 13 .8-3.2 7-7 2.4 2.4-7 7zM9.3 4.3l2.4 2.4"/>') : ''}${!gone ? small('off', 'Take away', CROSS) : s.own ? small('drop', 'Delete for good', CROSS) : ''}</span></div>`
  }
  let tookAway = '' // what was taken away last, to put it back with one press
  function starterRow() {
    const box = $('.fig-starters')
    if (existing) return (box.innerHTML = '<p>Your last changes did not reach the answer.</p><button type="button" class="btn small" data-fig="last">Bring them back</button>')
    const { row, door, more, gone } = Templates.rowOf(mine.list(), set, ready())
    const back = gone.some((x) => tookAway === (x.own ? x.id : Templates.readyKey(x.id)))
    box.innerHTML = `${offer ? '<button type="button" class="btn small primary" data-fig="last">Your last drawing</button>' : ''}${back ? `<button type="button" class="btn small" data-temp="back" data-id="${tookAway}">Put it back</button>` : ''}<div class="fs-row">${row.map((s) => starterTile(s)).join('')}${door ? `<div class="fig-st"><button type="button" class="fig-starter fs-more" data-fig="temps">${icon('<rect x="2.5" y="2.5" width="4.4" height="4.4" rx="1"/><rect x="9.1" y="2.5" width="4.4" height="4.4" rx="1"/><rect x="2.5" y="9.1" width="4.4" height="4.4" rx="1"/><path d="M11.3 9.1v4.4M9.1 11.3h4.4"/>')}<span>${more ? `+${more} more` : 'All templates'}</span></button></div>` : ''}</div>`
  }
  function allTemplates() {
    const { all, gone } = Templates.rowOf(mine.list(), set, ready())
    $('.ft-all').innerHTML = `<div class="ft-grid">${all.map((s) => starterTile(s)).join('')}</div>${gone.length ? `<h3>Taken away</h3><p class="muted small">Press one to put it back.</p><div class="ft-grid">${gone.map((s) => starterTile(s, true)).join('')}</div>` : ''}`
  }
  // a template with a photo in it: the photo may still be on its way
  const fetched = new Set()
  function drawTemplates() {
    starterRow()
    if ($('.fig-temps').classList.contains('on')) allTemplates()
    const figs = Object.entries(mine.list()).filter(([id, x]) => x.fig && x.set === set && !fetched.has(id) && F.picturesOfFigure(x.fig).length)
    for (const [id, x] of figs) {
      fetched.add(id)
      picturesOf(x.fig).then((got) => got.size && root.isConnected && drawTemplates(), () => {})
    }
  }
  let named = '' // the template whose name is being written
  let madeOf = '' // the own template that this drawing began as, or was kept as last
  const savedCard = $('.fig-saved')
  const nameField = $('.fs-name')
  // the name counts when the card closes, however it closes
  function endNaming() {
    const it = named && mine.list()[named]
    const name = nameField.value.trim()
    if (it && name && name !== it.name) mine.change(named, { ...it, name })
    if (named) drawTemplates()
    named = ''
    savedCard.classList.remove('on')
  }
  function askName(id, said, over = '') {
    endNaming()
    showPop('')
    named = id
    $('.fs-said').textContent = said
    nameField.value = mine.list()[id].name
    const b = $('[data-fig="over"]')
    b.hidden = !over
    b.dataset.id = over
    b.textContent = 'Replace the earlier one'
    savedCard.classList.add('on')
    if (!matchMedia('(pointer: fine)').matches) return
    nameField.focus({ preventScroll: true })
    nameField.select()
  }
  // one press keeps the drawing; a name can be written afterwards
  function keepTemplate() {
    endTyping()
    if (op?.kind === 'poly') finishPoly()
    if (!fig.items.length) return
    const now = fig // the page may have to grow for it, but not the one that is drawn on
    fig = structuredClone(fig)
    roomForAll()
    const kept = Templates.figureOf(cropped(F.clean(fig)))
    fig = now
    if (!kept) return say('This figure is too large for a template.')
    const list = mine.list()
    const json = F.toJson(kept)
    const same = Object.entries(list).find(([, x]) => x.fig && !x.off && x.set === set && F.toJson(x.fig) === json)
    if (same) return (madeOf = same[0]), askName(same[0], 'This is a template already.')
    if (Templates.isFull(list)) return say('There is no room for more templates. Delete one for good under All templates first.')
    const id = Templates.newTemplateId()
    const word = document.documentElement.lang === 'fi' ? 'Oma malli' : 'My template'
    if (!mine.change(id, { name: fig.title || Templates.freeName(list, word), set, fig: kept, at: Date.now() })) return say('The template could not be saved in this browser.')
    const before = mine.list()[madeOf]
    askName(id, 'Saved as a template. It is first in the row of a new figure.', before && !before.off ? madeOf : '')
    madeOf = id
  }
  // the new drawing takes the place and the name of the one it was made from
  function replaceOld(old) {
    const it = mine.list()[named]
    const was = mine.list()[old]
    if (!it || !was || !mine.change(old, { ...was, fig: it.fig })) return
    mine.change(named, null)
    madeOf = old
    named = ''
    drawTemplates()
    savedCard.classList.remove('on')
    canvas.focus()
    say('The template was replaced.')
  }
  function templateAct(act, id) {
    const it = mine.list()[id]
    if (act === 'name') return it && askName(id, 'Rename the template')
    if (act === 'off') {
      mine.change(id, { ...it, off: true })
      tookAway = id
    } else if (act === 'back') {
      const { off, ...rest } = it || {}
      mine.change(id, rest.fig ? rest : null)
      tookAway = ''
    } else if (act === 'drop') {
      mine.change(id, null)
    }
    drawTemplates()
    if (!root.contains(document.activeElement)) canvas.focus()
  }
  mine.hear(() => root.isConnected && drawTemplates())
  const setSubject = (to) => {
    if (to === set) return
    set = to
    if (!SETS[subject]) store(PREF.set, set)
    if (!existing && !fig.items.length) usualUnit()
    shelf = usualShelf()
    toolBar()
    setTool(inSet(tool) ? tool : 'select')
    inspect()
  }

  const setTool = (t) => {
    if (op?.byKey) cancelOp()
    if (t === 'fit') return fitLine()
    if (t === 'picture') return $('.fig-file').click()
    if (t === 'grapher') return openGraph()
    tool = t
    op = null
    making = null
    later = false
    if (!EVERYDAY.includes(t) && !FREE.includes(t)) {
      const was = shelf
      setShelf(groupOf(t))
      if (was === shelf && shelf && !$(`.fig-tools [data-tool="${t}"]`)) toolBar() // it joins the row
    } else if (t !== 'select' && shelf && !SETS[set].folded.includes(shelf)) setShelf('')
    // the handles of something else would be in the way of the new one; what is selected can be mirrored in a line
    if (t !== 'select' && t !== 'reflect' && sels.length) pick(), inspect()
    else strip()
    canvas.classList.toggle('placing', t !== 'select')
    for (const b of root.querySelectorAll('[data-tool]')) b.setAttribute('aria-pressed', String(b.dataset.tool === t))
    showMagnet(null)
    say(TOOL_HINT[t] || '')
    draw()
  }
  const TOOL_HINT = {
    select: '',
    body: 'Click to place a body. Near an incline or a surface it sits on it.',
    arrow: 'Drag from a body (or anywhere) to draw an arrow; it snaps to 0, 30, 45, 60, 90° and the incline. Then type its label.',
    line: 'Drag to draw a line.',
    incline: 'Click to place an incline, or drag to its top.',
    wire: 'Click grid points to lay a wire; Enter or a double click ends it.',
    ray: 'Click points along the ray; Enter or a double click ends it.',
    data: 'Click inside the axes to add a measured point, or type the points on the left.',
    axes: 'Click where the origin goes, or drag to the size; set the quantities and units on the left.',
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
  TOOL_HINT.spring = 'Drag from one end to the other. A longer spring looks stretched.'
  TOOL_HINT.pulley = 'Click where the wheel goes. Lines hold on to its sides.'
  for (const k of F.SOLIDS) TOOL_HINT[k] = 'Click, or drag to the size. Name its edges on the left.'
  Object.assign(TOOL_HINT, {
    pen: 'Draw with the mouse or a pen. End where you began to close the line.',
    curve: 'Click points along the curve; Enter or a double click ends it, the first point closes it.',
    surface: 'Drag to draw a surface. Bodies sit on it.',
    oneway: 'Drag the way that is positive. The + stands at its end, the − where it begins.',
    distance: 'Drag from one end to the other, then type its label.',
    key: 'Click where the key goes. It lists the colors you use; write beside each what it means.',
    scale: 'Click where it begins. Its ends and its step are on the left; points hold on to its numbers.',
    midpoint: 'Click a line or a side, or two places.',
    perp: 'Click a line or a side, then the place it goes through.',
    para: 'Click a line or a side, then the place it goes through.',
    bisector: 'Click a line or a side, or two places.',
    anglebisector: 'Click where two lines or sides meet.',
    touching: 'Click a circle, then a place on it or outside it.',
    reflect: 'Click what to mirror, then the line.',
    twoway: 'Drag from the wire that is switched to between the two others.',
    ground: 'Drag from the wire to where the ground is.',
    levels: 'Click to place it, then type the energies on the left, with commas between them.',
  })
  // it has been read by then, and the drawing under it is seen again
  let sayTimer = 0
  const say = (t) => {
    clearTimeout(sayTimer)
    if (t) hint.textContent = t
    hint.classList.toggle('on', Boolean(t))
    if (t) sayTimer = setTimeout(() => hint.classList.remove('on'), 9000)
  }

  // ---- history
  // One press is one step. what: a run of the same thing (typing in one field, moving with the arrow keys), which is one
  // step until it pauses. A move of the view and a selection are none.
  let run = null
  let runAt = 0
  const goesOn = (what) => {
    const at = performance.now()
    const same = what && what === run && at - runAt < PAUSE
    run = what
    runAt = at
    return same
  }
  const snapshot = (what = null) => {
    if (goesOn(what)) return
    undo.push(JSON.stringify(fig))
    if (undo.length > 200) undo.shift()
    redo.length = 0
  }
  const endRun = () => (run = base = null)
  const restore = (json) => {
    fig = JSON.parse(json)
    pick(...sels.filter((id) => fig.items.some((i) => i.id === id)))
    draw()
    inspect()
  }
  // One step back or forward. Ctrl+Z comes here wherever the focus is (public/edithistory.js), also from a name field.
  function step(from, to) {
    if (making) return (making = null), drawOver()
    if (op && op.kind !== 'poly') return cancelOp()
    if (op) {
      // a line that is drawn point by point goes back a point at a time
      if (from === redo) return
      op.pts.pop()
      if (!op.pts.length) op = null
      return draw()
    }
    // words that are being written lose what was written last, not all of them
    const words = typing?.id
    const row = typing?.row
    const at = !words && document.activeElement?.closest?.('.fig-insp, .fig-draw') && document.activeElement.dataset
    const field = at && Object.entries(at).filter(([k]) => ['k', 'ang', 'list', 'i'].includes(k)).map(([k, v]) => `[data-${k}="${v}"]`).join('')
    if (words) stopTyping()
    endRun()
    const now = JSON.stringify(fig)
    while (from.at(-1) === now) from.pop()
    if (from.length) {
      const had = new Set(fig.items.map((i) => i.id))
      to.push(now)
      restore(from.pop())
      // what came back is in hand again
      const back = fig.items.map((i) => i.id).filter((id) => !had.has(id))
      if (back.length) {
        pick(...back)
        draw()
        inspect()
      }
    } else draw()
    if (words && get(words)) return typeAt(words, { on: true, row })
    const f = field && $(`.fig-dialog :is(input, textarea)${field}`)
    if (f) return f.focus()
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
    for (const d of ev.pointerType === 'touch' ? [0, 4, 8, 13, 18] : [0, 2, 4, 6, 8]) {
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
  // moved and zoomed with a transform alone: a new width would lay out every letter of the drawing again
  const showView = () => {
    const svg = canvas.querySelector('svg')
    if (svg) {
      svg.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.z})`
      // the squares go on over the whole stage
      const u = F.UNIT * view.z
      canvas.style.backgroundSize = `${u}px ${u}px`
      canvas.style.backgroundPosition = `${view.x + PAD * view.z}px ${view.y + PAD * view.z}px`
    }
    placeTyping()
  }
  const wholeView = () => {
    const [w, h] = pageSize()
    const [W, H] = [canvas.clientWidth, canvas.clientHeight]
    const dock = $('.fig-tools').offsetHeight + 30
    // between the panels: the one at the left stands beside the figure only where there is room for both
    const [left, top, low] = W > 1000 ? [334, 66, Math.max(190, dock)] : [16, W > 760 ? 66 : 70 + H * 0.3, Math.max(180, dock)]
    view.z = Math.max(0.2, Math.min(ZOOM.start, (W - left - 16) / w, (H - top - low) / h))
    view.x = Math.max(left, (W - w * view.z) / 2)
    view.y = top + (H - top - low - h * view.z) / 2
    view.mine = false
  }
  // zoom about a place on the stage (its middle when none is given)
  const zoomBy = (k, ev = null) => {
    const r = canvas.getBoundingClientRect()
    const [cx, cy] = ev ? [ev.clientX - r.left, ev.clientY - r.top] : [r.width / 2, r.height / 2]
    const z = Math.max(ZOOM.min, Math.min(ZOOM.max, view.z * k))
    pan(cx - ((cx - view.x) / view.z) * z - view.x, cy - ((cy - view.y) / view.z) * z - view.y, z)
    drawOver() // the handles keep their size on the screen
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
      if (!F.holdsArrow(i)) continue
      const d = Math.hypot(i.x - p[0], i.y - p[1]) - (i.t === 'point' ? 0 : Math.min(i.w, i.h) / 2)
      if (d < bd) (bd = d), (best = i)
    }
    return best
  }

  // ---- drawing
  // the key of the colors has a row for every look in the figure (public/figurekey.js)
  const followKeys = () => {
    const keys = fig.items.filter((i) => i.t === 'key')
    if (!keys.length) return
    const used = F.looksOf(fig)
    const busy = Boolean(typing || document.activeElement?.dataset?.list === 'rows')
    for (const it of keys) it.rows = Key.follow(it, used, busy)
  }
  // What is joined goes along with what was changed since the figure stood still. While something is dragged all of it
  // is worked out from there (stood), so the way the hand takes leaves no trace.
  let stood = new Map()
  const standStill = () => (stood = new Map(fig.ties ? fig.items.map((i) => [i.id, structuredClone(i)]) : []))
  function together() {
    const moving = op?.moved && op.kind !== 'poly'
    if (moving && op.kind === 'rub') return
    const came = Ties.follow(fig, stood)
    if (moving) return void (op.came = came)
    Ties.prune(fig)
    standStill()
  }
  function draw() {
    together()
    followKeys()
    // an empty figure is still a page with its grid (render draws "No figure" for one, at another size)
    const empty = !fig.items.length
    let svg = F.render(empty ? { ...fig, items: [{ t: 'point', id: 'none', x: 0, y: 0 }] } : fig, { ids: true, transparent: true, pictures: picturesHere(fig) })
    if (empty) svg = svg.replace(/<g data-id="none">.*?<\/g>/, '')
    // on a picture the ink stays dark, so its paper stays light
    lit = F.picturesOfFigure(fig).length > 0
    canvas.classList.toggle('on-light', lit)
    show(lit ? svg : onPaper(svg))
    drawOver()
    showView()
    if (!op?.moved) readOut() // in words again when the hand lets go
    if (changed() && !typing) {
      if (existing) offer = null
      if (!op?.moved) {
        clearTimeout(draftTimer)
        draftTimer = setTimeout(flushDraft, 300)
      }
    }
    // (they make room as soon as a tool is taken: the drawing begins where they stand)
    $('.fig-starters').hidden = existing ? !offer : fig.items.length > 0 || tool !== 'select'
    $('.fig-keep').hidden = !fig.items.length
    marks()
  }
  // Only the parts that changed are put in place: laying out every label again at each step of a drag drops frames.
  function show(svg) {
    const box = document.createElement('template')
    box.innerHTML = svg
    const fresh = box.content.firstElementChild
    for (const id of sels) fresh.querySelector(`[data-id="${CSS.escape(id)}"]`)?.classList.add('sel')
    if (typing && !typing.input.classList.contains('tex')) fresh.querySelector(`[data-id="${CSS.escape(typing.id)}"]${typing.row == null ? '' : ` [data-row="${typing.row}"] .kw`}`)?.classList.add('typing')
    const old = canvas.querySelector('svg')
    if (!old) return canvas.append(fresh)
    for (const { name, value } of fresh.attributes) if (old.getAttribute(name) !== value) old.setAttribute(name, value)
    const next = [...fresh.childNodes]
    const was = [...old.childNodes].filter((x) => !x.classList?.contains('fig-over'))
    next.forEach((x, k) => {
      if (!was[k]) old.insertBefore(x, old.querySelector('.fig-over'))
      else if (!was[k].isEqualNode(x)) was[k].replaceWith(x)
    })
    was.slice(next.length).forEach((x) => x.remove())
  }
  // the selection, the handles and what is being drawn, on top
  function drawOver() {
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
    // where it is joined
    if (it && !['poly', 'box'].includes(op?.kind)) for (const [x, y] of Ties.jointsOf(fig, it.id)) over += `<circle class="fig-tie" cx="${X(x)}" cy="${Y(y)}" r="${2.6 * px}"/>`
    if (op?.kind === 'box' && op.to) {
      const [[ax, ay], [bx, by]] = [op.p, op.to]
      over += `<rect class="fig-box" x="${X(Math.min(ax, bx))}" y="${Y(Math.max(ay, by))}" width="${Math.abs(bx - ax) * F.UNIT}" height="${Math.abs(by - ay) * F.UNIT}"/>`
    }
    if (op?.note) over += `<text class="fig-note" x="${X(op.at[0]) + 16 * px}" y="${Y(op.at[1]) - 14 * px}" font-size="${12.5 * px}" stroke-width="${4 * px}">${esc(op.note)}</text>`
    if (op?.kind === 'poly' && op.pts.length) {
      const ends = [...op.pts, op.hover || op.pts.at(-1)]
      const pts = op.t === 'curve' ? F.along(ends) : ends
      over += `<path class="fig-ghost" d="${pts.map((p, k) => `${k ? 'L' : 'M'}${X(p[0])} ${Y(p[1])}`).join('')}"/>`
      if (op.t === 'polygon' || op.t === 'curve') over += `<circle class="fig-cross" cx="${X(pts[0][0])}" cy="${Y(pts[0][1])}" r="${4 * px}"/>`
    }
    if (op?.kind === 'free') over += `<path class="fig-ghost" d="${op.pts.map((p, k) => `${k ? 'L' : 'M'}${r2(X(p[0]))} ${r2(Y(p[1]))}`).join('')}"/>`
    if (rubAt) over += `<circle class="fig-rub" cx="${X(rubAt[0])}" cy="${Y(rubAt[1])}" r="${RUB * px}"/>`
    if (op?.kind === 'ink' || op?.kind === 'free') over += `<path class="fig-ink" stroke="${lit ? F.INK_COLORS[pen.c || 0] : onPaper(`="${F.INK_COLORS[pen.c || 0]}"`).slice(2, -1)}" d="${(op.kind === 'free' ? cornersOf(op.pts) : op.pts).map((p, k) => `${k ? 'L' : 'M'}${r2(X(p[0]))} ${r2(Y(p[1]))}`).join('')}"/>`
    if (making) {
      const { show, at } = making
      if (show?.circle) over += `<circle class="fig-held" cx="${X(show.circle.x)}" cy="${Y(show.circle.y)}" r="${show.circle.r * F.UNIT}"/>`
      else if (show) over += `<path class="fig-held" d="M${X(show.a[0])} ${Y(show.a[1])}L${X(show.b[0])} ${Y(show.b[1])}"/>`
      if (at) over += `<circle class="fig-cross" cx="${X(at[0])}" cy="${Y(at[1])}" r="${4 * px}"/>`
    }
    if (op?.kind === 'hover' && op.p) over += `<circle class="fig-cross" cx="${X(op.p[0])}" cy="${Y(op.p[1])}" r="3"/>`
    if (op?.magnet) over += magnetSvg(op.magnet)
    shown = ''
    const svg = canvas.querySelector('svg')
    if (!svg) return
    let g = svg.querySelector('.fig-over')
    if (!g) svg.append((g = document.createElementNS('http://www.w3.org/2000/svg', 'g')))
    g.setAttribute('class', 'fig-over')
    g.innerHTML = over
  }
  // a ring that opens once round what is selected
  function ringOnce() {
    const b = groupBox()
    const g = canvas.querySelector('.fig-over')
    if (!b || !g || still()) return
    const [pad, px] = [7 / view.z, 1 / view.z]
    g.insertAdjacentHTML('beforeend', `<rect class="fig-ring" x="${PAD + b[0] * F.UNIT - pad}" y="${PAD + (fig.h - b[3]) * F.UNIT - pad}" width="${(b[2] - b[0]) * F.UNIT + 2 * pad}" height="${(b[3] - b[1]) * F.UNIT + 2 * pad}" rx="${6 * px}" stroke-width="${2 * px}"/>`)
    const ring = g.lastElementChild
    ring.addEventListener('animationend', () => ring.remove())
  }
  // which buttons can be pressed, and which are
  function marks() {
    const set1 = (b, k, v) => b && b[k] !== v && (b[k] = v)
    set1($('[data-fig="undo"]'), 'disabled', !undo.length && op?.kind !== 'poly')
    set1($('[data-fig="redo"]'), 'disabled', !redo.length)
    $('.fig-unit').hidden = set !== 'maths' && !fig.rad && stored(PREF.physicsRad) !== '1'
    for (const b of root.querySelectorAll('[data-rad]')) b.setAttribute('aria-pressed', String(Boolean(fig.rad) === (b.dataset.rad === '1')))
    const now = lookNow()
    for (const b of root.querySelectorAll('.fig-draw [data-look]')) {
      const k = LOOK_KEYS[b.dataset.look]
      b.setAttribute('aria-pressed', String(k ? Boolean(now[k]) : (now.c || 0) === Number(b.dataset.look) - 1))
    }
  }
  // the place that holds a new end or corner: a ring, a square for a middle
  const magnetSvg = (m) => {
    const [x, y] = [PAD + m.at[0] * F.UNIT, PAD + (fig.h - m.at[1]) * F.UNIT]
    const r = (m.kind === 'middle' ? 5 : 7) / view.z
    return m.kind === 'middle' ? `<rect class="fig-magnet" x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}"/>` : `<circle class="fig-magnet" cx="${x}" cy="${y}" r="${r}"/>`
  }
  let shown = ''
  // while a tool that draws from point to point is over such a place, before it is pressed
  function showMagnet(m) {
    const now = m ? magnetSvg(m) : ''
    if (now === shown) return
    shown = now
    canvas.querySelector('.fig-magnet')?.remove()
    if (now) canvas.querySelector('.fig-over')?.insertAdjacentHTML('beforeend', now)
  }
  const holds = (t) => ['surface', 'distance', 'oneway', 'curve', 'ring', 'midpoint', 'bisector', 'perp', 'para', 'touching', 'line', 'spring', 'mirror', 'interface', 'polygon', 'ray', 'point', 'circle', 'arc'].includes(t)
  // (the figure itself is there for the browser tests, which look at its numbers)
  const readOut = () => ($('.fig-reads ol').innerHTML = seen(fig).map((l) => `<li>${esc(l)}</li>`).join('') || '<li class="muted">Nothing drawn yet.</li>', $('[data-f="exact"]').checked = Boolean(fig.exact), $('.fig-reads').figure = fig)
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
  const TURNS = [['left', 'Turn left', ']', '<path d="M4 3v3.5h3.5M4.3 6.3a5 5 0 1 1-.9 3.7"/>'], ['rightturn', 'Turn right', '[', '<path d="M12 3v3.5H8.5M11.7 6.3a5 5 0 1 0 .9 3.7"/>'], ['flip', 'Mirror it', 'M', '<path d="M8 2v12" stroke-dasharray="1.8 1.6"/><path d="M6 4.5v7H1.8zM10 4.5v7h4.2z"/>'], ['flipdown', 'Upside down', '⇧M', '<path d="M2 8h12" stroke-dasharray="1.8 1.6"/><path d="M4.5 6h7V1.8zM4.5 10h7v4.2z"/>']]
  const COPY = ['copies', 'Duplicate', 'Ctrl D', '<rect x="5.5" y="5.5" width="8" height="8" rx="1.4"/><path d="M10.5 3.4V3a.9.9 0 0 0-.9-.9H3.4a1.3 1.3 0 0 0-1.3 1.3v6.2a.9.9 0 0 0 .9.9h.4"/>']
  const actions = (turns = true, mirrors = true) => `<div class="fi-acts">${[...(turns ? TURNS.slice(0, mirrors ? 4 : 2) : []), COPY].map(([id, name, key, d]) => `<button type="button" class="fi-word" data-fig="${id}">${icon(d)}<span>${name}</span><kbd>${key}</kbd></button>`).join('')}</div>`
  // the end of a line that stays when the line is turned or its length is typed; the other one comes off what holds it
  function staysAt(it, usual) {
    const stays = Ties.heldEnd(fig, it) || usual
    if (stays) Ties.pullOff(fig, it.id, stays === 'p1' ? 'p2' : 'p1')
    return stays
  }
  // again: the key is held down, which stays one step
  function turnBy(way, again = false) {
    const it = sel ? get(sel) : null
    const before = JSON.stringify(fig)
    if (it) {
      const held = Shape.riders(fig, it.id)
      if (!Shape.turn(fig, it, way, staysAt(it, ''))) return say(it.lock ? 'This angle is locked: the padlock on the left lets it go.' : 'This one always stands upright.')
      Shape.reseat(fig, it.id, held)
    } else {
      const items = Shape.together(fig, sels).map(get)
      if (!items.length) return
      const step = items.some((i) => i.t === 'comp' || i.t === 'wire') ? 90 : 15
      Shape.spin(items, way * step, Shape.pivotOf(items))
    }
    fig = F.clean(fig) || fig
    commit(before, again)
    draw()
    inspect()
    if (it?.t === 'arrow') say(`${it.label || 'Arrow'}: ${F.angText(it.dir, fig.rad)}`)
  }
  function mirror(down) {
    if (!sels.length) return say('Select what to mirror first.')
    const before = JSON.stringify(fig)
    Shape.flip(Shape.together(fig, sels, true).map(get), down, fig.ties)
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
    if (sels.length) return draw(), inspect()
    strip()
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
      const tex = trimTex(mf.latex())
      field.value = words ? `${left}${tex && `$${tex}$`}${right}` : tex
      field.dispatchEvent(new Event('input', { bubbles: true }))
    }
    let ready = false
    const mf = MQ.MathField(host, {
      spaceBehavesLikeTab: false,
      sumStartsWithNEquals: false,
      autoCommands: 'pi sqrt sum int infty',
      handlers: { edit: () => ready && write(), enter: () => end(true), deleteOutOf: () => !trimTex(mf.latex()) && end() },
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
      if (formula?.box === box) formula = null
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
  const takesFormula = (f) => f.matches?.('.fig-type, .fig-draw input, .fig-insp input[data-list]')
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
  // fresh: it was placed just now, and its first words belong to that step. on: undo came back to it.
  // row: of the key of the colors, where Enter goes on to the next one
  function typeAt(id, { fresh = false, on = false, row = null } = {}) {
    endTyping()
    const it = get(id)
    if (it?.t !== 'text' && !(row !== null && it?.rows?.[row])) return
    const input = document.createElement('input')
    input.className = `fig-type${it.m ? ' m' : ''}`
    input.setAttribute('aria-label', it.rows ? 'What it means' : it.m ? 'Label' : 'Text')
    input.maxLength = it.rows ? 80 : F.MAX_TEXT
    input.value = it.rows ? it.rows[row].s || '' : it.text === NOTHING ? '' : it.text
    typing = { id, input, row, fresh, depth: undo.length }
    let first = fresh
    input.oninput = () => {
      if (first) goesOn('words')
      else snapshot('words')
      first = false
      if (row !== null) get(id).rows[row].s = input.value
      else get(id).text = input.value || NOTHING
      const f = $(row !== null ? `.fig-insp [data-list="rows"][data-i="${row}"]` : '.fig-draw [data-k="text"]')
      if (f) f.value = input.value
      placeTyping()
      draw()
    }
    input.onblur = () => formula?.field !== input && endTyping()
    input.onkeydown = (e) => {
      if (!['Enter', 'Tab'].includes(e.key) || e.ctrlKey || e.metaKey) return
      e.preventDefault()
      e.stopPropagation()
      const to = row !== null && row + (e.shiftKey ? -1 : 1)
      if (row !== null && get(id).rows[to]) return typeAt(id, { row: to })
      canvas.focus()
    }
    $('.fig-stage').append(input)
    draw()
    input.focus()
    quiet(true)
    if (on) input.setSelectionRange(input.value.length, input.value.length)
    else input.select()
    // a label that is a formula opens as one
    if (it.m && F.isTex(input.value)) openFormula(input, { latex: input.value.replace(/^\$|\$$/g, '') })
  }
  function placeTyping() {
    const own = typing && get(typing.id)
    if (!own) return
    const it = typing.row === null ? own : { ...Key.wordsAt(own, typing.row), s: 14 }
    const k = view.z
    const open = formula?.field === typing.input
    const input = open ? formula.box : typing.input
    const tex = !open && typing.row === null && (F.isTex(input.value) || (it.m && input.value.includes('_')))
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
  // the field goes, and what is written stays as it is
  function stopTyping() {
    const { input } = typing
    typing = null
    quiet(false)
    if (formula?.field === input) {
      formula.box.remove()
      formula = null
    }
    input.remove()
  }
  function endTyping() {
    if (!typing) return
    const { id, fresh, depth } = typing
    stopTyping()
    endRun()
    const it = get(id)
    if (it?.t === 'text' && !it.text.replace(NOTHING, '').trim()) {
      // nothing was typed: nothing is left, also not a step to undo
      if (fresh) undo.length = Math.min(undo.length, depth - 1)
      fig.items = fig.items.filter((i) => i !== it)
      pick()
    }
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
    graph: [['w', 'Width', 'num']],
    picture: [['w', 'Width', 'num'], ['rot', 'Tilt (°)', 'ang'], ['o', 'Faded', { 0: 'No', 0.6: 'A little', 0.3: 'Much' }]],
    body: [['label', 'Label', 'text'], ['w', 'Width', 'num'], ['h', 'Height', 'num'], ['rot', 'Tilt (°)', 'ang']],
    point: [['label', 'Label', 'text'], ['x', 'x', 'num'], ['y', 'y', 'num'], ['open', 'Open ring', 'bool']],
    arrow: [['label', 'Label', 'text'], ['dir', 'Direction (°)', 'ang'], ['len', 'Length', 'num'], ['kind', 'Kind', ['force', 'velocity', 'acceleration', 'vector', 'other']], ['parts', 'Components', { 0: 'None', 3: 'x and y', 2: 'Incline' }]],
    oneway: [['label', 'Label', 'text'], ['long', 'Length', 'num'], ['way', 'Positive direction (°)', 'ang']],
    line: [['label', 'Label', 'text'], ['long', 'Length', 'num'], ['way', 'Direction (°)', 'ang'], ['ends', 'Arrowheads', { 0: 'None', 1: 'One end', 2: 'Both ends' }], ['ticks', 'Marks of equal length', { 0: '0', 1: '1', 2: '2', 3: '3' }], ['surface', 'Surface (hatched)', 'bool'], ['dim', 'Distance', 'bool']],
    incline: [['angle', 'Angle (°)', 'ang'], ['len', 'Base length', 'num'], ['left', 'Rises to the left', 'bool'], ['label', 'Angle label', 'text'], ['plain', 'Only the triangle', 'bool']],
    angle: [['label', 'Label', 'text'], ['a1', 'From (°)', 'ang'], ['a2', 'To (°)', 'ang'], ['r', 'Radius', 'num']],
    circle: [['label', 'Label', 'text'], ['r', 'Radius', 'num']],
    arc: [['label', 'Label', 'text'], ['r', 'Radius', 'num'], ['a1', 'From (°)', 'ang'], ['a2', 'To (°)', 'ang'], ['ends', 'Turning direction', { 0: 'None', 1: 'Counterclockwise', 2: 'Clockwise' }], ['pie', 'Sector', 'bool']],
    text: [['text', 'Text', 'text']],
    pen: [['label', 'Label', 'text'], ['ends', 'Arrowheads', { 0: 'None', 1: 'One end', 2: 'Both ends' }], ['close', 'Closed', 'bool']],
    scale: [['label', 'Label', 'text'], ['min', 'From', 'num'], ['max', 'To', 'num'], ['step', 'Step', 'num'], ['w', 'Width', 'num']],
    poly: [],
    axes: [['xl', 'Horizontal quantity', 'text'], ['xu', 'its unit', 'text'], ['yl', 'Vertical quantity', 'text'], ['yu', 'its unit', 'text'], ['xmin', 'x from', 'num'], ['xmax', 'x to', 'num'], ['ymin', 'y from', 'num'], ['ymax', 'y to', 'num'], ['w', 'Width', 'num'], ['h', 'Height', 'num']],
    comp: [['label', 'Label', 'text'], ['kind', 'Component', F.COMPONENTS], ['open', 'Open (switch)', 'bool'], ['open', 'Other contact', 'bool']],
    mirror: [['label', 'Label', 'text']],
    interface: [['n1', 'Medium above', 'text'], ['n2', 'Medium below', 'text'], ['label', 'Label', 'text']],
    lens: [['label', 'Label', 'text'], ['kind', 'Kind', ['convex', 'concave']], ['f', 'Focal length', 'num'], ['h', 'Height', 'num']],
    wave: [['label', 'Label', 'text'], ['amp', 'Amplitude', 'num'], ['lambda', 'Wavelength', 'num'], ['len', 'Length', 'num']],
    ray: [['label', 'Label', 'text']],
    spring: [['label', 'Label', 'text'], ['long', 'Length', 'num'], ['way', 'Direction (°)', 'ang']],
    pulley: [['label', 'Label', 'text'], ['r', 'Radius', 'num']],
    solid: [['la', 'Base', 'text'], ['lb', 'Depth', 'text'], ['lh', 'Height', 'text'], ['label', 'Label', 'text']],
    wire: [],
    data: [],
    fit: [['show', 'Write the slope', 'bool']],
  }
  // a ready-made part has its own: how many, which values, which way
  const fieldsOf = (it) => {
    if (it.t === 'comp') return FIELDS.comp.filter(([k, name]) => k !== 'open' || (it.kind === 'switch' ? name === 'Open (switch)' : it.kind === 'twoway' && name === 'Other contact'))
    if (it.plus) return FIELDS.oneway
    if (it.t !== 'part') return FIELDS[it.t] || []
    const p = PARTS[it.kind]
    if (it.kind === 'three') return [['na', 'First name', 'name'], ['nb', 'Second name', 'name'], ['nc', 'Third name', 'name'], ['rc', 'Third direction', { 0: 'Out of the page', 1: 'Into the page' }], ['rot', 'Tilt (°)', 'ang'], ['w', 'Size', 'num']]
    const list = p.v?.[2]
    return [['label', 'Label', 'text'], ...(p.n ? [['n', p.n[3], 'num']] : []), ...(p.v ? [['v', p.v[1], list || 'text']] : []), ...(p.u ? [['u', p.u[1], 'text']] : p.names ? [['u', p.names[1], 'text']] : []), ['rot', 'Tilt (°)', 'ang'], ['w', p.keep ? 'Size' : 'Width', 'num'], ...(p.keep ? [] : [['h', 'Height', 'num']])]
  }
  const HINTS = { label: (it) => ({ incline: 'α', angle: 'α', arrow: 'F_μ', spring: 'k', pulley: 'M' })[it.t] || (it.plus ? 'x' : ''), la: (it) => (['box', 'pyramid', 'prism'].includes(it.kind) ? 'a' : 'r'), lb: 'b', lh: 'h', na: 'v', nb: 'B', nc: 'F', step: (it) => F.niceStep((it.max - it.min) / 2) }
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
  // the rows of the key: a color, what it means, and out with it. The color of one that was added by hand can be changed
  const keyRows = (it) => it.rows.map((r, k) => {
    const line = icon(`<path d="M2 8h${r.l ? 12 : 9}" stroke-width="1.8"${r.d ? ' stroke-dasharray="2.6 1.7"' : ''}/>${r.l ? '' : '<path d="M14.5 8 10 5.6v4.8z" fill="currentColor" stroke="none"/>'}`)
    const ink = `style="--c: ${F.INK_COLORS[r.c]}; --c-night: ${NIGHT[F.INK_COLORS[r.c]]}"`
    return `<div class="fi-key">${r.own ? `<button type="button" class="fk-line" data-keylook="${k}" aria-label="Another color" ${ink}>${line}</button>` : `<span class="fk-line" ${ink}>${line}</span>`}<input data-list="rows" data-i="${k}" maxlength="80" value="${esc(r.s || '')}" placeholder="What it means" aria-label="What it means"><button type="button" class="fig-bare" data-keyout="${k}" aria-label="Take this color out">${icon('<path d="m4.5 4.5 7 7m0-7-7 7"/>')}</button></div>`
  }).join('') + '<div class="fi-quick"><button type="button" class="btn small" data-fig="keyadd">Add a color</button></div><p class="muted small">New colors in the figure come in by themselves.</p>'
  function changeKey(to) {
    snapshot()
    to(get(sel))
    draw()
    inspect()
  }
  // The panel while something is pulled: its numbers go along with the hand. Only what differs is written, so the rows
  // and the field that has the keys stay.
  function followPanel() {
    const it = sel && sels.length === 1 && get(sel)
    const box = $('.fig-insp')
    if (!it || box.contains(formula?.box)) return
    const next = document.createElement('template')
    next.innerHTML = panelHtml(it)
    if (!alike(box, next.content)) strip(), fillInspector()
  }
  function alike(a, b) {
    if (a.childNodes.length !== b.childNodes.length) return false
    for (let i = 0; i < a.childNodes.length; i++) {
      const [x, y] = [a.childNodes[i], b.childNodes[i]]
      if (x.nodeName !== y.nodeName) return false
      if (x.nodeType === 3) {
        if (x.data !== y.data) x.data = y.data
        continue
      }
      for (const k of ['value', 'placeholder', 'aria-pressed']) if (y.hasAttribute?.(k) && x.getAttribute(k) !== y.getAttribute(k)) {
        x.setAttribute(k, y.getAttribute(k))
        if (k === 'value' && x !== document.activeElement) x.value = y.getAttribute(k)
      }
      if (!alike(x, y)) return false
    }
    return true
  }
  function inspect(focusLabel = false) {
    strip()
    fillInspector(focusLabel)
    // the button that was pressed is gone with the old rows: the keys belong to the drawing again
    if (document.activeElement === document.body) canvas.focus()
  }
  const titleOf = (it) => {
    const name = it.t === 'comp' || it.t === 'part' ? toolOf(it.kind)[2] : it.t === 'line' && it.plus ? 'Positive direction' : it.t === 'line' && it.dim ? 'Distance' : it.t === 'line' && it.surface ? 'Surface' : it.t === 'arc' && it.pie ? 'Sector' : it.t === 'pen' && it.bent ? 'Broken line' : it.t === 'pen' && !it.hand ? 'Curve' : it.t === 'poly' ? (it.reg ? (it.rect ? 'Square' : 'Regular polygon') : it.rect ? 'Rectangle' : it.pts.length === 3 ? 'Triangle' : 'Polygon') : it.t === 'text' && it.m ? 'Label' : it.t === 'solid' ? nameOf(it.kind) : it.t === 'stat' ? 'Statistics' : toolOf(it.t) ? nameOf(it.t) : it.t
    return name[0].toUpperCase() + name.slice(1)
  }
  // ---- over the tools: what is selected, or what the tool in hand draws next. Its name, its label, its look, and what
  // it can be, as words
  // is the name of this arrow a vector's? One without a name goes by what was chosen last, a vector at first
  const isVector = (it) => (it.label ? Boolean(it.vec) || F.hasOver(it.label) : stored(PREF.names) !== 'scalar')
  // what the field shows of it: the letters alone, also when \overline was typed by hand
  const nameIn = (it) => (/^\\(?:overline|bar)\{/.test(it.label) ? F.withoutOver(it.label) : it.label)
  function setVector(on) {
    store(PREF.names, on ? 'vector' : 'scalar')
    for (const b of root.querySelectorAll('[data-vec]')) b.setAttribute('aria-pressed', String((b.dataset.vec === '1') === on))
    const it = get(sel)
    if (!it?.label || isVector(it) === on) return
    snapshot()
    it.label = F.withoutOver(it.label)
    if (on) it.vec = true
    else delete it.vec
    const f = $('.fig-draw [data-k="label"]')
    if (f && f.value !== it.label && formula?.field !== f) f.value = it.label
    draw()
  }
  function strip() {
    const box = $('.fig-draw')
    if (box.contains(formula?.box)) formula = null
    const it = sel ? get(sel) : null
    if (!sels.length && tool === 'select') return void (box.innerHTML = '')
    const all = sels.map(get)
    const can = (k) => !all.length || all.some((x) => F.canLook(x, k))
    const colors = can('c') ? COLOR_TITLES.map((c, k) => `<button type="button" class="swatch" data-look="${k + 1}" aria-label="${c} (${k + 1})" style="--c: ${F.INK_COLORS[k]}; --c-night: ${NIGHT[F.INK_COLORS[k]]}"></button>`).join('') : ''
    const looks = Object.entries(LOOK_KEYS).filter(([, k]) => can(k)).map(([key, k]) => `<button type="button" class="fi-word" data-look="${key}">${icon(LOOK_ICONS[k])}<span>${LOOK_NAMES[k]}</span></button>`).join('')
    const fields = it ? fieldsOf(it) : []
    const words = fields.find(([k]) => k === 'label' || k === 'text')
    const field = words ? `<input class="fig-words" data-k="${words[0]}" aria-label="${words[1]}" value="${esc(String((it.t === 'arrow' ? nameIn(it) : it[words[0]]) ?? '').replace(NOTHING, ''))}" placeholder="${esc(HINTS.label(it) || (words[0] === 'text' ? 'text' : 'label'))}">` : fields.filter((f) => f[2] === 'name').map(([k, name]) => `<input class="fig-words short" data-k="${k}" aria-label="${name}" value="${esc(it[k] || '')}" placeholder="${HINTS[k]}">`).join('')
    const names = it?.t === 'arrow' ? `<span class="fig-seg fig-vec" role="group" aria-label="The name is">${[[1, 'Vector'], [0, 'Scalar']].map(([v, name]) => `<button type="button" data-vec="${v}" aria-pressed="${isVector(it) === Boolean(v)}">${name}</button>`).join('')}</span>` : ''
    const own = fields.filter(([, , type]) => type === 'bool').map(([k, name]) => `<button type="button" class="fi-word" data-tog="${k}" aria-pressed="${Boolean(it[k])}">${name}</button>`).join('')
    const arrows = all.filter((x) => x?.t === 'arrow')
    const comps = arrows.length ? `<button type="button" class="fi-word" data-fig="comps" aria-pressed="${arrows.every((x) => x.parts)}">${icon('<path d="M3 13 12 4M8.6 3.6h3.8v3.8"/><path d="M3 13h9M3 13V4" stroke-dasharray="2 1.7"/>')}<span>Components</span></button>` : ''
    const free = it?.lp ? '<button type="button" class="fi-word" data-fig="freename">Free label</button>' : ''
    const apart = sels.some((id) => Ties.jointsOf(fig, id).length) ? '<button type="button" class="fi-word" data-fig="apart">Take apart</button>' : ''
    const graph = it?.t === 'graph' ? `<button type="button" class="fi-word" data-fig="graph">${icon(ICONS.grapher)}<span>Open in the grapher</span><kbd>Enter</kbd></button>` : ''
    const bin = sels.length ? `<button type="button" class="fi-word" data-fig="delete">${icon('<path d="M2.5 4.2h11M6 4V2.6h4V4M4 4.2l.6 9.2h6.8l.6-9.2M6.8 7v3.8M9.2 7v3.8"/>')}<span>Remove</span></button>` : ''
    box.innerHTML = `<b>${sels.length > 1 ? `${sels.length} selected` : esc(it ? titleOf(it) : nameOf(tool))}</b>${field}${names}${colors ? `<span class="fig-look" role="group" aria-label="Color">${colors}</span>` : ''}${looks || own || comps ? `<span class="fig-look">${looks}${own}${comps}</span>` : ''}${free}${apart}${graph}${bin}`
    marks()
  }
  function fillInspector(focusLabel) {
    const it = sel ? get(sel) : null
    const box = $('.fig-insp')
    if (box.contains(formula?.box)) formula = null
    endRun()
    if (sels.length > 1) {
      box.innerHTML = `<h3>Turn and copy</h3><p class="muted small">Drag one of them to move them all, or the round handle to turn them.</p>${actions()}`
      return
    }
    if (!it) {
      box.innerHTML = ''
      const title = $('[data-f="title"]')
      if (title !== document.activeElement) title.value = fig.title || ''
      return
    }
    box.innerHTML = panelHtml(it)
    if (focusLabel) {
      if (it.t === 'text') return typeAt(it.id)
      if (it.t === 'key') return typeAt(it.id, { row: Math.max(0, it.rows.findIndex((r) => !r.s)) })
      const f = ['incline', 'poly'].includes(it.t) ? box.querySelector('[data-ang], [data-list]') : $('.fig-draw :is([data-k="label"], [data-k="na"])')
      f?.focus()
      f?.select?.()
    }
  }
  function panelHtml(it) {
    let html = ''
    for (const [k, label, type] of fieldsOf(it)) {
      if (type === 'bool' || type === 'name' || k === 'label' || k === 'text') continue // over the tools (strip)
      if (k === 'kind' && it.t === 'arrow' && set === 'maths') continue
      if (it.t === 'solid' && ((k === 'lb' && !['box', 'prism'].includes(it.kind)) || (k === 'lh' && it.kind === 'sphere'))) continue
      const title = k === 'la' && ['cylinder', 'cone', 'sphere'].includes(it.kind) ? 'Radius' : label
      const value = ['long', 'way'].includes(k) ? Shape.lineOf(it)[k] : it[k]
      if (Array.isArray(type)) html += `<label class="fi-row"><span>${esc(label)}</span><select data-k="${k}">${type.map((o) => `<option value="${esc(o)}"${(it[k] || type[0]) === o ? ' selected' : ''}>${esc(type === F.COMPONENTS ? toolOf(o)[2] : o)}</option>`).join('')}</select></label>`
      else if (typeof type === 'object') html += `<div class="fi-row fi-pick"><span>${esc(label)}</span><div class="fig-seg" role="group" aria-label="${esc(label)}">${Object.entries(type).filter(([v]) => k !== 'parts' || v !== '2' || fig.items.some((i) => i.t === 'incline')).map(([v, name]) => `<button type="button" data-seg="${k}" data-v="${v}" aria-pressed="${(k === 'parts' && it.parts === 1 ? 3 : it[k] || 0) === Number(v)}">${esc(name)}</button>`).join('')}</div></div>`
      else if (type === 'ang') {
        const lock = LOCKS[it.t] === k
        html += `<div class="fi-row${lock ? ' locks' : ''}"><label for="fi-${k}">${esc(fig.rad ? label.replace('°', 'rad') : label)}</label><input id="fi-${k}" data-k="${k}" data-ang="${k}" inputmode="decimal" value="${esc(angValue(value || 0))}">${lock ? lockButton(it.lock, 'data-lock="it"', 'Keep this angle') : ''}</div>`
      } else html += `<label class="fi-row"><span>${esc(title)}</span><input data-k="${k}"${type === 'num' ? ' type="number" step="any"' : ''} value="${esc(value ?? '')}"${HINTS[k] ? ` placeholder="${typeof HINTS[k] === 'string' ? HINTS[k] : HINTS[k](it)}"` : ''}></label>`
    }
    if (it.reg && !it.rect) html += `<label class="fi-row"><span>Corners</span><input data-k="corners" type="number" min="3" max="${F.MAX_CORNERS}" value="${it.pts.length}"></label>`
    if (it.t === 'poly') html += cornerRows(it)
    if (it.t === 'incline' || (it.t === 'poly' && it.pts.length === 3)) html += '<p class="muted small">Type an angle and press Enter: it stays when you resize.</p>'
    if (it.t === 'data') html += `<label class="fi-row fi-col"><span>Points, one “x, y” per line</span><textarea data-k="pts" rows="6">${esc(it.pts.map((p) => `${p[0]}, ${p[1]}`).join('\n'))}</textarea></label><button type="button" class="btn small" data-fig="fit">Fit a line</button>`
    if (it.t === 'fit') {
      const a = get(it.axes)
      html += `<p class="fi-val">slope <b>${esc(String(Number(it.slope.toPrecision(4))))}</b>${a?.yu && a?.xu ? ` ${esc(a.yu)}/${esc(a.xu)}` : ''}<br>intercept <b>${esc(String(Number(it.intercept.toPrecision(4))))}</b>${a?.yu ? ' ' + esc(a.yu) : ''}</p><button type="button" class="btn small" data-fig="fit">Fit again</button>`
    }
    if (it.t === 'text') html += '<p class="muted small">+ and − change its size. Two spaces open a formula.</p>'
    if (it.t === 'key') html += keyRows(it)
    if (it.t === 'solid' && !it.la && !it.lh) html += '<div class="fi-quick"><button type="button" class="btn small" data-fig="edges">Name the edges</button></div>'
    html = `${html && `<h3>${esc(titleOf(it))}</h3>`}${html}`
    return it.t === 'key' ? html : html + actions(!['data', 'fit', 'axes', 'solid', 'scale', 'stat', 'graph'].includes(it.t), it.t !== 'picture')
  }
  // An angle that is typed is always made from the figure as it was before the typing, so "4" on the way to "45"
  // leaves no trace. lock: Enter was pressed.
  let base = null
  function typeAngle(f, lock = false) {
    const v = F.parseAngle(f.value, fig.rad)
    if (v === null) return lock && say('Type an angle, for example 30 or π/6.')
    if (!base) {
      snapshot('angle')
      base = { json: JSON.stringify(fig), riders: Shape.riders(fig, sel) }
    }
    else snapshot('angle')
    const now = fig
    fig = JSON.parse(base.json)
    standStill()
    const it = get(sel)
    const k = f.dataset.ang
    if (it.t === 'poly') {
      const i = Number(k)
      const had = it.lock?.[i]
      // what already stands there is not made again: 36.87° reads 36.87 but is a little more
      const same = f.value === angValue(F.cornerAngle(it.pts, i))
      if (!same && !Shape.setCorner(it, i, v)) {
        fig = now
        return say('No triangle has these angles. Together they have to make 180°.')
      }
      if (lock || had) Shape.lockCorner(it, i)
    } else if (k === 'way') Shape.setLine(it, { way: v }, staysAt(it, 'p1'))
    else {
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
  root.addEventListener('input', (e) => {
    if (!e.target.closest('.fig-insp, .fig-draw, .fig-reads')) return
    const f = e.target
    if (f.dataset.ang) return typeAngle(f)
    if (f.dataset.list) {
      const it = get(sel)
      snapshot(f.dataset.list + f.dataset.i)
      if (f.dataset.list === 'rows') it.rows[Number(f.dataset.i)].s = f.value
      else setList(it, f.dataset.list, Number(f.dataset.i), f.value.trim() || (f.dataset.list === 'ang' ? 1 : ''))
      return draw()
    }
    if (f.dataset.f === 'exact') {
      snapshot()
      if (f.checked) fig.exact = true
      else delete fig.exact
      return draw()
    }
    if (f.dataset.f === 'title') {
      snapshot('title')
      fig.title = f.value.slice(0, 60)
      return draw()
    }
    const it = sel ? get(sel) : null
    if (!it || !f.dataset.k) return
    const k = f.dataset.k
    snapshot(k)
    if (k === 'pts') {
      it.pts = f.value.split('\n').map((l) => l.split(/[,;\t ]+/).filter(Boolean).map((v) => Number(v.replace(',', '.')))).filter((p) => p.length >= 2 && p.every(Number.isFinite)).map((p) => [p[0], p[1]])
      refit(it.axes)
    } else if (k === 'corners') {
      const n = Math.round(Number(f.value))
      if (!(n >= 3 && n <= F.MAX_CORNERS)) return
      const [cx, cy] = F.centreOf(it.pts)
      const R = Math.hypot(it.pts[0][0] - cx, it.pts[0][1] - cy)
      it.pts = Shape.regular(n, R).map(([x, y]) => [x + cx, y + cy])
      for (const x of ['names', 'sides', 'ang', 'lock', 'extra']) delete it[x]
    } else if (f.type === 'number') {
      if (f.value === '' || !Number.isFinite(Number(f.value))) return
      if (k === 'long') Shape.setLine(it, { long: Number(f.value) }, staysAt(it, 'p1'))
      else if (it.t === 'picture' && k === 'w') Object.assign(it, { h: r2((it.h * Number(f.value)) / it.w), w: Number(f.value) })
      else it[k] = Number(f.value)
      if (it.t === 'axes') refit(it.id)
    } else it[k] = it.t === 'text' ? f.value || NOTHING : f.value
    if (k === 'label' && it.t === 'arrow') it.vec = $('[data-vec="1"]')?.getAttribute('aria-pressed') === 'true'
    fig = F.clean(fig) || fig
    draw()
  })
  root.addEventListener('focusout', () => typing || endRun()) // (a formula among words takes the focus and gives it back)
  const fieldKeys = (e) => {
    if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !['TEXTAREA', 'BUTTON'].includes(e.target.tagName)) {
      e.preventDefault()
      e.stopPropagation()
      const lock = e.target.dataset.ang
      if (lock) typeAngle(e.target, true)
      endRun()
      canvas.focus()
      if (lock) inspect()
    }
  }
  for (const box of ['.fig-insp', '.fig-draw']) $(box).addEventListener('keydown', fieldKeys)
  // vector or scalar is chosen in the middle of a name too: the field keeps the cursor
  $('.fig-draw').addEventListener('mousedown', (e) => e.target.closest('[data-vec]') && e.preventDefault())

  // ---- making things
  // a figure stands in the address of its picture, which has room for so much
  const full = (more) => {
    if (fig.items.length + more.length <= F.MAX_ITEMS && F.fits({ ...fig, items: [...fig.items, ...more] })) return false
    say('This figure is full. Place it in the answer and start another one.')
    return true
  }
  const add = (it, { label = true } = {}) => {
    if (full([it])) return
    snapshot()
    fig.items.push(inked(it))
    fig = F.clean(fig) || fig
    pick(it.id)
    draw()
    inspect(label)
  }
  // ---- a picture: pasted, dropped or picked, and drawn on like paper
  const imageIn = (data) => [...(data?.files || [])].find((f) => f.type.startsWith('image/'))
  async function addImage(file, at = null) {
    if (F.picturesAt(fig) >= F.MAX_PICTURES) return say('A figure holds four pictures. Place it in the answer and start another one.')
    say('Adding the picture…')
    let got
    try {
      got = await addPicture(file)
    } catch (e) {
      return say(e.message)
    }
    const { src, w, h } = got
    if (!root.isConnected) return
    // as large as fits well in what is in sight
    const box = canvas.getBoundingClientRect()
    const [a, b] = [toUnits({ clientX: box.left, clientY: box.bottom }), toUnits({ clientX: box.right, clientY: box.top })]
    const k = Math.min((b[0] - a[0]) * 0.5 / w, (b[1] - a[1]) * 0.5 / h, 40 / w, 30 / h)
    const [W, H] = [w * k, h * k].map((v) => Math.max(0.5, Math.round(v * 100) / 100))
    const [x, y] = at || [(a[0] + b[0]) / 2, a[1] + (b[1] - a[1]) * 0.62]
    setTool('select')
    add({ t: 'picture', id: newId('picture'), src, x: r2(x - W / 2), y: r2(y - H / 2), w: W, h: H }, { label: false })
    say('Draw on it with any tool. Drag it to move it, pull a corner to size it.')
  }
  // ---- a graph: the grapher opens over this window, and the graph comes back as one thing, whole, so it opens there again.
  // Everything here waits as it is.
  function openGraph(id = null) {
    if (away || !grapher) return
    endTyping()
    if (op) cancelOp()
    if (tool !== 'select') setTool('select')
    offCtrl()
    const was = id && get(id)
    const at = () => canvas.querySelector(`[data-id="${CSS.escape(id || '')}"]`)
    // the graph among the rest: a changed one keeps its place and the size of its letters
    const placed = (g) => {
      const [, , w, h] = F.pageOf(g)
      if (was) return { ...was, w: r2((was.w * w) / F.pageOf(was.g)[2]), g }
      const box = canvas.getBoundingClientRect()
      const [a, b] = [toUnits({ clientX: box.left, clientY: box.bottom }), toUnits({ clientX: box.right, clientY: box.top })]
      const k = Math.min(1 / F.UNIT, ((b[0] - a[0]) * 0.6) / w, ((b[1] - a[1]) * 0.6) / h)
      const [W, H] = [w * k, h * k]
      // in the middle, or beside what is drawn when that is there and all of the graph stays in sight
      const mid = [(a[0] + b[0]) / 2 - W / 2, a[1] + (b[1] - a[1]) * 0.62 - H / 2]
      const d = Shape.boxOf(fig.items)
      const free = ([x, y]) => !d || x >= d[2] || x + W <= d[0] || y >= d[3] || y + H <= d[1]
      const low = $('.fig-tools').getBoundingClientRect().top
      const [, floor] = toUnits({ clientX: 0, clientY: low })
      const seen = ([x, y]) => x > a[0] && x + W < b[0] && y > floor && y + H < b[1]
      const beside = d ? [[d[2] + 1, mid[1]], [mid[0], d[1] - 1 - H], [d[0] - 1 - W, mid[1]], [mid[0], d[3] + 1]] : []
      const [x, y] = [mid, ...beside].find((p) => free(p) && (p === mid || seen(p))) || mid
      return { t: 'graph', id: newId('graph'), x: r2(x), y: r2(y), w: r2(W), g }
    }
    const among = (it) => ({ ...fig, items: was ? fig.items.map((i) => (i.id === id ? it : i)) : [...fig.items, it] })
    const wait = (on) => {
      away = root.inert = on
      root.classList.toggle('under', on)
    }
    const into = {
      takes(g) {
        const next = among(placed(g))
        if (F.graphsOf(next).length > F.MAX_GRAPHS) return 'A figure holds four graphs. Place it in the answer and start another one.'
        if (F.graphsOf(F.clean(next)).length < F.graphsOf(next).length) return 'A figure holds four pictures, the ones in its graphs included.'
        return F.fits(next) && next.items.length <= F.MAX_ITEMS ? '' : 'The figure has no room for a graph this large. Take something out of the graph, or press Cancel: it is kept as your last graph.'
      },
      put(g) {
        wait(false)
        if (g) {
          const it = placed(g)
          snapshot()
          fig = F.clean(among(it))
          pick(it.id)
          draw()
          inspect()
          grapher.settled()
          say('Drag it to move it, pull a corner to size it. Enter or a double click opens it in the grapher.')
          canvas.focus()
          return canvas.querySelector(`[data-id="${CSS.escape(it.id)}"]`)
        }
        canvas.focus()
        return was && at()
      },
    }
    wait(true)
    if (!grapher.open(was ? was.g : null, { from: was ? at() : $('.fig-tools [data-tool="grapher"]'), into })) wait(false), canvas.focus()
  }
  // Enter or a double click: the graph in the grapher, anything else its label
  const openSel = () => (get(sel)?.t === 'graph' ? openGraph(sel) : inspect(true))
  $('.fig-file').addEventListener('change', (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (file) addImage(file)
  })
  let pasteTimer = 0
  const onPaste = (e) => {
    if (away) return
    const file = imageIn(e.clipboardData)
    const meant = pasteTimer
    clearTimeout(pasteTimer)
    pasteTimer = 0
    const field = /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName) || document.activeElement?.closest?.('.fig-formula')
    if (!file && field && root.contains(document.activeElement)) return
    // the answer behind takes nothing while the builder is open
    e.preventDefault()
    e.stopImmediatePropagation()
    if (file) addImage(file)
    else if (meant) commands.v()
  }
  window.addEventListener('paste', onPaste, true)
  const onDrag = (e) => {
    if (![...(e.dataTransfer?.types || [])].includes('Files')) return
    e.preventDefault()
    e.stopPropagation()
    if (e.type !== 'drop') return (e.dataTransfer.dropEffect = 'copy')
    const file = imageIn(e.dataTransfer)
    if (file) addImage(file, toUnits(e))
  }
  for (const k of ['dragover', 'drop']) root.addEventListener(k, onDrag)
  // after one is placed the tool goes back to Select, unless it is a tool for many or Shift is held
  const placed = (ev) => {
    // with Ctrl still down the second tool stays in hand, for one more
    if (SECOND[tool] && modded(ev)) return void (later = !KEEPS.has(tool))
    if (!KEEPS.has(tool) && !ev?.shiftKey) setTool('select')
    const it = sel && get(sel)
    if (tool === 'label') return say(TOOL_HINT.label)
    // said for the first three things on this device, then it is known
    const told = Number(stored(PREF.placed)) || 0
    if (told >= 3) return say('')
    store(PREF.placed, String(told + 1))
    say(['incline', 'poly'].includes(it?.t) ? PLACED.replace('label', 'angle') : PLACED)
  }
  // drawn from corner to corner
  const OUT = new Set(['axes', 'triangle', 'right', 'isosceles', 'rect', 'square', 'parallelogram', 'trapezium', 'ellipse', 'parabola', 'glassblock', 'glassprism', 'fieldin', 'fieldout', 'fieldside', ...F.SOLIDS])
  const PLACED = 'Placed. Drag it to move it, pull a handle to size or turn it, Enter types its label.'
  function place(p, ev, tool) {
    const free = ev?.altKey
    const q = (holds(tool) && !free && Shape.magnet(fig, p)?.at) || snapPt(p, 0.5, free)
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
      case 'text':
        return add({ t: 'text', id: newId('text'), x: q[0], y: q[1], text: NOTHING }, { label: false })
      case 'axes':
        return add({ t: 'axes', id: newId('axes'), x: q[0], y: q[1], ...Shape.START.axes, ...(set === 'maths' ? { xl: 'x', xu: '', yl: 'y', yu: '' } : {}) }, { label: false })
      case 'pulley': case 'point': case 'incline': case 'angle': case 'arc': case 'circle': case 'lens': case 'wave':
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
    // one key explains the whole figure
    const there = tool === 'key' && fig.items.find((i) => i.t === 'key')
    if (there) {
      setTool('select')
      pick(there.id)
      draw()
      inspect()
      return say('The colors are explained here already. New ones come in by themselves.')
    }
    const it = Tools.freshItem(tool, q[0], q[1])
    it.id = newId(it.t)
    if (F.isBody(it) && !free) Shape.seat(fig, it, 1)
    add(it, { label: false })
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
  // one undo step for a drag, and none when nothing changed; again: a held key goes on with the step before
  const commit = (before, again = false) => {
    if (JSON.stringify(fig) === before) return
    endRun()
    if (!again || !undo.length) undo.push(before)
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
    op = { before: JSON.stringify(fig), at: [0, 0], px: [ev.clientX, ev.clientY], ties: structuredClone(fig.ties), ...o }
    if (ev.pointerId) canvas.setPointerCapture(ev.pointerId) // (a press by its key has none)
  }
  const holdHandle = (h, ev, more = {}) => hold({ kind: 'handle', h, id: sel, o: structuredClone(get(sel)), riders: Shape.riders(fig, sel), ...more }, ev)
  const holdMove = (p, ev, more = {}, of = sels) => {
    const ids = Shape.movers(fig, of)
    const one = ids.length === 1 && F.isBody(get(ids[0])) ? get(ids[0]) : null
    hold({ kind: 'move', ids, step: stepOf(ids), from: p, orig: new Map(ids.map((id) => [id, structuredClone(get(id))])), body: one?.id, sat: Boolean(one && Shape.seatOf(fig, one)), ...more }, ev)
  }

  // a finger is wider than a handle: it takes the nearest one, but on the thing itself it moves the thing
  const handleUnder = (ev) => {
    const own = ev.target.closest?.('[data-handle]')?.dataset.handle
    if (own || ev.pointerType !== 'touch') return own
    const reach = sels.length === 1 && ev.target.closest?.('[data-id]')?.dataset.id === sel ? 14 : 26
    let [best, bd] = [undefined, reach]
    for (const h of canvas.querySelectorAll('[data-handle]')) {
      const r = h.querySelector('.hit').getBoundingClientRect()
      const d = Math.hypot(r.left + r.width / 2 - ev.clientX, r.top + r.height / 2 - ev.clientY)
      if (d < bd) (bd = d), (best = h.dataset.handle)
    }
    return best
  }
  // the label under the pointer, when it can be pulled away from its thing (a finger takes one that is near)
  const nameUnder = (ev) => {
    for (const d of ev.pointerType === 'touch' ? [0, 6, 12] : [0, 2]) for (const [x, y] of d ? [[d, 0], [-d, 0], [0, d], [0, -d]] : [[0, 0]]) {
      const at = d ? under(ev, x, y) : ev.target
      const name = canvas.contains(at) && at.closest('[data-name]')
      if (name) return { id: name.closest('[data-id]').dataset.id, o: name.dataset.name.split(' ').map(Number) }
      if (canvas.contains(at) && at.closest('[data-id]') && !d) return null // on another thing
    }
    return null
  }
  // a thing and its label go together, whichever of the two is pulled
  const holdThing = (id, p, ev, more, of = sels) => {
    const it = get(id)
    // an arrow that starts from its body cannot move away from it: a drag turns it, by its label as by its tip
    if (of.length === 1 && it.t === 'arrow' && it.from) {
      const tip = more.name && anchorOf(it)
      return hold({ kind: 'handle', h: 'turn', id, o: structuredClone(it), riders: Shape.riders(fig, id), from: p, lead: tip && [tip[0] - p[0], tip[1] - p[1]], ...more }, ev)
    }
    holdMove(p, ev, more, of)
  }
  // where a label is counted from, give or take what stays the same while its thing moves
  const anchorOf = (it) => (it.t === 'arrow' ? F.arrowEnd(it, new Map(fig.items.map((i) => [i.id, i]))) : 'x' in it ? [it.x, it.y] : 'x1' in it ? [it.x1, it.y1] : it.pts?.[0])
  // (clicked: what a click with Shift selects or lets go)
  function holdAlone(id, name, p, ev, clicked) {
    if (name) return hold({ kind: 'name', id, o: name.o, from: p, alone: id, clicked }, ev)
    // the label stays where it is on the paper
    const it = get(id)
    const own = F.canMoveLabel(it) && canvas.querySelector(`[data-id="${CSS.escape(id)}"] [data-name]`)
    const stays = own ? { id, o: own.dataset.name.split(' ').map(Number), at: anchorOf(it) } : null
    holdThing(id, p, ev, { alone: id, clicked, stays }, [id])
  }
  // ---- fingers: two move and zoom the paper, and what the first one had begun is taken back
  let stopFlick = () => {}
  let atDown = null
  const lens = glass($('.fig-stage'))
  const glassAt = (ev) => {
    if (ev.pointerType !== 'touch') return
    const r = canvas.getBoundingClientRect()
    lens.show(ev.clientX - r.left, ev.clientY - r.top, (box, x, y, size) => {
      const k = 1.7
      const svg = canvas.querySelector(':scope > svg').cloneNode(true)
      svg.style.transform = `translate(${size / 2 - (x - view.x) * k}px, ${size / 2 - (y - view.y) * k}px) scale(${view.z * k})`
      box.className = canvas.className
      box.replaceChildren(svg)
      const u = F.UNIT * view.z * k
      box.style.backgroundSize = `${u}px ${u}px`
      box.style.backgroundPosition = `${size / 2 + (view.x + PAD * view.z - x) * k}px ${size / 2 + (view.y + PAD * view.z - y) * k}px`
    })
  }
  const nowAll = () => ({ json: JSON.stringify(fig), tool, sels: [...sels], undo: [...undo], redo: [...redo], poly: op?.kind === 'poly' ? { ...op, pts: [...op.pts] } : null, making: making && { ...making } })
  papers(canvas, {
    inks: () => tool === 'pen',
    cancel() {
      catchUp()
      lens.hide()
      const was = atDown
      op = null
      canvas.classList.remove('panning')
      if (!was) return draw()
      if (tool !== was.tool) setTool(was.tool)
      fig = JSON.parse(was.json)
      undo.splice(0, undo.length, ...was.undo)
      redo.splice(0, redo.length, ...was.redo)
      op = was.poly
      making = was.making
      pick(...was.sels)
      draw()
      inspect()
    },
    view({ from, to, scale }) {
      stopFlick()
      const z = Math.max(ZOOM.min, Math.min(ZOOM.max, view.z * scale))
      pan(to[0] - ((from[0] - view.x) / view.z) * z - view.x, to[1] - ((from[1] - view.y) / view.z) * z - view.y, z)
      if (scale !== 1) drawOver() // the handles keep their size on the screen
    },
    end: (speed) => (stopFlick = flick(speed, pan)),
    // a finger that rests on the empty paper: a box round several things
    still(ev) {
      // on a label: from now on the label alone, as with Shift
      if (op?.name && !op.moved) {
        op = { before: op.before, ties: op.ties, at: op.at, px: op.px, kind: 'name', id: op.name.id, o: op.name.o, from: op.from }
        pick(op.id)
        draw()
        return say('Now the label moves alone.')
      }
      if (op?.kind !== 'pan' || !op.tap || op.moved) return
      op = { ...op, kind: 'box', p: toUnits(ev), keep: [] }
      canvas.classList.remove('panning')
      say('Pull a box round what you want to select.')
    },
  })
  const pressed = (ev) => {
    catchUp()
    stopFlick()
    if (ev.pointerType === 'touch') atDown = nowAll()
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
    const two = !op && modded(ev) && SECOND[tool]?.[0]
    setCtrl(modded(ev))
    const free = ev.altKey || two === 'free arrow'
    // Ctrl: a box from anywhere; without a drag it adds the thing under the pointer to the selection, or takes it out
    if (two === 'box select') return hold({ kind: 'box', p, toggle: itemAt(ev, p), keep: sels }, ev)
    if (two === 'erase') return startRub(p, ev)
    if (two === 'free line') return pick(), hold({ kind: 'free', before: null, pts: [p] }, ev), drawOver(), inspect()
    const h = op ? null : handleUnder(ev)
    if (h === 'spin') {
      const ids = Shape.together(fig, sels)
      const c = Shape.pivotOf(ids.map(get))
      return hold({ kind: 'spin', ids, c, grip: p, from: Math.atan2(p[1] - c[1], p[0] - c[0]), orig: new Map(ids.map((id) => [id, structuredClone(get(id))])) }, ev)
    }
    if (h && sel) return holdHandle(h, ev, { poly: POLY.has(tool) })
    if (two === 'ball') return startBall(p, ev)
    if (tool === 'select') {
      const top = itemAt(ev, p)
      // a copy that lies on its original hides it: the press is for the one that is selected
      const twin = top && !sels.includes(top) && sels.find((x) => Shape.sameThing(get(x), get(top)))
      const id = twin || top
      // its label is under the pointer too, whichever of the two it was drawn for
      const over = id && nameUnder(ev)
      const name = over && (over.id === id || Shape.sameThing(get(over.id), get(id))) ? { ...over, id } : null
      // with Shift a drag moves what is under the pointer alone, the label or the thing, and a click selects one more
      if (id && ev.shiftKey) return holdAlone(id, name, p, ev, top)
      // a finger on the empty paper moves it, and rests for a box
      if (!id && ev.pointerType === 'touch') return hold({ kind: 'pan', before: null, tap: true, track: [[performance.now(), ev.clientX, ev.clientY]] }, ev), canvas.classList.add('panning')
      if (!id) return hold({ kind: 'box', p, keep: ev.shiftKey ? sels : [] }, ev)
      const many = sels.length > 1 && sels.includes(id)
      if (!many) pick(id)
      holdThing(id, p, ev, { only: many ? id : null, name })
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
      const b = two ? null : nearBodyOrPoint(p)
      const s = b ? [b.x, b.y] : snapPt(p, 0.5, free)
      const before = JSON.stringify(fig)
      const a = { t: 'arrow', id: newId('arrow'), ...(b ? { from: b.id } : {}), x: s[0], y: s[1], dir: 270, len: 0.01, ...(set === 'maths' ? { kind: 'vector' } : {}) }
      fig.items.push(inked(a))
      pick(a.id)
      holdHandle('tip', ev, { fresh: true, before, free })
      return draw()
    }
    if (TWO_POINT.has(tool)) {
      const comp = F.COMPONENTS.includes(tool)
      const kind = Tools.freshLine(tool)
      if (full([{ t: 'line', x1: 0, y1: 0, x2: 0, y2: 0 }])) return
      const s = (!comp && !free && Shape.magnet(fig, p)?.at) || snapPt(p, comp ? 1 : 0.5, free)
      const before = JSON.stringify(fig)
      const it = { ...(comp ? { t: 'comp', kind: tool } : kind), id: newId(comp ? 'comp' : kind.t), x1: s[0], y1: s[1], x2: s[0], y2: s[1] }
      fig.items.push(inked(it))
      pick(it.id)
      holdHandle('p2', ev, { fresh: true, before })
      return draw()
    }
    if (POLY.has(tool)) return polyPoint(p, free)
    if (tool === 'pen') return hold({ kind: 'ink', before: null, pts: [p] }, ev)
    if (MAKES.has(tool)) return makePoint(p, ev)
    const before = JSON.stringify(fig)
    const had = fig.items.length
    const t = ['square', 'ellipse'].includes(two) ? two : tool
    const out = OUT.has(t)
    const from = out && ((!ev.altKey && Shape.magnet(fig, p)?.at) || snapPt(p, 0.5, ev.altKey))
    place(p, ev, t)
    if (tool === 'data' || fig.items.length === had) return
    // still held down: a drag now gives the new thing its size, or its place
    const ask = ['text', 'label', 'key'].includes(tool)
    const grip = { incline: 'top', wave: 'len', circle: 'r', regular: 'c2', pulley: 'r', scale: 'to' }[t]
    placed(ev)
    undo.pop()
    if (out) holdHandle('out', ev, { before, from })
    else if (grip) holdHandle(grip, ev, { before, isNew: true })
    else holdMove(p, ev, { before, ask, isNew: true, maths: two === 'formula' })
    draw()
  }
  canvas.addEventListener('pointerdown', pressed)
  // ---- the key of the tool in hand, once more: a click where the mouse is. What is pulled out from there (an arrow, a
  // line, a stroke of the pen) goes along with the mouse until the same key or a click puts its end down (op.byKey).
  let mouse = null // where it is, in the window
  const quiet = (on) => $('.fig-dialog').classList.toggle('quiet', on) // no pointer over what is being written
  const mouseAt = (ev) => {
    if (ev.pointerType === 'touch') return (mouse = null)
    if (mouse?.x !== ev.clientX || mouse.y !== ev.clientY) quiet(false)
    mouse = { x: ev.clientX, y: ev.clientY }
  }
  for (const type of ['pointermove', 'pointerover', 'pointerdown']) root.addEventListener(type, mouseAt, true)
  root.addEventListener('pointerout', (ev) => !ev.relatedTarget && (mouse = null))
  root.addEventListener('pointerdown', (ev) => op?.byKey && !canvas.contains(ev.target) && cancelOp(), true)
  root.addEventListener('input', (e) => /^(insert|delete)/.test(e.inputType || '') && e.target.type !== 'number' && quiet(true), true)
  const byKey = (target) => ({ target, clientX: mouse.x, clientY: mouse.y, button: 0, pointerType: 'mouse' })
  function pressHere() {
    const target = mouse && document.elementFromPoint(mouse.x, mouse.y)
    if (!canvas.contains(target)) return say(TOOL_HINT[tool] || '')
    hush()
    pressed(byKey(target))
    if (!op || op.kind === 'poly') return
    if (!op.fresh && op.kind !== 'ink') return lifted(byKey(target))
    op.byKey = true
    say('Move the mouse. The same key or a click puts the end down.')
  }
  const putDown = () => lifted(byKey(canvas))
  // ---- the pen: the line as the hand drew it, with only the points it needs
  function inkDone(o) {
    const raw = o.pts.map((p) => [p[0] * F.UNIT, p[1] * F.UNIT])
    const long = raw.slice(1).reduce((s, p, k) => s + Math.hypot(p[0] - raw[k][0], p[1] - raw[k][1]), 0)
    if (long < 4) return draw()
    // the hand and the mouse shake a little
    const calm = raw.map((p, k) => (k && k < raw.length - 1 ? [0, 1].map((i) => (raw[k - 1][i] + 2 * p[i] + raw[k + 1][i]) / 4) : p))
    const close = long > 60 && Math.hypot(calm[0][0] - calm.at(-1)[0], calm[0][1] - calm.at(-1)[1]) < 9
    const it = (off) => {
      let pts = simplify(calm, off).map((p) => p.map((v) => r2(v / F.UNIT)))
      if (close) pts = pts.slice(0, -1)
      return { t: 'pen', id: newId('pen'), hand: true, pts, ...(close && pts.length > 2 ? { close: true } : {}) }
    }
    // when there is little room left, a line is kept with fewer points
    add([0.6, 1.2, 2.2].map(it).find((x) => F.fits({ ...fig, items: [...fig.items, x] })) || it(3), { label: false })
    pick()
    draw()
    inspect()
  }
  // ---- the second tools (SECOND). A free line: what the hand drew, straight from corner to corner
  const UNITS = (p) => p.map((v) => r2(v / F.UNIT))
  const inPx = (p) => p.map((v) => v * F.UNIT)
  function cornersOf(pts) {
    const raw = pts.map(inPx)
    const box = Math.max(...[0, 1].map((k) => Math.max(...raw.map((p) => p[k])) - Math.min(...raw.map((p) => p[k]))))
    const out = simplify(raw, Math.max(5, Math.min(14, box * 0.06))).map((p) => p.map((v) => v / F.UNIT))
    // an end that comes back to the beginning closes it
    if (out.length > 3 && Math.hypot(out[0][0] - out.at(-1)[0], out[0][1] - out.at(-1)[1]) < 0.5) out[out.length - 1] = out[0]
    return out
  }
  function freeDone(o, ev) {
    let pts = cornersOf(o.pts)
    if (Math.max(...pts.map((p) => Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1]))) < 0.25) return draw()
    const close = pts.length > 3 && pts.at(-1) === pts[0]
    if (close) pts = pts.slice(0, -1)
    pts = pts.map((p) => p.map(r2))
    if (pts.length > 2) add({ t: 'pen', id: newId('pen'), bent: true, pts, ...(close ? { close: true } : {}) }, { label: false })
    else add({ t: 'line', id: newId('line'), x1: pts[0][0], y1: pts[0][1], x2: pts[1][0], y2: pts[1][1] }, { label: false })
    placed(ev)
  }
  // A ball grows out of its middle; a click alone makes one of the usual size
  function startBall(p, ev) {
    const c = (!ev.altKey && Shape.magnet(fig, p)?.at) || snapPt(p, 0.5, ev.altKey)
    const before = JSON.stringify(fig)
    const it = { t: 'part', kind: 'ball', id: newId('part'), x: c[0], y: c[1], w: 1, h: 1, rot: 0 }
    if (full([it])) return
    fig.items.push(inked(it))
    pick(it.id)
    hold({ kind: 'grow', id: it.id, before }, ev)
    draw()
  }
  // The eraser. Lines and strokes lose the piece that is rubbed, anything else goes whole; a rub that began on a line
  // takes only lines, so the axes or the slope under it stay. Pictures lie under everything and stay.
  const RUB = 9 // px on the screen
  const strokeOf = (it) => {
    if (it.t === 'pen') return (it.bent ? [...it.pts, ...(it.close ? [it.pts[0]] : [])] : F.along(it.pts, it.close)).map(inPx)
    return it.t === 'line' && !it.surface && !it.dim && !it.plus ? [[it.x1, it.y1], [it.x2, it.y2]].map(inPx) : null
  }
  function startRub(p, ev) {
    pick()
    hold({ kind: 'rub', last: p }, ev)
    rubbed(ev)
    inspect()
  }
  function rubbed(ev) {
    const p = toUnits(ev)
    const from = op.last
    op.last = rubAt = p
    const r = RUB / view.z
    const steps = Math.max(1, Math.ceil((Math.hypot(p[0] - from[0], p[1] - from[1]) * F.UNIT) / r))
    for (let k = 1; k <= steps; k++) rubSpot([0, 1].map((i) => from[i] + ((p[i] - from[i]) * k) / steps), r)
    draw()
  }
  function rubSpot(p, r) {
    const c = inPx(p)
    const next = []
    let cut = false
    for (const it of fig.items) {
      const line = strokeOf(it)
      const w = line && wipe(line, c, r)
      if (!w?.gone.length) {
        next.push(it)
        continue
      }
      cut = true
      // the two pieces of a closed line that meet where it was closed are one
      if (it.close && w.left.length > 1 && !w.left[0][0].cut && !w.left.at(-1).at(-1).cut) w.left[0] = [...w.left.pop(), ...w.left[0].slice(1)]
      const long = (q) => q.slice(1).reduce((s, b, k) => s + Math.hypot(b[0] - q[k][0], b[1] - q[k][1]), 0)
      const pieces = w.left.filter((q) => long(q) > 3)
      const most = pieces.reduce((a, b) => (a && long(a) >= long(b) ? a : b), null)
      const { close, ends, ticks, label, pts, ...rest } = it
      pieces.forEach((q, k) => {
        const own = { ...rest, id: k ? newId(it.t) : it.id, ...(q === most && label ? { label } : {}) }
        if (it.t === 'line') Object.assign(own, { x1: r2(q[0][0] / F.UNIT), y1: r2(q[0][1] / F.UNIT), x2: r2(q.at(-1)[0] / F.UNIT), y2: r2(q.at(-1)[1] / F.UNIT) })
        else Object.assign(own, { pts: simplify(q, it.bent ? 0.05 : 0.3).map(UNITS) }, it.bent ? {} : { hand: true })
        // an arrowhead stays while its end does
        if (ends && q === w.left.at(-1) && !q.at(-1).cut) own.ends = 1
        next.push(own)
      })
    }
    if (cut) {
      op.lines ??= true
      if (F.fits({ ...fig, items: next }) && next.length <= F.MAX_ITEMS) fig.items = next
      return
    }
    if (op.lines) return
    const box = canvas.querySelector('svg').getBoundingClientRect()
    const at = { clientX: box.left + (PAD + p[0] * F.UNIT) * view.z, clientY: box.top + (PAD + (fig.h - p[1]) * F.UNIT) * view.z, target: canvas }
    const id = itemAt(at)
    const it = id && get(id)
    if (!it || it.t === 'picture' || it.t === 'graph' || strokeOf(it)) return
    op.lines = false
    fig.items = fig.items.filter((i) => i.id !== id && i.from !== id && i.axes !== id)
    draw()
  }
  // ---- constructions: each makes ordinary lines and points of the places that are pressed
  function makePoint(p, ev) {
    if (tool === 'reflect' && !sels.length) {
      const id = itemAt(ev, p)
      if (!id) return say('Press what to mirror first.')
      pick(id)
      inspect()
      say('Now click the line to mirror it in.')
      return draw()
    }
    const pressed = [...(making?.pressed || []), p]
    const out = Shape.construct(fig, tool, pressed, sels)
    if (out.no) return (making = null), say(out.no), drawOver()
    if (out.more) {
      making = { pressed, show: out.show, at: out.at }
      if (!['midpoint', 'bisector'].includes(tool)) say('Now click the place it goes through.')
      return drawOver()
    }
    making = null
    const names = new Map(out.items.map((i) => [i.id, newId(i.t)]))
    const items = out.items.map((i) => ({ ...i, id: i.id ? names.get(i.id) : newId(i.t), ...(names.has(i.from) ? { from: names.get(i.from) } : {}), ...(names.has(i.axes) ? { axes: names.get(i.axes) } : {}), ...(names.has(i.data) ? { data: names.get(i.data) } : {}) }))
    if (full(items)) return
    snapshot()
    fig.items.push(...(tool === 'reflect' ? items : items.map(inked)))
    fig = F.clean(fig) || fig
    if (!ev.shiftKey) setTool('select')
    pick(...items.map((i) => i.id).filter(get))
    draw()
    inspect()
  }
  function polyPoint(p, free) {
    const step = tool === 'wire' ? 1 : 0.5
    const q = (tool !== 'wire' && !free && Shape.magnet(fig, p)?.at) || snapPt(p, step, free)
    if (op?.kind !== 'poly') op = { kind: 'poly', t: tool, pts: [], step }
    const last = op.pts.at(-1)
    const first = op.pts[0]
    if (last && last[0] === q[0] && last[1] === q[1]) return finishPoly()
    if (['polygon', 'curve'].includes(tool) && op.pts.length > 2 && Math.hypot(first[0] - p[0], first[1] - p[1]) < 0.4) return finishPoly(true)
    if (tool === 'polygon' && op.pts.length === F.MAX_CORNERS) return finishPoly()
    op.pts.push(q)
    draw()
  }

  // A mouse can report far more often than the screen draws: the picture is made once a frame, from the last place.
  let nextMove = 0
  let nextInk = 0
  let lastMove = null
  const catchUp = () => {
    cancelAnimationFrame(nextMove)
    nextMove = 0
    const ev = lastMove
    lastMove = null
    if (ev) moved(ev)
  }
  canvas.addEventListener('pointermove', (ev) => {
    if (op?.kind === 'ink' || op?.kind === 'free') {
      // every place the pen was at, also those between two frames
      const all = ev.getCoalescedEvents?.() || []
      for (const e of all.length ? all : [ev]) op.pts.push(toUnits(e))
      nextInk ||= requestAnimationFrame(() => ((nextInk = 0), ['ink', 'free'].includes(op?.kind) && drawOver()))
      return
    }
    const rubs = tool === 'pen' && (ctrl || op?.kind === 'rub') 
    if (!op && (rubs || rubAt)) {
      rubAt = rubs ? toUnits(ev) : null
      drawOver()
    }
    if (!op) return holds(tool) && ev.pointerType !== 'touch' && showMagnet(ev.altKey ? null : Shape.magnet(fig, toUnits(ev)))
    if (op.kind === 'pan') return moved(ev)
    lastMove = ev
    nextMove ||= requestAnimationFrame(catchUp)
  })
  function moved(ev) {
    if (!op) return
    const p = toUnits(ev)
    const free = ev.altKey || op.free
    if (op.kind === 'rub') return rubbed(ev)
    if (op.kind === 'poly') {
      op.magnet = op.t === 'wire' || free ? null : Shape.magnet(fig, p)
      op.hover = op.magnet?.at || snapPt(p, op.step, free)
      return draw()
    }
    if (op.kind === 'pan') {
      if (op.tap && !op.moved) {
        if (Math.hypot(ev.clientX - op.px[0], ev.clientY - op.px[1]) < slop(ev)) return
        op.moved = true
        op.px = [ev.clientX, ev.clientY]
      }
      op.track?.push([performance.now(), ev.clientX, ev.clientY])
      pan(ev.clientX - op.px[0], ev.clientY - op.px[1])
      op.px = [ev.clientX, ev.clientY]
      return
    }
    // a click with an unsteady hand is not a drag
    if (!op.moved && Math.hypot(ev.clientX - op.px[0], ev.clientY - op.px[1]) < slop(ev)) return
    if (op.alone && !op.moved) pick(op.alone)
    op.moved = true
    op.at = p
    if (op.kind === 'box') {
      op.to = p
      return draw()
    }
    // what came along stands where it stood, and the joints are those of the beginning
    for (const id of op.came || []) Object.assign(get(id), structuredClone(stood.get(id)))
    op.ties ? (fig.ties = structuredClone(op.ties)) : delete fig.ties
    const apart = free || modded(ev)
    if (op.kind === 'grow') {
      const it = get(op.id)
      const d = 2 * Math.hypot(p[0] - it.x, p[1] - it.y)
      it.w = it.h = Math.max(0.25, Math.min(40, free ? r2(d) : Math.round(d * 4) / 4))
      op.note = String(it.w)
    } else if (op.kind === 'spin') {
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
      const end = /^p[12]$/.test(op.h)
      if (end) apart ? Ties.release(fig, [op.id], op.h) : Ties.pullOff(fig, op.id, op.h)
      const along = { off: apart, skip: Ties.company(fig, [op.id], op.h) }
      const tail = op.h === 'tail' && it.t === 'arrow' && !it.lock
      op.magnet = !apart && (tail || end ? it.t !== 'comp' : it.t === 'poly' && !it.rect && !it.lock && op.h !== 'turn') ? Shape.magnet(fig, p, along) : null
      if (tail) along.at = op.magnet?.at
      op.note = op.h === 'out' ? Shape.dragOut(fig, it, op.from, op.magnet?.at || p, op.o, free) : Shape.dragHandle(fig, it, op.h, op.isNew && it.t === 'incline' ? Shape.sloped(it, p) : op.lead ? [p[0] + op.lead[0], p[1] + op.lead[1]] : p, op.o, free, along)
      Shape.reseat(fig, op.id, op.riders)
      if (it.t === 'data') refit(it.axes)
    } else if (op.kind === 'name') get(op.id).lp = [0, 1].map((k) => r2(op.o[k] + p[k] - op.from[k]))
    else if (op.kind === 'move') {
      const by = [p[0] - op.from[0], p[1] - op.from[1]]
      if (apart) Ties.release(fig, op.ids)
      // a place of it goes to a place of another thing that joins
      op.spots ??= Ties.spotsFor(fig, op.ids) || {}
      op.magnet = apart ? null : Ties.caught(op.spots.mine ? op.spots : null, by)
      const [dx, dy] = op.magnet?.by || (free ? by : by.map((v) => Math.round(v / op.step) * op.step))
      for (const id of op.ids) Object.assign(get(id), Shape.shifted(structuredClone(op.orig.get(id)), dx, dy))
      if (op.body && !free && !op.magnet) {
        // a body dragged near a slope sits down on it, and stands straight again when it is taken off
        const b = get(op.body)
        const on = Object.assign(structuredClone(b), { x: op.orig.get(b.id).x + p[0] - op.from[0], y: op.orig.get(b.id).y + p[1] - op.from[1] })
        if (Shape.seat(fig, on, 0.4)) Object.assign(b, on)
        else if (op.sat) b.rot = 0
      }
    }
    if (op.stays) {
      const it = get(op.stays.id)
      const at = anchorOf(it)
      it.lp = [0, 1].map((k) => r2(op.stays.o[k] + op.stays.at[k] - at[k]))
    }
    draw()
    if (op.kind === 'handle' || op.kind === 'grow') followPanel()
    if (op.kind === 'handle' && op.h !== 'turn') glassAt(ev)
  }

  let tapped = { id: null, t: 0 }
  for (const type of ['pointerdown', 'pointerup']) canvas.addEventListener(type, () => hush(), true)
  const lifted = (ev) => {
    catchUp()
    lens.hide()
    if (!op || op.kind === 'poly') return
    const o = op
    op = null
    if (o.kind === 'ink') return inkDone(o)
    if (o.kind === 'free') return freeDone(o, ev)
    if (o.kind === 'rub') {
      rubAt = null
      fig = F.clean(fig) || { ...fig, items: [] }
      // what was rubbed through is joined where its pieces still are
      const had = new Set(JSON.parse(o.before).items.map((i) => i.id))
      Ties.prune(fig)
      if (o.ties) Ties.join(fig, fig.items.map((i) => i.id).filter((id) => !had.has(id)))
      commit(o.before)
      draw()
      return inspect()
    }
    if (o.kind === 'pan') {
      canvas.classList.remove('panning')
      if (o.tap && o.moved) stopFlick = flick(speedOf(o.track, performance.now()), pan)
      else if (o.tap && sels.length) pick(), draw(), inspect()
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
    // Shift and a click: one more, or one less
    if (o.alone && !o.moved) {
      pick(...(sels.includes(o.clicked) ? sels.filter((x) => x !== o.clicked) : [...sels, o.clicked]))
      draw()
      return inspect()
    }
    // a click, not a drag, on one of many: only that one from now on
    if (o.only && !o.moved) pick(o.only)
    // two quick taps on a thing type its label, as a double click does
    if (ev.pointerType === 'touch' && !o.moved && !o.fresh && !o.ask && !o.isNew && ['move', 'name'].includes(o.kind)) {
      const again = tapped.id === sel && performance.now() - tapped.t < 360
      tapped = { id: again ? null : sel, t: performance.now() }
      if (again) return draw(), inspect(true)
    }
    const it = get(o.id)
    if (o.fresh && it) {
      if (it.t === 'arrow') {
        // a click without a drag: straight down (the weight is the usual first force)
        if (!o.moved) Object.assign(it, { dir: 270, len: Shape.START_LENGTH.arrow })
      } else if (it.x1 === it.x2 && it.y1 === it.y2) it.x2 += Shape.START_LENGTH[it.plus ? 'oneway' : it.dim ? 'distance' : it.surface ? 'surface' : it.t]
    }
    fig = F.clean(fig) || fig
    const joined = !ev.altKey && !o.free && !modded(ev) && (o.fresh || o.isNew || o.moved) && joinUp(o)
    commit(o.before)
    draw()
    if (o.ask) {
      inspect()
      if (get(sel)?.t === 'key') {
        inspect(true)
        say('Write what each color means. Enter goes on to the next one.')
      } else typeAt(sel, { fresh: o.isNew })
      if (o.maths && typing) openFormula(typing.input, { words: true, at: ['', ''] })
      return
    }
    // a press on the words of a key writes there
    const row = o.kind === 'move' && !o.moved && !ev.shiftKey && get(sel)?.t === 'key' ? Key.rowAt(get(sel), toUnits(ev)) : -1
    inspect()
    if (row >= 0) return typeAt(sel, { row })
    if (o.name && o.moved) say(ev.pointerType === 'touch' ? 'The label and its thing move together. Rest your finger on the label first to move it alone.' : 'The label and its thing move together. Hold Shift to move only the one you drag.')
    if ((o.kind === 'name' || o.stays) && o.moved) say('The label stays where you put it. “Free label” lets it find its own place again.')
    if (o.fresh || o.kind === 'grow') placed(ev)
    // said the first few times on this device, then it is known
    const told = Number(stored(PREF.joined)) || 0
    if (joined && told < 3) {
      store(PREF.joined, String(told + 1))
      say('Joined. Move one and the other comes along. Alt while you drag takes them apart.')
    }
  }
  // what was put on a place of another thing is joined to it
  function joinUp(o) {
    const it = get(o.id || sel)
    // (a copy that lies on its original and was only pressed is not joined to it)
    const from = o.orig?.values().next().value
    const still = !o.isNew && from && ['x', 'y', 'x1', 'y1'].every((k) => from[k] === get(from.id)?.[k]) && JSON.stringify(from.pts) === JSON.stringify(get(from.id)?.pts)
    if (o.kind === 'move' && !still) return Boolean(Ties.startsFrom(fig, o.ids) | Ties.join(fig, o.ids))
    if (o.kind === 'handle' && o.h === 'tail') return Ties.startsFrom(fig, [o.id])
    if (o.kind !== 'handle' || !it) return false
    if (o.fresh) return 'x1' in it && Ties.join(fig, [it.id])
    return /^(p[12]|c\d+)$/.test(o.h) && Ties.join(fig, [it.id], o.h)
  }
  canvas.addEventListener('pointerup', lifted)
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
  // a wheel or a trackpad reports several times a frame: the view moves once
  let rolled = null
  canvas.addEventListener('wheel', (ev) => {
    ev.preventDefault()
    const k = ev.deltaMode === 1 ? 32 : ev.deltaMode === 2 ? 400 : 1
    if (!rolled) {
      rolled = { z: 0, x: 0, y: 0 }
      requestAnimationFrame(() => {
        const { z, x, y, at } = rolled
        rolled = null
        if (x || y) pan(x, y)
        if (z) zoomBy(Math.exp(z), at)
      })
    }
    // a pinch on a trackpad comes as small steps with Ctrl, a wheel as large ones
    if (ev.ctrlKey || ev.metaKey) (rolled.z -= Math.max(-120, Math.min(120, ev.deltaY * k)) * (Math.abs(ev.deltaY) < 40 ? 0.01 : 0.0018)), (rolled.at = { clientX: ev.clientX, clientY: ev.clientY })
    else if (ev.shiftKey && !ev.deltaX) rolled.x -= ev.deltaY * k
    else (rolled.x -= ev.deltaX * k), (rolled.y -= ev.deltaY * k)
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
    if (tool === 'select' && sel && itemAt({ target: under(ev, 0, 0), clientX: ev.clientX, clientY: ev.clientY }, toUnits(ev)) === sel) openSel()
  })
  canvas.addEventListener('pointerleave', () => {
    if (op?.kind === 'poly') {
      op.hover = null
      draw()
    }
  })
  function finishPoly(close = false) {
    const o = op
    op = null
    if (o?.t === 'curve' && o.pts.length > 1) {
      add({ t: 'pen', id: newId('pen'), pts: o.pts, ...(close === true ? { close: true } : {}) }, { label: false })
      return placed()
    }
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
  // Ctrl held a moment, not as a part of Ctrl+Z: the button of the tool in hand rolls over to its second one
  let ctrlTimer = 0
  const setCtrl = (on) => {
    clearTimeout(ctrlTimer)
    if (!on && later && !op) setTool('select')
    if (on === ctrl) return
    ctrl = on
    $('.fig-dialog').classList.toggle('ctrl', on)
    if (SECOND[tool] && !op) say(on ? SECOND[tool][3] : TOOL_HINT[tool] || '')
    if (!on && rubAt && op?.kind !== 'rub') (rubAt = null), drawOver()
  }
  const onCtrl = (e) => {
    if (away) return
    // Ctrl+G is the grapher here too
    if (e.type === 'keydown' && modded(e) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'g' && !e.target.closest?.('.palette')) {
      e.preventDefault()
      e.stopPropagation()
      return e.repeat || openGraph()
    }
    if (e.key !== 'Control' && e.key !== 'Meta') return setCtrl(false)
    clearTimeout(ctrlTimer)
    if (e.type === 'keyup') setCtrl(false)
    else ctrlTimer = setTimeout(setCtrl, 90, true)
  }
  const offCtrl = () => setCtrl(false)
  window.addEventListener('keydown', onCtrl, true)
  window.addEventListener('keyup', onCtrl, true)
  window.addEventListener('blur', offCtrl)
  const keys = (e) => {
    const at = root.contains(e.target) ? e.target : canvas
    const letter = e.key.toLowerCase()
    // a letter can't be written in a field for a number: there it picks a tool too
    const inField = (/^(INPUT|TEXTAREA|SELECT)$/.test(at.tagName) && !(at.type === 'number' && /^[a-z]$/.test(letter))) || Boolean(at.closest('.fig-formula'))
    const mod = e.ctrlKey || e.metaKey
    if (mod && e.key === 'Enter') {
      e.preventDefault()
      return finish(true)
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      if (typing) return setTool('select'), canvas.focus()
      if (root.querySelector('.fig-pop.on')) return showPop(''), canvas.focus()
      if (inField) return canvas.focus()
      if (op && op.kind !== 'poly') return cancelOp()
      if (op) {
        if (op.kind === 'poly' && op.pts.length >= 2) return finishPoly()
        op = null
        return draw()
      }
      if (making) return (making = null), drawOver()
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
    if (e.key === 'Tab' && at === canvas) {
      if (!fig.items.length) return
      e.preventDefault()
      const ids = fig.items.map((i) => i.id)
      const k = ids.indexOf(sel)
      pick(ids[(k + (e.shiftKey ? -1 : 1) + ids.length + (k < 0 && e.shiftKey ? 1 : 0)) % ids.length])
      draw()
      inspect()
      return say(F.describe({ ...fig, items: [get(sel)] })[0] || '')
    }
    // Ctrl+Shift+D never gets to the browser, which bookmarks all tabs with it. Held down it is one press: nobody sees
    // how many copies lie on each other
    if (mod && !e.altKey && e.shiftKey && letter === 'd') {
      e.preventDefault()
      return inField || op || e.repeat || commands.d(true)
    }
    if (inField) return
    if (mod && !e.altKey && !e.shiftKey && 'axcvd'.includes(letter)) {
      // Ctrl+V waits for the browser's own paste, which may bring a picture (onPaste)
      if (letter === 'v') return void (e.repeat || (pasteTimer = setTimeout(() => commands.v(), 80)))
      e.preventDefault()
      commands[letter]()
      // a picture that was copied before is not what the next Ctrl+V means
      if ('cx'.includes(letter) && clip) navigator.clipboard?.writeText(F.describe({ ...fig, items: clip.items }).join('\n')).catch(() => {})
      return
    }
    if (at.closest('button') && (e.key === 'Enter' || e.key === ' ')) return // it is pressed
    if (op?.byKey && !mod && (e.key === 'Enter' || [1, 3].some((k) => toolOf(tool)[k] === letter))) {
      e.preventDefault()
      return e.repeat || putDown()
    }
    if (op && op.kind !== 'poly') return
    if (mod) return
    const it = sel ? get(sel) : null
    if (e.key === ' ') {
      e.preventDefault()
      return setSpace(true)
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      if (op?.kind === 'poly') return finishPoly()
      if (it) return openSel()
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
      snapshot('nudge' + sels)
      for (const id of ids) Shape.shifted(get(id), dx, dy)
      return draw()
    }
    if (e.key.startsWith('Arrow')) {
      e.preventDefault()
      const by = F.UNIT * view.z * (e.shiftKey ? 0.5 : 2)
      return pan(...{ ArrowLeft: [by, 0], ArrowRight: [-by, 0], ArrowUp: [0, by], ArrowDown: [0, -by] }[e.key])
    }
    if (sels.length && '[]'.includes(e.key)) {
      e.preventDefault()
      return turnBy(e.key === ']' ? 1 : -1, e.repeat)
    }
    if (e.key.toLowerCase() === 'm' && !e.altKey) {
      e.preventDefault()
      return mirror(e.shiftKey)
    }
    if ('+=-−'.includes(e.key)) {
      e.preventDefault()
      if (!sels.length) return zoomBy('-−'.includes(e.key) ? 0.8 : 1.25)
      if (!it) return
      const before = JSON.stringify(fig)
      const held = Shape.riders(fig, it.id)
      const on = F.isBody(it) && Shape.seatOf(fig, it)
      if (!Shape.grow(it, '-−'.includes(e.key) ? -1 : 1)) return
      Shape.reseat(fig, it.id, held)
      if (on) Shape.seat(fig, it)
      commit(before, e.repeat)
      draw()
      return inspect()
    }
    if (/^\d$/.test(e.key) && !e.altKey) {
      e.preventDefault()
      return setLook(e.key)
    }
    if (e.key === '/') {
      e.preventDefault()
      return showParts()
    }
    if (e.key.length === 1 && !e.altKey) {
      if (e.shiftKey && !allKeys && TOOLS.some((x) => x[3] === letter)) return // the key of a rare part, which are off
      const rare = e.shiftKey && TOOLS.find((x) => x[3] === letter && inSet(x[0]))
      const t = rare || TOOLS.find((x) => x[1] === letter && inSet(x[0]))
      if (t) {
        e.preventDefault()
        canvas.focus()
        if (t[0] !== tool || tool === 'select') setTool(t[0])
        else if (!e.repeat) pressHere()
      }
    }
  }
  root.addEventListener('keydown', keys)
  const lost = (e) => {
    if (away || !strayKey(e, root)) return
    canvas.focus({ preventScroll: true })
    keys(e)
    if (e.defaultPrevented) e.stopPropagation()
  }
  window.addEventListener('keydown', lost, true)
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
      clip = { times: 0, ties: structuredClone(fig.ties), items: structuredClone(fig.items.filter((i) => ids.has(i.id) || ids.has(i.from) || ids.has(i.axes))) }
    },
    x() {
      if (!sels.length) return
      commands.c()
      clip.times = -1 // what was cut comes back where it was
      remove(sels)
    },
    v(here = false) {
      if (!clip) return
      const off = here ? 0 : ++clip.times
      const names = new Map(clip.items.map((i) => [i.id, newId(i.t)]))
      const copies = structuredClone(clip.items).map((i) => {
        i.id = names.get(i.id)
        // an arrow copied without its body starts where the body is
        if (i.from && names.has(i.from)) i.from = names.get(i.from)
        for (const k of ['axes', 'data']) if (names.has(i[k])) i[k] = names.get(i[k])
        return Shape.shifted(i, off, -off)
      })
      if (full(copies)) return false
      snapshot()
      const all = [...fig.items, ...copies]
      fig.items = all
      fig.ties = [...(fig.ties || []), ...Ties.copied(clip.ties, names)]
      fig = F.clean(fig) || fig
      setTool('select')
      pick(...copies.map((i) => i.id).filter(get))
      draw()
      inspect()
      return true
    },
    // here: exactly on the original. Nothing else shows that it is there, so it is said
    d(here = false) {
      const kept = clip
      commands.c()
      if (sels.length && commands.v(here) && here) {
        ringOnce()
        say('The copy lies exactly on the original and is selected.')
      }
      clip = kept
    },
  }

  // ---- buttons
  // what the grader reads, and the keys: one small panel at a time
  // "All parts": every tool with its picture, the subject's own groups first, and a field that finds one by its name
  // here, its English name, or a word for it. It is made when it is opened first, and stays.
  const parts = $('.fig-parts')
  let partsFor = ''
  const pictureOf = (id) => (ICONS[id] && !F.COMPONENTS.includes(id) ? icon(ICONS[id]) : onPaper(Tools.picture(id) || ''))
  const tile = (id) => `<button type="button" class="fig-tile" data-tool="${id}">${pictureOf(id)}<span>${esc(nameOf(id))}</span></button>`
  const partsLike = (typed) => Tools.search(typed, (id) => [nameOf(id), toolOf(id)[2], word(nameOf(id))], Tools.groupsFor(set).flatMap((g) => Tools.ALL[g]))
  const findParts = () => {
    const found = partsLike($('.fig-find').value)
    for (const s of parts.querySelectorAll('[data-of]')) s.hidden = Boolean(found)
    $('.fig-found').hidden = !found
    if (found) $('.fig-found').innerHTML = found.length ? found.slice(0, 24).map(tile).join('') : '<p class="muted">No part by that name. The pen draws anything.</p>'
  }
  const take = (id) => {
    showPop('')
    setTool(id)
    canvas.focus()
  }
  const part = (id) => ({ id, name: nameOf(id), picture: pictureOf(id) })
  const catalog = {
    groups: () => Tools.groupsFor(set).map((g) => ({ name: g, parts: Tools.ALL[g].map(part) })),
    find: (typed) => partsLike(typed)?.map(part) || null,
    take,
  }
  function showParts(group = '') {
    showPop('')
    const now = `${set}${night()}`
    if (partsFor !== now) {
      partsFor = now
      $('.fig-all').innerHTML = `<div class="fig-tiles fig-found" hidden></div>${Tools.groupsFor(set).map((g) => `<section data-of="${esc(g)}"><h3>${esc(g)}</h3><div class="fig-tiles">${Tools.ALL[g].map(tile).join('')}</div></section>`).join('')}`
    }
    $('.fig-find').value = ''
    findParts()
    parts.classList.add('on')
    for (const b of root.querySelectorAll('.fig-tool[data-parts]')) b.setAttribute('aria-expanded', 'true')
    const at = group && parts.querySelector(`[data-of="${CSS.escape(group)}"]`)
    parts.scrollTop = at ? at.offsetTop - 62 : 0
    if (matchMedia('(pointer: fine)').matches) $('.fig-find').focus({ preventScroll: true })
  }
  $('.fig-find').addEventListener('input', findParts)
  parts.addEventListener('keydown', (e) => {
    const tiles = [...parts.querySelectorAll('.fig-tile')].filter((b) => b.offsetParent)
    const k = tiles.indexOf(document.activeElement)
    if (e.key === 'Enter' && k < 0 && !e.ctrlKey && !e.metaKey) {
      e.preventDefault()
      e.stopPropagation()
      if ($('.fig-find').value.trim()) tiles[0]?.click()
      return
    }
    const across = tiles.filter((b) => b.offsetTop === tiles[Math.max(0, k)]?.offsetTop && b.parentNode === tiles[Math.max(0, k)].parentNode).length || 1
    const by = { ArrowDown: k < 0 ? 1 : across, ArrowUp: -across, ...(k < 0 ? {} : { ArrowRight: 1, ArrowLeft: -1 }) }[e.key]
    if (!by) return
    e.preventDefault()
    e.stopPropagation()
    if (k + by < 0) return $('.fig-find').focus()
    tiles[Math.min(tiles.length - 1, k + by)]?.focus()
  })
  function showPop(name) {
    endNaming()
    parts.classList.remove('on')
    $('.fig-temps').classList.remove('on')
    for (const b of root.querySelectorAll('.fig-tool[data-parts]')) b.setAttribute('aria-expanded', 'false')
    for (const b of root.querySelectorAll('[data-pop]')) {
      b.setAttribute('aria-expanded', String(b.dataset.pop === name))
      $('.fig-' + b.dataset.pop).classList.toggle('on', b.dataset.pop === name)
    }
  }
  nameField.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.ctrlKey || e.metaKey) return
    e.preventDefault()
    e.stopPropagation()
    endNaming()
    canvas.focus()
  })
  root.addEventListener('click', (e) => {
    if (named && !savedCard.contains(e.target)) endNaming()
    const temp = e.target.closest('[data-temp]')?.dataset
    if (temp) return templateAct(temp.temp, temp.id)
    const t = e.target.closest('[data-tool]')
    if (t) return take(t.dataset.tool)
    const of = e.target.closest('[data-parts]')
    if (of) return of.matches('.fig-tool') && parts.classList.contains('on') ? (showPop(''), canvas.focus()) : showParts(of.dataset.parts)
    const on = e.target.closest('[data-group], [data-seg], [data-tog], [data-extra], [data-set], [data-rad], [data-look], [data-lock], [data-mark], [data-vec]')?.dataset
    if (on?.group) {
      showPop('') // the parts that were opened from a row go with it
      setShelf(on.group === shelf ? '' : on.group)
      store(PREF.open, shelf || '-')
      return $(`[data-group="${on.group}"]`).focus()
    }
    const pop = e.target.closest('[data-pop]')?.dataset.pop
    if (pop || !e.target.closest('.fig-pop')) showPop(pop && !$('.fig-' + pop).classList.contains('on') ? pop : '')
    if (pop) return
    if (on?.seg) {
      const it = get(sel)
      snapshot()
      if (Number(on.v)) it[on.seg] = Number(on.v)
      else delete it[on.seg]
      return draw(), inspect()
    }
    if (on?.tog) {
      snapshot()
      const it = get(sel)
      if (it[on.tog]) delete it[on.tog]
      else it[on.tog] = true
      fig = F.clean(fig) || fig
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
    if (on?.vec) return setVector(on.vec === '1')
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
    if (a === 'partsoff' || a === 'tempsoff' || a === 'named') return showPop(''), canvas.focus()
    if (a === 'keep') return keepTemplate()
    if (a === 'over') return replaceOld(e.target.closest('[data-fig]').dataset.id)
    if (a === 'temps') return showPop(''), allTemplates(), $('.fig-temps').classList.add('on')
    if (a === 'shelfoff') return setShelf(''), store(PREF.open, '-'), canvas.focus()
    if (a === 'left' || a === 'rightturn') return turnBy(a === 'left' ? 1 : -1)
    if (a === 'flip' || a === 'flipdown') return mirror(a === 'flipdown')
    if (a === 'undo') return step(undo, redo)
    if (a === 'redo') return step(redo, undo)
    const kd = e.target.closest('[data-keylook], [data-keyout]')?.dataset
    if (kd?.keylook) return changeKey((it) => {
      const r = it.rows[Number(kd.keylook)]
      const { c, d } = Key.nextLook(it.rows, r) || r
      it.rows[Number(kd.keylook)] = { ...r, c, d }
    })
    if (kd?.keyout) return changeKey((it) => {
      const [r] = it.rows.splice(Number(kd.keyout), 1)
      it.hid = [...(it.hid || []), Key.lookOf(r)]
    })
    if (a === 'keyadd') {
      const it = get(sel)
      // a color of the figure whose row was taken out comes back first
      const out = F.looksOf(fig).find((u) => !it.rows.some((r) => Key.lookOf(r) === Key.lookOf(u)))
      const more = it.rows.length < Key.MAX_ROWS && (out || Key.nextLook(it.rows))
      if (!more) return say('Every color has its row already.')
      changeKey((k) => {
        k.rows.push({ ...more, own: 1 })
        k.hid = (k.hid || []).filter((x) => x !== Key.lookOf(more))
      })
      return typeAt(sel, { row: get(sel).rows.length - 1 })
    }
    if (a === 'corners') return nameAll(get(sel), 'names')
    if (a === 'sides') return nameAll(get(sel), 'sides')
    if (a === 'edges') {
      const it = get(sel)
      snapshot()
      it.la = ['box', 'pyramid', 'prism'].includes(it.kind) ? 'a' : 'r'
      if (it.kind === 'box') Object.assign(it, { lb: 'b', lh: 'c' })
      else if (it.kind !== 'sphere') it.lh = 'h'
      if (it.kind === 'prism') it.lb = 'b'
      return draw(), inspect()
    }
    if (a === 'graph') return openGraph(sel)
    if (a === 'cancel') return finish(false)
    if (a === 'done') return finish(true)
    if (a === 'delete' && sels.length) return remove(sels)
    if (a === 'copies') return commands.d(e.shiftKey)
    if (a === 'comps') {
      // the components of what is selected: along x and y of the figure's own directions, level and upright without them
      const arrows = sels.map(get).filter((x) => x.t === 'arrow')
      const off = arrows.every((x) => x.parts)
      snapshot()
      for (const x of arrows) off ? delete x.parts : (x.parts ||= 3)
      if (!off) say(fig.items.some((i) => i.kind === 'directions') ? 'Turn “Directions x and y”: the components follow it.' : 'Add “Directions x and y” (press /) and turn it: the components follow it.')
      return draw(), inspect(), canvas.focus()
    }
    if (a === 'freename') {
      snapshot()
      delete get(sel).lp
      draw()
      return inspect()
    }
    if (a === 'apart') {
      snapshot()
      for (const id of sels) Ties.release(fig, [id])
      draw()
      say('Taken apart. Each one moves by itself again.')
      return inspect()
    }
    if (a === 'in' || a === 'out') return zoomBy(a === 'in' ? 1.25 : 0.8)
    if (a === 'fitview') return wholeView(), draw()
    if (a === 'fit') return fitLine()
    if (a === 'last' && offer) {
      snapshot()
      fig = F.clean(offer)
      stood = new Map() // (another drawing: nothing of it has moved)
      n = fig.items.length
      offer = null
      pick()
      if (!view.mine) wholeView()
      draw()
      inspect()
      return canvas.focus()
    }
    const s = e.target.closest('[data-starter], [data-own]')
    if (s) {
      const own = mine.list()[s.dataset.own]
      const st = own || STARTERS.find((x) => x.id === s.dataset.starter)
      if (!st) return
      showPop('')
      snapshot()
      const { rad } = fig
      fig = F.clean(st.fig) || { v: 1, w: 16, h: 10, items: [] }
      stood = new Map() // (another drawing: nothing of it has moved)
      delete fig.crop // (what was shown of it: the whole page is here again)
      if (rad && !own) fig.rad = true
      madeOf = s.dataset.own || ''
      if (F.picturesOfFigure(fig).length) picturesOf(fig).then(() => root.isConnected && draw(), () => {})
      if (fig.items.length === 1 && fig.items[0].t === 'poly') pick(fig.items[0].id)
      n = fig.items.length
      setShelf(usualShelf())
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
    endNaming()
    if (op?.byKey) save ? putDown() : cancelOp()
    if (op?.kind === 'poly') finishPoly()
    if (save) roomForAll()
    const out = save ? F.clean(fig) : null
    if (save && !out) return say('The figure is empty: draw something first, or Cancel.')
    flushDraft()
    if (out) keepDraft(from, out)
    window.removeEventListener('pagehide', flushDraft)
    window.removeEventListener('keydown', lost, true)
    window.removeEventListener('keydown', onCtrl, true)
    window.removeEventListener('keyup', onCtrl, true)
    window.removeEventListener('blur', offCtrl)
    clearTimeout(ctrlTimer)
    window.removeEventListener('paste', onPaste, true)
    clearTimeout(sayTimer)
    sized.disconnect()
    mine.hear(null)
    low.disconnect()
    themed.disconnect()
    root.classList.add('closing', ...(out && !still() ? ['home'] : []))
    document.documentElement.classList.remove('fig-open')
    release()
    const gone = () => root.remove()
    if (back?.focus) quietly(back)
    const kept = out && cropped(out)
    done(kept)
    if (!kept) return setTimeout(gone, 160)
    fliesHome($('.fig-dialog'), encodeURIComponent(F.toJson(kept)), gone)
  }

  if (F.picturesOfFigure(fig).length) picturesOf(fig).then(() => root.isConnected && draw(), () => {})
  toolBar()
  if (!existing) drawTemplates(), void mine.pull()
  setTool('select')
  inspect()
  wholeView()
  draw()
  const sized = new ResizeObserver(() => {
    if (!view.mine) wholeView()
    draw()
  })
  sized.observe(canvas)
  // the panel ends over the dock, however high that is
  const low = new ResizeObserver(([e]) => root.style.setProperty('--fig-low', `${Math.round(e.target.offsetHeight)}px`))
  low.observe($('.fig-tools'))
  const themed = new MutationObserver(() => (toolBar(), draw()))
  themed.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  window.addEventListener('pagehide', flushDraft)
  // at once, or a quick Esc still goes to the answer behind; and once more, as the press that opened it may take it back
  const enter = () => root.contains(document.activeElement) || (fig.items.length || existing ? canvas : root.querySelector('.fig-starter'))?.focus()
  enter()
  requestAnimationFrame(enter)
  for (const box of [$('.fig-side'), $('.fig-insp')]) follow(box, { quiet: 600, arrive: box !== $('.fig-insp') })
  // the dock doesn't glide and the window doesn't grow as it opens: both lost frames on a real graphics card
  const leave = () => {
    if (away) grapher.leave()
    if (op && op.kind !== 'poly') cancelOp()
    if (changed()) finish(true)
    if (open) finish(false)
  }
  return { root, leave, catalog, away: () => away }
}
