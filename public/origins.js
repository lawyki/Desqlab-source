// Where a task comes from: none for Desq's own, else "origin: book|yo|web" with the exact "source:". Such a task
// - shows them, keeps its original points and sits in its topic's Book / YO / Web set (set.origin, set.place);
// - is never publishable, being someone else's work: the lobby build refuses it (extras/lobbies.mjs);
// - is imported once, so the same tasks can be sent again safely.
// Stored as task.originKind (task.origin is the Drive file it was read from).

export const ORIGINS = ['book', 'yo', 'web']
export const ORIGIN_LABEL = { book: 'Book', yo: 'YO', web: 'Web' }
export const ORIGIN_ABOUT = {
  book: 'Tasks from a textbook, with the book, page and task number.',
  yo: 'Past matriculation exam tasks, with their official points. Can run as a timed exam.',
  web: 'Tasks found on the web, with their address.',
}
export const cleanOrigin = (v) => {
  const o = String(v ?? '').trim().toLowerCase()
  return ORIGINS.includes(o) ? o : null
}
// the source, compared loosely: case, spaces and the punctuation around them do not matter
export const normSource = (s) =>
  String(s ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\s*([.,:;/()·-])\s*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
// the key two copies of the same task share; null for a task with no origin or no source. An exam's number says nothing
// without its subject: maths and physics both have a "YO S2022 · 9".
export const dedupeKey = (t) => {
  const o = cleanOrigin(t?.originKind ?? t?.origin)
  const s = normSource(t?.source)
  if (!o || !s) return null
  return o === 'yo' ? `${o}|${normSource(t.subject || 'Mathematics (long)')}|${s}` : `${o}|${s}`
}
// Who gave the task to the student: "teacher", or nobody said (task.assigned, "assigned: teacher" in a task file)
export const cleanAssigned = (v) => (String(v ?? '').trim().toLowerCase() === 'teacher' ? 'teacher' : null)
// One of the tasks to do before the matriculation exam: "yo", or no mark (task.training, "training: yo" in a task file)
export const cleanTraining = (v) => (String(v ?? '').trim().toLowerCase() === 'yo' ? 'yo' : null)
// The same task came again, now with the mark: the one that is here gets it, and nothing else of it changes. False: it
// has the mark, or the new one brings none.
export function takeAssigned(task, from) {
  if (!cleanAssigned(from?.assigned) || cleanAssigned(task.assigned)) return false
  task.assigned = cleanAssigned(from.assigned)
}
// Where the marking guidelines come from: a last line "Source: …" in them, read by the student and the grader alike.
// Guidelines written by Claude for an old exam task once looked like the exam board's own, with a demand nobody had made.
const SOURCE_LINE = /^\s*(?:source|lähde)\s*:\s*\S/im
const FROM_FILE = /^\s*From the file \(/
export const OWN_GUIDELINES = 'Desq’s own marking, not the official guide'
export function withGuideSource(guidelines, from = '') {
  const g = String(guidelines || '').trimEnd()
  if (!g.trim() || SOURCE_LINE.test(g) || FROM_FILE.test(g)) return String(guidelines || '')
  return `${g}\nSource: ${String(from || '').replace(/\s+/g, ' ').trim() || OWN_GUIDELINES}`
}
// the origin set of a lobby topic: "<lobby>/<topic>/<origin>"
const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,60}$/
export const originSetKey = (s) => (s && cleanOrigin(s.origin) && SLUG_RE.test(String(s.place?.lobby || '')) && SLUG_RE.test(String(s.place?.topic || '')) ? `${s.place.lobby}/${s.place.topic}/${s.origin}` : null)
export const cleanPlace = (p) => (p && SLUG_RE.test(String(p.lobby || '')) && SLUG_RE.test(String(p.topic || '')) ? { lobby: String(p.lobby), topic: String(p.topic) } : null)
// "Quadratic equations · YO"
export const originSetName = (topicTitle, origin) => `${String(topicTitle || '').trim() || 'Topic'} · ${ORIGIN_LABEL[origin] || origin}`
// how an origin is called on the page: "YO" says nothing outside Finland (public/profile.js)
export const originName = (o, national = true) => (o === 'yo' && !national ? 'Finnish final exam' : ORIGIN_LABEL[o] || o)
// what a task shows: "YO · K2019/5"
export const originLine = (t, national = true) => {
  const o = cleanOrigin(t?.originKind)
  if (!o) return ''
  const s = String(t?.source || '').trim()
  const name = originName(o, national)
  if (!s) return name
  // "YO K2019, task 5" already says it is a YO task
  const label = ORIGIN_LABEL[o] + ' '
  if (!s.toLowerCase().startsWith(label.toLowerCase())) return `${name} · ${s}`
  return name === ORIGIN_LABEL[o] ? s : `${name} · ${s.slice(label.length)}`
}
