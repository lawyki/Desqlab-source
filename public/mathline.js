// One line to write maths in: the formula box of the answers on its own, as the calculator (public/calcui.js) and the
// graph builder have it. mathLine(el, handlers) -> MathQuill's field, or null when the editor package is not there.
//
// A power ends by itself: x^2-5x is x² − 5x. In the box of the answers one steps out with the arrow, but what a line
// here means is worked out at once, and x to the power 2 − 5x is hardly ever meant. So do x^2/3 and sin^2 x, with a
// space. A longer power goes in brackets, e^(2x+1) or x^(1/2), and ends with them, or is written by stepping back into
// it. "=" and "<" also leave a root and a fraction, where they can't stand: √(x+3) = 5.

import { degreeMark } from './texkeys.js'

const ENDS = '+-=<>*/ '
const LETTERS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'

// where: a function of the grapher, which can say behind a comma where it holds
export function mathLine(el, { edit, flow = false, where = false, ...handlers } = {}) {
  const MQ = window.MathQuill?.getInterface?.(2)
  if (!MQ) return null
  let field = null // MathQuill calls edit() already while it makes the field
  let ends = ''
  const set = (to) => {
    if (to === ends) return
    ends = to
    field.config({ charsThatBreakOutOfSupSub: to })
  }
  let back = false // stepped into a power to write on in it
  const stepped = () => ((back = true), set(''))
  // what ends the place that is being written: a power, or the base in log_2(8)
  const enders = () => {
    const c = el.querySelector('.mq-cursor')
    const at = c?.parentElement
    if (!at || c.nextElementSibling || !c.previousElementSibling) return ''
    // x^2(x+1) and sin^2(x): the bracket stands beside a finished number. e^2(x+1) can be both and stays.
    if (at.classList.contains('mq-sup')) return ofSign(at) ? '' : ENDS + (/^[-−]?\d+$/.test(written(at)) && written(at.closest('.mq-supsub')?.previousElementSibling) !== 'e' ? '(' : '')
    // a_1q^3, F_1+F_2 and log_2(8): an index that is a number is finished at anything else
    return at.classList.contains('mq-sub') && !ofSign(at) && /^\d+$/.test(written(at)) ? ENDS + '(,^_' + LETTERS : ''
  }
  field = MQ.MathField(el, {
    spaceBehavesLikeTab: false,
    sumStartsWithNEquals: false,
    autoCommands: `pi theta phi sqrt sum int infty${flow ? ' angle' : ''}`, // 10A angle 30
    // only what the calculator of physics knows: max and gcd are no words there, and sec is a second
    ...(flow && { autoOperatorNames: 'sin cos tan cot arcsin arccos arctan sinh cosh tanh ln lg log exp lim min solve factor expand diff mean median stdev stdevp gcd lcm mod round floor ceil tangent nCr nPr normCdf invNorm binomPdf binomCdf det rank trace rref abs binom eigVals eigVecs conj arg identity' }),
    handlers: {
      ...handlers,
      edit(f) {
        if (!field) return
        set(enders())
        back = false
        edit?.(f)
      },
    },
  })
  // a bracket that was just closed in a power has moved the cursor since
  el.querySelector('textarea')?.addEventListener('beforeinput', () => back || set(enders()), true)
  el.querySelector('textarea')?.addEventListener('beforeinput', (e) => {
    if (e.data === ' ' && !e.isComposing && !el.querySelector('.mq-latex-command-input, .mq-selection') && degreeMark(el, field)) e.preventDefault(), e.stopImmediatePropagation()
  }, true)
  greek(el, field)
  leaving(el, field, flow, where)
  if (flow) flowing(el, field)
  // who goes back into a power writes on in it
  el.addEventListener('keydown', (e) => /^(Arrow|Home|End)/.test(e.key) && stepped(), true)
  el.addEventListener('pointerdown', stepped, true)
  return field
}

// alpha is α and mu is μ, as pi is π in the editor package. A long name at its last letter; a short one only when the word ends
// there, because mumg and muutos begin with mu as well. Never in the middle of a word. field.finish(): the line ends here
const LONG = ['alpha', 'beta', 'gamma', 'delta', 'Delta', 'epsilon', 'lambda', 'omega', 'sigma']
const SHORT = ['mu', 'rho', 'eta', 'tau']
function greek(el, field) {
  const busy = () => el.querySelector('.mq-latex-command-input, .mq-selection') || el.querySelector('.mq-cursor')?.closest('.mq-text-mode')
  const letter = (n) => n?.nodeName === 'VAR' && !n.classList.contains('mq-operator-name') && /^[A-Za-z]$/.test(n.textContent)
  const word = () => {
    let w = ''
    for (let n = el.querySelector('.mq-cursor')?.previousElementSibling; letter(n); n = n.previousElementSibling) w = n.textContent + w
    return letter(el.querySelector('.mq-cursor')?.nextElementSibling) ? '' : w
  }
  const put = (name, typed = name) => (field.keystroke(Array(typed.length).fill('Backspace').join(' ')), field.cmd(`\\${name}`))
  field.finish = () => {
    const w = !busy() && word()
    if (SHORT.includes(w)) put(w)
  }
  el.querySelector('textarea')?.addEventListener('beforeinput', (e) => {
    const c = e.data
    if (e.isComposing || !c || c.length > 1 || busy()) return
    if (!/[A-Za-z]/.test(c)) return field.finish()
    const w = word()
    if (LONG.includes(w + c)) e.preventDefault(), e.stopImmediatePropagation(), put(w + c, w)
  }, true)
}

// d/dt and d²/dt²: what is derived stands behind it, never under the line
function derives(b) {
  const den = b?.closest('.mq-denominator')
  return Boolean(den) && /^d[a-z]\d*$/i.test(written(den)) && /^d\d?$/.test(written(den.parentElement.querySelector(':scope > .mq-numerator')))
}
// "=" and "<" can't stand under a line or a root, and in (x+1)^3) the last bracket closes the one in front
const PLACES = '.mq-sup, .mq-sub, .mq-denominator, .mq-sqrt-stem'
const CLOSED = '.mq-non-leaf:has(> .mq-paren):not(:has(> .mq-ghost))'
// a limit of an integral. A power in int(x^2+1, x) is none, though the sign is around it
const ofSign = (b) => Boolean(b?.closest('.mq-supsub')?.parentElement?.matches('.mq-int'))
const written = (n) => (n?.textContent || '').replace(/\u200b/g, '').trim()
// what stands beside another one, and not in it: = < ; and a comma that is no decimal one
const digit = (n) => /^\d$/.test(written(n)) && !n.matches('.mq-supsub')
const beside = (n, way) => (n?.[way]?.matches('.mq-cursor') ? n[way][way] : n?.[way])
const parts = (n) => /^[=:;<>≤≥]$/.test(written(n)) || (written(n) === ',' && !(digit(beside(n, 'previousElementSibling')) && digit(beside(n, 'nextElementSibling'))))
// "/" takes on top what the editor package would not, \m in \m/k, and no more than one place of int(sin x, x, 0, pi/2)
function divideName(el, field) {
  if (el.querySelector('.mq-latex-command-input')) field.keystroke('Tab')
  const top = []
  let n = el.querySelector('.mq-cursor')?.previousElementSibling
  for (; n && written(n) && !n.matches('.mq-binary-operator') && !parts(n); n = n.previousElementSibling) top.push(n)
  // int(x^2, x, -2,1/2)
  if (n && top.some((q) => written(q) === ',') && /^[-−]$/.test(written(n)) && n.previousElementSibling && parts(n.previousElementSibling)) n = n.previousElementSibling
  const place = n && parts(n)
  // int(x^2, x, 0,1/2): behind the letter two limits are needed, so that comma is no decimal one
  const before = [1, 2].reduce((t, k) => [...t, t.at(-1)?.previousElementSibling], [n])
  const commas = place && /^\p{L}$/u.test(written(before[1])) && /^[,;]$/.test(written(before[2])) ? top.flatMap((q, i) => (written(q) === ',' ? [i] : [])) : []
  const count = commas.length ? commas[commas.length > 2 ? 1 : 0] : top.length
  if (!count || !(place || top.some((q) => q.matches('.mq-text-mode')))) return false
  field.keystroke(Array(count).fill('Shift-Left').join(' '))
  return true
}
// x^2,1/2<x< in the grapher: "/" took 2,1 on top as one number, and the second sign tells that 1/2 is where it begins
const AMOUNT = '(\\d+(?:\\\\pi ?)?|\\\\pi ?)'
const FROM = new RegExp(`\\}\\{${AMOUNT}\\}(\\}*)\\s*((?:<|\\\\le(?![a-z]))\\s*(?:[A-Za-z]|\\\\[a-z]+)\\s*)$`)
const TOP = new RegExp(`\\{,\\}${AMOUNT}(\\}*)$`)
function beginsAtFraction(tex) {
  const end = FROM.exec(tex)
  if (!end) return null
  let at = end.index
  for (let deep = 1; deep && at > 0; ) deep += { '}': 1, '{': -1 }[tex[--at]] || 0
  const cut = TOP.exec(tex.slice(at + 1, end.index))
  if (!cut || !tex.slice(0, at).endsWith('\\frac')) return null
  const front = `${tex.slice(0, at - 5)} ${tex.slice(at + 1, at + 1 + cut.index)}` + cut[2] + end[2]
  // 3,5/2<x<8 is 1.75 < x < 8, and in x^2, 1,5/2<x<3 another comma parts already
  if (/\{,\}[^{}A-Za-z]*\}*$/.test(front) || !/[A-Za-z]/.test(front.replace(/\\[A-Za-z]+/g, ''))) return null
  return `${front}{,}\\frac{${cut[1]}}{${end[1]}}${end[3]}`
}
function leaving(el, field, flow, where) {
  const cursor = () => el.querySelector('.mq-cursor')
  // stepped in front of something: it is being written into
  const atEnd = () => !cursor()?.nextElementSibling && Boolean(cursor()?.previousElementSibling)
  const called = new WeakSet() // written as sqrt(…), 1/(…) or e^(…): the last bracket ends them
  let before = ''
  let moved = false // with an arrow or a press: who goes back into a place writes on in it
  el.addEventListener('keydown', (e) => /^(Arrow|Home|End)/.test(e.key) && (moved = true), true)
  el.addEventListener('pointerdown', () => (moved = true), true)
  const open = () => cursor()?.closest('.mq-non-leaf:has(> .mq-paren.mq-ghost)')
  // what may not follow a closed bracket in the same place
  const over = (at, c) => (at.matches('.mq-sqrt-stem') ? true : at.matches('.mq-sup, .mq-sub') ? !/^[\^_!')]$/.test(c) : /^[-+*·×/=<>:,;)]$/.test(c))
  // 1/(2pi)sqrt(k/m): the root stands beside the fraction, and is known only at its last letter
  const root = (c) => {
    if (c !== 't' || !called.has(cursor()?.parentElement) || !cursor().parentElement.matches('.mq-denominator')) return false
    let n = cursor()
    for (const l of 'rqs') if (written((n = n.previousElementSibling)) !== l) return false
    return n.previousElementSibling?.matches(CLOSED)
  }
  el.querySelector('textarea')?.addEventListener('beforeinput', (e) => {
    const c = e.data
    const last = before
    const back = moved
    before = c || ''
    moved = false
    const at = () => cursor()?.parentElement
    // what was written behind the last comma of this place goes behind the place, with its comma
    const beyond = (t) => (field.keystroke(Array(t.length + 1).fill('Backspace').join(' ')), field.keystroke('Right'), field.typedText(`,${t.replace('π', 'pi')}`))
    // int(x^2, x, -1/2,3/2), int(cos x, x, pi/2,3pi/2) 1/x,1/2<x<2 and e^x,1/2<x<2: a second
    // fraction under the line of the first, or in its power, stands beside it
    if (c === '/' && !back && atEnd() && at()?.matches('.mq-denominator, .mq-sup')) {
      const all = written(at())
      const cut = /,(\d+π?|π)$/.exec(all)
      const line = at().matches('.mq-denominator')
      let n = line && at().closest('.mq-fraction')?.previousElementSibling
      if (n && /^[-−]$/.test(written(n))) n = n.previousElementSibling
      const limits = n && written(n) === ',' && /^\p{L}$/u.test(written(n.previousElementSibling)) && /^[,;]$/.test(written(n.previousElementSibling?.previousElementSibling))
      const holds = where && cut && !open() && (!/\d$/.test(all.slice(0, cut.index)) || (line && !/^\d/.test(all)))
      if (cut && (limits || holds)) beyond(cut[1]), field.keystroke(Array(cut[1].length).fill('Shift-Left').join(' '))
    }
    if (c === '/' && !flow && !el.querySelector('.mq-selection')) {
      // \m²/k: out of the power first, so that the name comes along
      if (!back && !ofSign(cursor()?.parentElement) && atEnd() && cursor().parentElement.matches('.mq-sup, .mq-sub')) field.keystroke('Right')
      divideName(el, field)
    }
    if (e.isComposing || !c || c.length > 1 || el.querySelector('.mq-latex-command-input, .mq-selection') || cursor()?.closest('.mq-text-mode')) return
    const limit = () => at()?.matches('.mq-sub') && ofSign(at())
    // log2(8) and log10(x), as other calculators write them
    if (c === '(') {
      let [n, digits] = [cursor()?.previousElementSibling, '']
      for (; n && !n.matches('.mq-supsub') && /^\d$/.test(written(n)); n = n.previousElementSibling) digits = written(n) + digits
      let name = ''
      for (let k = n; name.length < 3 && k?.matches('.mq-operator-name'); k = k.previousElementSibling) name = written(k) + name
      if (digits && name === 'log') field.keystroke(Array(digits.length).fill('Backspace').join(' ')), field.write(`_{${digits}}`)
    }
    // ∫_-1^1, and int x dx without limits
    if (limit() && !back && !open() && ((c === '^' && atEnd()) || (c === ' ' && !written(at())))) {
      const sign = at().closest('.mq-int')
      const top = sign.querySelector(':scope > .mq-supsub > .mq-sup')
      if (c === ' ' || (top && !written(top))) {
        e.preventDefault()
        e.stopImmediatePropagation()
        if (c === '^') return field.keystroke('Up')
        for (let n = 0; n < 4 && sign.contains(at()); n++) field.keystroke('Right')
        return
      }
    }
    // integrate(…) and integral(…): its first letters are the sign already
    if (limit() && ((c === 'e' && written(at()) === 'egrat') || (c === 'l' && written(at()) === 'egra'))) return e.preventDefault(), field.keystroke(Array(written(at()).length).fill('Backspace').join(' '))
    // int(x^2, x, 0, 1): all of it stands in the bracket, and what follows stands beside the sign
    if (c === '(' && limit() && !written(at())) called.add(at())
    else if (limit() && called.has(at()) && atEnd() && !back && /,/.test(written(at())) && cursor().previousElementSibling.matches(CLOSED)) {
      called.delete(at())
      const sign = at().closest('.mq-int')
      for (let n = 0; n < 4 && sign.contains(at()); n++) field.keystroke('Right')
      // the editor package takes no integral on top of a line by itself
      if (c === '/') return field.keystroke('Shift-Left')
    } else if (c === '(' && !cursor()?.nextElementSibling && at()?.matches('.mq-sup, .mq-sub') && !ofSign(at()) && /^[-−]?$/.test(written(at()))) called.add(at())
    else if (c === '(' && !cursor()?.previousElementSibling && at()?.matches(last === 't' ? '.mq-sqrt-stem' : last === '/' ? '.mq-denominator' : 'html')) called.add(at())
    // 1/(x+1)(x-2) goes on under the line, 1/(x+1) + 2 does not, and in e^(-x)sin(x) the sine is no part of the power
    else if (called.has(at()) && atEnd() && !back && over(at(), c) && cursor().previousElementSibling.matches(CLOSED)) called.delete(at()), field.keystroke('Right'), c === '/' && !flow && divideName(el, field)
    else if (root(c)) called.delete(at()), field.keystroke('Backspace Backspace Backspace Right'), field.typedText('sqr')
    // d/dx(x^3) and d/dx x^3
    if (!flow && !back && /^[( ]$/.test(c) && atEnd() && derives(at())) {
      for (let n = 0; n < 3 && derives(at()); n++) field.keystroke('Right')
      if (c === ' ') e.preventDefault()
      return
    }
    // solve(sin x = 1/2, x) and x^2, x > 0: a comma in front of a letter or a space is no decimal one, and stands behind it all
    if (!flow && !back && last === ',' && /^[\p{L} −-]$/u.test(c) && atEnd() && at().matches(PLACES) && (!at().closest('.mq-int') || at().closest('.mq-int').contains(open())) && !(open() && at().contains(open()))) {
      field.keystroke('Backspace')
      for (let n = 0; n < 8 && at().matches(PLACES) && !(open() && at().contains(open())); n++) field.keystroke('Right')
      field.typedText(',')
    }
    // x^2,0<x<2 and 1/x,1<x<2: the same is known at the second sign
    // (x^3,0<x: nobody writes 3,0)
    if (where && /^[A-Za-z]$/.test(c) && !cursor()?.nextElementSibling) {
      const cut = /\{,\}0(\}+)\s*((?:<|\\le(?![a-z]))\s*)$/.exec(field.latex())
      if (cut) field.latex(`${field.latex().slice(0, cut.index)}${cut[1]}{,}0${cut[2]}`)
    }
    const held = where && /^[<≤]$/.test(c) && !cursor()?.nextElementSibling && /\{,\}(\d+(?:(?:\{,\}|\.)\d+)?(?:m?s|[mh])?)(\}+)\s*((?:<|\\le(?![a-z]))\s*(?:[A-Za-z]|\\[a-z]+)\s*)$/.exec(field.latex())
    if (held) field.latex(`${field.latex().slice(0, held.index)}${held[2]}{,}${held[1]}${held[3]}`)
    const begun = where && /^[<≤]$/.test(c) && !cursor()?.nextElementSibling && beginsAtFraction(field.latex())
    if (begun) field.latex(begun)
    // int(x^2, x, 1/2,1): there are two limits
    if (c === ')' && atEnd()) {
      const cut = /(\{,\}(?:[A-Za-z]|\\[a-z]+ ?)\{,\}-?\\frac\{[^{}]*\}\{[^{},]*)\{,\}(\d+(?:\\pi ?)?)\}$/.exec(field.latex().replace(/(?:\\right\)|\}\^\{ \}|\}\^\{\})+$/, ''))
      if (cut) beyond(cut[2].replace(/\\pi ?/, 'π'))
    }
    // \sum_k=1^4
    if (c === '^' && atEnd() && at().matches('.mq-from, .mq-from > *')) return e.preventDefault(), field.keystroke('Up')
    // a space ends the upper limit, all of π/2. In physics a unit may follow the number: ∫₀³ s is 3 s, ∫₀¹ x is none
    const top = !back && atEnd() && at().closest('.mq-sup-inner')
    if (top && !(open() && top.contains(open()))) {
      const number = flow && /^[-−]?(?!0$)\d[\d.,]*(?:\s*[a-z])?$/.test(written(top))
      const [near, far] = [written(cursor().previousElementSibling), written(cursor().previousElementSibling?.previousElementSibling)]
      const plain = number && /\d$/.test(written(top))
      const gone = plain && last === ' ' && /^[\d(fijqtuvwxyz]$/.test(c)
      // and ∫₁⁴ sin, sqrt, cos, ln, e^x
      const word = number && !far && /^(s[iq]|co|l[gno]|e[\^x(])$/.test(near + c) && near
      if (word) field.keystroke('Backspace Backspace')
      else if (gone && !near) field.keystroke('Backspace')
      const over = c === ' ' && !plain
      if (gone || word || over) for (let n = 0; n < 8 && top.contains(at()); n++) field.keystroke('Right')
      if (word) field.typedText(word)
      if (over) return e.preventDefault(), e.stopImmediatePropagation()
    }
    // ∫ 1/x dx: the dx stands under no line
    if (!flow && !back && c === 'd' && atEnd() && !written(cursor().previousElementSibling) && at().matches(PLACES) && !(open() && at().contains(open())) && /\\int/.test(field.latex())) {
      field.keystroke('Backspace')
      for (let n = 0; n < 8 && at().matches(PLACES) && !(open() && at().contains(open())); n++) field.keystroke('Right')
      field.typedText(' ')
    }
    if (!/^[=<>:;) ]$/.test(c)) return
    if (c === ' ') {
      // the upper end of a sum
      if (atEnd() && at().matches('.mq-to, .mq-to > *')) e.preventDefault(), flow && e.stopImmediatePropagation(), field.keystroke('Right')
      return
    }
    if (c === ')' && !open()) return
    for (let n = 0; n < 8 && atEnd() && at().matches(PLACES) && (c !== ')' || (open() && !at().contains(open()))); n++) field.keystroke('Right')
  }, true)
}

// Written the way it is said, for the calculator of physics: 80 m/s * 5 s, 1/2*2kg*(3m/s)^2, 6 km / 2 h, 1,6e-19 C and
// v0 = 5 m/s are what they look like, with no arrow to press. What "/", "^" and "_" opened ends by itself, as on one
// line of text. Who steps with an arrow or a press is left alone: then nothing ends until the next "/", "^" or "_".
// field.ate says that the last space only ended something and is not in the line.
const LETTER = /^\p{L}$/u
function flowing(el, field) {
  const box = el.querySelector('textarea')
  let mine = new Set() // the places that were opened by typing
  let opened = ''
  const cursor = () => el.querySelector('.mq-cursor')
  const place = () => cursor()?.parentElement
  const text = (n) => (n?.textContent || '').replace(/\u200b/g, '')
  const left = (n) => n?.previousElementSibling || null
  const blank = (n) => Boolean(n) && !n.classList.contains('mq-cursor') && !text(n).trim()
  const sign = (n) => Boolean(n?.classList.contains('mq-binary-operator')) || /^[=:;<>≤≥]$/.test(text(n))
  const kind = (b) => ['denominator', 'sup', 'sub'].find((k) => b?.classList.contains(`mq-${k}`)) || ''
  const forget = () => ((mine = new Set()), (opened = ''))
  const seen = () => {
    if (!opened) return
    const b = place()
    const k = kind(b)
    if (k && (opened === '/') === (k === 'denominator')) mine.add(b)
    opened = ''
  }
  // does this sign end the place the cursor stands in?
  function ends(b, c) {
    const k = kind(b)
    const has = text(b).trim()
    if (!k || !mine.has(b) || !has || cursor().nextElementSibling) return false
    if (/^[*·×=<>:;)/@]$/.test(c)) return true
    if (/^[+\-−]$/.test(c)) return !/^[+\-−]$/.test(has)
    if (c === '(' && derives(b)) return true
    if (k === 'denominator') {
      // 1/2(9,81 m/s²)t² is a half of what follows
      // and so is 1/2mv², but not 1/2π
      if (LETTER.test(c)) return has === '2' && c !== 'p' && c !== 'π' && text(b.parentElement.querySelector(':scope > .mq-numerator')).trim() === '1'
      if (c === '(') return /^\d+$/.test(has) && /^\d+$/.test(text(b.parentElement.querySelector(':scope > .mq-numerator')).trim())
      if (c !== ' ') return false
      // 1/2 m is half of m, and 6 km / 2 h waits for its h
      return !/\d$/.test(has) || /^[\d.,\s]+$/.test(text(b.parentElement.querySelector(':scope > .mq-numerator')))
    }
    if (c === ' ') return true
    // x_2(t): the bracket belongs to the function
    if (k === 'sub') return c === '^' || c === '_' || c === '(' || (LETTER.test(c) && /^\d+$/.test(has))
    // 10^3m, s^2m: a letter goes on behind the number. Not for e^2t.
    const base = left(b.closest('.mq-supsub'))
    return LETTER.test(c) && /^[-−]?\d+$/.test(has) && text(base) !== 'e'
  }
  const press = (key, n = 1) => field.keystroke(Array(n).fill(key).join(' '))
  // 230V∠30°/Z: the phasor is divided, not its 30°. In ∠π/6 the angle is.
  function turned() {
    let n = left(cursor())
    for (; n && /^[\d.,°]*$/.test(text(n).trim()); n = left(n));
    return text(n) === '∠'
  }
  // "/" behind a space divides all that stands before it, back to the last sign
  function divide() {
    let n = left(cursor())
    let gone = 0
    for (; blank(n); n = left(n)) gone++
    if (!n || (!gone && !turned())) return false
    let count = 0
    let room = 0
    for (; n && !sign(n); n = left(n)) blank(n) ? room++ : ((count += room + 1), (room = 0))
    if (!count) return false
    if (gone) press('Backspace', gone)
    press('Shift-Left', count)
    return true
  }
  // 3e8 and 1,6e-19, as calculators write it
  function tenTo() {
    let n = left(cursor())
    const minus = /^[-−]$/.test(text(n))
    if (minus) n = left(n)
    if (text(n) !== 'e' || !/^\d$/.test(text(left(n)))) return false
    press('Backspace', minus ? 2 : 1)
    field.typedText('*10^')
    opened = '^'
    seen()
    if (minus) field.typedText('-')
    return true
  }
  // v0 and mv0: the number of a name, not a factor. 5m2 stays as it is.
  function index() {
    const n = left(cursor())
    if (n?.nodeName !== 'VAR' || !LETTER.test(text(n)) || n.classList.contains('mq-operator-name')) return false
    let k = n
    while (k?.nodeName === 'VAR') k = left(k)
    if (/^[\d.,]$/.test(text(k)) || text(n) === 'e') return false
    field.typedText('_')
    opened = '_'
    seen()
    return true
  }

  // 1/2\m v^2 is half of it all, as 1/2mv^2
  function halved() {
    const [b, n] = [place(), left(cursor())]
    if (kind(b) !== 'denominator' || !mine.has(b) || cursor().nextElementSibling || !n?.matches('.mq-text-mode') || text(left(n)) !== '2' || left(left(n)) || text(b.parentElement.querySelector(':scope > .mq-numerator')).trim() !== '1') return
    const name = text(n)
    press('Shift-Left')
    press('Backspace')
    mine.delete(b)
    press('Right')
    field.write(`\\text{${name}}`)
  }

  box?.addEventListener('beforeinput', (e) => {
    field.ate = false
    const c = e.data
    if (c === '/' && el.querySelector('.mq-selection')) return (opened = c)
    if (e.isComposing || !c || c.length > 1 || el.querySelector('.mq-selection')) return
    if (el.querySelector('.mq-latex-command-input')) {
      if (/[A-Za-z]/.test(c)) return
      press('Tab') // \m ends at whatever is no letter
    }
    if (cursor()?.closest('.mq-text-mode')) return
    seen()
    halved()
    // solve(5 m = ½gt², t) and t^2, t > 0: a comma in front of a letter or a space is no decimal one, and stands behind it all
    if (/^[\p{L} −-]$/u.test(c) && text(left(cursor())) === ',' && mine.has(place()) && ['sup', 'denominator'].includes(kind(place()))) {
      press('Backspace')
      while (mine.has(place()) && !cursor().nextElementSibling) mine.delete(place()), press('Right')
      field.typedText(',')
    }
    let out = 0
    while (ends(place(), c) && out < 8) {
      mine.delete(place())
      press('Right')
      out++
    }
    const stop = () => (e.preventDefault(), true)
    if (c === ' ' && (out || (kind(place()) && !text(place()).trim()))) return (field.ate = stop())
    if (c === '²' || c === '³') return stop(), field.typedText(c === '²' ? '^2' : '^3'), press('Right')
    // v in km/h
    const last = left(cursor())
    if (c === ' ' && text(last) === 'n' && text(left(last)) === 'i' && left(left(last)) && left(left(last)).nodeName !== 'VAR') return stop(), press('Backspace', 2), field.cmd('\\to')
    // the result in another unit: 33/40 h @@ min
    if (c === '@' && text(last) === '@') return stop(), press('Backspace'), field.cmd('\\to')
    // 20 C°, 20 Cdeg and 20 degC are all 20 °C
    const word = (n, k) => (k ? word(left(n), k - 1) + text(n) : '')
    if (c === '°' && text(last) === 'C') return stop(), press('Backspace'), field.typedText('°C')
    if ((c === 'g' && word(last, 3) === 'Cde') || (c === 'C' && word(last, 3) === 'deg')) return stop(), press('Backspace', 3), field.typedText('°C')
    if (c === 'g' && word(last, 2) === 'de' && /[\d\s]$/.test(word(last, 3).slice(0, -2).replace(/\u00a0/g, ' '))) return stop(), press('Backspace', blank(left(left(last))) ? 3 : 2), field.typedText('°')
    if (c === '>' && /^[-−]$/.test(text(left(cursor())))) return stop(), press('Backspace'), field.cmd('\\to')
    // 4,7 kohm: the sign of the unit is on few keyboards
    const h = left(cursor())
    if (c === 'm' && text(h) === 'h' && text(left(h)) === 'o') return stop(), press('Backspace', 2), field.cmd('\\Omega')
    if (c === '/') divideName(el, field) || divide()
    else if (/^\d$/.test(c) && !tenTo()) index()
    if (/^[/^_]$/.test(c)) opened = c
  }, true)
  el.addEventListener('keydown', (e) => /^(Arrow|Home|End|Tab)/.test(e.key) && forget(), true)
  el.addEventListener('pointerdown', forget, true)
}
