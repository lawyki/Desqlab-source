// A sign in a tile (∂, ħ, ∑, ¶) stands in the middle by what is drawn of it. A font centers a letter's box, so ∂ stood too
// high and ¶ too low, each by its own amount and by another in each font.
const TILES = '.asm-tile, #task-tile, #set-tile'
let pen = null
// the tile of a page has one size and one font: asking for its style again would lay the page out in the middle of opening
const known = new Map()
const keyOf = (el, text) => (el.id ? `${el.parentElement?.className}|${el.id}|${el.className}|${text}` : '')
// how far the ink of `text` is from the middle of its line (px): right and down are positive
export function inkOff(m) {
  const base = (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2
  return {
    x: (m.actualBoundingBoxRight - m.actualBoundingBoxLeft - m.width) / 2,
    y: base - (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2,
  }
}
export function balance(root = document) {
  const found = [...root.querySelectorAll(TILES)]
  // read first, then write
  const pads = found.map((el) => {
    const text = el.textContent.trim()
    if (!text || el.firstElementChild) return ''
    const key = keyOf(el, text)
    if (known.has(key)) return known.get(key)
    const cs = getComputedStyle(el)
    pen ||= document.createElement('canvas').getContext('2d')
    pen.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
    const m = pen.measureText(text)
    if (m.fontBoundingBoxAscent === undefined) return ''
    const { x, y } = inkOff(m)
    // room on one side moves the middle by half of it
    const side = (v) => `${Math.max(0, 2 * v).toFixed(2)}px`
    const pad = `${side(-y)} ${side(x)} ${side(y)} ${side(-x)}`
    if (key) known.set(key, pad)
    return pad
  })
  found.forEach((el, i) => (el.style.padding = pads[i]))
}
if (typeof document !== 'undefined') document.fonts?.addEventListener?.('loadingdone', () => {
  known.clear()
  balance()
})
