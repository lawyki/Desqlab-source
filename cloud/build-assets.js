// Builds .cloud-assets/, everything the Worker serves as files (wrangler.jsonc "assets").
const fs = require('fs')
const path = require('path')
const ROOT = path.join(__dirname, '..')
const OUT = path.join(ROOT, '.cloud-assets')

fs.rmSync(OUT, { recursive: true, force: true })
// public/package.json only tells Node (npm test) that the browser code is ES modules
fs.cpSync(path.join(ROOT, 'public'), OUT, { recursive: true, filter: (src) => src !== path.join(ROOT, 'public', 'package.json') })
fs.mkdirSync(path.join(OUT, 'vendor'), { recursive: true })
// the editor bundle with its licence notice in front (server/vendor-notice.js)
fs.writeFileSync(path.join(OUT, 'vendor', 'rich-text-editor-bundle.js'), require('../server/vendor-notice.js').editorBundle())
fs.cpSync(path.dirname(require.resolve('@digabi/mathquill/build/mathquill.css')), path.join(OUT, 'mathquill'), {
  recursive: true,
})
// the formula sheet (B6): every formula rendered once here, with the editor's own MathJax setup, so the panel opens
// at once instead of asking the container for each image; if this fails the panel falls back to /math.svg
;(async () => {
  // the pages: scripts and styles under names that change with each build (kept by the browser for good), the app's
  // modules fetched together, and a script policy that lists exactly the inline scripts each page ships
  const pages = await import('./pages.mjs')
  const { cleanScript, cleanStyle, cleanPage } = await import('./clean.mjs')
  const files = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : [path.join(dir, e.name)]))
  // Desq's own scripts and styles go out without their comments (cloud/clean.mjs). Other people's stay as they came,
  // with their notices; only Desq's addition to the editor bundle is cleaned
  const bundle = path.join(OUT, 'vendor', 'rich-text-editor-bundle.js')
  const addition = String(require('../server/editor-underbrace.js').braces)
  fs.writeFileSync(bundle, fs.readFileSync(bundle, 'utf8').replace(addition, () => cleanScript(`(${addition})`).trim().replace(/;$/, '')))
  for (const name of fs.readdirSync(OUT).filter((f) => /\.(js|css)$/.test(f))) {
    const file = path.join(OUT, name)
    fs.writeFileSync(file, (name.endsWith('.js') ? cleanScript : cleanStyle)(fs.readFileSync(file, 'utf8')))
  }
  const app = pages.joinStyles(fs.readFileSync(path.join(OUT, 'index.html'), 'utf8'), 'all.css', (href) => fs.readFileSync(path.join(OUT, href), 'utf8'))
  fs.writeFileSync(path.join(OUT, 'index.html'), app.html)
  fs.writeFileSync(path.join(OUT, 'all.css'), app.css)
  const id = pages.buildId(files(OUT).filter((f) => /\.(js|css|woff2?)$/.test(f)).sort().map((f) => fs.readFileSync(f)))
  for (const name of fs.readdirSync(OUT).filter((f) => f.endsWith('.html'))) {
    const file = path.join(OUT, name)
    let html = pages.versionAssets(cleanPage(fs.readFileSync(file, 'utf8')), id)
    if (name === 'index.html') html = pages.preloadModules(html, pages.staticImports(fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8')), id)
    // moved.html is filled in by the Worker when it is served (the new address), so its script is not known here
    if (name !== 'moved.html') html = pages.withScriptPolicy(html)
    fs.writeFileSync(file, html)
  }
  // the Worker lets a browser keep a file under this name only when it is of the same build (cloud/worker.js)
  fs.writeFileSync(path.join(OUT, 'build-id.txt'), id)
  console.log('pages: build', id)
  // what the Worker's caches of derived data are made with (codeOf in cloud/worker.js): they are made again only when
  // one of these files changes
  const { deriveId } = await import('./derived.mjs')
  const source = (name) => fs.readFileSync(path.join(OUT, name), 'utf8')
  fs.writeFileSync(path.join(OUT, 'derive-ids.json'), JSON.stringify({ progress: await deriveId('progress.js', source), search: await deriveId('search.js', source) }))
  // lobbies (lobbies/, written by the content chat): checked and built into lobby-data/ on every deploy, so a content
  // push needs no rebuild. A content problem stops the deploy (npm test names the file and the problem).
  const { writeLobbyData } = await import('../extras/lobbies.mjs')
  const lobbies = writeLobbyData(path.join(OUT, 'lobby-data'))
  console.log('lobbies:', lobbies.map((l) => l.id).join(', ') || 'none')
  try {
    const { allTex } = await import('../public/formulas.js')
    const { latexToSvg } = require('../server/mathsvg.js')
    const svgs = {}
    for (const tex of allTex()) svgs[tex] = await new Promise((resolve) => latexToSvg(tex, resolve))
    fs.writeFileSync(path.join(OUT, 'formula-sheet.json'), JSON.stringify(svgs))
    console.log('formula sheet:', Object.keys(svgs).length, 'formulas')
  } catch (e) {
    console.warn('formula sheet not rendered:', e.message)
  }
  // the lobbies' formulas (cloud/lobbyformulas.mjs), drawn just as the container would draw them (server/index.js,
  // /math.svg); one that is missing here still comes from the container
  try {
    const { FOLDER, formulasIn, formulaFile } = await import('./lobbyformulas.mjs')
    const { latexToSvg, isErrorSvg, spaced } = require('../server/mathsvg.js')
    fs.mkdirSync(path.join(OUT, FOLDER), { recursive: true })
    let drawn = 0
    for (const tex of formulasIn(lobbies)) {
      const { svg, stopped } = await new Promise((resolve) => latexToSvg(spaced(tex), (svg, { stopped }) => resolve({ svg, stopped })))
      if (stopped || isErrorSvg(svg)) continue
      fs.writeFileSync(path.join(OUT, await formulaFile(tex)), svg)
      drawn++
    }
    console.log('lobby formulas:', drawn)
  } catch (e) {
    console.warn('lobby formulas not rendered:', e.message)
  }
  console.log('cloud assets ready in', path.relative(ROOT, OUT))
  process.exit(0)
})()
