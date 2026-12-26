// A quote from a student's answer may be cut in the middle of a formula: "\Delta x=v\Delta t$ where" has lost the $
// that opened it, and every formula after the cut would be read inside out. This puts the lost signs back.

// what stands outside a formula and looks like one, and what stands inside one and looks like words
const outside = (s) => (/\\[a-zA-Z]|[_^]/.test(s) ? 2 : /[=<>+]/.test(s) ? 0.5 : 0)
function inside(s) {
  const bare = s
    .replace(/\\(text|textbf|textit|textrm|mathrm|operatorname|mbox)\s*\{[^{}]*\}/g, ' ')
    .replace(/\\[a-zA-Z]+/g, ' ')
    .replace(/[_^]\s*(\{[^{}]*\}|\p{L}+)/gu, ' ')
  return (/\p{L}{4}/u.test(bare) ? 1 : /\p{L}{3}/u.test(bare) ? 0.5 : 0) + (/^\s|\s$/.test(s) ? 0.5 : 0)
}
// how wrong a reading is (the pieces between the $ signs: words, formula, words …); an empty formula is no reading
function wrong(text) {
  const parts = text.split(/\$\$?/)
  let sum = 0
  for (let i = 0; i < parts.length; i++) {
    if (i % 2 && !parts[i].trim()) return Infinity
    sum += i % 2 ? inside(parts[i]) : outside(parts[i])
  }
  return sum
}

export function wholeQuote(quote) {
  const s = String(quote ?? '')
  const signs = s.match(/\$\$?/g)
  if (!signs) return s
  const odd = signs.length % 2 === 1
  const opened = signs[0] + s // the start was cut off
  const readings = odd ? [s + signs.at(-1), opened] : [s, opened + signs.at(-1)]
  const [a, b] = readings.map(wrong)
  const best = b < a ? 1 : 0
  // a lone $ among words is a character somebody typed
  if (odd && (Math.min(a, b) === Infinity || (Math.min(a, b) >= 1 && !/[\\^_=]/.test(s)))) return s
  return readings[best]
}
