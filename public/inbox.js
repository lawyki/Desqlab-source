// The Inbox files picked in one go (Drive, "Inbox: pick files"): what became of each, for the count on the way and the
// one summary at the end. No DOM.
//   batch: { files: [{ id, name, link, at, as, error, task }] }   as: null while it waits, else a key of SAID or 'error'
//   task: the id of the task that is there already
export const SAID = {
  read: 'read', // it became a task
  marked: 'marked', // already in the notebook, and now marked as assigned
  duplicate: 'duplicate',
}
const NO_TASK = 'Desq found no task in it'
export const NOT_THERE = 'Not in the folder Desq/Inbox. Move it there in Drive and pick it again'

// more files may be picked while the first ones are read
export function addPicked(batch, picked, at = Date.now()) {
  const old = batch?.files?.length ? batch.files : []
  const again = new Set(picked.map((f) => f.id))
  return {
    files: [
      ...old.filter((f) => !again.has(f.id)),
      ...picked.map((f) => ({ id: String(f.id), name: String(f.name || 'Untitled'), link: String(f.webViewLink || ''), at, as: null })),
    ],
  }
}
// one file was read just now
export function stepOf(batch, { id, as, error, task }) {
  const f = batch?.files.find((x) => x.id === id)
  if (!f) return false
  f.as = SAID[as] ? as : 'error'
  f.error = f.as === 'error' ? error || NO_TASK : undefined
  if (task) f.task = task
  return true
}
// After a pass: the saved state knows every file, also one that another tab or the server read. seen: the Inbox files
// of that pass, which began at `began`. last: one more pass has looked for what is still missing.
export function settle(batch, { inboxDone = {}, errors = [], seen = [], began = Date.now() } = {}, { last = false } = {}) {
  // the folder is up to date once one of the picked files is in it
  const listed = last || batch.files.some((f) => seen.includes(f.id))
  const bad = new Map(errors.map((e) => [e.fileId, e]))
  for (const f of batch.files) {
    const done = inboxDone[f.id]
    if (done) stepOf(batch, { id: f.id, as: done === 'skipped' || done === 'note' ? 'error' : SAID[done] || 'read' })
    else if (bad.has(f.id)) stepOf(batch, { id: f.id, as: 'error', error: bad.get(f.id).error })
    else if (listed && !f.as && f.at <= began && !seen.includes(f.id)) stepOf(batch, { id: f.id, as: 'error', error: NOT_THERE })
  }
  return batch
}
export function countOf(batch) {
  const n = { total: 0, done: 0, read: 0, marked: 0, duplicate: 0, error: 0 }
  for (const f of batch?.files || []) {
    n.total++
    if (!f.as) continue
    n.done++
    n[f.as]++
  }
  return { ...n, waiting: n.total - n.done, here: n.marked + n.duplicate }
}
// "146 read · 3 already in your notebook · 1 not read"
export function sayOf(batch) {
  const n = countOf(batch)
  return [
    n.read || !(n.here + n.error) ? `${n.read} read` : '',
    n.here ? `${n.here} already in your notebook` : '',
    n.marked ? `${n.marked} marked as assigned` : '',
    n.error ? `${n.error} not read` : '',
  ].filter(Boolean).join(' · ')
}
