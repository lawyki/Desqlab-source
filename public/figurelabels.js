// Where the label of a thing in a figure stands (public/figure.js): of the places around it the first one where the label
// covers nothing. What is in its way is read from the SVG that was drawn, so whatever new thing is drawn counts too.
// No DOM.

const MOST = 8000 // pieces of line looked at in one figure: /figure.svg is open to everybody
const LONG = 400000 // letters of SVG read for it
const num = (s, k, d = 0) => {
  const m = s.match(new RegExp(`(?:^|\\s)${k}="([^"]*)"`))
  return m ? (Number.isNaN(Number(m[1])) ? d : Number(m[1])) : d
}
const word = (s, k) => s.match(new RegExp(`(?:^|\\s)${k}="([^"]*)"`))?.[1]

// [a, b, c, d, e, f] as in SVG
const times = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]]
const at = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]
function moved(m, text) {
  for (const [, k, list] of String(text || '').matchAll(/(translate|rotate|scale)\(([^)]*)\)/g)) {
    const [a, b = 0, c = 0] = list.trim().split(/[\s,]+/).map(Number)
    if (k === 'translate') m = times(m, [1, 0, 0, 1, a, b])
    else if (k === 'scale') m = times(m, [a, 0, 0, a, 0, 0])
    else {
      const [s, t] = [Math.sin((a * Math.PI) / 180), Math.cos((a * Math.PI) / 180)]
      m = times(times(times(m, [1, 0, 0, 1, b, c]), [t, s, -s, t, 0, 0]), [1, 0, 0, 1, -b, -c])
    }
  }
  return m
}
// the points of an arc after its first one
function arc([x1, y1], [rx, ry, , big, sweep, x2, y2]) {
  if (!rx || !ry || (x1 === x2 && y1 === y2)) return [[x2, y2]]
  const [dx, dy] = [(x1 - x2) / 2 / rx, (y1 - y2) / 2 / ry]
  const q = dx * dx + dy * dy
  const k = q > 1 ? Math.sqrt(q) : 1
  const c = (big === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (k * k) / q - 1))
  const [cx, cy] = [(x1 + x2) / 2 + c * dy * rx, (y1 + y2) / 2 - c * dx * ry]
  const [a, b] = [Math.atan2((y1 - cy) / ry, (x1 - cx) / rx), Math.atan2((y2 - cy) / ry, (x2 - cx) / rx)]
  let by = b - a
  if (sweep && by < 0) by += 2 * Math.PI
  if (!sweep && by > 0) by -= 2 * Math.PI
  const n = Math.max(2, Math.ceil(Math.abs(by) / 0.4))
  return Array.from({ length: n }, (_, i) => [cx + k * rx * Math.cos(a + (by * (i + 1)) / n), cy + k * ry * Math.sin(a + (by * (i + 1)) / n)])
}
const SIZE = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, A: 7 }
// a path as lists of points
function linesOf(d) {
  const out = []
  let [p, first, line] = [[0, 0], [0, 0], null]
  const go = (q) => {
    if (!line) out.push((line = [p]))
    line.push(q)
    p = q
  }
  for (const [, c, rest] of d.matchAll(/([MLHVCSQAZmlhvcsqaz])([^MLHVCSQAZmlhvcsqaz]*)/g)) {
    const k = c.toUpperCase()
    if (k === 'Z') {
      go(first)
      line = null
      continue
    }
    const v = (rest.match(/-?\d*\.?\d+/g) || []).map(Number)
    for (let i = 0; i + SIZE[k] <= v.length; i += SIZE[k]) {
      const own = v.slice(i, i + SIZE[k])
      if (c !== k) for (let j = k === 'A' ? 5 : 0; j < own.length; j++) own[j] += p[k === 'V' ? 1 : k === 'H' ? 0 : k === 'A' ? j - 5 : j % 2]
      if (k === 'M' && !i) (p = first = own), (line = null)
      else if (k === 'H') go([own[0], p[1]])
      else if (k === 'V') go([p[0], own[0]])
      else if (k === 'A') arc(p, own).forEach(go)
      else if (k === 'C' || k === 'Q' || k === 'S') {
        const a = p
        const [b, e] = [own.slice(0, 2), own.slice(-2)]
        const c2 = k === 'C' ? own.slice(2, 4) : b
        for (let n = 1; n <= 6; n++) {
          const [t, u] = [n / 6, 1 - n / 6]
          go([0, 1].map((j) => (k === 'Q' ? u * u * a[j] + 2 * u * t * b[j] + t * t * e[j] : u * u * u * a[j] + 3 * u * u * t * b[j] + 3 * u * t * t * c2[j] + t * t * t * e[j])))
        }
      } else go(own)
    }
  }
  return out
}
// What a piece of SVG puts on the paper: { lines: [x1, y1, x2, y2], words: [left, top, right, bottom] }. White paper,
// pale squares and a shade without an edge are in nobody's way.
function read(svg) {
  const [lines, words] = [[], []]
  const stack = [[1, 0, 0, 1, 0, 0]]
  const join = (m, pts) => {
    const q = pts.map((p) => at(m, ...p))
    for (let k = 1; k < q.length && lines.length < MOST; k++) lines.push([...q[k - 1], ...q[k]])
  }
  for (const [, letters, text, end, tag = 'text', s = letters] of svg.matchAll(/<text\b([^>]*)>([\s\S]*?)<\/text>|<(\/?)(g|path|line|circle|ellipse|rect)\b([^>]*)>/g)) {
    if (tag === 'g') {
      if (end) stack.length > 1 && stack.pop()
      else stack.push(moved(stack.at(-1), word(s, 'transform')))
      continue
    }
    const m = moved(stack.at(-1), word(s, 'transform'))
    if (tag === 'text') {
      const plain = (text || '').replace(/<[^>]*>/g, '').replace(/&\w+;/g, 'x')
      const size = num(s, 'font-size', 14)
      const w = plain.length * size * 0.5
      const [x, y] = at(m, num(s, 'x'), num(s, 'y'))
      const l = x - ({ middle: w / 2, end: w }[word(s, 'text-anchor')] || 0)
      const mid = word(s, 'dominant-baseline') ? y : y - size * 0.3
      if (w) words.push([l, mid - size * 0.42, l + w, mid + size * 0.45])
      continue
    }
    const pen = word(s, 'stroke')
    if (num(s, 'opacity', 1) === 0 || (pen || word(s, 'fill') || '') === 'none' || /^(transparent|#fff(fff)?|#e9edf4|#cdd5e1|#d9dee8)$/.test(pen || word(s, 'fill') || '')) continue
    if (tag === 'path') linesOf(word(s, 'd') || '').forEach((l) => join(m, l))
    else if (tag === 'line') join(m, [[num(s, 'x1'), num(s, 'y1')], [num(s, 'x2'), num(s, 'y2')]])
    else if (tag === 'rect') {
      const [x, y, w, h] = ['x', 'y', 'width', 'height'].map((k) => num(s, k))
      join(m, [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]])
    } else {
      const [x, y, rx, ry] = [num(s, 'cx'), num(s, 'cy'), num(s, 'rx', num(s, 'r')), num(s, 'ry', num(s, 'r'))]
      join(m, Array.from({ length: 25 }, (_, k) => [x + rx * Math.cos((k * Math.PI) / 12), y + ry * Math.sin((k * Math.PI) / 12)]))
    }
  }
  return { lines, words }
}
// (while one thing is pulled all the others are as they were)
const known = new Map()
export function inkOf(bodies) {
  const out = { lines: [], words: [] }
  let long = 0
  for (const b of bodies) {
    if ((long += b.length) > LONG || out.lines.length > MOST) break
    let q = known.get(b)
    if (!q) {
      q = read(b)
      if (known.size > 400) known.clear()
      if (b.length < 20000) known.set(b, q)
    }
    out.lines.push(...q.lines)
    out.words.push(...q.words)
  }
  return out
}

// how much of the line from (x, y) to (p, q) lies in a box
function inside([x, y, p, q], [l, t, r, b]) {
  if ((x < l && p < l) || (x > r && p > r) || (y < t && q < t) || (y > b && q > b)) return 0
  let [lo, hi] = [0, 1]
  for (const [d, a, z] of [[p - x, l - x, r - x], [q - y, t - y, b - y]]) {
    if (Math.abs(d) < 1e-9) {
      if (a > 0 || z < 0) return 0
      continue
    }
    lo = Math.max(lo, Math.min(a / d, z / d))
    hi = Math.min(hi, Math.max(a / d, z / d))
  }
  return hi > lo ? (hi - lo) * Math.hypot(p - x, q - y) : 0
}
// The place for a label of the size { w, up, down } (pixels, around its middle). spots: [x, y] in the order they are
// liked; ink: from inkOf; taken: boxes of labels that stand already, which get this one too; bad(x, y): more that is in the
// way there; page: what is seen of the paper, or null. Where no place is free, the one that covers least.
export function placeLabel(spots, { w, up, down }, ink, taken, { bad = () => false, page = null } = {}) {
  const box = ([x, y], e = 0) => [x - w / 2 - e, y - up - e, x + w / 2 + e, y + down + e]
  const all = spots.map((p) => box(p, 2))
  const reach = [0, 1, 2, 3].map((k) => (k < 2 ? Math.min : Math.max)(...all.map((q) => q[k])))
  const meets = (p, q) => p[0] < q[2] && p[2] > q[0] && p[1] < q[3] && p[3] > q[1]
  const near = ink.lines.filter((l) => inside(l, reach))
  const texts = [...ink.words, ...taken].filter((q) => meets(q, reach))
  let best = null
  spots.forEach((p, k) => {
    const q = box(p, 1)
    let cost = k * 0.01
    if (page && (q[0] < page[0] || q[1] < page[1] || q[2] > page[0] + page[2] || q[3] > page[1] + page[3])) cost += 80
    if (bad(...p)) cost += 14
    for (const o of texts) if (meets(q, o)) cost += 25
    if (best && cost >= best.cost) return
    let over = 0
    for (const l of near) over += inside(l, q)
    if (over > 1) cost += 5 + over
    if (!best || cost < best.cost) best = { cost, p, q }
  })
  taken.push(best.q)
  return best.p
}
export const boxAt = ([x, y], { w, up, down }) => [x - w / 2 - 1, y - up - 1, x + w / 2 + 1, y + down + 1]
