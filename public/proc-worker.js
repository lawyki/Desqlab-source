// One of the threads that draw the fractals without the graphics card (proccard.js): counts a tile and hands it back.
import * as C from './cplx.js'
import { countTile } from './iterate.js'

let key = ''
let spec = null
const buf = {}
addEventListener('message', ({ data: q }) => {
  try {
    const now = JSON.stringify(q.spec)
    if (now !== key) {
      spec = { ...q.spec, fn: C.compile(q.spec.tree), roots: [] }
      key = now
    }
    const out = countTile(spec, q.x, q.y, q.step, q.w, q.h, buf)
    if (spec.kind === 'newton') {
      // as the graphics card has it: the steps, and the direction of the root in thousandths (each thread finds the
      // roots in an order of its own)
      const dirs = spec.roots.map((z) => (Math.hypot(...z) < 1e-6 ? 0 : (Math.floor((Math.atan2(z[1], z[0]) * 180) / Math.PI + 0.5) + 720) % 360))
      for (let i = 0; i < out.length; i++) if (out[i] >= 0) out[i] = Math.round((out[i] % 1) * 1000) + dirs[Math.floor(out[i])] / 1000
    }
    postMessage({ id: q.id, out }, [out.buffer])
  } catch (e) {
    postMessage({ id: q.id, error: String(e?.message || e) })
  }
})
