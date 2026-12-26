// The answer as it is saved and graded, and the guard against formulas lost on the way.
//
// Why this exists: the editor package (rich-text-editor 8.13.0) hands the answer over through a "keep indentation"
// step that sets textContent on every top-level node that follows a <br> and starts with a space. For a text node
// that is harmless. For a <span> (browsers make them when lines are joined or text is pasted) it replaces the
// whole span with its text: every formula in it is gone from what is saved, checked and graded, while the screen
// still shows them. So: no span is ever left in an editor (unwrapSpans, flattenSpans), what the editor hands
// over is compared with what it shows (formulaCount, editorFormulaCount), and a grading only runs on items that
// match the saved answer (sentMatchesSaved).
//
// Shared by the page, the Worker and the local server: the string functions need no DOM.
import { tokenize } from './mdconv.js'
import { stripMarks } from './display.js'
import { isCalcSrc } from './calc.js'
import { tookOf } from './live.js'
import { isFigureSrc, figureOfSrc, toJson as figureJson } from './figure.js'

const attr = (tok, name) => tok.attrs.find(([k]) => k === name)?.[1]
const isFormula = (tok) => tok.t === 'open' && tok.name === 'img' && String(attr(tok, 'src') || '').includes('math.svg')
// spaces and the mark of a centered line (display.js) say nothing: a line that is only moved is the same answer
const squeeze = (s) => stripMarks(s).replace(/[\s\u00a0]+/g, '')

// the LaTeX of every formula in a piece of answer HTML, in order (what extractItems() in app.js sends as math items)
export function formulasOf(html) {
  return tokenize(html)
    .filter(isFormula)
    .map((tok) => attr(tok, 'alt') || '')
}
export const formulaCount = (html) => formulasOf(html).length

// what an answer says, whatever its markup: its text (spaces squeezed out) and its formulas, in order
export function answerSignature(html) {
  const out = []
  for (const tok of tokenize(html)) {
    if (tok.t === 'text') {
      const s = squeeze(tok.v)
      if (!s) continue
      if (out.length && out.at(-1)[0] === 't') out.at(-1)[1] += s
      else out.push(['t', s])
    } else if (isFormula(tok)) out.push(['m', squeeze(attr(tok, 'alt'))])
    else if (tok.t === 'open' && tok.name === 'img') out.push(['i', String(attr(tok, 'src') || '')])
  }
  return JSON.stringify(out)
}

// the answers of a task: [[part id or null, html]]
const answersOf = (task) => (task?.parts?.length ? task.parts.map((p) => [p.id, p.answerHtml || '']) : [[null, task?.answerHtml || '']])

// how many formulas a save takes away from the stored task (0 when none): the sum over the answer and the parts
export function formulasDropped(stored, next) {
  const before = new Map(answersOf(stored))
  let n = 0
  for (const [id, html] of answersOf(next)) {
    if (!before.has(id)) continue
    n += Math.max(0, formulaCount(before.get(id)) - formulaCount(html))
  }
  // a part that is gone took its formulas with it
  const kept = new Set(answersOf(next).map(([id]) => id))
  for (const [id, html] of before) if (!kept.has(id)) n += formulaCount(html)
  return n
}

// Do the items sent for grading hold exactly the formulas of the saved answer? items: the answer's items;
// parts: [{ id, items }] for a task in parts (as gradeParts() returns them).
export function sentMatchesSaved(task, items, parts) {
  const same = (html, list) => {
    const saved = formulasOf(html).map(squeeze)
    const sent = (list || []).filter((i) => i && i.kind === 'math').map((i) => squeeze(i.value))
    return saved.length === sent.length && saved.every((s, i) => s === sent[i])
  }
  if (task?.parts?.length) return task.parts.every((p) => same(p.answerHtml, (parts || []).find((x) => x.id === p.id)?.items))
  return same(task?.answerHtml, items)
}
export const NOT_SAVED = 'The answer on screen is not the saved one yet. Wait for “Saved” and grade again.'

// has the answer changed since this grading? entry: a stored grading (answerSnapshot, partSnapshots)
export function changedSince(entry, task) {
  if (!entry || !task) return false
  if (task.parts?.length) {
    const snaps = entry.partSnapshots
    if (!Array.isArray(snaps)) return false // a grading from before the parts' answers were kept
    if (snaps.length !== task.parts.length) return true
    return task.parts.some((p) => answerSignature(p.answerHtml) !== answerSignature(snaps.find((s) => s.id === p.id)?.answerHtml))
  }
  if (typeof entry.answerSnapshot !== 'string') return false
  return answerSignature(task.answerHtml) !== answerSignature(entry.answerSnapshot)
}
// when the graded answer was saved (older gradings only know when they were made)
export const gradedVersionAt = (entry) => entry?.version?.at || entry?.at || null

// ---------------------------------------------------------------- the editor's own nodes
const STUB = 'math-editor-wrapper' // the open formula's editor lives in a span of this class: never touched
const plainSpans = (root) => [...root.querySelectorAll('span')].filter((s) => !s.closest('.' + STUB))

// Takes every plain <span> out of an editor, keeping what is in it in place (and the caret where it was).
// Returns how many were removed.
export function unwrapSpans(root, selection = null) {
  const spans = plainSpans(root)
  if (!spans.length) return 0
  const range = selection && selection.rangeCount ? selection.getRangeAt(0) : null
  const ends = range && root.contains(range.startContainer) ? [[range.startContainer, range.startOffset], [range.endContainer, range.endOffset]] : null
  // innermost first, so a span's children are final when they move out
  for (const span of spans.reverse()) {
    const parent = span.parentNode
    if (!parent) continue
    const at = [...parent.childNodes].indexOf(span)
    const inside = span.childNodes.length
    for (const end of ends || []) {
      if (end[0] === span) [end[0], end[1]] = [parent, at + end[1]]
      else if (end[0] === parent && end[1] > at) end[1] += inside - 1
    }
    while (span.firstChild) parent.insertBefore(span.firstChild, span)
    parent.removeChild(span)
  }
  if (ends) {
    try {
      const r = root.ownerDocument.createRange()
      r.setStart(ends[0][0], ends[0][1])
      r.setEnd(ends[1][0], ends[1][1])
      selection.removeAllRanges()
      selection.addRange(r)
    } catch {}
  }
  return spans.length
}

// the same for HTML on its way into an editor
export function flattenSpans(html, DOMParserClass = globalThis.DOMParser) {
  const text = String(html ?? '')
  if (!/<span[\s>]/i.test(text)) return text
  const doc = new DOMParserClass().parseFromString(`<!doctype html><body>${text}`, 'text/html')
  unwrapSpans(doc.body)
  return doc.body.innerHTML
}

// the formulas an editor shows: every formula image that has its picture, the one being edited included
export function editorFormulaCount(root) {
  return [...root.querySelectorAll('img')].filter((img) => (img.getAttribute('src') || '').includes('math.svg') && !img.closest('.' + STUB)).length
}

// ---------------------------------------------------------------- what the step check and the grader get
// Answer HTML -> ordered items: text, math (latex from alt), figure (its JSON), image, br
export function extractItems(html, DOMParserClass = globalThis.DOMParser) {
  const doc = new DOMParserClass().parseFromString(`<div>${html || ''}</div>`, 'text/html')
  const items = []
  const walk = (node) => {
    for (const ch of node.childNodes) {
      if (ch.nodeType === 3) {
        // the mark of a centered line is layout, not text: the checker and the grader read the line as written
        const t = stripMarks(ch.textContent).replace(/\u00a0/g, ' ')
        if (t.trim()) items.push({ kind: 'text', value: t })
      } else if (ch.nodeName === 'IMG') {
        const src = ch.getAttribute('src') || ''
        if (src.includes('math.svg')) items.push({ kind: 'math', value: ch.getAttribute('alt') || '', ...(isCalcSrc(src) ? { calc: true } : src.includes('#cas=') ? { cas: tookOf(src) } : {}) })
        else if (isFigureSrc(src)) {
          // a figure (public/figure.js): its JSON, which the grader reads as an exact list of what is drawn
          const f = figureOfSrc(src)
          if (f) items.push({ kind: 'figure', value: figureJson(f) })
        } else items.push({ kind: 'image', value: src })
      } else if (ch.nodeName === 'BR') {
        items.push({ kind: 'br' })
      } else if (ch.nodeType === 1) {
        const block = /^(DIV|P|LI)$/.test(ch.nodeName)
        if (block && items.length && items.at(-1).kind !== 'br') items.push({ kind: 'br' })
        walk(ch)
        if (block) items.push({ kind: 'br' })
      }
    }
  }
  walk(doc.body.firstChild)
  return items
}
