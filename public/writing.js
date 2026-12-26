// Writing answers: how text and formulas sit together, and the LaTeX source beside an editor.
//
// 1. Formulas on the line. A formula is a picture (/math.svg?latex=…) made by MathJax, whose SVG knows its own
//    height and how far it reaches below the baseline (in ex). The <img> forgets both, so a formula used to be
//    centered on the line by eye. fit() reads them once per formula and sets the picture's height and
//    vertical-align in em: the formula's baseline is the text's baseline, and it grows with the text.
//    Only the style of the picture on screen changes; the editor hands over src and alt alone, so nothing of
//    this is saved.
//
// 2. The source beside. toSource(html) turns an answer into semi-LaTeX, one line per line of the answer:
//    text as it is, a formula as $…$, a centered line that is one formula as \[ … \], any other centered line
//    as \begin{center} … \end{center}. The side view shows it, lined up with the line it comes from, and the
//    formula being edited is marked in it. The typesetting (AI compiler) work starts from the same text.
//
// The string functions need no DOM.

import { MARK, runOf, stripMarks } from './display.js'
import { isStandIn, stillWaiting, waitFor, waitOver } from './mathwait.js'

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
const latexOfSrc = (src) => {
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
  return Number.isFinite(h) ? { h, va: Number.isFinite(va) ? va : 0 } : null
}
function metricsOf(src) {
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
// Until 16 Dec 2026 the renderer answered \cline, \multicolumn and "\\ \hline" with its error picture, and that
// answer may be kept for a year by the browser and at the edge under the formula's address. Such a formula is
// asked for under a second address (&v=2), so the picture drawn now is the one shown.
const REDRAWN = /\\(?:cline|multicolumn|hline)(?![a-zA-Z])/
export const freshSrc = (src, alt) => {
  if (!MATH_SRC.test(src) || /[?&]v=\d/.test(src)) return src
  return REDRAWN.test(alt || latexOfSrc(src) || '') ? src.replace(/(?=#|$)/, '&v=2') : src
}
export function fitOne(img) {
  let src = img.getAttribute('src') || ''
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
export function fit(root) {
  if (root?.nodeName === 'IMG') return fitOne(root)
  root?.querySelectorAll?.('img').forEach(fitOne)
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
  new MutationObserver((list) => {
    for (const r of list) {
      if (r.type === 'attributes') {
        if (r.target.nodeName === 'IMG' && r.attributeName === 'class') stillWaiting(r.target, latexOfSrc(r.target.getAttribute('src')) || '')
        if (r.attributeName === 'src') fitOne(r.target)
        // the picture of a formula that was being edited shows again: the formula was just closed
        else if (r.target.nodeName === 'IMG' && ` ${r.oldValue || ''} `.includes(' active ') && !r.target.classList.contains('active')) settle(r.target)
        // a formula opens: its box appears where its picture was
        else if (r.target.nodeName === 'IMG' && !` ${r.oldValue || ''} `.includes(' active ') && r.target.classList.contains('active')) requestAnimationFrame(() => rise(doc.querySelector('.editor-host .math-editor-equation-field')))
      } else {
        const added = [...r.addedNodes].filter((n) => n.nodeType === 1)
        added.forEach(fit)
        // one formula put back into an editor where the caret is: it was just closed
        if (added.length === 1 && added[0].nodeName === 'IMG' && r.target.closest?.('.rich-text-editor')?.contains(doc.activeElement)) settle(added[0])
      }
    }
  }).observe(doc.body, { childList: true, subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ['src', 'class'] })
}

// ---------------------------------------------------------------- the source beside an editor
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
// LaTeX with its commands, braces and scripts told apart
const paintLatex = (t) =>
  esc(t).replace(/(\\[a-zA-Z]+|\\.)|([{}])|([\^_])/g, (m, cmd, brace, script) =>
    cmd ? `<span class="tx-cmd">${cmd}</span>` : brace ? `<span class="tx-brace">${brace}</span>` : `<span class="tx-op">${script}</span>`,
  )

// The live lines of an editor: the top-level nodes of the field, split at <br> and at blocks.
function liveLines(field) {
  const out = []
  let cur = []
  const end = () => {
    out.push(cur)
    cur = []
  }
  for (const n of field.childNodes) {
    if (n.nodeName === 'BR') {
      cur.push(n)
      end()
    } else if (n.nodeType === 1 && /^(DIV|P)$/.test(n.nodeName)) {
      if (cur.length) end()
      cur.push(n)
      end()
    } else cur.push(n)
  }
  if (cur.length) end()
  return out
}
// the open formula: its LaTeX as typed so far
const openLatex = (wrap) => wrap.querySelector('[data-latex]')?.getAttribute('data-latex') ?? wrap.querySelector('.math-editor-latex-field')?.value ?? ''

// the narrowest page column (px) that still holds the answer and its LaTeX side by side: a task, a document
const STACK = 840
const STACK_DOC = 900
const OPEN = '\u0000open' // stands for the open formula in a line while it is edited
// a live line -> { line, open, wrap }: text, formulas and the open formula, read from the nodes themselves
function renderLine(nodes) {
  const line = { parts: [], display: false }
  let wrap = null
  const text = (t) => {
    if (runOf(t).includes(MARK)) line.display = true
    t = stripMarks(t).replace(/\u00a0/g, ' ')
    if (t) line.parts.push({ text: t })
  }
  const walk = (n) => {
    if (n.nodeType === 3) return text(n.data)
    if (n.nodeType !== 1) return
    if (n.classList.contains('math-editor-wrapper')) {
      wrap = n
      return line.parts.push({ latex: OPEN })
    }
    if (n.nodeName === 'IMG') {
      if (n.classList.contains('active')) return // the picture of the open formula, hidden while it is edited
      const latex = MATH_SRC.test(n.getAttribute('src') || '') ? n.getAttribute('alt') || latexOfSrc(n.getAttribute('src')) : null
      return line.parts.push(latex != null ? { latex } : { text: '[image]' })
    }
    if (n.classList.contains('dq-display')) line.display = true
    n.childNodes.forEach(walk)
  }
  nodes.forEach(walk)
  return { line, open: Boolean(wrap), wrap }
}

function paintLine(line, openWrap) {
  const solo = line.display && line.parts.filter((p) => p.latex != null || p.text.trim()).length === 1 && line.parts.some((p) => p.latex != null)
  const formula = (p) => {
    const isOpen = p.latex === OPEN
    const t = isOpen ? openLatex(openWrap) : p.latex
    const body = `${paintLatex(t)}${isOpen ? '<span class="tx-caret"></span>' : ''}`
    return solo
      ? `<span class="tx-f${isOpen ? ' open' : ''}"><span class="tx-d">\\[</span> ${body} <span class="tx-d">\\]</span></span>`
      : `<span class="tx-f${isOpen ? ' open' : ''}"><span class="tx-d">$</span>${body}<span class="tx-d">$</span></span>`
  }
  let inner = line.parts.map((p) => (p.latex != null ? formula(p) : esc(p.text))).join('')
  if (line.display && !solo && inner.trim()) inner = `<span class="tx-d">\\begin{center}</span> ${inner} <span class="tx-d">\\end{center}</span>`
  return inner || '<span class="tx-empty"> </span>'
}

// What a selection in the source column puts on the clipboard: the LaTeX and the words alone, a line per line.
// The marks that only frame a formula in the column ($ … $, \[ … \], \begin{center}) and the caret stay behind.
export function sourceCopy(fragment) {
  const box = fragment.ownerDocument.createElement('div')
  box.appendChild(fragment)
  box.querySelectorAll('.tx-d, .tx-caret').forEach((n) => n.remove())
  const lines = box.querySelectorAll('.dq-source-line')
  return (lines.length ? [...lines] : [box]).map((l) => l.textContent.replace(/\u00a0/g, ' ').trim()).join('\n')
}

// One listener on the page for everything of a kind that each editor has one of (its LaTeX column, its line band). A
// listener per editor would keep every answer that was ever opened in memory.
const shared = new WeakMap() // document -> event and selector -> (element -> what it does)
function onPage(doc, type, sel, el, fn) {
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

// container: the element the editor was made in (mountEditor). The source column is made next to it and
// kept in step while it is shown (the page shows it when :root has the class dq-source-side).
export function attachSource(container, host) {
  const doc = container.ownerDocument
  const aside = doc.createElement('div')
  aside.className = 'dq-source'
  aside.setAttribute('aria-label', 'LaTeX of this answer')
  aside.innerHTML = '<div class="dq-source-lines"></div>'
  host.classList.add('has-source')
  host.appendChild(aside)
  const box = aside.firstChild
  const field = () => container.querySelector('.rich-text-editor')
  let frame = 0
  let tries = 0
  const shown = () => doc.documentElement.classList.contains('dq-source-side') && aside.offsetParent !== null
  // two columns need room: in a narrow page the LaTeX goes under the answer (measured on the page's column, whose
  // width does not depend on which of the two layouts is on)
  const view = host.closest('.editor-view') || host.parentElement
  const fit = () => host.classList.toggle('dq-stack', view.clientWidth < (doc.body.classList.contains('doc-open') ? STACK_DOC : STACK))
  const draw = () => {
    frame = 0
    fit()
    const f = field()
    if (!f || !shown()) {
      // switched on but not laid out yet (the page is still opening): look again shortly
      if (aside.isConnected && doc.documentElement.classList.contains('dq-source-side') && tries++ < 20) setTimeout(later, 100)
      return
    }
    tries = 0
    const ls = liveLines(f)
    let html = ''
    const rows = []
    for (const nodes of ls) {
      const { line, open, wrap } = renderLine(nodes)
      rows.push({ nodes })
      html += `<div class="dq-source-line${open ? ' open' : ''}${line.display ? ' display' : ''}">${paintLine(line, wrap)}</div>`
    }
    box.innerHTML = html
    // each source line starts level with its line in the answer (never above the end of the line before it)
    rows.forEach((r, i) => {
      const el = box.children[i]
      const range = doc.createRange()
      range.setStartBefore(r.nodes[0])
      range.setEndAfter(r.nodes[r.nodes.length - 1])
      const rects = [...range.getClientRects()].filter((q) => q.height > 0)
      if (!rects.length) return
      const want = Math.min(...rects.map((q) => q.top))
      const gap = want - el.getBoundingClientRect().top
      if (gap > 0) el.style.marginTop = gap + 'px'
    })
  }
  const later = () => {
    if (!frame) frame = requestAnimationFrame(draw)
  }
  new MutationObserver(later).observe(container, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['data-latex', 'src'] })
  container.addEventListener('input', later, true)
  container.addEventListener('keyup', later, true)
  const sizes = new ResizeObserver(() => (aside.isConnected ? later() : sizes.disconnect()))
  sizes.observe(host)
  sizes.observe(view)
  sizes.observe(aside) // it is drawn when it shows: hidden, it has no size
  // a formula in the source opens that formula in the answer
  aside.addEventListener('mousedown', (e) => {
    const lineEl = e.target.closest('.dq-source-line')
    const fEl = e.target.closest('.tx-f')
    if (!lineEl || !fEl) return
    e.preventDefault()
    const i = [...box.children].indexOf(lineEl)
    const k = [...lineEl.querySelectorAll('.tx-f')].indexOf(fEl)
    const nodes = liveLines(field())[i] || []
    const imgs = nodes.flatMap((n) => (n.nodeName === 'IMG' ? [n] : n.nodeType === 1 ? [...n.querySelectorAll('img')] : []))
    imgs[k]?.click()
  })
  aside.addEventListener('copy', (e) => {
    const sel = doc.getSelection()
    if (!sel.rangeCount || sel.isCollapsed || !e.clipboardData) return
    e.clipboardData.setData('text/plain', sourceCopy(sel.getRangeAt(0).cloneContents()))
    e.preventDefault()
  })
  onPage(doc, 'dq-source-side', '.dq-source', aside, later)
  later()
  return { redraw: later }
}

// ---------------------------------------------------------------- the line being written
// A soft band behind the line the caret is on, in place of a ring around the whole field: where you write is
// what stands out. It sits behind the text (the field is see-through) and follows the caret.
const BAND_ROOM = 10
// While a formula is open, the few letters nearest to it on its line step back a little: a mask on the field, solid
// everywhere except on that line, where it thins towards the formula over about five letters on each side (and is
// solid again on the formula itself). Three layers that do not overlap (above the line, the line, below it), so
// no mask compositing is needed (Safari). Style only: what is saved is the field's content.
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
    const beside = [...field.querySelectorAll('.dq-side')].map((s) => s.getBoundingClientRect()).find((s) => s.top < mid && s.bottom > mid && s.left > fr.left + padL + 40)
    band.style.width = Math.round((beside ? beside.left - fr.left - padL : fr.width - padL - padR + BAND_ROOM) + BAND_ROOM) + 'px'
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
    // the formula caret breathes (style.css). MathQuill moves it on every key, and a moved element starts its
    // animation over: the caret flashed full on and faded again. Each new start picks the breath up where a clock
    // shared by all of them is, so the breathing flows on through the typing.
    for (const r of records)
      for (const n of r.addedNodes)
        if (n.nodeType === 1 && n.classList.contains('mq-cursor')) n.style.animationDelay = `-${Math.round(performance.now() % BREATH_MS)}ms`
  }).observe(container, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'src'] })
  container.addEventListener('load', later, true)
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
    const fs = parseFloat(getComputedStyle(n).fontSize) || 16
    const depth = -parseFloat(n.style.verticalAlign) || 0
    const baseline = r.bottom - (n.style.verticalAlign.endsWith('em') ? depth * fs : 0)
    return { top: baseline - 0.969 * fs, height: 1.211 * fs, left: r.right, right: r.right, width: 0, bottom: baseline + 0.242 * fs }
  }
  // best: a text on the same line, before the caret (past any formulas), so the band is where the caret in that
  // text would put it
  for (let i = offset - 1; i >= 0; i--) {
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

// The open formula takes the room of its picture. The formula box is drawn by another engine (MathQuill) than the
// picture (MathJax), up to 20px taller for the same formula, and every line under it moved by the difference when a
// formula opened, and back when it closed. The box hangs out of the line by that difference instead (margins, style
// only): the line keeps the height the picture gave it. Once something is written, the room is what the picture of a
// formula of this height usually takes: a short one fits in the text line, a tall one needs more.
// base: how far the box's own baseline is under its top (baselineOf). It lies on the text's baseline, so a letter stays
// where it was typed when an exponent or a fraction comes beside it. The sizes are measured on some twenty formulas.
export function roomFor(H, em, lineHeight, was, base = H / 2 + em / 4) {
  const spare = (lineHeight - 1.211 * em) / 2
  // a hair less than the line, so that rounding never makes the line taller
  const line = { up: 0.969 * em + spare - 0.15, down: 0.242 * em + spare - 0.15 }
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
function seat(field) {
  const wrap = field.querySelector('.math-editor-wrapper')
  const box = wrap?.firstElementChild
  const f = box?.querySelector('.math-editor-equation-field')
  const editor = f?.closest('.math-editor')
  if (!editor) return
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
    s = { was: h && Number.isFinite(d) ? { up: h - d, down: d, H } : null }
    seats.set(box, s)
  }
  const r = roomFor(H, em, parseFloat(cs.lineHeight) || 1.75 * em, s.was, baselineOf(f, H, s))
  const to = [r.top, r.bottom, -r.down].map((n) => n.toFixed(2) + 'px').join(' ')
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

// The box a formula was written in, as it was the moment before it closed (a key, a click, the focus leaving), so
// the closing can start from there. Kept relative to the editor's host: closing can scroll the page (the symbol
// bar goes), and the host scrolls with what is in it.
let lastBox = null
function noteBox() {
  const f = document.querySelector('.editor-host .math-editor-equation-field')
  const host = f?.closest('.editor-host')
  if (!host) return
  const r = f.getBoundingClientRect()
  const h = host.getBoundingClientRect()
  if (r.width && r.height) lastBox = { host, x: r.left - h.left, y: r.top - h.top, w: r.width, h: r.height, at: performance.now() }
}
if (typeof document !== 'undefined') for (const type of ['keydown', 'pointerdown', 'focusout', 'input']) document.addEventListener(type, noteBox, true)
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)'
// a formula that was just opened: its box comes up softly where the picture was (the same place and size, style.css)
export function rise(field) {
  if (!field?.animate || reduced()) return
  field.animate([{ backgroundColor: 'transparent', offset: 0 }], { duration: 160, easing: EASE })
}
// a formula that was just closed settles into its line: the box it was written in shrinks onto the picture and
// fades, and the picture comes out of the box. The picture waits, hidden, for its own measures and pixels, so it
// never shows a frame at the last formula's size.
export async function settle(img) {
  const from = lastBox && lastBox.host.contains(img) && performance.now() - lastBox.at < 1500 ? lastBox : null
  lastBox = null
  if (!img.animate || reduced()) return
  const host = img.closest('.editor-host')
  const hold = img.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 600 })
  let ghost = null
  if (from && host) {
    ghost = document.createElement('div')
    ghost.className = 'dq-ghost'
    ghost.setAttribute('aria-hidden', 'true')
    Object.assign(ghost.style, { left: from.x + 'px', top: from.y + 'px', width: from.w + 'px', height: from.h + 'px' })
    host.appendChild(ghost)
  }
  const src = img.getAttribute('src') || ''
  if (MATH_SRC.test(src)) {
    const m = metricsOf(src)
    if (m && typeof m.then === 'function') apply(img, await Promise.race([m, new Promise((r) => setTimeout(r, 400))]))
  }
  if (!img.complete) await Promise.race([img.decode?.().catch(() => {}), new Promise((r) => setTimeout(r, 300))])
  hold.cancel()
  if (!img.isConnected || !host) return ghost?.remove()
  const r = img.getBoundingClientRect()
  const h = host.getBoundingClientRect()
  const to = { x: r.left - h.left, y: r.top - h.top, w: r.width, h: r.height }
  // the dark theme draws formulas light with a filter of its own: it stays on under the glow
  const own = getComputedStyle(img).filter
  const glow = `${own === 'none' ? '' : own + ' '}drop-shadow(0 0 5px var(--formula-glow))`
  if (!from || !to.w || !to.h) {
    ghost?.remove()
    img.animate([{ opacity: 0.4, filter: glow }, { opacity: 1, filter: own }], { duration: 240, easing: EASE })
    return
  }
  // the picture starts at the box's place and about its size (the box adds its padding around the formula)
  const dx = from.x + from.w / 2 - (to.x + to.w / 2)
  const dy = from.y + from.h / 2 - (to.y + to.h / 2)
  const k = Math.min(1.25, Math.max(0.8, Math.sqrt(((from.w - 14) * (from.h - 2)) / (to.w * to.h)) || 1))
  img.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${k})`, opacity: 0.5, filter: glow }, { transform: 'none', opacity: 1, filter: own }], { duration: 240, easing: EASE })
  const pad = { x: to.x - 7, y: to.y - 1, w: to.w + 14, h: to.h + 2 }
  ghost
    .animate([{}, { left: pad.x + 'px', top: pad.y + 'px', width: pad.w + 'px', height: pad.h + 'px', opacity: 0 }], { duration: 240, easing: EASE, fill: 'forwards' })
    .finished.then(() => ghost.remove(), () => ghost.remove())
}
