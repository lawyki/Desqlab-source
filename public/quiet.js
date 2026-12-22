// Nothing of the browser's own shows while the pointer rests on Desq (lawyki, 21 and 22 Dec 2026):
// - links that stay in Desq do not flash their address at the bottom of the window (links to other sites do);
// - the browser's black title boxes never open. A control that is only an icon says its name in a small label of
//   Desq's own instead; anything with words on it says enough already.
// The attributes themselves stay in the page (screen readers, translation, tests): they are held aside only while
// the pointer is over the element.

// ---- links. route(a) → { id, href } for a link the app opens itself, or null (the public pages have none)
export function quietLinks(route = () => null) {
  // any press or focus puts the address back first, so a click, a middle click and "Copy link" work as always
  const loud = (a) => {
    if (!a || a.dataset.qhref == null) return
    a.setAttribute('href', a.dataset.qhref)
    delete a.dataset.qhref
  }
  const quiet = (a) => {
    if (!a) return
    const r = route(a)
    const href = r ? r.href : a.getAttribute('href')
    try {
      if (!href || new URL(href, document.baseURI).origin !== location.origin) return
    } catch {
      return
    }
    if (r) a.dataset.route = r.id
    a.dataset.qhref = href
    a.removeAttribute('href')
  }
  const at = (e, sel) => e.target.closest?.(sel)
  document.addEventListener('pointerover', (e) => e.pointerType !== 'touch' && quiet(at(e, 'a[href]')), { passive: true })
  document.addEventListener('pointerout', (e) => {
    const a = at(e, 'a[data-qhref]')
    // while the browser carries a page across (morph.js) the pointer is over its pictures, not off the link
    if (a && !a.contains(e.relatedTarget) && !document.documentElement.classList.contains('dq-vt')) loud(a)
  }, { passive: true })
  document.addEventListener('pointerdown', (e) => loud(at(e, 'a[data-qhref]')), { capture: true, passive: true })
  document.addEventListener('focusin', (e) => loud(at(e, 'a[data-qhref]')))
  // the press is over and the mouse still rests on the link: quiet again
  document.addEventListener('click', (e) => {
    const a = at(e, 'a[href]')
    if (a && e.detail && e.pointerType === 'mouse') setTimeout(quiet, 0, a)
  })
}

// ---- titles
const WAIT = 450
export function quietTitles() {
  const held = new Map() // element → its title, while the pointer is over it
  let tip = null
  let timer = 0
  const hide = () => {
    clearTimeout(timer)
    tip?.classList.remove('on')
  }
  const wordless = (el) => el.matches('button, a, [role="button"], [role="tab"]') && !(el.innerText || '').trim()
  function show(el) {
    const text = held.get(el)
    if (!text || !el.isConnected || !wordless(el)) return
    if (!tip) {
      tip = document.createElement('div')
      tip.className = 'dq-tip'
      tip.setAttribute('aria-hidden', 'true')
      document.body.append(tip)
    }
    tip.textContent = text
    const r = el.getBoundingClientRect()
    const w = tip.offsetWidth
    const h = tip.offsetHeight
    const under = r.bottom + 8 + h < innerHeight
    tip.style.left = `${Math.round(Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)))}px`
    tip.style.top = `${Math.round(under ? r.bottom + 8 : r.top - h - 8)}px`
    tip.classList.add('on')
  }
  const hold = (el) => {
    held.set(el, el.getAttribute('title'))
    el.removeAttribute('title')
  }
  // a title set while it was held (the app redrew the control) is the newer one and stays
  const release = (el) => {
    if (!el.hasAttribute('title')) el.setAttribute('title', held.get(el))
    held.delete(el)
  }
  document.addEventListener('pointerover', (e) => {
    for (const el of [...held.keys()]) if (!el.contains(e.target)) release(el)
    let near = null
    for (let el = e.target; el && el !== document; el = el.parentElement) {
      if (el.getAttribute?.('title')) hold(el)
      if (!near && held.has(el)) near = el
    }
    hide()
    if (near && e.pointerType === 'mouse' && !e.buttons) timer = setTimeout(show, WAIT, near)
  }, { capture: true, passive: true })
  document.documentElement.addEventListener('pointerleave', () => {
    hide()
    for (const el of [...held.keys()]) release(el)
  })
  addEventListener('pointerdown', hide, { capture: true, passive: true })
  addEventListener('keydown', hide, { capture: true })
  addEventListener('scroll', hide, { capture: true, passive: true })
  // the app gives a control under the pointer a new title
  new MutationObserver((list) => {
    for (const m of list) if (m.target.getAttribute('title') && (held.has(m.target) || m.target.matches(':hover'))) hold(m.target)
  }).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['title'] })
}
