// A place on the graph gives its number to the box that is being written in: pointed at, the number stands faintly in the
// box, and a press writes it there. Which place it is says the graph builder (`offering` in graphui.js).
import { mathHtml } from './texmath.js'
import { raised } from './minitex.js'

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const WORDS = '.cs-name' // a name takes a number only once it is a formula
const NOT = '[data-c="f"], [type="range"], [type="checkbox"], [type="file"]'

// a unit as the formula box writes it: m/s² is a fraction with a power
export function unitTex(unit) {
  if (!/^[A-Za-zµμΩ°][A-Za-zµμΩ°·*/^\d²³()⁻¹−-]*$/.test(unit || '')) return ''
  const up = (s) => s.replace(/[²³]/g, (d) => `^${'²³'.indexOf(d) + 2}`).replace(/⁻/g, '^-').replace(/¹/g, '1').replace(/\^\(?([−-]?\d+)\)?/g, (_, n) => `^{${n.replace('−', '-')}}`).replace(/[·*]/g, '\\cdot ').replace(/[()]/g, '')
  const [top, ...rest] = unit.split('/')
  return rest.length ? `\\frac{${up(top)}}{${rest.map(up).join('\\cdot ')}}` : up(top)
}

// the box that is being written in, or null. root: the graph builder; field(el): the formula box of one of its rows
export function boxNow(root, field) {
  const el = document.activeElement
  if (!el || el === document.body) return null
  const math = el.closest('.gr-mf')
  if (math && root.contains(el)) return field(math) && { math, field: field(math) }
  if (!el.matches('input:not([type]), input[type="text"], textarea') || el.matches(NOT) || el.readOnly || el.disabled) return null
  if (el.matches(WORDS) && !el.value.startsWith('=')) return null
  if (root.contains(el)) {
    // names, letters and units take no number
    if (/^[xy][lu]$/.test(el.dataset.a || '') || el.matches('.gr-namebox')) return null
    return { input: el, all: el.dataset.own !== 'eq' && !el.value.startsWith('=') }
  }
  // beside a table its cells and boxes take the number too
  const table = root.closest('.cas')
  return table?.contains(el) && el.closest('.cs-scroll, .cs-line, .cs-data') ? { input: el, all: !el.value.startsWith('=') && !el.name } : null
}

// Does the formula lack something at the cursor? A press on the graph never writes into one that is finished:
// 12 - t would become 12 - t3 by a press on a crossing
export function wants(box) {
  if (box.input) return true
  const at = box.math.querySelector('.mq-cursor')
  if (!at) return false
  if (box.math.querySelector('.mq-selection')) return true
  let before = at.previousElementSibling
  while (before && !before.textContent.replace(/[\u200b\s]/g, '')) before = before.previousElementSibling
  return !before || before.matches('.mq-binary-operator') || /[-+−·*/=<>≤≥,;(]$/.test(before.textContent.trim())
}

// at: { v: '−2,47' the number as it is read, plain: the same with a point, unit }
export function put(box, at) {
  if (box.input) {
    const el = box.input
    if (box.all) el.value = at.v
    else el.setRangeText(at.v, el.selectionStart, el.selectionEnd, 'end')
    el.dispatchEvent(new Event('input', { bubbles: true }))
    if (!el.closest('.cs-scroll')) el.dispatchEvent(new Event('change', { bubbles: true }))
    return
  }
  const units = Boolean(box.math.querySelector('.dq-unit'))
  const cursor = box.math.querySelector('.mq-cursor')
  const before = cursor?.previousElementSibling
  const tex = at.plain + (units && at.unit ? unitTex(at.unit) : '')
  box.field.write(at.plain.startsWith('-') && before ? `\\left(${tex}\\right)` : tex)
}

// the number in the box before the press: over what it takes the place of, or right behind the cursor
export function createGhost() {
  let el = null
  const hide = () => {
    el?.remove()
    el = null
  }
  return {
    hide,
    show(box, at) {
      const host = box.input ? box.input.parentElement : box.math.closest('.gr-line')
      if (!host?.isConnected) return hide()
      if (el?.parentElement !== host) {
        hide()
        el = document.createElement('span')
        el.className = 'gr-ghost'
        el.translate = false
        el.setAttribute('aria-hidden', 'true')
        host.append(el)
      }
      const units = box.math?.querySelector('.dq-unit') && at.unit
      const html = mathHtml(at.plain) + (units ? `<span class="gr-u">${esc(raised(at.unit))}</span>` : '')
      if (el.said !== html) el.innerHTML = el.said = html
      if (box.input) {
        const i = box.input
        el.classList.toggle('all', box.all)
        Object.assign(el.style, { left: `${i.offsetLeft}px`, top: `${i.offsetTop}px`, width: box.all ? `${i.offsetWidth}px` : '', height: `${i.offsetHeight}px`, transform: i.style.transform })
        if (!box.all) el.style.left = `${i.offsetLeft + i.offsetWidth - el.offsetWidth - 4}px`
        return
      }
      const cursor = box.math.querySelector('.mq-cursor')
      const [h, c] = [host.getBoundingClientRect(), (cursor || box.math).getBoundingClientRect()]
      const last = !cursor?.nextElementSibling && !cursor?.parentElement.closest('.mq-non-leaf')
      const left = Math.min(c.left - h.left + (last ? 3 : -8), host.clientWidth - el.offsetWidth - 2)
      const top = last && left >= c.left - h.left ? c.top - h.top + (c.height - el.offsetHeight) / 2 : c.bottom - h.top + 2
      el.classList.toggle('under', !(last && left >= c.left - h.left))
      Object.assign(el.style, { left: `${Math.max(0, left)}px`, top: `${top}px`, width: '', height: '', transform: '' })
    },
  }
}
