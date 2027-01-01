// What the graphics card has to do for the next frame of a fractal (iterui.js). The picture is kept on the card as a
// "sheet": how many steps each point took, not its colour. So
//   - a move keeps every point that is still in view and counts only the edges that came in;
//   - colours follow the view on their own, without counting anything again;
//   - while a new sheet is being counted, the old one is shown, moved and scaled to where the view is now.
// A zoom needs new points everywhere: it gets a whole new sheet for every frame, with as many pixels as the card
// manages in one, measured by the card's own clock.
//
//   createWorld(ask) -> { wake(), step(), forget(), rest(card), shift(dx, dy), rate(), level() }
// ask: what it needs to know, see the calls below. Pure bookkeeping (slide, cut, levelFor) is tested in Node.

// pixels of the sheet for one of the picture, along a side
export const LEVELS = [0.1, 0.14, 0.2, 0.25, 1 / 3, 0.5, 2 / 3, 0.8, 1, 1.5, 2, 3, 4]
const MOST = 34e6 // the points of the largest sheet (4 bytes each, and there are two)

// how fine the picture is at rest: several points for each pixel smooth the finest threads
// (full: with all the card has, see Full power)
export function finest(W, H, fits = 8192, most = MOST, full = false) {
  for (const n of full ? [4, 3, 2] : [3, 2]) if (W * H * n * n <= (full ? 72e6 : n === 3 ? Math.min(19e6, most) : most) && W * n <= fits && H * n <= fits) return n
  return 1
}
// the finest level with no more than px points. It goes up only when there is room to spare, so it does not flicker
export function levelFor(px, W, H, now, top) {
  let best = LEVELS[0]
  for (const l of LEVELS) if (l <= top && W * H * l * l * (l > now ? 1.3 : 1) <= px) best = l
  return best
}
// A sheet's window moves by (nx, ny) of its points: the rectangles that come in, { x, y, w, h } from the bottom left.
// What was still to do moves along.
export function slide(sheet, nx, ny) {
  const { w, h } = sheet
  if (!nx && !ny) return []
  const inside = (r) => {
    const x = Math.max(0, r.x)
    const y = Math.max(0, r.y)
    return { x, y, w: Math.min(w, r.x + r.w) - x, h: Math.min(h, r.y + r.h) - y }
  }
  const real = (r) => r.w > 0 && r.h > 0
  const all = Math.abs(nx) >= w || Math.abs(ny) >= h
  const came = all
    ? [{ x: 0, y: 0, w, h }]
    : [
        { x: nx > 0 ? w - nx : 0, y: 0, w: Math.abs(nx), h },
        { x: nx > 0 ? 0 : -nx, y: ny > 0 ? h - ny : 0, w: w - Math.abs(nx), h: Math.abs(ny) },
      ].filter(real)
  sheet.todo = all ? [] : sheet.todo.map((r) => inside({ ...r, x: r.x - nx, y: r.y - ny })).filter(real)
  sheet.todo.push(...came)
  sheet.ox = (((sheet.ox + nx) % w) + w) % w
  sheet.oy = (((sheet.oy + ny) % h) + h) % h
  // how far it has come in all (for a card that answers late)
  sheet.gx = (sheet.gx || 0) + nx
  sheet.gy = (sheet.gy || 0) + ny
  return came
}
// takes at most px points off the top of what a sheet has to do; whole rows, or part of one
export function cut(todo, px) {
  const r = todo[0]
  if (!r) return null
  if (r.w * r.h <= px) return todo.shift()
  if (r.w > px) {
    const w = Math.max(1, Math.floor(px))
    const h = 1
    const piece = { x: r.x, y: r.y + r.h - 1, w, h }
    todo.shift()
    todo.unshift(...[{ x: r.x + w, y: piece.y, w: r.w - w, h }, { ...r, h: r.h - 1 }].filter((q) => q.w > 0 && q.h > 0))
    return piece
  }
  const h = Math.floor(px / r.w)
  r.h -= h
  return { x: r.x, y: r.y + r.h, w: r.w, h }
}
// How many steps a point far in may take from now on, from a few counts of the picture (-1: a point that stays, -1.25: one that
// had no steps left).
// max: the steps they had, most: the most there can be, start: what the person asked for.
// More where enough of the picture comes near the end of its steps, or where nothing has left yet and it isn't known to stay. Enough of ALL of it:
// at the edge of a small copy of the set the last few always take whatever they are given, and going by those alone the
// steps never stopped growing (200 000, and seconds for a picture). Fewer again as soon as next to nobody needs them.
export function stepsFor(vals, { steps, max, most, start, moving, patient = 0, by = 2 }) {
  let out = 0
  let late = 0 // took more than half of the steps
  let spent = 0
  let over = 0 // … than a quarter of the ones kept for this place
  for (const v of vals) {
    if (v < -1.1) spent++
    if (v < 0) continue
    out++
    if (v > max / 2) late++
    if (v > steps / 4) over++
  }
  // Advanced precision, at rest: as long as any point of the sample had none left, up to `patient`. by: counted in parts
  // a point takes no more than it needs, so there it gets many more at once, and the picture starts again less often
  if (patient && !moving && spent && max < Math.min(most, patient)) return Math.max(steps, Math.min(most, patient, max * by))
  if (max < most && (late > 0.02 * vals.length || (!moving && !out && spent > 0.02 * vals.length && max < Math.max(16000, 4 * start)))) return Math.max(steps, Math.min(most, max * (out ? 2 : 4)))
  // (nobody has left with all of them: the view is black either way, and black costs the most)
  return moving && over < 0.01 * vals.length && (out || max >= steps) ? Math.round(steps / 2) : steps
}
// What the next sheet of a zoom should be, for a card that can't count a whole picture in one frame. It gets several
// frames' time and has to last until the one after it is done, so it is finer than the screen on the way in (which
// uses that up), and larger than the view on the way out. With more time it is finer, but older once it is seen: at
// a speed v (of ln r) the best time for one is 1/(4 v) on the way in, and a little more on the way out.
// perMs: points of a picture (W x H) the card counts in a millisecond, as a part of it. -> level, wide (its view
// against the one now)
export function ahead(v, perMs, top) {
  const out = v > 0
  const ms = Math.min(1000, out ? 0.3 / v : 0.25 / Math.max(1e-9, -v))
  return { px: ms * perMs, most: Math.min(2, top), wide: out ? Math.min(2, Math.exp(2.4 * v * ms)) : 1 }
}
// Counting in parts: from how many steps on, points at a time, how long a pass should take the card (ms), and how many
// may wait for it. Measured on an RTX 4060 Ti: passes of 8 to 60 ms differ by a tenth, more points at a time cost less
// each, and a third waiting pass only makes others wait. MANY: from there on also at rest on a quick card
const PARTS = 3e4
const MANY = 1e5
const TILE = 2 ** 20
const PASS = 12
const WAITING = 2
const FEED = 4 // ms until the card is looked after again
const SHOW = 200 // … and how often the points that are done are shown
const WORST = 300 // ms
const area = (todo) => todo.reduce((s, r) => s + r.w * r.h, 0)

export function createWorld(ask) {
  const who = {}
  let front = null // the sheet that is shown
  let back = null // the one being counted
  let raf = 0
  let last = 0
  let frameMs = 16
  // how many points the card counts in a millisecond, and how many single steps it is known to manage at least
  let rate = 3e4
  let drawn = {} // what was painted last
  const speeds = { near: 1e6, deep: 1e6, light: 1e6 }
  const FASTEST = { near: 3e8, deep: 5e7, light: 1.2e8 }
  let took = 0 // the milliseconds of the last piece
  let kind = 'near'
  let steps = 300 // the steps a point could take when that was measured
  let asked = false // a question about the counts is on its way
  let stale = true // the counts shown have changed since they were last looked at
  let known = '' // the rule the colours are for
  let shown = false
  let level = 0.5
  let tick = -1
  let restFrom = 0
  let zoom = 0 // how fast r changes: ln r in a millisecond
  let lastR = 0
  let lag = 0 // what a piece of work takes however small it is
  let wide = true // may a sheet be larger than the view?
  let before = null // the piece before the last one

  // hard limits for one piece of work, whatever the card is thought to manage: Windows resets a card that does not
  // answer for two seconds, and a black area can take a thousand times as long as the picture so far. This is what one
  // piece takes at worst, with every point going through all its steps.
  // (long: z² + c at rest. A few points that need 400 000 steps take the card 80 ms on their own, a million 270 ms, and
  // in that time it could do many times as many others: 100 000 points took it as long as 7500. So the pieces of a
  // sheet grow while they take less than that, up to 600 ms at worst)
  let long = false
  let grown = 1
  const grow = (ms) => (grown = ms < 350 ? Math.min(4, grown * 1.5) : ms > 500 ? Math.max(1, grown / 2) : grown)
  const pieceOf = (spec) => Math.max(64, (150 * (long ? grown : 1) * speeds[kind]) / spec.max / ask.weight(spec) / ask.careful())
  // … and the other end: a card counts thousands of points side by side, and one point alone takes it as long as all
  // of them. Fewer than this at a time and it mostly waits (an RTX 4060 Ti then did 15 points in a millisecond that
  // does 5600), so no frame asks for less, whatever the clock said about a small piece.
  const worth = (spec) => Math.min(speeds[kind] * 1e-3, pieceOf(spec))
  // At rest the size of what the card gets follows from how long the last took, whatever the rate says: pieces that are
  // all of one size never show that most of their time is lost, and after one slow moment a quick card counted as the
  // slowest there is until the picture was done. Under 120 ms the next may be twice as large. Over that it depends on
  // whether a point became cheaper: some lose 0.3 s on every piece, however small it is
  let stride = 0 // the points it may have
  let one = null // the last one, and the last of another size
  let other = null
  let same = 0
  function pace(px, ms, left) {
    const now = { px, each: ms / px }
    const apart = (a) => a && Math.max(a.px, px) >= 1.4 * Math.min(a.px, px)
    if (apart(one)) {
      other = one
      same = 0
    } else if (++same > 6) other = null // (one piece says little: tried again now and then)
    one = now
    // (a card that is done soon anyway is not kept busy for longer than a frame: the view may move at any time)
    if ((left * ms) / px < 1000) stride = Math.min(stride, px)
    else if (ms < 120) stride = Math.max(stride, 2 * px)
    else if (!apart(other)) stride = ms > 240 ? px / 2 : 2 * px
    else {
      const [small, large] = other.px < px ? [other, now] : [now, other]
      stride = large.each > 0.75 * small.each ? small.px : large === now && ms < 700 ? 2 * px : large.px
    }
  }
  const PIECES = 24 // in one frame
  // … but each of them can hold one of the slowest points, which takes the card STRAGGLER ms for each of its steps. With
  // a million steps 24 pieces were 7 seconds in which nothing else was drawn, so together those stay under 300 ms. While
  // the view moves that is done only for more steps than the usual end of them
  const STRAGGLER = 2.7e-4 // (an RTX 4060 Ti)
  const piecesOf = (spec, how) => (how === 'deep' && (long || spec.max > 4.5e5) ? Math.min(PIECES, Math.max(1, Math.floor(300 / (STRAGGLER * spec.max)))) : PIECES)

  // At rest the places that take the most steps are counted in parts (gpu.js): a rectangle of many points at a time, all
  // of them a few steps further in every pass, so no pass is a long one and no point keeps the others waiting. The
  // rectangle stays the first one of its sheet's list until all of it is counted
  let part = null // what is being counted: { card, s, r, gx, gy, max, job, ms, at, from }
  let slice = 0 // the steps of a pass
  let steady = null // what a step of a point took in the last first pass, { how, max, each }
  let partRate = 0 // points in a millisecond
  // The card is done with two short passes before the next frame is due, and then stood still for up to half of the time.
  // So at rest it gets more between the frames, and there is still never more than a little waiting
  let more = null // goes on with the part
  let feeding = 0
  const feed = () => {
    feeding = 0
    if (!more || performance.now() - last > 200) return // (no frames any more: out of sight)
    learn(more.card)
    more.go()
  }
  const dropPart = () => {
    more = null
    part?.card.dropParts(who)
    if (part) part.s.partly = null
    part = null
  }
  // While the view moves the same, with passes that fit into a frame: before, one frame could stand still for as long as
  // its slowest point took. A sheet that turns out to take too long gives way to a coarser one
  let square = false
  let pass = PASS
  let most = WAITING
  const SLOW = 250 // ms
  // (a card that has a new picture ready in every frame keeps doing that: in parts each takes a few frames, and at rest
  // the tip of the set was sharp half a second later than in one go. From MANY steps on one point alone is too long)
  let late = false
  const inParts = (card, spec) => square && !spec.arms && Boolean(card.parts) && (long ? spec.max >= MANY || (late && spec.max >= PARTS) : late && spec.max >= PARTS / 4)
  function countParts(card, s, spec, job, known, again) {
    if (part && (part.card !== card || part.s !== s || part.gx !== s.gx || part.gy !== s.gy || (long && part.max !== spec.max))) dropPart()
    // (it goes on as it began: a move changes the steps in every frame, and a new orbit would be a start from zero)
    if (part) job = part.job
    let px = 0
    while (s.todo.length && card.behind() < most) {
      if (part && card.parted(who)) {
        card.put(s, part.r)
        s.todo.shift()
        s.max = Math.min(s.max, part.max)
        const n = part.r.w * part.r.h
        if (part.ms) partRate = n / part.ms
        // (a small sheet takes nearly as long as a larger one, its slowest point does: so the next may have more)
        if (part.ms) rate = Math.max(20, partRate * Math.min(6, Math.max(1, 60 / part.ms)))
        part = null
        s.partly = null
        if (s === front) stale = true
        px += n
        continue
      }
      const first = !part
      if (first) {
        const all = area(s.todo) // (a small rest on its own would take as long as all of it: its slowest point does)
        const r = cut(s.todo, all < 1.3 * TILE ? all : TILE)
        s.todo.unshift(r)
        part = { card, s, r, gx: s.gx, gy: s.gy, max: spec.max, job, ms: 0, at: performance.now(), from: performance.now() }
        // (in the first pass everybody is still counted: as long as the last first one says, or what the card manages at worst)
        const px = r.w * r.h
        const like = steady?.how === kind && Math.abs(steady.max / spec.max - 1) < 0.1
        slice = Math.round(Math.max(16, Math.min(spec.max, like ? pass / 2 / (steady.each * px) : Math.min(256, (8 * speeds[kind]) / px)) / ask.careful()))
      }
      card.begin()
      card.part(job, s, part.r, first, slice, known || again, Boolean(again && !known))
      card.end({ part, s, slice, first })
      px++
    }
    more = long && s.todo.length ? { card, go: () => countParts(card, s, spec, job, known, again) } : null
    if (more) feeding ||= setTimeout(feed, FEED)
    if (!s.todo.length) card.dropParts(who)
    else if (part && long && performance.now() - part.at > SHOW) {
      card.put(s, part.r)
      s.partly = part.r
      part.at = performance.now()
      // (the colours are for what is there: those of the coarse picture before can be for other counts altogether. But a
      // picture that is whole keeps its own: they followed every part of the finer one, and it was never at rest)
      const whole = front && !front.todo.length && front.s >= 1 && front.max >= part.max
      if (!whole) card.peek(s, 40, Math.max(8, Math.round((40 * s.H) / s.W)), (vals) => vals && s.partly && s.rule === ask.rule() && ask.tint?.(vals.filter((v) => v > -1.5)))
    }
    return px || 1
  }

  // Far in, a quick place can end from one frame to the next, and then every point takes all its steps: what was a
  // frame's work at the speed so far stood the card still for 8 s. So a frame gets no more than this takes at worst
  const mostOf = (spec) => (WORST * speeds[kind]) / spec.max / ask.weight(spec) / ask.careful()

  const sheetFor = (card, spec, rule, view, W, H, s) => {
    const w = Math.max(16, Math.round(W * s))
    const h = Math.max(16, Math.round(H * s))
    const used = front?.tex
    return { card, who, begun: false, tex: used === 0 ? 1 : 0, rule, max: spec.max, view: { ...view }, W, H, s, w, h, ox: 0, oy: 0, todo: [{ x: 0, y: 0, w, h }], ms: 0 }
  }
  // The view came to rest while a sheet was being counted, and its points may take many more steps from now on: the rest
  // of it gets as many as the part that is there, or a frame's work became 3 s, for a sheet that has to be counted again
  const asBegun = (s, spec, moving) => (!moving && s.max < spec.max && area(s.todo) < s.w * s.h ? { ...spec, max: s.max } : spec)
  const pxOf = (s) => (2 * s.view.r) / s.h
  // the sheet moves with the view, by whole points
  function follow(card, s, view) {
    const px = pxOf(s)
    const nx = Math.round((view.cx - s.view.cx) / px)
    const ny = Math.round((view.cy - s.view.cy) / px)
    if (!nx && !ny) return
    for (const r of slide(s, nx, ny)) card.blank(s, r)
    s.view = { ...s.view, cx: s.view.cx + nx * px, cy: s.view.cy + ny * px }
  }
  // hands the card pieces of a sheet, for about ms milliseconds
  // known: a coarser sheet of the same view, whose inside need not be counted again
  // again: a sheet of the same points that had fewer steps: only the ones that needed more are counted
  function count(card, s, spec, how, ms, known = null, again = null) {
    const job = ask.job(spec, s.view, how, s.W / s.H)
    if (!job) return 0
    job.H = s.H // (the pixels of the picture, however many points the sheet has)
    s.begun = true
    s.how = kind
    if (s.max < spec.max && area(s.todo) === s.w * s.h) s.max = spec.max // (nothing of it was counted with fewer)
    // (the edges of a sheet that is pulled along are too narrow for it)
    if (inParts(card, spec) && (long || part?.s === s || area(s.todo) > 0.25 * s.w * s.h) && card.parts(spec, job.ref)) return countParts(card, s, spec, job, known, again)
    let left = Math.max(256, worth(spec), rate * ms, ask.moving() ? 0 : stride)
    if (how === 'deep' && !(long && spec.max >= MANY)) left = Math.min(left, Math.max(mostOf(spec), pieceOf(spec)))
    let n = 0
    let px = 0
    const many = piecesOf(spec, how)
    card.begin()
    while (s.todo.length && left >= 1 && n < many) {
      const r = cut(s.todo, Math.min(left, pieceOf(spec)))
      card.count(job, s, r, known || again, Boolean(again && !known))
      px += r.w * r.h
      left -= r.w * r.h
      // (the rest of a row on its own would take the card as long as all of this)
      const next = s.todo[0]
      if (next && next.w * next.h > left && (left < 0.25 * px || left < next.w)) break
      n++
    }
    card.end({ px, s, long, rest: !ask.moving(), full: px >= 0.5 * worth(spec) })
    s.max = Math.min(s.max, spec.max)
    if (s === front) stale = true
    return px
  }
  function learn(card) {
    const passes = [] // the ones in parts that were done since the last look
    for (const { ms, tag } of card.poll(who)) {
      if (tag.part) {
        tag.part.ms += ms
        if (tag.first) steady = { how: tag.part.s.how, max: tag.part.max, each: Math.max(ms, 0.01) / tag.slice / (tag.part.r.w * tag.part.r.h) }
        if (tag.part === part) passes.push([ms, tag.slice])
        took = ms
        continue
      }
      took = ms
      if (tag.long) grow(ms)
      if (tag.rest) pace(tag.px, ms, area(tag.s.todo))
      // Two pieces of clearly different sizes tell what is lost however small a piece is. Without that a slow small piece
      // made the next one smaller, which was as slow, and so on until hardly anything was asked of the card
      if (before && Math.max(before.px, tag.px) > 1.3 * Math.min(before.px, tag.px)) {
        const each = Math.max(0, (before.ms - ms) / (before.px - tag.px))
        lag += (Math.max(0, ms - each * tag.px) - lag) * 0.4
      }
      before = { px: tag.px, ms }
      lag = Math.min(lag, 0.9 * ms, 60)
      const seen = tag.px / Math.max(ms - lag, 0.05)
      // small pieces say more about the overhead than about the points
      if (seen > rate) rate = Math.min(seen, rate * 8)
      // (without the card's own clock a few milliseconds say nothing)
      else if (tag.full && (ms > 30 || (tag.px > 4000 && (card.clock || ms > 6)))) rate = rate * 0.4 + seen * 0.6
      rate = Math.max(rate, 20)
      tag.s.ms += ms
      tag.s.px = (tag.s.px || 0) + tag.px
    }
    if (!passes.length) return
    // All of them together: the first one seen often stands for the time of the others too, and going by those alone the
    // passes grew until one took seconds. Twice as many steps at most as were really tried (with the card's own clock four times), and never so few that a
    // card which loses time on every pass would do nothing else
    const each = passes.reduce((a, [ms]) => a + ms, 0) / passes.reduce((a, [, n]) => a + n, 0)
    const tried = Math.max(...passes.map(([, n]) => n))
    slice = Math.round(Math.max(16, part.max / 4000, Math.min(part.max, (card.clock ? 4 : 2) * tried, pass / Math.max(each, 1e-6))))
  }
  function look(card, spec, moving) {
    if (asked || !front || (!stale && shown)) return
    asked = true
    stale = false
    const s = front
    const had = s.max // (the steps these were counted with)
    card.peek(s, 40, Math.max(8, Math.round((40 * s.H) / s.W)), (vals) => {
      asked = false
      if (!vals) return
      const real = vals.filter((v) => v > -1.5)
      // (points that stay may have been let off early: they count for nothing here)
      let steps = 0
      let none = 0
      for (const v of real) if (v > 0) steps += v
      else if (v < -1.1) none++
      s.spent = none / Math.max(1, real.length) // (the part that had no steps left)
      if (s.ms > 0.3 && real.length) speeds[s.how] = Math.min(FASTEST[s.how], Math.max(speeds[s.how], ((steps / real.length) * s.px) / s.ms))
      if (s.rule !== ask.rule()) return api.wake()
      ask.look(real, spec, moving, known !== ask.palette(), had)
      known = ask.palette()
      api.wake()
    })
  }

  const api = {
    rate: () => (long && partRate) || rate,
    level: () => front?.s || 0,
    // everything counted so far is worth nothing (another card: also what is known of its speed)
    forget() {
      rate = 3e4
      lag = 0
      before = null
      speeds.near = speeds.deep = speeds.light = 1e6
      partRate = 0
      steady = null
      took = 0
      steps = 300
      api.empty()
    },
    empty() {
      dropPart()
      front = back = null
      drawn = {}
      asked = false
      stale = true
      shown = false
      known = ''
    },
    // out of sight: the card gets its memory back
    rest(card) {
      if (raf) cancelAnimationFrame(raf)
      raf = 0
      api.empty()
      card?.free(who)
    },
    // the zero of the coordinates has moved
    shift(dx, dy) {
      for (const s of [front, back]) if (s) s.view = { ...s.view, cx: s.view.cx + dx, cy: s.view.cy + dy }
    },
    wake() {
      if (!raf) raf = requestAnimationFrame(api.turn)
    },
    turn() {
      raf = 0
      // (while the view glides, the glide asks for each frame, when the view is where it has to be)
      if (!ask.driven()) api.step()
    },
    // one frame
    step() {
      const size = ask.size()
      const how = size && ask.way(size.H)
      if (!how) return
      // (the zoom and this both ask for frames: one of them is enough)
      const now = document.timeline?.currentTime ?? performance.now()
      if (now === tick) return api.wake()
      tick = now
      const t = performance.now()
      const dt = last ? Math.min(100, t - last) : 16
      last = t
      if (dt > 3 && dt < 40) frameMs += (dt - frameMs) * 0.1
      const card = ask.card()
      const { W, H } = size
      const view = ask.view()
      const moving = ask.moving()
      const spec = ask.spec(moving)
      kind = how === 'deep' && ask.light?.(spec) ? 'light' : how
      square = how === 'deep' && Boolean(ask.square?.(spec))
      long = square && !moving
      if (!long) grown = 1
      if (!long) more = null
      // (a step far in reads the orbit from memory, and its neighbours stop at other times: a sixteenth, measured)
      const able = card.bench?.() || 0
      speeds.near = Math.max(speeds.near, Math.min(3e8, able / 3))
      speeds.deep = Math.max(speeds.deep, Math.min(5e7, able / 16))
      speeds.light = Math.max(speeds.light, Math.min(1.2e8, able / 5))
      const rule = ask.rule()
      learn(card)
      // points that may take many more steps than the ones measured: the card is asked carefully again
      if (spec.max > steps * 1.5) {
        rate = Math.max(20, (rate * steps) / spec.max)
        stride *= steps / spec.max
      }
      if (moving) {
        stride = 0
        one = other = null
      }
      steps = spec.max
      const full = Boolean(ask.full?.())
      // Advanced precision: as many points a pixel as there is room for, however long they take
      const precise = Boolean(ask.precise?.())
      const top = finest(W, H, card.fits, (card.most || MOST) * (precise ? 3 : 1), full || (precise && !card.most))
      const ready = (s) => !s.todo.length && (!card.ready || card.ready(s))
      if (card.sheets(who, W * top, H * top)) front = back = null
      const fitsIn = (s) => s && s.card === card && s.rule === rule && s.W === W && s.H === H
      const here = (s) => fitsIn(s) && Math.abs(s.view.r / view.r - 1) < 1e-9
      if (front && front.card !== card) front = null
      if (back && !fitsIn(back)) back = null
      if (moving) restFrom = 0
      else if (!restFrom) {
        restFrom = t
        // (what the picture at the end of a move says about the steps is worth knowing before all of it is counted)
        stale = true
      }
      // (a wheel turns in steps: evened out over a few frames)
      if (moving && lastR && dt > 0) zoom += (Math.log(view.r / lastR) / dt - zoom) * Math.min(1, dt / 50)
      else zoom = 0
      lastR = view.r

      if (part && moving && part.s === back && t - part.from > SLOW && !(part.ms < SLOW / 2) && back.s > LEVELS[0]) {
        rate = Math.max(20, Math.min(rate, (part.r.w * part.r.h) / (t - part.from)))
        back = null
      }
      if (part && part.s !== front && part.s !== back) dropPart()

      const budget = Math.min(full ? 16 : 11, Math.max(3, frameMs * (full ? 1 : 0.65)))
      // (what waits has to be done before a move shows: of long pieces fewer wait)
      late = rate * budget < 0.5 * W * H || STRAGGLER * spec.max > 2 * budget
      const parts = inParts(card, spec)
      pass = moving ? budget : PASS
      most = moving ? 2 : WAITING
      const free = card.behind() < (parts ? most : took > 150 ? 1 : full && took < 60 && spec.max <= 4.5e5 ? 3 : 2)
      const quick = parts ? partRate || rate : rate // points in a millisecond at rest
      // (in parts the slowest point decides how long a sheet takes: on a quick card a coarse one first gains nothing)
      const strong = speeds[kind] > 2e7
      const patience = precise ? 40000 : full ? 8000 : 1500 // for the finest picture
      const slot = Math.max(full ? 32 : Math.max(16, 2 * budget), lag) // at rest nothing else needs the card
      // is all of the view in a sheet?
      const holds = (s) => fitsIn(s) && view.r <= s.view.r * (1 + 1e-9) && Math.abs(view.cx - s.view.cx) * H <= (s.view.r - view.r) * W + 1e-9 * view.r * H && Math.abs(view.cy - s.view.cy) <= s.view.r - view.r + 1e-9 * view.r
      if (here(front)) follow(card, front, view)
      // much that is not there yet and would take the card many frames: rather fewer pixels, everywhere
      const empty = front ? area(front.todo) : 0
      const usable = here(front) && !(moving && front.s > LEVELS[0] && empty > rate * 60 && empty > 0.25 * front.w * front.h)
      if (!usable) {
        // a zoom, another rule, another size: a new sheet, as fine as one frame allows. One that did not get done in
        // its frame is finished first
        // (also a fine one from before the zoom, when it is nearly there)
        if (back && !back.quick) {
          if (holds(back) && back.begun && area(back.todo) < Math.min(0.6 * back.w * back.h, rate * 200)) back.quick = true
          else back = null
        }
        if (back && !back.begun) {
          if (back.view.r > view.r) wide = false // (there is no orbit for so much)
          back = null
        }
        // on the way in the last picture holds all of the view: it stays while it is the finer one, and the next gets a
        // few frames' time to be finer than one frame allows
        const inside = holds(front) && !front.todo.length
        if (inside && !moving && back && !here(back)) back = null
        if (!back && free) {
          level = levelFor(rate * budget, W, H, level, top)
          if (parts && !moving) level = Math.min(level, 1) // (see want below)
          let r = view.r
          if (level < 1) {
            if (moving) {
              const perMs = (rate * budget) / Math.max(frameMs, budget + lag)
              const next = ahead(zoom, perMs, top)
              if (inside) level = levelFor(Math.max(next.px, rate * budget), W, H, level, next.most)
              // (a slow card: large enough for the time it really takes)
              if (wide && zoom > 0) r *= Math.max(next.wide, Math.min(8, Math.exp((2.4 * zoom * W * H * level * level) / perMs)))
            } else if (inside) level = (W * H) / rate > 250 && !(parts && strong) ? 0.5 : 1
          }
          if (!inside || !moving || level >= 1 || r > view.r || level > (front.s * view.r) / front.view.r) {
            back = sheetFor(card, spec, rule, r === view.r ? view : { ...view, r }, W, H, level)
            back.quick = true
          }
        }
        // (no orbit to count it with any more: it moved on)
        if (back && free && back.todo.length && !count(card, back, asBegun(back, spec, moving), how, budget) && back.begun) back = null
      } else {
        // (a finer picture that is on its way moves along: a small move does not start it again)
        if (back && (back.quick || !here(back) || back.todo.length > 80)) back = null
        if (back) follow(card, back, view)
        wide = true
        if (front.todo.length) {
          // (the edges with as many steps as the rest of it, or the whole would have to be counted again)
          if (free) count(card, front, front.max > spec.max ? { ...spec, max: front.max } : spec, how, moving ? budget : slot)
        } else if (!moving) {
          // more steps than the sheet was counted with: only the points that had none left are counted again, all of them
          // the same ones (none of it may still be missing). A fine picture stays as fine, unless most of it is black
          const same = card.again && !spec.arms && spec.kind !== 'newton' && here(front) && front.how === kind && front.max < spec.max
          // at rest: every pixel, and then several points for each where the card is quick enough
          // (in parts always one for each first: how quick the card was before says nothing about a place that takes many
          // steps, and nine for each made one wait 17 s for a picture that was sharp after two)
          const want = parts && front.s < 0.5 && !strong && !(partRate && (W * H) / partRate < 1500) ? 0.5 : same && front.s > 1 && front.spent * front.s ** 2 < 1 ? front.s : front.s < 0.5 && (W * H) / quick > 250 ? Math.max(levelFor(quick * 400, W, H, 0, 0.5), LEVELS[Math.min(LEVELS.indexOf(0.5), LEVELS.indexOf(front.s) + 2)]) : front.s < 1 || front.max < spec.max ? (parts ? 1 : Math.max(1, levelFor(rate * budget, W, H, 1, top))) : front.s < top && (W * H * top * top) / quick < patience ? top : 0
          // (a fine sheet begun before the steps grew: the same wait)
          if (back && parts && want === 1 && back.s > 1) back = null
          // (the card turned out slower than it looked: the finer points are left out, or the whole starts again at one each)
          if (back && back.s > 1 && area(back.todo) / quick > 2 * patience) back = null
          if (want && !back) back = sheetFor(card, spec, rule, want === front.s ? front.view : view, W, H, want)
          // (a coarse picture may miss a thin gap: only from two pixels a point on is its inside believed)
          const sure = front.s >= 0.5 && front.max >= spec.max && ask.solid?.(spec) ? front : null
          const again = same && back && front.s === back.s && here(back) && front.view.cx === back.view.cx && front.view.cy === back.view.cy ? front : null
          if (back && free && back.todo.length) count(card, back, spec, how, slot, sure, again)
        }
      }
      if (back && ready(back)) {
        front = back
        back = null
        stale = true
      }
      look(card, spec, moving)
      ask.note?.(dt, () => `${how}${moving ? ' moving' : ''} r ${view.r.toExponential(2)} steps ${spec.max} level ${(front?.s || 0).toFixed(2)} seen ${front ? ((front.s * view.r) / front.view.r).toFixed(2) : 0}${back ? `>${back.s.toFixed(2)}` : ''} left ${area(front?.todo || []) + area(back?.todo || [])} waiting ${card.behind()} points/ms ${Math.round(rate)} page ${(performance.now() - t).toFixed(1)} at ${ask.where?.() ?? `${view.cx} ${view.cy}`}`)
      // the first picture of a rule waits for its colours (a few frames); after that they follow
      if (known === ask.palette() && front && front.rule === rule) {
        const shade = ask.shade(dt)
        // (at rest, while a finer picture is counted, nothing changes but its progress: painting the whole window again
        // each frame would take the card's time from the counting)
        const same = `${view.cx} ${view.cy} ${view.r} ${W} ${H} ${known}`
        const idle = shown && !moving && back && front === drawn.front && same === drawn.same && !front.todo.length && shade.still && drawn.still
        if (!idle || t - drawn.t > 250) {
          card.paint({ W, H, view, shade, front, half: !moving && back && t - restFrom > 150 && here(back) ? back : null })
          ask.painted(card.canvas, W, H)
          drawn = { front, same, t, still: shade.still }
        }
        shown = true
        const whole = here(front) && ready(front) && !(front.max < spec.max)
        if (!moving && whole && front.s >= 1 && !stale && !asked && shade.still) ask.sharp(front.s)
        if (moving || !whole || back || stale || asked || !shade.still || front.s < 1) api.wake()
        else if (front.s < top && (W * H * top * top) / quick < patience) api.wake()
        else last = 0
      } else api.wake()
    },
  }
  return api
}
