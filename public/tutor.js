// Desqlab AI: the tutor in the bottom right corner. Three sizes of one thing:
//   the mark   a small round button that stays out of the way
//   the line   pointing at it (or tabbing to it) slides out a field to write in; a tap opens the chat at once
//   the chat   Enter opens a small panel at the side, over the page and never in its way
// A reply is a few designed cards (public/tutor-parts.js), not a text. What the tutor may say is decided on the
// server (server/tutor.mjs); this file draws it. The chat lives in this tab only (sessionStorage).
//
// Everything written by a person or the model goes in through textContent, KaTeX or esc().
import { cleanParts } from './tutor-parts.js'
import { COURSES, courseOf } from './courses.js'
import * as C from './cplx.js'
import { createMagnet } from './magnet.js'
import { attachPlane, fitCanvas, phaseRows, phaseOverlay, screenColours } from './vizui.js'
import { t } from './i18n.js'

const KEY = 'desq-tutor-chat'
const MAX_KEPT = 40
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const svg = (d) => `<svg class="ic" viewBox="0 0 16 16" aria-hidden="true">${d}</svg>`
const I = {
  send: svg('<path d="M8 13V3.5M4 7.2 8 3.2l4 4"/>'), stop: svg('<rect x="5" y="5" width="6" height="6" rx="1" fill="currentColor"/>'), close: svg('<path d="m4 4 8 8M12 4l-8 8"/>'),
  fresh: svg('<path d="M13 8a5 5 0 1 1-1.6-3.7M13 2.5v2.6h-2.6"/>'), hint: svg('<path d="M6 12.5h4M6.6 14.3h2.8M5.6 10.4C4.4 9.5 3.8 8.3 3.8 7a4.2 4.2 0 0 1 8.4 0c0 1.3-.6 2.5-1.8 3.4-.3.2-.4.5-.4.9v1.2H6v-1.2c0-.4-.1-.7-.4-.9z"/>'),
  look: svg('<circle cx="7" cy="7" r="4"/><path d="m10 10 3.5 3.5"/>'), good: svg('<path d="m3.5 8.5 3 3 6-7"/>'), go: svg('<path d="M3.5 8h9M8.8 4.3 12.5 8l-3.7 3.7"/>'),
  sheet: svg('<path d="M3.5 2.5h9v11h-9zM6 5.5h4M6 8h4M6 10.5h2.5"/>'), setting: svg('<path d="M2.5 5h7M12.5 5h1M2.5 11h1M6.5 11h7"/><circle cx="11" cy="5" r="1.5"/><circle cx="5" cy="11" r="1.5"/>'),
  put: svg('<path d="M8 2.5v7M5 6.8l3 3 3-3M3 13h10"/>'), plan: svg('<path d="M7 4h6.5M7 8h6.5M7 12h4"/><path d="m2.3 4 .9.9 1.6-1.8"/><circle cx="3.4" cy="8" r=".9"/><circle cx="3.4" cy="12" r=".9"/>'),
}
// the mark: seven dots, six round one. Idle they rest; thinking, they circle; checking, they close in on the middle
const MARK = `<svg class="tu-mark" viewBox="0 0 24 24" aria-hidden="true"><circle class="tu-mid" cx="12" cy="12" r="2.7"/><g class="tu-ring">${[0, 1, 2, 3, 4, 5].map((i) => `<circle style="--i:${i}" cx="${(12 + 7 * Math.sin((i * Math.PI) / 3)).toFixed(2)}" cy="${(12 - 7 * Math.cos((i * Math.PI) / 3)).toFixed(2)}" r="1.85"/>`).join('')}</g></svg>`

// the body of the button, drawn as a path so that it can bend (public/magnet.js); the second one is the light on its edge
const SKIN = '<svg class="tu-skin" viewBox="0 0 52 52" aria-hidden="true"><defs><linearGradient id="tu-sg" x1=".25" y1=".07" x2=".75" y2=".93"><stop class="a"/><stop class="b" offset=".62"/></linearGradient><linearGradient id="tu-se" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".5"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><path fill="url(#tu-sg)"/><path fill="none" stroke="url(#tu-se)"/></svg>'

const PLACE_NAME = { today: 'Today', lobbies: 'Lobbies', review: 'Review', progress: 'Progress', exams: 'Exams', visualizers: 'Visualizers', connections: 'Connections', settings: 'Settings', trash: 'Trash', help: 'How Desq works' }
const SETTING_NAME = { theme: 'Theme', lang: 'Language', motion: 'Animations', sidebar: 'Sidebar', focus: 'Focus', size: 'Page size', sheet: 'Formula sheet', tex: 'TeX beside the answer', space2: 'Two spaces open a formula', templates: 'Formula templates', latexsrc: 'LaTeX source of formulas', scroll: 'Free scrolling' }
const VALUE_NAME = { on: 'On', off: 'Off', light: 'Light', dark: 'Dark', system: 'System', en: 'English', fi: 'Suomi', 90: '90 %', 100: '100 %', 110: '110 %', 125: '125 %' }
const STAGE = { thinking: 'Thinking', checking: 'Checking that I don’t spoil it', again: 'Saying it another way' }

// ---------------------------------------------------------------- what to ask: suggestions for where you are
// where: { task, doc, course, member }. The course ones come from the courses of the notebook, or from all of them.
export function promptsFor(where, turn = 0) {
  const c = courseOf(where.course)
  if (where.doc) return [t('Is the order of this clear?'), t('What is missing here?'), t('Help me explain this step'), t('How do I add a graph?')]
  if (where.task) return [t('Where do I start?'), t('Is my last line right?'), t('Show me what this looks like'), t('Which rule do I need here?'), t('I’m stuck on this')]
  const some = where.courses?.length ? where.courses : ['MAA2', 'MAA5', 'MAA6', 'FY4', 'MAA3', 'MAA7']
  const pick = (i) => some[(turn + i) % some.length]
  if (c) return [t('What should I do next in {0}?').replace('{0}', c.id), t('Plan me a session'), t('Continue where I left off'), t('Quiz me on {0}').replace('{0}', c.id), t('How far am I in {0}?').replace('{0}', c.id), t('Which topic is hardest for me?')]
  return [t('I’m on {0}').replace('{0}', pick(0)), t('Plan me a session'), t('Continue where I left off'), t('Help me with {0}').replace('{0}', pick(1)), t('How do I connect Google Drive?'), t('Draw the graph of sin 2x')]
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
// ask(body, onEvent, signal): sends a message; context(text): what is on the page now
export function createTutor({ ask, context, where, act, katex, phone, still, touch, lang }) {
  let chat = load()
  let el = null
  let busy = null // { stop } while a reply is on its way
  let shown = true
  let turn = Math.floor(Date.now() / 6e4)
  let spin = 0
  let restFocus = null
  let magnet = null
  const missing = new Set() // tasks of the chat's cards that are not here (yet): after a reload the chat is drawn first
  const taskRow = (id) => act.taskRow(id) || (missing.add(id), null)
  const $ = (s) => el.querySelector(s)

  function load() {
    try {
      return (JSON.parse(sessionStorage.getItem(KEY)) || []).map((m) => (m.role === 'user' ? { role: 'user', text: String(m.text || '') } : { role: 'assistant', parts: cleanParts(m.parts) })).filter((m) => m.text || m.parts?.length)
    } catch {
      return []
    }
  }
  function keep() {
    chat = chat.slice(-MAX_KEPT)
    try {
      chat.length ? sessionStorage.setItem(KEY, JSON.stringify(chat)) : sessionStorage.removeItem(KEY)
    } catch {}
  }

  function build() {
    el = document.createElement('div')
    el.id = 'tutor'
    el.className = 'tutor'
    el.innerHTML = `
      <form class="tu-line" aria-label="Desqlab AI">
        <span class="tu-ask"><input type="text" name="q" autocomplete="off" maxlength="2000" enterkeyhint="send" aria-label="Ask Desqlab AI" /><span class="tu-ph" aria-hidden="true"></span></span>
        <button type="button" class="tu-bubble" aria-label="Desqlab AI" aria-expanded="false" aria-controls="tu-panel">${SKIN}${MARK}</button>
      </form>
      <section class="tu-panel" id="tu-panel" role="dialog" aria-label="Desqlab AI" inert>
        <header class="tu-head">
          <span class="tu-face">${MARK}</span>
          <span class="tu-name"><b translate="no">Desqlab AI</b><small>Hints, never answers</small></span>
          <button type="button" class="ibtn" data-tu="fresh" aria-label="Start a new chat">${I.fresh}</button>
          <button type="button" class="ibtn" data-tu="close" aria-label="Close the chat">${I.close}</button>
        </header>
        <div class="tu-log" role="log" aria-live="polite" tabindex="0" aria-label="The chat"></div>
        <form class="tu-write">
          <div class="tu-sees" hidden><span>This:</span><b translate="no"></b></div>
          <div class="tu-field"><textarea name="q" rows="1" maxlength="4000" enterkeyhint="send" aria-label="Write to Desqlab AI"></textarea><button type="submit" class="tu-send" aria-label="Send">${I.send}${I.stop}</button></div>
          <p class="tu-note">An AI, and it can be wrong. It reads the task you have open.</p>
        </form>
      </section>`
    document.body.append(el)
    const line = $('.tu-line')
    const input = line.elements.q
    let away = 0
    const peek = (on) => {
      clearTimeout(away)
      if (on && (phone() || isOpen())) return
      if (on) el.classList.add('peek')
      // a slip of the pointer does not close it, and words already written keep it open
      else away = setTimeout(() => !line.contains(document.activeElement) && !input.value && el.classList.remove('peek'), 320)
    }
    line.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && peek(true))
    line.addEventListener('pointerleave', () => peek(false))
    line.addEventListener('focusin', (e) => e.target.matches(':focus-visible') && peek(true))
    line.addEventListener('focusout', () => peek(false))
    $('.tu-bubble').addEventListener('click', () => open({ text: input.value }))
    line.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      input.value = ''
      document.activeElement.blur()
      el.classList.remove('peek')
    })
    line.addEventListener('submit', (e) => {
      e.preventDefault()
      const text = input.value.trim()
      input.value = ''
      open()
      if (text) send(text, input)
    })
    input.addEventListener('input', () => line.classList.toggle('has', Boolean(input.value)))

    const write = $('.tu-write')
    const area = write.elements.q
    area.addEventListener('input', grow)
    // Enter sends, Shift+Enter is a new line; the Enter that ends a composed character (IME) does neither
    area.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.shiftKey || e.isComposing || e.keyCode === 229) return
      e.preventDefault()
      if (!busy) write.requestSubmit()
    })
    write.addEventListener('submit', (e) => {
      e.preventDefault()
      if (busy) return busy.stop()
      const text = area.value.trim()
      if (!text) return area.focus()
      area.value = ''
      grow()
      send(text)
    })
    $('.tu-panel').addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      close()
    })
    $('.tu-panel').addEventListener('click', (e) => {
      const b = e.target.closest('[data-tu]')
      if (!b) return
      const what = b.dataset.tu
      if (what === 'close') close()
      else if (what === 'fresh') fresh()
      else if (what === 'say') {
        send(b.dataset.say || b.textContent, b)
        // the button goes away, so the keys go to the field (Esc still closes the chat)
        if (!touch()) $('.tu-write textarea').focus({ preventScroll: true })
      }
      else if (what === 'courses') pickCourse()
      else if (what === 'again') retry()
    })
    magnet = createMagnet({ line, button: $('.tu-bubble'), off: () => !shown || isOpen() || still(), calm: () => el.classList.contains('peek') })
    renderLog()
    rotate()
    setInterval(() => !document.hidden && shown && rotate(), 5200)
  }
  function grow() {
    const a = $('.tu-write textarea')
    if (CSS.supports('field-sizing', 'content')) return
    a.style.height = 'auto'
    a.style.height = `${Math.min(a.scrollHeight, 132)}px`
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
  function open({ text = '' } = {}) {
    if (!el || isOpen()) return
    magnet.letGo()
    restFocus = document.activeElement?.closest?.('#tutor') ? null : document.activeElement
    el.classList.remove('peek')
    el.classList.add('open')
    $('.tu-panel').inert = false
    $('.tu-line').inert = true
    $('.tu-bubble').setAttribute('aria-expanded', 'true')
    katex().catch(() => {})
    sees()
    if (!chat.length) renderLog()
    const a = $('.tu-write textarea')
    if (text) a.value = text
    // on a phone the keyboard waits until the field is tapped, so the suggestions can be read
    if (!touch()) a.focus({ preventScroll: true })
    bottom(true)
  }
  function close() {
    if (!isOpen()) return
    el.classList.remove('open')
    $('.tu-panel').inert = true
    $('.tu-line').inert = false
    $('.tu-bubble').setAttribute('aria-expanded', 'false')
    if (restFocus?.isConnected && restFocus !== document.body) restFocus.focus({ preventScroll: true })
    else document.activeElement?.blur()
  }
  function fresh() {
    busy?.stop()
    chat = []
    keep()
    renderLog()
    if (!touch()) $('.tu-write textarea').focus()
  }
  // the task that "this" means
  function sees() {
    if (!el) return
    const name = where().name
    $('.tu-write textarea').placeholder = t(name ? 'Ask, or just say “this”' : 'Ask anything')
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
    d.innerHTML = `<span class="tu-face big">${MARK}</span><h2>${w.task ? 'What’s in the way?' : 'What are you working on?'}</h2><div class="tu-chips">${list.slice(0, 3).map((p) => `<button type="button" class="tu-chip" data-tu="say" data-say="${esc(p)}" translate="no"><span class="tu-in">${esc(p)}</span></button>`).join('')}${w.doc || w.task ? '' : '<button type="button" class="tu-chip quiet" data-tu="courses">Choose your course</button>'}</div>`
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
    const group = (name, list) => `<div class="tu-cgroup"><h3>${name}</h3><div>${list.map((c) => `<button type="button" class="tu-course" data-tu="say" data-say="${esc(t('I’m on {0}').replace('{0}', c.id))}" translate="no"><b>${c.id}</b><small>${esc(lang() === 'fi' ? c.fi : c.en)}</small></button>`).join('')}</div></div>`
    d.innerHTML = `<div class="tu-card tu-courses">${group('Mathematics', COURSES.filter((c) => c.id.startsWith('M')))}${group('Physics', COURSES.filter((c) => c.id.startsWith('F')))}</div>`
    log().replaceChildren(d)
    log().scrollTop = 0
  }

  async function send(text, from = null) {
    if (busy) return
    text = text.trim().slice(0, 4000)
    if (!text) return
    const place = (from || $('.tu-field')).getBoundingClientRect()
    if (!chat.length || log().querySelector('.tu-start, .tu-courses')) log().replaceChildren()
    chat.push({ role: 'user', text })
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
    wait.innerHTML = `<span class="tu-face">${MARK}</span><span class="tu-stage"></span>`
    log().append(wait)
    const stage = (s) => {
      wait.dataset.stage = s
      swap(wait.querySelector('.tu-stage'), t(STAGE[s] || STAGE.thinking))
    }
    stage('thinking')
    bottom()
    try {
      let parts = null
      const body = { messages: chat.slice(-12), ...(await context(chat.at(-1).text)) }
      await ask(body, (e) => {
        if (e.stage) stage(e.stage)
        if (e.error) throw new Error(e.error)
        if (e.parts) parts = cleanParts(e.parts)
      }, stop.signal)
      if (!parts?.length) throw new Error('Desqlab AI could not answer. Try again.')
      await Promise.race([katex().catch(() => {}), new Promise((r) => setTimeout(r, 2500))])
      if (busy !== mine) return
      chat.push({ role: 'assistant', parts })
      keep()
      wait.remove()
      addReply(parts, { live: true })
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
  function writeText(node, text) {
    String(text).split(/(\$\$[^$]+\$\$|\$[^$\n]+\$)/).forEach((piece, i) => {
      if (i % 2) {
        const s = document.createElement('span')
        s.className = 'tu-m'
        const tex = piece.replace(/^\$+|\$+$/g, '')
        s.textContent = tex
        node.append(s)
        window.katex ? math(s, tex) : katex().then(() => math(s, tex)).catch(() => {})
      } else node.append(piece)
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
    let at = 0
    for (const p of parts) {
      const card = draw(p, live)
      if (!card) continue
      box.append(card)
      if (live && !still()) {
        card.style.animationDelay = `${at}ms`
        let end = at + 160
        for (const n of card.querySelectorAll('[data-words]')) end = wordByWord(n, end)
        at = Math.min(end + 60, at + 1100)
      }
    }
    if (live) {
      // the start of the reply stays in view, also when it is taller than the chat
      const l = log()
      const top = box.offsetTop - 12
      l.scrollTo({ top: Math.min(l.scrollHeight - l.clientHeight, Math.max(top - 60, 0)), behavior: still() ? 'instant' : 'smooth' })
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
      if (p.title) d.lastChild.append(plain('h3', '', p.title))
      d.lastChild.append(words('p', '', p.text))
      return d
    }
    if (p.kind === 'rule') {
      const d = card('rule')
      if (p.title) d.append(plain('h3', '', p.title))
      const m = plain('div', 'tu-formula', p.latex)
      window.katex ? math(m, p.latex, true) : katex().then(() => math(m, p.latex, true)).catch(() => {})
      d.append(m)
      if (p.note) d.append(words('p', 'tu-sub', p.note))
      return d
    }
    if (p.kind === 'look') {
      const good = p.tone === 'good'
      const d = card(`look ${p.tone}`, `<span class="tu-tag">${good ? I.good : I.look}<span>${good ? 'This holds' : 'Look here again'}</span></span>`)
      const q = plain('blockquote', '', '')
      const bare = !/\$/.test(p.quote) && /[\\^_=<>]/.test(p.quote) && !/\p{L}{4,}/u.test(p.quote.replace(/\\[a-zA-Z]+/g, ''))
      writeText(q, bare ? `$${p.quote}$` : p.quote)
      d.append(q)
      if (p.note) d.append(words('p', '', p.note))
      return d
    }
    if (p.kind === 'howto') {
      const d = card('howto')
      if (p.title) d.append(plain('h3', '', p.title))
      const ol = document.createElement('ol')
      for (const s of p.steps) {
        const li = document.createElement('li')
        li.append(words('span', '', s))
        ol.append(li)
      }
      d.append(ol)
      return d
    }
    if (p.kind === 'graph') return graphCard(p, live)
    if (p.kind === 'visual') return visualCard(p)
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
        const b = plain('button', 'tu-chip', s)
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
    if (live) act.course(c.id)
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

  // one to three curves; dragging along them reads the values
  function graphCard(p, live) {
    let fns
    try {
      fns = p.formulas.map(realFn)
    } catch {
      return p.note ? words('p', 'tu-card tu-text', p.note) : null
    }
    const d = card('graph', `<div class="tu-fig"><canvas tabindex="0" role="img"></canvas></div><div class="tu-keys"></div>`)
    const canvas = d.querySelector('canvas')
    canvas.setAttribute('aria-label', p.formulas.join(', '))
    const keys = d.querySelector('.tu-keys')
    const reads = []
    p.formulas.forEach((f, i) => {
      const s = document.createElement('span')
      s.className = `tu-key k${i}`
      s.translate = false
      const m = document.createElement('span')
      let tex = f
      try {
        tex = C.toTex(C.parse(f.replace(/^\s*(?:y|[fgh]\s*\(\s*x\s*\))\s*=/, '').replace(/(?<![A-Za-z\\])x|x(?![A-Za-z])/g, 'z'))).replace(/(?<![A-Za-z\\])z(?![A-Za-z])/g, 'x')
      } catch {}
      m.textContent = f
      window.katex ? math(m, tex) : katex().then(() => math(m, tex)).catch(() => {})
      const r = document.createElement('output')
      reads.push(r)
      s.append(m, r)
      keys.append(s)
    })
    if (p.note) d.append(words('p', 'tu-sub', p.note))
    const [lo, hi] = rangeOf(fns, p.from, p.to)
    let at = null
    let grown = live && !still() ? 0 : 1
    const paint = () => {
      const box = fitCanvas(canvas)
      if (!box) return
      const { w, h, k } = box
      const ctx = canvas.getContext('2d')
      const col = screenColours(d)
      const X = (x) => ((x - p.from) / (p.to - p.from)) * w
      const Y = (y) => h - ((y - lo) / (hi - lo)) * h
      ctx.clearRect(0, 0, w, h)
      const sx = C.tickStep((p.to - p.from) / 2)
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
      for (let i = Math.ceil(p.from / sx); i * sx <= p.to; i++) {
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
      ctx.lineJoin = ctx.lineCap = 'round'
      fns.forEach((f, i) => {
        ctx.strokeStyle = cs.getPropertyValue(`--k${i}`).trim() || col.ink
        ctx.lineWidth = 2.4 * k
        ctx.beginPath()
        let pen = false
        let last = 0
        for (let px = 0; px <= w * grown; px += Math.max(1, k * 0.75)) {
          const y = Y(f(p.from + (px / w) * (p.to - p.from)))
          // a gap, or a jump over the whole height (a pole), lifts the pen
          if (!Number.isFinite(y) || (pen && Math.abs(y - last) > h * 1.5)) {
            pen = Number.isFinite(y)
            if (pen) ctx.moveTo(px, y)
          } else pen ? ctx.lineTo(px, y) : ctx.moveTo(px, y), (pen = true)
          last = y
        }
        ctx.stroke()
      })
      if (at != null) {
        lineAt(X(at), 0, X(at), h, 0.25)
        fns.forEach((f, i) => {
          const y = f(at)
          reads[i].textContent = Number.isFinite(y) ? `(${C.fmtNum(at, 2)}, ${C.fmtNum(y, 2)})` : ''
          if (!Number.isFinite(y)) return
          ctx.fillStyle = cs.getPropertyValue(`--k${i}`).trim() || col.ink
          ctx.beginPath()
          ctx.arc(X(at), Y(y), 4.5 * k, 0, 7)
          ctx.fill()
        })
      } else reads.forEach((r) => (r.textContent = ''))
    }
    const read = (e) => {
      const b = canvas.getBoundingClientRect()
      at = p.from + Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)) * (p.to - p.from)
      paint()
    }
    canvas.addEventListener('pointerdown', read)
    canvas.addEventListener('pointermove', (e) => (e.pointerType === 'mouse' || e.buttons) && read(e))
    canvas.addEventListener('pointerleave', () => ((at = null), paint()))
    canvas.addEventListener('keydown', (e) => {
      const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
      if (!by) return
      e.preventDefault()
      at = Math.min(p.to, Math.max(p.from, (at ?? (p.from + p.to) / 2) + (by * (p.to - p.from)) / 60))
      paint()
    })
    new ResizeObserver(paint).observe(canvas)
    if (!grown) {
      // the curve is drawn from left to right, once
      let t0 = 0
      const step = (now) => {
        if (!canvas.isConnected) return
        t0 ||= now
        const s = Math.min(1, (now - t0 - 260) / 900)
        grown = s <= 0 ? 0.0001 : 1 - (1 - s) ** 3
        paint()
        if (s < 1) requestAnimationFrame(step)
        else grown = 1
      }
      requestAnimationFrame(step)
    }
    repaint.set(d, paint)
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
    const d = card('visual', `<div class="tu-fig sq"><canvas class="tu-base" aria-hidden="true"></canvas><canvas class="tu-over" tabindex="0" role="img"></canvas></div><p class="tu-cap"><span class="tu-vm" translate="no"></span><output translate="no"></output></p>`)
    const over = d.querySelector('.tu-over')
    over.setAttribute('aria-label', `f(z) = ${p.formula}`)
    const tex = `f(z) = ${C.toTex(tree)}`
    const m = d.querySelector('.tu-vm')
    m.textContent = tex
    window.katex ? math(m, tex) : katex().then(() => math(m, tex)).catch(() => {})
    const out = d.querySelector('output')
    const view = { cx: 0, cy: 0, r: 2.4 }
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
        out.textContent = Number.isFinite(re) ? `f = ${C.fmtComplex(re, im, 2)}` : ''
        paintOver()
      },
      reading: (on) => {
        if (on) return
        probe = null
        out.textContent = ''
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
  function sync({ on, held }) {
    shown = on && !held
    if (shown && !el) build()
    if (!el) return
    if (!shown) magnet.letGo(), close(), busy?.stop()
    el.classList.toggle('hidden', !shown)
    document.body.classList.toggle('has-tutor', shown)
    sees()
    if (!busy && [...missing].some((id) => act.taskRow(id))) missing.clear(), renderLog()
    for (const c of log().querySelectorAll('.tu-plan')) c.paint()
    if (shown && !chat.length && !busy && !el.querySelector('.tu-courses')) {
      // the suggestions belong to where you are now
      const key = JSON.stringify([where().task, where().doc, where().course])
      if (el.dataset.at !== key) (el.dataset.at = key), renderLog(), rotate()
    }
  }
  return { sync, open, close, isOpen, send: (text) => (open(), send(text)) }
}
