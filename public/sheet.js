// The spreadsheet of the calculator (public/sheetui.js draws it): cells and formulas, tables read in, a line or a curve
// fitted to the data, and what the window in the answer says of it. No eval, and no DOM but in tableOf: shared by the
// page, the Worker and the grader.
//
// A sheet: { n: [a column's name, "t (s)"], c: [[the cells of a column as text, from row 1]], f: { x, y: columns,
// k: the kind of fit, s: [rows left out of it] }, d: 1 when numbers are written with a comma, v: which picture stands
// beside it (cleanView in public/statfigure.js), w: [what a whole column is worked out from, see followRules],
// o: [how a column's numbers are shown: '2' decimals, 's3' digits] }
// A cell is a number, words, or a formula that starts with =. Stored with a decimal point and ; or , between arguments;
// typed() and shown() turn it from and to the way the page's language writes it.

import * as St from './stats.js'
import { UNITS } from './units.js'
import { canPin, cleanFix, fitOf as curveOf, fitItem, fitParts, KINDS, atOf, nearness, nearText, texOf } from './curvefit.js'
import { cleanView } from './statfigure.js'

export const MAX_COLS = 10
export const MAX_ROWS = 120
export const MAX_CELL = 80
export const FITS = Object.keys(KINDS)
const OLD_FITS = ['line', 'origin', 'parabola', 'exp'] // once drawn in a graph as a function
export const letterOf = (c) => String.fromCharCode(65 + c)
const str = (v, n) => String(v ?? '').replace(/[~\u0000-\u001f]/g, ' ').trim().slice(0, n)
const NUM = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d{1,3})?$/i
export const isNumber = (s) => NUM.test(s)
const KEY = /^[a-z0-9]{4,8}$/
const DIGITS = /^(?:[0-9]|s[1-9])$/

// What a whole column is worked out from: "=#B/#A^2", where #A is the number of column A in the same row
const RULE = /#([A-Z])(?![A-Z])/g
export const rulesOn = (rule) => [...new Set([...String(rule || '').matchAll(RULE)].map((m) => m[1].charCodeAt(0) - 65))]
const isRule = (x, c, n) => /^=/.test(x) && x.length <= MAX_CELL && rulesOn(x).length > 0 && rulesOn(x).every((k) => k !== c && k < n)
// the cells it gives: a formula in every row that has all the numbers it needs
export function ruled(sheet, c, rule = sheet.w?.[c]) {
  const on = rulesOn(rule)
  const rows = Math.max(0, ...on.map((k) => sheet.c[k]?.length || 0))
  const cells = Array.from({ length: rows }, (_, r) => (on.every((k) => sheet.c[k]?.[r]) ? rule.replace(RULE, (_, l) => l + (r + 1)) : ''))
  while (cells.length && !cells.at(-1)) cells.pop()
  return cells
}
// After a change: every such column follows the others, also into new rows. One that was written into by hand is an
// ordinary column again. before: the cells as they were. Gives the columns that were let go.
export function followRules(sheet, before) {
  const free = []
  if (!sheet.w) return free
  const same = (a = [], b = []) => a.length === b.length && a.every((x, r) => x === b[r])
  sheet.w = sheet.c.map((_, c) => {
    const rule = sheet.w[c]
    if (!isRule(rule || '', c, sheet.c.length)) return ''
    if (same(sheet.c[c], before[c]) || same(sheet.c[c], ruled(sheet, c))) return rule
    free.push(c)
    return ''
  })
  // (one may stand on another, so once more until nothing changes)
  for (let n = 0, more = true; more && n < sheet.c.length; n++) {
    more = false
    sheet.w.forEach((rule, c) => {
      const cells = rule && ruled(sheet, c)
      if (rule && !same(cells, sheet.c[c])) (sheet.c[c] = cells), (more = true)
    })
  }
  if (!sheet.w.some(Boolean)) delete sheet.w
  return free
}

export const fresh = () => ({ n: [], c: [] })
export function clean(raw) {
  if (!raw || typeof raw !== 'object') return null
  const split = (v) => (Array.isArray(v) ? v : typeof v === 'string' ? v.split('~') : [])
  const c = split(raw.c).slice(0, MAX_COLS).map((col) => {
    const cells = split(col).slice(0, MAX_ROWS).map((x) => str(x, MAX_CELL))
    while (cells.length && !cells.at(-1)) cells.pop()
    return cells
  })
  const n = split(raw.n).slice(0, MAX_COLS).map((x) => str(x, 40))
  while (n.length && !n.at(-1)) n.pop()
  while (c.length && !c.at(-1).length) c.pop()
  const v = cleanView(raw.v)
  // a distribution needs no numbers in the cells
  if (!c.length) return v?.m === 'dist' ? { n: [], c: [], v, ...(raw.d ? { d: 1 } : {}), ...(KEY.test(raw.g) ? { g: raw.g } : {}) } : null
  // what was set for a column that is still empty waits there
  const set = (v) => split(v).slice(0, MAX_COLS).findLastIndex(Boolean) + 1
  while (c.length < Math.max(n.length, set(raw.o), set(raw.w))) c.push([])
  const out = { n: c.map((_, k) => n[k] || ''), c }
  const col = (v) => (Number.isInteger(v) && v >= 0 && v < c.length ? v : -1)
  if (raw.f && col(raw.f.x) >= 0 && col(raw.f.y) >= 0) {
    out.f = { x: raw.f.x, y: raw.f.y, k: FITS.includes(raw.f.k) ? raw.f.k : '' }
    const s = split(raw.f.s).map(Number).filter((r) => Number.isInteger(r) && r >= 0 && r < MAX_ROWS)
    if (s.length) out.f.s = [...new Set(s)].sort((a, b) => a - b)
    // chosen in the graph: the place the fit goes through, and numbers of its equation
    if (Array.isArray(raw.f.p) && raw.f.p.length === 2 && raw.f.p.every((v) => Number.isFinite(v)) && canPin(out.f.k)) out.f.p = raw.f.p
    const l = cleanFix(out.f.k, raw.f.l)
    if (l) out.f.l = l
    // under the table in the answer: e, its fit was asked for; h, it was taken away. Without either it is only data
    if (raw.f.e) out.f.e = 1
    else if (raw.f.h) out.f.h = 1
  }
  if (raw.d) out.d = 1
  if (v) {
    for (const k of ['x', 'n']) if (v[k] >= c.length) delete v[k]
    out.v = v
  }
  const o = split(raw.o).slice(0, c.length).map((x) => (DIGITS.test(x) ? x : ''))
  if (o.some(Boolean)) out.o = c.map((_, k) => o[k] || '')
  const w = split(raw.w).slice(0, c.length).map((x, k) => (isRule(x, k, c.length) ? x : ''))
  if (w.some(Boolean)) out.w = c.map((_, k) => w[k] || '')
  if (KEY.test(raw.g)) out.g = raw.g // the graphs in the answer with this key follow the sheet
  return out
}
// as it is stored: ~ is one letter in an address, where a comma and quotes are three or more each
export const pack = (sheet) => {
  const s = clean(sheet)
  return s && { n: s.n.join('~'), c: s.c.map((x) => x.join('~')), ...(s.f ? { f: { x: s.f.x, y: s.f.y, k: s.f.k, ...(s.f.s ? { s: s.f.s.join('~') } : {}), ...(s.f.p ? { p: s.f.p } : {}), ...(s.f.l ? { l: s.f.l } : {}), ...(s.f.e ? { e: 1 } : s.f.h ? { h: 1 } : {}) } } : {}), ...(s.d ? { d: 1 } : {}), ...(s.v ? { v: s.v } : {}), ...(s.o ? { o: s.o.join('~') } : {}), ...(s.w ? { w: s.w.join('~') } : {}), ...(s.g ? { g: s.g } : {}) }
}

// ---------------------------------------------------------------- how a cell is written and shown
export function typed(text, comma = false) {
  const s = str(text, MAX_CELL).replace(/[−–]/g, '-').replace(/[×·]/g, '*').replace(/²/g, '^2').replace(/³/g, '^3')
  if (s.startsWith('=')) return comma ? s.replace(/(\d),(?=\d)/g, '$1.') : s
  const n = s.replace(/\s+(?=\d)/g, '').replace(/^([-+]?\d*),(\d+(?:e[-+]?\d+)?)$/i, '$1.$2')
  return isNumber(n) ? n : s
}
export const shown = (text, comma = false) => (!comma ? text : text.startsWith('=') ? text.replace(/,/g, ';').replace(/(\d)\.(?=\d)/g, '$1,') : isNumber(text) ? text.replace('.', ',') : text)
const tidy = (v) => (Number.isInteger(v) && Math.abs(v) < 1e9 ? v : Number(v.toPrecision(6)))
export const numberText = (v, comma = false) => String(tidy(v)).replace('.', comma ? ',' : '.').replace(/-/g, '−')

// a number as its column shows it, or null when the column has no rule
export function withDigits(sheet, c, v) {
  const how = sheet.o?.[c]
  if (!how || typeof v !== 'number') return null
  return how[0] === 's' ? plain(v, Number(how[1])) : Math.abs(v) < 1e15 ? v.toFixed(Number(how)) : null
}
const face = (sheet, c, v, comma) => withDigits(sheet, c, v)?.replace('.', comma ? ',' : '.').replace('-', '−')
export const shownIn = (sheet, c, r, { v }, comma) => {
  const t = sheet.c[c]?.[r] || ''
  return typeof v !== 'number' ? v : face(sheet, c, v, comma) ?? (t.startsWith('=') ? numberText(v, comma) : shown(t, comma).replace('-', '−'))
}

// ---------------------------------------------------------------- formulas
export class SheetError extends Error {}
const list = (args) => args.flat()
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN)
const pairs = ([ys, xs]) => {
  if (!Array.isArray(ys) || !Array.isArray(xs) || ys.length !== xs.length) throw new SheetError('This needs two ranges of the same length.')
  return xs.map((x, i) => [x, ys[i]])
}
const one = (f) => (args) => {
  const a = list(args)
  if (a.length !== 1) throw new SheetError('This function takes one number.')
  return f(a[0])
}
// what a column says (public/stats.js), a function with so many numbers after it, and one of two ranges
const about = (k) => (a) => St.summary(list(a))?.[k] ?? NaN
const given = (n, f, most = n) => (args) => {
  const a = list(args)
  if (a.length < n || a.length > most) throw new SheetError(most > n ? `This function takes ${n} to ${most} numbers.` : `This function takes ${n} numbers.`)
  return f(...a)
}
const both = (k) => (a) => St.together(pairs(a))?.[k] ?? NaN
const ranged = (f) => ([range, ...rest]) => {
  if (!Array.isArray(range)) throw new SheetError('Begin with a range, as in A1:A9.')
  return f(range, ...list(rest))
}
// a distribution: the last number is 1 for "at most x", 0 for the height or the probability of x alone
const dist = (n, make) => given(n + 2, (x, ...a) => {
  const d = make(...a.slice(0, n))
  return d ? (a[n] ? d.below(x) : d.at(x)) : NaN
})
const back = (n, make) => given(n + 1, (p, ...a) => make(...a)?.inv(p) ?? NaN)
// ">5", "<=3", "<>0" or a number
const rule = (c) => {
  const m = typeof c === 'string' ? /^\s*(<=|>=|<>|<|>|=)?\s*([-+]?[\d.]+(?:e[-+]?\d+)?)\s*$/i.exec(c) : ['', '=', c]
  if (!m || !Number.isFinite(Number(m[2]))) throw new SheetError('Write the condition as ">5" or as a number.')
  const v = Number(m[2])
  return { '<=': (x) => x <= v, '>=': (x) => x >= v, '<>': (x) => x !== v, '<': (x) => x < v, '>': (x) => x > v }[m[1]] || ((x) => x === v)
}
const FUNCS = {
  sum: (a) => list(a).reduce((x, y) => x + y, 0),
  average: (a) => mean(list(a)),
  median: about('median'),
  min: (a) => list(a).reduce((x, y) => Math.min(x, y), Infinity),
  max: (a) => list(a).reduce((x, y) => Math.max(x, y), -Infinity),
  count: (a) => list(a).length,
  stdev: about('s'),
  'stdev.p': about('sd'),
  'var.s': (a) => about('s')(a) ** 2,
  'var.p': (a) => about('sd')(a) ** 2,
  range: about('range'),
  mode: (a) => {
    const m = St.summary(list(a))?.modes || []
    if (!m.length) throw new SheetError('Every value comes equally often: there is no most common one.')
    if (m.length > 1) throw new SheetError(`These come equally often: ${m.slice(0, 4).map((v) => tidy(v)).join('; ')}.`)
    return m[0]
  },
  quartile: ranged((r, q) => {
    const s = St.summary(r)
    return s ? [s.min, s.q1, s.median, s.q3, s.max][q] ?? NaN : NaN
  }),
  'quartile.inc': ranged((r, q) => St.quantile(r, q / 4)), // Excel's own way, between the values
  percentile: ranged(St.quantile),
  countif: ([r, c]) => list([r]).filter(rule(c)).length,
  sumproduct: (a) => pairs(a).reduce((s, [x, y]) => s + x * y, 0),
  // a table of values and how many times each comes
  'weighted.average': ([xs, fs]) => pairs([fs, xs]) && (St.summary(xs, fs)?.mean ?? NaN),
  'weighted.stdev': ([xs, fs]) => pairs([fs, xs]) && (St.summary(xs, fs)?.sd ?? NaN),
  correl: both('r'),
  rsq: (a) => both('r')(a) ** 2,
  'covariance.s': both('covS'),
  'covariance.p': both('cov'),
  steyx: (a) => St.lineError(pairs(a))?.s ?? NaN,
  'slope.error': (a) => St.lineError(pairs(a))?.seB ?? NaN,
  'intercept.error': (a) => St.lineError(pairs(a))?.seA ?? NaN,
  fact: given(1, (n) => St.arrange(n, n)),
  combin: given(2, St.choose),
  permut: given(2, St.arrange),
  'norm.dist': dist(2, St.normal),
  'norm.inv': back(2, St.normal),
  'norm.s.dist': given(1, (z, all = 1) => (all ? St.normal().below(z) : St.normal().at(z)), 2),
  'norm.s.inv': back(0, St.normal),
  standardize: given(3, (x, m, s) => (s > 0 ? (x - m) / s : NaN)),
  'binom.dist': dist(2, St.binomial),
  'binom.inv': given(3, (n, p, a) => St.binomial(n, p)?.inv(a) ?? NaN),
  'poisson.dist': dist(1, St.poisson),
  'expon.dist': dist(1, St.exponential),
  't.dist': dist(1, St.student),
  't.inv': back(1, St.student),
  't.dist.2t': given(2, (x, v) => 2 * (St.student(v)?.below(-Math.abs(x)) ?? NaN)),
  't.inv.2t': given(2, (p, v) => -(St.student(v)?.inv(p / 2) ?? NaN)),
  'chisq.dist': dist(1, St.chi2),
  'chisq.inv': back(1, St.chi2),
  // as in Excel: 0.05 for an interval of 95 %
  'confidence.norm': given(3, (a, s, n) => St.margin(1 - a, s, n)),
  'confidence.t': given(3, (a, s, n) => St.margin(1 - a, s, n, true)),
  't.test': ([a, b, tails, kind]) => (Array.isArray(a) && Array.isArray(b) ? St.tTest(a, b, tails, kind) : NaN),
  slope: (a) => fitOf('line', pairs(a))?.c[1] ?? NaN,
  intercept: (a) => fitOf('line', pairs(a))?.c[0] ?? NaN,
  round: (a) => {
    const [v, d = 0] = list(a)
    return Math.round(v * 10 ** d) / 10 ** d
  },
  pi: () => Math.PI,
  sqrt: one(Math.sqrt), abs: one(Math.abs), exp: one(Math.exp), ln: one(Math.log), log: one(Math.log10), lg: one(Math.log10), log10: one(Math.log10),
  sin: one(Math.sin), cos: one(Math.cos), tan: one(Math.tan), asin: one(Math.asin), acos: one(Math.acos), atan: one(Math.atan),
  radians: one((v) => (v * Math.PI) / 180), degrees: one((v) => (v * 180) / Math.PI),
}
const ALSO = {
  'stdev.s': 'stdev', 'keskihajonta.s': 'stdev', 'keskihajonta.p': 'stdev.p', stdevp: 'stdev.p', var: 'var.s', varp: 'var.p', moodi: 'mode', 'mode.sngl': 'mode', 'moodi.yksi': 'mode', vaihteluväli: 'range',
  neljännes: 'quartile', prosenttipiste: 'percentile', 'percentile.inc': 'percentile', 'laske.jos': 'countif', 'tulojen.summa': 'sumproduct', korrelaatio: 'correl', pearson: 'correl', kovarianssi: 'covariance.p',
  'painotettu.keskiarvo': 'weighted.average', 'painotettu.keskihajonta': 'weighted.stdev', keskivirhe: 'steyx', 'kulmakerroin.virhe': 'slope.error', 'leikkauspiste.virhe': 'intercept.error', 'pearson.neliö': 'rsq',
  'norm.jakauma': 'norm.dist', 'norm.s.jakauma': 'norm.s.dist', 'norm.s.käänt': 'norm.s.inv', 'norm.käänt': 'norm.inv', 'kovarianssi.p': 'covariance.p', 'kovarianssi.s': 'covariance.s', 'prosenttipiste.sis': 'percentile', 'neljännes.sis': 'quartile.inc',
  'eksponentiaali.jakauma': 'expon.dist', 't.jakauma.2s': 't.dist.2t', 't.käänt.2s': 't.inv.2t',
  kertoma: 'fact', kombinaatio: 'combin', ncr: 'combin', permutaatio: 'permut', npr: 'permut', 'normaali.jakauma': 'norm.dist', 'normaali.jakauma.käänt': 'norm.inv', normdist: 'norm.dist', norminv: 'norm.inv',
  'norm_jakauma.normit': 'norm.s.dist', 'norm_jakauma.käänt': 'norm.s.inv', normsdist: 'norm.s.dist', normsinv: 'norm.s.inv', normita: 'standardize', 'binomi.jakauma': 'binom.dist', binomdist: 'binom.dist', 'binomijakauma.käänt': 'binom.inv',
  'poisson.jakauma': 'poisson.dist', 't.jakauma': 't.dist', 't.käänt': 't.inv', 't.testi': 't.test', 'chineliö.jakauma': 'chisq.dist', 'chineliö.käänt': 'chisq.inv', 'luottamusväli.norm': 'confidence.norm', 'luottamusväli.t': 'confidence.t',
  summa: 'sum', keskiarvo: 'average', mean: 'average', mediaani: 'median', laske: 'count', keskihajonta: 'stdev', kulmakerroin: 'slope', leikkauspiste: 'intercept', pyöristä: 'round', neliöjuuri: 'sqrt', itseisarvo: 'abs', pii: 'pi', radiaanit: 'radians', asteet: 'degrees',
}
const funcOf = (name) => {
  const n = name.toLowerCase()
  const f = Object.hasOwn(ALSO, n) ? ALSO[n] : n
  return Object.hasOwn(FUNCS, f) ? f : null
}

const TOKEN = /\s*(?:(\d+\.?\d*(?:[eE][-+]?\d+)?|\.\d+)|(\$?[A-Za-z]\$?\d{1,3})(?![\w(])|([A-Za-zÀ-ÿπ]+\d*(?:[._][A-Za-zÀ-ÿ]+|\.\d[A-Za-z])*)|([-+*/^();,:])|"([^"]{0,20})")/gy
function tokens(s) {
  if (/#REF/.test(s)) throw new SheetError('The cell this formula used was taken out.')
  const out = []
  TOKEN.lastIndex = 0
  while (TOKEN.lastIndex < s.length) {
    const at = TOKEN.lastIndex
    const m = TOKEN.exec(s)
    if (!m) {
      if (!s.slice(at).trim()) break
      throw new SheetError(`“${s.slice(at).trim()[0]}” can’t be read in a formula.`)
    }
    out.push(m[1] ? { k: 'num', v: Number(m[1]) } : m[2] ? { k: 'ref', ...refOf(m[2]) } : m[3] ? { k: 'name', v: m[3] } : m[4] ? { k: m[4] } : { k: 'text', v: m[5] })
  }
  return out
}
const refOf = (s) => ({ c: s.replace(/[^A-Za-z]/g, '').toUpperCase().charCodeAt(0) - 65, r: Number(s.replace(/\D/g, '')) - 1 })
// the formula as a tree: [kind, ...]. A minus before a power takes the power first: -2^2 is −4, as in maths.
function parse(text) {
  const t = tokens(text)
  let i = 0
  let deep = 0
  const is = (k) => t[i]?.k === k
  const said = (q) => (q.k === 'ref' ? `${letterOf(q.c)}${q.r + 1}` : q.k === 'num' || q.k === 'name' || q.k === 'text' ? String(q.v) : q.k)
  const need = (k) => {
    if (!is(k)) throw new SheetError(`A “${k}” is missing.`)
    i++
  }
  const level = (f) => {
    if (++deep > 40) throw new SheetError('This formula is too long.')
    const v = f()
    deep--
    return v
  }
  const sum = () => level(() => {
    let v = product()
    while (is('+') || is('-')) v = [t[i++].k, v, product()]
    return v
  })
  const product = () => {
    let v = sign()
    while (is('*') || is('/')) v = [t[i++].k, v, sign()]
    return v
  }
  const sign = () => (is('-') ? (i++, ['neg', level(sign)]) : is('+') ? (i++, level(sign)) : power())
  const power = () => {
    const v = atom()
    return is('^') ? (i++, ['^', v, level(sign)]) : v
  }
  const atom = () => {
    const x = t[i++]
    if (!x) throw new SheetError(t.length ? `Write something after “${said(t.at(-1))}”.` : 'The formula is empty.')
    if (x.k === 'num') return ['num', x.v]
    if (x.k === 'ref') return ['ref', x.c, x.r]
    if (x.k === '(') {
      const v = sum()
      need(')')
      return ['(', v]
    }
    if (x.k === 'name') {
      if (/^(?:π|pi|pii)$/i.test(x.v) && !is('(')) return ['num', Math.PI, 'π']
      if (/^(?:true|tosi|false|epätosi)$/i.test(x.v) && !is('(')) return ['num', Number(/^t/i.test(x.v))]
      const f = funcOf(x.v)
      if (!f) throw new SheetError(`The spreadsheet has no function “${x.v}”.`)
      need('(')
      const args = []
      while (!is(')')) {
        if (is('ref') && t[i + 1]?.k === ':' && t[i + 2]?.k === 'ref') args.push(['range', t[i].c, t[i].r, t[i + 2].c, t[i + 2].r]), (i += 3)
        else if (is('text') && f === 'countif') args.push(['text', t[i++].v])
        else args.push(sum())
        if (is(';') || is(',')) i++
        else break
      }
      need(')')
      return ['fn', f, args]
    }
    const before = t[i - 2]
    if (x.k === ')') throw new SheetError(!before ? 'A “(” is missing.' : before.k === '(' ? 'These brackets are empty.' : `Write something after “${said(before)}”.`)
    throw new SheetError(before ? `Something is missing between “${said(before)}” and “${said(x)}”.` : `Write something before “${said(x)}”.`)
  }
  const v = sum()
  if (i < t.length) throw new SheetError(t[i].k === ')' ? 'A “(” is missing.' : t[i].k === ':' ? 'A range goes inside a function, as in SUM(A1:A9).' : 'Put a sign between them: 2*A1.')
  return v
}

// every cell's value: at(c, r) -> { v: number, words or '', bad: what is wrong }
export function values(sheet) {
  const memo = new Map()
  const at = (c, r) => {
    const key = c * 1000 + r
    if (memo.has(key)) {
      const was = memo.get(key)
      if (was === null) throw new SheetError('This formula uses its own cell.')
      return was
    }
    const text = sheet.c[c]?.[r] || ''
    let out
    if (!text.startsWith('=')) out = { v: isNumber(text) ? Number(text) : text }
    else {
      memo.set(key, null)
      try {
        const v = run(parse(text.slice(1)))
        if (Array.isArray(v) || !Number.isFinite(v)) throw new SheetError(Array.isArray(v) ? 'A range goes inside a function, as in SUM(A1:A9).' : 'This has no value.')
        out = { v }
      } catch (e) {
        out = { v: '', bad: e instanceof SheetError ? e.message : e instanceof RangeError ? 'This formula is too long.' : 'This has no value.' }
      }
    }
    memo.set(key, out)
    return out
  }
  const number = (c, r) => {
    const { v, bad } = at(c, r)
    if (bad) throw new SheetError(bad)
    if (typeof v !== 'number') throw new SheetError(v === '' ? `${letterOf(c)}${r + 1} is empty.` : `${letterOf(c)}${r + 1} is not a number.`)
    return v
  }
  // ∞ on the way would pass for a result: 5/(0^-1) is no 0
  const run = (node) => {
    const v = part(node)
    if (typeof v === 'number' && !Number.isFinite(v)) throw new SheetError('This has no value.')
    return v
  }
  const part = ([k, a, b, c, d]) => {
    if (k === 'num' || k === 'text') return a
    if (k === 'ref') return number(a, b)
    if (k === '(') return run(a)
    if (k === 'neg') return -run(a)
    if (k === '+') return run(a) + run(b)
    if (k === '-') return run(a) - run(b)
    if (k === '*') return run(a) * run(b)
    if (k === '^') {
      const [x, n] = [run(a), run(b)]
      if (x === 0 && n < 0) throw new SheetError('You can’t divide by zero.')
      return x ** n
    }
    if (k === '/') {
      const under = run(b)
      if (under === 0) throw new SheetError('You can’t divide by zero.')
      return run(a) / under
    }
    if (k === 'range') {
      const out = []
      for (let x = Math.min(a, c); x <= Math.max(a, c); x++) for (let y = Math.min(b, d); y <= Math.min(MAX_ROWS, Math.max(b, d)); y++) {
        const cell = at(x, y)
        if (cell.bad) throw new SheetError(cell.bad)
        if (typeof cell.v === 'number') out.push(cell.v)
      }
      return out
    }
    return FUNCS[a](b.map(run))
  }
  return at
}

// a formula copied to another place: its cells move along, unless a $ holds them
export const moved = (text, dc, dr) =>
  !text.startsWith('=') ? text : text.replace(/(?<![\w$])(\$?)([A-Za-z])(\$?)(\d{1,3})(?![\w(])/g, (m, fc, col, fr, row) => {
    const c = fc ? col.toUpperCase() : letterOf(Math.max(0, Math.min(25, col.toUpperCase().charCodeAt(0) - 65 + dc)))
    return `${fc}${c}${fr}${fr ? row : Math.max(1, Number(row) + dr)}`
  })
// The sheet with n empty rows before row r, or -n rows from r taken out. Formulas go on meaning the same cells, a range
// grows or shrinks with them, and one whose cell is gone says so. null when it would not fit.
export function shifted(sheet, r, n) {
  const gone = n < 0 ? -n : 0
  if (n > 0 && sheet.c.some((x) => x.length > r && x.length + n > MAX_ROWS)) return null
  const go = (row) => (row < r ? row : n > 0 ? row + n : row >= r + gone ? row - gone : null)
  const ref = (m) => {
    const row = go(Number(m.replace(/\D/g, '')) - 1)
    return row == null ? '#REF' : m.replace(/\d+/, String(row + 1))
  }
  const REF = '\\$?[A-Za-z]\\$?\\d{1,3}(?![\\w(])'
  const text = (t) => !t.startsWith('=') ? t : t.replace(new RegExp(`(?<![\\w$])(${REF})(?:\\s*:\\s*(${REF}))?`, 'g'), (m, a, b) => {
    if (!b || !gone) return b ? `${ref(a)}:${ref(b)}` : ref(a)
    const [x, y] = [a, b].map((v) => Number(v.replace(/\D/g, '')) - 1)
    const [lo, hi] = [Math.min(x, y), Math.max(x, y)]
    const [from, to] = [lo >= r && lo < r + gone ? r : go(lo), hi >= r && hi < r + gone ? r - 1 : go(hi)]
    if (to < from) return '#REF'
    const put = (v, row) => v.replace(/\d+/, String(row + 1))
    return x <= y ? `${put(a, from)}:${put(b, to)}` : `${put(a, to)}:${put(b, from)}`
  })
  const c = sheet.c.map((col) => {
    const cells = [...col]
    if (cells.length > r) n > 0 ? cells.splice(r, 0, ...Array(n).fill('')) : cells.splice(r, gone)
    return cells.map(text)
  })
  const f = sheet.f && { ...sheet.f, ...(sheet.f.s ? { s: sheet.f.s.map(go).filter((v) => v != null) } : {}) }
  return { ...sheet, c, ...(f ? { f } : {}), ...(sheet.w ? { w: sheet.w.map(text) } : {}) }
}
// the texts that go under a column's piece when it is pulled down: formulas move, two numbers or more go on evenly
export function pulled(cells, count) {
  const nums = cells.length > 1 && cells.every(isNumber) ? cells.map(Number) : null
  const step = nums && (nums.at(-1) - nums[0]) / (nums.length - 1)
  const even = nums && nums.every((v, i) => Math.abs(v - nums[0] - i * step) <= 1e-9 * Math.max(1, Math.abs(v)))
  return Array.from({ length: count }, (_, i) => (even ? String(Number((nums.at(-1) + (i + 1) * step).toPrecision(12))) : moved(cells[i % cells.length], 0, cells.length * (Math.floor(i / cells.length) + 1))))
}

// ---------------------------------------------------------------- a table that comes from somewhere else
const named = (s) => str(s, 200).replace(/\$/g, '').replace(/\\(?:mathrm|text|operatorname)\{([^}]*)\}/g, '$1').replace(/\^\{(\w)\}/g, '^$1').replace(/\\(?:,|;| )/g, ' ').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim().slice(0, 40)
// what a column is about: its name, or the word somebody has written over its numbers
export function headOf(sheet, c) {
  if (sheet.n[c]) return sheet.n[c]
  const [first = '', ...rest] = sheet.c[c] || []
  return first && !isNumber(first) && !first.startsWith('=') && first.length <= 40 && rest.some(isNumber) ? first : ''
}
// rows of texts as columns with names: a table that lies on its side is turned up, and one that goes on in the next
// columns (t, y, t, y) becomes one long table
export function fromRows(raw, group = 0) {
  let rows = raw.map((r) => r.map((x) => typed(String(x ?? '').replace(/\$/g, '')))).filter((r) => r.some(Boolean))
  if (!rows.length) return null
  const wide = Math.max(...rows.map((r) => r.length))
  rows = rows.map((r) => [...r, ...Array(wide - r.length).fill('')])
  const words = (s) => s !== '' && !isNumber(s) && !s.startsWith('=')
  if (wide > 2 && rows.every((r) => words(r[0])) && rows.every((r) => r.slice(1).some(isNumber) && !r.slice(1).some(words))) rows = rows[0].map((_, c) => rows.map((r) => r[c]))
  let names = rows[0].some(words) && !rows[0].some(isNumber) ? rows.shift().map(named) : rows[0].map(() => '')
  // group: how many columns go together, for a table without names
  const p = group || names.findIndex((x, i) => i > 0 && x === names[0])
  if ((group || names[0]) && p > 0 && names.length % p === 0 && names.every((x, i) => x === names[i % p])) {
    const pieces = Array.from({ length: names.length / p }, (_, k) => rows.map((r) => r.slice(k * p, k * p + p)).filter((r) => r.some(Boolean)))
    rows = pieces.flat()
    names = names.slice(0, p)
  }
  return clean({ n: names, c: names.map((_, c) => rows.map((r) => r[c])) })
}
// a pasted text: cells from Excel (tabs), a Markdown table, lines with ; or, when nothing else parts them, spaces
export function fromText(text) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n').filter((l) => l.trim()).slice(0, 400)
  const by = lines.some((l) => l.includes('\t')) ? (l) => l.split('\t')
    : lines.every((l) => /^\s*\|.*\|\s*$/.test(l)) ? (l) => l.trim().slice(1, -1).split('|')
    : lines.every((l) => l.includes(';')) && !lines.some((l) => l.trim().startsWith('=')) ? (l) => l.split(';')
    : lines.length > 1 && lines.every((l) => l.trim().split(/\s+/).length > 1 && l.trim().split(/\s+/).every((x) => isNumber(typed(x)))) ? (l) => l.trim().split(/\s+/)
    : (l) => [l]
  return lines.map((l) => by(l).map((x) => x.trim())).filter((r) => !r.every((x) => /^:?-+:?$/.test(x) && x.length > 2))
}
// the tables that stand in a text as Markdown
export function tablesInText(text) {
  const out = []
  let run = []
  let bare = [] // lines of two or more numbers: "0.7, 0.057"
  for (const line of [...String(text || '').split('\n').filter((l) => l.trim()), '']) {
    if (/^\s*\|.*\|\s*$/.test(line)) run.push(line)
    else {
      if (run.length > 1) out.push(fromRows(fromText(run.join('\n'))))
      run = []
    }
    if (/^\s*[-−]?\d+(?:\.\d+)?(?:\s*[,;]\s+[-−]?\d+(?:\.\d+)?)+\s*$/.test(line)) bare.push(line.split(/[,;]\s+/))
    else {
      if (bare.length > 3) out.push(fromRows(bare))
      bare = []
    }
  }
  return out.filter((s) => s && numeric(s).length)
}
// the same in a statement as it is stored: lines with <br>, formulas as pictures
const ENTITY = { lt: '<', gt: '>', quot: '"', nbsp: ' ', '#39': "'", '#124': '|', amp: '&' }
export const tablesInHtml = (html) =>
  tablesInText(
    String(html || '')
      .replace(/<br\b[^>]*>|<\/(?:p|div|h\d|li|tr)>/gi, '\n')
      .replace(/<img\b[^>]*?\balt="([^"]*)"[^>]*>/gi, (_, alt) => `$${alt.replace(/\|/g, '')}$`)
      .replace(/<[^>]+>/g, '')
      .replace(/&(lt|gt|quot|nbsp|#39|#124|amp);/g, (_, e) => ENTITY[e])
  )
// an HTML table; its formulas are pictures with their LaTeX in alt
export function fromTable(table) {
  const said = (cell) => {
    const copy = cell.cloneNode(true)
    copy.querySelectorAll('img').forEach((i) => i.replaceWith(i.getAttribute('alt') || ''))
    return copy.textContent.trim()
  }
  return fromRows([...table.rows].map((r) => [...r.cells].map(said)), Number(table.dataset?.group) || 0)
}

// ---------------------------------------------------------------- the data, a fit and its graph
// "t (s)", "t / s", "t [s]" as the quantity and its unit
export function quantity(name) {
  const m = /^(.+?)\s*(?:\(([^()]*)\)|\[([^\]]*)\]|\s\/\s*(\S+)|,\s+(\S+))$/.exec(name || '')
  return m ? { q: m[1].trim(), u: (m[2] ?? m[3] ?? m[4] ?? m[5]).trim() } : { q: (name || '').trim(), u: '' }
}
// the columns that hold numbers enough to draw
export function numeric(sheet, at = values(sheet)) {
  return sheet.c.flatMap((cells, c) => (cells.filter((_, r) => typeof at(c, r).v === 'number').length > 1 ? [c] : []))
}
// [x, y, row] of every row that has both
export const points = (sheet, x, y, at = values(sheet)) =>
  (sheet.c[x] || []).flatMap((_, r) => {
    const [a, b] = [at(x, r).v, at(y, r).v]
    return typeof a === 'number' && typeof b === 'number' ? [[a, b, r]] : []
  })

// least squares for a polynomial of degree 1 or 2, measured from the middle of the points so that nothing is lost
function poly(pts, deg) {
  const m = mean(pts.map((p) => p[0]))
  const w = Math.max(...pts.map((p) => Math.abs(p[0] - m)))
  if (!w) return null
  const size = deg + 1
  const M = Array.from({ length: size }, () => Array(size + 1).fill(0))
  for (const [x, y] of pts) {
    const u = (x - m) / w
    for (let i = 0; i < size; i++) {
      for (let j = 0; j < size; j++) M[i][j] += u ** (i + j)
      M[i][size] += y * u ** i
    }
  }
  for (let i = 0; i < size; i++) {
    const best = M.slice(i).reduce((b, row, k) => (Math.abs(row[i]) > Math.abs(M[b][i]) ? k + i : b), i)
    ;[M[i], M[best]] = [M[best], M[i]]
    if (Math.abs(M[i][i]) < 1e-12) return null
    for (let k = 0; k < size; k++) if (k !== i) {
      const f = M[k][i] / M[i][i]
      for (let j = i; j <= size; j++) M[k][j] -= f * M[i][j]
    }
  }
  const [a, b, c = 0] = M.map((row, i) => row[size] / row[i])
  const [b1, c1] = [b / w, c / (w * w)]
  return deg === 1 ? [a - b1 * m, b1] : [a - b1 * m + c1 * m * m, b1 - 2 * c1 * m, c1]
}
// -> { k, c: coefficients (constant first; exp: [a, b] of a·e^(bx)), r2, y(x) } or null
export function fitOf(k, pts, pin = null, fix = null) {
  if (pin || fix) {
    const f = curveOf(k, pts.map((p) => [p[0], p[1]]), pin, fix)
    if (!f) return null
    const at = atOf(f)
    return { ...f, c: ['line', 'parabola'].includes(k) ? [...f.c].reverse() : k === 'origin' ? [0, ...f.c] : f.c, y: at, r2: nearness(k, pts, at)?.r2 ?? 1, held: true }
  }
  const xs = new Set(pts.map((p) => p[0]))
  if (xs.size < (k === 'parabola' ? 3 : k === 'origin' ? 1 : 2)) return null
  let c
  if (k === 'line') c = poly(pts, 1)
  else if (k === 'parabola') c = poly(pts, 2)
  else if (k === 'origin') {
    const xx = pts.reduce((s, p) => s + p[0] * p[0], 0)
    c = xx ? [0, pts.reduce((s, p) => s + p[0] * p[1], 0) / xx] : null
  } else if (k === 'exp') {
    if (!pts.every((p) => p[1] > 0)) return null
    const l = poly(pts.map((p) => [p[0], Math.log(p[1])]), 1)
    c = l && [Math.exp(l[0]), l[1]]
  } else if (KINDS[k]) {
    // any other kind: its numbers in the order of public/curvefit.js
    const f = curveOf(k, pts.map((p) => [p[0], p[1]]))
    return f && { ...f, y: atOf(f), r2: nearness(k, pts, atOf(f))?.r2 ?? 1 }
  }
  if (!c || !c.every(Number.isFinite)) return null
  if (k !== 'exp') {
    // 5t² − 0.000000000000005t: what is left of rounding is no term
    const [mx, most] = [0, 1].map((i) => Math.max(...pts.map((p) => Math.abs(p[i]))))
    c = c.map((a, i) => (Math.abs(a) * mx ** i < most * 1e-12 ? 0 : a))
  }
  const y = (x) => (k === 'exp' ? c[0] * Math.exp(c[1] * x) : c.reduceRight((s, a) => s * x + a, 0))
  const my = mean(pts.map((p) => p[1]))
  const all = pts.reduce((s, p) => s + (p[1] - my) ** 2, 0)
  const left = pts.reduce((s, p) => s + (p[1] - y(p[0])) ** 2, 0)
  return { k, c, y, r2: all ? 1 - left / all : 1 }
}
const five = (v) => Number(v.toPrecision(5))
const plain = (v, digits = 0) => {
  if (digits) return v ? Number(v.toPrecision(digits)).toFixed(Math.min(20, Math.max(0, digits - 1 - Math.floor(Math.log10(Math.abs(Number(v.toPrecision(digits)))))))) : '0'
  const s = String(five(v))
  return /e/.test(s) ? Number(s).toFixed(Math.min(20, Math.max(0, 4 - Math.floor(Math.log10(Math.abs(v)))))) : s
}
// the fit's right side, in letters both the graph (public/realfn.js) and LaTeX read: "-0.81t^2 + 1.3t + 1.5"
export function fitText(fit, x) {
  if (!OLD_FITS.includes(fit.k)) return texOf(fit, x)
  if (fit.k === 'exp') return `${plain(fit.c[0])}e^{${plain(fit.c[1])}${x}}`
  const terms = fit.c.map((a, i) => [five(a), i]).filter(([a, i]) => a !== 0 || (fit.k !== 'origin' && fit.c.every((b) => five(b) === 0) && i === 0)).reverse()
  const power = x.length > 1 ? (i) => (i > 1 ? `(${x})^${i}` : x) : (i) => (i > 1 ? `${x}^${i}` : x)
  return terms.map(([a, i], n) => `${a < 0 ? (n ? ' - ' : '-') : n ? ' + ' : ''}${plain(Math.abs(a))}${i ? (/^\d/.test(x) ? '*' : '') + power(i) : ''}`).join('') || '0'
}
const LETTER = /^[A-Za-zΑ-Ωα-ω]$/
export const letter = (q) => (LETTER.test(q) && !/^[eπ]$/.test(q) ? q : 'x')
// what the fit of a sheet is made of: { x, y: quantities, pts, used, fit }
export function fitted(sheet, at = values(sheet)) {
  const f = sheet.f
  if (!f) return null
  const pts = points(sheet, f.x, f.y, at)
  if (pts.length < 2) return null
  const out = new Set(f.s || [])
  const used = pts.filter((p) => !out.has(p[2]))
  return { x: quantity(headOf(sheet, f.x)), y: quantity(headOf(sheet, f.y)), pts, used, fit: f.k ? fitOf(f.k, used, f.p, f.l) : null }
}

// a scale with room for the values: { min, max, step }
export function scale(vs) {
  let [lo, hi] = [Math.min(...vs), Math.max(...vs)]
  if (lo > 0 && lo < 0.5 * hi) lo = 0
  if (hi < 0 && hi > 0.5 * lo) hi = 0
  if (lo === hi) [lo, hi] = lo === 0 ? [0, 1] : [Math.min(0, lo * 1.5), Math.max(0, lo * 1.5)]
  const raw = (hi - lo) / 6
  const p = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 5, 10].map((k) => k * p).find((s) => s >= raw * 0.999)
  const round = (v) => Number(v.toPrecision(10))
  const max = Math.ceil(hi / step - 1e-9) * step
  return { min: round(Math.floor(lo / step + 1e-9) * step), max: round(max - hi < step * 0.15 && hi !== 0 ? max + step : max), step: round(step) }
}
// The graph of the sheet as a figure (public/figure.js): graph paper, the points, the fitted curve. Beside it: which
// row each point is, for the page. A figure holds 60 points; of more, evenly chosen ones are drawn.
export function graphOf(sheet, at = values(sheet)) {
  const f = fitted(sheet, at)
  if (!f) return null
  const every = f.pts.length > 60 ? Array.from({ length: 60 }, (_, i) => f.pts[Math.round((i * (f.pts.length - 1)) / 59)]) : f.pts
  const [sx, sy] = [scale(f.pts.map((p) => p[0])), scale(f.pts.map((p) => p[1]))]
  const [xl, yl] = [f.x.q || 'x', f.y.q || 'y']
  const items = [{ t: 'axes', id: 'ax', graph: true, x: 1.8, y: 1.2, w: 12, h: 8, xl, xu: f.x.u, yl, yu: f.y.u, xmin: sx.min, xmax: sx.max, sx: sx.step, ymin: sy.min, ymax: sy.max, sy: sy.step }]
  const out = every.flatMap((p, k) => (sheet.f.k && sheet.f.s?.includes(p[2]) ? [k] : []))
  items.push({ t: 'data', id: 'd1', axes: 'ax', pts: every.map((p) => [p[0], p[1]]), ...(out.length ? { out } : {}) })
  if (f.fit && every.length === f.pts.length) items.push({ t: 'fit', id: 'f1', axes: 'ax', data: 'd1', ...fitItem(curveOf(sheet.f.k, f.used.map((p) => [p[0], p[1]]), sheet.f.p, sheet.f.l)) })
  // the fit of more points than a graph holds is a function there: it can't be made of the ones that are drawn
  else if (f.fit) items.push({ t: 'curve', id: 'c1', axes: 'ax', f: `${LETTER.test(yl) ? yl + ' = ' : ''}${fitText(f.fit, letter(xl))}` })
  return { figure: { v: 1, w: 16.5, h: 10.6, items }, rows: every.map((p) => p[2]), some: every.length < f.pts.length }
}

export const newKey = () => Math.random().toString(36).slice(2, 7).padEnd(5, '0')
// A graph of a sheet from before its fit was a fit: the function that says the same as a fit of its points becomes one
const bare = (t) => t.replace(/^[^=]*=/, '').replace(/\{,\}/g, '.').replace(/,/g, '.').replace(/\\cdot|\\left|\\right|[\s*(){}\\]/g, '').replace(/[A-Za-df-zΑ-Ωα-ω]/g, 'x')
export function withFit(figure) {
  const part = (t) => figure.items.find((i) => i.t === t)
  const data = part('data')
  const curves = figure.items.filter((i) => i.t === 'curve')
  if (!data || part('fit') || !curves.length) return figure
  const pts = data.pts.filter((p, k) => !data.out?.includes(k))
  for (const k of OLD_FITS) {
    const f = fitOf(k, pts)
    const c = f && curves.find((i) => bare(i.f) === bare(fitText(f, 'x')))
    if (!c) continue
    const { id: _, t: __, f: ___, c: ____, off, ...cut } = c
    const items = figure.items.flatMap((i) => (i === c ? [] : [i.curve === c.id ? { ...i, curve: 'f1' } : i]))
    return { ...figure, items: off ? items : [...items, { t: 'fit', id: 'f1', data: data.id, ...cut, from: undefined, to: undefined, ...fitItem(curveOf(k, pts.map((p) => [p[0], p[1]]))) }] }
  }
  return figure
}
// A graph in the answer after its sheet changed: the points are the new ones, and what the person did to the graph
// since (its scale, more functions, names of points, another kind of fit) stays. The fit is made anew of the points
// that are there. was: the sheet before the change. A graph with its axes swapped (sw) reads the sheet that way round.
export function followed(old, now, before) {
  const figure = withFit(old)
  const part = (f, t) => f?.items.find((i) => i.t === t)
  const ax = part(figure, 'axes')
  const turned = (s) => (s?.f && ax.sw ? { ...s, f: { ...s.f, x: s.f.y, y: s.f.x, p: s.f.p && [s.f.p[1], s.f.p[0]], l: undefined } } : s)
  const [sheet, was] = [turned(now), turned(before)]
  const next = graphOf(sheet)?.figure
  if (!next) return old // the numbers are being written again: the last graph stays until there is a new one
  const then = was ? graphOf(was)?.figure : null
  const [nax, bax] = [part(next, 'axes'), part(then, 'axes')]
  const own = (p, list) => !list?.some((q) => q[0] === p[0] && q[1] === p[1])
  const [data, ndata, bdata] = [part(figure, 'data'), part(next, 'data'), part(then, 'data')]
  const { pts } = ndata
  const mine = (data?.pts || []).filter((p) => then && own(p, bdata.pts))
  // the scale stays when it was set by hand and the points still fit in it
  const same = bax && ['xmin', 'xmax', 'ymin', 'ymax'].every((k) => bax[k] === ax[k])
  const inside = pts.every((p) => p[0] >= ax.xmin && p[0] <= ax.xmax && p[1] >= ax.ymin && p[1] <= ax.ymax)
  const { xl, xu, yl, yu } = nax
  const axes = { ...ax, xl, xu, yl, yu, ...(inside && !same ? {} : { xmin: nax.xmin, xmax: nax.xmax, sx: ax.kx ? undefined : nax.sx, ymin: nax.ymin, ymax: nax.ymax, sy: ax.ky ? undefined : nax.sy }) }
  const named = pts.map((p, k) => (data?.pts[k]?.[2] && then && !own(data.pts[k], bdata.pts) ? [p[0], p[1], data.pts[k][2]] : p))
  // which points the fit leaves out: as the sheet says when that changed there, else as the graph has it
  const left = (s) => JSON.stringify(s?.f?.s || [])
  const kept = then && left(sheet) === left(was) && data?.pts.length === bdata.pts.length + mine.length && bdata.pts.length === pts.length
  const out = kept ? pts.flatMap((p, k) => (data.out?.includes(k) ? [k] : [])) : ndata.out || []
  const all = { ...(data || {}), t: 'data', id: data?.id || 'd1', axes: ax.id, pts: [...named, ...mine] }
  all.out = [...out, ...mine.flatMap((p, k) => (data.out?.includes(data.pts.indexOf(p)) ? [named.length + k] : []))]
  if (!all.out.length) delete all.out
  // the fit: the sheet's when its kind changed there, else the one the graph has, or none when it was taken away
  const [f, nf, bf] = [part(figure, 'fit'), part(next, 'fit'), part(then, 'fit')]
  const way = (s) => JSON.stringify([s.f?.k || '', s.f?.p || null, s.f?.l || null])
  const moved = !was || way(was) !== way(sheet)
  const of = moved ? nf && fitParts(nf) : f ? fitParts(f) : bf ? null : nf && fitParts(nf)
  const made = of && curveOf(of.k, all.pts.filter((p, k) => !all.out?.includes(k)).map((p) => [p[0], p[1]]), of.pin, of.fix)
  const fit = made && { t: 'fit', id: f?.id || 'f1', axes: ax.id, data: all.id, ...fitItem(made), from: f?.from, to: f?.to, eq: f?.eq, eqAt: f?.eqAt, show: ['line', 'origin'].includes(made.k) && f?.show }
  // more points than a graph holds: their fit is a function
  const [c, bc] = [part(next, 'curve'), part(then, 'curve')]
  const at = figure.items.findIndex((i) => i.t === 'curve' && bc && i.f === bc.f)
  const curves = figure.items.flatMap((i, k) => (i.t !== 'curve' ? [] : k !== at ? [i] : c ? [{ ...i, f: c.f }] : []))
  if (c && at < 0 && (moved || !bc)) curves.push({ ...c, id: Array.from({ length: 9 }, (_, k) => `c${k + 1}`).find((id) => !curves.some((i) => i.id === id)), axes: ax.id })
  return { ...figure, items: [axes, ...curves, ...figure.items.filter((i) => !['axes', 'curve', 'data', 'fit'].includes(i.t)), all, ...(fit ? [fit] : [])] }
}

// ---------------------------------------------------------------- as LaTeX, for the window in the answer and the grader
const texNumber = (s, comma) => s.replace('.', comma ? '{,}' : '.').replace(/e([-+]?)0*(\d+)/i, (m, sign, n) => ` \\cdot 10^{${sign === '-' ? '-' : ''}${n}}`)
const texWords = (s) => `\\text{${s.replace(/[\\{}$%&#_^]/g, ' ')}}`
const SUP = { '²': '^{2}', '³': '^{3}', '°': '^{\\circ}' }
export const texQuantity = (q) => (/^[A-Za-zΑ-Ωα-ωΔ]{1,2}(?:_\w+)?(?:\^-?\d|[²³])?$/.test(q) ? q.replace(/_(\w+)/, '_{$1}').replace(/\^(-?\d)/, '^{$1}').replace(/[²³]/g, (m) => SUP[m]) : /^1\/[A-Za-z]$/.test(q) ? `1/${q[2]}` : texWords(q))
const texName = (name, c) => {
  const { q, u } = quantity(name)
  return q ? texQuantity(q) + (u ? `\\ (${`\\mathrm{${u.replace(/[\\{}$%&#_]/g, ' ').replace(/\^(-?\d+)/g, '^{$1}').replace(/[²³°]/g, (m) => SUP[m]).replace(/·/g, '\\cdot ')}}`})` : '') : `\\mathrm{${letterOf(c)}}`
}
const SHOW = { sum: 'sum', average: 'average', median: 'median', stdev: 'stdev', slope: 'slope', intercept: 'intercept', round: 'round', count: 'count', min: 'min', max: 'max', radians: 'radians', degrees: 'degrees' }
// a formula as maths: a cell of the same row is the quantity of its column, one of another row has the row under it
function texFormula(sheet, text, row) {
  const comma = sheet.d
  const other = /[A-Za-z]\$?\d+/.test(text) && [...text.matchAll(/\$?[A-Za-z]\$?(\d+)/g)].some((m) => Number(m[1]) - 1 !== row)
  const cell = (c, r) => {
    const { q } = quantity(sheet.n[c])
    const name = LETTER.test(q) ? q : q && !other ? texQuantity(q) : `\\mathrm{${letterOf(c)}}`
    return other ? `${name}_{${r + 1}}` : name
  }
  const group = (n) => (['+', '-', 'neg'].includes(n[0]) ? `\\left(${go(n)}\\right)` : go(n))
  const go = (n) => {
    const [k, a, b, c, d] = n
    if (k === 'num') return b === 'π' ? '\\pi ' : texNumber(String(a), comma)
    if (k === 'ref') return cell(a, b)
    if (k === '(') return `\\left(${go(a)}\\right)`
    if (k === 'neg') return `-${group(a)}`
    if (k === '+' || k === '-') return `${go(a)} ${k} ${go(b)}`
    const bare = (x) => (x[0] === '(' ? x[1] : x)
    if (k === '/') return `\\frac{${go(bare(a))}}{${go(bare(b))}}`
    if (k === '*') return `${group(a)} \\cdot ${group(b)}`
    if (k === '^') return `${['num', 'ref', '('].includes(a[0]) && !(a[0] === 'ref' && /\^/.test(go(a))) ? go(a) : `\\left(${go(a)}\\right)`}^{${go(bare(b))}}`
    if (k === 'text') return `\\text{${a.replace(/[^-+<>=\d.,e ]/gi, '')}}`
    if (k === 'range') return `\\mathrm{${letterOf(a)}${b + 1}{:}${letterOf(c)}${d + 1}}`
    if (a === 'sqrt') return `\\sqrt{${go(b[0])}}`
    if (a === 'abs') return `\\left|${go(b[0])}\\right|`
    if (a === 'pi') return '\\pi '
    const f = { sin: '\\sin', cos: '\\cos', tan: '\\tan', ln: '\\ln', exp: '\\exp', log: '\\lg', lg: '\\lg', log10: '\\lg', asin: '\\arcsin', acos: '\\arccos', atan: '\\arctan' }[a] || `\\mathrm{${SHOW[a] || a}}`
    return `${f}\\left(${b.map(go).join(';\\ ')}\\right)`
  }
  try {
    return { tex: go(parse(text.slice(1))), other }
  } catch {
    return null
  }
}
const plainFormula = (s) => s.replace(/\$/g, '')
export function fitTex(f, comma) {
  const y = f.y.q ? texQuantity(f.y.q) : 'y'
  const x = f.x.q ? texQuantity(f.x.q) : 'x'
  const say = fitText(f.fit, '§').replace(/§/g, () => (x.length > 1 && /\^/.test(x) ? (f.fit.k === 'parabola' ? `\\left(${x}\\right)` : x) : x)).replace(/\^(\d)/g, '^{$1}').replace(/(\d)\.(\d)/g, comma ? '$1{,}$2' : '$1.$2')
  return `${y} = ${say}`
}
// the equation with them behind it
export const fitLineTex = (f, comma) => `${fitTex(f, comma)}${nearTex(f, comma) ? `\\quad \\left(${nearTex(f, comma)}\\right)` : ''}`
// R², and r too for a straight line: "R^{2} = 0.9987,\ r = -0.9993", or '' when they say nothing
export function nearTex(f, comma) {
  const near = nearness(f.fit.k, f.used, f.fit.y, f.fit.held)
  const say = (v) => nearText(v).replace('.', comma ? '{,}' : '.')
  return near ? `R^{2} = ${say(near.r2)}${near.r == null ? '' : `,\\ r = ${say(near.r)}`}` : ''
}
// "m/s^2" -> [['m', 1], ['s', -2]], or null when it is no unit the calculator knows. °C is a number there: a place on a
// scale can't be multiplied.
export function unitParts(text) {
  const t = text.replace(/²/g, '^2').replace(/³/g, '^3').replace(/⁻¹/g, '^-1').replace(/[·*]|\s+/g, ' ').trim()
  if (!t || /°/.test(t)) return []
  const out = []
  for (const [k, side] of t.replace(/[()]/g, '').split(/\s*\/\s*/).entries())
    for (const w of side.split(' ').filter((x) => x && x !== '1')) {
      const m = /^([A-Za-zµΩ]+)(?:\^(-?\d))?$/.exec(w)
      if (!m || !UNITS.has(m[1])) return null
      out.push([m[1], Number(m[2] || 1) * (k ? -1 : 1)])
    }
  return out
}
const unitTexOf = (parts) => {
  const sum = new Map()
  for (const [n, k] of parts) sum.set(n, (sum.get(n) || 0) + k)
  const name = (n) => n.replace('µ', '\\mu ').replace('Ω', '\\Omega ').replace(/^min$/, '\\min ')
  const side = (by) => [...sum].filter(([, k]) => k * by > 0).map(([n, k]) => name(n) + (k * by > 1 ? `^{${k * by}}` : '')).join('\\cdot ')
  const [up, down] = [side(1), side(-1)]
  return down ? `\\frac{${up || '1'}}{${down}}` : up
}
// the line that takes the fit into the calculator: y(t) = …; in physics every number of it has its unit
export function fitLine(f, comma, units = false) {
  const point = (s) => s.replace(/(\d)\.(\d)/g, comma ? '$1{,}$2' : '$1.$2')
  const [of, per] = units ? [unitParts(f.y.u), unitParts(f.x.u)] : []
  const [y, is] = [LETTER.test(f.y.q) ? f.y.q : 'f', letter(f.x.q)]
  if (!of || !per || !(of.length + per.length)) return `${y === is ? 'f' : y}\\left(${is}\\right)=${point(fitText(f.fit, is).replace(/\^(\d)/g, '^{$1}').replace(/\s/g, ''))}`
  if (!OLD_FITS.includes(f.fit.k)) return `${y === is ? 'f' : y}\\left(${is}\\right):=${point(fitText(f.fit, is))}`
  const x = [...of, ...per].some(([n]) => n === is) && is !== 't' ? 'x' : is
  const one = (a, i, of) => `${point(plain(Math.abs(a)))}${unitTexOf([...of, ...per.map(([n, k]) => [n, -k * i])])}`
  const said =
    f.fit.k === 'exp'
      ? `${one(f.fit.c[0], 0, of)}\\cdot e^{${f.fit.c[1] < 0 ? '-' : ''}${one(f.fit.c[1], 1, [])}\\cdot ${x}}`
      : f.fit.c
          .map((a, i) => [a, i])
          .filter(([a, i]) => five(a) !== 0 || (i === 0 && f.fit.c.every((b) => five(b) === 0)))
          .reverse()
          .map(([a, i], n) => `${a < 0 ? '-' : n ? '+' : ''}${one(a, i, of)}${i ? `\\cdot ${x}${i > 1 ? `^{${i}}` : ''}` : ''}`)
          .join('')
  return `${y === x ? 'f' : y}\\left(${x}\\right):=${said}`
}
// the pieces of the window: the table (the middle of a long one left out), how its columns were worked out, the fit
export function texLines(raw) {
  const sheet = clean(raw)
  if (!sheet) return []
  while (sheet.c.length && !sheet.c.at(-1).length && !sheet.n.at(-1)) sheet.c.pop(), sheet.n.pop()
  if (!sheet.c.length) return []
  const at = values(sheet)
  const rows = Math.max(...sheet.c.map((x) => x.length))
  const picked = rows <= 9 ? [...Array(rows).keys()] : [0, 1, 2, 3, -1, rows - 2, rows - 1]
  const cell = (c, r) => {
    const text = sheet.c[c][r] || ''
    const { v, bad } = at(c, r)
    return bad ? '\\text{?}' : typeof v === 'number' ? texNumber(withDigits(sheet, c, v) ?? (text.startsWith('=') ? String(tidy(v)) : text), sheet.d) : v ? texWords(v) : ''
  }
  const heads = sheet.n.some(Boolean) ? [sheet.n.map(texName).join(' & '), '\\hline '] : []
  const body = picked.map((r) => sheet.c.map((_, c) => (r < 0 ? '\\vdots' : cell(c, r))).join(' & '))
  const out = [`\\begin{array}{${sheet.c.map(() => 'r').join('|')}}${heads.length ? heads[0] + ' \\\\ ' + heads[1] : ''}${body.join(' \\\\ ')}\\end{array}`]
  sheet.c.forEach((cells, c) => {
    const first = cells.findIndex((x) => x.startsWith('='))
    if (first < 0) return
    const f = texFormula(sheet, plainFormula(cells[first]), first)
    if (!f) return
    const { q } = quantity(sheet.n[c])
    const alone = cells.filter((x) => x.startsWith('=')).length === 1
    const name = LETTER.test(q) || (q && !f.other) ? texQuantity(q) : `\\mathrm{${letterOf(c)}}`
    if (name === f.tex) return // t² = t²: its name says it
    out.push(`${name}${f.other || alone ? `_{${first + 1}}` : ''} = ${f.tex}${alone && typeof at(c, first).v === 'number' ? ` = ${cell(c, first)}` : ''}`)
  })
  const f = fitted(sheet, at)
  if (f?.fit && sheet.f.e) out.push(fitLineTex(f, sheet.d))
  return out
}
