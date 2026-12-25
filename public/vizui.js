// The visualizers in the page (public/cplx.js has the mathematics): a page with two views of one complex function.
//   Two planes       a dotted grid in the z-plane and where f carries it in the w-plane (Bend the grid)
//   Phase portrait   every point z coloured by the direction of f(z); zeros ringed, poles filled
// Both read the formula as it is typed, redraw at once in a coarse pass and then sharpen, and can hand the picture
// over (copied or saved as a PNG, always in the light colours of the paper) to be pasted into an answer.
//
// app.js opens the page and passes what belongs to the app: { host, formulaSrc(tex) -> the address of the picture
// of a formula, toast(text), onTab(name) }.

import * as C from './cplx.js'
import { createIterations } from './iterui.js'
import { createSequences } from './sequi.js'
import { createSeries } from './seriesui.js'
import { mathHtml, mathText, richTag, setRich, setMath, drawMath, measureMath, texReady, numTex, complexTex } from './texmath.js'
import { dressSlider } from './slider.js'
import { NIGHT, getLook, onLook, lookSwitch, latticePicture, posterMark, pickMenu, SAVE_LOOKS, fadeIn, BAND } from './looks.js'

const KEY = 'desq-viz'
const EXAMPLES = {
  phase: [
    { src: 'z^2 - 1', r: 2.4 },
    { src: 'z^3 - 1', r: 2.4 },
    { src: '1/z', r: 2.4 },
    { src: '(z^2 - 1)/(z^2 + 1)', r: 2.4 },
    { src: 'e^z', r: 4.2 },
    { src: 'sin z', r: 4.2 },
  ],
  // grid: the grid an example is best seen with (round: circles about 0 and rays), r: the half-height of the left view
  planes: [{ src: 'z^2' }, { src: '1/z', grid: 'round', r: 2.45 }, { src: 'e^z' }, { src: '(z - 1/2)/(1 - z/2)', grid: 'round', r: 1.3, wr: 1.3 }, { src: 'z + 1/z', grid: 'round', r: 2.45 }, { src: 'sin z' }],
}
// The examples of the Advanced mode, in place of the first ones. cx, cy: where the picture is centred; note: what to
// look for, shown while the example is on.
const ADVANCED = {
  phase: [
    { src: 'ζ(z)', cx: -4, cy: 14, r: 18, note: 'The zeros stacked above $\\frac{1}{2}$ are the ones the Riemann hypothesis is about.' },
    { src: 'Γ(z)', cx: -1, r: 5, note: 'A pole at $0$, $-1$, $-2$ and so on, and not a single zero.' },
    { src: '℘(z)', r: 1.6, note: 'One tile, repeated for ever to the right and upwards.' },
    { src: 'e^(1/z)', r: 0.6, note: 'Closer to $0$ it runs through almost every value, again and again.' },
    { src: 'sum(k = 0..∞, z^(2^k))', r: 1.15, note: 'The unit circle is a wall: this function cannot be continued past it anywhere.' },
    { src: 'prod(k = 1..∞, 1 − z^k)', r: 1.15, note: 'The factor $1 - z^k$ puts $k$ zeros on the unit circle. Together they fill it.' },
  ],
  planes: [
    { src: 'sum(k = 1..∞, 1 / k^z)' },
    { src: 'Γ(z)', note: 'It turns factorials into a function of every $z$: $\\Gamma(z + 1) = z!$' },
    { src: 'W(z)', wr: 2.6, note: 'It undoes $w e^w$. The grid tears open along the cut on the negative real axis.' },
    { src: 'erf(z)', wr: 3, note: 'The area under the bell curve $e^{-z^2}$, carried over to complex numbers.' },
    { src: '℘(z)', r: 0.6, wr: 14, at: { x: 0.25, y: 0.2 }, note: 'The grid is one tile, and $\\wp$ spreads it over the whole plane twice.' },
    { src: 'sum(k = 0..4, z^k / k!)', note: 'The first five terms of $e^z$. Raise the $4$ and watch the grid close in on $e^z$.' },
  ],
}
const DEFAULTS = { tab: 'planes', phase: { src: '(z^2 - 1)/(z^2 + 1)', bands: true, lines: true }, planes: { src: 'z^2', t: 1, grid: 'square' } }
const PHASE_HOME = { x: 0.5, y: 1.2 } // where the points stand while nobody moves them
const PLANES_HOME = { x: 1, y: 0.75 }
const TABS = ['planes', 'iter', 'seq', 'series', 'phase']

// the colours of a picture that leaves the page: the light theme of Mathematics, whatever is on screen
export const PAPER = { dark: false, ink: '#0d1721', ink2: '#36414d', muted: '#56626e', panel: '#ffffff', bg: '#f4f7fb', first: '#025da1', second: '#c58a00', font: "'Inter', system-ui, sans-serif", math: "'STIX Two Text', Georgia, serif" }

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const rgba = (hex, a) => {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex).trim())
  return m ? `rgba(${parseInt(m[1], 16)}, ${parseInt(m[2], 16)}, ${parseInt(m[3], 16)}, ${a})` : hex
}
const frag = (html) => {
  const t = document.createElement('template')
  t.innerHTML = html.trim()
  return t.content.firstElementChild
}

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || '{}')
    // before Two planes led (Dec 2026) every notebook was left on the phase portrait: those start on Two planes once
    return { tab: TABS.includes(s.tab) && s.v === 2 ? s.tab : DEFAULTS.tab, phase: { ...DEFAULTS.phase, ...(s.phase || {}) }, planes: { ...DEFAULTS.planes, ...(s.planes || {}) } }
  } catch (e) {
    return structuredClone(DEFAULTS)
  }
}

// the colours on screen, read from the page so the space (Mathematics, Physics) and the theme carry over
// A picture in a look of its own (looks.js) takes that look's colours: data-look on the host or a parent.
export function screenColours(host) {
  const look = host.closest?.('[data-look]')?.dataset.look
  if (look === 'night') return { ...NIGHT }
  if (look === 'paper' && document.documentElement.dataset.theme === 'dark') return { ...PAPER }
  const cs = getComputedStyle(host)
  const v = (name, fallback) => cs.getPropertyValue(name).trim() || fallback
  return { dark: document.documentElement.dataset.theme === 'dark', ink: v('--ink', PAPER.ink), ink2: v('--ink-2', PAPER.ink2), muted: v('--muted', PAPER.muted), panel: v('--panel', PAPER.panel), bg: v('--bg', PAPER.bg), first: v('--accent', PAPER.first), second: v('--viz-2', PAPER.second), font: PAPER.font, math: PAPER.math }
}

// how many decimals the readouts need at this zoom
const placesFor = (r) => clamp(2 + Math.ceil(-Math.log10(r / 2.4) - 1e-9), 2, 9)
// a tick value in words: as many decimals as the step has
// (marks half a unit apart say 1/2 and 3/2)
export const tickTex = (v, step) => (step >= 0.5 ? numTex(v) : C.fmtNum(v, clamp(Math.ceil(-Math.log10(step) - 1e-9), 0, 15)))
// The same mark on the imaginary axis: i, not 1i
export const tickTexI = (v, step) => { const s = tickTex(v, step); return s === '1' ? 'i' : s === '-1' || s === '−1' ? '-i' : s + 'i' }
const ORDER = { 2: 'double', 3: 'triple' }
// a long list shows the ones nearest to the middle of the picture, and says how many more there are
const LISTED = 8
function points(list, view, number, more) {
  const { r } = view
  if (!list) return '…'
  if (!list.length) return 'none in view'
  if (list.length >= 40) return 'more than fit here'
  const places = Math.max(3, placesFor(r))
  const far = (p) => Math.hypot(p.re - view.cx, p.im - view.cy)
  const some = list.length <= LISTED + 1 ? list : [...list].sort((a, b) => far(a) - far(b)).slice(0, LISTED).sort((a, b) => a.re - b.re || a.im - b.im)
  return some.map((p) => number(complexTex(p.re, p.im, places)) + (p.order > 1 ? ` (${ORDER[p.order] || 'order ' + p.order})` : '')).join(', ') + (some.length < list.length ? more(list.length - some.length) : '')
}
const pointsText = (list, view) => points(list, view, mathText, (n) => ` and ${n} more`)
const pointsHtml = (list, view) => points(list, view, mathHtml, (n) => ` <span>and ${n} more</span>`)

// ---------------------------------------------------------------- the formula field (every view has one)
// Two ways to write: Editor (the formula editor of the answers: what you type is drawn as you type it) and LaTeX
// (\frac{z^2-1}{z^2+1}, as the exam papers write it). Switching turns what is there into the other way, so nothing
// is retyped; the choice is remembered for every field. As in an answer, a formula that is not being written shows
// as its typeset picture; a press on it puts the caret there. The keys put in the commands with the cursor where the
// next thing goes.
const TEX_KEY = 'desq-viz-tex'
const texMode = { on: (() => {
  try {
    return localStorage.getItem(TEX_KEY) === '1'
  } catch (e) {
    return false
  }
})(), boxes: new Set() }
// The keys: only what is hard to find on a keyboard (fractions, powers and ln are typed). [what the key shows (as LaTeX for the picture, or plain), what it puts in, where the cursor goes]
const TEX_KEYS = [
  ['|z|', '\\left|z\\right|', 7],
  ['\\overline{z}', '\\overline{z}', 12],
  ['e^{x}', 'e^{}', 3],
  ['\\pi', '\\pi ', 4],
  ['\\sin', '\\sin ', 5],
  ['\\cos', '\\cos ', 5],
]
// the second row of keys, in the Advanced mode
const MORE_KEYS = [
  ['\\sum', '\\sum_{k=1}^{\\infty}', 18],
  ['\\prod', '\\prod_{k=1}^{\\infty}', 19],
  ['\\infty', '\\infty ', 7],
  ['k!', 'k!', 2],
  ['\\zeta', '\\zeta (z)', 9],
  ['\\Gamma', '\\Gamma (z)', 10],
]
// Advanced: other examples and more keys, for every formula field that has them (Two planes and Phase portrait). What
// a field can read is the same in both modes.
const ADV_KEY = 'desq-viz-advanced'
const advanced = { on: (() => {
  try {
    return localStorage.getItem(ADV_KEY) === '1'
  } catch (e) {
    return false
  }
})(), boxes: new Set() }
function setAdvanced(on) {
  advanced.on = on
  try {
    localStorage.setItem(ADV_KEY, on ? '1' : '0')
  } catch (e) {}
  for (const paint of advanced.boxes) paint()
}
// what a key asks of the formula editor: a command that takes the selection in, or leaves its box empty to type in
const KEY_CMDS = [[/^\\frac/, '\\frac'], [/^\\sqrt/, '\\sqrt'], [/^\\left\|/, '|'], [/^\\overline/, '\\overline']]
function pressKey(mf, put) {
  const cmd = KEY_CMDS.find(([re]) => re.test(put))?.[1]
  if (cmd) return mf.cmd(cmd)
  const power = /^(.*)\^\{\}$/.exec(put) // e^{} and ^{}: the caret goes up into the power
  if (!power) return mf.write(put.trim())
  if (power[1]) mf.write(power[1])
  mf.cmd('^')
}
const doubleSpaceOn = () => {
  try {
    return localStorage.getItem('desq-double-space') !== '0'
  } catch (e) {
    return true
  }
}
// "$...$", "\(...\)", "\[...\]" around a pasted formula say nothing more
const unwrap = (src) => String(src ?? '').trim().replace(/^\$\$?([\s\S]*?)\$\$?$/, '$1').replace(/^\\[([]([\s\S]*?)\\[)\]]$/, '$1')
// LaTeX as a person would type it: no \left( \right) around plain brackets
const texOf = (tree) => C.toTex(tree).replace(/\\left\(/g, '(').replace(/\\right\)/g, ')').replace(/\\left\|/g, '|').replace(/\\right\|/g, '|')

// { el, set(src), value(), tree() }; onChange(fn, tree, src, extra) is called for every formula that could be read.
// read(src) -> tree (C.parse by default); prefix: what stands before the field ('f(z) =')
export function formulaBox({ id, examples: first = [], more = [], formulaSrc, onChange, read: readTree = (s) => C.parse(s), prefix = 'f(z) =', label = 'f(z), a formula in z', exampleText = null, keys: firstKeys = TEX_KEYS, hint = '', names = null }) {
  const examples = [...first, ...more]
  const keys = more.length ? [...firstKeys, ...MORE_KEYS] : firstKeys
  // names: how z and c are shown ({ z: 'x', c: 'r' } for a sequence on the real line)
  const asTex = (t) => (names ? C.named(names, () => C.toTex(t)) : C.toTex(t))
  const asTexField = (t) => (names ? C.named(names, () => texOf(t)) : texOf(t))
  const asText = (t) => (names ? C.named(names, () => C.toText(t)) : C.toText(t))
  const el = frag(`<div class="viz-formula">
    <div class="viz-fieldrow">
      <label class="viz-field" for="${id}"><span class="viz-fz" aria-hidden="true">${mathHtml(prefix)}</span><span class="viz-mqbox"><span class="viz-mq"></span><img class="viz-set" alt="" /></span><input id="${id}" type="text" inputmode="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="${esc(label)}" aria-describedby="${id}-say" /></label>
      <div class="seg viz-mode" role="group" aria-label="Write the formula as"><button type="button" data-mode="plain" title="The formula editor, as in an answer: z^2 turns into a power, / into a fraction">Editor</button><button type="button" data-mode="tex" title="LaTeX: \\frac{z^2-1}{z^2+1}">LaTeX</button></div>
    </div>
    <div class="viz-keys-tex" role="group" aria-label="LaTeX commands" hidden>${keys.map((k, i) => `<button type="button" class="viz-key${i < firstKeys.length ? '' : ' more'}" data-key="${i}" title="${esc(k[1].trim())}" aria-label="Insert ${esc(k[1].trim())}"><img alt="" src="${esc(formulaSrc(k[0]))}" /></button>`).join('')}</div>
    <div class="viz-say" id="${id}-say" role="status"></div>
    <p class="viz-hint viz-note" hidden></p>
    ${examples.length ? `<div class="viz-chips" role="group" aria-label="Examples">${examples.map((e, i) => `<button type="button" class="viz-chip${i < first.length ? '' : ' more'}" data-ex="${i}" ${exampleText ? `>${esc(exampleText(e))}` : `aria-label="${esc(asText(readTree(e.src)))}"><img alt="${esc(asText(readTree(e.src)))}" src="${esc(formulaSrc(asTex(readTree(e.src))))}" />`}</button>`).join('')}</div>` : ''}
    ${hint ? richTag(hint, 'p', 'class="viz-hint viz-fhint"') : ''}
  </div>`)
  const input = el.querySelector('input')
  const say = el.querySelector('.viz-say')
  // the formula editor of the answers (MathQuill, from the editor bundle): what you write is drawn as you write it.
  // Without the bundle (or in LaTeX mode) the plain text field is used.
  const mqHost = el.querySelector('.viz-mq')
  let mf = null
  const MQ = window.MathQuill?.getInterface?.(2)
  if (MQ) {
    try {
      mf = MQ.MathField(mqHost, {
        spaceBehavesLikeTab: false,
        autoCommands: 'pi sqrt sum prod infty zeta Gamma wp',
        sumStartsWithNEquals: false,
        autoOperatorNames: 'sin cos tan cot sinh cosh tanh ln log exp arg Re Im Log erf',
        handlers: { edit: () => editorOn() && writing() && typed(), enter: () => mf.blur() },
      })
    } catch (e) {
      mf = null
    }
  }
  const editorOn = () => Boolean(mf) && !texMode.on
  const writing = () => mqHost.contains(document.activeElement)
  // the typeset formula lies over the editor while nothing is being written. The editor stays under it, unseen and
  // the same size, so a press lands in the formula where it was aimed.
  const set = el.querySelector('.viz-set')
  let setTex = null // the formula the picture shows, once it has loaded
  const rest = () => {
    const tex = mf ? mf.latex() : ''
    const on = editorOn() && !writing() && !el.classList.contains('bad') && tex !== ''
    el.classList.toggle('set', on && setTex === tex)
    if (!on || setTex === tex) return
    set.onload = () => {
      setTex = tex
      rest()
    }
    set.onerror = null // offline: the editor's own drawing stays
    set.src = formulaSrc(tex)
  }
  // Undo in the field: the editor has none of its own. Typing without a pause is one step.
  const past = { undo: [], redo: [], now: '', at: 0 }
  const startOver = () => Object.assign(past, { undo: [], redo: [], now: mf.latex(), at: 0 })
  function typed() {
    const tex = mf.latex()
    if (tex === past.now) return
    if (Date.now() - past.at > 500) past.undo.push(past.now)
    past.redo = []
    past.now = tex
    past.at = Date.now()
    read(tex)
  }
  const step = (from, to) => {
    if (!from.length) return
    to.push(past.now)
    past.now = from.pop() // before the editor is told, so its own report of the change is not a new step
    past.at = 0
    mf.latex(past.now)
    read(past.now)
  }
  let spaced = false // the last key was a space
  if (!mf) el.querySelector('.viz-mqbox').remove()
  else {
    const area = mqHost.querySelector('textarea')
    area.setAttribute('aria-label', label)
    area.setAttribute('aria-describedby', `${id}-say`)
    el.querySelector('.viz-field').addEventListener('click', (e) => {
      if (!editorOn() || mqHost.contains(e.target)) return
      e.preventDefault()
      mf.focus()
    })
    mqHost.addEventListener('focusin', rest)
    mqHost.addEventListener('focusout', () => {
      spaced = false
      setTimeout(() => {
        if (writing()) return
        if (late) read(mf.latex())
        rest()
      })
    })
    // The editor places powers and brackets by measuring them, which gives nothing while the page is hidden: once
    // the field has a size (and once the fonts are in) it measures again.
    let wide = false
    new ResizeObserver(() => {
      const now = mqHost.offsetWidth > 0
      if (now && !wide) mf.reflow()
      wide = now
    }).observe(mqHost)
    document.fonts?.ready?.then(() => mqHost.offsetWidth > 0 && mf.reflow())
    // the keys of the answers: Escape, Enter or two spaces finish the formula, Ctrl+Z and Ctrl+Shift+Z (or Y) step
    mqHost.addEventListener(
      'keydown',
      (e) => {
        const was = spaced
        spaced = e.key === ' ' && !e.repeat
        const mod = (e.ctrlKey || e.metaKey) && !e.altKey
        const k = e.key.toLowerCase()
        if (mod && (k === 'z' || k === 'y')) {
          if (k === 'y' || e.shiftKey) step(past.redo, past.undo)
          else step(past.undo, past.redo)
        } else if (e.key === 'Escape') mf.blur()
        else if (e.key === ' ' && e.repeat) spaced = false
        else if (was && spaced && doubleSpaceOn()) {
          mf.keystroke('Backspace')
          mf.blur()
        } else return
        e.preventDefault()
        e.stopPropagation()
      },
      true,
    )
    // a pasted formula, plain or LaTeX, with or without $ around it, goes in as the editor would write it
    mqHost.addEventListener(
      'paste',
      (e) => {
        const text = unwrap(e.clipboardData?.getData('text/plain') || '')
        if (!text) return
        e.preventDefault()
        e.stopPropagation()
        let tex = text
        try {
          tex = asTexField(readTree(text))
        } catch (err) {}
        mf.write(tex)
        typed()
      },
      true,
    )
  }
  const keyRow = el.querySelector('.viz-keys-tex')
  // a key whose picture is missing (offline) shows its command instead
  keyRow.querySelectorAll('img').forEach((im, i) => im.addEventListener('error', () => im.replaceWith(document.createTextNode(keys[i][1].trim()))))
  let lastTex = null
  let tree = null
  let late = 0 // an unfinished formula says what is missing only after a pause, not between two keys
  const note = el.querySelector('.viz-note')
  let mended = null // a formula that is one change away from being read: { tree, v }
  const wrong = (message, e = null) => {
    clearTimeout(late)
    late = 0
    el.classList.add('bad')
    input.setAttribute('aria-invalid', 'true')
    mended = e?.fix || null
    note.hidden = true
    say.innerHTML = richTag(message, 'span', 'class="viz-err"') + (mended ? `<button type="button" class="viz-chip viz-fix">${richTag(`Start at $${e.start} = 1$`)}</button>` : '')
    lastTex = null
    if (mf) rest()
  }
  let source = '' // what was last given to read(): the field's text, also while onChange runs
  function read(src, extra) {
    source = src
    clearTimeout(late)
    late = 0
    let t
    try {
      t = readTree(unwrap(src))
    } catch (e) {
      if (!(e instanceof C.FormulaError)) throw e
      if (editorOn() && writing() && !el.classList.contains('bad')) late = setTimeout(wrong, 900, e.message, e)
      else wrong(e.message, e)
      return
    }
    tree = t
    el.classList.remove('bad')
    input.removeAttribute('aria-invalid')
    const tex = asTex(t)
    if (editorOn()) {
      // the field itself shows how it reads
      if (lastTex !== null || say.firstChild) say.replaceChildren()
      lastTex = null
    } else if (tex !== lastTex) {
      lastTex = tex
      const text = asText(t)
      say.innerHTML = `<span class="viz-reads">Reads as</span><img class="viz-tex" alt="${esc(text)}" src="${esc(formulaSrc(tex))}" />`
      // without the picture of the formula (offline), the same in plain letters
      say.querySelector('img').addEventListener('error', (ev) => ev.target.replaceWith(frag(`<span class="viz-textf">${esc(text)}</span>`)))
    }
    const norm = C.toText(t)
    let about = ''
    el.querySelectorAll('.viz-chip[data-ex]').forEach((b, i) => {
      let same = false
      try {
        same = C.toText(readTree(examples[i].src)) === norm
      } catch (e) {}
      b.setAttribute('aria-pressed', String(same))
      if (same) about ||= examples[i].note || ''
    })
    about ||= drawnAs(t)
    note.hidden = !about
    if (about) setRich(note, about)
    onChange(C.compile(t), t, src, extra)
  }
  say.addEventListener('mousedown', (e) => e.target.closest('.viz-fix') && e.preventDefault())
  say.addEventListener('click', (e) => {
    if (!e.target.closest('.viz-fix') || !mended) return
    if (writing()) mf.blur()
    box.set(asTexField(mended))
  })
  // the field in the way of writing that is on: a formula that reads is turned over, one that doesn't is left
  const shown = (src) => {
    if (!texMode.on) {
      if (!/\\/.test(src)) return src
      try {
        return asText(readTree(unwrap(src)))
      } catch (e) {
        return src
      }
    }
    try {
      return asTexField(readTree(unwrap(src)))
    } catch (e) {
      return src
    }
  }
  const paintMode = () => {
    el.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.mode === 'tex') === texMode.on)))
    keyRow.hidden = !texMode.on && !editorOn()
    el.classList.toggle('tex', texMode.on)
    el.classList.toggle('mqon', editorOn())
    input.hidden = editorOn()
    input.placeholder = texMode.on ? '\\frac{z^2-1}{z^2+1}' : '(z^2 - 1)/(z^2 + 1)'
  }
  // the formula that was read, put into the editor
  const write = () => {
    if (!mf || !tree) return
    mf.latex(asTexField(tree))
    startOver()
    rest()
  }
  const box = {
    el,
    set(src, extra) {
      input.value = shown(src)
      read(src, extra)
      write()
    },
    value: () => source,
    tree: () => tree,
    // the way of writing changed (here or in another field): turn the formula over
    remode() {
      paintMode()
      if (tree) {
        input.value = texMode.on ? asTexField(tree) : asText(tree)
        read(input.value)
      }
      write()
    },
    focus: () => (editorOn() ? mf.focus() : input.focus()),
  }
  texMode.boxes.add(box)
  el.querySelector('.viz-mode').addEventListener('click', (e) => {
    const b = e.target.closest('[data-mode]')
    if (!b || (b.dataset.mode === 'tex') === texMode.on) return
    texMode.on = b.dataset.mode === 'tex'
    try {
      localStorage.setItem(TEX_KEY, texMode.on ? '1' : '0')
    } catch (err) {}
    for (const other of texMode.boxes) if (other.el.isConnected || other === box) other.remode()
    box.focus()
  })
  keyRow.addEventListener('mousedown', (e) => e.preventDefault()) // the field keeps its cursor
  keyRow.addEventListener('click', (e) => {
    const b = e.target.closest('[data-key]')
    if (!b) return
    const [, put, caret] = keys[+b.dataset.key]
    if (editorOn()) {
      mf.focus()
      past.at = 0 // a key is a step of its own
      pressKey(mf, put)
      typed()
      return
    }
    const a = input.selectionStart ?? input.value.length
    const z = input.selectionEnd ?? a
    // a selection goes into the first braces: select z^2, press \frac → \frac{z^2}{}
    const sel = input.value.slice(a, z)
    const brace = put.indexOf('{}')
    const text = sel && brace >= 0 ? put.slice(0, brace + 1) + sel + put.slice(brace + 1) : put
    input.setRangeText(text, a, z, 'end')
    const at = a + (sel && brace >= 0 ? brace + 1 + sel.length + 2 : caret)
    input.setSelectionRange(Math.min(at, a + text.length), Math.min(at, a + text.length))
    input.focus()
    read(input.value)
  })
  input.addEventListener('input', () => read(input.value))
  // a pasted LaTeX formula switches the field to LaTeX (and plain text to Plain) when it reads
  input.addEventListener('paste', (e) => {
    const text = e.clipboardData?.getData('text/plain') || ''
    if (!text || input.value.trim()) return
    const isTex = /\\[a-zA-Z]/.test(text)
    if (isTex === texMode.on) return
    try {
      readTree(unwrap(text))
    } catch (err) {
      return
    }
    texMode.on = isTex
    try {
      localStorage.setItem(TEX_KEY, texMode.on ? '1' : '0')
    } catch (err) {}
    for (const other of texMode.boxes) if (other !== box) other.remode()
    paintMode()
  })
  el.querySelector('.viz-chips')?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ex]')
    if (!b) return
    const ex = examples[+b.dataset.ex]
    box.set(ex.src, { example: ex })
  })
  paintMode()
  if (more.length) {
    const paint = () => el.classList.toggle('adv', advanced.on)
    advanced.boxes.add(paint)
    paint()
  }
  return box
}
// what to say under a formula with an endless sum: where the picture shows more than the sum, or less
function drawnAs(tree) {
  const n = C.noteOf(tree)
  if (!n) return ''
  if (n.kind === 'endless') return n.sum ? 'Blank where the sum does not converge.' : 'Blank where the product does not converge.'
  return n.s === 'z' ? 'The sum converges only where $\\operatorname{Re} z > 1$. The rest of the picture is its continuation, $\\zeta(z)$.' : 'Where the sum does not converge, the picture shows its continuation with $\\zeta$.'
}

// ---------------------------------------------------------------- pointers on a plane
// Mouse: moving reads a point, dragging pans, the wheel zooms. Touch: a tap reads a point, one finger pans,
// two fingers zoom. Keys: arrows move the point, + and − zoom, 0 resets.
// reading(on): a point is being read (the pointer is over the plane, or the keys move it) or no longer is, so the
// numbers about it can come and go with it.
export function attachPlane(canvas, { hover: point, pan, zoom, key, dbl, click, reading }) {
  let on = false
  const say = (now) => {
    if (now === on) return
    on = now
    reading?.(now)
  }
  const hover = point && ((...a) => (say(true), point(...a)))
  canvas.addEventListener('pointerleave', (e) => e.pointerType !== 'touch' && say(false))
  canvas.addEventListener('blur', () => say(false))
  const pts = new Map()
  let moved = false
  let pinch = 0
  const at = (e) => {
    const b = canvas.getBoundingClientRect()
    return { x: (e.clientX - b.left) / b.width, y: (e.clientY - b.top) / b.height, w: b.width, h: b.height }
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY })
    moved = false
    if (pts.size === 2) {
      const [a, b] = [...pts.values()]
      pinch = Math.hypot(a.x - b.x, a.y - b.y)
    }
    try {
      canvas.setPointerCapture(e.pointerId)
    } catch (err) {}
    if (e.pointerType !== 'touch') hover?.(at(e), true)
  })
  canvas.addEventListener('pointermove', (e) => {
    const was = pts.get(e.pointerId)
    if (!was) {
      if (e.pointerType === 'mouse') hover?.(at(e))
      return
    }
    const now = { x: e.clientX, y: e.clientY }
    if (pts.size === 2) {
      pts.set(e.pointerId, now)
      const [a, b] = [...pts.values()]
      const d = Math.hypot(a.x - b.x, a.y - b.y)
      if (pinch > 0 && d > 0) zoom?.(pinch / d, at({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 }))
      pinch = d
      moved = true
      return
    }
    const dx = now.x - was.x
    const dy = now.y - was.y
    if (!moved && Math.hypot(dx, dy) < 4) return
    moved = true
    pts.set(e.pointerId, now)
    const p = at(e)
    if (pan) {
      canvas.classList.add('grabbing')
      pan(dx / p.w, dy / p.h, p)
    } else hover?.(p)
  })
  const up = (e) => {
    if (!pts.has(e.pointerId)) return
    pts.delete(e.pointerId)
    pinch = 0
    canvas.classList.remove('grabbing')
    if (!moved && e.type === 'pointerup') {
      if (click) say(true), click(at(e))
      else hover?.(at(e), true)
    }
  }
  canvas.addEventListener('pointerup', up)
  canvas.addEventListener('pointercancel', up)
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!zoom) return
      e.preventDefault()
      const d = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY
      zoom(Math.exp(clamp(d, -240, 240) * 0.0016), at(e))
    },
    { passive: false },
  )
  // a double click zooms in on the point (with Shift, out)
  canvas.addEventListener('dblclick', (e) => {
    if (!dbl) return
    e.preventDefault()
    dbl(at(e), e.shiftKey)
  })
  canvas.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    if (!key?.(e.key, e.shiftKey)) return
    e.preventDefault()
    if (e.key.startsWith('Arrow')) say(true)
  })
}

// The point goes back to its place when nobody reads it any more, instead of staying at the edge where the pointer
// left. Returns a function that stops it (the pointer is back).
export function goHome(get, set, home, draw) {
  const a = { ...get() }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    set({ ...home })
    draw()
    return () => {}
  }
  let raf = 0
  const t0 = performance.now()
  const step = (t) => {
    const k = 1 - (1 - clamp((t - t0) / 320, 0, 1)) ** 3
    set({ x: a.x + (home.x - a.x) * k, y: a.y + (home.y - a.y) * k })
    draw()
    if (k < 1) raf = requestAnimationFrame(step)
  }
  raf = requestAnimationFrame(step)
  return () => cancelAnimationFrame(raf)
}

// a canvas as large as its box, in device pixels (at most `cap` of them); true when the size changed
export function fitCanvas(canvas, cap = 2.4e6, least = 1) {
  const b = canvas.getBoundingClientRect()
  if (b.width < 8 || b.height < 8) return null
  let k = Math.max(least, Math.min(window.devicePixelRatio || 1, 2))
  if (b.width * b.height * k * k > cap) k = Math.sqrt(cap / (b.width * b.height))
  const w = Math.max(16, Math.round(b.width * k))
  const h = Math.max(16, Math.round(b.height * k))
  const changed = canvas.width !== w || canvas.height !== h
  if (changed) {
    canvas.width = w
    canvas.height = h
  }
  return { w, h, k: w / b.width, changed }
}

// ---------------------------------------------------------------- smooth zoom
// A view { cx, cy, r } glides to the zoom asked for instead of jumping: the half-width moves in equal ratios
// (each frame a share of the way that is the same at every scale), and the point that was under the pointer stays
// under it the whole way. Wheel steps that come while it moves add up. frame() draws a quick picture of each
// step; settle() asks for the sharp one at the end. aspect: width / height of the view's box. lo: how far in, a number
// or a function that tells.
export function glider({ get, set, frame, settle, lo = 1e-6, hi = 1e6 }) {
  let tgt = null
  let raf = 0
  let last = 0
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches
  const place = (r) => ({ r, cx: tgt.ax - (tgt.fx - 0.5) * 2 * r * tgt.aspect, cy: tgt.ay + (tgt.fy - 0.5) * 2 * r })
  const tick = (t) => {
    raf = 0
    if (!tgt) return
    const dt = last ? Math.min(48, t - last) : 16
    last = t
    const v = get()
    const k = 1 - Math.exp(-dt / 65)
    let r = Math.exp(Math.log(v.r) + (Math.log(tgt.r) - Math.log(v.r)) * k)
    const done = Math.abs(Math.log(tgt.r / r)) < 0.003
    if (done) r = tgt.r
    set(place(r))
    if (done) {
      tgt = null
      last = 0
      settle()
    } else {
      frame()
      raf = requestAnimationFrame(tick)
    }
  }
  return {
    // factor > 1 zooms out; at: the pointer as fractions of the box ({ x, y }), or the middle
    zoom(factor, at = null, aspect = 1) {
      const v = get()
      const fx = at ? at.x : 0.5
      const fy = at ? at.y : 0.5
      const r = clamp((tgt ? tgt.r : v.r) * factor, typeof lo === 'function' ? lo() : lo, hi)
      tgt = { r, ax: v.cx + (fx - 0.5) * 2 * v.r * aspect, ay: v.cy - (fy - 0.5) * 2 * v.r, fx, fy, aspect }
      if (reduce()) {
        set(place(r))
        tgt = null
        settle()
        return
      }
      if (!raf) {
        last = 0
        raf = requestAnimationFrame(tick)
      }
    },
    // to a view (Reset): from the middle
    to(view) {
      const v = get()
      if (reduce() || !(v.r > 0)) {
        this.stop()
        set({ ...view })
        settle()
        return
      }
      // the centre travels with the zoom: anchored at the point that maps onto itself
      const q = view.r / v.r
      if (Math.abs(q - 1) < 1e-9) {
        this.stop()
        set({ ...view })
        settle()
        return
      }
      const ax = (view.cx - q * v.cx) / (1 - q)
      const ay = (view.cy - q * v.cy) / (1 - q)
      tgt = { r: view.r, ax, ay, fx: 0.5 + (ax - v.cx) / (2 * v.r), fy: 0.5 - (ay - v.cy) / (2 * v.r), aspect: 1 }
      if (!Number.isFinite(tgt.fx) || !Number.isFinite(tgt.fy) || Math.abs(tgt.fx) > 50 || Math.abs(tgt.fy) > 50) {
        this.stop()
        set({ ...view })
        settle()
        return
      }
      if (!raf) {
        last = 0
        raf = requestAnimationFrame(tick)
      }
    },
    stop() {
      if (raf) cancelAnimationFrame(raf)
      raf = 0
      tgt = null
      last = 0
    },
    busy: () => Boolean(tgt),
    // where it is going: the half-width, and the point that stays in its place
    target: () => tgt && { r: tgt.r, x: tgt.ax, y: tgt.ay },
    // the zero of the coordinates has moved
    shift(dx, dy) {
      if (tgt) tgt = { ...tgt, ax: tgt.ax + dx, ay: tgt.ay + dy }
    },
  }
}

// a picture kept with the view it shows, drawn again moved and scaled into another view while that one is being
// worked out (zooming and dragging stay smooth; the sharp picture follows when the view rests)
export function drawSnap(ctx, snap, view, W, H = W) {
  if (!snap) return
  const s = snap.view.r / view.r
  const w = W * s
  const h = H * s
  const x = ((snap.view.cx - snap.view.r * (W / H) - (view.cx - view.r * (W / H))) / (2 * view.r)) * H
  const y = ((view.cy + view.r - (snap.view.cy + snap.view.r)) / (2 * view.r)) * H
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = s > 1.5 ? 'low' : 'high'
  // part: only this square of the canvas is the picture (the graphics card uses fewer pixels while it moves)
  if (snap.part) ctx.drawImage(snap.canvas, ...snap.part, x, y, w, h)
  else ctx.drawImage(snap.canvas, x, y, w, h)
}
export function takeSnap(canvas, view, keep) {
  const c = keep?.canvas || document.createElement('canvas')
  c.width = canvas.width
  c.height = canvas.height
  c.getContext('2d').drawImage(canvas, 0, 0)
  return { canvas: c, view: { ...view } }
}

// ---------------------------------------------------------------- handing a picture over
const pngOf = (canvas) => new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('no picture'))), 'image/png'))
export async function copyPicture(canvas, toast) {
  try {
    if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') throw new Error('no clipboard')
    // the picture is handed over as a promise: Safari only lets a page copy while it is still answering the click
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngOf(canvas) })])
    toast('Picture copied. Paste it into an answer or a document.')
  } catch (e) {
    toast('This browser did not let the picture be copied. Use Save as PNG instead.')
  }
}
export async function savePicture(canvas, name) {
  const url = URL.createObjectURL(await pngOf(canvas))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}
const fileName = (kind, tree) => `desq-${kind}-${C.toText(tree).replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'f'}.png`

// a small tag in a corner of a picture: a formula (LaTeX), or words with math: false
export function tag(ctx, text, x, y, k, col, { math = true } = {}) {
  ctx.save()
  ctx.font = `600 ${12 * k}px ${col.font}`
  const size = 16 * k
  const m = math ? measureMath(ctx, text, size) : { w: ctx.measureText(text).width, up: 0, down: 0 }
  const h = Math.max(30 * k, m.up + m.down + 12 * k)
  ctx.fillStyle = rgba(col.panel, 0.86)
  ctx.beginPath()
  ctx.roundRect(x, y, m.w + 20 * k, h, 8 * k)
  ctx.fill()
  ctx.fillStyle = col.ink
  if (math) drawMath(ctx, text, x + 10 * k, y + h / 2, { size, base: 'middle' })
  else {
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, x + 10 * k, y + h / 2 + 0.5 * k)
  }
  ctx.restore()
}

// ---------------------------------------------------------------- drawing: the phase portrait
// the colours of a w × h patch of the view (a square of half-width view.r) starting at pixel row y0, as ImageData
export function phaseRows(fn, view, W, y0, rows, lut, opts, buf) {
  const n = W * rows
  if (!buf.xs || buf.xs.length < n) {
    buf.xs = new Float64Array(n)
    buf.ys = new Float64Array(n)
    buf.re = new Float64Array(n)
    buf.im = new Float64Array(n)
  }
  const step = (2 * view.r) / W
  const x0 = view.cx - view.r + step / 2
  for (let j = 0; j < rows; j++) {
    const y = view.cy + view.r - (y0 + j + 0.5) * step
    const o = j * W
    for (let i = 0; i < W; i++) {
      buf.xs[o + i] = x0 + i * step
      buf.ys[o + i] = y
    }
  }
  fn.many(buf.xs, buf.ys, n, buf.re, buf.im)
  const img = new ImageData(W, rows)
  C.shadeGrid(buf.re, buf.im, W, rows, img.data, lut, opts)
  return img
}

// axes, marks, zeros and poles and the point being read, over a phase portrait; S: the side in pixels, k: pixels
// per CSS pixel
export function phaseOverlay(ctx, S, k, view, col, { zp, probe, label } = {}) {
  const { cx, cy, r } = view
  const s = S / (2 * r)
  const X = (x) => (x - cx + r) * s
  const Y = (y) => (cy + r - y) * s
  ctx.clearRect(0, 0, S, S)
  ctx.lineCap = 'round'
  // on the colours, lines and letters are ink in light and near-white in dark
  const line = col.dark ? 'rgba(255, 255, 255, 0.62)' : 'rgba(13, 23, 33, 0.55)'
  const text = col.dark ? 'rgba(255, 255, 255, 0.92)' : 'rgba(13, 23, 33, 0.82)'
  // an axis that is out of view is drawn along the nearest edge, so the marks stay readable
  const ay = clamp(Y(0), 0, S)
  const ax = clamp(X(0), 0, S)
  const step = C.tickStep(r)
  ctx.strokeStyle = line
  ctx.lineWidth = 1 * k
  ctx.beginPath()
  ctx.moveTo(0, ay)
  ctx.lineTo(S, ay)
  ctx.moveTo(ax, 0)
  ctx.lineTo(ax, S)
  const marks = [...(zp?.zeros || []), ...(zp?.poles || [])]
  const near = (x, y) => marks.some((m) => Math.hypot(X(m.re) - x, Y(m.im) - y) < 16 * k)
  ctx.fillStyle = text
  const below = ay < S - 24 * k
  const leftSide = ax > 34 * k
  const labels = []
  for (let n = Math.ceil((cx - r) / step); n <= Math.floor((cx + r) / step); n++) {
    const v = n * step
    const x = X(v)
    if (x < 14 * k || x > S - 14 * k) continue
    ctx.moveTo(x, ay - 4 * k)
    ctx.lineTo(x, ay + 4 * k)
    if (n === 0 && Math.abs(ay - Y(0)) < 1) continue
    if (!near(x, ay)) labels.push([tickTex(v, step), x, below ? ay + 7 * k : ay - 18 * k, 'center'])
  }
  for (let n = Math.ceil((cy - r) / step); n <= Math.floor((cy + r) / step); n++) {
    const v = n * step
    const y = Y(v)
    if (y < 14 * k || y > S - 14 * k) continue
    ctx.moveTo(ax - 4 * k, y)
    ctx.lineTo(ax + 4 * k, y)
    if (n === 0) continue
    if (!near(ax, y)) labels.push([tickTexI(v, step), leftSide ? ax - 8 * k : ax + 8 * k, y - 6 * k, leftSide ? 'right' : 'left'])
  }
  ctx.stroke()
  for (const [t, x, y, align] of labels) drawMath(ctx, t, x, y, { size: 13 * k, align, base: 'top' })
  drawMath(ctx, '\\operatorname{Re}', S - 8 * k, below ? ay - 18 * k : ay + 6 * k, { size: 14 * k, align: 'right', base: 'top' })
  drawMath(ctx, '\\operatorname{Im}', leftSide ? ax + 8 * k : ax - 8 * k, 7 * k, { size: 14 * k, align: leftSide ? 'left' : 'right', base: 'top' })
  // a zero is a ring, a pole is a filled dot; both keep a light edge so they read on any colour
  for (const z of zp?.zeros || []) {
    ctx.beginPath()
    ctx.arc(X(z.re), Y(z.im), 5 * k, 0, 7)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    ctx.lineWidth = 1.6 * k
    ctx.strokeStyle = '#0d1721'
    ctx.stroke()
  }
  for (const z of zp?.poles || []) {
    ctx.beginPath()
    ctx.arc(X(z.re), Y(z.im), 6.5 * k, 0, 7)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    ctx.beginPath()
    ctx.arc(X(z.re), Y(z.im), 4.5 * k, 0, 7)
    ctx.fillStyle = '#0d1721'
    ctx.fill()
  }
  if (probe) {
    const px = X(probe.x)
    const py = Y(probe.y)
    ctx.beginPath()
    ctx.arc(px, py, 7.5 * k, 0, 7)
    ctx.lineWidth = 3.6 * k
    ctx.strokeStyle = '#0d1721'
    ctx.stroke()
    ctx.lineWidth = 1.8 * k
    ctx.strokeStyle = '#ffffff'
    ctx.stroke()
  }
  if (label) tag(ctx, label, 12 * k, 12 * k, k, col)
}

// ---------------------------------------------------------------- drawing: one of the two planes
// The dots of the grid for a view: lines of constant Re z and of constant Im z, a quarter of a mark apart, over
// the whole marks that fit in the view. kind: 0 Re on a mark, 1 Re between, 2 Im on a mark, 3 Im between.
// round: circles about 0 (kind 2 on a mark, 3 between) and rays every 15° (kind 0 every 45°, 1 between), out to
// the edge of the view; for maps like 1/z and the Möbius maps of the disc, which carry circles to circles
export function roundDots(view, aspect) {
  const G = C.tickStep(view.r)
  const g = G / 4
  const R = Math.max(G, Math.floor((0.92 * view.r * Math.min(1, aspect) + Math.hypot(view.cx, view.cy)) / g) * g)
  const rings = Math.round(R / g)
  const per = 144
  const rays = 24
  const along = rings * 6
  const n = rings * (per + 1) + rays * (along + 1)
  const x = new Float64Array(n)
  const y = new Float64Array(n)
  const kind = new Uint8Array(n)
  let o = 0
  for (let a = 1; a <= rings; a++) {
    const rr = a * g
    const m = Math.max(24, Math.round((per * a) / rings))
    for (let b = 0; b <= m && o < n; b++) {
      const t = (b * 2 * Math.PI) / m
      x[o] = rr * Math.cos(t)
      y[o] = rr * Math.sin(t)
      kind[o++] = a % 4 === 0 ? 2 : 3
    }
  }
  for (let a = 0; a < rays; a++) {
    const t = (a * 2 * Math.PI) / rays
    for (let b = 1; b <= along && o < n; b++) {
      x[o] = ((b * R) / along) * Math.cos(t)
      y[o] = ((b * R) / along) * Math.sin(t)
      kind[o++] = a % 3 === 0 ? 0 : 1
    }
  }
  return { x: x.subarray(0, o), y: y.subarray(0, o), kind: kind.subarray(0, o), n: o }
}
export function gridDots(view, aspect) {
  const G = C.tickStep(view.r)
  const g = G / 4
  const ext = Math.max(1, Math.floor((0.9 * view.r * Math.min(1, aspect)) / G)) * G
  const lo = Math.round(view.cx / G) * G - ext
  const loY = Math.round(view.cy / G) * G - ext
  const lines = Math.round((2 * ext) / g)
  const per = lines * 6
  const n = (lines + 1) * (per + 1) * 2
  const x = new Float64Array(n)
  const y = new Float64Array(n)
  const kind = new Uint8Array(n)
  let o = 0
  for (let a = 0; a <= lines; a++) {
    const major = a % 4 === 0 ? 0 : 1
    for (let b = 0; b <= per; b++) {
      const s = (b * 2 * ext) / per
      x[o] = lo + a * g
      y[o] = loY + s
      kind[o++] = major
      x[o] = lo + s
      y[o] = loY + a * g
      kind[o++] = 2 + major
    }
  }
  return { x, y, kind, n }
}

// one plane: axes, the dots at (px, py), the little circle and its centre
export function drawPlane(ctx, W, H, k, view, col, { px, py, kind, n, circle, centre, clear = true, ox = 0 }) {
  const s = H / (2 * view.r)
  const X = (x) => ox + W / 2 + (x - view.cx) * s
  const Y = (y) => H / 2 - (y - view.cy) * s
  ctx.save()
  ctx.beginPath()
  ctx.rect(ox, 0, W, H)
  ctx.clip()
  if (clear) ctx.clearRect(ox, 0, W, H)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  const ay = clamp(Y(0), 0, H)
  const ax = clamp(X(0), ox, ox + W)
  const step = C.tickStep(view.r)
  ctx.strokeStyle = rgba(col.ink, 0.28)
  ctx.lineWidth = 1 * k
  ctx.beginPath()
  ctx.moveTo(ox, ay)
  ctx.lineTo(ox + W, ay)
  ctx.moveTo(ax, 0)
  ctx.lineTo(ax, H)
  const hw = (view.r * W) / H
  for (let m = Math.ceil((view.cx - hw) / step); m <= Math.floor((view.cx + hw) / step); m++) {
    if (m === 0) continue
    ctx.moveTo(X(m * step), ay - 3.5 * k)
    ctx.lineTo(X(m * step), ay + 3.5 * k)
  }
  for (let m = Math.ceil((view.cy - view.r) / step); m <= Math.floor((view.cy + view.r) / step); m++) {
    if (m === 0) continue
    ctx.moveTo(ax - 3.5 * k, Y(m * step))
    ctx.lineTo(ax + 3.5 * k, Y(m * step))
  }
  ctx.stroke()
  // the dots, one colour and size at a time
  const sizes = [1.7, 1.1, 1.7, 1.1]
  for (let q = 0; q < 4; q++) {
    const rad = sizes[q] * k
    ctx.fillStyle = q < 2 ? col.first : col.second
    ctx.beginPath()
    for (let j = 0; j < n; j++) {
      if (kind[j] !== q) continue
      const x = X(px[j])
      const y = Y(py[j])
      if (!(x > ox - 4 && x < ox + W + 4 && y > -4 && y < H + 4)) continue
      ctx.moveTo(x + rad, y)
      ctx.arc(x, y, rad, 0, 6.2832)
    }
    ctx.fill()
  }
  // the marks at 1 and i, on a patch of the surface so the dots don't cut through them
  const mark = (t, x, y, align) => {
    if (x < ox + 10 * k || x > ox + W - 10 * k || y < 10 * k || y > H - 10 * k) return
    const m = measureMath(ctx, t, 13 * k)
    const w = m.w + 6 * k
    const h = Math.max(16 * k, m.up + m.down + 4 * k)
    ctx.fillStyle = rgba(col.panel, 0.94)
    ctx.beginPath()
    ctx.roundRect(align === 'center' ? x - w / 2 : x - w, y - h / 2, w, h, 4 * k)
    ctx.fill()
    ctx.fillStyle = rgba(col.ink, 0.72)
    drawMath(ctx, t, align === 'center' ? x : x - 3 * k, y, { size: 13 * k, align, base: 'middle' })
  }
  mark(tickTex(step, step), X(step), ay + 13 * k, 'center')
  mark(tickTexI(step, step), ax - 5 * k, Y(step), 'right')
  if (circle) {
    ctx.beginPath()
    let pen = false
    for (let j = 0; j < circle.n; j++) {
      const x = X(circle.x[j])
      const y = Y(circle.y[j])
      if (!isFinite(x) || !isFinite(y) || Math.abs(x) > 1e5 || Math.abs(y) > 1e5) {
        pen = false
        continue
      }
      if (pen) ctx.lineTo(x, y)
      else ctx.moveTo(x, y)
      pen = true
    }
    ctx.fillStyle = rgba(col.ink, 0.07)
    ctx.fill()
    ctx.strokeStyle = col.ink
    ctx.lineWidth = 1.5 * k
    ctx.stroke()
  }
  if (centre && isFinite(centre[0]) && isFinite(centre[1])) {
    ctx.beginPath()
    ctx.arc(X(centre[0]), Y(centre[1]), 4.5 * k, 0, 7)
    ctx.fillStyle = col.panel
    ctx.fill()
    ctx.lineWidth = 2 * k
    ctx.strokeStyle = col.ink
    ctx.stroke()
  }
  ctx.restore()
}

// ---------------------------------------------------------------- the page
export function createVisualizers({ host, formulaSrc, toast, onTab }) {
  const saved = load()
  let tab = saved.tab
  let shown = false
  const keep = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ v: 2, tab, phase: { src: ph.src, bands: ph.bands, lines: ph.lines }, planes: { src: pl.src, t: pl.t, grid: pl.grid } }))
    } catch (e) {}
  }

  host.innerHTML = `<div class="viz-top">
      <h1>Visualizers</h1>
      <div class="seg viz-tabs" role="tablist" aria-label="Visualizer">
        <button type="button" role="tab" id="viz-tab-planes" data-viz-tab="planes" aria-controls="viz-planes">Two planes</button>
        <button type="button" role="tab" id="viz-tab-iter" data-viz-tab="iter" aria-controls="viz-iter">Iterations</button>
        <button type="button" role="tab" id="viz-tab-seq" data-viz-tab="seq" aria-controls="viz-seq">Sequences</button>
        <button type="button" role="tab" id="viz-tab-series" data-viz-tab="series" aria-controls="viz-series">Series</button>
        <button type="button" role="tab" id="viz-tab-phase" data-viz-tab="phase" aria-controls="viz-phase">Phase portrait</button>
      </div>
      <div class="viz-lookbox"><div class="seg viz-adv" role="group" aria-label="Formulas"><button type="button" data-adv="0">Basic</button><button type="button" data-adv="1" title="Sums, products and special functions">Advanced</button></div><span data-slot="look"></span></div>
    </div>
    <section class="viz viz-phase" id="viz-phase" role="tabpanel" aria-labelledby="viz-tab-phase" hidden>
      <div class="viz-fig">
        <canvas class="viz-base" aria-hidden="true"></canvas>
        <canvas class="viz-over" tabindex="0" role="application" aria-describedby="viz-read"></canvas>
        <div class="viz-zoom" role="group" aria-label="Zoom">
          <button type="button" data-z="in" aria-label="Zoom in">+</button>
          <button type="button" data-z="out" aria-label="Zoom out">−</button>
          <button type="button" data-z="reset">Reset</button>
        </div>
      </div>
      <div class="viz-side">
        <div class="viz-intro">
          <p class="eyebrow">Complex functions</p>
          <h2>Phase portrait</h2>
          ${richTag('Each point $z$ takes the colour of the direction of $f(z)$. All colours meet at a zero or a pole. One band is one doubling of $|f(z)|$.', 'p')}
        </div>
        <div data-slot="formula"></div>
        <div class="viz-legend">
          <div class="viz-wheel" aria-hidden="true"><canvas width="192" height="192"></canvas><span class="w0">${mathHtml('0')}</span><span class="w1">${mathHtml('\\frac{\\pi}{2}')}</span><span class="w2">${mathHtml('\\pi')}</span><span class="w3">${mathHtml('-\\frac{\\pi}{2}')}</span></div>
          <div class="viz-keys">
            <p><span class="viz-mk zero" aria-hidden="true"></span>Zeros: <span class="viz-pts" data-r="zeros"></span></p>
            <p><span class="viz-mk pole" aria-hidden="true"></span>Poles: <span class="viz-pts" data-r="poles"></span></p>
            <div class="viz-toggles">
              <button type="button" class="viz-chip" data-t="bands" aria-pressed="true">Modulus bands</button>
              <button type="button" class="viz-chip" data-t="lines" aria-pressed="true">Phase lines</button>
            </div>
          </div>
        </div>
        <div class="viz-reading">
          <p class="viz-hint">Move over the plane to read a point. Drag to move it, scroll to zoom.</p>
          <dl class="viz-read" id="viz-read">
            <dt>${mathHtml('z')}</dt><dd data-r="z"></dd>
            <dt>${mathHtml('f(z)')}</dt><dd data-r="w"></dd>
            <dt>${mathHtml('|f(z)|')}</dt><dd data-r="mod"></dd>
            <dt>${mathHtml('\\arg f(z)')}</dt><dd><span class="viz-swatch" data-r="sw"></span><span data-r="arg"></span></dd>
          </dl>
        </div>
        <div class="viz-actions">
          <div class="viz-btns"><button type="button" class="btn primary" data-a="copy">Copy picture</button><button type="button" class="btn" data-a="save">Save as PNG</button></div>
        </div>
      </div>
    </section>
    <section class="viz viz-planes" id="viz-planes" role="tabpanel" aria-labelledby="viz-tab-planes" hidden>
      <div class="viz-phead">
        <div class="viz-intro">
          <p class="eyebrow">Complex functions</p>
          <h2>Two planes</h2>
          ${richTag('$f$ carries the dotted grid on the left to the right. Lines that cross at a right angle still do.', 'p')}
        </div>
        <div data-slot="formula"></div>
      </div>
      <div class="viz-bendbar">
        <button type="button" class="btn primary" data-a="bend"><svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3.2v9.6l7.6-4.8Z" fill="currentColor" stroke="none"/></svg><span>Bend the grid</span></button>
        ${mathHtml('z')}<input type="range" min="0" max="1" step="0.01" aria-label="Bend the grid from z to f(z)" />${mathHtml('f(z)')}
      </div>
      <div class="viz-pair">
        <div class="viz-plane">
          <canvas class="viz-z" tabindex="0" role="application" aria-describedby="viz-pread"></canvas>
          <span class="viz-ptag" aria-hidden="true">${mathHtml('z')}</span>
          <p class="viz-pkey"><span><i class="k1"></i><b data-r="k1"></b></span><span><i class="k2"></i><b data-r="k2"></b></span></p>
        </div>
        <div class="viz-plane">
          <canvas class="viz-w" role="img"></canvas>
          <span class="viz-ptag" aria-hidden="true">${mathHtml('w = f(z)')}</span>
          <dl class="viz-pread" id="viz-pread">
            <div><dt>${mathHtml('z =')}</dt><dd data-r="z"></dd></div>
            <div><dt>${mathHtml('f(z) =')}</dt><dd data-r="w"></dd></div>
            <div><dt class="plain">stretch</dt><dd data-r="stretch"></dd></div>
            <div><dt class="plain">turn</dt><dd data-r="turn"></dd></div>
          </dl>
        </div>
      </div>
      <div class="viz-pbar">
        <div class="seg viz-grid" role="group" aria-label="Grid"><button type="button" data-grid="square">Square</button><button type="button" data-grid="round">Round</button></div>
        <button type="button" class="btn small ghost" data-a="reset">Reset view</button>
        <p class="viz-hint">Move the point on the left. Scroll to zoom.</p>
        <div class="viz-btns"><button type="button" class="btn primary" data-a="copy">Copy picture</button><button type="button" class="btn" data-a="save">Save as PNG</button></div>
      </div>
    </section>
    <section class="viz viz-phase viz-iter" id="viz-iter" role="tabpanel" aria-labelledby="viz-tab-iter" hidden></section>
    <section class="viz viz-phase viz-seq" id="viz-seq" role="tabpanel" aria-labelledby="viz-tab-seq" hidden></section>
    <section class="viz viz-planes viz-series" id="viz-series" role="tabpanel" aria-labelledby="viz-tab-series" hidden></section>`

  const luts = {}
  const lutFor = (dark) => (luts[dark] ||= C.phaseLut(dark))
  // the look of the pictures: Paper or Night, with the app's theme unless another is picked (looks.js)
  const looked = () => {
    host.dataset.look = getLook()
  }
  looked()
  host.querySelector('[data-slot="look"]').replaceWith(lookSwitch())
  const advSwitch = host.querySelector('.viz-adv')
  const paintAdv = () => advSwitch.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.adv === '1') === advanced.on)))
  advanced.boxes.add(paintAdv)
  paintAdv()
  advSwitch.addEventListener('click', (e) => {
    const b = e.target.closest('[data-adv]')
    if (b) setAdvanced(b.dataset.adv === '1')
  })
  let col = screenColours(host)

  // ------------------------------------------------ phase portrait
  const pEl = host.querySelector('#viz-phase')
  const ph = {
    src: saved.phase.src,
    bands: !!saved.phase.bands,
    lines: !!saved.phase.lines,
    fn: null,
    tree: null,
    view: { cx: 0, cy: 0, r: 2.4 },
    home: { cx: 0, cy: 0, r: 2.4 },
    ms: 0, // how long one point of this function takes
    probe: { ...PHASE_HOME },
    zp: null,
    snap: null,
    job: 0,
    sharpTimer: 0,
    zpTimer: 0,
    buf: {},
    low: document.createElement('canvas'),
    base: pEl.querySelector('.viz-base'),
    over: pEl.querySelector('.viz-over'),
  }
  const pr = (name) => pEl.querySelector(`[data-r="${name}"]`)

  function phaseReadout() {
    if (!ph.fn) return
    const places = placesFor(ph.view.r)
    const w = ph.fn.at(ph.probe.x, ph.probe.y)
    const mod = Math.hypot(w[0], w[1])
    const arg = Math.atan2(w[1], w[0])
    const ok = isFinite(mod) && mod > 0
    setMath(pr('z'), C.fmtComplex(ph.probe.x, ph.probe.y, places, { fixed: true }))
    setMath(pr('w'), C.fmtComplex(w[0], w[1], 2, { fixed: isFinite(mod) && mod < 1e6 && mod >= 0.005 }))
    setMath(pr('mod'), C.fmtNum(mod, 2, { fixed: isFinite(mod) && mod < 1e6 && mod >= 0.005 }))
    setMath(pr('arg'), ok ? C.fmtNum((arg * 180) / Math.PI, 1, { fixed: true }) + '°' : '-')
    pr('sw').style.background = ok ? C.phaseColour(lutFor(col.dark), arg) : 'transparent'
  }
  function phaseOver() {
    const f = fitCanvas(ph.over)
    if (!f) return
    phaseOverlay(ph.over.getContext('2d'), f.w, f.k, ph.view, col, { zp: ph.zp, probe: ph.reading ? ph.probe : null })
  }
  // under the sharp picture: a coarse one of the whole view, and the last sharp picture moved and scaled to where
  // it now belongs (so a zoom or a drag never shows a blank or a blur first)
  function phaseBackdrop(ctx, W) {
    const lut = lutFor(col.dark)
    // (a function that takes long is drawn coarser, so that moving stays smooth)
    const w = clamp(Math.round(Math.sqrt(26 / ph.ms)), 48, Math.max(48, Math.round(W / 5)))
    const t0 = performance.now()
    ph.low.width = ph.low.height = w
    // Night has its light in the lines, so its quick picture keeps them (soft at this size)
    ph.low.getContext('2d').putImageData(phaseRows(ph.fn, ph.view, w, 0, w, lut, { bands: ph.bands, lines: col.dark && ph.lines, night: col.dark, k: w / W }, ph.buf), 0, 0)
    ph.ms = 0.5 * ph.ms + (0.5 * (performance.now() - t0)) / (w * w)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.clearRect(0, 0, W, W) // (where the function has no value the picture is empty)
    ctx.drawImage(ph.low, 0, 0, W, W)
    drawSnap(ctx, ph.snap, ph.view, W)
  }
  // a step of a zoom or a drag: only the quick picture (the sharp one waits until the view rests)
  function phaseFrame() {
    if (!shown || tab !== 'phase' || !ph.fn) return
    const f = fitCanvas(ph.base, ph.fn.cost > 60 ? 7e5 : 2.2e6, 2)
    if (!f) return
    host.dataset.vizJob = String(++ph.job)
    phaseBackdrop(ph.base.getContext('2d'), f.w)
    phaseOver()
  }
  // the quick picture now; the sharp one in slices, so typing, dragging and zooming never wait for it
  function phaseDraw({ sharpSoon = true } = {}) {
    if (!shown || tab !== 'phase' || !ph.fn) return
    const f = fitCanvas(ph.base, ph.fn.cost > 60 ? 7e5 : 2.2e6, 2) // two samples a side even on a plain screen, so band edges are not jagged
    if (!f) return
    const job = ++ph.job
    host.dataset.vizJob = String(job) // with vizSharp below: the tests see when the sharp picture of the last change is up
    const W = f.w
    const ctx = ph.base.getContext('2d')
    const lut = lutFor(col.dark)
    const opts = { bands: ph.bands, lines: ph.lines, k: f.k, night: col.dark }
    phaseBackdrop(ctx, W)
    phaseOver()
    clearTimeout(ph.sharpTimer)
    const view = { ...ph.view }
    // made out of sight, then faded in over the quick picture when whole: no wipe from the top, no jump
    const next = document.createElement('canvas')
    next.width = next.height = W
    const nctx = next.getContext('2d')
    const sharp = () => {
      let row = 0
      const rows = clamp(Math.round(Math.min(60000, 10 / ph.ms) / W), 2, W)
      const slice = () => {
        if (job !== ph.job) return
        const t0 = performance.now()
        while (row < W && performance.now() - t0 < 12) {
          const m = Math.min(rows, W - row)
          nctx.putImageData(phaseRows(ph.fn, view, W, row, m, lut, opts, ph.buf), 0, row)
          row += m
        }
        if (row < W) requestAnimationFrame(slice)
        else
          fadeIn(ctx, next, W, W, () => {
            // the quick picture under it goes: it would show where the sharp one is empty
            ctx.clearRect(0, 0, W, W)
            ctx.drawImage(next, 0, 0)
            ph.snap = takeSnap(ph.base, view, ph.snap)
            host.dataset.vizSharp = String(job)
          }, () => job === ph.job)
      }
      slice()
    }
    if (sharpSoon) sharp()
    else ph.sharpTimer = setTimeout(sharp, 110)
    // zeros and poles a moment later: the search is redone for the part of the plane in view
    clearTimeout(ph.zpTimer)
    ph.zpTimer = setTimeout(() => {
      if (job !== ph.job) return
      ph.zp = C.findZerosPoles(ph.fn, ph.view)
      pr('zeros').innerHTML = pointsHtml(ph.zp.zeros, ph.view)
      pr('poles').innerHTML = pointsHtml(ph.zp.poles, ph.view)
      ph.over.setAttribute('aria-label', `Phase portrait of f(z) = ${C.toText(ph.tree)}. Zeros: ${pointsText(ph.zp.zeros, ph.view)}. Poles: ${pointsText(ph.zp.poles, ph.view)}. Arrow keys move the point, plus and minus zoom, 0 resets the view.`)
      phaseOver()
    }, sharpSoon ? 30 : 160)
  }
  function phaseWheel() {
    const cv = pEl.querySelector('.viz-wheel canvas')
    const N = cv.width
    const ctx = cv.getContext('2d')
    const img = ctx.createImageData(N, N)
    const lut = lutFor(col.dark)
    const c = N / 2
    let p = 0
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const dx = x + 0.5 - c
        const dy = c - y - 0.5
        const rr = Math.hypot(dx, dy) / c
        const a = clamp(((1 - rr) * c) / 1.5, 0, 1) * clamp(((rr - 0.56) * c) / 1.5, 0, 1)
        const o = (C.hueIndex(Math.atan2(dy, dx)) * C.LUT_STEPS + 36) * 3
        img.data[p] = lut[o]
        img.data[p + 1] = lut[o + 1]
        img.data[p + 2] = lut[o + 2]
        img.data[p + 3] = Math.round(255 * a)
        p += 4
      }
    ctx.putImageData(img, 0, 0)
  }
  // zooming glides (the point under the pointer stays put); a drag moves the picture at once
  const phaseGlide = glider({
    get: () => ph.view,
    set: (v) => {
      ph.view = v
      ph.zp = null
    },
    frame: () => {
      phaseFrame()
      phaseReadout()
    },
    settle: () => {
      phaseDraw()
      phaseReadout()
    },
  })
  const phaseZoom = (factor, at) => phaseGlide.zoom(factor, at)
  const phaseHome = () => phaseGlide.to({ ...ph.home })
  let panRest = 0
  attachPlane(ph.over, {
    reading: (on) => {
      ph.reading = on
      if (!on) ph.probe = { ...PHASE_HOME }
      pEl.classList.toggle('reading', on)
      phaseReadout()
      phaseOver()
    },
    hover: (p) => {
      ph.probe = { x: ph.view.cx + (p.x - 0.5) * 2 * ph.view.r, y: ph.view.cy - (p.y - 0.5) * 2 * ph.view.r }
      phaseReadout()
      phaseOver()
    },
    pan: (dx, dy) => {
      phaseGlide.stop()
      ph.view = { ...ph.view, cx: ph.view.cx - dx * 2 * ph.view.r, cy: ph.view.cy + dy * 2 * ph.view.r }
      ph.zp = null
      phaseFrame()
      clearTimeout(panRest)
      panRest = setTimeout(() => phaseDraw(), 120)
    },
    zoom: phaseZoom,
    dbl: (p, shift) => phaseZoom(shift ? 2 : 0.5, p),
    key: (key, shift) => {
      const d = ph.view.r / (shift ? 8 : 40)
      const move = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] }[key]
      if (move) {
        ph.probe = { x: clamp(ph.probe.x + move[0], ph.view.cx - ph.view.r, ph.view.cx + ph.view.r), y: clamp(ph.probe.y + move[1], ph.view.cy - ph.view.r, ph.view.cy + ph.view.r) }
        phaseReadout()
        phaseOver()
        return true
      }
      if (key === '+' || key === '=') return phaseZoom(1 / 1.5), true
      if (key === '-' || key === '−') return phaseZoom(1.5), true
      if (key === '0') return phaseHome(), true
      return false
    },
  })
  pEl.querySelector('.viz-zoom').addEventListener('click', (e) => {
    const z = e.target.closest('[data-z]')?.dataset.z
    if (z === 'in') phaseZoom(1 / 1.5)
    else if (z === 'out') phaseZoom(1.5)
    else if (z === 'reset') phaseHome()
  })
  pEl.querySelector('.viz-toggles').addEventListener('click', (e) => {
    const b = e.target.closest('[data-t]')
    if (!b) return
    ph[b.dataset.t] = !ph[b.dataset.t]
    b.setAttribute('aria-pressed', String(ph[b.dataset.t]))
    ph.snap = null
    keep()
    phaseDraw()
  })
  pEl.querySelectorAll('[data-t]').forEach((b) => b.setAttribute('aria-pressed', String(ph[b.dataset.t])))
  // the picture that leaves the page: 1200 px, light colours, the formula in a corner, no reading point
  // look: 'paper' (what Copy gives, for answers), 'night' or 'lattice' (a poster in brand dots)
  function phasePicture(look = 'paper') {
    const S = 1200
    const label = `f(z) = ${C.toTex(ph.tree)}`
    if (look === 'lattice') {
      const pitch = 20
      const n = S / pitch
      const xs = new Float64Array(n * n), ys = new Float64Array(n * n), re = new Float64Array(n * n), im = new Float64Array(n * n)
      const step = (2 * ph.view.r) / n
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          xs[j * n + i] = ph.view.cx - ph.view.r + (i + 0.5) * step
          ys[j * n + i] = ph.view.cy + ph.view.r - (j + 0.5) * step
        }
      ph.fn.many(xs, ys, n * n, re, im)
      const lut = lutFor(false)
      const cv = latticePicture({
        S,
        pitch,
        sample: (x, y) => {
          const o = Math.floor(y / pitch) * n + Math.floor(x / pitch)
          const m = Math.hypot(re[o], im[o])
          if (!Number.isFinite(m)) return { r: pitch * 0.44, c: [13, 23, 33] }
          // the size says |f|: small dots near a zero, large near a pole; the colour says the direction
          const g = 1 / (1 + Math.exp(-Math.log2(m) / 1.6))
          const c = (C.hueIndex(Math.atan2(im[o], re[o])) * C.LUT_STEPS + 4) * 3
          return { r: pitch * (0.08 + 0.36 * g), c: [lut[c], lut[c + 1], lut[c + 2]] }
        },
      })
      const ctx = cv.getContext('2d')
      tag(ctx, label, 24, 24, 2, { ...PAPER, panel: BAND })
      posterMark(ctx, S)
      return cv
    }
    const night = look === 'night'
    const cols = night ? NIGHT : PAPER
    const cv = document.createElement('canvas')
    cv.width = cv.height = S
    const ctx = cv.getContext('2d')
    ctx.fillStyle = cols.panel // under the points where the function has no value
    ctx.fillRect(0, 0, S, S)
    // a function that takes long is worked out with fewer points and drawn up to size, so the page never stalls
    const n = clamp(Math.round(Math.sqrt(1500 / ph.ms)), 360, S)
    const pic = document.createElement('canvas')
    pic.width = pic.height = n
    pic.getContext('2d').putImageData(phaseRows(ph.fn, ph.view, n, 0, n, lutFor(night), { bands: ph.bands, lines: ph.lines, k: n / 600, night }, {}), 0, 0)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(pic, 0, 0, S, S)
    const top = document.createElement('canvas')
    top.width = top.height = S
    phaseOverlay(top.getContext('2d'), S, S / 600, ph.view, cols, { zp: ph.zp || C.findZerosPoles(ph.fn, ph.view), label })
    ctx.drawImage(top, 0, 0)
    return cv
  }
  pEl.querySelector('.viz-btns').addEventListener('click', (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a
    if (!a || !ph.fn) return
    if (a === 'copy') copyPicture(phasePicture(), toast)
    else pickMenu(e.target.closest('[data-a]'), SAVE_LOOKS, (look) => savePicture(phasePicture(look), fileName(look === 'paper' ? 'phase' : `phase-${look}`, ph.tree)))
  })
  const homeOf = (ex) => ({ cx: ex?.cx || 0, cy: ex?.cy || 0, r: ex?.r || 2.4 })
  const phaseBox = formulaBox({
    id: 'viz-f-phase',
    examples: EXAMPLES.phase,
    more: ADVANCED.phase,
    formulaSrc,
    onChange: (fn, tree, src, extra) => {
      ph.fn = fn
      ph.tree = tree
      ph.ms = 4e-5 * fn.cost
      ph.src = src
      ph.zp = null
      ph.snap = null
      phaseGlide.stop()
      if (extra?.example) {
        ph.home = homeOf(extra.example)
        ph.view = { ...ph.home }
        ph.probe = { ...PHASE_HOME }
      }
      pr('zeros').textContent = pr('poles').textContent = '…'
      keep()
      phaseReadout()
      phaseDraw()
    },
  })
  pEl.querySelector('[data-slot="formula"]').replaceWith(phaseBox.el)
  ph.home = homeOf([...EXAMPLES.phase, ...ADVANCED.phase].find((e) => e.src === ph.src))
  ph.view = { ...ph.home }

  // ------------------------------------------------ two planes
  const qEl = host.querySelector('#viz-planes')
  const pl = {
    src: saved.planes.src,
    t: clamp(+saved.planes.t || 0, 0, 1),
    grid: saved.planes.grid === 'round' ? 'round' : 'square',
    fn: null,
    tree: null,
    zv: { cx: 0, cy: 0, r: 2.45 },
    wr: 4.4,
    probe: { ...PLANES_HOME },
    home: PLANES_HOME,
    dots: null,
    img: null,
    raf: 0,
    cz: qEl.querySelector('.viz-z'),
    cw: qEl.querySelector('.viz-w'),
    slider: dressSlider(qEl.querySelector('input[type="range"]')),
  }
  const qr = (name) => qEl.querySelector(`[data-r="${name}"]`)
  pl.slider.value = String(pl.t)
  // the grid: square (Re z and Im z constant) or round (|z| and arg z constant)
  function gridShown() {
    qEl.querySelectorAll('[data-grid]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.grid === pl.grid)))
    setRich(qr('k1'), pl.grid === 'round' ? '$\\arg z$ constant' : '$\\operatorname{Re} z$ constant')
    setRich(qr('k2'), pl.grid === 'round' ? '$|z|$ constant' : '$\\operatorname{Im} z$ constant')
  }
  qEl.querySelector('.viz-grid').addEventListener('click', (e) => {
    const b = e.target.closest('[data-grid]')
    if (!b || b.dataset.grid === pl.grid) return
    pl.grid = b.dataset.grid
    gridShown()
    keep()
    planesSoon({ remap: true })
  })
  const CIRCLE = 96
  // where f carries the grid and the little circle (redone when the formula or the left view changes)
  function planesMap(aspect) {
    pl.dots = (pl.grid === 'round' ? roundDots : gridDots)(pl.zv, aspect)
    const d = pl.dots
    pl.img = { re: new Float64Array(d.n), im: new Float64Array(d.n), mx: new Float64Array(d.n), my: new Float64Array(d.n) }
    pl.fn.many(d.x, d.y, d.n, pl.img.re, pl.img.im)
  }
  function planesCircle() {
    const n = CIRCLE + 1
    const c = { x: new Float64Array(n), y: new Float64Array(n), fx: new Float64Array(n), fy: new Float64Array(n), mx: new Float64Array(n), my: new Float64Array(n), n }
    const rad = 0.13 * pl.zv.r
    for (let j = 0; j < n; j++) {
      c.x[j] = pl.probe.x + rad * Math.cos((j * 2 * Math.PI) / CIRCLE)
      c.y[j] = pl.probe.y + rad * Math.sin((j * 2 * Math.PI) / CIRCLE)
    }
    pl.fn.many(c.x, c.y, n, c.fx, c.fy)
    return c
  }
  // the right plane's view while the grid bends: from the left view to its own
  const rightView = () => ({ cx: pl.zv.cx * (1 - pl.t), cy: pl.zv.cy * (1 - pl.t), r: pl.zv.r + (pl.wr - pl.zv.r) * pl.t })
  const bend = (x, y, fx, fy, mx, my, n) => {
    const t = pl.t
    for (let j = 0; j < n; j++) {
      // (a point without a value is on the plain grid, and gone as soon as the grid bends)
      mx[j] = t === 0 ? x[j] : x[j] + t * (fx[j] - x[j])
      my[j] = t === 0 ? y[j] : y[j] + t * (fy[j] - y[j])
    }
  }
  // a new formula: for a moment every dot travels from where the old f put it to where the new one does
  const MORPH = 420
  const ease = (t) => 1 - (1 - t) ** 3
  function morphing() {
    const m = pl.morph
    if (!m) return 0
    const t = (performance.now() - m.t0) / MORPH
    if (t >= 1 || m.n !== pl.dots?.n) {
      pl.morph = null
      return 0
    }
    return 1 - ease(Math.max(0, t)) // how much of the old picture is left
  }
  function planesPaint(ctxZ, ctxW, W, H, k, colours, { ox = 0, clear = true, still = false } = {}) {
    const d = pl.dots
    const c = planesCircle()
    let w = pl.fn.at(pl.probe.x, pl.probe.y)
    bend(d.x, d.y, pl.img.re, pl.img.im, pl.img.mx, pl.img.my, d.n)
    bend(c.x, c.y, c.fx, c.fy, c.mx, c.my, c.n)
    const left = still ? 0 : morphing()
    if (left > 0) {
      const m = pl.morph
      const t = pl.t
      for (let j = 0; j < d.n; j++) {
        if (!Number.isFinite(m.re[j])) continue
        pl.img.mx[j] += left * (d.x[j] + t * (m.re[j] - d.x[j]) - pl.img.mx[j])
        pl.img.my[j] += left * (d.y[j] + t * (m.im[j] - d.y[j]) - pl.img.my[j])
      }
      const ofx = new Float64Array(c.n), ofy = new Float64Array(c.n)
      m.fn.many(c.x, c.y, c.n, ofx, ofy)
      for (let j = 0; j < c.n; j++) {
        c.mx[j] += left * (c.x[j] + t * (ofx[j] - c.x[j]) - c.mx[j])
        c.my[j] += left * (c.y[j] + t * (ofy[j] - c.y[j]) - c.my[j])
      }
      const ow = m.fn.at(pl.probe.x, pl.probe.y)
      if (Number.isFinite(ow[0])) w = [w[0] + left * (ow[0] - w[0]), w[1] + left * (ow[1] - w[1])]
    }
    drawPlane(ctxZ, W, H, k, pl.zv, colours, { px: d.x, py: d.y, kind: d.kind, n: d.n, circle: { x: c.x, y: c.y, n: c.n }, centre: [pl.probe.x, pl.probe.y], clear })
    drawPlane(ctxW, W, H, k, rightView(), colours, { px: pl.img.mx, py: pl.img.my, kind: d.kind, n: d.n, circle: { x: c.mx, y: c.my, n: c.n }, centre: [pl.probe.x + pl.t * (w[0] - pl.probe.x), pl.probe.y + pl.t * (w[1] - pl.probe.y)], clear, ox })
  }
  function planesDraw({ remap = false } = {}) {
    if (!shown || tab !== 'planes' || !pl.fn) return
    const fz = fitCanvas(pl.cz)
    const fw = fitCanvas(pl.cw)
    if (!fz || !fw) return
    if (remap || !pl.dots || pl.aspect !== fz.w / fz.h) {
      pl.aspect = fz.w / fz.h
      planesMap(pl.aspect)
    }
    planesPaint(pl.cz.getContext('2d'), pl.cw.getContext('2d'), fz.w, fz.h, fz.k, col)
    planesReadout()
    if (pl.morph) planesSoon()
  }
  // drawing follows the pointer and the slider at most once per frame
  const planesSoon = (opts) => {
    if (opts?.remap) pl.remap = true
    if (pl.raf) return
    pl.raf = requestAnimationFrame(() => {
      pl.raf = 0
      planesDraw({ remap: pl.remap })
      pl.remap = false
    })
  }
  function planesReadout() {
    const places = placesFor(pl.zv.r)
    const w = pl.fn.at(pl.probe.x, pl.probe.y)
    const d = C.derivative(pl.fn, pl.probe.x, pl.probe.y, pl.zv.r)
    const s = Math.hypot(d[0], d[1])
    setMath(qr('z'), C.fmtComplex(pl.probe.x, pl.probe.y, places, { fixed: true }))
    setMath(qr('w'), C.fmtComplex(w[0], w[1], 2, { fixed: isFinite(w[0]) && isFinite(w[1]) && Math.hypot(w[0], w[1]) < 1e6 }))
    setMath(qr('stretch'), isFinite(s) ? '× ' + C.fmtNum(s, 2, { fixed: s < 1e6 && s >= 0.005 }) : '-')
    setMath(qr('turn'), isFinite(s) && s > 0 ? C.fmtNum((Math.atan2(d[1], d[0]) * 180) / Math.PI, 1, { fixed: true }) + '°' : '-')
    pl.cz.setAttribute('aria-label', `The z-plane with a dotted grid and a point. f(z) = ${C.toText(pl.tree)}. Arrow keys move the point, plus and minus zoom, 0 resets the view.`)
    pl.cw.setAttribute('aria-label', `The w-plane: where f(z) = ${C.toText(pl.tree)} carries the grid and the point.`)
  }
  const toZ = (p) => {
    const b = pl.cz.getBoundingClientRect()
    return { x: pl.zv.cx + ((p.x - 0.5) * 2 * pl.zv.r * b.width) / b.height, y: pl.zv.cy - (p.y - 0.5) * 2 * pl.zv.r }
  }
  const planesHome = () => {
    zGlide?.stop()
    wGlide?.stop()
    pl.zv = { cx: 0, cy: 0, r: 2.45 }
    pl.wr = 4.4
    pl.home = PLANES_HOME
    pl.probe = { ...pl.home }
    planesSoon({ remap: true })
  }
  // both planes zoom by gliding; the left one about the pointer
  const zGlide = glider({
    get: () => pl.zv,
    set: (v) => {
      pl.zv = v
      // the point stays in view
      const hw = pl.zv.r * (pl.aspect || 1)
      pl.probe = { x: clamp(pl.probe.x, pl.zv.cx - hw, pl.zv.cx + hw), y: clamp(pl.probe.y, pl.zv.cy - pl.zv.r, pl.zv.cy + pl.zv.r) }
    },
    frame: () => planesSoon({ remap: true }),
    settle: () => planesSoon({ remap: true }),
    lo: 1e-4,
    hi: 1e4,
  })
  const wGlide = glider({
    get: () => ({ cx: 0, cy: 0, r: pl.wr }),
    set: (v) => {
      pl.wr = v.r
    },
    frame: () => planesSoon(),
    settle: () => planesSoon(),
    lo: 1e-4,
    hi: 1e6,
  })
  let stopHome = () => {}
  const zoomZ = (factor, at) => zGlide.zoom(factor, at, pl.aspect || 1)
  queueMicrotask(gridShown)
  attachPlane(pl.cz, {
    reading: (on) => {
      qEl.classList.toggle('reading', on)
      stopHome()
      // its place, or the middle when the view has moved away from it
      const hw = pl.zv.r * (pl.aspect || 1)
      const seen = Math.abs(pl.home.x - pl.zv.cx) < 0.9 * hw && Math.abs(pl.home.y - pl.zv.cy) < 0.9 * pl.zv.r
      if (!on) stopHome = goHome(() => pl.probe, (p) => (pl.probe = p), seen ? pl.home : { x: pl.zv.cx, y: pl.zv.cy }, () => planesSoon())
    },
    hover: (p) => {
      pl.probe = toZ(p)
      planesSoon()
    },
    zoom: zoomZ,
    dbl: (p, shift) => zoomZ(shift ? 2 : 0.5, p),
    key: (key, shift) => {
      const d = pl.zv.r / (shift ? 8 : 40)
      const move = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] }[key]
      if (move) {
        pl.probe = { x: pl.probe.x + move[0], y: pl.probe.y + move[1] }
        planesSoon()
        return true
      }
      if (key === '+' || key === '=') return zoomZ(1 / 1.5), true
      if (key === '-' || key === '−') return zoomZ(1.5), true
      if (key === '0') return planesHome(), true
      return false
    },
  })
  attachPlane(pl.cw, {
    zoom: (factor) => wGlide.zoom(factor),
    dbl: (p, shift) => wGlide.zoom(shift ? 2 : 0.5),
  })
  pl.slider.addEventListener('input', () => {
    cancelAnimationFrame(pl.play)
    pl.t = clamp(+pl.slider.value, 0, 1)
    keep()
    planesSoon()
  })
  // Bend the grid: from the plain grid of z all the way to f(z), slowly enough to follow a line with the eye
  function bendPlay() {
    cancelAnimationFrame(pl.play)
    const set = (t) => {
      pl.t = t
      pl.slider.value = String(t)
      planesDraw()
    }
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      set(pl.t > 0.5 ? 0 : 1) // no film: the button goes between the two ends
      return keep()
    }
    const from = pl.t > 0.98 ? 0 : pl.t
    const D = 2600 * (1 - from)
    const t0 = performance.now()
    const step = (now) => {
      const u = clamp((now - t0) / D, 0, 1)
      set(from + (1 - from) * (u < 0.5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2))
      if (u < 1 && shown && tab === 'planes') pl.play = requestAnimationFrame(step)
      else {
        set(1)
        keep()
      }
    }
    set(from)
    pl.play = requestAnimationFrame(step)
  }
  qEl.querySelector('[data-a="bend"]').addEventListener('click', bendPlay)
  // both planes side by side on paper, with what each one is
  function planesPicture(look = 'paper') {
    const P = look === 'night' ? NIGHT : PAPER
    const W = 840
    const H = 780
    const gap = 24
    const k = 1.5
    const cv = document.createElement('canvas')
    cv.width = 2 * W + gap
    cv.height = H
    const ctx = cv.getContext('2d')
    ctx.fillStyle = P.panel
    ctx.fillRect(0, 0, cv.width, H)
    const had = { dots: pl.dots, img: pl.img, aspect: pl.aspect }
    planesMap(W / H)
    const right = document.createElement('canvas')
    right.width = W
    right.height = H
    planesPaint(ctx, right.getContext('2d'), W, H, k, P, { clear: false, still: true })
    ctx.drawImage(right, W + gap, 0)
    ctx.fillStyle = P.bg
    ctx.fillRect(W, 0, gap, H)
    tag(ctx, 'z', 12 * k, 12 * k, k, P)
    tag(ctx, `w = f(z) = ${C.toTex(pl.tree)}`, W + gap + 12 * k, 12 * k, k, P)
    Object.assign(pl, had)
    return cv
  }
  qEl.querySelector('.viz-pbar').addEventListener('click', (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a
    if (!a || !pl.fn) return
    if (a === 'reset') planesHome()
    else if (a === 'copy') copyPicture(planesPicture(), toast)
    else if (a === 'save') pickMenu(e.target.closest('[data-a]'), SAVE_LOOKS.slice(0, 2), (look) => savePicture(planesPicture(look), fileName(look === 'paper' ? 'planes' : `planes-${look}`, pl.tree)))
  })
  const planesBox = formulaBox({
    id: 'viz-f-planes',
    examples: EXAMPLES.planes,
    more: ADVANCED.planes,
    formulaSrc,
    onChange: (fn, tree, src, extra) => {
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      // the grid flows from the old formula to the new one (unless the view changes too, or motion is turned down)
      if (shown && tab === 'planes' && pl.fn && pl.img && pl.dots && !reduce && !(extra?.example && (pl.zv.r !== 2.45 || pl.zv.cx || pl.zv.cy))) {
        const n = pl.dots.n
        pl.morph = { fn: pl.fn, re: pl.img.re.slice(0, n), im: pl.img.im.slice(0, n), n, t0: performance.now() }
      }
      pl.fn = fn
      pl.tree = tree
      pl.src = src
      if (extra?.example) {
        const ex = extra.example
        pl.zv = { cx: 0, cy: 0, r: ex.r || 2.45 }
        pl.wr = ex.wr || 4.4
        pl.grid = ex.grid || 'square'
        // the point starts where its picture stays in sight: inside the unit disc for the round examples
        pl.home = ex.at || (ex.grid === 'round' ? { x: 0.42 * pl.zv.r, y: 0.3 * pl.zv.r } : PLANES_HOME)
        pl.probe = { ...pl.home }
        gridShown()
      }
      keep()
      planesSoon({ remap: true })
    },
  })
  qEl.querySelector('[data-slot="formula"]').replaceWith(planesBox.el)

  // ------------------------------------------------ the page as a whole
  // ------------------------------------------------ iterations: made the first time the tab is opened
  const iEl = host.querySelector('#viz-iter')
  let iter = null
  const iterNow = () => (iter ||= createIterations({ host: iEl, formulaSrc, toast, colours: () => col }))
  // sequences and series: the same, made when first opened
  const sEl = host.querySelector('#viz-seq')
  const rEl = host.querySelector('#viz-series')
  let seq = null
  let ser = null
  const seqNow = () => (seq ||= createSequences({ host: sEl, formulaSrc, toast, colours: () => col }))
  const serNow = () => (ser ||= createSeries({ host: rEl, toast, colours: () => col }))
  const extra = { iter: iterNow, seq: seqNow, series: serNow }

  function redraw() {
    col = screenColours(host)
    ph.snap = null
    if (tab === 'phase') {
      phaseWheel()
      phaseReadout()
      phaseDraw()
    } else if (tab === 'planes') planesDraw({ remap: true })
    else extra[tab]().redraw()
  }
  // the first time Two planes is seen, it shows what it does
  const greet = () => {
    if (pl.greeted || tab !== 'planes' || !shown) return
    pl.greeted = true
    if (pl.t === 1 && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) bendPlay()
  }
  function setTab(name, { quiet = false } = {}) {
    tab = TABS.includes(name) ? name : DEFAULTS.tab
    host.querySelectorAll('[data-viz-tab]').forEach((b) => {
      const on = b.dataset.vizTab === tab
      b.setAttribute('aria-selected', String(on))
      b.tabIndex = on ? 0 : -1
    })
    advSwitch.hidden = tab !== 'phase' && tab !== 'planes' // the other tabs have no such formulas
    pEl.hidden = tab !== 'phase'
    qEl.hidden = tab !== 'planes'
    iEl.hidden = tab !== 'iter'
    sEl.hidden = tab !== 'seq'
    rEl.hidden = tab !== 'series'
    for (const [k, m] of [['iter', iter], ['seq', seq], ['series', ser]]) if (k !== tab) m?.hide()
    if (extra[tab] && shown) extra[tab]().show()
    keep()
    if (!quiet) onTab?.(tab)
    if (shown) redraw()
    greet()
  }
  const tabs = host.querySelector('.viz-tabs')
  tabs.addEventListener('click', (e) => {
    const b = e.target.closest('[data-viz-tab]')
    if (b) setTab(b.dataset.vizTab)
  })
  tabs.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    setTab(TABS[(TABS.indexOf(tab) + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length])
    tabs.querySelector('[aria-selected="true"]').focus()
  })
  // the pictures follow the size of the page, the theme and the space
  let sizeTimer = 0
  new ResizeObserver(() => {
    if (!shown) return
    clearTimeout(sizeTimer)
    sizeTimer = setTimeout(redraw, 40)
  }).observe(host)
  const themed = new MutationObserver(() => {
    looked()
    if (shown) redraw()
  })
  onLook(() => {
    looked()
    if (shown) redraw()
  })
  themed.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  themed.observe(document.body, { attributes: true, attributeFilter: ['data-space'] })
  document.fonts?.ready?.then(() => shown && redraw())
  texReady(() => shown && redraw())

  // a formula kept from an earlier visit that can no longer be read gives way to the first example
  phaseBox.set(ph.src)
  if (!ph.fn) phaseBox.set(DEFAULTS.phase.src)
  planesBox.set(pl.src)
  if (!pl.fn) planesBox.set(DEFAULTS.planes.src)
  setTab(tab, { quiet: true })

  return {
    // the page comes into view (tab: 'phase' | 'planes' | null for the one last used)
    show(name) {
      shown = true
      if (name && name !== tab) setTab(name, { quiet: true })
      else if (extra[tab]) extra[tab]().show()
      else redraw()
      greet()
    },
    hide() {
      shown = false
      ph.job++
      iter?.hide()
      seq?.hide()
      ser?.hide()
    },
    tab: () => tab,
    // what is drawn now, in words: Desq AI is told it, so that "this" means the picture
    says() {
      if (tab === 'phase') return `Tab: Phase portrait\nf(z) = ${ph.src}`
      if (tab === 'planes') return `Tab: Two planes\nf(z) = ${pl.src}\nThe grid is bent ${Math.round(100 * pl.t)} % of the way`
      const s = extra[tab]().state()
      if (tab === 'iter') return `Tab: Iterations\nEach step: ${s.step}\n${s.kind === 'c' ? `Every point is a c, start z0 = ${s.z0}` : `Every point is a start, c = ${s.c}`}`
      if (tab === 'seq') return `Tab: Sequences\nx_{n+1} = ${s.src}\nr = ${s.r}, x_0 = ${s.x0}`
      return `Tab: Power series in their disc\nSeries of ${s.tpl}, the first ${s.n} terms`
    },
    // a formula brought from Lens
    setFormula(name, src) {
      if (name === 'phase') phaseBox.set(src)
      else if (name === 'planes') planesBox.set(src)
      else if (name === 'seq') seqNow().setTemplate(src) // a template's id
    },
    // for the tests
    state: () => ({ tab, phase: { src: ph.src, view: { ...ph.view }, probe: { ...ph.probe }, zp: ph.zp, bands: ph.bands, lines: ph.lines }, planes: { src: pl.src, t: pl.t, probe: { ...pl.probe }, zv: { ...pl.zv }, wr: pl.wr } }),
    picture: (name) => (name === 'planes' ? planesPicture() : phasePicture()),
    // the sequences and series pages (made on first use)
    seq: () => seqNow(),
    series: () => serNow(),
  }
}
