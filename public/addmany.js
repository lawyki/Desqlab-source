// Adding many tasks at once (whole lobbies, thousands of tasks): a portion at a time, each one request in which the
// server writes the tasks and then their set once (addMany in cloud/worker.js). One task in hand at a time took 1.2 s each.
// The ids are made here, so a portion whose answer got lost is sent again and nothing is made twice. No DOM.
import { newId } from './sets.js'

export const PORTION = { tasks: 30, size: 1024 * 1024 }
export const MOST = 100 // what the server takes in one request
const WAITS = [1000, 3000, 6000]

// groups: [{ set (one the notebook has) or create (fields of a new one), bodies: [task body] }]
// -> portions in order: { sets: [fields with id], tasks: [body with id and setId] }
export function portionsOf(groups, { tasks = PORTION.tasks, size = PORTION.size } = {}) {
  const out = []
  let now = null
  let room = 0
  for (const g of groups) {
    const setId = g.set?.id || newId()
    let made = Boolean(g.set)
    for (const body of g.bodies) {
      const n = JSON.stringify(body).length
      if (!now || now.tasks.length >= tasks || room + n > size) {
        out.push((now = { sets: [], tasks: [] }))
        room = 0
      }
      if (!made) now.sets.push({ ...g.create, id: setId })
      made = true
      now.tasks.push({ ...body, id: newId(), setId })
      room += n
    }
  }
  return out
}

// send(portion) -> the server's answer; passing(e): a failure that may go by itself; onPortion(tasks of it that are in)
export async function addMany(groups, { send, passing = () => false, onPortion = () => {}, wait = (ms) => new Promise((r) => setTimeout(r, ms)), portion } = {}) {
  const all = portionsOf(groups, portion)
  const added = []
  for (const p of all) {
    for (let n = 0; ; n++) {
      try {
        await send(n ? { ...p, again: true } : p)
        break
      } catch (e) {
        if (n >= WAITS.length || !passing(e)) throw e
        await wait(WAITS[n])
      }
    }
    added.push(...p.tasks)
    onPortion(p.tasks)
  }
  return added
}
