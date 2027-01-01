// Lens, the small visualizer that floats over a task or lobby: Phase, Map or Iterate. It remembers its place, width and
// look; "Open in Visualizers" takes the formula to the full page.
// createLens({ formulaSrc, toast, openFull(tab, src) }) -> { open(mode?, src?), close(), toggle(mode?), isOpen() }

import * as C from './cplx.js'
import { formulaBox, glider, spotOf, drawSnap, takeSnap, attachPlane, fitCanvas, phaseRows, phaseOverlay, drawPlane, screenColours, goHome } from './vizui.js'
import { gridDots, imageView } from './planes.js'
import { createIterations } from './iterui.js'
import { getLook, setLook, onLook, fadeIn } from './looks.js'
import { mathHtml } from './texmath.js'

const KEY = 'desq-lens'
const MODES = ['phase', 'map', 'iter']
const NAMES = { phase: 'Phase', map: 'Map', iter: 'Iterate' }
const W_MIN = 320
const W_MAX = 640
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))

// the lobbies where Lens is offered, and the look it opens with there
export const LENS_LOBBIES = { 'complex-analysis': 'phase', 'algebra-3': 'iter', 'sequences-finance': 'iter', 'real-analysis': 'iter' }
// a task that speaks of complex numbers or iterations gets the Lens button too
const COMPLEX = /complex|kompleksi|imaginary|imaginaari|\\overline\{z\}|\bz\s*=\s*x\s*\+\s*(?:i\s*y|yi)\b|\barg\s*\(?z|\bRe\s*\(?z|\bIm\s*\(?z|residue|residy|holomorph|analytic function|conformal|möbius|mobius/i
const ITERATE = /iterat|fractal|fraktaal|mandelbrot|julia set|newton'?s method|newtonin menetelm|fixed point|kiintopiste|kiintopiste|recurs|rekurs|palautuskaava/i
export function lensFor({ lobby = null, text = '' } = {}) {
  if (lobby && LENS_LOBBIES[lobby]) return LENS_LOBBIES[lobby]
  if (COMPLEX.test(text)) return 'phase'
  if (ITERATE.test(text)) return 'iter'
  return null
}

// the mark: a round lens over the brand's dot lattice, the dots under it grown (one colour, the accent)
export const LENS_MARK = (() => {
  let dots = ''
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 5; j++) {
      const x = 2 + i * 4
      const y = 2 + j * 4
      const d = Math.hypot(x - 10, y - 10) / 7.2
      const r = d < 1 ? 0.75 + 1.05 * (1 - 0.6 * d * d) : 0.62
      dots += `<circle cx="${x}" cy="${y}" r="${r.toFixed(2)}"${d < 1 ? '' : ' opacity="0.4"'}/>`
    }
  return `<svg class="lens-mark" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">${dots}</svg>`
})()

const SUN = '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="3"/><path d="M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M3.4 12.6l1.1-1.1M11.5 4.5l1.1-1.1"/></svg>'
const MOON = '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M13 9.6A5.5 5.5 0 0 1 6.4 3a5.5 5.5 0 1 0 6.6 6.6Z"/></svg>'
const PHASE_EX = ['z^2 - 1', '1/z', '(z - 1)/(z + 1)', 'e^z', 'sin z']
const PHASE_HOME = { x: 0.6, y: 0.8 }
const MAP_HOME = { x: 1, y: 0.6 }
const MAP_EX = ['z^2', '1/z', 'e^z', 'z + 1/z']

export function createLens({ formulaSrc, toast, openFull }) {
  const saved = (() => {
    try {
      return JSON.parse(localStorage.getItem(KEY) || '{}')
    } catch (e) {
      return {}
    }
  })()
  const st = {
    mode: MODES.includes(saved.mode) ? saved.mode : 'phase',
    w: clamp(+saved.w || 380, W_MIN, W_MAX),
    x: Number.isFinite(saved.x) ? saved.x : null,
    y: Number.isFinite(saved.y) ? saved.y : null,
    phase: typeof saved.phase === 'string' ? saved.phase : 'z^2 - 1',
    map: typeof saved.map === 'string' ? saved.map : 'z^2',
    open: false,
  }
  const keep = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ mode: st.mode, w: st.w, x: st.x, y: st.y, phase: st.phase, map: st.map }))
    } catch (e) {}
  }
  let el = null
  let col = null
  const colours = () => (col ||= screenColours(el || document.body))
  function looked() {
    if (!el) return
    el.dataset.look = getLook()
    const b = el.querySelector('[data-la="look"]')
    const night = getLook() === 'night'
    b.setAttribute('aria-label', night ? 'Night look: switch to Paper' : 'Paper look: switch to Night')
    b.title = night ? 'Paper' : 'Night'
    b.innerHTML = night ? SUN : MOON
    col = null
  }

  // ------------------------------------------------ the panel
  function build() {
    el = document.createElement('aside')
    el.className = 'lens hidden'
    el.id = 'lens'
    el.setAttribute('role', 'dialog')
    el.setAttribute('aria-label', 'Lens, a small visualizer')
    el.innerHTML = `<header class="lens-head">
        <span class="lens-brand">${LENS_MARK}<b>Lens</b></span>
        <div class="seg lens-modes" role="tablist" aria-label="What Lens shows">${MODES.map((m) => `<button type="button" role="tab" data-lmode="${m}">${NAMES[m]}</button>`).join('')}</div>
        <button type="button" class="ibtn lens-look" data-la="look"></button>
        <button type="button" class="ibtn lens-full" data-la="full" title="Open in Visualizers" aria-label="Open in Visualizers"><svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M9.5 2.5h4v4M13.5 2.5 8.5 7.5M7 3.5H3.5v9h9V9"/></svg></button>
        <button type="button" class="ibtn" data-la="close" title="Close (Esc)" aria-label="Close Lens"><svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8"/></svg></button>
      </header>
      <section class="lens-body" data-lbody="phase" role="tabpanel">
        <div data-slot="phase-f"></div>
        <div class="lens-fig"><canvas class="lens-base" aria-hidden="true"></canvas><canvas class="lens-over" tabindex="0" role="application" aria-label="Phase portrait. Arrow keys move the point, plus and minus zoom, 0 resets."></canvas></div>
        <p class="lens-read" data-lr="phase" aria-live="polite"></p>
      </section>
      <section class="lens-body" data-lbody="map" role="tabpanel" hidden>
        <div data-slot="map-f"></div>
        <div class="lens-pair"><div class="lens-plane"><canvas class="lens-z" tabindex="0" role="application" aria-label="The z-plane: move the point"></canvas><span class="lens-ptag">${mathHtml('z')}</span></div><div class="lens-plane"><canvas class="lens-w" role="img" aria-label="The w-plane"></canvas><span class="lens-ptag">${mathHtml('w = f(z)')}</span></div></div>
        <p class="lens-read" data-lr="map" aria-live="polite"></p>
      </section>
      <section class="lens-body lens-it" data-lbody="iter" role="tabpanel" hidden></section>
      <span class="lens-grip" aria-hidden="true" title="Drag to make Lens wider"></span>`
    document.body.append(el)
    bindChrome()
    buildPhase()
    buildMap()
    new ResizeObserver(() => {
      if (!st.open) return
      clearTimeout(sizeT)
      sizeT = setTimeout(redraw, 40)
    }).observe(el)
    looked()
    const themed = new MutationObserver(() => {
      looked()
      if (st.open) redraw()
    })
    onLook(() => {
      looked()
      if (st.open) redraw()
    })
    themed.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    themed.observe(document.body, { attributes: true, attributeFilter: ['data-space'] })
  }
  let sizeT = 0

  // moved by the top bar, wider by the corner; it always stays on the screen
  function place() {
    const vw = window.innerWidth
    const vh = window.innerHeight
    const w = Math.min(st.w, vw - 16)
    el.style.width = `${w}px`
    const h = el.offsetHeight || 480
    const x = st.x == null ? vw - w - 24 : st.x
    const y = st.y == null ? Math.max(64, vh - h - 24) : st.y
    el.style.left = `${clamp(x, 8, Math.max(8, vw - w - 8))}px`
    el.style.top = `${clamp(y, 8, Math.max(8, vh - Math.min(h, vh - 16) - 8))}px`
  }
  function bindChrome() {
    const head = el.querySelector('.lens-head')
    let drag = null
    head.addEventListener('pointerdown', (e) => {
      if (e.button > 0 || e.target.closest('button')) return
      const b = el.getBoundingClientRect()
      drag = { dx: e.clientX - b.left, dy: e.clientY - b.top, id: e.pointerId }
      head.setPointerCapture(e.pointerId)
      el.classList.add('moving')
    })
    head.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return
      st.x = e.clientX - drag.dx
      st.y = e.clientY - drag.dy
      place()
    })
    const end = (e) => {
      if (!drag || e.pointerId !== drag.id) return
      drag = null
      el.classList.remove('moving')
      const b = el.getBoundingClientRect()
      st.x = b.left
      st.y = b.top
      keep()
    }
    head.addEventListener('pointerup', end)
    head.addEventListener('pointercancel', end)
    const grip = el.querySelector('.lens-grip')
    let rs = null
    grip.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return
      e.preventDefault()
      rs = { x: e.clientX, w: el.getBoundingClientRect().width, id: e.pointerId }
      grip.setPointerCapture(e.pointerId)
      el.classList.add('moving')
    })
    grip.addEventListener('pointermove', (e) => {
      if (!rs || e.pointerId !== rs.id) return
      st.w = clamp(rs.w + e.clientX - rs.x, W_MIN, W_MAX)
      place()
    })
    const rsEnd = (e) => {
      if (!rs || e.pointerId !== rs.id) return
      rs = null
      el.classList.remove('moving')
      keep()
    }
    grip.addEventListener('pointerup', rsEnd)
    grip.addEventListener('pointercancel', rsEnd)
    window.addEventListener('resize', () => st.open && place())
    el.querySelector('.lens-modes').addEventListener('click', (e) => {
      const b = e.target.closest('[data-lmode]')
      if (b) setMode(b.dataset.lmode)
    })
    el.querySelector('.lens-modes').addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      e.preventDefault()
      const m = MODES[(MODES.indexOf(st.mode) + (e.key === 'ArrowRight' ? 1 : MODES.length - 1)) % MODES.length]
      setMode(m)
      el.querySelector(`[data-lmode="${m}"]`).focus()
    })
    el.addEventListener('click', (e) => {
      const a = e.target.closest('[data-la]')?.dataset.la
      if (a === 'close') close()
      else if (a === 'look') {
        setLook(getLook() === 'night' ? 'paper' : 'night')
      }
      else if (a === 'full') {
        const src = st.mode === 'phase' ? st.phase : st.mode === 'map' ? st.map : null
        close()
        openFull?.(st.mode === 'map' ? 'planes' : st.mode, src)
      }
    })
    el.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      e.preventDefault()
      close()
    })
  }

  // ------------------------------------------------ Phase
  const ph = { fn: null, tree: null, view: { cx: 0, cy: 0, r: 2.4 }, probe: { ...PHASE_HOME }, zp: null, snap: null, job: 0, buf: {}, low: document.createElement('canvas'), luts: {} }
  let phaseBox = null
  const lut = () => (ph.luts[colours().dark] ||= C.phaseLut(colours().dark))
  function buildPhase() {
    ph.base = el.querySelector('.lens-base')
    ph.over = el.querySelector('.lens-over')
    phaseBox = formulaBox({
      id: 'lens-f-phase',
      formulaSrc,
      examples: PHASE_EX.map((src) => ({ src })),
      onChange: (fn, tree, src) => {
        ph.fn = fn
        ph.tree = tree
        st.phase = src
        ph.zp = null
        ph.snap = null
        keep()
        phaseDraw()
      },
    })
    el.querySelector('[data-slot="phase-f"]').replaceWith(phaseBox.el)
    const zoom = glider({
      get: () => ph.view,
      set: (v) => {
        ph.view = v
        ph.zp = null
      },
      frame: () => phaseQuick(),
      settle: () => phaseDraw(),
    })
    ph.zoom = zoom
    let rest = 0
    attachPlane(ph.over, {
      reading: (on) => {
        ph.reading = on
        if (!on) ph.probe = { ...PHASE_HOME }
        el.querySelector('[data-lbody="phase"]').classList.toggle('reading', on)
        phaseOver()
      },
      hover: (p) => {
        ph.probe = { x: ph.view.cx + (p.x - 0.5) * 2 * ph.view.r, y: ph.view.cy - (p.y - 0.5) * 2 * ph.view.r }
        phaseOver()
        phaseRead()
      },
      pan: (dx, dy) => {
        zoom.stop()
        ph.view = { ...ph.view, cx: ph.view.cx - dx * 2 * ph.view.r, cy: ph.view.cy + dy * 2 * ph.view.r }
        ph.zp = null
        phaseQuick()
        clearTimeout(rest)
        rest = setTimeout(phaseDraw, 120)
      },
      zoom: (f, at) => zoom.zoom(f, at),
      carry: (step) => zoom.carry(step),
      spot: () => spotOf(ph.probe, ph.view),
      dbl: (p, shift) => zoom.zoom(shift ? 2 : 0.5, p),
      key: (key, shift) => {
        const d = ph.view.r / (shift ? 8 : 40)
        const move = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] }[key]
        if (move) {
          ph.probe = { x: ph.probe.x + move[0], y: ph.probe.y + move[1] }
          phaseOver()
          phaseRead()
          return true
        }
        if (key === '+' || key === '=') return zoom.zoom(1 / 1.5), true
        if (key === '-' || key === '−') return zoom.zoom(1.5), true
        if (key === '0') return zoom.to({ cx: 0, cy: 0, r: 2.4 }), true
        return false
      },
    })
  }
  function phaseBackdrop(ctx, W) {
    const w = Math.max(40, Math.round(W / 5))
    ph.low.width = ph.low.height = w
    const night = colours().dark
    ph.low.getContext('2d').putImageData(phaseRows(ph.fn, ph.view, w, 0, w, lut(), { bands: true, lines: night, night, k: w / W }, ph.buf), 0, 0)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(ph.low, 0, 0, W, W)
    drawSnap(ctx, ph.snap, ph.view, W)
  }
  function phaseQuick() {
    if (!st.open || st.mode !== 'phase' || !ph.fn) return
    const f = fitCanvas(ph.base, 1.2e6, 2)
    if (!f) return
    ph.job++
    phaseBackdrop(ph.base.getContext('2d'), f.w)
    phaseOver()
  }
  function phaseDraw() {
    if (!st.open || st.mode !== 'phase' || !ph.fn) return
    const f = fitCanvas(ph.base, 1.2e6, 2)
    if (!f) return
    const job = ++ph.job
    const W = f.w
    const ctx = ph.base.getContext('2d')
    phaseBackdrop(ctx, W)
    phaseOver()
    const view = { ...ph.view }
    const k = f.k
    let row = 0
    const rows = Math.max(8, Math.round(50000 / W))
    const night = colours().dark
    const next = document.createElement('canvas')
    next.width = next.height = W
    const nctx = next.getContext('2d')
    const slice = () => {
      if (job !== ph.job) return
      const t0 = performance.now()
      while (row < W && performance.now() - t0 < 10) {
        const m = Math.min(rows, W - row)
        nctx.putImageData(phaseRows(ph.fn, view, W, row, m, lut(), { bands: true, lines: true, k, night }, ph.buf), 0, row)
        row += m
      }
      if (row < W) requestAnimationFrame(slice)
      else
        fadeIn(ctx, next, W, W, () => {
          ph.snap = takeSnap(ph.base, view, ph.snap)
          el.dataset.lensSharp = String(job)
          ph.zp = C.findZerosPoles(ph.fn, ph.view, { grid: 18 })
          phaseOver()
        }, () => job === ph.job)
    }
    slice()
    phaseRead()
  }
  function phaseOver() {
    const f = fitCanvas(ph.over)
    if (!f) return
    phaseOverlay(ph.over.getContext('2d'), f.w, f.k, ph.view, colours(), { zp: ph.zp, probe: ph.reading ? ph.probe : null })
  }
  function phaseRead() {
    if (!ph.fn) return
    const w = ph.fn.at(ph.probe.x, ph.probe.y)
    const mod = Math.hypot(w[0], w[1])
    const ok = Number.isFinite(mod) && mod < 1e6
    el.querySelector('[data-lr="phase"]').innerHTML = `${mathHtml(`z = ${C.fmtComplex(ph.probe.x, ph.probe.y, 2, { fixed: true })}`)}<span class="lens-sep"></span>${mathHtml(`f(z) = ${ok ? C.fmtComplex(w[0], w[1], 2) : '∞'}`)}`
  }

  // ------------------------------------------------ Map (two planes, small)
  // (wu: how the right plane was moved and zoomed by hand, in half-heights of its own view)
  const MAP_VIEW = () => ({ zv: { cx: 0, cy: 0, r: 2.2 }, wu: { cx: 0, cy: 0, r: 1 } })
  const mp = { fn: null, tree: null, ...MAP_VIEW(), probe: { ...MAP_HOME }, dots: null, img: null, raf: 0, remap: true }
  let mapBox = null
  function buildMap() {
    mp.cz = el.querySelector('.lens-z')
    mp.cw = el.querySelector('.lens-w')
    mapBox = formulaBox({
      id: 'lens-f-map',
      formulaSrc,
      examples: MAP_EX.map((src) => ({ src })),
      onChange: (fn, tree, src, extra) => {
        mp.fn = fn
        mp.tree = tree
        if (extra?.example) Object.assign(mp, MAP_VIEW())
        st.map = src
        keep()
        mapSoon(true)
      },
    })
    el.querySelector('[data-slot="map-f"]').replaceWith(mapBox.el)
    const zg = glider({ get: () => mp.zv, set: (v) => (mp.zv = v), frame: () => mapSoon(true), settle: () => mapSoon(true), lo: 1e-4, hi: 1e4 })
    const wg = glider({ get: () => mp.wu, set: (v) => (mp.wu = v), frame: () => mapSoon(), settle: () => mapSoon(), lo: 1e-4, hi: 1e6 })
    const sees = (p) => Math.abs(p.x - mp.zv.cx) < 0.9 * mp.zv.r * (mp.aspect || 1) && Math.abs(p.y - mp.zv.cy) < 0.9 * mp.zv.r
    const point = (p) => ({ x: mp.zv.cx + (p.x - 0.5) * 2 * mp.zv.r * (p.w / p.h), y: mp.zv.cy - (p.y - 0.5) * 2 * mp.zv.r })
    attachPlane(mp.cz, {
      reading: (on) => {
        el.querySelector('[data-lbody="map"]').classList.toggle('reading', on)
        if (on) return mp.home?.()
        mp.home = goHome(() => mp.probe, (p) => (mp.probe = p), sees(MAP_HOME) ? MAP_HOME : { x: mp.zv.cx, y: mp.zv.cy }, () => mapSoon())
      },
      hover: (p) => {
        mp.probe = point(p)
        mapSoon()
      },
      pan: (dx, dy, p) => {
        zg.stop()
        mp.zv = { ...mp.zv, cx: mp.zv.cx - dx * 2 * mp.zv.r * (p.w / p.h), cy: mp.zv.cy + dy * 2 * mp.zv.r }
        if (!p.touch) mp.probe = point(p)
        else if (!sees(mp.probe)) mp.probe = { x: mp.zv.cx, y: mp.zv.cy }
        mapSoon(true)
      },
      zoom: (f, at) => zg.zoom(f, at, mp.aspect || 1),
      carry: (step) => {
        zg.carry(step, mp.aspect || 1)
        if (!sees(mp.probe)) mp.probe = { x: mp.zv.cx, y: mp.zv.cy }
      },
      spot: () => spotOf(mp.probe, mp.zv, mp.aspect || 1),
      key: (key, shift) => {
        const d = mp.zv.r / (shift ? 8 : 40)
        const move = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] }[key]
        if (move) {
          mp.probe = { x: mp.probe.x + move[0], y: mp.probe.y + move[1] }
          mapSoon()
          return true
        }
        if (key === '0') {
          zg.stop()
          wg.stop()
          Object.assign(mp, MAP_VIEW())
          mapSoon(true)
          return true
        }
        return false
      },
    })
    attachPlane(mp.cw, {
      pan: (dx, dy, p) => {
        wg.stop()
        mp.wu = { ...mp.wu, cx: mp.wu.cx - dx * 2 * mp.wu.r * (p.w / p.h), cy: mp.wu.cy + dy * 2 * mp.wu.r }
        mapSoon()
      },
      zoom: (f, at) => wg.zoom(f, at, mp.aspect || 1),
      carry: (step) => wg.carry(step, mp.aspect || 1),
    })
  }
  function mapSoon(remap = false) {
    if (remap) mp.remap = true
    if (mp.raf) return
    mp.raf = requestAnimationFrame(() => {
      mp.raf = 0
      mapDraw()
    })
  }
  function mapDraw() {
    if (!st.open || st.mode !== 'map' || !mp.fn) return
    const fz = fitCanvas(mp.cz)
    const fw = fitCanvas(mp.cw)
    if (!fz || !fw) return
    if (mp.remap || !mp.dots || mp.aspect !== fz.w / fz.h) {
      mp.aspect = fz.w / fz.h
      mp.dots = gridDots(mp.zv, mp.aspect)
      const d = mp.dots
      mp.img = { re: new Float64Array(d.n), im: new Float64Array(d.n) }
      mp.fn.many(d.x, d.y, d.n, mp.img.re, mp.img.im)
      mp.auto = imageView(mp.fn, mp.zv, mp.aspect, 2.2, 4.2)
      mp.remap = false
    }
    const d = mp.dots
    const n = 73
    const c = { x: new Float64Array(n), y: new Float64Array(n), fx: new Float64Array(n), fy: new Float64Array(n), n }
    const rad = 0.13 * mp.zv.r
    for (let j = 0; j < n; j++) {
      c.x[j] = mp.probe.x + rad * Math.cos((j * 2 * Math.PI) / (n - 1))
      c.y[j] = mp.probe.y + rad * Math.sin((j * 2 * Math.PI) / (n - 1))
    }
    mp.fn.many(c.x, c.y, n, c.fx, c.fy)
    const w = mp.fn.at(mp.probe.x, mp.probe.y)
    const cl = colours()
    drawPlane(mp.cz.getContext('2d'), fz.w, fz.h, fz.k, mp.zv, cl, { px: d.x, py: d.y, kind: d.kind, n: d.n, circle: { x: c.x, y: c.y, n }, centre: [mp.probe.x, mp.probe.y] })
    drawPlane(mp.cw.getContext('2d'), fw.w, fw.h, fw.k, { cx: mp.auto.cx + mp.auto.r * mp.wu.cx, cy: mp.auto.cy + mp.auto.r * mp.wu.cy, r: mp.auto.r * mp.wu.r }, cl, { px: mp.img.re, py: mp.img.im, kind: d.kind, n: d.n, circle: { x: c.fx, y: c.fy, n }, centre: w })
    const ok = Number.isFinite(w[0]) && Number.isFinite(w[1]) && Math.hypot(w[0], w[1]) < 1e6
    el.querySelector('[data-lr="map"]').innerHTML = `${mathHtml(`z = ${C.fmtComplex(mp.probe.x, mp.probe.y, 2, { fixed: true })}`)}<span class="lens-sep"></span>${mathHtml(`w = ${ok ? C.fmtComplex(w[0], w[1], 2) : '∞'}`)}`
  }

  // ------------------------------------------------ Iterate: the same as the page's, kept small
  let iter = null
  const iterNow = () => (iter ||= createIterations({ host: el.querySelector('[data-lbody="iter"]'), formulaSrc, toast, colours, compact: true }))

  // ------------------------------------------------ the whole
  function setMode(m) {
    st.mode = MODES.includes(m) ? m : 'phase'
    el.querySelectorAll('[data-lmode]').forEach((b) => {
      const on = b.dataset.lmode === st.mode
      b.setAttribute('aria-selected', String(on))
      b.tabIndex = on ? 0 : -1
    })
    el.querySelectorAll('[data-lbody]').forEach((s) => (s.hidden = s.dataset.lbody !== st.mode))
    el.dataset.mode = st.mode
    keep()
    if (st.mode === 'iter' && st.open) iterNow().show()
    else iter?.hide()
    redraw()
    place()
  }
  function redraw() {
    col = null
    if (!st.open) return
    if (st.mode === 'phase') {
      ph.snap = null
      phaseDraw()
    } else if (st.mode === 'map') mapSoon(true)
    else iterNow().redraw()
  }
  let back = null
  function open(mode = null, src = null) {
    if (!el) build()
    const wasOpen = st.open
    st.open = true
    if (!wasOpen) back = document.activeElement
    el.classList.remove('hidden')
    if (!ph.fn) phaseBox.set(st.phase)
    if (!ph.fn) phaseBox.set('z^2 - 1')
    if (!mp.fn) mapBox.set(st.map)
    if (!mp.fn) mapBox.set('z^2')
    if (src && (mode === 'phase' || mode === 'map')) (mode === 'phase' ? phaseBox : mapBox).set(src)
    setMode(mode || st.mode)
    place()
    document.dispatchEvent(new Event('dq-window')) // the mark of Desq AI makes room (public/tutor.js)
    if (!wasOpen) el.querySelector(`[data-lmode="${st.mode}"]`).focus({ preventScroll: true })
  }
  function close() {
    if (!el || !st.open) return
    st.open = false
    el.classList.add('hidden')
    document.dispatchEvent(new Event('dq-window'))
    ph.job++
    ph.zoom?.stop()
    iter?.hide()
    if (back && document.contains(back) && back !== document.body) back.focus?.({ preventScroll: true })
    back = null
  }
  return {
    open,
    close,
    toggle(mode = null) {
      if (st.open && (!mode || mode === st.mode)) close()
      else open(mode)
    },
    isOpen: () => st.open,
    mode: () => st.mode,
    el: () => el,
  }
}
