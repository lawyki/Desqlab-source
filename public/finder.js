// The notebook's finder: the task search and the course picker side by side in one bar of the sidebar. The one under
// the pointer (or in use) widens and the other folds to its icon; with the pointer away they share the bar evenly
// (the widths are CSS, the end of craft.css). The courses open in a menu of the app's own, in the top layer so the
// sidebar's scrolling never cuts it off.
import { holdScroll } from './holdscroll.js'

const $ = (s) => document.querySelector(s)
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const TICK = '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"/></svg>'

export function initFinder({ onCourse }) {
  const bar = $('#finder')
  const btn = $('#course-filter')
  const label = $('#course-now')
  const menu = $('#course-menu')
  holdScroll(menu)
  const options = () => [...menu.querySelectorAll('[role="option"]')]
  const isOpen = () => btn.getAttribute('aria-expanded') === 'true'

  // under the bar and as wide as it; above it when the window ends too soon
  let at = null // where the bar was then
  function place() {
    const r = (at = bar.getBoundingClientRect())
    const below = innerHeight - r.bottom - 18
    const up = below < 180 && r.top > below
    menu.style.left = `${r.left}px`
    menu.style.width = `${r.width}px`
    menu.style.top = up ? 'auto' : `${r.bottom + 6}px`
    menu.style.bottom = up ? `${innerHeight - r.top + 6}px` : 'auto'
    menu.style.maxHeight = `${Math.min(340, up ? r.top - 18 : below)}px`
  }
  menu.addEventListener('beforetoggle', (e) => {
    const open = e.newState === 'open'
    btn.setAttribute('aria-expanded', String(open))
    if (open) place()
  })
  menu.addEventListener('toggle', (e) => {
    if (e.newState === 'open') (menu.querySelector('[aria-selected="true"]') || options()[0])?.focus()
  })
  menu.addEventListener('click', (e) => {
    const o = e.target.closest('[role="option"]')
    if (!o) return
    menu.hidePopover()
    onCourse(o.dataset.course)
  })
  menu.addEventListener('keydown', (e) => {
    const all = options()
    const i = all.indexOf(document.activeElement)
    const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: all.length - 1 }[e.key]
    if (to !== undefined) {
      e.preventDefault()
      all[Math.max(0, Math.min(all.length - 1, to))].focus()
    } else if (e.key === 'Tab') menu.hidePopover()
  })
  btn.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' || isOpen()) return
    e.preventDefault()
    menu.showPopover()
  })
  // the bar moved away from under the menu (something else that scrolls, or a list that got shorter, leaves it open)
  const away = (e) => {
    if (!isOpen() || (e && menu.contains(e.target))) return
    const r = bar.getBoundingClientRect()
    if (Math.abs(r.top - at.top) > 1 || Math.abs(r.left - at.left) > 1 || Math.abs(r.width - at.width) > 1) menu.hidePopover()
  }
  addEventListener('scroll', away, { capture: true, passive: true })
  addEventListener('resize', () => isOpen() && (away(), isOpen() && place()))

  let drawn = ''
  // courses: [{ name, sets }], in order; current: the chosen course or ''
  return function render(courses, current) {
    const now = JSON.stringify([courses, current])
    if (now === drawn) return
    drawn = now
    btn.classList.toggle('hidden', !courses.length)
    btn.classList.toggle('chosen', Boolean(current))
    if (!courses.length && isOpen()) menu.hidePopover()
    label.textContent = current || 'All courses'
    const row = (value, name, sets) =>
      `<button type="button" role="option" tabindex="-1" data-course="${esc(value)}" aria-selected="${value === current}"><span class="cm-n">${esc(name)}</span>${sets ? `<span class="cm-c" aria-hidden="true">${sets}</span>` : ''}${TICK}</button>`
    menu.innerHTML = row('', 'All courses') + courses.map((c) => row(c.name, c.name, c.sets)).join('')
  }
}
