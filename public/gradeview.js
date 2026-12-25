// The Grade tab: what a grading says first, and the full grading behind one button. HTML only; public/app.js puts it on
// the page and answers the buttons (data-gv). Look: public/gradeview.css, the rules for kinds and levels: public/ways.js.
//
// The first view never tells what is missing. It shows the points, the kind of problem and what to do next. A row of
// points is full (a check), partly there (yellow, with the kind of gap) or a big miss: a small lock, and in place of
// its text a few blurred words that are not the text, so that nothing can be read out of the page by accident either.
import { kindOf, rowsOf, levelOfRow, cleanFirst, cleanWay, cleanCompare, cleanSlip } from './ways.js'
import { courseOf } from './courses.js'

const sv = (d) => `<svg class="ic" viewBox="0 0 16 16" aria-hidden="true">${d}</svg>`
export const ICONS = {
  ok: sv('<path d="m3.5 8.5 3 3 6-7"/>'),
  some: sv('<circle cx="8" cy="8" r="5.4"/><path class="f" d="M8 2.6a5.4 5.4 0 0 0 0 10.8z"/>'),
  polish: sv('<path d="M10.9 2.9l2.2 2.2L5.6 12.6l-2.9.7.7-2.9zM9.4 4.4l2.2 2.2"/>'),
  way: sv('<path d="M3 13c0-5 10-3.5 10-9.5M13 3.5 10.8 5.600M13 3.500l1.7 2.400M3 13V3.5"/>'),
  up: sv('<path d="m4 10 4-4 4 4"/>'),
  again: sv('<path d="M13 8a5 5 0 1 1-1.5-3.6M13 2.500v2.500h-2.5"/>'),
  look: sv('<circle cx="7" cy="7" r="4"/><path d="m10 10 3.5 3.5"/>'),
  plus: sv('<path d="M8 3.500v9M3.5 8h9"/>'),
  lock: sv('<rect x="3.4" y="7" width="9.2" height="6.6" rx="1.8"/><path d="M5.4 7V5.2a2.6 2.6 0 0 1 5.2 0V7"/>'),
  back: sv('<path d="M6 3 3 6l3 3M3 6h6.500a3.500 3.500 0 0 1 0 7H7"/>'),
  empty: sv('<circle cx="8" cy="8" r="5.4" stroke-dasharray="2.4 2.440"/>'),
  next: sv('<path d="m6 3.5 4.5 4.500L6 12.5"/>'),
}
const MARK = `<svg class="tu-mark" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="2.7"/><g>${[0, 1, 2, 3, 4, 5].map((i) => `<circle cx="${(12 + 7 * Math.sin((i * Math.PI) / 3)).toFixed(2)}" cy="${(12 - 7 * Math.cos((i * Math.PI) / 3)).toFixed(2)}" r="1.85"/>`).join('')}</g></svg>`

const TITLE = { slip: 'A small slip', gaps: 'The idea is right', idea: 'An idea is missing', empty: 'Not all is answered' }
const LINE = {
  full: 'It holds. Full points never depend on the method you choose.',
  slip: 'The method is right from start to finish.',
  gaps: 'Nothing big is missing. A few small gaps cost the points.',
  idea: 'A part of the answer stands. One idea that it needs is not there yet.',
  empty: 'What you wrote holds. The rest has no answer yet.',
}
const THINK = {
  idea: 'Read your lines like someone who wants to be convinced and has not seen the task before. Which claim would they stop at first?',
  gaps: 'Read your lines one at a time and ask of each: how do I know this? Where does the answer only say it?',
  empty: 'Read the entire task once more, from the first word to the last. What does it ask for that you have not answered yet?',
  slip: 'Go through your lines slowly and compare each one with the line before it. Is every sign and number still the same?',
}

const heading = (t) => `<h4 class="gv-h">${t}</h4>`
const button = (act, icon, title, sub, cls = '') => `<button type="button" class="${cls}" data-gv="${act}"><i class="${icon === 'ai' ? 'ai' : ''}">${icon === 'ai' ? MARK : ICONS[icon]}</i><span><b>${title}</b><small>${sub}</small></span>${ICONS.next}</button>`
// for a button pressed by mistake: back to what was there before it
const back = `<button type="button" class="gv-back" data-gv="back">${ICONS.back}Go back</button>`
const learn = button('learn', 'ai', 'Learn it with Desq AI', 'Questions and hints, never the answer')

// once the answer has changed since the grading, "Try again" is done: this stands in its place and grades (the .changed
// class, set by renderGradedVersion in app.js)
const regrade = button('grade', 'again', 'Grade the new answer', 'Your answer has changed since this grading', 'lead gv-regrade')

// While Claude grades: the ring turns where the points will stand, and a light goes over the student's own answer, so
// it reads as work on this answer and not as a page that waits for the network. paper: the answer, sanitised;
// stage: 'steps' (the step check runs first) | 'read'; stop: it can be called off (not in a whole set)
export const STAGES = { steps: 'Checking the steps first', read: 'Reading and grading the whole answer' }
// what is being read, under the light. since: when the work began (ms), so that drawing it again does not start it over
const since = (at) => `--gw-at:${-Math.max(0, Date.now() - (at || Date.now()))}ms`
const lightOver = (paper) => (paper ? `<div class="gw-paper" aria-hidden="true" inert translate="no"><div class="gw-text">${paper}</div><i class="gw-light"></i></div>` : '')
// the same for work without points (Lean): a small ring beside the words
export const workingView = ({ title, line, paper, at }) => `<div class="gw gw-small" style="${since(at)}" aria-busy="true">
  <div class="gw-row"><span class="gw-ring" aria-hidden="true"><i></i></span><div role="status"><b>${title}</b><p>${line}</p></div></div>
  ${lightOver(paper)}
</div>`
export const gradingView = ({ max, paper, stage, at, stop }) => `<div class="gv gw" style="${since(at)}" aria-busy="true">
  <div class="gv-top g-top"><div class="ring gw-ring" aria-hidden="true"><i></i><div class="ring-in"><b class="num">–</b><span class="den">/ ${Number(max) || 0}</span></div></div>
    <div role="status"><h3>Grading your answer</h3><p class="gw-stage">${STAGES[stage] || STAGES.read}</p></div></div>
  ${lightOver(paper)}
  <div class="gv-bar"><p class="gv-c">You can open another task meanwhile. A note tells you when this one is ready.</p>${stop ? back : ''}</div>
</div>`

// c: { g (the grading's result), points, max, tutor (Desq AI is there), step ('' | 'try' | 'slip'), found (the slip
// was found in the answer), before (the points of the grading before this one), secondWay, canWay, mechanical, tags,
// guest, full (the html of the full grading), esc, rich }
export function gradeView(c) {
  const { g, points, max, rich, esc, step = '' } = c
  const kind = kindOf({ ...g, points, max_points: max })
  const first = cleanFirst(g.first) || {}
  const way = cleanWay(g.way)
  const slip = kind === 'slip' ? cleanSlip(g.slip) : undefined
  const pct = max > 0 ? Math.max(0, Math.min(100, Math.round((100 * points) / max))) : 0
  const quality = Number.isFinite(g.quality) ? Math.max(0, Math.min(100, g.quality)) : null
  const title = kind === 'full' ? (c.secondWay ? 'Full points again' : 'Full points') : kind === 'idea' && c.mechanical ? 'Not there yet' : g.empty === true ? 'No answer yet' : TITLE[kind]
  const nothing = g.empty === true
  // (a grading made before empty parts were told apart talks of a missing idea: its own words are not used then)
  const line = kind === 'full' ? (c.secondWay ? 'A different way, and it holds on its own.' : LINE.full) : nothing ? 'There is nothing here to grade yet.' : kind === 'empty' ? LINE.empty : kind === 'gaps' && rowsOf(g).some((r) => r.empty) ? 'What you wrote has only small gaps. The rest has no answer yet.' : rich(first.line || LINE[kind])
  const top = `<div class="gv-top g-top score"><div class="ring${kind === 'full' ? ' gv-glow' : ''}" style="background: conic-gradient(var(--${kind === 'full' ? 'ok' : 'accent-text'}) ${pct}%, var(--track) 0)" role="img" aria-label="${points} of ${max} points"><div class="ring-in"><b class="num">${points}</b><span class="den">/ ${max}</span></div></div>
    <div><h3>${title}</h3><p>${line}</p>${quality == null || nothing ? '' : `<div class="gv-q"><span class="muted" title="How well this answer does what it set out to do. The points say how much of the task it solves.">Quality</span><b class="quality">${quality}</b></div><div class="bar pur" aria-hidden="true"><i style="width:${quality}%"></i></div>`}</div></div>`

  const better = c.before != null && points > c.before && !step ? `<div class="gv-better"><b>${c.before} → ${points}</b><span>${first.better ? rich(first.better) : 'Better than last time.'}</span></div>` : ''
  let mid
  if (step === 'try') mid = thinkCard(c, kind, first) + '<div class="gv-ready">' + heading('Whenever you are ready') + '<p class="gv-say">Grade the answer again when you have changed it. It then tells what got better.</p></div>' + `<div class="gv-go">${regrade}${c.tutor ? learn : ''}</div>`
  else if (kind === 'full') mid = `<div class="gv-go">${regrade}</div>` + fullView(c, way)
  else {
    const rows = nothing ? `<p class="gv-say">${READ}</p>` : heading('Where the points are') + rowsHtml(c, kind, step)
    if (kind === 'slip') {
      const shown = step === 'slip' && slip
      mid = (shown ? (c.found ? '' : slipCard(slip, rich)) : '<p class="gv-say">One thing changed on the way and was carried on. What comes after it is judged from there, so it costs points only once.</p>') + rows +
        heading('What now') + `<div class="gv-go">${regrade}${shown ? button('fix', 'again', 'Fix it and grade again', 'Everything after it changes with it', 'lead') : button('try', 'again', 'Find it yourself', 'Check your lines and grade again', 'lead') + (slip ? button('slip', 'look', 'Show me the slip', 'Where it is and what kind. You fix it.') : '')}</div>`
    } else mid = rows + heading('What now') + `<div class="gv-go">${regrade}${kind === 'empty' ? button('try', 'polish', nothing ? 'Write an answer' : 'Answer the rest', nothing ? 'Then grade it' : 'What you have written stays', 'lead') : button('try', 'again', 'Try again', 'Go on from your own answer', 'lead')}${c.tutor ? learn : ''}${c.canWay && points >= Math.ceil((max * 5) / 6) ? button('way', 'way', 'Try another way', 'This one stays as it is') : ''}</div>`
  }
  return `<div class="gv" data-kind="${kind}"${step ? ` data-step="${step}"` : ''}>
    <div class="gv-head">${c.tags || ''}${top}</div>
    <div class="graded-ver" id="graded-ver" role="status"></div>
    <div class="gv-first">${better}${mid}${step ? `<div class="gv-bar">${back}</div>` : ''}${c.guest || ''}</div>
    <div class="gv-full" id="gv-full" hidden>${c.full}</div>
    <button type="button" class="gv-toggle" data-gv="full" aria-expanded="false" aria-controls="gv-full">${ICONS.up}<span class="a">See the full grading</span><small class="a">${kind === 'full' ? 'every issue and fix' : 'shows the fix'}</small><span class="b">Hide the full grading</span></button>
  </div>`

  function fullView(c, way) {
    const shows = c.shows || (() => true) // does this course name belong to the person (public/profile.js)?
    const courses = (way?.courses || []).filter(shows).map(courseOf).filter(Boolean).map((x) => `<b translate="no">${x.id}</b>`)
    const other = way?.shorter && way.shorterCourse && shows(way.shorterCourse) ? courseOf(way.shorterCourse) : null
    const tips = (Array.isArray(g.improvements) ? g.improvements.length : 0) || (Array.isArray(g.issues) ? g.issues.length : 0)
    const compare = c.secondWay ? cleanCompare(g.compare) : undefined
    const about = way?.note ? heading('About this way') + `<p class="gv-say">${rich(way.note)}</p>${courses.length ? `<p class="gv-c"><span>${courses.length > 1 ? 'Courses' : 'Course'}</span> ${courses.join(', ')}</p>` : ''}${way.shorter ? `<p class="gv-c">${other ? `<span>A shorter way exists. It needs only</span> <b translate="no">${other.id}</b>` : 'A shorter way exists.'}</p>` : ''}` : ''
    const go = `<div class="gv-go">${tips ? button('polish', 'polish', 'Polish this answer', tips === 1 ? '1 small thing would lift the quality' : `${tips} small things would lift the quality`) : ''}${c.canWay ? button('way', 'way', 'Try another way', way?.shorter ? 'A shorter one exists. Can you find it?' : 'The same task on a clean page. This one stays.') : ''}</div>`
    const next = tips || c.canWay ? heading('How to improve') + go : ''
    if (compare) {
      const side = (x, n, cls) => `<div class="${cls}"><small>Way ${n}</small><b>${rich(x.name)}</b><p>${rich(x.text)}</p></div>`
      return heading('Beside your first way') + `<div class="gv-cmp">${side(compare.first, 1, '')}${side(compare.second, c.secondWay, 'new')}</div>` +
        (compare.why ? heading('Why this way is good') + `<p class="gv-say">${rich(compare.why)}</p>` : '') +
        (compare.connect ? heading('How the two connect') + `<p class="gv-say">${rich(compare.connect)}</p>` : '') +
        `<div id="way-locked" data-root="${esc(c.root || '')}"></div>` + next
    }
    return heading(`Why ${points}`) + rowsHtml(c, kind, step) + about + (c.secondWay ? `<div id="way-locked" data-root="${esc(c.root || '')}"></div>` : '') + next
  }
}

const READ = 'Nothing is answered here yet. Read the entire task once more.'
function rowsHtml(c, kind, step) {
  const g = { ...c.g, points: c.points, max_points: c.max }
  return `<ul class="gv-pts">${rowsOf(g).map((r) => {
    const level = levelOfRow(r, g)
    const pts = `<b>${r.awarded}/${r.possible}</b>`
    const name = r.part != null ? `Part ${c.esc(r.part)})` : c.rich(r.criterion)
    if (level === 'empty') return `<li class="none">${ICONS.empty}<span><span>${name}</span><small>${READ}</small></span>${pts}</li>`
    if (level === 'lock') {
      return `<li class="gv-lock"><button type="button" data-gv="lock">${ICONS.lock}<span>${r.part != null ? `<span>${name}</span>` : '<strong aria-hidden="true" translate="no">Something is written in here, too</strong>'}<small class="q1">${c.mechanical ? 'This one is not right yet.' : 'A big idea is missing here.'}</small><small class="q2">Not yet. Look for it first.</small></span>${pts}</button></li>`
    }
    const gap = level === 'full' ? '' : kind === 'slip' ? (step === 'slip' && c.found ? 'One small slip, lit up in your answer.' : 'One small slip, somewhere in your lines.') : c.rich(r.gap)
    return `<li class="${level === 'full' ? 'ok' : 'some'}">${level === 'full' ? ICONS.ok : ICONS.some}<span><span>${name}</span>${gap ? `<small>${gap}</small>` : ''}</span>${pts}</li>`
  }).join('')}</ul>`
}
function thinkCard(c, kind, first) {
  return `<div class="gv-think"><small>A way to think about it</small><p>${first.think && kind !== 'empty' ? c.rich(first.think) : THINK[kind] || THINK.gaps}</p><span>${ICONS.lock}<span>${c.points} of ${c.max} points so far</span></span></div>`
}
// the same card above the answer, for a phone, where the Grade tab and the answer are not seen together
export const tryNote = (c) => thinkCard(c, kindOf({ ...c.g, points: c.points, max_points: c.max }), cleanFirst(c.g.first) || {})
// the slip as text, when its place was not found in the answer (it has changed, or it was quoted freely)
const slipCard = (s, rich) => `<div class="gv-slip"><b>${rich(s.what)}</b><blockquote>${rich(/\$/.test(s.quote) || !/[\\^_=]/.test(s.quote) ? s.quote : `$${s.quote}$`)}</blockquote><span>${rich(s.hint)}</span></div>`

// a second way that is not graded yet
export function newWayView({ firstPoints, firstMax, tutor }) {
  return `<div class="gv" data-kind="new"><div class="gv-new"><h3>A new way</h3><p>Same task, clean page. Your first way is kept beside it, whatever happens here.</p>${firstPoints == null ? '' : `<p class="gv-c"><span>Way 1</span> <b>${firstPoints}/${firstMax}</b></p>`}</div>
    ${tutor ? heading('If you want a nudge') + `<div class="gv-go">${button('hint', 'ai', 'Hint for another way', 'One idea to start from, never the answer')}</div>` : ''}</div>`
}
// the ways of a task over the answer: rows from waysOf(); the open one is marked
export function waysNav(rows, id, { esc, canAdd }) {
  if (rows.length < 2) return ''
  return rows.map((r, i) => {
    const name = r.wayName || ''
    const state = r.lastScore != null ? `<em>${Number(r.lastScore)}/${Number(r.maxPoints) || 12}</em>` : '<em class="q">writing</em>'
    return `<a href="#${esc(r.id)}"${r.id === id ? ' class="on" aria-current="page"' : ''}><span>Way ${i + 1}</span>${name ? `<span class="n" translate="no">${esc(name)}</span>` : ''}${state}</a>`
  }).join('') + (canAdd ? `<button type="button" data-gv="way" aria-label="Try another way">${ICONS.plus}</button>` : '')
}
