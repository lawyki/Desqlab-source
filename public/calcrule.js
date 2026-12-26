// Where the calculator (public/calcui.js) may be used. It is a tool for getting numbers faster, never a proof:
//   an exam in maths    locked in part A (its first tasks: skills and algebra), open in part B
//   physics, documents  open
//   maths otherwise     open in an applied task, off in the others until the student turns it on (Settings, or here)
// Shared by the page and the sets (public/sets.js keeps exam.partA); no DOM.

import { gradingWaits } from './sets.js'
import { levelOf } from './learning.js'

export const MAX_PART_A = 60
const isPhysics = (task) => /physics|fysiikka/i.test(task?.subject || '')

// an applied task: measurements, money, percentages, units, or a quantity from the world
const UNIT = '(?:%|\\\\%|€|\\$ ?(?=\\d)|euros?\\b|euroa\\b|km\\b|cm\\b|mm\\b|kg\\b|mg\\b|ml\\b|m\\/s|km\\/h|°C|litres?\\b|liters?\\b|litraa\\b|hours?\\b|tuntia\\b|minutes?\\b|minuuttia\\b|seconds?\\b|sekuntia\\b|met(?:re|er)s?\\b|metriä\\b|years?\\b|vuotta\\b)'
const APPLIED = [
  new RegExp(`\\d\\s*(?:\\\\[,; ]|~|\\\\(?:text|mathrm)\\{\\s*)*${UNIT}`, 'i'),
  /\\(?:text|mathrm)\{\s*(?:m|s|g|N|J|W|V|A|K|h|min)(?:\W|\})/,
  /\b(?:interest|loan|salary|price|costs?|population|measure(?:d|ments?)|korko|korkoa|laina|lainan|palkka|hinta|hinnan|maksaa|väestö|väkiluku|mitattiin|mittaus\w*)\b/i,
]
export function isApplied(html) {
  const text = String(html || '')
    .replace(/<img\b[^>]*?\balt="([^"]*)"[^>]*>/gi, ' $1 ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
  if ((text.match(/\|[^|\n\d]*\d[^|\n]*\|/g) || []).length > 3) return true // a table with numbers in it
  return APPLIED.some((re) => re.test(text))
}

// how many of an exam's first tasks are its part A, until somebody says otherwise. tasks: in the exam's order
export function partAOf(tasks) {
  if (!tasks.length || tasks.some(isPhysics)) return 0
  if (tasks.length > 4) return 4 // as in the matriculation exam
  const n = tasks.findIndex((t) => !['m', 'm2', '1'].includes(levelOf(t)))
  return n < 0 ? tasks.length : n
}

// -> 'on', 'off' (it can be turned on) or 'locked'. tasks: the ones of the set in its order; html: the statement;
// always: the student wants it in every maths task; used: a calculator is in the answer already, or was turned on here
export function calcRule(task, { set = null, tasks = [], html = '', always = false, used = false } = {}) {
  if (!task) return 'off'
  if (gradingWaits(set)) {
    const n = set.exam?.partA ?? partAOf(tasks)
    const at = (set.taskIds || []).indexOf(task.id)
    return at >= 0 && at < n ? 'locked' : 'on'
  }
  return isPhysics(task) || always || used || isApplied(html) ? 'on' : 'off'
}
