// Lobbies (areas) -> topics -> level sets. The content lives in lobbies/ (written by the content chat) and is built
// into public JSON at deploy time (extras/lobbies.mjs). This module is shared by the app, the public pages, the build
// and the tests: level names, set names, which notebook set is which pack set, what "Add" and "Update" would do, and
// the progress numbers.

import { isDone, isMechanical, mechanicalStats } from './learning.js'

// level ids as in the file names, in display order: the mechanical tiers M and M2 first (technique, carried out
// precisely), then the ladder I, II, III (understanding, deeper with each rung)
export const LEVEL_ORDER = ['m', 'm2', '1', '2', 'pink']
// the mechanical tiers: graded for precision, kept out of the learning bookkeeping (public/learning.js)
export const MECH_LEVELS = ['m', 'm2']
export const isMechLevel = (l) => MECH_LEVELS.includes(String(l))
export const LEVELS = {
  1: { id: '1', name: 'I', chip: 'grey', about: 'Book level: short tasks for fluency. Drill.' },
  2: { id: '2', name: 'II', chip: 'green', about: 'Matriculation B level, marked like the YO exam. Your first try is kept; correct it, or move on.' },
  pink: { id: 'pink', name: 'III', chip: 'pink', about: 'Much harder than the book: olympiad style and beyond. Drill.' },
  m: { id: 'm', name: 'M', chip: 'white', about: 'Many short, straightforward drills on the technique, graded for precision. Drill.' },
  m2: { id: 'm2', name: 'M2', chip: 'graphite', about: 'Much harder drills of the same kind: long, exact algebra and numerical work. Graded for precision. Drill.' },
}
// the level's own name, shown beside its cap on chips, bands and set heads (levels are never shown as a bare dot)
export const LEVEL_NAME = { 1: 'Book level', 2: 'Matriculation', pink: 'Beyond the book', m: 'Mechanical', m2: 'Mechanical, hard' }
// the page's own choice (public/profile.js): the word for level II without the Finnish matriculation exam. Never called
// on a server, where one process serves everybody.
export const nameLevels = (national) => (LEVEL_NAME[2] = national ? 'Matriculation' : 'Exam level')
export const levelName = (l) => LEVEL_NAME[String(l)] || String(l)
export const isLevel = (l) => LEVEL_ORDER.includes(String(l))
export const levelRank = (l) => LEVEL_ORDER.indexOf(String(l))
// the short label in strips and breadcrumbs: M, M2, I, II, III
export const levelShort = (l) => LEVELS[l]?.name || String(l)
// "Quadratic equations II", "Quadratic equations · mechanical", "Quadratic equations · mechanical M2",
// a second set: "Quadratic equations II · set 2"
export function setName(topicTitle, level, setNo = 1) {
  const t = String(topicTitle || '').trim() || 'Topic'
  const base = String(level) === 'm' ? `${t} · mechanical` : String(level) === 'm2' ? `${t} · mechanical M2` : `${t} ${LEVELS[level]?.name || level}`
  return Number(setNo) > 1 ? `${base} · set ${Number(setNo)}` : base
}
// every lobby level is drill: the first try is kept and the task is corrected until it is done (public/learning.js).
// Only an Exam has a locked official score. (Level II used to be scored; "gradingMode: scored" in its files is
// read as drill.)
export const levelMode = () => 'drill'

export const SLUG_RE = /^[a-z0-9][a-z0-9-]*$/
export const PACKREF_RE = /^[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9-]*\/(?:m2|m|1|2|pink)(?:s[0-9]+)?-[0-9]{2,3}-[a-z0-9][a-z0-9-]*$/
// "2s2-03-two-roots.md" -> { level: '2', setNo: 2, nn: 3, slug: 'two-roots' }
export function parsePackFile(name) {
  const m = String(name).match(/^(m2|m|1|2|pink)(?:s([0-9]+))?-([0-9]{2,3})-([a-z0-9][a-z0-9-]*)\.md$/)
  if (!m) return null
  const setNo = m[2] ? Number(m[2]) : 1
  if (!(setNo >= 1)) return null
  return { level: m[1], setNo, nn: Number(m[3]), slug: m[4] }
}
export const packRefOf = (lobby, topic, file) => `${lobby}/${topic}/${String(file).replace(/\.md$/, '')}`
export function parsePackRef(ref) {
  const m = String(ref || '').match(/^([^/]+)\/([^/]+)\/(.+)$/)
  if (!m) return null
  const f = parsePackFile(m[3] + '.md')
  return f ? { lobby: m[1], topic: m[2], ...f } : null
}

// the key that ties a notebook set to a pack set
export const setKey = (s) => (s && s.lobby && s.topic && isLevel(s.level) ? `${s.lobby}/${s.topic}/${s.level}/${Number(s.setNo) > 1 ? Number(s.setNo) : 1}` : null)
export const packSetKey = (lobbyId, topicId, ps) => `${lobbyId}/${topicId}/${ps.level}/${ps.setNo > 1 ? ps.setNo : 1}`
export function findNotebookSet(sets, key) {
  const list = sets || []
  let at = keyIndex.get(list)
  if (!at || at.n !== list.length) {
    at = { n: list.length, by: new Map() }
    list.forEach((s, i) => {
      const k = setKey(s)
      if (k && !at.by.has(k)) at.by.set(k, i)
    })
    keyIndex.set(list, at)
  }
  const s = list[at.by.get(key)]
  // a miss is looked for in full: a set may have been swapped for another in the same list
  return s && setKey(s) === key ? s : list.find((x) => setKey(x) === key) || null
}
// where each lobby set sits in a list of sets: a page asks for hundreds of them. A set keeps its lobby, topic and level.
const keyIndex = new WeakMap()

// sets of a topic in display order (M, M2, I, II, III; set 2 after set 1)
export const bySetOrder = (a, b) => levelRank(a.level) - levelRank(b.level) || (a.setNo || 1) - (b.setNo || 1)
// a lobby's notebook sets in the order the lobby shows them: topic by topic (topicIds: the lobby's topics in order;
// a topic the lobby no longer lists comes last), and in a topic M, M2, I, II, III. Previous / Next walk this.
export function lobbySetOrder(sets, lobbyId, topicIds = []) {
  const rank = (tid) => {
    const i = topicIds.indexOf(tid)
    return i < 0 ? topicIds.length : i
  }
  return (sets || [])
    .filter((s) => s.lobby === lobbyId && setKey(s))
    .sort((a, b) => rank(a.topic) - rank(b.topic) || String(a.topic).localeCompare(String(b.topic)) || bySetOrder(a, b))
}

// What Add / Update does for a lobby, or one topic, or one level set of it (lobby: the full lobby JSON).
// sets: the notebook's sets; tasks: the notebook's task rows (with packRef). Returns, in pack order:
//   [{ key, topic, ps, set (notebook set or null), create (set fields when the set is missing), missing: [pack tasks] }]
// A pack task counts as present when any notebook task has its packRef, wherever it is: Update never duplicates
// a task the student moved, and never touches existing answers or gradings.
export function addPlan(lobby, sets, tasks, { topic = null, level = null, setNo = null } = {}) {
  const have = new Set((tasks || []).map((t) => t.packRef).filter(Boolean))
  const out = []
  for (const tp of lobby.topics || []) {
    if (topic && tp.id !== topic) continue
    for (const ps of tp.sets || []) {
      if (level && ps.level !== String(level)) continue
      if (setNo && (ps.setNo || 1) !== Number(setNo)) continue
      const key = packSetKey(lobby.id, tp.id, ps)
      const set = findNotebookSet(sets, key)
      const missing = ps.tasks.filter((t) => !have.has(t.packRef))
      out.push({
        key, topic: tp, ps, set, missing,
        create: set ? null : setFields(lobby, tp, ps),
      })
    }
  }
  return out
}
export function setFields(lobby, tp, ps) {
  return {
    title: setName(tp.title, ps.level, ps.setNo),
    subject: lobby.subject || 'Mathematics (long)',
    course: (lobby.courses || [])[0] || '',
    lobby: lobby.id, topic: tp.id, level: ps.level, ...(ps.setNo > 1 ? { setNo: ps.setNo } : {}),
    ...(lobby.kind === 'purple' ? { tier: 'purple' } : {}),
  }
}
// the body for creating one pack task (POST /api/tasks), in its set
export function taskBody(lobby, ps, t, setId) {
  return {
    title: t.title, subject: t.subject || lobby.subject || 'Mathematics (long)', source: t.source || '', maxPoints: t.maxPoints,
    promptHtml: t.promptHtml, promptHtmlFi: t.promptHtmlFi, guidelines: t.guidelines,
    ...(t.parts?.length ? { parts: t.parts.map((p) => ({ label: p.label, maxPoints: p.maxPoints, promptHtml: p.promptHtml, promptHtmlFi: p.promptHtmlFi, answerHtml: '', answerText: '' })) } : {}),
    gradingMode: levelMode(lobby.kind, ps.level), packRef: t.packRef, setId,
    ...(t.skills?.length ? { skills: t.skills } : {}),
  }
}
// the set's order after adding: pack tasks in pack order, the student's own tasks kept where they were
// ids: the set's task ids now (after the new tasks were appended); refOf: id -> packRef; packOrder: packRefs in order
export function mergedOrder(ids, refOf, packOrder) {
  const rank = new Map(packOrder.map((r, i) => [r, i]))
  const packIds = ids.filter((id) => rank.has(refOf(id))).sort((a, b) => rank.get(refOf(a)) - rank.get(refOf(b)))
  let k = 0
  return ids.map((id) => (rank.has(refOf(id)) ? packIds[k++] : id))
}

// ---------------------------------------------------------------- progress
// rows: notebook task rows (lastScore, maxPoints, gradingMode, officialPoints); missing: pack tasks not in the notebook
// done: the latest grading passes the bar, or the task was moved on; firstAvg: the first tries (public/learning.js)
// mechSet: every row is a mechanical drill (a level m set)
export function progressOf(rows, missing = 0, mechSet = false) {
  const graded = rows.filter((t) => t.lastScore != null)
  const pct = (t) => t.lastScore / (Number(t.maxPoints) || 12)
  // mechanical drills (level m) stay out of the first-try average; their accuracy is counted apart
  const mech = rows.filter((t) => mechSet || t.mechanical || isMechanical(t))
  const apart = new Set(mech)
  const firsts = rows.filter((t) => t.first && !apart.has(t))
  return {
    ...(mech.length ? { mechanical: mechanicalStats(mech) } : {}),
    done: rows.filter(isDone).length,
    graded: graded.length,
    total: rows.length + missing,
    avg: graded.length ? Math.round((100 * graded.reduce((a, t) => a + pct(t), 0)) / graded.length) : null,
    firstAvg: firsts.length ? Math.round((100 * firsts.reduce((a, t) => a + t.first.points / (Number(t.first.max) || Number(t.maxPoints) || 12), 0)) / firsts.length) : null,
  }
}
export function sumProgress(list) {
  const rows = list.flatMap((p) => p.rows)
  // the rows of mechanical sets count as mechanical, also those without a packRef
  const mechRows = new Set(list.filter((p) => p.mech || p.mechSet).flatMap((p) => p.rows))
  const marked = mechRows.size ? rows.map((r) => (mechRows.has(r) ? { ...r, mechanical: true } : r)) : rows
  return { ...progressOf(marked, list.reduce((a, p) => a + p.missing, 0)), rows }
}
// one pack set's numbers: its notebook set's tasks, plus the pack tasks the notebook does not have yet
// (ps.refs: packRefs, or ps.tasks with packRef); tasksOf(set) gives the set's task rows in order
export function packSetProgress(ps, set, tasksOf, haveRefs) {
  const refs = ps.refs || ps.tasks.map((t) => t.packRef)
  const rows = set ? tasksOf(set) : []
  const missing = refs.filter((r) => !haveRefs.has(r)).length
  return { ...progressOf(rows, missing, isMechLevel(ps.level)), rows, missing, inNotebook: Boolean(set), mechSet: isMechLevel(ps.level) }
}
// a whole lobby (catalog entry or full JSON): every pack set, plus notebook sets of the lobby that the pack lacks
export function lobbyProgress(lobby, sets, tasksOf, haveRefs) {
  const parts = []
  const seen = new Set()
  for (const tp of lobby.topics || []) {
    for (const ps of tp.sets || []) {
      const key = packSetKey(lobby.id, tp.id, ps)
      const set = findNotebookSet(sets, key)
      if (set) seen.add(set.id)
      parts.push(packSetProgress(ps, set, tasksOf, haveRefs))
    }
  }
  for (const s of sets || []) if (s.lobby === lobby.id && !seen.has(s.id)) parts.push({ rows: tasksOf(s), missing: 0, mech: isMechLevel(s.level) })
  return sumProgress(parts)
}
export const progressText = (p, { first = false } = {}) =>
  [`${p.done}/${p.total} done`, first && p.firstAvg != null ? `first try ${p.firstAvg}%` : p.avg != null ? `${p.avg}%` : ''].filter(Boolean).join(' · ')

// ---------------------------------------------------------------- sorting existing tasks into lobbies (part 2)
// A task's English statement, normalised for matching: formulas by their LaTeX (the img alt), no tags, entities,
// spaces, braces or trailing punctuation, lower case. Two statements that differ only in layout match.
export function normStatement(html) {
  return String(html || '')
    .replace(/<img\b[^>]*\balt="([^"]*)"[^>]*>/gi, ' $1 ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
    .replace(/\\left|\\right|\\displaystyle/g, '')
    .toLowerCase()
    .replace(/[\s{}]+/g, '')
    .replace(/[.,;:!?]+$/, '')
}
// tasks: full tasks of the notebook (id, promptHtml, packRef, copyOf); lobbies: the lobby data (lobby-data/<id>.json);
// sets: the notebook's sets. Each task without a packRef whose statement matches a pack task nobody has yet moves to
// that task's level set (made if missing); originals before copies, each pack task at most once.
// a task's whole statement: the shared part and, for a task split into a), b), each part's statement
const statementOf = (t) => [t.promptHtml || '', ...(t.parts || []).map((p) => p.promptHtml || '')].join(' ')

export function sortPlan(tasks, lobbies, sets) {
  const index = new Map()
  for (const lobby of lobbies) {
    for (const tp of lobby.topics || []) {
      for (const ps of tp.sets || []) {
        for (const t of ps.tasks || []) {
          const k = normStatement(statementOf(t))
          if (k.length < 12) continue
          if (!index.has(k)) index.set(k, [])
          index.get(k).push({ lobby, tp, ps, t })
        }
      }
    }
  }
  const taken = new Set(tasks.map((t) => t.packRef).filter(Boolean))
  const moves = []
  const unmatched = []
  const todo = tasks.filter((t) => !t.packRef).sort((a, b) => Boolean(a.copyOf) - Boolean(b.copyOf))
  for (const task of todo) {
    const hit = (index.get(normStatement(statementOf(task))) || []).find((h) => !taken.has(h.t.packRef))
    if (!hit) {
      unmatched.push(task)
      continue
    }
    taken.add(hit.t.packRef)
    const key = packSetKey(hit.lobby.id, hit.tp.id, hit.ps)
    moves.push({ task, lobby: hit.lobby, topic: hit.tp, ps: hit.ps, packRef: hit.t.packRef, key, set: findNotebookSet(sets, key) })
  }
  return { moves, unmatched }
}
