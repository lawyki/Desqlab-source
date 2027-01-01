// Where the calculator (public/calcui.js), the results while one writes (public/live.js) and the graph builder
// (public/graphui.js) may be used:
//   part A of a maths exam   locked: its first tasks, skills and algebra
//   Calculus I, and the      the same: they are done by hand, apart from the tasks that ask for decimals and then say so
//   drills (M, M2) of maths
//   physics, documents       open
//   maths, also part B       a plain calculator that gives decimals (public/plaincalc.js). The whole grapher is open in
//                            part B and in every lobby after Algebra I, CAS only where the task's creator opens it
//                            (public/tasktools.js). Nothing is guessed from the statement
// Elsewhere in maths the student can accept CAS all the same (Settings, Ctrl+K). The grader is told (toolUse): what only
// the calculator shows earns no points. Shared by the page, the servers and the sets; no DOM.

import { gradingWaits } from './sets.js'
import { levelOf } from './learning.js'
import { toolsOf } from './tasktools.js'

export const MAX_PART_A = 60
export const isPhysics = (task) => /physics|fysiikka/i.test(task?.subject || '')
// the calculator of physics, where a plain letter is a unit: physics, and a maths task whose creator says so
export const withUnits = (task) => isPhysics(task) || toolsOf(task) === 'physics'

// how many of an exam's first tasks are its part A, until somebody says otherwise. tasks: in the exam's order
export function partAOf(tasks) {
  if (!tasks.length || tasks.some(isPhysics)) return 0
  if (tasks.length > 4) return 4 // as in the matriculation exam
  const n = tasks.findIndex((t) => !['m', 'm2', '1'].includes(levelOf(t)))
  return n < 0 ? tasks.length : n
}

const inPartA = (task, set, tasks) => {
  const at = (set.taskIds || []).indexOf(task.id)
  return at >= 0 && at < (set.exam?.partA ?? partAOf(tasks))
}
function says(task, set = null, tasks = []) {
  if (withUnits(task)) return 'on'
  const own = toolsOf(task, set) || 'off'
  return own !== 'on' && set?.mode === 'exam' && !inPartA(task, set, tasks) ? 'grapher' : own // part B, as in the real exam
}
function ruleOf(task, { set = null, tasks = [], accepted = false } = {}) {
  if (!task) return 'off'
  if (gradingWaits(set) && inPartA(task, set, tasks)) return 'locked'
  const rule = says(task, set, tasks)
  return rule === 'none' ? 'locked' : accepted ? 'on' : rule
}
// a task that is locked because it is done by hand, not because it is in part A
export const byHand = (task, { set = null, tasks = [] } = {}) => Boolean(task) && !(gradingWaits(set) && inPartA(task, set, tasks)) && says(task, set, tasks) === 'none'
// The graph builder: 'on', 'graph' (it draws and shows values, and never where a zero or a peak is), 'off' or 'locked'
// (part A, or by hand). tasks: the ones of the set in its order; accepted: the student accepts CAS where the task is solved without it
export function graphRule(task, opts) {
  const rule = ruleOf(task, opts)
  return rule === 'grapher' ? 'on' : rule
}
// CAS, the spreadsheet and the results while one writes: 'on', 'off' or 'locked'
export function calcRule(task, opts) {
  const rule = ruleOf(task, opts)
  return rule === 'graph' || rule === 'grapher' ? 'off' : rule
}
// Check steps names the solutions only where the task itself is solved with CAS (public/stepwords.js)
export const namesSolutions = (task) => task?.subject === 'Document' || says(task) === 'on'

// what the grader is told about a calculator in the answer: 'allowed', 'accepted' (the task is solved without it, the
// student used it all the same), 'graph' (the grapher that solves nothing is part of the task), 'grapher' (the whole one
// is, as a support), 'none' (by hand) or 'partA' (until the exam's own grading is made; then the task is practice)
export function toolUse(task, { set = null, tasks = [] } = {}) {
  if (task.subject === 'Document') return 'allowed'
  if (set?.mode === 'exam' && !task.officialGrade && inPartA(task, set, tasks)) return 'partA'
  return { on: 'allowed', graph: 'graph', grapher: 'grapher', none: 'none' }[says(task, set, tasks)] || 'accepted'
}
