// What a reply of Desqlab AI is made of. The tutor never sends a page of text: it sends a few small parts, each with
// its own look (public/tutor.js draws them), as a grading does. Shared by the server, which asks the model for these
// shapes and checks what comes back (server/tutor.mjs), and by the page. No DOM: tested in Node.
//
//   text     one or two sentences
//   question the one thing the student is asked to do or answer next
//   hint     a nudge with a short title
//   rule     a general formula or definition, with its name
//   look     a line of the student's own work, quoted: "recheck" (something is off here) or "good"
//   spot     where the reply is in the task that is open ("Part a of your task"); that part of the page lights up
//   graph    one to three functions of x, drawn in the chat
//   roots    a quadratic over the complex plane, to turn and lift: why there are no real roots, and where they are
//   visual   a function of z for the Visualizers, opened from a card
//   howto    how something is done in Desq, in short steps
//   go       a place in Desq; open: true takes the student there at once (they asked to go)
//   task     one of the student's own tasks, to open
//   sheet    the formula sheet, searched for a word
//   setting  a setting of the page that is switched at once, with Undo
//   course   the national course the student is on, with their progress in it (public/courses.js); it is remembered
//   insert   the student's own line, tidied, that a button puts into their answer
//   plan     a study session: a title, how long, and two to five of the student's tasks. Nothing starts before they
//            say yes; what they said stays on the card (chosen), so the tutor knows it too
//   next     one or two short things the student may want to say next, as buttons under the reply; always last
import { COURSES } from './courses.js'

const str = { type: 'string' }
const num = { type: 'number' }
const shape = (kind, props) => ({
  type: 'object',
  properties: { kind: { type: 'string', enum: [kind] }, ...props },
  required: ['kind', ...Object.keys(props)],
  additionalProperties: false,
})

export const PLACES = ['today', 'lobbies', 'review', 'progress', 'exams', 'visualizers', 'connections', 'settings', 'trash', 'help']
// the one control a place can light up, so "press Connect" also shows where
export const POINTS = ['none', 'drive', 'claude']
export const VIZ = ['planes', 'phase']
// setting -> the values it takes
export const SETTINGS = {
  theme: ['light', 'dark', 'system'], lang: ['en', 'fi'], motion: ['on', 'off'], sidebar: ['on', 'off'], focus: ['on', 'off'],
  size: ['90', '100', '110', '125'],
  sheet: ['on', 'off'], tex: ['on', 'off'], space2: ['on', 'off'], templates: ['on', 'off'], latexsrc: ['on', 'off'], scroll: ['on', 'off'],
}

export const COURSE_IDS = COURSES.map((c) => c.id)

export const PART_SCHEMA = {
  anyOf: [
    shape('text', { text: str }),
    shape('question', { text: str }),
    shape('hint', { title: str, text: str }),
    shape('rule', { title: str, latex: str, note: str }),
    shape('look', { tone: { type: 'string', enum: ['recheck', 'good'] }, quote: str, note: str }),
    shape('graph', { formulas: { type: 'array', items: str }, from: num, to: num, note: str }),
    shape('spot', { label: str }),
    shape('roots', { a: num, b: num, c: num, note: str }),
    shape('visual', { tab: { type: 'string', enum: VIZ }, formula: str, note: str }),
    shape('howto', { title: str, steps: { type: 'array', items: str } }),
    shape('go', { place: { type: 'string', enum: PLACES }, point: { type: 'string', enum: POINTS }, open: { type: 'boolean' } }),
    shape('task', { id: str, note: str }),
    shape('sheet', { search: str }),
    shape('setting', { id: { type: 'string', enum: Object.keys(SETTINGS) }, value: str }),
    shape('course', { id: { type: 'string', enum: COURSE_IDS } }),
    shape('insert', { latex: str }),
    shape('plan', { title: str, minutes: num, ids: { type: 'array', items: str } }),
    shape('next', { say: { type: 'array', items: str } }),
  ],
}
export const REPLY_SCHEMA = {
  type: 'object',
  properties: { parts: { type: 'array', items: PART_SCHEMA } },
  required: ['parts'],
  additionalProperties: false,
}

export const MAX_PARTS = 4
const cut = (v, n) => String(v ?? '').replace(/\u0000/g, '').trim().slice(0, n)
const list = (v, n, len) => (Array.isArray(v) ? v : []).map((x) => cut(x, len)).filter(Boolean).slice(0, n)

// One part as it may be shown, or null. taskIds: the tasks a card may name (the server's and the page's own list)
export function cleanPart(p, { taskIds = null } = {}) {
  if (!p || typeof p !== 'object') return null
  const k = p.kind
  if (k === 'text' || k === 'question') {
    const text = cut(p.text, 700)
    return text ? { kind: k, text } : null
  }
  if (k === 'hint') {
    const text = cut(p.text, 700)
    return text ? { kind: k, title: cut(p.title, 80), text } : null
  }
  if (k === 'rule') {
    const latex = cut(p.latex, 500).replace(/^\$+|\$+$/g, '').trim()
    return latex ? { kind: k, title: cut(p.title, 80), latex, note: cut(p.note, 300) } : null
  }
  if (k === 'look') {
    const quote = cut(p.quote, 500)
    return quote ? { kind: k, tone: p.tone === 'good' ? 'good' : 'recheck', quote, note: cut(p.note, 400) } : null
  }
  if (k === 'graph') {
    const formulas = list(p.formulas, 3, 200)
    let from = Number(p.from)
    let to = Number(p.to)
    if (!Number.isFinite(from) || !Number.isFinite(to) || from >= to || to - from > 1e4 || to - from < 1e-4) [from, to] = [-5, 5]
    return formulas.length ? { kind: k, formulas, from, to, note: cut(p.note, 300) } : null
  }
  if (k === 'spot') {
    const label = cut(p.label, 12).replace(/[^\p{L}\p{N}]/gu, '').toLowerCase().slice(0, 4)
    const on = /^[A-Za-z0-9._-]{1,80}$/.test(p.on) ? { on: p.on } : {} // the task it was said about, put there by the page
    return { kind: k, label, ...on }
  }
  if (k === 'roots') {
    const [a, b, c] = [p.a, p.b, p.c].map(Number)
    if (![a, b, c].every((v) => Number.isFinite(v) && Math.abs(v) <= 1e4) || Math.abs(a) < 1e-3) return null
    return { kind: k, a, b, c, note: cut(p.note, 300) }
  }
  if (k === 'visual') {
    const formula = cut(p.formula, 200)
    return formula && VIZ.includes(p.tab) ? { kind: k, tab: p.tab, formula, note: cut(p.note, 300) } : null
  }
  if (k === 'howto') {
    const steps = list(p.steps, 5, 240)
    return steps.length ? { kind: k, title: cut(p.title, 80), steps } : null
  }
  if (k === 'go') return PLACES.includes(p.place) ? { kind: k, place: p.place, point: POINTS.includes(p.point) ? p.point : 'none', open: p.open === true } : null
  if (k === 'task') {
    const id = cut(p.id, 80)
    return /^[A-Za-z0-9._-]+$/.test(id) && (!taskIds || taskIds.includes(id)) ? { kind: k, id, note: cut(p.note, 200) } : null
  }
  if (k === 'sheet') return cut(p.search, 40) ? { kind: k, search: cut(p.search, 40) } : null
  if (k === 'setting') return Object.hasOwn(SETTINGS, p.id) && SETTINGS[p.id].includes(p.value) ? { kind: k, id: p.id, value: p.value } : null
  if (k === 'course') return COURSE_IDS.includes(p.id) ? { kind: k, id: p.id } : null
  if (k === 'insert') {
    const latex = cut(p.latex, 500).replace(/^\$+|\$+$/g, '').trim()
    return latex ? { kind: k, latex } : null
  }
  if (k === 'plan') {
    const ids = [...new Set(list(p.ids, 12, 80))].filter((id) => /^[A-Za-z0-9._-]+$/.test(id) && (!taskIds || taskIds.includes(id))).slice(0, 5)
    if (!ids.length) return null
    if (ids.length === 1) return { kind: 'task', id: ids[0], note: '' } // one task is no session
    const minutes = Math.min(Math.max(Math.round((Number(p.minutes) || 0) / 5) * 5, 5), 180)
    return { kind: k, title: cut(p.title, 60), minutes, ids, ...(p.chosen === 'yes' || p.chosen === 'no' ? { chosen: p.chosen } : {}) }
  }
  if (k === 'next') {
    const say = [...new Set(list(p.say, 2, 60))]
    return say.length ? { kind: k, say } : null
  }
  return null
}
// the cards, and after them the buttons to go on with; buttons alone are no reply
export function cleanParts(parts, opts) {
  const all = (Array.isArray(parts) ? parts : []).slice(0, 12).map((p) => cleanPart(p, opts)).filter(Boolean)
  let spots = 0
  const cards = all.filter((p) => p.kind !== 'next' && (p.kind !== 'spot' || !spots++)).slice(0, MAX_PARTS)
  const next = all.find((p) => p.kind === 'next')
  if (cards.every((p) => p.kind === 'spot')) return [] // pointing alone says nothing
  return next ? [...cards, next] : cards
}
