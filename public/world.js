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
export const LEVELS = [0.2, 0.25, 1 / 3, 0.5, 2 / 3, 0.8, 1, 1.5, 2, 3, 4]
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
  const speeds = { near: 1e6, deep: 1e6 }
  let kind = 'near'
  let steps = 300 // the steps a point could take when that was measured
  let asked = false // a question about the counts is on its way
  let stale = true // the counts shown have changed since they were last looked at
  let known = '' // the rule the colours are for
  let shown = false
  let level = 0.5
  let tick = -1
  let restFrom = 0

  // hard limits for one piece of work, whatever the card is thought to manage: Windows resets a card that does not
  // answer for two seconds, and a black area can take a thousand times as long as the picture so far. This is what one
  // piece takes at worst, with every point going through all its steps.
  const pieceOf = (spec) => Math.max(64, (150 * speeds[kind]) / spec.max / ask.weight(spec) / ask.careful())
  // … and the other end: a card counts thousands of points side by side, and one point alone takes it as long as all
  // of them. Fewer than this at a time and it mostly waits (an RTX 4060 Ti then did 15 points in a millisecond that
  // does 5600), so no frame asks for less, whatever the clock said about a small piece.
  const worth = (spec) => Math.min(speeds[kind] * 1e-3, pieceOf(spec))
  const PIECES = 24 // in one frame

  const sheetFor = (card, spec, rule, view, W, H, s) => {
    const w = Math.max(16, Math.round(W * s))
    const h = Math.max(16, Math.round(H * s))
    const used = front?.tex
    return { card, who, begun: false, tex: used === 0 ? 1 : 0, rule, max: spec.max, view: { ...view }, W, H, s, w, h, ox: 0, oy: 0, todo: [{ x: 0, y: 0, w, h }], ms: 0 }
  }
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
  function count(card, s, spec, how, ms, known = null) {
    const job = ask.job(spec, s.view, how, s.W / s.H)
    if (!job) return 0
    s.begun = true
    s.how = how
    let left = Math.max(256, worth(spec), rate * ms)
    let n = 0
    let px = 0
    card.begin()
    while (s.todo.length && left >= 1 && n < PIECES) {
      const r = cut(s.todo, Math.min(left, pieceOf(spec)))
      card.count(job, s, r, known)
      px += r.w * r.h
      left -= r.w * r.h
      // (the rest of a row on its own would take the card as long as all of this)
      const next = s.todo[0]
      if (next && next.w * next.h > left && (left < 0.25 * px || left < next.w)) break
      n++
    }
    card.end({ px, s, full: px >= 0.5 * worth(spec) })
    s.max = Math.min(s.max, spec.max)
    stale = true
    return px
  }
  function learn(card) {
    for (const { ms, tag } of card.poll(who)) {
      const seen = tag.px / Math.max(ms, 0.05)
      // small pieces say more about the overhead than about the points
      if (seen > rate) rate = Math.min(seen, rate * 8)
      // (without the card's own clock a few milliseconds say nothing)
      else if (tag.full && tag.px > 4000 && (card.clock || ms > 6)) rate = rate * 0.4 + seen * 0.6
      rate = Math.max(rate, 20)
      tag.s.ms += ms
      tag.s.px = (tag.s.px || 0) + tag.px
    }
  }
  function look(card, spec, moving) {
    if (asked || !front || (!stale && shown)) return
    asked = true
    stale = false
    const s = front
    card.peek(s, 40, Math.max(8, Math.round((40 * s.H) / s.W)), (vals) => {
      asked = false
      if (!vals) return
      const real = vals.filter((v) => v > -1.5)
      // (points that stay may have been let off early: they count for nothing here)
      let steps = 0
      for (const v of real) if (v > 0) steps += v
      if (s.ms > 0.3 && real.length) speeds[s.how] = Math.min(s.how === 'deep' ? 5e7 : 3e8, Math.max(speeds[s.how], ((steps / real.length) * s.px) / s.ms))
      if (s.rule !== ask.rule()) return api.wake()
      ask.look(real, spec, moving, known !== ask.palette())
      known = ask.palette()
      api.wake()
    })
  }

  const api = {
    rate: () => rate,
    level: () => front?.s || 0,
    // everything counted so far is worth nothing (another card: also what is known of its speed)
    forget() {
      rate = 3e4
      speeds.near = speeds.deep = 1e6
      steps = 300
      api.empty()
    },
    empty() {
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
      kind = how
      // (a step far in reads the orbit from memory, and its neighbours stop at other times: a sixteenth, measured)
      const able = card.bench?.() || 0
      speeds.near = Math.max(speeds.near, Math.min(3e8, able / 3))
      speeds.deep = Math.max(speeds.deep, Math.min(5e7, able / 16))
      const rule = ask.rule()
      learn(card)
      // points that may take many more steps than the ones measured: the card is asked carefully again
      if (spec.max > steps * 1.5) rate = Math.max(20, (rate * steps) / spec.max)
      steps = spec.max
      const full = Boolean(ask.full?.())
      const top = finest(W, H, card.fits, card.most, full)
      const ready = (s) => !s.todo.length && (!card.ready || card.ready(s))
      if (card.sheets(who, W * top, H * top)) front = back = null
      const fitsIn = (s) => s && s.card === card && s.rule === rule && s.W === W && s.H === H
      const here = (s) => fitsIn(s) && Math.abs(s.view.r / view.r - 1) < 1e-9
      if (front && front.card !== card) front = null
      if (back && !fitsIn(back)) back = null
      if (!moving) restFrom ||= t
      else restFrom = 0

      const budget = Math.min(full ? 16 : 11, Math.max(3, frameMs * (full ? 1 : 0.65)))
      const free = card.behind() < (full ? 3 : 2)
      const patience = full ? 8000 : 1500 // for the finest picture
      const long = full ? 32 : Math.max(16, 2 * budget) // at rest nothing else needs the card
      if (here(front)) follow(card, front, view)
      // much that is not there yet and would take the card many frames: rather fewer pixels, everywhere
      const empty = front ? area(front.todo) : 0
      const usable = here(front) && !(moving && front.s > LEVELS[0] && empty > rate * 60 && empty > 0.25 * front.w * front.h)
      if (!usable) {
        // a zoom, another rule, another size: a new sheet, as fine as one frame allows. One that did not get done in
        // its frame is finished first
        if (back && !back.quick) back = null
        if (back && !back.begun) back = null
        // on the way in the last picture holds all of the view: it stays while it is the finer one, and the next gets a
        // few frames' time to be finer than one frame allows
        const inside = fitsIn(front) && !front.todo.length && view.r <= front.view.r && Math.abs(view.cx - front.view.cx) * H <= (front.view.r - view.r) * W && Math.abs(view.cy - front.view.cy) <= front.view.r - view.r
        if (inside && !moving && back && !here(back)) back = null
        if (!back && free) {
          level = levelFor(rate * budget, W, H, level, top)
          if (inside && level < 1) level = moving ? Math.min(1, levelFor(rate * budget * 6, W, H, level, top)) : (W * H) / rate > 250 ? 0.5 : 1
          if (!inside || !moving || level >= 1 || level > (front.s * view.r) / front.view.r) {
            back = sheetFor(card, spec, rule, view, W, H, level)
            back.quick = true
          }
        }
        // (no orbit to count it with any more: it moved on)
        if (back && free && back.todo.length && !count(card, back, spec, how, budget) && back.begun) back = null
      } else {
        if (moving || (back && (back.quick || !here(back)))) back = null
        if (front.todo.length) {
          // (the edges with as many steps as the rest of it, or the whole would have to be counted again)
          if (free) count(card, front, front.max > spec.max ? { ...spec, max: front.max } : spec, how, moving ? budget : long)
        } else if (!moving) {
          // at rest: every pixel, and then several points for each where the card is quick enough
          const want = front.s < 0.5 && (W * H) / rate > 250 ? 0.5 : front.s < 1 || front.max < spec.max ? Math.max(1, levelFor(rate * budget, W, H, 1, top)) : front.s < top && (W * H * top * top) / rate < patience ? top : 0
          // (the card turned out slower than it looked: the finer points are left out, or the whole starts again at one each)
          if (back && back.s > 1 && area(back.todo) / rate > 2 * patience) back = null
          if (want && !back) back = sheetFor(card, spec, rule, view, W, H, want)
          // (a coarse picture may miss a thin gap: only from two pixels a point on is its inside believed)
          const sure = front.s >= 0.5 && front.max >= spec.max && ask.solid?.(spec) ? front : null
          if (back && free && back.todo.length) count(card, back, spec, how, long, sure)
        }
      }
      if (back && ready(back)) {
        front = back
        back = null
        stale = true
      }
      look(card, spec, moving)
      ask.note?.(dt, () => `${how}${moving ? ' moving' : ''} r ${view.r.toExponential(2)} steps ${spec.max} level ${(front?.s || 0).toFixed(2)}${back ? `>${back.s.toFixed(2)}` : ''} left ${area(front?.todo || []) + area(back?.todo || [])} waiting ${card.behind()} points/ms ${Math.round(rate)} page ${(performance.now() - t).toFixed(1)}`)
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
        else if (front.s < top && (W * H * top * top) / rate < patience) api.wake()
        else last = 0
      } else api.wake()
    },
  }
  return api
}
