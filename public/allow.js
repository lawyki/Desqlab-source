// The page that asks before an AI app is connected to a notebook (cloud/connector.mjs): the theme and language chosen
// in the app, and Google's sign-in when nobody is signed in. Allow and Cancel are a plain form and need none of this.
import { setUiLang, t } from './i18n.js'
import { savedLang } from './langs.js'

try {
  const theme = localStorage.getItem('desq-theme')
  document.documentElement.dataset.theme = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light'
  setUiLang(savedLang())
} catch {}

const problem = (text) => {
  const el = document.getElementById('problem')
  if (el) el.textContent = t(text)
}

// signed in with Google: the Worker's session, as in the app, then this page again with the question on it
async function signedIn({ credential }) {
  const res = await fetch('/api/session', { method: 'POST', headers: { authorization: 'Bearer ' + credential } }).catch(() => null)
  if (res?.ok) location.reload()
  else problem('The sign-in did not go through. Try again.')
}

const box = document.getElementById('google')
if (box?.dataset.client) {
  const sc = document.createElement('script')
  sc.src = 'https://accounts.google.com/gsi/client?hl=' + (document.documentElement.lang === 'fi' ? 'fi' : 'en')
  sc.onload = () => {
    window.google.accounts.id.initialize({ client_id: box.dataset.client, callback: signedIn, itp_support: true })
    window.google.accounts.id.renderButton(box, { theme: document.documentElement.dataset.theme === 'dark' ? 'filled_black' : 'outline', size: 'large', text: 'signin_with' })
  }
  sc.onerror = () => problem('Google sign-in could not be loaded. Check the connection and try again.')
  document.head.append(sc)
}

document.getElementById('other')?.addEventListener('click', async () => {
  await fetch('/api/session/end', { method: 'POST' }).catch(() => {})
  location.reload()
})
