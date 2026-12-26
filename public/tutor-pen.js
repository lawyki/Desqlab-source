// What the student writes to Desq AI with: the editor of the answers, in one small box. Two spaces or Ctrl+E open
// and close a formula (public/doublespace.js hears every editor), and Enter sends. Its symbol bar stays away unless
// Settings puts it there (tutor.css).
import { trimTex } from './display.js'
import * as EditHistory from './edithistory.js'
import { finishIn } from './texkeys.js'

const BLOCK = /^(DIV|P|LI|UL|OL|H[1-6]|BLOCKQUOTE|PRE|TR)$/

// what is written, as text with its formulas between dollar signs, the way the tutor reads and writes them
export function textOf(root) {
  let out = ''
  const line = () => out && !out.endsWith('\n') && (out += '\n')
  const walk = (node) => {
    for (const n of node.childNodes) {
      if (n.nodeType === 3) out += n.data
      else if (n.nodeType !== 1 || n.classList?.contains('math-editor-wrapper')) continue
      else if (n.nodeName === 'IMG') {
        const tex = trimTex(n.getAttribute('alt'))
        if (tex && /\/math\.svg/.test(n.getAttribute('src') || '')) out += `$${tex}$`
      } else if (n.nodeName === 'BR') out += '\n'
      else if (BLOCK.test(n.nodeName)) {
        line()
        walk(n)
        line()
      } else walk(n)
    }
  }
  walk(root)
  return out.replace(/[\u200b\ufeff]/g, '').replace(/\u00a0/g, ' ').replace(/\n{3,}/g, '\n\n').trim()
}

const press = (node, key, more = {}) => node.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...more }))

// host: the box. enter(): Enter was pressed. null when the editor is not here (it is a file of its own)
export function createPen(host, { base = '', enter }) {
  if (!window.makeRichText) return null
  host.classList.add('editor-host')
  const container = document.createElement('div')
  const hint = document.createElement('span')
  hint.className = 'tu-hintline'
  hint.setAttribute('aria-hidden', 'true')
  host.append(container, hint)
  const field = () => container.querySelector('.rich-text-editor')
  const formula = () => container.querySelector('.math-editor-equation-field textarea')
  const show = () => {
    const f = field()
    host.classList.toggle('has', Boolean(f && (f.textContent || f.querySelector('img, .math-editor-wrapper'))))
  }
  let handle = null
  EditHistory.attach(container, () => handle?.current)
  handle = window.makeRichText({
    container, initialValue: '', baseUrl: base, language: 'FI', allowedFileTypes: [],
    // formulas only: the tutor does not see pictures
    invalidImageSelector: 'img:not([src*="/math.svg?latex="])',
    onValueChange: show,
  })
  // the editor draws itself a moment later; what was asked of it before that is done then
  const waiting = []
  const ready = (fn) => (field() ? fn() : waiting.push(fn))
  new MutationObserver(() => {
    const f = field()
    if (!f) return
    if (!f.hasAttribute('aria-label')) f.setAttribute('aria-label', 'Write to Desq AI')
    for (const fn of waiting.splice(0)) fn()
    show()
  }).observe(container, { childList: true, subtree: true, characterData: true })
  const focusEnd = () => {
    const f = field()
    f.focus({ preventScroll: true })
    const r = document.createRange()
    r.selectNodeContents(f)
    r.collapse(false)
    getSelection().removeAllRanges()
    getSelection().addRange(r)
  }
  const close = () => {
    finishIn(host)
    const f = formula()
    if (f) press(f, 'Escape', { code: 'Escape', keyCode: 27, which: 27 })
  }
  host.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && e.isTrusted && formula()) {
      // closes the formula, not the chat
      e.preventDefault()
      e.stopPropagation()
      return close()
    }
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing || e.keyCode === 229) return
    // the table editor uses Enter itself
    if (e.target.closest('.dq-table')) return
    e.preventDefault()
    e.stopPropagation()
    // Enter in a formula finishes it, and the next one sends
    // (after a command like \sqrt it goes to the place that has to be filled)
    if (!formula()) enter()
    else if (!finishIn(host)) close()
  }, true)
  host.addEventListener('mousedown', (e) => {
    if (!field() || field().contains(e.target) || e.target.closest('.rich-text-editor-toolbar-root')) return
    e.preventDefault()
    focusEnd()
  })
  return {
    text() {
      close()
      return field() ? textOf(field()) : ''
    },
    set: (v) => ready(() => {
      close()
      const d = document.createElement('div')
      d.textContent = v.replace(/ $/, '\u00a0')
      handle.current.setValue(d.innerHTML)
      show()
    }),
    // dictated words go after what is written, whose formulas stay as they are
    add: (v) => ready(() => {
      close()
      focusEnd()
      const said = textOf(field())
      document.execCommand('insertText', false, (said && !/\s$/.test(said) ? ' ' : '') + v)
      show()
    }),
    // a formula that is being written is left open
    focus: () => ready(() => host.contains(document.activeElement) || focusEnd()),
    formula: () => ready(() => requestAnimationFrame(() => {
      focusEnd()
      press(field(), 'e', { code: 'KeyE', ctrlKey: true, keyCode: 69, which: 69 })
    })),
    hint: (v) => (hint.textContent = v),
  }
}
