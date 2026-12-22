// Writes public/licenses.html: the licences of the third-party code and fonts that desqlab.com sends to browsers.
// The texts come from the installed packages (node_modules) and from extras/licenses/ (MPL-2.0 and the font licences).
// Run after changing the editor version or a font:  node extras/licenses.mjs
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(path.join(ROOT, 'package.json'))
const here = (f) => fs.readFileSync(path.join(ROOT, 'extras', 'licenses', f), 'utf8')
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const pkgDir = (name) => path.join(ROOT, 'node_modules', name)
const pkgJson = (name) => JSON.parse(fs.readFileSync(path.join(pkgDir(name), 'package.json'), 'utf8'))
function licenceText(name) {
  const f = fs.readdirSync(pkgDir(name)).find((n) => /^licen[cs]e(\.(md|txt))?$/i.test(n))
  if (!f) throw new Error(`no licence file in ${name}`)
  return fs.readFileSync(path.join(pkgDir(name), f), 'utf8').trim()
}

// what the editor bundle (rich-text-editor/dist/rich-text-editor-bundle.js) is built from, besides the editor itself
// and MathQuill: its runtime dependencies as installed (React, jQuery, sanitize-html and styled-components, and theirs)
const BUNDLED = [
  'react', 'react-dom', 'scheduler', 'classnames', 'jquery',
  'sanitize-html', 'htmlparser2', 'domhandler', 'domelementtype', 'domutils', 'dom-serializer', 'entities',
  'escape-string-regexp', 'is-plain-object', 'parse-srcset', 'launder', 'dayjs', 'postcss', 'nanoid', 'picocolors', 'source-map-js',
  'styled-components', 'stylis', '@emotion/is-prop-valid', '@emotion/memoize', 'postcss-value-parser',
]

const editor = pkgJson('rich-text-editor')
const mq = pkgJson('@digabi/mathquill')
const block = (title, text) => `<details><summary>${title}</summary><pre>${esc(text)}</pre></details>`
const pkgBlock = (name) => {
  const p = pkgJson(name)
  // no version: the bundle is prebuilt upstream, so the versions inside it can differ from the ones installed here
  return block(`${esc(name)} <span class="lic">${esc(p.license)}</span>`, licenceText(name))
}

const article = `<article class="doc">
  <h1>Licences</h1>
  <p class="sub">Third-party code and fonts that this site sends to your browser, and their licences.</p>

  <h2>Desq</h2>
  <p>Desq itself is source-available and free for non-commercial use, under the PolyForm Noncommercial License 1.0.0: see <a href="https://github.com/lawyki/Desqlab-source/blob/main/LICENSE">LICENSE</a> in its <a href="https://github.com/lawyki/Desqlab-source">source repository</a>. Versions published before 19 December 2026 were released under the MIT licence.</p>

  <h2>The math editor</h2>
  <p>The editor is <a href="https://github.com/digabi/rich-text-editor">rich-text-editor</a> ${esc(editor.version)} by the Matriculation Examination Board, Finland (YTL), under the MIT licence. This site serves its prebuilt bundle unchanged except for a licence notice added at the top.</p>
  ${block(`rich-text-editor ${esc(editor.version)} <span class="lic">MIT</span>`, licenceText('rich-text-editor'))}

  <h2>MathQuill</h2>
  <p>The formula input is <a href="https://github.com/mathquill/mathquill">MathQuill</a>, as packaged by YTL in <code>@digabi/mathquill</code> ${esc(mq.version)}. It is part of the editor bundle, and its styles and fonts are served from <code>/mathquill/</code>. MathQuill is subject to the Mozilla Public License 2.0 (full text below). Its source code is available at <a href="https://github.com/mathquill/mathquill">github.com/mathquill/mathquill</a>, and the exact package this site ships is at <a href="https://registry.npmjs.org/@digabi/mathquill/-/mathquill-${esc(mq.version)}.tgz">registry.npmjs.org</a>. Desq does not modify it.</p>
  <p>MathQuill ships the Symbola font by George Douros, which its author offers free for any use.</p>

  <h2>Inside the editor bundle</h2>
  <p>The editor bundle also contains these open-source packages. Each licence is shown in full as published with the package.</p>
  ${BUNDLED.map(pkgBlock).join('\n  ')}

  <h2>Fonts</h2>
  <p>The fonts in <code>/fonts/</code> are latin subsets in WOFF2, each under the SIL Open Font License 1.1.</p>
  ${block('Inter <span class="lic">OFL-1.1</span>', here('OFL-Inter.txt'))}
  ${block('Space Grotesk <span class="lic">OFL-1.1</span>', here('OFL-SpaceGrotesk.txt'))}
  ${block('STIX Two Text <span class="lic">OFL-1.1</span>', here('OFL-STIXTwo.txt'))}
  ${block('Desq TeX (the TeX fonts of MathJax) <span class="lic">OFL-1.1</span>', here('OFL-MathJaxTeX.txt'))}

  <h2>Loaded from elsewhere</h2>
  <p>The lobby pages load <a href="https://katex.org">KaTeX</a> (MIT, © Khan Academy and other contributors) from cdnjs.cloudflare.com, with its licence notice in the files served there. Formula images are drawn on our server with <a href="https://www.mathjax.org">MathJax</a> (Apache License 2.0, © The MathJax Consortium).</p>

  <h2>Mozilla Public License 2.0</h2>
  ${block('Full text <span class="lic">MPL-2.0</span>', here('MPL-2.0.txt'))}
</article>`

// the page around it: the head and header of about.html, so both look and behave the same
const about = fs.readFileSync(path.join(ROOT, 'public', 'about.html'), 'utf8')
const html = about
  .replace(/<title>[^<]*<\/title>/, '<title>Desq · Licences</title>')
  .replace(/<meta name="description"[^>]*>/, '<meta name="description" content="Licences of the third-party code and fonts used by Desq." />')
  .replace(/<!-- the app's "How it works"[^\n]*\n/, '<!-- written by extras/licenses.mjs: edit that, then run node extras/licenses.mjs -->\n')
  .replace(/<article class="doc">[\s\S]*<\/article>/, () => article)
fs.writeFileSync(path.join(ROOT, 'public', 'licenses.html'), html)
console.log('wrote public/licenses.html')
