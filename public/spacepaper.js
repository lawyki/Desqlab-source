// The canvas pen of the 3D builder: draws the parts that build() lists (public/spacedraw.js) while one works.

import { BALL, runsOf, SHADE, shadeOf, TONES } from './spacedraw.js'
import { drawMath, measureMath } from './texmath.js'

const rgba = (h, a) => `rgba(${[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))},${a})`
// "V = 36π ≈ 113" and words stand upright; a name is a letter of maths
const asWords = (s) => (/[\\^_]/.test(s) ? s : `\\text{${s}}`)

export function onCanvas(g, parts, ink) {
  g.lineJoin = g.lineCap = 'round'
  const path = (p, close) => {
    g.beginPath()
    g.moveTo(p[0][0], p[0][1])
    for (let i = 1; i < p.length; i++) g.lineTo(p[i][0], p[i][1])
    if (close) g.closePath()
  }
  for (const o of parts) {
    const c = ink[o.color] || ink.ink
    if (o.k === 'fill') {
      path(o.pts, true)
      if (o.shade) {
        const l = g.createLinearGradient(...o.shade[0], ...o.shade[1])
        for (const [at, k] of SHADE) l.addColorStop(at, rgba(c, Math.min(1, o.a * k)))
        g.fillStyle = l
      } else g.fillStyle = rgba(c, o.a)
      g.fill()
    } else if (o.k === 'mesh') {
      const fills = Array.from({ length: TONES }, (_, t) => rgba(c, shadeOf(o, t).toFixed(3)))
      for (const r of runsOf(o)) {
        g.beginPath()
        for (const q of r.q) {
          g.moveTo(o.pts[q[0]][0], o.pts[q[0]][1])
          for (let i = 1; i < q.length; i++) g.lineTo(o.pts[q[i]][0], o.pts[q[i]][1])
          g.closePath()
        }
        g.fillStyle = fills[r.t]
        g.fill()
      }
    } else if (o.k === 'line') {
      path(o.pts)
      g.strokeStyle = o.a < 1 ? rgba(c, o.a) : c
      g.lineWidth = o.w || 1.6
      if (o.dash) g.setLineDash(o.dash)
      g.stroke()
      if (o.dash) g.setLineDash([])
    } else if (o.k === 'ball') {
      const l = g.createRadialGradient(o.at[0] - o.r * 0.35, o.at[1] - o.r * 0.4, o.r * 0.05, o.at[0], o.at[1], o.r)
      for (const [at, k] of BALL) l.addColorStop(at, rgba(c, o.a * k))
      g.fillStyle = l
      g.beginPath()
      g.arc(o.at[0], o.at[1], o.r, 0, 7)
      g.fill()
    } else if (o.k === 'dot') {
      if (o.ring) {
        g.fillStyle = rgba(ink.blue, 0.22)
        g.beginPath()
        g.arc(o.at[0], o.at[1], 13, 0, 7)
        g.fill()
      }
      g.fillStyle = c
      g.beginPath()
      g.arc(o.at[0], o.at[1], o.r, 0, 7)
      g.fill()
      g.strokeStyle = ink.paper
      g.lineWidth = 1.5
      g.stroke()
    } else if (o.soft) {
      g.font = `${o.size}px system-ui, -apple-system, "Segoe UI", sans-serif`
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.strokeStyle = ink.paper
      g.lineWidth = 3
      g.strokeText(o.text, ...o.at)
      g.fillStyle = c
      g.fillText(o.text, ...o.at)
    } else {
      const src = o.it ? o.text : asWords(o.text)
      if (o.back) {
        const { w, up, down } = measureMath(g, src, o.size)
        g.fillStyle = rgba(ink.paper, 0.72)
        g.fillRect(o.at[0] - (o.mid ? w / 2 : 0) - 2, o.at[1] - (up + down) / 2 - 1, w + 4, up + down + 2)
      }
      g.fillStyle = c
      drawMath(g, src, o.at[0], o.at[1], { size: o.size, align: o.mid ? 'center' : 'left', base: 'middle' })
    }
  }
}
