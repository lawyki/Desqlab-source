// Enter on a function writes it shorter: ((36/3,6)²/2)t becomes 50t. The calculator works it out (checker/calc.py), and
// here is decided whether its line may take the place: only when it is shorter and gives the same values. No DOM.

const HEAD = /^[^=]*?:?=/
const partsOf = (src) => {
  const head = HEAD.exec(src)?.[0] || ''
  return { head, body: src.slice(head.length).trim() }
}
// how long a formula looks
const size = (tex) => tex.replace(/\\(?:left|right)\b|\\[ ,;:!]|\{,\}/g, (m) => (m === '{,}' ? ',' : '')).replace(/\\[A-Za-z]+/g, '#').replace(/[{}\s]/g, '').length

// what to ask the calculator, or null when there is nothing to make shorter
export function askFor(src) {
  const { body } = partsOf(src)
  if (size(body) < 4 || body.length > 600) return null
  return { rows: [{ tex: body, op: '' }], from: 0, lang: 'en', units: false, fold: false }
}

// The function as the calculator has it, for the formula field, or null. read(tex) -> the function x -> y
export function shorter(src, answer, read) {
  const got = answer?.results?.[0]
  // (an integral on a graph has a place where it begins, so it has no C)
  const rhs = /^=\s*(.+)$/s.exec(got?.rhs || '')?.[1]?.replace(/\s*\+\s*C\s*$/, /\\int/.test(src) ? '' : '$&')
  if (!rhs || got.error || !['expression', 'number'].includes(got.kind) || /\\(?:quad|ne|text|land|lor)\b|≈|=/.test(rhs)) return null
  const { head, body } = partsOf(src)
  return kept(head, body, src, rhs.replace(/\{,\}/g, ',').replace(/\\left\|\{([^{}]*)\}\\right\|/g, '\\left|$1\\right|').replace(/\\ /g, '').replace(/\s+/g, (_, at, all) => (/\\[a-z]+$/i.test(all.slice(0, at)) ? ' ' : '')), read)
}
// the same line when it is a formula with units, worked out in public/realfn.js (inOneUnit)
export const shorterIn = (src, to, read) => (to ? kept(...Object.values(partsOf(src)), src, partsOf(to).body, read) : null)
function kept(head, body, src, to, read) {
  if (size(to) >= size(body)) return null
  try {
    const [a, b] = [read(src), read(head + to)]
    let seen = 0
    for (const x of [-7.3, -2.9, -1.1, -0.37, 0.23, 0.71, 1.3, 2.6, 4.9, 8.7, 31.7]) {
      const [p, q] = [a(x), b(x)]
      if (Number.isFinite(p) !== Number.isFinite(q)) return null
      if (!Number.isFinite(p)) continue
      if (Math.abs(p - q) > 1e-9 * (1 + Math.abs(p))) return null
      seen++
    }
    return seen ? head + to : null
  } catch {
    return null
  }
}
