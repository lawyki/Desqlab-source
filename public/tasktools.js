// What a maths task says about its own tools: `tools` is 'none' (by hand, as in part A of an exam), 'off' (a calculator
// that gives decimals), 'graph' (that and a grapher that never shows the answer), 'grapher' (that and the whole grapher),
// 'on' (CAS, results while one writes, the whole grapher) or 'physics' (on, and a plain letter in the calculator is a
// unit). The creator chooses it (Details in edit mode, `tools:` in a task file); a ready-made lobby task says it in its own
// file. Where nobody has said, the level does for a basic drill (M and M2: by hand) and the lobby for the rest (lobbyTools).
// Shared by the page, the Worker and the local server; no DOM.
import { LOBBY_TASKS } from './lobbytools.js'
import { isMechanical } from './learning.js'

// A tool is closed where it would do what the task is there for. Before the grapher trying values and drawing by hand is
// what one learns, Calculus I is what part A of the exam asks, and CAS is open only where it can't solve anything.
const lobbyTools = (lobby) => ({ numbers: 'off', 'algebra-1': 'off', 'calculus-1': 'none', topology: 'on' })[lobby] || 'grapher'

export const cleanTools = (v) => (['none', 'off', 'graph', 'grapher', 'on', 'physics'].includes(String(v ?? '').trim().toLowerCase()) ? String(v).trim().toLowerCase() : null)
// what a task says, or null when nobody has said. set: the one it is in, which tells the lobby of a task of one's own
export function toolsOf(t, set = null) {
  const lobby = t?.packRef ? t.packRef.split('/')[0] : set?.lobby
  return cleanTools(t?.tools) || (t?.packRef && LOBBY_TASKS[t.packRef]) || (isMechanical(t, set) ? 'none' : lobby ? lobbyTools(lobby) : null)
}
