// Which letters of a line are units: the calculator of physics reads a plain letter as a unit or a constant when it is in
// the lists here, and \m as a variable. This is scan() of checker/units.py once more, for the colour that says so while
// the line is typed: a change of one goes into the other (test/units.test.mjs compares them). Only colour() needs a DOM.

const PREFIXES = {
  g: 'nµmkM', t: 'kMG', m: 'pnµmcdk', s: 'pnµm', min: '', h: '', A: 'pnµmk', K: 'µm', mol: 'nµmk', Hz: 'kMGT', N: 'nµmkMG', J: 'nµmkMGT', W: 'nµmkMGT', Pa: 'mhkMG', Wh: 'mkMGT',
  eV: 'mkMGT', cal: 'k', bar: 'm', atm: '', C: 'pnµm', V: 'nµmkM', Ω: 'mkMG', F: 'pnµm', T: 'nµm', Wb: 'nµm', H: 'nµm', l: 'µmcd', L: 'µmcd', Bq: 'kMGT', Gy: 'µm', Sv: 'nµm', Mkm: '', Gkm: '',
  Coul: '', sec: '', rad: '', ly: '', mmHg: '', rpm: '',
}
export const UNITS = new Set(Object.entries(PREFIXES).flatMap(([n, p]) => [n, ...[...p].map((x) => x + n)]))
export const CONSTANTS = ['g', 'GC', 'c', 'N_A', 'k_B', 'm_e', 'm_p', 'm_n', 'm_u', 'h_P', 'q_e', 'R_m', '\\sigma_B', '\\varepsilon_0', '\\mu_0']
const LONGEST = Math.max(...[...UNITS].map((n) => n.length))
const LOW = new Map()
for (const n of [...UNITS].sort((a, b) => !(a in PREFIXES) - !(b in PREFIXES) || a.length - b.length)) if (!LOW.has(n.toLowerCase())) LOW.set(n.toLowerCase(), n)
const WORDS = ['arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh', 'sin', 'cos', 'tan', 'cot', 'exp', 'ln', 'log', 'lg', 'sqrt', 'pi', 'solve', 'factor', 'expand', 'diff', 'max']
// statistics, in any capitals: a bare word is one only with its bracket (checker/stats.py)
const CALLED = /(?:mean|median|stdevp|stdev|ncr|npr|normcdf|invnorm|binompdf|binomcdf|gcd|lcm|mod|round|floor|ceil|tangent)(?=(?:\s|~|\\ )*(?:\\left)?\s*\()/iy
// a letter of one's own in a fraction stays the unit where one measures so: 5 N/m, 3 J/s
const UNDER = new Set(['s', 'h', 'm', 'K', 'A', 'C', 'g', 'l'])
const UPPER = new Set([...UNDER, 'J', 'N', 'W', 'V'])
const LINKED = { m: ['N', 'kN', 'MN', 'J', 'kJ', 'kg', 'V', 'K', 'A', 'Ω', 'W'], s: ['N', 'kN', 'W', 'kW', 'A', 'mA', 'V', 'J', 'Pa'], h: ['W', 'kW', 'MW', 'A', 'mA'], K: ['mol', 'kg'], A: ['V', 'kV'], V: ['C', 'A'], l: ['Pa', 'kPa', 'MPa', 'bar', 'J', 'kJ'] }
const NEXT = /^(?:\s|\\[ ,;:!])*([A-Za-z]+)(?![A-Za-z_'(]|\s*\\left)/
const PAIRS = new Set(['Nm', 'Ns', 'Ws', 'As', 'Vs', 'Js', 'kgm', 'gK', 'kgK', 'molK'])

const at = (re, s, i) => ((re.lastIndex = i), re.exec(s))
const GAP = /(?:\s|~|\\[ ,;:!]|\\left(?![A-Za-z])|\\right(?![A-Za-z]))+/y
const NUM = /\d+(?:(?:\{,\}|[.,])\d+)?/y
// where the brace that opens at i closes, however deep what is in it goes, or -1
function closing(s, i) {
  if (s[i] !== '{') return -1
  for (let k = i, depth = 0; k < s.length; k++) {
    if (s[k] === '{') depth++
    else if (s[k] === '}' && !--depth) return k
  }
  return -1
}
const DEGREES = /(?:\s|~|\\[ ,;:!])*(?:(?:°|\^\s*\{\s*\\circ\s*\}|\^\s*\\circ(?![a-z])|\\degree|\\deg(?![a-z]))\s*(?:C|\\text\{C\}|\\mathrm\{C\})(?![A-Za-z_])|C\s*(?:°|\^\s*\{\s*\\circ\s*\}|\^\s*\\circ(?![a-z])|\\degree|\\deg(?![a-z])))/y
const COMMAND = /\\([A-Za-z]+|[^])/y
const TOKEN = /\\(?:[A-Za-z]+|[^])|[^]/y
const RUN = /[A-Za-zµμΩΩ]+/y
const DERIVING = /\\frac\{d(?:[^{}]|\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\})*\}\{d/
// v²/(2g) is a height: what a speed or a square stands over is never a mass
const DROP = /\\frac\s*\{(?=[^{}]*(?:\{[^{}]*\}[^{}]*)*(?:(?<![A-Za-z\\])[vuw](?:_(?:\w|\{[^{}]*\}))?'*(?![A-Za-z])|\)\s*\^\s*\{?2))(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\}\s*\{\s*[248](?:\s|\\ |\\cdot)*$|(?:(?<![A-Za-z\\])[vuw](?:_(?:\w|\{[^{}]*\}))?'*(?![A-Za-z])|\)\s*\^\s*\{?2)[^=+]*\/\s*(?:\\left)?\(\s*[248](?:\s|\\ |\\cdot)*$/
const OF_TIME = /\(\s*t\s*(?:\\right)?\)|(?<![A-Za-z\d\s])\s*t\s*:?=|[,;]\}?(?:\s|\\ )*t\s*(?:\\right)?\s*(?:\)|\\\})|\{t\s*\{?,/
const ONLY = /^(?:[A-Za-zµ°\s~{}^\d·²³/-]|\\[ ,;:!]|\\cdot|\\Omega|\\mu|\\min|\\circ|\\left|\\right|[()])*$/

function unitAt(run, i, fold) {
  for (let n = Math.min(LONGEST, run.length - i); n > 0; n--) {
    const w = run.slice(i, i + n)
    if (UNITS.has(w)) return [w, n]
    if (fold && LOW.has(w.toLowerCase())) return [LOW.get(w.toLowerCase()), n]
  }
  return ['', 0]
}
// where the group that begins here ends, what is in it and where that begins
function group(s, i) {
  while (i < s.length && /\s/.test(s[i])) i++
  const e = closing(s, i)
  if (e > 0) return [e + 1, s.slice(i + 1, e), i + 1]
  const one = at(TOKEN, s, i)
  return one ? [TOKEN.lastIndex, one[0], i] : [i, '', i]
}
// is this word of \text{…} made of units only: km/h, J/(kg·K)
export function unitText(word) {
  const rest = word.replace(/\^?-?\d|[²³·/()\s^-]/g, ' ').split(' ').filter(Boolean)
  return rest.length > 0 && rest.every((w) => {
    for (let j = 0; j < w.length; ) {
      const [, n] = unitAt(w, j)
      if (!n) return false
      j += n
    }
    return true
  })
}

// -> [{ from, to, kind: 'unit' | 'const' | 'own', name }], in the order of the line.
// fold: capital or small letter is the same; known: the line is a formula of the answer (see scan() in Python)
// funcs: the letters that are functions in the lines above
const ALONE = /(?:^|=|\\approx(?![a-z])|\\when|\\\\|\\pieces\{|\\begin\{cases\}|&)\s*-?\s*\d[\d.,{}]*\s*$/
const ENDS = /^\s*(?:$|=|&|\\\\|\\when|\\(?:le|ge|lt|gt)(?![a-z])|[<>]|\}\s*$|\\end)/
const AMOUNT = /\d[\d.,{}]*\s*(?:\\frac\{[A-Za-z]+\}\{[A-Za-z]+(?:\^\{?\d\}?)?\}|[A-Za-z]+(?:\^\{?\d\}?)?(?:\s*\/\s*[A-Za-z]+(?:\^\{?\d\}?)?)?)/g
// are there only numbers with units in this line, and is this number no mere factor: 39.4 m, never 2m or 0.5m
function amountsOnly(tex, i) {
  const digits = (/(\d[\d.,{}]*)[}\s]*$/.exec(tex.slice(0, i))?.[1] || '').replace(/\D/g, '').replace(/^0+|0+$/g, '')
  if (digits.length < 2 || ['15', '25', '75', '125'].includes(digits)) return false
  let n = 0
  const rest = tex.replace(/\\[ ,;:!]|~/g, ' ').replace(AMOUNT, () => (n++, ' '))
  return n > 1 && !/[A-Za-z]/.test(rest.replace(/\\[A-Za-z]+|(?<![A-Za-z])g(?![A-Za-z])/g, ' '))
}
// 20 N · 3m, 13m alone and 2m^2: a unit, also where m is a mass; 0.5m v^2 and (3 + 4)m: the mass. '' when it can be both
function beside(tex, i, x) {
  const rest = tex.slice(i + 1)
  const over = /(\S?)m\s*\/\s*$|\/\s*$/.exec(tex.slice(0, i))
  if (over) return 'sh'.includes(x) && over[1] !== undefined && over[1] !== 'N' ? 'unit' : UNDER.has(x) ? '' : 'own'
  if (!UNDER.has(x) && !/\d[}\s]*$/.test(tex.slice(0, i))) return 'own' // 25 m/s · T
  if ((x === 'm' && /^\s*(?:(?:\\right)?\)\s*)?\^/.test(rest)) || amountsOnly(tex, i) || /^\s*\\cdot\s*\d/.test(rest) || (ALONE.test(tex.slice(0, i)) && ENDS.test(rest))) return 'unit'
  return /[)\]]\s*$/.test(tex.slice(0, i)) || /^(?:\s|\\cdot(?![a-z])|\\[ ,])*(?:[A-Za-z]|\\(?:left|frac|sqrt|text|Delta|sin|cos|omega))/.test(rest) ? 'own' : ''
}
const BELOW = /\}\s*\{(?:[^{}]|\{[^{}]*\})*\}|\/\s*[A-Za-z]+/g
const HEADS = /d(?:\s|\\[ ,;:!])*[A-Za-z](?![A-Za-z'_])/g
const MOVED = /d(?:\s|\\[ ,;:!])*([A-Za-z])(?![A-Za-z'_])/g
const BY = /\}\s*\{\s*d\s*([A-Za-z])(?![A-Za-z'_])[^{}]*(?:\{\d\}[^{}]*)?\}\s*/y
// in ∫ … dV and d/dV (…) V is the letter that is gone through, never volts. The limits are outside.
// -> [[[from, to, letter]], where a dV begins]
function bound(tex) {
  const spans = []
  const at = new Set()
  if (tex.includes('\\int')) {
    const open = []
    const plain = tex.replace(/\\[A-Za-z]+/g, (m) => ' '.repeat(m.length))
    const marks = [...[...tex.matchAll(/\\int(?![A-Za-z])/g)].map((m) => [m.index]), ...[...plain.matchAll(MOVED)].map((m) => [m.index, m])]
    const deep = [0]
    for (const ch of tex) deep.push(deep[deep.length - 1] + (ch === '{') - (ch === '}'))
    for (const [n, [i, m]] of marks.sort((a, b) => a[0] - b[0]).entries()) {
      if (!m) {
        let k = i + 4
        for (let n = 0; n < 2; n++) {
          const g = /^(?:\s|\\limits)*[_^]\s*/.exec(tex.slice(k))
          if (g) k = Math.max(closing(tex, k + g[0].length), k + g[0].length) + 1
        }
        open.push(k)
      } else if (open.length && i >= open[open.length - 1] && deep[i] === deep[open[open.length - 1]]) {
        // 5 dm · x dx: decimeters
        if (UNITS.has('d' + m[1]) && marks.slice(n + 1).filter(([j]) => deep[j] === deep[i]).reduce((a, x) => a + (x[1] ? 1 : -1), 0) >= open.length) continue
        spans.push([open.pop(), i + m[0].length, m[1]])
        at.add(i)
      }
    }
  }
  for (const f of tex.matchAll(/\\frac\s*(?=\{\s*d)/g)) {
    const from = f.index + f[0].length
    const over = closing(tex, from)
    BY.lastIndex = over
    const m = over > 0 && BY.exec(tex)
    if (!m) continue
    let end = over + m[0].length
    if (/^\s*d(?:\s*\^\s*(?:\{\d\}|\d))?\s*$/.test(tex.slice(from + 1, over))) {
      // d/dV (…), and not d(…)/dV
      const k = /^(?:\\left)?\(/.exec(tex.slice(end))
      let depth = 0
      let j = k ? end + k[0].length - 1 : tex.length
      for (; j < tex.length; j++) {
        depth += (tex[j] === '(') - (tex[j] === ')')
        if (!depth) break
      }
      end = Math.min(j + 1, tex.length)
    }
    spans.push([f.index, end, m[1]])
    at.add(over + m[0].indexOf('d'))
  }
  return [spans.filter((x) => x[2] !== 't'), at]
}
const OPENS = /^\s*(?:\\left)?\(/
const CALL = /'*\s*(?:\\left)?\(/y
const FUNCTION_HEAD = /^\s*(?:\\(?:text|mathrm)\{([A-Za-z])\}|([A-Za-z]))[\s']*(?:\\left)?\(\s*(?:\\(?:text|mathrm)\{[A-Za-z]\}|([A-Za-z])(?:_(?:\{[^{}]*\}|\w))?)\s*(?:\\right)?\)\s*:?=/
// the letter that a line makes a function: s of s(t) := …, or ''
export const functionIn = (tex) => ((m) => m?.[1] || m?.[2] || '')(FUNCTION_HEAD.exec(tex))
// what stands in front of a unit: (80 − 20) K, ½ V, 5 · m, → K
const DECIDED = /(?:(?:(?<!\^)\d|[})\]])\s*(?:\\cdot)?|\\(?:pi|to))\s*$/
// solve(…, V): V is what is looked for
// max(y(t), t, 0, 5s): the letter stands second
const PEAK = /(?<![A-Za-z])\\?(?:max|min)\s*(?:\\left)?\(.*?[,;]\}?(?:\s|\\ )*([A-Za-z])(?:\s|\\ )*(?=\{?[,;]|\\right\s*\)|\))/
// solve(N' = −0.1·N): the function that is looked for
const RATE = /([A-Za-z])\s*'|\\frac\{\s*d\s*(?:\^\s*(?:\{2\}|2)\s*)?([A-Za-z])\s*\}\{\s*d/g
const rates = (tex) => (tex.includes('solve') ? [...tex.matchAll(RATE)].map((m) => m[1] || m[2]) : [])
const wanted = (tex) => (tex.includes('solve') && /[,;]\}?(?:\s|\\ )*([A-Za-z])\s*(?:\\right)?\s*\)\s*$/.exec(tex)?.[1]) || PEAK.exec(tex)?.[1] || ''
// the variables of E(m; v) := … and of E_k(v) = …
const ARGS = /^\s*(?:\\(?:text|mathrm|vec|bar|overline)\{[^{}]*\}|\\?[A-Za-z]+|[\ue000-\ue0ff])\s*(?:_(?:\{[^{}]*\}|\w))?[\s']*(?:\\left)?\(([^()=]*?)(?:\\right)?\)\s*:?=/
const args = (tex) => (ARGS.exec(tex)?.[1] || '').split(/\{,\}|[,;]/).map((x) => /^\s*([A-Za-z])\s*(?:_(?:\{[^{}]*\}|\w))?\s*$/.exec(x)?.[1]).filter(Boolean)
// F := 5N: what stands left of the sign is a name, never a unit
const LABEL = /^\s*([A-Za-z])[\s']*:?=(?!\s*$)/
// A name of several letters, speed or \hat{x}: learn() and worded() of checker/units.py. Here the line keeps its length,
// so that the places found are those of what is written.
const LONG = '(?:[A-Za-z]|\\\\(?:max|min|sup|inf|deg|det|dim|arg|exp|lg|ln|log|sin|cos|tan|lim|gcd|ker|hom|Pr)(?![A-Za-z])\\s*)+'
const WORD = new RegExp(`^\\s*(\\\\(?:text|mathrm|mathit|textrm|mbox|operatorname|hat|tilde|dot|ddot|check|underline|bar|overline|vec|overrightarrow)\\s*\\{[^{}]+\\}|\\\\Delta\\s*(?:\\\\text\\{[A-Za-z]\\}|[A-Za-z])|(?=[A-Za-z])${LONG})(?:_(?:\\{([^{}]*)\\}|(\\w)))?[\\s']*(?:(?:\\\\left)?\\([^()=]*\\)\\s*)?:=`)
const KNOWN = /^(?:\\(?:text|mathrm|vec|bar|overline|overrightarrow)\s*\{[A-Za-z]\}|\\Delta[^]*|[A-Za-z])$/
// [the name as it is written, its lower index]
const wordIn = (tex) => {
  const m = WORD.exec(tex)
  const w = m?.[1].trim()
  return !m || w.length === 1 || KNOWN.test(w) || FUNCTIONS[w.replace(/^\\/, '')] || ['min', 'int', 'sum', 'lim', 'abs', 'sqrt'].includes(w.replace(/^\\/, '')) ? null : [w, (m[2] || m[3] || '').trim()]
}
const shown = (w) => (w[0] === '\\' ? w : `\\text{${w.replace(/[\\\s]/g, '')}}`)
export const wordsOf = (lines) => [...new Set(lines.map((x) => wordIn(x)?.[0]).filter(Boolean))].sort((a, b) => b.length - a.length)
const safe = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
// -> [the line with each of these names as signs that nobody types, [{ from, to, word }]]
function masked(tex, words) {
  const at = []
  for (const word of words) {
    const w = /^\\(?:text|mathrm|textrm|mathit|operatorname)\s*\{([A-Za-z]{2,})\}$/.exec(word)?.[1] || (/^[A-Za-z]+$/.test(word) ? word : '')
    const re = new RegExp(w ? `\\\\(?:text|mathrm|textrm|mathit|operatorname)\\s*\\{${w}\\}|(?<![A-Za-z\\\\])${w}(?![A-Za-z])` : word[0] === '\\' ? safe(word) : `(?<![A-Za-z\\\\])${word.match(/\\[a-z]+|[A-Za-z]/g).map(safe).join('\\s*')}(?![A-Za-z])`, 'g')
    tex = tex.replace(re, (m, i) => {
      if (UNITS.has(m) && /\d(?:\s|\\ )*$/.test(tex.slice(0, i))) return m
      at.push({ from: i, to: i + m.length, word })
      return '\ue000'.repeat(m.length)
    })
  }
  return [tex, at]
}
const SUM = /[([](?:[\d.,;{}+\s-]|i(?![a-z])|\\(?:cdot|pm|right|left|[ ,]|vec\{[ijk]\}))*\d(?:[\d\s}i]|\\right|\\vec\{[ijk]\})*[)\]]$/
const ASKED = /(?<![A-Za-z\\])([A-Za-z])'*(?:\\left)?\(\s*([A-Za-z])\s*(?:\\right)?\)/g
// in the text 0.1 1/s, k = 0.1/s and 0.1/s · t measure per second as long as no s has a value (checker/units.py: per)
const [N_, GAP_, PER, POWER] = ['\\d[\\d.,{}]*', '(?:\\s|\\\\[ ,;:]|~)*', '((?:\\\\min|[A-Za-zµ]{1,3})|\\\\(?:text|mathrm)\\{\\s*[A-Za-zµ]{1,3}\\s*\\})', '(?:\\s*\\^\\s*(?:\\d|\\{\\s*\\d\\s*\\}))?\\s*']
const OVER = `(?:\\\\[dt]?frac\\s*\\{\\s*(?!1\\s*\\})${N_}\\s*\\}\\s*\\{\\s*${PER}${POWER}\\}|(?<![\\d.,}])(?!1\\s*/)${N_}\\s*/\\s*${PER}(?![A-Za-z({])${POWER})`
const PERS = [
  [`${N_}${GAP_}\\\\[dt]?frac\\s*(?:\\{\\s*1\\s*\\}|1)\\s*\\{\\s*${PER}${POWER}\\}`, 's ms µs min h K m cm mm km kg mol'],
  [`^[^=]*?(?::=|=|\\\\approx(?![a-z]))\\s*-?\\s*${OVER}(?:\\s|\\\\ |\\.)*$`, 's ms min K'],
  [`${OVER}(?:\\s|\\\\ |\\\\cdot(?![a-z]))*t(?![A-Za-z_])`, 's ms min h'],
  [OVER, 'min'],
].map(([re, units]) => [new RegExp(re, 'dg'), new Set(units.split(' '))])
function per(tex, known, gone) {
  const out = new Map()
  for (const [re, units] of PERS)
    for (const m of tex.matchAll(re)) {
      const [from, to] = m.indices[1] || m.indices[2]
      const word = tex.slice(from, to).replace(/^\\(?:text|mathrm)\{\s*|\s*\}$|^\\/g, '')
      if (units.has(word) && ![...word].some((x) => known.has(x)) && !gone.some(([a, b, x]) => word.includes(x) && a <= from && from < b)) out.set(from, [to, word])
    }
  return out
}
export function scan(tex, fold = false, known = null, time = false, funcs = [], names = []) {
  const found = []
  const calls = new Set([...funcs, /^\s*\\/.test(tex) ? '' : functionIn(tex)])
  calls.delete('t')
  const loose = known !== null
  const head = loose ? null : LABEL.exec(tex)
  const first = head && head[1] !== 't' ? head[0].indexOf(head[1]) : -1
  const moves = loose ? [] : rates(tex)
  const v = loose ? [] : [...args(tex), wanted(tex), ...moves] // h of E(h) := …
  // E(h) of an E that is set: nobody asks for the energy of one hour without its number
  if (!loose) for (const m of tex.matchAll(ASKED)) if (calls.has(m[1]) && m[2] !== 't') v.push(m[2])
  const set = new Set(loose ? [] : [...names, ...v].filter(Boolean))
  set.delete('t')
  const named = (w) => loose && [...w].some((x) => known.has(x))
  const every = (w) => loose && [...w].every((x) => known.has(x) || !/\p{L}/u.test(x))
  // x(t) = 2t: t is the time, not tonnes. time: a line above gave t a value
  const [gone, turns] = bound(tex)
  if (loose) for (const x of new Set(args(tex))) if (x !== 't') gone.push([0, tex.length, x]) // h of E(h) = …
  const rate = [] // is what is walked under a fraction line the lower half of a unit
  const through = new Set(gone.map((x) => x[2]))
  // E(s) = 5N/s · s: what stands above in the same term is the variable, and a unit under the line
  const elsewhere = (x, i, j) => new RegExp(`(?<![A-Za-z\\\\])${x}(?![A-Za-z(])`).test(`${tex.slice(0, i).split(/[+=-]/).pop()} ${tex.slice(j).split(/[+=-]/)[0]}`.replace(HEADS, '').replace(BELOW, '}'))
  const raw = tex.includes('\\int') || turns.size > 0 || DERIVING.test(tex)
  time ||= moves.length > 0 || OF_TIME.test(tex) || (raw && /d\s*t(?![A-Za-z])/.test(tex))

  // 5m/s where s has a value of its own: a number of units over units is read as one amount, and it is said ('both')
  const byTwo = (a, b) => (set.size || through.size) && /^\s*-?\d/.test(a) && ONLY.test(a.replace(/^\s*-?\d[\d.,{}]*/, '')) && ONLY.test(b) && !alien(b)
  // 6m/T where T is a time: nobody measures per tesla
  const alien = (b, usual = UNDER) => (b.replace(/\\[A-Za-z]+/g, ' ').match(/[A-Za-z]+/g) || []).some((x) => ((loose ? known : set).has(x) || through.has(x)) && !usual.has(x))

  let sure = false
  const pers = loose ? per(tex, known, gone) : new Map()

  // the last thing that was read before a letter can be "·10" of 5·10^3: `tail` remembers it
  function walk(s, base, before, below = false, apart = false) {
    let i = 0
    let gap = apart
    let near = before
    let tail = ''
    const count = () => {
      const plain = s.replace(/\\[A-Za-z]+/g, ' x ').match(/[A-Za-z]+/g)?.length || 0
      return plain + s.replace(/\\[A-Za-z]+/g, '').replace(/[^A-Za-z]/g, '').length
    }
    const many = below && ONLY.test(s) && count() > 2 && !/(?<!\^)(?<!\^\{)\d/.test(s) && !alien(s, UPPER)
    const put = (a, b, kind, name) => found.push({ from: base + a, to: base + b, kind, name })
    const index = (j) => {
      if (s[j] !== '_') return [j, '']
      const [e, inside] = group(s, j + 1)
      return [e, inside.trim()]
    }
    while (i < s.length) {
      let m = at(GAP, s, i)
      if (m) {
        gap ||= /~|\\[ ,;:]/.test(m[0])
        i = GAP.lastIndex
        continue
      }
      let wide = gap
      gap = false
      if (pers.has(base + i)) {
        const [to, name] = pers.get(base + i)
        put(i, to - base, 'unit', name)
        i = to - base
        near = 'unit'
        continue
      }
      m = at(NUM, s, i)
      if (m) {
        tail = m[0]
        i = NUM.lastIndex
        near = 'num'
        if (at(DEGREES, s, i)) {
          put(i, DEGREES.lastIndex, 'unit', '°C')
          i = DEGREES.lastIndex
          near = ''
        }
        continue
      }
      if (at(DEGREES, s, i)) {
        put(i, DEGREES.lastIndex, 'unit', '°C')
        i = DEGREES.lastIndex
        near = 'unit'
        continue
      }
      const ch = s[i]
      if (ch === '\\') {
        m = at(COMMAND, s, i)
        const name = m ? m[1] : ''
        const j = m ? COMMAND.lastIndex : i + 1
        if (name === 'begin' || name === 'end') {
          i = group(s, j)[0]
          near = ''
          continue
        }
        if (['text', 'mathrm', 'textrm', 'mbox', 'operatorname', 'mathbb'].includes(name)) {
          let [e, inside, a] = group(s, j)
          const word = inside.trim()
          wide ||= inside[0] === ' '
          const old = loose && ((near === 'num' && wide) || near === 'unit')
          if (name !== 'operatorname' && /^[A-Za-z]$/.test(word) && !old) {
            put(i, e, 'own', word)
            i = index(e)[0]
            near = ''
            continue
          }
          if (name !== 'mathbb' && /^[A-Za-zµΩ²³^\d/·()\s-]+$/.test(word) && unitText(word)) {
            const e2 = s[e] === '^' ? group(s, e + 1)[0] : e
            walk(inside.replace(/²|³/g, ' ').replace(/·/g, ' '), base + a, 'num', false, true)
            i = e2
            near = 'unit'
            continue
          }
          i = e
          near = ''
          continue
        }
        if (['vec', 'bar', 'overline', 'overrightarrow'].includes(name)) {
          const [e, inside] = group(s, j)
          const l = /^\s*(?:\\(?:text|mathrm)\{([A-Za-z])\}|([A-Za-z]))\s*$/.exec(inside)
          if (l) {
            put(i, e, 'own', `vec ${l[1] || l[2]}`)
            i = index(e)[0]
            near = ''
            continue
          }
        }
        if (['frac', 'dfrac', 'tfrac'].includes(name)) {
          const [e, a, pa] = group(s, j)
          const [f, b, pb] = group(s, e)
          // 5 m/s, never 2 u/g, and in 2 N/(7 kg) the N that is set: no unit has a number under its line
          const alone = !/\d/.test(a.replace(/\^\s*(?:\{[^{}]*\}|\d)/g, '')) && ONLY.test(a)
          const of = near === 'num' && alone && !alien(a, UPPER) && !alien(b) && !((loose ? known : set).has(a.trim()) && (b.trim() === 'g' || /(?<!\^|\^\{)\d/.test(b)))
          const letters = (a + b).replace(/\\[A-Za-z]+/g, '')
          wide ||= !every(letters)
          const was = sure
          sure ||= ONLY.test(a) && ONLY.test(b) // m/s alone is a unit
          const end = walk(a, base + pa, of || (near === 'unit' && alone) ? near : '', false, wide)
          sure = was
          if (loose && end === 'unit' && !alone && known.has(b.trim()) && UNDER.has(b.trim()) && !('sh'.includes(b.trim()) && /(?<!N)m\s*$/.test(a))) put(pb, pb + b.length, 'maybe', `/${b.trim()}`)
          rate.push(ONLY.test(b) && (of || (end === 'unit' && (b.match(/[A-Za-z]+/g) || []).some((x) => (through.has(x) || v.includes(x)) && UNDER.has(x) && (('sh'.includes(x) && /^[\s\d.,{}\\]*[kcdm]?m\s*$/.test(a)) || elsewhere(x, base + i, base + f))))))
          walk(b, base + pb, of ? 'num' : end === 'unit' && (loose ? !every(letters) && !alien(b) && ONLY.test(b) : byTwo(a, b)) ? 'unit' : '', true, wide)
          rate.pop()
          i = f
          near = of ? 'unit' : ''
          continue
        }
        if (name === 'Omega' && !index(j)[1] && (near || !loose)) {
          put(i, j, 'unit', 'Ω')
          i = j
          near = 'unit'
          continue
        }
        if (name === 'sigma' && index(j)[1] === 'B') {
          const k = index(j)[0]
          put(i, k, 'const', '\\sigma_B')
          i = k
          near = ''
          continue
        }
        if (['mu', 'varepsilon', 'epsilon'].includes(name)) {
          const [k, sub] = index(j)
          if (sub === '0') {
            put(i, k, 'const', name === 'mu' ? '\\mu_0' : '\\varepsilon_0')
            i = k
            near = ''
            continue
          }
          const r = name === 'mu' && near === 'num' && /^\s*([A-Za-z]+)/.exec(s.slice(j))
          const [u, n] = r ? unitAt('µ' + r[1], 0, false) : ['', 0]
          if (n > 1) {
            const e = j + r[0].length - r[1].length + n - 1
            put(i, e, 'unit', u)
            i = e
            near = 'unit'
            continue
          }
        }
        if (name === 'Delta') {
          const d = /^\s*(?:\\(?:text|mathrm)\{([A-Za-z])\}|([A-Za-z]))/.exec(s.slice(j))
          if (d) {
            put(i, j + d[0].length, 'own', 'Δ' + (d[1] || d[2]))
            i = index(j + d[0].length)[0]
            near = ''
            continue
          }
        }
        if ((name === 'min' && (near || (!loose && !OPENS.test(s.slice(j))))) || (name === 'sec' && near === 'num')) {
          put(i, j, 'unit', name)
          i = j
          near = 'unit'
          continue
        }
        i = j
        if (name === 'cdot' || name === 'times') near = near === 'unit' && (!loose || (below && apart) || follows(s.slice(j))) ? 'unit' : ''
        else {
          near = name === 'to' && !loose && !tex.includes('\\lim') ? 'num' : '' // → kΩ, → g
          const k = index(i)[0]
          if (name === 'int' && k > i) {
            // the lower limit is a formula
            const [, inside, a] = group(s, i + 1)
            walk(inside, base + a, '')
          }
          i = k
        }
        continue
      }
      if (ch === '^') {
        const [e, inside, a] = group(s, i + 1)
        const ten = near === 'num' && tail === '10'
        walk(inside, base + a, '')
        i = e
        near = near === 'unit' || ten ? near : ''
        continue
      }
      if (ch === '{') {
        const e = closing(s, i)
        if (e > 0) {
          near = walk(s.slice(i + 1, e), base + i + 1, near, below, wide)
          i = e + 1
          continue
        }
      }
      if (ch === '\ue000') {
        while (s[i] === ch) i++
        i = index(i)[0]
        near = ''
        continue
      }
      m = at(RUN, s, i)
      if (m) {
        const end = RUN.lastIndex
        const run = m[0].replace(/μ/g, 'µ').replace(/Ω/g, 'Ω')
        const word = at(CALLED, s, i)?.[0] || WORDS.find((w) => run.startsWith(w))
        if (word && !UNITS.has(word)) {
          i += word.length
          near = ''
          continue
        }
        let [k, sub] = index(end)
        if (first === base + i || (run.length === 1 && !loose && run !== 't' && at(CALL, s, end) && (calls.has(run) || (unitAt(run, 0, fold)[1] && run !== 'g' && !near && !set.has(run))))) {
          put(i, end, 'own', run)
          i = end
          near = ''
          continue
        }
        let last = sub || s[end] === "'" ? run.length - 1 : run.length
        const turn = turns.has(base + end - 2)
        const here = gone.filter(([a, b, x]) => a <= base + i && base + i < b && (turn || !(rate.some(Boolean) && UNDER.has(x)))).map((x) => x[2])
        if (raw && run.length > 1 && last === run.length && run[last - 2] === 'd' && (turn || (!near && /[a-z]/.test(run[last - 1])))) last -= 2
        if (loose && last === 1 && here.includes(run[0])) {
          i = end
          near = ''
          continue
        }
        let j = 0
        // 2mgh with an m, a g and an h of one's own; ms and Nm stay units behind a number
        const w = run.slice(0, last)
        const mine = set.size && near && w.length + (last < run.length) > 1 && !(last === run.length && (unitAt(w, 0, fold)[1] === w.length || PAIRS.has(w))) && [...w].every((x) => set.has(x) || 'gc'.includes(x) || !UNITS.has(x)) && (set.has(w[0]) || w[0] === 'g')
        // 2gh_1, 2g\Delta h, 2g(…) and √(2g·5m): gravity
        const falls = near === 'num' && run[0] === 'g' && !(loose && known.has('g')) && ((run !== 'gK' && run.length > 1) || /^(?:\\(?:text|mathrm)\{[A-Za-z]\}|\\Delta|(?:\\left)?\()/.test(s.slice(end)) || /\\sqrt\s*\{(?:\\frac\s*\{)?\s*\d[\d.,{}]*(?:\s|\\ |\\cdot)*$/.test(tex.slice(0, base + i)) || (run === 'g' && DROP.test(tex.slice(0, base + i))))
        const ohm = s.startsWith('\\Omega', end)
        const over = loose && /^\s*\/\s*([A-Za-z]+)/.exec(s.slice(end))?.[1]
        if (over && unitAt(over, 0, false)[1] === over.length) wide ||= !every(run + over)
        if (loose && near && run.length === 1 && last === 1 && UNITS.has(run) && named(run) && !wide) {
          const way = beside(tex, base + i, run)
          wide = way === 'unit'
          if (!way) put(i, i + 1, 'maybe', `${/\/\s*$/.test(tex.slice(0, base + i)) ? '/' : ''}${run}`)
        }
        const call = loose && run.length === 1 && calls.has(run) && at(CALL, s, end) // F(x) where F is a function
        if (call || (loose && falls && run === 'g')) { // v²/(2g)
          if (!call) put(i, i + 1, 'const', 'g')
          i = end
          near = ''
          continue
        }
        if (loose && !(near && measures(run.slice(0, last), wide, ohm))) {
          const w = [...run.slice(0, last)]
          const g = w.indexOf('g')
          const newton = known.has('G') || known.has('C') ? -1 : run.slice(0, last).indexOf('GC')
          if (newton >= 0) put(i + newton, i + newton + 2, 'const', 'GC')
          if (!known.has('g') && g >= 0 && w.every((x, n) => n === g || known.has(x))) put(i + g, i + g + 1, 'const', 'g')
          j = last
          near = ''
        }
        while (j < last) {
          if (last - j === 1 && near === 'num' && UNITS.has(run[j] + 'Ω') && ohm) {
            put(i + j, end + 6, 'unit', run[j] + 'Ω')
            k = end + 6
            near = 'unit'
            break
          }
          const [u, n] = unitAt(run.slice(0, last), j, fold)
          let [kind, name, long] = u ? ['unit', u, n] : ['', '', 1]
          if ((here.includes(run[j]) && n < 2) || (set.has(run[j]) && ((v.includes(run[j]) && n < 2 && s[end] !== '/' && !(rate.some(Boolean) && UNDER.has(run[j]))) || mine || (!near && (n < 2 || n < last - j || [...run.slice(j, j + n)].every((x) => set.has(x) || (x === 'g' && 'mM'.includes(run[j]) && !below))))))) [kind, name, long] = ['own', run[j], 1]
          else if (run.startsWith('GC', j) && last - j >= 2) [kind, name, long] = ['const', 'GC', 2]
          else if (u === 'g' && ((falls && j === 0) || !(near === 'num' || many))) [kind, name, long] = [set.has('g') ? 'own' : 'const', 'g', 1]
          else if (u === 't' && (near !== 'num' || time)) [kind, long] = ['', 1]
          else if (/^[kMG]t$/.test(u) && (!near || time)) [kind, name, long] = ['', '', 1] // k·t, not kilotonnes
          else if (!u && run[j] === 'c') [kind, name] = ['const', 'c']
          if (kind === 'unit' && long === 1 && set.has(u)) put(i + j, i + j + 1, 'both', u)
          // V alone, with no number that makes it volts, also in Vt
          else if (kind === 'unit' && n === 1 && (run.length === 1 || (!j && [...run.slice(1)].every((x) => here.includes(x) || set.has(x) || (x === 't' && time)))) && !loose && !near && !below && !sure && (!DECIDED.test(s.slice(0, i)) || gone.some(([a]) => a <= base + i && !tex.slice(a, base + i).replace(/[ \\,]/g, '')))) put(i, i + 1, 'guess', u)
          if (kind) put(i + j, i + j + long, kind, name)
          j += long
          near = kind === 'unit' ? 'unit' : ''
        }
        if (last < run.length) {
          const name = sub ? `${run.slice(last)}_${sub}` : ''
          if (CONSTANTS.includes(name)) put(i + last, k, 'const', name)
          near = ''
        }
        i = k
        continue
      }
      if ((ch === ')' || ch === ']') && SUM.test(s.slice(0, i + 1))) { // (273.15 + 20) K, (3; 4) N, (2.0 ± 0.1) m
        near = 'num'
        i++
        continue
      }
      near = near === 'unit' && ('/·*'.includes(ch) || (ch === '(' && /\/\s*(?:\\left)?$/.test(s.slice(0, i)))) ? 'unit' : ''
      i++
    }
    return near
  }
  // 5 N·cm² and 5 N·m in an answer where none of these letters has a value
  function follows(rest) {
    const w = NEXT.exec(rest)?.[1] || ''
    if (!w || [...w].some((x) => known.has(x) || through.has(x))) return false
    return unitAt(w, 0, false)[1] === w.length && w !== 'g' && (w.length > 1 || (LINKED[w] || []).includes(found.findLast((x) => x.kind === 'unit')?.name))
  }
  function measures(w, wide, ohm) {
    if (ohm && UNITS.has(w + 'Ω')) return true
    const [, n] = unitAt(w, 0, fold)
    if (!w || (n !== w.length && !PAIRS.has(w))) return false
    return wide || (w.length > 1 && !PAIRS.has(w)) || !named(w)
  }
  walk(tex, 0, '')
  return found.sort((a, b) => a.from - b.from || a.to - b.to)
}

// the places where a one-letter unit or constant stands without a number before it: m in 2·m, not in 5m or km
export const alone = (tex, name, fold = false) => scan(tex, fold).filter((x) => (x.name === name || tex.slice(x.from, x.to) === name) && x.to - x.from === 1 && !/[\dA-Za-z}](?:\s|\\ |\\,)*$/.test(tex.slice(0, x.from).replace(/\\[A-Za-z]+\s*$/, '')))
// the same line with that letter as the student's own
export const asOwn = (tex, name, fold = false) => alone(tex, name, fold).reduceRight((s, x) => `${s.slice(0, x.from)}\\text{${name}}${s.slice(x.to)}`, tex)

// v = 5 m/s and f(x) = x^2 only say what something is: there is nothing to work out
export function given(tex, units = false, fold = false) {
  const long = tex.includes(':=') && wordIn(tex)
  if (long) tex = tex.replace(long[0], 'x')
  const [name, value, more] = tex.split(/:=|=/)
  if (more !== undefined || !value?.trim()) return false
  if (/\\frac\{d(?:[^{}]|\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\})*\}\{d|\\int|\\sum|\\lim|'/.test(value)) return false // v(t) := d/dt y(t) has a result
  // f(x) = 0 asks something where f is known, f(x) = 2x does not
  // x_1'(t) = 2t can ask when, x_1'(t) := 2t can't
  const x = new RegExp(`^\\s*[A-Za-z](?:_(?:\\{[^{}]*\\}|\\w))?${tex.includes(':=') ? "'*" : ''}\\s*\\\\left\\((x|t|\\\\text\\{[A-Za-z]\\})\\\\right\\)\\s*$`).exec(name)?.[1]
  if (x) return value.replace(/\\(?!text)[A-Za-z]+/g, ' ').includes(x)
  if (!/^\s*(?:\\Delta\s*|)(?:\\text\{[A-Za-z]\}|\\[a-z]+|[A-Za-z])(?:_(?:\{[^{}]*\}|.))?\s*$/.test(name)) return false
  let rest = value
  if (units) for (const x of scan(tex, fold).reverse()) if (x.from >= tex.length - value.length && x.kind === 'unit') rest = rest.slice(0, x.from - tex.length + value.length) + rest.slice(x.to - tex.length + value.length)
  rest = rest.replace(/(?<=\d)\s*(?:°|\^\s*(?:\{\s*\\circ\s*\}|\\circ(?![a-z])))/g, '').replace(/\\cdot\s*10\s*\^\s*(?:\{-?\d+\}|\d)/, '').replace(/\^\s*(?:\{-?\d\}|\d)|\\(?:frac|left|right|text|[ ,])(?![a-z])|[{}()\s]/g, '')
  // a matrix of such values, and 5 A∠30°
  if (/(?:\]|matrix\})\s*\^/.test(value)) return false
  if (/^(?:\[.*\]|\\beginpmatrix.*\\endpmatrix)$/.test(rest)) return /^(?:-?\d+(?:\.\d+)?(?:[,;&]|\\\\)?)+$/.test(rest.replace(/^\[|\]$|\\(?:begin|end)pmatrix/g, ''))
  return /^-?\d+(?:[.,]\d+)?(?:\\angle-?\d+(?:[.,]\d+)?(?:\^?\\circ|°)?)?$/.test(rest)
}

// 80m/2s as it is printed: a thin gap between a number and its unit
export function spaced(tex, fold = false) {
  let out = tex
  for (const x of scan(tex, fold).reverse()) if (x.kind === 'unit' && /\d\}?$/.test(out.slice(0, x.from)) && x.name !== '°C') out = `${out.slice(0, x.from)}\\,${out.slice(x.from)}`
  return out
}

// ---------------------------------------------------------------- the colour
// what a constant is, for the line under what is written: [its name, its value]
const SAID = {
  g: ['gravity', '9.81 m/s²'],
  GC: ['the gravitational constant', '6.6743 · 10⁻¹¹ Nm²/kg²'],
  c: ['the speed of light', '299792458 m/s'],
  N_A: ['Avogadro’s number', '6.02214 · 10²³ 1/mol'],
  k_B: ['Boltzmann’s constant', '1.38065 · 10⁻²³ J/K'],
  m_e: ['the mass of an electron', '9.10938 · 10⁻³¹ kg'],
  m_p: ['the mass of a proton', '1.67262 · 10⁻²⁷ kg'],
  m_n: ['the mass of a neutron', '1.67493 · 10⁻²⁷ kg'],
  m_u: ['the atomic mass unit', '1.66054 · 10⁻²⁷ kg'],
  h_P: ['Planck’s constant', '6.62607 · 10⁻³⁴ Js'],
  q_e: ['the elementary charge', '1.60218 · 10⁻¹⁹ C'],
  R_m: ['the molar gas constant', '8.31446 J/(mol·K)'],
  '\\sigma_B': ['the Stefan–Boltzmann constant', '5.67037 · 10⁻⁸ W/(m²K⁴)'],
  '\\varepsilon_0': ['the permittivity of vacuum', '8.85419 · 10⁻¹² F/m'],
  '\\mu_0': ['the permeability of vacuum', '1.25664 · 10⁻⁶ N/A²'],
}


// the names of the units: [English, Finnish]
const NAMES = {
  g: ['gram', 'gramma'], t: ['tonne', 'tonni'], m: ['meter', 'metri'], s: ['second', 'sekunti'], min: ['minute', 'minuutti'], h: ['hour', 'tunti'], A: ['ampere', 'ampeeri'], K: ['kelvin', 'kelvin'],
  mol: ['mole', 'mooli'], Hz: ['hertz', 'hertsi'], N: ['newton', 'newton'], J: ['joule', 'joule'], W: ['watt', 'watti'], Pa: ['pascal', 'pascal'], Wh: ['watt-hour', 'wattitunti'], eV: ['electronvolt', 'elektronivoltti'],
  cal: ['calorie', 'kalori'], bar: ['bar', 'baari'], atm: ['atmosphere', 'ilmakehä'], C: ['coulomb', 'coulombi'], V: ['volt', 'voltti'], Ω: ['ohm', 'ohmi'], F: ['farad', 'faradi'], T: ['tesla', 'tesla'], Wb: ['weber', 'weber'],
  H: ['henry', 'henry'], l: ['liter', 'litra'], L: ['liter', 'litra'], Bq: ['becquerel', 'becquerel'], Gy: ['gray', 'gray'], Sv: ['sievert', 'sievert'], '°C': ['degree Celsius', 'celsiusaste'], Mkm: ['million kilometers', 'miljoona kilometriä'], Gkm: ['billion kilometers', 'miljardi kilometriä'],
  Coul: ['coulomb', 'coulombi'], sec: ['second', 'sekunti'], rad: ['radian', 'radiaani'], ly: ['light-year', 'valovuosi'], mmHg: ['millimeter of mercury', 'elohopeamillimetri'], rpm: ['revolutions per minute', 'kierrosta minuutissa'],
}
const SIZES = { p: ['pico', 'piko'], n: ['nano', 'nano'], µ: ['micro', 'mikro'], m: ['milli', 'milli'], c: ['centi', 'sentti'], d: ['deci', 'desi'], h: ['hecto', 'hehto'], k: ['kilo', 'kilo'], M: ['mega', 'mega'], G: ['giga', 'giga'], T: ['tera', 'tera'] }
export function unitName(name, lang = 'en') {
  const k = lang === 'fi' ? 1 : 0
  if (NAMES[name]) return NAMES[name][k]
  const of = NAMES[name.slice(1)]
  return of ? SIZES[name[0]][k] + of[k] : ''
}
// "volts" for the question about a lone V
export const unitsName = (name, lang = 'en') => unitName(name, lang) + (lang === 'fi' || /[sz]$/.test(unitName(name)) ? '' : 's')
// a short LaTeX as plain text: v_0 → v₀, \frac{m}{s^2} → m/s²
const DOWN = '₀₁₂₃₄₅₆₇₈₉'
const UP = '⁰¹²³⁴⁵⁶⁷⁸⁹'
export function plain(tex) {
  // a matrix in one line: [1, 2; 3, 4]
  let s = String(tex).replace(/\\begin\{[a-z]*matrix\}|\\end\{[a-z]*matrix\}/g, (m) => (m[1] === 'b' ? '[' : ']')).replace(/\s*&\s*/g, ', ').replace(/\s*\\\\\s*/g, '; ').replace(/\\angle\s*/g, '∠').replace(/\^\{?\s*\\circ\s*\}?/g, '°')
  for (let was = ''; was !== s; ) {
    was = s
    s = s.replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/, (_, a, b) => `${a}/${/\\cdot/.test(b) ? `(${b})` : b}`).replace(/\\(?:text|mathrm)\{([^{}]*)\}/, '$1').replace(/\{,\}/, ',').replace(/\^\{?(-?\d+)\}?/, (_, n) => n.replace(/-/, '⁻').replace(/\d/g, (d) => UP[d])).replace(/_\{?([^{}\\\s])([^{}\s]*)\}?/, (_, a, b) => (/^\d+$/.test(a + b) ? (a + b).replace(/\d/g, (d) => DOWN[d]) : (/^\d$/.test(a) ? DOWN[a] : a) + b))
  }
  for (const [sign, cmd] of Object.entries(SIGNS)) s = s.replaceAll(cmd, sign)
  return s.replace(/\\(?:vec|bar|overline)\{([^{}]*)\}/g, '$1').replace(/\\Delta\s*/g, 'Δ').replace(/\\cdot\s*/g, '·').replace(/\\(?:left|right)/g, '').replace(/\\pi/g, 'π').replace(/\\min/g, 'min').replace(/\\[ ,;:]/g, ' ').replace(/\\([a-z]+)/g, '$1').replace(/[{}]/g, '').replace(/\s+/g, ' ').trim()
}
// what a constant is, without its name
export const constant = (name) => SAID[name].join(', ')

// the name that a line gives a value: v_0, Δv, m of \text{m}, or ''
const HEAD = /^\s*(?:\\(?:vec|bar|overline|overrightarrow)\{\s*([A-Za-z])\s*\}|(\\Delta\s*)?(?:\\(?:text|mathrm)\{([A-Za-z])\}|(\\[a-z]+|[A-Za-z])))(?:_(?:\{([^{}]*)\}|([^{}\\])))?\s*:?=/
export function nameIn(tex) {
  const w = wordIn(tex)
  if (w) return shown(w[0]) + (w[1] ? `_${w[1].replace(/\\/g, '')}` : '')
  const [, v, ...rest] = HEAD.exec(tex) || []
  const m = rest.length && [0, ...rest]
  if (!m || /^\\(?:frac|sqrt|left|int|sum|sin|cos|tan|ln|lg|log)$/.test(m[3] || '')) return ''
  const sub = (m[4] || m[5] || '').replace(/\\/g, '').trim() // v_max comes as v_{\\max }
  if (v) return `\\vec{${v}}${sub ? `_${sub}` : ''}`
  return `${m[1] ? 'Δ' : ''}${m[2] ? `\\text{${m[2]}}` : m[3]}${sub ? `_${sub}` : ''}`
}

// the functions the calculator knows: [English, Finnish]
const FUNCTIONS = {
  sin: ['sine', 'sini'], cos: ['cosine', 'kosini'], tan: ['tangent', 'tangentti'], cot: ['cotangent', 'kotangentti'], arcsin: ['arcsine', 'arkussini'], arccos: ['arccosine', 'arkuskosini'], arctan: ['arctangent', 'arkustangentti'],
  sinh: ['hyperbolic sine', 'hyperbolinen sini'], cosh: ['hyperbolic cosine', 'hyperbolinen kosini'], tanh: ['hyperbolic tangent', 'hyperbolinen tangentti'], ln: ['natural logarithm', 'luonnollinen logaritmi'],
  lg: ['logarithm, base 10', '10-kantainen logaritmi'], log: ['logarithm, base 10', '10-kantainen logaritmi'], exp: ['power of e', 'e:n potenssi'],
  mean: ['mean of the values: mean(2; 3; 7)', 'keskiarvo: mean(2; 3; 7)'], median: ['median of the values', 'mediaani'], stdev: ['deviation s, of a sample', 'keskihajonta s, otoksesta'], stdevp: ['deviation σ, of all the values', 'keskihajonta σ, koko joukosta'],
  nCr: ['ways to choose k out of n: nCr(n; k)', 'kombinaatiot, k alkiota n:stä: nCr(n; k)'], nPr: ['ways to line up k out of n: nPr(n; k)', 'k:n alkion jonot n:stä: nPr(n; k)'],
  normCdf: ['normal: P(a ≤ X ≤ b) = normCdf(a; b; μ; σ)', 'normaalijakauma: P(a ≤ X ≤ b) = normCdf(a; b; μ; σ)'], invNorm: ['normal: the place with this share below it, invNorm(share; μ; σ)', 'normaalijakauma: kohta, jonka alapuolella on tämä osuus, invNorm(osuus; μ; σ)'],
  binomPdf: ['binomial: P(X = k) = binomPdf(n; p; k)', 'binomijakauma: P(X = k) = binomPdf(n; p; k)'], binomCdf: ['binomial: P(a ≤ X ≤ b) = binomCdf(n; p; a; b)', 'binomijakauma: P(a ≤ X ≤ b) = binomCdf(n; p; a; b)'],
  solve: ['solve(equation, letter)', 'solve(yhtälö, kirjain)'], factor: ['into factors', 'tekijöihin'], expand: ['multiplied out', 'kerrottuna auki'], diff: ['derivative: diff(f, x)', 'derivaatta: diff(f, x)'],
  abs: ['size without the sign: abs(x) = |x|', 'itseisarvo: abs(x) = |x|'], binom: ['ways to choose k out of n: binom(n; k)', 'kombinaatiot, k alkiota n:stä: binom(n; k)'],
  gcd: ['greatest common divisor: gcd(12; 18)', 'suurin yhteinen tekijä: gcd(12; 18)'], lcm: ['least common multiple: lcm(4; 6)', 'pienin yhteinen jaettava: lcm(4; 6)'], mod: ['what is left over: mod(17; 5) = 2', 'jakojäännös: mod(17; 5) = 2'],
  round: ['rounded to decimals: round(3.146; 2)', 'pyöristys: round(3.146; 2)'], floor: ['rounded down', 'pyöristys alas'], ceil: ['rounded up', 'pyöristys ylös'], tangent: ['tangent of a curve: tangent(f(x), x, 2)', 'käyrän tangentti: tangent(f(x), x, 2)'],
  det: ['determinant: det(A)', 'determinantti: det(A)'], rank: ['rank of a matrix', 'matriisin aste'], trace: ['sum of the diagonal', 'lävistäjän summa'], rref: ['reduced row echelon form', 'redusoitu porrasmuoto'],
  eigVals: ['eigenvalues', 'ominaisarvot'], eigVecs: ['eigenvectors', 'ominaisvektorit'], identity: ['identity matrix: identity(3)', 'yksikkömatriisi: identity(3)'], conj: ['complex conjugate', 'liittoluku'], arg: ['angle of a phasor', 'osoittimen kulma'],
  max: ['largest value: max(f, x, from, to)', 'suurin arvo: max(f, x, mistä, mihin)'],
}
export const functionName = (name, lang = 'en') => FUNCTIONS[name]?.[lang === 'fi' ? 1 : 0] || ''

// the letters of the LaTeX and those on the screen, in one order: [what it is, where]
const SIGNS = { Ω: '\\Omega', Ω: '\\Omega', μ: '\\mu', µ: '\\mu', ε: '\\varepsilon', α: '\\alpha', β: '\\beta', γ: '\\gamma', θ: '\\theta', λ: '\\lambda', ρ: '\\rho', ω: '\\omega', φ: '\\varphi', ϕ: '\\phi', '∘': '\\circ', '°': '\\circ' }
function written(tex) {
  const out = []
  const re = /\\(?:text|mathrm|mathbb|operatorname|begin|end)\{[^{}]*\}|\\[A-Za-z]+|[A-Za-z]/g
  for (let m; (m = re.exec(tex)); ) {
    const s = m[0]
    const word = /^\\operatorname\{(.*)\}$/.exec(s)?.[1] // solve is no command of LaTeX
    if (word && FUNCTIONS[word]) out.push([`\\${word}`, m.index, m.index + s.length])
    else if (/^\\(text|mathrm)\{/.test(s)) out.push(['text', m.index, m.index + s.length])
    else if (FUNCTIONS[s.slice(1)] || s === '\\min' || s === '\\sec' || s.length === 1 || Object.values(SIGNS).includes(s)) out.push([s, m.index, m.index + s.length])
  }
  return out
}
function drawn(root) {
  const out = []
  const go = (el) => {
    const c = el.classList
    if (c.contains('mq-text-mode')) return out.push(['text', [el]])
    if (c.contains('mq-font')) return
    // LaTeX has the lower index first, the box the upper
    if (c.contains('mq-supsub')) return ['.mq-sub', '.mq-sup'].forEach((k) => [...el.children].filter((x) => x.matches(k)).forEach(go))
    if (c.contains('mq-operator-name')) {
      if (el.previousElementSibling?.classList.contains('mq-operator-name') && !c.contains('mq-first') && !c.contains('mq-start')) return
      const word = []
      for (let x = el; x?.classList.contains('mq-operator-name') && !(word.length && x.classList.contains('mq-first')); x = x.nextElementSibling) word.push(x)
      const name = word.map((x) => x.textContent).join('')
      if (FUNCTIONS[name] || name === 'min' || name === 'sec') out.push([`\\${name}`, word])
      return
    }
    if (!el.firstElementChild) {
      const t = el.textContent
      if (SIGNS[t]) out.push([SIGNS[t], [el]])
      else if (el.nodeName === 'VAR' && /^[A-Za-z]$/.test(t)) out.push([t, [el]])
      return
    }
    for (const x of el.children) go(x)
  }
  go(root)
  return out
}
// colours the units and constants of an open formula box. tex: what it says. -> what was found, or null while the box
// and its LaTeX don't agree (a command that is being typed): then the colours stay as they are
export function colour(field, tex, { fold = false, known = null, time = false, own = null, funcs = [], words = [] } = {}) {
  const root = field.querySelector('.mq-root-block')
  if (!root || field.querySelector('.mq-latex-command-input')) return null
  const [a, b] = [written(tex), drawn(root)]
  if (a.length !== b.length || a.some((x, i) => x[0] !== b[i][0])) return null
  // m := 5kg and \text{m} := 5kg name the same letter
  const names = [...(own?.keys() || [])].map((n) => /^(?:\\text\{([A-Za-z])\}|([A-Za-z]))$/.exec(n)).flatMap((m) => m?.[1] || m?.[2] || [])
  const [line, long] = masked(tex, [...new Set([...words, ...wordsOf([tex])])].sort((x, y) => y.length - x.length))
  const found = scan(line, fold, known, time, funcs, names)
  a.forEach(([sign, from, to], i) => {
    const word = long.find((x) => x.from <= from && x.to >= to)
    const fn = !word && Boolean(FUNCTIONS[sign.slice(1)]) && !/_\{[^{}]*$/.test(tex.slice(0, from))
    if (fn) found.push({ from, to, kind: 'function', name: sign.slice(1) })
    const at = found.filter((x) => x.from < to && x.to > from)
    // a letter that nothing decides has no colour yet
    const kind = at.some((x) => x.kind === 'guess') ? '' : at.find((x) => x.kind === 'unit' || x.kind === 'const')?.kind || ''
    let mine = false
    if (word) {
      const sub = /^\s*_(?:\{([^{}]*)\}|([^{}\\]))/.exec(tex.slice(word.to))
      const name = shown(word.word) + (sub ? `_${(sub[1] || sub[2]).replace(/\\/g, '').trim()}` : '')
      mine = Boolean(own?.has(name))
      if (mine) found.push({ from, to, kind: 'value', name })
    } else if (!kind && own?.size) {
      const arrow = /\\(?:vec|bar|overline|overrightarrow)\{\s*$/.test(tex.slice(0, from))
      const sub = /^\s*\}?_(?:\{([^{}]*)\}|([^{}\\]))/.exec(arrow ? tex.slice(to) : tex.slice(to).replace(/^\s*\}/, '|'))
      let name = `${/\\Delta\s*$/.test(tex.slice(0, from)) ? 'Δ' : ''}${arrow ? `\\vec{${tex.slice(from, to)}}` : tex.slice(from, to)}${sub ? `_${(sub[1] || sub[2]).replace(/\\/g, '').trim()}` : ''}`
      if (!own.has(name)) name = /^[A-Za-z]$/.test(name) ? `\\text{${name}}` : name.replace(/^\\text\{(.)\}$/, '$1')
      mine = own.has(name)
      if (mine) found.push({ from, to, kind: 'value', name })
    }
    for (const el of b[i][1]) {
      if (el.classList.contains('dq-fn') !== fn) el.classList.toggle('dq-fn')
      if (el.classList.contains('dq-mine') !== mine) el.classList.toggle('dq-mine')
      if (el.classList.contains('dq-unit') !== (kind === 'unit')) el.classList.toggle('dq-unit')
      if (el.classList.contains('dq-const') !== (kind === 'const')) el.classList.toggle('dq-const')
    }
  })
  oneSign(root)
  return found
}
// := is one sign: no room between its two
export function oneSign(root) {
  for (const el of root.querySelectorAll('.mq-binary-operator')) {
    const def = el.textContent === '=' && el.previousElementSibling?.textContent === ':'
    if (el.classList.contains('dq-set') !== def) el.classList.toggle('dq-set')
  }
}
