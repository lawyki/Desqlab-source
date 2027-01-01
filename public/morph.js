// Pages that open out of what was pressed (public/morph.css). The browser draws the move (view transitions) from two
// still pictures, so nothing is laid out on the way.
// Also here: no browser zoom, and no select-all outside a writing area.

const $ = (s, el = document) => el.querySelector(s)
const still = () => document.documentElement.classList.contains('dq-still') || matchMedia('(prefers-reduced-motion: reduce)').matches
const HOLD = 250 // ms: the longest a page may keep the move waiting

// ---- One way of moving for every page that comes without a card (AGENTS.md, "One motion"). It comes from where its door
// is: a tab or a place further on from the right, one before it from the left; deeper in from the right, and back out from
// the left. In the sidebar, where the places stand under each other, from below or above. The page is there at once and
// whole; what is in it only comes the last few pixels, so nothing waits for it and no white hole opens.
let landed = false
let hushed = 0 // until when the browser has shown a move of its own (a swipe back)
const OUT = 'cubic-bezier(0.16, 1, 0.3, 1)' // --out
// what never moves: the panels that fill the page to its edges and their pictures, and what is fixed to the window
const PANEL = '.hello, .hero, .aband, .pg-band'
const STAYS = '.band-art, .lit-art, .task-bar, .ribbon, .sr-only, .meover, .rich-text-editor-toolbar-root'
function partsOf(el, out = []) {
  for (const c of el.children) {
    // an editor that has not put its symbol bar on the page yet: whatever holds the bar must not have been moving, or a
    // busy Chromium goes on placing the bar by it after the move (mathwait.mjs)
    if (c.matches(STAYS) || (c.matches('.editor-host') && !c.querySelector('.rich-text-editor-toolbar-root'))) continue
    const r = c.getBoundingClientRect()
    if (!r.width || !r.height || r.bottom < 0 || r.top > innerHeight) continue
    if (c.matches(`${PANEL}, .editor-host`) || c.querySelector(`:is(${PANEL}, .editor-host, .rich-text-editor-toolbar-root)`)) partsOf(c, out)
    else out.push(c)
  }
  return out
}
let sliding = []
// the parts of el come (x, y) pixels to their places
export function slide(el, x = 0, y = 0) {
  for (const a of sliding) a.cancel()
  sliding = []
  if (!el || still() || document.hidden) return
  for (const c of partsOf(el)) {
    sliding.push(c.animate([{ opacity: 0.6 }, {}], { duration: 120, easing: 'linear' }))
    if (x || y) sliding.push(c.animate([{ translate: `${x}px ${y}px` }, { translate: '0px 0px' }], { duration: 340, easing: OUT }))
  }
}
function placeNow() {
  const p = api?.where() || {}
  const bar = [...document.querySelectorAll(phone() ? '#tb-cap > [data-tb]' : '#side-nav [data-nav]')]
  const i = bar.findIndex((a) => a.classList.contains('on'))
  return { view: p.view, depth: depth(p), at: i < 0 ? bar.length : i }
}
export function land(el = document.querySelector('.main > :is(.view, .editor-view):not(.hidden)')) {
  landed = true
  const quiet = !el || busy || still() || document.hidden || performance.now() < hushed || !document.documentElement.classList.contains('dq-went')
  // the frame's own turn comes after the page is drawn and before it is shown: its parts are new by then
  if (land.waits) return
  land.waits = true
  const from = placeNow() // called before the page is changed
  requestAnimationFrame(() => {
    land.waits = false
    const now = placeNow()
    if (quiet || !el.isConnected || el.classList.contains('hidden')) return
    const deep = Math.sign(now.depth - from.depth)
    const beside = !deep ? Math.sign(now.at - from.at) : 0
    const far = phone() ? 22 : 12
    if (deep || phone()) slide(el, (deep || beside) * far)
    else slide(el, 0, beside * far)
  })
}
// the browser has shown the way back itself (a finger from the edge): a second move on top of it would be one too many
export const hush = () => (hushed = performance.now() + 500)

// The first page may land in parts (motion.css). From then on every page comes in one piece.
function settleIn() {
  const went = () => {
    document.documentElement.classList.add('dq-went')
    for (const k of ['pointerdown', 'keydown']) removeEventListener(k, went, true)
  }
  for (const k of ['pointerdown', 'keydown']) addEventListener(k, went, { capture: true, passive: true })
  // counted from when the page is seen (the opening picture, index.html)
  const seen = () => (document.documentElement.classList.contains('opening') ? setTimeout(seen, 100) : setTimeout(went, 2500))
  seen()
}

// ---- what the move's pictures wear (--vt-…), kept on the pictures themselves (::view-transition) and not on the page's
// root: on the root every element of the page inherits them, and each move had the whole page styled again, twice
let wearing = null
function wear() {
  if (wearing) return wearing
  try {
    const sheet = new CSSStyleSheet()
    sheet.replaceSync(':root::view-transition {}')
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]
    wearing = sheet.cssRules[0].style
  } catch {
    wearing = document.documentElement.style // an older browser
  }
  return wearing
}

// ---- the thing on the page that stands for a place
const shown = (el) => {
  if (!el || !el.getClientRects().length) return false
  const r = el.getBoundingClientRect()
  return r.bottom > 0 && r.top < innerHeight && r.width > 0
}
const esc = (s) => (window.CSS?.escape ? CSS.escape(s) : String(s).replace(/"/g, '\\"'))
const first = (sels) => {
  for (const s of sels) for (const el of document.querySelectorAll(s)) if (shown(el)) return el
  return null
}
// the page's own head, when the page is that place
function ownHead(p) {
  if (!p) return null
  if (p.view === 'lobby') return first(['#lobby-view:not(.hidden) #lobby-body .aband'])
  if (p.view === 'set') return first(['#set-view:not(.hidden) #set-next', '#set-view:not(.hidden) .set-head-box'])
  return null
}
// a card, row or tile that leads to the place
function doorTo(p) {
  if (!p) return null
  if (p.view === 'lobby' && p.topic) {
    const k = esc(p.lobby + '/' + p.topic)
    return first([`#lobby-view:not(.hidden) #lt-${esc(p.topic)}`, `#lobby-view:not(.hidden) [data-rail-topic="${esc(p.topic)}"]`, `.lobby-card [data-lobby-topic="${k}"]`, `[data-lobby-topic="${k}"]`])
  }
  if (p.view === 'lobby') return first([`#lobbies-view:not(.hidden) .lobby-card[data-lobby="${esc(p.lobby)}"]`, `.lobby-card[data-lobby="${esc(p.lobby)}"]`, `[data-map-lobby="${esc(p.lobby)}"]`, `[data-open-lobby="${esc(p.lobby)}"]`])
  if (p.view === 'set') {
    const id = esc(p.set)
    const el = first([`#lobby-view:not(.hidden) [data-lopen="${id}"]`, `#home-body [data-open-set="${id}"]`, `.lobby-card [data-set="${id}"]`])
    return el?.closest('.lvset, .quest, .lobby-card') || el
  }
  return null
}
const same = (a, b) => !!a && !!b && a.view === b.view && (a.lobby || '') === (b.lobby || '') && (a.topic || '') === (b.topic || '') && (a.set || '') === (b.set || '')
// how deep a place is: Today and the pages are the ground, then a lobby, a topic, a set
const depth = (p) => (!p ? 0 : p.view === 'set' ? 3 : p.view === 'lobby' ? (p.topic ? 2 : 1) : p.view === 'task' ? 4 : 0)

// The panel's own paint (a lit panel's is in --g) and corners, worn by its box under the two pictures. All four corners:
// on a phone a lobby's head is square at the top and round at its foot.
const corners = (cs) => ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'].map((k) => (parseFloat(cs[`border${k}Radius`]) || 0) + 'px').join(' ')
// Everything about a panel is read here in one go, before anything is written: a write in between makes the browser work
// out the style of the whole page again at the next read.
function look(el) {
  const cs = getComputedStyle(el)
  const lit = el.classList.contains('lit') && !!cs.getPropertyValue('--lit-a').trim()
  // a row on a lit panel is glass or nothing at all: laid under its own picture it would be there twice
  const bg = /^rgba\(|\/|transparent/.test(cs.backgroundColor) ? '' : cs.backgroundColor
  const img = cs.backgroundImage && cs.backgroundImage !== 'none' ? cs.backgroundImage : ''
  const m = $('#main')
  const shadow = m?.contains(el) && cs.boxShadow !== 'none' ? cs.boxShadow : ''
  return { fill: lit ? cs.getPropertyValue('--g').trim() : bg && [img, bg].filter(Boolean).join(', '), r: corners(cs), shadow, at: shadow && place(el.getBoundingClientRect()) }
}
function carry(it, root, arriving) {
  wear().setProperty(arriving ? '--vt-r-to' : '--vt-r', it.r)
  if (!arriving) {
    wear().setProperty('--vt-fill', it.fill || 'transparent')
    root.classList.toggle('dq-vt-bare', !it.fill)
  } else {
    // the arriving panel's colour takes over at once, under the old picture that still covers it. A row has none: what
    // lies under it is its lobby's panel, and a colour that stayed until the end went out like a lamp
    root.classList.toggle('dq-vt-bare-to', !it.fill)
    if (!root.classList.contains('dq-vt-bare')) wear().setProperty('--vt-fill', it.fill || 'transparent')
  }
}

// ---- the light round the travelling panel is the panel's real shadow: an empty box of its size and corners wears it and
// has its own two pictures (dq-light), which only scale and fade. Never paint a second light: two are never the same.
let lampEl = null
function lamp(it) {
  lampOff()
  if (!it?.shadow) return
  lampEl = document.createElement('i')
  lampEl.className = 'dq-lamp'
  lampEl.setAttribute('aria-hidden', 'true')
  Object.assign(lampEl.style, { boxShadow: it.shadow, borderRadius: it.r, ...it.at })
  $('#main').append(lampEl)
}
// where a box on the screen is in the page that scrolls
function place(r) {
  const m = $('#main')
  const { x, y, w, h } = snap(r)
  const o = m.getBoundingClientRect()
  return { left: x - o.left - m.clientLeft + m.scrollLeft + 'px', top: y - o.top - m.clientTop + m.scrollTop + 'px', width: w + 'px', height: h + 'px' }
}
function lampAt(r) {
  if (lampEl) Object.assign(lampEl.style, place(r))
}
function lampOff() {
  lampEl?.remove()
  lampEl = null
}

// ---- the travelling panel's size as a scale. The browser would animate width and height on the page's own thread: busy
// for a few frames, the panel stops and then snaps into place. A scale, with the pictures inside scaled back, runs beside
// the page. The steps are worked out ahead.
const EASE = [0.35, 0.05, 0.1, 1] // morph.css: the panel's move. It sets off gently, so a late first frame is no jump
function bezier([x1, y1, x2, y2]) {
  const at = (a, b, t) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3
  return (x) => {
    let lo = 0
    let hi = 1
    for (let i = 0; i < 30; i++) {
      const m = (lo + hi) / 2
      if (at(x1, x2, m) < x) lo = m
      else hi = m
    }
    return at(y1, y2, (lo + hi) / 2)
  }
}
const ease = bezier(EASE)
let ran = [] // the steps of the move that runs
let arrived = null // the panel the move lands on
const HERO = (part) => `::view-transition-${part}(dq-hero)`
const LAMP = '::view-transition-group(dq-light)'
// the page draws a box from whole pixel to whole pixel; a picture is drawn wherever it is told. Told the same whole
// pixels, the text of the last frame is the text of the page; told the half pixels of the layout, it is soft and hops
const snap = (r) => {
  const d = window.devicePixelRatio || 1
  const at = (v) => Math.round(v * d) / d
  return { x: at(r.left), y: at(r.top), w: at(r.right) - at(r.left), h: at(r.bottom) - at(r.top) }
}
function glide(vt) {
  const root = document.documentElement
  const all = document.getAnimations ? document.getAnimations() : []
  // (a finished step holds its last picture for good: left over from the move before, it stands in for this one's place)
  for (const a of ran) a.cancel()
  ran = []
  const ua = all.find((a) => a.effect?.pseudoElement === HERO('group') && a.effect.getKeyframes().some((k) => k.width))
  if (!ua) return
  const from = ua.effect.getKeyframes().find((k) => k.width && k.height && k.transform)
  const lampUa = all.filter((a) => a.effect?.pseudoElement === LAMP)
  const { duration } = ua.effect.getComputedTiming()
  const start = ua.startTime
  ua.cancel()
  const cs = getComputedStyle(root, HERO('group'))
  // the box is as big as the page draws it: whole pixels
  const land = arrived?.isConnected ? snap(arrived.getBoundingClientRect()) : null
  const whole = (v, to) => (to && Math.abs(v - to) < 1 ? to : v)
  const W = whole(parseFloat(cs.width), land?.w)
  const H = whole(parseFloat(cs.height), land?.h)
  const w0 = parseFloat(from?.width)
  const h0 = parseFloat(from?.height)
  let m0
  let m1
  try {
    m0 = new DOMMatrix(from.transform === 'none' ? undefined : from.transform)
    m1 = new DOMMatrix(cs.transform === 'none' ? undefined : cs.transform)
  } catch {
    return
  }
  const plain = (m) => m.is2D && Math.abs(m.a - 1) < 1e-6 && Math.abs(m.d - 1) < 1e-6 && !m.b && !m.c
  // anything but a plain move and resize (a page zoomed or turned) keeps the browser's own animation
  if (!(W > 0 && H > 0 && w0 > 0 && h0 > 0 && duration > 0 && plain(m0) && plain(m1))) {
    const plainly = root.animate({ width: [w0 + 'px', W + 'px'], height: [h0 + 'px', H + 'px'], transform: [m0.toString(), m1.toString()] }, { pseudoElement: HERO('group'), duration, easing: `cubic-bezier(${EASE})`, fill: 'both' })
    ran.push(plainly)
    return
  }
  // read where the move's pictures see them (they may be kept on the root or on ::view-transition itself)
  const vs = getComputedStyle(root, '::view-transition')
  const four = (k) => vs.getPropertyValue(k).trim().split(/\s+/).map(parseFloat).filter((n) => n >= 0)
  const r0 = four('--vt-r').length === 4 ? four('--vt-r') : [27, 27, 27, 27]
  const r1 = four('--vt-r-to').length === 4 ? four('--vt-r-to') : r0
  const N = 30
  // Both pictures always cover the panel: they grow and shrink with it, and no bare strip shows beside them. A row has no
  // paint of its own, so it only follows the width.
  // On a phone a low card becomes a page ten times as tall: covering that blew its words up to giants. There the picture
  // keeps to the width too, and the panel's own paint goes on under it.
  const tall = Math.max(h0 / w0 / (H / W), H / W / (h0 / w0)) > 2
  const cover = (bare, a, b) => (tall || root.classList.contains(bare) ? a : Math.max(a, b))
  // the steps for a panel that ends at (x1, y1) with the size w1 x h1
  const steps = (x1, y1, w1, h1) => {
    const group = []
    const old = []
    const fresh = []
    const pair = []
    for (let i = 0; i <= N; i++) {
      const p = ease(i / N)
      // the last stretch of the curve moves less than half a pixel: there the panel is already exactly in place, so the
      // last frames show the pictures unscaled, as sharp as the page that follows them
      const near = (a, b) => (Math.abs(a - b) < 0.5 ? b : a)
      const sx = near(w0 + (w1 - w0) * p, w1) / w1
      const sy = near(h0 + (h1 - h0) * p, h1) / h1
      const r = r0.map((a, k) => a + (r1[k] - a) * p)
      const by = (s) => r.map((v) => v / s + 'px').join(' ')
      group.push({ offset: i / N, transform: `translate(${near(m0.e + (x1 - m0.e) * p, x1)}px, ${near(m0.f + (y1 - m0.f) * p, y1)}px) scale(${sx}, ${sy})` })
      const o = cover('dq-vt-bare', (sx * w1) / w0, (sy * h1) / h0)
      const n = cover('dq-vt-bare-to', sx, sy)
      old.push({ offset: i / N, transform: `scale(${o / sx}, ${o / sy})` })
      fresh.push({ offset: i / N, transform: `scale(${n / sx}, ${n / sy})` })
      // the corners are cut inside the scaled box: drawn wider and taller there, they come out round
      pair.push({ offset: i / N, borderRadius: `${by(sx)} / ${by(sy)}` })
    }
    return { group, old, new: fresh, 'image-pair': pair }
  }
  const opts = (pseudoElement) => ({ pseudoElement, duration, easing: 'linear', fill: 'both' })
  // the browser knows the whole pixel the panel lands on (m1); from there on it is followed by how far it moves
  const off = land ? { x: m1.e - land.x, y: m1.f - land.y } : null
  const end = { x: m1.e, y: m1.f, w: land ? land.w : W, h: land ? land.h : H }
  const kf = steps(end.x, end.y, end.w, end.h)
  const run = (keyframes, pseudo) => {
    const a = root.animate(keyframes, opts(pseudo))
    if (start != null) a.startTime = start
    ran.push(a)
    return a
  }
  const anims = ['group', 'old', 'new', 'image-pair'].map((part) => [part, run(kf[part], HERO(part))])
  const box = { width: [W + 'px', W + 'px'], height: [H + 'px', H + 'px'] }
  run(box, HERO('group'))
  run({ width: [w0 + 'px', w0 + 'px'], height: [h0 + 'px', h0 + 'px'] }, HERO('old')) // the old picture in its own size
  // the light takes the same steps, stretched with the panel, under it
  for (const a of lampUa) a.cancel()
  if (lampUa.length || lampEl) {
    run(box, LAMP)
    anims.push(['group', run(kf.group, LAMP)])
  }
  root.classList.add('dq-vt-scale')
  // the page under the move can still settle (its scroll put back, a late row): the browser's own animation follows
  // the panel's place, so this one does too, or the panel would land where the page was and then jump
  const el = arrived
  let on = true
  const follow = () => {
    if (!on || !el?.isConnected) return
    const now = el.getBoundingClientRect()
    const r = snap(now)
    const x = r.x + off.x
    const y = r.y + off.y
    if (Math.abs(x - end.x) > 0.01 || Math.abs(y - end.y) > 0.01 || Math.abs(r.w - end.w) > 0.01 || Math.abs(r.h - end.h) > 0.01) {
      Object.assign(end, { x, y, w: r.w, h: r.h })
      lampAt(now)
      const k = steps(end.x, end.y, end.w, end.h)
      for (const [part, a] of anims) a.effect.setKeyframes(k[part])
    }
    requestAnimationFrame(follow)
  }
  if (land) requestAnimationFrame(follow)
  vt.finished.finally(() => {
    on = false
    if (vt === moving || !moving) {
      for (const a of ran) a.cancel()
      ran = []
    }
    root.classList.remove('dq-vt-scale')
  })
}

// the pages that hold cards and rows a lobby, a topic or a set settles back into
const HAS_DOORS = ['lobbies', 'lobby']
let api = null
let busy = false
const phone = () => matchMedia('(max-width: 900px), (pointer: coarse) and (max-height: 500px) and (max-width: 1000px)').matches
// While a page travels the browser shows two pictures and gives every tap to the page's root, so a quick second tap was
// lost. A tap ends the move at once and goes to what is under the finger.
let moving = null
let caught = 0
function endMove() {
  if (!moving) return
  moving.skipTransition()
  moving = null
  caught = performance.now()
}
function passTap(e) {
  if (e.target !== document.documentElement || performance.now() - caught > 700) return
  caught = 0
  document.elementFromPoint(e.clientX, e.clientY)?.closest('a, button, [role="button"], [role="tab"]')?.click()
}
const name = (el, on) => {
  if (!el) return
  el.style.viewTransitionName = on ? 'dq-hero' : ''
  el.closest('.asec')?.classList.toggle('travels', on) // drawn while its card travels (morph.css)
}

// Runs fn (which swaps the page) as one move. `to` says where fn leads: { view, lobby, topic, set }.
export function morph(fn, to) {
  if (busy || !api) return fn()
  const from = api.where()
  const dir = same(from, to) ? 'side' : depth(to) > depth(from) ? 'in' : depth(to) < depth(from) ? 'out' : 'side'
  // Two pictures of the page hold the browser still, so only something that travels gets them. Going in: the door on this
  // page grows into the next page's head. Going out: this page's head settles into its door.
  const can = document.startViewTransition && !still() && !document.hidden && performance.now() > hushed
  const oldEl = !can ? null : dir === 'in' ? doorTo(to) || (phone() ? null : ownHead(from)) : dir === 'out' && HAS_DOORS.includes(to?.view) ? ownHead(from) : null
  if (!oldEl) {
    landed = false
    const out = fn()
    if (!landed) land() // from one topic to the next the view stays, and what is in it is new
    return out
  }
  const root = document.documentElement
  const it = look(oldEl)
  const pageR = getComputedStyle($('#main')).borderTopLeftRadius
  root.dataset.go = dir
  name(oldEl, true)
  wear().setProperty('--vt-page-r', pageR)
  carry(it, root)
  lamp(it)
  busy = true
  root.classList.add('dq-vt')
  let out
  const vt = document.startViewTransition(async () => {
    try {
      out = fn()
      // while this runs the browser shows a still picture and takes no presses: a page that waits for the network comes
      // up as it is after a moment, and fills in when its data is there
      await Promise.race([out, new Promise((r) => setTimeout(r, HOLD))])
    } finally {
      name(oldEl, false)
      busy = false
    }
    // never wait for a frame here: no frame comes while the browser holds the page for the move, so the page stood still
    // until the browser gave up after four seconds
    const newEl = dir === 'in' ? ownHead(api.where()) : doorTo(from)
    const there = newEl && look(newEl)
    // the page came up without the panel the card grows into (its data was still on the way): the card's picture fades
    // with the old page instead of standing still for the whole move and then vanishing
    root.classList.toggle('dq-vt-lone', !newEl)
    arrived = newEl
    name(newEl, true)
    // under the pictures: the arriving panel's own paint, so an edge the old picture does not cover is never a bare colour
    if (there) carry(there, root, true)
    lamp(there)
    vt.finished.finally(() => name(newEl, false))
  })
  track(vt, () => {
    root.classList.remove('dq-vt', 'dq-vt-bare', 'dq-vt-bare-to', 'dq-vt-lone', 'dq-vt-scale')
    lampOff()
    for (const k of ['--vt-fill', '--vt-r-to']) wear().removeProperty(k)
  })
  vt.ready.then(() => !root.classList.contains('dq-vt-lone') && glide(vt)).catch(() => {})
  return vt.updateCallbackDone.then(
    () => out,
    () => out,
  )
}
function track(vt, clean) {
  moving = vt
  vt.finished.finally(() => {
    if (moving === vt) moving = null
    if (!busy) clean()
  })
}

// From one space to another everything changes at once: colours, sidebar and page. The whole window is one picture that
// turns into the next, so nothing changes before the rest and nothing lands by itself.
export function turn(fn) {
  if (busy || !document.startViewTransition || still() || document.hidden || phone()) return fn()
  const root = document.documentElement
  busy = true
  root.classList.add('dq-turn')
  let out
  const vt = document.startViewTransition(async () => {
    try {
      out = fn()
      await Promise.race([out, new Promise((r) => setTimeout(r, HOLD))])
    } finally {
      busy = false
    }
  })
  track(vt, () => root.classList.remove('dq-turn'))
  vt.ready.catch(() => {})
  return vt.updateCallbackDone.then(
    () => out,
    () => out,
  )
}

// ---- a panel coming into or leaving the right dock (the formula sheet): the page gives way in one move. The browser
// moves two still pictures, so the page's text is laid out once and not on every frame.
let gliding = null
export function glideDock(change) {
  const root = document.documentElement
  if (busy || !document.startViewTransition || still() || document.hidden || !document.querySelector('.dock-r')) return change()
  gliding?.skipTransition()
  root.classList.add('dq-dock')
  const vt = document.startViewTransition(change)
  gliding = vt
  vt.ready.catch(() => {})
  vt.finished.finally(() => {
    if (gliding !== vt) return
    gliding = null
    root.classList.remove('dq-dock')
  })
}

// ---- no select-all outside writing. In the text of a task it takes the block that was pressed (taskcopy.js)
const writing = (el) => !!el?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"]), .editor-host, .mq-editable-field, .dq-source, pre, code')
export function keepStill() {
  // a press on a highlight leaves no caret behind, so the block that was pressed is kept too
  let pressed = null
  addEventListener('pointerdown', (e) => (pressed = e.target.closest?.('.selectable') || null), { capture: true, passive: true })
  addEventListener(
    'keydown',
    (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || (e.key !== 'a' && e.key !== 'A') || writing(e.target) || writing(document.activeElement)) return
      e.preventDefault()
      const at = getSelection().anchorNode
      const block = (at?.nodeType === 1 ? at : at?.parentElement)?.closest('.selectable') || pressed
      // beside an open builder the text is meant only while the focus is in it: else the keys are the drawing's
      if (document.querySelector('.fig-modal:not(.closing)') && !block?.contains(e.target)) return
      if (block?.isConnected) getSelection().selectAllChildren(block)
    },
    { capture: true },
  )
}

// ---- the sidebar's lists: one soft lamp glides to the row under the pointer, instead of each row flicking on
export function lamps(root = document) {
  for (const nav of root.querySelectorAll('.sidebar .nav')) {
    if (nav.querySelector(':scope > .nav-lamp')) continue
    const lamp = document.createElement('span')
    lamp.className = 'nav-lamp'
    lamp.setAttribute('aria-hidden', 'true')
    nav.prepend(lamp)
    const to = (el) => {
      const first = !nav.classList.contains('lamp-on')
      lamp.style.transition = first ? 'none' : ''
      lamp.style.setProperty('--y', el.offsetTop + 'px')
      lamp.style.setProperty('--x', el.offsetLeft + 'px')
      lamp.style.setProperty('--w', el.offsetWidth + 'px')
      lamp.style.setProperty('--h', el.offsetHeight + 'px')
      if (first) void lamp.offsetWidth
      lamp.style.transition = ''
      nav.classList.add('lamp-on')
    }
    nav.addEventListener('pointerover', (e) => {
      if (e.pointerType && e.pointerType !== 'mouse') return
      const el = e.target.closest('a, button')
      if (el && el.parentElement === nav && el.offsetParent) to(el)
    })
    nav.addEventListener('pointerleave', () => nav.classList.remove('lamp-on'))
  }
}

// ---- the phone's tab bar: one lit pad under the place you are, gliding to the next one (transform only)
export function tabLamp() {
  const nav = document.getElementById('tabbar')
  const bar = document.getElementById('tb-cap')
  if (!bar || bar.querySelector(':scope > .tb-lamp')) return
  const mini = document.getElementById('tb-mini')
  const lamp = document.createElement('span')
  lamp.className = 'tb-lamp'
  lamp.setAttribute('aria-hidden', 'true')
  bar.prepend(lamp)
  let shown = false
  let face = null
  const place = () => {
    // a wide window has no tab bar; asking where it is would lay out a page that is only half drawn
    if (!phone()) { shown = false; return }
    const on = bar.querySelector(':scope > .on')
    // folded, the bar is one round button that wears the sign of the place you are on (or of the first place)
    const src = on || bar.querySelector(':scope > [data-tb]')
    if (mini && src && src !== face) { face = src; mini.replaceChildren(src.querySelector('.ic').cloneNode(true)) }
    // while the task sheet is out you are in none of the places
    if (!on || !on.offsetParent || nav.classList.contains('drawer')) { lamp.classList.add('off'); shown = false; return }
    if (!shown) lamp.style.transition = 'none'
    lamp.style.setProperty('--x', on.offsetLeft + 'px')
    lamp.style.setProperty('--w', on.offsetWidth + 'px')
    lamp.classList.remove('off')
    if (!shown) { void lamp.offsetWidth; lamp.style.transition = ''; shown = true }
  }
  new MutationObserver((recs) => { if (recs.some((r) => r.target !== lamp)) place() }).observe(nav, { subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] })
  addEventListener('resize', place, { passive: true })
  // tabs come and go (Review and Progress wait for the first grading), and the rest change width
  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(place)
    for (const t of bar.querySelectorAll(':scope > [data-tb]')) ro.observe(t)
  }
  place()
}

export function init(hooks) {
  api = hooks
  settleIn()
  addEventListener('pointerdown', () => (hushed = 0), { capture: true, passive: true })
  addEventListener('pointerdown', endMove, { capture: true, passive: true })
  addEventListener('click', passTap)
  lamps()
  tabLamp()
}
