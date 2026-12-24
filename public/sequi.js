// The Sequences tab of the visualizers: a rule x ↦ f(x, r) on the real line, seen two ways. The cobweb follows one
// orbit from x₀ between the graph of f and the line y = x; the bifurcation picture shows, for every r at once,
// where the orbits settle. Templates and a guided rule as in Iterations; the math is in sequence.js.
//
// createSequences({ host, formulaSrc, toast, colours }) -> { show(), hide(), redraw(), state(), picture(look) }

import * as C from './cplx.js'
import * as S from './sequence.js'
import { formulaBox, tickTex, copyPicture, savePicture, fitCanvas, tag, PAPER } from './vizui.js'
import { mathHtml, richTag, richText, setRich, setMath, drawMath, texReady, numTex } from './texmath.js'
import { dressSlider } from './slider.js'
import { NIGHT, pickMenu, SAVE_LOOKS } from './looks.js'

const KEY = 'desq-viz-seq'
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const rgba = (hex, a) => {
  const h = hex.replace('#', '')
  const n = parseInt(h.length === 3 ? h.replace(/./g, '$&$&') : h.slice(0, 6), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`
}
const NAMES = { z: 'x', c: 'r' }
const fmt = (v, p = 4) => (Number.isFinite(v) ? C.fmtNum(v, p) : '—')
const STEPS = 48

export function createSequences({ host, formulaSrc, toast, colours }) {
  const saved = (() => {
    try {
      return JSON.parse(localStorage.getItem(KEY) || '{}')
    } catch (e) {
      return {}
    }
  })()
  const first = S.TEMPLATES.find((t) => t.id === saved.tpl) || S.TEMPLATES[0]
  const st = {
    tpl: saved.tpl === 'own' ? 'own' : first.id,
    src: typeof saved.src === 'string' ? saved.src : first.src,
    r: Number.isFinite(saved.r) ? saved.r : first.r,
    x0: Number.isFinite(saved.x0) ? saved.x0 : first.x0,
    rr: Array.isArray(saved.rr) ? saved.rr : [...first.rr],
    xr: Array.isArray(saved.xr) ? saved.xr : [...first.xr],
    fn: null,
    tree: null,
    bif: null, // the bifurcation picture of the current rule, drawn once (an offscreen canvas)
    grow: 1, // how much of the cobweb is drawn (it grows in after a new rule)
    raf: 0,
    shown: false,
  }
  const keep = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ tpl: st.tpl, src: st.src, r: st.r, x0: st.x0, rr: st.rr, xr: st.xr }))
    } catch (e) {}
  }
  host.innerHTML = `<div class="sq-left">
    <div class="viz-fig sq-fig">
      <canvas class="viz-base sq-web" tabindex="0" role="img" aria-describedby="sq-read"></canvas>
      <span class="sq-tag" aria-hidden="true">cobweb</span>
    </div>
    <figure class="sq-bif">
      <canvas tabindex="0" role="img" aria-label="Bifurcation picture: for every r, where the sequence settles. Click to pick r; arrow keys move it."></canvas>
      ${richTag('Every $r$ at once: where the sequence settles. Click to pick $r$.', 'figcaption')}
    </figure>
    </div>
    <div class="viz-side sq-side">
      <div class="viz-intro"><p class="eyebrow">Sequences on the real line</p><h2 data-r="title"></h2><p data-r="note"></p></div>
      <div class="it-tpls" role="group" aria-label="Templates">${S.TEMPLATES.map((t) => `<button type="button" class="viz-chip" data-tpl="${t.id}">${esc(t.name)}</button>`).join('')}<button type="button" class="viz-chip it-own" data-tpl="own">Your own rule</button></div>
      <div data-slot="rule"></div>
      <label class="it-depth sq-slide">${richTag('$r$, the number in the rule', 'span', 'class="it-q"')}<input type="range" data-s="r" step="any" aria-label="r" /><output data-r="r"></output></label>
      <label class="it-depth sq-slide">${richTag('$x_0$, where the sequence starts', 'span', 'class="it-q"')}<input type="range" data-s="x0" step="any" aria-label="x₀, the start" /><output data-r="x0"></output></label>
      <dl class="viz-read" id="sq-read">
        <dt>${mathHtml('x_1, x_2, x_3')}</dt><dd data-r="first"></dd>
        <dt class="plain">in the end</dt><dd data-r="fate"></dd>
      </dl>
      <div class="viz-actions">
        <div class="viz-btns"><button type="button" class="btn primary" data-a="copy">Copy picture</button><button type="button" class="btn" data-a="save">Save as PNG</button></div>
      </div>
    </div>`
  const q = (name) => host.querySelector(`[data-r="${name}"]`)
  const web = host.querySelector('.sq-web')
  const bifC = host.querySelector('.sq-bif canvas')
  const rIn = dressSlider(host.querySelector('[data-s="r"]'))
  const xIn = dressSlider(host.querySelector('[data-s="x0"]'))

  // ------------------------------------------------ the rule
  const box = formulaBox({
    id: 'viz-sq-rule',
    formulaSrc,
    prefix: 'x \\mapsto',
    label: 'The rule: x becomes',
    read: (src) => S.readMap(src).tree,
    names: NAMES,
    keys: [
      ['e^{x}', 'e^{}', 3],
      ['\\pi', '\\pi ', 4],
      ['\\sin', '\\sin ', 5],
      ['\\cos', '\\cos ', 5],
    ],
    hint: 'Write it with $x$ (the term now) and $r$ (a number you can slide). Each step puts the result back in as $x$.',
    onChange: (fn, tree, src) => {
      st.fn = fn
      st.tree = tree
      st.src = src
      if (!applying && st.tpl !== 'own' && src !== S.TEMPLATES.find((t) => t.id === st.tpl)?.src) {
        st.tpl = 'own'
        paintTpl()
      }
      st.bif = null
      keep()
      growIn()
    },
  })
  host.querySelector('[data-slot="rule"]').replaceWith(box.el)

  let applying = false
  function paintTpl() {
    host.querySelectorAll('[data-tpl]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tpl === st.tpl)))
    const t = S.TEMPLATES.find((x) => x.id === st.tpl)
    q('title').textContent = t ? t.name : 'Your own rule'
    setRich(q('note'), t ? t.note : 'Any rule in $x$ and $r$. The ranges of $r$ and $x$ stay those of the last template; the picture shows where they lead.')
  }
  function sliders() {
    rIn.min = String(st.rr[0])
    rIn.max = String(st.rr[1])
    rIn.value = String(st.r)
    xIn.min = String(st.xr[0])
    xIn.max = String(st.xr[1])
    xIn.value = String(st.x0)
    setMath(q('r'), C.fmtNum(st.r, 3, { fixed: true }))
    setMath(q('x0'), C.fmtNum(st.x0, 2, { fixed: true }))
  }
  function setTemplate(id) {
    const t = S.TEMPLATES.find((x) => x.id === id)
    if (!t) {
      st.tpl = 'own'
      paintTpl()
      box.focus?.()
      return
    }
    st.tpl = id
    st.r = t.r
    st.x0 = t.x0
    st.rr = [...t.rr]
    st.xr = [...t.xr]
    paintTpl()
    sliders()
    applying = true
    box.set(t.src)
    applying = false
  }
  host.querySelector('.it-tpls').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tpl]')
    if (b) setTemplate(b.dataset.tpl)
  })
  rIn.addEventListener('input', () => {
    st.r = clamp(+rIn.value, st.rr[0], st.rr[1])
    setMath(q('r'), C.fmtNum(st.r, 3, { fixed: true }))
    keep()
    soon()
  })
  xIn.addEventListener('input', () => {
    st.x0 = clamp(+xIn.value, st.xr[0], st.xr[1])
    setMath(q('x0'), C.fmtNum(st.x0, 2, { fixed: true }))
    keep()
    soon()
  })

  // ------------------------------------------------ drawing
  // a new rule: the cobweb grows in, step by step, over 700 ms
  function growIn() {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduce || !st.shown) {
      st.grow = 1
      return soon()
    }
    const t0 = performance.now()
    const tick = () => {
      st.grow = clamp((performance.now() - t0) / 700, 0, 1)
      draw()
      if (st.grow < 1 && st.shown) requestAnimationFrame(tick)
    }
    tick()
  }
  function soon() {
    if (st.raf) return
    st.raf = requestAnimationFrame(() => {
      st.raf = 0
      draw()
    })
  }
  // the cobweb in a W × H box at (ox, 0); k: pixels per CSS pixel
  function cobweb(ctx, W, H, k, col, { ox = 0, grow = 1 } = {}) {
    const [a, b] = st.xr
    const pad = 28 * k
    const side = Math.min(W, H) - 2 * pad
    const x0p = ox + (W - side) / 2
    const y0p = (H - side) / 2
    const X = (x) => x0p + ((x - a) / (b - a)) * side
    const Y = (y) => y0p + side - ((y - a) / (b - a)) * side
    ctx.save()
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    // the frame of the square, its marks, and y = x
    // (quarters where the plain step would be a fifth: ½ and ¾ read as fractions)
    const plain = C.tickStep((b - a) / 2)
    const step = Math.abs(plain - 0.2) < 1e-9 ? 0.25 : plain
    const mark = (v) => (step === 0.25 ? numTex(v) : tickTex(v, step))
    ctx.strokeStyle = rgba(col.ink, 0.16)
    ctx.lineWidth = 1 * k
    ctx.beginPath()
    ctx.moveTo(x0p, y0p)
    ctx.lineTo(x0p, y0p + side)
    ctx.lineTo(x0p + side, y0p + side)
    ctx.stroke()
    ctx.fillStyle = col.muted
    for (let m = Math.ceil(a / step); m <= Math.floor(b / step); m++) {
      const v = m * step
      drawMath(ctx, mark(v), X(v), y0p + side + 6 * k, { size: 13 * k, align: 'center', base: 'top' })
    }
    for (let m = Math.ceil(a / step); m <= Math.floor(b / step); m++) {
      const v = m * step
      drawMath(ctx, mark(v), x0p - 6 * k, Y(v), { size: 13 * k, align: 'right', base: 'middle' })
    }
    ctx.beginPath()
    ctx.rect(x0p, y0p, side, side)
    ctx.clip()
    ctx.strokeStyle = rgba(col.ink, 0.3)
    ctx.setLineDash([2 * k, 4 * k])
    ctx.beginPath()
    ctx.moveTo(X(a), Y(a))
    ctx.lineTo(X(b), Y(b))
    ctx.stroke()
    ctx.setLineDash([])
    if (!st.fn) return ctx.restore()
    // the graph of f
    ctx.strokeStyle = col.first
    ctx.lineWidth = 2.2 * k
    ctx.beginPath()
    let pen = false
    const N = Math.round(side / k)
    for (let i = 0; i <= N; i++) {
      const x = a + ((b - a) * i) / N
      const y = S.step(st.fn, x, st.r)
      if (!Number.isFinite(y) || Math.abs(y - (a + b) / 2) > 4 * (b - a)) {
        pen = false
        continue
      }
      if (pen) ctx.lineTo(X(x), Y(y))
      else ctx.moveTo(X(x), Y(y))
      pen = true
    }
    ctx.stroke()
    // the cobweb: up to the graph, across to the line, again, as a chain of dots (the brand's unit)
    const orb = S.orbit(st.fn, st.x0, st.r, STEPS)
    const corners = [[st.x0, a]]
    for (let j = 0; j + 1 < orb.length; j++) {
      corners.push([orb[j], orb[j + 1]])
      corners.push([orb[j + 1], orb[j + 1]])
    }
    const shown = Math.max(2, Math.round(corners.length * grow))
    const gap = 5 * k
    ctx.fillStyle = col.second
    let carry = 0
    const lo = Math.min(X(a), Y(b))
    const hi = Math.max(X(b), Y(a))
    for (let j = 1; j < shown; j++) {
      const [ax, ay] = corners[j - 1]
      const [bx, by] = corners[j]
      if (![ax, ay, bx, by].every(Number.isFinite)) break
      // the steps go up and across, so clamping to the frame clips them (an orbit that runs off would
      // otherwise ask for millions of dots)
      const cx = (v) => Math.min(Math.max(v, lo - 4 * k), hi + 4 * k)
      const px = cx(X(ax)), py = cx(Y(ay)), qx = cx(X(bx)), qy = cx(Y(by))
      const len = Math.hypot(qx - px, qy - py)
      // the old steps fade a little so the newest one reads
      const age = (shown - j) / shown
      ctx.globalAlpha = 0.45 + 0.55 * (1 - age)
      ctx.beginPath()
      for (let d = carry; d <= len; d += gap) {
        const t = len ? d / len : 0
        ctx.moveTo(px + t * (qx - px) + 1.5 * k, py + t * (qy - py))
        ctx.arc(px + t * (qx - px), py + t * (qy - py), 1.5 * k, 0, 2 * Math.PI)
      }
      ctx.fill()
      carry = len ? ((carry - len) % gap + gap) % gap : carry
    }
    ctx.globalAlpha = 1
    // where it starts, and the last terms on the line y = x
    const last = corners.slice(0, shown).filter((c, i) => i % 2 === 0 && i > 0).slice(-4)
    for (const [x, y] of last) {
      if (!Number.isFinite(x)) continue
      ctx.beginPath()
      ctx.arc(X(x), Y(y), 3.6 * k, 0, 2 * Math.PI)
      ctx.fill()
    }
    ctx.restore()
    ctx.save()
    ctx.strokeStyle = col.ink
    ctx.lineWidth = 2 * k
    ctx.fillStyle = col.panel
    ctx.beginPath()
    ctx.arc(X(st.x0), Y(a), 5 * k, 0, 2 * Math.PI)
    ctx.fill()
    ctx.stroke()
    ctx.restore()
    return { X, Y, side, x0p, y0p }
  }
  // the bifurcation picture of the rule, drawn once per rule and ranges; then only the mark of r moves
  function bifPicture(W, H, col) {
    const hits = S.bifurcation(st.fn, { rr: st.rr, xr: st.xr }, W, H)
    let top = 0
    for (let i = 0; i < hits.length; i++) if (hits[i] > top) top = hits[i]
    const cv = document.createElement('canvas')
    cv.width = W
    cv.height = H
    const img = new ImageData(W, H)
    const ink = col.dark ? [242, 195, 94] : [12, 43, 79]
    const hot = col.dark ? [255, 244, 214] : [2, 93, 161]
    const norm = Math.max(4, (300 * 4) / H)
    for (let j = 0, p = 0; j < W * H; j++, p += 4) {
      const a = Math.min(1, Math.sqrt(hits[j] / norm))
      const h = Math.min(1, hits[j] / (300 * 0.5))
      for (let c = 0; c < 3; c++) img.data[p + c] = ink[c] + (hot[c] - ink[c]) * h
      img.data[p + 3] = Math.round(255 * a)
    }
    cv.getContext('2d').putImageData(img, 0, 0)
    return cv
  }
  function bifDraw(ctx, W, H, k, col, { ox = 0, oy = 0 } = {}) {
    if (!st.fn) return
    const key = `${W}x${H}:${col.dark}`
    if (!st.bif || st.bif.key !== key) st.bif = { key, cv: bifPicture(W, H, col) }
    ctx.drawImage(st.bif.cv, ox, oy)
    const x = ox + ((st.r - st.rr[0]) / (st.rr[1] - st.rr[0])) * W
    ctx.save()
    ctx.strokeStyle = col.second
    ctx.lineWidth = 1.5 * k
    ctx.setLineDash([2 * k, 3 * k])
    ctx.beginPath()
    ctx.moveTo(x, oy)
    ctx.lineTo(x, oy + H)
    ctx.stroke()
    ctx.restore()
  }
  function draw() {
    if (!st.shown) return
    const col = colours()
    const f = fitCanvas(web, 1.6e6, 1)
    if (f) {
      const ctx = web.getContext('2d')
      ctx.clearRect(0, 0, f.w, f.h)
      cobweb(ctx, f.w, f.h, f.k, col, { grow: st.grow })
    }
    const g = fitCanvas(bifC, 1.2e6, 1)
    if (g && st.fn) {
      const ctx = bifC.getContext('2d')
      ctx.clearRect(0, 0, g.w, g.h)
      bifDraw(ctx, g.w, g.h, g.k, col)
    }
    readout()
    host.dataset.sqDrawn = String(+(host.dataset.sqDrawn || 0) + 1)
  }
  function readout() {
    if (!st.fn) return
    const o = S.orbit(st.fn, st.x0, st.r, 3)
    setMath(q('first'), o.slice(1).map((v) => fmt(v, 3)).join('; '))
    const s = S.settle(st.fn, st.x0, st.r)
    setRich(q('fate'), s.kind === 'fixed' ? `settles on $x = ${fmt(s.value)}$` : s.kind === 'cycle' ? `a cycle of $${s.period}$: $${s.points.slice(0, 6).map((v) => fmt(v, 3)).join('; ')}${s.period > 6 ? ' …' : ''}$` : s.kind === 'chaos' ? 'no cycle: chaos' : 'leaves for good')
    host.dataset.sqFate = s.kind === 'cycle' || s.kind === 'fixed' ? String(s.period) : s.kind
    web.setAttribute('aria-label', `Cobweb of x ↦ ${C.named(NAMES, () => C.toText(st.tree))} with r = ${C.fmtNum(st.r, 3)} from x₀ = ${C.fmtNum(st.x0, 2)}: ${richText(q('fate').dataset.rich)}.`)
  }

  // ------------------------------------------------ pointer: the start on the cobweb, r on the bifurcation picture
  const drag = (el, fn) => {
    el.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return
      el.setPointerCapture?.(e.pointerId)
      fn(e)
      const move = (ev) => fn(ev)
      const up = () => {
        el.removeEventListener('pointermove', move)
        el.removeEventListener('pointerup', up)
        el.removeEventListener('pointercancel', up)
        keep()
      }
      el.addEventListener('pointermove', move)
      el.addEventListener('pointerup', up)
      el.addEventListener('pointercancel', up)
    })
  }
  drag(web, (e) => {
    const b = web.getBoundingClientRect()
    const pad = 28
    const side = Math.min(b.width, b.height) - 2 * pad
    const u = (e.clientX - b.left - (b.width - side) / 2) / side
    st.x0 = clamp(st.xr[0] + u * (st.xr[1] - st.xr[0]), st.xr[0], st.xr[1])
    sliders()
    soon()
  })
  drag(bifC, (e) => {
    const b = bifC.getBoundingClientRect()
    st.r = clamp(st.rr[0] + ((e.clientX - b.left) / b.width) * (st.rr[1] - st.rr[0]), st.rr[0], st.rr[1])
    sliders()
    soon()
  })
  const nudge = (el, which) =>
    el.addEventListener('keydown', (e) => {
      const d = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: -1, ArrowUp: 1 }[e.key]
      if (!d) return
      e.preventDefault()
      const range = which === 'r' ? st.rr : st.xr
      const v = clamp(st[which] + (d * (range[1] - range[0])) / (e.shiftKey ? 20 : 200), range[0], range[1])
      st[which] = v
      sliders()
      keep()
      soon()
    })
  nudge(web, 'x0')
  nudge(bifC, 'r')

  // ------------------------------------------------ handing it over: the cobweb and the bifurcation picture
  function picture(look = 'paper') {
    const col = look === 'night' ? NIGHT : PAPER
    const k = 2
    const H = 900
    const W = 900 + 24 + 1100
    const cv = document.createElement('canvas')
    cv.width = W
    cv.height = H
    const ctx = cv.getContext('2d')
    ctx.fillStyle = col.panel
    ctx.fillRect(0, 0, W, H)
    cobweb(ctx, 900, H, k, col)
    ctx.fillStyle = col.bg
    ctx.fillRect(900, 0, 24, H)
    const had = st.bif
    st.bif = null
    bifDraw(ctx, 1100 - 48, H - 140, k, col, { ox: 924 + 24, oy: 96 })
    st.bif = had
    tag(ctx, `x \\mapsto ${C.named(NAMES, () => C.toTex(st.tree))}, r = ${C.fmtNum(st.r, 3)}`, 24, 24, k, col)
    tag(ctx, `${C.fmtNum(st.rr[0], 2)} ≤ r ≤ ${C.fmtNum(st.rr[1], 2)}`, 924 + 24, 24, k, col)
    return cv
  }
  host.querySelector('.viz-btns').addEventListener('click', (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a
    if (!a || !st.fn) return
    const name = (look) => `desq-sequence-${st.tpl}${look === 'paper' ? '' : '-' + look}.png`
    if (a === 'copy') copyPicture(picture(), toast)
    else pickMenu(e.target.closest('[data-a]'), SAVE_LOOKS.slice(0, 2), (look) => savePicture(picture(look), name(look)))
  })

  paintTpl()
  sliders()
  applying = true
  box.set(st.src)
  applying = false
  if (!st.fn) setTemplate(S.TEMPLATES[0].id)
  texReady(draw)

  return {
    setTemplate,
    show() {
      st.shown = true
      st.bif = null
      draw()
    },
    hide() {
      st.shown = false
    },
    redraw() {
      st.bif = null
      draw()
    },
    state: () => ({ tpl: st.tpl, src: st.src, r: st.r, x0: st.x0, rr: [...st.rr], xr: [...st.xr] }),
    picture,
    setTemplate,
  }
}
