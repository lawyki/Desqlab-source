// "Another way", the pages: the panel in Review, the task's own page (what you did, "Can you think of it?", the hint
// with its picture, the method locked in) and Methods in Progress. What is shown comes from public/methods.js; the
// quicker method itself is never here before it is found (server/another.mjs).
// Everything Claude or the student wrote goes in through esc() or rich() (text with $formulas$, escaped).
import * as Lit from './lit.js'
import { realFn, rangeOf } from './tutor.js'

const TICK = '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5 6.5 12 13 4.5"/></svg>'
const ARROW = '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4"/></svg>'
const n1 = (v) => Math.round(v * 10) / 10

// ---------------------------------------------------------------- the picture of a hint, as an SVG
// It is built from left to right: --d (0 to 1) says how far along the picture a part stands (another.css).
export function pictureSvg(p, esc) {
  if (!p) return ''
  const W = 420
  let fns = []
  try {
    fns = p.curves.map(realFn)
  } catch {
    if (!p.paths.length && !p.dots.length) return ''
  }
  const pts = [...p.paths.flatMap((q) => q.points), ...p.dots]
  let [x0, x1] = pts.length ? [Math.min(...pts.map((q) => q.x)), Math.max(...pts.map((q) => q.x))] : [p.from, p.to]
  let [y0, y1] = pts.length ? [Math.min(...pts.map((q) => q.y)), Math.max(...pts.map((q) => q.y))] : [Infinity, -Infinity]
  if (fns.length) {
    const [lo, hi] = rangeOf(fns, p.from, p.to)
    ;[x0, x1, y0, y1] = [Math.min(x0, p.from), Math.max(x1, p.to), Math.min(y0, lo), Math.max(y1, hi)]
  }
  const w = x1 - x0 || 1
  const h = y1 - y0 || 1
  const pad = 26
  // shapes keep their proportions; a graph fills the panel, as graphs do
  let sx = (W - 2 * pad) / w
  let sy = sx
  if (fns.length) sy = 200 / h
  else if (h * sy > 236) sx = sy = 236 / h
  const H = Math.max(96, h * sy + 2 * pad)
  const X = (x) => n1(W / 2 + (x - (x0 + x1) / 2) * sx)
  const Y = (y) => n1(H / 2 - (y - (y0 + y1) / 2) * sy)
  const d = (x) => `style="--d:${Math.round((100 * (x - x0)) / w) / 100}"`
  let near = Infinity
  p.dots.forEach((a, i) => p.dots.slice(i + 1).forEach((b) => (near = Math.min(near, Math.hypot((a.x - b.x) * sx, (a.y - b.y) * sy) || Infinity))))
  const r = n1(Math.min(8, Math.max(2.5, near * 0.32)))
  const line = (q) => q.points.map((o, i) => `${i ? 'L' : 'M'}${X(o.x)} ${Y(o.y)}`).join('')
  const area = p.paths.filter((q) => q.look === 'area').map((q) => `<path class="area" ${d(Math.min(...q.points.map((o) => o.x)))} d="${line(q)}Z"/>`)
  const lines = p.paths.filter((q) => q.look !== 'area').map((q) => `<path class="${q.look}" ${d(Math.min(...q.points.map((o) => o.x)))} d="${line(q)}"/>`)
  const axes = fns.length ? [...(y0 < 0 && y1 > 0 ? [`<path class="axis" d="M${pad / 2} ${Y(0)}H${W - pad / 2}"/>`] : []), ...(x0 < 0 && x1 > 0 ? [`<path class="axis" d="M${X(0)} ${pad / 2}V${n1(H - pad / 2)}"/>`] : [])] : []
  const curves = fns.map((f, i) => {
    let out = ''
    let pen = false
    for (let k = 0; k <= 180; k++) {
      const x = p.from + ((p.to - p.from) * k) / 180
      const y = f(x)
      const on = Number.isFinite(y) && y >= y0 - h * 0.05 && y <= y1 + h * 0.05
      if (on) out += `${pen ? 'L' : 'M'}${X(x)} ${Y(y)}`
      pen = on
    }
    return `<path class="${i ? 'gold' : 'line'} curve" style="--d:${i * 0.4}" d="${out}"/>`
  })
  // a label stands above its dot, or where it covers the least: below, to the right, to the left
  const marks = [
    ...p.dots.map((o) => [X(o.x), Y(o.y), r]),
    ...p.paths.flatMap((q) => q.points.slice(1).flatMap((b, i) => {
      const [ax, ay, bx, by] = [X(q.points[i].x), Y(q.points[i].y), X(b.x), Y(b.y)]
      const n = Math.min(80, Math.ceil(Math.hypot(bx - ax, by - ay) / 4)) || 1
      return Array.from({ length: n + 1 }, (_, k) => [ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n, 1])
    })),
    ...fns.flatMap((f) => Array.from({ length: 91 }, (_, k) => p.from + ((p.to - p.from) * k) / 90).map((x) => [X(x), Y(f(x)), 1]).filter((m) => Number.isFinite(m[1]))),
  ]
  const place = (o) => {
    const [x, y, half] = [X(o.x), Y(o.y), 4.5 * o.label.length]
    const spots = [[x, y - r - 5], [x, y + r + 15], [x + r + 5 + half, y + 5], [x - r - 5 - half, y + 5]]
    const covers = ([cx, base]) => marks.filter(([mx, my, mr]) => Math.abs(mx - cx) < half + mr && Math.abs(my - (base - 5)) < 6 + mr).length + (cx - half < 0 || cx + half > W ? 100 : 0)
    const [sxy] = spots.map((s) => [s, covers(s)]).reduce((a, b) => (b[1] < a[1] ? b : a))
    return `x="${n1(sxy[0])}" y="${n1(sxy[1])}"`
  }
  const dots = p.dots.map((o) => {
    const label = o.label ? `<text ${place(o)} ${d(o.x)}>${esc(o.label)}</text>` : ''
    return `<circle class="${o.look}" cx="${X(o.x)}" cy="${Y(o.y)}" r="${r}" ${d(o.x)}/>${label}`
  })
  return `<svg class="aw-svg" viewBox="0 0 ${W} ${n1(H)}" role="img" aria-label="${esc(p.alt)}" translate="no">${[...area, ...axes, ...lines, ...curves, ...dots].join('')}</svg>`
}

// ---------------------------------------------------------------- the pages
// deps: { esc, rich (text with $formulas$ -> HTML), name(task row), place(task row) -> { lobby, text }, glyph(lobby),
//   area(lobby), day(iso), html (a statement of the notebook -> safe HTML), plural }
export function createAnother(deps) {
  const { esc, rich, name, place, glyph, area, day, plural } = deps
  const lit = (lobby, cls, inner, attrs = '') => {
    const tone = Lit.toneOf(lobby)
    return `<div class="${cls} ${Lit.litCls(tone)}" style="${Lit.styleOf(tone)}"${attrs}>${Lit.artHtml(tone)}${inner}</div>`
  }
  const tile = (lobby) => `<span class="tile a-${area(lobby)}" aria-hidden="true">${glyph(lobby)}</span>`
  const score = (t) => (t.lastScore == null ? '' : `${Number(t.lastScore)}/${Number(t.maxPoints) || 12}`)

  // Review: the panel under "Due now". list: [{ way, task }]
  function panel(list) {
    if (!list.length) return ''
    const tone = Lit.toneOf(place(list[0].task).lobby)
    const rows = list.map(({ way, task }) => `<li class="review-row"><button type="button" class="lit-row" data-way="${esc(way.id)}"><span class="aw-n" aria-hidden="true">${glyph(place(task).lobby)}</span><span class="t">${esc(name(task))}</span><span class="n">${score(task)}</span>${Lit.CHEV}</button></li>`)
    return `<li class="rv-lead aw-lead ${Lit.litCls(tone)}" style="${Lit.styleOf(tone)}">${Lit.artHtml(tone)}
      <div class="rv-head"><p class="rv-eye">Another way</p><h2>${plural(list.length, 'task has', 'tasks have')} a quicker way</h2><p class="rv-sub">${list.length === 1 ? 'You solved it, and your solution is right. A shorter way exists. Can you find it?' : 'You solved both, and your solutions are right. A shorter way exists. Can you find it?'}</p>
      <button type="button" class="lit-pill" data-way="${esc(list[0].way.id)}">Take a look${Lit.CHEV}</button></div>
      <ol class="lit-glass rv-rows" aria-label="Tasks with a quicker way">${rows.join('')}</ol></li>`
  }

  const lines = (way) => {
    const { own, other } = way.lines
    if (!(own > 0 && other > 0)) return ''
    const w = Math.max(6, Math.round((100 * other) / own))
    return `<div class="lit-glass aw-len"><div><span>Your way</span><span>${plural(own, 'line', 'lines')}</span><i style="--w:1"></i></div><div><span>Another way</span><span>${other === 1 ? 'about 1 line' : `about ${other} lines`}</span><i style="--w:${w / 100}"></i></div></div>`
  }
  const askText = (tries) => `<h2>A quicker way exists. Can you think of it?</h2><p class="rv-sub">Your answer keeps its points whatever you do here.</p>
    <div class="aw-acts"><button type="button" class="lit-pill aw-main" data-aw="try">${tries ? 'Go on with another way' : 'Try another way'}</button><button type="button" class="lit-pill" data-aw="hint">Give me a hint</button><button type="button" class="lit-pill" data-aw="later">Not now</button></div>`
  const hintText = (way, tries, tutor) => `<p class="aw-eye">Hint</p><h2 class="aw-hint"${way.hint ? ' translate="no"' : ''}>${way.hint ? rich(way.hint.text) : 'No hint is ready for this one. Desq AI can talk it through with you.'}</h2>
    <div class="aw-acts"><button type="button" class="lit-pill aw-main" data-aw="try">${tries ? 'Go on with another way' : 'Try another way'}</button>${tutor ? '<button type="button" class="lit-pill" data-aw="tutor">Talk it through with Desq AI</button>' : ''}</div>`
  const pic = (way) => {
    const svg = pictureSvg(way.hint?.picture, esc)
    return svg ? `<div class="aw-pic">${svg}</div>` : lines(way)
  }
  const top = (task, sub) => {
    const p = place(task)
    return `<header class="aw-top">${tile(p.lobby)}<div><h1>${esc(name(task))}</h1><p>${[p.text, sub].filter(Boolean).map(esc).join(' · ')}</p></div><a class="btn small ghost" href="#review">Back to Review</a></header>`
  }

  // The task's page, before the method is found. statement: safe HTML of the task
  function askPage({ way, task, statement, tries, tutor }) {
    const hinted = 'hint' in way
    return `<div class="aw">${top(task, `solved ${day(task.gradedAt).replace('Today', 'today')} · ${score(task)}`)}
      <div class="aw-cols"><section class="aw-card"><h2>The task</h2><div class="aw-task" translate="no">${statement}</div></section>
      <section class="aw-card"><h2>What you did</h2><ol class="aw-steps">${way.steps.map((s, i) => `<li><b aria-hidden="true">${i + 1}</b><span translate="no">${rich(s)}</span></li>`).join('')}</ol><p class="aw-foot"><span class="aw-ok" aria-hidden="true">${TICK}</span>All of it is right.</p></section></div>
      ${lit(place(task).lobby, 'aw-ask', `<div class="aw-say" aria-live="polite">${hinted ? hintText(way, tries, tutor) : askText(tries)}</div><div class="aw-side">${hinted ? pic(way) : lines(way)}</div>`)}</div>`
  }
  // the hint takes the question's place: the words and the length bars go, the hint and its picture come
  async function showHint(host, { way, tries, tutor, still }) {
    const say = host.querySelector('.aw-say')
    const side = host.querySelector('.aw-side')
    if (!say || !side) return
    if (!still) {
      host.querySelector('.aw-ask').classList.add('aw-turn')
      await new Promise((r) => setTimeout(r, 170))
    }
    if (!say.isConnected) return
    say.innerHTML = hintText(way, tries, tutor)
    side.innerHTML = pic(way)
    const panel = host.querySelector('.aw-ask')
    panel.classList.remove('aw-turn')
    panel.classList.add('aw-come')
    say.querySelector('[data-aw="try"]')?.focus({ preventScroll: true })
  }

  // The method is found: both ways side by side. next: { way, task } or null
  function foundPage({ way, task, next }) {
    const f = way.found
    const card = (cls, k, title, text, foot) => `<section class="aw-card aw-way${cls}"><span class="k">${k}</span><h2 translate="no">${esc(title)}</h2>${text ? `<p translate="no">${rich(text)}</p>` : ''}<span class="mt">${foot}</span></section>`
    const foot = (at, pts, n) => [esc(day(at)), pts, n > 0 ? plural(n, 'line', 'lines') : ''].filter(Boolean).join(' · ')
    return `<div class="aw aw-found">${top(task, 'another way')}
      ${lit(place(task).lobby, 'aw-ask', `<div class="aw-say"><span class="aw-lock" aria-hidden="true">${TICK}</span><h2>You found it. The method is locked in.</h2><div class="aw-acts">${next ? `<button type="button" class="lit-pill aw-main" data-way="${esc(next.way.id)}">Next: <span>${esc(name(next.task))}</span></button>` : '<a class="lit-pill aw-main" href="#review">Back to Review</a>'}<a class="lit-pill" href="#progress" data-aw="methods">See your methods</a></div></div>
        <div class="aw-side">${f.when ? `<div class="lit-glass aw-when"><p class="aw-eye">When to think of it</p><p translate="no">${rich(f.when)}</p></div>` : ''}</div>`)}
      <div class="aw-two">${card('', 'Way 1', way.name, way.note, foot(task.gradedAt, score(task), way.lines.own))}${card(' new', 'Way 2', f.name, f.text, foot(f.at, `${Number(f.points)}/${Number(f.max)}`, f.lines))}</div></div>`
  }

  // Progress: Methods. found and open: [{ way, task }]
  function methods({ found, open }) {
    if (!found.length && !open.length) return ''
    const row = ({ way, task }) => {
      const f = way.found
      const right = f ? `<a class="d" href="#way=${esc(way.id)}">${esc(day(f.at))}${f.hint ? ' · with a hint' : ''}</a>` : `<span class="d"><button type="button" class="btn small" data-way="${esc(way.id)}">Try another way</button></span>`
      return `<li>${tile(place(task).lobby)}<div class="mth-t"><b><a href="#way=${esc(way.id)}">${esc(name(task))}</a></b><small>${esc(place(task).title)}</small></div><div class="mth-w"><span class="o" translate="no">${esc(way.name)}</span>${f ? `${ARROW}<span class="nw" translate="no">${esc(f.name)}</span>` : ''}</div>${right}</li>`
    }
    const sum = [found.length ? `${found.length} locked in` : '', open.length ? `${plural(open.length, 'task has', 'tasks have')} a quicker way to find` : ''].filter(Boolean).join(' · ')
    const all = [...open.slice(0, 2), ...found]
    const more = all.length > 8 ? `<details class="mth-more"><summary>${plural(all.length - 8, 'more method', 'more methods')}</summary><ul class="mth-l">${all.slice(8).map(row).join('')}</ul></details>` : ''
    return `<section class="pg-sec mth" id="pg-methods" aria-labelledby="pg-mt-h"><div class="sech"><h2 id="pg-mt-h">Methods</h2><span class="muted small">${sum}</span></div><ul class="mth-l">${all.slice(0, 8).map(row).join('')}</ul>${more}</section>`
  }

  // The line on a graded second way (the grading panel's own slot): locked in, or what was missing
  const WHY = { long: 'Another way that works. A quicker one still exists.', same: 'This is the same idea as your first way. A quicker one still exists.' }
  function verdict({ way, locked, why }) {
    if (locked) return `<div class="aw-verdict ok"><span class="aw-ok" aria-hidden="true">${TICK}</span><b>The method is locked in.</b><button type="button" class="btn small primary" data-way="${esc(way.id)}">See both ways</button></div>`
    return WHY[why] ? `<div class="aw-verdict"><span>${WHY[why]}</span><button type="button" class="btn small" data-way="${esc(way.id)}">Look at it again</button></div>` : ''
  }
  return { panel, askPage, showHint, foundPage, methods, verdict }
}
