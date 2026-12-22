// Calendar: exam days and coming reviews in the calendar app a person already uses (Google, Apple, Outlook), through
// one private link that the app reads on its own schedule (an iCalendar subscription, RFC 5545). Off until the person
// turns it on in Connections. docs/cloud.md, "The calendar link".
//
// - The link is /calendar/<32 random bytes>.ics. Whoever has it can read it: calendar apps cannot sign in. So it
//   carries only the names and times of exam days and how many skills come back on a day; never tasks, answers,
//   scores or the names of skills (Review keeps those hidden until the task is graded).
// - meta/calendar.json in the person's own part of the bucket holds the settings and the token, so the link can be
//   shown again. sys/calendar/<SHA-256 of the token>.json at the bucket root only says whose it is.
// - The token in meta/calendar.json decides: once it is replaced or gone, an old link shows nothing at that moment.
//   For 60 days it answers with an empty calendar rather than an error, because calendar apps keep the old entries
//   when a link fails, and take them away when it is empty.
// - Nothing here sets an alarm.
import { reviewPlan, skillsOf, levelOf } from '../public/learning.js'
import { gradingWaits, examMinutes } from '../public/sets.js'
import { SUBJECT as DOCUMENT } from '../public/assembly.js'
import { MAX_DAYS, addDays, allDays, cleanDay, cleanDate } from '../public/examdays.js'

const CONFIG = 'meta/calendar.json'
const SEEN = 'meta/calendar-seen.json'
const DAYS = 'meta/exam-days.json'
const LIVE = 'sys/calendar/'
export const ENDED = 'sys/calendar-ended/'
const PATH_RE = /^\/calendar\/([A-Za-z0-9_-]{43})\.ics$/
const HOUR = 3600 * 1000

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
const asJson = { httpMetadata: { contentType: 'application/json' } }
const hashOf = async (token) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('desq-calendar:' + token)))].map((b) => b.toString(16).padStart(2, '0')).join('')
const newToken = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const read = async (bucket, key) => (await bucket.get(key))?.json().catch(() => null) ?? null

// Change one small object without losing what another request does to it at the same moment. apply(old) returns the
// new value, or undefined to leave it. Resolves to { before, after }.
async function change(bucket, key, apply) {
  for (let attempt = 0; attempt < 8; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 40 * attempt * (0.5 + Math.random())))
    const obj = await bucket.get(key)
    const before = obj ? await obj.json().catch(() => null) : null
    const after = apply(before)
    if (after === undefined) return { before, after: before }
    try {
      const put = await bucket.put(key, JSON.stringify(after), { ...asJson, onlyIf: obj ? { etagMatches: obj.etag } : new Headers({ 'if-none-match': '*' }) })
      if (put !== null) return { before, after }
    } catch (e) {
      // R2 refuses writes to one object that come too fast: waited out like a clash
      if (attempt === 7) throw e
    }
  }
  throw new Error('The calendar is being changed by another request. Try again in a moment.')
}

// ---------------------------------------------------------------- time zones
export function cleanZone(tz) {
  try {
    return new Intl.DateTimeFormat('en-GB', { timeZone: String(tz) }).resolvedOptions().timeZone
  } catch {
    return ''
  }
}
// what the clocks in the zone show at this moment, as if it were UTC
function wall(ms, tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]))
  return Date.UTC(+p.year, p.month - 1, +p.day, +p.hour, +p.minute, +p.second)
}
// the moment when the clocks in the zone show this day and time (summer time included)
export function momentOf(date, time, tz) {
  const want = Date.parse(`${date}T${time}:00Z`)
  let at = want - (wall(want, tz) - want)
  at = want - (wall(at, tz) - at)
  return at
}

// ---------------------------------------------------------------- what the calendar shows
const spaceOf = (subject) => (subject === 'Physics' ? 'physics' : 'math')
// The days on which skills come back in Review: { date: how many skills }. The same reckoning as the Review page, in
// each space by itself. A skill due in the evening is not there yet in the morning, so it goes on the first day it is
// there from 8 o'clock on: the line in the calendar is true whenever it is read.
export function reviewDays(rows, sets, { now = Date.now(), tz = 'UTC' } = {}) {
  const byId = new Map(sets.map((s) => [s.id, s]))
  const setOf = (t) => (t.setId ? byId.get(t.setId) || null : null)
  const out = {}
  for (const space of ['math', 'physics']) {
    const mine = rows.filter((t) => t.subject !== DOCUMENT && spaceOf(t.subject) === space).map((t) => ({ ...t, skills: skillsOf(t, setOf(t)), level: levelOf(t, setOf(t)) }))
    const { states, needsTasks } = reviewPlan(mine, { now, hidden: (t) => gradingWaits(setOf(t)), eligible: (t) => setOf(t)?.mode !== 'exam' })
    const without = new Set(needsTasks)
    for (const st of states.values()) {
      if (!st.weak || !st.due || without.has(st.skill)) continue
      const there = new Date(wall(Date.parse(st.due), tz)).toISOString()
      const date = there.slice(11, 16) <= '08:00' ? there.slice(0, 10) : addDays(there.slice(0, 10), 1)
      out[date] = (out[date] || 0) + 1
    }
  }
  return out
}

const WORDS = {
  en: { review: (n) => `Review in Desq: ${n} ${n === 1 ? 'skill' : 'skills'}`, open: 'Open in Desq' },
  fi: { review: (n) => `Kertaus Desqissä: ${n} ${n === 1 ? 'taito' : 'taitoa'}`, open: 'Avaa Desqissä' },
}
const text = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n?|\n/g, '\\n').replace(/[\u0000-\u001f\u007f]/g, '')
// a line is at most 75 bytes; it goes on after a line break and a space, never in the middle of a character
export function fold(line) {
  const enc = new TextEncoder()
  let out = ''
  let size = 0
  for (const ch of line) {
    const n = enc.encode(ch).length
    if (size + n > 75) {
      out += '\r\n '
      size = 1
    }
    out += ch
    size += n
  }
  return out
}
const stamp = (ms) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')
const dayStamp = (date) => date.replaceAll('-', '')

// The calendar file. exams: allDays(); reviews: reviewDays().
export function calendarFile({ exams = [], reviews = {}, tz = 'UTC', lang = 'en', origin, now = Date.now() }) {
  const w = WORDS[lang] || WORDS.en
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Desq//Calendar//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:Desq', `X-WR-TIMEZONE:${tz}`, 'REFRESH-INTERVAL;VALUE=DURATION:PT6H', 'X-PUBLISHED-TTL:PT6H',
    // a calendar needs at least one part to be valid, also when there is nothing in it
    'BEGIN:VTIMEZONE', 'TZID:UTC', 'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:+0000', 'TZOFFSETTO:+0000', 'END:STANDARD', 'END:VTIMEZONE',
  ]
  const event = (uid, title, page, when, busy) => {
    const url = `${origin}/${page}`
    lines.push('BEGIN:VEVENT', `UID:${uid}@desqlab.com`, `DTSTAMP:${stamp(now)}`, ...when, `SUMMARY:${text(title)}`, `DESCRIPTION:${text(`${w.open}: ${url}`)}`, `URL:${url}`,
      `TRANSP:${busy ? 'OPAQUE' : 'TRANSPARENT'}`, `X-MICROSOFT-CDO-BUSYSTATUS:${busy ? 'BUSY' : 'FREE'}`, 'END:VEVENT')
  }
  const allDay = (date) => [`DTSTART;VALUE=DATE:${dayStamp(date)}`, `DTEND;VALUE=DATE:${dayStamp(addDays(date, 1))}`]
  for (const x of exams) {
    const from = x.time ? momentOf(x.date, x.time, tz) : 0
    const when = x.time ? [`DTSTART:${stamp(from)}`, ...(x.minutes > 0 ? [`DTEND:${stamp(from + x.minutes * 60000)}`] : [])] : allDay(x.date)
    event(`${x.kind === 'set' ? 'exam' : 'day'}-${x.id}`, x.title, 'exams', when, Boolean(x.time))
  }
  for (const date of Object.keys(reviews).sort()) event(`review-${date}`, w.review(reviews[date]), 'review', allDay(date), false)
  lines.push('END:VCALENDAR')
  return lines.map(fold).join('\r\n') + '\r\n'
}

// ---------------------------------------------------------------- the link
export const isCalendarPath = (path) => path.startsWith('/calendar/')

// which app came, for "last picked up by" in Connections; null for a browser (somebody looking at the link)
export function appOf(agent) {
  const a = String(agent || '')
  if (/google-?calendar/i.test(a)) return 'Google Calendar'
  if (/microsoft|outlook|exchange/i.test(a)) return 'Outlook'
  if (/dataaccessd|calendaragent|icloud|remindd|\bcal(endar)?\/|^(ios|macos|mac os x|ipados)\b/i.test(a)) return 'Apple Calendar'
  if (/mozilla\/5/i.test(a)) return null
  return 'A calendar app'
}

// GET /calendar/<token>.ics. deps: { origin, scoped(prefix), rows(bucket), sets(bucket), allowed(key), later(promise) }
export async function calendarRoute(path, request, env, deps, now = Date.now()) {
  const plain = (words, status) => new Response(words, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } })
  const m = PATH_RE.exec(path)
  if (!m) return plain('Not found', 404)
  if (!['GET', 'HEAD'].includes(request.method)) return plain('Not allowed', 405)
  const file = (body) =>
    new Response(request.method === 'HEAD' ? null : body, {
      // not in robots.txt on purpose: calendar apps that obey it could not read the link
      headers: { 'content-type': 'text/calendar; charset=utf-8', 'content-disposition': 'inline; filename="desq.ics"', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' },
    })
  const hash = await hashOf(m[1])
  if (!(await deps.allowed('calendar:' + hash.slice(0, 32)))) return plain('Too many requests. Try again in a minute.', 429)
  const whose = await read(env.DATA, `${LIVE}${hash}.json`)
  if (!whose) return (await env.DATA.head(`${ENDED}${hash}.json`)) ? file(calendarFile({ origin: deps.origin, now })) : plain('Not found', 404)
  const bucket = deps.scoped(whose.prefix)
  const c = await read(bucket, CONFIG)
  if (c?.token !== m[1]) return file(calendarFile({ origin: deps.origin, now }))

  const show = c.show || {}
  const [sets, rows, days] = await Promise.all([deps.sets(bucket), show.reviews === false ? [] : deps.rows(bucket), show.exams === false ? [] : read(bucket, DAYS)])
  const tz = cleanZone(c.tz) || 'UTC'
  const today = new Date(wall(now, tz)).toISOString().slice(0, 10)
  const recent = (date, back) => date >= addDays(today, -back)
  const exams = show.exams === false ? [] : allDays(sets, days?.days, examMinutes).filter((x) => recent(x.date, 90))
  const reviews = show.reviews === false ? {} : Object.fromEntries(Object.entries(reviewDays(rows, sets, { now, tz })).filter(([date]) => recent(date, 30)))
  const app = appOf(request.headers.get('user-agent'))
  if (app) {
    // written at most once an hour
    deps.later(
      change(bucket, SEEN, (old) => (old?.app === app && now - Date.parse(old.at) < HOUR ? undefined : { app, at: new Date(now).toISOString() })).catch(() => {}),
    )
  }
  return file(calendarFile({ exams, reviews, tz, lang: c.lang, origin: deps.origin, now }))
}

// ---------------------------------------------------------------- in the app (signed in)
const shown = (c, seen, origin) =>
  c?.token
    ? { on: true, url: `${origin}/calendar/${c.token}.ics`, show: { exams: c.show?.exams !== false, reviews: c.show?.reviews !== false }, tz: c.tz, lang: c.lang, seen: seen && Date.parse(seen.at) >= Date.parse(c.at) ? seen : null }
    : { on: false }
const settingsOf = (body, old = {}) => ({
  tz: cleanZone(body.tz) || old.tz || 'Europe/Helsinki',
  lang: body.lang === undefined ? old.lang || 'en' : body.lang === 'fi' ? 'fi' : 'en',
  show: Object.fromEntries(['exams', 'reviews'].map((k) => [k, typeof body.show?.[k] === 'boolean' ? body.show[k] : old.show?.[k] !== false])),
})

// GET, POST (turn on), PUT (settings) and DELETE (turn off) /api/calendar, POST /api/calendar/renew (a new link).
// env.DATA is this person's part of the bucket, env.ROOT_DATA all of it.
export async function calendarApi(path, request, env, origin, now = Date.now()) {
  const { method } = request
  const at = new Date(now).toISOString()
  const body = ['POST', 'PUT'].includes(method) ? (await request.json().catch(() => null)) || {} : {}
  const answer = async (c) => json(shown(c, await read(env.DATA, SEEN), origin))
  // the note of whose link it is comes first, so a link is never shown before it works
  const issue = async () => {
    const token = newToken()
    await env.ROOT_DATA.put(`${LIVE}${await hashOf(token)}.json`, JSON.stringify({ prefix: env.userPrefix }), asJson)
    return token
  }
  const retire = async (token, ended = true) => {
    const hash = await hashOf(token)
    if (ended) await env.ROOT_DATA.put(`${ENDED}${hash}.json`, JSON.stringify({ at }), asJson)
    await env.ROOT_DATA.delete(`${LIVE}${hash}.json`)
  }
  if (path === '/api/calendar' && method === 'GET') return answer(await read(env.DATA, CONFIG))
  if (path === '/api/calendar' && method === 'POST') {
    const token = await issue()
    // turned on twice at once: the first link stays, and this one was never shown to anybody
    const { after } = await change(env.DATA, CONFIG, (old) => (old?.token ? undefined : { token, at, ...settingsOf(body) }))
    if (after.token !== token) await retire(token, false)
    return answer(after)
  }
  if (path === '/api/calendar' && method === 'PUT') {
    const { after } = await change(env.DATA, CONFIG, (old) => (old?.token ? { ...old, ...settingsOf(body, old) } : undefined))
    return after?.token ? answer(after) : json({ error: 'The calendar is off.' }, 409)
  }
  if (path === '/api/calendar/renew' && method === 'POST') {
    const token = await issue()
    const { before, after } = await change(env.DATA, CONFIG, (old) => (old?.token ? { ...old, token, at } : undefined))
    if (after?.token !== token) {
      await retire(token, false)
      return json({ error: 'The calendar is off.' }, 409)
    }
    await retire(before.token)
    return answer(after)
  }
  if (path === '/api/calendar' && method === 'DELETE') {
    const { before } = await change(env.DATA, CONFIG, (old) => (old?.token ? {} : undefined))
    if (before?.token) await retire(before.token)
    return json({ on: false })
  }
  return json({ error: 'not found' }, 404)
}

// The exam days written by hand: GET and POST /api/exam-days, PUT and DELETE /api/exam-days/<id>. All answer { days }.
export async function examDaysApi(path, request, env, now = Date.now()) {
  const { method } = request
  const id = path.match(/^\/api\/exam-days\/([a-z0-9-]{1,40})$/)?.[1]
  const list = (x) => (Array.isArray(x?.days) ? x.days : [])
  if (path === '/api/exam-days' && method === 'GET') return json({ days: list(await read(env.DATA, DAYS)) })
  const writes = path === '/api/exam-days' ? method === 'POST' : id && ['PUT', 'DELETE'].includes(method)
  if (!writes) return json({ error: 'not found' }, 404)
  const body = method === 'DELETE' ? null : (await request.json().catch(() => null)) || {}
  if (body && !cleanDate(body.date)) return json({ error: 'Pick a day first.' }, 400)
  let error = null
  const { after } = await change(env.DATA, DAYS, (old) => {
    error = null
    const days = list(old)
    if (method === 'POST') {
      if (days.length >= MAX_DAYS) return void (error = json({ error: `There is room for ${MAX_DAYS} exam days. Remove some old ones first.` }, 409))
      return { days: [...days, cleanDay(body, `${new Date(now).toISOString().slice(0, 10)}-${crypto.randomUUID().slice(0, 8)}`)] }
    }
    if (!days.some((d) => d.id === id)) return void (error = method === 'DELETE' ? null : json({ error: 'not found' }, 404))
    return { days: method === 'DELETE' ? days.filter((d) => d.id !== id) : days.map((d) => (d.id === id ? cleanDay(body, id) : d)) }
  })
  return error || json({ days: list(after) })
}
