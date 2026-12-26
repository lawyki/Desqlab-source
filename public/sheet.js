// The spreadsheet of the calculator (public/sheetui.js draws it): its cells and formulas, the table of a task or of
// Excel read into it, a line or a curve fitted to the data, and what the window in the answer says of it.
// Plain JavaScript, no DOM (but tableOf reads one element) and no eval: shared by the page, the Worker and the grader.
//
// A sheet: { n: [a column's name, "t (s)"], c: [[the cells of a column as text, from row 1]], f: { x, y: columns,
// k: the kind of fit, s: [rows left out of it] }, d: 1 when numbers are written with a comma }
// A cell is a number, words, or a formula that starts with =. The text always has a decimal point, and ; or , between
// the arguments of a function; typed() and shown() turn it from and to the way the page's language writes it.

export const MAX_COLS = 10
export const MAX_ROWS = 120
export const MAX_CELL = 80
export const FITS = ['line', 'origin', 'parabola', 'exp']
export const letterOf = (c) => String.fromCharCode(65 + c)
const str = (v, n) => String(v ?? '').replace(/[~\u0000-\u001f]/g, ' ').trim().slice(0, n)
const NUM = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d{1,3})?$/i
export const isNumber = (s) => NUM.test(s)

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
  if (!c.length) return null
  while (c.length < n.length) c.push([])
  const out = { n: c.map((_, k) => n[k] || ''), c }
  const col = (v) => (Number.isInteger(v) && v >= 0 && v < c.length ? v : -1)
  if (raw.f && col(raw.f.x) >= 0 && col(raw.f.y) >= 0) {
    out.f = { x: raw.f.x, y: raw.f.y, k: FITS.includes(raw.f.k) ? raw.f.k : '' }
    const s = split(raw.f.s).map(Number).filter((r) => Number.isInteger(r) && r >= 0 && r < MAX_ROWS)
    if (s.length) out.f.s = [...new Set(s)].sort((a, b) => a - b)
  }
  if (raw.d) out.d = 1
  if (/^[a-z0-9]{4,8}$/.test(raw.g)) out.g = raw.g // the graphs in the answer with this key follow the sheet
  return out
}
// as it is stored: ~ is one letter in an address, where a comma and quotes are three or more each
export const pack = (sheet) => {
  const s = clean(sheet)
  return s && { n: s.n.join('~'), c: s.c.map((x) => x.join('~')), ...(s.f ? { f: { x: s.f.x, y: s.f.y, k: s.f.k, ...(s.f.s ? { s: s.f.s.join('~') } : {}) } } : {}), ...(s.d ? { d: 1 } : {}), ...(s.g ? { g: s.g } : {}) }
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

// ---------------------------------------------------------------- formulas
export class SheetError extends Error {}
const list = (args) => args.flat()
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN)
const spread = (a) => Math.sqrt(a.reduce((x, y) => x + (y - mean(a)) ** 2, 0) / (a.length - 1))
const pairs = ([ys, xs]) => {
  if (!Array.isArray(ys) || !Array.isArray(xs) || ys.length !== xs.length) throw new SheetError('This needs two ranges of the same length.')
  return xs.map((x, i) => [x, ys[i]])
}
const one = (f) => (args) => {
  const a = list(args)
  if (a.length !== 1) throw new SheetError('This function takes one number.')
  return f(a[0])
}
const FUNCS = {
  sum: (a) => list(a).reduce((x, y) => x + y, 0),
  average: (a) => mean(list(a)),
  median: (a) => {
    const s = list(a).sort((x, y) => x - y)
    return (s[Math.floor((s.length - 1) / 2)] + s[Math.floor(s.length / 2)]) / 2
  },
  min: (a) => list(a).reduce((x, y) => Math.min(x, y), Infinity),
  max: (a) => list(a).reduce((x, y) => Math.max(x, y), -Infinity),
  count: (a) => list(a).length,
  stdev: (a) => spread(list(a)),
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
const ALSO = { summa: 'sum', keskiarvo: 'average', mean: 'average', mediaani: 'median', laske: 'count', keskihajonta: 'stdev', kulmakerroin: 'slope', leikkauspiste: 'intercept', pyöristä: 'round', neliöjuuri: 'sqrt', itseisarvo: 'abs', pii: 'pi', radiaanit: 'radians', asteet: 'degrees' }
const funcOf = (name) => {
  const n = name.toLowerCase()
  const f = Object.hasOwn(ALSO, n) ? ALSO[n] : n
  return Object.hasOwn(FUNCS, f) ? f : null
}

const TOKEN = /\s*(?:(\d+\.?\d*(?:e[-+]?\d+)?|\.\d+)|(\$?[A-Za-z]\$?\d{1,3})(?![\w(])|([A-Za-zÀ-ÿπ]+\d*)|([-+*/^();,:]))/gy
function tokens(s) {
  const out = []
  TOKEN.lastIndex = 0
  while (TOKEN.lastIndex < s.length) {
    const at = TOKEN.lastIndex
    const m = TOKEN.exec(s)
    if (!m) {
      if (!s.slice(at).trim()) break
      throw new SheetError(`“${s.slice(at).trim()[0]}” can’t be read in a formula.`)
    }
    out.push(m[1] ? { k: 'num', v: Number(m[1]) } : m[2] ? { k: 'ref', ...refOf(m[2]) } : m[3] ? { k: 'name', v: m[3] } : { k: m[4] })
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
  const need = (k) => {
    if (!is(k)) throw new SheetError(k === ')' ? 'A bracket is not closed.' : 'The formula is not finished.')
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
    if (!x) throw new SheetError('The formula is not finished.')
    if (x.k === 'num') return ['num', x.v]
    if (x.k === 'ref') return ['ref', x.c, x.r]
    if (x.k === '(') {
      const v = sum()
      need(')')
      return ['(', v]
    }
    if (x.k === 'name') {
      if (/^(?:π|pi|pii)$/i.test(x.v) && !is('(')) return ['num', Math.PI, 'π']
      const f = funcOf(x.v)
      if (!f) throw new SheetError(`“${x.v}” is not known here.`)
      need('(')
      const args = []
      while (!is(')')) {
        if (is('ref') && t[i + 1]?.k === ':' && t[i + 2]?.k === 'ref') args.push(['range', t[i].c, t[i].r, t[i + 2].c, t[i + 2].r]), (i += 3)
        else args.push(sum())
        if (is(';') || is(',')) i++
        else break
      }
      need(')')
      return ['fn', f, args]
    }
    throw new SheetError('The formula is not finished.')
  }
  const v = sum()
  if (i < t.length) throw new SheetError(t[i].k === ')' ? 'A bracket does not match.' : t[i].k === ':' ? 'A range goes inside a function, as in SUM(A1:A9).' : 'Put a sign between them: 2*A1.')
  return v
}

// every cell's value: at(c, r) -> { v: number, words or '', bad: what is wrong }
export function values(sheet) {
  const memo = new Map()
  const at = (c, r) => {
    const key = c * 1000 + r
    if (memo.has(key)) {
      const was = memo.get(key)
      if (was === null) throw new SheetError('This formula needs its own value.')
      return was
    }
    const text = sheet.c[c]?.[r] || ''
    let out
    if (!text.startsWith('=')) out = { v: isNumber(text) ? Number(text) : text }
    else {
      memo.set(key, null)
      try {
        const v = run(parse(text.slice(1)))
        if (Array.isArray(v) || !Number.isFinite(v)) throw new SheetError(Array.isArray(v) ? 'The formula is not finished.' : 'This has no value.')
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
  const run = ([k, a, b, c, d]) => {
    if (k === 'num') return a
    if (k === 'ref') return number(a, b)
    if (k === '(') return run(a)
    if (k === 'neg') return -run(a)
    if (k === '+') return run(a) + run(b)
    if (k === '-') return run(a) - run(b)
    if (k === '*') return run(a) * run(b)
    if (k === '^') return run(a) ** run(b)
    if (k === '/') {
      const under = run(b)
      if (under === 0) throw new SheetError('This divides by zero.')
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
// the texts that go under a column's piece when it is pulled down: formulas move, two numbers or more go on evenly
export function pulled(cells, count) {
  const nums = cells.length > 1 && cells.every(isNumber) ? cells.map(Number) : null
  const step = nums && (nums.at(-1) - nums[0]) / (nums.length - 1)
  const even = nums && nums.every((v, i) => Math.abs(v - nums[0] - i * step) <= 1e-9 * Math.max(1, Math.abs(v)))
  return Array.from({ length: count }, (_, i) => (even ? String(Number((nums.at(-1) + (i + 1) * step).toPrecision(12))) : moved(cells[i % cells.length], 0, cells.length * (Math.floor(i / cells.length) + 1))))
}

// ---------------------------------------------------------------- a table that comes from somewhere else
const named = (s) => str(s, 200).replace(/\$/g, '').replace(/\\(?:mathrm|text|operatorname)\{([^}]*)\}/g, '$1').replace(/\^\{(\w)\}/g, '^$1').replace(/\\(?:,|;| )/g, ' ').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim().slice(0, 40)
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
export function fitOf(k, pts) {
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
  }
  if (!c || !c.every(Number.isFinite)) return null
  const y = (x) => (k === 'exp' ? c[0] * Math.exp(c[1] * x) : c.reduceRight((s, a) => s * x + a, 0))
  const my = mean(pts.map((p) => p[1]))
  const all = pts.reduce((s, p) => s + (p[1] - my) ** 2, 0)
  const left = pts.reduce((s, p) => s + (p[1] - y(p[0])) ** 2, 0)
  return { k, c, y, r2: all ? 1 - left / all : 1 }
}
const five = (v) => Number(v.toPrecision(5))
const plain = (v) => {
  const s = String(five(v))
  return /e/.test(s) ? Number(s).toFixed(Math.min(20, Math.max(0, 4 - Math.floor(Math.log10(Math.abs(v)))))) : s
}
// the fit's right side, in letters both the graph (public/realfn.js) and LaTeX read: "-0.81t^2 + 1.3t + 1.5"
export function fitText(fit, x) {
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
  return { x: quantity(sheet.n[f.x]), y: quantity(sheet.n[f.y]), pts, used, fit: f.k ? fitOf(f.k, used) : null }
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
  if (f.fit) {
    const x = f.used.map((p) => p[0])
    items.push({ t: 'curve', id: 'c1', axes: 'ax', f: `${LETTER.test(yl) ? yl + ' = ' : ''}${fitText(f.fit, letter(xl)).replace(/e\^\{(.*)\}/, 'e^($1)')}`, ...(f.fit.k === 'parabola' || f.fit.k === 'exp' ? { from: Math.min(...x), to: Math.max(...x) } : {}) })
  }
  items.push({ t: 'data', id: 'd1', axes: 'ax', pts: every.map((p) => [p[0], p[1]]) })
  return { figure: { v: 1, w: 16.5, h: 10.6, items }, rows: every.map((p) => p[2]), some: every.length < f.pts.length }
}

export const newKey = () => Math.random().toString(36).slice(2, 7).padEnd(5, '0')
export const linkOf = (figure) => figure?.items.find((i) => i.t === 'axes')?.link || ''
// A graph in the answer after its sheet changed: the points and the fit are the new ones, and what the person did to the
// graph since (its scale, more functions, names of points) stays. was: the sheet before the change.
export function followed(figure, sheet, was) {
  const next = graphOf(sheet)?.figure
  if (!next) return figure // the numbers are being written again: the last graph stays until there is a new one
  const before = was ? graphOf(was)?.figure : null
  const part = (f, t) => f?.items.find((i) => i.t === t)
  const [ax, nax, bax] = [part(figure, 'axes'), part(next, 'axes'), part(before, 'axes')]
  const own = (p, list) => !list?.some((q) => q[0] === p[0] && q[1] === p[1])
  const pts = part(next, 'data').pts
  const old = part(figure, 'data')
  const mine = (old?.pts || []).filter((p) => before && own(p, part(before, 'data').pts))
  // the scale stays when it was set by hand and the points still fit in it
  const same = bax && ['xmin', 'xmax', 'ymin', 'ymax'].every((k) => bax[k] === ax[k])
  const inside = pts.every((p) => p[0] >= ax.xmin && p[0] <= ax.xmax && p[1] >= ax.ymin && p[1] <= ax.ymax)
  const { xl, xu, yl, yu } = nax
  const axes = { ...ax, xl, xu, yl, yu, ...(inside && !same ? {} : { xmin: nax.xmin, xmax: nax.xmax, sx: nax.sx, ymin: nax.ymin, ymax: nax.ymax, sy: nax.sy }) }
  const fit = part(next, 'curve')
  const wasFit = part(before, 'curve')
  const at = figure.items.findIndex((i) => i.t === 'curve' && wasFit && i.f === wasFit.f)
  const curves = figure.items.flatMap((i, k) => (i.t !== 'curve' ? [] : k !== at ? [i] : fit ? [{ ...i, f: fit.f, from: fit.from, to: fit.to }] : []))
  if (fit && at < 0) curves.push({ ...fit, id: `c${curves.length + 1}`, axes: ax.id })
  const named = pts.map((p, k) => (old?.pts[k]?.[2] && before && !own(old.pts[k], part(before, 'data').pts) ? [p[0], p[1], old.pts[k][2]] : p))
  const data = { ...(old || {}), t: 'data', id: old?.id || 'd1', axes: ax.id, pts: [...named, ...mine] }
  return { ...figure, items: [axes, ...curves, ...figure.items.filter((i) => !['axes', 'curve', 'data'].includes(i.t)), data] }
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
// the line that takes the fit into the calculator: y(t) = …
export function fitLine(f, comma) {
  const [y, x] = [LETTER.test(f.y.q) ? f.y.q : 'f', letter(f.x.q)]
  return `${y === x ? 'f' : y}\\left(${x}\\right)=${fitText(f.fit, x).replace(/\^(\d)/g, '^{$1}').replace(/\s/g, '').replace(/(\d)\.(\d)/g, comma ? '$1{,}$2' : '$1.$2')}`
}
// the pieces of the window: the table (the middle of a long one left out), how its columns were worked out, the fit
export function texLines(raw) {
  const sheet = clean(raw)
  if (!sheet) return []
  const at = values(sheet)
  const rows = Math.max(...sheet.c.map((x) => x.length))
  const picked = rows <= 9 ? [...Array(rows).keys()] : [0, 1, 2, 3, -1, rows - 2, rows - 1]
  const cell = (c, r) => {
    const text = sheet.c[c][r] || ''
    const { v, bad } = at(c, r)
    return bad ? '\\text{?}' : typeof v === 'number' ? texNumber(text.startsWith('=') ? String(tidy(v)) : text, sheet.d) : v ? texWords(v) : ''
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
  if (f?.fit) out.push(`${fitTex(f, sheet.d)}\\quad \\left(R^{2} = ${texNumber(String(Number(f.fit.r2.toFixed(4))), sheet.d)}\\right)`)
  return out
}
