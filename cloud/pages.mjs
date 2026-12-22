// What the build (cloud/build-assets.js) does to the pages before they are deployed. Kept apart so it can be tested.
import { createHash } from 'node:crypto'

// A short name for this build: it changes when any of the given file contents does.
export function buildId(contents) {
  const h = createHash('sha256')
  for (const c of contents) h.update(c).update('\0')
  return h.digest('hex').slice(0, 12)
}

// The page's own scripts and styles under /v/<id>/ (the Worker serves /v/<id>/x as x and lets the browser keep it
// for good). Relative addresses only; "../" in front (lobby pages) stays in front.
export function versionAssets(html, id) {
  return html.replace(/(<(?:script|link)\b[^>]*?\b(?:src|href)=")((?:\.\.\/)*)([^":?#]+\.(?:js|css))(")/g, (all, head, up, file, tail) => (file.startsWith('/') ? all : `${head}${up}v/${id}/${file}${tail}`))
}

// The modules a script imports by name ("from './x.js'"), for <link rel="modulepreload">: the browser then fetches
// them together with the script instead of finding them one after another.
export function staticImports(source) {
  return [...new Set([...source.matchAll(/^\s*(?:import|export)\b[^'"\n]*?\bfrom\s+['"]\.\/([\w.-]+\.js)['"]/gm)].map((m) => m[1]))]
}
export function preloadModules(html, files, id) {
  const links = files.map((f) => `  <link rel="modulepreload" href="v/${id}/${f}" />`).join('\n')
  return links ? html.replace('</head>', links + '\n</head>') : html
}

// Which scripts a page may run: its own files, exactly the inline scripts it ships (by their SHA-256), Google's
// sign-in and file window, KaTeX for the lobby pages, Cloudflare's visit counter and its Turnstile check (cloud/human.mjs). Anything else, such as a script slipped into a
// task or an inline handler, does not run. Written into the page as a <meta> right after the charset; the Worker's
// header (frame-ancestors, base-uri, object-src) stays as it is.
export const SCRIPT_HOSTS = ['https://accounts.google.com/gsi/client', 'https://apis.google.com/', 'https://cdnjs.cloudflare.com/ajax/libs/KaTeX/', 'https://static.cloudflareinsights.com', 'https://challenges.cloudflare.com/turnstile/v0/']
export function inlineScriptHashes(html) {
  return [...html.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`)
}
export function scriptPolicy(html) {
  return ["script-src 'self'", ...new Set(inlineScriptHashes(html)), ...SCRIPT_HOSTS].join(' ')
}
// Where a page may send and fetch data, and what it may show in a frame: Desq itself, Google (sign-in, Drive and its
// file window) and Cloudflare (the person check, the visit counter). A script that got in all the same could not hand
// a notebook to anyone else. A new service the pages call goes here.
const GOOGLE = 'https://*.google.com https://*.googleapis.com https://*.gstatic.com'
export const DATA_POLICY = `connect-src 'self' data: blob: ${GOOGLE} https://challenges.cloudflare.com https://cloudflareinsights.com https://static.cloudflareinsights.com; frame-src 'self' blob: ${GOOGLE} https://challenges.cloudflare.com`
export function withScriptPolicy(html) {
  const meta = `<meta http-equiv="Content-Security-Policy" content="${scriptPolicy(html)}; ${DATA_POLICY}" />`
  if (!/<meta charset="utf-8" ?\/?>/.test(html)) throw new Error('no <meta charset> to put the script policy after')
  return html.replace(/(<meta charset="utf-8" ?\/?>)/, `$1\n  ${meta}`)
}
