// Persistent SymPy worker, one JSON request per line.
const path = require('path')
const fs = require('fs')
const { spawn } = require('child_process')
const readline = require('readline')
const { randomUUID } = require('crypto')
const { FairQueue } = require('./fairqueue')

class StepChecker {
  constructor(root) {
    this.root = root
    // one worker checks one answer at a time; the others wait their turn here (server/fairqueue.js)
    this.queue = new FairQueue({ busy: 'The step checker is busy. Try again in a moment.' })
    this.proc = null
    this.job = null // the request the worker is on
    // the checker ends a stuck step itself (6 s) and a whole answer at 30 s (stepcheck.py); this is the last line of
    // defence, for a worker that does not answer at all
    this.timeoutMs = 45000
    this.calcMs = 20000 // the same for a calculator's window, which ends itself at 15 s (calc.py)
  }

  pythonPath() {
    const venv = path.join(this.root, '.venv', 'bin', 'python')
    return fs.existsSync(venv) ? venv : 'python3'
  }

  start() {
    const proc = spawn(this.pythonPath(), [path.join(this.root, 'checker', 'stepcheck.py')], {
      stdio: ['pipe', 'pipe', 'inherit'],
      // SymPy works on what anyone sends: it gets no key or setting of this server, only where to find programs
      env: { PATH: process.env.PATH, HOME: process.env.HOME, LANG: process.env.LANG || 'C.UTF-8' },
    })
    this.proc = proc
    readline.createInterface({ input: proc.stdout }).on('line', (line) => {
      if (this.proc === proc) this.job?.take(line)
    })
    proc.stdin.on('error', () => {}) // a worker that died: its exit handler tells the request
    // a worker that cannot start, or stops: the request it was on fails, the next one starts a fresh worker
    const gone = () => {
      if (this.proc !== proc) return
      this.proc = null
      this.job?.done(new Error('Step checker stopped'))
    }
    proc.on('exit', gone)
    proc.on('error', gone)
  }

  // who: whose check it is, so that people take turns. physics: plain letters behind a number are units
  check(items, who = '', { physics = false } = {}) {
    return this.queue.run(who, () => this.ask({ items, physics: physics === true }))
  }

  // the calculator of the answers (checker/calc.py): { rows: [{ tex, op }], from, lang }
  calc(work, who = '') {
    const ask = () => this.ask({ calc: work }, this.calcMs)
    // a worker that died gets one more try with a fresh one: it may have died of something else than this
    return this.queue.run(who, () => ask().catch((e) => (e.message === 'Step checker stopped' ? ask() : Promise.reject(e))))
  }

  // one line of physics and one of maths: what SymPy loads at its first use is loaded then
  async warm() {
    await this.calc({ rows: [{ tex: 'v:=\\frac{80m}{2.5s}', op: '' }, { tex: 'v\\cdot 3s', op: '' }], from: 0, units: true, lang: 'en' })
    await this.calc({ live: '\\left(x+1\\right)^2+2x', ask: '=', before: [], units: false, lang: 'en' })
  }

  ask(work, limit = this.timeoutMs) {
    const id = randomUUID()
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        const proc = this.proc
        this.proc = null // its exit is expected: the next request gets a fresh worker
        proc?.kill('SIGKILL')
        this.job?.done(new Error('Step checker timed out'))
      }, limit)
      const done = (err, answer) => {
        clearTimeout(timer)
        this.job = null
        if (err) reject(err)
        else resolve(answer)
      }
      // only the answer to this very request: one worker answers everybody, and nobody may get what is somebody else's
      const take = (line) => {
        let answer = null
        try {
          answer = JSON.parse(line)
        } catch (e) {
          if (line.includes(id)) return done(e)
        }
        if (answer?.id === id) done(null, answer)
        else console.error('Step checker: a line that answers no request was left out')
      }
      this.job = { done, take }
      if (!this.proc) this.start()
      this.proc.stdin.write(JSON.stringify({ id, ...work }) + '\n') // the id first: see main() in stepcheck.py
    })
  }
}

module.exports = { StepChecker }
