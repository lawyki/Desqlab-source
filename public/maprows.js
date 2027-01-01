// Which topics Your map shows. It holds the topics in hand and ends one step ahead: the next topic, or the way on to the
// next lobby. Pure.
//   mapRows(topics, { active, lobbies, max, fresh }) -> { rows, ahead, end }
//     topics   of the notebook's lobbies, in order: { lobby, id, begun (any level of it), next }
//     active   the lobby worked in last; lobbies: those one can go on to, { id, uni, done, total }
//     rows     the topics to show, the lobby in hand last; ahead: the last row, when nothing is begun in it
//     end      at a lobby's last topic: { lobby, next (a lobby's id or null), left (tasks not done) }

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
