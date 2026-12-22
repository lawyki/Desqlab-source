// Page size (Settings › Look and language): Desq's own zoom, for this browser. The browser's zoom is blocked
// (keepStill in morph.js) because it broke the layout, so this has to do what it did, without breaking anything:
//
// - `zoom` on the root draws everything larger or smaller, text stays sharp;
// - media queries and vh/vw still go by the real window, so they are restated for the size: a page at 125 % picks the
//   layout of a window a fifth narrower, instead of squeezing the wide one;
// - the browser reports where things are in the window's pixels, but `left: 100px` is one of the page's own. The app
//   (and the formula editor) uses one for the other everywhere, so here both are given in the page's own pixels.
//
// At 100 % none of this is installed: the page is exactly as without this file.
//
// A plain script, not a module, and after the stylesheets in index.html: the first paint is already in the right size.
;(() => {
  const KEY = 'desq-size'
  const SIZES = [90, 100, 110, 125]
  const px = (n) => Math.round(n * 1000) / 1000

  // "(max-width: 1100px)" at 1.25 → "(max-width: 1375px)": the query then answers as a window of 1/1.25 the size would
  const mediaAt = (text, z) => (/width|height/.test(text) ? text.replace(/([\d.]+)px/g, (_, n) => `${px(n * z)}px`) : text)
  // "calc(100dvh - 56px)" at 1.25 → "calc(80dvh - 56px)"
  const unitsAt = (text, z) => text.replace(/(^|[^\w.#-])(-?(?:\d+\.?\d*|\.\d+))([dsl]?v(?:h|w|min|max))\b/g, (_, a, n, u) => `${a}${px(n / z)}${u}`)

  const api = { KEY, SIZES, mediaAt, unitsAt, get: () => 100, set() {}, offered: () => false }
  globalThis.DesqSize = api
  if (typeof document === 'undefined') return

  const realMatch = window.matchMedia.bind(window)
  // a finger's own device sizes the page itself, and there is no keyboard zoom to replace
  // (currentCSSZoom: only where the browser reports places in the standard way, which the sums below rely on)
  api.offered = () => !realMatch('(hover: none) and (pointer: coarse)').matches && 'currentCSSZoom' in Element.prototype
  const saved = () => {
    let v = 100
    try {
      v = Number(localStorage.getItem(KEY)) || 100
    } catch {}
    return SIZES.includes(v) && api.offered() ? v : 100
  }
  let z = 1
  api.get = () => Math.round(z * 100)

  // ---- the stylesheets: what each rule said is kept, so another size starts from it and not from the last one
  const media = new Map()
  const styles = new Map()
  function walk(rules) {
    for (const r of rules) {
      if (r.media && r.media.mediaText !== undefined && !media.has(r)) media.set(r, r.media.mediaText)
      if (r.style && !styles.has(r) && /\d[dsl]?v(?:h|w|min|max)\b/.test(r.style.cssText)) styles.set(r, r.style.cssText)
      if (r.cssRules) walk(r.cssRules)
    }
  }
  function restate() {
    for (const s of document.styleSheets) {
      try {
        walk(s.cssRules)
      } catch {} // a stylesheet from another site cannot be read
    }
    for (const [r, text] of media) {
      const to = mediaAt(text, z)
      if (r.media.mediaText !== to) r.media.mediaText = to
    }
    for (const [r, text] of styles) r.style.cssText = unitsAt(text, z)
  }

  // ---- places and sizes in the page's own pixels
  let patched = false
  function patch() {
    if (patched) return
    patched = true
    const rect = (r) => (z === 1 ? r : new DOMRect(r.x / z, r.y / z, r.width / z, r.height / z))
    for (const C of [Element, Range]) {
      const one = C.prototype.getBoundingClientRect
      const all = C.prototype.getClientRects
      C.prototype.getBoundingClientRect = function () {
        return rect(one.call(this))
      }
      C.prototype.getClientRects = function () {
        const list = all.call(this)
        return z === 1 ? list : Object.assign(Array.from(list, rect), { item: (i) => (list[i] ? rect(list[i]) : null) })
      }
    }
    const scaled = (proto, names, by) => {
      for (const n of names) {
        const d = proto && Object.getOwnPropertyDescriptor(proto, n)
        if (d?.get && d.configurable) Object.defineProperty(proto, n, { ...d, get() { return by(d.get.call(this)) } })
      }
    }
    const down = (v) => v / z
    scaled(MouseEvent.prototype, ['clientX', 'clientY', 'x', 'y', 'pageX', 'pageY', 'movementX', 'movementY'], down)
    // Chrome gives pointer events these of their own (fractions of a pixel)
    if (window.PointerEvent) scaled(PointerEvent.prototype, ['clientX', 'clientY', 'x', 'y', 'pageX', 'pageY'], down)
    if (window.Touch) scaled(Touch.prototype, ['clientX', 'clientY', 'pageX', 'pageY'], down)
    scaled(window, ['innerWidth', 'innerHeight'], down)
    // the root's own width and height are the window's (the formula bar is placed by them)
    for (const n of ['clientWidth', 'clientHeight']) {
      const d = Object.getOwnPropertyDescriptor(Element.prototype, n)
      Object.defineProperty(document.documentElement, n, { configurable: true, get() { return Math.round(down(d.get.call(this))) } })
    }
    // a canvas is drawn for the pixels it really covers
    scaled(window, ['devicePixelRatio'], (v) => v * z)
    if (window.VisualViewport) scaled(VisualViewport.prototype, ['width', 'height'], down)
    for (const n of ['elementFromPoint', 'elementsFromPoint', 'caretRangeFromPoint', 'caretPositionFromPoint']) {
      const f = Document.prototype[n]
      if (f) Document.prototype[n] = function (x, y, ...rest) { return f.call(this, x * z, y * z, ...rest) }
    }
    window.matchMedia = (q) => realMatch(mediaAt(String(q), z))
  }

  function apply(size) {
    z = size / 100
    if (z !== 1) patch()
    if (z === 1 && !patched) return
    document.documentElement.style.zoom = z === 1 ? '' : String(z)
    restate()
  }
  api.set = (size) => {
    const v = SIZES.includes(Number(size)) ? Number(size) : 100
    try {
      if (v === 100) localStorage.removeItem(KEY)
      else localStorage.setItem(KEY, String(v))
    } catch {}
    apply(v)
    window.dispatchEvent(new Event('resize'))
  }
  apply(saved())
  // a stylesheet that comes later, and paper: a print is always at 100 %
  addEventListener('load', () => z !== 1 && restate())
  let before = 1
  addEventListener('beforeprint', () => {
    before = z
    if (z !== 1) apply(100)
  })
  addEventListener('afterprint', () => before !== 1 && apply(before * 100))
})()
