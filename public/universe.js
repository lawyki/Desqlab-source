// Universe scale: how deep a zoom is, told in real sizes (Iterations, the button with the planet). A universe is about
// 10^61.7 Planck lengths wide and the card zooms to 10^290: past the Planck length a new universe begins inside it.
// Everything is worked out in powers of ten, so no depth is too small for a plain number.
//
//   scaleAt(depth)          depth: how many times closer, as a power of ten -> what to say (no DOM, tested in Node)
//   createScale(fig)        the card on the picture: { on(), toggle(), set(depth) }
import { setMath } from './texmath.js'

const KEY = 'desq-viz-scale' // '1': shown
const LY = Math.log10(9.4607e15) // metres in a light year
// how wide (a mountain: how high), in metres. The quark is what HERA leaves for it: a radius under 0.43 · 10^-18 m
// (arXiv:1611.03825). The forces: ħc / 10^16 GeV.
export const SIZES = [
  ['the visible universe', 8.8e26],
  ['our supercluster of galaxies', 4.9e24],
  ['our group of galaxies', 9.5e22],
  ['the Milky Way', 9.5e20],
  ['the Orion Nebula', 2.3e17],
  ['the way to the nearest star', 4e16],
  ['the Solar System out to Neptune', 9e12],
  ['the orbit of the Earth', 3e11],
  ['the Sun', 1.39e9],
  ['the Earth', 1.27e7],
  ['Mount Everest', 8.85e3],
  ['a blue whale', 28],
  ['a human', 1.7],
  ['a coin', 0.024],
  ['a grain of sand', 5e-4],
  ['the width of a hair', 8e-5],
  ['a red blood cell', 7.5e-6],
  ['a virus', 1e-7],
  ['a strand of DNA', 2e-9],
  ['an atom', 1.1e-10],
  ['the nucleus of a gold atom', 1.4e-14],
  ['a proton', 1.7e-15],
  ['the largest a quark could be', 8.6e-19],
  ['where three forces may meet', 2e-32],
  ['the Planck length', 1.616e-35],
].map(([name, m]) => ({ name, at: Math.log10(8.8e26 / m) })) // at: how deep it lies, from the universe of its own
export const LAP = SIZES.at(-1).at // from a universe to the Planck length
const UNIVERSE = Math.log10(8.8e26)
const NEAR = 0.15 // this close (1.4 times) it is "about the size of"

// a length 10^m metres in the unit people use for it: { num (LaTeX), unit }
export function lengthOf(m) {
  const [unit, by] = m >= LY - 0.5 ? ['light years', LY] : m >= 3 ? ['km', 3] : m >= 0 ? ['m', 0] : m >= -2 ? ['cm', -2] : m >= -3 ? ['mm', -3] : m >= -6 ? ['µm', -6] : m >= -10 ? ['nm', -9] : ['m', 0]
  const e = m - by
  let k = Math.floor(e)
  let d = Math.round(10 ** (e - k) * 10)
  if (d >= 100) {
    d = 10
    k++
  }
  const text = (v) => String(v).replace('.', ',')
  if (k >= -1 && k < 4) return { num: text(+(d * 10 ** (k - 1)).toPrecision(2)), unit }
  return { num: `${d === 10 ? '' : text(d / 10) + '\\times '}10^{${k}}`, unit }
}
export function scaleAt(depth) {
  const lap = Math.max(0, Math.floor(depth / LAP + 1e-9))
  const at = depth - lap * LAP
  // the thing nearest in size, whichever side it is on
  const { name, at: there } = SIZES.reduce((a, b) => (Math.abs(b.at - at) < Math.abs(a.at - at) ? b : a))
  const how = Math.abs(there - at) <= NEAR ? 'About the size of' : there < at ? 'Smaller than' : 'Larger than'
  return { lap, at, how, name, ...lengthOf(UNIVERSE - at) }
}

export const SCALE_ICON = '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="3.6"/><path d="M4.9 9.8C2.6 11.3 1.3 12.6 1.7 13.2c.6.9 4.2-.8 7.6-3.2s5.7-5.3 5.1-6.2c-.4-.6-2.2-.1-4.5 1.1"/></svg>'
const STEP = 26 // pixels of the tape for ten times

export function createScale(fig) {
  let shown = false
  try {
    shown = localStorage.getItem(KEY) === '1'
  } catch (e) {}
  let depth = 0
  let drawn = null
  let laps = null // the universe the names on the tape were made for
  let el = null
  const part = (name) => el.querySelector(`[data-u="${name}"]`)
  const say = (name, text) => {
    const p = part(name)
    if (p.dataset.en === text) return // (the page's language may have changed what stands there)
    p.dataset.en = text
    p.textContent = text
  }
  function build() {
    el = document.createElement('div')
    el.className = 'it-uni'
    el.setAttribute('role', 'group')
    el.setAttribute('aria-label', 'Universe scale')
    el.innerHTML = `<p class="it-uni-if" data-u="if"></p>
      <p class="it-uni-as"><span data-u="how"></span> <b data-u="name"></b></p>
      <p class="it-uni-m"><span data-u="num"></span> <span data-u="unit"></span></p>
      <div class="it-uni-tape" aria-hidden="true"><div class="it-uni-run"></div></div>`
    fig.append(el)
  }
  // the names of this universe, the end of the last one and the beginning of the next
  function names(lap) {
    laps = lap
    const run = el.querySelector('.it-uni-run')
    run.replaceChildren()
    for (let n = Math.max(0, lap - 1); n <= lap + 1; n++)
      SIZES.forEach((s, i) => {
        // (the Planck length and the universe that begins there are one place)
        if (!i && n) return
        const p = document.createElement('span')
        p.textContent = i === SIZES.length - 1 ? 'the Planck length, a new universe' : s.name
        p.style.top = `${((n - lap) * LAP + s.at) * STEP}px`
        run.append(p)
      })
    // the ticks go on past both ends
    run.style.setProperty('--from', `${(lap ? -LAP : 0) * STEP}px`)
    run.style.setProperty('--long', `${(lap ? 3 : 2) * LAP * STEP}px`)
  }
  function paint() {
    if (!shown) return el?.remove(), (el = null)
    if (!el) {
      build()
      drawn = laps = null
    }
    if (drawn === depth) return
    drawn = depth
    const s = scaleAt(depth)
    say('if', s.lap ? `Universe ${s.lap + 1}, inside a Planck length of the last one` : 'If the whole picture were the visible universe, this would be')
    say('how', s.how)
    say('name', s.name)
    setMath(part('num'), s.num)
    say('unit', s.unit)
    if (laps !== s.lap) names(s.lap)
    el.querySelector('.it-uni-run').style.transform = `translateY(${(-s.at * STEP).toFixed(2)}px)`
  }
  return {
    on: () => shown,
    toggle() {
      shown = !shown
      try {
        localStorage.setItem(KEY, shown ? '1' : '0')
      } catch (e) {}
      paint()
      return shown
    },
    set(d) {
      if (!Number.isFinite(d)) return
      depth = d
      paint()
    },
  }
}
