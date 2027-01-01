// Desq AI, the tutor in the bottom right corner: the mark, the line (pointed at, it runs out a tape to write on) and the
// chat at the side. A reply is a few cards (tutor-parts.js); what it may say is decided on the server (server/tutor.mjs).
// Ada or Alan can take its place (tutor-own.js). The conversations live in this browser only (tutor-history.js).
// Everything written by a person or the model goes in through textContent, KaTeX or esc().
import { trimTex } from './display.js'
import { cleanParts, FULL_GRADING } from './tutor-parts.js'
import { COURSES, courseOf } from './courses.js'
import * as C from './cplx.js'
import { grouped, historyIn, placeOf } from './tutor-history.js'
import { createMagnet, createShape, createTape } from './magnet.js'
import { attachPlane, fitCanvas, phaseRows, phaseOverlay, screenColours } from './vizui.js'
import { drawRoots } from './tutor-roots.js'
import { bars, pieces } from './tutor-area.js'
import { drawSolid } from './tutor-solid.js'
import { startTour, TOURS } from './tutor-tour.js'
import { createOwn, flyFace } from './tutor-own.js'
import { cheer, faceHtml, react } from './faces.js'
import { RECAP, saysCourse } from './own-ai.js'
import { createScribe, listen } from './dictate.js'
import { createWing, HOME, POD, WING, wingHtml, WRITE } from './tutor-wing.js'
import { closeButton, createPod, field, goAndRead, podHtml, TOOLS } from './tutor-pod.js'
import { t } from './i18n.js'

const CHAT_KEY = 'desq-tutor-chat' // the conversation open in this tab (sessionStorage)
const BIG = 'desq-tutor-big'
const PLACE = 'desq-tutor-at'
const MAX_KEPT = 40
const BETWEEN = 14 // px between two chats
const CLOSE = 60 // on a phone, where there are no wings
const APART = 156 // px between two marks away from the corner: neither wing reaches the other
const CORNER = { x: 0, y: 0 }
export const MESSAGE_MAX = 16000 // characters in one message: ten minutes of talk. The server cuts there (server/tutor.mjs)
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const svg = (d) => `<svg class="ic" viewBox="0 0 16 16" aria-hidden="true">${d}</svg>`
const I = {
  send: svg('<path d="M8 13V3.5M4 7.2 8 3.2l4 4"/>'), stop: svg('<rect x="5" y="5" width="6" height="6" rx="1" fill="currentColor"/>'), close: svg('<path d="m4 4 8 8M12 4l-8 8"/>'),
  mic: svg('<rect x="5.9" y="1.8" width="4.2" height="7.6" rx="2.1"/><path d="M3.4 7.6a4.6 4.6 0 0 0 9.2 0M8 12.2v2"/>'),
  past: svg('<path d="M3.2 5.6A5.4 5.4 0 1 1 2.6 8.4M3 2.8v2.9h2.9M8 5v3.2l2.2 1.4"/>'), pen: svg('<path d="M8 3.2v9.6M3.2 8h9.6"/>'),
  size: svg('<path d="M9.4 3h3.6v3.6M13 3 9 7M6.6 13H3V9.4M3 13l4-4"/><path d="M13 6.6H9.4V3M9.4 6.6l3.6-3.6M3 9.4h3.6V13M6.6 9.4 3 13"/>'), hint: svg('<path d="M6 12.5h4M6.6 14.3h2.8M5.6 10.4C4.4 9.5 3.8 8.3 3.8 7a4.2 4.2 0 0 1 8.4 0c0 1.3-.6 2.5-1.8 3.4-.3.2-.4.5-.4.9v1.2H6v-1.2c0-.4-.1-.7-.4-.9z"/>'),
  spot: svg('<path d="M3 8h8.6M8 4.4 11.6 8 8 11.6"/>'),
  look: svg('<circle cx="7" cy="7" r="4"/><path d="m10 10 3.5 3.5"/>'), good: svg('<path d="m3.5 8.5 3 3 6-7"/>'), go: svg('<path d="M3.5 8h9M8.8 4.3 12.5 8l-3.7 3.7"/>'),
  sheet: svg('<path d="M3.5 2.5h9v11h-9zM6 5.5h4M6 8h4M6 10.5h2.5"/>'), setting: svg('<path d="M2.5 5h7M12.5 5h1M2.5 11h1M6.5 11h7"/><circle cx="11" cy="5" r="1.5"/><circle cx="5" cy="11" r="1.5"/>'),
  tour: svg('<path d="M2.5 13.2 6.4 9.4M9.2 2.6l1 2.7 2.7 1-2.7 1-1 2.7-1-2.7-2.7-1 2.7-1z"/>'), put: svg('<path d="M8 2.5v7M5 6.8l3 3 3-3M3 13h10"/>'), plan: svg('<path d="M7 4h6.5M7 8h6.5M7 12h4"/><path d="m2.3 4 .9.9 1.6-1.8"/><circle cx="3.4" cy="8" r=".9"/><circle cx="3.4" cy="12" r=".9"/>'),
}
// the mark: seven dots, six round one. Idle they rest; thinking, they circle; checking, they close in on the middle
const MARK = `<svg class="tu-mark" viewBox="0 0 24 24" aria-hidden="true"><circle class="tu-mid" cx="12" cy="12" r="2.7"/><g class="tu-ring">${[0, 1, 2, 3, 4, 5].map((i) => `<circle style="--i:${i}" cx="${(12 + 7 * Math.sin((i * Math.PI) / 3)).toFixed(2)}" cy="${(12 - 7 * Math.cos((i * Math.PI) / 3)).toFixed(2)}" r="1.85"/>`).join('')}</g></svg>`

// the body of the button, drawn as a path so that it can bend (public/magnet.js); the second one is the light on its edge
const SKIN = '<svg class="tu-skin" viewBox="0 0 52 52" aria-hidden="true"><defs><linearGradient id="tu-sg" x1=".25" y1=".07" x2=".75" y2=".93"><stop class="a"/><stop class="b" offset=".62"/></linearGradient><linearGradient id="tu-se" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".5"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><path fill="url(#tu-sg)"/><path fill="none" stroke="url(#tu-se)"/></svg>'

const PLACE_NAME = { today: 'Today', lobbies: 'Lobbies', review: 'Review', progress: 'Progress', exams: 'Exams', visualizers: 'Visualizers', connections: 'Connections', settings: 'Settings', trash: 'Trash', help: 'How Desq works', assembly: 'Assembly' }
const SETTING_NAME = { theme: 'Theme', lang: 'Language', motion: 'Animations', sidebar: 'Sidebar', focus: 'Focus', size: 'Page size', sheet: 'Formula sheet', tex: 'TeX beside the answer', space2: 'Two spaces open a formula', templates: 'Formula templates', latexsrc: 'LaTeX source of formulas', scroll: 'Free scrolling' }
const VALUE_NAME = { on: 'On', off: 'Off', light: 'Light', dark: 'Dark', system: 'System', en: 'English', fi: 'Suomi', 90: '90 %', 100: '100 %', 110: '110 %', 125: '125 %' }
const STAGE = { thinking: 'Thinking', checking: 'Checking that I don’t spoil it', again: 'Saying it another way' }

// on a page of its own the first suggestions are about that page
const HERE = {
  viz: ['Introduce the visualizers', 'What am I looking at?', 'Show me something surprising'],
  lobbies: ['Introduce the lobbies', 'Which lobby is right for me?'],
  lobby: ['Introduce the lobbies', 'Where should I start here?'],
  review: ['Introduce Review', 'Why is this in Review?'],
  progress: ['Introduce Progress', 'What should I practise next?'],
  exams: ['Introduce Exams', 'Help me get ready for an exam'],
  connect: ['Introduce Connections', 'How do I connect Google Drive?'],
}
// ---------------------------------------------------------------- what to ask: suggestions for where you are
// where: { task, doc, course, member, shown }; shown(id): does that course name belong to the person (profile.js)? With
// none left, topics are named instead.
export function promptsFor(where, turn = 0) {
  const c = courseOf(where.course)
  const about = HERE[where.view]
  if (about) return [...about.map(t), t('Show me around Desq'), ...promptsFor({ ...where, view: '' }, turn).slice(0, 2)]
  if (where.doc) return [t('Is the order of this clear?'), t('What is missing here?'), t('Help me explain this step'), t('How do I add a graph?')]
  if (where.task) return [t('Where do I start?'), t('Is my last line right?'), t('Show me what this looks like'), t('Which rule do I need here?'), t('I’m stuck on this')]
  const some = where.courses?.length ? where.courses : ['MAA2', 'MAA5', 'MAA6', 'FY4', 'MAA3', 'MAA7'].filter(where.shown || (() => true))
  const pick = (i) => some[(turn + i) % some.length]
  if (where.recap) return [t('What should I recap first?'), t('Plan me a session'), t('Quiz me across the courses'), t('Which topic is hardest for me?'), t('Continue where I left off')]
  if (c) return [t('What should I do next in {0}?').replace('{0}', c.id), t('Plan me a session'), t('Continue where I left off'), t('Quiz me on {0}').replace('{0}', c.id), t('How far am I in {0}?').replace('{0}', c.id), t('Which topic is hardest for me?')]
  if (!some.length) return [t('Which topic should I work on?'), t('Plan me a session'), t('Continue where I left off'), t('Quiz me on quadratic equations'), t('Show me around Desq'), t('Draw the graph of sin 2x')]
  return [t('I’m on {0}').replace('{0}', pick(0)), t('Plan me a session'), t('Continue where I left off'), t('Help me with {0}').replace('{0}', pick(1)), t('Show me around Desq'), t('Draw the graph of sin 2x')]
}

// ---- numbers that change under the pointer. Each has the same number of decimals all the way (2 or more, by how wide the
// picture is) and stands in a room as wide as the longest of them (data-room, tutor.css), so a line never breaks or moves
const placesOf = (range) => Math.min(6, Math.max(2, 2 + Math.ceil(-Math.log10(range / 5))))
// (rounded first: a number close to zero is 0,00 and not 3,1 · 10⁻³)
const sameLength = (v, places) => C.fmtNum(Number(v.toFixed(places)), places, { fixed: true })
const shapeOf = (text) => text.replace(/\d/g, '0')
function roomFor(el, texts) {
  const longest = texts.map(shapeOf).reduce((a, b) => (b.length > a.length ? b : a), el.dataset.room || '')
  if (longest !== el.dataset.room) el.dataset.room = longest
}
// (next to a pole a number can be longer than any that was looked at: the room grows then, and stays)
function write(el, text) {
  if (text.length > (el.dataset.room || '').length) roomFor(el, [text])
  if (el.textContent !== text) el.textContent = text
}
// a real function written in x, read by the visualizers' own reader (which names its variable z)
export function realFn(src) {
  const f = C.compile(C.parse(String(src).replace(/^\s*(?:y|[fgh]\s*\(\s*x\s*\))\s*=/, '').replace(/(?<![A-Za-z\\])x|x(?![A-Za-z])/g, 'z')))
  return (x) => {
    const [re, im] = f.at(x, 0)
    return Number.isFinite(re) && Math.abs(im) < 1e-7 * (1 + Math.abs(re)) ? re : NaN
  }
}
// the height that shows the curves: the middle of their values, so a pole does not flatten the rest
export function rangeOf(fns, from, to) {
  const ys = []
  for (const f of fns) for (let i = 0; i <= 240; i++) ys.push(f(from + ((to - from) * i) / 240))
  const ok = ys.filter(Number.isFinite).sort((a, b) => a - b)
  if (!ok.length) return [-5, 5]
  let lo = ok[0]
  let hi = ok[ok.length - 1]
  const q1 = ok[Math.floor(ok.length * 0.1)]
  const q9 = ok[Math.ceil(ok.length * 0.9) - 1]
  const wide = Math.max(q9 - q1, 1e-6)
  if (hi - q9 > 6 * wide) hi = q9 + wide
  if (q1 - lo > 6 * wide) lo = q1 - wide
  if (hi - lo < 1e-6) [lo, hi] = [lo - 1, hi + 1]
  const pad = (hi - lo) * 0.12
  return [lo - pad, hi + pad]
}

// ---------------------------------------------------------------- the tutor
// act: what a card can do in the app, { go, task, sheet, setting, insert, visual, topic, course }
// ask(body, onEvent, signal): sends a message; context(text): what is on the page now; who: the account
// editor(host, { change, enter }): the editor of the answers in a box of the chat, { text, set, focus, formula }
// second: the other one of two that stand on the page together, with a place and conversations of its own. mate(): the one
// it shares the page with, or null
export function createTutor({ ask, lookAt = () => {}, context, where, act, katex, phone, still, touch, lang, editor, who, own: mine, hear = null, second = false, mate = () => null }) {
  const kept2 = second ? '-2' : ''
  const [KEY, BIG_KEY, PLACE_KEY] = [CHAT_KEY + kept2, BIG + kept2, PLACE + kept2]
  const past = historyIn(localStorage, who + kept2)
  const clean = (list) => (Array.isArray(list) ? list : []).map((m) => (m.role === 'user' ? { role: 'user', text: String(m.text || ''), ...(m.low ? { low: m.low } : {}) } : { role: 'assistant', parts: cleanParts(m.parts) })).filter((m) => m.text || m.parts?.length)
  const blank = () => ({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: Date.now(), title: '', place: null, messages: [] })
  let now = load() // { id, at, title, place, messages }
  let chat = now.messages
  let pen = null // what the student writes with: the editor of the answers, or on a touch screen a plain field
  let el = null
  let busy = null // { stop } while a reply is on its way
  let shown = true
  let turn = Math.floor(Date.now() / 6e4)
  let spin = 0
  let restFocus = null
  let magnet = null
  let rollIn = null
  let shape = null
  let wing = null // the parts that open beside the mark away from its corner (tutor-wing.js)
  let pod = null // what stands beside the mark for a moment (tutor-pod.js)
  let aside = null // a question asked beside the chat: { stop, said, parts }
  // where the mark stands: its share of the way from the right and from the bottom edge; left: which way it opens, when that
  // is not told by x; corner: it waits in the corner, where it has no wing
  let at = { x: 0, y: 0 }
  const missing = new Set() // tasks of the chat's cards that are not here (yet): after a reload the chat is drawn first
  let flying = false // it is out reading the page
  const winged = () => WING && !phone() && !at.corner && Boolean(at.x || at.y)
  // what it said stands beside it: the wing and the line stay in until that is closed
  const resting = () => pod?.what() === 'said'
  const taskRow = (id) => act.taskRow(id) || (missing.add(id), null)
  const $ = (s) => el.querySelector(s)
  let own = null // the talk and the pages of one's own AI
  let page = '' // which of its pages is open in place of the chat: 'choose', 'about'
  const ai = () => mine?.get() || null
  const nameNow = () => ai()?.name || 'Desq AI'
  const face = (cls = '') => (ai() ? `<span class="tu-face own${cls}">${faceHtml(ai().who)}</span>` : `<span class="tu-face${cls}">${MARK}</span>`)

  // a tab goes on with its own conversation after a reload; a new tab begins a new one
  function load() {
    try {
      const c = past.get(sessionStorage.getItem(KEY))
      if (c) return { ...c, messages: clean(c.messages) }
    } catch {}
    return blank()
  }
  function show(c) {
    now = c
    chat = c.messages
    try {
      chat.length ? sessionStorage.setItem(KEY, now.id) : sessionStorage.removeItem(KEY)
    } catch {}
  }
  function keep() {
    if (chat.length > MAX_KEPT) chat.splice(0, chat.length - MAX_KEPT)
    if (!chat.length) return
    const on = act.about()
    now.place = placeOf(chat, on, act.topics(), now.place)
    now.title ||= on.title || chat.find((m) => m.role === 'user')?.text.slice(0, 160) || ''
    past.save({ ...now, messages: chat })
    show(now)
  }

  function build() {
    el = document.createElement('div')
    el.id = second ? 'tutor-2' : 'tutor'
    el.className = `tutor${second ? ' second' : ''}`
    const panelId = second ? 'tu-panel-2' : 'tu-panel'
    el.innerHTML = `
      <form class="tu-line" aria-label="Desq AI">
        <span class="tu-ask"><span class="tu-tape"><span class="tu-print"><i class="tu-ticks" aria-hidden="true"></i><input type="text" name="q" autocomplete="off" maxlength="2000" enterkeyhint="send" aria-label="Ask Desq AI" /><span class="tu-ph" aria-hidden="true"></span></span>${WING ? `<i class="tu-first" aria-hidden="true">${WRITE}</i>` : ''}</span></span>
        <button type="button" class="tu-bubble" aria-label="Desq AI" aria-description="Drag it, or press the arrow keys, to move it" aria-expanded="false" aria-controls="${panelId}">${second ? SKIN.replace(/tu-s([ge])\b/g, 'tu-s$1-2') : SKIN}${MARK}<span class="tu-slot"></span></button>
      </form>
      ${WING ? wingHtml() : ''}${podHtml()}
      <section class="tu-panel" id="${panelId}" role="dialog" aria-label="Desq AI" inert><i class="tu-shade" aria-hidden="true"></i><div class="tu-body">
        <header class="tu-head">
          <button type="button" class="tu-who" data-tu="who"></button>
          <button type="button" class="ibtn" data-tu="past" aria-label="Conversations" aria-expanded="false">${I.past}</button>
          <button type="button" class="ibtn tu-size" data-tu="size" aria-label="Bigger window" aria-pressed="false">${I.size}</button>
          <button type="button" class="ibtn" data-tu="close" aria-label="Close the chat">${I.close}</button>
        </header>
        <div class="tu-log" role="log" aria-live="polite" tabindex="0" aria-label="The chat"></div>
        <div class="tu-page" hidden></div>
        <div class="tu-past" role="region" tabindex="-1" aria-label="Conversations" hidden></div>
        <form class="tu-write">
          <div class="tu-sees" hidden><span>This:</span><b translate="no"></b></div>
          <p class="tu-said" tabindex="0" translate="no" hidden></p>
          <p class="tu-ear" role="status" hidden></p>
          <div class="tu-field"><div class="tu-pen"></div><div class="tu-voice" aria-hidden="true"><i class="tu-wave"></i><span class="tu-time"></span></div>${hear ? `<button type="button" class="tu-mic" data-tu="mic" aria-label="Dictate" aria-pressed="false">${I.mic}${I.stop}</button>` : ''}<button type="submit" class="tu-send" aria-label="Send">${I.send}${I.stop}</button></div>
          <p class="tu-note">An AI, and it can be wrong. It reads the page you have open.</p>
          <a class="tu-report" href="mailto:contact@desqlab.com">Report a reply</a>
        </form>
      </div></section>
      <i class="tu-room" aria-hidden="true"></i>`
    document.body.append(el)
    const line = $('.tu-line')
    const input = line.elements.q
    let away = 0
    let quiet = 0 // pressed or just put down: until then the pointer being on it runs no line out
    const roll = (on) => {
      clearTimeout(soon)
      el.classList.toggle('peek', on)
      wing?.roll(on) // first: it says whether the line goes back to a dot or into the mark
      tape.set(on)
      if (on) pod.close()
    }
    let soon = 0
    const peek = (on) => {
      clearTimeout(away)
      if (on && (phone() || isOpen())) return
      if (on) roll(true)
      // a slip of the pointer does not close it, and words already written keep it open
      else away = setTimeout(() => !line.contains(document.activeElement) && !input.value && roll(false), winged() ? 180 : 320)
    }
    line.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse' || performance.now() <= quiet || resting()) return
      if (!winged() || el.classList.contains('peek')) return peek(true)
      // with the wing, a mouse on its way across the mark to another part opens no line
      clearTimeout(soon)
      const rest = () => (wing.swift() ? (soon = setTimeout(rest, 40)) : peek(true))
      soon = setTimeout(rest, 70)
    })
    line.addEventListener('pointerleave', () => {
      clearTimeout(soon)
      if (quiet === Infinity) quiet = 0
      peek(false)
    })
    line.addEventListener('focusin', (e) => e.target.matches(':focus-visible') && peek(true))
    line.addEventListener('focusout', () => peek(false))
    pod = createPod({ box: $('.tu-pod'), line, left: leftward, still, gone: () => (aside?.stop.abort(), (aside = null), wing?.hold(false), setTimeout(stepAside, 200)) })
    setPlace(home())
    magnet = createMagnet({
      line, button: $('.tu-bubble'), off: () => !shown || isOpen() || flying, calm: () => el.classList.contains('peek'), soft: (x, y) => (!wing?.isOpen() ? 1 : Math.abs(y) > 24 ? 0.12 : 0.35), drawn: (x, y) => wing?.follow(x, y), still, place: () => at,
      room,
      // pressed: the tape runs back in, so the mark can be carried
      grab: () => {
        quiet = Infinity
        clearTimeout(away)
        roll(false)
        wing?.shut()
        pod.close()
      },
      moved: (to) => {
        quiet = performance.now() + 900
        setPlace(to, true)
        if (mate()) settle(), mate().settle() // the second one goes along until it is carried itself
      },
    })
    window.addEventListener('resize', () => mate() && settle(false))
    const tape = createTape({ tape: $('.tu-tape'), print: $('.tu-print'), ring: $('.tu-bubble .tu-ring'), left: leftward, still, kick: (x) => magnet.kick(x), begins: () => wing?.begins() })
    rollIn = () => roll(false)
    document.addEventListener('dq-window', stepAside)
    let drawing = false // a builder stands open over the page
    new MutationObserver(() => {
      const now = document.documentElement.classList.contains('fig-open')
      if (now !== drawing) (drawing = now), stepAside()
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    if (WING) {
      wing = createWing({
        box: $('.tu-wing'), line, place: () => at, rival: (x, y) => mate()?.far(x, y) ?? Infinity, still, off: () => !winged() || !shown || isOpen() || flying || resting() || performance.now() <= quiet,
        opened: () => magnet.again(),
        press: (part) => (part === 'look' ? takeLook() : part === 'quick' ? quick() : (peek(true), input.focus())),
        over: (part) => (part === 'chat' ? peek(true) : part === 'quick' ? quick() : pod.what() === 'quick' && !part && pod.later()),
      })
      $('.tu-pod').addEventListener('pointerenter', pod.stay)
      $('.tu-pod').addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && pod.what() === 'quick' && pod.later())
      $('.tu-pod').addEventListener('click', (e) => {
        const b = e.target.closest('[data-tu="say"], [data-tu="again"]')
        if (b?.dataset.tu === 'say') goOn(b.dataset.say || b.textContent)
        else if (b) askAside(aside.kind, aside.said)
      })
    }
    shape = createShape({ panel: $('.tu-panel'), body: $('.tu-body'), shade: $('.tu-shade'), line, ring: $('.tu-bubble .tu-ring'), out: () => tape.share(), left: leftward, still, kick: (x) => magnet.kick(x) })
    own = createOwn({
      page: $('.tu-page'), log: log(), get: ai, set: mine.set, about: mine.about, course: act.course, national: mine.national, both: mine.both, lang, still, bottom,
      show: turnPage, changed: () => wear(), clear: () => chat.length && (busy?.stop(), (busy = null), el.classList.remove('busy'), show(blank()), renderLog()),
    })
    // a finger has no hover: one that rests on the mark brings the wing out, and a press anywhere else puts it away
    let rested = false
    if (WING) {
      const bubble = $('.tu-bubble')
      let resting1 = null // { x, y, timer }
      const lifted = () => (clearTimeout(resting1?.timer), (resting1 = null))
      bubble.addEventListener('pointerdown', (e) => {
        rested = false
        lifted()
        if (e.pointerType === 'mouse' || !e.isPrimary || !winged() || !shown || isOpen() || flying) return
        resting1 = { x: e.clientX, y: e.clientY, timer: setTimeout(() => ((rested = true), wing.hold(true)), 380) }
      })
      bubble.addEventListener('pointermove', (e) => {
        if (!resting1 || Math.hypot(e.clientX - resting1.x, e.clientY - resting1.y) < 9) return
        lifted()
        if (rested) wing.shut()
      })
      for (const type of ['pointerup', 'pointercancel']) bubble.addEventListener(type, lifted)
      document.addEventListener('pointerdown', (e) => e.pointerType !== 'mouse' && wing.isOpen() && !line.contains(e.target) && !$('.tu-wing').contains(e.target) && !$('.tu-pod').contains(e.target) && (pod.what() === 'quick' && pod.close(), wing.shut()), true)
    }
    $('.tu-bubble').addEventListener('click', (e) => {
      if (rested && e.detail) return (rested = false)
      open({ text: input.value })
    })
    line.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      input.value = ''
      line.classList.remove('has')
      document.activeElement.blur()
      roll(false)
    })
    line.addEventListener('submit', (e) => {
      e.preventDefault()
      const text = input.value.trim()
      input.value = ''
      open()
      if (text) send(text, input)
    })
    input.addEventListener('input', () => {
      line.classList.toggle('has', Boolean(input.value))
      // two spaces are a formula here too: the chat opens with one begun, after the words so far
      if (!/ {2}$/.test(input.value) || !pen.formula || !act.doubleSpace()) return
      const text = input.value.trimEnd()
      input.value = ''
      open({ text: text && `${text} `, formula: true })
    })

    const write = $('.tu-write')
    const enter = () => !busy && write.requestSubmit()
    pen = (!touch() && editor?.($('.tu-pen'), { enter })) || plainPen($('.tu-pen'), enter)
    write.addEventListener('submit', (e) => {
      e.preventDefault()
      // the keys of the symbol bar are buttons of this form too
      if (e.submitter && !e.submitter.matches('.tu-send')) return
      if (busy) return busy.stop()
      // sent while it still listens: the words so far go with it
      if (ear) return hush(true)
      const text = pen.text().trim()
      if (!text) return pen.focus()
      // said before anything is lost: the words stay in the field
      if (text.length > MESSAGE_MAX) return earSays(t('This is {0} characters too long for one message. Send it in two parts.').replace('{0}', text.length - MESSAGE_MAX))
      pen.set('')
      send(text)
    })
    $('.tu-panel').addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      ear && !ear.noting ? hush() : page ? turnPage('') : looking() ? look(false) : close()
    })
    // the last reply goes into a mail the student sees and sends, or not; Desq itself keeps nothing
    $('.tu-report').addEventListener('click', (e) => {
      const said = chat.findLast((m) => m.role === 'assistant')?.parts.flatMap((p) => Object.entries(p).filter(([k, v]) => k !== 'kind' && typeof v !== 'boolean').map(([, v]) => [v].flat().join('\n'))).join('\n') || ''
      e.currentTarget.href = `mailto:contact@desqlab.com?subject=${encodeURIComponent('Desq AI')}&body=${encodeURIComponent(`${t('What was wrong with it?')}\n\n\n---\n${said.slice(0, 1200)}`)}`
    })
    $('.tu-panel').addEventListener('click', (e) => {
      const b = e.target.closest('[data-tu], [data-own]')
      if (!b || b.disabled) return
      if (b.dataset.own) return own.press(b)
      const what = b.dataset.tu
      if (what === 'close') close()
      else if (what === 'who') page ? turnPage('') : ai() ? own.about() : own.choose()
      else if (what === 'fresh') fresh()
      else if (what === 'past') look(!looking())
      else if (what === 'size') size(!el.classList.contains('big'))
      else if (what === 'say') {
        if (b.dataset.course) act.course(b.dataset.course)
        send(b.dataset.say || b.textContent, b)
        // the button goes away, so the keys go to the field (Esc still closes the chat)
        if (!touch()) pen.focus()
      }
      else if (what === 'courses') pickCourse()
      else if (what === 'recap') act.course(RECAP), renderLog(), rotate()
      else if (what === 'again') retry()
      else if (what === 'mic') ear ? hush() : dictate()
    })
    wear()
    if (localStorage.getItem(BIG_KEY)) size(true, false)
    renderLog()
    rotate()
    setInterval(() => !document.hidden && shown && rotate(), 5200)
  }
  // ------------------------------------------------ Desq AI, or the student's own: its face, its name and its colours
  let worn = ''
  function wear() {
    const a = ai()
    const key = `${a?.who} ${a?.name} ${page} ${lang()}`
    if (key === worn) return
    worn = key
    el.classList.remove('ada', 'alan')
    if (a) el.classList.add(a.who)
    el.classList.toggle('own', Boolean(a))
    el.classList.toggle('dusk', Boolean(a) || page === 'choose')
    const slot = $('.tu-slot')
    if ((slot.dataset.who || '') !== (a?.who || '')) {
      slot.dataset.who = a?.who || ''
      slot.innerHTML = a ? faceHtml(a.who) : ''
    }
    const two = page ? t('Back to the chat') : a ? t('What {0} knows').replace('{0}', a.name) : t('Build your own AI')
    $('.tu-who').innerHTML = `${face()}<span class="tu-name">${a ? `<b class="tu-own"><span translate="no">${esc(a.name)}</span><i>${t('AI')}</i></b>` : '<b class="wm" translate="no">Desq<span class="tu-ai" role="img" aria-label="AI"></span></b>'}<small><i>${t('Hints, never answers')}</i><i>${esc(two)}</i></small></span>`
    $('.tu-who').setAttribute('aria-label', a ? `${a.name}. ${two}` : `Desq AI. ${two}`)
    for (const n of [$('.tu-line'), $('.tu-bubble'), $('.tu-panel')]) n.setAttribute('aria-label', nameNow())
    $('.tu-ask input').setAttribute('aria-label', a ? t('Ask {0}').replace('{0}', a.name) : 'Ask Desq AI')
    // the big face of an empty chat
    if (!chat.length && !busy && !own?.talking() && log().querySelector('.tu-start')) renderLog()
  }
  // a page of one's own AI in place of the chat, or the chat again
  function turnPage(which) {
    if (which && looking()) look(false)
    page = which
    $('.tu-page').hidden = !which
    log().hidden = Boolean(which)
    $('.tu-write').hidden = Boolean(which)
    wear()
    if (which) {
      $('.tu-page').scrollTop = 0
      if (!touch()) ($('.tu-page h2') || $('.tu-who')).focus({ preventScroll: true })
    } else bottom(true), land()
  }
  // ------------------------------------------------ where the mark stands; the style sheet does the rest
  function readPlace() {
    const kept = localStorage.getItem(PLACE_KEY)
    const [x, y] = (kept || '').split(' ').map(Number)
    if (kept && x >= 0 && x <= 1 && y >= 0 && y <= 1) return { x, y }
    if (second) return over(mate()?.home() || CORNER)
    // the visualizers have their controls all along that edge
    return WING && !phone() && !document.querySelector('#viz-view:not(.hidden)') ? HOME : CORNER
  }
  // the second one stands over the first until it is carried somewhere: as far as both wings reach, or close in the corner
  const over = (p) => {
    const high = room().y
    if (!p.x && !p.y) return { x: 0, y: Math.min(1, ($('.tu-line').offsetHeight + 12) / high) || 0, corner: true }
    const y = (phone() ? CLOSE : APART) / high
    return { x: p.x, y: p.y + y <= 1 ? p.y + y : Math.max(0, p.y - y) }
  }
  // a window with controls of its own stands where the mark would (a builder, the calculator, the task's picture): it waits in its corner
  const crowded = () => Boolean(document.querySelector('html.fig-open, .plain-calc:not([hidden]), .lens:not(.hidden), .it-full, .results > .pic-pin:not([style*="display: none"])'))
  function stepAside() {
    if (!el || isOpen() || flying || pod.what()) return
    if (mate()?.column()) return settle()
    const to = home()
    if (to.x === at.x && to.y === at.y) return
    const line = $('.tu-line')
    const from = $('.tu-bubble').getBoundingClientRect()
    magnet.letGo()
    pod.close()
    wing?.shut()
    setPlace(to)
    if (still() || !shown) return
    const now = $('.tu-bubble').getBoundingClientRect()
    line.animate({ translate: [`${from.left - now.left}px ${from.top - now.top}px`, '0 0'] }, { duration: 420, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' })
  }
  const room = () => {
    const s = getComputedStyle($('.tu-room'))
    return { x: parseFloat(s.width), y: parseFloat(s.height) }
  }
  const leftward = () => at.left ?? at.x > 0.5
  const home = () => (!crowded() ? readPlace() : second ? over(CORNER) : CORNER)
  // from a place on the screen to the middle of the mark; an open chat has none
  const far = (x, y) => {
    if (!shown || isOpen()) return Infinity
    const r = $('.tu-line').getBoundingClientRect()
    return Math.hypot(x - (leftward() ? r.left + r.height / 2 : r.right - r.height / 2), y - r.top - r.height / 2)
  }
  // the part of the window's width that the chat takes, open or not
  const column = () => {
    const s = getComputedStyle($('.tu-panel'))
    const right = document.documentElement.clientWidth - parseFloat(s.right)
    return { left: right - parseFloat(s.width), right }
  }
  // two on one page: when the other's chat is open where this one stands or would open, it goes beside that chat, and home
  // again afterwards. Without room for both chats only one of them is open
  function settle(glide = true) {
    if (!el || !shown) return
    const other = mate()?.column()
    const clear = () => !other || column().right <= other.left || column().left >= other.right
    el.classList.remove('under')
    if (isOpen() && clear()) return
    const node = isOpen() ? $('.tu-panel') : $('.tu-line')
    const from = node.getBoundingClientRect()
    if (!isOpen()) magnet.letGo(), setPlace(home())
    if (!clear()) {
      const { left, right } = column()
      const wide = document.documentElement.clientWidth
      const mark = $('.tu-line').offsetHeight
      const free = room().x
      const edge = (innerWidth - mark - free) / 2
      const stand = (x, left) => setPlace({ x: Math.min(1, Math.max(0, (wide - x - edge) / free)), y: 0, left })
      if (other.left - BETWEEN - (right - left) >= 16) stand(other.left - BETWEEN, false)
      else if (other.right + BETWEEN + (right - left) <= wide - 16) stand(other.right + BETWEEN + mark, true)
      else return isOpen() ? close() : el.classList.add('under')
    }
    const to = node.getBoundingClientRect()
    const [x, y] = [from.left - to.left, from.top - to.top]
    if (glide && !still() && Math.hypot(x, y) > 1) node.animate({ translate: [`${x}px ${y}px`, '0 0'] }, { duration: 420, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' })
  }
  function setPlace(to, keepIt = false) {
    at = to
    el.style.setProperty('--fx', at.x)
    el.style.setProperty('--fy', at.y)
    el.classList.toggle('left', leftward())
    el.classList.toggle('away', Boolean(at.x || at.y))
    el.classList.toggle('winged', winged())
    if (!keepIt) return
    try {
      WING || at.x || at.y ? localStorage.setItem(PLACE_KEY, `${at.x.toFixed(3)} ${at.y.toFixed(3)}`) : localStorage.removeItem(PLACE_KEY)
    } catch {}
  }
  // Enter sends, Shift+Enter is a new line; the Enter that ends a composed character (IME) does neither
  function plainPen(host, enter) {
    host.innerHTML = '<textarea name="q" rows="1" enterkeyhint="send" aria-label="Write to Desq AI"></textarea>'
    const a = host.firstChild
    const grow = () => {
      if (CSS.supports('field-sizing', 'content')) return
      a.style.height = 'auto'
      a.style.height = `${Math.min(a.scrollHeight, 132)}px`
    }
    a.addEventListener('input', grow)
    a.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.shiftKey || e.isComposing || e.keyCode === 229) return
      e.preventDefault()
      enter()
    })
    return {
      text: () => a.value,
      set: (v) => ((a.value = v), grow()),
      focus: () => a.focus({ preventScroll: true }),
      hint: (v) => (a.placeholder = v),
      add: (v) => ((a.value += (a.value && !/\s$/.test(a.value) ? ' ' : '') + v), grow()),
    }
  }

  // ------------------------------------------------ dictation: the words go into the field, to be read before sending
  // ear: { on, scribe, send, noting } from the press until the words are in the field; on is the open microphone.
  // Nothing that was said is thrown away: whatever ends the listening, its words land in the field.
  let ear = null
  let left = null // the scribe of a talk of which a piece could not be written down; it keeps that recording
  let kept = '' // words that came while the field was not there to take them
  const WAVE = 30 // bars of the last two seconds
  function earSays(text, buttons = []) {
    const p = $('.tu-ear')
    p.hidden = !text
    p.textContent = text ? t(text) : ''
    for (const [name, what] of buttons) p.append(' ', Object.assign(document.createElement('button'), { type: 'button', className: 'btn small', textContent: t(name), onclick: what }))
  }
  // the words so far, over the field while it listens
  function earShows(text) {
    const p = $('.tu-said')
    p.hidden = !text
    p.textContent = text
    p.scrollTop = p.scrollHeight
  }
  function earLooks(state) {
    const f = $('.tu-field')
    f.classList.toggle('hearing', Boolean(state))
    f.classList.toggle('noting', state === 'noting')
    const mic = $('.tu-mic')
    mic.setAttribute('aria-pressed', String(Boolean(state)))
    mic.setAttribute('aria-label', state ? 'Stop and write it down' : 'Dictate')
    mic.disabled = state === 'noting'
    $('.tu-pen').inert = Boolean(state)
  }
  function land(text = '') {
    kept = [kept, text].filter(Boolean).join(' ')
    if (!kept || !isOpen() || page) return
    pen.add(kept)
    kept = ''
  }
  async function dictate() {
    if (ear) return
    if (left) return writeRest()
    const mine = (ear = { on: null, send: false, noting: false })
    mine.scribe = createScribe({ hear, change: () => ear === mine && earShows(mine.scribe.text('…')) })
    const wave = $('.tu-wave')
    wave.replaceChildren(...Array.from({ length: WAVE }, () => document.createElement('i')))
    $('.tu-time').textContent = '0:00'
    earSays('')
    earLooks('hearing')
    document.addEventListener('keydown', earKeys, true)
    try {
      const on = await listen({
        level: (x, s) => {
          // the newest at the right; the first bar becomes the last one
          const bar = wave.firstChild
          bar.style.transform = `scaleY(${(0.12 + 0.88 * Math.sqrt(x)).toFixed(2)})`
          wave.append(bar)
          const time = `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
          if ($('.tu-time').textContent !== time) $('.tu-time').textContent = time
        },
        piece: (wav) => mine.scribe.add(wav),
        full: (why) => hush(false, why === 'long' ? 'That was ten minutes, the most in one go. Press the microphone to go on.' : 'The microphone went away. Your words are in the field.'),
      })
      // closed while the browser was still asking
      if (ear !== mine) return on.cancel()
      mine.on = on
    } catch (e) {
      if (ear === mine) deaf(e.message)
    }
  }
  // Enter sends what was said and Esc only stops, wherever in the chat the keys are: the press on the microphone left
  // them on its button, or (Safari) on nothing. Writing elsewhere on the page meanwhile goes on as always.
  function earKeys(e) {
    const on = e.target
    if (on !== document.body && !el.contains(on)) return
    if (e.key === 'Enter' && !e.shiftKey && (!on.closest('button, a') || on.closest('.tu-mic, .tu-send'))) {
      e.preventDefault()
      e.stopPropagation()
      // still held down from the press that started it
      if (!e.repeat) hush(true)
    } else if (e.key === 'Escape' && on === document.body) {
      e.stopPropagation()
      hush()
    }
  }
  // it stops listening; the last words come a moment later, and are sent at once only after Send or Enter
  async function hush(andSend = false, why = '') {
    const mine = ear
    if (!mine) return
    mine.send ||= andSend // also when it was stopped first and the words are still on their way
    if (mine.noting) return
    if (!mine.on) return deaf() // pressed again before the browser gave the microphone
    mine.noting = true
    earLooks('noting')
    await mine.on.stop()
    const missing = await mine.scribe.settled()
    deaf()
    if (missing) return stuck(mine.scribe, missing)
    const text = mine.scribe.text()
    earSays(text ? why : 'I didn’t hear any words. Try again closer to the microphone.')
    land(text)
    if (!isOpen()) return
    if (!touch()) pen.focus()
    // while a reply is being written the words wait in the field, as Enter does then
    if (text && mine.send) setTimeout(() => !busy && $('.tu-write').requestSubmit())
  }
  function deaf(why = '') {
    if (!ear) return
    document.removeEventListener('keydown', earKeys, true)
    if (!ear.noting) ear.on?.cancel()
    ear = null
    earLooks('')
    earShows('')
    earSays(why)
  }
  // a piece did not become words, also not when tried again: the rest is shown, and the recording waits for a press
  function stuck(scribe, why) {
    left = scribe
    earShows(scribe.text('…'))
    earSays(why.final ? why.message : 'A part of what you said is not written down yet. It is still here.', [['Try again', writeRest], ['Use the rest', () => ((left = null), earShows(''), earSays(''), land(scribe.text()))]])
  }
  async function writeRest() {
    const scribe = left
    if (!scribe) return
    left = null
    earSays('Writing it down')
    $('.tu-mic').disabled = true
    const missing = await scribe.again()
    $('.tu-mic').disabled = false
    if (missing) return stuck(scribe, missing)
    earShows('')
    earSays('')
    land(scribe.text())
  }

  // ------------------------------------------------ the suggestions change one at a time
  const swap = (node, text) => {
    if (node.dataset.say === text) return
    node.dataset.say = text
    const next = document.createElement('span')
    next.textContent = text
    next.className = 'tu-in'
    for (const old of node.querySelectorAll('.tu-out')) old.remove()
    for (const old of node.children) old.className = 'tu-out'
    node.append(next)
    const old = node.querySelector('.tu-out')
    if (old) setTimeout(() => old.remove(), still() ? 0 : 420)
  }
  function rotate() {
    if (!el) return
    const w = where()
    const list = promptsFor(w, turn)
    if (!isOpen()) {
      if (!$('.tu-line').matches(':focus-within')) swap($('.tu-ph'), list[spin++ % list.length])
      return
    }
    const chips = [...el.querySelectorAll('.tu-start [data-tu="say"]')]
    // under the pointer or the keys they keep still: nobody presses a thing that just turned into another
    if (!chips.length || chips.some((c) => c.matches(':hover, :focus-visible'))) return
    const i = spin++ % chips.length
    const used = chips.map((c) => c.dataset.say)
    if (i === 0) turn++
    const next = promptsFor(w, turn).find((p) => !used.includes(p))
    if (next) swap(chips[i], next)
  }

  // ------------------------------------------------ open and close
  const isOpen = () => Boolean(el?.classList.contains('open'))
  function open({ text = '', formula = false } = {}) {
    if (!el || isOpen()) return
    pod.close()
    wing?.shut()
    magnet.letGo()
    restFocus = document.activeElement?.closest?.('.tutor') ? null : document.activeElement
    if (el.classList.contains('under')) mate()?.close(), settle(false)
    el.classList.add('open')
    mate()?.settle()
    shape.play(true)
    rollIn()
    $('.tu-panel').inert = false
    $('.tu-line').inert = true
    $('.tu-bubble').setAttribute('aria-expanded', 'true')
    katex().catch(() => {})
    sees()
    if (!chat.length && !own.talking()) renderLog()
    if (text || formula) pen.set(text)
    // on a phone the keyboard waits until the field is tapped, so the suggestions can be read
    if (!touch()) pen.focus()
    land()
    if (formula) pen.formula?.()
    bottom(true)
  }
  function close() {
    if (!isOpen()) return
    if (page) turnPage('')
    look(false)
    hush() // what was said is in the field when the chat opens again
    if (!left) earSays('')
    shape.play(false)
    el.classList.remove('open')
    if (mate()) mate().settle(), setTimeout(() => !isOpen() && settle(), 500) // when it is back in its mark
    $('.tu-panel').inert = true
    $('.tu-line').inert = false
    $('.tu-bubble').setAttribute('aria-expanded', 'false')
    if (restFocus?.isConnected && restFocus !== document.body) restFocus.focus({ preventScroll: true })
    else document.activeElement?.blur()
    setTimeout(stepAside, 500) // a window that opened or closed meanwhile
  }
  // a conversation takes the place of the one on the page, which stays in the list
  function turnTo(c) {
    busy?.stop()
    busy = null
    el.classList.remove('busy')
    $('.tu-send').setAttribute('aria-label', 'Send')
    own.stop()
    show(c)
    look(false)
    renderLog()
    if (!touch()) pen.focus()
  }
  const fresh = () => turnTo(chat.length || own.talking() ? blank() : now)
  // a bigger window for a big screen: it grows from its corner, and what was said keeps to the bottom
  function size(big, move = true) {
    const b = $('.tu-size')
    const go = () => {
      el.classList.toggle('big', big)
      b.setAttribute('aria-pressed', String(big))
      b.setAttribute('aria-label', big ? 'Smaller window' : 'Bigger window')
      bottom(true)
    }
    if (!move) return go()
    shape.resize(go, big)
    mate()?.settle()
    try {
      big ? localStorage.setItem(BIG_KEY, '1') : localStorage.removeItem(BIG_KEY)
    } catch {}
  }

  // ------------------------------------------------ the conversations, in place of the chat
  const looking = () => !$('.tu-past').hidden
  function look(on) {
    if (on === looking()) return
    if (on && page) turnPage('')
    $('.tu-past').hidden = !on
    log().hidden = on
    $('.tu-write').hidden = on
    const b = $('[data-tu="past"]')
    b.setAttribute('aria-expanded', String(on))
    b.setAttribute('aria-label', on ? 'Back to the chat' : 'Conversations')
    if (on) renderPast()
    else bottom(true)
    if (on && !touch()) $('.tu-past .tu-new').focus({ preventScroll: true })
  }
  const dayOf = (at) => {
    const d = new Date(at)
    const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 864e5)
    const loc = lang() === 'fi' ? 'fi-FI' : 'en-GB'
    return days === 0 ? d.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' }) : days === 1 ? t('Yesterday') : d.toLocaleDateString(loc, { day: 'numeric', month: 'short' })
  }
  function renderPast() {
    const box = $('.tu-past')
    const list = past.all()
    box.innerHTML = `<button type="button" class="tu-chip tu-new" data-tu="fresh"><span>${I.pen}<span>New conversation</span></span></button>`
    if (!list.length) box.append(Object.assign(document.createElement('p'), { className: 'tu-none', textContent: 'Your conversations gather here, sorted by course and topic.' }))
    for (const g of grouped(list)) {
      const c = courseOf(g.course)
      const sec = document.createElement('section')
      const h = document.createElement('h3')
      if (c) h.append(plain('b', '', c.id), plain('span', '', lang() === 'fi' ? c.fi : c.en))
      else h.append(label(g.lobby ? act.lobbyName(g.lobby) : 'Miscellaneous'))
      sec.append(h)
      for (const x of g.chats) sec.append(pastRow(x))
      box.append(sec)
    }
    if (list.length) box.append(Object.assign(document.createElement('p'), { className: 'tu-none', textContent: 'Kept in this browser only. Signing out clears them.' }))
    box.scrollTop = 0
  }
  function pastRow(x) {
    const d = document.createElement('div')
    d.className = `tu-chat${x.id === now.id ? ' here' : ''}`
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'tu-chatgo'
    if (x.id === now.id) b.setAttribute('aria-current', 'true')
    const name = plain('span', 'tu-chatname', '')
    writeText(name, String(x.title))
    const sub = document.createElement('small')
    const topic = x.place?.topic ? act.topicName(x.place.topic) : ''
    if (topic) sub.append(Object.assign(document.createElement('span'), { textContent: topic }), ' · ')
    sub.append(plain('time', '', dayOf(x.at)))
    b.append(name, sub)
    b.addEventListener('click', () => turnTo({ ...x, messages: clean(x.messages) }))
    const del = document.createElement('button')
    del.type = 'button'
    del.className = 'ibtn'
    del.setAttribute('aria-label', 'Delete the conversation')
    del.innerHTML = I.close
    // gone at once, and back with one press while the list is open
    del.addEventListener('click', () => {
      past.remove(x.id)
      if (x.id === now.id) busy?.stop(), show(blank()), renderLog()
      const gone = document.createElement('div')
      gone.className = 'tu-chat gone'
      gone.innerHTML = '<span>Deleted</span><button type="button" class="btn small">Undo</button>'
      gone.lastChild.addEventListener('click', () => {
        past.save(x)
        gone.replaceWith(d)
        d.classList.remove('here')
      })
      d.replaceWith(gone)
      gone.lastChild.focus({ preventScroll: true })
    })
    d.append(b, del)
    return d
  }
  // the task that "this" means
  function sees() {
    if (!el) return
    const name = where().name
    pen.hint(t(name ? 'Ask, or just say “this”' : 'Ask anything'))
    $('.tu-sees').hidden = !name
    $('.tu-sees b').textContent = name || ''
  }

  // ------------------------------------------------ the chat
  const log = () => $('.tu-log')
  const bottom = (now) => {
    const l = log()
    l.scrollTo({ top: l.scrollHeight, behavior: now || still() ? 'instant' : 'smooth' })
  }
  function renderLog() {
    if (!el) return
    log().replaceChildren()
    if (!chat.length) return log().append(startCard())
    for (const m of chat) m.role === 'user' ? addUser(m.text) : addReply(m.parts, { live: false })
    bottom(true)
  }
  function startCard() {
    const d = document.createElement('div')
    d.className = 'tu-start'
    const w = where()
    const list = promptsFor(w, turn)
    d.innerHTML = `${face(' big')}<h2>${w.task ? 'What’s in the way?' : 'What are you working on?'}</h2><div class="tu-chips">${list.slice(0, 3).map((p) => `<button type="button" class="tu-chip" data-tu="say" data-say="${esc(p)}" translate="no"><span class="tu-in">${esc(p)}</span></button>`).join('')}${w.doc || w.task || !COURSES.some((c) => w.shown?.(c.id) !== false) ? '' : '<button type="button" class="tu-chip quiet" data-tu="courses">Choose your course</button>'}${ai() || w.doc || w.task ? '' : '<button type="button" class="tu-chip quiet" data-own="choose">Build your own AI</button>'}</div>`
    return d
  }
  function addUser(text) {
    const d = document.createElement('div')
    d.className = 'tu-me'
    d.translate = false
    writeText(d, text)
    log().append(d)
    return d
  }

  // the national courses, picked without asking the model
  function pickCourse() {
    const d = document.createElement('div')
    d.className = 'tu-reply live'
    const mine = COURSES.filter((c) => where().shown?.(c.id) !== false)
    const group = (name, list) => (!list.length ? '' : `<div class="tu-cgroup"><h3>${name}</h3><div>${list.map((c) => `<button type="button" class="tu-course" data-tu="say" data-course="${c.id}" data-say="${esc(t('I’m on {0}').replace('{0}', c.id))}" translate="no"><b>${c.id}</b><small>${esc(lang() === 'fi' ? c.fi : c.en)}</small></button>`).join('')}</div></div>`)
    d.innerHTML = `<div class="tu-card tu-courses"><button type="button" class="tu-chip" data-tu="recap"><span>${t('I’ve done them all, recapping for the finals')}</span></button>${group('Mathematics', mine.filter((c) => c.id.startsWith('M')))}${group('Physics', mine.filter((c) => c.id.startsWith('F')))}</div>`
    log().replaceChildren(d)
    log().scrollTop = 0
  }

  // low: what a grading with few points sends along (server/tutor.mjs)
  async function send(text, from = null, low = null) {
    if (busy) return
    text = text.trim().slice(0, MESSAGE_MAX)
    if (!text) return
    if (page) turnPage('')
    if (!left) earSays('')
    // while it asks its first questions, what is written is the answer
    if (!from && own.hears(text)) return
    const place = (from || $('.tu-field')).getBoundingClientRect()
    if ((!chat.length && !own.talking()) || log().querySelector('.tu-start, .tu-courses')) log().replaceChildren()
    look(false)
    lookAt([])
    chat.push({ role: 'user', text, ...(low ? { low } : {}) })
    now.at = Date.now()
    keep()
    const mine = addUser(text)
    fly(mine, place)
    await answer()
  }
  async function retry() {
    log().querySelector('.tu-fail')?.remove()
    if (!busy && chat.at(-1)?.role === 'user') await answer()
  }
  async function answer() {
    const stop = new AbortController()
    let stopped = false
    const mine = (busy = { stop: () => ((stopped = true), stop.abort()) })
    el.classList.add('busy')
    $('.tu-send').setAttribute('aria-label', 'Stop')
    const wait = document.createElement('div')
    wait.className = 'tu-wait'
    wait.innerHTML = `${face()}<span class="tu-stage"></span>`
    log().append(wait)
    const stage = (s) => {
      wait.dataset.stage = s
      swap(wait.querySelector('.tu-stage'), t(STAGE[s] || STAGE.thinking))
    }
    stage('thinking')
    bottom()
    try {
      let parts = null
      const body = { messages: chat.slice(-30), ...(await context(chat.at(-1).text)) }
      await ask(body, (e) => {
        if (e.stage) stage(e.stage)
        if (e.error) throw new Error(e.error)
        if (e.parts) parts = cleanParts(e.parts)
      }, stop.signal)
      if (!parts?.length) throw new Error('Desq AI could not answer. Try again.')
      await Promise.race([katex().catch(() => {}), new Promise((r) => setTimeout(r, 2500))])
      if (busy !== mine) return
      belong(parts, body.taskId)
      chat.push({ role: 'assistant', parts })
      keep()
      wait.remove()
      addReply(parts, { live: true })
      respond(parts)
    } catch (e) {
      if (busy !== mine) return
      wait.remove()
      const d = document.createElement('div')
      d.className = 'tu-fail'
      d.innerHTML = `<span>${esc(stopped ? 'Stopped.' : e.name === 'TypeError' || e.name === 'AbortError' ? 'No connection to Desq. Try again.' : e.message)}</span>${e.code === 'exam' ? '' : '<button type="button" class="btn small" data-tu="again">Try again</button>'}`
      log().append(d)
    } finally {
      if (busy === mine) busy = null
      if (!busy) {
        el.classList.remove('busy')
        $('.tu-send').setAttribute('aria-label', 'Send')
      }
      bottom()
    }
  }
  // the parts that lead to a place of the task know which task it is
  function belong(parts, id) {
    if (!id) return
    const graded = act.hasGrading(id)
    for (const p of parts) {
      if (p.kind === 'spot') p.on = id
      if (graded && FULL_GRADING.test(JSON.stringify(p))) p.grading = id
    }
  }
  function respond(parts) {
    const again = parts.filter((p) => p.kind === 'look' && p.tone !== 'good')
    react(again.length ? 'hm' : parts.some((p) => p.kind === 'look') ? 'glad' : 'nod', el)
    // the places it asks to look at again are lit in the answer itself
    lookAt(again.flatMap((p) => p.lines.map((l) => l.quote)))
  }

  // ------------------------------------------------ beside the chat: a look at the work, and the quick actions
  // kind: 'look' (nothing was asked) or 'fit' (what Desq should be like for them). The reply stands beside the mark and
  // is not in the chat until the student goes on from it
  async function askAside(kind, said) {
    if (busy) return open()
    aside?.stop.abort()
    const mine = (aside = { kind, said, stop: new AbortController(), parts: null })
    const wait = plain('div', 'tu-wait', '')
    wait.innerHTML = `${face()}<span class="tu-stage"></span>`
    const stage = (s) => {
      wait.dataset.stage = s
      swap(wait.querySelector('.tu-stage'), t(STAGE[s] || STAGE.thinking))
    }
    stage('thinking')
    const show = (...nodes) => pod.open('said', [podHead(), ...nodes], 40)
    // the question is on its way while the mark is still out reading
    const back = kind === 'look' ? lookRound() : Promise.resolve()
    const asked = (async () => {
      const body = { messages: [...chat.slice(-8), { role: 'user', text: said }], ...(await context(kind === 'look' ? '' : said)), aside: kind }
      let parts = null
      await ask(body, (e) => {
        if (e.stage) stage(e.stage)
        if (e.error) throw new Error(e.error)
        if (e.parts) parts = cleanParts(e.parts)
      }, mine.stop.signal)
      if (!parts?.length) throw new Error('Desq AI could not answer. Try again.')
      await Promise.race([katex().catch(() => {}), new Promise((r) => setTimeout(r, 2500))])
      belong(parts, body.taskId)
      return parts
    })()
    asked.catch(() => {})
    await back
    if (aside !== mine) return
    wing?.shut()
    show(wait)
    try {
      const parts = await asked
      if (aside !== mine) return
      mine.parts = parts
      const box = plain('div', 'tu-reply live', '')
      fill(box, parts, true)
      pod.put([podHead(), box, field('Ask about this', (text) => goOn(text), { empty: true })])
      respond(parts)
    } catch (e) {
      if (aside !== mine) return
      const d = plain('div', 'tu-fail', '')
      d.innerHTML = `<span>${esc(e.name === 'TypeError' || e.name === 'AbortError' ? 'No connection to Desq. Try again.' : e.message)}</span>${e.code === 'exam' ? '' : '<button type="button" class="btn small" data-tu="again">Try again</button>'}`
      pod.put([podHead(), d])
    }
  }
  const podHead = () => {
    const h = plain('header', 'tu-podhead', '')
    h.append(plain('b', '', nameNow()), closeButton(() => pod.close()))
    return h
  }
  const takeLook = () => askAside('look', t('Take a look'))
  async function lookRound() {
    if (phone() || isOpen()) return
    pod.close()
    wing?.shut()
    rollIn()
    magnet.letGo()
    flying = true
    el.classList.add('flying')
    react('look', el)
    await goAndRead({ line: $('.tu-line'), rects: act.sights(), still })
    flying = false
    el.classList.remove('flying')
    stepAside()
  }
  // from what stands beside the mark into the chat, with a message or only to read on
  function goOn(text = '') {
    const a = aside
    aside = null
    if (a?.parts) {
      chat.push({ role: 'user', text: a.said }, { role: 'assistant', parts: a.parts })
      now.at = Date.now()
      keep()
      renderLog()
    }
    open()
    if (text) send(text)
  }
  function quick() {
    if (pod.what() === 'quick') return pod.stay()
    wing?.hold(true)
    const h = { act, say: goOn, wish: (text) => askAside('fit', text), away: () => pod.close() }
    pod.open('quick', TOOLS.map((x) => x.draw(h)), POD)
  }

  // the message goes from where it was (the field it was written in, or the button) to its place in the chat
  function fly(node, a) {
    if (still()) return bottom()
    bottom(true)
    const b = node.getBoundingClientRect()
    if (!a.width) return
    node.animate([{ transform: `translate(${Math.round(a.right - b.right)}px, ${Math.round(a.top - b.top)}px)`, opacity: 0.4 }, { transform: 'none', opacity: 1 }], { duration: 460, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' })
  }

  // ------------------------------------------------ writing words and formulas
  function math(node, tex, display = false) {
    try {
      window.katex.render(tex, node, { displayMode: display, throwOnError: true, trust: false, maxExpand: 200 })
    } catch {
      node.textContent = tex
      node.classList.add('raw')
    }
  }
  // "See the full grading" in a reply: pressing it puts the chat away and opens the grading. A span, so that it breaks
  // over two lines like the words around it
  let grading = '' // the task whose grading the part being drawn may open
  function placeLink(name, id) {
    const a = document.createElement('span')
    a.className = 'tu-link'
    a.setAttribute('role', 'button')
    a.tabIndex = 0
    a.textContent = name
    const run = () => {
      close()
      setTimeout(() => act.grading(id), still() ? 0 : 200) // it rises while the chat is still on its way out
    }
    a.addEventListener('click', run)
    a.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), run()))
    return a
  }
  function writeText(node, text) {
    String(text).split(/(\$\$[^$]+\$\$|\$[^$\n]+\$)/).forEach((piece, i) => {
      if (i % 2) {
        const s = document.createElement('span')
        s.className = 'tu-m'
        const tex = trimTex(piece.replace(/^\$+|\$+$/g, '')) // also a message kept from before trimTex
        s.textContent = tex
        node.append(s)
        window.katex ? math(s, tex) : katex().then(() => math(s, tex)).catch(() => {})
      } else node.append(...(grading ? piece.split(FULL_GRADING) : [piece]).map((s, j) => (j % 2 ? placeLink(s, grading) : s)))
    })
    return node
  }
  // each word (a formula counts as one) comes in after the one before it
  function wordByWord(node, delay) {
    let n = 0
    const step = 26
    for (const child of [...node.childNodes]) {
      if (child.nodeType === 3) {
        const out = document.createDocumentFragment()
        for (const w of child.data.split(/(\s+)/)) {
          if (!w.trim()) {
            out.append(w)
            continue
          }
          const s = document.createElement('span')
          s.className = 'tu-w'
          s.style.animationDelay = `${delay + n++ * step}ms`
          s.textContent = w
          out.append(s)
        }
        child.replaceWith(out)
      } else {
        child.classList.add('tu-w')
        child.style.animationDelay = `${delay + n++ * step}ms`
      }
    }
    return delay + n * step
  }

  function addReply(parts, { live }) {
    const box = document.createElement('div')
    box.className = `tu-reply${live ? ' live' : ''}`
    log().append(box)
    fill(box, parts, live)
    if (live) {
      // the start of the reply stays in view, also when it is taller than the chat
      const l = log()
      const top = box.offsetTop - 12
      l.scrollTo({ top: Math.min(l.scrollHeight - l.clientHeight, Math.max(top - 60, 0)), behavior: still() ? 'instant' : 'smooth' })
    }
  }
  function fill(box, parts, live) {
    let at = 0
    for (const p of parts) {
      grading = p.grading || ''
      const card = draw(p, live)
      grading = ''
      if (!card) continue
      box.append(card)
      if (live && !still()) {
        card.style.animationDelay = `${at}ms`
        let end = at + 160
        for (const n of card.querySelectorAll('[data-words]')) end = wordByWord(n, end)
        at = Math.min(end + 60, at + 1100)
      }
    }
  }

  // ------------------------------------------------ the cards
  const card = (kind, html = '') => {
    const d = document.createElement('div')
    d.className = `tu-card tu-${kind}`
    d.innerHTML = html
    return d
  }
  const words = (tag, cls, text) => {
    const n = document.createElement(tag)
    if (cls) n.className = cls
    n.dataset.words = ''
    n.translate = false
    return writeText(n, text)
  }
  const plain = (tag, cls, text) => {
    const n = document.createElement(tag)
    n.className = cls
    n.translate = false
    n.textContent = text
    return n
  }
  const row = (kind, icon, label, sub, run) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = `tu-card tu-row tu-${kind}`
    b.innerHTML = `<span class="tu-ico">${icon}</span><span class="tu-rt"></span>${I.go}`
    const rt = b.querySelector('.tu-rt')
    rt.append(label)
    if (sub) {
      const s = plain('small', '', '')
      writeText(s, sub)
      rt.append(s)
    }
    b.addEventListener('click', run)
    return b
  }
  const label = (text) => {
    const b = document.createElement('b')
    b.textContent = text
    return b
  }

  function draw(p, live) {
    if (p.kind === 'text') return words('p', 'tu-card tu-text', p.text)
    if (p.kind === 'question') {
      const d = card('question')
      d.append(words('p', '', p.text))
      return d
    }
    if (p.kind === 'hint') {
      const d = card('hint', `<span class="tu-ico">${I.hint}</span><div></div>`)
      if (p.title) d.lastChild.append(writeText(plain('h3', '', ''), p.title))
      d.lastChild.append(words('p', '', p.text))
      return d
    }
    if (p.kind === 'rule') {
      const d = card('rule')
      if (p.title) d.append(writeText(plain('h3', '', ''), p.title))
      const m = plain('div', 'tu-formula', p.latex)
      window.katex ? math(m, p.latex, true) : katex().then(() => math(m, p.latex, true)).catch(() => {})
      d.append(m)
      if (p.note) d.append(words('p', 'tu-sub', p.note))
      return d
    }
    if (p.kind === 'look') {
      const good = p.tone === 'good'
      const n = p.lines.length
      const d = card(`look ${p.tone}`, `<span class="tu-tag">${good ? I.good : I.look}<span></span></span>`)
      d.querySelector('.tu-tag > span').textContent = n > 1 ? t(good ? 'These {0} hold' : 'Look at these {0} again').replace('{0}', n) : t(good ? 'This holds' : 'Look here again')
      const list = n > 1 ? d.appendChild(document.createElement('ol')) : null
      for (const { quote, note } of p.lines) {
        const to = list ? list.appendChild(document.createElement('li')) : d
        const bare = !/\$/.test(quote) && /[\\^_=<>]/.test(quote) && !/\p{L}{4,}/u.test(quote.replace(/\\[a-zA-Z]+/g, ''))
        to.append(writeText(plain('blockquote', '', ''), bare ? `$${quote}$` : quote))
        if (note) to.append(words('p', '', note))
      }
      return d
    }
    if (p.kind === 'howto') {
      const d = card('howto')
      if (p.title) d.append(writeText(plain('h3', '', ''), p.title))
      const ol = document.createElement('ol')
      for (const s of p.steps) {
        const li = document.createElement('li')
        li.append(words('span', '', s))
        ol.append(li)
      }
      d.append(ol)
      return d
    }
    if (p.kind === 'tour') return tourCard(p)
    if (['graph', 'area', 'shift'].includes(p.kind)) return graphCard(p, live)
    if (p.kind === 'visual') return visualCard(p)
    if (p.kind === 'roots') return rootsCard(p, live)
    if (p.kind === 'solid') return solidCard(p, live)
    if (p.kind === 'spot') return spotLine(p, live)
    if (p.kind === 'typo') {
      const d = plain('p', 'tu-typo', '')
      d.append(plain('span', '', t('Small typo')), plain('s', '', p.wrong), plain('b', '', p.right))
      return d
    }
    if (p.kind === 'go') {
      if (p.open && live) setTimeout(() => act.go(p.place, p.point), 350)
      return row('go', p.open ? I.good : I.go, label(PLACE_NAME[p.place]), p.open ? t('I opened it for you') : '', () => act.go(p.place, p.point))
    }
    if (p.kind === 'task') {
      const x = taskRow(p.id)
      if (!x) return null
      const b = row('task', I.sheet, plain('b', '', x.name), p.note || x.state, () => act.task(p.id))
      b.querySelector('.tu-rt').after(plain('span', 'tu-score', x.score || ''))
      return b
    }
    if (p.kind === 'plan') return planCard(p)
    if (p.kind === 'next') {
      const d = document.createElement('div')
      d.className = 'tu-next'
      for (const s of p.say) {
        const b = plain('button', 'tu-chip', '')
        b.append(writeText(plain('span', '', ''), s))
        b.dataset.say = s // as it was written: a drawn formula does not read back as LaTeX
        b.type = 'button'
        b.dataset.tu = 'say'
        d.append(b)
      }
      return d
    }
    if (p.kind === 'sheet') return row('sheet', I.sheet, label('Formula sheet'), p.search, () => act.sheet(p.search))
    if (p.kind === 'setting') {
      const before = live ? act.setting(p.id, p.value) : null
      const d = card('setting', `<span class="tu-ico">${I.setting}</span><span class="tu-rt"><b>${SETTING_NAME[p.id]}</b><small>${VALUE_NAME[p.value]}</small></span>`)
      if (before && before !== p.value) {
        const b = document.createElement('button')
        b.type = 'button'
        b.className = 'btn small'
        b.textContent = 'Undo'
        b.addEventListener('click', () => {
          act.setting(p.id, before)
          d.querySelector('small').textContent = VALUE_NAME[before]
          b.remove()
        })
        d.append(b)
      }
      return d
    }
    if (p.kind === 'course') return courseCard(p, live)
    if (p.kind === 'insert') {
      const d = card('insert')
      const m = plain('div', 'tu-formula', p.latex)
      window.katex ? math(m, p.latex, true) : katex().then(() => math(m, p.latex, true)).catch(() => {})
      const b = document.createElement('button')
      b.type = 'button'
      b.className = 'btn small'
      b.innerHTML = `${I.put}<span>Put it in my answer</span>`
      b.addEventListener('click', () => {
        if (!act.insert(p.latex)) return
        b.disabled = true
        b.lastChild.textContent = 'It’s in your answer'
      })
      d.append(m, b)
      return d
    }
    return null
  }

  // a tour of a part of Desq: it begins when it is pressed, the chat makes room for it and is back when it ends
  let tour = null
  function tourCard(p) {
    const { name, stops } = TOURS[p.of]
    const d = card('tour', `<div class="tu-phead"><span class="tu-ico">${I.tour}</span><span class="tu-rt"><b></b><small></small></span></div><button type="button" class="btn primary"></button>`)
    const [title, facts, b] = ['b', 'small', 'button'].map((s) => d.querySelector(s))
    title.textContent = t(name)
    const paint = () => {
      facts.textContent = p.seen ? t('Seen') : t('{0} things to see').replace('{0}', stops.length)
      b.textContent = t(p.seen ? 'Show it again' : 'Show me')
      b.classList.toggle('primary', !p.seen)
    }
    b.addEventListener('click', () => {
      if (tour || !act.canTour(p.of)) return
      close()
      mate()?.close()
      el.classList.add('touring')
      tour = startTour(p.of, {
        to: act.tourTo, t, still, mark: ai() ? faceHtml(ai().who) : MARK,
        done: (finished) => {
          tour = null
          el.classList.remove('touring')
          if (finished) p.seen = true
          paint()
          keep()
          if (finished && shown) open()
        },
      })
    })
    paint()
    return d
  }

  // a session to say yes to. Once begun, the card follows the tasks: which are done, and one button to the next
  function planCard(p) {
    if (!p.ids.filter((id) => taskRow(id)).length) return null
    const d = card('plan', `<div class="tu-phead"><span class="tu-ico">${I.plan}</span><span class="tu-rt"><b translate="no"></b><small></small></span></div><div class="tu-plist"></div><div class="tu-pact"></div>`)
    const [title, facts, ul, acts] = ['b', 'small', '.tu-plist', '.tu-pact'].map((s) => d.querySelector(s))
    title.textContent = p.title || t('Plan me a session')
    const go = (id) => {
      if (phone()) close()
      act.task(id)
    }
    const choose = (v) => {
      v ? (p.chosen = v) : delete p.chosen
      keep()
      d.paint()
    }
    const button = (cls, text, run) => {
      const b = document.createElement('button')
      b.type = 'button'
      b.className = `btn ${cls}`
      b.textContent = text
      b.addEventListener('click', run)
      return b
    }
    let last = ''
    d.paint = () => {
      const rows = p.ids.map((id) => ({ id, ...act.taskRow(id) })).filter((x) => x.name)
      const here = where().id
      // drawn again only when something in it changed, so a button never changes under a press
      const now = JSON.stringify([rows, here, p.chosen])
      if (now === last) return
      if (last) ul.classList.add('still') // the rows come in one by one only the first time
      last = now
      const done = rows.filter((x) => x.done).length
      const all = done === rows.length
      d.dataset.chosen = p.chosen || ''
      facts.textContent = p.chosen === 'no' ? 'Put aside' : p.chosen ? t('{0} of {1} done').replace('{0}', done).replace('{1}', rows.length) : t('{0} tasks · about {1} min').replace('{0}', rows.length).replace('{1}', p.minutes)
      ul.replaceChildren(...rows.map((x) => {
        const b = document.createElement('button')
        b.type = 'button'
        b.className = `tu-prow${x.done ? ' done' : x.id === here ? ' here' : ''}`
        b.innerHTML = `<i aria-hidden="true">${x.done ? I.good : ''}</i>`
        b.append(plain('span', '', x.name), plain('em', '', x.score || ''))
        if (x.done) b.setAttribute('aria-label', `${x.name}, ${t('Done')}`)
        b.addEventListener('click', () => go(x.id))
        return b
      }))
      // the next one after the open one, or the first that is left
      const at = rows.findIndex((x) => x.id === here)
      const left = rows.filter((x) => !x.done && x.id !== here)
      const next = left.find((x) => rows.indexOf(x) > at) || left[0]
      if (p.chosen === 'no') acts.replaceChildren(button('ghost small', 'Bring it back', () => choose('')))
      else if (!p.chosen) acts.replaceChildren(button('primary', 'Start with the first', () => { choose('yes'); go((next || rows[0]).id) }), button('ghost', 'Not now', () => choose('no')))
      else if (all) acts.replaceChildren(plain('p', 'tu-pdone', t('All done. Good work.')))
      else acts.replaceChildren(...(next ? [button('primary', 'Next task', () => go(next.id))] : []))
    }
    d.paint()
    return d
  }

  function courseCard(p, live) {
    const c = courseOf(p.id)
    // one who recaps every course and asks about one of them is still recapping, unless they say that they are on it
    if (live && (!where().recap || saysCourse(chat.findLast((m) => m.role === 'user')?.text || ''))) act.course(c.id)
    const pr = act.progress(c.id)
    const R = 15.5
    const len = 2 * Math.PI * R
    const share = pr.total ? pr.done / pr.total : 0
    const d = card('coursecard', `<div class="tu-chead"><span><b translate="no">${c.id}</b><small translate="no">${esc(lang() === 'fi' ? c.fi : c.en)}</small></span><svg class="tu-ringp" viewBox="0 0 38 38" role="img" aria-label="${Math.round(share * 100)} %"><circle cx="19" cy="19" r="${R}"/>${share ? `<circle class="on" cx="19" cy="19" r="${R}" stroke-dasharray="${(len * share).toFixed(1)} ${len.toFixed(1)}"/>` : ''}<text x="19" y="22.5" text-anchor="middle">${pr.done}</text></svg></div>`)
    const ul = document.createElement('div')
    ul.className = 'tu-topics'
    // the ones begun and next up first; the rest behind one press
    const list = pr.topics
    list.forEach((x, i) => {
      const b = document.createElement(x.live ? 'button' : 'span')
      if (x.live) b.type = 'button'
      b.className = 'tu-topic'
      b.hidden = i >= 4
      b.style.setProperty('--p', x.total ? x.done / x.total : 0)
      b.innerHTML = `<span>${esc(x.title)}</span><i aria-hidden="true"><i></i></i><em>${x.live ? `${x.done}/${x.total}` : 'soon'}</em>`
      if (x.live) b.addEventListener('click', () => act.topic(x.id))
      ul.append(b)
    })
    d.append(ul)
    if (list.length > 4) {
      const more = document.createElement('button')
      more.type = 'button'
      more.className = 'tu-more'
      more.textContent = 'All topics'
      more.addEventListener('click', () => {
        for (const b of ul.children) b.hidden = false
        more.remove()
      })
      d.append(more)
    }
    return d
  }

  // one to three curves; dragging along them reads the values. An "area" has its area coloured, or bars that a slider makes
  // thinner, and a "shift" is one curve that a slider moves by C: neither shows a number, so neither gives a result away
  function graphCard(p, live) {
    const [area, shift] = [p.kind === 'area', p.kind === 'shift']
    const formulas = area ? [p.formula, p.minus].filter(Boolean) : shift ? [p.formula] : p.formulas
    const hue = area ? [0, 2] : [0, 1, 2]
    let fns
    try {
      fns = formulas.map(realFn)
    } catch {
      return p.note ? words('p', 'tu-card tu-text', p.note) : null
    }
    const d = card('graph', `<div class="tu-fig"><canvas tabindex="0" role="img"></canvas></div>${area && p.show === 'bars' ? `<label class="tu-lift"><span>Thinner bars</span><input type="range" min="3" max="60" value="5"></label>` : ''}${shift ? '<label class="tu-lift"><span>Move it with C</span><input type="range" min="-100" max="100" value="55"></label>' : ''}<div class="tu-keys"></div>`)
    const canvas = d.querySelector('canvas')
    const slide = d.querySelector('input')
    canvas.setAttribute('aria-label', formulas.join(', '))
    const keys = d.querySelector('.tu-keys')
    const reads = []
    formulas.forEach((f, i) => {
      const s = document.createElement('span')
      s.className = `tu-key k${hue[i]}`
      s.translate = false
      const m = document.createElement('span')
      let tex = f
      try {
        tex = C.toTex(C.parse(f.replace(/^\s*(?:y|[fgh]\s*\(\s*x\s*\))\s*=/, '').replace(/(?<![A-Za-z\\])x|x(?![A-Za-z])/g, 'z'))).replace(/(?<![A-Za-z\\])z(?![A-Za-z])/g, 'x')
      } catch {}
      if (shift) tex += ' + C'
      m.textContent = f
      window.katex ? math(m, tex) : katex().then(() => math(m, tex)).catch(() => {})
      s.append(m)
      if (!area && !shift) {
        const r = document.createElement('output')
        r.append(document.createElement('span'), document.createElement('span'))
        reads.push(r)
        s.append(r)
      }
      keys.append(s)
    })
    if (p.note) d.append(words('p', 'tu-sub', p.note))
    if (area) for (const [c, says] of p.show === 'bars' ? [['k0', 'Covered for sure'], ['k1', 'Not sure yet']] : p.minus ? [['k0', 'Blue curve on top'], ['k1', 'Purple curve on top']] : [['k0', 'Above the axis'], ['k1', 'Below the axis']]) keys.append(plain('span', `tu-key fill ${c}`, t(says)))
    // an area is seen with a little of the curve on both sides of its limits
    const room = area ? (p.to - p.from) * 0.18 : 0
    const [from, to] = [p.from - room, p.to + room]
    const [lo, hi] = (() => {
      const [a, b] = rangeOf(area && !p.minus ? [...fns, () => 0] : fns, from, to)
      return shift ? [a - (b - a) * 0.4, b + (b - a) * 0.4] : [a, b]
    })()
    const C0 = () => (slide.value / 100) * (hi - lo) * 0.22
    let at = shift ? p.from + (p.to - p.from) * 0.7 : null
    let grown = live && !still() ? 0 : 1
    // the numbers have as many decimals everywhere, and the room of the longest from the start: while the point slides,
    // nothing in the card moves but the point
    const [dx, dy] = [placesOf(to - from), placesOf(hi - lo)]
    reads.forEach((r, i) => {
      const at = Array.from({ length: 201 }, (_, n) => from + ((to - from) * n) / 200)
      roomFor(r.firstChild, at.map((x) => `(${sameLength(x, dx)}, `))
      roomFor(r.lastChild, at.map(fns[i]).filter(Number.isFinite).map((y) => `${sameLength(y, dy)})`))
    })
    // the picture without the point, kept so that a move of the pointer draws the point only
    let drawn = null
    const point = () => {
      if (!drawn) return
      const { w, h, k, X, Y, ink, tones, copy } = drawn
      const ctx = canvas.getContext('2d')
      ctx.clearRect(0, 0, w, h)
      ctx.drawImage(copy, 0, 0)
      if (at != null) {
        ctx.strokeStyle = ink
        ctx.lineWidth = k
        ctx.globalAlpha = 0.25
        ctx.beginPath()
        ctx.moveTo(X(at), 0)
        ctx.lineTo(X(at), h)
        ctx.stroke()
        ctx.globalAlpha = 1
      }
      fns.forEach((f, i) => {
        const y = at == null ? NaN : f(at)
        const there = Number.isFinite(y)
        write(reads[i].firstChild, there ? `(${sameLength(at, dx)}, ` : '')
        write(reads[i].lastChild, there ? `${sameLength(y, dy)})` : '')
        if (!there) return
        ctx.fillStyle = tones[i]
        ctx.beginPath()
        ctx.arc(X(at), Y(y), 4.5 * k, 0, 7)
        ctx.fill()
      })
    }
    const paint = () => {
      const box = fitCanvas(canvas)
      if (!box) return
      const { w, h, k } = box
      const ctx = canvas.getContext('2d')
      const col = screenColours(d)
      const X = (x) => ((x - from) / (to - from)) * w
      const Y = (y) => h - ((y - lo) / (hi - lo)) * h
      ctx.clearRect(0, 0, w, h)
      const sx = C.tickStep((to - from) / 2)
      const sy = C.tickStep((hi - lo) / 2)
      ctx.lineWidth = k
      ctx.strokeStyle = col.ink
      ctx.fillStyle = col.muted
      ctx.font = `${10.5 * k}px ${getComputedStyle(d).fontFamily}`
      const ax = Math.min(Math.max(Y(0), 0), h)
      const ay = Math.min(Math.max(X(0), 0), w)
      const lineAt = (a, b, c, e, o) => {
        ctx.globalAlpha = o
        ctx.beginPath()
        ctx.moveTo(a, b)
        ctx.lineTo(c, e)
        ctx.stroke()
        ctx.globalAlpha = 1
      }
      for (let i = Math.ceil(from / sx); i * sx <= to; i++) {
        const x = X(i * sx)
        lineAt(x, 0, x, h, 0.05)
        if (i && x > 12 * k && x < w - 12 * k) (ctx.textAlign = 'center'), ctx.fillText(C.fmtNum(i * sx, 3), x, Math.min(ax + 13 * k, h - 4 * k))
      }
      for (let i = Math.ceil(lo / sy); i * sy <= hi; i++) {
        const y = Y(i * sy)
        lineAt(0, y, w, y, 0.05)
        if (i && y > 12 * k && y < h - 8 * k) (ctx.textAlign = ay < 30 * k ? 'left' : 'right'), ctx.fillText(C.fmtNum(i * sy, 3), ay < 30 * k ? ay + 5 * k : ay - 5 * k, y + 3.5 * k)
      }
      lineAt(0, ax, w, ax, 0.4)
      lineAt(ay, 0, ay, h, 0.4)
      const cs = getComputedStyle(d)
      const tone = (i) => cs.getPropertyValue(`--k${i}`).trim() || col.ink
      ctx.lineJoin = ctx.lineCap = 'round'
      if (area) {
        ctx.save()
        ctx.beginPath()
        ctx.rect(0, 0, w * grown, h)
        ctx.clip()
        if (slide) {
          const rect = (b, y0, y1, c, o) => {
            ctx.fillStyle = tone(c)
            ctx.globalAlpha = o
            const gap = Math.min(k, X(b.x + b.w) / 8 - X(b.x) / 8)
            ctx.fillRect(X(b.x), Math.min(Y(y0), Y(y1)), X(b.x + b.w) - X(b.x) - gap, Math.abs(Y(y0) - Y(y1)))
          }
          for (const b of bars(fns[0], p.from, p.to, Number(slide.value))) {
            rect(b, 0, b.sure, 0, 0.32)
            for (const [y0, y1] of b.sure ? [[b.sure, b.sure > 0 ? b.hi : b.lo]] : [[0, b.hi], [0, b.lo]]) rect(b, y0, y1, 1, 0.42)
          }
        } else for (const { above, pts } of pieces(fns[0], fns[1] || (() => 0), p.from, p.to)) {
          ctx.fillStyle = tone(above ? 0 : 1)
          ctx.globalAlpha = 0.28
          ctx.beginPath()
          for (const [x, y] of pts) ctx.lineTo(X(x), Y(y))
          for (const [x, , y] of [...pts].reverse()) ctx.lineTo(X(x), Y(y))
          ctx.fill()
        }
        ctx.restore()
        for (const x of [p.from, p.to]) lineAt(X(x), 0, X(x), h, 0.28)
      }
      const curves = shift ? [...fns, (x) => fns[0](x) + C0()] : fns
      curves.forEach((f, i) => {
        ctx.strokeStyle = tone(shift ? 0 : hue[i])
        ctx.globalAlpha = shift && !i ? 0.3 : 1
        ctx.lineWidth = 2.4 * k
        ctx.beginPath()
        let pen = false
        let last = 0
        for (let px = 0; px <= w * grown; px += Math.max(1, k * 0.75)) {
          const y = Y(f(from + (px / w) * (to - from)))
          // a gap, or a jump over the whole height (a pole), lifts the pen
          if (!Number.isFinite(y) || (pen && Math.abs(y - last) > h * 1.5)) {
            pen = Number.isFinite(y)
            if (pen) ctx.moveTo(px, y)
          } else pen ? ctx.lineTo(px, y) : ctx.moveTo(px, y), (pen = true)
          last = y
        }
        ctx.stroke()
        ctx.globalAlpha = 1
      })
      if (shift && grown === 1) {
        // the same slope on both, at the same x
        const e = (to - from) / 2000
        const slope = (fns[0](at + e) - fns[0](at - e)) / (2 * e)
        ctx.lineWidth = k
        ctx.strokeStyle = col.ink
        lineAt(X(at), 0, X(at), h, 0.25)
        ctx.strokeStyle = ctx.fillStyle = tone(1)
        ctx.lineWidth = 2.4 * k
        if (Number.isFinite(slope)) for (const f of curves) {
          const [dx, dy] = [w / (to - from), (-slope * h) / (hi - lo)]
          const s = (34 * k) / Math.hypot(dx, dy)
          lineAt(X(at) - dx * s, Y(f(at)) - dy * s, X(at) + dx * s, Y(f(at)) + dy * s, 1)
          ctx.beginPath()
          ctx.arc(X(at), Y(f(at)), 4 * k, 0, 7)
          ctx.fill()
        }
      }
      if (!reads.length) return
      const copy = drawn?.copy || document.createElement('canvas')
      copy.width = w
      copy.height = h
      copy.getContext('2d').drawImage(canvas, 0, 0)
      drawn = { w, h, k, X, Y, copy, ink: col.ink, tones: fns.map((_, n) => tone(n)) }
      point()
    }
    // a mouse tells its place more often than the screen draws: once a frame is enough
    const move = shift ? paint : point
    let pointer = null
    let frame = 0
    const read = (e) => {
      pointer = e.clientX
      frame ||= requestAnimationFrame(() => {
        frame = 0
        const b = canvas.getBoundingClientRect()
        at = p.from + Math.min(1, Math.max(0, (pointer - b.left) / b.width)) * (p.to - p.from)
        move()
      })
    }
    slide?.addEventListener('input', paint)
    if (area) canvas.removeAttribute('tabindex')
    else {
      canvas.addEventListener('pointerdown', read)
      canvas.addEventListener('pointermove', (e) => (e.pointerType === 'mouse' || e.buttons) && read(e))
      if (!shift) canvas.addEventListener('pointerleave', () => {
        cancelAnimationFrame(frame)
        frame = 0
        at = null
        point()
      })
    }
    if (!area) canvas.addEventListener('keydown', (e) => {
      const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
      if (!by) return
      e.preventDefault()
      at = Math.min(p.to, Math.max(p.from, (at ?? (p.from + p.to) / 2) + (by * (p.to - p.from)) / 60))
      move()
    })
    new ResizeObserver(paint).observe(canvas)
    if (!grown) {
      // the curve is drawn from left to right, once
      let t0 = 0
      const step = (now) => {
        if (!canvas.isConnected) return
        t0 ||= now
        const s = Math.min(1, (now - t0 - 260) / 900)
        grown = s >= 1 ? 1 : s <= 0 ? 0.0001 : 1 - (1 - s) ** 3
        paint()
        if (s < 1) requestAnimationFrame(step)
      }
      requestAnimationFrame(step)
    }
    repaint.set(d, paint)
    return d
  }
  // "Part a of your task": the reply has moved to the task, and that part of the page lights up
  function spotLine(p, live) {
    if (!p.on || (live && !act.hasSpot(p.label))) return null
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'tu-spot'
    b.innerHTML = I.spot
    b.append(plain('span', '', p.label ? t('Part {0} of your task').replace('{0}', p.label) : t('Your task')))
    b.addEventListener('click', () => {
      if (getComputedStyle($('.tu-panel')).getPropertyValue('--tu-sheet').trim() === '1') close() // on a phone the chat covers the task
      act.spot(p.on, p.label)
    })
    if (live) setTimeout(() => act.spot(p.on, p.label, true), still() ? 0 : 450)
    return b
  }
  // the roots of a quadratic, in the plane they live in
  function rootsCard(p, live) {
    const d = card('roots', `<div class="tu-fig"><canvas tabindex="0" role="img"></canvas></div>
      <label class="tu-lift"><span>Lift the curve</span><input type="range" min="-45" max="45" value="0"></label>
      <div class="tu-keys"><span class="tu-key k0">Real x</span><span class="tu-key k2">Complex x</span><span class="tu-key k1 pt">Roots</span></div>`)
    if (p.note) d.append(words('p', 'tu-sub', p.note))
    repaint.set(d, drawRoots(d, p, { live, still, words: t }).paint)
    return d
  }
  function solidCard(p, live) {
    let f
    try {
      f = realFn(p.formula)
    } catch {
      return p.note ? words('p', 'tu-card tu-text', p.note) : null
    }
    const d = card('roots', `<div class="tu-fig"><canvas tabindex="0" role="img"></canvas></div>
      <label class="tu-lift"><span>Turn the curve</span><input type="range" min="0" max="100" value="100"></label>
      <label class="tu-lift k1"><span>Move the slice</span><input type="range" min="0" max="100" value="60"></label>`)
    if (p.note) d.append(words('p', 'tu-sub', p.note))
    repaint.set(d, drawSolid(d, f, p, { live, still, words: t }).paint)
    return d
  }
  // a small phase portrait (for "planes" too: the colours of the same function), and the way to the full page
  function visualCard(p) {
    let fn
    let tree
    try {
      tree = C.parse(p.formula)
      fn = C.compile(tree)
    } catch {
      return p.note ? words('p', 'tu-card tu-text', p.note) : null
    }
    const d = card('visual', `<div class="tu-fig sq"><canvas class="tu-base" aria-hidden="true"></canvas><canvas class="tu-over" tabindex="0" role="img"></canvas></div><p class="tu-cap"><span class="tu-vm" translate="no"></span><output translate="no"><span></span></output></p>`)
    const over = d.querySelector('.tu-over')
    over.setAttribute('aria-label', `f(z) = ${p.formula}`)
    const tex = `f(z) = ${C.toTex(tree)}`
    const m = d.querySelector('.tu-vm')
    m.textContent = tex
    window.katex ? math(m, tex) : katex().then(() => math(m, tex)).catch(() => {})
    const said = d.querySelector('output span')
    const view = { cx: 0, cy: 0, r: 2.4 }
    const value = (re, im) => `f = ${C.fmtComplex(Number(re.toFixed(2)), Number(im.toFixed(2)), 2, { fixed: true })}`
    const grid = Array.from({ length: 21 }, (_, n) => (n / 10 - 1) * view.r)
    roomFor(said, grid.flatMap((x) => grid.map((y) => fn.at(x, y)).filter((v) => v.every(Number.isFinite)).map((v) => value(...v))))
    let probe = null
    const paintOver = () => {
      const o = fitCanvas(over)
      if (o) phaseOverlay(over.getContext('2d'), o.w, o.k, view, screenColours(d), { probe })
    }
    const paint = () => {
      const base = d.querySelector('.tu-base')
      const b = fitCanvas(base, 3e5)
      if (!b) return
      const dark = document.documentElement.dataset.theme === 'dark'
      base.getContext('2d').putImageData(phaseRows(fn, view, b.w, 0, b.h, C.phaseLut(dark), {}, {}), 0, 0)
      paintOver()
    }
    attachPlane(over, {
      hover: (a) => {
        probe = { x: view.cx - view.r + a.x * 2 * view.r, y: view.cy + view.r - a.y * 2 * view.r }
        const [re, im] = fn.at(probe.x, probe.y)
        write(said, Number.isFinite(re) ? value(re, im) : '')
        paintOver()
      },
      reading: (on) => {
        if (on) return
        probe = null
        write(said, '')
        paintOver()
      },
    })
    if (p.note) d.append(words('p', 'tu-sub', p.note))
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'btn small'
    b.textContent = 'Open in Visualizers'
    b.addEventListener('click', () => act.visual(p.tab, p.formula))
    d.append(b)
    new ResizeObserver(paint).observe(d.querySelector('.tu-fig'))
    repaint.set(d, paint)
    return d
  }
  // the pictures follow the theme
  const repaint = new Map()
  new MutationObserver(() => repaint.forEach((paint, d) => (d.isConnected ? paint() : repaint.delete(d)))).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })

  // on: offered here at all (the setting, the server); held: an exam is running
  function sync({ on, held, bar }) {
    shown = on && !held
    if (shown && !el) build()
    if (!el) return
    if (!shown) magnet.letGo(), tour?.end(), close(), busy?.stop()
    if (!shown) pod.close(), wing?.shut()
    if (WING && !localStorage.getItem(PLACE_KEY) && !mate()?.column()) setPlace(home()) // its first place depends on the window
    el.classList.toggle('winged', winged())
    el.classList.toggle('hidden', !shown)
    el.classList.toggle('bar', Boolean(bar))
    document.body.classList.toggle('has-tutor', shown)
    wear()
    sees()
    if (!busy && [...missing].some((id) => act.taskRow(id))) missing.clear(), renderLog()
    for (const c of log().querySelectorAll('.tu-plan')) c.paint()
    if (shown && !chat.length && !busy && !own.talking() && !el.querySelector('.tu-courses')) {
      // the suggestions belong to where you are now
      const key = JSON.stringify([where().view, where().task, where().doc, where().course, where().recap])
      if (el.dataset.at !== key) (el.dataset.at = key), renderLog(), rotate()
    }
  }
  // chosen in the steps after sign-up (public/account.js): the face goes to the corner, then the chat opens and it begins
  function meet(who, from) {
    if (!el || !shown) return
    own.take(who)
    flyFace(who, from, $('.tu-slot'), still())
    setTimeout(() => {
      if (!shown) return
      open()
      own.begin()
    }, still() ? 0 : 1000)
  }
  return { sync, open, close, isOpen, settle, home, far, column: () => (isOpen() ? column() : null), meet, cheer, takeLook: () => (isOpen() ? send(t('Take a look')) : takeLook()), choose: () => (open(), own.choose()), about: () => (open(), own.about()), send: (text, low) => (open(), send(text, null, low)) }
}
