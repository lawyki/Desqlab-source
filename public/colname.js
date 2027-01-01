// The name of a column, "t^2 (s^2)", as it stands on the graph: the quantity as maths and the unit with real powers. Both
// ways of writing it are in the HTML, and the switch in Settings (html.dq-plain-names, public/calc.css) says which shows.

import * as S from './sheet.js'
import { mathHtml } from './texmath.js'
import { raised } from './minitex.js'

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export { raised as unitText }
export function nameHtml(name) {
  const { q, u } = S.quantity(name)
  const tex = S.texQuantity(q)
  const maths = (/^\\text/.test(tex) ? esc(q) : mathHtml(tex)) + (u ? ` <span class="nm-u">(${esc(raised(u))})</span>` : '')
  return `<span class="nm" translate="no"><span class="nm-tex">${maths}</span><span class="nm-txt">${esc(name)}</span></span>`
}
// for a list that holds only letters
export const namePlain = (name) => raised(name)

export const NAMES_KEY = 'desq-names-maths' // '0': as they were typed
export const plainNames = () => {
  try {
    return localStorage.getItem(NAMES_KEY) === '0'
  } catch {
    return false
  }
}
export const applyNames = () => document.documentElement.classList.toggle('dq-plain-names', plainNames())
