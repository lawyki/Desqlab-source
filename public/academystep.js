// From one stone of Academy to the next. The stone fills, the road runs on to the next one and the page goes along; the
// next task opens behind it meanwhile, so nobody waits for the picture. Only transforms and opacity move: opening a task
// keeps the page's own thread busy, and everything else would stand still just then. Any press or key goes on at once.
import { OUT } from './motion.js'

const LEAVES = 240 // ms: the picture makes way for the task
const ROAD = 'M36 0C36 62 84 46 84 108'
const IN_OUT = 'cubic-bezier(0.6, 0, 0.2, 1)'
const TICK = '<svg class="ac-tk" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.6 4.6L19 7.6"/></svg>'

// one piece of the ring for each task of the stone, with a gap between them
function pieces(n) {
  const gap = n > 1 ? 0.16 : 0
  const at = (a) => `${(50 + 46 * Math.sin(a)).toFixed(2)} ${(50 - 46 * Math.cos(a)).toFixed(2)}`
  return Array.from({ length: n }, (_, i) => {
    const a = (i * 2 * Math.PI) / n + gap / 2
    const b = ((i + 1) * 2 * Math.PI) / n - gap / 2 - 0.001
    return `<svg viewBox="0 0 100 100"><path d="M${at(a)}A46 46 0 ${b - a > Math.PI ? 1 : 0} 1 ${at(b)}"/></svg>`
  }).join('')
}

// s: { from: { name, title, tasks }, to: { eyebrow, title, line, tasks }, count: [before, now], total, course, kind, toKind }, all of it HTML.
// open: opens the next task. leave: the button that goes to the road instead. Resolves when the page is free again.
export function stepOn(s, { open, leave }) {
  const box = document.createElement('div')
  box.className = `ac-on k-${s.kind}`
  box.innerHTML = `<div class="ac-on-in">
      <i class="ac-on-glow" aria-hidden="true"></i>
      <div class="ac-on-lane" aria-hidden="true"><svg viewBox="0 0 120 108"><path d="${ROAD}"/></svg><div class="ac-on-cut"><div><svg viewBox="0 0 120 108"><path class="w" d="${ROAD}"/></svg></div></div></div>
      <section class="ac-on-st"><span class="ac-on-nd" aria-hidden="true"><i class="ac-on-halo"></i><span class="ac-on-seg base">${pieces(s.from.tasks)}</span><span class="ac-on-seg on">${pieces(s.from.tasks)}</span><span class="ac-on-disc">${TICK}</span></span>
        <div class="ac-on-tx"><p class="ac-eye">${s.from.name}</p><h2>${s.from.title}</h2><p class="ac-on-n">${s.course}<span class="ac-on-roll" aria-hidden="true"><span>${s.count[0]}</span><span>${s.count[1]}</span></span><span class="sr-only">${s.count[1]}</span><span>/ ${s.total}</span><span>${s.total === 1 ? 'set walked' : 'sets walked'}</span></p></div></section>
      <section class="ac-on-st b k-${s.toKind}"><span class="ac-on-nd" aria-hidden="true"><span class="ac-on-seg base">${pieces(s.to.tasks)}</span><span class="ac-on-num">${s.to.tasks}</span></span>
        <div class="ac-on-tx"><p class="ac-eye">${s.to.eyebrow}</p><h2>${s.to.title}</h2><p>${s.to.line}</p></div></section>
    </div><button type="button" class="btn ghost ac-on-out">To the road</button>`
  box.setAttribute('role', 'status')
  const $ = (q) => box.querySelector(q)
  const all = (q) => [...box.querySelectorAll(q)]
  const moves = []
  const go = (el, frames, duration, delay = 0, easing = OUT) => moves.push(el.animate(frames, { duration, delay, easing, fill: 'both' }))
  const focus = document.activeElement
  if (document.activeElement?.closest?.('.editor-host')) document.activeElement.blur()
  document.body.append(box)

  go(box, { opacity: [0, 1] }, 180, 0, 'linear')
  const n = s.from.tasks
  all('.ac-on-seg.on svg').forEach((el, i) => go(el, { opacity: [0, 1] }, 200, 160 + (i * 340) / n, 'linear'))
  go($('.ac-on-disc'), [{ opacity: 0, transform: 'scale(0.5)' }, { opacity: 1, offset: 0.4 }, { opacity: 1, transform: 'none' }], 520, 560)
  go($('.ac-on-disc .ac-tk'), [{ opacity: 0, transform: 'scale(0.4) rotate(-14deg)' }, { opacity: 1, transform: 'none' }], 460, 680)
  go($('.ac-on-halo'), [{ opacity: 0, transform: 'scale(0.9)' }, { opacity: 0.55, offset: 0.16 }, { opacity: 0, transform: 'scale(2.1)' }], 1000, 620)
  go($('.ac-on-glow'), [{ opacity: 0, transform: 'scale(0.7)' }, { opacity: 1, transform: 'none' }], 1000, 560)
  if (s.count[0] !== s.count[1]) for (const el of all('.ac-on-roll > span')) go(el, { transform: ['none', 'translateY(-100%)'] }, 520, 700)
  // the road runs on: a window goes down over it while what is in the window stays where it is
  go($('.ac-on-cut'), { transform: ['translateY(-100%)', 'none'] }, 760, 1060, IN_OUT)
  go($('.ac-on-cut > div'), { transform: ['translateY(100%)', 'none'] }, 760, 1060, IN_OUT)
  go($('.ac-on-in'), { transform: ['none', 'translateY(calc(-1 * var(--hop)))'] }, 900, 1120, IN_OUT)
  go($('.ac-on-st:not(.b) .ac-on-tx'), { opacity: [1, 0.35] }, 500, 1500, 'linear')
  go($('.b .ac-on-nd'), [{ transform: 'scale(0.72)' }, { transform: 'scale(1.07)', offset: 0.5 }, { transform: 'none' }], 560, 1700)
  go($('.b .ac-on-tx'), [{ opacity: 0, translate: '14px 0' }, { opacity: 1, translate: '0 0' }], 420, 1560)
  const shown = moves.reduce((m, a) => Math.max(m, a.effect.getComputedTiming().endTime), 0)

  return new Promise((done) => {
    let gone = false
    let seen = false
    let here = false
    const end = () => {
      if (gone || !seen || !here) return
      gone = true
      removeEventListener('keydown', key, true)
      box.inert = true
      const a = box.animate({ opacity: [1, 0] }, { duration: LEAVES, easing: 'linear', fill: 'forwards' })
      a.onfinish = a.oncancel = () => box.remove()
      if (focus?.isConnected && focus !== document.body && document.activeElement === document.body && focus.tagName === 'BUTTON') focus.focus({ preventScroll: true })
      done()
    }
    const skip = () => ((seen = true), end())
    // the page under it takes no key before it is seen
    const key = (e) => {
      if (['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(e.key) || e.target.closest?.('.ac-on-out')) return
      e.preventDefault()
      e.stopPropagation()
      if (!e.repeat) skip()
    }
    addEventListener('keydown', key, true)
    let away = false
    box.addEventListener('click', (e) => {
      if (!e.target.closest('.ac-on-out')) return skip()
      away = true
      seen = true
      if (here) Promise.resolve(leave()).then(end, end)
    })
    setTimeout(skip, shown + 420)
    // the first pictures are on their way before the task takes the page's thread
    setTimeout(async () => {
      await Promise.resolve(open()).catch(() => {})
      if (away) await Promise.resolve(leave()).catch(() => {})
      here = true
      end()
    }, 260)
  })
}
