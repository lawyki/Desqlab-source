// Highlighting and copying in the text of a task (.selectable), with the computer's own ways: drag, double click,
// Ctrl+C, the right button. Nothing else on the site can be highlighted (polish.css).
// In a data table the cells between the two ends are taken as a block, as in a spreadsheet: the browser would take every
// cell on the way, whole rows of them. Its own selection stays underneath, unseen, so its menu still offers Copy.
import { copyData } from './edithistory.js'
import { cellText, tableText } from './statement.js'

const el = (n) => (n?.nodeType === 1 ? n : n?.parentElement)
const home = (n) => el(n)?.closest('.selectable')
const cellOf = (n) => el(n)?.closest('td, th')

// the block between two cells of one table, or null
function blockOf(a, b) {
  const table = a?.closest('.dq-data table')
  if (!table || a === b || !table.contains(b)) return null
  const at = (c) => [c.parentElement.rowIndex, c.cellIndex]
  const [[r1, c1], [r2, c2]] = [at(a), at(b)]
  const rows = [...table.rows].slice(Math.min(r1, r2), Math.max(r1, r2) + 1).map((r) => [...r.cells].slice(Math.min(c1, c2), Math.max(c1, c2) + 1))
  return { table, rows }
}

// the short view of long data has a "…" in it: a block across that means the numbers it stands for as well
function blockText({ table, rows }) {
  const whole = rows[0].some((c) => c.classList.contains('dots')) && table.closest('.dq-data').querySelector('.dq-data-scroll table')
  if (!whole) return rows.map((r) => r.map(cellText).join('\t')).join('\n')
  const columns = rows.map((r) => r[0].parentElement.rowIndex)
  return tableText(whole).split('\n').map((l) => l.split('\t')).map((r) => columns.map((c) => r[c]).join('\t')).join('\n')
}

// a selection that is more than one table: { text, html }
export function taskCopy(fragment) {
  const box = document.createElement('div')
  box.append(fragment)
  if (box.querySelector('.dq-data-scroll')) for (const n of box.querySelectorAll('.dq-peek')) n.remove()
  for (const n of box.querySelectorAll('button, svg, .dq-data-count')) n.remove()
  // the marking guidelines stand in columns, with no space between them in the page
  for (const n of box.querySelectorAll('.gd-part, .gd-p, .gd-one > .gd-name')) if (n.textContent) n.after(' ')
  const { html } = copyData(box.cloneNode(true))
  for (const table of box.querySelectorAll('table')) {
    const lines = [...table.rows].map((r) => Object.assign(document.createElement('div'), { textContent: [...r.cells].map(cellText).join('\t') }))
    table.replaceWith(...lines)
  }
  return { text: copyData(box).text.trim(), html }
}

export function init() {
  let picked = null
  const show = (block) => {
    if (!block && !picked) return
    const now = new Set(block?.rows.flat())
    for (const c of picked?.rows.flat() || []) if (!now.has(c)) c.classList.remove('picked')
    for (const c of now) c.classList.add('picked')
    if (picked?.table !== block?.table) {
      picked?.table.classList.remove('picking')
      block?.table.classList.add('picking')
    }
    picked = block
  }
  const read = () => {
    const s = getSelection()
    return !home(s.anchorNode) || s.isCollapsed ? null : s // isCollapsed last: it lays the page out, and this runs at each key
  }
  document.addEventListener('selectionchange', () => {
    const s = read()
    if (!s) return show(null)
    // past the last cell of a row the end is in the row itself: the block stays as it was
    if (picked?.table.contains(s.anchorNode) && picked.table.contains(s.focusNode) && !cellOf(s.focusNode)) return
    show(blockOf(cellOf(s.anchorNode), cellOf(s.focusNode)))
  })

  let down = null
  document.addEventListener('pointerdown', (e) => {
    down = [e.clientX, e.clientY]
    // a press anywhere else ends it (the browser keeps it over a place that can't be highlighted), and so does one on
    // the table of a block: what the browser has selected there is more than one sees, and it would be carried off
    const s = e.button === 2 || e.shiftKey ? null : read()
    if (s && (home(s.anchorNode) !== home(e.target) || (cellOf(e.target) && e.pointerType === 'mouse'))) s.removeAllRanges()
  }, true)
  // three clicks on a number: that cell, not the start of the next one as well
  document.addEventListener('mousedown', (e) => {
    const cell = e.detail > 2 && e.button === 0 && cellOf(e.target)?.closest('.selectable :is(td, th)')
    if (!cell) return
    e.preventDefault()
    getSelection().selectAllChildren(cell)
  })
  // the end of a drag over the text is not a press on what lies there
  document.addEventListener('click', (e) => {
    if (!down || !e.detail || !home(e.target) || !read() || Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) return
    e.preventDefault()
    e.stopPropagation()
  }, true)

  document.addEventListener('copy', (e) => {
    const s = read()
    if (!s || !e.clipboardData || e.target.matches?.('input, textarea')) return
    e.preventDefault()
    if (picked) return e.clipboardData.setData('text/plain', blockText(picked))
    const { text, html } = taskCopy(s.getRangeAt(0).cloneContents())
    e.clipboardData.setData('text/plain', text)
    e.clipboardData.setData('text/html', html)
  })
}
