// The editor bundle as this site serves it, with a licence notice in front: the package's file has none, and MIT asks for
// one in every copy. Full texts: licenses.html.
const fs = require('fs')
const path = require('path')
const { braces } = require('./editor-underbrace.js')

function editorBundle() {
  const file = require.resolve('rich-text-editor/dist/rich-text-editor-bundle.js')
  const pkg = JSON.parse(fs.readFileSync(path.join(path.dirname(file), '..', 'package.json'), 'utf8'))
  const licence = fs.readFileSync(path.join(path.dirname(file), '..', 'LICENSE'), 'utf8').trim()
  const notice = `/*! rich-text-editor ${pkg.version} (https://github.com/digabi/rich-text-editor)
 *
 * ${licence.replace(/\*\//g, '* /').split('\n').join('\n * ')}
 *
 * This bundle also contains MathQuill (https://github.com/mathquill/mathquill), packaged as @digabi/mathquill,
 * which is subject to the Mozilla Public License, v. 2.0: if a copy of the MPL was not distributed with this file,
 * you can obtain one at https://mozilla.org/MPL/2.0/. Its source code is available at the address above.
 * Changed by Desq in six places: the React root of an editor is kept on its container, so that it can be unmounted,
 * words inside a formula (\\text{...}) are written as text and never as HTML, an answer is tidied in a document of its
 * own, so that its pictures are not asked for, a formula keeps what stands behind the # of its address, a formula's
 * box glides to its caret only where it has something to scroll, and \\underbrace and \\overbrace are
 * added to the commands (the function "braces", under the MPL 2.0 like the rest of MathQuill).
 * It also contains React, jQuery, sanitize-html, styled-components and their dependencies, under the MIT, ISC and
 * BSD licences. Full licence texts: https://desqlab.com/licenses.html
 */
`
  return notice + withBraces(withStillBox(withMarks(withPictures(withQuietTidy(withPlainText(withRoot(fs.readFileSync(file, 'utf8'))))))))
}

// The React root of each editor is kept on its container (container.dqRoot), so the app can take an editor down; without it
// every editor ever opened stays in memory. If the place in the code is not found (another version of the package) the
// file is served as it is, and test/reliability.test.mjs says so.
const ROOT = /return ([\w$.]+)\.createRoot\((\w+)\)\.render\(/g
const withRoot = (code) => code.replace(ROOT, (all, dom, el) => `return(${el}.dqRoot=${dom}.createRoot(${el})).render(`)

// MathQuill writes the words of \text{…} into the page as HTML, so \text{<img src=x onerror=…>} became an element. Here they
// are text. This has to hold: without the expected place in the code the bundle is not served at all.
const WORDS = 'mathquill-command-id=\'+this.id+">"+this.textContents()+"</span>"'
function withPlainText(code) {
  if (code.split(WORDS).length !== 2) throw new Error('The editor package changed: look for textContents in its bundle and fit withPlainText to it (server/vendor-notice.js)')
  return code.replace(WORDS, () => WORDS.replace('this.textContents()', 'this.textContents().replace(/&/g,"&amp;").replace(/</g,"&lt;")'))
}

// After every key the package tidies the whole answer in a <div> of the page, and the browser asks for each picture in it:
// a formula being written was drawn again for every letter. A document of its own loads nothing.
const TIDY = /document\.createElement\("div"\)(;t\.innerHTML=e\.trim\(\);|;return t\.innerHTML=e,)/g
const withQuietTidy = (code) => code.replace(TIDY, 'document.implementation.createHTMLDocument("").createElement("div")$1')

// With every paste the package saves the pictures in the answer that are data: addresses. A visitor's carry their size behind
// a # (public/picfile.js): they are saved already, and it could not read them.
const DATA = 'base64,(.+)$/'
const withPictures = (code) => code.replace(DATA, () => 'base64,([^#]+)$/')

// When an answer opens, each formula got its address anew without its #, where the results of the calculator are noted
// (public/live.js): after a reload the grader was no longer told of them.
const ADDRESS = /pathname:(\w+),search:(\w+),protocol:(\w+)\}(=new URL\([^;]*;[^;]*?`\$\{\w+\}\$\{\1\}\$\{\2\})`/
const withMarks = (code) => code.replace(ADDRESS, (all, path, search, protocol, rest) => `pathname:${path},search:${search},hash:dqMark,protocol:${protocol}}${rest}\${dqMark}\``)

// At every key MathQuill glides the formula's box sideways to its caret, for a tenth of a second. A box that grows with
// its formula has nothing to scroll, and the page worked out five frames of a move by nothing. Now it glides only
// where there is something to move. Without the expected place the file is served as it is (test/reliability.test.mjs).
const GLIDE = 'this.root.jQ.stop().animate({scrollLeft:'
const withStillBox = (code) => (code.split(GLIDE).length === 2 ? code.replace(GLIDE, () => 'this.root.jQ[0].scrollWidth>this.root.jQ[0].clientWidth&&' + GLIDE) : code)

// An addition: \underbrace and \overbrace among MathQuill's commands (server/editor-underbrace.js). Nothing that is there
// changes. Without the expected place the file is served without them, and test/underbrace.test.mjs says so.
const COMMANDS = /;(\w+)\.editable=\1\.MathQuillMathField=/
const withBraces = (code) => code.replace(COMMANDS, (all, list) => `;(${braces})(${list})${all}`)

module.exports = { editorBundle, withRoot, withPlainText, withQuietTidy, withPictures, withMarks, withStillBox, withBraces }
