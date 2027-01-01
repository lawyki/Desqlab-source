// Iterations and fractals (public/iterate.js has the mathematics): a rule z ↦ f(z, c) is repeated for every point
// of the picture. Templates to start from (Mandelbrot, Julia, Newton's method, …) and a guided form for a rule of
// one's own: (1) the rule, (2) what a point of the picture is, (3) the number it is started with, (4) how many
// steps. Moving over the picture draws the orbit of that point; pressing and holding moves the picture. A click
// drops a starting point: it keeps its own coloured path (orbits.js), and the one chosen last is the c of "Julia set
// for this c".
// GPU: the graphics card draws it (gpu.js), so a zoom is sharp all the way, and goes on to 10^290 times and beyond for
// z² + c, with the long numbers worked out by the processor beside it (deepzoom.js). With it on there is Full screen
// too: the picture fills the window and the form floats over it. Without it the processor draws, with all its cores
// (proccard.js) and by the same rules (world.js). The symbol beside the button picks between the three: Normal,
// Graphics card and Full power, which leaves the card no rest (world.js, full).
// Advanced precision (a switch of Advanced, off by default) puts how right and how fine the picture is before how soon
// it is there: up to 16 points a pixel, more steps while any point needs them, and c as the number that was typed, not
// its first 16 digits. Everything it does stands behind precise().
//
// createIterations({ host, formulaSrc, toast, colours(), compact, onState }) fills host (a section of the
// Visualizers page, or the floating Lens) and returns { show(), hide(), redraw(), state(), picture() }.

import * as C from './cplx.js'
import * as I from './iterate.js'
import * as P from './orbits.js'
import { formulaBox, glider, spotOf, drawSnap, takeSnap, copyPicture, savePicture, attachPlane, fitCanvas, advanced, setAdvanced, tag, tickTex, tickTexI, PAPER } from './vizui.js'
import { richTag, setRich, setMath, mathHtml, drawMath, complexTex, TEX_FONT } from './texmath.js'
import { dressSlider } from './slider.js'
import { openGpu } from './gpu.js'
import { openProc } from './proccard.js'
import { hold as holdFull, touchFirst } from './fullview.js'
import { createPlace, createRefs } from './deepzoom.js'
import { LIGHT, plainSquare, toFix } from './deep.js'
import { near as nearArms, farView, isDust } from './parabolic.js'
import { createExact } from './exactui.js'
import { exactly, onHeart, digits } from './exact.js'
import { createWorld, stepsFor } from './world.js'
import { createLog } from './gpulog.js'
import { createCMap } from './cmap.js'
import { historyKey } from './edithistory.js'
import { readPoint, readZoom } from './findpoint.js'
import { createScale, SCALE_ICON } from './universe.js'
import { NIGHT, latticePicture, posterMark, pickMenu, SAVE_LOOKS, fadeIn, BAND } from './looks.js'

const KEY = 'desq-viz-iter'
const GPU_KEY = 'desq-viz-gpu' // '1': the graphics card draws
const PATHS_KEY = 'desq-viz-paths' // the starting points and the look of their paths
const LINE_KEY = 'desq-viz-orbit' // '0': the line of the point under the mouse is hidden
const POWER_KEY = 'desq-viz-power' // '1': with all it has
const MOST_KEY = 'desq-viz-most' // the steps a point may take then, as a power of ten
const MOST = 5.6 // (400 000)
// The most with Advanced precision. One point alone that goes through all of them takes an RTX 4060 Ti 0.27 s, and it
// can't be stopped on its way: with a few times more a slower card would come near the 2 seconds of Windows
const PATIENT = 1e6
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
const LINE_ICON = '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.6 12.6 6.2 4l3.6 6.6 3.6-7"/><g fill="currentColor" stroke="none"><circle cx="2.6" cy="12.6" r="1.7"/><circle cx="6.2" cy="4" r="1.7"/><circle cx="9.8" cy="10.6" r="1.7"/><circle cx="13.4" cy="3.6" r="1.7"/></g></svg>'
const MODE_ICON = '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M2 4.5h6.2M12 4.5h2M2 11.5h2M7.8 11.5H14"/><circle cx="10.1" cy="4.5" r="1.9"/><circle cx="5.9" cy="11.5" r="1.9"/></svg>'
const MODES = [
  ['normal', 'Normal', 'Drawn by the processor, works everywhere'],
  ['gpu', 'Graphics card', 'Smoother, and zooms in almost for ever'],
  ['full', 'Full power', 'All your card has, so it may get warm and loud'],
]
const MARK_WORDS = { fade: 'Fading colour', num: 'Numbers', both: 'Both' }
const LINE_WORDS = { line: 'Line', dash: 'Dashes', dots: 'Only dots' }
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
  // For a few hours of 27 Dec 2026 the slider of a path's fade also set the steps of the picture: a low number that
  // was kept then (without the mark `own`) was nobody's choice.
  let spoiled = false
  try {
    spoiled = !saved.own && +saved.max <= 100 && Boolean(localStorage.getItem(PATHS_KEY))
  } catch (e) {}
  const st = {
    tpl: saved.tpl === 'own' ? 'own' : first.id,
    kind: I.KINDS.includes(saved.kind) ? saved.kind : first.kind,
    step: typeof saved.step === 'string' ? saved.step : first.step,
    c: typeof saved.c === 'string' ? saved.c : first.c || '-0,8 + 0,156i',
    z0: typeof saved.z0 === 'string' ? saved.z0 : first.z0 || '0',
    max: spoiled ? 200 : clamp(+saved.max || 200, 20, 2000),
    view: saved.view && saved.view.r > 0 ? saved.view : { ...first.view }, // positions are measured from `place`
    home: saved.home && saved.home.r > 0 ? saved.home : { ...first.view },
    probe: null, // the point whose orbit is drawn
    points: [], // the starting points, { x, y, c, n }: positions like probe, the number of a colour, the steps of its fade
    sel: -1, // the one chosen: where the orbit rests, and the c of the Julia button
    look: P.readLook(null),
    line: true, // the orbit of the point under the mouse is drawn
    spec: null,
    snap: null,
    job: 0,
    shown: false,
    full: false,
    A: 1, // the picture's width over its height
  }
  const place = createPlace()
  let cmap = null // where c is picked, for a Julia set
  const keep = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ tpl: st.tpl, kind: st.kind, step: st.step, c: st.c, z0: st.z0, max: st.max, view: place.abs(st.view), at: place.keep(st.view) || undefined, home: st.home, map: cmap?.state() || saved.map, own: 1 }))
    } catch (e) {}
  }
  try {
    st.line = localStorage.getItem(LINE_KEY) !== '0'
    st.gpu = localStorage.getItem(GPU_KEY) === '1' && Boolean(gpuCard())
    st.power = localStorage.getItem(POWER_KEY) === '1'
    st.most = clamp(+localStorage.getItem(MOST_KEY) || MOST, 4, 6)
  } catch (e) {}
  try {
    if (saved.at && st.gpu) {
      place.load(saved.at)
      st.view = { cx: 0, cy: 0, r: st.view.r }
    }
  } catch (e) {}
  if (!st.gpu) st.view.r = Math.max(st.view.r, SHALLOW)
  try {
    const kept = JSON.parse(localStorage.getItem(PATHS_KEY) || '{}')
    st.look = P.readLook(kept.look)
    for (const p of Array.isArray(kept.points) ? kept.points.slice(0, P.MOST) : []) {
      if (!Number.isFinite(p?.x) || !Number.isFinite(p?.y)) continue
      const at = place.rel({ cx: p.x, cy: p.y })
      st.points.push({ x: at.cx, y: at.cy, c: Math.abs(Math.trunc(+p.c || 0)) % P.NAMES.length, n: P.readLook({ steps: p.n ?? st.look.steps }).steps })
    }
    st.sel = st.points.length - 1
  } catch (e) {}
  const keepPaths = () => {
    try {
      localStorage.setItem(PATHS_KEY, JSON.stringify({ look: st.look, points: st.points.map((p) => ({ x: place.x(p.x), y: place.y(p.y), c: p.c, n: p.n })) }))
    } catch (e) {}
  }
  const id = (s) => `${compact ? 'lens' : 'viz'}-it-${s}`
  let exact = null // the panel of Advanced precision (exactui.js)
  const precise = () => Boolean(exact) && exact.on()
  // the fixed number of the rule with all its digits, or undefined where 16 are all there are
  function longOwn() {
    if (!precise() || st.kind === 'newton') return undefined
    try {
      return exactly(st.kind === 'c' ? st.z0 : st.c).at
    } catch (e) {
      return undefined
    }
  }
  host.innerHTML = `<div class="viz-fig it-fig">
      <canvas class="viz-base" aria-hidden="true"></canvas>
      <canvas class="viz-over" tabindex="0" role="application" aria-describedby="${id('read')}"></canvas>
      <div class="viz-zoom" role="group" aria-label="Zoom">
        <output class="it-times" data-r="times" aria-label="How many times closer" hidden></output>
        <button type="button" data-z="in" aria-label="Zoom in">+</button>
        <button type="button" data-z="out" aria-label="Zoom out">−</button>
        <button type="button" data-z="reset">Reset</button>
        <button type="button" data-z="line" aria-pressed="true" aria-label="Show the line of the point under the mouse">${LINE_ICON}</button>
        <button type="button" data-z="gpu" aria-pressed="false" aria-label="Draw with the graphics card (GPU)" translate="no">GPU</button>
        ${compact ? '' : `<button type="button" data-z="mode" aria-haspopup="menu" aria-label="How the picture is drawn">${MODE_ICON}</button>`}
        ${compact ? '' : `<button type="button" data-z="full" aria-pressed="false" aria-label="Full screen" hidden>${FULL_ICON}</button>`}
        ${compact ? '' : `<button type="button" data-z="scale" aria-pressed="false" aria-label="Universe scale">${SCALE_ICON}</button>`}
        ${compact ? '' : '<button type="button" class="it-back" data-z="back" hidden>Back to normal</button>'}
      </div>
      ${compact ? '' : '<output class="it-limit" data-r="limit" hidden></output>'}
      <div class="it-busy" aria-hidden="true"><i></i></div>
    </div>
    <div class="viz-side it-side">
      ${compact ? '' : `<div class="it-bar"><i class="it-grip" aria-hidden="true"></i><button type="button" class="it-fold" aria-expanded="true">Hide panel</button></div>`}
      ${compact ? '' : `<div class="viz-intro"><p class="eyebrow">Iterations and fractals</p><h2 data-r="title"></h2><p data-r="note"></p></div>`}
      ${compact ? '' : `<form class="it-find" role="search" novalidate>
        <label class="it-q" for="${id('find')}">Find a point</label>
        <div class="it-find-row">
          <div class="viz-field"><span class="viz-fz" data-r="find-name"></span><input id="${id('find')}" name="at" placeholder="−0,75 + 0,1i" translate="no" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go" maxlength="2000" /></div>
          <div class="viz-field it-find-zoom"><input name="zoom" placeholder="Zoom" aria-label="How many times closer, if you like" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go" maxlength="40" /></div>
          <button type="submit" class="btn">Go</button>
        </div>
        <p class="it-explain" data-r="find-note" role="status" hidden></p>
      </form>`}
      <section class="it-pts" data-r="pts" aria-label="Starting points" hidden>
        <div class="it-pt-head"><p class="it-q">Starting points</p><button type="button" class="viz-chip" data-p="adv" aria-pressed="false">Advanced</button><button type="button" class="viz-chip" data-p="clear">Remove all</button></div>
        <div class="it-pt-list" role="group" aria-label="Starting points"></div>
        <div class="seg it-pt-seg" role="radiogroup" aria-label="How the steps are shown">${P.MARKS.map((m) => `<button type="button" role="radio" data-marks="${m}">${MARK_WORDS[m]}</button>`).join('')}</div>
        <label class="it-depth"><span class="it-q" data-r="fade-name"></span><input type="range" min="0" max="100" step="1" data-look="steps" aria-labelledby="${id('fade-name')}" /><output data-r="fade"></output></label>
        <div class="it-pt-more">
          <div class="it-pt-cols" role="radiogroup" aria-label="Colour of the chosen point">${P.NAMES.map((n, i) => `<button type="button" role="radio" data-col="${i}" aria-label="${n}"><i></i></button>`).join('')}</div>
          <div class="seg it-pt-seg" role="radiogroup" aria-label="Look of the paths">${P.LINES.map((l) => `<button type="button" role="radio" data-line="${l}">${LINE_WORDS[l]}</button>`).join('')}</div>
          <label class="it-depth"><span class="it-q">Thickness of the line</span><input type="range" min="0.5" max="5" step="0.1" data-look="width" aria-label="Thickness of the line" /></label>
          <label class="it-depth"><span class="it-q">Size of the dots</span><input type="range" min="1" max="7" step="0.2" data-look="dot" aria-label="Size of the dots" /></label>
        </div>
      </section>
      ${compact ? '' : '<section class="it-exact" hidden></section>'}
      <div class="it-tpls" role="group" aria-label="Templates">${I.TEMPLATES.map((t) => `<button type="button" class="viz-chip" data-tpl="${t.id}">${esc(t.name)}</button>`).join('')}<button type="button" class="viz-chip it-own" data-tpl="own">Your own rule</button></div>
      ${compact ? '' : '<section class="it-map" hidden></section>'}
      <ol class="it-steps">
        <li class="it-step"><span class="it-n" aria-hidden="true">1</span><div class="it-body"><p class="it-q" data-r="q1"></p><div data-slot="step"></div></div></li>
        <li class="it-step"><span class="it-n" aria-hidden="true">2</span><div class="it-body"><p class="it-q">What a point of the picture is</p>
          <div class="seg it-kind" role="radiogroup" aria-label="What a point of the picture is">${I.KINDS.map((k) => `<button type="button" role="radio" data-kind="${k}">${richTag(KIND_WORDS[k].short)}</button>`).join('')}</div><p class="it-explain" data-r="explain"></p></div></li>
        <li class="it-step" data-r="s3"><span class="it-n" aria-hidden="true">3</span><div class="it-body"><p class="it-q" data-r="q3"></p><div data-slot="num"></div></div></li>
        <li class="it-step"><span class="it-n" aria-hidden="true" data-r="n4">4</span><div class="it-body"><label class="it-depth"><span class="it-q">Steps for each point</span><input type="range" min="20" max="1000" step="10" aria-label="Steps for each point" /><output data-r="max"></output></label>
          <label class="it-most" hidden><span class="it-q">With Full power, up to</span><input type="range" min="4" max="6" step="0.05" aria-label="Steps for each point with Full power" /><output data-r="most"></output></label></div></li>
      </ol>
      <div class="viz-reading">
        <p class="viz-hint" data-r="hint">${touchFirst() ? 'Tap for the orbit of a point, in a colour of its own. Rest a finger on the picture to carry the point. Two fingers zoom.' : 'Move over the picture for the orbit of a point; a click keeps it in a colour of its own. Press and hold to move the picture, scroll to zoom.'}</p>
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
  const slider = dressSlider(host.querySelector('.it-steps .it-depth input')) // (the starting points have sliders of their own)
  const mostEl = host.querySelector('.it-most')
  const mostSlider = dressSlider(mostEl.querySelector('input'))
  const low = document.createElement('canvas')
  const buf = {}

  // ------------------------------------------------ the form
  // (z^2 + c in LaTeX, which every field changes to at once, is still the rule of the template)
  const stepText = () => C.toText(I.readStep(I.TEMPLATES.find((t) => t.id === st.tpl).step).tree)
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
      if (st.tpl !== 'own' && I.TEMPLATES.find((t) => t.id === st.tpl)?.step !== src && C.toText(tree) !== stepText()) markOwn()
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
        const its = st.kind === 'c' ? t?.z0 : t?.c
        if (its === src || (its && C.toText(C.parse(its)) === C.toText(tree))) return rebuild()
        // (another c is still a Julia set of z² + c)
        if (!applying && st.kind === 'z0' && t && t.step === julia.step) {
          st.tpl = julia.id
          paintForm()
        } else if (t?.id !== julia.id) markOwn()
      }
      rebuild()
    },
  })
  host.querySelector('[data-slot="num"]').replaceWith(numBox.el)
  const julia = I.TEMPLATES.find((t) => t.id === 'julia')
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
    paintMap()
    r('n4').textContent = newton ? '3' : '4'
    setRich(r('q3'), st.kind === 'c' ? 'Where every orbit starts: $z_0$' : 'The fixed number $c$')
    setMath(numBox.el.querySelector('.viz-fz'), KIND_WORDS[st.kind].field)
    setMath(r('pt-name'), KIND_WORDS[st.kind].say)
    if (!compact) setMath(r('find-name'), `${KIND_WORDS[st.kind].say} =`)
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
      spec = { kind: st.kind, fn: step.fn, tree: step.tree, degree: step.degree, c: st.kind === 'z0' ? num : [0, 0], z0: st.kind === 'c' ? num : [0, 0], max: st.max, roots: [], long: longOwn() }
    } catch (e) {
      if (!(e instanceof C.FormulaError)) throw e
    }
    if (!spec) return
    st.spec = spec
    st.snap = null
    picking.want = null
    exact?.paint()
    keep()
    onState?.()
    paintMap()
    draw()
  }

  // ------------------------------------------------ c picked on a map
  const ofC = (n) => Boolean(n) && typeof n === 'object' && (n.t === 'c' || ofC(n.a) || ofC(n.b))
  function paintMap() {
    if (!cmap) return
    const el = host.querySelector('.it-map')
    el.hidden = !(st.kind === 'z0' && st.spec?.kind === 'z0' && ofC(st.spec.tree))
    if (el.hidden) return cmap.hide()
    cmap.set({ ...st.spec, c: I.readNumber(st.c) }, st.step)
    if (st.shown) cmap.draw()
  }
  // The c under the pointer goes into the picture as fast as pictures get done: the next one is begun when the last is
  // on the screen, always with the newest c, so a slow machine draws fewer of them and never falls behind.
  const picking = { want: null, since: 0, busy: false, rest: 0 }
  function tryC(c) {
    if (!st.spec || st.kind !== 'z0') return
    picking.want = c || I.readNumber(st.c)
    nextC()
  }
  function nextC() {
    const c = picking.want
    const t = performance.now()
    if (!c || !st.shown || st.kind !== 'z0' || (picking.busy && t - picking.since < 400)) return
    if (c[0] === st.spec.c[0] && c[1] === st.spec.c[1]) return
    const home = st.spec.long || precise() ? I.readNumber(st.c) : null
    st.spec = { ...st.spec, c, long: home && c[0] === home[0] && c[1] === home[1] ? longOwn() : undefined }
    st.snap = null
    picking.since = t
    panning = Math.max(panning, t + 130)
    picking.busy = Boolean(way(500))
    frame()
    clearTimeout(picking.rest)
    picking.rest = setTimeout(() => {
      picking.busy = false
      nextC()
      draw()
    }, 140)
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
    forgetPoints()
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
    if (!zoomer.busy()) finding = false
    const by = place.follow(st.view, finding)
    if (by) shiftAll(by)
  }
  let finding = false // on the way to a point that was typed
  function shiftAll(by) {
    const move = (v) => v && { ...v, cx: v.cx + by[0], cy: v.cy + by[1] }
    const dot = (p) => p && { x: p.x + by[0], y: p.y + by[1] }
    st.view = move(st.view)
    if (st.snap) st.snap.view = move(st.snap.view)
    world.shift(...by)
    st.probe = dot(st.probe)
    const all = (points) => points.map((p) => ({ ...p, ...dot(p) }))
    st.points = all(st.points)
    for (const kept of [steps.past, steps.ahead]) for (const s of kept) s.points = all(s.points)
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
  const ruleKey = (spec) => JSON.stringify([spec.tree, spec.kind, spec.long?.map(String) || (spec.kind === 'c' ? spec.z0 : spec.c)])
  // deeper in, points take longer to leave: the steps grow by themselves, and further when the card finds that many
  // points need more (measure)
  const full = () => Boolean(st.gpu && st.power)
  const mostSteps = () => +(10 ** (full() ? st.most : MOST)).toPrecision(2)
  const cap = (spec) => (st.gpu && (isDeep() || precise()) && plainSquare(spec.tree) ? Math.min(card.longest, precise() ? PATIENT : mostSteps()) : 20000)
  // Full power: the arms of a Julia set of z² + c, also where they are thinner than a pixel (parabolic.js)
  const armsOf = (spec) => {
    if (!full() || spec.kind !== 'z0' || !plainSquare(spec.tree)) return null
    if (arms.key === `${spec.c} ${spec.long}`) return arms.is
    const near = nearArms(spec.c)
    // (a set without an inside has no arms to look for between black shapes: every point leaves in the end)
    const dust = isDust(spec.c)
    if (dust && !near) return (arms = { key: `${spec.c} ${spec.long}`, is: null }).is
    const is = { near, dust, c: !near ? null : near.exact ? rootLong(near) : spec.long || spec.c.map((v) => toFix(v)) }
    arms = { key: `${spec.c} ${spec.long}`, is }
    return is
  }
  let arms = {}
  let root = {}
  const rootLong = ({ p, q }) => (root.key === `${p}/${q}` ? root : (root = { key: `${p}/${q}`, at: onHeart(C.parse(`${p}/${q}`)) })).at
  const withArms = (spec, moving) => {
    const arms = armsOf(spec)
    if (!arms) return spec
    // (near the surface every point may take them all at once: most are known to stay long before)
    return { ...spec, arms, max: moving || isDeep() ? spec.max : Math.max(spec.max, mostSteps()) }
  }
  const farOf = (spec, view, how) => (how === 'deep' && spec.arms?.near ? farView(spec.arms.near, spec.arms.c, place.long(view.cx, view.cy), view.r) : null)
  // (while it moves: only as many as nine out of ten points need. The last few cost most of the time)
  const deeper = (spec, moving = false, extra = precise()) => {
    if (spec.kind === 'newton' || (!st.gpu && !procCard())) return spec
    const max = Math.round(spec.max * (1 + 0.3 * Math.max(0, Math.log2(st.home.r / st.view.r))))
    // (nor more than without Advanced precision: one point with a million holds the card for a quarter of a second)
    if (extra) return { ...spec, tell: true, max: Math.min(cap(spec), Math.max(max, moving ? Math.min(gp.steps, gp.quick, mostSteps()) : gp.steps)) }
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
      const reaches = (max) => ref.max >= max || ref.lenA < ref.max + 2
      const enough = reaches(spec.max)
      ok = far < 300 && ref.fine <= v.r * 1.001 && (spec.kind !== 'c' || reachOf(off, A) * v.r <= ref.reach * ref.r * 1.001) && (enough || zoomer.busy())
      fresh = ok && enough && far < 6 && v.r > ref.r / 16 && (spec.kind !== 'c' || reachOf(off, A) * v.r <= 0.6 * ref.reach * ref.r)
    }
    // Counted in parts the steps soon jump to all there may be (look): their orbit is made while the first picture is counted
    const to = zoomer.target()
    const most = ok && gp.spent && (!to || v.r < 3 * to.r) && byParts(spec) && patience() ? cap(spec) : 0
    if (fresh && most > ref.max && ref.lenA >= ref.max + 2) fresh = false
    if (!fresh && want) {
      // while it zooms: around the point it zooms on, and fine enough for where it is going
      const aim = to && Math.hypot(to.x - v.cx, to.y - v.cy) < 2 * v.r * (1 + A) ? to : { x: v.cx, y: v.cy, r: to?.r ?? v.r }
      const long = ok && !to ? ref.at : place.long(aim.x, aim.y)
      const o = place.from(v.cx, v.cy, long).map((d) => d / v.r)
      const out = to && to.r > v.r
      refs.want({ key, tree: spec.tree, kind: spec.kind, own: spec.kind === 'c' ? spec.z0 : spec.c, long: spec.long, at: long, r: v.r, fine: Math.min(v.r, aim.r) / 4, reach: reachOf(o, A) * (out ? 40 : 3), max: Math.max(most, Math.ceil(spec.max * 1.25)), later: byParts(spec) && patience() ? cap(spec) : 0 })
    }
    return ok ? { ref, off } : null
  }
  const inks = (dark) => ({ dark, ramp: ramp(dark), wheel: (phaseLuts[dark] ||= C.phaseLut(dark)), inside: INSIDE[dark ? 'dark' : 'light'] })
  const gpuJob = (spec, W, H, how) => {
    const found = how === 'deep' ? reference(spec, W / H) : {}
    if (!found) return null
    return { spec, W, H, view: place.abs(st.view), ...found, far: farOf(spec, st.view, how), floor, top: topOf(floor), ...inks(colours().dark) }
  }
  // the end of the colours: the steps a point may take, or, far in, as many more as the slow points here need
  const baseMax = () => (st.spec.kind === 'newton' ? st.spec.max : deeper({ ...st.spec }, false, precise() && isDeep()).max)
  const topOf = (from) => {
    const most = gp.look && isDeep() ? Math.min(baseMax(), Math.max(st.spec.max, gp.look.most * 1.1)) : baseMax()
    return Math.log1p(Math.max(1, most - from))
  }
  // what the counts in view are like, from a few points of it: the quickest (where the colours start) and the slow ones
  // the colours that suit these counts: from the quickest on
  function tint(vals) {
    const out = vals.filter((v) => v >= 0).sort()
    gp.floorTo = out.length ? Math.max(0, out[0] - 0.5) : 0
    gp.look = { most: out.length ? 1.5 * out[Math.floor(out.length * 0.9)] : 0, out: out.length / vals.length }
    return out
  }
  const byParts = (spec) => Boolean(card?.parts) && isDeep() && plainSquare(spec.tree) && spec.kind !== 'newton' && !spec.arms
  const patience = () => precise() && (base.width * base.height) / world.rate() < 4000
  function look(all, spec, moving, fresh, had = spec.max) {
    const near = had >= 0.9 * spec.max // (the last few steps of a glide change nothing)
    // (an arm seen through its pixel can stand for any number of steps: it says nothing about the others)
    const vals = spec.arms ? all.map((v) => (v > spec.max + 2 ? -1 : v)) : all
    if (spec.kind !== 'newton') {
      const out = tint(vals)
      const was = gp.steps
      const { most } = gp.look
      gp.spent = vals.some((v) => v > -1.5 && v < -1.1)
      // (in parts a sheet takes as long as its slowest point, so there a move leaves those out)
      gp.quick = Math.round((most || 2 * spec.max) * (st.power && !byParts(spec) ? 2 : 1))
      if (!moving && !near && gp.steps) {
        // a sheet with fewer steps, and the one with more is on its way: whether those are enough is seen there
      } else if (st.gpu && isDeep()) {
        gp.steps = stepsFor(vals, { steps: gp.steps, max: spec.max, most: cap(spec), start: st.spec.max, moving })
      } else gp.steps = 0
      if (precise() && (moving || near || !was)) {
        // Advanced precision: as many as any point needs, while a picture of them takes seconds and not minutes
        // (and past the usual end of the steps only then)
        const patient = patience() ? cap(spec) : 0
        gp.steps = stepsFor(vals, { steps: was, max: spec.max, most: patient || Math.min(cap(spec), Math.max(spec.max, mostSteps())), start: st.spec.max, moving, patient, by: byParts(spec) ? Infinity : 2 })
      }
    }
    // black that is only the end of the steps has a smooth edge, which the set never has: the picture says so
    const spent = spec.kind === 'newton' ? 0 : vals.filter((v) => v > -1.5 && v < -1.1).length / vals.length
    paintLimit(!moving && st.gpu && isDeep() && spent > 0.01 && had >= spec.max && gp.steps <= spec.max ? spec.max : 0)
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
    full,
    solid: (spec) => (solid.tree === spec.tree && solid.kind === spec.kind ? solid : (solid = { tree: spec.tree, kind: spec.kind, is: I.solid(spec) })).is,
    precise,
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
    spec: (moving) => withArms(deeper(st.spec, moving), moving),
    rule: () => `${ruleKey(st.spec)}${st.spec.max}${armsOf(st.spec) ? 'arms' : ''}`,
    // (another c is the same colours: they glide, and the picture does not wait for them)
    // z² + c in the shader that needs no powers of two: several times quicker than the others far in
    square: (spec) => plainSquare(spec.tree) && spec.kind !== 'newton',
    light: (spec) => plainSquare(spec.tree) && spec.kind !== 'newton' && st.view.r >= 4 * LIGHT,
    palette: () => (st.spec.kind === 'z0' ? JSON.stringify([st.spec.tree, 'z0']) : ruleKey(st.spec)),
    weight: (spec) => Math.max(1, heavy(spec.tree) / 5) * (spec.arms ? 2 : 1),
    careful: () => (st.gpu ? careful : 1),
    job: (spec, view, how, A) => {
      if (how !== 'deep') return { spec, view: place.abs(view) }
      const now = reference(spec, A) // (asks for a better one in time)
      const found = view === st.view ? now : reference(spec, A, view, false)
      return found && { spec: { ...spec, max: spec.max }, view: place.abs(view), ...found, far: farOf(spec, view, how) }
    },
    look,
    // (while a picture is counted in parts: nothing yet says nothing)
    tint: (vals) => vals.some((v) => v >= 0) && tint(vals),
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
      picking.busy = false
      if (picking.want && st.spec.c !== picking.want) requestAnimationFrame(nextC)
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
    // (all the digits of the place: far in the view itself is only the way from a point that moves along)
    where: () => place.long(st.view.cx, st.view.cy).map((v) => digits(v, Math.min(320, Math.ceil(4 - Math.log10(st.view.r))))).join(' '),
  })
  // how deep it is in real sizes (universe.js)
  const scale = compact ? null : createScale(host.querySelector('.it-fig'))
  const paintScale = () => host.querySelector('[data-z="scale"]')?.setAttribute('aria-pressed', String(scale.on()))
  paintScale()
  const times = () => {
    scale?.set(Math.log10(st.home.r) - Math.log10(st.view.r))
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
  function paintMost() {
    mostEl.hidden = compact || !full()
    mostSlider.value = String(st.most)
    setMath(r('most'), String(mostSteps()).replace(/\B(?=(\d{3})+$)/g, '\\,'))
  }
  mostSlider.addEventListener('input', () => {
    st.most = +mostSlider.value
    paintMost()
    try {
      localStorage.setItem(MOST_KEY, String(st.most))
    } catch (e) {}
    gp.steps = Math.min(gp.steps, mostSteps())
    draw()
  })
  const paintLine = () => host.querySelector('[data-z="line"]').setAttribute('aria-pressed', String(st.line))
  // the coloured paths of the starting points stay
  function setLine(on) {
    st.line = on
    try {
      localStorage.setItem(LINE_KEY, on ? '1' : '0')
    } catch (e) {}
    paintLine()
    overlay()
  }
  let limit = 0
  function paintLimit(steps) {
    const el = r('limit')
    if (!el || steps === limit) return
    limit = steps
    el.hidden = !steps
    if (steps) setRich(el, `Black here: not gone after $${String(steps).replace(/\B(?=(\d{3})+$)/g, '\u202f')}$ steps`)
  }
  // One press out of Advanced, Advanced precision and Full power, which stay on from one visit to the next. The view,
  // the rule and the graphics card stay: they are no slower
  function backToNormal() {
    if (st.power) setMode(st.gpu ? 'gpu' : 'normal')
    exact?.off()
    if (advanced.on) setAdvanced(false)
    paintBack()
    over.focus({ preventScroll: true })
  }
  function paintBack() {
    const el = host.querySelector('[data-z="back"]')
    if (el) el.hidden = !(full() || precise())
  }
  function paintGpu() {
    paintBack()
    host.querySelector('[data-z="mode"]')?.setAttribute('aria-pressed', String(full()))
    paintMost()
    host.querySelector('[data-z="gpu"]').setAttribute('aria-pressed', String(st.gpu))
    const f = host.querySelector('[data-z="full"]')
    if (f) f.hidden = !st.gpu && !st.full
  }
  function setGpu(on) {
    if (on && !gpuCard()) return toast?.('This browser does not let the page use the graphics card.')
    world.rest(hand())
    world.forget()
    st.gpu = on
    gp.steps = 0
    if (!on) {
      // back to where plain numbers can follow
      if (st.view.r < SHALLOW) st.view = { ...st.view, r: SHALLOW }
    } else careful = Math.max(1, careful / 8)
    paintLog()
    try {
      localStorage.setItem(GPU_KEY, on ? '1' : '0')
    } catch (e) {}
    paintGpu()
    exact?.paint()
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
    const touching = (p, q) => Math.hypot(PX(p) - PX(q), PY(p) - PY(q)) < 6 * k
    exact?.marks().forEach((m) => {
      const [x, y] = place.from(st.view.cx, st.view.cy, m.at).map((d) => d * s)
      if (Math.abs(x) < S && Math.abs(y) < T) drawMark(ctx, S / 2 - x, T / 2 + y, m, { k, dark: col.dark, W: S })
    })
    if (st.points.length && st.spec) {
      if (near) drawPaths(ctx, { X, Y, k, W: S, H: T, col })
      st.points.forEach((p, i) => P.drawStart(ctx, PX(p), PY(p), { k, colour: P.colourOf(p.c, col.dark), dark: col.dark, chosen: i === st.sel }))
    }
    if (st.probe && st.spec) {
      // far in, the orbit is all over the plane and out of sight: only the point is drawn. On a starting point its own
      // path is enough
      const own = st.points.some((p) => touching(p, st.probe))
      const pts = near && !own && st.line ? I.orbit(st.spec, place.x(st.probe.x), place.y(st.probe.y), st.kind === 'newton' ? 30 : 120) : []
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
      ctx.arc(px, py, (own ? 9.5 : 7) * k, 0, 7)
      ctx.lineWidth = 3.4 * k
      ctx.strokeStyle = '#0d1721'
      ctx.stroke()
      ctx.lineWidth = 1.7 * k
      ctx.strokeStyle = '#ffffff'
      ctx.stroke()
    }
  }

  // ------------------------------------------------ the starting points and their paths
  // (worked out again only when the rule, a number in it, the point or the length changes, not for each move)
  const paths = new WeakMap()
  const lookOf = (p) => ({ ...st.look, steps: p.n }) // (st.look.steps: what the next new point begins with)
  function pathOf(p) {
    const n = P.length(lookOf(p))
    const { tree, kind, c, z0 } = st.spec
    const x = place.x(p.x)
    const y = place.y(p.y)
    const key = [n, kind, ...c, ...z0, x, y].join()
    const had = paths.get(p)
    if (had && had.tree === tree && had.key === key) return had.pts
    const pts = I.orbit(st.spec, x, y, n)
    paths.set(p, { tree, key, pts })
    return pts
  }
  function drawPaths(ctx, { X, Y, k, W, H, col }) {
    const taken = []
    // the chosen one last, so it lies on top
    const order = st.points.map((p, i) => i).sort((a, b) => (a === st.sel) - (b === st.sel))
    for (const i of order) {
      const p = st.points[i]
      P.drawPath(ctx, { pts: pathOf(p), X, Y, k, W, H, colour: P.colourOf(p.c, col.dark), look: lookOf(p), halo: col.dark ? '#000000' : '#ffffff', font: TEX_FONT, taken })
    }
  }
  const ptsEl = r('pts')
  const listEl = ptsEl.querySelector('.it-pt-list')
  r('fade-name').id = id('fade-name')
  const lookSliders = [...ptsEl.querySelectorAll('[data-look]')].map((el) => dressSlider(el))
  function paintLook() {
    const pick = (attr, now) =>
      ptsEl.querySelectorAll(`[data-${attr}]`).forEach((b) => {
        const on = b.dataset[attr] === String(now)
        b.setAttribute('aria-checked', String(on))
        b.tabIndex = on ? 0 : -1
      })
    pick('marks', st.look.marks)
    pick('line', st.look.line)
    const p = st.points[st.sel]
    pick('col', p?.c)
    const dark = colours().dark
    if (p) ptsEl.style.setProperty('--chosen', P.colourOf(p.c, dark))
    const steps = p ? p.n : st.look.steps
    ptsEl.querySelectorAll('[data-col]').forEach((b) => b.style.setProperty('--c', P.colourOf(+b.dataset.col, dark)))
    for (const el of lookSliders) {
      const v = String(el.dataset.look === 'steps' ? Math.round(P.toSlider(steps)) : st.look[el.dataset.look])
      if (el.value !== v) el.value = v
    }
    r('fade-name').textContent = st.look.marks === 'num' ? 'Steps shown' : 'Steps until the colour is faint'
    setMath(r('fade'), String(steps))
    ptsEl.querySelector('[data-p="adv"]').setAttribute('aria-pressed', String(advanced.on))
    ptsEl.classList.toggle('adv', advanced.on)
  }
  function paintPoints() {
    ptsEl.hidden = !st.points.length
    const dark = colours().dark
    const say = (p) => C.fmtComplex(place.x(p.x), place.y(p.y), clamp(2 + Math.ceil(-Math.log10(st.view.r / 1.5)), 2, 12))
    listEl.innerHTML = st.points
      .map((p, i) => `<span class="it-pt" style="--c: ${P.colourOf(p.c, dark)}"><button type="button" data-pt="${i}" aria-pressed="${i === st.sel}"><i></i>${mathHtml(say(p))}</button><button type="button" data-off="${i}" aria-label="Remove this point">×</button></span>`)
      .join('')
    paintLook()
  }
  function pointsChanged() {
    keepPaths()
    paintPoints()
    overlay()
    readout()
  }
  // Ctrl+Z: the points as they were before each change, and the ones that were taken back
  const steps = { past: [], ahead: [] }
  const now = () => ({ points: st.points, sel: st.sel })
  let pulling = false // the slider of the fade is being pulled
  const changing = () => {
    steps.past = [...steps.past, now()].slice(-100)
    steps.ahead = []
  }
  const FIELD = '.viz-formula, textarea, [contenteditable="true"], input:not([type="range"])'
  function stepBack(e) {
    const which = e.defaultPrevented ? null : historyKey(e)
    // (a field has an undo of its own)
    if (!which || e.target.closest?.(FIELD)) return
    e.preventDefault()
    e.stopPropagation()
    const [from, to] = which === 'undo' ? [steps.past, steps.ahead] : [steps.ahead, steps.past]
    if (!from.length) return
    to.push(now())
    const s = from.pop()
    const inside = ptsEl.contains(document.activeElement)
    before = null
    st.points = s.points
    choose(s.sel)
    if (inside && !ptsEl.contains(document.activeElement)) over.focus({ preventScroll: true })
  }
  function lineKey(e) {
    if (e.key.toLowerCase() !== 'l' || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.defaultPrevented || e.target.closest?.(FIELD)) return
    e.preventDefault()
    e.stopPropagation()
    setLine(!st.line)
  }
  const keys = (e) => (stepBack(e), lineKey(e))
  host.addEventListener('keydown', keys)
  // (also when nothing on the page has the keys, as after a click beside the picture: first of all, or the answers'
  // Ctrl+Z in edithistory.js takes the key)
  if (!compact) document.addEventListener('keydown', (e) => st.shown && e.target === document.body && keys(e), true)
  // for another picture the steps are gone too
  function forgetPoints() {
    steps.past = []
    steps.ahead = []
    st.points = []
    st.sel = -1
    st.probe = null
    keepPaths()
    paintPoints()
  }
  const choose = (i) => {
    pulling = false
    st.sel = i
    if (!st.reading) st.probe = st.points[i] ? { x: st.points[i].x, y: st.points[i].y } : null
    pointsChanged()
  }
  // the first colour nobody has, or the one used least
  const nextColour = () => {
    const used = P.NAMES.map((n, c) => st.points.filter((p) => p.c === c).length)
    return used.indexOf(Math.min(...used))
  }
  let before = null // the points as they were before the last clicks: a double click zooms and drops none
  // near: how close (in positions) a click chooses a point that is there instead of dropping a new one
  function drop(p, near) {
    const t = performance.now()
    if (!before || t - before.t > 600) before = { t, ...now(), past: [...steps.past], ahead: steps.ahead }
    const dist = st.points.map((q) => Math.hypot(q.x - p.x, q.y - p.y))
    const i = dist.indexOf(Math.min(...dist))
    if (i >= 0 && dist[i] <= near) return choose(i)
    if (st.points.length >= P.MOST) {
      toast?.('There is room for 12 starting points. Remove one to add another.')
      return
    }
    changing()
    st.points = [...st.points, { x: p.x, y: p.y, c: nextColour(), n: st.look.steps }]
    choose(st.points.length - 1)
  }
  function removePoint(i) {
    if (!st.points[i]) return
    changing()
    st.points = st.points.filter((p, j) => j !== i)
    choose(i < st.sel || st.sel >= st.points.length ? st.sel - 1 : st.sel)
  }
  ptsEl.addEventListener('click', (e) => {
    const b = e.target.closest('button')
    if (!b) return
    const d = b.dataset
    if (d.pt) choose(+d.pt)
    else if (d.off) {
      removePoint(+d.off)
      ;(listEl.querySelectorAll('[data-off]')[Math.min(+d.off, st.points.length - 1)] || over).focus({ preventScroll: true })
    } else if (d.p === 'clear') {
      changing()
      st.points = []
      st.probe = null
      choose(-1)
      over.focus({ preventScroll: true })
    } else if (d.p === 'adv') setAdvanced(!advanced.on)
    else {
      if (d.marks) st.look.marks = d.marks
      else if (d.line) st.look.line = d.line
      else if (d.col && st.points[st.sel] && st.points[st.sel].c !== +d.col) {
        changing()
        st.points = st.points.map((p, i) => (i === st.sel ? { ...p, c: +d.col } : p))
      }
      pointsChanged()
      ptsEl.querySelector(d.marks ? '[data-marks][aria-checked="true"]' : d.line ? '[data-line][aria-checked="true"]' : '[data-col][aria-checked="true"]')?.focus({ preventScroll: true })
    }
  })
  ptsEl.addEventListener('keydown', (e) => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
    const group = e.target.closest('[role="radiogroup"]')
    if (!d || !group) return
    e.preventDefault()
    const all = [...group.querySelectorAll('button')]
    all[(all.indexOf(e.target.closest('button')) + d + all.length) % all.length].click()
  })
  ptsEl.addEventListener('change', () => (pulling = false))
  ptsEl.addEventListener('input', (e) => {
    const what = e.target.dataset.look
    if (!what) return
    if (what === 'steps') {
      // the fade is the chosen point's own; one pull of the slider is one step for Ctrl+Z
      const n = P.fromSlider(+e.target.value)
      if (!pulling) changing()
      pulling = true
      st.look.steps = n
      st.points = st.points.map((p, i) => (i === st.sel ? { ...p, n } : p))
      setMath(r('fade'), String(n))
    } else st.look[what] = +e.target.value
    keepPaths()
    overlay()
  })
  advanced.boxes.add(paintLook)
  // what Advanced precision marks: the number, and the fraction beside it
  function drawMark(ctx, x, y, { tex, kind }, { k, dark, W }) {
    const left = x > W * 0.7
    const at = [x + (left ? -14 : 14) * k, y + (kind === 'it' ? -16 : 16) * k]
    const write = () => drawMath(ctx, tex, ...at, { size: 14 * k, align: left ? 'right' : 'left', base: 'middle' })
    P.drawStart(ctx, x, y, { k: 0.8 * k, colour: kind === 'it' ? (dark ? '#f2c35e' : '#c58a00') : dark ? '#7fb3ec' : '#1d5fa6', dark })
    ctx.save()
    // (on a plate of its own: the picture under it is black in one place and white in the next)
    ctx.fillStyle = 'transparent'
    const w = write()
    const h = (/frac/.test(tex) ? 40 : 24) * k
    ctx.fillStyle = dark ? 'rgba(10, 16, 24, 0.86)' : 'rgba(255, 255, 255, 0.92)'
    ctx.beginPath()
    ctx.roundRect(at[0] - (left ? w : 0) - 7 * k, at[1] - h / 2, w + 14 * k, h, 6 * k)
    ctx.fill()
    ctx.fillStyle = dark ? '#ffffff' : '#0d1721'
    write()
    ctx.restore()
  }

  function readout() {
    host.classList.toggle('reading', !!(st.reading && st.probe && st.spec))
    if (!st.probe || !st.spec) {
      setMath(r('pt'), '…')
      setRich(r('fate'), touchFirst() ? 'Tap the picture' : 'Move over the picture')
      return
    }
    const places = clamp(3 + Math.ceil(-Math.log10(st.view.r / 1.5)), 3, 15)
    const spec = deeper(st.spec)
    const x = place.x(st.probe.x)
    const y = place.y(st.probe.y)
    setMath(r('pt'), precise() ? longText(place.long(st.probe.x, st.probe.y), clamp(places, 3, 40)) : C.fmtComplex(x, y, isDeep() ? 12 : places, { fixed: true }))
    // far in, only the card can follow the point: it is asked for the count, one question at a time
    if (way(500) === 'deep') return askFate(spec)
    sayFate(spec, I.fate(spec, x, y))
  }
  // a long place in words, with so many decimals
  const longText = (at, places) => {
    const [x, y] = at.map((v) => digits(v, places).replace('.', ',').replace('-', '−'))
    return `${x} ${y[0] === '−' ? '−' : '+'} ${y.replace('−', '')}i`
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
  // ---- a point that was typed: the picture goes there, and it becomes a starting point (the next one typed takes its
  // place, so looking around does not fill the list)
  const CLOSE = 20 // without a zoom: this many times closer than the whole picture
  const findEl = host.querySelector('.it-find')
  function findNote(text, bad = false) {
    const el = r('find-note')
    el.hidden = !text
    findEl.classList.toggle('bad', bad)
    setRich(el, text)
  }
  // (keepPoint: false for the marks of Advanced precision, which are no starting points)
  function goTo(at, times, keepPoint = true) {
    zoomer.stop()
    const was = st.view
    const off = place.from(was.cx, was.cy, at)
    const away = Math.hypot(...off) / was.r
    // (what is in the picture already is only brought to the middle)
    const want = times ? st.home.r / times : away < 1 + st.A ? Math.min(was.r, st.home.r / CLOSE) : st.home.r / CLOSE
    const to = clamp(want, lowest(), 50)
    shiftAll(place.anchor(at))
    const view = { cx: 0, cy: 0, r: to }
    const had = now()
    const past = steps.past
    st.points = st.points.filter((p) => !p.found)
    st.sel = Math.min(st.sel, st.points.length - 1)
    before = null
    const n = st.points.length
    if (keepPoint) drop({ x: 0, y: 0 }, to / 1e4)
    if (st.points.length > n) st.points[n].found = true
    // (for Ctrl+Z the point that went and the one that came are one step)
    steps.past = [...past, had].slice(-100)
    steps.ahead = []
    // from far in to somewhere else there is no way to watch: the picture is there at once
    if (was.r < 1e-5 && away > 1e3) {
      st.view = view
      st.snap = null
      keep()
      draw()
    } else {
      finding = true
      zoomer.to(view)
    }
    paintPoints()
    readout()
    findNote(to <= want * 1.001 ? '' : !st.gpu && to <= SHALLOW ? 'This is as close as it goes here. With GPU on you get closer.' : 'This is as close as it goes with this rule.')
  }
  findEl?.addEventListener('submit', (e) => {
    e.preventDefault()
    if (!st.spec) return
    try {
      goTo(readPoint(findEl.elements.at.value, precise() ? (src) => exactly(src).at : null), readZoom(findEl.elements.zoom.value))
    } catch (err) {
      if (!(err instanceof C.FormulaError)) throw err
      findNote(err.message, true)
    }
  })
  findEl?.addEventListener('input', () => findNote(''))
  // (two numbers on two lines stay two numbers: a field for one line would glue them together)
  findEl?.addEventListener('paste', (e) => {
    const text = e.clipboardData?.getData('text/plain') || ''
    if (!/[\r\n]/.test(text.trim())) return
    e.preventDefault()
    e.target.setRangeText(text.trim().replace(/[\r\n]+/g, ' ; '), e.target.selectionStart, e.target.selectionEnd, 'end')
    findNote('')
  })
  let rest = 0
  let hovering = 0
  const under = (p) => ({ x: st.view.cx + (p.x - 0.5) * 2 * st.view.r * st.A, y: st.view.cy - (p.y - 0.5) * 2 * st.view.r })
  attachPlane(over, {
    // the orbit follows the pointer, always; when it leaves, it goes back to the starting point that is chosen
    reading: (on) => {
      st.reading = on
      if (on) return
      const p = st.points[st.sel]
      st.probe = p ? { x: p.x, y: p.y } : null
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
      drop(st.probe, (9 * 2 * st.view.r) / p.h)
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
    carry: (step) => zoomer.carry(step, st.A),
    spot: () => st.reading && spotOf(st.probe, st.view, st.A),
    dbl: (p, shift) => {
      if (before && performance.now() - before.t < 1200) {
        // (the anchor of the positions cannot have moved: nothing zooms between two clicks)
        st.points = before.points
        st.sel = before.sel
        steps.past = before.past
        steps.ahead = before.ahead
        before = null
        pointsChanged()
      }
      zoomer.zoom(shift ? 2 : 0.4, p, st.A)
    },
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
      if (key === 'Enter' || key === ' ') {
        before = null
        return drop(st.probe || { x: st.view.cx, y: st.view.cy }, st.view.r / 1e4), true
      }
      if ((key === 'Delete' || key === 'Backspace') && st.points.length) return removePoint(st.sel), true
      return false
    },
  })
  over.setAttribute('aria-label', 'The picture of the iteration. Arrow keys move the point and show its orbit, Enter keeps it as a starting point, Delete removes the chosen one, Ctrl+Z takes back the last change of the points, L hides or shows the line, plus and minus zoom, 0 resets the view.')
  host.querySelector('.viz-zoom').addEventListener('click', (e) => {
    const z = e.target.closest('[data-z]')?.dataset.z
    if (z === 'in') zoomer.zoom(1 / 1.6)
    else if (z === 'out') zoomer.zoom(1.6)
    else if (z === 'reset') goHome()
    else if (z === 'full') setFull(!st.full)
    else if (z === 'line') setLine(!st.line)
    else if (z === 'gpu') setGpu(!st.gpu)
    else if (z === 'scale') scale.toggle(), paintScale()
    else if (z === 'back') backToNormal()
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
    // (the processor makes it on the page's own thread: never with the steps of Advanced precision)
    const spec = { ...deeper(st.spec, false, st.gpu && precise()), roots: st.spec.roots || [] }
    const say = st.kind === 'newton' ? `g(z) = ${C.toTex(st.spec.tree)}` : `z \\mapsto ${C.toTex(st.spec.tree)}${st.kind === 'z0' ? `, c = ${C.fmtComplex(st.spec.c[0], st.spec.c[1], 4)}` : ''}`
    const how = way(S)
    // (with the arms only the card can draw it)
    const deep = how === 'deep' || (how && armsOf(spec) && look !== 'lattice') ? gpuJob(withArms(spec), S, S, how) : null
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
    if (st.points.length && st.view.r >= 1e-5) {
      // the starting points go with it, as large as on the page
      const v = place.abs(st.view)
      const s = S / (2 * v.r)
      const X = (x) => (x - v.cx + v.r) * s
      const Y = (y) => (v.cy + v.r - y) * s
      const col = dark ? NIGHT : PAPER
      drawPaths(ctx, { X, Y, k: 2, W: S, H: S, col })
      st.points.forEach((p) => P.drawStart(ctx, X(place.x(p.x)), Y(place.y(p.y)), { k: 2, colour: P.colourOf(p.c, dark), dark }))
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
      log.start(`${hand()?.name || 'no card'}${st.gpu && st.power ? ', full power' : ''}\nscreen ${innerWidth} × ${innerHeight}, ${devicePixelRatio} pixels a point\n${st.kind}, ${C.toText(st.spec.tree)}, ${st.spec.max} steps`)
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
      const at = st.points[st.sel] || st.probe || { x: st.view.cx, y: st.view.cy }
      const p = { x: place.x(at.x), y: place.y(at.y) }
      place.reset()
      st.c = C.fmtComplex(p.x, p.y, 4).replace(/\s/g, ' ')
      st.kind = 'z0'
      st.tpl = 'own'
      st.view = { cx: 0, cy: 0, r: 1.6 }
      st.home = { cx: 0, cy: 0, r: 1.6 }
      forgetPoints()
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
    // a tablet that is turned: as much of the picture as before, in both directions
    const A = layer.clientWidth / layer.clientHeight
    if (Math.min(1, A) !== Math.min(1, st.A)) st.view = { ...st.view, r: Math.max(lowest(), (st.view.r * Math.min(1, st.A)) / Math.min(1, A)) }
    if (panelAt) putPanel(panelAt.x, panelAt.y)
    paintMap()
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
    if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('.viz-menu')) setFull(false)
  }
  let release = () => {}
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
      // (fingers: an X of its own, away from the buttons for the picture)
      if (touchFirst()) {
        layer.classList.add('by-hand')
        layer.innerHTML = '<button type="button" class="it-x" aria-label="Leave full screen"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>'
        layer.firstChild.addEventListener('click', () => setFull(false))
      }
      left = document.createComment('')
      host.replaceWith(left)
      layer.prepend(host)
      document.body.append(layer)
      sized.observe(layer)
      document.addEventListener('keydown', leave)
      release = holdFull(layer, { native: true, close: () => setFull(false) })
      // a tall window: the view is as wide as it was
      const A = layer.clientWidth / layer.clientHeight
      if (A < 1) st.view = { ...st.view, r: st.view.r / A }
      st.A = A
      if (layer.clientWidth < 760 && !side.classList.contains('folded')) bar.querySelector('.it-fold').click()
      host.querySelector('.viz-over').focus({ preventScroll: true })
    } else {
      if (st.A < 1) st.view = { ...st.view, r: Math.max(lowest(), st.view.r * st.A) }
      sized.disconnect()
      document.removeEventListener('keydown', leave)
      release()
      left.replaceWith(host)
      layer.remove()
      layer = left = null
      side.removeAttribute('style')
      panelAt = null
    }
    paintGpu()
    document.dispatchEvent(new Event('dq-window')) // the mark of Desq AI makes room (public/tutor.js)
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

  const mapEl = host.querySelector('.it-map')
  if (mapEl)
    cmap = createCMap({
      el: mapEl,
      inks,
      colours,
      hand: procCard,
      saved: saved.map || {},
      onTry: tryC,
      onKeep: (src) => {
        picking.want = null
        numBox.set(src) // reads it and rebuilds
      },
      onKeepState: keep,
    })
  const exactEl = host.querySelector('.it-exact')
  if (exactEl)
    exact = createExact({
      el: exactEl,
      id: id('exact'),
      formulaSrc,
      toast,
      // the heart is there only in the picture of z² + c from 0
      heart: () => st.spec?.kind === 'c' && plainSquare(st.spec.tree) && !st.spec.z0[0] && !st.spec.z0[1],
      far: () => st.home.r / lowest(),
      gpu: () => st.gpu,
      go: (at, times) => goTo(at, times, false),
      home: () => st.home.r,
      middle: () => ({ at: place.long(st.view.cx, st.view.cy), times: st.home.r / st.view.r }),
      onMode: () => {
        world.rest(hand())
        world.forget()
        gp.steps = 0
        paintBack()
        rebuild()
        readout()
      },
      onMarks: () => st.shown && overlay(),
    })
  paintForm()
  paintPoints()
  paintLine()
  paintGpu()
  paintLog()
  numBox.set(st.kind === 'c' ? st.z0 : st.c)
  stepBox.set(st.step)
  if (!st.spec) setTemplate(I.TEMPLATES[0].id)

  return {
    show() {
      st.shown = true
      st.snap = null
      paintMap()
      draw()
      readout()
    },
    hide() {
      setFull(false)
      st.shown = false
      cmap?.hide()
      picking.want = null
      clearTimeout(picking.rest)
      st.job++
      world.rest(hand())
      zoomer.stop()
    },
    redraw() {
      st.snap = null
      if (layer) layer.dataset.look = left.parentElement?.closest('[data-look]')?.dataset.look || ''
      paintPoints()
      if (st.shown) {
        paintMap()
        draw()
      }
    },
    map: () => cmap?.view(),
    state: () => ({ tpl: st.tpl, kind: st.kind, step: st.step, c: st.c, z0: st.z0, max: st.max, view: place.abs(st.view), probe: st.probe && { x: place.x(st.probe.x), y: place.y(st.probe.y) }, roots: st.spec?.roots?.length || 0 }),
    picture,
    setTemplate,
  }
}
