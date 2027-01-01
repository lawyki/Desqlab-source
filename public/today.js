// Today: the Visualizers window (a tile with a small live picture per visualizer, drawn once per theme) and the light that
// follows the pointer. A visualizer that is not in this build is marked off. src: what it opens with.

import * as S from './sequence.js'
import { LENS_MARK } from './lens.js'
import { richTag } from './texmath.js'

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

export const VIZ_TILES = [
  { tab: 'planes', title: 'Two planes', line: 'A grid carried from $z$ to $w$', f: 'z^2' },
  { tab: 'iter', title: 'Iterations and fractals', short: 'Fractals', line: '$z^2 + c$, again and again', f: 'z^2 + c' },
  { tab: 'seq', src: 'logistic', title: 'Logistic map', line: '$r x (1 - x)$, from order to chaos' },
]

// the visualizers this build has
export function vizTiles() {
  return VIZ_TILES.filter((t) => !t.off)
}

// the card: its tiles are buttons with data-viz-open (app.js opens the visualizer)
export function vizWindowHtml(tiles) {
  const cells = tiles
    .map(
      (t) => `<button type="button" class="vz-tile" data-viz-open="${esc(t.tab)}"${t.src ? ` data-viz-src="${esc(t.src)}"` : ''}><span class="vz-pic" data-pic="${esc(t.tab)}" aria-hidden="true"><canvas width="1" height="1"></canvas></span><span class="vz-t">${esc(t.short || t.title)}</span>${richTag(t.line, 'span', 'class="vz-l"')}</button>`,
    )
    .join('')
  return `<section class="quest vizwin a-none" aria-labelledby="vz-k"><span class="k" id="vz-k">Visualizers</span><div class="vz-row" style="--n: ${tiles.length}">${cells}</div><div class="vz-foot"><a class="go vz-all" href="#visualizers">All visualizers →</a><button type="button" class="vz-lens" data-lens-open="phase" title="Lens: a small visualizer that floats over the page">${LENS_MARK}Lens</button></div></section>`
}

// ---------------------------------------------------------------- the pictures
// A drawing is a generator: paintPictures takes it one yield further in each frame, so none holds the page's landing up.
const pics = new Map() // `${tab}|${dark}|${w}x${h}` -> ImageBitmap-able canvas
const begun = new Map() // the same keys: drawings on their way, which go on when Today is drawn again meanwhile
function theme(el) {
  const cs = getComputedStyle(el)
  const v = (n, f) => cs.getPropertyValue(n).trim() || f
  return { dark: document.documentElement.dataset.theme === 'dark', accent: v('--accent', '#025da1'), second: v('--viz-2', '#c58a00'), ink: v('--ink', '#0d1721'), panel: v('--panel', '#fff'), muted: v('--muted', '#56626e') }
}
const hexRgb = (hex, f) => {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex)
  return m ? [1, 2, 3].map((i) => parseInt(m[i], 16)) : f
}
// the bifurcation picture of the logistic map: one line that splits in two, four, eight and falls into chaos. Order is
// drawn in the accent, the dense edges of the chaos in amber, over a soft light of the same.
function* seqPic(w, h, col) {
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  const ctx = cv.getContext('2d')
  const T = S.TEMPLATES.find((t) => t.id === 'logistic')
  const k = 2 // drawn at twice the size and brought down: fine lines without steps
  const keep = 1600 // enough passes that the chaos reads as shades, not as noise
  const W = w * k
  const H = h * k
  const fn = S.readMap(T.src).fn
  const strips = []
  const wide = Math.ceil(W / 12)
  const r = (i) => 2.75 + (i * 1.25) / W
  for (let i = 0; i < W; i += wide) {
    const n = Math.min(wide, W - i)
    strips.push({ i, n, hits: S.bifurcation(fn, { rr: [r(i), r(i + n)], xr: [-0.04, 1.04] }, n, H, { warm: 400, keep }) })
    yield
  }
  const big = document.createElement('canvas')
  big.width = W
  big.height = H
  const img = new ImageData(W, H)
  const cool = hexRgb(col.accent, [2, 93, 161])
  const warm = hexRgb(col.second, [197, 138, 0])
  for (let i = 0; i < W; i++) {
    const strip = strips[Math.floor(i / wide)]
    const at = (j) => strip.hits[j * strip.n + i - strip.i]
    let rows = 0 // how many places this r is spread over: few in order, many in chaos
    for (let j = 0; j < H; j++) if (at(j)) rows++
    const chaos = Math.min(1, Math.max(0, (rows - 10) / 60))
    for (let j = 0; j < H; j++) {
      const n = at(j)
      if (!n) continue
      const p = (j * W + i) * 4
      const d = Math.min(1, n / (keep * 0.02))
      const t = chaos * d
      for (let c = 0; c < 3; c++) img.data[p + c] = cool[c] + (warm[c] - cool[c]) * t
      img.data[p + 3] = 255 * (1 - chaos + chaos * (0.08 + 0.92 * d))
    }
  }
  yield
  big.getContext('2d').putImageData(img, 0, 0)
  ctx.imageSmoothingQuality = 'high'
  ctx.globalAlpha = col.dark ? 0.7 : 0.45
  ctx.filter = `blur(${h / 28}px)`
  ctx.drawImage(big, 0, 0, w, h)
  ctx.filter = `blur(${h / 260}px)` // the single line of the order gets some weight
  ctx.globalAlpha = 1
  ctx.drawImage(big, 0, 0, w, h)
  ctx.filter = 'none'
  ctx.drawImage(big, 0, 0, w, h)
  return cv
}
// a dotted grid of the z-plane, carried by z² into the w-plane: Re-lines in the accent, Im-lines in amber
function* planesPic(w, h, col) {
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  const ctx = cv.getContext('2d')
  const k = h / 200
  const s = Math.min(h / 3.25, w / 1.7) // z² carries the square [-0.88, 0.88]² to re within ±0.78, im within ±1.55: it fits the height
  const ox = w / 2
  const oy = h / 2
  const put = (re, im) => [ox + re * s, oy - im * s]
  ctx.lineCap = 'round'
  for (const [kind, colour] of [['re', col.accent], ['im', col.second]]) {
    ctx.strokeStyle = colour
    ctx.globalAlpha = 0.85
    ctx.lineWidth = 1.6 * k
    for (let q = -4; q <= 4; q++) {
      const c = q * 0.22
      ctx.beginPath()
      for (let t = -0.88; t <= 0.8801; t += 0.02) {
        const x = kind === 're' ? c : t
        const y = kind === 're' ? t : c
        const [px, py] = put(x * x - y * y, 2 * x * y)
        if (t === -0.88) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.stroke()
    }
  }
  // the dots where the lines cross: the drawing unit of the visualizer
  ctx.globalAlpha = 1
  ctx.fillStyle = col.ink
  for (let a = -4; a <= 4; a++) {
    for (let b = -4; b <= 4; b++) {
      const x = a * 0.22
      const y = b * 0.22
      const [px, py] = put(x * x - y * y, 2 * x * y)
      ctx.beginPath()
      ctx.arc(px, py, 1.5 * k, 0, 2 * Math.PI)
      ctx.fill()
    }
  }
  return cv
}
// the Mandelbrot set by escape time, in the accent: quiet outside, deeper near the edge, ink inside
function* iterPic(w, h, col) {
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  const ctx = cv.getContext('2d')
  const img = ctx.createImageData(w, h)
  const rgb = (hex) => {
    ctx.fillStyle = hex
    const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(ctx.fillStyle)
    return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [2, 93, 161]
  }
  const ac = rgb(col.accent)
  const bg = rgb(col.panel)
  const ink = rgb(col.ink)
  const max = 64
  const span = 3.1
  const part = Math.ceil(h / 4)
  for (let j = 0; j < h; j++) {
    if (j && j % part === 0) yield
    for (let i = 0; i < w; i++) {
      const cx = -0.62 + ((i + 0.5) / w - 0.5) * span * (w / h) * 0.82
      const cy = ((j + 0.5) / h - 0.5) * span * 0.82
      let x = 0
      let y = 0
      let n = 0
      while (n < max && x * x + y * y < 16) {
        const t = x * x - y * y + cx
        y = 2 * x * y + cy
        x = t
        n++
      }
      const o = (j * w + i) * 4
      let c
      if (n >= max) c = [0, 1, 2].map((q) => ink[q] * 0.82 + bg[q] * 0.18)
      else {
        const sm = n + 1 - Math.log2(Math.max(1e-9, Math.log(Math.sqrt(x * x + y * y))))
        const a = Math.min(1, Math.pow(sm / 26, 0.8))
        c = [0, 1, 2].map((q) => bg[q] + (ac[q] - bg[q]) * a)
      }
      img.data[o] = c[0]
      img.data[o + 1] = c[1]
      img.data[o + 2] = c[2]
      img.data[o + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  return cv
}
const DRAW = { seq: seqPic, planes: planesPic, iter: iterPic }

// draws every tile's picture, at the device's resolution, a frame apart so Today shows at once
export function paintPictures(host) {
  const boxes = [...host.querySelectorAll('.vz-pic[data-pic]')]
  if (!boxes.length) return
  let col = null // read with the first picture, in a frame, when the page is laid out anyway
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  let i = 0
  const next = () => {
    const box = boxes[i]
    if (!box) return
    if (!box.isConnected) return
    col ||= theme(host)
    // not getBoundingClientRect: the card lands by a scale, and the size would change from frame to frame
    const w = Math.max(40, Math.round(box.offsetWidth * dpr))
    const h = Math.max(30, Math.round(box.offsetHeight * dpr))
    const key = `${box.dataset.pic}|${col.dark}|${col.accent}|${w}x${h}`
    let pic = pics.get(key)
    try {
      if (!pic) {
        if (!begun.has(key)) begun.set(key, DRAW[box.dataset.pic](w, h, col))
        const step = begun.get(key).next()
        if (!step.done) return requestAnimationFrame(next)
        begun.delete(key)
        pics.set(key, (pic = step.value))
      }
    } catch {
      begun.delete(key)
      pic = null
    }
    i++
    const cv = box.querySelector('canvas')
    if (pic && cv && cv.dataset.pic !== key) {
      cv.dataset.pic = key
      cv.width = w
      cv.height = h
      cv.getContext('2d').drawImage(pic, 0, 0)
      box.classList.add('drawn')
    }
    requestAnimationFrame(next)
  }
  requestAnimationFrame(next)
}

// ---------------------------------------------------------------- the light under the pointer
// One listener for the page: the card under the pointer gets --mx / --my once a frame, and CSS draws the light.
let bound = false
export function bindLight(host) {
  if (bound) return
  bound = true
  // the pictures follow the theme
  new MutationObserver(() => paintPictures(host)).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  let frame = 0
  let last = null
  host.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType === 'touch') return
      last = e
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        const el = last.target.closest?.('.quest, .vz-tile, .cell:not(.off), .goal')
        if (!el) return
        const r = el.getBoundingClientRect()
        el.style.setProperty('--mx', `${Math.round(last.clientX - r.left)}px`)
        el.style.setProperty('--my', `${Math.round(last.clientY - r.top)}px`)
      })
    },
    { passive: true },
  )
}
