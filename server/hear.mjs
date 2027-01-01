// Dictation for Desq AI: a short recording becomes words (public/dictate.js), with Whisper on Cloudflare (the binding AI).
// No other company hears it and nobody keeps it. The words go into the chat's line, never sent by themselves.
export const HEAR_MODEL = '@cf/openai/whisper-large-v3-turbo'
export const HEAR_RATE = 16000 // samples a second, mono, 16 bits: what the model works on
export const HEAR_SECONDS = 120 // in one piece; the browser sends a long talk in pieces of at most 45
export const HEAR_BODY_MAX = (HEAR_SECONDS + 5) * HEAR_RATE * 2 + 44

export class HearError extends Error {}

// Words the model should expect, so that it writes "sin x" and "discriminant" and not something that sounds like them.
// Units stay out: with "12 N" here it writes "4 m per second squared".
const EXPECT = {
  en: 'A student asks about maths and physics: the derivative of x squared, the integral of sin x, the discriminant, the net force, part b.',
  fi: 'Opiskelija kysyy matematiikasta ja fysiikasta: funktion derivaatta, integraali, diskriminantti, kokonaisvoima, b-kohta.',
}
const plain = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

// the length in seconds of a recording made by public/dictate.js, or an error for anything else
export function readRecording(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const word = (at) => (at + 4 <= bytes.length ? String.fromCharCode(...bytes.subarray(at, at + 4)) : '')
  const right = bytes.length > 44 && word(0) === 'RIFF' && word(8) === 'WAVE' && word(12) === 'fmt ' && word(36) === 'data' &&
    v.getUint16(20, true) === 1 && v.getUint16(22, true) === 1 && v.getUint32(24, true) === HEAR_RATE && v.getUint16(34, true) === 16
  if (!right) throw new HearError('That is not a recording.')
  const seconds = (bytes.length - 44) / 2 / HEAR_RATE
  if (seconds > HEAR_SECONDS + 5) throw new HearError('That recording is too long.')
  return seconds
}

function base64(bytes) {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

// ai: the Workers AI binding. Gives the words, or '' when nobody spoke.
export async function hear({ ai, bytes, lang, mock = false }) {
  const seconds = readRecording(bytes)
  if (mock) return seconds < 0.3 ? '' : lang === 'fi' ? 'Miksi kitka vaikuttaa ylöspäin?' : 'Why does friction act up the slope?'
  const expect = EXPECT[lang] || EXPECT.en
  const out = await ai.run(HEAR_MODEL, {
    audio: base64(bytes),
    language: lang === 'fi' ? 'fi' : 'en',
    initial_prompt: expect,
    // without it the model fills silence with words, most often with the ones it was told to expect
    vad_filter: true,
    condition_on_previous_text: false,
  })
  // the words it was told to expect are taken out where it repeats them, and nothing else with them
  const echo = new RegExp(plain(expect).split(' ').join('[^\\p{L}\\p{N}]+') + '[.!?…]*', 'giu')
  const text = String(out?.text ?? '').replace(echo, ' ').replace(/\s+/g, ' ').trim()
  return plain(text) ? text : ''
}
