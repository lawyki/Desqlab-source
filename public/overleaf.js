// Overleaf, both ways, without an account link.
//   out  the LaTeX of the Typeset sheet goes to Overleaf as a new project: a form post with a zip in it
//        (https://www.overleaf.com/devs), sent only when the button is pressed.
//   in   a project downloaded from Overleaf (Download, Source: a .zip), a .tex file or pasted LaTeX becomes an
//        Assembly document: headings, lines, formulas, pictures. Nothing leaves the browser for that, and no AI is
//        asked. What Desq has no place for is named in `left`, never dropped in silence.
//
// Everything here is plain work on strings and bytes (no DOM), shared by the page and the tests.
import { MARK, HEAD } from './display.js'

export const OVERLEAF_URL = 'https://www.overleaf.com/docs'
export const MAX_ZIP = 50 * 1024 * 1024 // bytes of a file that is read
const MAX_UNPACKED = 80 * 1024 * 1024 // bytes all its files may have together
const MAX_ENTRIES = 2000
const MAX_TEX = 600000 // characters of LaTeX, with its \input files and commands written out

// ---------------------------------------------------------------- zip
const CRC = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()
function crc32(bytes) {
  let c = 0xffffffff
  for (const b of bytes) c = CRC[(c ^ b) & 255] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
// files: [{ name, bytes }] -> a zip that holds them as they are (not compressed: pictures already are)
export function writeZip(files) {
  const enc = new TextEncoder()
  const out = []
  const dir = []
  let at = 0
  for (const f of files) {
    const name = enc.encode(f.name)
    const head = new DataView(new ArrayBuffer(30))
    head.setUint32(0, 0x04034b50, true)
    head.setUint16(4, 20, true)
    head.setUint16(6, 0x0800, true) // names are UTF-8
    head.setUint16(12, 0x21, true) // 1 Jan 1980: a date has to be there
    const crc = crc32(f.bytes)
    head.setUint32(14, crc, true)
    head.setUint32(18, f.bytes.length, true)
    head.setUint32(22, f.bytes.length, true)
    head.setUint16(26, name.length, true)
    const c = new DataView(new ArrayBuffer(46))
    c.setUint32(0, 0x02014b50, true)
    c.setUint16(4, 20, true)
    new Uint8Array(c.buffer).set(new Uint8Array(head.buffer, 4, 26), 6)
    c.setUint32(42, at, true)
    out.push(new Uint8Array(head.buffer), name, f.bytes)
    dir.push(new Uint8Array(c.buffer), name)
    at += 30 + name.length + f.bytes.length
  }
  const size = dir.reduce((a, b) => a + b.length, 0)
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true)
  end.setUint16(8, files.length, true)
  end.setUint16(10, files.length, true)
  end.setUint32(12, size, true)
  end.setUint32(16, at, true)
  const all = [...out, ...dir, new Uint8Array(end.buffer)]
  const zip = new Uint8Array(at + size + 22)
  let p = 0
  for (const b of all) {
    zip.set(b, p)
    p += b.length
  }
  return zip
}
// unpacks one entry, and stops as soon as it grows past `room` (a zip may claim any size)
async function inflate(bytes, room) {
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
  const parts = []
  let n = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    n += value.length
    if (n > room) {
      reader.cancel().catch(() => {})
      throw new Error('The files in this zip are too large.')
    }
    parts.push(value)
  }
  const out = new Uint8Array(n)
  let p = 0
  for (const x of parts) {
    out.set(x, p)
    p += x.length
  }
  return out
}
export const isZip = (b) => b.length > 3 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 3 && b[3] === 4
const WANTED = /\.(?:tex|ltx|sty|cls|png|jpe?g)$/i
// a zip -> [{ name, bytes }] of the files an import uses; the others only by name (bytes: null)
export async function readZip(zip) {
  const v = new DataView(zip.buffer, zip.byteOffset, zip.byteLength)
  const bad = () => new Error('This zip file could not be read.')
  let e = zip.length - 22
  while (e >= 0 && e > zip.length - 66000 && v.getUint32(e, true) !== 0x06054b50) e--
  if (e < 0 || v.getUint32(e, true) !== 0x06054b50) throw bad()
  const count = v.getUint16(e + 10, true)
  if (count > MAX_ENTRIES) throw new Error('There are too many files in this zip.')
  let at = v.getUint32(e + 16, true)
  const dec = new TextDecoder()
  const files = []
  let room = MAX_UNPACKED
  try {
    for (let i = 0; i < count; i++) {
      if (v.getUint32(at, true) !== 0x02014b50) throw bad()
      const flags = v.getUint16(at + 8, true)
      const method = v.getUint16(at + 10, true)
      const packed = v.getUint32(at + 20, true)
      const nameLen = v.getUint16(at + 28, true)
      const local = v.getUint32(at + 42, true)
      const name = dec.decode(zip.subarray(at + 46, at + 46 + nameLen)).replace(/^\.\//, '')
      at += 46 + nameLen + v.getUint16(at + 30, true) + v.getUint16(at + 32, true)
      if (name.endsWith('/') || /(?:^|\/)(?:__MACOSX\/|\.)/.test(name)) continue
      if (!WANTED.test(name)) {
        files.push({ name, bytes: null })
        continue
      }
      if (flags & 1 || (method !== 0 && method !== 8)) throw bad()
      const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true)
      const raw = zip.subarray(start, start + packed)
      if (raw.length !== packed) throw bad()
      const bytes = method === 8 ? await inflate(raw, room) : raw
      if ((room -= bytes.length) < 0) throw new Error('The files in this zip are too large.')
      files.push({ name, bytes })
    }
  } catch (err) {
    throw err instanceof RangeError || err instanceof TypeError ? bad() : err
  }
  return files
}

// ---------------------------------------------------------------- the project: one LaTeX text
export function textOf(bytes) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes) // an old latin1 file
  }
}
const VERB = String.raw`\\begin\{(verbatim\*?|lstlisting|minted)\}[\s\S]*?\\end\{\1\}|\\verb\*?([^A-Za-z\s*])[^\n]*?\2`
// comments out; what stands in verbatim stays
export const stripComments = (tex) =>
  String(tex)
    .replace(/\r\n?/g, '\n')
    .replace(new RegExp(`${VERB}|\\\\[\\s\\S]|(^[ \\t]*)?%[^\\n]*(?:\\n[ \\t]*|$)`, 'gm'), (m) => (m[0] === '\\' ? m : ''))

const clean = (p) => p.replace(/^\.\//, '').replace(/\/+/g, '/').trim()
function finder(files) {
  const byName = new Map(files.map((f) => [f.name.toLowerCase(), f]))
  return (dir, name, exts) => {
    const n = clean(name).toLowerCase()
    for (const d of ['', dir.toLowerCase()]) for (const x of ['', ...exts]) {
      const f = byName.get(clean(d + n + x))
      if (f) return f
    }
    return null
  }
}
// the file a project starts from: the one with \documentclass and a document in it, main.tex before the others,
// the nearest to the top
export function mainOf(files) {
  const tex = files.filter((f) => f.bytes && /\.(?:tex|ltx)$/i.test(f.name)).map((f) => ({ f, s: stripComments(textOf(f.bytes)) }))
  const rank = ({ f, s }) => (/\\documentclass/.test(s) ? 0 : 4) + (/\\begin\s*\{document\}/.test(s) ? 0 : 2) + (/(?:^|\/)main\.tex$/i.test(f.name) ? 0 : 1)
  tex.sort((a, b) => rank(a) - rank(b) || a.f.name.split('/').length - b.f.name.split('/').length || a.f.name.localeCompare(b.f.name))
  return tex[0]?.f || null
}
// files -> { tex, find(name) for pictures, missing: [names of \input files that are not there] }
export function projectOf(files) {
  const main = mainOf(files)
  if (!main) throw new Error('There is no .tex file in it.')
  const find = finder(files)
  const dir = main.name.includes('/') ? main.name.slice(0, main.name.lastIndexOf('/') + 1) : ''
  const missing = []
  let size = 0
  const read = (f, depth) => {
    const s = stripComments(textOf(f.bytes))
    if ((size += s.length) > MAX_TEX) throw new Error('This project is too long for one document.')
    return s.replace(/\\(?:input|include|subfile)\s*(?:\{([^{}]*)\}|[ \t]+([^\s\\{}]+))/g, (m, a, b) => {
      const name = (a ?? b).trim()
      const g = find(dir, name, ['.tex', '.ltx'])
      if (!g?.bytes || depth > 8 || !/\.(?:tex|ltx)$/i.test(g.name)) {
        missing.push(name)
        return ''
      }
      return `\n${read(g, depth + 1).replace(/^[\s\S]*?\\begin\s*\{document\}|\\end\s*\{document\}[\s\S]*$/g, '')}\n`
    })
  }
  const tex = read(main, 0)
  const paths = ['', ...[...tex.matchAll(/\\graphicspath\s*\{((?:\s*\{[^{}]*\})+)\s*\}/g)].flatMap((m) => [...m[1].matchAll(/\{([^{}]*)\}/g)].map((x) => x[1]))]
  return {
    tex, missing,
    picture(name) {
      for (const p of paths) {
        const f = find(dir, (p && !p.endsWith('/') ? p + '/' : p) + name, ['.png', '.jpg', '.jpeg', '.pdf', '.eps', '.svg'])
        if (f) return f
      }
      return null
    },
  }
}

// ---------------------------------------------------------------- reading LaTeX
const isLetter = (c) => c !== undefined && /[A-Za-z@]/.test(c)
const skipWs = (s, i) => {
  while (i < s.length && /\s/.test(s[i])) i++
  return i
}
// the {...} (or [...]) that starts at i -> [inside, index after it]; null when none does
function group(s, i, open = '{') {
  const j = skipWs(s, i)
  if (s[j] !== open) return null
  const close = open === '{' ? '}' : ']'
  let depth = 0
  for (let k = j; k < s.length; k++) {
    if (s[k] === '\\') k++
    else if (open === '[' && s[k] === ']' && depth === 1) return [s.slice(j + 1, k), k + 1]
    else if (s[k] === '{' || s[k] === open) depth++
    else if (s[k] === '}' || s[k] === close) {
      if (--depth === 0) return [s.slice(j + 1, k), k + 1]
      if (depth < 0) return null
    }
  }
  return null
}
// one argument: a group, a command or one character
function arg(s, i) {
  const g = group(s, i)
  if (g) return g
  const j = skipWs(s, i)
  if (j >= s.length || s[j] === '}') return ['', i]
  if (s[j] !== '\\') return [s[j], j + 1]
  let k = j + 2
  if (isLetter(s[j + 1])) while (isLetter(s[k])) k++
  return [s.slice(j, k), k]
}
const nameAt = (s, i) => {
  let k = i + 1
  if (!isLetter(s[k])) return s[k] ?? ''
  while (isLetter(s[k])) k++
  return s.slice(i + 1, k)
}
// the end of \begin{env} … whose inside starts at i -> [inside, index after \end{env}]
function envEnd(s, env, i) {
  const re = new RegExp(`\\\\(begin|end)\\s*\\{${env.replace(/[*]/g, '\\*')}\\}`, 'g')
  re.lastIndex = i
  let depth = 1
  for (let m; (m = re.exec(s)); ) {
    depth += m[1] === 'begin' ? 1 : -1
    if (!depth) return [s.slice(i, m.index), re.lastIndex]
  }
  return [s.slice(i), s.length]
}

// ---------------------------------------------------------------- the author's own commands
// \newcommand, \def, \DeclareMathOperator: taken out of the text and written out where they are used
export function expandMacros(tex) {
  const macros = new Map()
  const theorems = new Map()
  let s = ''
  for (let i = 0; i < tex.length; ) {
    if (tex[i] !== '\\') {
      s += tex[i++]
      continue
    }
    const name = nameAt(tex, i)
    let at = i + 1 + name.length
    if (/^(?:re)?newcommand$|^providecommand$|^DeclareRobustCommand$/.test(name)) {
      if (tex[at] === '*') at++
      const n = arg(tex, at)
      const cmd = n[0].trim().replace(/^\\/, '')
      let j = n[1]
      const count = group(tex, j, '[')
      if (count) j = count[1]
      const opt = count && group(tex, j, '[')
      if (opt) j = opt[1]
      const body = arg(tex, j)
      if (cmd && !(name === 'providecommand' && macros.has(cmd))) macros.set(cmd, { n: Number(count?.[0]) || 0, opt: opt ? opt[0] : null, body: body[0] })
      i = body[1]
      continue
    }
    if (name === 'DeclareMathOperator') {
      const star = tex[at] === '*'
      const n = arg(tex, star ? at + 1 : at)
      const body = arg(tex, n[1])
      macros.set(n[0].trim().replace(/^\\/, ''), { n: 0, opt: null, body: `\\operatorname${star ? '*' : ''}{${body[0]}}` })
      i = body[1]
      continue
    }
    if (name === 'def') {
      const m = /^\s*\\([A-Za-z@]+)((?:#\d)*)\s*(?=\{)/.exec(tex.slice(at, at + 200))
      const body = m && group(tex, at + m[0].length)
      if (body) {
        macros.set(m[1], { n: m[2].length / 2, opt: null, body: body[0] })
        i = body[1]
        continue
      }
    }
    if (name === 'newtheorem') {
      if (tex[at] === '*') at++
      const env = arg(tex, at)
      const like = group(tex, env[1], '[')
      const title = arg(tex, like ? like[1] : env[1])
      const within = group(tex, title[1], '[')
      theorems.set(env[0].trim(), title[0])
      i = within ? within[1] : title[1]
      continue
    }
    s += tex.slice(i, at)
    if (!name) at++
    i = at
  }
  for (const k of [...macros.keys()]) if (/^dq/.test(k)) macros.delete(k) // Desq's own commands are read as what they are
  if (!macros.size) return { tex: s, theorems }
  const run = (src, depth) => {
    let out = ''
    for (let i = 0; i < src.length; ) {
      if (src[i] !== '\\') {
        out += src[i++]
        continue
      }
      const name = nameAt(src, i)
      let j = i + 1 + Math.max(1, name.length)
      const m = macros.get(name)
      if (!m || depth > 12) {
        out += src.slice(i, j)
        i = j
        continue
      }
      const args = []
      if (m.opt !== null) {
        const o = group(src, j, '[')
        args.push(o ? o[0] : m.opt)
        if (o) j = o[1]
      }
      while (args.length < m.n) {
        const a = arg(src, j)
        args.push(a[0])
        j = a[1]
      }
      let body = m.body.replace(/#(\d)/g, (_, d) => args[d - 1] ?? '')
      body = run(body, depth + 1)
      // "\R x" stays two things: a body that ends in a command keeps a letter after it apart
      if (/\\[A-Za-z]+$/.test(body) && isLetter(src[j])) body += ' '
      if (out.length + body.length > MAX_TEX) throw new Error('This project is too long for one document.')
      out += body
      i = j
    }
    return out
  }
  return { tex: run(s, 0), theorems }
}

// ---------------------------------------------------------------- text
const ACCENTS = { '"': '\u0308', "'": '\u0301', '`': '\u0300', '^': '\u0302', '~': '\u0303', '=': '\u0304', '.': '\u0307', c: '\u0327', v: '\u030c', u: '\u0306', H: '\u030b', k: '\u0328', r: '\u030a' }
const SYMBOLS = {
  ss: 'ß', o: 'ø', O: 'Ø', aa: 'å', AA: 'Å', ae: 'æ', AE: 'Æ', oe: 'œ', OE: 'Œ', l: 'ł', L: 'Ł', i: 'i', j: 'j', S: '§', P: '¶', copyright: '©', pounds: '£', euro: '€', EUR: '€',
  ldots: '…', dots: '…', textellipsis: '…', textdegree: '°', degree: '°', textbackslash: '\\', textasciitilde: '~', textasciicircum: '^', textbar: '|', textless: '<', textgreater: '>',
  textendash: '–', textemdash: '—', textbullet: '•', textmu: 'µ', textquoteright: '’', textquoteleft: '‘', textquotedblleft: '“', textquotedblright: '”', LaTeX: 'LaTeX', TeX: 'TeX', LaTeXe: 'LaTeX2e',
  '%': '%', '&': '&', '#': '#', _: '_', $: '$', '{': '{', '}': '}', ' ': ' ', '\n': ' ', ',': ' ', ';': ' ', ':': ' ', '!': '', '/': '', '-': '', '@': '', quad: ' ', qquad: ' ', enspace: ' ', thinspace: ' ', space: ' ', slash: '/',
}
// commands that set how the page looks: how many arguments go with them
const SILENT = {
  vspace: 1, hspace: 1, label: 1, setlength: 2, addtolength: 2, pagestyle: 1, thispagestyle: 1, setcounter: 2, addtocounter: 2, addcontentsline: 3, bibliographystyle: 1, usepackage: 1, color: 1, pagenumbering: 1, geometry: 1,
  hypersetup: 1, graphicspath: 1, linespread: 1, selectlanguage: 1, fontsize: 2, phantomsection: 0, markboth: 2, markright: 1, index: 1, nocite: 1, captionsetup: 1, theoremstyle: 1, numberwithin: 2, allowdisplaybreaks: 0, sisetup: 1, documentclass: 1,
  date: 1, author: 1, title: 1, affil: 1, thanks: 1, hyphenation: 1, enlargethispage: 1, vskip: 0, hskip: 0, rule: 2, stepcounter: 1, refstepcounter: 1, dqfinnish: 0, renewenvironment: 3, newenvironment: 3, newlength: 1, newcounter: 1, usetikzlibrary: 1, lstset: 1, urlstyle: 1, raisebox: 1,
}
const QUIET = new Set('noindent indent centering raggedright raggedleft tableofcontents listoffigures listoftables newpage clearpage cleardoublepage pagebreak nopagebreak linebreak nolinebreak smallskip medskip bigskip vfill hfill hrulefill dotfill maketitle appendix frontmatter mainmatter backmatter tiny scriptsize footnotesize small normalsize large Large LARGE huge Huge bfseries itshape scshape ttfamily sffamily rmfamily mdseries upshape slshape normalfont bf it tt sc rm sf em boldmath unboldmath protect relax null strut sloppy fussy onehalfspacing doublespacing singlespacing flushbottom raggedbottom hline toprule midrule bottomrule leavevmode ignorespaces unskip makeatletter makeatother par- twocolumn onecolumn justifying break allowbreak nobreak'.split(' '))
const DRAWINGS = /^(?:tikzpicture|pgfpicture|picture|axis|circuitikz|pspicture|asy|forest|tikzcd|algorithm|algorithmic|algorithm2e)\*?$/
const MATH_ENV = /^(?:equation|displaymath|math|align|alignat|flalign|gather|multline|eqnarray|dmath)\*?$/

// siunitx: \SI{9.81}{\metre\per\second\squared} -> 9.81\,\mathrm{m/s^{2}}
const UNITS = {
  metre: 'm', meter: 'm', second: 's', gram: 'g', kilogram: 'kg', ampere: 'A', kelvin: 'K', mole: 'mol', candela: 'cd', newton: 'N', joule: 'J', watt: 'W', volt: 'V', ohm: '\\Omega', hertz: 'Hz', pascal: 'Pa', coulomb: 'C', farad: 'F', tesla: 'T', weber: 'Wb', henry: 'H', becquerel: 'Bq', gray: 'Gy', sievert: 'Sv', lumen: 'lm', lux: 'lx', radian: 'rad', steradian: 'sr',
  litre: 'L', liter: 'L', minute: 'min', hour: 'h', day: 'd', electronvolt: 'eV', bar: 'bar', tonne: 't', percent: '\\%', degree: '^{\\circ}', celsius: '^{\\circ}C', degreeCelsius: '^{\\circ}C', angstrom: '\\text{Å}',
  kilo: 'k', mega: 'M', giga: 'G', tera: 'T', milli: 'm', micro: '\\mu ', nano: 'n', pico: 'p', femto: 'f', centi: 'c', deci: 'd', hecto: 'h',
  km: 'km', cm: 'cm', mm: 'mm', um: '\\mu m', nm: 'nm', m: 'm', s: 's', ms: 'ms', kg: 'kg', g: 'g', N: 'N', J: 'J', kJ: 'kJ', W: 'W', kW: 'kW', V: 'V', A: 'A', mA: 'mA', Hz: 'Hz', kHz: 'kHz', MHz: 'MHz', Pa: 'Pa', kPa: 'kPa', K: 'K', mol: 'mol', eV: 'eV', keV: 'keV', MeV: 'MeV', T: 'T', C: 'C', F: 'F', L: 'L',
}
const PREFIX = new Set(['kilo', 'mega', 'giga', 'tera', 'milli', 'micro', 'nano', 'pico', 'femto', 'centi', 'deci', 'hecto'])
export function unitTex(u) {
  const units = [] // { v, down }: the ones after \per stand under the line
  let down = false
  let prefix = ''
  let power = ''
  const add = (v) => {
    units.push({ v: prefix + v + power, down })
    prefix = power = ''
    down = false
  }
  const raise = (n) => units.length && (units[units.length - 1].v += `^{${n}}`)
  for (const [, c, a, plain] of u.matchAll(/\\([A-Za-z]+)(?:\s*\{([^{}]*)\})?|([^\\\s~]+)/g)) {
    if (plain) for (const x of plain.split('.').filter(Boolean)) add(x.replace(/\^(-?\w+)/g, '^{$1}'))
    else if (c === 'per') down = true
    else if (c === 'squared') raise(2)
    else if (c === 'cubed') raise(3)
    else if (c === 'tothe') raise(a || '')
    else if (c === 'square') power = '^{2}'
    else if (c === 'cubic') power = '^{3}'
    else if (PREFIX.has(c)) prefix = UNITS[c]
    else add(UNITS[c] ?? c)
  }
  const over = units.filter((x) => !x.down).map((x) => x.v).join('\\,')
  const under = units.filter((x) => x.down).map((x) => x.v)
  return `\\mathrm{${over || (under.length ? '1' : '')}${under.length ? '/' + (under.length > 1 ? `(${under.join('\\,')})` : under[0]) : ''}}`
}
const numTex = (n) => n.trim().replace(/\s*(?:\+-|\\pm)\s*/g, '\\pm ').replace(/\s*[eE]([+-]?\d+)$/, (_, e) => `\\cdot 10^{${e.replace(/^\+/, '')}}`)
const range = (a, b) => `${numTex(a)}\\text{–}${numTex(b)}`
// \SI and its family at i (the index of the backslash) -> [LaTeX, index after it] or null
function siunitx(s, i, name) {
  const use = { SI: 'nu', qty: 'nu', num: 'n', si: 'u', unit: 'u', ang: 'a', SIrange: 'nnu', qtyrange: 'nnu', numrange: 'nn' }[name]
  if (!use) return null
  let j = i + 1 + name.length
  const o = group(s, j, '[')
  if (o) j = o[1]
  const got = []
  for (const _ of use) {
    const g = group(s, j)
    if (!g) return null
    got.push(g[0])
    j = g[1]
  }
  const joined = (n, u) => `${n}${/^\\(?:degree|percent)?$/.test(u.trim()) || u.trim() === '\\degree' ? '' : '\\,'}${unitTex(u)}`
  const tex = use === 'n' ? numTex(got[0]) : use === 'u' ? unitTex(got[0]) : use === 'a' ? `${numTex(got[0])}^{\\circ}` : use === 'nu' ? joined(numTex(got[0]), got[1]) : use === 'nn' ? range(got[0], got[1]) : joined(range(got[0], got[1]), got[2])
  return [tex, j]
}

// ---------------------------------------------------------------- formulas
// what MathJax does not need or know, put in its own words
function mathTex(src) {
  let s = ''
  for (let i = 0; i < src.length; ) {
    if (src[i] !== '\\') {
      s += src[i++]
      continue
    }
    const name = nameAt(src, i)
    const si = siunitx(src, i, name)
    if (si) {
      s += si[0]
      i = si[1]
      continue
    }
    i += 1 + Math.max(1, name.length)
    if (name === 'label') i = arg(src, i)[1]
    else if (name === 'nonumber' || name === 'notag' || name === 'displaystyle' && !s.trim()) continue
    else if (name === 'ensuremath') {
      const a = arg(src, i)
      s += mathTex(a[0])
      i = a[1]
    } else if (name === 'tag') {
      const a = arg(src, src[i] === '*' ? i + 1 : i)
      s += `\\qquad \\text{(${a[0]})}`
      i = a[1]
    } else s += name === 'bm' ? '\\boldsymbol' : name === 'mathds' ? '\\mathbb' : name === 'coloneqq' ? ':=' : '\\' + name
  }
  return s.replace(/\\(begin|end)\{split\}/g, '\\$1{aligned}').replace(/\s+/g, ' ').trim()
}
// the rows of an environment, at its own \\ only (those of a matrix inside it stay)
export function rowsOf(s, sep = '\\\\') {
  const out = ['']
  let depth = 0
  for (let i = 0; i < s.length; ) {
    if (s[i] === '\\') {
      const name = nameAt(s, i)
      if (sep === '\\\\' && name === '\\' && !depth) {
        i += 2
        if (s[i] === '*') i++
        const o = /^[ \t]*\[\s*-?[\d.]+\s*[a-z]{2}\s*\]/.exec(s.slice(i, i + 40))
        if (o) i += o[0].length
        out.push('')
        continue
      }
      if (name === 'begin') depth++
      if (name === 'end') depth--
      const n = 1 + Math.max(1, name.length)
      out[out.length - 1] += s.slice(i, i + n)
      i += n
      continue
    }
    if (s[i] === '{') depth++
    if (s[i] === '}') depth--
    if (s[i] === sep && !depth) out.push('')
    else out[out.length - 1] += s[i]
    i++
  }
  return out
}
const MAX_FORMULA = 3200 // characters: a longer one (its address is about three times that) goes in pieces

// ---------------------------------------------------------------- LaTeX -> a document
const escHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const REF = (key) => `\ue000${key}\ue001`
// tex: one LaTeX text. picture(name) -> { src } | { why } | null; formulaSrc(latex) -> the address of its image.
// Returns { title, html, stats: { sections, formulas, pictures }, left: [what did not come along] }
export function texToDoc(source, { picture = () => null, formulaSrc = (l) => `/math.svg?latex=${encodeURIComponent(l)}` } = {}) {
  const { tex, theorems } = expandMacros(stripComments(source))
  const stats = { sections: 0, formulas: 0, pictures: 0 }
  const left = new Map() // what -> how many
  const lose = (what) => left.set(what, (left.get(what) || 0) + 1)
  const b = /\\begin\s*\{document\}/.exec(tex)
  const front = b ? tex.slice(0, b.index) : ''
  const body = b ? envEnd(tex, 'document', b.index + b[0].length)[0] : tex
  const labels = new Map()
  const count = { equation: 0, figure: 0, table: 0, section: [0, 0, 0] }

  const lines = [] // { run, html }
  let cur = { run: '', html: '' }
  let center = 0
  let lastLabel = '' // what a \label right here would name
  const flush = () => {
    const html = cur.html.replace(/ +/g, ' ').trim()
    if (html) lines.push({ run: cur.run || (center ? MARK : ''), html })
    cur = { run: '', html: '' }
  }
  const alone = (html, run = '') => {
    flush()
    if (html.trim()) lines.push({ run, html: html.trim() })
  }
  const formula = (latex) => {
    const l = latex.replace(/\s+/g, ' ').trim()
    if (!l) return ''
    stats.formulas++
    return `<img src="${escHtml(formulaSrc(l))}" alt="${escHtml(l)}">`
  }
  const display = (latex) => alone(formula(latex), MARK)
  // a piece of text on its own (a caption, a heading, an item): its lines joined
  const inline = (s) => {
    const keep = [lines.splice(0), cur, center]
    cur = { run: '', html: '' }
    center = 0
    walk(s)
    flush()
    const html = lines.map((l) => l.html).join(' ')
    lines.splice(0, lines.length, ...keep[0])
    ;[, cur, center] = keep
    return html
  }

  function mathEnv(env, inner) {
    const name = env.replace('*', '')
    let s = inner
    if (name === 'alignat') s = s.slice(group(s, 0)?.[1] ?? 0)
    if (name === 'math') return void (cur.html += formula(mathTex(s)))
    const labelled = (row) => {
      const m = /\\label\s*\{([^{}]*)\}/.exec(row)
      const starred = env.endsWith('*') || name === 'displaymath' || /\\(?:nonumber|notag|tag)(?![A-Za-z])/.test(row)
      if (!starred) count.equation++
      if (!m) return mathTex(row)
      const tag = /\\tag\*?\s*\{([^{}]*)\}/.exec(row)?.[1]
      labels.set(m[1], tag || String(count.equation))
      return mathTex(row) + (tag || starred ? '' : ` \\qquad (${count.equation})`)
    }
    if (name === 'equation' || name === 'displaymath' || name === 'dmath') return display(labelled(s))
    // words between the rows stand on a line of their own
    const pieces = []
    let from = 0
    for (const m of s.matchAll(/\\(?:short)?intertext(?=\s*\{)/g)) {
      const g = group(s, m.index + m[0].length)
      if (!g) continue
      pieces.push({ rows: s.slice(from, m.index) }, { text: g[0] })
      from = g[1]
    }
    pieces.push({ rows: s.slice(from) })
    const wrap = name === 'gather' || name === 'multline' ? 'gathered' : 'aligned'
    for (const p of pieces) {
      if (p.text !== undefined) {
        alone(inline(p.text))
        continue
      }
      const rows = rowsOf(p.rows).filter((r) => r.trim()).map((r) => labelled(name === 'eqnarray' ? r.replace(/&\s*(\\?[^&\\\s]+|[^&]*?)\s*&/, '&$1 ') : r))
      let some = []
      const out = () => {
        if (some.length) display(some.length === 1 && !/(?<!\\)&/.test(some[0]) ? some[0] : `\\begin{${wrap}} ${some.join(' \\\\ ')} \\end{${wrap}}`)
        some = []
      }
      for (const r of rows) {
        if (some.length && some.join('').length + r.length > MAX_FORMULA) out()
        some.push(r)
      }
      out()
    }
  }

  // a table is one formula: an array with its words in \text{}
  function table(inner, columns) {
    const cols = []
    for (let i = 0; i < columns.length; ) {
      const c = columns[i]
      if (c === '|') cols.push('|')
      else if (/[lcrSXLCR]/.test(c)) cols.push(/[lcr]/.test(c) ? c : 'c')
      else if (/[pmb]/.test(c)) cols.push('l')
      if (/[pmb@!><]/.test(c)) i = group(columns, i + 1)?.[1] ?? i + 1
      else if (c === '*') {
        const n = group(columns, i + 1)
        const what = n && group(columns, n[1])
        if (what) {
          columns = columns.slice(0, i) + what[0].repeat(Math.min(30, Number(n[0]) || 1)) + columns.slice(what[1])
          continue
        }
        i++
      } else i++
    }
    const cell = (raw) => {
      const multi = /^\s*\\multicolumn\s*(?=\{)/.exec(raw)
      if (multi) {
        const n = group(raw, multi[0].length)
        const c = n && group(raw, n[1])
        const t = c && arg(raw, c[1])
        if (t) return `\\multicolumn{${n[0]}}{${(c[0].match(/[lcr|]/g) || ['c']).join('')}}{${cell(t[0])}}`
      }
      // the words and formulas of the cell, as walk() reads them
      const before = stats.formulas
      const html = inline(raw)
      stats.formulas = before
      return html
        .split(/(<img [^>]*>)/)
        .map((x) => {
          const alt = /^<img /.test(x) ? / alt="([^"]*)"/.exec(x)?.[1] : null
          const plain = (alt ?? x).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&')
          if (alt != null) return plain
          return plain.trim() ? `\\text{${plain.replace(/[\\{}$&#%_^~]/g, (c) => (c === '\\' ? '\\backslash ' : c === '^' || c === '~' ? ' ' : '\\' + c))}}` : ''
        })
        .join('')
    }
    let hlines = ''
    const rows = []
    for (const raw of rowsOf(inner)) {
      let r = raw.replace(/\\(?:toprule|midrule|bottomrule|hline)(?![A-Za-z])(?:\s*\[[^\]]*\])?/g, () => ((hlines += '\\hline '), ''))
      r = r.replace(/\\(?:cmidrule|cline)\s*(?:\([^)]*\))?\s*\{[^{}]*\}/g, '').replace(/\\(?:addlinespace|endhead|endfirsthead|endfoot|endlastfoot)(?![A-Za-z])(?:\s*\[[^\]]*\])?/g, '')
      if (!r.trim()) continue
      rows.push(hlines + rowsOf(r, '&').map(cell).join(' & '))
      hlines = ''
    }
    // a long table goes in pieces, each an array of the same columns
    let some = []
    const out = (end = '') => {
      if (some.length) display(`\\begin{array}{${cols.join('') || 'l'}} ${some.join(' \\\\ ')}${end} \\end{array}`)
      some = []
    }
    for (const r of rows) {
      if (some.length && some.join('').length + r.length > MAX_FORMULA) out()
      some.push(r)
    }
    out(hlines ? ` \\\\ ${hlines.trim()}` : '')
  }

  function graphic(name) {
    const p = picture(name.trim())
    if (p?.src) {
      stats.pictures++
      alone(`<img src="${escHtml(p.src)}" alt="">`, center ? MARK : '')
    } else {
      lose(p?.why || 'pictures that are not in the file')
      alone(escHtml(`[Picture: ${name.trim()}]`), MARK)
    }
  }

  const listStack = []
  function environment(env, s, i) {
    // the arguments of \begin{env}, then its inside
    const opt = () => {
      const g = group(s, i, '[')
      if (g) i = g[1]
      return g?.[0] ?? null
    }
    if (MATH_ENV.test(env)) {
      const [inner, end] = envEnd(s, env, i)
      mathEnv(env, inner)
      return end
    }
    if (/^(?:verbatim|lstlisting|minted)\*?$/.test(env)) {
      const [inner, end] = envEnd(s, env, i)
      const text = env === 'verbatim' || env === 'verbatim*' ? inner : inner.replace(/^\s*(?:\[[^\]]*\])?\s*(?:\{[^{}]*\})?/, '')
      flush()
      for (const l of text.split('\n')) if (l.trim()) lines.push({ run: '', html: escHtml(l.replace(/\s+$/, '')).replace(/^ +/, (x) => '\u00a0'.repeat(x.length)) })
      return end
    }
    if (DRAWINGS.test(env)) {
      const end = envEnd(s, env, i)[1]
      const what = /^algorithm/.test(env) ? 'algorithms' : 'drawings made in LaTeX (TikZ)'
      lose(what)
      alone(what === 'algorithms' ? '[Algorithm]' : '[Drawing]', MARK)
      return end
    }
    if (/^(?:tabular[xy]?|longtable|tabulary|array)\*?$/.test(env)) {
      if (/^(?:tabular\*|tabularx|tabulary)/.test(env)) i = arg(s, i)[1]
      opt()
      const cols = arg(s, i)
      const [inner, end] = envEnd(s, env, cols[1])
      table(inner, cols[0])
      return end
    }
    if (/^(?:itemize|enumerate|description|compactitem|compactenum)$/.test(env)) {
      opt()
      const [inner, end] = envEnd(s, env, i)
      flush()
      listStack.push({ kind: /enum/.test(env) ? 'n' : env === 'description' ? 'd' : 'i', n: 0 })
      walk(inner)
      flush()
      listStack.pop()
      return end
    }
    if (/^(?:figure|table|wrapfigure|subfigure|minipage|SCfigure)\*?$/.test(env)) {
      opt()
      if (/^(?:wrapfigure|subfigure|minipage)/.test(env)) {
        if (env.startsWith('wrapfigure')) i = arg(s, i)[1]
        i = arg(s, i)[1]
      }
      const [inner, end] = envEnd(s, env, i)
      const was = floatKind
      if (/^(?:figure|wrapfigure|SCfigure)/.test(env)) floatKind = 'figure'
      if (env.startsWith('table')) floatKind = 'table'
      flush()
      center++
      walk(inner)
      flush()
      center--
      floatKind = was
      return end
    }
    if (env === 'center' || env === 'flushleft' || env === 'flushright') {
      const [inner, end] = envEnd(s, env, i)
      flush()
      if (env === 'center') center++
      walk(inner)
      flush()
      if (env === 'center') center--
      return end
    }
    if (env === 'thebibliography') {
      const [inner, end] = envEnd(s, env, arg(s, i)[1])
      heading('References')
      let n = 0
      for (const x of inner.split(/\\bibitem\s*/).slice(1)) {
        const o = group(x, 0, '[')
        const key = arg(x, o ? o[1] : 0)
        labels.set('cite:' + key[0].trim(), String(++n))
        alone(`[${n}] ${inline(x.slice(key[1]))}`)
      }
      return end
    }
    if (env === 'abstract') {
      const [inner, end] = envEnd(s, env, i)
      heading('Abstract')
      walk(inner)
      flush()
      return end
    }
    const named = theorems.get(env) ?? (env === 'proof' ? 'Proof' : null)
    if (named != null) {
      const o = opt()
      const [inner, end] = envEnd(s, env, i)
      flush()
      const name = inline(named)
      cur.html = env === 'proof' && o ? `${inline(o)}. ` : `${name}${o ? ` (${inline(o)})` : ''}. `
      walk(inner)
      if (env === 'proof' && !/∎|\\qed/.test(inner)) cur.html += ' ∎'
      flush()
      return end
    }
    // any other environment: its inside, read as it stands
    opt()
    const [inner, end] = envEnd(s, env, i)
    flush()
    walk(inner)
    flush()
    return end
  }
  let floatKind = 'figure'
  function heading(html) {
    flush()
    const words = html.trim()
    if (!words) return
    stats.sections++
    lines.push({ run: HEAD, html: words })
  }

  function command(name, s, i) {
    // i: just after the command's name. Returns where to go on.
    const star = s[i] === '*'
    const after = star ? i + 1 : i
    if (name === 'begin') {
      const g = group(s, i)
      return g ? environment(g[0].trim(), s, g[1]) : i
    }
    if (name === 'end') return group(s, i)?.[1] ?? i
    if (name === '(' || name === '[') {
      const close = name === '(' ? '\\)' : '\\]'
      let j = i
      while (j < s.length && !s.startsWith(close, j)) j += s[j] === '\\' ? 2 : 1
      const inner = mathTex(s.slice(i, j))
      if (name === '(') cur.html += formula(inner)
      else display(inner)
      return Math.min(s.length, j + 2)
    }
    if (name === '\\' || name === 'newline' || name === 'par' || name === 'tabularnewline') {
      flush()
      const o = name === '\\' ? group(s, after, '[') : null
      return o && /^\s*-?[\d.]+\s*[a-z]+\s*$/.test(o[0]) ? o[1] : after
    }
    if (/^(?:part|chapter|section|subsection|subsubsection|dqsection)$/.test(name)) {
      const o = group(s, after, '[')
      const a = arg(s, o ? o[1] : after)
      const level = { section: 0, subsection: 1, subsubsection: 2 }[name]
      if (level !== undefined && !star) {
        count.section[level]++
        count.section.fill(0, level + 1)
        lastLabel = count.section.slice(0, level + 1).join('.')
      }
      heading(inline(a[0]))
      return a[1]
    }
    if (name === 'paragraph' || name === 'subparagraph') {
      const a = arg(s, after)
      flush()
      cur.html = inline(a[0]).replace(/[^.:!?]$/, '$&.') + ' '
      return a[1]
    }
    if (name === 'item') {
      flush()
      const o = group(s, i, '[')
      const list = listStack.at(-1) || { kind: 'i', n: 0 }
      list.n++
      const lead = o ? `${inline(o[0])}${list.kind === 'd' && !/:\s*$/.test(o[0]) ? ':' : ''}` : list.kind === 'n' ? (listStack.length > 1 ? `${'abcdefghijklmnopqrstuvwxyz'[(list.n - 1) % 26]})` : `${list.n}.`) : '•'
      if (!o && list.kind === 'n') lastLabel = lead.replace(/[.)]$/, '')
      cur.html = lead + ' '
      return o ? o[1] : i
    }
    if (name === 'label') {
      const a = arg(s, i)
      if (!labels.has(a[0])) labels.set(a[0], lastLabel)
      return a[1]
    }
    if (name === 'ref' || name === 'eqref' || name === 'autoref' || name === 'cref' || name === 'Cref' || name === 'pageref') {
      const a = arg(s, after)
      cur.html += a[0].split(',').map((k) => (name === 'eqref' ? `(${REF(k.trim())})` : REF(k.trim()))).join(', ')
      return a[1]
    }
    if (/^(?:[Cc]ite[A-Za-z]*|parencite|textcite|footcite)$/.test(name)) {
      let j = after
      for (let o; (o = group(s, j, '[')); ) j = o[1]
      const a = arg(s, j)
      cur.html += `[${a[0].split(',').map((k) => REF('cite:' + k.trim())).join(', ')}]`
      return a[1]
    }
    if (name === 'bibliography' || name === 'printbibliography' || name === 'addbibresource') {
      if (name !== 'addbibresource') lose('the list of references (.bib)')
      return name === 'printbibliography' ? group(s, i, '[')?.[1] ?? i : arg(s, i)[1]
    }
    if (name === 'caption' || name === 'subcaption' || name === 'captionof') {
      let j = after
      let kind = floatKind
      if (name === 'captionof') {
        const k = arg(s, j)
        kind = k[0].trim() === 'table' ? 'table' : 'figure'
        j = k[1]
      }
      const o = group(s, j, '[')
      const a = arg(s, o ? o[1] : j)
      if (star || name === 'subcaption') alone(inline(a[0]), MARK)
      else {
        lastLabel = String(++count[kind])
        alone(`${kind === 'table' ? 'Table' : 'Figure'} ${lastLabel}. ${inline(a[0])}`, MARK)
      }
      return a[1]
    }
    if (name === 'includegraphics') {
      let j = after
      const o = group(s, j, '[')
      if (o) j = o[1]
      const a = arg(s, j)
      graphic(a[0])
      return a[1]
    }
    if (name === 'footnote' || name === 'footnotetext') {
      const o = group(s, i, '[')
      const a = arg(s, o ? o[1] : i)
      cur.html = cur.html.replace(/ +$/, '') + ` (${inline(a[0])})`
      return a[1]
    }
    if (name === 'href') {
      const u = arg(s, i)
      const t = arg(s, u[1])
      const words = inline(t[0])
      const url = escHtml(u[0].replace(/\\([%#&_~])/g, '$1'))
      cur.html += words === url ? words : `${words} (${url})`
      return t[1]
    }
    if (name === 'url' || name === 'path' || name === 'nolinkurl') {
      const a = arg(s, i)
      cur.html += escHtml(a[0].replace(/\\([%#&_~])/g, '$1'))
      return a[1]
    }
    if (name === 'verb') {
      const d = s[after]
      const end = s.indexOf(d, after + 1)
      cur.html += escHtml(s.slice(after + 1, end < 0 ? s.length : end))
      return end < 0 ? s.length : end + 1
    }
    const si = siunitx(s, i - 1 - name.length, name)
    if (si) {
      cur.html += formula(si[0])
      return si[1]
    }
    if (name === 'ensuremath') {
      const a = arg(s, i)
      cur.html += formula(mathTex(a[0]))
      return a[1]
    }
    if (name === 'textsuperscript' || name === 'textsubscript') {
      const a = arg(s, i)
      cur.html += formula(`{}${name === 'textsuperscript' ? '^' : '_'}{\\text{${a[0]}}}`)
      return a[1]
    }
    if (name === 'textcolor' || name === 'colorbox' || name === 'parbox' || name === 'resizebox' || name === 'scalebox') {
      // the arguments before the text say only how it looks
      let j = i
      for (let o; (o = group(s, j, '[')); ) j = o[1]
      j = arg(s, j)[1]
      if (name === 'resizebox') j = arg(s, j)[1]
      const a = arg(s, j)
      walk(a[0])
      return a[1]
    }
    if (name === 'qed' || name === 'qedsymbol') {
      cur.html += '∎'
      return i
    }
    if (name === 'today') return i
    // Desq's own LaTeX (public/typeset.js), on its way back
    if (name === 'dqtitle') return arg(s, i)[1]
    if (name === 'dqtask') return arg(s, arg(s, i)[1])[1]
    if (name === 'dqpart') {
      const a = arg(s, i)
      heading(`${inline(a[0])})`)
      return arg(s, a[1])[1]
    }
    if (name === 'dqfinal') {
      const a = arg(s, i)
      display(`\\boxed{${mathTex(a[0])}}`)
      return a[1]
    }
    if (name === 'dqpicture') {
      const a = arg(s, i)
      graphic(`pic-${a[0].trim()}`)
      return a[1]
    }
    if (name === 'dqfigure') {
      const a = arg(s, i)
      alone(`[${inline(a[0])}]`, MARK)
      return a[1]
    }
    if (name in SILENT) {
      let j = after
      for (let o; (o = SILENT[name] || name === 'allowdisplaybreaks' ? group(s, j, '[') : null); ) j = o[1]
      for (let k = 0; k < SILENT[name]; k++) j = arg(s, j)[1]
      if (name === 'vskip' || name === 'hskip') j += /^\s*-?[\d.]+\s*[a-z]{2}/.exec(s.slice(j, j + 30))?.[0].length || 0
      return j
    }
    if (name in ACCENTS && (!isLetter(name) || /^[\s{]/.test(s[i] || ''))) {
      const a = arg(s, i)
      const ch = a[0].replace(/^\\([ij])$/, '$1').trim()
      cur.html += ch ? escHtml((ch[0] + ACCENTS[name] + ch.slice(1)).normalize('NFC')) : name === '~' || name === '^' ? name : ''
      return a[1]
    }
    if (Object.hasOwn(SYMBOLS, name)) {
      cur.html += escHtml(SYMBOLS[name])
      // the spaces after a command's name belong to it ("\ss x"), and {} ends it
      return isLetter(name) ? (s.startsWith('{}', i) ? i + 2 : skipLine(s, i)) : i
    }
    if (QUIET.has(name)) return isLetter(name[0]) ? skipLine(s, i) : i
    if (/^(?:text[a-z]{2,4}|emph|underline|uline|mbox|hbox|fbox|makebox|framebox|uppercase|lowercase|MakeUppercase|textnormal|enquote|hl|sout|st)$/.test(name)) {
      let j = i
      for (let o; (o = group(s, j, '[')); ) j = o[1]
      const a = arg(s, j)
      if (name === 'enquote') cur.html += '“'
      walk(a[0])
      if (name === 'enquote') cur.html += '”'
      return a[1]
    }
    // a command Desq does not know: the words in its braces stay
    lose(`\\${name}`)
    return i
  }
  // the spaces after a command, but not an empty line
  const skipLine = (s, i) => {
    const m = /^[ \t]*(?:\n[ \t]*(?!\n))?/.exec(s.slice(i, i + 200))
    return i + (m ? m[0].length : 0)
  }

  function walk(s) {
    for (let i = 0; i < s.length; ) {
      const c = s[i]
      if (c === '\\') {
        const name = nameAt(s, i)
        const next = command(name, s, i + 1 + Math.max(1, name.length))
        i = Math.max(i + 1, next)
      } else if (c === '$') {
        const two = s[i + 1] === '$'
        let j = i + (two ? 2 : 1)
        const from = j
        let depth = 0
        while (j < s.length && (s[j] !== '$' || depth > 0)) {
          if (s[j] === '{') depth++
          if (s[j] === '}') depth--
          j += s[j] === '\\' ? 2 : 1
        }
        const f = mathTex(s.slice(from, j))
        if (two) display(f)
        else cur.html += formula(f)
        i = Math.min(s.length, j + (two ? 2 : 1))
      } else if (c === '\n') {
        const m = /^\n[ \t]*(?:\n\s*)+/.exec(s.slice(i, i + 5000))
        if (m) flush()
        else cur.html += ' '
        i += m ? m[0].length : 1
      } else if (c === '~') {
        cur.html += ' '
        i++
      } else if (c === '{' || c === '}') i++
      else if (c === '-' && s.startsWith('---', i)) {
        cur.html += '—'
        i += 3
      } else if (c === '-' && s[i + 1] === '-') {
        cur.html += '–'
        i += 2
      } else if (c === '`') {
        cur.html += s[i + 1] === '`' ? '“' : '‘'
        i += s[i + 1] === '`' ? 2 : 1
      } else if (c === "'") {
        cur.html += s[i + 1] === "'" ? '”' : '’'
        i += s[i + 1] === "'" ? 2 : 1
      } else if (c === '\t') {
        cur.html += ' '
        i++
      } else {
        // marks of Desq's own kinds of line never come in from a file
        if (!/[\u2060-\u2064\ue000\ue001]/.test(c)) cur.html += escHtml(c)
        i++
      }
    }
  }

  // the title, the author and the date stand before the text
  const named = (cmd) => {
    for (const where of [front, body]) {
      const m = new RegExp(`\\\\${cmd}(?![A-Za-z])`).exec(where)
      if (!m) continue
      const at = m.index + m[0].length
      return arg(where, group(where, at, '[')?.[1] ?? at)[0]
    }
    return ''
  }
  const words = (s) => {
    const was = stats.formulas
    const html = inline(s.replace(/\\(?:thanks|footnote)\s*\{[^{}]*\}/g, ''))
    stats.formulas = was
    return html
  }
  const titleHtml = words(named('title') || named('dqtitle') || named('dqtask'))
  const title = titleHtml
    .replace(/<img [^>]* alt="([^"]*)">/g, '$1')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ').trim().slice(0, 200)
  if (/\\maketitle/.test(body)) {
    const by = [words(named('author').replace(/\s*\\and(?![A-Za-z])\s*/g, ', ')), words(named('date'))].filter(Boolean).join(' · ')
    if (by) alone(by)
  }
  walk(body)
  flush()
  const html = lines
    .map((l) => l.run + l.html)
    .join('<br>')
    .replace(/\ue000([^\ue001]*)\ue001/g, (_, k) => {
      const key = k.replace(/&amp;/g, '&')
      return escHtml(labels.get(key) || key.replace(/^cite:/, ''))
    })
  return { title, html, stats, left: [...left].map(([what, n]) => ({ what, n })) }
}

// ---------------------------------------------------------------- out: the project Overleaf opens
const base64 = (bytes) => {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}
// tex: the whole document; pictures: [{ n, kind: 'png' | 'jpg', bytes }] -> the form's fields. The title is said in
// the preamble too: nothing prints it there, and it names the project.
export function overleafFields(tex, pictures = [], title = '') {
  const name = title.replace(/[\\{}^~]/g, ' ').replace(/[$&#%_]/g, '\\$&').replace(/\s+/g, ' ').trim()
  const main = name ? tex.replace('\\begin{document}', () => `\\title{${name}}\n\\begin{document}`) : tex
  const zip = writeZip([{ name: 'main.tex', bytes: new TextEncoder().encode(main) }, ...pictures.map((p) => ({ name: `pic-${p.n}.${p.kind}`, bytes: p.bytes }))])
  return { snip_uri: `data:application/zip;base64,${base64(zip)}`, engine: 'pdflatex' }
}
