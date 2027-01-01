// What stands beside the mark of Desq AI for a moment: what it said about the page ("Take a look"), or the quick actions.
// Neither is in the chat until the student goes on from it. The quick actions are the list TOOLS: a new one is one more
// entry, and which of them somebody sees can become their own choice.
import { t } from './i18n.js'

const svg = (d) => `<svg class="ic" viewBox="0 0 16 16" aria-hidden="true">${d}</svg>`
const I = {
  close: svg('<path d="m4 4 8 8M12 4l-8 8"/>'), go: svg('<path d="M3.5 8h9M8.8 4.3 12.5 8l-3.7 3.7"/>'), send: svg('<path d="M8 13V3.5M4 7.2 8 3.2l4 4"/>'),
  focus: svg('<path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10"/>'),
  theme: svg('<path d="M13 9.7A5.6 5.6 0 0 1 6.3 3a5.6 5.6 0 1 0 6.7 6.7z"/>'),
  motion: svg('<path d="M2 6c2-2 4-2 6 0s4 2 6 0M2 10.5c2-2 4-2 6 0s4 2 6 0"/>'),
}
const OUT = 'cubic-bezier(0.16, 1, 0.3, 1)'
const STAND = 'cubic-bezier(0.22, 1.24, 0.36, 1)'
const node = (tag, cls = '', text = '') => {
  const n = document.createElement(tag)
  if (cls) n.className = cls
  if (text) n.textContent = text
  return n
}
const button = (cls, run) => {
  const b = node('button', cls)
  b.type = 'button'
  b.addEventListener('click', run)
  return b
}

// h: { act, say(text): goes on in the chat, wish(text): asks for a change of Desq, away(): closes it }
export const TOOLS = [
  // what to practise next, and the skills on their way back
  {
    id: 'skills', name: 'Your skills',
    draw(h) {
      const s = h.act.skills()
      const box = node('section', 'tu-tool')
      const head = box.appendChild(node('header'))
      head.append(node('h3', '', 'Your skills'))
      if (s.seen) head.append(node('small', '', t('{0} of {1} mastered').replace('{0}', s.mastered).replace('{1}', s.seen)))
      const go = button('tu-card tu-row tu-nextup', () => (h.away(), s.next.run()))
      const rt = node('span', 'tu-rt')
      const name = node('b', '', s.next.name)
      name.translate = false
      rt.append(name, node('small', '', s.next.why))
      go.append(rt)
      go.insertAdjacentHTML('beforeend', I.go)
      box.append(go)
      for (const w of s.weak) {
        const b = button('tu-skill', () => h.say(t('Quiz me on {0}').replace('{0}', w.name)))
        const n = node('span', '', w.name)
        n.translate = false
        // one dot for each time it has come back and held: 3, 7 and 21 days
        const dots = node('span', 'tu-steps')
        dots.setAttribute('role', 'img')
        dots.setAttribute('aria-label', t('{0} of 3 returns held').replace('{0}', w.held))
        for (let i = 0; i < 3; i++) dots.append(node('i', i < w.held ? 'on' : ''))
        b.append(n, dots, node('em', '', 'Quiz me'))
        box.append(b)
      }
      return box
    },
  },
  // Desq the way the student needs it: a few switches, or in their own words
  {
    id: 'fit', name: 'Fit Desq to you',
    draw(h) {
      const box = node('section', 'tu-tool')
      box.appendChild(node('header')).append(node('h3', '', 'Fit Desq to you'))
      const row = box.appendChild(node('div', 'tu-fits'))
      for (const [id, icon, name, on, off] of [['focus', I.focus, 'Focus', 'on', 'off'], ['theme', I.theme, 'Dark', 'dark', 'light'], ['motion', I.motion, 'Calm', 'off', 'on']]) {
        const now = h.act.settingIs(id)
        if (now == null) continue
        const b = button('tu-fit', () => {
          const next = h.act.settingIs(id) === on ? off : on
          h.act.setting(id, next)
          b.setAttribute('aria-pressed', String(next === on))
        })
        b.innerHTML = icon
        b.append(node('span', '', name))
        b.setAttribute('aria-pressed', String((now === 'system' ? document.documentElement.dataset.theme : now) === on))
        row.append(b)
      }
      if (h.act.settingIs('size') != null) {
        const sizes = ['90', '100', '110', '125']
        const s = row.appendChild(node('div', 'tu-fit tu-sizes'))
        const step = (by) => {
          const i = sizes.indexOf(h.act.settingIs('size')) + by
          if (sizes[i]) h.act.setting('size', sizes[i])
        }
        const less = button('', () => step(-1))
        const more = button('', () => step(1))
        less.textContent = more.textContent = 'A'
        less.setAttribute('aria-label', 'Smaller page')
        more.setAttribute('aria-label', 'Larger page')
        s.append(less, more, node('span', '', 'Size'))
      }
      box.append(field('Say what you need', h.wish))
      return box
    },
  },
]

// one line to write in. run(text) also gets '' when empty is a yes of its own
export function field(hint, run, { empty = false } = {}) {
  const f = node('form', 'tu-asks')
  f.innerHTML = `<input type="text" autocomplete="off" maxlength="600" enterkeyhint="send"><button type="submit" aria-label="Send">${I.send}</button>`
  const i = f.firstChild
  i.placeholder = t(hint)
  i.setAttribute('aria-label', t(hint))
  f.addEventListener('submit', (e) => {
    e.preventDefault()
    const text = i.value.trim()
    if (!text && !empty) return i.focus()
    i.value = ''
    run(text)
  })
  return f
}

// box: its element. line: where the mark rests. left(): the mark is on the left half. gone(what): it was closed
export function createPod({ box, line, left, still, gone }) {
  const inner = box.querySelector('.tu-podin')
  let what = ''
  let run = null
  let back = null // what had the focus before
  let away = 0
  const mouse = { x: -1, y: -1 }
  addEventListener('pointermove', (e) => ((mouse.x = e.clientX), (mouse.y = e.clientY)), { passive: true, capture: true })
  const from = () => `translate(${left() ? -22 : 22}px, 0px) scale(0.92)`
  // it grows away from the nearer edge, so what comes into it later has room
  function stand(gap) {
    const r = line.getBoundingClientRect()
    const mid = left() ? r.left + r.height / 2 : r.right - r.height / 2
    const y = r.top + r.height / 2
    const low = y > innerHeight * 0.45
    const w = box.offsetWidth
    const x = left() ? mid + gap : mid - gap - w
    box.style.left = `${Math.min(Math.max(x, 12), innerWidth - w - 12).toFixed(1)}px`
    box.style.top = low ? '' : `${Math.max(y - 76, 64).toFixed(1)}px`
    box.style.bottom = low ? `${Math.max(innerHeight - y - 76, 14).toFixed(1)}px` : ''
    box.style.setProperty('--tu-most', `${(low ? Math.min(y + 76, innerHeight - 14) - 64 : innerHeight - Math.max(y - 76, 64) - 14).toFixed(0)}px`)
    box.style.transformOrigin = `${left() ? '0%' : '100%'} ${low ? 'calc(100% - 76px)' : '76px'}`
  }
  function put(nodes) {
    inner.replaceChildren(...nodes)
    inner.scrollTop = 0
  }
  function open(kind, nodes, gap) {
    clearTimeout(away)
    if (!what) back = document.activeElement
    what = kind
    put(nodes)
    box.dataset.kind = kind
    box.classList.add('on')
    box.inert = false
    stand(gap)
    run?.cancel()
    run = still() ? null : box.animate([{ transform: from(), opacity: 0 }, { opacity: 1, offset: 0.4 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: STAND })
  }
  function close() {
    if (!what) return
    clearTimeout(away)
    const was = what
    const inside = box.contains(document.activeElement)
    what = ''
    box.inert = true
    if (inside) back?.isConnected && back.focus({ preventScroll: true })
    const end = () => what || (box.classList.remove('on'), inner.replaceChildren())
    run?.cancel()
    run = null
    if (still()) end()
    else {
      const a = (run = box.animate([{ transform: 'none', opacity: 1 }, { transform: from(), opacity: 0 }], { duration: 190, easing: OUT, fill: 'forwards' }))
      a.finished.then(() => (end(), a.cancel()), () => {})
    }
    gone(was)
  }
  // Escape also when the focus is nowhere, as after a press on something that is gone
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !what || (document.activeElement !== document.body && !box.parentNode.contains(document.activeElement))) return
    e.stopPropagation()
    close()
  }, true)
  const api = {
    open, put, close,
    what: () => what,
    // left by the mouse: closed after a moment, but never while something is being written in it
    later: (ms = 260) => {
      clearTimeout(away)
      away = setTimeout(() => {
        const r = box.getBoundingClientRect()
        // while the page changes its theme the browser says that the mouse left, and it did not
        if (mouse.x > r.left && mouse.x < r.right && mouse.y > r.top && mouse.y < r.bottom) return api.later(ms)
        if (!(box.contains(document.activeElement) && document.activeElement.matches('input'))) close()
      }, ms)
    },
    stay: () => clearTimeout(away),
  }
  return api
}
export const podHtml = () => '<section class="tu-pod" role="dialog" aria-label="Desq AI" inert><div class="tu-podin"></div></section>'
export const closeButton = (run) => {
  const b = button('ibtn tu-podx', run)
  b.setAttribute('aria-label', 'Close')
  b.innerHTML = I.close
  return b
}

// ---------------------------------------------------------------- a look at the work
// The mark leaves its place, goes down beside the lines it reads in one move and comes home, and a light runs along each
// line as it passes. rects: { left, right, bottom, height } on the screen. Any key, wheel or press sends it home at once
const EDGE = 40
export function flight(rects, from) {
  const rows = rects.map((r) => {
    const h = r.height > 60 ? r.height : 30
    return { left: r.left - 6, width: r.right - r.left + 12, top: r.bottom - h + 2, height: h, y: r.bottom - Math.min(h / 2, 90) }
  }).sort((a, b) => a.y - b.y)
  if (!rows.length) return { stops: [], rows, long: 0 }
  const x = Math.min(Math.max(...rects.map((r) => r.right)) + 38, innerWidth - EDGE) - from.x
  const stops = [{ x: 0, y: 0, at: 0, vx: 0, vy: 0 }]
  let at = Math.min(420 + Math.hypot(x, rows[0].y - from.y) * 0.32, 780)
  const list = rows.length > 1 ? rows.map((r) => r.y) : [rows[0].y - 5, rows[0].y + 5]
  list.forEach((y, i) => {
    if (i) at += 250 + Math.min((y - list[i - 1]) * 1.1, 260)
    stops.push({ x, y: y - from.y, at, vx: 0 })
    if (rows[i]) rows[i].at = at - 130
  })
  at += Math.min(480 + Math.hypot(x, list.at(-1) - from.y) * 0.32, 840)
  stops.push({ x: 0, y: 0, at, vx: 0, vy: 0 })
  // it never stands still on the way down
  for (let i = 1; i < stops.length - 1; i++) {
    const [a, b] = [stops[Math.max(i - 1, 1)], stops[Math.min(i + 1, stops.length - 2)]]
    stops[i].vy = (b.y - a.y) / (b.at - a.at)
  }
  return { stops, rows, long: at }
}
// where it is at the time t
export function placeOf(stops, t) {
  const i = Math.max(stops.findIndex((s) => s.at >= t), 1)
  const [a, b] = [stops[i - 1], stops[i]]
  const d = b.at - a.at
  const k = (t - a.at) / d
  const h = (p, q, v, w) => p * (1 + 2 * k) * (1 - k) ** 2 + v * d * k * (1 - k) ** 2 + q * k * k * (3 - 2 * k) + w * d * k * k * (k - 1)
  return [h(a.x, b.x, a.vx, b.vx), h(a.y, b.y, a.vy, b.vy)]
}
export function goAndRead({ line, rects, still }) {
  const r = line.getBoundingClientRect()
  if (still() || !rects.length) return Promise.resolve()
  const { stops, rows, long } = flight(rects, { x: r.left + r.width / 2, y: r.top + r.height / 2 })
  const [first, last] = [stops[1].at, stops.at(-2).at]
  const n = Math.ceil(long / 16)
  const go = line.animate(Array.from({ length: n + 1 }, (_, i) => {
    const t = (i / n) * long
    const [x, y] = placeOf(stops, t)
    const k = Math.min(t / first, (long - t) / (long - last), 1) // a little smaller while it is away
    return { transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${(1 - 0.26 * k * k * (3 - 2 * k)).toFixed(3)})` }
  }), { duration: long })
  const rays = rows.map((row) => {
    const e = node('span', 'tu-ray', '')
    Object.assign(e.style, { left: `${row.left}px`, top: `${row.top}px`, width: `${row.width}px`, height: `${row.height}px` })
    const light = document.createElement('i')
    e.append(light)
    line.parentNode.append(e)
    light.animate([{ transform: 'translateX(-101%)' }, { transform: 'translateX(101%)' }], { duration: 620, delay: row.at, easing: 'cubic-bezier(0.4, 0, 0.3, 1)' })
    return e
  })
  const home = () => {
    if (go.playState !== 'running') return
    const now = getComputedStyle(line).transform
    go.cancel()
    back = line.animate([{ transform: now }, { transform: 'none' }], { duration: 320, easing: OUT })
  }
  let back = null
  const calls = ['wheel', 'keydown', 'pointerdown', 'resize']
  for (const c of calls) window.addEventListener(c, home, { passive: true, capture: true })
  const over = () => (rays.forEach((e) => e.remove()), calls.forEach((c) => window.removeEventListener(c, home, { capture: true })))
  return go.finished.catch(() => back?.finished).catch(() => {}).finally(over)
}
