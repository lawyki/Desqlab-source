// The map a Julia set's c is picked on (Iterations, beside the form): the plain plane, or the fractal that belongs to
// the rule laid over it (z² + c: the Mandelbrot set; another rule: what happens to I.critical for each c).
//
// Moving over it tries a c, leaving brings back the kept one, a click keeps one; a finger's tap or drag picks. It is
// drawn by the processor (proccard.js), so the graphics card has the big picture for itself.
//
// createCMap({ el, inks(dark), colours(), hand(), saved, onTry([re, im] | null), onKeep(text), onKeepState() }) fills el
// and returns { set(spec), draw(), hide(), state() }.

import * as C from './cplx.js'
import * as I from './iterate.js'
import { touchFirst } from './fullview.js'
import { attachPlane, fitCanvas, glider, tickTex, tickTexI } from './vizui.js'
import { setMath, setRich, richTag, drawMath } from './texmath.js'
import { createWorld } from './world.js'

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const LOW = 1e-12
const homeOf = (step) => {
  const t = I.TEMPLATES.find((x) => x.kind === 'c' && x.step === step)
  return t ? { ...t.view, r: t.view.r * 0.95 } : { cx: 0, cy: 0, r: 2.5 }
}

export function createCMap({ el, inks, colours, hand, saved = {}, onTry, onKeep, onKeepState }) {
  const st = { on: Boolean(saved.on), rule: '', spec: null, home: homeOf('z^2 + c'), view: null, c: [0, 0], at: null, shown: false, A: 1.4, job: 0 }
  st.view = { ...st.home }
  el.innerHTML = `<div class="it-map-head"><p class="it-q">${richTag('Pick $c$ on a map')}</p><button type="button" class="viz-chip" data-m="set" aria-pressed="false"></button></div>
    <div class="it-map-fig">
      <canvas class="it-map-base" aria-hidden="true"></canvas>
      <canvas class="it-map-over" tabindex="0" role="application"></canvas>
      <button type="button" class="it-map-home" data-m="home" hidden>Reset</button>
    </div>
    <p class="it-map-say"><output></output><span>${richTag(touchFirst() ? 'Slide a finger over the map to try a $c$, lift it to keep it. Two fingers zoom.' : 'Move over the map to try a $c$, click to keep it.')}</span></p>`
  const base = el.querySelector('.it-map-base')
  const over = el.querySelector('.it-map-over')
  const say = el.querySelector('output')
  const toggle = el.querySelector('[data-m="set"]')
  const reset = el.querySelector('[data-m="home"]')
  over.setAttribute('aria-label', 'The map of c. Arrow keys move c, plus and minus zoom, 0 resets the map.')

  // as many decimals as the map can tell apart
  const places = () => clamp(2 + Math.ceil(-Math.log10(st.view.r / 1.5) + 0.2), 3, 14)
  const round = (p) => [+p[0].toFixed(places()), +p[1].toFixed(places())]
  const under = (p) => round([st.view.cx + (p.x - 0.5) * 2 * st.view.r * st.A, st.view.cy - (p.y - 0.5) * 2 * st.view.r])
  const words = (c) => C.fmtComplex(c[0], c[1], places())

  // ------------------------------------------------ the fractal over the plane
  let floor = 0
  let busyUntil = 0
  const spec = () => ({ ...st.spec, max: Math.min(3000, Math.round(st.spec.max * (1 + 0.3 * Math.max(0, Math.log2(st.home.r / st.view.r))))) })
  const topOf = () => Math.log1p(Math.max(1, spec().max - floor))
  let solid = false
  const world = createWorld({
    card: hand,
    size: () => {
      if (!st.shown || !st.on || !st.spec) return null
      const f = fit()
      return f && { W: f.w, H: f.h }
    },
    way: () => hand()?.way() || null,
    view: () => st.view,
    driven: () => zoomer.busy(),
    moving: () => zoomer.busy() || performance.now() < busyUntil,
    spec,
    solid: () => solid,
    rule: () => st.rule,
    palette: () => st.rule,
    weight: () => 1,
    careful: () => 1,
    job: (s, view) => ({ spec: s, view }),
    look: (vals) => {
      let lo = Infinity
      for (const v of vals) if (v >= 0 && v < lo) lo = v
      floor = Number.isFinite(lo) ? Math.max(0, lo - 0.5) : 0
    },
    shade: () => ({ ...inks(colours().dark), floor, top: topOf(), newton: false, still: true }),
    painted: (canvas, W, H) => base.getContext('2d').drawImage(canvas, 0, 0, W, H),
    sharp: () => {
      el.dataset.mapSharp = String(st.job)
    },
  })
  const fit = () => {
    const f = fitCanvas(base, 9e5)
    if (f) st.A = f.w / f.h
    return f
  }

  // ------------------------------------------------ the plane, and c on it
  function overlay() {
    const f = fitCanvas(over)
    if (!f) return
    const { w: W, h: H, k } = f
    const v = st.view
    const s = H / (2 * v.r)
    const wide = v.r * st.A
    const X = (x) => (x - v.cx + wide) * s
    const Y = (y) => (v.cy + v.r - y) * s
    const col = colours()
    const ink = (a) => (col.dark ? `rgba(255, 255, 255, ${a})` : `rgba(13, 23, 33, ${a})`)
    const ctx = over.getContext('2d')
    ctx.clearRect(0, 0, W, H)
    const step = C.tickStep(v.r * 1.3)
    const xs = []
    const ys = []
    for (let n = Math.ceil((v.cx - wide) / step); n <= Math.floor((v.cx + wide) / step); n++) xs.push(n)
    for (let n = Math.ceil((v.cy - v.r) / step); n <= Math.floor((v.cy + v.r) / step); n++) ys.push(n)
    ctx.lineWidth = k
    if (!st.on) {
      ctx.strokeStyle = ink(0.09)
      ctx.beginPath()
      for (const n of xs) ctx.moveTo(X(n * step), 0), ctx.lineTo(X(n * step), H)
      for (const n of ys) ctx.moveTo(0, Y(n * step)), ctx.lineTo(W, Y(n * step))
      ctx.stroke()
    }
    const ax = clamp(X(0), 0, W)
    const ay = clamp(Y(0), 0, H)
    ctx.strokeStyle = ink(0.32)
    ctx.beginPath()
    ctx.moveTo(0, ay)
    ctx.lineTo(W, ay)
    ctx.moveTo(ax, 0)
    ctx.lineTo(ax, H)
    ctx.stroke()
    ctx.fillStyle = ink(0.7)
    const lab = (t, x, y, align) => drawMath(ctx, t, x, y, { size: 11.5 * k, align, base: 'top' })
    // (numbers over the black of the set could not be read: only the plain plane has them)
    if (!st.on) {
      const low = Math.min(ay + 4 * k, H - 16 * k)
      const left = Math.min(ax + 5 * k, W - 26 * k)
      for (const n of xs) if (n && X(n * step) > 14 * k && X(n * step) < W - 14 * k) lab(tickTex(n * step, step), X(n * step), low, 'center')
      for (const n of ys) if (n && Y(n * step) > 10 * k && Y(n * step) < H - 14 * k) lab(tickTexI(n * step, step), left, Y(n * step) - 6 * k, 'left')
    }
    // the c that is kept, and the one being tried
    const dot = (c, r, trying) => {
      ctx.beginPath()
      ctx.arc(X(c[0]), Y(c[1]), r * k, 0, 7)
      if (trying) {
        ctx.lineWidth = 3.4 * k
        ctx.strokeStyle = '#0d1721'
        ctx.stroke()
        ctx.lineWidth = 1.7 * k
        ctx.strokeStyle = '#ffffff'
        ctx.stroke()
        return
      }
      ctx.fillStyle = col.dark ? '#f2c35e' : '#c58a00'
      ctx.fill()
      ctx.lineWidth = 1.6 * k
      ctx.strokeStyle = '#ffffff'
      ctx.stroke()
    }
    dot(st.c, 4.5, false)
    if (st.at) dot(st.at, 7, true)
    setMath(say, `c = ${words(st.at || st.c)}`)
    reset.hidden = Math.abs(v.r / st.home.r - 1) < 0.01 && Math.hypot(v.cx - st.home.cx, v.cy - st.home.cy) < 0.01 * v.r
  }

  // without threads: a coarse picture at once, row by row on the page's own
  function plain(f) {
    const w = Math.round(f.w / (zoomer.busy() || performance.now() < busyUntil ? 5 : 2))
    const h = Math.round((w * f.h) / f.w)
    const vals = new Float32Array(w * h)
    const s = { ...spec(), max: Math.min(300, spec().max) }
    I.escapeRows(s, { ...st.view, r: (st.view.r * w) / h }, w, (w - h) / 2, h, vals)
    let lo = Infinity
    for (const v of vals) if (v >= 0 && v < lo) lo = v
    const from = Number.isFinite(lo) ? Math.max(0, lo - 0.5) : 0
    const { ramp, inside, dark } = inks(colours().dark)
    const top = Math.log1p(Math.max(1, s.max - from))
    const img = new ImageData(w, h)
    for (let i = 0, p = 0; i < vals.length; i++, p += 4) {
      const o = Math.round(clamp((Math.log1p(Math.max(0, vals[i] - from)) / top) * (dark ? 1.08 : 1), 0, 1) * 1023) * 3
      for (let q = 0; q < 3; q++) img.data[p + q] = vals[i] < 0 ? inside[q] : ramp[o + q]
      img.data[p + 3] = 255
    }
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    c.getContext('2d').putImageData(img, 0, 0)
    base.getContext('2d').drawImage(c, 0, 0, f.w, f.h)
    el.dataset.mapSharp = String(st.job)
  }
  function draw() {
    if (!st.shown) return
    const f = fit()
    if (!f) return
    el.dataset.mapJob = String(++st.job)
    if (!st.on) {
      const ctx = base.getContext('2d')
      const dark = colours().dark
      ctx.fillStyle = dark ? '#05080d' : '#f6f8fb'
      ctx.fillRect(0, 0, f.w, f.h)
      el.dataset.mapSharp = String(st.job)
    } else if (st.spec) {
      if (!hand()) plain(f)
      else if (zoomer.busy()) world.step()
      else world.wake()
    }
    overlay()
  }

  // ------------------------------------------------ the pointer
  const zoomer = glider({ get: () => st.view, set: (v) => (st.view = v), frame: draw, settle: draw, lo: LOW, hi: 20 })
  let soon = 0
  const attempt = (c) => {
    st.at = c
    onTry(c)
    soon ||= requestAnimationFrame(() => {
      soon = 0
      overlay()
    })
  }
  const take = (c) => {
    st.at = null
    st.c = c
    onKeep(words(c))
    overlay()
  }
  let rest = 0
  let typed = 0
  // one finger tries c and keeps it when it lifts; two move and zoom the map
  const tryIt = {
    move: (p) => attempt(under(p)),
    up: (p) => take(under(p)),
    cancel() {
      if (!st.at) return
      st.at = null
      onTry(null)
      overlay()
    },
  }
  attachPlane(over, {
    grab: (p) => (p.touch ? tryIt : null),
    carry: (step) => zoomer.carry(step, st.A),
    reading: (on) => {
      if (on || !st.at) return
      // (arrow keys: the last one is kept)
      if (typed) return take(st.at)
      st.at = null
      onTry(null)
      overlay()
    },
    hover: (p) => attempt(under(p)),
    click: (p) => take(under(p)),
    pan: (dx, dy) => {
      zoomer.stop()
      st.view = { ...st.view, cx: st.view.cx - dx * 2 * st.view.r * st.A, cy: st.view.cy + dy * 2 * st.view.r }
      busyUntil = performance.now() + 130
      draw()
      clearTimeout(rest)
      rest = setTimeout(draw, 140)
    },
    zoom: (factor, at) => zoomer.zoom(factor, at, st.A),
    key: (key, shift) => {
      const d = st.view.r / (shift ? 8 : 60)
      const move = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] }[key]
      if (move) {
        const from = st.at || st.c
        attempt(round([from[0] + move[0], from[1] + move[1]]))
        clearTimeout(typed)
        typed = setTimeout(() => {
          typed = 0
          if (st.at) take(st.at)
        }, 350)
        return true
      }
      if (key === '+' || key === '=') return zoomer.zoom(1 / 1.6, null, st.A), true
      if (key === '-' || key === '−') return zoomer.zoom(1.6, null, st.A), true
      if (key === '0') return zoomer.to(st.home), true
      return false
    },
  })
  el.addEventListener('click', (e) => {
    const m = e.target.closest('[data-m]')?.dataset.m
    if (m === 'home') zoomer.to(st.home)
    if (m === 'set') {
      st.on = !st.on
      paintToggle()
      onKeepState()
      if (!st.on) world.rest(hand())
      draw()
    }
  })
  function paintToggle() {
    toggle.setAttribute('aria-pressed', String(st.on))
    toggle.textContent = C.toText(st.spec?.tree || { t: 'z' }) === 'z² + c' ? 'Mandelbrot set' : 'Fractal of this rule'
  }

  return {
    // the rule and c of the big picture
    set(big, step) {
      const rule = JSON.stringify([big.tree, big.max])
      // (a c that is being tried stays: only the size or the look of the page changed)
      if (st.c[0] !== big.c[0] || st.c[1] !== big.c[1] || rule !== st.rule) st.at = null
      st.c = [...big.c]
      if (rule !== st.rule) {
        const other = JSON.stringify(st.spec?.tree) !== JSON.stringify(big.tree)
        st.rule = rule
        st.spec = { kind: 'c', fn: big.fn, tree: big.tree, degree: big.degree, c: [0, 0], z0: other ? I.critical(big.fn) : st.spec.z0, max: big.max, roots: [] }
        solid = I.solid(st.spec)
        if (other) {
          zoomer.stop()
          st.home = homeOf(step)
          st.view = { ...st.home }
        }
        paintToggle()
        return draw()
      }
      if (st.shown) overlay()
    },
    draw() {
      st.shown = true
      draw()
    },
    hide() {
      if (!st.shown) return
      st.shown = false
      st.at = null
      zoomer.stop()
      world.rest(hand())
    },
    state: () => ({ on: st.on }),
    view: () => ({ ...st.view, A: st.A }),
  }
}
