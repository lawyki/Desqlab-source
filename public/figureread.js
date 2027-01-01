// Reading a figure that somebody wrote by hand into a task file ("## Figure"). `clean` (figure.js) puts a usual value
// where one is missing, which is right for a figure from the page, but in a file it hides a mistake. No DOM.
import { clean, TYPES, COMPONENTS } from './figure.js'
import { isPart } from './figureparts.js'

const ENDS = ['x1', 'y1', 'x2', 'y2']
const PLACE = ['x', 'y']
// what an item has to say itself
const NEEDS = {
  body: PLACE, point: PLACE, text: PLACE, circle: PLACE, arc: PLACE, lens: PLACE, wave: PLACE, incline: PLACE, pulley: PLACE, solid: PLACE,
  part: ['kind', ...PLACE], angle: PLACE, line: ENDS, mirror: ENDS, interface: ENDS, spring: ENDS, comp: ['kind', ...ENDS],
  wire: ['pts'], ray: ['pts'], poly: ['pts'], pen: ['pts'], data: ['axes', 'pts'], curve: ['axes', 'f'],
}
const isNumber = (v) => v !== '' && v != null && typeof v !== 'boolean' && Number.isFinite(Number(v))
const has = (raw, k) => (k === 'pts' ? raw.pts?.length > 0 : ['kind', 'axes', 'f'].includes(k) ? String(raw[k] ?? '').trim() !== '' : isNumber(raw[k]))

// what is wrong with an item as it is written, or null
function faultOf(raw, i) {
  const at = `item ${i + 1}`
  if (!raw || typeof raw !== 'object') return `${at} is no item`
  if (!TYPES.includes(raw.t)) return `${at}: Desq has no item "${String(raw.t ?? '').slice(0, 20)}"`
  const lacks = (raw.t === 'arrow' && raw.from != null ? [] : raw.t === 'arrow' ? PLACE : NEEDS[raw.t] || []).filter((k) => !has(raw, k))
  if (lacks.length) return `${at} (${raw.t}) has no ${lacks.join(', ')}`
  if (raw.t === 'comp' && !COMPONENTS.includes(raw.kind)) return `${at}: Desq has no component "${String(raw.kind).slice(0, 20)}"`
  if (raw.t === 'part' && !isPart(raw.kind)) return `${at}: Desq has no part "${String(raw.kind).slice(0, 20)}"`
  return null
}

const NEAR = 1.6 // squares from a battery's end to a sign that belongs to it
const SIGN = { '+': 1, '-': -1, '−': -1, '–': -1 }
// A battery is drawn with a + of its own at its first end. A + or − written beside it says how it is meant, so the
// battery turns to that, and the sign goes: two of them at different ends would contradict each other.
export function turnBatteries(f) {
  const cells = f.items.filter((i) => i.t === 'comp' && i.kind === 'battery')
  const turn = new Set()
  const gone = new Set()
  for (const s of f.items) {
    const sign = s.t === 'text' && SIGN[String(s.text ?? '').trim()]
    if (!sign) continue
    let best = null
    for (const c of cells) {
      const a = Math.hypot(s.x - c.x1, s.y - c.y1)
      const b = Math.hypot(s.x - c.x2, s.y - c.y2)
      if (Math.min(a, b) < (best?.d ?? NEAR) && Math.abs(a - b) > 0.1) best = { c, d: Math.min(a, b), first: a < b }
    }
    if (!best) continue
    gone.add(s)
    if (best.first !== sign > 0) turn.add(best.c)
  }
  for (const c of turn) [c.x1, c.y1, c.x2, c.y2] = [c.x2, c.y2, c.x1, c.y1]
  return gone.size ? { ...f, items: f.items.filter((i) => !gone.has(i)) } : f
}

// one line of a file -> { f } or { error }
export function readFigure(line) {
  let raw
  try {
    raw = JSON.parse(line)
  } catch {
    return { error: 'is not a figure (one figure\'s JSON per line, {"v":1,"items":[...]})' }
  }
  const items = Array.isArray(raw?.items) ? raw.items : []
  for (let i = 0; i < items.length; i++) {
    const fault = faultOf(items[i], i)
    if (fault) return { error: `can't be drawn: ${fault}` }
  }
  const f = clean(raw)
  if (!f) return { error: 'has nothing to draw' }
  return { f: turnBatteries(f) }
}
