// The line icons that app.js draws: 16px, 1.6px stroke, round caps, currentColor (style.css .ic). The icons of the
// fixed markup (header, sidebar, ribbon, tab bar) are inline in index.html, in the same style. Every status icon sits
// next to a word; an icon alone is only for the sidebar, theme and close buttons, which have an aria-label.
export const ICONS = {
  plus: '<path d="M8 3v10M3 8h10"/>',
  info: '<circle cx="8" cy="8" r="5.5"/><path d="M8 7.2v3.5M8 5.2v.1"/>',
  back: '<path d="M10 3.5 5.5 8 10 12.5"/>',
  next: '<path d="M6 3.5 10.5 8 6 12.5"/>',
  grade: '<path d="M2.5 12a5.5 5.5 0 0 1 11 0M8 12l2.5-3.5"/>',
  lock: '<rect x="4" y="7" width="8" height="6" rx="1"/><path d="M5.5 7V5.5a2.5 2.5 0 0 1 5 0V7"/>',
  revert: '<path d="M5.6 2.8 2.8 5.6l2.8 2.8"/><path d="M3 5.6h6.2a3.8 3.8 0 0 1 0 7.6H5.5"/>',
  close: '<path d="m4 4 8 8M12 4l-8 8"/>',
  timer: '<circle cx="8" cy="8.5" r="5"/><path d="M8 6v2.5l1.8 1.2M6.5 2h3"/>',
  copy: '<rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M3.5 10.5h-1v-8h8v1"/>',
  ok: '<path d="M3 8.5 6.5 12 13 4.5"/>',
  list: '<path d="M2.5 4h11M2.5 8h11M2.5 12h7"/>',
  warn: '<path d="M8 3 14 13H2zM8 7v2.5M8 11.2v.1"/>',
  exam: '<rect x="3" y="2.5" width="10" height="11" rx="1.5"/><path d="M5.5 6h5M5.5 8.5h5M5.5 11h3"/>',
  // the command palette and Settings (public/palette.js): one recognisable picture per kind of action
  task: '<path d="M4 2.5h5.5L12 5v8.5H4z"/><path d="M9.5 2.5V5H12M6 8h4M6 10.5h2.5"/>',
  newTask: '<path d="M9 13.5H4v-11h5.5L12 5v3.5"/><path d="M9.5 2.5V5H12M12 10.5v4M10 12.5h4"/>',
  set: '<rect x="2.5" y="5" width="9" height="8.5" rx="1.5"/><path d="M5 2.5h7a1.5 1.5 0 0 1 1.5 1.5v7"/>',
  newSet: '<rect x="2.5" y="5" width="9" height="8.5" rx="1.5"/><path d="M5 2.5h7a1.5 1.5 0 0 1 1.5 1.5v4M7 7.25v4M5 9.25h4"/>',
  home: '<path d="M2.5 7.2 8 2.8l5.5 4.4V13a.5.5 0 0 1-.5.5H9.5v-4h-3v4H3a.5.5 0 0 1-.5-.5z"/>',
  lobbies: '<rect x="2.5" y="2.5" width="4.5" height="4.5" rx="1"/><rect x="9" y="2.5" width="4.5" height="4.5" rx="1"/><rect x="2.5" y="9" width="4.5" height="4.5" rx="1"/><rect x="9" y="9" width="4.5" height="4.5" rx="1"/>',
  map: '<path d="M2.5 4.2 6 2.8l4 1.6 3.5-1.4v8.8L10 13.2l-4-1.6-3.5 1.4zM6 2.8v8.8M10 4.4v8.8"/>',
  plug: '<path d="M6 2.5v3M10 2.5v3M4.5 5.5h7v2a3.5 3.5 0 0 1-7 0zM8 11v2.5"/>',
  sliders: '<path d="M2.5 4.5h6.5M12 4.5h1.5M2.5 11.5H4M7 11.5h6.5"/><circle cx="10.5" cy="4.5" r="1.5"/><circle cx="5.5" cy="11.5" r="1.5"/>',
  sort: '<path d="M4.5 3v10M2.5 11l2 2 2-2M9 4h4.5M9 7h3.5M9 10h2.5"/>',
  share: '<path d="M8 9.5v-7M5 5.5l3-3 3 3M5 7.5H3.5v6h9v-6H11"/>',
  download: '<path d="M8 2.5v8M5 7.5l3 3 3-3M3 13.5h10"/>',
  steps: '<path d="M3 4.5h1.2M3 8h1.2M3 11.5h1.2M6.5 4.5h6.5M6.5 8h6.5M6.5 11.5h4"/>',
  check: '<circle cx="8" cy="8" r="5.5"/><path d="m5.5 8.2 1.8 1.8 3.2-3.6"/>',
  typeset: '<path d="M4 2.5h8M8 2.5v11M6 13.5h4"/>',
  pdf: '<path d="M4 2.5h5.5L12 5v8.5H4z"/><path d="M9.5 2.5V5H12M6 11h4M8 6.5v4.5M6.5 9.5 8 11l1.5-1.5"/>',
  lean: '<path d="M8 2.5 13 5v6l-5 2.5L3 11V5z"/><path d="m5.8 8 1.5 1.5L10.5 6.5"/>',
  space: '<path d="M2.5 5.5h9M9.5 3l2.5 2.5-2.5 2.5M13.5 10.5h-9M6.5 8 4 10.5 6.5 13"/>',
  doc: '<path d="M3.5 2.5h9v11h-9z"/><path d="M5.5 5h5M5.5 7.5h5M5.5 10h3"/>',
  heading: '<path d="M4 3v10M11 3v10M4 8h7"/>',
  timer: '<circle cx="8" cy="8.5" r="5"/><path d="M8 6v2.5l1.8 1.2M6.5 2h3"/>',
  up: '<path d="M8 13V3M3.5 7.5 8 3l4.5 4.5"/>',
  down: '<path d="M8 3v10M3.5 8.5 8 13l4.5-4.5"/>',
  drive: '<path d="M6 2.5h4l3.5 6-2 3.5h-7l-2-3.5z"/><path d="M6 2.5 9.5 8.5h4M10 2.5 4.5 12M2.5 8.5h7"/>',
  sync: '<path d="M13 6.5A5 5 0 0 0 3.6 5M3 9.5a5 5 0 0 0 9.4 1.5M13 3v3.5H9.5M3 13V9.5h3.5"/>',
  sidebar: '<rect x="2" y="3" width="12" height="10" rx="2"/><path d="M6 3v10"/>',
  history: '<path d="M2.5 8a5.5 5.5 0 1 0 1.6-3.9M2.5 2.5v2.5H5M8 5v3.2l2 1.3"/>',
  retry: '<path d="M13 8a5 5 0 1 1-1.5-3.6M13 2.5v2.5h-2.5"/>',
  bell: '<path d="M8 2.5a3.5 3.5 0 0 0-3.5 3.5v2.2L3.3 10.6h9.4L11.5 8.2V6A3.5 3.5 0 0 0 8 2.5zM6.6 12.5a1.5 1.5 0 0 0 2.8 0"/>',
  review: '<path d="M13 8a5 5 0 1 1-1.5-3.6M13 2.5v2.5h-2.5M8 5.5V8l1.6 1"/>',
  progress: '<path d="M3 13V8M8 13V3M13 13V6"/>',
  viz: '<circle cx="8" cy="8" r="5.5"/><path d="M8 2.5v11M2.5 8h11"/><circle cx="10.4" cy="5.6" r=".9"/>',
  planes: '<rect x="2" y="4" width="5" height="8" rx="1"/><rect x="9" y="4" width="5" height="8" rx="1"/><path d="M6 8h4M8.5 6.5 10 8l-1.5 1.5"/>',
  trash: '<path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 9h5.8l.6-9"/>',
  search: '<circle cx="7" cy="7" r="4.25"/><path d="m10.2 10.2 3.3 3.3"/>',
  print: '<path d="M4.5 6V2.5h7V6M4.5 11.5h-2v-5h11v5h-2M4.5 9.5h7v4h-7z"/>',
  arrange: '<rect x="1.75" y="2.75" width="12.5" height="10.5" rx="2.6"/><circle cx="6" cy="5.6" r=".85"/><circle cx="6" cy="8" r=".85"/><circle cx="6" cy="10.4" r=".85"/>',
  keyboard: '<rect x="1.5" y="4" width="13" height="8" rx="1.5"/><path d="M4 6.5h.1M6.5 6.5h.1M9 6.5h.1M11.5 6.5h.1M5 9.5h6"/>',
  templates: '<path d="M3 3.5h4v4H3zM9 3.5h4v4H9zM3 9.5h4v3H3zM9 9.5h4v3H9z"/>',
  table: '<rect x="2.5" y="3" width="11" height="10" rx="1.5"/><path d="M2.5 6.5h11M6.5 3v10"/>',
  figure: '<path d="M2.5 13.5h11M4 13.5 10.5 4M10.5 4v4.5h-3"/><circle cx="10.5" cy="4" r="1"/>',
  code: '<path d="M5.5 5 2.5 8l3 3M10.5 5l3 3-3 3M9 3.5l-2 9"/>',
  scroll: '<path d="M8 2.5v11M5.5 5 8 2.5 10.5 5M5.5 11 8 13.5l2.5-2.5"/>',
  sun: '<circle cx="8" cy="8" r="3"/><path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1"/>',
  moon: '<path d="M13 9.5A5.5 5.5 0 0 1 6.5 3 5.5 5.5 0 1 0 13 9.5z"/>',
  system: '<rect x="2" y="3" width="12" height="8.5" rx="1.5"/><path d="M6 13.5h4M8 11.5v2"/>',
  lang: '<path d="M2.5 4h6.5M5.75 2.5V4M4 4c.5 2.4 2 4.2 4.5 5.2M7.5 4c-.5 2.4-2 4.2-4.5 5.2M9 13.5 11.25 8l2.25 5.5M9.7 11.8h3.1"/>',
  focus: '<path d="M2.5 6V4a1.5 1.5 0 0 1 1.5-1.5h2M10 2.5h2A1.5 1.5 0 0 1 13.5 4v2M13.5 10v2a1.5 1.5 0 0 1-1.5 1.5h-2M6 13.5H4A1.5 1.5 0 0 1 2.5 12v-2"/>',
  sheet: '<path d="M4 2.5h6l2.5 2.5v8.5H4zM6.5 7h3.5M6.5 9.5h3.5"/>',
  twoSpaces: '<path d="M2.5 9v2.5h4.5V9M9 9v2.5h4.5V9M5 5.5h6"/>',
  target: '<circle cx="8" cy="8" r="5.5"/><circle cx="8" cy="8" r="2.5"/><path d="M8 8h.01"/>',
  user: '<circle cx="8" cy="5.5" r="2.5"/><path d="M3 13.5a5 5 0 0 1 10 0"/>',
  signout: '<path d="M6.5 13.5h-3v-11h3M10 5l3 3-3 3M13 8H6.5"/>',
  signin: '<path d="M9.5 2.5h3v11h-3M6 5l3 3-3 3M9 8H2.5"/>',
  shield: '<path d="M8 2.5 13 4.5v3.5c0 3-2.2 5-5 5.5-2.8-.5-5-2.5-5-5.5V4.5z"/>',
  book: '<path d="M8 4.5c-1.5-1.2-3.5-1.5-5.5-1.5v9.5c2 0 4 .3 5.5 1.5 1.5-1.2 3.5-1.5 5.5-1.5V3c-2 0-4 .3-5.5 1.5zM8 4.5v9"/>',
  github: '<circle cx="4.5" cy="4" r="1.5"/><circle cx="4.5" cy="12" r="1.5"/><circle cx="11.5" cy="6" r="1.5"/><path d="M4.5 5.5v5M11.5 7.5c0 2-3 2-7 3"/>',
  layout: '<rect x="2.5" y="2.5" width="11" height="11" rx="1.5"/><path d="M6 2.5v11M6 7h7.5"/>',
  pen: '<path d="M10.5 3 13 5.5 6 12.5H3.5V10z"/>',
  size: '<path d="M2 12.5 5.5 3.5 9 12.5M3.2 9.4h4.6M10 12.5l2-5 2 5M10.7 10.8h2.6"/>',
  motion: '<path d="M2.5 8c1.5-3 3-3 4.5 0s3 3 4.5 0M13.5 5v6"/>',
  numbers: '<path d="M4 4.5 5.5 3v10M9 5a2 2 0 1 1 3.5 1.3L9 13h4"/>',
  palette: '<rect x="2.5" y="3.5" width="11" height="9" rx="1.5"/><path d="m4.5 6 1.5 1.5L4.5 9M7.5 9.5h4"/>',
}

// an icon as markup: decorative (aria-hidden), the word next to it says what it is
export const ic = (name, cls = '') => `<svg class="ic${cls ? ' ' + cls : ''}" viewBox="0 0 16 16" aria-hidden="true" focusable="false">${ICONS[name] || ''}</svg>`

import { LOBBY_DRAWING, AREA_DRAWING, UNI_LOBBIES, drawn } from './lobbyicons.js'

// areas: each has its own colour and symbol (public/areas.css .a-<area>), carried by its lobbies everywhere: the tile,
// the tinted card, the header band, the sidebar group. lobbies/areas.json names the areas and their lobbies; the app
// reads it at start (setAreas), and the list below is the same, so a tile is right before that file has loaded.
// University (purple) lobbies keep their area's symbol and turn purple (.uni). .a-none: no area. Status colours (ok,
// warn, err) are never area colours.
export const AREAS = {
  algebra: { glyph: '<i>x</i><sup>2</sup>', text: 'x²' },
  trigonometry: { glyph: '<i>θ</i>', text: 'θ' },
  geometry: { glyph: '△', text: '△' },
  'linear-algebra': { glyph: '<span class="vec">v</span>', text: 'v' },
  calculus: { glyph: '∫', text: '∫' },
  discrete: { glyph: '∴', text: '∴' },
  probability: { glyph: '<i>P</i>', text: 'P' },
  foundations: { glyph: '±', text: '±' },
  heat: { glyph: '<i>Q</i>', text: 'Q' },
  mechanics: { glyph: '<span class="vec">F</span>', text: 'F' },
  electromagnetism: { glyph: 'Ω', text: 'Ω' },
  modern: { glyph: '<i>γ</i>', text: 'γ' },
}
export const AREA_OF_LOBBY = {
  numbers: 'algebra', 'algebra-1': 'algebra', 'algebra-2': 'algebra', 'algebra-3': 'algebra', 'abstract-algebra': 'algebra',
  'trig-1': 'trigonometry', 'trig-2': 'trigonometry', 'complex-analysis': 'trigonometry',
  'plane-geometry': 'geometry', 'analytic-geometry': 'geometry', 'space-geometry': 'geometry', topology: 'geometry',
  vectors: 'linear-algebra', matrices: 'linear-algebra', 'linear-algebra-proper': 'linear-algebra',
  'calculus-1': 'calculus', 'calculus-2': 'calculus', 'real-analysis': 'calculus', multivariable: 'calculus', 'differential-equations': 'calculus',
  proof: 'discrete', 'number-theory': 'discrete', combinatorics: 'discrete', 'sequences-finance': 'discrete', 'number-theory-deep': 'discrete',
  probability: 'probability', 'probability-theory': 'probability',
  measurement: 'foundations', 'energy-heat': 'heat',
  'motion-forces': 'mechanics', 'energy-momentum': 'mechanics', 'rotation-gravitation': 'mechanics', waves: 'mechanics',
  electricity: 'electromagnetism', electromagnetism: 'electromagnetism', light: 'electromagnetism', modern: 'modern',
}
// areas.json as loaded (the map draws from it); it also fills AREA_OF_LOBBY for lobbies added since
export let areaList = []
export function setAreas(list) {
  if (!Array.isArray(list)) return
  areaList = list
  for (const a of list) for (const id of a.lobbies || []) if (AREAS[a.id]) AREA_OF_LOBBY[id] = a.id
}
export const AREA_GLYPH = { none: '≡' }
export const areaOf = (lobbyId) => AREA_OF_LOBBY[lobbyId] || 'none'
// the symbol as text (a title, a label) and as markup for a tile (safe: fixed strings only)
export const glyphOf = (lobbyId) => AREAS[areaOf(lobbyId)]?.text || AREA_GLYPH.none
// (a lobby with its own drawing, public/lobbyicons.js, shows that)
export const glyphHtml = (lobbyId) => LOBBY_DRAWING[lobbyId] ? drawn(LOBBY_DRAWING[lobbyId], UNI_LOBBIES.has(lobbyId) ? 'uni' : '') : `<span class="g">${AREAS[areaOf(lobbyId)]?.glyph || AREA_GLYPH.none}</span>`
export const areaGlyphHtml = (areaId) => `<span class="g">${AREAS[areaId]?.glyph || AREA_GLYPH.none}</span>`

// An area's own icon, for the area heads of the map and the cards (lobbyicons.js), or its symbol while it has none
export const areaIconHtml = (areaId) => (AREA_DRAWING[areaId] ? drawn(AREA_DRAWING[areaId], 'area') : areaGlyphHtml(areaId))
// a lobby's card and band: its own drawing, or its area's icon while it has none
export const lobbyIconHtml = (lobbyId) => (LOBBY_DRAWING[lobbyId] ? glyphHtml(lobbyId) : areaIconHtml(areaOf(lobbyId)))
