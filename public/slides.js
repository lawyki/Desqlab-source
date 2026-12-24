// Slides from LaTeX (Assembly): a teacher pastes the Beamer deck that Copilot, ChatGPT or Claude wrote, and gets
// slides. This module is the part every side shares (page, Worker, local server, container, tests): finding the LaTeX
// in what was pasted, splitting it into slides, mending a missing brace or \end, and building the document that
// pdflatex compiles, in one of three looks.
//
// The pasted LaTeX is the truth and is stored as it came (task.deck.tex). Everything else is made from it each time:
// a mended slide is mended again on every read, so an edit of that slide is all it takes to make the mend go away.
//
// The preamble is never compiled as pasted: Desq writes its own and copies over only the commands it knows
// (KEEP_HEAD, OWN_HEAD) and the packages the container has (PACKAGES). What is left out is named (notes).
//
// Plain JavaScript with no DOM.
import { FORBIDDEN } from './typeset.js'

export const LOOKS = ['paper', 'night', 'own']
export const MAX_DECK = 200000 // characters of LaTeX one deck may have
export const MAX_SLIDES = 120

// ---------------------------------------------------------------- reading LaTeX
const blank = (s) => s.replace(/[^\n]/g, ' ')
// The same text, same length, with comments and verbatim listings blanked: what a search for commands may look at
export function masked(tex) {
  return blankListings(String(tex))
    .replace(/\\(?:verb\*?|lstinline(?:\[[^\]\n]*\])?)([^A-Za-z\s*{])([^\n]*?)\1/g, blank)
    .replace(/(\\(?:\\|%))|%[^\n]*/g, (m, kept) => kept || blank(m))
}
// what stands between \begin{verbatim} and its \end. One that never ends is looked for once, not once for each \begin.
function blankListings(s) {
  const RE = /\\begin\{(verbatim\*?|lstlisting|minted|semiverbatim|comment)\}/g
  const endless = new Set()
  let out = ''
  let done = 0
  for (let x; (x = RE.exec(s)); ) {
    if (endless.has(x[1])) continue
    const from = x.index + x[0].length
    const to = s.indexOf(`\\end{${x[1]}}`, from)
    if (to < 0) {
      endless.add(x[1])
      continue
    }
    out += s.slice(done, from) + blank(s.slice(from, to))
    done = RE.lastIndex = to
  }
  return out + s.slice(done)
}
const PAIR = { '{': '}', '[': ']', '<': '>' }
// the end of the group that opens at i ({…}, […] or <…>, braces inside it balanced), or -1
function groupEnd(s, i) {
  const open = s[i]
  const close = PAIR[open]
  let depth = 0
  for (let j = i; j < s.length; j++) {
    if (s[j] === '\\') j++
    else if (open === '{' ? s[j] === '{' : s[j] === '{' && j > i) depth++
    else if (open !== '{' && s[j] === close && !depth) return j + 1
    else if (s[j] === '}' && --depth <= 0 && open === '{') return j + 1
    else if (depth < 0) return -1
  }
  return -1
}
// the arguments right after i: [{ open, start, end }]; a blank line ends them
function argsAt(s, i, kinds = '{[<') {
  const out = []
  for (;;) {
    const gap = s.slice(i).match(/^[ \t]*(?:\n[ \t]*(?!\n))?/)[0].length
    const at = i + gap
    if (!s[at] || !kinds.includes(s[at])) return out
    const end = groupEnd(s, at)
    if (end < 0) return out
    out.push({ open: s[at], start: at, end })
    i = end
  }
}
// the first {…} after \name, without its braces; null when it is not there
function argOf(tex, name) {
  const m = masked(tex)
  const at = m.match(new RegExp(`\\\\${name}(?![A-Za-z])\\*?`))
  if (!at) return null
  const a = argsAt(m, at.index + at[0].length).find((x) => x.open === '{')
  return a ? tex.slice(a.start + 1, a.end - 1) : null
}
const ACCENTS = { '"a': 'ä', '"o': 'ö', '"u': 'ü', '"A': 'Ä', '"O': 'Ö', '"U': 'Ü', "'e": 'é', 'ra': 'å', 'rA': 'Å' }
// LaTeX as a person reads it in a list: "The \textbf{slope} of $f$" -> "The slope of f"
export function plain(tex) {
  return String(tex ?? '')
    .replace(/\\(["'r])\s*\{?([A-Za-z])\}?/g, (m, a, c) => ACCENTS[a + c] || m)
    .replace(/\\\\(?:\[[^\]]*\])?/g, ' ')
    .replace(/\\([%&_#$])/g, '$1')
    .replace(/\\to(?![A-Za-z])/g, '→')
    .replace(/\\[A-Za-z]+\*?(?:<[^>]*>)?/g, ' ')
    .replace(/\\./g, ' ')
    .replace(/(^|[^\\])\$/g, '$1')
    .replace(/[{}]/g, '')
    .replace(/~/g, ' ')
    .replace(/---?/g, '–')
    .replace(/\s+/g, ' ')
    .trim()
}

// ---------------------------------------------------------------- what was pasted
// the spaces at the end of a line (a pattern for them takes minutes on one long run of spaces)
const cutLine = (l) => {
  let n = l.length
  while (n && (l[n - 1] === ' ' || l[n - 1] === '\t')) n--
  return l.slice(0, n)
}
const tidyTex = (s) =>
  String(s ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u200b\u200c\u200d\ufeff\u2060-\u2064]/g, '')
    .replace(/[\u00a0\u202f]/g, ' ')
    .split('\n')
    .map(cutLine)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
const FRAME = /\\begin\s*\{frame\}|\\frame(?![A-Za-z])|\\maketitle(?![A-Za-z])/
// The LaTeX in a chat's reply: without the words around it and without the ``` fences. Slides that came in several
// blocks are put together.
export function fromPaste(text) {
  let s = tidyTex(text)
  const fences = [...s.matchAll(/^[ \t]*(`{3,}|~{3,})[^\n]*\n([\s\S]*?)(?:^[ \t]*\1[ \t]*$|$(?![\s\S]))/gm)].map((m) => m[2]).filter((b) => /\\[A-Za-z]{3,}/.test(b))
  if (fences.length) {
    const whole = fences.find((b) => /\\documentclass/.test(b) && /\\end\s*\{document\}/.test(b))
    s = whole || fences.join('\n')
  }
  const from = s.search(/\\documentclass(?![A-Za-z])/)
  if (from > 0) s = s.slice(from)
  else if (from < 0) {
    const first = s.search(/^[ \t]*(?:%|\\(?:usepackage|usetheme|usecolortheme|title|author|section|begin|frame|newcommand|definecolor|maketitle))/m)
    if (first > 0) s = s.slice(first)
  }
  const m = masked(s)
  const end = m.search(/\\end\s*\{document\}/)
  if (end >= 0) s = s.slice(0, end) + '\\end{document}'
  else {
    // no \end{document}: the chat's last words come after the last slide
    const last = [...m.matchAll(/\\end\s*\{frame\}/g)].at(-1)
    if (last && !/\\[A-Za-z]/.test(m.slice(last.index + last[0].length))) s = s.slice(0, last.index + last[0].length)
  }
  return tidyTex(s)
}

// The deck as its parts: { head, slides: [{ start, end, raw, lead }], tail }. start and end are places in tex, so one
// slide can be replaced; lead is what stands between the slide before it and this one.
export function splitDeck(tex) {
  const s = String(tex ?? '')
  const m = masked(s)
  const b = m.match(/\\begin\s*\{document\}/)
  const firstFrame = m.search(FRAME)
  const bodyFrom = b ? b.index + b[0].length : firstFrame < 0 ? s.length : firstFrame
  const e = m.slice(bodyFrom).search(/\\end\s*\{document\}/)
  const bodyTo = e < 0 ? s.length : bodyFrom + e
  const starts = [...m.slice(bodyFrom, bodyTo).matchAll(new RegExp(FRAME, 'g'))].map((x) => ({ at: bodyFrom + x.index, len: x[0].length, kind: x[0].startsWith('\\begin') ? 'env' : x[0] === '\\frame' ? 'cmd' : 'title' }))
  const slides = []
  let done = bodyFrom
  for (let i = 0; i < starts.length && slides.length < MAX_SLIDES; i++) {
    const f = starts[i]
    if (f.at < done) continue // inside the slide before it
    const next = starts.slice(i + 1).find((x) => x.kind !== 'title')?.at ?? bodyTo
    let end = null
    if (f.kind === 'env') {
      const close = m.slice(f.at, bodyTo).match(/\\end\s*\{frame\}/)
      const at = close ? f.at + close.index : Infinity
      if (at < next) end = at + close[0].length
      else {
        // its \end{frame} is missing: it goes on to the next slide or section
        const sec = m.slice(f.at, next).search(/\n[ \t]*\\(?:sub)?section(?![A-Za-z])/)
        end = sec >= 0 ? f.at + sec : next
        end = f.at + s.slice(f.at, end).trimEnd().length
        // comments between two slides belong to neither
        for (let nl; (nl = s.lastIndexOf('\n', end - 1)) > f.at && s.slice(nl, end).trimStart().startsWith('%'); ) {
          end = nl
          while (end > f.at && /\s/.test(s[end - 1])) end--
        }
      }
    } else if (f.kind === 'cmd') {
      const args = argsAt(m, f.at + f.len)
      const body = args.find((a) => a.open === '{')
      if (!body) continue
      end = body.end
    } else end = f.at + f.len
    slides.push({ start: f.at, end, raw: s.slice(f.at, end), lead: s.slice(done, f.at) })
    done = end
  }
  return { head: s.slice(0, bodyFrom), slides, tail: s.slice(done) }
}
export const countSlides = (tex) => splitDeck(tex).slides.length

// one slide's LaTeX written anew
export function replaceSlide(tex, i, raw) {
  const sl = splitDeck(tex).slides[i]
  return sl ? tex.slice(0, sl.start) + raw + tex.slice(sl.end) : tex
}

// where a slide's options and title stand: { head: the end of \begin{frame}<…>[…], opt, title }
function frameHead(raw) {
  const m = masked(raw)
  const b = m.match(/^\\begin\s*\{frame\}/)
  if (!b) return null
  const args = argsAt(m, b[0].length)
  const n = args.findIndex((a) => a.open === '{')
  const before = n < 0 ? args : args.slice(0, n)
  return { begin: b[0].length, opt: before.find((a) => a.open === '[' && !/^\[</.test(m.slice(a.start))) || null, over: before.find((a) => a.open === '<') || null, title: n >= 0 && /^[ \t]*$/.test(m.slice(args[n - 1]?.end ?? b[0].length, args[n].start)) ? args[n] : null }
}
const isTitlePage = (raw) => /\\(?:titlepage|maketitle)(?![A-Za-z])/.test(masked(raw))
export function titleOf(raw, deckTitle = '') {
  const h = frameHead(raw)
  const t = argOf(raw, 'frametitle') ?? (h?.title ? raw.slice(h.title.start + 1, h.title.end - 1) : null)
  return (t && plain(t)) || (isTitlePage(raw) && deckTitle) || ''
}

// What a pasted text is: { tex, title, slides: how many }. slides 0: there is nothing to make slides of.
export function readPaste(text) {
  const tex = fromPaste(text).slice(0, MAX_DECK + 1)
  const { head, slides } = splitDeck(tex)
  return { tex, slides: slides.length, title: plain(argOf(tex, 'title') || '') || (slides[0] ? titleOf(slides[0].raw) : ''), long: tex.length > MAX_DECK, latex: /\\documentclass|\\begin\s*\{document\}/.test(head) }
}
// The deck a task keeps: { tex, look }. null when there is nothing in it.
export function cleanDeck(deck) {
  if (!deck || typeof deck !== 'object' || typeof deck.tex !== 'string') return null
  const tex = tidyTex(deck.tex).slice(0, MAX_DECK)
  return tex ? { tex, look: LOOKS.includes(deck.look) ? deck.look : 'paper' } : null
}
// the deck as the page shows it: the title, and each slide's title and LaTeX (mended)
export function deckOf(tex) {
  const { slides } = splitDeck(tex)
  const title = plain(argOf(tex, 'title') || '')
  return { title, slides: slides.map((f) => ({ title: titleOf(f.raw, title), raw: f.raw, ...mendSlide(f.raw) })) }
}

// ---------------------------------------------------------------- mending
// What an AI's LaTeX most often lacks: one } or one \end{…}, a $ that is never closed, a bare & in a sentence. Each is
// put where it was meant to be, as far as that can be told, and named in fixes: [{ what, how, line, at, len }]
//   how: 'added' | 'removed' | 'escaped';  line, at, len: where it stands in the mended text
const TEXT_ENVS = new Set(['frame', 'itemize', 'enumerate', 'description', 'block', 'exampleblock', 'alertblock', 'columns', 'column', 'center', 'minipage', 'flushleft', 'flushright', 'theorem', 'definition', 'example', 'lemma', 'corollary', 'proof', 'quote'])
const DISPLAY_ENVS = /^(?:equation|align|gather|multline|eqnarray|math|displaymath|alignat|flalign)\*?$/
const TEXT_CMD = /\\(?:text|textbf|textit|textrm|textnormal|mbox|intertext|shortintertext|fbox|parbox|makebox|hbox|vbox|node|footnote)\s*(?:\[[^\]]*\]\s*)*(?:\{[^{}]*\}\s*)?$/
const OPENS_TEXT = /\\(?:textbf|textit|emph|alert|frametitle|framesubtitle|begin\{frame\}(?:\[[^\]]*\])?|begin\{(?:block|exampleblock|alertblock)\})\s*$/
export function mendSlide(raw) {
  const src = String(raw)
  const fixes = []
  if (/^\\maketitle/.test(src)) return { tex: src, fixes }
  const m = masked(src)
  const edits = [] // { at, del, ins, what, how }
  const edit = (at, del, ins, what, how) => edits.push({ at, del, ins, what, how })
  const add = (at, ins) => edit(at, 0, ins, ins.trim(), 'added')
  const stack = [] // { t: 'brace' | 'env' | 'math', at, name, text }
  const top = () => stack.at(-1)
  const mathAt = () => {
    for (let i = stack.length - 1; i >= 0; i--) {
      if (stack[i].t === 'math') return i
      if (stack[i].t === 'env' && DISPLAY_ENVS.test(stack[i].name)) return i
      if (stack[i].t === 'brace' && stack[i].text) return -1
    }
    return -1
  }
  // the end of the line that i stands on (its spaces left out)
  const lineEnd = (i) => {
    const n = m.indexOf('\n', i)
    const to = n < 0 ? m.length : n
    return i + m.slice(i, to).trimEnd().length
  }
  const before = (i) => m.slice(0, i).trimEnd().length
  // what is still open above stack place k is closed: `at` is where the thing that needs it closed stands
  const closeTo = (k, at) => {
    while (stack.length > k) {
      const o = stack.pop()
      if (o.t === 'env') {
        const indent = m.slice(m.lastIndexOf('\n', o.at) + 1, o.at).match(/^[ \t]*/)[0]
        const p = before(at)
        add(p, `\n${indent}\\end{${o.name}}`)
      } else {
        const close = o.t === 'brace' ? '}' : o.close
        // on the line it was opened on, unless something that needs it comes before that line ends
        let p = Math.min(lineEnd(o.at), before(at))
        if (o.t === 'math' && o.close === '$') p = before(p) - (m.slice(0, p).match(/[.,;:?!]$/) ? 1 : 0)
        add(Math.max(p, o.at + 1), close)
      }
    }
  }
  const TOKEN = /\\(begin|end)\s*\{([A-Za-z]+\*?)\}|\\(begin|end)\s*\{([A-Za-z]+\*?)(?=[ \t]*(?:\n|$|\\))|\\([\[\]()])|\\[A-Za-z]+\*?|\\[\s\S]|\$\$|[{}$&#_]|\n[ \t]*\n/g
  for (let x; (x = TOKEN.exec(m)); ) {
    const at = x.index
    const tok = x[0]
    const kind = x[1] || x[3]
    const name = x[2] || x[4]
    if (x[3]) add(at + tok.length, '}')
    if (kind === 'begin') {
      if (top()?.t === 'math') closeTo(stack.length - 1, at)
      stack.push({ t: 'env', name, at })
      continue
    }
    if (kind === 'end') {
      let k = stack.length - 1
      while (k >= 0 && !(stack[k].t === 'env' && stack[k].name === name)) k--
      if (k < 0) {
        // nothing of that name is open. A wrong name for what is open (\begin{align} … \end{align*}) is put right.
        const o = top()
        if (o?.t === 'env' && o.name.replace('*', '') === name.replace('*', '')) {
          const fixed = `\\end{${o.name}}`
          edit(at, tok.length, fixed, fixed, 'added')
          stack.pop()
        } else edit(at, tok.length, '', tok, 'removed')
        continue
      }
      closeTo(k + 1, at)
      stack.pop()
      continue
    }
    if (x[5] === '[' || x[5] === '(') {
      stack.push({ t: 'math', close: x[5] === '[' ? '\\]' : '\\)', at: at + 1 })
      continue
    }
    if (x[5] || tok === '$' || tok === '$$') {
      const close = x[5] ? `\\${x[5]}` : tok
      const k = mathAt()
      const open = k >= 0 ? stack[k] : null
      if (open?.t === 'math' && open.close === close) {
        closeTo(k + 1, at)
        stack.pop()
      } else if (open && !x[5] && open.t === 'env') {
        // a $ inside a displayed formula is one too many
        edit(at, tok.length, '', tok, 'removed')
      } else if (!open && !x[5]) stack.push({ t: 'math', close, at: at + tok.length - 1 })
      else if (!open) edit(at, tok.length, '', tok, 'removed')
      continue
    }
    if (tok === '{') {
      stack.push({ t: 'brace', at, text: mathAt() >= 0 && TEXT_CMD.test(m.slice(Math.max(0, at - 80), at)), words: OPENS_TEXT.test(m.slice(Math.max(0, at - 60), at)) })
      continue
    }
    if (tok === '}') {
      const o = top()
      if (o?.t === 'brace') stack.pop()
      else if (o?.t === 'math' && o.close === '$' && stack.at(-2)?.t === 'brace') {
        closeTo(stack.length - 1, at)
        stack.pop()
      } else edit(at, 1, '', '}', 'removed')
      continue
    }
    if (/^\n/.test(tok) || tok === '\\item') {
      // a formula never goes over an empty line or into the next item; nor does a title or a bold word
      while (stack.length && ((top().t === 'math') || (top().t === 'brace' && (top().words || top().text)))) closeTo(stack.length - 1, at)
      continue
    }
    if ((tok === '&' || tok === '#' || tok === '_') && mathAt() < 0) {
      // in a sentence these need a \ (elsewhere, in a table or a drawing, they mean something)
      const plainText = stack.every((o) => (o.t === 'env' ? TEXT_ENVS.has(o.name) : o.t === 'brace' && o.words))
      if (plainText && stack.length) edit(at, 0, '\\', tok, 'escaped')
    }
  }
  closeTo(0, m.length)
  if (!edits.length) return { tex: src, fixes }
  edits.sort((a, b) => a.at - b.at)
  let out = ''
  let last = 0
  for (const e of edits) {
    out += src.slice(last, e.at)
    const startsAt = out.length + (e.ins.match(/^\s*/)[0].length || 0)
    out += e.ins
    last = Math.max(last, e.at + e.del)
    fixes.push({ what: e.what, how: e.how, line: out.slice(0, startsAt).split('\n').length - 1, at: startsAt, len: e.ins.trim().length })
  }
  return { tex: out + src.slice(last), fixes }
}

// ---------------------------------------------------------------- the preamble
// What the container has and Beamer goes along with. Others are left out and named, except those that Desq's own
// preamble stands in for (SILENT).
export const PACKAGES = new Set(['amsmath', 'amssymb', 'amsfonts', 'amsthm', 'mathtools', 'bm', 'mathrsfs', 'tikz', 'pgfplots', 'pgf', 'pgffor', 'graphicx', 'xcolor', 'color', 'babel', 'booktabs', 'array', 'tabularx', 'longtable', 'multirow', 'makecell', 'colortbl', 'multicol', 'cancel', 'siunitx', 'physics', 'tcolorbox', 'listings', 'ragged2e', 'caption', 'subcaption', 'circuitikz', 'tikz-cd', 'tkz-euclide', 'gensymb', 'pifont', 'textcomp', 'eurosym', 'mhchem', 'chemfig', 'verbatim', 'fancyvrb', 'csquotes', 'calc', 'ifthen', 'etoolbox', 'xspace', 'nicefrac', 'units', 'setspace', 'adjustbox', 'algorithm', 'algpseudocode', 'algorithmic', 'pgfplotstable', 'nicematrix', 'relsize', 'wasysym', 'latexsym', 'appendixnumberbeamer', 'helvet', 'mathptmx', 'mathpazo', 'times', 'palatino'])
const FONTS = new Set(['helvet', 'mathptmx', 'mathpazo', 'times', 'palatino'])
const SILENT = new Set(['inputenc', 'fontenc', 'lmodern', 'inter', 'fontspec', 'unicode-math', 'microtype', 'geometry', 'hyperref', 'url', 'enumitem', 'graphics', 'epstopdf', 'fancyhdr', 'parskip', 'beamerthememetropolis', 'opensans', 'roboto', 'lato', 'sourcesanspro', 'cmbright', 'amsbsy', 'amstext', 'hologo', 'translator', 'bookmark'])
export const THEMES = new Set(['default', 'AnnArbor', 'Antibes', 'Bergen', 'Berkeley', 'Berlin', 'Boadilla', 'boxes', 'CambridgeUS', 'Copenhagen', 'Darmstadt', 'Dresden', 'EastLansing', 'Frankfurt', 'Goettingen', 'Hannover', 'Ilmenau', 'JuanLesPins', 'Luebeck', 'Madrid', 'Malmoe', 'Marburg', 'Montpellier', 'PaloAlto', 'Pittsburgh', 'Rochester', 'Singapore', 'Szeged', 'Warsaw', 'metropolis'])
const COLOR_THEMES = new Set(['default', 'albatross', 'beaver', 'beetle', 'crane', 'dolphin', 'dove', 'fly', 'lily', 'monarca', 'orchid', 'rose', 'seagull', 'seahorse', 'sidebartab', 'spruce', 'structure', 'whale', 'wolverine'])
const FONT_THEMES = new Set(['default', 'professionalfonts', 'serif', 'structurebold', 'structureitalicserif', 'structuresmallcapsserif'])
const INNER_THEMES = new Set(['default', 'circles', 'inmargin', 'rectangles', 'rounded'])
const OUTER_THEMES = new Set(['default', 'infolines', 'miniframes', 'shadow', 'sidebar', 'smoothbars', 'smoothtree', 'split', 'tree'])
const THEME_CMDS = { usetheme: THEMES, usecolortheme: COLOR_THEMES, usefonttheme: FONT_THEMES, useinnertheme: INNER_THEMES, useoutertheme: OUTER_THEMES }
// themes that draw nothing from the sections: one run of pdflatex is enough
const PLAIN_THEMES = new Set(['default', 'AnnArbor', 'Bergen', 'Boadilla', 'boxes', 'CambridgeUS', 'EastLansing', 'Madrid', 'Pittsburgh', 'Rochester', 'metropolis'])

const DEFINES = new Set(['newcommand', 'renewcommand', 'providecommand', 'DeclareRobustCommand', 'def', 'gdef', 'let'])
const KEEP_HEAD = new Set([...DEFINES, 'DeclareMathOperator', 'DeclarePairedDelimiter', 'newenvironment', 'renewenvironment', 'newtheorem', 'theoremstyle', 'definecolor', 'colorlet', 'usetikzlibrary', 'usepgfplotslibrary', 'pgfplotsset', 'tikzset', 'ctikzset', 'sisetup', 'lstset', 'lstdefinestyle', 'lstdefinelanguage', 'tcbset', 'tcbuselibrary', 'newtcolorbox', 'newtcbox', 'newtcbtheorem', 'newcolumntype', 'newlength', 'newcounter', 'newsavebox', 'setcounter', 'title', 'subtitle', 'author', 'institute', 'date', 'setbeamercovered', 'captionsetup'])
const OWN_HEAD = new Set(['usetheme', 'usecolortheme', 'usefonttheme', 'useinnertheme', 'useoutertheme', 'setbeamertemplate', 'setbeamercolor', 'setbeamerfont', 'setbeamersize', 'beamertemplatenavigationsymbolsempty', 'usebackgroundtemplate', 'metroset', 'setlength', 'addtolength', 'linespread', 'logo'])
// between two slides: what changes something without drawing anything
const KEEP_LEAD = new Set([...KEEP_HEAD, 'section', 'subsection', 'appendix', 'setlength'])
const BEAMER_THEOREMS = new Set(['theorem', 'corollary', 'definition', 'definitions', 'fact', 'example', 'examples', 'lemma', 'problem', 'solution', 'proof'])

// The commands of a preamble: [{ name, text, args }] (args without their brackets). Text between them is left out.
export function commandsOf(src) {
  const m = masked(src)
  const out = []
  const RE = /\\([A-Za-z]+)\*?/g
  for (let x; (x = RE.exec(m)); ) {
    const name = x[1]
    let i = x.index + x[0].length
    if (DEFINES.has(name) || name === 'setlength' || name === 'addtolength') {
      // \newcommand\foo[1]{…}, \def\foo#1{…}, \let\a\b, \setlength\parskip{…}
      const cs = m.slice(i).match(/^\s*(?:\\[A-Za-z]+\s*)(?:=?\s*\\[A-Za-z]+|(?:#\d)+)?/)
      if (cs) i += cs[0].trimEnd().length
    }
    let args = argsAt(m, i)
    if (name === 'tikzstyle') {
      const eq = m.slice(args[0]?.end ?? i).match(/^\s*\+?=\s*/)
      if (eq) args = [args[0], ...argsAt(m, args[0].end + eq[0].length, '[')]
    }
    const end = args.length ? args.at(-1).end : i
    out.push({ name, text: src.slice(x.index, end), args: args.map((a) => ({ open: a.open, v: src.slice(a.start + 1, a.end - 1) })) })
    RE.lastIndex = end
  }
  return out
}
const forbidden = (s) => FORBIDDEN.map(([re, what]) => (re.test(s) ? what : null)).find(Boolean) || null

// what a slide uses, for packages that the paste forgot to load
const USES = [
  [/\\begin\{(?:semilog[xy]|loglog|polar)?axis\}|\\addplot/, 'pgfplots'],
  [/\\(?:top|mid|bottom|cmid)rule(?![A-Za-z])/, 'booktabs'],
  [/\\[bx]?cancel(?:to)?(?![A-Za-z])/, 'cancel'],
  [/\\multirow(?![A-Za-z])/, 'multirow'],
  [/\\(?:SI|si|num|qty|unit|ang)(?![A-Za-z])\s*[[{]/, 'siunitx'],
  [/\\mathscr(?![A-Za-z])/, 'mathrsfs'],
  [/\\begin\{tikzcd\}/, 'tikz-cd'],
  [/\\begin\{lstlisting\}|\\lstinline/, 'listings'],
  [/\\bm(?![A-Za-z])/, 'bm'],
  [/\\begin\{tcolorbox\}|\\tcbox(?![A-Za-z])/, 'tcolorbox'],
  [/\\begin\{multicols\}/, 'multicol'],
  [/\\ce\s*\{/, 'mhchem'],
  [/\\coloneqq|\\begin\{dcases\}|\\mathclap|\\prescript/, 'mathtools'],
  [/\\begin\{circuitikz\}/, 'circuitikz'],
  [/\\euro(?![A-Za-z])/, 'eurosym'],
  [/\\begin\{tabularx\}/, 'tabularx'],
  [/\\(?:row|cell|column)color(?![A-Za-z])/, 'colortbl'],
  [/\\ding\s*\{/, 'pifont'],
]
const TIKZ_LIBS = 'arrows.meta,calc,positioning,angles,quotes,patterns,shapes.geometric,decorations.pathreplacing'

function readHead(head, own, notes) {
  const packages = new Map()
  const lines = []
  let classOptions = []
  let theme = 'default'
  let hasDate = false
  for (const c of commandsOf(head)) {
    const braces = c.args.filter((a) => a.open === '{').map((a) => a.v.trim())
    const opt = c.args.find((a) => a.open === '[')?.v.trim() || ''
    if (c.name === 'documentclass') classOptions = opt.split(/,(?![^{]*\})/).map((o) => o.trim()).filter(Boolean)
    else if (c.name === 'usepackage' || c.name === 'RequirePackage') {
      for (const p of (braces[0] || '').split(',').map((v) => v.trim()).filter(Boolean)) {
        if (FONTS.has(p) && !own) continue
        if (PACKAGES.has(p)) packages.set(p, opt.replace(/[^\w\s=,.{}!-]/g, ''))
        else if (!SILENT.has(p) && /^[\w-]{1,40}$/.test(p)) notes.add(p)
      }
    } else if (c.name === 'date') {
      hasDate = true
      lines.push(c.text)
    } else if (KEEP_HEAD.has(c.name) || c.name === 'tikzstyle' || (own && OWN_HEAD.has(c.name))) {
      const themes = THEME_CMDS[c.name]
      if (themes && !(braces[0] || '').split(',').every((t) => themes.has(t.trim()))) {
        notes.add(plain(braces[0] || c.name))
        continue
      }
      if (c.name === 'usetheme') theme = braces[0]
      if (c.name === 'newtheorem' && BEAMER_THEOREMS.has(braces[0])) continue
      if (c.name === 'usetikzlibrary' && /external/.test(c.text)) continue
      if (forbidden(c.text)) {
        if (!themes && c.name !== 'logo') notes.add(`\\${c.name}`)
        continue
      }
      lines.push(c.text)
    }
  }
  return { packages, lines, classOptions, theme, hasDate }
}

// characters that chats write as they are, and pdflatex does not know
const UNICODE = {
  '\u2264': '\\le', '\u2265': '\\ge', '\u2260': '\\ne', '\u21D4': '\\Leftrightarrow', '\u21D2': '\\Rightarrow', '\u2192': '\\to', '\u2190': '\\leftarrow', '\u2194': '\\leftrightarrow', '\u2212': '-', '\u22C5': '\\cdot', '\u221E': '\\infty', '\u2248': '\\approx', '\u2208': '\\in', '\u2209': '\\notin', '\u211D': '\\mathbb{R}', '\u2115': '\\mathbb{N}', '\u2124': '\\mathbb{Z}', '\u211A': '\\mathbb{Q}', '\u2102': '\\mathbb{C}', '\u222B': '\\int', '\u2211': '\\sum', '\u221A': '\\surd', '\u2206': '\\Delta', '\u2202': '\\partial', '\u2207': '\\nabla', '\u2200': '\\forall', '\u2203': '\\exists', '\u2205': '\\emptyset', '\u222A': '\\cup', '\u2229': '\\cap', '\u2282': '\\subset', '\u2286': '\\subseteq', '\u2220': '\\angle', '\u22A5': '\\perp', '\u2225': '\\parallel', '\u2032': "'", '\u2713': '\\checkmark', '\u2714': '\\checkmark', '\u2705': '\\checkmark', '\u2717': '\\times', '\u2718': '\\times', '\u274C': '\\times', '\u25B6': '\\blacktriangleright',
  'α': '\\alpha', 'β': '\\beta', 'γ': '\\gamma', 'δ': '\\delta', 'ε': '\\varepsilon', 'θ': '\\theta', 'λ': '\\lambda', 'μ': '\\mu', 'π': '\\pi', 'ρ': '\\rho', 'σ': '\\sigma', 'τ': '\\tau', 'φ': '\\varphi', 'ω': '\\omega', 'Δ': '\\Delta', 'Σ': '\\Sigma', 'Ω': '\\Omega', 'Φ': '\\Phi',
  '\u2070': '^0', '\u2074': '^4', '\u2075': '^5', '\u2076': '^6', '\u2077': '^7', '\u2078': '^8', '\u2079': '^9', '\u207B': '^-', '\u207F': '^n', '\u2080': '_0', '\u2081': '_1', '\u2082': '_2', '\u2083': '_3', '\u2084': '_4', '\u2099': '_n',
}
const EMOJI = /[\u{1F000}-\u{1FAFF}\u{FE0F}\u{20E3}\u{2B50}\u{2B55}\u{26A0}\u{26A1}\u{2728}\u{270F}\u{270D}\u{2753}\u{2757}]/gu
const unicodeLines = (text) =>
  Object.entries(UNICODE)
    .filter(([c]) => text.includes(c))
    .map(([c, tex]) => `\\DeclareUnicodeCharacter{${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}}{\\ensuremath{${tex}}}`)

const PALETTE = {
  paper: { bg: 'FFFFFF', ink: '15161A', mut: '7A7C84', soft: 'FFF3C9', tbg: 'F5C02A', tink: '15161A', tdot: '6B5208', blue: '0A77EA', red: 'E0383E', green: '1F9D55' },
  night: { bg: '17181C', ink: 'F1F1EE', mut: '8E9098', soft: '2B2A22', tbg: '17181C', tink: 'F1F1EE', tdot: 'F6C844', blue: '4DB1FF', red: 'FF7A72', green: '4CC38A' },
}
// Desq's own look: Inter, a bold title, amber squares for bullets, soft yellow blocks, a title page with the dots and
// lines of Assembly. Everything is placed from the page's corner, so one run of pdflatex is enough.
function lookLines(look, titleLength) {
  const c = PALETTE[look]
  const size = titleLength > 70 ? '20}{25' : titleLength > 36 ? '25}{30' : '30}{35'
  const block = (kind, colour) => String.raw`\setbeamertemplate{block${kind} begin}{\par\vspace{2mm}\hspace*{-4mm}\begin{tikzpicture}\node[fill=dqsoft,rounded corners=2.5mm,inner sep=4mm,text width=\dimexpr\linewidth\relax]\bgroup\begin{minipage}{\linewidth}{\color{${colour}}\bfseries\insertblocktitle\par}\vspace{1.5mm}}
\setbeamertemplate{block${kind} end}{\end{minipage}\egroup;\end{tikzpicture}\par\vspace{3mm}}`
  return [
    ...Object.entries({ dqbg: c.bg, dqink: c.ink, dqmut: c.mut, dqamber: 'F5C02A', dqsoft: c.soft, dqtbg: c.tbg, dqtink: c.tink, dqtdot: c.tdot, blue: c.blue, red: c.red, green: c.green }).map(([n, v]) => `\\definecolor{${n}}{HTML}{${v}}`),
    ...(look === 'night' ? ['\\colorlet{black}{dqink}\\colorlet{white}{dqbg}'] : []),
    String.raw`% the Inter typeface, where it is installed (Overleaf has it)
\IfFileExists{T1Inter-TLF.fd}{\IfFileExists{dq-inter.map}{\pdfmapfile{+dq-inter.map}}{}\renewcommand{\sfdefault}{Inter-TLF}}{}
\usefonttheme{professionalfonts}
\setbeamercolor{normal text}{fg=dqink,bg=dqbg}\setbeamercolor{structure}{fg=dqink}\setbeamercolor{alerted text}{fg=red}
\setbeamercolor{frametitle}{fg=dqink,bg=}\setbeamercolor{framesubtitle}{fg=dqmut}\setbeamercolor{example text}{fg=dqink}
\setbeamersize{text margin left=12mm,text margin right=12mm}
\setbeamerfont{frametitle}{size=\LARGE,series=\bfseries}\setbeamerfont{framesubtitle}{size=\normalsize}
\setbeamertemplate{navigation symbols}{}
\setbeamertemplate{itemize item}{\raisebox{0.35ex}{\tikz\fill[dqamber,rounded corners=0.35mm] (0,0) rectangle (1.6mm,1.6mm);}}
\setbeamertemplate{itemize subitem}{\raisebox{0.4ex}{\tikz\fill[dqmut,rounded corners=0.25mm] (0,0) rectangle (1.2mm,1.2mm);}}
\setbeamertemplate{enumerate item}{\color{dqink}\bfseries\insertenumlabel}
\setbeamertemplate{sections/subsections in toc}[default]
\setlength{\leftmargini}{7mm}
\setlength{\parskip}{0.5em}
\setlength{\normallineskiplimit}{2pt}\setlength{\normallineskip}{4pt}\AtBeginDocument{\normalbaselines}
\renewcommand{\arraystretch}{1.5}`,
    block('', 'dqink'), block(' example', 'green'), block(' alerted', 'red'),
    String.raw`\setbeamertemplate{frametitle}{\vspace{8mm}\insertframetitle\par\ifx\insertframesubtitle\empty\else{\usebeamerfont{framesubtitle}\usebeamercolor[fg]{framesubtitle}\insertframesubtitle\par}\fi\vspace{4mm}}
\setbeamertemplate{footline}{\hspace*{12mm}{\color{dqmut}\fontsize{6.5}{8}\selectfont\insertshorttitle\hfill\insertframenumber}\hspace*{12mm}\vspace*{5.5mm}}
\newcommand{\dqtitleback}{\setbeamertemplate{footline}{}\setbeamertemplate{background canvas}{\begin{tikzpicture}
\fill[dqtbg] (0,0) rectangle (\paperwidth,\paperheight);
\foreach \x in {0,...,24} \foreach \y in {0,...,13} {\pgfmathsetmacro\o{max(0,min(1,(\x-9)/9))}\fill[dqtdot,opacity=\o] (6.6mm*\x+1.5mm,6.6mm*\y+2.1mm) circle (0.28mm);}
\foreach \y/\w in {9/3,8/6,7/6,6/4,4/6,3/5} \draw[dqtdot,line width=0.75mm,line cap=round] (6.6mm*16+1.5mm,6.6mm*\y+2.1mm) -- ++(6.6mm*\w,0);
\end{tikzpicture}}}
\setbeamertemplate{title page}{\begin{minipage}{92mm}\raggedright\color{dqtink}{\fontsize{${size}}\selectfont\bfseries\spaceskip=0.27em\inserttitle\par}\ifx\insertsubtitle\empty\else\vspace{3.5mm}{\large\insertsubtitle\par}\fi\vspace{8mm}{\small\insertauthor\par}\ifx\insertinstitute\empty\else{\small\insertinstitute\par}\fi{\small\insertdate\par}\end{minipage}}`,
  ]
}

// the options of a slide, with some added
function withOptions(raw, extra) {
  const h = frameHead(raw)
  if (!h || !extra.length) return raw
  if (h.opt) {
    const now = raw.slice(h.opt.start + 1, h.opt.end - 1).split(',').map((o) => o.trim()).filter(Boolean)
    return raw.slice(0, h.opt.start) + `[${[...now, ...extra.filter((o) => !now.some((n) => n.split('=')[0] === o))].join(',')}]` + raw.slice(h.opt.end)
  }
  const at = h.over ? h.over.end : h.begin
  return raw.slice(0, at) + `[${extra.join(',')}]` + raw.slice(at)
}
const LABELS = { '\\alph*': 'a', '\\Alph*': 'A', '\\arabic*': '1', '\\roman*': 'i', '\\Roman*': 'I' }
// One slide as pdflatex gets it. ours: Paper or Night; shrink: it did not fit, so Beamer makes it smaller.
// { tex } or { refused: why } (then the slide stands there with its title only)
function slideTex(raw, { ours, shrink, title }) {
  let s = mendSlide(raw).tex
  if (/^\\maketitle/.test(s)) s = '\\begin{frame}\n\\titlepage\n\\end{frame}'
  s = s
    .replace(EMOJI, '')
    .replace(/\\begin\{minted\}(\[[^\]]*\])?\{[^}]*\}/g, '\\begin{lstlisting}')
    .replace(/\\end\{minted\}/g, '\\end{lstlisting}')
    .replace(/\\includegraphics\s*(?:<[^>]*>\s*)?(?:\[[^\]]*\]\s*)?\{([^{}]*)\}/g, (m, f) => `\\dqpicture{${f.split('/').pop().replace(/[^\w .-]/g, '').replace(/_/g, '\\_')}}`)
    // enumitem's labels, in Beamer's own way of writing them
    .replace(/(\\begin\{enumerate\})\[\s*label\s*=\s*\{?([^\]]*?)\}?\s*(?:,[^\]]*)?\]/g, (m, b, l) => `${b}[${l.replace(/\\(?:alph|Alph|arabic|roman|Roman)\*/, (c) => LABELS[c]).replace(/\\[A-Za-z]+/g, '').replace(/[{}]/g, '')}]`)
    .replace(/(\\begin\{itemize\})\[[^\]<]*=[^\]]*\]/g, '$1')
  const why = forbidden(s)
  if (why) return { refused: why, tex: emptySlide(title) }
  const extra = []
  if (/\\begin\{(?:verbatim|lstlisting|semiverbatim|Verbatim)\*?\}|\\verb(?![A-Za-z])|\\lstinline/.test(s)) extra.push('fragile')
  if (shrink) extra.push('shrink')
  if (ours && isTitlePage(s)) extra.push('c')
  if (extra.length && /^\\frame(?![A-Za-z])/.test(s)) {
    const body = argsAt(masked(s), 6).find((a) => a.open === '{')
    s = `\\begin{frame}\n${s.slice(body.start + 1, body.end - 1)}\n\\end{frame}`
  }
  s = withOptions(s, extra)
  // a fragile slide needs its \end{frame} on a line of its own
  s = s.replace(/[ \t]*\\end\s*\{frame\}$/, '\n\\end{frame}').replace(/\n\n\\end\{frame\}$/, '\n\\end{frame}')
  if (ours) {
    s = s.replace(/\\begin\{columns\}(\[[^\]]*\])?/g, (m, o) => (o && /onlytextwidth/.test(o) ? m : `\\begin{columns}[onlytextwidth,${/\b[tTbc]\b/.test(o || '') ? o.match(/\b[tTbc]\b/)[0] : 'c'}]`))
    if (isTitlePage(s)) s = `{\\dqtitleback\n${s}\n}`
  }
  return { tex: s }
}
const emptySlide = (title) => `\\begin{frame}{${String(title || '').replace(/[\\{}$&#^_%~]/g, ' ')}}\n\\end{frame}`

// The whole document. options:
//   look      'paper' | 'night' | 'own' (the theme that was pasted)
//   handout   one page for each slide
//   only      the number (from 0) of one slide: only that one is made, as it stands in the deck
//   shrink    the numbers of the slides that did not fit
//   empty     the numbers of the slides that stop pdflatex: they get their title and nothing else
//   without   packages this LaTeX does not have
//   marks     write DQFRAME lines into the log, which say where each slide's pages begin
// Returns { tex, slides: [{ i, line, lines, refused }], twice (two runs are needed), notes: [what was left out] }
export function documentOf(deckTex, { look = 'paper', handout = false, only = null, shrink = [], empty = [], without = [], marks = false } = {}) {
  const tex = cleanDeck({ tex: deckTex })?.tex || ''
  const { head, slides: found } = splitDeck(tex)
  const slides = found.map((f, i) => ({ ...f, i }))
  const own = look === 'own'
  const ours = !own
  const notes = new Set()
  const h = readHead(head.replace(EMOJI, ''), own, notes)
  if (/\\AtBegin(?:Sub)?[Ss]ection(?![A-Za-z])/.test(masked(head))) notes.add('\\AtBeginSection')
  const deckTitle = plain(argOf(tex, 'title') || '')
  const list = slides.filter((f) => only == null || f.i === only)
  const texts = list.map((f) => {
    const title = titleOf(f.raw, deckTitle)
    return empty.includes(f.i) ? { tex: emptySlide(title) } : slideTex(f.raw, { ours, shrink: shrink.includes(f.i), title })
  })
  const all = texts.map((t) => t.tex).join('\n') + h.lines.join('\n')
  for (const [re, p] of USES) if (re.test(all) && !h.packages.has(p) && !(p === 'siunitx' && h.packages.has('physics'))) h.packages.set(p, '')
  if (h.packages.has('color')) h.packages.delete('color')
  for (const p of without) if (h.packages.delete(p)) notes.add(p)
  for (const p of ['tikz', 'amsmath', 'amssymb', 'graphicx']) h.packages.delete(p)

  const classOptions = h.classOptions.filter((o) => (own ? /^(?:aspectratio=\d{2,4}|\d{1,2}pt|t|c|compress|mathserif|professionalfonts?|serif|red|blue|brown)$/ : /^(?:aspectratio=(?!43)\d{2,4})$/).test(o))
  if (ours) {
    if (!classOptions.length) classOptions.push('aspectratio=169')
    classOptions.push('12pt', 't')
  }
  if (handout) classOptions.push('handout')
  const colours = [...new Set([...h.classOptions.join(',').matchAll(/\b(dvipsnames|svgnames|x11names|table)\b/g), ...(h.packages.get('xcolor') || '').matchAll(/\b(dvipsnames|svgnames|x11names|table)\b/g)].map((x) => x[1]))]
  h.packages.delete('xcolor')
  const lines = [
    ...(colours.length ? [`\\PassOptionsToPackage{${colours.join(',')}}{xcolor}`] : []),
    `\\documentclass[${classOptions.join(',')}]{beamer}`,
    ...(ours || [...h.packages.keys()].some((p) => FONTS.has(p)) ? ['\\usepackage[T1]{fontenc}'] : []),
    '\\usepackage[utf8]{inputenc}',
    '\\usepackage{amsmath,amssymb}',
    '\\usepackage{graphicx,tikz}',
    // a language's own shorthands (Finnish ") would change what " means in a drawing
    ...[...h.packages].map(([p, o]) => (p === 'babel' ? `\\usepackage[${[o, 'shorthands=off'].filter(Boolean).join(',')}]{babel}` : `\\usepackage${o ? `[${o}]` : ''}{${p}}`)),
    ...(h.packages.has('pgfplots') ? ['\\pgfplotsset{compat=1.18}'] : []),
    ...(/\\begin\{tikzpicture\}|\\tikz(?![A-Za-z])/.test(all) ? [`\\usetikzlibrary{${TIKZ_LIBS}}`] : []),
    ...(/fill between/.test(all) ? ['\\usepgfplotslibrary{fillbetween}'] : []),
    ...(h.packages.has('listings') ? ['\\lstset{basicstyle=\\ttfamily\\small,columns=fullflexible,breaklines=true}'] : []),
    ...unicodeLines(all),
    ...(ours ? lookLines(look, deckTitle.length) : []),
    '% where a picture was: its name in a frame',
    '\\newcommand{\\dqpicture}[1]{\\fbox{\\parbox[c][0.32\\textheight][c]{0.62\\linewidth}{\\centering\\small\\itshape #1}}}',
    ...h.lines,
    // Beamer writes today's date when none was given; a deck without a date has none
    ...(ours && !h.hasDate ? ['\\date{}'] : []),
    '\\begin{document}',
    ...(marks ? [`\\def\\inserttotalframenumber{${slides.length}}`] : []),
  ]
  const placed = []
  let line = lines.join('\n').split('\n').length + 1
  const push = (t) => {
    lines.push(t)
    line += t.split('\n').length
  }
  let leads = ''
  for (const f of slides) {
    const kept = commandsOf(f.lead).filter((c) => (KEEP_LEAD.has(c.name) || (own && OWN_HEAD.has(c.name))) && !THEME_CMDS[c.name] && !forbidden(c.text)).map((c) => c.text)
    if (kept.length) leads += (leads ? '\n' : '') + kept.join('\n')
    const k = list.findIndex((x) => x.i === f.i)
    if (k < 0) continue
    if (leads) push(leads)
    leads = ''
    if (only != null && f.i) push(`\\setcounter{framenumber}{${f.i}}`)
    if (marks) push(`\\typeout{DQFRAME ${f.i} \\the\\ReadonlyShipoutCounter}`)
    placed.push({ i: f.i, line, lines: texts[k].tex.split('\n').length, ...(texts[k].refused ? { refused: texts[k].refused } : {}) })
    push(texts[k].tex)
    push('')
  }
  const sections = /\\section(?![A-Za-z])/.test(masked(tex))
  const twice = only == null && (/\\(?:tableofcontents|ref|eqref|pageref|cite)(?![A-Za-z])|remember picture/.test(all) || (own && sections && !PLAIN_THEMES.has(h.theme)))
  if (marks) push(`\\typeout{DQFRAME end \\the\\ReadonlyShipoutCounter}`)
  return { tex: lines.join('\n') + '\n\\end{document}\n', slides: placed, twice, notes: [...notes].slice(0, 12) }
}

// ---------------------------------------------------------------- the log of a run
// { from: { i: the page (from 1) its slide begins on }, pages, errors: { i: { message, token } }, over: [slides that did not fit], last: the
// slide that was being made when it stopped }
export function readLog(log, doc) {
  const text = String(log || '')
  const lines = text.split('\n')
  const starts = {}
  const errors = {}
  const over = new Set()
  let last = null
  let pages = null
  const at = (n) => doc.slides.find((s) => n >= s.line && n < s.line + s.lines + 1)?.i
  for (let k = 0; k < lines.length; k++) {
    const l = lines[k]
    const mark = l.match(/DQFRAME (\d+|end) (\d+)/)
    if (mark) {
      if (mark[1] === 'end') {
        pages = Number(mark[2])
        last = null
      } else {
        last = Number(mark[1])
        starts[last] = Number(mark[2]) + 1
      }
      continue
    }
    if (last != null && /^Overfull \\vbox \((\d+(?:\.\d+)?)pt too high\)/.test(l) && Number(l.match(/\((\d+)/)[1]) >= 2) over.add(last)
    const e = l.match(/^(?:\.\/)?main\.tex:(\d+): (.*)$/) || (l.startsWith('! ') ? [l, null, l.slice(2)] : null)
    if (!e || /==> Fatal error|Emergency stop|^\s*$/.test(e[2])) continue
    const i = e[1] ? at(Number(e[1])) ?? last : last
    if (i == null || errors[i]) continue
    let token = ''
    if (/Undefined control sequence/.test(e[2])) {
      // the line under the error ends with the command that is not known
      const c = lines.slice(k + 1, k + 4).find((x) => /\\[A-Za-z@]+\s*$/.test(x))
      token = c?.match(/\\([A-Za-z@]+)\s*$/)?.[0].trim() || ''
    } else token = e[2].match(/Environment ([A-Za-z*]+) undefined/)?.[1] || ''
    errors[i] = { message: e[2].replace(/^LaTeX Error: /, '').trim().slice(0, 200), ...(token ? { token } : {}) }
  }
  return { starts, errors, over: [...over], last, pages }
}
