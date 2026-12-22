// A short line in front of work that is heavy and shared by everyone (the step checker, pdflatex). People take turns:
// the next job is one of whoever has been served least recently, so somebody who sends twelve slow jobs makes the
// others wait for one of them, not for twelve. Nobody holds every slot (where there are several) or more than `each`
// places in the line, and past `waiting` in all a job is turned away at once instead of timing out.
class FairQueue {
  constructor({ slots = 1, waiting = 24, each = 6, busy = 'The server is busy. Try again in a moment.' } = {}) {
    Object.assign(this, { slots, waiting, each, busy, running: [], line: [], served: new Map(), turn: 0 })
  }

  // fn runs when its turn comes. who: a name for the sender ('' for this computer's own single user)
  run(who, fn) {
    const mine = this.line.filter((j) => j.who === who).length
    if (this.line.length >= this.waiting || mine >= this.each) return Promise.reject(Object.assign(new Error(this.busy), { status: 429 }))
    return new Promise((resolve, reject) => {
      this.line.push({ who, fn, resolve, reject })
      this.next()
    })
  }

  next() {
    if (this.running.length >= this.slots) return
    const most = Math.max(1, this.slots - 1)
    const last = (j) => this.served.get(j.who) ?? -1
    let job = null
    for (const j of this.line) if (this.running.filter((w) => w === j.who).length < most && (!job || last(j) < last(job))) job = j
    if (!job) return
    this.line.splice(this.line.indexOf(job), 1)
    this.running.push(job.who)
    this.served.set(job.who, ++this.turn)
    if (this.served.size > 1000) this.served.delete(this.served.keys().next().value)
    Promise.resolve()
      .then(job.fn)
      .then(job.resolve, job.reject)
      .finally(() => {
        this.running.splice(this.running.indexOf(job.who), 1)
        this.next()
      })
  }
}

module.exports = { FairQueue }
