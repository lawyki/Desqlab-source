// The tools of the 3D builder (public/spaceui.js) and what each makes of the places and things it is given: no DOM.
// A tool asks for one thing after the other (next) and then says what comes into the scene (make). What it makes hangs
// on what was pressed, so it follows when that is moved (public/space.js).

import * as S from './space.js'
import { numberOf } from './spaceread.js'

const DOT = (x, y) => `<circle cx="${x}" cy="${y}" r="1.3" fill="currentColor" stroke="none"/>`
const TILE = '<path d="M4.5 4.5H15l-3.5 7H1z"/>'
// key: the same letters as in the graph and the figure builder, for the common ones only
export const TOOLS = {
  select: { name: 'Select', key: 'V', icon: '<path d="M4 2.5v10l3-3 2 4.5 1.6-.7-2-4.4H13z"/>' },
  point: { name: 'Point', key: 'P', icon: '<circle cx="8" cy="8" r="2.4" fill="currentColor"/>' },
  segment: { name: 'Segment', key: 'L', icon: `<path d="M3.5 12.5l9-9"/>${DOT(3.5, 12.5)}${DOT(12.5, 3.5)}` },
  line: { name: 'Line', key: 'I', icon: `<path d="M1.5 14.5l13-13"/>${DOT(5, 11)}${DOT(11, 5)}` },
  ray: { name: 'Ray', icon: `<path d="M3.5 12.5l11-11"/>${DOT(3.5, 12.5)}${DOT(9.5, 6.5)}` },
  vector: { name: 'Vector', key: 'A', icon: '<path d="M3 13 12.5 3.5M8 3.5h4.5V8"/>' },
  plane: { name: 'Plane', key: 'E', icon: `${TILE}${DOT(5.5, 9)}${DOT(8, 6.5)}${DOT(10.5, 9.5)}` },
  perp: { name: 'Perpendicular', icon: '<path d="M4 8.5h11l-3 5H1zM8 11V2M8 8.5h2v2.3"/>' },
  par: { name: 'Parallel', icon: '<path d="M4 9.5h11l-3 4.5H1zM4 2.5h11L12 7H1z"/>' },
  tan: { name: 'Tangent', icon: '<circle cx="8" cy="10" r="4"/><path d="M4.5 3.5H14L11.5 6H2z"/>' },
  half: { name: 'Bisector plane', icon: `<path d="M2 8h12"/><path d="M6.5 4.5 9.5 2v9.5L6.5 14z"/>${DOT(2, 8)}${DOT(14, 8)}` },
  meet: { name: 'Meet', icon: '<path d="M2 5l9 6M2 11l9-6"/><circle cx="6.5" cy="8" r="2" fill="currentColor"/>' },
  section: { name: 'Section', key: 'X', icon: '<path d="M8 1.8 3 12.5l5 2 5-2z"/><path d="M1.5 9.8l9.5 1.5 3.5-3L5.5 7z" fill="currentColor" fill-opacity=".25"/>' },
  net: { name: 'Net', key: 'U', icon: '<path d="M6 6h4v4H6zM6 6V2h4v4M6 10v4h4v-4M6 6H2v4h4M10 6h4v4h-4"/>' },
  measure: { name: 'Measure', key: 'M', icon: '<path d="M1.8 10.8l9-9 3.4 3.4-9 9zM4.5 8.2 6 9.7M6.7 6l1.5 1.5M8.9 3.8l1.5 1.5"/>' },
  angle: { name: 'Angle', key: 'N', icon: '<path d="M13.5 12.5h-11L11 4M8 12.5a6 6 0 0 0-1.6-3.9"/>' },
  gap: { name: 'Distance', icon: '<path d="M2.5 4v8M13.5 4v8M3 8h10M5 6 3 8l2 2M11 6l2 2-2 2"/>' },
  text: { name: 'Text', key: 'T', icon: '<path d="M4 4h8M8 4v9"/>' },
  box: { name: 'Box', key: 'B', icon: '<path d="M2 6h8.5v7.5H2zM2 6l3-3h8.5l-3 3M13.5 3v7.5l-3 3"/>' },
  cube: { name: 'Cube', icon: '<path d="M8 2l5.2 3v6L8 14l-5.2-3V5zM8 8v6M8 8l5.2-3M8 8 2.8 5"/>' },
  prism: { name: 'Prism', icon: '<path d="M4 4l3-2h3.5L13 4l-2.5 2h-4zM4 4v8l2.5 2h4l2.5-2V4M6.5 6v8M10.5 6v8"/>' },
  pyramid: { name: 'Pyramid', icon: '<path d="M8 2 2 11l5 3 7-4zM8 2 7 14"/>' },
  tetra: { name: 'Tetrahedron', icon: '<path d="M8 2 2 12l7.5 2L14 10zM8 2l1.5 12"/>' },
  cylinder: { name: 'Cylinder', icon: '<ellipse cx="8" cy="4" rx="4.5" ry="1.8"/><path d="M3.5 4v8c0 1 2 1.8 4.5 1.8s4.5-.8 4.5-1.8V4"/>' },
  cone: { name: 'Cone', icon: '<path d="M8 2 3.2 12c0 1 2.2 1.8 4.8 1.8s4.8-.8 4.8-1.8z"/>' },
  sphere: { name: 'Sphere', icon: '<circle cx="8" cy="8" r="5.7"/><path d="M2.3 8c0 1.2 2.5 2.2 5.7 2.2s5.7-1 5.7-2.2"/>' },
  raise: { name: 'Raise', icon: '<path d="M4 10.5h10l-3 4H1zM8 9V2M5.8 4 8 1.8 10.2 4"/>' },
  poly: { name: 'Polygon', key: 'G', icon: '<path d="M8 2.5 13.5 7l-2.2 6H4.7L2.5 7z"/>' },
  path: { name: 'Path', icon: `<path d="M2.5 12 6 4l4 7 3.5-7"/>${DOT(2.5, 12)}${DOT(13.5, 4)}` },
  circle: { name: 'Circle', key: 'C', icon: `<circle cx="8" cy="8" r="5.5"/>${DOT(8, 8)}` },
  circle3: { name: 'Circle through 3 points', icon: `<circle cx="8" cy="8" r="5.5"/>${DOT(3.2, 5.3)}${DOT(12.8, 5.3)}${DOT(8, 13.5)}` },
  arc: { name: 'Arc', icon: `<path d="M2.5 11.5a6.5 6.5 0 0 1 11 0"/>${DOT(2.5, 11.5)}${DOT(13.5, 11.5)}` },
  ellipse: { name: 'Ellipse', icon: `<ellipse cx="8" cy="8" rx="6.3" ry="4"/>${DOT(4.5, 8)}${DOT(11.5, 8)}` },
  parabola: { name: 'Parabola', icon: `<path d="M3 2.5c1.5 12 8.5 12 10 0M2 14h12"/>${DOT(8, 8.5)}` },
  hyperbola: { name: 'Hyperbola', icon: '<path d="M2.5 2c4.5 4 4.5 8 0 12M13.5 2c-4.5 4-4.5 8 0 12"/>' },
  curve: { name: 'Curve in space', icon: '<path d="M4 14c10-1 9-4 4-4s-5-3 1-3 5-3-1-4.5"/>' },
  surface: { name: 'Surface', icon: '<path d="M1.5 10c2-5 4.5-5 6.5-2.5s4.5 2.5 6.5-2.5M1.5 10l1.5 3c2-4 4-4 5.5-2s4 2 6-3l0-3"/>' },
  turned: { name: 'Turn a curve', icon: '<path d="M8 1.5v13" stroke-dasharray="1.8 1.6"/><path d="M11 3c-1 3 3 5 1.5 9M5 3c1 3-3 5-1.5 9M3.5 12c0 1.2 2 2 4.5 2s4.5-.8 4.5-2"/>' },
  mid: { name: 'Midpoint', icon: '<path d="M2.5 13.5l11-11"/><circle cx="8" cy="8" r="2" fill="currentColor"/>' },
  mirror: { name: 'Mirror', icon: '<path d="M8 1.5v13" stroke-dasharray="1.8 1.6"/><path d="M6 4v8H1.5zM10 4v8h4.5z"/>' },
  turn: { name: 'Turn', icon: '<path d="M3 8a5 5 0 1 1 1.6 3.6M3 4v4h4"/>' + DOT(8, 8) },
  shift: { name: 'Shift', icon: '<path d="M1.5 6.5h5v5h-5zM9.5 9h5M12.5 7l2 2-2 2"/>' },
  scale: { name: 'Enlarge', icon: `<path d="M4 9h3v3H4zM8.5 3H14v5.5H8.5z"/>${DOT(1.5, 14)}<path d="M1.5 14 14 8.5M1.5 14l7-11" stroke-dasharray="1.5 1.5"/>` },
}
export const PULLED = ['box', 'cube', 'prism', 'pyramid', 'tetra', 'cylinder', 'cone', 'sphere'] // pressed and pulled out
export const WRITTEN = ['surface', 'curve', 'turned'] // begun with a formula, not with a press
// two rows in sight: what one measures and joins with, and what one draws
export const ROWS = [
  [['select', 'point'], ['segment', 'line', 'vector', 'plane'], ['perp', 'par', 'meet'], ['section', 'net'], ['measure', 'angle', 'gap', 'text']],
  [['box', 'prism', 'pyramid', 'cylinder', 'cone', 'sphere'], ['poly', 'circle'], ['mirror', 'turn', 'shift', 'scale']],
]
export const GROUPS = {
  'Points and lines': ['point', 'mid', 'segment', 'line', 'ray', 'vector'],
  Solids: ['cube', 'box', 'prism', 'pyramid', 'tetra', 'cylinder', 'cone', 'sphere', 'raise', 'net'],
  Planes: ['plane', 'perp', 'par', 'half', 'tan', 'section', 'meet'],
  'Shapes and curves': ['poly', 'path', 'circle', 'circle3', 'arc', 'ellipse', 'parabola', 'hyperbola', 'curve'],
  Surfaces: ['surface', 'turned'],
  'Move and mirror': ['mirror', 'turn', 'shift', 'scale'],
  'Measure and write': ['measure', 'angle', 'gap', 'text'],
}

// words that mean something else on other pages (public/i18n-fi.js): their Finnish in space
export const HERE = { Line: 'Suora', Ray: 'Puolisuora', Circle: 'Ympyrä', Perpendicular: 'Kohtisuora', Plane: 'Taso', Meet: 'Leikkaa', Section: 'Leikkaus', Net: 'Levityskuva', Measure: 'Mittaa', Distance: 'Etäisyys', Raise: 'Nosta', Path: 'Reitti', Surface: 'Pinta', Mirror: 'Peilaa', Turn: 'Kierrä', Shift: 'Siirrä', Enlarge: 'Suurenna', Curve: 'Käyrä', Solid: 'Kappale', Planes: 'Tasot', Solids: 'Kappaleet', Surfaces: 'Pinnat', Corner: 'Viisto', Front: 'Edestä', Side: 'Sivulta', Top: 'Ylhäältä', Floor: 'Pohja', Drawing: 'Piirros', 'Points and lines': 'Pisteet ja suorat' }

// ---------------------------------------------------------------- what a tool asks for next
const PLACES = { segment: 2, line: 2, ray: 2, vector: 2, plane: 3, half: 2, circle: 2, circle3: 3, arc: 3, ellipse: 3, parabola: 3, hyperbola: 3 }
const round = (s) => s.t === 'solid' && s.round === 'sphere'
const skin = (s) => s.t === 'solid' || s.t === 'mesh'
const movable = (s) => ['point', 'line', 'plane', 'solid', 'path'].includes(s.t)
const flat = (s) => s.t === 'path' && s.closed && s.n && (s.corners || s.r)
const sized = (s, it) => s.t === 'solid' || (s.t === 'line' && s.kind !== 'line' && s.kind !== 'ray') || (s.t === 'path' && Boolean(s.area)) || (s.t === 'mesh' && Boolean(s.volume)) || it?.t === 'point'
const SAY = {
  point: ['Press on the floor and pull up for the height.'],
  segment: ['Press where it begins. Corners and points catch it.', 'Press where it ends.'],
  line: ['Press two points of the line.', 'Press the second point.'],
  ray: ['Press where the ray begins.', 'Press a point it goes through.'],
  vector: ['Press where it begins. Corners and points catch it.', 'Press where it ends.'],
  plane: ['Press three points. Corners and the middles of edges catch them.', 'Press the second point.', 'Press the third point.'],
  half: ['Press two points: the plane goes through their middle, square to them.', 'Press the second point.'],
  circle: ['Press the center.', 'Press a point of the circle.'],
  circle3: ['Press three points of the circle.', 'Press the second point.', 'Press the third point.'],
  arc: ['Press where the arc begins.', 'Press a point on the way.', 'Press where it ends.'],
  ellipse: ['Press the first focus.', 'Press the second focus.', 'Press a point of the curve.'],
  hyperbola: ['Press the first focus.', 'Press the second focus.', 'Press a point of the curve.'],
  parabola: ['Press the focus.', 'Press a point of the directrix.', 'Press another point of the directrix.'],
  poly: ['Press the corners, and the first one again to close it.'],
  path: ['Press the points of the path, and the last one again to end it.'],
  perp: ['Press a plane, a face, an edge or a line.', 'Press the point it goes through.'],
  par: ['Press a plane, a face, an edge or a line.', 'Press the point it goes through.'],
  tan: ['Press a sphere or a surface where the plane should touch it.'],
  meet: ['Press the first of two things that meet.', 'Press the second one.'],
  section: ['Press a solid or a surface to cut it.', 'Press the plane that cuts it.'],
  net: ['Press a solid to unfold it.'],
  measure: ['Press a solid, a segment, a polygon or a section to write its size.'],
  angle: ['Press three points, the corner second, or two lines or faces.', 'Press the corner of the angle.', 'Press the third point.', 'Press the second line or face.'],
  gap: ['Press the first of two points, lines or planes.', 'Press the second one.'],
  text: ['Press where the text goes.'],
  mid: ['Press a segment or an edge, or two points.', 'Press the second point.'],
  raise: ['Press a polygon or a circle to pull a solid out of it.'],
  mirror: ['Press what is mirrored.', 'Press a plane, a line or a point to mirror it in.'],
  turn: ['Press what is turned.', 'Press the line it turns round. The axes are lines too.'],
  shift: ['Press what is moved.', 'Press a vector or an edge, or where the move begins.', 'Press where the move ends.'],
  scale: ['Press what is enlarged.', 'Press the center.'],
}
const PULL = 'Press where its middle stands and pull out its size.'
const say = (tool, k) => (SAY[tool] ? SAY[tool][Math.min(k, SAY[tool].length - 1)] : PULLED.includes(tool) ? PULL : '')

// picks: what has been pressed. -> null when that is all, else { want, only, say }.
// want: 'place' (free: also a new one on the floor), 'spot' (one that is there), 'line', 'plane', 'any', in this order
export function next(tool, picks, { planes = 0 } = {}) {
  const n = picks.length
  const kind = (k) => picks[k]?.kind
  const ask = (want, only, k = n) => ({ want, only, say: say(tool, k) })
  if (PLACES[tool]) return n < PLACES[tool] ? ask(['place']) : null
  switch (tool) {
    case 'poly':
    case 'path':
    case 'point':
    case 'text':
      return n && tool !== 'poly' && tool !== 'path' ? null : ask(['place'])
    case 'perp':
    case 'par':
      return n === 0 ? ask(['line', 'plane']) : n === 1 ? ask(['place']) : null
    case 'tan':
      return n ? null : ask(['any'], (s) => round(s) || s.t === 'mesh')
    case 'meet':
      return n < 2 ? ask(['line', 'any'], (s) => s.t === 'plane' || skin(s)) : null
    case 'section':
      return n === 0 ? ask(['any'], skin) : n === 1 && planes > 1 ? ask(['any'], (s) => s.t === 'plane') : null
    case 'net':
      return n ? null : ask(['any'], (s) => s.t === 'solid')
    case 'measure':
      return n ? null : ask(['any'], sized)
    case 'raise':
      return n ? null : ask(['any'], flat)
    case 'angle':
      if (!n) return ask(['spot', 'line', 'plane'])
      if (kind(0) === 'place') return n < 3 ? ask(['place']) : null
      return n < 2 ? ask(['line', 'plane'], null, 3) : null
    case 'gap':
      return n < 2 ? ask(['spot', 'line', 'plane']) : null
    case 'mid':
      return n === 0 ? ask(['spot', 'line', 'place'], (s) => s.kind !== 'line') : n === 1 && kind(0) === 'place' ? ask(['place']) : null
    case 'mirror':
      return n === 0 ? ask(['any'], movable) : n === 1 ? ask(['spot', 'line', 'plane']) : null
    case 'turn':
      return n === 0 ? ask(['any'], movable) : n === 1 ? ask(['line']) : null
    case 'shift':
      return n === 0 ? ask(['any'], movable) : n === 1 ? ask(['spot', 'line', 'place'], (s) => s.kind !== 'line') : n === 2 && kind(1) === 'place' ? ask(['place']) : null
    case 'scale':
      return n === 0 ? ask(['any'], movable) : n === 1 ? ask(['place']) : null
  }
  return null
}

// ---------------------------------------------------------------- names
const LETTERS = [...'ABCDEFGHKLMNPQRSTUVW', ...Array.from({ length: 60 }, (_, i) => `P${i + 1}`)]
export function freeNames(scene, n = 1) {
  const used = new Set(scene.flatMap((i) => [i.name, ...(i.names || [])]))
  return LETTERS.filter((l) => !used.has(l)).slice(0, n)
}
export const planeName = (scene) => [...'αβγδεζηθκλμ'].find((l) => !scene.some((i) => i.name === l)) || ''
const imageName = (name) => (name ? `${name}'` : undefined)

// ---------------------------------------------------------------- what comes into the scene
const NONE = { same: 'These are the same place. Press different ones.', line: 'These stand on one line, so they don’t fix a plane.', flat: 'These corners don’t lie in one plane.', none: 'These two don’t meet.', even: 'These two are parallel, so there is no angle between them.', full: 'The drawing is full: remove something first.' }
// picks -> { add: [things], sel: id } or { say: why not }. id(): a new name for a thing.
export function make(tool, picks, scene, id) {
  const refs = picks.map((p) => p.ref)
  const G = S.solve(scene)
  const one = (t, o) => done([{ id: id(), t, ...o }])
  const done = (list) => {
    const all = S.cleanScene([...scene, ...list])
    if (all.length < scene.length + list.length) return { say: NONE.full }
    const shapes = S.solve(all)
    if (list.some((i) => !shapes.get(i.id))) return { say: NONE.none }
    return { add: list, sel: list.at(-1).id }
  }
  if (PLACES[tool] || tool === 'poly' || tool === 'path') {
    const p = refs.map((r) => G.place(r))
    if (p.some((a, i) => p.some((b, j) => j < i && S.len(S.sub(a, b)) < 1e-6))) return { say: NONE.same }
    const bent = p.length > 2 && S.len(S.cross(S.sub(p[1], p[0]), S.sub(p[2], p[0]))) < 1e-9
    if (bent && ['plane', 'circle3', 'arc'].includes(tool)) return { say: NONE.line }
  }
  switch (tool) {
    case 'segment':
    case 'line':
    case 'ray':
    case 'vector':
      return one(tool, { pts: refs })
    case 'plane':
      return one('plane', { pts: refs, name: planeName(scene) })
    case 'half':
      return one('plane', { by: 'half', pts: refs, name: planeName(scene) })
    case 'circle':
      return one('circle', { pts: refs, n: levelOf(...refs.map((r) => G.place(r))) })
    case 'circle3':
      return one('circle', { pts: refs })
    case 'arc':
      return one('arc', { pts: refs })
    case 'ellipse':
    case 'parabola':
    case 'hyperbola':
      return one('conic', { kind: tool, pts: refs })
    case 'path':
      return refs.length < 2 ? { say: NONE.none } : one('poly', { pts: refs, open: true })
    case 'poly': {
      const s = refs.length > 2 && S.solve([...scene, { id: 'q', t: 'poly', pts: refs }]).get('q')
      return s?.flat ? one('poly', { pts: refs }) : { say: refs.length > 2 ? NONE.flat : NONE.none }
    }
    case 'point': {
      const [r] = refs
      const hangs = Array.isArray(r) && typeof r[0] === 'string'
      return one('point', { name: freeNames(scene)[0], ...(hangs ? { on: r } : { p: r }), ...(!hangs && r[2] && { drop: true }) })
    }
    case 'text':
      return one('text', { at: refs[0], s: 'Text' })
    case 'mid':
      return one('point', { name: freeNames(scene)[0], ...(picks[0].kind === 'line' ? { on: typeof refs[0] === 'string' ? [refs[0], 'e', 0, 0.5] : [...refs[0], 0.5] } : { of: refs }) })
    case 'perp':
    case 'par': {
      const plane = picks[0].kind === 'plane'
      const t = plane === (tool === 'par') ? 'plane' : 'line'
      return one(t, { by: tool, to: refs[0], at: refs[1], ...(t === 'plane' && { name: planeName(scene) }) })
    }
    case 'tan': {
      const { s, p, ref } = picks[0]
      const at = p.map((v) => Math.round(v * 2) / 2 + 0)
      return one('plane', { by: 'tan', to: ref, at: s.f ? [at[0], at[1], 0] : p.map((v) => Math.round(v * 100) / 100), name: planeName(scene) })
    }
    case 'meet':
      return meeting(picks, scene, id, done)
    case 'mirror': {
      const by = { place: 'point', line: 'line', plane: 'plane' }[picks[1].kind]
      return image(picks, scene, id, done, { by, ...(by === 'line' && { v: 180 }) })
    }
    case 'turn':
      return image(picks, scene, id, done, { by: 'line', v: 90 })
    case 'scale':
      return image(picks, scene, id, done, { by: 'scale', v: 2 })
    case 'shift': {
      if (picks[1].kind === 'line') return image(picks, scene, id, done, { by: 'shift' })
      const arrow = { id: id(), t: 'vector', pts: refs.slice(1) }
      return image([picks[0], { ref: arrow.id }], [...scene, arrow], id, (l) => done([arrow, ...l]), { by: 'shift' })
    }
    case 'angle': {
      const made = one('angle', picks[0].kind === 'place' ? { pts: refs } : { of: refs })
      if (picks[0].kind === 'place') return made.say ? { say: NONE.same } : made
      return made.say || S.solve([...scene, ...made.add]).get(made.sel).deg < 1e-6 ? { say: NONE.even } : made
    }
    case 'gap':
      return one('gap', { of: refs })
    case 'raise':
      return one('solid', { kind: 'raise', of: refs[0], h: 3 })
    case 'curve':
      return one('curve', { f: ['2\\cos t', '2\\sin t', '\\frac{t}{4}'], from: 0, to: 12.566371 })
    case 'turned':
      return one('turn', { f: '\\sqrt{x}', axis: 'x', from: 0, to: 4, a: 1 })
  }
  return { say: '' }
}
// a circle lies level unless its two places say otherwise
function levelOf(a, b) {
  const v = S.sub(b, a).map(Math.abs)
  if (v[2] < 1e-6 || v[0] + v[1] > 1e-6 + v[2] * 40) return 'z'
  return v[0] < v[1] ? 'x' : 'y'
}
function image([what, to], scene, id, done, how) {
  const it = scene.find((i) => i.id === what.ref)
  return done([{ id: id(), t: 'image', of: what.ref, to: to.ref, ...how, ...(it?.name && { name: imageName(it.name) }) }])
}
function meeting([a, b], scene, id, done) {
  if (JSON.stringify(a.ref) === JSON.stringify(b.ref)) return { say: NONE.same }
  if (b.kind === 'line') [a, b] = [b, a]
  const names = freeNames(scene, 6)
  if (a.kind === 'line') {
    const n = S.piercings(a.s, b.s).length
    return n ? done(Array.from({ length: n }, (_, i) => ({ id: id(), t: 'point', meet: [a.ref, b.ref], i, name: names[i] }))) : { say: NONE.none }
  }
  if (a.kind === 'plane' && b.kind === 'plane') return done([{ id: id(), t: 'line', by: 'meet', of: [a.ref, b.ref] }])
  if (b.kind === 'plane') [a, b] = [b, a]
  if (a.kind === 'plane') return done([{ id: id(), t: 'cut', of: b.ref, plane: a.ref }])
  return S.canMeet(a.s, b.s) ? done([{ id: id(), t: 'meet', of: [a.ref, b.ref] }]) : { say: NONE.none }
}

// a level plane through the middle of a thing, for a section where there is no plane yet
export function planeFor(s, scene, id) {
  const z = s.t === 'mesh' ? (s.turned ? 0 : 1) : S.middleOf(s)[2]
  return { id: id(), t: 'plane', name: planeName(scene), eq: [0, 0, 1, Math.round(z * 2) / 2] }
}

// ---------------------------------------------------------------- a thing and what hangs on it
const HOLDS = ['of', 'pts', 'at', 'to', 'on', 'meet', 'plane']
export function without(scene, id) {
  const gone = new Set([id])
  const hangs = (v) => (Array.isArray(v) ? v.some(hangs) : typeof v === 'string' && gone.has(v))
  // what hangs on a thing always stands after it, so once through is enough
  for (const it of scene) if (HOLDS.some((k) => hangs(it[k]))) gone.add(it.id)
  return scene.filter((it) => !gone.has(it.id))
}
// the places of a thing that are plain numbers and can be moved by hand: [[key, index or null], …]
export function ownPlaces(it) {
  const free = (r) => Array.isArray(r) && typeof r[0] === 'number'
  if (it.t === 'point') return free(it.p) ? [['p', null]] : []
  return [...(it.pts || []).flatMap((r, i) => (free(r) ? [['pts', i]] : [])), ...(free(it.at) && it.t !== 'solid' ? [['at', null]] : [])]
}
export const typed = (s) => {
  const v = numberOf(s)
  return Number.isFinite(v) && Math.abs(v) <= 200 ? v : null
}
