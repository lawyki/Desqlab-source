// The sign-in card and the few steps that make a notebook. One step is needed (who you are, and Create my notebook,
// which accepts the Terms); the rest can wait and is always in Connections and Settings.
//   student: your notebook, your calendar and files, the AI you use, and your own AI in Desq (Ada or Alan)
//   teacher: your notebook, what Desq does with LaTeX, where to start (Assembly is a teacher's home)
// The app lends what the steps do (init); the server's side is cloud/account.mjs, the choices are profile.js.
// The card is a step card like a lobby's introduction (.lx in craft.css, account.css). It is no <dialog>: the person
// check's own window (human.js) has to open above it. What lies under it is inert instead.
import { t, uiLang } from './i18n.js'
import * as Lit from './lit.js'
import { clean, saved, MATHS, TERMS_VERSION } from './profile.js'
import { goLabel, sayNow, stageHtml } from './tutor-own.js'

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('dq-still')

const ic = (d) => `<svg class="ic" viewBox="0 0 16 16" aria-hidden="true">${d}</svg>`
const DONE = ic('<path d="m3.500 8.500 3 3 6-7"/>')
const TILE = {
  Claude: `<span class="tile claude-mark" aria-hidden="true">${ic('<path d="m3.7 4.6 3.4 3.4-3.4 3.4M8.6 11.4h3.7"/>')}</span>`,
  ChatGPT: `<span class="tile a-none" aria-hidden="true">${ic('<path d="M2.5 3.5h11v7.5H7l-3 2.5V11H2.5z"/>')}</span>`,
  calendar: `<span class="tile cal-mark" aria-hidden="true">${ic('<path d="M2.6 6.4h10.8M5.3 1.9v2.4M10.7 1.9v2.4"/><rect x="2.6" y="3.2" width="10.8" height="10.2" rx="2.2"/><path d="M10 10.3h.01" stroke-width="2.6"/>')}</span>`,
}
// the picture on the band of each step
const big = (d) => `<svg viewBox="0 0 48 48" aria-hidden="true">${d}</svg>`
const PIC = {
  signin: '<svg class="logo-g" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M8.2 6.4C9.3 4.6 10.9 3.7 12.6 3.7c2.7 0 4.4 2.5 4.4 6.6v4.9"/><circle cx="12.1" cy="15.2" r="4.9"/></svg>',
  who: big('<path d="M11 8h22a4 4 0 0 1 4 4v24a4 4 0 0 1-4 4H11z"/><path d="M17 8v32"/><path d="M23 17h8M23 24h8"/>'),
  ai: big('<path d="M20 24h8"/><path d="M18 14h-4a8 8 0 0 0-8 8v4a8 8 0 0 0 8 8h4"/><path d="M30 14h4a8 8 0 0 1 8 8v4a8 8 0 0 1-8 8h-4"/>'),
  days: big('<path d="M8 13h32v26H8z"/><path d="M8 21h32"/><path d="M16 8v8M32 8v8"/><path d="m18 30 4.500 4.500 8-8"/>'),
  latex: big('<path d="M12 6h17l8 8v28H12z"/><path d="M29 6v8h8"/><path d="M18 22h13M18 28h13M18 34h8"/>'),
  start: big('<path d="M24 6v36"/><path d="M10 11h25l5 5-5 5H10z"/><path d="M38 26H14l-4 4 4 4h24z"/>'),
}
// Assembly's yellow over the same shapes
const YELLOW = '--g: linear-gradient(118deg, #f3ae0c 0%, #f8bd22 36%, #fbc634 64%, #f2a900 100%); --wash: linear-gradient(270deg, rgb(255 226 120 / 0.55) 0%, rgb(255 236 160 / 0.3) 26%, transparent 62%); --s1: linear-gradient(150deg, rgb(255 233 140 / 0.85), rgb(255 214 74 / 0.6)); --s2: linear-gradient(160deg, rgb(255 246 200 / 0.6), rgb(255 226 120 / 0.4)); --s3: rgb(170 100 0 / 0.16); --s4: linear-gradient(140deg, rgb(255 240 170 / 0.4), rgb(255 240 170 / 0))'

let H = null // from app.js: see init in bindShell
export const init = (deps) => (H = deps)

let el = null
let s = null
let back = null // what had the focus before
let shut = [] // what was made inert
let turn = 0 // a step left behind: what still comes for it is dropped
const $ = (sel) => el.querySelector(sel)
export const isOpen = () => Boolean(el)

const teacher = () => s.profile.role === 'teacher'
const steps = () => ['signin', 'who', ...(teacher() ? ['latex', 'start'] : ['days', ...(H.hasConnector() ? ['ai'] : []), ...(H.hasTutor() ? ['own'] : [])])]
const nth = () => steps().indexOf(s.step)

// ---------------------------------------------------------------- the steps
// "… the [terms] …" with a link in each place (translated whole, so a language may order them its own way)
const linked = (text, links) => Object.entries(links).reduce((out, [at, [href, label]]) => out.replace(`[${at}]`, `<a href="${href}" target="_blank" rel="noopener">${esc(t(label))}</a>`), esc(t(text)))
const fi = () => s.profile.school === 'fi'
const has = (x) => s.profile.subjects.includes(x)

const landClass = () => {
  const { maths } = s.profile
  return ['land', !fi() && 'off', !has('math') && 'nomath', !has('physics') && 'nophys', maths.includes('short') && 'short', !maths.includes('long') && 'nolong'].filter(Boolean).join(' ')
}
const syllabusHtml = () =>
  [['long', 'Long'], ['short', 'Short']]
    .map(([v, label]) => `<label><input type="${teacher() ? 'checkbox' : 'radio'}" name="syl" value="${v}" ${s.profile.maths.includes(v) ? 'checked' : ''} ${fi() && has('math') ? '' : 'disabled'}><span><u>${t(label)}</u>${v === 'short' ? `<em>${t('In the making')}</em>` : ''}</span></label>`)
    .join('')
const shortNote = () => t(s.profile.maths.includes('long') ? 'Short maths is in the making. Until it is ready you see the long maths names.' : 'We are building short maths. Until it is ready, maths lobbies show no course names.')
const schoolLabel = () => t(teacher() ? 'I teach at a Finnish high school' : 'I go to a Finnish high school')

const TEX = ['\\section*{TITLE}', '$x^2+6x+5=0$', '$\\iff (x+3)^2=4$', '$\\iff x=-1 \\lor x=-5$']
const VIEW = {
  signin: () => ({
    h: 'Your notebook, on every device',
    body: `<p class="lx-t">${esc(t(s.message || 'Sign in with an account you already have. There is no new password to make or to lose.'))}</p>
      <div id="signin-button" class="signin-button"></div>
      <div id="signin-ms" class="signin-ms${H.config().microsoft ? '' : ' hidden'}"><button type="button" class="ms-btn" id="signin-microsoft"><svg class="ms-logo" viewBox="0 0 21 21" width="18" height="18" aria-hidden="true"><path fill="#f25022" d="M1 1h9v9H1z"/><path fill="#7fba00" d="M11 1h9v9h-9z"/><path fill="#00a4ef" d="M1 11h9v9H1z"/><path fill="#ffb900" d="M11 11h9v9h-9z"/></svg><span>${t('Sign in with Microsoft')}</span></button></div>
      <p class="fine">${t(H.config().microsoft ? 'Been here before? Use the same button as last time.' : 'Been here before? The same account opens your notebook.')}</p>`,
    skip: 'Keep working without an account',
  }),
  who: () => {
    const { name, address } = H.who()
    const n = s.pages
    return {
      h: 'Create your notebook',
      body: `<div class="two role" data-role="${s.profile.role}" role="radiogroup" aria-label="${t('Who are you?')}">${[['student', 'I’m a student'], ['teacher', 'I’m a teacher']].map(([v, label]) => `<label><input type="radio" name="role" value="${v}" ${s.profile.role === v ? 'checked' : ''}><span>${t(label)}</span></label>`).join('')}</div>
      <div class="who"><span class="av" aria-hidden="true">${esc((name || address || 'D').charAt(0).toUpperCase())}</span><div translate="no">${name ? `<b>${esc(name)}</b>` : ''}<span>${esc(address)}</span></div>${s.made ? '' : `<button type="button" class="lnk" data-do="other">${t('Not you?')}</button>`}</div>
      <div class="${landClass()}"><label><span><b id="ac-school">${schoolLabel()}</b><small><i class="on-yes">${t('Course names follow your syllabus.')}</i><i class="on-no">${t('No Finnish course names. The maths is the same.')}</i></small></span><input type="checkbox" role="switch" class="sw" name="school" ${fi() ? 'checked' : ''}></label>
        <div class="syl"><div class="subs"><div class="sub"><label class="tk"><input type="checkbox" name="math" ${has('math') ? 'checked' : ''} ${fi() ? '' : 'disabled'}><b>${t('Maths')}</b></label><div class="two" id="syl" role="group" aria-label="${t('Maths syllabus')}">${syllabusHtml()}</div></div>
        <div class="sub"><label class="tk"><input type="checkbox" name="physics" ${has('physics') ? 'checked' : ''} ${fi() ? '' : 'disabled'}><b>${t('Physics')}</b></label></div>
        <p class="mk-note" role="status"><span id="ac-short">${shortNote()}</span></p></div></div>
        <ul class="ex" aria-hidden="true">${[['MAA02', 'Algebra I'], ['MAA06', 'Calculus I'], ['FY4', 'Mechanics']].map(([c, label], k) => `<li style="--k: ${k}"><em>${c}</em><b>${t(label)}</b></li>`).join('')}</ul></div>
      ${n && !s.made ? `<label class="bring tk"><input type="checkbox" name="bring" ${s.bring ? 'checked' : ''}><span>${n === 1 ? t('Bring the page I wrote in this browser') : t(`Bring the ${n} pages I wrote in this browser`)}</span></label>` : ''}
      ${s.made ? '' : `<p class="fine">${linked('By creating the notebook you accept the [terms]. The [privacy] tells what Desq keeps.', { terms: ['terms.html', 'Terms of use'], privacy: ['privacy.html', 'Privacy page'] })}</p>`}`,
      next: s.made ? 'Next' : 'Create my notebook',
    }
  },
  ai: () => {
    const other = s.ai === 'Claude' ? 'ChatGPT' : 'Claude'
    const on = s.ai && s.apps[s.ai]
    const place = s.ai === 'Claude' ? 'In Claude: Connectors, Add, Add custom connector' : 'In ChatGPT: Plugins, Add, Add custom MCP server'
    return {
      h: 'Which AI do you use?',
      body: `<p class="lx-t">${t('It can read your notebook and add tasks to it. It never changes your answers or scores.')}</p>
      <div class="ai${s.ai ? ' picked' : ''}">${['Claude', 'ChatGPT'].map((n) => `<button type="button" data-ai="${n}" class="${s.ai === n ? 'on' : ''}">${TILE[n]}<span translate="no">${n}</span><span class="st${on ? ' ok' : ''}">${on ? DONE + t('Connected') : ''}</span></button>`).join('')}</div>
      ${s.ai && !on ? `<div class="how"><ol>
        <li class="${s.copied ? 'ok' : ''}"><code translate="no">${esc(s.address.replace(/^https?:\/\//, ''))}</code><button type="button" class="btn small" data-do="copy">${t(s.copied ? 'Copied' : 'Copy')}</button></li>
        <li><span>${t(place)}</span><a class="btn small" href="${s.ai === 'Claude' ? 'https://claude.ai/customize/connectors' : 'https://chatgpt.com/'}" target="_blank" rel="noopener">${t(`Open ${s.ai}`)}</a></li>
        <li><span>${t('Paste the address, then press Allow on Desq’s page')}</span></li></ol></div>` : ''}
      ${s.ai ? `<p class="fine">${t(`Use ${other} too? Add it any time in Connections.`)}${on ? '' : ` <button type="button" class="lnk" data-do="unpick">${t('Choose again')}</button>`}</p>` : ''}`,
      next: on ? 'Next' : s.ai ? 'Finish this later' : 'Neither, or later',
      quiet: !on,
    }
  },
  days: () => {
    const c = s.calendar
    const drive = H.driveState()
    const webcal = c?.url?.replace(/^https?:/, 'webcal:') || ''
    return {
      h: 'Your calendar and files',
      body: `<p class="lx-t">${t('Both can wait. They are always in Connections.')}</p><div class="con">
      <div>${TILE.calendar}<span><b>${t('Calendar')}</b><small>${t('Exam days and reviews in your own calendar')}</small></span>${s.added ? `<span class="st">${DONE}${t('Added')}</span>` : c?.on ? '<span></span>' : `<button type="button" class="btn small" data-do="calendar">${t('Add')}</button>`}
        ${c?.on && !s.added ? `<span class="pick"><a class="btn small" data-cal="google" translate="no" href="https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcal)}" target="_blank" rel="noopener noreferrer">Google</a><a class="btn small" data-cal="apple" translate="no" href="${esc(webcal)}">Apple</a><button type="button" class="btn small" data-cal="outlook" translate="no">Outlook</button></span>` : ''}
        ${s.added === 'outlook' ? `<small class="pick">${t('The link is copied. In Outlook, press Add calendar, choose Subscribe from web, paste the link and press Import.')}</small>` : ''}</div>
      <div><img src="google-drive-logo.png" alt=""><span><b translate="no">Google Drive</b><small>${t('A copy of every task as a file you own')}</small></span>${drive.on ? `<span class="st">${DONE}${t('Connected')}</span>` : `<button type="button" class="btn small" data-do="drive" ${s.busy ? 'disabled' : ''}>${t('Connect')}</button>`}</div></div>`,
      next: steps().at(-1) === 'days' ? 'Open my notebook' : 'Next',
    }
  },
  own: () => ({
    h: 'Choose your AI',
    body: `<p class="lx-t">${t('Both are good at maths and physics.')}</p>${stageHtml('own-ai', s.own)}`,
    next: goLabel(s.own),
    skip: 'Go straight to my notebook',
  }),
  latex: () => ({
    h: 'From LaTeX to a finished page',
    body: `<p class="lx-t">${t('Paste what Copilot, ChatGPT or Claude wrote. Desq lays it out and makes the PDF, with no trip to Overleaf.')}</p>
      <div class="two demo" data-demo="${s.demo}" role="radiogroup" aria-label="${t('Example')}">${[['page', 'Page', ''], ['slides', 'Slides', '']].map(([v, label, note]) => `<label><input type="radio" name="demo" value="${v}" ${s.demo === v ? 'checked' : ''}><span>${t(label)}${note ? `<em>${t(note)}</em>` : ''}</span></label>`).join('')}</div>
      <div class="tx ${s.demo}" aria-hidden="true"><pre>${TEX.map((l, k) => `<i style="--k: ${k}">${l.replace('TITLE', t('Completing the square'))}</i>`).join('')}</pre>
      <div class="pg"><b style="--k: 0">${t('Completing the square')}</b><p style="--k: 1"><i>x</i><sup>2</sup> + 6<i>x</i> + 5 = 0</p><p style="--k: 2">⇔ (<i>x</i> + 3)<sup>2</sup> = 4</p><p style="--k: 3">⇔ <i>x</i> = −1 ∨ <i>x</i> = −5</p></div></div>`,
    next: 'Next',
  }),
  start: () => ({
    h: 'Where do you want to start?',
    body: `<div class="st3" role="radiogroup" aria-labelledby="lx-h">${[
      ['material', 'Make material', 'Opens Assembly, your home in Desq. Paste LaTeX or start a blank document.'],
      ['sample', 'See it as a student', 'A sample notebook with answers, gradings and the tutor. Try anything, it is only a sample.'],
      ['slides', 'Make slides', 'Paste the LaTeX and show it to the class. You see every slide at once.'],
    ].map(([v, label, more]) => `<label class="${v}"><input type="radio" name="start" value="${v}" ${s.start === v ? 'checked' : ''}><span><b>${t(label)}</b><small>${t(more)}</small></span></label>`).join('')}</div>
      <p class="fine">${t('Your AI, calendar and Drive are in Connections when you want them.')}</p>`,
    next: 'Open Desq',
  }),
}

// ---------------------------------------------------------------- the card
function build() {
  const tone = Lit.toneOf('algebra-1', { space: 'math' })
  el = document.createElement('div')
  el.className = 'lx ac'
  el.id = 'signin-dialog'
  el.setAttribute('open', '')
  el.setAttribute('role', 'dialog')
  el.setAttribute('aria-modal', 'true')
  el.setAttribute('aria-labelledby', 'lx-h')
  el.innerHTML = `<div class="lx-card" tabindex="-1">
    <div class="lx-top aband ${Lit.litCls(tone)} a-algebra" style="${Lit.styleOf(tone)}">${Lit.artHtml(tone)}<span class="dots" aria-hidden="true"></span><span class="lx-tile" aria-hidden="true"></span></div>
    <button type="button" class="ac-back" data-do="back"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5"/></svg></button>
    <div class="lx-in"><div class="lx-say"></div><p class="ac-err" role="alert"></p><div class="lx-dots" aria-hidden="true"></div><button type="button" class="btn primary lx-next"></button><button type="button" class="lx-skip" data-do="out"></button></div></div>`
  const art = $('.lit-art')
  const yellow = art.cloneNode(true)
  yellow.classList.add('yel')
  yellow.style.cssText = YELLOW
  art.after(yellow)
  back = document.activeElement
  shut = [...document.body.children].filter((x) => !x.inert && !['SCRIPT', 'STYLE'].includes(x.tagName))
  for (const x of shut) x.inert = true
  document.body.append(el)
  el.addEventListener('click', onClick)
  el.addEventListener('change', onChange)
  el.addEventListener('keydown', (e) => {
    e.stopPropagation() // the app's own shortcuts wait
    if (e.key === 'Escape') goBack()
    else if (e.key === 'Enter' && ['INPUT', 'H2'].includes(e.target.tagName)) $('.lx-next').click()
  })
  document.addEventListener('visibilitychange', look)
  window.addEventListener('focus', look)
}
const say = (text = '') => ($('.ac-err').textContent = text ? t(text) : '')

// step: a new step's words come in and its icon is drawn; without it the same step is drawn again where it stands
function draw({ step = false } = {}) {
  const v = VIEW[s.step]()
  const box = $('.lx-in')
  const from = box.offsetHeight
  const words = $('.lx-say')
  const k = nth()
  const n = steps().length - 1
  const at = step ? null : document.activeElement?.closest('[data-do], [data-ai], [data-cal]')?.dataset
  words.innerHTML = `${k ? `<p class="lx-n eyebrow">${t(`${k} of ${n}`)}</p>` : ''}<h2 id="lx-h" tabindex="-1">${t(v.h)}</h2><div class="lx-mid">${v.body}</div>`
  if (!step) for (const x of words.children) x.style.animation = 'none'
  $('.ac-back').setAttribute('aria-label', t(k ? 'Back' : 'Back to the page'))
  $('.lx-dots').innerHTML = Array.from({ length: n }, (_, i) => `<i class="${i === k - 1 ? 'on' : ''}"></i>`).join('')
  $('.lx-dots').hidden = !k
  const next = $('.lx-next')
  next.hidden = !v.next
  next.classList.toggle('primary', !v.quiet)
  next.disabled = s.step === 'own' && !s.own
  wearOwn()
  next.innerHTML = `<span>${t(v.next || '')}</span>${v.quiet ? '' : '<span aria-hidden="true">→</span>'}`
  $('.lx-skip').hidden = !v.skip
  $('.lx-skip').textContent = v.skip ? t(v.skip) : ''
  el.classList.toggle('teach', teacher() && k > 0)
  if (s.step === 'signin') {
    H.googleButton($('#signin-button'))
    $('#signin-microsoft').onclick = H.microsoft
  }
  if (step) {
    el.scrollTop = 0
    const tile = $('.lx-tile')
    tile.innerHTML = PIC[s.step] || ''
    for (const x of tile.querySelectorAll('path, circle')) {
      x.setAttribute('pathLength', '1')
      x.classList.add('lx-draw')
    }
    el.style.setProperty('--lx-i', k)
  } else if (at) {
    const same = [...el.querySelectorAll('[data-do], [data-ai], [data-cal]')].find((x) => x.dataset.do === at.do && x.dataset.ai === at.ai && x.dataset.cal === at.cal)
    ;(same || $('#lx-h')).focus({ preventScroll: true })
  }
  const to = box.offsetHeight
  if (from && to !== from && !still()) box.animate([{ height: from + 'px' }, { height: to + 'px' }], { duration: 480, easing: 'cubic-bezier(.16, 1, .3, 1)' })
}
// the step of one's own AI is dark, in the colour of the one that is chosen
function wearOwn() {
  const on = s.step === 'own'
  el.classList.toggle('dusk', on)
  for (const k of ['ada', 'alan']) el.classList.toggle(k, on && s.own === k)
}
function go(step) {
  const dir = steps().indexOf(step) < nth() ? -1 : 1
  s.step = step
  turn++
  say()
  el.style.setProperty('--lx-dir', dir)
  el.classList.add('lx-leave')
  const mine = turn
  setTimeout(() => {
    if (!el || mine !== turn) return
    el.classList.remove('lx-leave')
    draw({ step: true })
    $('#lx-h').focus({ preventScroll: true })
    if (step === 'ai') loadApps()
    if (step === 'days') loadCalendar()
  }, 140)
}

// message: why the sign-in is asked for now. step 'who': signed in, and the notebook is still to be made.
export async function open({ step = 'signin', message = '' } = {}) {
  if (el) {
    if (message && s.step === 'signin') (s.message = message), draw()
    else if (step !== s.step && step === 'who') go('who')
    return
  }
  s = { step, message, profile: saved(), made: false, pages: 0, bring: true, demo: 'page', start: 'material', ai: '', own: '', copied: false, address: '', apps: {}, calendar: null, added: '', busy: false }
  s.pages = await H.pagesHere().catch(() => 0)
  build()
  draw({ step: true })
  $('.lx-card').focus({ preventScroll: true })
}
function close() {
  if (!el) return
  const gone = el
  el = null
  turn++
  document.removeEventListener('visibilitychange', look)
  window.removeEventListener('focus', look)
  for (const x of shut) x.inert = false
  gone.inert = true
  gone.classList.add('lx-away-now')
  setTimeout(() => gone.remove(), still() ? 0 : 560)
  if (back?.isConnected) back.focus?.({ preventScroll: true })
  back = null
}
function leave() {
  close()
  H.left() // signed in, but no notebook made: signed out again
}
const goBack = () => (nth() > 0 ? go(steps()[nth() - 1]) : leave())

// ---------------------------------------------------------------- what is pressed
function schoolRow() {
  $('.land').className = landClass()
  if (s.profile.maths.includes('short')) $('#ac-short').textContent = shortNote()
  for (const x of el.querySelectorAll('[name=syl]')) x.disabled = !(fi() && has('math'))
  for (const x of el.querySelectorAll('.land .tk input')) x.disabled = !fi()
}
function onChange(e) {
  const { name, value, checked } = e.target
  const p = s.profile
  if (name === 'school') p.school = checked ? 'fi' : 'none'
  else if (name === 'math' || name === 'physics') p.subjects = ['math', 'physics'].filter((x) => (x === name ? checked : p.subjects.includes(x)))
  else if (name === 'syl') {
    if (!teacher()) p.maths = [value]
    else p.maths = MATHS.filter((x) => (x === value ? checked : p.maths.includes(x)))
    if (!p.maths.length) {
      // one always stays
      p.maths = [value === 'long' ? 'short' : 'long']
      $(`[name=syl][value=${p.maths[0]}]`).checked = true
    }
  } else if (name === 'role') {
    s.profile = clean({ ...p, role: value }) // a student has one maths syllabus
    $('#syl').innerHTML = syllabusHtml()
    el.classList.toggle('teach', teacher())
    el.classList.remove('hop')
    void el.offsetWidth
    el.classList.add('hop')
    e.target.closest('.two').dataset.role = value
    const label = $('#ac-school')
    label.textContent = schoolLabel()
    if (!still()) label.animate([{ opacity: 0 }, { opacity: 1 }], 260)
    const n = steps().length - 1
    $('.lx-n').textContent = t(`1 of ${n}`)
    $('.lx-dots').innerHTML = Array.from({ length: n }, (_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')
  } else if (name === 'bring') return void (s.bring = checked)
  else if (name === 'demo') {
    s.demo = value
    e.target.closest('.two').dataset.demo = value
    $('.tx').className = 'tx ' + value
    return
  } else if (name === 'start') return void (s.start = value)
  else if (name === 'own-ai') {
    s.own = value
    wearOwn()
    sayNow(el, value, still())
    const b = $('.lx-next')
    b.disabled = false
    b.firstElementChild.textContent = goLabel(value)
    return
  }
  schoolRow()
}

async function onClick(e) {
  if (e.target === el) return s.step === 'signin' ? leave() : undefined
  const b = e.target.closest('button, a')
  if (!b || el.classList.contains('lx-leave')) return
  const what = b.dataset.do
  if (what === 'back') return goBack()
  if (what === 'out') return s.step === 'own' ? finish() : leave()
  if (what === 'other') return H.otherAccount()
  if (b.classList.contains('lx-next')) return next(b)
  if (b.dataset.ai && !s.ai) {
    s.ai = b.dataset.ai
    // the other one folds away first
    $('.ai').classList.add('picked')
    b.classList.add('on')
    const mine = turn
    return setTimeout(() => el && mine === turn && draw(), still() ? 0 : 420)
  }
  if (what === 'unpick') {
    s.ai = ''
    s.copied = false
    return draw()
  }
  if (what === 'copy') {
    s.copied = await H.copy(s.address)
    if (!s.copied) say('Could not copy. Select the address and copy it yourself.')
    return draw()
  }
  if (what === 'calendar') {
    return during(b, async () => {
      s.calendar = await H.api('POST', '/api/calendar', { tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Helsinki', lang: uiLang() === 'fi' ? 'fi' : 'en' })
    }, 'Could not turn on the calendar. Try again, or later in Connections.')
  }
  if (b.dataset.cal) {
    if (b.dataset.cal === 'outlook' && !(await H.copy(s.calendar.url))) return say('Could not copy the link. Allow copying for this page and try again.')
    s.added = b.dataset.cal
    return setTimeout(() => el && s.step === 'days' && draw(), 60) // after the link has opened
  }
  if (what === 'drive') {
    return during(b, async () => {
      const problem = await H.connectDrive()
      if (problem) throw new Error(problem)
    }, 'Google Drive was not connected. Try again, or later in Connections.')
  }
}
// something that takes a moment, on the step it was pressed on
async function during(btn, work, problem) {
  const mine = turn
  btn.disabled = s.busy = true
  say()
  let failed = false
  try {
    await work()
  } catch (e) {
    console.error('account', e)
    failed = true
  }
  s.busy = false
  if (!el || mine !== turn) return
  if (failed) say(problem)
  draw()
}

async function next(btn) {
  if (btn.getAttribute('aria-busy') === 'true') return
  const list = steps()
  if (s.step === 'who') {
    const mine = turn
    btn.setAttribute('aria-busy', 'true')
    say()
    try {
      if (s.made) await H.change(s.profile)
      else {
        await H.create({ ...s.profile, terms: TERMS_VERSION }, { bring: s.pages > 0 && s.bring })
        s.made = true
      }
    } catch (e) {
      if (el && mine === turn && !e.cancelled) say(e.status && e.status < 500 ? e.message : 'Could not create the notebook. Check the connection and try again.')
      return
    } finally {
      btn.removeAttribute('aria-busy')
    }
    if (!el || mine !== turn) return
  }
  const to = list[nth() + 1]
  if (to) return go(to)
  finish(s.step === 'own' ? s.own : '')
}
// own: the AI they chose, or '' for Desq AI
function finish(own = '') {
  const { profile, start } = s
  const from = own ? $('.own-stage :checked + .own-face')?.getBoundingClientRect() : null
  close()
  H.finished({ profile, start: profile.role === 'teacher' ? start : '', own, from })
}

// ---------------------------------------------------------------- connected meanwhile
async function loadApps() {
  const c = await H.connector().catch(() => null)
  if (!el || !c?.open) return
  const before = JSON.stringify([s.address, s.apps])
  s.address = c.url
  s.apps = { Claude: c.connections.some((x) => !x.chatgpt), ChatGPT: c.connections.some((x) => x.chatgpt) }
  if (s.step === 'ai' && JSON.stringify([s.address, s.apps]) !== before) draw()
}
async function loadCalendar() {
  if (s.calendar) return
  const c = await H.api('GET', '/api/calendar').catch(() => null)
  if (!el || !c?.on) return
  s.calendar = c
  if (s.step === 'days') draw()
}
// the person comes back from Claude's or ChatGPT's page: is it connected now?
const look = () => {
  if (el && s.step === 'ai' && s.ai && !s.apps[s.ai] && !document.hidden) loadApps()
}
