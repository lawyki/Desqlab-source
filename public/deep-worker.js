// The processor beside the graphics card: works out the long numbers of a deep zoom (deep.js) on a thread of its own,
// so the page never waits for them. A new question takes the place of the one before it.
import { createDesk } from './deep.js'

const desk = createDesk()
let going = false
const go = () => {
  going = false
  let a = null
  try {
    a = desk.work(performance.now() + 25)
  } catch (e) {
    const id = desk.drop()
    return postMessage({ id, error: String(e?.message || e) })
  }
  if (a) postMessage(a, [a.orb.buffer, ...[a.skips, a.bends].filter(Boolean).map((t) => t.data.buffer)])
  else if (desk.busy) next()
}
const next = () => {
  if (going) return
  going = true
  setTimeout(go)
}
addEventListener('message', (e) => {
  desk.ask(e.data)
  next()
})
