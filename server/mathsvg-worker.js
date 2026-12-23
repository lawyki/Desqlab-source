// The MathJax behind server/mathsvg.js, on a thread of its own. MathJax draws a formula in one go and cannot be
// interrupted from inside, so the thread is what gets stopped when a formula takes too long (see mathsvg.js).
// Runs in the container: nothing here may come from outside server/ and node_modules.
const path = require('path')
const { pathToFileURL } = require('url')
const { parentPort } = require('worker_threads')
const editorServer = path.dirname(require.resolve('rich-text-editor/server/mathSvg.js'))
const mathjaxNode = require.resolve('mathjax-node', { paths: [editorServer] })
const mjAPI = require(mathjaxNode)
// mathjax-node asks for jsdom 11 of 2018 and the unmaintained packages it brings; package.json "overrides" gives it a
// current one, where this method has a new name
const { VirtualConsole } = require(require.resolve('jsdom', { paths: [path.dirname(mathjaxNode)] }))
VirtualConsole.prototype.sendTo ??= VirtualConsole.prototype.forwardTo

mjAPI.config({
  extensions: 'Safe,TeX/mhchem.js,[desq]/desq-array.js,[desq]/desq-fresh.js',
  paths: { desq: pathToFileURL(path.join(__dirname, 'mathjax')).href },
  MathJax: { SVG: { font: 'Latin-Modern' } },
})
mjAPI.start()

parentPort.on('message', ({ id, latex }) => {
  mjAPI.typeset({ math: latex, format: 'TeX', mml: false, svg: true, linebreaks: true, width: 100 }, (data) => {
    parentPort.postMessage({ id, svg: data.errors ? null : data.svg })
  })
})
// a first formula brings MathJax and its fonts up; the time limit of the real ones counts from after it
mjAPI.typeset({ math: 'x', format: 'TeX', mml: false, svg: true }, () => parentPort.postMessage({ ready: true }))
