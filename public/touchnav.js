// Touch: the phone behaves like an app (page rules: touch.css). The task list is a sheet that is pulled down to close;
// reading down folds the bottom bar into one button; while the keyboard is up, the bottom bars step aside.
import { touchFirst } from './fullview.js'

const SLOP = 10 // px before a touch counts as a drag, and which way it goes

export function init({ phone, setSidebar }) {
  const body = document.body
  foldBar(phone)
  const side = document.getElementById('sidebar')
  const scrim = document.getElementById('side-scrim')
  if (!side || !('ontouchstart' in window)) return
  const isOpen = () => !body.classList.contains('sidebar-collapsed')

  // ---------------------------------------------------------------- the sheet
  let drag = null // { x0, y0, h, dy, t, v, decided, live }
  const place = (dy) => {
    // dy: how far the sheet is pulled down from fully open
    const y = Math.max(0, Math.min(drag.h, dy))
    side.style.transform = `translate3d(0, ${y}px, 0)`
    if (scrim) scrim.style.opacity = String(1 - y / drag.h)
  }
  const start = (e) => {
    if (!phone() || e.touches.length !== 1 || body.dataset.dragging) return
    const t = e.touches[0]
    if (!isOpen() || !(side.contains(e.target) || e.target === scrim)) return
    if (e.target.closest('input, textarea, [contenteditable]:not([contenteditable="false"])')) return
    // a list scrolled down scrolls back up first; only from its top does a pull move the sheet
    if (side.contains(e.target) && side.scrollTop > 0) return
    drag = { x0: t.clientX, y0: t.clientY, h: side.getBoundingClientRect().height || 500, dy: 0, t: e.timeStamp, v: 0, decided: false, live: false }
  }
  const move = (e) => {
    if (!drag) return
    const t = e.touches[0]
    const dx = t.clientX - drag.x0
    const dy = t.clientY - drag.y0
    if (!drag.decided) {
      if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return
      drag.decided = true
      // up is the list scrolling; sideways is nothing
      if (Math.abs(dx) > Math.abs(dy) || dy < 0) {
        drag = null
        return
      }
      drag.live = true
      body.classList.add('drawer-drag')
    }
    if (!drag.live) return
    e.preventDefault()
    const now = e.timeStamp
    drag.v = (dy - drag.dy) / Math.max(1, now - drag.t) // px per ms
    drag.dy = dy
    drag.t = now
    place(dy)
  }
  const end = () => {
    if (!drag) return
    const d = drag
    drag = null
    if (!d.live) return
    // a flick decides by its direction; a slow drag by where it was let go
    const open = Math.abs(d.v) > 0.35 ? d.v < 0 : d.dy < d.h * 0.3
    body.classList.remove('drawer-drag')
    // the release glides on from where the finger left it (the transition takes over from the inline place)
    requestAnimationFrame(() => {
      side.style.transform = ''
      if (scrim) scrim.style.opacity = ''
      if (!open) setSidebar(false)
    })
  }
  document.addEventListener('touchstart', start, { passive: true })
  document.addEventListener('touchmove', move, { passive: false })
  document.addEventListener('touchend', end, { passive: true })
  document.addEventListener('touchcancel', end, { passive: true })

  // ---------------------------------------------------------------- the keyboard
  // iOS keeps fixed bars in place when the keyboard comes up, so they would float over the writing: they step aside.
  const vv = window.visualViewport
  if (!vv) return
  const writing = () => {
    const a = document.activeElement
    return Boolean(a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) && !a.closest('.palette, .modal'))
  }
  let raf = 0
  const chat = () => {
    // over a tablet's keyboard the whole chat stays in sight, not only the line that is written in
    const root = document.documentElement
    const on = touchFirst() && vv.scale < 1.01 && window.innerHeight - vv.height > 120 && Boolean(document.activeElement?.closest?.('.tutor.open'))
    root.classList.toggle('kb-chat', on)
    if (!on) return
    root.style.setProperty('--kb', `${Math.max(0, window.innerHeight - vv.height - vv.offsetTop)}px`)
    root.style.setProperty('--seen', `${vv.height}px`)
  }
  const sync = () => {
    raf = 0
    chat()
    const up = phone() && writing() && vv.height < window.innerHeight * 0.8
    body.classList.toggle('kb-up', up)
  }
  const later = () => raf || (raf = requestAnimationFrame(sync))
  vv.addEventListener('resize', later)
  vv.addEventListener('scroll', later)
  document.addEventListener('focusin', later)
  document.addEventListener('focusout', () => setTimeout(later, 60))
}

// Down the page the bar folds into one button (html.bar-small); the first move up, the top or a tap opens it. Small moves
// and the bounce do nothing. The strip behind the clock has a colour only while the page is at its very top (.sky-edge, phone.css).
let opened = () => {}
// a page that opens, or comes back to the place it was left at, has the whole bar (app.js renderNav)
export const pageOpened = () => opened()
function foldBar(phone) {
  const root = document.documentElement
  const mini = document.getElementById('tb-mini')
  const cap = document.getElementById('tb-cap')
  const sky = document.getElementById('sky-edge')
  let last = 0
  let small = false
  let top = null
  let since = 0
  const set = (on) => {
    if (on === small) return
    root.classList.toggle('bar-small', (small = on))
    // what cannot be seen cannot be reached
    if (cap) cap.inert = on
    if (mini) mini.tabIndex = on ? 0 : -1
  }
  const edge = (y) => {
    const on = y < 2
    if (on !== top) sky?.classList.toggle('off', !(top = on))
  }
  const read = () => {
    if (!phone()) return set(false)
    const y = Math.max(0, Math.min(window.scrollY, root.scrollHeight - window.innerHeight))
    edge(y)
    if (y < 60 || performance.now() - since < 700) set(false)
    else if (Math.abs(y - last) < 6) return
    else set(y > last)
    last = y
  }
  edge(window.scrollY)
  addEventListener('scroll', read, { passive: true })
  addEventListener('resize', read, { passive: true })
  mini?.addEventListener('click', () => {
    set(false)
    // the page may still be gliding: this place counts as read
    last = window.scrollY + 40
  })
  opened = () => {
    since = performance.now()
    set(false)
  }
}
