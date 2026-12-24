// Reads a pasted deck (public/slides.js) on a thread of its own, with a time limit. The deck is anybody's text, and
// some texts take minutes to read (200 000 opening braces, say); on the server's own thread everybody's formulas, step
// checks and PDFs would wait for that. A real deck takes some milliseconds.
//
//   const reader = deckReader()
//   await reader.count(tex) / reader.document(tex, options) / reader.log(log, doc)   fails with code SLOW_DECK
//   reader.close()
const path = require('path')
const { Worker } = require('worker_threads')

const LIMIT_MS = 10000 // the thread's start is in it: the container has a quarter of a processor

function deckReader({ limitMs = LIMIT_MS } = {}) {
  let thread = null
  const ask = (what, args) =>
    new Promise((resolve, reject) => {
      if (!thread) {
        thread = new Worker(path.join(__dirname, 'slidesread-worker.js'), { resourceLimits: { maxOldGenerationSizeMb: 192 } })
        thread.on('error', () => {}) // each question has its own listener; this one is for a fault between two
      }
      const t = thread
      const done = (settle, value) => {
        clearTimeout(timer)
        t.off('message', onMessage)
        t.off('error', onError)
        t.off('exit', onExit)
        settle(value)
      }
      const slow = () => Object.assign(new Error('the deck takes too long to read'), { code: 'SLOW_DECK' })
      const stop = () => {
        if (thread === t) thread = null
        t.terminate()
      }
      const timer = setTimeout(() => {
        stop()
        done(reject, slow())
      }, limitMs)
      const onMessage = (m) => (m.error ? done(reject, new Error(m.error)) : done(resolve, m.value))
      const onError = (e) => {
        stop()
        done(reject, e.code === 'ERR_WORKER_OUT_OF_MEMORY' ? slow() : e)
      }
      const onExit = () => {
        if (thread === t) thread = null
        done(reject, new Error('the deck reader stopped'))
      }
      t.on('message', onMessage)
      t.on('error', onError)
      t.on('exit', onExit)
      t.postMessage({ what, args })
    })
  return {
    count: (tex) => ask('count', [tex]),
    document: (tex, options) => ask('document', [tex, options]),
    log: (log, doc) => ask('log', [log, { slides: doc.slides }]),
    close() {
      thread?.terminate()
      thread = null
    },
  }
}

module.exports = { deckReader }
