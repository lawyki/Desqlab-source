// The empty places of what a key wrote into a formula box: \frac{d}{d}\left(\right) has two, after the lower d and in the
// brackets. The box marks its empty blocks itself; beside a d, an arrow or a sign an empty side is known by its neighbours.
const text = (n) => (n?.textContent || '').replace(/\u200b/g, '')
const has = (n, c) => Boolean(n?.classList.contains(c))
const LETTER = /^\p{L}$/u

// does the cursor stand in an empty place?
function here(el) {
  const c = el.querySelector('.mq-cursor')
  const block = c?.parentElement
  if (!block || has(block, 'mq-root-block')) return behindInt(c)
  const [a, b] = [c.previousElementSibling, c.nextElementSibling]
  // both ends of an integral may stay empty: then it has none
  if (!a && !b) return true
  if (has(block, 'mq-denominator')) return !b && text(a) === 'd' && !a.previousElementSibling && text(block.parentElement.querySelector('.mq-numerator')).startsWith('d')
  const sign = (n) => /^[→=]$/.test(text(n)) && !has(n, 'mq-non-leaf') // an empty \vec{} is an arrow too
  if ((!a && sign(b)) || (!b && sign(a))) return Boolean(block.closest('.mq-large-operator, .mq-non-leaf')) && !has(block, 'mq-paren')
  return behindInt(c)
}
// ∫ ▢ d▢
function behindInt(c) {
  if (!c) return false
  const [a, b] = [c.previousElementSibling, c.nextElementSibling]
  if (has(a, 'mq-int') && text(b) === 'd') return true
  if (text(a) !== 'd' || LETTER.test(text(b))) return false
  for (let n = a.previousElementSibling; n; n = n.previousElementSibling) if (has(n, 'mq-int')) return true
  return false
}
const spot = (el) => {
  const c = el.querySelector('.mq-cursor')
  return c && [c.parentElement, c.previousElementSibling, c.nextElementSibling]
}
const same = (a, b) => a && b && a.every((x, i) => x === b[i])

// moves the cursor to the next empty place. -> was there one? If not, it stays where it was.
export function nextPlace(field, el) {
  let at = spot(el)
  for (let n = 1; at && n < 200; n++) {
    field.keystroke('Right')
    const to = spot(el)
    if (here(el)) return true
    if (!to || same(at, to)) {
      while (--n > 0) field.keystroke('Left')
      return false
    }
    at = to
  }
  return false
}
// writes it and puts the cursor into its first empty place, or behind it
export function write(field, el, tex) {
  if (!/\{\}|\\begin\{|\\left[(|]\\right|\\to\}|\{=/.test(tex)) return field.write(tex)
  const root = el.querySelector('.mq-root-block')
  const marks = (root.querySelector('.mq-cursor')?.parentElement || root).children
  const count = [...marks].filter((n) => !has(n, 'mq-cursor')).length
  field.write(tex)
  // back over what was written, one thing at a time, and then forward to its first place
  const block = el.querySelector('.mq-cursor')?.parentElement
  const now = [...(block?.children || [])].filter((n) => !has(n, 'mq-cursor')).length
  for (let i = count; i < now; i++) field.keystroke('Shift-Left')
  field.keystroke('Left')
  if (!here(el)) nextPlace(field, el)
}
