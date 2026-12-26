// What a grading says first, and the ways of a task. Pure functions shared by the grader (server/grade.mjs), the
// Worker, the local server and the page.
//
// The first view after a grading (public/gradeview.js) never says what is missing: it shows the points and the kind
// of problem, so the student can look for it. The full grading is one press away. Any complete and correct method is
// worth full points: `way` names the method, says where it is easy to slip in, and whether a clearly shorter one
// exists. What the shorter one is never goes to the page (`priv`, see gradeAnswer).
//
// A second way at the same task is a task of its own: copyOf the first one, with way: 2, 3 ... Its first way keeps
// its answer and its points. These tasks stay out of the lists (public/app.js keeps them in state.ways).
import { COURSES } from './courses.js'
import { wholeQuote } from './quotes.js'

export const KINDS = ['full', 'slip', 'gaps', 'idea', 'empty']
export const MAX_WAYS = 9
const text = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '')
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0)
const courseId = (v) => COURSES.find((c) => c.id === String(v || '').toUpperCase().replace(/^MAA0/, 'MAA'))?.id || ''

const majors = (g) => (Array.isArray(g?.issues) ? g.issues.filter((i) => i?.severity === 'major').length : 0)
const below = (c) => num(c.possible) > 0 && num(c.awarded) < num(c.possible) / 2
// a row below half its points is a big miss, except one single point when the grader found nothing major
const bigMiss = (c, g) => below(c) && (num(c.possible) > 1 || majors(g) > 0)

// the kind of problem: 'full', 'slip' (one small slip), 'gaps' (the idea is right), 'idea' (something big is missing),
// 'empty' (what is written holds, but a part has no answer, or nothing is written at all)
export function kindOf(g) {
  if (num(g?.points) >= num(g?.max_points)) return 'full'
  const said = g?.first?.kind
  if (g?.empty === true) return 'empty'
  const written = rowsOf(g).filter((c) => !c.empty)
  if (written.length < rowsOf(g).length) {
    // an empty part is not a missing idea: only what is written says what kind of problem there is
    if (written.every((c) => c.awarded >= c.possible)) return 'empty'
    return said === 'slip' ? said : written.some((c) => bigMiss(c, g)) ? 'idea' : 'gaps'
  }
  if (said === 'slip' || said === 'idea') return said
  return rowsOf(g).some((c) => bigMiss(c, g)) ? 'idea' : 'gaps'
}
// the rows of points: the parts of a task in parts, the criteria otherwise
export function rowsOf(g) {
  if (Array.isArray(g?.parts) && g.parts.length) return g.parts.map((p) => ({ part: String(p.label ?? ''), awarded: num(p.points), possible: num(p.max_points), gap: text(p.gap, 160), ...(p.empty === true && !num(p.points) ? { empty: true } : {}) }))
  return (Array.isArray(g?.criteria) ? g.criteria : []).map((c) => ({ criterion: String(c?.criterion ?? ''), awarded: num(c?.awarded), possible: num(c?.possible), gap: text(c?.gap, 160) }))
}
// 'full' (a check), 'some' (yellow, shown), 'lock' (red, its text stays hidden) or 'empty' (nothing is written there)
export function levelOfRow(row, g) {
  if (num(row.awarded) >= num(row.possible)) return 'full'
  if (row.empty) return 'empty'
  return kindOf(g) !== 'slip' && bigMiss(row, g) ? 'lock' : 'some'
}

// Marks what was empty when it was graded, from the answer kept with the grading (older gradings have no mark).
// has(html): is there anything in this answer?
export function markEmpty(entry, has) {
  const g = entry?.result || {}
  if (Array.isArray(g.parts) && g.parts.length) {
    const kept = entry.partSnapshots
    if (!Array.isArray(kept)) return g
    return { ...g, parts: g.parts.map((p) => (kept.some((s) => String(s.label) === String(p.label) && !has(s.answerHtml)) ? { ...p, empty: true } : p)) }
  }
  return typeof entry?.answerSnapshot === 'string' && !has(entry.answerSnapshot) && !num(g.points) ? { ...g, empty: true } : g
}

// ---------------------------------------------------------------- what the grader answered, made safe to keep
export function cleanFirst(v) {
  if (!v || typeof v !== 'object') return undefined
  const out = { kind: KINDS.includes(v.kind) ? v.kind : undefined, line: text(v.line, 300), think: text(v.think, 500), better: text(v.better, 400) }
  for (const k of Object.keys(out)) if (!out[k]) delete out[k]
  return Object.keys(out).length ? out : undefined
}
export function cleanSlip(v) {
  const quote = wholeQuote(text(v?.quote, 400))
  if (!quote) return undefined
  const against = wholeQuote(text(v.against, 400))
  return { quote, what: text(v.what, 60), hint: text(v.hint, 120), ...(against ? { against } : {}) }
}
// (what a grading already holds goes through it once more when it is drawn)
export function cleanWay(v) {
  const name = text(v?.name, 60)
  if (!name) return undefined
  const courses = [...new Set((Array.isArray(v.courses) ? v.courses : []).map(courseId).filter(Boolean))].slice(0, 3)
  const shorterCourse = v.shorter === true ? courseId(v.shorterCourse || v.shorter_course) : ''
  return {
    name,
    summary: (Array.isArray(v.summary) ? v.summary : []).map((s) => text(s, 160)).filter(Boolean).slice(0, 4),
    note: text(v.note, 400),
    courses,
    shorter: v.shorter === true,
    ...(shorterCourse ? { shorterCourse } : {}),
  }
}
// only for the server: the hint and the method of the shorter way. Never put on the grading.
export function cleanPrivate(v, way) {
  if (!way?.shorter || !v || typeof v !== 'object') return null
  const method = text(v.method, 600)
  if (!method) return null
  const lines = (Array.isArray(v.lines) ? v.lines : []).map((n) => Math.max(0, Math.min(200, Math.round(num(n))))).slice(0, 2)
  return { shorter: true, hint: text(v.hint, 300), method, lines }
}
export function cleanCompare(v) {
  const side = (x) => ({ name: text(x?.name, 60), text: text(x?.text, 200) })
  const out = { first: side(v?.first), second: side(v?.second), why: text(v?.why, 500), connect: text(v?.connect, 500) }
  return out.why || out.first.text || out.second.text ? out : undefined
}

// ---------------------------------------------------------------- what the page sends with a grading
// { previous: the last grading of this answer, firstWay: the student's first way at the task } as the grader gets it
export function cleanContext(v) {
  const out = {}
  const p = v?.previous
  if (p && Number.isFinite(Number(p.points))) {
    out.previous = {
      points: num(p.points), max: num(p.max),
      criteria: (Array.isArray(p.criteria) ? p.criteria : []).slice(0, 20).map((c) => ({ criterion: text(c?.criterion, 300), awarded: num(c?.awarded), possible: num(c?.possible) })),
    }
  }
  const f = v?.firstWay
  if (text(f?.text, 1)) out.firstWay = { name: text(f.name, 60), points: num(f.points), max: num(f.max), text: text(f.text, 8000) }
  return out
}
export const previousOf = (grading) => {
  const r = grading?.result
  if (!r) return undefined
  return { points: num(r.points), max: num(r.max_points), criteria: rowsOf(r).map((c) => ({ criterion: c.part ? `Part ${c.part})` : c.criterion, awarded: c.awarded, possible: c.possible })) }
}

// ---------------------------------------------------------------- the ways of a task
export const wayNo = (v) => (Number.isInteger(v) && v >= 2 && v <= MAX_WAYS ? v : undefined)
// [the first way, the second ...] as rows, from every row of the notebook
export function waysOf(rows, id) {
  const me = rows.find((r) => r.id === id)
  const root = (me?.way && me.copyOf) || id
  const first = rows.find((r) => r.id === root)
  return [...(first ? [first] : []), ...rows.filter((r) => r.way && r.copyOf === root).sort((a, b) => a.way - b.way)]
}
