// How the marking guidelines are shown for reading (no DOM): the answer first, then a row for each thing that earns
// points. The text itself is what the grader follows and stays as it was written: every word of it is in the rows.

const ITEM = /^(?:([a-z])\)\s*)?(figure\s+)?(\d+(?:[.,]\d+)?)\s*p(?::\s*|\s+(?=(?:each|per)\b))(?:([a-z])\)\s+)?(.*)$/i
const HEAD = /^(Answer|Figure)(\s*\([^)]*\))?:\s*(.*)$/i

// cuts a text where `at` matches, but never inside a $formula$
function cut(text, at) {
  const plain = text.replace(/\$[^$]*\$/g, (m) => '\u0000'.repeat(m.length))
  const out = []
  let from = 0
  for (const m of plain.matchAll(at)) {
    out.push(text.slice(from, m.index))
    from = m.index + m[0].length
  }
  return [...out, text.slice(from)].map((s) => s.trim()).filter(Boolean)
}

// "a) …; b) …" -> [['a', …], ['b', …]], only when the letters come in their order
function byPart(text) {
  const bits = cut(text, /(?:(?<=[;.,])|(?<=[;.,]\s))\s*(?=[a-z]\)\s)/g).map((s) => /^([a-z])\)\s+(.*)$/s.exec(s))
  if (bits.length < 2 || bits.some((m, i) => !m || m[1].charCodeAt(0) !== bits[0][1].charCodeAt(0) + i)) return null
  return bits.map((m) => [m[1], m[2].replace(/;$/, '')])
}

// -> [{ kind: 'head', name, text, parts }, { kind: 'item', part, points, text }, { kind: 'text', text }]
export function readGuide(guidelines) {
  const lines = String(guidelines || '').split(/\r?\n/).flatMap((l) => cut(l, /(?<=[.;])\s+(?=(?:[a-z]\)\s*)?(?:figure\s+)?\d+(?:[.,]\d+)?\s*p:)/gi))
  return lines.map((line) => {
    const item = ITEM.exec(line)
    if (item) return { kind: 'item', part: (item[1] || item[4] || '').toLowerCase(), points: item[3], figure: Boolean(item[2]), text: item[5] }
    const head = HEAD.exec(line)
    if (head) return { kind: 'head', name: head[1][0].toUpperCase() + head[1].slice(1).toLowerCase(), note: (head[2] || '').trim(), text: head[3], parts: byPart(head[3]) }
    return { kind: 'text', text: line }
  })
}

// The words in the rows, each once: what server/guide.mjs translates. Labels, points and the names of the heads are not in it.
export function guideTexts(guidelines) {
  const words = (s) => /\p{L}{2}/u.test(s.replace(/\$[^$]+\$|https?:\/\/[^\s)]+/g, ' '))
  const texts = readGuide(guidelines).flatMap((r) => (r.kind === 'head' ? [r.note, ...(r.parts ? r.parts.map((p) => p[1]) : [r.text])] : [r.text]))
  return [...new Set(texts)].filter((s) => s && words(s))
}

// 'fi' or 'en': the language the guidelines are written in, null when they hold no words to tell by
const FINNISH = /[äö]|(?<!\p{L})(?:ja|on|tai|ei|oikein|vastaus|pisteet|lauseke|sekä|kun|lasku|oikea)(?!\p{L})/giu
const ENGLISH = /(?<!\p{L})(?:the|of|and|is|with|for|to|or|from|by|correct|answer|not|in|each)(?!\p{L})/giu
export function guideLang(guidelines) {
  const s = guideTexts(guidelines).join(' ').replace(/\$[^$]+\$|https?:\/\/[^\s)]+/g, ' ')
  if (!s) return null
  return (s.match(FINNISH) || []).length > (s.match(ENGLISH) || []).length ? 'fi' : 'en'
}

// written: text with $formulas$ -> safe HTML; said: { text as written: the same in `lang` }, what it lacks shows as written
export function guideHtml(guidelines, written, said = null, lang = 'fi') {
  const rows = readGuide(guidelines)
  // Finnish is nothing for the page's own translator (i18n.js); English may still go on to a third language
  const rich = (s) => (said && Object.hasOwn(said, s) ? `<span lang="${lang}"${lang === 'fi' ? ' translate="no"' : ''}>${written(said[s])}</span>` : written(s))
  if (!rows.length) return ''
  const parted = rows.some((r) => r.part)
  // two lists of parts follow each other, so the second one says what it is
  const first = rows.some((r) => r.kind === 'head') ? rows.findIndex((r) => r.kind === 'item') : -1
  let last = ''
  const html = rows.map((r, i) => {
    if (r.kind === 'head' && r.name === 'Figure' && !r.parts) return `<div class="gd-one"><b class="gd-name"><span>Figure</span></b><span>${[r.note, r.text].filter(Boolean).map(rich).join(' ')}</span></div>`
    if (r.kind === 'head') {
      const body = r.parts ? r.parts.map(([p, t]) => `<div class="gd-ans"><b class="gd-part">${p})</b><span>${rich(t)}</span></div>`).join('') : `<div class="gd-ans"><span>${rich(r.text)}</span></div>`
      return `<div class="gd-head"><div class="gd-name"><span>${r.name}</span>${r.note ? ` ${rich(r.note)}` : ''}</div>${body}</div>`
    }
    if (r.kind === 'text') return `<div class="gd-text">${rich(r.text)}</div>`
    const starts = r.part !== last
    last = r.part
    return `${i === first ? '<div class="gd-name"><span>Points</span></div>' : ''}<div class="gd-item${starts ? ' starts' : ''}">${parted ? `<b class="gd-part">${r.part && starts ? `${r.part})` : ''}</b>` : ''}<span class="gd-p">${rich(r.points)} p</span><span>${r.figure ? '<i class="gd-fig">Figure</i>: ' : ''}${rich(r.text)}</span></div>`
  })
  return `<div class="gd">${html.join('')}</div>`
}
