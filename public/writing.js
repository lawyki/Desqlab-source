// Writing answers: how text and formulas sit together, and the answer as LaTeX. The string functions need no DOM.
// 1. fit() sets a formula picture's height and vertical-align from its SVG, so its baseline is the text's. Only the style on
//    screen changes; nothing of it is saved.
// 2. toSource(html) turns an answer into semi-LaTeX, line by line: $…$, \[ … \] for a centered formula, \begin{center} for
//    another centered line. The typesetting starts from it (the LaTeX beside an answer is texsource.js).

import { MARK, isThing, runOf, stripMarks } from './display.js'
import { dress, inkOf, lettersReady, rowBase } from './mathprint.js'
import { isStandIn, keepRoom, stillWaiting, waitFor, waitOver } from './mathwait.js'
import { still } from './motion.js'

const MATH_SRC = /\/math\.svg\?latex=/
// MathJax's ex is 0.4305 of its em; formulas are drawn a little larger than the text so their x-height meets
// the x-height of the text (Latin Modern's is smaller than Inter's).
const EX_EM = 0.4305
const SCALE = 1.1

// ---------------------------------------------------------------- semi-LaTeX of an answer
const decode = (s) =>
  String(s)
    .replace(/&nbsp;| /g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
export const latexOfSrc = (src) => {
  const m = /[?&]latex=([^&#"]*)/.exec(src || '')
  try {
    return m ? decodeURIComponent(m[1]) : null
  } catch {
    return null
  }
}
const TOKEN = /<img\b(?:"[^"]*"|'[^']*'|[^'">])*>|<br\s*\/?>|<\/?(?:div|p)\b[^>]*>|<[^>]*>|[^<]+/gi

// html -> [{ parts: [{ text } | { latex }], display }]: the lines of an answer as Desq stores and shows it
export function lines(html) {
  const out = [{ parts: [], display: false }]
  const cur = () => out[out.length - 1]
  const br = () => out.push({ parts: [], display: false })
  for (const tok of String(html || '').match(TOKEN) || []) {
    if (/^<img/i.test(tok)) {
      // the formula's LaTeX is its alt text (as for the grader, public/answer.js); the address is the fallback
      const src = /\bsrc="([^"]*)"/i.exec(tok)?.[1] || ''
      const alt = /\balt="([^"]*)"/i.exec(tok)?.[1]
      const latex = MATH_SRC.test(src) ? (alt ? decode(alt) : latexOfSrc(decode(src))) : null
      cur().parts.push(latex != null ? { latex } : { text: '[image]' })
    } else if (/^<br/i.test(tok)) br()
    else if (/^<\/?(div|p)\b/i.test(tok)) {
      if (cur().parts.length) br()
    } else if (tok[0] !== '<') {
      let t = decode(tok)
      if (runOf(t).includes(MARK)) cur().display = true
      t = stripMarks(t)
      if (t) cur().parts.push({ text: t })
    }
  }
  if (out.length > 1 && !cur().parts.length) out.pop()
  return out
}

// one line of lines() as semi-LaTeX
export function lineSource(line) {
  const parts = line.parts.filter((p) => p.latex != null || p.text.trim())
  if (line.display && parts.length === 1 && parts[0].latex != null) return `\\[ ${parts[0].latex} \\]`
  const body = line.parts
    .map((p) => (p.latex != null ? `$${p.latex}$` : p.text))
    .join('')
    .replace(/[ \t]+/g, ' ')
    .trim()
  return line.display && body ? `\\begin{center} ${body} \\end{center}` : body
}

// the whole answer as semi-LaTeX: the text the side view shows and the typesetting starts from
export const toSource = (html) => lines(html).map(lineSource).join('\n')

// ---------------------------------------------------------------- formulas on the line
const metrics = new Map() // src -> { h, va } in ex, or a promise of it, or null when it cannot be read
const num = (re, s) => {
  const m = re.exec(s)
  return m ? parseFloat(m[1]) : NaN
}
function readMetrics(svg) {
  const head = svg.slice(0, 600)
  const h = num(/\bheight="([\d.]+)ex"/, head)
  const va = num(/vertical-align:\s*(-?[\d.]+)ex/, head)
  return Number.isFinite(h) ? { h, w: num(/\bwidth="([\d.]+)ex"/, head), va: Number.isFinite(va) ? va : 0 } : null
}
const bare = (src) => src.replace(/#.*$/, '') // what live.js notes behind a # is no part of the picture
export function metricsOf(src) {
  src = bare(src)
  if (metrics.has(src)) return metrics.get(src)
  const p = drawn(src)
    .then((t) => {
      const m = readMetrics(t)
      metrics.set(src, m)
      return m
    })
    .catch(() => (metrics.set(src, null), null))
  metrics.set(src, p)
  return p
}
// A picture that takes the place of another: once this is done it is there whole and at its size in the same frame.
// Nobody waits for it longer than most ms.
export function ready(src, most = 700) {
  const pic = new Image()
  pic.src = src
  return Promise.race([Promise.all([MATH_SRC.test(src) && metricsOf(src), pic.decode().catch(() => {})]), new Promise((go) => setTimeout(go, most))])
}
// what is known of a formula's picture without asking: undefined, a promise, its measures, or null (it cannot be drawn)
metricsOf.known = (src) => metrics.get(bare(src))
// The formula's picture as text. While the renderer is away the server answers with a stand-in (cloud/worker.js):
// then it is asked again, with growing pauses, until the formula itself comes.
async function drawn(src) {
  for (let wait = 1200, cache = 'default'; ; wait *= 1.8, cache = 'reload') {
    // a line that drops for a moment on a later try is one more pause; the first try fails as it always did
    const r = await fetch(src, { cache }).catch((e) => (cache === 'reload' ? null : Promise.reject(e)))
    if (r && r.headers.get('x-desq-formula') !== 'fallback') return r.ok ? r.text() : ''
    if (wait > 60000) return ''
    await new Promise((go) => setTimeout(go, wait))
  }
}
// A formula's picture has come. A stand-in keeps the blurred place for a while; if the formula takes longer than that,
// its LaTeX is better than nothing. Either way the picture is asked for once more when the formula is there.
const PATIENCE_MS = 12000
function arrived(img) {
  const src = img.getAttribute('src') || ''
  if (!MATH_SRC.test(src)) return
  if (!isStandIn(img, latexOfSrc(src) || '')) return waitOver(img)
  setTimeout(() => img.getAttribute('src') === src && waitOver(img), PATIENCE_MS)
  Promise.resolve(metricsOf(src)).then((m) => {
    if (!m || img.getAttribute('src') !== src) return
    img.removeAttribute('src')
    img.setAttribute('src', src)
  })
}
const em = (ex) => `${Math.round(ex * EX_EM * SCALE * 1000) / 1000}em`
function apply(img, m) {
  if (!img.isConnected) return
  if (!m) {
    // a picture without a formula's measures (the renderer's error picture): its own size, not the last formula's
    if (img.style.height) img.style.height = img.style.width = img.style.verticalAlign = ''
    return
  }
  img.style.height = em(m.h)
  img.style.width = 'auto'
  img.style.verticalAlign = em(m.va)
}
// Until 16 Dec 2026 formulas with \cline, \multicolumn or "\\ \hline" got the error picture, which may be kept for a year.
// They are asked for under a second address (&v=2).
const REDRAWN = /\\(?:cline|multicolumn|hline)(?![a-zA-Z])/
export const freshSrc = (src, alt) => {
  if (!MATH_SRC.test(src) || /[?&]v=\d/.test(src)) return src
  return REDRAWN.test(alt || latexOfSrc(src) || '') ? src.replace(/(?=#|$)/, '&v=2') : src
}
// While a formula is written the editor package gives its hidden picture a new address with every key. Each one was drawn,
// and the finished formula waited behind them. So the hidden picture asks for nothing: with a srcset the browser leaves
// src alone (loading="lazy" stops only the first one). What is there when the keys pause is drawn ahead, one at a time: by
// the time the formula closes, its picture is usually here.
const PAUSE_MS = 120
const NOTHING = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw== 1x'
let next = ''
let pause = 0
let drawing = false
function ahead(src) {
  next = bare(src)
  clearTimeout(pause)
  pause = setTimeout(async () => {
    if (drawing || !next || metrics.has(next)) return
    drawing = true
    const now = next
    await metricsOf(now)
    drawing = false
    if (next !== now) ahead(next)
  }, PAUSE_MS)
}
const isOpen = (img) => img.classList.contains('active') && img.classList.contains('equation')
export function fitOne(img) {
  let src = img.getAttribute('src') || ''
  if (isOpen(img)) {
    // a formula written as code shows its picture beside it (app.js markCodeFormulas)
    if (img.nextElementSibling?.querySelector('.dq-code:is(:not(.dq-table), .dq-table-code)')) img.removeAttribute('srcset')
    else if (img.srcset !== NOTHING) img.srcset = NOTHING
    return MATH_SRC.test(src) ? ahead(freshSrc(src, img.getAttribute('alt'))) : undefined
  }
  if (img.srcset === NOTHING) img.removeAttribute('srcset')
  if (!MATH_SRC.test(src)) return
  const fresh = freshSrc(src, img.getAttribute('data-latex') || img.getAttribute('alt'))
  if (fresh !== src) img.setAttribute('src', (src = fresh))
  const latex = latexOfSrc(src) || ''
  waitFor(img, latex)
  // a new picture of a formula whose stand-in was here already: it has no load of its own to wait for
  if (img.complete && isStandIn(img, latex)) arrived(img)
  const m = metricsOf(src)
  if (m && typeof m.then === 'function') m.then((x) => apply(img, x))
  else apply(img, m)
}
// how large the picture of an open formula will be and how deep, in em of the text round it (tablegrid.js)
export async function sizeOf(img) {
  const src = img?.getAttribute('src') || ''
  const m = MATH_SRC.test(src) ? await metricsOf(freshSrc(src, img.getAttribute('alt'))) : null
  return m ? { h: parseFloat(em(m.h)), w: parseFloat(em(m.w)), va: parseFloat(em(m.va)) } : null
}
export function fit(root) {
  if (root?.nodeName === 'IMG') return fitOne(root)
  root?.querySelectorAll?.('img').forEach(fitOne)
}
// Safari works out where the caret stands when it is put there, and the editor puts it beside a formula whose picture is
// still hidden: the next letters went in front of the formula. Put there again once the picture shows.
function caretBeside(img) {
  const s = img.ownerDocument.getSelection()
  const at = s?.isCollapsed && s.anchorNode === img.parentNode ? [...img.parentNode.childNodes].indexOf(img) : -1
  if (at >= 0 && (s.anchorOffset === at || s.anchorOffset === at + 1)) s.collapse(s.anchorNode, s.anchorOffset)
}
// Enter in a formula opens one on a new line. Left empty and closed, nothing stood on that line any more, and the next
// words went to the end of the line above: the empty line gets its <br>, as the browser's own have, and the caret.
// Its place is told by the record: WebKit leaves the caret a line further down.
function keepEmptyLine({ target: line, previousSibling: before, nextSibling: after }, doc) {
  const s = doc.getSelection()
  if (!s?.isCollapsed || s.anchorNode !== line || !line.closest?.('.editor-host .rich-text-editor')) return
  const nothing = (n) => n?.nodeType === 3 && !n.data
  while (nothing(before)) before = before.previousSibling
  while (nothing(after)) after = after.nextSibling
  if (before?.nodeName !== 'BR' || before.parentNode !== line || (after && after.parentNode !== line)) return
  if (!after || /^(DIV|P)$/.test(after.nodeName)) after = line.insertBefore(doc.createElement('br'), after || null)
  if (after.nodeName === 'BR') s.collapse(line, [...line.childNodes].indexOf(after))
}
// every formula anywhere on the page, as it appears
let watching = false
export function watch(doc = document) {
  if (watching) return
  watching = true
  const came = (e) => e.target.nodeName === 'IMG' && (e.type === 'load' ? arrived(e.target) : waitOver(e.target))
  doc.addEventListener('load', came, true)
  doc.addEventListener('error', came, true) // app.js healFormulaImages shows its LaTeX and gets it back
  fit(doc.body)
  if (doc.querySelector('.rich-text-editor')) lettersReady()
  new MutationObserver((list) => {
    for (const r of list) for (const n of r.removedNodes) noteFace(n)
    const closed = []
    const gone = list.find((r) => [...r.removedNodes].some((n) => n.nodeName === 'IMG' && n.classList.contains('active')))
    if (gone) keepEmptyLine(gone, doc)
    for (const r of list) {
      if (r.type === 'attributes') {
        if (r.target.nodeName === 'IMG' && r.attributeName === 'class') stillWaiting(r.target, latexOfSrc(r.target.getAttribute('src')) || '')
        if (r.attributeName === 'src') fitOne(r.target)
        // the picture of a formula that was being edited shows again: the formula was just closed
        else if (r.target.nodeName === 'IMG' && ` ${r.oldValue || ''} `.includes(' active ') && !r.target.classList.contains('active')) (caretBeside(r.target), fitOne(r.target), settle(r.target))
        // a formula opens: its box appears where its picture was
        else if (r.target.nodeName === 'IMG' && !` ${r.oldValue || ''} `.includes(' active ') && r.target.classList.contains('active')) (fitOne(r.target), requestAnimationFrame(() => rise(doc.querySelector('.editor-host .math-editor-equation-field'))))
      } else {
        const added = [...r.addedNodes].filter((n) => n.nodeType === 1)
        added.forEach(fit)
        if (added.some((n) => n.matches('.rich-text-editor') || n.querySelector('.rich-text-editor'))) lettersReady()
        // one formula put back into an editor where the caret is: it was just closed
        if (added.length === 1 && added[0].nodeName === 'IMG' && r.target.closest?.('.rich-text-editor')?.contains(doc.activeElement)) closed.push(added[0])
      }
    }
    // an answer drawn again (undo, redo, a paste) brings all its formulas at once: none of them was closed
    if (closed.length === 1) settle(closed[0])
  }).observe(doc.body, { childList: true, subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ['src', 'class'] })
}

// ---------------------------------------------------------------- one listener for all
// One listener on the page for all editors: one per editor would keep every answer ever opened in memory.
const shared = new WeakMap() // document -> event and selector -> (element -> what it does)
export function onPage(doc, type, sel, el, fn) {
  if (!shared.has(doc)) shared.set(doc, new Map())
  const kinds = shared.get(doc)
  const key = type + ' ' + sel
  if (!kinds.has(key)) {
    const does = new WeakMap()
    kinds.set(key, does)
    doc.addEventListener(type, () => doc.querySelectorAll(sel).forEach((x) => does.get(x)?.()))
  }
  kinds.get(key).set(el, fn)
}

// ---------------------------------------------------------------- the line being written
// A soft band behind the caret's line, in place of a ring around the field.
const BAND_ROOM = 10
// While a formula is open, about five letters on each side of it step back a little: a mask on the field in three layers
// that do not overlap, so no mask compositing is needed (Safari). Style only.
const BREATH_MS = 1200 // the formula caret's breath, as in style.css (dq-breathe)
const FADE_LETTERS = 5
const FADE_TO = 0.38
function fade(field, r, fr, base, top, h, fs) {
  const reach = (parseFloat(fs.fontSize) || 16) * FADE_LETTERS * 0.55
  const y0 = Math.max(0, Math.round(top + base.top - fr.top))
  const y1 = Math.round(y0 + h)
  const x0 = r.left - fr.left
  const x1 = r.right - fr.left
  const px = (v) => Math.round(v * 10) / 10 + 'px'
  const solid = 'linear-gradient(#000, #000)'
  const thin = `rgba(0, 0, 0, ${FADE_TO})`
  const line = `linear-gradient(to right, #000 ${px(x0 - reach)}, ${thin} ${px(x0 - 1)}, #000 ${px(x0 - 1)}, #000 ${px(x1 + 1)}, ${thin} ${px(x1 + 1)}, #000 ${px(x1 + reach)})`
  const st = field.style
  st.setProperty('-webkit-mask-image', `${solid}, ${line}, ${solid}`)
  st.setProperty('mask-image', `${solid}, ${line}, ${solid}`)
  const size = `100% ${y0}px, 100% ${y1 - y0}px, 100% calc(100% - ${y1}px)`
  const pos = `0 0, 0 ${y0}px, 0 ${y1}px`
  for (const k of ['-webkit-mask-size', 'mask-size']) st.setProperty(k, size)
  for (const k of ['-webkit-mask-position', 'mask-position']) st.setProperty(k, pos)
  for (const k of ['-webkit-mask-repeat', 'mask-repeat']) st.setProperty(k, 'no-repeat')
}
function unfade(field) {
  if (!field?.style.maskImage && !field?.style.webkitMaskImage) return
  for (const k of ['image', 'size', 'position', 'repeat']) {
    field.style.removeProperty('-webkit-mask-' + k)
    field.style.removeProperty('mask-' + k)
  }
}
// The box from the top of the tallest thing on the caret's line to the bottom of the deepest: every formula (its
// picture, or the one being written) that crosses the middle of the caret's line box is on that line.
function tallestOnLine(field, rect, open) {
  const mid = rect.top + rect.height / 2
  let top = rect.top
  let bottom = rect.bottom
  const take = (r) => {
    if (!r.height || r.top >= mid || r.bottom <= mid) return
    top = Math.min(top, r.top)
    bottom = Math.max(bottom, r.bottom)
  }
  // a figure at the right edge stands beside many lines and belongs to none of them
  for (const img of field.querySelectorAll('img')) if (img.style.display !== 'none' && !img.closest('.dq-side')) take(img.getBoundingClientRect())
  if (open) take(roomRect(open))
  return top === rect.top && bottom === rect.bottom ? rect : { top, bottom, height: bottom - top, left: rect.left, right: rect.right, width: rect.width }
}
// The caret at a graph, a figure or a calculator that has its line for itself: there are no words there to light
function atThing(sel) {
  const { anchorNode: n, anchorOffset: o } = sel
  if (n.nodeType === 1 && [n.childNodes[o - 1], n.childNodes[o]].some((x) => x?.nodeName === 'IMG' && x.classList.contains('dq-own'))) return true
  const line = (n.nodeType === 1 ? n : n.parentElement).closest('.dq-display')
  return Boolean(line && !stripMarks(line.textContent).trim() && [...line.querySelectorAll(':scope > img')].some(isThing))
}
export function attachCaretLine(container, host) {
  const doc = container.ownerDocument
  const band = doc.createElement('div')
  band.className = 'dq-line'
  band.setAttribute('aria-hidden', 'true')
  // in the host, not the container: the editor package owns what is inside the container
  host.classList.add('dq-writing')
  host.appendChild(band)
  let frame = 0
  let away = true
  let came = 0
  const place = () => {
    frame = 0
    const field = container.querySelector('.rich-text-editor')
    if (field) seat(field)
    const inside = host.contains(doc.activeElement)
    // coming in from elsewhere, the band is put on the line at once (the caret can settle a frame later): only
    // later moves glide
    if (inside && away) came = performance.now()
    away = !inside
    if (inside) band.classList.toggle('fresh', performance.now() - came < 150)
    const sel = doc.getSelection()
    if (!field || !sel?.rangeCount || !field.contains(sel.anchorNode) || doc.activeElement === null) return off()
    if ((sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement).closest('.dq-side')) return off() // at a figure at the right edge
    if (atThing(sel)) return off()
    const base = host.getBoundingClientRect()
    const fr = field.getBoundingClientRect()
    let rect = null
    const open = field.querySelector('.math-editor-equation-field.mq-focused')
    if (open) rect = roomRect(open)
    else {
      const r = sel.getRangeAt(0).cloneRange()
      r.collapse(false)
      const rs = r.getClientRects()
      rect = rs[rs.length - 1] || null
      // the caret between two children of an element (right after a formula that just closed, or before one): the
      // line is the one of its neighbour, never the whole element
      if ((!rect || !rect.height) && sel.focusNode?.nodeType === 1) rect = besideCaret(sel.focusNode, sel.focusOffset, doc)
      if (!rect || !rect.height) {
        // an empty line: the element the caret is in
        const n = sel.focusNode?.nodeType === 1 ? sel.focusNode.childNodes[sel.focusOffset] || sel.focusNode : sel.focusNode
        const el = n?.nodeType === 1 ? n : n?.parentElement
        rect = el?.getBoundingClientRect?.() || null
        // an empty field (or a tall block): its first line, never the whole box
        const cs = el && getComputedStyle(el)
        const one = parseFloat(cs?.lineHeight) || 0
        if (rect && one && rect.height > one * 1.5) {
          const t = rect.top + (parseFloat(cs.paddingTop) || 0)
          rect = { top: t, bottom: t + one, height: one, left: rect.left, right: rect.right, width: rect.width }
        }
      }
    }
    if (!rect || !rect.height) return off()
    // the line is as tall as the tallest thing on it (an integral, a fraction), written or still open, so a tall
    // formula never stands out of the band when it closes
    const caret = rect
    rect = tallestOnLine(field, rect, open)
    const fs = getComputedStyle(field)
    const lh = parseFloat(fs.lineHeight) || rect.height
    // a formula that fits in the text line leaves the band as it is, and where it is
    const fits = rect.height <= lh + 0.5
    if (fits) rect = caret
    const h = fits ? lh : rect.height + 6
    const top = rect.top + rect.height / 2 - h / 2 - base.top
    band.style.transform = `translateY(${Math.round(top)}px)`
    // from the text's own edges (the field's padding differs: none on Assembly's paper), with the same 10px of
    // room on each side, so the first letter always starts inside the band
    const padL = parseFloat(fs.paddingLeft) || 0
    const padR = parseFloat(fs.paddingRight) || 0
    band.style.left = Math.round(fr.left - base.left + padL - BAND_ROOM) + 'px'
    // beside a figure at the right edge the line ends where the figure starts
    const mid = rect.top + rect.height / 2
    const sides = [...field.querySelectorAll('.dq-side')].filter((s) => !s.contains(sel.focusNode)).map((s) => s.getBoundingClientRect()).filter((s) => s.top < mid && s.bottom > mid)
    const beside = sides.find((s) => s.left > fr.left + padL + 40)
    // and beside one at the left edge it begins where the figure ends (24px of room, figure.css)
    const from = sides.find((s) => s.left < fr.left + padL + 4 && s.right < fr.right - padR - 40)
    const skip = from ? from.right + 24 - fr.left - padL : 0
    if (skip) band.style.left = Math.round(fr.left - base.left + padL + skip - BAND_ROOM) + 'px'
    // a figure alone on its line has the band just round itself, not an empty strip as tall as the figure beside it
    const alone = [...field.querySelectorAll('img[src*="figure.svg"]')].map((i) => i.getBoundingClientRect()).find((s) => s.top < mid && s.bottom > mid && s.left < fr.left + padL + 4 && caret.right <= s.right + 4)
    band.style.width = Math.round((beside ? beside.left - fr.left - padL : alone ? alone.right - fr.left - padL + BAND_ROOM : fr.width - padL - padR + BAND_ROOM) - skip + BAND_ROOM) + 'px'
    band.style.height = Math.round(h) + 'px'
    band.classList.toggle('math', Boolean(open))
    band.classList.add('on')
    if (open) fade(field, open.getBoundingClientRect(), fr, base, top, h, fs)
    else unfade(field)
  }
  const off = () => {
    band.classList.remove('on')
    unfade(container.querySelector('.rich-text-editor'))
  }
  const later = () => {
    if (!frame) frame = requestAnimationFrame(place)
  }
  onPage(doc, 'selectionchange', '.dq-line', band, later)
  container.addEventListener('focusout', () => setTimeout(later, 0))
  container.addEventListener('input', later, true)
  // also when a formula that just closed gets its own size (writing.js fit) or its picture: the line moves with it
  new MutationObserver((records) => {
    // at once, not in the next frame: the box is never shown at its own height first
    const field = container.querySelector('.rich-text-editor')
    if (field) seat(field)
    later()
    if (host.matches('.dq-tabled, .dq-coded') && !container.querySelector('.math-editor.dq-code')) host.classList.remove('dq-tabled', 'dq-coded')
    // MathQuill moves the caret on every key, which starts its breathing over and made it flash. Each new start picks the
    // breath up where a shared clock is.
    for (const r of records)
      for (const n of r.addedNodes)
        if (n.nodeType === 1 && n.classList.contains('mq-cursor')) n.style.animationDelay = `-${Math.round(performance.now() % BREATH_MS)}ms`
  }).observe(container, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'src'] })
  container.addEventListener('load', later, true)
}

// How far a font's own box reaches over and under the baseline (px), the box a caret in text has. Each font has its own:
// with Inter's numbers for Assembly's serif the band stood 2px too high beside every formula.
const fonts = new Map()
if (typeof document !== 'undefined') document.fonts?.addEventListener?.('loadingdone', () => fonts.clear())
let pen = null
export function fontBox(cs) {
  const key = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
  let box = fonts.get(key)
  if (!box) {
    pen ||= document.createElement('canvas').getContext('2d')
    pen.font = key
    const m = pen.measureText('x')
    box = m.fontBoundingBoxAscent ? { up: m.fontBoundingBoxAscent, down: m.fontBoundingBoxDescent } : textBox(parseFloat(cs.fontSize) || 16)
    fonts.set(key, box)
  }
  return box
}
const textBox = (em) => ({ up: 0.969 * em, down: 0.242 * em }) // Inter
// the baseline a picture of a formula stands on
const baseOf = (img, cs, r) => r.bottom + (parseFloat(cs.verticalAlign) || 0)
// Where the text line of a row starts (its first one), whatever stands on it: words, a formula, one that is open, or
// nothing yet. Null for a row that starts with a picture of another kind.
export function lineTopOf(nodes) {
  for (const n of nodes) {
    // The hidden picture of the open formula. Its style is never asked for: Chrome then loses the caret when the formula
    // closes (the first one of a new document, every time).
    if (n.nodeName === 'IMG' && n.classList.contains('active')) continue
    const el = n.nodeType === 1 ? n : n.parentElement
    let cs = getComputedStyle(el)
    let base = null
    if (n.nodeType === 1 && n.matches('.math-editor-wrapper')) {
      const f = n.querySelector('.math-editor-equation-field')
      base = f && baselineY(f)
      cs = getComputedStyle(n.parentElement)
    } else if (n.nodeName === 'IMG') {
      if (!MATH_SRC.test(n.getAttribute('src') || '') || isThing(n)) return null
      base = baseOf(n, cs, n.getBoundingClientRect())
    } else {
      const range = n.ownerDocument.createRange()
      range.selectNode(n)
      const q = [...range.getClientRects()].find((x) => x.height)
      if (q) base = q.top + fontBox(cs).up
    }
    if (base === null) continue
    const { up, down } = fontBox(cs)
    const lh = parseFloat(cs.lineHeight) || up + down
    return { top: base - up - (lh - up - down) / 2, height: lh }
  }
  return null
}

// The line box of what stands next to a caret that sits between the children of an element: the node before it
// (a formula, the end of a text), else the node after it. Null at a line break or an empty line.
function besideCaret(parent, offset, doc) {
  const box = (n) => {
    if (!n) return null
    if (n.nodeName === 'BR' || (n.nodeType === 1 && /^(DIV|P)$/.test(n.nodeName))) return null
    if (n.nodeType === 3) {
      if (!n.nodeValue.length) return null
      const r = doc.createRange()
      r.selectNodeContents(n)
      const rs = [...r.getClientRects()].filter((q) => q.height)
      return rs.length ? rs[rs.length - 1] : null
    }
    const r = n.getBoundingClientRect?.()
    if (!r || !r.height) return null
    if (n.nodeName !== 'IMG') return r
    // a formula: the text's own box on its baseline (as a caret in the text there gives), so the band keeps its
    // size and place when the writing goes on after the formula
    const cs = getComputedStyle(n)
    const { up, down } = fontBox(cs)
    const baseline = baseOf(n, cs, r)
    return { top: baseline - up, height: up + down, left: r.right, right: r.right, width: 0, bottom: baseline + down }
  }
  // best: a text on the same line, before the caret (past any formulas), so the band is where the caret in that
  // text would put it
  for (let i = Math.min(offset, parent.childNodes.length) - 1; i >= 0; i--) {
    const n = parent.childNodes[i]
    if (n.nodeName === 'IMG') continue
    if (n.nodeType === 3 && n.nodeValue.trim()) {
      const r = box(n)
      const img = parent.childNodes[offset - 1]
      const ir = img?.nodeName === 'IMG' ? img.getBoundingClientRect() : null
      if (r && (!ir || (r.bottom > ir.top && r.top < ir.bottom))) return r
    }
    break
  }
  const before = box(parent.childNodes[offset - 1])
  if (before) return before
  const n = parent.childNodes[offset]
  const after = box(n)
  if (!after || n.nodeType !== 3) return after
  // a text after the caret: its first line, not its last
  const r = doc.createRange()
  r.selectNodeContents(n)
  return [...r.getClientRects()].find((q) => q.height) || null
}

// The open formula takes the room of its picture. MathQuill draws up to 20px taller than MathJax, which moved every line
// under it, so the box hangs out of the line by the difference (margins, style only). Once something is written, the room
// is what a picture of that height usually takes (measured on some twenty formulas).
// base: how far the box's baseline is under its top (baselineOf); it lies on the text's, so a letter stays where it was typed.
// text: the box of the text's font (fontBox)
export function roomFor(H, em, lineHeight, was, base = H / 2 + em / 4, text = textBox(em)) {
  const spare = (lineHeight - text.up - text.down) / 2
  // a hair less than the line, so that rounding never makes the line taller
  const line = { up: text.up + spare - 0.15, down: text.down + spare - 0.15 }
  const depth = H - base
  // exponents and indices fit in the text line; a fraction reaches deeper, a tower of exponents higher
  const room = was && Math.abs(was.H - H) < 0.5 ? was : base < 1.95 * em && depth < em ? line : { up: 0.5 * base + 0.72 * em, down: 0.6 * depth + 0.27 * em }
  // at least the text line, and never so far out that it lies on the line above or below
  const over = 0.75 * em
  const up = Math.max(line.up, room.up, base - over)
  const down = Math.max(line.down, room.down, depth - over)
  return { top: up - base, bottom: down - depth, down }
}
// The baseline of the open formula, from the top of its box. MathQuill's root block cuts what overflows, so the browser
// takes its bottom edge for its baseline; an empty mark put into its first line for a moment tells the real one.
function baselineOf(f, H, s) {
  const root = f.querySelector('.mq-root-block')
  if (!root) return undefined
  const key = `${H} ${root.getElementsByTagName('*').length} ${root.textContent}`
  if (s.key === key) return s.base // also what ends it: the mark itself wakes the observer that calls seat()
  s.key = key
  // a mark makes the browser go through the styles of the whole box twice, so a letter tells it where there is one
  const row = rowBase(root)
  if (row !== null) return (s.base = row - f.getBoundingClientRect().top)
  const mark = f.ownerDocument.createElement('span')
  mark.style.cssText = 'display:inline-block;width:0;height:0'
  root.prepend(mark)
  s.base = mark.getBoundingClientRect().bottom - f.getBoundingClientRect().top
  mark.remove()
  return s.base
}
const seats = new WeakMap()
// where the baseline of the open formula is in the window (live.js puts the calculator's result on it)
export function baselineY(field) {
  const s = seats.get(field.closest('.dq-seat'))
  const H = field.getBoundingClientRect().height
  const base = s && baselineOf(field, H, s)
  return base === undefined || !s ? null : field.getBoundingClientRect().top + base
}
// what the open formula looks like, without its caret and its colours
const said = (f) => `${f.getBoundingClientRect().height} ${f.querySelector('.mq-root-block')?.innerHTML.replace(/<span class="mq-cursor[^>]*>[^<]*<\/span>| ?dq-(?:fn|unit|const|mine|set)\b/g, '')}`
function seat(field) {
  const wrap = field.querySelector('.math-editor-wrapper')
  const box = wrap?.firstElementChild
  const f = box?.querySelector('.math-editor-equation-field')
  const editor = f?.closest('.math-editor')
  if (!editor) return
  // each key wakes this several times: once is enough for what is written
  const old = seats.get(box)
  if (old?.said && old.said === said(f) && box.classList.contains('dq-seat')) return
  dress(f)
  const H = f.offsetParent === null ? 0 : f.getBoundingClientRect().height
  // a formula written as code (an array) or a table has a box of its own kind
  if (!H || editor.matches('.dq-code, .dq-table') || document.documentElement.classList.contains('dq-latex-source')) {
    if (seats.delete(box)) box.classList.remove('dq-seat')
    return
  }
  const cs = getComputedStyle(wrap.parentElement)
  const em = parseFloat(cs.fontSize)
  let s = seats.get(box)
  if (!s) {
    // the hidden picture of the formula still says how tall it was, and how deep under the text's baseline
    const img = wrap.parentElement.querySelector('img.active')
    const h = parseFloat(img?.style.height) * em
    const d = -parseFloat(img?.style.verticalAlign) * em
    s = { was: h && Number.isFinite(d) ? { up: h - d, down: d, H } : null, first: f.textContent }
    seats.set(box, s)
  }
  // as it was opened, the picture says how much room it takes; once something is changed, the letters do
  const base0 = baselineOf(f, H, s)
  const ink = base0 !== undefined && f.textContent !== s.first ? inkOf(f, f.getBoundingClientRect().top + base0) : null
  const r = roomFor(H, em, parseFloat(cs.lineHeight) || 1.75 * em, ink ? { ...ink, H } : s.was, base0, fontBox(cs))
  // a brace and its label reach as deep as they are drawn
  if (f.querySelector('.mq-brace') && !(s.was && Math.abs(s.was.H - H) < 0.5)) {
    const depth = r.down - r.bottom
    r.down = Math.max(r.down, depth - 0.1 * em)
    r.bottom = r.down - depth
  }
  const to = [r.top, r.bottom, -r.down].map((n) => n.toFixed(2) + 'px').join(' ')
  s.said = said(f)
  if (s.to === to && box.classList.contains('dq-seat')) return
  s.to = to
  const [top, bottom, base] = to.split(' ')
  box.style.setProperty('--seat-top', top)
  box.style.setProperty('--seat-bottom', bottom)
  box.style.setProperty('--seat-base', base)
  box.classList.add('dq-seat')
}
// the room an open formula takes in its line: its box without what hangs out
function roomRect(f) {
  const r = f.getBoundingClientRect()
  const s = seats.get(f.closest('.dq-seat'))
  if (!s?.to) return r
  const [up, down] = s.to.split(' ').map(parseFloat)
  return { top: r.top - up, bottom: r.bottom + down, height: r.height + up + down, left: r.left, right: r.right, width: r.width }
}

// The box a formula was written in, as it was the moment before it closed, so the closing can start from there. Relative to
// the editor's host, since closing can scroll the page.
let lastBox = null
function noteBox() {
  const f = document.querySelector('.editor-host .math-editor-equation-field')
  const host = f?.closest('.editor-host')
  if (!host) return
  const table = host.querySelector('.dq-table:not(.dq-table-code) > .dq-grid')
  if (table?.offsetWidth) {
    const box = table.parentElement
    lastTable = { host, w: table.offsetWidth, h: table.offsetHeight, v: box.style.verticalAlign, em: getComputedStyle(table).fontSize }
  }
  const r = f.getBoundingClientRect()
  const h = host.getBoundingClientRect()
  if (r.width && r.height) lastBox = { host, x: r.left - h.left, y: r.top - h.top, w: r.width, h: r.height, em: getComputedStyle(f).fontSize, seat: seats.get(f.closest('.dq-seat'))?.to, base: seats.get(f.closest('.dq-seat'))?.base, at: performance.now() }
}
// the letters of a formula as they were written: the editor takes the box away, and they stay until the picture is here
let lastFace = null
let lastTable = null // the same of a table (tablegrid.js): its room, and the grid itself once it is taken away
function noteFace(n) {
  const grid = lastTable && n.nodeType === 1 && n.querySelector('.dq-table:not(.dq-table-code) > .dq-grid')
  if (grid) Object.assign(lastTable, { grid, at: performance.now() })
  const root = n.nodeType === 1 && n.querySelector('.math-editor-equation-field > .mq-root-block')
  if (!root || n.querySelector('.dq-code, .dq-table')) return
  const face = root.cloneNode(true)
  for (const x of face.querySelectorAll('.mq-cursor, .mq-textarea')) x.remove()
  for (const x of face.querySelectorAll('.mq-hasCursor, .mq-selection')) x.classList.remove('mq-hasCursor', 'mq-selection')
  lastFace = { face, cls: root.parentElement.className, at: performance.now() }
}
if (typeof document !== 'undefined') for (const type of ['keydown', 'pointerdown', 'focusout', 'input']) document.addEventListener(type, noteBox, true)
const reduced = still
const EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)'
// a formula that was just opened: its box comes up softly where the picture was (the same place and size, style.css)
export function rise(field) {
  if (!field?.animate || reduced()) return
  field.animate([{ backgroundColor: 'transparent', offset: 0 }], { duration: 160, easing: EASE })
}
// A formula that was just closed. The open one is drawn as its picture is (mathprint.css), so nothing travels: the picture
// stands in its place at once, the written letters over it go out, and a light no larger than the formula fades.
export async function settle(img) {
  const table = lastTable?.grid && performance.now() - lastTable.at < 500 ? lastTable : null
  lastTable = null
  if (table?.host.contains(img) && MATH_SRC.test(img.getAttribute('src') || '') && !isHere(img)) return stayTable(img, table)
  const written = lastFace && performance.now() - lastFace.at < 500 ? lastFace : null
  lastFace = null
  if (written && lastBox?.host.contains(img) && MATH_SRC.test(img.getAttribute('src') || '') && !isHere(img)) return stay(img, written)
  const from = lastBox && lastBox.host.contains(img) && performance.now() - lastBox.at < 1500 ? lastBox : null
  lastBox = null
  if (!img.animate || reduced()) return
  const face = written && from && letters(from, written)
  if (face) over(face, img, from)
  const src = img.getAttribute('src') || ''
  if (MATH_SRC.test(src)) {
    const m = metricsOf(src)
    apply(img, m && typeof m.then === 'function' ? await Promise.race([m, new Promise((r) => setTimeout(r, 400))]) : m)
  }
  if (!img.complete) await Promise.race([img.decode?.().catch(() => {}), new Promise((r) => setTimeout(r, 300))])
  if (!img.isConnected) return face?.remove()
  if (face) (over(face, img, from), goOut(face, 140))
  light(img)
}
const goOut = (el, duration) => el.animate([{}, { opacity: 0 }], { duration, easing: 'ease-out', fill: 'forwards' }).finished.then(() => el.remove(), () => el.remove())
// the light of a formula that was just closed: on the formula, not on the box it was written in
function light(img) {
  const host = img.closest('.editor-host')
  const r = img.getBoundingClientRect()
  if (!host || !r.width || !r.height) return
  const h = host.getBoundingClientRect()
  const ghost = document.createElement('div')
  ghost.className = 'dq-ghost'
  ghost.setAttribute('aria-hidden', 'true')
  Object.assign(ghost.style, { left: r.left - h.left - 4 + 'px', top: r.top - h.top - 1 + 'px', width: r.width + 8 + 'px', height: r.height + 2 + 'px' })
  host.appendChild(ghost)
  goOut(ghost, 260)
}
// the written letters as a thing of their own over the editor
function letters({ host, em: size, w }, { face, cls }) {
  const el = document.createElement('span')
  el.className = `dq-stay ${cls.replace(/math-editor-equation-field|mq-editable-field|mq-focused/g, '')}`
  el.setAttribute('aria-hidden', 'true')
  el.style.fontSize = size
  el.style.maxWidth = Math.ceil(w) + 'px'
  el.append(face)
  host.appendChild(el)
  return el
}
// puts them on a picture: the same left edge (the box had 7px there), the same baseline
function over(el, img, { host, h, base }) {
  const r = img.getBoundingClientRect()
  const o = host.getBoundingClientRect()
  const low = r.bottom + (parseFloat(getComputedStyle(img).verticalAlign) || 0)
  const at = `translate(${r.left - o.left - 7}px, ${low - o.top - (base ?? h * 0.7)}px)`
  if (el.style.transform !== at) el.style.transform = at
}

// The formula was closed before its picture came: its letters stay where they were written, in the same room, and turn into
// the picture when that is here. Nothing blurs, nothing is empty, and the line does not move until then.
const STAY_MS = 15000
function isHere(img) {
  const src = img.getAttribute('src') || ''
  return img.complete && !isStandIn(img, latexOfSrc(src) || '') && !(metricsOf(src) instanceof Promise)
}
function stayTable(img, { host, grid, w, h, v, em: size }) {
  for (const x of grid.querySelectorAll('.dq-hands, .dq-grid-foot, .dq-tick, .dq-align, .dq-more, .mq-cursor, .mq-textarea')) x.remove()
  grid.className = 'dq-grid dq-grid-stay'
  grid.setAttribute('aria-hidden', 'true')
  grid.style.setProperty('font-size', size, 'important')
  const put = () => {
    const [r, o] = [img.getBoundingClientRect(), host.getBoundingClientRect()]
    grid.style.transform = `translate(${r.left - o.left}px, ${r.top - o.top}px)`
  }
  whileAway(img, { host, room: { w: `${w}px`, h: `${h}px`, v }, el: host.appendChild(grid), put })
}
function stay(img, written) {
  const from = lastBox
  const { host, w, h, seat: room } = from
  lastBox = null
  const [top, bottom, low] = room ? room.split(' ').map(parseFloat) : [0, 0, -h * 0.3] // seat()'s margins
  const el = letters(from, written)
  whileAway(img, { host, room: { w: `${Math.max(4, w - 14)}px`, h: `${h + top + bottom}px`, v: `${low}px` }, el, put: () => over(el, img, from) })
}
// el, what was written, stands in the picture's room until the picture is here
function whileAway(img, { host, room, el, put }) {
  const latex = latexOfSrc(img.getAttribute('src'))
  keepRoom(img, room)
  const hidden = img.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 1e3, iterations: Infinity })
  const t0 = performance.now()
  const step = () => {
    const mine = img.isConnected && host.isConnected && latexOfSrc(img.getAttribute('src') || '') === latex && !img.classList.contains('active')
    const came = mine && isHere(img)
    if (mine && !came && performance.now() - t0 < STAY_MS) {
      put()
      return requestAnimationFrame(step)
    }
    keepRoom(img, null)
    hidden.cancel()
    if (!came || reduced()) return el.remove()
    waitOver(img)
    apply(img, metricsOf(img.getAttribute('src')))
    put()
    goOut(el, 140)
    light(img)
  }
  step()
}
