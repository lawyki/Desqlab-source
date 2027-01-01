// The browser's own zoom is off on every page: it resizes the whole site and breaks the layout. Settings > Page size is
// the way to make Desq larger (public/pagesize.js). A tool that zooms gets the wheel instead, from anywhere in its window.
// A plain script in the head, so nothing gets through while the page is still loading. Ctrl+0 is left alone: it is the only
// way back for a browser that was zoomed before.
;(() => {
  const TOOL = '.fig-modal, .viz-fig, .viz-plane, .it-map-fig, .lens-fig, .lens-plane'
  const PAPER = '.fig-canvas, .gr-paper, .viz-over, .viz-z, .viz-w, .it-map-over, .lens-over, .lens-z, .lens-w'
  const roll = (paper, x, y, deltaY) => {
    // the page's pixels back into the window's, which is what an event is made with (pagesize.js)
    const size = (globalThis.DesqSize?.get() || 100) / 100
    paper.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, ctrlKey: true, clientX: x * size, clientY: y * size, deltaY }))
  }

  addEventListener(
    'wheel',
    (e) => {
      if (!e.isTrusted || !(e.ctrlKey || e.metaKey)) return
      e.preventDefault()
      const paper = e.target.closest?.(TOOL)?.querySelector(PAPER)
      if (paper && !paper.contains(e.target)) roll(paper, e.clientX, e.clientY, e.deltaMode ? e.deltaY * 30 : e.deltaY)
    },
    { passive: false, capture: true },
  )
  // Safari's pinch
  for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, (e) => e.preventDefault(), { passive: false })

  // by the key's place as well: Shift with + is a "?" on a Finnish keyboard, and the browser zooms all the same
  const IN = [187, 107, 61, 171]
  const OUT = [189, 109, 173]
  addEventListener(
    'keydown',
    (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return
      const way = ['+', '='].includes(e.key) || IN.includes(e.keyCode) ? -1 : ['-', '_'].includes(e.key) || OUT.includes(e.keyCode) ? 1 : 0
      if (!way) return
      e.preventDefault()
      const tool = document.querySelector('.fig-modal:not(.under)') || [...document.querySelectorAll(TOOL)].find((x) => x.matches(':hover')) || document.activeElement?.closest?.(TOOL)
      const paper = tool?.querySelector(PAPER)
      if (!paper) return
      const r = paper.getBoundingClientRect()
      roll(paper, r.left + r.width / 2, r.top + r.height / 2, 120 * way)
    },
    { capture: true },
  )
})()
