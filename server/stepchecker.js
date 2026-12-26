// Persistent SymPy worker, one JSON request per line.
const path = require('path')
const fs = require('fs')
const { spawn } = require('child_process')
const readline = require('readline')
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
      if (this.proc === proc) this.job?.done(null, line)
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

  // who: whose check it is, so that people take turns
  check(items, who = '') {
    return this.queue.run(who, () => this.ask(JSON.stringify({ id: Date.now(), items })))
  }

  // the calculator of the answers (checker/calc.py): { rows: [{ tex, op }], from, lang }
  calc(work, who = '') {
    return this.queue.run(who, () => this.ask(JSON.stringify({ id: Date.now(), calc: work }), this.calcMs))
  }

  ask(line, limit = this.timeoutMs) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        const proc = this.proc
        this.proc = null // its exit is expected: the next request gets a fresh worker
        proc?.kill('SIGKILL')
        this.job?.done(new Error('Step checker timed out'))
      }, limit)
      this.job = {
        done: (err, answer) => {
          clearTimeout(timer)
          this.job = null
          if (err) return reject(err)
          try {
            resolve(JSON.parse(answer))
          } catch (e) {
            reject(e)
          }
        },
      }
      if (!this.proc) this.start()
      this.proc.stdin.write(line + '\n')
    })
  }
}

module.exports = { StepChecker }
