// Pictures under a graph (public/graphui.js): pasted, dropped or chosen, they lie under the squares in the axes' own
// numbers, so a curve can be drawn over a photo. A press selects one, and only then it moves under the hand, or the
// paper could not be moved where a picture lies. What a picture is and where it is kept: public/pictures.js.
import { MAX_PICTURES } from './figure.js'
import { addPicture, picturesIn } from './pictures.js'

const p6 = (v) => Number(Number(v).toPrecision(6)) + 0
const CORNERS = [[0, 0], [1, 0], [1, 1], [0, 1]] // left or right, bottom or top
const fileOf = (data) => picturesIn(data)[0]

// c: what the graph builder lends: { root, stage, panel, pap, list(), note(what), takeBack(), say(text, bad), draw(), step(axis), known: the
// addresses by name (a Map), full(), focus(), gone(): the window is closed, taken(): another thing is selected no more }
export function pictures(c) {
  let sel = -1
  const loaded = new Map() // name -> the picture as the browser holds it
  const imageOf = (src) => {
    if (loaded.has(src)) return loaded.get(src)
    const address = c.known.get(src)
    if (!address) return null
    const img = new Image()
    loaded.set(src, img)
    img.onload = () => c.draw()
    img.src = address
    return img
  }
  const X = (v) => c.pap.X(v)
  const Y = (v) => c.pap.Y(v)
  const cornersOf = (q) => CORNERS.map(([i, j]) => [X(q.x + i * q.w), Y(q.y + j * q.h)])

  // ---- in: into the middle of what is free, or where it was dropped
  async function add(file, at = null) {
    if (c.list().length >= MAX_PICTURES) return c.say('A graph holds at most 4 pictures.', true)
    c.say('Adding the picture …')
    let got
    try {
      got = await addPicture(file)
    } catch (e) {
      return c.gone() || c.say(e.message, true)
    }
    if (c.gone()) return
    c.known.set(got.src, got.address)
    const { l, r, t, b } = c.pap.box
    const k = Math.min(1, (0.62 * (r - l)) / got.w, (0.62 * (b - t)) / got.h)
    const [px, py] = at || [(l + r) / 2, (t + b) / 2]
    const [w, h] = [got.w * k, got.h * k]
    const [x, y] = [c.pap.x(px - w / 2), c.pap.y(py + h / 2)]
    c.note()
    c.list().push({ src: got.src, x: p6(x), y: p6(y), w: p6(c.pap.x(px + w / 2) - x), h: p6(c.pap.y(py - h / 2) - y), o: 1 })
    if (c.full()) return c.takeBack(), c.say('This graph is full. Place it in the answer and start another one.', true)
    c.say('Pull the picture into place. A corner makes it larger or smaller.')
    select(c.list().length - 1)
    c.focus()
  }
  function choose() {
    const el = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif' })
    el.addEventListener('change', () => el.files[0] && add(el.files[0]))
    el.click()
  }
  const onPaste = (e) => {
    const file = fileOf(e.clipboardData)
    // (words copied from a page or a document can bring a picture of themselves along)
    if (!file || (e.clipboardData.getData('text/plain') && e.target.closest?.('input, textarea, [contenteditable]'))) return false
    e.preventDefault()
    e.stopImmediatePropagation()
    add(file)
    return true
  }
  const overIt = (e) => {
    if (![...(e.dataTransfer?.types || [])].includes('Files')) return
    e.preventDefault()
    e.stopPropagation()
    e.dataTransfer.dropEffect = 'copy'
  }
  c.root.addEventListener('dragenter', overIt)
  c.root.addEventListener('dragover', overIt)
  c.root.addEventListener('drop', (e) => {
    overIt(e)
    const file = fileOf(e.dataTransfer)
    if (!file) return
    const q = c.stage.getBoundingClientRect()
    add(file, [e.clientX - q.left, e.clientY - q.top])
  })

  // ---- the hand
  const under = (p) => c.list().findLastIndex((q) => p.x >= q.x && p.x <= q.x + q.w && p.y >= q.y && p.y <= q.y + q.h)
  function select(k) {
    if (k === sel) return
    sel = k
    if (k >= 0) c.taken()
    panel()
    c.draw()
  }
  // what the press takes hold of, only of the selected one: a corner, or the whole of it
  function hold(p, touch) {
    const q = c.list()[sel]
    if (!q) return null
    const at = cornersOf(q).findIndex(([x, y]) => Math.hypot(x - p.px, y - p.py) < (touch ? 22 : 12))
    if (at >= 0) return { kind: 'pic', corner: at }
    return under(p) === sel ? { kind: 'pic' } : null
  }
  // free: not from square to square; for a corner: the sides change apart from each other
  function pull(d, p, free) {
    const q = c.list()[sel]
    d.pic ??= { ...q }
    const [w, was] = [d.pic, [q.x, q.y]]
    const by = (axis) => (free ? p[axis] - d.p[axis] : Math.round((p[axis] - d.p[axis]) / c.step(axis)) * c.step(axis))
    if (d.corner == null) return Object.assign(q, { x: p6(w.x + by('x')), y: p6(w.y + by('y')) }), was
    const [i, j] = CORNERS[d.corner]
    const [fx, fy] = [w.x + (1 - i) * w.w, w.y + (1 - j) * w.h] // the corner across stays
    let [kx, ky] = [((p.x - fx) * (i ? 1 : -1)) / w.w, ((p.y - fy) * (j ? 1 : -1)) / w.h]
    if (!free) kx = ky = (kx + ky) / 2
    const least = [24 / Math.abs(X(w.w) - X(0)), 24 / Math.abs(Y(w.h) - Y(0))]
    if (free) (kx = Math.max(kx, least[0])), (ky = Math.max(ky, least[1]))
    else kx = ky = Math.max(kx, ...least)
    const [nw, nh] = [w.w * kx, w.h * ky]
    Object.assign(q, { x: p6(i ? fx : fx - nw), y: p6(j ? fy : fy - nh), w: p6(nw), h: p6(nh) })
    return null
  }
  function remove() {
    if (!c.list()[sel]) return false
    c.note()
    c.list().splice(sel, 1)
    select(-1)
    c.focus()
    return true
  }
  function nudge(by, fine) {
    const q = c.list()[sel]
    if (!q) return false
    c.note('nudge-pic')
    q.x = p6(q.x + by[0] * c.step('x') * (fine ? 0.1 : 1))
    q.y = p6(q.y + by[1] * c.step('y') * (fine ? 0.1 : 1))
    c.draw()
    return true
  }

  // ---- what can be said about the selected one
  function panel() {
    const q = c.list()[sel]
    c.panel.innerHTML = q ? `<b><span>Picture</span></b><label class="gr-check"><span>Faded</span><input type="range" min="0" max="85" step="5" value="${Math.round((1 - q.o) * 100)}" data-pic="o"></label><button type="button" class="gr-sw gr-word" data-pic="bin"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5M7 7v3.5M9 7v3.5"/></svg><span>Remove</span></button>` : ''
  }
  c.panel.addEventListener('input', (e) => {
    if (e.target.dataset.pic !== 'o') return
    e.stopPropagation()
    c.note('pic-o')
    c.list()[sel].o = p6(1 - e.target.value / 100)
    c.draw()
  })
  c.panel.addEventListener('click', (e) => e.target.closest('[data-pic="bin"]') && remove())

  return {
    add, choose, onPaste, under, select, hold, pull, nudge, remove,
    get selected() { return sel >= 0 },
    at: () => [c.list()[sel].x, c.list()[sel].y],
    // a step back can take the selected one away
    reset: () => ((sel = -1), panel()),
    // slip: how far it still has to glide
    scene: (slip) => c.list().map((q, k) => {
      const s = k === sel && slip ? slip : [0, 0]
      return { img: imageOf(q.src), x: q.x + s[0], y: q.y + s[1], w: q.w, h: q.h, o: q.o ?? 1, on: k === sel }
    }),
  }
}
