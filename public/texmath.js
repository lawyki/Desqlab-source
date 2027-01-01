// Small typeset mathematics for running text, readouts and canvases, in the letters of the formula pictures but set by the
// page itself. Whole formulas stay MathJax pictures; this knows what the visualizers write: letters, numbers, powers,
// fractions, roots, |…|, sin, Re …
//   mathHtml(src)            -> HTML of a formula (LaTeX, or plain letters: "0,50 + 1,20i")
//   mathText(src)            -> the same as plain text (labels, screen readers)
//   rich(text)               -> HTML of a text with formulas between $ signs
//   richTag(text, tag, attrs), setRich(el, text), setMath(el, src)   -> the same, kept in the language of the app
//   drawMath(ctx, src, x, y, { size, align, base })  -> draws on a canvas, returns the width
//   measureMath(ctx, src, size)                      -> { w, up, down }
//   numTex(v, places), complexTex(re, im, places)    -> LaTeX of a number: a half is \frac{1}{2}, not 0,5

import * as C from './cplx.js'
import { t } from './i18n.js'

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

// ---------------------------------------------------------------- reading
const FNS = new Set(['sin', 'cos', 'tan', 'sinh', 'cosh', 'tanh', 'ln', 'log', 'lg', 'exp', 'arg', 'Re', 'Im'])
const GREEK = { pi: 'π', alpha: 'α', beta: 'β', theta: 'θ', lambda: 'λ', varphi: 'φ', zeta: 'ζ', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', eta: 'η', mu: 'μ', nu: 'ν', rho: 'ρ', sigma: 'σ', tau: 'τ', phi: 'φ', psi: 'ψ', omega: 'ω' }
const SIGNS = { sum: '∑', prod: '∏', Gamma: 'Γ', Delta: 'Δ', Omega: 'Ω', wp: '℘' }
const RELS = { '=': '=', '<': '<', '>': '>', '↦': '↦', '→': '→', '≤': '≤', '≥': '≥', '≈': '≈', '≠': '≠', '∈': '∈', '∣': '∣', '∉': '∉', '⇔': '⇔', '⇒': '⇒', mapsto: '↦', to: '→', le: '≤', ge: '≥', approx: '≈' }
const BINS = { '+': '+', '-': '−', '−': '−', '·': '⋅', '*': '⋅', '×': '×', '±': '±', cdot: '⋅', times: '×', pm: '±' }
const SUPS = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '−', 'ᶻ': 'z', 'ⁱ': 'i', 'ⁿ': 'n' }
const SUBS = { '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9', 'ₙ': 'n' }
const it = (s) => ({ k: 'o', s, it: true })
const up = (s) => ({ k: 'o', s, it: false })
const letter = (c) => (/[a-zA-Zα-ω]/.test(c) ? it(c) : up(c))

const cache = new Map()
export function parseMath(src) {
  const key = String(src ?? '')
  let out = cache.get(key)
  if (out) return out
  const s = key.replace(/\{,\}/g, ',').replace(/\\left|\\right/g, '').replace(/\\[,;:! ]/g, ' ')
  let p = 0
  const word = () => /^\\([a-zA-Z]+)/.exec(s.slice(p, p + 24))?.[1]
  const group = () => {
    while (s[p] === ' ') p++
    if (s[p] === '{') {
      p++
      const r = row('}')
      p++
      return r
    }
    // \\frac12 takes one digit at a time
    if (/\d/.test(s[p] || '')) return [up(s[p++])]
    const one = atom()
    return one ? [one] : []
  }
  function atom() {
    const c = s[p]
    const num = /^\d+(?:[.,]\d+)*/.exec(s.slice(p, p + 40))
    if (num) {
      p += num[0].length
      return up(num[0].replace('.', ','))
    }
    if (c === '\\') {
      const w = word()
      if (!w) {
        p += 2
        return up(s[p - 1] || '')
      }
      p += w.length + 1
      if (w === 'frac') return { k: 'frac', a: group(), b: group() }
      if (w === 'sqrt') return { k: 'sqrt', a: group() }
      if (w === 'overline') return { k: 'over', a: group() }
      if (w === 'vec') return { k: 'over', a: group(), arrow: true }
      if (w === 'operatorname') return { k: 'fn', s: group().map((n) => n.s).join('') }
      if (w === 'text') {
        const e = s.indexOf('}', p)
        const txt = s.slice(p + 1, e)
        p = e + 1
        return { k: 'text', s: txt }
      }
      if (SIGNS[w]) return up(SIGNS[w])
      if (w === 'infty') return up('∞')
      if (w === 'dots' || w === 'ldots' || w === 'cdots') return up('…')
      if (w === 'circ') return up('°')
      if (GREEK[w]) return it(GREEK[w])
      if (RELS[w]) return { k: 'rel', s: RELS[w] }
      if (BINS[w]) return { k: 'bin', s: BINS[w] }
      if (FNS.has(w)) return { k: 'fn', s: w }
      return up(w)
    }
    p++
    if (c === '{') {
      const a = row('}')
      p++
      return { k: 'grp', a }
    }
    if (c === '(') {
      const a = row(')')
      p++
      return { k: 'par', o: '(', c: ')', a }
    }
    if (c === '|') {
      const a = row('|')
      p++
      return { k: 'par', o: '|', c: '|', a }
    }
    if (RELS[c]) return { k: 'rel', s: RELS[c] }
    if (BINS[c]) return { k: 'bin', s: BINS[c] }
    if (c === ',' || c === ';') return { k: 'punct', s: c }
    if (c === "'") return up('′')
    return letter(c)
  }
  function row(end) {
    const list = []
    const script = (which, a) => {
      let b = list.at(-1)
      if (!b || b[which]) list.push((b = up('')))
      b[which] = a
    }
    while (p < s.length && s[p] !== end) {
      const c = s[p]
      if (c === ' ') p++
      else if (c === '^' || c === '_') {
        p++
        script(c === '^' ? 'sup' : 'sub', group())
      } else if (SUPS[c] || SUBS[c]) {
        const map = SUPS[c] ? SUPS : SUBS
        let run = ''
        while (map[s[p]]) run += map[s[p++]]
        script(map === SUPS ? 'sup' : 'sub', /^\d+$/.test(run) ? [up(run)] : [...run].map(letter))
      } else {
        const a = atom()
        // a sign in front of a number is not an operation: no space around it
        const last = list.at(-1)
        if (a.k === 'bin' && (!last || ['bin', 'rel', 'punct', 'fn'].includes(last.k)) && /[+−±]/.test(a.s)) a.k = 'o'
        list.push(a)
      }
    }
    return list
  }
  out = row('')
  if (cache.size > 4000) cache.clear()
  cache.set(key, out)
  return out
}
// a fraction somewhere in it: its brackets grow
const tall = (a) => a.some((n) => n.k === 'frac' || (n.a && n.k !== 'frac' && tall(n.a)))
// the space (in em) before each part of a row
function gaps(row) {
  return row.map((n, i) => {
    const b = row[i - 1]
    if (!b) return 0
    if (n.k === 'rel' || b.k === 'rel') return 0.28
    if (n.k === 'bin' || b.k === 'bin') return 0.2
    if (b.k === 'punct') return 0.2
    if (b.k === 'text' || n.k === 'text') return 0.25
    if (n.k === 'fn') return 0.17
    if (b.k === 'fn' && !(n.k === 'par' && n.o === '(')) return 0.17
    return 0
  })
}
const LOW = /^[acegmnopqrsuvwxyz]$/

// ---------------------------------------------------------------- HTML
function rowHtml(row) {
  const g = gaps(row)
  return row.map((n, i) => nodeHtml(n, g[i])).join('')
}
function nodeHtml(n, gap) {
  const st = gap ? ` style="margin-left:${gap}em"` : ''
  let h
  if (n.k === 'frac') h = `<span class="mx-f"${st}><span>${rowHtml(n.a)}</span><span>${rowHtml(n.b)}</span></span>`
  else if (n.k === 'sqrt') h = `<span class="mx-r"${st}>√<span>${rowHtml(n.a)}</span></span>`
  else if (n.k === 'over') h = `<span class="mx-o${n.a.length === 1 && LOW.test(n.a[0].s || '') ? ' low' : ''}"${st}>${rowHtml(n.a)}</span>`
  else if (n.k === 'grp') h = `<span${st}>${rowHtml(n.a)}</span>`
  else if (n.k === 'par') {
    const big = tall(n.a) ? ' class="mx-t"' : ''
    h = `<span${st}><span${big}>${n.o}</span>${rowHtml(n.a)}<span${big}>${n.c}</span></span>`
  } else if (n.it) h = `<i${st}>${esc(n.s)}</i>`
  else h = st || n.k === 'text' ? `<span${n.k === 'text' ? ' class="mx-w"' : ''}${st}>${esc(n.s)}</span>` : esc(n.s)
  if (n.sub) h += `<span class="mx-b">${rowHtml(n.sub)}</span>`
  if (n.sup) h += `<span class="mx-p">${rowHtml(n.sup)}</span>`
  return h
}
export const mathHtml = (src) => `<span class="mx" translate="no">${rowHtml(parseMath(src))}</span>`

// ---------------------------------------------------------------- plain text
const upText = (s) => ([...s].every((c) => Object.values(SUPS).includes(c)) ? [...s].map((c) => Object.keys(SUPS).find((k) => SUPS[k] === c)).join('') : s.length > 1 ? `^(${s})` : `^${s}`)
const subText = (s) => ([...s].every((c) => Object.values(SUBS).includes(c)) ? [...s].map((c) => Object.keys(SUBS).find((k) => SUBS[k] === c)).join('') : s.length > 1 ? `_(${s})` : `_${s}`)
function rowText(row) {
  const g = gaps(row)
  return row
    .map((n, i) => {
      const side = (a) => (a.length > 1 ? `(${rowText(a)})` : rowText(a))
      let s = n.s
      if (n.k === 'frac') s = row[i + 1] && !g[i + 1] ? `(${side(n.a)}/${side(n.b)})` : `${side(n.a)}/${side(n.b)}`
      else if (n.k === 'sqrt') s = `√${side(n.a)}`
      else if (n.k === 'over') s = `conj(${rowText(n.a)})`
      else if (n.k === 'grp') s = rowText(n.a)
      else if (n.k === 'par') s = n.o + rowText(n.a) + n.c
      return (g[i] ? ' ' : '') + s + (n.sub ? subText(rowText(n.sub)) : '') + (n.sup ? upText(rowText(n.sup)) : '')
    })
    .join('')
    .replace(/ ([,;])/g, '$1')
}
export const mathText = (src) => rowText(parseMath(src)).replace(/⋅/g, '·')

// ---------------------------------------------------------------- a text with formulas in it: "Up to $r = 3$ it settles"
// (one $ on its own is a character somebody typed, quoted back in a message)
const pieces = (text) => {
  const parts = String(text ?? '').split('$')
  return parts.length % 2 ? parts : [parts.join('$')]
}
export const rich = (text) => pieces(text).map((part, i) => (i % 2 ? mathHtml(part) : esc(part))).join('')
export const richText = (text) => pieces(text).map((part, i) => (i % 2 ? mathText(part) : part)).join('')
// The sentence is translated whole, formulas and all, and set after that; the words are English in data-rich, so a
// change of language sets it again.
const richly = (text) => rich(t(text))
export const richTag = (text, tag = 'span', attrs = '') => `<${tag}${attrs ? ' ' + attrs : ''} data-rich="${esc(text)}" translate="no">${richly(text)}</${tag}>`
export function setRich(el, text) {
  if (el.dataset.rich === text && el.firstChild) return
  el.dataset.rich = text
  el.setAttribute('translate', 'no')
  el.innerHTML = richly(text)
}
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('desq-lang', () => document.querySelectorAll('[data-rich]').forEach((el) => (el.innerHTML = richly(el.dataset.rich))))
}
// a formula in an element, set again only when it changed
export function setMath(el, src) {
  if (el.dataset.math === src) return
  el.dataset.math = src
  el.innerHTML = mathHtml(src)
}

// ---------------------------------------------------------------- canvas
export const TEX_FONT = "'Desq TeX', 'STIX Two Text', Georgia, serif"
// ready(): the letters are here (a canvas does not wait for a font, so it is drawn again then)
export function texReady(ready) {
  if (!document.fonts?.load) return
  if (document.fonts.check('16px "Desq TeX"') && document.fonts.check('italic 16px "Desq TeX"')) return
  Promise.all([document.fonts.load('16px "Desq TeX"', '0x'), document.fonts.load('italic 16px "Desq TeX"', 'x')]).then(ready, () => {})
}
// lays a row out at a size: { w, up, down, draw(x, y) } with y the baseline
function rowBox(ctx, row, size) {
  const g = gaps(row)
  const parts = []
  let w = 0, hi = 0, lo = 0
  const put = (b, x, dy = 0) => {
    parts.push([b, x, dy])
    hi = Math.max(hi, b.up - dy)
    lo = Math.max(lo, b.down + dy)
  }
  row.forEach((n, i) => {
    w += g[i] * size
    const b = nodeBox(ctx, n, size)
    put(b, w)
    w += b.w
    const start = w
    for (const [a, dy] of [[n.sub, 0.22], [n.sup, -0.42]]) {
      if (!a) continue
      const sb = rowBox(ctx, a, size * 0.7)
      put(sb, start + 0.03 * size, dy * size)
      w = Math.max(w, start + 0.06 * size + sb.w)
    }
  })
  return { w, up: hi, down: lo, draw: (x, y) => parts.forEach(([b, dx, dy]) => b.draw(x + dx, y + dy)) }
}
function glyphs(ctx, s, size, italic) {
  const font = `${italic ? 'italic ' : ''}${size}px ${TEX_FONT}`
  ctx.font = font
  const w = ctx.measureText(s).width
  return {
    w, up: 0.7 * size, down: 0.2 * size,
    draw(x, y) {
      ctx.font = font
      ctx.fillText(s, x, y)
    },
  }
}
function nodeBox(ctx, n, size) {
  const line = Math.max(1, 0.05 * size)
  if (n.k === 'frac') {
    const a = rowBox(ctx, n.a, size * 0.72)
    const b = rowBox(ctx, n.b, size * 0.72)
    const w = Math.max(a.w, b.w) + 0.16 * size
    const axis = 0.25 * size
    const da = axis + 0.14 * size + a.down * 0.5
    const db = b.up + 0.12 * size - axis
    return {
      w, up: da + a.up, down: db + b.down,
      draw(x, y) {
        a.draw(x + (w - a.w) / 2, y - da)
        b.draw(x + (w - b.w) / 2, y + db)
        ctx.fillRect(x + 0.03 * size, y - axis - line / 2, w - 0.06 * size, line)
      },
    }
  }
  if (n.k === 'sqrt') {
    const a = rowBox(ctx, n.a, size)
    const r = glyphs(ctx, '√', size, false)
    return {
      w: r.w + a.w + 0.05 * size, up: 0.85 * size, down: Math.max(0.2 * size, a.down),
      draw(x, y) {
        r.draw(x, y)
        a.draw(x + r.w, y)
        ctx.fillRect(x + r.w - 0.02 * size, y - 0.8 * size, a.w + 0.05 * size, line)
      },
    }
  }
  if (n.k === 'over') {
    const a = rowBox(ctx, n.a, size)
    const h = (n.a.length === 1 && LOW.test(n.a[0].s || '') ? 0.58 : 0.82) * size
    return {
      w: a.w, up: Math.max(a.up, h + line), down: a.down,
      draw(x, y) {
        a.draw(x, y)
        if (!n.arrow) return ctx.fillRect(x + 0.04 * size, y - h, a.w - 0.02 * size, line)
        const [l, r, t, e] = [x + 0.06 * size, x + Math.max(a.w, 0.42 * size) + 0.08 * size, y - h - 0.08 * size, 0.11 * size]
        ctx.fillRect(l, t - line / 2, r - l, line)
        ctx.beginPath()
        ctx.moveTo(r + 0.03 * size, t)
        ctx.lineTo(r - e, t - e)
        ctx.lineTo(r - e, t + e)
        ctx.fill()
      },
    }
  }
  if (n.k === 'grp') return rowBox(ctx, n.a, size)
  if (n.k === 'par') {
    const a = rowBox(ctx, n.a, size)
    const big = tall(n.a) ? 1.55 : 1
    const o = glyphs(ctx, n.o, size * big, false)
    const c = glyphs(ctx, n.c, size * big, false)
    const dy = big > 1 ? 0.14 * size : 0
    return {
      w: o.w + a.w + c.w, up: Math.max(a.up, o.up - dy), down: Math.max(a.down, o.down + dy),
      draw(x, y) {
        o.draw(x, y + dy)
        a.draw(x + o.w, y)
        c.draw(x + o.w + a.w, y + dy)
      },
    }
  }
  return glyphs(ctx, n.s, size, n.it)
}
export const measureMath = (ctx, src, size) => {
  const { w, up, down } = rowBox(ctx, parseMath(src), size)
  return { w, up, down }
}
// align: left, center or right of x; base: alphabetic (y is the baseline), middle or top
export function drawMath(ctx, src, x, y, { size = 14, align = 'left', base = 'alphabetic' } = {}) {
  const b = rowBox(ctx, parseMath(src), size)
  const mode = [ctx.textAlign, ctx.textBaseline]
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  b.draw(align === 'center' ? x - b.w / 2 : align === 'right' ? x - b.w : x, base === 'middle' ? y + (b.up - b.down) / 2 : base === 'top' ? y + b.up : y)
  ;[ctx.textAlign, ctx.textBaseline] = mode
  return b.w
}

// ---------------------------------------------------------------- numbers
// Exactly a half or a quarter, or half a root of 2 or 3, is written so; others are decimals.
const SURDS = [[Math.SQRT1_2, '\\frac{\\sqrt{2}}{2}'], [Math.sqrt(3) / 2, '\\frac{\\sqrt{3}}{2}'], [Math.SQRT2, '\\sqrt{2}'], [Math.sqrt(3), '\\sqrt{3}']]
function exact(a) {
  const n = Math.round(2 * a)
  if (n % 2 && n < 100 && Math.abs(2 * a - n) < 1e-9) return `\\frac{${n}}{2}`
  const q = Math.round(4 * a)
  if (q % 2 && q < 12 && Math.abs(4 * a - q) < 1e-9) return `\\frac{${q}}{4}`
  return SURDS.find(([v]) => Math.abs(a - v) < 1e-9)?.[1] || null
}
export const numTex = (v, places = 2) => {
  const e = exact(Math.abs(v))
  return e ? (v < 0 ? '−' : '') + e : C.fmtNum(v, places)
}
export function complexTex(re, im, places = 2) {
  const a = Math.abs(re) < 0.5 * 10 ** -places ? null : exact(Math.abs(re))
  const b = Math.abs(im) < 0.5 * 10 ** -places ? null : exact(Math.abs(im))
  if (!a && !b) return C.fmtComplex(re, im, places)
  const hasIm = Math.abs(im) >= 0.5 * 10 ** -places
  if (!hasIm) return numTex(re, places)
  const one = Math.abs(Math.abs(im) - 1) < 1e-9
  const imPart = (one ? '' : b || C.fmtNum(Math.abs(im), places)) + 'i'
  if (Math.abs(re) < 0.5 * 10 ** -places) return (im < 0 ? '−' : '') + imPart
  return `${numTex(re, places)} ${im < 0 ? '−' : '+'} ${imPart}`
}
