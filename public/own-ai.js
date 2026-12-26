// The AI a student chose in place of plain Desq AI: Ada (physics) or Alan (maths). The same tutor under the same
// rules (server/tutor.mjs) with a name, a face (public/faces.js) and what the student told it. Kept with the account
// (cloud/account.mjs), shared by the app, the Worker and the local server; tested in Node.
//   { who, name, place, study, focus, lean, level }
//   place: a country as its two letters, only when the student said so    study: what they study there, in their words
//   focus: what feels shakiest to one who recaps for the finals, in their words
//   lean: what they enjoy more                                             level: how it explains, 1 to 4 (0: not said)
export const WHO = { ada: { name: 'Ada', of: 'Physics' }, alan: { name: 'Alan', of: 'Maths' } }
export const LEANS = ['maths', 'physics', 'both']
export const NAME_MAX = 16
export const STUDY_MAX = 60

// letters, digits and the marks names have: it stands on the page and in the tutor's instructions
export const cleanName = (v) => String(v ?? '').replace(/[^\p{L}\p{M}\p{N} .'’-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).trim()
const words = (v) => String(typeof v === 'string' ? v : '').replace(/[\p{C}<>]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, STUDY_MAX).trim()
export function cleanAi(v) {
  if (typeof v?.who !== 'string' || !Object.hasOwn(WHO, v.who)) return null
  const level = Math.round(Number(v.level))
  return {
    who: v.who,
    name: cleanName(v.name) || WHO[v.who].name,
    place: typeof v.place === 'string' && /^[A-Z]{2}$/.test(v.place) ? v.place : '',
    study: words(v.study),
    focus: words(v.focus),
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

// ---------------------------------------------------------------- answers in the student's own words
// What was written to a question of the first talk → the answer a button would have given, or '' when it is not clear
// (then it asks again: it never takes a guess for an answer). courses: the ones whose names belong to the student.
export const RECAP = 'recap' // done every course, recapping for the finals; stands where a course's code would
const NOT = /\b(not|no|never|haven|havent|hasn|don|dont|isn|en|ei|enkä|almost|nearly|melkein)\b|n['’]t\b/
const FINALS = /\bfinals?\b|matricul|ylioppila|ylppär|kirjoituksi|\byo\b|yo-?k|abi(tur)?(ksi|kevät|vuosi)?\b/
const ALL = /^\s*(all|every(thing)?|kaikki)\b(?! the time)|\b(all|every|whole)\b[^,.]{0,24}\b(course|class)|kaikki[^,.]{0,24}kurss|kurssi[^,.]{0,24}kaikki|\b(done|finished|completed|passed)\b[^,.]{0,14}\b(all|every\w*)\b|(käynyt|suorittanut|tehnyt|opiskellut)[^,.]{0,14}kaikki/
const AGAIN = /\brecap|\brevis|kerta(an|amas|us|ilu)/
const codeIn = (v, courses) => {
  const m = v.toUpperCase().match(/(?<![\p{L}])(MAY|MAA|FY)\s?0?(\d{1,2})(?!\d)/u)
  return (m && courses.find((c) => c.id === m[1] + m[2])?.id) || ''
}
// "the derivative one", "integraalit": the one course whose name fits best
function courseNamed(v, courses) {
  const said = fold(v).split(' ').filter((w) => w.length > 4)
  const score = (title) => {
    const w = fold(title).split(' ').filter((x) => x.length > 4 || x.length === 1) // the D of 3D
    return w.filter((x) => said.some((s) => s.slice(0, 6) === x.slice(0, 6))).length / (w.length || 1)
  }
  const list = courses.map((c) => [Math.max(score(c.en), score(c.fi)), c.id]).sort((a, b) => b[0] - a[0])
  return list[0]?.[0] > (list[1]?.[0] || 0) ? list[0][1] : ''
}
function courseSaid(text, courses) {
  const v = text.replace(/^\s*(no|nope|ei|en)(\s*[,.!]+|(?=\s+(all|kaikki)\b))\s*/, '') // "no, I have done them all"
  const not = NOT.test(v)
  if (not && /finland|suome/.test(v)) return 'abroad'
  if ((ALL.test(v) || FINALS.test(v)) && !not) return RECAP
  const code = codeIn(v, courses)
  if (code) return code
  if (ALL.test(v)) return 'one' // not all of them yet
  if (/(not|n['’]t|en ole|ei ole)[^,.]{0,20}(start|begun|began|aloit)|\bjust start|\bstarting\b|aloitan|aloittamassa/.test(v)) return 'none'
  if (AGAIN.test(v) && !not) return RECAP
  const n = v.match(/^\D{0,12}\b(\d{1,2})(st|nd|rd|th|\.)?\D{0,12}$/)?.[1]
  const numbered = n && courses.filter((c) => c.id.replace(/\D/g, '') === n)
  if (numbered) return numbered.length === 1 ? numbered[0].id : ''
  return courseNamed(v, courses)
}
const YES = /^\s*(yes|yep|yeah|yup|sure|ok|okay|correct|right|exactly|that['’]?s (right|correct)|juu|joo|jep|kyllä|juuri|oikein|pitää)(?!\p{L})/u
const NO = /^\s*(no|nope|nah|not|en|ei)(?!\p{L})/u
export const DUNNO = /(don['’]?t|do not) know|not sure|no idea|dunno|en tiedä|en osaa|\bemt\b|en oo varma|en ole varma/
export function understand(question, text, courses = []) {
  const v = String(text).toLowerCase().normalize('NFC')
  if (question === 'known') return courseSaid(v, courses) || (YES.test(v) ? 'yes' : NO.test(v) || /another|other|different|toise|muu/.test(v) ? 'one' : '')
  if (question === 'course' || question === 'which') return courseSaid(v, courses) || (/\bone\b|yhdellä/.test(v) ? 'one' : '')
  if (question === 'guess') return countryIn(text) || (YES.test(v) ? 'yes' : NO.test(v) ? 'no' : '')
  if (question === 'place') return countryIn(text)
  if (question === 'lean') {
    const p = /phys|fys/.test(v)
    const m = /math|matem|mati/.test(v)
    if (/\b(both|either|equal\w*|same)\b|molem|kumpiki|kumpaki/.test(v) && !NOT.test(v)) return 'both'
    if (/neither|\bnone\b|ei kump/.test(v)) return 'neither'
    if (p !== m) return NOT.test(v) || /hate|vihaa|inho/.test(v) ? '' : p ? 'physics' : 'maths'
    return ''
  }
  if (question === 'test') return NO.test(v) || /my ?self|choose|\bitse\b|valits/.test(v) ? 'self' : YES.test(v) || /\b(test|start|go)\b|testi|aloita/.test(v) ? 'go' : ''
  return ''
}
// a question to the AI, and not an answer to its own
export const isQuestion = (text) => (/\?\s*$/.test(text) && text.trim().length > 7) || /^\s*(what|how|why|who|when|where|can you|could you|mitä|mikä|miten|miksi|kuka|milloin|voitko)(?!\p{L})/iu.test(text)
// "I'm on MAA5 now", said in the chat itself
export const saysCourse = (text) => /\b(i['’]?m|i am|we['’]?re|now|currently)\b[^.]{0,14}\b(on|doing|taking|at)\b|\bolen\b|\boon\b|kurssilla/i.test(text) && !NOT.test(text.toLowerCase())
// what may feel shaky, to press instead of writing
export const shakyIn = (courses) => [
  ...(courses.some((c) => c.id.startsWith('MAA')) ? ['Functions and equations', 'Vectors and geometry', 'Derivatives', 'Integrals', 'Probability'] : []),
  ...(courses.some((c) => c.id.startsWith('FY')) ? ['Mechanics', 'Electricity'] : []),
]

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
