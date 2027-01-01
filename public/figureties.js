// What is joined in a figure (public/figure.js): a cord's end on a lamp, a lamp on the top of a pole. No DOM.
// fig.ties is a list of [id, place, id, place], the places named by placesOf in public/figureshape.js. Two things are
// joined when one is put on a place of the other, and from then on what moves or changes one brings the other along:
// an end of a line or a spring is pulled there, everything else goes there as it is.

import * as F from './figure.js'
import * as Shape from './figureshape.js'

const r2 = (v) => Math.round(v * 100) / 100
const SAME = 0.012 // places are rounded to hundredths
const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= SAME
// the parts that hang from something, and where
const HANG = { bulb: ['s'], weight: ['n'], forcemeter: ['n', 's'], bucket: ['n'], lift: ['n'] }

const byIdOf = (fig) => new Map(fig.items.map((i) => [i.id, i]))
const placeOf = (it, name) => (it && Shape.placesOf(it).find((p) => p.name === name)?.at) || null
// the other side of a tie, seen from thing id (and its place)
const sides = (t) => [[t[0], t[1], t[2], t[3]], [t[2], t[3], t[0], t[1]]]
const from = (fig, id) => (fig.ties || []).flatMap(sides).filter((s) => s[0] === id)

// an end that can be pulled: of a line or a spring, not of the ground
const isEnd = (it, name) => /^p[12]$/.test(name) && ((it.t === 'line' && !it.surface) || it.t === 'spring')
const hangs = (it, name) => it.t === 'part' && Boolean(HANG[it.kind]?.includes(name))
// a measure shows what is there: it follows, and never pulls anything
const measures = (it) => it.t === 'line' && Boolean(it.dim || it.plus)
// two boxes that touch are only side by side
const canTie = (a, b) => a.name === 'tail' || isEnd(a.it, a.name) || isEnd(b.it, b.name) || (a.kind !== 'centre' && b.kind !== 'centre' && (hangs(a.it, a.name) || hangs(b.it, b.name)))
// what comes along when the end of a cord is pulled, instead of letting go of it
const isLight = (fig, it, name) => it.t === 'point' || (it.t === 'part' && (Boolean(HANG[it.kind]) || it.kind === 'ball')) || (it.t === 'body' && name === 'n' && !Shape.seatOf(fig, it))

const placesIn = (items, name) => items.flatMap((it) => Shape.placesOf(it).filter((p) => !name || p.name === name).map((p) => ({ it, ...p })))
const keep = (fig, ties) => (ties.length ? (fig.ties = ties) : delete fig.ties)

// Joins the things ids (or one place of theirs) to all others whose places they stand on. True when something is new.
export function join(fig, ids, name = '') {
  const own = new Set(ids)
  const others = placesIn(fig.items.filter((i) => !own.has(i.id)))
  const ties = [...(fig.ties || [])]
  const had = ties.length
  for (const a of placesIn(fig.items.filter((i) => own.has(i.id)), name)) {
    for (const b of others) {
      if (!near(a.at, b.at) || !canTie(a, b)) continue
      // one joint is enough between two places, and two things that meet in two places have two
      if (!from({ ties }, a.it.id).some((s) => s[2] === b.it.id && (s[1] === a.name || s[3] === b.name))) ties.push([a.it.id, a.name, b.it.id, b.name])
    }
  }
  keep(fig, ties)
  return ties.length > had
}
// Takes out the joints that hold no longer (a thing is gone, a line was cut).
export function prune(fig) {
  if (!fig.ties) return
  const byId = byIdOf(fig)
  keep(fig, fig.ties.filter((t) => {
    const [a, b] = [placeOf(byId.get(t[0]), t[1]), placeOf(byId.get(t[2]), t[3])]
    return a && b && near(a, b)
  }))
}
// Lets go of everything else: the things ids, or (name) one end of a thing.
export function release(fig, ids, name = '') {
  const own = new Set(ids)
  const mine = (id, k) => own.has(id) && (!name || k === name)
  keep(fig, (fig.ties || []).filter((t) => mine(t[0], t[1]) === mine(t[2], t[3])))
}
// An end that is pulled by its handle comes off a larger thing (a pole, a corner of a triangle), so that it can be put
// somewhere else. Other ends at the same joint, and what hangs there, come along.
export function pullOff(fig, id, name) {
  const byId = byIdOf(fig)
  const at = [[id, name]]
  const has = (i, k) => at.some((x) => x[0] === i && x[1] === k)
  for (let n = 0; n < at.length; n++) for (const [, k, other, ko] of from(fig, at[n][0])) {
    const it = byId.get(other)
    if (k === at[n][1] && it && !has(other, ko) && (isEnd(it, ko) || isLight(fig, it, ko))) at.push([other, ko])
  }
  keep(fig, (fig.ties || []).filter((t) => has(t[0], t[1]) === has(t[2], t[3])))
}
// The end of this line that something larger holds, or ''. It stays when a length or a direction is typed, and the
// line turns about it; the other end then comes off as if it was pulled (pullOff).
export function heldEnd(fig, it) {
  const byId = byIdOf(fig)
  const held = ['p1', 'p2'].filter((k) => isEnd(it, k) && from(fig, it.id).some((s) => s[1] === k && byId.get(s[2]) && !isEnd(byId.get(s[2]), s[3]) && !isLight(fig, byId.get(s[2]), s[3])))
  return held[0] || ''
}

// Everything follows what has changed. was: Map of id -> the thing as it stood, with all joints holding.
// -> the ids of the things that came along
export function follow(fig, was) {
  const came = new Set()
  if (!fig.ties) return came
  const byId = byIdOf(fig)
  const line = [...new Set(fig.ties.flatMap(sides).filter(([id, k]) => {
    const [a, b] = [placeOf(byId.get(id), k), placeOf(was.get(id), k)]
    return a && (!b || Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-6)
  }).map((s) => s[0]))]
  const moved = new Set(line) // what has its place, and does not go elsewhere
  const pulled = new Set()
  for (let n = 0; n < line.length && n < 2000; n++) {
    const me = byId.get(line[n])
    if (measures(me)) continue
    for (const [, k, id, ko] of from(fig, me.id)) {
      const it = byId.get(id)
      const [to, at] = [placeOf(me, k), placeOf(it, ko)]
      if (!to || !at || near(to, at)) continue
      if (isEnd(it, ko)) {
        if (pulled.has(id + ko)) continue
        pulled.add(id + ko)
        Object.assign(it, ko === 'p1' ? { x1: r2(to[0]), y1: r2(to[1]) } : { x2: r2(to[0]), y2: r2(to[1]) })
        came.add(id)
        line.push(id)
      } else if (!moved.has(id) && !pulled.has(id + 'p1') && !pulled.has(id + 'p2')) {
        for (const x of Shape.movers(fig, [id])) {
          if (moved.has(x)) continue
          moved.add(x)
          came.add(x)
          Shape.shifted(byId.get(x), to[0] - at[0], to[1] - at[1])
          line.push(x)
        }
      }
    }
  }
  return came
}
// The things that would come along with these (or with one end): no place of theirs can hold what is moved.
export function company(fig, ids, name = '') {
  const out = new Set(ids)
  const byId = byIdOf(fig)
  const line = ids.map((id) => [id, name])
  for (let n = 0; n < line.length; n++) {
    const [id, only] = line[n]
    for (const [, k, other, ko] of from(fig, id)) {
      if ((only && k !== only) || out.has(other)) continue
      out.add(other)
      const it = byId.get(other)
      if (it) line.push([other, isEnd(it, ko) ? ko : ''])
    }
  }
  return out
}
// Where the things ids would be caught when they are moved by d: places of theirs and of the others that join.
// spots: what `spotsFor` made when the move began. -> { by: the move that puts them there, at, kind } or null
export function spotsFor(fig, ids) {
  const own = new Set(ids)
  if (ids.some((id) => ['comp', 'wire'].includes(fig.items.find((i) => i.id === id)?.t))) return null // these keep to the grid
  const away = company(fig, ids)
  // (an arrow's start is caught too. It is never tied: on the middle of a thing it starts from there, see `startsFrom`)
  const tails = fig.items.filter((i) => own.has(i.id) && i.t === 'arrow' && !i.from).map((it) => ({ it, name: 'tail', at: [it.x, it.y], kind: 'end' }))
  return { mine: [...placesIn(fig.items.filter((i) => own.has(i.id))), ...tails], others: placesIn(fig.items.filter((i) => !away.has(i.id))) }
}
// A free arrow that was put on a point, or on the middle of a body, starts from there, as if it had been drawn there.
export function startsFrom(fig, ids) {
  let any = false
  for (const it of fig.items) {
    if (!ids.includes(it.id) || it.t !== 'arrow' || it.from) continue
    const on = fig.items.find((i) => F.holdsArrow(i) && near([i.x, i.y], [it.x, it.y]))
    if (on) (it.from = on.id), (any = true)
  }
  return any
}
export function caught(spots, d, reach = Shape.REACH) {
  let best = null
  for (const a of spots?.mine || []) for (const b of spots.others) {
    const [x, y] = [b.at[0] - a.at[0], b.at[1] - a.at[1]]
    if (Math.hypot(x, y) <= SAME) continue // it lies there already (a copy on its original): not caught at once
    const off = Math.hypot(x - d[0], y - d[1])
    if (off <= reach && (!best || off < best.off) && canTie(a, b)) best = { by: [x, y], at: b.at, kind: b.kind, off }
  }
  return best
}
// The joints of thing id, where they are
export function jointsOf(fig, id) {
  const it = fig.items.find((i) => i.id === id)
  return it ? from(fig, id).map((s) => placeOf(it, s[1])).filter(Boolean) : []
}
// The joints among copied things. names: Map of an old id -> the new one
export const copied = (ties, names) => (ties || []).filter((t) => names.has(t[0]) && names.has(t[2])).map((t) => [names.get(t[0]), t[1], names.get(t[2]), t[3]])
