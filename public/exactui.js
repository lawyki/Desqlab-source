// The panel of Advanced precision in the Iterations tab (iterui.js), shown while Advanced is on: the switch, and a number
// to 330 digits (exact.js) with its closest fractions. The number is a point of the real axis or a part of a turn round
// the heart of the Mandelbrot set; one with an i in it is a point of the plane and has no fractions.
//
//   createExact({ el, id, formulaSrc, toast, heart(), far(), gpu(), home(), go(at, times), middle(), onMode, onMarks })
//     -> { on(), marks(), paint() }
//   heart(): is the heart in the picture? far(): how many times closer the picture goes; home(): half the height of
//   the whole picture; go(at, times): flies to a long place; middle(): { at, times } of the view now
//   marks(): [{ at, tex, kind }] for the picture

import * as C from './cplx.js'
import { exactly, onHeart, fractions, digits } from './exact.js'
import { fromFix, POS } from './deep.js'
import { formulaBox, advanced } from './vizui.js'
import { richTag, setRich, setMath } from './texmath.js'
import { dressSlider } from './slider.js'

const KEY = 'desq-viz-exact'
const FEW = 8 // fractions at first
const START = { axis: '-π/2', heart: '(√5 - 1)/2' }
const AT_HEART = 1e5 // closer to the edge of the heart no point leaves for a million steps: the picture is only black
const WAYS = { axis: 'On the real axis', heart: 'Round the heart' }

export function createExact({ el, id, formulaSrc, toast, heart, far, gpu, home, go, middle, onMode, onMarks }) {
  const st = { on: false, way: 'heart', src: { ...START }, close: 3, more: false }
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) || '{}')
    st.on = kept.on === true
    if (kept.way in WAYS) st.way = kept.way
    for (const w in WAYS) if (typeof kept[w] === 'string') st.src[w] = kept[w]
    if (kept.close >= 0) st.close = Math.round(kept.close)
  } catch (e) {}
  const keep = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ on: st.on, way: st.way, ...st.src, close: st.close }))
    } catch (e) {}
  }
  let now = null // the number in the field: { way, tree, t, at, list, whole, point }
  let shown = [] // what is marked in the picture

  el.setAttribute('aria-label', 'Advanced precision')
  el.innerHTML = `<div class="it-ex-head"><p class="it-q" id="${id}-name">Advanced precision</p><div class="seg it-pt-seg" role="radiogroup" aria-labelledby="${id}-name"><button type="button" role="radio" data-on="0">Off</button><button type="button" role="radio" data-on="1">On</button></div></div>
    <p class="it-explain">Slower, but finer and more exact: more points in each pixel, more steps where they are needed, and roots and π are never rounded.</p>
    <div class="it-ex-body">
      <p class="it-q">A number and the fractions closest to it</p>
      <div class="seg it-pt-seg" role="radiogroup" aria-label="Where the number is" data-r="ways">${Object.entries(WAYS).map(([w, name]) => `<button type="button" role="radio" data-way="${w}">${name}</button>`).join('')}</div>
      <div data-slot="num"></div>
      <div class="it-ex-list" role="group" aria-label="The closest fractions"></div>
      <p class="it-explain" data-r="say" role="status"></p>
      <label class="it-depth"><span class="it-q">How close to go</span><input type="range" min="0" max="12" step="1" aria-label="How close to go" /><output data-r="close"></output></label>
      <div class="viz-btns"><button type="button" class="btn" data-a="go">Go to the number</button><button type="button" class="btn" data-a="copy">Copy this place</button></div>
    </div>`
  const r = (name) => el.querySelector(`[data-r="${name}"]`)
  const list = el.querySelector('.it-ex-list')
  const slider = dressSlider(el.querySelector('input[type="range"]'))
  const wayNow = () => (st.way === 'heart' && heart() ? 'heart' : 'axis')
  const read = (src) => {
    const { tree, at } = exactly(src)
    // (e^(iπ) is −1 but for its last digits)
    const point = Math.abs(fromFix(at[1])) > 1e-300
    now = { tree, t: at[0], point, at: point ? at : null }
    return tree
  }
  const box = formulaBox({
    id,
    formulaSrc,
    prefix: 'c =',
    label: 'A number, worked out exactly',
    read,
    keys: [
      ['\\sqrt{x}', '\\sqrt{}', 6],
      ['\\frac{a}{b}', '\\frac{}{}', 6],
      ['\\pi', '\\pi ', 4],
      ['e^{x}', 'e^{}', 3],
    ],
    onChange: (fn, tree, src) => {
      read(src.replace(/^\s*\$|\$\s*$/g, ''))
      st.src[now.way = wayNow()] = src
      now.at ||= now.way === 'heart' ? onHeart(now.tree) : [now.t, 0n]
      const f = now.point ? { list: [], whole: false } : fractions(now.t, 16)
      now.whole = f.whole
      // (round the heart a whole turn is where it begins)
      now.list = f.list.filter((x) => now.way === 'axis' || (x.q > 1n && (!x.off || timesOf(x) < AT_HEART)))
      st.more = false
      shown = []
      keep()
      paintList()
      paintClose()
      onMarks()
    },
  })
  el.querySelector('[data-slot="num"]').replaceWith(box.el)

  const name = (f) => (f.q === 1n ? `${f.p}` : `${f.p}/${f.q}`).replace('-', '−')
  const small = (d) => {
    const e = Math.floor(Math.log10(d))
    return e > -3 ? C.fmtNum(d, 3) : `${C.fmtNum(d / 10 ** e, 1)} \\cdot 10^{${e}}`.replace('{-', '{−')
  }
  const placeOf = (f) => (now.way === 'heart' ? onHeart({ t: 'div', a: { t: 'num', v: Number(f.p), raw: null }, b: { t: 'num', v: Number(f.q), raw: null } }) : [(f.p << BigInt(POS)) / f.q, 0n])
  function paintList(chosen = -1) {
    const some = now.list.slice(0, st.more ? now.list.length : FEW)
    list.innerHTML = some.map((f, i) => `<button type="button" class="viz-chip" data-f="${i}" aria-pressed="${i === chosen}">${richTag(`$${name(f)}$`)}</button>`).join('') + (now.list.length > some.length ? '<button type="button" class="viz-chip" data-more="1">More</button>' : '')
    const f = now.list[chosen]
    setRich(
      r('say'),
      f && f.off && now.way === 'heart'
        ? `$${name(f)}$ is $${small(f.off)}$ away. The disc that grows there holds the points where $z$ goes round $${f.q}$ values.`
        : f && f.off
          ? `$${name(f)}$ is $${small(f.off)}$ away.`
          : now.point
            ? 'This is a point of the plane, so no fractions stand beside it. Go to the number shows it in the picture.'
            : now.whole
              ? 'This number is a fraction itself, so the list ends with it.'
              : 'Press a fraction to see it beside the number. Each one is closer than the one before.',
    )
  }
  function paintClose() {
    setMath(box.el.querySelector('.viz-fz'), wayNow() === 'heart' && !now?.point ? 't =' : 'c =')
    slider.max = String(Math.max(1, Math.floor(Math.log10(wayNow() === 'heart' && !now?.point ? Math.min(far(), AT_HEART) : far()) + 1e-9)))
    slider.value = String(Math.min(st.close, +slider.max))
    setMath(r('close'), `10^{${slider.value}}\\times`)
  }
  function paint() {
    el.hidden = !advanced.on
    el.classList.toggle('on', st.on)
    const pick = (attr, v) =>
      el.querySelectorAll(`[data-${attr}]`).forEach((b) => {
        const on = b.dataset[attr] === v
        b.setAttribute('aria-checked', String(on))
        b.tabIndex = on ? 0 : -1
      })
    pick('on', st.on ? '1' : '0')
    const way = wayNow()
    pick('way', way)
    r('ways').hidden = !heart()
    paintClose()
    if (st.on && !el.hidden && now?.way !== way) box.set(st.src[way])
  }
  function setOn(on) {
    if (on === st.on) return
    st.on = on
    keep()
    paint()
    onMode()
  }
  function setWay(w) {
    st.way = w
    keep()
    paint()
  }
  // to the number: as close as the slider says. To a fraction: as close as shows both
  const timesOf = (f) => {
    const to = placeOf(f)
    return Math.max(1, home() / (2.2 * Math.hypot(fromFix(to[0] - now.at[0]), fromFix(to[1] - now.at[1]))))
  }
  // (a number of fifty digits would cover the picture)
  const label = () => {
    const tex = C.toTex(now.tree)
    return tex.length < 48 ? tex : now.point ? C.fmtComplex(...now.at.map((v) => fromFix(v)), 6) : C.fmtNum(fromFix(now.t), 6)
  }
  function visit(i) {
    const f = now?.list[i]
    if (!now?.at) return
    let times = 10 ** +slider.value
    if (f?.off) {
      times = timesOf(f)
      if (times > far()) return toast?.(gpu() ? 'The picture does not go that close with this rule.' : 'That is closer than the processor can draw. Turn on GPU to go on.')
      shown = [{ at: placeOf(f), tex: name(f), kind: 'by' }]
    } else shown = []
    shown.push({ at: now.at, tex: now.whole && i >= 0 ? name(f) : label(), kind: 'it' })
    paintList(i)
    go(now.at, times)
    onMarks()
  }
  async function copy() {
    const { at, times } = middle()
    const places = Math.min(325, Math.ceil(Math.log10(times)) + 6)
    const [x, y] = at.map((v) => digits(v, places))
    try {
      await navigator.clipboard.writeText(`${x} ${y[0] === '-' ? '-' : '+'} ${y.replace('-', '')}i`)
      toast?.('Copied: the middle of the picture, with every digit it has. Paste it into the search to come back.')
    } catch (e) {
      toast?.('Copying did not work.')
    }
  }
  el.addEventListener('click', (e) => {
    const d = e.target.closest('button')?.dataset
    if (!d) return
    if (d.on) setOn(d.on === '1')
    else if (d.way) setWay(d.way)
    else if (d.f) {
      visit(+d.f)
      list.querySelector(`[data-f="${d.f}"]`)?.focus({ preventScroll: true })
    } else if (d.more) {
      st.more = true
      paintList(+(list.querySelector('[aria-pressed="true"]')?.dataset.f ?? -1))
      list.querySelector(`[data-f="${FEW}"]`)?.focus({ preventScroll: true })
    } else if (d.a === 'go') visit(-1)
    else if (d.a === 'copy') copy()
  })
  el.addEventListener('keydown', (e) => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
    const b = e.target.closest('[role="radio"]')
    if (!d || !b) return
    e.preventDefault()
    const all = [...b.parentElement.querySelectorAll('button')]
    const to = all[(all.indexOf(b) + d + all.length) % all.length]
    to.click()
    to.focus()
  })
  slider.addEventListener('input', () => {
    st.close = +slider.value
    setMath(r('close'), `10^{${slider.value}}\\times`)
    keep()
  })
  let was = advanced.on
  advanced.boxes.add(() => {
    paint()
    // (Advanced turned off takes this with it, and back on brings it back)
    if (was !== advanced.on && st.on) onMode()
    was = advanced.on
  })
  return {
    on: () => st.on && advanced.on,
    off: () => setOn(false),
    // (a mark at the heart says nothing in another picture)
    marks: () => (st.on && advanced.on && now?.way === wayNow() ? shown : []),
    paint,
  }
}
