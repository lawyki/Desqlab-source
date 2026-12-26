// The small LaTeX of the figures: what a label holds (\sqrt{3}, \frac{a}{2}, x^2, \vec{v}, 2\pi r) drawn as SVG text and
// lines at once, in the page, the Worker and the local server alike. A figure is one picture, made without waiting, so
// the formula container cannot draw its labels. Whatever is not known here shows as its name: it never fails.
// Plain JavaScript, no DOM.

// the widths of Times letters (a thousandth of the size): upright, then italic where it differs
const W = {}
const widths = (chars, w) => [...chars].forEach((c) => (W[c] = w))
widths('0123456789$*', 500), widths(' .,', 250), widths(':;/ltij|', 278), widths('()[]-Ifr', 333), widths('acezs', 444), widths('bdghknopquvxy_', 500)
widths('J', 389), widths('FPS', 556), widths('BCRELTZ', 640), widths('ADGHKNOQUVXYw', 722), widths('m', 778), widths('M', 889), widths('W', 944), widths('+=<>~−×±≈≤≥≠÷', 564), widths('°', 400), widths('∞', 713), widths('αβγδεζηθικλμνξοπρστυφχψω', 530), widths('ΓΔΘΛΞΠΣΦΨΩ', 680), widths("'′", 220), widths('→←↔⇒⇔', 980), widths('·', 250)
const ITALIC = {}
for (const [chars, w] of [['gvxykhnbdopqu', 500], ['acejz', 430], ['fijlt', 290], ['s', 389], ['r', 389], ['w', 667], ['m', 722], ['BCEFPRST', 611], ['ADGHKNOQUXY', 700], ['V', 611], ['M', 833], ['W', 833], ['IJ', 390], ['LZ', 556]]) for (const c of chars) ITALIC[c] = w
const wideOf = (c, italic) => ((italic && ITALIC[c]) || W[c] || 560) / 1000

export const SYMBOLS = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'θ', iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', upsilon: 'υ', phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
  cdot: '·', times: '×', div: '÷', pm: '±', mp: '∓', le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠', approx: '≈', sim: '~', equiv: '≡', infty: '∞', infin: '∞', degree: '°', deg: '°', circ: '∘', prime: '′',
  angle: '∠', triangle: '△', parallel: '∥', perp: '⊥', to: '→', rightarrow: '→', leftarrow: '←', leftrightarrow: '↔', Rightarrow: '⇒', Leftrightarrow: '⇔', ell: 'ℓ', hbar: 'ħ', partial: '∂', nabla: '∇', in: '∈', cup: '∪', cap: '∩', ldots: '…', dots: '…', cdots: '⋯', sum: '∑', int: '∫', emptyset: '∅', forall: '∀', exists: '∃', langle: '⟨', rangle: '⟩', lbrace: '{', rbrace: '}',
}
const NAMES = new Set(['sin', 'cos', 'tan', 'cot', 'arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh', 'log', 'ln', 'lg', 'exp', 'lim', 'max', 'min', 'det', 'gcd', 'sgn'])
const UPRIGHT = new Set(['text', 'mathrm', 'operatorname', 'textrm', 'mathbf', 'textbf', 'rm'])
const SPACES = { ',': 0.17, ':': 0.22, ';': 0.28, '!': -0.1, ' ': 0.25, quad: 1, qquad: 2 }
const RELATIONS = '=<>≤≥≠≈~≡→←↔⇒⇔∈∥⊥'
const OPERATORS = '+−×±∓·÷∪∩'
const OVER = { vec: 'arrow', overrightarrow: 'arrow', bar: 'bar', overline: 'bar', hat: 'hat', widehat: 'hat', dot: 'dot' }

// what has to be drawn as a formula: a command, a power, a group or $ signs. A lone index ("F_μ") has its own drawing.
export const isTex = (s) => /\\[A-Za-z]|[\^$]|\\[,;!]/.test(String(s ?? ''))

const DEPTH = 12
// LaTeX -> a list of nodes: { t: 'char' | 'name' | 'frac' | 'sqrt' | 'over' | 'group' | 'space', …, sup, sub }
function parse(src) {
  let i = 0
  const s = src
  const group = (depth) => {
    while (s[i] === ' ') i++
    if (s[i] === '{') {
      i++
      const l = list('}', depth + 1)
      if (s[i] === '}') i++
      return l
    }
    const one = atom(depth + 1)
    return one ? [one] : []
  }
  const raw = () => {
    // the words of \text{…} as they stand
    while (s[i] === ' ') i++
    if (s[i] !== '{') return s[i] ? s[i++] : ''
    let deep = 0
    const from = ++i
    for (; i < s.length; i++) {
      if (s[i] === '{') deep++
      else if (s[i] === '}' && !deep--) break
    }
    return s.slice(from, i++)
  }
  function atom(depth) {
    const c = s[i]
    if (c === undefined || c === '}') return null
    if (depth > DEPTH) return i++, null
    if (c === '{') return { t: 'group', of: group(depth) }
    if (c !== '\\') {
      i++
      if (c === ' ') return { t: 'space', w: 0 }
      return { t: 'char', c: c === '-' ? '−' : c === '*' ? '·' : c }
    }
    const m = s.slice(i + 1).match(/^([A-Za-z]+|.)/)
    if (!m) return i++, null
    const w = m[1]
    i += 1 + w.length
    if (/[A-Za-z]/.test(w)) while (s[i] === ' ') i++
    if (w in SPACES) return { t: 'space', w: SPACES[w] }
    if (/^[dt]?frac$/.test(w)) return { t: 'frac', a: group(depth), b: group(depth) }
    if (w === 'sqrt' || w === 'nthroot') {
      let n = null
      if (s[i] === '[') {
        i++
        n = list(']', depth + 1)
        if (s[i] === ']') i++
      }
      return { t: 'sqrt', n, of: group(depth) }
    }
    if (Object.hasOwn(OVER, w)) return { t: 'over', mark: OVER[w], of: group(depth) }
    if (UPRIGHT.has(w)) return { t: 'name', s: raw() }
    if (NAMES.has(w)) return { t: 'name', s: w, gap: true }
    if (w === 'left' || w === 'right' || w === 'big' || w === 'Big') {
      // the bracket after it, as large as what it holds
      const b = s[i] === '\\' ? atom(depth) : s[i] ? { t: 'char', c: s[i++] } : null
      return b && b.c !== '.' ? { ...b, tall: w === 'left' ? 1 : w === 'right' ? -1 : 0 } : { t: 'space', w: 0, tall: w === 'left' ? 1 : -1 }
    }
    if (Object.hasOwn(SYMBOLS, w)) return { t: 'char', c: SYMBOLS[w] }
    if (w === '\\') return { t: 'space', w: 0.25 }
    return w.length === 1 ? { t: 'char', c: w } : { t: 'name', s: w }
  }
  function list(end, depth) {
    const out = []
    while (i < s.length && s[i] !== end) {
      if (s[i] === '}') {
        i++
        continue
      }
      if (s[i] === '^' || s[i] === '_') {
        const k = s[i++] === '^' ? 'sup' : 'sub'
        // "F_max" and "x_12" are typed without braces: a word or a number belongs to the index as a whole
        const run = k === 'sub' && s.slice(i).match(/^(?:[A-Za-z]{2,}|\d{2,})/)?.[0]
        if (run) i += run.length
        const of = run ? [...run].map((c) => ({ t: 'char', c })) : group(depth)
        const base = out.at(-1)
        if (base && base.t !== 'space' && !base[k]) base[k] = of
        else out.push({ t: 'group', of: [], [k]: of })
        continue
      }
      if (s[i] === "'") {
        i++
        out.push({ t: 'char', c: '′' })
        continue
      }
      const a = atom(depth)
      if (a) out.push(a)
    }
    return out
  }
  return list('', 0)
}

const n2 = (v) => Number(v.toFixed(2))
const escText = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const FONT = `font-family="'Times New Roman', Times, serif"`
const words = (s, x, y, z, color, italic) => `<text x="${n2(x)}" y="${n2(y)}" ${FONT}${italic ? ' font-style="italic"' : ''} font-size="${n2(z)}" fill="${color}" xml:space="preserve">${escText(s)}</text>`
const stroke = (d, w, color) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${n2(w)}" stroke-linecap="round" stroke-linejoin="round"/>`

// a box: its width, how far it goes above and below the line it stands on, and draw(x, y) -> SVG
function boxOf(node, z, color) {
  switch (node.t) {
    case 'space':
      return { w: node.w * z, a: 0, d: 0, draw: () => '' }
    case 'char': {
      const { c } = node
      const italic = /[A-Za-zα-ω]/.test(c)
      const pad = RELATIONS.includes(c) ? 0.24 * z : OPERATORS.includes(c) && !node.tight ? 0.18 * z : 0
      const w = wideOf(c, italic) * z
      const k = node.scale || 1 // a bracket round something tall
      const a = (/[a-zα-ω]/.test(c) && !/[bdfhkltβδζθλξφψ]/.test(c) ? 0.47 : 0.68) * z * k
      return { w: w + 2 * pad, a, d: (/[gjpqyμρφχψβη()[\]{},;]/.test(c) ? 0.21 : 0.01) * z * k, draw: (x, y) => words(c, x + pad, k > 1 ? y + 0.12 * z * (k - 1) : y, z * k, color, italic) }
    }
    case 'name': {
      const w = [...node.s].reduce((s, c) => s + wideOf(c), 0) * z
      return { w: w + (node.gap ? 0.12 * z : 0), a: 0.68 * z, d: 0.21 * z, draw: (x, y) => words(node.s, x, y, z, color) }
    }
    case 'group':
      return row(node.of, z, color)
    case 'frac': {
      const [a, b] = [row(node.a, z * 0.82, color), row(node.b, z * 0.82, color)]
      const w = Math.max(a.w, b.w, 0.4 * z) + 0.16 * z
      const mid = 0.27 * z
      const gap = 0.14 * z
      return {
        w: w + 0.12 * z, a: mid + gap + a.d + a.a, d: Math.max(0, gap + b.a + b.d - mid),
        draw: (x, y) => a.draw(x + 0.06 * z + (w - a.w) / 2, y - mid - gap - a.d) + stroke(`M${n2(x + 0.06 * z)} ${n2(y - mid)}h${n2(w)}`, z * 0.055, color) + b.draw(x + 0.06 * z + (w - b.w) / 2, y - mid + gap + b.a),
      }
    }
    case 'sqrt': {
      const b = row(node.of, z, color)
      const n = node.n?.length ? row(node.n, z * 0.55, color) : null
      const [up, down] = [Math.max(b.a, 0.6 * z) + 0.13 * z, Math.max(b.d, 0.04 * z)]
      const lead = Math.max(0, (n?.w || 0) - 0.2 * z)
      const hook = 0.55 * z
      return {
        w: lead + hook + b.w + 0.1 * z, a: up + 0.05 * z, d: down,
        draw: (x, y) => {
          const [l, h] = [x + lead, up + down]
          return stroke(`M${n2(l + 0.04 * z)} ${n2(y + down - h * 0.42)}l${n2(0.1 * z)} ${n2(-0.06 * z)}L${n2(l + 0.28 * z)} ${n2(y + down)}L${n2(l + 0.5 * z)} ${n2(y - up)}H${n2(l + hook + b.w + 0.06 * z)}`, z * 0.055, color) + b.draw(l + hook, y) + (n ? n.draw(l + 0.2 * z - n.w, y + down - h * 0.42 - 0.14 * z - n.d) : '')
        },
      }
    }
    case 'over': {
      const b = row(node.of, z, color)
      const w = Math.max(b.w, 0.34 * z)
      const h = b.a + 0.12 * z
      return {
        w, a: h + 0.12 * z, d: b.d,
        draw: (x, y) => {
          const [l, r, t] = [x + 0.03 * z, x + w + 0.03 * z, y - h]
          const m = (l + r) / 2
          const mark = { bar: `M${n2(l)} ${n2(t)}H${n2(r)}`, arrow: `M${n2(l)} ${n2(t)}H${n2(r)}M${n2(r - 0.14 * z)} ${n2(t - 0.09 * z)}L${n2(r)} ${n2(t)}L${n2(r - 0.14 * z)} ${n2(t + 0.09 * z)}`, hat: `M${n2(m - 0.16 * z)} ${n2(t)}L${n2(m)} ${n2(t - 0.12 * z)}L${n2(m + 0.16 * z)} ${n2(t)}`, dot: `M${n2(m)} ${n2(t)}h0.01` }[node.mark]
          return b.draw(x + (w - b.w) / 2, y) + stroke(mark, (node.mark === 'dot' ? 0.13 : 0.055) * z, color)
        },
      }
    }
  }
}
function row(nodes, z, color) {
  // the brackets of \left … \right are as tall as what stands between them
  const list = nodes.map((n) => ({ ...n }))
  const open = []
  list.forEach((n, i) => {
    if (n.tall === 1) open.push(i)
    if (n.tall === -1 && open.length) {
      const from = open.pop()
      const inner = row(list.slice(from + 1, i), z, color)
      const k = Math.max(1, Math.min(4, (inner.a + inner.d) / (0.92 * z)))
      if (k > 1.15) for (const b of [list[from], n]) if (b.t === 'char') b.scale = k
    }
  })
  // a sign at the start, or after another one, stands close to its number: −2, not − 2
  list.forEach((n, i) => {
    const p = list.slice(0, i).reverse().find((q) => q.t !== 'space')
    if (n.t === 'char' && '+−±'.includes(n.c) && (!p || (p.t === 'char' && (RELATIONS + OPERATORS + '([{,').includes(p.c)))) n.tight = true
  })
  const out = []
  let [w, a, d] = [0, 0, 0]
  for (const n of list) {
    const b = boxOf(n, z, color)
    const [sup, sub] = [n.sup && row(n.sup, z * 0.7, color), n.sub && row(n.sub, z * 0.7, color)]
    const up = Math.max(0.36 * z, b.a - 0.32 * z)
    const down = Math.max(0.2 * z, b.d + 0.02 * z)
    const x = w
    out.push((X, Y) => b.draw(X + x, Y) + (sup ? sup.draw(X + x + b.w + 0.06 * z, Y - up) : '') + (sub ? sub.draw(X + x + b.w + 0.02 * z, Y + down) : ''))
    w += b.w + Math.max(sup ? sup.w + 0.06 * z : 0, sub ? sub.w + 0.02 * z : 0)
    a = Math.max(a, b.a, sup ? up + sup.a : 0)
    d = Math.max(d, b.d, sub ? down + sub.d : 0)
  }
  return { w, a, d, draw: (X, Y) => out.map((f) => f(X, Y)).join('') }
}

// Words with formulas between $ signs; without $ signs all of it is a formula, or (prose) words with commands in them.
function boxFor(src, z, color, prose) {
  const s = String(src ?? '')
  const parts = s.includes('$') ? s.split('$').map((x, i) => [x, i % 2 === 1]) : [[s, !prose]]
  const boxes = parts.filter(([x]) => x).map(([x, math]) => (math ? row(parse(x), z, color) : wordsBox(x, z, color)))
  return boxes.reduce((p, b) => ({ w: p.w + b.w, a: Math.max(p.a, b.a), d: Math.max(p.d, b.d), draw: ((left, w) => (x, y) => left(x, y) + b.draw(x + w, y))(p.draw, p.w) }), { w: 0, a: 0, d: 0, draw: () => '' })
}
// prose: runs of plain words, and formulas where a command or an index stands ("side \sqrt{3} cm")
function wordsBox(s, z, color) {
  const out = []
  // words end at a space that is not inside braces: \frac{a b}{2} is one
  const list = ['']
  let deep = 0
  for (const c of s) {
    deep = Math.max(0, deep + (c === '{' ? 1 : c === '}' ? -1 : 0))
    if (!deep && c === ' ') list.push(' ', '')
    else list.push(list.pop() + c)
  }
  for (const w of list) {
    if (!w) continue
    const tex = isTex(w) || /_/.test(w)
    if (tex) out.push(...parse(w))
    else if (out.at(-1)?.prose) out.at(-1).s += w
    else out.push({ t: 'name', s: w, prose: true })
  }
  return row(out, z, color)
}
export function measure(src, size, prose = false) {
  const { w, a, d } = boxFor(src, size, '#000', prose)
  return { w, h: a + d }
}
// the label drawn around (x, y): its middle there, or its left (start) or right (end) edge
export function texSvg(src, x, y, { size = 15, anchor = 'middle', color = '#000', prose = false } = {}) {
  const b = boxFor(src, size, color, prose)
  return b.draw(anchor === 'middle' ? x - b.w / 2 : anchor === 'end' ? x - b.w : x, y + (b.a - b.d) / 2)
}
