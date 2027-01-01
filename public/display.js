// Centered lines in the editors: Tab centers the line the caret is on, Tab again puts it back.
// Stored: the editor package drops every tag and attribute of ours, so a centered line is one whose first character is
// MARK (U+2063, invisible, zero width). To the editor it is text, so it survives saves, undo, copy and Drive.
// Shown: normalize() keeps each marked line in a <div class="dq-display"> in an editor, and displayBlocks() does the same
// to a string of HTML. The string functions need no DOM.

import { PICTURE_TAG, isPicture, sizeOfPicture } from './picfile.js'

export const MARK = '⁣'
export const CLASS = 'dq-display'
// Assembly marks a heading, a line of a placed part and its caption the same way. A line starts with a run of marks, at
// most one of each kind, and its block gets a class per mark.
export const HEAD = '\u2062'
export const PART = '\u2061'
export const CAP = '\u2064'
// A line that holds a figure can stand at the right edge, with the lines after it beside it. The mark means that only
// on a line with a figure (sideHolds): anywhere else it is taken out.
export const SIDE = '\u2060'
// Both marks on one line: a figure at the left edge, with the next lines beside it
export const LEFT = SIDE + MARK
export const KINDS = { [SIDE]: 'dq-side', [MARK]: CLASS, [HEAD]: 'dq-heading', [PART]: 'dq-part', [CAP]: 'dq-cap' }
const CLASSES = Object.values(KINDS)
const ANY = /[\u2060-\u2064]/
// The size of a heading stands right behind its mark, as two invisible characters (base 14: the last two of the sixteen
// belong to emoji). A heading without them has the usual size. The unit is a pixel of a document whose text is 17.
const SIZED = '\u2062[\ufe00-\ufe0d]{2}'
const ANY_G = new RegExp(`${SIZED}|[\\u2060-\\u2064]`, 'g')
const SIZED_AT = new RegExp(`^${SIZED}`)
export const HEAD_SIZE = 21
export const HEAD_SIZES = [10, 96]
const sizeMark = (n) => (n === HEAD_SIZE ? '' : String.fromCharCode(0xfe00 + Math.floor(n / 14), 0xfe00 + (n % 14)))
export const headSize = (n) => Math.max(HEAD_SIZES[0], Math.min(HEAD_SIZES[1], Math.round(Number(n)) || HEAD_SIZE))
export const headMark = (n) => HEAD + sizeMark(headSize(n))
// the size a run of marks gives its line (0: none of its own)
export function sizeOf(run) {
  const i = String(run ?? '').indexOf(HEAD)
  const at = i < 0 ? '' : run.slice(i)
  return SIZED_AT.test(at) ? headSize((at.charCodeAt(1) - 0xfe00) * 14 + at.charCodeAt(2) - 0xfe00) : 0
}
const isMark = (ch) => ch !== undefined && ch in KINDS
// the marks a text starts with (each kind once, in the order they stand)
export function runOf(text) {
  const s = String(text ?? '')
  let i = 0
  while (i < s.length && isMark(s[i]) && !s.slice(0, i).includes(s[i])) i += s[i] === HEAD && SIZED_AT.test(s.slice(i, i + 3)) ? 3 : 1
  return s.slice(0, i)
}
export const classesOf = (run) => [...run].filter(isMark).map((ch) => KINDS[ch])
const hasOurClass = (el) => CLASSES.some((c) => el.classList.contains(c))
const OURS = CLASSES.map((c) => '.' + c).join(', ')
const STUB = 'math-editor-wrapper' // the open formula's editor lives in a span of this class: never moved

export const stripMarks = (s) => String(s ?? '').replace(ANY_G, '')

// ---------------------------------------------------------------- showing stored HTML
// every tag with its quoted attribute values: a "<br>" inside an <img alt="..."> is never read as a tag of its own
const TAG = /<\/?([a-zA-Z][a-zA-Z0-9]*)(?:"[^"]*"|'[^']*'|[^'">])*>/g
const BREAKS = new Set(['br', 'div', 'p', 'li', 'ul', 'ol', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th', 'blockquote', 'pre', 'hr'])

// Things (graphs, figures, calculators) that share a centered line stand in a row, as high as the lowest of them. A
// thing alone on its line gets a class, so that the <br> behind it ends that line and opens no empty one.
export const ROW = 'dq-row'
export const OWN = 'dq-own'
export const PIC = 'dq-pic'
// A calculation of one line beside words or formulas is a part of that line. One with more lines, or a table, keeps its own.
export const FLOWS = 'dq-in'
const ONE_LINE = /math\.svg\?latex=(?!%5Cbegin%7Barray%7D)[^"&]*&(?:amp;)?calc=/i
const flows = (img) => ONE_LINE.test(img.getAttribute('src') || '')
export const MOST_IN_ROW = 3
// the size a figure has with all the room it wants, read from its address (null: no figure)
export function sizeOfSrc(src) {
  if (isPicture(src)) return sizeOfPicture(src)
  const m = String(src || '').match(/figure\.svg\?f=([^"'\s>]*)/)
  try {
    const f = JSON.parse(decodeURIComponent(m[1].replace(/&amp;/g, '&')))
    const [w, h] = f.crop ? [f.crop[2], f.crop[3]] : [f.w * 24 + 28, f.h * 24 + 28]
    return w > 0 && h > 0 ? [w * (f.k || 1), h * (f.k || 1)] : null
  } catch {
    return null
  }
}
// the widths of the figures in a row that give them one height; they shrink together where there is less room
export function rowWidths(srcs) {
  const sizes = srcs.map(sizeOfSrc)
  const high = Math.min(...sizes.filter(Boolean).map((s) => s[1]))
  return sizes.map((s) => (s ? Math.round((s[0] / s[1]) * high) : 0))
}
// the things of a line that holds nothing else (null when it does)
function thingsIn(text) {
  const tags = text.match(/<img\b(?:"[^"]*"|'[^']*'|[^'">])*>/gi) || []
  return tags.length && tags.every((t) => FIGURE_TAG.test(t) || isTableTag(t)) && !tags.reduce((s, t) => s.replace(t, ''), text).replace(/&nbsp;|<\/?span>/g, ' ').trim() ? tags : null
}
const rowHtml = (tags) => {
  const wide = rowWidths(tags.map((t) => t.match(/\bsrc="([^"]*)"/i)?.[1]))
  return tags.map((t, i) => dressed(t, wide[i])).join('')
}
// a thing's tag with its class and width, for the eye only
function dressed(tag, wide, own = false, inLine = false) {
  const pic = PICTURE_TAG.test(tag)
  const cls = [pic && PIC, own && OWN, inLine && ONE_LINE.test(tag) && FLOWS].filter(Boolean).join(' ')
  const w = wide || (pic && sizeOfPicture(tag.match(/\bsrc="([^"]*)"/i)?.[1])?.[0])
  return cls || w ? tag.replace(/^<img/i, `<img${cls ? ` class="${cls}"` : ''}${w ? ` style="width:${w}px"` : ''}`) : tag
}
const IMG = /<img\b(?:"[^"]*"|'[^']*'|[^'">])*>/gi
const dressPictures = (text, inLine = false) => (PICTURE_TAG.test(text) || inLine ? text.replace(IMG, (t) => dressed(t, 0, false, inLine)) : text)

const DRAWN_TAG = /<img\b[^>]*\bsrc="[^"]*(?:figure\.svg\?f=|math\.svg\?latex=[^"]*&(?:amp;)?calc=)/i
// a picture somebody added (picfile.js) stands in the text as a figure does
const FIGURE_TAG = { test: (s) => DRAWN_TAG.test(s) || PICTURE_TAG.test(s) }

const isTableTag = (t) => TABLE.test(t.match(/\bsrc="([^"]*)"/i)?.[1]?.replace(/&amp;/g, '&') || '')

// Stored (and already sanitised) HTML -> the same HTML with every marked line in a <div class="dq-display">.
// Only text between whole tags is ever wrapped, so the result holds the same tags and attributes as what came in.
export function displayBlocks(html) {
  const s = String(html ?? '')
  if (!ANY.test(s) && !FIGURE_TAG.test(s)) return s
  let out = ''
  let last = 0
  const line = (text, brk) => {
    const things = /<img/i.test(text) ? thingsIn(stripMarks(text)) : null
    const run = things || FIGURE_TAG.test(text) ? runOf(text) : runOf(text).replace(LEFT, '').replace(SIDE, '')
    if (run) {
      const row = run === MARK && things?.length > 1
      out += `<div class="${classesOf(run).join(' ')}${row ? ' ' + ROW : ''}"${sizeOf(run) ? ` style="--hs:${sizeOf(run)}"` : ''}>${run}${row ? rowHtml(things) : dressPictures(stripMarks(text), !things && !run.includes(SIDE))}</div>`
      if (!/^<br/i.test(brk)) out += brk // the block ends the line: its <br> is not shown twice
    } else out += (things?.length === 1 && FIGURE_TAG.test(text) ? dressed(things[0], 0, true) : dressPictures(stripMarks(text), things?.length !== 1)) + brk
  }
  for (const m of s.matchAll(TAG)) {
    if (!BREAKS.has(m[1].toLowerCase())) continue
    line(s.slice(last, m.index), m[0])
    last = m.index + m[0].length
  }
  line(s.slice(last), '')
  return out
}

// ---------------------------------------------------------------- lines of an editor
const isBr = (n) => n.nodeName === 'BR'
const isBlock = (n) => n.nodeType === 1 && (n.nodeName === 'DIV' || n.nodeName === 'P') && !n.classList.contains(STUB)
const isStub = (n) => n.nodeType === 1 && n.classList.contains(STUB)
const holdsStub = (n) => isStub(n) || (n.nodeType === 1 && Boolean(n.querySelector('.' + STUB)))
const indexOf = (n) => [...n.parentNode.childNodes].indexOf(n)

// What a block holds, in order: lines ({ nodes, br }: the nodes of one line and the <br> that ends it, if any)
// and child blocks ({ block }). A <br> that only closes the block is no line of its own.
function segments(block) {
  const out = []
  let cur = []
  for (const n of block.childNodes) {
    if (isBr(n)) {
      out.push({ nodes: cur, br: n })
      cur = []
    } else if (isBlock(n)) {
      if (cur.length) out.push({ nodes: cur, br: null })
      cur = []
      out.push({ block: n })
    } else cur.push(n)
  }
  if (cur.length) out.push({ nodes: cur, br: null })
  return out
}

// the first thing a line shows: its first text node that has text, or the first formula, picture or open formula
function lead(nodes) {
  for (const n of nodes) {
    if (n.nodeType === 3) {
      if (n.data.length) return n
    } else if (n.nodeType === 1) {
      if (n.nodeName === 'IMG' || isStub(n)) return n
      const inner = lead(n.childNodes)
      if (inner) return inner
    }
  }
  return null
}
const markOf = (line) => {
  const l = lead(line.nodes)
  return l && l.nodeType === 3 && isMark(l.data[0]) ? l : null
}
// the marks a line starts with ('' when it has none)
const runOfLine = (line) => runOf(markOf(line)?.data || '')
// a calculator's window (public/calc.js) stands in the text as a figure does
const FIGURE = /(?:^|\/)(?:figure\.svg\?f=|math\.svg\?latex=[^"]*&calc=)/
// A table (an array and nothing else) can be laid out like a figure where it has a line for itself. In words it is a formula.
const TABLE = /^(?:[^?]*\/)?math\.svg\?latex=%5Cbegin%7Barray%7D(?:(?!%5Cend%7Barray%7D).)*%5Cend%7Barray%7D(?:[&#]|$)/i
const isTable = (n) => n?.nodeType === 1 && n.nodeName === 'IMG' && TABLE.test(n.getAttribute('src') || '')
const isFigure = (n) => n?.nodeType === 1 && n.nodeName === 'IMG' && (FIGURE.test(n.getAttribute('src') || '') || isPicture(n.getAttribute('src')))
const picturesIn = (n) => (n.nodeName === 'IMG' ? [n] : n.nodeType === 1 ? [...n.querySelectorAll('img')] : [])
// what stands apart from the words of its line
const isApart = (n) => isFigure(n) && !flows(n)
const holdsFigure = (line) => aloneIn(line) || line.nodes.some((n) => picturesIn(n).some(isApart))
// the things of a line that holds nothing else
function aloneIn(line) {
  const full = line.nodes.filter(says)
  return full.length && full.every((n) => isFigure(n) || isTable(n)) ? full : null
}
const lineHoldsStub = (line) => line.nodes.some(holdsStub)

// every block of an editor, innermost first, and never one inside an open formula
const blocksOf = (root) => [...root.querySelectorAll('div, p')].filter((b) => isBlock(b) && !b.closest('.' + STUB)).reverse()

// the block's classes follow the marks its line starts with
function setKinds(el, run) {
  const want = classesOf(run)
  let changed = false
  for (const c of CLASSES) {
    const on = want.includes(c)
    if (el.classList.contains(c) === on) continue
    el.classList.toggle(c, on)
    changed = true
  }
  if (changed && !el.getAttribute('class')) el.removeAttribute('class')
  const size = sizeOf(run) ? String(sizeOf(run)) : ''
  if (el.style.getPropertyValue('--hs') !== size) {
    size ? el.style.setProperty('--hs', size) : el.style.removeProperty('--hs')
    if (!el.getAttribute('style')) el.removeAttribute('style')
    changed = true
  }
  return changed
}

// ---------------------------------------------------------------- the caret, kept through a move
function saveSelection(root, selection) {
  if (!selection || !selection.rangeCount) return null
  const r = selection.getRangeAt(0)
  if (!root.contains(r.startContainer) || !root.contains(r.endContainer)) return null
  // in a text node: the node and the offset. Between nodes: the node that follows (null at the end of parent)
  const point = (node, offset) => (node.nodeType === 3 ? { node, offset } : { parent: node, child: node.childNodes[offset] || null })
  return { points: [point(r.startContainer, r.startOffset), point(r.endContainer, r.endOffset)], moved: false }
}
function restoreSelection(saved, selection, doc) {
  if (!saved || !saved.moved) return
  const at = (p) => {
    if (p.node) return [p.node, Math.min(p.offset, p.node.data.length)]
    if (p.child && p.child.parentNode) return [p.child.parentNode, indexOf(p.child)]
    return [p.parent, p.parent.childNodes.length]
  }
  try {
    const r = doc.createRange()
    r.setStart(...at(saved.points[0]))
    r.setEnd(...at(saved.points[1]))
    selection.removeAllRanges()
    selection.addRange(r)
  } catch {}
}

// Moves one line of `from` into the block `el` (which is placed by the caller). The <br> that ended the line
// goes away, since the block ends it now; an empty line keeps it, so the block has a height.
function moveLine(line, el, from, last, saved) {
  for (const n of line.nodes) el.appendChild(n)
  if (line.br) {
    if (line.nodes.length) line.br.remove()
    else el.appendChild(line.br)
  }
  if (!saved) return
  saved.moved = true
  for (const p of saved.points) {
    if (p.node || p.parent !== from) continue
    // the caret sat at the end of this line: in front of its <br>, or at the very end of the block
    if ((line.br && p.child === line.br && line.nodes.length) || (!p.child && last && !line.br)) {
      p.parent = el
      p.child = null
    }
  }
}

// ---------------------------------------------------------------- one editor, kept in shape
// A block of several lines with a marked one is taken apart, one block per line. The line with an open formula stays where
// it is (moving it would close the formula); the others move around it.
function tidyBlock(b, saved) {
  const segs = segments(b)
  const lines = segs.filter((s) => s.nodes)
  if (segs.length <= 1 && lines.length === segs.length) return setKinds(b, lines.length === 1 ? runOfLine(lines[0]) : '')
  const was = b.classList.contains(CLASS)
  if (!hasOurClass(b) && !lines.some(markOf)) return false // an ordinary block of the browser's: left alone
  if (!lines.length) return setKinds(b, '')
  const keep = lines.find(lineHoldsStub) || lines.at(-1)
  const at = segs.indexOf(keep)
  const doc = b.ownerDocument
  const out = (s, before, last) => {
    let el = s.block
    if (!el) {
      el = doc.createElement('div')
      if (markOf(s)) setKinds(el, runOfLine(s))
      b.parentNode.insertBefore(el, before)
      moveLine(s, el, b, last, saved)
    } else {
      b.parentNode.insertBefore(el, before)
      if (saved) saved.moved = true
    }
  }
  segs.slice(0, at).forEach((s) => out(s, b, false))
  const after = b.nextSibling
  segs.slice(at + 1).forEach((s, i, list) => out(s, after, i === list.length - 1))
  // a formula opened on a new line from a centered line (Enter in a formula) is centered as well
  const follows = was && lineHoldsStub(keep) && !markOf(keep)
  if (follows) b.insertBefore(doc.createTextNode(MARK), keep.nodes[0])
  setKinds(b, follows ? MARK : runOfLine(keep))
  return true
}

// marked lines that lie loose in the editor get a block of their own
function tidyRoot(root, saved) {
  const segs = segments(root)
  let changed = false
  segs.forEach((s, i) => {
    if (!s.nodes || !markOf(s) || lineHoldsStub(s)) return
    const el = root.ownerDocument.createElement('div')
    setKinds(el, runOfLine(s))
    root.insertBefore(el, s.nodes[0])
    moveLine(s, el, root, i === segs.length - 1, saved)
    changed = true
  })
  return changed
}

// a mark anywhere but at the start of its line means nothing: it is taken out (lines that were joined, a paste)
function stripStrays(root) {
  const leads = new Set()
  let changed = false
  for (const b of [root, ...blocksOf(root)])
    for (const s of segments(b)) {
      const mark = s.nodes && markOf(s)
      if (!mark) continue
      leads.add(mark)
      // half a size, left by whatever deleted the other half
      const run = runOf(mark.data)
      const half = run.endsWith(HEAD) ? /^[\ufe00-\ufe0d]+/.exec(mark.data.slice(run.length))?.[0].length : 0
      if (half) {
        mark.deleteData(run.length, half)
        changed = true
      }
      const at = run.indexOf(SIDE)
      if (at < 0 || holdsFigure(s)) continue
      // the figure that stood at the right is gone: an ordinary line again
      mark.deleteData(at, run.startsWith(LEFT, at) ? 2 : 1)
      changed = true
      if (!lead(s.nodes) && !s.br) mark.after(root.ownerDocument.createElement('br'))
    }
  const walker = root.ownerDocument.createTreeWalker(root, 4) // text nodes
  const texts = []
  for (let n = walker.nextNode(); n; n = walker.nextNode()) if (ANY.test(n.data) && !n.parentElement.closest('.' + STUB)) texts.push(n)
  for (const t of texts) {
    const from = leads.has(t) ? runOf(t.data).length : 0
    for (let i = t.data.length - 1; i >= from; i--) {
      if (!isMark(t.data[i])) continue
      t.deleteData(i, SIZED_AT.test(t.data.slice(i, i + 3)) ? 3 : 1) // deleteData keeps a caret in this node where it was
      changed = true
    }
  }
  return changed
}

// Puts an editor in shape: every marked line in a centered block of its own, no other block centered, no stray
// mark. Changes nothing when it is in shape already. Returns whether anything changed.
export function normalize(root, selection = null) {
  if (!ANY.test(root.textContent) && !root.querySelector(OURS)) {
    dress(root)
    return false
  }
  const saved = saveSelection(root, selection)
  let changed = stripStrays(root)
  for (const b of blocksOf(root)) if (b.parentNode) changed = tidyBlock(b, saved) || changed
  changed = tidyRoot(root, saved) || changed
  restoreSelection(saved, selection, root.ownerDocument)
  dress(root)
  return changed
}

// Classes and widths of the things in an editor. They are for the eye only: the editor package saves src and alt.
function dress(root) {
  // a box with something at its edge is as tall as that (figure.css)
  for (const b of root.parentNode?.querySelectorAll('.dq-sided') || []) if (![...b.children].some((c) => c.classList.contains(KINDS[SIDE]))) b.classList.remove('dq-sided')
  for (const s of root.querySelectorAll('.' + KINDS[SIDE])) if (!s.parentNode.classList.contains('dq-sided')) s.parentNode.classList.add('dq-sided')
  const things = [...root.querySelectorAll('img')].filter(canMove)
  if (!things.length && !root.querySelector('.' + ROW)) return
  const rows = new Set()
  const own = new Set()
  const inLine = new Set()
  for (const l of things.length ? linesOf(root) : []) {
    const run = runOfLine(l)
    if (l.things?.length > 1 && run === MARK) {
      rows.add(l.block)
      const wide = rowWidths(l.things.map((i) => i.getAttribute('src')))
      l.things.forEach((img, i) => wide[i] && img.style.width !== wide[i] + 'px' && (img.style.width = wide[i] + 'px'))
    } else if (l.things?.length === 1 && !run && isFigure(l.things[0])) own.add(l.things[0])
    else if ((!l.things || (l.things.length > 1 && !run)) && !run.includes(SIDE)) for (const n of l.nodes) for (const i of picturesIn(n)) if (flows(i)) inLine.add(i)
  }
  for (const b of root.querySelectorAll('.' + ROW)) if (!rows.has(b)) b.classList.remove(ROW)
  for (const b of rows) if (!b.classList.contains(ROW)) b.classList.add(ROW)
  for (const img of things) {
    if (img.classList.contains(OWN) !== own.has(img)) img.classList.toggle(OWN, own.has(img))
    if (img.classList.contains(FLOWS) !== inLine.has(img)) img.classList.toggle(FLOWS, inLine.has(img))
    const src = img.getAttribute('src')
    const pic = isPicture(src)
    if (img.classList.contains(PIC) !== pic) img.classList.toggle(PIC, pic)
    if (rows.has(img.parentNode)) continue
    const wide = pic && sizeOfPicture(src) ? sizeOfPicture(src)[0] + 'px' : ''
    if (img.style.width !== wide && sizeOfSrc(src)) img.style.width = wide
  }
}

// ---------------------------------------------------------------- moving things (public/placing.js)
// The lines of an editor from top to bottom: { block, nodes, br, run, things }. things: the graphs, figures and
// calculators of a line that holds nothing else, null for a line of words or an empty one.
export function linesOf(root) {
  const out = []
  const walk = (b) => {
    for (const s of segments(b)) {
      if (s.block) {
        walk(s.block)
        continue
      }
      out.push({ ...s, block: b, run: runOfLine(s), things: aloneIn(s) })
    }
  }
  walk(root)
  return out
}
export const isThing = isFigure
export const canMove = (n) => isFigure(n) || isTable(n)

// Moves the thing `img`: to a line of its own in front of `before` (a line of linesOf, null: at the end) with the mark
// `run` ('' at the left, MARK in the middle, SIDE at the right), or into the row of `beside` ({ img, after }).
export function moveThing(root, img, { before = null, run = '', beside = null }) {
  const doc = root.ownerDocument
  const lines = linesOf(root)
  const from = lines.find((l) => l.nodes.includes(img))
  if (!from || beside?.img === img) return false
  if (!beside && before && before.nodes.includes(img)) before = lines[lines.findIndex((l) => l.nodes.includes(img)) + 1] || null
  const next = before && lines.find((l) => (before.nodes[0] ? l.nodes[0] === before.nodes[0] : l.br === before.br))
  // where the new line goes: in front of the first node of the next one, or of the block of its own that it has
  let ref = next ? next.nodes[0] || next.br : null
  if (next && next.block !== root && !ref.previousSibling) ref = next.block
  const spot = doc.createComment('')
  if (beside) {
    const to = lines.find((l) => l.nodes.includes(beside.img))
    if (!to?.things || (to !== from && to.things.length >= MOST_IN_ROW)) return false
    // the line it joins stands in the middle
    const mark = markOf(to)
    if (mark) mark.data = MARK + stripMarks(mark.data)
    else to.nodes[0].before(doc.createTextNode(MARK))
    beside.after ? beside.img.after(spot) : beside.img.before(spot)
  } else if (ref) ref.before(spot)
  else {
    const last = lines.at(-1)
    if (last && last !== from && !last.br && last.block === root && last.nodes.some(says)) root.append(doc.createElement('br'))
    root.append(spot)
  }
  const alone = from.things?.length === 1 // words that shared its line stay
  const box = from.block
  if (alone) {
    for (const n of from.nodes) if (n !== img) n.remove()
    from.br?.remove()
  }
  spot.before(img)
  if (!beside) {
    if (run) img.before(doc.createTextNode(run))
    img.after(doc.createElement('br'))
  }
  spot.remove()
  if (alone && box !== root && !box.childNodes.length) box.remove()
  normalize(root, doc.getSelection())
  return true
}
// the mark of the line a thing stands on, changed in its place
export function placeThing(root, img, run) {
  const line = linesOf(root).find((l) => l.nodes.includes(img))
  if (!line?.things || line.things.length > 1) return false
  const mark = markOf(line)
  if (mark) mark.data = run + stripMarks(mark.data)
  else if (run) line.nodes[0].before(root.ownerDocument.createTextNode(run))
  if (mark && !mark.data) mark.remove()
  normalize(root, root.ownerDocument.getSelection())
  return true
}

// ---------------------------------------------------------------- the caret and the mark
// whether a text node is the first thing on its line (nothing but empty text between it and the line's start)
function startsLine(t) {
  for (let n = t; n; n = n.parentNode) {
    for (let p = n.previousSibling; p; p = p.previousSibling) {
      if (isBr(p) || isBlock(p)) return true
      if (p.nodeType === 3 ? p.data.length : true) return false
    }
    if (!n.parentNode || isBlock(n.parentNode) || n.parentNode.classList?.contains('rich-text-editor')) return true
  }
  return true
}
// the marked text node the caret stands in front of, if it does
function markAhead(node, offset) {
  if (!node) return null
  // in front of the marks, or between two of them: a marked text node counts only when it starts its line
  if (node.nodeType === 3) return offset < runOf(node.data).length && startsLine(node) ? node : null
  const c = node.childNodes[offset]
  if (c && c.nodeType === 3 && isMark(c.data[0]) && startsLine(c)) return c
  if (c && c.nodeType === 1 && hasOurClass(c)) return markOf({ nodes: [...c.childNodes] })
  return null
}

// The caret never rests in front of the mark (text typed there would push the mark off the start of its line).
export function keepCaretAfterMark(root, selection) {
  if (!selection || !selection.rangeCount || !root.contains(selection.anchorNode)) return false
  if (selection.isCollapsed) {
    const t = markAhead(selection.anchorNode, selection.anchorOffset)
    if (!t) return false
    selection.collapse(t, runOf(t.data).length)
    return true
  }
  return false
}

// Before something is typed or deleted: a selection that starts in front of a mark and ends on the same line
// starts behind the mark instead, so replacing a whole centered line leaves it centered.
function guardInput(root, selection) {
  if (keepCaretAfterMark(root, selection) || !selection || !selection.rangeCount || selection.isCollapsed) return
  const r = selection.getRangeAt(0)
  if (!root.contains(r.startContainer)) return
  const t = markAhead(r.startContainer, r.startOffset)
  const block = t?.parentElement?.closest(OURS)
  if (!t || !block || !block.contains(r.endContainer)) return
  if (r.endContainer === t && r.endOffset <= runOf(t.data).length) return // only the mark is selected: deleting it is the point
  const next = root.ownerDocument.createRange()
  next.setStart(t, runOf(t.data).length)
  next.setEnd(r.endContainer, r.endOffset)
  selection.removeAllRanges()
  selection.addRange(next)
}

// the line the caret is on: { block, nodes, br, before } (before: where a node goes to start this line)
function lineAt(root, node, offset) {
  while (node !== root && node.nodeType === 1 && (isBr(node) || node.nodeName === 'IMG')) {
    offset = indexOf(node)
    node = node.parentNode
  }
  let child = null
  let block = node
  if (node.nodeType === 3) {
    child = node
    block = node.parentNode
  }
  while (block !== root && !isBlock(block)) {
    child = block
    block = block.parentNode
  }
  const kids = [...block.childNodes]
  const i = child ? kids.indexOf(child) : Math.min(offset, kids.length)
  const edge = (n) => isBr(n) || isBlock(n)
  let start = i
  while (start > 0 && !edge(kids[start - 1])) start--
  let end = i
  while (end < kids.length && !edge(kids[end])) end++
  return { block, nodes: kids.slice(start, end), br: end < kids.length && isBr(kids[end]) ? kids[end] : null, before: kids[start] || null }
}

// Puts the mark `ch` on the caret's line, or takes it off. Headings and captions take no other mark. Returns false when
// the caret is not in this editor's text (the key is then the browser's).
export function toggleKind(root, selection, ch) {
  if (!selection || !selection.rangeCount || !isMark(ch)) return false
  const r = selection.getRangeAt(0)
  const node = r.startContainer
  if (!root.contains(node) || (node.nodeType === 1 ? node : node.parentElement).closest('.' + STUB)) return false
  const doc = root.ownerDocument
  const line = lineAt(root, node, r.startOffset)
  const mark = markOf(line)
  const run = mark ? runOf(mark.data) : ''
  if (run.includes(ch)) {
    mark.deleteData(run.indexOf(ch), ch === HEAD && sizeOf(run) ? 3 : 1)
    // a line that held nothing else: it keeps its height with a <br>, as the browser's own empty lines do
    if (!mark.data.length && !lead(line.nodes)) {
      const br = line.br || line.block.insertBefore(doc.createElement('br'), mark.nextSibling)
      mark.remove()
      selection.collapse(br.parentNode, indexOf(br))
    }
  } else if (ch !== HEAD && (run.includes(HEAD) || run.includes(CAP))) {
    return true // a heading or a caption stays what it is
  } else if (mark) {
    if (ch === HEAD) mark.replaceData(0, run.length, HEAD)
    else mark.insertData(run.length, ch)
  } else {
    const first = line.nodes[0]
    if (first && first.nodeType === 3) first.insertData(0, ch)
    else {
      const t = doc.createTextNode(ch)
      line.block.insertBefore(t, line.before)
      if (!lead(line.nodes)) selection.collapse(t, 1) // an empty line: the caret waits behind the mark
    }
  }
  normalize(root, selection)
  keepCaretAfterMark(root, selection)
  return true
}
// The line the caret is on as a heading of that size: a heading keeps its words, any other line becomes one.
export function sizeHeading(root, selection, size) {
  const line = caretLine(root, selection)
  if (!line) return false
  if (!runOfLine(line).includes(HEAD) && !toggleKind(root, selection, HEAD)) return false
  const mark = markOf(caretLine(root, selection))
  const run = mark ? runOf(mark.data) : ''
  if (!run.includes(HEAD)) return false
  const at = run.indexOf(HEAD) + 1
  if (sizeOf(run)) mark.deleteData(at, 2)
  const own = headMark(size).slice(1)
  if (own) mark.insertData(at, own)
  normalize(root, selection)
  keepCaretAfterMark(root, selection)
  return true
}
// the heading the caret is in: { size, block }, or null
export function headingAt(root, selection) {
  const line = caretLine(root, selection)
  const run = line ? runOfLine(line) : ''
  return run.includes(HEAD) ? { size: sizeOf(run) || HEAD_SIZE, block: line.block } : null
}

// Tab takes a figure alone: when the caret is beside it or in words on its line, <br>s make it (or the words) a line of
// its own first.
const says = (n) => (n.nodeType === 3 ? stripMarks(n.data).trim() !== '' : true)
function figureAlone(root, selection) {
  if (!selection?.rangeCount) return
  const { startContainer: node, startOffset: offset } = selection.getRangeAt(0)
  if (!root.contains(node) || (node.nodeType === 1 ? node : node.parentElement).closest('.' + STUB)) return
  const { nodes } = lineAt(root, node, offset)
  if (!nodes.some(isApart) || nodes.filter(says).length < 2) return
  // where the caret is among them: in words, or in a gap, where the figure in front of it is meant, else the next one
  const isIn = nodes.findIndex((n) => n === node || n.contains(node))
  let at = isIn
  if (isIn < 0 || !says(nodes[isIn])) {
    const gap = isIn < 0 ? nodes.filter((n) => n.parentNode === node && indexOf(n) < offset).length : isIn
    const side = (from, step) => {
      let i = from
      while (nodes[i] && !says(nodes[i])) i += step
      return i
    }
    const [a, b] = [side(gap - 1, -1), side(isIn < 0 ? gap : gap + 1, 1)]
    at = isApart(nodes[a]) ? a : isApart(nodes[b]) ? b : nodes[a] ? a : b
  }
  let [from, to] = [at, at]
  if (!isApart(nodes[at])) {
    while (nodes[from - 1] && !isApart(nodes[from - 1])) from--
    while (nodes[to + 1] && !isApart(nodes[to + 1])) to++
  }
  // a centered line that is divided: every piece keeps its place in the middle
  const run = runOf(markOf({ nodes })?.data || '')
  const doc = root.ownerDocument
  const cut = (before) => {
    before.parentNode.insertBefore(doc.createElement('br'), before)
    if (run) before.parentNode.insertBefore(doc.createTextNode(run), before)
  }
  if (nodes.slice(to + 1).some(says)) cut(nodes[to + 1])
  if (nodes.slice(0, from).some(says)) cut(nodes[from])
  // the caret stands in the piece that is meant
  if (isApart(nodes[at])) selection.collapse(nodes[at].parentNode, indexOf(nodes[at]) + 1)
}

// Tab: the line the caret is on becomes centered, or goes back to the left when it is. A figure has one more place:
// from the middle it goes to the right edge, with the lines after it beside it, and from there back to the left.
export function toggleLine(root, selection) {
  figureAlone(root, selection)
  const line = caretLine(root, selection)
  const run = line && holdsFigure(line) ? runOfLine(line) : ''
  if (run.includes(LEFT)) toggleKind(root, selection, MARK)
  if (run.includes(SIDE)) return toggleKind(root, selection, SIDE)
  if (!run.includes(MARK)) return toggleKind(root, selection, MARK)
  markOf(line).replaceData(run.indexOf(MARK), 1, SIDE)
  normalize(root, selection)
  keepCaretAfterMark(root, selection)
  return true
}
function caretLine(root, selection) {
  if (!selection?.rangeCount) return null
  const r = selection.getRangeAt(0)
  const at = r.startContainer
  if (!root.contains(at) || (at.nodeType === 1 ? at : at.parentElement).closest('.' + STUB)) return null
  return lineAt(root, at, r.startOffset)
}

// Writing goes on beside a figure at the right, never under it in its narrow column, and under a row, never in it: when the caret stands at the
// figure, it moves to a new line after it first. Returns whether it moved.
export function writeBeside(root, selection) {
  if (!selection?.isCollapsed) return false
  const line = caretLine(root, selection)
  const side = line?.block
  if (!line || !holdsFigure(line) || side === root || !(runOfLine(line).includes(SIDE) || side.classList.contains(ROW))) return false
  const doc = root.ownerDocument
  const next = side.nextSibling
  let br = next && isBr(next) ? next : null // an empty line waits there already
  if (next && isBlock(next) && !next.classList.length && next.childNodes.length === 1 && isBr(next.firstChild)) br = next.firstChild
  if (!br) side.after((br = doc.createElement('br')))
  // a figure at the edge ends no line: words that stand right before it would go on in the new ones. These get a block.
  const before = side.previousSibling
  if (br.parentNode === side.parentNode && before && !isBr(before) && !isBlock(before)) {
    const line = doc.createElement('div')
    br.before(line)
    line.appendChild(br)
  }
  selection.collapse(br.parentNode, indexOf(br))
  return true
}
// Backspace at the start of the line under such a figure would pull that line in under the figure: the caret goes to
// the figure instead (one more press takes the figure). Returns whether it did.
export function backToFigure(root, selection) {
  if (!selection?.isCollapsed) return false
  const line = caretLine(root, selection)
  if (!line || runOfLine(line)) return false
  const r = selection.getRangeAt(0)
  const before = root.ownerDocument.createRange()
  if (line.before) before.setStartBefore(line.before)
  else before.setStart(line.block, line.block.childNodes.length)
  before.setEnd(r.startContainer, r.startOffset)
  if (before.toString() || before.cloneContents().querySelector('img')) return false
  const first = line.before
  const prev = first?.previousSibling || (line.block !== root && (!first || !first.previousSibling) ? line.block.previousSibling : null)
  if (prev?.nodeType !== 1 || !prev.classList.contains(KINDS[SIDE])) return false
  const img = [...prev.querySelectorAll('img')].filter(canMove).at(-1)
  if (!img) return false
  selection.collapse(img.parentNode, indexOf(img) + 1)
  return true
}

// Between two pictures Chrome's Backspace takes nothing: with the first one selected it does
function betweenPictures(selection) {
  if (!selection?.isCollapsed) return
  const { anchorNode: at, anchorOffset: n } = selection
  const [before, after] = [at?.childNodes[n - 1], at?.childNodes[n]]
  if (before?.nodeName === 'IMG' && after?.nodeName === 'IMG') selection.setBaseAndExtent(at, n - 1, at, n)
}

// Backspace at the start of a sized heading takes the heading off, as it does with an unsized one. Done here whole: with
// only the size taken away before the browser deletes, Safari still deletes at the old place, two letters further on.
function dropHeading(root, selection) {
  if (!selection?.isCollapsed) return false
  const { anchorNode: t, anchorOffset: n } = selection
  if (t?.nodeType !== 3 || !root.contains(t) || !startsLine(t)) return false
  const run = runOf(t.data)
  return Boolean(sizeOf(run)) && n === run.length && toggleKind(root, selection, HEAD)
}

// ---------------------------------------------------------------- wiring an editor
const fieldOf = (node) => (node?.nodeType === 1 ? node : node?.parentElement)?.closest?.('.rich-text-editor') || null
let watching = false
const carets = new WeakMap() // an editor -> where the caret was in it last
function watchCaret(doc) {
  if (watching) return
  watching = true
  doc.addEventListener('selectionchange', () => {
    const sel = doc.getSelection()
    const root = fieldOf(sel?.anchorNode)
    if (!root) return
    if (!root.dataset.dqComposing) keepCaretAfterMark(root, sel)
    if (sel.rangeCount) carets.set(root, sel.getRangeAt(0).cloneRange())
  })
}
// Tab while the editor has the focus always stays in it. When the selection is lost or lies elsewhere on the page, the
// line is the one the caret was on last.
function tabLine(root, selection) {
  if (toggleLine(root, selection)) return true
  const last = carets.get(root)
  if (!last || !root.contains(last.startContainer)) return false
  selection.removeAllRanges()
  selection.addRange(last)
  return toggleLine(root, selection)
}
const press = (node, key, keyCode, init = {}) => node.dispatchEvent(new KeyboardEvent('keydown', { key, code: key, keyCode, which: keyCode, bubbles: true, cancelable: true, ...init }))

// container: the element the editor was made in. Keeps its lines in shape and handles Tab. step(): called before Tab
// changes a line, so that what was done just before it stays a step of its own for undo.
export function attach(container, { step = () => {} } = {}) {
  const doc = container.ownerDocument
  const field = () => container.querySelector('.rich-text-editor')
  const report = () => field()?.dispatchEvent(new InputEvent('input', { bubbles: true }))
  let composing = false
  let runs = 0
  const tidy = () => {
    const el = field()
    if (!el || composing) return
    // in shape after one pass: a second pass changes nothing. The count only stops a loop that should not exist.
    if (runs > 30) return
    if (normalize(el, doc.getSelection())) {
      if (!runs++) setTimeout(() => (runs = 0), 0)
    }
  }
  new MutationObserver(tidy).observe(container, { childList: true, subtree: true, characterData: true })
  container.addEventListener('compositionstart', () => {
    composing = true
    const el = field()
    if (el) el.dataset.dqComposing = '1'
  })
  container.addEventListener('compositionend', () => {
    composing = false
    const el = field()
    if (el) delete el.dataset.dqComposing
    tidy()
  })
  container.addEventListener(
    'keydown',
    (e) => {
      const el = field()
      if (!el || e.target !== el) return
      if (e.isComposing) {
        // an accent that waits for its letter: Tab ends it, and must not leave the answer
        if (e.key === 'Tab' && !e.shiftKey) e.preventDefault()
        return
      }
      const sel = doc.getSelection()
      const mod = e.ctrlKey || e.metaKey
      // a letter (also one that is put together: a dead key, a phone's keyboard), or Ctrl+E for a formula. AltGr types too
      const writes = e.getModifierState?.('AltGraph') || !mod ? e.key.length === 1 || ['Dead', 'Process', 'Unidentified'].includes(e.key) : e.key.toLowerCase() === 'e'
      if (writes) writeBeside(el, sel)
      if (mod || e.altKey) return
      if (e.key === 'Backspace' && backToFigure(el, sel)) return e.preventDefault()
      if (e.key === 'Backspace') betweenPictures(sel)
      if (e.key === 'Tab' && !e.shiftKey) {
        e.preventDefault() // whatever comes of it, the key never takes the focus out of the answer
        if (e.repeat) return
        step()
        if (tabLine(el, sel)) report()
      } else if (e.key === 'Enter' && sel?.isCollapsed && sel.anchorNode?.nodeType === 1 && sel.anchorNode.classList.contains(ROW)) {
        // the browser loses the caret at the end of a row: the new line is opened here, over it or under it
        e.preventDefault()
        const row = sel.anchorNode
        const line = doc.createElement('div')
        line.append(doc.createElement('br'))
        if ([...row.childNodes].slice(0, sel.anchorOffset).some(canMove)) {
          row.after(line)
          sel.collapse(line, 0)
        } else row.before(line)
        report()
      } else if (e.key === 'Enter' && !e.shiftKey && sel?.rangeCount && sel.isCollapsed) {
        // Enter at the very start of a heading: the heading moves down as it is and an empty line opens above it
        // (the browser would leave an empty heading behind and turn the words into plain text)
        const n = sel.focusNode
        if (n?.nodeType !== 3 || !el.contains(n) || !startsLine(n)) return
        const run = runOf(n.data)
        const block = n.parentElement?.closest('.' + KINDS[HEAD])
        if (!run.includes(HEAD) || sel.focusOffset > run.length || !block || !el.contains(block) || !stripMarks(block.textContent).trim()) return
        e.preventDefault()
        block.before(doc.createElement('br'))
        report()
      } else if (e.key === 'ArrowLeft' && sel?.rangeCount) {
        // from just behind the mark, one press goes to the end of the line above: the mark is stepped over here
        const n = sel.focusNode
        if (n?.nodeType === 3 && sel.focusOffset > 0 && sel.focusOffset === runOf(n.data).length && startsLine(n) && el.contains(n)) {
          // the browser counts a sized mark as two characters: over all of it at once
          if (sizeOf(runOf(n.data))) e.shiftKey ? sel.extend(n, 0) : sel.collapse(n, 0)
          else sel.modify(e.shiftKey ? 'extend' : 'move', 'backward', 'character')
        }
      }
    },
    true,
  )
  // Tab in an open formula belongs to the formula box, then to a shown result (live.js). One nobody used ends the
  // formula and centers its line. An empty formula is opened again, in the middle.
  container.addEventListener('keydown', (e) => {
    const el = field()
    const stub = e.target.closest?.('.' + STUB)
    if (e.key !== 'Tab' || e.defaultPrevented || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || !el || !stub || !el.contains(stub)) return
    e.preventDefault()
    if (e.isComposing || e.repeat) return
    const empty = !(stub.querySelector('.math-editor-latex-field')?.value ?? 'x').trim()
    press(e.target, 'Escape', 27)
    if (stub.isConnected) return // it did not close: it stays as it is
    // centering is a step of its own for undo, after the closing (public/edithistory.js hears of that in a microtask)
    queueMicrotask(() => {
      if (doc.activeElement !== el) el.focus({ preventScroll: true })
      press(el, 'Tab', 9)
      if (empty) setTimeout(() => press(el, 'e', 69, { code: 'KeyE', ctrlKey: true }), 0)
    })
  })
  container.addEventListener('paste', (e) => field()?.contains(e.target) && writeBeside(field(), doc.getSelection()), true)
  container.addEventListener(
    'beforeinput',
    (e) => {
      const el = field()
      if (!el || e.target !== el || composing) return
      guardInput(el, doc.getSelection())
      if (/^delete.*Backward$/.test(e.inputType) && dropHeading(el, doc.getSelection())) {
        e.preventDefault()
        report()
      }
    },
    true,
  )
  watchCaret(doc)
}

// A formula's LaTeX without the spaces at its ends. A space typed in a formula is "\ ", and trim() alone left its
// backslash behind: "x\pm\ " became "x\pm\", which nothing can draw.
export function trimTex(tex) {
  let s = String(tex ?? '').trim()
  while (/\\+$/.exec(s)?.[0].length % 2) s = s.slice(0, -1).trimEnd()
  return s
}
