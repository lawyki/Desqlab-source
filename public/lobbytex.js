// The formulas in the lobbies' own texts (names of topics, blurbs, "why it matters", what a lobby covers), set as LaTeX.
// The texts themselves stay plain ("R sin(x+φ), equations and extreme values"): they are also names of sets, link
// previews, labels and what the search looks in. This says which parts of them are formulas and how those are written;
// the same ones stand in the Finnish texts. test/lobbytex.test.mjs finds a lobby text whose formula is missing here.
//
//   lobbyTex(text)   -> HTML: the text in the app's language, its formulas set; without formulas simply the escaped text
//   marked(text)     -> the text with its formulas between $ signs (texmath.js)

import { t } from './i18n.js'
import { rich } from './texmath.js'

const op = (s) => `\\operatorname{${s}} `
// as the text has it → LaTeX; true: the same; a list: several formulas with the text's own signs between them
const FORMULAS = {
  // trigonometry
  'a sin x + b cos x = R sin(x+φ)': 'a \\sin x + b \\cos x = R \\sin(x + φ)',
  'a sin x + b cos x': 'a \\sin x + b \\cos x',
  'a sin(bx+c)+d': 'a \\sin(bx + c) + d',
  'R sin(x+φ)': 'R \\sin(x + φ)',
  'lim sin x / x = 1': `${op('lim')}\\sin x / x = 1`,
  'sin x / x → 1': '\\sin x / x → 1',
  'sin x / x': '\\sin x / x',
  'sin² + cos² = 1': '\\sin^2 + \\cos^2 = 1',
  'tan = sin/cos': '\\tan = \\sin/\\cos',
  'sin(θ±φ)': '\\sin(θ ± φ)',
  'cos(θ±φ)': '\\cos(θ ± φ)',
  'tan(θ±φ)': '\\tan(θ ± φ)',
  'sin f = sin g': '\\sin f = \\sin g',
  'cos f = cos g': '\\cos f = \\cos g',
  'sin 75°': '\\sin 75°',
  'cos 36°': '\\cos 36°',
  'sin 2θ': '\\sin 2θ',
  'cos 2θ': '\\cos 2θ',
  '½ab sin θ': '\\frac{1}{2}ab \\sin θ',
  '½ab sin C': '\\frac{1}{2}ab \\sin C',
  'area = abc/4R': '\\text{area} = abc/4R',
  'ala = abc/4R': '\\text{ala} = abc/4R',
  'sin': '\\sin',
  'cos': '\\cos',
  'tan': '\\tan',
  'log': '\\log',
  arcsin: op('arcsin').trim(),
  arccos: op('arccos').trim(),
  arctan: op('arctan').trim(),
  // algebra
  '(a+b)^n': '(a + b)^n',
  '(a±b)²': '(a ± b)^2',
  '(a+b)(a−b)': '(a + b)(a − b)',
  'ax²+bx+c = a(x−x₁)(x−x₂)': 'ax^2 + bx + c = a(x − x_1)(x − x_2)',
  'a²+b²+c² ≥ ab+bc+ca': 'a^2 + b^2 + c^2 ≥ ab + bc + ca',
  'x^n = a': true,
  'xⁿ = a': 'x^n = a',
  't = x²': 't = x^2',
  'n = 2, 3': true,
  'P/Q = 0': true,
  'Q ≠ 0': true,
  'D < 0': true,
  'x > 0': true,
  '√(ab) = √a√b': '\\sqrt{ab} = \\sqrt{a}\\sqrt{b}',
  '√(a²) = |a|': '\\sqrt{a^2} = |a|',
  '|f(x)| = a': true,
  '|f(x)| = |g(x)|': true,
  'a^f(x) = a^g(x)': 'a^{f(x)} = a^{g(x)}',
  'a^b': true,
  'a | b': 'a ∣ b',
  'mod n': '\\text{mod}\\ n',
  'modulo n': '\\text{modulo}\\ n',
  'log₂3': '\\log_2 3',
  '√2 ∉ ℚ': '\\sqrt{2} ∉ ℚ',
  '√2': '\\sqrt{2}',
  'x² − dy² = 1': 'x^2 − dy^2 = 1',
  '3×3': true,
  '4×4': true,
  '2×2': true,
  'A x = b': 'Ax = b',
  'det(AB) = det A det B': `${op('det')}(AB) = ${op('det')}A ${op('det')}B`,
  'e^A': true,
  'k, k², k³': ['k', 'k^2', 'k^3'],
  'V − E + F = 2': true,
  'E(X)': true,
  // calculus and beyond
  'y − f(a) = f′(a)(x − a)': true,
  'y′ = ky': true,
  'x′ = Ax': true,
  'f″': 'f′′',
  'x → ±∞': true,
  '±∞': true,
  'ζ(2)': true,
  'Σ1/nᵖ': 'Σ1/n^p',
  '∫e^{−x²}': '∫e^{−x^2}',
  'e^{iθ}': true,
  'z²': 'z^2',
  '1/z': true,
  'eᶻ': 'e^z',
  'ε-δ': ['ε', 'δ'],
  'δ(ε)': true,
  'N(ε)': true,
  'π₁': 'π_1',
  'r = r₀ + ts': 'r = r_0 + ts',
  'a × b': true,
  // physics
  'Q = cmΔT': true,
  'pV = nRT': true,
  'pΔV': true,
  'c = fλ': true,
  'v = fλ': true,
  // on their own
  'ℝⁿ': 'ℝ^n',
  'ℝ³': 'ℝ^3',
  'ℝ': true,
  'ℂ': true,
  'ℚ': true,
  '⇔': true,
  '⇒': true,
  'ε': true,
  'φ': true,
}
// the longest first; one that begins or ends with a letter is not a piece of a longer word
const WORD = /[\p{L}\d]/u
const plain = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const FIND = new RegExp(
  Object.keys(FORMULAS)
    .sort((a, b) => b.length - a.length)
    .map((k) => (WORD.test([...k][0]) ? '(?<![\\p{L}\\d])' : '') + plain(k) + (WORD.test([...k].at(-1)) ? '(?![\\p{L}\\d])' : ''))
    .join('|'),
  'gu'
)
const put = (k) => {
  const f = FORMULAS[k]
  if (Array.isArray(f)) return f.map((x) => `$${x}$`).join(k.includes(', ') ? ', ' : '-')
  return `$${f === true ? k : f}$`
}
export const marked = (text) => String(text ?? '').replace(FIND, put)

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
// translated whole and set after that, as richTag does (data-rich: a language the browser translates reads it too)
const inside = (text) => rich(marked(t(text)))
export function lobbyTex(text) {
  const s = String(text ?? '')
  return marked(s) === s ? esc(s) : `<span data-rich="${esc(s)}" data-lobbytex translate="no">${inside(s)}</span>`
}
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('desq-lang', () => document.querySelectorAll('[data-lobbytex]').forEach((el) => (el.innerHTML = inside(el.dataset.rich))))
}
