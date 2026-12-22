// Desq's slider. The line is the underline of the space menu (craft.css): it runs out along the dots of the lattice
// to the value, with a quick bright tip while it moves, and draws back the same way. The browser's own range input
// lies over it unseen, so the keyboard, touch and screen readers work as they always do.
//
//   dressSlider(input)   puts the look around an <input type="range"> already in the page; setting input.value or
//                        its min and max from a script moves the line too

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const native = typeof HTMLInputElement !== 'undefined' && Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')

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
