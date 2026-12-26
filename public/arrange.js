// Arrange: the layout mode (design approved 2026-12-18: https://claude.ai/artifact/3JhCYQGXZ5wu54zvzfrXLq).
// The icon left of the moon opens it. The side panels and the main column are resized with dotted handles, the
// panels (Navigation, Notebook, Connected, Checks and grading, Formula sheet, Quick actions) are moved between the
// left and the right dock, stacked or put together as tabs, removed and added back. Navigation, Connected and Quick
// actions can show icons only; a left dock thinner than 176 px shows every panel as icons in one column.
// Quick actions are toggles pinned from ⌘K to the top bar or to the Quick actions panel.
//
// Out of the box nothing changes: until the layout differs from the default, the page keeps its own DOM. Only a
// changed layout (or Arrange itself) wraps the sidebar's parts in panels and adds the right dock. Windows of 1280 px
// and narrower (tablets, phones: the results are a tab there) always get the default layout.
// The layout is saved in this browser at once and, for a notebook on a server (signed in, or this computer's
// Desq), in the account (/api/prefs), so it follows the reader to every device.

import { langs, langName } from './langs.js'
import { holdScroll } from './holdscroll.js'

const LKEY = 'desq-layout'
const WIDE_Q = '(min-width: 1281px)'
export const DEF = { L: 252, R: 380, P: 860 }
const LIM = { L: [72, 396], R: [288, 516], P: [648, 1200] } // every limit is on the lattice
const STEP = { L: 12, R: 12, P: 24 } // the half-lattice; the column grows on both sides, so 24
const NARROW = 176 // a left dock thinner than this shows icons only
const HEAVY_MIN = 216 // a dock holding Checks or the Formula sheet stays at least this wide
const PANELS = ['nav', 'notebook', 'connected', 'checks', 'formulas', 'quick']
const NAMES = { nav: 'Navigation', notebook: 'My notebook', connected: 'Connected', checks: 'Checks and grading', formulas: 'Formula sheet', quick: 'Quick actions' }
const SHORT = { nav: 'Navigation', notebook: 'My notebook', connected: 'Connected', checks: 'Checks', formulas: 'Formulas', quick: 'Quick' }
const HEAVY = { checks: 1, formulas: 1 }
// in Assembly the right panel holds the parts to place, not checks: it says so
const inAsm = () => document.body.dataset.space === 'assembly'
const nameOf = (id) => (id === 'checks' && inAsm() ? 'Parts to place' : NAMES[id])
const shortOf = (id) => (id === 'checks' && inAsm() ? 'Parts' : SHORT[id])
function renameForSpace() {
  if (!sec.checks) return
  sec.checks.querySelector('.pn-name').textContent = nameOf('checks')
  sec.checks.setAttribute('aria-label', nameOf('checks'))
  document.querySelectorAll('.pg-tab[data-tab="checks"]').forEach((t) => (t.textContent = shortOf('checks')))
}
const ICONABLE = { nav: 1, connected: 1, quick: 1 }
const GROW = { notebook: 1, checks: 1, formulas: 1 }
const TUCKABLE = { formulas: 1 } // can be put fully out of view outside Arrange, and come back where it was
const NAV_NAMES = { lobbies: 'Lobbies', review: 'Review', progress: 'Progress', exams: 'Exams', visualizers: 'Visualizers', about: 'How it works' }

// the quick actions: the drawn icons (16 px box, 1.5 stroke); what they do comes from app.js (hooks.quick)
export const ACTIONS = [
  { id: 'tex', label: 'TeX beside the answer', short: 'TeX beside', keys: '', d: 'M2.5 3.5h11v9h-11zM8 3.5v9M10.6 6.3 9.6 8l1 1.7M12 6.3l1 1.7-1 1.7M4 6.5h2.5M4 9h2', words: 'latex side by side source column answer view split mirror code tex' },
  { id: 'focus', label: 'Focus: hide both side panels', short: 'Focus', keys: '', d: 'M2.5 6V4a1.5 1.5 0 0 1 1.5-1.5h2M10 2.5h2A1.5 1.5 0 0 1 13.5 4v2M13.5 10v2a1.5 1.5 0 0 1-1.5 1.5h-2M6 13.5H4A1.5 1.5 0 0 1 2.5 12v-2', words: 'focus zen full width hide sidebar panels distraction' },
  { id: 'sheet', label: 'Formula sheet', short: 'Formulas', keys: 'F', d: 'M4 2.5h6l2.5 2.5v8.5H4zM6.5 7h3.5M6.5 9.5h3.5', words: 'formulas maol table tables taulukko taulukot kaava kaavat constants vakiot' },
  // the language opens a menu (public/langs.js); its id is from when it was a Finnish switch, and saved layouts hold it
  { id: 'fi', menu: 'lang-menu', label: 'Language', short: 'Language', keys: '', d: 'M2.5 4h6.5M5.75 2.5V4M4 4c.5 2.4 2 4.2 4.5 5.2M7.5 4c-.5 2.4-2 4.2-4.5 5.2M9 13.5 11.25 8l2.25 5.5M9.7 11.8h3.1', words: 'language languages en fi suomi english finnish statement kieli app menus' },
  { id: 'space', label: 'Two spaces open a formula', short: 'Two spaces', keys: '', d: 'M2.5 9v2.5h4.5V9M9 9v2.5h4.5V9M5 5.5h6', words: 'double space formula typing shortcut ctrl e' },
  { id: 'guide', label: 'Marking guidelines', short: 'Guidelines', keys: '', d: 'M3 4.5h1.2M3 8h1.2M3 11.5h1.2M6.5 4.5h6.5M6.5 8h6.5M6.5 11.5h4', words: 'marking guidelines rubric points answer key' },
  // shortcuts: places and actions, for the top bar only (⌘K has them already as commands)
  { id: 'new', go: true, label: 'New task', short: 'New', keys: '', d: 'M8 3.5v9M3.5 8h9', words: 'new task page document blank' },
  { id: 'review', go: true, label: 'Open Review', short: 'Review', keys: '', d: 'M12.8 6.2A5 5 0 1 0 13 9.5M13 3v3.2h-3.2', words: 'review again skills' },
  { id: 'progress', go: true, label: 'Open Progress', short: 'Progress', keys: '', d: 'M3.5 12.5V9M8 12.5V4M12.5 12.5V7', words: 'progress map stats' },
  { id: 'viz', go: true, label: 'Open Visualizers', short: 'Visualizers', keys: '', d: 'M8 2.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 1 0 0-11M2.5 8h11M8 2.5c-2 2.6-2 8.4 0 11M8 2.5c2 2.6 2 8.4 0 11', words: 'visualizers phase portrait planes complex' },
]
const TOGGLES = ACTIONS.filter((a) => !a.go)

// in ⌘K each toggle says what it will do
const CMD = {
  tex: (on) => (on ? 'Hide the LaTeX beside the answer' : 'Show the LaTeX beside the answer'),
  focus: (on) => (on ? 'Leave focus: bring the side panels back' : 'Focus: hide both side panels'),
  sheet: (on) => (on && !formulasDocked() ? 'Close the formula sheet' : 'Formula sheet'),
  space: (on) => (on ? 'Two spaces open a formula: turn off' : 'Two spaces open a formula: turn on'),
  guide: (on) => (on ? 'Hide the marking guidelines' : 'Show the marking guidelines'),
}

const $ = (s, r = document) => r.querySelector(s)
const clamp = (v, [lo, hi]) => Math.max(lo, Math.min(hi, v))
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const wide = () => matchMedia(WIDE_Q).matches
const svg = (d, cls = 'ic') => `<svg class="${cls}" viewBox="0 0 16 16" aria-hidden="true"><path d="${d}"/></svg>`
const GRIP_DOTS = '<svg class="ar-dots" viewBox="0 0 10 16" aria-hidden="true"><circle cx="3" cy="4" r="1.2"/><circle cx="7" cy="4" r="1.2"/><circle cx="3" cy="8" r="1.2"/><circle cx="7" cy="8" r="1.2"/><circle cx="3" cy="12" r="1.2"/><circle cx="7" cy="12" r="1.2"/></svg>'
const ICON_ONLY = 'M2.5 4a1.5 1.5 0 0 1 1.5-1.5h1.5A1.5 1.5 0 0 1 7 4v1.5A1.5 1.5 0 0 1 5.5 7H4a1.5 1.5 0 0 1-1.5-1.5zM9 4a1.5 1.5 0 0 1 1.5-1.5H12A1.5 1.5 0 0 1 13.5 4v1.5A1.5 1.5 0 0 1 12 7h-1.5A1.5 1.5 0 0 1 9 5.5zM2.5 10.5A1.5 1.5 0 0 1 4 9h1.5A1.5 1.5 0 0 1 7 10.5V12a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 12zM9 10.5A1.5 1.5 0 0 1 10.5 9H12a1.5 1.5 0 0 1 1.5 1.5V12a1.5 1.5 0 0 1-1.5 1.5h-1.5A1.5 1.5 0 0 1 9 12z'

// ---------------------------------------------------------------- the layout record
export function defaultLayout() {
  return { v: 1, L: null, R: null, P: null, left: [['nav'], ['notebook'], ['connected']], right: [['checks']], removed: ['formulas', 'quick'], nav: [], icons: {}, active: {}, last: {}, top: [], panel: ['tex', 'sheet', 'fi', 'guide'], tucked: [], at: '' }
}
// every panel exactly once (left, right or removed); Checks and grading is never removed; sizes in range
export function normalize(x) {
  const d = defaultLayout()
  if (!x || typeof x !== 'object') return d
  const seen = new Set()
  const groups = (gs) =>
    (Array.isArray(gs) ? gs : [])
      .map((g) => (Array.isArray(g) ? g : []).filter((id) => PANELS.includes(id) && !seen.has(id) && seen.add(id)))
      .filter((g) => g.length)
  const out = { ...d, left: groups(x.left), right: groups(x.right) }
  out.removed = (Array.isArray(x.removed) ? x.removed : []).filter((id) => PANELS.includes(id) && id !== 'checks' && !seen.has(id) && seen.add(id))
  for (const id of PANELS) if (!seen.has(id)) (id === 'checks' ? out.right : out.removed).push(...(id === 'checks' ? [[id]] : [id]))
  for (const k of ['L', 'R', 'P']) out[k] = typeof x[k] === 'number' && isFinite(x[k]) ? clamp(Math.round(x[k]), LIM[k]) : null
  out.nav = (Array.isArray(x.nav) ? x.nav : []).filter((id) => id in NAV_NAMES)
  out.icons = {}
  for (const id of Object.keys(ICONABLE)) if (x.icons?.[id]) out.icons[id] = true
  out.active = x.active && typeof x.active === 'object' ? { ...x.active } : {}
  out.last = x.last && typeof x.last === 'object' ? { ...x.last } : {}
  const acts = ACTIONS.map((a) => a.id)
  out.top = [...new Set((Array.isArray(x.top) ? x.top : []).filter((id) => acts.includes(id)))]
  out.panel = Array.isArray(x.panel) ? [...new Set(x.panel.filter((id) => acts.includes(id) && !ACTIONS.find((a) => a.id === id).go))] : d.panel
  // a docked panel put out of view (its close button, or F for the Formula sheet); it keeps its place in the dock
  out.tucked = (Array.isArray(x.tucked) ? x.tucked : []).filter((id, i, a) => TUCKABLE[id] && a.indexOf(id) === i)
  out.at = typeof x.at === 'string' ? x.at : ''
  // a heavy panel never sits in a thin dock
  if (out.L != null && out.L < HEAVY_MIN && out.left.flat().some((id) => HEAVY[id])) out.L = HEAVY_MIN
  return out
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
// the page keeps its own DOM while the panels are where they always were
export function plainStructure(l) {
  const d = defaultLayout()
  return !(l.L != null && l.L < NARROW) && same(l.left, d.left) && same(l.right, d.right) && same([...l.removed].sort(), [...d.removed].sort()) && !l.nav.length && !Object.keys(l.icons).length
}

// ---------------------------------------------------------------- state
let H = null // hooks from app.js
let lay = defaultLayout()
let arranging = false
let built = false
let focusOn = false
let collapsedBefore = false
let leftBefore = '' // the left dock as Arrange found it
const sec = {} // panel sections, made once
const parts = {} // the page's own nodes in each panel
let dockR = null
let stash = null
let ui = null // the Arrange overlay
let quickBox = null
let topBox = null
let origin = null // where the moved nodes came from, to put them back
let saveTimer = null
let syncing = null
const sp = { L: { x: DEF.L, v: 0, t: DEF.L }, R: { x: DEF.R, v: 0, t: DEF.R }, P: { x: DEF.P, v: 0, t: DEF.P } }
let raf = 0
let lastT = 0
let resizing = null
let drag = null

// the main column, as wide as it is drawn: out of the box a page is at most 1080 px, and never wider than #main
function availP() {
  const m = document.getElementById('main')
  if (!m) return DEF.P
  const cs = getComputedStyle(m)
  return Math.max(320, m.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight))
}
// the column itself: the paper of a task (at most 800 px out of the box), the page of any other view (1080 px)
function colEl() {
  const m = document.getElementById('main')
  if (!m) return null
  const ed = m.querySelector(':scope > .editor-view:not(.hidden)')
  if (ed) return ed.querySelector('.page')
  return [...m.children].find((n) => !n.classList.contains('hidden') && n.offsetParent && n.getBoundingClientRect().width > 50) || null
}
const natural = () => Math.round(Math.min(colEl()?.closest('.editor-view') ? 800 : 1080, availP()))
const val = (k) => (lay[k] == null ? (k === 'P' ? natural() : DEF[k]) : lay[k])
let pAnim = false // the column glides back to its natural width after Reset

// Each world keeps its own layout: Mathematics, Physics and Assembly (lawyki, 2026-12-21). With "Layout per lobby" on
// in Settings, a lobby keeps its own too. Mathematics stays under the old key, so a layout made before carries over.
// A world arranged for the first time starts from the layout you were just using, so nothing jumps.
export const PER_LOBBY_KEY = 'desq-layout-per-lobby'
export const perLobby = () => {
  try {
    return localStorage.getItem(PER_LOBBY_KEY) === '1'
  } catch {
    return false
  }
}
function scopeNow() {
  const lobby = perLobby() ? H?.lobby?.() : null
  return lobby ? 'lobby:' + lobby : document.body.dataset.space || 'math'
}
let scope = 'math'
const keyOf = (sc) => (sc === 'math' ? LKEY : LKEY + ':' + sc)
function readScope(sc) {
  try {
    const raw = JSON.parse(localStorage.getItem(keyOf(sc)) || 'null')
    return raw ? normalize(raw) : null
  } catch {
    return null
  }
}
function load() {
  return readScope(scope) || (scope === 'math' ? defaultLayout() : readScope('math') || defaultLayout())
}
// all the layouts this browser holds, for the account's copy
function allScopes() {
  const out = {}
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (k === LKEY) out.math = readScope('math')
      else if (k?.startsWith(LKEY + ':')) out[k.slice(LKEY.length + 1)] = readScope(k.slice(LKEY.length + 1))
    }
  } catch {}
  out[scope] = lay
  return out
}
function save({ sync = true } = {}) {
  lay.at = new Date().toISOString()
  try {
    localStorage.setItem(keyOf(scope), JSON.stringify(lay))
  } catch {}
  if (!sync || !H?.member()) return
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    const layouts = allScopes()
    H.api('PUT', '/api/prefs', { layout: layouts.math || lay, layouts }).catch(() => {})
  }, 700)
}
// the account's copy wins, world by world, when it is newer than this browser's
async function pull() {
  if (!H?.member()) return
  try {
    const p = await H.api('GET', '/api/prefs')
    const theirs = { ...(p?.layouts || {}), ...(p?.layout && !p?.layouts?.math ? { math: p.layout } : {}) }
    let newer = false
    let older = false
    for (const [sc, raw] of Object.entries(theirs)) {
      const t = raw ? normalize(raw) : null
      const mine = sc === scope ? lay : readScope(sc)
      if (t?.at && t.at > (mine?.at || '')) {
        try {
          localStorage.setItem(keyOf(sc), JSON.stringify(t))
        } catch {}
        if (sc === scope) {
          lay = t
          newer = true
        }
      } else if (mine?.at && (!t || mine.at > (t.at || ''))) older = true
    }
    if (!theirs[scope] && lay.at) older = true
    if (newer) {
      for (const k of ['L', 'R', 'P']) sp[k].x = sp[k].t = val(k)
      apply()
    }
    if (older) save()
  } catch {}
}
// the world (or the lobby) changed: its own layout comes in, the panels glide to their places
export function rescope() {
  if (!H) return
  const next = scopeNow()
  if (next === scope) return
  const from = lay
  scope = next
  lay = readScope(scope) || normalize(JSON.parse(JSON.stringify(from)))
  for (const k of ['L', 'R', 'P']) sp[k].t = val(k)
  apply()
}

// ---------------------------------------------------------------- the DOM: panels, groups, docks
function makeSections() {
  if (sec.nav) return
  const side = $('#sidebar')
  origin = {
    sidebar: [...side.children],
    results: { parent: $('#results').parentNode, next: $('#results').nextSibling },
    formulas: { parent: $('#formula-panel').parentNode, next: $('#formula-panel').nextSibling },
  }
  quickBox = document.createElement('div')
  quickBox.className = 'qa-grid'
  quickBox.setAttribute('role', 'group')
  quickBox.setAttribute('aria-label', 'Quick actions')
  quickBox.addEventListener('click', onQuickClick)
  pinWatch.observe(quickBox)
  parts.nav = [$('.new-row', side), $('#side-nav')]
  parts.notebook = ['#doc-outline', '#doc-progress', '#side-links', '#sets-progress', '.side-head', '#finder', '#search-all', '#select-bar', '#task-list'].map((s) => $(s, side)).filter(Boolean)
  parts.connected = [$('.sidebar-foot', side)]
  parts.checks = [$('#results')]
  parts.formulas = [$('#formula-panel')]
  parts.quick = [quickBox]
  for (const id of PANELS) {
    const s = document.createElement('section')
    s.className = 'pn'
    s.dataset.panel = id
    s.setAttribute('aria-label', NAMES[id])
    s.innerHTML = `<div class="pn-head"><span class="pn-grab" data-grab="${id}" title="Drag to move">${GRIP_DOTS}<span class="pn-name">${NAMES[id]}</span></span>${
      ICONABLE[id] ? `<button type="button" class="pn-btn" data-icons="${id}" aria-pressed="false" title="Icons only" aria-label="Icons only: ${NAMES[id]}">${svg(ICON_ONLY)}</button>` : ''
    }${id === 'checks' ? '' : `<button type="button" class="pn-btn" data-remove="${id}" title="Remove this panel" aria-label="Remove ${NAMES[id]}"><svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 8h8"/></svg></button>`}</div><div class="pn-body"></div>`
    sec[id] = s
  }
  // a minus on each Navigation item (Today stays: it is home)
  for (const a of $('#side-nav').querySelectorAll('[data-nav]')) {
    if (a.dataset.nav === 'home' || a.querySelector('.nav-rm')) continue
    const b = document.createElement('span')
    b.className = 'nav-rm'
    b.dataset.navRm = a.dataset.nav
    b.setAttribute('role', 'button')
    b.setAttribute('aria-label', `Remove ${NAV_NAMES[a.dataset.nav] || a.dataset.nav} from Navigation`)
    b.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 8h7"/></svg>'
    a.append(b)
  }
  const home = $('#side-nav [data-nav="home"]')
  if (home && !home.querySelector('.nav-fixed')) home.insertAdjacentHTML('beforeend', '<span class="nav-fixed" title="Today always stays: it is home" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M5 7V5.5a3 3 0 0 1 6 0V7M4 7h8v6H4z"/></svg></span>')
}

function groupEl(g, dock, gi) {
  const box = document.createElement('div')
  box.className = 'pg'
  box.dataset.dock = dock
  box.dataset.gi = gi
  box.dataset.drop = `tab:${dock}:${gi}`
  const act = activeOf(g)
  if (g.length > 1) {
    const tabs = document.createElement('div')
    tabs.className = 'pg-tabs'
    tabs.setAttribute('role', 'tablist')
    tabs.innerHTML = g.map((id) => `<button type="button" role="tab" class="pg-tab" data-tab="${id}" aria-selected="${id === act}">${shortOf(id)}</button>`).join('')
    box.append(tabs)
  }
  for (const id of g) {
    const s = sec[id]
    s.classList.toggle('pn-off', id !== act)
    s.classList.toggle('icons', Boolean(lay.icons[id]))
    s.querySelector('[data-icons]')?.setAttribute('aria-pressed', String(Boolean(lay.icons[id])))
    const body = s.querySelector('.pn-body')
    for (const n of parts[id]) if (n && n.parentNode !== body) body.append(n)
    box.append(s)
  }
  if (GROW[act]) box.classList.add('grow')
  return box
}
const activeOf = (g) => (g.includes(lay.active[g[0]]) ? lay.active[g[0]] : g[0])

function build() {
  makeSections()
  const side = $('#sidebar')
  if (!dockR) {
    dockR = document.createElement('aside')
    dockR.className = 'dock-r'
    dockR.id = 'dock-r'
    dockR.setAttribute('aria-label', 'Right panel')
  }
  if (!dockR.isConnected) $('#main').after(dockR)
  // keep what is not a panel (the phone's space switch) at the top of the sidebar
  const keep = origin.sidebar.filter((n) => n.classList?.contains('side-spaces'))
  const fill = (host, gs, dock) => {
    const kids = gs.map((g, i) => groupEl(g, dock, i))
    host.replaceChildren(...(host === side ? keep : []), ...kids)
  }
  fill(side, lay.left, 'left')
  fill(dockR, lay.right, 'right')
  // a removed panel waits, hidden, in the stash (its parts stay in the document: the page still fills them);
  // a removed Formula sheet goes back to being the drawer
  if (!stash) {
    stash = document.createElement('div')
    stash.id = 'pn-stash'
    stash.hidden = true
  }
  if (!stash.isConnected) document.body.append(stash)
  for (const id of lay.removed) {
    if (id === 'formulas') {
      putBackFormulas()
      sec[id].remove()
      continue
    }
    const body = sec[id].querySelector('.pn-body')
    for (const n of parts[id]) if (n && n.parentNode !== body) body.append(n)
    stash.append(sec[id])
  }
  const fp = formulaPanel()
  if (!lay.removed.includes('formulas')) {
    if (!fp.classList.contains('docked')) {
      fp.classList.add('docked')
      fp.classList.remove('hidden')
      H?.formulasShown?.()
    }
  }
  built = true
  renameForSpace()
  document.body.classList.add('arranged')
}
const formulaPanel = () => parts.formulas?.[0] || $('#formula-panel')
function putBackFormulas() {
  const fp = formulaPanel()
  if (!fp.classList.contains('docked') && fp.parentNode === origin.formulas.parent) return
  fp.classList.remove('docked')
  fp.classList.add('hidden')
  origin.formulas.parent.insertBefore(fp, origin.formulas.next?.parentNode === origin.formulas.parent ? origin.formulas.next : null)
  H?.formulasHidden?.()
}
function unbuild() {
  if (!built) return
  const side = $('#sidebar')
  side.replaceChildren(...origin.sidebar)
  const r = $('#results')
  origin.results.parent.insertBefore(r, origin.results.next?.parentNode === origin.results.parent ? origin.results.next : null)
  putBackFormulas()
  for (const id of PANELS) sec[id].remove()
  quickBox.remove()
  dockR?.remove()
  stash?.remove()
  built = false
  document.body.classList.remove('arranged', 'dock-l-off', 'dock-r-off', 'dock-l-narrow')
}

// which groups can be seen now: Checks only in a task (or a document); a dock with nothing to show folds away
function updateDocks() {
  if (!built) {
    document.body.classList.remove('dock-l-off', 'dock-r-off', 'side-lost')
    return
  }
  const resultsOn = !$('#results').classList.contains('hidden')
  for (const [dock, host] of [['left', $('#sidebar')], ['right', dockR]]) {
    let any = false
    for (const box of host.querySelectorAll(':scope > .pg')) {
      const g = (dock === 'left' ? lay.left : lay.right)[box.dataset.gi] || []
      const can = g.filter((id) => arranging || ((id !== 'checks' || resultsOn) && !lay.tucked.includes(id)))
      const act = can.includes(activeOf(g)) ? activeOf(g) : can[0]
      for (const id of g) sec[id].classList.toggle('pn-off', id !== act)
      box.querySelectorAll('.pg-tab').forEach((t) => {
        t.setAttribute('aria-selected', String(t.dataset.tab === act))
        t.hidden = !can.includes(t.dataset.tab)
      })
      box.classList.toggle('grow', Boolean(GROW[act]))
      box.hidden = !act
      if (act) any = true
    }
    document.body.classList.toggle(dock === 'left' ? 'dock-l-off' : 'dock-r-off', !any && !arranging)
  }
  // nothing on the left and the navigation not on the right either: the top bar offers the way back (brandmenu.css)
  document.body.classList.toggle('side-lost', document.body.classList.contains('dock-l-off') && !lay.right.flat().includes('nav'))
  H?.sideChanged?.()
}

// ---------------------------------------------------------------- sizes
function setVars() {
  const st = document.documentElement.style
  const on = wide()
  const put = (name, k) => {
    const v = sp[k].x
    if (on && (lay[k] != null || resizing === k || Math.abs(v - DEF[k]) > 0.5)) st.setProperty(name, `${v.toFixed(2)}px`)
    else st.removeProperty(name)
  }
  put('--sidebar-w', 'L')
  put('--results-w', 'R')
  if (pAnim && Math.abs(sp.P.x - sp.P.t) < 0.5) pAnim = false
  const col = on && (lay.P != null || resizing === 'P' || pAnim)
  if (col) st.setProperty('--col-w', `${sp.P.x.toFixed(2)}px`)
  else st.removeProperty('--col-w')
  document.body.classList.toggle('col-custom', col)
  document.body.classList.toggle('dock-l-narrow', built && on && sp.L.x < NARROW)
}
function phys() {
  const k = 170
  return { k, c: 2 * Math.sqrt(k) } // critically damped: it trails a little and lands without a bounce
}
function kick() {
  if (raf) return
  lastT = performance.now()
  raf = requestAnimationFrame(tick)
}
function tick(t) {
  const dt = Math.min(0.032, (t - lastT) / 1000)
  lastT = t
  const { k, c } = phys()
  let busy = false
  const step = (s) => {
    if (reduce()) {
      s.x = s.t
      s.v = 0
      return
    }
    const h = dt / 4
    for (let i = 0; i < 4; i++) {
      const a = k * (s.t - s.x) - c * s.v
      s.v += a * h
      s.x += s.v * h
    }
    if (Math.abs(s.t - s.x) < 0.1 && Math.abs(s.v) < 0.1) {
      s.x = s.t
      s.v = 0
    } else busy = true
  }
  const stepWith = (s, kk, cc) => {
    if (reduce()) {
      s.x = s.t
      s.v = 0
      return
    }
    const h = dt / 6
    for (let i = 0; i < 6; i++) {
      const a = kk * (s.t - s.x) - cc * s.v
      s.v += a * h
      s.x += s.v * h
    }
    if (Math.abs(s.t - s.x) < 0.1 && Math.abs(s.v) < 0.1) {
      s.x = s.t
      s.v = 0
    } else busy = true
  }
  for (const key of ['L', 'R', 'P']) step(sp[key])
  if (drag?.ghost) {
    const kk = GHOST.k
    const cc = 2 * Math.sqrt(kk)
    stepWith(drag.gx, kk, cc)
    stepWith(drag.gy, kk, cc)
    const rot = Math.max(-2, Math.min(2, drag.gx.v / 1400))
    drag.ghost.style.transform = `translate(${drag.gx.x}px, ${drag.gy.x}px) rotate(${rot.toFixed(2)}deg) scale(1.03)`
    if (drag.back && Math.abs(drag.gx.t - drag.gx.x) < 0.6 && Math.abs(drag.gy.t - drag.gy.x) < 0.6) endDrag()
    else busy = true
  }
  setVars()
  if (arranging) place()
  if (busy || resizing || arranging) raf = requestAnimationFrame(tick)
  else raf = 0
}
function retarget() {
  const focusing = focusOn && !arranging
  if (resizing !== 'L') sp.L.t = val('L')
  if (resizing !== 'R') sp.R.t = val('R')
  if (resizing !== 'P') {
    sp.P.t = val('P')
    if (lay.P == null && !pAnim) sp.P.x = sp.P.t // the natural width follows the window and the docks at once
  }
  document.body.classList.toggle('dq-focus', focusing)
  kick()
}
const lim = (k) => {
  const lo = k === 'L' && lay.left.flat().some((id) => HEAVY[id]) ? HEAVY_MIN : LIM[k][0]
  if (k !== 'P') return [lo, LIM[k][1]]
  const room = Math.floor(availP() / STEP.P) * STEP.P // wider than #main would not show
  return [Math.min(lo, room), Math.max(Math.min(lo, room), Math.min(LIM.P[1], room))]
}
const soft = (k, raw) => {
  const [lo, hi] = lim(k)
  let v = raw
  if (v < lo) v = lo - (lo - v) * 0.18 // past a limit it resists, and slides back on release
  if (v > hi) v = hi + (v - hi) * 0.18
  const near = Math.round(v / STEP[k]) * STEP[k]
  if (v >= lo && v <= hi && Math.abs(v - near) < 3) v = near
  return v
}
const snapped = (k, raw) => {
  const [lo, hi] = lim(k)
  return Math.max(lo, Math.min(hi, Math.round(raw / STEP[k]) * STEP[k]))
}
function setSize(k, v) {
  lay[k] = k !== 'P' && v === DEF[k] ? null : v
  sp[k].t = v
  save()
  kick()
}

// ---------------------------------------------------------------- apply
export function apply() {
  const on = wide()
  if (on && (arranging || !plainStructure(lay))) build()
  else unbuild()
  // hidden Navigation items, also in the page's own DOM
  for (const a of document.querySelectorAll('#side-nav [data-nav]')) a.classList.toggle('nav-off', on && lay.nav.includes(a.dataset.nav))
  retarget()
  setVars()
  updateDocks()
  renderQuick()
  if (arranging) renderAdd()
}

// ---------------------------------------------------------------- quick actions
const topMinus = (id) => `<span class="qa-rm" data-top-rm="${id}" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M4.5 8h7"/></svg></span>`
function quickItem(a) {
  const q = H?.quick?.[a.id]
  const on = a.go ? false : a.id === 'focus' ? focusOn : Boolean(q?.on?.())
  const avail = a.id === 'focus' ? true : q?.avail ? q.avail() : true
  return { ...a, on, avail }
}
const CHEV = '<svg class="ic qa-chev" viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 6.5 8 10l3.5-3.5"/></svg>'
function quickButton(it, where) {
  if (it.menu) {
    const name = langName(H?.quick?.[it.id]?.now?.())
    const open = `data-qa="${it.id}" popovertarget="${it.menu}" aria-haspopup="listbox" aria-label="${it.label}: ${name}" title="${it.label}"`
    return where === 'top'
      ? `<button type="button" class="qa-btn" ${open}>${svg(it.d)}${topMinus(it.id)}</button>`
      : `<button type="button" class="qa-tile" ${open}>${svg(it.d)}<span translate="no">${name}</span>${CHEV}</button>`
  }
  const pressed = String(it.on)
  return where === 'top'
    ? `<button type="button" class="qa-btn${it.on ? ' on' : ''}${it.go ? ' go' : ''}" data-qa="${it.id}"${it.go ? '' : ` aria-pressed="${pressed}"`} aria-label="${it.label}" title="${it.label}"${it.avail || arranging ? '' : ' disabled'}>${svg(it.d)}${topMinus(it.id)}</button>`
    : `<button type="button" class="qa-tile${it.on ? ' on' : ''}" data-qa="${it.id}" aria-pressed="${pressed}" title="${it.label}"${it.avail ? '' : ' disabled'}>${svg(it.d)}<span>${it.short}</span></button>`
}
// drawn again, the button that had the focus has it still
function fillQuick(box, html) {
  if (box.innerHTML === html) return
  const id = box.contains(document.activeElement) ? document.activeElement.dataset.qa : null
  box.innerHTML = html
  if (id) box.querySelector(`[data-qa="${id}"]`)?.focus({ preventScroll: true })
}
function renderQuick() {
  if (!topBox) {
    topBox = document.createElement('div')
    topBox.className = 'qa-top'
    topBox.id = 'qa-top'
    topBox.setAttribute('role', 'group')
    topBox.setAttribute('aria-label', 'Quick actions')
    topSlot().append(topBox)
    pinWatch.observe(topBox)
    topBox.addEventListener('click', onQuickClick)
    topBox.addEventListener('pointerdown', onTopPointer)
    topBox.addEventListener('keydown', onTopKey)
  }
  if (topBox.parentNode !== topSlot()) topSlot().append(topBox)
  const top = lay.top.map((id) => ACTIONS.find((a) => a.id === id)).filter(Boolean).map(quickItem)
  const html = top.map((it) => quickButton(it, 'top')).join('')
  if (!topDrag) fillQuick(topBox, html)
  topBox.hidden = !top.length && !arranging
  topSlot().classList.toggle('empty', !top.length)
  if (quickBox) {
    const items = ACTIONS.filter((a) => lay.panel.includes(a.id)).map(quickItem)
    const qh = items.length ? items.map((it) => quickButton(it, 'panel')).join('') : '<p class="qa-empty">Pin toggles here from ⌘K.</p>'
    fillQuick(quickBox, qh)
  }
  markPinned()
}
// the task bar's own Formula sheet button steps aside while one of the reader's quick actions for it is in view; a box
// that is hidden or shown (a tab, a collapsed sidebar, a narrow window) changes size, and that is what is watched
function markPinned() {
  const seen = [topBox, quickBox].some((box) => box?.querySelector('[data-qa="sheet"]')?.getClientRects().length)
  document.body.classList.toggle('sheet-pinned', Boolean(seen))
}
const pinWatch = new ResizeObserver(markPinned)
function onQuickClick(e) {
  const b = e.target.closest('[data-qa]')
  if (!b || b.disabled) return
  if (arranging) {
    e.preventDefault() // a menu stays closed
    // in Arrange the minus takes a shortcut out of the top bar; the rest is moved by dragging
    const rm = e.target.closest('[data-top-rm]')
    if (rm && b.closest('#qa-top')) {
      lay.top = lay.top.filter((x) => x !== rm.dataset.topRm)
      save()
      apply()
      renderTopPick()
    }
    return
  }
  if (!b.hasAttribute('popovertarget')) runQuick(b.dataset.qa)
}

// ---------------------------------------------------------------- the top bar's slot (right of the middle)
// What sits there is the reader's: toggles and shortcuts, pinned from ⌘K or here in Arrange, in their order. In Arrange
// the slot shows itself, each item has a minus, + lists what can go there, and an item is dragged along to reorder.
// (#top-slot is in index.html; if it is missing the slot is made after the search button's left neighbour.)
function topSlot() {
  let el = document.getElementById('top-slot')
  if (!el) {
    el = document.createElement('div')
    el.id = 'top-slot'
    el.className = 'top-slot'
    const pal = document.getElementById('palette-btn')
    pal?.parentNode.insertBefore(el, pal)
  }
  return el
}
let topDrag = null
let topUi = null
function makeTopUi() {
  if (topUi) return
  const slot = topSlot()
  topUi = document.createElement('div')
  topUi.className = 'ts-edit'
  topUi.innerHTML = `<span class="ts-lab" aria-hidden="true">Top bar</span><button type="button" class="ts-add" aria-expanded="false" aria-haspopup="true" aria-label="Add to the top bar" title="Add to the top bar"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 2v8M2 6h8"/></svg></button>
    <div class="ts-pop" role="group" aria-label="In the top bar" hidden><div class="ts-pop-h">In the top bar</div><div class="ts-pop-g" data-g="t"><div class="ts-pop-k">Toggles</div></div><div class="ts-pop-g" data-g="s"><div class="ts-pop-k">Shortcuts</div></div></div>`
  slot.prepend(topUi)
  const add = topUi.querySelector('.ts-add')
  const pop = topUi.querySelector('.ts-pop')
  holdScroll(pop)
  add.addEventListener('click', () => {
    pop.hidden = !pop.hidden
    add.setAttribute('aria-expanded', String(!pop.hidden))
    if (!pop.hidden) {
      renderTopPick()
      pop.querySelector('button')?.focus({ preventScroll: true })
    }
  })
  pop.addEventListener('click', (e) => {
    const b = e.target.closest('[data-top-pick]')
    if (!b) return
    const id = b.dataset.topPick
    lay.top = lay.top.includes(id) ? lay.top.filter((x) => x !== id) : [...lay.top, id]
    save()
    apply()
    renderTopPick()
    if (lay.top.includes(id)) settleIn(id)
  })
}
function renderTopPick() {
  if (!topUi) return
  for (const [g, list] of [['t', TOGGLES], ['s', ACTIONS.filter((a) => a.go)]]) {
    const box = topUi.querySelector(`.ts-pop-g[data-g="${g}"]`)
    box.querySelectorAll('button').forEach((b) => b.remove())
    box.insertAdjacentHTML('beforeend', list.map((a) => `<button type="button" class="ts-pick" data-top-pick="${a.id}" aria-pressed="${lay.top.includes(a.id)}">${svg(a.d)}<span>${a.label}</span><i class="ts-tick" aria-hidden="true"><svg viewBox="0 0 12 12"><path d="M2.5 6.2 5 8.5l4.5-5"/></svg></i></button>`).join(''))
  }
}
function closeTopPick() {
  const pop = topUi?.querySelector('.ts-pop')
  if (!pop || pop.hidden) return false
  pop.hidden = true
  topUi.querySelector('.ts-add').setAttribute('aria-expanded', 'false')
  return true
}
function settleIn(id) {
  const b = topBox?.querySelector(`[data-qa="${id}"]`)
  if (!b || reduce()) return
  b.animate([{ opacity: 0, transform: 'scale(0.6)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' })
}
// by keyboard in Arrange: ← and → move the focused item, Delete or Backspace takes it out
function onTopKey(e) {
  if (!arranging) return
  const b = e.target.closest('.qa-btn')
  if (!b) return
  const id = b.dataset.qa
  const i = lay.top.indexOf(id)
  if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault()
    lay.top = lay.top.filter((x) => x !== id)
    save()
    apply()
    renderTopPick()
    ;(topBox.querySelectorAll('.qa-btn')[Math.min(i, lay.top.length - 1)] || $('.ts-add'))?.focus()
    return
  }
  const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
  if (!d || i + d < 0 || i + d >= lay.top.length) return
  e.preventDefault()
  const ids = [...lay.top]
  ids.splice(i, 1)
  ids.splice(i + d, 0, id)
  lay.top = ids
  save()
  renderQuick()
  topBox.querySelector(`[data-qa="${id}"]`)?.focus()
}
// drag an item along the slot: the others slide aside (transforms only); a drop glides it into its place
function onTopPointer(e) {
  if (!arranging || e.button !== 0 || e.target.closest('[data-top-rm]')) return
  const b = e.target.closest('.qa-btn')
  if (!b) return
  e.preventDefault()
  const items = [...topBox.querySelectorAll('.qa-btn')]
  const from = items.indexOf(b)
  const rects = items.map((x) => x.getBoundingClientRect())
  const w = rects[0] ? rects[1] ? rects[1].left - rects[0].left : rects[0].width + 2 : 32
  const x0 = e.clientX
  let to = from
  let moved = false
  topDrag = { b }
  const mv = (ev) => {
    const dx = ev.clientX - x0
    if (!moved && Math.abs(dx) < 4) return
    if (!moved) {
      moved = true
      b.classList.add('ts-held')
    }
    const lo = rects[0].left - rects[from].left
    const hi = rects[rects.length - 1].left - rects[from].left
    const x = Math.max(lo - 8, Math.min(hi + 8, dx))
    b.style.transform = `translateX(${x}px) scale(1.08)`
    to = Math.max(0, Math.min(items.length - 1, from + Math.round(x / w)))
    items.forEach((it, i) => {
      if (it === b) return
      const shift = from < to && i > from && i <= to ? -w : from > to && i >= to && i < from ? w : 0
      it.style.transform = shift ? `translateX(${shift}px)` : ''
    })
  }
  const up = () => {
    window.removeEventListener('pointermove', mv)
    window.removeEventListener('pointerup', up)
    window.removeEventListener('pointercancel', up)
    const before = items.map((x) => x.getBoundingClientRect())
    items.forEach((it) => {
      it.style.transform = ''
      it.classList.remove('ts-held')
    })
    topDrag = null
    if (!moved || to === from) {
      if (moved && !reduce()) b.animate([{ transform: `translateX(${before[from].left - rects[from].left}px)` }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' })
      return
    }
    const ids = [...lay.top]
    const [id] = ids.splice(from, 1)
    ids.splice(to, 0, id)
    lay.top = ids
    save()
    renderQuick()
    if (reduce()) return
    // every item glides from where it was shown to its new place
    const now = [...topBox.querySelectorAll('.qa-btn')]
    now.forEach((it) => {
      const k = items.findIndex((o) => o.dataset.qa === it.dataset.qa)
      const dx = before[k].left - it.getBoundingClientRect().left
      if (Math.abs(dx) > 0.5) it.animate([{ transform: `translateX(${dx}px)` }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' })
    })
  }
  window.addEventListener('pointermove', mv)
  window.addEventListener('pointerup', up)
  window.addEventListener('pointercancel', up)
}
export function runQuick(id) {
  if (id === 'focus') {
    setFocus(!focusOn)
    return
  }
  H?.quick?.[id]?.run?.()
  setTimeout(refresh, 0)
}
function setFocus(on) {
  focusOn = on
  retarget()
  refresh()
  H?.sideChanged?.()
  H?.toast?.(on ? 'Focus: the side panels are hidden. The same button brings them back.' : 'The side panels are back.')
}
// The left side panel is out of view though it is not folded away: Focus is on, or nothing in it can be shown (every
// panel removed, or moved to the right).
export function sideGone() {
  return document.body.classList.contains('dq-focus') || document.body.classList.contains('dock-l-off')
}
// back, whatever took it away: out of Focus, and its own panels in it again
export function bringSide() {
  if (focusOn) setFocus(false)
  if (!document.body.classList.contains('dock-l-off')) return
  const own = defaultLayout().left.flat()
  let back = own.filter((id) => lay.removed.includes(id))
  if (!back.length) back = own // all of them were on the right
  const strip = (gs) => gs.map((g) => g.filter((id) => !back.includes(id))).filter((g) => g.length)
  lay.removed = lay.removed.filter((id) => !back.includes(id))
  lay.right = strip(lay.right)
  lay.left = [...back.map((id) => [id]), ...strip(lay.left)]
  save()
  apply()
}
export function refresh() {
  renderQuick()
  updateDocks()
}
// every quick action with its state, also those not usable here (avail false): for ⌘K Settings
export function quickStates() {
  return ACTIONS.map(quickItem)
}
// the language in ⌘K: a row for each language but the one of now (no switch on it: it is a choice, not on or off)
function languageRows(it) {
  const q = H.quick[it.id]
  return langs().filter((l) => l.id !== q.now()).map((l) => ({ ...it, on: undefined, label: `Switch the app to ${l.english}${l.name === l.english ? '' : ` (${l.name.toLowerCase()})`}`, words: `${it.words} ${l.name}`, run: () => q.set(l.id) }))
}
// the toggles for ⌘K, each with its pins
export function commands() {
  return TOGGLES.map(quickItem)
    .filter((it) => it.avail)
    .flatMap((it) => (it.menu ? languageRows(it) : [{ ...it, label: CMD[it.id](it.on), run: () => runQuick(it.id) }]))
    .map((it) => ({
      id: it.id,
      group: 'Toggles',
      label: it.label,
      on: it.on,
      icon: it.d,
      keys: it.keys,
      words: it.words + ' quick action toggle pin',
      run: it.run,
      pin: {
        top: lay.top.includes(it.id),
        panel: lay.panel.includes(it.id),
        set: (where) => pin(where, it.id),
      },
    }))
}
function pin(where, id) {
  const list = where === 'top' ? lay.top : lay.panel
  const has = list.includes(id)
  const next = has ? list.filter((x) => x !== id) : [...list, id]
  if (where === 'top') lay.top = next
  else lay.panel = next
  // pinning to the panel shows the panel, beside Navigation, if it was not there
  if (where === 'panel' && !has && lay.removed.includes('quick')) addPanel('quick', { quiet: true })
  save()
  apply()
  H?.toast?.(has ? `${ACTIONS.find((a) => a.id === id).label}: unpinned.` : `${ACTIONS.find((a) => a.id === id).label}: pinned to the ${where === 'top' ? 'top bar' : 'Quick actions panel'}.`)
}

// ---------------------------------------------------------------- panels: remove, add back, icons, tabs
function removePanel(id) {
  if (id === 'checks') return
  const inLeft = lay.left.some((g) => g.includes(id))
  lay.last[id] = inLeft ? 'left' : 'right'
  const strip = (gs) => gs.map((g) => g.filter((x) => x !== id)).filter((g) => g.length)
  lay.left = strip(lay.left)
  lay.right = strip(lay.right)
  if (!lay.removed.includes(id)) lay.removed.push(id)
  lay.tucked = lay.tucked.filter((x) => x !== id)
  save()
  apply()
}
function addPanel(id, { quiet = false } = {}) {
  lay.removed = lay.removed.filter((x) => x !== id)
  lay.tucked = lay.tucked.filter((x) => x !== id)
  let dock = lay.last[id] || (HEAVY[id] ? 'right' : 'left')
  if (dock === 'left' && HEAVY[id] && val('L') < HEAVY_MIN) dock = 'right'
  const gs = dock === 'left' ? lay.left : lay.right
  // Quick actions goes under Navigation; the rest at the end of their dock
  const at = id === 'quick' && dock === 'left' ? Math.max(0, gs.findIndex((g) => g.includes('nav')) + 1) : gs.length
  gs.splice(at, 0, [id])
  if (!quiet) {
    save()
    apply()
    land(id)
  }
}
function land(id) {
  const box = sec[id]?.closest('.pg')
  if (!box || reduce()) return
  box.classList.remove('pn-land')
  void box.offsetWidth
  box.classList.add('pn-land')
  setTimeout(() => box.classList.remove('pn-land'), 650)
}

// ---------------------------------------------------------------- Arrange mode
export function isArranging() {
  return arranging
}
export function toggle() {
  if (arranging) exit()
  else enter()
}
const leftNow = () => JSON.stringify([lay.left, lay.L, lay.nav])
export function enter() {
  if (arranging) return
  if (!wide()) {
    H?.toast?.('Arrange is for windows wider than 1280 px. Make the window wider to arrange the layout.')
    return
  }
  arranging = true
  collapsedBefore = document.body.classList.contains('sidebar-collapsed')
  document.body.classList.remove('sidebar-collapsed')
  leftBefore = leftNow()
  H?.closeFormulasDrawer?.()
  makeUi()
  makeTopUi()
  document.body.classList.add('arranging')
  $('#arrange-btn')?.setAttribute('aria-pressed', 'true')
  apply()
  ui.hidden = false
  requestAnimationFrame(() => ui.classList.add('on'))
  ui.querySelector('[data-ar="done"]').focus({ preventScroll: true })
  kick()
}
export function exit() {
  if (!arranging) return
  arranging = false
  if (drag) endDrag()
  document.body.classList.remove('arranging')
  $('#arrange-btn')?.setAttribute('aria-pressed', 'false')
  ui.classList.remove('on')
  ui.querySelector('.ar-pop').hidden = true
  closeTopPick()
  setTimeout(() => {
    if (!arranging) ui.hidden = true
  }, 320)
  // a sidebar that was put away goes back there, unless it was worked on here: then it is meant to be seen
  if (collapsedBefore && leftNow() !== leftBefore) H?.showSide?.()
  else if (collapsedBefore && val('L') >= NARROW) document.body.classList.add('sidebar-collapsed')
  save()
  apply()
  H?.layoutChanged?.()
}
export function resetLayout() {
  const keepPins = { top: lay.top, panel: lay.panel }
  if (lay.P != null) pAnim = true
  lay = { ...defaultLayout(), ...keepPins }
  focusOn = false
  collapsedBefore = false
  save()
  apply()
  H?.showSide?.()
  H?.toast?.('The layout is back to the default. Your quick action pins stay.')
}

function makeUi() {
  if (ui) return
  ui = document.createElement('div')
  ui.className = 'ar-ui'
  ui.hidden = true
  ui.innerHTML = `
    <div class="ar-lab" data-lab="L">Left panel <b></b></div>
    <div class="ar-lab" data-lab="P">Main column <b></b></div>
    <div class="ar-lab" data-lab="R">Right panel <b></b></div>
    <div class="ar-guide" data-guide="L"></div><div class="ar-guide" data-guide="R"></div>
    <button type="button" class="ar-grip" data-grip="L" data-sign="1" role="slider" aria-label="Width of the left panel" aria-valuemin="${LIM.L[0]}" aria-valuemax="${LIM.L[1]}"><i></i><i></i><i></i></button>
    <button type="button" class="ar-grip" data-grip="R" data-sign="-1" role="slider" aria-label="Width of the right panel" aria-valuemin="${LIM.R[0]}" aria-valuemax="${LIM.R[1]}"><i></i><i></i><i></i></button>
    <button type="button" class="ar-grip p" data-grip="P" data-sign="-1" data-edge="0" role="slider" aria-label="Width of the main column" aria-valuemin="${LIM.P[0]}" aria-valuemax="${LIM.P[1]}"><i></i><i></i><i></i></button>
    <button type="button" class="ar-grip p" data-grip="P" data-sign="1" data-edge="1" tabindex="-1" aria-hidden="true"><i></i><i></i><i></i></button>
    <div class="ar-pop" hidden role="dialog" aria-label="Add back"><div class="ar-pop-h">Add back</div><div class="ar-pop-list"></div></div>
    <div class="ar-bar" role="toolbar" aria-label="Arrange">
      <span class="ar-name">Arrange</span><span class="ar-sep-dot" aria-hidden="true"></span>
      <span class="ar-hint">Drag the dots to resize, a header to move</span><span class="ar-sep" aria-hidden="true"></span>
      <button type="button" class="ar-add" data-ar="add" aria-expanded="false"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 2v8M2 6h8"/></svg>Add back<span class="ar-n"></span></button>
      <button type="button" class="ar-btn" data-ar="reset">Reset</button>
      <button type="button" class="ar-btn primary" data-ar="done">Done</button>
    </div>
    <div class="ar-marker" aria-hidden="true"><span>Place here</span></div>
    <div class="ar-ghost" hidden><div class="ar-ghost-h">${GRIP_DOTS}<span></span></div><div class="ar-ghost-lines"><i></i><i></i><i></i></div><div class="ar-ghost-hint"></div></div>`
  document.body.append(ui)
  ui.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ar]')
    if (!b) return
    if (b.dataset.ar === 'done') exit()
    else if (b.dataset.ar === 'reset') resetLayout()
    else if (b.dataset.ar === 'add') {
      const pop = ui.querySelector('.ar-pop')
      pop.hidden = !pop.hidden
      b.setAttribute('aria-expanded', String(!pop.hidden))
      if (!pop.hidden) {
        renderAdd()
        pop.querySelector('button')?.focus()
      }
    }
  })
  holdScroll(ui.querySelector('.ar-pop'))
  ui.querySelector('.ar-pop').addEventListener('click', (e) => {
    const b = e.target.closest('[data-add]')
    if (!b) return
    const [kind, id] = b.dataset.add.split(':')
    if (kind === 'panel') addPanel(id)
    else {
      lay.nav = lay.nav.filter((x) => x !== id)
      save()
      apply()
    }
    renderAdd()
  })
  for (const g of ui.querySelectorAll('.ar-grip')) {
    g.addEventListener('pointerdown', (e) => startResize(g.dataset.grip, Number(g.dataset.sign), e))
    g.addEventListener('keydown', (e) => {
      const k = g.dataset.grip
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
      if (!d) return
      e.preventDefault()
      const by = (e.shiftKey ? 4 : 1) * STEP[k] * (k === 'R' ? -d : d)
      const to = val(k) + by // to the next point of the lattice that way, from wherever it is now
      setSize(k, snapped(k, by > 0 ? Math.floor(to / STEP[k]) * STEP[k] : Math.ceil(to / STEP[k]) * STEP[k]))
      apply()
    })
  }
}
function renderAdd() {
  if (!ui) return
  const rows = [
    ...lay.removed.map((id) => ({ key: `panel:${id}`, label: NAMES[id], kind: 'Panel' })),
    ...lay.nav.map((id) => ({ key: `nav:${id}`, label: NAV_NAMES[id] || id, kind: 'Navigation' })),
  ]
  ui.querySelector('.ar-pop-list').innerHTML = rows.length
    ? rows.map((r) => `<button type="button" class="ar-pop-row" data-add="${r.key}"><span class="ar-plus" aria-hidden="true"><svg viewBox="0 0 12 12"><path d="M6 2.5v7M2.5 6h7"/></svg></span><span class="ar-pop-l">${r.label}</span><span class="ar-pop-k">${r.kind}</span></button>`).join('')
    : '<p class="ar-pop-none">Everything is showing.</p>'
  ui.querySelector('.ar-n').textContent = rows.length ? String(rows.length) : ''
}

// the labels, handles and guides follow the docks while Arrange is on
function place() {
  if (!ui || ui.hidden) return
  const side = $('#sidebar').getBoundingClientRect()
  const main = $('#main').getBoundingClientRect()
  const right = dockR?.isConnected ? dockR.getBoundingClientRect() : null
  const view = colEl()
  const vr = view ? view.getBoundingClientRect() : main
  const pos = (el, x, y) => (el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`)
  const lab = (k) => ui.querySelector(`[data-lab="${k}"]`)
  const read = (k) => Math.round(resizing === k ? sp[k].t : val(k))
  lab('L').querySelector('b').textContent = `${read('L')} px`
  lab('R').querySelector('b').textContent = `${read('R')} px`
  lab('P').querySelector('b').textContent = `${Math.min(read('P'), Math.round(availP()))} px`
  for (const k of ['L', 'R', 'P']) lab(k).classList.toggle('on', resizing === k)
  // the labels sit in the strip Arrange opens above the three regions (arrange.css: .app padding-top)
  const y = $('.app').getBoundingClientRect().top + 9
  pos(lab('L'), side.left + 12, y)
  pos(lab('P'), main.left + main.width / 2 - lab('P').offsetWidth / 2, y)
  if (right) pos(lab('R'), right.left + 12, y)
  lab('R').hidden = !right
  const gx = { L: side.right, R: right ? right.left - 6 : -100 }
  for (const k of ['L', 'R']) {
    const g = ui.querySelector(`[data-guide="${k}"]`)
    g.style.top = `${main.top}px`
    g.style.height = `${Math.max(0, main.bottom - main.top)}px`
    pos(g, gx[k] - 2, 0)
    const h = ui.querySelector(`.ar-grip[data-grip="${k}"]`)
    pos(h, gx[k] - 12, main.top + main.height / 2 - 40)
    h.setAttribute('aria-valuenow', String(read(k)))
    h.classList.toggle('on', resizing === k)
  }
  ui.querySelector('[data-guide="R"]').hidden = !right
  ui.querySelector('.ar-grip[data-grip="R"]').hidden = !right
  const [p0, p1] = ui.querySelectorAll('.ar-grip[data-grip="P"]')
  pos(p0, vr.left - 20, main.top + main.height / 2 - 40)
  pos(p1, vr.right - 4, main.top + main.height / 2 - 40)
  p0.setAttribute('aria-valuenow', String(read('P')))
  for (const p of [p0, p1]) p.classList.toggle('on', resizing === 'P')
}

function local(e) {
  return { x: e.clientX, y: e.clientY }
}
function startResize(k, sign, e) {
  if (e.button !== 0) return
  e.preventDefault()
  const p = local(e)
  const start = val(k)
  resizing = k
  document.body.classList.add('ar-resizing')
  const raw = (ev) => start + (k === 'P' ? 2 : 1) * sign * (local(ev).x - p.x)
  const mv = (ev) => {
    sp[k].t = soft(k, raw(ev))
    kick()
  }
  const up = (ev) => {
    window.removeEventListener('pointermove', mv)
    window.removeEventListener('pointerup', up)
    window.removeEventListener('pointercancel', up)
    resizing = null
    document.body.classList.remove('ar-resizing')
    setSize(k, snapped(k, raw(ev)))
    apply()
  }
  window.addEventListener('pointermove', mv)
  window.addEventListener('pointerup', up)
  window.addEventListener('pointercancel', up)
  kick()
}

// ---------------------------------------------------------------- moving a panel
// The card follows the pointer on a stiff spring (close behind it, with a little weight and tilt). Where it can go is
// read from the docks as they were when the drag began, so nothing the drag itself moves can change the answer and
// make the target flicker. Room is made by sliding the cards below with transforms only (no layout on each frame),
// and on the drop every card glides from where it was to where it is now (FLIP), the moved one from the card in hand.
const SLOT_H = 52 // the room a place opens
const GHOST = { k: 900 } // the card in hand: critically damped, about 35 ms behind the pointer
function startDrag(id, e, onClick) {
  if (!arranging) {
    onClick?.()
    return
  }
  if (e.button !== 0) return
  e.preventDefault()
  const p = local(e)
  const from = (e.target.closest('.pg') || e.target).getBoundingClientRect()
  const ox = Math.min(240, Math.max(20, p.x - from.left))
  const oy = Math.min(30, Math.max(10, p.y - from.top))
  let moved = false
  let pending = null
  let frame = 0
  const flush = () => {
    frame = 0
    if (!pending || !drag) return
    hover(pending.x, pending.y)
  }
  const mv = (ev) => {
    const q = local(ev)
    if (!moved) {
      if (Math.hypot(q.x - p.x, q.y - p.y) < 5) return
      moved = true
      beginDrag(id, from, q, ox, oy)
    }
    // the card stays on screen, whatever the pointer does
    drag.gx.t = Math.max(8, Math.min(innerWidth - 256, q.x - ox))
    drag.gy.t = Math.max(8, Math.min(innerHeight - 96, q.y - oy))
    pending = q
    if (!frame) frame = requestAnimationFrame(flush) // the target is read once a frame, however fast the pointer
    kick()
  }
  const up = (ev) => {
    window.removeEventListener('pointermove', mv)
    window.removeEventListener('pointerup', up)
    window.removeEventListener('pointercancel', up)
    if (frame) cancelAnimationFrame(frame)
    if (!moved) return onClick?.()
    if (ev.type !== 'pointercancel') hover(ev.clientX, ev.clientY)
    else drag.hot = null
    finishDrag()
  }
  window.addEventListener('pointermove', mv)
  window.addEventListener('pointerup', up)
  window.addEventListener('pointercancel', up)
}
// the docks as they are now: their boxes and each group's box, before anything moves
function measure() {
  const out = {}
  for (const [dock, host] of [['left', $('#sidebar')], ['right', dockR]]) {
    if (!host?.isConnected) continue
    const r = host.getBoundingClientRect()
    if (!r.width) continue
    const groups = [...host.querySelectorAll(':scope > .pg')].map((el) => {
      const b = el.getBoundingClientRect()
      return { el, gi: Number(el.dataset.gi), top: b.top, bottom: b.bottom, h: b.height }
    })
    out[dock] = { host, left: r.left, right: r.right, top: r.top, bottom: r.bottom, groups }
  }
  return out
}
function beginDrag(id, from, q, ox, oy) {
  const ghost = ui.querySelector('.ar-ghost')
  ghost.querySelector('.ar-ghost-h span').textContent = nameOf(id)
  ghost.hidden = false
  ghost.style.opacity = '1'
  ghost.style.transform = `translate(${from.left}px, ${from.top}px)`
  const marker = ui.querySelector('.ar-marker')
  drag = { id, ghost, marker, hot: null, back: false, map: measure(), home: { x: from.left, y: from.top }, gx: { x: from.left, v: 0, t: q.x - ox }, gy: { x: from.top, v: 0, t: q.y - oy } }
  document.body.classList.add('ar-dragging')
  ui.querySelector('.ar-pop').hidden = true
  sec[id].closest('.pg')?.classList.add('pg-lifted')
  hint()
}
// where a point would drop: onto a group (as a tab) in its middle, else between groups, by their middles
function targetAt(x, y) {
  const m = drag.map
  const dock = ['left', 'right'].find((d) => m[d] && x >= m[d].left - 8 && x <= m[d].right + 8 && y >= m[d].top && y <= m[d].bottom)
  if (!dock) return null
  const gs = m[dock].groups
  for (const g of gs) {
    const band = Math.min(g.h * 0.3, 40)
    if (y > g.top + band && y < g.bottom - band) {
      const key = `tab:${dock}:${g.gi}`
      if (allowed(key)) return key
    }
  }
  const i = gs.filter((g) => (g.top + g.bottom) / 2 < y).length
  return `gap:${dock}:${i >= gs.length ? 'end' : gs[i].gi}`
}
function hover(x, y) {
  const key = targetAt(x, y)
  if (key === drag.hot) return
  drag.hot = key
  makeRoom()
  hint()
}
// slide the groups below an open place down (or, at the end of a full dock, the groups above it up), and show the
// place in the room made
function makeRoom() {
  const key = drag.hot
  const ok = key && allowed(key)
  const [kind, dock, where] = ok ? key.split(':') : []
  for (const [d, info] of Object.entries(drag.map)) {
    let shift = null
    let at = null
    if (ok && kind === 'gap' && d === dock) {
      const gs = info.groups
      if (where === 'end') {
        const last = gs[gs.length - 1]
        const top = (last ? last.bottom : info.top) + 6
        const over = Math.max(0, top + SLOT_H - (info.bottom - 6))
        at = top - over
        shift = (g) => -over
      } else {
        const i = gs.findIndex((g) => String(g.gi) === where)
        const above = i ? gs[i - 1].bottom : info.top
        const free = gs[i].top - above - 12 // room already there (Connected sits at the foot of the left dock)
        if (free >= SLOT_H) {
          at = above + 6 + (free - SLOT_H) / 2
          shift = () => 0
        } else {
          at = gs[i].top - (i ? 6 : 0)
          shift = (g, j) => (j >= i ? SLOT_H + 12 - Math.max(0, free) : 0)
        }
      }
    }
    info.groups.forEach((g, j) => {
      const dy = shift ? shift(g, j) : 0
      g.el.style.translate = dy ? `0 ${dy}px` : ''
      g.el.classList.toggle('hot', ok && kind === 'tab' && d === dock && String(g.gi) === where)
    })
    if (at != null) {
      drag.marker.style.transform = `translate(${info.left + 12}px, ${at}px)`
      drag.marker.style.width = `${info.right - info.left - 24}px`
      drag.marker.classList.add('on')
    }
  }
  if (!(ok && kind === 'gap')) drag.marker.classList.remove('on')
}
function hint() {
  const h = drag.ghost.querySelector('.ar-ghost-hint')
  const key = drag.hot
  h.textContent = drag.back
    ? 'Back to its place'
    : !key
      ? 'Move it onto a panel or between panels'
      : !allowed(key)
        ? HEAVY[drag.id] && key.includes(':left:')
          ? 'The left panel is too thin for this one'
          : 'Move it onto a panel or between panels'
        : key.startsWith('tab')
          ? 'Drop to put it in the same panel, as a tab'
          : 'Drop to place it here'
}
function allowed(key) {
  if (!key || !drag) return false
  const [kind, dock, where] = key.split(':')
  if (HEAVY[drag.id] && dock === 'left' && val('L') < HEAVY_MIN) return false
  if (kind === 'tab') {
    const g = (dock === 'left' ? lay.left : lay.right)[Number(where)]
    if (!g || g.includes(drag.id)) return false
  }
  return true
}
// where every shown panel's card is now, by panel
function cardRects() {
  const out = new Map()
  for (const id of PANELS) {
    const s = sec[id]
    if (!s?.isConnected || s.classList.contains('pn-off') || s.closest('#pn-stash')) continue
    const box = s.closest('.pg')
    if (box && !box.hidden) out.set(id, box.getBoundingClientRect())
  }
  return out
}
function glide(before, id, ghostRect) {
  if (reduce()) return
  const after = cardRects()
  for (const [pid, r] of after) {
    const box = sec[pid].closest('.pg')
    const was = pid === id && ghostRect ? ghostRect : before.get(pid)
    if (!was || !box) continue
    const dx = was.left - r.left
    const dy = was.top - r.top
    const sx = pid === id && ghostRect ? Math.max(0.6, Math.min(1.4, was.width / r.width)) : 1
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5 && sx === 1) continue
    box.animate(
      [
        { transformOrigin: '0 0', transform: `translate(${dx}px, ${dy}px) scale(${sx}, 1)`, opacity: pid === id ? 0.9 : 1 },
        { transformOrigin: '0 0', transform: 'none', opacity: 1 },
      ],
      { duration: pid === id ? 460 : 380, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    )
  }
}
function finishDrag() {
  const key = drag.hot
  if (!allowed(key)) {
    drag.back = true
    drag.gx.t = drag.home.x
    drag.gy.t = drag.home.y
    drag.hot = null
    makeRoom()
    hint()
    kick()
    return
  }
  const [kind, dock, where] = key.split(':')
  const id = drag.id
  const before = cardRects() // with the room made: the cards glide on from there
  const ghostRect = drag.ghost.getBoundingClientRect()
  const strip = (gs) => gs.map((g) => g.filter((x) => x !== id))
  const left = strip(lay.left)
  const right = strip(lay.right)
  const gs = dock === 'left' ? left : right
  const at = where === 'end' ? gs.length : Number(where)
  if (kind === 'gap') gs.splice(at, 0, [id])
  else {
    const g = gs[at]
    g.push(id)
    lay.active[g[0]] = id
  }
  lay.left = left.filter((g) => g.length)
  lay.right = right.filter((g) => g.length)
  drag.ghost.hidden = true
  endDrag()
  save()
  apply()
  glide(before, id, kind === 'gap' ? ghostRect : null)
  if (kind === 'tab') land(id)
}
function endDrag() {
  if (!drag) return
  drag.ghost.hidden = true
  drag.marker?.classList.remove('on')
  for (const info of Object.values(drag.map || {})) for (const g of info.groups) g.el.style.translate = ''
  document.querySelectorAll('.pg.hot, .pg-lifted').forEach((n) => n.classList.remove('hot', 'pg-lifted'))
  document.body.classList.remove('ar-dragging')
  drag = null
}

// ---------------------------------------------------------------- start
export function init(hooks) {
  H = hooks
  scope = scopeNow()
  lay = load()
  for (const k of ['L', 'R', 'P']) sp[k].x = sp[k].t = val(k)
  const btn = $('#arrange-btn')
  btn?.addEventListener('click', () => toggle())
  // the panels' own buttons: icons only, remove, tabs, move
  document.addEventListener('click', (e) => {
    const t = e.target
    const ic = t.closest?.('.pn [data-icons]')
    const rm = t.closest?.('.pn [data-remove]')
    const navRm = t.closest?.('.nav-rm')
    if (ic) {
      const id = ic.dataset.icons
      if (lay.icons[id]) delete lay.icons[id]
      else lay.icons[id] = true
      save()
      apply()
    } else if (rm) removePanel(rm.dataset.remove)
    else if (navRm) {
      e.preventDefault()
      e.stopPropagation()
      if (!lay.nav.includes(navRm.dataset.navRm)) lay.nav.push(navRm.dataset.navRm)
      save()
      apply()
    } else return
  }, true)
  document.addEventListener('pointerdown', (e) => {
    const grab = e.target.closest?.('.pn-grab')
    const tab = e.target.closest?.('.pg-tab')
    if (grab && arranging) startDrag(grab.dataset.grab, e)
    else if (tab) {
      const g = [...lay.left, ...lay.right].find((x) => x.includes(tab.dataset.tab))
      const pick = () => {
        lay.active[g[0]] = tab.dataset.tab
        save({ sync: false })
        updateDocks()
        if (tab.dataset.tab === 'formulas') H?.formulasShown?.()
      }
      if (arranging) startDrag(tab.dataset.tab, e, pick)
      else pick()
    }
  })
  document.addEventListener('keydown', (e) => {
    if (!arranging) return
    if (e.key === 'Escape' && !document.body.classList.contains('palette-open')) {
      const pop = ui?.querySelector('.ar-pop')
      if (closeTopPick()) $('.ts-add')?.focus()
      else if (pop && !pop.hidden) pop.hidden = true
      else exit()
      e.preventDefault()
    }
  })
  // while Arrange is on, the page under the panels is not used
  document.addEventListener(
    'click',
    (e) => {
      if (arranging && e.target.closest?.('.pn-body, #main') && !e.target.closest('.nav-rm')) {
        e.preventDefault()
        e.stopPropagation()
      }
    },
    true,
  )
  new MutationObserver(() => updateDocks()).observe($('#results'), { attributes: true, attributeFilter: ['class'] })
  new MutationObserver(() => {
    renameForSpace()
    rescope()
  }).observe(document.body, { attributes: true, attributeFilter: ['data-space'] })
  new MutationObserver(() => renderQuick()).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  matchMedia(WIDE_Q).addEventListener('change', () => {
    if (!wide() && arranging) exit()
    apply()
  })
  window.addEventListener('storage', (e) => {
    if (e.key !== keyOf(scope)) return
    lay = load()
    apply()
  })
  apply()
  pull()
}
// the Formula sheet sits in a dock (then its button brings its tab forward)
export function formulasDocked() {
  return built && !lay.removed.includes('formulas')
}
// a docked panel out of view (tucked) or back in view; the dock it leaves empty folds away
export function isTucked(id) {
  return built && lay.tucked.includes(id)
}
export function tuck(id, on = true) {
  if (!TUCKABLE[id] || on === lay.tucked.includes(id)) return
  lay.tucked = on ? [...lay.tucked, id] : lay.tucked.filter((x) => x !== id)
  save()
  updateDocks()
  if (!on) reveal(id)
}
export function reveal(id) {
  for (const g of [...lay.left, ...lay.right]) {
    if (!g.includes(id)) continue
    if (lay.tucked.includes(id)) {
      lay.tucked = lay.tucked.filter((x) => x !== id)
      save()
    }
    lay.active[g[0]] = id
    if (focusOn) setFocus(false)
    updateDocks()
    return true
  }
  return false
}
export function afterSignIn() {
  pull()
}
