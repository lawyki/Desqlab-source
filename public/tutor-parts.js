// What a reply of Desq AI is made of. The tutor never sends a page of text: it sends a few small parts, each with
// its own look (public/tutor.js draws them), as a grading does. Shared by the server, which asks the model for these
// shapes and checks what comes back (server/tutor.mjs), and by the page. No DOM: tested in Node.
//
//   text     one or two sentences
//   question the one thing the student is asked to do or answer next
//   hint     a nudge with a short title
//   rule     a general formula or definition, with its name
//   look     lines of the student's own work, quoted: "recheck" (something is off here) or "good". One card holds them all
//   spot     where the reply is in the task that is open ("Part a of your task"); that part of the page lights up
//   typo     a slip in the spelling of a word, as a quiet line under the reply: never a card, and never about maths
//   graph    one to three functions of x, drawn in the chat
//   area     the area between a curve and the axis, or between two curves, above and below in two colours; or as bars
//            that close in on it (public/tutor-area.js). No number is shown
//   shift    an antiderivative that a slider moves up and down by its constant C, with the slope that stays the same
//   solid    a curve that turns around the x-axis into a solid, with a slice to move (public/tutor-solid.js)
//   roots    a quadratic over the complex plane, to turn and lift: why there are no real roots, and where they are
//   visual   a function of z for the Visualizers, opened from a card
//   howto    how something is done in Desq, in short steps
//   tour     a part of Desq shown on the page itself, one thing at a time (tutor-tour.js)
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
import { TOUR_IDS } from './tutor-tour.js'
import { wholeQuote } from './quotes.js'

const str = { type: 'string' }
const num = { type: 'number' }
const shape = (kind, props) => ({
  type: 'object',
  properties: { kind: { type: 'string', enum: [kind] }, ...props },
  required: ['kind', ...Object.keys(props)],
  additionalProperties: false,
})

export const PLACES = ['today', 'lobbies', 'review', 'progress', 'exams', 'visualizers', 'connections', 'settings', 'trash', 'help', 'assembly']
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

const fits = (from, to) => Number.isFinite(from) && Number.isFinite(to) && to - from >= 1e-4 && to - from <= 1e4

export const PART_SCHEMA = {
  anyOf: [
    shape('text', { text: str }),
    shape('question', { text: str }),
    shape('hint', { title: str, text: str }),
    shape('rule', { title: str, latex: str, note: str }),
    shape('look', { tone: { type: 'string', enum: ['recheck', 'good'] }, lines: { type: 'array', items: { type: 'object', properties: { quote: str, note: str }, required: ['quote', 'note'], additionalProperties: false } } }),
    shape('graph', { formulas: { type: 'array', items: str }, from: num, to: num, note: str }),
    shape('area', { formula: str, minus: str, from: num, to: num, show: { type: 'string', enum: ['area', 'bars'] }, note: str }),
    shape('shift', { formula: str, from: num, to: num, note: str }),
    shape('solid', { formula: str, from: num, to: num, note: str }),
    shape('spot', { label: str }),
    shape('typo', { wrong: str, right: str }),
    shape('roots', { a: num, b: num, c: num, note: str }),
    shape('visual', { tab: { type: 'string', enum: VIZ }, formula: str, note: str }),
    shape('howto', { title: str, steps: { type: 'array', items: str } }),
    shape('tour', { of: { type: 'string', enum: TOUR_IDS } }),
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
export const MAX_LINES = 5 // on one "look" card
const cut = (v, n) => String(v ?? '').replace(/\u0000/g, '').trim().slice(0, n)
const list = (v, n, len) => (Array.isArray(v) ? v : []).map((x) => cut(x, len)).filter(Boolean).slice(0, n)

// The button of a grading that a reply may name in its text: there it can be pressed (public/tutor.js). Its name in both languages
export const FULL_GRADING = /(see (?:the )?full grading|näytä koko arvio)(?![\p{L}\p{N}])/iu
const isId = (v) => typeof v === 'string' && /^[A-Za-z0-9._-]{1,80}$/.test(v)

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
    // conversations kept from before a card could hold several lines have the one line on the card itself
    const lines = (Array.isArray(p.lines) ? p.lines : [p]).map((x) => ({ quote: wholeQuote(cut(x?.quote, 500)), note: cut(x?.note, 400) })).filter((x) => x.quote).slice(0, MAX_LINES)
    return lines.length ? { kind: k, tone: p.tone === 'good' ? 'good' : 'recheck', lines } : null
  }
  if (k === 'area') {
    // the limits belong to the question: a picture with other ones would be wrong
    const [from, to] = [p.from, p.to].map(Number)
    const formula = cut(p.formula, 200)
    if (!formula || !fits(from, to)) return null
    const minus = cut(p.minus, 200)
    return { kind: k, formula, minus, from, to, show: p.show === 'bars' && !minus ? 'bars' : 'area', note: cut(p.note, 300) }
  }
  if (k === 'solid') {
    const [from, to] = [p.from, p.to].map(Number)
    const formula = cut(p.formula, 200)
    return formula && fits(from, to) ? { kind: k, formula, from, to, note: cut(p.note, 300) } : null
  }
  if (k === 'graph' || k === 'shift') {
    const formulas = list(k === 'shift' ? [p.formula] : p.formulas, 3, 200)
    let from = Number(p.from)
    let to = Number(p.to)
    if (!fits(from, to)) [from, to] = [-5, 5]
    if (k === 'shift') return formulas.length ? { kind: k, formula: formulas[0], from, to, note: cut(p.note, 300) } : null
    return formulas.length ? { kind: k, formulas, from, to, note: cut(p.note, 300) } : null
  }
  if (k === 'spot') {
    const label = cut(p.label, 12).replace(/[^\p{L}\p{N}]/gu, '').toLowerCase().slice(0, 4)
    const on = isId(p.on) ? { on: p.on } : {} // the task it was said about, put there by the page
    return { kind: k, label, ...on }
  }
  if (k === 'typo') {
    // words only: a digit, a sign or a single letter is maths, and that belongs on a "look" card
    const [wrong, right] = [p.wrong, p.right].map((v) => cut(v, 60))
    const word = /^(?=.*\p{L}{2})[\p{L}\p{M}'’ -]+$/u
    return word.test(wrong) && word.test(right) && wrong !== right ? { kind: k, wrong, right } : null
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
  if (k === 'tour') return TOUR_IDS.includes(p.of) ? { kind: k, of: p.of, ...(p.seen === true ? { seen: true } : {}) } : null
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
    const say = [...new Set(list(p.say, 2, 90))].filter((s) => (s.split('$').length - 1) % 2 === 0) // no formula cut in half
    return say.length ? { kind: k, say } : null
  }
  return null
}
// the cards, after them a typo and the buttons to go on with; those alone are no reply
export function cleanParts(parts, opts) {
  const all = []
  for (const raw of (Array.isArray(parts) ? parts : []).slice(0, 12)) {
    const p = cleanPart(raw, opts)
    if (p && isId(raw.grading)) p.grading = raw.grading // the task whose grading the words open, put there by the page
    // the same heading is never there twice: a second "look" card goes into the first
    const same = p?.kind === 'look' && all.find((x) => x.kind === 'look' && x.tone === p.tone)
    if (same) same.lines = [...same.lines, ...p.lines].slice(0, MAX_LINES)
    else if (p) all.push(p)
  }
  let spots = 0
  const cards = all.filter((p) => p.kind !== 'next' && p.kind !== 'typo' && (p.kind !== 'spot' || !spots++)).slice(0, MAX_PARTS)
  const typo = all.find((p) => p.kind === 'typo')
  const next = all.find((p) => p.kind === 'next')
  if (cards.every((p) => p.kind === 'spot')) return [] // pointing alone says nothing
  return [...cards, ...(cards.length && typo ? [typo] : []), ...(cards.length && next ? [next] : [])]
}
