// Two-way Google Drive sync, phase 1: one pass, run from the open browser tab (docs/drive-two-way-sync.md).
// No DOM and no globals: the Drive client gets fetch and the access token, and the Desq side is passed in as
// an object of functions, so the same pass runs against the real APIs in app.js and against fakes in npm test.
//
// Drive layout (all made by Desq, so the drive.file scope reaches it; the user may rename or move files freely,
// they are matched by Drive file ID):
//   Desq/Mathematics, Physics (Other only when a task needs it)
//     <lobby title>/<set name>/        a ready-made set, named as on the site: "Algebra I/Quadratic equations II"
//     My own/<set title>/              own sets and personal copies; loose tasks sit in My own itself
//       NN <title>.md                  one per task; the id is in the file's header
//   Desq/Inbox                         files the user drops in become tasks (picked once in Google's file window)
//   Desq/Trash                         files of tasks deleted in Desq
//   Desq/Desq files (do not edit)/     images (pasted pictures), data (<id>.json, the full task, one way),
//                                      Imported (Inbox files that were read into tasks)
// A ready-made set is locked in Drive as on the site: only the answer is read back, and a file moved into or
// out of its folder is put back.
// Nothing is ever deleted on either side: "deleted" means moved to Desq/Trash or to Desq's trash.
import {
  taskToMd, parseTaskMd, changedFields, newTaskFromMd, imageNames, taskFileName, conflictFileName, shortId, subjectFolder,
  setFolderName, setToMd, SET_FILE,
} from './mdconv.js'
import * as Lobbies from './lobbies.js'
import * as Origins from './origins.js'

export const FOLDER = 'application/vnd.google-apps.folder'
export const SYSTEM = 'Desq files (do not edit)'
export const OWN = 'My own'
const SYSTEM_FOLDERS = ['images', 'data', 'Imported']
// in the order they are looked after: Other last (it goes to Trash when it is empty and no task needs it)
export const SUBFOLDERS = ['Mathematics', 'Physics', 'Inbox', 'Trash', SYSTEM, ...SYSTEM_FOLDERS, 'Other']
const SUBJECT_FOLDERS = ['Mathematics', 'Physics', 'Other']
const MD = 'text/markdown'
const DRIVE_API = 'https://www.googleapis.com/drive/v3'
const DRIVE_UPLOAD = 'https://www.googleapis.com/upload/drive/v3'
const FIELDS = 'id,name,md5Checksum,modifiedTime,parents,mimeType,trashed,explicitlyTrashed,size,webViewLink'
export const fileLink = (id) => `https://drive.google.com/file/d/${id}/view`

// a short hash of the file text Desq writes (cyrb53): notices changes that leave updatedAt alone,
// such as an owner's automatic translation or a new grading
export function textHash(str) {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0')
}

export class DriveError extends Error {
  constructor(status, message, reason = '') {
    super(message)
    this.status = status
    this.reason = reason // Google's own word for it, e.g. appNotAuthorizedToFile
  }
}

// Drive lets Desq read this file but not change it: one the user put in the Inbox and never picked for Desq, or one
// shared with them to view. Other 403s (too many requests, a full Drive) are about the moment, not about the file.
const cannotWrite = (e) => e?.status === 403 && ['appNotAuthorizedToFile', 'insufficientFilePermissions'].includes(e.reason)

async function driveError(res) {
  const text = await res.text()
  let error = null
  try {
    error = JSON.parse(text).error
  } catch {}
  return new DriveError(res.status, `Drive ${res.status}: ${String(error?.message || text).slice(0, 200)}`, error?.errors?.[0]?.reason || '')
}

// ---------------------------------------------------------------- Drive REST client
export function driveClient(fetchImpl, getToken) {
  async function call(method, url, body, headers = {}) {
    const res = await fetchImpl(url, { method, headers: { Authorization: `Bearer ${getToken()}`, ...headers }, body })
    if (!res.ok) throw await driveError(res)
    return res
  }
  const json = async (...a) => (await call(...a)).json()
  const multipart = (meta, content, type) => {
    const form = new FormData()
    form.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' }))
    form.append('file', content instanceof Blob ? content : new Blob([content], { type }))
    return form
  }
  return {
    async list(folderId) {
      const out = []
      let pageToken = ''
      do {
        const q = encodeURIComponent(`'${folderId}' in parents and trashed=false`)
        const r = await json('GET', `${DRIVE_API}/files?q=${q}&fields=nextPageToken,files(${FIELDS})&pageSize=1000${pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : ''}`)
        out.push(...(r.files || []))
        pageToken = r.nextPageToken || ''
      } while (pageToken)
      return out
    },
    async get(id) {
      try {
        return await json('GET', `${DRIVE_API}/files/${id}?fields=${FIELDS}`)
      } catch (e) {
        if (e.status === 404) return null
        throw e
      }
    },
    async text(id) {
      return new TextDecoder().decode(await (await call('GET', `${DRIVE_API}/files/${id}?alt=media`)).arrayBuffer())
    },
    async bytes(id) {
      return (await call('GET', `${DRIVE_API}/files/${id}?alt=media`)).arrayBuffer()
    },
    async exportText(id) {
      return (await call('GET', `${DRIVE_API}/files/${id}/export?mimeType=text/plain`)).text()
    },
    createFolder(name, parent) {
      const meta = { name, mimeType: FOLDER, ...(parent ? { parents: [parent] } : {}) }
      return json('POST', `${DRIVE_API}/files?fields=${FIELDS}`, JSON.stringify(meta), { 'Content-Type': 'application/json' })
    },
    create(name, parent, content, type) {
      return json('POST', `${DRIVE_UPLOAD}/files?uploadType=multipart&fields=${FIELDS}`, multipart({ name, parents: [parent], mimeType: type }, content, type))
    },
    update(id, content, type) {
      return json('PATCH', `${DRIVE_UPLOAD}/files/${id}?uploadType=media&fields=${FIELDS}`, content, { 'Content-Type': type })
    },
    // rename and/or move
    patch(id, { name, addParents, removeParents } = {}) {
      const qs = [addParents ? 'addParents=' + addParents : '', removeParents ? 'removeParents=' + removeParents : ''].filter(Boolean).join('&')
      return json('PATCH', `${DRIVE_API}/files/${id}?fields=${FIELDS}${qs ? '&' + qs : ''}`, JSON.stringify(name ? { name } : {}), { 'Content-Type': 'application/json' })
    },
  }
}

// ---------------------------------------------------------------- reading a user's file (Open from Drive and the Inbox)
const READABLE = {
  'application/pdf': 'pdf',
  'application/vnd.google-apps.document': 'gdoc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'image/png': 'image',
  'image/jpeg': 'image',
  'image/gif': 'image',
  'image/webp': 'image',
}
const isTextFile = (f) => /^text\//.test(f.mimeType || '') || /\.(txt|md|tex|csv)$/i.test(f.name || '')
export const fileKind = (f) => (f.mimeType === FOLDER ? 'folder' : READABLE[f.mimeType] || (isTextFile(f) ? 'text' : null))

export const toBase64 = (buf) => {
  const u8 = new Uint8Array(buf)
  let s = ''
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000))
  return btoa(s)
}

// the text of word/document.xml inside a .docx (a zip file), without any library
export async function docxText(buf) {
  const dv = new DataView(buf)
  const u8 = new Uint8Array(buf)
  let eocd = -1
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new Error('not a .docx file')
  let p = dv.getUint32(eocd + 16, true)
  const n = dv.getUint16(eocd + 10, true)
  for (let k = 0; k < n; k++) {
    const method = dv.getUint16(p + 10, true)
    const csize = dv.getUint32(p + 20, true)
    const nameLen = dv.getUint16(p + 28, true)
    const extraLen = dv.getUint16(p + 30, true)
    const commentLen = dv.getUint16(p + 32, true)
    const local = dv.getUint32(p + 42, true)
    const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nameLen))
    if (name === 'word/document.xml') {
      const start = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true)
      const data = u8.subarray(start, start + csize)
      const xml = method === 0
        ? new TextDecoder().decode(data)
        : await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text()
      return xml
        .replace(/<\/w:p>/g, '\n')
        .replace(/<w:tab\/>/g, '\t')
        .replace(/<w:br\/>/g, '\n')
        .replace(/<[^>]+>/g, '')
        .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
    }
    p += 46 + nameLen + extraLen + commentLen
  }
  throw new Error('no text found in the .docx')
}

// the body for POST /api/drive-import: the file's content as the Worker expects it
export async function readImportBody(drive, f) {
  const kind = fileKind(f)
  const body = { file: { id: f.id, name: f.name, mimeType: f.mimeType, link: f.webViewLink } }
  if (kind === 'gdoc') body.text = await drive.exportText(f.id)
  else {
    const buf = await drive.bytes(f.id)
    if (kind === 'pdf') body.pdf = toBase64(buf)
    else if (kind === 'image') body.image = { mediaType: f.mimeType, data: toBase64(buf) }
    else if (kind === 'docx') body.text = await docxText(buf)
    else body.text = new TextDecoder().decode(buf)
  }
  return body
}

// front matter with "desq: 1": meant to be a task file, even if it does not read
const looksLikeTaskFile = (text) => {
  const fm = text.replace(/^\ufeff/, '').replace(/\r/g, '').match(/^---\n([\s\S]*?)\n---/)
  return Boolean(fm && /^desq:\s*["']?1["']?\s*$/m.test(fm[1]))
}

// ---------------------------------------------------------------- setting up
// Makes Desq/ and its subfolders in the chosen folder (default My Drive). Under drive.file Drive may refuse a new
// folder inside a folder Desq did not make: then Desq/ goes to My Drive, and the user can move it anywhere.
export async function setupFolder({ drive, parentId = null }) {
  let root
  let fellBack = false
  try {
    root = await drive.createFolder('Desq', parentId && parentId !== 'root' ? parentId : null)
  } catch (e) {
    if (!parentId || parentId === 'root' || ![403, 404].includes(e.status)) throw e
    root = await drive.createFolder('Desq', null)
    fellBack = true
  }
  // the folders inside it are made by the first pass
  return { state: { folderId: root.id, subfolders: {}, files: {}, inboxDone: {}, lastSync: null }, fellBack }
}

// Reads from Drive, 8 at a time, results in the order asked. A notebook with every lobby has hundreds of folders: read
// one by one they took longer than the sync lock lasts (2 minutes, renewed only when the state is saved), so a second
// pass could start on top of the first.
async function severalAtOnce(items, read) {
  const out = []
  for (let i = 0; i < items.length; i += 8) out.push(...(await Promise.all(items.slice(i, i + 8).map(read))))
  return out
}

// ---------------------------------------------------------------- one sync pass
// drive: driveClient(...). desq: { exportAll, updateTask, deleteTask, setConflict, createTask, driveImport,
// uploadImage, image, saveState, setTasks }. canRead: the Inbox is read. Desq holds drive.file only, so Drive lists there the files the user picked for Desq.
// Returns { state, report }. The state is saved on the way (every few changes and at the end), so a pass that is
// cut short never makes the same file twice.
export async function syncPass({ drive, desq, state, canRead = false, now = () => new Date() }) {
  state = { files: {}, inboxDone: {}, subfolders: {}, setFolders: {}, groupFolders: {}, inboxNotes: {}, ...state }
  const report = {
    created: 0, updated: 0, pulled: 0, recreated: 0, replaced: 0, movedToTrash: 0, trashedInDesq: 0, conflicts: [], unreadable: [],
    moved: 0, renamed: 0, putBack: 0, setFolders: 0, setFiles: 0, setMoves: 0, setFoldersTrashed: 0,
    inbox: { created: 0, skipped: 0, errors: [] }, images: 0, data: 0, problems: [], needsRead: false, changedTasks: [],
  }
  let unsaved = 0
  const changed = async (n = 1) => {
    unsaved += n
    if (unsaved >= 10) {
      unsaved = 0
      await desq.saveState(state)
    }
  }

  // the Desq folder itself: if it is gone or in the Drive trash, stop rather than trash every task in Desq
  const root = state.folderId ? await drive.get(state.folderId) : null
  if (!root || root.trashed) {
    report.problems.push({ kind: 'root', message: root ? 'The Desq folder is in the Drive trash' : 'The Desq folder is no longer in Drive', link: root ? 'https://drive.google.com/drive/trash' : null })
    state.problems = report.problems
    await desq.saveState(state)
    return { state, report }
  }

  try {
    const dump = await desq.exportAll()
    const tasks = dump.tasks || []
    const sets = Array.isArray(dump.sets) ? dump.sets : null
    const setById = new Map((sets || []).map((x) => [x.id, x]))
    const needOther = [...tasks, ...(sets || [])].some((x) => subjectFolder(x.subject) === 'Other')

    // 1. folders, then everything in them. images and data sit in "Desq files (do not edit)": folders from the
    // older layout (straight under Desq/) are moved there, with everything in them.
    const rootList = await drive.list(root.id)
    const unusable = new Set()
    let sysList = null
    for (const name of SUBFOLDERS) {
      const inSystem = SYSTEM_FOLDERS.includes(name)
      if (inSystem && unusable.has(SYSTEM)) {
        unusable.add(name)
        continue
      }
      const parentId = inSystem ? state.subfolders[SYSTEM] : root.id
      const list = inSystem ? (sysList = sysList || (await drive.list(parentId))) : rootList
      let id = state.subfolders[name]
      if (id && !list.some((f) => f.id === id)) {
        const meta = await drive.get(id)
        if (meta && meta.trashed) {
          unusable.add(name)
          report.problems.push({ kind: 'folder', message: `The Desq/${name} folder is in the Drive trash`, link: 'https://drive.google.com/drive/trash' })
          continue
        }
        if (!meta) id = null
        else if (inSystem && (meta.parents || [])[0] === root.id) {
          await drive.patch(id, { addParents: parentId, removeParents: root.id })
          report.moved++
        }
      }
      if (!id && inSystem) {
        const old = rootList.find((f) => f.mimeType === FOLDER && f.name === name)
        if (old) {
          await drive.patch(old.id, { addParents: parentId, removeParents: root.id })
          report.moved++
          id = old.id
        }
      }
      if (!id) id = list.find((f) => f.mimeType === FOLDER && f.name === name)?.id
      if (name === 'Other' && !needOther) {
        // no task needs it: an empty one goes to Desq/Trash, one with files in it stays
        if (id && !unusable.has('Trash') && !(await drive.list(id)).length) {
          await drive.patch(id, { addParents: state.subfolders.Trash, removeParents: root.id })
          id = null
        }
        if (!id) {
          delete state.subfolders.Other
          continue
        }
      }
      if (!id) id = (await drive.createFolder(name, parentId)).id
      state.subfolders[name] = id
    }
    const byId = new Map()
    const inFolder = {}
    const folders = new Map() // the folders inside the subject folders (set folders, and any the user made)
    const listTree = async (name) => {
      if (unusable.has(name) || !state.subfolders[name]) return (inFolder[name] = [])
      const all = []
      let level = [state.subfolders[name]]
      while (level.length) {
        const next = []
        for (const f of (await severalAtOnce(level, (id) => drive.list(id))).flat()) {
          if (f.mimeType === FOLDER) {
            next.push(f.id)
            folders.set(f.id, f)
          } else all.push(f)
        }
        level = next
      }
      for (const f of all) byId.set(f.id, f)
      inFolder[name] = all
    }
    for (const name of ['Mathematics', 'Physics', 'Other', 'images', 'data']) await listTree(name)
    if (canRead) await listTree('Inbox')
    // a recorded file that is not in Desq/ any more: moved elsewhere, in the Drive trash, or gone
    const elsewhere = Object.values(state.files).map((rec) => rec.fileId).filter((id) => !byId.has(id))
    for (const meta of await severalAtOnce(elsewhere, (id) => drive.get(id))) if (meta) byId.set(meta.id, meta)

    // 2. tasks
    const inDesq = new Set(tasks.map((t) => t.id))
    const trash = new Set(dump.trash || [])
    const r2Images = new Set((dump.images || []).map((i) => i.name))
    const imagesByName = new Map(inFolder.images.map((f) => [f.name, f]))

    // image links in a Drive edit that point at a picture Desq does not have: take it from Desq/images
    const resolveImages = async (fields) => {
      const map = {}
      for (const name of [fields.promptMd, fields.promptFiMd, fields.answerMd].flatMap(imageNames)) {
        if (r2Images.has(name) || map[name]) continue
        const f = imagesByName.get(name)
        if (!f) continue
        const r = await desq.uploadImage(await drive.bytes(f.id), f.mimeType || 'image/png')
        const newName = String(r.src || '').split('/').pop()
        if (newName) {
          map[name] = newName
          r2Images.add(newName)
        }
      }
      return map
    }

    // 2a. sets: a folder per set in its subject folder (Mathematics/<set title>/) with a _set.md that Desq writes
    // one way. The set's task files live in it; moving a file between set folders in Drive moves the task.
    // A ready-made set sits in its lobby's folder, named as on the site; every other set sits in "My own".
    let catalog
    const lobbyOf = async (id) => {
      if (catalog === undefined) catalog = (await desq.lobbyCatalog?.().catch(() => null)) || null
      return (catalog || []).find((l) => l.id === id) || null
    }
    const isLocked = (set) => Boolean(set && Lobbies.setKey(set))
    const groups = new Map() // "<subject>/<lobby id or own>" -> folder id, or null when it cannot be used
    const groupIds = new Set()
    const groupFolder = async (subject, lobbyId) => {
      const key = `${subject}/${lobbyId || 'own'}`
      if (groups.has(key)) return groups.get(key)
      const parent = unusable.has(subject) ? null : state.subfolders[subject]
      let id = null
      if (parent) {
        const name = lobbyId ? setFolderName({ title: (await lobbyOf(lobbyId))?.title || lobbyId }) : OWN
        const rec = state.groupFolders[key]
        let folder = rec ? folders.get(rec.folderId) || (await drive.get(rec.folderId)) : null
        if (folder?.trashed) {
          report.problems.push({ kind: 'folder', message: `The Desq/${subject}/${folder.name} folder is in the Drive trash`, link: 'https://drive.google.com/drive/trash' })
        } else {
          if (!folder) {
            folder = [...folders.values()].find((f) => f.name === name && (f.parents || [])[0] === parent) || (await drive.createFolder(name, parent))
            folders.set(folder.id, folder)
            state.groupFolders[key] = { folderId: folder.id, name: folder.name }
            await desq.saveState(state) // at once: a pass cut short never makes the folder twice
          } else if (folder.name === rec.name && name !== rec.name) {
            await drive.patch(folder.id, { name })
            rec.name = name
            await changed()
          }
          id = folder.id
          groupIds.add(id)
        }
      }
      groups.set(key, id)
      return id
    }
    const setName = async (set) => {
      if (!isLocked(set)) return setFolderName(set)
      const tp = (await lobbyOf(set.lobby))?.topics?.find((t) => t.id === set.topic)
      return setFolderName({ title: tp ? Lobbies.setName(tp.title, set.level, set.setNo || 1) : set.title || `${set.topic} ${set.level}` })
    }
    const setIdByFolder = new Map()
    for (const set of sets || []) {
      const subject = subjectFolder(set.subject)
      const parentWant = await groupFolder(subject, isLocked(set) ? set.lobby : null)
      if (!parentWant) continue
      const name = await setName(set)
      let rec = state.setFolders[set.id]
      let folder = rec ? folders.get(rec.folderId) || (await drive.get(rec.folderId)) : null
      if (folder?.trashed) {
        report.problems.push({ kind: 'folder', message: `The folder of the set “${set.title}” is in the Drive trash`, link: 'https://drive.google.com/drive/trash' })
        continue
      }
      if (!folder) {
        folder = await drive.createFolder(name, parentWant)
        rec = state.setFolders[set.id] = { folderId: folder.id, name: folder.name, parent: parentWant }
        report.setFolders++
        await desq.saveState(state) // at once: a pass cut short never makes the folder twice
      } else {
        // follow the set's title and subject, unless the user renamed or moved the folder
        const want = {}
        if (folder.name === rec.name && name !== rec.name) want.name = name
        const parent = (folder.parents || [])[0]
        if (parent === rec.parent && parentWant !== rec.parent) {
          want.addParents = parentWant
          want.removeParents = parent
        }
        if (Object.keys(want).length) {
          folder = { ...folder, ...(await drive.patch(folder.id, want)) }
          if (want.name) rec.name = want.name
          if (want.addParents) rec.parent = parentWant
          await changed()
        }
      }
      setIdByFolder.set(folder.id, set.id)
    }
    // _set.md, after the tasks (a file moved between set folders changes the sets)
    const writeSetFiles = async () => {
      for (const [folderId, setId] of setIdByFolder) {
        const set = sets.find((x) => x.id === setId)
        const rec = state.setFolders[setId]
        const text = setToMd(set, set.taskIds.map((id) => tasks.find((t) => t.id === id)).filter(Boolean))
        const hash = textHash(text)
        const mdFile = rec.mdId ? byId.get(rec.mdId) || (await drive.get(rec.mdId)) : null
        if (!mdFile || mdFile.trashed) {
          rec.mdId = (await drive.create(SET_FILE, folderId, text, MD)).id
        } else if (rec.mdHash !== hash) {
          await drive.update(rec.mdId, text, MD)
        } else continue
        rec.mdHash = hash
        report.setFiles++
        await changed()
      }
    }

    const setFolderOf = (task) => {
      const sf = task.setId && state.setFolders[task.setId]
      return sf && setIdByFolder.has(sf.folderId) ? sf.folderId : null
    }
    // loose tasks: My own in their subject folder
    for (const task of tasks) if (!setFolderOf(task)) await groupFolder(subjectFolder(task.subject), null)
    const folderFor = (task) => setFolderOf(task) || groups.get(`${subjectFolder(task.subject)}/own`) || null
    const lockedTask = (task) => isLocked(task.setId && setById.get(task.setId))
    // the task's place in its set, for the file name
    const noOf = (task) => (task.setId ? (setById.get(task.setId)?.taskIds || []).indexOf(task.id) + 1 : 0)
    // what a Drive edit changes. In a ready-made set only the answer counts (the whole one, and each part's).
    const diff = (task, fields, opts) => {
      const out = changedFields(task, fields, opts)
      if (!lockedTask(task)) return { fields: out, dropped: false }
      const keep = {}
      if ('answerHtml' in out) Object.assign(keep, { answerHtml: out.answerHtml, answerText: out.answerText })
      if (out.parts && task.parts?.length) {
        let any = false
        const parts = task.parts.map((p) => {
          const q = out.parts.find((x) => String(x.label) === String(p.label))
          if (!q || q.answerHtml === p.answerHtml) return p
          any = true
          return { ...p, answerHtml: q.answerHtml, answerText: q.answerText }
        })
        if (any) keep.parts = parts.map(({ lastCheck, ...p }) => p)
      }
      const dropped = Object.keys(out).some((k) => !(k in keep)) || (out.parts && JSON.stringify(out.parts) !== JSON.stringify(keep.parts || null))
      return { fields: keep, dropped }
    }

    const create = async (task) => {
      const folder = folderFor(task)
      const text = taskToMd(task)
      const meta = await drive.create(taskFileName(task, noOf(task)), folder, text, MD)
      state.files[task.id] = { fileId: meta.id, md5: meta.md5Checksum, taskUpdatedAt: task.updatedAt, mdHash: textHash(text), name: meta.name, folder, want: folder }
      await changed()
      return meta
    }

    const writeFromDesq = async (task, file, rec) => {
      const text = taskToMd(task)
      let meta = await drive.update(file.id, text, MD)
      // follow a new title, unless the user renamed the file in Drive (the folder: see "where the file is" below)
      const want = {}
      const name = taskFileName(task, noOf(task))
      if (rec.name && file.name === rec.name && name !== file.name) want.name = name
      if (Object.keys(want).length) meta = { ...meta, ...(await drive.patch(file.id, want)) }
      state.files[task.id] = {
        fileId: file.id,
        md5: meta.md5Checksum,
        taskUpdatedAt: task.updatedAt,
        mdHash: textHash(text),
        name: want.name || file.name,
        folder: rec.folder || (file.parents || [])[0],
        want: rec.want,
      }
      report.updated++
      await changed()
    }

    // a file Desq made in a pass that was cut short before the state was saved: take it over instead of making
    // another one. Its front matter says which task and which version of it the file holds.
    const adopt = async (task) => {
      const folder = folderFor(task)
      if (!folder) return null
      const suffix = ` · ${shortId(task.id)}.md` // the name until Dec 2026
      const name = taskFileName(task, noOf(task))
      const tracked = new Set(Object.values(state.files).map((r) => r.fileId))
      for (const f of SUBJECT_FOLDERS.flatMap((n) => inFolder[n] || [])) {
        if ((f.name !== name && !f.name.endsWith(suffix)) || tracked.has(f.id)) continue
        const p = parseTaskMd(await drive.text(f.id), { expectId: task.id })
        if (p.ok) return { fileId: f.id, md5: null, taskUpdatedAt: p.meta.updatedAt, name: f.name, folder: (f.parents || [])[0] }
      }
      return null
    }

    const syncTask = async (task) => {
      if (!folderFor(task)) return
      let rec = state.files[task.id]
      if (!rec) {
        rec = await adopt(task)
        if (!rec) {
          await create(task)
          report.created++
          return
        }
        state.files[task.id] = rec
      }
      const file = byId.get(rec.fileId)
      const desqChanged = task.updatedAt !== rec.taskUpdatedAt || (rec.mdHash != null && rec.mdHash !== textHash(taskToMd(task)))
      if (file && file.trashed && file.explicitlyTrashed === false) {
        report.problems.push({ kind: 'folder', message: `The folder holding “${file.name}” is in the Drive trash`, link: 'https://drive.google.com/drive/trash' })
        return
      }
      if (!file || file.trashed) {
        if (desqChanged) {
          // edited in Desq since the file was trashed in Drive: the edit wins, the file comes back
          await create(task)
          report.recreated++
        } else {
          const r = await desq.deleteTask(task.id)
          if (r?.skipped) return
          delete state.files[task.id]
          report.trashedInDesq++
          report.changedTasks.push(task.id)
          await changed()
        }
        return
      }
      // where the file is. Moved in Drive into a set folder (or back into a subject folder): the task changes set.
      // Moved in Desq (another set, another subject): the file follows, unless the user moved it in Drive.
      const parent = (file.parents || [])[0]
      if (rec.want === undefined) rec.want = rec.folder // files from before set folders
      const toSet0 = setIdByFolder.get(parent)
      if (rec.folder && parent && parent !== rec.folder && (lockedTask(task) || (isLocked(setById.get(toSet0)) && toSet0 !== task.setId))) {
        // a ready-made set is not changed in Drive: the file goes back where it was
        const home = folderFor(task) || rec.folder
        await drive.patch(file.id, { addParents: home, removeParents: parent })
        file.parents = [home]
        rec.folder = rec.want = home
        report.putBack++
        report.problems.push({ kind: 'locked', message: `“${file.name}” was put back in its folder: ready-made sets are not changed in Drive`, link: fileLink(file.id) })
        await changed()
      } else if (rec.folder && parent && parent !== rec.folder) {
        const toSet = toSet0
        const isSubject = SUBJECT_FOLDERS.some((n) => state.subfolders[n] === parent) || groupIds.has(parent)
        const from = task.setId || ''
        const to = toSet || ''
        if ((toSet || isSubject) && from !== to) {
          const next = to ? await desq.setTasks(to, { add: [task.id] }) : await desq.setTasks(from, { remove: [task.id] })
          // the same change here, for _set.md
          for (const x of sets || []) if (x.id !== to) x.taskIds = x.taskIds.filter((id) => id !== task.id)
          const i = (sets || []).findIndex((x) => x.id === next?.id)
          if (i >= 0) sets[i] = { ...sets[i], ...next }
          task.setId = to || undefined
          report.setMoves++
          report.changedTasks.push(task.id)
        }
        rec.folder = parent
        rec.want = folderFor(task)
        await changed()
      } else {
        const want = folderFor(task)
        if (want && want !== rec.want) {
          if (parent && parent === rec.folder && want !== parent) {
            try {
              await drive.patch(file.id, { addParents: want, removeParents: parent })
              rec.folder = want
              file.parents = [want]
              report.moved++
            } catch (e) {
              if (e.status !== 403) throw e // a file Drive will not let Desq move stays where it is
            }
          }
          rec.want = want
          await changed()
        }
      }
      // the name follows the task's place in its set and its title, unless the user renamed the file
      const fname = taskFileName(task, noOf(task))
      if (rec.name && file.name === rec.name && fname !== file.name) {
        await drive.patch(file.id, { name: fname })
        file.name = rec.name = fname
        report.renamed++
        await changed()
      }
      const driveChanged = file.md5Checksum !== rec.md5
      if (!driveChanged) {
        if (desqChanged) await writeFromDesq(task, file, rec)
        return
      }
      const text = await drive.text(file.id)
      const parsed = parseTaskMd(text, { expectId: task.id })
      if (!parsed.ok) {
        // never overwrite a file Desq could not read; the task stays as it is
        report.unreadable.push({ taskId: task.id, fileId: file.id, name: file.name, error: parsed.error, link: fileLink(file.id) })
        return
      }
      if (!desqChanged) {
        const { fields, dropped } = diff(task, parsed.fields, { images: await resolveImages(parsed.fields) })
        // an edit to a ready-made task's statement or guidelines is not taken: the next pass writes Desq's text back
        if (dropped) rec.mdHash = 'rewrite'
        if (Object.keys(fields).length) {
          const r = await desq.updateTask(task.id, fields)
          if (r?.skipped) return // being edited in Desq right now: the next pass sees both sides changed
          rec.taskUpdatedAt = r.updatedAt
          if (!dropped) rec.mdHash = textHash(taskToMd({ ...task, ...fields, updatedAt: r.updatedAt }))
          report.pulled++
          report.changedTasks.push(task.id)
        }
        // not written back in the same pass, so a pass never loops
        rec.md5 = file.md5Checksum
        await changed()
        return
      }
      // both changed. The same content on both sides is no conflict.
      if (!Object.keys(diff(task, parsed.fields).fields).length) {
        await writeFromDesq(task, file, rec)
        return
      }
      // a real conflict: Desq keeps its version; the Drive version is saved as a copy next to the file
      const copy = await drive.create(conflictFileName(task, now()), (file.parents || [])[0] || folderFor(task), text, MD)
      await desq.setConflict(task.id, { fileId: copy.id, name: copy.name, at: now().toISOString() })
      report.conflicts.push({ taskId: task.id, fileId: copy.id, name: copy.name })
      report.changedTasks.push(task.id)
      await writeFromDesq(task, file, rec)
    }
    for (const task of tasks) {
      try {
        await syncTask(task)
      } catch (e) {
        if (!cannotWrite(e) || !state.files[task.id]) throw e
        // one file Desq may not change must not stop the rest: the task gets a file of its own, made by Desq, and the
        // user's file stays as it is (inboxDone remembers it, so it never becomes a task again)
        await create(task)
        report.replaced++
      }
    }

    // tasks deleted in Desq: their file goes to Desq/Trash
    for (const [taskId, rec] of Object.entries(state.files)) {
      if (inDesq.has(taskId) || !trash.has(taskId)) continue
      const file = byId.get(rec.fileId)
      if (file && !file.trashed && !unusable.has('Trash')) {
        const parents = (file.parents || []).join(',')
        try {
          await drive.patch(file.id, { addParents: state.subfolders.Trash, removeParents: parents })
          report.movedToTrash++
        } catch (e) {
          if (!cannotWrite(e)) throw e // a file Desq may not move stays where it is
        }
      }
      delete state.files[taskId]
      await changed()
    }

    await writeSetFiles()

    // sets deleted in Desq: once no task file is left in their folder (the tasks were ungrouped, so their files
    // moved out above), the folder goes to Desq/Trash with its _set.md
    for (const [setId, rec] of Object.entries(state.setFolders)) {
      if (!sets || sets.some((x) => x.id === setId)) continue
      const folder = folders.get(rec.folderId) || (await drive.get(rec.folderId))
      if (!folder || folder.trashed) {
        delete state.setFolders[setId]
        await changed()
        continue
      }
      if ((await drive.list(folder.id)).some((f) => f.id !== rec.mdId) || unusable.has('Trash')) continue
      await drive.patch(folder.id, { addParents: state.subfolders.Trash, removeParents: (folder.parents || []).join(',') })
      delete state.setFolders[setId]
      report.setFoldersTrashed++
      await changed()
    }

    // 3. Inbox: each new file becomes tasks once; Desq cannot move the user's own file, inboxDone remembers it
    // A task file may name its set ("set: <title>"): the set with that title and subject is reused, or made once.
    let inboxSets = null
    // lobby:, topic:, level: (and setNo:) name a lobby level set instead: found by that key, or made with the
    // topic's title from the lobby catalog (desq.lobbyCatalog), whatever the file's set: says
    const inboxSet = async (fields) => {
      if (!desq.listSets || !desq.createSet) return null
      inboxSets = inboxSets || (await desq.listSets()) || []
      const subject = fields.subject || 'Mathematics (long)'
      const ib = fields.inbox
      // a task from a book, a YO exam or the web: its topic's Book / YO / Web set (public/origins.js)
      if (ib.lobby && ib.origin) {
        const key = `${ib.lobby}/${ib.topic}/${ib.origin}`
        let set = inboxSets.find((x) => Origins.originSetKey(x) === key)
        if (!set) {
          const lobby = await lobbyOf(ib.lobby)
          const tp = lobby?.topics.find((t) => t.id === ib.topic)
          set = await desq.createSet({
            title: Origins.originSetName(tp?.title || `${lobby?.title || ib.lobby} · ${ib.topic}`, ib.origin),
            subject, course: ib.course || lobby?.courses?.[0] || '',
            origin: ib.origin, place: { lobby: ib.lobby, topic: ib.topic },
            ...(lobby?.kind === 'purple' || ib.tier === 'purple' ? { tier: 'purple' } : {}),
          })
          inboxSets.push(set)
        }
        return set.id
      }
      if (ib.lobby) {
        const key = `${ib.lobby}/${ib.topic}/${ib.level}/${ib.setNo || 1}`
        let set = inboxSets.find((x) => Lobbies.setKey(x) === key)
        if (!set) {
          const lobby = await lobbyOf(ib.lobby)
          const tp = lobby?.topics.find((t) => t.id === ib.topic)
          set = await desq.createSet({
            title: Lobbies.setName(tp?.title || `${lobby?.title || ib.lobby} · ${ib.topic}`, ib.level, ib.setNo || 1),
            subject, course: ib.course || lobby?.courses?.[0] || '',
            lobby: ib.lobby, topic: ib.topic, level: ib.level, ...(ib.setNo ? { setNo: ib.setNo } : {}),
            ...(lobby?.kind === 'purple' || ib.tier === 'purple' ? { tier: 'purple' } : {}),
          })
          inboxSets.push(set)
        }
        return set.id
      }
      const key = (x) => String(x || '').trim().toLowerCase()
      let set = inboxSets.find((x) => key(x.title) === key(fields.inbox.set) && (x.subject || subject) === subject)
      if (!set) {
        set = await desq.createSet({ title: fields.inbox.set, subject, course: fields.inbox.course || '', ...(fields.inbox.tier ? { tier: fields.inbox.tier } : {}) })
        inboxSets.push(set)
      }
      return set.id
    }
    // a file that is meant to be a task but does not read stays in the Inbox, with a short note next to it
    const note = async (f, error) => {
      const text = `Desq could not read "${f.name}":\n\n${error}\n\nFix the file and Desq tries again at the next sync. This note then moves to Desq/Trash.\n`
      const old = state.inboxNotes[f.id]
      if (old?.error === error) return
      if (old) await drive.update(old.id, text, 'text/plain')
      const id = old?.id || (await drive.create(`${f.name} (could not be read).txt`, state.subfolders.Inbox, text, 'text/plain')).id
      state.inboxNotes[f.id] = { id, error }
      state.inboxDone[id] = 'note'
      await desq.saveState(state)
    }
    const noteDone = async (f) => {
      const old = state.inboxNotes[f.id]
      if (!old) return
      if (!unusable.has('Trash')) await drive.patch(old.id, { addParents: state.subfolders.Trash, removeParents: state.subfolders.Inbox }).catch(() => {})
      delete state.inboxNotes[f.id]
    }
    if (!unusable.has('Inbox')) {
      if (!canRead) report.needsRead = true
      else {
        for (const f of inFolder.Inbox || []) {
          if (state.inboxDone[f.id]) continue
          const kind = fileKind(f)
          if (!kind || Number(f.size) > 30 * 1024 * 1024) {
            state.inboxDone[f.id] = 'skipped'
            report.inbox.skipped++
            await desq.saveState(state)
            continue
          }
          try {
            let taskId = null
            const text = kind === 'text' ? await drive.text(f.id) : null
            const p = text != null ? parseTaskMd(text) : null
            if (p?.ok) {
              const ib = p.fields.inbox
              const setId = ib?.set || ib?.lobby ? await inboxSet(p.fields) : null
              // a level II task is scored unless the file says otherwise (or its lobby is purple: always drill)
              const scored = ib?.level === '2' && !ib.gradingMode && (await lobbyOf(ib.lobby))?.kind !== 'purple'
              // dedupe: a Book / YO / Web task already in the notebook (same origin and source) is not made again
              const t = await desq.createTask({ ...newTaskFromMd(p.fields, { images: await resolveImages(p.fields) }), ...(scored ? { gradingMode: 'scored' } : {}), ...(setId ? { setId } : {}), dedupe: true })
              if (t.duplicate) {
                report.inbox.skipped++
                report.inbox.duplicates = (report.inbox.duplicates || 0) + 1
                // the file is out of the way, the task it repeats stays as it is
                if (!unusable.has('Imported')) await drive.patch(f.id, { addParents: state.subfolders.Imported, removeParents: (f.parents || []).join(',') }).catch(() => {})
                await noteDone(f)
                state.inboxDone[f.id] = 'duplicate'
                await desq.saveState(state)
                continue
              }
              taskId = t.id
              report.inbox.created++
              // the picked file becomes the task's own file: the next pass moves it to its set or My own folder
              // and writes it the way Desq writes task files
              const here = (f.parents || [])[0] || state.subfolders.Inbox
              state.files[t.id] = { fileId: f.id, md5: f.md5Checksum, taskUpdatedAt: null, name: f.name, folder: here, want: here }
            } else if (text != null && looksLikeTaskFile(text)) {
              // meant to be a task file but it does not read: leave it for the user to fix
              report.inbox.errors.push({ fileId: f.id, name: f.name, error: p.error, link: fileLink(f.id) })
              await note(f, p.error)
              continue
            } else {
              const body = text != null ? { file: { id: f.id, name: f.name, mimeType: f.mimeType, link: f.webViewLink }, text } : await readImportBody(drive, f)
              const r = await desq.driveImport(body)
              taskId = r.created?.[0]?.id || null
              report.inbox.created += r.created?.length || 0
              // the original is kept, out of the way
              if (r.created?.length && !unusable.has('Imported')) {
                await drive.patch(f.id, { addParents: state.subfolders.Imported, removeParents: (f.parents || []).join(',') }).catch(() => {})
              }
            }
            await noteDone(f)
            state.inboxDone[f.id] = taskId || 'skipped'
            // saved at once: the file must never become tasks twice
            await desq.saveState(state)
          } catch (e) {
            report.inbox.errors.push({ fileId: f.id, name: f.name, error: e.message, link: fileLink(f.id) })
          }
        }
      }
    }

    // 4. images: content-addressed, so they never conflict
    if (!unusable.has('images')) {
      for (const img of dump.images || []) {
        if (imagesByName.has(img.name)) continue
        const blob = await desq.image(img.name)
        const meta = await drive.create(img.name, state.subfolders.images, blob, blob.type || 'image/png')
        imagesByName.set(img.name, meta)
        report.images++
        await changed()
      }
    }

    // 5. data/<id>.json, one way, when the size differs (as the old backup did)
    if (!unusable.has('data')) {
      const dataByName = new Map(inFolder.data.map((f) => [f.name, f]))
      for (const task of tasks) {
        const text = JSON.stringify(task, null, 2)
        const existing = dataByName.get(`${task.id}.json`)
        if (existing && Number(existing.size) === new TextEncoder().encode(text).length) continue
        if (existing) await drive.update(existing.id, text, 'application/json')
        else await drive.create(`${task.id}.json`, state.subfolders.data, text, 'application/json')
        report.data++
        await changed()
      }
    }

    state.lastSync = now().toISOString()
  } finally {
    // 6. what the sidebar shows until the next pass
    state.unreadable = report.unreadable
    state.problems = report.problems
    state.inboxErrors = report.inbox.errors
    await desq.saveState(state)
  }
  return { state, report }
}
