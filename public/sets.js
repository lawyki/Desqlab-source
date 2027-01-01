// Task sets and multi-part tasks: the rules shared by the Worker, the local server and the browser notebook. Pure.
import { leanSummary, studentSteps } from './lean.js'
import { cleanSkills, markHelp, markMovedOn, recordFirstTry, firstTryOf, firstMajors, majorsOf, shapeOf } from './learning.js'
import { cleanDoc } from './assembly.js'
import { cleanDeck, countSlides } from './slides.js'
import { cleanOrigin, withGuideSource, cleanPlace, cleanAssigned, cleanTraining } from './origins.js'
import { cleanTitles, titlesOf } from './titles.js'
import { cleanTools } from './tasktools.js'
import { cleanDate, cleanTime } from './examdays.js'
import { wayNo } from './ways.js'

export const SUBJECT_LIST = ['Mathematics (long)', 'Mathematics (short)', 'Physics', 'Chemistry', 'Biology', 'Other']
export const COURSES = ['MAA02', 'MAA03', 'MAA04', 'MAA05', 'MAA06', 'MAA07', 'MAA08', 'MAA09', 'MAA10', 'MAA11', 'MAA12', 'MAA18', 'FY1', 'FY2', 'FY3', 'FY4', 'FY5', 'FY6', 'FY7', 'FY8']
export const EXAM_MINUTES = 360 // the YO exam
export const ID_RE = /^[a-z0-9-]+$/i

const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '')
const isoOrNull = (v) => (typeof v === 'string' && /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(v) ? v : null)
const randomHex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('')
// The day and seven letters or digits. Six hex ones (until 2027) were too few for thousands of tasks in a day: one chance in
// four that two of 3000 got the same id, and the second then took the place of the first.
export const newId = (now = new Date().toISOString()) => {
  let end = ''
  while (end.length < 7) for (const b of crypto.getRandomValues(new Uint8Array(12))) if (b < 252 && end.length < 7) end += (b % 36).toString(36)
  return now.slice(0, 10) + '-' + end
}

// ---------------------------------------------------------------- sets
// The fields a client may set. taskIds only changes through setTaskOps, so task.setId stays in step.
const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,60}$/
const LEVEL_IDS = ['m', 'm2', '1', '2', 'pink']
// a task from a lobby pack: "<lobby>/<topic>/<file name without .md>" (public/lobbies.js)
export const PACKREF_RE = /^[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9-]*\/(?:m2|m|1|2|pink)(?:s[0-9]+)?-[0-9]{2,3}-[a-z0-9][a-z0-9-]*$/
// A ready-made set, a level set of a lobby topic: the lobby names it, so those fields do not change (a copy's do).
// The key of its place ("<lobby>/<topic>/<level>/<setNo>"), null for any other set
export const lobbySetKey = (s) => (isReadyMade(s) && SLUG_RE.test(String(s.lobby)) && SLUG_RE.test(String(s.topic)) ? `${s.lobby}/${s.topic}/${s.level}/${Number(s.setNo) > 1 ? Number(s.setNo) : 1}` : null)
export const isReadyMade = (s) => Boolean(s && s.lobby && s.topic && LEVEL_IDS.includes(String(s.level)))
const READY_LOCKED = ['title', 'course', 'subject', 'description', 'mode', 'timeLimitMin']
function cleanFields(body = {}, base = {}) {
  const out = { ...base }
  if (isReadyMade(base) && base.createdAt) {
    body = { ...body }
    for (const k of READY_LOCKED) delete body[k]
  }
  if ('title' in body) out.title = str(body.title, 200).trim() || 'Untitled set'
  if ('course' in body) out.course = str(body.course, 40).trim()
  if ('subject' in body) out.subject = SUBJECT_LIST.includes(body.subject) ? body.subject : out.subject || SUBJECT_LIST[0]
  if ('description' in body) out.description = str(body.description, 5000)
  if ('mode' in body) out.mode = body.mode === 'exam' ? 'exam' : 'practice'
  if ('timeLimitMin' in body) {
    const n = Math.round(Number(body.timeLimitMin))
    out.timeLimitMin = body.timeLimitMin == null || body.timeLimitMin === '' || !(n > 0) ? null : Math.min(n, 24 * 60)
  }
  if ('exam' in body) out.exam = cleanExam(body.exam, base.exam)
  // the day (and time) someone means to sit an exam set (public/examdays.js); a time needs a day
  if ('examDay' in body || 'examTime' in body) {
    const day = cleanDate('examDay' in body ? body.examDay : base.examDay)
    const time = cleanTime('examTime' in body ? body.examTime : base.examTime)
    delete out.examDay
    delete out.examTime
    if (day) Object.assign(out, { examDay: day, ...(time ? { examTime: time } : {}) })
  }
  // tier 'purple': a university-level set (purple accent); always drill, so never an exam
  if ('tier' in body) {
    if (body.tier === 'purple') out.tier = 'purple'
    else delete out.tier
  }
  if (out.tier === 'purple') out.mode = 'practice'
  // the Book / YO / Web set of a lobby topic (public/origins.js): origin and place { lobby, topic } together. It is
  // an ordinary set of one's own (not a ready-made one): it may be renamed, edited and run as an exam.
  if ('origin' in body || 'place' in body) {
    const origin = cleanOrigin('origin' in body ? body.origin : base.origin)
    const place = cleanPlace('place' in body ? body.place : base.place)
    delete out.origin
    delete out.place
    if (origin && place) Object.assign(out, { origin, place })
  }
  // a level set of a lobby topic (public/lobbies.js): lobby, topic, level (m, m2, 1, 2, pink) and setNo (2, 3, ...
  // for a second set of the same level). All of them or none: an incomplete key leaves the set an ordinary one.
  if (['lobby', 'topic', 'level', 'setNo'].some((k) => k in body)) {
    const v = (k) => (k in body ? body[k] : base[k])
    const lobby = String(v('lobby') ?? '').trim()
    const topic = String(v('topic') ?? '').trim()
    const level = String(v('level') ?? '').trim()
    const setNo = Math.round(Number(v('setNo')))
    for (const k of ['lobby', 'topic', 'level', 'setNo']) delete out[k]
    if (SLUG_RE.test(lobby) && SLUG_RE.test(topic) && LEVEL_IDS.includes(level)) {
      Object.assign(out, { lobby, topic, level })
      if (setNo > 1 && setNo < 100) out.setNo = setNo
    }
  }
  // while an exam runs its mode, time and tier stay (cancel the exam first)
  if (base.mode === 'exam' && base.exam?.startedAt && !base.exam?.submittedAt && out.exam?.startedAt) {
    out.mode = 'exam'
    out.timeLimitMin = base.timeLimitMin ?? null
    if (base.tier) out.tier = base.tier
    else delete out.tier
  }
  return out
}

// exam state: { startedAt, minutes (the limit when it started), allowChecks (off by default), submittedAt }. A submitted
// exam stays as it was. partA: its first tasks, solved without the calculator (calcrule.js).
function cleanExam(e, old) {
  if (old?.submittedAt) return old
  if (!e || typeof e !== 'object' || !isoOrNull(e.startedAt)) return null
  const minutes = Math.round(Number(e.minutes))
  const partA = Number.isInteger(e.partA) && e.partA >= 0 ? { partA: Math.min(e.partA, 60) } : {}
  return {
    startedAt: isoOrNull(e.startedAt),
    minutes: minutes > 0 ? Math.min(minutes, 24 * 60) : null,
    allowChecks: e.allowChecks === true,
    ...partA,
    submittedAt: isoOrNull(e.submittedAt),
  }
}

// ---------------------------------------------------------------- exam mode
// none (not an exam), ready (not started), running, timeup (time over, not yet submitted), submitted
export function examPhase(set, now = Date.now()) {
  if (set?.exam?.submittedAt) return 'submitted'
  if (!set || set.mode !== 'exam') return 'none'
  if (!set.exam?.startedAt) return 'ready'
  return now >= examEndsAt(set) ? 'timeup' : 'running'
}
export const examMinutes = (set) => set?.exam?.minutes || set?.timeLimitMin || EXAM_MINUTES
export const examEndsAt = (set) => Date.parse(set.exam.startedAt) + 60000 * examMinutes(set)
// the tasks of an exam are graded when it is submitted, not before (the results stay hidden until then)
export const gradingWaits = (set) => Boolean(set && set.mode === 'exam' && !set.exam?.submittedAt)
export const GRADING_WAITS = 'Exam: the tasks are graded when you submit the exam.'
// step checks during an exam: only when it was started with them allowed
export const examChecksOff = (set) => gradingWaits(set) && !set.exam?.allowChecks

// Desq AI is closed while any exam runs, and for the tasks of an exam that is not submitted yet
export const tutorHeld = (sets, taskId = '') =>
  sets.some((s) => ['running', 'timeup'].includes(examPhase(s)) || (gradingWaits(s) && Boolean(taskId) && (s.taskIds || []).includes(taskId)))

const ISSUE_LABELS = {
  calculation: 'Calculation', reasoning: 'Reasoning', justification: 'Justification', notation: 'Notation',
  units: 'Units', missing_step: 'Missing steps', final_answer: 'Final answer', other: 'Other',
}
// The result page of a submitted exam: points per task, the total, the strongest and weakest tasks in the graders' own
// words, and the mistakes that cost points. No extra call to Claude.
export function examResult(tasks) {
  const rows = tasks.map((t, i) => {
    const og = t.officialGrade
    const g = og ? (t.gradings || []).find((x) => x.id === og.gradingId) : null
    const max = og ? Number(og.max_points) || 0 : Number(t.maxPoints) || 0
    return { n: i + 1, id: t.id, title: t.title || 'Untitled task', max, points: og ? og.points : null, pct: og && max ? Math.round((100 * og.points) / max) : og ? 0 : null, result: g?.result || null }
  })
  const graded = rows.filter((r) => r.points != null)
  const points = graded.reduce((a, r) => a + r.points, 0)
  const max = rows.reduce((a, r) => a + r.max, 0)
  const byPct = [...graded].sort((a, b) => b.pct - a.pct || a.n - b.n)
  const k = Math.min(3, Math.floor(graded.length / 2))
  const brief = (r) => ({ n: r.n, id: r.id, title: r.title, points: r.points, max: r.max })
  const strongest = byPct.slice(0, k).map((r) => ({ ...brief(r), note: r.result?.strengths?.[0] || '' }))
  const weakest = byPct
    .slice(byPct.length - k)
    .reverse()
    .filter((r) => r.pct < 100)
    .map((r) => ({ ...brief(r), note: costliest(r.result) }))
  const kinds = {}
  for (const r of graded) {
    for (const i of r.result?.issues || []) {
      const k2 = ISSUE_LABELS[i.type] ? i.type : 'other'
      kinds[k2] = kinds[k2] || { type: k2, label: ISSUE_LABELS[k2], major: 0, minor: 0 }
      kinds[k2][i.severity === 'major' ? 'major' : 'minor']++
    }
  }
  const issues = Object.values(kinds).sort((a, b) => 2 * b.major + b.minor - (2 * a.major + a.minor))
  return {
    rows: rows.map(({ result, ...r }) => r),
    points, max, pct: max ? Math.round((100 * points) / max) : 0,
    graded: graded.length, total: rows.length, strongest, weakest, issues,
  }
}
// what cost the most points in one grading, in the grader's words
function costliest(result) {
  const lost = (result?.criteria || []).filter((c) => c.possible > c.awarded).sort((a, b) => b.possible - b.awarded - (a.possible - a.awarded))
  if (lost.length) return `${lost[0].criterion} (${lost[0].awarded}/${lost[0].possible})`
  const major = (result?.issues || []).find((i) => i.severity === 'major') || (result?.issues || [])[0]
  return major ? major.explanation : ''
}

export function newSet(body = {}, now = new Date().toISOString()) {
  const set = cleanFields(
    { title: 'Untitled set', course: '', subject: SUBJECT_LIST[0], description: '', mode: 'practice', timeLimitMin: null, ...body },
    { id: ID_RE.test(body.id || '') ? body.id : newId(now) },
  )
  // a personal copy of a ready-made set: the key of the set it was copied from (given when it is made, kept after)
  if (typeof body.copyOf === 'string' && /^[a-z0-9][a-z0-9/-]{0,200}$/.test(body.copyOf) && !isReadyMade(set)) set.copyOf = body.copyOf
  set.taskIds = []
  set.exam = set.exam || null
  set.createdAt = isoOrNull(body.createdAt) || now
  set.updatedAt = now
  return set
}

export function updateSet(set, body, now = new Date().toISOString()) {
  return { ...cleanFields(body, set), updatedAt: now }
}

// set from an import (/api/import, a course chat, a local Desq): everything, with taskIds kept as given
export function importedSet(body, now = new Date().toISOString()) {
  const set = newSet(body, now)
  set.taskIds = Array.isArray(body.taskIds) ? [...new Set(body.taskIds.filter((id) => ID_RE.test(String(id))))] : []
  set.updatedAt = isoOrNull(body.updatedAt) || now
  return set
}

// ops: { add: [taskId], remove: [taskId], order: [taskId], index }
//   add: into this set (at index, default the end), out of any other; remove: they become ungrouped
//   order: the new order; unknown ids are ignored, ids left out keep their place at the end
// Returns { set, added, removed }: the caller updates task.setId for those.
export function setTaskOps(set, ops = {}) {
  let ids = [...(set.taskIds || [])]
  const valid = (list) => (Array.isArray(list) ? list.map(String).filter((id) => ID_RE.test(id)) : [])
  const removed = valid(ops.remove).filter((id) => ids.includes(id))
  ids = ids.filter((id) => !removed.includes(id))
  const added = valid(ops.add).filter((id) => !ids.includes(id))
  if (added.length) {
    const at = Number.isInteger(ops.index) ? Math.max(0, Math.min(ids.length, ops.index)) : ids.length
    ids.splice(at, 0, ...added)
  }
  const order = valid(ops.order)
  if (order.length) {
    const inSet = order.filter((id, i) => ids.includes(id) && order.indexOf(id) === i)
    ids = [...inSet, ...ids.filter((id) => !inSet.includes(id))]
  }
  return { set: { ...set, taskIds: ids }, added, removed }
}

// Points, sizes and counts must be numbers whoever wrote the task: the pages print them as they are, so text there could
// carry HTML. A time that is none becomes now. Changes the task in place and returns it.
const NUMBERS = new Set(['points', 'max_points', 'maxPoints', 'max', 'input_tokens', 'output_tokens', 'index', 'segment', 'timeLimitMin'])
export function plainValues(x) {
  if (!x || typeof x !== 'object') return x
  for (const k of Object.keys(x)) {
    const v = x[k]
    if (v && typeof v === 'object') plainValues(v)
    if (NUMBERS.has(k) && v != null && typeof v !== 'number' && !Array.isArray(x)) x[k] = typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : null
    if (k === 'at' && typeof v === 'string' && Number.isNaN(Date.parse(v))) x[k] = new Date().toISOString()
  }
  return x
}

// ---------------------------------------------------------------- multi-part tasks
// parts: [{ id, label, maxPoints, promptHtml, promptHtmlFi, answerHtml, answerText, lastCheck,
//           promptFiSourceHash, promptFiHash }]. A client sends the editable fields; the step check and the
// translation hashes are the server's own and are kept from the stored part with the same id.
const PART_EDITABLE = ['label', 'maxPoints', 'promptHtml', 'promptHtmlFi', 'answerHtml', 'answerText']
export const PART_LABELS = 'abcdefghijklmnopqrstuvwxyz'.split('')

export function cleanParts(parts, stored = []) {
  if (!Array.isArray(parts) || !parts.length) return undefined
  const byId = new Map((stored || []).map((p) => [p.id, p]))
  return parts.slice(0, 26).map((p, i) => {
    const old = byId.get(p?.id) || {}
    const out = {
      id: ID_RE.test(String(p?.id || '')) ? String(p.id) : randomHex(4),
      label: str(p?.label, 8).trim() || PART_LABELS[i],
      maxPoints: Math.max(0, Math.min(60, Math.round(Number(p?.maxPoints)) || 0)),
      promptHtml: str(p?.promptHtml, 200000),
      promptHtmlFi: str(p?.promptHtmlFi, 200000),
      answerHtml: str(p?.answerHtml, 2000000),
      answerText: str(p?.answerText, 200000),
      lastCheck: old.lastCheck ?? null,
      promptFiSourceHash: old.promptFiSourceHash ?? null,
      promptFiHash: old.promptFiHash ?? null,
    }
    for (const k of PART_EDITABLE) if (!(p && k in p) && k in old) out[k] = old[k]
    // the part's Lean statement stays, but its approval goes when the statement it was made from is edited
    if (old.lean) out.lean = leanAfterEdit(old.lean, (old.promptHtml || '') !== out.promptHtml || (old.promptHtmlFi || '') !== out.promptHtmlFi)
    return out
  })
}

// imported parts keep everything they bring (a local Desq, a task-writing chat)
export function importedParts(parts) {
  const clean = cleanParts(parts)
  if (!clean) return undefined
  return clean.map((p, i) => ({
    ...p,
    lastCheck: parts[i]?.lastCheck && typeof parts[i].lastCheck === 'object' ? parts[i].lastCheck : null,
    promptFiSourceHash: typeof parts[i]?.promptFiSourceHash === 'string' ? parts[i].promptFiSourceHash : null,
    promptFiHash: typeof parts[i]?.promptFiHash === 'string' ? parts[i].promptFiHash : null,
  }))
}

export const partsTotal = (parts) => (parts || []).reduce((a, p) => a + (Number(p.maxPoints) || 0), 0)

// applies an edit (body with editable fields) to a stored task; parts are merged, maxPoints follows them, and a
// mode change follows modeChange (a refused one keeps the mode: the caller compares)
export function applyTaskEdit(task, body, editable) {
  const before = { en: task.promptHtml || '', fi: task.promptHtmlFi || '' }
  for (const k of editable) {
    if (!(k in body)) continue
    if (k === 'parts') {
      const parts = cleanParts(body.parts, task.parts)
      if (parts) task.parts = parts
      else delete task.parts
    } else if (k === 'gradingMode') task.gradingMode = modeChange(task, body.gradingMode).mode
    // "Sort my tasks into lobbies" links a task to its pack task; null unlinks it
    else if (k === 'skills') {
      const skills = cleanSkills(body.skills)
      if (skills) task.skills = skills
      else delete task.skills
    }
    // the calculator and the graph builder in this task (public/tasktools.js); anything else: nobody has said
    else if (k === 'tools') {
      if (cleanTools(body.tools)) task.tools = cleanTools(body.tools)
      else delete task.tools
    }
    // help before the first try (the marking guidelines were shown): recorded once, never cleared
    else if (k === 'help') markHelp(task, body.help)
    // "Move on": done with the grade it has (public/learning.js); never cleared by an edit
    else if (k === 'moveOn') body.moveOn === true && markMovedOn(task)
    // what an Assembly document remembers about its placed parts (assembly.js): only the known fields
    else if (k === 'doc') {
      const doc = cleanDoc(body.doc)
      if (doc) task.doc = doc
      else delete task.doc
    }
    // slides (slides.js): the pasted LaTeX and the look
    else if (k === 'deck') {
      const deck = cleanDeck(body.deck)
      if (deck) task.deck = deck
      else delete task.deck
    }
    else if (k === 'originKind') {
      const origin = cleanOrigin(body.originKind)
      if (origin) task.originKind = origin
      else delete task.originKind
    }
    else if (k === 'assigned') {
      if (cleanAssigned(body.assigned)) task.assigned = cleanAssigned(body.assigned)
      else delete task.assigned
    } else if (k === 'training') {
      if (cleanTraining(body.training)) task.training = cleanTraining(body.training)
      else delete task.training
    }
    else if (k === 'packRef') {
      if (typeof body.packRef === 'string' && PACKREF_RE.test(body.packRef)) task.packRef = body.packRef
      else if (body.packRef == null || body.packRef === '') delete task.packRef
    }
    else task[k] = body[k]
  }
  if (task.parts?.length) task.maxPoints = partsTotal(task.parts)
  // Lean (part C): editing the task statement clears the approval of its Lean statement, and of every part's
  // (a part is formalised together with the shared introduction)
  if ((task.promptHtml || '') !== before.en || (task.promptHtmlFi || '') !== before.fi) {
    if (task.lean) task.lean = leanAfterEdit(task.lean, true)
    for (const p of task.parts || []) if (p.lean) p.lean = leanAfterEdit(p.lean, true)
  }
  return task
}

function leanAfterEdit(lean, edited) {
  if (!edited || !lean?.approvedAt) return lean
  const { approvedAt, ...rest } = lean
  return { ...rest, approvedAt: null, statementEdited: true }
}

// ---------------------------------------------------------------- status, for the set view and the sidebar
const hasText = (html) => Boolean(String(html || '').replace(/<br\s*\/?>|&nbsp;|\s/gi, '').length)
// a summary written before this version is made again from the task (cloud/worker.js listTasks)
export const SUMMARY_VERSION = 4
const firstOf = (t) => {
  const f = firstTryOf(t)
  return f ? { points: Number(f.points), max: Number(f.max) || Number(t.maxPoints) || 12, at: f.at || '', ...(f.withHelp ? { help: true } : {}), ...(firstMajors(t) ? { major: firstMajors(t) } : {}) } : undefined
}
export function taskStatus(t) {
  const parts = t.parts || []
  return {
    answered: hasText(t.answerHtml) || parts.some((p) => hasText(p.answerHtml)),
    checked: Boolean(t.lastCheck || parts.some((p) => p.lastCheck)),
    partCount: parts.length || undefined,
    gradingMode: t.gradingMode === 'scored' ? 'scored' : undefined,
    officialPoints: t.officialGrade ? t.officialGrade.points : undefined,
    // the latest grading ("now"): a task is done when it passes the bar, or was moved on (public/learning.js)
    lastScore: (t.gradings || []).length ? Number(t.gradings.at(-1).result?.points) : null,
    lastMajor: majorsOf((t.gradings || []).at(-1)?.result) || undefined,
    movedOn: (t.gradings || []).length && typeof t.movedOn?.at === 'string' ? t.movedOn.at : undefined,
    gradings: (t.gradings || []).length || undefined,
    first: firstOf(t),
    skills: Array.isArray(t.skills) && t.skills.length ? t.skills : undefined,
    shape: shapeOf(t),
    sv: SUMMARY_VERSION,
    // the method of the latest grading, and a second way at another task (public/ways.js)
    way: t.copyOf ? wayNo(t.way) : undefined,
    wayName: (t.gradings || []).at(-1)?.result?.way?.name || undefined,
    packRef: t.packRef || undefined,
    originKind: cleanOrigin(t.originKind) || undefined,
    assigned: cleanAssigned(t.assigned) || undefined, // no version bump: only new marks can have it
    training: cleanTraining(t.training) || undefined, // the same
    importedAt: typeof t.importedAt === 'string' ? t.importedAt : undefined, // the last time /api/import brought it (Today's activity)
    titles: titlesOf(t) || undefined, // the title in English and Finnish (public/titles.js)
    // an exam paper in Assembly, and the exam set made from it (Exams lists the papers; no version bump: only new
    // documents can be papers)
    examPaper: t.doc && (t.doc.template === 'exam' || t.doc.exam) ? true : undefined,
    // slides: how many (a deck is a document; no version bump: only new documents can hold one)
    slides: t.deck ? countSlides(t.deck.tex) : undefined,
    slidesLook: t.deck?.look,
    examSetId: typeof t.doc?.exam?.setId === 'string' ? t.doc.exam.setId : undefined,
  }
}


// task fields only set when a task is made or imported (a task-writing chat): scored mode, step checks allowed before
// the official grading, and the task it is a practice copy of
export function creationFields(task, body) {
  if (typeof body.copyOf === 'string' && ID_RE.test(body.copyOf)) task.copyOf = body.copyOf
  else delete task.copyOf
  // another way at the task it is a copy of (public/ways.js)
  const way = task.copyOf ? wayNo(body.way) : undefined
  if (way) task.way = way
  else delete task.way
  if (body.gradingMode === 'scored' && !task.copyOf) task.gradingMode = 'scored'
  else delete task.gradingMode
  if (body.allowStepCheck === true) task.allowStepCheck = true
  else delete task.allowStepCheck
  if (typeof body.packRef === 'string' && PACKREF_RE.test(body.packRef)) task.packRef = body.packRef
  else delete task.packRef
  const skills = cleanSkills(body.skills)
  if (skills) task.skills = skills
  else delete task.skills
  if (cleanTools(body.tools)) task.tools = cleanTools(body.tools)
  else delete task.tools
  const titles = cleanTitles(body.titles, task.title)
  if (titles) task.titles = titles
  else delete task.titles
  // slides are made from what was pasted, in one go (public/slides.js)
  const deck = body.subject === 'Document' ? cleanDeck(body.deck) : null
  if (deck) task.deck = deck
  else delete task.deck
  // where the task comes from (public/origins.js): book, yo or web; Desq's own tasks have none
  const origin = cleanOrigin(body.originKind)
  if (origin) {
    task.originKind = origin
    task.guidelines = withGuideSource(task.guidelines)
  } else delete task.originKind
  if (cleanAssigned(body.assigned)) task.assigned = cleanAssigned(body.assigned)
  else delete task.assigned
  if (cleanTraining(body.training)) task.training = cleanTraining(body.training)
  else delete task.training
}

// ---------------------------------------------------------------- grading: parts, drill and scored tasks
// The first grading is kept as the first try and the task can be graded again. The locked official score is only for the
// tasks of an exam ('scored'); elsewhere an old 'scored' is read as drill, and so is a copy (copyOf).
export const effectiveMode = (task, set) => (task?.copyOf ? 'drill' : set?.tier === 'purple' ? 'drill' : set?.mode === 'exam' ? 'scored' : 'drill')
export const COPY_IS_DRILL = 'A copy is a drill task: it never gets an official score.'

// drill -> scored only while the task has no gradings; scored -> drill always (officialGrade stays)
export function modeChange(task, wanted) {
  const want = wanted === 'scored' ? 'scored' : 'drill'
  const now = task.gradingMode === 'scored' ? 'scored' : 'drill'
  if (want === now) return { mode: now, ok: true }
  if (want === 'scored' && task.copyOf) return { mode: now, ok: false, error: COPY_IS_DRILL }
  if (want === 'scored' && (task.gradings || []).length) return { mode: now, ok: false, error: 'This task already has gradings, so it can no longer become a scored task.' }
  return { mode: want, ok: true }
}

// In the cloud, step checks of a scored task wait for its official grading (as in the real exam), unless the
// task allows them (allowStepCheck) or its exam set does (exam.allowChecks). The local server never locks them.
export function checksLocked(task, set) {
  if (effectiveMode(task, set) !== 'scored' || task.officialGrade) return false
  return !(task.allowStepCheck === true || set?.exam?.allowChecks === true)
}

// the parts as the grader gets them: label and points from the stored task, items from the request
export function gradeParts(task, bodyParts) {
  if (!task.parts?.length) return undefined
  const byId = new Map((Array.isArray(bodyParts) ? bodyParts : []).map((p) => [p?.id, p]))
  return task.parts.map((p) => {
    const b = byId.get(p.id) || {}
    return {
      id: p.id,
      label: p.label,
      maxPoints: Number(p.maxPoints) || 0,
      promptItems: Array.isArray(b.promptItems) ? b.promptItems.slice(0, 2000) : [],
      items: Array.isArray(b.items) ? b.items.slice(0, 4000) : [],
      lastCheck: p.lastCheck || null,
      leanSummary: Array.isArray(b.items) ? leanSummary(p.lean, studentSteps(b.items).steps) : '',
    }
  })
}

// the grader's view of the task's own Lean run (a task without parts), '' when there is none or the answer changed
// what a save answers about Lean: an edited statement clears the approval here, and the page shows it at once
export const leanState = (t) => ({ lean: t.lean || null, parts: (t.parts || []).map((p) => ({ id: p.id, lean: p.lean || null })) })
export const taskLeanSummary = (task, items) => leanSummary(task.lean, studentSteps(items || []).steps)

// A new grading gets an id, its language and a snapshot of what was graded (graded: the task as it was sent). The first one
// of a scored task becomes its officialGrade. version: { key, at } of the graded version. Returns the entry.
export function recordGrading(task, { model, usage, result, lang, version, run, sealed, work }, set, now = new Date().toISOString(), graded = task) {
  const entry = { id: randomHex(4), at: now, model, answerSnapshot: graded.answerHtml || '', usage: usage || null, result, lang: lang === 'fi' ? 'fi' : 'en' }
  // A grading made on a ready-made (sealed) task carries that task's ref for good. Whether the grading's detail is held
  // back is then decided by this stamp, never by the task's current guidelines field (which the owner of a copy can edit):
  // replacing the sealed line with other text no longer un-holds the gradings made while it was sealed (cloud/worker.js).
  if (typeof sealed === 'string' && sealed) entry.sealed = sealed
  // the work snapshot of a sealed grading: the server rebuilds the next grading's "previous" from it (cloud/worker.js),
  // so the earlier points it keeps row by row never come from the browser.
  if (typeof sealed === 'string' && sealed && Array.isArray(work)) entry.work = work
  if (runId(run)) entry.run = runId(run)
  const vAt = version?.at || graded.updatedAt
  if (vAt) entry.version = { key: version?.key || null, at: vAt }
  const gparts = graded.parts || []
  if (gparts.length) entry.partSnapshots = gparts.map((p) => ({ id: p.id, label: p.label, answerHtml: p.answerHtml || '' }))
  if (effectiveMode(task, set) === 'scored' && !task.officialGrade) {
    entry.official = true
    task.officialGrade = {
      points: result.points, max_points: result.max_points, at: now, ...(typeof sealed === 'string' && sealed ? { sealed } : {}),
      answerHtml: graded.answerHtml || '', answerText: graded.answerText || '', gradingId: entry.id,
      ...(gparts.length ? { parts: gparts.map((p, i) => ({ id: p.id, label: p.label, answerHtml: p.answerHtml || '', points: result.parts?.[i]?.points ?? null, max_points: Number(p.maxPoints) || 0 })) } : {}),
    }
  }
  task.gradings = [...(task.gradings || []), entry]
  recordFirstTry(task, entry)
  return entry
}

// A grading called off while it runs ("Go back" in the Grade tab). run: the id the page gave it. callOff notes it on the
// task, unless the grading is already there (false); wasCalledOff takes the note away and says that it was there.
const runId = (v) => (/^[\w-]{8,64}$/.test(String(v || '')) ? String(v) : '')
export function callOff(task, run) {
  const id = runId(run)
  if (!id || (task.gradings || []).some((g) => g.run === id)) return false
  task.calledOff = [...(task.calledOff || []).filter((x) => x !== id), id].slice(-5)
  return true
}
export function wasCalledOff(task, run) {
  const id = runId(run)
  if (!id || !(task.calledOff || []).includes(id)) return false
  task.calledOff = task.calledOff.filter((x) => x !== id)
  if (!task.calledOff.length) delete task.calledOff
  return true
}

// a task coming in through /api/import (or a Drive edit) over a stored one: an officialGrade can't be changed
// or cleared, and a drilled task can't turn into a scored one
export function protectScored(stored, incoming) {
  const skills = cleanSkills(incoming.skills)
  if (skills) incoming.skills = skills
  else delete incoming.skills
  if (!stored) {
    if (incoming.firstTry && !(typeof incoming.firstTry === 'object' && Number.isFinite(Number(incoming.firstTry.points)))) delete incoming.firstTry
    if (incoming.help && typeof incoming.help !== 'object') delete incoming.help
    if (incoming.movedOn && !(typeof incoming.movedOn === 'object' && typeof incoming.movedOn.at === 'string')) delete incoming.movedOn
    if (incoming.officialGrade && !(typeof incoming.officialGrade === 'object' && Number.isFinite(Number(incoming.officialGrade.points)))) delete incoming.officialGrade
    return incoming
  }
  if (stored.officialGrade) {
    incoming.officialGrade = stored.officialGrade
    const gid = stored.officialGrade.gradingId
    const official = (stored.gradings || []).find((g) => gid && g.id === gid)
    const list = Array.isArray(incoming.gradings) ? incoming.gradings : []
    if (official && !list.some((g) => g.id === gid)) incoming.gradings = [official, ...list].sort((a, b) => String(a.at).localeCompare(String(b.at)))
  } else delete incoming.officialGrade
  if (incoming.gradingMode === 'scored' && stored.gradingMode !== 'scored' && (stored.gradings || []).length) incoming.gradingMode = stored.gradingMode || 'drill'
  // the first try and the help before it are kept as they are
  if (stored.firstTry) incoming.firstTry = stored.firstTry
  else delete incoming.firstTry
  if (stored.help) incoming.help = stored.help
  else if (!incoming.help || typeof incoming.help !== 'object') delete incoming.help
  if (stored.movedOn) incoming.movedOn = stored.movedOn
  else delete incoming.movedOn
  // the worked step (public/onestep.js) was given once
  if (stored.step) incoming.step = stored.step
  else delete incoming.step
  return incoming
}

// the score that counts: the official one for a scored task, the latest grading otherwise
export function countingScore(task) {
  if (task.officialGrade) return { points: task.officialGrade.points, max: task.officialGrade.max_points, official: true }
  const last = (task.gradings || []).at(-1)
  return last ? { points: last.result.points, max: last.result.max_points, official: false } : null
}

// the best practice grading (every grading but the official one)
export function bestPractice(task) {
  const gid = task.officialGrade?.gradingId
  let best = null
  for (const g of task.gradings || []) {
    if ((gid && g.id === gid) || g.official) continue
    if (!best || g.result.points / (g.result.max_points || 1) > best.points / (best.max || 1)) best = { points: g.result.points, max: g.result.max_points }
  }
  return best
}

// a name for one set holding several files: the words their names share, without a trailing "task" or number
// ("Week 3 – task 1.pdf", "Week 3 – task 2.pdf" -> "Week 3"), or the date when they share none
const GENERIC = /^(tasks?|exercises?|problems?|parts?|teht(ävä|\.)?|tehtävät|osa|no\.?|nr\.?|[-–—_.,:;#()]+)$/i
export function batchSetTitle(names, date = new Date()) {
  const words = names.map((n) => String(n).replace(/\.[a-z0-9]{1,5}$/i, '').split(/\s+/).filter(Boolean))
  if (words.length === 1) return words[0].join(' ') || `Imported ${date.toISOString().slice(0, 10)}`
  let n = 0
  while (words.every((w) => n < w.length && w[n] === words[0][n])) n++
  const common = words[0].slice(0, n)
  while (common.length && GENERIC.test(common[common.length - 1])) common.pop()
  const title = common.join(' ').replace(/[\s\-–—_.,:;(#]+$/, '')
  return title.length >= 3 ? title : `Imported ${date.toISOString().slice(0, 10)}`
}
