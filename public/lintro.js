// A lobby's first visit: three short steps (what it is, why it matters, where it is used), then the lobby.
// The same words come back on the lobby page, with a little more depth and the sources.
// Written for anyone, from a first-year student to a mathematician: exact, short, no hype.
// Formulas stand between $ signs, in the LaTeX that texmath.js knows.

import { t } from './i18n.js'
import { richTag, texReady } from './texmath.js'

// ---- the step icons: each one draws the idea of its step, in one line weight
const line = (d, w = 2.4, more = '') => `<path d="${d}" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" fill="none"${more}/>`
const soft = (d) => line(d, 1.6, ' stroke-dasharray="2.5 3.5" opacity=".7"')
const dot = (x, y, r = 3.4) => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor"/>`
const ring = (x, y, r, w = 2.4, o = 1) => `<circle cx="${x}" cy="${y}" r="${r}" stroke="currentColor" stroke-width="${w}" fill="none" opacity="${o}"/>`
const plot = (f, a = 6, b = 42, n = 48) => Array.from({ length: n + 1 }, (_, k) => a + ((b - a) * k) / n).map((x, k) => `${k ? 'L' : 'M'}${x.toFixed(1)} ${f(x).toFixed(1)}`).join('')
const bars = (hs, x0, step, base = 40) => hs.map((h, k) => line(`M${x0 + k * step} ${base}V${base - h}`, 4)).join('')
const grow = (x) => 34 - 2.2 * Math.exp((x - 6) / 8)
const tide = (x) => 24 - 7 * Math.sin(((x - 6) * 2 * Math.PI) / 36) - 6 * Math.sin(((x - 6) * 2 * Math.PI) / 12)
const rough = (x) => 25 - 9 * [0, 1, 2, 3].reduce((a, k) => a + 0.55 ** k * Math.cos(3 ** k * ((x - 6) / 36) * 2 * Math.PI), 0) * 0.8

export const ICONS = {
  'analytic-geometry': [
    line('M8 40h34M8 40V6') + soft('M8 18h22v22') + dot(30, 18, 4.2),
    ring(22, 26, 12.5) + line('M4 40 44 10') + dot(11.7, 34.2, 3.2) + dot(34.2, 17.4, 3.2),
    ring(16, 18, 11, 1.8, 0.75) + ring(32, 18, 11, 1.8, 0.75) + ring(24, 31, 11, 1.8, 0.75) + dot(24, 22.4),
  ],
  'algebra-1': [
    line('M8 8h20v20H8z') + line('M28 8h12v20M8 28v12h20', 1.8) + soft('M28 40h12V28'), // the square to complete
    line('M5 28h38', 1.8) + line(plot((x) => 28 + 12 * (1 - ((x - 24) / 13) ** 2), 8, 40)) + dot(11, 28, 3) + dot(37, 28, 3), // where it is zero
    line('M8 8h11v11H8zM29 8h11v11H29zM8 29h11v11H8z') + dot(31, 31, 2.4) + dot(39, 31, 2.4) + dot(35, 35, 2.4) + dot(31, 39, 2.4) + dot(39, 39, 2.4), // data as a polynomial
  ],
  'algebra-2': [
    soft('M8 40 40 8') + line(plot(grow, 6, 25)) + line(plot(grow, 6, 25).replace(/([ML])([\d.]+) ([\d.-]+)/g, (_, c, px, py) => `${c}${(48 - py).toFixed(1)} ${(48 - px).toFixed(1)}`)), // an exponential and its mirror, the logarithm
    line('M6 30h36') + [0, 0.301, 0.477, 0.602, 0.699, 0.778, 0.845, 0.903, 0.954, 1].map((v, k) => line(`M${(6 + 36 * v).toFixed(1)} 30v${k === 0 || k === 9 ? -16 : -8}`, 1.8)).join(''), // equal ratios, equal lengths
    ring(24, 24, 15, 1.8, 0.75) + line('M24 24h15M24 24 16.5 11M24 24 16.5 37', 1.8) + dot(39, 24) + dot(16.5, 11) + dot(16.5, 37), // three cube roots of one
  ],
  'calculus-1': [
    line(plot((x) => 40 - ((x - 6) ** 2) / 42, 6, 42)) + line('M14 41 42 17', 1.8, ' opacity=".8"') + dot(26, 30.5, 3.6),
    line('M6 40h36', 1.8) + [11, 17, 23, 29, 35].map((x) => line(`M${x} 38V${(30 - 14 * Math.sin((x - 6) / 14)).toFixed(1)}`, 3.2, ' opacity=".65"')).join('') + line(plot((x) => 26 - 14 * Math.sin((x - 6) / 14), 6, 40)),
    `<g transform="rotate(-24 24 24)"><ellipse cx="24" cy="24" rx="18" ry="10" stroke="currentColor" stroke-width="2.2" fill="none"/></g>` + dot(15, 28, 4.4) + dot(38, 14.5, 2.8),
  ],
  proof: [
    ring(9, 24, 5) + ring(39, 24, 5) + dot(24, 24, 4.6) + line('M14.5 24h4M29.5 24h4'),
    [0, 1, 2].flatMap((r) => [0, 1, 2, 3].map((c) => (r === 2 && c === 3 ? ring(39, 36, 4.2, 2.2) : dot(9 + c * 10, 12 + r * 12, 2.8)))).join(''), // it holds, and holds, and then it does not
    line('M12 12h24v24H12z') + line('m18 24 4.5 4.500L31 19.5') + line('M18 12V6M30 12V6M18 42v-6M30 42v-6M12 18H6M12 30H6M42 18h-6M42 30h-6', 1.8),
  ],
  'real-analysis': [
    soft('M6 16h36M6 30h36') + line(plot((x) => 23 - 15 * Math.exp(-(x - 6) / 8) * Math.cos((x - 6) / 2.6), 6, 42)),
    line(plot(rough, 6, 42, 160), 1.6),
    line('M4 24h40', 1.8) + line('M12 14H8v20h4M36 14h4v20h-4') + line('M19 18h-3v12h3M29 18h3v12h-3', 1.8) + dot(24, 24, 3),
  ],
  'sequences-finance': [
    bars([6, 12, 18, 24, 30], 9, 7.5),
    [0, 1, 2, 3, 4, 5].map((k) => dot(8 + k * 6.4, +(39 - 3.2 * (1.58 ** k - 1)).toFixed(1), 2.8)).join('') + line('M6 42h36', 1.8),
    soft('M6 13h36') + line('M6 40V27l8 5V20l8 6V16l8 6V13l8 7V13'), // doses that settle
  ],
  'trig-1': [
    line('M7 38h32V12z') + line('M18 38a11 11 0 0 0-2.4-6.9', 1.8) + line('M33 38v-6h6', 1.8),
    line('M6 36 17 14l12 20L41 12M6 36l23-2M17 14l24-2', 2) + dot(6, 36, 2.8) + dot(17, 14, 2.8) + dot(29, 34, 2.8) + dot(41, 12, 2.8),
    ring(15, 24, 9, 2) + line('M15 24 21.4 17.6', 1.8) + dot(21.4, 17.6, 2.8) + line(plot((x) => 24 - 9 * Math.sin(((x - 24) * 2 * Math.PI) / 20), 24, 44)),
  ],
  'trig-2': [
    line(plot((x) => 24 - 5 * Math.sin(((x - 6) * 2 * Math.PI) / 36)), 1.6, ' opacity=".6"') + line(plot((x) => 24 - 7 * Math.cos(((x - 6) * 2 * Math.PI) / 36)), 1.6, ' opacity=".6"') + line(plot((x) => 24 - 5 * Math.sin(((x - 6) * 2 * Math.PI) / 36) - 7 * Math.cos(((x - 6) * 2 * Math.PI) / 36)), 2.8), // two waves and their sum
    line(plot(tide, 6, 42, 90), 2) + line('M6 42h36', 1.6, ' opacity=".7"'),
    dot(24, 30, 3.4) + line('M24 30v12') + line('M17 23a10 10 0 0 0 0 14M31 23a10 10 0 0 1 0 14') + line('M11.5 17.500a18 18 0 0 0 0 25M36.5 17.500a18 18 0 0 1 0 25', 1.8, ' opacity=".7"'),
  ],
}
const iconHtml = (id, k) => `<svg viewBox="0 0 48 48" aria-hidden="true">${ICONS[id]?.[k] || ''}</svg>`

// ---- the words: what and why are the first two steps, `used` the third; lead, body and sources go on the page
export const INTROS = {
  'algebra-1': {
    what: 'An equation describes a number you do not know yet. Algebra is the set of moves that rewrite it, without changing the answer, until the number is in plain sight.',
    why: 'Write $x^2 + 10x = 39$ as $(x + 5)^2 = 64$ and the answer can be read off. Most of algebra is finding the form in which a hard question is easy.',
    lead: 'Most of algebra is finding the form in which a hard question is easy.',
    body: 'Around 820 in Baghdad, al-Khwarizmi solved $x^2 + 10x = 39$ by completing a square, and the word algebra comes from the title of his book. This lobby works the same way. A product that equals zero splits one equation into several smaller ones. A sign chart shows where an expression is positive. A discriminant counts the solutions before you find any. The idea reaches far: a QR code treats its data as a polynomial, and because a few values are enough to fix a polynomial, a scratched code can still be read.',
    used: ['Error-correcting codes', 'Computer graphics', 'Physics of motion', 'Engineering design', 'Economics', 'Software'],
    sources: ['Al-Khwarizmi. The Algebra of Mohammed ben Musa, trans. F. Rosen. London, 1831.', 'Reed, I. S. and Solomon, G. Polynomial Codes over Certain Finite Fields. Journal of the Society for Industrial and Applied Mathematics 8(2), 1960, 300–304.'],
  },
  'algebra-2': {
    what: 'Some questions lie beyond polynomials. Which power of $2$ is $1000$? Which number squares to $−1$? Each one asks for a new tool that still obeys the old rules.',
    why: 'A logarithm turns multiplication into addition. That is why pH, decibels and earthquake magnitudes use one: it brings an enormous range down to a readable scale.',
    lead: 'When the old tools cannot answer, algebra adds a new one and keeps the rules.',
    body: 'Napier published his logarithms in 1614 to spare people long multiplications, and Kepler used them for his planetary tables. Bombelli set out the rules for complex numbers in 1572, because the formula for cubic equations passed through them even when the answers were real. In this lobby each tool has one clear job. Absolute values split a problem into cases. Logarithms bring an unknown down from the exponent. AM-GM and Cauchy-Schwarz find a smallest value without calculus. Complex numbers give every quadratic equation a solution.',
    used: ['Sound and decibels', 'Acidity and pH', 'Radiocarbon dating', 'Electrical engineering', 'Signal processing', 'Population growth'],
    sources: ['Bombelli, R. L’Algebra. Bologna, 1572.', 'Napier, J. Mirifici Logarithmorum Canonis Descriptio. Edinburgh, 1614.', 'Kepler, J. Tabulae Rudolphinae. Ulm, 1627.'],
  },
  'analytic-geometry': {
    what: 'Give every point two numbers and every shape becomes an equation. A circle is $x^2 + y^2 = r^2$, a line is $y = kx + b$.',
    why: 'A question about shapes turns into algebra that can be solved exactly. That is how a machine draws, measures and intersects things it never sees.',
    lead: 'Give every point two numbers and every shape becomes an equation. A question about shapes turns into algebra that can be solved exactly.',
    body: 'Descartes and Fermat, independently in the 1630s, tied geometry to algebra with coordinates. In this lobby you use it the way an engineer does: a condition in words becomes an equation, you solve it, and you read the answer back as a picture. Where two figures meet is a system of equations. A locus is every point that obeys one rule. A satellite receiver does the same thing: it measures its distances to several satellites and solves for the one point that fits them all.',
    used: ['Satellite positioning', 'Computer graphics', 'Robotics', 'CAD and manufacturing', 'Orbits and optics', 'Medical imaging', 'Economics'],
    sources: ['Descartes, R. La Géométrie. Appendix to the Discours de la méthode. Leiden, 1637.', 'Boyer, C. B. History of Analytic Geometry. Scripta Mathematica, New York, 1956.', 'Kaplan, E. D. and Hegarty, C. J. (eds.) Understanding GPS/GNSS: Principles and Applications, 3rd ed. Artech House, 2017.'],
  },
  'calculus-1': {
    what: 'Calculus answers two questions about change: how fast is it happening right now, and how much has it added up to?',
    why: 'The two questions undo each other. Speed comes from distance, and distance comes back from speed. That one fact turns an endless sum into a short calculation.',
    lead: 'How fast is it changing right now, and how much has it added up to? The two questions undo each other.',
    body: 'Leibniz published his rules in 1684, and Newton’s mechanics of 1687 rests on the same ideas. Making them precise took much longer, and that is the job of the limit. In this lobby a derivative is a question you can put to any curve: where does it rise, where does it turn, what is the best choice? An integral then adds up thin slices, whether they are strips of an area, discs of a solid or moments of a changing flow. Many laws of physics are statements about rates, and solving them means integrating.',
    used: ['Mechanics and spaceflight', 'Machine learning', 'Weather and climate models', 'Medicine', 'Economics', 'Engineering design'],
    sources: ['Leibniz, G. W. Nova methodus pro maximis et minimis. Acta Eruditorum, October 1684.', 'Newton, I. Philosophiae Naturalis Principia Mathematica. London, 1687.', 'Spivak, M. Calculus, 4th ed. Publish or Perish, 2008.'],
  },
  proof: {
    what: 'A proof is a chain in which every link holds. If the start is true, the end is true, in every case and not only in the ones you tried.',
    why: '$n^2 + n + 41$ is prime for every $n$ from $0$ to $39$. At $n = 40$ it is $41^2$. Examples can suggest a rule. Only a proof can settle it.',
    lead: 'Examples can suggest a rule. Only a proof can settle it.',
    body: 'Euclid ordered geometry this way around 300 BC, and mathematics still works by that standard. In this lobby an arrow is a promise: $⇔$ says the step also runs backwards, $⇒$ says only that it runs forwards. Induction proves infinitely many cases with two finite checks. A contradiction shows that the opposite cannot be true. One counterexample ends a claim for good. The same care now protects software: the CompCert compiler comes with a machine-checked proof that it preserves the meaning of the programs it translates.',
    used: ['Verified software', 'Chip design', 'Cryptography', 'Algorithms', 'Law and argument', 'All of mathematics'],
    sources: ['Euclid. The Thirteen Books of the Elements, trans. T. L. Heath, 2nd ed. Cambridge University Press, 1926.', 'Leroy, X. Formal verification of a realistic compiler. Communications of the ACM 52(7), 2009, 107–115.', 'Velleman, D. J. How to Prove It, 3rd ed. Cambridge University Press, 2019.'],
  },
  'real-analysis': {
    what: 'Real analysis is calculus with nothing taken on trust. That a value “gets close” becomes a precise claim, one you can prove or refute.',
    why: 'Intuition fails near infinity. In 1872 Weierstrass presented a curve that is continuous everywhere and has a tangent nowhere. Only exact definitions can handle such a thing.',
    lead: 'Calculus with nothing taken on trust: every limit is a claim you can prove or refute.',
    body: 'At its core is a game with two players. One names a tolerance $ε$, you answer with a $δ$ that guarantees it, and the limit exists if you always have an answer. Underneath lies completeness: the real line has no gaps, while the rational numbers miss $\\sqrt{2}$. The intermediate value theorem and the extreme value theorem both rest on that one property. Cantor showed in 1874 that the real numbers cannot be listed, so infinities come in different sizes. Numerical methods use the same kind of argument: an error bound is an $ε$ with a guarantee attached.',
    used: ['Numerical methods', 'Probability theory', 'Differential equations', 'Fourier analysis', 'Optimisation', 'Quantum mechanics'],
    sources: ['Weierstrass, K. Über continuirliche Functionen eines reellen Arguments, die für keinen Werth des letzteren einen bestimmten Differentialquotienten besitzen. Königliche Akademie der Wissenschaften, Berlin, 1872.', 'Cantor, G. Über eine Eigenschaft des Inbegriffes aller reellen algebraischen Zahlen. Journal für die reine und angewandte Mathematik 77, 1874, 258–262.', 'Rudin, W. Principles of Mathematical Analysis, 3rd ed. McGraw-Hill, 1976.'],
  },
  'sequences-finance': {
    what: 'A sequence describes anything that happens in steps: a balance each year, a payment each month, a dose each day.',
    why: 'Add the same percentage again and again and growth feeds on itself. At 7 % a year, savings double in about ten years. So does an unpaid debt.',
    lead: 'Add the same percentage again and again and growth feeds on itself.',
    body: 'Two sums do most of the work. The arithmetic sum adds terms that grow by equal steps, the geometric sum adds terms that grow by equal ratios. A loan is a geometric sum in disguise: a payment is worth less the later it comes, and together the payments are worth exactly what you borrowed. Fibonacci was already comparing payments made at different times in his Liber Abaci of 1202. The rule $\\text{next} = \\text{rate} × \\text{now} + \\text{change}$ also describes a medicine taken every day: the level climbs, then settles where each dose replaces what the body has removed.',
    used: ['Loans and mortgages', 'Savings and pensions', 'Medicine doses', 'Fish stocks', 'Company valuation', 'Algorithms'],
    sources: ['Goetzmann, W. N. Fibonacci and the Financial Revolution. NBER Working Paper 10352, 2004.', 'Rowland, M. and Tozer, T. N. Clinical Pharmacokinetics and Pharmacodynamics, 4th ed. Lippincott Williams & Wilkins, 2011.'],
  },
  'trig-1': {
    what: 'Fix the angles of a triangle and you fix its proportions. Sine, cosine and tangent are the names of those proportions.',
    why: 'Measure one side and two angles, and you know a distance nobody has walked. Chains of triangles measured the size and shape of the Earth this way.',
    lead: 'Measure one side and two angles, and you know a distance nobody has walked.',
    body: 'Between 1816 and 1855 Struve’s survey carried a chain of 258 triangles from Hammerfest in Norway to the Black Sea, through Finland, to find the exact shape of the Earth. This lobby starts from the same triangle, and the sine and cosine laws open every other one. Then the unit circle sets the angle free. It can turn past $90°$ and past a full circle, and sine and cosine become waves: a point going steadily round a circle, seen from the side, moves exactly like a sine.',
    used: ['Surveying and maps', 'Astronomy', 'Navigation', 'Sound and music', 'Tides', 'Architecture', 'Game engines'],
    sources: ['UNESCO World Heritage List, no. 1187: Struve Geodetic Arc. Inscribed 2005.', 'Van Brummelen, G. The Mathematics of the Heavens and the Earth: The Early History of Trigonometry. Princeton University Press, 2009.'],
  },
  'trig-2': {
    what: 'Add two waves of the same frequency and the result is a single wave of that frequency. Trigonometry II is the algebra that makes this exact.',
    why: 'Complicated signals are sums of simple waves. A JPEG photo is stored as amounts of cosine waves, and the ones your eye would hardly notice are rounded away.',
    lead: 'Complicated signals are sums of simple waves, and these formulas are how waves add.',
    body: 'Nearly everything here grows from two formulas, $\\sin(x + y)$ and $\\cos(x + y)$. Set $y = x$ and you have the double angles. Read them backwards and $a \\sin x + b \\cos x$ becomes $R \\sin(x + φ)$, so its largest value is simply $R$. The inverse functions answer the opposite question, which angle it was, once a range has been agreed on. Fourier showed how far the idea goes in his 1822 book on heat, where he built functions out of sines and cosines. The cosine transform behind JPEG was published in 1974.',
    used: ['Image compression', 'Radio and Wi-Fi', 'Music and audio', 'Alternating current', 'Vibrations in structures', 'MRI scans'],
    sources: ['Fourier, J. Théorie analytique de la chaleur. Firmin Didot, Paris, 1822.', 'Ahmed, N., Natarajan, T. and Rao, K. R. Discrete Cosine Transform. IEEE Transactions on Computers C-23(1), 1974, 90–93.'],
  },
}

export const has = (id) => !!INTROS[id]

// a text in the app's language with its formulas set as LaTeX; "7 %" stays on one line (a formula always does)
const words = (s, cls) => richTag(s.replace(/(\d) (%)/g, '$1\u00a0$2'), 'p', `class="${cls}"`)

// which introductions this browser has shown: ids with spaces between them, or "all" (none are shown on their own)
const KEY = 'desq-lobby-intros'
const shown = () => (localStorage.getItem(KEY) || '').split(' ').filter(Boolean)
export function seen(id) {
  try {
    const s = shown()
    return s.includes('all') || s.includes(id)
  } catch {
    return true // no storage: better never than every time
  }
}
function markSeen(id) {
  try {
    if (!seen(id)) localStorage.setItem(KEY, [...shown(), id].join(' '))
  } catch {}
}

// the lobbies whose page has been open in this browser: the first way into any other leads to its page
const VISITS = 'desq-lobby-visits'
const visits = () => (localStorage.getItem(VISITS) || '').split(' ').filter(Boolean)
export function visited(id) {
  try {
    return seen(id) || visits().includes(id)
  } catch {
    return true
  }
}
export function markVisited(id) {
  try {
    if (!visits().includes(id)) localStorage.setItem(VISITS, [...visits(), id].join(' '))
  } catch {}
}

// the section on the lobby page, under the band
export function sectionHtml(id, esc) {
  const x = INTROS[id]
  if (!x) return ''
  return `<section class="lx-about" aria-label="About this lobby">
    ${words(x.lead, 'lx-lead')}
    <div class="lx-cols"><div><p class="eyebrow">What it is and how you use it</p>${words(x.body, 'lx-body')}</div>
    <div><p class="eyebrow">Where it is used</p><ul class="lx-chips">${x.used.map((u) => `<li>${esc(u)}</li>`).join('')}</ul></div></div>
    <details class="lx-src"><summary>Sources</summary><ol translate="no">${x.sources.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></details>
  </section>`
}

// Another place opens while it is up (⌘K works over it): it goes, so that place is not behind it.
let closeOpen = null
export const leave = () => closeOpen?.()

// the three steps, over the lobby. `look` gives the lobby's lit band: { cls, style, art }.
export function open(id, { title, look, esc, skip = 'Skip, show the lobby' }) {
  const x = INTROS[id]
  if (!x || document.querySelector('.lx')) return
  const steps = [{ title, text: x.what }, { title: 'Why it matters', text: x.why }, { title: 'Where it is used', chips: x.used }]
  const last = steps.length - 1
  const el = document.createElement('dialog') // a real dialog: focus stays inside, and goes back when it closes
  el.className = 'lx'
  el.setAttribute('aria-labelledby', 'lx-h')
  el.innerHTML = `<div class="lx-spot"><div class="lx-card" tabindex="-1">
    <div class="lx-top aband ${look.cls}" style="${look.style}">${look.art}<span class="dots" aria-hidden="true"></span><span class="lx-tile" aria-hidden="true"></span></div>
    <div class="lx-in"><div class="lx-say" aria-live="polite"><p class="lx-n eyebrow"></p><h2 id="lx-h"></h2><div class="lx-mid"></div></div>
    <div class="lx-dots" aria-hidden="true">${steps.map(() => '<i></i>').join('')}</div>
    <button type="button" class="btn primary lx-next"></button><div class="lx-foot"><button type="button" class="lx-skip">${esc(skip)}</button></div></div></div></div>`
  const q = (s) => el.querySelector(s)
  const midHtml = (s) => (s.chips ? `<ul class="lx-chips">${s.chips.map((u) => `<li>${esc(u)}</li>`).join('')}</ul>` : words(s.text, 'lx-t'))
  // The first two steps share one height (the taller text), the last is as low as its chips: the card glides between.
  // Measured in the page, so another language or a narrow phone gets its own heights.
  const fit = () => {
    const mid = q('.lx-mid')
    const probe = document.createElement('div')
    probe.className = 'lx-mid lx-probe'
    mid.after(probe)
    const hs = steps.map((s) => {
      probe.innerHTML = midHtml(s)
      const texts = document.createTreeWalker(probe, NodeFilter.SHOW_TEXT) // what the page's language makes of it
      while (texts.nextNode()) if (!texts.currentNode.parentElement.closest('.mx')) texts.currentNode.data = t(texts.currentNode.data)
      return probe.offsetHeight
    })
    probe.remove()
    mid.style.height = (i === last ? hs[last] : Math.max(...hs.slice(0, last))) + 'px'
  }
  let i = -1
  let swap = 0
  // what the step says, and its icon drawn stroke by stroke
  const say = () => {
    const s = steps[i]
    q('.lx-tile').innerHTML = iconHtml(id, i)
    for (const n of q('.lx-tile').querySelectorAll('path:not([stroke-dasharray]), [stroke]:not(path)')) {
      n.setAttribute('pathLength', '1')
      n.classList.add('lx-draw')
    }
    q('.lx-n').textContent = `${i + 1} of ${steps.length}`
    q('#lx-h').textContent = s.title
    q('.lx-mid').innerHTML = midHtml(s)
    el.classList.remove('lx-leave')
  }
  const show = (k) => {
    const first = i < 0
    el.style.setProperty('--lx-dir', k < i ? -1 : 1)
    el.style.setProperty('--lx-i', k) // the band's planes drift a little with each step
    i = k
    el.classList.toggle('lx-end', i === last) // the last step opens the lobby anyway: no Skip beside it
    q('.lx-skip').disabled = i === last
    el.querySelectorAll('.lx-dots i').forEach((d, j) => d.classList.toggle('on', j === i))
    q('.lx-next').innerHTML = `<span>${i < last ? 'Next' : esc(`Open ${title}`)}</span><span aria-hidden="true">→</span>`
    fit()
    clearTimeout(swap)
    if (first) return say()
    el.classList.remove('lx-opening')
    el.classList.add('lx-leave') // the old words go first, then the new ones come
    swap = setTimeout(say, 130)
  }
  let closing = false
  const close = () => {
    if (closing) return
    closing = true
    closeOpen = null
    clearTimeout(swap)
    markSeen(id) // once it has been closed, so a visit cut short shows it again
    window.removeEventListener('popstate', close)
    window.removeEventListener('resize', fit)
    const gone = () => {
      el.close()
      el.remove()
    }
    fold(el).then(gone, gone)
  }
  q('.lx-next').addEventListener('click', () => (i < last ? show(i + 1) : close()))
  q('.lx-skip').addEventListener('click', close)
  el.addEventListener('click', (e) => (e.target === el || e.target.className === 'lx-spot') && close())
  el.addEventListener('cancel', (e) => {
    e.preventDefault()
    close()
  })
  el.addEventListener('keydown', (e) => {
    if (e.target.closest('.palette')) return // ⌘K opened over it (palette.js)
    e.stopPropagation() // the app's own shortcuts wait
    if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') q('.lx-next').click()
    else if (e.key === 'ArrowRight' && i < last) show(i + 1)
    else if (e.key === 'ArrowLeft' && i > 0) show(i - 1)
  })
  window.addEventListener('popstate', close)
  window.addEventListener('resize', fit)
  document.body.appendChild(el)
  closeOpen = close
  el.showModal()
  show(0)
  texReady(() => el.isConnected && !closing && fit()) // the formulas' letters are here: their own widths
  unfold(el)
  q('.lx-card').focus({ preventScroll: true }) // not the button: its focus ring would show at once. Enter goes on
}

// ---- it opens out of the lobby's "About this lobby" button and closes back into it, so it is plain where it went.
// Shut, it is only its lit band. Opening: the band comes up from the button and the rest unfolds under it. Closing: the
// rest folds up into the band, and the band goes back into the button.
const OUT = 'cubic-bezier(0.16, 1, 0.3, 1)' // --out in motion.css
const RISE = 'cubic-bezier(0.32, 0, 0.08, 1)' // a softer start, so it is seen leaving the button
const PRESS = 'cubic-bezier(0.3, 0, 0.2, 1)' // --press
const still = () => document.documentElement.classList.contains('dq-still') || matchMedia('(prefers-reduced-motion: reduce)').matches

// where the shut card (its band alone, `box` wide and `band` high) sits in the button. No button in view: a little
// smaller, in its own place.
function inDoor(box, band) {
  const door = document.querySelector('#lobby-view:not(.hidden) [data-lintro]')
  const d = door?.getClientRects().length ? door.getBoundingClientRect() : null
  if (!d || d.bottom < 0 || d.top > innerHeight) return 'translate(0px, 12px) scale(0.9)'
  const k = d.width / box.width
  return `translate(${d.left + d.width / 2 - box.left - box.width / 2}px, ${d.top + d.height / 2 - box.top - (band * k) / 2}px) scale(${k})`
}
// the card's place is held at its full size while the card itself is lower
function hold(el) {
  const card = el.querySelector('.lx-card')
  const spot = card.parentElement
  const box = spot.getBoundingClientRect()
  const band = el.querySelector('.lx-top').offsetHeight
  spot.style.height = box.height + 'px'
  return { card, spot, box, band }
}
function unfold(el) {
  if (still()) return
  const { card, spot, box, band } = hold(el)
  el.classList.add('lx-opening') // the words and the icon wait for the card (craft.css)
  const anims = [
    el.animate({ opacity: [0, 1] }, { duration: 360, easing: 'ease-out', pseudoElement: '::before' }), // the veil over the lobby
    card.animate({ transform: [inDoor(box, band), 'none'] }, { duration: 600, easing: RISE }),
    card.animate({ opacity: [0, 1] }, { duration: 120, easing: 'ease-out' }),
    card.animate({ height: [band + 'px', box.height + 'px'] }, { duration: 620, delay: 260, easing: OUT, fill: 'backwards' }),
  ]
  el.lxOpening = anims
  Promise.all(anims.map((a) => a.finished)).then(() => (spot.style.height = ''), () => {}) // closed before it was open: fold() goes on from there
}
function fold(el) {
  if (still()) return Promise.resolve()
  // from wherever the opening had come to
  const now = getComputedStyle(el.querySelector('.lx-card'))
  const from = { transform: now.transform, height: now.height, veil: getComputedStyle(el, '::before').opacity }
  const { card, box, band } = hold(el)
  for (const a of el.lxOpening || []) a.cancel()
  el.classList.add('lx-out')
  const end = { fill: 'both' }
  return Promise.all([
    card.animate({ height: [from.height, band + 'px'] }, { duration: 260, easing: PRESS, ...end }),
    card.animate({ transform: [from.transform, inDoor(box, band)] }, { duration: 320, delay: 150, easing: PRESS, ...end }),
    card.animate({ opacity: [1, 0] }, { duration: 110, delay: 360, easing: 'ease-in', ...end }),
    el.animate({ opacity: [from.veil, 0] }, { duration: 320, delay: 150, easing: 'ease-in-out', pseudoElement: '::before', ...end }),
  ].map((a) => a.finished))
}
