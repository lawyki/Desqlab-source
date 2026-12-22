// The check that a signed-out visitor is a person (Cloudflare Turnstile, cloud/human.mjs). Asked for only when the
// Worker answers a grading, typeset or Lean request with code "human"; the pass then lasts a few hours. Most people
// see nothing at all: the check runs out of sight, and the small window with Turnstile's box opens only when
// Turnstile is unsure and wants a click.

const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
const ACTION = 'desq-visitor'

let loading = null
function loadTurnstile() {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  if (loading) return loading
  return (loading = new Promise((resolve, reject) => {
    const sc = document.createElement('script')
    sc.src = SCRIPT
    sc.async = true
    sc.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('The person check did not load.')))
    sc.onerror = () => {
      loading = null
      reject(new Error('The person check did not load. Check the connection and try again.'))
    }
    document.head.appendChild(sc)
  }))
}

let running = null
// -> a Turnstile token. siteKey from /api/config (turnstileKey); t translates the page's words.
export function askToken(siteKey, { t = (s) => s, lang = 'en', dark = false } = {}) {
  if (running) return running
  running = new Promise((resolve, reject) => {
    const root = document.createElement('div')
    root.className = 'modal human-check'
    root.style.visibility = 'hidden' // shown only when Turnstile wants a click (before-interactive-callback)
    root.innerHTML = `<div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="human-title" style="width:min(380px,100%)">
      <div class="modal-head"><h2 id="human-title"></h2><button type="button" class="btn ghost" data-close aria-label="Close">×</button></div>
      <p class="muted small" data-say></p>
      <div data-widget style="display:grid;place-items:center"></div>
    </div>`
    root.querySelector('#human-title').textContent = t('One moment')
    const say = root.querySelector('[data-say]')
    say.textContent = t('Desq checks that you are a person before it grades for a visitor. Tick the box to go on.')
    document.body.appendChild(root)
    let widget = null
    let done = false
    const finish = (err, token) => {
      if (done) return
      done = true
      clearTimeout(timer)
      try {
        if (widget != null) window.turnstile?.remove(widget)
      } catch {}
      root.remove()
      running = null
      if (err) reject(err)
      else resolve(token)
    }
    const timer = setTimeout(() => finish(new Error(t('The person check took too long. Try again.'))), 120000)
    root.querySelector('[data-close]').addEventListener('click', () => finish(Object.assign(new Error(t('The person check was closed.')), { cancelled: true })))
    loadTurnstile()
      .then((ts) => {
        if (done) return
        widget = ts.render(root.querySelector('[data-widget]'), {
          sitekey: siteKey,
          action: ACTION,
          theme: dark ? 'dark' : 'light',
          language: lang === 'fi' ? 'fi' : 'en',
          appearance: 'interaction-only',
          callback: (token) => finish(null, token),
          'error-callback': () => finish(new Error(t('The person check did not pass. Try again.'))),
          'expired-callback': () => {
            try {
              ts.reset(widget)
            } catch {}
          },
          'before-interactive-callback': () => {
            root.style.visibility = ''
          },
        })
      })
      .catch((e) => finish(e))
  })
  return running
}
