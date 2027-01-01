// Desq's slider: a line that runs along lattice dots to the value. The browser's own range input lies over it unseen, so
// keyboard, touch and screen readers work.
//   dressSlider(input)   dresses an <input type="range"> in the page; setting its value, min or max moves the line too

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const native = typeof HTMLInputElement !== 'undefined' && Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')

// With a finger the whole line is the handle: Safari moves its own only when the knob itself is hit. Up and down is still
// the page scrolling. The value goes to where the finger is, once a frame, and `change` comes at the end.
const EDGE = 8 // px: where the line begins (viz.css)
function byFinger(box, input) {
  box.classList.add('finger')
  let on = null
  let raf = 0
  const set = () => {
    raf = 0
    if (!on || input.disabled) return
    const lo = +input.min || 0
    const hi = input.max === '' ? 100 : +input.max
    const was = input.value
    input.value = String(lo + (hi - lo) * clamp((on.x - on.left - EDGE) / (on.width - 2 * EDGE), 0, 1)) // (the field rounds it to its step)
    if (input.value === was) return
    on.changed = true
    input.dispatchEvent(new Event('input', { bubbles: true }))
  }
  box.addEventListener('pointerdown', (e) => {
    if (e.button > 0 || on || input.disabled) return
    const b = box.getBoundingClientRect()
    on = { id: e.pointerId, x: e.clientX, x0: e.clientX, left: b.left, width: b.width, live: e.pointerType !== 'touch', changed: false }
    box.classList.add('held')
    if (on.live) set()
    try {
      box.setPointerCapture(e.pointerId)
    } catch (err) {}
    input.focus({ preventScroll: true, focusVisible: false })
  })
  box.addEventListener('pointermove', (e) => {
    if (on?.id !== e.pointerId) return
    on.x = e.clientX
    if (Math.abs(on.x - on.x0) > 3) on.live = true
    if (on.live) raf ||= requestAnimationFrame(set)
  })
  const end = (e) => {
    if (on?.id !== e.pointerId) return
    if (raf) cancelAnimationFrame(raf)
    // (a tap sets it too; a touch that became the page's scrolling does not)
    if (e.type === 'pointerup' || on.live) set()
    const changed = on.changed
    on = null
    box.classList.remove('held')
    if (changed) input.dispatchEvent(new Event('change', { bubbles: true }))
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) box.addEventListener(type, end)
}

export function dressSlider(input) {
  if (input.closest('.dq-sl')) return input
  const box = document.createElement('span')
  box.className = 'dq-sl'
  input.replaceWith(box)
  box.append(input)
  box.insertAdjacentHTML('beforeend', '<i class="dq-sl-dots"></i><i class="dq-sl-line"></i><i class="dq-sl-tip"></i><i class="dq-sl-bar"></i>')
  const at = () => {
    const lo = +input.min || 0
    const hi = input.max === '' ? 100 : +input.max
    return hi > lo ? clamp((+native.get.call(input) - lo) / (hi - lo), 0, 1) : 0
  }
  // the head reaches the value first, the tail of the bright tip follows: that is the whole animation
  let head = at()
  let tail = head
  let raf = 0
  let last = 0
  const paint = () => {
    const len = Math.abs(head - tail)
    box.style.setProperty('--h', head.toFixed(5))
    box.style.setProperty('--from', Math.min(head, tail).toFixed(5))
    box.style.setProperty('--len', len.toFixed(5))
    box.style.setProperty('--glow', clamp(len * 14, 0, 1).toFixed(3))
    box.classList.toggle('back', head < tail)
  }
  const tick = (t) => {
    raf = 0
    const dt = last ? Math.min(48, t - last) : 16
    last = t
    const to = at()
    head += (to - head) * (1 - Math.exp(-dt / 38))
    tail += (head - tail) * (1 - Math.exp(-dt / 110))
    if (Math.abs(to - head) < 0.0005 && Math.abs(head - tail) < 0.0015) {
      head = tail = to
      last = 0
    } else raf = requestAnimationFrame(tick)
    paint()
  }
  const move = () => {
    if (!box.offsetParent || matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('dq-still')) {
      head = tail = at()
      return paint()
    }
    if (!raf) raf = requestAnimationFrame(tick)
  }
  input.addEventListener('input', move)
  if (matchMedia('(any-pointer: coarse)').matches) byFinger(box, input)
  Object.defineProperty(input, 'value', {
    configurable: true,
    get: () => native.get.call(input),
    set: (v) => {
      native.set.call(input, v)
      move()
    },
  })
  paint()
  return input
}
