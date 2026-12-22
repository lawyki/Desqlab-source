// The Series tab of the visualizers: the partial sums of a power series next to the function it sums, both as phase
// portraits, with the circle of convergence drawn in dots. A slider (or Play) adds terms one at a time, so the
// student watches the sums close in on the function inside the circle and fall apart outside it.
//
// createSeries({ host, formulaSrc, toast, colours }) -> { show(), hide(), redraw(), state(), picture(look) }

import * as C from './cplx.js'
import * as R from './series.js'
import { copyPicture, savePicture, fitCanvas, tag, phaseRows, PAPER } from './vizui.js'
import { mathHtml, mathText, richTag, setRich, setMath } from './texmath.js'
import { dressSlider } from './slider.js'
import { NIGHT, pickMenu, SAVE_LOOKS } from './looks.js'

const KEY = 'desq-viz-series'
const N_MAX = 40
const HOME = { x: 0.6, y: 0.5 }
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const rgba = (hex, a) => {
  const h = hex.replace('#', '')
  const n = parseInt(h.slice(0, 6), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`
}

export function createSeries({ host, toast, colours }) {
  const saved = (() => {
    try {
      return JSON.parse(localStorage.getItem(KEY) || '{}')
    } catch (e) {
      return {}
    }
  })()
  const st = {
    tpl: R.TEMPLATES.find((t) => t.id === saved.tpl) || R.TEMPLATES[0],
    n: clamp(Math.round(+saved.n || 6), 0, N_MAX),
    probe: { ...HOME },
    reading: false,
    shown: false,
    raf: 0,
    play: 0,
    luts: {},
    sumFn: null,
  }
  const keep = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ tpl: st.tpl.id, n: st.n }))
    } catch (e) {}
  }
  host.innerHTML = `<div class="viz-phead">
      <div class="viz-intro"><p class="eyebrow">Power series</p><h2 data-r="title"></h2><p data-r="note"></p></div>
      <div class="it-tpls" role="group" aria-label="Series">${R.TEMPLATES.map((t) => `<button type="button" class="viz-chip" data-tpl="${t.id}">${richTag(t.name)}</button>`).join('')}</div>
    </div>
    <div class="sr-pair">
      <div class="viz-plane sr-plane"><canvas class="sr-s" tabindex="0" role="img"></canvas><span class="viz-ptag" data-r="stag" aria-hidden="true"></span></div>
      <div class="viz-plane sr-plane"><canvas class="sr-f" role="img"></canvas><span class="viz-ptag" data-r="ftag" aria-hidden="true"></span>
        <dl class="viz-pread" id="sr-read">
          <div><dt>${mathHtml('z =')}</dt><dd data-r="z"></dd></div>
          <div><dt>${mathHtml('S_n(z) =')}</dt><dd data-r="s"></dd></div>
          <div><dt>${mathHtml('f(z) =')}</dt><dd data-r="f"></dd></div>
          <div><dt class="plain">apart by</dt><dd data-r="d"></dd></div>
        </dl>
      </div>
    </div>
    <div class="viz-pbar">
      <label class="viz-bend sr-n"><span>Terms</span><input type="range" min="0" max="${N_MAX}" step="1" aria-label="How many terms" /><output data-r="n"></output></label>
      <button type="button" class="btn small" data-a="play" aria-pressed="false">Play</button>
      <p class="viz-hint" data-r="terms"></p>
      <div class="viz-btns"><button type="button" class="btn primary" data-a="copy">Copy picture</button><button type="button" class="btn" data-a="save">Save as PNG</button></div>
    </div>`
  const q = (name) => host.querySelector(`[data-r="${name}"]`)
  const cs = host.querySelector('.sr-s')
  const cf = host.querySelector('.sr-f')
  const slider = dressSlider(host.querySelector('.sr-n input'))
  const lut = (dark) => (st.luts[dark] ||= C.phaseLut(dark))

  function paintTpl() {
    host.querySelectorAll('[data-tpl]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tpl === st.tpl.id)))
    setRich(q('title'), st.tpl.name)
    setRich(q('note'), st.tpl.note)
    q('terms').innerHTML = `${mathHtml(st.tpl.terms)} · ${richTag(Number.isFinite(st.tpl.R) ? `The dotted circle: $|z| = ${C.fmtNum(st.tpl.R, 2)}$.` : 'It converges everywhere.')}`
    st.sumFn = C.compile(C.parse(st.tpl.sum))
    setMath(q('ftag'), `f(z) = ${C.toTex(C.parse(st.tpl.sum))}`)
  }
  function paintN() {
    slider.value = String(st.n)
    setMath(q('n'), String(st.n))
    setMath(q('stag'), `S_n(z), n = ${st.n}`)
  }
  const view = () => ({ cx: 0, cy: 0, r: st.tpl.r })

  // one phase portrait in a W × W box at (ox, oy): of the partial sum (which: 's') or of f (which: 'f')
  function portrait(ctx, W, k, col, which, { ox = 0, oy = 0 } = {}) {
    const v = view()
    const night = col.dark
    let img
    if (which === 's') {
      const re = new Float64Array(W * W)
      const im = new Float64Array(W * W)
      R.partialRows(R.coefs(st.tpl, st.n), v, W, 0, W, re, im)
      img = new ImageData(W, W)
      C.shadeGrid(re, im, W, W, img.data, lut(night), { k, night })
    } else img = phaseRows(st.sumFn, v, W, 0, W, lut(night), { k, night }, {})
    ctx.putImageData(img, ox, oy)
    // the axes, and the circle of convergence as a chain of dots
    const s = W / (2 * v.r)
    ctx.save()
    ctx.strokeStyle = night ? 'rgba(255, 255, 255, 0.3)' : 'rgba(13, 23, 33, 0.28)'
    ctx.lineWidth = 1 * k
    ctx.beginPath()
    ctx.moveTo(ox, oy + W / 2)
    ctx.lineTo(ox + W, oy + W / 2)
    ctx.moveTo(ox + W / 2, oy)
    ctx.lineTo(ox + W / 2, oy + W)
    ctx.stroke()
    if (Number.isFinite(st.tpl.R)) {
      const rad = st.tpl.R * s
      const m = Math.round((2 * Math.PI * rad) / (6 * k))
      ctx.fillStyle = night ? '#ffffff' : '#0d1721'
      ctx.beginPath()
      for (let j = 0; j < m; j++) {
        const t = (j * 2 * Math.PI) / m
        const x = ox + W / 2 + rad * Math.cos(t)
        const y = oy + W / 2 - rad * Math.sin(t)
        ctx.moveTo(x + 1.8 * k, y)
        ctx.arc(x, y, 1.8 * k, 0, 2 * Math.PI)
      }
      ctx.fill()
    }
    ctx.restore()
    return s
  }
  function probeMark(ctx, W, k, col) {
    const v = view()
    const s = W / (2 * v.r)
    const x = W / 2 + st.probe.x * s
    const y = W / 2 - st.probe.y * s
    ctx.save()
    ctx.lineWidth = 2 * k
    ctx.strokeStyle = col.dark ? '#ffffff' : '#0d1721'
    ctx.beginPath()
    ctx.arc(x, y, 6 * k, 0, 2 * Math.PI)
    ctx.stroke()
    ctx.restore()
  }
  const pics = { s: null, f: null }
  function draw({ only = null } = {}) {
    if (!st.shown) return
    const col = colours()
    for (const [which, cv] of [['s', cs], ['f', cf]]) {
      if (only && only !== which && pics[which]) continue
      const fit = fitCanvas(cv, 0.7e6, 1)
      if (!fit) continue
      const W = Math.min(fit.w, fit.h)
      const off = document.createElement('canvas')
      off.width = off.height = W
      portrait(off.getContext('2d'), W, fit.k, col, which)
      pics[which] = { cv: off, fit }
    }
    over()
    host.dataset.srDrawn = String(+(host.dataset.srDrawn || 0) + 1)
  }
  // the pictures stay; only the point being read moves over them
  function over() {
    const col = colours()
    for (const [which, cv] of [['s', cs], ['f', cf]]) {
      const p = pics[which]
      if (!p) continue
      const ctx = cv.getContext('2d')
      ctx.clearRect(0, 0, cv.width, cv.height)
      const W = p.cv.width
      ctx.drawImage(p.cv, (cv.width - W) / 2, (cv.height - W) / 2)
      ctx.save()
      ctx.translate((cv.width - W) / 2, (cv.height - W) / 2)
      if (st.reading) probeMark(ctx, W, p.fit.k, col)
      ctx.restore()
    }
    readout()
  }
  function readout() {
    const { x, y } = st.probe
    const s = R.partialAt(R.coefs(st.tpl, st.n), x, y)
    const f = st.sumFn.at(x, y)
    const d = Math.hypot(s[0] - f[0], s[1] - f[1])
    const ok = (v) => Number.isFinite(v[0]) && Number.isFinite(v[1]) && Math.hypot(v[0], v[1]) < 1e6
    setMath(q('z'), C.fmtComplex(x, y, 2, { fixed: true }))
    setRich(q('s'), ok(s) ? `$${C.fmtComplex(s[0], s[1], 3)}$` : 'very large')
    setMath(q('f'), ok(f) ? C.fmtComplex(f[0], f[1], 3) : '∞')
    const far = Number.isFinite(d) && d < 1e6 ? C.fmtNum(d, 4) : 'very far'
    setRich(q('d'), far === 'very far' ? far : `$${far}$`)
    const inside = !Number.isFinite(st.tpl.R) || Math.hypot(x, y) < st.tpl.R
    cs.setAttribute('aria-label', `Phase portrait of the partial sum with ${st.n} terms of ${mathText(st.tpl.terms)}. ${inside ? 'The point is inside the circle of convergence' : 'The point is outside the circle of convergence'}; the sum and f are ${far} apart there.`)
    cf.setAttribute('aria-label', `Phase portrait of f(z) = ${C.toText(C.parse(st.tpl.sum))}.`)
    host.dataset.srApart = String(d)
  }
  const soon = (opts) => {
    if (st.raf) return
    st.raf = requestAnimationFrame(() => {
      st.raf = 0
      draw(opts)
    })
  }

  // ------------------------------------------------ input
  host.querySelector('.it-tpls').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tpl]')
    if (!b) return
    stop()
    st.tpl = R.TEMPLATES.find((t) => t.id === b.dataset.tpl) || R.TEMPLATES[0]
    keep()
    paintTpl()
    paintN()
    draw()
  })
  slider.addEventListener('input', () => {
    st.n = clamp(+slider.value, 0, N_MAX)
    paintN()
    keep()
    soon({ only: 's' })
  })
  const playBtn = host.querySelector('[data-a="play"]')
  function stop() {
    clearInterval(st.play)
    st.play = 0
    playBtn.setAttribute('aria-pressed', 'false')
    playBtn.textContent = 'Play'
  }
  // Play: from one term up to thirty, about six a second
  function play() {
    if (st.play) return stop()
    st.n = 0
    playBtn.setAttribute('aria-pressed', 'true')
    playBtn.textContent = 'Stop'
    const tick = () => {
      paintN()
      draw({ only: 's' })
      if (st.n >= 30) return stop()
      st.n++
    }
    tick()
    st.play = setInterval(tick, 170)
  }
  host.querySelector('.viz-pbar').addEventListener('click', (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a
    if (a === 'play') play()
    else if (a === 'copy') copyPicture(picture(), toast)
    else if (a === 'save') pickMenu(e.target.closest('[data-a]'), SAVE_LOOKS.slice(0, 2), (look) => savePicture(picture(look), `desq-series-${st.tpl.id}-${st.n}${look === 'paper' ? '' : '-' + look}.png`))
  })
  // the point and its numbers show while the pointer is over a picture, or the keys move the point
  const reading = (on) => {
    if (on === st.reading) return
    st.reading = on
    if (!on) st.probe = { ...HOME }
    host.classList.toggle('reading', on)
    if (!on) over()
  }
  for (const cv of [cs, cf]) {
    cv.addEventListener('pointerleave', (e) => e.pointerType !== 'touch' && reading(false))
    cv.addEventListener('blur', () => reading(false))
    cv.addEventListener('pointermove', (e) => {
      const b = cv.getBoundingClientRect()
      const side = Math.min(b.width, b.height)
      const u = (e.clientX - b.left - (b.width - side) / 2) / side
      const w = (e.clientY - b.top - (b.height - side) / 2) / side
      if (u < 0 || u > 1 || w < 0 || w > 1) return
      reading(true)
      st.probe = { x: (u - 0.5) * 2 * st.tpl.r, y: -(w - 0.5) * 2 * st.tpl.r }
      over()
    })
  }
  cs.addEventListener('keydown', (e) => {
    const d = st.tpl.r / 40
    const m = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] }[e.key]
    if (!m) return
    e.preventDefault()
    reading(true)
    st.probe = { x: clamp(st.probe.x + m[0], -st.tpl.r, st.tpl.r), y: clamp(st.probe.y + m[1], -st.tpl.r, st.tpl.r) }
    over()
  })

  // both pictures side by side, with what each one is
  function picture(look = 'paper') {
    const col = look === 'night' ? NIGHT : PAPER
    const W = 900
    const gap = 24
    const cv = document.createElement('canvas')
    cv.width = 2 * W + gap
    cv.height = W
    const ctx = cv.getContext('2d')
    ctx.fillStyle = col.bg
    ctx.fillRect(0, 0, cv.width, W)
    portrait(ctx, W, 1.5, col, 's')
    portrait(ctx, W, 1.5, col, 'f', { ox: W + gap })
    tag(ctx, `S_n(z) = ${st.tpl.terms}, n = ${st.n}`, 18, 18, 1.5, col)
    tag(ctx, `f(z) = ${C.toTex(C.parse(st.tpl.sum))}`, W + gap + 18, 18, 1.5, col)
    return cv
  }

  paintTpl()
  paintN()
  return {
    show() {
      st.shown = true
      draw()
    },
    hide() {
      st.shown = false
      stop()
    },
    redraw: () => draw(),
    state: () => ({ tpl: st.tpl.id, n: st.n, probe: { ...st.probe } }),
    picture,
  }
}
