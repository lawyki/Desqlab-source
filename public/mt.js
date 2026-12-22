// Languages nobody wrote by hand: the browser translates the page itself, text by text, with its built-in Translator
// (Chrome and Edge on a computer: https://developer.chrome.com/docs/ai/translator-api). It runs on the reader's own
// machine: no text is sent to Desq, Google or anyone else, so the page policy (cloud/pages.mjs) needs no new address.
// The browser downloads a language the first time it is chosen, and only after a click or a key.
const KEEP = new Set(['Desq', 'Desqlab', 'Assembly', 'Assembly™', 'Lens', 'Trace', 'Lobby', 'Lobbies']) // names stay as they are
export const canTranslate = () => 'Translator' in globalThis

// worth asking about: words, not a code (MAA02, III), a formula or an address
export const translatable = (s) => /[a-z]{2}/.test(s) && !KEEP.has(s) && !/[\\$]|https?:|^\S+@\S+$/.test(s)

// kept for as long as the tab is open, so a reload shows the language at once
const keyOf = (id) => 'desq-mt-' + id
function remembered(id) {
  try {
    return JSON.parse(sessionStorage.getItem(keyOf(id)) || '{}')
  } catch {
    return {}
  }
}

// the texts of one language: { dict, ask, drop }. ask(text, then) has a text translated and calls then() when dict
// has it. Rejects when the browser cannot translate into the language.
export async function machine(id, onProgress = () => {}) {
  const dict = Object.assign(Object.create(null), remembered(id))
  const waiting = new Map() // text → what to call
  let translator = null
  let working = false
  let saveTimer = 0

  const create = () =>
    globalThis.Translator.create({
      sourceLanguage: 'en',
      targetLanguage: id,
      monitor: (m) => m.addEventListener('downloadprogress', (e) => onProgress(e.loaded)),
    })
  function save() {
    clearTimeout(saveTimer)
    saveTimer = setTimeout(() => {
      try {
        sessionStorage.setItem(keyOf(id), JSON.stringify(dict))
      } catch {}
    }, 800)
  }
  async function work() {
    if (working || !translator) return
    working = true
    while (waiting.size) {
      const [text] = waiting.keys()
      let out = text // one that cannot be translated stays in English, and is not asked again
      try {
        out = (await translator.translate(text)).trim() || text
      } catch {}
      dict[text] = out
      const then = waiting.get(text) || []
      waiting.delete(text)
      for (const f of then) f()
    }
    working = false
    save()
  }

  try {
    translator = await create()
  } catch (e) {
    if (e?.name !== 'NotAllowedError') throw e
    // after a reload the browser may want a click or a key first: until then the page has what is remembered
    let trying = false
    const again = async () => {
      if (trying) return
      trying = true
      try {
        translator = await create()
        for (const type of ['click', 'keydown']) removeEventListener(type, again, true)
        work()
      } catch {}
      trying = false
    }
    for (const type of ['click', 'keydown']) addEventListener(type, again, true)
  }
  return {
    dict,
    ask(text, then) {
      const list = waiting.get(text)
      if (list) list.push(then)
      else waiting.set(text, [then])
      work()
    },
    drop: () => waiting.clear(),
  }
}
