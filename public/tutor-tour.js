// A tour of a part of Desq by Desq AI (public/tutor.js): it goes to the place, puts the light on one thing at a time and
// says one short sentence beside it. The page under it stays alive, so what is shown can be tried at once.
//
// What a tour says is written here and never by the model, which only picks the tour: so it points at things that are
// really there. A new stop needs its sentence in i18n-fi.js too.

// at: where it is, in the words of tutorAct.tourTo (public/app.js); see: what to light, the first of them that shows;
// press: a button of the page the tour presses itself, to show what happens
export const TOURS = {
  desq: { name: 'Desq in a minute', stops: [
    { at: 'today', see: ['.plan .quest.first', '.plan'], say: 'Today tells you what to go on with.' },
    { at: 'lobbies', see: ['#lobby-grid .lcards'], say: 'Lobbies are full of ready tasks, one lobby for each area.' },
    { at: 'review', see: ['#review-list'], say: 'What went wrong once comes back here some days later, as a new task.' },
    { at: 'progress', see: ['#pg-band-stats'], say: 'Here you see how far you have come.' },
    { at: 'planes', see: ['#viz-planes .viz-pair'], say: 'Visualizers draw what is hard to imagine.', press: '.viz-bendbar .btn' },
    { at: 'today', see: ['#brandbox'], say: 'The logo takes you to Physics, and to Assembly for documents.' },
  ] },
  lobbies: { name: 'Lobbies', stops: [
    { at: 'lobbies', see: ['#lobby-grid .lcards'], say: 'Each lobby is one area, and the code on it is the course it belongs to.' },
    { at: 'lobbies', see: ['.lobbies-head .legend'], say: 'M is short drills, and I, II and III get harder. III goes past the book.' },
    { at: 'lobby', see: ['.ltopics li:first-child'], say: 'Inside, the topics are in order. Every number is a set of tasks at one level.' },
    { at: 'lobby', see: ['.ltopics li:first-child .lcell'], say: 'Press a number, and those tasks come into your notebook.' },
    { at: 'lobby', see: ['.lobby-head .you'], say: 'What you have done in this lobby fills up here.' },
  ] },
  visualizers: { name: 'Visualizers', stops: [
    { at: 'planes', see: ['#viz-planes .viz-pair'], say: 'The function carries the grid on the left to the right. Watch it bend.', press: '.viz-bendbar .btn' },
    { at: 'planes', see: ['#viz-planes .viz-formula'], say: 'Write a function of your own, or press an example under it.' },
    { at: 'iter', see: ['#viz-iter .viz-fig', '#viz-iter'], say: 'One small rule, repeated again and again, makes a fractal. Scroll to go deeper.' },
    { at: 'seq', see: ['#viz-seq .viz-fig', '#viz-seq'], say: 'A sequence step by step: does it settle, jump between values or go wild?' },
    { at: 'phase', see: ['#viz-phase .viz-fig'], say: 'Every colour is a direction of f(z). Where all the colours meet, something special happens.' },
  ] },
  task: { name: 'Solving a task', stops: [
    { at: 'task', see: ['#answer-block', '#parts .part'], say: 'Write your solution here. Two spaces open a formula, Enter starts the next one.' },
    { at: 'task', see: ['#check-btn', '#gb-check'], say: 'Check steps compares every formula with the one before it.' },
    { at: 'task', see: ['#grade-btn'], say: 'Grade answer gives points. First it tells only what kind of problem there is, so you can try again.' },
    { at: 'task', see: ['.results .tabs', '#phone-tabs'], say: 'The steps, the points and your earlier tries are behind these.' },
  ] },
  review: { name: 'Review', stops: [
    { at: 'review', see: ['#review-list'], say: 'When a first try goes wrong, a new task of the same kind comes here after 3, 7 and 21 days.' },
    { at: 'review', see: ['#review-list .rv-rows', '#review-list li'], say: 'The topic is hidden on purpose: seeing which method fits is half of the work.' },
  ] },
  progress: { name: 'Progress', stops: [
    { at: 'progress', see: ['#pg-band-stats'], say: 'What is done, and how your points are going.' },
    { at: 'progress', see: ['.pg-cols'], say: 'The mistakes you make most often, and the sets with the lowest points.' },
    { at: 'progress', see: ['.pg-bylobby'], say: 'Every lobby and level: what is done and what is still waiting.' },
  ] },
  exams: { name: 'Exams', stops: [
    { at: 'exams', see: ['#exam-new'], say: 'Make a set with a time limit. The timer runs, and the points come when you submit it.' },
    { at: 'exams', see: ['#exams-body .xd'], say: 'Add the day of a real exam, and Desq keeps it in sight.' },
  ] },
  assembly: { name: 'Assembly', stops: [
    { at: 'assembly', see: ['.asm-main section'], say: 'Assembly is for documents. Start from a blank page or a ready model.' },
    { at: 'assembly', see: ['.asm-parts'], say: 'Your graded answers wait here, ready to be placed into a document.' },
  ] },
  connections: { name: 'Connections', stops: [
    { at: 'connections', see: ['#conn-drive'], say: 'With Google Drive your notebook is also in your own Drive, both ways.' },
    { at: 'connections', see: ['#conn-cal'], say: 'Your exam days and reviews can show in the calendar you already use.' },
  ] },
}
export const TOUR_IDS = Object.keys(TOURS)

const GAP = 14
// where the sentence goes beside the light: under it, over it, or on a side, wherever it fits; else over its lower end.
// box, note: { width, height } of the window and the sentence; hole: the light, { left, top, right, bottom }
export function beside(hole, note, box, edge = 12) {
  const mid = Math.min(Math.max((hole.left + hole.right) / 2 - note.width / 2, edge), Math.max(box.width - note.width - edge, edge))
  const level = Math.min(Math.max((hole.top + hole.bottom) / 2 - note.height / 2, edge), Math.max(box.height - note.height - edge, edge))
  if (hole.bottom + GAP + note.height + edge <= box.height) return { side: 'under', left: mid, top: hole.bottom + GAP }
  if (hole.top - GAP - note.height >= edge) return { side: 'over', left: mid, top: hole.top - GAP - note.height }
  if (hole.right + GAP + note.width + edge <= box.width) return { side: 'right', left: hole.right + GAP, top: level }
  if (hole.left - GAP - note.width >= edge) return { side: 'left', left: hole.left - GAP - note.width, top: level }
  return { side: 'in', left: mid, top: box.height - note.height - edge }
}

const visible = (e) => {
  if (!e?.isConnected || !e.getClientRects().length) return false
  const r = e.getBoundingClientRect()
  return r.width > 4 && r.height > 4
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

// to(at): takes the app there; t: the language of the page; still(): no motion; mark: the drawn mark; done(finished): it has ended
export function startTour(id, { to, t, still, mark, done }) {
  const { stops } = TOURS[id]
  const el = document.createElement('div')
  el.className = 'tu-tour'
  el.innerHTML = `<div class="tu-hole" aria-hidden="true"></div>
    <section class="tu-says" role="dialog" aria-label="${t('A tour by Desq AI')}" tabindex="-1">
      <span class="tu-face">${mark}</span><p aria-live="polite"></p>
      <footer><span class="tu-dots" aria-hidden="true">${stops.map(() => '<i></i>').join('')}</span>
      <button type="button" class="btn small ghost" data-go="end"></button><button type="button" class="btn small ghost" data-go="back"></button><button type="button" class="btn small primary" data-go="next"></button></footer>
    </section>`
  document.body.append(el)
  const [hole, says, p] = ['.tu-hole', '.tu-says', 'p'].map((s) => el.querySelector(s))
  const [endB, backB, nextB] = ['end', 'back', 'next'].map((s) => el.querySelector(`[data-go="${s}"]`))
  endB.textContent = t('Close')
  backB.textContent = t('Back')
  let at = -1
  let target = null
  let step = 0 // counts the moves, so that a slow page never brings an old stop back
  let over = false
  let drawn = ''
  let lost = 0

  const find = (stop) => stop.see.map((s) => [...document.querySelectorAll(s)].find(visible)).find(Boolean)
  function paint() {
    if (over) return
    requestAnimationFrame(paint)
    if (!target) return
    if (!visible(target)) {
      target = find(stops[at]) || target
      // the page was left: the tour has nothing to show any more
      if (!visible(target)) return void (++lost > 90 && end(false))
    }
    lost = 0
    const r = target.getBoundingClientRect()
    const pad = 8
    const h = { left: Math.max(r.left - pad, 6), top: Math.max(r.top - pad, 6), right: Math.min(r.right + pad, innerWidth - 6), bottom: Math.min(r.bottom + pad, innerHeight - 6) }
    const note = { width: says.offsetWidth, height: says.offsetHeight }
    const now = [h.left, h.top, h.right, h.bottom, note.width, note.height, innerWidth, innerHeight].map(Math.round).join()
    if (now === drawn) return
    drawn = now
    const spot = beside(h, note, { width: innerWidth, height: innerHeight })
    hole.style.cssText = `transform:translate(${h.left}px,${h.top}px);width:${Math.max(h.right - h.left, 0)}px;height:${Math.max(h.bottom - h.top, 0)}px`
    says.style.transform = `translate(${Math.round(spot.left)}px,${Math.round(spot.top)}px)`
  }
  async function go(i, by = 1) {
    const me = ++step
    if (i < 0) return
    if (i >= stops.length) return end(true)
    const stop = stops[i]
    el.classList.add('going')
    await to(stop.at)
    // pages load at their own pace; a thing this screen does not have (a phone shows less) is passed by
    const tries = stops[at]?.at === stop.at ? 4 : 40
    let found = null
    for (let k = 0; k < tries && !found; k++) {
      if (over || me !== step) return
      found = find(stop)
      if (!found) await wait(75)
    }
    if (over || me !== step) return
    if (!found) return go(i + by, by)
    at = i
    target = found
    const r = found.getBoundingClientRect()
    if (r.top < 70 || r.bottom > innerHeight - 90) found.scrollIntoView({ block: r.height > innerHeight * 0.6 ? 'start' : 'center', behavior: 'instant' })
    p.textContent = t(stop.say)
    backB.hidden = i === 0
    nextB.textContent = t(i === stops.length - 1 ? 'Done' : 'Next')
    el.querySelectorAll('.tu-dots i').forEach((d, k) => d.classList.toggle('on', k <= i))
    drawn = ''
    el.classList.remove('going')
    el.classList.add('on')
    nextB.focus({ preventScroll: true })
    if (!stop.press || still()) return
    await wait(700)
    if (!over && me === step) [...document.querySelectorAll(stop.press)].find(visible)?.click()
  }
  // one step at a time: a second press while the page is on its way is not another one
  const move = (by) => !el.classList.contains('going') && at + by >= 0 && go(at + by, by)
  function keys(e) {
    // Esc ends it; the arrows move, unless something is being written or a slider is in use
    if (e.key === 'Escape') end(false)
    else if (says.contains(document.activeElement) && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) move(e.key === 'ArrowRight' ? 1 : -1)
    else return
    e.preventDefault()
    e.stopPropagation()
  }
  function end(finished) {
    if (over) return
    over = true
    document.removeEventListener('keydown', keys, true)
    el.classList.remove('on')
    setTimeout(() => el.remove(), still() ? 0 : 320)
    done(finished)
  }
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-go]')
    if (b?.dataset.go === 'end') end(false)
    else if (b) move(b.dataset.go === 'next' ? 1 : -1)
  })
  document.addEventListener('keydown', keys, true)
  paint()
  go(0)
  return { end: () => end(false) }
}
