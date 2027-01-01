// What is under the pointer in the 3D builder (public/spaceui.js): a place that catches it, an edge or a line, a face or
// a plane, a whole thing. In pixels of the paper; no DOM. A pick is { ref, kind, s, p }: how the scene names it
// (public/space.js), what it is, its shape, and for a place where it stands.

import * as S from './space.js'
import { camera, drawnOf, hull } from './spacedraw.js'

const { add, sub, mul, dot } = S
const far = (p, a, b) => {
  const d = [b[0] - a[0], b[1] - a[1]]
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2 || 1)))
  return Math.hypot(p[0] - a[0] - d[0] * t, p[1] - a[1] - d[1] * t)
}
const within = (q, l) => {
  let c = false
  for (let i = 0, j = l.length - 1; i < l.length; j = i++) if (l[i][1] > q[1] !== l[j][1] > q[1] && q[0] < ((l[j][0] - l[i][0]) * (q[1] - l[i][1])) / (l[j][1] - l[i][1]) + l[i][0]) c = !c
  return c
}
const along = (q, run) => run.reduce((m, p, i) => (i ? Math.min(m, far(q, run[i - 1], p)) : m), Infinity)
export const grid = (v) => Math.round(v * 2) / 2 + 0

// the place on the line a + t·axis that lies nearest under the pointer
export function onAxis(view, a, axis, X, Y) {
  const { to } = camera(view)
  const [A, B] = [to(a), to(add(a, axis))]
  const d = [B[0] - A[0], B[1] - A[1]]
  const q = d[0] ** 2 + d[1] ** 2
  return q < 1 ? a : add(a, mul(axis, ((X - A[0]) * d[0] + (Y - A[1]) * d[1]) / q))
}
// the place at the height z; seen from the side that has no answer, and the upright plane through the origin is meant
export function onLevel(view, z, X, Y) {
  const { eye, from } = camera(view)
  const q = from(X, Y)
  if (Math.abs(eye[2]) > 0.12) return add(q, mul(eye, (z - q[2]) / eye[2]))
  const k = dot(q, [eye[0], eye[1], 0])
  return [q[0] - eye[0] * k, q[1] - eye[1] * k, q[2]]
}

export function picker(scene, G, view) {
  const { to, eye, from } = camera(view)
  const live = scene.filter((it) => !it.off && G.get(it.id)).map((it) => ({ it, s: G.get(it.id) }))
  // how near to the eye the skin of a thing stands under the pointer, or null
  function depthAt({ it, s }, X, Y) {
    const p = from(X, Y)
    if (s.t === 'solid') {
      const net = it.open && S.hasNet(s) && S.netOf(s, it.open)
      if (net) return net.faces.some((f) => within([X, Y], f.map(to))) ? dot(S.middleOf(s), eye) : null
      const r = S.through(s, p, eye)
      return r && r[1]
    }
    if (s.t === 'plane') return Math.abs(dot(s.n, eye)) > 0.02 && within([X, Y], S.sheetOf(s).pts.map(to)) ? (s.d - dot(s.n, p)) / dot(s.n, eye) : null
    if (s.t === 'path') {
      if (s.runs.some((r) => along([X, Y], r.map(to)) < 8)) return dot(s.runs[0][0], eye)
      return s.closed && s.flat !== false && s.runs.some((r) => within([X, Y], r.map(to))) ? dot(s.runs[0][0], eye) : null
    }
    if (s.t === 'mesh') { // along the look, until the surface is crossed
      let was = 0
      for (let k = 16; k > -16; k -= 0.15) {
        const q = add(p, mul(eye, k))
        const g = s.box.every(([a, b], i) => q[i] >= a && q[i] <= b) ? Math.sign(s.at(q)) : 0
        if (!g) was = 0
        else if (was && g !== was && (!s.on || s.on(q))) return k
        else was = g
      }
    }
    return null
  }
  const front = (list, X, Y) => {
    let best = null
    for (const x of list) {
      const z = depthAt(x, X, Y)
      if (z !== null && (!best || z > best.z)) best = { ref: x.it.id, kind: x.s.t, s: x.s, z, p: add(from(X, Y), mul(eye, z)) }
    }
    return best
  }

  // a point, a corner, the end of a line; quarters: also the middle and the quarters of edges
  function place(X, Y, { quarters = false, near = 15 } = {}) {
    let best = null
    const look = (p, ref, bonus) => {
      const q = to(p)
      const d = Math.hypot(q[0] - X, q[1] - Y) - bonus
      const z = dot(p, eye)
      if (d < near - 0.5 || (best && Math.abs(d - near) <= 0.5 && z > best.z)) {
        near = d
        best = { ref, kind: 'place', p, z }
      }
    }
    for (const { it, s } of live) {
      if (s.t === 'point') look(s.p, it.id, 3)
      if ((s.t === 'solid' && it.open) || !['solid', 'line', 'path'].includes(s.t)) continue
      S.spotsOf(s).forEach((p, k) => look(p, [it.id, k], 2))
      if (quarters && !(s.t === 'line' && s.kind === 'line')) for (let e = 0; e < S.edgesOf(s); e++) for (const u of [0.25, 0.5, 0.75]) look(S.lerp(...S.edgeOf(s, e), u), [it.id, 'e', e, u], u === 0.5 ? 1 : -4)
    }
    return best
  }
  // an edge, a line or an axis
  function line(X, Y) {
    let best = null
    let near = 9
    const look = (a, b, pick) => {
      const d = far([X, Y], to(a), to(b))
      const z = dot(S.mid(a, b), eye)
      if (d < near - 0.5 || (best && Math.abs(d - near) <= 0.5 && z > best.z)) {
        near = d
        best = { ...pick, kind: 'line', z }
      }
    }
    for (const { it, s } of live) {
      if (s.t === 'line') look(...drawnOf(s), { ref: it.id, s })
      else if (!it.open) for (let e = 0; e < S.edgesOf(s); e++) {
        const [a, b] = S.edgeOf(s, e)
        look(a, b, { ref: [it.id, 'e', e], s: { t: 'line', a, b, kind: 'segment' } })
      }
    }
    if (best) return best
    near = 7
    for (const k of ['x', 'y', 'z']) {
      const s = G.thing(k)
      look([0, 0, 0], mul(s.b, 5), { ref: k, s })
    }
    return best
  }
  // the face of a solid that is seen, a plane, the floor
  function plane(X, Y) {
    let best = null
    const see = (ref, s, z) => {
      if (!best || z > best.z) best = { ref, kind: 'plane', s, z }
    }
    const p = from(X, Y)
    for (const { it, s } of live) {
      if (s.t !== 'solid' && s.t !== 'path') continue
      const n = s.t === 'path' ? 1 : s.round ? (s.round === 'sphere' ? 0 : s.round === 'cone' ? 1 : 2) : s.faces.length
      for (let k = 0; k < n && !it.open; k++) {
        const f = S.faceOf(s, k)
        if (!f || (s.t === 'solid' && dot(f.n, eye) * (s.round && !k ? -1 : 1) < 1e-6)) continue
        const l = s.round ? S.ring(s.F, s.r, k * s.h, 40) : f.about
        if (within([X, Y], l.map(to))) see([it.id, 'f', k], f, (f.d - dot(f.n, p)) / dot(f.n, eye))
      }
    }
    if (best) return best
    const q = front(live.filter((x) => x.s.t === 'plane'), X, Y)
    if (q) return q
    const f = onLevel(view, 0, X, Y)
    return eye[2] > 0.12 && Math.max(Math.abs(f[0]), Math.abs(f[1])) < 7 ? { ref: 'xy', kind: 'plane', s: G.thing('xy') } : null
  }
  // a whole thing. What is small goes before what is large, and a solid before the plane that cuts it.
  function any(X, Y, only = () => true) {
    const ok = live.filter((x) => only(x.s, x.it))
    for (const { it, s } of ok) if (s.t === 'point' && Math.hypot(to(s.p)[0] - X, to(s.p)[1] - Y) < 13) return { ref: it.id, kind: 'point', s }
    for (const { it, s } of ok) if (s.t === 'text' || s.t === 'angle') {
      const q = to(s.t === 'text' ? s.p : add(s.v, mul(S.unit(add(s.a, s.b)), Math.min(0.9, s.r || 0.9))))
      if (Math.abs(q[0] - X) < (s.t === 'text' ? 8 + 4.5 * it.s.length : 22) && Math.abs(q[1] - Y) < 15) return { ref: it.id, kind: s.t, s }
    }
    let best = null
    let near = 9
    for (const { it, s } of ok) if (s.t === 'line') {
      const d = far([X, Y], ...drawnOf(s).map(to))
      if (d < near) (near = d), (best = { ref: it.id, kind: 'line', s })
    }
    if (best) return best
    for (const t of ['path', 'solid', 'plane', 'mesh']) {
      const f = front(ok.filter((x) => x.s.t === t), X, Y)
      if (f) return f
    }
    return null
  }
  return { place, line, plane, any }
}

// how a pick is lit: parts for the pen of the paper (public/spacepaper.js)
export function lit(s, view) {
  const { to, right, up } = camera(view)
  const color = 'blue'
  const line = (l) => ({ k: 'line', pts: l.map(to), color, w: 4.5, a: 0.55 })
  const area = (l) => ({ k: 'fill', pts: l.map(to), color, a: 0.2 })
  if (s.t === 'line') return [line(drawnOf(s))]
  if (s.t === 'plane') return [area(s.face ? s.about : s.about.length || s.d ? S.sheetOf(s).pts : [[-5, -5, 0], [5, -5, 0], [5, 5, 0], [-5, 5, 0]])]
  if (s.t === 'path') return s.runs.map(line)
  if (s.t === 'solid') {
    const l = !s.round ? s.pts : s.round === 'sphere' ? Array.from({ length: 48 }, (_, i) => add(s.F.o, mul(add(mul(right, Math.cos((i * Math.PI) / 24)), mul(up, Math.sin((i * Math.PI) / 24))), s.r * s.F.k))) : [...S.ring(s.F, s.r, 0, 48), ...(s.round === 'cone' ? S.cornersOf(s) : S.ring(s.F, s.r, s.h, 48))]
    const h = hull(l.map(to))
    return [{ k: 'line', pts: [...h, h[0]], color, w: 4.5, a: 0.55 }]
  }
  if (s.t === 'mesh') return (s.edges || S.meshOf(s, 20).lines.filter((_, i) => i % 3 === 0)).map((l) => ({ ...line(l), w: 2.4 }))
  return []
}
