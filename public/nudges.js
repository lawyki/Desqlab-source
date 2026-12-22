// Quiet notes (lawyki, 2026-12-18): one slim line on Today when something is worth a look, such as tasks ready for
// review, a first try one fix from done, or a set with one task left. Never a pop-up, never a sound, at most one
// note at a time. On by default; Settings → Reminders turns them off, picks the part of the day and daily or weekly,
// and can add a browser notification (off until chosen, and only while Desq is open in a tab).
// Pure: the page builds the context (app.js nudgeContext) and keeps the preferences and the quiet state.

export const PREFS_KEY = 'desq-nudges' // {on, device, when, often}
export const QUIET_KEY = 'desq-nudges-quiet' // {until: day, handled: {id: ISO}, last: ISO, notified: day}
export const DEFAULTS = { on: true, device: false, when: 'any', often: 'daily' }
export const WINDOWS = { any: [0, 24], morning: [5, 12], afternoon: [12, 17], evening: [17, 24] }
// a note handled (acted on or "Not today") stays away this many days; a different note may come the next day
const COOLDOWN = { review: 1, goal: 3, 'goal-done': 7, back: 7, default: 3 }
const DAY = 864e5

export const dayOf = (d = new Date()) => {
  const x = new Date(d)
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
}
export function cleanPrefs(p) {
  const o = { ...DEFAULTS, ...(p && typeof p === 'object' ? p : {}) }
  return { on: o.on !== false, device: o.device === true, when: WINDOWS[o.when] ? o.when : 'any', often: o.often === 'weekly' ? 'weekly' : 'daily' }
}
const kindOf = (id) => String(id).split(':')[0]
const quote = (s) => `“${String(s || 'Untitled task').trim() || 'Untitled task'}”`
const nTasks = (n) => (n === 1 ? 'A task' : `${n} tasks`)

// Every note Desq can write, in the order it is offered: the first that fits wins. ctx (all optional):
//   review: [{ skill, task: { id } }]                 tasks Review would serve now
//   fixes: [{ id, title, points, max, at }]           first tries below the bar, not done, not moved on
//   ungraded: [{ id, title, at }]                     answered, never graded
//   nearSets: [{ id, label, left }]                   sets with one or two tasks to go
//   week: { count, goal }, weekday (0 Sunday … 6)
//   cont: { id, title, fresh (in a lobby with no work in it yet) }, idleDays (since the last grading), next: { label, href }
export function candidates(ctx = {}, now = new Date()) {
  const out = []
  const review = ctx.review || []
  if (review.length) {
    const skills = [...new Set(review.map((r) => String(r.skill || '').replace(/-/g, ' ')).filter(Boolean))]
    out.push({ id: 'review', text: `${nTasks(review.length)} ${review.length === 1 ? 'is' : 'are'} ready for review`, detail: skills.slice(0, 2).join(', ') + (skills.length > 2 ? ` +${skills.length - 2}` : ''), act: 'Review now', go: { review: review[0].task?.id } })
  }
  for (const f of ctx.fixes || []) {
    const age = (now - new Date(f.at)) / DAY
    if (!(age >= 0.5 && age <= 14)) continue // not straight after the grade, not weeks later
    out.push({ id: `fix:${f.id}`, text: `${quote(f.title)} is one fix from done`, detail: `${f.points}/${f.max} on the first try`, act: 'Fix it', go: { task: f.id } })
    break
  }
  for (const u of ctx.ungraded || []) {
    const age = (now - new Date(u.at)) / DAY
    if (!(age >= 0.25 && age <= 7)) continue
    out.push({ id: `grade:${u.id}`, text: `Your answer to ${quote(u.title)} is ready to grade`, detail: age < 1.5 ? 'written yesterday' : `written ${Math.round(age)} days ago`, act: 'Open it', go: { task: u.id } })
    break
  }
  for (const s of ctx.nearSets || []) {
    if (!(s.left >= 1 && s.left <= 2)) continue
    out.push({ id: `set:${s.id}`, text: s.left === 1 ? `One task left in ${s.label}` : `Two tasks left in ${s.label}`, detail: 'then the set is done', act: 'Finish the set', go: { set: s.id } })
    break
  }
  const w = ctx.week
  if (w && w.goal > 0) {
    const left = w.goal - w.count
    const lateWeek = [4, 5, 6, 0].includes(ctx.weekday ?? now.getDay())
    if (left >= 1 && left <= 2 && lateWeek && ctx.cont) out.push({ id: 'goal', text: `${left === 1 ? 'One more task' : 'Two more tasks'} for this week's goal`, detail: `${w.count} of ${w.goal} graded`, act: ctx.cont.fresh ? 'Start' : 'Continue', go: { task: ctx.cont.id } })
    if (left <= 0 && w.count > 0) out.push({ id: 'goal-done', text: "This week's goal is reached", detail: `${w.count} graded. Anything more is extra`, act: 'See progress', go: { href: '#progress' } })
  }
  if (ctx.cont && !ctx.cont.fresh && ctx.idleDays >= 6) out.push({ id: 'back', text: 'Good to see you again', detail: `${quote(ctx.cont.title)} is where you left off`, act: 'Continue', go: { task: ctx.cont.id } })
  if (!ctx.cont && ctx.next) out.push({ id: `next:${ctx.next.key || ctx.next.label}`, text: `Next on your map: ${ctx.next.label}`, detail: 'the first set not done yet', act: 'Open it', go: { href: ctx.next.href } })
  return out
}

// the note to show now, or null: off, outside the chosen part of the day, quieted until tomorrow, or (weekly) one
// already handled within seven days
export function pickNudge(ctx, { prefs, quiet, now = new Date() } = {}) {
  const p = cleanPrefs(prefs)
  if (!p.on) return null
  const [from, to] = WINDOWS[p.when]
  const h = now.getHours()
  if (h < from || h >= to) return null
  const q = quiet || {}
  if (q.until === dayOf(now)) return null // "Not today"
  if (p.often === 'weekly' && q.last && now - new Date(q.last) < 7 * DAY) return null
  const handled = q.handled || {}
  return candidates(ctx, now).find((n) => {
    const at = handled[n.id]
    return !at || now - new Date(at) >= (COOLDOWN[kindOf(n.id)] ?? COOLDOWN.default) * DAY
  }) || null
}

// the quiet state after the note was handled: "Not today" (later) quiets every note until tomorrow; acting on it
// keeps that one note away for its cooldown
export function handle(quiet, id, { later = false, now = new Date() } = {}) {
  const q = { ...(quiet || {}) }
  const handled = {}
  for (const [k, v] of Object.entries(q.handled || {})) if (now - new Date(v) < 30 * DAY) handled[k] = v // old ones fall away
  handled[id] = now.toISOString()
  q.handled = handled
  q.last = now.toISOString()
  if (later) q.until = dayOf(now)
  return q
}
