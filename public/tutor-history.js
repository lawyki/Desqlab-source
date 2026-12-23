// The conversations with Desqlab AI: kept in this browser only (localStorage), and sorted by themselves. Each one goes
// under the course or the lobby it was about, and the rest under "Miscellaneous". Nothing is asked from a model for
// it: the open task says it best, then the words, then the course that was chosen. Tested in Node.
import { COURSES, courseOf } from './courses.js'

export const PREFIX = 'desq-tutor-chats'
const MAX_CHATS = 100
const MAX_CHARS = 1_500_000 // of the browser's 5 million: the notebook of a visitor and the settings live there too

// how sure a topic is: a task that was open, a topic named in the words, only a course, nothing
const SURE = { task: 3, words: 2, course: 1 }
const fold = (s) => String(s).toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
const wordsOf = (s) => fold(s).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 3 && w !== 'with' && w !== 'from')
// the same word in another form: "derivatives" and "derivative", "yhtälöt" and "yhtälön"
const alike = (a, b) => {
  const n = Math.max(4, Math.min(a.length, b.length) - 2)
  return a.slice(0, n) === b.slice(0, n)
}
// the topic whose whole name is said in the text, the longest one if there are many
export function topicIn(text, topics) {
  const said = wordsOf(text)
  let best = null
  for (const x of topics) {
    for (const name of x.names) {
      const need = wordsOf(name)
      if (need.length && need.every((w) => said.some((s) => alike(s, w))) && (!best || need.length > best.n)) best = { id: x.id, n: need.length }
    }
  }
  return best?.id || ''
}
const courseWith = (topic, first) => [courseOf(first), ...COURSES].find((c) => c?.topics.some((x) => x.id === topic)) || null

// Where a conversation belongs: { sure, course, lobby, topic }, course and lobby being ids ('' when neither fits).
// was: where it was put before; it only moves to a surer place, so a talk that wanders stays where it began.
// on: the page now, { task, lobby, topic, course, chosen }; topics: [{ id: 'lobby/topic', names }]
export function placeOf(messages, on, topics, was = null) {
  const found = () => {
    if (on.task && (on.lobby || on.course)) return { sure: SURE.task, course: courseOf(on.course)?.id || '', lobby: on.lobby || '', topic: on.topic || '' }
    const text = messages.filter((m) => m.role === 'user').map((m) => m.text).join('\n')
    const cards = messages.flatMap((m) => m.parts || [])
    const named = courseOf(cards.findLast((p) => p.kind === 'course')?.id || '') || courseOf(/\b(?:MAY1|MAA\d{1,2}|FY\d)\b/i.exec(text)?.[0].toUpperCase() || '')
    const topic = topicIn(text, named ? topics.filter((x) => named.topics.some((y) => y.id === x.id)) : topics)
    if (topic) return { sure: SURE.words, course: (named || courseWith(topic, on.chosen))?.id || '', lobby: topic.split('/')[0], topic }
    if (named) return { sure: SURE.course, course: named.id, lobby: '', topic: '' }
    // maths was talked about, in the course the student is on
    const chosen = courseOf(on.chosen || '')
    if (chosen && cards.some((p) => ['question', 'hint', 'rule', 'look', 'graph', 'insert'].includes(p.kind))) return { sure: SURE.course, course: chosen.id, lobby: '', topic: '' }
    return { sure: 0, course: '', lobby: '', topic: '' }
  }
  const now = found()
  return was && was.sure >= now.sure ? was : now
}

// the conversations by course, then lobby, the one talked in last first; what fits nowhere comes last
export function grouped(chats) {
  const by = new Map()
  for (const c of [...chats].sort((a, b) => b.at - a.at)) {
    const { course, lobby } = c.place || {}
    const key = course ? `course:${course}` : lobby ? `lobby:${lobby}` : ''
    if (!by.has(key)) by.set(key, { key, course: course || '', lobby: course ? '' : lobby || '', chats: [] })
    by.get(key).chats.push(c)
  }
  const list = [...by.values()]
  return [...list.filter((g) => g.key), ...list.filter((g) => !g.key)]
}

// storage: localStorage; who: the account, so that two people on one computer never see each other's
export function historyIn(storage, who) {
  let h = 5381
  for (const ch of String(who)) h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0
  const KEY = `${PREFIX}:${h.toString(36)}`
  const all = () => {
    try {
      const list = JSON.parse(storage.getItem(KEY))
      return Array.isArray(list) ? list.filter((c) => c && typeof c.id === 'string' && Array.isArray(c.messages) && c.messages.length) : []
    } catch {
      return []
    }
  }
  const put = (list) => {
    list = list.sort((a, b) => b.at - a.at).slice(0, MAX_CHATS)
    // the oldest go when there is no room
    while (list.length) {
      const text = JSON.stringify(list)
      if (text.length <= MAX_CHARS) {
        try {
          return storage.setItem(KEY, text)
        } catch {}
      }
      list.pop()
    }
    try {
      storage.removeItem(KEY)
    } catch {}
  }
  return {
    all,
    get: (id) => all().find((c) => c.id === id) || null,
    // read again before each write: another tab may have talked in the meantime
    save: (chat) => put([chat, ...all().filter((c) => c.id !== chat.id)]),
    remove: (id) => put(all().filter((c) => c.id !== id)),
  }
}
// signing out takes the conversations of every account off this browser
export function forgetAll(storage) {
  for (const k of Object.keys(storage)) if (k.startsWith(PREFIX)) storage.removeItem(k)
}
