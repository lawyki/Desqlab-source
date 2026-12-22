// Lit cards (public/lit.css): the big backlit panels. A panel never moves and is never a button; the links, rows and
// the pill inside it are. Each lobby has a tone by rule, so it always wears the same colours:
//   base    the space's own colour (Mathematics azure, Physics pink-purple, university lobbies ultraviolet,
//           Assembly amber), a little deeper for each later lobby of an area;
//   light   the area's colour, a wash from the right with sharp facets over it (gold and coral are opaque: a
//           translucent gold over blue turns olive);
//   facet   one of five sets of shapes, turned by the lobby's place in its area.
import { areaList } from './icons.js'

const BASE = {
  math: ['#0a6ad8', '#0b84e8', '#0a7cf0', '#0a52e0', '#062f9a'],
  physics: ['#7a2fd6', '#9136df', '#a43dd4', '#6a24bf', '#300a62'],
  uni: ['#381591', '#4419a6', '#4f1fb6', '#2a0d72', '#12043c'],
  assembly: ['#f8cf55', '#f5c02a', '#efb515', '#e0a106', '#6b4a00'],
}
// colour, strength, opaque
const ACC = {
  cyan: ['#3fdcff', 0.55, false], azure: ['#46b8ff', 0.6, false], turquoise: ['#2fe3cf', 0.6, false], jade: ['#4fe6a8', 0.6, false],
  periwinkle: ['#aab0ff', 0.62, false], orchid: ['#f39ae6', 0.62, false], pink: ['#ff7ac8', 0.7, false], rose: ['#ff8fd2', 0.66, false],
  gold: ['#ffd65a', 1, true], gold2: ['#f5a800', 1, true], coral: ['#ff9e80', 1, true], coral2: ['#f2694f', 1, true], amberw: ['#fff1b8', 0.75, false],
}
const AREA = {
  algebra: ['cyan', 'azure'], trigonometry: ['turquoise', 'cyan'], geometry: ['jade', 'turquoise'], 'linear-algebra': ['periwinkle', 'azure'],
  calculus: ['gold', 'gold2'], discrete: ['orchid', 'periwinkle'], probability: ['coral', 'coral2'],
  foundations: ['turquoise', 'jade'], heat: ['coral', 'coral2'], mechanics: ['rose', 'pink'], electromagnetism: ['gold', 'gold2'], modern: ['jade', 'turquoise'],
}
const SPACE_ACC = { math: ['cyan', 'azure'], physics: ['rose', 'pink'], assembly: ['amberw', 'amberw'] }

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const rgba = (h, a) => `rgb(${rgb(h).join(' ')} / ${Math.round(a * 100) / 100})`
const mix = (a, b, t) => '#' + rgb(a).map((x, i) => Math.round(x + (rgb(b)[i] - x) * t).toString(16).padStart(2, '0')).join('')

// the tone of a lobby (or of a whole space when there is no lobby): what styleOf and artHtml draw from
export function toneOf(lobbyId, { space = 'math', uni = false } = {}) {
  const area = lobbyId ? areaList.find((a) => a.lobbies.includes(lobbyId)) : null
  const k = area ? area.lobbies.indexOf(lobbyId) : 0
  const sp = area?.space || space
  const b0 = uni ? BASE.uni : BASE[sp] || BASE.math
  const deep = b0[4]
  const step = uni ? k % 3 : Math.min(k, 6)
  const base = b0.slice(0, 4).map((c) => mix(c, deep, 0.07 * step))
  const [n1, n2] = (area && AREA[area.id]) || SPACE_ACC[sp] || SPACE_ACC.math
  return { space: sp, base, deep, a: ACC[n1][0], a2: ACC[n2][0], al: ACC[n1][1], solid: ACC[n1][2], facet: area ? (k * 2 + area.id.length) % 5 : 0, ink: sp === 'assembly' }
}

// the custom properties of a lit panel, for its style attribute
export function styleOf(t) {
  const { base: b, deep, a, a2, al, solid } = t
  const lt = mix(a, '#ffffff', solid ? 0.45 : 0.3)
  const wash = solid
    ? `linear-gradient(270deg, ${rgba(a2, 0.9)} 0%, ${rgba(a, 0.85)} 10%, rgb(255 244 214 / 0.42) 18%, rgb(255 255 255 / 0.12) 26%, transparent 36%)`
    : `linear-gradient(270deg, ${rgba(a2, al * 0.9)} 0%, ${rgba(a, al * 0.55)} 26%, transparent 62%)`
  return [
    `--g: linear-gradient(118deg, ${b[0]} 0%, ${b[1]} 34%, ${b[2]} 64%, ${b[3]} 100%)`,
    `--gl: linear-gradient(100deg, ${b[0]} 0%, ${b[2]} 45%, ${a} 85%, ${a2} 100%)`,
    `--wash: ${wash}`,
    `--s1: linear-gradient(150deg, ${rgba(a, solid ? 0.95 : Math.min(1, al + 0.25))}, ${rgba(a2, solid ? 0.9 : al)})`,
    `--s2: linear-gradient(160deg, ${rgba(lt, solid ? 0.75 : 0.5)}, ${rgba(a, 0.35)})`,
    `--s3: ${rgba(deep, 0.22)}`,
    `--s4: ${solid ? 'linear-gradient(140deg, rgb(255 255 255 / 0.14), rgb(255 255 255 / 0))' : `linear-gradient(140deg, ${rgba(a, 0.3)}, ${rgba(a, 0)})`}`,
    `--lit-a: ${a}`,
    `--lit-a2: ${a2}`,
    `--lit-b: ${b[1]}`,
    `--lit-deep: ${rgb(deep).join(' ')}`,
  ].join('; ')
}

// the art layer: the panel's own colour, corner light, the wash, five sharp shapes (the first carries the dots). They
// are one group (.lit-in) that the rounded edge cuts once: cut one by one, the base showed as a thin line along the
// edge of a panel whose far side is another colour.
export function artHtml(t) {
  return `<span class="lit-art f${t.facet}" aria-hidden="true"><span class="lit-in"><i class="w"></i><i class="s0"><i class="d"></i></i><i class="s1"></i><i class="s2"></i><i class="s3"></i><i class="s4"></i></span></span>`
}
export const litCls = (t) => `lit${t.solid ? ' lit-solid' : ''}${t.ink ? ' lit-ink' : ''}`
export const CHEV = '<svg class="lit-ch" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>'
