// The AI a student chose in place of plain Desq AI: Ada (physics) or Alan (maths). The same tutor under the same
// rules (server/tutor.mjs) with a name, a face (public/faces.js) and what the student told it. Kept with the account
// (cloud/account.mjs), shared by the app, the Worker and the local server; tested in Node.
//   { who, name, place, study, lean, level }
//   place: a country as its two letters, only when the student said so    study: what they study there, in their words
//   lean: what they enjoy more                                             level: how it explains, 1 to 4 (0: not said)
export const WHO = { ada: { name: 'Ada', of: 'Physics' }, alan: { name: 'Alan', of: 'Maths' } }
export const LEANS = ['maths', 'physics', 'both']
export const NAME_MAX = 16
export const STUDY_MAX = 60

// letters, digits and the marks names have: it stands on the page and in the tutor's instructions
export const cleanName = (v) => String(v ?? '').replace(/[^\p{L}\p{M}\p{N} .'’-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).trim()
export function cleanAi(v) {
  if (typeof v?.who !== 'string' || !Object.hasOwn(WHO, v.who)) return null
  const level = Math.round(Number(v.level))
  return {
    who: v.who,
    name: cleanName(v.name) || WHO[v.who].name,
    place: typeof v.place === 'string' && /^[A-Z]{2}$/.test(v.place) ? v.place : '',
    study: String(typeof v.study === 'string' ? v.study : '').replace(/[\p{C}<>]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, STUDY_MAX).trim(),
    lean: LEANS.includes(v.lean) ? v.lean : '',
    level: level >= 1 && level <= 4 ? level : 0,
  }
}

// ---------------------------------------------------------------- where the student is
// A guess to ask about ("Are you in Australia?"), from the clock of the computer. Never kept unless it is confirmed.
const ZONES = [
  [/^Australia\//, 'AU'], [/^Pacific\/Auckland/, 'NZ'], [/^Europe\/London/, 'GB'], [/^Europe\/Dublin/, 'IE'], [/^Europe\/Stockholm/, 'SE'], [/^Europe\/Oslo/, 'NO'],
  [/^Europe\/Copenhagen/, 'DK'], [/^Europe\/Tallinn/, 'EE'], [/^Europe\/Berlin/, 'DE'], [/^Europe\/Paris/, 'FR'], [/^Europe\/Madrid/, 'ES'], [/^Europe\/Rome/, 'IT'],
  [/^Europe\/Amsterdam/, 'NL'], [/^Europe\/Warsaw/, 'PL'], [/^Europe\/(Kyiv|Kiev)/, 'UA'], [/^Asia\/(Kolkata|Calcutta)/, 'IN'], [/^Asia\/Singapore/, 'SG'], [/^Asia\/Tokyo/, 'JP'],
  [/^America\/(Toronto|Vancouver|Edmonton|Winnipeg|Halifax)/, 'CA'], [/^America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Detroit|Boise|Anchorage|Indiana\/)/, 'US'],
]
export const countryOfZone = (zone) => ZONES.find(([re]) => re.test(String(zone || '')))?.[1] || ''
export function countryName(code, lang = 'en') {
  try {
    return new Intl.DisplayNames([lang], { type: 'region', fallback: 'none' }).of(code) || ''
  } catch {
    return ''
  }
}
const fold = (s) => String(s).toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\p{L}]+/gu, ' ').trim()
const SHORT = { usa: 'US', us: 'US', america: 'US', uk: 'GB', england: 'GB', scotland: 'GB', wales: 'GB', britain: 'GB', 'great britain': 'GB', englanti: 'GB', skotlanti: 'GB', britannia: 'GB', holland: 'NL', englannissa: 'GB', suomessa: 'FI', yhdysvalloissa: 'US' }
// a country a student wrote, in English or Finnish → its two letters, or '' when it is none
export function countryIn(text) {
  const said = ` ${fold(text)} `
  const two = String(text).match(/\b(UK|USA?)\b/)?.[1]
  if (two) return SHORT[two.toLowerCase()]
  let best = ['', 0]
  const see = (name, code) => {
    const n = fold(name)
    if (n.length > best[1] && ['', 'ssa', 'lla'].some((end) => said.includes(` ${n}${end} `))) best = [code, n.length]
  }
  for (const [name, code] of Object.entries(SHORT)) if (name.length > 2 || said.trim() === name) see(name, code)
  for (let a = 65; a <= 90; a++)
    for (let b = 65; b <= 90; b++) {
      const code = String.fromCharCode(a, b)
      if (['EU', 'EZ', 'UN', 'ZZ', 'QO', 'XA', 'XB'].includes(code)) continue
      for (const lang of ['en', 'fi']) {
        const name = countryName(code, lang)
        if (name) see(name, new Intl.Locale(`und-${code}`).region) // DD is Germany too
      }
    }
  return best[0]
}
// what one may be studying there, to press instead of writing
const STUDIES = {
  AU: ['Mathematical Methods', 'Specialist Mathematics', 'Physics'],
  GB: ['GCSE Maths', 'A-level Maths', 'A-level Physics'],
  US: ['Algebra 1', 'AP Calculus', 'AP Physics'],
}
export const studiesIn = (code) => [...(STUDIES[code] || ['High school maths', 'High school physics']), 'University maths', 'On my own']

// ---------------------------------------------------------------- the quick test
// Questions about functions, each harder than the one before: [question, choices, the right one]. It goes up after a
// right answer and down after another, and never says which was right.
export const TEST = [
  null,
  ['A machine adds 3 to every number. You put in 4. What comes out?', ['12', '7', '1'], 1],
  ['f(x) = 2x + 1. What is f(3)?', ['7', '24', '6'], 0],
  ['Which line is steeper?', ['y = 2x + 10', 'Equally steep', 'y = 3x − 5'], 2],
  ['How many real numbers make x² = 9 true?', ['One', 'Two', 'Three'], 1],
  ['Where is f(x) = x² decreasing?', ['When x < 0', 'When x > 0', 'Nowhere'], 0],
  ['f′(2) = 0. Must f have a maximum or a minimum at 2?', ['Yes, always', 'Only if f(2) = 0', 'No'], 2],
  ['Which is enough for f to have a greatest value there?', ['f is bounded on [0, 1]', 'f is continuous on [0, 1]', 'f is continuous on ]0, 1['], 1],
]
export const TEST_LENGTH = 5
// the next question after answering `at`, or 0 when the test is over. right, wrong: the questions so far, `at` included
export function nextInTest(at, good, right, wrong) {
  if (right.length + wrong.length >= TEST_LENGTH) return 0
  let to = at
  do to += good ? 1 : -1
  while (right.includes(to) || wrong.includes(to))
  return TEST[to] ? to : 0
}
// between the hardest right one and the easiest wrong one
export function levelOf(right, wrong) {
  const at = (Math.max(0, ...right) + Math.min(8, ...wrong) - 1) / 2
  return at >= 6.5 ? 4 : at >= 4.5 ? 3 : at >= 2.5 ? 2 : 1
}
// how it explains: its name, what that means, and the same thing said that way
export const LEVELS = [
  null,
  ['From the ground up', 'Everyday words, small steps', 'Think of a machine. One number goes in, one number comes out. Same number in, same number out, every time.'],
  ['Step by step', 'The words of your course', 'A function gives every x exactly one value f(x). Its graph shows all those pairs at once.'],
  ['Straight to the idea', 'Fewer steps, more why', 'A rule with one value for each x. What matters is how it behaves: where it rises, turns, or has an inverse.'],
  ['Rigorous', 'Definitions, assumptions, proofs', 'f: A → B assigns to each a ∈ A exactly one f(a) ∈ B. The sets A and B belong to the definition, not just the formula.'],
]
