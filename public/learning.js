// Learning first: skills, the first try and Review by skill. Pure functions shared by every side.
// Skills     A task names 1 to 4; without any, a lobby task has its topic as its skill and others have none.
// First try  The first grading, kept for good (task.firstTry). "With help" if the guidelines were shown or steps checked.
// Done       The latest grading passes the bar: no major issue and at least 5/6 of the points, rounded up. "Move on"
//            also marks it done (task.movedOn), but keeps its skills weak if it was below the bar.
// Review     A first try below the bar makes a skill weak: unseen tasks with it come about 3, 7 and 21 days later. It is
//            mastered after passing without help on two tasks a week apart; a later miss makes it weak again.
// The locked official score (task.officialGrade) exists only in Exams (sets.js).

export const SKILL_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
export const MAX_SKILLS = 4
export const SPACING_DAYS = [3, 7, 21]
export const MASTERY_GAP_DAYS = 7
const DAY = 864e5

// "a, b, c" or a list -> { skills } (undefined when empty) or { error }
export function parseSkills(v) {
  if (v == null) return { skills: undefined }
  const list = (Array.isArray(v) ? v : String(v).replace(/^\[|\]$/g, '').split(','))
    .map((s) => String(s).trim().toLowerCase())
    .filter(Boolean)
  if (!list.length) return { skills: undefined }
  const bad = list.find((s) => !SKILL_RE.test(s) || s.length > 48)
  if (bad) return { error: `the skill "${bad.slice(0, 40)}" is not a kebab-case id (like quadratic-formula)` }
  const skills = [...new Set(list)]
  if (skills.length > MAX_SKILLS) return { error: `${skills.length} skills: a task names 1 to ${MAX_SKILLS}` }
  return { skills }
}
// lenient: what a stored task or an import keeps (bad ids dropped, at most 4)
export function cleanSkills(v) {
  if (!Array.isArray(v) && typeof v !== 'string') return undefined
  const list = (Array.isArray(v) ? v : v.split(','))
    .map((s) => String(s).trim().toLowerCase())
    .filter((s) => SKILL_RE.test(s) && s.length <= 48)
  const out = [...new Set(list)].slice(0, MAX_SKILLS)
  return out.length ? out : undefined
}

// the lobby topic of a packRef "<lobby>/<topic>/<file>"
const topicOfRef = (ref) => {
  const m = String(ref || '').match(/^[^/]+\/([^/]+)\//)
  return m ? m[1] : null
}
const levelOfRef = (ref) => {
  const m = String(ref || '').match(/^[^/]+\/[^/]+\/(m2|m|1|2|pink)(?:s[0-9]+)?-/)
  return m ? m[1] : null
}
// the skills a task practises: its own, or its lobby topic (from its packRef or its set)
export function skillsOf(t, set = null) {
  if (Array.isArray(t?.skills) && t.skills.length) return t.skills
  const topic = topicOfRef(t?.packRef) || (set?.lobby && set.topic ? set.topic : null)
  return topic ? [topic] : []
}
export const levelOf = (t, set = null) => levelOfRef(t?.packRef) || (set?.lobby && set.level ? String(set.level) : null)
// Mechanical (level m): a drill, graded on the correct result only, and kept out of first tries, skills and Review.
// Progress counts it apart.
export const isMechanical = (t, set = null) => ['m', 'm2'].includes(levelOf(t, set))
// accuracy of mechanical tasks: the share of first tries that were right (at the bar), null before any
export function mechanicalStats(rows) {
  const list = rows.filter(Boolean)
  const tried = list.filter((r) => r.first && Number.isFinite(Number(r.first.points)))
  const right = tried.filter((r) => passes(r.first.points, Number(r.first.max) || Number(r.maxPoints) || 12, r.first.major))
  return { total: list.length, done: list.filter((r) => isDone(r)).length, tried: tried.length, accuracy: tried.length ? Math.round((100 * right.length) / tried.length) : null }
}

// the kind of statement, so Review can serve a task that asks in another way
export function shapeOf(task) {
  if (Array.isArray(task?.parts) && task.parts.length) return 'parts'
  const text = String(task?.promptHtml || '')
    .replace(/<img\b[^>]*>/gi, ' x ')
    .replace(/<[^>]+>/g, ' ')
    .toLowerCase()
  if (/\b(prove|show that|justify|explain why)\b/.test(text)) return 'proof'
  if (/\b(sketch|draw|graph of)\b/.test(text)) return 'graph'
  if (/\b(how many|for which|which values?|parameter)\b/.test(text)) return 'condition'
  if (/\bsolve\b/.test(text)) return 'solve'
  if (/\b(calculate|compute|evaluate|simplify|expand|factor|factori[sz]e|find|determine)\b/.test(text)) return 'compute'
  return 'word'
}

// ---------------------------------------------------------------- the first try
// help before the first try: { guidelines: at, steps: at }; only recorded while the task has no grading
export function markHelp(task, kind, now = new Date().toISOString()) {
  if (!['guidelines', 'steps'].includes(kind) || firstTryOf(task)) return false
  if (task.help?.[kind]) return false
  // pressed: Check steps by the student's own hand (before 26 Dec 2026 the check that Grade makes was noted too)
  task.help = { ...(task.help || {}), [kind]: now, ...(kind === 'steps' ? { pressed: true } : {}) }
  return true
}
// Until 26 Dec 2026 the check that Grade makes by itself marked a first try as "with help". True when the mark surely
// came from that: nothing was pressed or opened, and that check stands right before the first grading.
const GRADE_TAKES = 5 * 60e3
export function markedByGrade(task) {
  const { firstTry: f, help } = task || {}
  if (!f?.withHelp || !help?.steps || help.guidelines || help.pressed) return false
  const g = (task.gradings || []).find((x) => x.id && x.id === f.gradingId)
  const wait = Date.parse(f.at) - Date.parse(help.steps)
  if (!g || !(wait >= 0 && wait <= GRADE_TAKES)) return false
  // Grade checks an answer only when it has formulas
  const formulas = (html) => /<img\b/i.test(html || '')
  if (task.lastCheck?.at === help.steps) return formulas(g.answerSnapshot)
  const p = (task.parts || []).find((x) => x.lastCheck?.at === help.steps)
  return Boolean(p) && formulas((g.partSnapshots || []).find((x) => x.id === p.id)?.answerHtml)
}
// Takes such a mark off the first try and keeps it as markWas, so that it can be put back. Called before a new check
// takes the place of the one that proves it. True when something changed.
export function settleHelp(task) {
  if (!markedByGrade(task)) return false
  task.firstTry = { ...task.firstTry, withHelp: false, markWas: 'with help' }
  return true
}
// the first try: stored, or (older tasks) the official grading, or the first grading
export function firstTryOf(task) {
  if (task?.firstTry && Number.isFinite(Number(task.firstTry.points))) return markedByGrade(task) ? { ...task.firstTry, withHelp: false } : task.firstTry
  const og = task?.officialGrade
  if (og && Number.isFinite(Number(og.points))) return { points: Number(og.points), max: Number(og.max_points) || Number(task.maxPoints) || 12, at: og.at || '', gradingId: og.gradingId || '', withHelp: false }
  const g = (task?.gradings || [])[0]
  if (g?.result && Number.isFinite(Number(g.result.points))) return { points: Number(g.result.points), max: Number(g.result.max_points) || Number(task.maxPoints) || 12, at: g.at || '', gradingId: g.id || '', withHelp: false }
  return null
}
// called with every new grading (after it is added to task.gradings): the first one becomes the first try
export function recordFirstTry(task, entry) {
  if (task.firstTry) return task.firstTry
  const before = (task.gradings || []).filter((g) => g !== entry)
  // an older task graded before first tries were kept: its first grading (or official score) is the first try
  const og = task.officialGrade && task.officialGrade.gradingId !== entry.id ? task.officialGrade : null
  if (before.length || og) {
    task.firstTry = firstTryOf({ ...task, officialGrade: og, gradings: before })
    if (task.firstTry) return task.firstTry
  }
  task.firstTry = {
    points: Number(entry.result?.points) || 0,
    max: Number(entry.result?.max_points) || Number(task.maxPoints) || 12,
    at: entry.at, gradingId: entry.id,
    major: majorsOf(entry.result),
    withHelp: Boolean(task.help && (task.help.guidelines || task.help.steps)),
  }
  return task.firstTry
}
// an older task: its first try written down (official grades become first tries), and a wrong "with help" taken off.
// True when something changed.
export function migrateTask(task) {
  if (task.firstTry) return settleHelp(task)
  const ft = firstTryOf(task)
  if (!ft) return false
  task.firstTry = ft
  return true
}

// the latest grading's points ("now"), null before any grading
export const nowScore = (task) => {
  const g = (task?.gradings || []).at(-1)
  return g?.result ? Number(g.result.points) : null
}
// ---------------------------------------------------------------- done: the bar
// the points the bar asks for: 5/6 of the maximum, rounded up (6 -> 5, 12 -> 10)
export const barPoints = (max) => Math.ceil((5 * (Number(max) || 12)) / 6 - 1e-9)
// the issues of a grading that the grader itself labelled major
export const majorsOf = (result) => (Array.isArray(result?.issues) ? result.issues.filter((i) => i?.severity === 'major').length : 0)
// a grading passes the bar: enough points and no major issue (minor issues and polish never count)
export const passes = (points, max, majors = 0) => points != null && Number.isFinite(Number(points)) && Number(points) >= barPoints(max) && !(Number(majors) > 0)
// the major issues of the first try (older first tries did not keep the count: read from their grading)
export function firstMajors(task) {
  const f = firstTryOf(task)
  if (!f) return 0
  if (Number.isFinite(Number(f.major))) return Number(f.major)
  const g = (task.gradings || []).find((x) => f.gradingId && x.id === f.gradingId) || (task.gradings || [])[0]
  return g && (!f.gradingId || g.id === f.gradingId || !task.firstTry) ? majorsOf(g.result) : 0
}
// a task row (taskStatus: lastScore, maxPoints, lastMajor, movedOn): its latest grading passes the bar
export const atBar = (row) => passes(row?.lastScore, row?.maxPoints, row?.lastMajor)
// done: at the bar, or moved on with the grade it has
export const isDone = (row) => row?.lastScore != null && (atBar(row) || Boolean(row.movedOn))
// why a graded task is not done yet, said so that nobody reads it as "done"
export function notDoneText(row) {
  const max = Number(row?.maxPoints) || 12
  const enough = passes(row?.lastScore, max)
  if (enough) return `Not done yet: ${row.lastScore}/${max} is enough, but a major issue is left`
  return `Not done yet: needs ${barPoints(max)}/${max}${Number(row?.lastMajor) > 0 ? ' and no major issue' : ''}`
}
// the same for a whole task (the open one)
export const taskRowOf = (task) => {
  const g = (task?.gradings || []).at(-1)
  return { lastScore: g?.result ? Number(g.result.points) : null, maxPoints: Number(task?.maxPoints) || Number(g?.result?.max_points) || 12, lastMajor: majorsOf(g?.result), movedOn: task?.movedOn?.at || undefined }
}
// "Move on": the task is done with the grade it has. Only a graded task; said once. True when it was set.
export function markMovedOn(task, now = new Date().toISOString()) {
  const g = (task?.gradings || []).at(-1)
  if (!g?.result || task.movedOn) return false
  task.movedOn = { at: now, gradingId: g.id || '', points: Number(g.result.points) || 0, max: Number(g.result.max_points) || Number(task.maxPoints) || 12 }
  return true
}
// "first try 7/12 · now 12/12"
export function tryText(row) {
  const f = row?.first
  if (!f) return ''
  const help = f.help ? ' with help' : ''
  if (row.lastScore == null || (row.lastScore === f.points && row.gradings === 1)) return `first try ${f.points}/${f.max}${help}`
  return `first try ${f.points}/${f.max}${help} · now ${row.lastScore}/${row.maxPoints || f.max}`
}

// ---------------------------------------------------------------- skills over the whole notebook
// rows: { id, skills, first ({ points, max, major, at, help }), lastScore, lastMajor, movedOn, answered, shape, level }.
// hidden(row): an exam that is not submitted yet stays out.
export function skillStates(rows, { now = Date.now(), hidden = () => false } = {}) {
  const map = new Map()
  const get = (s) => {
    if (!map.has(s)) map.set(s, { skill: s, events: [], tasks: [] })
    return map.get(s)
  }
  for (const r of rows) {
    if (hidden(r) || r.level === 'm' || r.level === 'm2' || r.mechanical) continue // mechanical drills never touch skills
    for (const s of r.skills || []) {
      const st = get(s)
      st.tasks.push(r)
      if (r.first && r.first.at) {
        const max = Number(r.first.max) || Number(r.maxPoints) || 12
        const ok = passes(r.first.points, max, r.first.major)
        st.events.push({ at: r.first.at, taskId: r.id, points: r.first.points, max, pct: Math.round((100 * r.first.points) / max), full: ok, cold: !r.first.help })
        // left below the bar by "Move on" after a first try that passed: the skill is weak from then on
        if (ok && r.movedOn && r.lastScore != null && !atBar(r)) {
          const m = Number(r.maxPoints) || max
          st.events.push({ at: String(r.movedOn), taskId: r.id, points: r.lastScore, max: m, pct: Math.round((100 * r.lastScore) / m), full: false, cold: false, movedOn: true })
        }
      }
    }
  }
  for (const st of map.values()) {
    st.events.sort((a, b) => String(a.at).localeCompare(String(b.at)))
    let lastMiss = null
    let streak = 0
    let colds = []
    let mastered = false
    for (const e of st.events) {
      if (!e.full) {
        lastMiss = e
        streak = 0
        colds = []
        mastered = false
      } else if (e.cold) {
        colds.push(e)
        if (lastMiss) streak++
        if (!mastered && colds.length >= 2 && Date.parse(e.at) - Date.parse(colds[0].at) >= MASTERY_GAP_DAYS * DAY) mastered = true
      }
    }
    const last = st.events.at(-1) || null
    st.last = last
    st.mastered = mastered
    st.weak = Boolean(lastMiss) && !mastered
    st.lastMiss = lastMiss
    st.held = Math.min(streak, SPACING_DAYS.length) // how many of its returns went well
    st.due = st.weak ? new Date((Date.parse(last.at) || now) + SPACING_DAYS[Math.min(streak, SPACING_DAYS.length - 1)] * DAY).toISOString() : null
    st.isDue = Boolean(st.due && Date.parse(st.due) <= now)
  }
  return map
}

// a small seeded random number generator (mulberry32), so the queue stays the same through a day
function rng(seedText) {
  let h = 1779033703
  for (const c of String(seedText)) h = Math.imul(h ^ c.charCodeAt(0), 3432918353)
  let a = h >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const unseen = (r) => r.lastScore == null && !r.first && !r.answered && !r.copyOf

// The Review queue: one unseen task for each weak skill that is due, of another shape and level if possible, all mixed.
// Returns { items: [{ skill, task, due }], needsTasks: [skill] (no unseen task left), states }.
// rows as in skillStates, plus group (topic/lobby, for mixing); eligible(row): may be served.
export function reviewPlan(rows, { now = Date.now(), hidden = () => false, eligible = () => true, seed } = {}) {
  const states = skillStates(rows, { now, hidden })
  const random = rng(seed ?? new Date(now).toISOString().slice(0, 10))
  const byId = new Map(rows.map((r) => [r.id, r]))
  const taken = new Set()
  const items = []
  const needsTasks = []
  const weak = [...states.values()].filter((s) => s.weak).sort((a, b) => String(a.due).localeCompare(String(b.due)) || a.skill.localeCompare(b.skill))
  for (const st of weak) {
    const misses = st.events.filter((e) => !e.full).map((e) => byId.get(e.taskId)).filter(Boolean)
    const shapes = new Set(misses.map((r) => r.shape))
    const levels = new Set(misses.map((r) => r.level))
    const pool = st.tasks.filter((r) => unseen(r) && !hidden(r) && eligible(r))
    if (!pool.length) {
      needsTasks.push(st.skill)
      continue
    }
    if (!st.isDue) continue
    const free = pool.filter((r) => !taken.has(r.id))
    if (!free.length) continue
    const score = (r) => (shapes.has(r.shape) ? 0 : 2) + (levels.has(r.level) ? 0 : 1) + random()
    const pick = free.map((r) => [score(r), r]).sort((a, b) => b[0] - a[0])[0][1]
    taken.add(pick.id)
    items.push({ skill: st.skill, task: pick, due: st.due })
  }
  return { items: interleave(items, random), needsTasks: needsTasks.sort(), states }
}

// random order, then no two neighbours of the same skill or the same topic group when it can be avoided
export function interleave(items, random = Math.random) {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  const same = (x, y) => x && y && (x.skill === y.skill || (x.task.group && x.task.group === y.task.group))
  for (let i = 1; i < a.length; i++) {
    if (!same(a[i - 1], a[i])) continue
    const k = a.findIndex((x, j) => j > i && !same(a[i - 1], x))
    if (k > 0) [a[i], a[k]] = [a[k], a[i]]
  }
  return a
}
