// Saved copies of ready-made tasks get their corrected marking guidelines (repairGuides in app.js). Only a copy whose
// guidelines are still exactly the old ones is changed, and nothing else in it: no answer, no grading, no words of one's own.
import { OLD_GUIDES } from './guides-old.js'

// (one spelling of line ends and spaces, so that a copy that went through Drive is still known)
const plain = (s) => String(s || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean).join('\n')

export function guideMark(guidelines) {
  const s = plain(guidelines)
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h.toString(36)
}

// a task row -> the ready-made task whose guidelines were corrected, or '' (a personal copy has no packRef, only the title)
export function correctedRef(row, old = OLD_GUIDES) {
  if (!row) return ''
  if (row.packRef) return Object.hasOwn(old, row.packRef) ? row.packRef : ''
  const title = String(row.title || '')
  return Object.keys(old).find((ref) => title.startsWith(old[ref][0])) || ''
}

const shape = (t) => JSON.stringify([Number(t.maxPoints) || 0, (t.parts || []).map((p) => [p.label, Number(p.maxPoints) || 0])])

// the edit for a saved task, or null. ready: the same task as the lobby has it now. The points have to be shared out alike.
export function guideEdit(task, ready, old = OLD_GUIDES) {
  const marks = old[ready?.packRef]?.slice(1) || []
  // (a lobby from before the correction has nothing to give)
  if (!task || !ready?.guidelines || marks.includes(guideMark(ready.guidelines)) || !marks.includes(guideMark(task.guidelines)) || shape(task) !== shape(ready)) return null
  return { guidelines: ready.guidelines }
}
