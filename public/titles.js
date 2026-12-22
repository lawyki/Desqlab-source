// A task's title in English and Finnish. The task keeps its title as it was written (task.title: the Drive file's
// name, the versions, what the title field edits), and task.titles = { of, en, fi } says how it reads in each language.
// `of` is the title they were made from: once the title is edited they no longer count, and new ones are made
// (server/titles.mjs). Shared by the Worker, the local server and the app.

const str = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 200) : '')

// what may be stored for a task with this title: { of, en, fi }, or null. A language left out is a title still to make
export function cleanTitles(v, title) {
  if (!v || typeof v !== 'object' || !title || (v.of != null && v.of !== title)) return null
  const en = str(v.en)
  const fi = str(v.fi)
  return en || fi ? { of: title, ...(en ? { en } : {}), ...(fi ? { fi } : {}) } : null
}
// those of a task, while they still belong to its title
export const titlesOf = (t) => cleanTitles(t?.titles, t?.title)
// the title to show in 'en' or 'fi'; as written when there is no other
export const titleIn = (t, lang) => titlesOf(t)?.[lang] || t?.title || ''
// a task whose titles are still to be made: not a document, not a ready-made lobby task (public/i18n-fi-tasks.js)
export function needsTitles(t) {
  if (!/\p{L}{2}/u.test(t?.title || '') || /^Untitled/.test(t.title) || t.subject === 'Document' || t.packRef) return false
  const has = titlesOf(t)
  return !(has?.en && has?.fi)
}
