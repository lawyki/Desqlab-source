// What an axis of a graph shows: the quantities of physics with their letters and units, and whether a unit fits a
// letter. It only says what it sees; converting is public/graphunits.js. No DOM.

// a unit as powers of [m, kg, s, A, K, mol]
const D = (m = 0, kg = 0, s = 0, A = 0, K = 0, mol = 0) => [m, kg, s, A, K, mol]
const BASE = {
  m: D(1), g: D(0, 1), s: D(0, 0, 1), sec: D(0, 0, 1), min: D(0, 0, 1), h: D(0, 0, 1), d: D(0, 0, 1), a: D(0, 0, 1), A: D(0, 0, 0, 1), K: D(0, 0, 0, 0, 1), mol: D(0, 0, 0, 0, 0, 1), t: D(0, 1),
  Hz: D(0, 0, -1), Bq: D(0, 0, -1), N: D(1, 1, -2), J: D(2, 1, -2), eV: D(2, 1, -2), cal: D(2, 1, -2), Wh: D(2, 1, -2), W: D(2, 1, -3), Pa: D(-1, 1, -2), bar: D(-1, 1, -2), atm: D(-1, 1, -2), mmHg: D(-1, 1, -2),
  C: D(0, 0, 1, 1), V: D(2, 1, -3, -1), Ω: D(2, 1, -3, -2), S: D(-2, -1, 3, 2), F: D(-2, -1, 4, 2), H: D(2, 1, -2, -2), T: D(0, 1, -2, -1), Wb: D(2, 1, -2, -1), l: D(3), L: D(3), Gy: D(2, 0, -2), Sv: D(2, 0, -2), u: D(0, 1), ly: D(1), AU: D(1), pc: D(1),
  '°C': D(0, 0, 0, 0, 1), '°': D(), rad: D(), '%': D(), dB: D(), 1: D(),
}
const PREFIX = 'pnµmcdhkMGT'
const LONE = new Set(['min', 'h', 'd', 'a', 'sec', '°C', '°', 'rad', '%', 'dB', '1', 'atm', 'mmHg', 'u', 'ly', 'AU'])
const one = (w) => BASE[w] || (w.length > 1 && PREFIX.includes(w[0]) && !LONE.has(w.slice(1)) ? BASE[w.slice(1)] : null)
// "kWh", "Nm", "kgK": one unit, or several written together, the longest first; null when something is left over
function word(w) {
  if (one(w)) return one(w)
  for (let n = w.length - 1; n > 0; n--) {
    const [a, b] = [one(w.slice(0, n)), n < w.length && word(w.slice(n))]
    if (a && b) return a.map((v, i) => v + b[i])
  }
  return null
}
const UP = { '⁰': 0, '¹': 1, '²': 2, '³': 3, '⁴': 4, '⁻': '-' }
const ups = (s) => s.replace(/[⁰¹²³⁴⁻]+/g, (m) => '^' + [...m].map((c) => UP[c]).join(''))
// a unit as it is written on an axis, "m/s²", "J/(kg·K)", "1/s", as its powers; null when it is not one
export function unitOf(text) {
  const s = ups(String(text || '').trim().replace(/μ/g, 'µ').replace(/Ω/g, 'Ω').replace(/ohm/gi, 'Ω'))
  if (!s) return null
  const [top, ...low] = s.split('/')
  const sum = D()
  for (const [part, by] of [[top, 1], ...low.map((p) => [p, -1])]) {
    const words = part.replace(/[()]/g, ' ').split(/[·*⋅\s]+/).filter(Boolean)
    if (!words.length) return null
    for (const w of words) {
      const [, name, power = '1'] = /^([^\d^]+|1)\^?(-?\d+)?$/.exec(w) || []
      const u = name && word(name)
      if (!u) return null
      u.forEach((v, i) => (sum[i] += by * v * Number(power)))
    }
  }
  return sum
}

// letters: the first is what is written when it is chosen; more: names it is also known by
const Q = (letters, en, fi, units, more = '') => ({ letters: letters.split(' '), names: [en, fi], units, more: more.split(' ').filter(Boolean), dim: units[0] ? unitOf(units[0]) : D() })
export const QUANTITIES = [
  Q('t', 'time', 'aika', ['s', 'ms', 'min', 'h']),
  Q('s x l d r y z', 'distance', 'matka', ['m', 'cm', 'mm', 'km'], 'position length radius paikka pituus säde etäisyys'),
  Q('h', 'height', 'korkeus', ['m', 'cm', 'km']),
  Q('v u c', 'speed', 'nopeus', ['m/s', 'km/h', 'cm/s'], 'velocity vauhti'),
  Q('a g', 'acceleration', 'kiihtyvyys', ['m/s²']),
  Q('F G N', 'force', 'voima', ['N', 'mN', 'kN'], 'weight paino'),
  Q('m', 'mass', 'massa', ['kg', 'g', 'mg']),
  Q('E W Q', 'energy', 'energia', ['J', 'kJ', 'kWh', 'eV'], 'work heat työ lämpö'),
  Q('P', 'power', 'teho', ['W', 'mW', 'kW']),
  Q('p', 'pressure', 'paine', ['Pa', 'kPa', 'bar']),
  Q('T θ ϑ', 'temperature', 'lämpötila', ['°C', 'K']),
  Q('V', 'volume', 'tilavuus', ['m³', 'cm³', 'l', 'ml']),
  Q('U V E', 'voltage', 'jännite', ['V', 'mV', 'kV']),
  Q('I i', 'current', 'virta', ['A', 'mA', 'µA'], 'sähkövirta'),
  Q('R', 'resistance', 'resistanssi', ['Ω', 'kΩ', 'MΩ'], 'vastus'),
  Q('f', 'frequency', 'taajuus', ['Hz', 'kHz', 'MHz']),
  Q('λ', 'wavelength', 'aallonpituus', ['nm', 'µm', 'm']),
  Q('B', 'magnetic field', 'magneettivuon tiheys', ['T', 'mT']),
]
// known by their letter, but not in the list one chooses from
const MORE = [
  Q('T', 'period', 'jaksonaika', ['s']), Q('τ', 'time constant', 'aikavakio', ['s']), Q('p', 'momentum', 'liikemäärä', ['kg·m/s']), Q('Q q', 'charge', 'varaus', ['C', 'mAh']), Q('E', 'electric field', 'sähkökenttä', ['V/m']),
  Q('ρ', 'density', 'tiheys', ['kg/m³', 'g/cm³']), Q('C', 'capacitance', 'kapasitanssi', ['F', 'µF']), Q('L', 'inductance', 'induktanssi', ['H']), Q('A', 'area', 'pinta-ala', ['m²', 'cm²']), Q('A', 'activity', 'aktiivisuus', ['Bq']),
  Q('ω', 'angular speed', 'kulmanopeus', ['rad/s', '1/s']), Q('α φ ϕ θ β γ', 'angle', 'kulma', ['°', 'rad']), Q('n', 'amount', 'ainemäärä', ['mol']), Q('k', 'spring constant', 'jousivakio', ['N/m']), Q('M', 'moment', 'momentti', ['Nm']),
  Q('A y x', 'amplitude', 'amplitudi', ['m']), Q('Φ', 'magnetic flux', 'magneettivuo', ['Wb']), Q('L', 'sound level', 'äänitaso', ['dB']), Q('D', 'dose', 'annos', ['Gy']), Q('S', 'intensity', 'intensiteetti', ['W/m²']), Q('l L', 'length', 'pituus', ['m']),
]
const ALL = [...QUANTITIES, ...MORE]
const same = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1e-9)

// what stands on an axis, "v_0", "Δt", "t²", "1/f", "time": the quantities it can be, and the power it is in
function readName(text) {
  let s = ups(String(text || '').trim()).replace(/^(?:Δ|∆|\\Delta\s*)/, '')
  let by = 1
  if (/^1\//.test(s)) (by = -1), (s = s.slice(2))
  const m = /^(.+?)\^\{?(-?\d+)\}?$/.exec(s)
  if (m) (by *= Number(m[2])), (s = m[1])
  s = s.replace(/_.*$/, '').replace(/['()]/g, '')
  const low = s.toLowerCase()
  return { by, list: ALL.filter((q) => q.letters.includes(s) || q.names.includes(low) || q.more.includes(low)) }
}
// the quantity that a letter and its unit are together, or the likeliest one for the letter alone
export function quantityOf(name, unit) {
  const { by, list } = readName(name)
  const u = unitOf(unit)
  return (u && list.find((q) => same(q.dim.map((v) => v * by), u))) || (by === 1 && list[0]) || null
}
// -> what the axis says: { kind: 'fits' | 'other' | 'bare' | 'unread', text } or null when there is nothing to say
export function said(name, unit, lang = 'en') {
  const [n, u] = [String(name || '').trim(), String(unit || '').trim()]
  const fi = lang === 'fi' ? 1 : 0
  const { by, list } = readName(n)
  const dim = unitOf(u)
  const named = by === 1 ? list[0]?.names[fi] : ''
  if (!u) return named && list[0].units[0] ? { kind: 'bare', text: `${n}: ${named}` } : null
  if (!dim) return { kind: 'unread', text: fi ? `“${u}” ei ole Desqin tuntema yksikkö. Se jää niin kuin kirjoitit.` : `“${u}” is not a unit Desq knows. It stays as you wrote it.` }
  const fits = list.find((q) => same(q.dim.map((v) => v * by), dim))
  if (fits) return { kind: 'fits', text: by === 1 ? `${n}: ${fits.names[fi]}` : `${n} (${u})` }
  const of = ALL.find((q) => q.units.length && same(q.dim, dim))?.names[fi]
  if (!list.length) return of ? { kind: 'bare', text: fi ? `${u}: ${of}` : `${u}: ${of}` } : null
  if (by !== 1) return { kind: 'other', text: fi ? `${u} ei ole suureen ${n} yksikkö.` : `${u} is not the unit of ${n}.` }
  if (fi) return { kind: 'other', text: `${of ? `${u} mittaa suuretta ${of}` : `${u} on jonkin muun yksikkö`}, mutta ${n} on tavallisesti ${named}.` }
  return { kind: 'other', text: `${of ? `${u} is a unit of ${of}` : `${u} is the unit of something else`}, but ${n} usually stands for ${named}.` }
}

// "m/s" and "s" to the powers 1 and −1 as one unit, "m/s²". Whatever stands there is taken as it is written
const SIGN = '⁰¹²³⁴⁵⁶⁷⁸⁹'
export function unitOver(yu, p, xu, q) {
  const sum = new Map()
  const add = (u, by) => {
    if (by)
      ups(String(u || '').trim()).split('/').forEach((side, i) => {
        for (const w of side.replace(/[()]/g, ' ').split(/[·*⋅\s]+/).filter((x) => x && x !== '1')) {
          const [, name, power] = /^(.+?)\^(-?\d+)$/.exec(w) || [0, w, 1]
          sum.set(name, (sum.get(name) || 0) + Number(power) * by * (i ? -1 : 1))
        }
      })
  }
  add(yu, p)
  add(xu, q)
  const side = (by) => [...sum].filter(([, n]) => n * by > 0).map(([name, n]) => name + (n * by > 1 ? [...String(n * by)].map((c) => SIGN[c] || c).join('') : ''))
  const [up, down] = [side(1), side(-1)]
  return down.length ? `${up.join('·') || '1'}/${down.length > 1 ? `(${down.join('·')})` : down[0]}` : up.join('·')
}
