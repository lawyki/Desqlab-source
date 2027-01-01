// What a grading says first, and the ways of a task. Pure.
// The first view (gradeview.js) never says what is missing. Any complete, correct method is worth full points: `way` names
// it, says what it shows, and whether a shorter one exists (never to a solution from first principles: `deeper`). Which one never goes to the page (`priv`).
// A second way is a task of its own: copyOf the first, with way: 2, 3 … (app.js keeps these in state.ways).
import { COURSES } from './courses.js'
import { wholeQuote } from './quotes.js'

export const KINDS = ['full', 'slip', 'gaps', 'idea', 'empty']
// why a row lost points, one word from the grader for each row; the page has the sentences (LOSSES in gradeview.js)
export const LOST = ['reason', 'limits', 'slip', 'wrong', 'missing', 'idea', 'form', 'figure']
export const MAX_WAYS = 9
const text = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '')
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0)
const courseId = (v) => COURSES.find((c) => c.id === String(v || '').toUpperCase().replace(/^MAA0/, 'MAA'))?.id || ''

const majors = (g) => (Array.isArray(g?.issues) ? g.issues.filter((i) => i?.severity === 'major').length : 0)
const below = (c) => num(c.possible) > 0 && num(c.awarded) < num(c.possible) / 2
// a row below half its points is a big miss, except one single point when the grader found nothing major
const bigMiss = (c, g) => below(c) && (num(c.possible) > 1 || majors(g) > 0)

// Big words need a big loss: a missing idea costs at least a quarter of what is written, or it is called a gap.
const BIG = 1 / 4
const lostShare = (g, rows) => {
  const max = rows ? rows.reduce((a, c) => a + c.possible, 0) : num(g?.max_points)
  const got = rows ? rows.reduce((a, c) => a + c.awarded, 0) : num(g?.points)
  return max > 0 ? (max - got) / max : 0
}
const oneIdea = (rows, g) => rows.some((c) => c.possible > 1 && bigMiss(c, g))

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
    return said === 'slip' ? said : lostShare(g, written) >= BIG && oneIdea(written, g) ? 'idea' : 'gaps'
  }
  if (said === 'slip') return said
  return lostShare(g) >= BIG && (said === 'idea' || oneIdea(written, g)) ? 'idea' : 'gaps'
}
// The full grading opens from a share of the points (80 %, or what the owner's console says: `lock`): before that it would
// do the student's thinking for them. Only the points decide, never the quality or the verdict.
export const LOCK = 80
export const lockAt = (v) => (Number.isInteger(v) && v >= 0 && v <= 100 ? v : LOCK)
export const mayOpen = (points, max, lock) => num(points) * 100 >= num(max) * lockAt(lock)
// so few points that explaining the same thing once more would not help: the Grade tab offers another way in
export const isLow = (points, max) => num(max) > 0 && num(points) * 100 < num(max) * 40
// The marking guidelines hold the whole answer, so they open by the same share, once any grading of the task reached it.
// Of a task, or of a row of a list, which knows its first and its latest grading only.
export function guideOpen(t, lock) {
  const g = [t?.officialGrade, t?.firstTry || t?.first, t?.lastScore == null ? null : { points: t.lastScore, max: t.maxPoints }, ...(Array.isArray(t?.gradings) ? t.gradings : []).map((x) => x?.result)]
  return g.some((x) => x && x.points != null && num(x.max_points ?? x.max) > 0 && mayOpen(x.points, x.max_points ?? x.max, lock))
}
// at least five sixths of the points: nearly complete, whatever the rest is
export const isNear = (g) => num(g?.points) < num(g?.max_points) && lostShare(g) <= 1 / 6
// what cost the points, when it is the same everywhere: { lost, many }. Of a missing idea only the big rows are asked.
export function lossOf(g) {
  const rows = rowsOf(g).filter((c) => !c.empty && c.awarded < c.possible)
  const asked = kindOf(g) === 'idea' ? rows.filter((c) => bigMiss(c, g)) : rows
  const lost = asked[0]?.lost
  return lost && asked.every((c) => c.lost === lost) ? { lost, many: asked.length > 1 } : null
}
const NO_IDEA = /\bidea\w*\b[^.,;]*\b(not|missing|lacking|puuttu\w*|ei)\b|\b(missing|lacks?|puuttu\w*)\b[^.,;]*\bidea/i
// the grader's own sentence, unless it speaks of a missing idea where none is
export function firstLine(g) {
  const line = text(g?.first?.line, 300)
  return kindOf(g) === 'gaps' && NO_IDEA.test(line) ? '' : line
}
const lostOf = (v) => (LOST.includes(v?.lost) ? { lost: v.lost } : {})
// the rows of points: the parts of a task in parts, the criteria otherwise
export function rowsOf(g) {
  if (Array.isArray(g?.parts) && g.parts.length) return g.parts.map((p) => ({ part: String(p.label ?? ''), awarded: num(p.points), possible: num(p.max_points), gap: text(p.gap, 160), ...lostOf(p), ...(p.empty === true && !num(p.points) ? { empty: true } : {}) }))
  return (Array.isArray(g?.criteria) ? g.criteria : []).map((c) => ({ criterion: String(c?.criterion ?? ''), awarded: num(c?.awarded), possible: num(c?.possible), gap: text(c?.gap, 160), ...lostOf(c) }))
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
  const deeper = v.deeper === true
  const shorter = v.shorter === true && !deeper // from first principles: nobody is sent on to a shorter way
  const shorterCourse = shorter ? courseId(v.shorterCourse || v.shorter_course) : ''
  return {
    name,
    summary: (Array.isArray(v.summary) ? v.summary : []).map((s) => text(s, 160)).filter(Boolean).slice(0, 4),
    note: text(v.note, 400),
    courses,
    ...(deeper ? { deeper } : {}),
    shorter,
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
    if (Array.isArray(p.rows) && Array.isArray(p.work)) {
      out.previous.asked = text(p.asked, 20)
      out.previous.rows = p.rows.slice(0, 40).map((c) => ({ row: text(c?.row, 8), awarded: num(c?.awarded), possible: num(c?.possible), evidence: text(c?.evidence, 400), ground: text(c?.ground, 10), ...lostOf(c), basis: text(c?.basis, 400), comment: text(c?.comment, 600) }))
      out.previous.work = p.work.slice(0, 2000).map((i) => ({ kind: text(i?.kind, 10), value: text(i?.value, 4000), ...(i?.mark ? { mark: text(i.mark, 40) } : {}) }))
    }
  }
  const f = v?.firstWay
  if (text(f?.text, 1)) out.firstWay = { name: text(f.name, 60), points: num(f.points), max: num(f.max), text: text(f.text, 8000) }
  return out
}
// a short mark of a text, a figure or a picture: the same mark, the same thing
export function workMark(v) {
  let h = 5381
  for (const ch of String(v ?? '')) h = ((h * 33) ^ ch.codePointAt(0)) >>> 0
  return h.toString(36)
}
// the rows of the last grading with the answer it graded (lists of items, public/answer.js), so that a row whose work is the
// same can keep its points (server/rows.mjs). Nothing for a grading from before the rows had ids.
export function rowsBefore(grading, lists) {
  const r = grading?.result
  if (!r?.asked || !Array.isArray(r.criteria) || !r.criteria.every((c) => c?.row)) return {}
  return { asked: r.asked, rows: r.criteria, work: lists.flat().map((i) => (i.kind === 'image' || i.kind === 'figure' ? { kind: i.kind, mark: workMark(i.value) } : { kind: i.kind, value: i.value })) }
}
export const previousOf = (grading) => {
  const r = grading?.result
  if (!r) return undefined
  return { points: num(r.points), max: num(r.max_points), criteria: rowsOf(r).map((c) => ({ criterion: c.part ? `Part ${c.part})` : c.criterion, awarded: c.awarded, possible: c.possible })) }
}

// What a grading may carry while the full grading is locked (a ready-made task, below the share). gradeview.js never draws
// the rest below the lock; the server (cloud/worker.js) also holds it back, so it is not in the answer the browser gets,
// only the full one when it may open. The whole grading stays stored, and opens for everyone once any grading of the task
// reaches the lock (guideOpen). Kept: the points, the first view, the quality, a slip, and per row its points, its one-word
// `lost`, and — for a row that is not a big miss — its name and small gap (exactly what the page shows). Dropped: the
// verdict, the issues and their fixes, to_full_points, improvements, the comparison, the way, and every word of a big-miss
// row. Severities are kept with no text, so kindOf and levelOfRow read the same rows on the page as on the server.
export function heldGrading(g) {
  if (!g || typeof g !== 'object') return g
  const held = { points: num(g.points), max_points: num(g.max_points) }
  if (g.empty === true) held.empty = true
  if (Number.isFinite(g.quality)) held.quality = g.quality
  const first = cleanFirst(g.first)
  if (first) held.first = first
  if (typeof g.asked === 'string' && g.asked) held.asked = g.asked
  if (Array.isArray(g.issues)) held.issues = g.issues.map((i) => ({ severity: i?.severity === 'major' ? 'major' : 'minor' }))
  if (kindOf(g) === 'slip') {
    const slip = cleanSlip(g.slip)
    if (slip) held.slip = slip
  }
  const norms = rowsOf(g)
  const keep = (raw, i, isPart) => {
    const open = levelOfRow(norms[i], g) !== 'lock'
    const out = isPart
      ? { label: String(raw.label ?? ''), points: num(raw.points), max_points: num(raw.max_points), ...(raw.empty === true ? { empty: true } : {}) }
      : { awarded: num(raw.awarded), possible: num(raw.possible) }
    if (typeof raw.row === 'string' && raw.row) out.row = raw.row
    if (LOST.includes(raw.lost)) out.lost = raw.lost
    if (open) {
      if (!isPart && typeof raw.criterion === 'string' && raw.criterion) out.criterion = raw.criterion
      if (typeof raw.gap === 'string' && raw.gap) out.gap = raw.gap
    }
    return out
  }
  if (Array.isArray(g.parts) && g.parts.length) held.parts = g.parts.map((p, i) => keep(p, i, true))
  else if (Array.isArray(g.criteria)) held.criteria = g.criteria.map((c, i) => keep(c, i, false))
  return held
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
