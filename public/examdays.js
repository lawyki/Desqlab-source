// Exam days: the day an exam set is sat (set.examDay, set.examTime) and the days of exams outside Desq, such as a
// course exam at school (a small list of its own, meta/exam-days.json). Pure functions shared by the Worker (the
// calendar feed, cloud/calendar.mjs), the local server and the Exams page.
// Days and times are what a clock on the wall shows: "2027-01-28", "09:00". Only the calendar feed needs a time zone.

export const MAX_DAYS = 200
export const TITLE_MAX = 120

const pad = (n) => String(n).padStart(2, '0')
// a real day of the calendar as YYYY-MM-DD, or ''
export function cleanDate(v) {
  const m = /^(20\d\d)-(\d\d)-(\d\d)$/.exec(typeof v === 'string' ? v : '')
  if (!m) return ''
  const d = new Date(Date.UTC(+m[1], m[2] - 1, +m[3]))
  return d.getUTCMonth() === m[2] - 1 && d.getUTCDate() === +m[3] ? v : ''
}
export const cleanTime = (v) => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : '')

// one exam day as it is stored, or null when it has no real day. `end` only stands after a start on the same day.
export function cleanDay(body, id) {
  const date = cleanDate(body?.date)
  if (!date) return null
  const title = String(body.title ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, TITLE_MAX) || 'Exam'
  const time = cleanTime(body.time)
  const end = cleanTime(body.end)
  return { id, title, date, ...(time ? { time } : {}), ...(time && end > time ? { end } : {}) }
}

// Every exam day of a notebook, the earliest first: exam sets with a day, and the days written by hand.
// minutesOf(set): how long the exam takes.
export function allDays(sets, days, minutesOf = () => 0) {
  const out = []
  for (const s of sets || []) {
    const date = s?.mode === 'exam' ? cleanDate(s.examDay) : ''
    if (date) out.push({ kind: 'set', id: s.id, title: s.title || 'Untitled exam', date, time: cleanTime(s.examTime), minutes: minutesOf(s) })
  }
  for (const d of days || []) {
    const c = cleanDay(d, d?.id)
    if (c) out.push({ kind: 'own', ...c, time: c.time || '', minutes: c.end ? minutesBetween(c.time, c.end) : 0 })
  }
  return out.sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')) || a.title.localeCompare(b.title))
}
const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3))
const minutesBetween = (a, b) => mins(b) - mins(a)
// "10:00" and 120 minutes: "12:00"; '' when it would run past midnight
export function endTime(time, minutes) {
  const at = time && minutes > 0 ? mins(time) + minutes : 24 * 60
  return at < 24 * 60 ? `${pad(Math.floor(at / 60))}:${pad(at % 60)}` : ''
}

// whole days from one YYYY-MM-DD to another
export const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5)
export const addDays = (date, n) => new Date(Date.parse(date + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10)
// today where the reader is
export const localToday = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
