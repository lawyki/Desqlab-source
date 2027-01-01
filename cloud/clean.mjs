// The clean version of the pages, scripts and styles that browsers get: the build (cloud/build-assets.js) takes the
// comments and spare white space out of its copy; the source keeps them. Names are not shortened, so an error still says
// where it comes from. A licence notice (/*! … */ or @license) stays.
import { transformSync } from 'esbuild'
import { quickStyle } from './quickstyle.mjs'

const clean = (text, loader) => transformSync(text, { loader, minifyWhitespace: true, legalComments: 'inline', charset: 'utf8', target: 'esnext', logLevel: 'silent' }).code

// a style sheet also gets its selectors in the form a browser sorts best (cloud/quickstyle.mjs)
export const cleanStyle = (css) => quickStyle(clean(css, 'css'))

// The shaders of the fractals (public/gpu.js) are text to esbuild, so it leaves their comments, which all begin "// "
// after white space or a line's start. One with ${…} in it could be code: that stops the build.
export function cleanScript(js) {
  const code = clean(js, 'js')
  if (!code.includes('#version 300 es')) return code
  const out = code.replace(/(?<=\s)\/\/ [^\n`]*/g, (comment) => {
    if (comment.includes('${')) throw new Error(`a value inside a shader's comment: ${comment}`)
    return ''
  })
  return clean(out.replace(/[ \t]*\n\s*\n/g, '\n').replace(/[ \t]+\n/g, '\n'), 'js')
}

// A page: its own comments, and those in the scripts and styles written into it. Before the script policy is made
// (cloud/pages.mjs), which lists the scripts exactly as they are sent.
export function cleanPage(html) {
  return html.replace(/(<(script|style)\b([^>]*)>)([\s\S]*?)(<\/\2>)|^[ \t]*<!--[\s\S]*?-->[ \t]*\n|<!--[\s\S]*?-->/gm, (all, open, tag, attrs, body, close) => {
    if (!tag) return ''
    if (!body.trim() || (tag === 'script' && /\btype="(?!module|text\/javascript)/.test(attrs))) return all
    return open + (tag === 'style' ? cleanStyle(body) : cleanScript(body)).trim() + close
  })
}
