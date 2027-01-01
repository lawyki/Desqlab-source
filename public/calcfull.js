// The calculator and its spreadsheet (public/calcui.js) over the whole window, as the graph and figure builders. It is
// the same window at another size: its section moves out of the answer into a layer over the page and back, with all
// that is written in it. Its picture stays in the answer and is saved as in the small window.

import { strayKey } from './builderkeys.js'
import { hold } from './fullview.js'
import { still } from './motion.js'

export const KEY = 'desq-calc-size'
export const CHOICES = ['last', 'small', 'full']
// { lines, sheet: what Settings say, was: { lines, sheet }: true when it was last left in the full screen }
const START = { lines: 'small', sheet: 'last', was: { lines: false, sheet: true } }
const read = () => {
  try {
    const x = JSON.parse(localStorage.getItem(KEY) || '{}')
    return { ...START, ...x, was: { ...START.was, ...x.was } }
  } catch {
    return START
  }
}
const write = (x) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(x))
  } catch {}
}
export const choice = (tab) => (CHOICES.includes(read()[tab]) ? read()[tab] : START[tab])
export const choose = (tab, v) => write({ ...read(), [tab]: v })
export const opensFull = (tab) => (choice(tab) === 'last' ? Boolean(read().was[tab]) : choice(tab) === 'full')
const remember = (tab, on) => {
  const x = read()
  write({ ...x, was: { ...x.was, [tab]: on } })
}

// from one place to another by a transform alone
function fly(el, rect, away, after = () => {}) {
  const r = el.getBoundingClientRect()
  if (still() || !rect?.width || !r.width || rect.bottom < 0 || rect.top > innerHeight) return after()
  const there = { transform: `translate(${rect.left - r.left}px, ${rect.top - r.top}px) scale(${rect.width / r.width}, ${rect.height / r.height})`, opacity: 0 }
  const here = { transform: 'none', opacity: 1 }
  const move = el.animate(away ? [here, there] : [there, here], { duration: away ? 260 : 320, easing: away ? 'cubic-bezier(0.5, 0, 0.3, 1)' : 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: away ? 'forwards' : 'none' })
  move.onfinish = after
}

// root: the window; tab(): which one is open; focus(): puts the cursor back; resized(on): its size changed; shown(modal):
// it fills the window now
export function frame(root, { tab, focus, resized, shown }) {
  const doc = root.ownerDocument
  const win = doc.defaultView
  let modal = null
  let release = null
  let home = null // where it stands in the answer
  const move = (to) => {
    const had = root.contains(doc.activeElement)
    if (to.moveBefore && root.isConnected) to.moveBefore(root, null) // keeps the focus and the scroll
    else to.append(root)
    return had
  }
  const stray = (e) => {
    if (strayKey(e, modal)) focus() // the key itself then goes to where the cursor is
  }
  // Tab goes round in the window
  const round = (e) => {
    if (e.key !== 'Tab' || e.defaultPrevented) return
    const all = [...root.querySelectorAll('button, input, select, textarea')].filter((x) => !x.disabled && (x.offsetParent || x.tagName === 'TEXTAREA') && !x.closest('[hidden]'))
    if (e.target !== (e.shiftKey ? all[0] : all.at(-1))) return
    e.preventDefault()
    ;(e.shiftKey ? all.at(-1) : all[0]).focus()
  }
  function layer() {
    modal = doc.createElement('div')
    modal.className = 'fig-modal cas-modal'
    modal.addEventListener('dq-history', (e) => e.target === modal && root.dispatchEvent(new win.CustomEvent('dq-history', { detail: e.detail })))
    modal.addEventListener('keydown', round)
    win.addEventListener('keydown', stray, true)
    doc.body.append(modal)
    doc.documentElement.classList.add('fig-open')
    release = hold(modal)
    root.setAttribute('role', 'dialog')
    root.setAttribute('aria-modal', 'true')
  }
  function off() {
    win.removeEventListener('keydown', stray, true)
    doc.documentElement.classList.remove('fig-open')
    release?.()
    home.classList.remove('cas-away')
    root.querySelector('.tp-show')?.remove()
    const was = modal
    modal = null
    was.classList.add('closing')
    was.inert = true
    return was
  }
  return {
    on: () => Boolean(modal),
    // from: where it grows out of
    fill(from = root.getBoundingClientRect(), keep = true) {
      if (modal) return
      home = root.parentNode
      home.classList.add('cas-away')
      layer()
      const had = move(modal)
      root.classList.add('full')
      root.style.cssText = ''
      if (keep) remember(tab(), true)
      resized(true)
      shown(modal)
      if (had || !keep) focus()
      fly(root, from, false)
    },
    // back into its place in the answer
    shrink() {
      if (!modal) return
      const ghost = doc.createElement('div')
      ghost.className = 'cas-ghost'
      modal.prepend(ghost)
      const had = move(home)
      const was = off()
      root.classList.remove('full')
      root.removeAttribute('role')
      root.removeAttribute('aria-modal')
      remember(tab(), false)
      resized(false)
      fly(ghost, root.getBoundingClientRect(), true, () => was.remove())
      if (had) focus()
    },
    // it is closed: the window lands on its picture, once that stands there
    leave(img) {
      if (!modal) return false
      remember(tab(), true)
      const was = off()
      const gone = () => was.remove()
      let tries = 0
      const look = () => {
        const r = (img() || null)?.getBoundingClientRect()
        if (r?.width > 20 && r.height > 20) return fly(root, r, true, gone)
        if (++tries > 8) return setTimeout(gone, 150)
        requestAnimationFrame(look)
      }
      requestAnimationFrame(look)
      setTimeout(gone, 700) // a page in the background draws no frames
      return true
    },
  }
}
