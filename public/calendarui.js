// The calendar connection in the app: the Calendar card on Connections, and "Exam days" on the Exams page with its
// small dialog. The link itself and what it shows: cloud/calendar.mjs. The rules for days: examdays.js.
import * as Days from './examdays.js'

const $ = (sel) => document.querySelector(sel)
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const at = (date) => new Date(date + 'T00:00:00Z')
// "Sat 16 Jan" (public/i18n.js knows this form), with the year when it is another one
const shortDay = (date) => `${WEEKDAYS[at(date).getUTCDay()].slice(0, 3)} ${at(date).getUTCDate()} ${MONTHS[at(date).getUTCMonth()]}${date.slice(0, 4) === Days.localToday().slice(0, 4) ? '' : ' ' + date.slice(0, 4)}`
const timeText = (x) => {
  const end = Days.endTime(x.time, x.minutes)
  return x.time ? x.time.replace(/^0/, '') + (end ? `–${end.replace(/^0/, '')}` : '') : ''
}
const inDays = (n) => (n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`)
const myZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Helsinki'
const touchPhone = () => matchMedia('(max-width: 760px), (pointer: coarse) and (max-height: 500px)').matches

let H = null // from app.js: { api, esc, toast, confirm, lang, timeShort, hasCalendar(), sets(), minutesOf, saveSet(id, body), redrawExams }
let cal = null // what GET /api/calendar said
let days = [] // the exam days written by hand
let daysLoaded = false
let help = '' // the calendar app whose steps are shown

export function init(deps) {
  H = deps
  $('#conn-cal').addEventListener('click', onCard)
  const dlg = $('#examday-dialog')
  $('#examday-cancel').onclick = close
  $('#examday-close').onclick = close
  $('#examday-remove').onclick = remove
  $('#examday-form').addEventListener('submit', save)
  $('#examday-form').addEventListener('input', () => ($('#examday-error').textContent = ''))
  dlg.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return
    e.stopPropagation()
    close()
  })
}

// ---------------------------------------------------------------- the Calendar card
let loading = null
const load = () => (loading ||= H.api('GET', '/api/calendar').then((c) => (cal = c)).finally(() => (loading = null)))

export async function renderCard() {
  if (!H.hasCalendar()) return drawCard()
  drawCard()
  try {
    await load()
    // the words in the calendar follow the language Desq is read in
    const lang = H.lang() === 'fi' ? 'fi' : 'en'
    if (cal.on && cal.lang !== lang) cal = await H.api('PUT', '/api/calendar', { lang })
  } catch {
    if (!cal) $('#cal-body').innerHTML = '<p class="muted">The calendar could not be loaded. Open this page again in a moment.</p>'
    return
  }
  drawCard()
}

const HELP = {
  google: 'Google Calendar opened in a new tab: press Add there. If nothing is asked, copy the link and paste it under Other calendars, From URL.',
  phone: 'Google Calendar can only be added on a computer. After that it shows in the phone app too.',
  apple: 'Your calendar app asks whether to subscribe. On a Mac, choose iCloud as the location to see it on your phone too.',
  outlook: 'The link is copied. In Outlook, press Add calendar, choose Subscribe from web, paste the link and press Import.',
}
const SLOW = 'Calendars look for changes on their own schedule, often once a day.'

function drawCard() {
  const pill = $('#cal-pill')
  const body = $('#cal-body')
  if (!H.hasCalendar()) {
    pill.className = 'pill'
    pill.textContent = 'Cloud version only'
    body.innerHTML = '<p class="muted">The calendar link is available when you sign in on www.desqlab.com.</p>'
    return
  }
  pill.classList.toggle('hidden', !cal)
  pill.className = `pill${cal?.on ? ' ok' : ''}${cal ? '' : ' hidden'}`
  pill.textContent = cal?.on ? 'On' : 'Off'
  if (!cal) return void (body.innerHTML = '')
  if (!cal.on) return void (body.innerHTML = '<button type="button" class="btn small primary" data-cal="on">Turn on the calendar</button>')
  const { esc } = H
  const webcal = cal.url.replace(/^https?:/, 'webcal:')
  const sw = (key, label, line) =>
    `<div class="cal-row"><span><b>${label}</b><small>${line}</small></span><button type="button" class="pal-switch" role="switch" aria-checked="${cal.show[key]}" aria-label="${label}" data-cal-show="${key}"><i></i></button></div>`
  const other = cal.tz !== myZone()
  body.innerHTML = `<div class="cal-add">
      <a class="btn small primary" data-cal="google" href="https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcal)}" target="_blank" rel="noopener noreferrer">Google Calendar</a>
      <a class="btn small" data-cal="apple" href="${esc(webcal)}">Apple Calendar</a>
      <button type="button" class="btn small" data-cal="outlook">Outlook</button></div>
    <p class="muted cal-note" id="cal-help" role="status">${help ? HELP[help] : touchPhone() ? HELP.phone : SLOW}</p>
    ${cal.seen ? `<p class="muted cal-note"><span>${esc(cal.seen.app)}</span> <span>last picked it up</span> <span>${esc(H.timeShort(cal.seen.at))}</span></p>` : ''}
    <h3 class="cal-h">What it shows</h3>
    ${sw('exams', 'Exam days', 'The days you set on the Exams page')}
    ${sw('reviews', 'Reviews', 'One all-day line on a day when skills come back, never marked as busy')}
    ${other ? `<p class="muted cal-note"><span>Exam times follow the clock in</span> <span translate="no">${esc(cal.tz)}</span>. <button type="button" class="btn small ghost" data-cal="zone">Use the time here</button></p>` : ''}
    <h3 class="cal-h">Your private link</h3>
    <div class="connector-url"><code translate="no">${esc(new URL(cal.url).host)}/calendar/••••••••</code><button type="button" class="btn small" data-cal="copy">Copy the link</button></div>
    <p class="muted cal-note">Anyone who has the link can see these days, but never your tasks, answers or scores.</p>
    <div class="cal-foot"><button type="button" class="btn small" data-cal="renew">Make a new link</button><button type="button" class="btn small ghost" data-cal="off">Turn off</button></div>`
}

const copyLink = async () => {
  try {
    await navigator.clipboard.writeText(cal.url)
    return true
  } catch {
    H.toast('Could not copy the link. Allow copying for this page and try again.')
    return false
  }
}
let busy = false
async function onCard(e) {
  const show = e.target.closest('[data-cal-show]')
  const act = e.target.closest('[data-cal]')?.dataset.cal
  if (!show && !act) return
  if (act === 'google' || act === 'apple') {
    // the link opens by itself; the line below says what to do there
    help = act === 'google' && touchPhone() ? 'phone' : act
    $('#cal-help').textContent = HELP[help]
    return
  }
  if (act === 'copy') return (await copyLink()) && H.toast('Link copied.')
  if (act === 'outlook') {
    if (!(await copyLink())) return
    help = 'outlook'
    $('#cal-help').textContent = HELP.outlook
    return
  }
  if (busy) return
  if (act === 'renew' && !(await H.confirm({ title: 'Make a new link?', text: 'The old link stops at once, for everyone who has it. You add the new one to your calendar app again.', no: 'No, keep this link', yes: 'Yes, make a new one' }))) return
  if (act === 'off' && !(await H.confirm({ title: 'Turn off the calendar?', text: 'The link stops at once, and the entries leave your calendar when the app next looks. Your exam days stay in Desq.', no: 'No, keep it on', yes: 'Yes, turn off' }))) return
  busy = true
  try {
    if (show) {
      const key = show.dataset.calShow
      const on = show.getAttribute('aria-checked') !== 'true'
      show.setAttribute('aria-checked', String(on)) // moves at once; the answer confirms it
      cal = await H.api('PUT', '/api/calendar', { show: { [key]: on } })
      show.setAttribute('aria-checked', String(cal.show[key]))
      return
    }
    const lang = H.lang() === 'fi' ? 'fi' : 'en'
    if (act === 'on') cal = await H.api('POST', '/api/calendar', { tz: myZone(), lang })
    if (act === 'zone') cal = await H.api('PUT', '/api/calendar', { tz: myZone() })
    if (act === 'renew') cal = await H.api('POST', '/api/calendar/renew')
    if (act === 'off') cal = await H.api('DELETE', '/api/calendar')
    help = ''
    drawCard()
    const next = { on: '[data-cal="google"]', off: '[data-cal="on"]', renew: '[data-cal="copy"]' }[act]
    if (next) $(`#cal-body ${next}`)?.focus()
    if (act === 'renew') H.toast('The new link is ready. Add it to your calendar app again.')
  } catch {
    // another tab may have turned it off meanwhile: show what is true now
    H.toast('Could not change the calendar. Try again.')
    await load().catch(() => {})
    drawCard()
  } finally {
    busy = false
  }
}

// ---------------------------------------------------------------- exam days on the Exams page
export async function loadDays() {
  try {
    const got = await H.api('GET', '/api/exam-days')
    const first = !daysLoaded
    const changed = JSON.stringify(got.days) !== JSON.stringify(days)
    days = got.days
    daysLoaded = true
    if (H.hasCalendar() && !cal) await load().catch(() => {})
    if (first || changed) H.redrawExams()
  } catch {} // the days of exam sets still show
}
const coming = (sets) => Days.allDays(sets, days, H.minutesOf).filter((x) => x.date >= Days.localToday())

// sets: the exams the page lists
export function daysHtml(sets) {
  const { esc } = H
  const list = coming(sets.filter((s) => !s.exam?.submittedAt))
  const today = Days.localToday()
  const row = (x) => {
    const line = [WEEKDAYS[at(x.date).getUTCDay()], timeText(x), x.kind === 'set' ? 'an exam in Desq' : ''].filter(Boolean).join(' · ')
    return `<li><span class="xd-d" aria-hidden="true"><b>${at(x.date).getUTCDate()}</b><span>${MONTHS[at(x.date).getUTCMonth()]}</span></span>
      <span class="xd-t"><b translate="no">${esc(x.title)}</b><span class="muted small">${line}</span></span><span class="xd-in">${inDays(Days.daysBetween(today, x.date))}</span>
      <button type="button" class="btn small ghost" data-exam-day="${esc(x.id)}" data-kind="${x.kind}">Change</button></li>`
  }
  const where = !list.length ? '' : cal?.on && cal.show.exams ? '<span class="muted small">also in your calendar</span>' : H.hasCalendar() && cal && !cal.on ? '<a class="xd-link small" href="#connections">Show them in your calendar</a>' : ''
  return `<section class="xd"><div class="sech"><h2>Exam days</h2>${where}<button type="button" class="btn small" data-exam-day="" data-kind="own">Add a day</button></div>
    ${list.length ? `<ul class="xd-list">${list.map(row).join('')}</ul>` : '<p class="note">No exam days yet. Add the day of a course exam, or pick a day for an exam below.</p>'}</section>`
}
// the button on the card of an exam that is not taken yet
export function dayButton(set) {
  const day = Days.cleanDate(set.examDay)
  return `<button type="button" class="btn ghost small" data-exam-day="${H.esc(set.id)}" data-kind="set">${day ? [shortDay(day), timeText({ time: set.examTime })].filter(Boolean).join(' · ') : 'Pick a day'}</button>`
}

// ---------------------------------------------------------------- the dialog
let open = null // { kind, id, back }
export function openDay(btn) {
  const { kind } = btn.dataset
  const id = btn.dataset.examDay
  const set = kind === 'set' ? H.sets().find((s) => s.id === id) : null
  const own = kind === 'own' && id ? days.find((d) => d.id === id) : null
  if (id && !set && !own) return
  open = { kind, id, back: btn }
  const has = Boolean(own || set?.examDay)
  $('#examday-title').textContent = set ? 'When do you sit it?' : own ? 'Change the exam day' : 'Add an exam day'
  $('#examday-set').classList.toggle('hidden', !set)
  $('#examday-set').textContent = set?.title || ''
  $('#examday-name-row').classList.toggle('hidden', Boolean(set))
  $('#examday-name').required = !set
  $('#examday-name').value = own?.title || ''
  $('#examday-date').value = set?.examDay || own?.date || ''
  $('#examday-time').value = set?.examTime || own?.time || ''
  $('#examday-end-row').classList.toggle('hidden', Boolean(set)) // an exam set has its own time limit
  $('#examday-end').value = own?.end || ''
  $('#examday-remove').classList.toggle('hidden', !has)
  $('#examday-error').textContent = ''
  $('#examday-dialog').classList.remove('hidden')
  $(set || own ? '#examday-date' : '#examday-name').focus()
}
function close() {
  if (!open) return
  const { kind, id, back } = open
  open = null
  $('#examday-dialog').classList.add('hidden')
  // the page may have been drawn again: the same button is found anew
  const same = back.isConnected ? back : [...document.querySelectorAll('#exams-body [data-exam-day]')].find((b) => b.dataset.examDay === id && b.dataset.kind === kind) || $('#exams-body [data-exam-day=""]')
  same?.focus()
}
async function store(run) {
  const btns = $('#examday-dialog').querySelectorAll('button')
  btns.forEach((b) => (b.disabled = true))
  $('#examday-error').textContent = ''
  try {
    await run()
    H.redrawExams()
    btns.forEach((b) => (b.disabled = false))
    close()
  } catch (e) {
    $('#examday-error').textContent = e.status === 400 || e.status === 409 ? e.message : 'Could not save the day. Try again.'
  } finally {
    btns.forEach((b) => (b.disabled = false))
  }
}
function save(e) {
  e.preventDefault()
  if (!open) return
  const { kind, id } = open
  const v = (k) => $(`#examday-${k}`).value
  if (kind === 'own' && v('end') && !(v('time') && v('end') > v('time'))) return void ($('#examday-error').textContent = 'The end has to be after the start.')
  store(async () => {
    if (kind === 'set') return H.saveSet(id, { examDay: v('date'), examTime: v('time') })
    const body = { title: v('name'), date: v('date'), time: v('time'), end: v('end') }
    days = (await H.api(id ? 'PUT' : 'POST', '/api/exam-days' + (id ? '/' + id : ''), body)).days
  })
}
function remove() {
  if (!open) return
  const { kind, id } = open
  store(async () => {
    if (kind === 'set') return H.saveSet(id, { examDay: '', examTime: '' })
    days = (await H.api('DELETE', '/api/exam-days/' + id)).days
  })
}
