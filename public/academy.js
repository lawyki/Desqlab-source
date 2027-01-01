// Academy: one road through a whole subject, made of short sets of tasks. Which tasks make a stone, what is done and
// what comes next; no DOM (test/academy.test.mjs). The page is public/academyui.js.
//
// A stone is made from a topic's tasks each time and never stored: only where the student began is kept in the browser.
import { COURSES } from './courses.js'

// how much of the road a course may take, by what the exam asks of it (judgement, not a count of old exams)
const WEIGHT = { MAY1: 1, MAA2: 3, MAA3: 2, MAA4: 3, MAA5: 3, MAA6: 6, MAA7: 4, MAA8: 3, MAA9: 1, MAA10: 3, MAA11: 2, MAA12: 3, FY1: 1, FY2: 2, FY3: 3, FY4: 6, FY5: 4, FY6: 5, FY7: 5, FY8: 3 }
// the exam days of spring 2027 (the exam board's preliminary list) and the days kept free for whole old exams
export const EXAM_DAY = { math: '2027-03-24', physics: '2027-03-30' }
export const OLD_EXAM_DAYS = 14
const BASICS = 6
const BEYOND = 4

export const coursesOf = (space) => COURSES.filter((c) => /^FY/.test(c.id) === (space === 'physics'))

// n tasks in runs of about four, never a lonely one at the end
export function runs(list) {
  const k = Math.max(1, Math.round(list.length / 4))
  const out = []
  for (let i = 0, at = 0; i < k; i++) {
    const n = Math.ceil((list.length - at) / (k - i))
    out.push(list.slice(at, at + n))
    at += n
  }
  return out.filter((x) => x.length)
}

// the first n of a ranked list, where what is done keeps its place on the road before what is not
function pick(list, n) {
  if (list.length <= n) return list
  const keep = new Set([...list.filter((t) => t.done), ...list.filter((t) => !t.done)].slice(0, n))
  return list.filter((t) => keep.has(t))
}
const ranked = (list, rank) => list.map((t, i) => [rank(t), i, t]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2])

// The stones of one topic. A task: { key, level, origin, training, assigned, done }. Basics first and short, then what
// the exam asks with the real exam tasks leading, then the way past the exam, which nobody has to take.
export function stonesOf(topicId, tasks, weight = 3) {
  const drill = (t) => !t.origin && (t.level === 'm' || t.level === 'm2')
  const wanted = (list) => ranked(list, (t) => (t.training || t.assigned ? 0 : 1))
  const m = pick(wanted(tasks.filter((t) => drill(t) && t.level === 'm')), 2)
  const m2 = pick(wanted(tasks.filter((t) => drill(t) && t.level === 'm2')), 1)
  const one = pick(wanted(tasks.filter((t) => !t.origin && t.level === '1')), BASICS - m.length - m2.length)
  const basics = [...m, ...m2, ...one]

  const exam = ranked(tasks.filter((t) => t.origin || t.level === '2'), (t) =>
    t.origin === 'yo' ? (t.training ? 0 : 3) : t.training ? 1 : t.assigned ? 2 : t.level === '2' ? 4 : 5)
  const room = 4 + 2 * weight // 6 tasks in a light course, 16 in the one that weighs most
  // what was chosen for the exam always has its place, up to a length one still sees the end of
  const chosen = exam.filter((t) => t.training).length
  const wantedExam = pick(exam, Math.min(20, Math.max(room, chosen)))
  // one or two drills are no stone of their own: they open the first set instead
  const few = basics.length < 3 && wantedExam.length > 0
  // and one exam task alone closes the basics
  const lone = !few && wantedExam.length === 1
  if (lone) basics.push(...wantedExam)
  const sets = lone ? [] : runs(few ? [...basics, ...wantedExam] : wantedExam)
  const beyond = pick(wanted(tasks.filter((t) => !t.origin && t.level === 'pink')), BEYOND)

  const out = []
  const add = (kind, list, n = 1, of = 1) => {
    if (!list.length) return
    const done = list.filter((t) => t.done).length
    out.push({ id: `${topicId}~${kind}${n > 1 ? n : ''}`, topic: topicId, kind, n, of, tasks: list, done, walked: done === list.length })
  }
  // whoever solved the topic's ordinary tasks knows the method: drills that were left behind hold nobody back
  const fluent = one.length > 1 && one.every((t) => t.done)
  if (!few) add('basics', fluent ? basics.filter((t) => t.done || !drill(t)) : basics)
  sets.forEach((list, i) => add('exam', list, i + 1, sets.length))
  add('beyond', beyond)
  return out
}

// The whole road: [{ course, stones, walked, total }]. A topic that two courses share stands in the first of them.
export function roadOf(space, tasksOfTopic) {
  const seen = new Set()
  return coursesOf(space).map((course) => {
    const topics = course.topics.filter((t) => !seen.has(t.id) && seen.add(t.id))
    const stones = topics.flatMap((t) => stonesOf(t.id, tasksOfTopic(t.id), WEIGHT[course.id] || 3))
    const must = stones.filter((s) => s.kind !== 'beyond')
    return { course, stones, total: must.length, walked: must.filter((s) => s.walked).length }
  })
}

// Where the road goes on: the first stone that is not walked from the chosen start on, then whatever was left before it.
// A course the student has shown to know is passed by.
export function nextStone(road, { start = '', known = [] } = {}) {
  const all = road.filter((c) => !known.includes(c.course.id)).flatMap((c) => c.stones.filter((s) => s.kind !== 'beyond').map((s) => ({ ...s, course: c.course.id })))
  let from = all.findIndex((s) => s.id === start)
  // a start that names a course, or a stone that is not there any more
  if (from < 0) from = all.findIndex((s) => s.course === start)
  if (from < 0) from = all.findIndex((s) => s.topic === start.split('~')[0])
  const open = (s) => !s.walked
  return all.slice(Math.max(0, from)).find(open) || all.find(open) || null
}

// the stone that holds this task, for a start "from my latest work"
export const stoneWith = (road, key) => road.flatMap((c) => c.stones).find((s) => s.kind !== 'beyond' && s.tasks.some((t) => t.key === key)) || null

// One task that tells whether a course is known: of the exam's level, not tried before, from the end of the course
export function testTask(part) {
  const open = part.stones.filter((s) => s.kind === 'exam').flatMap((s) => s.tasks).filter((t) => !t.tried && !t.hidden)
  return open.findLast((t) => t.training) || open.at(-1) || null
}

// What is left and how many sets a day reach the end in time: { days, left, perDay }, null once the exam is over
export function paceOf(road, space, { known = [], now = new Date() } = {}) {
  const [y, m, d] = EXAM_DAY[space].split('-').map(Number)
  const days = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5)
  if (days < 0) return null
  const left = road.filter((c) => !known.includes(c.course.id)).reduce((a, c) => a + c.total - c.walked, 0)
  return { days, left, perDay: days > OLD_EXAM_DAYS ? Math.ceil(left / (days - OLD_EXAM_DAYS)) : 0 }
}

// what is kept for a subject, read carefully: it is only text from a store
const str = (x) => (typeof x === 'string' && x.length < 200 ? x : '')
const courses = (x) => [...new Set((Array.isArray(x) ? x : []).filter((id) => COURSES.some((c) => c.id === id)))]
const testOf = (t) => (t && str(t.course) && str(t.key) ? { course: t.course, key: t.key } : null)
export function cleanKept(k) {
  return { start: str(k?.start), known: courses(k?.known), walked: (Array.isArray(k?.walked) ? k.walked : null)?.filter(str) || null, test: testOf(k?.test) }
}

// ---- the same on every device: meta/academy.json of the notebook, { math: { start, known, test }, physics: … }.
// A device sends what was changed, never the whole, so two devices don't undo each other's choices.
export const SUBJECTS = ['math', 'physics']
export function cleanRecord(r) {
  const out = {}
  for (const s of SUBJECTS) {
    if (!r?.[s] || typeof r[s] !== 'object') continue
    const { start, known, test } = cleanKept(r[s])
    out[s] = { start, known, test }
  }
  return out
}
// a change: { start?, know?: [courses], unknow?: [courses], test?: { course, key } or null }
export function cleanChange(c) {
  const out = {}
  if (str(c?.start)) out.start = c.start
  if (courses(c?.know).length) out.know = courses(c.know)
  if (courses(c?.unknow).length) out.unknow = courses(c.unknow)
  if (c && 'test' in c) out.test = testOf(c.test)
  return out
}
export function withChange(kept, change) {
  const c = cleanChange(change)
  const k = cleanKept(kept)
  return { start: c.start || k.start, known: [...new Set([...k.known, ...(c.know || [])])].filter((x) => !c.unknow?.includes(x)), test: 'test' in c ? c.test : k.test }
}
// what made `after` of `before`
export function changeOf(before, after) {
  const a = cleanKept(before)
  const b = cleanKept(after)
  const out = {}
  if (b.start && a.start !== b.start) out.start = b.start
  if (a.test?.key !== b.test?.key || a.test?.course !== b.test?.course) out.test = b.test
  return cleanChange({ ...out, know: b.known.filter((x) => !a.known.includes(x)), unknow: a.known.filter((x) => !b.known.includes(x)) })
}
// two changes that wait, as one: the later one decides
export function mergeChanges(first, then) {
  const a = cleanChange(first)
  const b = cleanChange(then)
  return cleanChange({
    ...a, ...b,
    know: [...(a.know || []).filter((x) => !b.unknow?.includes(x)), ...(b.know || [])],
    unknow: [...(a.unknow || []).filter((x) => !b.know?.includes(x)), ...(b.unknow || [])],
  })
}
