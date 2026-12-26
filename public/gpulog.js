// A recording of what the graphics card did while a fractal was moved (iterui.js, "Record timings"), for finding out
// why it was slow or stopped. It stays in this browser until the person saves it as a file: nothing is sent. It is
// kept in localStorage once a second, so it is still there after a page that went down.
const KEY = 'desq-gpu-log'
const MOST = 3000 // frames: about a minute, the newest ones

export function createLog(store = globalThis.localStorage) {
  let rows = null
  let head = ''
  let t0 = 0
  let saved = 0
  const text = () => `${head}\n${rows.join('\n')}\n`
  const put = () => {
    try {
      store.setItem(KEY, text())
    } catch (e) {}
  }
  return {
    on: () => Boolean(rows),
    // left over from a page that went down while it was recording
    left() {
      try {
        return rows ? null : store.getItem(KEY)
      } catch (e) {
        return null
      }
    },
    start(about) {
      head = `Desq, graphics card recording\n${about}\nms since start, ms since the frame before, what happened`
      rows = []
      t0 = saved = performance.now()
      put()
    },
    add(dt, what) {
      if (!rows) return
      const now = performance.now()
      rows.push(`${Math.round(now - t0)}\t${dt == null ? '' : dt.toFixed(1)}\t${what}`)
      if (rows.length > MOST) rows.splice(0, rows.length - MOST)
      if (now - saved > 1000 || dt == null) {
        saved = now
        put()
      }
    },
    // the text, and forgets it
    stop() {
      let out = null
      try {
        out = rows ? text() : store.getItem(KEY)
        store.removeItem(KEY)
      } catch (e) {}
      rows = null
      return out
    },
  }
}
