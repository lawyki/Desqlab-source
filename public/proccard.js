// The processor in the place of the graphics card: the same few things world.js asks of gpu.js, done by all but one of
// its cores (proc-worker.js). So the normal version of the fractals moves and zooms by the same rules: what is drawn
// stays, only what came into view is counted, and the inside of a set is filled, not counted.
//
//   openProc() -> null without workers, or the card: canvas, lost(), way(), sheets(), free(), begin(), count(), end(),
//                 poll(), behind(), ready(), blank(), paint(), peek()
//
// A sheet is an array of counts and a canvas with its colours, both wrapped around like the textures of gpu.js: the
// point (x, y) of the window, from the bottom left, is at ((x + ox) mod w, (y + oy) mod h).

const TILE = 64
const NOT_YET = -2

export function openProc({ cores = navigator.hardwareConcurrency || 4 } = {}) {
  if (typeof Worker === 'undefined') return null
  let dead = false
  const slots = new Map() // two sheets for each one who draws
  const waiting = [] // tiles nobody works on yet
  const out = new Map() // tiles being worked on: id -> tile
  const batches = []
  const told = []
  let open = null // the batch between begin and end
  let id = 0
  let lastDone = 0
  const canvas = document.createElement('canvas')
  const crew = []
  const hire = () => {
    while (crew.length < Math.max(1, Math.min(12, cores - 1))) {
      const w = { on: 0 }
      try {
        w.it = new Worker(new URL('./proc-worker.js', import.meta.url), { type: 'module' })
      } catch (e) {
        dead = true
        return
      }
      w.it.onmessage = (e) => {
        w.on--
        came(e.data)
        hand()
      }
      w.it.onerror = () => {
        dead = true
      }
      crew.push(w)
    }
  }
  const slotOf = (s) => slots.get(s.who)?.[s.tex]
  // does the tile still have a sheet to go to?
  const wanted = (t) => slotOf(t.s)?.of === t.s
  const over = (t) => {
    t.s.open--
    if (!--t.batch.left && t.batch.closed) finish(t.batch)
  }
  const finish = (b) => {
    const now = performance.now()
    told.push({ ms: Math.max(0.2, now - Math.max(b.t0, lastDone)), tag: b.tag })
    lastDone = now
    batches.splice(batches.indexOf(b), 1)
  }
  function hand() {
    for (;;) {
      const w = crew.reduce((a, b) => (b.on < a.on ? b : a))
      if (w.on >= 2 || !waiting.length) return
      const t = waiting.shift()
      if (!wanted(t)) {
        over(t)
        continue
      }
      w.on++
      out.set(t.id, t)
      w.it.postMessage({ id: t.id, spec: t.spec, x: t.x0, y: t.y0, step: t.step, w: t.w, h: t.h })
    }
  }
  function came({ id, out: vals, error }) {
    const t = out.get(id)
    out.delete(id)
    if (error) {
      console.warn('fractal:', error)
      dead = true
    }
    if (vals && wanted(t)) put(t, vals)
    over(t)
  }
  // a tile onto its sheet, which may have moved on since it was asked for
  function put(t, vals) {
    const s = t.s
    const slot = slotOf(s)
    const x = t.x - ((s.gx || 0) - t.gx)
    const y = t.y - ((s.gy || 0) - t.gy)
    const a = Math.max(0, -x)
    const b = Math.min(t.w, s.w - x)
    const c = Math.max(0, -y)
    const d = Math.min(t.h, s.h - y)
    if (a >= b || c >= d) return
    for (let j = c; j < d; j++) {
      const row = ((y + j + s.oy) % s.h) * s.w
      for (let i = a; i < b; i++) slot.vals[row + ((x + i + s.ox) % s.w)] = vals[j * t.w + i]
    }
    colour(s, slot, { x: x + a, y: y + c, w: b - a, h: d - c })
  }
  // where a rectangle of the window is on the sheet: up to four pieces
  const each = (s, r, fn) => {
    const cuts = (from, size, all, o) => {
      const at = (from + o) % all
      const n = Math.min(size, all - at)
      return n < size ? [[at, n], [0, size - n]] : [[at, n]]
    }
    for (const [x, w] of cuts(r.x, r.w, s.w, s.ox)) for (const [y, h] of cuts(r.y, r.h, s.h, s.oy)) fn(x, y, w, h)
  }

  // ---- colours: a table for the counts up to 256, which is nearly all of them, and the logarithm for the rest
  let shade = null
  let table = null
  const FINE = 128
  const pack = (r, g, b) => (255 << 24) | (b << 16) | (g << 8) | r
  const inkOf = (v) => {
    const u = Math.min(1, Math.max(0, (Math.log1p(Math.max(0, v - shade.floor)) / shade.top) * (shade.dark ? 1.08 : 1)))
    const o = Math.round(u * 1023) * 3
    return pack(shade.ramp[o], shade.ramp[o + 1], shade.ramp[o + 2])
  }
  const keyOf = (s) => `${s.dark}${s.newton}${s.floor.toFixed(2)} ${s.top.toFixed(3)}`
  function take(now) {
    shade = { ...now, key: keyOf(now) }
    table = null
  }
  function colour(s, slot, r) {
    if (!shade) return
    if (!table && !shade.newton) {
      table = new Int32Array(256 * FINE)
      for (let i = 0; i < table.length; i++) table[i] = inkOf((i + 0.5) / FINE)
    }
    const inside = pack(...shade.inside)
    each(s, r, (x, y, w, h) => {
      const img = new ImageData(w, h)
      const px = new Int32Array(img.data.buffer)
      for (let j = 0; j < h; j++) {
        let o = (h - 1 - j) * w
        let at = (y + j) * s.w + x
        for (let i = 0; i < w; i++, o++, at++) {
          const v = slot.vals[at]
          if (v < -1.5) continue // not counted yet: see-through
          if (v < 0) px[o] = inside
          else if (shade.newton) {
            const k = Math.floor(v)
            const q = Math.min(63, Math.max(0, Math.floor(54.5 - 7 * Math.log2(1 + k))))
            const c = ((Math.round((v - k) * 1000) % 360) * 64 + q) * 3
            px[o] = pack(shade.wheel[c], shade.wheel[c + 1], shade.wheel[c + 2])
          } else px[o] = v < 256 ? table[(v * FINE) | 0] : inkOf(v)
        }
      }
      slot.ctx.putImageData(img, x, s.h - y - h)
    })
    slot.key ||= shade.key
    slot.turn++
  }
  // the sheet as a picture the right way round
  function flat(s, slot) {
    if (!s.ox && !s.oy) return slot.canvas
    if (slot.flatTurn === slot.turn && slot.flatAt === `${s.ox} ${s.oy}`) return slot.flat
    slot.flat ||= document.createElement('canvas')
    slot.flat.width = s.w
    slot.flat.height = s.h
    const ctx = slot.flat.getContext('2d')
    const right = s.w - s.ox
    const up = s.h - s.oy
    // the picture's row 0 is the top: y runs the other way
    for (const [sx, w, dx] of [[s.ox, right, 0], [0, s.ox, right]])
      for (const [ty, h, y] of [[s.oy, up, 0], [0, s.oy, up]]) if (w && h) ctx.drawImage(slot.canvas, sx, s.h - ty - h, w, h, dx, s.h - y - h, w, h)
    slot.flatTurn = slot.turn
    slot.flatAt = `${s.ox} ${s.oy}`
    return slot.flat
  }
  const fresh = (s) => {
    const slot = slotOf(s)
    if (slot.of === s) return slot
    slot.of = s
    slot.key = ''
    slot.turn++
    if (slot.vals?.length !== s.w * s.h) slot.vals = new Float32Array(s.w * s.h)
    slot.vals.fill(NOT_YET)
    slot.canvas ||= document.createElement('canvas')
    slot.canvas.width = s.w // (clears it, too)
    slot.canvas.height = s.h
    slot.ctx = slot.canvas.getContext('2d')
    return slot
  }

  return {
    canvas,
    clock: true,
    fits: 8192,
    most: cores >= 6 ? 5e6 : 2.6e6, // points of the finest sheet
    name: `processor, ${cores} cores`,
    lost: () => dead,
    way: () => (dead ? null : 'near'),
    sheets(who) {
      if (!slots.has(who)) slots.set(who, [{ turn: 0 }, { turn: 0 }])
      hire()
      return false
    },
    free: (who) => slots.delete(who),
    begin() {
      open = { left: 0, t0: performance.now(), closed: false }
    },
    end(tag) {
      open.tag = tag
      open.closed = true
      batches.push(open)
      if (!open.left) finish(open)
      open = null
      if (crew.length) hand()
    },
    poll(who) {
      const mine = told.filter((x) => x.tag.s.who === who)
      for (const x of mine) told.splice(told.indexOf(x), 1)
      return mine
    },
    behind: () => batches.length,
    // has everything that was asked for a sheet come?
    ready: (s) => !s.open,
    count({ spec, view }, s, r) {
      fresh(s)
      const step = (2 * view.r) / s.h
      const x0 = view.cx + (0.5 - s.w / 2) * step
      const y0 = view.cy + (0.5 - s.h / 2) * step
      const plain = { kind: spec.kind, tree: spec.tree, degree: spec.degree, c: spec.c, z0: spec.z0, max: spec.max }
      // from the top down, as the picture is read
      for (let b = r.y + r.h; b > r.y; b -= TILE)
        for (let a = r.x; a < r.x + r.w; a += TILE) {
          const y = Math.max(r.y, b - TILE)
          const t = { id: ++id, s, batch: open, spec: plain, x: a, y, w: Math.min(TILE, r.x + r.w - a), h: b - y, gx: s.gx || 0, gy: s.gy || 0, step }
          t.x0 = x0 + a * step
          t.y0 = y0 + y * step
          s.open = (s.open || 0) + 1
          open.left++
          waiting.push(t)
        }
    },
    blank(s, r) {
      const slot = slotOf(s)
      if (slot?.of !== s) return
      each(s, r, (x, y, w, h) => {
        for (let j = 0; j < h; j++) slot.vals.fill(NOT_YET, (y + j) * s.w + x, (y + j) * s.w + x + w)
        slot.ctx.clearRect(x, s.h - y - h, w, h)
      })
      slot.turn++
    },
    paint({ W, H, view, shade: now, front, half }) {
      if (!shade || shade.key !== keyOf(now)) take(now)
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W
        canvas.height = H
      }
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = `rgb(${now.ramp[0]}, ${now.ramp[1]}, ${now.ramp[2]})`
      ctx.fillRect(0, 0, W, H)
      for (const s of [front, half]) {
        const slot = s && slotOf(s)
        if (slot?.of !== s) continue
        // (while the colours still glide a sheet keeps those it was made with: new ones cost as much as all of it)
        if (slot.key !== shade.key && (now.still || !slot.key || slot.dark !== now.dark)) {
          slot.key = shade.key
          slot.dark = now.dark
          colour(s, slot, { x: 0, y: 0, w: s.w, h: s.h })
        }
        const k = s.view.r / view.r // the size of the sheet against the view
        const w = W * k
        const h = H * k
        const px = H / (2 * view.r)
        const x = W / 2 + (s.view.cx - view.cx) * px - w / 2
        const y = H / 2 - (s.view.cy - view.cy) * px - h / 2
        ctx.imageSmoothingEnabled = true
        ctx.imageSmoothingQuality = s.s > 1 ? 'medium' : 'low'
        const near = Math.abs(k - 1) < 1e-9
        ctx.drawImage(flat(s, slot), near ? Math.round(x * s.s) / s.s : x, near ? Math.round(y * s.s) / s.s : y, w, h)
      }
    },
    peek(s, w, h, fn) {
      const slot = slotOf(s)
      const vals = new Float32Array(w * h).fill(NOT_YET)
      if (slot?.of === s)
        for (let j = 0; j < h; j++)
          for (let i = 0; i < w; i++) {
            const x = Math.floor(((i + 0.5) * s.w) / w)
            const y = Math.floor(((j + 0.5) * s.h) / h)
            vals[j * w + i] = slot.vals[((y + s.oy) % s.h) * s.w + ((x + s.ox) % s.w)]
          }
      fn(vals)
    },
  }
}
