// Search across task content: titles, sources, statements, answers and guidelines; formulas count as their LaTeX. Case and
// accents do not matter, every word has to occur, "quoted words" go together. Shared by every side.

import { titlesOf } from './titles.js'
import { sealedRef } from './sealed.js'

export const FIELDS = ['title', 'titleOther', 'source', 'prompt', 'promptFi', 'answer', 'guidelines']
export const FIELD_LABEL = { title: 'Title', titleOther: 'Title', source: 'Source', prompt: 'Statement', promptFi: 'Statement (FI)', answer: 'Answer', guidelines: 'Marking guidelines' }
const WEIGHT = { title: 10, titleOther: 10, source: 4, prompt: 2, promptFi: 2, answer: 1, guidelines: 1 }

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" }
const decode = (s) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (m, e) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1))
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m
    }
    return ENT[e.toLowerCase()] ?? m
  })

// the text of an editor's HTML: formulas as $LaTeX$, pictures left out, a new line for each line break or block
export function htmlText(html) {
  let s = String(html || '')
  s = s.replace(/<img\b[^>]*>/gi, (tag) => {
    const src = /\bsrc="([^"]*)"/i.exec(tag)?.[1] || ''
    const m = /[?&]latex=([^&"]*)/.exec(decode(src))
    if (!m) return ' '
    let latex = ''
    try {
      latex = decodeURIComponent(m[1].replace(/\+/g, ' '))
    } catch {
      latex = m[1]
    }
    return ` $${latex}$ `
  })
  s = s.replace(/<br\s*\/?>|<\/(div|p|li|h\d|tr)>/gi, '\n').replace(/<[^>]*>/g, '')
  return decode(s).replace(/[\u2060-\u2064\ufe00-\ufe0d]/g, '').replace(/[ \t ]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim()
}

const titleOther = (t) => {
  const x = titlesOf(t) || {}
  return [...new Set([x.en, x.fi])].filter((s) => s && s !== t.title).join(' · ')
}
// what search needs of a task
export function searchDoc(task) {
  const parts = Array.isArray(task.parts) ? task.parts : []
  const join = (main, key) =>
    [htmlText(main), ...parts.map((p) => (p[key] && htmlText(p[key]) ? `${p.label}) ${htmlText(p[key])}` : ''))].filter(Boolean).join('\n')
  return {
    id: task.id,
    updatedAt: task.updatedAt || '',
    title: task.title || '',
    titleOther: titleOther(task), // the title in the other language (public/titles.js)
    source: task.source || '',
    prompt: join(task.promptHtml, 'promptHtml'),
    promptFi: join(task.promptHtmlFi, 'promptHtmlFi'),
    answer: join(task.answerHtml, 'answerHtml'),
    guidelines: sealedRef(task.guidelines) ? '' : String(task.guidelines || ''),
  }
}

// lower case without accents, one UTF-16 unit for one (so positions in the folded text are positions in the text)
const foldCache = new Map()
export function fold(s) {
  let out = ''
  for (const ch of String(s ?? '')) {
    let f = foldCache.get(ch)
    if (f === undefined) {
      const base = ch.normalize('NFD')[0].toLowerCase()
      f = base.length === ch.length ? base : ch.toLowerCase().length === ch.length ? ch.toLowerCase() : ch
      if (foldCache.size < 5000) foldCache.set(ch, f)
    }
    out += f
  }
  return out
}

// A text folded once is kept: the sidebar asks for every text of the notebook at each key.
const foldedTexts = new Map()
function folded(s) {
  if (!s) return ''
  let f = foldedTexts.get(s)
  if (f === undefined) {
    if (foldedTexts.size > 20000) foldedTexts.clear()
    foldedTexts.set(s, (f = fold(s)))
  }
  return f
}

// the words of a query; "quoted words" stay together
export function parseQuery(q) {
  const terms = []
  for (const m of String(q || '').matchAll(/"([^"]+)"|(\S+)/g)) {
    const t = fold((m[1] ?? m[2]).trim()).replace(/\s+/g, ' ')
    if (t && !terms.includes(t)) terms.push(t)
  }
  return terms
}

// whether every word is somewhere in it: what matchDoc would find something for
export const hasAll = (doc, terms) => terms.every((term) => FIELDS.some((f) => folded(doc[f]).includes(term)))
// null when a word is missing; otherwise a score and, per field, where the words are ([start, end] in the text)
export function matchDoc(doc, terms) {
  if (!terms.length) return { score: 0, hits: {} }
  const hits = {}
  let score = 0
  const found = new Set()
  for (const f of FIELDS) {
    const text = folded(doc[f])
    if (!text) continue
    const list = []
    for (const term of terms) {
      let i = text.indexOf(term)
      let n = 0
      while (i >= 0 && n < 50) {
        list.push([i, i + term.length])
        found.add(term)
        n++
        i = text.indexOf(term, i + term.length)
      }
      if (n) score += WEIGHT[f] * Math.min(n, 5)
    }
    if (list.length) hits[f] = merge(list)
  }
  if (found.size < terms.length) return null
  return { score, hits }
}

function merge(list) {
  list.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const out = []
  for (const r of list) {
    const last = out.at(-1)
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1])
    else out.push([...r])
  }
  return out
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

// HTML of the text with the hits marked
export function markHtml(text, hits = [], from = 0, to = text.length) {
  let out = ''
  let at = from
  for (const [s, e] of hits) {
    if (e <= from || s >= to) continue
    const a = Math.max(s, from)
    const b = Math.min(e, to)
    out += esc(text.slice(at, a)) + `<mark>${esc(text.slice(a, b))}</mark>`
    at = b
  }
  return out + esc(text.slice(at, to))
}

// up to `max` short pieces of the text around its hits, as HTML with the hits marked
export function snippets(text, hits, { width = 150, max = 2 } = {}) {
  const out = []
  let covered = -1
  for (const [s] of hits) {
    if (out.length >= max) break
    if (s < covered) continue
    let from = Math.max(0, s - Math.floor(width / 3))
    let to = Math.min(text.length, from + width)
    // start and end at a word boundary
    if (from > 0) {
      const sp = text.lastIndexOf(' ', from)
      if (sp > from - 20 && sp >= 0) from = sp + 1
    }
    if (to < text.length) {
      const sp = text.indexOf(' ', to)
      if (sp >= 0 && sp < to + 20) to = sp
    }
    out.push(`${from > 0 ? '… ' : ''}${markHtml(text, hits, from, to).replace(/\n/g, ' ↵ ')}${to < text.length ? ' …' : ''}`)
    covered = to
  }
  return out
}
