// Dictation: listens to the microphone until it is told to stop and gives the recording as the server wants it
// (server/hear.mjs): WAV, 16 kHz, mono. Every browser records in a format of its own, so the turning is done here.
// The microphone is let go the moment listening ends, however it ends.
const RATE = 16000
export const MAX_SECONDS = 120

export const canDictate = () => Boolean(navigator.mediaDevices?.getUserMedia && window.MediaRecorder && window.AudioContext)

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

const WHY = {
  NotAllowedError: 'The microphone is blocked. Allow it for Desq in the browser’s settings.',
  NotFoundError: 'No microphone was found.',
  NotReadableError: 'Another app is using the microphone.',
}

// level(x, seconds): about 16 times a second how loud it is, 0 to 1. full(): the longest recording is reached.
// Resolves when it listens, to { stop, cancel }; stop() gives the WAV, or null when there was no sound at all.
export async function listen({ level, full }) {
  const ctx = new AudioContext() // made at the press, or Safari keeps it silent
  let stream
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
  } catch (e) {
    ctx.close()
    throw new Error(WHY[e.name] || 'The microphone did not start. Try again.')
  }
  const chunks = []
  const recorder = new MediaRecorder(stream)
  recorder.addEventListener('dataavailable', (e) => e.data.size && chunks.push(e.data))
  const ended = new Promise((done) => recorder.addEventListener('stop', done, { once: true }))
  ctx.resume().catch(() => {})
  const ear = ctx.createAnalyser()
  ear.fftSize = 1024
  ctx.createMediaStreamSource(stream).connect(ear)
  const heard = new Float32Array(ear.fftSize)
  const from = performance.now()
  recorder.start()
  const timer = setInterval(() => {
    const seconds = (performance.now() - from) / 1000
    ear.getFloatTimeDomainData(heard)
    level(Math.min(1, Math.sqrt(heard.reduce((s, x) => s + x * x, 0) / heard.length) * 7), seconds)
    if (seconds >= MAX_SECONDS) clearInterval(timer), full()
  }, 60)
  const quit = () => {
    clearInterval(timer)
    if (recorder.state !== 'inactive') recorder.stop()
    for (const t of stream.getTracks()) t.stop()
  }
  return {
    cancel() {
      quit()
      ctx.close()
    },
    async stop() {
      quit()
      try {
        await ended
        const sound = await ctx.decodeAudioData(await new Blob(chunks, { type: recorder.mimeType }).arrayBuffer())
        const off = new OfflineAudioContext(1, Math.max(1, Math.min(MAX_SECONDS + 2, sound.duration) * RATE), RATE)
        const src = off.createBufferSource()
        src.buffer = sound
        src.connect(off.destination)
        src.start()
        const samples = (await off.startRendering()).getChannelData(0)
        // a muted microphone gives zeros: nothing to send
        return samples.some((x) => Math.abs(x) > 0.002) ? wavOf(samples) : null
      } finally {
        ctx.close()
      }
    },
  }
}
