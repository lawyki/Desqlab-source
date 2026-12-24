// Clean addresses (lawyki, 2026-12-20: "the URL is shown all the time in the browser, it needs to be as aesthetic as
// possible"). Every place in the app has a real path instead of a # code:
//
//   /                              Today
//   /lobbies /review /progress …   the app's pages (/help is the in-app About)
//   /alg1                          a lobby, by its short code (lawyki chose short codes over full ids)
//   /alg1/01                       a topic, by its number in the lobby (the 01, 02 … the lobby page shows)
//   /alg1/01/m2                    a level in it (m, m2, i, ii, iii)
//   /alg1/01/m2/3                  the third task of that level
// Short codes and numbers rather than names: lawyki wants addresses compact and minimal ("shorter is more compact,
// simplified"). A topic is still found by its id too (/alg1/expanding), and when the lobby's topics are not known yet.
//   /t/6254cb  /s/41ac0e           your own task or set: the random end of its id, without the date
//   /visualizers/phase             a visualizer
//
// Inside the app a place is still named by its old route id ('lobbies', 'lobby=algebra-1/expanding', 'set=<id>',
// '<task id>', 'visualizers=phase'): pathOf() turns a route id into a path and idOf() a path back into a route id.
// Old # links (#lobby=algebra-1, #2026-12-20-6254cb …) keep working: the app reads them and shows the clean path.
// Shared with the Worker and the local server (isAppPath: which paths get the app page).

// one short code per lobby; a lobby without one is addressed by its id
export const LOBBY_CODES = {
  'algebra-1': 'alg1', 'algebra-2': 'alg2', 'algebra-3': 'alg3', 'trig-1': 'trig1', 'trig-2': 'trig2',
  'analytic-geometry': 'ageo', 'plane-geometry': 'pgeo', 'space-geometry': 'sgeo', 'calculus-1': 'calc1',
  'calculus-2': 'calc2', 'proof': 'proof', 'sequences-finance': 'seq', 'real-analysis': 'ra', 'numbers': 'num',
  'vectors': 'vec', 'matrices': 'mat', 'number-theory': 'nt', 'number-theory-deep': 'nt2', 'combinatorics': 'comb',
  'probability': 'prob', 'probability-theory': 'pt', 'abstract-algebra': 'aalg', 'complex-analysis': 'ca',
  'topology': 'top', 'linear-algebra-proper': 'la', 'multivariable': 'mv', 'differential-equations': 'de',
  // Physics
  'measurement': 'meas', 'energy-heat': 'heat', 'motion-forces': 'mech', 'energy-momentum': 'mom',
  'rotation-gravitation': 'rot', 'waves': 'wave', 'electricity': 'elec', 'electromagnetism': 'em', 'light': 'light',
  'modern': 'mod',
}
const BY_CODE = Object.fromEntries(Object.entries(LOBBY_CODES).map(([id, c]) => [c, id]))
export const codeOf = (id) => LOBBY_CODES[id] || id
export const lobbyOf = (code) => BY_CODE[code] || code

// levels as they read in an address
export const LEVEL_SLUG = { m: 'm', m2: 'm2', 1: 'i', 2: 'ii', pink: 'iii' }
const SLUG_LEVEL = Object.fromEntries(Object.entries(LEVEL_SLUG).map(([l, s]) => [s, l]))
export const levelOf = (slug) => SLUG_LEVEL[slug] ?? null

// the app's own pages: route id -> first path segment
const PAGE_PATH = { lobbies: 'lobbies', review: 'review', progress: 'progress', exams: 'exams', settings: 'settings', connections: 'connections', search: 'search', trash: 'trash', about: 'help' }
const PATH_PAGE = Object.fromEntries(Object.entries(PAGE_PATH).map(([id, p]) => [p, id]))
const VIZ_TABS = ['planes', 'iter', 'seq', 'series', 'phase']
// words that are never a lobby code (pages, files and server routes)
const NOT_CODES = new Set([...Object.values(PAGE_PATH), 'visualizers', 'way', 't', 's', 'api', 'images', 'lobby', 'lobby-data', 'packs', 'fonts', 'v', 'internal', 'desq', 'access', 'handoff', 'moved', 'welcome', 'about', 'privacy', 'terms', 'licenses', 'mathquill', 'vendor', 'mcp', 'oauth', 'allow', 'signin'])

const TASK_ID = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+$/
const SEG = /^[a-z0-9-]{1,80}$/
// the short form of an id: its random end, without the date
export const shortId = (id) => (TASK_ID.test(id) ? id.slice(11) : id)
const matches = (id, short) => id === short || (TASK_ID.test(id) && id.slice(11) === short)

// Whether a route id names a place in the app (the old # codes), as opposed to an anchor on the page
export function isRouteId(id) {
  if (id === '' || PAGE_PATH[id] || id === 'visualizers') return true
  if (/^visualizers=[a-z]+$/.test(id)) return true
  if (/^lobby=[a-z0-9-]+(\/[a-z0-9-]+)?$/.test(id)) return true
  if (/^set=[A-Za-z0-9._-]+$/.test(id)) return true
  if (id.startsWith('way=')) return TASK_ID.test(id.slice(4))
  return TASK_ID.test(id)
}

// a topic's number in its lobby, '01' …, or its id when the lobby's topics are not known (ctx.topics(lobby) -> ids)
const topicSeg = (ctx, lobby, topic) => {
  const i = (ctx.topics?.(lobby) || []).indexOf(topic)
  return i >= 0 ? String(i + 1).padStart(2, '0') : topic
}
const topicOf = (ctx, lobby, seg) => {
  if (!/^\d{1,3}$/.test(seg)) return seg
  return (ctx.topics?.(lobby) || [])[Number(seg) - 1] || null
}

// route id -> path (from the site's root, starting with '/'). ctx: { sets: [...], topics: (lobby) => [topic ids] },
// the notebook's sets and the lobbies' topics, to put a lobby set or a task of one at its place in the lobby
export function pathOf(id, ctx = {}) {
  id = String(id || '')
  if (!id) return '/'
  if (PAGE_PATH[id]) return '/' + PAGE_PATH[id]
  if (id === 'visualizers') return '/visualizers'
  if (id.startsWith('visualizers=')) return '/visualizers/' + id.slice(12)
  // another way at a solved task (public/another.js)
  if (id.startsWith('way=')) return '/way/' + shortId(id.slice(4))
  const sets = ctx.sets || []
  const at = (s) => `/${codeOf(s.lobby)}/${topicSeg(ctx, s.lobby, s.topic)}/${LEVEL_SLUG[s.level] ?? s.level}`
  const placed = (s) => s && s.lobby && s.topic && LEVEL_SLUG[s.level] != null && SEG.test(s.topic)
  if (id.startsWith('lobby=')) {
    const [l, t] = id.slice(6).split('/')
    return '/' + codeOf(l) + (t ? '/' + topicSeg(ctx, l, t) : '')
  }
  if (id.startsWith('set=')) {
    const sid = id.slice(4)
    const s = sets.find((x) => x.id === sid)
    // the lobby's own set at its place; a second set at the same place (a copy) by its id
    if (placed(s) && sets.find((x) => placed(x) && at(x) === at(s)) === s) return at(s)
    return '/s/' + shortId(sid)
  }
  const s = sets.find((x) => placed(x) && (x.taskIds || []).includes(id))
  if (s && sets.find((x) => placed(x) && at(x) === at(s)) === s) return `${at(s)}/${s.taskIds.indexOf(id) + 1}`
  return '/t/' + shortId(id)
}

// path (from the site's root) -> route id, or null when it names nothing (yet: a task the notebook has not loaded).
// ctx: { sets: [...], tasks: [...], topics: (lobby) => [topic ids] }
export function idOf(path, ctx = {}) {
  const segs = String(path || '/').split('/').filter(Boolean)
  if (!segs.length) return ''
  if (!segs.every((x) => SEG.test(x))) return null
  const [a, b, c, d] = segs
  const sets = ctx.sets || []
  const tasks = ctx.tasks || []
  if (PATH_PAGE[a] && segs.length === 1) return PATH_PAGE[a]
  if (a === 'visualizers') return segs.length === 1 ? 'visualizers' : segs.length === 2 && VIZ_TABS.includes(b) ? 'visualizers=' + b : null
  if (a === 't' || a === 's' || a === 'way') {
    if (segs.length !== 2) return null
    if (a === 's') {
      const s = sets.find((x) => matches(x.id, b))
      return s ? 'set=' + s.id : null
    }
    const t = tasks.find((x) => matches(x.id, b))
    return t ? (a === 'way' ? 'way=' : '') + t.id : null
  }
  if (NOT_CODES.has(a) || segs.length > 4) return null
  const lobby = lobbyOf(a)
  if (segs.length === 1) return 'lobby=' + lobby
  const topic = topicOf(ctx, lobby, b)
  if (!topic) return null
  if (segs.length === 2) return `lobby=${lobby}/${topic}`
  const level = levelOf(c)
  if (level == null) return null
  const s = sets.find((x) => x.lobby === lobby && x.topic === topic && String(x.level) === String(level))
  if (!s) return null
  if (segs.length === 3) return 'set=' + s.id
  const n = Number(d)
  const tid = /^[1-9]\d{0,3}$/.test(d) ? (s.taskIds || [])[n - 1] : null
  return tid || null
}

// For the servers: whether a path gets the app page (its shape only; the app itself finds what it names)
export function isAppPath(path) {
  const segs = String(path || '/').split('/').filter(Boolean)
  if (!segs.length) return true
  if (segs.length > 4 || !segs.every((x) => SEG.test(x))) return false
  const [a] = segs
  if (PATH_PAGE[a]) return segs.length === 1
  if (a === 'visualizers') return segs.length <= 2
  if (a === 't' || a === 's' || a === 'way') return segs.length === 2
  if (NOT_CODES.has(a)) return false
  return Boolean(BY_CODE[a])
}
