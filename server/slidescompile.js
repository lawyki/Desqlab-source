// Slides (public/slides.js): a pasted Beamer deck to PDF, and each of its pages as SVG for the screen, in the same
// fence as every other LaTeX here (server/texcompile.js: an empty folder, no shell, time and memory limits).
//
// One slide that LaTeX cannot make never stops the others: pdflatex goes on past an error (nonstopmode), the log says
// on which slide it was, and a slide that stops it altogether is left with its title only and the deck is made again.
const fs = require('fs')
const path = require('path')
const { inTexFolder, runTex, texAvailable } = require('./texcompile')

const lib = import('../public/slides.js')

const RUN_MS = 45000
const ALL_MS = 100000 // everything together, for one deck
const MAX_PAGES = 250
const MAX_SVG = 1500000 // a page with a heavier drawing than this is shown as a picture
const MAX_ALL = 24 * 1024 * 1024
const FONT_DIR = path.join(__dirname, 'tex', 'inter')

// packages that this machine's LaTeX turned out not to have
const missing = new Set()

// options: look, handout, only (public/slides.js documentOf). pages: false gives the PDF alone.
// { ok: true, pdf: Buffer | null, pages: [svg or data: address], slides: [{ from, to, error }], pageCount, ratio, notes }
async function compileDeck(tex, { look = 'paper', handout = false, only = null, pages = true, runMs = RUN_MS } = {}, who = '') {
  if (!texAvailable()) return { ok: false, unavailable: true, error: 'LaTeX (pdflatex) is not installed on this server.' }
  const S = await lib
  const total = S.countSlides(S.cleanDeck({ tex })?.tex || '')
  if (!total || (only != null && !(only >= 0 && only < total))) return { ok: false, error: 'There are no slides in this LaTeX.' }
  return inTexFolder(who, async (dir) => {
    const until = Date.now() + ALL_MS
    if (look !== 'own') for (const f of fs.readdirSync(FONT_DIR)) if (!f.endsWith('.txt')) fs.symlinkSync(path.join(FONT_DIR, f), path.join(dir, f))
    const empty = []
    const stopped = {}
    let shrink = []
    let doc = null
    let log = ''
    let seen = null
    const once = async () => {
      doc = S.documentOf(tex, { look, handout, only, shrink, empty, without: [...missing], marks: true })
      fs.writeFileSync(path.join(dir, 'main.tex'), doc.tex)
      fs.rmSync(path.join(dir, 'main.pdf'), { force: true })
      const r = await runTex('pdflatex', ['-interaction=nonstopmode', '-no-shell-escape', '-file-line-error', 'main.tex'], { cwd: dir, timeout: Math.max(1000, Math.min(runMs, until - Date.now())) })
      log = ''
      try {
        log = fs.readFileSync(path.join(dir, 'main.log'), 'latin1')
      } catch {}
      // stopped from outside, pdflatex never wrote the end of its log: what it said tells which slide it was on
      if (r.timedOut || !log) log += '\n' + r.out
      seen = S.readLog(log, doc)
      return !r.timedOut && fs.existsSync(path.join(dir, 'main.pdf')) && seen.pages != null
    }
    let made = await once()
    for (let tries = 0; !made && tries < 6 && Date.now() < until - 3000; tries++) {
      const lost = log.match(/File `([\w-]+)\.sty' not found/)
      if (lost && !missing.has(lost[1])) missing.add(lost[1])
      else if (seen.last != null && !empty.includes(seen.last)) {
        stopped[seen.last] = seen.errors[seen.last] || { message: 'LaTeX stopped on this slide.' }
        empty.push(seen.last)
      } else break
      // what the run before it left behind can be half written
      for (const f of fs.readdirSync(dir)) if (/^main\.(?:aux|nav|toc|snm|out|vrb)$/.test(f)) fs.rmSync(path.join(dir, f), { force: true })
      made = await once()
    }
    if (!made) return { ok: false, error: 'The slides did not compile.', log }
    const first = seen
    // a slide that ran over its page is made smaller, and what looks things up (contents, references) needs a second run
    shrink = look === 'own' ? [] : seen.over
    if ((shrink.length || doc.twice) && Date.now() < until - 3000) {
      const kept = fs.readFileSync(path.join(dir, 'main.pdf'))
      const before = { doc, seen }
      if (!(await once())) {
        fs.writeFileSync(path.join(dir, 'main.pdf'), kept)
        ;({ doc, seen } = before)
      }
    }
    if (seen.pages > MAX_PAGES) return { ok: false, error: `The slides make ${seen.pages} pages; at most ${MAX_PAGES} are made.` }
    const errors = { ...first.errors, ...seen.errors }
    for (const i of Object.keys(stopped)) errors[i] = { ...stopped[i], empty: true }
    const slides = doc.slides.map((s, k) => {
      const from = seen.starts[s.i] ?? 1
      const next = doc.slides[k + 1]
      const to = Math.max(from, next ? (seen.starts[next.i] ?? from + 1) - 1 : seen.pages)
      const error = s.refused ? { refused: s.refused } : errors[s.i]
      return { from: Math.min(from, seen.pages), to: Math.min(to, seen.pages), ...(error ? { error } : {}) }
    })
    const out = { ok: true, pdf: fs.readFileSync(path.join(dir, 'main.pdf')), pages: [], slides, pageCount: seen.pages, ratio: 16 / 9, notes: doc.notes }
    if (pages) {
      out.pages = await drawPages(dir, seen.pages, until)
      if (!out.pages) return { ok: false, error: 'The slides could not be drawn. Try again in a moment.' }
      const box = String(out.pages[0]).match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/)
      if (box) out.ratio = Math.round((box[1] / box[2]) * 1000) / 1000
    }
    return out
  })
}

// every page as SVG, sharp at any size: a few at a time from one PDF
async function drawPages(dir, count, until) {
  const out = new Array(count)
  let next = 1
  let size = 0
  let failed = false
  const work = async () => {
    while (next <= count && !failed) {
      const n = next++
      const left = until + 20000 - Date.now()
      if (left < 500) return void (failed = true)
      const at = ['-f', String(n), '-l', String(n)]
      const file = path.join(dir, `p${n}.svg`)
      const r = await runTex('pdftocairo', ['-svg', ...at, 'main.pdf', `p${n}.svg`], { cwd: dir, timeout: Math.min(20000, left) })
      let page = r.code === 0 && fs.existsSync(file) && fs.statSync(file).size <= MAX_SVG ? fs.readFileSync(file, 'utf8') : null
      if (!page) {
        await runTex('pdftocairo', ['-jpeg', '-singlefile', '-scale-to-x', '1600', '-scale-to-y', '-1', ...at, 'main.pdf', `p${n}`], { cwd: dir, timeout: Math.min(20000, left) })
        const jpg = path.join(dir, `p${n}.jpg`)
        if (!fs.existsSync(jpg)) return void (failed = true)
        page = `data:image/jpeg;base64,${fs.readFileSync(jpg).toString('base64')}`
      }
      size += page.length
      if (size > MAX_ALL) return void (failed = true)
      out[n - 1] = page
    }
  }
  await Promise.all([work(), work()])
  return failed ? null : out
}

// the same as JSON, as the Worker and the page take it
function deckJson(r) {
  if (!r.ok) return { ok: false, error: r.error, unavailable: r.unavailable || undefined, log: String(r.log || '').slice(-6000) || undefined }
  return { ...r, pdf: r.pdf ? r.pdf.toString('base64') : null }
}
// a request's body -> what compileDeck takes
function deckRequest(body) {
  const only = Number.isInteger(body?.only) ? body.only : null
  return { look: ['paper', 'night', 'own'].includes(body?.look) ? body.look : 'paper', handout: body?.handout === true, only, pages: body?.pages !== false }
}

module.exports = { compileDeck, deckJson, deckRequest }
