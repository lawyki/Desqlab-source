// The panel beside the spreadsheet (public/sheetui.js): a picture of the columns, what can be changed in it, a
// distribution with a shaded share, and the numbers. What they are is worked out in public/sheetstats.js.
//
// A slider, a field or an edge that is pulled changes a trial view, which is only drawn; letting go makes it one step of
// undo in the sheet. Each part is written again only when its text changed, so the field in use keeps its cursor.

import * as S from './sheet.js'
import * as F from './figure.js'
import { nameHtml, namePlain } from './colname.js'
import * as V from './sheetstats.js'
import { KINDS as FITS } from './curvefit.js'
import { DISTS } from './stats.js'
import { cleanView, viewOf } from './statfigure.js'

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
// a list whose choices are drawn: where the browser can't, they are letters with real powers (public/calc.css)
const DRAWN = globalThis.CSS?.supports?.('appearance', 'base-select')
const KINDS = [['', 'No fit'], ...Object.entries(FITS).map(([k, q]) => [k, q.name])]
const PICTURES = [['points', 'Points'], ['joined', 'Points and lines'], ['res', 'Distances from the fit'], ['hist', 'Histogram'], ['bars', 'Bars'], ['box', 'Box plot'], ['pie', 'Pie'], ['cum', 'Cumulative share'], ['dist', 'Probability']]
// the ones a course uses first, the rarer behind them
const COMMON = [['normal', 'Normal distribution'], ['binomial', 'Binomial distribution'], ['poisson', 'Poisson distribution'], ['t', 'Student’s t']]
const RARE = [['uniform', 'Even distribution'], ['exponential', 'Exponential distribution'], ['chi2', 'Chi-squared'], ['f', 'F'], ['gamma', 'Gamma'], ['beta', 'Beta'], ['lognormal', 'Log-normal'], ['logistic', 'Logistic'], ['weibull', 'Weibull'], ['cauchy', 'Cauchy'], ['pascal', 'Pascal'], ['hyper', 'Hypergeometric']]
const SAID = { normal: ['Mean', 'Deviation'], binomial: ['Trials', 'Probability'], poisson: ['Mean'], t: ['Degrees of freedom'], chi2: ['Degrees of freedom'], pascal: ['Successes', 'Probability'], hyper: ['All', 'Of the kind', 'Taken'] }
// the hill with its shaded part, small
const HILL = 'M1.500 13c4 0 4-9.500 6.500-9.500S10.500 13 14.500 13'
const INTERVALS = [
  ['le', 'Up to an edge', 'M1.500 13c4 0 4-9.500 6.500-9.500.8 0 1.400.9 2 2.500v7z'],
  ['in', 'Between two edges', 'M5.500 13V7.200c.7-2.200 1.400-3.700 2.500-3.700s1.800 1.500 2.500 3.700V13z'],
  ['out', 'Outside two edges', 'M1.500 13c3 0 4-5 5-8V13zM14.500 13c-3 0-4-5-5-8V13z'],
  ['ge', 'From an edge on', 'M14.500 13c-4 0-4-9.500-6.500-9.500-.8 0-1.400.9-2 2.500v7z'],
]

// el: where it is drawn; g: the grid; src(tex): a formula's picture; graph(figure, view): into the answer; line(tex):
// into the calculator; linked(id): that picture stands in the answer already;
// alone(): no graph will say what the fit is, so it is written under the table
export function mount(el, { g, comma, units, src, graph, line, say, linked, alone = () => false }) {
  const doc = el.ownerDocument
  const parts = {}
  el.innerHTML = ['axes', 'set', 'paper', 'chance', 'eq', 'acts', 'nums'].map((k) => `<div class="cs-${k}"></div>`).join('')
  for (const d of el.children) parts[d.className.slice(3)] = { el: d, was: '' }
  const put = (name, html) => {
    const p = parts[name]
    if (p.was === html) return false
    p.el.innerHTML = p.was = html
    return true
  }
  let trial = null // the view while something is being moved
  let shown = null // { v, figure, rows }
  let all = false // every number is in sight
  let was = ''

  const nameOf = (sheet, c) => (DRAWN && S.headOf(sheet, c) ? nameHtml(S.headOf(sheet, c)) : esc(namePlain(S.headOf(sheet, c) || S.letterOf(c))))
  const options = (list, on) => list.map(([k, name, off, own]) => `<option value="${k}"${off ? ' disabled' : ''}${own ? ' translate="no"' : ''}>${name}</option>`).join('')
  const select = (what, label, inner, own) => `<label><span>${label}</span><select data-axis="${what}"${own ? ' translate="no"' : ''}${DRAWN && inner.includes('class="nm"') ? ' class="cs-drawn"><button type="button"><selectedcontent></selectedcontent></button>' : '>'}${inner}</select></label>`
  const field = (what, label, letter = '', name = '') => `<label><span>${label}${letter ? ` <i translate="no">${letter}</i>` : ''}</span><input type="text" inputmode="decimal" autocomplete="off" spellcheck="false" data-set="${what}"${name ? ` aria-label="${name}"` : ''} translate="no"></label>`
  const toggle = (what, label, on) => `<button type="button" class="cs-tog" data-tog="${what}" aria-pressed="${Boolean(on)}">${label}</button>`
  const number = (v) => S.numberText(v, comma)

  function draw() {
    const sheet = g.sheet()
    const at = g.values()
    const v = trial || V.viewOfSheet(sheet, at)
    const id = V.idNow(sheet, at)
    const key = JSON.stringify([sheet.c, sheet.n, sheet.f, v, linked(id), all])
    if (key === was) return
    was = key
    el.classList.toggle('none', !v)
    if (!v) {
      shown = null
      for (const k of ['axes', 'set', 'paper', 'chance', 'eq', 'nums']) put(k, '')
      put('acts', '<p class="cs-none">Numbers in a column make a picture here.</p><button type="button" class="btn small" data-do="dist">Probability</button>')
      return
    }
    const got = V.pictureOf(sheet, at, v) || { why: 'These numbers make no picture of this kind.' }
    shown = { v, ...got }
    const values = {} // what stands in the selects and fields
    axes(sheet, at, v, values)
    settings(sheet, at, v, values)
    paper(got, v, sheet)
    chance(v, values)
    const points = ['points', 'joined', 'res'].includes(v.m)
    const f = points && sheet.f
    const fit = f && S.fitted(sheet, at)
    const tex = fit?.fit && S.fitLineTex(fit, comma)
    put('eq', tex ? `<img src="${esc(src(tex))}" alt="${esc(tex)}">` : f?.k ? '<p class="cas-note">This fit does not suit these numbers.</p>' : '')
    const on = linked(id)
    const counts = ['hist', 'cum', 'bars', 'pie'].includes(v.m)
    put('acts', `${got.figure ? `<button type="button" class="btn small" data-do="graph">${on ? 'Show it in the answer' : 'Put it in the answer'}</button>` : ''}${tex ? '<button type="button" class="btn small ghost" data-do="line">Use the fit in the calculator</button>' : ''}${counts ? '<button type="button" class="btn small ghost" data-do="freq">Frequency table</button>' : ''}<span class="cas-note">${on ? 'The picture in the answer follows the table. ' : ''}${got.some ? 'The graph shows 60 of the points; the fit uses all. ' : ''}${f?.k && v.m !== 'res' ? 'Press a point to leave it out of the fit.' : ''}</span>`)
    numbers(sheet, at, v)
    // the values last: what is being written stays as it is written
    el.querySelectorAll('select, input').forEach((x) => {
      const next = values[x.dataset.axis || x.dataset.set]
      if (next == null || (x === doc.activeElement && x.type === 'text')) return
      if (x.value !== String(next)) x.value = next
      x.removeAttribute('aria-invalid')
    })
  }

  function axes(sheet, at, v, values) {
    const can = V.canShow(sheet, at)
    const nums = S.numeric(sheet, at)
    const cols = (list) => list.map((c) => [c, nameOf(sheet, c), false, true])
    let html = select('m', 'Picture', options(PICTURES.filter(([k]) => k !== 'res' || can.res).map(([k, n]) => [k, n, !can[k]])))
    values.m = v.m
    if (v.m === 'dist') {
      html += select('d', 'Distribution', `${options(COMMON)}<optgroup label="Rarer">${options(RARE)}</optgroup>`)
      values.d = v.d
    } else if (['points', 'joined', 'res'].includes(v.m)) {
      html += select('y', 'Up', options(cols(nums))) + select('x', 'Across', options(cols(nums))) + select('k', 'Fit', options(KINDS))
      Object.assign(values, { y: sheet.f.y, x: sheet.f.x, k: sheet.f.k || '' })
    } else {
      const named = v.m === 'bars' || v.m === 'pie'
      html += select('c', 'Column', `${v.m === 'box' && nums.length > 1 ? '<option value="-1">All columns</option>' : ''}${options(cols(named ? V.countable(sheet, at) : nums))}`)
      const counts = nums.filter((c) => c !== v.x)
      if (v.x !== -1 && counts.length) html += select('n', 'How many of each', `<option value="-1">One in each row</option>${options(cols(counts))}`)
      Object.assign(values, { c: v.x, n: v.n })
    }
    put('axes', html)
  }

  function settings(sheet, at, v, values) {
    let html = ''
    if (v.m === 'hist' || v.m === 'cum') {
      const now = V.classesOf(sheet, v, at)
      const widths = V.widthsFor(sheet, v, at)
      if (widths.length > 1) {
        html += `<label class="cs-slide"><span>Class width</span><input type="range" min="0" max="${widths.length - 1}" step="1" data-set="wide" aria-label="Class width"></label>`
        const w = now?.width ?? v.w
        values.wide = widths.reduce((b, x, i) => (Math.abs(Math.log(x / w)) < Math.abs(Math.log(widths[b] / w)) ? i : b), 0)
      }
      html += field('w', widths.length > 1 ? '' : 'Class width', '', 'Class width') + field('s', 'From')
      values.w = number(now?.width ?? v.w)
      values.s = now ? number(now.list[0].from) : number(v.s ?? 0)
      if (v.m === 'hist') html += toggle('sh', 'Per cent', v.sh) + toggle('nc', 'Normal curve', v.nc)
    } else if (v.m === 'bars') html += toggle('sh', 'Per cent', v.sh)
    else if (v.m === 'box') html += toggle('far', 'Outliers apart', !v.far)
    else if (v.m === 'dist') {
      DISTS[v.d].p.forEach(([letter], i) => {
        html += field(`p${i}`, SAID[v.d]?.[i] || '', letter)
        values[`p${i}`] = S.shown(String(v.p[i]), comma)
      })
      const nums = v.d === 'normal' ? S.numeric(sheet, at) : []
      if (nums.length) html += `<button type="button" class="cs-tog" data-do="from">From the column <span translate="no">${nameOf(sheet, nums[0])}</span></button>`
    }
    put('set', html)
  }

  function chance(v, values) {
    if (v.m !== 'dist') return put('chance', '')
    let html = `<div class="cs-set"><span class="cs-kinds" role="group" aria-label="Which part">${INTERVALS.map(([k, n, d]) => `<button type="button" class="cs-tog" data-kind="${k}" aria-pressed="${v.i === k}" aria-label="${n}"><svg viewBox="0 0 16 16" aria-hidden="true"><path class="in" d="${d}"/><path d="${HILL}"/></svg></button>`).join('')}</span>`
    html += `${toggle('cum', 'Cumulative', v.cum)}</div>`
    const f = (k, name) => `<input type="text" inputmode="decimal" autocomplete="off" spellcheck="false" data-set="${k}" aria-label="${name}" translate="no">`
    const [a, b, p] = [f('a', 'Lower edge'), f('b', 'Upper edge'), f('share', 'The probability')]
    const inner = v.i && { le: `P(X ≤ ${b})`, ge: `P(X ≥ ${a})`, in: `P(${a} ≤ X ≤ ${b})`, out: `P(X ≤ ${a}) + P(X ≥ ${b})` }[v.i]
    if (inner) html += `<p>${inner.replace(/(P\(|\)|[≤≥]|X|\+)/g, '<i translate="no">$1</i>')} <i translate="no">=</i> ${p}</p>`
    put('chance', html)
    values.a = v.a == null ? '' : S.shown(String(v.a), comma)
    values.b = v.b == null ? '' : S.shown(String(v.b), comma)
    const share = V.chanceOf(v)
    values.share = share == null ? '' : String(Number(share.toPrecision(4))).replace('.', comma ? ',' : '.')
  }

  function paper(got, v, sheet) {
    if (!got.figure) return void put('paper', `<p class="cs-why">${got.why}</p>`)
    if (put('paper', F.render(got.figure, { ids: true }))) {
      // only what is drawn, without the empty edges of its page
      const svg = parts.paper.el.querySelector('svg')
      const page = svg?.querySelector('rect')
      if (page && page.getAttribute('fill') === '#ffffff' && Math.abs(page.width.baseVal.value - svg.viewBox.baseVal.width) < 0.1) page.remove() // its paper is .cs-paper
      const b = svg?.getBBox()
      if (b?.width) svg.setAttribute('viewBox', [b.x - 6, b.y - 6, b.width + 12, b.height + 12].map((x) => x.toFixed(1)).join(' '))
      if (v.m === 'dist') handles(svg, got.figure, v)
    }
    // the points that are left out of the fit
    const fit = v.m !== 'dist' && v.m !== 'res' && sheet.f?.k
    const out = new Set(sheet.f?.s || [])
    if (got.rows) parts.paper.el.querySelectorAll('[data-pt]').forEach((p) => p.classList.toggle('out', Boolean(fit) && out.has(got.rows[Number(p.dataset.pt)])))
    parts.paper.el.classList.toggle('fit', Boolean(fit))
  }

  // ---- the edges of the shaded part, to be pulled
  const place = (figure) => {
    const it = figure.items[0]
    const { lo, hi } = viewOf(it)
    const [l, w] = [F.PAD + it.x * F.UNIT, it.w * F.UNIT]
    return { x: (v) => l + ((v - lo) / (hi - lo)) * w, v: (x) => lo + ((x - l) / w) * (hi - lo), y: F.PAD + (figure.h - it.y) * F.UNIT, lo, hi }
  }
  function handles(svg, figure, v) {
    const p = place(figure)
    for (const k of v.i === 'le' ? ['b'] : v.i === 'ge' ? ['a'] : v.i ? ['a', 'b'] : []) if (v[k] >= p.lo && v[k] <= p.hi) svg.insertAdjacentHTML('beforeend', `<g class="cs-edge" data-edge="${k}"><circle cx="${p.x(v[k])}" cy="${p.y}" r="18"/><circle cx="${p.x(v[k])}" cy="${p.y}" r="6"/></g>`)
  }
  let pull = null
  parts.paper.el.addEventListener('pointerdown', (e) => {
    const h = e.target.closest?.('.cs-edge')
    if (!h || e.button) return
    e.preventDefault()
    settle()
    pull = { edge: h.dataset.edge, id: e.pointerId, x: e.clientX, frame: 0 }
    parts.paper.el.setPointerCapture(e.pointerId)
    parts.paper.el.classList.add('pulling')
  })
  const follow = () => {
    pull.frame = 0
    const svg = parts.paper.el.querySelector('svg')
    if (!svg || !shown?.figure) return
    const x = new DOMPoint(pull.x, 0).matrixTransform(svg.getScreenCTM().inverse()).x
    trial = cleanView(V.pulledTo(shown.v, pull.edge, place(shown.figure).v(x)))
    draw()
  }
  parts.paper.el.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pull?.id) return
    pull.x = e.clientX
    pull.frame ||= requestAnimationFrame(follow)
  })
  for (const end of ['pointerup', 'pointercancel']) parts.paper.el.addEventListener(end, (e) => {
    if (e.pointerId !== pull?.id) return
    if (pull.frame) cancelAnimationFrame(pull.frame), follow()
    pull = null
    parts.paper.el.classList.remove('pulling')
    settle()
  })

  function numbers(sheet, at, v) {
    const list = V.numbersOf(sheet, at, v, comma)
    if (!list.length) return put('nums', '')
    const label = (n) => (Array.isArray(n) ? `${n[0]} <i>${nameHtml(n[1])}</i>` : n)
    put('nums', `<div>${(all ? list : list.slice(0, 4)).map(([k, n, value, call]) => (call ? `<button type="button" data-num="${k}">` : '<div>') + `<span>${label(n)}</span><b translate="no">${value}</b>${call ? '</button>' : '</div>'}`).join('')}</div>${list.length > 4 ? `<button type="button" class="cs-more" data-do="more" aria-expanded="${all}">${all ? 'Fewer numbers' : 'All numbers'}</button>` : ''}`)
  }

  // ---- changes
  // the view as it is now with something changed, one step of undo
  function change(next) {
    const v = cleanView(next)
    if (!v) return false
    trial = null
    // Enter and leaving the field say the same thing twice: that is one step of undo
    if (JSON.stringify(v) !== JSON.stringify(g.sheet().v)) g.does((sheet) => void (sheet.v = v))
    else draw()
    return true
  }
  // what was only tried becomes the sheet's
  function settle() {
    if (trial) change(trial)
  }
  // "0,5", "1/6" and "sqrt(2)" are numbers in a field
  const read = (text) => {
    const t = S.typed(text, comma)
    const { v, bad } = S.values({ n: [], c: [[S.isNumber(t) ? t : S.typed(`=${text}`, comma)]] })(0, 0)
    return text.trim() && !bad && typeof v === 'number' ? v : null
  }
  function tried(x) {
    const v = shown?.v
    const k = x.dataset.set
    if (!v || !k) return null
    if (k === 'wide') return { ...v, w: V.widthsFor(g.sheet(), v, g.values())[Number(x.value)] }
    const n = read(x.value)
    if (n == null) return null
    if (k === 'share') return V.withChance(v, n)
    if (k[0] === 'p') return { ...v, p: v.p.map((y, i) => (i === Number(k[1]) ? n : y)) }
    const next = { ...v, [k]: n }
    return k === 'w' && !(n > 0) ? null : ['in', 'out'].includes(v.i) && next.a > next.b ? null : next
  }
  el.addEventListener('input', (e) => {
    if (!e.target.dataset?.set) return
    const next = cleanView(tried(e.target))
    e.target.toggleAttribute('aria-invalid', !next && e.target.value.trim() !== '')
    if (next) (trial = next), draw()
  })
  el.addEventListener('change', (e) => {
    const x = e.target
    if (x.dataset?.set) {
      const next = cleanView(tried(x))
      if (!next) say(x.value.trim() ? 'This number does not fit here.' : 'Write a number.', true)
      was = ''
      if (next ? !change(next) : true) (trial = null), draw()
      // as it was understood
      return void (x === doc.activeElement && x.type === 'text' && (x.blur(), (was = ''), draw(), x.focus(), x.select()))
    }
    const what = x.dataset?.axis
    if (!what) return
    settle()
    const v = V.viewOfSheet(g.sheet(), g.values()) || { m: 'dist' }
    if (what === 'm') return x.value === 'dist' ? change(g.sheet().v?.m === 'dist' ? v : V.distView()) : change({ m: x.value })
    if (what === 'd') return change({ ...V.distView(x.value), i: v.i || 'in', cum: v.cum })
    if (what === 'c') return change({ ...v, x: Number(x.value), n: undefined, w: undefined, s: undefined })
    if (what === 'n') return change({ ...v, n: Number(x.value) })
    g.does((sheet) => {
      if (what === 'k') return void ((sheet.f.k = x.value), delete sheet.f.p, delete sheet.f.l, !x.value && sheet.v?.m === 'res' && delete sheet.v, x.value && alone() && !sheet.f.h && (sheet.f.e = 1))
      const c = Number(x.value)
      const other = what === 'x' ? 'y' : 'x'
      // the same quantity on both: they change places
      if (sheet.f[other] === c) sheet.f[other] = sheet.f[what]
      sheet.f[what] = c
    })
  })
  el.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !e.target.dataset?.set || e.isComposing || e.ctrlKey || e.metaKey) return
    e.preventDefault()
    e.stopPropagation()
    e.target.dispatchEvent(new Event('change', { bubbles: true }))
  })
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button, [data-pt]')
    if (!b) return
    settle()
    const v = shown?.v
    const { tog, kind, num } = b.dataset
    if (b.dataset.pt) {
      if (!g.sheet().f?.k || !shown.rows || v.m === 'res') return
      const row = shown.rows[Number(b.dataset.pt)]
      return g.does((sheet) => {
        const s = new Set(sheet.f.s || [])
        if (!s.delete(row)) s.add(row)
        sheet.f.s = [...s]
      })
    }
    if (tog) return change({ ...v, [tog]: !v[tog] })
    if (kind) return change(V.nextInterval(v, kind))
    if (num) {
      const [, name, , call] = V.numbersOf(g.sheet(), g.values(), v).find((n) => n[0] === num)
      const to = V.under(g.sheet(), v.x, call, g.values())
      if (!to) return say('There is no room under the column.', true)
      g.does(() => void g.put(v.x, to.r, to.text))
      return g.choose(v.x, to.r, { focus: false })
    }
    const go = b.dataset.do
    if (go === 'more') return (all = !all), draw()
    if (go === 'dist') return change(V.distView())
    if (go === 'graph') {
      if (g.sheet().f?.e && alone() && ['points', 'joined'].includes(v.m)) delete g.sheet().f.e // from now on the graph says it
      graph(shown.figure, v)
    }
    if (go === 'line') line(S.fitLine(S.fitted(g.sheet(), g.values()), comma, units))
    if (go === 'from') {
      const c = S.numeric(g.sheet(), g.values())[0]
      const n = Object.fromEntries(V.numbersOf(g.sheet(), g.values(), { m: 'hist', x: c, n: -1 }).map((x) => [x[0], x[2]]))
      const p = ['mean', 's'].map((k) => read(n[k].replace('−', '-')))
      return change({ ...V.distView('normal', p), i: v.i, cum: v.cum }) || say('These numbers make no distribution.', true)
    }
    if (go === 'freq') {
      const got = V.frequency(g.sheet(), g.values(), v)
      if (got.why) return say(got.why, true)
      g.does(() => got.sheet)
      g.choose(got.c, 0, { focus: false })
    }
  })
  // draw: after the sheet changed; settle: before anyone takes the sheet; view: another picture of it
  return { draw: () => ((trial = null), draw()), settle, view: (v) => v && change(v) }
}
