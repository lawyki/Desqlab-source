// Where the question and the marking guidelines disagree. The guidelines are the default. A grader who thinks that they are
// wrong at one place names it as a departure, and it changes points only when the graders agree on it: otherwise the
// guidelines hold and the grading says that it is disputed. Decided here, by code, never by one model alone.

import { addUp } from './rows.mjs'

export const KINDS = ['unasked', 'missing', 'wrong']

// the field both graders fill in (submit_grade and submit_marks)
export const DEPARTURES = {
  type: 'array',
  description: 'Places where the marking guidelines and the question disagree and where that changes the points of THIS answer (see GUIDELINES AND QUESTION). Usually empty. Empty without guidelines.',
  items: {
    type: 'object',
    properties: {
      kind: { type: 'string', enum: KINDS, description: 'unasked: the guidelines want something that the question does not ask for and the solution does not need. missing: the question asks for something in plain words and the guidelines leave it out. wrong: the guidelines contain an error, or belong to another version of the question.' },
      part: { type: 'string', description: 'The label of the part ("a"), or "" in a task without parts.' },
      row: { type: 'string', description: 'The id of the row in ROWS TO MARK whose points it changes, or "" when there is no such list.' },
      quote: { type: 'string', description: 'The few words that this is about, copied exactly, character by character: from the guidelines for unasked and wrong, from the task statement for missing. Only the words of this one demand, never a whole list.' },
      demand: { type: 'string', description: 'What it is, as a short phrase: "comparing the result with the tabulated value".' },
      reason: { type: 'string', description: 'Why the two disagree, in one sentence.' },
      effect: { type: 'string', enum: ['up', 'down'], description: 'up: the answer gets more points than the guidelines alone would give. down: fewer.' },
      points: { type: 'integer', description: 'By how many points.' },
      board: { type: 'boolean', description: 'true only when the guidelines themselves say, for example in their last line "Source: …", that they are the Matriculation Examination Board\'s own guide.' },
    },
    required: ['kind', 'part', 'row', 'quote', 'demand', 'reason', 'effect', 'points', 'board'],
  },
}

const label = (v) => String(v ?? '').replace(/\)$/, '').trim()
const bare = (s) => String(s ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')

// where the quoted words stand, [from, to] in the text without spaces and signs; null when they are not there, or are
// so many that they would match anything
export function placeOf(quote, text) {
  const whole = bare(text)
  for (const q of [quote, ...String(quote ?? '').split(/…|\.\.\./).sort((a, b) => b.length - a.length)].map(bare)) {
    if (q.length < 4 || q.length > 300) continue
    const at = whole.indexOf(q)
    if (at >= 0) return [at, at + q.length]
  }
  return null
}

// what a grader sent -> the departures that can be compared. Without guidelines there is nothing to depart from.
export function cleanDepartures(list, { guidelines, statement, maxPoints }) {
  if (!String(guidelines ?? '').trim()) return []
  return (Array.isArray(list) ? list : [])
    .filter((d) => KINDS.includes(d?.kind) && typeof d.demand === 'string' && d.demand.trim())
    .slice(0, 5)
    .map((d) => ({
      kind: d.kind,
      part: label(d.part),
      ...(/^R\d+$/.test(d.row) ? { row: d.row } : {}),
      demand: d.demand.replace(/\s+/g, ' ').trim().slice(0, 300), // one line: it stands in a list of the next prompt
      reason: String(d.reason ?? '').trim().slice(0, 500),
      effect: d.kind === 'unasked' ? 'up' : d.kind === 'missing' ? 'down' : d.effect === 'down' ? 'down' : 'up',
      points: Math.max(1, Math.min(maxPoints, Math.round(Number(d.points) || 0))),
      ...(d.board === true ? { board: true } : {}),
      at: placeOf(d.quote, d.kind === 'missing' ? statement : guidelines),
    }))
}

// the same place, read the same way
export const same = (a, b) => a.kind === b.kind && a.effect === b.effect && Boolean(a.at && b.at) && a.at[0] < b.at[1] && b.at[0] < a.at[1]
const without = (list, others) => list.filter((d) => !others.some((o) => same(d, o)))

// the points of the part it is about, or of the whole task
const rowAt = (grade, d) => (d.row ? grade.criteria?.find((c) => c.row === d.row) : undefined)
const pointsAt = (grade, d) => rowAt(grade, d)?.awarded ?? grade.parts?.find((p) => label(p.label) === d.part)?.points ?? grade.points

// Two graders' departures. stands: both name it. open: only one names it, and the other's points say nothing against it.
// disputed: the other one's points go against it.
export function compareDepartures(one, two) {
  const out = { stands: [], open: [], disputed: [] }
  for (const [mine, other] of [[one, two], [two, one]]) {
    for (const d of mine.departures) {
      if (other.departures.some((o) => same(d, o))) {
        if (mine === one) out.stands.push(d)
        continue
      }
      const [m, o] = [pointsAt(mine.grade, d), pointsAt(other.grade, d)]
      out[(d.effect === 'up' ? o < m : o > m) ? 'disputed' : 'open'].push(d)
    }
  }
  return out
}

// after the third grading: an open one stands when the third names it too, and nothing new comes in with it.
// revert: what the third grading did against this.
export function settleDepartures({ stands, open, disputed }, third) {
  const confirmed = open.filter((d) => third.some((t) => same(d, t)))
  const good = [...stands, ...confirmed]
  const revert = without(third, good)
  const left = [...disputed, ...without(open, confirmed)]
  return { stands: good, disputed: [...left, ...without(revert, left)], revert }
}

// takes departures back out of a grading: the points are what the guidelines give
export function holdGuidelines(grade, departures) {
  for (const d of departures) {
    const by = d.effect === 'up' ? -d.points : d.points
    const put = (g) => (g.points = Math.max(0, Math.min(g.max_points, g.points + by)))
    const row = rowAt(grade, d)
    if (row) {
      row.awarded = Math.max(0, Math.min(row.possible, row.awarded + by))
      addUp(grade)
    } else if (!grade.parts?.length) put(grade)
    else {
      const p = grade.parts.find((x) => label(x.label) === d.part) || [...grade.parts].sort((a, b) => (d.effect === 'up' ? b.points - a.points : b.max_points - b.points - (a.max_points - a.points)))[0]
      put(p)
      grade.points = grade.parts.reduce((a, x) => a + x.points, 0)
    }
  }
  return grade
}

const shown = ({ at, row, ...d }) => d
// what the page shows: unasked (nothing was lost), corrected (the question went before the guidelines), disputed
export function showDepartures(grade, stands, disputed) {
  const unasked = stands.filter((d) => d.kind === 'unasked').map(({ demand, points, board }) => ({ demand, points, ...(board ? { board } : {}) }))
  const corrected = stands.filter((d) => d.kind !== 'unasked').map(shown)
  if (unasked.length) grade.unasked = unasked
  if (corrected.length) grade.corrected = corrected
  if (disputed.length) grade.disputed = disputed.map(shown)
  return grade
}

// the rulings the third grading works under
export function rulingText({ stands, open, disputed }) {
  if (!stands.length && !open.length && !disputed.length) return ''
  const row = (d) => `- ${d.part ? `part ${d.part}) ` : ''}${d.demand} (${d.kind}, ${d.effect === 'up' ? '+' : '-'}${d.points} p): ${d.reason.replace(/\s+/g, ' ')}`
  const part = (list, words) => (list.length ? `\n${words}\n${list.map(row).join('\n')}` : '')
  return `\n\nWHERE GUIDELINES AND QUESTION MAY DISAGREE. This is decided for this grading:${
    part(stands, 'Both graders found these on their own. They stand: grade by the question here, and name them in departures again.')}${
    part(disputed, 'The graders do not agree on these. The guidelines hold: give and take these points exactly as the guidelines say, and do not name them in departures.')}${
    part(open, 'Only one grader named these, and the other did not object. Read the question and the guidelines yourself. If the two really disagree there, grade by the question and name it in departures, with the same words quoted. If you are not sure, the guidelines hold.')}
Everywhere else the guidelines hold. Do not add a departure of your own.`
}
