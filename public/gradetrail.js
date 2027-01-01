// Where the points of a task's gradings come from, side by side (the History tab), and the same as text to pass on. No DOM.
// Everything is read from the gradings as they are kept, so old ones work too. What a row is about in the answer is not
// kept: a task in parts says which part stayed the same, any other task only whether the whole answer did.
// The words of a big miss stay hidden here as in the first view of the Grade tab (ways.js), until they are asked for, and
// they can be asked for only once the guidelines are open. What a grading says of a fault opens with that grading
// (`lock`, the share of the points). As text, for another app, a closed task has its points and parts only.
import { markEmpty, levelOfRow, kindOf, guideOpen, lockAt, mayOpen } from './ways.js'
import { answerSignature } from './answer.js'

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0)
const flat = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()
const label = (v) => String(v ?? '').replace(/\)$/, '').trim()
const words = (s) => new Set(String(s).toLowerCase().match(/[\p{L}\p{N}]+/gu) || [])
const alike = (a, b) => {
  const [x, y] = [words(a), words(b)]
  return x.size + y.size ? (2 * [...x].filter((w) => y.has(w)).length) / (x.size + y.size) : 0
}
// "a) The energy", "Part b: …" -> the part it names, when the task has it
const partOf = (criterion, labels) => {
  const m = flat(criterion).match(/^(?:(?:part|kohta|osa)\s+)?([\p{L}\d]{1,8})\s*[).:]/iu)
  return m ? labels.find((l) => l.toLowerCase() === m[1].toLowerCase()) : undefined
}

// ---------------------------------------------------------------- what stands in an answer
const bare = (s) => String(s ?? '').replace(/\\(?:left|right|displaystyle|[,;:! ])/g, '').replace(/[\s{}$]+/g, '').toLowerCase()
// a quoted step as the pieces that can be looked for: its formulas, or its words when it has none
const pieces = (step) => {
  const maths = [...String(step ?? '').matchAll(/\$([^$]+)\$/g)].map((m) => bare(m[1])).filter((s) => s.length >= 4)
  const all = bare(step)
  return maths.length ? maths : all.length >= 6 ? [all] : []
}
const standsIn = (step, text) => {
  const p = pieces(step)
  return p.length > 0 && p.every((x) => text.includes(x))
}
// everything a grading says, so that a fault it told of in other words is not called silent
const saidIn = (r) => bare([...(r.issues || []).flatMap((i) => [i?.step, i?.explanation, i?.fix]), ...(r.criteria || []).map((c) => c?.comment), ...(r.parts || []).map((p) => p?.comments), ...(r.improvements || []).map((t) => t?.tip), r.verdict, r.to_full_points].join(' \u0001 '))

// ---------------------------------------------------------------- the rows of all gradings, matched
// { gradings: [{ i, at, points, max, rowsSum, same, news, silent … }], rows: [{ part, name, head, hidden, cells }] }
// cells[k]: { awarded, possible, level, comment, gap, by (points since the grading before), still (its part of the answer
// is the same as then), weight (what it could give then, when that changed) } or null.
// toText(html): an answer as text with its formulas in $…$
export function trailOf(task, { toText, lock }) {
  const open = guideOpen(task, lock)
  const list = (task?.gradings || []).map((entry, i) => ({ entry, i })).filter(({ entry }) => entry?.result)
  const has = (html) => Boolean(String(toText(html)).trim())
  const rows = []
  const gradings = list.map(({ entry, i }) => {
    const r = entry.result
    const parts = Array.isArray(entry.partSnapshots) ? entry.partSnapshots : null
    const whole = typeof entry.answerSnapshot === 'string' ? entry.answerSnapshot : null
    const answers = parts?.length ? parts.map((p) => ({ part: label(p.label), html: p.answerHtml || '' })) : whole == null ? null : [{ part: '', html: whole }]
    return {
      i, entry, at: entry.at, points: num(r.points), max: num(r.max_points), open: mayOpen(r.points, r.max_points, lock),
      g: { ...markEmpty(entry, has), points: num(r.points), max_points: num(r.max_points) },
      answers: answers?.map((a) => ({ ...a, sign: answerSignature(a.html), text: String(toText(a.html)).trim() })) || null,
    }
  })
  gradings.forEach((x, k) => {
    const { g } = x
    const parts = Array.isArray(g.parts) ? g.parts : []
    const labels = parts.map((p) => label(p.label))
    const before = gradings[k - 1]
    x.same = sameAnswer(before, x)
    const cell = (awarded, possible, level, more) => ({ awarded: num(awarded), possible: num(possible), level, ...more })
    const locked = new Set()
    for (const p of parts) {
      const level = levelOfRow({ part: label(p.label), awarded: num(p.points), possible: num(p.max_points), ...(p.empty ? { empty: true } : {}) }, g)
      if (level === 'lock') locked.add(label(p.label))
      let row = rows.find((o) => o.head && o.part === label(p.label))
      if (!row) rows.push((row = { head: true, part: label(p.label), name: '', cells: [] }))
      row.cells[k] = cell(p.points, p.max_points, level, { comment: flat(p.comments), gap: flat(p.gap) })
    }
    const items = (Array.isArray(g.criteria) ? g.criteria : []).filter((c) => c && typeof c === 'object').map((c, at) => {
      const row = { awarded: num(c.awarded), possible: num(c.possible) }
      const own = levelOfRow(row, g)
      const part = labels.find((l) => l === label(c.part)) || partOf(c.criterion, labels) || ''
      // the line of the guidelines it stands for, the same in every grading by the same guidelines and question
      const id = g.asked && c.row ? `${g.asked} ${c.row}` : ''
      const seen = /^none$/i.test(flat(c.evidence)) ? '' : flat(c.evidence)
      return { id, name: flat(c.criterion), part, at, cell: cell(c.awarded, c.possible, own !== 'full' && locked.has(part) ? 'lock' : own, { comment: flat(c.comment), gap: flat(c.gap), seen, basis: flat(c.basis), recheck: c.recheck === true }) }
    })
    // the same row again: by its words, then by words that are nearly the same, then by its place when nothing else changed
    const open = rows.filter((o) => !o.head)
    const take = (item, row) => {
      row.cells[k] = item.cell
      Object.assign(row, { id: item.id, name: item.name, at: item.at, size: items.length })
      item.row = row
    }
    // two rows with an id of the same guidelines are the same row only by that id
    const other = (a, b) => a.id && b.id && a.id !== b.id && a.id.split(' ')[0] === b.id.split(' ')[0]
    const free = (item) => open.filter((o) => !o.cells[k] && o.part === item.part && !other(o, item))
    for (const it of items) {
      const row = it.id && free(it).find((o) => o.id === it.id)
      if (row) take(it, row)
    }
    for (const it of items.filter((x2) => !x2.row)) {
      const row = free(it).find((o) => bare(o.name) === bare(it.name))
      if (row) take(it, row)
    }
    const pairs = items.filter((it) => !it.row).flatMap((it) => free(it).map((o) => ({ it, o, how: alike(it.name, o.name) }))).filter((p) => p.how >= 0.6).sort((a, b) => b.how - a.how)
    for (const { it, o } of pairs) if (!it.row && !o.cells[k]) take(it, o)
    for (const it of items.filter((x2) => !x2.row)) {
      const row = free(it).find((o) => o.cells[k - 1] && o.at === it.at && o.size === items.length && o.cells[k - 1].possible === it.cell.possible)
      if (row) take(it, row)
      else {
        const made = { part: it.part, name: '', cells: [] }
        rows.push(made)
        take(it, made)
      }
    }
    x.sum = items.length ? items.reduce((a, it) => a + it.cell.awarded, 0) : null
    x.sumMax = items.reduce((a, it) => a + it.cell.possible, 0)
  })
  for (const row of rows) {
    row.cells = gradings.map((_, k) => row.cells[k] || null)
    row.cells.forEach((c, k) => {
      const was = k && row.cells[k - 1]
      if (!c || !was) return
      c.by = c.awarded - was.awarded
      c.still = row.part && gradings[k].answers?.some((a) => a.part) ? samePart(gradings[k - 1], gradings[k], row.part) : gradings[k].same
      if (c.recheck) c.still = true // the grader held the work against the last time itself
      if (c.possible !== was.possible) c.weight = was.possible
    })
    const seen = row.cells.filter(Boolean)
    row.hidden = !row.head && !solved(gradings) && seen.every((c) => c.level === 'lock')
  }
  gradings.forEach((x, k) => k && Object.assign(x, faults(gradings[k - 1], x)))
  // the parts in their order, each with its rows; rows of no part last
  const order = rows.filter((r) => r.head).map((r) => r.part)
  const placed = [...order.flatMap((p) => rows.filter((r) => r.part === p).sort((a, b) => Boolean(b.head) - Boolean(a.head))), ...rows.filter((r) => !order.includes(r.part))]
  return { gradings, rows: placed, open, lock: lockAt(lock), hides: placed.some((r) => r.hidden) }
}
const solved = (gradings) => Boolean(gradings.length) && kindOf(gradings.at(-1).g) === 'full'
const samePart = (a, b, part) => {
  const [x, y] = [a, b].map((g) => g.answers?.find((s) => s.part === part))
  return Boolean(x && y) && x.sign === y.sign
}
const sameAnswer = (a, b) => Boolean(a?.answers && b.answers) && a.answers.length === b.answers.length && a.answers.every((x) => samePart(a, b, x.part))

// A fault that is named now although the line it quotes stood there last time and nothing was said of it, and the other
// way round. Only lines that are found word for word count.
function faults(before, now) {
  if (!before.answers || !now.answers) return {}
  const [was, is] = [before, now].map((x) => x.answers.map((a) => bare(a.text)).join('\u0001'))
  const issues = (x) => (x.entry.result.issues || []).filter((i) => i && i.type !== 'figure')
  const silent = (x) => {
    const said = saidIn(x.entry.result)
    return (i) => !pieces(i.step).some((p) => said.includes(p))
  }
  const there = (i) => standsIn(i.step, was) && standsIn(i.step, is)
  return { late: issues(now).filter(there).filter(silent(before)), gone: issues(before).filter(there).filter(silent(now)) }
}

// ---------------------------------------------------------------- as text, to pass on
const rowText = (c) => `${c.awarded}/${c.possible}`
const signed = (n) => (n > 0 ? `+${n}` : `−${-n}`)
// max: the newest gradings that fit in so many characters (all when it is not given)
export function trailText(task, { toText, title = task?.title, max = Infinity, only = false, lock }) {
  const { gradings, rows: every, open, lock: share } = trailOf(task, { toText, lock })
  const rows = open ? every : every.filter((r) => r.head)
  const blocks = gradings.map((x, k) => {
    const r = x.entry.result
    const before = gradings[k - 1]
    const line = (row) => {
      const c = row.cells[k]
      if (!c) return []
      const notes = [c.by ? `${signed(c.by)} since the grading before${c.still ? ', although this part of the answer is the same' : ''}` : '', c.weight != null ? `worth ${c.weight} before` : ''].filter(Boolean)
      return [`- ${row.head ? `Part ${row.part})` : row.name}: ${rowText(c)}${notes.length ? ` (${notes.join('; ')})` : ''}${c.comment && x.open ? `. ${c.comment}` : ''}${c.recheck ? ' The same work as last time: the earlier points were wrong.' : ''}${c.seen && x.open ? ` Judged by: "${c.seen}"` : ''}${c.basis && x.open ? ` Lost because of: "${c.basis}"` : ''}`]
    }
    const given = r.check?.given
    const taken = (name, list) => (list || []).map((d) => `- ${name}: ${flat(d.demand)}, ${num(d.points)} p. ${flat(d.reason)}`.trim())
    const fault = (i) => `${i.severity === 'major' ? 'Major' : 'Minor'}${i.step ? `, "${flat(i.step)}"` : ''}: ${flat(i.explanation)}${i.fix ? ` Fix: ${flat(i.fix)}` : ''}`
    const odd = [
      ...(before && x.same && x.points !== before.points ? [`- The answer is the same as in grading ${k}, the points are not (${before.points} → ${x.points}).`] : []),
      ...(x.sum != null && x.sumMax === x.max && x.sum !== x.points ? [`- The rows add up to ${x.sum}, the points are ${x.points}.`] : []),
      ...((x.open && x.late) || []).map((i) => `- Named only now, though the line stood there last time: "${flat(i.step)}"`),
      ...((x.open && x.gone) || []).map((i) => `- Named last time and not now, though the line still stands: "${flat(i.step)}"`),
    ]
    const section = (name, lines) => (lines.length ? [`${name}:`, ...lines] : [])
    return [
      `## Grading ${k + 1}: ${x.points}/${x.max}`,
      [x.at, x.entry.model, x.entry.lang === 'fi' ? 'in Finnish' : '', given?.length > 1 ? `two graders gave ${given.map(num).join(' and ')}${r.check.settled ? ', a third settled it' : ''}` : ''].filter(Boolean).join(' · '),
      ...section('Points', rows.flatMap(line)),
      ...section('Stands out', odd),
      ...(x.open ? [] : [`Its comments open in Desq from ${share}% of the points.`]),
      ...section('Faults named', ((x.open && r.issues) || []).filter(Boolean).map((i) => `- ${fault(i)}`)),
      ...section('Question and guidelines', !x.open ? [] : [...taken('Not asked, nothing lost', r.unasked), ...taken('The question went first', r.corrected), ...taken('Disputed, the guidelines hold', r.disputed)]),
      ...(r.verdict && x.open ? [`Verdict: ${flat(r.verdict)}`] : []),
      ...(!x.answers ? ['The answer was not kept with this grading.'] : x.same ? [`Answer: the same as in grading ${k}.`] : ['Answer:', ...x.answers.map((a) => `${a.part ? `${a.part}) ` : ''}${a.text || '(empty)'}`)]),
    ].join('\n')
  })
  let used = 0
  let from = blocks.length
  while (from > 0 && (from === blocks.length || used + blocks[from - 1].length <= max)) used += blocks[--from].length + 2
  // the first block that is shown must carry its answer, also when it is the same as in one that is left out
  const first = from && gradings[from].same ? [`Answer in grading ${from + 1}:\n${gradings[from].answers.map((a) => `${a.part ? `${a.part}) ` : ''}${a.text || '(empty)'}`).join('\n')}`] : []
  const shown = [...(from ? [`(${from} older gradings left out)`] : []), ...first, ...blocks.slice(from)]
  if (only) return shown.join('\n\n')
  const parts = task.parts || []
  const statement = (t) => String(toText(t.promptHtml || t.promptHtmlFi || '')).trim()
  return [
    `# ${flat(title) || 'Untitled task'}`, `id: ${task.id}`,
    '## Statement', statement(task), ...parts.map((p) => `${p.label}) (${num(p.maxPoints)} p) ${statement(p)}`),
    ...(open && String(task.guidelines || '').trim() ? ['## Marking guidelines', String(task.guidelines).trim()] : []),
    ...shown,
  ].filter(Boolean).join('\n\n')
}

// ---------------------------------------------------------------- the History tab
const MAX_SHOWN = 40 // as many as the chart over it
const LOCK = '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><rect x="3.4" y="7" width="9.2" height="6.6" rx="1.8"/><path d="M5.4 7V5.2a2.6 2.6 0 0 1 5.2 0V7"/></svg>'
// c: { trail, at (which grading is looked at, its place in task.gradings), all (hidden rows are shown), esc, rich,
// when(iso), checked(check), diff(a, b) }
export function trailHtml(c) {
  const { esc, rich, trail } = c
  const all = c.all && trail.open
  const { gradings, rows } = trail
  if (!rows.length) return ''
  const k = Math.max(0, gradings.findIndex((x) => x.i === c.at))
  const from = Math.max(0, Math.min(k, gradings.length - MAX_SHOWN))
  const cols = gradings.slice(from, from + MAX_SHOWN).map((x, j) => ({ x, k: from + j }))
  const hid = (row) => row.hidden && !all
  const nameOf = (row) => (row.head ? `<b>Part ${esc(row.part)})</b>` : hid(row) ? `<span class="ht-hid">${LOCK}<span>A hidden row</span></span>` : rich(row.name))
  const cellHtml = (row, n) => {
    const v = row.cells[n]
    if (!v) return '<td class="none" aria-label="Not a row of this grading">·</td>'
    const odd = v.by && v.still
    return `<td class="${[v.level, n === k ? 'on' : '', odd ? 'odd' : ''].filter(Boolean).join(' ')}"><span class="ht-p">${v.awarded}/${v.possible}</span>${v.by ? `<small class="${v.by > 0 ? 'up' : 'down'}">${signed(v.by)}</small>` : ''}</td>`
  }
  const table = `<div class="ht-scroll" tabindex="0" role="region" aria-label="Points of each row, one column for each grading"><table class="ht">
    <thead><tr><th scope="col"><span class="sr-only">Row</span></th>${cols.map(({ x, k: n }) => `<th scope="col"${n === k ? ' class="on"' : ''}><button type="button" data-trail="${x.i}" aria-pressed="${n === k}"><span>${n + 1}</span><small>${esc(c.when(x.at))}</small></button></th>`).join('')}</tr></thead>
    <tbody>${rows.filter((r) => cols.some(({ k: n }) => r.cells[n])).map((r) => `<tr${r.head ? ' class="head"' : ''}><th scope="row">${nameOf(r)}</th>${cols.map(({ k: n }) => cellHtml(r, n)).join('')}</tr>`).join('')}</tbody>
    <tfoot><tr><th scope="row">Points</th>${cols.map(({ x, k: n }) => `<td${n === k ? ' class="on"' : ''}>${x.points}/${x.max}</td>`).join('')}</tr></tfoot>
  </table></div>`
  return `<section class="ht-box"><div class="ht-top"><h3>Where the points come from</h3><button type="button" class="btn" data-trail-copy>Copy all gradings</button></div>
    ${table}
    ${rows.some((r) => cols.some(({ k: n }) => r.cells[n]?.by && r.cells[n].still)) ? '<p class="ht-key"><i></i><span>The points changed, but what you wrote there did not.</span></p>' : ''}
    ${trail.hides && !trail.open ? `<p class="muted">The full grading opens at ${trail.lock}%</p>` : trail.hides ? `<button type="button" class="lnk ht-all" data-trail-all aria-pressed="${Boolean(all)}">${all ? 'Hide what is still to be found' : 'Show the hidden rows too'}</button>` : ''}
    ${lookHtml(c, k, hid, nameOf)}</section>`
}
// what happened between a grading and the one before it
function lookHtml(c, k, hid, nameOf) {
  const { rich, trail } = c
  const x = trail.gradings[k]
  const all = c.all && trail.open && x.open
  const before = trail.gradings[k - 1]
  const item = (cls, html) => `<li class="${cls}">${html}</li>`
  const out = []
  if (before && x.same) out.push(x.points === before.points ? item('', 'The answer and the points are the same as in the grading before.') : item('odd', `<span>The answer is the same as in the grading before, but the points are not:</span> <b>${before.points} → ${x.points}</b>`))
  if (x.sum != null && x.sumMax === x.max && x.sum !== x.points) out.push(item('odd', `<span>The rows do not add up to the points:</span> <b>${x.sum} ≠ ${x.points}</b>`))
  for (const r of trail.rows) {
    const v = r.cells[k]
    if (!v) {
      if (before && r.cells[k - 1]) out.push(item('', `<span>${nameOf(r)}</span> <small>This row was in the grading before and is not in this one.</small>`))
      continue
    }
    if (before && !r.cells[k - 1]) out.push(item('', `<span>${nameOf(r)}</span> <small>A new row in this grading.</small>`))
    if (v.weight != null) out.push(item('odd', `<span>${nameOf(r)}</span> <small>What this row is worth has changed.</small> <b>${v.weight} → ${v.possible}</b>`))
    if (v.by && v.still) out.push(item('odd', `<span>${nameOf(r)}</span> <small>${v.recheck ? 'Your work here is the same as last time. The points changed because the earlier grading was wrong here.' : 'What you wrote here did not change, but the points did.'}</small> <b>${v.awarded - v.by} → ${v.awarded}</b>`))
  }
  // a quoted line says where a fault is: only once everything is shown
  const seen = all || (x.open && !trail.hides)
  const quotes = (list, text, one) => {
    if (!list?.length) return
    if (!seen) out.push(item('odd', `<span>${one}</span>`))
    else for (const i of list) out.push(item('odd', `<small>${text}</small> <span>${rich(i.step)}</span>`))
  }
  quotes(x.late, 'Named only now, but this line was there last time too:', 'A fault is named only now, but its line was there last time too.')
  quotes(x.gone, 'Named last time and not now, but this line still stands:', 'A fault from last time is not named now, but its line still stands.')
  const rows = trail.rows.filter((r) => r.cells[k] && r.cells[k].awarded < r.cells[k].possible).map((r) => {
    const v = r.cells[k]
    const why = all || kindOf(x.g) === 'full' ? v.comment || v.gap : hid(r) || v.level === 'lock' ? '' : v.gap
    return why ? `<li><span>${nameOf(r)}</span> <b>${v.awarded}/${v.possible}</b><small>${rich(why)}</small>${all && v.seen ? `<small><span>Judged by this place:</span> <span>${rich(v.seen)}</span></small>` : ''}</li>` : ''
  }).join('')
  const was = (a) => before.answers.find((b) => b.part === a.part)?.text || ''
  const diffs = before && x.answers && before.answers && !x.same
    ? x.answers.filter((a) => a.sign !== before.answers.find((b) => b.part === a.part)?.sign).map((a) => `${a.part ? `<h4 class="diff-field">Part ${c.esc(a.part)})</h4>` : ''}${was(a) === a.text ? '<p class="muted">A figure or a picture is not the same.</p>' : `<div class="diff" translate="no">${c.diff(was(a), a.text)}</div>`}`).join('')
    : ''
  const said = c.checked(x.entry.result.check)
  return `<div class="ht-look"><h4>Grading ${k + 1}</h4>
    ${out.length ? `<ul class="ht-notes">${out.join('')}</ul>` : before ? '<p class="muted">Nothing stands out against the grading before.</p>' : ''}
    ${rows ? `<h5>Points lost</h5><ul class="ht-lost">${rows}</ul>` : ''}
    ${diffs ? `<details><summary>What you changed in the answer</summary>${diffs}</details>` : ''}
    ${said ? `<p class="usage">${said}</p>` : ''}
    <button type="button" class="lnk" data-trail-open="${x.i}">Open this grading</button></div>`
}
