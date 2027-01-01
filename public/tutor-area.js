// What the picture of an integral is made of (the "area" part of Desq AI, drawn in public/tutor.js). Pure: tested in Node.

// the area between f and g (g = 0: the axis) from a to b, cut where the curves cross: [{ above, pts: [[x, f, g], ...] }]
export function pieces(f, g, a, b, n = 320) {
  const out = []
  let run = null
  let last = null
  for (let i = 0; i <= n; i++) {
    const x = a + ((b - a) * i) / n
    const p = [x, f(x), g(x)]
    if (!Number.isFinite(p[1]) || !Number.isFinite(p[2])) {
      run = last = null
      continue
    }
    const d = p[1] - p[2]
    if (!run) out.push((run = { above: d >= 0, pts: [], side: 0 }))
    const side = Math.sign(d)
    if (side && run.side && side !== run.side) {
      // the crossing itself, on the straight line between the two points
      const was = last[1] - last[2]
      const at = last.map((v, k) => v + (was / (was - d)) * (p[k] - v))
      run.pts.push(at)
      out.push((run = { above: d > 0, pts: [at], side }))
    } else if (side) (run.side = side), (run.above = d > 0)
    run.pts.push(p)
    last = p
  }
  return out.filter((r) => r.pts.length > 1).map(({ above, pts }) => ({ above, pts }))
}

// n bars from a to b between the curve and the axis: sure is the height every point of the strip reaches, may the height
// that some point reaches. The integral lies between the two sums, and the bars close in on it as n grows.
export function bars(f, a, b, n) {
  const out = []
  const w = (b - a) / n
  for (let i = 0; i < n; i++) {
    let lo = Infinity
    let hi = -Infinity
    for (let k = 0; k <= 24; k++) {
      const y = f(a + w * (i + k / 24))
      if (!Number.isFinite(y)) continue
      lo = Math.min(lo, y)
      hi = Math.max(hi, y)
    }
    if (lo <= hi) out.push({ x: a + w * i, w, lo, hi, sure: lo > 0 ? lo : hi < 0 ? hi : 0 })
  }
  return out
}
