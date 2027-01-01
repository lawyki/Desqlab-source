// Checks every file of lobbies/ (rules: lobbies/README.md) and builds the public JSON:
//   lobby-data/index.json   the catalog: lobbies, topics and each level set's packRefs
//   lobby-data/<id>.json    one lobby, every task in Markdown and editor HTML, without its marking guidelines
//   lobby-data/planned/     what only the owner may read: planned lobbies, live ones with their owner-only tasks, the catalog
//   lobby-data/keys/<id>.json  packRef -> marking guidelines: for the Worker only, never served
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseTaskMd, mdToHtml, newTaskFromMd } from '../public/mdconv.js'
import { sealOf, sealedRef } from '../public/sealed.js'
import { LEVEL_ORDER, SLUG_RE, parsePackFile, packRefOf, setName, levelMode, bySetOrder } from '../public/lobbies.js'

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
export const LOBBIES_DIR = path.join(ROOT, 'lobbies')
const ANSWER_RE = /^Answer( \([^)]*\))?:\s*\S/
// a statement still written as code, ('English', 'Finnish'): a content script printed the pair instead of picking one
const CODE_PAIR_RE = /\(\s*(['"])[^\n]*\1\s*,\s*(['"])[^\n]*\2\s*,?\s*\)/
const readJson = (file, errors, where) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (e) {
    errors.push(`${where}: ${e.code === 'ENOENT' ? 'missing' : 'not valid JSON (' + e.message + ')'}`)
    return null
  }
}
const isDir = (p) => {
  try {
    return fs.statSync(p).isDirectory()
  } catch {
    return false
  }
}

// one task file -> the pack task, or null (problems go to errors)
function readTask(dir, lobby, topic, file, errors) {
  const where = `${lobby.id}/${topic.id}/${file}`
  const f = parsePackFile(file)
  if (!f) {
    errors.push(`${where}: the file name is not <level>-<nn>-<slug>.md (level m, m2, 1, 2 or pink; a second set: <level>s2-<nn>-<slug>.md)`)
    return null
  }
  const p = parseTaskMd(fs.readFileSync(path.join(dir, file), 'utf8'))
  if (!p.ok) {
    errors.push(`${where}: ${p.error}`)
    return null
  }
  const x = p.fields
  const m = p.meta
  const bad = (msg) => errors.push(`${where}: ${msg}`)
  // Book, YO and web tasks are someone else's work: they live in a notebook (Inbox, /api/import), never in a lobby
  if (m.origin != null && String(m.origin).trim()) bad(`origin "${String(m.origin).trim()}": a task from a book, a YO exam or the web is never published; keep it in your own notebook (Inbox or /api/import)`)
  // the front matter may repeat where the file is; if it does, it must agree with the path
  if (m.lobby != null && String(m.lobby) !== lobby.id) bad(`front matter lobby "${m.lobby}" is not ${lobby.id}`)
  if (m.topic != null && String(m.topic) !== topic.id) bad(`front matter topic "${m.topic}" is not ${topic.id}`)
  if (m.level != null && String(m.level) !== f.level) bad(`front matter level "${m.level}" is not ${f.level} (from the file name)`)
  if (m.setNo != null && Number(m.setNo) !== f.setNo) bad(`front matter setNo "${m.setNo}" is not ${f.setNo} (from the file name)`)
  // training: yo = one of the matriculation training set (the app's small mark); visible: owner = only the owner has it
  const training = String(m.training ?? '').trim()
  if (training && training !== 'yo') bad(`training "${training}" is not yo`)
  const visible = String(m.visible ?? '').trim()
  if (visible && visible !== 'owner') bad(`visible "${visible}" is not owner`)
  const titleFi = String(m.titleFi ?? '').trim()
  // the page's own list of Finnish titles is served to everybody
  if (visible && !titleFi) bad('a task only the owner sees has its Finnish title in its front matter (titleFi)')
  const mode = levelMode(lobby.kind, f.level)
  // "scored" (older level II files) is read as drill: only an Exam has a locked official score
  if (m.gradingMode != null && !['drill', 'scored'].includes(String(m.gradingMode).trim().toLowerCase())) bad(`gradingMode "${m.gradingMode}" is not drill`)
  if (!x.title || x.title === 'Untitled task') bad('no title')
  const unknown = /\\circ[A-Za-z]+/.exec(JSON.stringify(x))
  if (unknown) bad(`"${unknown[0]}" is no LaTeX command (write ^\\circ \\mathrm{C})`)
  const parts = x.parts || []
  const en = x.promptMd.trim() || parts.some((q) => q.promptMd.trim())
  const fi = x.promptFiMd.trim() || parts.some((q) => q.promptFiMd.trim())
  if (!en) bad('the English statement (## Task (EN)) is empty')
  if (!fi) bad('the Finnish statement (## Task (FI)) is empty')
  for (const q of parts) {
    if (!q.promptMd.trim()) bad(`part ${q.label}) has no English statement`)
    if (!q.promptFiMd.trim()) bad(`part ${q.label}) has no Finnish statement`)
  }
  for (const [name, md] of [['statement', x], ...parts.map((q) => [`part ${q.label})`, q])]) {
    if (CODE_PAIR_RE.test(md.promptMd)) bad(`${name} (EN) is a code pair ('…', '…'), not a statement: keep only the English text`)
    if (CODE_PAIR_RE.test(md.promptFiMd)) bad(`${name} (FI) is a code pair ('…', '…'), not a statement: keep only the Finnish text`)
  }
  if (!ANSWER_RE.test(x.guidelines || '')) bad('the marking guidelines do not start with "Answer:"')
  if (!Number.isInteger(x.maxPoints) || x.maxPoints < 1) bad('maxPoints is missing or not a whole number')
  const lines = String(x.guidelines || '').split('\n').map((s) => s.trim()).filter(Boolean)
  const body = newTaskFromMd(x)
  return {
    packRef: packRefOf(lobby.id, topic.id, file),
    level: f.level, setNo: f.setNo, nn: f.nn,
    title: x.title, subject: x.subject || 'Mathematics (long)', source: x.source || '', maxPoints: x.maxPoints ?? 12,
    gradingMode: mode,
    ...(x.skills ? { skills: x.skills } : {}),
    ...(x.tools ? { tools: x.tools } : {}),
    ...(titleFi ? { titles: { of: x.title, en: x.title, fi: titleFi } } : {}),
    ...(training ? { training } : {}),
    ...(visible ? { ownerOnly: true } : {}),
    promptMd: x.promptMd, promptFiMd: x.promptFiMd,
    promptHtml: body.promptHtml, promptHtmlFi: body.promptHtmlFi,
    guidelines: x.guidelines || '',
    answer: (lines[0] || '').replace(/^Answer( \([^)]*\))?:\s*/, ''),
    marking: lines.slice(1),
    ...(parts.length
      ? {
          parts: parts.map((q, i) => ({
            label: q.label, maxPoints: q.maxPoints, promptMd: q.promptMd, promptFiMd: q.promptFiMd,
            promptHtml: body.parts[i].promptHtml, promptHtmlFi: body.parts[i].promptHtmlFi,
          })),
        }
      : {}),
  }
}

function readLobby(dir, id, errors) {
  const raw = readJson(path.join(dir, 'lobby.json'), errors, `${id}/lobby.json`)
  if (!raw) return null
  const bad = (msg) => errors.push(`${id}/lobby.json: ${msg}`)
  if (raw.id !== id) bad(`id "${raw.id}" is not the folder name "${id}"`)
  if (['index', 'planned', 'areas', 'catalog'].includes(id)) bad(`"${id}" is reserved (lobby-data/${id}.json is the catalog)`)
  if (!String(raw.title || '').trim()) bad('no title')
  if (!Array.isArray(raw.courses) || raw.courses.some((c) => typeof c !== 'string')) bad('courses is not a list of course codes')
  if (!['school', 'purple'].includes(raw.kind)) bad(`kind "${raw.kind}" is not "school" or "purple"`)
  if (!String(raw.blurb || '').trim()) bad('no blurb')
  // status "planned": defined (ids, titles, topics) but not public yet; its topics may have no tasks. "live" (the
  // default) is published and every topic needs tasks.
  if (raw.status != null && !['planned', 'live'].includes(raw.status)) bad(`status "${raw.status}" is not "planned" or "live"`)
  const planned = raw.status === 'planned'
  if (!String(raw.intro || '').trim() && !planned) bad('no intro (Markdown, 2 to 4 short paragraphs)')
  const topics = Array.isArray(raw.topics) ? raw.topics : []
  if (!topics.length) bad('no topics')
  const ids = new Set()
  for (const t of topics) {
    if (!SLUG_RE.test(String(t.id || ''))) bad(`topic id "${t.id}" is not lower-case letters, digits and hyphens`)
    else if (ids.has(t.id)) bad(`topic "${t.id}" is listed twice`)
    ids.add(t.id)
    if (!String(t.title || '').trim()) bad(`topic "${t.id}" has no title`)
  }
  const lobby = {
    id, title: String(raw.title || id), courses: raw.courses || [], kind: raw.kind === 'purple' ? 'purple' : 'school',
    ...(raw.subject ? { subject: raw.subject } : {}),
    // a physics lobby lives in the Physics space (the app shows a lobby only in its own space)
    ...(raw.subject === 'Physics' ? { space: 'physics' } : {}),
    ...(planned ? { status: 'planned' } : {}),
    blurb: String(raw.blurb || ''), intro: String(raw.intro || ''), ...(String(raw.introFi || '').trim() ? { introFi: String(raw.introFi) } : {}),
    topics: topics.map((t) => ({ id: t.id, title: String(t.title || t.id), blurb: String(t.blurb || ''), ...(String(t.why || '').trim() ? { why: String(t.why).trim() } : {}), sets: [] })),
    covers: [],
  }
  // the tasks, one folder per topic
  for (const name of fs.readdirSync(dir).sort()) {
    if (!isDir(path.join(dir, name))) continue
    const tp = lobby.topics.find((t) => t.id === name)
    if (!tp) {
      errors.push(`${id}/${name}/: this folder is not a topic in lobby.json`)
      continue
    }
    const sets = new Map()
    for (const file of fs.readdirSync(path.join(dir, name)).sort()) {
      if (!file.endsWith('.md')) continue
      const task = readTask(path.join(dir, name), lobby, tp, file, errors)
      if (!task) continue
      const k = `${task.level}/${task.setNo}`
      if (!sets.has(k)) sets.set(k, { level: task.level, setNo: task.setNo, tasks: [] })
      const ps = sets.get(k)
      if (ps.tasks.some((t) => t.nn === task.nn)) errors.push(`${id}/${name}/${file}: number ${task.nn} is used twice in the same set`)
      ps.tasks.push(task)
    }
    tp.sets = [...sets.values()].sort(bySetOrder).map((ps) => ({
      ...ps,
      name: setName(tp.title, ps.level, ps.setNo),
      mode: levelMode(lobby.kind, ps.level),
      tasks: ps.tasks.sort((a, b) => a.nn - b.nn),
    }))
  }
  // coverage: every item names topics that have tasks, and every topic is named by some item
  const covers = Array.isArray(raw.covers) ? raw.covers : []
  if (!covers.length && !planned) bad('no covers list (every content item of the course map and the "beyond" items, with their topics)')
  const named = new Set()
  for (const c of covers) {
    const item = String(c?.item || '').trim()
    if (!item) {
      bad('a covers entry has no item')
      continue
    }
    const list = Array.isArray(c.topics) ? c.topics : []
    if (!list.length) bad(`covers "${item}" names no topics`)
    for (const t of list) {
      const tp = lobby.topics.find((x) => x.id === t)
      if (!tp) bad(`covers "${item}" names the topic "${t}", which is not in topics`)
      else if (!tp.sets.length && !planned) bad(`covers "${item}" names the topic "${t}", which has no tasks`)
      named.add(t)
    }
    lobby.covers.push({ item, topics: list.filter((t) => lobby.topics.some((x) => x.id === t)) })
  }
  for (const tp of lobby.topics) {
    if (!tp.sets.length && !planned) bad(`topic "${tp.id}" has no tasks`)
    if (covers.length && !named.has(tp.id)) bad(`topic "${tp.id}" is not named by any covers item`)
  }
  return lobby
}

// everything under dir (default lobbies/): { lobbies: [full lobby], errors: [message] }
export function loadLobbies(dir = LOBBIES_DIR) {
  const errors = []
  if (!isDir(dir)) return { lobbies: [], errors }
  const order = readJson(path.join(dir, 'index.json'), errors, 'index.json')
  const ids = Array.isArray(order) ? order : []
  if (order && !Array.isArray(order)) errors.push('index.json: not a list of lobby ids')
  const lobbies = []
  for (const id of ids) {
    if (!SLUG_RE.test(String(id))) {
      errors.push(`index.json: "${id}" is not a lobby id`)
      continue
    }
    if (!isDir(path.join(dir, id))) {
      errors.push(`index.json: the lobby "${id}" has no folder`)
      continue
    }
    const lobby = readLobby(path.join(dir, id), id, errors)
    if (lobby) lobbies.push(lobby)
  }
  for (const name of fs.readdirSync(dir)) if (isDir(path.join(dir, name)) && !ids.includes(name)) errors.push(`${name}/: not listed in index.json`)
  // school lobbies first, then purple ones (each in index.json order)
  lobbies.sort((a, b) => (a.kind === 'purple') - (b.kind === 'purple'))
  const refs = new Map()
  for (const l of lobbies) for (const tp of l.topics) for (const ps of tp.sets) for (const t of ps.tasks) {
    if (refs.has(t.packRef)) errors.push(`packRef ${t.packRef} is used twice`)
    refs.set(t.packRef, true)
  }
  return { lobbies, errors }
}

// areas.json: the areas of each space with their lobbies in order ({id, title, space, lobbies}); the app draws the
// map from it and gives each area its colour and symbol (public/icons.js)
export function loadAreas(dir = LOBBIES_DIR) {
  const file = path.join(dir, 'areas.json')
  if (!fs.existsSync(file)) return []
  const list = JSON.parse(fs.readFileSync(file, 'utf8'))
  return Array.isArray(list) ? list.map((a) => ({ id: a.id, title: a.title, space: a.space === 'physics' ? 'physics' : 'math', lobbies: (a.lobbies || []).filter((x) => SLUG_RE.test(String(x))) })) : []
}

// the catalog entry of a lobby: no task text, but every set's packRefs (Home and /lobbies count progress from them)
export function catalogEntry(l) {
  return {
    id: l.id, title: l.title, courses: l.courses, kind: l.kind, blurb: l.blurb,
    ...(l.space ? { space: l.space } : {}), ...(l.subject ? { subject: l.subject } : {}), ...(l.status ? { status: l.status } : {}),
    topics: l.topics.map((tp) => ({ id: tp.id, title: tp.title, sets: tp.sets.map((ps) => ({ level: ps.level, setNo: ps.setNo, name: ps.name, refs: ps.tasks.map((t) => t.packRef) })) })),
    taskCount: l.topics.reduce((a, tp) => a + tp.sets.reduce((b, ps) => b + ps.tasks.length, 0), 0),
  }
}

// a lobby without the tasks that only the owner has, and without a word of the training set
export const publicLobby = (l) => ({
  ...l,
  topics: l.topics.map((tp) => ({ ...tp, sets: tp.sets.map((ps) => ({ ...ps, tasks: ps.tasks.filter((t) => !t.ownerOnly).map(({ training, ...t }) => t) })).filter((ps) => ps.tasks.length) })),
})
const tasksIn = (l) => l.topics.flatMap((tp) => tp.sets).flatMap((ps) => ps.tasks)
// the owner's catalog: every lobby with all its tasks, the live ones that hold more than the public sees (full), and
// the packRefs of the training set
export const ownerCatalog = (lobbies) => ({
  lobbies: lobbies.map(catalogEntry),
  full: lobbies.filter((l) => isLive(l) && tasksIn(l).some((t) => t.ownerOnly)).map((l) => l.id),
  training: lobbies.flatMap(tasksIn).filter((t) => t.training).map((t) => t.packRef),
})
// one lobby as the owner reads it: a live one with its lines for the guidelines, as everybody's copies have them
const ownerLobby = (l) => (isLive(l) ? sealLobby(l) : l)

// what everybody may read of a lobby: a task's guidelines and answer are left out (public/sealed.js)
export const sealLobby = (l) => ({
  ...l,
  topics: l.topics.map((tp) => ({ ...tp, sets: tp.sets.map((ps) => ({ ...ps, tasks: ps.tasks.map(({ answer, marking, ...t }) => ({ ...t, guidelines: sealOf(t.packRef) })) })) })),
})
const keysOf = (l) => Object.fromEntries(l.topics.flatMap((tp) => tp.sets).flatMap((ps) => ps.tasks).map((t) => [t.packRef, t.guidelines]))
// one ready-made task's guidelines from its file, or '' (the local server)
export function guidelinesOf(ref, dir = LOBBIES_DIR) {
  if (!sealedRef(sealOf(ref))) return ''
  try {
    return parseTaskMd(fs.readFileSync(path.join(dir, `${ref}.md`), 'utf8')).fields?.guidelines || ''
  } catch {
    return ''
  }
}

// a planned lobby whose every topic has tasks everybody may see: ready to go live (switch "status" to "live" in its lobby.json)
export const readyToGoLive = (l) => l.status === 'planned' && l.topics.length > 0 && l.topics.every((tp) => tp.sets.some((ps) => ps.tasks.some((t) => !t.ownerOnly)))
const isLive = (l) => l.status !== 'planned'

// Writes index.json, <id>.json for the live lobbies and planned.json (names of the planned ones). Throws when a file has
// a problem, so the deploy does not ship it.
export function writeLobbyData(outDir, dir = LOBBIES_DIR) {
  const { lobbies, errors } = loadLobbies(dir)
  if (errors.length) throw new Error(`lobbies/ has ${errors.length} problem(s):\n  ` + errors.join('\n  '))
  fs.mkdirSync(outDir, { recursive: true })
  fs.writeFileSync(path.join(outDir, 'index.json'), JSON.stringify(lobbies.filter(isLive).map(publicLobby).map(catalogEntry)))
  fs.writeFileSync(path.join(outDir, 'planned.json'), JSON.stringify(lobbies.filter((l) => !isLive(l)).map(publicLobby).map(catalogEntry)))
  fs.writeFileSync(path.join(outDir, 'areas.json'), JSON.stringify(loadAreas(dir)))
  for (const l of lobbies.filter(isLive)) fs.writeFileSync(path.join(outDir, `${l.id}.json`), JSON.stringify(sealLobby(publicLobby(l))))
  fs.mkdirSync(path.join(outDir, 'keys'), { recursive: true })
  for (const l of lobbies) fs.writeFileSync(path.join(outDir, 'keys', `${l.id}.json`), JSON.stringify(keysOf(l)))
  // for the owner only: the Worker never serves this folder as files (/api/planned-lobby)
  fs.mkdirSync(path.join(outDir, 'planned'), { recursive: true })
  const mine = ownerCatalog(lobbies)
  fs.writeFileSync(path.join(outDir, 'planned', 'catalog.json'), JSON.stringify(mine))
  for (const l of lobbies.filter((x) => !isLive(x) || mine.full.includes(x.id))) fs.writeFileSync(path.join(outDir, 'planned', `${l.id}.json`), JSON.stringify(ownerLobby(l)))
  return lobbies
}

// for the local server: the same JSON, built when asked (content edits show without a restart)
export function lobbyDataFor(name, dir = LOBBIES_DIR) {
  const { lobbies, errors } = loadLobbies(dir)
  if (errors.length) return { status: 500, body: { error: 'lobbies/ has problems', errors } }
  if (name === 'index') return { status: 200, body: lobbies.filter(isLive).map(publicLobby).map(catalogEntry) }
  if (name === 'areas') return { status: 200, body: loadAreas(dir) }
  if (name === 'planned') return { status: 200, body: lobbies.filter((l) => !isLive(l)).map(publicLobby).map(catalogEntry) }
  if (name.startsWith('planned/')) {
    const mine = ownerCatalog(lobbies)
    if (name === 'planned/catalog') return { status: 200, body: mine }
    const p = lobbies.find((x) => x.id === name.slice(8) && (!isLive(x) || mine.full.includes(x.id)))
    return p ? { status: 200, body: ownerLobby(p) } : { status: 404, body: { error: 'no such lobby' } }
  }
  const l = lobbies.filter(isLive).find((x) => x.id === name)
  return l ? { status: 200, body: sealLobby(publicLobby(l)) } : { status: 404, body: { error: 'no such lobby' } }
}

export { LEVEL_ORDER, mdToHtml }

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { lobbies, errors } = loadLobbies(process.argv[2] || LOBBIES_DIR)
  for (const l of lobbies) console.log(`${l.id}: ${l.topics.length} topics, ${catalogEntry(l).taskCount} tasks${l.status === 'planned' ? (readyToGoLive(l) ? ' (planned, every topic has tasks: ready to go live)' : ' (planned)') : ''}`)
  if (errors.length) {
    console.error(errors.join('\n'))
    process.exit(1)
  }
}
