// A formula that is still being drawn shows a blurred stand-in of about its size (style.css img.math-wait). writing.js
// starts it for every formula on the page. The string functions need no DOM.

const LETTERS = { alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', theta: 'θ', lambda: 'λ', mu: 'μ', pi: 'π', sigma: 'σ', phi: 'φ', omega: 'ω', Delta: 'Δ', Omega: 'Ω', infty: '∞', int: '∫', sum: '∑', prod: '∏', sqrt: '√', le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠', approx: '≈', to: '→', rightarrow: '→', Rightarrow: '⇒', iff: '⇔', cdot: '·', times: '×', pm: '±', in: '∈' }
const NAMES = new Set(['sin', 'cos', 'tan', 'ln', 'log', 'lim', 'exp', 'max', 'min', 'det'])

// about what the formula looks like on one line: "\frac{x}{2}\le 5" -> "x2≤5"
export function roughText(latex) {
  return String(latex || '')
    .replace(/\\(?:begin|end)\s*\{[^}]*\}(?:\{[^}]*\})?/g, '')
    .replace(/\\([a-zA-Z]+)/g, (_, n) => LETTERS[n] || (NAMES.has(n) ? n : ''))
    .replace(/\\./g, '')
    .replace(/[{}^_$&~\s]/g, '')
}

// { rows, w, h, v }: the stand-in's letters by row, its size and how far it reaches below the line, in em. A fraction is
// two rows, a matrix as many as it has.
export function rough(latex) {
  const s = String(latex || '')
  const lines = (s.match(/\\\\/g) || []).length + 1
  const tall = lines === 1 && /\\(?:[dt]?frac|binom)(?![a-zA-Z])/.test(s)
  const high = tall || /\\(?:int|sum|prod|lim)(?![a-zA-Z])/.test(s)
  const text = [...roughText(s)].slice(0, 160)
  const n = Math.min(Math.max(1, Math.ceil(text.length / (lines > 1 ? lines : tall ? 1.35 : 1))), 52)
  const count = tall && text.length > 1 ? 2 : Math.min(lines, 6)
  const per = Math.max(1, Math.ceil(Math.min(text.length, n * count) / count))
  const rows = Array.from({ length: count }, (_, i) => text.slice(i * per, (i + 1) * per).join('')).filter(Boolean)
  const h = lines > 1 ? Math.min(lines * 1.4, 9) : high ? 2.4 : 1.15
  return { rows: rows.length ? rows : ['x'], w: Math.round((n * 0.56 + 0.2) * 100) / 100, h, v: h > 1.15 ? -Math.round((h / 2 - 0.27) * 100) / 100 : -0.28 }
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
function ghost({ rows, w, h }) {
  const W = w * 20
  const H = h * 20
  const step = H / rows.length
  const size = Math.min(20, step)
  const line = (t, i) => `<text x="2" y="${(i + 0.5) * step + size * 0.32}" textLength="${W - 4}" lengthAdjust="spacingAndGlyphs" font-family="Times New Roman,Times,serif" font-style="italic" font-size="${size}">${esc(t)}</text>`
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${rows.map(line).join('')}</svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}

// The Worker's answer when the renderer is away is the formula's own text as a picture (latexFallbackSvg in
// cloud/worker.js), told apart by its size: that text is not the formula yet.
export const isStandIn = (img, latex) => img.naturalHeight === 24 && img.naturalWidth === Math.max(16, Math.round(Math.min(latex.length, 400) * 8.4) + 8)

// a formula that comes this quickly (kept by the browser, most of the time) gets no entrance of its own
const QUICK_MS = 160
const since = new WeakMap() // img -> when its wait began

export function waitFor(img, latex) {
  const standIn = img.complete && isStandIn(img, latex)
  // it came while it was off the page, or this is a copy made of one that was waiting
  if (img.complete && !standIn) return img.classList.contains('math-wait') ? clear(img) : undefined
  if (!since.has(img)) since.set(img, performance.now())
  show(img, latex)
}
// the editor package sets up the pictures in an answer again after they are there, and its class and style with them
export const stillWaiting = (img, latex) => since.has(img) && !img.classList.contains('math-wait') && show(img, latex)
// A formula that was just written keeps the room it was written in, and its letters stand over it (stay in writing.js):
// no blur and no guessed size.
const rooms = new WeakMap() // img -> { w, h, v } in CSS lengths
export function keepRoom(img, room) {
  room ? rooms.set(img, room) : rooms.delete(img)
  if (room && img.classList.contains('math-wait')) show(img, img.getAttribute('alt') || '')
}
function show(img, latex) {
  const r = rough(latex)
  const own = rooms.get(img)
  img.style.setProperty('--mw', own ? own.w : `${r.w}em`)
  img.style.setProperty('--mh', own ? own.h : `${r.h}em`)
  img.style.setProperty('--mv', own ? own.v : `${r.v}em`)
  img.style.setProperty('--mg', ghost(r))
  img.classList.add('math-wait')
}
function clear(img) {
  since.delete(img)
  img.classList.remove('math-wait')
  if (!img.getAttribute('class')) img.removeAttribute('class')
  for (const p of ['--mw', '--mh', '--mv', '--mg']) img.style.removeProperty(p)
}
export function waitOver(img) {
  if (!since.has(img)) return
  const late = performance.now() - since.get(img) > QUICK_MS
  clear(img)
  if (!late || rooms.has(img)) return
  // out of the blur into the formula; styles stay out of it, so nothing is left on the picture afterwards
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('dq-still') || !img.animate) return
  const own = getComputedStyle(img).filter
  const base = own === 'none' ? '' : own + ' '
  img.animate([{ filter: `${base}blur(3px)`, opacity: 0.5 }, { filter: `${base}blur(0px)`, opacity: 1 }], { duration: 220, easing: 'ease-out' })
}
