// "Another way": tasks the student has solved, and solved right, where a clearly quicker way exists. Shared by the
// Worker (server/another.mjs finds them and keeps them), the page (public/another.js) and the tests. No DOM here.
//
// What is known about a task's ways is one object of its own, meta/ways/<task id>.json, never a field of the task:
// it holds the quicker method, and that must not reach the page before the student has found it. publicWay() is the
// only thing the page gets.
//
//   { v, id, at, by: 'scan'|'grade', gradingId, model, lang,
//     shorter,            a clearly quicker way exists (false: looked at, nothing to show)
//     ready,              the page has everything it needs; a record from a grading waits for the night's look
//     name, steps, note,  what the student did, in a few words and in two to four short steps
//     hint: { text, picture }, method: { name, text }, when, lines: { own, other },
//     hintedAt, later,    the hint was asked for; "Not now" until this time
//     found: { at, taskId, name, text, when, lines, points, max, hint } }
export const WAYS = 'meta/ways/'
export const WAYS_V = 1
export const LATER_DAYS = 14
export const AT_ONCE = 2 // tasks Review shows at a time: a couple, not a list to work through
export const wayKey = (id) => `${WAYS}${id}.json`

const cut = (v, n) => String(v ?? '').replace(/\u0000/g, '').trim().slice(0, n)
// a text whose $ signs do not pair up would turn words into a formula: they are taken out
export const prose = (v, n) => {
  const s = cut(v, n)
  return (s.split('$').length - 1) % 2 ? s.replace(/\$/g, '') : s
}

// ---------------------------------------------------------------- the picture of a hint
// Dots and paths on a plane (x to the right, y up, any scale: it is fitted), and curves y = f(x) under them.
const num = { type: 'number' }
const str = { type: 'string' }
const obj = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false })
export const PICTURE_SCHEMA = obj({
  alt: str,
  curves: { type: 'array', items: str },
  from: num,
  to: num,
  paths: { type: 'array', items: obj({ points: { type: 'array', items: obj({ x: num, y: num }) }, look: { type: 'string', enum: ['line', 'dashed', 'area', 'gold'] } }) },
  dots: { type: 'array', items: obj({ x: num, y: num, look: { type: 'string', enum: ['dot', 'gold', 'faint'] }, label: str }) },
})
const LIMIT = { paths: 60, points: 60, dots: 80, curves: 2 }
const finite = (p) => Number.isFinite(p?.x) && Number.isFinite(p?.y) && Math.abs(p.x) < 1e6 && Math.abs(p.y) < 1e6
// the picture as it may be drawn, or null when there is nothing to see in it
export function cleanPicture(p) {
  if (!p || typeof p !== 'object') return null
  const list = (v, n) => (Array.isArray(v) ? v.slice(0, n) : [])
  const at = ({ x, y }) => ({ x, y })
  const paths = list(p.paths, LIMIT.paths)
    .map((q) => ({ points: list(q?.points, LIMIT.points).filter(finite).map(at), look: ['dashed', 'area', 'gold'].includes(q?.look) ? q.look : 'line' }))
    .filter((q) => q.points.length > (q.look === 'area' ? 2 : 1))
  const dots = list(p.dots, LIMIT.dots).filter(finite).map((d) => ({ ...at(d), look: ['gold', 'faint'].includes(d.look) ? d.look : 'dot', label: cut(d.label, 12).replace(/[$\\{}]/g, '') }))
  const curves = list(p.curves, LIMIT.curves).map((c) => cut(c, 160)).filter(Boolean)
  let [from, to] = [Number(p.from), Number(p.to)]
  if (!(from < to) || to - from > 1e4 || to - from < 1e-3) [from, to] = [-5, 5]
  if (!curves.length && paths.length + dots.length < 2) return null
  return { alt: cut(p.alt, 160), curves, from, to, paths, dots }
}

// ---------------------------------------------------------------- how long an answer is
// Lines with something on them, as the student wrote them: what "11 lines" beside "about 3" counts
export function lineCount(html) {
  const text = String(html || '')
    .replace(/<img\b[^>]*>/gi, 'x')
    .replace(/<br\s*\/?>|<\/(?:div|p|li|tr|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>|&nbsp;/g, ' ')
  return text.split('\n').filter((l) => l.trim()).length
}
export const answerLines = (t) => (t?.parts?.length ? t.parts.reduce((n, p) => n + lineCount(p.answerHtml), lineCount(t.answerHtml)) : lineCount(t?.answerHtml))

// ---------------------------------------------------------------- what the page gets
// null for a task with nothing to show. The hint goes out only once it was asked for, the method only once found.
export function publicWay(r) {
  if (!r || r.v !== WAYS_V || !r.shorter || !r.ready) return null
  const f = r.found
  return {
    id: r.id, name: r.name, steps: r.steps || [], note: r.note || '', lines: r.lines || {}, at: r.at,
    ...(r.hintedAt ? { hint: r.hint } : {}),
    ...(r.later ? { later: r.later } : {}),
    ...(f ? { found: { at: f.at, taskId: f.taskId, name: f.name, text: f.text, when: f.when, lines: f.lines, points: f.points, max: f.max, hint: Boolean(f.hint) } } : {}),
  }
}

// ways: publicWay of every record; has(id): the task is in the notebook (and in this space). Returns what Review shows
// now (open: at most AT_ONCE), how many wait behind them, and the methods found so far, newest first.
export function waysModel(ways, { has = () => true, now = Date.now() } = {}) {
  const mine = (ways || []).filter((w) => w && has(w.id))
  const newest = (key) => (a, b) => String(key(b)).localeCompare(String(key(a)))
  const open = mine.filter((w) => !w.found)
  // the oldest finding first, so a new night never pushes one out of sight; those put off come back last
  const ripe = open.filter((w) => !(Date.parse(w.later) > now)).sort((a, b) => Number(Boolean(a.later)) - Number(Boolean(b.later)) || String(a.at).localeCompare(String(b.at)) || a.id.localeCompare(b.id))
  return { review: ripe.slice(0, AT_ONCE), waiting: open.length, open: open.sort(newest((w) => w.at)), found: mine.filter((w) => w.found).sort(newest((w) => w.found.at)) }
}
