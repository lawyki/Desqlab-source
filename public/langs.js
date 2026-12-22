// The languages of the app, and the menu that chooses one. Every place that offers a language reads this list: the
// language button (Quick actions, the top bar, a task's toolbar), Settings, ⌘K and the public lobby pages.
//
// English is what Desq is written in. Finnish is written by hand (PACKS in public/i18n.js). The others (auto) are
// translated by the reader's own browser (public/mt.js) and offered only where it can. Task statements and the
// grader's feedback exist in English and Finnish: in every other language Desq works from the English ones.
import { canTranslate } from './mt.js'
import { holdScroll } from './holdscroll.js'

export const LANGS = [
  { id: 'en', name: 'English', english: 'English', note: 'Original' },
  { id: 'fi', name: 'Suomi', english: 'Finnish', note: 'Handcrafted' },
  { id: 'de', name: 'Deutsch', english: 'German', auto: true },
  { id: 'es', name: 'Español', english: 'Spanish', auto: true },
  { id: 'fr', name: 'Français', english: 'French', auto: true },
  { id: 'it', name: 'Italiano', english: 'Italian', auto: true },
  { id: 'nl', name: 'Nederlands', english: 'Dutch', auto: true },
  { id: 'pl', name: 'Polski', english: 'Polish', auto: true },
  { id: 'pt', name: 'Português', english: 'Portuguese', auto: true },
  { id: 'sv', name: 'Svenska', english: 'Swedish', auto: true },
  { id: 'uk', name: 'Українська', english: 'Ukrainian', auto: true },
  { id: 'zh', name: '中文', english: 'Chinese', auto: true },
  { id: 'ja', name: '日本語', english: 'Japanese', auto: true },
]
// the ones this browser can show
export const langs = () => LANGS.filter((l) => !l.auto || canTranslate())
export const cleanLang = (id) => (langs().some((l) => l.id === id) ? id : 'en')
export const langOf = (id) => LANGS.find((l) => l.id === cleanLang(id))
export const langName = (id) => langOf(id).name
// the language of the content that goes with it: statements, feedback, print
export const contentLang = (id) => (id === 'fi' ? 'fi' : 'en')
export function savedLang() {
  try {
    return cleanLang(localStorage.getItem('desq-lang'))
  } catch {
    return 'en'
  }
}

const TICK = '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"/></svg>'
const OPENER = '[popovertarget="lang-menu"]'

// one menu for every language button (a button with popovertarget="lang-menu"), in the top layer
export function initLangMenu({ current, pick }) {
  const menu = document.createElement('div')
  menu.id = 'lang-menu'
  menu.className = 'course-menu lang-menu'
  menu.popover = 'auto'
  menu.setAttribute('role', 'listbox')
  menu.setAttribute('aria-label', 'Language')
  document.body.append(menu)
  holdScroll(menu)
  const options = () => [...menu.querySelectorAll('[role="option"]')]
  const isOpen = () => menu.matches(':popover-open')
  let opener = null
  let within = '' // the box it stands in
  // the button that was pressed, found again when Quick actions has drawn itself anew meanwhile
  const button = () => (opener?.isConnected ? opener : document.querySelector(`${within} ${OPENER}`))
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.(OPENER)
    if (!b) return
    opener = b
    within = ['#qa-top', '.qa-grid', '#set-body', '.ribbon'].find((box) => b.closest(box)) || 'body'
  }, true)

  function draw() {
    const now = current()
    const row = (l) =>
      `<button type="button" role="option" tabindex="-1" data-lang="${l.id}" aria-selected="${l.id === now}"><span class="cm-n" lang="${l.id}" translate="no">${l.name}</span>${l.note ? `<span class="cm-c">${l.note}</span>` : ''}${TICK}</button>`
    const all = langs()
    const auto = all.filter((l) => l.auto)
    menu.innerHTML =
      all.filter((l) => !l.auto).map(row).join('') +
      (auto.length ? `<p class="lang-note" role="presentation">Translated by your browser</p>${auto.map(row).join('')}` : '<p class="lang-note" role="presentation">More languages in Chrome and Edge on a computer</p>')
  }
  // under the button, its edges inside the window; above it when there is no room below
  let at = null // where the button was then
  // as laid out: the press scales the button for a moment, and it springs back while the menu opens
  function box() {
    const b = button()
    const r = b?.getBoundingClientRect()
    if (!r) return null
    const left = (r.left + r.right - b.offsetWidth) / 2
    const top = (r.top + r.bottom - b.offsetHeight) / 2
    return { left, top, bottom: top + b.offsetHeight, width: b.offsetWidth }
  }
  function place() {
    const r = (at = box())
    if (!r) return
    const w = Math.max(232, r.width)
    const h = Math.min(420, menu.scrollHeight || 60 + 36 * langs().length)
    const up = r.bottom + 6 + h > innerHeight - 8 && r.top > innerHeight - r.bottom
    menu.style.width = `${w}px`
    menu.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.left))}px`
    menu.style.top = up ? 'auto' : `${r.bottom + 6}px`
    menu.style.bottom = up ? `${innerHeight - r.top + 6}px` : 'auto'
    menu.style.maxHeight = `${Math.min((up ? r.top : innerHeight - r.bottom) - 14, 420)}px`
  }
  menu.addEventListener('beforetoggle', (e) => {
    const open = e.newState === 'open'
    if (open) draw(), place()
    button()?.setAttribute('aria-expanded', String(open))
  })
  menu.addEventListener('toggle', (e) => {
    if (e.newState !== 'open') return
    place()
    ;(menu.querySelector('[aria-selected="true"]') || options()[0]).focus({ preventScroll: true })
  })
  menu.addEventListener('click', (e) => {
    const o = e.target.closest('[role="option"]')
    if (!o) return
    menu.hidePopover()
    if (o.dataset.lang !== current()) pick(o.dataset.lang)
    button()?.focus({ preventScroll: true })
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
  // what is under the menu moved away from it
  const away = (e) => {
    if (!isOpen() || menu.contains(e.target)) return
    const r = box()
    if (!r || !at || Math.abs(r.top - at.top) > 3 || Math.abs(r.left - at.left) > 3) menu.hidePopover()
  }
  addEventListener('scroll', away, { capture: true, passive: true })
  addEventListener('resize', () => isOpen() && menu.hidePopover())
}
