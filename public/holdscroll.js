// The wheel over an open menu belongs to the menu: its list scrolls, and at either end (or when everything fits)
// nothing behind it moves. Otherwise the page scrolls away under the menu, and a menu that follows a button closes.
// CSS alone (overscroll-behavior) does not hold a list that has nothing to scroll.
const scrolls = (el) => el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)

// the part of the menu that can still go that way (dy 0: any part that scrolls)
function taker(from, menu, dy) {
  for (let el = from; el; el = el.parentElement) {
    if (scrolls(el) && (!dy || (dy < 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight - 1))) return el
    if (el === menu) return null
  }
  return null
}
// for a menu that is made once, or each time it opens (the listeners go with the element)
export function holdScroll(menu) {
  menu.addEventListener('wheel', (e) => {
    if (e.ctrlKey || e.metaKey) return // zoom: public/morph.js
    if (!e.deltaY || !taker(e.target, menu, e.deltaY)) e.preventDefault()
  }, { passive: false })
  // the wheel pressed down scrolls by moving the mouse: only where the menu has something to scroll
  menu.addEventListener('mousedown', (e) => {
    if (e.button === 1 && !taker(e.target, menu, 0)) e.preventDefault()
  })
}
