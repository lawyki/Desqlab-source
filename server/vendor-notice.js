// The editor bundle as this site serves it: the prebuilt file from the rich-text-editor package with a licence
// notice in front, since the file itself carries no copyright or licence text for the editor (MIT asks for both in
// every copy). Full texts for everything in it are on licenses.html. Used by server/index.js and cloud/build-assets.js.
const fs = require('fs')
const path = require('path')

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
 * Changed by Desq in one place: the React root of an editor is kept on its container, so that it can be unmounted.
 * It also contains React, jQuery, sanitize-html, styled-components and their dependencies, under the MIT, ISC and
 * BSD licences. Full licence texts: https://desqlab.com/licenses.html
 */
`
  return notice + withRoot(fs.readFileSync(file, 'utf8'))
}

// One change to the package's code: the React root of each editor is kept on its container (container.dqRoot), so the
// app can take an editor down when its task closes. The package has no way to: every editor ever opened stayed in
// memory and kept listening to every key of the page. Without the expected place in the code (another version of the
// package) the file is served as it is, and test/reliability.test.mjs says so.
const ROOT = /return ([\w$.]+)\.createRoot\((\w+)\)\.render\(/g
const withRoot = (code) => code.replace(ROOT, (all, dom, el) => `return(${el}.dqRoot=${dom}.createRoot(${el})).render(`)

module.exports = { editorBundle, withRoot }
