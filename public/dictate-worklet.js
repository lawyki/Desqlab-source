// Hands every sample of the microphone to the page, about 17 times a second (public/dictate.js)
class Ear extends AudioWorkletProcessor {
  constructor() {
    super()
    this.room = new Float32Array(Math.round(sampleRate * 0.06))
    this.at = 0
  }
  process([input]) {
    for (const x of input[0] || []) {
      this.room[this.at++] = x
      if (this.at < this.room.length) continue
      this.port.postMessage(this.room.slice())
      this.at = 0
    }
    return true
  }
}
registerProcessor('desq-ear', Ear)
