// The page Profile: who works here, the last weeks, the two roads of Academy, what has been reached, and the way to the
// places that have no tab on a phone. Only what is handed in is drawn; no DOM (test/profilepage.test.mjs).
import * as Lit from './lit.js'

export const WEEKS = 15
const DAY = 864e5
const noon = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12)
const keyOf = (d) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`

// The last weeks, Monday first, the week of today at the end: [[{ date, n, step, ahead }, … 7], …], from the times of the gradings.
// step: 0 to 4, how full a day is beside the fullest ones (one day of thirty doesn't make all others look empty)
export function weeksOf(times, now = new Date(), weeks = WEEKS) {
  const count = new Map()
  for (const at of times) {
    const d = new Date(at)
    if (!Number.isNaN(+d)) count.set(keyOf(d), (count.get(keyOf(d)) || 0) + 1)
  }
  const today = noon(now)
  const monday = new Date(+today - ((today.getDay() + 6) % 7) * DAY)
  const out = Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, d) => {
    const date = noon(new Date(+monday + ((w - weeks + 1) * 7 + d) * DAY))
    return { date, n: count.get(keyOf(date)) || 0, ahead: +date > +today }
  }))
  const some = out.flat().map((x) => x.n).filter(Boolean).sort((a, b) => a - b)
  const much = Math.max(4, some[Math.floor(some.length * 0.9)] || 0)
  for (const x of out.flat()) x.step = x.n ? Math.min(4, Math.max(1, Math.ceil((4 * x.n) / much))) : 0
  return out
}
// on how many days something was graded
export const daysOf = (times) => new Set(times.map((at) => new Date(at)).filter((d) => !Number.isNaN(+d)).map(keyOf)).size

const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export function weeksHtml(weeks) {
  const n = weeks.flat().reduce((a, x) => a + x.n, 0)
  // a month is named over its first week, unless the one before stands too near
  let last = -9
  const heads = weeks.map((w, i) => {
    const first = w.find((x) => x.date.getDate() === 1) || (i === 0 && w[0])
    if (!first || i - last < 3 || i > weeks.length - 2) return '<span></span>'
    last = i
    return `<span>${MONTH[first.date.getMonth()]}</span>`
  }).join('')
  return `<div class="pr-weeks" role="img" aria-label="${n} ${n === 1 ? 'grading' : 'gradings'} in ${weeks.length} weeks" style="--weeks: ${weeks.length}"><div class="pr-months" aria-hidden="true">${heads}</div><div class="pr-days" aria-hidden="true">${weeks.flat().map((x) => `<i class="${x.ahead ? 'f' : `s${x.step}`}"></i>`).join('')}</div></div>`
}

// d: { name, letter, line: [words], stats: [[number, words]], tone, roads: [{ space, name, walked, total, next }], times, now,
//      medals, medalsOf, rows, more: [{ href or act, icon, name, note, count, cls }] }. h: { esc }
export function profileHtml(d, { esc }) {
  const weeks = weeksOf(d.times, d.now)
  const n = weeks.flat().reduce((a, x) => a + x.n, 0)
  const row = (r) => {
    const inner = `<span class="pr-ic" aria-hidden="true"><svg class="ic" viewBox="0 0 16 16">${r.icon}</svg></span><span class="pr-rn"><b>${r.name}</b>${r.note ? `<small>${r.note}</small>` : ''}</span>${r.count ? `<span class="pr-count">${r.count}</span>` : ''}${Lit.CHEV}`
    return `<li${r.cls ? ` class="${r.cls}"` : ''}>${r.href ? `<a class="pr-row" href="${r.href}">${inner}</a>` : `<button type="button" class="pr-row" data-pr="${r.act}">${inner}</button>`}</li>`
  }
  const road = (r) => `<button type="button" class="pr-road ${r.space}" data-pr="road" data-space-to="${r.space}"><span class="pr-rh"><b>${r.name}</b><span>${r.walked} of ${r.total} ${r.total === 1 ? 'set' : 'sets'} walked</span></span><span class="pr-bar" aria-hidden="true">${r.walked ? `<i style="width: ${((100 * r.walked) / r.total).toFixed(1)}%"></i>` : ''}</span>${r.next ? `<span class="pr-next"><span>Next on the road</span><span>${r.next}</span></span>` : ''}</button>`
  return `<section class="pr-band ${Lit.litCls(d.tone)}" style="${Lit.styleOf(d.tone)}">${Lit.artHtml(d.tone)}
      <div class="pr-who"><span class="pr-face" aria-hidden="true" translate="no">${d.letter ? esc(d.letter) : '<svg class="ic" viewBox="0 0 16 16"><circle cx="8" cy="5.5" r="2.7"/><path d="M3 13.5c.6-2.7 2.5-4 5-4s4.4 1.3 5 4"/></svg>'}</span><div><h1>${d.name}</h1><p>${d.line.map((x) => `<span>${x}</span>`).join('<i aria-hidden="true">·</i>')}</p></div></div>
      <div class="pr-stats">${d.stats.map(([b, l]) => `<div><b>${b}</b><span>${l}</span></div>`).join('')}</div></section>
    <div class="pr-cols"><div class="pr-main">
      ${d.roads.length ? `<section class="pr-card"><div class="sech"><h2>Your road</h2></div>${d.roads.map(road).join('')}</section>` : ''}
      <section class="pr-card"><div class="sech"><h2>Your weeks</h2><span class="grow"></span><span class="muted small">${n} ${n === 1 ? 'grading' : 'gradings'} in ${weeks.length} weeks</span></div>${weeksHtml(weeks)}</section>
      <section class="pr-card"><div class="sech"><h2>Milestones</h2><span class="grow"></span><span class="muted small">${d.medalsOf}</span></div>${d.medals ? `<div class="medals">${d.medals}</div>` : '<p class="muted">None yet. Finish every task of a level set, master a skill, or get full points on a first try without help.</p>'}</section>
    </div><nav class="pr-side" aria-label="Your places"><ul class="pr-first">${d.rows.map(row).join('')}</ul><ul class="pr-last">${d.more.map(row).join('')}</ul></nav></div>`
}
