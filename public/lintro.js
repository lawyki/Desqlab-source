// A lobby's first visit in three short steps (what it is, why it matters, where it is used), and the same with more depth
// on its page. The words and icons are in lobbyintros.js: for anyone, exact, short, no hype. Formulas stand between $ signs (texmath.js).

import { t } from './i18n.js'
import { richTag, texReady } from './texmath.js'
import { ICONS, INTROS } from './lobbyintros.js'

const iconHtml = (id, k) => `<svg viewBox="0 0 48 48" aria-hidden="true">${ICONS[id]?.[k] || ''}</svg>`

export const has = (id) => !!INTROS[id]

// a text in the app's language with its formulas set as LaTeX; "7 %" stays on one line (a formula always does)
const words = (s, cls) => richTag(s.replace(/(\d) (%)/g, '$1\u00a0$2'), 'p', `class="${cls}"`)

// which introductions this browser has shown: ids with spaces between them, or "all" (none are shown on their own)
const KEY = 'desq-lobby-intros'
const shown = () => (localStorage.getItem(KEY) || '').split(' ').filter(Boolean)
export function seen(id) {
  try {
    const s = shown()
    return s.includes('all') || s.includes(id)
  } catch {
    return true // no storage: better never than every time
  }
}
function markSeen(id) {
  try {
    if (!seen(id)) localStorage.setItem(KEY, [...shown(), id].join(' '))
  } catch {}
}

// the lobbies whose page has been open in this browser: the first way into any other leads to its page
const VISITS = 'desq-lobby-visits'
const visits = () => (localStorage.getItem(VISITS) || '').split(' ').filter(Boolean)
export function visited(id) {
  try {
    return seen(id) || visits().includes(id)
  } catch {
    return true
  }
}
export function markVisited(id) {
  try {
    if (!visits().includes(id)) localStorage.setItem(VISITS, [...visits(), id].join(' '))
  } catch {}
}

// the section on the lobby page, under the band
export function sectionHtml(id, esc) {
  const x = INTROS[id]
  if (!x) return ''
  return `<section class="lx-about" aria-label="About this lobby">
    ${words(x.lead, 'lx-lead')}
    <div class="lx-cols"><div><p class="eyebrow">What it is and how you use it</p>${words(x.body, 'lx-body')}</div>
    <div><p class="eyebrow">Where it is used</p><ul class="lx-chips">${x.used.map((u) => `<li>${esc(u)}</li>`).join('')}</ul></div></div>
    <details class="lx-src"><summary>Sources</summary><ol translate="no">${x.sources.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></details>
  </section>`
}

// Another place opens while it is up (⌘K works over it): it goes, so that place is not behind it.
let closeOpen = null
export const leave = () => closeOpen?.()

// the three steps, over the lobby. `look` gives the lobby's lit band: { cls, style, art }.
export function open(id, { title, look, esc, skip = 'Skip, show the lobby' }) {
  const x = INTROS[id]
  if (!x || document.querySelector('.lx')) return
  const steps = [{ title, text: x.what }, { title: 'Why it matters', text: x.why }, { title: 'Where it is used', chips: x.used }]
  const last = steps.length - 1
  const el = document.createElement('dialog') // a real dialog: focus stays inside, and goes back when it closes
  el.className = 'lx'
  el.setAttribute('aria-labelledby', 'lx-h')
  el.innerHTML = `<div class="lx-spot"><div class="lx-card" tabindex="-1">
    <div class="lx-top aband ${look.cls}" style="${look.style}">${look.art}<span class="dots" aria-hidden="true"></span><span class="lx-tile" aria-hidden="true"></span></div>
    <div class="lx-in"><div class="lx-say" aria-live="polite"><p class="lx-n eyebrow"></p><h2 id="lx-h"></h2><div class="lx-mid"></div></div>
    <div class="lx-dots" aria-hidden="true">${steps.map(() => '<i></i>').join('')}</div>
    <button type="button" class="btn primary lx-next"></button><div class="lx-foot"><button type="button" class="lx-skip">${esc(skip)}</button></div></div></div></div>`
  const q = (s) => el.querySelector(s)
  const midHtml = (s) => (s.chips ? `<ul class="lx-chips">${s.chips.map((u) => `<li>${esc(u)}</li>`).join('')}</ul>` : words(s.text, 'lx-t'))
  // The first two steps share one height (the taller text), the last is as low as its chips: the card glides between.
  // Measured in the page, so another language or a narrow phone gets its own heights.
  const fit = () => {
    const mid = q('.lx-mid')
    const probe = document.createElement('div')
    probe.className = 'lx-mid lx-probe'
    mid.after(probe)
    const hs = steps.map((s) => {
      probe.innerHTML = midHtml(s)
      const texts = document.createTreeWalker(probe, NodeFilter.SHOW_TEXT) // what the page's language makes of it
      while (texts.nextNode()) if (!texts.currentNode.parentElement.closest('.mx')) texts.currentNode.data = t(texts.currentNode.data)
      return probe.offsetHeight
    })
    probe.remove()
    mid.style.height = (i === last ? hs[last] : Math.max(...hs.slice(0, last))) + 'px'
  }
  let i = -1
  let swap = 0
  // what the step says, and its icon drawn stroke by stroke
  const say = () => {
    const s = steps[i]
    q('.lx-tile').innerHTML = iconHtml(id, i)
    for (const n of q('.lx-tile').querySelectorAll('path:not([stroke-dasharray]), [stroke]:not(path)')) {
      n.setAttribute('pathLength', '1')
      n.classList.add('lx-draw')
    }
    q('.lx-n').textContent = `${i + 1} of ${steps.length}`
    q('#lx-h').textContent = s.title
    q('.lx-mid').innerHTML = midHtml(s)
    el.classList.remove('lx-leave')
  }
  const show = (k) => {
    const first = i < 0
    el.style.setProperty('--lx-dir', k < i ? -1 : 1)
    el.style.setProperty('--lx-i', k) // the band's planes drift a little with each step
    i = k
    el.classList.toggle('lx-end', i === last) // the last step opens the lobby anyway: no Skip beside it
    q('.lx-skip').disabled = i === last
    el.querySelectorAll('.lx-dots i').forEach((d, j) => d.classList.toggle('on', j === i))
    q('.lx-next').innerHTML = `<span>${i < last ? 'Next' : esc(`Open ${title}`)}</span><span aria-hidden="true">→</span>`
    fit()
    clearTimeout(swap)
    if (first) return say()
    el.classList.remove('lx-opening')
    el.classList.add('lx-leave') // the old words go first, then the new ones come
    swap = setTimeout(say, 130)
  }
  let closing = false
  const close = () => {
    if (closing) return
    closing = true
    closeOpen = null
    clearTimeout(swap)
    markSeen(id) // once it has been closed, so a visit cut short shows it again
    window.removeEventListener('popstate', close)
    window.removeEventListener('resize', fit)
    const gone = () => {
      el.close()
      el.remove()
    }
    fold(el).then(gone, gone)
  }
  q('.lx-next').addEventListener('click', () => (i < last ? show(i + 1) : close()))
  q('.lx-skip').addEventListener('click', close)
  el.addEventListener('click', (e) => (e.target === el || e.target.className === 'lx-spot') && close())
  el.addEventListener('cancel', (e) => {
    e.preventDefault()
    close()
  })
  el.addEventListener('keydown', (e) => {
    if (e.target.closest('.palette')) return // ⌘K opened over it (palette.js)
    e.stopPropagation() // the app's own shortcuts wait
    if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') q('.lx-next').click()
    else if (e.key === 'ArrowRight' && i < last) show(i + 1)
    else if (e.key === 'ArrowLeft' && i > 0) show(i - 1)
  })
  window.addEventListener('popstate', close)
  window.addEventListener('resize', fit)
  document.body.appendChild(el)
  closeOpen = close
  el.showModal()
  show(0)
  texReady(() => el.isConnected && !closing && fit()) // the formulas' letters are here: their own widths
  unfold(el)
  q('.lx-card').focus({ preventScroll: true }) // not the button: its focus ring would show at once. Enter goes on
}

// ---- it opens out of "About this lobby" and closes back into it: shut, it is only its lit band, and the rest unfolds
// under that.
const OUT = 'cubic-bezier(0.16, 1, 0.3, 1)' // --out in motion.css
const RISE = 'cubic-bezier(0.32, 0, 0.08, 1)' // a softer start, so it is seen leaving the button
const PRESS = 'cubic-bezier(0.3, 0, 0.2, 1)' // --press
const still = () => document.documentElement.classList.contains('dq-still') || matchMedia('(prefers-reduced-motion: reduce)').matches

// where the shut card (its band alone, `box` wide and `band` high) sits in the button. No button in view: a little
// smaller, in its own place.
function inDoor(box, band) {
  const door = document.querySelector('#lobby-view:not(.hidden) [data-lintro]')
  const d = door?.getClientRects().length ? door.getBoundingClientRect() : null
  if (!d || d.bottom < 0 || d.top > innerHeight) return 'translate(0px, 12px) scale(0.9)'
  const k = d.width / box.width
  return `translate(${d.left + d.width / 2 - box.left - box.width / 2}px, ${d.top + d.height / 2 - box.top - (band * k) / 2}px) scale(${k})`
}
// the card's place is held at its full size while the card itself is lower
function hold(el) {
  const card = el.querySelector('.lx-card')
  const spot = card.parentElement
  const box = spot.getBoundingClientRect()
  const band = el.querySelector('.lx-top').offsetHeight
  spot.style.height = box.height + 'px'
  return { card, spot, box, band }
}
function unfold(el) {
  if (still()) return
  const { card, spot, box, band } = hold(el)
  el.classList.add('lx-opening') // the words and the icon wait for the card (craft.css)
  const anims = [
    el.animate({ opacity: [0, 1] }, { duration: 360, easing: 'ease-out', pseudoElement: '::before' }), // the veil over the lobby
    card.animate({ transform: [inDoor(box, band), 'none'] }, { duration: 600, easing: RISE }),
    card.animate({ opacity: [0, 1] }, { duration: 120, easing: 'ease-out' }),
    card.animate({ height: [band + 'px', box.height + 'px'] }, { duration: 620, delay: 260, easing: OUT, fill: 'backwards' }),
  ]
  el.lxOpening = anims
  Promise.all(anims.map((a) => a.finished)).then(() => (spot.style.height = ''), () => {}) // closed before it was open: fold() goes on from there
}
function fold(el) {
  if (still()) return Promise.resolve()
  // from wherever the opening had come to
  const now = getComputedStyle(el.querySelector('.lx-card'))
  const from = { transform: now.transform, height: now.height, veil: getComputedStyle(el, '::before').opacity }
  const { card, box, band } = hold(el)
  for (const a of el.lxOpening || []) a.cancel()
  el.classList.add('lx-out')
  const end = { fill: 'both' }
  return Promise.all([
    card.animate({ height: [from.height, band + 'px'] }, { duration: 260, easing: PRESS, ...end }),
    card.animate({ transform: [from.transform, inDoor(box, band)] }, { duration: 320, delay: 150, easing: PRESS, ...end }),
    card.animate({ opacity: [1, 0] }, { duration: 110, delay: 360, easing: 'ease-in', ...end }),
    el.animate({ opacity: [from.veil, 0] }, { duration: 320, delay: 150, easing: 'ease-in-out', pseudoElement: '::before', ...end }),
  ].map((a) => a.finished))
}
