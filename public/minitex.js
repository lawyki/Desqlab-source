// The small LaTeX of figure labels (\sqrt{3}, x^2, \vec{v} …) as SVG text and lines, drawn at once on every side: a figure
// cannot wait for the formula container. What is not known shows as its name; it never fails. No DOM.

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
// "s^2" and "s^{-1}" with real powers, as plain letters
const UP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' }
export const raised = (s) => String(s ?? '').replace(/\^(?:\{(-?\d+)\}|(-?\d+))/g, (m, a, b) => [...(a ?? b)].map((c) => UP[c]).join(''))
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

// ---- what is typed without LaTeX: "t_1 = 0", "v_0 = 5 m/s", "the force F_1"
const UNIT = '(?:mmHg|mol|bar|min|rad|cd|kat|eV|Wb|Hz|Pa|lx|lm|[a-zμµ]?°C|°C|°|%|(?:da|[fpnμµmcdhkMGT])?(?:g|m|s|A|K|N|J|W|V|C|F|T|H|L|l|Hz|Pa|eV|Wb|mol|bar)|h|Ω|[mkM]Ω)'
const POWER = '(?:\\^(?:\\{[-−]?\\d\\}|[-−]?\\d)|[⁻⁺]?[²³¹])?'
const UNITS = new RegExp(`^(\\s*)(${UNIT}${POWER}(?:\\s?[/·*]\\s?${UNIT}${POWER})*)(?![A-Za-zÀ-ɏ_^(\\\\])`)
const LETTERS = /^[A-Za-zÀ-ÖØ-öø-ɏ]+(?:['’][A-Za-zÀ-ÖØ-öø-ɏ]+|-[A-Za-zÀ-ÖØ-öø-ɏ]{2,})*/
const SIGN = /^[-+−±=<>≤≥≈≠≡·×*/]/
const SIGNS = /^\\(?:cdot|times|div|pm|mp|leq?|geq?|neq?|approx|sim|equiv|to|(?:left|right)arrow)$/
const ONE_INDEX = /^[^\s_^=+<>≤≥≈≠±·×]*_(?:\{[^}]*\}|[^\s_^=+<>≤≥≈≠±·×/]+)$/
// has it to be drawn as a formula? A lone name with an index ("F_μ") and plain words have their own drawing.
export function isFormula(src) {
  const s = String(src ?? '').trim()
  if (isTex(s)) return true
  if (/_/.test(s)) return !ONE_INDEX.test(s)
  return /[=<>≤≥≈≠±·×]|\S\s*\+\s*\S|^[-−+]\s?[\p{L}\d]/u.test(s)
}
// a number with its unit ("5 cm", "0.93 rad"): plain letters, but upright
export function isAmount(s) {
  const unit = String(s).match(/^[-−]?\d+(?:[.,]\d+)?(\D.*)$/)?.[1]
  return Boolean(unit) && UNITS.exec(unit)?.[0] === unit
}
// ---- the name of a vector: the line over it is drawn, never typed (`vec` of an arrow, public/figure.js)
const OVERS = '(?:vec|overrightarrow|bar|overline)'
const MARK = new RegExp(`\\\\${OVERS}(?![A-Za-z])`)
const MARKED = new RegExp(`\\\\${OVERS}(?:\\s*\\{((?:[^{}]|\\{[^{}]*\\})*)\\}|\\s+([A-Za-z]))`, 'g')
// has somebody written a line or an arrow over it by hand?
export const hasOver = (s) => MARK.test(String(s ?? ''))
export const withoutOver = (s) => String(s ?? '').replace(MARKED, (m, a, b) => a ?? b)
// the line goes over the letter, its index stays beside it, and a value behind "=" has none: \overline{F}_{\mu} = 5 N.
// What has a mark already gets no second one, and a mere amount ("5 N") is no name.
export function withOver(src) {
  const s = String(src ?? '').trim().replace(/^\$([^$]*)\$$/, '$1')
  if (!s || hasOver(s) || s.includes('$') || isAmount(s) || /^[-−+]?\d+(?:[.,]\d+)?$/.test(s)) return s
  const [, name, rest = ''] = s.match(/^([^=<>≤≥≈]*?)(\s*[=<>≤≥≈][\s\S]*)?$/)
  if (!name) return s
  const m = name.match(/^([^_^{}'′]+)(['′]*)((?:_(?:\{[^{}]*\}?|[^\s_^{}]*)|\^(?:\{[^{}]*\}?|\\[A-Za-z]+|[-−]?[A-Za-z\d]?))*)$/)
  if (!m) return `\\overline{${readable(name)}}${rest}`
  const index = m[3].replace(/_([^\s_^{}]+)/g, (q, w) => (/^\\?[A-Za-z]+$/.test(w) ? q : `_{${w}}`))
  return `\\overline{${readable(m[1])}}${m[2]}${index}${rest}`
}
// the text as LaTeX: words and units upright with their spaces, letters and numbers as in a formula. In prose a short
// run of letters is a word too, unless it stands at a sign ("a = 5").
export function readable(src, prose = false) {
  const s = String(src ?? '')
  if (s.includes('$')) return s.split('$').map((x, i) => (i % 2 ? x : x && `\\text{${x}}`)).join('')
  const out = [] // { k: 'word' | 'short' | 'sign' | 'num' | 'gap' | 'tex', s }
  const put = (k, x) => out.push({ k, s: x })
  let i = 0
  while (i < s.length) {
    const rest = s.slice(i)
    const near = out.findLast((q) => q.k !== 'gap')
    let m
    if ((m = near?.k === 'num' && !out.at(-1)?.unit && rest.match(UNITS)) && (m[1] || m[2].length > 1 || '°%Ω'.includes(m[2]))) {
      out.push({ k: 'word', s: m[2].replace(/\^\{?([-−]?\d)\}?/g, (q, n) => `}^{${n}}\\text{`).replace(/\*/g, '·'), unit: true, thin: true })
    } else if ((m = rest.match(/^\s+/))) put('gap', m[0])
    else if ((m = rest.match(/^\\[A-Za-z]+/))) {
      // a command with all of its groups
      let j = m[0].length
      for (;;) {
        const g = rest.slice(j).match(/^\s*[{[]/)
        if (!g || (g[0].endsWith('[') && m[0] !== '\\sqrt')) break
        let deep = 0
        for (j += g[0].length - 1; j < rest.length; j++) {
          if ('{['.includes(rest[j])) deep++
          else if ('}]'.includes(rest[j]) && !--deep) break
        }
        j++
      }
      m = [rest.slice(0, j)]
      put(SIGNS.test(m[0]) ? 'sign' : 'tex', m[0] + (/[A-Za-z]$/.test(m[0]) ? ' ' : ''))
      m = [m[0].slice(0, j)]
    } else if ((m = rest.match(/^\\./))) put('tex', m[0])
    else if ((m = rest.match(/^[_^](?:\{[^}]*\}?|[A-Za-z]+|\d+|.)?/))) {
      const w = m[0].slice(1)
      if (near?.k === 'short') near.k = 'tex'
      put('tex', m[0][0] + (/^[A-Za-z]{2,}$/.test(w) ? (/[Α-Ωα-ω]/.test(SYMBOLS[w] || '') ? `{\\${w}}` : m[0][0] === '_' ? `{${w}}` : w) : w))
    } else if ((m = rest.match(LETTERS))) {
      const w = m[0]
      const after = rest.slice(w.length)
      const f = !prose && w.match(/^([a-zA-Z]{0,3}?)(arcsin|arccos|arctan|sinh|cosh|tanh|sin|cos|tan|log|ln|lg)$/)
      if (/^[_^]/.test(after)) {
        // the index belongs to the last letter, or to the whole word
        if (w.length > 3) put('word', w)
        else put('tex', w)
      } else if (f) {
        if (f[1]) put('tex', f[1])
        put('tex', `\\${f[2]} `)
      } else put(w.length > 2 && /[aeiouyäöåáéíóú]/i.test(w) ? (w.length === 3 ? 'three' : 'word') : 'short', w)
    } else if ((m = rest.match(/^\d+(?:[.,]\d+)*/))) put('num', m[0])
    else if ((m = rest.match(SIGN))) put('sign', m[0])
    else {
      m = [String.fromCodePoint(rest.codePointAt(0))]
      put('tex', m[0])
    }
    i += m[0].length
  }
  // short runs of letters: products ("F = ma") or words ("t_1 is the start")
  const solid = out.filter((q) => q.k !== 'gap')
  const plain = (q) => q && !q.unit && (q.k === 'word' || (q.k === 'three' && !solid.some((x) => x.k === 'sign')))
  for (const way of [solid, [...solid].reverse()]) way.forEach((q, n) => {
    if (q.k !== 'short' && q.k !== 'three') return
    const [a, b] = [way[n - 1], way[n + 1]]
    const sign = a?.k === 'sign' || b?.k === 'sign'
    if (q.k === 'three') {
      if (prose || !sign || plain(a) || plain(b)) q.k = 'word'
    } else if (!sign && (prose || (q.s.length > 1 && (plain(a) || plain(b))))) q.k = 'word'
  })
  const word = (q) => q?.k === 'word'
  return out.map((q, n) => {
    if (q.k === 'gap') return word(out[n - 1]) || word(out[n + 1]) || /[,;:]$/.test(out[n - 1]?.s || '') || (prose && ![out[n - 1], out[n + 1]].some((x) => x?.k === 'sign')) ? '\\ ' : ' '
    return word(q) ? `${q.thin ? '\\,' : ''}\\text{${q.s}}` : q.s
  }).join('').replaceAll('\\text{}', '')
}
const boxFor = (src, z, color, prose) => row(parse(readable(src, prose)), z, color)
export function measure(src, size, prose = false) {
  const { w, a, d } = boxFor(src, size, '#000', prose)
  return { w, h: a + d, up: a, down: d }
}
// the label drawn around (x, y): its middle there, or its left (start) or right (end) edge. base: y is where
// its letters stand
export function texSvg(src, x, y, { size = 15, anchor = 'middle', color = '#000', prose = false, base = false } = {}) {
  const b = boxFor(src, size, color, prose)
  return b.draw(anchor === 'middle' ? x - b.w / 2 : anchor === 'end' ? x - b.w : x, base ? y : y + (b.a - b.d) / 2)
}
