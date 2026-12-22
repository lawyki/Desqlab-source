// Iterations and fractals (public/iterate.js has the mathematics): a rule z ↦ f(z, c) is repeated for every point
// of the picture. Templates to start from (Mandelbrot, Julia, Newton's method, …) and a guided form for a rule of
// one's own: (1) the rule, (2) what a point of the picture is, (3) the number it is started with, (4) how many
// steps. Moving over the picture draws the orbit of that point; pressing and holding moves the picture. A click
// marks a point: the orbit rests there when the pointer leaves, and it is the c of "Julia set for this c".
// GPU: the graphics card draws it (gpu.js), so a zoom is sharp all the way; without it the processor does.
//
// createIterations({ host, formulaSrc, toast, colours(), compact, onState }) fills host (a section of the
// Visualizers page, or the floating Lens) and returns { show(), hide(), redraw(), state(), picture() }.

import * as C from './cplx.js'
import * as I from './iterate.js'
import { formulaBox, glider, drawSnap, takeSnap, copyPicture, savePicture, attachPlane, fitCanvas, tag, tickTex, tickTexI, PAPER } from './vizui.js'
import { richTag, setRich, setMath, drawMath, complexTex } from './texmath.js'
import { dressSlider } from './slider.js'
import { openGpu } from './gpu.js'
import { NIGHT, latticePicture, posterMark, pickMenu, SAVE_LOOKS, fadeIn, BAND } from './looks.js'

const KEY = 'desq-viz-iter'
const GPU_KEY = 'desq-viz-gpu' // '1': the graphics card draws
let card = null // one for the page and Lens, opened when first asked for
const gpuCard = () => {
  if (!card || card.lost()) card = openGpu()
  return card
}
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const frag = (html) => {
  const t = document.createElement('template')
  t.innerHTML = html.trim()
  return t.content.firstElementChild
}
const KIND_WORDS = {
  c: { short: '$c$', say: 'c', field: 'z_0 =', explain: 'Each point of the picture is $c$; every orbit starts from the same $z_0$. (The Mandelbrot way.)' },
  z0: { short: 'The start $z_0$', say: 'z_0', field: 'c =', explain: 'Each point of the picture is where an orbit starts; $c$ is one fixed number. (The Julia way.)' },
  newton: { short: 'Newton’s method', say: 'z_0', field: '', explain: 'Each point starts Newton’s method for $g(z) = 0$ and takes the colour of the root it reaches.' },
}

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
    view: saved.view && saved.view.r > 0 ? saved.view : { ...first.view },
    home: saved.home && saved.home.r > 0 ? saved.home : { ...first.view },
    probe: null, // the point whose orbit is drawn
    mark: null, // the point clicked: where the orbit rests, and the c of the Julia button
    spec: null,
    snap: null,
    job: 0,
    shown: false,
  }
  const keep = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ tpl: st.tpl, kind: st.kind, step: st.step, c: st.c, z0: st.z0, max: st.max, view: st.view, home: st.home }))
    } catch (e) {}
  }
  try {
    st.gpu = localStorage.getItem(GPU_KEY) === '1' && Boolean(gpuCard())
  } catch (e) {}
  const id = (s) => `${compact ? 'lens' : 'viz'}-it-${s}`
  host.innerHTML = `<div class="viz-fig it-fig">
      <canvas class="viz-base" aria-hidden="true"></canvas>
      <canvas class="viz-over" tabindex="0" role="application" aria-describedby="${id('read')}"></canvas>
      <div class="viz-zoom" role="group" aria-label="Zoom">
        <button type="button" data-z="in" aria-label="Zoom in">+</button>
        <button type="button" data-z="out" aria-label="Zoom out">−</button>
        <button type="button" data-z="reset">Reset</button>
        <button type="button" data-z="gpu" aria-pressed="false" aria-label="Draw with the graphics card (GPU)" translate="no">GPU</button>
      </div>
      <div class="it-busy" aria-hidden="true"><i></i></div>
    </div>
    <div class="viz-side it-side">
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
        <div class="viz-btns"><button type="button" class="btn" data-a="julia" hidden>${richTag('Julia set for this $c$')}</button><button type="button" class="btn primary" data-a="copy">Copy picture</button><button type="button" class="btn" data-a="save">Save as PNG</button></div>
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
  function fill(ctx, view, W, y0, rows, spec, dark, vals = new Float32Array(W * rows)) {
    I.escapeRows(spec, view, W, y0, rows, vals, buf)
    const img = new ImageData(W, rows)
    paint(vals, W * rows, img.data, { dark, kind: spec.kind, roots: spec.roots, floor, max: spec.max })
    ctx.putImageData(img, 0, y0)
    return vals
  }
  // ---- the graphics card. While the view moves every frame is a picture of its own, with fewer pixels when the card
  // needs longer than a frame for it; at rest the full one is drawn in strips, so the page never stops for it.
  const usesGpu = (W) => st.gpu && st.spec && !card?.lost() && gpuCard()?.can(st.spec, st.view, W)
  // deeper in, points take longer to leave: the steps grow by themselves
  const deeper = (spec) => (st.gpu && spec.kind !== 'newton' ? { ...spec, max: Math.min(6000, Math.round(spec.max * (1 + 0.3 * Math.max(0, Math.log2(st.home.r / st.view.r))))) } : spec)
  const gp = { scale: 0.6, busy: false, last: null }
  // where the colours start: the quickest escape in view, from a few points
  function gpuFloor(spec, ease) {
    if (spec.kind === 'newton') {
      I.escapeRows({ ...spec, max: 60 }, st.view, 24, 0, 24, new Float32Array(576), buf) // finds the roots to mark
      return
    }
    const vals = I.escapeRows(spec, st.view, 24, 0, 24, new Float32Array(576), buf)
    let lo = Infinity
    for (const v of vals) if (v >= 0 && v < lo) lo = v
    const to = Number.isFinite(lo) ? Math.max(0, lo - 0.5) : 0
    floor = ease ? floor + (to - floor) * 0.3 : to
  }
  const gpuJob = (spec, W) => {
    const dark = colours().dark
    return { spec, W, dark, floor, ramp: ramp(dark), wheel: (phaseLuts[dark] ||= C.phaseLut(dark)), inside: INSIDE[dark ? 'dark' : 'light'] }
  }
  function gpuFrame(ctx, W) {
    if (!gp.busy) {
      const spec = deeper(st.spec)
      gpuFloor(spec, true)
      const size = Math.max(64, Math.round(W * gp.scale))
      const view = { ...st.view }
      gp.busy = true
      card.draw({ ...gpuJob(spec, W), view, size })
      gp.last = { canvas: card.canvas, view, part: [0, W - size, size, size] }
      card.done((ms) => {
        gp.busy = false
        gp.scale = clamp(gp.scale * (ms > 30 ? 0.75 : ms < 18 ? 1.15 : 1), 0.2, 1)
      })
    }
    ctx.fillStyle = colours().dark ? '#000000' : '#f6f8fb'
    ctx.fillRect(0, 0, W, W)
    drawSnap(ctx, st.snap, st.view, W)
    drawSnap(ctx, gp.last, st.view, W)
  }
  function gpuSharp(ctx, W, job) {
    const spec = deeper(st.spec)
    const view = { ...st.view }
    gpuFloor(spec, false)
    const strips = gp.scale === 1 ? 1 : 8
    const rows = Math.ceil(W / strips)
    let y0 = 0
    const next = () => {
      if (job !== st.job) return
      if (y0 < W) {
        gp.last = null
        card.draw({ ...gpuJob(spec, W), view, y0, rows: Math.min(rows, W - y0) })
        y0 += rows
        return card.done(next)
      }
      fadeIn(ctx, card.canvas, W, W, () => {
        st.snap = takeSnap(base, view, st.snap)
        host.classList.remove('busy')
        host.dataset.itBy = 'gpu'
        host.dataset.itSharp = String(job)
        overlay()
      }, () => job === st.job)
    }
    // the frame before this one may still be on the card
    const wait = () => (job !== st.job ? null : gp.busy ? requestAnimationFrame(wait) : next())
    wait()
  }
  function paintGpu() {
    host.querySelector('[data-z="gpu"]').setAttribute('aria-pressed', String(st.gpu))
  }
  function setGpu(on) {
    if (on && !gpuCard()) return toast?.('This browser does not let the page use the graphics card.')
    st.gpu = on
    try {
      localStorage.setItem(GPU_KEY, on ? '1' : '0')
    } catch (e) {}
    paintGpu()
    zoomer.stop()
    draw()
    readout()
  }
  function backdrop(ctx, W) {
    if (!st.spec) return
    const dark = colours().dark
    const w = Math.max(40, Math.round(W / 7))
    low.width = low.height = w
    // a coarse pass with fewer steps: quick, and close enough to show the shape (and where the ramp starts)
    const vals = new Float32Array(w * w)
    I.escapeRows({ ...st.spec, max: Math.min(st.spec.max, 120) }, st.view, w, 0, w, vals, buf)
    let lo = Infinity
    for (const v of vals) if (v >= 0 && v < lo) lo = v
    floor = Number.isFinite(lo) ? Math.max(0, lo - 0.5) : 0
    const img = new ImageData(w, w)
    paint(vals, w * w, img.data, { dark, kind: st.spec.kind, roots: st.spec.roots, floor, max: st.spec.max })
    low.getContext('2d').putImageData(img, 0, 0)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(low, 0, 0, W, W)
    drawSnap(ctx, st.snap, st.view, W)
  }
  function frame() {
    if (!st.shown || !st.spec) return
    const f = fitCanvas(base, 1.8e6, 1)
    if (!f) return
    host.dataset.itJob = String(++st.job)
    if (usesGpu(f.w)) gpuFrame(base.getContext('2d'), f.w)
    else backdrop(base.getContext('2d'), f.w)
    overlay()
  }
  let sharpTimer = 0
  function draw({ soon = true } = {}) {
    if (!st.shown || !st.spec) return
    const f = fitCanvas(base, 1.8e6, 1)
    if (!f) return
    const job = ++st.job
    host.dataset.itJob = String(job)
    const W = f.w
    const ctx = base.getContext('2d')
    if (usesGpu(W)) {
      clearTimeout(sharpTimer)
      host.classList.add('busy')
      overlay()
      return gpuSharp(ctx, W, job)
    }
    host.dataset.itBy = 'cpu'
    backdrop(ctx, W)
    overlay()
    const view = { ...st.view }
    const spec = deeper(st.spec)
    const dark = colours().dark
    clearTimeout(sharpTimer)
    host.classList.add('busy')
    // the sharp picture is made out of sight and fades in over the quick one when it is whole
    const next = document.createElement('canvas')
    next.width = next.height = W
    const nctx = next.getContext('2d')
    const sharp = () => {
      let row = 0
      const rows = Math.max(4, Math.round(24000 / W))
      const slice = () => {
        if (job !== st.job) return
        const t0 = performance.now()
        while (row < W && performance.now() - t0 < 14) {
          const m = Math.min(rows, W - row)
          fill(nctx, view, W, row, m, spec, dark)
          row += m
        }
        if (row < W) requestAnimationFrame(slice)
        else
          fadeIn(ctx, next, W, W, () => {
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
    const S = f.w
    const k = f.k
    const v = st.view
    const s = S / (2 * v.r)
    const X = (x) => (x - v.cx + v.r) * s
    const Y = (y) => (v.cy + v.r - y) * s
    const col = colours()
    ctx.clearRect(0, 0, S, S)
    const line = col.dark ? 'rgba(255, 255, 255, 0.34)' : 'rgba(13, 23, 33, 0.3)'
    ctx.strokeStyle = line
    ctx.lineWidth = 1 * k
    ctx.beginPath()
    const ay = clamp(Y(0), 0, S)
    const ax = clamp(X(0), 0, S)
    ctx.moveTo(0, ay)
    ctx.lineTo(S, ay)
    ctx.moveTo(ax, 0)
    ctx.lineTo(ax, S)
    const step = C.tickStep(v.r)
    for (let n = Math.ceil((v.cx - v.r) / step); n <= Math.floor((v.cx + v.r) / step); n++) {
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
    const xs = Math.ceil((v.cx - v.r * 0.85) / step)
    const xe = Math.floor((v.cx + v.r * 0.85) / step)
    for (let n = xs; n <= xe; n++) if (n) lab(tt(n * step), X(n * step), ay + 6 * k)
    for (let n = Math.ceil((v.cy - v.r * 0.85) / step); n <= Math.floor((v.cy + v.r * 0.85) / step); n++) if (n) lab(tickTexI(n * step, step), ax + 7 * k, Y(n * step) - 6 * k, 'left')
    if (st.spec?.kind === 'newton') {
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
      const pts = I.orbit(st.spec, st.probe.x, st.probe.y, st.kind === 'newton' ? 30 : 120)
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
      const px = X(st.probe.x)
      const py = Y(st.probe.y)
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
      ctx.arc(X(st.mark.x), Y(st.mark.y), 4 * k, 0, 7)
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
    const s = (n) => `$${n}$ step${n === 1 ? '' : 's'}`
    setMath(r('pt'), C.fmtComplex(st.probe.x, st.probe.y, places, { fixed: true }))
    const v = I.fate(spec, st.probe.x, st.probe.y)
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
    lo: 1e-13,
    hi: 50,
  })
  let rest = 0
  const under = (p) => ({ x: st.view.cx + (p.x - 0.5) * 2 * st.view.r, y: st.view.cy - (p.y - 0.5) * 2 * st.view.r })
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
      overlay()
      readout()
    },
    click: (p) => {
      st.probe = under(p)
      st.mark = under(p)
      overlay()
      readout()
    },
    pan: (dx, dy, p) => {
      zoomer.stop()
      st.view = { ...st.view, cx: st.view.cx - dx * 2 * st.view.r, cy: st.view.cy + dy * 2 * st.view.r }
      if (st.reading) st.probe = under(p)
      frame()
      clearTimeout(rest)
      rest = setTimeout(() => {
        keep()
        draw()
      }, 140)
    },
    zoom: (factor, at) => zoomer.zoom(factor, at),
    dbl: (p, shift) => zoomer.zoom(shift ? 2 : 0.4, p),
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
      if (key === '0') return zoomer.to(st.home), true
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
    else if (z === 'reset') zoomer.to(st.home)
    else if (z === 'gpu') setGpu(!st.gpu)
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
    if (look === 'lattice') {
      const pitch = 16
      const n = S / pitch
      const vals = new Float32Array(n * n)
      I.escapeRows(spec, st.view, n, 0, n, vals, {})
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
    for (let y = 0; y < S; y += 50) {
      const vals = new Float32Array(S * 50)
      I.escapeRows(spec, st.view, S, y, 50, vals, buf)
      const img = new ImageData(S, 50)
      paint(vals, S * 50, img.data, { dark, kind: spec.kind, roots: spec.roots, floor, max: spec.max })
      ctx.putImageData(img, 0, y)
    }
    tag(ctx, say, 24, 24, 2, dark ? NIGHT : PAPER)
    return cv
  }
  const fileName = () => `desq-iteration-${st.tpl === 'own' ? 'own' : st.tpl}.png`
  host.querySelector('.viz-btns').addEventListener('click', (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a
    if (!a || !st.spec) return
    if (a === 'copy') copyPicture(picture(), toast)
    else if (a === 'save') pickMenu(e.target.closest('[data-a]'), SAVE_LOOKS, (look) => savePicture(picture(look), fileName().replace('.png', look === 'paper' ? '.png' : `-${look}.png`)))
    else if (a === 'julia') {
      // the Julia set of the c under the point (or the middle of the view)
      const p = st.mark || st.probe || { x: st.view.cx, y: st.view.cy }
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

  paintForm()
  paintGpu()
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
      st.shown = false
      st.job++
      zoomer.stop()
    },
    redraw() {
      st.snap = null
      if (st.shown) draw()
    },
    state: () => ({ tpl: st.tpl, kind: st.kind, step: st.step, c: st.c, z0: st.z0, max: st.max, view: { ...st.view }, probe: st.probe && { ...st.probe }, roots: st.spec?.roots?.length || 0 }),
    picture,
    setTemplate,
  }
}
