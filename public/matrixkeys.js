// The keys inside a matrix of the calculator (public/calcui.js). The box draws it and grows it by itself, but its Tab in
// the last column always makes one more. Here a space is the next place in the row, at its end a new column; ";" the
// next row, at the end a new one; Tab goes through the places and then out behind it. Numbers keep both decimal marks.

const text = (n) => (n?.textContent || '').replace(/\u200b/g, '').trim()

// the place the cursor stands in, when it is no deeper than that (in a power or a fraction a space ends those first)
export const cellAt = (el) => {
  const at = el.querySelector('.mq-cursor')?.parentElement
  return at?.nodeName === 'TD' && at.closest('.mq-matrix') ? at : null
}

export const inside = (el) => Boolean(el.querySelector('.mq-cursor')?.closest('.mq-matrix'))

// one key at a time until the cursor is there
function go(field, el, there) {
  for (let n = 0; n < 200 && !there(el.querySelector('.mq-cursor')); n++) field.keystroke('Right')
}
const into = (field, el, cell) => go(field, el, (c) => c?.parentElement === cell)

// the row of a function in pieces that the cursor stands in, however deep
export const pieceAt = (el) => el.querySelector('.mq-cursor')?.closest('.mq-matrix-cases td')?.parentElement || null
// to the next piece, a new one behind the last
export function nextPiece(field, el) {
  const row = pieceAt(el)
  const below = row.nextElementSibling
  if (below) return into(field, el, below.firstElementChild)
  // the row grows at the cursor's own place only when it stands in the cell itself
  const cell = el.querySelector('.mq-cursor').closest('td')
  into(field, el, cell)
  if (text(row)) field.keystroke('Enter')
}

// -> was the key the matrix's? grew: it has a place more
export function press(field, el, key) {
  const cell = cellAt(el)
  if (!cell) return ''
  const row = cell.parentElement
  const next = cell.nextElementSibling
  const below = row.nextElementSibling
  const cases = Boolean(cell.closest('.mq-matrix-cases'))
  if (cases && key === ' ') return '' // 2 m/s t: a space means what it does in any line
  if (key === ' ') {
    if (next) return into(field, el, next), 'moved'
    if (!text(cell)) return 'moved'
    return field.keystroke('Tab'), 'grew'
  }
  if (key === ';') {
    if (below) return into(field, el, below.firstElementChild), 'moved'
    if (!text(row)) return 'moved'
    field.keystroke('Enter')
    return 'grew'
  }
  const on = next || below?.firstElementChild
  const all = cell.closest('.mq-matrix')
  on ? into(field, el, on) : go(field, el, (c) => !all.contains(c))
  return 'moved'
}
