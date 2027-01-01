// What is open on the page, as classes of <html> (on-task, on-results, on-ai …), for the rules that need to know it far
// from where it happens. They asked `body:has(#results:not(.hidden))` before: the browser then asks again at every change
// under <body>, and that was 4 to 6 ms of each key on a task's page (tests/browser/b107-keys.mjs looks for new ones).
// A change is seen by itself, before the next picture. Whoever measures the page right after making one calls mark().
const root = document.documentElement
const body = document.body
const BY_ID = {
  'on-task': ['editor-view', ':not(.hidden)'],
  'on-results': ['results', ':not(.hidden)'],
  'on-mode': ['topbar', '[data-mode]'], // an exam is running
  'on-saved': ['save-indicator', ':is(.saved, .saving):not(.hidden)'],
  'on-me': ['me-sheet', ':not([hidden])'],
}
// children of <body>: what opens over the page
const OVER = {
  'on-modal': '.modal:not(.hidden)',
  'on-palette': '.palette:not(.hidden)',
  'on-dialog': 'dialog[open]',
  'on-signup': '.lx.ac',
  'on-ai': '.tutor:not(.hidden, .away)', // in its corner
}
const OF_BODY = {
  'on-side': ':not(.sidebar-collapsed)',
  'on-kb': '.kb-up',
  'on-deck': '.deck-open',
  'on-ptab': '[data-ptab]',
  'on-aside': "[data-ptab]:not([data-ptab='answer'])", // a phone shows the steps or the grading
}

export function mark() {
  for (const k in BY_ID) root.classList.toggle(k, Boolean(document.getElementById(BY_ID[k][0])?.matches(BY_ID[k][1])))
  const over = [...body.children]
  for (const k in OVER) root.classList.toggle(k, over.some((e) => e.matches(OVER[k])))
  for (const k in OF_BODY) root.classList.toggle(k, body.matches(OF_BODY[k]))
}

const seen = new WeakSet()
const watcher = new MutationObserver(() => (watch(), mark()))
const watch = () => {
  for (const el of [...Object.values(BY_ID).map(([id]) => document.getElementById(id)), ...body.children]) {
    if (!el || seen.has(el) || !el.matches('[id], .modal, .palette, .tutor, dialog')) continue
    seen.add(el)
    watcher.observe(el, { attributes: true, attributeFilter: ['class', 'hidden', 'open', 'data-mode'] })
  }
}
watcher.observe(body, { childList: true, attributes: true, attributeFilter: ['class', 'data-ptab'] })
watch()
mark()
