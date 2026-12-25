// The command palette (Ctrl/Cmd+K) and the keyboard shortcuts sheet (?). Plain DOM and no app state: app.js hands
// over a function that lists the commands that make sense right now, and the shortcuts to show.
//
// A command: { label, hint?, group: 'Actions' | 'Toggles' | 'Tasks' | 'Sets', keys?, words?, run() }
// Every row has an icon: icon (one SVG path, 16 px box), svg (the inner markup of a 16 px icon) or tile ({ cls, glyph }:
// an area's coloured tile, for lobbies and topics). A toggle may carry on (its state, drawn as a switch) and pin:
// { top, panel, set(where) }: pins for the quick actions (public/arrange.js). A pin keeps the palette open.
//
// Settings (the third mode, and found by typing in Search): app.js hands over settings(), a list of sections
// { id, title, svg, rows }. A row: { id, label, desc, svg, control, off? } where control is
//   { type: 'switch', on, set(on) }            a switch
//   { type: 'seg', value, options: [[v, label, svg?]], set(v) }   a choice of a few
//   { type: 'step', value, min, max, unit, set(v) }               a number with − and +
//   { type: 'go', run(), keys? }                                  an action (closes the palette)
// and off is a short reason when the control cannot be used here. Changing a setting keeps the palette open.

import { t } from './i18n.js'
import { lobbyTex, marked } from './lobbytex.js'

export const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '')
export const modKey = () => (isMac() ? '⌘' : 'Ctrl')

const escHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const fold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

// how well the query matches a text: every query character in order, with extra points for word starts and runs;
// null when it does not match. Returns the matched positions for highlighting.
export function fuzzy(query, text) {
  const q = fold(query).replace(/\s+/g, ' ').trim()
  if (!q) return { score: 0, at: [] }
  const t = fold(text)
  // a plain substring wins
  const sub = t.indexOf(q)
  if (sub >= 0) {
    const start = sub === 0 || /[\s·(\-_/]/.test(t[sub - 1])
    return { score: 100 + (start ? 50 : 0) - sub * 0.5 - t.length * 0.05, at: [...q].map((_, i) => sub + i) }
  }
  let score = 0
  let ti = 0
  let run = 0
  const at = []
  for (const ch of q) {
    if (ch === ' ') continue
    const found = t.indexOf(ch, ti)
    if (found < 0) return null
    const start = found === 0 || /[\s·(\-_/]/.test(t[found - 1])
    run = found === ti ? run + 1 : 0
    score += 1 + (start ? 6 : 0) + run * 2 - Math.min(found - ti, 8) * 0.3
    at.push(found)
    ti = found + 1
  }
  return { score: score - t.length * 0.05, at }
}

const highlight = (text, at) => {
  if (!at.length) return escHtml(text)
  const marks = new Set(at)
  let out = ''
  let open = false
  ;[...String(text)].forEach((ch, i) => {
    const m = marks.has(i)
    if (m && !open) out += '<mark>'
    if (!m && open) out += '</mark>'
    open = m
    out += escHtml(ch)
  })
  return out + (open ? '</mark>' : '')
}

// the three modes: Search (commands, tasks, sets, lobbies), Map (the lobbies laid out by area), Settings (every
// setting of the app, grouped). Tab goes round them.
const MODES = [
  ['search', 'Search', '<circle cx="7" cy="7" r="4.25"/><path d="m10.2 10.2 3.3 3.3"/>'],
  ['map', 'Map', '<path d="M2.5 4.2 6 2.8l4 1.6 3.5-1.4v8.8L10 13.2l-4-1.6-3.5 1.4zM6 2.8v8.8M10 4.4v8.8"/>'],
  ['settings', 'Settings', '<path d="M2.5 4.5h6.5M12 4.5h1.5M2.5 11.5H4M7 11.5h6.5"/><circle cx="10.5" cy="4.5" r="1.5"/><circle cx="5.5" cy="11.5" r="1.5"/>'],
]
const svg16 = (inner) => `<svg viewBox="0 0 16 16" aria-hidden="true">${inner}</svg>`
// the icon of a row: an area tile, drawn markup, or one path
function iconOf(c) {
  if (c.tile) return `<span class="pal-tile tile s ${escHtml(c.tile.cls || 'a-none')}" aria-hidden="true">${c.tile.glyph}</span>`
  const inner = c.svg || (c.icon ? `<path d="${escHtml(c.icon)}"/>` : '')
  if (!inner) return '<span class="pal-ic none" aria-hidden="true"></span>'
  return `<span class="pal-ic${c.on ? ' on' : ''}" aria-hidden="true">${svg16(inner)}</span>`
}
// a setting's control, drawn on the right of its row. Inside an option of the list it is a picture of the control
// (aria-hidden spans, no buttons in an option): the option itself says its state (stateOf), the keys and a click
// on a part change it.
function controlOf(row) {
  const k = row.control || {}
  const off = row.off ? ' off' : ''
  if (k.type === 'switch') return `<span class="pal-switch${off}" data-ctl="switch" aria-hidden="true" data-on="${Boolean(k.on)}"><i></i></span>`
  if (k.type === 'seg')
    return `<span class="pal-seg${off}" aria-hidden="true">${k.options
      .map(([v, label, d]) => `<span class="pal-opt" data-ctl="seg" data-v="${escHtml(v)}" data-on="${v === k.value}">${d ? svg16(d) : ''}<span>${escHtml(t(label))}</span></span>`)
      .join('')}</span>`
  if (k.type === 'step')
    return `<span class="pal-step${off}" aria-hidden="true"><span class="pal-b" data-ctl="dec" data-dis="${k.value <= k.min}">−</span><output>${escHtml(k.value)}</output><span class="pal-b" data-ctl="inc" data-dis="${k.value >= k.max}">+</span></span>`
  if (k.type === 'go') return k.keys ? `<kbd>${escHtml(k.keys)}</kbd>` : '<span class="pal-go" aria-hidden="true">›</span>'
  return ''
}
// what a screen reader hears after the name: the state of the control
function stateOf(row) {
  const k = row.control || {}
  if (k.type === 'switch') return t(k.on ? 'On' : 'Off')
  if (k.type === 'seg') return t((k.options.find((o) => o[0] === k.value) || [])[1] || '')
  if (k.type === 'step') return String(k.value)
  return ''
}
// a toggle from the commands (on/off) also gets a switch, so its state reads at a glance
const isToggle = (c) => typeof c.on === 'boolean'

// map (optional): () => the map's markup (public/app.js mapHtml), its lobbies as a.alob[data-map-lobby];
// pickLobby(id) opens one. settings (optional): () => the sections described at the top of this file.
export function createPalette({ commands, shortcuts, map = null, pickLobby = null, settings = null }) {
  const root = document.createElement('div')
  root.className = 'palette hidden'
  root.innerHTML = `
    <div class="palette-card" role="dialog" aria-modal="true" aria-label="Commands">
      <input class="palette-input" type="text" role="combobox" aria-expanded="true" aria-controls="palette-list" aria-autocomplete="list"
        placeholder="Tasks, lobbies, commands, settings" autocomplete="off" spellcheck="false" />
      <div class="palette-modes" role="group" aria-label="Show">${MODES.filter(([m]) => (m === 'map' ? map : m === 'settings' ? settings : true))
        .map(([m, label, d]) => `<button type="button" data-pmode="${m}" aria-pressed="${m === 'search'}">${svg16(d)}<span>${label}</span></button>`)
        .join('')}</div>
      <button type="button" class="palette-close" data-cancel>Cancel</button>
      <ul class="palette-list" id="palette-list" role="listbox" aria-label="Results"></ul>
      ${map ? '<div class="palette-map" aria-label="Map of the lobbies"></div>' : ''}
      <div class="palette-foot"><span class="pf-search">↑↓ choose · Enter run · Esc close · Tab ${map ? 'map' : 'settings'}</span>${map ? `<span class="pf-map hidden">←↑↓→ move · Enter open the lobby · Esc close · Tab ${settings ? 'settings' : 'search'}</span>` : ''}${settings ? '<span class="pf-settings hidden">↑↓ choose · ←→ or Enter change · Esc close · Tab search</span>' : ''} · <a href="#" data-keys>Shortcuts (?)</a></div>
    </div>`
  const sheet = document.createElement('div')
  sheet.className = 'palette hidden'
  sheet.innerHTML = `<div class="palette-card sheet" role="dialog" aria-modal="true" aria-labelledby="keys-title" tabindex="-1">
      <div class="modal-head"><h2 id="keys-title">Keyboard shortcuts</h2><button type="button" class="btn ghost" data-close aria-label="Close">✕</button></div>
      <dl class="keys"></dl></div>`
  document.body.append(root, sheet)
  const input = root.querySelector('.palette-input')
  const list = root.querySelector('.palette-list')
  const PLACEHOLDER = { search: input.placeholder, settings: 'Find a setting' }
  let items = []
  let active = 0
  let returnFocus = null
  const mapBox = root.querySelector('.palette-map')
  let mode = 'search'
  let mapAt = 0
  const modes = MODES.map(([m]) => m).filter((m) => (m === 'map' ? map : m === 'settings' ? settings : true))
  const mapItems = () => (mapBox ? [...mapBox.querySelectorAll('a.alob')] : [])
  function markMap() {
    const xs = mapItems()
    xs.forEach((a, i) => a.classList.toggle('kb', i === mapAt))
    xs[mapAt]?.scrollIntoView({ block: 'nearest' })
  }
  function setMode(m, { keepQuery = false } = {}) {
    if (!modes.includes(m)) return
    const was = mode
    mode = m
    root.classList.toggle('map-mode', m === 'map')
    root.classList.toggle('settings-mode', m === 'settings')
    root.querySelectorAll('[data-pmode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.pmode === m)))
    root.querySelector('.pf-search')?.classList.toggle('hidden', m !== 'search')
    root.querySelector('.pf-map')?.classList.toggle('hidden', m !== 'map')
    root.querySelector('.pf-settings')?.classList.toggle('hidden', m !== 'settings')
    input.placeholder = PLACEHOLDER[m] || PLACEHOLDER.search
    if (was !== m && !keepQuery) input.value = ''
    if (was !== m) active = 0
    if (m === 'map') {
      mapBox.innerHTML = map()
      const xs = mapItems()
      const here = xs.findIndex((a) => a.classList.contains('here'))
      mapAt = here >= 0 ? here : 0
      markMap()
      input.setAttribute('aria-activedescendant', '')
    } else render()
    input.focus()
  }
  const nextMode = (d = 1) => modes[(modes.indexOf(mode) + d + modes.length) % modes.length]
  // the arrows on the map: left and right along the lobbies, up and down to the nearest lobby of the row above or below
  function moveMap(key) {
    const xs = mapItems()
    if (!xs.length) return
    if (key === 'ArrowLeft' || key === 'ArrowRight') mapAt = (mapAt + (key === 'ArrowRight' ? 1 : -1) + xs.length) % xs.length
    else {
      const r = xs[mapAt].getBoundingClientRect()
      const cx = r.left + r.width / 2
      const down = key === 'ArrowDown'
      let best = -1
      let bestD = Infinity
      xs.forEach((a, i) => {
        const q = a.getBoundingClientRect()
        const dy = down ? q.top - r.bottom : r.top - q.bottom
        if (dy < -2) return
        const d = dy * 4 + Math.abs(q.left + q.width / 2 - cx)
        if (d < bestD) (bestD = d), (best = i)
      })
      if (best >= 0) mapAt = best
    }
    markMap()
  }
  function pickMap(i = mapAt) {
    const a = mapItems()[i]
    if (!a) return
    close(false)
    setTimeout(() => pickLobby?.(a.dataset.mapLobby), 0)
  }

  // the settings as rows: { c } where c is a row with section (its title) and group 'Settings'
  function settingRows() {
    const out = []
    for (const sec of settings ? settings() : []) for (const r of sec.rows || []) out.push({ ...r, group: 'Settings', section: sec.title, sectionSvg: sec.svg })
    return out
  }

  function row(c, i, at, { head = '', withDesc = false } = {}) {
    const setting = c.group === 'Settings'
    const right = setting ? controlOf(c) : `${c.hint ? `<span class="palette-hint">${escHtml(c.hint)}</span>` : ''}${c.pin ? pins(c) : ''}${isToggle(c) ? controlOf({ label: c.label, control: { type: 'switch', on: c.on } }) : ''}${c.keys ? `<kbd>${escHtml(c.keys)}</kbd>` : ''}`
    const desc = setting && (withDesc || c.off) ? `<span class="palette-desc">${escHtml(c.off || c.desc || '')}</span>` : ''
    const where = setting && !withDesc ? `<span class="palette-hint">${escHtml(c.section)}</span>` : ''
    return `${head}<li role="option" id="pal-${i}" data-i="${i}" class="palette-item${setting ? ' pal-setting' : ''}${c.off ? ' off' : ''}${i === active ? ' active' : ''}" aria-selected="${i === active}"${c.off ? ' aria-disabled="true"' : ''}${setting || isToggle(c) ? ` aria-description="${escHtml(setting ? stateOf(c) : t(c.on ? 'On' : 'Off'))}"` : ''}>
      ${iconOf(setting ? { svg: c.svg } : c)}<span class="palette-text"><span class="palette-label">${c.group === 'Topics' && marked(c.label) !== c.label ? lobbyTex(c.label) : highlight(t(c.label), at)}</span>${desc}</span>${where}${right}</li>`
  }

  function render() {
    const q = input.value
    let shown
    let html
    if (mode === 'settings') {
      const all = settingRows()
      if (!q.trim()) shown = all.map((c) => ({ c, at: [] }))
      else {
        shown = []
        for (const c of all) {
          // the label as shown (in the app's language); the English and the extra words count as whole words
          const m = fuzzy(q, t(c.label))
          const w = m ? null : fuzzy(q, `${t(c.section)} ${t(c.desc || '')} ${c.label} ${c.section} ${c.desc || ''} ${c.words || ''}`)
          if (!m && !(w && w.score >= 100)) continue
          shown.push({ c, at: m ? m.at : [], score: m ? m.score : w.score - 20 })
        }
        shown.sort((a, b) => b.score - a.score)
      }
      items = shown
      active = Math.min(active, Math.max(0, items.length - 1))
      let sec = null
      html = items
        .map(({ c, at }, i) => {
          const head = !q.trim() && c.section !== sec ? `<li class="palette-group pal-sec" role="presentation">${c.sectionSvg ? svg16(c.sectionSvg) : ''}${escHtml((sec = c.section))}</li>` : ''
          return row(c, i, at, { head, withDesc: true })
        })
        .join('')
    } else {
      const all = commands()
      if (!q.trim()) {
        // nothing typed: the actions and toggles, then the latest tasks and sets, then the lobbies
        const top = (c) => c.group === 'Actions' || c.group === 'Toggles'
        const of = (g, n) => all.filter((c) => c.group === g).slice(0, n)
        shown = [...all.filter(top), ...of('Tasks', 8), ...of('Sets', 8), ...of('Lobbies', 60)].map((c) => ({ c, at: [] }))
      } else {
        shown = []
        for (const c of [...all, ...settingRows()]) {
          const m = fuzzy(q, t(c.label))
          // the extra words (and the English) only count as a whole piece of text, never as scattered letters
          const extra = [t(c.label) !== c.label ? c.label : '', c.group === 'Settings' ? `${t(c.desc || '')} ${t(c.section)}` : '', c.words || ''].join(' ').trim()
          const w = m ? null : extra && fuzzy(q, extra)
          if (!m && !(w && w.score >= 100)) continue
          shown.push({ c, at: m ? m.at : [], score: (m ? m.score : w.score - 20) + (c.group === 'Actions' || c.group === 'Toggles' ? 5 : 0) + (c.group === 'Settings' ? 3 : 0) })
        }
        shown.sort((a, b) => b.score - a.score)
        shown = shown.slice(0, 60)
      }
      items = shown
      active = Math.min(active, Math.max(0, items.length - 1))
      let group = null
      html = items
        .map(({ c, at }, i) => {
          const head = !q.trim() && c.group !== group ? `<li class="palette-group" role="presentation">${escHtml((group = c.group))}</li>` : ''
          return row(c, i, at, { head })
        })
        .join('')
    }
    list.innerHTML = items.length ? html : `<li class="palette-empty" role="presentation">${mode === 'settings' ? 'No setting matches. Try another word, or Tab to search everything.' : 'Nothing matches. Try another word, or Esc to close.'}</li>`
    input.setAttribute('aria-activedescendant', items.length ? `pal-${active}` : '')
    list.querySelector('.active')?.scrollIntoView({ block: 'nearest' })
  }

  // quick action pins: to the top bar and to the Quick actions panel
  function pins(c) {
    const b = (where, on, label, path) =>
      `<span class="pal-pin${on ? ' on' : ''}" data-pin="${where}" aria-hidden="true" title="${on ? 'Unpin from' : 'Pin to'} the ${where === 'top' ? 'top bar' : 'Quick actions panel'}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="${path}"/></svg>${label}</span>`
    return `<span class="pal-pins">${b('top', c.pin.top, 'Top bar', 'M2 4a1.5 1.5 0 0 1 1.5-1.5h9A1.5 1.5 0 0 1 14 4v8a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 12zM2 6h12M9.5 4.25h2.5')}${b('panel', c.pin.panel, 'Panel', 'M2 4a1.5 1.5 0 0 1 1.5-1.5h9A1.5 1.5 0 0 1 14 4v8a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 12zM6 2.5v11M3.5 6h1M3.5 8.5h1')}</span>`
  }

  function move(d) {
    if (!items.length) return
    active = (active + d + items.length) % items.length
    list.querySelectorAll('.palette-item').forEach((li) => {
      const on = Number(li.dataset.i) === active
      li.classList.toggle('active', on)
      li.setAttribute('aria-selected', on)
    })
    input.setAttribute('aria-activedescendant', `pal-${active}`)
    list.querySelector('.active')?.scrollIntoView({ block: 'nearest' })
  }

  // a setting changes in place: the palette stays open and redraws with the new state
  function change(c, how, v) {
    const k = c.control
    if (!k || c.off) return
    if (k.type === 'go') return run(items.findIndex((x) => x.c === c))
    let p
    if (k.type === 'switch') p = k.set(how === 'set' ? v : how === 'left' ? false : how === 'right' ? true : !k.on)
    else if (k.type === 'seg') {
      const vs = k.options.map((o) => o[0])
      const at = vs.indexOf(k.value)
      const to = how === 'set' ? v : how === 'left' ? vs[Math.max(0, at - 1)] : how === 'right' ? vs[Math.min(vs.length - 1, at + 1)] : vs[(at + 1) % vs.length]
      if (to === k.value) return
      p = k.set(to)
    } else if (k.type === 'step') {
      const to = Math.max(k.min, Math.min(k.max, k.value + (how === 'left' ? -1 : how === 'right' || how === 'enter' ? 1 : 0)))
      if (to === k.value) return
      p = k.set(to)
    }
    Promise.resolve(p)
      .catch((e) => console.error(e))
      .then(() => !root.classList.contains('hidden') && mode !== 'map' && render())
  }

  function run(i) {
    const it = items[i]
    if (!it) return
    if (it.c.group === 'Settings' && it.c.control?.type !== 'go') return change(it.c, 'enter')
    if (it.c.off) return
    close(false)
    const go = it.c.control?.run || it.c.run
    // in a task of its own, after timers that are already due: an editor that was typed in a moment ago reports its
    // change in such a timer, and a command that leaves the task (Back, another task) must see that change
    setTimeout(() => Promise.resolve().then(() => go()).catch((e) => console.error(e)), 0)
  }

  function open({ mapMode = false, settingsMode = false } = {}) {
    if (!sheet.classList.contains('hidden')) closeSheet(false)
    const want = mapMode ? 'map' : settingsMode ? 'settings' : null
    if (!root.classList.contains('hidden')) {
      if (want && mode !== want) return setMode(want)
      return input.select()
    }
    returnFocus = document.activeElement
    // a dialog of the browser's own (a lobby's introduction) holds everything outside it still: open inside it
    const place = document.querySelector('dialog:modal') || document.body
    if (root.parentNode !== place) place.append(root, sheet)
    input.value = ''
    active = 0
    root.classList.remove('hidden')
    document.body.classList.add('palette-open')
    mode = ''
    setMode(want && modes.includes(want) ? want : 'search')
    input.focus()
  }
  function close(restore = true) {
    root.classList.add('hidden')
    document.body.classList.remove('palette-open')
    if (restore && returnFocus?.focus) returnFocus.focus()
  }

  function openSheet() {
    if (!root.classList.contains('hidden')) close(false)
    returnFocus = returnFocus && !root.classList.contains('hidden') ? returnFocus : document.activeElement
    sheet.querySelector('.keys').innerHTML = shortcuts()
      .map(([k, what]) => `<dt>${k.split(' / ').map((x) => `<kbd>${escHtml(x)}</kbd>`).join(' or ')}</dt><dd>${escHtml(what)}</dd>`)
      .join('')
    sheet.classList.remove('hidden')
    document.body.classList.add('palette-open')
    sheet.querySelector('.sheet').focus()
  }
  function closeSheet(restore = true) {
    sheet.classList.add('hidden')
    document.body.classList.remove('palette-open')
    if (restore && returnFocus?.focus) returnFocus.focus()
  }

  input.addEventListener('input', () => {
    active = 0
    if (mode === 'map') setMode('search', { keepQuery: true }) // typing searches
    else render()
  })
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Tab' && modes.length > 1) {
      e.preventDefault()
      return setMode(nextMode(e.shiftKey ? -1 : 1))
    }
    if (mode === 'map') {
      if (/^Arrow/.test(e.key)) {
        e.preventDefault()
        return moveMap(e.key)
      }
      if (e.key === 'Enter') {
        e.preventDefault()
        return pickMap()
      }
    }
    const cur = items[active]?.c
    // ← and → change the chosen setting; in the input they still move the caret while something is typed
    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && cur?.group === 'Settings' && cur.control?.type !== 'go' && (!input.value || mode === 'settings')) {
      e.preventDefault()
      return change(cur, e.key === 'ArrowLeft' ? 'left' : 'right')
    }
    if (e.key === 'ArrowDown' || (e.ctrlKey && e.key === 'n')) {
      e.preventDefault()
      move(1)
    } else if (e.key === 'ArrowUp' || (e.ctrlKey && e.key === 'p')) {
      e.preventDefault()
      move(-1)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      run(active)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation() // what is open under it stays open
      close() // Escape always closes, whatever the mode (Tab switches modes)
    } else if (e.key === 'Tab') e.preventDefault() // the focus stays in the palette
  })
  list.addEventListener('mousedown', (e) => e.preventDefault()) // keep the focus in the input
  list.addEventListener('click', (e) => {
    const li = e.target.closest('.palette-item')
    if (!li) return
    const it = items[Number(li.dataset.i)]
    const pin = e.target.closest('[data-pin]')
    if (pin) {
      it?.c.pin?.set(pin.dataset.pin)
      render()
      input.focus()
      return
    }
    const ctl = e.target.closest('[data-ctl]')
    if (ctl && it?.c.group === 'Settings') {
      active = Number(li.dataset.i)
      const t = ctl.dataset.ctl
      if (t === 'seg') return change(it.c, 'set', ctl.dataset.v)
      if (t === 'dec' || t === 'inc') return change(it.c, t === 'dec' ? 'left' : 'right')
      return change(it.c, 'toggle')
    }
    run(Number(li.dataset.i))
  })
  root.querySelectorAll('[data-pmode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.pmode)))
  if (map) {
    mapBox.addEventListener('mousedown', (e) => e.preventDefault())
    mapBox.addEventListener('click', (e) => {
      const a = e.target.closest('a.alob')
      if (!a) return
      e.preventDefault()
      pickMap(mapItems().indexOf(a))
    })
  }
  // touch screens have no Esc: a Cancel button in the input row (shown on touch and narrow screens only)
  root.querySelector('[data-cancel]').addEventListener('click', () => close())
  root.addEventListener('mousedown', (e) => {
    if (e.target === root) close()
  })
  root.querySelector('[data-keys]').addEventListener('click', (e) => {
    e.preventDefault()
    openSheet()
  })
  sheet.addEventListener('mousedown', (e) => {
    if (e.target === sheet) closeSheet()
  })
  sheet.querySelector('[data-close]').addEventListener('click', () => closeSheet())
  sheet.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' || e.key === '?') {
      e.preventDefault()
      closeSheet()
    } else if (e.key === 'Tab') {
      e.preventDefault()
      sheet.querySelector('[data-close]').focus()
    }
  })

  const refreshMap = () => mode === 'map' && setMode('map')
  const isOpen = () => !root.classList.contains('hidden') || !sheet.classList.contains('hidden')
  return { open, close, render: () => !root.classList.contains('hidden') && mode !== 'map' && render(), openSheet, closeSheet, refreshMap, isOpen, mode: () => mode }
}
