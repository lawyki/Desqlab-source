// Assembly: the third space, for documents. A document is a task whose subject is "Document": its body is the
// task's answer, written in the same editor, so saving, versions, the trash, Google Drive, pictures, undo and
// Typeset all work for it as they do for a task. Nothing of a document is graded.
//
// What makes the body a document is three kinds of line (marks at the start of a line, public/display.js):
//   a heading          the outline is the list of headings
//   a placed part      a line copied in from an answer, a formula of the sheet or a picture
//   a caption          the line above a placed part that says where it came from
// A placed part stays linked to its source: task.doc.placed remembers which task (and part) each caption names.
//
// Everything here is plain string work (no DOM), shared by the browser, the server and the tests.

import { MARK, HEAD, PART, CAP, runOf, stripMarks } from './display.js'

export const SUBJECT = 'Document'
export const isDoc = (task) => task?.subject === SUBJECT

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const unesc = (s) =>
  String(s ?? '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')

// ---------------------------------------------------------------- the body as lines
// every tag as it is written (a ">" inside a quoted attribute belongs to its tag)
const TAG = /<\/?([a-zA-Z][a-zA-Z0-9]*)(?:"[^"]*"|'[^']*'|[^'">])*>/g
const BREAKS = new Set(['br', 'div', 'p', 'li'])
const MATH_SRC = /math\.svg\?/

// Stored HTML -> its lines: { html, run, text, formulas, pictures }. run: the marks the line starts with;
// text: what it says without tags and marks. A <div> or <p> starts and ends a line, a <br> ends one.
export function linesOf(html) {
  const s = String(html ?? '')
  const raw = ['']
  let last = 0
  for (const m of s.matchAll(TAG)) {
    const name = m[1].toLowerCase()
    if (!BREAKS.has(name)) continue
    raw[raw.length - 1] += s.slice(last, m.index)
    last = m.index + m[0].length
    const open = m[0][1] !== '/'
    // an opening block starts a new line only when the line so far holds something
    if (name === 'br' || !open || raw[raw.length - 1].trim()) raw.push('')
  }
  raw[raw.length - 1] += s.slice(last)
  return raw.map((h) => {
    let formulas = 0
    let pictures = 0
    const text = unesc(
      h.replace(TAG, (tag, name) => {
        if (name.toLowerCase() !== 'img') return ''
        if (MATH_SRC.test(tag)) formulas++
        else pictures++
        return ''
      }),
    )
    const run = runOf(text.replace(/^\s+/, ''))
    return { html: h, run, text: stripMarks(text).replace(/\s+/g, ' ').trim(), formulas, pictures }
  })
}
const hasContent = (l) => Boolean(l.text || l.formulas || l.pictures)

// ---------------------------------------------------------------- the outline
// The sections of a document: one per heading, and one in front for what stands before the first heading (only
// when something does). { title, index (which heading, from 0; -1 for the front), lines, words, formulas,
// pictures, parts (placed parts in it), filled }.
export function outline(html) {
  const out = []
  let cur = null
  let n = 0
  const start = (title, index) => (cur = { title, index, lines: 0, words: 0, formulas: 0, pictures: 0, parts: 0, filled: false })
  for (const l of linesOf(html)) {
    if (l.run.includes(HEAD)) {
      out.push(start(l.text || 'Untitled section', n++))
      continue
    }
    if (!hasContent(l)) continue
    if (!cur) out.push(start('', -1))
    if (l.run.includes(CAP)) {
      cur.parts++
      continue
    }
    cur.lines++
    cur.words += l.text ? l.text.split(' ').length : 0
    cur.formulas += l.formulas
    cur.pictures += l.pictures
    cur.filled = true
  }
  return out
}

// What a document holds, for its card: { sections, filled, words, formulas, pictures, parts }
export function stats(html) {
  const o = outline(html)
  const heads = o.filter((s) => s.index >= 0)
  const sum = (k) => o.reduce((a, s) => a + s[k], 0)
  return { sections: heads.length, filled: heads.filter((s) => s.filled).length, words: sum('words'), formulas: sum('formulas'), pictures: sum('pictures'), parts: sum('parts') }
}
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`
// one line under a document's title: "4 sections · 180 words · 6 formulas"
export function summaryLine(st) {
  const bits = []
  if (st.sections) bits.push(plural(st.sections, 'section', 'sections'))
  bits.push(plural(st.words, 'word', 'words'))
  if (st.formulas) bits.push(plural(st.formulas, 'formula', 'formulas'))
  if (st.pictures) bits.push(plural(st.pictures, 'picture', 'pictures'))
  return bits.join(' · ')
}
// where a document stands: 'empty' (nothing written), 'draft', or 'typeset' (a PDF layout was made of it)
export function stateOf(task) {
  if (task?.typeset?.latex) return 'typeset'
  const st = stats(task?.answerHtml)
  return st.words || st.formulas || st.pictures ? 'draft' : 'empty'
}

// ---------------------------------------------------------------- templates
export const TEMPLATES = [
  { id: 'blank', title: 'Blank page', sub: 'Just write', name: 'Untitled document', sections: [] },
  { id: 'solutions', title: 'Solution sheet', sub: 'Answers of a set', name: 'Solution sheet', sections: ['Task 1', 'Task 2', 'Task 3'] },
  { id: 'lab', title: 'Lab report', sub: 'Aim to conclusion', name: 'Lab report', sections: ['Aim', 'Theory', 'Measurements', 'Results', 'Conclusion'] },
  { id: 'formulas', title: 'Formula summary', sub: 'From the sheet', name: 'Formula summary', sections: ['Definitions', 'Formulas', 'Examples'] },
  { id: 'notes', title: 'Course notes', sub: 'Topic by topic', name: 'Course notes', sections: ['Key ideas', 'Worked examples', 'To remember'] },
  { id: 'exam', title: 'Exam paper', sub: 'Tasks to sit, timed', name: 'Exam paper', sections: ['Task 1 (6 p)', 'Task 2 (6 p)', 'Task 3 (12 p)'] },
]
export const templateOf = (id) => TEMPLATES.find((t) => t.id === id) || TEMPLATES[0]
export const headingHtml = (text) => HEAD + esc(String(text ?? '').replace(/\s+/g, ' ').trim())
// the body a new document starts with: its headings, each with an empty line to write on
export function templateHtml(id) {
  return templateOf(id)
    .sections.map((s) => headingHtml(s) + '<br>')
    .join('<br>')
}

// ---------------------------------------------------------------- parts
const SPACE_OF = (subject) => (subject === 'Physics' ? 'physics' : subject === SUBJECT ? 'assembly' : 'math')
const SPACE_NAME = { math: 'Mathematics', physics: 'Physics', assembly: 'Assembly' }
const hasBody = (html) => linesOf(html).some(hasContent)
const latestPoints = (task, partId) => {
  const r = (task.gradings || []).at(-1)?.result
  if (!r) return null
  if (!partId) return { points: r.points, max: task.maxPoints }
  const p = (r.parts || []).find((x) => x.id === partId)
  const part = (task.parts || []).find((x) => x.id === partId)
  return p && part ? { points: p.points, max: part.maxPoints } : null
}

// The answers of a task that can be placed in a document: the task's own answer, or one per part that has one.
// { key, taskId, partId, title, label, subject, space, html, score: { points, max } | null }
export function answerParts(task) {
  if (!task || isDoc(task)) return []
  const base = { taskId: task.id, title: String(task.title || 'Untitled task'), subject: task.subject || '', space: SPACE_OF(task.subject) }
  if (Array.isArray(task.parts) && task.parts.length) {
    return task.parts
      .filter((p) => hasBody(p.answerHtml))
      .map((p) => ({ ...base, key: `${task.id}#${p.id}`, partId: p.id, label: String(p.label || ''), html: p.answerHtml, score: latestPoints(task, p.id) }))
  }
  return hasBody(task.answerHtml) ? [{ ...base, key: task.id, partId: null, label: '', html: task.answerHtml, score: latestPoints(task, null) }] : []
}
// the caption of a placed part: "Braking car a) · Physics"
export const captionOf = (part) => `${part.title}${part.label ? ` ${part.label})` : ''} · ${part.kind === 'formula' ? 'Formula sheet' : SPACE_NAME[part.space] || 'Mathematics'}`

// The lines that go into a document for a part: its caption, then its lines, each marked as a line of a placed
// part (a centered line stays centered). Headings, captions and part marks of the source are not carried over.
// Returns HTML for the editor: lines separated by <br>.
export function placedHtml(part) {
  const lines = linesOf(part.html)
    .filter(hasContent)
    .map((l) => {
      const body = stripMarks(l.html).replace(/^(?:\s|&nbsp;)+|(?:\s|&nbsp;)+$/g, '')
      return PART + (l.run.includes(MARK) ? MARK : '') + body
    })
  if (!lines.length) return ''
  return [CAP + esc(captionOf(part)), ...lines].join('<br>')
}
// a formula of the formula sheet as a part: one centered line
export const formulaPart = ({ title, latex, src }) => ({
  kind: 'formula', key: 'formula:' + latex, taskId: null, partId: null, title: String(title || 'Formula'), label: '', space: 'math',
  html: `${MARK}<img src="${esc(src).replace(/"/g, '&quot;')}" alt="${esc(latex).replace(/"/g, '&quot;')}">`,
})

// the captions of a document, in order: what each placed part says it is
export const captionsIn = (html) => linesOf(html).filter((l) => l.run.includes(CAP)).map((l) => l.text)

// ---------------------------------------------------------------- what a document remembers (task.doc)
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,80}$/
export const MAX_PLACED = 200
// Only the known fields, cut to size: { template, placed: [{ caption, taskId, partId, at }] }. null when empty.
export function cleanDoc(doc) {
  if (!doc || typeof doc !== 'object') return null
  const out = {}
  if (typeof doc.template === 'string' && TEMPLATES.some((t) => t.id === doc.template)) out.template = doc.template
  // an exam paper: the space its tasks belong to, and the exam set made from it (Exams, public/app.js)
  if (doc.exam && typeof doc.exam === 'object') {
    const e = {}
    if (doc.exam.space === 'math' || doc.exam.space === 'physics') e.space = doc.exam.space
    if (typeof doc.exam.setId === 'string' && ID_RE.test(doc.exam.setId)) e.setId = doc.exam.setId
    if (Object.keys(e).length) out.exam = e
  }
  const placed = (Array.isArray(doc.placed) ? doc.placed : [])
    .filter((p) => p && typeof p === 'object' && typeof p.caption === 'string' && p.caption.trim() && typeof p.taskId === 'string' && ID_RE.test(p.taskId))
    .slice(-MAX_PLACED)
    .map((p) => ({
      caption: p.caption.trim().slice(0, 300),
      taskId: p.taskId,
      ...(typeof p.partId === 'string' && ID_RE.test(p.partId) ? { partId: p.partId } : {}),
      at: typeof p.at === 'string' && !Number.isNaN(Date.parse(p.at)) ? p.at.slice(0, 40) : new Date(0).toISOString(),
    }))
  if (placed.length) out.placed = placed
  return Object.keys(out).length ? out : null
}
// a part was placed: remembered under its caption (the newest wins when two captions read the same)
export function withPlaced(doc, part, at = new Date().toISOString()) {
  if (!part?.taskId) return cleanDoc(doc)
  const caption = captionOf(part)
  const rest = (doc?.placed || []).filter((p) => p.caption !== caption)
  return cleanDoc({ ...(doc || {}), placed: [...rest, { caption, taskId: part.taskId, ...(part.partId ? { partId: part.partId } : {}), at }] })
}
// the source of a caption line, if the document remembers one: { taskId, partId }
export function sourceOf(doc, caption) {
  const c = String(caption ?? '').replace(/\s+/g, ' ').trim()
  return (doc?.placed || []).find((p) => p.caption.replace(/\s+/g, ' ').trim() === c) || null
}
// what is placed in the body right now: the remembered sources whose caption still stands in it
export function placedNow(doc, html) {
  const here = new Set(captionsIn(html))
  return (doc?.placed || []).filter((p) => here.has(p.caption.replace(/\s+/g, ' ').trim()))
}

// ---------------------------------------------------------------- exam papers (Exams <-> Assembly)
// An exam paper is a document whose sections are tasks: the heading names the task and its points ("Task 1 (6 p)",
// "Limits, 12 p", "Kinematics 12p"; 12 when it says none), and what stands under it is the statement. Exams makes a
// timed exam set from it, one task per section; an exam set becomes a paper the same way back.
export const EXAM_POINTS = 12
const POINTS_RE = /[\s,·:–-]*\(?\s*(\d{1,2})\s*(?:p|pts?|points?|pistettä|pist\.?)\s*\)?\s*$/i
export function headingPoints(text) {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim()
  const m = t.match(POINTS_RE)
  const points = m ? Number(m[1]) : null
  const title = (m ? t.slice(0, m.index) : t).trim()
  return { title: title || t, points: points >= 1 && points <= 60 ? points : null }
}
const NO_MARKS = new RegExp(`[${HEAD}${PART}${CAP}]`, 'g')
// the tasks of a paper, in order: { title, maxPoints, promptHtml, text }. A section with no statement is left out;
// captions of placed answers stay out of the statement (an answer is no part of a paper).
export function examTasks(html) {
  const out = []
  let cur = null
  for (const l of linesOf(html)) {
    if (l.run.includes(HEAD)) {
      const h = headingPoints(l.text)
      cur = { title: h.title || `Task ${out.length + 1}`, maxPoints: h.points || EXAM_POINTS, lines: [] }
      out.push(cur)
      continue
    }
    if (!cur || l.run.includes(CAP)) continue
    cur.lines.push(l)
  }
  return out
    .map((t) => {
      const lines = t.lines.slice()
      while (lines.length && !hasContent(lines[0])) lines.shift()
      while (lines.length && !hasContent(lines.at(-1))) lines.pop()
      return { title: t.title.slice(0, 200), maxPoints: t.maxPoints, promptHtml: lines.map((l) => l.html.replace(NO_MARKS, '')).join('<br>'), text: lines.map((l) => l.text).filter(Boolean).join('\n') }
    })
    .filter((t) => t.promptHtml.replace(/<br>/g, '').trim())
}
// a paper from tasks ({ title, maxPoints, promptHtml }): a heading with the points over each statement
export function examPaperHtml(tasks) {
  return (tasks || [])
    .map((t, i) => `${headingHtml(`${String(t.title || `Task ${i + 1}`).trim()} (${Number(t.maxPoints) || EXAM_POINTS} p)`)}<br>${String(t.promptHtml || '').replace(NO_MARKS, '') || ''}<br>`)
    .join('<br>')
}

// Where to end a preview so that no row is cut through. boxes: [top, bottom] of every piece of text and formula;
// pieces that share height are one row (a fraction and the words beside it). Rows are taken while they end within
// `room`; the first is always taken. { height, more }: the height that shows them, and whether rows are left out.
export function wholeRows(boxes, room) {
  const rows = []
  for (const [top, bottom] of [...boxes].sort((a, b) => a[0] - b[0])) {
    const last = rows[rows.length - 1]
    // text boxes of neighbouring rows may touch by a pixel or two
    if (last && top < last[1] - 3) last[1] = Math.max(last[1], bottom)
    else rows.push([top, bottom])
  }
  let n = rows.length ? 1 : 0
  while (n < rows.length && rows[n][1] <= room) n++
  return { height: n ? Math.ceil(rows[n - 1][1]) : 0, more: n < rows.length }
}
