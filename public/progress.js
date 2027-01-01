// The progress page: per course and set, tasks done, average %, the trend and the most frequent issues. progressDoc
// (servers): what is needed of a task; progressModel (app): the numbers.
// The score is the latest grading, and done is as in learning.js. "First try" averages the first gradings. Purple
// (university) sets are counted apart, and an exam that is not submitted shows nothing.

import { levelRank, isLevel, parsePackRef, LEVEL_ORDER } from './lobbies.js'
import { firstTryOf, firstMajors, majorsOf, passes, skillsOf, skillStates, isMechanical, mechanicalStats, isDone } from './learning.js'
import { sealedRef } from './sealed.js'

const ISSUE_LABELS = {
  calculation: 'Calculation', reasoning: 'Reasoning', justification: 'Justification', notation: 'Notation',
  units: 'Units', missing_step: 'Missing steps', final_answer: 'Final answer', other: 'Other',
}
export const issueLabel = (type) => ISSUE_LABELS[type] || ISSUE_LABELS.other

export function progressDoc(task) {
  const og = task.officialGrade
  return {
    id: task.id,
    title: task.title || 'Untitled task',
    subject: task.subject || '',
    setId: task.setId || undefined,
    maxPoints: Number(task.maxPoints) || 12,
    copyOf: task.copyOf || undefined,
    way: (task.copyOf && task.way) || undefined,
    packRef: task.packRef || undefined,
    sealed: sealedRef(task.guidelines) || task.officialGrade?.sealed || (task.gradings || []).some((g) => g?.sealed) ? true : undefined,
    skills: Array.isArray(task.skills) && task.skills.length ? task.skills : undefined,
    first: firstDoc(task),
    movedOn: (task.gradings || []).length && typeof task.movedOn?.at === 'string' ? task.movedOn.at : undefined,
    official: og && Number.isFinite(Number(og.points)) ? { points: Number(og.points), max: Number(og.max_points) || Number(task.maxPoints) || 12, at: og.at || '', gradingId: og.gradingId || '' } : null,
    gradings: (task.gradings || []).slice(-30).map((g) => ({
      id: g.id || '',
      at: g.at || '',
      points: Number(g.result?.points) || 0,
      max: Number(g.result?.max_points) || Number(task.maxPoints) || 12,
      ...(Number.isFinite(Number(g.result?.quality)) && g.result?.quality != null ? { quality: Math.max(0, Math.min(100, Number(g.result.quality))) } : {}),
      ...(majorsOf(g.result) ? { major: majorsOf(g.result) } : {}),
      issues: (g.result?.issues || []).slice(0, 12).map((i) => ({ type: ISSUE_LABELS[i.type] ? i.type : 'other', severity: i.severity === 'major' ? 'major' : 'minor', text: String(i.explanation || '').slice(0, 240) })),
    })),
  }
}

// A comment of the graders tells what is missing, and so in the end what the marking guidelines say. While a ready-made
// task's guidelines are closed, its comments stay on the server too, as in heldGrading (ways.js); the kinds are kept.
export const withoutHeld = (docs) => docs.map((d) => (d.sealed ? { ...d, gradings: d.gradings.map((g) => ({ ...g, issues: g.issues.map((i) => ({ ...i, text: '' })) })) } : d))

// Whether the task list still says what it said when copyRows was asked. Field by field: a text of the whole list, made at
// each change of page, held a notebook of 2000 tasks up.
const nested = (v) => v !== null && typeof v === 'object'
export const copyRows = (rows) => rows.map((t) => new Map(Object.entries(t).filter(([, v]) => v !== undefined).map(([k, v]) => [k, nested(v) ? JSON.stringify(v) : v])))
export function sameRows(copies, rows) {
  if (copies?.length !== rows.length) return false
  return rows.every((t, i) => {
    let n = 0
    for (const k in t) {
      const v = t[k]
      if (v === undefined) continue
      const was = copies[i].get(k)
      if (v !== was && !(nested(v) && JSON.stringify(v) === was)) return false
      n++
    }
    return n === copies[i].size
  })
}

// Docs made of the task list's rows (last grading only), for a page that can't wait for the real ones. known: docs that
// came earlier; one counts while its last grading is still the row's.
export function standIn(rows, known) {
  const old = new Map((known || []).map((d) => [d.id, d]))
  return rows.map((t) => {
    const d = old.get(t.id)
    if (d && (d.gradings.at(-1)?.at || '') === (t.gradedAt || '')) return d
    const maxPoints = Number(t.maxPoints) || 12
    const graded = t.lastScore != null && t.gradedAt
    return { id: t.id, title: t.title || 'Untitled task', subject: t.subject || '', maxPoints, official: null, gradings: graded ? [{ id: '', at: t.gradedAt, points: Number(t.lastScore) || 0, max: maxPoints, issues: [] }] : [] }
  })
}

const firstDoc = (task) => {
  const f = firstTryOf(task)
  return f ? { points: Number(f.points), max: Number(f.max) || Number(task.maxPoints) || 12, at: f.at || '', ...(f.withHelp ? { help: true } : {}), ...(firstMajors(task) ? { major: firstMajors(task) } : {}) } : null
}
const avg = (xs) => (xs.length ? Math.round((100 * xs.reduce((a, b) => a + b, 0)) / xs.length) : null)

// docs: progressDoc of every task; sets: the sets. Returns the overview, the trend, the issues and the groups.
export function progressModel(docs, sets, { now = Date.now() } = {}) {
  const setById = new Map(sets.map((s) => [s.id, s]))
  const hidden = (set) => Boolean(set && set.mode === 'exam' && !set.exam?.submittedAt)
  // a second way at a task (public/ways.js) is no task of its own while its first one is there
  const ids = new Set(docs.map((d) => d.id))
  const rows = docs.filter((d) => !(d.way && ids.has(d.copyOf))).map((d) => {
    const set = d.setId ? setById.get(d.setId) || null : null
    const hide = hidden(set)
    const last = d.gradings.at(-1) || null
    const score = hide || !last ? null : last.points / (last.max || d.maxPoints)
    const first = hide || !d.first ? null : d.first.points / (d.first.max || d.maxPoints)
    const majors = last ? last.major || 0 : 0
    const atBar = !hide && last != null && passes(last.points, last.max || d.maxPoints, majors)
    return { d, set, hide, mech: isMechanical(d, set), purple: set?.tier === 'purple', score, first, atBar, full: !hide && last != null && (atBar || Boolean(d.movedOn)), skills: skillsOf(d, set), last: hide ? null : last }
  })
  // every skill's state, over the whole notebook (public/learning.js)
  const states = skillStates(
    rows.map((r) => ({
      id: r.d.id, mechanical: r.mech, skills: r.skills, maxPoints: r.d.maxPoints, first: r.hide ? null : r.d.first,
      lastScore: r.last ? r.last.points : null, lastMajor: r.last ? r.last.major || 0 : 0, movedOn: r.hide ? undefined : r.d.movedOn,
    })),
    { now },
  )
  const stats = (list) => {
    // mechanical drills are counted apart: done and accuracy, never in averages or skills (public/learning.js)
    const mech = list.filter((r) => r.mech)
    const main = list.filter((r) => !r.purple && !r.mech)
    const purple = list.filter((r) => r.purple)
    const done = list.filter((r) => r.score != null)
    const trend = list
      .flatMap((r) => (r.hide ? [] : r.d.gradings.map((g) => ({ at: g.at, pct: Math.round((100 * g.points) / (g.max || r.d.maxPoints)), id: r.d.id, title: r.d.title }))))
      .sort((a, b) => String(a.at).localeCompare(String(b.at)))
    const skills = [...new Set(list.filter((r) => !r.mech).flatMap((r) => r.skills))].sort()
    return {
      total: list.length,
      graded: done.length,
      done: list.filter((r) => r.full).length,
      movedOn: list.filter((r) => r.full && !r.atBar).length, // done below the bar ("Move on")
      avg: avg(main.filter((r) => r.score != null).map((r) => r.score)),
      firstAvg: avg(main.filter((r) => r.first != null).map((r) => r.first)),
      firstCount: main.filter((r) => r.first != null).length,
      skills,
      mastered: skills.filter((k) => states.get(k)?.mastered),
      purpleAvg: avg(purple.filter((r) => r.score != null).map((r) => r.score)),
      purpleCount: purple.length,
      purpleDone: purple.filter((r) => r.score != null).length,
      trend,
      mechanical: mech.length
        ? mechanicalStats(mech.map((r) => ({ first: r.hide ? null : r.d.first, maxPoints: r.d.maxPoints, lastScore: r.last ? r.last.points : null, lastMajor: r.last ? r.last.major || 0 : 0, movedOn: r.hide ? undefined : r.d.movedOn })))
        : null,
    }
  }
  // lobby sets: lobby › topic › level set (titles come from the catalog, in the app); the rest by course
  const inLobby = (set) => Boolean(set?.lobby && set.topic && set.level)
  const setRows = new Map()
  const lobbyMap = new Map()
  for (const r of rows) {
    if (!inLobby(r.set)) continue
    if (!setRows.has(r.set.id)) setRows.set(r.set.id, [])
    setRows.get(r.set.id).push(r)
    if (!lobbyMap.has(r.set.lobby)) lobbyMap.set(r.set.lobby, new Map())
    const topics = lobbyMap.get(r.set.lobby)
    if (!topics.has(r.set.topic)) topics.set(r.set.topic, [])
    topics.get(r.set.topic).push(r)
  }
  const setStat = (id) => ({ id, title: setById.get(id).title || 'Untitled set', tier: setById.get(id).tier || '', mode: setById.get(id).mode || 'practice', hidden: hidden(setById.get(id)), ...stats(setRows.get(id)) })
  const lobbies = [...lobbyMap.entries()].map(([lobby, topics]) => ({
    lobby,
    ...stats([...topics.values()].flat()),
    topics: [...topics.entries()].map(([topic, list]) => ({
      topic,
      ...stats(list),
      sets: [...new Set(list.map((r) => r.set.id))]
        .map((id) => ({ ...setStat(id), level: setById.get(id).level, setNo: setById.get(id).setNo || 1 }))
        .sort((a, b) => levelRank(a.level) - levelRank(b.level) || a.setNo - b.setNo),
    })),
  }))
  // courses: the course of a task is the course of its set
  const courses = new Map()
  for (const r of rows) {
    if (inLobby(r.set)) continue
    const course = r.set ? (r.set.course || '').trim() || 'No course' : 'Not in a set'
    if (!courses.has(course)) courses.set(course, [])
    courses.get(course).push(r)
    if (r.set) {
      if (!setRows.has(r.set.id)) setRows.set(r.set.id, [])
      setRows.get(r.set.id).push(r)
    }
  }
  const groups = [...courses.entries()]
    .map(([course, list]) => ({
      course,
      ...stats(list),
      sets: [...new Set(list.filter((r) => r.set).map((r) => r.set.id))]
        .map(setStat)
        .sort((a, b) => a.title.localeCompare(b.title)),
    }))
    .sort((a, b) => (a.course === 'Not in a set') - (b.course === 'Not in a set') || (a.course === 'No course') - (b.course === 'No course') || a.course.localeCompare(b.course))
  // the issues of each task's latest grading (what its answer still gets wrong)
  const issues = []
  for (const r of rows) {
    if (!r.last) continue
    for (const i of r.last.issues) issues.push({ id: r.d.id, title: r.d.title, ...i })
  }
  const kinds = {}
  for (const i of issues) {
    kinds[i.type] ||= { type: i.type, label: issueLabel(i.type), major: 0, minor: 0, tasks: new Set() }
    kinds[i.type][i.severity]++
    kinds[i.type].tasks.add(i.id)
  }
  const byType = Object.values(kinds)
    .map((k) => ({ ...k, tasks: [...k.tasks] }))
    .sort((a, b) => 2 * b.major + b.minor - (2 * a.major + a.minor))
  // per skill: the last first try, the next review (a weak skill), mastered or not
  const skills = [...states.values()]
    .map((st) => ({
      skill: st.skill,
      last: st.last ? { points: st.last.points, max: st.last.max, pct: st.last.pct, at: st.last.at, cold: st.last.cold, passed: st.last.full } : null,
      due: st.due, weak: st.weak, mastered: st.mastered, tasks: st.tasks.length,
    }))
    .sort((a, b) => Number(b.weak) - Number(a.weak) || String(a.due || '').localeCompare(String(b.due || '')) || a.skill.localeCompare(b.skill))
  return { overall: stats(rows), lobbies, groups, issues, byType, skills }
}

// the comments for the one Claude call that groups them by topic: numbered, short, at most 80
export function topicItems(issues) {
  return issues.slice(0, 80).map((i, n) => ({ n: n + 1, id: i.id, task: i.title.slice(0, 80), type: i.type, severity: i.severity, text: i.text }))
}

// ---------------------------------------------------------------- the lobby × level table
// What each lobby holds and what is done, per level: every task of the catalog's sets plus the notebook's own tasks in
// them. A task belongs where its set says, or where its packRef says when it was moved elsewhere.
//   lobbies: catalog entries; sets, rows: the notebook's
// Returns { lobbies: [{ id, kind, started, done, total, graded, levels: { [level]: cell }, topics: [{ id, done, total,
// levels }] }], outside: [{ id (set id or ''), title, done, total, graded }], levels }. A cell: { done, total, graded }.
export function lobbyTable(lobbies, sets, rows) {
  const setById = new Map((sets || []).map((s) => [s.id, s]))
  const hiddenSet = (s) => Boolean(s && s.mode === 'exam' && !s.exam?.submittedAt)
  const placeOf = (r) => {
    const s = r.setId ? setById.get(r.setId) : null
    if (s && s.lobby && s.topic && isLevel(s.level)) return { lobby: s.lobby, topic: s.topic, level: String(s.level) }
    const p = r.packRef ? parsePackRef(r.packRef) : null
    return p && isLevel(p.level) ? { lobby: p.lobby, topic: p.topic, level: String(p.level) } : null
  }
  const cell = () => ({ done: 0, total: 0, graded: 0 })
  const add = (c, x) => {
    c.done += x.done
    c.total += x.total
    c.graded += x.graded
  }
  // the notebook's rows, by lobby › topic › level
  const placed = new Map()
  const levelsAt = new Map() // the levels of a topic, so that no topic has to look through all of them
  const outside = new Map()
  for (const r of rows || []) {
    const hide = hiddenSet(r.setId ? setById.get(r.setId) : null)
    const x = { done: !hide && isDone(r) ? 1 : 0, graded: !hide && r.lastScore != null ? 1 : 0, ref: r.packRef || '' }
    const at = placeOf(r)
    if (at) {
      const k = `${at.lobby}\n${at.topic}\n${at.level}`
      if (!placed.has(k)) {
        placed.set(k, [])
        const topic = `${at.lobby}\n${at.topic}`
        levelsAt.set(topic, [...(levelsAt.get(topic) || []), at.level])
      }
      placed.get(k).push(x)
      continue
    }
    const s = r.setId ? setById.get(r.setId) : null
    const ok = s ? s.id : ''
    if (!outside.has(ok)) outside.set(ok, { id: ok, title: s ? s.title || 'Untitled set' : 'Not in a set', tier: s?.tier || '', ...cell() })
    const o = outside.get(ok)
    o.total++
    o.done += x.done
    o.graded += x.graded
  }
  const levelsSeen = new Set()
  const cellOf = (lobbyId, topicId, level, refs) => {
    const list = placed.get(`${lobbyId}\n${topicId}\n${level}`) || []
    placed.delete(`${lobbyId}\n${topicId}\n${level}`)
    const have = new Set(list.map((x) => x.ref).filter(Boolean))
    const c = cell()
    // a catalog task the notebook does not have yet still counts in the total
    c.total = list.length + refs.filter((ref) => !have.has(ref)).length
    for (const x of list) {
      c.done += x.done
      c.graded += x.graded
    }
    return c
  }
  const out = []
  const known = new Set()
  for (const l of lobbies || []) {
    known.add(l.id)
    const lv = {}
    const topics = (l.topics || []).map((tp) => {
      const tl = {}
      const byLevel = new Map()
      for (const ps of tp.sets || []) {
        const level = String(ps.level)
        if (!byLevel.has(level)) byLevel.set(level, [])
        byLevel.get(level).push(...(ps.refs || (ps.tasks || []).map((t) => t.packRef)).filter(Boolean))
      }
      // the notebook's own sets of this topic at a level the catalog does not have
      for (const level of levelsAt.get(`${l.id}\n${tp.id}`) || []) if (!byLevel.has(level)) byLevel.set(level, [])
      for (const [level, refs] of byLevel) {
        const c = cellOf(l.id, tp.id, level, refs)
        if (!c.total) continue
        tl[level] = c
        lv[level] ||= cell()
        add(lv[level], c)
        levelsSeen.add(level)
      }
      const t = cell()
      for (const c of Object.values(tl)) add(t, c)
      return { id: tp.id, title: tp.title || tp.id, levels: tl, ...t }
    })
    // topics the catalog no longer lists, that the notebook still has
    for (const k of [...placed.keys()]) {
      const [a, b, level] = k.split('\n')
      if (a !== l.id) continue
      let tp = topics.find((x) => x.id === b)
      if (!tp) topics.push((tp = { id: b, title: b, levels: {}, ...cell() }))
      const c = cellOf(a, b, level, [])
      tp.levels[level] = c
      add(tp, c)
      lv[level] ||= cell()
      add(lv[level], c)
      levelsSeen.add(level)
    }
    const tot = cell()
    for (const c of Object.values(lv)) add(tot, c)
    if (!tot.total) continue
    out.push({ id: l.id, title: l.title || l.id, kind: l.kind || '', started: tot.graded > 0, levels: lv, topics: topics.filter((t) => t.total), ...tot })
  }
  // lobbies the catalog does not show (here, or any more): from the notebook alone
  for (const k of [...placed.keys()]) {
    const [a, b, level] = k.split('\n')
    if (known.has(a)) continue
    let l = out.find((x) => x.id === a)
    if (!l) out.push((l = { id: a, title: a, kind: '', started: false, levels: {}, topics: [], ...cell() }))
    let tp = l.topics.find((x) => x.id === b)
    if (!tp) l.topics.push((tp = { id: b, title: b, levels: {}, ...cell() }))
    const c = cellOf(a, b, level, [])
    tp.levels[level] = c
    add(tp, c)
    l.levels[level] ||= cell()
    add(l.levels[level], c)
    add(l, c)
    l.started ||= c.graded > 0
    levelsSeen.add(level)
  }
  const outsideList = [...outside.values()].sort((a, b) => (a.id === '') - (b.id === '') || b.graded - a.graded || a.title.localeCompare(b.title))
  return { lobbies: out, outside: outsideList, levels: LEVEL_ORDER.filter((k) => levelsSeen.has(k)) }
}
