// One worked step for a student who is stuck: after three real tries that all stayed below the lock (public/ways.js) the
// Grade tab offers the first step that is missing, and only that one. Pure. The step itself is made in server/onestep.mjs.
import { answerSignature } from './answer.js'
import { guideOpen } from './ways.js'
import { isMechanical } from './learning.js'
import { prose } from './methods.js'

export const TRIES = 3
export const NO_STEP = 'A worked step comes after three graded tries with changed work, and not in an exam.'
const text = (g) => {
  const parts = Array.isArray(g.partSnapshots) && g.partSnapshots.length ? g.partSnapshots.map((p) => p.answerHtml) : [g.answerSnapshot]
  const written = (h) => /<img\b/i.test(h) || /\S/.test(h.replace(/<[^>]*>|&nbsp;/g, ''))
  return parts.some((h) => written(h || '')) ? parts.map((h) => answerSignature(h || '')).join('\n') : ''
}
// graded answers that differ from each other: the same answer graded again is no new try, and an empty one is none
export const triesOf = (task) => new Set((task?.gradings || []).filter((g) => g?.result && g.result.empty !== true).map(text).filter(Boolean)).size

// A drill of one technique is left out: its one step is its answer. So is a second way, which nobody may give away, and
// everything of an exam.
export const mayStep = (task, set, lock) =>
  Boolean(task) && !task.way && set?.mode !== 'exam' && !task.officialGrade && !task.doc && !isMechanical(task, set) && !guideOpen(task, lock) && triesOf(task) >= TRIES

const line = (v, n) => prose(v, n).replace(/\s+/g, ' ')
export function cleanStep(s) {
  const out = { where: line(s?.where, 300), step: prose(s?.step, 1200), why: line(s?.why, 400), next: line(s?.next, 300) }
  return out.step ? out : null
}
