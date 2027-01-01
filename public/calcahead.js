// The calculator works a line out while it is being written, so its result is there when Enter or = asks for it. A guess
// changes nothing on the page. The same work gives the same result, so an answer is kept and never asked for twice.

const KEEP = 80
const TOO_LONG = /takes too long/ // of a guess, which has little time, or of a busy server: worth another try

// ask(work) -> { results }. Gives the same function back with more: guess(work, then), known(work).
// most: guesses a minute (a number, or what says it). A visitor may ask 120 times a minute in all (ANON_LIMIT), and Enter
// has to get through: the more of them are used up, the longer a pause has to be to get the next one.
export function createAsker(once, { pause = 130, most = 45, now = Date.now, rest = 500 } = {}) {
  // a lost connection or a checker that starts again: once more, unless the first try took long already
  async function ask(work) {
    const began = now()
    try {
      return await once(work)
    } catch (e) {
      if ((e?.status && e.status < 500 && e.status !== 429) || work.brief || now() - began > 4000) throw e
      await new Promise((r) => setTimeout(r, e?.status === 429 ? 2 * rest : rest))
      return once(work)
    }
  }
  const kept = new Map() // the work as text -> its answer
  const going = new Map() // the same -> the guess on its way
  const times = []
  let timer = 0
  let next = null
  const limit = () => (typeof most === 'function' ? most() : most)
  const used = () => {
    while (times.length && now() - times[0] > 60000) times.shift()
    return times.length
  }
  const good = (a) => Array.isArray(a?.results) && !a.results.some((r) => r?.late || TOO_LONG.test(r?.error || ''))
  const keep = (key, a) => {
    if (!good(a)) return false
    kept.delete(key)
    kept.set(key, a)
    if (kept.size > KEEP) kept.delete(kept.keys().next().value)
    return true
  }
  async function asked(work) {
    const key = JSON.stringify(work)
    if (kept.has(key)) return kept.get(key)
    const a = await going.get(key)
    if (a) return a
    const full = await ask(work)
    keep(key, full)
    return full
  }
  // one guess at a time, and then only the newest: the server works for one line of a person after another
  function go() {
    if (!next || going.size) return
    const { key, work, then } = next
    next = null
    if (kept.has(key)) return then(kept.get(key))
    if (used() >= limit()) return
    times.push(now())
    const run = ask({ ...work, brief: true }).then((a) => (keep(key, a) ? a : null), () => null)
    going.set(key, run)
    run.then((a) => {
      going.delete(key)
      if (a) then(a)
      go()
    })
  }
  // work: the work, or what gives it (called at the pause, not at every key). null: nothing is wanted any more
  asked.guess = (work, then = () => {}) => {
    clearTimeout(timer)
    next = null
    if (!work) return
    timer = setTimeout(() => {
      const w = typeof work === 'function' ? work() : work
      next = { key: JSON.stringify(w), work: w, then }
      go()
    }, pause * (1 + 3 * (used() / limit()) ** 2))
  }
  asked.good = good
  asked.known = (work) => kept.has(JSON.stringify(work))
  return asked
}

// no half a line: nothing is missing at its end
export const whole = (tex) => tex.trim() !== '' && !/(?:[+\-*/=<>^_,;(]|\\(?:cdot|times|left\(|pm|to|le|ge|angle|approx|Rightarrow))\s*$|(?:\{pmatrix\}|&|\\\\)\s*(?:&|\\\\|\\end)/.test(tex)
// is there anything to work out in what is written so far
export const worthIt = (tex) => /\d|\\left\(/.test(tex) && tex.length > 2 && whole(tex)
