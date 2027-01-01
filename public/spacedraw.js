// A scene of the 3D builder (public/space.js) as a flat drawing: build() makes a list of parts for one view, and two pens
// draw that list, the canvas while one works and SVG in the answer, so both show the same (the canvas: public/spacepaper.js). What a solid or a surface
// covers is dashed. Parallel projection: what is parallel in space stays so on paper. No DOM.

import * as S from './space.js'
import { isFormula, measure } from './minitex.js'

const { add, sub, mul, dot, cross, unit, len } = S

export const LIGHT = { ink: '#1d2433', axis: '#5b6168', grid: '#e4e8ec', num: '#5b6168', paper: '#ffffff', blue: '#2f6bd8', red: '#c62a47', green: '#1c8248', violet: '#7a4fd0', orange: '#d4621c', teal: '#0c8494' }
export const NIGHT = { ink: '#e7e9ec', axis: '#9ba3ab', grid: '#262c32', num: '#9ba3ab', paper: '#16191d', blue: '#7fb0ff', red: '#f789b1', green: '#6dd18f', violet: '#b79bf5', orange: '#ffa26b', teal: '#5fd0d8' }
const OWN = { solid: 'blue', plane: 'teal', cut: 'orange', meet: 'orange', surface: 'violet', turn: 'violet', vector: 'red', angle: 'violet', gap: 'red', poly: 'green', circle: 'green', arc: 'green', conic: 'green', curve: 'red' }
const LIKE = { solid: 'blue', plane: 'teal', path: 'green' }
export const colorOf = (it, s) => S.COLORS[it.c] || OWN[it.t] || (it.t === 'image' && (s?.kind === 'vector' ? 'red' : LIKE[s?.t])) || 'ink'

// view: { yaw, pitch, s, x, y }: the angles in radians, pixels to a unit, where the origin stands
export function camera(v) {
  const [cy, sy, cp, sp] = [Math.cos(v.yaw), Math.sin(v.yaw), Math.cos(v.pitch), Math.sin(v.pitch)]
  const right = [-sy, cy, 0]
  const up = [-sp * cy, -sp * sy, cp]
  const eye = [cp * cy, cp * sy, sp]
  return { right, up, eye, to: (p) => [v.x + v.s * dot(p, right), v.y - v.s * dot(p, up)], from: (X, Y) => add(mul(right, (X - v.x) / v.s), mul(up, (v.y - Y) / v.s)) }
}

// the piece of each axis that is drawn: past what stands there
export function rangeOf(scene, G) {
  const l = [[-0.5, -0.5, 0], [3.5, 3.5, 3.5]]
  for (const it of scene) {
    const s = !it.off && G.get(it.id)
    if (!s) continue
    if (s.t === 'point' || s.t === 'text') l.push(s.p)
    if (s.t === 'line' && s.kind !== 'line') l.push(s.a, s.b)
    if (s.t === 'path') l.push(...s.runs.flat())
    if (s.t === 'solid') l.push(...ends(s), ...(it.open && S.hasNet(s) ? S.netOf(s, 1).faces.flat() : []))
    if (s.t === 'mesh') l.push(s.box.map((b) => Math.max(-4, b[0])), s.box.map((b) => Math.min(4, b[1])))
  }
  return [0, 1, 2].map((k) => {
    const v = l.map((p) => p[k])
    const [a, b] = [Math.min(...v), Math.max(...v)]
    return [Math.max(-14, k === 2 && a >= 0 ? 0 : Math.floor(a - 0.5)), Math.min(14, Math.ceil(b + 0.5))]
  })
}
const ends = (s) => {
  if (!s.round) return s.pts
  if (s.round === 'sphere') return [1, -1].flatMap((k) => [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((a) => add(s.F.o, mul(a, k * s.r * s.F.k))))
  return [...S.ring(s.F, s.r, 0, 12), ...(s.round === 'cone' ? S.cornersOf(s) : S.ring(s.F, s.r, s.h, 12))]
}

const inside = (poly, n, p) => {
  for (let i = 0; i < poly.length; i++) if (dot(cross(sub(poly[(i + 1) % poly.length], poly[i]), sub(p, poly[i])), n) < -1e-7) return false
  return true
}
// what stands in front of a place: one test for each thing that covers
function coversOf(scene, G, nets, eye, quick) {
  const walls = []
  for (const it of scene) {
    const s = !it.off && G.get(it.id)
    if (s?.t === 'solid') {
      const net = nets.get(it.id)
      if (net) {
        const fs = net.faces.map((f) => ({ f, n: S.normalOf(f) })).map((x) => ({ ...x, d: dot(x.n, x.f[0]), a: dot(x.n, eye) })).filter((x) => Math.abs(x.a) > 1e-6)
        walls.push((p) => fs.some((x) => {
          const k = (x.d - dot(x.n, p)) / x.a
          return k > 4e-3 && inside(x.f, x.n, add(p, mul(eye, k)))
        }))
      } else walls.push((p) => {
        const r = S.through(s, p, eye)
        return Boolean(r) && r[1] > 4e-3 && r[1] - Math.max(0, r[0]) > 4e-3
      })
    }
    if (s?.t === 'mesh') walls.push(alongLook(s, eye, quick ? 16 : 28))
  }
  return walls
}
// a surface is in the way where one passes from one side of it to the other
function alongLook(s, eye, steps) {
  const [[ax, bx], [ay, by], [az, bz]] = s.box
  return (p) => {
    let far = 30
    for (const [a, b, q, e] of [[ax, bx, p[0], eye[0]], [ay, by, p[1], eye[1]], [az, bz, p[2], eye[2]]]) if (Math.abs(e) > 1e-9) far = Math.min(far, ((e > 0 ? b : a) - q) / e)
    let was = 0
    for (let i = 0; i <= steps; i++) {
      const q = add(p, mul(eye, 0.03 + ((far - 0.03) * i) / steps))
      const g = Math.sign(s.at(q))
      if (!g) continue // on it, or nothing there
      if (was && g !== was && (!s.on || s.on(q))) return true
      was = g
    }
    return false
  }
}

// a line and a ray go on past the places that fix them
export function drawnOf(s) {
  const u = unit(sub(s.b, s.a))
  const far = Math.max(3, 4.5 - len(sub(s.b, s.a)) / 2)
  return [s.kind === 'line' ? add(s.a, mul(u, -far)) : s.a, s.kind === 'line' || s.kind === 'ray' ? add(s.b, mul(u, far)) : s.b]
}

// opt: { G, sel, range, quick, floor, axes }
export function build(scene, view, opt = {}) {
  const G = opt.G || S.solve(scene)
  const cam = camera(view)
  const { to, eye } = cam
  const parts = []
  const live = scene.filter((i) => !i.off && G.get(i.id)).map((it) => ({ it, s: G.get(it.id), c: colorOf(it, G.get(it.id)), on: opt.sel === it.id }))
  const of = (t) => live.filter((x) => x.s.t === t)
  const nets = new Map(of('solid').filter(({ it, s }) => it.open && S.hasNet(s)).map(({ it, s }) => [it.id, S.netOf(s, it.open)]))
  const walls = coversOf(scene, G, nets, eye, opt.quick)
  const hid = (p) => walls.some((w) => w(p))
  const put = (o) => parts.push(o)
  // a line in space, in pieces: what is covered is dashed (behind: 'faint' only makes it pale)
  const line = (pts, o) => {
    if (!walls.length || o.over) return put({ k: 'line', pts: pts.map(to), ...o })
    const runs = []
    if (pts.length === 2) {
      const [a, b] = pts
      const [A, B] = [to(a), to(b)]
      const n = Math.max(6, Math.min(opt.quick ? 24 : 48, Math.ceil(Math.hypot(A[0] - B[0], A[1] - B[1]) / 12)))
      // the very ends touch other faces, so the look is taken just inside them
      const h = (t) => hid(S.lerp(a, b, Math.min(1 - 1e-3, Math.max(1e-3, t))))
      let [from, was] = [0, h(0)]
      for (let i = 1; i <= n; i++) {
        const now = h(i / n)
        if (now === was) continue
        let [lo, hi] = [(i - 1) / n, i / n]
        for (let k = 0; k < 9; k++) {
          const m = (lo + hi) / 2
          if (h(m) === was) lo = m
          else hi = m
        }
        runs.push([was, [S.lerp(a, b, from), S.lerp(a, b, hi)]])
        from = hi
        was = now
      }
      runs.push([was, [S.lerp(a, b, from), b]])
    } else {
      let [run, was] = [[pts[0]], hid(pts[1])]
      for (let i = 1; i < pts.length; i++) {
        const now = i + 1 < pts.length ? hid(pts[i]) : was
        run.push(pts[i])
        if (now === was) continue
        runs.push([was, run])
        run = [pts[i]]
        was = now
      }
      runs.push([was, run])
    }
    const { faint, ...look } = o
    for (const [h, p] of runs) if (p.length > 1) put({ k: 'line', pts: p.map(to), ...look, ...(h && (faint ? { a: (o.a ?? 1) * 0.3 } : { w: (o.w || 1.6) * 0.72, dash: [5, 4], a: (o.a ?? 1) * (o.dim ?? 0.62) })) })
  }
  const fill = (pts, color, a, more) => put({ k: 'fill', pts: pts.map(to), color, a, ...more })
  const word = (at, text, color, more) => text && put({ k: 'text', at, text: String(text), color, size: 18, ...more })
  const arrow = (a, b, color, size) => {
    const [A, B] = [to(a), to(b)]
    const l = Math.hypot(B[0] - A[0], B[1] - A[1])
    if (l < 3) return
    const z = Math.min(size, l * 0.6)
    const u = [((B[0] - A[0]) / l) * z, ((B[1] - A[1]) / l) * z]
    put({ k: 'fill', pts: [B, [B[0] - u[0] - u[1] * 0.38, B[1] - u[1] + u[0] * 0.38], [B[0] - u[0] + u[1] * 0.38, B[1] - u[1] - u[0] * 0.38]], color, a: 1 })
  }

  // ---- the floor, then planes, surfaces and solids from the back to the front
  const range = opt.range || rangeOf(scene, G)
  const [rx, ry] = range
  if (opt.floor !== false && Math.abs(eye[2]) > 0.02) {
    for (let i = rx[0]; i <= rx[1]; i++) put({ k: 'line', pts: [to([i, ry[0], 0]), to([i, ry[1], 0])], color: 'grid', w: 1 })
    for (let i = ry[0]; i <= ry[1]; i++) put({ k: 'line', pts: [to([rx[0], i, 0]), to([rx[1], i, 0])], color: 'grid', w: 1 })
  }
  for (const { it, s, c, on } of of('plane')) {
    const q = S.sheetOf(s)
    fill(q.pts, c, on ? 0.24 : 0.15)
    if (it.name) word(to(S.lerp(q.pts[2], q.centre, 0.12)), it.name, c, { mid: true, it: true })
  }
  const lamp = unit(add(add(mul(cam.right, -0.45), mul(cam.up, 0.75)), mul(eye, 0.6)))
  for (const { s, c, on } of of('mesh')) {
    const m = S.meshOf(s, opt.quick ? 20 : 30)
    const far = m.mid.map((p) => dot(p, eye))
    put({ k: 'mesh', pts: m.pts.map(to), quads: m.quads, order: m.quads.map((_, i) => i).sort((a, b) => far[a] - far[b]), tone: m.n.map((n) => 1 - Math.abs(dot(n, lamp))), color: c, a: on ? 0.38 : 0.32 })
    for (const l of m.lines) line(l, { color: c, w: 0.9, a: 0.6, faint: true })
    for (const l of s.edges || []) line(l, { color: c, w: 1.7, dim: 0.7 })
  }
  const solids = of('solid').map((x) => ({ ...x, z: dot(S.middleOf(x.s), eye) })).sort((a, b) => a.z - b.z)
  for (const { it, s, c, on } of solids) {
    const net = nets.get(it.id)
    const more = on ? 0.05 : 0
    if (net) for (const f of net.faces.map((f) => [dot(f.reduce(add), eye) / f.length, f]).sort((a, b) => a[0] - b[0])) fill(f[1], c, 0.2 + more)
    else if (s.round === 'sphere') put({ k: 'ball', at: to(s.F.o), r: s.r * s.F.k * view.s, color: c, a: 0.34 + more })
    else if (s.round) {
      const base = S.ring(s.F, s.r, 0, 72).slice(1)
      const top = s.round === 'cone' ? S.cornersOf(s).slice(1) : S.ring(s.F, s.r, s.h, 72).slice(1)
      const [a, b] = S.cornersOf(s).map(to)
      // the shade runs across the solid, square to its axis as it is seen
      const l = Math.hypot(b[0] - a[0], b[1] - a[1])
      let u = l > 1 ? [-(b[1] - a[1]) / l, (b[0] - a[0]) / l] : [1, 0]
      if (u[0] < 0 || (Math.abs(u[0]) < 1e-9 && u[1] < 0)) u = [-u[0], -u[1]]
      const R = s.r * s.F.k * view.s
      put({ k: 'fill', pts: hull([...base, ...top].map(to)), color: c, a: 0.3 + more, shade: [[a[0] - u[0] * R, a[1] - u[1] * R], [a[0] + u[0] * R, a[1] + u[1] * R]] })
      if (s.round !== 'cone' && Math.abs(dot(s.F.z, eye)) > 1e-6) fill(dot(s.F.z, eye) > 0 ? top : base, 'paper', 0.3)
    } else for (const [i, f] of s.faces.entries()) {
      const n = s.walls[i][0]
      if (dot(n, eye) > 1e-6) fill(f.map((k) => s.pts[k]), c, 0.1 + more + 0.22 * (1 - Math.max(0, dot(n, lamp))))
    }
  }
  for (const { it, s, c, on } of of('path')) {
    if (it.t === 'cut' && (G.get(it.of)?.t === 'solid' && (scene.find((i) => i.id === it.of)?.off || nets.has(it.of)))) continue
    const cut = it.t === 'cut'
    if (s.closed && s.flat !== false) for (const r of s.runs) fill(r, c, (cut ? 0.34 : 0.14) + (on ? 0.1 : 0))
    const look = { color: c, w: (cut || it.t === 'poly' ? 2.1 : 2.4) + (on ? 0.6 : 0), dim: 0.85 }
    for (const r of s.runs) if (s.corners) for (let i = 1; i < r.length; i++) line([r[i - 1], r[i]], look)
    else line(r, look)
  }

  // ---- axes with their numbers
  if (opt.axes !== false) for (let i = 0; i < 3; i++) {
    const shown = Math.hypot(cam.right[i], cam.up[i])
    if (shown < 0.05) continue
    const [low, high] = range[i]
    const at = (v) => [0, 1, 2].map((k) => (k === i ? v : 0))
    const [a, b] = [at(low), at(high + 0.6)]
    line([a, b], { color: 'axis', w: 1.25, dim: 0.8 })
    arrow(a, b, 'axis', 9)
    const u = [cam.right[i] / shown, -cam.up[i] / shown]
    const B = to(b)
    word(i === 2 ? [B[0] + 13, B[1] + 2] : [B[0] + u[0] * 14, B[1] + u[1] * 14], 'xyz'[i], 'ink', { it: true, mid: true, axis: true })
    const px = shown * view.s
    const step = px >= 24 ? 1 : px >= 12 ? 2 : px >= 5 ? 5 : 0
    if (!step) continue
    // the numbers stand on the outer side of their axis; one inside a solid would only cover the drawing
    const side = Math.abs(u[0]) < 0.1 ? [-1, 0] : [-u[1] * Math.sign(u[0]), Math.abs(u[0])]
    for (let k = Math.ceil(low / step) * step; k <= high; k += step) {
      if (!k || hid(at(k))) continue
      const P = to(at(k))
      put({ k: 'line', pts: [P, [P[0] + side[0] * 5, P[1] + side[1] * 5]], color: 'axis', w: 1.1 })
      put({ k: 'text', at: [P[0] + side[0] * 14, P[1] + side[1] * 14], text: S.num(k), color: 'num', size: 12.5, mid: true, soft: true })
    }
  }

  // ---- the edges of solids, their names and sizes
  const alone = walls.length < 2
  for (const { it, s, c, on } of solids) {
    const look = { color: c === 'blue' ? 'ink' : c, w: on ? 2.1 : 1.7 }
    const net = nets.get(it.id)
    if (net) {
      for (const l of net.lines) if (l.length < 14 && !net.soft) for (let i = 1; i < l.length; i++) line([l[i - 1], l[i]], look)
      else line(l, look)
      continue
    }
    if (s.round === 'sphere') {
      const C = to(s.F.o)
      const R = s.r * s.F.k
      put({ k: 'line', pts: Array.from({ length: 121 }, (_, i) => [C[0] + R * view.s * Math.cos((i * Math.PI) / 60), C[1] + R * view.s * Math.sin((i * Math.PI) / 60)]), ...look })
      if (Math.abs(eye[2]) < 0.995) line(S.ring({ o: s.F.o, x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1], k: 1 }, R * 0.9995), { ...look, w: 1.2, dim: 0.7 })
    } else if (s.round) {
      line(S.ring(s.F, s.r), look)
      if (s.round === 'cylinder') line(S.ring(s.F, s.r, s.h), look)
      // the two lines where the wall turns away
      const e = [dot(eye, s.F.x), dot(eye, s.F.y), dot(eye, s.F.z)]
      const flat = Math.hypot(e[0], e[1])
      const k = s.round === 'cone' ? (-s.r * e[2]) / (s.h * flat) : 0
      if (flat > 1e-3 && Math.abs(k) < 1) for (const q of [1, -1]) {
        const g = Math.atan2(e[1], e[0]) + q * Math.acos(k)
        const p = (r, z) => add(s.F.o, add(add(mul(s.F.x, s.F.k * r * Math.cos(g)), mul(s.F.y, s.F.k * r * Math.sin(g))), mul(s.F.z, s.F.k * z)))
        line([p(s.r, 0), p(s.round === 'cone' ? 0 : s.r, s.h)], { ...look, over: alone })
      }
    } else for (const [a, b] of s.edges) line([s.pts[a], s.pts[b]], look)
    const m = to(S.middleOf(s))
    if (s.names) S.cornersOf(s).forEach((p, i) => {
      const q = to(p)
      const l = Math.hypot(q[0] - m[0], q[1] - m[1]) || 1
      word([q[0] + ((q[0] - m[0]) / l) * 15, q[1] + ((q[1] - m[1]) / l) * 15], s.names[i], 'ink', { it: true, mid: true })
    })
    if (it.m) {
      const x = Math.max(...ends(s).map((p) => to(p)[0]), s.round === 'sphere' ? m[0] + s.r * s.F.k * view.s : -Infinity) + 16
      const pi = s.round ? S.inPi(S.volumeOf(s)) : ''
      word([x, m[1] - 11], `V = ${pi ? `${pi} ≈ ` : ''}${S.num(S.volumeOf(s))}`, 'ink', { size: 17 })
      word([x, m[1] + 11], `A = ${S.num(S.surfaceOf(s))}`, 'ink', { size: 17 })
    }
    if (it.name) word([m[0], m[1]], it.name, c, { mid: true, back: true, it: true })
  }

  // ---- lines, angles and points on top
  for (const { it, s, c, on } of of('line')) {
    const [a, b] = drawnOf(s)
    line([a, b], { color: c, w: (s.gap ? 1.8 : 2.1) + (on ? 0.7 : 0), dim: 0.85, ...(it.dash && { dash: [7, 5] }) })
    if (s.kind === 'vector') arrow(a, b, c, 13)
    if (it.steps) stepsOf(s.a, s.b)
    const size = (it.m || s.gap) && S.num(len(sub(s.b, s.a)))
    if (!size && !it.name) continue
    const [A, B] = [to(s.a), to(s.b)]
    const l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1
    const k = (B[0] - A[0]) / l > 0 ? -1 : 1
    word([(A[0] + B[0]) / 2 - (k * (B[1] - A[1]) / l) * 15, (A[1] + B[1]) / 2 + (k * (B[0] - A[0]) / l) * 15], [it.name, size].filter(Boolean).join(' = '), c, { size: 17, mid: true, back: true, it: !size })
  }
  for (const { it, s, c } of of('angle')) {
    const g = (s.deg * Math.PI) / 180
    const w = unit(sub(s.b, mul(s.a, dot(s.a, s.b))))
    const r = Math.min(0.9, s.r || 0.9)
    const at = (t, k = r) => add(s.v, add(mul(s.a, k * Math.cos(t)), mul(w, k * Math.sin(t))))
    const arc = Math.abs(s.deg - 90) < 1e-6 ? [at(0, r * 0.6), at(g / 2, r * 0.6 * Math.SQRT2), at(g, r * 0.6)] : Array.from({ length: 25 }, (_, i) => at((g * i) / 24))
    fill([s.v, ...arc], c, 0.16)
    put({ k: 'line', pts: arc.map(to), color: c, w: 1.8 })
    // between two things that have no corner there, the sides are drawn too
    if (it.of) for (const v of [s.a, s.b]) put({ k: 'line', pts: [s.v, add(s.v, mul(v, 1.5))].map(to), color: c, w: 1.3 })
    word(to(at(g / 2, r * 1.55)), `${it.name ? `${it.name} = ` : ''}${S.num(s.deg)}°`, c, { size: 16, mid: true, back: true })
  }
  for (const { it, s, c } of of('path')) {
    const at = s.centre || mul(s.runs[0].reduce(add), 1 / s.runs[0].length)
    if (it.m && s.area && !nets.has(it.of)) word(to(at), `${it.name ? `${it.name} = ` : ''}${S.num(s.area)}`, c, { mid: true, back: true })
    else if (it.name) {
      const [q, m] = [to(s.runs[0][Math.floor(s.runs[0].length / 6)]), to(at)]
      const l = Math.hypot(q[0] - m[0], q[1] - m[1]) || 1
      word([q[0] + ((q[0] - m[0]) / l) * 14, q[1] + ((q[1] - m[1]) / l) * 14], it.name, c, { mid: true, it: true, back: true })
    }
  }
  for (const { it, s, c } of of('mesh')) {
    const top = to([s.box[0][1] * 0.8, 0, s.box[2][1] * 0.6])
    if (it.m && s.volume) word([Math.max(...(s.edges || []).flat().map((p) => to(p)[0])) + 14, to([0, 0, 0])[1]], `V = ${S.inPi(s.volume) || ''}${S.inPi(s.volume) ? ' ≈ ' : ''}${S.num(s.volume)}`, 'ink', { size: 17 })
    if (it.name) word(top, it.name, c, { mid: true, it: true, back: true })
  }
  function stepsOf(a, b) { // along x, then y, then z
    const [p, q] = [[b[0], a[1], a[2]], [b[0], b[1], a[2]]]
    for (const [u, v, c, k] of [[a, p, 'blue', 0], [p, q, 'green', 1], [q, b, 'violet', 2]]) {
      if (S.len(sub(v, u)) < 1e-6) continue
      put({ k: 'line', pts: [to(u), to(v)], color: c, w: 1.7, dash: [6, 4] })
      const m = to(S.mid(u, v))
      word([m[0] + 10, m[1] + 12], S.num(v[k] - u[k]), c, { size: 15, mid: true, back: true })
    }
  }
  for (const { it, s, c, on } of of('point')) {
    if (it.drop || (on && it.p)) {
      const f = [s.p[0], s.p[1], 0]
      put({ k: 'line', pts: [to(s.p), to(f)], color: 'axis', w: 1.2, dash: [3, 4] })
      put({ k: 'line', pts: [to([s.p[0], 0, 0]), to(f), to([0, s.p[1], 0])], color: 'axis', w: 1.2, dash: [3, 4] })
    }
    const q = to(s.p)
    put({ k: 'dot', at: q, r: on ? 6 : 4.6, color: c, ring: on })
    word([q[0] + 9, q[1] - 11], [it.name, it.xyz && S.coords(s.p)].filter(Boolean).join(' '), 'ink', { it: !it.xyz, back: true })
  }
  for (const { it, s, c } of of('text')) word(to(s.p), it.s, c, { mid: true, back: true, size: 17 })
  return parts
}
export function hull(p) {
  const l = [...p].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const half = (list) => {
    const h = []
    for (const q of list) {
      while (h.length > 1 && (h.at(-1)[0] - h.at(-2)[0]) * (q[1] - h.at(-2)[1]) - (h.at(-1)[1] - h.at(-2)[1]) * (q[0] - h.at(-2)[0]) <= 0) h.pop()
      h.push(q)
    }
    h.pop()
    return h
  }
  return [...half(l), ...half([...l].reverse())]
}

// ---------------------------------------------------------------- the size of a drawing
const wide = (o) => (isFormula(o.text) ? measure(o.text, o.size).w : o.text.length * o.size * 0.52)
export function boxOf(parts) {
  let [a, b, c, d] = [Infinity, Infinity, -Infinity, -Infinity]
  const see = (x, y) => {
    a = Math.min(a, x)
    b = Math.min(b, y)
    c = Math.max(c, x)
    d = Math.max(d, y)
  }
  for (const o of parts) {
    // (a surface also has places above what is drawn of it)
    if (o.quads) for (const q of o.quads) for (const i of q) see(o.pts[i][0], o.pts[i][1])
    else if (o.pts) for (const p of o.pts) see(p[0], p[1])
    else if (o.k === 'text') for (const k of o.mid ? [-0.5, 0.5] : [0, 1]) for (const h of [-0.6, 0.6]) see(o.at[0] + k * wide(o), o.at[1] + h * o.size)
    else for (const k of [-1, 1]) see(o.at[0] + k * o.r, o.at[1] + k * o.r)
  }
  return [a, b, c, d]
}
// the view that shows everything within w × h pixels, and the box it takes. big: the most pixels to a unit
export function framed(scene, { yaw, pitch }, w, h, { big = 48, ...opt } = {}) {
  let v = { yaw, pitch, s: big, x: 0, y: 0 }
  let box = boxOf(build(scene, v, opt))
  // texts keep their size, so it takes a second look
  for (let i = 0; i < 3 && (box[2] - box[0] > w || box[3] - box[1] > h); i++) {
    v = { ...v, s: Math.max(4, v.s * Math.min(w / (box[2] - box[0]), h / (box[3] - box[1])) * 0.99) }
    box = boxOf(build(scene, v, opt))
  }
  return { view: { ...v, x: -box[0], y: -box[1] }, w: box[2] - box[0], h: box[3] - box[1] }
}

// ---------------------------------------------------------------- the pen of the answer
export const TONES = 10
const toneOf = (t) => Math.min(TONES - 1, Math.floor(t * TONES))
// the pieces of a surface in their order, those of one shade together
export function runsOf(o) {
  const runs = []
  for (const i of o.order) {
    const t = toneOf(o.tone[i])
    if (runs.at(-1)?.t === t) runs.at(-1).q.push(o.quads[i])
    else runs.push({ t, q: [o.quads[i]] })
  }
  return runs
}
export const shadeOf = (o, t) => o.a + (0.42 * (t + 0.5)) / TONES
export const SHADE = [[0, 0.75], [0.32, 0.32], [1, 1.15]]
export const BALL = [[0, 0.18], [0.7, 0.75], [1, 1.2]]
// words(text, x, y, { size, anchor, italic, color, halo }): how the figure writes a label (public/figure.js)
export function toSvg(parts, words, numbers) {
  const f = (v) => String(Math.round(v * 10) / 10)
  const d = (p, z) => `M${p.map((q) => `${f(q[0])} ${f(q[1])}`).join('L')}${z ? 'Z' : ''}`
  // the pieces of a surface are many and small: from corner to corner that is half as long
  const steps = (p) => {
    const q = p.map((c) => c.map((v) => Math.round(v * 10)))
    return `M${q[0][0] / 10} ${q[0][1] / 10}l${q.slice(1).map((c, i) => `${(c[0] - q[i][0]) / 10} ${(c[1] - q[i][1]) / 10}`).join(' ')}z`
  }
  let [defs, id] = ['', 0]
  const stops = (list, c, a) => list.map(([at, k]) => `<stop offset="${at}" stop-color="${c}" stop-opacity="${Math.min(1, a * k).toFixed(2)}"/>`).join('')
  const s = parts.map((o) => {
    const c = LIGHT[o.color] || LIGHT.ink
    if (o.k === 'fill') {
      if (!o.shade) return `<path d="${d(o.pts, 1)}" fill="${c}" fill-opacity="${o.a.toFixed(2)}"/>`
      const [p, q] = o.shade
      defs += `<linearGradient id="sg${++id}" gradientUnits="userSpaceOnUse" x1="${f(p[0])}" y1="${f(p[1])}" x2="${f(q[0])}" y2="${f(q[1])}">${stops(SHADE, c, o.a)}</linearGradient>`
      return `<path d="${d(o.pts, 1)}" fill="url(#sg${id})"/>`
    }
    if (o.k === 'mesh') return runsOf(o).map((r) => `<path d="${r.q.map((q) => steps(q.map((i) => o.pts[i]))).join('')}" fill="${c}" fill-opacity="${shadeOf(o, r.t).toFixed(2)}"/>`).join('')
    if (o.k === 'line') return `<path d="${d(o.pts)}" fill="none" stroke="${c}" stroke-width="${f(o.w || 1.6)}" stroke-linecap="round" stroke-linejoin="round"${o.a < 1 ? ` stroke-opacity="${o.a.toFixed(2)}"` : ''}${o.dash ? ` stroke-dasharray="${o.dash.join(' ')}"` : ''}/>`
    if (o.k === 'ball') {
      defs += `<radialGradient id="sg${++id}" cx=".5" cy=".5" r=".5" fx=".33" fy=".3">${stops(BALL, c, o.a)}</radialGradient>`
      return `<circle cx="${f(o.at[0])}" cy="${f(o.at[1])}" r="${f(o.r)}" fill="url(#sg${id})"/>`
    }
    if (o.k === 'dot') return `<circle cx="${f(o.at[0])}" cy="${f(o.at[1])}" r="${o.r}" fill="${c}"/>`
    if (o.soft) return numbers(o.text, o.at[0], o.at[1], { size: o.size, color: c, halo: true })
    return words(o.text, o.at[0], o.at[1], { size: o.size, anchor: o.mid ? 'middle' : 'start', italic: Boolean(o.it), color: c, halo: Boolean(o.back) })
  })
  return `${defs ? `<defs>${defs}</defs>` : ''}${s.join('')}`
}
