// Formula pictures: the exam editor's MathJax setup (rich-text-editor/server/mathSvg.js) plus Desq's arrays
// (mathjax/desq-array.js), every formula on its own (mathjax/desq-fresh.js). The package starts MathJax by itself with no
// room for another extension, so its few lines of setup are repeated here.
// MathJax runs on a thread (mathsvg-worker.js) with a time limit, since a short formula can ask for hours of work: then the
// thread is stopped, the formula gets the error picture and the next one a fresh MathJax.
const path = require('path')
const { Worker } = require('worker_threads')

const MAX_NESTING_LEVEL = 20
const MAX_LENGTH = 5000
// under the six seconds the cloud waits for a picture; the slowest formula seen in real use takes under two
const TIME_LIMIT_MS = Number(process.env.FORMULA_TIME_MS) || 5000
// MathJax has this long to start (two seconds on an idle machine) before the thread is taken for stuck
const START_LIMIT_MS = 60000

// the editor's own error picture, word for word
const ERROR_SVG = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<svg width="305px" height="20px" viewBox="0 0 305 20" version="1.1" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">
    <title>Group 2</title>
    <defs></defs>
    <g stroke="none" stroke-width="1" fill="none" fill-rule="evenodd">
        <g transform="translate(-241.000000, -219.000000)">
            <g transform="translate(209.000000, 207.000000)">
                <rect x="-1.58632797e-14" y="0" width="80" height="40"></rect>
                <g transform="translate(32.000000, 12.000000)">
                    <polygon id="Combined-Shape" fill="#9B0000" fill-rule="nonzero" points="0 18 8.04006 2 16.08012 18"></polygon>
                    <polygon id="Combined-Shape-path" fill="#FFFFFF" points="7 14 9 14 9 16 7 16"></polygon>
                    <polygon id="Combined-Shape-path" fill="#FFFFFF" points="7 7 9 7 9 12 7 12"></polygon>
                </g>
            </g>
        </g>
    </g>
    <text x="25" y="16" fill="red">Virhe LaTeX-koodissa / Fel i LaTeX-koden</text>
</svg>`
const errorResponse = () => ERROR_SVG

function nestingIsTooDeep(latex) {
  let level = 0
  for (const m of latex.match(/\\right|\\left|\\begin|\\end|\{|\}/g) || []) {
    if (m === '\\left' || m === '{' || m === '\\begin') level++
    else level--
    if (level > MAX_NESTING_LEVEL) return true
  }
  return false
}

// one formula at a time, in the order they came, as before
const waiting = []
let current = null
let thread = null
let nextId = 1

function startThread() {
  const t = new Worker(path.join(__dirname, 'mathsvg-worker.js'))
  thread = t
  t.ready = false
  t.on('message', (m) => {
    if (t !== thread) return
    if (m.ready) {
      t.ready = true
      return current ? send() : t.unref()
    }
    if (current && m.id === current.id) finish(m.svg || errorResponse(), false)
  })
  // a thread that fell over (out of memory, say) takes only its own formula with it
  const gone = () => {
    if (t !== thread) return
    thread = null
    if (current) finish(errorResponse(), true)
  }
  t.on('error', gone)
  t.on('exit', gone)
}

function send() {
  limit(TIME_LIMIT_MS)
  thread.postMessage({ id: current.id, latex: current.latex })
}

function limit(ms) {
  clearTimeout(current.timer)
  current.timer = setTimeout(() => {
    const t = thread
    thread = null
    t?.terminate()
    finish(errorResponse(), true)
  }, ms)
}

function finish(svg, stopped) {
  const job = current
  current = null
  clearTimeout(job.timer)
  if (!waiting.length) thread?.unref()
  try {
    job.cb(svg, { stopped })
  } finally {
    next()
  }
}

function next() {
  if (current || !waiting.length) return
  current = waiting.shift()
  if (!thread) startThread()
  // an idle thread never keeps a script alive (the page build, the tests); one with a formula does
  thread.ref()
  if (thread.ready) send()
  else limit(START_LIMIT_MS)
}

// cb(svg, { stopped }): stopped says the formula was given up on (time limit, or the thread fell over) and not found
// faulty, so the same formula may well draw on another try and its error picture should not be kept
function latexToSvg(latex, cb) {
  if (typeof latex !== 'string') latex = String(latex ?? '')
  if (latex.length > MAX_LENGTH || nestingIsTooDeep(latex)) return cb(errorResponse(), { stopped: false })
  waiting.push({ id: nextId++, latex, cb })
  next()
}

// MathJax comes up with the server, not with the first formula somebody waits for
startThread()
thread.unref()

const isErrorSvg = (svg) => svg === ERROR_SVG

// a no-break space in an address stands for LaTeX's own space; an ordinary one only ends a command
// and °C typed in one go (^\circC) still means degrees: saved tasks have it, and it is no command of LaTeX
// and f\'(x), written so by five lobby tasks until 1 Jan 2027, is f'(x): notebooks hold copies of them
const spaced = (latex) =>
  latex
    .replaceAll('\u00a0', '\\ ')
    .replace(/\\circC(?![a-zA-Z])/g, '\\circ\\mathrm{C}')
    .replace(/\\(\\|')/g, (m, c) => (c === "'" ? c : m))

module.exports = { spaced, latexToSvg, isErrorSvg }
