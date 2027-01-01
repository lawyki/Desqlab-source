// The rows of a grading. Points are given row by row, each row of the marking guidelines on its own, and the total is added
// up here, never by a model: a grader that sets the total first looks for faults that fit it. The graders are compared row by
// row as well, and a row whose work is the same as last time keeps its points unless every look at it says otherwise.
import { readGuide } from '../public/guideview.js'
import { workMark, LOST } from '../public/ways.js'
import { placeOf } from './departures.mjs'

const label = (v) => String(v ?? '').replace(/\)$/, '').trim()
const short = (v, n = 400) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n)
const sum = (list, get) => list.reduce((a, x) => a + get(x), 0)
// the points add up to every maximum, or the rows are not the whole of the task
const whole = (rows, parts, maxPoints) =>
  rows.length > 0 && rows.every((r) => Number.isInteger(r.possible) && r.possible > 0) &&
  (parts ? rows.every((r) => parts.some((p) => label(p.label) === r.part)) && parts.every((p) => sum(rows.filter((r) => r.part === label(p.label)), (r) => r.possible) === (Number(p.maxPoints) || 0)) : sum(rows, (r) => r.possible) === maxPoints)

// A guide pasted as the exam board writes it: a row is all that ends in its points, "… (2 p.)", "… [1+1 p.]". The brackets
// stay in the text, because they mean something. Alternatives and caps don't add up, and then there are no rows.
const ENDS = /[[(]\s*(\d+(?:\s*\+\s*\d+)*)\s*p\.?\s*[\])]\s*\.?\s*$/
export function boardRows(guidelines) {
  const out = []
  let open = []
  for (const line of String(guidelines || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean)) {
    const m = ENDS.exec(line)
    // (the answer above the rows belongs to none of them)
    if (!m && /^(?:Answer|Vastaus|Source)\s*:/i.test(line)) continue
    open.push(line)
    if (!m) continue
    out.push({ kind: 'item', part: '', points: String(sum(m[1].split('+'), Number)), figure: false, text: open.join(' ') })
    open = []
  }
  return out
}

// -> [{ id, part, possible, text, figure }], or null when the guidelines are not a plain list of points (then the graders
// make their own rows, and only the totals can be compared)
export function rowsFor({ guidelines, parts, maxPoints }) {
  const said = readGuide(guidelines)
  const rows = (parts || said.some((r) => r.kind === 'item') ? said : boardRows(guidelines))
    .filter((r) => r.kind === 'item' && Number(String(r.points).replace(',', '.')) !== 0)
    .map((r, i) => ({ id: `R${i + 1}`, part: parts ? label(r.part) : '', possible: Number(String(r.points).replace(',', '.')), text: r.text, figure: r.figure }))
  return whole(rows, parts, maxPoints) ? rows : null
}

export const rowList = (rows) => `\n\nROWS TO MARK (from the guidelines; give every one of them, by its id):\n${rows.map((r) => `${r.id}${r.part ? ` (part ${r.part})` : ''}, ${r.possible} p: ${short(r.text, 1500)}`).join('\n')}`

// the ground of a loss is what can be looked up; `lost` (ways.js) is the kind of thing, for the page's words
const GROUND = ['', 'wrong', 'missing', 'needed']
export const ROW_FIELDS = {
  row: { type: 'string', description: 'The id in ROWS TO MARK ("R1"). "" only when there is no such list.' },
  evidence: { type: 'string', description: 'The place in the answer that this row was judged by, copied exactly, or "figure 1" / "image 1", or "none".' },
  ground: { type: 'string', enum: GROUND, description: 'On what ground points are missing in this row. "" with full points. wrong: a step this row rests on is wrong. missing: something this row or the question asks for is not there. needed: the solution does not hold without something that is not there.' },
  basis: { type: 'string', description: 'Copied exactly: for wrong the wrong place in the answer, for missing the words of the guidelines or the question that ask for it. For needed: why the solution does not hold, in one sentence. "" with full points.' },
}

// every row is there, each once. A grader that left the ids out but gave the same points in the same order has them by that.
export function withIds(list, rows) {
  if (!Array.isArray(list) || list.length !== rows.length || list.some((c, i) => !c || c.row || Number(c.possible) !== rows[i].possible)) return list
  return list.map((c, i) => ({ ...c, row: rows[i].id }))
}
export const hasRows = (list, rows) => Array.isArray(list) && rows.every((r) => list.filter((c) => c?.row === r.id && Number.isFinite(Number(c.awarded)) && c.awarded !== null && c.awarded !== '').length === 1)

// what a grader sent -> its rows, in the order of the guidelines. failed: ids that Desq's own figure check found wrong.
export function readRows(list, rows, failed = []) {
  return rows.map((r) => {
    const c = list.find((x) => x?.row === r.id)
    const awarded = failed.includes(r.id) ? 0 : Math.max(0, Math.min(r.possible, Math.round(Number(c.awarded))))
    const full = awarded === r.possible
    return {
      row: r.id, ...(r.part ? { part: r.part } : {}), criterion: short(c.criterion, 300) || short(r.text, 300), awarded, possible: r.possible, comment: typeof c.comment === 'string' ? c.comment : '',
      ...(typeof c.gap === 'string' && c.gap && !full ? { gap: c.gap } : {}),
      evidence: short(c.evidence), ...(full ? {} : { ground: GROUND.includes(c.ground) ? c.ground : '', basis: short(c.basis), ...(LOST.includes(c.lost) ? { lost: c.lost } : {}) }),
    }
  })
}

// the points of a grading are the sum of its rows
export function addUp(grade) {
  if (grade.parts) {
    for (const p of grade.parts) p.points = sum(grade.criteria.filter((c) => c.part === label(p.label)), (c) => c.awarded)
    grade.points = sum(grade.parts, (p) => p.points)
  } else grade.points = sum(grade.criteria, (c) => c.awarded)
  return grade
}

// ---------------------------------------------------------------- the same work as last time
const TIED = /täsmälleen|johtopäätök/i
const FIGURE = /\b(?:figure|image|kuva|kuvio)\s*\d/i
// a figure or picture as a mark of its own: it is the same one or it is not
export function workText(lists) {
  const items = lists.flat().filter(Boolean)
  return {
    text: items.map((i) => (i.kind === 'text' || i.kind === 'math' ? i.value : ' ')).join(' ').replace(/\s+/g, ' ').trim(),
    drawn: items.filter((i) => i.kind === 'figure' || i.kind === 'image').map((i) => i.mark || workMark(i.value)).join(' '),
  }
}
const quotes = (c) => [c.evidence, c.ground === 'wrong' ? c.basis : ''].filter((q) => q && !/^none$/i.test(q))
// Did the graders now judge this row by places that were all there before, and is what counted then still there? A quote that
// is found nowhere says nothing. A row that by its own words stands or falls with the rows before it (TIED) is the same only
// when the whole answer is.
export function sameWork(before, now, old, looks, words = '') {
  if (before.text === now.text && before.drawn === now.drawn) return true
  if (TIED.test(words)) return false
  if (!old.evidence) return false // graded before the rows kept their places
  const was = quotes(old)
  const is = looks.flatMap(quotes)
  if ([...was, ...is].some((q) => FIGURE.test(q)) && before.drawn !== now.drawn) return false
  const found = [...was.map((q) => [q, before.text, now.text]), ...is.map((q) => [q, now.text, before.text])].filter(([q, home]) => !FIGURE.test(q) && placeOf(q, home))
  const seen = found.length > 0 || [...was, ...is].some((q) => FIGURE.test(q))
  return seen && found.every(([q, , other]) => placeOf(q, other))
}

// ---------------------------------------------------------------- comparing
// a loss names something that can be looked up
function grounded(c, row, { answer, asked }) {
  if (c.awarded === row.possible) return true
  if (c.ground === 'wrong') return FIGURE.test(c.basis) || Boolean(placeOf(c.basis, answer))
  if (c.ground === 'missing') return Boolean(placeOf(c.basis, asked))
  return c.ground === 'needed' && Boolean(c.basis)
}
const alike = (a, b) => a.awarded === b.awarded && (a.ground === 'wrong') === (b.ground === 'wrong')

// One decision for each row: { points } when it is settled, { open: [the looks at it], keep } when a third grader has to judge it.
// keep: the points it falls back to when the third does not agree with a change on unchanged work.
// texts: { answer, asked }, before / now: workText, old: the rows of the last grading, moved: ids with a departure not agreed on
export function decideRows({ rows, first, second, old, before, now, texts, moved = [], failed = [] }) {
  return rows.map((r, i) => {
    const [a, b] = [first[i], second[i]]
    if (failed.includes(r.id)) return { id: r.id, points: 0, from: a }
    const was = before && old?.find((c) => c.row === r.id)
    const same = Boolean(was) && sameWork(before, now, was, [a, b], r.text)
    const sure = grounded(a, r, texts) && grounded(b, r, texts)
    if (moved.includes(r.id)) return { id: r.id, open: [a, b], same }
    if (alike(a, b) && sure) {
      if (!same || was.awarded === a.awarded) return { id: r.id, points: a.awarded, from: a, same }
      return { id: r.id, open: [a, was], keep: was, same }
    }
    if (same && [a, b].some((c) => c.awarded === was.awarded)) return { id: r.id, points: was.awarded, from: [a, b].find((c) => c.awarded === was.awarded), same, kept: true }
    return { id: r.id, open: same ? [a, b, was] : [a, b], same }
  })
}

// What the third grader gets. It hears of looks at a row, never of whose they are or that one of them is older.
export function openText(rows, decided) {
  const row = (id) => rows.find((r) => r.id === id)
  const look = (c) => `${c.awarded}/${c.possible}, judged by: ${short(c.evidence, 300) || 'none'}${c.ground ? `, lost (${c.ground}): ${short(c.basis, 300)}` : ''}${c.comment ? `. ${short(c.comment, 300)}` : ''}`
  const looks = (list) => {
    const said = [...new Set([...list].sort((a, b) => a.awarded - b.awarded).map(look))]
    return said.map((s) => `\n  - ${s}`).join('')
  }
  const settled = decided.filter((d) => d.points !== undefined)
  const open = decided.filter((d) => d.open)
  return `\n\nTWO GRADERS marked this answer separately, row by row.${
    settled.length ? `\nSETTLED rows. Give exactly these points, and write comments and issues that fit them:\n${settled.map((d) => `- ${d.id}: ${d.points}/${row(d.id).possible}${d.from?.ground ? `, lost (${d.from.ground}): ${short(d.from.basis, 300)}` : ''}`).join('\n')}` : ''}${
    open.length ? `\nOPEN rows. Here the looks at the answer differ, or a loss had nothing to show for it:\n${open.map((d) => `- ${d.id}:${looks(d.open)}`).join('\n')}
Judge each open row alone, by its own words and by the answer itself, as if it were the only row there is. The settled rows, the total and the other open rows say nothing about it. A point stands only when you can show the place that earns it, and a loss only when you can copy what is wrong or the words that ask for what is missing. Each look can be wrong. Never take the mean, and never side with one because it is higher, lower or better worded.` : ''}
Then submit the whole grading as your own, and do not mention the graders or the looks anywhere in it.`
}

// The final rows. third: what the third grader gave, or null. recheck: this row's work is the same as last time, but the
// earlier points were wrong, and the page says so.
export function settleRows({ decided, first, third, old }) {
  return decided.map((d, i) => {
    const said = (third || first)[i]
    let points = said.awarded
    let from = said
    if (d.points !== undefined) [points, from] = [d.points, d.from]
    else if (d.keep && (!third || said.awarded !== d.open[0].awarded)) [points, from] = [d.keep.awarded, d.keep]
    const was = old?.find((c) => c.row === d.id)
    // the words of whoever gave these points
    const c = said.awarded === points ? said : { ...said, gap: undefined, evidence: from.evidence, ground: from.ground, lost: from.lost || undefined, basis: from.basis, comment: from.comment || (from.ground ? from.basis : '') }
    return { ...c, awarded: points, ...(d.same && was && was.awarded !== points ? { recheck: true } : {}) }
  })
}

// an issue names the row it cost points in; one whose row is full cost nothing
export function fitIssues(grade) {
  for (const i of Array.isArray(grade.issues) ? grade.issues : []) {
    const c = grade.criteria.find((x) => x.row === i.row)
    if (!c || c.awarded >= c.possible) delete i.row
    if (!i.row && i.severity === 'major') i.severity = 'minor'
  }
  return grade
}
