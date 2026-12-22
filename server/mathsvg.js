// Formula pictures: the exam editor's MathJax setup (rich-text-editor/server/mathSvg.js: same MathJax, same
// extensions, same limits, same error picture) plus Desq's array extension (\cline, \multicolumn; see
// server/mathjax/desq-array.js), and with every formula drawn on its own: one process draws everybody's formulas, and
// a \def in one must not reach the next (server/mathjax/desq-fresh.js). The editor package starts MathJax as soon as its own file is loaded, with no
// room for another extension, so the few lines of setup are repeated here.
const path = require('path')
const { pathToFileURL } = require('url')
const editorServer = path.dirname(require.resolve('rich-text-editor/server/mathSvg.js'))
const mathjaxNode = require.resolve('mathjax-node', { paths: [editorServer] })
const mjAPI = require(mathjaxNode)
// mathjax-node asks for jsdom 11 of 2018 and the unmaintained packages it brings; package.json "overrides" gives it a
// current one, where this method has a new name
const { VirtualConsole } = require(require.resolve('jsdom', { paths: [path.dirname(mathjaxNode)] }))
VirtualConsole.prototype.sendTo ??= VirtualConsole.prototype.forwardTo

const MAX_NESTING_LEVEL = 20
const MAX_LENGTH = 5000

mjAPI.config({
  extensions: 'Safe,TeX/mhchem.js,[desq]/desq-array.js,[desq]/desq-fresh.js',
  paths: { desq: pathToFileURL(path.join(__dirname, 'mathjax')).href },
  MathJax: { SVG: { font: 'Latin-Modern' } },
})
mjAPI.start()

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

function latexToSvg(latex, cb) {
  if ((latex && latex.length > MAX_LENGTH) || nestingIsTooDeep(latex)) return cb(errorResponse())
  mjAPI.typeset({ math: latex, format: 'TeX', mml: false, svg: true, linebreaks: true, width: 100 }, (data) => {
    cb(data.errors ? errorResponse() : data.svg)
  })
}

const isErrorSvg = (svg) => svg === ERROR_SVG

module.exports = { latexToSvg, isErrorSvg }
