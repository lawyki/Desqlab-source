// The LaTeX beside an answer, as text to write in: a second way to write the same answer.
// The text: a line here is a line there, a formula is $…$, a dollar sign \$. A line's marks are a sign in the margin. A
// picture, figure or calculator is one character (ATOM), shown as a label.
// The way back: commit() writes only the changed lines into the editor and moves the pictures that stay, so nothing
// flickers. A formula that cannot be drawn yet waits, and the answer keeps the last one that could. Whoever takes the
// answer (a save, a grading) calls flush() first. The first half needs no DOM.

import { CAP, HEAD, MARK, PART, SIDE, classesOf, runOf, stripMarks, trimTex } from './display.js'
import { isCalcSrc } from './calc.js'
import { isFigureSrc } from './figure.js'
import { markTook, tookOf } from './live.js'
import { latexOfSrc, lineTopOf, metricsOf, onPage } from './writing.js'

const NO_SPACE_BEFORE = '.,;:!?)]'

// ---------------------------------------------------------------- one line of the source
// An escaped $ is no dollar sign, but a \ the caret stands behind is a command being typed: the $ after it still closes
const skips = (s, i, caret) => s[i] === '\\' && i + 1 < s.length && i + 1 !== caret
// text -> [{ math, a, b }]: the pieces, a formula with its two dollar signs
export function pieces(text, caret = -1) {
  const out = []
  let from = 0
  const upTo = (i) => i > from && out.push({ math: false, a: from, b: i })
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '\\' && text[i + 1] === '$') {
      i++
      continue
    }
    if (text[i] !== '$') continue
    let j = i + 1
    while (j < text.length && text[j] !== '$') j += skips(text, j, caret) ? 2 : 1
    if (j >= text.length) break // a dollar sign on its own
    upTo(i)
    out.push({ math: true, a: i, b: j + 1 })
    from = j + 1
    i = j
  }
  upTo(text.length)
  return out
}
// the formula the caret is in, if it is in one
export const mathAt = (text, o) => pieces(text, o).find((p) => p.math && o > p.a && o < p.b) || null

const unescape = (s) => s.replace(/\\\$/g, '$')
const escape = (s) => s.replace(/\$/g, '\\$')
// LaTeX without a dollar sign of its own (\text{for $x$}): only that can stand between two of them
const bare = (tex) => !/(^|[^\\])(\\\\)*\$/.test(tex)

// the ways to write a centered formula or line in LaTeX: a line that is one of them is centered
const DISPLAY = [/^\s*\\\[(.*)\\\]\s*$/, /^\s*\$\$((?:[^$\\]|\\.)+)\$\$\s*$/]
const CENTER = /^\s*\\begin\{center\}(.*)\\end\{center\}\s*$/
// { run, text } as typed -> { run, parts: [{ text } | { latex }] }, empty formulas left out
export function parseLine({ run, text }) {
  const center = CENTER.exec(text)
  if (center) {
    run = withMark(run)
    text = center[1].trim()
  }
  for (const re of DISPLAY) {
    const m = re.exec(text)
    if (m && bare(m[1])) return { run: withMark(run), parts: trimTex(m[1]) ? [{ latex: trimTex(m[1]) }] : [] }
  }
  const parts = []
  const say = (t) => {
    if (!t) return
    if (parts.at(-1)?.text != null) parts.at(-1).text += t
    else parts.push({ text: t })
  }
  for (const p of pieces(text)) {
    const s = text.slice(p.a, p.b)
    if (p.math) {
      const latex = trimTex(s.slice(1, -1))
      if (latex) parts.push({ latex })
      continue
    }
    // \( … \) in the words is a formula, too
    let last = 0
    for (const m of s.matchAll(/\\\((.+?)\\\)/g)) {
      if (!trimTex(m[1])) continue
      say(unescape(s.slice(last, m.index)))
      parts.push({ latex: trimTex(m[1]) })
      last = m.index + m[0].length
    }
    say(unescape(s.slice(last)))
  }
  return { run, parts }
}
const withMark = (run) => (/[\u2060\u2062-\u2064]/.test(run) ? run : run + MARK)
// parts -> a line as Desq writes it
export const lineOf = ({ run, parts }) => ({ run, text: parts.map((p) => (p.latex != null ? `$${p.latex}$` : escape(p.text))).join('') })
export const canon = (line) => lineOf(parseLine(line))
const keyOf = (line) => line.run + line.text
const same = (a, b) => a.length === b.length && a.every((x, i) => keyOf(x) === keyOf(b[i]))

// LaTeX from somewhere else -> lines: centered formulas and center blocks become centered lines
export function fromLatex(text) {
  const math = (_, x) => `\n${MARK}$${x.replace(/\s+/g, ' ').trim()}$\n`
  return String(text)
    .replace(/\r\n?/g, '\n')
    .replace(/\\\[([\s\S]+?)\\\]/g, math)
    .replace(/\$\$([\s\S]+?)\$\$/g, math)
    .replace(/\\begin\{center\}([\s\S]*?)\\end\{center\}/g, (_, x) => `\n${MARK}${x.replace(/\s+/g, ' ').trim()}\n`)
    .replace(/\\\((.+?)\\\)/g, (_, x) => `$${x.trim()}$`)
    .split('\n')
    .map((l, i, all) => ({ run: runOf(l), text: stripMarks(l).replace(/[\t\u00a0]/g, ' '), extra: !l.trim() && (runOf(all[i - 1] || '') || runOf(all[i + 1] || '')) }))
    .filter((l) => !l.extra)
    // a dollar sign without its partner is only a sign
    .map(({ run, text: t }) => ({ run, text: pieces(t).map((p) => (p.math ? t.slice(p.a, p.b) : t.slice(p.a, p.b).replace(/\\\$|\$/g, '\\$'))).join('') }))
}

// can this LaTeX be a whole formula? (what is not is not even asked for)
export function whole(tex) {
  let depth = 0
  for (let i = 0; i < tex.length; i++) {
    if (tex[i] === '\\') {
      if (i + 1 === tex.length) return false
      i++
    } else if (tex[i] === '{') depth++
    else if (tex[i] === '}' && --depth < 0) return false
  }
  const count = (re) => (tex.match(re) || []).length
  return depth === 0 && count(/\\left(?![a-zA-Z])/g) === count(/\\right(?![a-zA-Z])/g) && count(/\\begin\{/g) === count(/\\end\{/g)
}

// ---------------------------------------------------------------- typing
// A state is { lines: [{ run, text }], a: { l, o }, f: { l, o } } (selection from a to f). Each function returns the next
// state, or null. Lines are never changed in place.
const before = (p, q) => p.l < q.l || (p.l === q.l && p.o <= q.o)
export const order = (s) => (before(s.a, s.f) ? [s.a, s.f] : [s.f, s.a])
export const isRange = (s) => s.a.l !== s.f.l || s.a.o !== s.f.o
const at = (lines, l, o) => ({ lines, a: { l, o }, f: { l, o } })
const keepRun = (run) => (run.includes(PART) ? PART : '') // what a new line takes over from the one before it

// puts lines in the place of what stands between two places. A formula that loses one of its dollar signs gets it back
export function replace(s, from, to, add) {
  const first = s.lines[from.l]
  const last = s.lines[to.l]
  const cut = Boolean(mathAt(first.text, from.o)) !== Boolean(mathAt(last.text, to.o)) ? '$' : ''
  const head = first.text.slice(0, from.o)
  const tail = cut + last.text.slice(to.o)
  const put = add.map((x) => ({ run: x.run, text: x.text }))
  const end = put.length - 1
  // a line that comes first into an empty one brings its own marks
  put[0] = { run: head || !put[0].run ? first.run : put[0].run, text: head + put[0].text }
  const o = put[end].text.length
  put[end] = { ...put[end], text: put[end].text + tail }
  return at([...s.lines.slice(0, from.l), ...put, ...s.lines.slice(to.l + 1)], from.l + end, o)
}
const cutOut = (s) => (isRange(s) ? replace(s, ...order(s), [{ run: '', text: '' }]) : s)
const edit = (s, l, text, o, run = s.lines[l].run) => at(s.lines.map((x, i) => (i === l ? { run, text } : x)), l, o)

// typed: { armed } the key before was a space too, { repeat } a key that is held down, { two } two spaces open a formula
export function type(s, ch, { armed = false, repeat = false, two = true } = {}) {
  if (isRange(s)) {
    const [p, q] = order(s)
    const sel = p.l === q.l ? s.lines[p.l].text.slice(p.o, q.o) : ''
    // a $ or a brace typed over a selection goes around it
    if (ch === '$' && sel && !sel.includes('$') && !mathAt(s.lines[p.l].text, p.o)) return edit(s, p.l, s.lines[p.l].text.slice(0, p.o) + `$${sel}$` + s.lines[p.l].text.slice(q.o), q.o + 2)
    if (ch === '{' && sel && mathAt(s.lines[p.l].text, p.o) && whole(sel)) return edit(s, p.l, s.lines[p.l].text.slice(0, p.o) + `{${sel}}` + s.lines[p.l].text.slice(q.o), q.o + 2)
    s = cutOut(s)
  }
  const { l, o } = s.a
  const { text } = s.lines[l]
  const m = mathAt(text, o)
  const [prev, next] = [text[o - 1], text[o]]
  const put = (str, by = str.length) => edit(s, l, text.slice(0, o) + str + text.slice(o), o + by)
  const slash = /(?:^|[^\\])(?:\\\\)*\\$/.test(text.slice(0, o)) // right behind a backslash
  if (ch === '$' && !slash) {
    if (m && o === m.b - 1) return edit(s, l, text, o + 1)
    if (!m) return put('$$', 1)
  }
  if (ch === '{' && m && !slash && (!next || /[\s}$)\]=+\-,]/.test(next)) && whole(text.slice(m.a + 1, m.b - 1))) return put('{}', 1)
  if (ch === '}' && m && !slash && next === '}' && whole(text.slice(m.a + 1, m.b - 1))) return edit(s, l, text, o + 1)
  if (!m && slash && (ch === '(' || ch === '[')) return put(ch + (ch === '(' ? '\\)' : '\\]'), 1)
  if (ch === ' ' && two && !m && prev === ' ') {
    if (repeat) return null
    // the space at the start of a line goes, as in the answer
    return o === 1 ? edit(s, l, '$$' + text.slice(1), 1) : put('$$', 1)
  }
  if (ch === ' ' && two && m && prev === ' ' && armed) return repeat ? null : leave(edit(s, l, text.slice(0, o - 1) + text.slice(o), o - 1), true)
  return put(ch)
}

// out of the formula the caret is in: behind it, with a space after it when `space`
export function leave(s, space = false) {
  const { l, o } = s.a
  const { text } = s.lines[l]
  const m = mathAt(text, o)
  if (!m) return null
  if (!text.slice(m.a + 1, m.b - 1).trim()) return edit(s, l, text.slice(0, m.a) + text.slice(m.b), m.a)
  const next = text[m.b]
  if (!space || (next && NO_SPACE_BEFORE.includes(next))) return edit(s, l, text, m.b)
  return edit(s, l, next === ' ' ? text : text.slice(0, m.b) + ' ' + text.slice(m.b), m.b + 1)
}
// Ctrl+E: a formula opens at the caret, or the open one closes
export function toggleMath(s) {
  if (!isRange(s) && mathAt(s.lines[s.a.l].text, s.a.o)) return leave(s)
  return type(s, '$')
}

export function enter(s) {
  s = cutOut(s)
  const { l, o } = s.a
  const { run, text } = s.lines[l]
  const m = mathAt(text, o)
  const two = (one, other) => at([...s.lines.slice(0, l), one, other, ...s.lines.slice(l + 1)], l + 1, m ? 1 : 0)
  if (m) {
    // nothing in it: the line is an ordinary one again
    if (!text.slice(m.a + 1, m.b - 1).trim()) return edit(s, l, text.slice(0, m.a) + text.slice(m.b), m.a, text.length === 2 ? keepRun(run) : run)
    // the next formula on a line of its own, centered when this one is
    const next = { run: run.includes(MARK) ? run : keepRun(run) }
    if (o === m.a + 1) return at([...s.lines.slice(0, l), { run: keepRun(run), text: '' }, ...s.lines.slice(l)], l + 1, o)
    return two({ run, text: text.slice(0, o) + '$' }, { ...next, text: '$' + text.slice(o) })
  }
  if (o === 0 && text) return at([...s.lines.slice(0, l), { run: keepRun(run), text: '' }, ...s.lines.slice(l)], l + 1, 0)
  return two({ run, text: text.slice(0, o) }, { run: keepRun(run), text: text.slice(o) })
}

export function backspace(s) {
  if (isRange(s)) return cutOut(s)
  const { l, o } = s.a
  const { run, text } = s.lines[l]
  if (o === 0) {
    if (run && run !== PART) return edit(s, l, text, 0, keepRun(run)) // the line goes back to the left first
    return l ? replace(s, { l: l - 1, o: s.lines[l - 1].text.length }, { l, o: 0 }, [{ run: '', text: '' }]) : null
  }
  const pair = text.slice(o - 1, o + 1)
  const m = mathAt(text, o)
  if ((pair === '$$' && m) || (pair === '{}' && m && text[o - 2] !== '\\')) return edit(s, l, text.slice(0, o - 1) + text.slice(o + 1), o - 1)
  // a dollar sign of a formula is stepped over: the formula is emptied first, then it goes
  if (pieces(text).some((p) => p.math && (p.a === o - 1 || p.b === o))) return edit(s, l, text, o - 1)
  const by = text.slice(o - 2, o) === '\\$' || /[\udc00-\udfff]/.test(text[o - 1]) ? 2 : 1
  return edit(s, l, text.slice(0, o - by) + text.slice(o), o - by)
}
export function del(s) {
  if (isRange(s)) return cutOut(s)
  const { l, o } = s.a
  const { text } = s.lines[l]
  if (o === text.length) return l + 1 < s.lines.length ? replace(s, { l, o }, { l: l + 1, o: 0 }, [{ run: '', text: '' }]) : null
  if (text.slice(o, o + 2) === '$$' && pieces(text).some((p) => p.math && p.a === o && p.b === o + 2)) return edit(s, l, text.slice(0, o) + text.slice(o + 2), o)
  if (mathAt(text, o) && text.slice(o - 1, o + 1) === '$$') return backspace(s)
  if (pieces(text).some((p) => p.math && (p.a === o || p.b === o + 1))) return edit(s, l, text, o + 1)
  const by = text.slice(o, o + 2) === '\\$' || /[\ud800-\udbff]/.test(text[o]) ? 2 : 1
  return edit(s, l, text.slice(0, o) + text.slice(o + by), o)
}

// Tab: in a formula to its next place ({ … }) and then out of it, in the words the line goes to the middle and back
export function tab(s) {
  const [{ l, o }] = order(s)
  const { run, text } = s.lines[l]
  const m = isRange(s) ? null : mathAt(text, o)
  if (m) {
    for (let i = o; i < m.b - 1; i++) {
      if (text[i] === '\\') i++
      else if (text[i] === '{') return edit(s, l, text, i + 1)
    }
    return leave(s)
  }
  if (run.includes(HEAD) || run.includes(CAP)) return null
  const next = run.includes(MARK) || run.includes(SIDE) ? run.replace(/[\u2060\u2063]/g, '') : run + MARK
  return { ...s, lines: s.lines.map((x, i) => (i === l ? { ...x, run: next } : x)) }
}

// ---------------------------------------------------------------- pictures that are no formulas
const ATOM_FROM = 0xe000
const ATOMS = /[\ue000-\uf8ff]/g
const atoms = [] // { src, alt }, by the character that stands for it
const isAtom = (ch) => ch >= '\ue000' && ch <= '\uf8ff'
const atomOf = (ch) => atoms[ch.charCodeAt(0) - ATOM_FROM]
function atomChar(src, alt) {
  let i = atoms.findIndex((a) => a.src === src)
  if (i < 0) i = atoms.push({ src, alt }) - 1
  return String.fromCharCode(ATOM_FROM + i)
}
const atomName = (a) => (isFigureSrc(a?.src) ? 'figure' : isCalcSrc(a?.src) ? 'calculator' : /math\.svg/.test(a?.src || '') ? 'formula' : 'picture')

// ---------------------------------------------------------------- the lines of an editor
const STUB = 'math-editor-wrapper' // the open formula's editor lives in a span of this class
const isBlock = (n) => n.nodeType === 1 && /^(DIV|P)$/.test(n.nodeName)
// [[node, …]]: what each line holds, with the <br> that ends it
export function nodeLines(root, out = []) {
  let cur = []
  const end = () => {
    if (cur.length) out.push(cur)
    cur = []
  }
  for (const n of root.childNodes) {
    if (isBlock(n)) {
      end()
      const was = out.length
      nodeLines(n, out)
      if (out.length === was) out.push([n])
    } else {
      cur.push(n)
      if (n.nodeName === 'BR') end()
    }
  }
  end()
  return out
}
const openTex = (wrap) => wrap.querySelector('[data-latex]')?.getAttribute('data-latex') ?? wrap.querySelector('.math-editor-latex-field')?.value ?? ''
const texOfImg = (img) => {
  const src = img.getAttribute('src') || ''
  return /\/math\.svg\?latex=/.test(src) && !isCalcSrc(src) ? img.getAttribute('alt') || latexOfSrc(src) || '' : null
}
// the address of a drawing, a calculation or a picture of this Desq, without its host as an answer holds it, or ''
export const ownPicture = (src, origin) => {
  const at = src.startsWith(origin + '/') ? src.slice(origin.length) : src
  return /^(\/[\w-]+)*\/(math\.svg\?|figure\.svg\?f=|images\/[\w.-]+([?#]|$))/.test(at) ? at : ''
}
// a line's nodes -> { run, text, open }: open is the number of the formula that is being written in the answer
export function readLine(nodes) {
  let run = null
  const parts = []
  let open = -1
  const words = (t) => {
    if (run === null && t) run = runOf(t)
    t = stripMarks(t).replace(/[\u00a0\t\n\r]/g, ' ').replace(ATOMS, '\ufffd')
    if (t) parts.push({ text: t })
  }
  const walk = (n) => {
    if (n.nodeType === 3) return words(n.data)
    if (n.nodeType !== 1) return
    if (n.classList.contains(STUB)) {
      if (!n.firstChild) return // left behind by the editor package: nothing is in it
      open = parts.filter((p) => p.latex != null).length
      return parts.push({ latex: openTex(n) })
    }
    if (n.nodeName === 'IMG') {
      if (n.classList.contains('active')) return // the hidden picture of the open formula
      const tex = texOfImg(n)
      const src = n.getAttribute('src') || ''
      if (tex === null || !bare(tex)) return src && parts.push({ atom: atomChar(src, n.getAttribute('alt') || '') })
      return trimTex(tex) && parts.push({ latex: trimTex(tex) })
    }
    n.childNodes.forEach(walk)
  }
  nodes.forEach(walk)
  return { run: run || '', text: parts.map((p) => (p.atom ? p.atom : p.latex != null ? `$${p.latex}$` : escape(p.text))).join(''), open }
}

// spaces the browser would swallow (at an end, or several) are no-break spaces, as the browser types them itself
const spaced = (t, first, last) => {
  let s = t.replace(/ (?= )/g, '\u00a0')
  if (first) s = s.replace(/^ /, '\u00a0')
  if (last) s = s.replace(/ $/, '\u00a0')
  return s
}

// Writes lines into an editor's field. src(tex): the address of a formula's picture. Only lines that differ are touched.
// Returns { changed, fresh }: fresh when there are new pictures that the editor package has to make its own.
export function writeLines(field, lines, src) {
  const doc = field.ownerDocument
  let ls = nodeLines(field)
  const old = ls.map(readLine)
  if (!old.length && lines.length === 1 && !keyOf(lines[0])) return { changed: false, fresh: false }
  let from = 0
  while (from < old.length && from < lines.length && keyOf(old[from]) === keyOf(lines[from])) from++
  let keep = 0
  while (keep < old.length - from && keep < lines.length - from && keyOf(old.at(-1 - keep)) === keyOf(lines.at(-1 - keep))) keep++
  if (from === old.length && from === lines.length) return { changed: false, fresh: false }

  const boxOf = (nodes) => (nodes[0].parentNode === field ? null : nodes[0].parentNode)
  const plain = ls.every((n, i) => {
    const b = boxOf(n)
    return !b || (b.parentNode === field && b !== ls[i + 1]?.[0].parentNode && b.childNodes.length === n.length)
  })
  if (!plain) {
    // blocks in blocks, or of several lines, as browsers make them: each line gets a place of its own first
    const all = doc.createDocumentFragment()
    for (const nodes of ls) {
      const run = readLine(nodes).run
      const to = run ? all.appendChild(doc.createElement('div')) : all
      if (run) to.className = classesOf(run).join(' ')
      nodes.forEach((n) => to.appendChild(n))
      if (!run && nodes.at(-1).nodeName !== 'BR') to.appendChild(doc.createElement('br'))
    }
    field.replaceChildren(all)
    ls = nodeLines(field)
  }

  const out = ls.slice(from, ls.length - keep)
  const next = ls[ls.length - keep]
  const anchor = keep && next ? boxOf(next) || next[0] : null
  // the pictures of the lines that go, to be used again
  const pool = out.flatMap((nodes) => nodes.flatMap((n) => (n.nodeName === 'IMG' ? [n] : n.nodeType === 1 ? [...n.querySelectorAll('img')] : []))).filter((i) => !i.closest('.' + STUB))
  for (const nodes of out) {
    const b = boxOf(nodes)
    if (b) b.remove()
    else nodes.forEach((n) => n.remove())
  }
  const put = lines.slice(from, lines.length - keep).map(parseLine)
  const wanted = new Set(put.flatMap((x) => x.parts.map((p) => p.latex)))
  const take = (test) => {
    const i = pool.findIndex(test)
    return i < 0 ? null : pool.splice(i, 1)[0]
  }
  let fresh = false
  const picture = (address, alt) => {
    const img = doc.createElement('img')
    img.setAttribute('src', address)
    img.setAttribute('alt', alt)
    fresh = true
    return img
  }
  const formula = (latex) => {
    const stays = take((i) => texOfImg(i) !== null && trimTex(texOfImg(i)) === latex)
    if (stays) return stays
    // the formula that is being changed keeps its picture's element: the old picture stands until the new one is there
    const img = take((i) => texOfImg(i) !== null && i.hasAttribute('initialized') && !wanted.has(trimTex(texOfImg(i))))
    if (!img) return picture(src(latex), latex)
    img.setAttribute('src', markTook(src(latex), latex, tookOf(img.getAttribute('src'))))
    img.setAttribute('alt', latex)
    img.setAttribute('data-latex', latex)
    return img
  }
  // the line before may have ended with the editor, without a <br>
  const last = ls[from - 1]
  if (put.length && last && !boxOf(last) && last.at(-1).nodeName !== 'BR') field.insertBefore(doc.createElement('br'), anchor)
  put.forEach(({ run, parts }, i) => {
    const nodes = []
    if (run) nodes.push(doc.createTextNode(run))
    parts.forEach((p, k) => {
      if (p.latex != null) return nodes.push(formula(p.latex))
      for (const bit of p.text.split(/([\ue000-\uf8ff])/)) {
        if (!bit) continue
        if (!isAtom(bit)) nodes.push(doc.createTextNode(spaced(bit, k === 0 && p.text.startsWith(bit), k === parts.length - 1 && p.text.endsWith(bit))))
        else if (atomOf(bit)) nodes.push(take((n) => n.getAttribute('src') === atomOf(bit).src) || picture(atomOf(bit).src, atomOf(bit).alt))
      }
    })
    if (run) {
      const el = doc.createElement('div')
      el.className = classesOf(run).join(' ')
      el.append(...nodes)
      return field.insertBefore(el, anchor)
    }
    const ends = !anchor && i === put.length - 1
    if (!ends || (!nodes.length && field.childNodes.length)) nodes.push(doc.createElement('br'))
    nodes.forEach((n) => field.insertBefore(n, anchor))
  })
  return { changed: true, fresh }
}

// ---------------------------------------------------------------- how it looks
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
// A long formula breaks before a sign between its terms, not between the two halves of a fraction (style.css keeps }{
// in one piece, and <wbr> is no text)
function paintTex(t) {
  let depth = 0
  return t.replace(/(\\[a-zA-Z]+|\\[^]?)|(\}\{|[{}])|([\^_])|([=+-])|([&<>])/g, (_, cmd, brace, script, sign, html, i) => {
    if (cmd) return `<span class="tx-cmd">${esc(cmd)}</span>`
    if (brace) {
      if (brace !== '}{') depth += brace === '{' ? 1 : -1
      return `<span class="tx-brace">${brace}</span>`
    }
    if (script) return `<span class="tx-op">${script}</span>`
    if (sign) return (i && !depth ? '<wbr>' : '') + sign
    return esc(html)
  })
}
const paintWords = (t) => esc(t).replace(ATOMS, (ch) => `<span class="tx-atom" contenteditable="false" data-atom="${ch}">${atomName(atomOf(ch))}</span>`)
export function paint(line, { caret = -1, open = -1, bad = () => false } = {}) {
  let k = 0
  return pieces(line.text, caret)
    .map((p) => {
      const s = line.text.slice(p.a, p.b)
      if (!p.math) return paintWords(s)
      const tex = s.slice(1, -1)
      return `<span class="tx-f${k++ === open ? ' open' : ''}${bad(trimTex(tex)) ? ' bad' : ''}"><span class="tx-d">$</span><span class="tx-b">${paintTex(tex)}</span><span class="tx-d">$</span></span>`
    })
    .join('') || '<br>'
}

// ---------------------------------------------------------------- copy
const escAttr = (s) => esc(s).replace(/"/g, '&quot;')
const OWN = 'text/x-desq-source'
// the selected text -> what goes on the clipboard: the words and the LaTeX without dollar signs, formulas as pictures
// for an answer, and the source as it is for this column
export function copied(s, src) {
  const [p, q] = order(s)
  const lines = s.lines.slice(p.l, q.l + 1).map((x, i) => {
    const from = i === 0 ? p.o : 0
    return { run: from ? '' : x.run, text: x.text.slice(from, p.l + i === q.l ? q.o : undefined) }
  })
  const inside = p.l === q.l && mathAt(s.lines[p.l].text, p.o) && mathAt(s.lines[p.l].text, p.o)?.a === mathAt(s.lines[p.l].text, q.o)?.a
  if (inside) return { text: lines[0].text, own: lines[0].text, html: '' }
  const words = (t) => t.replace(/(^|[^\\])\$/g, '$1').replace(/(^|[^\\])\$/g, '$1').replace(/\\\$/g, '$').replace(ATOMS, '')
  const html = lines.map((x) => {
    const { run, parts } = parseLine(x)
    return run + parts.map((y) => (y.latex != null ? `<img src="${escAttr(src(y.latex))}" alt="${escAttr(y.latex)}">` : esc(y.text).replace(ATOMS, (ch) => (atomOf(ch) ? `<img src="${escAttr(atomOf(ch).src)}" alt="${escAttr(atomOf(ch).alt)}">` : '')))).join('')
  })
  return { text: lines.map((x) => words(x.text).trim()).join('\n'), own: lines.map(keyOf).join('\n'), html: html.join('<br>') }
}

// ---------------------------------------------------------------- the column
// the narrowest page column (px) that still holds the answer and its LaTeX side by side: a task, a document
const STACK = 800
const STACK_DOC = 900
export const sideRoom = (doc) => (doc.body.classList.contains('doc-open') ? STACK_DOC : STACK)
const WAIT_MS = 180 // from the last key to the answer
const STEP_MS = 900 // a pause that ends a step of undo

// container: the element the editor was made in; the column is made next to it and kept in step while :root has
// dq-source-side. src(tex): a formula's picture; handle(): the package's handle; again(): the editor hands its text over;
// two(): do two spaces open a formula. Returns { flush }.
export function attachSource(container, host, { src, handle, again, two = () => true }) {
  const doc = container.ownerDocument
  const win = doc.defaultView
  const aside = doc.createElement('div')
  aside.className = 'dq-source'
  aside.setAttribute('translate', 'no')
  aside.innerHTML = '<div class="dq-source-lines" contenteditable="true" role="textbox" aria-multiline="true" spellcheck="false" autocapitalize="off" autocorrect="off"></div>'
  host.classList.add('has-source')
  host.appendChild(aside)
  const box = aside.firstChild
  box.setAttribute('aria-label', 'LaTeX of this answer')
  const field = () => container.querySelector('.rich-text-editor')
  const shown = () => doc.documentElement.classList.contains('dq-source-side') && aside.offsetParent !== null
  const focused = () => doc.activeElement === box

  let lines = [{ run: '', text: '' }] // as typed
  let wrote = null // the same as the answer holds them
  let open = { l: -1, k: -1 }
  let dirty = false
  let turn = 0 // counts the changes, for what waits for a picture
  let composing = false
  let back = []
  let forth = []
  let step = null // the kind of step that is being typed, and when it was last typed at
  let armed = false
  let held = false

  // ---- places: { l, o } <-> the DOM. A label counts as its one character
  const lineEl = (n) => {
    while (n && n.parentNode !== box) n = n.parentNode
    return n
  }
  const textOf = (n) => (n.nodeType === 3 ? n.data : n.dataset?.atom || [...n.childNodes].map(textOf).join(''))
  function spot(node, offset) {
    if (node === box) {
      const l = Math.min(offset, lines.length - 1)
      return { l, o: offset > l ? lines[l].text.length : 0 }
    }
    const el = lineEl(node)
    const l = [...box.children].indexOf(el)
    if (l < 0) return null
    let o = node.nodeType === 3 ? offset : [...node.childNodes].slice(0, offset).reduce((n, x) => n + textOf(x).length, 0)
    for (let n = node; n !== el; n = n.parentNode) {
      if (n.dataset?.atom) o = Math.min(o, 1)
      for (let p = n.previousSibling; p; p = p.previousSibling) o += textOf(p).length
    }
    return { l, o: Math.min(o, lines[l].text.length) }
  }
  function place({ l, o }) {
    const el = box.children[Math.min(l, box.children.length - 1)]
    const find = (p) => {
      for (const [i, n] of [...p.childNodes].entries()) {
        const len = textOf(n).length
        if (n.nodeType === 3 ? o <= len : o < len || (o === len && !n.dataset?.atom && len)) {
          if (n.nodeType === 3) return [n, o]
          if (n.dataset?.atom) return [p, i]
          return find(n)
        }
        o -= len
      }
      return [p, p.childNodes.length]
    }
    return el.firstChild?.nodeName === 'BR' ? [el, 0] : find(el)
  }
  function selection() {
    const s = doc.getSelection()
    if (!s?.rangeCount || !box.contains(s.anchorNode) || !box.contains(s.focusNode)) return null
    const a = spot(s.anchorNode, s.anchorOffset)
    const f = spot(s.focusNode, s.focusOffset)
    return a && f ? { a, f } : null
  }
  const state = () => {
    const end = { l: lines.length - 1, o: lines.at(-1).text.length }
    return { lines, ...(selection() || { a: end, f: end }) }
  }
  const select = ({ a, f }) => doc.getSelection().setBaseAndExtent(...place(a), ...place(f))

  // ---- drawing
  const bad = (tex) => Boolean(tex) && metricsOf.known(src(tex)) === null
  function draw(sel = focused() ? selection() : null) {
    let moved = false
    while (box.children.length > lines.length) (box.lastChild.remove(), (moved = true))
    lines.forEach((x, l) => {
      let el = box.children[l]
      if (!el) (el = box.appendChild(doc.createElement('div'))), (moved = true)
      const kinds = `dq-source-line${x.run.includes(MARK) ? ' display' : ''}${x.run.includes(HEAD) ? ' heading' : ''}${x.run.includes(SIDE) ? ' side' : ''}${open.l === l ? ' open' : ''}${sel?.f.l === l ? ' at' : ''}`
      if (el.className !== kinds) el.className = kinds
      const html = paint(x, { caret: sel?.f.l === l ? sel.f.o : -1, open: open.l === l ? open.k : -1, bad })
      if (el.dqHtml === html) return
      el.innerHTML = el.dqHtml = html
      moved = true
    })
    if (sel && moved && focused()) select(sel)
  }
  // Each line starts level with its line in the answer, never above the end of the line before it. In a text line it stands
  // in the middle whatever is written there, so opening or closing a formula does not move it; beside something taller it
  // starts at the top of that.
  function level() {
    const f = field()
    if (!f || !box.children.length) return
    const rows = nodeLines(f)
    const els = [...box.children]
    const tops = els.map((el) => el.getBoundingClientRect().top)
    const had = els.map((el) => parseFloat(el.style.marginTop) || 0)
    const range = doc.createRange()
    const own = parseFloat(win.getComputedStyle(els[0]).minHeight) + 4 || 24 // one line of LaTeX with its room (style.css)
    let less = 0
    let more = 0
    const gaps = els.map((_, i) => {
      less += had[i]
      const empty = !rows.length && els.length === 1
      if (!empty && rows.length !== els.length) return had[i] // the answer is a moment behind: nothing jumps
      if (empty) {
        const cs = win.getComputedStyle(f)
        return Math.max(0, Math.round(f.getBoundingClientRect().top + parseFloat(cs.paddingTop) + (parseFloat(cs.lineHeight) - own) / 2 - tops[0] + had[0]))
      }
      range.setStartBefore(rows[i][0])
      range.setEndAfter(rows[i].at(-1))
      let at = Math.min(...[...range.getClientRects()].filter((q) => q.height > 0).map((q) => q.top))
      const line = lineTopOf(rows[i])
      if (line && !(at < line.top - 1)) at = line.top + (line.height - own) / 2
      let gap = Number.isFinite(at) ? Math.max(0, Math.round(at - (tops[i] - less + more))) : 0
      if (Math.abs(gap - had[i]) <= 1) gap = had[i] // rounding, no move
      more += gap
      return gap
    })
    gaps.forEach((g, i) => g !== had[i] && (els[i].style.marginTop = g ? g + 'px' : ''))
  }

  // ---- from the answer
  let frame = 0
  let tries = 0
  // two columns need room: in a narrow page the LaTeX goes under the answer (measured on the page's column, whose
  // width does not depend on which of the two layouts is on)
  const view = host.closest('.editor-view') || host.parentElement
  function sync() {
    frame = 0
    const under = view.clientWidth < sideRoom(doc)
    host.classList.toggle('dq-stack', under)
    host.parentElement?.classList.toggle('src-beside', !under) // (assembly.css)
    const f = field()
    if (!f || !shown()) {
      // switched on but not laid out yet (the page is still opening): look again shortly
      if (aside.isConnected && doc.documentElement.classList.contains('dq-source-side') && tries++ < 20) setTimeout(later, 100)
      return
    }
    tries = 0
    if (composing) return
    if (!dirty) {
      const now = nodeLines(f).map(readLine)
      if (!now.length) now.push({ run: '', text: '', open: -1 })
      open = { l: now.findIndex((x) => x.open >= 0), k: Math.max(-1, ...now.map((x) => x.open)) }
      if (!wrote || !same(now, wrote)) {
        lines = now.map(({ run, text }) => ({ run, text }))
        wrote = lines
        back = []
        forth = []
        step = null
      }
      draw()
    }
    level()
    sweep(f)
  }
  const later = () => {
    if (!frame) frame = win.requestAnimationFrame(sync)
  }
  // The editor package can leave the place of a formula's editor behind, empty: it stood here as "$$" and, worse, was
  // taken for an open formula by everything that asks. What is still empty a moment later goes.
  let sweeping = 0
  function sweep(f) {
    if (sweeping || !f.querySelector(`.${STUB}:empty`)) return
    const found = [...f.querySelectorAll(`.${STUB}:empty`)]
    sweeping = setTimeout(() => {
      sweeping = 0
      for (const n of found) if (n.isConnected && !n.firstChild) n.remove()
    }, 300)
  }

  // ---- to the answer
  let timer = 0
  const soon = (ms = WAIT_MS) => {
    clearTimeout(timer)
    timer = setTimeout(() => commit(), ms)
  }
  // is what is being typed on the caret's line ready to be shown? A promise when a picture is on its way
  function ready() {
    const s = selection()
    if (!s || !focused()) return true
    const { text } = lines[s.f.l]
    if (mathAt(text, s.f.o) && text[s.f.o - 1] === '\\') return false
    if (pieces(text).some((p) => !p.math && /(^|[^\\])\$/.test(text.slice(p.a, p.b)))) return false
    const have = new Set(wrote.flatMap((x) => parseLine(x).parts.map((p) => p.latex)))
    let wait = null
    for (const { latex } of parseLine(lines[s.f.l]).parts) {
      if (latex == null || have.has(latex)) continue
      if (!whole(latex)) return false
      const m = metricsOf(src(latex))
      if (m === null) return false
      if (typeof m.then === 'function') wait = m
    }
    return wait || true
  }
  function commit(force = false) {
    clearTimeout(timer)
    const f = field()
    if (!dirty || !f || !container.isConnected || (composing && !force)) return
    // the formula that was open in the answer is still closing
    if (!force && f.querySelector(`.${STUB}:not(:empty)`)) return soon(60)
    if (!force) {
      const r = ready()
      if (r !== true) {
        draw()
        if (!r) return
        const mine = turn
        const go = () => mine === turn && dirty && commit()
        // a renderer that is slow or away does not hold the answer up
        return void Promise.race([r, new Promise((done) => setTimeout(done, 1500))]).then((m) => (m === undefined && mine === turn ? commit(true) : go()))
      }
    }
    dirty = false
    const want = lines.map(canon)
    container.dqHistory?.begin()
    const { changed, fresh } = writeLines(f, want, src)
    wrote = want
    if (!focused()) lines = want
    if (changed) {
      if (fresh) own(f)
      again()
    }
    later()
  }
  // The editor package makes new pictures of formulas its own (a click opens them) when its value is set, and only
  // then. The value is already in the field, so its writing goes nowhere this one time.
  function own(f) {
    const h = handle()
    if (!h?.setValue) return
    Object.defineProperty(f, 'innerHTML', { configurable: true, get: () => '', set() {} })
    try {
      h.setValue('')
    } finally {
      delete f.innerHTML
    }
  }

  // ---- writing
  function change(next, kind) {
    if (!next) return
    const was = state()
    if (next.lines !== was.lines && !same(next.lines, was.lines)) {
      const now = win.performance.now()
      if (!step || step.kind !== kind || kind === 'own' || now - step.at > STEP_MS) back.push(was)
      if (back.length > 300) back.shift()
      step = { kind, at: now }
      forth = []
      lines = next.lines
      dirty = true
      turn++
      soon()
    }
    draw(next)
    select(next)
    level()
    show()
  }
  function travel(from, to) {
    const s = from.pop()
    if (!s) return
    to.push(state())
    step = null
    lines = s.lines
    dirty = true
    turn++
    soon()
    draw(s)
    select(s)
    level()
    show()
  }
  // the caret stays in sight
  function show() {
    const s = doc.getSelection()
    const n = s?.focusNode
    const el = n && lineEl(n)
    if (!el) return
    const r = s.getRangeAt(0).cloneRange()
    r.collapse(false)
    const c = r.getClientRects()[0] || el.getBoundingClientRect()
    const low = win.innerHeight - 24
    if (c.bottom > low || c.top < 90) el.scrollIntoView({ block: 'nearest' })
  }
  const rangeOf = (e) => {
    const r = e.getTargetRanges?.()[0]
    const a = r && box.contains(r.startContainer) && spot(r.startContainer, r.startOffset)
    const f = r && box.contains(r.endContainer) && spot(r.endContainer, r.endOffset)
    return a && f ? { lines, a, f } : null
  }
  box.addEventListener('beforeinput', (e) => {
    const t = e.inputType
    if (composing || t === 'insertCompositionText') return
    e.preventDefault()
    const s = state()
    if (t === 'insertText' || t === 'insertReplacementText') {
      const str = e.data ?? e.dataTransfer?.getData('text/plain') ?? ''
      const space = str === ' '
      let next = s
      for (const ch of str) next = type(next, ch, { armed, repeat: held, two: two() }) || next
      armed = space && !armed
      if (step && space && step.kind === 'type') step = { ...step, kind: 'space' } // a step ends with its word
      else if (step?.kind === 'space' && !space) step = null
      if (next !== s) change(next, space && step?.kind === 'space' ? 'space' : 'type')
      return
    }
    armed = false
    if (t === 'insertParagraph' || t === 'insertLineBreak') return change(enter(s), 'own')
    if (t === 'historyUndo') return travel(back, forth)
    if (t === 'historyRedo') return travel(forth, back)
    if (t === 'deleteContentBackward') return change(backspace(s), isRange(s) ? 'own' : 'delete')
    if (t === 'deleteContentForward') return change(del(s), isRange(s) ? 'own' : 'delete')
    if (/^delete(Word|SoftLine|HardLine|EntireSoftLine)/.test(t)) {
      const r = isRange(s) ? s : rangeOf(e)
      if (r && isRange(r)) change(backspace(r), 'own')
      else change(/Forward$/.test(t) ? del(s) : backspace(s), 'own')
    }
  })
  // keys that are put together (a dead key, an input method): the browser writes them, and they are read from the page
  const fromPage = () => {
    const s = selection()
    const was = lines
    const now = [...box.children].map((el, i) => ({ run: was[i]?.run || '', text: textOf(el).replace(/[\u00a0\n]/g, ' ') }))
    for (const el of box.children) el.dqHtml = null
    if (!now.length) now.push({ run: '', text: '' })
    // where the caret is was read with the old lines' lengths
    const n = doc.getSelection()
    lines = now
    const to = selection() || s || { a: { l: 0, o: 0 }, f: { l: 0, o: 0 } }
    lines = was
    if (n) change({ lines: now, ...to }, 'type')
  }
  box.addEventListener('compositionstart', () => (composing = true))
  box.addEventListener('compositionend', () => {
    composing = false
    fromPage()
  })
  box.addEventListener('input', () => !composing && fromPage()) // only what could not be stopped above comes here

  box.addEventListener('keydown', (e) => {
    held = e.repeat
    if (e.key !== ' ' && !/^(Shift|Control|Alt|Meta|AltGraph|CapsLock)$/.test(e.key)) armed = false
    if (/^(Arrow|Home|End|Page)/.test(e.key)) step = null
    if (e.isComposing || e.altKey || e.getModifierState?.('AltGraph')) return
    const mod = e.ctrlKey || e.metaKey
    const k = e.key.toLowerCase()
    const mine = () => {
      e.preventDefault()
      e.stopPropagation()
    }
    if (mod && k === 'z') return mine(), e.shiftKey ? travel(forth, back) : travel(back, forth)
    if (mod && k === 'y' && !e.shiftKey) return mine(), travel(forth, back)
    if (mod && k === 'e' && !e.shiftKey) return mine(), change(toggleMath(state()), 'own')
    if (mod || e.shiftKey) return
    if (e.key === 'Tab') return mine(), change(tab(state()), 'own')
    // Esc: out of the formula, then out of the column
    if (e.key === 'Escape') return mine(), mathAt(lines[state().f.l].text, state().f.o) ? change(leave(state()), 'own') : box.blur()
  })
  box.addEventListener('mousedown', () => {
    step = null
    armed = false
  })

  const onCopy = (e) => {
    const s = state()
    if (!e.clipboardData || !isRange(s)) return
    e.preventDefault()
    const c = copied(s, src)
    e.clipboardData.setData('text/plain', c.text)
    e.clipboardData.setData(OWN, c.own)
    if (c.html) e.clipboardData.setData('text/html', c.html)
    if (e.type === 'cut') change(cutOut(s), 'own')
  }
  box.addEventListener('copy', onCopy)
  box.addEventListener('cut', onCopy)
  box.addEventListener('paste', (e) => {
    e.preventDefault()
    e.stopPropagation()
    const get = (type) => e.clipboardData?.getData(type) || ''
    const s = state()
    const known = (t) => t.replace(ATOMS, (ch) => (atomOf(ch) ? ch : ''))
    let add
    if (get(OWN)) add = get(OWN).split('\n').map((x) => ({ run: runOf(x), text: known(stripMarks(x)) }))
    else if (/<img\b[^>]*(math\.svg|figure\.svg|\/images\/)/i.test(get('text/html'))) {
      // from an answer: its formulas as LaTeX, its drawings and pictures as they are. Pictures of elsewhere do not come in
      const from = new win.DOMParser().parseFromString(get('text/html').replace(/[\r\n]+/g, ' '), 'text/html').body
      for (const n of from.querySelectorAll('img')) {
        if (texOfImg(n) !== null) continue
        const own = ownPicture(n.getAttribute('src') || '', win.location.origin)
        own ? n.setAttribute('src', own) : n.remove()
      }
      add = nodeLines(from).map(readLine)
    } else add = fromLatex(get('text/plain').replace(ATOMS, ''))
    if (!add?.length || add.every((x) => !x.text)) return
    if (add.length > 1 && !add.at(-1).text) add.pop()
    // into a formula: its LaTeX, in one line
    if (mathAt(lines[order(s)[0].l].text, order(s)[0].o)) add = [{ run: '', text: add.map((x) => x.text.replace(/(^|[^\\])\$/g, '$1').replace(/(^|[^\\])\$/g, '$1')).join(' ').replace(ATOMS, '').trim() }]
    change(replace(s, ...order(s), add), 'own')
  })
  box.addEventListener('drop', (e) => e.preventDefault())

  // the caret went to another line, or away: what waited there goes into the answer
  let lastLine = -1
  onPage(doc, 'selectionchange', '.dq-source-lines', box, () => {
    const s = focused() && !composing ? selection() : null
    if (!s) return
    if (s.f.l !== lastLine && dirty) soon(0)
    lastLine = s.f.l
    ;[...box.children].forEach((el, l) => el.classList.toggle('at', l === s.f.l))
  })
  box.addEventListener('blur', () => {
    composing = false
    lastLine = -1
    for (const el of box.children) el.classList.remove('at')
    if (dirty) commit(true)
    else if (wrote && !same(lines, wrote)) lines = wrote
    later()
  })

  new MutationObserver(later).observe(container, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['data-latex', 'src', 'style'] })
  container.addEventListener('input', later, true)
  container.addEventListener('keyup', later, true)
  const sizes = new ResizeObserver(() => (aside.isConnected ? later() : sizes.disconnect()))
  sizes.observe(host)
  sizes.observe(view)
  sizes.observe(aside) // it is drawn when it shows: hidden, it has no size
  onPage(doc, 'dq-source-side', '.dq-source', aside, () => {
    if (dirty) commit(true)
    later()
  })
  later()
  return { flush: () => commit(true) }
}
