// The page of Academy: one course of the road at a time, its stones, and the whole way beside it. What a stone holds
// and what comes next is public/academy.js. Where one began is drawn from this browser at once and goes with the
// notebook behind it (/api/academy), so a phone goes on where the computer stood.
import * as A from './academy.js'
import * as Lit from './lit.js'
import { passes } from './learning.js'
import { lands, OUT } from './motion.js'
import { stepOn } from './academystep.js'

const KEPT = 'desq-academy'
const RUN = 'desq-academy-run'
const CHECK = '<svg class="ac-tk" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.6 4.6L19 7.6"/></svg>'
const KIND = { basics: 'Basics', exam: 'Exam tasks', beyond: 'Past the exam' }
// The parts of a box from rows of [key, html], one element each. What says the same keeps its element, so a press lays out
// only what it changed, and a part can go from its old place to its new one.
const drawnAs = new WeakMap() // element: [key, html]
function fill(box, rows) {
  const had = new Map([...box.children].map((el) => [drawnAs.get(el)?.[0], el]))
  const parts = rows.filter(([, html]) => html).map(([key, html]) => {
    const old = had.get(key)
    if (old && drawnAs.get(old)[1] === html) return old
    const t = document.createElement('template')
    t.innerHTML = html
    const el = t.content.firstElementChild
    drawnAs.set(el, [key, html])
    return el
  })
  const stay = new Set(parts)
  for (const el of [...box.children]) if (!stay.has(el)) el.remove()
  parts.forEach((el, i) => box.children[i] !== el && box.insertBefore(el, box.children[i] || null))
}
const WHY = {
  basics: 'Short ones first, so that the method runs by itself.',
  exam: 'What the exam asks about this topic.',
  real: 'What the exam asks about this topic, the real exam tasks first.',
  beyond: 'Harder than the exam. Optional: the road goes on without it.',
}

const read = (store, key) => {
  try {
    return JSON.parse(store.getItem(key) || 'null')
  } catch {
    return null
  }
}
const write = (store, key, v) => {
  try {
    v ? store.setItem(key, JSON.stringify(v)) : store.removeItem(key)
  } catch {}
}

// h: what the app lends (see createAcademy in app.js)
export function createAcademy(h) {
  const { esc, tex, plural } = h
  const space = () => (h.space() === 'physics' ? 'physics' : 'math')
  // one store for each notebook of this browser; what a visitor chose goes along into the notebook they make or open
  function keyOf() {
    const who = h.owner()
    if (who === 'browser') return KEPT
    const key = `${KEPT}:${who}`
    if (who !== 'sample' && !read(localStorage, key) && read(localStorage, KEPT)) {
      write(localStorage, key, read(localStorage, KEPT))
      write(localStorage, KEPT, null)
    }
    return key
  }
  const store = () => read(localStorage, keyOf()) || {}
  const kept = () => A.cleanKept(store()[space()])
  function keep(change) {
    const was = store()
    const before = kept()
    const after = { ...before, ...change }
    const c = A.changeOf(before, after)
    const waits = h.synced() && Object.keys(c).length
    write(localStorage, keyOf(), { ...was, [space()]: after, ...(waits ? { wait: { ...was.wait, [space()]: A.mergeChanges(was.wait?.[space()], c) } } : {}) })
    if (waits) void send()
  }

  // ---- the notebook's copy
  let told = false // the notebook has answered once (or took too long): only then is it asked where to start
  let touched = false // something was pressed on the page: a late answer no longer moves it
  let drawn = false // not before the lobbies are here, or the road is an empty one
  let asked = 0
  let seen = 0 // when the page was drawn last
  let line = Promise.resolve()
  const inLine = (fn) => (line = line.then(fn, fn).catch(() => {}))
  // the record of the notebook over this browser's, and what still waits here over both
  function take(record) {
    const was = store()
    const next = { ...was }
    const wait = { ...was.wait }
    const fresh = A.cleanRecord(record)
    for (const s of A.SUBJECTS) {
      const mine = A.cleanKept(was[s])
      if (fresh[s]) next[s] = { ...mine, ...A.withChange(fresh[s], wait[s]) }
      else if (mine.start || mine.known.length) wait[s] = A.mergeChanges(A.changeOf(null, mine), wait[s]) // chosen here before the notebook kept it
    }
    next.wait = wait
    write(localStorage, keyOf(), next)
    return Object.keys(A.changeOf(was[space()], next[space()])).length > 0
  }
  const send = () => inLine(async () => {
    for (const s of A.SUBJECTS) {
      const c = store().wait?.[s]
      if (!c || !h.synced()) continue
      const who = keyOf()
      let refused = false
      const r = await h.api('PUT', '/api/academy', { space: s, ...c }).catch((e) => void (refused = e?.status === 400))
      if (!r && !refused) return // no connection: it waits here and goes along next time
      if (keyOf() !== who) return
      const now = store()
      if (JSON.stringify(now.wait?.[s]) === JSON.stringify(c)) {
        delete now.wait[s]
        write(localStorage, who, now)
      }
    }
  })
  // asks the notebook; what has changed on another device is drawn when it comes
  function pull() {
    if (!h.synced() || Date.now() - asked < 5000) return
    asked = Date.now()
    const late = setTimeout(answered, 2000)
    void inLine(async () => {
      const who = keyOf()
      const r = await h.api('GET', '/api/academy').catch(() => null)
      clearTimeout(late)
      const moved = r && keyOf() === who && take(r)
      if (moved && !touched) delete shown[space()]
      answered(moved)
      if (Object.keys(store().wait || {}).length) void send()
    })
  }
  function answered(moved = false) {
    const first = !told
    told = true
    if (moved && !h.here()) h.moved()
    if (!h.here() || !drawn || (!moved && !(first && !kept().start))) return
    render()
    if (moved && !touched) toNext()
  }
  function forget() {
    for (const k of Object.keys(localStorage)) if (k.startsWith(`${KEPT}:`)) localStorage.removeItem(k)
  }
  const shown = {} // the course that stands open, for each subject
  let drawnCourse = '' // the one that is on the page
  const walkedAt = new Map() // stones walked just now: when
  let open = '' // the stone that was pressed
  let note = null // { course, text }: what came of "I know this"
  const titles = new Map() // lobby -> its tasks' titles, for tasks that are not in the notebook yet

  // ---- the tasks of a topic, the notebook's rows over the catalog's list
  function gather() {
    const rows = new Map()
    for (const t of h.tasks()) if (t.packRef && !t.way) rows.set(t.packRef, t)
    const made = new Map()
    const setsOf = h.setsByTopic()
    const one = (key, row, more) => {
      const waits = row && h.waits(row)
      return { key, row, done: Boolean(row && !waits && h.isDone(row)), tried: Boolean(row && (row.lastScore != null || row.first)), hidden: waits, training: row ? h.isTraining(row) : h.trainingRef(key), assigned: Boolean(row?.assigned), ...more }
    }
    return (topicId) => {
      if (made.has(topicId)) return made.get(topicId)
      const [lobby, topic] = topicId.split('/')
      const out = new Map()
      const l = h.lobbies().find((x) => x.id === lobby)
      for (const s of l?.topics.find((x) => x.id === topic)?.sets || []) {
        for (const ref of s.refs || []) out.set(ref, one(ref, rows.get(ref), { lobby, level: s.level, origin: '' }))
      }
      for (const s of setsOf(lobby, topic)) {
        if (s.copyOf) continue
        for (const t of h.tasksOf(s)) {
          const key = t.packRef || t.id
          if (!out.has(key) && !t.way) out.set(key, one(key, t, { lobby, level: s.level || '', origin: s.origin || '' }))
        }
      }
      made.set(topicId, [...out.values()])
      return made.get(topicId)
    }
  }
  const road = () => A.roadOf(space(), gather())

  const nameOfCourse = (c) => (h.lang() === 'fi' ? c.fi : c.en)
  const codeOf = (c) => (h.showsCourse(c.id) ? c.id : '')
  const topicName = (id) => h.topicTitle(...id.split('/'))
  const nameOfStone = (s) => (s.kind === 'test' ? 'I know this' : `${KIND[s.kind]}${s.of > 1 ? ` ${s.n} of ${s.of}` : ''}`)

  function nameOfTask(t) {
    if (t.row) return h.nameOf(t.row)
    return titles.get(t.lobby)?.get(t.key) || ''
  }
  // the titles of tasks that are not in the notebook come with their lobby, once
  async function fetchTitles(tasks) {
    const need = [...new Set(tasks.filter((t) => !t.row && !titles.has(t.lobby)).map((t) => t.lobby))]
    if (!need.length) return
    await Promise.all(need.map(async (id) => titles.set(id, await h.titlesOf(id).catch(() => new Map()))))
    if (h.here()) render()
  }

  // ---- "I know this": the one task that was taken for it, once it is graded
  function judge(all) {
    const { test, known } = kept()
    if (!test) return
    const t = all.flatMap((c) => c.stones).flatMap((s) => s.tasks).find((x) => x.key === test.key)
    const course = all.find((c) => c.course.id === test.course)?.course
    if (!t || !course) return keep({ test: null })
    const f = t.row?.first
    if (t.hidden || (!f && t.row?.lastScore == null)) return // not graded yet
    const ok = f ? !f.help && passes(f.points, f.max ?? t.row.maxPoints, f.major) : passes(t.row.lastScore, t.row.maxPoints, t.row.lastMajor)
    keep({ test: null, ...(ok ? { known: [...new Set([...known, course.id])] } : { start: course.id }) })
    note = { course: course.id, good: ok, text: ok ? 'Solved on the first try: this course counts as known. Its tasks stay here whenever you want them.' : 'Not quite there on the first try, so the road starts here. It goes fast where you already know it.' }
    shown[space()] = course.id
  }

  // ---- the run: the tasks of one stone, one after the other on the task page
  const run = () => {
    const r = read(sessionStorage, RUN)
    return r && Array.isArray(r.tasks) && r.tasks.length ? r : null
  }
  const drop = () => write(sessionStorage, RUN, null)
  function start(stone, course, from = null, openKey = h.openKey) {
    const t = (from && stone.tasks.find((x) => x.key === from)) || stone.tasks.find((x) => !x.done) || stone.tasks[0]
    write(sessionStorage, RUN, { space: space(), id: stone.id, name: nameOfStone(stone), topic: stone.kind === 'test' ? '' : stone.topic, kind: stone.kind, course: course.id, again: stone.walked, tasks: stone.tasks.map((x) => ({ key: x.key, lobby: x.lobby })) })
    if (stone.kind !== 'test' && !kept().start) keep({ start: stone.id })
    return openKey(t.key, t.lobby)
  }
  // where the road goes on, for Continue on Today; null for whoever has not started one, and at its end
  function onward() {
    if (!kept().start) return null
    const all = road()
    judge(all)
    const stone = A.nextStone(all, kept())
    const i = stone ? stone.tasks.findIndex((t) => !t.done) : -1
    if (i < 0) return null
    const t = stone.tasks[i]
    const name = nameOfTask(t)
    return { stone, course: all.find((c) => c.course.id === stone.course).course, tasks: stone.tasks, at: i, lobby: t.lobby, title: name || topicName(stone.topic), where: `${name ? `${topicName(stone.topic)} · ` : ''}${nameOfStone(stone)} · task ${i + 1} of ${stone.tasks.length}`, go: goWord(stone) }
  }
  // how far a subject's road has come, for Profile; null where it has no stones to show
  function far(sp) {
    const all = A.roadOf(sp, gather())
    const k = A.cleanKept(store()[sp])
    const total = all.reduce((n, c) => n + c.total, 0)
    const next = k.start && A.nextStone(all, k)
    return total ? { walked: all.reduce((n, c) => n + c.walked, 0), total, next: next ? topicName(next.topic) : '' } : null
  }
  function go(openKey) {
    const next = onward()
    return next && start(next.stone, next.course, null, openKey)
  }
  // where the open task stands in the run: null when it was opened some other way
  function at(row) {
    const r = row && run()
    const i = r ? r.tasks.findIndex((x) => x.key === (row.packRef || row.id)) : -1
    if (i < 0) return null
    const c = A.coursesOf(r.space).find((x) => x.id === r.course)
    return { ...r, i, prev: r.tasks[i - 1] || null, next: r.tasks[i + 1] || null, title: r.topic ? topicName(r.topic) : c ? nameOfCourse(c) : '', code: c ? codeOf(c) || 'Academy' : '' }
  }

  // every task of the stone in hand is done: after its last one the road goes straight on. "I know this" goes back to the
  // road instead, where its verdict stands. One look at the rows, because the strip over a task asks it each time.
  function finished(row) {
    const w = at(row)
    if (!w || w.kind === 'test' || w.space !== space()) return false
    const rows = new Map(h.tasks().filter((t) => !t.way).map((t) => [t.packRef || t.id, t]))
    return w.tasks.every((x) => rows.has(x.key) && !h.waits(rows.get(x.key)) && h.isDone(rows.get(x.key)))
  }
  let stepping = false
  // From the stone in hand to the one after it (not back to an older one that was left open), with its moment when it was
  // finished just now. At the end of the road, the road.
  async function walkOn(row) {
    if (stepping) return
    const was = at(row)
    const all = road()
    const part = all.find((c) => c.stones.some((s) => s.id === was?.id))
    const nx = was && A.nextStone(all, { start: was.id, known: kept().known })
    if (!nx) return h.openRoad()
    const course = all.find((c) => c.course.id === nx.course)
    const open = async () => {
      const before = run()
      await start(nx, course.course)
      if (!at(h.current())) write(sessionStorage, RUN, before) // it could not be opened: the strip stays as it was
    }
    shown[space()] = nx.course
    if (was.again || nx.id === was.id || !part || h.still()) return open()
    // the road does not show the same once more
    if (kept().walked) keep({ walked: all.flatMap((c) => c.stones).filter((s) => s.walked).map((s) => s.id) })
    const stone = part.stones.find((s) => s.id === was.id)
    const full = part.walked === part.total
    const label = (c) => `<span translate="no">${esc(codeOf(c) || nameOfCourse(c))}</span>`
    stepping = true
    try {
      await stepOn({
        kind: stone.kind, toKind: nx.kind, course: label(part.course),
        count: [Math.max(0, part.walked - (stone.kind === 'beyond' ? 0 : 1)), part.walked],
        from: { name: full ? 'The whole course is walked' : nameOfStone(stone), title: tex(topicName(stone.topic)), tasks: stone.tasks.length },
        to: { eyebrow: nx.course === part.course.id ? 'Next on the road' : `<span>Next course</span> · ${label(course.course)}`, title: tex(topicName(nx.topic)), line: `<span>${nameOfStone(nx)}</span> · <span>${plural(nx.tasks.length - nx.done, 'task', 'tasks')}</span>`, tasks: nx.tasks.length },
        total: part.total,
      }, { open, leave: h.openRoad })
    } finally {
      stepping = false
    }
  }

  // ---- drawing
  const SIDE = [38, 62]
  const seg = (d, cls = '') => `<path class="${cls}" d="${d}"/>`
  const lane = (inner) => `<span class="ac-lane" aria-hidden="true"><svg viewBox="0 0 100 100" preserveAspectRatio="none">${inner}</svg></span>`
  const into = (x, on) => `M50 0C${on ? `${(50 + x) / 2} 12.5` : '50 25'} ${x} 25 ${x} 50`
  const out = (x, on) => `M${x} 50C${x} 75 ${on ? `${(x + 50) / 2} 87.5` : '50 75'} 50 100`
  const straight = (w) => lane(seg('M50 0V100', w ? 'w' : ''))

  const taskRow = (t, i) => {
    const r = t.row
    const graded = r && !t.hidden && r.lastScore != null
    const word = t.done ? 'done' : graded ? `${r.lastScore}/${r.maxPoints}` : r?.answered ? 'begun' : ''
    return `<li><button type="button" class="ac-task${t.done ? ' d' : ''}" data-ac-task="${esc(t.key)}"><span class="ac-dot" aria-hidden="true">${t.done ? CHECK : i + 1}</span><span class="ac-tn">${tex(nameOfTask(t) || `Task ${i + 1}`)}</span>${t.training ? '<span class="ac-yo">YO prep</span>' : ''}${word ? `<span class="ac-st">${word}</span>` : ''}</button></li>`
  }
  const goWord = (s) => (s.walked ? 'Do them again' : s.tasks.some((t) => t.done || t.tried || t.row?.answered) ? 'Continue' : 'Start')

  function stoneCard(s, part, { next = false, due = 0, walked = false } = {}) {
    const tone = next ? Lit.toneOf(s.topic.split('/')[0], { space: space() }) : null
    const left = s.tasks.length - s.done
    const body = `<div class="ac-card-in">
        <p class="ac-eye">${next ? 'Next on the road · ' : ''}${nameOfStone(s)}</p>
        <h3>${tex(topicName(s.topic))}</h3>
        <p class="ac-why">${WHY[s.kind === 'exam' && s.tasks.some((t) => t.origin === 'yo') ? 'real' : s.kind]}</p>
        <ol class="ac-tasks">${s.tasks.map(taskRow).join('')}</ol>
        <div class="ac-acts"><button type="button" class="${next ? 'lit-pill' : 'btn primary'}" data-ac-go="${esc(s.id)}">${goWord(s)}${next ? Lit.CHEV : ''}</button>
          <span class="ac-left">${s.walked ? 'All done' : `${plural(left, 'task', 'tasks')} to go`}</span>
          ${next ? '' : `<span class="sp"></span>${s.kind === 'beyond' ? '' : `<button type="button" class="btn ghost" data-ac-from="${esc(s.id)}">Walk from here</button>`}<button type="button" class="btn ghost" data-ac-shut>Close</button>`}</div>
      </div>`
    return `<div class="ac-it ac-wide${next ? ' ac-next' : ''}" data-ac-stone="${esc(s.id)}">${straight(walked)}
      ${next && due ? `<a class="ac-due" href="#review">${h.reviewIcon}<span>${plural(due, 'task comes', 'tasks come')} back today, in Review</span></a>` : ''}
      <section class="ac-card ${next ? Lit.litCls(tone) : 'ac-plain'}"${next ? ` style="${Lit.styleOf(tone)}"` : ''}>${next ? Lit.artHtml(tone) : ''}${body}</section></div>`
  }

  function courseHtml(part, nx, { fresh, due }) {
    const { course, stones } = part
    const k = kept()
    const known = k.known.includes(course.id)
    const items = []
    let topic = ''
    for (const s of stones) {
      if (s.topic !== topic) items.push({ sign: (topic = s.topic) })
      items.push({ s, card: s.id === open || s.id === nx?.id })
    }
    let side = 0
    const isSide = (x) => Boolean(x?.s && !x.card && x.s.kind !== 'beyond')
    const rows = items.map((x, i) => {
      if (x.sign) {
        const [lobby] = x.sign.split('/')
        const walked = items[i + 1]?.s?.walked
        return [`${course.id} ${i}`, `<div class="ac-it ac-signrow">${straight(walked)}<a class="ac-sign" href="#lobby=${esc(x.sign)}"><span class="ac-gl" aria-hidden="true">${h.glyph(lobby)}</span><b>${tex(topicName(x.sign))}</b></a></div>`]
      }
      const s = x.s
      const after = items.slice(i + 1).find((y) => y.s && y.s.kind !== 'beyond')
      if (x.card) {
        if (s.id === open && s.id !== nx?.id && s.kind !== 'beyond') side++ // the stones after it stay on their sides
        return [`${course.id} ${i}`, stoneCard(s, part, { next: s.id === nx?.id && s.id !== open, due, walked: s.walked })]
      }
      const on = [isSide(items[i - 1]), isSide(items[i + 1])]
      const far = s.kind === 'beyond'
      const px = far ? 64 : SIDE[side++ % 2]
      const w = s.walked ? ' w' : ''
      const isNew = fresh.has(s.id)
      const svg = far
        ? seg('M50 0V100', after ? (after.s.walked ? 'w' : '') : part.walked === part.total ? 'w' : '') + seg(into(64, false), 'by') + seg(out(64, false), 'by')
        : seg(into(px, on[0])) + seg(out(px, on[1])) + (w ? `<g class="${isNew ? 'ac-draw' : ''}">${seg(into(px, on[0]), 'w') + seg(out(px, on[1]), 'w')}</g>` : '')
      const share = s.tasks.length ? s.done / s.tasks.length : 0
      const yo = s.tasks.filter((t) => t.training).length
      return [`${course.id} ${i}`, `<div class="ac-it ac-st-row ${far ? 'far' : px < 50 ? 'lf' : 'rt'}${s.walked ? ' past' : ''}" data-ac-stone="${esc(s.id)}">${lane(svg)}
        <button type="button" class="ac-stone k-${s.kind}${s.walked ? ' done' : ''}${isNew ? ' new' : ''}" data-ac-open="${esc(s.id)}" style="--x:${px}%;--p:${Math.round(share * 100)}%"><span class="ac-nd" aria-hidden="true"><span>${s.walked ? CHECK : far ? '+' : s.tasks.length}</span></span>
        <span class="ac-tx"><b>${nameOfStone(s)}</b><small>${s.walked ? 'walked' : s.done ? `${s.done} of ${s.tasks.length} done` : plural(s.tasks.length, 'task', 'tasks')}${yo && !s.walked ? (yo === s.tasks.length ? ' · YO prep' : ` · ${yo} YO prep`) : ''}</small></span></button></div>`]
    })
    const test = !known && part.walked < part.total && A.testTask(part)
    const code = codeOf(course)
    const gate = `<div class="ac-it ac-gaterow first"><section class="ac-gate">
        <span class="ac-ring" style="--p:${part.total ? Math.round((100 * part.walked) / part.total) : 0}%" aria-hidden="true"><span>${part.total && part.walked === part.total ? CHECK : part.walked}</span></span>
        <div class="ac-gt"><p class="ac-eye">${code ? `<span translate="no">${esc(code)}</span>` : 'Course'}${known ? ' · known' : ''}</p><h2 translate="no">${esc(nameOfCourse(course))}</h2><p class="muted">${part.total ? `${part.walked} of ${plural(part.total, 'set', 'sets')} walked` : 'No tasks here yet'}</p></div>
        ${part.total ? `<div class="ac-gb">${nx?.course === course.id ? '' : `<button type="button" class="btn" data-ac-from="${esc(course.id)}">Walk from here</button>`}${test ? `<button type="button" class="btn ghost ac-know" data-ac-test="${esc(course.id)}"><span>I know this</span><small>one task decides</small></button>` : ''}</div>` : ''}
      </section>${note?.course === course.id ? `<p class="ac-note${note.good ? ' good' : ''}" role="status">${note.text}</p>` : ''}</div>`
    return [[`${course.id} gate`, gate], ...rows]
  }

  function render() {
    const host = h.host()
    drawn = true
    seen = Date.now()
    const all = road()
    judge(all)
    const k = kept()
    const sp = space()
    const some = all.some((c) => c.total)
    // the latest graded task that lies on the road, for a start from there
    const latest = h.tasks().filter((t) => t.gradedAt && !t.way).sort((a, b) => String(b.gradedAt).localeCompare(String(a.gradedAt))).slice(0, 60).map((t) => A.stoneWith(all, t.packRef || t.id)).find(Boolean)
    const nx = A.nextStone(all, { start: k.start || latest?.id || '', known: k.known })
    const walkedNow = all.flatMap((c) => c.stones).filter((s) => s.walked).map((s) => s.id)
    const fresh = new Set(k.walked ? walkedNow.filter((id) => !k.walked.includes(id)) : [])
    // drawn as new until its animation is over, also when the page is drawn again meanwhile
    for (const [id, t] of walkedAt) if (Date.now() - t > 1700) walkedAt.delete(id)
    for (const id of fresh) walkedAt.set(id, Date.now())
    if (!k.walked || fresh.size || walkedNow.length !== k.walked.length) keep({ walked: walkedNow })
    const total = all.reduce((a, c) => a + c.total, 0)
    const walked = all.reduce((a, c) => a + c.walked, 0)
    const nextCourse = nx && all.find((c) => c.course.id === nx.course)
    // a stone that was just walked is seen before the road goes on to the next course
    const justIn = fresh.size ? all.find((c) => c.stones.some((s) => fresh.has(s.id)))?.course.id : ''
    const at = all.find((c) => c.course.id === (justIn || shown[sp])) || nextCourse || all[0]
    shown[sp] = at.course.id
    const pace = h.national() ? A.paceOf(all, sp, { known: k.known }) : null
    const tone = Lit.toneOf(null, { space: sp })
    const stat = (n, l) => `<div class="ac-stat"><b>${n}</b><span>${l}</span></div>`
    const band = `<section class="ac-band ${Lit.litCls(tone)}" style="${Lit.styleOf(tone)}">${Lit.artHtml(tone)}
      <div class="ac-band-text"><h1>Academy</h1><p>One road through the whole subject. Do the next set of tasks, and Desq keeps count of the rest.</p>
        <div class="ac-sw" role="group" aria-label="Subject"><button type="button" data-ac-space="math" aria-pressed="${sp === 'math'}">Mathematics</button><button type="button" data-ac-space="physics" aria-pressed="${sp === 'physics'}">Physics</button></div></div>
      ${some ? `<div class="ac-stats">${stat(`${walked}<small> / ${total}</small>`, 'sets walked')}${pace ? stat(pace.days, pace.days === 1 ? 'day to the exam' : 'days to the exam') : ''}${pace?.perDay ? stat(pace.perDay, pace.perDay === 1 ? 'set a day is enough' : 'sets a day are enough') : ''}</div>` : ''}</section>`
    if (!some) {
      drawnCourse = ''
      return void fill(host, [['band', band], ['empty', `<div class="ac-empty"><h2>This road has no tasks yet</h2><p class="muted">${sp === 'physics' ? 'The Physics lobbies are in the making. The road through mathematics is open.' : 'The tasks could not be loaded. Check the connection and try again.'}</p>${sp === 'physics' ? '<button type="button" class="btn primary" data-ac-space="math">To mathematics</button>' : ''}</div>`]])
    }
    const begin = k.start || (h.synced() && !told) ? '' : `<section class="ac-begin"><div><h2>Where do you want to start?</h2><p class="muted">You can change it at any stone or course: press “Walk from here”.</p></div><div class="ac-bb"><button type="button" class="btn${latest ? '' : ' primary'}" data-ac-from="${esc(all.find((c) => c.total).course.id)}">From the beginning</button>${latest ? `<button type="button" class="btn primary" data-ac-from="${esc(latest.id)}"><span>From my latest work:</span><span>${tex(topicName(latest.topic))}</span></button>` : ''}</div></section>`
    const i = all.indexOf(at)
    const on = all.slice(i + 1).find((c) => c.total)
    const end = on
      ? `<div class="ac-it ac-gaterow">${straight(at.walked === at.total && at.total)}<button type="button" class="ac-gate2" data-ac-course="${esc(on.course.id)}"><span class="ac-eye">${at.walked === at.total && at.total ? 'The road goes on' : 'After this'}</span><b translate="no">${esc([codeOf(on.course), nameOfCourse(on.course)].filter(Boolean).join(' · '))}</b>${Lit.CHEV}</button></div>`
      : `<div class="ac-it ac-gaterow">${straight(false)}<a class="ac-gate2 goal" href="${h.member() ? '#exams' : '#lobbies'}"><span class="ac-eye">The end of the road</span><b>${h.member() ? 'Whole old exams, against the clock' : 'All lobbies'}</b>${Lit.CHEV}</a></div>`
    const way = all.map((c) => {
      const p = c.total ? Math.round((100 * c.walked) / c.total) : 0
      const known = k.known.includes(c.course.id)
      const full = c.total && c.walked === c.total
      return [c.course.id, `<li style="--n:${Math.max(1, Math.min(c.total, 30))}"><button type="button" data-ac-course="${esc(c.course.id)}" class="${full || known ? 'full' : ''}${c === nextCourse ? ' you' : ''}"><span class="ac-ring s" style="--p:${known ? 100 : p}%" aria-hidden="true"><span>${full || known ? CHECK : ''}</span></span><span class="ac-wn">${codeOf(c.course) ? `<b translate="no">${esc(c.course.id)}</b>` : ''}<span translate="no">${esc(nameOfCourse(c.course))}</span></span><span class="ac-wc">${c.total ? `${c.walked}/${c.total}` : ''}</span></button></li>`]
    })
    const before = host.querySelector('.ac-road')
    const places = before && drawnCourse === at.course.id ? placesOf(before) : null
    fill(host, [['band', band], ['begin', begin], ['cols', '<div class="ac-cols"><div class="ac-road" aria-label="The road"></div><aside class="ac-way"><h2>The whole way</h2><ol></ol></aside></div>']])
    const box = host.querySelector('.ac-road')
    fill(box, [...courseHtml(at, nx, { fresh: new Set(walkedAt.keys()), due: h.due() }), ['end', end]])
    const list = host.querySelector('.ac-way ol')
    fill(list, way)
    for (const b of list.querySelectorAll('button')) {
      const on = b.dataset.acCourse === at.course.id
      if (on !== b.hasAttribute('aria-current')) on ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')
    }
    if (places) move(box, places)
    if (drawnCourse !== at.course.id) {
      const cur = list.querySelector('[aria-current]').parentElement
      if (list.scrollWidth > list.clientWidth) list.scrollTo({ left: cur.offsetLeft - list.offsetLeft - 60, behavior: drawnCourse && !h.still() ? 'smooth' : 'auto' })
    }
    drawnCourse = at.course.id
    void fetchTitles(at.stones.filter((s) => s.id === open || s.id === nx?.id).flatMap((s) => s.tasks))
    if (fresh.size) {
      const done = all.find((c) => c.course.id === justIn)
      if (done && done.total && done.walked === done.total) h.toast(`${codeOf(done.course) || nameOfCourse(done.course)}: the whole course is walked. Well done.`)
    }
    return nx
  }

  // A stone opens or closes: the one that was pressed stays under the hand, and the others make room by gliding.
  let pressed = '' // its id, for the next drawing
  const placesOf = (box) => new Map([...box.children].map((el) => [drawnAs.get(el)?.[0], [el, el.getBoundingClientRect().top]]))
  function move(box, was) {
    const held = pressed && box.querySelector(`[data-ac-stone="${CSS.escape(pressed)}"]`)
    pressed = ''
    const old = held && was.get(drawnAs.get(held)[0])
    if (!old) return
    const by = held.getBoundingClientRect().top - old[1]
    if (Math.abs(by) > 1) h.scroller().scrollTop += by
    if (h.still()) return
    const seen = [...box.children].map((el) => [el, el.getBoundingClientRect(), was.get(drawnAs.get(el)[0])])
    for (const [el, r, [before, top] = []] of seen) {
      if (Math.min(r.top, top ?? r.top) > innerHeight || Math.max(r.bottom, top ?? r.bottom) < 0) continue
      if (el !== before && (el === held || el.matches('.ac-wide') || before?.matches('.ac-wide'))) lands(el, { y: 0 }) // another look in the same place
      if (Math.abs(top - r.top) > 1.5) lands(el, { y: top - r.top, seen: true, ms: 320 })
    }
  }

  // brings the stone one goes on from into sight; the top of the page when that is the first thing anyway
  function toNext(smooth = false) {
    const el = h.host().querySelector(open ? `[data-ac-stone="${CSS.escape(open)}"]` : '.ac-next')
    if (!el || (!smooth && !kept().start)) return
    const r = el.getBoundingClientRect()
    if (r.top < 80 || r.bottom > innerHeight) el.scrollIntoView({ block: r.height > innerHeight - 160 ? 'start' : 'center', behavior: smooth && !h.still() ? 'smooth' : 'auto' })
  }

  // another course: one further on comes from the right, one before it from the left, as every tab does (morph.js)
  function comes(way) {
    const box = h.host().querySelector('.ac-road')
    if (!way || !box?.animate || h.still()) return
    box.animate([{ opacity: 0.6 }, {}], { duration: 120, easing: 'linear' })
    box.animate([{ translate: `${way * (innerWidth < 760 ? 22 : 12)}px 0` }, { translate: '0 0' }], { duration: 340, easing: OUT })
  }

  async function click(e) {
    const el = e.target.closest('[data-ac-space], [data-ac-course], [data-ac-from], [data-ac-test], [data-ac-open], [data-ac-shut], [data-ac-go], [data-ac-task]')
    if (!el) return
    const d = el.dataset
    touched = true
    const find = (id) => {
      const all = road()
      const part = all.find((c) => c.stones.some((s) => s.id === id))
      return part && { part, s: part.stones.find((s) => s.id === id) }
    }
    if (d.acSpace) {
      open = ''
      note = null
      delete shown[d.acSpace] // a subject opens where its road goes on, not at the course looked at last
      return h.switchSpace(d.acSpace)
    }
    if (d.acCourse) {
      const order = A.coursesOf(space()).map((c) => c.id)
      const way = Math.sign(order.indexOf(d.acCourse) - order.indexOf(drawnCourse))
      shown[space()] = d.acCourse
      open = ''
      note = null
      render()
      h.host().querySelector('.ac-cols').scrollIntoView({ block: 'start' })
      comes(way)
      return
    }
    if (d.acFrom) {
      const all = road()
      const course = all.find((c) => c.course.id === d.acFrom || c.stones.some((s) => s.id === d.acFrom))
      keep({ start: d.acFrom, known: kept().known.filter((x) => x !== course?.course.id) })
      open = ''
      note = null
      // the road may go on further along than the place that was chosen, where that is walked already
      const nx = A.nextStone(all, { start: d.acFrom, known: kept().known })
      shown[space()] = nx?.course || course?.course.id
      render()
      return toNext(true)
    }
    if (d.acTest) {
      const part = road().find((c) => c.course.id === d.acTest)
      const t = part && A.testTask(part)
      if (!t) return
      keep({ test: { course: part.course.id, key: t.key } })
      return start({ id: 'test', kind: 'test', topic: '', tasks: [t] }, part.course, t.key)
    }
    if (d.acOpen || 'acShut' in d) {
      const was = open
      pressed = d.acOpen || was
      open = d.acOpen && d.acOpen !== open ? d.acOpen : ''
      render()
      const back = h.host().querySelector(open ? `[data-ac-go="${CSS.escape(open)}"]` : `[data-ac-open="${CSS.escape(was)}"]`)
      back?.focus({ preventScroll: true })
      if (open) toNext(true) // a stone that was closed stays in sight
      return
    }
    const id = d.acGo || el.closest('[data-ac-stone]')?.dataset.acStone
    const hit = find(id)
    if (hit) return start(hit.s, { ...hit.part.course, stones: hit.part.stones }, d.acTask || null)
  }

  // the page opens: nothing is pressed yet, and after a pause it stands where the road goes on again
  function closeStone() {
    open = ''
    touched = drawn = false
    if (Date.now() - seen > 30 * 60000) for (const s of A.SUBJECTS) delete shown[s]
  }

  return { render, click, at, onward, far, go, finished, walkOn, drop, toNext, pull, forget, closeStone }
}
