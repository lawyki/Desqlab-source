// Lights a place of the answer (or of the statement) in yellow: the words and formulas that a slip or Desqlab AI
// points at. The editor's own HTML is what gets saved, so nothing is ever written into it: words are lit with the CSS
// Custom Highlight API (::highlight(spot) in gradeview.css), formulas, which are pictures, with a style sheet of our own
// that names them by their place. A browser without either shows no light; the note beside it says it in words.

// LaTeX and words as they are compared: without spaces, $, braces and sizes
const DROP = /[\s${}\u200b\u00a0]/
const plain = (s) => String(s || '').replace(/\\(left|right|displaystyle|,|;|!|:|quad|qquad)(?![a-zA-Z])/g, '').replace(/\\[dt]frac/g, '\\frac').replace(/−/g, '-')
export const norm = (s) => [...plain(s)].filter((c) => !DROP.test(c)).join('')

// pieces: [{ text }, { latex }] in reading order → which of them hold the quote: [{ i, from, to }] (from and to are
// places in a text), or null when it is not there
export function locate(pieces, quote) {
  let hay = ''
  const at = [] // for each kept character: [piece, its place in the text]
  pieces.forEach((p, i) => {
    const s = p.latex != null ? norm(p.latex) : String(p.text)
    for (let k = 0; k < s.length; k++) {
      if (p.latex == null && DROP.test(s[k])) continue
      hay += s[k] === '−' ? '-' : s[k]
      at.push([i, k])
    }
  })
  const q = String(quote || '')
  const cuts = q.split(/…|\.\.\./).map(norm).filter((x) => x.length > 3)
  const formulas = (q.match(/\$[^$]+\$/g) || []).map(norm).sort((a, b) => b.length - a.length)
  for (const want of [norm(q), ...cuts, ...formulas.filter((x) => x.length > 2)]) {
    const a = want ? hay.indexOf(want) : -1
    if (a < 0) continue
    // one or two letters say nothing unless they are a whole formula
    if (want.length < 3 && !pieces.some((p) => p.latex != null && norm(p.latex) === want)) continue
    const out = []
    for (let k = a; k < a + want.length; k++) {
      const [i, place] = at[k]
      const last = out.at(-1)
      if (last?.i === i) last.to = place + 1
      else out.push({ i, from: place, to: place + 1 })
    }
    return out
  }
  return null
}

let sheet = null
let lit = []
const isFormula = (n) => n.nodeName === 'IMG' && /math\.svg/.test(n.getAttribute('src') || '')
function piecesOf(host) {
  const nodes = []
  const w = document.createTreeWalker(host, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)
  for (let n = w.nextNode(); n; n = w.nextNode()) if (n.nodeType === 3 || isFormula(n)) nodes.push(n)
  return nodes
}
// #answer-host > div:nth-child(1) > img:nth-child(2)
function pathOf(el) {
  const steps = []
  let n = el
  for (; n && !n.id; n = n.parentElement) steps.unshift(`:nth-child(${[...n.parentElement.children].indexOf(n) + 1})`)
  return n ? `#${CSS.escape(n.id)} > ${steps.join(' > ')}` : ''
}
const textOf = (n) => (n.nodeType === 3 ? { text: n.data } : { latex: n.getAttribute('alt') || '' })
export const holds = (host, quote) => Boolean(locate(piecesOf(host).map(textOf), quote))
// where the line that a place is on ends: a note beside it covers nothing that is written there
function lineEnd(host, r) {
  let right = r.right
  for (const n of piecesOf(host)) {
    let rects
    if (n.nodeType === 3) {
      const range = document.createRange()
      range.selectNodeContents(n)
      rects = [...range.getClientRects()]
    } else rects = [n.getBoundingClientRect()]
    for (const x of rects) if (x.top < r.bottom && x.bottom > r.top) right = Math.max(right, x.right)
  }
  return right
}
// places: [{ host, quote }] → what was found of each: { rect() } or null
export function light(places) {
  clear()
  const ranges = []
  const paths = []
  const found = places.map(({ host, quote }) => {
    const nodes = host ? piecesOf(host) : []
    const hits = locate(nodes.map(textOf), quote)
    if (!hits) return null
    const mine = hits.map(({ i, from, to }) => {
      const n = nodes[i]
      if (n.nodeType !== 3) {
        paths.push(pathOf(n))
        return n
      }
      const r = document.createRange()
      r.setStart(n, from)
      r.setEnd(n, to)
      ranges.push(r)
      return r
    })
    return { host, rect: () => mine.at(-1).getBoundingClientRect(), lineEnd: () => lineEnd(host, mine.at(-1).getBoundingClientRect()), first: () => mine[0].getBoundingClientRect(), node: mine[0] }
  })
  if (ranges.length && globalThis.CSS?.highlights) CSS.highlights.set('spot', new Highlight(...ranges))
  if (paths.some(Boolean)) {
    try {
      sheet ||= new CSSStyleSheet()
      sheet.replaceSync(`${paths.filter(Boolean).join(',')} { background: var(--spot, #ffe08a) !important; box-shadow: 0 0 0 3px var(--spot, #ffe08a); border-radius: 3px; filter: none !important; }`)
      if (!document.adoptedStyleSheets.includes(sheet)) document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]
    } catch {} // an older browser: the note says it in words
  }
  lit = found.filter(Boolean)
  return found
}
export function clear() {
  if (!lit.length) return
  lit = []
  globalThis.CSS?.highlights?.delete('spot')
  sheet?.replaceSync('')
}
