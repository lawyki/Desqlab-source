// Where a task comes from. Desq's own tasks (the lobbies) have no origin. A task copied from a book, a past YO
// (matriculation) exam or the web says so in its front matter, "origin: book|yo|web", with the exact "source:"
// (book, page and task number; the exam and task number; the address). Such a task:
// - shows its origin and source on the task;
// - sits in its topic's Book / YO / Web set, beside Desq's own level sets (set.origin + set.place { lobby, topic });
// - is never publishable: the lobby build refuses it (extras/lobbies.mjs), it is someone else's work;
// - keeps its original points (a YO task can run in Exams as a timed exam with official scores);
// - is imported once: the Inbox and /api/import skip a task whose origin and source are already in the notebook,
//   so a helper (a browser extension, a chat) can send the same tasks again safely.
// Stored on the task as originKind (task.origin is the Drive file a task was read from).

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
    .replace(/\s*([.,:;/()-])\s*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
// the key two copies of the same task share; null for a task with no origin or no source
export const dedupeKey = (t) => {
  const o = cleanOrigin(t?.originKind ?? t?.origin)
  const s = normSource(t?.source)
  return o && s ? `${o}|${s}` : null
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
