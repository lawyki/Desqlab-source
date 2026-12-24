// Who uses this notebook: student or teacher, whether a Finnish high school's course names belong in it, and which
// subjects. Asked when the notebook is made (public/account.js), changed in Settings, kept in meta/account.json
// (cloud/account.mjs) or, for a visitor, in this browser. Shared by the app, the public pages, the Worker and the
// local server; tested in Node.

// the Terms of use a new notebook accepts: the date they were published (public/terms.html)
export const TERMS_VERSION = '2026-12-23'

export const ROLES = ['student', 'teacher']
export const SCHOOLS = ['fi', 'none'] // which national courses are shown; others may follow (docs/cloud.md, "New accounts")
export const SUBJECTS = ['math', 'physics']
export const MATHS = ['long', 'short']

// what everybody has who never chose, visitors too
export const DEFAULTS = Object.freeze({ role: 'student', school: 'fi', subjects: SUBJECTS, maths: ['long'] })

const some = (v, all, otherwise) => (Array.isArray(v) ? all.filter((x) => v.includes(x)) : [...otherwise])
// a profile that always holds: unknown values become the defaults, a student has one maths syllabus, and one stays
export function clean(p) {
  const x = p && typeof p === 'object' && !Array.isArray(p) ? p : {}
  const role = ROLES.includes(x.role) ? x.role : DEFAULTS.role
  let maths = some(x.maths, MATHS, DEFAULTS.maths)
  if (!maths.length) maths = [...DEFAULTS.maths]
  if (role === 'student') maths = maths.slice(0, 1)
  return { role, school: SCHOOLS.includes(x.school) ? x.school : DEFAULTS.school, subjects: some(x.subjects, SUBJECTS, DEFAULTS.subjects), maths }
}

export const national = (p) => clean(p).school === 'fi'

// a Finnish course name: the national MAY1, MAA05, MAA04+, MAB2, FY4, or one of the University of Helsinki ("HY …").
// Anything else in a course field is the person's own words.
const CODE = /^((MAY|MAA|MAB|FY)\s?\d{1,2}\+?|HY\s.+)$/i
export const isCourseCode = (c) => CODE.test(String(c ?? '').trim())

// Does this course name belong to the person? Short maths has no lobbies matched to its courses yet, so with short
// maths alone the maths lobbies carry no names (MAY1 too: its lobbies are matched for long maths).
export function showsCourse(p, code) {
  if (!isCourseCode(code)) return true
  const x = clean(p)
  if (x.school !== 'fi') return false
  const kind = String(code).trim().toUpperCase()
  if (kind.startsWith('FY')) return x.subjects.includes('physics')
  if (!x.subjects.includes('math')) return false
  return x.maths.includes(kind.startsWith('MAB') ? 'short' : 'long')
}
// what a lobby covers says its course first ("MAA02 §2 · Zeros of a polynomial", "Beyond MAA05 · …", "YO B · …")
export function coverText(p, item) {
  const [first, ...rest] = String(item ?? '').split(' · ')
  const code = first.match(/^(?:Beyond )?((?:MAY|MAA|MAB|FY)\d{1,2})\b/)?.[1]
  const drop = code ? !showsCourse(p, code) : /^YO\b/.test(first) && !national(p)
  return drop && rest.length ? rest.join(' · ') : String(item ?? '')
}
export const coursesFor = (p, list) => (list || []).filter((c) => showsCourse(p, c))

// ---- this browser's copy: a visitor's own choice, and what the public pages read
export const KEY = 'desq-profile'
export function saved(storage = globalThis.localStorage) {
  try {
    return clean(JSON.parse(storage.getItem(KEY) || 'null'))
  } catch {
    return clean(null)
  }
}
export function keep(p, storage = globalThis.localStorage) {
  try {
    storage.setItem(KEY, JSON.stringify(clean(p)))
  } catch {}
}
