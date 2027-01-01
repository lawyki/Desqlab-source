// Desq: local solution notebook around the official YTL math editor.
const path = require('path')
const fs = require('fs')
const crypto = require('crypto')
const express = require('express')

const ROOT = path.join(__dirname, '..')
require('dotenv').config({ path: path.join(ROOT, '.env') })

const { latexToSvg, isErrorSvg, spaced } = require('./mathsvg.js')
const { StepChecker } = require('./stepchecker')
const gradeLib = import('./grade.mjs')
const tutorLib = import('./tutor.mjs')

const PORT = Number(process.env.PORT || 5180)
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data')
const TASK_DIR = path.join(DATA_DIR, 'tasks')
const IMG_DIR = path.join(DATA_DIR, 'images')
const SET_DIR = path.join(DATA_DIR, 'sets')
fs.mkdirSync(TASK_DIR, { recursive: true })
fs.mkdirSync(IMG_DIR, { recursive: true })
fs.mkdirSync(SET_DIR, { recursive: true })
// task sets and multi-part tasks: the same rules as the cloud version and the browser (public/sets.js, an ES module)
const setsLib = import('../public/sets.js')
const learningLib = import('../public/learning.js')
const waysLib = import('../public/ways.js') // the first view of a grading and the ways of a task
const repairLib = import('../public/drillrepair.js')
const versionsLib = import('../public/versions.js')
const answerLib = import('../public/answer.js')
const searchLib = import('../public/search.js')
const progressLib = import('../public/progress.js')
const originsLib = import('../public/origins.js')
const titlesLib = import('../public/titles.js')
const figureLib = import('../public/figure.js')
const topicsLib = import('./topics.mjs')
const leanLib = import('./leanflow.mjs')
const calcLib = import('../public/calc.js')
const typesetLib = import('../public/typeset.js')
const typesetAi = import('./typeset.mjs')
const { compileLatex, compiledJson, texAvailable, picturesFromJson } = require('./texcompile')

const app = express()

// ---------- web access through a Cloudflare Tunnel (optional)
// A request through Cloudflare (cf-connecting-ip) is let in only if Cloudflare Access signed it in, so a tunnel without
// an Access policy never exposes the notebook or your API key.
app.use((req, res, next) => {
  if (req.headers['cf-connecting-ip'] && !req.headers['cf-access-jwt-assertion'] && process.env.ALLOW_PUBLIC !== '1') {
    return res.status(403).send('Desq: protect this hostname with Cloudflare Access first (see README).')
  }
  next()
})

// ---------- only this computer's own pages talk to this server
// Desq has no login here, so a web page must not reach it by pointing its own name at 127.0.0.1 (DNS rebinding): such a
// Host header is refused. localhost, IP addresses, local names and ALLOWED_HOSTS are fine; a tunnel or proxy, and the
// container (ALLOW_PUBLIC=1), are not affected.
const LOCAL_NAME = /^(localhost|[^.]+|.*\.(local|lan|home|internal|localhost)|\d{1,3}(\.\d{1,3}){3}|\[[0-9a-f:.]+\])$/i
const ALLOWED_HOSTS = String(process.env.ALLOWED_HOSTS || '').split(',').map((h) => h.trim().toLowerCase()).filter(Boolean)
app.use((req, res, next) => {
  if (process.env.ALLOW_PUBLIC === '1') return next()
  const m = /^(.*?)(?::(\d+))?$/.exec(String(req.headers.host || '').toLowerCase())
  const [name, port] = [m[1], m[2]]
  if (port && port === String(process.env.PORT || 5180) && !LOCAL_NAME.test(name) && !ALLOWED_HOSTS.includes(name)) {
    return res.status(403).send('Desq: this address is not this computer. Open http://localhost:' + port + ' (or add the name to ALLOWED_HOSTS in .env).')
  }
  next()
})

// Nor may another site's page make the browser change something here (the same rule as in the cloud version)
const crossSiteLib = import('./crosssite.mjs')
app.use(async (req, res, next) => {
  if (process.env.ALLOW_PUBLIC === '1') return next()
  const { crossSiteWrite } = await crossSiteLib
  const request = { method: req.method, headers: { get: (k) => req.headers[k] ?? null } }
  if (crossSiteWrite(request, String(req.headers['x-forwarded-host'] || req.headers.host || ''))) return res.status(403).json({ error: 'This request came from another site.' })
  next()
})

// Serve the app under a path prefix too (e.g. https://example.com/desq/) as well as at /.
const BASE_PATH = (process.env.BASE_PATH ?? '/desq').replace(/\/+$/, '')
if (BASE_PATH) {
  app.use((req, res, next) => {
    if (req.url === BASE_PATH || req.url.startsWith(BASE_PATH + '?')) {
      return res.redirect(301, BASE_PATH + '/' + req.url.slice(BASE_PATH.length))
    }
    if (req.url.startsWith(BASE_PATH + '/')) req.url = req.url.slice(BASE_PATH.length)
    next()
  })
}

app.use(express.json({ limit: '25mb' }))

// ---------- lobbies: the public pages and their JSON, built live from lobbies/ (in the cloud at deploy time).
// /lobby/<id> is a lobby's public page, /lobbies the app's own; the old pack pages lead to their lobby
const pathsLib = import('../public/paths.js')
const prefixOf = (req) => (BASE_PATH && req.originalUrl.startsWith(BASE_PATH + '/') ? BASE_PATH : '')
app.get(/^\/lobbies\/$/, (req, res) => res.redirect(301, prefixOf(req) + '/lobbies'))
app.get(/^\/lobby\/[a-z0-9-]+\/$/, (req, res) => res.redirect(301, BASE_PATH + req.path.replace(/\/$/, '')))
app.get(/^\/lobby\/[a-z0-9-]+$/, (req, res) => res.sendFile(path.join(ROOT, 'public', 'lobby.html')))
app.get(/^\/packs\/([a-z0-9-]+)(\.html)?$/, (req, res) => res.redirect(301, `${BASE_PATH}/lobby/${req.params[0]}`))
// the app's clean addresses (/, /review, /alg1/01/m2/3, /t/6254cb …) get the app page, with a <base> naming the root
app.get(/^\/[a-z0-9/-]*$/, async (req, res, next) => {
  if (!(await pathsLib).isAppPath(req.path)) return next()
  const html = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8').replace('<head>', `<head>\n  <base href="${prefixOf(req)}/" />`)
  res.set('cache-control', 'no-cache').type('html').send(html)
})
app.get(/^\/lobby-data\/([a-z0-9-]+)\.json$/, async (req, res) => {
  const { lobbyDataFor } = await import('../extras/lobbies.mjs')
  const r = lobbyDataFor(req.params[0])
  res.status(r.status).json(r.body)
})

// ---------- static
app.use('/', express.static(path.join(ROOT, 'public'), { extensions: ['html'] })) // /welcome is welcome.html, as in the cloud
// the editor bundle with its licence notice in front (server/vendor-notice.js), read once
let editorBundle = null
app.get('/vendor/rich-text-editor-bundle.js', (req, res) => {
  editorBundle ||= require('./vendor-notice.js').editorBundle()
  res.type('application/javascript').send(editorBundle)
})
// MathQuill styles and fonts for the formula editor (installed with rich-text-editor)
app.use('/mathquill', express.static(path.dirname(require.resolve('@digabi/mathquill/build/mathquill.css'))))
// a figure with a picture under it (as in cloud/worker.js)
app.get('/images/figure.svg', async (req, res) => {
  const { clean, render, picturesOfFigure } = await figureLib
  const fig = typeof req.query.f === 'string' && req.query.f.length <= 12000 ? clean(req.query.f) : null
  if (!fig) return res.sendStatus(400)
  const names = picturesOfFigure(fig)
  const pictures = new Map(names.map((n) => [n, readImageData(n)]).filter(([, d]) => d).map(([n, d]) => [n, `data:${d.media_type};base64,${d.data}`]))
  res.type('svg').set('Content-Security-Policy', "default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox")
    .set('Cache-Control', pictures.size === names.length ? 'private, max-age=31536000, immutable' : 'no-store').send(render(fig, { pictures }))
})
app.use('/images', express.static(IMG_DIR, { maxAge: '365d', immutable: true }))

// the formula sheet (B6): every formula rendered once, on the first request (the cloud renders it at build time)
let formulaSheet = null
app.get('/formula-sheet.json', async (req, res) => {
  formulaSheet ||= (async () => {
    const { allTex } = await import('../public/formulas.js')
    const svgs = {}
    for (const tex of allTex()) svgs[tex] = await new Promise((resolve) => latexToSvg(tex, resolve))
    return JSON.stringify(svgs)
  })()
  try {
    res.type('json').set('Cache-Control', 'public, max-age=3600').send(await formulaSheet)
  } catch (e) {
    formulaSheet = null
    res.status(500).json({ error: String(e.message || e) })
  }
})

// ---------- figures (public/figure.js): the JSON in the address, drawn as SVG; the same figure is always the same picture
app.get('/figure.svg', async (req, res) => {
  const f = typeof req.query.f === 'string' && req.query.f.length <= 12000 ? req.query.f : null
  if (!f) return res.sendStatus(400)
  const { render } = await figureLib
  res.type('svg').set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox").set('Cache-Control', 'public, max-age=31536000, immutable').send(render(f))
})

// ---------- math rendering (same MathJax setup as the exam), cached in memory
const svgCache = new Map()
const SVG_CACHE_MAX = 5000
app.get('/math.svg', (req, res) => {
  const latex = req.query.latex
  if (typeof latex !== 'string') return res.sendStatus(400)
  const key = spaced(latex)
  res.type('svg')
  // a formula's picture never changes; the error picture is kept for a few minutes only, so that a formula the
  // renderer learns later (as \cline and \multicolumn were) does not stay an error in browsers and at the edge
  const send = (svg) => res.set('Cache-Control', isErrorSvg(svg) ? 'public, max-age=300' : 'public, max-age=31536000, immutable').send(svg)
  if (svgCache.has(key)) return send(svgCache.get(key))
  latexToSvg(key, (svg, { stopped }) => {
    // a formula that ran out of time is not remembered as faulty: on a busy moment it may be a good one
    if (stopped) return res.set('Cache-Control', 'no-store').send(svg)
    if (svgCache.size >= SVG_CACHE_MAX) svgCache.delete(svgCache.keys().next().value)
    svgCache.set(key, svg)
    send(svg)
  })
})

// ---------- pasted images (screenshots of graphs etc.)
app.post('/api/images', express.raw({ type: 'image/*', limit: '20mb' }), async (req, res) => {
  // pasted pictures only (as in the cloud version)
  const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' }[String(req.headers['content-type'] || 'image/png').split(';')[0].trim().toLowerCase()]
  if (!ext || !Buffer.isBuffer(req.body)) return res.status(415).json({ error: 'Only PNG, JPEG, GIF and WebP pictures can be pasted.' })
  const { typeOfBytes } = await import('../public/picfile.js')
  if (typeOfBytes(req.body) !== String(req.headers['content-type'] || 'image/png').split(';')[0].trim().toLowerCase()) return res.status(415).json({ error: 'This file is not the picture it says it is.' })
  const name = crypto.createHash('sha1').update(req.body).digest('hex').slice(0, 16) + '.' + ext
  fs.writeFileSync(path.join(IMG_DIR, name), req.body)
  res.json({ src: '/images/' + name })
})

// ---------- tasks
const taskPath = (id) => {
  if (!/^[a-z0-9-]+$/i.test(id)) throw new Error('bad id')
  return path.join(TASK_DIR, id + '.json')
}
const readTask = (id) => JSON.parse(fs.readFileSync(taskPath(id), 'utf8'))
let plainValues = (t) => t
setsLib.then((m) => (plainValues = m.plainValues))
const writeTask = (task) => {
  plainValues(task)
  const tmp = taskPath(task.id) + '.tmp'
  fs.writeFileSync(tmp, JSON.stringify(task, null, 2))
  fs.renameSync(tmp, taskPath(task.id))
}
const tryRead = (id) => {
  try {
    return readTask(id)
  } catch {
    return null
  }
}

// ---------- version history (B2, public/versions.js): data/history/<taskId>/<key>.json, the last 50 per task
const ID_OK = (id) => /^[a-z0-9-]+$/i.test(String(id || ''))
const historyDir = (id) => {
  if (!ID_OK(id)) throw new Error('bad id')
  return path.join(DATA_DIR, 'history', id)
}
async function listVersions(id) {
  const { KEY_RE } = await versionsLib
  let files = []
  try {
    files = fs.readdirSync(historyDir(id))
  } catch {}
  return files
    .map((f) => f.replace(/\.json$/, ''))
    .filter((k) => KEY_RE.test(k))
    .sort()
    .map((key) => {
      try {
        const { fields, taskId, ...meta } = JSON.parse(fs.readFileSync(path.join(historyDir(id), key + '.json'), 'utf8'))
        return { ...meta, key }
      } catch {
        return null
      }
    })
    .filter(Boolean)
}
async function recordVersion(task, { prev = null, via = 'edit', base } = {}) {
  try {
    const { planSave, pruneKeys, isFork } = await versionsLib
    const stored = await listVersions(task.id)
    const { writes } = await planSave({ latest: stored.at(-1) || null, prev, task, via, fork: isFork(prev, { base }) })
    if (!writes.length) return
    fs.mkdirSync(historyDir(task.id), { recursive: true })
    for (const w of writes) fs.writeFileSync(path.join(historyDir(task.id), w.key + '.json'), JSON.stringify({ taskId: task.id, ...w }, null, 2))
    const keys = new Set([...stored.map((v) => v.key), ...writes.map((w) => w.key)])
    for (const k of pruneKeys(keys)) fs.rmSync(path.join(historyDir(task.id), k + '.json'), { force: true })
  } catch (e) {
    console.error('version history', task.id, e)
  }
}

// ---------- task sets (data/sets/<id>.json; deleted ones go to data/trash/sets/)
const setPath = (id) => {
  if (!/^[a-z0-9-]+$/i.test(id)) throw new Error('bad id')
  return path.join(SET_DIR, id + '.json')
}
const readSet = (id) => {
  try {
    return JSON.parse(fs.readFileSync(setPath(id), 'utf8'))
  } catch {
    return null
  }
}
const writeSet = (set) => {
  const tmp = setPath(set.id) + '.tmp'
  fs.writeFileSync(tmp, JSON.stringify(set, null, 2))
  fs.renameSync(tmp, setPath(set.id))
}
const listSets = () =>
  fs
    .readdirSync(SET_DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => readSet(f.slice(0, -5)))
    .filter(Boolean)
    .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''))

// add, remove or reorder the tasks of a set; tasks that join leave their old set, and task.setId follows
async function changeSetTasks(set, ops) {
  const { setTaskOps } = await setsLib
  const now = new Date().toISOString()
  const { set: next, added, removed } = setTaskOps(set, ops)
  const others = new Map()
  for (const id of added) {
    const t = tryRead(id)
    if (!t) {
      next.taskIds = next.taskIds.filter((x) => x !== id)
      continue
    }
    if (t.setId && t.setId !== next.id) {
      const old = others.get(t.setId) || readSet(t.setId)
      if (old) others.set(old.id, { ...old, taskIds: (old.taskIds || []).filter((x) => x !== id) })
    }
    t.setId = next.id
    writeTask(t)
  }
  for (const id of removed) {
    const t = tryRead(id)
    if (t && t.setId === next.id) {
      delete t.setId
      writeTask(t)
    }
  }
  for (const o of others.values()) writeSet({ ...o, updatedAt: now })
  next.updatedAt = now
  writeSet(next)
  return next
}

const route = (fn) => async (req, res) => {
  try {
    await fn(req, res)
  } catch (e) {
    res.status(400).json({ error: String(e.message || e) })
  }
}

// a planned lobby in full, or what a live one holds for the owner: the local server is the owner's own
app.get(/^\/api\/planned-lobby\/([a-z0-9][a-z0-9-]*)$/, async (req, res) => {
  const { lobbyDataFor } = await import('../extras/lobbies.mjs')
  const r = lobbyDataFor('planned/' + req.params[0])
  res.status(r.status).json(r.body)
})
app.get('/api/sets', (req, res) => res.json(listSets()))
app.post(
  '/api/sets',
  route(async (req, res) => {
    const { newSet } = await setsLib
    let set = newSet({ ...req.body, id: undefined })
    writeSet(set)
    if (Array.isArray(req.body.taskIds) && req.body.taskIds.length) set = await changeSetTasks(set, { add: req.body.taskIds })
    res.json(set)
  }),
)
app.get('/api/sets/:id', (req, res) => {
  const set = readSet(req.params.id)
  return set ? res.json(set) : res.status(404).json({ error: 'not found' })
})
app.put(
  '/api/sets/:id',
  route(async (req, res) => {
    const { updateSet } = await setsLib
    const set = readSet(req.params.id)
    if (!set) return res.status(404).json({ error: 'not found' })
    const next = updateSet(set, req.body || {})
    writeSet(next)
    res.json(next)
  }),
)
app.delete(
  '/api/sets/:id',
  route(async (req, res) => {
    const set = readSet(req.params.id)
    if (!set) return res.status(404).json({ error: 'not found' })
    const trash = path.join(DATA_DIR, 'trash', 'sets')
    fs.mkdirSync(trash, { recursive: true })
    for (const id of set.taskIds || []) {
      const t = tryRead(id)
      if (t && t.setId === set.id) {
        delete t.setId
        writeTask(t)
      }
    }
    fs.renameSync(setPath(set.id), path.join(trash, set.id + '.json'))
    fs.utimesSync(path.join(trash, set.id + '.json'), new Date(), new Date())
    res.json({ ok: true })
  }),
)
app.post(
  '/api/sets/:id/tasks',
  route(async (req, res) => {
    const set = readSet(req.params.id)
    if (!set) return res.status(404).json({ error: 'not found' })
    res.json(await changeSetTasks(set, req.body || {}))
  }),
)

let statusOf = () => ({})
setsLib.then((m) => (statusOf = m.taskStatus))

app.get('/api/tasks', (req, res) => {
  const tasks = fs
    .readdirSync(TASK_DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => {
      try {
        const t = JSON.parse(fs.readFileSync(path.join(TASK_DIR, f), 'utf8'))
        const last = (t.gradings || []).at(-1)
        const steps = t.lastCheck?.results || []
        return {
          id: t.id,
          title: t.title,
          subject: t.subject,
          source: t.source,
          maxPoints: t.maxPoints,
          updatedAt: t.updatedAt,
          createdAt: t.createdAt,
          lastScore: last ? last.result.points : null,
          gradedAt: last ? last.at : null,
          stepErrors: steps.filter((r) => r.status === 'error').length,
          stepWarnings: steps.filter((r) => r.status === 'warn').length,
          setId: t.setId || undefined,
          copyOf: t.copyOf || undefined,
          ...statusOf(t),
        }
      } catch {
        return null
      }
    })
    .filter(Boolean)
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
  res.json(tasks)
})

app.post('/api/tasks', route(async (req, res) => {
  const { applyTaskEdit, creationFields, newId } = await setsLib
  // dedupe: a Book / YO / Web task the notebook already has comes back as it is, with duplicate: true (the Inbox)
  const { dedupeKey, takeAssigned } = await originsLib
  const dk = req.body?.dedupe === true ? dedupeKey(req.body) : null
  const have = dk ? allTasks().find((x) => dedupeKey(x) === dk) : null
  if (have) {
    const marked = takeAssigned(have, req.body) !== false
    if (marked) writeTask(Object.assign(have, { updatedAt: new Date().toISOString() }))
    return res.json({ ...have, duplicate: true, ...(marked ? { marked } : {}) })
  }
  const now = new Date().toISOString()
  const id = newId(now)
  const task = {
    id,
    title: req.body.title || 'Untitled task',
    subject: req.body.subject || 'Mathematics (long)',
    source: req.body.source || '',
    maxPoints: req.body.maxPoints ?? 12,
    promptHtml: req.body.promptHtml || '',
    promptHtmlFi: req.body.promptHtmlFi || '',
    promptFiSourceHash: req.body.promptHtmlFi ? sha256(req.body.promptHtml || '') : null,
    promptFiHash: req.body.promptHtmlFi ? sha256(req.body.promptHtmlFi) : null,
    guidelines: await unsealed(req.body.guidelines),
    answerHtml: '',
    answerText: '',
    createdAt: now,
    updatedAt: now,
    lastCheck: null,
    gradings: [],
  }
  if (req.body.parts) applyTaskEdit(task, { parts: req.body.parts }, ['parts'])
  creationFields(task, req.body)
  writeTask(task)
  // a new task made inside a set
  const set = typeof req.body.setId === 'string' ? readSet(req.body.setId) : null
  if (set) {
    await changeSetTasks(set, { add: [task.id], index: Number.isInteger(req.body.index) ? req.body.index : undefined })
    task.setId = set.id
  }
  res.json(task)
}))

// the line that stands for a ready-made task's guidelines (public/sealed.js) -> the text: this server is its owner's own
async function unsealed(text) {
  const ref = (await import('../public/sealed.js')).sealedRef(text)
  return ref ? (await import('../extras/lobbies.mjs')).guidelinesOf(ref) || text : text || ''
}
app.get('/api/tasks/:id', async (req, res) => {
  try {
    const t = readTask(req.params.id)
    res.json({ ...t, guidelines: await unsealed(t.guidelines) })
  } catch {
    res.sendStatus(404)
  }
})

const EDITABLE = ['title', 'subject', 'source', 'maxPoints', 'promptHtml', 'promptHtmlFi', 'guidelines', 'answerHtml', 'answerText', 'parts', 'gradingMode', 'packRef', 'skills', 'tools', 'originKind', 'assigned', 'training', 'help', 'moveOn', 'doc', 'deck']
const sha256 = (s) => crypto.createHash('sha256').update(String(s || ''), 'utf8').digest('hex')
app.put('/api/tasks/:id', async (req, res) => {
  try {
    const { applyTaskEdit, modeChange, leanState } = await setsLib
    const task = tryRead(req.params.id)
    // deleted (in the trash) or never there: the app keeps the edit and offers to save it as a new task
    if (!task) return res.status(404).json({ error: 'not found' })
    const prev = structuredClone(task)
    const before = { en: task.promptHtml || '', fi: task.promptHtmlFi || '' }
    applyTaskEdit(task, req.body, EDITABLE)
    // both statements changed in one request (e.g. a task-writing chat): they belong together
    if ((task.promptHtml || '') !== before.en && (task.promptHtmlFi || '') !== before.fi && (task.promptHtmlFi || '').trim()) {
      task.promptFiSourceHash = sha256(task.promptHtml)
      task.promptFiHash = sha256(task.promptHtmlFi)
    }
    task.updatedAt = req.query.via === 'repair' ? (await repairLib).repairStamp(prev.updatedAt) : new Date().toISOString()
    writeTask(task)
    await recordVersion(task, { prev, via: req.query.via === 'drive' ? 'drive' : 'edit', base: req.body.base })
    const refused = 'gradingMode' in req.body ? modeChange(task, req.body.gradingMode) : null
    res.json({ ok: true, updatedAt: task.updatedAt, gradingMode: task.gradingMode || 'drill', leanState: leanState(task), ...(refused && !refused.ok ? { refused: refused.error } : {}) })
  } catch (e) {
    res.status(400).json({ error: String(e.message || e) })
  }
})

app.delete('/api/tasks/:id', (req, res) => {
  try {
    const trash = path.join(DATA_DIR, 'trash')
    fs.mkdirSync(trash, { recursive: true })
    const t = tryRead(req.params.id)
    fs.renameSync(taskPath(req.params.id), path.join(trash, req.params.id + '.json'))
    fs.utimesSync(path.join(trash, req.params.id + '.json'), new Date(), new Date()) // the trash view shows when
    // it leaves its set (the trashed copy keeps setId, so a restore can put it back)
    const set = t?.setId ? readSet(t.setId) : null
    if (set) writeSet({ ...set, taskIds: (set.taskIds || []).filter((x) => x !== t.id), updatedAt: new Date().toISOString() })
    res.json({ ok: true })
  } catch (e) {
    res.status(400).json({ error: String(e.message || e) })
  }
})

// ---------- version history and the trash (B2)
app.get(
  '/api/tasks/:id/versions',
  route(async (req, res) => {
    res.json((await listVersions(req.params.id)).reverse().map(({ hash, ...v }) => v))
  }),
)
const readVersion = async (id, key) => {
  const { KEY_RE } = await versionsLib
  if (!KEY_RE.test(key)) return null
  try {
    return JSON.parse(fs.readFileSync(path.join(historyDir(id), key + '.json'), 'utf8'))
  } catch {
    return null
  }
}
app.get(
  '/api/tasks/:id/versions/:key',
  route(async (req, res) => {
    const v = await readVersion(req.params.id, req.params.key)
    return v ? res.json(v) : res.status(404).json({ error: 'not found' })
  }),
)
app.post(
  '/api/tasks/:id/versions/:key/restore',
  route(async (req, res) => {
    const { applyTaskEdit } = await setsLib
    const { FIELDS } = await versionsLib
    const t = tryRead(req.params.id)
    const v = t && (await readVersion(req.params.id, req.params.key))
    if (!v) return res.status(404).json({ error: 'not found' })
    const prev = structuredClone(t)
    applyTaskEdit(t, { ...v.fields, parts: v.fields.parts || [] }, FIELDS)
    if ((t.promptHtml || '') !== (prev.promptHtml || '') && (t.promptHtmlFi || '') !== (prev.promptHtmlFi || '') && (t.promptHtmlFi || '').trim()) {
      t.promptFiSourceHash = sha256(t.promptHtml)
      t.promptFiHash = sha256(t.promptHtmlFi)
    }
    t.updatedAt = new Date().toISOString()
    writeTask(t)
    await recordVersion(t, { prev, via: 'restore' })
    res.json(t)
  }),
)
const TRASH_DIR = path.join(DATA_DIR, 'trash')
const readJson = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    return null
  }
}
app.get('/api/trash', (req, res) => {
  const list = (dir) => {
    try {
      return fs.readdirSync(dir).filter((f) => /^[a-z0-9-]+\.json$/i.test(f))
    } catch {
      return []
    }
  }
  const at = (file) => fs.statSync(file).mtime.toISOString() // set when it was moved here
  const tasks = list(TRASH_DIR).map((f) => {
    const x = readJson(path.join(TRASH_DIR, f)) || {}
    return { id: f.slice(0, -5), title: x.title || 'Untitled', subject: x.subject || '', setId: x.setId || undefined, deletedAt: at(path.join(TRASH_DIR, f)) }
  })
  const sets = list(path.join(TRASH_DIR, 'sets')).map((f) => {
    const x = readJson(path.join(TRASH_DIR, 'sets', f)) || {}
    return { id: f.slice(0, -5), title: x.title || 'Untitled', course: x.course || '', subject: x.subject || '', taskCount: (x.taskIds || []).length, deletedAt: at(path.join(TRASH_DIR, 'sets', f)) }
  })
  const newest = (a, b) => b.deletedAt.localeCompare(a.deletedAt)
  res.json({ tasks: tasks.sort(newest), sets: sets.sort(newest) })
})
app.post(
  '/api/trash/tasks/:id/restore',
  route(async (req, res) => {
    const id = req.params.id
    if (!ID_OK(id)) return res.status(404).json({ error: 'not found' })
    const file = path.join(TRASH_DIR, id + '.json')
    const t = readJson(file)
    if (!t) return res.status(404).json({ error: 'not found' })
    if (fs.existsSync(taskPath(id))) return res.status(409).json({ error: 'A task with this id is already in the notebook.' })
    const setId = t.setId
    delete t.setId
    t.updatedAt = new Date().toISOString()
    writeTask(t)
    fs.rmSync(file)
    let set = setId && ID_OK(setId) ? readSet(setId) : null
    if (set) set = await changeSetTasks(set, { add: [id] })
    else if (setId && ID_OK(setId)) {
      const sfile = path.join(TRASH_DIR, 'sets', setId + '.json')
      const ts = readJson(sfile)
      if (ts && !(ts.taskIds || []).includes(id)) {
        const mtime = fs.statSync(sfile).mtime
        fs.writeFileSync(sfile, JSON.stringify({ ...ts, taskIds: [...(ts.taskIds || []), id] }, null, 2))
        fs.utimesSync(sfile, mtime, mtime)
      }
    }
    res.json({ ok: true, task: { id, title: t.title, setId: set ? set.id : undefined }, set: set ? { id: set.id, title: set.title } : null })
  }),
)
app.post(
  '/api/trash/sets/:id/restore',
  route(async (req, res) => {
    const id = req.params.id
    if (!ID_OK(id)) return res.status(404).json({ error: 'not found' })
    const file = path.join(TRASH_DIR, 'sets', id + '.json')
    const set = readJson(file)
    if (!set) return res.status(404).json({ error: 'not found' })
    if (readSet(id)) return res.status(409).json({ error: 'A set with this id is already in the notebook.' })
    const ids = (set.taskIds || []).filter(ID_OK)
    let next = { ...set, taskIds: [], updatedAt: new Date().toISOString() }
    writeSet(next)
    fs.rmSync(file)
    const back = ids.filter((tid) => {
      const t = tryRead(tid)
      return t && !t.setId
    })
    if (back.length) next = await changeSetTasks(next, { add: back })
    res.json({ ok: true, set: next, tasks: back.length, left: ids.length - back.length })
  }),
)

// ---------- the text of every task for searching (B3, public/search.js)
app.get(
  '/api/search-index',
  route(async (req, res) => {
    const { searchDoc } = await searchLib
    res.json(fs.readdirSync(TASK_DIR).filter((f) => f.endsWith('.json')).map((f) => tryRead(f.slice(0, -5))).filter(Boolean).map(searchDoc))
  }),
)

// ---------- the progress page (B5, public/progress.js) and the graders' comments grouped by topic
const allTasks = () => fs.readdirSync(TASK_DIR).filter((f) => f.endsWith('.json')).map((f) => tryRead(f.slice(0, -5))).filter(Boolean)
app.get(
  '/api/progress-data',
  route(async (req, res) => {
    const { progressDoc } = await progressLib
    res.json(allTasks().map(progressDoc))
  }),
)
app.post(
  '/api/progress/topics',
  route(async (req, res) => {
    const { progressDoc, progressModel, topicItems } = await progressLib
    const { groupIssues, mockTopics, topicsKey } = await topicsLib
    const lang = req.body?.lang === 'fi' ? 'fi' : 'en'
    const items = topicItems(progressModel(allTasks().map(progressDoc), listSets()).issues)
    if (!items.length) return res.json({ topics: [], at: null })
    const key = await topicsKey(items, lang)
    const file = path.join(DATA_DIR, 'meta', `progress-topics-${lang}.json`)
    const cached = readJson(file)
    if (cached?.key === key) return res.json({ topics: cached.topics, at: cached.at, cached: true })
    let topics
    if (process.env.GRADER_MOCK === '1') topics = mockTopics(items, lang)
    else if (!process.env.ANTHROPIC_API_KEY) return res.status(501).json({ error: 'Grouping by topic needs the Claude API.', code: 'off' })
    else topics = await groupIssues(items, { lang, apiKey: process.env.ANTHROPIC_API_KEY, model: process.env.CLAUDE_MODEL, baseUrl: process.env.ANTHROPIC_BASE_URL })
    const at = new Date().toISOString()
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, JSON.stringify({ key, topics, at }, null, 2))
    res.json({ topics, at })
  }),
)

// ---------- everything at once: the same /api/export and /api/import as the cloud version
app.get('/api/export', (req, res) => {
  const tasks = fs.readdirSync(TASK_DIR).filter((f) => f.endsWith('.json')).map((f) => tryRead(f.slice(0, -5))).filter(Boolean)
  const images = fs.readdirSync(IMG_DIR).map((name) => ({ name, size: fs.statSync(path.join(IMG_DIR, name)).size }))
  let trash = []
  try {
    trash = fs.readdirSync(path.join(DATA_DIR, 'trash')).filter((f) => /^[a-z0-9-]+\.json$/i.test(f)).map((f) => f.slice(0, -5))
  } catch {}
  res.json({ exportedAt: new Date().toISOString(), tasks, sets: listSets(), images, trash })
})
// sets: whole sets; set: one set (new, or an existing id) that gets all the imported tasks; setId: an existing set
app.post(
  '/api/import',
  route(async (req, res) => {
    const { importedSet, newSet, updateSet, importedParts, partsTotal, protectScored, lobbySetKey, newId } = await setsLib
    const { dedupeKey, originSetKey, cleanOrigin, withGuideSource, cleanAssigned, cleanTraining, takeAssigned } = await originsLib
    const { cleanTitles } = await titlesLib
    const { cleanTools } = await import('../public/tasktools.js')
    const body = req.body || {}
    const sets = new Map()
    for (const s of Array.isArray(body.sets) ? body.sets : []) {
      if (!s || typeof s !== 'object') continue
      const set = importedSet(s)
      writeSet(set)
      sets.set(set.id, set)
    }
    let target = null
    if (body.set && typeof body.set === 'object') {
      // a lobby level set (lobby, topic, level) is found by that key, so tasks land in the set the notebook has
      const key = lobbySetKey(body.set)
      const okey = key ? null : originSetKey(body.set) // the Book / YO / Web set of a topic
      const existing = /^[a-z0-9-]+$/i.test(body.set.id || '') ? readSet(body.set.id) : key || okey ? listSets().find((x) => (key ? lobbySetKey(x) === key : originSetKey(x) === okey)) || null : null
      target = existing ? updateSet(existing, body.set) : newSet(body.set)
      writeSet(target)
    } else if (typeof body.setId === 'string') target = readSet(body.setId)
    const ids = []
    const now = new Date().toISOString()
    // dedupe by origin and source: a task the notebook has under another id is skipped
    const incoming = (Array.isArray(body.tasks) ? body.tasks : []).filter((t) => t && typeof t === 'object')
    const known = new Map()
    if (incoming.some((t) => dedupeKey(t))) for (const x of allTasks()) if (dedupeKey(x)) known.set(dedupeKey(x), x.id)
    const skipped = []
    for (const t of incoming) {
      const dk = dedupeKey(t)
      if (dk && !t.id) t.id = newId(now)
      if (!/^[a-z0-9-]+$/i.test(t.id || '')) continue
      if (dk && known.has(dk) && known.get(dk) !== t.id) {
        const had = tryRead(known.get(dk))
        const marked = had && takeAssigned(had, t) !== false
        if (marked) writeTask(Object.assign(had, { updatedAt: now }))
        skipped.push({ id: known.get(dk), source: t.source, ...(marked ? { marked } : {}) })
        continue
      }
      if (dk) known.set(dk, t.id)
      // a task sent by a helper may be only its content: the rest a task needs
      if (!Array.isArray(t.gradings)) {
        t.gradings = []
        if (cleanOrigin(t.originKind) && typeof t.guidelines === 'string') t.guidelines = withGuideSource(t.guidelines)
      }
      t.title = typeof t.title === 'string' && t.title.trim() ? t.title : 'Untitled task'
      t.subject = typeof t.subject === 'string' && t.subject ? t.subject : 'Mathematics (long)'
      t.createdAt = typeof t.createdAt === 'string' ? t.createdAt : now
      t.updatedAt = typeof t.updatedAt === 'string' ? t.updatedAt : now
      if (cleanOrigin(t.originKind)) t.originKind = cleanOrigin(t.originKind)
      else delete t.originKind
      if (cleanAssigned(t.assigned)) t.assigned = cleanAssigned(t.assigned)
      else delete t.assigned
      if (cleanTraining(t.training)) t.training = cleanTraining(t.training)
      else delete t.training
      if (body.source !== 'browser') t.importedAt = now // Today's activity: the last import of this task
      if (t.promptHtmlFi && !t.promptFiSourceHash) {
        t.promptFiSourceHash = sha256(t.promptHtml || '')
        t.promptFiHash = sha256(t.promptHtmlFi)
      }
      if (t.parts) {
        t.parts = importedParts(t.parts)
        if (!t.parts) delete t.parts
        else t.maxPoints = partsTotal(t.parts)
      }
      const old = tryRead(t.id)
      if (t.gradingMode !== 'scored') delete t.gradingMode
      if (t.allowStepCheck !== true) delete t.allowStepCheck
      if (cleanTools(t.tools)) t.tools = cleanTools(t.tools)
      else delete t.tools
      const titles = cleanTitles(t.titles, t.title) || cleanTitles(old?.titles, t.title)
      if (titles) t.titles = titles
      else delete t.titles
      protectScored(old, t) // an official grading can't be changed or cleared
      if (!t.setId && old?.setId) t.setId = old.setId
      if (t.setId && !sets.has(t.setId) && !readSet(t.setId)) delete t.setId
      writeTask(t)
      if (old) await recordVersion(t, { prev: old, via: 'import' })
      ids.push(t.id)
    }
    if (target) target = await changeSetTasks(target, { add: ids, order: [...(target.taskIds || []).filter((id) => !ids.includes(id)), ...ids] })
    res.json({ imported: ids.length, skipped: skipped.length, duplicates: skipped, sets: sets.size, set: target ? { id: target.id, title: target.title } : null })
  }),
)

// ---------- step checking (SymPy worker)
const checker = new StepChecker(ROOT)
// partId: the check of one part of a task in parts. Scored tasks keep their step checks here (only the cloud
// version holds them back until the official grading).
app.post('/api/tasks/:id/check', async (req, res) => {
  try {
    const items = req.body.items || []
    const task = readTask(req.params.id)
    const part = req.body.partId ? (task.parts || []).find((p) => p.id === req.body.partId) : null
    if (req.body.partId && !part) return res.status(404).json({ error: 'not found' })
    const out = await checker.check(items, '', { physics: (await import('../public/calcrule.js')).isPhysics(task) })
    const fresh = readTask(req.params.id)
    const check = { at: new Date().toISOString(), items, results: out.results || [] }
    const target = part ? (fresh.parts || []).find((p) => p.id === part.id) : fresh
    ;(await learningLib).settleHelp(fresh)
    if (target) target.lastCheck = check
    // Check steps before the first try is help, the check that Grade makes is not
    if (req.body.auto !== true) (await learningLib).markHelp(fresh, 'steps', check.at)
    writeTask(fresh)
    res.json(check)
  } catch (e) {
    res.status(500).json({ error: String(e.message || e) })
  }
})

// the calculator in an answer (public/calcui.js): the browser's own route here, and the container's for the Worker
app.post(['/api/calc', '/internal/calc'], async (req, res) => {
  try {
    const out = await checker.calc((await calcLib).cleanWork(req.body), whoOf(req))
    if (out.error) throw new Error('This could not be worked out.')
    res.json({ results: out.results || [] })
  } catch (e) {
    res.status(e.status || 500).json({ error: String(e.message || e) })
  }
})

// ---------- Lean proof checking (part C): LEAN_URL is a running checker/lean/server.mjs; GRADER_MOCK=1 gives made-up
// results without Lean or the API (for tests)
const LEAN_URL = (process.env.LEAN_URL || '').replace(/\/+$/, '')
const leanMock = () => process.env.GRADER_MOCK === '1' && !LEAN_URL
const leanAvailable = () => leanMock() || Boolean(LEAN_URL && process.env.ANTHROPIC_API_KEY)
async function leanHealth() {
  if (leanMock()) return { ready: true, lean: 'mock', mathlib: 'mock' }
  try {
    const r = await fetch(LEAN_URL + '/health')
    return await r.json()
  } catch (e) {
    return { ready: false, starting: true, error: String(e.message || e) }
  }
}
async function leanCheck(source, theorem) {
  const r = await fetch(LEAN_URL + '/check', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ source, theorem }) })
  const data = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(data.error || `Lean ${r.status}`)
  return data
}
app.get('/api/lean/status', async (req, res) => {
  if (!leanAvailable()) return res.json({ available: false })
  res.json({ available: true, ...(await leanHealth()) })
})
app.post('/api/tasks/:id/lean', async (req, res) => {
  try {
    if (!leanAvailable()) return res.status(503).json({ error: 'Lean checking is not set up here (set LEAN_URL and ANTHROPIC_API_KEY).' })
    const { leanAction } = await leanLib
    const body = req.body || {}
    const action = String(body.action || '')
    const partId = typeof body.partId === 'string' ? body.partId : null
    const target = (t) => (partId ? (t.parts || []).find((p) => p.id === partId) : t)
    const task = tryRead(req.params.id)
    const x = task && target(task)
    if (!x) return res.status(404).json({ error: 'not found' })
    if ((action === 'statement' || action === 'run') && !(await leanHealth()).ready) {
      return res.status(503).json({ error: 'Lean is starting (loading Mathlib takes a few minutes). Desq tries again by itself.', starting: true })
    }
    const lean = await leanAction({
      action, lean: x.lean, body, lang: body.lang === 'fi' ? 'fi' : 'en', check: leanCheck, mock: leanMock(),
      apiKey: process.env.ANTHROPIC_API_KEY, model: process.env.LEAN_MODEL, baseUrl: process.env.ANTHROPIC_BASE_URL,
    })
    const fresh = tryRead(req.params.id)
    const y = fresh && target(fresh)
    if (!y) return res.status(404).json({ error: 'not found' })
    if (action === 'statement' && ((y.promptHtml || '') !== (x.promptHtml || '') || (fresh.promptHtml || '') !== (task.promptHtml || ''))) return res.status(409).json({ error: 'The task statement was edited meanwhile. Formalise it again.' })
    if (action !== 'statement' && (y.lean?.statement !== x.lean?.statement || (action === 'run' && !y.lean?.approvedAt))) return res.status(409).json({ error: 'The Lean statement changed meanwhile. Approve it again.' })
    y.lean = lean
    writeTask(fresh)
    res.json({ lean })
  } catch (e) {
    res.status(e.status || 500).json({ error: String(e.message || e) })
  }
})

// ---------- the titles of these tasks in English and Finnish (public/titles.js), as in the cloud version
app.post('/api/titles', route(async (req, res) => {
  const { cleanTitles, titlesOf, needsTitles } = await titlesLib
  const { makeTitles, TITLES_AT_ONCE } = await import('./titles.mjs')
  const ids = [...new Set(Array.isArray(req.body?.ids) ? req.body.ids : [])].filter((id) => /^[a-z0-9-]+$/i.test(id)).slice(0, TITLES_AT_ONCE)
  const tasks = ids.map(tryRead).filter(Boolean)
  const made = await makeTitles(tasks.filter(needsTitles), { apiKey: process.env.ANTHROPIC_API_KEY, model: process.env.TRANSLATE_MODEL || process.env.CLAUDE_MODEL, baseUrl: process.env.ANTHROPIC_BASE_URL })
  const titles = {}
  for (const { id } of tasks) {
    const t = tryRead(id) // read again: it may have been edited meanwhile
    const now = t && cleanTitles(made.get(id), t.title)
    if (now) {
      t.titles = now
      writeTask(t)
    }
    if (t && titlesOf(t)) titles[id] = titlesOf(t)
  }
  res.json({ titles })
}))

// ---------- the marking guidelines in the other language, for reading (server/guide.mjs), kept by their text
app.post('/api/tasks/:id/guide', route(async (req, res) => {
  const task = tryRead(req.params.id)
  if (!task) return res.status(404).json({ error: 'not found' })
  const to = req.body?.to === 'fi' ? 'fi' : 'en'
  const file = path.join(DATA_DIR, 'meta', 'guides', to, sha256(task.guidelines || '') + '.json')
  if (fs.existsSync(file)) return res.json(JSON.parse(fs.readFileSync(file, 'utf8')))
  const { translateGuide } = await import('./guide.mjs')
  const texts = await translateGuide(task, { to, apiKey: process.env.ANTHROPIC_API_KEY, model: process.env.TRANSLATE_MODEL || process.env.CLAUDE_MODEL, baseUrl: process.env.ANTHROPIC_BASE_URL })
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, JSON.stringify({ texts }))
  res.json({ texts })
}))

// ---------- the task statement in the other language (Claude API), made after one of them is saved.
// from: 'en' (English edited -> make the Finnish) or 'fi' (Finnish edited -> make the English)
app.post('/api/tasks/:id/translate', async (req, res) => {
  try {
    const from = req.body?.from === 'fi' ? 'fi' : 'en'
    // partId: one part's statement; otherwise the task's own (the introduction of a task in parts)
    const partId = typeof req.body?.partId === 'string' ? req.body.partId : null
    const target = (t) => (partId ? (t.parts || []).find((p) => p.id === partId) : t)
    const task = target(readTask(req.params.id))
    if (!task) return res.status(404).json({ error: 'not found' })
    const pair = (t, extra = {}) => ({ partId, promptHtml: t.promptHtml || '', promptHtmlFi: t.promptHtmlFi || '', promptFiSourceHash: t.promptFiSourceHash, promptFiHash: t.promptFiHash, ...extra })
    const source = (from === 'en' ? task.promptHtml : task.promptHtmlFi) || ''
    const hash = sha256(source)
    if ((from === 'en' ? task.promptFiSourceHash : task.promptFiHash) === hash) return res.json(pair(task, { cached: true }))
    const { translateHtml } = await import('./translate.mjs')
    const out = source.trim()
      ? await translateHtml(source, { from, apiKey: process.env.ANTHROPIC_API_KEY, model: process.env.TRANSLATE_MODEL || process.env.CLAUDE_MODEL, baseUrl: process.env.ANTHROPIC_BASE_URL })
      : ''
    const whole = readTask(req.params.id)
    const fresh = target(whole)
    if (!fresh) return res.status(404).json({ error: 'not found' })
    if (sha256((from === 'en' ? fresh.promptHtml : fresh.promptHtmlFi) || '') !== hash) return res.json(pair(fresh, { stale: true }))
    if (from === 'en') fresh.promptHtmlFi = out
    else fresh.promptHtml = out
    fresh.promptFiSourceHash = sha256(fresh.promptHtml)
    fresh.promptFiHash = sha256(fresh.promptHtmlFi)
    writeTask(whole)
    await recordVersion(whole, { via: 'edit' }) // the translation joins the edit it follows
    res.json(pair(fresh))
  } catch (e) {
    res.status(500).json({ error: String(e.message || e) })
  }
})

// ---------- grading (Claude API)
// a stored images/<name> as the grader takes it: { media_type, data (base64) }, or null when it is missing
function readImageData(name) {
  const file = path.join(IMG_DIR, path.basename(name))
  if (!fs.existsSync(file)) return null
  const ext = path.extname(file).slice(1).toLowerCase()
  const media = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : ext === 'gif' ? 'image/gif' : ext === 'webp' ? 'image/webp' : 'image/png'
  return { media_type: media, data: fs.readFileSync(file).toString('base64') }
}

// student or teacher, the school's courses and the subjects (public/profile.js); in the cloud: cloud/account.mjs
const ACCOUNT_FILE = path.join(DATA_DIR, 'account.json')
const profileModule = import('../public/profile.js')
const ownAiModule = import('../public/own-ai.js')
const readAccount = () => {
  try {
    return JSON.parse(fs.readFileSync(ACCOUNT_FILE, 'utf8'))
  } catch {
    return null
  }
}
app.put('/api/account', async (req, res) => {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) return res.status(400).json({ error: 'not an object' })
  const { clean } = await profileModule
  const { cleanAi } = await ownAiModule
  const profile = clean({ ...readAccount(), ...req.body })
  const ai = cleanAi('ai' in req.body ? req.body.ai : readAccount()?.ai) // the AI they chose (public/own-ai.js)
  fs.writeFileSync(ACCOUNT_FILE + '.tmp', JSON.stringify({ ...profile, ...(ai ? { ai } : {}) }))
  fs.renameSync(ACCOUNT_FILE + '.tmp', ACCOUNT_FILE)
  res.json({ ok: true, profile, ai })
})

// the reader's own settings that follow the account (the Arrange layout, quick actions): one small JSON object
const PREFS_FILE = path.join(DATA_DIR, 'prefs.json')
app.get('/api/prefs', (req, res) => {
  try {
    res.json(JSON.parse(fs.readFileSync(PREFS_FILE, 'utf8')))
  } catch {
    res.json({})
  }
})
app.put('/api/prefs', (req, res) => {
  const body = req.body
  if (!body || typeof body !== 'object' || Array.isArray(body)) return res.status(400).json({ error: 'not an object' })
  const text = JSON.stringify(body)
  if (text.length > 64 * 1024) return res.status(413).json({ error: 'settings too large' })
  fs.writeFileSync(PREFS_FILE + '.tmp', text)
  fs.renameSync(PREFS_FILE + '.tmp', PREFS_FILE)
  res.json({ ok: true })
})

// where the road of Academy begins, as in the cloud version (public/academy.js)
const academyLib = import('../public/academy.js')
const ACADEMY_FILE = path.join(DATA_DIR, 'academy.json')
const readAcademy = (A) => {
  try {
    return A.cleanRecord(JSON.parse(fs.readFileSync(ACADEMY_FILE, 'utf8')))
  } catch {
    return {}
  }
}
app.get('/api/academy', route(async (req, res) => res.json(readAcademy(await academyLib))))
app.put('/api/academy', route(async (req, res) => {
  const A = await academyLib
  const change = A.cleanChange(req.body)
  const space = req.body?.space
  if (!A.SUBJECTS.includes(space) || !Object.keys(change).length) return res.status(400).json({ error: 'no change' })
  const was = readAcademy(A)
  const record = { ...was, [space]: A.withChange(was[space], change) }
  fs.writeFileSync(ACADEMY_FILE + '.tmp', JSON.stringify(record))
  fs.renameSync(ACADEMY_FILE + '.tmp', ACADEMY_FILE)
  res.json(record)
}))

// the student's own templates of the figure builder, as in the cloud version (public/templates.js)
const templatesLib = import('../public/templates.js')
const TEMPLATES_FILE = path.join(DATA_DIR, 'templates.json')
const readTemplates = () => (fs.existsSync(TEMPLATES_FILE) ? JSON.parse(fs.readFileSync(TEMPLATES_FILE, 'utf8')) : {})
app.get('/api/templates', route(async (req, res) => res.json(readTemplates())))
app.put('/api/templates', route(async (req, res) => {
  const T = await templatesLib
  const change = T.cleanChange(req.body)
  if (!Object.keys(change).length) return res.status(400).json({ error: 'no change' })
  fs.writeFileSync(TEMPLATES_FILE + '.tmp', JSON.stringify(T.withChange(readTemplates(), change)))
  fs.renameSync(TEMPLATES_FILE + '.tmp', TEMPLATES_FILE)
  res.json({ ok: true })
}))

// the exam days written by hand on the Exams page (public/examdays.js); the calendar link itself needs the cloud version
const examDaysLib = import('../public/examdays.js')
const EXAM_DAYS_FILE = path.join(DATA_DIR, 'exam-days.json')
const readExamDays = () => {
  try {
    return JSON.parse(fs.readFileSync(EXAM_DAYS_FILE, 'utf8')).days || []
  } catch {
    return []
  }
}
const writeExamDays = (res, days) => {
  fs.writeFileSync(EXAM_DAYS_FILE + '.tmp', JSON.stringify({ days }))
  fs.renameSync(EXAM_DAYS_FILE + '.tmp', EXAM_DAYS_FILE)
  res.json({ days })
}
app.get('/api/exam-days', (req, res) => res.json({ days: readExamDays() }))
app.post(
  '/api/exam-days',
  route(async (req, res) => {
    const { cleanDay, MAX_DAYS } = await examDaysLib
    const day = cleanDay(req.body, `${new Date().toISOString().slice(0, 10)}-${crypto.randomBytes(4).toString('hex')}`)
    if (!day) return res.status(400).json({ error: 'Pick a day first.' })
    const days = readExamDays()
    if (days.length >= MAX_DAYS) return res.status(409).json({ error: `There is room for ${MAX_DAYS} exam days. Remove some old ones first.` })
    writeExamDays(res, [...days, day])
  }),
)
app.put(
  '/api/exam-days/:id',
  route(async (req, res) => {
    const day = (await examDaysLib).cleanDay(req.body, req.params.id)
    if (!day) return res.status(400).json({ error: 'Pick a day first.' })
    const days = readExamDays()
    if (!days.some((d) => d.id === day.id)) return res.status(404).json({ error: 'not found' })
    writeExamDays(res, days.map((d) => (d.id === day.id ? day : d)))
  }),
)
app.delete('/api/exam-days/:id', (req, res) => writeExamDays(res, readExamDays().filter((d) => d.id !== req.params.id)))

app.get('/api/config', (req, res) => {
  res.json({
    hasApiKey: Boolean(process.env.ANTHROPIC_API_KEY) || process.env.GRADER_MOCK === '1',
    canTranslate: Boolean(process.env.ANTHROPIC_API_KEY),
    canTranslateGuides: Boolean(process.env.ANTHROPIC_API_KEY),
    canGroupTopics: Boolean(process.env.ANTHROPIC_API_KEY) || process.env.GRADER_MOCK === '1',
    tutor: Boolean(process.env.TUTOR_API_KEY || process.env.ANTHROPIC_API_KEY) || process.env.GRADER_MOCK === '1',
    hear: process.env.GRADER_MOCK === '1', // dictation runs on Cloudflare (server/hear.mjs); here only in tests
    canLean: leanAvailable(),
    canTypeset: texAvailable(),
    profile: readAccount(),
    ai: readAccount()?.ai || null,
    model: process.env.CLAUDE_MODEL || 'claude-opus-5-6',
  })
})

// ---------- Desq AI (server/tutor.mjs): one JSON object per line, what it is doing as it happens, then the reply
app.post('/api/tutor', async (req, res) => {
  const { tutorReply, readRequest, TutorError, EXAM_CLOSED } = await tutorLib
  const { tutorHeld } = await setsLib
  const key = process.env.TUTOR_API_KEY || process.env.ANTHROPIC_API_KEY
  const mock = !key && process.env.GRADER_MOCK === '1'
  if (!key && !mock) return res.status(503).json({ error: 'Desq AI needs an API key in .env.' })
  try {
    if (tutorHeld(listSets(), readRequest(req.body).taskId)) return res.status(403).json({ error: EXAM_CLOSED, code: 'exam' })
  } catch (e) {
    return res.status(400).json({ error: e instanceof TutorError ? e.message : 'not a message' })
  }
  res.set({ 'content-type': 'application/x-ndjson', 'cache-control': 'no-store' })
  const say = (o) => res.write(JSON.stringify(o) + '\n')
  try {
    const { parts } = await tutorReply({ request: req.body, apiKey: key, baseUrl: process.env.ANTHROPIC_BASE_URL, model: process.env.TUTOR_MODEL, guardModel: process.env.TUTOR_GUARD_MODEL, mock, onStage: (stage) => say({ stage }) })
    say({ parts })
  } catch (e) {
    if (!(e instanceof TutorError)) console.error(e)
    say({ error: e instanceof TutorError ? e.message : 'Desq AI could not answer. Try again.' })
  }
  res.end()
})

app.post('/api/tutor/hear', express.raw({ type: 'audio/wav', limit: '5mb' }), async (req, res) => {
  const { hear } = await import('./hear.mjs')
  if (process.env.GRADER_MOCK !== '1') return res.status(404).json({ error: 'not found' })
  const { tutorHeld } = await setsLib
  if (tutorHeld(listSets(), String(req.query.task || ''))) return res.status(403).json({ error: 'Desq AI is closed during an exam. It is back when you submit it.', code: 'exam' })
  try {
    res.json({ text: await hear({ bytes: new Uint8Array(req.body), lang: req.query.lang, mock: true }) })
  } catch (e) {
    res.status(400).json({ error: String(e.message || e) })
  }
})

// the grading that runs was started by mistake: its result is not kept
app.post('/api/tasks/:id/grade/stop', async (req, res) => {
  try {
    const { callOff } = await setsLib
    const task = readTask(req.params.id)
    const stopped = callOff(task, req.body?.run)
    if (stopped) writeTask(task)
    res.json({ stopped })
  } catch (e) {
    res.status(404).json({ error: String(e.message || e) })
  }
})
app.post('/api/tasks/:id/grade', async (req, res) => {
  try {
    const { gradeParts, recordGrading, wasCalledOff, effectiveMode, gradingWaits, GRADING_WAITS, taskLeanSummary } = await setsLib
    const task = readTask(req.params.id)
    const set = task.setId ? readSet(task.setId) : null
    if (gradingWaits(set)) return res.status(403).json({ error: GRADING_WAITS })
    const lang = req.body.lang === 'fi' ? 'fi' : 'en'
    const items = req.body.items || []
    const promptItems = req.body.promptItems || []
    const parts = gradeParts(task, req.body.parts)
    // a grading runs on the saved answer only: what was sent must hold the formulas of what is stored
    const { sentMatchesSaved, NOT_SAVED } = await answerLib
    if (!sentMatchesSaved(task, items, parts)) return res.status(409).json({ error: NOT_SAVED, code: 'answer-not-saved' })
    const version = { key: (await listVersions(task.id)).at(-1)?.key || null, at: task.updatedAt }
    const { gradeAnswer } = await gradeLib
    const result = await gradeAnswer({
      task: { ...task, guidelines: await unsealed(task.guidelines), leanSummary: taskLeanSummary(task, items), mechanical: (await learningLib).isMechanical(task, set), toolUse: (await import('../public/calcrule.js')).toolUse(task, { set }) }, items, promptItems, parts, lang, context: (await waysLib).cleanContext(req.body.context),
      apiKey: process.env.ANTHROPIC_API_KEY, baseUrl: process.env.ANTHROPIC_BASE_URL, model: process.env.CLAUDE_MODEL, checkModel: process.env.GRADE_CHECK_MODEL,
      mock: process.env.GRADER_MOCK === '1', imageData: readImageData,
    })
    // read again: the task may have been saved while Claude was grading
    const fresh = readTask(req.params.id)
    if (wasCalledOff(fresh, req.body.run)) {
      writeTask(fresh)
      return res.json({ stopped: true })
    }
    const entry = recordGrading(fresh, { model: result.model, usage: result.usage, result: result.grade, lang, version, run: req.body.run }, set, undefined, task)
    writeTask(fresh)
    res.json({
      ...entry,
      after: {
        officialGrade: fresh.officialGrade || null,
        firstTry: fresh.firstTry || null,
        mode: effectiveMode(fresh, set),
        lastCheck: fresh.lastCheck || null,
        partChecks: (fresh.parts || []).map((p) => ({ id: p.id, lastCheck: p.lastCheck || null })),
      },
    })
  } catch (e) {
    console.error(e)
    res.status(500).json({ error: String(e.message || e) })
  }
})

// the one worked step for a student who is stuck (server/onestep.mjs)
app.post('/api/tasks/:id/step', async (req, res) => {
  try {
    const { mayStep, NO_STEP } = await import('../public/onestep.js')
    const { workStep } = await import('./onestep.mjs')
    const task = readTask(req.params.id)
    if (task.step) return res.json(task.step)
    if (!mayStep(task, task.setId ? readSet(task.setId) : null)) return res.status(403).json({ error: NO_STEP })
    const step = await workStep({
      task: { ...task, guidelines: await unsealed(task.guidelines) }, lang: req.body.lang === 'fi' ? 'fi' : 'en', call: { apiKey: process.env.ANTHROPIC_API_KEY, baseUrl: process.env.ANTHROPIC_BASE_URL },
      model: process.env.CLAUDE_MODEL, mock: process.env.GRADER_MOCK === '1',
    })
    const fresh = readTask(req.params.id)
    fresh.step ||= step
    writeTask(fresh)
    res.json(fresh.step)
  } catch (e) {
    console.error(e)
    res.status(500).json({ error: String(e.message || e) })
  }
})

// ---------- Typeset (public/typeset.js): laid out by Claude, compiled by pdflatex (texcompile.js), kept on the task
// (task.typeset). The pictures its LaTeX asks for (\dqpicture{N}):
async function taskPictures(task, lang, latex) {
  const T = await typesetLib
  const srcs = T.picturesOf(task, lang)
  const out = []
  for (const n of T.picturesUsed(latex)) {
    const src = srcs[n - 1] || ''
    let bytes = null
    const file = src.match(/(?:^|\/)images\/([A-Za-z0-9._-]+)$/)
    if (file && fs.existsSync(path.join(IMG_DIR, file[1]))) bytes = fs.readFileSync(path.join(IMG_DIR, file[1]))
    const data = src.match(/^data:image\/[a-z+]+;base64,(.*)$/)
    if (data) bytes = Buffer.from(data[1], 'base64')
    if (bytes) out.push({ n, bytes })
  }
  return out
}
const compileJson = async (latex, pictures = [], who = '') => compiledJson(await compileLatex((await typesetLib).documentOf(latex), pictures, who))
app.post('/api/tasks/:id/typeset', async (req, res) => {
  try {
    const T = await typesetLib
    const task = readTask(req.params.id)
    const lang = req.body.lang === 'fi' ? 'fi' : 'en'
    const input = T.typesetInput(task, lang)
    if (!T.hasAnswer(input)) return res.status(400).json({ error: 'Write an answer first: Typeset lays out your answer.' })
    const { typesetTask } = await typesetAi
    const out = await typesetTask({
      input, apiKey: process.env.ANTHROPIC_API_KEY, baseUrl: process.env.ANTHROPIC_BASE_URL, model: process.env.TYPESET_MODEL, mock: process.env.GRADER_MOCK === '1' && !process.env.ANTHROPIC_API_KEY,
      compile: async (body) => compileJson(body, await taskPictures(task, lang, body)),
    })
    const typeset = { latex: out.latex, stamp: T.stampOf(task, lang), lang, at: new Date().toISOString(), model: out.model, edited: false }
    const fresh = readTask(req.params.id)
    fresh.typeset = typeset
    writeTask(fresh)
    res.json({ typeset, compiled: out.compiled })
  } catch (e) {
    console.error(e)
    res.status(e.status || 500).json({ error: String(e.message || e) })
  }
})
app.put('/api/tasks/:id/typeset', async (req, res) => {
  try {
    const T = await typesetLib
    const latex = String(req.body.latex ?? '')
    if (latex.length > T.MAX_LATEX) return res.status(413).json({ error: 'The LaTeX is too long.' })
    const fresh = readTask(req.params.id)
    // the first save of a plain layout (made in the browser, no AI) starts the typeset
    const start = { stamp: String(req.body.stamp ?? '').slice(0, 20), lang: req.body.lang === 'fi' ? 'fi' : 'en', at: new Date().toISOString(), model: 'plain layout (no AI)' }
    fresh.typeset = { ...(fresh.typeset || start), latex, edited: true, editedAt: new Date().toISOString() }
    writeTask(fresh)
    res.json({ typeset: fresh.typeset })
  } catch (e) {
    res.status(e.code === 'ENOENT' ? 404 : 500).json({ error: String(e.message || e) })
  }
})
app.post('/api/typeset/compile', async (req, res) => {
  try {
    const latex = String(req.body.latex ?? '')
    const why = (await typesetLib).checkBody(latex)
    // a LaTeX error is an answer, not a failure of the request: { ok: false, error, log }
    if (why) return res.json({ ok: false, error: why })
    // { taskId, lang }: the pictures come from that task
    let pictures = []
    if (typeof req.body.taskId === 'string' && /^[A-Za-z0-9-]+$/.test(req.body.taskId)) {
      try {
        pictures = await taskPictures(readTask(req.body.taskId), req.body.lang === 'fi' ? 'fi' : 'en', latex)
      } catch {}
    }
    res.json(await compileJson(latex, pictures))
  } catch (e) {
    res.status(500).json({ error: String(e.message || e) })
  }
})

// ---------- stateless endpoints for the cloud version: step check, calculator, pdflatex. No key is needed here.
// Whose work it is, as the Worker names them (a hash): people take turns
const whoOf = (req) => String(req.headers['x-desq-who'] || '').slice(0, 64)
app.post('/internal/check', async (req, res) => {
  try {
    res.json(await checker.check(req.body.items || [], whoOf(req), { physics: req.body.physics === true }))
  } catch (e) {
    res.status(e.status || 500).json({ error: String(e.message || e) })
  }
})
// (grading is no longer a container route: the Worker grades with the key on its own side, cloud/worker.js.)

app.post('/internal/compile', async (req, res) => {
  try {
    const latex = String(req.body.latex ?? '')
    const why = (await typesetLib).checkBody(latex)
    if (why) return res.json({ ok: false, error: why })
    res.json(await compileJson(latex, picturesFromJson(req.body.pictures), whoOf(req)))
  } catch (e) {
    res.status(e.status || 500).json({ error: String(e.message || e) })
  }
})

// Slides (public/slides.js): a pasted Beamer deck, or one slide of it, compiled to PDF and pages for the screen.
// The browser's own route on a local server, and the container's for the Worker.
app.post(['/api/slides/compile', '/internal/slides'], async (req, res) => {
  try {
    const { compileDeck, deckJson, deckRequest } = require('./slidescompile')
    res.json(deckJson(await compileDeck(String(req.body.tex ?? ''), deckRequest(req.body), whoOf(req))))
  } catch (e) {
    res.status(e.status || 500).json({ error: String(e.message || e) })
  }
})

const HOST = process.env.HOST || '127.0.0.1'
const server = app.listen(PORT, HOST, () => {
  console.log(`Desq running at http://localhost:${PORT}`)
  // in the cloud SymPy comes up with the server too, after MathJax: on its quarter of a core the first calculation took 3 s
  if (process.env.WARM === '1') latexToSvg('x', () => checker.warm().catch(() => {}))
})
// In the DesqCompute container this is process 1, which ignores SIGTERM unless it says otherwise, so the platform's
// sleepAfter could never stop it. Finish the requests in progress (at most 10 s), then exit.
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => {
    server.close(() => process.exit(0))
    setTimeout(() => process.exit(0), 10000).unref()
  })
}
