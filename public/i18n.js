// The app's language (the list is public/langs.js). English is written in the code and the markup; Finnish
// (public/i18n-fi.js) is laid over the
// page as it is drawn: every text node and the attributes people read (title, aria-label, placeholder, alt) are
// looked up and replaced, and a MutationObserver does the same for whatever the app draws later. Nothing in app.js
// has to know: a new English string simply shows in English until it is added to the dictionary.
//
// What is never touched: what people wrote or Claude wrote (the editors, statements, answers, feedback, titles of
// tasks and sets), code, keys, formulas. Those sit in [contenteditable], [translate="no"], .no-i18n, code, kbd,
// pre, svg, math or MathQuill, or they simply are not in the dictionary.
//
// Lookup, in order: the whole text; a date ("21 Dec, 00:21" is "21.12. klo 00:21"); the text with its numbers and “quoted” parts as {0}, {1} …; the parts of
// "A · B" and "A: B" one by one. Switching back to English puts every replaced text back.

import { cleanLang, langOf } from './langs.js'
import { machine, translatable } from './mt.js'

// the texts of each language but English, loaded when it is first chosen: { dict: English → its text, rules, date }
const PACKS = {
  async fi() {
    const [m, l, k, o] = await Promise.all([import('./i18n-fi.js'), import('./i18n-fi-lobbies.js'), import('./i18n-fi-tasks.js'), import('./i18n-fi-ai.js')])
    return { dict: { ...k.FI_TASKS, ...l.FI_LOBBIES, ...o.FI_AI, ...m.FI, ...dictFi }, rules: m.RULES || [], date: dateFi }
  },
}
const loaded = {}

const SKIP = 'script,style,code,pre,kbd,textarea,svg,math,[contenteditable="true"],[contenteditable=""],[translate="no"],.no-i18n,.mq-math-mode,.mq-editable-field,.katex'
// what the browser translates (public/mt.js) goes further: also the texts the app shows in two languages of its own
// (data-auto) and those with formulas in them (data-rich), but never what sits in an editor
const SKIP_AUTO = SKIP.replace('[translate="no"]', '[translate="no"]:not([data-auto], [data-rich])') + ',.editor-host'
const ATTRS = ['title', 'aria-label', 'placeholder', 'alt', 'aria-description']
const HAS_WORD = /[A-Za-z]{2}/

let lang = 'en'
let dict = null // English → the language of now
let rules = [] // [pattern, its text with $1 …]
let dateOf = () => null // a date in that language
let auto = null // the browser's translator, for a language nobody wrote by hand
let made = new Set() // the Finnish texts we put in (never looked up again)
let observer = null
const was = new WeakMap() // Text → English it replaced; Element → { attr: English }
let touched = new Set() // nodes we changed, to put back
const misses = new Set() // English texts not in the dictionary (window.__i18nMiss for the coverage check)

export const uiLang = () => lang

// one text in the current language (for confirm(), document.title, strings handed to the browser)
export function t(s) {
  if (lang === 'en' || !dict || s == null) return s
  return translate(String(s)) ?? s
}

function look(key) {
  const v = dict[key]
  return typeof v === 'string' ? v : null
}
// "21 Dec", "Mon 21 Dec 2026", "21 Dec, 00:21" → "21.12.", "ma 21.12.2026", "21.12. klo 00:21"
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const WEEKDAYS = { Mon: 'ma', Tue: 'ti', Wed: 'ke', Thu: 'to', Fri: 'pe', Sat: 'la', Sun: 'su' }
function dateFi(key) {
  const m = key.match(/^(?:(Mon|Tue|Wed|Thu|Fri|Sat|Sun),? )?(\d{1,2}) ([A-Z][a-z]{2})(?: (\d{4}))?(?:,? (\d{1,2}:\d{2}))?$/)
  const mo = m ? MONTHS.indexOf(m[3]) + 1 : 0
  if (!mo) return null
  return `${m[1] ? WEEKDAYS[m[1]] + ' ' : ''}${m[2]}.${mo}.${m[4] || ''}${m[5] ? ' klo ' + m[5] : ''}`
}
// a slot's value: numbers as they are; a “quoted” button or set name in Finnish when the dictionary has it
function slot(v) {
  const q = v.match(/^([“"])(.+)([”"])$/)
  const fi = q ? look(q[2]) : null
  return fi != null ? q[1] + fi + q[3] : v
}
// a part of a longer text: noted for the coverage check when it has no Finnish of its own
function part(p) {
  const v = lookup(p)
  if (v == null && globalThis.__i18nMiss && HAS_WORD.test(p) && !made.has(p)) misses.add(p)
  return v
}
// key: whitespace already folded. Returns the Finnish, or null.
function lookup(key) {
  if (!key || !HAS_WORD.test(key) || made.has(key)) return null
  let v = look(key) ?? dateOf(key)
  if (v != null) return v
  // numbers and quoted names as slots
  const vals = []
  const tpl = key.replace(/“[^”]*”|"[^"]*"|\d+(?:[.,:]\d+)*/g, (m) => `{${vals.push(m) - 1}}`)
  if (vals.length) {
    v = look(tpl)
    if (v != null) return v.replace(/\{(\d+)\}/g, (_, i) => slot(vals[i] ?? ''))
  }
  // patterns, their pieces translated in turn
  for (const [re, fi] of rules) {
    const m = key.match(re)
    if (m) return fi.replace(/\$(\d)/g, (_, i) => lookup(m[i]) ?? m[i])
  }
  // "A · B · C", "A › B": each part
  for (const sep of [' · ', ' › ']) {
    if (!key.includes(sep)) continue
    const parts = key.split(sep)
    const out = parts.map((p) => lookup(p) ?? p)
    if (out.some((p, i) => p !== parts[i])) {
      parts.forEach(part)
      return out.join(sep)
    }
  }
  // "· note": the text goes on from what stands before it
  if (key.startsWith('· ')) {
    v = lookup(key.slice(2))
    if (v != null) return '· ' + v
  }
  // "Head: rest" (an error after its sentence, a label and its value)
  const c = key.indexOf(': ')
  if (c > 0) {
    const head = key.slice(0, c)
    const rest = key.slice(c + 2)
    const h = look(head + ':')?.replace(/:$/, '') ?? lookup(head)
    const r = lookup(rest)
    if (h != null || r != null) return `${h ?? head}: ${r ?? rest}`
  }
  // a sentence that ends with a full stop, an ellipsis or an arrow the dictionary has without it
  const m = key.match(/^(.*?)(\s*(?:…|\.|→|›|\?))$/)
  if (m && m[1]) {
    v = look(m[1])
    if (v != null) return v + m[2]
  }
  return null
}
function translate(text, again) {
  const key = text.replace(/\s+/g, ' ').trim()
  const v = auto ? look(key) : lookup(key)
  if (v == null) {
    if (auto) {
      if (again && translatable(key) && !made.has(key)) auto.ask(key, again)
      return null
    }
    if (key && HAS_WORD.test(key) && !made.has(key) && globalThis.__i18nMiss) misses.add(key)
    return null
  }
  made.add(v)
  // keep the spaces around it, they separate it from its neighbours
  const lead = text.match(/^\s*/)[0]
  const tail = text.match(/\s*$/)[0]
  return lead + v + tail
}

const skip = () => (auto ? SKIP_AUTO : SKIP)
const skipped = (el) => !el || Boolean(el.closest?.(skip()))
// a translation that arrives later goes in where its text still stands
const later = (node, put) => {
  const from = auto
  return () => auto === from && node.isConnected && put(node)
}
function doText(node) {
  const p = node.parentElement
  if (!p || skipped(p)) return
  const v = translate(node.data, later(node, doText))
  if (v == null || v === node.data) return
  // an <option> without a value has its text as its value: keep the English one, it is what is saved
  if (p.tagName === 'OPTION' && !p.hasAttribute('value')) p.setAttribute('value', p.value)
  was.set(node, node.data)
  touched.add(node)
  node.data = v
}
function doAttrs(el) {
  if (skipped(el)) return
  for (const a of ATTRS) {
    const cur = el.getAttribute(a)
    // the alt of a picture is its formula: only words written by hand go there
    if (!cur || (auto && a === 'alt')) continue
    const v = translate(cur, later(el, doAttrs))
    if (v == null || v === cur) continue
    const o = was.get(el) || {}
    o[a] = cur
    was.set(el, o)
    touched.add(el)
    el.setAttribute(a, v)
  }
  // a button's value (input type=button/submit)
  if (el.tagName === 'INPUT' && /^(button|submit|reset)$/.test(el.type) && el.value) {
    const v = translate(el.value, later(el, doAttrs))
    if (v != null) el.value = v
  }
}
function walk(root) {
  if (root.nodeType === 3) return doText(root)
  if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return
  if (root.nodeType === 1) {
    if (skipped(root)) return
    doAttrs(root)
  }
  const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.nodeType === 1 && n.matches(skip()) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  })
  let n = w.nextNode()
  while (n) {
    if (n.nodeType === 3) doText(n)
    else doAttrs(n)
    n = w.nextNode()
  }
}
function onMutations(list) {
  for (const m of list) {
    if (m.type === 'childList') for (const n of m.addedNodes) walk(n)
    else if (m.type === 'characterData') {
      if (!made.has(m.target.data.replace(/\s+/g, ' ').trim())) doText(m.target)
    } else if (m.type === 'attributes') {
      const cur = m.target.getAttribute(m.attributeName)
      if (cur && !made.has(cur.replace(/\s+/g, ' ').trim()) && !skipped(m.target)) doAttrs(m.target)
    }
  }
  if (touched.size > 20000) prune()
}
function prune() {
  for (const n of touched) if (!n.isConnected) touched.delete(n)
}
function start() {
  walk(document.body)
  document.title = t(document.title)
  if (!observer) observer = new MutationObserver(onMutations)
  observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS })
}
function stop() {
  observer?.disconnect()
  // put the English back where our Finnish still stands
  for (const n of touched) {
    if (!n.isConnected) continue
    const o = was.get(n)
    if (n.nodeType === 3) {
      if (typeof o === 'string' && made.has(n.data.replace(/\s+/g, ' ').trim())) n.data = o
    } else if (o) {
      for (const [a, v] of Object.entries(o)) if (made.has(String(n.getAttribute(a) || '').replace(/\s+/g, ' ').trim())) n.setAttribute(a, v)
    }
  }
  touched = new Set()
  made = new Set()
}

// pairs the app knows itself (the formula sheet's names): English → Finnish
const dictFi = {}
export function add(pairs) {
  for (const [en, fi] of pairs) if (en && fi && en !== fi) dictFi[en] = fi
  if (loaded.fi) Object.assign(loaded.fi.dict, dictFi)
}

// confirm() speaks the app's language too (not in Node, where the unit tests import this file)
if (typeof window !== 'undefined' && window.confirm) {
  const nativeConfirm = window.confirm.bind(window)
  window.confirm = (msg) => nativeConfirm(t(msg))
}

// the language of the whole app; resolves once the page shows it, with false when the language could not be had.
// onProgress(0…1): the browser is downloading it (only a language it translates itself)
let wanted = 'en'
export async function setUiLang(next, onProgress) {
  next = cleanLang(next)
  wanted = next
  if (next === lang) {
    document.documentElement.lang = next
    reveal()
    return true
  }
  if (next !== 'en') {
    try {
      loaded[next] ||= langOf(next).auto ? { rules: [], date: () => null, auto: await machine(next, onProgress) } : await PACKS[next]()
      loaded[next].dict ||= loaded[next].auto.dict
    } catch (e) {
      console.error(`The texts of “${next}” could not be loaded`, e)
      if (wanted === next) document.documentElement.lang = lang
      reveal()
      return wanted !== next
    }
    if (wanted !== next) return true // another one was chosen meanwhile
  }
  document.documentElement.lang = next
  // back to the English first: every language is laid over it
  if (lang !== 'en') stop()
  auto?.drop()
  auto = null
  lang = next
  if (next !== 'en') {
    ;({ dict, rules, date: dateOf, auto = null } = loaded[next])
    start()
  }
  // texts with formulas in them are set by texmath.js, which translates them whole
  document.dispatchEvent?.(new Event('desq-lang'))
  reveal()
  return true
}
// the page was hidden until it could be shown in its language (index.html, html.i18n-wait)
function reveal() {
  document.documentElement.classList.remove('i18n-wait')
}

// for the coverage check: every English text seen on screen that has no Finnish yet
export function missing() {
  return [...misses]
}
if (typeof window !== 'undefined' && window.__i18nMiss) window.__i18n = { missing, t }
