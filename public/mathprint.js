// The open formula drawn as the finished one: what mathprint.css can't know by itself. dress(field) marks it on MathQuill's
// elements (classes and two widths, nothing of the formula itself) and is run after every change, before anything is seen.

// words whose index stands under them in a line of its own
const UNDER = /^(?:lim|max|min|sup|inf|limsup|liminf|det|gcd|Pr|injlim|projlim)$/
const RELATION = /^[=≠<>≤≥≈≡∼≃≅∝∈∉⊂⊆⊄⊃⊇→←↔⇒⇐⇔↦∣∥⊥≪≫:]$/u

// the letters of the word right before n, or null
function wordBefore(n) {
  const out = []
  for (let x = n.previousElementSibling; x; x = x.previousElementSibling) {
    if (x.classList.contains('mq-cursor')) continue
    if (!x.classList.contains('mq-operator-name')) break
    out.unshift(x)
    if (UNDER.test(out.map((y) => y.textContent).join('')) || x.classList.contains('mq-first')) break
  }
  return out.length && UNDER.test(out.map((y) => y.textContent).join('')) ? out : null
}

// Brackets: [height, width] of ( in em. The first that covers nine tenths of what is inside is taken (\delimiterfactor).
const SIZES = [[1, 0.389], [1.2, 0.458], [1.8, 0.597], [2.4, 0.736], [3, 0.792]]
function bracket(high) {
  const need = Math.min(0.901 * high, Math.max(0.901 * high, high - 0.5))
  return SIZES.find(([h]) => h >= need - 0.01) || [need, 0.875]
}

// How far the letters and lines of the formula reach over and under a baseline y, in px: the room its picture will take.
const inks = new Map()
let pen = null
// the letters of the first formula are here before it is opened, or it is measured, and jumps, with another font's
let asked = false
export function lettersReady() {
  if (asked) return
  asked = true
  for (const [font, text] of [['16px "Desq TeX"', '0x'], ['italic 16px "Desq TeX"', 'x']]) document.fonts.load(font, text).then(() => inks.clear(), () => {})
}
function letterInk(text, font) {
  const key = font + text
  if (!inks.has(key)) {
    pen ||= document.createElement('canvas').getContext('2d')
    pen.font = font
    const m = pen.measureText(text)
    inks.set(key, { up: m.actualBoundingBoxAscent / 100, down: m.actualBoundingBoxDescent / 100, box: m.fontBoundingBoxAscent / 100 })
  }
  return inks.get(key)
}
// The baseline of the formula's own row, read from a letter of it (null: it has none, a fraction alone). Chrome lays a
// font out with its height over the baseline rounded to whole pixels.
export function rowBase(root) {
  for (const n of root.children) {
    if (n.firstElementChild || !/^(?:VAR|SPAN)$/.test(n.nodeName) || n.matches('.mq-cursor, .mq-textarea, .mq-paren, .mq-supsub, .mq-scaled') || !/[^\s\u200b]/.test(n.textContent)) continue
    const cs = getComputedStyle(n)
    const range = document.createRange()
    range.selectNodeContents(n)
    return range.getBoundingClientRect().top + Math.round(letterInk(n.textContent, `${cs.fontStyle} 100px ${cs.fontFamily}`).box * parseFloat(cs.fontSize))
  }
  return null
}
export function inkOf(field, y) {
  const root = field?.querySelector('.mq-root-block')
  if (!root) return null
  let top = y
  let bottom = y
  const take = (a, b) => ((top = Math.min(top, a)), (bottom = Math.max(bottom, b)))
  // letters of one kind in one row share their font and their baseline: asked once, however long the formula is
  const rows = new Map()
  const range = document.createRange()
  for (const n of root.querySelectorAll('*')) {
    if (n.matches('.mq-textarea, .mq-textarea *, .mq-cursor')) continue
    const r = n.getBoundingClientRect()
    if (n.matches('.dq-sign, .mq-scaled')) take(r.top, r.bottom)
    else if (n.matches('.mq-sqrt-stem, .mq-overline, .mq-overarrow, .mq-empty')) take(r.top, r.top)
    else if (!n.firstElementChild && n.textContent.trim() && n.textContent !== '\u200b') {
      let row = rows.get(n.parentElement)
      if (!row) rows.set(n.parentElement, (row = new Map()))
      const kind = n.nodeName + n.className
      let at = row.get(kind)
      if (!at) {
        const cs = getComputedStyle(n)
        at = { font: `${cs.fontStyle} 100px ${cs.fontFamily}`, size: parseFloat(cs.fontSize) }
        range.selectNodeContents(n)
        at.base = range.getBoundingClientRect().top + letterInk(n.textContent, at.font).box * at.size
        row.set(kind, at)
      }
      const { base, size } = at
      const ink = letterInk(n.textContent, at.font)
      take(base - ink.up * size, base + ink.down * size)
    }
  }
  // MathJax leaves a little air round what it draws, more over and under a sum
  const em = parseFloat(getComputedStyle(root).fontSize) || 16
  const tall = root.querySelector('.mq-large-operator') ? 0.17 : 0.1
  return { up: y - top + tall * em, down: bottom - y + 0.15 * em }
}

export function dress(field) {
  const root = field?.querySelector('.mq-root-block')
  if (!root) return
  const flag = (n, name, on) => n.classList.contains(name) !== on && n.classList.toggle(name, on)
  for (const n of root.querySelectorAll('.mq-binary-operator')) flag(n, 'dq-rel', RELATION.test(n.textContent))
  // := is one sign: the room stands before its colon and none inside it
  const colons = new Set([...root.querySelectorAll('.dq-rel')].filter((n) => n.textContent === '=' && n.previousElementSibling?.textContent === ':').map((n) => n.previousElementSibling))
  for (const n of new Set([...root.querySelectorAll('.dq-colon'), ...colons])) flag(n, 'dq-colon', colons.has(n))
  // the shapes of ∫, Σ and Π are drawn by the style sheet; any other big sign (∐) stays a letter
  for (const n of root.querySelectorAll('.mq-int > big, .mq-large-operator > big')) {
    const kind = { '∫': 'dq-int', '∑': 'dq-sum', '∏': 'dq-prod' }[n.textContent]
    if (kind) (flag(n, 'dq-sign', true), flag(n, kind, true))
  }
  // the inner brackets first: the outer ones go round them
  for (const n of [...root.querySelectorAll('.mq-paren')].reverse()) {
    const inside = n.nextElementSibling && !n.nextElementSibling.classList.contains('mq-paren') ? n.nextElementSibling : n.previousElementSibling
    if (!inside) continue
    const size = parseFloat(getComputedStyle(n).fontSize) || 16
    const plain = !inside.querySelector('.mq-fraction, .mq-paren, .mq-int, .mq-large-operator, .mq-matrix, .mq-sqrt-stem')
    const [h, w] = plain ? SIZES[0] : bracket((inside.getBoundingClientRect().height / size) * 0.8)
    const thin = /^[|∣∥‖]$/.test(n.textContent)
    for (const [k, v] of [['--dq-h', h.toFixed(2)], ['--dq-x', thin ? '1' : Math.min(1.5, Math.sqrt(w / 0.389)).toFixed(2)], ['--dq-b', thin ? '' : w + 'em']]) if (n.style.getPropertyValue(k) !== v) n.style.setProperty(k, v)
  }
  // a power stands higher on a tall base, (…)² or a fraction in brackets
  const em = parseFloat(getComputedStyle(root).fontSize) || 16
  const ups = [...root.querySelectorAll('.mq-sup-only')].map((n) => {
    let base = n.previousElementSibling
    if (base?.classList.contains('mq-cursor')) base = base.previousElementSibling
    const own = base?.nodeName === 'SPAN' && base.classList.contains('mq-non-leaf') && !base.classList.contains('mq-supsub')
    const small = parseFloat(getComputedStyle(n).fontSize) || em
    return { n, up: own ? Math.max(0.413 * em, base.getBoundingClientRect().height / 2 - 0.02 * em) / small : 0.584 }
  })
  for (const { n, up } of ups) if (Math.abs((parseFloat(n.style.getPropertyValue('--dq-up')) || 0.584) - up) > 0.01) n.style.setProperty('--dq-up', up.toFixed(3) + 'em')
  const words = new Map()
  for (const n of root.querySelectorAll('.mq-supsub')) {
    const kids = [...n.children]
    const sub = kids.find((x) => x.classList.contains('mq-sub'))
    const only = Boolean(sub) && !kids.some((x) => x.classList.contains('mq-sup'))
    flag(n, 'dq-sub', only)
    const word = only && !n.parentElement.closest('.mq-fraction, .mq-supsub, .mq-matrix, .mq-from, .mq-to, .dq-cell') && wordBefore(n)
    flag(n, 'dq-under', Boolean(word))
    if (word) words.set(word[0], { n, sub, word })
  }
  for (const n of root.querySelectorAll('.dq-word')) if (!words.has(n)) (n.classList.remove('dq-word'), n.style.removeProperty('--dq-w'), n.style.removeProperty('--dq-s'))
  const sizes = [...words].map(([first, { n, sub, word }]) => {
    const r = document.createRange()
    r.selectNodeContents(sub)
    const pad = parseFloat(getComputedStyle(first).paddingLeft) || 0
    const w = word[word.length - 1].getBoundingClientRect().right - first.getBoundingClientRect().left - pad
    return { first, n, w, s: sub.classList.contains('mq-empty') ? 0 : r.getBoundingClientRect().width }
  })
  for (const { first, n, w, s } of sizes)
    for (const x of [first, n]) {
      flag(x, 'dq-word', x === first)
      for (const [k, v] of [['--dq-w', w], ['--dq-s', s]]) if (Math.abs((parseFloat(x.style.getPropertyValue(k)) || -1) - v) > 0.05) x.style.setProperty(k, v.toFixed(2) + 'px')
    }
}
