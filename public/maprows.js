// Which topics Your map on Today shows, and what its last row leads to. Pure: shared with the tests.
//
// The map holds the topics in hand and always ends one step ahead: with the topic after the last one begun, or, at the
// last topic of a lobby, with the way on to the next lobby. A step counts as reached when any of its levels is begun:
// drills that were left for later never hold it back.
//
//   mapRows(topics, { active, lobbies, max, fresh }) -> { rows, ahead, end }
//     topics   every topic of the lobbies in the notebook, in order: { lobby, id, begun, next } (next: holds the NEXT set)
//     active   the lobby worked in last; without work in it, the lobby of the last topic begun
//     lobbies  the lobbies one can go on to, in order: { id, uni, done, total }
//     rows     the topics to show, in order; the lobby in hand comes last, so the last row is always the way on
//     ahead    the last of the rows, when nothing is begun in it yet
//     end      at a lobby's last topic: { lobby, next, left } (next: a lobby's id or null, left: tasks not done in lobby)

export function mapRows(topics, { active = null, lobbies = [], max = 6, fresh = 4 } = {}) {
  const begun = topics.filter((t) => t.begun)
  if (!begun.length) return { rows: topics.slice(0, fresh), ahead: null, end: null }
  const id = begun.some((t) => t.lobby === active) ? active : begun.at(-1).lobby
  const mine = topics.filter((t) => t.lobby === id)
  const ahead = mine[mine.findLastIndex((t) => t.begun) + 1] || null
  const end = ahead ? null : endOf(id, lobbies)
  // in hand: begun, or holding the next set (unless that is what the last row leads to anyway)
  const hand = topics.filter((t) => t !== ahead && (t.begun || (t.next && t.lobby !== end?.next)))
  // more than fit: the next set stays, then the lobby in hand from its latest topic back, then the others
  const rank = (t) => (t.next ? 2 : t.lobby === id ? 1 : 0)
  const kept = new Set([...hand].reverse().sort((a, b) => rank(b) - rank(a)).slice(0, max))
  const rows = [...hand.filter((t) => kept.has(t) && t.lobby !== id), ...hand.filter((t) => kept.has(t) && t.lobby === id)]
  if (ahead) rows.push(ahead)
  return { rows, ahead, end }
}

// the lobby to go on to: the first unfinished one after this, of its kind (school or university) if there is one
function endOf(id, lobbies) {
  const at = lobbies.findIndex((l) => l.id === id)
  const own = lobbies[at]
  const open = [...lobbies.slice(at + 1), ...lobbies.slice(0, Math.max(at, 0))].filter((l) => l.id !== id && l.total && l.done < l.total)
  const next = open.find((l) => Boolean(l.uni) === Boolean(own?.uni)) || open[0]
  return { lobby: id, next: next?.id || null, left: own ? Math.max(0, own.total - own.done) : 0 }
}
