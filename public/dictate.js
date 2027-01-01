// Dictation: records until told to stop and gives WAV, 16 kHz, mono, whatever the microphone gives (server/hear.mjs).
// A long talk goes to the server in pieces while it is still going on, cut where the speaker pauses, so stopping is
// quick and a lost connection costs a second try and not the talk. A pause never ends it.
// The microphone is let go the moment listening ends, however it ends.
const RATE = 16000
export const MAX_SECONDS = 600
const TAIL = 320 // ms still heard after the stop
const PIECE = 20 // seconds after which the next pause ends a piece
const LONGEST = 45 // without a pause it is cut at the quietest place

export const canDictate = () => Boolean(navigator.mediaDevices?.getUserMedia && window.AudioWorkletNode && window.OfflineAudioContext)

// samples between -1 and 1 as a WAV file
export function wavOf(samples, rate = RATE) {
  const v = new DataView(new ArrayBuffer(44 + samples.length * 2))
  const word = (at, s) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)))
  word(0, 'RIFF')
  v.setUint32(4, 36 + samples.length * 2, true)
  word(8, 'WAVEfmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true) // plain samples
  v.setUint16(22, 1, true) // mono
  v.setUint32(24, rate, true)
  v.setUint32(28, rate * 2, true)
  v.setUint16(32, 2, true)
  v.setUint16(34, 16, true)
  word(36, 'data')
  v.setUint32(40, samples.length * 2, true)
  samples.forEach((x, i) => v.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, x)) * 32767), true))
  return v.buffer
}

const loudness = (block) => Math.sqrt(block.reduce((s, x) => s + x * x, 0) / block.length)

// Blocks of samples in, pieces out: piece(blocks) for each one, full() once when `most` seconds are reached. Every
// block is in exactly one piece, in order. Counted in samples, so a tab in the background keeps right time.
export function createCutter({ rate, piece, full = () => {}, most = MAX_SECONDS }) {
  let blocks = []
  let loud = []
  let held = 0 // samples in the piece
  let all = 0
  const cut = (n) => {
    const out = blocks.slice(0, n)
    blocks = blocks.slice(n)
    loud = loud.slice(n)
    held = blocks.reduce((s, b) => s + b.length, 0)
    if (out.length) piece(out)
  }
  return {
    push(block, level = loudness(block)) {
      if (all >= most * rate) return
      blocks.push(block)
      loud.push(level)
      held += block.length
      all += block.length
      const each = block.length / rate
      const span = Math.max(1, Math.round(0.48 / each))
      if (all >= most * rate) return full()
      if (held < PIECE * rate) return
      // quiet is measured against this speaker and this room
      const speech = [...loud].sort((a, b) => a - b)[Math.floor(loud.length * 0.9)]
      if (loud.slice(-span).every((x) => x <= Math.max(0.003, speech * 0.15))) cut(blocks.length - (span >> 1))
      else if (held >= LONGEST * rate) {
        // the quietest quarter of a second of the last 20 seconds; what comes after it begins the next piece
        const w = Math.max(1, Math.round(0.24 / each))
        let best = Infinity
        let at = blocks.length
        for (let i = Math.max(1, blocks.length - Math.round(20 / each)); i + w <= blocks.length; i++) {
          const sum = loud.slice(i, i + w).reduce((a, b) => a + b, 0)
          if (sum < best) [best, at] = [sum, i + (w >> 1)]
        }
        cut(at)
      }
    },
    end: () => cut(blocks.length),
    seconds: () => all / rate,
  }
}

// the blocks as WAV, or null when there is no sound at all (a muted microphone gives zeros)
async function wavFrom(blocks, rate) {
  const n = blocks.reduce((s, b) => s + b.length, 0)
  const off = new OfflineAudioContext(1, Math.max(1, Math.ceil((n / rate) * RATE)), RATE)
  const sound = off.createBuffer(1, n, rate)
  let at = 0
  for (const b of blocks) sound.copyToChannel(b, 0, at), (at += b.length)
  const src = off.createBufferSource()
  src.buffer = sound
  src.connect(off.destination)
  src.start()
  const samples = (await off.startRendering()).getChannelData(0)
  return samples.some((x) => Math.abs(x) > 0.002) ? wavOf(samples) : null
}

// Turns the pieces into words while more are coming. hear(wav, signal) gives the words of one; a piece that fails is
// tried again, and one that still fails keeps its recording for again().
export function createScribe({ hear, change = () => {}, waits = [1000, 3000], limit = 30000 }) {
  const pieces = [] // { wav, text, why }
  const work = async (p) => {
    p.why = null
    for (let i = 0; ; i++) {
      const off = new AbortController()
      const timer = setTimeout(() => off.abort(), limit)
      try {
        const wav = await p.wav
        p.text = wav ? (await hear(wav, off.signal)).trim() : ''
        p.wav = null
        return change()
      } catch (e) {
        if (e.final || i >= waits.length) return (p.why = e)
      } finally {
        clearTimeout(timer)
      }
      await new Promise((r) => setTimeout(r, waits[i]))
    }
  }
  return {
    add: (wav) => {
      const p = { wav, text: null, why: null }
      pieces.push(p)
      p.done = work(p)
    },
    // when nothing is on its way any more: why a piece is missing, or null when all the words are here
    async settled() {
      await Promise.all(pieces.map((p) => p.done))
      return pieces.find((p) => p.why)?.why || null
    },
    again() {
      for (const p of pieces) if (p.why) p.done = work(p)
      return this.settled()
    },
    // gap: what stands for a piece whose words are missing
    text: (gap = '') => pieces.map((p) => p.text ?? gap).filter(Boolean).join(' '),
  }
}

const WHY = {
  NotAllowedError: 'The microphone is blocked. Allow it for Desq in the browser’s settings.',
  NotFoundError: 'No microphone was found.',
  NotReadableError: 'Another app is using the microphone.',
}

// level(x, seconds): about 17 times a second how loud it is, 0 to 1. piece(wav): a promise of the next piece, or of null
// when it holds no sound. full(why): it has to end, at the longest talk ('long') or because the microphone went away.
// Resolves when it listens, to { stop, cancel }; after stop() every piece has been handed over.
export async function listen({ level, piece, full }) {
  const ctx = new AudioContext() // made and started at the press, or Safari keeps it silent
  ctx.resume().catch(() => {})
  let stream
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
    await ctx.audioWorklet.addModule(new URL('./dictate-worklet.js', import.meta.url))
  } catch (e) {
    for (const t of stream?.getTracks() || []) t.stop()
    ctx.close()
    throw new Error(WHY[e.name] || 'The microphone did not start. Try again.')
  }
  const cutter = createCutter({ rate: ctx.sampleRate, piece: (blocks) => piece(wavFrom(blocks, ctx.sampleRate)), full: () => full('long') })
  const ear = new AudioWorkletNode(ctx, 'desq-ear')
  let over = false
  ear.port.onmessage = ({ data }) => {
    if (over) return
    const x = loudness(data)
    cutter.push(data, x)
    level(Math.min(1, x * 7), cutter.seconds())
  }
  ctx.createMediaStreamSource(stream).connect(ear)
  ear.connect(ctx.destination) // silent, but without it some browsers do not run it
  ctx.resume().catch(() => {})
  for (const t of stream.getTracks()) t.addEventListener('ended', () => !over && full('gone'))
  const quit = () => {
    over = true
    for (const t of stream.getTracks()) t.stop()
    ctx.close().catch(() => {})
  }
  return {
    cancel: quit,
    async stop() {
      // the key is often pressed on the last syllable: a moment more, so that it is not cut off
      await new Promise((r) => setTimeout(r, TAIL))
      quit()
      cutter.end()
    },
  }
}
