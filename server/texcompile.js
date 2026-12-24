// Compiles a Typeset document (public/typeset.js documentOf) to PDF with pdflatex, and draws its first pages as PNG
// for the preview. Runs in the DesqCompute container and in the local server.
//
// The LaTeX comes from Claude or from a person, so pdflatex is fenced in: an empty folder of its own, no shell
// (shell_escape f), reading and writing only inside that folder and the TeX tree (openin_any / openout_any p:
// no absolute paths, no "..", no dot files), an environment with nothing in it but PATH (no API key), a time limit,
// limits on memory and file size, and at most two runs at once. public/typeset.js checkBody is the wall before it.
// pdfTeX's own \pdfobj and \pdfximage do not keep to openin_any: checkBody refuses them, and in the container one
// compile cannot open another's folder through /proc (Dockerfile, "chmod 711").
const fs = require('fs')
const os = require('os')
const path = require('path')
const { spawn, spawnSync } = require('child_process')
const { FairQueue } = require('./fairqueue')

const typesetLib = import('../public/typeset.js')

const TIMEOUT_MS = 20000
const MAX_PAGES = 40 // a longer PDF is refused: no answer is that long
const PREVIEW_PAGES = 12
const PREVIEW_DPI = 110
const MAX_PDF = 16 * 1024 * 1024 // the pictures of a page may weigh 12 MB together

let available = null
function texAvailable() {
  if (available === null) {
    try {
      available = spawnSync('pdflatex', ['--version'], { timeout: 5000 }).status === 0
    } catch {
      available = false
    }
  }
  return available
}

// two compiles together at most; the rest wait their turn, person by person (server/fairqueue.js)
const line = new FairQueue({ slots: 2, busy: 'Many documents are being compiled just now. Try again in a moment.' })

function run(cmd, args, { cwd, timeout }) {
  return new Promise((resolve) => {
    // limits from the shell: 700 MB of memory (the container has 1 GB in all), files up to 50 MB, nothing else in the environment
    const sh = `ulimit -v 700000; ulimit -f 100000; exec "$0" "$@"`
    const child = spawn('/bin/sh', ['-c', sh, cmd, ...args], {
      cwd,
      env: { PATH: process.env.PATH || '/usr/bin:/bin', HOME: cwd, TEXMFOUTPUT: cwd, openin_any: 'p', openout_any: 'p', shell_escape: 'f', max_print_line: '1000' },
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: true,
    })
    let out = ''
    child.stdout.on('data', (d) => (out.length < 200000 ? (out += d) : null))
    child.stderr.on('data', (d) => (out.length < 200000 ? (out += d) : null))
    let timedOut = false
    const stop = (signal) => {
      try {
        process.kill(-child.pid, signal)
      } catch {}
    }
    const timer = setTimeout(() => {
      timedOut = true
      // interrupted, pdflatex still writes down where it was; what does not stop at that is killed
      stop('SIGINT')
      setTimeout(() => {
        stop('SIGKILL')
        resolve({ code: null, out, timedOut })
      }, 700)
    }, timeout)
    child.on('close', (code) => {
      clearTimeout(timer)
      resolve({ code: timedOut ? null : code, out, timedOut })
    })
  })
}

// What pdflatex wrote down about its run. A document can fill its log up to the file limit: the first 4 MB and the end
// are read, and the end is where the page count is.
const LOG_START = 4 * 1024 * 1024
const LOG_END = 256 * 1024
function readTexLog(dir) {
  try {
    const fd = fs.openSync(path.join(dir, 'main.log'), 'r')
    try {
      const { size } = fs.fstatSync(fd)
      const part = (from, length) => {
        const b = Buffer.alloc(length)
        return b.toString('latin1', 0, fs.readSync(fd, b, 0, length, from))
      }
      return size <= LOG_START + LOG_END ? part(0, size) : part(0, LOG_START) + '\n' + part(size - LOG_END, LOG_END)
    } finally {
      fs.closeSync(fd)
    }
  } catch {
    return ''
  }
}

// an empty folder for one compile, gone when it is done; people take turns
const inTexFolder = (who, work) =>
  line.run(who, async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'desq-tex-'))
    try {
      return await work(dir)
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

// document: the whole .tex; pictures: [{ n, bytes }] written next to it as pic-<n>.png / .jpg (public/typeset.js
// pictureKind decides which, from the bytes; anything else is left out and the page says so). Returns { ok: true, pdf: Buffer, pages: [Buffer png], pageCount }
// who: whose document it is, so that people take turns.
// or { ok: false, error, log } (log: pdflatex's log, for errorsOf in public/typeset.js).
async function compileLatex(document, pictures = [], who = '') {
  if (!texAvailable()) return { ok: false, unavailable: true, error: 'LaTeX (pdflatex) is not installed on this server.' }
  return inTexFolder(who, async (dir) => {
    fs.writeFileSync(path.join(dir, 'main.tex'), document)
    const { pictureKind, MAX_PICTURES } = await typesetLib
    for (const p of (Array.isArray(pictures) ? pictures : []).slice(0, MAX_PICTURES)) {
      const n = Number(p?.n)
      const kind = Number.isInteger(n) && n >= 1 && n <= MAX_PICTURES ? pictureKind(p.bytes) : null
      if (kind) fs.writeFileSync(path.join(dir, `pic-${n}.${kind}`), p.bytes)
    }
    const r = await run('pdflatex', ['-interaction=nonstopmode', '-halt-on-error', '-no-shell-escape', '-file-line-error', 'main.tex'], { cwd: dir, timeout: TIMEOUT_MS })
    const log = readTexLog(dir)
    if (r.timedOut) return { ok: false, error: 'Compiling took too long (over 20 s) and was stopped.', log: log || r.out }
    const pdfFile = path.join(dir, 'main.pdf')
    if (r.code !== 0 || !fs.existsSync(pdfFile)) return { ok: false, error: 'The LaTeX did not compile.', log: log || r.out }
    if (fs.statSync(pdfFile).size > MAX_PDF) return { ok: false, error: 'The PDF is too large.', log: '' }
    const pageCount = Number((log.match(/Output written on main\.pdf \((\d+) pages?/) || [])[1]) || 1
    if (pageCount > MAX_PAGES) return { ok: false, error: `The PDF has ${pageCount} pages; at most ${MAX_PAGES} are made.`, log: '' }
    const pdf = fs.readFileSync(pdfFile)
    const pages = []
    const p = await run('pdftoppm', ['-png', '-r', String(PREVIEW_DPI), '-f', '1', '-l', String(PREVIEW_PAGES), 'main.pdf', 'page'], { cwd: dir, timeout: TIMEOUT_MS })
    if (p.code === 0) {
      const files = fs.readdirSync(dir).filter((f) => /^page-\d+\.png$/.test(f)).sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]))
      for (const f of files) pages.push(fs.readFileSync(path.join(dir, f)))
    }
    return { ok: true, pdf, pages, pageCount }
  })
}

// the same result as JSON (base64), as the Worker and the page take it
function compiledJson(r) {
  if (!r.ok) return { ok: false, error: r.error, log: String(r.log || '').slice(-20000), unavailable: r.unavailable || undefined }
  return { ok: true, pdf: r.pdf.toString('base64'), pages: r.pages.map((b) => b.toString('base64')), pageCount: r.pageCount }
}

// pictures as JSON carries them: [{ n, data (base64) }] -> [{ n, bytes }]
const picturesFromJson = (list) => (Array.isArray(list) ? list : []).filter((p) => p && typeof p.data === 'string').map((p) => ({ n: Number(p.n), bytes: Buffer.from(p.data, 'base64') }))

module.exports = { compileLatex, compiledJson, texAvailable, picturesFromJson, inTexFolder, runTex: run, readTexLog }
