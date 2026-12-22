import { keepStill } from './morph.js'
import { quietLinks, quietTitles } from './quiet.js'
quietLinks()
quietTitles()
// The introduction page: the space switch (Mathematics | Physics | Assembly), the theme button, and remembering that the
// visitor has seen this page, so the app opens straight to the notebook from then on.
const root = document.documentElement
const page = document.getElementById('page')
const get = (k) => {
  try {
    return localStorage.getItem(k)
  } catch {
    return null
  }
}
const put = (k, v) => {
  try {
    localStorage.setItem(k, v)
  } catch {}
}
// touch screens: no page zoom (touch.css). Safari ignores user-scalable=no, so its pinch gestures are cancelled here;
// canvases that zoom themselves use pointer events, which this leaves alone.
for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, (e) => e.preventDefault(), { passive: false })
// the recolour is instant so the lattice turn gets every frame (see app.js swapInstantly)
function setSpace(space) {
  if (page.dataset.space && page.dataset.space !== space) {
    root.classList.add('space-swap')
    page.dataset.space = space
    getComputedStyle(page).color
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('space-swap')))
  } else page.dataset.space = space
  for (const b of document.querySelectorAll('.seg [data-space-btn]')) b.setAttribute('aria-pressed', String(b.dataset.spaceBtn === space))
  put('desq-space', space)
}
function setTheme(theme) {
  root.dataset.theme = page.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(page).backgroundColor
  document.getElementById('theme-btn').setAttribute('aria-label', `Switch to the ${theme === 'dark' ? 'light' : 'dark'} theme`)
}
const SPACES = ['math', 'physics', 'assembly']
setSpace(SPACES.includes(get('desq-space')) ? get('desq-space') : 'math')
setTheme(root.dataset.theme === 'dark' ? 'dark' : 'light')
document.addEventListener('click', (e) => {
  const sp = e.target.closest('[data-space-btn]')
  if (sp) return SPACES.includes(sp.dataset.spaceBtn) && setSpace(sp.dataset.spaceBtn)
  if (e.target.closest('#theme-btn')) {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark'
    put('desq-theme', next)
    return setTheme(next)
  }
  if (e.target.closest('[data-open]')) put('desq-intro-seen', '1')
})

// no browser zoom and no select-all here either (public/morph.js)
keepStill()
