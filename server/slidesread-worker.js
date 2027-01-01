// The thread behind server/slidesread.js: one question at a time.
// Runs in the container: nothing here may come from outside server/ and public/.
const { parentPort } = require('worker_threads')

const lib = import('../public/slides.js')
const DOES = {
  count: (S, tex) => S.countSlides(S.cleanDeck({ tex })?.tex || ''),
  document: (S, tex, options) => S.documentOf(tex, options),
  log: (S, log, doc) => S.readLog(log, doc),
}
parentPort.on('message', async ({ what, args }) => {
  try {
    parentPort.postMessage({ value: DOES[what](await lib, ...args) })
  } catch (e) {
    parentPort.postMessage({ error: String(e?.message || e) })
  }
})
