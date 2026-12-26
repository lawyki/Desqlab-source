// Iterations and fractals (public/iterate.js has the mathematics): a rule z ↦ f(z, c) is repeated for every point
// of the picture. Templates to start from (Mandelbrot, Julia, Newton's method, …) and a guided form for a rule of
// one's own: (1) the rule, (2) what a point of the picture is, (3) the number it is started with, (4) how many
// steps. Moving over the picture draws the orbit of that point; pressing and holding moves the picture. A click
// marks a point: the orbit rests there when the pointer leaves, and it is the c of "Julia set for this c".
// GPU: the graphics card draws it (gpu.js), so a zoom is sharp all the way, and goes on to 10^290 times and beyond for
// z² + c, with the long numbers worked out by the processor beside it (deepzoom.js). With it on there is Full screen
// too: the picture fills the window and the form floats over it. Without it the processor draws, with all its cores
// (proccard.js) and by the same rules (world.js). The symbol beside the button picks between the three: Normal,
// Graphics card and Full power, which leaves the card no rest (world.js, full).
//
// createIterations({ host, formulaSrc, toast, colours(), compact, onState }) fills host (a section of the
// Visualizers page, or the floating Lens) and returns { show(), hide(), redraw(), state(), picture() }.

import * as C from './cplx.js'
import * as I from './iterate.js'
import { formulaBox, glider, drawSnap, takeSnap, copyPicture, savePicture, attachPlane, fitCanvas, tag, tickTex, tickTexI, PAPER } from './vizui.js'
import { richTag, setRich, setMath, drawMath, complexTex } from './texmath.js'
import { dressSlider } from './slider.js'
import { openGpu } from './gpu.js'
import { openProc } from './proccard.js'
import { createPlace, createRefs } from './deepzoom.js'
import { createWorld } from './world.js'
import { createLog } from './gpulog.js'
import { NIGHT, latticePicture, posterMark, pickMenu, SAVE_LOOKS, fadeIn, BAND } from './looks.js'

const KEY = 'desq-viz-iter'
const GPU_KEY = 'desq-viz-gpu' // '1': the graphics card draws
const POWER_KEY = 'desq-viz-power' // '1': with all it has
let careful = 1 // the pieces of work are this much smaller, after a card was reset
let falls = []
let card = null // one for the page and Lens, opened when first asked for
const gpuCard = () => {
  if (!card || card.lost()) card = openGpu()
  return card
}
let proc // the processor in its place; null where the browser has no workers
const procCard = () => {
  if (proc === undefined) proc = openProc()
  return proc && !proc.lost() ? proc : null
}
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const frag = (html) => {
  const t = document.createElement('template')
  t.innerHTML = html.trim()
  return t.content.firstElementChild
}
const SHALLOW = 1e-13 // as far as plain numbers go
const KIND_WORDS = {
  c: { short: '$c$', say: 'c', field: 'z_0 =', explain: 'Each point of the picture is $c$; every orbit starts from the same $z_0$. (The Mandelbrot way.)' },
  z0: { short: 'The start $z_0$', say: 'z_0', field: 'c =', explain: 'Each point of the picture is where an orbit starts; $c$ is one fixed number. (The Julia way.)' },
  newton: { short: 'Newton’s method', say: 'z_0', field: '', explain: 'Each point starts Newton’s method for $g(z) = 0$ and takes the colour of the root it reaches.' },
}

const FULL_ICON = '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="out" d="M9.5 2.5h4v4M6.5 13.5h-4v-4M13.5 2.5 9.4 6.6M2.5 13.5l4.1-4.1"/><path class="in" d="M13.6 6.4h-4v-4M2.4 9.6h4v4M9.6 6.4l4-4M6.4 9.6l-4 4"/></svg>'
const MODE_ICON = '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M2 4.5h6.2M12 4.5h2M2 11.5h2M7.8 11.5H14"/><circle cx="10.1" cy="4.5" r="1.9"/><circle cx="5.9" cy="11.5" r="1.9"/></svg>'
const MODES = [
  ['normal', 'Normal', 'Drawn by the processor, works everywhere'],
  ['gpu', 'Graphics card', 'Smoother, and zooms in almost for ever'],
  ['full', 'Full power', 'All your card has, so it may get warm and loud'],
]
const STEP_HINT = 'Write it with $z$ (the value now) and $c$ (a fixed number). Each step puts the result back in as $z$.'

// ---------------------------------------------------------------- colours
// Escape counts are coloured along a calm ramp in OKLab, there and back so it never jumps: paper, the brand blue,
// deep navy, blue again, white and a touch of amber near the edge of the set. Points that stay are ink (light) or
// true black (dark). Newton's basins take the phase-portrait colour of their root, darker the longer they took.
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
const toLin = (c) => {
  c /= 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}
const toSrgb = (c) => Math.round(255 * clamp(c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055, 0, 1))
function oklab([r, g, b]) {
  const R = toLin(r), G = toLin(g), B = toLin(b)
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B)
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B)
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B)
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]
}
function fromOklab([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [toSrgb(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), toSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), toSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)]
}
// the two looks (looks.js): Paper fades from the page through the brand blues into ink; Night rises from true black
// through deep navy and blue to amber and a white-hot edge, so the boundary of the set burns
const RAMPS = {
  light: [[0, '#f6f8fb'], [0.45, '#eef3f9'], [0.62, '#cfe0f2'], [0.78, '#6c9fd6'], [0.9, '#1d5fa6'], [1, '#0c2b4f']],
  dark: [[0, '#000000'], [0.38, '#03080f'], [0.55, '#0b2340'], [0.7, '#1d5fa6'], [0.82, '#c58a00'], [0.9, '#f2c35e'], [1, '#fff4d6']],
}
const INSIDE = { light: [13, 23, 33], dark: [0, 0, 0] }
const N = 1024
const ramps = {}
function ramp(dark) {
  const k = dark ? 'dark' : 'light'
  if (ramps[k]) return ramps[k]
  const stops = RAMPS[k].map(([t, h]) => [t, oklab(hex(h))])
  const out = new Uint8Array(N * 3)
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1)
    let a = 0
    while (a < stops.length - 2 && t > stops[a + 1][0]) a++
    const f = clamp((t - stops[a][0]) / (stops[a + 1][0] - stops[a][0]), 0, 1)
    const c = fromOklab([0, 1, 2].map((q) => stops[a][1][q] + (stops[a + 1][1][q] - stops[a][1][q]) * f))
    out.set(c, i * 3)
  }
  return (ramps[k] = out)
}
let phaseLuts = {}
// counts → pixels. density: how fast the ramp runs (counts per pass, on a log scale)
export function paint(vals, n, pixels, { dark = false, kind = 'c', roots = [], floor = 0, max = 300 } = {}) {
  const lut = ramp(dark)
  const ins = INSIDE[dark ? 'dark' : 'light']
  if (kind === 'newton') {
    const pl = (phaseLuts[dark] ||= C.phaseLut(dark))
    for (let j = 0, p = 0; j < n; j++, p += 4) {
      const v = vals[j]
      if (v < 0) {
        pixels[p] = ins[0]
        pixels[p + 1] = ins[1]
        pixels[p + 2] = ins[2]
      } else {
        const r = Math.floor(v)
        const steps = Math.round((v - r) * 1000)
        const root = roots[r] || [1, 0]
        const h = C.hueIndex(Math.atan2(root[1], root[0] + (Math.hypot(root[0], root[1]) < 1e-9 ? 1 : 0)))
        // lighter for a quick start, a little darker for each step it took
        const q = clamp(Math.round(54 - 7 * Math.log2(1 + steps)), 0, 63)
        const o = (h * C.LUT_STEPS + q) * 3
        pixels[p] = pl[o]
        pixels[p + 1] = pl[o + 1]
        pixels[p + 2] = pl[o + 2]
      }
      pixels[p + 3] = 255
    }
    return
  }
  // a log scale from the quickest escape in view (floor) to the most steps a point may take: the far field is the
  // calm end of the ramp, the points that hesitate longest the bright (or inky) end
  const top = Math.log1p(Math.max(1, max - floor))
  for (let j = 0, p = 0; j < n; j++, p += 4) {
    const v = vals[j]
    if (v < 0) {
      pixels[p] = ins[0]
      pixels[p + 1] = ins[1]
      pixels[p + 2] = ins[2]
    } else {
      const u = clamp((Math.log1p(Math.max(0, v - floor)) / top) * (dark ? 1.08 : 1), 0, 1)
      const o = Math.round(u * (N - 1)) * 3
      pixels[p] = lut[o]
      pixels[p + 1] = lut[o + 1]
      pixels[p + 2] = lut[o + 2]
    }
    pixels[p + 3] = 255
  }
}

// ---------------------------------------------------------------- the form and the picture
export function createIterations({ host, formulaSrc, toast, colours, compact = false, onState }) {
  const saved = (() => {
    try {
      return JSON.parse(localStorage.getItem(KEY) || '{}')
    } catch (e) {
      return {}
    }
  })()
  const first = I.TEMPLATES.find((t) => t.id === saved.tpl) || I.TEMPLATES[0]
  const st = {
    tpl: saved.tpl === 'own' ? 'own' : first.id,
    kind: I.KINDS.includes(saved.kind) ? saved.kind : first.kind,
    step: typeof saved.step === 'string' ? saved.step : first.step,
    c: typeof saved.c === 'string' ? saved.c : first.c || '-0,8 + 0,156i',
    z0: typeof saved.z0 === 'string' ? saved.z0 : first.z0 || '0',
    max: clamp(+saved.max || 200, 20, 2000),
    view: saved.view && saved.view.r > 0 ? saved.view : { ...first.view }, // positions are measured from `place`
    home: saved.home && saved.home.r > 0 ? saved.home : { ...first.view },
    probe: null, // the point whose orbit is drawn
    mark: null, // the point clicked: where the orbit rests, and the c of the Julia button
    spec: null,
    snap: null,
    job: 0,
    shown: false,
    full: false,
    A: 1, // the picture's width over its height
  }
  const place = createPlace()
  const keep = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ tpl: st.tpl, kind: st.kind, step: st.step, c: st.c, z0: st.z0, max: st.max, view: place.abs(st.view), at: place.keep(st.view) || undefined, home: st.home }))
    } catch (e) {}
  }
  try {
    st.gpu = localStorage.getItem(GPU_KEY) === '1' && Boolean(gpuCard())
    st.power = localStorage.getItem(POWER_KEY) === '1'
  } catch (e) {}
  try {
    if (saved.at && st.gpu) {
      place.load(saved.at)
      st.view = { cx: 0, cy: 0, r: st.view.r }
    }
  } catch (e) {}
  if (!st.gpu) st.view.r = Math.max(st.view.r, SHALLOW)
  const id = (s) => `${compact ? 'lens' : 'viz'}-it-${s}`
  host.innerHTML = `<div class="viz-fig it-fig">
      <canvas class="viz-base" aria-hidden="true"></canvas>
      <canvas class="viz-over" tabindex="0" role="application" aria-describedby="${id('read')}"></canvas>
      <div class="viz-zoom" role="group" aria-label="Zoom">
        <output class="it-times" data-r="times" aria-label="How many times closer" hidden></output>
        <button type="button" data-z="in" aria-label="Zoom in">+</button>
        <button type="button" data-z="out" aria-label="Zoom out">−</button>
        <button type="button" data-z="reset">Reset</button>
        <button type="button" data-z="gpu" aria-pressed="false" aria-label="Draw with the graphics card (GPU)" translate="no">GPU</button>
        ${compact ? '' : `<button type="button" data-z="mode" aria-haspopup="menu" aria-label="How the picture is drawn">${MODE_ICON}</button>`}
        ${compact ? '' : `<button type="button" data-z="full" aria-pressed="false" aria-label="Full screen" hidden>${FULL_ICON}</button>`}
      </div>
      <div class="it-busy" aria-hidden="true"><i></i></div>
    </div>
    <div class="viz-side it-side">
      ${compact ? '' : `<div class="it-bar"><i class="it-grip" aria-hidden="true"></i><button type="button" class="it-fold" aria-expanded="true">Hide panel</button></div>`}
      ${compact ? '' : `<div class="viz-intro"><p class="eyebrow">Iterations and fractals</p><h2 data-r="title"></h2><p data-r="note"></p></div>`}
      <div class="it-tpls" role="group" aria-label="Templates">${I.TEMPLATES.map((t) => `<button type="button" class="viz-chip" data-tpl="${t.id}">${esc(t.name)}</button>`).join('')}<button type="button" class="viz-chip it-own" data-tpl="own">Your own rule</button></div>
      <ol class="it-steps">
        <li class="it-step"><span class="it-n" aria-hidden="true">1</span><div class="it-body"><p class="it-q" data-r="q1"></p><div data-slot="step"></div></div></li>
        <li class="it-step"><span class="it-n" aria-hidden="true">2</span><div class="it-body"><p class="it-q">What a point of the picture is</p>
          <div class="seg it-kind" role="radiogroup" aria-label="What a point of the picture is">${I.KINDS.map((k) => `<button type="button" role="radio" data-kind="${k}">${richTag(KIND_WORDS[k].short)}</button>`).join('')}</div><p class="it-explain" data-r="explain"></p></div></li>
        <li class="it-step" data-r="s3"><span class="it-n" aria-hidden="true">3</span><div class="it-body"><p class="it-q" data-r="q3"></p><div data-slot="num"></div></div></li>
        <li class="it-step"><span class="it-n" aria-hidden="true" data-r="n4">4</span><div class="it-body"><label class="it-depth"><span class="it-q">Steps for each point</span><input type="range" min="20" max="1000" step="10" aria-label="Steps for each point" /><output data-r="max"></output></label></div></li>
      </ol>
      <div class="viz-reading">
        <p class="viz-hint" data-r="hint">Move over the picture for the orbit of a point; a click marks it. Press and hold to move the picture, scroll to zoom.</p>
        <dl class="viz-read it-read" id="${id('read')}">
          <dt data-r="pt-name">c</dt><dd data-r="pt"></dd>
          <dt class="plain">orbit</dt><dd data-r="fate"></dd>
        </dl>
      </div>
      <div class="viz-actions">
        <div class="viz-btns"><button type="button" class="btn" data-a="julia" hidden>${richTag('Julia set for this $c$')}</button><button type="button" class="btn primary" data-a="copy">Copy picture</button><button type="button" class="btn" data-a="save">Save as PNG</button>${compact ? '' : '<button type="button" class="btn" data-a="log" hidden>Record timings</button>'}</div>
      </div>
    </div>`
  const r = (name) => host.querySelector(`[data-r="${name}"]`)
  const base = host.querySelector('.viz-base')
  const over = host.querySelector('.viz-over')
  const slider = dressSlider(host.querySelector('.it-depth input'))
  const low = document.createElement('canvas')
  const buf = {}

  // ------------------------------------------------ the form
  const stepBox = formulaBox({
    id: id('step'),
    formulaSrc,
    prefix: 'z \\mapsto',
    label: 'The rule: z becomes',
    read: (src) => I.readStep(src).tree,
    keys: [
      ['|z|', '\\left|z\\right|', 7],
      ['\\overline{z}', '\\overline{z}', 12],
      ['e^{x}', 'e^{}', 3],
      ['\\pi', '\\pi ', 4],
      ['\\sin', '\\sin ', 5],
      ['\\cos', '\\cos ', 5],
    ],
    hint: STEP_HINT,
    onChange: (fn, tree, src) => {
      st.step = src
      if (st.tpl !== 'own' && I.TEMPLATES.find((t) => t.id === st.tpl)?.step !== src) markOwn()
      rebuild()
    },
  })
  host.querySelector('[data-slot="step"]').replaceWith(stepBox.el)
  const numBox = formulaBox({
    id: id('num'),
    formulaSrc,
    prefix: 'c =',
    label: 'A complex number',
    read: (src) => {
      const t = C.parse(src)
      if (C.usesZ(t)) throw new C.FormulaError('This should be a number, without $z$. For example $−0,8 + 0,156i$.', 0)
      return t
    },
    keys: [
      ['e^{x}', 'e^{}', 3],
      ['\\pi', '\\pi ', 4],
    ],
    onChange: (fn, tree, src) => {
      if (st.kind === 'newton') return
      if (st.kind === 'c') st.z0 = src
      else st.c = src
      if (st.tpl !== 'own') {
        const t = I.TEMPLATES.find((x) => x.id === st.tpl)
        if ((st.kind === 'c' ? t?.z0 : t?.c) !== src) markOwn()
      }
      rebuild()
    },
  })
  host.querySelector('[data-slot="num"]').replaceWith(numBox.el)
  let applying = false // a template is being put in: its own fields are not a change to it
  const markOwn = () => {
    if (applying) return
    st.tpl = 'own'
    paintForm()
  }

  function paintForm() {
    const t = I.TEMPLATES.find((x) => x.id === st.tpl)
    host.querySelectorAll('[data-tpl]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tpl === st.tpl)))
    host.querySelectorAll('[data-kind]').forEach((b) => {
      const on = b.dataset.kind === st.kind
      b.setAttribute('aria-checked', String(on))
      b.tabIndex = on ? 0 : -1
    })
    const newton = st.kind === 'newton'
    setRich(r('q1'), newton ? 'The equation $g(z) = 0$ to solve: write $g(z)$' : 'The rule: what each step does to $z$')
    setMath(stepBox.el.querySelector('.viz-fz'), newton ? 'g(z) =' : 'z \\mapsto')
    setRich(stepBox.el.querySelector('.viz-fhint'), newton ? 'Each step is Newton’s: $z \\mapsto z - \\frac{g(z)}{g′(z)}$. Write only $g$, with $z$.' : STEP_HINT)
    r('s3').hidden = newton
    r('n4').textContent = newton ? '3' : '4'
    setRich(r('q3'), st.kind === 'c' ? 'Where every orbit starts: $z_0$' : 'The fixed number $c$')
    setMath(numBox.el.querySelector('.viz-fz'), KIND_WORDS[st.kind].field)
    setMath(r('pt-name'), KIND_WORDS[st.kind].say)
    setRich(r('explain'), KIND_WORDS[st.kind].explain)
    if (!compact) {
      r('title').textContent = t ? t.name : 'Your own rule'
      setRich(r('note'), t ? t.note : newton ? 'Your $g(z)$: each start runs Newton’s method, coloured by the root it reaches.' : st.kind === 'c' ? 'Your rule, with each point as $c$. Black points stay; colour tells how fast the others leave.' : 'Your rule, with each point as the start $z_0$ and $c$ fixed.')
    }
    host.querySelector('[data-a="julia"]').hidden = st.kind !== 'c'
    slider.value = String(clamp(st.max, 20, 1000))
    setMath(r('max'), String(st.max))
  }

  function rebuild() {
    let spec = null
    try {
      const step = I.readStep(stepBox.value() || st.step, { c: st.kind !== 'newton' })
      const num = st.kind === 'newton' ? [0, 0] : I.readNumber(st.kind === 'c' ? st.z0 : st.c)
      spec = { kind: st.kind, fn: step.fn, tree: step.tree, degree: step.degree, c: st.kind === 'z0' ? num : [0, 0], z0: st.kind === 'c' ? num : [0, 0], max: st.max, roots: [] }
    } catch (e) {
      if (!(e instanceof C.FormulaError)) throw e
    }
    if (!spec) return
    st.spec = spec
    st.snap = null
    keep()
    onState?.()
    draw()
  }

  function setTemplate(tid) {
    if (tid === 'own') {
      st.tpl = 'own'
      paintForm()
      stepBox.focus()
      return
    }
    const t = I.TEMPLATES.find((x) => x.id === tid)
    if (!t) return
    st.tpl = t.id
    st.kind = t.kind
    if (t.c) st.c = t.c
    if (t.z0) st.z0 = t.z0
    place.reset()
    st.view = { ...t.view }
    st.home = { ...t.view }
    st.probe = st.mark = null
    zoomer.stop()
    paintForm()
    applying = true
    try {
      numBox.set(st.kind === 'c' ? st.z0 : st.c)
      stepBox.set(t.step) // rebuilds
    } finally {
      applying = false
    }
  }

  // ------------------------------------------------ drawing
  // the colour ramp starts at the quickest escape in view, so the far outside is always the calm paper end
  let floor = 0
  // rows of a picture W wide and H high (escapeRows knows squares: these are rows of the one as wide)
  const rowsOf = (spec, view, W, H, y0, rows, vals) => I.escapeRows(spec, { ...place.abs(view), r: (view.r * W) / H }, W, y0 + (W - H) / 2, rows, vals, buf)
  function fill(ctx, view, W, H, y0, rows, spec, dark, vals = new Float32Array(W * rows)) {
    rowsOf(spec, view, W, H, y0, rows, vals)
    const img = new ImageData(W, rows)
    paint(vals, W * rows, img.data, { dark, kind: spec.kind, roots: spec.roots, floor, max: spec.max })
    ctx.putImageData(img, 0, y0)
    return vals
  }
  // the anchor follows the view: every position kept is measured from it
  function follow() {
    const by = place.follow(st.view)
    if (!by) return
    const move = (v) => v && { ...v, cx: v.cx + by[0], cy: v.cy + by[1] }
    const dot = (p) => p && { x: p.x + by[0], y: p.y + by[1] }
    st.view = move(st.view)
    if (st.snap) st.snap.view = move(st.snap.view)
    world.shift(...by)
    st.probe = dot(st.probe)
    st.mark = dot(st.mark)
    zoomer.shift(...by)
  }
  // ---- the graphics card (world.js decides what it counts for each frame)
  const gp = { look: null, steps: 0, quick: 0, top: 1, floorTo: 0, topTo: 1, still: false }
  const refs = createRefs(() => st.shown && st.gpu && world.wake()) // the orbit is there: the picture goes on
  const isDeep = () => st.view.r < 1e-5
  const hand = () => (st.gpu ? card : procCard())
  // 'near', 'deep' or null (the processor draws)
  const way = (H) => {
    if (!st.spec || st.reviving) return null
    if (!st.gpu) return procCard()?.way() || null
    if (card?.lost()) return revive()
    const w = gpuCard()?.way(st.spec, place.abs(st.view), H) || null
    return w === 'deep' && refs.failed === ruleKey(st.spec) ? null : w
  }
  // the card was reset (a piece of work took it too long, another program, a driver): it is opened again, and gets
  // smaller pieces from then on
  function revive() {
    st.reviving = true
    log.add(null, 'the card was reset')
    const now = performance.now()
    falls = falls.filter((t) => now - t < 60000)
    if (!falls.length || now - falls.at(-1) > 900) falls.push(now)
    careful = Math.min(4096, careful * 8)
    gp.steps = 0
    world.forget()
    setTimeout(() => {
      st.reviving = false
      if (falls.length > 3 || !gpuCard()) {
        if (st.gpu) setGpu(false)
        toast?.('The graphics card stopped, so the processor draws for now. Press GPU to try again.')
      } else if (st.shown) draw()
    }, 800)
    return null
  }
  const lowest = () => (st.gpu && st.spec && card && !card.lost() && refs.failed !== ruleKey(st.spec) ? card.lowest(st.spec) : SHALLOW)
  const ruleKey = (spec) => JSON.stringify([spec.tree, spec.kind, spec.kind === 'c' ? spec.z0 : spec.c])
  // deeper in, points take longer to leave: the steps grow by themselves, and further when the card finds that many
  // points need more (measure)
  const cap = (spec) => (isDeep() && C.toText(spec.tree) === 'z² + c' ? card.longest : 20000)
  // (while it moves: only as many as nine out of ten points need. The last few cost most of the time)
  const deeper = (spec, moving = false) => {
    if (spec.kind === 'newton' || (!st.gpu && !procCard())) return spec
    const max = Math.round(spec.max * (1 + 0.3 * Math.max(0, Math.log2(st.home.r / st.view.r))))
    return { ...spec, max: st.gpu && isDeep() ? Math.min(cap(spec), Math.max(max, moving ? Math.min(gp.steps, gp.quick) : gp.steps)) : Math.min(6000, max) }
  }
  const same = (a) => refs.current?.key === a
  const reachOf = (o, A) => Math.hypot(o[0], o[1]) + Math.hypot(1, A) + 0.1
  // the reference to draw this view with, or null while there is none. A better one is asked for in time.
  function reference(spec, A, v = st.view, want = true) {
    const key = ruleKey(spec)
    const ref = refs.current
    let off = null
    let ok = false
    let fresh = false
    if (same(key)) {
      off = place.from(v.cx, v.cy, ref.at).map((d) => d / v.r)
      const far = Math.hypot(...off)
      const enough = ref.max >= spec.max || ref.lenA < ref.max + 2
      ok = far < 300 && ref.fine <= v.r * 1.001 && (spec.kind !== 'c' || reachOf(off, A) * v.r <= ref.reach * ref.r * 1.001) && (enough || zoomer.busy())
      fresh = ok && enough && far < 6 && v.r > ref.r / 16 && (spec.kind !== 'c' || reachOf(off, A) * v.r <= 0.6 * ref.reach * ref.r)
    }
    if (!fresh && want) {
      // while it zooms: around the point it zooms on, and fine enough for where it is going
      const to = zoomer.target()
      const aim = to && Math.hypot(to.x - v.cx, to.y - v.cy) < 2 * v.r * (1 + A) ? to : { x: v.cx, y: v.cy, r: to?.r ?? v.r }
      const long = ok && !to ? ref.at : place.long(aim.x, aim.y)
      const o = place.from(v.cx, v.cy, long).map((d) => d / v.r)
      const out = to && to.r > v.r
      refs.want({ key, tree: spec.tree, kind: spec.kind, own: spec.kind === 'c' ? spec.z0 : spec.c, at: long, r: v.r, fine: Math.min(v.r, aim.r) / 4, reach: reachOf(o, A) * (out ? 40 : 3), max: Math.ceil(spec.max * 1.25) })
    }
    return ok ? { ref, off } : null
  }
  const inks = (dark) => ({ dark, ramp: ramp(dark), wheel: (phaseLuts[dark] ||= C.phaseLut(dark)), inside: INSIDE[dark ? 'dark' : 'light'] })
  const gpuJob = (spec, W, H, how) => {
    const found = how === 'deep' ? reference(spec, W / H) : {}
    if (!found) return null
    return { spec, W, H, view: place.abs(st.view), ...found, floor, top: topOf(floor), ...inks(colours().dark) }
  }
  // the end of the colours: the steps a point may take, or, far in, as many more as the slow points here need
  const baseMax = () => (st.spec.kind === 'newton' ? st.spec.max : deeper({ ...st.spec }).max)
  const topOf = (from) => {
    const most = gp.look && isDeep() ? Math.min(baseMax(), Math.max(st.spec.max, gp.look.most * 1.1)) : baseMax()
    return Math.log1p(Math.max(1, most - from))
  }
  // what the counts in view are like, from a few points of it: the quickest (where the colours start) and the slow ones
  function look(vals, spec, moving, fresh) {
    if (spec.kind !== 'newton') {
      const out = vals.filter((v) => v >= 0).sort()
      gp.floorTo = out.length ? Math.max(0, out[0] - 0.5) : 0
      const slow = out.length ? out[Math.floor(out.length * 0.95)] : 0
      const most = out.length ? 1.5 * out[Math.floor(out.length * 0.9)] : 0
      gp.look = { most, out: out.length / vals.length }
      gp.quick = Math.round((most || 2 * spec.max) * (st.power ? 2 : 1))
      // more steps are needed where the slow points come near the end of theirs, or none has left yet
      if (isDeep()) {
        const max = spec.max
        const all = cap(spec)
        if (max < all && (slow > max / 2 || (!moving && !out.length && max < 64 * st.spec.max))) gp.steps = Math.max(gp.steps, Math.min(all, max * (out.length ? 2 : 4)))
        else if (moving && out.length && slow < gp.steps / 8) gp.steps = Math.round(gp.steps / 2)
      } else gp.steps = 0
    }
    if (fresh) {
      floor = gp.floorTo
      gp.top = topOf(gp.floorTo)
    }
  }
  function findRoots(spec) {
    // Newton: the roots to mark, from the first view of it
    if (spec.kind === 'newton' && !spec.roots.length) I.escapeRows({ ...spec, max: 60 }, isDeep() ? st.home : place.abs(st.view), 24, 0, 24, new Float32Array(576), buf)
  }
  // Newton's counts from the card are steps + the direction of the root / 1000; iterate.js has root + steps / 1000
  const newtonCounts = (vals) => {
    const roots = st.spec.roots
    const dirs = roots.map((z) => (Math.hypot(...z) < 1e-6 ? 0 : (Math.atan2(z[1], z[0]) * 180) / Math.PI))
    return vals.map((v) => {
      if (v < 0) return v
      const h = Math.round((v % 1) * 1000)
      const off = dirs.map((d) => Math.abs(((h - d + 900) % 360) - 180))
      return Math.max(0, off.indexOf(Math.min(...off))) + Math.min(999, Math.floor(v)) / 1000
    })
  }
  // how much more a step of this rule costs than one of z² + c, about
  const heavy = (t) => (!t || typeof t !== 'object' ? 0 : (t.t === 'fn' || t.t === 'pow' ? 3 : 1) + heavy(t.a) + heavy(t.b))
  const log = compact ? { on: () => false, add() {}, left: () => null } : createLog()
  let panning = 0
  let solid = {} // has the set of this rule no holes?
  let busyTimer = 0
  const world = createWorld({
    card: hand,
    full: () => st.gpu && st.power,
    solid: (spec) => (solid.tree === spec.tree && solid.kind === spec.kind ? solid : (solid = { tree: spec.tree, kind: spec.kind, is: I.solid(spec) })).is,
    size: () => {
      if (!st.shown || !st.spec) return null
      const f = fit()
      if (f) follow()
      return f && { W: f.w, H: f.h }
    },
    way: (H = 500) => way(H),
    view: () => st.view,
    driven: () => zoomer.busy(),
    moving: () => zoomer.busy() || performance.now() < panning,
    spec: (moving) => deeper(st.spec, moving),
    rule: () => `${ruleKey(st.spec)}${st.spec.max}`,
    palette: () => ruleKey(st.spec),
    weight: (spec) => Math.max(1, heavy(spec.tree) / 5),
    careful: () => (st.gpu ? careful : 1),
    job: (spec, view, how, A) => {
      if (how !== 'deep') return { spec, view: place.abs(view) }
      const now = reference(spec, A) // (asks for a better one in time)
      const found = view === st.view ? now : reference(spec, A, view, false)
      return found && { spec: { ...spec, max: spec.max }, view: place.abs(view), ...found }
    },
    look,
    shade: (dt) => {
      const k = 1 - Math.exp(-dt / 90)
      gp.topTo = topOf(gp.floorTo)
      const still = Math.abs(gp.floorTo - floor) < 0.02 && Math.abs(gp.topTo - gp.top) < 0.002
      floor = still ? gp.floorTo : floor + (gp.floorTo - floor) * k
      gp.top = still ? gp.topTo : gp.top + (gp.topTo - gp.top) * k
      return { ...inks(colours().dark), floor, top: gp.top, newton: st.spec.kind === 'newton', still }
    },
    painted: (canvas, W, H) => {
      const ctx = base.getContext('2d')
      ctx.globalAlpha = 1
      ctx.drawImage(canvas, 0, 0, W, H)
    },
    sharp: (level) => {
      host.dataset.itLevel = String(level)
      if (host.dataset.itSharp === String(st.job)) return
      clearTimeout(busyTimer)
      host.classList.remove('busy')
      host.dataset.itBy = st.gpu ? 'gpu' : 'cpu'
      host.dataset.itSharp = String(st.job)
      if (st.kind === 'newton') overlay()
    },
    note: (dt, what) => log.on() && log.add(dt, what()),
  })
  const times = () => {
    const el = r('times')
    const t = st.home.r / st.view.r
    el.hidden = !(t >= 100)
    if (el.hidden) return
    const k = Math.floor(Math.log10(t) + 1e-9)
    setMath(el, `10^{${k}}\\times`)
  }
  function setMode(m) {
    st.power = m === 'full'
    try {
      localStorage.setItem(POWER_KEY, st.power ? '1' : '0')
    } catch (e) {}
    if ((m !== 'normal') !== st.gpu) return setGpu(m !== 'normal')
    paintGpu()
    draw()
  }
  function paintGpu() {
    host.querySelector('[data-z="mode"]')?.setAttribute('aria-pressed', String(Boolean(st.gpu && st.power)))
    host.querySelector('[data-z="gpu"]').setAttribute('aria-pressed', String(st.gpu))
    const f = host.querySelector('[data-z="full"]')
    if (f) f.hidden = !st.gpu
  }
  function setGpu(on) {
    if (on && !gpuCard()) return toast?.('This browser does not let the page use the graphics card.')
    world.rest(hand())
    world.forget()
    st.gpu = on
    gp.steps = 0
    if (!on) {
      setFull(false)
      // back to where plain numbers can follow
      if (st.view.r < SHALLOW) st.view = { ...st.view, r: SHALLOW }
    } else careful = Math.max(1, careful / 8)
    paintLog()
    try {
      localStorage.setItem(GPU_KEY, on ? '1' : '0')
    } catch (e) {}
    paintGpu()
    zoomer.stop()
    draw()
    readout()
  }
  // the size of the picture in pixels; the card fills every pixel of the screen, the processor fewer
  const fit = () => {
    const f = fitCanvas(base, st.gpu ? 9e6 : 1.8e6, 1)
    if (f) st.A = f.w / f.h
    return f
  }
  function backdrop(ctx, W, H) {
    if (!st.spec) return
    const dark = colours().dark
    const w = Math.max(40, Math.round(W / 7))
    const h = W === H ? w : Math.max(24, Math.round((w * H) / W))
    low.width = w
    low.height = h
    // a coarse pass with fewer steps: quick, and close enough to show the shape (and where the ramp starts)
    const vals = new Float32Array(w * h)
    rowsOf({ ...st.spec, max: Math.min(st.spec.max, 120) }, st.view, w, h, 0, h, vals)
    let lo = Infinity
    for (const v of vals) if (v >= 0 && v < lo) lo = v
    floor = Number.isFinite(lo) ? Math.max(0, lo - 0.5) : 0
    const img = new ImageData(w, h)
    paint(vals, w * h, img.data, { dark, kind: st.spec.kind, roots: st.spec.roots, floor, max: st.spec.max })
    low.getContext('2d').putImageData(img, 0, 0)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(low, 0, 0, W, H)
    drawSnap(ctx, st.snap, st.view, W, H)
  }
  function frame() {
    if (!st.shown || !st.spec) return
    const f = fit()
    if (!f) return
    follow()
    host.dataset.itJob = String(++st.job)
    const how = way(f.h)
    if (st.reviving) return
    if (how) zoomer.busy() ? world.step() : world.wake()
    else backdrop(base.getContext('2d'), f.w, f.h)
    overlay()
  }
  let sharpTimer = 0
  function draw({ soon = true } = {}) {
    if (!st.shown || !st.spec) return
    const f = fit()
    if (!f) return
    follow()
    const job = ++st.job
    host.dataset.itJob = String(job)
    const W = f.w
    const H = f.h
    const ctx = base.getContext('2d')
    const how = way(H)
    if (how) {
      clearTimeout(sharpTimer)
      findRoots(st.spec)
      overlay()
      // (a line that says it is working, only when it takes long enough to be seen)
      clearTimeout(busyTimer)
      busyTimer = setTimeout(() => host.dataset.itSharp !== String(st.job) && host.classList.add('busy'), 300)
      return world.wake()
    }
    // (the picture stays until the card is back)
    if (st.reviving) return
    host.dataset.itBy = 'cpu'
    backdrop(ctx, W, H)
    overlay()
    const view = { ...st.view }
    const spec = deeper(st.spec)
    const dark = colours().dark
    clearTimeout(sharpTimer)
    host.classList.add('busy')
    // the sharp picture is made out of sight and fades in over the quick one when it is whole
    const next = document.createElement('canvas')
    next.width = W
    next.height = H
    const nctx = next.getContext('2d')
    const sharp = () => {
      let row = 0
      const rows = Math.max(4, Math.round(24000 / W))
      const slice = () => {
        if (job !== st.job) return
        const t0 = performance.now()
        while (row < H && performance.now() - t0 < 14) {
          const m = Math.min(rows, H - row)
          fill(nctx, view, W, H, row, m, spec, dark)
          row += m
        }
        if (row < H) requestAnimationFrame(slice)
        else
          fadeIn(ctx, next, W, H, () => {
            st.snap = takeSnap(base, view, st.snap)
            host.classList.remove('busy')
            host.dataset.itSharp = String(job)
            // Newton: the roots are known now, so the colours of the coarse pass can be trusted
            overlay()
          }, () => job === st.job)
      }
      slice()
    }
    if (soon) sharp()
    else sharpTimer = setTimeout(sharp, 120)
  }

  // the axes, the orbit of the point under the pointer (or the one kept), the roots of Newton's method
  function overlay() {
    const f = fitCanvas(over)
    if (!f) return
    const ctx = over.getContext('2d')
    times()
    const S = f.w
    const T = f.h
    const k = f.k
    const near = !isDeep()
    const s = T / (2 * st.view.r)
    // the picture in plain coordinates; the marked points are drawn from where they are in the view (PX, PY)
    const v = place.abs(st.view)
    const wide = (v.r * S) / T
    const X = (x) => (x - v.cx + wide) * s
    const Y = (y) => (v.cy + v.r - y) * s
    const PX = (p) => (p.x - st.view.cx + wide) * s
    const PY = (p) => (st.view.cy + v.r - p.y) * s
    const col = colours()
    ctx.clearRect(0, 0, S, T)
    if (near) axes()
    function axes() {
      const line = col.dark ? 'rgba(255, 255, 255, 0.34)' : 'rgba(13, 23, 33, 0.3)'
      ctx.strokeStyle = line
      ctx.lineWidth = 1 * k
      ctx.beginPath()
      const ay = clamp(Y(0), 0, T)
      const ax = clamp(X(0), 0, S)
      ctx.moveTo(0, ay)
      ctx.lineTo(S, ay)
      ctx.moveTo(ax, 0)
      ctx.lineTo(ax, T)
      const step = C.tickStep(v.r)
      for (let n = Math.ceil((v.cx - wide) / step); n <= Math.floor((v.cx + wide) / step); n++) {
        ctx.moveTo(X(n * step), ay - 3.5 * k)
        ctx.lineTo(X(n * step), ay + 3.5 * k)
      }
      for (let n = Math.ceil((v.cy - v.r) / step); n <= Math.floor((v.cy + v.r) / step); n++) {
        ctx.moveTo(ax - 3.5 * k, Y(n * step))
        ctx.lineTo(ax + 3.5 * k, Y(n * step))
      }
      ctx.stroke()
      ctx.fillStyle = col.dark ? 'rgba(255, 255, 255, 0.78)' : 'rgba(13, 23, 33, 0.7)'
      const lab = (t, x, y, a = 'center') => drawMath(ctx, t, x, y, { size: 12.5 * k, align: a, base: 'top' })
      const tt = (val) => tickTex(val, step)
      const xs = Math.ceil((v.cx - wide * 0.85) / step)
      const xe = Math.floor((v.cx + wide * 0.85) / step)
      for (let n = xs; n <= xe; n++) if (n) lab(tt(n * step), X(n * step), ay + 6 * k)
      for (let n = Math.ceil((v.cy - v.r * 0.85) / step); n <= Math.floor((v.cy + v.r * 0.85) / step); n++) if (n) lab(tickTexI(n * step, step), ax + 7 * k, Y(n * step) - 6 * k, 'left')
    }
    if (st.spec?.kind === 'newton' && near) {
      for (const rt of st.spec.roots || []) {
        ctx.beginPath()
        ctx.arc(X(rt[0]), Y(rt[1]), 4.5 * k, 0, 7)
        ctx.fillStyle = '#ffffff'
        ctx.fill()
        ctx.lineWidth = 1.6 * k
        ctx.strokeStyle = '#0d1721'
        ctx.stroke()
      }
    }
    if (st.probe && st.spec) {
      // far in, the orbit is all over the plane and out of sight: only the point is drawn
      const pts = near ? I.orbit(st.spec, place.x(st.probe.x), place.y(st.probe.y), st.kind === 'newton' ? 30 : 120) : []
      const amber = col.dark ? '#f2c35e' : '#c58a00'
      ctx.lineJoin = 'round'
      ctx.lineCap = 'round'
      // the path of the orbit: thin, fading as it goes on
      for (let q = 2; q < pts.length; q += 2) {
        const a = Math.max(0.18, 1 - q / pts.length)
        ctx.strokeStyle = col.dark ? `rgba(255, 255, 255, ${0.85 * a})` : `rgba(13, 23, 33, ${0.75 * a})`
        ctx.lineWidth = 1.3 * k
        ctx.beginPath()
        ctx.moveTo(X(pts[q - 2]), Y(pts[q - 1]))
        ctx.lineTo(X(pts[q]), Y(pts[q + 1]))
        ctx.stroke()
      }
      for (let q = 2; q < pts.length; q += 2) {
        ctx.beginPath()
        ctx.arc(X(pts[q]), Y(pts[q + 1]), 2.4 * k, 0, 7)
        ctx.fillStyle = amber
        ctx.fill()
      }
      // the point itself: the ring the phase portrait uses
      const px = PX(st.probe)
      const py = PY(st.probe)
      ctx.beginPath()
      ctx.arc(px, py, 7 * k, 0, 7)
      ctx.lineWidth = 3.4 * k
      ctx.strokeStyle = '#0d1721'
      ctx.stroke()
      ctx.lineWidth = 1.7 * k
      ctx.strokeStyle = '#ffffff'
      ctx.stroke()
    }
    if (st.mark) {
      ctx.beginPath()
      ctx.arc(PX(st.mark), PY(st.mark), 4 * k, 0, 7)
      ctx.fillStyle = col.dark ? '#f2c35e' : '#c58a00'
      ctx.fill()
      ctx.lineWidth = 1.6 * k
      ctx.strokeStyle = col.dark ? '#0d1721' : '#ffffff'
      ctx.stroke()
    }
  }

  function readout() {
    host.classList.toggle('reading', !!(st.reading && st.probe && st.spec))
    if (!st.probe || !st.spec) {
      setMath(r('pt'), '…')
      setRich(r('fate'), 'Move over the picture')
      return
    }
    const places = clamp(3 + Math.ceil(-Math.log10(st.view.r / 1.5)), 3, 15)
    const spec = deeper(st.spec)
    const x = place.x(st.probe.x)
    const y = place.y(st.probe.y)
    setMath(r('pt'), C.fmtComplex(x, y, isDeep() ? 12 : places, { fixed: true }))
    // far in, only the card can follow the point: it is asked for the count, one question at a time
    if (way(500) === 'deep') return askFate(spec)
    sayFate(spec, I.fate(spec, x, y))
  }
  let asking = false
  function askFate(spec) {
    if (asking) return (asking = 'again')
    const ref = refs.current
    if (!same(ruleKey(spec)) || ref.fine > st.view.r * 1.001) return
    asking = true
    const off = place.from(st.probe.x, st.probe.y, ref.at).map((d) => d / st.view.r)
    if (Math.hypot(...off) > 300) return (asking = false)
    card.sample({ spec: { ...spec, max: Math.min(spec.max, ref.max) }, view: place.abs(st.view), ref, off }, 1, 1, (vals) => {
      const more = asking === 'again'
      asking = false
      if (!st.probe) return
      if (vals) sayFate(spec, (st.kind === 'newton' ? newtonCounts(vals) : vals)[0])
      if (more) readout()
    })
  }
  function sayFate(spec, v) {
    const s = (n) => `$${n}$ step${n === 1 ? '' : 's'}`
    if (st.kind === 'newton') {
      if (v < 0) setRich(r('fate'), `finds no root in ${s(spec.max)}`)
      else {
        const root = st.spec.roots[Math.floor(v)]
        const n = Math.round((v - Math.floor(v)) * 1000)
        setRich(r('fate'), `reaches the root $${root ? complexTex(root[0], root[1], 3) : ''}$ in ${s(n)}`)
      }
    } else if (v < 0) setRich(r('fate'), `stays: still near after ${s(spec.max)}`)
    else {
      const n = Math.max(1, Math.floor(v))
      setRich(r('fate'), `leaves after ${s(n)}`)
    }
  }

  // ------------------------------------------------ moving around
  const zoomer = glider({
    get: () => st.view,
    set: (v) => {
      st.view = v
    },
    frame,
    settle: () => {
      keep()
      draw()
    },
    lo: lowest,
    hi: 50,
  })
  // (a home as wide as a narrow window shows all of it)
  const goHome = () => zoomer.to(place.rel({ ...st.home, r: st.home.r * Math.max(1, 1 / st.A) }))
  let rest = 0
  let hovering = 0
  const under = (p) => ({ x: st.view.cx + (p.x - 0.5) * 2 * st.view.r * st.A, y: st.view.cy - (p.y - 0.5) * 2 * st.view.r })
  attachPlane(over, {
    // the orbit follows the pointer, always; when it leaves, the orbit goes back to the point marked by a click
    reading: (on) => {
      st.reading = on
      if (on) return
      st.probe = st.mark && { ...st.mark }
      overlay()
      readout()
    },
    hover: (p) => {
      st.probe = under(p)
      // (a quick mouse moves more often than the screen shows)
      hovering ||= requestAnimationFrame(() => {
        hovering = 0
        if (!st.reading || !st.shown) return
        overlay()
        readout()
      })
    },
    click: (p) => {
      st.probe = under(p)
      st.mark = under(p)
      overlay()
      readout()
    },
    pan: (dx, dy, p) => {
      zoomer.stop()
      st.view = { ...st.view, cx: st.view.cx - dx * 2 * st.view.r * st.A, cy: st.view.cy + dy * 2 * st.view.r }
      if (st.reading) st.probe = under(p)
      panning = performance.now() + 130
      frame()
      clearTimeout(rest)
      rest = setTimeout(() => {
        keep()
        draw()
      }, 140)
    },
    zoom: (factor, at) => zoomer.zoom(factor, at, st.A),
    dbl: (p, shift) => zoomer.zoom(shift ? 2 : 0.4, p, st.A),
    key: (key, shift) => {
      const d = st.view.r / (shift ? 8 : 40)
      const move = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] }[key]
      if (move) {
        const p = st.probe || { x: st.view.cx, y: st.view.cy }
        st.probe = { x: p.x + move[0], y: p.y + move[1] }
        overlay()
        readout()
        return true
      }
      if (key === '+' || key === '=') return zoomer.zoom(1 / 1.6), true
      if (key === '-' || key === '−') return zoomer.zoom(1.6), true
      if (key === '0') return goHome(), true
      if (key === 'Escape' && st.mark) {
        st.mark = st.probe = null
        overlay()
        readout()
        return true
      }
      return false
    },
  })
  over.setAttribute('aria-label', 'The picture of the iteration. Arrow keys move the point and show its orbit, plus and minus zoom, 0 resets the view.')
  host.querySelector('.viz-zoom').addEventListener('click', (e) => {
    const z = e.target.closest('[data-z]')?.dataset.z
    if (z === 'in') zoomer.zoom(1 / 1.6)
    else if (z === 'out') zoomer.zoom(1.6)
    else if (z === 'reset') goHome()
    else if (z === 'full') setFull(!st.full)
    else if (z === 'gpu') setGpu(!st.gpu)
    else if (z === 'mode') pickMenu(e.target.closest('[data-z]'), MODES, setMode, !st.gpu ? 'normal' : st.power ? 'full' : 'gpu')
  })
  host.querySelector('.it-tpls').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tpl]')
    if (b) setTemplate(b.dataset.tpl)
  })
  const kinds = host.querySelector('.it-kind')
  const setKind = (k) => {
    if (k === st.kind) return
    st.kind = k
    st.tpl = 'own'
    // c needs a number to start: from where the point is, if one is kept
    numBox.set(k === 'c' ? st.z0 : st.c)
    paintForm()
    stepBox.set(stepBox.value()) // read again: the rule may now use c or not
  }
  kinds.addEventListener('click', (e) => {
    const b = e.target.closest('[data-kind]')
    if (b) setKind(b.dataset.kind)
  })
  kinds.addEventListener('keydown', (e) => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
    if (!d) return
    e.preventDefault()
    const k = I.KINDS[(I.KINDS.indexOf(st.kind) + d + I.KINDS.length) % I.KINDS.length]
    setKind(k)
    kinds.querySelector(`[data-kind="${k}"]`).focus()
  })
  let depthTimer = 0
  slider.addEventListener('input', () => {
    st.max = +slider.value
    setMath(r('max'), String(st.max))
    clearTimeout(depthTimer)
    depthTimer = setTimeout(() => {
      if (st.spec) {
        st.spec = { ...st.spec, max: st.max, roots: [] }
        st.snap = null
        keep()
        draw()
        readout()
      }
    }, 90)
  })
  // ------------------------------------------------ handing it over
  // look: 'paper' (also what Copy gives, for answers), 'night' or 'lattice' (a poster in brand dots)
  function picture(look = 'paper') {
    const S = 1200
    const spec = { ...deeper(st.spec), roots: st.spec.roots || [] }
    const say = st.kind === 'newton' ? `g(z) = ${C.toTex(st.spec.tree)}` : `z \\mapsto ${C.toTex(st.spec.tree)}${st.kind === 'z0' ? `, c = ${C.fmtComplex(st.spec.c[0], st.spec.c[1], 4)}` : ''}`
    const deep = way(S) === 'deep' ? gpuJob(spec, S, S, 'deep') : null
    if (look === 'lattice') {
      const pitch = 16
      const n = S / pitch
      const vals = deep ? (spec.kind === 'newton' ? newtonCounts : (v) => v)(card.read(deep, n)) : new Float32Array(n * n)
      if (!deep) I.escapeRows(spec, place.abs(st.view), n, 0, n, vals, {})
      const px = new Uint8ClampedArray(n * n * 4)
      paint(vals, n * n, px, { dark: false, kind: spec.kind, roots: spec.roots, floor, max: spec.max })
      const top = Math.log1p(Math.max(1, spec.max - floor))
      const cv = latticePicture({
        S,
        pitch,
        sample: (x, y) => {
          const j = Math.floor(y / pitch) * n + Math.floor(x / pitch)
          const v = vals[j]
          if (spec.kind === 'newton') return { r: pitch * 0.36, c: [px[j * 4], px[j * 4 + 1], px[j * 4 + 2]] }
          if (v < 0) return { r: pitch * 0.38, c: [2, 93, 161] }
          const u = clamp(Math.log1p(Math.max(0, v - floor)) / top, 0, 1)
          return { r: pitch * (0.07 + 0.29 * Math.max(0, (u - 0.2) / 0.8) ** 1.8), c: [12, 43, 79], a: 0.3 + 0.65 * u }
        },
      })
      const ctx = cv.getContext('2d')
      tag(ctx, say, 24, 24, 2, { ...PAPER, panel: BAND })
      posterMark(ctx, S)
      return cv
    }
    const cv = document.createElement('canvas')
    cv.width = cv.height = S
    const ctx = cv.getContext('2d')
    const dark = look === 'night'
    if (deep) {
      st.job++ // what is being drawn on the card gives way
      card.draw({ ...deep, ...inks(dark) })
      ctx.drawImage(card.canvas, 0, 0)
      setTimeout(draw)
    }
    for (let y = 0; y < S && !deep; y += 50) {
      const vals = new Float32Array(S * 50)
      I.escapeRows(spec, place.abs(st.view), S, y, 50, vals, buf)
      const img = new ImageData(S, 50)
      paint(vals, S * 50, img.data, { dark, kind: spec.kind, roots: spec.roots, floor, max: spec.max })
      ctx.putImageData(img, 0, y)
    }
    tag(ctx, say, 24, 24, 2, dark ? NIGHT : PAPER)
    return cv
  }
  // the recording: started here, saved as a file by the person, never sent
  function paintLog() {
    const b = host.querySelector('[data-a="log"]')
    if (!b) return
    const left = log.on() || Boolean(log.left())
    b.hidden = !st.gpu && !left
    b.textContent = left ? 'Save the recording' : 'Record timings'
  }
  function toggleLog() {
    if (!log.on() && !log.left()) {
      log.start(`${hand()?.name || 'no card'}${st.gpu && st.power ? ', full power' : ''}\nscreen ${innerWidth} × ${innerHeight}, ${devicePixelRatio} pixels a point\n${st.kind}, ${C.toText(st.spec.tree)}`)
      toast?.('Recording. Zoom and move until it is slow, then press Save the recording. It stays on this device until you send it.')
    } else {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(new Blob([log.stop()], { type: 'text/plain' }))
      a.download = 'desq-gpu-recording.txt'
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 4000)
    }
    paintLog()
  }
  const fileName = () => `desq-iteration-${st.tpl === 'own' ? 'own' : st.tpl}.png`
  host.querySelector('.viz-btns').addEventListener('click', (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a
    if (!a || !st.spec) return
    if (a === 'log') toggleLog()
    else if (a === 'copy') copyPicture(picture(), toast)
    else if (a === 'save') pickMenu(e.target.closest('[data-a]'), SAVE_LOOKS, (look) => savePicture(picture(look), fileName().replace('.png', look === 'paper' ? '.png' : `-${look}.png`)))
    else if (a === 'julia') {
      // the Julia set of the c under the point (or the middle of the view)
      const at = st.mark || st.probe || { x: st.view.cx, y: st.view.cy }
      const p = { x: place.x(at.x), y: place.y(at.y) }
      place.reset()
      st.c = C.fmtComplex(p.x, p.y, 4).replace(/\s/g, ' ')
      st.kind = 'z0'
      st.tpl = 'own'
      st.view = { cx: 0, cy: 0, r: 1.6 }
      st.home = { cx: 0, cy: 0, r: 1.6 }
      st.probe = st.mark = null
      numBox.set(st.c)
      paintForm()
      stepBox.set(stepBox.value())
      toast?.(`The Julia set for c = ${C.fmtComplex(p.x, p.y, 4)}.`)
    }
  })

  // ------------------------------------------------ full screen
  // The section moves into a layer over the page (the browser's own full screen is asked for with it, where there is
  // one); its form becomes a panel that can be dragged out of the way or folded up.
  let layer = null
  let left = null // what stands in its place on the page
  const side = host.querySelector('.it-side')
  const bar = host.querySelector('.it-bar')
  const sized = new ResizeObserver(() => {
    if (!st.full) return
    st.snap = null
    if (panelAt) putPanel(panelAt.x, panelAt.y)
    draw()
  })
  let panelAt = null
  const putPanel = (x, y) => {
    const m = 12
    panelAt = { x: clamp(x, m, Math.max(m, layer.clientWidth - side.offsetWidth - m)), y: clamp(y, m, Math.max(m, layer.clientHeight - Math.min(side.offsetHeight, 200) - m)) }
    side.style.left = `${panelAt.x}px`
    side.style.top = `${panelAt.y}px`
    side.style.maxHeight = `${layer.clientHeight - panelAt.y - m}px`
  }
  const leave = (e) => {
    if (e.type === 'fullscreenchange' ? !document.fullscreenElement : e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('.viz-menu')) setFull(false)
  }
  function setFull(on) {
    if (compact || on === st.full) return
    st.full = on
    zoomer.stop()
    const b = host.querySelector('[data-z="full"]')
    b.setAttribute('aria-pressed', String(on))
    b.setAttribute('aria-label', on ? 'Leave full screen' : 'Full screen')
    if (on) {
      layer = document.createElement('div')
      layer.className = 'it-full'
      layer.dataset.look = host.closest('[data-look]')?.dataset.look || ''
      left = document.createComment('')
      host.replaceWith(left)
      layer.append(host)
      document.body.append(layer)
      sized.observe(layer)
      document.addEventListener('keydown', leave)
      document.addEventListener('fullscreenchange', leave)
      document.documentElement.requestFullscreen?.().catch(() => {})
      // a tall window: the view is as wide as it was
      const A = layer.clientWidth / layer.clientHeight
      if (A < 1) st.view = { ...st.view, r: st.view.r / A }
      if (layer.clientWidth < 760 && !side.classList.contains('folded')) bar.querySelector('.it-fold').click()
      host.querySelector('.viz-over').focus({ preventScroll: true })
    } else {
      if (st.A < 1) st.view = { ...st.view, r: Math.max(lowest(), st.view.r * st.A) }
      sized.disconnect()
      document.removeEventListener('keydown', leave)
      document.removeEventListener('fullscreenchange', leave)
      left.replaceWith(host)
      layer.remove()
      layer = left = null
      side.removeAttribute('style')
      panelAt = null
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {})
    }
    st.snap = null
    draw()
  }
  bar?.querySelector('.it-fold').addEventListener('click', (e) => {
    const folded = side.classList.toggle('folded')
    e.currentTarget.setAttribute('aria-expanded', String(!folded))
    e.currentTarget.textContent = folded ? 'Show panel' : 'Hide panel'
  })
  bar?.addEventListener('pointerdown', (e) => {
    if (e.button > 0 || e.target.closest('button') || !layer) return
    e.preventDefault()
    bar.setPointerCapture(e.pointerId)
    const from = { x: side.offsetLeft - e.clientX, y: side.offsetTop - e.clientY }
    const move = (m) => layer && putPanel(from.x + m.clientX, from.y + m.clientY)
    const end = () => {
      bar.removeEventListener('pointermove', move)
      bar.removeEventListener('pointerup', end)
      bar.removeEventListener('pointercancel', end)
    }
    bar.addEventListener('pointermove', move)
    bar.addEventListener('pointerup', end)
    bar.addEventListener('pointercancel', end)
  })

  paintForm()
  paintGpu()
  paintLog()
  numBox.set(st.kind === 'c' ? st.z0 : st.c)
  stepBox.set(st.step)
  if (!st.spec) setTemplate(I.TEMPLATES[0].id)

  return {
    show() {
      st.shown = true
      st.snap = null
      draw()
      readout()
    },
    hide() {
      setFull(false)
      st.shown = false
      st.job++
      world.rest(hand())
      zoomer.stop()
    },
    redraw() {
      st.snap = null
      if (layer) layer.dataset.look = left.parentElement?.closest('[data-look]')?.dataset.look || ''
      if (st.shown) draw()
    },
    state: () => ({ tpl: st.tpl, kind: st.kind, step: st.step, c: st.c, z0: st.z0, max: st.max, view: place.abs(st.view), probe: st.probe && { x: place.x(st.probe.x), y: place.y(st.probe.y) }, roots: st.spec?.roots?.length || 0 }),
    picture,
    setTemplate,
  }
}
