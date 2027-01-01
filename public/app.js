// Desq front end. Vanilla JS around the official YTL rich-text-editor bundle.
import * as Sets from './sets.js'
import { createPalette, modKey, isMac } from './palette.js'
import * as I18n from './i18n.js'
import * as Versions from './versions.js'
import * as Search from './search.js'
import * as Progress from './progress.js'
import * as Formulas from './formulas.js'
import * as Print from './print.js'
import * as Lean from './lean.js'
import * as Lobbies from './lobbies.js'
import { mini } from './public-md.js'
import { balance } from './balance.js'
import { ic, ICONS, areaOf, glyphOf, glyphHtml, areaGlyphHtml, areaIconHtml, lobbyIconHtml, areaList, setAreas, AREA_GLYPH } from './icons.js'
import { sanitizeHtml } from './sanitize.js'
import * as Answer from './answer.js'
import * as Display from './display.js'
import * as Statement from './statement.js'
import { guideHtml, guideLang } from './guideview.js'
import * as DoubleSpace from './doublespace.js'
import * as TexKeys from './texkeys.js'
import * as EditHistory from './edithistory.js'
import { addMany } from './addmany.js'
import { createAhead, watchPointer } from './ahead.js'
import * as Writing from './writing.js'
import * as TexSource from './texsource.js'
import * as Learning from './learning.js'
import * as OneStep from './onestep.js'
import { wholeQuote } from './quotes.js'
import * as Ways from './ways.js'
import { keepOpened, sealedRef } from './sealed.js'
import { trailOf, trailHtml, trailText } from './gradetrail.js'
import { gradeView, gradingView, workingView, STAGES, newWayView, waysNav, tryNote, unlocks } from './gradeview.js'
import * as Spot from './spot.js'
import { modelName } from './modelname.js'
import * as DrillRepair from './drillrepair.js'
import { correctedRef, guideEdit } from './guiderepair.js'
import * as Origins from './origins.js'
import { titleIn, needsTitles } from './titles.js'
import * as Typeset from './typeset.js'
import * as TypesetUi from './typesetui.js'
import * as OverleafUi from './overleafui.js'
import * as Teams from './teams.js'
import * as Assembly from './assembly.js'
import * as AssemblyUi from './assemblyui.js'
import * as SlidesUi from './slidesui.js'
import { getLook, lookLocked, lockLook } from './looks.js'
import { createVisualizers } from './vizui.js'
import { createLens, lensFor, LENS_MARK } from './lens.js'
import * as TableGrid from './tablegrid.js'
import * as Figure from './figure.js'
import { quietly, touchFirst } from './fullview.js'
import * as FigureUi from './figureui.js'
import * as GraphUi from './graphui.js'
import * as Calc from './calc.js'
import * as CalcUi from './calcui.js'
import { createAsker } from './calcahead.js'
import * as CalcFull from './calcfull.js'
import { applyNames, NAMES_KEY, plainNames } from './colname.js'
import * as Units from './units.js'
import * as CalcRule from './calcrule.js'
import { measured } from './graphcheck.js'
import { reframed } from './graphframe.js'
import * as PlainCalc from './plaincalcui.js'
import { toolsOf } from './tasktools.js'
import { inFinnish, sharedMarks, withoutSolutions } from './stepwords.js'
import * as Live from './live.js'
import * as CalcGraph from './calcgraph.js'
import * as Patterns from './patterns.js'
import { createTemplates } from './templates.js'
import * as RealFn from './realfn.js'
import * as Sheet from './sheet.js'
import * as SheetStats from './sheetstats.js'
import * as TaskPin from './taskpin.js'
import * as PicPin from './picpin.js'
import * as Placing from './placing.js'
import * as Pictures from './pictures.js'
import { pasteOf } from './pasteinto.js'
import { fitInto, isPicture, nameOfPicture, plainSrc, sizeOfPicture, withSize } from './picfile.js'
import * as Human from './human.js'
import { initFinder } from './finder.js'
import * as Inbox from './inbox.js'
import { langs, langOf, cleanLang, langName, contentLang, savedLang, initLangMenu } from './langs.js'
import { holdScroll } from './holdscroll.js'
import { quietLinks, quietTitles } from './quiet.js'
import * as Arrange from './arrange.js'
import * as Ribbon from './ribbon.js'
import * as Bands from './bands.js'
import * as Paths from './paths.js'
import * as Today from './today.js'
import { mapRows as pickMapRows } from './maprows.js'
import * as Lit from './lit.js'
import * as MapCells from './mapcells.js'
import * as LIntro from './lintro.js'
import { lobbyTex } from './lobbytex.js'
import * as Nudges from './nudges.js'
import * as CalendarUi from './calendarui.js'
import * as TouchNav from './touchnav.js'
import * as Morph from './morph.js'
import * as TaskCopy from './taskcopy.js'
import { createTutor } from './tutor.js'
import { lookOver } from './faces.js'
import { createAnother } from './another.js'
import { waysModel } from './methods.js'
import { forgetAll } from './tutor-history.js'
import { createPen } from './tutor-pen.js'
import { canDictate } from './dictate.js'
import { still, travel, giveWay, sweep } from './motion.js'
import { COURSES, courseOf } from './courses.js'
import * as Profile from './profile.js'
import * as Account from './account.js'
import { createAcademy } from './academyui.js'
import { profileHtml, daysOf } from './profilepage.js'
import { mark } from './marks.js'
import { cleanAi, RECAP } from './own-ai.js'

const $ = (sel) => document.querySelector(sel)

const state = {
  tasks: [],
  current: null,
  query: '',
  dirty: false,
  saveTimer: null,
  promptHtml: '',
  promptHtmlFi: '',
  answerHtml: '',
  answerText: '',
  config: null,
  space: 'math',
  lang: 'en', // task statement shown in English or Finnish (EN | FI toggle)
  saved: { en: '', fi: '' }, // statements as last saved, to notice which one changed
  editedSide: 'en', // the statement edited last
  pendingFrom: null, // 'en' or 'fi': that statement changed and the other one should follow
  translateTimer: null,
  translating: null, // id of the task being translated
  signedIn: false,
  sample: false, // the sample notebook is open instead of the person's own
  profile: Profile.clean(null), // student or teacher, the school's courses, the subjects (public/profile.js)
  sets: [], // task sets (public/sets.js), in the order made
  setView: null, // id of the set shown in the set view
  collapsed: new Set(), // sets folded up in the sidebar
  course: '', // sidebar filter: only the sets of this course
  assigned: false, // sidebar filter: only what a teacher assigned
  training: false, // sidebar filter: only the matriculation training set
  lobbyMark: '', // 'assigned' or 'training': the same on the pages of lobbies and topics
  selected: new Set(), // tasks picked in the sidebar (Ctrl/Shift+click)
  lastPicked: null,
  scroll: {}, // scroll position per task, kept while moving between tasks
  parts: null, // the open task's parts a), b), ... (working copy), or null for a one-part task
  partSaved: {}, // each part's statements as last saved, to notice which one changed
}

// ---------------------------------------------------------------- api
// '' at the site's root, '/desq' when served under it. From the page's <base>, so it holds on deep addresses too
const BASE = new URL('.', document.baseURI).pathname.replace(/\/$/, '')

// wait: how long to wait for the answer in ms (0: as long as it takes, for gradings and other long work)
// the tasks the pointer is on, fetched before the press
const ahead = createAhead((id) => store.get(id))
async function api(method, url, body, retried = false, { wait = method === 'GET' ? 45000 : 0 } = {}) {
  // the sample notebook lives in this browser: nothing done in it may reach the person's own notebook
  if (state.sample && url.startsWith('/api/') && !/^\/api\/(config|session|public)\b/.test(url)) throw Object.assign(new Error('This is the sample notebook. Go back to your own for that.'), { status: 409, code: 'sample' })
  const headers = body ? { 'Content-Type': 'application/json' } : {}
  const token = auth.token()
  if (token) headers.Authorization = 'Bearer ' + token
  // a connection that died without a word (the laptop slept, the network changed) never answers: give it up in time
  const stop = wait ? new AbortController() : null
  const timer = stop && setTimeout(() => stop.abort(), wait)
  let res
  let text
  const writes = method !== 'GET' && !/^\/api\/(public\/)?calc$/.test(url) // the calculator changes nothing
  if (writes) ahead.drop()
  try {
    res = await fetch(BASE + url, { method, headers, body: body ? JSON.stringify(body) : undefined, signal: stop?.signal })
    text = await res.text()
  } catch (e) {
    throw stop?.signal.aborted ? Object.assign(new Error('No answer from the server'), { code: 'no-answer' }) : e
  } finally {
    clearTimeout(timer)
    if (writes) ahead.drop() // a copy fetched meanwhile may be from before this write
  }
  if (res.status === 401 && url !== '/api/config') {
    // the Google sign-in ran out: get a fresh one quietly and try once more, else show the sign-in screen
    if (!retried && (await auth.refresh())) return api(method, url, body, true, { wait })
    showSignIn('Your sign-in ran out. Sign in again to keep saving to your account.')
    throw new Error('Signed out: sign in again.')
  }
  let data = null
  try {
    data = JSON.parse(text)
  } catch {}
  // "200 OK" with a web page in it (the login page of a hotel network, a proxy) is not Desq's answer: nothing was saved
  if (res.ok && data === null && text) throw Object.assign(new Error('The network answered in place of Desq'), { code: 'not-desq' })
  data ??= {}
  // a signed-out visitor's grading, typeset or Lean run: the Worker first wants to know a person asks (cloud/human.mjs)
  if (res.status === 403 && data.code === 'human' && !retried && url !== '/api/public/human' && state.config?.turnstileKey) {
    await humanPass()
    return api(method, url, body, true)
  }
  if (!res.ok) throw Object.assign(new Error(data.error || res.statusText), { status: res.status, code: data.code })
  return data
}

// one person check at a time: requests waiting on it at once (several gradings of a set) share it
let humanWait = null
function humanPass() {
  return (humanWait ||= (async () => {
    try {
      const token = await Human.askToken(state.config.turnstileKey, { t: I18n.t, lang: I18n.uiLang(), dark: document.documentElement.dataset.theme === 'dark' })
      await api('POST', '/api/public/human', { token }, true)
    } finally {
      humanWait = null
    }
  })())
}

// ---------------------------------------------------------------- signing in (cloud version)
// Microsoft is a trip to its page and back (cloud/microsoft.mjs): this page never sees a token. The rest is Google's.
const byMicrosoft = () => state.config?.signedInBy === 'microsoft'
async function goMicrosoft() {
  if (state.dirty) await flushSave().catch(() => {})
  location.assign(`${BASE}/signin/microsoft?back=${encodeURIComponent(location.pathname + location.search)}`)
}
// The Google ID token goes to the Worker once, which answers with its own session cookie (cloud/session.mjs). It is
// never written down, so no script can read it later.
const auth = {
  held: null, // Google's ID token, between the sign-in and the session
  waiting: [],
  initialized: false,
  token: () => (auth.held && auth.expiry(auth.held) > Date.now() + 30_000 ? auth.held : null),
  // what the ID token says (its payload is UTF-8: names with ä or ö must survive)
  claims(t) {
    try {
      const bytes = Uint8Array.from(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
      return JSON.parse(new TextDecoder().decode(bytes)) || {}
    } catch {
      return {}
    }
  },
  expiry: (t) => (Number(auth.claims(t).exp) || 0) * 1000,
  email: (t) => String(auth.claims(t).email || '').toLowerCase(),
  // the first name for "Welcome back" (this browser only; Sign out forgets it)
  remember(t) {
    try {
      localStorage.setItem('desq-was-signed-in', '1')
      const name = String(auth.claims(t).given_name || '')
      if (name) localStorage.setItem('desq-name', name)
    } catch {}
  },
  // until 22 Dec 2026 the token could also lie in localStorage and in a cookie: gone from browsers that still have it
  forgetOldToken() {
    try {
      localStorage.removeItem('desq-gid')
    } catch {}
    if (document.cookie.includes('desq_gid=')) document.cookie = 'desq_gid=; Path=/; Max-Age=0; SameSite=Lax'
  },
  // trades the Google ID token for the Worker's session cookie; true when the browser has one
  async startSession(t) {
    auth.held = t
    for (let i = 0; i < 3; i++) {
      if (i) await new Promise((resolve) => setTimeout(resolve, i * 700))
      try {
        const res = await fetch(BASE + '/api/session', { method: 'POST', headers: { Authorization: 'Bearer ' + t } })
        const data = await res.json().catch(() => ({}))
        if (res.ok && data.ok === true) {
          auth.held = null // the session has taken over
          return true
        }
        if (res.status < 500 && res.status !== 429) break
      } catch {}
    }
    return false
  },
  async init() {
    if (auth.initialized || !state.config?.googleClientId) return
    await loadGsi()
    google.accounts.id.initialize({
      client_id: state.config.googleClientId,
      auto_select: true,
      use_fedcm_for_prompt: true,
      itp_support: true,
      cancel_on_tap_outside: false,
      callback: (r) => auth.onCredential(r.credential),
    })
    auth.initialized = true
  },
  async onCredential(t) {
    const before = state.config?.account
    auth.remember(t)
    const started = await auth.startSession(t)
    auth.waiting.splice(0).forEach((resolve) => resolve(t))
    // the same account again, its notebook still to be made: on to the steps
    if (state.joining && before === auth.email(t) && Account.isOpen()) return Account.open({ step: 'who' })
    // first sign-in, or another account: start again with that notebook
    if (!before || before !== auth.email(t)) {
      if (!started) return toast('The sign-in did not go through. Try again.')
      if (state.dirty) flushSave().finally(() => location.reload())
      else location.reload()
    }
  },
  // a new ID token without a click if Google can give one (auto_select / One Tap); null if not
  async refresh() {
    // a Microsoft notebook: Google's quiet sign-in would open another one in its place
    if (!state.config?.googleClientId || byMicrosoft()) return null
    await auth.init()
    return new Promise((resolve) => {
      auth.waiting.push(resolve)
      const done = (v) => {
        const i = auth.waiting.indexOf(resolve)
        if (i >= 0) {
          auth.waiting.splice(i, 1)
          resolve(v)
        }
      }
      setTimeout(() => done(null), 15_000)
      try {
        google.accounts.id.prompt()
      } catch {
        done(null)
      }
    })
  },
  // everywhere: the sessions of this account on every device, not only this browser's
  async signOut({ everywhere = false } = {}) {
    if (everywhere) await api('POST', '/api/session/end-all')
    else await fetch(BASE + '/api/session/end', { method: 'POST' }).catch(() => {})
    auth.held = null
    await SlidesUi.forget()
    try {
      localStorage.removeItem('desq-was-signed-in')
      localStorage.removeItem('desq-signed-in-by')
      localStorage.removeItem('desq-name')
      forgetAll(localStorage)
      academy.forget()
      templates.forget()
    } catch {}
    try {
      google.accounts.id.disableAutoSelect()
    } catch {}
    location.reload()
  },
}

// the Terms of use (public/terms.html, set to '' to hide every Terms link)
const TERMS_URL = 'terms.html'
// the free gradings left today, for a visitor (the server counts them)
const quotaLine = (left) => `${left} of ${state.config?.freeGradesPerDay ?? left} free ${left === 1 ? 'grading' : 'gradings'} left today · step checks are unlimited`
// Signed out, the notebook works in this browser; "Sign in" opens the card (account.js). Until a new account has made
// its notebook (state.joining) the page works as a visitor's.
async function showSignIn(message) {
  $('#signin-box').classList.remove('hidden')
  if (message) {
    $('#signin-text').textContent = message
    openSignIn(message)
  }
}
const openSignIn = (message = '') => Account.open({ step: state.joining ? 'who' : 'signin', message })
// Google's own button: drawn by Google, in the card's place for it
async function googleButton(host) {
  if (!state.config?.googleClientId) {
    host.innerHTML = '<p class="muted small">Signing in with Google is part of the cloud version at www.desqlab.com. This copy keeps its notebook on this computer.</p>'
    return
  }
  try {
    await auth.init()
    if (!host.isConnected) return
    host.innerHTML = ''
    google.accounts.id.renderButton(host, { theme: document.documentElement.dataset.theme === 'dark' ? 'filled_black' : 'outline', size: 'large', text: 'continue_with', shape: 'pill', locale: 'en', width: Math.min(400, host.clientWidth || 320) })
  } catch (e) {
    host.textContent = 'Could not load Google sign-in: ' + e.message
  }
}
const OTHER_KEY = 'desq-other-account' // this tab: signed out by "Not you?", so the sign-in card opens again
function bindAccount() {
  Account.init({
    api,
    config: () => state.config || {},
    // the name is what Google said when this browser signed in (auth.remember)
    who: () => ({ name: pref('desq-name') || '', address: state.config?.user || '' }),
    hasConnector: () => Boolean(state.config?.connector),
    hasTutor: () => Boolean(state.config?.tutor && tutorOn()),
    googleButton,
    microsoft: goMicrosoft,
    pagesHere: async () => (state.member ? 0 : (await idb.all('tasks')).length),
    otherAccount: () => {
      try {
        sessionStorage.setItem(OTHER_KEY, '1')
      } catch {}
      auth.signOut()
    },
    // the card was closed before a notebook was made: nothing was kept, and the page goes on as a visitor's
    left: () => {
      if (state.joining) auth.signOut()
    },
    create: createNotebook,
    change: async (profile) => {
      await api('PUT', '/api/account', profile)
      applyProfile(profile)
    },
    connector: async () => {
      await loadConnector()
      return state.connector
    },
    copy: (text) => navigator.clipboard.writeText(text).then(() => true, () => false),
    driveState: () => ({ on: Boolean(drive.sync?.folderId && !drive.sync.disconnected) }),
    // resolves with what went wrong, if something did
    connectDrive: async () => {
      await driveSetup({ quick: true })
      return drive.error || (drive.sync?.folderId ? '' : 'no folder')
    },
    finished: ({ profile, start, own, from }) => {
      if (profile.role === 'teacher') setSpace('assembly')
      if (start === 'sample') return openSample()
      if (start === 'slides') {
        goHome()
        return SlidesUi.openPaste()
      }
      if (state.view === 'empty' || profile.role === 'teacher') goHome()
      tutorSync()
      if (own && tutor) return tutor.meet(own, from)
      toast('Your notebook is ready.')
    },
  })
}
// "Create my notebook": the server makes it, and this page becomes that notebook where it stands
async function createNotebook(profile, { bring }) {
  await api('POST', '/api/account', profile)
  const config = await patiently(() => api('GET', '/api/config'))
  if (state.dirty) await flushSave().catch(() => {})
  state.current = null
  state.dirty = false
  state.config = config
  startNotebook()
  if (bring) await moveIn().catch((e) => (console.error('move', e), offerMove()))
  await patiently(loadTasks)
  followHash()
}

// ---------------------------------------------------------------- helpers
const esc = (s) =>
  String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

const mathImg = (latex) => `<img class="m" alt="${esc(latex)}" src="${BASE}/math.svg?latex=${encodeURIComponent(latex)}">`

// text with $latex$ segments -> HTML with rendered formulas
function richText(s) {
  const parts = String(s ?? '').split(/(\$[^$]+\$)/g)
  return parts
    .map((p) => (p.startsWith('$') && p.endsWith('$') && p.length > 2 ? mathImg(p.slice(1, -1)) : esc(p)))
    .join('')
}

// one formatter each, made once: toLocaleDateString builds a new one on every call, which made redrawing the
// sidebar (every row has a date) a noticeable pause while typing on a slow machine
const DAY_FMT = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })
const TIME_FMT = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' })
function fmtDate(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return DAY_FMT.format(d) + ' ' + TIME_FMT.format(d)
}

function scoreClass(points, max) {
  if (points == null) return ''
  const r = points / (max || 12)
  return r >= 0.75 ? 'good' : r >= 0.45 ? 'mid' : 'low'
}

// Answer HTML -> ordered items: text, math (latex from alt), image, br (public/answer.js)
const extractItems = (html) => Answer.extractItems(html)

// ---------------------------------------------------------------- where the tasks live
// Signed in: on the server. Signed out on the cloud version: in this browser (IndexedDB).
const saveWait = () => window.desqSaveTimeout || 30000 // (a browser test sets a shorter one)
// a failure that passes by itself: no connection, no answer, a server that is starting or busy
const isPassing = (e) => e instanceof TypeError || ['no-answer', 'not-desq'].includes(e?.code) || e?.status >= 500 || e?.status === 429
const remoteStore = {
  kind: 'server',
  list: () => api('GET', '/api/tasks'),
  get: (id) => api('GET', `/api/tasks/${id}`),
  create: (body) => api('POST', '/api/tasks', body, false, { wait: 45000 }),
  createMany: (portion) => api('POST', '/api/tasks/many', portion, false, { wait: 90000 }), // the cloud's only
  update: (id, body) => api('PUT', `/api/tasks/${id}`, body, false, { wait: saveWait() }),
  repair: (id, body) => api('PUT', `/api/tasks/${id}?via=repair`, body),
  remove: (id) => api('DELETE', `/api/tasks/${id}`),
  // auto: the check that Grade makes for the grader by itself (not help, unlike Check steps)
  check: (id, items, partId, auto) => api('POST', `/api/tasks/${id}/check`, { items, partId, ...(auto ? { auto: true } : {}) }),
  // extra: { parts: [{ id, items, promptItems }], lang }
  grade: (id, items, promptItems, extra = {}) => api('POST', `/api/tasks/${id}/grade`, { items, promptItems, ...extra }),
  stopGrade: (id, run) => api('POST', `/api/tasks/${id}/grade/stop`, { run }), // called off: its result is not kept
  step: (id, lang) => api('POST', `/api/tasks/${id}/step`, { lang }), // one worked step (server/onestep.mjs)
  titles: (ids) => api('POST', '/api/titles', { ids }),
  translate: (id, from, partId) => api('POST', `/api/tasks/${id}/translate`, { from, partId }),
  guide: (t, to) => api('POST', `/api/tasks/${t.id}/guide`, { to }), // the marking guidelines in the other language
  // Lean (part C): body { action: statement | approve | run, partId, ... } -> { lean }
  lean: (id, body) => api('POST', `/api/tasks/${id}/lean`, body),
  leanStatus: () => api('GET', '/api/lean/status'),
  // Typeset (public/typeset.js): Claude's LaTeX of the saved answer, edits to it, and pdflatex
  typeset: (id, lang) => api('POST', `/api/tasks/${id}/typeset`, { lang }),
  saveTypeset: (id, latex, start = {}) => api('PUT', `/api/tasks/${id}/typeset`, { latex, ...start }),
  // at: { taskId, lang }, whose pictures the LaTeX may show (\dqpicture{N})
  compile: (latex, at = {}) => api('POST', '/api/typeset/compile', { latex, ...at }),
  // Slides (public/slides.js): { tex, look, only, handout, pages } -> pages as SVG and the PDF
  slides: (body) => api('POST', '/api/slides/compile', body, false, { wait: 150000 }),
  calc: (work) => api('POST', '/api/calc', work.before ? { ...work, before: Calc.nearest(work.before) } : work),
  listSets: () => api('GET', '/api/sets'),
  createSet: (body) => api('POST', '/api/sets', body),
  updateSet: (id, body) => api('PUT', `/api/sets/${id}`, body, false, { wait: saveWait() }),
  removeSet: (id) => api('DELETE', `/api/sets/${id}`),
  setTasks: (id, ops) => api('POST', `/api/sets/${id}/tasks`, ops),
  listVersions: (id) => api('GET', `/api/tasks/${id}/versions`),
  getVersion: (id, key) => api('GET', `/api/tasks/${id}/versions/${key}`),
  restoreVersion: (id, key) => api('POST', `/api/tasks/${id}/versions/${key}/restore`),
  listTrash: () => api('GET', '/api/trash'),
  restoreTask: (id) => api('POST', `/api/trash/tasks/${id}/restore`),
  restoreSet: (id) => api('POST', `/api/trash/sets/${id}/restore`),
  searchIndex: () => api('GET', '/api/search-index'),
  progressData: () => api('GET', '/api/progress-data'),
  // "Another way" (public/another.js): solved tasks with a quicker way. what: hint | later | found
  quicker: () => (state.config?.ways ? api('GET', '/api/ways') : []),
  quickerDo: (id, what, body = {}) => api('POST', `/api/ways/${id}/${what}`, body, false, { wait: 90000 }),
  progressTopics: (lang) => api('POST', '/api/progress/topics', { lang }),
  // a picture stored earlier (its name), as a blob
  async picture(name) {
    const res = await fetch(`${BASE}/images/${name}`, { headers: auth.token() ? { Authorization: 'Bearer ' + auth.token() } : {} })
    if (!res.ok) throw new Error('picture ' + res.status)
    return res.blob()
  },
  async pasteImage(file) {
    const headers = { 'Content-Type': file.type }
    if (auth.token()) headers.Authorization = 'Bearer ' + auth.token()
    const res = await fetch(BASE + '/api/images', { method: 'POST', headers, body: file, signal: AbortSignal.timeout?.(60000) }).catch(() => null)
    const out = (await res?.json().catch(() => null)) || {}
    if (!out.src) throw new Error(out.error || 'The picture could not be saved. Check the connection and add it again.')
    return BASE + out.src
  },
}

const idb = {
  db: null,
  open() {
    return (idb.db ||= new Promise((resolve, reject) => {
      const r = indexedDB.open(state.sample ? 'desq-sample' : 'desq', 3)
      r.onupgradeneeded = () => {
        for (const n of ['tasks', 'trash', 'moved', 'sets', 'setTrash', 'movedSets']) {
          if (!r.result.objectStoreNames.contains(n)) r.result.createObjectStore(n, { keyPath: 'id' })
        }
        // version history (versions.js): one record per version, keyed [taskId, key]
        if (!r.result.objectStoreNames.contains('history')) r.result.createObjectStore('history', { keyPath: ['taskId', 'key'] })
      }
      r.onsuccess = () => {
        // a newer Desq in another tab upgrades the database, or the browser closes it: the next use opens it again
        r.result.onversionchange = () => {
          r.result.close()
          idb.db = null
        }
        r.result.onclose = () => (idb.db = null)
        resolve(r.result)
      }
      r.onerror = () => {
        idb.db = null // asked again the next time, not refused for good
        reject(r.error)
      }
    }))
  },
  async run(name, mode, fn) {
    let tx
    try {
      tx = (await idb.open()).transaction(name, mode)
    } catch (e) {
      if (e?.name !== 'InvalidStateError') throw e
      idb.db = null // the database was closed under this page
      tx = (await idb.open()).transaction(name, mode)
    }
    return new Promise((resolve, reject) => {
      let failed = null
      const req = fn(tx.objectStore(name), (e) => {
        failed = e
        tx.abort()
      })
      tx.oncomplete = () => resolve(req instanceof IDBRequest ? req.result : req?.value)
      tx.onerror = () => reject(tx.error)
      // a full disk ends the write with "abort" and no "error": without this it would seem to go on for ever
      tx.onabort = () => reject(failed || (tx.error?.name === 'QuotaExceededError' ? new Error('this browser has no room left for Desq') : tx.error) || new Error('the browser stopped the save'))
    })
  },
  // read one object, change it and write it back in one go, so two changes at the same moment both hold. fn changes the
  // object in place (nothing is written when it returns false) and must not wait for anything. Gives the object back.
  change: (name, id, fn) =>
    idb.run(name, 'readwrite', (os, fail) => {
      const out = { value: undefined }
      const g = os.get(id)
      g.onsuccess = () => {
        try {
          if (!g.result) throw new Error('Not found')
          out.value = g.result
          if (fn(g.result) !== false) os.put(g.result)
        } catch (e) {
          fail(e)
        }
      }
      return out
    }),
  all: (name) => idb.run(name, 'readonly', (os) => os.getAll()),
  get: (name, id) => idb.run(name, 'readonly', (os) => os.get(id)),
  put: (name, v) => idb.run(name, 'readwrite', (os) => os.put(v)),
  del: (name, id) => idb.run(name, 'readwrite', (os) => os.delete(id)),
  range: (name, lo, hi) => idb.run(name, 'readonly', (os) => os.getAll(IDBKeyRange.bound(lo, hi))),
}

// the versions of a task in this browser, oldest first
const localVersions = async (id) => (await idb.range('history', [id, ''], [id, '\uffff'])).sort((a, b) => a.key.localeCompare(b.key))
async function recordLocalVersion(task, prev, via, fork = false) {
  try {
    const stored = await localVersions(task.id)
    const { writes } = await Versions.planSave({ latest: stored.at(-1) || null, prev, task, via, fork })
    for (const w of writes) await idb.put('history', { taskId: task.id, ...w })
    if (writes.length) {
      const keys = new Set([...stored.map((v) => v.key), ...writes.map((w) => w.key)])
      for (const k of Versions.pruneKeys(keys)) await idb.del('history', [task.id, k])
    }
  } catch (e) {
    console.error('version history', e)
  }
}

function taskSummary(t) {
  const last = (t.gradings || []).at(-1)
  const steps = t.lastCheck?.results || []
  return {
    id: t.id, title: t.title, subject: t.subject, source: t.source, maxPoints: t.maxPoints,
    updatedAt: t.updatedAt, createdAt: t.createdAt,
    lastScore: last ? last.result.points : null,
    gradedAt: last ? last.at : null,
    stepErrors: steps.filter((r) => r.status === 'error').length,
    stepWarnings: steps.filter((r) => r.status === 'warn').length,
    setId: t.setId || undefined,
    copyOf: t.copyOf || undefined,
    ...Sets.taskStatus(t),
  }
}

const EDITABLE = ['title', 'subject', 'source', 'maxPoints', 'promptHtml', 'promptHtmlFi', 'guidelines', 'answerHtml', 'answerText', 'parts', 'packRef', 'skills', 'tools', 'originKind', 'assigned', 'training', 'help', 'moveOn', 'doc', 'deck']
const randomHex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('')

// a visitor's pictures live in the task as data: URLs: [{ n, data }] for pdflatex (only those the LaTeX asks for)
function browserPictures(task, lang, latex) {
  const used = latex == null ? null : new Set(Typeset.picturesUsed(latex))
  return Typeset.picturesOf(task, lang)
    .map((src, i) => ({ n: i + 1, data: String(src).match(/^data:image\/(?:png|jpeg);base64,(.*)$/)?.[1] }))
    .filter((p) => p.data && (!used || used.has(p.n)))
}

// a task leaves a set of the browser's notebook (which may be gone itself)
const leaveLocalSet = (setId, id) =>
  idb.change('sets', setId, (s) => {
    s.taskIds = (s.taskIds || []).filter((x) => x !== id)
    s.updatedAt = new Date().toISOString()
  }).catch(() => {})
// task.setId follows the set: only where it still says what is expected
const setLocalSetId = (id, from, to) =>
  idb.change('tasks', id, (t) => {
    if (from !== undefined && t.setId !== from) return false
    if (to) t.setId = to
    else delete t.setId
  }).catch(() => {})
const browserStore = {
  kind: 'browser',
  async list() {
    return (await idb.all('tasks')).map(taskSummary).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
  },
  async get(id) {
    const t = await idb.get('tasks', id)
    if (!t) throw new Error('Not found')
    return t
  },
  async create(body) {
    const now = new Date().toISOString()
    const t = {
      id: Sets.newId(now), title: body.title || 'Untitled task',
      subject: body.subject || 'Mathematics (long)', source: body.source || '', maxPoints: body.maxPoints ?? 12,
      promptHtml: body.promptHtml || '', promptHtmlFi: body.promptHtmlFi || '', guidelines: body.guidelines || '',
      answerHtml: '', answerText: '', createdAt: now, updatedAt: now, lastCheck: null, gradings: [],
    }
    if (body.parts) Sets.applyTaskEdit(t, { parts: body.parts }, ['parts'])
    Sets.creationFields(t, body)
    await idb.put('tasks', t)
    if (body.setId && (await idb.get('sets', body.setId))) {
      await browserStore.setTasks(body.setId, { add: [t.id], index: body.index })
      t.setId = body.setId
    }
    return t
  },
  async update(id, body, via = 'edit') {
    let prev = null
    let refused = null
    const t = await idb.change('tasks', id, (t) => {
      prev = structuredClone(t)
      Sets.applyTaskEdit(t, via === 'repair' ? body : keepOpened(t, body), EDITABLE)
      t.updatedAt = via === 'repair' ? DrillRepair.repairStamp(prev.updatedAt) : new Date().toISOString()
      refused = 'gradingMode' in body ? Sets.modeChange(t, body.gradingMode) : null
    })
    await recordLocalVersion(t, prev, via, Versions.isFork(prev, body))
    return { ok: true, updatedAt: t.updatedAt, gradingMode: t.gradingMode || 'drill', leanState: Sets.leanState(t), ...(refused && !refused.ok ? { refused: refused.error } : {}) }
  },
  repair: (id, body) => browserStore.update(id, body, 'repair'),
  async remove(id) {
    const t = await browserStore.get(id)
    await idb.put('trash', { ...t, deletedAt: new Date().toISOString() })
    await idb.del('tasks', id)
    if (t.setId) await leaveLocalSet(t.setId, id)
  },
  async listSets() {
    return (await idb.all('sets')).sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''))
  },
  async createSet(body) {
    let set = Sets.newSet({ ...body, id: undefined })
    await idb.put('sets', set)
    if (Array.isArray(body.taskIds) && body.taskIds.length) set = await browserStore.setTasks(set.id, { add: body.taskIds })
    return set
  },
  async updateSet(id, body) {
    return idb.change('sets', id, (set) => {
      const next = Sets.updateSet(set, body)
      for (const k of Object.keys(set)) if (!(k in next)) delete set[k]
      Object.assign(set, next)
    })
  },
  async removeSet(id) {
    const set = await idb.get('sets', id)
    if (!set) return
    for (const tid of set.taskIds || []) await setLocalSetId(tid, id, null)
    await idb.put('setTrash', { ...set, deletedAt: new Date().toISOString() })
    await idb.del('sets', id)
  },
  async listVersions(id) {
    return (await localVersions(id)).reverse().map(({ fields, hash, taskId, ...v }) => v)
  },
  async getVersion(id, key) {
    const v = await idb.get('history', [id, key])
    if (!v) throw new Error('Not found')
    return v
  },
  async restoreVersion(id, key) {
    const v = await browserStore.getVersion(id, key)
    let prev = null
    const t = await idb.change('tasks', id, (t) => {
      prev = structuredClone(t)
      Sets.applyTaskEdit(t, { ...v.fields, parts: v.fields.parts || [] }, Versions.FIELDS)
      t.updatedAt = new Date().toISOString()
    })
    await recordLocalVersion(t, prev, 'restore')
    return t
  },
  searchIndex: async () => (await idb.all('tasks')).map(Search.searchDoc),
  progressData: async () => (await idb.all('tasks')).map(Progress.progressDoc),
  progressTopics: null, // grouping by topic needs Claude: signed-in notebooks only
  async listTrash() {
    const newest = (a, b) => (b.deletedAt || '').localeCompare(a.deletedAt || '')
    const tasks = (await idb.all('trash')).map((t) => ({ id: t.id, title: t.title || 'Untitled', subject: t.subject || '', setId: t.setId, deletedAt: t.deletedAt || t.updatedAt || '' }))
    const sets = (await idb.all('setTrash')).map((x) => ({ id: x.id, title: x.title || 'Untitled', course: x.course || '', subject: x.subject || '', taskCount: (x.taskIds || []).length, deletedAt: x.deletedAt || x.updatedAt || '' }))
    return { tasks: tasks.sort(newest), sets: sets.sort(newest) }
  },
  async restoreTask(id) {
    const t = await idb.get('trash', id)
    if (!t) throw new Error('Not found')
    if (await idb.get('tasks', id)) throw new Error('A task with this id is already in the notebook.')
    const { deletedAt, setId, ...task } = t
    task.updatedAt = new Date().toISOString()
    await idb.put('tasks', task)
    await idb.del('trash', id)
    let set = setId ? await idb.get('sets', setId) : null
    if (set) set = await browserStore.setTasks(set.id, { add: [id] })
    else if (setId) {
      const ts = await idb.get('setTrash', setId)
      if (ts && !(ts.taskIds || []).includes(id)) await idb.put('setTrash', { ...ts, taskIds: [...(ts.taskIds || []), id] })
    }
    return { ok: true, task: { id, title: task.title, setId: set?.id }, set: set ? { id: set.id, title: set.title } : null }
  },
  async restoreSet(id) {
    const x = await idb.get('setTrash', id)
    if (!x) throw new Error('Not found')
    if (await idb.get('sets', id)) throw new Error('A set with this id is already in the notebook.')
    const { deletedAt, ...set } = x
    const ids = set.taskIds || []
    let next = { ...set, taskIds: [], updatedAt: new Date().toISOString() }
    await idb.put('sets', next)
    await idb.del('setTrash', id)
    const back = []
    for (const tid of ids) {
      const t = await idb.get('tasks', tid)
      if (t && !t.setId) back.push(tid)
    }
    if (back.length) next = await browserStore.setTasks(id, { add: back })
    return { ok: true, set: next, tasks: back.length, left: ids.length - back.length }
  },
  // add, remove or reorder; tasks that join leave their old set, and task.setId follows (as on the server)
  async setTasks(id, ops) {
    const now = new Date().toISOString()
    const known = new Set((await idb.run('tasks', 'readonly', (os) => os.getAllKeys())).map(String))
    let added = []
    let removed = []
    const next = await idb.change('sets', id, (set) => {
      const out = Sets.setTaskOps(set, ops)
      added = out.added.filter((x) => known.has(x))
      removed = out.removed
      set.taskIds = out.set.taskIds.filter((x) => known.has(x) || !out.added.includes(x))
      set.updatedAt = now
    })
    for (const tid of added) {
      const old = (await idb.get('tasks', tid))?.setId
      if (old && old !== id) await leaveLocalSet(old, tid)
      await setLocalSetId(tid, undefined, id)
    }
    for (const tid of removed) await setLocalSetId(tid, id, null)
    return next
  },
  async check(id, items, partId, auto) {
    const t0 = await browserStore.get(id)
    const set0 = t0.setId ? await idb.get('sets', t0.setId) : null
    if (Sets.checksLocked(t0, set0)) throw new Error('Scored task: step checks open after the official grading.')
    const out = await api('POST', '/api/public/check', { items, physics: CalcRule.isPhysics(t0) })
    const check = { at: new Date().toISOString(), items, results: out.results || [] }
    await idb.change('tasks', id, (t) => {
      const part = partId ? (t.parts || []).find((p) => p.id === partId) : null
      Learning.settleHelp(t)
      if (part) part.lastCheck = check
      else t.lastCheck = check
      if (!auto) Learning.markHelp(t, 'steps', check.at) // Check steps before the first try is help
    })
    return check
  },
  stopGrade: async (id, run) => void calledOff.add(run),
  async grade(id, items, promptItems, extra = {}) {
    const t0 = await browserStore.get(id)
    const set = t0.setId ? await idb.get('sets', t0.setId) : null
    if (Sets.gradingWaits(set)) throw new Error(Sets.GRADING_WAITS)
    const { title, subject, source, maxPoints, guidelines } = t0
    const parts = Sets.gradeParts(t0, extra.parts)
    // a grading runs on the saved answer only: what was sent must hold the formulas of what is stored
    if (!Answer.sentMatchesSaved(t0, items, parts)) throw Object.assign(new Error(Answer.NOT_SAVED), { code: 'answer-not-saved' })
    const version = { key: (await localVersions(id)).at(-1)?.key || null, at: t0.updatedAt }
    // a scored task's step checks wait for the official grading: the grader still gets one, made here
    const checkHere = Sets.checksLocked(t0, set)
    if (checkHere) {
      const run = async (list) => (list.some((i) => i.kind === 'math') ? { at: new Date().toISOString(), items: list, results: (await api('POST', '/api/public/check', { items: list, physics: CalcRule.isPhysics(t0) })).results || [] } : null)
      if (parts) for (const p of parts) p.lastCheck = (await run(p.items)) || p.lastCheck
      else t0.lastCheck = (await run(items)) || t0.lastCheck
    }
    const r = await api('POST', '/api/public/grade', {
      task: {
        title, subject, source, maxPoints, guidelines, mechanical: Learning.isMechanical(t0, set), toolUse: CalcRule.toolUse(t0, { set }), lastCheck: t0.lastCheck, leanSummary: parts ? '' : Sets.taskLeanSummary(t0, items),
        parts: parts?.map((p) => ({ label: p.label, maxPoints: p.maxPoints, lastCheck: p.lastCheck, leanSummary: p.leanSummary })),
      },
      items, promptItems, lang: extra.lang, context: extra.context,
      parts: parts?.map((p) => ({ items: p.items, promptItems: p.promptItems })),
    })
    if (typeof r.freeLeft === 'number') $('#model-line').textContent = quotaLine(r.freeLeft)
    if (calledOff.delete(extra.run)) return { stopped: true }
    let entry
    const t = await idb.change('tasks', id, (t) => {
      if (checkHere) {
        t.lastCheck = t0.lastCheck
        for (const p of t.parts || []) p.lastCheck = parts?.find((x) => x.id === p.id)?.lastCheck ?? p.lastCheck
      }
      entry = Sets.recordGrading(t, { model: r.model, usage: r.usage, result: r.result, lang: extra.lang, version }, set, r.at, t0)
      if (r.guidelines && sealedRef(t.guidelines)) t.guidelines = r.guidelines
    })
    entry.after = {
      ...(r.guidelines ? { guidelines: r.guidelines } : {}),
      officialGrade: t.officialGrade || null, firstTry: t.firstTry || null, mode: Sets.effectiveMode(t, set), lastCheck: t.lastCheck || null,
      partChecks: (t.parts || []).map((p) => ({ id: p.id, lastCheck: p.lastCheck || null })),
    }
    return entry
  },
  translate: () => Promise.reject(new Error('Translation is only available to the notebook owner.')),
  // signed out: a ready-made task's only, which the server has itself; no text is sent
  guide: (t, to) => (t.packRef ? api('POST', '/api/public/guide', { ref: t.packRef, text: t.guidelines, to }) : Promise.resolve({ texts: {} })),
  // Typeset without signing in: the browser sends its task as typeset input and keeps the LaTeX
  async typeset(id, lang) {
    const t0 = await browserStore.get(id)
    const r = await api('POST', '/api/public/typeset', { input: Typeset.typesetInput(t0, lang), pictures: browserPictures(t0, lang) })
    const t = await idb.change('tasks', id, (t) => {
      t.typeset = { latex: r.latex, stamp: Typeset.stampOf(t0, lang), lang, at: r.at, model: r.model, edited: false }
    })
    if (typeof r.freeLeft === 'number') state.freeTypesetsLeft = r.freeLeft
    return { typeset: t.typeset, compiled: r.compiled }
  },
  async saveTypeset(id, latex, start = {}) {
    const now = new Date().toISOString()
    const t = await idb.change('tasks', id, (t) => {
      t.typeset = { ...(t.typeset || { stamp: start.stamp || '', lang: start.lang || 'en', at: now, model: 'plain layout (no AI)' }), latex, edited: true, editedAt: now }
    })
    return { typeset: t.typeset }
  },
  async compile(latex, at = {}) {
    const t = at.taskId ? await idb.get('tasks', at.taskId) : null
    return api('POST', '/api/public/compile', { latex, pictures: t ? browserPictures(t, at.lang, latex) : [] })
  },
  slides: (body) => api('POST', '/api/public/slides', body, false, { wait: 150000 }),
  calc: (work) => api('POST', '/api/public/calc', work),
  // Lean without signing in: the server keeps nothing, the task's Lean statement and results stay in this browser
  async lean(id, body) {
    const t0 = await browserStore.get(id)
    const target = (t) => (body.partId ? (t.parts || []).find((p) => p.id === body.partId) : t)
    const x = target(t0)
    if (!x) throw new Error('not found')
    if (body.action === 'run') {
      const set = t0.setId ? await idb.get('sets', t0.setId) : null
      if (Sets.checksLocked(t0, set)) throw new Error('Scored task: Lean opens after the official grading, like the step checks.')
    }
    const r = await api('POST', '/api/public/lean', { ...body, lean: x.lean || null })
    await idb.change('tasks', id, (t) => {
      const y = target(t)
      if (!y) throw new Error('not found')
      if (body.action !== 'statement' && y.lean?.statement !== x.lean?.statement) throw new Error('The Lean statement changed meanwhile. Approve it again.')
      if (body.action === 'run' && !y.lean?.approvedAt) throw new Error('The task statement was edited meanwhile: approve the Lean statement again.')
      y.lean = r.lean
    })
    if (typeof r.freeLeft === 'number') $('#model-line').textContent = quotaLine(r.freeLeft)
    return { lean: r.lean }
  },
  leanStatus: () => api('POST', '/api/public/lean', { action: 'status' }),
  // pasted images stay inside the task as data: URLs
  pasteImage: (file) =>
    new Promise((resolve, reject) => {
      const fr = new FileReader()
      fr.onload = () => resolve(fr.result)
      fr.onerror = () => reject(fr.error)
      fr.readAsDataURL(file)
    }),
}

let store = remoteStore
window.desqStore = { idb } // for the browser tests

// tasks written in this browser while signed out move into the account: with the first notebook (public/account.js), or
// later from the line in the sidebar. How many went.
async function moveIn() {
  const local = await idb.all('tasks')
  const localSets = await idb.all('sets')
  if (!local.length) return 0
  // source: 'browser' = this notebook's own pages moving in, not an import to show in Today's activity
  // The sets first, then a hundred tasks at a time: cut short, what has moved is not sent again.
  await api('POST', '/api/import', { tasks: [], sets: localSets, source: 'browser' })
  for (let i = 0; i < local.length; i += 100) {
    const some = local.slice(i, i + 100)
    await api('POST', '/api/import', { tasks: some, source: 'browser' })
    for (const t of some) {
      await idb.put('moved', t)
      await idb.del('tasks', t.id)
    }
  }
  for (const s of localSets) {
    await idb.put('movedSets', s)
    await idb.del('sets', s.id)
  }
  return local.length
}
async function offerMove() {
  const n = (await idb.all('tasks').catch(() => [])).length
  if (!n) return
  const el = $('#move-box')
  el.classList.remove('hidden')
  el.innerHTML = `${n} ${n === 1 ? 'task' : 'tasks'} saved in this browser · <a href="#" id="move-tasks">Move to my account</a>`
  $('#move-tasks').onclick = async (e) => {
    e.preventDefault()
    el.textContent = 'Moving…'
    try {
      const moved = await moveIn()
      el.textContent = `Moved ${moved} ${moved === 1 ? 'task' : 'tasks'} to your account.`
      await loadTasks()
    } catch (err) {
      el.textContent = 'Could not move the tasks: ' + err.message
    }
  }
}

// ---------------------------------------------------------------- sidebar

// two separate spaces with their own colour: physics tasks in one, everything else in mathematics
const SPACES = {
  math: { logo: '∂', defaultSubject: 'Mathematics (long)' },
  physics: { logo: 'ħ', defaultSubject: 'Physics' },
  // Assembly: documents (public/assembly.js). A document is a task whose subject is "Document".
  assembly: { logo: '¶', defaultSubject: Assembly.SUBJECT },
}
const spaceOf = (subject) => (subject === 'Physics' ? 'physics' : subject === Assembly.SUBJECT ? 'assembly' : 'math')
const inAssembly = () => state.space === 'assembly'
const docOpen = () => Boolean(state.current && Assembly.isDoc(state.current) && state.view === 'task')

// The recolour of a space switch is instant: with every colour in transition, Safari and Firefox drop most frames.
function swapInstantly(change) {
  const root = document.documentElement
  root.classList.add('space-swap')
  change()
  getComputedStyle(document.body).color // apply the new colours while transitions are off
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('space-swap')))
}
function setSpace(space) {
  if (!SPACES[space]) space = 'math'
  state.space = space
  if (document.body.dataset.space === space) document.body.dataset.space = space
  else swapInstantly(() => (document.body.dataset.space = space))
  tintBrowserBar()
  $('#space-now').textContent = `Home. Space: ${SPACE_NAME[space]}`
  applySpaceLabels()
  followFloat()
  document.querySelectorAll('.spaces button[data-space]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.space === space)))
  try {
    localStorage.setItem('desq-space', space)
  } catch {}
  if (formulasOpen()) renderFormulas()
}

// A formula image that fails to load (the renderer was restarting) quietly tries again until it comes back:
// the same src is fetched in the background with growing pauses, then the image is pointed at it once more.
function healFormulaImages() {
  const waiting = new Map() // src -> images
  const retry = async (src) => {
    for (let wait = 1500; wait < 120000; wait = Math.round(wait * 1.8)) {
      await new Promise((r) => setTimeout(r, wait))
      const ok = await fetch(src, { cache: 'reload' }).then((r) => r.ok, () => false)
      if (!ok) continue
      for (const img of waiting.get(src) || []) {
        if (img.getAttribute('src') !== src) continue
        img.removeAttribute('src')
        img.setAttribute('src', src)
      }
      break
    }
    waiting.delete(src)
  }
  // meanwhile the formula shows as its LaTeX in a quiet chip (style.css img.math-failed), not as a broken image
  document.addEventListener(
    'load',
    (e) => {
      if (e.target instanceof HTMLImageElement && e.target.classList.contains('math-failed')) e.target.classList.remove('math-failed')
    },
    true,
  )
  document.addEventListener(
    'error',
    (e) => {
      const img = e.target
      if (!(img instanceof HTMLImageElement) || !/math\.svg\?/.test(img.getAttribute('src') || '')) return
      img.classList.add('math-failed')
      const src = img.getAttribute('src')
      if (waiting.has(src)) return void waiting.get(src).add(img)
      waiting.set(src, new Set([img]))
      retry(src)
    },
    true,
  )
}

// the start page (the lobbies home): the logo and name lead there
function goHome() {
  closeTask()
  if (isPhone()) setSidebar(false)
}

function initialSpace() {
  try {
    return localStorage.getItem('desq-space') || 'math'
  } catch {
    return 'math'
  }
}

// A list that did not come is asked for once more, and then the load fails as a whole: an empty list of sets in its place
// would show the notebook without its sets, and the lobbies would then be added a second time.
let loadTurn = 0
let loadShown = 0
async function loadTasks() {
  const turn = ++loadTurn
  const list = (fn) => fn().catch((e) => (isPassing(e) ? new Promise((r) => setTimeout(r, 700)).then(fn) : Promise.reject(e)))
  const [tasks, sets] = await Promise.all([list(() => store.list()), list(() => store.listSets())])
  if (turn < loadShown) return // a newer list is here already
  loadShown = turn
  // another way at a task (public/ways.js) is no row of its own: it is reached from its first way, and stands in the
  // same set. Without its first one (moved to the trash) it is a task like the others.
  const byId = new Map(tasks.map((t) => [t.id, t]))
  const isWay = (t) => Boolean(t.way && byId.has(t.copyOf))
  state.ways = tasks.filter(isWay)
  for (const t of state.ways) t.setId = byId.get(t.copyOf).setId
  state.tasks = tasks.filter((t) => !isWay(t))
  state.sets = sets
  // mechanical drills (level m, by packRef or set) are counted apart everywhere (public/learning.js)
  for (const t of tasks) t.mechanical = Learning.isMechanical(t, setOf(t)) || undefined
  for (const id of [...state.selected]) if (!tasks.some((t) => t.id === id)) state.selected.delete(id)
  redrawTasks()
  tickExam() // a running exam's timer (also one started in another tab)
  scheduleTitles()
  if (!state.quicker) loadQuicker()
}
// everything on the page that shows the notebook's tasks
function redrawTasks() {
  tutorSync()
  renderList()
  renderCourseList()
  if (state.current) {
    renderSetNav()
    renderWays()
    renderTaskSetSelect()
    renderScoreLine()
    renderTaskHead()
    updateCheckButtons()
  }
  redrawPage()
  if (drive.sync) renderDrive() // the conflict count comes from the task list
}
// the page that is open, when it counts the tasks that are done
function redrawPage() {
  if (state.setView) renderSetView()
  if (state.lobbyView) renderLobbyView()
  else if (state.view === 'empty') renderHome()
  else if (state.lobbiesView) renderLobbies()
  else if (state.examsView) renderExams()
  else if (state.view === 'academy') academy.render()
  else if (state.view === 'profile') void renderProfile()
}

// ---- a task's title in the language of the page (public/titles.js)
// (a second way at a task carries the name of its first one)
const nameOf = (t) => titleIn((t?.way && state.tasks.find((x) => x.id === t.copyOf)) || t, contentLang(state.lang))
// Titles that exist in one language only (a task from the Inbox, a new or renamed one) are made in both by Claude, for
// the owner: a few seconds after the tasks are loaded or a title is saved, behind everything else.
const titling = { timer: null, on: false, tried: new Set() }
function scheduleTitles(delay = 4000) {
  clearTimeout(titling.timer)
  if (state.config?.canTranslate) titling.timer = setTimeout(makeTitles, delay)
}
async function makeTitles() {
  if (titling.on) return
  titling.on = true
  let changed = false
  try {
    for (;;) {
      const key = (t) => `${t.id} ${t.title}`
      // not the one being written now, nor one whose edits are not saved yet
      const rows = state.tasks.filter((t) => needsTitles(t) && !titling.tried.has(key(t)) && !unsavedTask(t.id) && !(state.edit && state.current?.id === t.id)).slice(0, 40)
      if (!rows.length) break
      for (const t of rows) titling.tried.add(key(t))
      const { titles } = await store.titles(rows.map((t) => t.id))
      for (const [id, x] of Object.entries(titles || {})) {
        for (const t of [rowOf(id), state.current?.id === id ? state.current : null]) if (t) t.titles = x
        changed = true
      }
    }
  } catch (e) {
    console.error('titles', e) // tried again with the next visit
  } finally {
    titling.on = false
  }
  if (changed) renderNames()
}
// the titles changed, or the language they are shown in
function renderNames() {
  redrawTasks()
  showTitles()
  renderCrumb()
}

// the sidebar with nothing to show: say why, and what to do next
function emptyList(narrowed) {
  const space = SPACE_NAME[state.space]
  if (inAssembly()) {
    if (narrowed) return `<li class="empty-state"><strong>${state.query.trim() ? `Nothing matches “${esc(state.query.trim())}” in Assembly.` : 'No documents here.'}</strong><span>Try another word, or <button type="button" class="link-btn" data-empty="clear">clear the search</button>.</span></li>`
    return '<li class="empty-state"><strong>No documents yet.</strong><span>New document opens a blank page; the Assembly home has templates to start from.</span></li>'
  }
  if (state.course) {
    return `<li class="empty-state"><strong>No sets in the course ${esc(state.course)} here.</strong><span>Make one with New set, or <button type="button" class="link-btn" data-empty="courses">show all courses</button>.</span></li>`
  }
  if (state.assigned && !state.query.trim()) {
    return '<li class="empty-state"><strong>Nothing assigned here.</strong><span><button type="button" class="link-btn" data-empty="assigned">Show all tasks</button></span></li>'
  }
  if (narrowed) {
    return `<li class="empty-state"><strong>Nothing matches “${esc(state.query.trim())}” in ${esc(space)}.</strong><span>Try another word, or <button type="button" class="link-btn" data-empty="clear">clear the search</button>.</span></li>`
  }
  const drive = !$('#drive-open').classList.contains('hidden')
  if (!state.member) return `<li class="empty-state"><strong>No ${esc(space.toLowerCase())} pages in this browser yet.</strong><span>New page opens a blank one; a ready task on Start opens straight in the editor.</span></li>`
  return `<li class="empty-state"><strong>No ${esc(space.toLowerCase())} tasks yet.</strong><span>Press New task to write or paste one${drive ? ', or Open from Google Drive to make tasks from a file' : ''}. New set groups tasks into a course session or a mock exam.</span></li>`
}

// My notebook: pressing a row opens or closes it, and its count rolls up on hover to give its place to a symbol that
// goes there. A lobby and its topics carry the mark of Lobbies in the navigation, a set the mark of a list.
const LOBBY_MARK = 'M3.5 2.5h2.5a1 1 0 0 1 1 1v2.5a1 1 0 0 1-1 1H3.5a1 1 0 0 1-1-1V3.5a1 1 0 0 1 1-1zM10 2.5h2.5a1 1 0 0 1 1 1v2.5a1 1 0 0 1-1 1H10a1 1 0 0 1-1-1V3.5a1 1 0 0 1 1-1zM3.5 9h2.5a1 1 0 0 1 1 1v2.5a1 1 0 0 1-1 1H3.5a1 1 0 0 1-1-1V10a1 1 0 0 1 1-1zM10 9h2.5a1 1 0 0 1 1 1v2.5a1 1 0 0 1-1 1H10a1 1 0 0 1-1-1V10a1 1 0 0 1 1-1z'
const rowRoll = (label, d, count) =>
  `<span class="s-roll">${count ? `<span class="s-meta">${count}</span>` : ''}<button type="button" class="s-go" aria-label="${label}" title="${label}"><svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="${d}"/></svg></button></span>`
const rowKey = (li) => li.dataset.id || li.dataset.set || li.dataset.lobbyNode || li.className.replace(/ ?\b(hov|active)\b/g, '')
function goRow(li) {
  if (li.dataset.set) return enterSet(li.dataset.set)
  const [lid, tid] = li.dataset.lobbyNode.split('/')
  return enterTopic(lid, tid)
}
function pressRow(li) {
  const caret = li.querySelector('.caret')
  // a search keeps every section open, and the narrow icon column has nothing to unfold: there the row goes to its place
  if (!li.classList.contains('own-node') && (state.query.trim() || state.assigned || state.training || !caret.offsetParent)) return goRow(li)
  toggleTree(caret.dataset.treeToggle, caret.dataset.open === '1')
}

function renderList() {
  warmLobbies()
  // the list is redrawn as a whole: a row that had the focus gets it back (else the next Tab starts at the top)
  const had = document.activeElement?.closest?.('#task-list li')
  const onPart = ['.caret', '.s-go'].find((c) => had && document.activeElement.matches(c))
  // the row under the pointer stays rolled over to its symbol (.hov, until the pointer moves and :hover takes over)
  const under = $('#task-list').querySelector('li:is(.tree-head, .set-head):is(:hover, .hov)')
  const refocus = had && (had.dataset.id ? `li[data-id="${had.dataset.id}"]` : had.dataset.set ? `li[data-set="${had.dataset.set}"]` : had.dataset.lobbyNode ? `li[data-lobby-node="${had.dataset.lobbyNode}"]` : had.classList.contains('own-node') ? 'li.own-node' : null)
  const inSpace = state.tasks.filter((t) => spaceOf(t.subject) === state.space)
  renderCourseFilter()
  renderMarkFilter('assigned', assignedOf(inSpace).length)
  renderMarkFilter('training', inSpace.filter(isTraining).length)
  const q = state.query.toLowerCase()
  // the title, or the content once the search index is here (search.js)
  const terms = Search.parseQuery(state.query)
  const inContent = (t) => {
    const d = searchUi.docs?.get(t.id)
    return Boolean(d && terms.length && Search.hasAll(guideSafe(d, t), terms))
  }
  const match = (t) => (!state.assigned || t.assigned) && (!state.training || isTraining(t)) && (!q || `${t.title} ${nameOf(t)} ${t.source}`.toLowerCase().includes(q) || inContent(t))
  const all = $('#search-all')
  all.classList.toggle('hidden', !state.query.trim())
  if (state.query.trim()) all.textContent = `Search all content for “${state.query.trim()}”`
  const narrowed = Boolean(q || state.assigned || state.training)
  const byId = new Map(state.tasks.map((t) => [t.id, t]))
  const setIds = new Set(state.sets.map((s) => s.id))
  // a set shows in its own space, and in any other space that holds some of its tasks
  const groups = state.sets.filter(
    (s) =>
      (!state.course || s.course === state.course) &&
      (spaceOf(s.subject) === state.space || (s.taskIds || []).some((id) => byId.has(id) && spaceOf(byId.get(id).subject) === state.space)),
  )
  // a set's head and its tasks ('' when a search leaves nothing of it). Lobby sets fold up by default; the other sets
  // do too once the notebook is long (over 20 tasks here), so the column stays short. The set that is open now unfolds.
  const roomy = inSpace.length <= 20
  const block = (s, inTree) => {
    const st = setStats(s)
    const shown = st.tasks.filter((t) => spaceOf(t.subject) === state.space && match(t))
    const titleHit = q && !state.assigned && !state.training && `${s.title} ${s.course}`.toLowerCase().includes(q)
    if (narrowed && !shown.length && !titleHit) return ''
    const open = (narrowed && shown.length > 0) || treeOpen('S:' + s.id, here.set === s.id || (!inTree && roomy))
    const hide = hideScores(s)
    // the average is over the graded tasks; the set view's total also gives the share of all its points
    const meta = [`${st.done.length}/${st.tasks.length}${inTree ? '' : ' done'}`, !hide && st.avg != null ? `avg ${st.avg}%` : '', inTree ? '' : courseShown(s), s.mode === 'exam' ? 'exam' : ''].filter(Boolean).join(' · ')
    const given = assignedCount(st.tasks) + trainingCount(st.tasks)
    const toggle = `data-tree-toggle="S:${s.id}" data-open="${open ? 1 : 0}"`
    let h = `<li class="set-head${s.tier === 'purple' ? ' purple' : ''}${inTree ? ' in-tree' : ''}${state.setView === s.id ? ' active' : ''}" data-set="${s.id}" tabindex="0">
      <button type="button" class="caret" ${toggle} aria-expanded="${open}" aria-label="${open ? 'Hide' : 'Show'} the tasks of this set">▶</button>
      <span class="s-title"${inTree ? ` title="${esc(s.title)}"` : ''}>${inTree ? ldot(s.level) + esc(treeSetLabel(s)) : esc(s.title)}</span>${inTree ? '' : `<span class="s-meta">${given}${esc(meta)}</span>`}${rowRoll('Open the set', 'M5.5 4h8M5.5 8h8M5.5 12h8M2.5 4h.01M2.5 8h.01M2.5 12h.01', inTree ? given + esc(meta) : '')}</li>`
    if (open) h += shown.map((t) => taskRow(t, s, inTree)).join('') || (narrowed ? '' : `<li class="set-empty" data-in-set="${s.id}">No tasks yet: drag tasks here</li>`)
    return h
  }
  // under its topic a level set is named by its level (the topic is the row above); a renamed set keeps its name
  const treeSetLabel = (s) => {
    if (s.title !== Lobbies.setName(topicTitle(s.lobby, s.topic), s.level, s.setNo)) return s.title
    const lv = Lobbies.isLevel(s.level) ? Lobbies.levelName(s.level) : Lobbies.levelShort(s.level)
    return (String(s.level) === '2' && knownLobbies().find((l) => l.id === s.lobby)?.kind === 'purple' ? 'Level II' : lv) + (s.setNo > 1 ? ` · set ${s.setNo}` : '')
  }
  // Lobby › Topic › level sets, in the catalog's order; the branch of what is open now starts unfolded
  // a Review task shows nothing of where it is from until it is graded
  const curSet = state.setView ? state.sets.find((s) => s.id === state.setView) : reviewBlind(state.current) ? null : setOf(state.current ? rowOf(state.current.id) || state.current : null)
  const here = { set: curSet?.id, lobby: curSet?.lobby || state.lobbyView, topic: curSet?.lobby ? curSet.topic : null }
  const inLobby = groups.filter((s) => Lobbies.setKey(s))
  const lobbyIds = [...new Set(inLobby.map((s) => s.lobby))]
  const lobbyRank = (id) => {
    const i = knownLobbies().findIndex((l) => l.id === id)
    return i < 0 ? 1e3 : i
  }
  lobbyIds.sort((a, b) => lobbyRank(a) - lobbyRank(b) || a.localeCompare(b))
  let html = ''
  for (const lid of lobbyIds) {
    const ls = inLobby.filter((s) => s.lobby === lid)
    const cat = knownLobbies().find((l) => l.id === lid)
    const topicRank = (tid) => {
      const i = cat ? cat.topics.findIndex((t) => t.id === tid) : -1
      return i < 0 ? 1e3 : i
    }
    const tids = [...new Set(ls.map((s) => s.topic))].sort((a, b) => topicRank(a) - topicRank(b) || a.localeCompare(b))
    let inner = ''
    const lOpen = treeOpen('L:' + lid, here.lobby === lid)
    for (const tid of tids) {
      const ts = ls.filter((s) => s.topic === tid).sort(Lobbies.bySetOrder)
      const tOpen = treeOpen(`T:${lid}/${tid}`, here.lobby === lid && here.topic === tid)
      const sets = ts.map((s) => block(s, true)).join('')
      if (narrowed && !sets) continue
      const tp = Lobbies.progressOf(ts.flatMap(tasksOf))
      inner += `<li class="tree-head topic-node${here.lobby === lid && here.topic === tid ? ' here' : ''}" data-lobby-node="${esc(lid)}/${esc(tid)}" tabindex="0">
        <button type="button" class="caret" data-tree-toggle="T:${esc(lid)}/${esc(tid)}" data-open="${tOpen || narrowed ? 1 : 0}" aria-expanded="${tOpen || narrowed}" aria-label="${tOpen ? 'Hide' : 'Show'} the sets of this topic">▶</button>
        <span class="s-title">${esc(topicTitle(lid, tid))}</span>${rowRoll('Open the topic in its lobby', LOBBY_MARK, `${tp.done}/${tp.total}`)}</li>`
      if (tOpen || narrowed) inner += sets
    }
    if (narrowed && !inner) continue
    const lp = Lobbies.progressOf(ls.flatMap(tasksOf))
    // the lobby's group in the sidebar: its rows on the area's tint, the lobby row with the area's tile
    let g = `<li class="tree-head lobby-node${cat?.kind === 'purple' ? ' purple' : ''}${state.lobbyView === lid ? ' active' : ''}" data-lobby-node="${esc(lid)}" tabindex="0">
      <button type="button" class="caret" data-tree-toggle="L:${esc(lid)}" data-open="${lOpen || narrowed ? 1 : 0}" aria-expanded="${lOpen || narrowed}" aria-label="${lOpen ? 'Hide' : 'Show'} the topics of this lobby">▶</button>
      <span class="s-title"><span class="tile s" aria-hidden="true">${glyphHtml(lid)}</span>${cat?.kind === 'purple' ? '<span class="ldot purple" aria-hidden="true"></span>' : ''}<span class="s-name">${esc(lobbyTitle(lid))}</span></span>${rowRoll('Open the lobby', LOBBY_MARK, `${lp.done}/${lp.total}`)}</li>`
    if (lOpen || narrowed) g += inner
    const gcls = `grp a-${areaOf(lid)}${cat?.kind === 'purple' ? ' uni' : ''}`
    g = g.replace(/<li([^>]*?)class="/g, `<li$1class="${gcls} `)
    const end = g.lastIndexOf(`class="${gcls} `)
    html += end < 0 ? g : g.slice(0, end) + `class="${gcls} grp-end ` + g.slice(end + `class="${gcls} `.length)
  }
  const ownSets = groups.filter((s) => !Lobbies.setKey(s))
  const others = ownSets.map((s) => block(s, false)).join('')
  const loose = state.course ? [] : inSpace.filter((t) => !(t.setId && setIds.has(t.setId)) && match(t))
  if (html) {
    // beside the lobbies, everything of one's own (own sets, personal copies, tasks in no set) is one row that
    // stays folded until it is asked for, or until something in it is open
    const n = ownSets.reduce((a, s) => a + tasksOf(s).filter((t) => spaceOf(t.subject) === state.space).length, 0) + loose.length
    if (others || loose.length || !narrowed) {
      const hereOwn = Boolean((curSet && !Lobbies.setKey(curSet)) || (state.current && !curSet))
      const oOpen = narrowed || treeOpen('O:own', hereOwn)
      const meta = [ownSets.length ? plural(ownSets.length, 'set', 'sets') : '', plural(n, 'task', 'tasks')].filter(Boolean).join(' · ')
      html += `<li class="tree-head own-node" data-loose="1" tabindex="0" title="Your own sets, personal copies and tasks outside the lobbies">
        <button type="button" class="caret" data-tree-toggle="O:own" data-open="${oOpen ? 1 : 0}" aria-expanded="${oOpen}" aria-label="${oOpen ? 'Hide' : 'Show'} your own sets and tasks">▶</button>
        <span class="s-title">My own</span><span class="s-meta">${esc(meta)}</span></li>`
      if (oOpen) {
        html += others
        if (loose.length) html += '<li class="loose-head" data-loose="1">Not in a set</li>' + loose.map((t) => taskRow(t, null)).join('')
        else if (!others) html += '<li class="loose-empty" data-loose="1">New task and New set put your own work here</li>'
      }
    }
  } else {
    html += others
    // "Not in a set" is also where tasks are dragged out of a set, so it stays unless a search hides everything
    if (groups.length && !state.course && loose.length) html += `<li class="loose-head" data-loose="1">Not in a set</li>`
    html += loose.map((t) => taskRow(t, null)).join('')
  }
  const drawn = putRows($('#task-list'), html || emptyList(narrowed), narrowed ? `${state.query}\n${Boolean(searchUi.docs)}` : null)
  $('#task-list').removeAttribute('aria-busy')
  renderSetsInProgress(groups)
  if (refocus && drawn) $('#task-list').querySelector(refocus + (onPart ? ' ' + onPart : ''))?.focus({ preventScroll: true })
  if (drawn) {
    // rows that say the same stay in the page (putChanged), so an old mark is taken away here
    for (const li of $('#task-list').querySelectorAll('li.hov')) li.classList.remove('hov')
    if (under) [...$('#task-list').children].find((li) => rowKey(li) === rowKey(under))?.classList.add('hov')
  }
  renderSelectBar()

  const due = reviewInSpace().length
  $('#review-count').innerHTML = `${due}<span class="sr-only"> to practise</span>`
  $('#review-count').classList.toggle('hidden', !due)
  if (state.reviewView) renderReview()
  const graded = inSpace.filter((t) => t.lastScore != null && !hideScores(setOf(t)))
  const n = inSpace.length
  const word = inAssembly() ? ['document', 'documents'] : state.member ? ['task', 'tasks'] : ['page', 'pages']
  if (graded.length) {
    const pct = Math.round((100 * graded.reduce((a, t) => a + t.lastScore / (t.maxPoints || 12), 0)) / graded.length)
    $('#stats').innerHTML = `<span>${graded.length} of ${n} graded</span> <span>· ${pct}%</span>`
    $('#stats').title = `${plural(n, ...word)} in ${SPACE_NAME[state.space]}, ${graded.length} graded, average ${pct}%`
  } else {
    $('#stats').textContent = plural(n, ...word)
    $('#stats').title = ''
  }
  syncSidebarToggle()
  // a visitor's sidebar stays the editor's: Review and Progress join it once something here is graded
  document.body.classList.toggle('no-grades', !state.member && !state.tasks.some((x) => x.lastScore != null))
  if (state.member) renderClaudeMini()
}

// ---------------------------------------------------------------- sets: sidebar groups, set view, previous/next
const LOCK = '<svg class="lock" viewBox="0 0 16 16" role="img" aria-label="Scored task"><path fill="currentColor" d="M5 7V5a3 3 0 0 1 6 0v2h.5c.83 0 1.5.67 1.5 1.5v5c0 .83-.67 1.5-1.5 1.5h-7A1.5 1.5 0 0 1 3 13.5v-5C3 7.67 3.67 7 4.5 7H5zm1.5 0h3V5a1.5 1.5 0 0 0-3 0v2z"/></svg>'
// A page asks for hundreds of sets and their tasks: where each id sits is worked out once per list, not once per ask
// (with a thousand tasks that was most of the work of opening Today). A list that has changed is indexed again.
function finder(listOf) {
  let of = null
  let n = 0
  let at = new Map()
  return (id) => {
    const list = listOf()
    if (list !== of || list.length !== n) {
      of = list
      n = list.length
      at = new Map(list.map((x, i) => [x.id, i]))
    }
    const x = list[at.get(id)]
    return x?.id === id ? x : list.find((y) => y.id === id) || null
  }
}
const mainRow = finder(() => state.tasks)
const wayRow = finder(() => state.ways || [])
const rowOf = (id) => mainRow(id) || wayRow(id)
// where a task stands in its set: a second way stands where its first one does
const standsAt = (t) => (t?.way && mainRow(t.copyOf) ? t.copyOf : t?.id)
const setById = finder(() => state.sets)
const setOf = (t) => (t?.setId ? setById(t.setId) : null)
const tasksOf = (set) => (set?.taskIds || []).map(rowOf).filter(Boolean)
// an exam that has not been submitted keeps its scores out of sight
const hideScores = (set) => Boolean(set && set.mode === 'exam' && !set.exam?.submittedAt)
// the sets that are started and not finished, the latest work first: the short list above the notebook
function renderSetsInProgress(groups) {
  const host = $('#sets-progress')
  if (!host) return
  const rows = groups
    .map((s) => {
      const st = setStats(s)
      const answered = st.tasks.filter((t) => t.lastScore != null || t.answered)
      const at = st.tasks.reduce((m, t) => (String(t.gradedAt || t.updatedAt || '') > m ? String(t.gradedAt || t.updatedAt) : m), '')
      return { s, done: st.done.length, total: st.tasks.length, started: answered.length, at }
    })
    .filter((x) => x.total && x.started && x.done < x.total && !(x.s.mode === 'exam' && x.s.exam?.submittedAt))
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 3)
  host.classList.toggle('hidden', !rows.length)
  putHtml(host, rows.length
    ? `<div class="eyebrow">Sets in progress</div><div class="splist">${rows
        .map(({ s, done, total }) => {
          const name = s.lobby ? `${topicTitle(s.lobby, s.topic)} · ${Lobbies.levelShort(s.level)}${s.setNo > 1 ? ` · set ${s.setNo}` : ''}` : s.title || 'Untitled set'
          return `<a class="srow sp a-${s.lobby ? areaOf(s.lobby) : 'none'}${state.setView === s.id ? ' active' : ''}" href="#set=${esc(s.id)}" title="${esc(name)}: ${done} of ${total} done"><span class="tile s" aria-hidden="true">${(s.lobby ? glyphHtml(s.lobby) : '≡')}</span><span class="sn"><span class="st">${esc(name)}</span><span class="sbar" aria-hidden="true"><i style="width: ${Math.round((100 * done) / total)}%"></i></span></span><span class="m">${done}/${total}</span></a>`
        })
        .join('')}</div>`
    : '')
}
function setStats(set) {
  const tasks = tasksOf(set)
  const graded = tasks.filter((t) => t.lastScore != null)
  return {
    tasks,
    graded,
    done: tasks.filter(Learning.isDone),
    points: graded.reduce((a, t) => a + t.lastScore, 0),
    max: tasks.reduce((a, t) => a + (Number(t.maxPoints) || 0), 0),
    avg: graded.length ? Math.round((100 * graded.reduce((a, t) => a + t.lastScore / (t.maxPoints || 12), 0)) / graded.length) : null,
  }
}
function statusOf(t, set) {
  if (t.lastScore != null && !hideScores(set)) return ['graded', 'Graded']
  if (t.checked) return ['checked', 'Checked']
  if (t.answered) return ['progress', 'In progress']
  return ['', 'Not started']
}

// ---- what a teacher assigned (task.assigned, public/origins.js): the badge of a task, or of a set with how many
const ASSIGNED_IC = '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M5.8 3.5H4.5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1.3M5.8 2.5h4.4v2.2H5.8zM5.8 9.2l1.6 1.6 2.9-3.2"/></svg>'
const ASSIGNED_CHIP = `<span class="as-chip">${ASSIGNED_IC}<span>Assigned</span></span>`
const assignedOf = (tasks) => tasks.filter((t) => t.assigned)
const assignedCount = (tasks) => {
  const n = assignedOf(tasks).length
  return n ? `<span class="as-chip">${ASSIGNED_IC}<span class="num" aria-hidden="true">${n}</span><span class="sr-only">${n} assigned</span></span>` : ''
}
// ---- the matriculation training set ("training: yo" in a lobby task's file, task.training on any other): the mark of a
// task, or how many a set has
const TRAINING_IC = '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3 1.8 6 8 9l6.2-3zM4.4 7.4v3.2c1 1 2.2 1.5 3.6 1.5s2.6-.5 3.6-1.5V7.4M14.2 6v3.6"/></svg>'
const TRAINING_CHIP = `<span class="as-chip yo-chip" title="Matriculation training">${TRAINING_IC}<span>YO prep</span></span>`
const isTraining = (t) => t?.training === 'yo' || (Boolean(t?.packRef) && trainingRefs.has(t.packRef))
const trainingCount = (tasks) => {
  const n = tasks.filter(isTraining).length
  return n ? `<span class="as-chip yo-chip" title="Matriculation training">${TRAINING_IC}<span class="num" aria-hidden="true">${n}</span><span class="sr-only">${n} for matriculation training</span></span>` : ''
}
// the edge of a level III set is the last of its own tasks: those of the training set stand after it
const edgeOf = (rows) => rows.findLast((t) => t && !isTraining(t)) || rows.at(-1)
// a topic's sets in the notebook: its levels, then Book, YO and Web
const setsOfTopic = (lid, tid) => [
  ...state.sets.filter((s) => s.lobby === lid && s.topic === tid && Lobbies.setKey(s)).sort(Lobbies.bySetOrder),
  ...Origins.ORIGINS.flatMap((o) => state.sets.filter((s) => Origins.originSetKey(s) === `${lid}/${tid}/${o}`)),
]
// the same for a page that asks for every topic: the sets are gone through once, not once for each
function setsByTopic() {
  const levels = new Map()
  const others = new Map()
  const put = (at, key, s) => (at.has(key) ? at.get(key).push(s) : at.set(key, [s]))
  for (const s of state.sets) {
    if (Lobbies.setKey(s)) put(levels, `${s.lobby}/${s.topic}`, s)
    const key = Origins.originSetKey(s)
    if (key) put(others, key, s)
  }
  return (lid, tid) => [...(levels.get(`${lid}/${tid}`) || []).sort(Lobbies.bySetOrder), ...Origins.ORIGINS.flatMap((o) => others.get(`${lid}/${tid}/${o}`) || [])]
}
const MARKS = { assigned: [(t) => t.assigned, ASSIGNED_IC, 'Assigned', 'Assigned tasks'], training: [isTraining, TRAINING_IC, 'YO prep', 'Matriculation training'] }
const markFilters = (tasks, cls = '') =>
  Object.entries(MARKS).map(([k, [has, icon, name]]) => {
    const n = tasks.filter(has).length
    return n ? `<button type="button" class="btn as-filter${cls}" data-mark="${k}" aria-pressed="${state.lobbyMark === k}">${icon}<span>${name}</span><span class="num">${n}</span></button>` : ''
  }).join('')
// the filter that is on and has something to show here
const markOn = (tasks) => (MARKS[state.lobbyMark] && tasks.some(MARKS[state.lobbyMark][0]) ? state.lobbyMark : '')
// what the filter shows instead of the sets: groups of { title, href, sets }
const markedList = (groups) =>
  `<div class="as-list">${groups
    .map((g) => ({ ...g, rows: g.sets.flatMap((s) => tasksOf(s).filter(MARKS[state.lobbyMark][0]).map((t) => [t, s])) }))
    .filter((g) => g.rows.length)
    .map((g) => `<section><h3>${g.href ? `<a href="${esc(g.href)}">${lobbyTex(g.title)}</a>` : lobbyTex(g.title)}</h3><ul>${g.rows.map(([t, s]) => {
      const [, label] = statusOf(t, s)
      const src = t.originKind ? Origins.originLine(t, natl()) : ''
      return `<li><a class="as-row" href="#${esc(t.id)}"><span class="as-t">${esc(nameOf(t) || 'Untitled task')}</span>${src ? `<span class="as-s">${esc(src)}</span>` : ''}<span class="as-l">${label}</span><span class="num as-p">${!hideScores(s) && t.lastScore != null ? `${t.lastScore}/${t.maxPoints}` : `${Number(t.maxPoints) || 12} p`}</span></a></li>`
    }).join('')}</ul></section>`)
    .join('')}</div>`

function taskRow(t, set, deep = false) {
  if (Assembly.isDoc(t)) {
    const classes = [state.current?.id === t.id && 'active', state.selected.has(t.id) && 'selected', 'doc-row'].filter(Boolean).join(' ')
    return `<li data-id="${esc(t.id)}" data-loose="1" class="${classes}" tabindex="0">
    <span class="t-title">${esc(t.title)}</span>
    <span class="t-score none">${t.answered || t.slides ? '' : 'Empty'}</span>
    <span class="t-meta">${t.slides ? 'Slides' : 'Document'} · ${fmtDate(t.updatedAt)}</span>
  </li>`
  }
  const hide = hideScores(set)
  const scored = Sets.effectiveMode(t, set) === 'scored'
  const sc = !hide && t.lastScore != null ? `${t.lastScore}/${t.maxPoints}` : t.stepErrors ? `${t.stepErrors} ✗` : '–'
  const cls = !hide && t.lastScore != null ? scoreClass(t.lastScore, t.maxPoints) : sc === '–' ? 'none' : ''
  const grading = gradingNow.has(t.id)
  // the source is left out where the row above already says it (a lobby tree, a set of the same course)
  const src = (t.source || '').trim()
  const quietSrc = deep || (set && src && (src === (set.course || '').trim() || !Profile.showsCourse(state.profile, src)))
  const classes = [state.current?.id === t.id && !reviewBlind(t) && 'active', state.selected.has(t.id) && 'selected', set && 'in-set', set?.tier === 'purple' && !deep && 'purple-task', deep && 'deep']
    .filter(Boolean)
    .join(' ')
  return `<li data-id="${esc(t.id)}" ${set ? `data-in-set="${esc(set.id)}"` : 'data-loose="1"'} class="${classes}" draggable="true" tabindex="0">
    <span class="t-title">${scored ? LOCK : ''}${esc(nameOf(t))}${t.partCount ? `<span class="parts-badge">${Number(t.partCount) || 0} parts</span>` : ''}</span>
    <span class="t-score ${grading ? 'grading' : cls}">${grading ? 'Grading…' : esc(sc)}</span>
    <span class="t-meta">${t.assigned ? ASSIGNED_CHIP + ' ' : ''}${isTraining(t) ? TRAINING_CHIP + ' ' : ''}${quietSrc ? '' : `${esc(t.source || t.subject)} · `}${fmtDate(t.updatedAt)}</span>
  </li>`
}

// ---- the Finnish course names follow the profile (Settings, "You and your school")
const natl = () => Profile.national(state.profile)
const lobbyCourses = (l) => Profile.coursesFor(state.profile, l.courses)
// a ready-made set's course comes from its lobby; one a person typed on a set of their own always shows
const courseShown = (s) => (s?.course && (!Lobbies.setKey(s) || Profile.showsCourse(state.profile, s.course)) ? s.course : '')

// the profile of the one who is here, and the words of the page that follow it
function applyProfile(p) {
  state.profile = Profile.clean(p)
  Profile.keep(state.profile) // for the public pages and the next first paint
  try {
    // index.html: a teacher's visit starts in Assembly
    state.member && state.profile.role === 'teacher' ? localStorage.setItem('desq-home', 'assembly') : localStorage.removeItem('desq-home')
  } catch {}
  Lobbies.nameLevels(natl())
  $('#legend-2').textContent = Lobbies.levelName('2')
  $('#set-course').placeholder = natl() ? 'e.g. MAA02' : 'e.g. Algebra 1'
  $('#set-title').placeholder = natl() ? 'Set title, e.g. MAA02 · polynomial inequalities' : 'Set title, e.g. Polynomial inequalities'
  $('#examday-name').placeholder = natl() ? 'MAA05 course exam' : 'Trigonometry exam'
}
// a change in Settings: shown at once, and put back when it could not be saved
async function setProfile(change) {
  const before = state.profile
  applyProfile({ ...before, ...change })
  const redraw = () => {
    renderList()
    renderCourseList()
    if (state.view === 'settings') renderSettingsPage()
  }
  redraw()
  if (!state.member || state.sample) return
  try {
    await api('PUT', '/api/account', state.profile)
  } catch {
    applyProfile(before)
    redraw()
    toast('Could not save the change. Try again.')
  }
}
function profileRows() {
  const p = state.profile
  const teacher = p.role === 'teacher'
  const fi = natl()
  const subject = (id, on) => setProfile({ subjects: Profile.SUBJECTS.filter((x) => (x === id ? on : p.subjects.includes(x))) })
  const math = p.subjects.includes('math')
  return [
    { id: 'role', label: 'I am a', desc: teacher ? 'Desq opens in Assembly, where material is made' : 'Desq opens in your lobbies and tasks', svg: ICONS.user, words: 'student teacher role account opettaja opiskelija',
      control: { type: 'seg', value: p.role, set: (v) => setProfile({ role: v }), options: [['student', 'Student'], ['teacher', 'Teacher']] } },
    ...(state.sample || !hasSample() || (isCloud() && !state.member)
      ? []
      : [{ id: 'sample', sub: true, label: 'See Desq as a student', desc: 'A sample notebook with answers, gradings and the tutor', svg: ICONS.set, words: 'sample demo example student teacher show',
          control: { type: 'go', label: 'Open', run: () => void openSample() } }]),
    { id: 'school', label: 'High school in Finland', desc: fi ? 'Course names such as MAA02 and FY4 are shown' : 'No Finnish course names. The maths is the same', svg: ICONS.set, words: 'finland lukio course names maa fy matriculation school country',
      control: { type: 'switch', on: fi, set: (on) => setProfile({ school: on ? 'fi' : 'none' }) } },
    ...(fi
      ? [
          { id: 'maths', sub: true, label: 'Courses in maths', desc: p.maths.includes('short') ? 'Short maths is in the making' : 'The names of the long maths courses', svg: ICONS.set, words: 'long short pitkä lyhyt maa mab syllabus',
            control: { type: 'seg', value: !math ? 'none' : p.maths.length > 1 ? 'both' : p.maths[0], set: (v) => setProfile(v === 'none' ? { subjects: p.subjects.filter((x) => x !== 'math') } : { subjects: Profile.SUBJECTS.filter((x) => x === 'math' || p.subjects.includes(x)), maths: v === 'both' ? Profile.MATHS : [v] }),
              options: [['long', 'Long'], ['short', 'Short'], ...(teacher ? [['both', 'Both']] : []), ['none', 'None']] } },
          { id: 'phys', sub: true, label: 'Courses in physics', desc: 'FY1 to FY8', svg: ICONS.set, words: 'physics fy fysiikka',
            control: { type: 'switch', on: p.subjects.includes('physics'), set: (on) => subject('physics', on) } },
        ]
      : []),
  ]
}

const courseRank = (c) => {
  const i = Sets.COURSES.indexOf(c)
  return i < 0 ? 1000 : i
}
const byCourse = (a, b) => courseRank(a) - courseRank(b) || a.localeCompare(b)
let drawCourses = null
function renderCourseFilter() {
  const sets = new Map()
  for (const s of state.sets) {
    const c = courseShown(s).trim()
    if (c) sets.set(c, (sets.get(c) || 0) + 1)
  }
  const courses = [...sets.keys()].sort(byCourse)
  // remembered for the next load, so the filter's place is kept from the first paint (index.html)
  document.documentElement.classList.remove('cf-boot')
  try {
    localStorage.setItem('desq-courses', courses.length ? '1' : '')
  } catch {}
  if (state.course && !courses.includes(state.course)) state.course = ''
  drawCourses ??= initFinder({
    onCourse: (c) => {
      state.course = c
      renderList()
    },
  })
  drawCourses(courses.map((name) => ({ name, sets: sets.get(name) })), state.course)
}
// 'assigned' or 'training': there while the space has tasks with that mark
function renderMarkFilter(mark, n) {
  if (!n) state[mark] = false
  const b = $(`#${mark}-filter`)
  b.classList.toggle('hidden', !n)
  b.setAttribute('aria-pressed', String(state[mark]))
}
// suggestions for the course field: the national courses of the profile, then any others already used
function renderCourseList() {
  const used = state.sets.map((s) => (s.course || '').trim()).filter((c) => c && !Sets.COURSES.includes(c))
  $('#course-list').innerHTML = [...Profile.coursesFor(state.profile, Sets.COURSES), ...new Set(used)].map((c) => `<option value="${esc(c)}">`).join('')
}

// the tasks picked in the sidebar, in sidebar order
const orderedSelection = () => [...$('#task-list').querySelectorAll('li[data-id]')].map((li) => li.dataset.id).filter((id) => state.selected.has(id))
function pickTask(id, range) {
  if (range && state.lastPicked) {
    const ids = [...$('#task-list').querySelectorAll('li[data-id]')].map((li) => li.dataset.id)
    const [a, b] = [ids.indexOf(state.lastPicked), ids.indexOf(id)].sort((x, y) => x - y)
    if (a >= 0 && b >= 0) ids.slice(a, b + 1).forEach((x) => state.selected.add(x))
  } else if (state.selected.has(id)) state.selected.delete(id)
  else state.selected.add(id)
  state.lastPicked = id
  renderList()
}
function renderSelectBar() {
  const bar = $('#select-bar')
  const ids = [...state.selected]
  bar.classList.toggle('hidden', !ids.length)
  if (!ids.length) return
  const inSets = ids.some((id) => rowOf(id)?.setId)
  bar.innerHTML =
    `<span>${ids.length} selected</span>` +
    '<button type="button" class="btn" data-act="make-set">Make a set from these</button>' +
    (inSets ? '<button type="button" class="btn" data-act="ungroup">Take out of their set</button>' : '') +
    '<button type="button" class="btn ghost" data-act="clear">Clear</button>'
}

// membership changes can be undone: the sets' task lists before the change are put back
const membershipSnapshot = () => state.sets.map((s) => ({ id: s.id, taskIds: [...(s.taskIds || [])] }))
async function restoreMembership(snap) {
  const now = new Map((await store.listSets()).map((s) => [s.id, s]))
  for (const s of snap) {
    const cur = now.get(s.id)?.taskIds
    if (!cur || JSON.stringify(cur) === JSON.stringify(s.taskIds)) continue
    await store.setTasks(s.id, { remove: cur.filter((x) => !s.taskIds.includes(x)), add: s.taskIds.filter((x) => !cur.includes(x)), order: s.taskIds })
  }
  await loadTasks()
  driveChanged()
}
// added: the tasks that went into a set, shown to have arrived
async function changeMembership(message, fn, { added = [] } = {}) {
  const snap = membershipSnapshot()
  try {
    await fn()
  } catch (e) {
    addNote('').fail('Could not change the set: ' + whyNot(e))
    return loadTasks().catch(() => {}) // what the server has, never the message of a change that did not happen
  }
  await loadTasks()
  driveChanged()
  if (!message) return
  const undo = () => restoreMembership(snap)
  if (!added.length) return toast(message, undo)
  addNote('').done(message, { undo })
  showArrived(added)
}
// A ready-made set keeps its tasks and their order; changing one starts from a copy (copySet).
// A set of a planned lobby is not ready-made yet: it holds one's own tasks.
const readyMade = (set) => Sets.isReadyMade(set) && !isPlanned(set.lobby)
const READY_STAYS = 'A ready-made set stays as it is. To change it, open the set and copy it to My own.'
// the ids that may move; says why when some may not
function movable(ids) {
  const ok = ids.filter((id) => !readyMade(setOf(rowOf(id))))
  if (ok.length < ids.length) toast(READY_STAYS)
  return ok
}
// take tasks out of whatever set they are in
async function ungroup(ids) {
  const bySet = new Map()
  for (const id of ids) {
    const sid = rowOf(id)?.setId
    if (sid) bySet.set(sid, [...(bySet.get(sid) || []), id])
  }
  for (const [sid, list] of bySet) await store.setTasks(sid, { remove: list })
}

async function makeSetFrom(ids) {
  ids = movable(ids)
  if (!ids.length) return
  const first = rowOf(ids[0])
  const set = await store.createSet({ title: 'New set', subject: first?.subject || SPACES[state.space].defaultSubject, taskIds: ids })
  state.selected.clear()
  await loadTasks()
  driveChanged()
  await openSetView(set.id, { focusTitle: true })
  toast(`Made a set of ${plural(ids.length, 'task', 'tasks')}.`, async () => {
    await store.removeSet(set.id)
    if (state.setView === set.id) closeTask()
    await loadTasks()
  })
}

// ---------------------------------------------------------------- lobbies
// lobby-data/index.json lists the lobbies, lobby-data/<id>.json one lobby's tasks. "Add" copies tasks into the notebook;
// "Update" adds only what is missing (by packRef) and never touches a task that is there.
let catalog = null // the catalog once loaded, for the sidebar and the palette
let catalogP = null
// planned lobbies (lobby.json "status": "planned"): not public, no pages, not in the catalog; their titles still
// name the sets that the Inbox and imports put in them, and their sets stay open for one's own tasks
let planned = []
// the owner's own catalog (/api/planned-lobby/catalog): lobbies that hold tasks nobody else sees, and the packRefs of the
// matriculation training set, whose mark follows a task by its packRef
let fullHere = new Set()
let trainingRefs = new Set()
function loadCatalog() {
  catalogP = catalogP || Promise.all([
    fetch(`${BASE}/lobby-data/index.json`, { cache: 'no-cache', signal: AbortSignal.timeout(20000) }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)))),
    fetch(`${BASE}/lobby-data/planned.json`, { cache: 'no-cache', signal: AbortSignal.timeout(20000) }).then((r) => (r.ok ? r.json() : [])).catch(() => []),
    fetch(`${BASE}/lobby-data/areas.json`, { cache: 'no-cache', signal: AbortSignal.timeout(20000) }).then((r) => (r.ok ? r.json() : [])).catch(() => []),
    ownerView() ? api('GET', '/api/planned-lobby/catalog').catch(() => null) : null,
  ])
    .then(([list, plan, areas, own]) => {
      planned = Array.isArray(plan) ? plan : []
      setAreas(areas)
      if (Array.isArray(own?.lobbies)) {
        fullHere = new Set(own.full)
        trainingRefs = new Set(own.training)
        planned = own.lobbies.filter((l) => l.status === 'planned')
        list = own.lobbies.filter((l) => l.status !== 'planned')
      }
      return (catalog = list)
    })
    .catch((e) => { catalogP = null; throw e })
  return catalogP
}
// every lobby a set may belong to: the live ones, then the planned ones
const knownLobbies = () => [...(catalog || []), ...planned]
const isPlanned = (id) => planned.some((l) => l.id === id)
// the notebook's owner (signed in to their own notebook, or the local server) sees the planned lobbies as lobbies,
// with an "in the making" tag: they open, hold his own sets and any tasks already written. Everyone else sees live ones only.
const ownerView = () => Boolean(state.member && (isCloud() ? state.config?.isOwner === true : true))
const lobbyData = new Map()
const lobbyHere = new Set() // the lobbies whose data has come
function loadLobby(id) {
  if (!lobbyData.has(id)) {
    // the owner's catalog says which lobbies hold more for the owner
    const known = ownerView() ? loadCatalog().catch(() => {}) : Promise.resolve()
    const p = known.then(() => isPlanned(id) || fullHere.has(id)
      ? ownerView() ? api('GET', `/api/planned-lobby/${encodeURIComponent(id)}`) : Promise.reject(new Error('no such lobby'))
      : fetch(`${BASE}/lobby-data/${encodeURIComponent(id)}.json`, { cache: 'no-cache', signal: AbortSignal.timeout(20000) }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status === 404 ? 'no such lobby' : `HTTP ${r.status}`)))))
    lobbyData.set(id, p.then((l) => (lobbyHere.add(id), l), (e) => { lobbyData.delete(id); throw e }))
  }
  return lobbyData.get(id)
}
// In a quiet moment the lobbies this notebook has sets in are fetched one by one (about 30 kB each), so a press on a card
// opens it at once. Once a visit, and never on a connection that saves data.
let lobbiesWarm = false
function warmLobbies() {
  if (lobbiesWarm || !catalog || !state.sets.length || navigator.connection?.saveData) return
  lobbiesWarm = true
  const quiet = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 4000 }) : setTimeout(fn, 400))
  const mine = new Set(state.sets.map((s) => s.lobby))
  const ids = catalog.map((l) => l.id).filter((id) => mine.has(id) && !lobbyHere.has(id))
  const next = () => {
    const id = ids.shift()
    if (id) loadLobby(id).catch(() => {}).then(() => quiet(next))
  }
  setTimeout(() => quiet(next), 1500)
}
// a lobby with the notebook's own level sets in it: a set that names this lobby, topic and level but that the
// lobby's files do not have (a planned lobby's sets are all like that) shows on its rung like a lobby set
function withOwnSets(lobby) {
  const topics = (lobby.topics || []).map((tp) => {
    const have = new Set((tp.sets || []).map((ps) => Lobbies.packSetKey(lobby.id, tp.id, ps)))
    const own = state.sets
      .filter((s) => s.lobby === lobby.id && s.topic === tp.id && Lobbies.setKey(s) && !have.has(Lobbies.setKey(s)))
      // its tasks stand in for the lobby's (refs: none are missing; renderLobbyView clears what addPlan would add)
      .map((s) => ({ level: String(s.level), setNo: Number(s.setNo) > 1 ? Number(s.setNo) : 1, name: s.title || Lobbies.setName(tp.title, s.level, s.setNo), tasks: tasksOf(s).map((t) => ({ packRef: t.packRef || null, title: t.title })), refs: [], own: true }))
    return own.length ? { ...tp, sets: [...(tp.sets || []), ...own].sort(Lobbies.bySetOrder) } : tp
  })
  return { ...lobby, topics }
}
// a lobby's intro in paragraphs: the first says why the lobby matters and stays in view; the rest opens on "About"
// a text that comes in both languages; the CSS shows the one the app is in (areas.css, .by-lang)
const byLang = (tag, en, fi) => (fi ? `<${tag} class="by-lang" lang="en" translate="no" data-auto>${en}</${tag}><${tag} class="by-lang" lang="fi" translate="no">${fi}</${tag}>` : en)
const introHtml = (lobby, part) => {
  const html = (md) => mini(part(introParas(md)))
  return byLang('div', html(lobby.intro), lobby.introFi && html(lobby.introFi))
}
const introParas = (md) => String(md || '').split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean)
const MAKING_TIP = 'In the making: not public yet. Your own tasks and sets are here; the lobby goes live once every topic has tasks.'
const PLAN_TAG = `<span class="plantag" title="${MAKING_TIP}">in the making</span>`
// where tasks of one's own come in for a topic that has none yet
const inboxHint = (lid, tid) => `Drop task files into Desq/Inbox in Drive with <code>lobby: ${esc(lid)}</code>, <code>topic: ${esc(tid)}</code> and <code>level: m</code>, <code>m2</code>, <code>1</code>, <code>2</code> or <code>pink</code> (or <code>origin: yo</code> with its <code>source:</code>), and they land here.`
const lobbyTitle = (id) => knownLobbies().find((l) => l.id === id)?.title || id
const topicTitle = (lid, tid) => knownLobbies().find((l) => l.id === lid)?.topics.find((t) => t.id === tid)?.title || tid
const haveRefs = () => new Set(state.tasks.map((t) => t.packRef).filter(Boolean))
// a level as a small cap (I, II, III, M) before a name that says the rest; lvTag: the cap alone, read out by name
const ldot = (level) => `<span class="lvcap s lv-${esc(level)}" aria-hidden="true">${esc(Lobbies.levelShort(level))}</span>`
// a done cell's own facet shape (craft.css pv0..pv23), fixed by its set so it never changes between visits
const cellShape = (id) => [...String(id)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 24
const lvTag = (level) => `<span class="lvcap s lv-${esc(level)}" title="${esc(Lobbies.levelName(level))}">${esc(Lobbies.levelShort(level))}</span>`
const scoreOf = (p) => (p.firstAvg != null ? p.firstAvg : p.mechanical?.accuracy != null ? p.mechanical.accuracy : p.avg)

// ---- the lobbies, in the space that is open (the lobbies are mathematics; a lobby can say space: 'physics')
const lobbySpace = (l) => (l.space === 'physics' ? 'physics' : 'math')
const spaceLobbies = (list) => (list || []).filter((l) => lobbySpace(l) === state.space)
// ---- the area map: every area of the space, its lobbies in order (planned ones quiet), a cell per topic
// a lobby's colour classes: its area, and .uni (purple) for a university lobby
const areaCls = (l) => `a-${areaOf(l.id)}${l.kind === 'purple' ? ' uni' : ''}`
// A lobby's card and its own band (the lobby and its topics) show the lobby's icon, the one it has everywhere else
const bandTile = (l) => `<span class="tile l" aria-hidden="true">${lobbyIconHtml(l.id)}</span>`
const tileOf = (l, size = '') => `<span class="tile${size ? ' ' + size : ''}" aria-hidden="true">${glyphHtml(l.id)}</span>`
// a level's cap (I, II, III, M) and, with its name, a chip; levels are never shown as a bare dot
const lvCap = (level, cls = '') => `<span class="lvcap lv-${esc(level)}${cls ? ' ' + cls : ''}" aria-hidden="true">${esc(Lobbies.levelShort(level))}</span>`
const lvChip = (level, extra = '') => `<span class="lvchip lv-${esc(level)}">${lvCap(level)}<span>${esc(Lobbies.levelName(level))}${extra}</span></span>`
// a topic's numbers in one lobby (catalog entry or full lobby): its sets, with pack tasks the notebook lacks
function topicProgress(l, tp, refs = haveRefs()) {
  const parts = (tp.sets || []).map((ps) => Lobbies.packSetProgress(ps, Lobbies.findNotebookSet(state.sets, Lobbies.packSetKey(l.id, tp.id, ps)), tasksOf, refs))
  // the notebook's own level sets of this topic that the lobby's files lack (all of a planned lobby's)
  const known = new Set((tp.sets || []).map((ps) => Lobbies.packSetKey(l.id, tp.id, ps)))
  for (const s of state.sets) if (s.lobby === l.id && s.topic === tp.id && Lobbies.setKey(s) && !known.has(Lobbies.setKey(s))) parts.push({ rows: tasksOf(s), missing: 0, mech: Lobbies.isMechLevel(s.level) })
  return Lobbies.sumProgress(parts)
}
// the lobbies of the space by area, in areas.json order; a lobby no area names goes into an area of its own
function spaceAreas() {
  const live = spaceLobbies(catalog || [])
  const plan = ownerView() ? spaceLobbies(planned) : []
  const byId = new Map([...plan.map((l) => [l.id, { ...l, planned: true }]), ...live.map((l) => [l.id, l])])
  const out = []
  const seen = new Set()
  for (const a of areaList.filter((x) => x.space === state.space)) {
    const lobbies = a.lobbies.map((id) => byId.get(id)).filter(Boolean)
    lobbies.forEach((l) => seen.add(l.id))
    if (lobbies.length) out.push({ id: a.id, title: a.title, lobbies })
  }
  for (const l of [...live, ...plan]) if (!seen.has(l.id)) out.push({ id: areaOf(l.id), title: l.title, lobbies: [byId.get(l.id)] })
  return out
}
// the map's markup: a band per area with its lobbies; here: the lobby to mark (the one you are in)
function mapHtml({ here = null } = {}) {
  const refs = haveRefs()
  const areas = spaceAreas()
  if (!areas.length) return ''
  return `<div class="amap">${areas.map((a) => {
    // each area is one still lit panel in its own tone; the lobbies inside it are the glass buttons
    const lead = a.lobbies.find((l) => !l.planned && l.kind !== 'purple') || a.lobbies.find((l) => l.kind !== 'purple') || a.lobbies[0]
    const tone = Lit.toneOf(lead?.id, { space: state.space, uni: !!lead && lead.kind === 'purple' })
    let done = 0
    let total = 0
    const live = a.lobbies.filter((l) => !l.planned)
    const lobs = a.lobbies.map((l) => {
      // a planned lobby (only the owner sees one) counts his own sets in it
      const tps = (l.topics || []).map((tp) => topicProgress(l, tp, refs))
      const d = tps.reduce((x, p) => x + p.done, 0)
      const t = tps.reduce((x, p) => x + p.total, 0)
      done += d
      total += t
      const cells = tps.map((p, i) => `<i class="${p.total && p.done === p.total ? 'c3' : p.done ? 'c2' : ''}" title="${esc(l.topics[i].title)}: ${p.total ? `${p.done} of ${p.total} done` : 'no tasks yet'}"></i>`).join('')
      const uni = l.kind === 'purple'
      const inner = `<span class="t">${uni ? tileOf(l, 's') : ''}<span>${esc(l.title)}</span></span><span class="f">${l.planned && !t ? '' : `<span class="cells" aria-hidden="true">${cells}</span>`}<span class="num">${l.planned ? PLAN_TAG : ''}${l.planned && !t ? '' : `${d}/${t}`}</span></span>`
      const cls = `alob${uni ? ' uni' : ''}${l.planned ? ' planned' : ''}${t ? '' : ' no-tasks'}${here === l.id ? ' here' : ''}`
      return `<a class="${cls}" href="#lobby=${esc(l.id)}" data-map-lobby="${esc(l.id)}"${here === l.id ? ' aria-current="true"' : ''}>${inner}<span class="sr-only">${l.planned ? ', in the making' : ''}, ${d} of ${t} tasks done</span></a>`
    }).join('')
    const meta = live.length || total ? `${done} of ${total} tasks` : 'In the making'
    return `<section class="arow ${Lit.litCls(tone)} a-${esc(a.id)}${live.length ? '' : ' planned'}" style="${Lit.styleOf(tone)}" aria-label="${esc(a.title)}${live.length ? '' : ', in the making'}">${Lit.artHtml(tone)}<div class="ahead"><span class="tile" aria-hidden="true">${areaIconHtml(a.id)}</span><span><span class="n">${esc(a.title)}</span><span class="m">${esc(meta)}</span></span></div><div class="alobs">${lobs}</div></section>`
  }).join('')}</div>`
}
// Today's map: an area a line, a lobby a small tile. Not started is neutral, under way a tint and a bar, done the tone
// itself, planned dotted, and the lobbies in hand (here: their ids) lifted.
function yourMapHtml(here = []) {
  const refs = haveRefs()
  const areas = spaceAreas()
  if (!areas.length) return ''
  return `<div class="ymap">${areas.map((a) => {
    let done = 0
    let total = 0
    const lobs = a.lobbies.map((l) => {
      const tps = (l.topics || []).map((tp) => topicProgress(l, tp, refs))
      const d = tps.reduce((x, p) => x + p.done, 0)
      const t = tps.reduce((x, p) => x + p.total, 0)
      done += d
      total += t
      const uni = l.kind === 'purple'
      const tone = Lit.toneOf(l.id, { space: state.space, uni })
      const st = l.planned && !t ? 'planned' : t && d === t ? 'done' : d ? 'way' : 'todo'
      const isHere = here.includes(l.id)
      const say = st === 'planned' ? 'in the making, no tasks yet' : st === 'done' ? 'done' : `${d} of ${t} tasks done`
      return `<a class="yl ${st}${uni ? ' uni' : ''}${isHere ? ' here' : ''}" href="#lobby=${esc(l.id)}" style="--yc: ${tone.base[1]}; --ya: ${tone.a}; --yd: ${tone.deep}; --p: ${t ? (d / t).toFixed(3) : 0}" title="${esc(`${l.title}: ${say}`)}"${isHere ? ' aria-current="true"' : ''}><span class="yl-n">${esc(l.title)}</span><span class="yl-m">${st === 'planned' ? 'no tasks' : st === 'done' ? 'done' : `${d}/${t}`}</span>${st === 'todo' ? '<span class="yl-go" aria-hidden="true">Start here →</span>' : ''}<i class="yl-bar" aria-hidden="true"><i></i></i><span class="sr-only">, ${say}${isHere ? ', you are here' : ''}</span></a>`
    }).join('')
    return `<div class="ya a-${esc(a.id)}"><div class="ya-h"><span class="tile" aria-hidden="true">${areaIconHtml(a.id)}</span><span class="ya-n">${esc(a.title)}</span><span class="ya-m">${total ? `${done}/${total}` : ''}</span></div><div class="ya-l">${lobs}</div></div>`
  }).join('')}<p class="ymap-key" aria-hidden="true"><span><i class="todo"></i>not started</span><span><i class="way"></i>under way</span><span><i class="done"></i>done</span><span><i class="here"></i>you are here</span><span><i class="planned"></i>in the making</span></p></div>`
}
// the share of a lobby's tasks at each level, for the strip on its card
function levelMix(l) {
  const n = { m: 0, m2: 0, 1: 0, 2: 0, pink: 0 }
  for (const tp of l.topics || []) for (const ps of tp.sets || []) n[ps.level] = (n[ps.level] || 0) + (ps.refs?.length || ps.tasks?.length || 0)
  return Lobbies.LEVEL_ORDER.filter((lv) => n[lv]).map((lv) => `<i class="l-${lv}" style="flex:${n[lv]}"></i>`).join('')
}
// Cards or Map; the choice is remembered.
// ---- Start or Continue: work is an answer or a grading, not just having the tasks in the notebook.
const workedOn = (t) => Boolean(t.answered || t.lastScore != null || t.checked)
// the lobbies with work in them
function begunLobbies() {
  const lobbyOfSet = new Map(state.sets.map((s) => [s.id, s.lobby]))
  const out = new Set()
  for (const t of state.tasks) if (workedOn(t)) out.add(lobbyOfSet.get(t.setId) || Lobbies.parsePackRef(t.packRef)?.lobby)
  return out
}
const startWord = (begun) => (begun ? 'Continue' : 'Start')
// The first press into a lobby leads to its own page; after that the button goes where it says. The introduction
// comes first either way (introFirst).
function enterLobby(id, go) {
  if (!id || state.lobbyView === id || LIntro.visited(id) || begunLobbies().has(id) || !knownLobbies().some((l) => l.id === id)) return go()
  return openLobby(id)
}
const enterSet = (id) => enterLobby(state.sets.find((s) => s.id === id)?.lobby, () => openSetView(id))
const enterTask = (id) => enterLobby(setOf(rowOf(id))?.lobby, () => openTask(id))
const enterTopic = (lid, tid) => enterLobby(tid ? lid : null, () => openLobby(lid, tid || null))
// Lobbies are cards (a card per lobby, grouped by area). The map view was taken away on 2026-12-18; mapHtml() still
// draws the map for ⌘K.
const lobbiesMode = () => 'cards'
function lobbyCard(l, refs, begun) {
  const p = Lobbies.lobbyProgress(l, state.sets, tasksOf, refs)
  const inNb = state.sets.some((s) => s.lobby === l.id)
  const pct = p.total ? Math.round((100 * p.done) / p.total) : 0
  // per level: done of all, as chips with their cap
  const lv = {}
  for (const tp of l.topics || []) for (const ps of tp.sets || []) {
    const pr = Lobbies.packSetProgress(ps, Lobbies.findNotebookSet(state.sets, Lobbies.packSetKey(l.id, tp.id, ps)), tasksOf, refs)
    const x = (lv[ps.level] ||= { done: 0, total: 0 })
    x.done += pr.done
    x.total += pr.total
  }
  // the tier strip: one even column per level in the lobby (cap, a short bar in the level's colour, done of all), so the
  // tiers read as a row of their own colours rather than a wrap of chips
  const chips = Lobbies.LEVEL_ORDER.filter((k) => lv[k]?.total).map((k) => `<span class="lvt lv-${k}${lv[k].done === lv[k].total ? ' full' : ''}" title="${esc(Lobbies.levelName(k))}: ${lv[k].done} of ${lv[k].total} done" style="--p:${Math.round((100 * lv[k].done) / lv[k].total)}%">${lvCap(k)}<span class="num">${lv[k].done}<small>/${lv[k].total}</small></span><i aria-hidden="true"></i></span>`).join('')
  // the next set: the first unfinished one in the notebook, in the lobby's order
  let next = null
  for (const tp of l.topics || []) {
    for (const ps of tp.sets || []) {
      const set = Lobbies.findNotebookSet(state.sets, Lobbies.packSetKey(l.id, tp.id, ps))
      if (!set) continue
      const pr = Lobbies.packSetProgress(ps, set, tasksOf, refs)
      if (pr.total && pr.done < pr.total) {
        next = { set, tp }
        break
      }
    }
    if (next) break
  }
  const uni = l.kind === 'purple'
  // The card is a lit panel in the lobby's own tone (public/lit.js). It stays still; its name, its topics (the three
  // in hand: the first ones not finished yet), the pill and "All topics" are the buttons.
  const tone = Lit.toneOf(l.id, { space: state.space, uni })
  const tps = (l.topics || []).map((tp) => ({ tp, pr: topicProgress(l, tp, refs) }))
  const firstOpen = Math.max(0, Math.min(tps.findIndex((x) => !(x.pr.total && x.pr.done === x.pr.total)), tps.length - 3))
  const rows = tps.slice(firstOpen, firstOpen + 3).map(({ tp, pr }) => `<a class="lit-row" href="#lobby=${esc(l.id)}/${esc(tp.id)}" data-lobby-topic="${esc(l.id)}/${esc(tp.id)}"><span class="dot${pr.total && pr.done === pr.total ? ' full' : pr.done ? ' part' : ''}" aria-hidden="true"></span><span class="t">${lobbyTex(tp.title)}</span><span class="n${pr.total ? '' : ' none'}">${pr.total ? `${pr.done} / ${pr.total}` : 'No tasks'}</span>${Lit.CHEV}</a>`).join('')
  // (phones show the first half only: phone.css)
  const eyeA = [uni ? 'University' : '', ...lobbyCourses(l)].filter(Boolean).map((x, i) => `<span${uni && i ? ' class="lc-size"' : ''}>${i ? ' · ' : ''}${esc(x)}</span>`).join('')
  // a lobby in the making has no ready tasks: its size is the notebook's own tasks, as its rows count them
  const size = l.planned ? tps.reduce((a, x) => a + x.pr.total, 0) : l.taskCount
  const eye = `${eyeA ? `<span>${eyeA}</span>` : ''}<span class="lc-size">${eyeA ? ' · ' : ''}${plural(l.topics.length, 'topic', 'topics')} · ${plural(size, 'task', 'tasks')}</span>`
  const go = startWord(begun.has(l.id))
  const pill = next
    ? `<a class="lit-pill lc-next" href="#set=${esc(next.set.id)}" data-set="${esc(next.set.id)}" title="${esc(`${go}: ${next.tp.title}`)}">${go}${Lit.CHEV}</a>`
    : `<a class="lit-pill lc-next" href="#lobby=${esc(l.id)}" data-lobby-open="${esc(l.id)}">${inNb || (l.planned && !p.total) ? 'Open' : 'Start'}${Lit.CHEV}</a>`
  // a lobby in the making says how far it is: a cell per topic, filled once the topic has tasks
  const filled = tps.filter((x) => x.pr.total).length
  const making = l.planned
    ? `<div class="lc-make"><span class="cells" aria-hidden="true">${tps.map((x) => `<i${x.pr.total ? ' class="on"' : ''}></i>`).join('')}</span><span class="lc-of">${filled} of ${tps.length} topics have tasks</span></div>`
    : ''
  return `<div class="lobby-card ${Lit.litCls(tone)} ${areaCls(l)}${uni ? ' purple' : ''}${l.planned ? ' planned' : ''}" data-lobby="${esc(l.id)}" style="${Lit.styleOf(tone)}">${Lit.artHtml(tone)}
    ${l.planned ? `<span class="lc-state" title="${MAKING_TIP}">In the making</span>` : ''}
    <div class="lc-head"><span class="lc-eye">${eye}${uni ? '<span class="ldot purple" aria-hidden="true"></span>' : ''}</span>
    <div class="lc-name">${bandTile(l)}<a class="lc-title lit-go" href="#lobby=${esc(l.id)}" data-lobby-open="${esc(l.id)}">${esc(l.title)}${l.planned ? '<span class="sr-only"> (in the making)</span>' : ''}${Lit.CHEV}</a></div>
    <span class="lc-blurb">${lobbyTex(l.blurb)}</span></div>
    ${rows ? `<div class="lit-glass">${rows}</div>` : ''}
    ${chips ? `<div class="lc-lv">${chips}</div>` : ''}
    ${making}
    <div class="lc-foot">${pill}<a class="lit-go on-art" href="#lobby=${esc(l.id)}" data-lobby-open="${esc(l.id)}">All ${plural(l.topics.length, 'topic', 'topics')}${Lit.CHEV}</a><span class="sp"></span>${p.total && inNb ? `<span class="lc-done" title="${esc(`${p.done} of ${p.total} tasks done`)}">${pct}%</span>` : ''}</div>
  </div>`
}
// A page that comes back with nothing changed keeps what it has: the browser does not take it apart and lay out the
// same thing again. Returns whether anything was put in place.
const putHtmls = new WeakMap() // element -> { html, first }
function putHtml(el, html) {
  const had = putHtmls.get(el)
  if (had && had.html === html && el.firstChild && el.firstChild === had.first) return false
  el.innerHTML = html
  putHtmls.set(el, { html, first: el.firstChild })
  return true
}
// A search in a long notebook leaves a thousand rows and more. The first ones are there with the key, the rest come
// between the keys, so no letter waits for the list. Only for another search: a list that is only drawn again
// keeps every row, or the column would lose its place.
const ROWS_AT_ONCE = 150
const listRest = { timer: 0, query: null }
function putRows(el, html, query) {
  const another = query !== listRest.query
  listRest.query = query
  const had = putHtmls.get(el)
  if (had && had.html === html && el.firstChild && el.firstChild === had.first) return false
  const rows = html.split(/(?=<li )/)
  el.classList.toggle('long', rows.length > 100)
  clearTimeout(listRest.timer)
  if (query == null || !another || rows.length <= ROWS_AT_ONCE * 2) return putChanged(el, html, rows, had)
  el.innerHTML = rows.slice(0, ROWS_AT_ONCE).join('')
  putHtmls.set(el, { html, first: el.firstChild })
  let at = ROWS_AT_ONCE
  const more = () => {
    el.insertAdjacentHTML('beforeend', rows.slice(at, at + ROWS_AT_ONCE * 2).join(''))
    at += ROWS_AT_ONCE * 2
    if (at < rows.length) listRest.timer = setTimeout(more, 30)
  }
  listRest.timer = setTimeout(more, 30)
  return true
}
// Rows that say the same as before stay in the page. With as many rows as before, a row that changed is changed where it
// stands (its attributes, and what is in it); with more or fewer, what lies between the first and the last row that
// changed is made anew. Opening the next task made every row of the sidebar again to move one highlight, and the
// browser styled and laid out all of them. The rows are the list's only children, each a text that begins with "<li ".
function putChanged(el, html, rows, had) {
  const old = had?.rows
  const kids = el.children
  const whole = () => {
    el.innerHTML = html
    putHtmls.set(el, { html, first: el.firstChild, rows: kids.length === rows.length ? rows : null })
    return true
  }
  if (!old || el.firstChild !== had.first || kids.length !== old.length || !rows[0].startsWith('<li ')) return whole()
  if (old.length === rows.length) {
    // a row that comes or goes makes the browser style all the rows after it again: one that only changes does not
    for (let i = 0; i < rows.length; i++) if (old[i] !== rows[i] && !sameRow(kids[i], rows[i])) return whole()
  } else {
    const n = Math.min(old.length, rows.length)
    let a = 0
    while (a < n && old[a] === rows[a]) a++
    let b = 0
    while (b < n - a && old[old.length - 1 - b] === rows[rows.length - 1 - b]) b++
    const range = document.createRange()
    if (a < kids.length) range.setStartBefore(kids[a])
    else range.setStart(el, el.childNodes.length)
    const next = kids[old.length - b]
    if (next) range.setEndBefore(next)
    else range.setEnd(el, el.childNodes.length)
    range.deleteContents()
    const mid = rows.slice(a, rows.length - b).join('')
    if (mid) range.insertNode(range.createContextualFragment(mid))
    if (kids.length !== rows.length) return whole()
  }
  putHtmls.set(el, { html, first: el.firstChild, rows })
  return true
}
// makes a row of the page say what its new text says, without taking it out of the page
const rowMold = document.createElement('template')
function sameRow(li, html) {
  rowMold.innerHTML = html
  const to = rowMold.content.firstElementChild
  if (!to || to.tagName !== li.tagName || rowMold.content.childElementCount !== 1) return false
  for (const a of [...li.attributes]) if (!to.hasAttribute(a.name)) li.removeAttribute(a.name)
  for (const a of to.attributes) if (li.getAttribute(a.name) !== a.value) li.setAttribute(a.name, a.value)
  if (li.innerHTML !== to.innerHTML) li.replaceChildren(...to.childNodes)
  return true
}
async function renderLobbies() {
  const grid = $('#lobby-grid')
  $('#lobbies-title').textContent = `${SPACE_NAME[state.space]} lobbies`
  let list
  try {
    list = await loadCatalog()
  } catch {
    grid.innerHTML = '<p class="empty">The lobbies could not be loaded. Reload the page to try again.</p>'
    return
  }
  const refs = haveRefs()
  const begun = begunLobbies()
  const mine = spaceLobbies(list)
  const mode = lobbiesMode()
  const areas = spaceAreas()
  const nLobbies = areas.reduce((a, x) => a + x.lobbies.length, 0)
  $('#lobbies-eyebrow').textContent = nLobbies ? `${SPACE_NAME[state.space]} · ${plural(areas.length, 'area', 'areas')} · ${plural(nLobbies, 'lobby', 'lobbies')}` : SPACE_NAME[state.space]
  $('#lobbies-title').textContent = mode === 'map' && nLobbies ? 'The map' : inAssembly() ? 'Lobbies' : `${SPACE_NAME[state.space]} lobbies`
  for (const b of document.querySelectorAll('#lobbies-mode [data-mode]')) b.setAttribute('aria-pressed', String(b.dataset.mode === mode))
  $('#lobbies-mode').classList.toggle('hidden', !nLobbies)
  $('#lobbies-view').dataset.mode = mode
  if (!nLobbies) {
    grid.innerHTML = !list.length && !planned.length
      ? '<p class="note">There are no ready-made tasks in this copy of Desq. Open a blank page, or import tasks of your own.</p>'
      : inAssembly()
      ? '<p class="note">Assembly has no lobbies of its own: it puts documents together from the answers and formulas you write in Mathematics and Physics. Their lobbies are in those spaces.</p>'
      : `<p class="note">${SPACE_NAME[state.space]} is its own place, with its own tasks, sets and progress. There are no ${SPACE_NAME[state.space].toLowerCase()} lobbies in Desq yet: write or paste a task with ${state.member ? 'New task' : 'New page'}, and group tasks with New set.</p>`
  } else if (mode === 'map') {
    grid.innerHTML = mapHtml()
  } else {
    const jump = areas.length > 1 ? `<nav class="area-jump" aria-label="Areas">${areas.filter((a) => a.lobbies.length).map((a) => `<button type="button" data-area-jump="${esc(a.id)}">${esc(a.title)}</button>`).join('')}</nav>` : ''
    putHtml(grid, jump + areas.map((a) => {
      const live = a.lobbies
      if (!live.length) return ''
      const p = live.map((l) => Lobbies.lobbyProgress(l, state.sets, tasksOf, refs)).reduce((a, x) => ({ done: a.done + x.done, total: a.total + x.total }), { done: 0, total: 0 })
      const pct = p.total ? Math.round((100 * p.done) / p.total) : 0
      return `<section class="asec a-${esc(a.id)}${live.some((l) => !l.planned) ? '' : ' planned'}"><div class="asec-h"><span class="tile" aria-hidden="true">${areaIconHtml(a.id)}</span><div><h2>${esc(a.title)}</h2><p class="muted small">${plural(live.length, 'lobby', 'lobbies')} · ${p.done} of ${p.total} tasks done${a.lobbies.some((l) => l.planned) ? ` · ${a.lobbies.filter((l) => l.planned).length} in the making` : ''}</p></div><span class="asec-bar"><span class="bar area"><i style="width:${pct}%"></i></span><span class="num">${pct}%</span></span></div>
        <div class="lcards">${live.map((l) => lobbyCard(l, refs, begun)).join('')}</div></section>`
    }).join(''))
  }
  grid.removeAttribute('aria-busy')
  $('#lobbies-view .legend').classList.toggle('hidden', !mine.length && !nLobbies)
  renderSortOffer()
}

const lobbyGroup = (lobby, p, missing = p.missing) => ({ set: p.set, create: p.create, bodies: missing.map((t) => Lobbies.taskBody(lobby, p.ps, t)) })

// ---- opening one lobby task (the Start page's ready tasks, Today's "Start task k"): its level set comes along, so
// the task sits where "Add" would put it and the lobby's progress counts it
async function openPackTask(lobbyId, packRef) {
  const have = state.tasks.find((t) => t.packRef === packRef)
  if (have) return openTask(have.id)
  let lobby
  try {
    lobby = await loadLobby(lobbyId)
  } catch (e) {
    return toast(`That lobby could not be loaded (${e.message}).`)
  }
  for (const tp of lobby.topics) {
    for (const ps of tp.sets) {
      if (!ps.tasks.some((t) => t.packRef === packRef)) continue
      await flushSave()
      const [p] = Lobbies.addPlan(lobby, state.sets, state.tasks, { topic: tp.id, level: ps.level, setNo: ps.setNo || 1 })
      if (p?.missing.length) {
        try {
          await addTasks([lobbyGroup(lobby, p)])
        } catch (e) {
          return toast('Could not open the task: ' + e.message)
        }
        await loadTasks()
        driveChanged()
      }
      const t = state.tasks.find((x) => x.packRef === packRef)
      return t ? openTask(t.id) : toast('Could not open the task.')
    }
  }
  toast('That task is not in the lobby any more.')
}

// ---- the home: Start (not signed in) or Today (signed in)
// Every task's gradings in short, kept until the task list changes: asking each time took 4–5 s on a large notebook.
const progressMemo = { rows: null, p: null, here: false, last: null }
function progressDocs() {
  if (progressMemo.p && Progress.sameRows(progressMemo.rows, state.tasks)) return progressMemo.p
  progressMemo.rows = Progress.copyRows(state.tasks)
  progressMemo.here = false
  const p = store.progressData()
  p.then(
    (docs) => {
      progressMemo.last = docs
      if (progressMemo.p === p) progressMemo.here = true
    },
    () => progressMemo.p === p && (progressMemo.p = null),
  )
  return (progressMemo.p = p)
}
// whether Today and Progress can be drawn from what is here already
const progressReady = () => Boolean(catalog && progressMemo.p && progressMemo.here && Progress.sameRows(progressMemo.rows, state.tasks))
// What Today is drawn from until the gradings are here: those that came last, and of a task graded since then the row's own
const progressSoFar = () => Progress.standIn(state.tasks, progressMemo.last)
const TODAY_WAITS = 400 // ms: gradings that take longer fill in afterwards
const homeUi = { token: 0 }

// ---- the header band's picture (public/bands.js). A home render keeps the band that is up when it is of the same
// space: its picture goes on (no second entry animation, no empty frame) and only the text and cards around it change.
const bandUi = { h: {}, ro: null }
function bandGeometry(band) {
  const box = band.getBoundingClientRect()
  const text = [...band.children].find((c) => !c.matches('.band-art, .goal, .demo, .card'))
  const card = band.querySelector(':scope > .goal, :scope > .demo')
  let right = 0
  // the text's own right edge: where its words end (the boxes holding them may be wider)
  const range = document.createRange()
  for (const el of text ? text.querySelectorAll('h1, p, .row > *') : []) {
    range.selectNodeContents(el)
    right = Math.max(right, range.getBoundingClientRect().right - box.left)
  }
  const from = right ? right + 40 : box.width * 0.42
  const to = card && card.offsetParent ? card.getBoundingClientRect().left - box.left - 24 : box.width - 24
  return { w: box.width, h: box.height, from, to }
}
// onRead: what else has to read the page, done while its layout is known and before the picture changes it
function paintBand(band, { still = false, onRead = null } = {}) {
  if (!band || !['math', 'physics'].includes(state.space)) return
  // the visitor's start band leaves no gap between its words and the example: the graph is drawn in the example
  // card itself (Bands.demoPlot), the band keeps only its dots
  if (band.classList.contains('hero') && state.space === 'math') return band.querySelector(':scope > .band-art')?.remove()
  const g = bandGeometry(band)
  onRead?.()
  const old = band.querySelector(':scope > .band-art')
  if (old && old.dataset.space === state.space) {
    const k = JSON.parse(old.dataset.g || '{}')
    // close enough: keep the picture as it is (its animation runs on)
    if (Math.abs(k.w - g.w) < 24 && Math.abs(k.h - g.h) < 24 && Math.abs(k.from - g.from) < 48 && Math.abs(k.to - g.to) < 48) return
  }
  const t = document.createElement('template')
  t.innerHTML = Bands.art(state.space, { ...g, still: still || Boolean(old && performance.now() - Number(old.dataset.at || 0) > 1600) })
  const svg = t.content.firstElementChild
  if (!svg) return
  svg.dataset.space = state.space
  svg.dataset.g = JSON.stringify({ w: g.w, h: g.h, from: g.from, to: g.to })
  svg.dataset.at = old?.dataset.at || String(performance.now())
  if (old) old.replaceWith(svg)
  else band.prepend(svg)
  // drawn once: a page that is hidden and shown again begins its animations anew
  setTimeout(() => svg.classList.add('still'), 1900)
  if (!band.classList.contains('waiting')) bandUi.h[state.space] = Math.round(g.h)
  // a resize (the window, the sidebar, the goal card wrapping) draws it again (without the entry once that is over)
  if (!bandUi.ro) bandUi.ro = new ResizeObserver((es) => es.forEach((e) => e.target.isConnected && paintBand(e.target)))
  bandUi.ro.observe(band)
}
// Puts a home page in place. The band stays when the space is the same, and an unchanged page is left as it is (keep).
// first: writes more into the new page; what it returns runs once the page is laid out.
function setHome(host, html, { keep = false, first = null } = {}) {
  const had = putHtmls.get(host)
  if (keep && had && had.html === html && host.firstChild && host.firstChild === had.first) {
    first?.()?.()
    return
  }

  const t = document.createElement('template')
  t.innerHTML = html
  const nb = t.content.querySelector(':scope > .hello, :scope > .hero')
  const ob = host.querySelector(':scope > .hello, :scope > .hero')
  const art = ob?.querySelector(':scope > .band-art')
  requestAnimationFrame(tintScreen)
  queueMicrotask(mark) // the sheet over Today is made anew, and closed
  if (nb && ob && art && art.dataset.space === state.space && ob.classList.contains('hello') === nb.classList.contains('hello')) {
    for (const c of [...ob.childNodes]) if (c !== art) c.remove()
    ob.append(...nb.childNodes)
    for (const a of [...ob.attributes]) if (!nb.hasAttribute(a.name)) ob.removeAttribute(a.name)
    for (const a of [...nb.attributes]) ob.setAttribute(a.name, a.value)
    for (const c of [...host.childNodes]) if (c !== ob) c.remove()
    const kids = [...t.content.childNodes]
    const i = kids.indexOf(nb)
    ob.before(...kids.slice(0, i))
    ob.after(...kids.slice(i + 1))
    putHtmls.set(host, { html, first: host.firstChild })
    paintBand(ob, { onRead: first?.() })
    return
  }
  host.replaceChildren(t.content)
  putHtmls.set(host, { html, first: host.firstChild })
  paintBand(host.querySelector(':scope > .hello, :scope > .hero'), { onRead: first?.() })
}
// Today (welcome back, the plan, your map) is the home of anyone with work in the notebook; the introduction (Start)
// is for a visitor whose notebook is still empty
const showToday = () => state.member || state.tasks.length > 0
async function renderHome() {
  const token = ++homeUi.token
  const host = $('#home-body')
  // the home of the space being left must not stay up while this one loads (Assembly's yellow lines showed in the
  // Mathematics band for a moment): its band comes first, empty, with this space's own lattice, and stays put
  if (host.dataset.space !== state.space) {
    host.dataset.space = state.space
    if (!inAssembly()) setHome(host, `<div class="${showToday() ? `hello${helloLit().cls}` : 'hero'} waiting" aria-hidden="true" style="${showToday() ? helloLit().style.replace(/^ style="|"$/g, '') : ''}${bandUi.h[state.space] ? `;min-height: ${bandUi.h[state.space]}px` : ''}">${showToday() ? helloLit().art : ''}</div>${showToday() ? '<div class="home-wait" role="status" aria-label="Loading your plan"><i></i><i></i><i></i></div>' : ''}`)
  }
  if (inAssembly()) await AssemblyUi.renderHome(host, () => token === homeUi.token && inAssembly())
  else if (showToday()) await renderToday(host, token)
  else await renderStart(host, token)
  if (token === homeUi.token) host.removeAttribute('aria-busy')
  applySpaceLabels()
  renderCrumb()
}

// Start: the math-editor software for visitors. The demo shows what a checked answer looks like (an example, said so).
const DEMO = [
  ['ok', 'x³ − 4x ≥ 0', 'OK', 'The inequality as given.'],
  ['ok', 'x(x − 2)(x + 2) ≥ 0', 'OK', 'Factored correctly.'],
  ['warn', 'x ≥ 2', 'Check', 'Some solutions of the previous line are missing here.'],
  ['ok', '−2 ≤ x ≤ 0 ∨ x ≥ 2', 'OK', 'Equivalent to step 2.'],
]
// the Physics space shows a physics answer (the same one as the introduction page), not the inequality
const DEMO_PHYS = [
  ['ok', 'v² = v₀² + 2as', 'OK', 'Constant acceleration; time is not needed.'],
  ['ok', 'a = (v² − v₀²) / 2s', 'OK', 'Solved for a correctly.'],
  ['ok', 'a = (0 − 25²) / (2 · 50) m/s²', 'OK', 'Values substituted.'],
  ['warn', 'a = 6.25 m/s²', 'Check', 'Sign lost: the line above gives −6.25 m/s².'],
]
// four ready tasks: the first task of these topics, one per area (whatever the lobbies hold today)
const READY = [['algebra-1', 'inequalities'], ['trig-1', null], ['algebra-2', null], ['proof', null]]
async function readyTasks() {
  const out = []
  for (const [lid, tid] of READY) {
    try {
      const l = await loadLobby(lid)
      const tp = (tid && l.topics.find((t) => t.id === tid)) || l.topics[0]
      const ps = tp?.sets.find((s) => String(s.level) === '1') || tp?.sets[0]
      const t = ps?.tasks[0]
      if (t) out.push({ lobby: l, tp, ps, t })
    } catch {}
  }
  return out
}
// the sample notebook is made of this lobby's tasks: a copy of Desq without ready-made tasks has none
const hasSample = () => !catalog || catalog.some((l) => l.id === 'algebra-1')
async function renderStart(host, token) {
  const isMath = state.space === 'math'
  const demo = (isMath ? DEMO : DEMO_PHYS).map(([st, f, w, m]) => `<div class="dstep ${st === 'warn' ? 'warn' : ''}"><span class="mk ${st}" aria-hidden="true"></span><div><div class="fm f">${esc(f)}</div><div class="msg"><b>${w}</b> · ${esc(m)}</div></div></div>`).join('')
  const m = modKey()
  const head = `<div class="hero"><span class="hero-dots" aria-hidden="true"><i></i><i></i><i></i></span>
    <div class="hc"><p class="eyebrow">${SPACE_NAME[state.space]} · exam-style notebook · free, no account</p>
      <h1>Write the solution.<br>Every step gets checked.</h1>
      <p class="lead">Type in the matriculation exam's editor. SymPy compares each step with the one before it, and Claude grades the whole answer when you ask.</p>
      <div class="row hero-acts"><button type="button" class="btn primary lg" data-home-act="blank">${ic('plus')}New blank page</button>${isMath ? '<button type="button" class="btn lg" data-home-act="sample">Open the sample</button>' : ''}<span class="hero-free">Free, no account</span><a class="lnk hero-intro" href="welcome.html">Introduction →</a></div>
      <p class="keys-line">Formulas with <kbd>Ctrl</kbd> <kbd>E</kbd> · search with <kbd>${m} K</kbd> · nothing leaves this browser until you check or grade</p></div>
    <div class="card demo hc" role="figure" aria-label="Example: how a checked answer looks"><div class="dh"><span class="eyebrow">Example answer</span><span class="grow"></span><span class="pill ok">${ic('ok')}3 OK</span><span class="pill warn">${ic('warn')}1 to check</span></div>${isMath ? `<div class="demo-plot">${Bands.demoPlot()}</div>` : ''}<div class="db">${demo}</div></div></div>`
  setHome(host, `${head}${buildersHtml()}<div class="cols" id="start-cols"></div>`)
  let list = []
  try {
    list = spaceLobbies(await loadCatalog())
  } catch {}
  const ready = isMath ? await readyTasks() : []
  if (token !== homeUi.token) return
  startUi.ready = ready
  if (!hasSample()) host.querySelector('[data-home-act="sample"]')?.remove()
  const cards = ready.map(({ lobby, ps, t }, i) => {
    const mode = Lobbies.levelMode(lobby.kind, ps.level)
    return `<button type="button" class="qcard a-${areaOf(lobby.id)}" data-ready="${i}">
      <span class="qm"><span class="tile s" aria-hidden="true">${glyphHtml(lobby.id)}</span><span>${ldot(ps.level)}${esc(lobby.title)} · ${esc(t.maxPoints)} p${mode === 'scored' ? ' · scored' : ''}</span></span>
      <span class="qt">${esc(t.title)}</span><span class="qs">${byLang('span', richText(t.promptMd || ''), t.promptFiMd && richText(t.promptFiMd))}</span><span class="qo">Open →</span></button>`
  }).join('')
  $('#start-cols').innerHTML = `<section><div class="sech"><h2>Start from a task</h2><span class="muted small">opens straight in the editor</span><span class="grow"></span>${list.length ? '<a class="lnk small" href="#lobbies">All lobbies →</a>' : ''}</div>
      ${cards ? `<div class="qgrid">${cards}</div>` : `<p class="note">${catalog && !catalog.length ? 'There are no ready-made tasks in this copy of Desq. Open a blank page, or import tasks of your own.' : isMath ? 'The ready tasks could not be loaded. A blank page works.' : 'Physics pages work today: open a blank page and write. There are no physics lobbies in Desq yet.'}</p>`}</section>`
}
const startUi = { ready: [] }

// ---- Today: a restrained game layer. Points, done/total and levels only: no streaks, no confetti, no XP.
const GOAL_KEY = 'desq-goal'
function weeklyGoal() {
  try {
    const n = Number(localStorage.getItem(GOAL_KEY))
    return n >= 1 && n <= 200 ? Math.round(n) : 10
  } catch {
    return 10
  }
}
const startOfWeek = (d = new Date()) => {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7)) // Monday
  return x
}
const dayKey = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
const pctOf = (p, max) => Math.round((100 * p) / (max || 12))
// the first name from the Google sign-in, if this browser has it (auth.remember keeps it)
function firstName() {
  try {
    return state.config?.user && !byMicrosoft() ? localStorage.getItem('desq-name') || '' : ''
  } catch {
    return ''
  }
}
// pips for a set: done (≥ 75% ok, else warn), the one in hand (now), the rest empty
const pipsHtml = (set, nowId) => {
  const ts = set ? tasksOf(set) : []
  return ts.length > 16 ? '' : pipsOf(ts, ts.findIndex((t) => t.id === nowId))
}
const pipsOf = (ts, now) => {
  if (!ts.length) return ''
  return `<span class="pips" aria-hidden="true">${ts.map((t, i) => `<i class="${i === now ? 'now' : t.lastScore != null ? (pctOf(t.lastScore, t.maxPoints) >= 75 ? 'ok' : 'warn') : ''}"></i>`).join('')}</span>`
}
const setLabel = (set) => (set?.lobby ? `${lobbyTitle(set.lobby)} · ${Lobbies.levelShort(set.level)}${set.setNo > 1 ? ` · set ${set.setNo}` : ''}` : set?.title || '')
// the catalog's pack sets of the lobbies this notebook has, in order, with their progress
function packSetsInNotebook(cat) {
  const refs = haveRefs()
  const out = []
  for (const l of spaceLobbies(cat)) {
    if (!state.sets.some((s) => s.lobby === l.id)) continue
    for (const tp of l.topics) {
      for (const ps of tp.sets) {
        const set = Lobbies.findNotebookSet(state.sets, Lobbies.packSetKey(l.id, tp.id, ps))
        out.push({ l, tp, ps, set, pr: Lobbies.packSetProgress(ps, set, tasksOf, refs) })
      }
    }
  }
  return out
}
// Today's first step: a lit panel in the colours of the lobby it belongs to (or of the space); only its pill is a button
// the greeting band as a lit panel in the space's own tone (Assembly keeps its paper band)
const helloLit = () => {
  if (!['math', 'physics'].includes(state.space)) return { cls: '', style: '', art: '' }
  const tone = Lit.toneOf(null, { space: state.space })
  return { cls: ` ${Lit.litCls(tone)}`, style: ` style="${Lit.styleOf(tone)}"`, art: Lit.artHtml(tone) }
}
const litQuest = (tone, cls, k, title, meta, pips, go, attrs) => `<div class="quest first ${Lit.litCls(tone)} ${cls}" style="${Lit.styleOf(tone)}">${Lit.artHtml(tone)}<span class="k">${k}</span><b>${esc(title)}</b><span class="muted small">${esc(meta)}</span>${pips}<button type="button" class="lit-pill" ${attrs}>${go}${Lit.CHEV}</button></div>`
// milestones: a finished level (every task done), a mastered skill, or full points on a first try without help.
// Nothing else earns one.
function milestones(path, mine) {
  const earned = []
  for (const x of path) {
    if (!x.set || !x.pr.total || x.pr.done < x.pr.total || x.pr.missing) continue
    const at = tasksOf(x.set).reduce((m, t) => (String(t.gradedAt || '') > m ? String(t.gradedAt) : m), '')
    earned.push({ at, area: areaOf(x.l.id), g: Lobbies.levelShort(x.ps.level), n: `Level ${Lobbies.levelShort(x.ps.level)} cleared`, l: x.tp.title, href: `#set=${x.set.id}` })
  }
  for (const t of mine) {
    const f = t.first
    if (!f || f.help || Number(f.points) < Number(f.max || t.maxPoints || 12) || hideScores(setOf(t)) || Learning.isMechanical(t, setOf(t))) continue
    earned.push({ at: String(f.at || ''), area: areaOf(setOf(t)?.lobby), g: `${f.max}/${f.max}`, n: 'Full points, first try', l: nameOf(t) || 'Untitled task', href: `#${t.id}` })
  }
  const skillStates = Learning.skillStates(learningRows(mine), { hidden: (t) => hideScores(setOf(t)) })
  for (const st of skillStates.values()) {
    if (st.mastered) earned.push({ at: String(st.last?.at || ''), area: 'none', g: '✓', n: 'Skill mastered', l: st.skill, href: '#progress' })
  }
  earned.sort((a, b) => b.at.localeCompare(a.at))
  const close = path.filter((x) => x.set && x.pr.total && x.pr.done < x.pr.total && x.pr.done > 0).sort((a, b) => (a.pr.total - a.pr.done) - (b.pr.total - b.pr.done)).slice(0, 2)
  const medal = (m, off) => `<a class="medal a-${m.area}${off ? ' off' : ''}" href="${m.href}"><span class="tile" aria-hidden="true">${esc(m.g)}</span><b>${esc(m.n)}</b><span class="l">${esc(m.l)}</span></a>`
  const medals = earned.slice(0, 6).map((m) => medal(m, false)).join('') +
    close.map((x) => medal({ area: areaOf(x.l.id), g: Lobbies.levelShort(x.ps.level), n: `${plural(x.pr.total - x.pr.done, 'task', 'tasks')} to go`, l: `${x.tp.title} · ${Lobbies.levelShort(x.ps.level)}`, href: `#set=${x.set.id}` }, true)).join('')
  return { medals, n: earned.length }
}
const isUniLobby = (id) => !!id && [...(catalog || []), ...(planned || [])].some((l) => l.id === id && l.kind === 'purple')
// ---- quiet notes on Today (public/nudges.js): one slim line, on by default, Settings → Reminders
const nudgeUi = { ctx: null, note: null }
const readJson = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null')
  } catch {
    return null
  }
}
const nudgePrefs = () => Nudges.cleanPrefs(readJson(Nudges.PREFS_KEY))
const nudgeQuiet = () => readJson(Nudges.QUIET_KEY) || {}
function setNudgePrefs(patch) {
  setPref(Nudges.PREFS_KEY, JSON.stringify({ ...nudgePrefs(), ...patch }))
  if (state.view === 'empty') renderHome()
}
function nudgeContext({ mine, due, cont, contGo, road, next, path, gradings, thisWeek, goal }) {
  const open = (t) => !hideScores(setOf(t)) && !examSet(t)
  const fixes = mine
    .filter((t) => open(t) && t.lastScore != null && !Learning.isDone(t) && !Learning.isMechanical(t, setOf(t)))
    .map((t) => ({ id: t.id, title: nameOf(t), points: t.lastScore, max: Number(t.maxPoints) || 12, at: t.gradedAt || t.first?.at || t.updatedAt }))
    .filter((f) => f.points >= f.max / 2 && f.at)
    .sort((a, b) => String(b.at).localeCompare(String(a.at)))
  const ungraded = mine.filter((t) => open(t) && t.answered && t.lastScore == null && t.updatedAt).map((t) => ({ id: t.id, title: nameOf(t), at: t.updatedAt })).sort((a, b) => String(b.at).localeCompare(String(a.at)))
  const nearSets = path.filter((x) => x.set && x.pr.total && x.pr.done > 0 && x.pr.done < x.pr.total).map((x) => ({ id: x.set.id, label: `${x.tp.title} · ${Lobbies.levelShort(x.ps.level)}`, left: x.pr.total - x.pr.done })).sort((a, b) => a.left - b.left)
  const lastAt = gradings.reduce((m, { g }) => (String(g.at) > m ? String(g.at) : m), '')
  return {
    review: due.map((r) => ({ skill: r.skill, task: { id: r.task.id } })),
    fixes,
    ungraded,
    nearSets,
    week: { count: thisWeek.length, goal },
    cont: road ? { road: true, title: road.title, fresh: road.go === 'Start' } : cont ? { id: cont.id, title: nameOf(cont), fresh: contGo === 'Start' } : null,
    idleDays: lastAt ? (Date.now() - new Date(lastAt)) / 864e5 : 0,
    next: next ? { key: `${next.l.id}/${next.tp.id}/${next.ps.level}`, label: `${next.tp.title} · ${Lobbies.levelShort(next.ps.level)}`, href: next.set ? `#set=${next.set.id}` : `#lobby=${next.l.id}/${next.tp.id}` } : null,
  }
}
const nudgeHtml = (n) =>
  `<div class="nudge" role="status" data-nudge-id="${esc(n.id)}"><i class="dot" aria-hidden="true"></i><span class="nt"><b>${esc(n.text)}</b>${n.detail ? `<span class="nd">${esc(n.detail)}</span>` : ''}</span><button type="button" class="btn primary small nb go" data-nudge="go">${esc(n.act)}</button><button type="button" class="nb later" data-nudge="later">Not today</button></div>`
async function onNudge(kind) {
  const n = nudgeUi.note
  if (!n) return
  setPref(Nudges.QUIET_KEY, JSON.stringify(Nudges.handle(nudgeQuiet(), n.id, { later: kind === 'later' })))
  nudgeUi.note = null
  const el = $('#home-body .nudge')
  if (kind === 'later') {
    if (el) {
      el.classList.add('out')
      el.closest('.hello-l')?.classList.remove('has-nudge')
      setTimeout(() => el.remove(), stillOn() ? 0 : 260)
    }
    return
  }
  const go = n.go || {}
  if (go.review) return startReview(go.review)
  if (go.road) return goOnward()
  if (go.task) return enterTask(go.task)
  if (go.set) return openSetView(go.set)
  if (go.href) goLink(go.href.slice(1))
}
// the browser notification, when chosen: at most once a day, only while Desq is open but out of sight
function nudgeDevice() {
  const p = nudgePrefs()
  if (!p.on || !p.device || !nudgeUi.ctx || !document.hidden || typeof Notification === 'undefined' || Notification.permission !== 'granted') return
  const q = nudgeQuiet()
  const today = Nudges.dayOf()
  if (q.notified === today) return
  const n = Nudges.pickNudge(nudgeUi.ctx, { prefs: p, quiet: q })
  if (!n) return
  setPref(Nudges.QUIET_KEY, JSON.stringify({ ...q, notified: today }))
  try {
    const note = new Notification('Desq', { body: `${I18n.t(n.text)}${n.detail ? ` · ${I18n.t(n.detail)}` : ''}`, tag: 'desq-nudge', silent: true })
    note.onclick = () => {
      window.focus()
      nudgeUi.note = n
      onNudge('go')
      note.close()
    }
  } catch {}
}
async function setNudgeDevice(on) {
  if (!on) return setNudgePrefs({ device: false })
  if (typeof Notification === 'undefined') return toast('This browser has no notifications. The note on Today stays.')
  const got = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission().catch(() => 'denied')
  if (got !== 'granted') return toast('The browser did not allow notifications. The note on Today stays.')
  setNudgePrefs({ device: true })
}
document.addEventListener('visibilitychange', () => document.hidden && setTimeout(nudgeDevice, 60e3))
setInterval(nudgeDevice, 10 * 60e3)

async function renderToday(host, token) {
  const space = state.space
  const mine = state.tasks.filter((t) => spaceOf(t.subject) === space)
  // Never wait for the gradings here: after an update they take 20 s on a big notebook, and each new task list starts
  // both them and this page again, so while tasks were being added Today never came
  const asked = progressDocs().catch(() => null)
  const [soon, cat] = await Promise.all([Promise.race([asked, new Promise((r) => setTimeout(r, TODAY_WAITS))]), loadCatalog().catch(() => [])])
  if (token !== homeUi.token || !showToday()) return
  let docs = soon || progressSoFar()
  if (!soon) asked.then((d) => d && token === homeUi.token && state.view === 'empty' && $('#me-sheet')?.hidden !== false && renderHome())
  docs = docs.filter((d) => spaceOf(d.subject) === space && !hideScores(setOf(rowOf(d.id) || d)))
  const name = firstName()
  if (!mine.length) {
    setHome(host, `<div class="hello${helloLit().cls}"${helloLit().style}>${helloLit().art}<div><h1>${space === 'physics' ? 'Physics' : name ? `Welcome, ${esc(name)}` : 'Welcome'}</h1><p class="muted">${space === 'physics' ? 'Its own place: separate tasks, sets and progress.' : 'Your notebook is empty. Start with a lobby set or a task of your own.'}</p></div></div>
      <div class="plan">${litQuest(Lit.toneOf(null, { space }), 'a-none', 'Start', `New ${space === 'physics' ? 'physics ' : ''}task`, `Write or paste a task; the editor takes formulas${space === 'physics' ? ', units and vectors' : ''}`, '', 'Open a blank page', 'data-home-act="blank"')}
      <div class="quest a-none"><span class="k">Explore</span><b>${SPACE_NAME[space]} lobbies</b><span class="muted small">${spaceLobbies(cat).length ? 'Whole areas, topic by topic, level by level' : 'No lobbies here yet'}</span><a class="go qgo" href="#lobbies">See the lobbies${Lit.CHEV}</a></div>${space === 'physics' ? '' : Today.vizWindowHtml(Today.vizTiles())}</div>${buildersHtml()}
      <p class="note" style="margin-top: 16px">Nothing graded in ${SPACE_NAME[space]} yet. Your map, milestones and activity appear here after the first graded task.</p>`)
    Today.paintPictures(host)
    Today.bindLight(host)
    return
  }
  // the week: gradings since Monday, one dot per day
  const week0 = startOfWeek()
  const gradings = docs.flatMap((d) => d.gradings.map((g) => ({ d, g })))
  const thisWeek = gradings.filter(({ g }) => new Date(g.at) >= week0)
  const goal = weeklyGoal()
  const graded = new Set(thisWeek.map(({ g }) => dayKey(new Date(g.at))))
  const today = dayKey(new Date())
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(week0)
    d.setDate(d.getDate() + i)
    const k = dayKey(d)
    return `<i class="${[graded.has(k) ? 'on' : '', k === today ? 'now' : ''].join(' ').trim()}" title="${d.toLocaleDateString('en-GB', { weekday: 'long' })}${graded.has(k) ? ': graded' : ''}"></i>`
  }).join('')
  const ringPct = Math.min(100, Math.round((100 * thisWeek.length) / goal))
  const wkPct = thisWeek.length ? Math.round((100 * thisWeek.reduce((a, { d, g }) => a + g.points / (g.max || d.maxPoints), 0)) / thisWeek.length) : null
  const due = reviewInSpace().filter(({ task }) => spaceOf(task.subject) === space)
  const open = mine.filter((t) => t.lastScore == null && t.answered).length
  // 1. continue: the latest task not graded yet
  const recent = [...mine].sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
  const cont = recent.find((t) => t.lastScore == null && !hideScores(setOf(t)))
  const contSet = cont ? setOf(cont) : null
  const contGo = startWord(!contSet?.lobby || begunLobbies().has(contSet.lobby)) // a page of one's own is always gone on with
  // whoever walks the road of Academy goes on there
  const road = academy.onward()
  // the next set on the path (the first unfinished lobby set after the one in hand): the map marks it NEXT
  const path = packSetsInNotebook(cat)
  const next = path.find((x) => x.set?.id !== contSet?.id && x.pr.total && x.pr.done < x.pr.total)
  const vizTiles = Today.vizTiles()
  // a step is a still panel: it does not move or take a click; the button at its foot does
  const card = (cls, k, title, meta, pips, go, attrs) => `<div class="quest ${cls}"><span class="k">${k}</span><b>${esc(title)}</b><span class="muted small">${esc(meta)}</span>${pips}<button type="button" class="go qgo" ${attrs}>${go}${Lit.CHEV}</button></div>`
  const nPrefs = nudgePrefs()
  nudgeUi.ctx = nudgeContext({ mine, due, cont, contGo, road, next, path, gradings, thisWeek, goal })
  nudgeUi.note = Nudges.pickNudge(nudgeUi.ctx, { prefs: nPrefs, quiet: nudgeQuiet() })
  for (const el of document.querySelectorAll('[data-tb="profile"]')) el.classList.toggle('has-due', nPrefs.on && due.length > 0)
  const plan = []
  if (road) {
    plan.push(litQuest(Lit.toneOf(road.lobby, { space, uni: isUniLobby(road.lobby) }), `a-${areaOf(road.lobby)}`, road.go, road.title, `Academy · ${road.where}`, pipsOf(road.tasks.map((t) => t.row || {}), road.at), road.go, 'data-home-act="road"'))
  } else if (cont) {
    const pos = contSet ? `task ${tasksOf(contSet).findIndex((t) => t.id === cont.id) + 1} of ${tasksOf(contSet).length}` : ''
    plan.push(litQuest(Lit.toneOf(contSet?.lobby, { space, uni: isUniLobby(contSet?.lobby) }), `a-${areaOf(contSet?.lobby)}`, contGo, nameOf(cont) || 'Untitled task', [setLabel(contSet), pos].filter(Boolean).join(' · ') || 'Not in a set', pipsHtml(contSet, cont.id), contGo, `data-open-task="${esc(cont.id)}"`))
  } else plan.push(litQuest(Lit.toneOf(null, { space }), 'a-none', 'Start', 'A new task', 'Write or paste one, or pick a lobby set', '', 'Open a blank page', 'data-home-act="blank"'))
  const r = due[0]
  if (r) {
    plan.push(card('a-none', 'Review', plural(due.length, 'task', 'tasks'), 'Skills you missed, with tasks you have not seen yet', '', 'Start', `data-review="${esc(r.task.id)}"`))
  } else plan.push(`<div class="quest quiet a-none"><span class="k">Review</span><b>Nothing to review</b><span class="muted small">A skill comes back 3, 7 and 21 days after a first try that was not done</span><a class="go qgo" href="#review">Open Review${Lit.CHEV}</a></div>`)
  // 3. Visualizers: a window onto them, a tile each, opening the one picked. Physics shows its two builders instead
  if (space !== 'physics') plan.push(Today.vizWindowHtml(vizTiles))
  // the map: topics this notebook has, level by level
  // the topics in hand and one more, or at a lobby's last topic the way on to the next lobby (public/maprows.js)
  const allTopics = []
  for (const x of path) {
    let k = allTopics.find((o) => o.l === x.l && o.tp === x.tp)
    if (!k) allTopics.push((k = { l: x.l, tp: x.tp, lobby: x.l.id, begun: false, next: false }))
    if (x.pr.done > 0 || x.pr.rows.some(workedOn)) k.begun = true
    if (x === next) k.next = true
  }
  const workedAt = (t) => String(t.gradedAt || t.updatedAt || '')
  const lastWork = mine.filter((t) => workedOn(t) && setOf(t)?.lobby).reduce((a, t) => (!a || workedAt(t) > workedAt(a) ? t : a), null)
  const refs = haveRefs()
  const onward = spaceAreas().flatMap((a) => a.lobbies).filter((l) => !l.planned).map((l) => {
    const p = Lobbies.lobbyProgress(l, state.sets, tasksOf, refs)
    return { id: l.id, l, uni: l.kind === 'purple', done: p.done, total: p.total }
  })
  const { rows: topicKeys, end: mapEnd } = pickMapRows(allTopics, { active: lastWork && setOf(lastWork).lobby, lobbies: onward })
  // M2 only where it fits: the column shows when a topic on the map has an M2 set
  const mapLevels = Lobbies.LEVEL_ORDER.filter((lv) => lv !== 'm2' || path.some((x) => String(x.ps.level) === 'm2' && topicKeys.some((k) => k.l === x.l && k.tp === x.tp)))
  const lobbyTile = (l) => `<button type="button" class="tico" data-open-lobby="${esc(l.id)}" aria-label="Open the lobby ${esc(l.title)}"><span class="tile s" aria-hidden="true">${glyphHtml(l.id)}</span><span class="lab" aria-hidden="true"><span class="tile">${glyphHtml(l.id)}</span><span><b>${esc(l.title)}</b><span class="m">Open the lobby →</span></span></span></button>`
  const mapRows = topicKeys.map(({ l, tp }) => {
    const cells = mapLevels.map((lv) => {
      const xs = path.filter((x) => x.l === l && x.tp === tp && String(x.ps.level) === lv)
      if (!xs.length) return '<span class="cell off" aria-hidden="true">—</span>'
      const done = xs.reduce((a, x) => a + x.pr.done, 0)
      const total = xs.reduce((a, x) => a + x.pr.total, 0)
      const rows = xs.flatMap((x) => x.pr.rows || [])
      const avg = Lobbies.progressOf(rows).avg
      const isNext = next && xs.includes(next)
      const inNb = xs.filter((x) => x.set)
      const cls = (isNext ? 'next' : !inNb.length ? 'add' : done && done === total ? 'full' : done ? 'part' : '') + ` lvt-${lv}` + (!isNext && avg != null && avg < 75 ? ' low' : '')
      const share = total ? Math.round((100 * done) / total) : 0
      const label = `${tp.title} ${Lobbies.levelShort(lv)}: ${done} of ${total} done${avg != null ? `, ${avg}%` : ''}${isNext ? ', the next set' : ''}`
      const attrs = inNb.length === 1 ? `data-open-set="${esc(inNb[0].set.id)}"` : `data-open-lobby="${esc(l.id)}/${esc(tp.id)}"`
      return `<button type="button" class="cell ${cls}" style="--p: ${share}%" data-k="${esc(`${l.id}/${tp.id}/${lv}`)}" ${attrs} title="${esc(label)}"><span class="sr-only">${esc(tp.title)} ${esc(Lobbies.levelShort(lv))}: </span><span>${done}/${total}</span>${isNext ? '<em>NEXT</em>' : ''}<span class="sc">${!isNext && avg != null ? `${avg}%` : ''}</span></button>`
    }).join('')
    const mineHere = path.filter((x) => x.l === l && x.tp === tp)
    const tot = { done: mineHere.reduce((a, x) => a + x.pr.done, 0), total: mineHere.reduce((a, x) => a + x.pr.total, 0) }
    return `<div class="trow a-${areaOf(l.id)}"><span class="n">${lobbyTile(l)}<span style="min-width: 0"><a class="tt" href="#lobby=${esc(l.id)}/${esc(tp.id)}">${lobbyTex(tp.title)}</a><span class="ts">${esc(l.title)} · ${tot.done}/${tot.total}</span></span></span>${cells}</div>`
  }).join('') + mapEndHtml(mapEnd, onward, lobbyTile)
  const { medals } = milestones(path, mine)
  // activity: gradings in Desq, imports through /api/import, Google Drive sync
  const act = []
  for (const { d, g } of gradings) {
    const pct = pctOf(g.points, g.max || d.maxPoints)
    const official = d.official && d.official.gradingId && d.official.gradingId === g.id
    act.push({ at: g.at, mk: pct >= 75 ? 'ok' : pct >= 45 ? 'warn' : 'err', n: `${official ? 'Official score' : 'Graded'} ${g.points} / ${g.max || d.maxPoints} · ${nameOf(rowOf(d.id) || d)}`, m: 'graded in Desq', href: `#${d.id}` })
  }
  const imports = new Map()
  for (const t of mine) {
    if (!t.importedAt) continue
    const k = `${String(t.importedAt).slice(0, 16)}|${t.setId || ''}`
    if (!imports.has(k)) imports.set(k, { at: t.importedAt, set: setOf(t), tasks: [] })
    imports.get(k).tasks.push(t)
  }
  for (const x of imports.values()) {
    act.push({ at: x.at, mk: 'cl', n: x.tasks.length === 1 && !x.set ? `Imported “${nameOf(x.tasks[0]) || 'Untitled task'}”` : `Imported ${plural(x.tasks.length, 'task', 'tasks')}${x.set ? ` into “${x.set.title || 'Untitled set'}”` : ''}`, m: 'through /api/import', href: x.set ? `#set=${x.set.id}` : `#${x.tasks[0].id}` })
  }
  if (drive.sync?.lastSync && !drive.sync.disconnected) {
    const rep = drive.report
    const changed = rep?.changedTasks?.length || 0
    act.push({ at: drive.sync.lastSync, mk: 'dr', n: changed ? `Google Drive: ${plural(changed, 'task', 'tasks')} synced` : 'Synced with Google Drive', m: `Desq/${SPACE_NAME[space]}`, href: '#connections' })
    for (const t of mine.filter((x) => x.driveConflict)) act.push({ at: drive.sync.lastSync, mk: 'warn', n: 'Edited on both sides: a Drive copy was kept', m: nameOf(t) || 'Untitled task', href: `#${t.id}` })
  }
  act.sort((a, b) => String(b.at).localeCompare(String(a.at)))
  const actHtml = act.slice(0, 6).map((a) => `<li class="li"><span class="mk b ${a.mk}" aria-hidden="true"></span><span class="x"><a href="${a.href}">${esc(a.n)}</a><span>${esc(a.m)} · ${esc(timeShort(a.at))}</span></span></li>`).join('')
  const sub = [SPACE_NAME[space], open ? `${plural(open, 'task', 'tasks')} answered, not graded` : '', due.length ? `${due.length} to review` : ''].filter(Boolean).join(' · ')
  // the page holds the greeting, the plan and the map, and does not scroll. The greeting opens a sheet with the rest:
  // milestones, activity and the week.
  setHome(host, `
    <div class="hello${helloLit().cls}"${helloLit().style}>${helloLit().art}<div class="hello-l${nudgeUi.note ? ' has-nudge' : ''}"><button type="button" class="mebtn" data-me="open" aria-haspopup="dialog" aria-controls="me-sheet" aria-label="${name ? `Welcome back, ${esc(name)}` : 'Welcome back'}. ${esc(sub)}. Open milestones, activity and this week"><h1>${name ? `Welcome back, ${esc(name)}` : 'Welcome back'}<span class="chevd" aria-hidden="true">${ic('next')}</span></h1><p class="muted">${esc(sub)}</p></button>${nudgeUi.note ? nudgeHtml(nudgeUi.note) : ''}</div>
      <div class="card goal${thisWeek.length >= goal ? ' reached' : ''}">${thisWeek.length >= goal ? goalWonHtml(thisWeek.length, goal) : `<div class="ring s" style="background: conic-gradient(var(--ok) ${ringPct}%, var(--track) 0)" role="img" aria-label="${thisWeek.length} of ${goal} graded this week"><div class="ring-in${thisWeek.length > 99 ? ' solo wide' : ''}"><b>${thisWeek.length}</b><span>/ ${goal}</span></div></div>`}
        <div><div class="eyebrow">Weekly goal${thisWeek.length >= goal ? ' reached' : ''}</div><b>${thisWeek.length >= goal ? `${plural(thisWeek.length, 'task', 'tasks')} graded` : `${thisWeek.length} of ${goal} tasks graded`}</b>${thisWeek.length >= 2 * goal ? `<a class="lnk small goal-up" href="#settings">Goal is ${goal}: raise it</a>` : ''}<div class="week" role="img" aria-label="Days of this week with a grading">${days}</div></div></div></div>
    <div class="stats3"><div><b>${thisWeek.length}</b><span>graded this week</span></div><div><b class="${pctClass(wkPct)}">${pctText(wkPct)}</b><span>of points</span></div><a href="#review"${due.length ? ' class="due"' : ''}><b>${due.length}</b><span>to review</span></a></div>
    <div class="plan" aria-label="Today's plan">${plan.join('')}</div>${buildersHtml()}
    ${mapRows ? `<div class="sech" style="margin-top: 24px"><h2>Your map</h2><span class="grow"></span><a class="lnk small" href="#lobbies">All lobbies →</a></div>
      <div class="card map-card">${yourMapHtml(topicKeys.map((k) => k.l.id))}<div class="ym-rows" style="--lvn: ${mapLevels.length}"><div class="trow h"><span>Topic</span>${[['m', 'M', 'Drills'], ['m2', 'M2', 'Hard drills'], ['1', 'I', 'Book'], ['2', 'II', 'Matric B'], ['pink', 'III', 'Beyond']].filter(([lv]) => mapLevels.includes(lv)).map(([lv, a, b]) => `<span class="lvh lvh-${lv}"><span class="lvcap s lv-${lv}" aria-hidden="true">${a}</span><span class="lv-long">${b}</span></span>`).join('')}</div>${mapRows}</div></div>` : ''}
    <div class="meover" id="me-sheet" role="dialog" aria-modal="true" aria-labelledby="me-title" hidden>
      <div class="mepanel">
        <div class="mehead"><div><p class="eyebrow">Your notebook</p><h2 id="me-title">${name ? `${esc(name)} · ` : ''}${SPACE_NAME[space]}</h2></div><span class="grow"></span><button type="button" class="ibtn" data-me="close" aria-label="Close">${ic('close')}</button></div>
        <div class="megrid">
          <section><div class="sech"><h2>Milestones</h2><span class="muted small">a finished level, a mastered skill, or full points on a first try</span></div>${medals ? `<div class="medals">${medals}</div>` : '<p class="note">None yet. Finish every task of a level set, master a skill, or get full points on a first try without help.</p>'}</section>
          <section><div class="sech"><h2>Activity</h2><span class="muted small">here, in Drive and through the import</span></div>${actHtml ? `<ul class="list">${actHtml}</ul>` : '<p class="note">Nothing yet. Grade an answer and it shows here.</p>'}</section>
          <section><div class="sech"><h2>This week</h2></div>
            <ul class="list wk"><li class="li"><span class="x"><b>${thisWeek.length} of ${goal}</b><span>tasks graded</span></span><span class="week" aria-hidden="true">${days}</span></li><li class="li"><span class="x"><b class="${pctClass(wkPct)}">${pctText(wkPct)}</b><span>of points</span></span></li><li class="li"><span class="x"><b>${due.length}</b><span>to review</span></span>${due.length ? '<a class="lnk small" href="#review">Review →</a>' : ''}</li></ul>
            <a class="btn wide" href="#progress" style="margin-top: 12px">Open progress</a></section>
        </div>
      </div>
    </div>`, { keep: true, first: () => paintMapShapes(host) })
  toggleMe(false)
  Today.paintPictures(host)
  Today.bindLight(host)
}
// the weekly goal reached: no ring any more, but a cut tile of light with the count, folded like the map's finished cells
const goalWonHtml = (n, goal) => `<div class="won${n > 99 ? ' wide' : ''}" role="img" aria-label="${n} of ${goal} graded this week"><svg viewBox="0 0 64 64" aria-hidden="true"><path class="w1" d="M0 0H40L22 34 0 22Z"/><path class="w2" d="M40 0H64V30L22 34Z"/><path class="w3" d="M64 30V64H44L22 34Z"/><path class="w4" d="M0 22 22 34 44 64H0Z"/><path class="w5" d="M0 48 22 34 14 64H0Z"/></svg><b>${n}</b><svg class="won-ok" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.4 5 8.8 9.6 3.6"/></svg></div>`
// the last row of the map at a lobby's last topic: how that lobby stands, and the way into the next one
function mapEndHtml(end, lobbies, tileHtml) {
  const at = (id) => lobbies.find((x) => x.id === id)
  const own = end && at(end.lobby)
  if (!own) return ''
  const on = at(end.next)
  const to = on || own
  const tone = Lit.toneOf(to.id, { space: state.space, uni: to.uni })
  const say = end.left ? `Last topic, ${plural(end.left, 'task', 'tasks')} left` : 'Lobby finished'
  const go = !on ? 'Open the lobby' : on.done ? 'Continue the next lobby' : 'Start the next lobby'
  return `<div class="trow ym-end a-${areaOf(to.id)}"><span class="n">${tileHtml(to.l)}<span style="min-width: 0"><a class="tt" href="#lobby=${esc(to.id)}">${esc(to.l.title)}</a><span class="ts">${on ? 'Next lobby · ' : ''}${to.done}/${to.total}</span></span></span><button type="button" class="ym-on ${Lit.litCls(tone)}" style="${Lit.styleOf(tone)}" data-open-lobby="${esc(to.id)}">${Lit.artHtml(tone)}<span class="ym-say">${end.left ? '' : ic('check')}<span>${say}</span></span><span class="ym-go"><span>${go}</span>${Lit.CHEV}</span></button></div>`
}
// Each cell of Your map wears one drawing (mapcells.js), never two the same in a level; the choice is kept.
// Returns what fits them to their cells, to run once the page is laid out (reads first, then writes).
const mapFit = { ro: null }
function paintMapShapes(host) {
  const card = host.querySelector('.map-card')
  if (!card) return null
  const cells = [...card.querySelectorAll('.cell[data-k]')].map((el) => ({ el, key: el.dataset.k, level: el.dataset.k.split('/').pop() })).filter((c) => MapCells.DRAWINGS[c.level])
  let kept = {}
  try {
    kept = JSON.parse(localStorage.getItem('desq-map-cells') || '{}') || {}
  } catch {}
  const next = MapCells.assign(cells, kept)
  const drawn = Boolean(card.querySelector('.cell[data-mc]')) // the same page again: only the cells that trade theirs
  // asked of the shapes themselves: a map with nothing done has no drawn cell, and got them once more at every visit
  if (!card.querySelector(':scope > .mc-defs')) card.insertAdjacentHTML('beforeend', MapCells.defsHtml())
  const parts = []
  for (const c of cells) {
    const share = parseFloat(c.el.style.getPropertyValue('--p')) / 100 || 0
    if (!share) continue
    if (c.el.dataset.mc !== String(next[c.key])) {
      for (const old of c.el.querySelectorAll(':scope > .mc-soft, :scope > .mc')) old.remove()
      c.el.insertAdjacentHTML('beforeend', MapCells.cellHtml(c.level, next[c.key], share < 1))
      c.el.dataset.mc = next[c.key]
    }
    if (share < 1) parts.push({ el: c.el, level: c.level, i: next[c.key], share })
  }
  const fit = () => {
    const wide = parts.map((x) => MapCells.wideOf(x.el))
    parts.forEach((x, k) => MapCells.fitCut(x.el, x.level, x.i, x.share, wide[k]))
  }
  mapFit.ro?.disconnect()
  if (parts.length && typeof ResizeObserver === 'function') (mapFit.ro = new ResizeObserver(fit)).observe(card)
  try {
    localStorage.setItem('desq-map-cells', JSON.stringify(next))
    localStorage.removeItem('desq-map-shapes')
  } catch {}
  return fit
}
// ---- the space menu (brandmenu.css). A click on the logo goes home. Pointing at it, the chevron, ↓ or Ctrl/⌘ + . opens
// the spaces; 1, 2, 3 or the arrows pick one. A short pause before it opens and closes forgives a passing pointer.
const spaceMenu = { open: false, tIn: 0, tOut: 0, byKey: false }
function setSpaceMenu(open, { focus = false } = {}) {
  clearTimeout(spaceMenu.tIn)
  clearTimeout(spaceMenu.tOut)
  const box = $('#brandbox')
  const menu = $('#space-menu')
  if (!box || spaceMenu.open === open) {
    if (open && focus) menu?.querySelector('button[aria-pressed="true"]')?.focus()
    return
  }
  spaceMenu.open = open
  if (!open) spaceMenu.hoverAt = 0
  // closing plays the way out before the menu is taken away (not in calm motion, where nothing moves)
  clearTimeout(spaceMenu.tHide)
  const still = document.documentElement.classList.contains('dq-still') || matchMedia('(prefers-reduced-motion: reduce)').matches
  box.classList.toggle('closing', !open && !still)
  if (open || still) menu.hidden = !open
  else spaceMenu.tHide = setTimeout(() => {
    box.classList.remove('closing')
    if (!spaceMenu.open) menu.hidden = true
  }, 240)
  box.classList.toggle('open', open)
  $('#space-menu-btn').setAttribute('aria-expanded', String(open))
  if (open) {
    const side = menu.querySelector('.sm-side')
    if (side) side.textContent = !sidebarShown() ? 'Show sidebar' : 'Hide sidebar'
    if (focus) menu.querySelector('button[aria-pressed="true"]')?.focus()
  } else if (menu.contains(document.activeElement)) $('#space-menu-btn').focus({ preventScroll: true })
}
function setupSpaceMenu() {
  const box = $('#brandbox')
  const menu = $('#space-menu')
  if (!box || !menu) return
  holdScroll(menu)
  const mouse = (e) => e.pointerType === 'mouse'
  box.addEventListener('pointerenter', (e) => {
    if (!mouse(e)) return
    clearTimeout(spaceMenu.tOut)
    // while a space changes the page lies under a picture, and a hand that has not moved "enters" again after it
    if (spaceMenu.picked && Math.hypot(e.clientX - spaceMenu.picked.x, e.clientY - spaceMenu.picked.y) < 4) return
    spaceMenu.picked = null
    if (!spaceMenu.open) spaceMenu.tIn = setTimeout(() => {
      setSpaceMenu(true)
      spaceMenu.hoverAt = Date.now()
    }, 40)
  })
  box.addEventListener('pointerleave', (e) => {
    if (!mouse(e)) return
    clearTimeout(spaceMenu.tIn)
    // the rows take their whole place at once (only their look moves in), so the pointer can go straight to one;
    // a short grace covers a path that cuts the corner
    if (spaceMenu.open && !menu.contains(document.activeElement)) spaceMenu.tOut = setTimeout(() => setSpaceMenu(false), 280)
  })
  // a mouse that opened the menu by pointing and then clicks the chevron means "open", not "close again"
  $('#space-menu-btn').addEventListener('click', (e) => {
    if (e.detail && spaceMenu.open && Date.now() - (spaceMenu.hoverAt || 0) < 900) return
    setSpaceMenu(!spaceMenu.open, { focus: e.detail === 0 })
  })
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && spaceMenu.open) {
      e.preventDefault()
      e.stopPropagation()
      setSpaceMenu(false)
      $('#space-menu-btn').focus({ preventScroll: true })
    }
  })
  $('#home-link').addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSpaceMenu(true, { focus: true })
    }
  })
  // picking a space (the .spaces click handler switches) or a row closes the menu
  menu.addEventListener('click', (e) => {
    const row = e.target.closest('[data-sm]')
    // the space you are in sits where the logo was: pressing it does what the logo does, it goes home
    if (e.target.closest('button[data-space][aria-pressed="true"]')) goHome()
    if (row?.dataset.sm === 'sidebar') toggleSidebar()
    if (row || e.target.closest('button[data-space]')) {
      spaceMenu.picked = e.detail ? { x: e.clientX, y: e.clientY } : null
      setSpaceMenu(false)
    }
  })
  menu.addEventListener('keydown', (e) => {
    const items = [...menu.querySelectorAll('button, a')].filter((x) => x.offsetParent)
    const i = items.indexOf(document.activeElement)
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus()
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault()
      items[e.key === 'Home' ? 0 : items.length - 1]?.focus()
    } else if (/^[123]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault()
      menu.querySelectorAll('button[data-space]')[Number(e.key) - 1]?.click()
    } else if (e.key === 'Tab' && ((e.shiftKey && i === 0) || (!e.shiftKey && i === items.length - 1))) setSpaceMenu(false)
  })
  document.addEventListener('pointerdown', (e) => {
    if (spaceMenu.open && !box.contains(e.target)) setSpaceMenu(false)
  }, true)
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key === '.') {
      e.preventDefault()
      setSpaceMenu(!spaceMenu.open, { focus: true })
    }
  })
}

// the greeting's sheet: opens over the page with a blur, closes with its button, Escape or a click beside it
function toggleMe(on) {
  const sheet = $('#me-sheet')
  if (!sheet || sheet.hidden === !on) return
  sheet.hidden = !on
  mark()
  if (on) sheet.querySelector('[data-me="close"]')?.focus()
  else $('#home-body .mebtn')?.focus()
}

// the page that is open stays alive while a lobby is on its way (it is a file of its own, fetched once): the move starts
// when the lobby is here, or after a moment without it
async function openLobby(id, topic = null) {
  if (!lobbyHere.has(id)) {
    const turn = ++goingTo
    await Promise.race([loadLobby(id).catch(() => {}), new Promise((r) => setTimeout(r, 600))])
    if (turn !== goingTo) return
  }
  return Morph.morph(() => openLobby0(id, topic), { view: 'lobby', lobby: id, topic: topic || null })
}
async function openLobby0(id, topic = null) {
  const still = depart()
  saveScroll()
  state.current = null
  state.dirty = false
  renderConflict()
  showView('lobby')
  state.lobbyView = id
  state.lobbyTopic = topic || null // a topic is its own small lobby: its page, not a row to scroll to
  setRoute('lobby=' + id + (topic ? '/' + topic : ''))
  renderList()
  if (isPhone()) setSidebar(false)
  await renderLobbyView()
  if (still()) restoreScroll('lobby:' + id + (topic ? '/' + topic : ''))
}

let katexP = null
// KaTeX (the lobby introductions) comes from a CDN: the browser runs it only if it is exactly the published file
const KATEX = 'https://cdnjs.cloudflare.com/ajax/libs/KaTeX/0.16.9/'
const KATEX_SRI = {
  'katex.min.css': 'sha512-fHwaWebuwA7NSF5Qg/af4UeDx9XqUpYpOGgubo3yWu+b2IQR4UeQwbb42Ti7gVAjNtVoI/I9TEoYeu9omwcC6g==',
  'katex.min.js': 'sha512-LQNxIMR5rXv7o+b1l8+N1EZMfhG7iFZ9HhnbJkTp4zjNr5Wvst75AqUeFDxeRUa7l5vEDyUiAip//r+EFLLCyA==',
  'contrib/auto-render.min.js': 'sha512-iWiuBS5nt6r60fCz26Nd0Zqe0nbk1ZTIQbl3Kv7kYsX+yKMUFHzjaH2+AnM6vp2Xs+gNmaBAVWJjSmuPw76Efg==',
}
function loadKatex() {
  if (window.katex) return Promise.resolve()
  return (katexP = katexP || new Promise((resolve, reject) => {
    const add = (tag, file, onload) => {
      const el = document.createElement(tag)
      el.integrity = KATEX_SRI[file]
      el.crossOrigin = 'anonymous'
      if (tag === 'link') {
        el.rel = 'stylesheet'
        el.href = KATEX + file
      } else {
        el.src = KATEX + file
        el.onload = onload
        el.onerror = () => {
          katexP = null
          reject(new Error('KaTeX'))
        }
      }
      document.head.appendChild(el)
    }
    add('link', 'katex.min.css')
    add('script', 'katex.min.js', () => add('script', 'contrib/auto-render.min.js', resolve))
  }))
}
function typeset(el) {
  if (!/\$/.test(el.textContent)) return
  loadKatex().then(() => window.renderMathInElement?.(el, { delimiters: [{ left: '$$', right: '$$', display: true }, { left: '$', right: '$', display: false }], throwOnError: false })).catch(() => {})
}

async function renderLobbyView() {
  const id = state.lobbyView
  const body = $('#lobby-body')
  if (!id) return
  let lobby
  if (!lobbyHere.has(id)) body.innerHTML = '<nav class="lobby-crumbs"><a href="#lobbies" data-home>Lobbies</a></nav><p class="muted" role="status">Loading…</p>' // never the lobby before this one
  try {
    lobby = await loadLobby(id)
  } catch (e) {
    if (state.lobbyView !== id) return
    body.innerHTML = `<nav class="lobby-crumbs"><a href="#lobbies" data-home>Lobbies</a></nav><p class="muted">This lobby could not be loaded (${esc(e.message)}).</p>`
    return
  }
  if (state.lobbyView !== id) return
  const isPlan = isPlanned(id)
  const ltone = Lit.toneOf(lobby.id, { space: state.space, uni: lobby.kind === 'purple' })
  lobby = withOwnSets(lobby)
  const refs = haveRefs()
  const plan = Lobbies.addPlan(lobby, state.sets, state.tasks)
  for (const p of plan) if (p.ps.own) p.missing = []
  const missing = plan.reduce((a, p) => a + p.missing.length, 0)
  const inNb = plan.some((p) => p.set)
  const lp = Lobbies.lobbyProgress(lobby, state.sets, tasksOf, refs)
  const total = plan.reduce((a, p) => a + p.ps.tasks.length, 0)
  const meta = [...lobbyCourses(lobby), plural(lobby.topics.length, 'topic', 'topics'), plural(total, 'task', 'tasks')]
  const packTasks = plan.reduce((a, p) => a + (p.ps.own ? 0 : p.ps.tasks.length), 0)
  const action = !packTasks ? '' : !inNb
    ? `<button type="button" class="btn primary" data-ladd="">Add whole lobby</button>`
    : missing
      ? `<button type="button" class="btn" data-ladd="" title="Adds the tasks you do not have yet; your answers and gradings stay">Update: ${plural(missing, 'new task', 'new tasks')}</button>`
      : ''
  // the next set: the first one in the notebook that is not finished yet
  const nextPlan = state.member ? plan.find((x) => x.set && ((pr) => pr.total && pr.done < pr.total)(Lobbies.packSetProgress(x.ps, x.set, tasksOf, refs))) : null
  // a rung of the ladder: the level's cap, the set's tasks as pips (or a tick once all are done), done of all
  const pipsOf = (n, d, level, edge = false) => (n > 12 ? '' : `<span class="pips" aria-hidden="true" style="--n:${n}">${Array.from({ length: n }, (_, i) => `<i class="${i < d ? 'd' : ''}${edge && i === n - 1 ? ' e' : ''}"></i>`).join('')}</span>`)
  const cell = (tp, ps) => {
    const p = plan.find((x) => x.topic.id === tp.id && x.ps === ps)
    const pr = Lobbies.packSetProgress(ps, p.set, tasksOf, refs)
    const cap = `${lvCap(ps.level)}${ps.setNo > 1 ? `<span class="sno">set ${ps.setNo}</span>` : ''}`
    const label = `${cap}<span class="sr-only">${esc(Lobbies.levelName(ps.level))}${ps.setNo > 1 ? `, set ${ps.setNo}` : ''}</span>`
    const mode = Lobbies.levelMode(lobby.kind, ps.level)
    const tip = `${ps.name} · ${plural(ps.tasks.length, 'task', 'tasks')} · ${mode === 'scored' ? 'scored: the first grading counts' : 'drill'}`
    const edge = ps.level === 'pink'
    if (!p.set) return `<button type="button" class="lcell add lv-${esc(ps.level)}" data-ladd-topic="${esc(tp.id)}" data-ladd-level="${esc(ps.level)}" data-ladd-setno="${ps.setNo || 1}" title="${esc(tip)}. Add it to your notebook">${label}${pipsOf(ps.tasks.length, 0, ps.level, edge)}<span class="ln num">${ps.tasks.length}</span><span class="la" aria-hidden="true">+</span><span class="sr-only">Add</span></button>`
    const sc = scoreOf(pr, ps.level, lobby.kind)
    const full = pr.total && pr.done === pr.total
    const fill = p === nextPlan ? ' next' : full ? ' full' : pr.done ? ' part' : ''
    const tick = full ? `<svg class="ic tick" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5 6.5 12 13 4.5"/></svg>` : pipsOf(pr.total, pr.done, ps.level, edge)
    return `<button type="button" class="lcell lv-${esc(ps.level)}${fill}${fill.includes('full') ? ` pv${cellShape(p.set.id)}` : ''}" style="--p:${pr.total ? Math.round((100 * pr.done) / pr.total) : 0}%" data-lopen="${esc(p.set.id)}" title="${esc(tip)} · ${pr.done} of ${pr.total} done${sc != null ? ` · ${sc}% on average` : ''}${p === nextPlan ? ' · the next set' : ''}">${label}${tick}<span class="sr-only">, ${pr.done} of ${pr.total} done</span><span class="ln num">${pr.done}/${pr.total}</span>${pr.missing ? `<span class="la">+${pr.missing}</span>` : ''}</button>`
  }
  const givenIn = (tp) => setsOfTopic(lobby.id, tp.id).flatMap(tasksOf)
  const all = lobby.topics.flatMap(givenIn)
  const rows = lobby.topics.map((tp, i) => {
    const tplan = plan.filter((p) => p.topic.id === tp.id)
    const tMissing = tplan.reduce((a, p) => a + p.missing.length, 0)
    const tIn = tplan.some((p) => p.set)
    // the mechanical tiers M, M2 come first, in their own lighter column; then the ladder I, II, III
    const levels = ['1', '2', 'pink'].map((lv) => {
      const sets = tp.sets.filter((ps) => ps.level === lv)
      return `<span class="lslot">${sets.map((ps) => cell(tp, ps)).join('')}</span>`
    }).join('')
    const mechSets = tp.sets.filter((ps) => Lobbies.isMechLevel(ps.level))
    const mech = mechSets.map((ps) => cell(tp, ps)).join('')
    // a topic with no tasks yet (often, in a planned lobby): where one's own come in
    if (!tp.sets.length) return `<li class="ltopic notasks" id="lt-${esc(tp.id)}"><div class="lt-text"><span class="ix num">${String(i + 1).padStart(2, '0')}</span><span class="lt-tt"><a class="lt-title" href="#lobby=${esc(lobby.id)}/${esc(tp.id)}">${lobbyTex(tp.title)}</a>${assignedCount(givenIn(tp))}${trainingCount(givenIn(tp))}<span class="lt-blurb">${lobbyTex(tp.blurb)}</span></span></div><div class="lt-none muted" title="${esc(inboxHint(lobby.id, tp.id).replace(/<[^>]+>/g, ''))}">${givenIn(tp).length ? plural(givenIn(tp).length, 'task', 'tasks') : 'No tasks yet'}</div><div class="lt-act"><a class="ibtn lt-go" href="#lobby=${esc(lobby.id)}/${esc(tp.id)}" aria-label="Open ${esc(tp.title)}"><svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5"/></svg></a></div></li>`
    const btn = !tp.sets.some((ps) => !ps.own) ? `<a class="ibtn lt-go" href="#lobby=${esc(lobby.id)}/${esc(tp.id)}" aria-label="Open ${esc(tp.title)}"><svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5"/></svg></a>` : !tIn ? `<button type="button" class="btn small" data-ladd-topic="${esc(tp.id)}" title="Adds every level set of this topic">Add topic</button>` : tMissing ? `<button type="button" class="btn small" data-ladd-topic="${esc(tp.id)}" title="Adds the tasks you do not have yet; your answers and gradings stay">Update topic</button>` : `<a class="ibtn lt-go" href="#lobby=${esc(lobby.id)}/${esc(tp.id)}" aria-label="Open ${esc(tp.title)}"><svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5"/></svg></a>`
    return `<li class="ltopic" id="lt-${esc(tp.id)}"><div class="lt-text"><span class="ix num">${String(i + 1).padStart(2, '0')}</span><span class="lt-tt"><a class="lt-title" href="#lobby=${esc(lobby.id)}/${esc(tp.id)}">${lobbyTex(tp.title)}</a>${assignedCount(givenIn(tp))}${trainingCount(givenIn(tp))}<span class="lt-blurb">${lobbyTex(tp.blurb)}</span></span></div><div class="lt-mech${mechSets.length > 1 ? ' two' : ''}">${mech}</div><div class="lt-levels">${levels}</div><div class="lt-act">${btn}</div></li>`
  }).join('')
  // a topic's own page: the band, a card per level with its sets, and the lobby's other topics beside it
  const topic = state.lobbyTopic ? lobby.topics.find((t) => t.id === state.lobbyTopic) : null
  if (topic) {
    const tplan = plan.filter((p) => p.topic.id === topic.id)
    const prOf = (p) => Lobbies.packSetProgress(p.ps, p.set, tasksOf, refs)
    const done = tplan.reduce((a, p) => a + (p.set ? prOf(p).done : 0), 0)
    const all = tplan.reduce((a, p) => a + p.ps.tasks.length, 0)
    const tMissing = tplan.reduce((a, p) => a + p.missing.length, 0)
    const tIn = tplan.some((p) => p.set)
    const setRow = (ps) => {
      const p = tplan.find((x) => x.ps === ps)
      const pr = prOf(p)
      const n = ps.tasks.length
      const d = p.set ? pr.done : 0
      const sc = p.set ? scoreOf(pr, ps.level, lobby.kind) : null
      const isNext = p === nextPlan
      // the next task, and whether it is the edge task (the last of a level III set)
      const rows = p.set ? tasksOf(p.set) : []
      const ni = rows.findIndex((t) => !Learning.isDone(t))
      const nextT = ni >= 0 ? rows[ni] : null
      const edgeNext = ps.level === 'pink' && nextT && nextT === edgeOf(rows)
      const btn = !p.set
        ? `<button type="button" class="btn small" data-ladd-topic="${esc(topic.id)}" data-ladd-level="${esc(ps.level)}" data-ladd-setno="${ps.setNo || 1}">Add</button>`
        : `<button type="button" class="btn small${isNext ? ' primary' : ''}" data-lopen="${esc(p.set.id)}">${pr.total && d === pr.total ? 'Open' : startWord(rows.some(workedOn))}</button>`
      const what = nextT && d ? `<span class="ss">Next: ${esc(nameOf(nextT) || 'Untitled task')}</span>${edgeNext ? '<span class="edge-chip">Edge task</span>' : ''}` : sc != null ? `<span class="ss">First try ${sc}% on average</span>` : `<span class="ss">${esc(Lobbies.levelMode(lobby.kind, ps.level) === 'scored' ? 'Scored' : 'Drill')}</span>`
      return `<div class="lvset"><b class="sn">Set ${ps.setNo || 1} · ${plural(n, 'task', 'tasks')}</b>${pipsOf(n, d, ps.level, ps.level === 'pink')}<span class="sr-only">${d} of ${n} done</span>${p.set ? assignedCount(rows) + trainingCount(rows) : ''}${what}<span class="num sd">${d}/${n}</span>${btn}</div>`
    }
    const LV_ABOUT = { 1: 'The method, understood on book tasks', 2: 'B-level tasks, marked like the exam', pink: 'Deep intuition for the topic, one idea further', m: 'Many short drills of the technique, graded for precision', m2: 'Much harder drills: long, exact work, graded for precision' }
    const cards = ['1', '2', 'pink'].filter((lv) => topic.sets.some((ps) => ps.level === lv)).map((lv) => {
      const sets = topic.sets.filter((ps) => ps.level === lv)
      const lp = sets.map((ps) => tplan.find((x) => x.ps === ps)).reduce((a, p) => ({ d: a.d + (p.set ? prOf(p).done : 0), n: a.n + p.ps.tasks.length }), { d: 0, n: 0 })
      return `<section class="lvcard lband lv-${lv}"><div class="lh">${lvCap(lv, 'lg')}<div><b>${esc(Lobbies.levelName(lv))}</b><span>${esc(LV_ABOUT[lv])}</span></div><span class="st">${lp.n && lp.d === lp.n ? 'Done · ' : ''}${lp.d} of ${lp.n}</span></div>${sets.map(setRow).join('')}</section>`
    }).join('')
    // the mechanical tiers come before the ladder: M (and M2 where the topic has it), each a lighter band
    const mechRow = Lobbies.MECH_LEVELS.filter((lv) => topic.sets.some((ps) => ps.level === lv)).map((lv) => {
      const sets = topic.sets.filter((ps) => ps.level === lv)
      return `<section class="lvcard mband lv-${lv}"><div class="lh"><span class="lvchip lv-${lv}">${lvCap(lv)}<span>${esc(Lobbies.levelName(lv))}</span></span><span class="md">${esc(LV_ABOUT[lv])}</span></div><div class="msets">${sets.map(setRow).join('')}</div></section>`
    }).join('')
    // tasks from books, past YO exams and the web (public/origins.js): the topic's own Book / YO / Web sets, beside
    // Desq's level sets. They come in through the Inbox or /api/import (origin:, source:, lobby:, topic:).
    const srcSets = Origins.ORIGINS.map((o) => state.sets.find((x) => Origins.originSetKey(x) === `${lobby.id}/${topic.id}/${o}`)).filter(Boolean)
    const srcCards = srcSets.map((x) => {
      const ts = tasksOf(x)
      const d = ts.filter(Learning.isDone).length
      const max = ts.reduce((a, t) => a + (Number(t.maxPoints) || 12), 0)
      const exam = x.mode === 'exam'
      const btn = `<button type="button" class="btn small" data-lopen="${esc(x.id)}">${exam ? 'Open the exam' : ts.length && d === ts.length ? 'Done' : startWord(ts.some(workedOn))}</button>` +
        (x.origin === 'yo' && !exam && ts.length ? `<button type="button" class="btn small ghost" data-yo-exam="${esc(x.id)}" title="Run these tasks as a timed exam: their official points, graded when you submit">Take as exam</button>` : '')
      return `<section class="lvcard src"><div class="lh"><span class="lvb l-src" aria-hidden="true">${esc(Origins.originName(x.origin, natl()))}</span><div><b>${esc(Origins.originName(x.origin, natl()))}</b><span>${esc(Origins.ORIGIN_ABOUT[x.origin].split('.')[0])}</span></div></div>
        <div class="lvset"><span class="x"><b>${plural(ts.length, 'task', 'tasks')} · ${max} p</b><span class="src-n">${d} done${exam ? ' · exam' : ''}</span>${assignedCount(ts)}${trainingCount(ts)}</span>${btn}</div></section>`
    }).join('')
    const mine = setsOfTopic(lobby.id, topic.id)
    const here = mine.flatMap(tasksOf)
    const filters = markFilters(here, ' small')
    const nameOfSet = (s) => (Lobbies.setKey(s) ? Lobbies.levelName(s.level) + (s.setNo > 1 ? ` · set ${s.setNo}` : '') : Origins.originName(s.origin, natl()))
    const shown = markOn(here)
      ? markedList(mine.map((s) => ({ title: nameOfSet(s), sets: [s] })))
      : `${mechRow}${cards}${srcCards}${cards || mechRow || srcCards ? '' : `<section class="lvcard none"><div class="lh"><div><b>No tasks yet</b><span>${inboxHint(lobby.id, topic.id)}</span></div></div></section>`}`
    const idx = lobby.topics.indexOf(topic)
    const others = lobby.topics.map((tp) => {
      const ps = plan.filter((p) => p.topic.id === tp.id)
      const dn = ps.reduce((a, p) => a + (p.set ? prOf(p).done : 0), 0)
      const tt = ps.reduce((a, p) => a + p.ps.tasks.length, 0)
      // a tick per rung: done (solid), under way (soft), not started
      const ticks = Lobbies.LEVEL_ORDER.map((lv) => {
        const xs = ps.filter((p) => p.ps.level === lv)
        if (!xs.length) return ''
        const d = xs.reduce((a, p) => a + (p.set ? prOf(p).done : 0), 0)
        const n = xs.reduce((a, p) => a + p.ps.tasks.length, 0)
        return `<i class="lv-${lv}${n && d === n ? ' d' : d ? ' u' : ''}"></i>`
      }).join('')
      return `<li><a class="trowl${tp === topic ? ' on' : ''}" href="#lobby=${esc(lobby.id)}/${esc(tp.id)}"${tp === topic ? ' aria-current="page"' : ''}><span>${lobbyTex(tp.title)}</span><span class="tk" aria-hidden="true">${ticks}</span><span class="m">${dn}/${tt}</span></a></li>`
    }).join('')
    const tbtn = !tIn ? `<button type="button" class="btn primary" data-ladd-topic="${esc(topic.id)}" title="Adds every level set of this topic">Add this topic</button>` : tMissing ? `<button type="button" class="btn" data-ladd-topic="${esc(topic.id)}" title="Adds the tasks you do not have yet; your answers and gradings stay">Update: ${plural(tMissing, 'new task', 'new tasks')}</button>` : ''
    const canShare = !isPlan && topic.sets.some((ps) => !ps.own) // a page everybody can open
    body.innerHTML = `
      <a class="btn small ghost back-link" href="#lobby=${esc(lobby.id)}">${ic('back')}${esc(lobby.title)}</a>
      <div class="aband tband ${Lit.litCls(ltone)} ${areaCls(lobby)}" style="${Lit.styleOf(ltone)}">${Lit.artHtml(ltone)}<span class="dots" aria-hidden="true"></span><span class="awm" aria-hidden="true">${areaGlyphHtml(areaOf(lobby.id))}</span>${bandTile(lobby)}<div class="ab-main"><p class="eyebrow">${esc(lobby.title)} · topic ${idx + 1} of ${lobby.topics.length}${isPlan ? ' ' + PLAN_TAG : ''}</p><h1>${lobbyTex(topic.title)}</h1><p class="bs">${lobbyTex(topic.blurb)}</p></div>
        <div class="card you"><div class="eyebrow">This topic</div><b class="big">${done} of ${all} done</b><div class="bar area"><i style="width: ${all ? Math.round((100 * done) / all) : 0}%"></i></div></div></div>
      <div class="tcols"><div class="lvgrid">${filters ? `<div class="as-bar">${filters}</div>` : ''}${shown}</div>
        <aside class="tside">${tbtn || canShare ? `<div class="tact">${tbtn}${canShare ? teamsBtn() : ''}</div>` : ''}${topic.why ? `<section class="card twhy"><p class="eyebrow">Why it matters</p><p>${lobbyTex(topic.why)}</p></section>` : ''}<nav class="card tnav ${areaCls(lobby)}" aria-label="Topics of ${esc(lobby.title)}"><p class="eyebrow">In ${esc(lobby.title)}</p><ul>${others}</ul></nav></aside></div>`
    body.className = areaCls(lobby)
    renderCrumb()
    introFirst(lobby.id)
    return
  }
  const covers = (lobby.covers || []).map((c) => `<li><span>${lobbyTex(Profile.coverText(state.profile, c.item))}</span><span class="to">${c.topics.map((t) => `<a href="#lobby=${esc(lobby.id)}/${esc(t)}">${lobbyTex(lobby.topics.find((x) => x.id === t)?.title || t)}</a>`).join(', ')}</span></li>`).join('')
  // the area: which lobby of it this is
  const area = areaList.find((a) => a.lobbies.includes(lobby.id))
  const nth = area ? area.lobbies.indexOf(lobby.id) + 1 : 0
  // per level: done of all, for the bars on the progress card
  const perLv = {}
  for (const p of plan) {
    const pr = Lobbies.packSetProgress(p.ps, p.set, tasksOf, refs)
    const x = (perLv[p.ps.level] ||= { done: 0, total: 0 })
    x.done += pr.done
    x.total += pr.total
  }
  const lbars = Lobbies.LEVEL_ORDER.filter((k) => perLv[k]?.total).map((k) => `<div class="lv-${k}"><div class="bar"><i style="width:${Math.round((100 * perLv[k].done) / perLv[k].total)}%"></i></div><span>${esc(Lobbies.levelShort(k))}<b>${perLv[k].done}/${perLv[k].total}</b></span></div>`).join('')
  const cont = nextPlan ? `<button type="button" class="btn area-btn" data-lopen="${esc(nextPlan.set.id)}">${lobbyTex(`${startWord(begunLobbies().has(lobby.id))}: ${nextPlan.topic.title} · ${Lobbies.levelShort(nextPlan.ps.level)}`)}</button>` : ''
  body.innerHTML = `
    <a class="btn small ghost back-link" href="#lobbies" data-home>${ic('back')}Lobbies</a>
    <header class="lobby-head lobby-hall aband ${Lit.litCls(ltone)} ${areaCls(lobby)}" style="${Lit.styleOf(ltone)}">${Lit.artHtml(ltone)}<span class="dots" aria-hidden="true"></span><span class="awm" aria-hidden="true">${areaGlyphHtml(areaOf(lobby.id))}</span>
      <div class="lh-main">${bandTile(lobby)}<div>
        <p class="eyebrow">${lobby.kind === 'purple' ? '<span class="unitag">University<span class="ldot purple" aria-hidden="true"></span></span> ' : ''}${area ? `<span class="lh-at">${esc(area.title)} · lobby ${nth} of ${area.lobbies.length}</span>` : ''}${isPlan ? ' ' + PLAN_TAG : ''}</p>
        <h2>${esc(lobby.title)}</h2>
        <p class="bs">${meta.map(esc).join(' · ')}${lobby.kind === 'purple' ? '<span class="lh-at"> · beyond high school, always drill</span>' : ''}</p>
        <div class="lobby-actions">${cont}${action}${markFilters(all, ' white')}${lensLobbyBtn(lobby.id)}${LIntro.has(lobby.id) ? '<button type="button" class="btn white" data-lintro>About this lobby</button>' : introParas(lobby.intro).length > 1 ? '<button type="button" class="btn white" data-intro-more aria-expanded="false" aria-controls="lobby-intro">About this lobby</button>' : ''}${isPlan ? '' : `<a class="btn ghost" href="lobby/${esc(lobby.id)}" target="_blank" rel="noopener">Public page</a>${teamsBtn('ghost')}`}</div>
      </div></div>
      <div class="card you${lp.total ? '' : ' none'}"><div class="eyebrow">Your progress</div><b class="big">${lp.done} of ${lp.total} done</b><div class="bar area"><i style="width:${lp.total ? Math.round((100 * lp.done) / lp.total) : 0}%"></i></div><div class="lbars">${lbars}</div>${inNb ? `<p class="lobby-prog sr-only">${esc(Lobbies.progressText(lp, { first: true }))}</p>` : ''}</div>
      ${markOn(all) ? `<section class="ltable lit-table" aria-label="${MARKS[state.lobbyMark][3]}">${markedList(lobby.topics.map((tp) => ({ title: tp.title, href: `#lobby=${lobby.id}/${tp.id}`, sets: setsOfTopic(lobby.id, tp.id) })))}</section>` : `<section class="ltable lit-table" aria-label="Topics, in order"><div class="lt-legend" aria-hidden="true"><span class="eyebrow">Topics, in order</span><span class="lt-mech">${['m', 'm2'].map((lv) => `<span class="lvchip lv-${lv}">${lvCap(lv)}<span>${lv === 'm' ? 'Drills' : 'Hard drills'}</span></span>`).join('')}</span><span class="lt-levels">${['1', '2', 'pink'].map((lv) => `<span class="lslot">${lvChip(lv)}</span>`).join('')}</span><span></span></div>
      <ul class="ltopics">${rows}</ul></section>`}
    </header>
    ${LIntro.has(lobby.id) ? LIntro.sectionHtml(lobby.id, esc) : lobby.intro ? `<section class="lobby-why" aria-label="Why this lobby"><p class="eyebrow">Why this lobby</p>${introHtml(lobby, (ps) => ps[0])}</section>${introParas(lobby.intro).length > 1 ? `<div class="lobby-intro" id="lobby-intro">${introHtml(lobby, (ps) => ps.slice(1).join('\n\n'))}</div>` : ''}` : lobby.blurb ? `<p class="lobby-blurb">${lobbyTex(lobby.blurb)}${isPlan ? ' This lobby is in the making: it is not public yet, and its topics fill with your own tasks as they come in.' : ''}</p>` : ''}
    ${!covers ? '' : isPhone() ? `<details class="lobby-covers"><summary>What this lobby covers</summary><ul>${covers}</ul></details>` : `<section class="lobby-covers"><h3>What this lobby covers</h3><ul>${covers}</ul></section>`}`
  body.className = areaCls(lobby)
  LIntro.markVisited(lobby.id)
  typeset(body)
  renderCrumb()
  introFirst(lobby.id)
}
// The first time in a lobby its introduction comes first, however one got there, once the page has settled. Not over an
// exam, Review (it would tell the topic), a tour or another window; then it comes the next time.
function introFirst(id) {
  if (!LIntro.has(id) || LIntro.seen(id)) return
  const here = () => (state.view === 'lobby' ? state.lobbyView : state.view === 'set' ? setById(state.setView)?.lobby : state.view === 'task' ? setOf(rowOf(state.current?.id))?.lobby : null)
  setTimeout(() => {
    if (here() !== id || LIntro.seen(id) || runningExam() || state.review?.blind || document.querySelector('.tu-tour, dialog[open]')) return
    const lobby = knownLobbies().find((l) => l.id === id)
    if (lobby) lobbyIntro(lobby, Lit.toneOf(id, { space: state.space, uni: lobby.kind === 'purple' }))
  }, 450)
}
// ---- Share to Teams (public/teams.js): the lobby, or the topic that is open
const teamsBtn = (cls = '') => `<button type="button" class="btn${cls ? ' ' + cls : ''} teams-share" data-teams>${ic('share')}Share to Teams</button>`
async function shareToTeams() {
  const lobby = await loadLobby(state.lobbyView).catch(() => null)
  if (!lobby) return
  const topic = lobby.topics.find((t) => t.id === state.lobbyTopic)
  // the topic by its id, not its number: an assignment has to lead to it also after new topics have come in between
  const href = location.origin + BASE + Paths.pathOf('lobby=' + lobby.id + (topic ? '/' + topic.id : ''))
  if (!Teams.worksIn(navigator.userAgent)) {
    try {
      await navigator.clipboard.writeText(href)
      toast("Teams' share window opens only in Chrome and Edge on a computer. The link is copied: paste it into Teams.")
    } catch {
      toast('Could not copy the link: ' + href)
    }
    return
  }
  const [l, t] = [I18n.t(lobby.title), topic ? I18n.t(topic.title) : '']
  const url = Teams.shareUrl({
    href,
    from: location.hostname,
    text: t ? `${t} (${l})` : l,
    title: t && `${l}: ${t}`.length <= 50 ? `${l}: ${t}` : t || l,
    note: I18n.t(t ? 'Open the link, add the topic to your notebook and write full solutions. Sign in to keep your work on every device.' : 'Open the link, choose a topic and write full solutions. Sign in to keep your work on every device.'),
  })
  window.open(url, 'desq-teams', 'width=700,height=600,noopener')
}
function lobbyIntro(lobby, tone) {
  LIntro.open(lobby.id, { title: lobby.title, esc, skip: state.view === 'lobby' ? 'Skip, show the lobby' : 'Skip', look: { cls: Lit.litCls(tone) + ' ' + areaCls(lobby), style: Lit.styleOf(tone), art: Lit.artHtml(tone) } })
}

// Many new tasks, each group into its set (or a new one): groups as in addmany.js. onAdded(bodies) after each step.
async function addTasks(groups, onAdded = () => {}) {
  if (isCloud() && store === remoteStore) {
    await addMany(groups, { send: store.createMany, passing: isPassing, onPortion: onAdded })
    return
  }
  for (const g of groups) {
    const set = g.set || (await store.createSet(g.create))
    for (const b of g.bodies) {
      const { id } = await store.create({ ...b, setId: set.id })
      onAdded([{ ...b, id, setId: set.id }])
    }
  }
}

let lobbyAdding = false
async function addFromLobby(id, opts = {}, { ask = true } = {}) {
  if (lobbyAdding) return
  let lobby
  try {
    lobby = await loadLobby(id)
  } catch (e) {
    return toast(`That lobby could not be loaded (${e.message}).`)
  }
  await flushSave()
  try {
    await loadTasks()
  } catch (e) {
    return addNote('').fail('Nothing was added: ' + whyNot(e), () => addFromLobby(id, opts, { ask }))
  }
  const plan = Lobbies.addPlan(lobby, state.sets, state.tasks, opts)
  const tp = opts.topic ? lobby.topics.find((t) => t.id === opts.topic) : null
  if (opts.topic && !tp) return toast(`${lobby.title} has no topic “${opts.topic}”.`)
  const what = tp ? (opts.level ? plan[0]?.ps.name || tp.title : `${lobby.title} › ${tp.title}`) : lobby.title
  const todo = plan.filter((p) => p.missing.length)
  if (!todo.length) {
    toast(plan.length ? `${what} is already in your notebook.` : `${what} has no tasks yet.`)
    if (plan[0]?.set && opts.topic) openSetView(plan[0].set.id)
    return
  }
  const n = todo.reduce((a, p) => a + p.missing.length, 0)
  const fresh = todo.filter((p) => !p.set).length
  const update = todo.length - fresh
  const where = store === browserStore ? ' They stay in this browser; sign in to keep them in your account.' : ''
  const msg = fresh && !update
    ? `Add ${what} to your notebook: ${plural(fresh, 'set', 'sets')} with ${plural(n, 'task', 'tasks')}?${where}`
    : `Add ${plural(n, 'task', 'tasks')} of ${what} that your notebook does not have yet${fresh ? ` (${plural(fresh, 'new set', 'new sets')})` : ''}? Your answers and gradings stay as they are.${where}`
  if (ask && !confirm(msg)) return
  lobbyAdding = true
  let failed = null
  let firstSet = null
  const added = []
  const touched = []
  const note = addNote(`Adding ${plural(n, 'task', 'tasks')}…`, n)
  try {
    touched.push(...todo.filter((p) => p.set))
    await addTasks(todo.map((p) => lobbyGroup(lobby, p)), (tasks) => {
      firstSet ||= { id: tasks[0].setId }
      added.push(...tasks.map((t) => t.id))
      note.step(added.length)
    })
    // an updated set: the new tasks go to their place in the pack's order; tasks of the user's own stay where they are
    if (touched.length) {
      await loadTasks()
      for (const p of touched) {
        const set = state.sets.find((s) => s.id === p.set.id)
        if (!set) continue
        const order = Lobbies.mergedOrder(set.taskIds || [], (tid) => rowOf(tid)?.packRef, p.ps.tasks.map((t) => t.packRef))
        if (JSON.stringify(order) !== JSON.stringify(set.taskIds)) await store.setTasks(set.id, { order })
      }
    }
  } catch (e) {
    failed = e
  } finally {
    lobbyAdding = false
  }
  const listed = await loadTasks().then(() => true, () => false)
  driveChanged()
  // counted in the notebook itself when it answers: a save whose reply got lost may have landed all the same
  const refs = new Set(listed ? state.tasks.map((t) => t.packRef) : [])
  const landed = listed ? todo.reduce((a, p) => a + p.missing.filter((t) => refs.has(t.packRef)).length, 0) : added.length
  if (landed >= n) note.done(`Added ${plural(n, 'task', 'tasks')} of ${what}.`)
  else note.fail(`Added ${landed} of ${plural(n, 'task', 'tasks')}. The rest did not go through${failed ? ': ' + whyNot(failed) : '.'}`, () => addFromLobby(id, opts, { ask: false }))
  if (!listed) return // the page keeps what it shows; the next load has the new tasks
  if (state.lobbyView === id) await renderLobbyView()
  else if (opts.topic && firstSet) await openSetView(firstSet.id)
  else await openLobby(id, opts.topic || null)
  showArrived(added)
}

// ---------------------------------------------------------------- garbled drills in the notebook
// Copies of the 25 garbled drills (drillrepair.js) are repaired when the notebook opens. One already looked at is looked
// at again only after it has changed.
const DRILLS_SEEN = 'desq-drills-repaired'
async function repairDrills() {
  let seen
  try {
    seen = JSON.parse(localStorage.getItem(DRILLS_SEEN) || '{}') || {}
  } catch {
    seen = {}
  }
  const rows = state.tasks.filter((t) => DrillRepair.mayBeGarbled(t) && seen[t.id] !== t.updatedAt)
  if (!rows.length) return
  const { mdToHtml } = await loadMd()
  let repaired = 0
  const one = async ({ id }) => {
    const task = await store.get(id)
    const edit = DrillRepair.repairEdit(task, mdToHtml)
    if (!edit) return void (seen[id] = task.updatedAt)
    if (unsavedTask(id)) return // being typed in: the next visit repairs it
    seen[id] = (await store.repair(id, edit)).updatedAt
    repaired++
    const open = state.current
    if (open?.id !== id || unsavedTask(id)) return
    const fresh = await store.get(id)
    if (state.current !== open || unsavedTask(id)) return
    applyToEditor({ parts: fresh.parts })
    open.updatedAt = fresh.updatedAt
  }
  for (let i = 0; i < rows.length; i += 5) await Promise.all(rows.slice(i, i + 5).map((row) => one(row).catch((e) => console.error('drill repair', row.id, e))))
  try {
    localStorage.setItem(DRILLS_SEEN, JSON.stringify(seen))
  } catch {}
  if (!repaired) return
  await loadTasks()
  driveChanged()
}

// ---------------------------------------------------------------- corrected marking guidelines
// Saved copies of ready-made tasks get the corrected guidelines (guiderepair.js) when the notebook opens.
const GUIDES_SEEN = 'desq-guides-corrected'
async function repairGuides() {
  let seen
  try {
    seen = JSON.parse(localStorage.getItem(GUIDES_SEEN) || '{}') || {}
  } catch {
    seen = {}
  }
  const rows = state.tasks.map((t) => ({ id: t.id, at: t.updatedAt, ref: correctedRef(t) })).filter((r) => r.ref && seen[r.id] !== r.at)
  if (!rows.length) return
  let repaired = 0
  const one = async ({ id, ref }) => {
    const lobby = await loadLobby(ref.split('/')[0])
    const ready = lobby.topics.flatMap((tp) => tp.sets).flatMap((ps) => ps.tasks).find((t) => t.packRef === ref)
    const task = await store.get(id)
    const edit = guideEdit(task, ready)
    if (!edit) return void (seen[id] = task.updatedAt)
    if (unsavedTask(id)) return // being typed in: the next visit corrects it
    const saved = await store.repair(id, edit)
    seen[id] = saved.updatedAt
    if (saved.guidelines) edit.guidelines = saved.guidelines // the text, when they are open (sealed.js)
    repaired++
    const open = state.current
    if (open?.id !== id || unsavedTask(id)) return
    applyToEditor(edit)
    open.updatedAt = seen[id]
  }
  for (let i = 0; i < rows.length; i += 5) await Promise.all(rows.slice(i, i + 5).map((r) => one(r).catch((e) => console.error('guide repair', r.id, e))))
  try {
    localStorage.setItem(GUIDES_SEEN, JSON.stringify(seen))
  } catch {}
  if (!repaired) return
  await loadTasks()
  driveChanged()
}

// ---------------------------------------------------------------- the owner's notebook holds every lobby
// On sign-in the owner gets every lobby task that is missing, live and planned. What was added once is remembered in this
// browser (PRELOADED), so a task the owner deleted does not come back.
const PRELOADED = 'desq-preloaded'
async function ownerPreload() {
  // a real Google sign-in only (not ALLOW_PUBLIC's shared 'public' notebook that test and local setups use)
  if (!isCloud() || !state.signedIn || state.config?.isOwner !== true || !['google', 'session'].includes(state.config.signedInWith) || lobbyAdding) return
  let seen
  try {
    seen = new Set(JSON.parse(localStorage.getItem(PRELOADED) || '[]'))
  } catch {
    seen = new Set()
  }
  const ids = [...(catalog || []), ...planned].map((l) => l.id)
  const lobbies = (await Promise.all(ids.map((id) => loadLobby(id).catch(() => null)))).filter(Boolean)
  await flushSave()
  await loadTasks()
  const work = []
  for (const lobby of lobbies) {
    for (const p of Lobbies.addPlan(lobby, state.sets, state.tasks)) {
      const missing = p.missing.filter((t) => !seen.has(t.packRef))
      if (missing.length) work.push({ lobby, p, missing })
    }
  }
  const remember = () => {
    try {
      localStorage.setItem(PRELOADED, JSON.stringify([...seen]))
    } catch {}
  }
  // what the notebook has already counts as added, so a later delete of it is respected too
  for (const t of state.tasks) if (t.packRef) seen.add(t.packRef)
  const n = work.reduce((a, w) => a + w.missing.length, 0)
  if (!n) return remember()
  lobbyAdding = true
  const note = addNote(`Adding ${plural(n, 'lobby task', 'lobby tasks')} to your notebook…`, n)
  const refs = new Map(state.tasks.map((t) => [t.id, t.packRef]))
  let made = 0
  try {
    const into = new Map() // set id -> its new tasks
    await addTasks(work.map(({ lobby, p, missing }) => lobbyGroup(lobby, p, missing)), (tasks) => {
      for (const t of tasks) {
        into.set(t.setId, [...(into.get(t.setId) || []), t.id])
        refs.set(t.id, t.packRef)
        seen.add(t.packRef)
      }
      remember()
      note.step((made += tasks.length))
    })
    for (const { p } of work) {
      // the order is worked out here: the whole list for each set took 3 s a set and drew the page again each time
      if (p.set) {
        const added = into.get(p.set.id) || []
        const now = [...(state.sets.find((s) => s.id === p.set.id)?.taskIds || p.set.taskIds || []).filter((id) => !added.includes(id)), ...added]
        const order = Lobbies.mergedOrder(now, (id) => refs.get(id), p.ps.tasks.map((t) => t.packRef))
        if (JSON.stringify(order) !== JSON.stringify(now)) await store.setTasks(p.set.id, { order })
      }
    }
    note.done(`Added ${plural(made, 'lobby task', 'lobby tasks')} to your notebook.`)
  } catch (e) {
    note.fail(`Stopped after ${plural(made, 'lobby task', 'lobby tasks')}: ${whyNot(e)}`)
  } finally {
    lobbyAdding = false
    remember()
  }
  await loadTasks()
  driveChanged()
  if (state.lobbyView) renderLobbyView()
}

// ---------------------------------------------------------------- sort my tasks into lobbies
// Tasks whose English statement matches a pack task get its packRef and move into its level set, with their answers and
// scores. A preview comes first; Undo puts everything back.
const sortUi = { plan: null }
async function openSort() {
  const dlg = $('#sort-dialog')
  const body = $('#sort-body')
  const go = $('#sort-go')
  go.disabled = true
  go.textContent = 'Move'
  go.classList.remove('hidden')
  $('#sort-cancel').textContent = 'Cancel'
  // nothing to move (or the comparison failed): one Close button instead of Cancel and an idle Move
  const nothing = () => {
    go.classList.add('hidden')
    $('#sort-cancel').textContent = 'Close'
    $('#sort-cancel').focus()
  }
  body.innerHTML = '<p class="muted">Comparing your tasks with every lobby…</p>'
  dlg.classList.remove('hidden')
  let plan
  try {
    await flushSave()
    const list = await loadCatalog()
    const lobbies = await Promise.all(list.map((l) => loadLobby(l.id)))
    const ids = state.tasks.filter((t) => !t.packRef).map((t) => t.id)
    const full = []
    for (let i = 0; i < ids.length; i += 8) full.push(...(await Promise.all(ids.slice(i, i + 8).map((id) => store.get(id)))).filter(Boolean))
    plan = Lobbies.sortPlan(full, lobbies, state.sets)
  } catch (e) {
    body.innerHTML = `<div class="error-box">Could not compare: ${esc(e.message)}</div>`
    return nothing()
  }
  sortUi.plan = plan
  if (!plan.moves.length) {
    body.innerHTML = `<p>None of your tasks matches a lobby task, so nothing moves.</p><p class="muted">A task matches when its English statement is the same as a lobby task's (layout and spacing aside).</p>`
    return nothing()
  }
  const groups = new Map()
  for (const mv of plan.moves) {
    if (!groups.has(mv.key)) groups.set(mv.key, [])
    groups.get(mv.key).push(mv)
  }
  const rows = [...groups.values()]
    .map((g) => {
      const { lobby, topic, ps, set } = g[0]
      return `<li><div class="sort-to">${ldot(ps.level)}${esc(lobby.title)} › ${lobbyTex(topic.title)} › ${esc(Lobbies.levelShort(ps.level))}${set ? '' : ' <span class="muted small">(new set)</span>'}</div>
        <ul>${g.map((mv) => `<li>${esc(nameOf(mv.task) || 'Untitled task')}${mv.task.setId && setOf(mv.task) ? ` <span class="muted small">from “${esc(setOf(mv.task).title || 'Untitled set')}”</span>` : ''}</li>`).join('')}</ul></li>`
    })
    .join('')
  body.innerHTML = `<p>${plural(plan.moves.length, 'task matches a lobby task', 'tasks match lobby tasks')} and will move into ${plural(groups.size, 'level set', 'level sets')}. Answers, gradings and official scores stay with each task.</p>
    <ul class="sort-list">${rows}</ul>
    <p class="muted small">${plan.unmatched.length ? `${plural(plan.unmatched.length, 'task matches', 'tasks match')} nothing and ${plan.unmatched.length === 1 ? 'stays' : 'stay'} where ${plan.unmatched.length === 1 ? 'it is' : 'they are'}, under Other sets. ` : ''}You can undo the move right after.</p>`
  go.textContent = `Move ${plural(plan.moves.length, 'task', 'tasks')}`
  go.disabled = false
  go.focus()
}
const closeSort = () => {
  $('#sort-dialog').classList.add('hidden')
  sortUi.plan = null
}
async function runSort() {
  const plan = sortUi.plan
  if (!plan?.moves.length) return
  $('#sort-go').disabled = true
  $('#sort-go').textContent = 'Moving…'
  const snap = membershipSnapshot()
  const made = []
  const linked = []
  let moved = 0
  try {
    const groups = new Map()
    for (const mv of plan.moves) {
      if (!groups.has(mv.key)) groups.set(mv.key, [])
      groups.get(mv.key).push(mv)
    }
    for (const g of groups.values()) {
      const { lobby, topic, ps } = g[0]
      let set = Lobbies.findNotebookSet(state.sets, g[0].key)
      if (!set) {
        set = await store.createSet(Lobbies.setFields(lobby, topic, ps))
        made.push(set.id)
      }
      for (const mv of g) {
        await store.update(mv.task.id, { packRef: mv.packRef })
        linked.push(mv.task.id)
      }
      await store.setTasks(set.id, { add: g.map((mv) => mv.task.id) })
      moved += g.length
      await loadTasks()
      const fresh = state.sets.find((s) => s.id === set.id)
      if (fresh) {
        const order = Lobbies.mergedOrder(fresh.taskIds || [], (tid) => rowOf(tid)?.packRef, ps.tasks.map((t) => t.packRef))
        if (JSON.stringify(order) !== JSON.stringify(fresh.taskIds)) await store.setTasks(set.id, { order })
      }
    }
  } catch (e) {
    toast(`Stopped after ${plural(moved, 'task', 'tasks')}: ${e.message}`)
  }
  closeSort()
  await loadTasks()
  driveChanged()
  const undo = async () => {
    await restoreMembership(snap)
    for (const id of linked) await store.update(id, { packRef: null })
    for (const id of made) await store.removeSet(id) // to the Trash; their tasks are back in their old sets
    await loadTasks()
    driveChanged()
  }
  toast(`Moved ${plural(moved, 'task', 'tasks')} into lobby sets.`, undo)
}
// on the start screen: how many tasks are outside the lobbies (only when some are)
function renderSortOffer() {
  const n = state.tasks.filter((t) => !t.packRef && spaceOf(t.subject) === 'math').length
  $('#sort-offer').classList.toggle('hidden', !n)
  if (n) $('#sort-offer-text').textContent = `${plural(n, 'of your tasks is', 'of your tasks are')} outside the lobbies. Some may match a lobby task.`
}

// desqlab.com/?lobby=<id>[&topic=<id>] (the public pages' buttons) offers to add it once the notebook has loaded;
// the old ?pack=algebra-1 is the lobby algebra-1
async function lobbyFromUrl() {
  const u = new URL(location.href)
  const id = u.searchParams.get('lobby') || u.searchParams.get('pack')
  if (!id) return
  const topic = u.searchParams.get('topic')
  for (const k of ['lobby', 'pack', 'topic']) u.searchParams.delete(k)
  history.replaceState(null, '', u.pathname + u.search + u.hash)
  if (!/^[a-z0-9-]+$/.test(id) || (topic && !/^[a-z0-9-]+$/.test(topic))) return
  await openLobby(id, topic)
  await addFromLobby(id, topic ? { topic } : {})
}

async function newSet() {
  await flushSave()
  const subject = SPACES[state.space].defaultSubject
  const set = await store.createSet({ title: 'Untitled set', subject, course: state.course || '' })
  await loadTasks()
  driveChanged()
  await openSetView(set.id, { focusTitle: true })
}

// the lobby tree in the sidebar: a lobby, topic or lobby set is open when the user opened it, or when it holds what is
// open now and the user has not folded it
const treeOpen = (key, current) => state.collapsed.has('open:' + key) || (current && !state.collapsed.has('shut:' + key))
function toggleTree(key, open) {
  state.collapsed.delete(open ? 'open:' + key : 'shut:' + key)
  state.collapsed.add(open ? 'shut:' + key : 'open:' + key)
  try {
    localStorage.setItem('desq-collapsed', JSON.stringify([...state.collapsed]))
  } catch {}
  glideRows(renderList)
}
// a section opens and closes in one move: the rows below glide to their new place, the new ones fade in
let gliding = []
function glideRows(change) {
  const list = $('#task-list')
  const still = document.documentElement.classList.contains('dq-still') || matchMedia('(prefers-reduced-motion: reduce)').matches
  const rows = () => new Map([...list.children].map((li) => [rowKey(li), li]))
  const was = still ? null : new Map([...rows()].map(([k, li]) => [k, [li.getBoundingClientRect().top, li.querySelector('.caret')?.getAttribute('aria-expanded')]]))
  change()
  if (still) return
  // a row that is still on its way from the last change goes on from where it is seen: the rows stay in the page
  for (const a of gliding) a.cancel()
  gliding = []
  const moves = [...rows()].map(([k, li]) => [li, was.get(k), li.getBoundingClientRect().top])
  const ease = { duration: 260, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
  for (const [li, old, top] of moves) {
    if (Math.min(top, old ? old[0] : top) > innerHeight || Math.max(top, old ? old[0] : top) < -60) continue
    if (!old) gliding.push(li.animate([{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], ease))
    else if (Math.abs(old[0] - top) > 1) gliding.push(li.animate([{ transform: `translateY(${old[0] - top}px)` }, { transform: 'none' }], ease))
    const caret = li.querySelector('.caret')
    if (old && caret && caret.getAttribute('aria-expanded') !== old[1]) caret.animate([{ transform: old[1] === 'true' ? 'rotate(90deg)' : 'none' }, { transform: old[1] === 'true' ? 'none' : 'rotate(90deg)' }], ease)
  }
}
function toggleCollapse(id) {
  if (state.collapsed.has(id)) state.collapsed.delete(id)
  else state.collapsed.add(id)
  try {
    localStorage.setItem('desq-collapsed', JSON.stringify([...state.collapsed]))
  } catch {}
  renderList()
}

// Alt+↑/↓: a task one place up or down in its set. Presses close together are undone as one.
let moveUndo = null
async function moveInSet(id, delta) {
  const set = setOf(rowOf(id))
  if (!set) return
  const order = [...set.taskIds]
  const i = order.indexOf(id)
  const j = i + delta
  if (i < 0 || j < 0 || j >= order.length) return
  const now = Date.now()
  const chained = moveUndo && moveUndo.setId === set.id && now - moveUndo.at < 3000 && toastUndo === moveUndo.undo
  const before = chained ? moveUndo.order : [...order]
  order.splice(i, 1)
  order.splice(j, 0, id)
  Object.assign(set, { taskIds: order }) // at once, so repeated presses add up
  renderList()
  if (state.setView) renderSetView()
  renderSetNav()
  const undo = async () => {
    moveUndo = null
    const cur = state.sets.find((s) => s.id === set.id)?.taskIds || []
    const back = [...before.filter((x) => cur.includes(x)), ...cur.filter((x) => !before.includes(x))]
    await store.setTasks(set.id, { order: back })
    await loadTasks()
    driveChanged()
  }
  moveUndo = { setId: set.id, order: before, at: now, undo }
  const moved = JSON.stringify(order) !== JSON.stringify(before)
  if (moved) toast(`Moved “${nameOf(rowOf(id)) || 'Untitled task'}” ${delta < 0 ? 'up' : 'down'}.`, undo)
  else toast('Back in the original order.')
  try {
    Object.assign(set, await store.setTasks(set.id, { order }))
    driveChanged()
  } catch (e) {
    moveUndo = null
    toast('Could not move the task: ' + e.message)
    await loadTasks()
  }
}

// ---- drag and drop in the sidebar: onto a set (adds it), between a set's tasks (reorders), onto "Not in a set"
let dragIds = null
function dropTarget(e) {
  const li = e.target.closest('#task-list li')
  if (!li) return null
  if (li.classList.contains('set-head')) return { kind: 'into', setId: li.dataset.set, li }
  if (li.classList.contains('set-empty')) return { kind: 'into', setId: li.dataset.inSet, li }
  if (li.dataset.inSet && li.dataset.id) {
    const r = li.getBoundingClientRect()
    return { kind: 'at', setId: li.dataset.inSet, id: li.dataset.id, after: e.clientY > r.top + r.height / 2, li }
  }
  if (li.dataset.loose) return { kind: 'out', li }
  return null
}
function clearDropMarks() {
  $('#task-list').querySelectorAll('.drop-before, .drop-after, .drop-into').forEach((el) => el.classList.remove('drop-before', 'drop-after', 'drop-into'))
}
async function dropTasks(target, ids) {
  ids = movable(ids)
  if (!ids.length) return
  if (target.kind !== 'out' && readyMade(state.sets.find((s) => s.id === target.setId))) return toast(READY_STAYS)
  if (target.kind === 'out') {
    const inSets = ids.filter((id) => rowOf(id)?.setId)
    if (inSets.length) await changeMembership(`Took ${plural(inSets.length, 'task', 'tasks')} out of the set.`, () => ungroup(inSets))
    return
  }
  const set = state.sets.find((s) => s.id === target.setId)
  if (!set) return
  const newcomers = ids.filter((id) => !set.taskIds.includes(id))
  if (target.kind === 'into') {
    if (newcomers.length) await changeMembership(`Added ${plural(newcomers.length, 'task', 'tasks')} to “${set.title}”.`, () => store.setTasks(set.id, { add: newcomers }), { added: newcomers })
    return
  }
  const order = set.taskIds.filter((id) => !ids.includes(id))
  let at = order.indexOf(target.id)
  if (at < 0) at = order.length
  else if (target.after) at++
  order.splice(at, 0, ...ids)
  const msg = newcomers.length ? `Added ${plural(newcomers.length, 'task', 'tasks')} to “${set.title}”.` : ''
  await changeMembership(msg, () => store.setTasks(set.id, { add: newcomers, order }), { added: newcomers })
}
function bindDrag() {
  const list = $('#task-list')
  list.addEventListener('dragstart', (e) => {
    const li = e.target.closest('li[data-id]')
    if (!li) return
    dragIds = state.selected.has(li.dataset.id) ? orderedSelection() : [li.dataset.id]
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', dragIds.join(','))
    li.classList.add('dragging')
  })
  list.addEventListener('dragend', () => {
    dragIds = null
    clearDropMarks()
    list.querySelectorAll('.dragging').forEach((el) => el.classList.remove('dragging'))
  })
  list.addEventListener('dragover', (e) => {
    if (!dragIds) return
    const t = dropTarget(e)
    clearDropMarks()
    if (!t) return
    e.preventDefault()
    t.li.classList.add(t.kind === 'at' ? (t.after ? 'drop-after' : 'drop-before') : 'drop-into')
  })
  list.addEventListener('dragleave', (e) => {
    if (!list.contains(e.relatedTarget)) clearDropMarks()
  })
  list.addEventListener('drop', async (e) => {
    if (!dragIds) return
    e.preventDefault()
    const t = dropTarget(e)
    const ids = dragIds
    dragIds = null
    clearDropMarks()
    if (t) await dropTasks(t, ids)
  })
}

// ---- the set view
const VIEWS = { empty: '#empty', task: '#editor-view', set: '#set-view', trash: '#trash-view', search: '#search-view', review: '#review-view', progress: '#progress-view', lobby: '#lobby-view', lobbies: '#lobbies-view', exams: '#exams-view', academy: '#academy-view', profile: '#profile-view', connect: '#connect-view', settings: '#settings-view', about: '#about-view', viz: '#viz-view', way: '#way-view' }
function showView(name) {
  // leaving a set with an edit not handed over yet (its fields are about to show another set or go away)
  if (setSaveTimer && state.setView) saveSet()
  for (const [v, sel] of Object.entries(VIEWS)) $(sel).classList.toggle('hidden', v !== name)
  if (name !== state.view) Morph.land($(VIEWS[name]))
  $('#results').classList.toggle('hidden', name !== 'task')
  mark()
  if (name !== 'set') state.setView = null
  if (name !== 'lobby') state.lobbyView = state.lobbyTopic = null
  state.view = name
  showTaskPin()
  // a document (Assembly) shows its paper, outline and parts instead of a task's statement and grading
  const doc = docOpen()
  const other = document.body.classList.contains('doc-open') !== doc
  document.body.classList.toggle('doc-open', doc)
  if (other) fitSource() // a document needs more room than a task
  if (!doc) AssemblyUi.closeDoc()
  if (!doc || !state.current.deck) SlidesUi.close()
  state.progressView = name === 'progress'
  state.trashView = name === 'trash'
  state.searchView = name === 'search'
  state.reviewView = name === 'review'
  if (name !== 'way') state.wayView = null
  if (name !== 'task') document.body.classList.remove('review-blind')
  state.lobbiesView = name === 'lobbies'
  state.examsView = name === 'exams'
  // another page than the task and the road: the stone in hand is put down
  if (!['task', 'academy', 'empty'].includes(name)) academy.drop()
  if (name !== 'empty' && $('#me-sheet')) $('#me-sheet').hidden = true // or the bar stays away on the next page
  if (name === 'task') setPhoneTab('answer')
  else delete document.body.dataset.ptab, mark()
  const home = name === 'empty' ? renderHome() : null
  if (name !== 'viz') visualizers?.hide()
  if (name !== 'task') {
    unlight()
    clearHighlights()
    clearStepBadges()
  }
  renderNav()
  renderCrumb()
  return home
}
// A simple page: leaves the open task or set first. Whoever opens it draws it and only then calls restoreScroll, or
// the old page would be laid out for nothing.
async function openPage(name, hash) {
  depart()
  saveScroll()
  state.current = null
  state.dirty = false
  renderConflict()
  showView(name)
  setRoute(hash)
  renderList()
  if (isPhone()) setSidebar(false)
}
const openLobbies = () => Morph.morph(openLobbies0, { view: 'lobbies' })
const openLobbies0 = async () => {
  await openPage('lobbies', 'lobbies')
  if (!catalog) restoreScroll(viewKey())
  await renderLobbies()
  restoreScroll(viewKey())
}
const openExams = () => Morph.morph(openExams0, { view: 'exams' })
const openExams0 = async () => {
  await openPage('exams', 'exams')
  renderExams()
  restoreScroll(viewKey())
  if (state.member && !state.sample) CalendarUi.loadDays()
}
// Academy (public/academyui.js): the road through a whole subject, a short set of tasks at each stone
const academy = createAcademy({
  tex: lobbyTex, still, nameOf, setsByTopic, tasksOf, isTraining,
  scroller: () => scroller(),
  // made further down in this file
  esc: (s) => esc(s), plural: (...a) => plural(...a), toast: (...a) => toast(...a), topicTitle: (...a) => topicTitle(...a),
  host: () => $('#academy-body'),
  here: () => state.view === 'academy',
  moved: () => state.view === 'empty' && showToday() && $('#me-sheet')?.hidden !== false && renderHome(), // started on another device
  space: () => state.space,
  lang: () => contentLang(state.lang),
  national: natl,
  member: () => state.member,
  api: (...a) => api(...a),
  owner: () => saveOwner(),
  synced: () => Boolean(state.member && !state.sample && store.kind === 'server' && !state.config?.newAccount),
  showsCourse: (id) => Profile.showsCourse(state.profile, id),
  trainingRef: (ref) => trainingRefs.has(ref),
  tasks: () => state.tasks,
  isDone: Learning.isDone,
  waits: (t) => hideScores(setOf(t)),
  lobbies: () => (ownerView() ? knownLobbies() : catalog || []),
  titlesOf: async (id) => new Map((await loadLobby(id)).topics.flatMap((tp) => tp.sets.flatMap((s) => s.tasks.map((t) => [t.packRef, nameOf(t)])))),
  glyph: (id) => glyphHtml(id),
  reviewIcon: `<svg viewBox="0 0 16 16" aria-hidden="true">${ICONS.review}</svg>`,
  due: () => (state.member ? reviewInSpace().length : 0),
  switchSpace: (sp) => switchSpace(sp),
  openKey: openAcademyTask,
  openRoad: () => openAcademy(),
  current: () => state.current && rowOf(state.current.id),
})
// the student's own templates in the figure builder, the same on every device (public/templates.js)
const templates = createTemplates({
  storage: localStorage,
  api: (...a) => api(...a),
  owner: () => saveOwner(),
  synced: () => Boolean(state.member && !state.sample && store.kind === 'server' && !state.config?.newAccount),
})
FigureUi.lend(templates)
// after the last task of a stone: on to the next one when this one is done, or back to the road
const afterStone = () => (academy.finished(rowOf(state.current?.id)) ? academy.walkOn(rowOf(state.current.id)) : openAcademy())
function openAcademyTask(key, lobby) {
  const row = state.tasks.find((t) => t.packRef === key) || rowOf(key)
  return row ? openTask(row.id) : openPackTask(lobby, key)
}
// Continue on Today: the next task of the road, with the road's strip over it
const goOnward = () => academy.go((key, lobby) => {
  const row = state.tasks.find((t) => t.packRef === key) || rowOf(key)
  return row ? enterTask(row.id) : openPackTask(lobby, key)
})
const openAcademy = () => Morph.morph(openAcademy0, { view: 'academy' })
const openAcademy0 = async () => {
  academy.closeStone()
  await openPage('academy', 'academy')
  if (!catalog) await loadCatalog().catch(() => {})
  if (state.view !== 'academy') return
  academy.pull()
  academy.render()
  tintScreen()
  restoreScroll(viewKey())
  academy.toNext()
}
// Profile (public/profilepage.js): who works here and how far they have come, and on a phone the way to what has no tab
const openProfile = () => Morph.morph(openProfile0, { view: 'profile' })
const openProfile0 = async () => {
  await openPage('profile', 'profile')
  await renderProfile()
  restoreScroll(viewKey())
}
let profileDraws = 0
async function renderProfile() {
  const mine = ++profileDraws
  const asked = progressDocs().catch(() => null)
  if (!catalog) await loadCatalog().catch(() => {})
  // the gradings can take long after a deploy: what is known already stands there until they are here
  const soon = await Promise.race([asked, new Promise((r) => setTimeout(r, TODAY_WAITS, undefined))])
  const draw = (docs) => {
    if (mine !== profileDraws || state.view !== 'profile') return
    $('#profile-body').innerHTML = profileHtml(profileData(docs), { esc })
    tintScreen()
  }
  draw(soon || progressSoFar())
  if (soon === undefined) void asked.then((docs) => docs && draw(docs))
}
function profileData(docs) {
  const own = state.tasks.filter((t) => !Assembly.isDoc(t))
  const here = own.filter((t) => spaceOf(t.subject) === state.space)
  const times = docs.flatMap((d) => d.gradings.map((g) => g.at))
  const name = firstName()
  const p = state.profile
  const solved = own.filter((t) => Learning.isDone(t) && !hideScores(setOf(t))).length
  const days = daysOf(times)
  const m = inAssembly() ? { medals: '', n: 0 } : milestones(packSetsInNotebook(catalog || []), here)
  const due = state.member ? reviewInSpace().length : 0
  const since = own.reduce((a, t) => (t.createdAt && (!a || t.createdAt < a) ? t.createdAt : a), '')
  const roads = ['math', 'physics'].filter((s) => p.subjects.includes(s)).map((space) => ({ space, name: SPACE_NAME[space], ...academy.far(space) })).filter((r) => r.total)
  const row = (href, icon, title, note = '', more = {}) => ({ href, icon: ICONS[icon], name: title, note, ...more })
  return {
    name: name ? esc(name) : 'Your profile',
    letter: state.member ? $('#account-btn').textContent : '',
    line: [state.member ? (p.role === 'teacher' ? 'Teacher' : 'Student') : 'Your pages stay in this browser', ...(state.member && since ? [`<span>Here since</span> <span translate="no">${esc(monthOf(since))}</span>`] : [])],
    stats: [[solved, solved === 1 ? 'task solved' : 'tasks solved'], [days, days === 1 ? 'day worked' : 'days worked'], [m.n, m.n === 1 ? 'milestone' : 'milestones']],
    tone: Lit.toneOf(null, { space: state.space }),
    roads: roads.map((r) => ({ ...r, next: r.next && lobbyTex(r.next) })),
    times,
    medals: m.medals,
    medalsOf: SPACE_NAME[state.space],
    rows: [
      ...(state.member || solved ? [row('#review', 'review', 'Review', due ? '' : 'Nothing to review now', { count: due || '' }), row('#progress', 'progress', 'Progress', 'Points, levels and skills')] : []),
      ...(state.member ? [row('#exams', 'exam', 'Exams', 'Timed, like the real one')] : []),
      { act: 'tasks', icon: ICONS.list, name: state.member ? 'My notebook' : 'My pages', note: plural(here.length, 'task', 'tasks'), cls: 'pr-phone' },
    ],
    more: [
      ...(state.member ? [row('#connections', 'plug', 'Connections', 'Drive, your Claude, calendar')] : []),
      ...(state.member ? [] : [{ act: 'signin', icon: ICONS.signin, name: 'Sign in', note: 'Keep your work on every device' }]),
      row('#settings', 'sliders', 'Settings'),
      row('#about', 'info', 'How it works'),
    ],
  }
}
const monthOf = (iso) => ((d) => (contentLang(state.lang) === 'fi' ? `${d.getMonth() + 1}/${d.getFullYear()}` : d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })))(new Date(iso))
const openConnections = () => Morph.morph(openConnections0, { view: 'connect' })
const openConnections0 = async () => {
  await openPage('connect', 'connections')
  renderConnections()
  restoreScroll(viewKey())
}
const openSettings = () => Morph.morph(openSettings0, { view: 'settings' })
const openSettings0 = async () => {
  await openPage('settings', 'settings')
  renderSettings()
  restoreScroll(viewKey())
}
const openAbout = () => Morph.morph(openAbout0, { view: 'about' })
const openAbout0 = async () => {
  await openPage('about', 'about')
  renderAbout()
  restoreScroll(viewKey())
}
function setLookLock(on) {
  lockLook(on)
  toast(on ? `The visualizers stay on ${getLook() === 'night' ? 'Night' : 'Paper'}.` : 'The visualizers follow light and dark again.')
}
// the visualizers (public/vizui.js): made the first time the page is opened. tab: 'planes' | 'iter' | 'curves' | 'seq' | 'series' | 'phase' | null (the last used)
let visualizers = null
const vizHash = (tab) => `visualizers=${tab}`
const openVisualizers = async (tab = null, src = null) => {
  visualizers ||= createVisualizers({
    host: $('#viz-view'),
    formulaSrc: (tex) => `${BASE}/math.svg?latex=${encodeURIComponent(tex)}`,
    toast: (text) => toast(text),
    onTab: (name) => {
      if (state.view === 'viz') setRoute(vizHash(name), { replace: true })
    },
  })
  if (src && tab) visualizers.setFormula(tab, src)
  await openPage('viz', vizHash(tab || visualizers.tab()))
  restoreScroll(viewKey())
  visualizers.show(tab)
}
// Lens (public/lens.js): the small visualizer floating over a task or a lobby, made the first time it is opened
let lens = null
const lensNow = () =>
  (lens ||= createLens({
    formulaSrc: (tex) => `${BASE}/math.svg?latex=${encodeURIComponent(tex)}`,
    toast: (text) => toast(text),
    openFull: (tab, src) => openVisualizers(tab, src),
  }))
// on the page of a lobby Lens fits: a button to open it there
const lensLobbyBtn = (id) => {
  const mode = lensFor({ lobby: id })
  return mode ? `<button type="button" class="btn white lens-open" data-lens-open="${mode}" title="Lens: a small visualizer that floats over the page">${LENS_MARK}Lens</button>` : ''
}
// the Lens button in a task's ribbon: for tasks of a lobby it fits, or that speak of complex numbers or iterations
function showLensButton(t) {
  const b = $('#lens-btn')
  if (!b) return
  let text = ''
  try {
    text = JSON.stringify([t?.title, t?.statement, t?.parts, t?.question, t?.text]).slice(0, 40000)
  } catch {}
  const mode = t ? lensFor({ lobby: setOf(rowOf(t.id) || t)?.lobby || null, text }) : null
  b.classList.toggle('hidden', !mode)
  b.dataset.lens = mode || ''
}
// the sidebar's nav and the phone tab bar mark where you are
function renderNav() {
  const v = state.view
  const here = { empty: 'home', set: 'tasks', lobbies: 'lobbies', lobby: 'lobbies', review: 'review', way: 'review', progress: 'progress', exams: 'exams', academy: 'academy', profile: 'profile', connect: 'connections', settings: 'settings', about: 'about', viz: 'visualizers' }[v] || ''
  // the Navigation and Connected panels can sit in either dock (Arrange)
  document.querySelectorAll('#side-nav [data-nav], .sidebar-foot [data-nav]').forEach((a) => {
    const on = a.dataset.nav === here
    a.classList.toggle('on', on)
    if (a.tagName === 'A') on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')
  })
  // what has no tab of its own is reached through Profile
  const tab = ['review', 'progress', 'exams', 'connections', 'settings', 'about'].includes(here) ? 'profile' : here
  document.querySelectorAll('#tabbar [data-tb]').forEach((a) => a.classList.toggle('on', a.dataset.tb === tab))
  TouchNav.pageOpened()
  renderTopBack()
  tintScreen()
  Arrange.refresh()
  tutorSync()
}
// on a phone, inside a lobby or a set, the logo's place at the top belongs to the way back (phone.css)
function renderTopBack() {
  const a = $('#top-back')
  const set = state.view === 'set' && state.sets.find((s) => s.id === state.setView)
  let to = null
  if (state.view === 'lobby') to = state.lobbyTopic ? [`#lobby=${state.lobbyView}`, lobbyTitle(state.lobbyView)] : ['#lobbies', 'Lobbies']
  else if (set) to = set.lobby ? [`#lobby=${set.lobby}`, lobbyTitle(set.lobby)] : ['./', 'Today']
  else if (state.view === 'way') to = ['#review', 'Review']
  a.hidden = !to
  document.body.classList.toggle('has-back', Boolean(to))
  if (!to) return
  a.setAttribute('href', to[0])
  a.toggleAttribute('data-crumb-home', to[0] === './')
  a.querySelector('span').textContent = to[1]
}
// on a phone a lit panel runs to the top of the screen, and the strip that Safari paints behind the clock wears its colour
// (.sky, .sky-edge in phone.css)
function tintScreen() {
  const lit = isPhone() && document.querySelector('.main > .view:not(.hidden) :is(.hello.lit, .hero, .lobby-hall, .tband, .pg-band, .asm-band, .ac-band, .pr-band)')
  const c = lit && getComputedStyle(lit).getPropertyValue('--lit-b').trim()
  for (const el of [$('#sky'), $('#sky-edge')]) {
    if (c) el.style.setProperty('--sky', c)
    el.hidden = !c
  }
}
// the header's breadcrumb: where the open view sits
function renderCrumb() {
  const el = $('#crumb')
  const link = (href, text, attrs = '') => `<a href="${esc(href)}"${attrs}>${lobbyTex(text)}</a>`
  const sep = '<span class="sep" aria-hidden="true">›</span>'
  const v = state.view
  let parts = []
  if (v === 'empty') parts = [`<span>${inAssembly() ? 'Assembly' : showToday() ? 'Today' : 'Start'}</span>`]
  else if (v === 'task' && docOpen()) parts = [link('./', 'Assembly', ' data-crumb-home="1"'), `<span>${esc($('#title').value.trim() || state.current.title || 'Untitled document')}</span>`]
  else if (v === 'lobbies') parts = ['<span>Lobbies</span>']
  else if (v === 'lobby') parts = state.lobbyTopic ? [link('#lobbies', 'Lobbies'), link(`#lobby=${state.lobbyView}`, lobbyTitle(state.lobbyView)), `<span>${lobbyTex(topicTitle(state.lobbyView, state.lobbyTopic))}</span>`] : [link('#lobbies', 'Lobbies'), `<span>${esc(lobbyTitle(state.lobbyView))}</span>`]
  else if (v === 'set') {
    const set = state.sets.find((s) => s.id === state.setView)
    parts = set?.lobby ? [link('#lobbies', 'Lobbies'), link(`#lobby=${set.lobby}`, lobbyTitle(set.lobby)), `<span>${esc(set.title || 'Untitled set')}</span>`] : [`<span>${esc(set?.title || 'Set')}</span>`]
  } else if (v === 'task' && reviewBlind(state.current)) {
    parts = [link('#review', 'Review'), `<span>Task ${state.review.queue.indexOf(state.current.id) + 1 || 1} of ${state.review.queue.length || 1}</span>`]
  } else if (v === 'way') {
    parts = [link('#review', 'Review'), `<span>${esc(nameOf(rowOf(state.wayView) || {}) || 'Another way')}</span>`]
  } else if (v === 'task') {
    const t = state.current
    const set = t ? setOf(rowOf(t.id) || t) : null
    if (set?.lobby) parts = [link(`#lobby=${set.lobby}`, lobbyTitle(set.lobby)), link(`#lobby=${set.lobby}/${set.topic}`, topicTitle(set.lobby, set.topic)), `<span>${esc(Lobbies.levelShort(set.level) + (set.setNo > 1 ? ` · set ${set.setNo}` : ''))}</span>`]
    else if (set) parts = [link(`#set=${set.id}`, set.title || 'Untitled set'), `<span>${esc(nameOf(t) || 'Untitled task')}</span>`]
    else parts = [`<span>${state.member ? 'My notebook' : 'This browser'}</span>`, `<span>${esc(nameOf(t) || 'Untitled task')}</span>`]
  } else {
    const names = { review: 'Review', progress: 'Progress', search: 'Search', trash: 'Trash', exams: 'Exams', academy: 'Academy', profile: 'Profile', connect: 'Connections', settings: 'Settings', about: 'How it works', viz: 'Visualizers' }
    parts = [`<span>${names[v] || ''}</span>`]
  }
  el.innerHTML = parts.join(sep)
  renderTopBack()
  tintScreen()
  Arrange.rescope()
}

function openSetView(id, opts) {
  return Morph.morph(() => openSetView0(id, opts), { view: 'set', set: id })
}
async function openSetView0(id, { focusTitle = false } = {}) {
  depart()
  const set = state.sets.find((s) => s.id === id)
  if (!set) return
  // a set opens in its own space, however it was reached (a link in Exams, Progress or Assembly, the address)
  if (spaceOf(set.subject) !== state.space) {
    setSpace(spaceOf(set.subject))
    renderList()
  }
  saveScroll()
  state.current = null
  state.dirty = false
  renderConflict()
  showView('set')
  state.setView = id
  $('#set-title').value = set.title || ''
  $('#set-course').value = courseShown(set)
  $('#set-subject').value = set.subject || 'Mathematics (long)'
  $('#set-mode').value = set.mode || 'practice'
  $('#set-time').value = set.timeLimitMin ?? ''
  $('#set-purple').checked = set.tier === 'purple'
  $('#set-description').value = set.description || ''
  $('#set-save-state').textContent = ''
  renderSetView()
  setRoute('set=' + id)
  renderList()
  renderCrumb()
  if (isPhone()) setSidebar(false)
  restoreScroll('set:' + id)
  if (focusTitle) $('#set-title').select()
  if (set.lobby) introFirst(set.lobby)
}

function renderSetView() {
  const set = state.sets.find((s) => s.id === state.setView)
  if (!set) return closeTask()
  const crumbs = $('#set-crumbs')
  crumbs.classList.toggle('hidden', !Lobbies.setKey(set))
  if (Lobbies.setKey(set)) crumbs.innerHTML = lobbyCrumbs(set, { home: true }) + `<span aria-current="page">${lvChip(set.level, set.setNo > 1 ? ` · set ${set.setNo}` : '')}</span>`
  const purple = set.tier === 'purple'
  $('#set-view').classList.toggle('purple', purple)
  // the set's area: its glyph tile and the strip over its head (a set outside the lobbies has none)
  const area = areaOf(set.lobby) + (purple ? ' uni' : '')
  $('#set-view .set-head-box').className = `task-head set-head-box a-${area}${Lobbies.setKey(set) ? ` lvhead lv-${set.level}` : ''}`
  $('#set-tile').innerHTML = set.lobby ? glyphHtml(set.lobby) : AREA_GLYPH.none
  $('#set-tile').className = `tile l a-${area}`
  balance($('#set-view'))
  $('#set-mode').querySelector('option[value="exam"]').disabled = purple
  $('#set-mode').title = purple ? 'University-level sets are always practice' : ''
  $('#set-time-wrap').classList.toggle('hidden', set.mode !== 'exam')
  const st = setStats(set)
  const hide = hideScores(set)
  // all, some or none of its tasks
  const given = assignedOf(st.tasks).length
  $('#set-assigned').checked = given > 0 && given === st.tasks.length
  $('#set-assigned').indeterminate = given > 0 && given < st.tasks.length
  $('#set-assigned').disabled = !st.tasks.length
  $('#set-rows').innerHTML =
    st.tasks
      .map((t, i) => {
        const [cls, label] = statusOf(t, set)
        const show = !hide && t.lastScore != null
        const pct = show ? Math.round((100 * t.lastScore) / (t.maxPoints || 12)) : 0
        return `<tr data-id="${t.id}" tabindex="0">
          <td class="num">${i + 1}</td>
          <td>${Sets.effectiveMode(t, set) === 'scored' ? LOCK : ''}${esc(nameOf(t))}${t.partCount ? `<span class="parts-badge">${t.partCount} parts</span>` : ''}${Lobbies.setKey(set) && set.level === 'pink' && t === edgeOf(st.tasks) && i > 0 ? ' <span class="edge-chip" title="The last and hardest task of the level III set">Edge task</span>' : ''}${t.assigned ? ' ' + ASSIGNED_CHIP : ''}${isTraining(t) ? ' ' + TRAINING_CHIP : ''}${t.originKind ? `<span class="row-src">${esc(Origins.originLine(t, natl()))}</span>` : ''}</td>
          <td class="num">${t.maxPoints ?? ''}</td>
          <td class="num">${show ? t.lastScore : '–'}</td>
          <td><span class="status ${cls}">${label}</span></td>
          <td class="bar-col"><div class="mini-bar"><div style="width:${pct}%"></div></div></td>
        </tr>`
      })
      .join('') ||
    '<tr><td colspan="6" class="muted">No tasks in this set yet. “Add task to set” makes one here; tasks can also be dragged onto the set in the sidebar.</td></tr>'
  const pct = st.max ? Math.round((100 * st.points) / st.max) : 0
  $('#set-total').innerHTML = st.tasks.length
    ? `<tr><td></td><td>Total</td><td class="num">${st.max}</td><td class="num">${hide ? '–' : st.points}</td>
        <td>${hide ? 'Hidden until the exam is submitted' : `${pct}%<span class="tot-more"> of all points</span> · ${st.graded.length}/${st.tasks.length} graded${st.avg != null ? `<span class="tot-more">, avg ${st.avg}%</span>` : ''}`}</td>
        <td class="bar-col"><div class="mini-bar"><div style="width:${hide ? 0 : pct}%"></div></div></td></tr>`
    : ''
  renderExamPanel(set)
  $('#grade-set').classList.toggle('hidden', set.mode === 'exam')
  // the way forward: a slim lit strip in the lobby's colours naming the next task that is not done, with one button.
  // An exam set has its own panel, and a finished or empty set needs no strip.
  const nextIdx = set.mode === 'exam' ? -1 : st.tasks.findIndex((t) => !Learning.isDone(t))
  const nextEl = $('#set-next')
  nextEl.classList.toggle('hidden', nextIdx < 0)
  if (nextIdx >= 0) {
    const nt = st.tasks[nextIdx]
    const doneN = st.tasks.filter(Learning.isDone).length
    const begun = st.tasks.some(workedOn)
    const tone = Lit.toneOf(set.lobby, { space: state.space, uni: purple })
    nextEl.className = `set-next ${Lit.litCls(tone)}`
    nextEl.style.cssText = Lit.styleOf(tone)
    nextEl.innerHTML = `${Lit.artHtml(tone)}<div class="sn-text"><p class="sn-eye">${begun ? 'Next' : 'Start here'} · task ${nextIdx + 1} of ${st.tasks.length}</p><b>${esc(nameOf(nt) || 'Untitled task')}</b></div><span class="sn-done">${doneN} of ${st.tasks.length} done</span><button type="button" class="lit-pill" data-set-next="${esc(nt.id)}">${startWord(begun)}${Lit.CHEV}</button>`
    nextEl.onclick = (e) => {
      const b = e.target.closest('[data-set-next]')
      if (b) openTask(b.dataset.setNext)
    }
  }
  renderSetGrading()
  // a ready-made set reads as text: only the university level switch is its own to change. Its copy button takes
  // the place of "Add task to set".
  const ready = readyMade(set)
  $('#set-view').classList.toggle('ready', ready)
  for (const id of ['#set-title', '#set-course', '#set-description']) $(id).readOnly = ready
  showTitles()
  $('#set-subject').disabled = ready
  if (ready) $('#set-mode').disabled = $('#set-time').disabled = true
  $('#set-description').classList.toggle('hidden', ready && !(set.description || '').trim())
  $('#delete-set').classList.toggle('hidden', ready)
  $('#delete-set').title = set.copyOf ? 'Move this personal copy and its tasks to the trash' : 'Move the set to the trash folder; its tasks stay'
  $('#set-add-task').classList.toggle('hidden', ready)
  $('#set-copy').classList.toggle('hidden', !ready)
  $('#set-actions-hint').textContent = ready
    ? 'A ready-made set stays as it is. A copy under My own is yours to change.'
    : 'Drag tasks from the sidebar onto the set to add them; drag within it to reorder (or Alt+↑/↓).'
}

// ---- a question that is answered No or Yes: the same card as the one before edit mode (blue No, red Yes)
let confirmDone = null
function askConfirm({ title, text, no = 'No', yes = 'Yes', calm = false }) {
  // calm: Yes changes nothing that matters, so it is the blue one
  $('#confirm-yes').className = calm ? 'btn primary' : 'btn danger-fill'
  $('#confirm-no').className = calm ? 'btn' : 'btn primary'
  $('#confirm-title').textContent = title
  $('#confirm-text').textContent = text
  $('#confirm-no').textContent = no
  $('#confirm-yes').textContent = yes
  const back = document.activeElement
  $('#confirm-dialog').classList.remove('hidden')
  $('#confirm-no').focus()
  return new Promise((resolve) => {
    confirmDone = (answer) => {
      confirmDone = null
      $('#confirm-dialog').classList.add('hidden')
      back?.focus?.()
      resolve(answer)
    }
  })
}

// ---- a personal copy of a ready-made set: a set of one's own under My own, with copies of the tasks (statements,
// parts, points and marking guidelines; no answers, no gradings). The ready-made set and its tasks are not touched.
function copyName(title) {
  const base = `${title || 'Set'} · personal copy`
  const taken = new Set(state.sets.map((s) => s.title))
  if (!taken.has(base)) return base
  let n = 2
  while (taken.has(`${base} ${n}`)) n++
  return `${base} ${n}`
}
let copying = false
async function copySet() {
  const set = state.sets.find((s) => s.id === state.setView)
  if (!set || !readyMade(set) || copying) return
  const n = tasksOf(set).length
  const yes = await askConfirm({
    title: 'Copy this set?',
    text: `This makes “${copyName(set.title)}” under My own, with ${plural(n, 'task', 'tasks')} and empty answers. The copy is yours: its tasks can be edited, added, removed and reordered, and it can be deleted. The ready-made set stays as it is, and your answers and scores stay with it. Most people never need a copy.`,
    no: 'No, keep it as it is',
    yes: 'Yes, copy',
  })
  if (!yes) return
  copying = true
  $('#set-copy').disabled = true
  let copy = null
  const note = addNote(`Copying ${plural(n, 'task', 'tasks')}…`, n)
  const added = []
  try {
    const tasks = (await Promise.all(set.taskIds.map((id) => store.get(id).catch(() => null)))).filter(Boolean)
    copy = await store.createSet({ title: copyName(set.title), subject: set.subject, course: courseShown(set), description: set.description || '', copyOf: Lobbies.setKey(set), ...(set.tier ? { tier: set.tier } : {}) })
    for (const t of tasks) {
      const made = await store.create({
        title: t.title, titles: t.titles, subject: t.subject, source: t.source, maxPoints: t.maxPoints, tools: toolsOf(t, set),
        promptHtml: t.promptHtml || '', promptHtmlFi: t.promptHtmlFi || '', guidelines: t.guidelines || '',
        parts: t.parts?.length ? t.parts.map((p) => ({ label: p.label, maxPoints: p.maxPoints, promptHtml: p.promptHtml || '', promptHtmlFi: p.promptHtmlFi || '', answerHtml: '', answerText: '' })) : undefined,
        ...(t.gradingMode === 'scored' ? { gradingMode: 'scored' } : {}),
        setId: copy.id,
      })
      note.step(added.push(made.id))
    }
    await loadTasks()
    driveChanged()
    await openSetView(copy.id)
    note.done(`Copied to My own as “${copy.title}”.`)
    showArrived(added)
  } catch (e) {
    await loadTasks().catch(() => {})
    note.fail('Could not finish the copy: ' + whyNot(e) + (copy ? ' What was copied so far is under My own.' : ''))
  } finally {
    copying = false
    $('#set-copy').disabled = false
  }
}
// ---------------------------------------------------------------- exam mode
// "Start exam" starts a timer (default 360 min). Step checks are off unless allowed, and nothing is graded before
// "Submit exam" or the end of the time: then every task is graded, and that first grading is its official score.
const exam = { timer: null, submitting: false, retryAt: 0, warned: null, grading: null, resultKey: null, result: null }

const fmtMinutes = (min) => {
  const h = Math.floor(min / 60)
  const m = min % 60
  return h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`
}
const fmtClock = (d) => new Date(d).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
const fmtLeft = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}
const examOn = (set) => ['running', 'timeup'].includes(Sets.examPhase(set))
const runningExam = () => state.sets.find(examOn)
function replaceSet(next) {
  const i = state.sets.findIndex((s) => s.id === next.id)
  if (i >= 0) state.sets[i] = next
  else state.sets.push(next)
}

function renderExamPanel(set) {
  const host = $('#set-exam')
  const phase = Sets.examPhase(set)
  const on = examOn(set)
  for (const id of ['#set-mode', '#set-time', '#set-purple']) $(id).disabled = on
  if (phase === 'none') {
    host.innerHTML = ''
    return
  }
  const n = (set.taskIds || []).length
  if (phase === 'ready') {
    const max = tasksOf(set).reduce((a, t) => a + (Number(t.maxPoints) || 0), 0)
    // physics has no part A
    const partA = tasksOf(set).every((t) => t.subject === 'Physics') ? null : CalcRule.partAOf(tasksOf(set))
    host.innerHTML = `<div class="exam-box">
      <p><strong>Exam mode.</strong> ${n} ${n === 1 ? 'task' : 'tasks'}, ${max} points, ${fmtMinutes(Sets.examMinutes(set))}. The results stay hidden until you submit the exam; then every task is graded, and those gradings are the official scores.</p>
      <div class="exam-actions">
        <button class="btn primary" id="exam-start"${n ? '' : ' disabled'}>Start exam</button>
        <label class="hint"><input type="checkbox" id="exam-allow-checks" /> Allow step checks during the exam (the real exam has none)</label>
        ${partA == null ? '' : `<label class="hint exam-parta"><span>Part A, no calculator or graphs: the first</span> <input type="number" id="exam-parta" min="0" max="${n}" step="1" value="${partA}" inputmode="numeric" /> <span>tasks</span></label>`}
      </div>
    </div>`
    return
  }
  if (on) {
    host.innerHTML = `<div class="exam-box running">
      <p><strong>Exam in progress.</strong> Started ${fmtClock(set.exam.startedAt)}, ends ${fmtClock(Sets.examEndsAt(set))}. Step checks are ${set.exam.allowChecks ? 'on' : 'off'}.</p>${set.exam.partA ? `
      <p class="hint">${set.exam.partA === 1 ? 'The first task is' : `The first ${set.exam.partA} tasks are`} part A: the calculator and the graph builder are locked there.</p>` : ''}
      <div class="exam-actions">
        <span class="exam-left" data-exam-left></span>
        <button class="btn primary" id="exam-submit">Submit exam</button>
        <button class="btn ghost" id="exam-cancel">Cancel exam</button>
      </div>
    </div>`
    tickExam()
    return
  }
  if (exam.grading?.setId === set.id) return renderExamProgress()
  renderExamResult(set)
}

function renderExamProgress() {
  const g = exam.grading
  if (!g) return
  const pct = g.total ? Math.round((100 * g.done) / g.total) : 0
  const text = g.done < g.total ? `Graded ${g.done} of ${g.total}, ${GRADE_PARALLEL} at a time…` : 'Finishing…'
  if (state.setView === g.setId) {
    $('#set-exam').innerHTML = `<div class="exam-box"><p><strong>Grading the exam.</strong> ${text}</p><div class="exam-progress" role="progressbar" aria-valuemin="0" aria-valuemax="${g.total}" aria-valuenow="${g.done}"><div style="--p:${pct / 100}"></div></div></div>`
  }
  tickExam()
}

async function renderExamResult(set) {
  const host = $('#set-exam')
  const key = set.id + ':' + set.taskIds.map((id) => rowOf(id)?.updatedAt || '').join(',')
  if (exam.resultKey !== key) {
    exam.resultKey = key
    exam.result = null
    host.innerHTML = '<div class="exam-box"><p class="muted">Loading the result…</p></div>'
    const tasks = (await Promise.all(set.taskIds.map((id) => store.get(id).catch(() => null)))).filter(Boolean)
    if (exam.resultKey !== key) return
    exam.result = Sets.examResult(tasks)
  }
  if (state.setView !== set.id || !exam.result) return
  const r = exam.result
  const took = Math.round((Date.parse(set.exam.submittedAt) - Date.parse(set.exam.startedAt)) / 60000)
  const item = (x, note) => `<li><a href="#${x.id}" data-open="${x.id}">${x.n}. ${esc(x.title)}</a> <span class="pts">${x.points}/${x.max}</span>${note ? `<div class="note">${richText(note)}</div>` : ''}</li>`
  host.innerHTML = `<div class="exam-result">
    <h2>Exam result</h2>
    <div class="exam-total"><span class="num">${r.points}</span><span class="den">/ ${r.max}</span><span class="pct">${r.pct}%</span></div>
    <p class="muted">Submitted ${fmtDate(set.exam.submittedAt)}${took > 0 ? ` after ${fmtMinutes(took)}` : ''} · ${r.graded} of ${r.total} ${r.total === 1 ? 'task' : 'tasks'} graded</p>
    ${r.graded < r.total ? `<div class="exam-missing">${r.total - r.graded} ${r.total - r.graded === 1 ? 'task is' : 'tasks are'} not graded yet. <button class="btn" id="exam-grade-rest">Grade ${r.total - r.graded === 1 ? 'it' : 'them'} now</button></div>` : ''}
    ${r.strongest.length || r.weakest.length ? `<div class="exam-cols">
      <div><h3>Strongest</h3><ul class="plain">${r.strongest.map((x) => item(x, x.note)).join('') || '<li class="muted">None</li>'}</ul></div>
      <div><h3>Weakest</h3><ul class="plain">${r.weakest.map((x) => item(x, x.note)).join('') || '<li class="muted">None: every task has full points.</li>'}</ul></div>
    </div>` : ''}
    ${r.issues.length ? `<h3>Where points went</h3><p class="exam-issues">${r.issues.map((i) => `${esc(i.label)} ${i.major + i.minor}${i.major ? ` <span class="muted">(${i.major} major)</span>` : ''}`).join(' · ')}</p>` : ''}
    <p class="muted small">Points per task are in the table below. Open a task to read its official grading.</p>
  </div>`
}

// the top bar: the running exam's timer, or the progress of its grading
function tickExam() {
  tutorSync() // closed while an exam runs
  const bar = $('#topbar')
  const g = exam.grading
  if (g) {
    bar.dataset.mode = 'grading'
    bar.innerHTML = `<span class="timer">${ic('grade')}Grading<span class="tl"> the exam</span>: ${Math.min(g.done + 1, g.total)} of ${g.total}</span>`
    return
  }
  const set = runningExam()
  if (!set) {
    if (bar.dataset.mode) {
      bar.innerHTML = ''
      delete bar.dataset.mode
    }
    clearInterval(exam.timer)
    exam.timer = null
    return
  }
  if (!exam.timer) exam.timer = setInterval(tickExam, 1000)
  const left = Sets.examEndsAt(set) - Date.now()
  if (left <= 0) {
    bar.dataset.mode = 'timeup'
    bar.innerHTML = '<span class="timer low">Time is up<span class="tl">: submitting the exam…</span></span>'
    if (!exam.submitting && Date.now() >= exam.retryAt) submitExam(set.id, { auto: true })
    return
  }
  if (bar.dataset.mode !== 'running:' + set.id) {
    bar.dataset.mode = 'running:' + set.id
    bar.innerHTML = `<span class="timer" role="timer">${ic('timer')}<span class="tt"></span><span class="tl"> left</span></span><a href="#set=${set.id}" class="exam-name" data-open-set="${set.id}">${esc(set.title)}</a><button type="button" class="btn" data-submit-exam="${set.id}">Submit<span class="tl">&nbsp;exam</span></button>`
  }
  const txt = fmtLeft(left) + ' left'
  const tm = bar.querySelector('.timer')
  tm.querySelector('.tt').textContent = fmtLeft(left)
  tm.classList.toggle('low', left < 10 * 60000)
  document.querySelectorAll('[data-exam-left]').forEach((el) => (el.textContent = txt))
  if (left < 10 * 60000 && exam.warned !== set.id) {
    exam.warned = set.id
    toast('10 minutes left in the exam.')
  }
}

async function startExam() {
  const set = state.sets.find((s) => s.id === state.setView)
  if (!set || !set.taskIds.length) return
  if (setSaveTimer) await saveSet()
  const s = state.sets.find((x) => x.id === set.id)
  const allowChecks = $('#exam-allow-checks')?.checked === true
  const partA = $('#exam-parta') ? Math.max(0, Math.min(s.taskIds.length, Math.round(Number($('#exam-parta').value)) || 0)) : 0
  if (!confirm(`Start the exam? The timer runs for ${fmtMinutes(Sets.examMinutes(s))}.`)) return
  try {
    const next = await store.updateSet(s.id, { exam: { startedAt: new Date().toISOString(), minutes: Sets.examMinutes(s), allowChecks, partA } })
    replaceSet(next)
    exam.warned = null
    renderList()
    tickExam()
    driveChanged()
    await openTask(next.taskIds[0])
  } catch (e) {
    toast('Could not start the exam: ' + e.message)
  }
}

async function cancelExam() {
  const set = state.sets.find((s) => s.id === state.setView)
  if (!set || !confirm('Cancel the exam? Nothing is graded and the timer stops. Your answers stay.')) return
  try {
    replaceSet(await store.updateSet(set.id, { exam: null }))
    renderSetView()
    renderList()
    tickExam()
    driveChanged()
  } catch (e) {
    toast('Could not cancel the exam: ' + e.message)
  }
}

async function submitExam(setId, { auto = false } = {}) {
  const set = state.sets.find((s) => s.id === setId)
  if (exam.submitting || !set || !examOn(set)) return
  if (!auto && !confirm('Submit the exam? Every task is graded now, and these gradings are the official scores.')) return
  exam.submitting = true
  try {
    await flushSave()
    const next = await store.updateSet(set.id, { exam: { ...set.exam, submittedAt: new Date().toISOString() } })
    replaceSet(next)
    if (auto) toast('Time is up: the exam was submitted.')
    await gradeExam(next)
  } catch (e) {
    exam.retryAt = Date.now() + 30000
    toast('Could not submit the exam: ' + e.message)
  } finally {
    exam.submitting = false
  }
}

// grades every task of a submitted exam that has no official grading yet (all of them, or the rest after an
// interruption); each grading is the task's official score
async function gradeExam(set) {
  const ids = [...set.taskIds]
  exam.grading = { setId: set.id, done: 0, total: ids.length, title: '', failed: [] }
  await openSetView(set.id)
  renderList()
  await pool(ids, GRADE_PARALLEL, async (id) => {
    try {
      const t = await store.get(id)
      exam.grading.title = nameOf(t)
      renderExamProgress()
      if (!t.officialGrade) await gradeStored(t, set)
    } catch (e) {
      exam.grading.failed.push({ id, error: e.message })
    }
    exam.grading.done++
    renderExamProgress()
  })
  const { failed } = exam.grading
  exam.grading = null
  exam.resultKey = null
  await loadTasks()
  tickExam()
  driveChanged()
  if (failed.length) toast(`${failed.length} ${failed.length === 1 ? 'task' : 'tasks'} could not be graded: ${failed[0].error}`)
}

// the grade request for a task as stored (the exam) or as in the editor (state)
function gradeRequest(src) {
  const parts = src.parts?.length ? src.parts : null
  const extra = { lang: state.lang === 'fi' ? 'fi' : 'en' }
  if (parts) extra.parts = parts.map((p) => ({ id: p.id, items: extractItems(p.answerHtml), promptItems: extractItems(p.promptHtml || p.promptHtmlFi) }))
  return { items: parts ? [] : extractItems(src.answerHtml), promptItems: extractItems(src.promptHtml || src.promptHtmlFi), extra }
}
// What the grader remembers: the last grading of this answer, so that it can say what got better and keeps to the same
// criteria, and for a second way the first one, to set beside it (public/ways.js cleanContext)
async function gradeContext(t) {
  const last = (t?.gradings || []).at(-1)
  const out = { previous: Ways.previousOf(last) }
  if (out.previous) Object.assign(out.previous, Ways.rowsBefore(last, (last.partSnapshots || [{ answerHtml: last.answerSnapshot }]).map((p) => extractItems(p.answerHtml))))
  if (t?.way && t.copyOf) {
    try {
      const [root, md] = await Promise.all([store.get(t.copyOf), loadMd()])
      const last = (root.gradings || []).at(-1)?.result
      const text = root.parts?.length ? root.parts.map((p) => `${p.label}) ${forTutor(md, p.answerHtml)}`).join('\n\n') : forTutor(md, root.answerHtml)
      out.firstWay = { name: last?.way?.name || '', points: last?.points, max: last?.max_points, text: text.slice(0, 8000) }
    } catch {} // the second way is graded on its own all the same
  }
  return out
}
// Grades the saved answer: the server (or this browser's notebook) refuses items that are not the stored answer's,
// so a save still on its way is waited for and the grading asked once more.
async function gradeSaved(id, req, t, run) {
  req.extra.context = await gradeContext(t)
  await withFigurePictures(req)
  if (run.stopped) return { stopped: true }
  run.sent = true
  req.extra.run = run.id
  try {
    return await store.grade(id, req.items, req.promptItems, req.extra)
  } catch (e) {
    if (e.code !== 'answer-not-saved') throw e
    await flushSave()
    if (run.stopped) return { stopped: true }
    return store.grade(id, req.items, req.promptItems, req.extra)
  }
}
async function gradeStored(t, set) {
  // the grader gets a step check: while checks are held the cloud and the browser notebook make it themselves
  if (!(Sets.checksLocked(t, set) && (isCloud() || store === browserStore))) {
    const lists = t.parts?.length ? t.parts.map((p) => [extractItems(p.answerHtml), p.id]) : [[extractItems(t.answerHtml)]]
    for (const [items, partId] of lists) if (items.some((i) => i.kind === 'math')) await store.check(t.id, items, partId, true)
  }
  const { items, promptItems, extra } = await withFigurePictures(gradeRequest(t))
  extra.context = await gradeContext(t)
  return store.grade(t.id, items, promptItems, extra)
}

// runs fn over items with at most n at a time (gradings run in parallel; each one is a normal single-task grading)
async function pool(items, n, fn) {
  const queue = [...items]
  const worker = async () => {
    while (queue.length) await fn(queue.shift())
  }
  await Promise.all(Array.from({ length: Math.min(n, queue.length) }, worker))
}
const GRADE_PARALLEL = 3

// ---------------------------------------------------------------- grading a whole set
// "Grade answered": every new or changed answer is graded, three at a time, exactly as the Grade button does it.
const setGrading = { run: null }
const answerIn = (html) => Boolean(String(html || '').replace(/<[^>]*>/g, '').trim()) || /<img/i.test(String(html || ''))
function answeredTask(t) {
  return t.parts?.length ? t.parts.some((p) => answerIn(p.answerHtml)) : answerIn(t.answerHtml)
}
function changedSinceGrading(t) {
  const last = (t.gradings || []).at(-1)
  if (!last) return true
  if (t.parts?.length) {
    const snaps = new Map((last.partSnapshots || []).map((x) => [x.id, x.answerHtml || '']))
    return t.parts.some((p) => (p.answerHtml || '') !== (snaps.get(p.id) ?? ''))
  }
  return (t.answerHtml || '') !== (last.answerSnapshot || '')
}
function renderSetGrading() {
  const r = setGrading.run
  const btn = $('#grade-set')
  if (!btn) return
  btn.disabled = Boolean(r)
  btn.textContent = r ? `Grading ${r.done}/${r.total}…` : 'Grade answered'
}
// a task row after a grading: the latest score, the first try (kept from the first grading), the official score (exams)
function gradedRow(row, entry, after) {
  row.lastScore = entry.result.points
  row.lastMajor = Learning.majorsOf(entry.result) || undefined
  row.gradedAt = entry.at
  row.gradings = (row.gradings || 0) + 1
  row.wayName = entry.result.way?.name || undefined
  row.officialPoints = after?.officialGrade?.points
  const ft = after?.firstTry
  if (ft && !row.first) row.first = { points: Number(ft.points), max: Number(ft.max) || Number(row.maxPoints) || 12, at: ft.at, ...(ft.withHelp ? { help: true } : {}), ...(Number(ft.major) > 0 ? { major: Number(ft.major) } : {}) }
}
async function gradeSet(setId) {
  const set = state.sets.find((s) => s.id === setId)
  if (!set || setGrading.run) return
  if (!state.config?.hasApiKey) return toast('Grading needs the Claude API key on the server.')
  if (set.mode === 'exam' || Sets.gradingWaits(set)) return toast('An exam set is graded when the exam is submitted.')
  await flushSave()
  const tasks = (await Promise.all((set.taskIds || []).map((id) => store.get(id).catch(() => null)))).filter(Boolean)
  const todo = tasks.filter((t) => answeredTask(t) && changedSinceGrading(t) && !gradingNow.has(t.id))
  if (!todo.length) return toast('Nothing new to grade: every answered task in this set is graded for its current answer.')
  const official = todo.filter((t) => Sets.effectiveMode(t, set) === 'scored' && !t.officialGrade)
  const msg =
    `Grade ${plural(todo.length, 'task', 'tasks')} with a new or changed answer, ${GRADE_PARALLEL} at a time?` +
    (official.length ? `\n\n${plural(official.length, 'exam task', 'exam tasks')}: this grading is the official score and can't be redone.` : '')
  if (!confirm(msg)) return
  const run = (setGrading.run = { setId, done: 0, total: todo.length, points: 0, max: 0, failed: [] })
  for (const t of todo) gradingNow.set(t.id, { title: nameOf(t) || 'Untitled task', at: Date.now() })
  renderSetGrading()
  renderList()
  if (openCopy(state.current?.id) && gradingNow.has(state.current.id)) updateCheckButtons()
  await pool(todo, GRADE_PARALLEL, async (t) => {
    try {
      const { after, ...entry } = await gradeStored(t, set)
      run.points += Number(after?.officialGrade?.points ?? entry.result.points) || 0
      run.max += Number(entry.result.max_points) || 0
      const row = rowOf(t.id)
      if (row) gradedRow(row, entry, after)
      const open = openCopy(t.id)
      if (open) {
        if (!(open.gradings || []).some((g) => (entry.id && g.id === entry.id) || g.at === entry.at)) open.gradings = [...(open.gradings || []), entry]
        takeGuidelines(open, after)
        renderGuidelinesLock(open, { keep: true })
        if (after) {
          open.officialGrade = after.officialGrade || undefined
          if (after.firstTry) open.firstTry = after.firstTry
          if (after.lastCheck) open.lastCheck = after.lastCheck
          renderSteps(open.lastCheck)
          renderScoreLine()
        }
        renderGrade(entry)
        renderHistory()
      }
    } catch (e) {
      run.failed.push({ id: t.id, title: nameOf(t), error: e.message })
    } finally {
      gradingNow.delete(t.id)
      run.done++
      renderSetGrading()
      renderList()
      if (state.setView === setId) renderSetView()
    }
  })
  setGrading.run = null
  renderSetGrading()
  updateCheckButtons()
  await loadTasks()
  if (state.setView === setId) renderSetView()
  driveChanged()
  const graded = run.total - run.failed.length
  toast(
    `Graded ${plural(graded, 'task', 'tasks')}: ${run.points}/${run.max}` +
      (run.failed.length ? ` · ${run.failed.length} failed (${run.failed[0].title}: ${run.failed[0].error})` : ''),
  )
}

function bindExam() {
  $('#set-exam').addEventListener('click', (e) => {
    const b = e.target.closest('button, a[data-open]')
    if (!b) return
    if (b.dataset.open) {
      e.preventDefault()
      return openTask(b.dataset.open)
    }
    const set = state.sets.find((s) => s.id === state.setView)
    if (b.id === 'exam-start') startExam()
    else if (b.id === 'exam-submit' && set) submitExam(set.id)
    else if (b.id === 'exam-cancel') cancelExam()
    else if (b.id === 'exam-grade-rest' && set && !exam.grading) gradeExam(set)
  })
  $('#topbar').addEventListener('click', (e) => {
    const sub = e.target.closest('[data-submit-exam]')
    if (sub) return submitExam(sub.dataset.submitExam)
    const open = e.target.closest('[data-open-set]')
    if (open) {
      e.preventDefault()
      openSetView(open.dataset.openSet)
    }
  })
}

let setSaveTimer = null
function scheduleSetSave() {
  $('#set-save-state').textContent = 'Editing…'
  clearTimeout(setSaveTimer)
  setSaveTimer = setTimeout(saveSet, 600)
}
async function saveSet() {
  clearTimeout(setSaveTimer)
  setSaveTimer = null
  const id = state.setView
  if (!id) return
  const purple = $('#set-purple').checked
  if (purple) $('#set-mode').value = 'practice'
  const cur = state.sets.find((s) => s.id === id)
  // a ready-made set: the university level switch is all there is to save
  const body = readyMade(cur) ? { tier: purple ? 'purple' : '' } : {
    title: $('#set-title').value.trim() || 'Untitled set',
    course: $('#set-course').value.trim(),
    subject: $('#set-subject').value,
    mode: $('#set-mode').value,
    timeLimitMin: $('#set-time').value,
    tier: purple ? 'purple' : '',
    description: $('#set-description').value,
  }
  const set = cur
  if (set) Object.assign(set, body, { timeLimitMin: Number(body.timeLimitMin) || set.timeLimitMin })
  renderList()
  await queueSave('set', id, body, { base: set?.updatedAt, title: body.title || set?.title })
  const mine = saves.pending.get(`set:${id}`)
  if (mine && state.setView === id) $('#set-save-state').textContent = saves.offline ? 'Offline: changes kept' : mine.gone ? 'Deleted elsewhere' : 'Not saved yet'
}

// the switch of a set marks every task in it
function assignSet(on) {
  const set = state.sets.find((s) => s.id === state.setView)
  for (const t of tasksOf(set)) {
    if (Boolean(t.assigned) === on) continue
    // text that still waits to be saved goes along
    queueSave('task', t.id, { ...saves.pending.get(`task:${t.id}`)?.body, assigned: on ? 'teacher' : null }, { base: t.updatedAt, title: t.title })
    t.assigned = on ? 'teacher' : undefined
  }
  renderSetView()
  renderList()
}

async function deleteSet() {
  const set = state.sets.find((s) => s.id === state.setView)
  if (!set || readyMade(set)) return
  // a personal copy goes with its tasks (they were made for it); any other set leaves its tasks behind
  if (set.copyOf) {
    const ids = tasksOf(set).map((t) => t.id)
    const yes = await askConfirm({
      title: 'Delete this personal copy?',
      text: `“${set.title || 'Untitled set'}” and its ${plural(ids.length, 'task', 'tasks')} move to the trash, with any answers written in them. The ready-made set it was copied from is not touched.`,
      no: 'No, keep it',
      yes: 'Yes, delete',
    })
    if (!yes) return
    try {
      for (const id of ids) await store.remove(id)
      await store.removeSet(set.id)
    } catch (e) {
      toast('Could not delete the copy: ' + e.message)
    }
    closeTask()
    await loadTasks()
    driveChanged()
    return toast(`Moved “${set.title || 'Untitled set'}” and its ${plural(ids.length, 'task', 'tasks')} to the trash.`)
  }
  await store.removeSet(set.id)
  closeTask()
  await loadTasks()
  driveChanged()
  toast(`Moved the set “${set.title || 'Untitled set'}” to the trash. Its tasks stay, outside any set.`, async () => {
    if (await restoreFromTrash('set', set.id, { quiet: true })) openSetView(set.id)
  })
}

// ---- a task inside a set: "Set · task 3 of 12", previous and next
// "Lobbies › Algebra I › Quadratic equations ›" for a set in a lobby
function lobbyCrumbs(set, { home = false } = {}) {
  const sep = '<span class="sep" aria-hidden="true">›</span>'
  return (home ? `<a href="#lobbies" data-lobby-link="">Lobbies</a>${sep}` : '') +
    `<a href="#lobby=${esc(set.lobby)}" data-lobby-link="${esc(set.lobby)}">${esc(lobbyTitle(set.lobby))}</a>${sep}` +
    `<a href="#lobby=${esc(set.lobby)}/${esc(set.topic)}" data-lobby-link="${esc(set.lobby)}/${esc(set.topic)}">${esc(topicTitle(set.lobby, set.topic))}</a>${sep}`
}
function renderSetNav() {
  const t = state.current
  const set = t ? setOf(rowOf(t.id) || t) : null
  const nav = $('#set-nav')
  const walk = academy.at(t && rowOf(t.id))
  $('#next-task').textContent = !walk || walk.next ? 'Next ›' : academy.finished(rowOf(t.id)) ? 'Next set ›' : 'Back to the road ›'
  nav.classList.toggle('hidden', !set && !walk)
  if (walk) return renderWalkNav(nav, walk)
  if (!set) return
  const ids = tasksOf(set).map((x) => x.id)
  const i = ids.indexOf(standsAt(t))
  nav.classList.toggle('purple', set.tier === 'purple')
  // a lobby set: the nav is the level's band (grey, green, pink; mechanical white), with the set's tasks as pips
  nav.className = `set-nav${set.tier === 'purple' ? ' purple' : ''}${Lobbies.setKey(set) ? ` lvband lv-${set.level}` : ''}`
  // a lobby set: Algebra I › Quadratic equations › II · task 3 of 6, each part a link
  const lob = Lobbies.setKey(set)
  $('#set-nav-crumbs').innerHTML = lob ? lobbyCrumbs(set) : ''
  $('#set-nav-title').innerHTML = lob ? `${lvCap(set.level)}<span class="lvn-name">${esc(Lobbies.levelName(set.level))}</span>${set.setNo > 1 ? ` · set ${set.setNo}` : ''}` : esc(set.title)
  $('#set-nav-title').title = lob ? set.title : ''
  const rowsN = tasksOf(set)
  const pips = lob && rowsN.length <= 16 ? `<span class="pips" aria-hidden="true">${rowsN.map((x, k) => `<i class="${Learning.isDone(x) ? 'd' : ''}${k === i ? ' c' : ''}${set.level === 'pink' && k === rowsN.length - 1 ? ' e' : ''}"></i>`).join('')}</span>` : ''
  $('#set-nav-pos').innerHTML = `${pips}<span>${lob ? '' : '· '}task ${i + 1} of ${ids.length}</span>`
  // in a lobby Previous / Next go on into the neighbouring set; the button says which one
  for (const [sel, delta, name, keys] of [['#prev-task', -1, 'Previous', 'K or Ctrl+←'], ['#next-task', 1, 'Next', 'J or Ctrl+→']]) {
    const to = stepTarget(t, delta)
    $(sel).disabled = !to
    $(sel).title = to && to.set.id !== set.id ? `${name} set: ${Lobbies.setName(topicTitle(to.set.lobby, to.set.topic), to.set.level, to.set.setNo)} (${keys})` : `${name} task (${keys})`
  }
}
// on the road of Academy: the stone's own tasks, and after the last one the road again
function renderWalkNav(nav, w) {
  nav.className = `set-nav lvband ac-nav k-${w.kind}`
  const sep = '<span class="sep" aria-hidden="true">›</span>'
  $('#set-nav-crumbs').innerHTML = `<a href="#academy">Academy</a>${sep}${w.topic ? `<span translate="no">${esc(w.code)}</span>${sep}` : ''}`
  $('#set-nav-title').innerHTML = `<span>${w.topic ? lobbyTex(w.title) : `<span translate="no">${esc(w.title)}</span>`}</span><span class="lvn-name">${w.name}</span>`
  $('#set-nav-title').title = ''
  const rows = w.tasks.map((x) => state.tasks.find((r) => (r.packRef || r.id) === x.key))
  $('#set-nav-pos').innerHTML = `<span class="pips" aria-hidden="true">${rows.map((r, k) => `<i class="${r && Learning.isDone(r) ? 'd' : ''}${k === w.i ? ' c' : ''}"></i>`).join('')}</span><span>task ${w.i + 1} of ${w.tasks.length}</span>`
  $('#prev-task').disabled = !w.prev
  $('#prev-task').title = 'Previous task (K or Ctrl+←)'
  $('#next-task').disabled = false
  $('#next-task').title = w.next ? 'Next task (J or Ctrl+→)' : academy.finished(rowOf(state.current.id)) ? 'On to the next set (J or Ctrl+→)' : 'Back to the road (J or Ctrl+→)'
}
// One step from a task: the neighbour in its set, then the next or previous set of the lobby that has tasks. It never
// leaves the lobby and never enters or leaves an exam.
function stepTarget(t, delta) {
  const set = t ? setOf(rowOf(t.id) || t) : null
  if (!set) return null
  const ids = tasksOf(set).map((x) => x.id)
  const i = ids.indexOf(standsAt(t))
  if (i < 0) return null
  if (ids[i + delta]) return { id: ids[i + delta], set }
  if (!Lobbies.setKey(set) || set.mode === 'exam') return null
  const topics = (knownLobbies().find((l) => l.id === set.lobby)?.topics || []).map((tp) => tp.id)
  const order = Lobbies.lobbySetOrder(state.sets, set.lobby, topics).filter((s) => s.id === set.id || (s.mode !== 'exam' && tasksOf(s).length))
  const at = order.findIndex((s) => s.id === set.id)
  const other = at < 0 ? null : order[at + delta]
  if (!other) return null
  const ts = tasksOf(other)
  return { id: ts[delta > 0 ? 0 : ts.length - 1].id, set: other }
}
// The marking guidelines hold the answer, so they open from the same share of the points as the full grading. A task
// without guidelines is not locked, so that they can be written.
const guidelinesLocked = (t) => !state.edit && Boolean((t?.guidelines || '').trim()) && (Boolean(sealedRef(t.guidelines)) || !Ways.guideOpen(t, state.config?.lock))
// a grading that opened a ready-made task's guidelines brings their text (public/sealed.js)
function takeGuidelines(t, after) {
  if (!after?.guidelines || !sealedRef(t.guidelines)) return
  t.guidelines = after.guidelines
  if (state.current === t) $('#guidelines').value = after.guidelines
}
const guideAt = () => Ways.lockAt(state.config?.lock)
// guidelines with text, read before the first try (in edit mode): that first try is "with help" (public/learning.js)
function markGuidelinesSeen() {
  const t = state.current
  if (!t || !($('#guidelines').value || '').trim() || Learning.firstTryOf(t) || t.help?.guidelines) return
  t.help = { ...(t.help || {}), guidelines: new Date().toISOString() }
  // through the save queue, so the saves that follow see the new version
  state.helpNext = t.id
  scheduleSave()
}
function renderGuidelinesLock(t, { keep } = {}) {
  const box = $('#guidelines-block')
  // keep: a grading came in while the task is open; it can unlock the line, and leaves an open one open
  const locked = keep ? box.classList.contains('locked') && guidelinesLocked(t) : guidelinesLocked(t)
  box.classList.toggle('locked', locked)
  if (locked || !keep) box.open = false
  const empty = !$('#guidelines').value.trim()
  // nothing to show and nothing to write: the line is for edit mode only
  box.classList.toggle('hidden', empty && !state.edit)
  const sum = box.querySelector('summary')
  sum.setAttribute('aria-disabled', String(locked))
  sum.title = locked ? `Locked until a grading reaches ${guideAt()}% of the points: they show the answer` : ''
  Arrange.refresh()
  drawGuidelines()
  // the owner's are ready before they are opened
  if (!locked && !state.edit && state.config?.canTranslate) askGuide()
}
// The guidelines in the language of the page, for reading: made once and kept on the server (server/guide.mjs). What the
// graders and edit mode have stays as it was written. 'fi:' + the text -> { texts }, { asked } or { error }
const guidesSaid = new Map()
function guideWanted() {
  const text = $('#guidelines').value
  const from = guideLang(text)
  const to = state.lang === 'fi' ? 'fi' : 'en' // the browser translates the English on into the other languages
  return from && from !== to ? { text, to, key: `${to}:${text}` } : null
}
async function askGuide() {
  const t = state.current
  const want = guideWanted()
  if (!t || !want || state.sample || !state.config?.canTranslateGuides || guidesSaid.has(want.key)) return
  if (unsavedTask(t.id)) return void setTimeout(() => state.current === t && drawGuidelines(), 1500) // the server reads the saved text
  guidesSaid.set(want.key, { asked: true })
  try {
    guidesSaid.set(want.key, { texts: (await store.guide(t, want.to)).texts || {} })
  } catch (e) {
    guidesSaid.set(want.key, { error: e.message })
  }
  if (state.current === t) drawGuidelines()
}
// drawn when the line is open: the formulas of a closed one are not fetched
function drawGuidelines() {
  const box = $('#guidelines-block')
  const shown = box.open && !state.edit
  const want = shown ? guideWanted() : null
  if (want) askGuide()
  const said = want ? guidesSaid.get(want.key) : null
  $('#guidelines-view').innerHTML = shown ? guideHtml($('#guidelines').value, richText, said?.texts, want?.to) : ''
  $('#guidelines-hint').textContent =
    box.classList.contains('locked') ? `Opens at ${guideAt()}% of the points`
    : state.edit ? 'Hidden until you open it (it usually shows the answer). Optional: the grading follows them'
    : said?.asked ? (want.to === 'fi' ? 'Making the Finnish version…' : 'Making the English version…')
    : said?.error ? 'Translation failed: ' + said.error
    : ''
}

// ---------------------------------------------------------------- solving and edit mode
// A task opens for solving: only the answers can be written. Edit mode (the pencil) is confirmed first, as it shows the
// marking guidelines. New and empty tasks open in it.
const EDIT_FIELDS = ['#subject', '#source', '#task-set', '#skills', '#task-tools', '#task-assigned', '#task-training']
// for those who use Desq as an editor more than as a task library: every task opens in edit mode (no switch for
// it in the settings yet; the browser tests of the editing features set it)
const alwaysEdit = () => {
  try {
    return localStorage.getItem('desq-edit') === '1'
  } catch {
    return false
  }
}
// A title field's text is what gets saved, so it holds the title as written. While it is read-only, the title in the
// page's language shows in its place.
function showTitles() {
  for (const sel of ['#title', '#set-title']) {
    const field = $(sel)
    let shown = field.nextElementSibling
    if (!shown?.classList.contains('title-shown')) {
      shown = document.createElement('span')
      shown.className = 'title-input title-shown hidden'
      shown.setAttribute('translate', 'no')
      field.after(shown)
    }
    const own = sel === '#title' && state.current && field.value === state.current.title ? nameOf(state.current) : field.value
    const text = field.readOnly ? I18n.t(own) : field.value
    shown.textContent = text
    shown.classList.toggle('hidden', text === field.value)
    field.classList.toggle('hidden', text !== field.value)
  }
}
function setEditMode(on) {
  if (state.edit && !on) scheduleTitles() // a new or renamed task: its title in the other language
  state.edit = Boolean(on)
  $('#editor-view').classList.toggle('editing', state.edit)
  $('#title').readOnly = !state.edit
  showTitles()
  for (const sel of EDIT_FIELDS) $(sel).disabled = !state.edit
  $('#edit-task').hidden = state.edit
  if (!state.current) return
  renderGuidelinesLock(state.current)
  renderParts()
  renderStatementViews()
  renderTaskHead()
  showAnswerKeys()
}
// nothing to spoil in a task without a statement, parts or guidelines
const nothingToSpoil = (t) => !Search.htmlText(state.promptHtml || state.promptHtmlFi || '').trim() && !state.parts?.length && !(t.guidelines || '').trim()
function askEditMode() {
  if (!state.current || state.edit) return
  if (reviewBlind(state.current)) return toast('Grade this Review task first: then it shows what it is, and edit mode opens.')
  if (nothingToSpoil(state.current)) return setEditMode(true)
  $('#edit-dialog').classList.remove('hidden')
  $('#edit-no').focus()
}
function closeEditDialog(yes) {
  $('#edit-dialog').classList.add('hidden')
  if (yes) setEditMode(true)
  else $('#edit-task').focus()
}
// the statement as it reads while solving: the open language, or the other one when that is all there is
const statementHtml = (en, fi) => (state.lang === 'fi' ? fi || en : en || fi) || ''
function renderStatementViews() {
  const html = statementHtml(state.promptHtml, state.promptHtmlFi)
  const has = Boolean(Search.htmlText(html).trim()) || /<img/i.test(html)
  $('#prompt-view').innerHTML = has ? stmtHtml(html) : ''
  // an introduction with nothing in it takes no room while solving
  $('#prompt-block').classList.toggle('hidden', !has && !state.edit && Boolean(state.parts?.length))
  $('#prompt-copy').hidden = !has
  for (const p of state.parts || []) {
    const view = document.getElementById(`part-${p.id}-view`)
    if (view) view.innerHTML = stmtHtml(statementHtml(p.promptHtml, p.promptHtmlFi))
  }
  followPictures()
}
// the pictures of the statement stay in view while its answer is written (picpin.js); in edit mode the statement is an editor
function followPictures() {
  const parts = state.parts || []
  PicPin.follow(state.current?.id, !state.current || state.edit || Assembly.isDoc(state.current) ? [] : [
    { name: parts.length ? 'Introduction' : 'Task', view: $('#prompt-view'), box: $('#prompt-block') },
    ...parts.map((p) => ({ name: `Part ${p.label})`, view: $(`#part-${p.id}-view`), box: $(`[data-part="${p.id}"]`) })),
  ])
}
// the Copy button of a table in a statement, wherever the statement is shown
document.addEventListener('click', async (e) => {
  const table = e.target.closest?.('[data-copy-table]')?.closest('.dq-data')?.querySelector('table')
  if (!table) return
  try {
    await navigator.clipboard.writeText(Statement.tableText(table))
    toast('Table copied. Paste it into a spreadsheet.')
  } catch {
    toast('Copying is not allowed here. Select the text and copy it.')
  }
})
// Show all of a long table, or its first values again, with the button left where the finger is
document.addEventListener('click', (e) => {
  const btn = e.target.closest?.('[data-all-table]')
  const fig = btn?.closest('.dq-data')
  if (!fig) return
  const at = btn.getBoundingClientRect().top
  const folded = fig.classList.toggle('folded')
  btn.setAttribute('aria-expanded', String(!folded))
  btn.querySelector('span').textContent = folded ? 'Show all' : 'Show less'
  if (!folded) return
  let box = fig.parentElement
  while (box && !(box.scrollHeight > box.clientHeight && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement
  ;(box || document.scrollingElement).scrollTop += btn.getBoundingClientRect().top - at
})
// a table of the task into the calculator's spreadsheet: the window that already has it, or a new one
document.addEventListener('click', (e) => {
  const table = e.target.closest?.('[data-sheet-table]')?.closest('.dq-data')?.querySelector('table')
  if (!table || !state.current || !mayCalc()) return
  const sheet = Sheet.fromTable(table)
  if (!sheet) return toast('This table has nothing in it to calculate with.')
  CalcUi.close({ focus: true })
  if (tabsLayout()) setPhoneTab('answer')
  const hosts = answerHosts()
  const has = hosts.flatMap(calcIn).find((img) => {
    const was = Calc.sheetOfSrc(img.getAttribute('src'))
    return was && sheet.c.every((col, c) => String(col) === String(was.c[c]))
  })
  if (has) return openCalc(has, { tab: 'sheet' })
  // into the answer of the part the table stands in, else the one that is being written
  const own = table.closest('.block.part')?.querySelector('.part-answer')
  const el = editorIn(own || (hosts.includes(lastEditorHost) ? lastEditorHost : answerInView()))
  if (!el) return
  if (!el.contains(document.activeElement)) focusEditorEnd(el)
  insertCalc({ tab: 'sheet', take: sheet })
})
async function copyStatement() {
  const html = statementHtml(state.promptHtml, state.promptHtmlFi)
  const text = Search.htmlText(html).trim().replace(/\$ ([.,;:!?)])/g, '$$$1')
  try {
    if (window.ClipboardItem && navigator.clipboard?.write) await navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([text], { type: 'text/plain' }), 'text/html': new Blob([stmtHtml(html, { tools: false })], { type: 'text/html' }) })])
    else await navigator.clipboard.writeText(text)
    toast('Statement copied')
  } catch {
    toast('Copying is not allowed here. Select the text and copy it.')
  }
}
// the task's head: the area strip and glyph, the points, and chips for what the full fields (under Details) say
function renderTaskHead() {
  const t = state.current
  if (!t) return
  if (t.deck) {
    $('#task-head').className = 'task-head a-none doc-head'
    $('#task-tile').innerHTML = SlidesUi.ICON
    $('#task-tile').className = 'tile l a-none'
    $('#task-crumb').textContent = 'Slides'
    $('#task-chips').innerHTML = ''
    return
  }
  if (Assembly.isDoc(t)) {
    $('#task-head').className = 'task-head a-none doc-head'
    $('#task-tile').textContent = '¶'
    $('#task-tile').className = 'tile l a-none'
    balance($('#task-head'))
    $('#task-crumb').textContent = 'Document'
    const st = Assembly.stats(state.answerHtml)
    const chips = [`<span class="chip-s">${esc(Assembly.summaryLine(st))}</span>`]
    if (st.parts) chips.push(`<span class="chip-s">${plural(st.parts, 'placed part', 'placed parts')}</span>`)
    $('#task-chips').innerHTML = chips.join('')
    return
  }
  const set = setOf(rowOf(t.id) || t)
  const area = areaOf(set?.lobby) + (set?.tier === 'purple' ? ' uni' : '')
  const head = $('#task-head')
  head.className = `task-head a-${area}`
  $('#task-tile').innerHTML = set?.lobby ? glyphHtml(set.lobby) : spaceOf($('#subject').value) === 'physics' ? 'ħ' : AREA_GLYPH.none
  $('#task-tile').className = `tile l a-${area}`
  balance(head)
  const mode = Sets.effectiveMode(t, set)
  const max = Number($('#max-points').value) || t.maxPoints || 12
  $('#task-points').textContent = mode === 'scored' ? `Exam · ${max} p` : `${max} p`
  $('#task-crumb').innerHTML = set ? '' : esc(state.member ? 'My notebook · not in a set' : 'In this browser')
  const chips = []
  const subject = $('#subject').value
  if (subject && subject !== SPACES[state.space].defaultSubject) chips.push(`<span class="chip-s">${esc(subject)}</span>`)
  if (set && !set.lobby) chips.push(`<a class="chip-s" href="#set=${esc(set.id)}">${ic('list')}${esc(set.title || 'Untitled set')}</a>`)
  // the edge task: the last task of a level III set, the edge of the topic
  if (Lobbies.setKey(set) && set.level === 'pink') {
    const ids = set.taskIds || []
    if (ids.length > 1 && edgeOf(ids.map(rowOf))?.id === t.id) chips.push('<span class="chip-s edge-chip" title="The last and hardest task of the level III set: past it, you have reached the edge of this topic">Edge task</span>')
  }
  if (set?.mode === 'exam') chips.push(`<span class="chip-s">${ic('timer')}Exam</span>`)
  const src = $('#source').value.trim()
  // a task from a book, a YO exam or the web always shows where it is from (public/origins.js)
  if (t.originKind) chips.push(`<span class="chip-s chip-origin" title="${esc(Origins.ORIGIN_ABOUT[t.originKind] || 'Source')}">${esc(Origins.originLine({ originKind: t.originKind, source: src || t.source }, natl()))}</span>`)
  else if (src && !(set?.lobby && src.startsWith(lobbyTitle(set.lobby)))) chips.push(`<span class="chip-s" title="Source">${esc(src)}</span>`)
  if (t.assigned) chips.push(`<span class="chip-s" title="Assigned by your teacher">${ASSIGNED_IC}Assigned</span>`)
  if (isTraining(t)) chips.push(`<span class="chip-s" title="Matriculation training">${TRAINING_IC}YO prep</span>`)
  if (Learning.isMechanical(t, set)) chips.push('<span class="chip-s" title="Mechanical drill: graded on the result and no wrong step; kept out of first-try averages, skills and Review">Mechanical drill</span>')
  if (t.officialGrade && set?.mode === 'exam') chips.push(`<span class="chip-s">${ic('lock')}Official ${t.officialGrade.points}/${t.officialGrade.max_points}</span>`)
  else if (Learning.firstTryOf(t) && !hideScores(set)) {
    const row = rowOf(t.id)
    if (row) chips.push(`<span class="chip-s${Learning.isDone(row) ? ' chip-done-task' : ''}" title="Your first grading stays as it was. Done: no major issue and at least ${Learning.barPoints(row.maxPoints)}/${row.maxPoints || 12}, or moved on">${esc(Learning.tryText(row))}</span>`)
  }
  if (t.copyOf && !t.way) chips.push(`<a class="chip-s" href="#${esc(t.copyOf)}">${ic('copy')}A practice copy</a>`)
  if (state.parts?.length) chips.push(`<span class="chip-s">${plural(state.parts.length, 'part', 'parts')}</span>`)
  if (state.edit) chips.unshift('<span class="chip-s chip-edit">Editing</span><button type="button" class="chip-s chip-done" id="edit-done" title="Leave edit mode">Done</button>')
  const link = $('#origin-link')
  if (!link.classList.contains('hidden')) chips.push(`<a class="chip-s" href="${esc(link.href)}" target="_blank" rel="noopener"><img class="gdrive-logo" src="google-drive-logo.png" alt="" width="12" height="12" />In Drive</a>`)
  $('#task-chips').innerHTML = chips.join('')
}

// ---------------------------------------------------------------- inline step badges
// Drawn over the editor, level with each checked formula, never into it; they go once the answer changes.
const badgeUi = { check: null, frame: 0 }
const BADGE = { ok: ['ok', 'ok', 'OK'], warn: ['warn', 'warn', 'Check'], error: ['error', 'warn', 'Error'], unknown: ['unknown', 'info', 'Unverified'] }
const BADGE_H = 26 // a mark with its rim and a little room
// what Check steps said about a line; in maths without the solutions, which are the answer of the task
const stepSays = (r) => {
  const said = CalcRule.namesSolutions(state.current) ? String(r.message || '') : withoutSolutions(r.message)
  return I18n.uiLang() === 'fi' ? inFinnish(said) : said
}
const normLatex = (s) => String(s || '').replace(/\s+/g, '')
function renderStepBadges(check) {
  badgeUi.check = check?.results?.length && !state.parts?.length ? check : null
  placeStepBadges()
  // the editor and its formula images settle a moment after the task opens
  for (const ms of [120, 600]) setTimeout(placeStepBadges, ms)
}
function clearStepBadges() {
  badgeUi.check = null
  const host = $('#step-badges')
  if (host) host.innerHTML = ''
}
function placeStepBadges() {
  const host = $('#step-badges')
  if (!badgeUi.check || !state.current) return void (host.innerHTML = '')
  const box = $('#answer-block').getBoundingClientRect()
  const imgs = [...$('#answer-host').querySelectorAll('img')].filter((img) => /math\.svg\?latex=/.test(img.getAttribute('src') || ''))
  let k = 0
  const found = []
  for (const r of badgeUi.check.results) {
    let j = k
    while (j < imgs.length && normLatex(imgs[j].getAttribute('alt')) !== normLatex(r.latex)) j++
    if (j >= imgs.length) continue
    k = j + 1
    const rect = imgs[j].getBoundingClientRect()
    if (BADGE[r.status] && rect.height) found.push({ top: rect.top - box.top + rect.height / 2, status: r.status, says: stepSays(r).replace(/\$/g, '') })
  }
  const out = sharedMarks(found, BADGE_H).map(({ top, status, says }) => {
    const [cls, icon, word] = BADGE[status]
    return `<span class="pill step-badge ${cls}" style="top:${Math.round(top)}px" title="${esc(says)}">${ic(icon)}${word}</span>`
  })
  host.innerHTML = out.join('')
}
const badgeSize = typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
  cancelAnimationFrame(badgeUi.frame)
  badgeUi.frame = requestAnimationFrame(placeStepBadges)
}) : null

// ---------------------------------------------------------------- the ribbon: its tools in the real editor (which are shown: ribbon.js)
// The buttons act on the editor that had the focus last (the answer by default); they keep the caret where it was.
let lastEditorHost = null
document.addEventListener('focusin', (e) => {
  const h = e.target.closest?.('.editor-host')
  if (h && !h.closest('.tutor')) lastEditorHost = h // not the box one writes to the tutor in
})
// A task in parts has its answers in them and #answer-host is not shown, and nothing can be written into a box that is not.
const onPage = (el) => Boolean(el?.isConnected && el.getClientRects().length)
const ribbonHost = () => (onPage(lastEditorHost) ? lastEditorHost : answerInView())
const ribbonEditor = () => editorIn(ribbonHost())
// Right after a task opens its editor is still being drawn: a tool pressed then waits for it
async function onceReady(go) {
  const id = state.current?.id
  const there = await editorSoon(ribbonHost())
  if (there && state.current?.id === id && ribbonEditor()) return go()
}
// The answer one is at when none was written in yet: the one that fills most of the window, else the first. Of several
// low ones that are seen whole it is the first at the top of the page, the last at its end and the middle one between.
function answerInView() {
  const hosts = answerHosts()
  if (hosts.length < 2) return hosts[0]
  const at = hosts.map((h) => h.getBoundingClientRect())
  const seen = at.map((r) => Math.min(r.bottom, innerHeight) - Math.max(r.top, 0))
  const most = Math.max(...seen)
  if (most <= 0) return hosts[0]
  const page = scroller()
  const line = innerHeight * Math.min(1, page.scrollTop / Math.max(1, page.scrollHeight - page.clientHeight))
  const off = at.map((r, k) => (seen[k] > most - 4 ? Math.abs((r.top + r.bottom) / 2 - line) : Infinity))
  return hosts[off.indexOf(Math.min(...off))]
}
// Only the answer itself, never "whatever can be written in": the LaTeX beside it is there before the editor, and what
// was placed there came out as its words, the drawing lost.
const editorIn = (host) => host?.querySelector('.rich-text-editor[contenteditable], .rich-text-editor [contenteditable]')
async function editorSoon(host) {
  for (let k = 0; k < 200 && host?.isConnected && !editorIn(host); k++) await new Promise((r) => setTimeout(r, 25))
  return editorIn(host)
}
// the caret is in an editor (or a formula in it) now
const caretInEditor = () => Boolean(document.activeElement?.closest?.('.editor-host'))
function focusEditorEnd(el) {
  el.focus()
  const sel = getSelection()
  const range = document.createRange()
  range.selectNodeContents(el)
  range.collapse(false)
  sel.removeAllRanges()
  sel.addRange(range)
}
function ribbonAction(what) {
  if (!state.current) return
  if (tabsLayout()) setPhoneTab('answer')
  const el = ribbonEditor()
  if (!el) return onceReady(() => ribbonAction(what))
  const inFormula = Boolean(document.activeElement?.closest?.('.math-editor, .math-editor-equation-field'))
  if (!caretInEditor()) focusEditorEnd(el)
  const key = (k, opts = {}) => (document.activeElement || el).dispatchEvent(new KeyboardEvent('keydown', { key: k, code: k.length === 1 ? 'Key' + k.toUpperCase() : k, bubbles: true, cancelable: true, ...opts }))
  if (what === 'formula') {
    if (!inFormula) key('e', { ctrlKey: true, keyCode: 69, which: 69 })
  } else if (what === 'text') {
    if (inFormula) key('Escape', { keyCode: 27, which: 27 })
  } else if (what === 'heading') {
    // a heading of an Assembly document (display.js toggleKind): a formula is closed first
    if (inFormula) key('Escape', { keyCode: 27, which: 27 })
    setTimeout(() => AssemblyUi.toggleHeading(el), inFormula ? 30 : 0)
  } else if (what === 'table') {
    insertTable('empty')
  } else if (what === 'figure') {
    insertFigure()
  } else if (what === 'picture') {
    pickPictures()
  } else if (what === 'graph') {
    insertFigure(null, GraphUi)
  } else if (what === 'space') {
    insertFigure(null, Space)
  } else if (what === 'calc') {
    // open already, or only one of the two: nothing to choose
    if (calcRule() !== 'on' || CalcUi.isOpen()) insertCalc()
    else Ribbon.askCalculator(PlainCalc.isOpen)
  } else if (what === 'calc-in') {
    Ribbon.closeCalculator()
    insertCalc()
  } else if (what === 'calc-float') {
    Ribbon.closeCalculator()
    PlainCalc.isOpen() ? PlainCalc.close() : floatCalc()
  } else if (what === 'sheet') {
    insertCalc({ tab: 'sheet' })
  } else if (what === 'center') {
    // the editor's own Tab (display.js); a formula is closed first, the line it is on is the one centered
    if (inFormula) key('Escape', { keyCode: 27, which: 27 })
    setTimeout(() => (document.activeElement || el).dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', code: 'Tab', keyCode: 9, which: 9, bubbles: true, cancelable: true })), inFormula ? 30 : 0)
  } else {
    const sym = what === 'implies' ? ' ⇒ ' : ' ⇔ '
    if (inFormula) key('Escape', { keyCode: 27, which: 27 })
    setTimeout(() => document.execCommand('insertText', false, sym), inFormula ? 30 : 0)
  }
}

// ---------------------------------------------------------------- Copy link and Save as image
async function copyTaskLink() {
  const t = state.current
  if (!t) return
  let url = location.href
  let note = state.member ? 'Link copied: it opens this task in your notebook.' : 'Link copied: it opens this page in this browser only.'
  // a lobby task: the public lobby page has it for anyone
  if (!state.member && t.packRef) {
    url = new URL(`lobby/${t.packRef.split('/')[0]}#${t.packRef.replace(/\//g, '--')}`, new URL('.', location.href)).href
    note = 'Link copied: the public lobby page with this task, for anyone.'
  }
  try {
    await navigator.clipboard.writeText(url)
    toast(note)
  } catch {
    toast('Could not copy the link: ' + url)
  }
}
const asDataUrl = (blob) => new Promise((resolve, reject) => {
  const r = new FileReader()
  r.onload = () => resolve(r.result)
  r.onerror = () => reject(r.error)
  r.readAsDataURL(blob)
})
// the statement and the answer as a PNG (light, on white): the page is drawn as SVG on a canvas, with its formulas
// and pictures inlined so the canvas can be saved
async function saveAsImage() {
  const t = state.current
  if (!t) return
  const btn = $('#save-image')
  btn.disabled = true
  try {
    await flushSave()
    const title = $('#title').value.trim() || 'Untitled task'
    const stmt = (state.lang === 'fi' ? state.promptHtmlFi || state.promptHtml : state.promptHtml || state.promptHtmlFi) || ''
    const parts = state.parts?.length
      ? state.parts.map((p) => `<h3>${esc(p.label)})</h3><div>${stmtHtml(state.lang === 'fi' ? p.promptHtmlFi || p.promptHtml : p.promptHtml, { tools: false })}</div><div class="ans">${safeHtml(p.answerHtml || '')}</div>`).join('')
      : ''
    const W = 820
    const doc = document.createElement('div')
    doc.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml')
    doc.innerHTML = `<style>
      .d{box-sizing:border-box;width:${W}px;padding:32px 36px 28px;background:#fff;color:#1d2126;font:16px/1.6 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif}
      .d h1{font-size:22px;line-height:1.25;margin:0 0 16px;font-weight:650}.d h3{font-size:14px;margin:16px 0 4px}
      .d .l{font-size:11.5px;font-weight:650;letter-spacing:.06em;text-transform:uppercase;color:#5f656c;margin:18px 0 6px}
      .d .ans{border-left:3px solid #0b5f9e;padding:2px 0 2px 14px}.d .dq-display{text-align:center;margin:14px 0}.d .dq-side{float:right;clear:right;max-width:50%;margin:6px 0 10px 24px}.d .dq-side.dq-display{float:left;clear:left;margin:6px 24px 10px 0}.d .ans{display:flow-root}.d img{vertical-align:middle;max-width:100%}
      .d figure{margin:12px 0}.d figcaption{font-size:14px;font-weight:650}.d table{border-collapse:collapse;font-size:14px;line-height:1.35;font-variant-numeric:tabular-nums}.d :is(td,th){padding:3px 10px;text-align:left}.d :is(td,th).n{text-align:right}.d :is(td,th).g{padding-left:28px}.d tbody tr:nth-child(odd)>*{background:#f3f4f5}.d [data-room]::after{content:attr(data-room);visibility:hidden}.d .dq-open svg{display:none}.d .dq-open small{margin-left:8px}.d .dq-data.sideways :is(td,th){padding:3px 6px}
      .d .f{margin-top:22px;padding-top:10px;border-top:1px solid #e3e3de;font-size:12px;color:#5f656c}
    </style><div class="d"><h1>${esc(title)}</h1><div class="l">Task</div><div>${stmtHtml(stmt, { tools: false })}</div>${parts || `<div class="l">Answer</div><div class="ans">${safeHtml(state.answerHtml || '') || '<span style="color:#5f656c">No answer yet.</span>'}</div>`}<div class="f">Written in Desq · desqlab.com</div></div>`
    for (const img of doc.querySelectorAll('img')) {
      try {
        img.setAttribute('src', await asDataUrl(await (await fetch(img.src)).blob()))
      } catch {
        img.remove()
      }
    }
    // measure it on the page, off screen
    const probe = doc.cloneNode(true)
    Object.assign(probe.style, { position: 'fixed', left: '-10000px', top: '0' })
    document.body.appendChild(probe)
    await Promise.all([...probe.querySelectorAll('img')].map((i) => i.complete ? null : new Promise((r) => { i.onload = i.onerror = r })))
    const H = Math.ceil(probe.querySelector('.d').getBoundingClientRect().height)
    probe.remove()
    const xml = new XMLSerializer().serializeToString(doc)
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><foreignObject width="100%" height="100%">${xml}</foreignObject></svg>`
    const img = new Image()
    await new Promise((resolve, reject) => {
      img.onload = resolve
      img.onerror = () => reject(new Error('the page could not be drawn'))
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
    })
    const scale = 2
    const canvas = document.createElement('canvas')
    canvas.width = W * scale
    canvas.height = H * scale
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.scale(scale, scale)
    ctx.drawImage(img, 0, 0)
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (!blob) throw new Error('the browser did not make the image')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${title.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 60) || 'desq-task'}.png`
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 4000)
    toast('Saved as an image.')
  } catch (e) {
    toast('Could not save the image: ' + e.message)
  } finally {
    btn.disabled = false
  }
}
async function stepTask(delta) {
  const t = state.current
  const walk = academy.at(t && rowOf(t.id))
  if (walk) {
    const to = delta > 0 ? walk.next : walk.prev
    if (to) await openAcademyTask(to.key, to.lobby)
    else if (delta > 0) await afterStone()
    return
  }
  const next = stepTarget(t, delta)?.id
  if (!next) return
  const btn = document.activeElement
  await openTask(next)
  // at the end of the set (in a lobby: of the lobby) the pressed button turns off: the focus moves to the other one, not to the page
  if (btn?.disabled && (btn.id === 'next-task' || btn.id === 'prev-task')) $(btn.id === 'next-task' ? '#prev-task' : '#next-task').focus()
}
// The menu holds every set only while Details is open, where it can be seen (the toggle in bind() fills it): a closed
// one has the task's own set alone, so opening a task does not write the names of several hundred sets into the page.
function renderTaskSetSelect() {
  const sel = $('#task-set')
  const row = state.current ? rowOf(state.current.id) || state.current : null
  const own = row?.setId ? setById(row.setId) : null
  const sets = $('#task-details').open ? state.sets : own ? [own] : []
  putHtml(sel, '<option value="">None</option>' + sets.map((s) => `<option value="${s.id}">${esc(s.title)}${courseShown(s) ? ` (${esc(courseShown(s))})` : ''}</option>`).join(''))
  sel.value = own ? own.id : ''
  sel.disabled = Boolean(row?.way && mainRow(row.copyOf)) // it stands where its first way does
}
async function moveCurrentToSet(setId) {
  const t = state.current
  if (!t) return
  const row = rowOf(t.id) || t
  const target = state.sets.find((s) => s.id === setId)
  if (target) await changeMembership(`Moved to “${target.title}”.`, () => store.setTasks(setId, { add: [t.id] }), { added: [t.id] })
  else if (row.setId) await changeMembership('Took the task out of its set.', () => ungroup([t.id]))
  const fresh = rowOf(t.id)
  if (state.current?.id === t.id) state.current.setId = fresh?.setId
  renderSetNav()
}

// ---- theme (B9): light (the default), dark or the system's; the inline script in index.html sets it before the first paint
const THEME_NAME = { system: 'system', light: 'light', dark: 'dark' }
const darkQuery = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null
function themeChoice() {
  try {
    const t = localStorage.getItem('desq-theme')
    return t === 'dark' || t === 'system' ? t : 'light'
  } catch {
    return 'light'
  }
}
function applyTheme() {
  const c = themeChoice()
  const dark = c === 'dark' || (c === 'system' && Boolean(darkQuery?.matches))
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  tintBrowserBar()
  const b = $('#theme-btn')
  if (b) {
    const next = dark ? 'light' : 'dark'
    b.setAttribute('aria-label', `Switch to the ${next} theme (now ${THEME_NAME[c]}${c === 'system' ? `, ${dark ? 'dark' : 'light'}` : ''})`)
    b.title = `Switch to the ${next} theme`
  }
  document.querySelectorAll('#theme-seg [data-theme-choice]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.themeChoice === c)))
}
// the browser's own bar: the frame's colour (as the header below it)
function tintBrowserBar() {
  const m = document.querySelector('meta[name="theme-color"]')
  // on a phone the page has no frame: the bar is the page's own colour
  if (m) m.content = getComputedStyle(document.body).getPropertyValue(isPhone() ? '--bg' : '--frame').trim() || '#e9eff6'
}
function setTheme(c) {
  try {
    localStorage.setItem('desq-theme', c)
  } catch {}
  applyTheme()
}
function bindTheme() {
  // the header button flips between light and dark; Settings also offers "follow the system"
  $('#theme-btn').onclick = () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark')
  if ($('#theme-seg')) $('#theme-seg').onclick = (e) => {
    const b = e.target.closest('[data-theme-choice]')
    if (b) setTheme(b.dataset.themeChoice)
  }
  darkQuery?.addEventListener?.('change', applyTheme)
  window.addEventListener('storage', (e) => {
    if (e.key === 'desq-theme') applyTheme()
  })
  applyTheme()
}

// ---- two spaces open and close a formula (public/doublespace.js). On unless turned off under Settings, More settings.
const DOUBLE_SPACE_KEY = 'desq-double-space'
function doubleSpaceOn() {
  try {
    return localStorage.getItem(DOUBLE_SPACE_KEY) !== '0'
  } catch {
    return true
  }
}
function showDoubleSpace() {
  const on = doubleSpaceOn()
  document.querySelectorAll('#double-space-seg [data-double-space]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.doubleSpace === 'on') === on)))
  showAnswerKeys()
  $('#answer-hint').title = answerHint()
  if (!state.current) $('#prompt-hint').textContent = `Paste or write the task statement. ${formulaKeyHint()}`
  Arrange.refresh()
}
// ---- free scrolling: the end of a task can be scrolled up to the top of the window (polish.css). Off unless
// turned on under Settings, More settings, or with ⌘K.
const FREE_SCROLL_KEY = 'desq-free-scroll'
function freeScrollOn() {
  try {
    return localStorage.getItem(FREE_SCROLL_KEY) === '1'
  } catch {
    return false
  }
}
function showFreeScroll() {
  const on = freeScrollOn()
  document.documentElement.classList.toggle('dq-free-scroll', on)
  document.querySelectorAll('#free-scroll-seg [data-free-scroll]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.freeScroll === 'on') === on)))
}
function setFreeScroll(on) {
  try {
    localStorage.setItem(FREE_SCROLL_KEY, on ? '1' : '0')
  } catch {}
  showFreeScroll()
}
function bindFreeScroll() {
  showFreeScroll()
  if ($('#free-scroll-seg')) $('#free-scroll-seg').onclick = (e) => {
    const b = e.target.closest('[data-free-scroll]')
    if (b) setFreeScroll(b.dataset.freeScroll === 'on')
  }
  window.addEventListener('storage', (e) => {
    if (e.key === FREE_SCROLL_KEY) showFreeScroll()
  })
}
function bindDoubleSpace() {
  TexKeys.attach(document) // before the double space
  DoubleSpace.attach(document, { enabled: doubleSpaceOn })
  if ($('#double-space-seg')) $('#double-space-seg').onclick = (e) => {
    const b = e.target.closest('[data-double-space]')
    if (!b) return
    try {
      localStorage.setItem(DOUBLE_SPACE_KEY, b.dataset.doubleSpace === 'on' ? '1' : '0')
    } catch {}
    showDoubleSpace()
  }
  window.addEventListener('storage', (e) => {
    if (e.key === DOUBLE_SPACE_KEY) showDoubleSpace()
    if (e.key === MATH_BAR_KEY || e.key === LATEX_SOURCE_KEY || e.key === SOURCE_SIDE_KEY) showFormulaParts()
  })
  showDoubleSpace()
  bindLive() // before the editors' own Tab
  // undo, redo, select-all and copy in the editors (public/edithistory.js)
  EditHistory.install(document, { waits: () => Boolean(toastUndo) })
  // formulas sit on the text's baseline, everywhere on the page (public/writing.js)
  Writing.watch(document)
  watchCodeFormulas()
  // graphs, figures and calculators are moved, sized and cut where they stand
  Placing.attach(document, {
    step: (field) => EditHistory.historyFor(field)?.solo(),
    changed: changedByDesq,
    put(img, fig) {
      setFigure(img, fig)
      changedByDesq(img.closest('.rich-text-editor'))
    },
    resize(img, src) {
      const editor = img.closest('.rich-text-editor')
      img.setAttribute('src', src)
      Display.normalize(editor) // the width follows the address
      changedByDesq(editor)
    },
    mayDraw: (img) => Pictures.mayLayer() && Boolean(nameOfPicture(img.getAttribute('src'))),
    draw: drawOnPicture,
    measure: FigureUi.cropped,
    plain: (img) => graphPlain(img),
    busy: () => drawing() || CalcUi.isOpen(),
  })
  document.querySelectorAll('.source-toggle').forEach((b) => (b.onclick = () => setSourceSide(!sourceSideOn())))
  showFormulaParts()
}

// ---- two parts of the formula editor that ⌘K switches: the templates (shown unless hidden) and the LaTeX source
// (hidden unless asked for). The key is new on purpose: 'desq-math-bar' is from when the templates were off by default.
const MATH_BAR_KEY = 'desq-templates'
const LATEX_SOURCE_KEY = 'desq-latex-source'
const pref = (key) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
const mathBarOn = () => pref(MATH_BAR_KEY) !== '0'
const latexSourceOn = () => pref(LATEX_SOURCE_KEY) === '1'
// An array with lines makes the editor package show an empty box and an error. Such a formula is edited as LaTeX code
// beside its picture (style.css .dq-code).
function markCodeFormulas() {
  for (const box of document.querySelectorAll('.editor-host .math-editor:not(.dq-code)')) {
    const code = box.querySelector('.math-editor-latex-field')
    if (!code) continue
    // the LaTeX the formula was opened with: the formula box rewrites an array it can read (and loses columns)
    const opened = box.closest('[data-latex]')?.getAttribute('data-latex') || ''
    const tex = TableGrid.parseArray(opened) ? opened : code.value
    const table = Boolean(TableGrid.parseArray(tex))
    // it came with a command the box does not know (\boxed, \overset): as it stands it would be empty, with an error
    const unknown = box.querySelector('.render-error') && opened && code.value === opened
    if (!table && !unknown && (!box.querySelector('.render-error') || !/\\begin\s*\{array\}/.test(code.value))) continue
    box.classList.add('dq-code')
    TableGrid.tell(box)
    const picture = box.closest('.math-editor-wrapper')?.previousElementSibling
    if (picture?.matches('img.equation')) Writing.fitOne(picture) // it shows from now on
    if (table && code.value !== tex) {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(code, tex)
      code.dispatchEvent(new Event('input', { bubbles: true }))
    }
    // a table the grid can show whole is edited in the grid (public/tablegrid.js); anything else as code
    const grid = table ? TableGrid.mount(box, code, { size: () => Writing.sizeOf(picture), shown: () => picture && Writing.fitOne(picture) }) : null
    if (!box.contains(document.activeElement)) continue
    if (grid) grid.focus()
    else if (document.activeElement !== code) {
      code.focus()
      code.setSelectionRange(code.value.length, code.value.length)
    }
  }
}
// LaTeX of an array on the clipboard (from the YTL instructions, a book, a chat): pasted into an answer it becomes a
// formula at once, in the text or in an empty formula box. Its lines of code are joined into one.
const ARRAY_TEX = /\\begin\s*\{array\}[\s\S]*\\end\s*\{array\}/
function pasteArray(e) {
  if (e.dqArray) return
  const text = e.clipboardData?.getData('text/plain') || ''
  if (!ARRAY_TEX.test(text) || !e.target?.closest?.('.editor-host .rich-text-editor')) return
  const tex = text.trim().replace(/^\$+|\$+$/g, '').replace(/\s*\n\s*/g, '')
  const box = e.target.closest('.math-editor')
  if (box) {
    const code = box.querySelector('.math-editor-latex-field')
    if (!code || e.target === code || code.value.trim()) return
    e.preventDefault()
    e.stopPropagation()
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(code, tex)
    code.dispatchEvent(new Event('input', { bubbles: true }))
    return
  }
  if (insertArrayFormula(e.target, tex)) {
    e.preventDefault()
    e.stopPropagation()
  }
}
// puts an array into an answer as a formula, where the caret is (the editor's own paste does the work); with open,
// the new formula is opened at once
function insertArrayFormula(target, tex, { open = false } = {}) {
  let again = null
  try {
    const data = new DataTransfer()
    data.setData('text/html', mathImg(tex))
    again = pasteOf(data)
  } catch {
    return false
  }
  if (!again.clipboardData) return false
  again.dqArray = true
  const editor = target.closest('.rich-text-editor')
  const alts = () => [...editor.querySelectorAll('img')].map((img) => img.getAttribute('alt'))
  const before = alts()
  target.dispatchEvent(again)
  // the caret goes after the new formula (the editor leaves it in front)
  setTimeout(() => {
    const now = alts()
    if (now.length !== before.length + 1) return
    let i = 0
    while (i < before.length && before[i] === now[i]) i++
    const img = editor.querySelectorAll('img')[i]
    if (!img) return
    if (open) return img.click()
    if (!editor.contains(document.activeElement) && document.activeElement !== editor) return
    const range = document.createRange()
    range.setStartAfter(img)
    range.collapse(true)
    const sel = getSelection()
    sel.removeAllRanges()
    sel.addRange(range)
  }, 40)
  return true
}
// a new table where the caret is, from a ready shape (the ribbon's Table button and ⌘K)
function insertTable(shapeId = 'empty') {
  if (!state.current) return
  if (tabsLayout()) setPhoneTab('answer')
  const el = ribbonEditor()
  if (!el) return onceReady(() => insertTable(shapeId))
  const shape = TableGrid.SHAPES.find((x) => x.id === shapeId) || TableGrid.SHAPES[TableGrid.SHAPES.length - 1]
  const inFormula = Boolean(document.activeElement?.closest?.('.math-editor, .math-editor-equation-field'))
  if (inFormula) document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true }))
  setTimeout(() => {
    if (!caretInEditor()) focusEditorEnd(el)
    insertArrayFormula(document.activeElement?.closest?.('.rich-text-editor') ? document.activeElement : el, shape.tex, { open: true })
  }, inFormula ? 40 : 0)
}
// ---- figures (figure.js, figureui.js): one <img> in the editor, like a formula. A new one goes where the caret is.
// The task window (taskpin.js) takes what it shows when the task is left and when the builder opens.
// host: the editor that is written in
function pinTask(host = ribbonEditor()?.closest('.editor-host')) {
  const t = state.current
  if (!t || docOpen()) return
  // a Review task does not say what it is before it is graded
  const blind = reviewBlind(t)
  const said = [state, ...(state.parts || [])].map((p) => ({ label: p === state ? null : p.label, en: p.promptHtml, fi: p.promptHtmlFi }))
  // a task nobody has written yet has nothing to show
  const asked = said.some((p) => /<img/i.test(p.en + p.fi) || Search.htmlText(`${p.en || ''}${p.fi || ''}`).trim())
  // what is written up to now, as it stands: the window is for reading while one draws
  const answers = (state.parts?.length ? state.parts : [state]).map((p) => ({ label: p === state ? '' : esc(p.label), here: p === state || host?.id === `part-${p.id}-answer`, html: answerIn(p.answerHtml) ? safeHtml(p.answerHtml) : '' }))
  if (!asked && !answers.some((p) => p.html)) return TaskPin.setTask(null), showTaskPin()
  TaskPin.setTask({
    id: t.id,
    title: () => (blind ? 'Review' : nameOf(rowOf(t.id) || t) || 'Task'),
    answers,
    html: () => !asked ? '' : said.map((p) => (p.label === null ? '' : `<h3>${esc(p.label)})</h3>`) + stmtHtml(statementHtml(p.en, p.fi))).join(''),
  })
  showTaskPin()
}
// the builder that just opened gets its Show task button
const offerTaskPin = () => state.current && !docOpen() && TaskPin.offer(document.querySelector('.fig-modal:not(.closing, .under)'))
// Not a task that is gone from the notebook. The window goes along to the Visualizers only; any other page puts it away
// until a task is open again.
const showTaskPin = () => {
  const at = state.view
  followFloat()
  if (!['task', 'viz', 'settings'].includes(at)) TaskPin.setTask(null)
  TaskPin.show(!rowOf(TaskPin.taskId()) ? null : at === 'task' ? 'task' : at === 'viz' ? 'away' : null)
}
// The 3D builder (public/spaceui.js) is fetched when it is wanted: most answers have no drawing in space
let spaceUi = null
const Space = {
  load: async () => (spaceUi ||= await import('./spaceui.js')),
  isOpen: () => Boolean(spaceUi?.isOpen()),
  leave: () => spaceUi?.leave(),
  settled: () => spaceUi?.settled(),
  keep: (fig) => spaceUi?.keep(fig),
  edit: (...a) => spaceUi.edit(...a),
}
const readySpace = () =>
  Space.load().then(
    () => true,
    () => toast('The 3D builder could not be fetched. Check the connection and try again.')
  )
const drawing = () => FigureUi.isOpen() || GraphUi.isOpen() || Space.isOpen()
// or a graph (public/graphui.js) or a drawing in space, which are figures too: tool is the one that opens
async function insertFigure(starter = null, tool = FigureUi) {
  if (!state.current || drawing()) return
  const el = ribbonEditor()
  if (!el) return onceReady(() => insertFigure(starter, tool))
  if (tool !== FigureUi && !mayGraph(el, tool)) return
  if (tool === Space && !((await readySpace()) && !drawing())) return
  if (tabsLayout()) setPhoneTab('answer')
  const inFormula = Boolean(document.activeElement?.closest?.('.math-editor, .math-editor-equation-field'))
  if (inFormula) document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true }))
  await new Promise((r) => setTimeout(r, inFormula ? 40 : 0))
  // from f(x) = x² − 3x, or right behind it, the graph builder starts with that function
  if (!starter && tool === GraphUi) {
    const img = formulaAtCaret()
    if (img) starter = CalcGraph.graphOfTex(img.getAttribute('alt'), { before: saidBefore(img.closest('.editor-host'), img), own: ownSet(img) })
  }
  CalcUi.close() // from ⌘K it is still open: the drawing goes under its window
  collectEditors() // the task's window shows the answer up to this moment
  if (!caretInEditor()) focusEditorEnd(el)
  const target = document.activeElement?.closest?.('.rich-text-editor') ? document.activeElement : el
  // where the caret was, to come back to after the editor closes
  const sel = getSelection()
  const range = sel.rangeCount && el.contains(sel.getRangeAt(0).startContainer) ? sel.getRangeAt(0).cloneRange() : null
  pinTask(target.closest('.editor-host'))
  const home = { task: state.current.id, host: target.closest('.editor-host')?.id }
  const drawn = tool.edit(starter, { physics: state.current.subject === 'Physics', plain: graphPlain(target), set: figureSet(), from: document.querySelector(tool === Space ? '[data-rb="space"]' : '[data-rb="graph"]'), copy: putFormula, ...graphCas(), grapher: grapherFor(target), own: ownSet(target), solid: calcRule() === 'on' })
  offerTaskPin()
  const fig = await drawn
  const next = tool === GraphUi && GraphUi.takeSpace()
  // the page went elsewhere, or drew the answer again, while the figure was drawn
  if (!document.body.contains(target)) return fig && bringHome(home, fig)
  quietly(target)
  if (range && target.contains(range.startContainer)) {
    sel.removeAllRanges()
    sel.addRange(range)
  }
  if (fig) pasteFigure(target, fig), landed(target, fig, home)
  // a formula that needs a third axis goes on in the 3D builder
  if (next) insertFigure(next, Space)
}
// ---- the builders on the first page of Physics (public/patterns.js): opened without a task, empty or with a pattern.
// What is drawn goes into the answer of a new task; left by Back, it is kept for the next one that opens empty.
const buildersHtml = () => (state.space === 'physics' ? Patterns.windowsHtml(FigureUi.onPaper) : '')
new MutationObserver(() => Patterns.repaint($('#home-body'), FigureUi.onPaper)).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
let exploring = null
async function explore(tool, pattern, from) {
  if (drawing() || exploring) return
  const opts = { physics: true, copy: putFormula, ask: askCalc, own: { u: 1, set: [] } }
  const grapher = {
    open: (fig, more) => !GraphUi.isOpen() && (GraphUi.edit(fig, { ...opts, ...more }), true),
    leave: () => GraphUi.leave(),
    settled: () => GraphUi.settled(),
  }
  const now = (exploring = { left: false })
  const fig = await tool.edit(pattern, { ...opts, page: true, set: 'physics', from, grapher })
  exploring = null
  if (!fig) return
  try {
    if (now.left) return tool.keep(fig), toast('The drawing is kept. Open the builder empty to go on with it.')
    await newTask()
    if (tabsLayout()) setPhoneTab('answer')
    // (the LaTeX beside the answer can be written in too, and is there before the editor)
    const there = () => answerHosts()[0]?.querySelector('.rich-text-editor[contenteditable]')
    for (let k = 0; k < 100 && !there(); k++) await new Promise((r) => setTimeout(r, 50))
    const editor = there()
    focusEditorEnd(editor)
    pasteFigure(editor, fig)
    landed(editor, fig)
  } catch {
    tool.keep(fig)
    toast('The new task could not be made. The drawing is kept. Open the builder empty to go on with it.')
  }
}
// the editor takes it like pasted HTML: a figure is one picture on its own line
function pasteFigure(target, fig) {
  try {
    const data = new DataTransfer()
    data.setData('text/html', `${Figure.figureImgHtml(fig, BASE)}`)
    data.setData('text/plain', Figure.summary(fig))
    target.dispatchEvent(pasteOf(data))
  } catch {
    document.execCommand('insertHTML', false, Figure.figureImgHtml(fig, BASE))
  }
}
// ---- pictures somebody adds to an answer (public/pictures.js): pasted, dropped, or chosen from the files
// The largest a new one is shown; it can be sized at its corner afterwards.
const PICTURE_ROOM = [560, 420]
const addPictures = (...a) => Pictures.wait(bringPictures(...a)) // until it stands in the answer
async function bringPictures(files, editor, range = null) {
  if (!files.length || !editor) return
  const many = files.length > Pictures.MOST_AT_ONCE
  const host = editor.closest('.editor-host')
  const task = state.current?.id
  let said = false
  const slow = setTimeout(() => (said = true) && toast(files.length > 1 ? 'Adding the pictures…' : 'Adding the picture…'), 500)
  const done = await Promise.allSettled(files.slice(0, Pictures.MOST_AT_ONCE).map((f) => Pictures.store(f)))
  clearTimeout(slow)
  const good = done.filter((d) => d.value).map((d) => d.value)
  const bad = done.find((d) => d.reason)
  if (good.length) {
    // the page went elsewhere meanwhile: nothing is put into another answer
    const at = editor.isConnected ? editor : state.current?.id === task && host?.id ? await editorSoon(document.getElementById(host.id)) : null
    if (!at) return toast('You went to another page before the picture was here. Add it again.')
    quietly(at)
    const sel = getSelection()
    if (range && at.contains(range.startContainer)) {
      sel.removeAllRanges()
      sel.addRange(range)
    } else if (!at.contains(sel.anchorNode)) focusEditorEnd(at)
    putPictures(at, good)
    // the editor package puts a paste in a moment later
    for (let i = 0; i < 40 && ![...at.querySelectorAll('img')].some((x) => plainSrc(x.getAttribute('src')) === plainSrc(good.at(-1).src)); i++) await new Promise((r) => setTimeout(r, 25))
  }
  if (bad) toast(bad.reason.message)
  else if (many) toast(`Only the first ${Pictures.MOST_AT_ONCE} pictures were added.`)
  else if (said) $('#toast').classList.add('hidden')
}
function putPictures(editor, list) {
  // on a line of its own, unless it is as small as a word
  const sel = getSelection()
  const beside = (way) => {
    const n = sel.focusNode
    const near = n === editor ? editor.childNodes[sel.focusOffset - (way < 0 ? 1 : 0)] : n
    if (near?.nodeType === 3 && n !== editor && Display.stripMarks(way < 0 ? near.data.slice(0, sel.focusOffset) : near.data.slice(sel.focusOffset)).trim()) return true
    const next = n === editor ? near : way < 0 ? near?.previousSibling : near?.nextSibling
    return Boolean(next) && !/^(BR|DIV)$/.test(next.nodeName) && Boolean(next.nodeType !== 3 || Display.stripMarks(next.data).trim())
  }
  const large = list.length > 1 || list[0].h > 60
  const [before, after] = [-1, 1].map((way) => (large && beside(way) ? '<br>' : ''))
  const html = before + list.map(({ src, w, h }) => `<img src="${esc(withSize(src, ...fitInto([w, h], PICTURE_ROOM)))}" alt="">`).join('<br>') + after
  try {
    const data = new DataTransfer()
    data.setData('text/html', html)
    const e = pasteOf(data)
    ;(document.activeElement?.closest?.('.rich-text-editor') === editor ? document.activeElement : editor).dispatchEvent(e)
  } catch {
    document.execCommand('insertHTML', false, html)
  }
}
function pickPictures() {
  const editor = ribbonEditor()
  if (!editor) return onceReady(pickPictures)
  const sel = getSelection()
  const range = sel.rangeCount && editor.contains(sel.getRangeAt(0).startContainer) ? sel.getRangeAt(0).cloneRange() : null
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = 'image/png,image/jpeg,image/webp,image/gif'
  input.multiple = true
  input.onchange = () => addPictures([...input.files], editor, range)
  input.click()
}
function bindPictures() {
  Pictures.setup({ save: (blob) => store.pasteImage(blob), load: (name) => remoteStore.picture(name), signedIn: () => store === remoteStore })
  const editorAt = (e) => (e.target.closest?.('.math-editor') ? null : editorIn(e.target.closest?.('.editor-host')))
  document.addEventListener('paste', (e) => {
    const files = Pictures.picturesIn(e.clipboardData)
    const editor = files.length ? editorAt(e) : null
    if (!editor) return
    e.preventDefault()
    e.stopPropagation()
    const sel = getSelection()
    // one picture often comes in several kinds: the last is the one to take, as the editor package does
    const one = files.length > 1 && new Set(files.map((f) => f.name.replace(/\.\w+$/, ''))).size === 1 ? files.slice(-1) : files
    addPictures(one, editor, sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null)
  }, true)
  // files pulled in from the computer. One that misses the answer must not make the browser leave the page.
  let over = null
  const light = (host) => {
    if (host === over) return
    over?.classList.remove('dq-drop')
    over = host
    over?.classList.add('dq-drop')
  }
  const hover = (e) => {
    if (e.defaultPrevented || !Pictures.bringsFiles(e.dataTransfer)) return
    const editor = editorAt(e)
    light(editor?.closest('.editor-host') || null)
    if (!editor && e.eventPhase === Event.CAPTURING_PHASE) return
    e.preventDefault()
    e.dataTransfer.dropEffect = editor ? 'copy' : 'none'
  }
  document.addEventListener('dragover', hover, true) // before the editor package, which lets nothing be dropped
  document.addEventListener('dragover', hover)
  document.addEventListener('dragleave', (e) => !e.relatedTarget && light(null))
  const drop = (e) => {
    light(null)
    if (e.defaultPrevented || !Pictures.bringsFiles(e.dataTransfer)) return
    const editor = editorAt(e)
    if (!editor && e.eventPhase === Event.CAPTURING_PHASE) return
    e.preventDefault()
    if (!editor) return
    e.stopPropagation()
    const files = Pictures.picturesIn(e.dataTransfer)
    if (!files.length) return toast('Only pictures can be added to an answer.')
    const p = document.caretPositionFromPoint?.(e.clientX, e.clientY)
    let range = p ? new Range() : document.caretRangeFromPoint?.(e.clientX, e.clientY)
    if (p) range.setStart(p.offsetNode, p.offset)
    if (range && (!editor.contains(range.startContainer) || range.startContainer.parentElement?.closest('.math-editor-wrapper'))) range = null
    addPictures(files, editor, range)
  }
  document.addEventListener('drop', drop, true)
  document.addEventListener('drop', drop)
}
// "Draw on it": the picture becomes the paper of a figure, which then stands in its place
async function drawOnPicture(img) {
  if (drawing()) return
  const src = nameOfPicture(img.getAttribute('src'))
  const [w, h] = (sizeOfPicture(img.getAttribute('src')) || [img.width, img.height]).map((v) => v / Figure.UNIT)
  const k = Math.min(1, 56 / w, 38 / h)
  const fig = Figure.clean({ w: Math.ceil(w * k), h: Math.ceil(h * k), items: [{ t: 'picture', id: 'pic', src, x: 0, y: 0, w: w * k, h: h * k }] })
  if (fig) editFigure(img, fig)
}
const builderOf = (fig) => (Figure.isGraph(fig) ? GraphUi : Figure.spaceOf(fig) ? Space : FigureUi)
// What stands in an editor needs no copy any more. The answer may have been drawn anew just as it was put in: then it goes
// in once more (home: as in bringHome), and what still isn't there is kept, and that is said.
async function landed(editor, fig, home = null, again = true) {
  const now = () => (home && editorIn(document.getElementById(home.host))) || editor
  const here = () => (home ? state.view === 'task' && state.current?.id === home.task : editor?.isConnected)
  for (let k = 0; k < 20; k++) {
    await new Promise((r) => setTimeout(r, 50))
    if (!here()) return false // (its copy stays)
    if (figureIn(now(), Figure.figureSrc(fig, BASE))) return builderOf(fig).settled(), true
  }
  const at = again && home && (await editorSoon(document.getElementById(home.host)))
  if (at && here()) {
    focusEditorEnd(at)
    pasteFigure(at, fig)
    return landed(at, fig, home, false)
  }
  toast('The drawing did not reach the answer. It is kept: open the same builder empty and bring it back from there.')
  return false
}
const figureIn = (editor, src) => {
  const json = src && Figure.toJson(Figure.figureOfSrc(src))
  return json && [...(editor?.querySelectorAll('img') || [])].find((i) => Figure.isFigureSrc(i.getAttribute('src')) && Figure.toJson(Figure.figureOfSrc(i.getAttribute('src'))) === json)
}
// A finished drawing whose place is gone goes to its own task: in place of the picture it was made from (src), else at the
// end of the answer. home: { task, host: the editor's id, src }. A drawing is never thrown away.
async function bringHome(home, fig) {
  const there = () => state.view === 'task' && state.current?.id === home.task && editorIn(document.getElementById(home.host))
  if (!there()) await openTaskAnywhere(home.task).catch(() => {})
  for (let k = 0; k < 40 && !there(); k++) await new Promise((r) => setTimeout(r, 50))
  const editor = there()
  if (!editor) {
    builderOf(fig).keep(fig)
    return toast(Figure.spaceOf(fig) ? 'Its answer could not be opened. The drawing is kept: open the 3D builder and choose “Your last drawing”.' : Figure.isGraph(fig) ? 'Its answer could not be opened. The graph is kept: open the graph builder and choose “Your last graph”.' : 'Its answer could not be opened. The drawing is kept: open the figure builder and choose “Your last drawing”.')
  }
  const img = figureIn(editor, home.src)
  if (img) putFigure(img, fig)
  else {
    focusEditorEnd(editor)
    pasteFigure(editor, fig)
    if (await landed(editor, fig, home)) toast('The answer changed while you drew. The figure is at the end of it.')
  }
}
function putFigure(img, fig) {
  // the size it was given in the answer stays
  const was = Figure.figureOfSrc(img.getAttribute('src'))
  if (was?.k && !fig.k) fig = { ...fig, k: was.k }
  img.setAttribute('src', Figure.figureSrc(fig, BASE))
  img.setAttribute('alt', Figure.summary(fig))
  img.closest('.rich-text-editor')?.dispatchEvent(new InputEvent('input', { bubbles: true }))
  builderOf(fig).settled()
}
// the tools of the figure builder follow the task's subject; a document has either
const figureSet = () => ({ physics: 'physics', math: 'maths' })[spaceOf(state.current?.subject)] || ''
// a click on a figure in an editor opens it; Update puts the new picture in its place
// the calculator in the same answer whose sheet a picture follows
function sheetBehind(img, fig) {
  const key = SheetStats.linkOf(fig)
  const editor = img.closest('.rich-text-editor')
  return key && editor && calcRule() === 'on' && [...editor.querySelectorAll('img[src*="&calc="]')].find((i) => Calc.sheetOfSrc(i.getAttribute('src'))?.g === key)
}
async function editFigure(img, fig = Figure.figureOfSrc(img.getAttribute('src'))) {
  if (!fig || drawing()) return
  const tool = builderOf(fig)
  if (tool !== FigureUi && !mayGraph(img, tool)) return
  if (tool === Space && !((await readySpace()) && !drawing() && img.isConnected)) return
  // a picture of statistics is changed where its numbers are
  // and a graph with a fit beside its table (public/sheetui.js), where the window has room for both
  const behind = sheetBehind(img, fig)
  const plot = behind && SheetStats.idOf(fig) === 'graph' && innerWidth > 900 && Calc.sheetOfSrc(behind.getAttribute('src')).f?.k
  const at = (plot || (fig.items.length === 1 && fig.items[0].t === 'stat')) && behind
  if (at) return openCalc(at, { tab: 'sheet', view: SheetStats.viewIn(fig) })
  const editor = img.closest('.rich-text-editor')
  collectEditors()
  pinTask(img.closest('.editor-host'))
  const home = { task: state.current?.id, host: img.closest('.editor-host')?.id, src: img.getAttribute('src') }
  // what is measured on it follows the function, so it would tell the answer
  if (graphPlain(img) && measured(fig)) return toast('This graph has an area or a tangent, which this task is solved without. “Accept CAS in maths tasks” in Settings opens it.')
  // what lies under the drawing is here when the builder opens; without a picture it opens at once, or the first keys are lost
  if (Figure.picturesOfFigure(fig).length) await Pictures.picturesOf(fig)
  if (!img.isConnected || drawing()) return
  const change = tool.edit(fig, { set: figureSet(), plain: graphPlain(img), from: img, copy: putFormula, ...graphCas(), grapher: grapherFor(img), own: ownSet(img), solid: calcRule() === 'on' })
  offerTaskPin()
  const next = await change
  const solid = tool === GraphUi && GraphUi.takeSpace()
  // also after Esc: the caret is beside the figure, so Tab moves it to the middle and Enter goes on under it
  if (editor && document.body.contains(img)) {
    quietly(editor)
    getSelection().collapse(img.parentNode, [...img.parentNode.childNodes].indexOf(img) + 1)
  }
  if (next && !document.body.contains(img)) return bringHome(home, next)
  if (next) putFigure(img, next)
  if (solid) insertFigure(solid, Space)
}
// ---- the calculator (public/calc.js, calcui.js): a window in the answer that works out what is written in it
// where it may be used (public/calcrule.js)
const CALC_KEY = 'desq-calc-maths' // '1': CAS is accepted in the maths tasks that are solved without it
const casAccepted = () => {
  try {
    return localStorage.getItem(CALC_KEY) === '1'
  } catch {
    return false
  }
}
applyNames()
function acceptCas(on) {
  setPref(CALC_KEY, on ? '1' : '')
  showAnswerKeys()
  if (on) toast('CAS and graphs are open in maths tasks. The grader will know: what only they show gets no points.')
}
// 0: plain letters are variables (maths), 1: units and constants (physics), 2: in capital or small letters alike
const CASE_KEY = 'desq-unit-case' // '0': it does not matter
const caseMatters = () => {
  try {
    return localStorage.getItem(CASE_KEY) !== '0'
  } catch {
    return true
  }
}
const unitsNow = () => (!docOpen() && CalcRule.withUnits({ ...state.current, subject: $('#subject').value }) ? (caseMatters() ? 1 : 2) : 0)
const ruleNow = (rule) => {
  if (docOpen()) return 'on'
  const set = setOfCurrent()
  return rule(state.current, { set, tasks: set ? tasksOf(set) : [], accepted: casAccepted() })
}
const calcRule = () => ruleNow(CalcRule.calcRule)
const graphRule = () => ruleNow(CalcRule.graphRule)
// what the task in Details has: its own choice, its lobby's, or the plain calculator
const toolsNow = (t) => toolsOf(t, setOf(rowOf(t.id) || t)) || 'off'
// true when it may open now; else it says why not
function mayCalc() {
  const rule = calcRule()
  if (rule !== 'on') toast(byHand() ? BY_HAND : rule === 'locked' ? 'Part A of the exam is solved without a calculator.' : graphRule() === 'on' ? NO_CAS : NO_TOOLS)
  return rule === 'on'
}
const NO_TOOLS = 'This task is solved without CAS and graphs. “Accept CAS in maths tasks” in Settings opens them all the same, and the grader will know.'
const NO_CAS = 'This task is solved without CAS. “Accept CAS in maths tasks” in Settings opens it all the same, and the grader will know.'
const BY_HAND = 'This task is solved by hand, without a calculator or graphs, as part A of the exam is.'
const byHand = () => Boolean(ruleNow(CalcRule.byHand)) && !docOpen()
// The graph builder finds zeros and turning points: it is open where the task says so (graphRule), and a task may have
// the one that finds nothing (graphPlain). The 3D builder finds sections, angles and volumes, so it goes with the calculator.
// Whoever writes a task may always put a graph in its statement (el: where it goes), but not while it is part A of an exam.
function mayGraph(el, tool = GraphUi) {
  const rule = tool === Space ? calcRule() : graphRule()
  if (rule === 'on' || rule === 'graph' || ((rule === 'off' || byHand()) && state.edit && inStatement(el))) return true
  toast(byHand() ? BY_HAND : rule !== 'locked' ? (graphRule() === 'on' ? NO_CAS : NO_TOOLS) : tool === Space ? 'Part A of the exam is solved without the 3D builder.' : 'Part A of the exam is solved without the graph builder.')
  return false
}
const inStatement = (el) => !answerHosts().includes(el?.closest('.editor-host'))
// what is CAS in the grapher: a formula that solves, derives or integrates, and the shorter form the calculator gives
const graphCas = () => (calcRule() === 'on' ? { ask: askCalc } : { cas: false })
const graphPlain = (el) => graphRule() === 'graph' && !(state.edit && inStatement(el))
// the grapher over the figure builder (public/figureui.js), under the same rule as anywhere
const grapherFor = (el) => ({
  open(fig, opts) {
    if (GraphUi.isOpen() || !mayGraph(el)) return false
    if (fig && graphPlain(el) && measured(fig)) return toast('This graph has an area or a tangent, which this task is solved without. “Accept CAS in maths tasks” in Settings opens it.'), false
    const done = GraphUi.edit(fig, { physics: state.current?.subject === 'Physics', plain: graphPlain(el), copy: putFormula, ...graphCas(), own: ownSet(el), ...opts })
    offerTaskPin()
    done.then(offerTaskPin)
    return true
  },
  leave: () => GraphUi.leave(),
  settled: () => GraphUi.settled(),
})
const calcIn = (editor) => [...editor.querySelectorAll('img')].filter((i) => Calc.isCalcSrc(i.getAttribute('src')))
// how the functions of a calculator look (CalcUi.LOOKS): chosen once, it turns every window of the open answer
function chooseLook(h) {
  for (const host of answerHosts()) {
    const editor = host.querySelector('.rich-text-editor')
    let any = false
    for (const img of editor ? calcIn(editor) : []) {
      const to = !img.classList.contains('cas-open') && Calc.turned(img.getAttribute('src'), h, BASE)
      if (!to) continue
      img.setAttribute('src', to.src)
      img.setAttribute('alt', to.alt)
      any = true
    }
    if (any) changedByDesq(editor)
  }
  CalcUi.chooseLook(h)
}
const changedByDesq = (editor) => editor?.dispatchEvent(new InputEvent('input', { bubbles: true }))
// from: the formula in the text it was opened with (Ctrl+Enter in a formula): a single line goes on in that formula
function openCalc(img, { run = false, tab = '', take = null, view = null, from = null, button = null } = {}) {
  const editor = img.closest('.rich-text-editor')
  const host = img.closest('.editor-host')
  if (!editor || !host) return
  const history = EditHistory.historyFor(editor)
  if (CalcUi.isOpen()) CalcUi.close({ focus: false })
  history?.hold()
  const lines = Calc.linesOfSrc(img.getAttribute('src')) || []
  // a window from before the letters were units keeps its reading, unless it has none of them
  const units = Calc.unitsOfSrc(img.getAttribute('src')) || (lines.some((x) => Units.scan(x.t).length) && !run ? 0 : unitsNow())
  const opened = CalcUi.open({
    host, img, run, tab, take, view,
    sheet: Calc.sheetOfSrc(img.getAttribute('src')),
    tables: taskTables,
    graph: graphBeside,
    lines, units,
    ask: askCalc,
    src: (tex) => `${BASE}/math.svg?latex=${encodeURIComponent(tex)}`,
    lang: () => (state.lang === 'fi' ? 'fi' : 'en'),
    before: () => saidBefore(host, img, false, true),
    looked: chooseLook,
    mend: (was, tex) => mendBefore(img, was, tex),
    copy: (tex) => copyFormula(tex),
    formula: (tex) => mathImg(tex),
    line: (tex, row, over, into = null) => CalcGraph.graphOfTex(tex, { also: [row.r?.replace(/^=\s*/, '')].filter(Boolean), before: [...saidBefore(host, img), ...over], own: ownSet(img), into }),
    grapher: (at, fig, opts) => GraphUi.embed(at, fig, { copy: putFormula, ask: askCalc, own: ownSet(img), ...opts }),
    answered: (key) => Figure.figureOfSrc(graphsOf(editor, key).find(isPlot)?.getAttribute('src') || ''),
    redraw(key, fig) {
      const at = graphsOf(editor, key).find(isPlot)
      const was = at?.getAttribute('src')
      if (!at) return
      const { k } = Figure.figureOfSrc(was) // its size in the answer stays
      setFigure(at, k && !fig.k ? { ...fig, k } : fig)
      if (at.getAttribute('src') !== was) changedByDesq(editor)
    },
    follows: (key, id) => graphsOf(editor, key).some((g) => SheetStats.idOf(Figure.figureOfSrc(g.getAttribute('src'))) === id),
    put(at, lines, sheet) {
      // the graphs that follow the sheet change with it, in the same step
      const was = Calc.sheetOfSrc(at.getAttribute('src'))
      if (sheet?.g) for (const g of graphsOf(editor, sheet.g)) setFigure(g, SheetStats.followed(Figure.figureOfSrc(g.getAttribute('src')), sheet, was))
      at.setAttribute('src', Calc.calcSrc(lines, BASE, sheet, units))
      at.setAttribute('alt', Calc.texOf(Calc.cleanLines(lines), sheet, units))
      changedByDesq(editor)
    },
    gone(at) {
      caretBeside(at, editor)
      at.remove()
      changedByDesq(editor)
    },
    left: (at) => at.isConnected ? caretBeside(at, editor) : editor.focus({ preventScroll: true }),
    late: (put) => history ? history.amend(put) : put(),
    typing: () => followIn(200),
    closed() {
      if (from) goOn(from, img, editor)
      history?.release()
    },
    failed(at) {
      standsOn().set(resultId(at), new Set())
      followIn(3000)
    },
    from: button,
    grown: (first) => (first ? (pinTask(), offerTaskPin()) : showTaskPin()),
  })
  if (!opened) history?.release()
}
// the window held one line only: it is written where it began, as ordinary LaTeX
function goOn(from, img, editor) {
  const src = img.getAttribute('src')
  const lines = Calc.linesOfSrc(src) || []
  if (!from.isConnected || !img.isConnected || lines.length !== 1 || !lines[0].r || Calc.sheetOfSrc(src)) return
  const tex = Calc.lineTex(lines[0], Calc.unitsOfSrc(src))
  from.setAttribute('src', Live.markTook(`${BASE}/math.svg?latex=${encodeURIComponent(tex)}`, tex, [lines[0].r.replace(/^(?:=|\\approx)\s*/, '')]))
  from.setAttribute('alt', tex)
  img.remove()
  caretBeside(from, editor)
  changedByDesq(editor)
}
// ---- the floating calculator (public/plaincalcui.js), over any page: decimals, and CAS beside them in physics only
const FLOAT_KEY = 'desq-float-calc' // in physics: 'cas' or 'dec' alone, else both
const FLOAT_LINES = 'desq-float-lines' // its CAS lines, while the tab is open
const inTaskNow = () => state.view === 'task' && Boolean(state.current)
function floatModes() {
  if (inTaskNow() && calcRule() === 'locked') return null
  const physics = inTaskNow() ? CalcRule.isPhysics({ subject: docOpen() ? '' : $('#subject').value }) : state.space === 'physics'
  return !physics ? ['dec'] : { cas: ['cas'], dec: ['dec'] }[pref(FLOAT_KEY)] || ['dec', 'cas']
}
const followFloat = () => PlainCalc.rule(floatModes(), { comma: I18n.uiLang() === 'fi' })
// shows it, or says why not
function floatCalc() {
  followFloat()
  if (!floatModes()) return mayCalc()
  PlainCalc.open({ comma: I18n.uiLang() === 'fi', from: inTaskNow() ? document.querySelector('[data-rb="calc"]') : null })
}
PlainCalc.connect((host, leave) => {
  const img = host.appendChild(document.createElement('img')) // stands for the picture a calculator has in an answer
  img.hidden = true
  img.alt = ''
  let lines = []
  try {
    lines = Calc.cleanLines(JSON.parse(sessionStorage.getItem(FLOAT_LINES) || '[]'))
  } catch {}
  return CalcUi.open({
    host, img, lines, float: true, units: caseMatters() ? 1 : 2,
    ask: askCalc,
    src: (tex) => `${BASE}/math.svg?latex=${encodeURIComponent(tex)}`,
    lang: () => (state.lang === 'fi' ? 'fi' : 'en'),
    looked: chooseLook,
    copy: (tex) => copyFormula(tex),
    formula: (tex) => mathImg(tex),
    put(_, list) {
      try {
        sessionStorage.setItem(FLOAT_LINES, JSON.stringify(list))
      } catch {}
    },
    left: leave,
  })
})
// Ctrl+Shift+Enter anywhere; in the calculator of an answer the same keys change its size
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || !e.shiftKey || !(e.ctrlKey || e.metaKey) || e.altKey || palette.isOpen() || e.target.closest?.('.cas:not(.float), .tutor')) return
  e.preventDefault()
  e.stopPropagation()
  if (!e.repeat) PlainCalc.hasFocus() ? PlainCalc.close() : floatCalc()
}, true)
// ---- results while a formula is written (public/live.js), wherever the calculator may be used
const askCalc = createAsker((work) => store.calc(work), { most: () => (state.config?.isOwner ? 400 : 45) })
const LIVE_KEY = 'desq-live-results' // '0': off
let live = null
const liveOn = () => {
  try {
    return localStorage.getItem(LIVE_KEY) !== '0'
  } catch {
    return true
  }
}
const OFFER_KEY = 'desq-live-offers' // '0': off
const offersOn = () => {
  try {
    return localStorage.getItem(OFFER_KEY) !== '0'
  } catch {
    return true
  }
}
function bindLive() {
  live = Live.attach(document, {
    may: (host) => liveOn() && Boolean(state.current) && answerHosts().includes(host) && calcRule() === 'on',
    before: (host, img) => saidBefore(host, img, unitsNow() === 0, true),
    ask: askCalc,
    src: (tex) => `${BASE}/math.svg?latex=${encodeURIComponent(tex)}`,
    changed: changedByDesq,
    lang: () => (state.lang === 'fi' ? 'fi' : 'en'),
    units: () => unitsNow() > 0,
    fold: () => unitsNow() === 2,
    offers: offersOn,
    mend: mendBefore,
    late(editor, put) {
      const history = EditHistory.historyFor(editor)
      history ? history.amend(put) : put()
    },
    baseline: Writing.baselineY,
  })
}
// the formulas in front of one in an answer, in order: the task's, those of the parts before it, its own answer's. A
// calculator's window says its lines.
// task: false: only what the student has written
// apart: a line of a calculator of physics as { tex }, because its letters are read in another way than those of the text
// What the task says is given: there "f(x) = x²" counts without the colon.
function saidBefore(host, img, task = true, apart = false) {
  const given = (x) => Answer.formulasOf(statementHtml(x.promptHtml, x.promptHtmlFi)).map((tex) => ({ tex, given: true }))
  const out = task ? given(state) : []
  const hosts = answerHosts()
  for (const h of hosts) {
    const part = (state.parts || []).find((p) => h.id === `part-${p.id}-answer`)
    if (task && part && h === host) out.push(...given(part))
    for (const x of h.querySelectorAll('.rich-text-editor img')) {
      if (x === img) return out
      const src = x.getAttribute('src') || ''
      out.push(...setInGraph(src).map(([tex, units]) => (apart && units ? { tex } : tex)))
      if (!/math\.svg/.test(src)) continue
      const lines = Calc.linesOfSrc(src)
      out.push(...(lines ? lines.map((l) => (apart && Calc.unitsOfSrc(src) ? { tex: l.t } : l.t)) : [x.getAttribute('alt') || '']))
    }
    if (h === host) break
  }
  return out.filter((t) => /=|\\approx/.test(t.tex ?? t))
}
// the functions that a graph of the answer sets with ":=", as [LaTeX, are its letters units]
function setInGraph(src) {
  if (!/figure\.svg\?/.test(src)) return []
  const items = Figure.figureOfSrc(src)?.items || []
  return items.filter((i) => i.t === 'curve' && !i.off && /^[^=]*:=/.test(i.f)).map((i) => [i.f, items.find((a) => a.id === i.axes)?.u ? 1 : 0])
}
// What the student has set in the whole task, for the functions of a graph (allSet in public/realfn.js): what stands
// before the place counts first. A line of a calculator of physics has its units, and a solve(…) says its result.
function ownSet(el) {
  const [until, later] = [[], []]
  const home = el?.closest?.('.editor-host')
  let to = until
  for (const h of answerHosts()) {
    for (const x of h.querySelectorAll('.rich-text-editor img')) {
      const src = x.getAttribute('src') || ''
      if (x !== el) to.push(...setInGraph(src))
      if (!/math\.svg/.test(src)) continue
      const units = Calc.unitsOfSrc(src)
      const typed = CalcUi.typedIn(x)
      const kept = Calc.linesOfSrc(src)
      // the window that is open counts as it is typed, but only what := sets there; a line that is half written says nothing
      const lines = typed ? typed.filter((l) => RealFn.setsNow(l.t, units) || kept.some((k) => k.t === l.t)) : kept
      if (!lines) to.push([x.getAttribute('alt') || '', 0])
      else for (const l of lines) {
        const made = (l.r || '').replace(/^(?:\s|\\quad|=|\\approx)+/, '')
        to.push([/solve/.test(l.t) && made ? `${l.t.split(/:?=/)[0]}${/^[^=]*:=/.test(l.t) ? ':=' : '='}${made}` : l.t, units || 0, made])
      }
    }
    if (h === home) to = later
  }
  // ":=" sets and "=" only writes. A graph from before that rule goes on with the lines that it was drawn with
  const was = (Figure.figureOfSrc(el?.getAttribute?.('src') || '')?.items || []).flatMap((i) => i.d || []).map(([t]) => t).filter((t) => !t.includes(':='))
  const head = (t) => plainName(t.split('=')[0])
  const sets = ([t]) => /^[^=]*:=/.test(t) || was.some((w) => head(w) === head(t))
  return { u: unitsNow() ? 1 : 0, set: RealFn.allSet(until.filter(sets), later.filter(sets), unitsNow() ? 1 : 0) }
}
// writes a line that stands before this window anew: the last formula, or line of a calculator, that says it
function mendBefore(img, was, tex) {
  const all = answerHosts().flatMap((h) => [...h.querySelectorAll('.rich-text-editor img')])
  for (const x of all.slice(0, all.indexOf(img)).reverse()) {
    const src = x.getAttribute('src') || ''
    if (!/math\.svg/.test(src)) continue
    const lines = Calc.linesOfSrc(src)
    const n = lines ? lines.findLastIndex((l) => l.t === was) : -1
    if (lines ? n < 0 : x.getAttribute('alt') !== was) continue
    const editor = x.closest('.rich-text-editor')
    const put = () => {
      if (lines) {
        setCalc(x, lines.map((l, i) => (i === n ? { t: tex, o: l.o } : l)))
        standsOn().set(resultId(x), new Set()) // what stands under it was worked out without the unit
      }
      else {
        x.setAttribute('src', `${BASE}/math.svg?latex=${encodeURIComponent(tex)}`)
        x.setAttribute('alt', tex)
      }
    }
    if (editor === img.closest('.rich-text-editor')) put()
    else EditHistory.historyFor(editor)?.amend(put) ?? put()
    changedByDesq(editor)
    return true
  }
  return false
}
function calcPicture(img, lines) {
  const [sheet, units] = [Calc.sheetOfSrc(img.getAttribute('src')), Calc.unitsOfSrc(img.getAttribute('src'))]
  return { src: Calc.calcSrc(lines, BASE, sheet, units), alt: Calc.texOf(Calc.cleanLines(lines), sheet, units) }
}
function setCalc(img, lines) {
  const { src, alt } = calcPicture(img, lines)
  img.setAttribute('src', src)
  img.setAttribute('alt', alt)
}
// ---- a value set anew further up: every closed calculator of physics below it works its lines out again, when it uses it
// What each result was worked out from: what it says -> the keys it is right for (setsFor). It goes by what a picture says,
// never by the picture: undo, a paste and a copy bring the same result back in a new one, where it may not hold.
const stands = new Map()
let standsIn = null
const standsOn = () => {
  if (standsIn !== state.current?.id) stands.clear(), (standsIn = state.current?.id)
  return stands
}
const resultOf = (src, alt) => JSON.stringify(Calc.isCalcSrc(src) ? [Calc.unitsOfSrc(src), (Calc.linesOfSrc(src) || []).map((l) => [l.t, l.l, l.r])] : [alt, Live.tookOf(src)])
const resultId = (img) => resultOf(img.getAttribute('src'), img.getAttribute('alt') || '')
const plainName = (s) => s.replace(/\\(?:text|mathrm|operatorname)|[\s{}\\]/g, '')
function setsFor(img) {
  const src = img.getAttribute('src')
  const window = Calc.isCalcSrc(src)
  const all = saidBefore(img.closest('.editor-host'), img, !window && unitsNow() === 0, true)
  // only the names it uses, and what those are made of
  const left = all.map((b) => [plainName(Units.nameIn(b.tex ?? b) || Units.functionIn(b.tex ?? b) || ''), b]).filter(([n]) => n)
  const used = new Set()
  let text = window ? (Calc.linesOfSrc(src) || []).map((l) => plainName(l.t)).join(' ') : plainName(img.getAttribute('alt') || '')
  for (let more = true; more;) {
    more = false
    for (const x of left) if (!used.has(x) && text.includes(x[0].replace(/'+$/, ''))) (more = true), used.add(x), (text += ` ${plainName(x[1].tex ?? x[1])}`)
  }
  return { key: JSON.stringify(left.filter((x) => used.has(x)).map(([, b]) => b)), told: all }
}
// the closed windows and the formulas with a result that was taken: { img, id, key, told }. What nobody has seen yet was worked
// out where it stands, unless it was kept without its result (withoutOld).
function calcsClosed() {
  const all = answerHosts().flatMap((h) => [...h.querySelectorAll('.rich-text-editor img')]).flatMap((img) => {
    const src = img.getAttribute('src') || ''
    const window = Calc.isCalcSrc(src)
    if (window ? img.classList.contains('cas-open') : img.classList.contains('active') || !(Live.tookOf(src).length || Live.waitsFor(src))) return []
    return [{ img, id: resultId(img), waits: window ? Calc.waits(src) : Boolean(Live.waitsFor(src)), ...setsFor(img) }]
  })
  const fresh = new Set(all.filter((x) => !x.waits && !standsOn().has(x.id)).map((x) => x.id))
  for (const x of all) if (fresh.has(x.id)) holdsFor(x.id, x.key)
  return all
}
const holdsFor = (id, key) => standsOn().set(id, (standsOn().get(id) || new Set()).add(key))
const isOld = (x) => x.waits || !standsOn().get(x.id)?.has(x.key)
let setsTimer = 0
const followIn = (ms) => (clearTimeout(setsTimer), (setsTimer = setTimeout(followNow, ms)))
function setsSoon(e) {
  if (e.target.closest?.('.rich-text-editor')) followIn(200)
}
// a result that waits to be worked out again is pale: an old one never looks like a new one. A quick answer needs none of it.
const paleNow = new WeakMap()
const leftOut = new WeakSet() // what was handed over without its result (withoutOld)
function pale(img, on) {
  if (!on) return paleNow.get(img)?.cancel(), paleNow.delete(img)
  if (!paleNow.has(img)) paleNow.set(img, img.animate([{ opacity: 1 }, { opacity: 0.35 }], { delay: 140, duration: 120, fill: 'forwards' }))
}
// its result is right after all
function holds(img) {
  pale(img, false)
  if (leftOut.delete(img)) changedByDesq(img.closest('.rich-text-editor'))
}
// An old result is never kept or graded as the answer: until it is worked out again the line goes without one, with a mark
// that it waits. Opened again, the task works it out (followKept).
function withoutOld() {
  const old = calcsClosed().filter(isOld)
  // a graph is drawn here, so it goes with its new numbers at once
  const graphs = drawing() ? [] : graphsNow().flatMap((img) => [[img, nextGraph(img)]]).filter(([, next]) => next)
  if (!old.length && !graphs.length) return
  const box = document.implementation.createHTMLDocument('').body
  for (const at of state.parts?.length ? state.parts : [state]) {
    const host = $(at === state ? '#answer-host' : `#part-${at.id}-answer`)
    const mine = new Map(old.filter((x) => host?.contains(x.img)).map((x) => [x.id, x.img]))
    const drawn = new Map(graphs.filter(([img]) => host?.contains(img)).map(([img, next]) => [img.getAttribute('src'), next]))
    if (!mine.size && !drawn.size) continue
    at.answerHtml = at.answerHtml.replace(/<img\b[^>]*>/g, (tag) => {
      box.innerHTML = tag
      const img = box.firstChild
      const src = img.getAttribute('src') || ''
      const own = mine.get(resultId(img))
      const next = drawn.get(src) || (own && (Calc.isCalcSrc(src) ? Calc.waiting(src, BASE) : Live.waiting(src, img.getAttribute('alt') || '')))
      if (!next) return tag
      if (own) leftOut.add(own)
      img.setAttribute('src', next.src)
      img.setAttribute('alt', next.alt)
      return box.innerHTML
    })
  }
}
// a task that was kept while a result was on its way
function followKept(...html) {
  if (html.some((h) => Calc.waits(h) || Live.waitsFor(h))) followIn(400)
}
// what stands on a changed value is worked out, or the time is over
async function followed(ms = 4000) {
  const waits = () => calcsClosed().some(isOld)
  if (!waits()) return
  followIn(0)
  for (const until = Date.now() + ms; waits() && Date.now() < until;) await new Promise((r) => setTimeout(r, 50))
}
const langNow = () => (state.lang === 'fi' ? 'fi' : 'en')
// What a picture shows with the values set anew: { src, alt }, the same address when nothing changes, lost: it has no
// result any more. Null: no answer came.
// a formula of the text that ends with a result that was taken from the calculator
async function nextTook(img, told) {
  const [src, alt] = [img.getAttribute('src'), img.getAttribute('alt') || '']
  const next = await Live.again(src, alt, async (q) => {
    const work = { live: q.tex, ask: q.ask, before: told, units: unitsNow() > 0, fold: unitsNow() === 2, lang: langNow() }
    let a = await askCalc(work).catch(() => null)
    // a result from before 2027, when "=" gave a value as well, goes on following it
    if (a?.results?.[0]?.fix?.set) a = await askCalc({ ...work, equals: true }).catch(() => null)
    return askCalc.good(a) ? a.results[0]?.ways || [] : null
  })
  if (!next) return null
  if (next.tex.replace(/\s/g, '') === alt.replace(/\s/g, '')) return { src: src.replace(/;was=.*$/, ''), alt, lost: next.lost }
  return { src: Live.markTook(`${BASE}/math.svg?latex=${encodeURIComponent(next.tex)}`, next.tex, next.took), alt: next.tex, lost: next.lost }
}
// a closed window of the calculator
async function nextCalc(img, told) {
  const src = img.getAttribute('src')
  const lines = Calc.linesOfSrc(src)
  if (!lines?.length) return { src }
  const units = Calc.unitsOfSrc(src)
  const work = { rows: lines.map((x) => ({ tex: x.t, op: x.o })), from: 0, lang: langNow(), units: units > 0, fold: units === 2, ...(told.length && { before: told }) }
  let a = await askCalc(work).catch(() => null)
  if (a?.results?.some((x) => x.fix?.set && lines[x.i]?.r)) a = await askCalc({ ...work, equals: true }).catch(() => null) // as in nextTook
  if (!askCalc.good(a)) return null
  const next = lines.map(({ w, ...x }) => x)
  let lost = false
  for (const x of a.results) {
    if (!next[x.i]) continue
    lost ||= Boolean(x.error && next[x.i].r)
    Object.assign(next[x.i], x.error ? { l: '', r: '', a: [], y: '' } : { l: x.lhs !== next[x.i].t ? x.lhs : '', r: x.rhs, a: x.ops, y: x.sym || '', o: x.op || next[x.i].o, h: lines.find((l) => l.y)?.h ?? CalcUi.lookNow() })
  }
  return { ...calcPicture(img, next), lost }
}
const graphsNow = () => answerHosts().flatMap((h) => [...h.querySelectorAll('.rich-text-editor img[src*="figure.svg?f="]')])
// graphs that show something by its name follow too; the change belongs to the same step
const graphWas = new WeakMap() // a graph that followed what is being written: { was, now }, its addresses before that and now
function nextGraph(img) {
  const fig = Figure.figureOfSrc(img.getAttribute('src'))
  if (!fig || !JSON.stringify(fig).includes('"d":[[')) return null
  const next = Figure.followSet(fig, ownSet(img).set)
  if (next === fig) return null
  const graph = Figure.isGraph(next)
  // the curve is another one, so the frame goes round it again: from how it was before the value that is being written, or
  // the 1 of an 18 would leave its frame to it
  const now = img.getAttribute('src')
  const old = graph && (CalcUi.isOpen() || document.querySelector('.rich-text-editor img.equation.active')) && graphWas.get(img)
  const was = old?.now === now ? old.was : now
  const from = was === now ? fig : Figure.figureOfSrc(was)
  const to = from === fig ? next : Figure.followSet(from, next.items.find((i) => i.t === 'axes').d)
  const clean = graph ? (to === from ? from : FigureUi.cropped(Figure.clean(reframed(from, to, { plain: graphPlain(img) })))) : Figure.clean(next)
  const src = clean && (to === from ? was : Figure.figureSrc(clean, BASE))
  if (!src || src === now) return null
  graphWas.set(img, { was, now: src })
  return { src, alt: Figure.summary(clean) }
}
let setsWait = 0 // how long until what got no answer is asked for again
// Everything that stands on a changed value, at once: all is asked for together, the new pictures are fetched while the
// old ones stand, and then they change places in one step. What takes long comes after the rest.
const doing = new WeakMap() // a picture -> what is being worked out for it
async function followNow() {
  let [failed, later] = [false, false]
  const ready = []
  let timer = 0
  // it was opened, changed or taken away meanwhile, or something newer is on its way: then that one sees to it
  const gone = ({ img, job }) => doing.get(img) === job && (doing.delete(img), pale(img, false), followIn(200))
  const land = () => {
    clearTimeout(timer)
    timer = 0
    const all = ready.splice(0)
    const here = all.filter((x) => x.mine())
    for (const x of all) if (!here.includes(x)) gone(x)
    for (const editor of new Set(here.map((x) => x.img.closest('.rich-text-editor')))) {
      const list = here.filter((x) => editor.contains(x.img))
      const put = () => list.forEach(({ img, next }) => (img.setAttribute('src', next.src), img.setAttribute('alt', next.alt)))
      const history = EditHistory.historyFor(editor)
      history ? history.amend(put, true) : put()
      for (const { img, key } of list) {
        if (key !== undefined) holdsFor(resultId(img), key)
        doing.delete(img)
        leftOut.delete(img)
        pale(img, false)
      }
      changedByDesq(editor)
    }
  }
  const comes = async (x) => {
    await Writing.ready(x.next.src.replace(/#.*$/, ''))
    ready.push(x)
    timer ||= setTimeout(land, 250)
  }
  // a result in the text can be what a window further down stands on: again until nothing follows any more
  for (let round = 0; round < 6; round++) {
    const jobs = []
    if (!CalcUi.isOpen()) for (const { img, id, key, told, waits } of calcsClosed()) { // closing it is a change of its own
      if (!isOld({ id, key, waits })) {
        if (!doing.has(img)) holds(img)
        continue
      }
      const job = id + key
      if (doing.get(img) === job) continue
      doing.set(img, job)
      const src = img.getAttribute('src')
      const x = { img, job, key, mine: () => doing.get(img) === job && img.isConnected && img.getAttribute('src') === src && !img.classList.contains(Calc.isCalcSrc(src) ? 'cas-open' : 'active') }
      pale(img, true)
      jobs.push((Calc.isCalcSrc(src) ? nextCalc : nextTook)(img, told).then((next) => {
        if (!x.mine()) return gone(x)
        if (!next) return (failed = true), doing.delete(img) // no answer: asked again soon
        // half a value is written: the old result stays, pale, until there is a whole one or the formula closes
        if (next.lost && document.querySelector('.rich-text-editor img.equation.active')) return (later = true), doing.delete(img)
        if (next.src !== src) return comes({ ...x, next })
        doing.delete(img)
        holdsFor(id, key)
        holds(img)
      }))
    }
    if (!drawing()) for (const img of graphsNow()) {
      const next = nextGraph(img)
      const src = img.getAttribute('src')
      if (next) jobs.push(comes({ img, next, mine: () => img.isConnected && img.getAttribute('src') === src && !drawing() }))
    }
    if (!jobs.length) break
    await Promise.all(jobs)
    land()
    if (failed || later) break
  }
  setsWait = failed ? Math.min(60000, 2 * setsWait || 3000) : 0
  if (failed || later) followIn(failed ? setsWait : 600)
}
// the calculator's server sleeps after a while without work: whoever begins to write wakes it, and the first result is quick
let calcWoke = 0
document.addEventListener('focusin', (e) => {
  if (!e.target.closest?.('.rich-text-editor')) return
  calcsClosed() // before anything is changed: what stands there now is right
  if (Date.now() - calcWoke < 600000 || !state.current || calcRule() !== 'on') return
  calcWoke = Date.now()
  store.calc({ live: '1+1', ask: '=', before: [], brief: true }).catch(() => {})
})
document.addEventListener('input', setsSoon)
// the tables of the task as sheets (public/sheet.js), from the statement and the questions as they are stored
function taskTables() {
  const said = [statementHtml(state.promptHtml, state.promptHtmlFi), ...(state.parts || []).map((p) => statementHtml(p.promptHtml, p.promptHtmlFi))]
  return said.flatMap((html) => Sheet.tablesInHtml(html)).slice(0, 4)
}
const graphsOf = (editor, key) => [...editor.querySelectorAll('img[src*="/figure.svg?f="]')].filter((g) => SheetStats.linkOf(Figure.figureOfSrc(g.getAttribute('src'))) === key)
// the graph of the sheet itself, not its statistics
const isPlot = (g) => SheetStats.idOf(Figure.figureOfSrc(g.getAttribute('src'))) === 'graph'
function setFigure(img, fig) {
  const next = Figure.clean(fig)
  const src = next && Figure.figureSrc(next, BASE)
  if (!src || src === img.getAttribute('src')) return
  img.setAttribute('src', src)
  img.setAttribute('alt', Figure.summary(next))
}
// a graph from the calculator: after its window. The one that follows its spreadsheet is there once and is shown, and a
// function (fig is then (graph) -> graph) goes onto the graph that stands after the window when it fits there.
function graphBeside(img, fig) {
  const editor = img.closest('.rich-text-editor')
  if (!editor) return
  // the same picture of the sheet stands there already: it follows, so there is no second one
  const key = typeof fig !== 'function' && SheetStats.linkOf(fig)
  const mine = key && graphsOf(editor, key).find((g) => SheetStats.idOf(Figure.figureOfSrc(g.getAttribute('src'))) === SheetStats.idOf(fig))
  if (mine) {
    caretBeside(mine, editor)
    return mine.scrollIntoView({ block: 'nearest', behavior: motionOk() ? 'smooth' : 'auto' })
  }
  // what comes next in the text: an answer's line may be a block of its own, and may begin with the mark of its place
  let next = img
  do {
    while (!next.nextSibling && next.parentNode !== editor) next = next.parentNode
    next = next.nextSibling
    while (next?.nodeName === 'DIV' && next.firstChild) next = next.firstChild
  } while (next && (next.nodeName === 'BR' || (next.nodeType === 3 && !next.data.replace(/[\u2060\u2063]/g, '').trim())))
  const was = next?.nodeName === 'IMG' ? Figure.figureOfSrc(next.getAttribute('src')) : null
  if (typeof fig === 'function') {
    const into = was && Figure.isGraph(was) ? was : null
    const curves = (f) => f?.items.filter((i) => i.t === 'curve').length
    fig = fig(into)
    if (!fig) return
    if (into && curves(fig) >= curves(into) && (curves(fig) > curves(into) || JSON.stringify(fig) === JSON.stringify(Figure.clean(into)))) {
      setFigure(next, fig)
      changedByDesq(editor)
      return caretBeside(next, editor)
    }
  }
  caretBeside(img, editor)
  pasteFigure(editor, fig)
}
// the caret right after a picture in the text
function caretBeside(img, editor) {
  quietly(editor)
  const range = document.createRange()
  range.setStartAfter(img)
  range.collapse(true)
  getSelection().removeAllRanges()
  getSelection().addRange(range)
}
// the formula that the caret stands right behind (a space between them does not count)
function formulaAtCaret() {
  const { anchorNode: n, anchorOffset: at } = getSelection()
  if (!n || !n.parentElement?.closest('.editor-host')) return null
  const img = n.nodeType === 1 ? n.childNodes[at - 1] : /^[\s\u00a0]*$/.test(n.data.slice(0, at)) ? n.previousSibling : null
  return img?.nodeName === 'IMG' && /math\.svg/.test(img.getAttribute('src') || '') && !Calc.isCalcSrc(img.getAttribute('src')) ? img : null
}
// a new one where the caret is (the ribbon's Calculator button, Ctrl+Enter, ⌘K). From a formula that is being written
// it starts with that formula, which stays in the text as it is.
async function insertCalc({ tab = '', take = null } = {}) {
  if (!state.current || drawing()) return
  if (CalcUi.isOpen()) return tab && CalcUi.tab() !== tab ? CalcUi.show(tab) : CalcUi.close()
  // solved without CAS: a calculator that gives decimals, never an exact value
  const plain = calcRule() === 'off' && !tab
  if (plain && PlainCalc.hasFocus()) return PlainCalc.close()
  if (!plain && !mayCalc()) return
  if (tabsLayout()) setPhoneTab('answer')
  const el = ribbonEditor()
  if (!el) return onceReady(() => insertCalc({ tab, take }))
  const box = document.activeElement?.closest?.('.math-editor')
  let tex = ''
  let from = null
  if (box) {
    const goes = !plain && !tab && live?.asked() // 80m/2s =: the line itself goes on
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true }))
    await new Promise((r) => setTimeout(r, 40))
    if (goes) return
    from = formulaAtCaret()
    tex = from?.getAttribute('alt') || '' // it was just closed
  }
  if (plain) return PlainCalc.open({ tex, comma: I18n.uiLang() === 'fi', from: document.querySelector('[data-rb="calc"]') })
  if (!caretInEditor()) focusEditorEnd(el)
  const editor = document.activeElement?.closest?.('.rich-text-editor') || el
  const before = new Set(calcIn(editor))
  const history = EditHistory.historyFor(editor)
  history?.hold() // the window and what is written in it are one step
  const html = Calc.calcImgHtml(tex ? [{ t: tex }] : [], BASE, null, unitsNow())
  try {
    const data = new DataTransfer()
    data.setData('text/html', html)
    data.setData('text/plain', tex)
    editor.dispatchEvent(pasteOf(data))
  } catch {
    document.execCommand('insertHTML', false, html)
  }
  for (let i = 0; i < 20; i++) {
    const img = calcIn(editor).find((x) => !before.has(x))
    if (img) {
      // the editor swaps a new formula's picture for one of its own a moment later. Closed before that, the window lost
      // its result and the caret stood in front of it, so the picture is made the editor's own here
      for (const [k, v] of [['data-math-image', ''], ['initialized', ''], ['data-latex', '']]) if (!img.hasAttribute(k)) img.setAttribute(k, v)
      img.classList.add('equation')
      return openCalc(img, { run: Boolean(tex), tab, take, from: tab ? null : from, button: document.querySelector(`[data-rb="${tab === 'sheet' ? 'sheet' : 'calc'}"]`) })
    }
    await new Promise((r) => setTimeout(r, 15))
  }
  history?.release()
}
document.addEventListener('click', (e) => {
  const img = e.target.closest?.('.editor-host img')
  if (!img || !Calc.isCalcSrc(img.getAttribute('src')) || img.closest('.math-editor-wrapper')) return
  e.preventDefault()
  e.stopPropagation()
  if (mayCalc()) openCalc(img)
}, true)
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || !e.target.closest?.('.editor-host') || e.target.closest('.cas, .tutor')) return
  e.preventDefault()
  e.stopPropagation()
  if (!e.repeat) insertCalc()
}, true)
// the figures of a grading request go with their picture (the grader reads it as PNG; the list stays exact)
async function withFigurePictures(req) {
  // the picture itself is put in its place on the way, so what it was called is told beside it (server/rows.mjs)
  for (const it of [req.items, ...(req.extra?.parts || []).map((p) => p.items)].flat()) if (it?.kind === 'image' || it?.kind === 'figure') it.mark = Ways.workMark(it.value)
  const lists = [req.items, req.promptItems, ...(req.extra?.parts || []).flatMap((p) => [p.items, p.promptItems])]
  for (const list of lists) {
    for (const it of list || []) if (it.kind === 'figure' && !it.png) it.png = await FigureUi.toPng(it.value, 1.5).catch(() => null) || undefined
  }
  return req
}
document.addEventListener('click', (e) => {
  const img = e.target.closest?.('.editor-host img')
  const editor = img && isPicture(img.getAttribute('src')) && img.closest('.rich-text-editor')
  if (editor) return caretBeside(img, editor) // the words for a picture stand where the caret is
  if (!img || !Figure.isFigureSrc(img.getAttribute('src')) || img.closest('.math-editor-wrapper')) return
  e.preventDefault()
  editFigure(img)
}, true)
// Ctrl/⌘+F: a figure, Ctrl/⌘+G: a graph, anywhere on a task's page. Elsewhere the keys stay the browser's.
document.addEventListener('keydown', (e) => {
  const key = e.key?.toLowerCase()
  if ((key !== 'f' && key !== 'g') || !(isMac() ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey) || e.altKey || e.shiftKey) return
  if (!state.current || state.view !== 'task' || !ribbonHost() || (docOpen() && !caretInEditor())) return
  e.preventDefault()
  e.stopPropagation()
  // behind an open window (⌘K, a builder, a dialog) nothing new opens
  if (e.repeat || palette.isOpen() || [...document.querySelectorAll('[aria-modal="true"]')].some((d) => d.checkVisibility({ visibilityProperty: true }))) return
  insertFigure(null, key === 'g' ? GraphUi : FigureUi)
}, true)
function watchCodeFormulas() {
  const soon = (e) => {
    if (!e.target?.closest?.('.editor-host .math-editor')) return
    requestAnimationFrame(markCodeFormulas)
    setTimeout(markCodeFormulas, 80)
  }
  document.addEventListener('focusin', soon)
  document.addEventListener('input', soon)
  document.addEventListener('paste', pasteArray, true)
  bindPictures()
}
// the LaTeX of the whole answer in a column beside the editor (public/writing.js)
const SOURCE_SIDE_KEY = 'desq-source-side'
// Until somebody has pressed the switch ('1' or '0' is their own choice) it is shown wherever the two fit side by side.
let sourceFits = false
const sourceSideOn = () => (pref(SOURCE_SIDE_KEY) ? pref(SOURCE_SIDE_KEY) === '1' : sourceFits)
function fitSource() {
  const w = $('#editor-view').clientWidth
  if (!w) return // no task is open: as it was
  const fits = !isPhone() && w >= TexSource.sideRoom(document)
  if (fits === sourceFits) return
  sourceFits = fits
  if (!pref(SOURCE_SIDE_KEY)) showFormulaParts()
}
if (typeof ResizeObserver === 'function') new ResizeObserver(fitSource).observe($('#editor-view'))
function showFormulaParts() {
  document.documentElement.classList.toggle('dq-math-bar', mathBarOn())
  document.documentElement.classList.toggle('dq-latex-source', latexSourceOn())
  document.documentElement.classList.toggle('dq-source-side', sourceSideOn())
  document.querySelectorAll('.source-toggle').forEach((b) => b.setAttribute('aria-pressed', String(sourceSideOn())))
  document.dispatchEvent(new Event('dq-source-side'))
  Arrange.refresh()
}
// Two columns need room. When the page's column is short of it, the sidebar is folded away while the LaTeX is
// shown and comes back when it is hidden again (only if this folded it, and it was not opened in between).
const SOURCE_ROOM = 1180
const SOURCE_FOLDED_KEY = 'desq-source-folded'
function setSourceSide(on) {
  const folded = pref(SOURCE_FOLDED_KEY) === '1'
  const closed = document.body.classList.contains('sidebar-collapsed')
  let fold = folded
  if (!isPhone()) {
    if (on && !closed && $('#main').clientWidth < SOURCE_ROOM) {
      setSidebar(false)
      fold = true
    } else if (!on && folded) {
      if (closed) setSidebar(true)
      fold = false
    }
  }
  try {
    localStorage.setItem(SOURCE_SIDE_KEY, on ? '1' : '0')
    localStorage.setItem(SOURCE_FOLDED_KEY, fold ? '1' : '0')
  } catch {}
  showFormulaParts()
}
function setFormulaPart(key, on) {
  try {
    localStorage.setItem(key, on ? '1' : '0')
  } catch {}
  showFormulaParts()
  const what = key === MATH_BAR_KEY ? 'Formula templates' : 'LaTeX source'
  toast(`${what} ${on ? 'shown in formulas' : 'hidden'}. ${modKey()}+K switches it back.`)
}

// ---- undo toast
let toastTimer = null
let toastUndo = null
// open: the whole toast is a button that runs it (a grading that finished on another task opens that task)
function toast(message, undo, { open } = {}) {
  const el = $('#toast')
  endNewTaskOffer({ hide: false })
  noteTurn++
  el.classList.remove('toast-add', 'is-done', 'is-fail')
  clearTimeout(toastTimer)
  toastUndo = undo || null
  el.innerHTML = open
    ? `<button type="button" class="toast-open"><span>${esc(message)}</span><span class="toast-go">Open</span></button>`
    : `<span>${esc(message)}</span>${undo ? '<button type="button" id="toast-undo">Undo</button>' : ''}`
  el.classList.remove('hidden')
  if (undo) $('#toast-undo').onclick = runToastUndo
  if (open)
    el.querySelector('.toast-open').onclick = () => {
      clearTimeout(toastTimer)
      el.classList.add('hidden')
      open()
    }
  toastTimer = setTimeout(() => {
    el.classList.add('hidden')
    toastUndo = null
  }, open ? 15000 : 9000)
}
async function runToastUndo() {
  const undo = toastUndo
  toastUndo = null
  $('#toast').classList.add('hidden')
  if (!undo) return
  try {
    await undo()
  } catch (e) {
    toast('Could not undo: ' + e.message)
  }
}
// ---- tasks being added
// One note from start to end: a ring with the count, then a green tick, or a red mark that says how many came and offers
// to try again. The end is shown even if another toast took its place.
const whyNot = (e) => (e instanceof TypeError ? 'no connection to the server' : e.message)
const NOTE_MIN_MS = 480 // a very quick add still shows that something happened
let noteTurn = 0
const NOTE_MARK = '<span class="ta-mark" aria-hidden="true"><i class="ta-ring"></i><i class="ta-disc"></i><span class="ta-tick"><svg viewBox="0 0 16 16"><path d="M3.8 8.4 6.8 11.3 12.2 5.2"/></svg></span><svg class="ta-bang" viewBox="0 0 16 16"><path d="M8 4v4.8M8 11.8v.1"/></svg></span>'
function addNote(label, total = 0) {
  const el = $('#toast')
  const from = performance.now()
  let turn = 0
  const build = (text) => {
    toast(text)
    clearTimeout(toastTimer)
    turn = noteTurn
    el.classList.add('toast-add')
    el.innerHTML = `${NOTE_MARK}<span class="ta-text">${esc(text)}</span><span class="ta-count num" aria-hidden="true"></span><i class="ta-bar" aria-hidden="true"></i>`
  }
  if (label) build(label)
  const step = (made) => {
    if (turn !== noteTurn || !total) return
    el.querySelector('.ta-count').textContent = `${made}/${total}`
    el.querySelector('.ta-bar').style.transform = `scaleX(${made / total})`
  }
  if (label) step(0)
  const end = (cls, text, { undo, again, ms }) => {
    const show = () => {
      if (!turn || turn !== noteTurn) build(text)
      else el.querySelector('.ta-text').textContent = text
      el.classList.add(cls)
      el.querySelector('.ta-count').remove()
      if (undo || again) {
        toastUndo = undo || null
        el.insertAdjacentHTML('beforeend', undo ? '<button type="button" id="toast-undo">Undo</button>' : '<button type="button" class="ta-again">Try again</button>')
        el.querySelector('button').onclick = undo ? runToastUndo : () => {
          el.classList.add('hidden')
          again()
        }
      }
      toastTimer = setTimeout(() => {
        el.classList.add('hidden')
        toastUndo = null
      }, ms)
    }
    const wait = turn && turn === noteTurn ? NOTE_MIN_MS - (performance.now() - from) : 0
    if (wait > 0) setTimeout(show, wait)
    else show()
  }
  return {
    step,
    done: (text, { undo } = {}) => end('is-done', text, { undo, ms: undo ? 9000 : 6000 }),
    fail: (text, again) => end('is-fail', text, { again, ms: 20000 }),
  }
}
// the new tasks light up once where they now are: their rows in the set and the side panel, their set in the lobby
function showArrived(ids) {
  const fresh = new Set(ids)
  const sets = new Set(ids.map((id) => rowOf(id)?.setId).filter(Boolean))
  const all = (sel, is) => [...document.querySelectorAll(sel)].filter(is)
  // in the side panel a folded branch stands for what is in it: the task, else its set, else its topic, else its lobby
  const keys = state.sets.filter((s) => sets.has(s.id) && s.lobby).map((s) => `${s.lobby}/${s.topic}`)
  const side = [
    () => all('#task-list li[data-id]', (el) => fresh.has(el.dataset.id)),
    () => all('#task-list li[data-set]', (el) => sets.has(el.dataset.set)),
    () => all('#task-list li.topic-node', (el) => keys.includes(el.dataset.lobbyNode)),
    () => all('#task-list li.lobby-node', (el) => keys.some((k) => k.startsWith(el.dataset.lobbyNode + '/'))),
  ].reduce((found, look) => (found.length ? found : look()), [])
  const places = [
    ...all('#set-rows tr[data-id]', (el) => fresh.has(el.dataset.id)),
    ...all('#lobby-view .lcell[data-lopen], #lobby-view .lvset [data-lopen]', (el) => sets.has(el.dataset.lopen)).map((el) => el.closest('.lvset') || el),
    ...side,
  ]
  places.forEach((el, i) => {
    const wash = document.createElement('i')
    wash.className = 'came'
    wash.setAttribute('aria-hidden', 'true')
    wash.style.animationDelay = `${Math.min(i, 8) * 60}ms`
    wash.onanimationend = () => wash.remove()
    ;(el.matches('tr') ? el.lastElementChild : el).append(wash)
  })
}
// Tasks that came from outside this page (Claude through the connector, the Inbox in Drive, another device) are told
// when the person is back on it: the list is asked quietly, and the page is drawn again only if there is something new.
const knownIds = () => new Set([...state.tasks, ...(state.ways || [])].map((t) => t.id))
function tellArrivals(had) {
  const fresh = state.tasks.filter((t) => !had.has(t.id) && t.id !== state.current?.id).map((t) => t.id)
  if (!fresh.length) return
  addNote('').done(`${plural(fresh.length, 'new task', 'new tasks')} in your notebook.`)
  showArrived(fresh)
}
const ARRIVALS_EVERY_MS = 15000
let arrivalsAt = 0
async function lookForArrivals() {
  if (document.visibilityState !== 'visible' || !state.signedIn || store === browserStore || lobbyAdding || copying || !loadShown) return
  if (Date.now() - arrivalsAt < ARRIVALS_EVERY_MS) return
  arrivalsAt = Date.now()
  const had = knownIds()
  const list = await store.list().catch(() => null)
  const here = knownIds() // one made on this page meanwhile is no news
  if (!list || lobbyAdding || copying || !list.some((t) => !had.has(t.id) && !here.has(t.id))) return
  await loadTasks()
  tellArrivals(here)
}
document.addEventListener('visibilitychange', () => lookForArrivals().catch(() => {}))
window.addEventListener('focus', () => lookForArrivals().catch(() => {}))
// The share of the points that opens the full grading can change in the owner's console while this page is open
let lockSeen = 0
async function freshLock() {
  if (document.hidden || state.sample || state.config?.lock == null || Date.now() - lockSeen < 5000) return
  lockSeen = Date.now()
  const { lock } = await api('GET', '/api/lock')
  if (lock === state.config.lock) return
  state.config.lock = lock
  if (state.current) renderGuidelinesLock(state.current)
  if (gradeUi.entry && $('#tab-grade .gv')) renderGrade(gradeUi.entry, { step: gradeUi.step, found: gradeUi.found, open: gradeUi.open })
}
document.addEventListener('visibilitychange', () => freshLock().catch(() => {}))
window.addEventListener('focus', () => freshLock().catch(() => {}))
// Academy on another device may have gone on since
document.addEventListener('visibilitychange', () => !document.hidden && state.view === 'academy' && academy.pull())

// ---- a new task, taken back
// Right after New task a note offers to undo it (or Ctrl+Z). It goes with the first thing written, so it never takes
// away anything a person wrote.
const NEW_TASK_OFFER_MS = 6000
let newTaskOffer = null // { id, clock }
function offerNewTaskUndo(id) {
  toast('')
  clearTimeout(toastTimer)
  const el = $('#toast')
  el.classList.add('toast-new')
  el.innerHTML = `<button type="button" class="tn-undo">${ic('revert')}<span>Undo new task</span><span class="tn-key" aria-hidden="true">${isMac() ? '⌘Z' : 'Ctrl+Z'}</span></button><button type="button" class="tn-x" aria-label="Dismiss">${ic('close')}</button><i class="tn-time" aria-hidden="true"></i>`
  el.querySelector('.tn-undo').onclick = undoNewTask
  el.querySelector('.tn-x').onclick = () => endNewTaskOffer()
  // the thin line is the clock itself: what it shows and when the offer ends cannot drift apart. It waits under the pointer.
  const clock = el.querySelector('.tn-time').animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: NEW_TASK_OFFER_MS, fill: 'forwards' })
  clock.onfinish = () => endNewTaskOffer()
  el.onpointerenter = (e) => e.pointerType === 'mouse' && clock.pause()
  el.onpointerleave = () => clock.playState === 'paused' && clock.play()
  newTaskOffer = { id, clock }
}
function endNewTaskOffer({ hide = true } = {}) {
  const el = $('#toast')
  if (newTaskOffer) {
    newTaskOffer.clock.onfinish = null
    newTaskOffer.clock.pause()
    newTaskOffer = null
    el.onpointerenter = el.onpointerleave = null
    if (hide) el.classList.add('hidden')
  }
  // while it fades out it keeps its look; the next toast starts clean
  if (!hide) el.classList.remove('toast-new')
}
async function undoNewTask() {
  const id = newTaskOffer?.id
  if (!id) return
  collectEditors() // something typed a moment ago ends the offer here
  if (newTaskOffer?.id !== id || state.current?.id !== id || state.dirty) return
  endNewTaskOffer()
  // out of the lists at once, and back to where New task was pressed; the server hears of it behind the scenes
  state.tasks = state.tasks.filter((t) => t.id !== id)
  for (const s of state.sets) if (s.taskIds?.includes(id)) s.taskIds = s.taskIds.filter((x) => x !== id)
  history.back()
  try {
    await store.remove(id)
    driveChanged()
  } catch (e) {
    toast('Could not remove the new task: ' + e.message)
  }
  loadTasks().catch(() => {})
}
// before the editors and their own Ctrl+Z see the key
window.addEventListener('keydown', (e) => {
  if (!newTaskOffer || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'z') return
  if (typing(e.target) && !e.target.closest('#editor-view')) return // the search field and the palette keep theirs
  e.preventDefault()
  e.stopImmediatePropagation()
  undoNewTask()
}, true)
document.addEventListener('input', (e) => newTaskOffer && e.target.closest?.('#editor-view') && endNewTaskOffer(), true)

const typing = (el) => Boolean(el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.closest?.('[contenteditable="true"]')))

// ---------------------------------------------------------------- editors
// what a screen reader calls each editor
function editorLabel(hostId) {
  if (hostId === 'prompt-host') return 'Task statement'
  if (hostId === 'prompt-fi-host') return 'Task statement in Finnish'
  if (hostId === 'answer-host') return 'Your answer'
  const m = /^part-(.+)-(en|fi|answer)$/.exec(hostId)
  const p = m && state.parts?.find((x) => x.id === m[1])
  if (p) return `Part ${p.label}) ${m[2] === 'answer' ? 'answer' : m[2] === 'fi' ? 'statement in Finnish' : 'statement'}`
  return 'Editor'
}
// the editor handed over fewer formulas than it shows, twice: that version is not taken, and the page says so
let formulaWarnAt = 0
function formulasNotSaved(name) {
  $('#save-state').textContent = 'Formulas not saved: see the message'
  if (Date.now() - formulaWarnAt < 15000) return
  formulaWarnAt = Date.now()
  toast(`${name}: the editor left out formulas that are on screen, so this change was not saved. Type a character at the start of the line with the formula, or reload the page; the last saved version is in Versions.`)
}
// The editor package hands its text over in a timer after each key, so leaving a task at once would drop the last word.
// Whoever takes the text first asks every editor that has seen a key since then.
const editors = new Set()
function collectEditors({ typing } = {}) {
  for (const ed of editors) {
    if (!ed.container.isConnected) continue
    if (!typing) ed.flush?.() // what was typed in the LaTeX beside it
    if (!ed.pending) continue
    ed.pending = false
    const later = []
    const real = window.setTimeout
    window.setTimeout = (fn, ms, ...a) => (ms || typeof fn !== 'function' ? real(fn, ms, ...a) : (later.push(() => fn(...a)), 0))
    try {
      ed.again()
    } finally {
      window.setTimeout = real
    }
    for (const fn of later) fn()
    ed.pending = false
  }
  withoutOld()
}
// The editors that are no longer on the page are taken down (server/vendor-notice.js keeps their React root), or each task
// opened would leave three behind, all of them listening to every key.
let sweepT = 0
function sweepEditors() {
  clearTimeout(sweepT)
  sweepT = setTimeout(() => {
    for (const ed of editors) {
      if (ed.container.isConnected) continue
      editors.delete(ed)
      try {
        ed.container.dqRoot?.unmount()
      } catch (e) {
        console.error('editor', e)
      }
    }
  }, 300)
}
function mountEditor(hostId, initialValue, onChange) {
  const host = document.getElementById(hostId)
  host.innerHTML = ''
  sweepEditors()
  const container = document.createElement('div')
  host.appendChild(container)
  const name = editorLabel(hostId)
  const label = () => {
    const el = container.querySelector('.rich-text-editor')
    el?.setAttribute('aria-label', name)
    return Boolean(el)
  }
  queueMicrotask(() => whenDrawn(container, label))
  queueMicrotask(() => whenDrawn(container, () => watchToolbar(container)))
  // No <span> stays in an editor, and nothing is taken from the editor that holds fewer formulas than it shows
  // (public/answer.js has the reason: the editor package loses the formulas of a span when it hands the answer over).
  const field = () => container.querySelector('.rich-text-editor')
  let composing = false
  let retried = false
  const tidy = () => {
    const el = field()
    return el && !composing ? Answer.unwrapSpans(el, getSelection()) : 0
  }
  const again = () => field()?.dispatchEvent(new InputEvent('input', { bubbles: true }))
  new MutationObserver(tidy).observe(container, { childList: true, subtree: true })
  const mine = { container, again, pending: false }
  editors.add(mine)
  container.addEventListener('input', () => (mine.pending = true), true)
  container.addEventListener('compositionstart', () => (composing = true))
  container.addEventListener('compositionend', () => {
    composing = false
    if (tidy()) again()
  })
  const guarded = (a) => {
    // a handover that comes after another task took this one's place must not land in that task
    if (!container.isConnected) return
    mine.pending = false
    const el = field()
    if (el && Answer.formulaCount(a.answerHtml) < Answer.editorFormulaCount(el)) {
      if (composing) return // handed over again when the composition ends
      if (!retried) {
        retried = true
        tidy()
        return again()
      }
      return formulasNotSaved(name)
    }
    retried = false
    onChange({ ...a, answerHtml: Calc.withoutEmpty(a.answerHtml) })
  }
  // Tab centers the line the caret is on (public/display.js)
  Display.attach(container, { step: () => EditHistory.historyFor(container)?.solo() })
  let editor = null
  // the LaTeX of this answer in a column beside it, to read and to write in, when that view is on (public/texsource.js)
  if (hostId === 'answer-host' || hostId.endsWith('-answer'))
    mine.flush = TexSource.attachSource(container, host, { src: (tex) => `${BASE}/math.svg?latex=${encodeURIComponent(tex)}`, handle: () => editor?.current, again, two: doubleSpaceOn }).flush
  Writing.attachCaretLine(container, host)
  // Desq's own undo/redo, select-all and copy (public/edithistory.js): the package's history is not used
  EditHistory.attach(container, () => editor?.current, { onRestore: () => (keepCaretInView(), followIn(60)) })
  return (editor = window.makeRichText({
    container,
    // the editor shows its initial value as HTML: only Desq's own tags and attributes go in (sanitize.js)
    initialValue: Answer.flattenSpans(sanitizeHtml(initialValue || '')),
    baseUrl: BASE,
    language: 'FI',
    allowedFileTypes: ['image/png', 'image/jpeg', 'image/gif'],
    // keep formulas and our own pasted images, also under a path prefix such as /desq
    invalidImageSelector: 'img:not(img[src^="data"], img[src*="/math.svg?latex="], img[src*="/images/"], img[src*="/figure.svg?f="])',
    onValueChange: guarded,
    getPasteSource: async (file) => (await Pictures.store(file)).src, // pastes come through addPictures; this is what is left
  }))
}

// The symbol toolbar is pinned under the header while an editor has the focus. Its height is published as --rte-tb-h,
// and its formula button gets an English name (the package speaks Finnish and Swedish).
const touchOnly = () => matchMedia('(hover: none) and (pointer: coarse)').matches
const formulaKeyHint = () => (touchOnly() ? 'Formulas: Σ Formula in the bar at the top.' : doubleSpaceOn() ? 'Formulas: two spaces, or Ctrl+E' : 'Formulas: Ctrl+E')
const answerHint = () =>
  touchOnly() ? 'To add a formula, tap Σ Formula in the bar that opens at the top. Write one step per formula so each step can be checked.'
  : `${doubleSpaceOn() ? 'Two spaces open a formula and close it again (Ctrl+E works too).' : 'Ctrl+E opens a formula and closes it again.'} Tab centers a line, and moves a figure to the middle, then beside your steps. Write one step per formula so each step can be checked.`
// the same as a quiet line of keys (the sentence stays as its tooltip and for screen readers)
const answerKeys = () =>
  touchOnly() ? esc(answerHint())
  : `${doubleSpaceOn() ? '<kbd>Space</kbd><kbd>Space</kbd>' : '<kbd>Ctrl</kbd><kbd>E</kbd>'} formula<i></i><kbd>Tab</kbd> center<i></i>${state.current && liveOn() && calcRule() === 'on' ? '<kbd>=</kbd> result<i></i>' : ''}<kbd>${esc(modKey())}</kbd><kbd>K</kbd> more`
const showAnswerKeys = () => {
  const keys = answerKeys()
  const el = $('#answer-hint')
  if (el.dataset.keys !== keys) el.innerHTML = el.dataset.keys = keys
  showTools()
}
// The buttons stay in their places where the task is solved without them, only dimmed: pressed, they say why. In Details
// the creator chooses, and sees what the task gets when nothing is chosen.
function showTools() {
  if (!state.current) return
  const rule = calcRule()
  followFloat()
  for (const b of document.querySelectorAll('.ribbon :is([data-rb="calc"], [data-rb="graph"], [data-rb="space"], [data-rb="sheet"])')) {
    const off = rule === 'locked' || (rule === 'off' && b.dataset.rb !== 'calc' && !(b.dataset.rb === 'graph' && graphRule() !== 'off')) // the calculator is a plain one there
    off ? b.setAttribute('aria-disabled', 'true') : b.removeAttribute('aria-disabled')
    if (b.dataset.rb !== 'calc') continue
    b.dataset.cas ||= b.title
    const title = rule === 'off' ? 'A calculator that gives decimals (Ctrl+Enter)' : b.dataset.cas
    if (b.dataset.says !== title) b.title = b.dataset.says = title
  }
  $('#task-tools').closest('label').hidden = docOpen() || $('#subject').value === 'Physics'
}
const toolbarEl = () => [...document.querySelectorAll('.rich-text-editor-toolbar-root [data-testid="toolbar"]')].find((el) => !el.closest('.dq-tb-hold') && el.getBoundingClientRect().height > 0)
let toolbarH = 0
// the bar's height the last time one was on screen (holdToolbar copies only a bar that was seen)
let lastBarH = 0
let barGoneTimer = 0
function publishToolbar() {
  const h = Math.round(toolbarEl()?.getBoundingClientRect().height || 0)
  if (h) lastBarH = h
  // The bar goes for a frame or two when the focus moves into a formula. Only one still gone a moment later gives its
  // room back, counted from when it went.
  if (!h && toolbarH) {
    if (!barGoneTimer) barGoneTimer = setTimeout(publishGone, 140)
    return
  }
  clearTimeout(barGoneTimer)
  barGoneTimer = 0
  if (h === toolbarH) return
  showToolbarHeight(h)
}
function publishGone() {
  barGoneTimer = 0
  if (!Math.round(toolbarEl()?.getBoundingClientRect().height || 0)) showToolbarHeight(0)
}
function showToolbarHeight(h) {
  if (!toolbarH) lastTop = scroller().scrollTop
  toolbarH = h
  for (const el of [$('#main'), $('#pic-dock')]) el?.style.setProperty('--rte-tb-h', h + 'px')
  if (h) keepCaretInView()
  else dropToolbarRoom()
}
// The bar is drawn over the page, which never moves for it: making room and scrolling by as much did not cancel out in
// every browser. Only at the very top, when someone scrolls further up, the page slides down by the bar's height
// (--rte-tb-room). That room never goes while the pointer is held down, or a click would land elsewhere.
let toolbarRoom = 0
let roomTimer = 0
let pointerDown = false
document.addEventListener('pointerdown', () => (pointerDown = true), true)
for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, () => (pointerDown = false), true)
function setToolbarRoom(px) {
  toolbarRoom = px
  $('#ribbon').style.setProperty('--rte-tb-room', px + 'px') // on <html> it would style the whole page again
}
function slideToolbarRoom(px) {
  clearTimeout(roomTimer)
  const root = document.documentElement
  root.classList.add('dq-room-moving')
  setToolbarRoom(px)
  roomTimer = setTimeout(() => root.classList.remove('dq-room-moving'), 240)
}
function openToolbarRoom() {
  if (toolbarH > toolbarRoom && scroller().scrollTop <= 0 && !$('#editor-view').classList.contains('hidden')) slideToolbarRoom(toolbarH)
}
function dropToolbarRoom() {
  if (toolbarH || !toolbarRoom) return
  clearTimeout(roomTimer)
  document.documentElement.classList.remove('dq-room-moving')
  if ($('#editor-view').classList.contains('hidden')) return setToolbarRoom(0)
  // the part of the room that is scrolled out of sight goes unseen, the rest closes with a short slide
  const box = scroller()
  const top = box.scrollTop
  const back = Math.min(Math.max(top, 0), toolbarRoom)
  if (back) {
    setToolbarRoom(toolbarRoom - back)
    box.scrollTop = top - back
  }
  if (toolbarRoom) roomTimer = setTimeout(closeToolbarRoom, 260)
}
function closeToolbarRoom() {
  if (toolbarH) return
  if (pointerDown) return (roomTimer = setTimeout(closeToolbarRoom, 120))
  slideToolbarRoom(0)
}
// scrolling up at the top of the page, or arriving there: the wheel, a finger, the scrollbar or the keys
let lastTop = 0
let fingerY = 0
document.addEventListener('scroll', (e) => {
  if (!toolbarH) return // asking a place while the page scrolls styles it once more in that frame
  const box = scroller()
  if (e.target !== box && !(e.target === document && box === document.scrollingElement)) return
  const top = box.scrollTop
  if (top <= 0 && top < lastTop) openToolbarRoom()
  lastTop = top
}, { capture: true, passive: true })
document.addEventListener('wheel', (e) => toolbarH && e.deltaY < 0 && $('#main').contains(e.target) && openToolbarRoom(), { capture: true, passive: true })
document.addEventListener('touchstart', (e) => (fingerY = e.touches[0].clientY), { capture: true, passive: true })
document.addEventListener('touchmove', (e) => toolbarH && e.touches[0].clientY > fingerY + 6 && $('#main').contains(e.target) && openToolbarRoom(), { capture: true, passive: true })
const toolbarSize = typeof ResizeObserver === 'function' ? new ResizeObserver(publishToolbar) : null
// the bar's sides are the page column's (style.css --bar-l, --bar-r), measured, since the panels beside the
// column can be any width (Arrange, Assembly's own rail). They stand on the bars: on <html> they would style the page again.
const barSides = { l: '', r: '' }
function seatBar(root) {
  if (!barSides.l) return
  root.style.setProperty('--bar-l', barSides.l)
  root.style.setProperty('--bar-r', barSides.r)
}
function placeBar() {
  const m = document.getElementById('main')
  const r = m?.getBoundingClientRect()
  if (!r?.width) return
  const l = Math.round(r.left + m.clientLeft) + 'px'
  const right = Math.max(0, Math.round(document.documentElement.clientWidth - (r.left + m.clientLeft + m.clientWidth))) + 'px'
  if (l === barSides.l && right === barSides.r) return
  Object.assign(barSides, { l, r: right })
  document.querySelectorAll('.rich-text-editor-toolbar-root').forEach(seatBar)
}
if (typeof ResizeObserver === 'function' && document.getElementById('main')) new ResizeObserver(placeBar).observe(document.getElementById('main'))
addEventListener('resize', placeBar)
// The editor package draws itself a moment after it is made, later on a slow or busy device. fn answers false until
// what it needs is there, and is asked again at each change until then.
function whenDrawn(container, fn) {
  if (fn()) return
  const mo = new MutationObserver(() => fn() && mo.disconnect())
  mo.observe(container, { childList: true, subtree: true })
}
function watchToolbar(container) {
  const root = container.querySelector('.rich-text-editor-toolbar-root')
  if (!root) return false
  seatBar(root)
  const fix = () => {
    for (const b of root.querySelectorAll('button')) {
      for (const n of b.childNodes) if (n.nodeType === 3 && n.nodeValue.trim() === 'Lisää kaava') n.nodeValue = 'Formula'
      if (/Formula$/.test(b.textContent) && !b.title) b.title = 'Add a formula (two spaces, or Ctrl+E)'
    }
    root.querySelectorAll('[data-testid="toolbar"]').forEach((tb) => {
      toolbarSize?.observe(tb)
      barMotion?.observe(tb)
    })
    // each symbol group's number of columns, for the layout that narrows the keys (style.css)
    root.querySelectorAll('[data-testid="toolbar"] > div:nth-child(2) > [cols]').forEach((g) => g.style.setProperty('--n', g.getAttribute('cols')))
    publishToolbar()
  }
  new MutationObserver((records) => {
    holdToolbar(root, records)
    fix()
  }).observe(root, { childList: true, subtree: true })
  // showing or hiding the three more rows of symbols: the rows that go fold away under the bar's edge
  root.addEventListener('click', (e) => {
    const toggle = e.target.closest?.('[data-testid="toggle-all-special-characters"]')
    const bar = toggle?.closest('[data-testid="toolbar"]')
    if (bar && !bar.closest('.dq-tb-hold')) foldBar(root, bar)
  }, true)
  fix()
  return true
}
// When the focus moves between text and formula, the package removes its bar and adds a new one some frames later. A still
// copy stands in until then; if no new bar comes, the copy fades out.
function holdToolbar(root, records) {
  const came = records.some((r) => [...r.addedNodes].some((n) => n.nodeType === 1 && !n.classList.contains('dq-tb-hold') && (n.matches('[data-testid="toolbar"]') || n.querySelector('[data-testid="toolbar"]'))))
  if (came) {
    const holds = [...root.querySelectorAll('.dq-tb-hold')]
    // no copy: the bar comes where there was none, and glides in as one piece
    if (!holds.length) {
      const bar = root.querySelector('[data-testid="toolbar"]')
      if (bar && motionOk()) {
        barH.set(bar, bar.getBoundingClientRect().height)
        snap(bar)
        born.set(bar, performance.now())
        bar.animate([{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' })
      }
      return
    }
    // The copy stays until the new bar is drawn, a frame later. Then the difference in height unfolds instead of jumping.
    const fresh = root.querySelector('[data-testid="toolbar"]:not(.dq-tb-hold, .dq-tb-hold *)')
    const holdH = barOf(holds[holds.length - 1])?.getBoundingClientRect().height
    if (fresh && holdH && motionOk()) fresh.style.clipPath = `inset(0 0 calc(100% - ${Math.round(holdH)}px) 0)`
    let frames = 0
    const done = () => {
      if (++frames < 4) return requestAnimationFrame(done)
      const bar = toolbarEl()
      const hold = barOf(holds.find((g) => g.isConnected))
      const from = hold?.getBoundingClientRect().height || 0
      const to = bar?.getBoundingClientRect().height || 0
      if (bar) {
        bar.style.removeProperty('clip-path')
        barH.set(bar, to)
        snap(bar)
      }
      if (bar && hold && motionOk() && from - to > 2) return retract(hold, from, to, () => holds.forEach((g) => g.remove()))
      holds.forEach((g) => g.remove())
      if (bar && motionOk() && to - from > 2 && from) unfold(bar, from, to)
    }
    return requestAnimationFrame(done)
  }
  for (const r of records)
    for (const n of r.removedNodes) {
      if (n.nodeType !== 1 || n.classList.contains('dq-tb-hold') || !r.target.isConnected) continue
      const bar = n.matches('[data-testid="toolbar"]') ? n : n.querySelector('[data-testid="toolbar"]')
      if (!bar || !lastBarH) continue
      root.querySelectorAll('.dq-tb-hold').forEach((g) => g.remove())
      const hold = n.cloneNode(true)
      hold.classList.add('dq-tb-hold')
      hold.setAttribute('aria-hidden', 'true')
      hold.inert = true
      r.target.appendChild(hold)
      const fade = () => {
        if (!hold.isConnected) return
        if (!hold.animate || still()) return hold.remove()
        hold.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, easing: 'ease-out', fill: 'forwards' }).finished.then(() => hold.remove(), () => hold.remove())
      }
      setTimeout(fade, 160)
    }
}
// The bar changing height in place (the formula row, more symbol rows): growing, its new part unfolds from under
// the old edge; folding, a still copy of the taller bar draws its edge back up over the shorter one.
const motionOk = () => !still() && typeof Element.prototype.animate === 'function'
const barH = new WeakMap()
// a still copy of each bar as it last looked, ready to stand in for it when it gets shorter at once
const snaps = new WeakMap()
const born = new WeakMap()
function snap(bar) {
  const c = bar.cloneNode(true)
  c.style.removeProperty('clip-path')
  c.classList.add('dq-tb-hold')
  c.setAttribute('aria-hidden', 'true')
  c.inert = true
  snaps.set(bar, c)
}
const barOf = (g) => (!g ? null : g.matches('[data-testid="toolbar"]') ? g : g.querySelector('[data-testid="toolbar"]'))
const FOLD = { duration: 240, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' }
const edgeStops = new WeakMap()
// a cut's corners are plain arcs, the bar's own may be softer ones (corners.css --rk): the arc that looks the same
const ROUND = 'calc(var(--r-card) / var(--rk) * 1.125)'
// Cutting the bar at its edge cuts its shadow too, so a plate with only the shadow moves along with the edge. Both follow
// one value (--dq-edge, polish.css): as two animations they could start a frame apart.
function moveEdge(bar, from, to, then) {
  const root = bar.closest('.rich-text-editor-toolbar-root')
  if (!root) return then?.()
  edgeStops.get(root)?.()
  const cs = getComputedStyle(bar)
  const r = bar.getBoundingClientRect()
  const plate = document.createElement('div')
  plate.className = 'dq-tb-shade'
  plate.setAttribute('aria-hidden', 'true')
  const low = Math.min(from, to)
  Object.assign(plate.style, { top: `calc(${r.top - low}px + var(--dq-edge))`, left: r.left + 'px', width: r.width + 'px', height: low + 'px', boxShadow: cs.boxShadow, zIndex: cs.zIndex })
  root.prepend(plate)
  // a copy that folds away lies over the lower bar, whose own shadow would show at the end of the way from the start
  const under = bar.closest('.dq-tb-hold') && root.querySelector('[data-testid="toolbar"]:not(.dq-tb-hold, .dq-tb-hold *)')
  const cut = [bar, under].filter(Boolean)
  bar.style.clipPath = `inset(0 0 calc(${Math.max(from, to)}px - var(--dq-edge)) 0 round 0 0 ${ROUND} ${ROUND})`
  if (under) under.style.clipPath = `inset(0 round 0 0 ${ROUND} ${ROUND})`
  const run = root.animate([{ '--dq-edge': from + 'px' }, { '--dq-edge': to + 'px' }], { ...FOLD, fill: 'forwards' })
  const stop = () => {
    if (edgeStops.get(root) !== stop) return
    edgeStops.delete(root)
    plate.remove()
    for (const b of cut) b.style.removeProperty('clip-path')
    then?.()
    run.cancel()
  }
  edgeStops.set(root, stop)
  run.finished.then(stop, stop)
}
const unfold = (bar, from, to) => moveEdge(bar, from, to)
const retract = (copy, from, to, then) => moveEdge(copy, from, to, then)
const barMotion = typeof ResizeObserver === 'function' ? new ResizeObserver((entries) => {
  for (const { target: bar } of entries) {
    if (bar.closest('.dq-tb-hold') || !bar.isConnected) continue
    const to = bar.getBoundingClientRect().height
    const from = barH.get(bar)
    barH.set(bar, to)
    const root = bar.closest('.rich-text-editor-toolbar-root')
    const was = snaps.get(bar)
    snap(bar)
    // a bar under a copy is handled when the copy goes (holdToolbar, foldBar)
    if (!from || !to || Math.abs(to - from) <= 2 || !root || root.querySelector('.dq-tb-hold') || !motionOk()) continue
    // a bar that has just come is still settling its own layout: nothing to fold
    if (performance.now() - (born.get(bar) || 0) < 400) continue
    if (to > from) unfold(bar, from, to)
    else if (was) {
      // the rows are already gone (the formula closed): the copy taken before draws its edge back up
      root.appendChild(was)
      retract(was, from, to, () => was.remove())
    }
  }
}) : null
function foldBar(root, bar) {
  if (!motionOk()) return
  const from = bar.getBoundingClientRect().height
  const holder = bar.parentElement === root ? bar : [...root.children].find((c) => c.contains(bar))
  const hold = holder.cloneNode(true)
  hold.classList.add('dq-tb-hold')
  hold.setAttribute('aria-hidden', 'true')
  hold.inert = true
  root.appendChild(hold)
  // rows that come must not show under the copy before they unfold
  bar.style.clipPath = `inset(0 0 calc(100% - ${Math.round(from)}px) 0)`
  // the editor redraws the bar on this click; one frame later its new height is known
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const to = bar.isConnected ? bar.getBoundingClientRect().height : 0
    barH.set(bar, to)
    bar.style.removeProperty('clip-path')
    if (to && from - to > 2) return retract(barOf(hold), from, to, () => hold.remove())
    hold.remove()
    if (to - from > 2) unfold(bar, from, to)
  }))
}
// the formula or the line being edited stays below the toolbar (it is drawn over the page, nothing moves down)
function keepCaretInView() {
  const tb = toolbarEl()
  if (!tb) return
  // the formula box being written in, or the LaTeX code of a formula written as code (an array)
  const code = document.activeElement?.matches?.('.editor-host .math-editor-latex-field') ? document.activeElement : null
  const field = code || document.querySelector('.editor-host .math-editor-equation-field.mq-focused')
  let rect = field?.getBoundingClientRect()
  if (!field) {
    const sel = getSelection()
    if (!sel.rangeCount || !sel.anchorNode?.parentElement?.closest('.editor-host')) return
    const rects = sel.getRangeAt(0).getClientRects()
    rect = rects[rects.length - 1] || sel.getRangeAt(0).getBoundingClientRect()
  }
  if (!rect || !rect.height) return
  const below = tb.getBoundingClientRect().bottom + 8
  if (rect.top >= below) return
  const box = scroller()
  const more = below + 8 - rect.top
  const top = box.scrollTop
  box.scrollBy({ top: -more })
  // at the top of the page there is nothing left to scroll: the page slides out from under the bar
  if (more > top) openToolbarRoom()
}
let caretFrame = 0
document.addEventListener('selectionchange', () => {
  if (!toolbarH || caretFrame) return
  caretFrame = requestAnimationFrame(() => {
    caretFrame = 0
    keepCaretInView()
  })
})

// ---------------------------------------------------------------- task view
// The open task as the server has it now: another device or a sync may have written meanwhile. Never over words that are
// not saved yet, those meet the newer text when they are saved.
async function freshenOpen() {
  const t = state.current
  if (!t || unsavedTask(t.id)) return
  const fresh = await store.get(t.id).catch(() => null)
  if (!fresh || fresh.updatedAt === t.updatedAt || state.current !== t || unsavedTask(t.id)) return
  const fields = {}
  for (const k of ['title', 'subject', 'source', 'maxPoints', 'guidelines', 'promptHtml', 'promptHtmlFi', 'answerHtml', 'answerText', 'parts']) {
    if (JSON.stringify(fresh[k] ?? null) !== JSON.stringify(t[k] ?? null)) fields[k] = fresh[k] ?? (k === 'parts' ? [] : '')
  }
  if (Object.keys(fields).length) applyToEditor(fields)
  t.updatedAt = fresh.updatedAt
}
async function openTask(id) {
  // the picked row answers at once; the task may take a moment to load
  const picked = document.querySelectorAll(`#task-list li[data-id="${id}"], #set-rows tr[data-id="${id}"], #review-list [data-id="${id}"]`)
  picked.forEach((r) => r.classList.add('opening'))
  const still = depart()
  const key = `task:${id}`
  let t
  let early = false // it was fetched before the press
  try {
    if (saves.pending.has(key)) await settleSaves()
    const wait = saves.pending.get(key)
    // fetched while the pointer was on it, unless a newer one is known by now (the open task is always asked for again)
    t = state.current?.id === id ? null : await ahead.take(id)?.catch(() => null)
    early = Boolean(t) && t.updatedAt >= (rowOf(id)?.updatedAt || '')
    if (!early) t = await store.get(id)
    // its last edit was saved while the task was on its way here: that copy may be the one from before it
    if (wait && !saves.pending.has(key)) t = await store.get(id)
  } catch (e) {
    if (still()) toast(saves.offline || e instanceof TypeError ? 'Offline: this task opens when the connection is back.' : 'Could not open the task: ' + e.message)
    return
  } finally {
    picked.forEach((r) => r.classList.remove('opening'))
  }
  if (!still()) return
  // what was typed in the task that was open while this one loaded
  captureEdits()
  if (waiting().length) pumpSaves()
  t = withUnsaved(t)
  clearHighlights()
  saveScroll()
  const again = state.view === 'task' && state.current?.id === t.id // the open task, loaded again
  if (!again) Morph.land($('#editor-view'))
  state.current = t
  state.dirty = false
  renderConflict()
  state.promptHtml = t.promptHtml || ''
  state.promptHtmlFi = t.promptHtmlFi || ''
  state.answerHtml = t.answerHtml || ''
  state.answerText = t.answerText || ''
  showView('task')
  renderSetNav()
  renderTaskSetSelect()
  // Details (subject, source, points, set, skills) is closed whenever a task is opened: the head already says what matters
  if (!again) $('#task-details').open = false
  $('#title').value = t.title || ''
  showTitles()
  $('#subject').value = t.subject || 'Mathematics (long)'
  if (spaceOf(t.subject) !== state.space) setSpace(spaceOf(t.subject))
  $('#source').value = t.source || ''
  $('#task-tools').value = toolsNow(t)
  $('#task-assigned').checked = Boolean(t.assigned)
  $('#task-training').checked = isTraining(t)
  $('#task-training').disabled = !t.training && isTraining(t) // a ready-made one has it from its file
  $('#skills').value = (t.skills || []).join(', ')
  $('#skills').placeholder = Learning.skillsOf({ packRef: t.packRef }, setOf(rowOf(t.id) || t)).join(', ') || 'e.g. quadratic-formula, discriminant'
  const link = /^https:\/\/(docs|drive)\.google\.com\//.test(t.origin?.link || '') ? t.origin.link : null
  $('#origin-link').classList.toggle('hidden', !link)
  if (link) $('#origin-link').href = link
  $('#max-points').value = t.maxPoints ?? 12
  $('#guidelines').value = t.guidelines || ''
  state.saved = { en: state.promptHtml, fi: state.promptHtmlFi }
  state.pendingFrom = null
  mountPrompt('en')
  mountPrompt('fi')
  renderLang()
  scheduleTranslate(0)
  mountAnswer()
  state.parts = t.parts?.length ? t.parts.map((p) => ({ ...p })) : null
  state.partSaved = Object.fromEntries((state.parts || []).map((p) => [p.id, { en: p.promptHtml || '', fi: p.promptHtmlFi || '' }]))
  // a task that was just made is there to be written
  const isDoc = Assembly.isDoc(t)
  setEditMode(!isDoc && (state.editNext === t.id || alwaysEdit()))
  state.editNext = null
  if (isDoc) {
    // a document is always there to be written: its title too
    $('#title').readOnly = false
    showTitles()
    $('#title').placeholder = t.deck ? 'Title of the slides' : 'Document title'
    AssemblyUi.openDoc(t)
    if (t.deck) SlidesUi.open(t)
  } else $('#title').placeholder = 'Task title, e.g. Extreme values of a cubic'
  document.querySelector('#phone-tabs [data-ptab="steps"]').textContent = isDoc ? 'Parts' : 'Steps'
  document.querySelector('#phone-tabs [data-ptab="answer"]').textContent = isDoc ? 'Page' : 'Answer'
  renderScoreLine()
  renderSteps(t.lastCheck)
  const last = (t.gradings || []).at(-1)
  const grading = gradingNow.has(t.id)
  if (grading) showGrading()
  else renderGrade(last)
  renderHistory()
  leanUi.err = {}
  setTab(last || grading || t.way ? 'grade' : 'steps')
  renderWays()
  $('#save-state').textContent = `Saved ${fmtDate(t.updatedAt)}`
  showLensButton(t)
  renderSaveState()
  setRoute(id)
  // a task opened from Review shows only "Review" until it is graded; any other way of opening it ends that
  if (state.review?.blind && state.review.blind !== id) state.review.blind = null
  applyReviewBlind()
  renderList()
  renderCrumb()
  // on a phone the task gets the screen; "Tasks" brings the list back
  if (isPhone()) setSidebar(false)
  // each task keeps its own scroll position, a task not seen yet opens at its top
  restoreScroll(id)
  followKept(state.answerHtml, ...(state.parts || []).map((p) => p.answerHtml || ''))
  const lobbyOfTask = setOf(rowOf(id))?.lobby
  if (lobbyOfTask) introFirst(lobbyOfTask)
  if (early) freshenOpen() // up to 10 s old: another device may have written since
}

function mountAnswer() {
  mountEditor('answer-host', state.answerHtml, (a) => {
    if (a.answerHtml === state.answerHtml) return
    clearStepBadges()
    writtenIn()
    state.answerHtml = a.answerHtml
    state.answerText = a.answerText
    renderGradedVersion()
    scheduleSave()
    if (docOpen()) AssemblyUi.changed()
  })
}

// ---------------------------------------------------------------- multi-part tasks: a), b), c)
// The task's statement is the shared introduction; each part has its own statement, answer and step check.
function renderParts() {
  const parts = state.parts || []
  const has = parts.length > 0
  $('#answer-block').classList.toggle('hidden', has)
  $('#prompt-title').textContent = has ? 'Introduction' : 'Task'
  $('#max-points').disabled = has || !state.edit
  $('#max-points').title = has ? 'The sum of the parts' : ''
  if (has) $('#max-points').value = Sets.partsTotal(parts)
  const fi = state.lang === 'fi'
  $('#parts').classList.toggle('drill', Boolean(state.current && Learning.isMechanical(state.current, setOfCurrent())))
  $('#parts').innerHTML = parts
    .map(
      (p) => `<section class="block part" data-part="${esc(p.id)}">
        <div class="block-head"><h2>Part ${esc(p.label)})</h2>
          <label class="hint part-points">Points<input type="number" class="part-max" min="0" max="60" value="${Number(p.maxPoints) || 0}" aria-label="Points for part ${esc(p.label)}" /></label>
          <span class="hint part-p">${Number(p.maxPoints) || 0} p</span>
          <span class="part-tools">
            <button type="button" class="btn ghost part-check">Check steps</button>
            <button type="button" class="btn ghost danger part-remove">Remove part</button>
          </span>
        </div>
        <div id="part-${p.id}-view" class="stmt-view part-view selectable"></div>
        <div id="part-${p.id}-en" class="editor-host prompt part-prompt${fi ? ' hidden' : ''}"></div>
        <div id="part-${p.id}-fi" class="editor-host prompt part-prompt${fi ? '' : ' hidden'}" lang="fi"></div>
        <h3>${state.edit ? `Answer ${esc(p.label)})` : 'Your answer'}</h3>
        <div id="part-${p.id}-answer" class="editor-host answer part-answer"></div>
      </section>`,
    )
    .join('')
  for (const p of parts) mountPart(p)
  renderStatementViews()
  $('#add-part').textContent = has ? `Add part ${Sets.PART_LABELS[parts.length] || ''})` : 'Split into parts a), b)'
  updateCheckButtons()
}
function mountPart(p, which = ['en', 'fi', 'answer']) {
  if (which.includes('en'))
    mountEditor(`part-${p.id}-en`, p.promptHtml, (a) => {
      if (a.answerHtml === p.promptHtml) return
      p.promptHtml = a.answerHtml
      p.editedSide = 'en'
      scheduleSave()
    })
  if (which.includes('fi'))
    mountEditor(`part-${p.id}-fi`, p.promptHtmlFi, (a) => {
      if (a.answerHtml === p.promptHtmlFi) return
      p.promptHtmlFi = a.answerHtml
      p.editedSide = 'fi'
      scheduleSave()
    })
  if (which.includes('answer'))
    mountEditor(`part-${p.id}-answer`, p.answerHtml, (a) => {
      if (a.answerHtml === p.answerHtml) return
      p.answerHtml = a.answerHtml
      writtenIn()
      queueMicrotask(renderGradedVersion)
      p.answerText = a.answerText
      scheduleSave()
    })
}
// ↓ on the last line of a part's answer goes on to the next part, ↑ on the first line back to the one before. Only where
// the key had nothing left to do in the answer itself: the browser has moved the caret by then, or it has not.
function stepPart(e) {
  const by = { ArrowDown: 1, ArrowUp: -1 }[e.key]
  const field = e.target.closest?.('.part-answer .rich-text-editor')
  if (!by || !field || e.target !== field || e.repeat || e.isComposing || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return
  const sel = getSelection()
  if (!sel.isCollapsed) return
  const was = [sel.anchorNode, sel.anchorOffset]
  setTimeout(() => {
    if (e.defaultPrevented || document.activeElement !== field || sel.anchorNode !== was[0] || sel.anchorOffset !== was[1]) return
    const all = document.createRange()
    all.selectNodeContents(field)
    const caret = sel.getRangeAt(0).getClientRects()[0]
    const lines = all.getBoundingClientRect()
    // a caret that only got stuck between pictures stays in its answer
    if (caret && (by > 0 ? lines.bottom - caret.bottom : caret.top - lines.top) > caret.height) return
    const part = field.closest('.part')
    const to = by > 0 ? part.nextElementSibling : part.previousElementSibling
    const next = to?.querySelector('.part-answer .rich-text-editor')
    if (!next) return
    next.focus({ preventScroll: true })
    sel.selectAllChildren(next)
    by > 0 ? sel.collapseToStart() : sel.collapseToEnd()
    // its question is seen along with its answer
    const box = to.getBoundingClientRect()
    const top = (toolbarEl()?.getBoundingClientRect().bottom || 0) + 12
    const room = innerHeight - 24
    const off = box.top < top ? box.top - top : box.bottom > room ? Math.min(box.bottom - room, box.top - top) : 0
    if (Math.abs(off) > 2) scroller().scrollBy({ top: off, behavior: still() ? 'auto' : 'smooth' })
  })
}
const newPart = (label, maxPoints = 4) => ({ id: randomHex(4), label, maxPoints, promptHtml: '', promptHtmlFi: '', answerHtml: '', answerText: '', lastCheck: null })
// labels follow the order (a, b, c ...) unless they were something else to begin with
function relabel(parts) {
  if (parts.every((p) => /^[a-z]$/.test(p.label))) parts.forEach((p, i) => (p.label = Sets.PART_LABELS[i]))
}
function addPart() {
  if (!state.current) return
  const parts = state.parts ? state.parts : []
  if (!parts.length) {
    // a one-part task becomes part a), taking its answer and points with it; part b) comes next
    const a = newPart('a', Number($('#max-points').value) || 12)
    Object.assign(a, { answerHtml: state.answerHtml || '', answerText: state.answerText || '' })
    parts.push(a)
    state.answerHtml = ''
    state.answerText = ''
    mountAnswer()
  }
  const p = newPart(Sets.PART_LABELS[parts.length] || String(parts.length + 1))
  parts.push(p)
  state.parts = parts
  state.partSaved[p.id] = { en: '', fi: '' }
  renderParts()
  renderSteps(state.current.lastCheck)
  scheduleSave()
  document.querySelector(`#part-${p.id}-${state.lang === 'fi' ? 'fi' : 'en'} [contenteditable]`)?.focus()
}
function removePart(id) {
  const taskId = state.current?.id
  const parts = state.parts || []
  const i = parts.findIndex((p) => p.id === id)
  if (i < 0) return
  const [p] = parts.splice(i, 1)
  // the last part going: its answer becomes the task's answer again (the reverse of "Split into parts")
  const movedBack = !parts.length && hasAnswer(p.answerHtml) && !hasAnswer(state.answerHtml)
  if (movedBack) {
    state.answerHtml = p.answerHtml
    state.answerText = p.answerText
    mountAnswer()
  }
  relabel(parts)
  renderParts()
  renderSteps(state.current.lastCheck)
  scheduleSave()
  toast(`Removed part ${p.label}).`, async () => {
    if (state.current?.id === taskId && state.parts !== undefined) {
      state.parts = state.parts || []
      state.parts.splice(Math.min(i, state.parts.length), 0, p)
      if (movedBack) {
        state.answerHtml = ''
        state.answerText = ''
        mountAnswer()
      }
      relabel(state.parts)
      renderParts()
      renderSteps(state.current.lastCheck)
      scheduleSave()
    } else {
      const t = await store.get(taskId)
      const list = t.parts || []
      list.splice(Math.min(i, list.length), 0, p)
      await store.update(taskId, { parts: list, ...(movedBack ? { answerHtml: '', answerText: '' } : {}) })
    }
  })
}
const hasAnswer = (html) => Boolean(String(html || '').replace(/<br\s*\/?>|&nbsp;|\s/gi, '').length)

// Step checks and gradings that are running, by task id. Each keeps going when another task is opened, and its result
// goes to the task it was started for: shown if that task is open, in its sidebar row in any case ("Grading…" meanwhile).
const checkingNow = new Map() // task id -> number of checks running
const gradingNow = new Map() // task id -> { title, stage, at, and for one task: id, back (what to go back to), sent, stopped }
const calledOff = new Set() // gradings of this browser's notebook that were stopped, by run id
// the open copy of a task, if it is open now (closing a task and opening it again gives a new copy)
const openCopy = (id) => (state.current?.id === id ? state.current : null)
const taskShown = (id) => Boolean(openCopy(id)) && !$('#editor-view').classList.contains('hidden')

// what a check works on, taken when it starts: the task and the answers in its editors (all parts, or some)
function checkJob(only) {
  const parts = state.parts?.length ? only || state.parts : null
  return {
    t: state.current,
    inParts: Boolean(parts),
    lists: parts ? parts.map((p) => ({ partId: p.id, items: extractItems(p.answerHtml) })) : [{ partId: null, items: extractItems(state.answerHtml) }],
  }
}
async function checkTask({ t, inParts, lists }, { quiet, auto } = {}) {
  const id = t.id
  const todo = lists.filter((x) => x.items.some((i) => i.kind === 'math'))
  if (!todo.length) {
    if (!quiet && openCopy(id)) {
      if (inParts) {
        renderSteps()
        setTab('steps')
      } else $('#tab-steps').innerHTML = '<p class="muted">No formulas in the answer yet.</p>'
    }
    return null
  }
  checkingNow.set(id, (checkingNow.get(id) || 0) + 1)
  updateCheckButtons()
  try {
    const checks = []
    for (const { partId, items } of todo) {
      const check = await store.check(id, items, partId || undefined, auto)
      checks.push(check)
      const open = openCopy(id)
      Learning.settleHelp(open || t)
      if (open && partId) {
        const p = state.parts?.find((x) => x.id === partId)
        if (p) p.lastCheck = check
      } else if (open) open.lastCheck = check
      else if (!partId) t.lastCheck = check
    }
    driveChanged()
    const row = rowOf(id)
    if (row) {
      row.checked = true
      row.stepErrors = checks.reduce((a, c) => a + c.results.filter((r) => r.status === 'error').length, 0)
      renderList()
    }
    if (openCopy(id)) {
      renderSteps(openCopy(id).lastCheck)
      if (!quiet) setTab('steps')
    }
    return inParts ? checks : checks[0]
  } catch (e) {
    if (openCopy(id)) {
      $('#tab-steps').innerHTML = `<div class="error-box">${esc(e.message)}</div>`
      if (inParts && !quiet) setTab('steps')
    } else if (!quiet) toast(`Step check failed: ${nameOf(t) || 'Untitled task'}: ${e.message}`)
    return null
  } finally {
    const n = (checkingNow.get(id) || 1) - 1
    if (n) checkingNow.set(id, n)
    else checkingNow.delete(id)
    updateCheckButtons()
  }
}

// the statement of each part follows in the other language too (the owner only), as the introduction does
let partTranslateTimer = null
function schedulePartTranslations(delay = 4000) {
  clearTimeout(partTranslateTimer)
  if (!state.config?.canTranslate || !state.parts?.length) return
  partTranslateTimer = setTimeout(translateParts, delay)
}
async function translateParts() {
  const t = state.current
  if (!t || !state.parts) return
  if (unsavedTask(t.id)) return schedulePartTranslations(1500)
  for (const p of [...state.parts]) {
    const saved = state.partSaved[p.id] || { en: '', fi: '' }
    const en = p.promptHtml || ''
    const fi = p.promptHtmlFi || ''
    let from = null
    if (en !== saved.en && fi !== saved.fi) from = p.editedSide || 'en'
    else if (en !== saved.en) from = 'en'
    else if (fi !== saved.fi) from = 'fi'
    else if (en.trim() && !fi.trim()) from = 'en'
    else if (fi.trim() && !en.trim()) from = 'fi'
    state.partSaved[p.id] = { en, fi }
    if (!from || !(from === 'en' ? en : fi).trim()) continue
    const target = from === 'en' ? 'fi' : 'en'
    const before = target === 'fi' ? fi : en
    try {
      const r = await store.translate(t.id, from, p.id)
      if (r.stale || state.current !== t) continue
      const now = state.parts?.find((x) => x.id === p.id)
      if (!now || (target === 'fi' ? now.promptHtmlFi || '' : now.promptHtml || '') !== before) continue // edited meanwhile
      if (target === 'fi') now.promptHtmlFi = r.promptHtmlFi
      else now.promptHtml = r.promptHtml
      state.partSaved[p.id] = { en: now.promptHtml || '', fi: now.promptHtmlFi || '' }
      mountPart(now, [target])
      driveChanged()
    } catch {}
  }
}

// ---------------------------------------------------------------- drill and scored tasks
const isCloud = () => Boolean(state.config?.googleClientId)
// in the cloud a scored task's step checks wait for its official grading (the local server keeps them); during an
// exam they are off everywhere unless the exam was started with them
const setOfCurrent = () => (state.current ? setOf(rowOf(state.current.id) || state.current) : null)
function checksHeld(t = state.current) {
  if (!t) return false
  const set = setOf(rowOf(t.id) || t)
  return Sets.examChecksOff(set) || (isCloud() && Sets.checksLocked(t, set))
}
const heldText = () =>
  Sets.examChecksOff(setOfCurrent())
    ? 'Step checks are off during the exam, as in the real exam.'
    : 'Scored task: step checks open after the official grading, as in the real exam.'
function updateCheckButtons() {
  const held = checksHeld()
  const title = held ? heldText() : ''
  // checks and gradings run per task: the buttons show the open task's own, another task's run leaves them free
  const id = state.current?.id
  const checking = Boolean(id && checkingNow.has(id))
  const grading = Boolean(id && gradingNow.has(id))
  const c = $('#check-btn')
  c.disabled = held || checking
  c.textContent = checking ? 'Checking…' : 'Check steps'
  c.title = title
  document.querySelectorAll('.part-check').forEach((b) => {
    b.disabled = held || checking
    b.title = title
  })
  // an exam's tasks are graded when it is submitted
  const waits = Sets.gradingWaits(setOfCurrent())
  const g = $('#grade-btn')
  g.disabled = waits || grading
  g.textContent = grading ? 'Grading…' : 'Grade answer'
  g.title = waits ? 'Graded when you submit the exam' : ''
}
// Outside an exam: "First try 7/12 · Now 12/12 · Done" (public/learning.js). In an exam: "Official 7/12 · Best
// practice 12/12", the only locked score.
function renderScoreLine() {
  const t = state.current
  const el = $('#score-line')
  if (!t) return el.classList.add('hidden')
  const set = setOf(rowOf(t.id) || t)
  if (hideScores(set) || reviewBlind(t)) return el.classList.add('hidden')
  const og = t.officialGrade
  if (Sets.effectiveMode(t, set) === 'scored') {
    const best = Sets.bestPractice(t)
    el.innerHTML = og
      ? `${LOCK}<strong>Official ${og.points}/${og.max_points}</strong>${best ? ` · Best practice ${best.points}/${best.max}` : ''}`
      : `${LOCK}Exam: the first grading is the official score.`
    return el.classList.remove('hidden')
  }
  const ft = Learning.firstTryOf(t)
  if (!ft) return el.classList.add('hidden')
  const now = Learning.nowScore(t)
  const max = Number(t.maxPoints) || ft.max
  const row = Learning.taskRowOf(t)
  const done = Learning.isDone(row)
  const bar = `no major issue and at least ${Learning.barPoints(max)}/${max}`
  // "Move on" is always there: it marks the task done with the grade it has (no question) and opens what comes next
  const next = moveTarget(t)
  const move = done && !next ? '' : `<button type="button" class="btn small move-on" id="move-on" title="${done ? (next.road ? (academy.finished(rowOf(t.id)) ? 'On to the next set' : 'Back to the road') : 'Open the next task') : `Mark this task done with ${now}/${max}${Learning.atBar(row) ? '' : '. Its skills stay weak, so Review brings them back with another task'}`}">Move on${ic('next')}</button>`
  el.innerHTML = `<span class="sl-text"><span title="Your first grading of this task. It stays as it was.">First try <strong>${ft.points}/${ft.max}</strong>${ft.withHelp ? ' <span class="muted">with help</span>' : ''}</span> · <span>Now <strong>${now}/${max}</strong></span>${done ? ` · <span class="done-tag" title="${Learning.atBar(row) ? `Done: ${bar}` : 'Done: you moved on with this grade. Its skills come back in Review.'}">${ic('ok')}Done</span>` : ` · <span class="muted not-done" title="Done: ${bar}. Minor issues and polish never block it.">${esc(Learning.notDoneText(row))}</span>`}</span>${move}`
  el.classList.remove('hidden')
}
// what "Move on" opens: the next Review task while reviewing, otherwise the next task of the set that is not graded. On
// the road of Academy the stone's next task without points, then the road itself. { id (when it is in the notebook), open }
function moveTarget(t) {
  if (state.review?.revealed === t.id) {
    const id = state.review.queue.find((x) => x !== t.id && !(rowOf(x)?.lastScore != null))
    return id ? { id, open: () => startReview(id) } : null
  }
  const walk = academy.at(rowOf(t.id))
  if (walk) {
    const row = (x) => state.tasks.find((r) => (r.packRef || r.id) === x.key)
    const to = [...walk.tasks.slice(walk.i + 1), ...walk.tasks.slice(0, walk.i)].find((x) => row(x)?.lastScore == null)
    return to ? { id: row(to)?.id, open: () => openAcademyTask(to.key, to.lobby) } : { road: true, open: afterStone }
  }
  const id = nextUngraded(t)?.id
  return id ? { id, open: () => openTask(id) } : null
}
// "Move on": the open task is done with its current grade, without a question (public/learning.js); below the bar
// its skills stay weak and Review brings them back with a different task. Then the next task opens.
function moveOn() {
  const t = state.current
  if (!t || Learning.nowScore(t) == null) return
  const next = moveTarget(t)
  if (!Learning.isDone(Learning.taskRowOf(t)) && Learning.markMovedOn(t)) {
    const row = rowOf(t.id)
    if (row) row.movedOn = t.movedOn.at
    state.moveNext = t.id
    scheduleSave()
    captureEdits()
    renderScoreLine()
    renderTaskHead()
    renderList()
    renderGradeBar()
  }
  next?.open()
}

// ---------------------------------------------------------------- the sidebar
// Under 900px an overlay that closes when something is opened from it; wider, the toggle folds it (remembered).
const PHONE_Q = '(max-width: 900px), (pointer: coarse) and (max-height: 500px) and (max-width: 1000px)'
const isPhone = () => window.matchMedia(PHONE_Q).matches
// up to 1280px a task shows either its page or its results: Answer, Steps, Grade (the same width as in style.css)
const tabsLayout = () => window.matchMedia('(max-width: 1280px)').matches
function setSidebar(open) {
  document.body.classList.toggle('sidebar-collapsed', !open)
  mark()
  // opened by hand while the LaTeX is beside the answer: it is the reader's sidebar again, not one to bring back
  if (open) {
    try {
      localStorage.removeItem(SOURCE_FOLDED_KEY)
    } catch {}
  }
  if (!isPhone()) {
    try {
      localStorage.setItem('desq-sidebar', open ? '1' : '0')
    } catch {}
  } else if (open) $('#sidebar').querySelector('.nav a, .nav button, button')?.focus({ preventScroll: true })
  syncSidebarToggle()
}
// on a phone the task's own bar takes the place of the header, so the saving dot sits in it (phone.css)
function placeSaveState() {
  const el = $('#save-indicator')
  if (isPhone()) $('#tb-save').append(el)
  else $('#signin-top').before(el)
}
// Is it there to be seen? On a wide window it can also be away through Focus, or because every panel was taken out of it
// (Arrange); then too the one switch, wherever it is pressed, brings it back.
const sidebarShown = () => !document.body.classList.contains('sidebar-collapsed') && (isPhone() || !Arrange.sideGone())
function toggleSidebar(open = !sidebarShown()) {
  setSidebar(open)
  if (open && !isPhone()) Arrange.bringSide()
  syncSidebarToggle()
}
function syncSidebarToggle() {
  const open = sidebarShown()
  $('#sidebar-toggle').setAttribute('aria-expanded', String(open))
  $('#sidebar').inert = !open && isPhone()
  document.querySelector('[data-tb="tasks"]')?.setAttribute('aria-expanded', String(open))
  $('#tabbar')?.classList.toggle('drawer', open && isPhone())
}

// ---------------------------------------------------------------- scroll positions
// What scrolls is #main, and on a phone the page itself (phone.css): only then does it run under the browser's bars.
const scroller = () => (isPhone() ? document.scrollingElement : $('#main'))
// what is open now, as the key its scroll position is kept under: a task id, 'set:<id>' or 'lobby:<id>'
function viewKey() {
  if (state.current) return state.current.id
  if (state.setView) return 'set:' + state.setView
  if (state.lobbyView) return 'lobby:' + state.lobbyView + (state.lobbyTopic ? '/' + state.lobbyTopic : '')
  // the pages (Today, Lobbies, Review, Progress …) keep their place too, like the tabs of an app
  return state.view ? 'page:' + state.view : null
}
function saveScroll() {
  const k = viewKey()
  if (!k) return
  state.scroll[k] = scroller().scrollTop
}
// the same, once a page that is being drawn is there. ready: it needs nothing from the network, so it is there before
// the next frame; otherwise the old page is moved at once and the new one again when it comes.
function settleScroll(drawn, ready) {
  const key = viewKey()
  const turn = goingTo
  if (!ready) restoreScroll(key)
  Promise.resolve(drawn).catch(() => {}).then(() => turn === goingTo && viewKey() === key && restoreScroll(key))
}
// a view opens where it was left, or at its top (the editors settle their height a moment later)
let anchorT = 0
function restoreScroll(key) {
  const y = (key && state.scroll[key]) || 0
  const el = scroller()
  el.scrollTop = y
  if (!y) return
  // while the view settles, the browser's scroll anchoring would shift the page by what grows above the old place
  el.style.overflowAnchor = 'none'
  clearTimeout(anchorT)
  anchorT = setTimeout(() => (el.style.overflowAnchor = ''), 450)
  for (const ms of [120, 400]) setTimeout(() => viewKey() === key && el.scrollTop < y && (el.scrollTop = y), ms)
}

// ---------------------------------------------------------------- saving that can be trusted
// Every edit waits in a queue that is also in localStorage until the server has it. Saves are tried again with growing
// pauses, a reload restores what was not saved, and leaving with unsaved edits asks first.
const TAB_ID = (() => {
  try {
    let id = sessionStorage.getItem('desq-tab')
    if (!id) sessionStorage.setItem('desq-tab', (id = Math.random().toString(36).slice(2, 10)))
    return id
  } catch {
    return 'tab'
  }
})()
const UNSAVED = 'desq-unsaved:'
const saves = {
  pending: new Map(), // 'task:<id>' | 'set:<id>' -> { kind, id, title, body, base, at, sent?, held?, gone? }
  live: new Map(), // key -> what the open task needs after its save (not kept in localStorage)
  sending: null,
  attempt: null,
  retryTimer: null,
  failures: 0,
  error: '',
  offline: typeof navigator !== 'undefined' && navigator.onLine === false,
  open: false,
}
const saveOwner = () => (state.sample ? 'sample' : store === browserStore ? 'browser' : state.config?.account || state.config?.user || 'server')
const waiting = () => [...saves.pending.values()].filter((e) => !e.held && !e.gone)
const unsavedTask = (id) => (state.current?.id === id && state.dirty) || Boolean(saves.pending.get(`task:${id}`))

function persistUnsaved() {
  try {
    const key = UNSAVED + TAB_ID
    if (!saves.pending.size) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify({ owner: saveOwner(), beat: Date.now(), entries: [...saves.pending.values()] }))
  } catch {}
}

function queueSave(kind, id, body, { base = '', title = '', live = null } = {}) {
  const key = `${kind}:${id}`
  const prev = saves.pending.get(key)
  saves.pending.set(key, { kind, id, title: title || body.title || '', body, base: prev?.base || base || '', ...(prev?.sent ? { sent: prev.sent } : {}), at: new Date().toISOString() })
  if (live) saves.live.set(key, live)
  persistUnsaved()
  renderSaveState()
  return pumpSaves()
}

// one attempt at everything that waits (resolves when it is saved, or when the attempt failed and a retry is set)
function pumpSaves() {
  if (!saves.attempt) saves.attempt = drainSaves().finally(() => (saves.attempt = null))
  return saves.attempt
}

async function drainSaves() {
  clearTimeout(saves.retryTimer)
  saves.retryTimer = null
  // what the server refused this time (too large, say): the others still go through, and it is tried again later
  const refused = new Set()
  let why = ''
  const again = (wait) => {
    clearTimeout(saves.retryTimer)
    saves.retryTimer = setTimeout(pumpSaves, wait)
  }
  for (;;) {
    const entry = waiting().find((e) => !refused.has(e))
    if (!entry) {
      if (refused.size) {
        saves.error = why
        again(60000)
        renderSaveState()
      }
      break
    }
    const key = `${entry.kind}:${entry.id}`
    saves.sending = entry
    // noted before it goes: when the page closes before the answer comes, the next page knows this text as its own
    if (entry.kind === 'task') {
      entry.sent = [...new Set([...(entry.sent || []), Versions.textMark(entry.body)])].slice(-4)
      persistUnsaved()
    }
    renderSaveState()
    try {
      const r = entry.kind === 'task' ? await store.update(entry.id, { ...entry.body, base: entry.base }) : await store.updateSet(entry.id, entry.body)
      if (!r?.updatedAt) throw new Error('No proper answer to the save')
      // a newer edit of the same thing may have come in meanwhile: it stays queued, now based on this save
      const now = saves.pending.get(key)
      if (now === entry) saves.pending.delete(key)
      else if (now) {
        now.base = r.updatedAt || now.base
        delete now.sent
      }
      const live = saves.live.get(key)
      if (now === entry) saves.live.delete(key)
      Object.assign(saves, { failures: 0, error: '', offline: false })
      persistUnsaved()
      afterSave(entry, r, live, now !== entry)
    } catch (e) {
      const gone = e.status === 404 || /^not found$/i.test(e.message)
      if (gone) {
        entry.gone = true
        persistUnsaved()
        continue
      }
      saves.failures++
      // an answer with a status came from the server, whatever the browser thinks of the connection
      saves.offline = !e.status && (e instanceof TypeError || navigator.onLine === false)
      const transient = saves.offline || !e.status || e.status >= 500 || e.status === 408 || e.status === 429
      saves.error = saves.offline ? '' : e.message || 'unknown error'
      if (!transient) {
        refused.add(entry)
        why = saves.error
        continue
      }
      again(Math.min(30000, 2000 * 2 ** Math.min(saves.failures - 1, 4)))
      break
    } finally {
      saves.sending = null
      renderSaveState()
    }
  }
}

// what the page shows once something is saved
function afterSave(entry, r, live, newer) {
  if (entry.kind === 'set') {
    const i = state.sets.findIndex((x) => x.id === entry.id)
    // keep the fields of a newer edit that is still on its way
    if (i >= 0) state.sets[i] = { ...r, ...(newer ? saves.pending.get(`set:${entry.id}`)?.body || {} : {}) }
    if (state.setView === entry.id && !newer) $('#set-save-state').textContent = `Saved ${fmtDate(r.updatedAt)}`
    renderList()
    renderCourseList()
    if (state.setView === entry.id && !newer) renderSetView()
    driveChanged()
    return
  }
  const row = rowOf(entry.id)
  if (row) row.updatedAt = r.updatedAt
  if (row && needsTitles(row)) scheduleTitles()
  if (state.current?.id === entry.id) {
    state.current.updatedAt = r.updatedAt
    const parts = live?.parts
    if (parts && state.parts === parts) {
      if (!parts.length) state.parts = null // every part removed: a one-part task again
      state.current.parts = state.parts ? state.parts.map((p) => ({ ...p })) : undefined
      schedulePartTranslations()
    }
    if (!newer && !state.dirty) $('#save-state').textContent = `Saved ${fmtDate(r.updatedAt)}`
    if (versionsOpen()) loadVersions()
    // an edited statement clears its Lean approval on the server (sets.js applyTaskEdit): show that at once
    if (r?.leanState) {
      state.current.lean = r.leanState.lean || undefined
      for (const p of state.parts || []) p.lean = r.leanState.parts.find((x) => x.id === p.id)?.lean || undefined
      if (leanOpen()) renderLean()
    }
    const enChanged = entry.body.promptHtml !== state.saved.en
    const fiChanged = entry.body.promptHtmlFi !== state.saved.fi
    state.saved = { en: entry.body.promptHtml, fi: entry.body.promptHtmlFi }
    if (enChanged || fiChanged) {
      state.pendingFrom = enChanged && fiChanged ? state.editedSide : enChanged ? 'en' : 'fi'
      scheduleTranslate()
    }
    if (searchUi.docs) {
      searchUi.docs.set(entry.id, Search.searchDoc({ ...state.current, parts: state.parts || [] }))
      searchUi.stamp = indexStamp()
    }
  }
  renderList()
  driveChanged()
}

function scheduleSave() {
  endNewTaskOffer()
  state.dirty = true
  $('#save-state').textContent = 'Editing…'
  renderSaveState()
  clearTimeout(state.saveTimer)
  state.saveTimer = setTimeout(() => flushSave({ typing: true }), 700)
}

// Going somewhere else: what was typed goes into the queue at once (synchronous, so also while the page closes) and is
// saved behind the scenes. Only the latest press counts. Returns whether this is still where the reader is going.
let goingTo = 0
function depart() {
  const turn = ++goingTo
  endNewTaskOffer()
  captureEdits()
  if (state.view === 'task') pinTask()
  if (waiting().length) pumpSaves()
  return () => turn === goingTo
}
// for a page that shows what the server holds (Progress, the results of an exam): the saves on their way, but not for
// longer than a moment
const settleSaves = (ms = 1500) => (waiting().length || saves.attempt ? Promise.race([pumpSaves(), new Promise((r) => setTimeout(r, ms))]) : Promise.resolve())

// typing: a pause in the typing, nothing is left or graded: LaTeX that is half written can still wait
function captureEdits({ typing } = {}) {
  CalcUi.flush()
  live?.flush()
  SlidesUi.flush()
  if (state.current) collectEditors({ typing })
  clearTimeout(state.saveTimer)
  if (!state.current || !state.dirty) return
  state.dirty = false
  const isDoc = Assembly.isDoc(state.current)
  const body = {
    title: $('#title').value.trim() || (isDoc ? 'Untitled document' : 'Untitled task'),
    subject: $('#subject').value,
    source: $('#source').value.trim(),
    skills: Learning.cleanSkills($('#skills').value) || [],
    // a lobby task's own is in its file, not in the notebook
    tools: state.current.tools || null,
    assigned: state.current.assigned || null,
    training: state.current.training || null,
    ...(state.helpNext === state.current.id ? { help: 'guidelines' } : {}),
    ...(state.moveNext === state.current.id ? { moveOn: true } : {}),
    maxPoints: Number($('#max-points').value) || 12,
    guidelines: $('#guidelines').value,
    promptHtml: state.promptHtml,
    promptHtmlFi: state.promptHtmlFi,
    answerHtml: state.answerHtml,
    answerText: state.answerText,
    // what a document remembers about its placed parts (assembly.js)
    ...(isDoc ? { subject: Assembly.SUBJECT, doc: state.current.doc || null, ...(state.current.deck ? { deck: state.current.deck } : {}) } : {}),
  }
  const parts = state.parts
  if (parts) {
    body.parts = parts.map((p) => ({
      id: p.id, label: p.label, maxPoints: Number(p.maxPoints) || 0,
      promptHtml: p.promptHtml || '', promptHtmlFi: p.promptHtmlFi || '', answerHtml: p.answerHtml || '', answerText: p.answerText || '',
    }))
    if (parts.length) body.maxPoints = Sets.partsTotal(parts)
  }
  // Fewer formulas than before is ordinary editing, so nothing is said; the answer before stays in Versions (planSave).
  // Formulas the editor itself drops are never saved (formulasNotSaved above).
  state.helpNext = null
  state.moveNext = null
  const { parts: _sent, help: _help, moveOn: _move, ...plain } = body
  Object.assign(state.current, plain)
  // the sidebar shows the change at once
  const row = rowOf(state.current.id)
  const shown = (r) => JSON.stringify([r?.skills, r?.title, r?.subject, r?.source, r?.maxPoints, r?.partCount, r?.answered, r?.assigned, r?.training])
  const before = shown(row)
  if (row) Object.assign(row, { assigned: body.assigned || undefined, training: body.training || undefined, skills: body.skills.length ? body.skills : undefined, title: body.title, subject: body.subject, source: body.source, maxPoints: body.maxPoints, partCount: state.parts?.length || undefined, answered: Sets.taskStatus({ answerHtml: body.answerHtml, parts: state.parts || [] }).answered })
  queueSave('task', state.current.id, body, { base: state.current.updatedAt, live: { parts } })
  // redrawn only when something the sidebar shows changed: not on every pause in typing an answer
  if (!row || shown(row) !== before) renderList()
}

// hand the edits over and wait for this attempt; offline it returns at once and the queue keeps them
async function flushSave({ typing } = {}) {
  captureEdits({ typing })
  if (waiting().length || saves.attempt) await pumpSaves()
}

// a task opened while its edits wait (offline): show them, not the older copy from the server
function withUnsaved(t) {
  const e = saves.pending.get(`task:${t.id}`)
  if (!e || e.held || e.gone) return t
  return { ...t, ...e.body, parts: e.body.parts ?? t.parts }
}

// ---- the indicator in the top bar, and the list behind it
// The room of the wider of "Saved" and "Saving…" in the page's language. It is measured once, at a quiet moment after
// the start (init): measured while a task opened, it made the browser lay out the half-built page an extra time, and
// it was measured again at every change between the two.
function saveRoom() {
  const lang = I18n.uiLang()
  if (saves.width && saves.widthLang === lang) return saves.width
  const el = $('#save-indicator')
  const label = el.querySelector('.si-text')
  const [was, look, min] = [label.textContent, el.className, el.style.minWidth]
  el.className = 'save-ind saved'
  el.style.minWidth = ''
  let w = 0
  for (const text of ['Saved', 'Saving…']) {
    label.textContent = I18n.t(text)
    w = Math.max(w, el.getBoundingClientRect().width)
  }
  label.textContent = was
  el.className = look
  el.style.minWidth = min
  if (w) [saves.width, saves.widthLang] = [Math.ceil(w), lang]
  return saves.width || 0
}
function renderSaveState() {
  const el = $('#save-indicator')
  if (!el) return
  const list = [...saves.pending.values()]
  const held = list.filter((e) => e.held)
  const gone = list.filter((e) => e.gone)
  const wait = list.filter((e) => !e.held && !e.gone)
  let cls = 'saved'
  let text = 'Saved'
  if (held.length || gone.length || (saves.error && wait.length)) [cls, text] = ['error', 'Not saved']
  else if (saves.offline && wait.length) [cls, text] = ['offline', 'Offline · changes kept']
  else if (state.dirty || wait.length || saves.sending) [cls, text] = ['saving', 'Saving…']
  const show = cls !== 'saved' || state.current || state.setView
  const look = `save-ind ${cls}${show ? '' : ' hidden'}`
  const same = el.className === look && saves.look === look // each key asks, and nothing is touched when it says the same
  saves.look = look
  if (!same) {
    el.className = look
    el.querySelector('.si-text').textContent = text
  }
  // "Saved" and "Saving…" take the same room, so the buttons beside it never step aside as you type
  if (show && (cls === 'saved' || cls === 'saving')) {
    const room = saveRoom() + 'px'
    if (el.style.minWidth !== room) el.style.minWidth = room
  } else if (!same) el.style.minWidth = ''
  if (!same) el.title = cls === 'saved' ? 'Everything is saved' : cls === 'saving' ? 'Saving your changes' : cls === 'offline' ? 'No connection: your changes are kept in this browser and saved when it is back' : 'Some changes are not saved: open for details'
  // the open task's own line
  if (state.current) {
    const mine = saves.pending.get(`task:${state.current.id}`)
    if (mine?.held) $('#save-state').textContent = 'Unsaved text kept: see the top bar'
    else if (mine?.gone) $('#save-state').textContent = 'Deleted elsewhere: see the top bar'
    else if (mine && saves.offline) $('#save-state').textContent = 'Offline: changes kept'
    else if (mine && saves.error) $('#save-state').textContent = 'Not saved yet'
  }
  if (saves.open) renderSaveMenu()
}

function renderSaveMenu() {
  const menu = $('#save-menu')
  const list = [...saves.pending.values()]
  const name = (e) => `“${esc(e.title || (e.kind === 'set' ? 'Untitled set' : 'Untitled task'))}”`
  const rows = []
  const wait = list.filter((e) => !e.held && !e.gone)
  if (wait.length && saves.offline) rows.push(`<li><p>Offline. ${plural(wait.length, 'change is', 'changes are')} kept in this browser and saved as soon as the connection is back.</p><div class="sm-actions"><button type="button" class="btn small" data-save-act="retry">Try now</button></div></li>`)
  else if (wait.length && saves.error) rows.push(`<li><p>Not saved: ${esc(saves.error)}. Desq tries again by itself; your changes are kept in this browser.</p><div class="sm-actions"><button type="button" class="btn small" data-save-act="retry">Try now</button></div></li>`)
  else if (wait.length) rows.push(`<li><p>Saving ${plural(wait.length, 'change', 'changes')}…</p></li>`)
  for (const e of list.filter((x) => x.held)) {
    rows.push(`<li><p>${name(e)}: text from ${esc(fmtDate(e.at))} that was not saved, but the task was changed elsewhere since.</p><div class="sm-actions"><button type="button" class="btn small primary" data-save-act="use" data-key="${e.kind}:${e.id}">Use my text</button><button type="button" class="btn small" data-save-act="copy" data-key="${e.kind}:${e.id}">Save it as a copy</button></div><p class="hint">“Use my text” keeps the other version under Versions.</p></li>`)
  }
  for (const e of list.filter((x) => x.gone)) {
    rows.push(`<li><p>${name(e)} was deleted elsewhere, so the latest changes could not be saved.</p><div class="sm-actions">${e.kind === 'task' ? `<button type="button" class="btn small primary" data-save-act="copy" data-key="${e.kind}:${e.id}">Save it as a new task</button>` : `<button type="button" class="btn small" data-save-act="drop" data-key="${e.kind}:${e.id}">OK</button>`}</div></li>`)
  }
  if (!rows.length) rows.push(`<li><p>Everything is saved.</p></li>`)
  menu.innerHTML = `<ul>${rows.join('')}</ul>`
}

function toggleSaveMenu(open = !saves.open) {
  saves.open = open
  $('#save-menu').classList.toggle('hidden', !open)
  $('#save-indicator').setAttribute('aria-expanded', String(open))
  if (open) renderSaveMenu()
}

async function saveMenuAction(act, key) {
  const e = key ? saves.pending.get(key) : null
  if (act === 'retry') return pumpSaves()
  if (!e) return
  if (act === 'use') {
    delete e.held
    persistUnsaved()
    await pumpSaves()
    if (state.current?.id === e.id && !saves.pending.has(key)) await reloadOpenTask(e.id)
    toast(`Used your text for “${e.title || 'Untitled task'}”. The other version is under Versions.`)
  } else if (act === 'copy' && e.kind === 'task') {
    const t = await store.create({ ...e.body, title: `${e.body.title || 'Untitled task'} (unsaved copy)` })
    if (e.body.answerHtml || e.body.parts) await store.update(t.id, e.body.parts ? { parts: e.body.parts, answerHtml: e.body.answerHtml, answerText: e.body.answerText } : { answerHtml: e.body.answerHtml, answerText: e.body.answerText })
    saves.pending.delete(key)
    persistUnsaved()
    await loadTasks()
    toast(`Saved as a new task: “${t.title}”.`)
    await openTask(t.id)
  } else if (act === 'drop') {
    saves.pending.delete(key)
    persistUnsaved()
  }
  renderSaveState()
  if (!saves.pending.size) toggleSaveMenu(false)
}

// after loading the notebook: pick up what this tab (before a reload) or a closed tab did not save
async function restoreUnsaved() {
  const me = saveOwner()
  const found = []
  try {
    for (const k of Object.keys(localStorage)) {
      if (!k.startsWith(UNSAVED)) continue
      let blob = null
      try {
        blob = JSON.parse(localStorage.getItem(k))
      } catch {}
      const age = Date.now() - (blob?.beat || 0)
      if (!blob || age > 30 * 864e5) {
        localStorage.removeItem(k) // older than a month
        continue
      }
      if (blob.owner !== me) continue // another notebook (account) on this browser
      if (k !== UNSAVED + TAB_ID && age < 30000) continue // another open tab is still on it
      found.push(...(blob.entries || []))
      if (k !== UNSAVED + TAB_ID) localStorage.removeItem(k)
    }
  } catch {}
  if (!found.length) return
  let auto = 0
  for (const e of found) {
    const key = `${e.kind}:${e.id}`
    if (e.held || e.gone) {
      saves.pending.set(key, e)
      continue
    }
    if (e.kind === 'set') {
      const set = state.sets.find((x) => x.id === e.id)
      if (!set) e.gone = true
      saves.pending.set(key, e)
      auto += set ? 1 : 0
      continue
    }
    const row = rowOf(e.id)
    if (!row) {
      e.gone = true
    } else if (row.updatedAt !== e.base) {
      // saved since: by the page before the reload (the same text), or elsewhere (then ask)
      const t = await store.get(e.id).catch(() => null)
      const what = Versions.afterReload(e, t)
      if (what === 'saved') continue
      if (what === 'send') {
        e.base = t.updatedAt
        delete e.sent
        auto++
      } else e.held = true
    } else auto++
    saves.pending.set(key, e)
  }
  persistUnsaved()
  renderSaveState()
  const held = [...saves.pending.values()].filter((e) => e.held || e.gone).length
  if (held) toast(`${plural(held, 'change was', 'changes were')} not saved last time: see “Not saved” in the top bar.`)
  else if (auto) toast(`Saving ${plural(auto, 'change', 'changes')} that ${auto === 1 ? 'was' : 'were'} not saved last time.`)
  pumpSaves()
}

function bindSaving() {
  $('#save-indicator').onclick = () => toggleSaveMenu()
  $('#save-menu').addEventListener('click', (e) => {
    const b = e.target.closest('[data-save-act]')
    if (!b) return
    b.disabled = true
    saveMenuAction(b.dataset.saveAct, b.dataset.key).catch((err) => toast('Could not do that: ' + err.message)).finally(() => (b.disabled = false))
  })
  // a click outside closes it (the path is the one at the click: an action may re-render the menu meanwhile)
  document.addEventListener('click', (e) => {
    if (saves.open && !e.composedPath().some((n) => n.id === 'save-menu' || n.id === 'save-indicator')) toggleSaveMenu(false)
  })
  document.addEventListener('keydown', (e) => {
    if (saves.open && e.key === 'Escape') {
      toggleSaveMenu(false)
      $('#save-indicator').focus()
    }
  })
  window.addEventListener('online', () => {
    saves.offline = false
    renderSaveState()
    pumpSaves()
  })
  window.addEventListener('offline', () => {
    saves.offline = true
    renderSaveState()
  })
  // leaving: everything typed goes into the queue (kept in this browser); ask first while it is not saved yet
  window.addEventListener('beforeunload', (e) => {
    captureEdits()
    persistUnsaved()
    if (waiting().length || saves.sending) {
      e.preventDefault()
      e.returnValue = ''
    }
  })
  // a phone may close a hidden tab without any warning: save when it is hidden
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushSave()
  })
  // keep this tab's copy marked as alive, so another tab does not take it over
  setInterval(() => saves.pending.size && persistUnsaved(), 10000)
}

// ---------------------------------------------------------------- EN | FI task statement
// Each language has its own editor; the toggle shows one. For the owner the other one is translated a few seconds after
// a save.
async function sha256Hex(s) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(s || '')))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function mountPrompt(lang) {
  if (lang === 'fi') {
    mountEditor('prompt-fi-host', state.promptHtmlFi, (a) => {
      if (a.answerHtml === state.promptHtmlFi) return
      state.promptHtmlFi = a.answerHtml
      state.editedSide = 'fi'
      scheduleSave()
    })
  } else {
    mountEditor('prompt-host', state.promptHtml, (a) => {
      if (a.answerHtml === state.promptHtml) return
      state.promptHtml = a.answerHtml
      state.editedSide = 'en'
      scheduleSave()
    })
  }
}

function scheduleTranslate(delay = 4000) {
  clearTimeout(state.translateTimer)
  if (!state.config?.canTranslate) return
  state.translateTimer = setTimeout(translateIfNeeded, delay)
}

// which statement should the other one follow? null when they are in sync (or it can't be told)
async function translationNeeded(t) {
  const en = state.saved.en || ''
  const fi = state.saved.fi || ''
  const enInSync = t.promptFiSourceHash === (await sha256Hex(en))
  const fiInSync = t.promptFiHash === (await sha256Hex(fi))
  let from = state.pendingFrom
  if (!from) {
    // on opening: only when one is empty, or one was changed elsewhere (e.g. by a task-writing chat)
    if (en.trim() && !fi.trim()) from = 'en'
    else if (fi.trim() && !en.trim()) from = 'fi'
    else if (!enInSync && fiInSync) from = 'en'
    else if (!fiInSync && enInSync && t.promptFiHash) from = 'fi'
  }
  if (from === 'en' && (enInSync || !en.trim())) return null
  if (from === 'fi' && (fiInSync || !fi.trim())) return null
  return from
}

async function translateIfNeeded() {
  const t = state.current
  if (!t || state.translating === t.id || !state.config?.canTranslate) return
  if (unsavedTask(t.id)) return scheduleTranslate(1500) // wait until the latest edit is saved
  const from = await translationNeeded(t)
  if (!from) return
  const target = from === 'en' ? 'fi' : 'en'
  state.pendingFrom = null
  state.translating = t.id
  state.translatingTo = target
  t.translateError = null
  renderLang()
  const targetBefore = target === 'fi' ? state.promptHtmlFi : state.promptHtml
  try {
    const r = await store.translate(t.id, from)
    Object.assign(t, { promptFiSourceHash: r.promptFiSourceHash, promptFiHash: r.promptFiHash })
    if (!r.stale) driveChanged()
    if (r.stale) state.pendingFrom = from
    else if (state.current === t) {
      const targetNow = target === 'fi' ? state.promptHtmlFi : state.promptHtml
      // put the new text in the other editor, unless that one was edited meanwhile
      if (targetNow === targetBefore) {
        if (target === 'fi') state.promptHtmlFi = t.promptHtmlFi = r.promptHtmlFi
        else state.promptHtml = t.promptHtml = r.promptHtml
        state.saved[target] = target === 'fi' ? r.promptHtmlFi : r.promptHtml
        mountPrompt(target)
      }
    }
  } catch (e) {
    t.translateError = e.message
  } finally {
    state.translating = null
    if (state.current === t) {
      renderLang()
      if (!t.translateError && state.pendingFrom) scheduleTranslate(1000)
    }
  }
}

// model output is shown as HTML: keep only harmless markup
// stored HTML as it is shown: only Desq's own tags, and centered lines in their blocks (display.js)
const safeHtml = (html) => {
  const out = Display.displayBlocks(sanitizeHtml(html))
  return out.includes('class="dq-side') ? `<div class="dq-sided">${out}</div>` : out // as tall as what stands at its edge
}
// a task's statement: its tables, links and lists drawn as such (statement.js)
const stmtHtml = (html, opts) => Statement.layOut(safeHtml(html), opts)

function renderLang() {
  const fi = state.lang === 'fi'
  $('#lang-now').textContent = state.lang.toUpperCase()
  $('#lang-btn').setAttribute('aria-label', `${state.lang.toUpperCase()}, language: ${langName(state.lang)}`)
  $('#prompt-host').classList.toggle('hidden', fi)
  $('#prompt-fi-host').classList.toggle('hidden', !fi)
  for (const p of state.parts || []) {
    document.getElementById(`part-${p.id}-en`)?.classList.toggle('hidden', fi)
    document.getElementById(`part-${p.id}-fi`)?.classList.toggle('hidden', !fi)
  }
  const t = state.current
  const auto = state.config?.canTranslate
  const fx = formulaKeyHint()
  $('#prompt-hint').textContent =
    state.translating === t?.id ? (state.translatingTo === 'fi' ? 'Making the Finnish version…' : 'Making the English version…')
    : t?.translateError ? 'Translation failed: ' + t.translateError
    : auto ? (fi ? `Finnish statement. Edit it and the English one follows. ${fx}` : `English statement. Edit it and the Finnish one follows. ${fx}`)
    : fi ? `Finnish statement (optional). ${fx}`
    : `Paste or write the task statement. ${fx}`
  renderStatementViews()
}

function setLang(lang) {
  const before = state.lang
  state.lang = cleanLang(lang)
  try {
    localStorage.setItem('desq-lang', state.lang)
  } catch {}
  // the whole app: menus, pages, messages (public/i18n.js), the statements and the grader's language with them
  const { name, auto } = langOf(state.lang)
  I18n.setUiLang(state.lang, (part) => state.lang === lang && toast(part < 1 ? `Your browser is getting ${name}: ${Math.round(part * 100)}%` : `${name} is ready.`)).then((ok) => {
    if (ok || state.lang !== lang) return state.lang === lang && renderNames()
    setLang(before)
    toast(auto ? `Your browser could not get ${name}.` : `${name} could not be loaded.`)
  })
  if (state.view === 'settings') renderSettingsPage()
  renderLang()
  if (state.current) drawGuidelines()
  TaskPin.refresh()
  if (formulasOpen()) renderFormulas()
  Arrange.refresh()
}

// ---------------------------------------------------------------- steps
function renderSteps(check) {
  renderStepBadges(state.parts?.length ? null : check)
  const host = $('#tab-steps')
  // a task in parts: the check of each part under its label
  if (state.parts?.length) {
    if (!state.parts.some((p) => p.lastCheck?.results?.length)) {
      host.innerHTML = checksHeld()
        ? `<p class="muted">${heldText()} The grading still checks the steps.</p>`
        : '<p class="muted">No steps checked yet. Run “Check steps”: each part is checked on its own.</p>'
      return
    }
    host.innerHTML = state.parts
      .map((p) => `<h3 class="part-steps-head">Part ${esc(p.label)})</h3>${p.lastCheck?.results?.length ? stepsHtml(p.lastCheck) : '<p class="muted">Not checked yet.</p>'}`)
      .join('')
    return
  }
  if (!check || !check.results?.length) {
    host.innerHTML = checksHeld()
      ? `<p class="empty">${heldText()} The grading still checks the steps.</p>`
      : '<p class="empty">Run “Check steps” to compare each formula with the one before it. Write one step per formula; text between formulas such as ⇔ or ⇒ is taken into account.</p>'
    return
  }
  host.innerHTML = stepsHtml(check)
}
function stepsHtml(check) {
  const counts = { ok: 0, warn: 0, error: 0 }
  for (const r of check.results) if (r.status in counts) counts[r.status]++
  const label = { ok: 'OK', warn: 'Check', error: 'Error', info: 'Start', unknown: 'Unverified', help: 'Help' }
  const mark = { ok: 'ok', warn: 'warn', error: 'err', help: 'tip' }
  const unverified = check.results.filter((r) => r.status === 'unknown').length
  return (
    `<div class="step-summary">
      <span class="pill ok">${ic('ok')}${counts.ok} OK</span>
      ${counts.warn ? `<span class="pill warn">${ic('warn')}${counts.warn} to check</span>` : ''}
      ${counts.error ? `<span class="pill error">${ic('close')}${plural(counts.error, 'error', 'errors')}</span>` : ''}
      ${unverified ? `<span class="pill unknown">${unverified} unverified</span>` : ''}
      <span class="muted">${fmtDate(check.at)}</span>
    </div>` +
    check.results
      .map(
        (r) => `<div class="step ${esc(r.status)}">
          <span class="mk ${mark[r.status] || ''}" aria-hidden="true"></span>
          <div class="formula">${mathImg(r.latex)}</div>
          <div class="msg"><span class="badge">${esc(label[r.status] || r.status)}</span>${richText(stepSays(r))}</div>
          ${r.parsed ? `<details class="parsed"><summary>Read as</summary>${mathImg(r.parsed)}</details>` : ''}
        </div>`,
      )
      .join('')
  )
}

async function runCheck({ quiet } = {}) {
  if (!state.current || checksHeld()) return null
  const job = checkJob()
  if (!quiet) {
    setTab('steps')
    revealResults(document.activeElement === $('#check-btn') && '#tab-steps')
  }
  await flushSave()
  return checkTask(job, { quiet })
}
// A run started: on a phone or tablet the results come into view. Started by keyboard, the focus moves to the results,
// since the button is off meanwhile and the focus would fall back to the page.
function revealResults(focusPanel, tab = 'steps') {
  // narrow screens show the answer or the results: the run's tab comes forward
  if (tabsLayout()) setPhoneTab(tab)
  if (focusPanel) $(focusPanel).focus({ preventScroll: true })
}
// narrow screens: Answer, Steps or Grade gets the screen (style.css body[data-ptab])
function setPhoneTab(name) {
  const order = ['answer', 'steps', 'grade']
  const from = order.indexOf(document.body.dataset.ptab)
  document.body.dataset.ptab = name
  mark()
  document.querySelectorAll('#phone-tabs [data-ptab]').forEach((b) => {
    b.setAttribute('aria-selected', String(b.dataset.ptab === name))
    b.tabIndex = b.dataset.ptab === name ? 0 : -1
  })
  if (name !== 'answer') setTab(name)
  // the tab's page comes from the side the tab is on
  const way = from < 0 ? 0 : Math.sign(order.indexOf(name) - from)
  if (way && tabsLayout()) Morph.slide(name === 'answer' ? $('#editor-view > .page') : $('#tab-' + name), way * 22)
}

// ---------------------------------------------------------------- Lean (lean.js)
// The student approves the statement as a Lean theorem, then "Verify with Lean" proves the steps one by one:
// ✓ proved, ✓ with help, ✗ not proved, ? not formalised.
const leanUi = { status: null, timer: null, busy: {}, since: {}, err: {}, feedback: {}, token: 0 }
const leanOpen = () => state.current && !$('#tab-lean').classList.contains('hidden')
const leanTargets = () => (state.parts?.length ? state.parts.map((p) => ({ partId: p.id, label: p.label, obj: p })) : [{ partId: null, label: null, obj: state.current }])
const leanTarget = (partId) => leanTargets().find((x) => (x.partId || null) === (partId || null))

async function openLean() {
  renderLean()
  pollLean(true)
  // the stored Lean data may have changed on the server (an edited statement clears the approval)
  const t = state.current
  try {
    const fresh = await store.get(t.id)
    if (state.current !== t) return
    t.lean = fresh.lean
    for (const p of state.parts || []) p.lean = (fresh.parts || []).find((x) => x.id === p.id)?.lean
    renderLean()
  } catch {}
}

// Is Lean awake? Asking wakes it; while it loads Mathlib the tab asks again every 10 seconds.
async function pollLean(now = false) {
  clearTimeout(leanUi.timer)
  if (!state.config?.canLean) return
  if (!now && !leanOpen() && !Object.keys(leanUi.busy).length) return
  try {
    leanUi.status = await store.leanStatus()
  } catch (e) {
    leanUi.status = { ready: false, starting: true, error: e.message }
  }
  if (leanOpen()) renderLeanStatus()
  if (!leanUi.status?.ready) leanUi.timer = setTimeout(() => pollLean(), 10000)
}
const leanReady = async () => {
  for (let i = 0; i < 60 && !leanUi.status?.ready; i++) {
    await pollLean(true)
    if (!leanUi.status?.ready) await new Promise((r) => setTimeout(r, 10000))
  }
  return Boolean(leanUi.status?.ready)
}

function leanStatusHtml() {
  const s = leanUi.status
  if (!s) return '<p class="lean-status muted" role="status">Checking whether Lean is awake…</p>'
  if (s.available === false) return '<p class="lean-status muted">Lean checking is not set up here.</p>'
  if (s.ready) return `<p class="lean-status muted" role="status"><span class="dot ok" aria-hidden="true"></span>Lean is ready${s.lean ? ` · Lean ${esc(s.lean)}` : ''}${s.mathlib ? ` · Mathlib ${esc(String(s.mathlib).slice(0, 12))}` : ''}</p>`
  return '<p class="lean-status muted" role="status"><span class="dot busy" aria-hidden="true"></span>Lean is starting. After a pause it takes a few minutes to load Mathlib; you can keep working meanwhile.</p>'
}
function renderLeanStatus() {
  const el = $('#tab-lean .lean-status')
  if (el) el.outerHTML = leanStatusHtml()
}

// the request body: the statement (or a part's introduction and its own statement) and the answer, as in the editors
function leanBody(partId) {
  const lang = state.lang === 'fi' ? 'fi' : 'en'
  const intro = extractItems(state.promptHtml || state.promptHtmlFi)
  if (!partId) return { lang, promptItems: intro, items: extractItems(state.answerHtml) }
  const p = state.parts.find((x) => x.id === partId)
  return { lang, partId, promptItems: intro, partPromptItems: extractItems(p.promptHtml || p.promptHtmlFi), items: extractItems(p.answerHtml) }
}

// busy, errors and feedback per task and part: a run keeps going (and its state stays with its task) when another
// task is opened
const leanKey = (partId, id = state.current?.id) => `${id}--${partId || 'task'}`
async function leanDo(partId, action, extra = {}) {
  const t = state.current
  const key = leanKey(partId, t.id)
  if (leanUi.busy[key]) return
  leanUi.busy[key] = action
  leanUi.since[key] = Date.now()
  leanUi.err[key] = null
  renderLean()
  try {
    await flushSave()
    if ((action === 'statement' || action === 'run') && !(await leanReady())) throw new Error('Lean did not start. Try again in a few minutes.')
    let r
    for (let tries = 0; ; tries++) {
      try {
        r = await store.lean(t.id, { action, ...leanBody(partId), ...extra })
        break
      } catch (e) {
        // the checker went to sleep between the status and the request: wait for it and try once more
        if (!/Lean is starting/.test(e.message) || tries) throw e
        leanUi.status = { ready: false, starting: true }
        if (!(await leanReady())) throw e
      }
    }
    const x = state.current?.id === t.id && leanTarget(partId)
    if (x) x.obj.lean = r.lean
    if (action === 'statement') leanUi.feedback[key] = null
    driveChanged()
  } catch (e) {
    leanUi.err[key] = e.message
  } finally {
    delete leanUi.busy[key]
    if (state.current?.id === t.id) renderLean()
  }
}

function renderLean() {
  const host = $('#tab-lean')
  if (!state.current || !host) return
  const targets = leanTargets()
  const parts = targets.length > 1 || targets[0].partId
  host.innerHTML =
    leanStatusHtml() +
    targets.map((x) => `<section class="lean-target" data-part="${esc(x.partId || '')}">${parts ? `<h3 class="part-steps-head">Part ${esc(x.label)})</h3>` : ''}${leanTargetHtml(x)}</section>`).join('') +
    leanHelpHtml()
}

function leanTargetHtml({ partId, obj }) {
  const key = leanKey(partId)
  const lean = obj?.lean || null
  const busy = leanUi.busy[key]
  const err = leanUi.err[key] ? `<div class="error-box">${esc(leanUi.err[key])}</div>` : ''
  const at = leanUi.since[key]
  if (busy === 'statement') return workingView({ title: 'Writing the theorem', line: 'The task becomes a Lean theorem, and Lean checks that it can read it.', paper: safeHtml([state.promptHtml || state.promptHtmlFi, partId && (obj.promptHtml || obj.promptHtmlFi)].filter(Boolean).join('<br>')), at })
  if (!lean) {
    return `${err}<p class="muted">Lean checks a formal version of your steps against a theorem made from the task statement. First Desq writes that theorem; you check that it says what the task says.</p>
      <button type="button" class="btn" data-lean="statement">Formalise the task</button>`
  }
  if (lean.suitable === false) {
    return `${err}<p><strong>Not suitable for this task.</strong> ${esc(lean.reason || '')}</p>
      <p class="muted">Lean is strong on algebra, inequalities, number theory, sequences and basic analysis, and weak on geometry and word problems. The grader still checks the whole answer.</p>
      <button type="button" class="link-btn" data-lean="statement">Try formalising it anyway</button>`
  }
  const approved = Boolean(lean.approvedAt)
  const fb = leanUi.feedback[key]
  let html = `${err}<div class="lean-statement ${approved ? 'approved' : ''}">
      <p class="lean-readable">${esc(lean.readable || '')}</p>
      <details class="lean-code"><summary>The theorem in Lean</summary><pre>${esc(lean.statement)}</pre>${lean.answerType ? `<p class="muted">ANSWER stands for your final answer (${esc(lean.answerType)}): Lean fills it in from your steps, so the statement does not give the answer away.</p>` : ''}</details>
      ${approved ? `<p class="lean-approved"><span aria-hidden="true">✓</span> You approved this statement ${fmtDate(lean.approvedAt)}. <button type="button" class="link-btn" data-lean="change">Change it</button></p>` : ''}
    </div>`
  if (!approved) {
    html += `${lean.statementEdited ? '<p class="muted">The task statement was edited, so check this again.</p>' : ''}
      <p class="muted">Does this say exactly what the task asks, with all its conditions? A wrong statement makes every check meaningless.</p>
      <div class="lean-actions"><button type="button" class="btn primary" data-lean="approve">Approve</button>
      <button type="button" class="btn" data-lean="change">It's not right…</button></div>`
  }
  if (fb != null) {
    html += `<div class="lean-feedback"><label for="lean-fb-${esc(key)}">What is wrong with it? (optional)</label>
      <textarea id="lean-fb-${esc(key)}" rows="2" data-fb="${esc(key)}" placeholder="For example: x must be positive">${esc(fb)}</textarea>
      <div class="lean-actions"><button type="button" class="btn" data-lean="restatement">Formalise again</button> <button type="button" class="link-btn" data-lean="cancel">Cancel</button></div></div>`
  }
  if (!approved) return html
  const held = checksHeld()
  html += `<div class="lean-actions"><button type="button" class="btn primary" data-lean="run" ${busy || held ? 'disabled' : ''} ${held ? `title="${esc(heldText())}"` : ''}>${busy === 'run' ? 'Verifying…' : 'Verify with Lean'}</button>${held ? ` <span class="muted">${esc(heldText())}</span>` : ''}</div>`
  if (busy === 'run') html += workingView({ title: 'Verifying your steps', line: 'Each step is written in Lean and has to be proved. This takes about a minute.', paper: safeHtml(partId ? obj.answerHtml : state.answerHtml), at })
  else if (lean.lastRun) html += leanRunHtml(lean.lastRun, obj)
  return html
}

const LEAN_BADGE = { ok: ['ok', '✓ Proved'], help: ['help', '✓ Proved with help'], fail: ['error', '✗ Not proved'], none: ['unknown', '? Not formalised'] }

function leanRunHtml(run, obj) {
  if (run.unsuitable) return `<p class="muted">${esc(run.reason || 'Lean could not check this answer.')}</p>`
  const c = Lean.counts(run.results)
  const answerItems = extractItems(obj === state.current ? state.answerHtml : obj.answerHtml)
  const changed = run.stepsKey && run.stepsKey !== Lean.stepsKey(Lean.studentSteps(answerItems).steps)
  const verdict = run.proved
    ? run.ok
      ? '<p class="lean-verdict ok"><span aria-hidden="true">✓</span> Lean proved the whole theorem from your steps.</p>'
      : '<p class="lean-verdict help"><span aria-hidden="true">✓</span> Lean proved the theorem, but some steps needed help.</p>'
    : '<p class="lean-verdict error"><span aria-hidden="true">✗</span> Lean could not prove the theorem from your steps.</p>'
  const findingFor = (n) => (run.findings || []).filter((f) => f.step === n)
  const rows = (run.results || [])
    .map((r) => {
      const [cls, label] = LEAN_BADGE[r.status] || ['unknown', r.status]
      const extra =
        r.status === 'fail'
          ? `${r.explanation ? `<p>${esc(r.explanation)}</p>` : ''}${r.claim ? `<p class="lean-claim">Lean could not show: <code>${esc(r.claim)}</code></p>` : ''}${r.goal ? `<p class="lean-claim">Goal left: <code>${esc(r.goal)}</code></p>` : ''}${r.message ? `<details class="parsed"><summary>Lean's message</summary><pre>${esc(r.message)}</pre></details>` : ''}`
          : r.status === 'help'
            ? '<p class="muted">The step is right, but Lean needed a stronger tactic or a helper lemma than the reasoning written here.</p>'
            : r.status === 'none'
              ? `<p class="muted">${esc(r.note || 'Not formalised.')}</p>`
              : ''
      const finds = findingFor(r.n)
        .map((f) => `<p class="lean-finding"><strong>${f.kind === 'conclusion' ? 'The steps do not reach the claim.' : 'Finding.'}</strong> ${esc(f.text)}${f.goal ? ` <code>${esc(f.goal)}</code>` : ''}</p>`)
        .join('')
      return `<div class="step ${cls}"><div class="formula">${mathImg(r.latex)}</div><div class="msg"><span class="badge">${label}</span>${extra}${finds}</div></div>`
    })
    .join('')
  const loose = (run.findings || []).filter((f) => f.step == null || !(run.results || []).some((r) => r.n === f.step))
  return `<div class="lean-run">
    ${verdict}
    ${changed ? '<p class="muted"><strong>Your answer changed since this check.</strong> Verify again to check the new version; the grader only sees a Lean result that matches the answer.</p>' : ''}
    <div class="step-summary">
      <span class="pill ok">${c.ok} proved</span>${c.help ? `<span class="pill help">${c.help} with help</span>` : ''}
      <span class="pill error">${c.fail} not proved</span><span class="pill unknown">${c.none} not formalised</span>
      <span class="muted">${fmtDate(run.at)}</span>
    </div>
    ${run.answerReadable ? `<p class="muted">Your final answer, as Lean read it: <strong>${esc(run.answerReadable)}</strong></p>` : ''}
    ${rows}
    ${loose.map((f) => `<p class="lean-finding">${esc(f.text)}${f.message ? `<details class="parsed"><summary>Lean's message</summary><pre>${esc(f.message)}</pre></details>` : ''}</p>`).join('')}
    ${run.source ? `<details class="lean-code"><summary>The Lean file</summary><pre>${esc(run.source)}</pre></details>` : ''}
    <p class="muted lean-versions">${run.leanVersion ? `Lean ${esc(run.leanVersion)}` : ''}${run.mathlibRev ? ` · Mathlib ${esc(String(run.mathlibRev).slice(0, 12))}` : ''}</p>
  </div>`
}

function leanHelpHtml() {
  return `<details class="lean-help"><summary>What Lean checks</summary><ul>
    <li>Lean checks the formal skeleton of your answer: each formula step is translated into Lean and has to be proved from the steps before it. Your explanations in words are not checked by Lean; the grader reads them.</li>
    <li><strong>✓ Proved</strong> means Lean proved that step of the formal version. The statement you approved is what makes this meaningful, so read it carefully before approving.</li>
    <li><strong>✗ Not proved</strong> means Lean could not prove the step from what came before: often a lost solution, a missing condition (dividing by something that can be zero, squaring both sides) or a missing case.</li>
    <li><strong>? Not formalised</strong> means the step was only words, a picture, or too far for the standard tactics. It is not marked wrong.</li>
    <li><strong>✓ Proved with help</strong> means the step is right, but Lean needed a stronger tactic than your written reasoning. It is shown apart from your own ✓.</li>
    <li>Lean and Mathlib are strong on algebra, inequalities, number theory, sequences and series, and basic real analysis (limits, derivatives, integrals). They are weak on synthetic geometry and on word problems that need modelling; for those the Lean tab says the task is not suitable rather than giving a false ✗.</li>
    <li>Each formalisation and each check counts as one grading in the daily allowance.</li>
  </ul></details>`
}

function bindLean() {
  $('#tab-lean').addEventListener('click', (e) => {
    const b = e.target.closest('[data-lean]')
    if (!b || !state.current) return
    const partId = b.closest('.lean-target')?.dataset.part || null
    const key = leanKey(partId)
    const x = leanTarget(partId)
    const act = b.dataset.lean
    if (act === 'statement') leanDo(partId, 'statement')
    else if (act === 'approve') leanDo(partId, 'approve', { statement: x?.obj?.lean?.statement })
    else if (act === 'run') leanDo(partId, 'run')
    else if (act === 'change') {
      leanUi.feedback[key] = ''
      renderLean()
      $(`#lean-fb-${key}`)?.focus()
    } else if (act === 'cancel') {
      leanUi.feedback[key] = null
      renderLean()
    } else if (act === 'restatement') leanDo(partId, 'statement', { feedback: leanUi.feedback[key] || '' })
  })
  $('#tab-lean').addEventListener('input', (e) => {
    if (e.target.dataset.fb) leanUi.feedback[e.target.dataset.fb] = e.target.value
  })
}

// ---------------------------------------------------------------- grading
// "Graded version: <when that answer was saved>", marked as outdated once the answer on screen is another one
let gradeShown = null
function renderGradedVersion() {
  const el = $('#graded-ver')
  if (!el || !gradeShown || !state.current) return
  const changed = Answer.changedSince(gradeShown, { answerHtml: state.answerHtml, parts: state.parts })
  el.classList.toggle('outdated', changed)
  el.closest('.gv')?.classList.toggle('changed', changed)
  renderGradeBar()
  el.innerHTML = `<span class="gv-when">Graded version: ${esc(fmtDate(Answer.gradedVersionAt(gradeShown)))}</span>${
    changed ? '<span class="pill warn">Outdated</span><span class="gv-note">The answer has changed since this grading. Grade again to grade the answer on screen.</span>' : ''
  }`
}
// the figure steps of the guidelines, as Desq checked them against the answer's figure (server/grade.mjs)
function figureStepsHtml(list) {
  if (!Array.isArray(list) || !list.length) return ''
  return `<div class="g-section fig-steps"><h3>Figure</h3>${list.map((s) => `<div class="crit"><span class="mk ${s.ok ? 'ok' : 'err'}" aria-hidden="true"></span><span>${s.part ? `Part ${esc(s.part)}) · ` : ''}${esc(s.text)}</span><span class="pts">${s.ok ? esc(s.points) : 0}/${esc(s.points)}</span>
    <span class="c-comment">${s.ok ? 'The figure has what the guidelines ask for.' : esc((s.problems || []).join('; ')) + '.'}${(s.notes || []).length ? ` <span class="muted">${esc(s.notes.join('; '))}.</span>` : ''}</span></div>`).join('')}</div>`
}
// The first view after a grading never says what is missing; the full grading is one press away (public/gradeview.js).
// step: '' | 'try' (going on from one's own answer) | 'slip' (its place is lit); found: the slip was found there
const gradeUi = { entry: null, step: '', open: false, found: false, canWay: false }
function renderGrade(entry, { step = '', found = false, open = false } = {}) {
  const host = $('#tab-grade')
  gradeShown = entry || null
  Object.assign(gradeUi, { entry: entry || null, step, found, open, canWay: false })
  if (step !== 'slip' || !found) unlight()
  $('#try-note').innerHTML = ''
  if (Sets.gradingWaits(setOfCurrent())) {
    host.innerHTML = `<p class="muted">${Sets.GRADING_WAITS} Until then the results stay hidden.</p>`
    return
  }
  const t = state.current
  if (!entry) {
    const root = t?.way ? mainRow(t.copyOf) : null
    host.innerHTML = !state.config?.hasApiKey
      ? '<p class="empty">Add your API key to the <code>.env</code> file in the app folder (ANTHROPIC_API_KEY=…) and restart the app to enable grading.</p>'
      : root
        ? newWayView({ firstPoints: root.lastScore == null ? null : Number(root.lastScore), firstMax: Number(root.maxPoints) || 12, tutor: tutorReady() })
        : '<p class="empty">No grading yet. “Grade answer” gives points per criterion and what would earn full points.</p>'
    return
  }
  // the numbers are numbers whatever the stored grading holds (they go into the page as they are)
  const marked = Ways.markEmpty(entry, hasAnswer)
  const g = { ...marked, points: Number(entry.result.points) || 0, max_points: Number(entry.result.max_points) || 0 }
  // official scores exist only in Exams; elsewhere the first grading is the first try (public/learning.js)
  const inExam = Boolean(t && Sets.effectiveMode(t, setOf(rowOf(t.id) || t)) === 'scored')
  const official = inExam && Boolean(entry.official || (entry.id && t?.officialGrade?.gradingId === entry.id))
  const firstTry = !inExam && Boolean(entry.id && t && Learning.firstTryOf(t)?.gradingId === entry.id)
  const mechanical = Boolean(t && Learning.isMechanical(t, setOfCurrent()))
  const all = t?.gradings || []
  const latest = Boolean(entry.id && entry.id === all.at(-1)?.id)
  const before = all[all.findIndex((x) => x === entry || (entry.id && x.id === entry.id)) - 1]?.result
  gradeUi.canWay = Boolean(t && !inExam && !mechanical && !docOpen() && Ways.waysOf([...state.tasks, ...(state.ways || [])], t.id).length < Ways.MAX_WAYS)
  host.innerHTML = gradeView({
    g, points: g.points, max: g.max_points, esc, rich: richText, step, found, mechanical,
    before: before && Number(before.max_points) === g.max_points ? Number(before.points) || 0 : null,
    tutor: tutorReady(), canWay: gradeUi.canWay, secondWay: t?.way || 0, root: t?.copyOf || '', shows: (id) => Profile.showsCourse(state.profile, id),
    tags: official
      ? `<div class="official-tag">${ic('lock')}Official score · locked</div>`
      : inExam
        ? '<div class="official-tag practice">Practice grading</div>'
        : firstTry
          ? `<div class="official-tag practice" title="Your first grading of this task stays as it was">First try${Learning.firstTryOf(t).withHelp ? ' · with help' : ''}</div>`
          : '',
    one: latest ? t.step : null, mayOne: latest && Boolean(store.step) && state.member && state.config?.hasApiKey && !docOpen() && OneStep.mayStep(t, setOfCurrent(), state.config?.lock),
    guest: state.member ? '' : '<div class="note guest-note">This page is saved in this browser only. <button type="button" class="lnk" data-signin>Sign in</button> to keep it, track your progress and follow a path through the lobbies.</div>',
    full: fullGradingHtml(entry, g, official), lock: state.config?.lock,
  })
  if (step) $('#try-note').innerHTML = step === 'try' ? tryNote({ g, points: g.points, max: g.max_points, rich: richText }) : ''
  if (open) toggleFullGrading(true, false)
  if (t?.way && entry.id && entry.id === all.at(-1)?.id) lockWay(t.id, t.copyOf, entry.id)
  renderGradedVersion()
}
// every issue with its fix, the points with their reasons, what would lift the answer further
function fullGradingHtml(entry, g, official) {
  const fa = g.final_answer || {}
  const faCls = fa.correct === true ? 'yes' : fa.correct === false ? 'no' : ''
  const faLabel = !fa.stated ? 'No clear final answer' : fa.correct === true ? 'Final answer correct' : fa.correct === false ? 'Final answer wrong' : 'Final answer'
  const full = g.points >= g.max_points
  const og = state.current?.officialGrade
  const snapshot = official && og
    ? og.parts?.length
      ? og.parts.map((p) => `<h4>${esc(p.label)})</h4>${safeHtml(p.answerHtml)}`).join('')
      : safeHtml(og.answerHtml)
    : ''
  return `<p class="verdict">${richText(g.verdict)}</p>
    ${official && snapshot ? `<details class="submitted"><summary>Answer as submitted</summary><div class="snap">${snapshot}</div></details>` : ''}
    ${Array.isArray(g.parts) && g.parts.length ? `<div class="g-section"><h3>Points per part</h3>${g.parts
      .map((p) => `<div class="crit"><span>Part ${esc(p.label)})</span><span class="pts">${esc(p.points)}/${esc(p.max_points)}</span><span class="c-comment">${richText(p.comments)}</span></div>`)
      .join('')}</div>` : ''}
    <div class="fa ${faCls}"><strong>${faLabel}.</strong> ${richText(fa.comment)}</div>
    ${figureStepsHtml(g.figures)}
    ${(g.issues || []).length ? `<div class="g-section"><h3>Issues</h3>
      ${g.issues
        .map(
          (i) => `<div class="issue ${i.severity === 'major' ? 'major' : 'minor'}"><div class="i-head">${esc(i.severity)} · ${esc(String(i.type).replace('_', ' '))}</div>
          <div>${richText(wholeQuote(i.step))}</div><div>${richText(i.explanation)}</div>
          <div class="i-fix"><strong>Fix:</strong> ${richText(i.fix)}</div></div>`,
        )
        .join('')}</div>` : ''}
    ${g.to_full_points && !full ? `<div class="g-section"><h3>For full points</h3><p>${richText(g.to_full_points)}</p></div>` : ''}
    ${unaskedHtml(g.unasked)}
    ${correctedHtml(g.corrected)}
    ${disputedHtml(g.disputed)}
    ${improvementsHtml(g, full)}
    <div class="g-section"><h3>Points</h3>
      ${(g.criteria || [])
        .map(
          (c) => `<div class="crit"><span class="mk ${Number(c.awarded) >= Number(c.possible) ? 'ok' : Number(c.awarded) > 0 ? 'warn' : 'err'}" aria-hidden="true"></span><span>${richText(c.criterion)}</span><span class="pts">${esc(c.awarded)}/${esc(c.possible)}</span>
          ${c.comment ? `<span class="c-comment">${richText(c.comment)}</span>` : ''}${c.recheck ? '<span class="c-comment">Your work here is the same as last time. The points changed because the earlier grading was wrong here.</span>' : ''}</div>`,
        )
        .join('')}
    </div>
    ${(g.strengths || []).length ? `<div class="g-section"><h3>Strengths</h3><ul class="plain">${g.strengths.map((s) => `<li>${richText(s)}</li>`).join('')}</ul></div>` : ''}
    ${nextOnPathHtml()}
    ${g.check ? `<div class="usage">${checkedBy(g.check)}</div>` : ''}
    <div class="usage">${entry.model === 'sample' ? '<span>An example, written by hand</span>' : esc(modelName(entry.model))} · ${fmtDate(entry.at)}${entry.usage ? ` · ${Number(entry.usage.input_tokens) || 0} in / ${Number(entry.usage.output_tokens) || 0} out tokens` : ''}</div>`
}
// the button at the lower edge stays where it is: only what is over it changes places
function toggleFullGrading(open, moved = true) {
  const gv = $('#tab-grade .gv')
  if (!gv?.querySelector('.gv-full')) return
  gradeUi.open = open
  gv.classList.toggle('moved', moved)
  gv.classList.toggle('is-open', open)
  gv.querySelector('.gv-first').hidden = open
  gv.querySelector('.gv-full').hidden = !open
  gv.querySelector('.gv-toggle').setAttribute('aria-expanded', String(open))
  $('#tab-grade').scrollTop = 0
}
const answerHosts = () => (state.parts?.length ? state.parts.map((p) => $(`#part-${p.id}-answer`)) : [$('#answer-host')]).filter(Boolean)
const statementHosts = () => [$('#prompt-view'), ...(state.parts || []).map((p) => $(`#part-${p.id}-view`))].filter(Boolean)
function gradeAct(act, el) {
  const t = state.current
  if (act === 'full' || act === 'polish') return toggleFullGrading(act === 'polish' || !gradeUi.open)
  if (act === 'lock' || act === 'shut') {
    // it does not open: the point is to look for it. The way there answers instead
    el.closest('.gv-lock')?.classList.add('asked')
    const go = $(`#tab-grade .gv-go .lead${el.closest('.gv').classList.contains('changed') ? '.gv-regrade' : ':not(.gv-regrade)'}`)
    go?.classList.remove('nudge')
    requestAnimationFrame(() => go?.classList.add('nudge'))
    return
  }
  if (!t) return
  if (act === 'back') return gradingNow.has(t.id) ? stopGrading(t.id) : renderGrade(gradeUi.entry)
  if (act === 'way') return tryAnotherWay(standsAt(t))
  if (act === 'learn' || act === 'hint') {
    const kind = $('#tab-grade .gv')?.dataset.kind
    return tutor?.send(I18n.t(act === 'hint' ? 'Give me a hint for another way to do this' : kind === 'empty' ? 'Help me get started with what I have not answered yet' : kind === 'idea' ? 'Help me find the idea that my answer is missing' : 'Help me see where my answer has gaps'))
  }
  if (act === 'through' || act === 'picture') {
    // the message is what the student could have written; the server tells Desq AI how to go about it (LOW in tutor.mjs)
    const g = { ...gradeUi.entry.result }
    return tutor?.send(I18n.t(act === 'picture' ? 'Show me a picture of what this task is about' : 'My answer is far from done. Help me see this task from another side'), { kind: act === 'picture' ? 'picture' : 'way', points: Number(g.points) || 0, max: Number(g.max_points) || 0, lost: Ways.lossOf(g)?.lost || '' })
  }
  if (act === 'step') return askStep(t, el)
  if (act === 'slip') return showSlip()
  if (act === 'grade') return runGrade()
  if (act === 'fix' && Answer.changedSince(gradeUi.entry, { answerHtml: state.answerHtml, parts: state.parts })) return runGrade()
  if (act === 'try' || act === 'fix') {
    if (act === 'try') renderGrade(gradeUi.entry, { step: 'try' })
    if (tabsLayout()) setPhoneTab('answer')
    if (touchOnly()) return // the keyboard waits until the answer is tapped
    // a task in parts: the first part that did not get all its points
    const short = (gradeUi.entry.result.parts || []).find((p) => Number(p.points) < Number(p.max_points))
    const part = short && state.parts?.find((p) => p.label === short.label)
    const box = editorIn(part ? $(`#part-${part.id}-answer`) : answerHosts()[0])
    if (box) focusEditorEnd(box)
  }
}
// the one worked step (server/onestep.mjs): made once for the task, then it stands over every grading that follows
async function askStep(t, el) {
  if (el.getAttribute('aria-busy') === 'true') return
  el.setAttribute('aria-busy', 'true')
  el.querySelector('small').textContent = I18n.t('Working it out and checking it…')
  try {
    t.step = await store.step(t.id, state.lang === 'fi' ? 'fi' : 'en')
  } catch (e) {
    toast(e.message)
  }
  if (state.current !== t || !gradeUi.entry) return
  renderGrade(gradeUi.entry, { step: gradeUi.step, found: gradeUi.found, open: gradeUi.open })
  if (t.step) $('#tab-grade .gv-one')?.scrollIntoView({ block: 'nearest' })
}
// "Show me the slip": its place in the answer and the formula to compare it with are lit, with a note beside it
function showSlip() {
  const slip = Ways.cleanSlip(gradeUi.entry?.result?.slip)
  if (!slip) return
  if (tabsLayout()) setPhoneTab('answer')
  const host = answerHosts().find((h) => Spot.holds(h, slip.quote))
  const other = slip.against ? [...statementHosts(), ...answerHosts()].find((h) => Spot.holds(h, slip.against)) : null
  const found = host ? Spot.light([{ host, quote: slip.quote }, ...(other ? [{ host: other, quote: slip.against }] : [])])[0] : null
  renderGrade(gradeUi.entry, { step: 'slip', found: Boolean(found), open: false })
  if (found) {
    noteAt(found, `<b>${richText(slip.what)}.</b><span>${richText(slip.hint)}</span>`)
    comeIntoView(found)
  } else if (tabsLayout()) setPhoneTab('grade')
}
let spotNote = null // { el, at, seen }
function noteAt(at, html) {
  spotNote?.el.remove()
  spotNote?.seen?.disconnect()
  const box = at.host.closest('.block')
  const el = document.createElement('div')
  el.className = 'spot-note'
  el.setAttribute('role', 'status')
  el.innerHTML = html
  box.append(el)
  el.onclick = () => el.remove() // a tap takes the note off what is under it; the light stays
  const place = () => {
    const b = box.getBoundingClientRect()
    const r = at.rect()
    if (!r.height) return
    const beside = at.lineEnd() - b.left + 24
    const under = beside + el.offsetWidth > b.width - 12
    el.classList.toggle('under', under)
    el.style.left = `${under ? Math.max(12, Math.min(r.left - b.left - 12, b.width - el.offsetWidth - 12)) : beside}px`
    el.style.top = `${under ? r.bottom - b.top + 12 : r.top - b.top + r.height / 2 - el.offsetHeight / 2}px`
  }
  const seen = typeof ResizeObserver === 'function' ? new ResizeObserver(place) : null
  seen?.observe(at.host)
  spotNote = { el, at, seen }
  place()
}
function comeIntoView(at) {
  const r = at.first()
  const main = scroller()
  if (r.top > 120 && r.bottom < innerHeight - 120) return
  main.scrollBy({ top: r.top - innerHeight / 3, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
}
// the light goes as soon as something is written, or another task or grading opens
function unlight() {
  Spot.clear()
  if (!spotNote) return
  spotNote.el.remove()
  spotNote.seen?.disconnect()
  spotNote = null
}
function writtenIn() {
  const slip = Boolean(spotNote)
  unlight()
  // the panel says in words what was lit
  if (slip && gradeUi.step === 'slip' && gradeUi.found) renderGrade(gradeUi.entry, { step: 'slip', open: gradeUi.open })
}
// Desq AI said "look here again": those places of the answer, lit until something is written
function tutorLook(quotes) {
  if (!tutorTask() || (!quotes.length && spotNote)) return
  unlight()
  const places = quotes.map((quote) => ({ quote, host: answerHosts().find((h) => Spot.holds(h, quote)) })).filter((p) => p.host)
  const found = places.length ? Spot.light(places).filter(Boolean) : []
  if (found[0] && !tabsLayout()) comeIntoView(found[0])
}
const tutorReady = () => Boolean(tutor && tutorOn() && tutorTask() && !docOpen())

// ---- the ways of a task (public/ways.js): the first answer keeps its points, each other way has a clean page
function renderWays() {
  const t = state.current
  const nav = $('#ways')
  if (!t || docOpen()) return void (nav.innerHTML = '')
  const rows = Ways.waysOf([...state.tasks, ...(state.ways || [])], t.id)
  const last = rows.at(-1)
  nav.innerHTML = waysNav(rows, t.id, { esc, canAdd: last?.lastScore != null && rows.length < Ways.MAX_WAYS })
}
async function tryAnotherWay(rootId) {
  const rows = Ways.waysOf([...state.tasks, ...(state.ways || [])], rootId)
  // one that is begun and not graded comes first
  const begun = rows.find((r) => r.way && r.lastScore == null)
  if (begun) return openTaskAnywhere(begun.id)
  if (rows.length >= Ways.MAX_WAYS || tryAnotherWay.busy) return
  tryAnotherWay.busy = true
  try {
    await flushSave()
    const t = await store.get(rootId)
    const way = Math.max(1, ...rows.map((r) => r.way || 1)) + 1
    const copy = await store.create({
      title: `${t.title || 'Untitled task'} · way ${way}`,
      subject: t.subject, source: t.source, maxPoints: t.maxPoints, tools: toolsOf(t, setOf(rowOf(t.id) || t)),
      promptHtml: t.promptHtml || '', promptHtmlFi: t.promptHtmlFi || '', guidelines: t.guidelines || '',
      parts: t.parts?.length ? t.parts.map((p) => ({ id: p.id, label: p.label, maxPoints: p.maxPoints, promptHtml: p.promptHtml || '', promptHtmlFi: p.promptHtmlFi || '', answerHtml: '', answerText: '' })) : undefined,
      copyOf: rootId, way, gradingMode: 'drill',
    })
    driveChanged()
    await loadTasks()
    await openTaskAnywhere(copy.id)
  } catch (e) {
    toast('Could not open a new way: ' + e.message)
  } finally {
    tryAnotherWay.busy = false
  }
}
// Narrow screens, the Grade tab with a grading on it: the bar at the bottom offers what comes after a grade (Try
// again, and the next task of the set or grading again) instead of Check steps / Grade answer
function nextUngraded(t) {
  const set = t ? setOf(rowOf(t.id) || t) : null
  if (!set || hideScores(set)) return null
  const ts = tasksOf(set)
  const i = ts.findIndex((x) => x.id === standsAt(t))
  return [...ts.slice(i + 1), ...ts.slice(0, Math.max(0, i))].find((x) => x.lastScore == null) || null
}
function renderGradeBar() {
  const t = state.current
  const shown = Boolean(t && $('#tab-grade .g-top'))
  $('#results').toggleAttribute('data-graded', shown)
  if (!shown) return
  if (academy.at(rowOf(t.id))) renderSetNav() // the stone may be done by this grading
  const next = moveTarget(t)
  const b = $('#gb-next')
  b.dataset.next = next ? '1' : ''
  b.innerHTML = next ? `Move on${ic('next')}` : 'Grade again'
  b.disabled = !next && $('#grade-btn').disabled
  const gv = $('#tab-grade .gv')
  $('#gb-try').textContent = gv.classList.contains('changed') ? 'Grade again' : gv.dataset.kind === 'full' && gradeUi.canWay ? 'Another way' : gv.dataset.kind === 'empty' ? 'Answer the rest' : 'Try again'
}
// "Next on your path": the next task of the set that is not graded yet (signed in)
function nextOnPathHtml() {
  const t = state.current
  if (!t || !state.member) return ''
  const set = setOf(rowOf(t.id) || t)
  if (hideScores(set)) return ''
  const walk = academy.at(rowOf(t.id))
  if (walk) {
    const to = walk.next && state.tasks.find((x) => (x.packRef || x.id) === walk.next.key)
    return `<div class="note next-card"><div class="eyebrow" style="margin-bottom: 6px">Next on the road</div><p>${to ? `Task ${walk.i + 2} of ${walk.tasks.length} · ${esc(nameOf(to) || 'Untitled task')}` : walk.next ? `Task ${walk.i + 2} of ${walk.tasks.length}` : 'That was the last task of this set.'}</p>
      ${to ? `<a class="lnk" href="#${esc(to.id)}">Next task →</a>` : academy.finished(rowOf(t.id)) ? '<button type="button" class="lnk" data-walk-on>On to the next set →</button>' : '<a class="lnk" href="#academy">Back to the road →</a>'}</div>`
  }
  if (!set) return ''
  const ts = tasksOf(set)
  const n = nextUngraded(t)
  const left = ts.filter((x) => x.lastScore == null && x.id !== t.id).length
  if (!n) return `<div class="note next-card a-${areaOf(set.lobby)}"><div class="eyebrow" style="margin-bottom: 6px">Next on your path</div><p>Every task of ${esc(setLabel(set) || 'this set')} is graded.</p>${set.lobby ? `<a class="lnk" href="#lobby=${esc(set.lobby)}/${esc(set.topic)}">The next level →</a>` : `<a class="lnk" href="#set=${esc(set.id)}">The set →</a>`}</div>`
  return `<div class="note next-card a-${areaOf(set.lobby)}"><div class="eyebrow" style="margin-bottom: 6px">Next on your path</div>
    <div class="row"><span class="tile" aria-hidden="true">${(set.lobby ? glyphHtml(set.lobby) : AREA_GLYPH.none)}</span><span>Task ${ts.indexOf(n) + 1} of ${ts.length} · ${esc(nameOf(n) || 'Untitled task')}<span class="ns">${left === 1 ? `One more task finishes ${esc(setLabel(set) || 'the set')}` : `${left} tasks left in ${esc(setLabel(set) || 'the set')}`}</span></span></div>
    <a class="lnk" href="#${esc(n.id)}" style="display: inline-block; margin-top: 8px">Next task →</a></div>`
}

// "How to improve": shown whenever the answer is not flawless, also at full points
const TIP_GROUPS = [
  ['points', 'Costs points'],
  ['clarity', 'Clearer for the grader'],
  ['polish', 'Polish'],
]
// what only the marking guidelines want: nothing was lost for it, and what a strict grader could take is said
const unaskedHtml = (list) => (!list?.length ? '' : `<div class="g-section unasked"><h3>Not asked, nothing lost</h3>${list
  .map((u) => `<div class="crit"><span>${richText(u.demand)}</span><span class="pts">${esc(u.points)} p</span><span class="c-comment">${u.board
    ? 'The question does not ask for this, so it is not required. The exam board’s guide wants it, which looks like a mistake there: in the exam it could have cost you these points.'
    : 'The question does not ask for this, so it is not required. The marking guidelines want it, which looks like a mistake in them or in this copy of the task: a strict grader could take these points.'}</span></div>`)
  .join('')}</div>`)
// where the question went before the guidelines because the graders agreed, and where they did not and the guidelines hold
const signed = (d) => `${d.effect === 'down' ? '−' : '+'}${Number(d.points)} p`
const departuresHtml = (title, list, points, line) => (!list?.length ? '' : `<div class="g-section departures"><h3>${title}</h3>${list
  .map((d) => `<div class="crit"><span>${richText(d.demand)}</span><span class="pts">${points(d)}</span><span class="c-comment">${richText(d.reason)}</span><span class="c-comment">${line(d)}</span></div>`)
  .join('')}</div>`)
const correctedHtml = (list) => departuresHtml('The question goes before the guidelines', list, signed, (d) => d.kind === 'missing'
  ? 'The question asks for this and the marking guidelines leave it out. The graders agreed, so it counts.'
  : 'The marking guidelines look wrong here. The graders agreed, so the points follow the question.')
const disputedHtml = (list) => departuresHtml('Disputed, the guidelines hold', list, (d) => `${Number(d.points)} p`, (d) => d.effect === 'down'
  ? 'A grader would take these points although the marking guidelines do not. The graders did not agree on it, so they were not taken.'
  : 'A grader would give these points against the marking guidelines. The graders did not agree on it, so they were not given.')
// two graders mark every answer; what they said when they did not agree
const checkedBy = (c) => (!c?.given ? '' : c.given.length < 2 ? 'Graded once: the second grader did not answer' : c.agree ? (c.settled ? 'Two graders gave the same points, a third looked at one place again' : 'Two graders agreed') : c.given[0] === c.given[1] ? 'Two graders disagreed on where the points are, a third settled it' : c.settled ? `Two graders disagreed (${c.given.map(Number).join(' and ')} p), a third settled it` : `Two graders disagreed (${c.given.map(Number).join(' and ')} p)`)
function improvementsHtml(g, full) {
  const tips = Array.isArray(g.improvements) ? g.improvements : []
  if (!tips.length) {
    return full && Array.isArray(g.improvements) ? '<div class="improve perfect"><h3>How to improve</h3><p>Nothing to add: this is a model answer.</p></div>' : ''
  }
  const groups = TIP_GROUPS.map(([key, label]) => {
    const list = tips.filter((t) => (t.priority || 'clarity') === key)
    if (!list.length) return ''
    return `<div class="tip-group ${key}"><div class="tip-label">${label}</div><ul>${list
      .map((t) => `<li>${richText(t.tip)}${t.example ? `<div class="tip-example">${richText(t.example)}</div>` : ''}</li>`)
      .join('')}</ul></div>`
  }).join('')
  const intro = full
    ? 'Full points, but not a perfect answer yet. These would make it closer to a model answer:'
    : 'Most important first:'
  return `<div class="improve"><h3>How to improve</h3><p class="muted">${intro}</p>${groups}</div>`
}

// the other attempts at the same task: the original and its copies (copyOf), newest first
function attemptsHtml() {
  const t = state.current
  if (!t) return ''
  const root = t.copyOf || t.id
  const others = state.tasks.filter((x) => x.id !== t.id && (x.id === root || x.copyOf === root)).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
  if (!others.length) return ''
  return `<h3 class="attempts-head">Earlier attempts</h3><ul class="attempts">${others
    .map((x) => {
      const hide = hideScores(setOf(x))
      const score = x.lastScore != null && !hide ? `<span class="h-pts">${x.lastScore}/${x.maxPoints || 12}</span>` : `<span class="muted small">${x.lastScore != null ? 'graded' : 'not graded'}</span>`
      return `<li><a href="#${esc(x.id)}" data-attempt="${esc(x.id)}">${esc(nameOf(x) || 'Untitled task')}</a><span class="muted small">${esc(fmtDate(x.gradedAt || x.createdAt))}</span>${score}</li>`
    })
    .join('')}</ul>`
}
function renderHistory() {
  const host = $('#tab-history')
  const gs = state.current?.gradings || []
  if (gs.length && Sets.gradingWaits(setOfCurrent())) {
    host.innerHTML = '<p class="muted">Hidden until the exam is submitted.</p>'
    return
  }
  if (!gs.length) {
    host.innerHTML = '<p class="muted">No gradings yet. Every grading is kept here with a snapshot of the answer it graded.</p>' + attemptsHtml()
    return
  }
  const max = Number(state.current.maxPoints) || 12
  const inExam = Sets.effectiveMode(state.current, setOfCurrent()) === 'scored'
  const ftId = Learning.firstTryOf(state.current)?.gradingId
  const isOfficial = (g) => inExam && Boolean(g.official || (g.id && state.current.officialGrade?.gradingId === g.id))
  host.innerHTML =
    historyChart(gs, max, isOfficial) +
    trailSection() +
    gs
      .map((g, i) => ({ g, i }))
      .reverse()
      .map(({ g, i }) => `<button type="button" class="hist" data-i="${i}"><span>${fmtDate(g.at)}${isOfficial(g) ? '<span class="h-tag">Official</span>' : !inExam && g.id && g.id === ftId ? '<span class="h-tag">First try</span>' : ''}</span><span class="h-pts ${scoreClass(g.result.points, g.result.max_points)}">${g.result.points}/${g.result.max_points}</span></button>`)
      .join('') +
    attemptsHtml()
}
// Where the points of each grading come from, row by row (public/gradetrail.js). at: the grading looked at; all: the
// words of a big miss are shown too, asked for in this task only
const trailUi = { id: null, at: -1, count: 0, all: false }
const ITEM_TEXT = { br: () => '\n', text: (i) => i.value, math: (i) => ` $${i.value}$ `, figure: () => ' [figure] ', image: () => ' [picture] ' }
const answerText = (html) => extractItems(html).map((i) => ITEM_TEXT[i.kind](i)).join('').replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{2,}/g, '\n').trim()
function trailSection() {
  const t = state.current
  const count = t.gradings.length
  if (trailUi.id !== t.id) Object.assign(trailUi, { id: t.id, all: false, count: 0 })
  if (trailUi.count !== count) Object.assign(trailUi, { count, at: count - 1 })
  const day = (at) => fmtDate(at).replace(/,?\s+\d{1,2}:\d{2}$/, '')
  const oneDay = new Set(t.gradings.map((g) => day(g.at))).size === 1
  const when = (at) => (oneDay && fmtDate(at).match(/\d{1,2}:\d{2}$/)?.[0]) || day(at)
  return trailHtml({ trail: trailOf(t, { toText: answerText, lock: state.config?.lock }), at: trailUi.at, all: trailUi.all, esc, rich: richText, when, checked: checkedBy, diff: diffHtml })
}
function trailAct(e) {
  const b = e.target.closest('[data-trail], [data-trail-all], [data-trail-open], [data-trail-copy]')
  const t = state.current
  if (!b || !t) return
  if (b.dataset.trailOpen) {
    renderGrade(t.gradings[Number(b.dataset.trailOpen)])
    setTab('grade')
    return
  }
  if (b.dataset.trailCopy != null) {
    navigator.clipboard.writeText(trailText(t, { toText: answerText, title: nameOf(t), lock: state.config?.lock })).then(
      () => toast(Ways.guideOpen(t, state.config?.lock) ? 'All gradings copied, with the answers and the guidelines. Paste them into a chat or a document.' : 'All gradings copied, with the answers. Comments and guidelines come along once the full grading is open.'),
      () => toast('The browser did not allow copying.'),
    )
    return
  }
  if (b.dataset.trail) trailUi.at = Number(b.dataset.trail)
  else trailUi.all = !trailUi.all
  const left = $('#tab-history .ht-scroll').scrollLeft
  $('#tab-history .ht-box').outerHTML = trailSection()
  $('#tab-history .ht-scroll').scrollLeft = left
  $(b.dataset.trail ? `#tab-history [data-trail="${trailUi.at}"]` : '#tab-history [data-trail-all]')?.focus({ preventScroll: true })
}
// The scores of a task's gradings, oldest first: one column each (the last 40), the latest in the space's colour.
// A column opens its grading.
function historyChart(all, maxDefault, isOfficial) {
  const first = Math.max(0, all.length - 40)
  const gs = all.slice(first)
  const maxOf = (g) => Number(g.result.max_points) || maxDefault
  const sameMax = gs.every((g) => maxOf(g) === maxOf(gs[0]))
  const m = maxOf(gs[0])
  // gridlines at 0, half and full marks: in points when every grading had the same maximum, else in per cent
  const ticks = sameMax ? [m, m % 2 ? null : m / 2, 0] : ['100%', '50%', '0%']
  const day = (at) => fmtDate(at).replace(/\s+\d{1,2}:\d{2}$/, '')
  const time = (at) => (fmtDate(at).match(/\d{1,2}:\d{2}$/) || [''])[0]
  const oneDay = day(gs[0].at) === day(gs.at(-1).at)
  const xLabel = (g) => (oneDay ? time(g.at) || day(g.at) : day(g.at))
  const cols = gs
    .map((g, k) => {
      const i = first + k
      const pts = g.result.points
      const pct = Math.max(0, Math.min(100, (100 * pts) / maxOf(g)))
      const latest = k === gs.length - 1
      const tip = `${fmtDate(g.at)} · ${pts}/${maxOf(g)}${isOfficial(g) ? ' · Official' : ''}`
      // the tooltip leans inwards near the ends, so it stays inside the panel
      const side = latest && gs.length > 1 ? ' tip-end' : k === 0 || k < gs.length / 3 ? ' tip-start' : k >= (2 * gs.length) / 3 ? ' tip-end' : ''
      return `<button type="button" class="hc-col${latest ? ' latest' : ''}${side}" data-i="${i}" data-tip="${esc(tip)}" aria-label="${esc(tip)}. Open this grading" style="--h:${pct.toFixed(1)}%">${latest && gs.length <= 8 ? `<span class="hc-val">${pts}/${maxOf(g)}</span>` : ''}<span class="hc-bar"></span></button>`
    })
    .join('')
  const label = `Scores of ${gs.length === 1 ? 'the grading' : `the last ${gs.length} gradings, oldest first`}: ${gs.map((g) => `${g.result.points}/${maxOf(g)}`).join(', ')}`
  return `<figure class="hchart" role="group" aria-label="${esc(label)}">
    <div class="hc-y" aria-hidden="true">${ticks.map((t) => `<span>${t ?? ''}</span>`).join('')}</div>
    <div class="hc-plot"><div class="hc-grid" aria-hidden="true"><i></i><i></i><i></i></div><div class="hc-cols">${cols}<div class="hc-x" aria-hidden="true"><span>${esc(xLabel(gs[0]))}</span>${gs.length > 1 ? `<span>${esc(xLabel(gs.at(-1)))}</span>` : ''}</div></div></div>
  </figure>`
}

// The Grade tab while the open task is graded: public/gradeview.js draws it over the answer that is graded
function showGrading() {
  const answers = [state.answerHtml, ...(state.parts || []).map((p) => p.answerHtml)].filter(hasAnswer)
  const run = gradingNow.get(state.current.id)
  $('#tab-grade').innerHTML = gradingView({ max: state.current.maxPoints, stage: run?.stage, at: run?.at, stop: Boolean(run?.id), paper: answers.map((h) => `<div>${safeHtml(h)}</div>`).join('') })
}
// the step check is done: the words change, the light goes on without a jump
function gradingStage(id, run, stage) {
  if (gradingNow.get(id) !== run || run.stage === stage) return
  run.stage = stage
  const p = openCopy(id) && $('#tab-grade .gw-stage')
  if (p) p.replaceWith(Object.assign(document.createElement('p'), { className: 'gw-stage', textContent: STAGES[stage] }))
}
// "Go back" while it grades, for a press by mistake: the tab shows what it showed before, and the result is not kept,
// so it never becomes the first try. When the server had already kept it, runGrade shows it after all.
function stopGrading(id) {
  const run = gradingNow.get(id)
  if (!run?.id) return
  run.stopped = true
  gradingNow.delete(id)
  updateCheckButtons()
  renderList()
  if (openCopy(id)) {
    renderGrade(run.back.entry, run.back)
    if (run.back.ptab && tabsLayout()) setPhoneTab(run.back.ptab)
    else setTab(run.back.tab)
  }
  if (run.sent) store.stopGrade(id, run.id).catch(() => {})
}
// Grades the open task. Several gradings can run at once (one per task): the result goes to the task it was
// started for and shows only if that task is open; otherwise a toast says it is ready and opens it.
async function runGrade() {
  if (!state.current) return
  if (!state.config?.hasApiKey) {
    renderGrade(null)
    setTab('grade')
    return
  }
  const t0 = state.current
  const id = t0.id
  if (gradingNow.has(id)) return
  if (Sets.gradingWaits(setOfCurrent())) {
    setTab('grade')
    $('#tab-grade').innerHTML = `<p class="muted">${Sets.GRADING_WAITS}</p>`
    return
  }
  if (Sets.effectiveMode(t0, setOfCurrent()) === 'scored' && !t0.officialGrade && !confirm("Exam task: your first grading is the official score and can't be redone.")) return
  // what is graded is what the editors hold now, whichever task is open when the result comes back
  await Pictures.settled() // one that was just added is graded too
  await followed()
  if (state.current?.id !== id || gradingNow.has(id)) return
  collectEditors()
  const title = $('#title').value.trim() || t0.title || 'Untitled task'
  const req = gradeRequest(state)
  const job = checksHeld(t0) ? null : checkJob()
  const pressed = document.activeElement === $('#grade-btn')
  const run = {
    title, stage: job ? 'steps' : 'read', at: Date.now(), id: crypto.randomUUID(),
    back: { entry: gradeUi.entry, step: gradeUi.step, found: gradeUi.found, open: gradeUi.open, tab: document.querySelector('.tabs button.active')?.dataset.tab || 'grade', ptab: document.body.dataset.ptab || '' },
  }
  gradingNow.set(id, run)
  updateCheckButtons()
  setTab('grade')
  showGrading()
  revealResults(pressed && '#tab-grade', 'grade')
  renderList()
  try {
    await flushSave()
    if (job) await checkTask(job, { quiet: true, auto: true })
    if (run.stopped) return
    gradingStage(id, run, 'read')
    const { after, ...entry } = await gradeSaved(id, req, t0, run)
    if (entry.stopped) return
    if (gradingNow.get(id) === run) gradingNow.delete(id)
    const open = openCopy(id)
    for (const t of new Set([t0, open])) {
      if (!t) continue
      // a copy opened after the server saved the grading has it already
      if (!(t.gradings || []).some((g) => (entry.id && g.id === entry.id) || g.at === entry.at)) t.gradings = [...(t.gradings || []), entry]
      takeGuidelines(t, after)
      if (after) {
        t.officialGrade = after.officialGrade || undefined
        if (after.firstTry) t.firstTry = after.firstTry
        if (after.lastCheck) t.lastCheck = after.lastCheck
      }
    }
    if (after && open) {
      for (const pc of after.partChecks || []) {
        const p = state.parts?.find((x) => x.id === pc.id)
        if (p && pc.lastCheck) p.lastCheck = pc.lastCheck
      }
    }
    driveChanged()
    const ref = open || t0
    const row = rowOf(id)
    if (row) gradedRow(row, entry, after)
    if (!open) redrawPage() // the lobby or set that was opened meanwhile counts it at once
    // a Review task shows what it was once it is graded
    if (state.review?.blind === id) revealReview()
    if (open) {
      renderGuidelinesLock(open, { keep: true })
      giveWay($('#results')) // the line of the scores may be new
      if (after) {
        renderSteps(open.lastCheck)
        renderScoreLine()
      }
      const before = open.gradings.at(-2)?.result
      if (!gradingNow.has(id)) renderGrade(entry) // (not over a grading that was started after this one was called off)
      const view = $('#tab-grade > .gv:not(.gw)')
      view?.classList.add('landed')
      const opens = (r) => Ways.mayOpen(Number(r.points), Number(r.max_points), state.config?.lock)
      if (before && !still() && !opens(before) && opens(entry.result)) unlocks(view)
      const part = (r) => (Number(r?.max_points) > 0 ? Math.min(100, (100 * Number(r.points)) / Number(r.max_points)) || 0 : 0)
      sweep(view?.querySelector('.ring'), part(before) < part(entry.result) ? part(before) : 0, part(entry.result))
      setTimeout(() => view?.classList.remove('landed'), 700) // or it would land again when the full grading closes
      renderHistory()
      renderWays()
    }
    // Ada or Alan is glad with the student at full points, which the page shows at the same moment
    if (taskShown(id) && Number(entry.result.max_points) > 0 && Number(entry.result.points) >= Number(entry.result.max_points)) tutor?.cheer()
    else if (taskShown(id)) tutor && lookOver($('#tab-grade .ring'))
    if (!taskShown(id)) toast(`Grading ready: ${title} ${entry.result.points}/${entry.result.max_points}`, null, { open: () => openTaskAnywhere(id) })
  } catch (e) {
    if (run.stopped) return
    gradingNow.delete(id)
    if (openCopy(id)) $('#tab-grade').innerHTML = `<div class="error-box">${esc(e.message)}</div>`
    if (!taskShown(id)) toast(`Grading failed: ${title}: ${e.message}`, null, { open: () => openTaskAnywhere(id) })
  } finally {
    if (gradingNow.get(id) === run) gradingNow.delete(id)
    updateCheckButtons()
    renderList()
  }
}

// ---------------------------------------------------------------- tabs, events
function setTab(name) {
  document.querySelectorAll('.tabs button').forEach((b) => {
    const on = b.dataset.tab === name
    b.classList.toggle('active', on)
    b.setAttribute('aria-selected', String(on))
    b.tabIndex = on ? 0 : -1
  })
  for (const t of ['steps', 'grade', 'lean', 'history', 'versions']) $('#tab-' + t).classList.toggle('hidden', t !== name)
  // narrow screens: History, Versions or Lean bring the results forward (no phone tab is theirs)
  if (!['steps', 'grade'].includes(name) && document.body.dataset.ptab) {
    document.body.dataset.ptab = 'more'
    document.querySelectorAll('#phone-tabs [data-ptab]').forEach((b) => b.setAttribute('aria-selected', 'false'))
  }
  // the phone tabs follow a tab picked while the results show
  if ((name === 'steps' || name === 'grade') && document.body.dataset.ptab && document.body.dataset.ptab !== 'answer') {
    document.body.dataset.ptab = name
    document.querySelectorAll('#phone-tabs [data-ptab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.ptab === name)))
  }
  if (name === 'versions') loadVersions()
  if (name === 'lean') openLean()
  const trail = name === 'history' && $('#tab-history .ht-scroll')
  if (trail) trail.scrollLeft = trail.scrollWidth // the newest gradings
}

// ---------------------------------------------------------------- version history (versions.js)
// The last 50 saved versions. A preview shows what restoring one changes; restoring makes a new version.
const versionsUi = { taskId: null, list: [], key: null, token: 0, ptoken: 0 }
let mdModule = null
const loadMd = () => (mdModule ||= import('./mdconv.js').catch((e) => {
  mdModule = null
  throw e
}))
const versionsOpen = () => state.current && !$('#tab-versions').classList.contains('hidden')
function fmtWhen(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  const today = new Date()
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  if (d.toDateString() === today.toDateString()) return `Today ${time}`
  if (d.toDateString() === new Date(today - 864e5).toDateString()) return `Yesterday ${time}`
  return fmtDate(iso)
}
async function loadVersions() {
  const t = state.current
  if (!t) return
  const host = $('#tab-versions')
  const token = ++versionsUi.token
  if (versionsUi.taskId !== t.id) {
    versionsUi.taskId = t.id
    versionsUi.key = null
    versionsUi.list = []
    host.innerHTML = '<p class="muted">Loading versions…</p>'
  }
  if (state.dirty) await flushSave()
  let list
  try {
    list = await store.listVersions(t.id)
  } catch (e) {
    if (token === versionsUi.token) host.innerHTML = `<div class="error-box">${esc(e.message)}</div>`
    return
  }
  if (token !== versionsUi.token || state.current?.id !== t.id) return
  const same = list.length === versionsUi.list.length && list.every((v, i) => v.key === versionsUi.list[i].key && v.savedAt === versionsUi.list[i].savedAt)
  versionsUi.list = list
  if (!list.length) {
    host.innerHTML = '<p class="muted">No earlier versions yet. Desq keeps the last 50 saved versions of this task (your edits, edits made in Google Drive, and restores), so you can go back to any of them.</p>'
    return
  }
  if (same && host.querySelector('.versions')) return
  if (!list.some((v) => v.key === versionsUi.key)) versionsUi.key = (list[1] || list[0]).key
  renderVersions()
}
function renderVersions() {
  const { list, key } = versionsUi
  $('#tab-versions').innerHTML =
    `<ol class="versions" aria-label="Saved versions, newest first">${list
      .map(
        (v, i) => `<li><button type="button" class="version${v.key === key ? ' active' : ''}" data-key="${v.key}" aria-pressed="${v.key === key}">
          <span class="v-time">${esc(fmtWhen(v.savedAt))}</span><span class="v-via">${i === 0 ? '<span class="v-now">Now</span>' : ''}${esc(Versions.VIA_LABEL[v.via] || 'Saved')}</span></button></li>`,
      )
      .join('')}</ol><div class="version-preview" id="version-preview"></div>`
  if (key) showVersion(key)
}
function diffHtml(a, b) {
  const ops = Versions.diffWords(a, b)
  return ops
    .map(([op, text], i) => {
      if (op === '+') return `<ins>${esc(text)}</ins>`
      if (op === '-') return `<del>${esc(text)}</del>`
      if (text.length <= 240) return esc(text)
      // a long stretch that stays the same: only its ends
      const head = i === 0 ? '' : text.slice(0, 90)
      const tail = i === ops.length - 1 ? '' : text.slice(-90)
      return `${esc(head)}<span class="diff-gap" aria-label="unchanged text"> … </span>${esc(tail)}`
    })
    .join('')
}
// the open task as it is in the editors (saved: loadVersions saves first)
const openTaskFields = () => Versions.fieldsOf({ ...state.current, parts: state.parts || [] })
async function showVersion(key) {
  const t = state.current
  const pv = $('#version-preview')
  if (!t || !pv) return
  versionsUi.key = key
  document.querySelectorAll('#tab-versions .version').forEach((b) => {
    b.classList.toggle('active', b.dataset.key === key)
    b.setAttribute('aria-pressed', String(b.dataset.key === key))
  })
  const token = ++versionsUi.ptoken
  pv.innerHTML = '<p class="muted">Loading…</p>'
  let v
  let md
  try {
    ;[v, md] = await Promise.all([store.getVersion(t.id, key), loadMd()])
  } catch (e) {
    if (token === versionsUi.ptoken) pv.innerHTML = `<div class="error-box">${esc(e.message)}</div>`
    return
  }
  if (token !== versionsUi.ptoken || state.current?.id !== t.id) return
  const toText = (html) => md.htmlToMd(html || '').trim()
  const changes = Versions.changedText(openTaskFields(), v.fields, toText)
  const meta = versionsUi.list.find((x) => x.key === key) || v
  pv.innerHTML = `<div class="v-head"><strong>${esc(fmtWhen(meta.savedAt))}</strong> · ${esc(Versions.VIA_LABEL[meta.via] || 'Saved')}</div>
    ${
      changes.length
        ? `<p class="hint">Restoring this version: <del>red</del> goes away, <ins>green</ins> comes back.</p>` +
          changes.map((c) => `<h4 class="diff-field">${esc(c.label)}</h4><div class="diff">${diffHtml(c.a, c.b) || '<span class="muted">(empty)</span>'}</div>`).join('')
        : '<p class="muted">The same as the task now.</p>'
    }
    <div class="v-actions"><button type="button" class="btn primary" id="version-restore"${changes.length ? '' : ' disabled'}>Restore this version</button></div>`
  $('#version-restore').onclick = () => restoreVersion(key)
}
async function reloadOpenTask(id) {
  state.dirty = false
  await loadTasks()
  if (state.current?.id === id || !state.current) await openTask(id)
  setTab('versions')
}
async function restoreVersion(key) {
  const t = state.current
  if (!t) return
  await flushSave()
  const meta = versionsUi.list.find((x) => x.key === key)
  const btn = $('#version-restore')
  if (btn) {
    btn.disabled = true
    btn.textContent = 'Restoring…'
  }
  try {
    const now = (await store.listVersions(t.id))[0]?.key // the task as it is now, for Undo
    await store.restoreVersion(t.id, key)
    driveChanged()
    versionsUi.key = null
    await reloadOpenTask(t.id)
    toast(`Restored the version from ${fmtWhen(meta?.savedAt)}.`, now && now !== key ? async () => {
      await store.restoreVersion(t.id, now)
      driveChanged()
      versionsUi.key = null
      await reloadOpenTask(t.id)
    } : undefined)
  } catch (e) {
    toast('Could not restore: ' + e.message)
    if (btn) {
      btn.disabled = false
      btn.textContent = 'Restore this version'
    }
  }
}

// ---------------------------------------------------------------- Review by skill (learning.js)
// Review tests skills, not tasks: a skill that went wrong comes back in an unseen task about 3, 7 and 21 days later.
// While it is solved the task shows only "Review"; its title, lobby and skills are revealed once it is graded.
// The rows Review and Progress work from:
function learningRows(list = state.tasks) {
  return list.map((t) => {
    const set = setOf(t)
    return { ...t, skills: Learning.skillsOf(t, set), level: Learning.levelOf(t, set), group: set?.lobby ? `${set.lobby}/${set.topic}` : set?.id || 'own' }
  })
}
const inSpace = (t) => spaceOf(t.subject) === state.space
// tasks of an exam stay out: an exam that is not submitted hides its results, and its tasks are never served
const examSet = (t) => setOf(t)?.mode === 'exam'
function reviewModel() {
  return Learning.reviewPlan(learningRows(state.tasks.filter(inSpace)), { hidden: (t) => hideScores(setOf(t)), eligible: (t) => !examSet(t) })
}
const reviewInSpace = () => reviewModel().items
const reviewBlind = (t) => Boolean(t && state.review?.blind === t.id)
function openReview() {
  return Morph.morph(openReview0, { view: 'review' })
}
async function openReview0() {
  depart()
  saveScroll()
  state.current = null
  state.dirty = false
  if (state.review) state.review.blind = null
  applyReviewBlind()
  renderConflict()
  showView('review')
  setRoute('review')
  loadQuicker()
  renderList()
  if (isPhone()) setSidebar(false)
  restoreScroll(viewKey())
}
const WEEKDAY_FMT = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
const fmtDay = (iso) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : WEEKDAY_FMT.format(d) // a formatter throws where toLocaleDateString did not
}
function renderReview() {
  const quicker = another.panel(quickerModel().review.map((way) => ({ way, task: rowOf(way.id) })))
  const { items, needsTasks, states } = reviewModel()
  const coming = [...states.values()].filter((st) => st.weak && !st.isDue && !needsTasks.includes(st.skill)).sort((a, b) => String(a.due).localeCompare(String(b.due)))
  // Tasks due: one lit panel (it stays still) with the tasks as rows on glass, each a button; "Start" opens the first.
  const tone = Lit.toneOf(null, { space: state.space })
  const rows = items.map((x, i) => `<li class="review-row"><button type="button" class="lit-row" data-review="${esc(x.task.id)}"><span class="rv-n" aria-hidden="true">${i + 1}</span><span class="t">Review task ${i + 1}</span><span class="n">${esc(x.task.maxPoints || 12)} p</span>${Lit.CHEV}</button></li>`)
  const lead = rows.length
    ? `<li class="rv-lead ${Lit.litCls(tone)}" style="${Lit.styleOf(tone)}">${Lit.artHtml(tone)}
        <div class="rv-head"><p class="rv-eye">Due now</p><h2>${plural(rows.length, 'task', 'tasks')} to review</h2><p class="rv-sub">Each is a task you have not seen yet. What it is shows once it is graded.</p>
        <button type="button" class="lit-pill" data-review="${esc(items[0].task.id)}">Start${Lit.CHEV}</button></div>
        <ol class="lit-glass rv-rows" aria-label="Tasks to review">${rows.join('')}</ol></li>`
    : `<li class="empty-note rv-none"><span class="rv-tick" aria-hidden="true"><svg class="ic" viewBox="0 0 16 16"><path d="M3 8.5 6.5 12 13 4.5"/></svg></span><p>Nothing to review right now.</p><p class="muted">A skill comes here about 3, 7 and then 21 days after a first try that was not done, with a task you have not seen yet.</p></li>${quicker ? '' : `
      <li class="rv-lead rv-sample ${Lit.litCls(tone)}" style="${Lit.styleOf(tone)}" aria-label="An example of Review with tasks due">${Lit.artHtml(tone)}
        <span class="rv-tag">Example</span>
        <div class="rv-head"><p class="rv-eye">Due now</p><h2>3 tasks to review</h2><p class="rv-sub">This is how Review looks when skills come back. Each is a task you have not seen yet; what it is shows once it is graded.</p>
        <span class="lit-pill" aria-hidden="true">Start${Lit.CHEV}</span></div>
        <ol class="lit-glass rv-rows" aria-hidden="true">${[6, 12, 6].map((p, i) => `<li class="review-row"><span class="lit-row"><span class="rv-n">${i + 1}</span><span class="t">Review task ${i + 1}</span><span class="n">${p} p</span>${Lit.CHEV}</span></li>`).join('')}</ol></li>`}`
  const later = coming.length ? `<li class="rv-later"><p class="eyebrow">Coming up</p><ul>${coming.slice(0, 6).map((st) => `<li><span class="t">${esc(st.skill)}</span><span class="d">${esc(fmtDay(st.due))}</span></li>`).join('')}</ul>${coming.length > 6 ? `<p class="muted small">and ${coming.length - 6} more</p>` : ''}</li>` : ''
  const needs = needsTasks.length ? `<li class="empty-note"><p class="muted small">${plural(needsTasks.length, 'weak skill has', 'weak skills have')} no task left that you have not seen: <a href="#progress">see Progress</a>.</p></li>` : ''
  $('#review-list').innerHTML = lead + quicker + later + needs
}

// ---------------------------------------------------------------- Another way (another.js, server/another.mjs)
// state.quicker: what publicWay (methods.js) says about solved tasks with a quicker way, null until asked. The way
// itself is not in it before it is found.
const wayDay = (iso) => (!iso || new Date(iso).toDateString() === new Date().toDateString() ? 'Today' : DAY_FMT.format(new Date(iso)))
const wayPlace = (t) => {
  const set = setOf(t)
  const lobby = set?.lobby || String(t.packRef || '').split('/')[0] || null
  return lobby ? { lobby, title: lobbyTitle(lobby), text: `${lobbyTitle(lobby)} · ${Lobbies.levelShort(Learning.levelOf(t, set))}` } : { lobby: null, title: '', text: '' }
}
const another = createAnother({ esc, rich: richText, name: (t) => nameOf(t) || 'Untitled task', place: wayPlace, glyph: glyphHtml, area: areaOf, day: wayDay, plural: (n, one, many) => plural(n, one, many) })
const quickerModel = () => waysModel(state.quicker, { has: (id) => { const t = rowOf(id); return Boolean(t && inSpace(t) && !hideScores(setOf(t))) } })
const quickerOf = (id) => (state.quicker || []).find((w) => w.id === id)
const secondWays = (id) => Ways.waysOf([...state.tasks, ...(state.ways || [])], id).filter((r) => r.way)
function keepQuicker(way) {
  if (way) state.quicker = [...(state.quicker || []).filter((w) => w.id !== way.id), way]
}
// asked again each time Review, Progress or a task's page opens; the page is drawn again only when something is new
let quickerAsked = null
function loadQuicker() {
  if (!state.config?.ways || !store.quicker) return Promise.resolve([])
  quickerAsked ||= store.quicker().then((ways) => {
    const changed = JSON.stringify(ways) !== JSON.stringify(state.quicker)
    state.quicker = ways
    if (changed && state.reviewView) renderReview()
    if (changed && $('#pg-ways')) $('#pg-ways').innerHTML = methodsHtml()
    return ways
  }).catch(() => state.quicker || []).finally(() => (quickerAsked = null))
  return quickerAsked
}
function openWay(id) {
  return Morph.morph(() => openWay0(id), { view: 'way' })
}
async function openWay0(id) {
  depart()
  saveScroll()
  state.current = null
  state.dirty = false
  renderConflict()
  const host = $('#way-view')
  if (state.wayView !== id) host.innerHTML = '<div class="skeleton-list" aria-label="Loading"><div></div><div></div></div>'
  showView('way')
  state.wayView = id
  setRoute('way=' + id)
  renderList()
  renderCrumb()
  if (isPhone()) setSidebar(false)
  scroller().scrollTop = 0
  await renderWay(id)
}
async function renderWay(id) {
  const host = $('#way-view')
  try {
    // the lobby's name and colour come with the catalog
    await Promise.all([quickerOf(id) ? null : loadQuicker(), catalog ? null : loadCatalog().catch(() => {})])
    const way = quickerOf(id)
    const row = rowOf(id)
    if (state.wayView !== id) return
    if (!way || !row) {
      host.innerHTML = '<div class="empty-note"><p>There is nothing here to look for.</p><p class="muted"><a href="#review">Back to Review</a></p></div>'
      return
    }
    if (way.found) {
      const next = quickerModel().review.find((w) => w.id !== id)
      host.innerHTML = another.foundPage({ way, task: row, next: next ? { way: next, task: rowOf(next.id) } : null })
      return
    }
    const t = await store.get(id)
    if (state.wayView !== id) return
    const part = (p) => `<p><b>${esc(p.label)})</b></p>${statementHtml(p.promptHtml, p.promptHtmlFi)}`
    const statement = stmtHtml(statementHtml(t.promptHtml, t.promptHtmlFi) + (t.parts || []).map(part).join(''))
    host.innerHTML = another.askPage({ way, task: row, statement, tries: secondWays(id).length, tutor: Boolean(state.config?.tutor) })
  } catch (e) {
    if (state.wayView === id) host.innerHTML = `<div class="error-box">${esc(e.message)}</div>`
  }
}
// the buttons of a task's page
async function wayAct(what, b) {
  const id = state.wayView
  const way = quickerOf(id)
  if (!way || b.disabled) return
  if (what === 'tutor') return tutor?.open()
  b.disabled = true
  try {
    if (what === 'try') return await tryAnotherWay(id)
    const next = await store.quickerDo(id, what)
    keepQuicker(next)
    if (what === 'hint' && state.wayView === id) await another.showHint($('#way-view'), { way: next, tries: secondWays(id).length, tutor: Boolean(state.config?.tutor), still: stillOn() || matchMedia('(prefers-reduced-motion: reduce)').matches })
    if (what === 'later') {
      if (state.wayView === id) openReview()
      toast('It comes back in two weeks. Progress has it under Methods.')
    }
  } catch (e) {
    toast(e.message)
  } finally {
    b.disabled = false
  }
}
// a second way was graded (public/gradeview.js leaves an empty #way-locked): is it the quicker one? Asked once for
// each grading; the panel may be drawn many times
const wayVerdicts = new Map()
async function lockWay(taskId, rootId, gradingId) {
  if (!state.config?.ways || !$('#way-locked')) return
  const slot = () => (state.current?.id === taskId ? $('#way-locked') : null)
  try {
    if (!wayVerdicts.has(gradingId)) {
      if (!quickerOf(rootId)) await loadQuicker()
      if (!quickerOf(rootId)) return
      wayVerdicts.set(gradingId, store.quickerDo(rootId, 'found', { taskId }))
    }
    const out = await wayVerdicts.get(gradingId)
    keepQuicker(out.way)
    if (slot() && out.way) slot().innerHTML = another.verdict(out)
  } catch (e) {
    wayVerdicts.delete(gradingId)
    if (slot()) slot().innerHTML = `<p class="muted small">${esc(e.message)}</p>`
  }
}
// open a Review task: blind until graded; the queue is the one shown when it started
async function startReview(id) {
  const queue = reviewInSpace().map((x) => x.task.id)
  state.review = { blind: id, queue: queue.includes(id) ? queue : [id, ...queue] }
  await openTaskAnywhere(id)
}
function applyReviewBlind() {
  const blind = reviewBlind(state.current)
  $('#editor-view').classList.toggle('review-blind', blind)
  document.body.classList.toggle('review-blind', blind)
  const note = $('#review-note')
  if (!note) return
  if (blind) {
    const q = state.review.queue
    note.innerHTML = `<span><b>Review</b><span class="muted"> · task ${q.indexOf(state.current.id) + 1 || 1} of ${q.length || 1}. What this task is and which skills it tests show once it is graded; the notebook list waits until then.</span></span>`
    note.classList.remove('hidden')
  } else if (state.current && state.review?.revealed === state.current.id) {
    const t = state.current
    const set = setOf(rowOf(t.id) || t)
    const where = set?.lobby ? `${lobbyTitle(set.lobby)} › ${topicTitle(set.lobby, set.topic)} › ${Lobbies.levelShort(set.level)}` : set ? set.title || 'Untitled set' : 'Not in a set'
    const skills = Learning.skillsOf(t, set)
    const next = state.review.queue.find((x) => x !== t.id && !(rowOf(x)?.lastScore != null))
    note.innerHTML = `<span><b>Review: ${esc(nameOf(t) || 'Untitled task')}</b><span class="muted"> · ${esc(where)}${skills.length ? ` · skills: ${esc(skills.join(', '))}` : ''}</span></span>
      <span class="review-note-go">${next ? `<button type="button" class="btn small primary" data-review="${esc(next)}">Next review task</button>` : ''}<a class="btn small ghost" href="#review">Back to Review</a></span>`
    note.classList.remove('hidden')
  } else note.classList.add('hidden')
}
function revealReview() {
  if (!state.review) return
  state.review.revealed = state.review.blind
  state.review.blind = null
  applyReviewBlind()
  renderTaskHead()
  renderScoreLine()
  renderCrumb()
  renderList()
}
// the task's statement in a new drill task (copyOf the first one), with an empty answer, outside any set
async function tryAgain(id) {
  await flushSave()
  const t = await store.get(id)
  const root = t.copyOf || t.id
  const family = state.tasks.filter((x) => x.id === root || x.copyOf === root)
  const base = (rowOf(root)?.title || t.title || 'Untitled task').replace(/ · try \d+$/, '')
  const copy = await store.create({
    title: `${base} · try ${family.length + 1}`,
    subject: t.subject, source: t.source, maxPoints: t.maxPoints, tools: toolsOf(t, setOf(rowOf(t.id) || t)),
    promptHtml: t.promptHtml || '', promptHtmlFi: t.promptHtmlFi || '', guidelines: t.guidelines || '',
    parts: t.parts?.length ? t.parts.map((p) => ({ id: p.id, label: p.label, maxPoints: p.maxPoints, promptHtml: p.promptHtml || '', promptHtmlFi: p.promptHtmlFi || '', answerHtml: '', answerText: '' })) : undefined,
    copyOf: root,
    gradingMode: 'drill',
  })
  driveChanged()
  await loadTasks()
  await openTaskAnywhere(copy.id)
  toast('A fresh copy with an empty answer. The earlier attempts are under History.', async () => {
    await store.remove(copy.id)
    driveChanged()
    if (state.current?.id === copy.id) closeTask()
    await loadTasks()
  })
}
// the whole task, answer included; an exam task gives a drill copy linked to it (copyOf)
async function duplicateTask() {
  if (!state.current) return
  await flushSave()
  const t = await store.get(state.current.id)
  const scored = Sets.effectiveMode(t, setOf(rowOf(t.id) || t)) === 'scored'
  const copy = await store.create({
    title: `${t.title || 'Untitled task'} (copy)`,
    subject: t.subject, source: t.source, maxPoints: t.maxPoints, tools: toolsOf(t, setOf(rowOf(t.id) || t)),
    promptHtml: t.promptHtml || '', promptHtmlFi: t.promptHtmlFi || '', guidelines: t.guidelines || '',
    parts: t.parts?.length ? t.parts.map((p) => ({ id: p.id, label: p.label, maxPoints: p.maxPoints, promptHtml: p.promptHtml || '', promptHtmlFi: p.promptHtmlFi || '', answerHtml: p.answerHtml || '', answerText: p.answerText || '' })) : undefined,
    ...(scored ? { copyOf: t.copyOf || t.id } : {}),
    ...(t.deck ? { deck: t.deck } : {}),
  })
  if (t.answerHtml && !t.parts?.length) await store.update(copy.id, { answerHtml: t.answerHtml, answerText: t.answerText || '' })
  driveChanged()
  await loadTasks()
  await openTaskAnywhere(copy.id)
  toast(scored ? 'Duplicated as a drill copy (a copy never gets an official score).' : 'Duplicated.', async () => {
    await store.remove(copy.id)
    driveChanged()
    if (state.current?.id === copy.id) closeTask()
    await loadTasks()
  })
}

// ---------------------------------------------------------------- the progress page (B5, progress.js)
const progressUi = { token: 0, later: {} }
// What is folded in on Progress is drawn when it is opened: in a big notebook it is half of the page.
function drawLater(e) {
  const fold = e.target.closest?.('details[data-later]')
  if (!fold || (e.type !== 'toggle' && !e.target.closest('summary'))) return
  fold.lastElementChild.innerHTML = progressUi.later[fold.dataset.later]?.() || ''
  delete fold.dataset.later
}
function openProgress() {
  return Morph.morph(openProgress0, { view: 'progress' })
}
async function openProgress0() {
  const still = depart()
  saveScroll()
  state.current = null
  state.dirty = false
  renderConflict()
  showView('progress')
  setRoute('progress')
  if (state.quicker) loadQuicker()
  renderList()
  if (isPhone()) setSidebar(false)
  const ready = progressReady()
  if (!ready) restoreScroll(viewKey())
  await settleSaves()
  if (still()) await renderProgress()
  if (state.toMethods && still()) $('#pg-methods')?.scrollIntoView({ block: 'center' })
  else if (ready && still()) restoreScroll(viewKey())
  state.toMethods = false
}
const pctText = (v) => (v == null ? '–' : `${v}%`)
const pctClass = (v) => (v == null ? '' : v >= 75 ? 'good' : v >= 45 ? 'mid' : 'low')
// the larger sparkline: one bar per grading (the last 60), the average of the last five as a line
function trendSvg(trend) {
  const pts = trend.slice(-60)
  if (pts.length < 2) return '<p class="muted">The trend shows once there are two gradings.</p>'
  const W = 600
  const H = 150
  const bw = W / pts.length
  const y = (pct) => H - (H - 10) * (pct / 100)
  const roll = pts.map((_, i) => {
    const w = pts.slice(Math.max(0, i - 4), i + 1)
    return w.reduce((a, p) => a + p.pct, 0) / w.length
  })
  const bars = pts
    .map((p, i) => `<rect class="tr-bar ${pctClass(p.pct)}" x="${(i * bw + bw * 0.15).toFixed(1)}" y="${y(p.pct).toFixed(1)}" width="${(bw * 0.7).toFixed(1)}" height="${(H - y(p.pct)).toFixed(1)}" rx="2"><title>${esc(p.title)} · ${p.pct}% · ${esc(fmtDate(p.at))}</title></rect>`)
    .join('')
  const line = roll.map((v, i) => `${(i * bw + bw / 2).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
  const label = `Trend of the last ${pts.length} gradings, ${fmtDate(pts[0].at)} to ${fmtDate(pts.at(-1).at)}: the average of five went from ${Math.round(roll[4] ?? roll.at(-1))}% to ${Math.round(roll.at(-1))}%`
  return `<figure class="trend"><svg viewBox="0 0 ${W} ${H + 2}" role="img" aria-label="${esc(label)}" preserveAspectRatio="none">
      <line class="grid" x1="0" x2="${W}" y1="${y(50)}" y2="${y(50)}" /><line class="grid" x1="0" x2="${W}" y1="${y(100)}" y2="${y(100)}" />
      ${bars}<polyline class="roll" points="${line}" /></svg>
    <figcaption class="muted small"><span>${esc(fmtDate(pts[0].at))}</span><span>bars: each grading · line: average of the last five · grid: 50% and 100%</span><span>${esc(fmtDate(pts.at(-1).at))}</span></figcaption></figure>`
}
const miniSpark = (trend) =>
  trend.length
    ? `<span class="pg-spark" aria-hidden="true">${trend
        .slice(-16)
        .map((p) => `<i class="${pctClass(p.pct)}" style="height:${Math.max(8, p.pct)}%"></i>`)
        .join('')}</span>`
    : ''
// mechanical drills (level m) are counted apart: done, and accuracy (first tries that were right)
const mechText = (m) => `<span class="pg-mech small" title="Mechanical drills: graded on the result and no wrong step, kept out of first-try averages, skills and Review. Accuracy: the first tries that were right.">mechanical: ${m.done}/${m.total} done · ${m.accuracy != null ? `${m.accuracy}% accuracy` : 'no accuracy yet'}</span>`
function statLine(x) {
  const parts = [`<span class="pg-done" title="Done: the latest grading has no major issue and at least 5/6 of the points, or you moved on${x.movedOn ? ` (${x.movedOn} moved on below that)` : ''}">${x.done}/${x.total} done</span>`, `<span class="pg-avg ${pctClass(x.firstAvg)}" title="First-try average: the first grading of each task">first try ${pctText(x.firstAvg)}</span>`]
  if (x.skills?.length) parts.push(`<span class="muted small" title="Mastered: done at the first try without help on two different tasks at least a week apart${x.mastered.length ? `: ${esc(x.mastered.join(', '))}` : ''}">${x.mastered.length}/${x.skills.length} skills mastered</span>`)
  if (x.purpleCount) parts.push(`<span class="pg-purple small" title="University-level sets">purple ${pctText(x.purpleAvg)}</span>`)
  if (x.mechanical) parts.push(mechText(x.mechanical))
  return parts.join('')
}
function methodsHtml() {
  const { found, open } = quickerModel()
  const withTask = (way) => ({ way, task: rowOf(way.id) })
  return another.methods({ found: found.map(withTask), open: open.map(withTask) })
}
async function renderProgress() {
  const host = $('#progress-body')
  const token = ++progressUi.token
  if (!progressReady()) host.innerHTML = '<div class="skeleton-list" aria-label="Loading"><div></div><div></div><div></div></div>'
  let docs
  try {
    // the lobbies' names and topics come with the catalog
    ;[docs] = await Promise.all([progressDocs(), loadCatalog().catch(() => []), state.quicker ? null : loadQuicker()])
  } catch (e) {
    host.innerHTML = `<div class="error-box">${esc(e.message)}</div>`
    return
  }
  if (token !== progressUi.token || !state.progressView) return
  const bandStats = $('#pg-band-stats')
  // each space keeps its own progress
  docs = docs.filter((d) => spaceOf(d.subject) === state.space)
  const m = Progress.progressModel(docs, state.sets)
  const o = m.overall
  if (!o.total) {
    if (bandStats) bandStats.innerHTML = ''
    host.innerHTML = `<div class="empty-note"><p>No ${SPACE_NAME[state.space].toLowerCase()} tasks yet.</p><p class="muted">Write and grade a few tasks; their scores, the trend and the most frequent issues show here.</p></div>`
    return
  }
  // this week: the share of points and the quality of the gradings since Monday
  const week0 = startOfWeek()
  const wk = docs.flatMap((d) => (hideScores(setOf(rowOf(d.id) || d)) ? [] : d.gradings)).filter((g) => new Date(g.at) >= week0)
  const wkPct = wk.length ? Math.round((100 * wk.reduce((a, g) => a + g.points / (g.max || 12), 0)) / wk.length) : null
  const qs = docs.flatMap((d) => (hideScores(setOf(rowOf(d.id) || d)) ? [] : d.gradings.slice(-1))).map((g) => g.quality).filter((q) => Number.isFinite(q))
  const avgQ = qs.length ? Math.round(qs.reduce((a, b) => a + b, 0) / qs.length) : null
  const stat = (mark, value, label) => `<div class="card stat">${mark}<span><b>${value}</b><span class="l">${label}</span></span></div>`
  const stats = [
    stat('<span class="mk b ok" aria-hidden="true"></span>', `${o.done}<span class="muted small"> / ${o.total}</span>`, o.avg != null ? `tasks done · now ${pctText(o.avg)} on average` : 'tasks done'),
    stat('<span class="tile a-none" aria-hidden="true">%</span>', pctText(wkPct), wk.length ? `of points this week · ${plural(wk.length, 'grading', 'gradings')}` : 'of points this week · none yet'),
    // a card shows only once it has something to say
    avgQ != null ? stat('<span class="tile" style="--acs: var(--purple-soft); --act: var(--purple)" aria-hidden="true">Q</span>', avgQ, 'average quality, latest gradings') : '',
    stat('<span class="tile a-none" aria-hidden="true">1</span>', pctText(o.firstAvg), o.firstCount ? `first-try average · ${plural(o.firstCount, 'task', 'tasks')}` : 'first-try average · none yet'),
    o.mechanical ? stat('<span class="lvb l-m" style="width: 32px; height: 32px; font-size: 12px" aria-hidden="true">M</span>', `${o.mechanical.done}<span class="muted small"> / ${o.mechanical.total}</span>`, `mechanical done · ${o.mechanical.accuracy != null ? `${o.mechanical.accuracy}% accuracy` : 'no accuracy yet'}`) : '',
  ].join('')
  // by lobby and level: what each lobby holds and what of it is done (public/progress.js lobbyTable)
  const ltb = progressLobbyTable()
  const plob = lobbyTableHtml(ltb)
  // the summary: the lobby you are working on now, and your week by day and hour of day
  const summary = `<section class="pg-now" aria-labelledby="pg-now-h"><div class="sech"><h2 id="pg-now-h">Summary</h2></div><div class="pgn-grid">${nowLobbyHtml(nowLobbyId(docs), ltb, docs)}${weekHtml(docs)}</div></section>`
  // weak spots: the level sets (or other sets) with the lowest average, done at least once
  const weakSets = [...m.lobbies.flatMap((l) => l.topics.flatMap((tp) => tp.sets.map((st) => ({ ...st, lobby: l.lobby, topic: tp.topic })))), ...m.groups.flatMap((g) => g.sets)]
    .filter((x) => !x.hidden && x.avg != null && x.avg < 75)
    .sort((a, b) => a.avg - b.avg)
    .slice(0, 3)
  const weak = weakSets.map((x) => `<li class="li a-${areaOf(x.lobby)}"><span class="tile" aria-hidden="true">${(x.lobby ? glyphHtml(x.lobby) : AREA_GLYPH.none)}</span><span class="x"><a href="#set=${esc(x.id)}" data-set="${esc(x.id)}">${x.lobby ? lobbyTex(`${topicTitle(x.lobby, x.topic)} · ${Lobbies.levelShort(x.level)}`) : esc(x.title)}</a><span>${x.avg}% · ${x.done} of ${x.total} done</span></span><a class="btn small" href="#set=${esc(x.id)}" data-set="${esc(x.id)}">Practise</a></li>`).join('')
  // the numbers sit on the page's own band (index.html, craft.css)
  if (bandStats) bandStats.innerHTML = stats
  const top3 = `${summary}
    <div class="cols pg-cols pgn-cols">
      <section class="pg-sec"><div class="sech"><h2>Most frequent issues</h2><span class="muted small">in each task's latest grading</span></div><div id="pg-issues">${issuesByType(m)}</div></section>
      <section class="pg-side"><div class="sech"><h2>Weak spots</h2><span class="muted small">lowest scores first</span></div>${weak ? `<ul class="list">${weak}</ul>` : '<p class="note">No weak spots: every set done so far averages 75% or more.</p>'}</section>
    </div>
    <div id="pg-ways">${methodsHtml()}</div>
    <section class="pg-sec pg-bylobby" aria-labelledby="pg-bl-h"><div class="sech"><h2 id="pg-bl-h">By lobby and level</h2><span class="muted small">done of all the tasks, as each lobby counts them</span></div>${plob}</section>`
  const more = () => {
    const card = (label, value, sub = '', cls = '') => `<div class="pg-card ${cls}"><div class="pg-label">${label}</div><div class="pg-value">${value}</div>${sub ? `<div class="muted small">${sub}</div>` : ''}</div>`
    const cards = [
      card('Tasks done', `${o.done}/${o.total}`, `no major issue and at least 5/6 of the points, or moved on${o.movedOn ? ` (${o.movedOn})` : ''} · ${o.graded} graded`),
      card('First-try average', pctText(o.firstAvg), 'the first grading of each task', pctClass(o.firstAvg) || 'none'),
      card('Average now', pctText(o.avg), 'the latest grading of each task', pctClass(o.avg) || 'none'),
      card('Skills mastered', `${o.mastered.length}/${o.skills.length}`, 'done at the first try, without help, on two tasks a week apart'),
      o.mechanical ? card('Mechanical', `${o.mechanical.done}/${o.mechanical.total}`, `done · ${o.mechanical.accuracy != null ? `${o.mechanical.accuracy}% accuracy over ${plural(o.mechanical.tried, 'first try', 'first tries')}` : 'no accuracy yet'}; not in averages or skills`) : '',
      o.purpleCount ? card('Purple', pctText(o.purpleAvg), `${o.purpleDone}/${o.purpleCount} done in university-level sets`, 'purple') : '',
    ].join('')
    const groups = m.groups
      .map(
        (g) => `<div class="pg-course"><div class="pg-row pg-head"><span class="pg-name">${esc(g.course)}</span>${statLine(g)}${miniSpark(g.trend)}</div>
          ${g.sets.length ? `<ul class="pg-sets">${g.sets
            .map((s) => `<li class="pg-row${s.tier === 'purple' ? ' purple' : ''}"><a href="#set=${esc(s.id)}" data-set="${esc(s.id)}" class="pg-name">${esc(s.title)}</a>${
              s.hidden ? '<span class="muted small">exam not submitted: scores hidden</span>' : statLine(s) + miniSpark(s.trend)
            }</li>`)
            .join('')}</ul>` : ''}</div>`,
      )
      .join('')
    // lobby › topic › level sets, in the catalog's order
    const lRank = (id) => ((i) => (i < 0 ? 1e3 : i))(knownLobbies().findIndex((l) => l.id === id))
    const tRank = (lid, tid) => ((i) => (i < 0 ? 1e3 : i))(knownLobbies().find((l) => l.id === lid)?.topics.findIndex((t) => t.id === tid) ?? -1)
    const lobbies = [...m.lobbies]
      .sort((a, b) => lRank(a.lobby) - lRank(b.lobby) || a.lobby.localeCompare(b.lobby))
      .map(
        (l) => `<div class="pg-course pg-lobby"><div class="pg-row pg-head"><a href="#lobby=${esc(l.lobby)}" class="pg-name">${esc(lobbyTitle(l.lobby))}</a>${statLine(l)}${miniSpark(l.trend)}</div>
          ${[...l.topics]
            .sort((a, b) => tRank(l.lobby, a.topic) - tRank(l.lobby, b.topic))
            .map(
              (tp) => `<div class="pg-topic"><div class="pg-row"><a href="#lobby=${esc(l.lobby)}/${esc(tp.topic)}" class="pg-name">${lobbyTex(topicTitle(l.lobby, tp.topic))}</a>${statLine(tp)}${miniSpark(tp.trend)}</div>
                <ul class="pg-sets">${tp.sets
                  .map((s) => `<li class="pg-row"><a href="#set=${esc(s.id)}" data-set="${esc(s.id)}" class="pg-name">${lvTag(s.level)}${s.setNo > 1 ? ` · set ${s.setNo}` : ''}</a>${
                    s.hidden ? '<span class="muted small">exam not submitted: scores hidden</span>' : statLine(s) + miniSpark(s.trend)
                  }</li>`)
                  .join('')}</ul></div>`,
            )
            .join('')}</div>`,
      )
      .join('')
    return `<section class="pg-cards">${cards}</section>
      <section><h2 class="pg-h">Trend</h2>${trendSvg(o.trend)}</section>
      ${lobbies ? `<section><h2 class="pg-h">By lobby, topic and level</h2>${lobbies}</section>` : ''}
      ${groups ? `<section><h2 class="pg-h">${lobbies ? 'Other sets, by course' : 'By course and set'}</h2>${groups}</section>` : ''}`
  }
  progressUi.later.more = more
  host.innerHTML = `${top3}
    ${skillsSection(m.skills)}
    <details class="pg-more"${progressUi.more ? ' open' : ' data-later="more"'}><summary><span>More: the trend, every average, every topic and set</span><i class="pgm-chev" aria-hidden="true">${ic('next')}</i></summary><div class="pgm-in">${progressUi.more ? more() : ''}</div></details>`
  if (m.issues.length && store.progressTopics && state.config?.canGroupTopics) loadTopics(m, token)
  setTimeout(layOutCards, 600, [...host.querySelectorAll('.pgl:not(.pgl-own), .pg-skills')], token)
}
// The cards out of sight (content-visibility in progress.css) are laid out one by one in quiet moments, before a scroll
// comes to them.
function layOutCards(cards, token) {
  const el = token === progressUi.token && state.progressView && cards.shift()
  if (!el) return
  el.style.contentVisibility = 'visible'
  const next = () => layOutCards(cards, token)
  window.requestIdleCallback ? requestIdleCallback(next) : setTimeout(next, 80)
}
// "By lobby and level": a row per lobby with graded work, a column per level, counted as the lobby page counts. Sets and
// tasks outside the lobbies follow.
// The lobby a task belongs to: its lobby set, or the lobby it was added from
const lobbyOfDoc = (d) => {
  const row = rowOf(d.id)
  return (row && (setOf(row)?.lobby || Lobbies.parsePackRef(row.packRef)?.lobby)) || null
}
// "Working on now": the lobby with a fair amount of work lately. A grading counts half after four days and nothing
// after three weeks, and a lobby needs two in the last two weeks to lead.
function nowLobbyId(docs, now = Date.now()) {
  const score = new Map()
  const recent = new Map()
  for (const d of docs) {
    const id = lobbyOfDoc(d)
    if (!id) continue
    for (const g of d.gradings || []) {
      const age = (now - new Date(g.at).getTime()) / 864e5
      if (!(age >= 0) || age > 21) continue
      score.set(id, (score.get(id) || 0) + Math.pow(0.5, age / 4))
      if (age <= 14) recent.set(id, (recent.get(id) || 0) + 1)
    }
  }
  const ranked = [...score].sort((a, b) => b[1] - a[1])
  return (ranked.find(([id]) => (recent.get(id) || 0) >= 2) || ranked[0] || [null])[0]
}
// the lobby you are working on now, as one card: how far along, each level, this week in it, and the way on
function nowLobbyHtml(id, tb, docs) {
  const l = id && tb.lobbies.find((x) => x.id === id)
  if (!l) return `<div class="pgn-lobby pgn-empty"><span class="eyebrow">Working on now</span><p>Grade a few tasks in a lobby and it shows here.</p><a class="btn small" href="#lobbies">Open the lobbies</a></div>`
  const pct = (c) => (c && c.total ? Math.round((100 * c.done) / c.total) : 0)
  const week0 = startOfWeek()
  const wk = docs.filter((d) => lobbyOfDoc(d) === id).flatMap((d) => d.gradings || []).filter((g) => new Date(g.at) >= week0)
  const wkPct = wk.length ? Math.round((100 * wk.reduce((a, g) => a + g.points / (g.max || 12), 0)) / wk.length) : null
  const cat = knownLobbies().find((x) => x.id === id)
  const nx = Lobbies.lobbySetOrder(state.sets, id, (cat?.topics || []).map((t) => t.id)).find((st) => !hideScores(st) && tasksOf(st).some((t) => !Learning.isDone(t)))
  const lv = tb.levels
    .map((k) => {
      const c = l.levels[k]
      if (!c) return ''
      return `<span class="pgn-lv lv-${esc(k)}${c.total && c.done === c.total ? ' full' : ''}" style="--p:${pct(c)}%" role="img" aria-label="${esc(Lobbies.levelName(k))}: ${c.done} of ${c.total} done">${lvTag(k)}<span class="pgn-lvb" aria-hidden="true"><i></i></span><span class="m">${c.done}/${c.total}</span></span>`
    })
    .join('')
  const name = lobbyTitle(id)
  return `<div class="pgn-lobby a-${areaOf(id)}${l.kind === 'purple' ? ' uni' : ''}" style="--p:${pct(l)}%">
    <span class="pgn-art" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
    <div class="pgn-top"><span class="tile" aria-hidden="true">${glyphHtml(id)}</span><span class="pgn-t"><span class="eyebrow">Working on now</span><a href="#lobby=${esc(id)}"><b>${esc(name)}</b></a></span>
      <span class="pgn-pct"><b>${pct(l)}%</b><span>${l.done} of ${l.total} done</span></span></div>
    <div class="pgn-all" aria-hidden="true"><i></i></div>
    <div class="pgn-lvs">${lv}</div>
    <div class="pgn-foot"><span class="pgn-wk">${wk.length ? `This week here: <b>${plural(wk.length, 'grading', 'gradings')}</b> · ${wkPct}% of points` : 'Nothing graded here this week yet'}</span>
      <span class="pgn-act"><a class="btn small" href="#lobby=${esc(id)}">Open the lobby</a>${nx ? `<a class="btn small primary" href="#set=${esc(nx.id)}" data-set="${esc(nx.id)}" title="${esc(nx.title || '')}">Continue</a>` : ''}</span></div>
  </div>`
}
// your week: one lane per day, the day's hours from top (night) to bottom, a dot for each grading at its hour in
// the colour of its result; the busiest stretch of the week is named under it
function weekHtml(docs) {
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date()
    d.setHours(0, 0, 0, 0)
    d.setDate(d.getDate() - 6 + i)
    return { d, g: [] }
  })
  const from = days[0].d.getTime()
  for (const doc of docs) {
    const hidden = hideScores(setOf(rowOf(doc.id) || doc))
    for (const g of doc.gradings || []) {
      const t = new Date(g.at)
      const i = Math.floor((t.getTime() - from) / 864e5)
      if (!(i >= 0 && i <= 6)) continue // also a grading without a time
      days[i].g.push({ h: t.getHours() + t.getMinutes() / 60, pct: hidden ? null : Math.round((100 * g.points) / (g.max || 12)) })
    }
  }
  const all = days.flatMap((x) => x.g)
  const parts = [['night', 0, 6], ['morning', 6, 12], ['afternoon', 12, 18], ['evening', 18, 24]]
  const busy = all.length ? parts.map(([n, a, b]) => [n, all.filter((x) => x.h >= a && x.h < b).length]).sort((a, b) => b[1] - a[1])[0] : null
  const active = days.filter((x) => x.g.length).length
  const lane = (x, i) => {
    const dots = x.g
      .sort((a, b) => a.h - b.h)
      .map((p, k) => `<i class="${p.pct == null ? 'hid' : pctClass(p.pct)}" style="top:${((100 * p.h) / 24).toFixed(1)}%; --j:${(k % 3) - 1}"></i>`)
      .join('')
    return `<div class="pgw-day${i === 6 ? ' now' : ''}${x.g.length ? '' : ' none'}"><span class="n">${x.g.length || ''}</span><span class="pgw-lane">${dots}</span><span class="d">${esc(x.d.toLocaleDateString('en-GB', { weekday: 'short' }))}</span></div>`
  }
  const label = `Gradings in the last seven days, by day and hour: ${days.map((x) => `${x.d.toLocaleDateString('en-GB', { weekday: 'short' })} ${x.g.length}`).join(', ')}`
  return `<div class="pgn-week"><div class="pgw-head"><span class="eyebrow">Your week</span><span class="pgw-sum"><b>${all.length}</b> ${all.length === 1 ? 'grading' : 'gradings'} · ${active} of 7 days${busy ? ` · mostly in the ${busy[0]}` : ''}</span></div>
    <div class="pgw" role="img" aria-label="${esc(label)}"><span class="pgw-axis" aria-hidden="true"><span>0</span><span>6</span><span>12</span><span>18</span><span>24</span></span>${days.map(lane).join('')}</div>
    <div class="pgw-key muted small" aria-hidden="true"><span><i class="good"></i>75% or more</span><span><i class="mid"></i>45–74%</span><span><i class="low"></i>under 45%</span></div></div>`
}
function progressLobbyTable() {
  const rows = state.tasks.filter((t) => spaceOf(t.subject) === state.space)
  const inNb = new Set([...state.sets.map((s) => s.lobby), ...rows.map((t) => Lobbies.parsePackRef(t.packRef)?.lobby)].filter(Boolean))
  const lobbies = spaceLobbies(knownLobbies()).filter((l) => inNb.has(l.id))
  return Progress.lobbyTable(lobbies, state.sets, rows)
}
function lobbyTableHtml(tb = progressLobbyTable()) {
  if (!tb.lobbies.length && !tb.outside.length) return '<p class="note">No tasks in this space yet. <a class="lnk" href="#lobbies">Open the lobbies</a></p>'
  const levels = tb.levels
  const pct = (c) => (c.total ? Math.round((100 * c.done) / c.total) : 0)
  // a level's box: its cap and name, done of all, a bar in the lobby's colour; a finished level gets a tick
  const levelBox = (c, level, label) => {
    if (!c) return `<span class="pgl-lv empty" aria-hidden="true"><span class="pgl-lvh">${lvTag(level)}</span><span class="pgl-dash">–</span></span>`
    const full = c.total && c.done === c.total
    return `<span class="pgl-lv lv-${esc(level)}${full ? ' full' : c.done ? '' : ' zero'}" style="--p:${pct(c)}%" title="${esc(Lobbies.levelName(level))}" role="img" aria-label="${esc(label)}: ${c.done} of ${c.total} done"><span class="pgl-lvh">${lvTag(level)}<span class="pgl-ln">${esc(Lobbies.levelName(level))}</span>${full ? `<i class="pgl-tick" aria-hidden="true">${ic('ok')}</i>` : ''}</span><span class="pgl-n"><b>${c.done}</b>/${c.total}</span><span class="bar area" aria-hidden="true"><i style="width:${pct(c)}%"></i></span></span>`
  }
  const topicCell = (c) => (c ? `<span class="pgl-tc${c.total && c.done === c.total ? ' full' : ''}"><span class="bar area" aria-hidden="true"><i style="width:${pct(c)}%"></i></span><span class="m">${c.done}/${c.total}</span></span>` : '<span class="pgl-tc none" aria-hidden="true">–</span>')
  // the next set to work on: the first of the lobby's sets, in its order, that has a task not done
  const nextSet = (l) => {
    const cat = knownLobbies().find((x) => x.id === l.id)
    return Lobbies.lobbySetOrder(state.sets, l.id, (cat?.topics || []).map((t) => t.id)).find((s) => !hideScores(s) && tasksOf(s).some((t) => !Learning.isDone(t)))
  }
  const started = tb.lobbies.filter((l) => l.started)
  const waiting = tb.lobbies.filter((l) => !l.started)
  const lobbyCard = (l, i) => {
    const nx = nextSet(l)
    const name = lobbyTitle(l.id)
    progressUi.later[l.id] = () => l.topics.map((tp) => `<div class="pgl-trow"><a href="#lobby=${esc(l.id)}/${esc(tp.id)}" class="pgl-tn">${lobbyTex(topicTitle(l.id, tp.id))}</a>${levels.map((k) => topicCell(tp.levels[k])).join('')}<span class="pgl-tp">${pct(tp)}%</span></div>`).join('')
    return `<section class="pgl a-${areaOf(l.id)}${l.kind === 'purple' ? ' uni' : ''}" style="--i:${i}; --pgl-n:${levels.length}" aria-label="${esc(name)}: ${l.done} of ${l.total} done">
      <div class="pgl-head"><span class="tile" aria-hidden="true">${glyphHtml(l.id)}</span>
        <span class="pgl-title"><a href="#lobby=${esc(l.id)}"><b>${esc(name)}</b></a><span class="muted small">${l.kind === 'purple' ? 'University · ' : ''}${plural(l.topics.length, 'topic', 'topics')}</span></span>
        <span class="pgl-sum"><b>${pct(l)}%</b><span class="muted small">${l.done} of ${l.total} done</span></span></div>
      <div class="bar area pgl-all" aria-hidden="true"><i style="width:${pct(l)}%"></i></div>
      <div class="pgl-levels">${levels.map((k) => levelBox(l.levels[k], k, `${name}, ${Lobbies.levelName(k)}`)).join('')}</div>
      <details class="pgl-more" data-later="${esc(l.id)}"><summary><span>Topics</span><i class="pgl-chev" aria-hidden="true">${ic('next')}</i></summary><div class="pgl-topics"></div></details>
      <div class="pgl-foot"><a class="btn small" href="#lobby=${esc(l.id)}">Open the lobby</a>${nx ? `<a class="btn small primary" href="#set=${esc(nx.id)}" data-set="${esc(nx.id)}" title="${esc(nx.title || '')}">Continue</a>` : l.done === l.total ? '<span class="pill ok">Every task done</span>' : ''}</div></section>`
  }
  const own = tb.outside
  const ownSum = own.reduce((a, o) => ({ done: a.done + o.done, total: a.total + o.total }), { done: 0, total: 0 })
  const ownHtml = own.length
    ? `<section class="pgl pgl-own a-none" style="--i:${started.length}"><div class="pgl-head"><span class="tile" aria-hidden="true">≡</span><span class="pgl-title"><b>Outside the lobbies</b><span class="muted small">your own sets and tasks</span></span><span class="pgl-sum"><b>${pct(ownSum)}%</b><span class="muted small">${ownSum.done} of ${ownSum.total} done</span></span></div>
      <div class="bar pgl-all" aria-hidden="true"><i style="width:${pct(ownSum)}%"></i></div>
      <div class="pgl-ownlist">${own.map((o) => `<div class="pgl-trow">${o.id ? `<a class="pgl-tn" href="#set=${esc(o.id)}" data-set="${esc(o.id)}">${esc(o.title)}</a>` : `<span class="pgl-tn">${esc(o.title)}</span>`}<span class="pgl-tc"><span class="bar" aria-hidden="true"><i style="width:${pct(o)}%"></i></span><span class="m">${o.done}/${o.total}</span></span></div>`).join('')}</div></section>`
    : ''
  const wait = waiting.length
    ? `<p class="pgt-wait muted small"><span>Nothing graded yet in</span> ${waiting.map((l) => `<a class="chip a-${areaOf(l.id)}" href="#lobby=${esc(l.id)}"><span class="tile s" aria-hidden="true">${glyphHtml(l.id)}</span>${esc(lobbyTitle(l.id))}<span class="m">${l.total}</span></a>`).join('')}</p>`
    : ''
  return `<div class="pgl-grid">${started.map(lobbyCard).join('')}${ownHtml}</div>${wait}`
}
// per skill: the last first try, the next review, mastered; and the weak skills that have no unseen task left
function skillsSection(skills) {
  if (!skills.length) return ''
  const needs = new Set(reviewModel().needsTasks)
  const row = (k) => `<tr><td>${esc(k.skill)}</td>
    <td>${k.last ? `<span class="${pctClass(k.last.pct)}">${k.last.points}/${k.last.max}</span>${k.last.cold ? '' : ' <span class="muted">with help</span>'} <span class="muted">${esc(fmtDay(k.last.at))}</span>` : '<span class="muted">not tried</span>'}</td>
    <td>${k.mastered ? '<span class="mastered">Mastered</span>' : needs.has(k.skill) ? `<span class="needs">needs tasks: ${esc(k.skill)}</span>` : k.due ? esc(fmtDay(k.due)) : '<span class="muted">·</span>'}</td></tr>`
  const needList = [...needs]
  return `<section class="pg-more-sec"><div class="sech"><h2 class="pg-h">Skills</h2><span class="muted small">${skills.filter((k) => k.mastered).length} of ${skills.length} mastered</span></div>
    ${needList.length ? `<p class="note">${needList.map((k) => `needs tasks: ${esc(k)}`).join(' · ')}. Every task with ${needList.length === 1 ? 'this skill' : 'these skills'} has been seen; add or write new ones and Review serves them.</p>` : ''}
    <div class="card pg-skills" style="--rows: ${skills.length}; padding: 8px 12px; overflow-x: auto"><table class="skill-table"><thead><tr><th>Skill</th><th>Last first try</th><th>Next review</th></tr></thead><tbody>${skills.map(row).join('')}</tbody></table></div></section>`
}
const taskLinks = (ids) =>
  ids
    .slice(0, 3)
    .map((id) => {
      const t = rowOf(id)
      return t ? `<a href="#${esc(id)}" data-task="${esc(id)}">${esc(nameOf(t) || 'Untitled task')}</a>` : ''
    })
    .filter(Boolean)
    .join(', ')
function issuesByType(m) {
  if (!m.byType.length) return '<p class="muted">No issues in the latest gradings. Well done.</p>'
  return `<ol class="pg-issues">${m.byType
    .map((k) => `<li><span class="pg-topic">${esc(k.label)}</span> <span class="muted small">${[k.major ? `${k.major} major` : '', k.minor ? `${k.minor} minor` : ''].filter(Boolean).join(', ')} · in ${plural(k.tasks.length, 'task', 'tasks')}</span><div class="small">${taskLinks(k.tasks)}</div></li>`)
    .join('')}</ol><p class="muted small">Grouped by the kind of mistake in each task's latest grading.</p>`
}
async function loadTopics(m, token) {
  const host = $('#pg-issues')
  const note = document.createElement('p')
  note.className = 'muted small'
  note.textContent = 'Grouping the graders’ comments by topic…'
  host.prepend(note)
  try {
    const r = await store.progressTopics(contentLang(state.lang))
    if (token !== progressUi.token || !state.progressView) return
    if (!r.topics?.length) {
      note.remove()
      return
    }
    host.innerHTML = `<ol class="pg-issues">${r.topics
      .map((t) => `<li><span class="pg-topic">${esc(t.topic)}</span> <span class="muted small">${plural(t.count, 'comment', 'comments')} · in ${plural(t.tasks.length, 'task', 'tasks')}</span><div class="small">${esc(t.advice)}</div><div class="small">${taskLinks(t.tasks)}</div></li>`)
      .join('')}</ol><p class="muted small">The comments in each task's latest grading, grouped by topic by Claude${r.at ? ` (${esc(fmtDate(r.at))})` : ''}. Grouped again when the comments change.</p>`
  } catch (e) {
    if (token !== progressUi.token) return
    note.textContent = e.code === 'limit' ? 'Grouping by topic: the daily limit is reached, so the issues are grouped by kind.' : 'Could not group the comments by topic, so they are grouped by kind.'
  }
}

// ---------------------------------------------------------------- search across content (search.js)
// The text of every task stays here until a task changes, so searching happens in the browser.
const searchUi = { docs: null, stamp: '', at: 0, loading: null, token: 0, timer: null, terms: [] }
const indexStamp = () => `${state.tasks.length}|${state.tasks.reduce((m, t) => (String(t.updatedAt || '') > m ? String(t.updatedAt) : m), '')}`
function searchIndex() {
  const stamp = indexStamp()
  if (searchUi.docs && searchUi.stamp === stamp && Date.now() - searchUi.at < 120000) return Promise.resolve(searchUi.docs)
  searchUi.loading ||= store
    .searchIndex()
    .then((docs) => {
      searchUi.docs = new Map(docs.map((d) => [d.id, d]))
      searchUi.stamp = stamp
      searchUi.at = Date.now()
      return searchUi.docs
    })
    .finally(() => (searchUi.loading = null))
  return searchUi.loading
}
async function openSearch(q = '') {
  depart()
  saveScroll()
  state.current = null
  state.dirty = false
  renderConflict()
  showView('search')
  setRoute('search')
  renderList()
  renderSearchFilters()
  const input = $('#content-search')
  if (q || !input.value) input.value = q
  if (isPhone()) setSidebar(false)
  restoreScroll(viewKey())
  input.focus()
  await runSearch()
}
function renderSearchFilters() {
  const keep = (id, html) => {
    const el = $('#' + id)
    const v = el.value
    el.innerHTML = html
    el.value = [...el.options].some((o) => o.value === v) ? v : ''
  }
  const courses = [...new Set(state.sets.map((s) => courseShown(s).trim()).filter(Boolean))].sort()
  keep('sf-course', `<option value="">Any</option>${courses.map((c) => `<option>${esc(c)}</option>`).join('')}`)
  keep('sf-set', `<option value="">Any</option><option value="none">Not in a set</option>${state.sets.map((s) => `<option value="${esc(s.id)}">${esc(s.title || 'Untitled set')}</option>`).join('')}`)
}
function scheduleSearch(ms = 120) {
  clearTimeout(searchUi.timer)
  searchUi.timer = setTimeout(runSearch, ms)
}
// guidelines that are still closed are not searched either: a hit would show a piece of the answer
const guideSafe = (doc, row) => (Ways.guideOpen(row, state.config?.lock) ? doc : { ...doc, guidelines: '' })
async function runSearch() {
  clearTimeout(searchUi.timer)
  const token = ++searchUi.token
  const terms = Search.parseQuery($('#content-search').value)
  searchUi.terms = terms
  const f = { course: $('#sf-course').value, set: $('#sf-set').value, status: $('#sf-status').value, min: $('#sf-min').value.trim(), max: $('#sf-max').value.trim() }
  const filtering = Boolean(f.course || f.set || f.status || f.min || f.max)
  $('#sf-clear').classList.toggle('hidden', !filtering)
  const list = $('#search-results')
  if (!terms.length && !filtering) {
    list.innerHTML = ''
    $('#search-count').textContent = 'Type a word, or choose a filter to list tasks.'
    return
  }
  let docs = searchUi.docs
  if (!docs || searchUi.stamp !== indexStamp()) {
    if (!docs) {
      $('#search-count').textContent = 'Reading your tasks…'
      list.innerHTML = '<li class="skeleton-list" aria-hidden="true"><div></div><div></div><div></div></li>'
    }
    try {
      docs = await searchIndex()
    } catch (e) {
      if (token === searchUi.token) list.innerHTML = `<li class="error-box">${esc(e.message)}</li>`
      return
    }
  }
  if (token !== searchUi.token) return
  const rows = []
  for (const t of state.tasks) {
    const set = setOf(t)
    if (f.course && (set?.course || '').trim() !== f.course) continue
    if (f.set === 'none' ? Boolean(set) : f.set && t.setId !== f.set) continue
    const hidden = hideScores(set)
    if (f.status === 'unanswered' && t.answered) continue
    if (f.status === 'answered' && (!t.answered || t.lastScore != null)) continue
    if (f.status === 'graded' && t.lastScore == null) continue
    const pct = t.lastScore != null && !hidden ? Math.round((100 * t.lastScore) / (t.maxPoints || 12)) : null
    if (f.min || f.max) {
      if (pct == null) continue
      if (f.min && pct < Number(f.min)) continue
      if (f.max && pct > Number(f.max)) continue
    }
    const doc = guideSafe(docs.get(t.id) || Search.searchDoc(t), t) // made since the index was read: its title for now
    const m = Search.matchDoc(doc, terms)
    if (m) rows.push({ t, set, doc, m, pct })
  }
  rows.sort((a, b) => b.m.score - a.m.score || String(b.t.updatedAt || '').localeCompare(String(a.t.updatedAt || '')))
  const shown = rows.slice(0, 100)
  $('#search-count').textContent = rows.length
    ? `${plural(rows.length, 'task', 'tasks')}${rows.length > shown.length ? `, the first ${shown.length} shown` : ''}`
    : terms.length
      ? `Nothing found for ${terms.map((x) => `“${x}”`).join(' and ')}${filtering ? ' with these filters' : ''}. Try fewer words, or another spelling.`
      : 'No task matches these filters.'
  list.innerHTML = shown
    .map(({ t, set, doc, m, pct }) => {
      const status = pct != null ? `${pct}%` : t.lastScore != null ? 'graded' : t.answered ? 'answered' : 'not answered'
      const meta = [t.subject, set ? set.title || 'Untitled set' : '', courseShown(set), status].filter(Boolean).map(esc).join(' · ')
      const name = nameOf(t) || 'Untitled task'
      const shownAs = name === doc.title ? 'title' : name === doc.titleOther ? 'titleOther' : ''
      const snips = Search.FIELDS.filter((k) => k !== 'title' && k !== shownAs && m.hits[k])
        .slice(0, 3)
        .map((k) => `<div class="sr-snip"><span class="sr-field">${Search.FIELD_LABEL[k]}</span> ${Search.snippets(doc[k], m.hits[k]).join(' ')}</div>`)
        .join('')
      return `<li class="search-result${set?.tier === 'purple' ? ' purple' : ''}"><a href="#${esc(t.id)}" data-id="${esc(t.id)}" class="sr-title">${Search.markHtml(name, m.hits[shownAs] || [])}</a>
        <div class="sr-meta muted small">${meta}</div>${snips}</li>`
    })
    .join('')
}
async function openFromSearch(id) {
  const terms = searchUi.terms
  await openTaskAnywhere(id)
  // the words found, marked in the open task (CSS Custom Highlight API; ignored where it is missing)
  // the editors draw themselves a moment after the task opens, later on a busy device: look again until they are found
  const look = ([ms, ...later]) =>
    setTimeout(() => {
      if (state.current?.id !== id) return
      highlightTerms(terms)
      if (later.length && window.CSS?.highlights && !CSS.highlights.get('desq-search')?.size) look(later)
    }, ms)
  look([60, 200, 450, 900])
}
function highlightTerms(terms) {
  if (!window.CSS?.highlights || typeof Highlight === 'undefined') return
  CSS.highlights.delete('desq-search')
  if (!terms.length || !state.current) return
  const ranges = []
  const walker = document.createTreeWalker($('#editor-view'), NodeFilter.SHOW_TEXT)
  let n
  while ((n = walker.nextNode()) && ranges.length < 400) {
    const text = Search.fold(n.data)
    for (const term of terms) {
      for (let i = text.indexOf(term); i >= 0 && ranges.length < 400; i = text.indexOf(term, i + term.length)) {
        const r = new Range()
        r.setStart(n, i)
        r.setEnd(n, i + term.length)
        ranges.push(r)
      }
    }
  }
  if (ranges.length) CSS.highlights.set('desq-search', new Highlight(...ranges))
}
function clearHighlights() {
  if (window.CSS?.highlights) CSS.highlights.delete('desq-search')
}

// ---------------------------------------------------------------- the trash (B2)
async function openTrash() {
  depart()
  saveScroll()
  state.current = null
  state.dirty = false
  renderConflict()
  showView('trash')
  setRoute('trash')
  renderList()
  if (isPhone()) setSidebar(false)
  restoreScroll(viewKey())
  // what the trash held last time may be out of date: placeholders until the list arrives
  $('#trash-body').innerHTML = '<div class="skeleton-list" aria-label="Loading the trash"><div></div><div></div><div></div></div>'
  await renderTrash()
}
async function renderTrash() {
  const host = $('#trash-body')
  let data
  try {
    data = await store.listTrash()
  } catch (e) {
    host.innerHTML = `<div class="error-box">${esc(e.message)}</div>`
    return
  }
  if (!state.trashView) return
  const row = (kind, x) => {
    const what = kind === 'set' ? ['Set', x.course, plural(x.taskCount, 'task', 'tasks')].filter(Boolean).join(' · ') : [x.subject, x.setId && state.sets.find((s) => s.id === x.setId)?.title].filter(Boolean).join(' · ')
    return `<li class="trash-row"><div class="trash-text"><span class="trash-title">${esc(x.title)}</span>
      <span class="muted small">${esc(what)}${x.deletedAt ? `${what ? ' · ' : ''}deleted ${esc(fmtWhen(x.deletedAt))}` : ''}</span></div>
      <button type="button" class="btn" data-restore="${kind}" data-id="${esc(x.id)}" aria-label="Restore ${esc(x.title)}">Restore</button></li>`
  }
  const section = (title, kind, xs) => (xs.length ? `<h2 class="trash-head">${title}</h2><ul class="trash-list">${xs.map((x) => row(kind, x)).join('')}</ul>` : '')
  host.innerHTML =
    !data.tasks.length && !data.sets.length
      ? '<div class="empty-note"><p>The trash is empty.</p><p class="muted">Deleted tasks and sets come here, and you can put them back from here.</p></div>'
      : section('Sets', 'set', data.sets) + section('Tasks', 'task', data.tasks)
}
async function restoreFromTrash(kind, id, { quiet = false } = {}) {
  try {
    const r = kind === 'set' ? await store.restoreSet(id) : await store.restoreTask(id)
    driveChanged()
    await loadTasks()
    if (!quiet) {
      toast(
        kind === 'set'
          ? `Restored the set “${r.set.title || 'Untitled set'}”${r.tasks ? ` with ${plural(r.tasks, 'task', 'tasks')}` : ''}.`
          : `Restored “${r.task.title || 'Untitled task'}”${r.set ? ` to the set “${r.set.title}”` : ''}.`,
      )
    }
    if (state.trashView) renderTrash()
    return r
  } catch (e) {
    toast('Could not restore: ' + e.message)
    return null
  }
}


// ---------------------------------------------------------------- Exams: the sets in exam mode
// A new exam is an empty timed set, or a paper written in Assembly, where every section becomes a task. A set not taken
// yet can open as a paper the same way back.
const examPaperOf = (set) => state.tasks.find((t) => t.subject === Assembly.SUBJECT && t.examSetId === set.id) || null
function renderExams() {
  const host = $('#exams-body')
  // Assembly has no exams of its own: there the page lists the exams of both spaces
  const all = state.space === 'assembly'
  const sets = state.sets.filter((s) => s.mode === 'exam' && (all || spaceOf(s.subject) === state.space || tasksOf(s).some((t) => spaceOf(t.subject) === state.space)))
  const phaseRank = (s) => ({ running: 0, timeup: 0 }[Sets.examPhase(s)] ?? (s.exam?.submittedAt ? 2 : 1))
  sets.sort((a, b) => phaseRank(a) - phaseRank(b) || String(b.exam?.submittedAt || b.updatedAt || '').localeCompare(String(a.exam?.submittedAt || a.updatedAt || '')))
  const paperBtn = (s) => `<button type="button" class="btn ghost small exm-paper" data-exam-paper="${esc(s.id)}" title="Open the statements as a document in Assembly: read them through, change the layout, export a PDF"><span class="exm-pg" aria-hidden="true">¶</span>Paper in Assembly</button>`
  const cards = sets.map((s, i) => {
    const st = setStats(s)
    const phase = Sets.examPhase(s)
    const n = st.tasks.length
    const max = st.tasks.reduce((a, t) => a + (Number(t.maxPoints) || 12), 0)
    const time = `${s.timeLimitMin || Sets.EXAM_MINUTES} min`
    if (phase === 'running' || phase === 'timeup') {
      return `<div class="card exam-card exm-run" style="--i:${i}"><span class="row"><span class="tile" aria-hidden="true">${ic('timer')}</span><span><b class="t">${esc(s.title || 'Untitled set')}</b><span class="muted small">running · ${plural(n, 'task', 'tasks')} · ${max} points</span></span></span>
        <p><span class="pill err">${ic('timer')}<span data-exam-left>${esc(fmtLeft(Sets.examEndsAt(s) - Date.now()))} left</span></span></p>
        <div class="row"><a class="btn primary" href="#set=${esc(s.id)}">Open the exam</a><button type="button" class="btn" data-submit-exam="${esc(s.id)}">Submit exam</button></div></div>`
    }
    if (s.exam?.submittedAt) {
      const got = st.tasks.reduce((a, t) => a + (t.officialPoints ?? t.lastScore ?? 0), 0)
      const pct = max ? Math.round((100 * got) / max) : 0
      return `<div class="card exam-card exm-done" style="--i:${i}"><span class="row"><span class="mk b ok" aria-hidden="true"></span><span><b class="t">${esc(s.title || 'Untitled set')}</b><span class="muted small">taken ${esc(fmtDate(s.exam.submittedAt))} · ${plural(n, 'task', 'tasks')} · ${time}</span></span></span>
        <div class="row" style="justify-content: space-between"><span class="muted">Result</span><b>${got} / ${max} · ${pct}%</b></div><div class="bar ok" aria-hidden="true"><i style="width:${pct}%"></i></div>
        <a class="btn" href="#set=${esc(s.id)}">See the result page</a></div>`
    }
    return `<div class="card exam-card exm-wait" style="--i:${i}"><span class="row"><span class="tile" aria-hidden="true">${ic('exam')}</span><span><b class="t">${esc(s.title || 'Untitled set')}</b><span class="muted small">${n ? `${plural(n, 'task', 'tasks')} · ${max} points · ${time}` : `no tasks yet · ${time}`}</span></span></span>
      <p class="muted">${n ? 'Not taken yet. Works like the matriculation exam: one sitting, one submit.' : 'Add tasks in the set, or write the paper in Assembly.'}</p>
      <div class="row"><a class="btn primary" href="#set=${esc(s.id)}">${n ? 'Open and start' : 'Open the set'}</a>${n ? paperBtn(s) : ''}${state.member ? CalendarUi.dayButton(s) : ''}</div></div>`
  }).join('')
  const papers = state.tasks.filter((t) => t.subject === Assembly.SUBJECT && t.examPaper && !t.examSetId)
  // the band is a lit panel in the space's colours: it stays still, the two tiles in it are the buttons
  const etone = Lit.toneOf(null, { space: state.space })
  const band = `<section class="exm-band ${Lit.litCls(etone)}" style="${Lit.styleOf(etone)}">${Lit.artHtml(etone)}<div class="exm-lattice" aria-hidden="true"></div>
      <div class="exm-band-text"><p class="eyebrow">Exams${all ? '' : ` · ${esc(SPACE_NAME[state.space])}`}</p><h2>Sit it like the real exam.</h2>
      <p class="lead">A timer in the top bar, no step checks, results hidden until you submit. Then every answer is graded in one go, and those are your official scores.</p></div>
      <div class="exm-actions">
        <button type="button" class="exm-act primary" id="exam-new"><span class="exm-act-ic" aria-hidden="true">${ic('plus')}</span><span><b>New exam set</b><span>Here: a timed set, then add its tasks</span></span></button>
        <button type="button" class="exm-act asm" id="exam-in-assembly"><span class="exm-act-ic" aria-hidden="true">¶</span><span><b>Write the paper in Assembly</b><span>Each section becomes a task, with its points</span></span></button>
      </div></section>`
  const drafts = papers.length
    ? `<section class="exm-drafts"><div class="sech"><h2>Papers in Assembly</h2><span class="muted small">not made into an exam yet</span></div><div class="exm-draft-list">${papers.slice(0, 6).map((t) => `<a class="exm-draft" href="#${esc(t.id)}" data-open-paper="${esc(t.id)}"><span class="exm-pg" aria-hidden="true">¶</span><b>${esc(t.title || 'Exam paper')}</b><span class="muted small">${esc(fmtDate(t.updatedAt))}</span></a>`).join('')}</div></section>`
    : ''
  host.innerHTML = `${band}${state.member ? CalendarUi.daysHtml(sets) : ''}${drafts}<section class="exm-list"><div class="sech"><h2>Your exams</h2>${sets.length ? `<span class="muted small">${plural(sets.length, 'exam', 'exams')}</span>` : ''}</div>
    ${sets.length ? `<div class="lgrid">${cards}</div>` : '<p class="note">No exams yet. Make one above: a set here, or a paper in Assembly.</p>'}</section>`
}
// an exam paper in Assembly, for the space that is open (its tasks become tasks of this space)
function newExamPaper() {
  const space = state.space === 'physics' ? 'physics' : 'math'
  return AssemblyUi.newDoc('exam', null, { doc: { exam: { space } } })
}
// an exam set's statements as a paper in Assembly (or the paper it already has)
async function examPaperFromSet(id) {
  const set = state.sets.find((s) => s.id === id)
  if (!set) return
  const have = examPaperOf(set)
  if (have) return openTaskAnywhere(have.id)
  const rows = tasksOf(set)
  const full = await Promise.all(rows.map((t) => store.get(t.id).catch(() => t)))
  const html = Assembly.examPaperHtml(full.map((t) => ({ title: nameOf(t), maxPoints: t.maxPoints, promptHtml: state.lang === 'fi' && t.promptHtmlFi ? t.promptHtmlFi : t.promptHtml })))
  const space = spaceOf(set.subject) === 'physics' ? 'physics' : 'math'
  await AssemblyUi.newDoc('exam', null, { title: set.title || 'Exam paper', html, doc: { exam: { space, setId: set.id } } })
}
// Assembly's "Make exam set": a timed exam set in Exams, one task per section of the paper (public/assembly.js
// examTasks). About three minutes a point (the YO exam: six hours for about 120 points), 30 to 360 minutes.
let makingExam = false
async function examFromPaper(doc, tasks) {
  if (!doc || makingExam) return
  if (!tasks.length) return toast('Write a statement under each task heading first. A heading names the task and its points, like “Task 1 (6 p)”.')
  const points = tasks.reduce((a, t) => a + t.maxPoints, 0)
  const minutes = Math.min(Sets.EXAM_MINUTES, Math.max(30, Math.round((3 * points) / 5) * 5))
  const space = doc.doc?.exam?.space === 'physics' ? 'physics' : 'math'
  const title = ($('#title')?.value || doc.title || 'Exam paper').trim() || 'Exam paper'
  const yes = await askConfirm({
    title: 'Make an exam set from this paper?',
    text: `“${title}” becomes a timed exam in ${SPACE_NAME[space]}: ${plural(tasks.length, 'task', 'tasks')}, ${points} points, ${minutes} minutes from when you start it (you can change the time before you start). The paper stays here as it is.`,
    no: 'No, keep writing',
    yes: 'Yes, make the exam',
  })
  if (!yes) return
  makingExam = true
  try {
    await flushSave()
    const subject = SPACES[space].defaultSubject
    const set = await store.createSet({ title, subject, mode: 'exam', timeLimitMin: minutes })
    if (set.mode !== 'exam' || set.timeLimitMin !== minutes) await store.updateSet(set.id, { mode: 'exam', timeLimitMin: minutes }).catch(() => {})
    for (const t of tasks) await store.create({ title: t.title, subject, maxPoints: t.maxPoints, promptHtml: t.promptHtml, setId: set.id })
    if (state.current?.id === doc.id) {
      state.current.doc = Assembly.cleanDoc({ ...(state.current.doc || {}), exam: { space, setId: set.id } })
      scheduleSave()
      await flushSave()
    } else await store.update(doc.id, { doc: Assembly.cleanDoc({ ...(doc.doc || {}), exam: { space, setId: set.id } }) })
    await loadTasks()
    driveChanged()
    AssemblyUi.changed()
    toast(`Made the exam “${title}”: ${plural(tasks.length, 'task', 'tasks')}. It waits in Exams until you start it.`)
  } catch (e) {
    toast('Could not make the exam: ' + (e?.message || e))
  } finally {
    makingExam = false
  }
}
// A topic's YO set as a timed exam: official points, graded only when submitted. About 36 minutes a task, at most 360.
async function yoExam(id) {
  const set = state.sets.find((s) => s.id === id)
  if (!set || set.mode === 'exam') return set ? openSetView(set.id) : null
  const n = tasksOf(set).length
  const minutes = Math.min(Sets.EXAM_MINUTES, Math.max(30, 36 * n))
  const yes = await askConfirm({
    title: natl() ? 'Take these YO tasks as an exam?' : 'Take these tasks as an exam?',
    text: `“${set.title || Origins.originName('yo', natl())}” becomes a timed exam: ${plural(n, 'task', 'tasks')} with their official points, ${minutes} minutes from when you start it. Nothing is graded until you submit; then the gradings are your official scores and the set stays that way. Gradings you already have stay too.`,
    no: 'No, keep practising',
    yes: 'Yes, make it an exam',
  })
  if (!yes) return
  await store.updateSet(set.id, { mode: 'exam', timeLimitMin: minutes })
  await loadTasks()
  driveChanged()
  await openSetView(set.id)
}
async function newExamSet() {
  await flushSave()
  const subject = SPACES[state.space].defaultSubject
  const set = await store.createSet({ title: 'Untitled exam', subject, course: state.course || '', mode: 'exam' })
  // an older server ignores mode on create: set it after
  if (set.mode !== 'exam') await store.updateSet(set.id, { mode: 'exam' }).catch(() => {})
  await loadTasks()
  driveChanged()
  await openSetView(set.id, { focusTitle: true })
}

// ---------------------------------------------------------------- Connections: Drive, your Claude, the source
const IMPORT_EXAMPLE = {
  set: { id: 'maa05-homework-12-02', title: 'MAA05 homework 12/2', course: 'MAA05', subject: 'Mathematics (long)', mode: 'practice' },
  tasks: [{
    id: '2026-12-02-maa05-01', title: 'Sine law, ambiguous case', subject: 'Mathematics (long)', maxPoints: 6, gradingMode: 'scored',
    promptHtml: 'In a triangle, a = 5, b = 7 and α = 40°. Find every possible β.',
    promptHtmlFi: 'Kolmiossa a = 5, b = 7 ja α = 40°. Määritä kaikki mahdolliset β.',
    guidelines: '2 p: sine law set up. 2 p: both angles found. 2 p: both checked against the angle sum.',
  }],
}
function renderConnections() {
  renderClaudePill()
  if (state.config?.connector) loadConnector()
  CalendarUi.renderCard()
  if (!drive.sync) {
    $('#drive-pill').className = 'pill'
    $('#drive-pill').textContent = state.config?.googleClientId ? 'Not set up' : 'Cloud version only'
  } else renderDrive()
}
// ChatGPT has a card of its own; every other connected app is listed with Claude
const claudeApps = () => (state.connector?.connections || []).filter((x) => !x.chatgpt)
const lastImport = () => state.tasks.reduce((m, t) => (String(t.importedAt || '') > m ? String(t.importedAt) : m), '')
function renderClaudePill() {
  const last = lastImport()
  const connected = claudeApps().length > 0
  $('#claude-pill').className = `pill${connected || last ? ' ok' : ''}`
  $('#claude-pill').textContent = connected ? 'Connected' : last ? `Last import ${timeShort(last)}` : 'No imports yet'
}
function renderClaudeMini() {
  // what is connected is asked for once, after the notebook is on the page
  if (state.config?.connector && !state.connector) loadConnector()
  const last = lastImport()
  const connected = claudeApps().length > 0
  const el = $('#claude-mini-state')
  el.textContent = connected ? 'connected' : last ? timeShort(last) : 'not yet'
  el.className = `m cst${connected || last ? ' ok' : ''}`
}
// Claude as a connector (cloud/connector.mjs): the address, and the apps connected to this notebook
let connectorLoading = null
function loadConnector() {
  return (connectorLoading ||= api('GET', '/api/connector')
    .catch(() => ({ open: false, connections: [] }))
    .then((c) => {
      // an answer that did not come leaves what is shown as it was
      if (c.open || !state.connector) state.connector = c
      renderConnector()
    })
    .finally(() => (connectorLoading = null)))
}
const connectedRows = (apps) =>
  apps
    .map((x) => `<li><span class="connector-app"><b translate="no">${esc(x.name)}</b><small class="muted"><span>${x.canAdd ? 'Reads and adds tasks' : 'Reads only'}</span> · <span translate="no">${esc(timeShort(x.at))}</span></small></span><button type="button" class="btn small ghost" data-disconnect="${esc(x.id)}">Disconnect</button></li>`)
    .join('')
function renderConnector() {
  const c = state.connector
  $('#connector').classList.toggle('hidden', !c?.open)
  $('#chatgpt').classList.toggle('hidden', !c?.open)
  renderClaudePill()
  renderClaudeMini()
  if (!c?.open) return
  $('#connector-url').textContent = c.url
  const chatgpt = c.connections.filter((x) => x.chatgpt)
  $('#connector-list').innerHTML = connectedRows(claudeApps())
  $('#chatgpt-list').innerHTML = connectedRows(chatgpt)
  $('#chatgpt-pill').className = `pill${chatgpt.length ? ' ok' : ''}`
  $('#chatgpt-pill').textContent = chatgpt.length ? 'Connected' : 'Not connected'
}
async function disconnectApp(btn) {
  btn.disabled = true
  try {
    await api('DELETE', '/api/connector/' + btn.dataset.disconnect)
    state.connector.connections = state.connector.connections.filter((x) => x.id !== btn.dataset.disconnect)
    renderConnector()
    toast('Disconnected. It can take a minute until the app notices.')
  } catch {
    btn.disabled = false
    toast('Could not disconnect. Try again.')
  }
}

// ---------------------------------------------------------------- Settings
function renderSettings() {
  applyTheme()
  renderSettingsPage()
}
// the Settings page: the same sections and controls as ⌘K Settings (paletteSettings, scope 'page'), drawn as cards,
// with a list of the sections beside them and a field that finds a setting by its words
function renderSettingsPage() {
  const body = $('#set-body')
  if (!body) return
  const secs = paletteSettings('page')
  const fold = (x) => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const q = fold($('#set-find')?.value || '')
  const hit = (sec, r) => !q || fold([r.label, r.desc, sec.title, r.words, I18n.t(r.label), I18n.t(r.desc || ''), I18n.t(sec.title)].join(' ')).includes(q)
  let shown = 0
  body.innerHTML = secs
    .map((sec) => {
      const rows = sec.rows.filter((r) => hit(sec, r))
      shown += rows.length
      if (!rows.length) return ''
      return `<section class="set-sec card" id="set-${esc(sec.id)}" aria-labelledby="set-${esc(sec.id)}-h">
        <h2 class="set-sec-h" id="set-${esc(sec.id)}-h"><svg class="ic" viewBox="0 0 16 16" aria-hidden="true">${sec.svg}</svg>${esc(sec.title)}</h2>
        ${rows.map((r) => `<div class="set-item${r.off ? ' off' : ''}${r.sub ? ' sub' : ''}" data-set="${esc(r.id)}"><span class="si-ic" aria-hidden="true"><svg class="ic" viewBox="0 0 16 16">${r.svg}</svg></span><span class="si-text"><b>${esc(r.label)}</b><span>${esc(r.off || r.desc || '')}</span></span>${settingControl(r)}</div>`).join('')}
      </section>`
    })
    .join('')
  $('#set-none')?.classList.toggle('hidden', shown > 0)
  $('#settings-nav').innerHTML = secs.map((sec) => `<a href="#settings" data-set-sec="${esc(sec.id)}"><svg class="ic" viewBox="0 0 16 16" aria-hidden="true">${sec.svg}</svg>${esc(sec.title)}</a>`).join('')
  const who = String(state.config?.user || '')
  $('#set-avatar').textContent = (firstName() || (who !== 'public' ? who : '') || 'D').trim().charAt(0).toUpperCase() || 'D'
  $('#set-model-line').textContent = $('#model-line')?.textContent || ''
  if (TERMS_URL) {
    $('#set-terms').href = TERMS_URL
    $('#set-terms').classList.remove('hidden')
  }
}
// a control on the Settings page (the same kinds as in ⌘K: public/palette.js)
function settingControl(r) {
  const k = r.control || {}
  const dis = r.off ? ' disabled' : ''
  if (k.type === 'switch') return `<button type="button" class="pal-switch" role="switch" aria-checked="${Boolean(k.on)}" aria-label="${esc(r.label)}" data-ctl="switch"${dis}><i></i></button>`
  if (k.type === 'seg')
    return `<span class="pal-seg" role="radiogroup" aria-label="${esc(r.label)}">${k.options.map(([v, label, d]) => `<button type="button" role="radio" data-ctl="seg" data-v="${esc(v)}" aria-checked="${v === k.value}"${dis}>${d ? `<svg viewBox="0 0 16 16" aria-hidden="true">${d}</svg>` : ''}<span>${esc(label)}</span></button>`).join('')}</span>`
  if (k.type === 'step') return `<span class="pal-step"><button type="button" data-ctl="dec" aria-label="Less"${k.value <= k.min ? ' disabled' : ''}>−</button><output>${esc(k.value)}</output><button type="button" data-ctl="inc" aria-label="More"${k.value >= k.max ? ' disabled' : ''}>+</button>${k.unit ? `<small>${esc(k.unit)}</small>` : ''}</span>`
  if (k.type === 'menu') return `<button type="button" class="btn small" popovertarget="${k.menu}" aria-haspopup="listbox" aria-label="${esc(r.label)}: ${esc(k.value)}"${dis}><span translate="no">${esc(k.value)}</span><svg class="ic lang-chev" viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 6.5 8 10l3.5-3.5"/></svg></button>`
  if (k.type === 'go') return `<button type="button" class="btn small" data-ctl="go"${dis}>${esc(k.label || 'Open')}${k.keys ? ` <kbd>${esc(k.keys)}</kbd>` : ''}</button>`
  return ''
}
function bindSettingsPage() {
  $('#set-find')?.addEventListener('input', () => renderSettingsPage())
  $('#set-keys')?.addEventListener('click', () => palette.openSheet())
  $('#settings-nav')?.addEventListener('click', (e) => {
    const a = e.target.closest('[data-set-sec]')
    if (!a) return
    e.preventDefault()
    $(`#set-${a.dataset.setSec}`)?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  })
  $('#set-body')?.addEventListener('click', async (e) => {
    const ctl = e.target.closest('[data-ctl]')
    const item = e.target.closest('[data-set]')
    if (!ctl || !item || ctl.disabled) return
    const r = paletteSettings('page').flatMap((s) => s.rows).find((x) => x.id === item.dataset.set)
    const k = r?.control
    if (!k) return
    const t = ctl.dataset.ctl
    try {
      if (t === 'switch') await k.set(!k.on)
      else if (t === 'seg') await k.set(ctl.dataset.v)
      else if (t === 'dec' || t === 'inc') await k.set(Math.max(k.min, Math.min(k.max, k.value + (t === 'dec' ? -1 : 1))))
      else if (t === 'go') return k.run()
    } catch (err) {
      console.error(err)
    }
    // the page stays where it is: redraw, then put the focus back on the same control
    const sel = `[data-set="${item.dataset.set}"] [data-ctl="${t}"]${t === 'seg' ? `[data-v="${ctl.dataset.v}"]` : ''}`
    if (state.view === 'settings') renderSettingsPage()
    $(sel)?.focus()
  })
}

// ---------------------------------------------------------------- About: the text of about.html, one source for both
let aboutP = null
async function renderAbout() {
  const host = $('#about-body')
  try {
    aboutP ||= fetch(`${BASE}/about.html`, { cache: 'no-cache', signal: AbortSignal.timeout(20000) }).then((r) => (r.ok ? r.text() : Promise.reject(new Error(`HTTP ${r.status}`))))
    const doc = new DOMParser().parseFromString(await aboutP, 'text/html')
    const art = doc.querySelector('article')
    host.innerHTML = art ? art.innerHTML : '<p class="empty">About Desq could not be read.</p>'
  } catch (e) {
    aboutP = null
    host.innerHTML = `<p class="empty">About Desq could not be loaded (${esc(e.message)}). <a href="about.html">Open the page</a>.</p>`
  }
  host.removeAttribute('aria-busy')
}

function bindPages() {
  CalendarUi.init({
    api, esc, toast, timeShort,
    confirm: askConfirm,
    lang: I18n.uiLang,
    hasCalendar: () => Boolean(state.config?.calendar),
    sets: () => state.sets,
    minutesOf: Sets.examMinutes,
    saveSet: async (id, body) => replaceSet(await store.updateSet(id, body)),
    redrawExams: () => state.examsView && renderExams(),
  })
  $('#academy-body').addEventListener('click', academy.click)
  $('#profile-body').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-pr]')
    if (b?.dataset.pr === 'tasks') setSidebar(true)
    else if (b?.dataset.pr === 'signin') openSignIn()
    else if (b) {
      if (state.space !== b.dataset.spaceTo) await switchSpace(b.dataset.spaceTo)
      openAcademy()
    }
  })
  $('#exams-body').addEventListener('click', (e) => {
    if (e.target.closest('#exam-new')) return newExamSet()
    const day = e.target.closest('[data-exam-day]')
    if (day) return CalendarUi.openDay(day)
    if (e.target.closest('#exam-in-assembly')) return newExamPaper()
    const paper = e.target.closest('[data-exam-paper]')
    if (paper) return examPaperFromSet(paper.dataset.examPaper)
    const draft = e.target.closest('[data-open-paper]')
    if (draft) {
      e.preventDefault()
      return openTaskAnywhere(draft.dataset.openPaper)
    }
    const sub = e.target.closest('[data-submit-exam]')
    if (sub) submitExam(sub.dataset.submitExam)
  })
  const copyAddress = async (done) => {
    try {
      await navigator.clipboard.writeText($('#connector-url').textContent)
      toast(done)
    } catch {
      toast('Could not copy. Select the address and copy it by hand.')
    }
  }
  $('#connector-copy').onclick = () => copyAddress('Address copied. Paste it in Claude.')
  $('#chatgpt-copy').onclick = () => copyAddress('Address copied. Paste it in ChatGPT.')
  for (const list of ['#connector-list', '#chatgpt-list'])
    $(list).addEventListener('click', (e) => {
      const btn = e.target.closest('[data-disconnect]')
      if (btn) disconnectApp(btn)
    })
  $('#copy-import').onclick = async () => {
    const text = JSON.stringify(IMPORT_EXAMPLE, null, 2)
    try {
      await navigator.clipboard.writeText(text)
      toast('Copied: an example for POST /api/import. Its full description is in the README.')
    } catch {
      toast('Could not copy. The format is in the README under “Adding tasks from a course chat”.')
    }
  }
  bindSettingsPage()
}

async function newTask({ setId } = {}) {
  if (inAssembly() && !setId) return AssemblyUi.newDoc('blank')
  depart()
  // until the new task is open, nothing typed can land in the task that was open before
  const main = $('#main')
  main.inert = true
  let id
  try {
    const set = setId ? state.sets.find((s) => s.id === setId) : null
    const subject = set?.subject || SPACES[state.space].defaultSubject
    const t = await store.create({ title: 'Untitled task', subject, ...(set ? { setId: set.id } : {}) })
    driveChanged()
    await loadTasks()
    main.inert = false
    state.editNext = id = t.id
    await openTask(id)
  } finally {
    main.inert = false
  }
  $('#title').focus()
  $('#title').select()
  if (state.current?.id === id) offerNewTaskUndo(id)
}

function closeTask() {
  depart()
  saveScroll()
  state.current = null
  state.dirty = false
  renderConflict()
  if (isPhone()) setSidebar(false)
  const home = showView('empty')
  setRoute('')
  renderList()
  settleScroll(home, progressReady())
}

// ---------------------------------------------------------------- command palette (Ctrl/Cmd+K) and shortcuts (?)
const SPACE_NAME = { math: 'Mathematics', physics: 'Physics', assembly: 'Assembly' }
async function openSetAnywhere(id) {
  const set = state.sets.find((s) => s.id === id)
  if (set && spaceOf(set.subject) !== state.space) {
    setSpace(spaceOf(set.subject))
    renderList()
  }
  await openSetView(id)
  if (isPhone()) setSidebar(false)
}
// what a press on this element is going to need: a task ("task:<id>"), a lobby (its id) or nothing
function aheadOf(el) {
  const on = el.closest('#move-on, #gb-next') && state.current && moveTarget(state.current)?.id
  if (on) return store.kind === 'server' ? `task:${on}` : null
  const step = el.closest('#next-task, #prev-task')
  const own = el.closest('[data-id], [data-set-next], [data-lobby], [data-lobby-open], [data-open-lobby], a[href^="#"]')
  const href = own?.getAttribute('href') || ''
  const walk = step && academy.at(state.current && rowOf(state.current.id))
  const walkTo = walk && (step.id === 'next-task' ? walk.next : walk.prev)
  const onRoad = el.closest('[data-ac-task]')?.dataset.acTask || walkTo?.key
  const task = onRoad ? (state.tasks.find((t) => t.packRef === onRoad) || rowOf(onRoad))?.id : walk ? null : step ? stepTarget(state.current, step.id === 'next-task' ? 1 : -1)?.id : own?.dataset.setNext || own?.dataset.id || href.slice(1)
  if (task && rowOf(task)) return store.kind === 'server' && task !== state.current?.id ? `task:${task}` : null
  const lobby = (own?.dataset.lobbyOpen || own?.dataset.openLobby || own?.dataset.lobby || (/^#lobby=(.+)/.exec(href) || [])[1] || '').split('/')[0]
  return lobby && !lobbyHere.has(lobby) && knownLobbies().some((l) => l.id === lobby) ? lobby : null
}
async function openTaskAnywhere(id) {
  await openTask(id)
  renderList()
  if (isPhone()) setSidebar(false)
}

// ---------------------------------------------------------------- formula sheet
// A drawer with the formulas the exam tables allow (formulas.js). The pictures come from /formula-sheet.json, made at
// build; a click copies a formula.
const formulaUi = { svgs: null, loading: null, urls: new Map(), builtFor: '', open: new Set(), returnFocus: null }
try {
  formulaUi.open = new Set(JSON.parse(localStorage.getItem('desq-formula-open') || '[]'))
} catch {}
// set down in a dock (Arrange) it is open unless it was put out of view (tucked) with its close button or F
const formulasOpen = () => (Arrange.formulasDocked() ? !Arrange.isTucked('formulas') : !$('#formula-panel').classList.contains('hidden'))

function toggleFormulas(show = !formulasOpen()) {
  // in a dock: showing brings its tab forward (and back into view); hiding puts it fully out of view, keeping its
  // place in the dock for the next time
  if (Arrange.formulasDocked()) {
    if (show !== formulasOpen()) Morph.glideDock(() => dockFormulas(show))
    else dockFormulas(show)
    return
  }
  if (show === formulasOpen()) {
    if (show && !touchFirst()) $('#fs-search').focus()
    return
  }
  $('#formula-panel').classList.toggle('hidden', !show)
  $('#formula-btn').setAttribute('aria-expanded', String(show))
  renderNav()
  if (show) {
    formulaUi.returnFocus = document.activeElement
    renderFormulas()
    // the panel is still on its way in from the edge: the page must not scroll to meet it
    if (!touchFirst()) $('#fs-search').focus({ preventScroll: true })
    loadFormulaSvgs()
  } else {
    const back = formulaUi.returnFocus
    formulaUi.returnFocus = null
    if (back && back !== document.body && document.contains(back)) back.focus?.()
  }
  Arrange.refresh()
}
function dockFormulas(show) {
  const was = formulasOpen()
  if (show) {
    Arrange.reveal('formulas')
    if (!was) renderFormulas()
    if (!touchFirst()) $('#fs-search').focus({ preventScroll: true })
  } else if (was) {
    const inside = $('#formula-panel').contains(document.activeElement)
    Arrange.tuck('formulas', true)
    if (inside) $('#formula-btn')?.offsetParent ? $('#formula-btn').focus() : document.activeElement?.blur?.()
    if (!formulaUi.toldTuck) {
      formulaUi.toldTuck = true
      toast('Formula sheet hidden. Press F, or use its button, to bring it back.')
    }
  }
  $('#formula-btn')?.setAttribute('aria-expanded', String(formulasOpen()))
  renderNav()
  Arrange.refresh()
}

function loadFormulaSvgs() {
  formulaUi.loading ||= fetch(`${BASE}/formula-sheet.json`)
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null)
    .then((svgs) => {
      // without the file each image comes from /math.svg instead
      formulaUi.svgs = svgs && typeof svgs === 'object' ? svgs : {}
      formulaUi.builtFor = ''
      if (formulasOpen()) renderFormulas()
    })
  return formulaUi.loading
}

function formulaSrc(tex) {
  const svg = formulaUi.svgs?.[tex]
  if (!svg) return `${BASE}/math.svg?latex=${encodeURIComponent(tex)}`
  if (!formulaUi.urls.has(tex)) formulaUi.urls.set(tex, URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })))
  return formulaUi.urls.get(tex)
}

function renderFormulas() {
  const body = $('#fs-body')
  if (!formulaUi.svgs) {
    body.innerHTML = '<div class="skeleton-list" aria-hidden="true"><div></div><div></div><div></div><div></div><div></div></div>'
    return
  }
  const key = `${state.space}|${state.lang}`
  if (formulaUi.builtFor !== key) {
    const fi = state.lang === 'fi'
    const name = (o) => (fi ? o.fi : o.en)
    const other = (o) => (fi ? o.en : o.fi)
    const groupName = { math: fi ? 'Matematiikka' : 'Mathematics', physics: fi ? 'Fysiikka' : 'Physics' }
    let group = ''
    let html = ''
    for (const sec of Formulas.orderedSections(state.space)) {
      if (sec.space !== group) {
        group = sec.space
        html += `<h3 class="fs-group">${groupName[group]}</h3>`
      }
      html += `<details class="fs-sec" data-sec="${sec.id}"${formulaUi.open.has(sec.id) ? ' open' : ''}><summary><span>${esc(name(sec))}</span><span class="fs-count">${sec.items.length}</span></summary><ul class="fs-list">`
      html += sec.items
        .map(
          (it, i) =>
            `<li data-i="${i}"><button type="button" class="fs-item" data-tex="${esc(it.tex)}" title="Copy"><span class="fs-name">${esc(name(it))}</span><span class="fs-alt" translate="no" lang="${fi ? 'en' : 'fi'}">${esc(other(it))}</span><img alt="${esc(it.tex)}" src="${formulaSrc(it.tex)}" loading="lazy" decoding="async">${it.note ? `<span class="fs-note">${esc(fi ? it.note[1] : it.note[0])}</span>` : ''}<span class="sr-only">Copy</span></button></li>`,
        )
        .join('')
      html += '</ul></details>'
    }
    body.innerHTML = html + '<p class="fs-empty hidden" id="fs-empty" role="status"></p>'
    formulaUi.builtFor = key
  }
  filterFormulas()
}

function filterFormulas() {
  const body = $('#fs-body')
  if (!body.querySelector('.fs-sec')) return
  const q = $('#fs-search').value.trim()
  let shown = 0
  for (const det of body.querySelectorAll('.fs-sec')) {
    const sec = Formulas.SECTIONS.find((s) => s.id === det.dataset.sec)
    let n = 0
    for (const li of det.querySelectorAll('li')) {
      const ok = Formulas.matchItem(sec.items[li.dataset.i], sec, q)
      li.classList.toggle('hidden', !ok)
      if (ok) n++
    }
    det.classList.toggle('hidden', !n)
    det.querySelector('.fs-count').textContent = q ? `${n} of ${sec.items.length}` : String(sec.items.length)
    // while searching every section with a match is open; afterwards the ones the student opened
    det.open = q ? n > 0 : formulaUi.open.has(sec.id)
    shown += n
  }
  for (const h of body.querySelectorAll('.fs-group')) {
    let any = false
    for (let el = h.nextElementSibling; el && !el.classList.contains('fs-group'); el = el.nextElementSibling) {
      if (el.classList.contains('fs-sec') && !el.classList.contains('hidden')) any = true
    }
    h.classList.toggle('hidden', !any)
  }
  const empty = $('#fs-empty')
  empty.classList.toggle('hidden', shown > 0)
  empty.textContent = shown ? '' : `No formula matches “${q}”. Try another word, in English or Finnish.`
}

async function copyFormula(tex) {
  const did = await putFormula(tex)
  toast(did ? `Formula copied. Paste it into the answer with ${modKey()}+V.` : 'Could not copy: the browser did not allow it.')
  return did
}
// a formula on the clipboard: false when the browser did not allow it
async function putFormula(tex) {
  try {
    if (window.ClipboardItem && navigator.clipboard?.write) {
      // plain text (LaTeX) for a formula box, HTML (the formula image) for the answer itself
      await navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([tex], { type: 'text/plain' }), 'text/html': new Blob([mathImg(tex)], { type: 'text/html' }) })])
    } else {
      await navigator.clipboard.writeText(tex)
    }
    return true
  } catch {
    return false
  }
}

function bindFormulas() {
  $('#formula-btn').onclick = () => toggleFormulas()
  $('#lens-btn').onclick = (e) => lensNow().toggle(e.currentTarget.dataset.lens || null)
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-lens-open]')
    if (b) lensNow().open(b.dataset.lensOpen)
  })
  $('#fs-close').onclick = () => toggleFormulas(false)
  // the pointer on a task or a lobby: what the press will need is fetched ahead
  watchPointer(aheadOf, (what) => {
    if (what.startsWith('task:')) ahead.warm(what.slice(5))
    else loadLobby(what).catch(() => {})
  })
  // the pointer on its button: the pictures are fetched ahead, so the sheet slides in with its content
  document.addEventListener('pointerover', (e) => !formulaUi.loading && e.target.closest?.('#formula-btn, [data-qa="sheet"]') && loadFormulaSvgs(), { passive: true })
  $('#fs-search').oninput = filterFormulas
  $('#fs-body').onclick = (e) => {
    const b = e.target.closest('.fs-item')
    if (b) copyFormula(b.dataset.tex)
  }
  // remember which sections the student keeps open (not the ones a search opened)
  $('#fs-body').addEventListener(
    'toggle',
    (e) => {
      const det = e.target
      if (!det.classList?.contains('fs-sec') || $('#fs-search').value.trim()) return
      if (det.open) formulaUi.open.add(det.dataset.sec)
      else formulaUi.open.delete(det.dataset.sec)
      try {
        localStorage.setItem('desq-formula-open', JSON.stringify([...formulaUi.open]))
      } catch {}
    },
    true,
  )
  $('#formula-panel').addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return
    e.preventDefault()
    e.stopPropagation()
    const input = $('#fs-search')
    if (input.value) {
      input.value = ''
      filterFormulas()
      input.focus()
    } else if (!Arrange.formulasDocked()) toggleFormulas(false)
  })
}

// ---------------------------------------------------------------- print / PDF
// A task or a set as a clean document (print.js) in #print-root, which replaces the page when printing.
const printUi = { taskId: null, setId: null, title: '' }
const printSetOf = () => (printUi.setId ? state.sets.find((s) => s.id === printUi.setId) || null : null)
const radioValue = (name) => document.querySelector(`input[name="${name}"]:checked`)?.value

function openPrint({ setId = null, paper = false } = {}) {
  if (!setId && state.current?.deck) return SlidesUi.pdf('show') // slides are printed from their PDF
  const taskId = setId ? null : state.current?.id || null
  const set = setId ? state.sets.find((s) => s.id === setId) || null : taskId ? setOf(rowOf(taskId) || state.current) : null
  if (!taskId && !set) return toast('Open a task or a set to print it.')
  printUi.taskId = taskId
  printUi.setId = set?.id || null
  // "this task or the whole set" only when both make sense
  $('#print-scope-box').classList.toggle('hidden', !(taskId && set))
  document.querySelector(`input[name="print-scope"][value="${taskId ? 'task' : 'set'}"]`).checked = true
  if (set) $('#print-set-label').textContent = `The whole set “${set.title || 'Untitled set'}” (${plural((set.taskIds || []).length, 'task', 'tasks')})`
  document.querySelector(`input[name="print-mode"][value="${paper ? 'paper' : 'answers'}"]`).checked = true
  $('#print-lang').value = contentLang(state.lang)
  updatePrintOptions()
  printUi.returnFocus = document.activeElement
  $('#print-dialog').classList.remove('hidden')
  $('#print-go').focus()
}

function closePrintDialog() {
  $('#print-dialog').classList.add('hidden')
  const back = printUi.returnFocus
  printUi.returnFocus = null
  if (back && back !== document.body && document.contains(back)) back.focus?.()
}

function updatePrintOptions() {
  const paper = radioValue('print-mode') === 'paper'
  const scopeSet = radioValue('print-scope') === 'set' ? printSetOf() : printUi.taskId ? setOf(rowOf(printUi.taskId)) : null
  const hidden = Sets.gradingWaits(scopeSet)
  const box = $('#print-grading')
  box.disabled = paper || hidden
  if (box.disabled) box.checked = false
  $('#print-grading-hint').textContent = paper ? '(not on an exam paper)' : hidden ? '(hidden until the exam is submitted)' : ''
}

async function runPrint() {
  const scope = printUi.taskId && radioValue('print-scope') !== 'set' ? 'task' : 'set'
  const paper = radioValue('print-mode') === 'paper'
  const withGrading = $('#print-grading').checked && !paper
  const lang = $('#print-lang').value === 'fi' ? 'fi' : 'en'
  const set = scope === 'set' ? printSetOf() : null
  closePrintDialog()
  await flushSave()
  const ids = set ? set.taskIds || [] : [printUi.taskId]
  const tasks = (await Promise.all(ids.map((id) => store.get(id).catch(() => null)))).filter(Boolean)
  if (!tasks.length) return toast(set ? 'This set has no tasks to print.' : 'Could not load the task to print.')
  const gradingHidden = Sets.gradingWaits(set || setOf(rowOf(tasks[0].id) || tasks[0]))
  const html = Print.printDocument({ set, tasks }, { paper, withGrading, gradingHidden, lock: state.config?.lock, lang, safe: safeHtml, statement: stmtHtml, rich: richText })
  const name = set ? set.title || 'Untitled set' : titleIn(tasks[0], lang) || 'Untitled task'
  await printNow(html, paper ? `${name} (exam paper)` : name)
}

async function printNow(html, title) {
  const root = $('#print-root')
  root.innerHTML = html
  document.body.classList.add('printing')
  // the formulas must be loaded before the browser takes its snapshot
  const pending = [...root.querySelectorAll('img')].filter((i) => !i.complete)
  if (pending.length) {
    const slow = setTimeout(() => toast(`Preparing ${plural(pending.length, 'formula', 'formulas')} for printing...`), 600)
    const loaded = Promise.all(pending.map((i) => new Promise((r) => (i.addEventListener('load', r, { once: true }), i.addEventListener('error', r, { once: true })))))
    await Promise.race([loaded, new Promise((r) => setTimeout(r, 20000))])
    clearTimeout(slow)
    if ($('#toast').textContent.startsWith('Preparing')) $('#toast').classList.add('hidden')
  }
  // the title is the file name the browser suggests for a PDF
  printUi.title ||= document.title
  document.title = title
  window.print()
}

function endPrint() {
  document.body.classList.remove('printing')
  $('#print-root').innerHTML = ''
  if (printUi.title) document.title = printUi.title
  printUi.title = ''
}

// printing from the browser's menu without the dialog: the open task with its answer, as it is on screen
function printFallback() {
  if (document.body.classList.contains('printing') || !state.current || state.setView) return
  const t = { ...state.current, title: $('#title').value.trim() || 'Untitled task', source: $('#source').value.trim(), promptHtml: state.promptHtml, promptHtmlFi: state.promptHtmlFi, answerHtml: state.answerHtml, parts: state.parts || undefined }
  $('#print-root').innerHTML = Print.printDocument({ tasks: [t] }, { lang: contentLang(state.lang), safe: safeHtml, statement: stmtHtml, rich: richText })
  document.body.classList.add('printing')
}

function bindPrint() {
  $('#print-task').onclick = () => openPrint()
  $('#print-set').onclick = () => state.setView && openPrint({ setId: state.setView })
  $('#grade-set').onclick = () => state.setView && gradeSet(state.setView)
  $('#print-close').onclick = closePrintDialog
  $('#print-cancel').onclick = closePrintDialog
  $('#print-go').onclick = runPrint
  $('#print-dialog').addEventListener('change', updatePrintOptions)
  $('#print-dialog').addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      closePrintDialog()
    }
  })
  $('#print-dialog').addEventListener('click', (e) => {
    if (e.target.id === 'print-dialog') closePrintDialog()
  })
  window.addEventListener('beforeprint', printFallback)
  window.addEventListener('afterprint', endPrint)
}

// a visitor's free typesets: what the server said last, else the day's allowance
const typesetQuota = () => (store.kind === 'browser' ? `${state.freeTypesetsLeft ?? state.config?.freeTypesetsPerDay ?? 3} free typesets left today · sign in for more` : '')

// the palette's pictures: the first rule that matches an action's label gives its icon (public/icons.js)
const ACTION_ICONS = [
  [/^New task/, 'newTask'], [/^New set/, 'newSet'], [/^New document/, 'doc'], [/Overleaf/, 'doc'], [/^(Today|Start)$/, 'home'], [/^Back to/, 'back'],
  [/^Lobbies/, 'lobbies'], [/^Map/, 'map'], [/exam/i, 'exam'], [/^Connections/, 'plug'], [/^Settings/, 'sliders'],
  [/^Sign in/, 'signin'], [/^How Desq/, 'info'], [/^Sort/, 'sort'], [/^Add or update/, 'download'], [/^Check steps/, 'steps'],
  [/^Grade/, 'grade'], [/^Typeset/, 'typeset'], [/^Export .*PDF/, 'pdf'], [/slides/, 'doc'], [/Lean/, 'lean'], [/^(Switch to|Open Assembly)/, 'space'],
  [/^Heading/, 'heading'], [/^Next task/, 'down'], [/^Previous task/, 'up'], [/Google Drive now/, 'sync'], [/Google Drive/, 'drive'],
  [/sidebar/, 'sidebar'], [/^Versions/, 'history'], [/^Try again/, 'retry'], [/^Duplicate/, 'copy'], [/^Review/, 'review'],
  [/^Progress/, 'progress'], [/two planes/, 'planes'], [/^Visualize/, 'viz'], [/^Iterations/, 'numbers'], [/^Lens/, 'search'], [/trash/, 'trash'], [/^Search/, 'search'],
  [/^Print/, 'print'], [/arrang/i, 'arrange'], [/^Keyboard/, 'keyboard'], [/formula templates/, 'templates'], [/^Insert a table/, 'table'],
  [/^Insert a figure/, 'figure'], [/^Draw a graph/, 'figure'], [/LaTeX source/, 'code'], [/scrolling/, 'scroll'], [/^Dark/, 'moon'], [/^Light/, 'sun'], [/system/, 'system'],
]
const actionIcon = (label) => ICONS[(ACTION_ICONS.find(([re]) => re.test(label)) || [])[1]] || ''
// a lobby's tile in the palette: its area's colour and symbol
const lobbyTile = (l) => ({ cls: `a-${areaOf(l.id)}${l.kind === 'purple' ? ' uni' : ''}`, glyph: glyphHtml(l.id) })

function paletteCommands() {
  const cmds = []
  const act = (label, run, extra = {}) => cmds.push({ group: 'Actions', label, run, svg: actionIcon(label), ...extra })
  const t = state.current
  const viewSet = state.setView ? state.sets.find((s) => s.id === state.setView) : null
  const set = viewSet || setOfCurrent()
  act('New task', () => newTask(), { words: 'add create write' })
  if (viewSet) act(`New task in “${viewSet.title || 'Untitled set'}”`, () => newTask({ setId: viewSet.id }), { words: 'add create set' })
  act('New set', () => newSet(), { words: 'add create group sheet exam' })
  act(showToday() ? 'Today' : 'Start', () => goHome(), { words: 'home start today plan map goal' })
  act('Lobbies', () => openLobbies(), { words: 'lobby areas packs catalog' })
  act('Academy', () => openAcademy(), { words: 'academy road path exam matriculation next start course whole subject' })
  act('Profile', () => openProfile(), { words: 'profile me account milestones weeks activity road achievements' })
  act('Map of the lobbies', () => palette.open({ mapMode: true }), { keys: 'Tab', words: 'map areas lobbies overview subject world' })
  if (state.member) {
    act('Exams', () => openExams(), { words: 'exam mock timer sitting' })
    act('Connections: Google Drive, your Claude, calendar, GitHub', () => openConnections(), { words: 'drive google claude calendar outlook apple import export api github source' })
    act('Settings page', () => openSettings(), { words: 'settings page theme language goal account sign out preferences' })
  } else act('Sign in', () => openSignIn(), { words: 'sign in account google microsoft school log login register create' })
  act('Settings', () => palette.open({ settingsMode: true }), { words: 'settings preferences options theme language dark light suomi finnish layout writing account' })
  act('How Desq works', () => openAbout(), { words: 'about help how it works privacy' })
  if (state.tasks.some((t) => !t.packRef)) act('Sort my tasks into lobbies', () => openSort(), { words: 'sort match move lobby topic level organise' })
  if (state.lobbyView) act('Add or update this lobby', () => addFromLobby(state.lobbyView), { words: 'add update pack lobby tasks' })
  for (const l of [...(catalog || []), ...(ownerView() ? planned : [])]) {
    cmds.push({ group: 'Lobbies', label: l.title, hint: [...lobbyCourses(l), l.planned ? 'in the making' : ''].filter(Boolean).join(' · '), tile: lobbyTile(l), run: () => openLobby(l.id), words: `lobby ${l.courses.join(' ')} ${l.id}` })
  }
  if (state.config?.tutor && state.member && tutorOn()) {
    act('Ask Desq AI', () => tutor?.open(), { words: 'ai chat tutor help hint stuck question' })
    act('Let Desq AI take a look', () => tutor?.takeLook(), { words: 'ai tutor look check comment eye work' })
  }
  if (t && !$('#check-btn').disabled) act('Check steps', () => runCheck(), { words: 'sympy verify step check' })
  if (t && !$('#grade-btn').disabled) act('Grade answer', () => runGrade(), { words: 'grade score points claude' })
  if (t && !t.deck && state.config?.canTypeset !== false) act('Typeset: LaTeX and PDF', () => TypesetUi.openTypeset(), { words: 'typeset latex tex pdf export compile layout print overleaf' })
  if (t && state.config?.canLean) {
    // a plain task with an approved statement starts the check; otherwise the Lean tab opens at its next step
    const ready = !state.parts?.length && t.lean?.approvedAt && !checksHeld()
    act(ready ? 'Verify with Lean' : 'Open the Lean tab', () => {
      setTab('lean')
      if (ready) leanDo(null, 'run')
    }, { words: 'lean mathlib proof formal verify theorem' })
  }
  for (const otherSpace of Object.keys(SPACES).filter((x) => x !== state.space)) {
    // "switch" stays the way between Mathematics and Physics; Assembly is opened by its name
    act(otherSpace === 'assembly' ? 'Open Assembly, the document space' : `Switch to ${SPACE_NAME[otherSpace]}`, () => switchSpace(otherSpace), {
      tile: { cls: `pal-space sp-${otherSpace}`, glyph: SPACE_GLYPH[otherSpace] }, words: otherSpace === 'assembly' ? 'space world assembly documents document switch' : 'space world subject mathematics physics' })
  }
  if (docOpen() && t.deck) {
    act('Present the slides', () => SlidesUi.present(), { words: 'present show full screen slides' })
    act('Export the slides as PDF', () => SlidesUi.pdf('show'), { words: 'export pdf download slides steps' })
    act('Export a PDF to hand out', () => SlidesUi.pdf('hand'), { words: 'export pdf print handout paper slides' })
  } else if (docOpen()) {
    act('Heading: make this line a section heading', () => ribbonAction('heading'), { words: 'heading section title outline document' })
    act('Export as PDF', () => TypesetUi.openTypeset(), { words: 'export pdf typeset document' })
  }
  if (t) act('Add a picture to the answer', () => pickPictures(), { words: 'image photo screenshot attach upload file handwriting' })
  act('Make slides from LaTeX', () => SlidesUi.openPaste(), { words: 'slides beamer presentation latex paste copilot teacher powerpoint' })
  act('Import from Overleaf', () => OverleafUi.open(), { words: 'import overleaf latex tex zip document assembly project' })
  if (inAssembly()) for (const tpl of Assembly.TEMPLATES) act(`New document: ${tpl.title}`, () => AssemblyUi.newDoc(tpl.id), { words: 'new document assembly template ' + tpl.sub })
  const running = runningExam()
  if (running) act(`Submit the exam “${running.title || 'Untitled set'}”`, () => submitExam(running.id), { words: 'exam submit finish' })
  else if (set && set.mode === 'exam' && Sets.examPhase(set) === 'ready' && (set.taskIds || []).length) {
    act(`Start the exam “${set.title || 'Untitled set'}”`, async () => {
      if (state.setView !== set.id) await openSetAnywhere(set.id)
      startExam()
    }, { words: 'exam start timer' })
  }
  if (t && setOf(rowOf(t.id) || t)) {
    act('Next task in the set', () => stepTask(1), { keys: 'J' })
    act('Previous task in the set', () => stepTask(-1), { keys: 'K' })
  }
  if (t || viewSet) act(state.member ? 'Back to Today' : 'Back to Start', () => closeTask(), { words: 'close home empty back to the notebook' })
  if (!$('#drive-open').classList.contains('hidden')) act('Open from Google Drive', () => openDriveBrowser(), { words: 'google drive import file pdf' })
  if (drive.sync?.folderId && !drive.sync.disconnected) act('Sync with Google Drive now', () => runPass({ interactive: true }), { words: 'drive sync now' })
  act(sidebarShown() ? 'Hide sidebar' : 'Show sidebar', () => toggleSidebar(), { words: 'sidebar task list tasks' })
  if (t) act('Versions of this task', () => setTab('versions'), { words: 'history undo restore earlier version' })
  if (t) act('Try again with an empty answer', () => tryAgain(t.id), { words: 'retry practise practice copy fresh review' })
  if (t) act('Duplicate this task', () => duplicateTask(), { words: 'copy clone' })
  act('Review: tasks to practise again', () => openReview(), { words: 'review practise practice queue spaced repetition retry' })
  act('Progress', () => openProgress(), { words: 'progress statistics stats average trend course issues' })
  act('Visualize a function: two planes', () => openVisualizers('planes'), { words: 'visualizer visualizers complex function plot graph mapping conformal grid map planes transformation picture' })
  act('Lens: a small visualizer over the page', () => lensNow().toggle(), { words: 'lens floating visualizer small panel phase portrait map iterate overlay complex' })
  act('Iterations and fractals', () => openVisualizers('iter'), { words: 'visualizer iteration iterate fractal mandelbrot julia newton orbit gpu graphics card recursion sequence dynamics chaos' })
  act('Curves: cardioid and its relatives', () => openVisualizers('curves'), { words: 'visualizer cardioid drawer heart curve nephroid astroid deltoid limacon epicycloid hypocycloid spirograph rolling circle times table polar equation rose lemniscate spiral butterfly caustic' })
  act('Sequences: cobweb and bifurcation', () => openVisualizers('seq'), { words: 'visualizer sequence recursion recursive cobweb staircase bifurcation logistic fixed point cycle period chaos x_{n+1}' })
  act('Power series in their disc', () => openVisualizers('series'), { words: 'visualizer series power taylor maclaurin partial sum radius convergence disc geometric exp' })
  act('Visualize a function: phase portrait', () => openVisualizers('phase'), { words: 'visualizer visualizers complex function plot graph domain colouring coloring phase portrait zeros poles picture' })
  act(lookLocked() ? 'Unlock the visualizer look: follow light and dark' : `Lock the visualizer look: ${getLook() === 'night' ? 'Night' : 'Paper'}`, () => setLookLock(!lookLocked()), { words: 'visualizer look paper night lock unlock theme dark light pictures fractal' })
  act('Open the trash', () => openTrash(), { words: 'deleted restore bin trash undo' })
  act('Search in content', () => openSearch(''), { keys: '/', words: 'find statement answer guidelines filter course score' })
  if (t || viewSet) {
    act(viewSet ? 'Print this set' : 'Print this task', () => openPrint({ setId: viewSet?.id || null }), { keys: `${modKey()}+P`, words: 'print pdf paper save' })
    act('Print as exam paper', () => openPrint({ setId: viewSet?.id || null, paper: true }), { words: 'print pdf paper exam statements no answers' })
  }
  act(Arrange.isArranging() ? 'Done arranging the layout' : 'Arrange the layout', () => Arrange.toggle(), { words: 'arrange layout panels panel sidebar dock docks resize width column widgets move tabs edit look' })
  act('Keyboard shortcuts', () => palette.openSheet(), { keys: '?', words: 'help keys' })
  act(mathBarOn() ? 'Hide the formula templates (roots, fractions, matrices)' : 'Show the formula templates (roots, fractions, matrices)', () => setFormulaPart(MATH_BAR_KEY, !mathBarOn()), {
    words: 'formula toolbar latex commands command bar buttons templates matrix matrices rows cases sqrt frac integral limit symbols math editor view',
  })
  if (t) for (const shape of TableGrid.SHAPES) act(`Insert a table: ${shape.name}`, () => insertTable(shape.id), { words: 'table array grid rows columns lines taulukko synthetic division horner sign chart merkkikaavio values matrix' })
  if (t) act('Draw a graph', () => insertFigure(null, GraphUi), { keys: `${modKey()}+G`, words: 'graph function plot points coordinate axes units grid line fit curve kuvaaja funktio piste koordinaatisto akselit yksikkö suora' })
  if (t) act('Draw in 3D', () => insertFigure(null, Space), { words: '3d space solid cube box pyramid cone cylinder sphere prism plane vector section net surface revolution avaruus kappale kuutio pyramidi kartio lieriö pallo särmiö taso vektori leikkaus pinta' })
  act(caseMatters() ? 'Units in any case: M and m alike' : 'Capital letters matter in units', () => setPref(CASE_KEY, caseMatters() ? '0' : ''), { words: 'calculator physics unit shift capital small letter laskin yksikkö iso kirjain' })
  act(CalcUi.keysOn() ? 'Hide the keys of the calculator' : 'Show the keys of the calculator', () => CalcUi.showKeys(!CalcUi.keysOn()), { words: 'calculator cas buttons fold hide show laskin näppäimet piilota näytä' })
  for (const [h, name] of [[0, 'Functions of the calculator: numbers'], [1, 'Functions of the calculator: symbols'], [2, 'Functions of the calculator: no result']]) if (h !== CalcUi.lookNow()) act(name, () => chooseLook(h), { words: 'calculator cas result hide show letters symbols numbers derivative laskin tulos piilota näytä kirjaimet luvut' })
  act(casAccepted() ? 'Stop accepting CAS in maths tasks' : 'Accept CAS in maths tasks (the grader will know)', () => acceptCas(!casAccepted()), { words: 'calculator cas allow enable turn on off graph builder laskin salli maths part b' })
  act('Floating calculator', () => floatCalc(), { keys: `${modKey()}+Shift+Enter`, words: 'calculator floating overlay window quick decimal numbers cas always on top laskin kelluva ikkuna' })
  if (t) act('Open the spreadsheet', () => insertCalc({ tab: 'sheet' }), { words: 'spreadsheet excel table data measurement cells columns fit line parabola taulukko taulukkolaskenta mittaus sovite suora paraabeli' })
  if (t) act('Open the calculator', () => insertCalc(), { words: 'calculator cas calculate compute solve equation derivative integral simplify expand factor limit exact value laskin laske ratkaise yhtälö derivaatta integraali sievennä' })
  if (t) act('Insert a figure', () => insertFigure(), { keys: `${modKey()}+F`, words: 'figure drawing diagram force free-body circuit ray graph wave kuvio piirros voimakuvio kytkentä' })
  act(latexSourceOn() ? 'Hide the LaTeX source of formulas' : 'Show the LaTeX source of formulas', () => setFormulaPart(LATEX_SOURCE_KEY, !latexSourceOn()), {
    words: 'formula latex source code column text field raw view commands',
  })
  act(freeScrollOn() ? 'Free scrolling off: the task ends at its end' : 'Free scrolling: scroll the task past its end', () => setFreeScroll(!freeScrollOn()), {
    words: 'scroll scrolling free past end overscroll middle centre center typewriter room space below guidelines',
  })
  const theme = themeChoice()
  if (theme !== 'dark') act('Dark theme', () => setTheme('dark'), { words: 'theme dark night mode colours colors appearance' })
  if (theme !== 'light') act('Light theme', () => setTheme('light'), { words: 'theme light day mode colours colors appearance' })
  if (theme !== 'system') act('Theme: follow the system', () => setTheme('system'), { words: 'theme system auto automatic dark light mode appearance' })
  for (const p of state.config?.pages || []) act(p.label, () => window.open(new URL(p.path, document.baseURI), p.path), { words: p.words, svg: ICONS.code })
  // the toggles (public/arrange.js): TeX beside, Focus, the formula sheet, the statement's language, two spaces,
  // the marking guidelines; each can be pinned to the top bar or the Quick actions panel
  cmds.push(...Arrange.commands())

  const setTitle = (id) => state.sets.find((s) => s.id === id)?.title || ''
  const tasks = [...state.tasks].sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
  for (const x of tasks) {
    const st = x.setId ? setTitle(x.setId) : ''
    cmds.push({ group: 'Tasks', svg: ICONS.task, label: nameOf(x) || 'Untitled task', hint: [x.subject, st].filter(Boolean).join(' · '), words: [x.source, st, x.subject, x.title, x.titles?.en, x.titles?.fi].filter(Boolean).join(' '), run: () => openTaskAnywhere(x.id) })
  }
  for (const s of state.sets) {
    const n = (s.taskIds || []).length
    cmds.push({ group: 'Sets', svg: ICONS.set, label: s.title || 'Untitled set', hint: ['Set', courseShown(s), plural(n, 'task', 'tasks'), s.mode === 'exam' ? 'exam' : ''].filter(Boolean).join(' · '), words: [s.course, s.subject, s.description].filter(Boolean).join(' '), run: () => openSetAnywhere(s.id) })
  }
  // every topic of every lobby (found by typing; the empty palette shows the lobbies themselves above)
  for (const l of catalog || []) {
    for (const tp of l.topics) cmds.push({ group: 'Topics', tile: lobbyTile(l), label: `${l.title} › ${tp.title}`, hint: 'Topic', run: () => enterTopic(l.id, tp.id), words: `topic lobby ${l.id} ${tp.id}` })
  }
  return cmds
}

const switchSpace = async (space) => space !== state.space && Morph.turn(() => switchSpace0(space))
async function switchSpace0(space) {
  const still = depart()
  setSpace(space)
  // Leave a task, set or lobby of the other space, so each space only shows its own. A set's page also stands open
  // while its exam's first task is on its way: leaving it here calls that task off.
  const lobby = state.lobbyView && (await loadLobby(state.lobbyView).catch(() => null))
  if (!still()) return
  const set = state.setView && state.sets.find((s) => s.id === state.setView)
  const other = (subject) => spaceOf(subject) !== state.space
  if ((state.current && other(state.current.subject)) || (set && other(set.subject)) || (lobby && lobbySpace(lobby) !== state.space)) closeTask()
  else if (state.view === 'empty') renderHome()
  else if (state.lobbiesView) renderLobbies()
  else if (state.examsView) renderExams()
  else if (state.view === 'academy') academy.render(), tintScreen()
  else if (state.view === 'profile') void renderProfile()
  else if (state.progressView) renderProgress()
  else if (state.reviewView) renderReview()
  renderList()
}
// the spaces' signs, as in the header's switch
const SPACE_GLYPH = { math: '∂', physics: 'ħ', assembly: '¶' }


// ---- motion: the system's choice, or calm (almost no movement) for this browser (style: html.dq-still in polish.css)
const MOTION_KEY = 'desq-motion'
const stillOn = () => pref(MOTION_KEY) === 'still'
function applyMotion() {
  document.documentElement.classList.toggle('dq-still', stillOn())
}

// ⌘K Settings: every setting of the app, grouped, each with its control (public/palette.js). The same switches as the
// Settings page, the quick actions and the header, so a change anywhere shows everywhere.
function paletteSettings(scope = 'palette') {
  const page = scope === 'page'
  const q = Object.fromEntries(Arrange.quickStates().map((it) => [it.id, it]))
  const sw = (on, set) => ({ type: 'switch', on: Boolean(on), set })
  const quick = (id) => sw(q[id]?.on, () => Arrange.runQuick(id))
  const inTask = 'Open a task to use this'
  const member = Boolean(state.member)
  const who = String(state.config?.user || '')
  const sections = [
    {
      id: 'look', title: 'Look and language', svg: ICONS.sun,
      rows: [
        { id: 'theme', label: 'Theme', desc: 'Light, dark, or as the system is set', svg: ICONS.moon, words: 'dark light night mode appearance colours colors',
          control: { type: 'seg', value: themeChoice(), set: (v) => setTheme(v), options: [['system', 'System', ICONS.system], ['light', 'Light', ICONS.sun], ['dark', 'Dark', ICONS.moon]] } },
        { id: 'vizlook', label: 'Lock the visualizer look', desc: lookLocked() ? `The pictures stay ${getLook() === 'night' ? 'Night' : 'Paper'} in light and dark` : 'Off: Paper in light, Night in dark. On: the look of now stays', svg: ICONS.moon, words: 'visualizer look paper night lock theme dark light pictures fractals lens',
          control: sw(lookLocked(), (on) => setLookLock(on)) },
        ...(!isPhone() ? [{ id: 'taskpin', label: 'Keep the task on screen', desc: 'A small window with the task you had open, over the Visualizers and the figure and graph builders', svg: ICONS.task, words: 'task pin float floating window figure builder statement',
          control: sw(TaskPin.isOn(), (on) => TaskPin.setOn(on)) }] : []),
        { id: 'picpin', label: "Keep the task's picture in view", desc: 'When you scroll past a picture in the task, it stays beside your answer', svg: ICONS.task, words: 'picture image figure graph float floating scroll pin task statement',
          control: sw(PicPin.isOn(), (on) => PicPin.setOn(on)) },
        { id: 'lang', label: 'Language', desc: 'Menus, task statements and the grader’s feedback', svg: ICONS.lang, words: 'suomi finnish english kieli language translate',
          // ⌘K shows the two written by hand (and the one of now); its commands and the menu have them all
          control: page ? { type: 'menu', menu: 'lang-menu', value: langName(state.lang) } : { type: 'seg', value: state.lang, set: (v) => setLang(v), options: langs().filter((l) => !l.auto || l.id === state.lang).map((l) => [l.id, l.name]) } },
        { id: 'space', label: 'Space', desc: 'Mathematics, Physics, or Assembly for documents', svg: ICONS.space, words: 'mathematics physics assembly world subject switch',
          control: { type: 'seg', value: state.space, set: (v) => switchSpace(v), options: Object.keys(SPACES).map((k) => [k, SPACE_NAME[k]]) } },
        { id: 'size', label: 'Page size', desc: 'How large everything on the page is, in this browser', svg: ICONS.size, words: 'zoom size larger smaller bigger text font scale percent',
          control: { type: 'seg', value: String(DesqSize.get()), set: (v) => DesqSize.set(v), options: DesqSize.SIZES.map((n) => [String(n), `${n}${state.lang === 'fi' ? ' ' : ''}%`]) } },
        { id: 'motion', label: 'Calm motion', desc: 'Turn off the animations of panels, cards and headers', svg: ICONS.motion, words: 'animation animations motion reduce reduced still calm',
          control: sw(stillOn(), (on) => { setPref(MOTION_KEY, on ? 'still' : ''); applyMotion() }) },
      ],
    },
    { id: 'school', title: 'You and your school', svg: ICONS.user, rows: profileRows() },
    {
      id: 'layout', title: 'Layout', svg: ICONS.layout,
      rows: [
        { id: 'sidebar', label: 'Sidebar', desc: 'The views, the notebook and Connected on the left', svg: ICONS.sidebar, words: 'sidebar side panel left task list',
          control: sw(sidebarShown(), toggleSidebar) },
        { id: 'focus', label: 'Focus', desc: 'Hide both side panels while you write', svg: ICONS.focus, words: 'zen full width distraction', control: quick('focus') },
        { id: 'sheet', label: 'Formula sheet', desc: 'The formulas and tables beside the task (F)', svg: ICONS.sheet, words: 'maol taulukko constants tables', control: quick('sheet') },
        { id: 'arrange', label: 'Arrange the layout', desc: 'Panel sizes, docks, icons only, quick actions', svg: ICONS.arrange, words: 'panels resize widths docks widgets pin quick actions top bar',
          control: { type: 'go', label: 'Arrange', run: () => Arrange.toggle() }, off: Arrange.isArranging() ? '' : matchMedia('(min-width: 1281px)').matches ? '' : 'Needs a window wider than 1280 px' },
        { id: 'perlobby', label: 'Layout per lobby', desc: 'Each lobby keeps its own arrangement. Off: one layout for each of Mathematics, Physics and Assembly', svg: ICONS.layout, words: 'arrange layout lobby own per world space wrench',
          control: sw(Arrange.perLobby(), (on) => { setPref(Arrange.PER_LOBBY_KEY, on ? '1' : ''); Arrange.rescope() }) },
      ],
    },
    {
      id: 'writing', title: 'Writing', svg: ICONS.pen,
      rows: [
        { id: 'space2', label: 'Two spaces open a formula', desc: 'And two spaces in a formula close it. Ctrl+E works either way', svg: ICONS.twoSpaces, words: 'double space typing shortcut ctrl e', control: quick('space') },
        { id: 'templates', label: 'Formula templates', desc: 'Roots, fractions, matrices and cases above the editor', svg: ICONS.templates, words: 'toolbar buttons matrix sqrt frac symbols',
          control: sw(mathBarOn(), (on) => setFormulaPart(MATH_BAR_KEY, on)) },
        { id: 'figrad', label: 'Radians in physics figures', desc: 'The figure builder writes angles as π/6 in physics too. In maths it has its own switch', svg: ICONS.figure || ICONS.pen, words: 'radians degrees angle figure builder drawing unit',
          control: sw(pref(FigureUi.PREF.physicsRad) === '1', (on) => setPref(FigureUi.PREF.physicsRad, on ? '1' : '')) },
        { id: 'figkeys', label: 'Keys for every figure tool', desc: 'Shift and a letter also for the rare parts: Shift+D is a diode', svg: ICONS.figure || ICONS.pen, words: 'figure builder shortcuts keyboard diode resistor lamp circuit',
          control: sw(pref(FigureUi.PREF.keys) === '1', (on) => setPref(FigureUi.PREF.keys, on ? '1' : '')) },
        { id: 'latexsrc', label: 'LaTeX source of formulas', desc: 'The code field under an open formula', svg: ICONS.code, words: 'latex source code field raw',
          control: sw(latexSourceOn(), (on) => setFormulaPart(LATEX_SOURCE_KEY, on)) },
        { id: 'tex', label: 'TeX beside the answer', desc: 'The answer and its LaTeX side by side: write in either', svg: ICONS.code, words: 'latex side by side split mirror', control: quick('tex'), off: q.tex?.avail ? '' : inTask },
        { id: 'scroll', label: 'Free scrolling', desc: 'Scroll a task past its end, so the line you write sits mid-screen', svg: ICONS.scroll, words: 'scroll overscroll typewriter end',
          control: sw(freeScrollOn(), (on) => setFreeScroll(on)) },
        { id: 'calcmaths', label: 'Accept CAS in maths tasks', desc: 'Also where a task is solved without it. The grader will know: what only CAS or a graph shows gets no points. Part A of an exam and tasks done by hand stay closed', svg: ICONS.code, words: 'calculator cas laskin spreadsheet graph builder maths algebra exam part a b allow enable',
          control: sw(casAccepted(), acceptCas) },
        ...[['lines', 'Calculator opens', 'In the answer or over the whole window. A button in it changes the size'], ['sheet', 'Spreadsheet opens', 'As last time: full screen if you left it so']].map(([tab, label, desc]) => ({
          id: `size-${tab}`, label, desc, svg: ICONS.code, words: 'calculator spreadsheet cas excel full screen size window large small laskin taulukko koko näyttö',
          control: { type: 'seg', value: CalcFull.choice(tab), set: (v) => CalcFull.choose(tab, v), options: [['small', 'In the answer'], ['full', 'Full screen'], ['last', 'As last time']] } })),
        { id: 'calcfloat', label: 'Floating calculator in physics', desc: 'The small window that stays over every page. In maths it gives decimals only', svg: ICONS.code, words: 'calculator cas floating overlay window quick decimal laskin kelluva ikkuna desimaali',
          control: { type: 'seg', value: pref(FLOAT_KEY) || 'both', set: (v) => (setPref(FLOAT_KEY, v === 'both' ? '' : v), followFloat()), options: [['both', 'Both'], ['cas', 'CAS'], ['dec', 'Decimals']] } },
        { id: 'calckeys', label: 'Keys under the calculator', desc: 'Fractions, roots and signs to press. The button Keys in the calculator does the same', svg: ICONS.code, words: 'calculator cas buttons fold hide show laskin näppäimet piilota',
          control: sw(CalcUi.keysOn(), CalcUi.showKeys) },
        { id: 'calclook', label: 'Functions in the calculator', desc: "Behind x'(t): its numbers, the letters you wrote it with, such as v₂ − gt, or nothing. The grader gets the numbers either way", svg: ICONS.code, words: 'calculator cas result hide show letters symbols numbers derivative laskin tulos piilota näytä kirjaimet luvut',
          control: { type: 'seg', value: String(CalcUi.lookNow()), set: (v) => chooseLook(Number(v)), options: [['0', 'Numbers'], ['1', 'Symbols'], ['2', 'No result']] } },
        { id: 'mathnames', label: 'Names of columns as maths', desc: 't^2 (s^2) in a spreadsheet stands as on the graph: t² (s²)', svg: ICONS.code, words: 'spreadsheet column name latex axis up across power taulukko sarake nimi akseli',
          control: sw(!plainNames(), (on) => (setPref(NAMES_KEY, on ? '' : '0'), applyNames())) },
        { id: 'liveresults', label: 'Results while you write', desc: 'Where the calculator is on: = or ≈ at the end of a formula works it out, and the formula goes on with it', svg: ICONS.code, words: 'calculator cas laskin live result tab equals solve formula',
          control: sw(liveOn(), (on) => (setPref(LIVE_KEY, on ? '' : '0'), showAnswerKeys())) },
        { id: 'liveoffers', label: 'My own numbers in my own formula', desc: 'v = s/t = offers s and t with the values you have written, units and all. It takes nothing from the task and says nothing about whether the formula is right', svg: ICONS.code, words: 'calculator suggestion autocomplete tab substitute values units formula laskin ehdotus sijoita',
          control: sw(offersOn(), (on) => setPref(OFFER_KEY, on ? '' : '0')) },
        { id: 'unitcase', label: 'Capital letters matter in units', desc: 'In the calculator of physics m is a meter and M is mega. Turned off, it works out which one you mean', svg: ICONS.code, words: 'calculator physics units shift capital small letter laskin yksikkö yksiköt iso kirjain',
          control: sw(caseMatters(), (on) => setPref(CASE_KEY, on ? '' : '0')) },
      ],
    },
    {
      id: 'tasks', title: 'Tasks and goals', svg: ICONS.target,
      rows: [
        ...(state.config?.tutor && member
          ? [{ id: 'tutor', label: 'Desq AI', desc: 'The tutor in the corner. It helps you find the answer and never gives it', svg: ICONS.spark || ICONS.steps, words: 'ai chat chatbot tutor bubble claude help assistant',
              control: sw(tutorOn(), (on) => { setPref(TUTOR_KEY, on ? '' : 'off'); tutorSync() }) },
            ...(tutorOn()
              ? [{ id: 'ownai', sub: true, label: 'Your own AI', desc: ownAi.get() ? 'Its name, and what it knows about you' : 'Ada or Alan. It asks what you study and explains at your level', svg: ICONS.user, words: 'ada alan character name level own ai oma tekoäly',
                  control: { type: 'go', label: 'Open', run: () => (tutorSync(), ownAi.get() || bothAi() ? tutor?.about() : tutor?.choose()) } }]
              : []),
            ...(tutorOn() && state.config.both && !state.sample
              ? [{ id: 'tutorboth', label: 'Ada and Alan together', desc: 'Both on the page, each with a chat of its own. Only your account has this', svg: ICONS.user, words: 'ada alan both two ai pair molemmat',
                  control: sw(bothAi(), (on) => { setPref(BOTH_KEY, on ? '' : 'off'); tutorSync() }) }]
              : []),
            ...(tutorOn() && !touchOnly()
              ? [{ id: 'tutorbar', label: 'LaTeX shortcuts in Desq AI', desc: 'Symbols and templates while you write to it. Two spaces open a formula either way', svg: ICONS.formula || ICONS.steps, words: 'ai latex formula symbols templates toolbar bar',
                  control: sw(pref(TUTOR_BAR_KEY) === '1', (on) => { setPref(TUTOR_BAR_KEY, on ? '1' : ''); tutorSync() }) }]
              : [])]
          : []),
        { id: 'guide', label: 'Marking guidelines', desc: 'Show them open under the task', svg: ICONS.steps, words: 'rubric points answer key', control: quick('guide'), off: q.guide?.avail ? '' : inTask },
        ...(member
          ? [{ id: 'goal', label: 'Weekly goal', desc: 'Graded tasks a week, shown on Today', svg: ICONS.target, words: 'goal week target plan',
              control: { type: 'step', value: weeklyGoal(), min: 1, max: 200, unit: 'a week', set: (n) => { setPref(GOAL_KEY, String(n)); if (state.view === 'empty') renderHome() } } }]
          : []),
        ...(page
          ? []
          : [
              { id: 'review', label: 'Review', desc: 'Tasks to practise again', svg: ICONS.review, control: { type: 'go', run: () => openReview() } },
              { id: 'progress', label: 'Progress', desc: 'Levels, lobbies and the most frequent issues', svg: ICONS.progress, control: { type: 'go', run: () => openProgress() } },
            ]),
      ],
    },
    ...(member
      ? [
          {
            id: 'reminders', title: 'Reminders', svg: ICONS.bell,
            rows: (() => {
              const p = nudgePrefs()
              return [
                { id: 'nudges', label: 'Quiet notes', desc: p.on ? 'A quiet note on Today when something is worth a look. Never a pop-up, never a sound' : 'Off. Turn on for a quiet note on Today when something is worth a look', svg: ICONS.bell, words: 'reminders notes notifications nudges review remind',
                  control: sw(p.on, (on) => setNudgePrefs({ on })) },
                ...(p.on
                  ? [
                      { id: 'nudge-where', sub: true, label: 'Where', desc: 'A line on Today, or also a notification from the browser', svg: ICONS.bell, words: 'notification browser device system',
                        control: { type: 'seg', value: p.device ? 'device' : 'desq', set: (v) => setNudgeDevice(v === 'device'), options: [['desq', 'In Desq'], ['device', 'Also this device']] } },
                      { id: 'nudge-when', sub: true, label: 'When', desc: 'The note waits for this part of the day', svg: ICONS.bell, words: 'morning afternoon evening time',
                        control: { type: 'seg', value: p.when, set: (v) => setNudgePrefs({ when: v }), options: [['any', 'Any time'], ['morning', 'Morning'], ['afternoon', 'Afternoon'], ['evening', 'Evening']] } },
                      { id: 'nudge-often', sub: true, label: 'How often', desc: '"Not today" always quiets it until tomorrow', svg: ICONS.bell, words: 'daily weekly often',
                        control: { type: 'seg', value: p.often, set: (v) => setNudgePrefs({ often: v }), options: [['daily', 'Daily'], ['weekly', 'Weekly']] } },
                    ]
                  : []),
              ]
            })(),
          },
        ]
      : []),
    ...(page
      ? [
          {
            id: 'data', title: 'Data and resets', svg: ICONS.download,
            rows: [
              { id: 'trash', label: 'Trash', desc: 'Deleted tasks and sets, to restore', svg: ICONS.trash, control: { type: 'go', label: 'Open', run: () => openTrash() }, words: 'deleted restore bin' },
              ...(member && drive.sync?.folderId && !drive.sync.disconnected ? [{ id: 'sync', label: 'Sync with Google Drive now', desc: 'Desq syncs by itself; this runs a pass at once', svg: ICONS.sync, control: { type: 'go', label: 'Sync', run: () => runPass({ interactive: true }) }, words: 'drive google sync' }] : []),
              { id: 'layout0', label: 'Reset the layout', desc: 'Panel sizes and places back to the default; pins stay', svg: ICONS.layout, control: { type: 'go', label: 'Reset', run: () => Arrange.resetLayout() }, words: 'arrange layout default panels widths' },
              { id: 'prefs0', label: 'Reset settings in this browser', desc: 'Theme, language, writing and layout choices back to the defaults', svg: ICONS.retry, words: 'defaults reset clear preferences',
                control: { type: 'go', label: 'Reset', run: () => resetPrefs() } },
            ],
          },
        ]
      : [
          {
            id: 'more', title: 'Account and app', svg: ICONS.user,
            rows: [
              { id: 'page', label: 'Settings', desc: 'Account, data and resets, and about Desq', svg: ICONS.sliders, control: { type: 'go', run: () => openSettings() }, words: 'account sign out preferences about privacy github licences' },
              { id: 'keys', label: 'Keyboard shortcuts', desc: 'Every key, on one sheet', svg: ICONS.keyboard, control: { type: 'go', keys: '?', run: () => palette.openSheet() } },
            ],
          },
        ]),
  ]
  // what needs a wide window is not offered on a phone
  if (!DesqSize.offered()) sections[0].rows = sections[0].rows.filter((r) => r.id !== 'size')
  if (isPhone()) for (const sec of sections) sec.rows = sec.rows.filter((r) => !['sidebar', 'focus', 'arrange', 'perlobby', 'tex'].includes(r.id))
  return sections
}
// every look-and-feel choice of this browser back to the default (not the notebook, not the sign-in)
const PREF_KEYS = ['desq-theme', 'desq-size', 'desq-viz-look', 'desq-viz-look-lock', 'desq-viz-gpu', 'desq-viz-advanced', 'desq-lang', 'desq-motion', 'desq-double-space', ...Object.values(FigureUi.PREF), 'desq-free-scroll', 'desq-templates', 'desq-latex-source', 'desq-source-side', 'desq-sidebar', 'desq-goal', 'desq-formula-open', 'desq-nudges', 'desq-nudges-quiet', 'desq-tutor', 'desq-tutor-course', 'desq-tutor-at', 'desq-tutor-big', 'desq-tutor-at-2', 'desq-tutor-big-2', 'desq-tutor-both', 'desq-tutor-bar']
function resetPrefs() {
  if (!confirm('Reset the settings of this browser? Theme, language, writing and layout choices go back to the defaults. Your tasks stay as they are.')) return
  for (const k of PREF_KEYS) setPref(k, '')
  Arrange.resetLayout()
  location.reload()
}
// a value in this browser's storage ('' takes it away)
function setPref(key, v) {
  try {
    if (v) localStorage.setItem(key, v)
    else localStorage.removeItem(key)
  } catch {}
}

function shortcutList() {
  const m = modKey()
  return [
    [`${m}+K`, 'Command palette: open a task or set, or run a command'],
    ['?', 'This list'],
    ['/', 'Search in statements, answers and guidelines'],
    ['F', 'Open or close the formula sheet'],
    [`${m}+P`, 'Print the task or set, or save it as PDF'],
    ['Space Space', 'While writing: open a formula. In the formula: close it and carry on writing'],
    ['Ctrl+E', 'New formula in the editor, or close the open one'],
    ['_ _', 'In a formula: a brace under what you just wrote, or under what is selected. Then write its label, and Tab leaves it'],
    [`${m}+F`, 'On a task: draw a figure where the cursor is'],
    [`${m}+G`, 'On a task: draw a graph where the cursor is'],
    [`${m}+Enter`, 'In the editor: open the calculator, with the formula you are writing'],
    [`${m}+Shift+Enter`, 'Open or close the floating calculator, on any page'],
    ['Tab', 'In the editor: center the line for a key result, or put it back to the left'],
    ['↓ / ↑', 'In a task in parts: from the last line of an answer on to the next part, from the first line back'],
    ['Alt+↑ / Alt+↓', 'In the editor, at a graph, a figure or a calculator: move it up or down, or beside the next one'],
    [`${m}+S`, 'Save now (Desq also saves by itself)'],
    ['J / Ctrl+→', 'Next task in the set'],
    ['K / Ctrl+←', 'Previous task in the set'],
    ['Alt+↑ / Alt+↓', 'Move a task up or down in its set'],
    [`${m}+click / Shift+click`, 'Select several tasks in the sidebar'],
    [`${m}+Z / Ctrl+Z`, 'Undo in the answer, statement or open formula; elsewhere, the last action, right after it'],
    [`${m}+Shift+Z / Ctrl+Y`, 'Redo in the answer, statement or open formula'],
    [`${m}+A`, 'In a formula: select the formula. Again: the whole answer'],
    [`${m}+C`, 'Copy: a formula as LaTeX, text with its formulas as $LaTeX$'],
    ['Esc', 'Close the palette or a dialog'],
  ]
}

// the palette's Map: every area of the space and its lobbies, the one you are in marked
function paletteMap() {
  if (!catalog) {
    loadCatalog().then(() => palette.isOpen() && palette.refreshMap()).catch(() => {})
    return '<p class="muted pm-wait">Loading the map…</p>'
  }
  const areas = spaceAreas()
  const n = areas.reduce((a, x) => a + x.lobbies.length, 0)
  if (!n) return `<p class="muted pm-wait">There are no ${SPACE_NAME[state.space].toLowerCase()} lobbies yet.</p>`
  const set = state.setView ? state.sets.find((s) => s.id === state.setView) : setOfCurrent()
  const here = state.lobbyView || set?.lobby || null
  return `<div class="pm-head"><span class="eyebrow">${esc(SPACE_NAME[state.space])} · ${plural(areas.length, 'area', 'areas')} · ${plural(n, 'lobby', 'lobbies')}</span><p class="legend map-legend" aria-hidden="true"><span><i></i>not started</span><span><i class="c2"></i>under way</span><span><i class="c3"></i>done</span></p></div>${mapHtml({ here })}`
}
const palette = createPalette({ commands: paletteCommands, shortcuts: shortcutList, map: paletteMap, pickLobby: (id) => openLobby(id), settings: paletteSettings, catalog: () => GraphUi.catalog() || FigureUi.catalog() })
// the search button of a builder
window.addEventListener('dq-catalog', () => palette.open())

function bindPalette() {
  $('#palette-kbd').textContent = `${modKey()} K`
  $('#palette-btn').title = `Search tasks, lobbies and commands (${modKey()}+K)`
  $('[data-rb="figure"]').title = `Draw a figure where the cursor is: forces, a circuit, rays (${modKey()}+F)`
  $('[data-rb="space"]').onpointerenter = () => Space.load().catch(() => {})
  $('[data-rb="graph"]').title = `Draw a graph where the cursor is: functions, points, axes with units (${modKey()}+G)`
  $('#palette-btn').onclick = () => palette.open()
  // capture: works inside the editors too
  document.addEventListener(
    'keydown',
    (e) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        e.stopPropagation()
        palette.open()
      } else if ((drawing() || CalcUi.isFull()) && !palette.isOpen()) {
        // the figure and the graph builder have their own single keys (F fits a line) and Ctrl+P has nothing to print there
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'p') e.preventDefault()
      } else if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'p' && (state.current || state.setView) && !palette.isOpen()) {
        // Ctrl+P: the print dialog of Desq (task or set, answers or exam paper) instead of printing the page
        e.preventDefault()
        e.stopPropagation()
        openPrint({ setId: state.setView || null })
      } else if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey && !typing(document.activeElement) && !palette.isOpen()) {
        e.preventDefault()
        palette.openSheet()
      } else if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !typing(document.activeElement) && !palette.isOpen()) {
        e.preventDefault()
        openSearch(state.query)
      } else if ((e.key === 'f' || e.key === 'F') && !e.ctrlKey && !e.metaKey && !e.altKey && !typing(document.activeElement) && !palette.isOpen()) {
        e.preventDefault()
        toggleFormulas()
      }
    },
    true,
  )
}

function bindShell() {
  // the logo goes home; a modified click opens a new tab as usual
  $('#home-link').addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return
    e.preventDefault()
    setSpaceMenu(false)
    goHome()
  })
  // the space switch: in the logo's menu, and in the sidebar on phones
  document.querySelectorAll('.spaces').forEach((g) => g.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-space]')
    if (b) switchSpace(b.dataset.space)
  }))
  setupSpaceMenu()
  // pages that open out of what was pressed (public/morph.js); no select-all outside writing
  Morph.init({ where: () => ({ view: state.view === 'empty' ? 'home' : state.view, lobby: state.lobbyView, topic: state.lobbyTopic, set: state.setView }) })
  Morph.keepStill()
  TaskCopy.init()
  // the sidebar's views (links with a hash follow by themselves; the home link is a button)
  $('#side-nav').addEventListener('click', (e) => {
    const a = e.target.closest('[data-nav]')
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return
    if (a.dataset.nav === 'home') {
      e.preventDefault()
      goHome()
    } else if (isPhone() && routeOfLink(a) === here()) setSidebar(false)
  })
  $('#sidebar').addEventListener('click', (e) => {
    // a link in the sidebar to where you are already: the overlay still closes
    const a = e.target.closest('a[href]')
    if (a && isPhone() && routeOfLink(a) != null && routeOfLink(a) === here()) setSidebar(false)
  })
  $('#side-scrim').onclick = () => setSidebar(false)
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return
    if (Account.isOpen()) return
    if (isPhone() && !document.body.classList.contains('sidebar-collapsed')) {
      setSidebar(false)
      $('#sidebar-toggle').focus()
    }
  })
  // a task on a phone: its own bar leads back to where the task belongs (its set, Review, or the home of the space)
  $('#task-back').onclick = () => {
    const t = state.current
    if (t && state.review && (reviewBlind(t) || state.review.revealed === t.id)) return openReview()
    const set = t && setOf(rowOf(t.id) || t)
    set ? openSetView(set.id) : closeTask()
  }
  placeSaveState()
  // Lobbies on a phone: the areas as a row of names, each leading to its place on the page
  $('#lobby-grid').addEventListener('click', (e) => {
    const b = e.target.closest('[data-area-jump]')
    if (!b) return
    $(`#lobby-grid .asec.a-${CSS.escape(b.dataset.areaJump)}`)?.scrollIntoView({ block: 'start', behavior: motionOk() ? 'smooth' : 'auto' })
  })
  // the phone tab bar
  $('#tasks-btn').addEventListener('click', () => setSidebar(true))
  $('#tabbar').addEventListener('click', (e) => {
    const a = e.target.closest('[data-tb]')
    if (!a) return
    if (a.dataset.tb === 'tasks') return setSidebar(document.body.classList.contains('sidebar-collapsed'))
    const drawer = !document.body.classList.contains('sidebar-collapsed')
    // the tab you are on, tapped again: back to its top, as in an app (and the drawer closes)
    if (a.classList.contains('on') && !state.current && !state.setView && !(a.dataset.tb === 'lobbies' && state.lobbyView) && !(a.dataset.tb === 'profile' && state.view !== 'profile')) {
      e.preventDefault()
      if (drawer) return setSidebar(false)
      scroller().scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
      return
    }
    if (drawer) setSidebar(false)
    if (a.dataset.tb === 'home') {
      e.preventDefault()
      // Today opens where it was left (the logo still goes to its top)
      closeTask()
    }
  })
  // the drawer follows the finger, and the bottom bars step aside while the keyboard is up (touchnav.js)
  TouchNav.init({ phone: isPhone, setSidebar })
  window.matchMedia(PHONE_Q).addEventListener?.('change', (e) => {
    // across the breakpoint: the overlay starts closed, the desktop column comes back as it was
    let open = true
    try {
      open = localStorage.getItem('desq-sidebar') !== '0'
    } catch {}
    document.body.classList.toggle('sidebar-collapsed', e.matches || !open)
    syncSidebarToggle()
    placeSaveState()
    tintBrowserBar()
  })
  // sign in: the header, the sidebar note, the grade's note, Settings
  for (const id of ['#signin-top', '#signin-open', '#signin-settings']) $(id).onclick = () => openSignIn()
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-signin]')) openSignIn()
  })
  bindAccount()
  for (const id of ['#sample-leave', '#sample-back']) $(id).onclick = leaveSample
  // the task: phone tabs, the ribbon
  $('#phone-tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-ptab]')
    if (b) setPhoneTab(b.dataset.ptab)
  })
  $('#phone-tabs').addEventListener('keydown', (e) => {
    const order = ['answer', 'steps', 'grade']
    const i = order.indexOf(document.body.dataset.ptab)
    const j = e.key === 'ArrowRight' ? (i + 1) % 3 : e.key === 'ArrowLeft' ? (i + 2) % 3 : -1
    if (j < 0) return
    e.preventDefault()
    setPhoneTab(order[j])
    $(`#phone-tabs [data-ptab="${order[j]}"]`).focus()
  })
  $('#ribbon').addEventListener('mousedown', (e) => {
    // the editor keeps its caret while a ribbon button is pressed
    if (e.target.closest('[data-rb]')) e.preventDefault()
  })
  $('#ribbon').addEventListener('click', (e) => {
    const b = e.target.closest('[data-rb]')
    if (b) ribbonAction(b.dataset.rb)
  })
  Ribbon.bindHeading({
    doc: () => state.current?.id || null,
    now: AssemblyUi.headingSize,
    set: AssemblyUi.setHeading,
    ready: () => {
      const field = document.activeElement?.closest?.('.math-editor, .math-editor-equation-field')
      if (field) document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true }))
    },
  })
  // on a phone the same formula button stands beside Check and Grade, under the thumb
  $('#act-formula').addEventListener('mousedown', (e) => e.preventDefault())
  $('#act-formula').onclick = () => ribbonAction('formula')
  travel(document)
  // the Grade tab's bar follows what the tab shows
  new MutationObserver(renderGradeBar).observe($('#tab-grade'), { childList: true })
  // full points: another way, or a fresh copy where there is none; otherwise on from one's own answer
  $('#gb-try').onclick = () => {
    if (!state.current) return
    if ($('#tab-grade .gv')?.classList.contains('changed')) return runGrade()
    if ($('#tab-grade .gv')?.dataset.kind !== 'full') return gradeAct('try')
    if (gradeUi.canWay) gradeAct('way')
    else tryAgain(state.current.id)
  }
  for (const sel of ['#tab-grade', '#ways']) $(sel).addEventListener('click', (e) => {
    const way = e.target.closest('button[data-way]') // both ways at a task (public/another.js)
    if (way) return openWay(way.dataset.way)
    if (e.target.closest('[data-walk-on]')) return void afterStone()
    const b = e.target.closest('[data-gv]')
    if (b) gradeAct(b.dataset.gv, b)
  })
  $('#gb-next').onclick = (e) => (e.currentTarget.dataset.next ? moveOn() : runGrade())
  $('#score-line').addEventListener('click', (e) => e.target.closest('#move-on') && moveOn())
  $('#copy-link').onclick = copyTaskLink
  $('#save-image').onclick = saveAsImage
  $('#rb-print').onclick = () => openPrint()
  $('#rb-typeset').onclick = () => TypesetUi.openTypeset()
  TypesetUi.init({
    store: () => store,
    task: () => state.current,
    flushSave,
    lang: () => contentLang(state.lang),
    toast,
    confirm: (title, text, yes) => askConfirm({ title, text, no: 'Cancel', yes }),
    quota: typesetQuota,
    onTypeset: (id, typeset) => {
      if (state.current?.id === id) state.current.typeset = typeset
    },
  })
  AssemblyUi.init({
    store: () => store,
    tasks: () => state.tasks,
    current: () => (docOpen() ? state.current : null),
    answerHtml: () => state.answerHtml,
    editor: () => $('#answer-host').querySelector('.rich-text-editor'),
    history: (el) => EditHistory.historyFor(el),
    openTask,
    loadTasks,
    flushSave,
    scheduleSave,
    driveChanged: () => driveChanged(),
    toast,
    renderHead: () => renderTaskHead(),
    lang: () => contentLang(state.lang),
    formulaSrc: (tex) => `${BASE}/math.svg?latex=${encodeURIComponent(tex)}`,
    openTypeset: () => TypesetUi.openTypeset(),
    safeHtml: (html) => safeHtml(html),
    fmtDate,
    isPhone: () => tabsLayout(),
    showAnswer: () => tabsLayout() && setPhoneTab('answer'),
    lockMain: (on) => ($('#main').inert = on),
    examSet: (id) => state.sets.find((x) => x.id === id && x.mode === 'exam') || null,
    openSet: (id) => openSetView(id),
    makeExam: (doc, tasks) => examFromPaper(doc, tasks),
    importOverleaf: () => OverleafUi.open(),
    pasteSlides: () => SlidesUi.openPaste(),
  })
  SlidesUi.init({
    store: () => store,
    title: () => $('#title').value.trim(),
    setTitle: (title) => {
      if ($('#title').value.trim() === title) return
      $('#title').value = title
      scheduleSave()
      renderCrumb()
    },
    change: (deck) => {
      if (!state.current?.deck) return
      state.current.deck = deck
      const row = rowOf(state.current.id)
      if (row) Object.assign(row, { slides: SlidesUi.slides(), slidesLook: deck.look })
      scheduleSave()
    },
    newDoc: (opts) => AssemblyUi.newDoc('blank', null, opts),
    toast,
    phone: () => tabsLayout(),
    blocked: () => palette.isOpen() || Account.isOpen(),
  })
  OverleafUi.init({
    store: () => store,
    newDoc: (opts) => AssemblyUi.newDoc('blank', null, opts),
    typeset: () => TypesetUi.openTypeset({ run: true }),
    canTypeset: () => state.config?.canTypeset !== false,
    quota: () => typesetQuota(),
    formulaSrc: (tex) => `${BASE}/math.svg?latex=${encodeURIComponent(tex)}`,
  })
  $('#rb-dup').onclick = () => duplicateTask()
  badgeSize?.observe($('#answer-host'))
  // a locked line does not open, whatever asks (a click, the keyboard, find-in-page)
  $('#guidelines-block > summary').addEventListener('click', (e) => {
    if ($('#guidelines-block').classList.contains('locked')) e.preventDefault()
  })
  $('#guidelines-block').addEventListener('toggle', (e) => {
    if (e.target.open && e.target.classList.contains('locked')) e.target.open = false
    else if (e.target.open) {
      markGuidelinesSeen()
      const want = guideWanted()
      if (want && guidesSaid.get(want.key)?.error) guidesSaid.delete(want.key) // opened again: tried again
    }
    drawGuidelines()
    Arrange.refresh()
  })
  // the head follows its fields
  for (const id of ['max-points', 'source', 'subject']) $('#' + id).addEventListener('input', () => renderTaskHead())
  $('#title').addEventListener('input', () => renderCrumb())
  // the home: Start's buttons and ready tasks, Today's plan and map
  $('#home-body').addEventListener('click', (e) => {
    const me = e.target.closest('[data-me]')
    if (me) return toggleMe(me.dataset.me === 'open')
    const nb = e.target.closest('[data-nudge]')
    if (nb) return onNudge(nb.dataset.nudge)
    // the Visualizers window: a tile opens its visualizer
    const vz = e.target.closest('[data-viz-open]')
    if (vz) return openVisualizers(vz.dataset.vizOpen, vz.dataset.vizSrc || null)
    const bw = e.target.closest('[data-build]')
    if (bw) return explore(bw.dataset.build === 'graph' ? GraphUi : FigureUi, Patterns.patternOf(bw.dataset.pattern)?.fig || null, bw)
    if (e.target.id === 'me-sheet') return toggleMe(false)
    const el = e.target.closest('[data-home-act],[data-ready],[data-open-task],[data-review],[data-try],[data-open-set],[data-open-lobby],[data-add-set]')
    if (!el || e.metaKey || e.ctrlKey || e.shiftKey) return
    e.preventDefault()
    const d = el.dataset
    if (d.homeAct === 'blank') return newTask()
    if (d.homeAct === 'road') return goOnward()
    if (d.homeAct === 'sample') {
      const r = startUi.ready[0]
      return r ? openPackTask(r.lobby.id, r.t.packRef) : newTask()
    }
    if (d.ready != null) {
      const r = startUi.ready[Number(d.ready)]
      if (!r) return
      el.setAttribute('aria-busy', 'true')
      return openPackTask(r.lobby.id, r.t.packRef).finally(() => el.removeAttribute('aria-busy'))
    }
    if (d.openTask) return enterTask(d.openTask)
    if (d.review) return startReview(d.review)
    if (d.try) return tryAgain(d.try)
    if (d.openSet) return enterSet(d.openSet)
    if (d.openLobby) {
      const [lid, tid] = d.openLobby.split('/')
      return enterTopic(lid, tid)
    }
    if (d.addSet) {
      const [lid, tid, level, setNo] = d.addSet.split('|')
      return addFromLobby(lid, { topic: tid, level, setNo: Number(setNo) || 1 })
    }
  })
  $('#home-body').addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && $('#me-sheet') && !$('#me-sheet').hidden) {
      e.stopPropagation()
      toggleMe(false)
    }
  })
  bindPages()
}

function bind() {
  bindShell()
  bindExam()
  bindPalette()
  bindTheme()
  applyMotion()
  bindFormulas()
  bindPrint()
  bindSaving()
  // touch screens have no Ctrl+E and no hover: the hints name the editor's formula button and taps instead
  bindDoubleSpace()
  bindFreeScroll()
  if (touchOnly()) $('.fs-help').textContent = 'Tap a formula to copy it, then paste it into an answer.'
  $('#prompt-hint').textContent = `Paste or write the task statement. ${formulaKeyHint()}`
  $('#sidebar-toggle').onclick = () => {
    toggleSidebar()
    // on a wide window the button goes as the sidebar comes: the focus goes on into it
    if (!isPhone()) $('#sidebar').querySelector('.nav a')?.focus({ preventScroll: true })
  }
  $('#new-task').onclick = () => newTask()
  $('#new-task-2').onclick = () => newTask()
  $('#sort-open').onclick = () => openSort()
  $('#sort-go').onclick = () => runSort()
  $('#sort-cancel').onclick = closeSort
  $('#sort-close').onclick = closeSort
  $('#sort-dialog').addEventListener('keydown', (e) => e.key === 'Escape' && closeSort())
  // a card or a map lobby opens its lobby; "Continue" opens its set
  $('#lobby-grid').onclick = (e) => {
    if (e.metaKey || e.ctrlKey) return
    const next = e.target.closest('[data-set]')
    if (next) {
      e.preventDefault()
      return enterSet(next.dataset.set)
    }
    // a lobby card is a still panel: only the links inside it open things
    const tp = e.target.closest('[data-lobby-topic]')
    if (tp) {
      e.preventDefault()
      const [lid, tid] = tp.dataset.lobbyTopic.split('/')
      return enterTopic(lid, tid)
    }
    const a = e.target.closest('[data-lobby-open],[data-map-lobby]')
    if (!a) return
    e.preventDefault()
    openLobby(a.dataset.lobbyOpen || a.dataset.mapLobby)
  }
  for (const b of document.querySelectorAll('#lobbies-mode [data-mode]')) {
    b.onclick = () => {
      try {
        localStorage.setItem('desq-lobbies-view', b.dataset.mode)
      } catch {}
      renderLobbies()
    }
  }
  $('#lobby-view').onclick = (e) => {
    if (e.target.closest('[data-lintro]') && state.lobbyView) {
      loadLobby(state.lobbyView).then((l) => lobbyIntro(l, Lit.toneOf(l.id, { space: state.space, uni: l.kind === 'purple' })))
      return
    }
    if (e.target.closest('[data-teams]')) return void shareToTeams()
    const mark = e.target.closest('[data-mark]')?.dataset.mark
    if (mark) {
      state.lobbyMark = state.lobbyMark === mark ? '' : mark
      return void renderLobbyView().then(() => $(`#lobby-view [data-mark="${mark}"]`)?.focus({ preventScroll: true }))
    }
    const more = e.target.closest('[data-intro-more]')
    if (more) {
      const open = $('#lobby-intro').classList.toggle('open')
      more.setAttribute('aria-expanded', String(open))
      more.textContent = open ? 'Less about this lobby' : 'About this lobby'
      return
    }
    const el = e.target.closest('[data-home],[data-lopen],[data-ladd],[data-ladd-topic],[data-yo-exam]')
    if (!el) return
    e.preventDefault()
    if (el.dataset.yoExam) return yoExam(el.dataset.yoExam)
    if (el.dataset.home != null) return openLobbies()
    if (el.dataset.lopen) return openSetView(el.dataset.lopen)
    const opts = {}
    if (el.dataset.laddTopic) opts.topic = el.dataset.laddTopic
    if (el.dataset.laddLevel) Object.assign(opts, { level: el.dataset.laddLevel, setNo: Number(el.dataset.laddSetno) || 1 })
    addFromLobby(state.lobbyView, opts)
  }
  for (const id of ['#set-crumbs', '#set-nav-crumbs']) {
    $(id).onclick = (e) => {
      const a = e.target.closest('[data-lobby-link]')
      if (!a) return
      e.preventDefault()
      const [lid, tid] = a.dataset.lobbyLink.split('/')
      lid ? openLobby(lid, tid || null) : openLobbies()
    }
  }
  $('#new-set').onclick = newSet
  $('#task-list').onclick = (e) => {
    const empty = e.target.closest('[data-empty]')?.dataset.empty
    if (empty === 'courses') {
      state.course = ''
      return renderList()
    }
    if (empty === 'assigned') {
      state.assigned = state.training = false
      return renderList()
    }
    if (empty === 'clear') {
      state.query = ''
      $('#search').value = ''
      renderList()
      return $('#search').focus()
    }
    const tog = e.target.closest('[data-toggle]')
    if (tog) return toggleCollapse(tog.dataset.toggle)
    const tt = e.target.closest('[data-tree-toggle]')
    if (tt) return toggleTree(tt.dataset.treeToggle, tt.dataset.open === '1')
    const row = e.target.closest('li:is(.tree-head, .set-head)')
    if (row) return e.target.closest('.s-go') ? goRow(row) : pressRow(row)
    const li = e.target.closest('li[data-id]')
    if (!li) return
    if (e.ctrlKey || e.metaKey || e.shiftKey) return pickTask(li.dataset.id, e.shiftKey)
    if (state.selected.size) state.selected.clear()
    openTask(li.dataset.id)
  }
  $('#task-list').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return
    if (e.target.closest('button')) return // the caret and the symbol are buttons of their own
    const row = e.target.closest('li:is(.tree-head, .set-head)')
    const li = e.target.closest('li[data-id]')
    if (row) {
      e.preventDefault()
      pressRow(row)
    } else if (li) {
      e.preventDefault()
      if (e.key === ' ') pickTask(li.dataset.id, e.shiftKey)
      else openTask(li.dataset.id)
    }
  })
  $('#task-list').addEventListener('pointermove', () => $('#task-list .hov')?.classList.remove('hov'), { passive: true })
  $('#task-list').addEventListener('pointerleave', () => $('#task-list .hov')?.classList.remove('hov'))
  bindDrag()
  $('#select-bar').onclick = async (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act
    if (act === 'clear') {
      state.selected.clear()
      renderList()
    } else if (act === 'make-set') await makeSetFrom(orderedSelection())
    else if (act === 'ungroup') {
      const ids = movable(orderedSelection())
      state.selected.clear()
      if (!ids.length) return renderList()
      await changeMembership(`Took ${plural(ids.length, 'task', 'tasks')} out of their set.`, () => ungroup(ids))
    }
  }
  for (const id of ['set-title', 'set-course', 'set-description', 'set-time']) $('#' + id).addEventListener('input', scheduleSetSave)
  $('#set-assigned').addEventListener('change', (e) => assignSet(e.target.checked))
  for (const id of ['set-subject', 'set-mode', 'set-purple']) $('#' + id).addEventListener('change', saveSet)
  $('#delete-set').onclick = deleteSet
  $('#set-add-task').onclick = () => newTask({ setId: state.setView })
  $('#set-copy').onclick = copySet
  $('#confirm-no').onclick = () => confirmDone?.(false)
  $('#confirm-yes').onclick = () => confirmDone?.(true)
  $('#confirm-dialog').addEventListener('keydown', (e) => e.key === 'Escape' && confirmDone?.(false))
  $('#confirm-dialog').addEventListener('click', (e) => e.target === e.currentTarget && confirmDone?.(false))
  $('#set-rows').onclick = (e) => {
    const tr = e.target.closest('tr[data-id]')
    if (tr) openTask(tr.dataset.id)
  }
  $('#set-rows').addEventListener('keydown', (e) => {
    const tr = e.target.closest('tr[data-id]')
    if (tr && e.key === 'Enter') openTask(tr.dataset.id)
  })
  $('#set-nav-title').onclick = (e) => {
    e.preventDefault()
    const set = setOf(rowOf(state.current?.id) || state.current)
    if (academy.at(rowOf(state.current?.id))) return void openAcademy()
    if (set) openSetView(set.id)
  }
  $('#prev-task').onclick = () => stepTask(-1)
  $('#next-task').onclick = () => stepTask(1)
  $('#task-set').onchange = (e) => moveCurrentToSet(e.target.value)
  $('#task-details').addEventListener('toggle', renderTaskSetSelect)
  $('#add-part').onclick = addPart
  $('#edit-task').onclick = askEditMode
  // Done sits on the chips line, which stays clear of the editor's symbol toolbar
  $('#task-chips').addEventListener('click', (e) => e.target.closest('#edit-done') && setEditMode(false))
  $('#edit-no').onclick = () => closeEditDialog(false)
  $('#edit-yes').onclick = () => closeEditDialog(true)
  $('#edit-dialog').addEventListener('keydown', (e) => e.key === 'Escape' && closeEditDialog(false))
  $('#edit-dialog').addEventListener('click', (e) => e.target === e.currentTarget && closeEditDialog(false))
  $('#prompt-copy').onclick = copyStatement
  $('#parts').addEventListener('click', (e) => {
    const sec = e.target.closest('.part')
    const p = sec && state.parts?.find((x) => x.id === sec.dataset.part)
    if (!p) return
    if (e.target.closest('.part-remove')) removePart(p.id)
    else if (e.target.closest('.part-check')) checkTask(checkJob([p]))
  })
  $('#parts').addEventListener('keydown', stepPart)
  $('#parts').addEventListener('input', (e) => {
    if (!e.target.classList.contains('part-max')) return
    const p = state.parts?.find((x) => x.id === e.target.closest('.part')?.dataset.part)
    if (!p) return
    p.maxPoints = Math.max(0, Math.min(60, Math.round(Number(e.target.value)) || 0))
    $('#max-points').value = Sets.partsTotal(state.parts)
    scheduleSave()
  })
  document.addEventListener('keydown', (e) => {
    const editing = typing(document.activeElement)
    // Alt+↑/↓: move the focused (or open) task within its set
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && !editing) {
      const id = document.activeElement?.closest?.('[data-id]')?.dataset.id || state.current?.id
      if (!id || !setOf(rowOf(id))) return
      e.preventDefault()
      if (readyMade(setOf(rowOf(id)))) return toast(READY_STAYS)
      moveInSet(id, e.key === 'ArrowUp' ? -1 : 1).then(() => {
        const el = document.querySelector(`#task-list li[data-id="${id}"]`) || document.querySelector(`#set-rows tr[data-id="${id}"]`)
        if (document.activeElement === document.body || !document.activeElement) el?.focus()
      })
      return
    }
    // Ctrl+Z right after an action with an Undo button
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && toastUndo && !editing) {
      e.preventDefault()
      runToastUndo()
      return
    }
    // J/K or Ctrl+→/←: next and previous task of the set
    if (!state.current || editing || e.altKey || e.metaKey) return
    const next = (!e.ctrlKey && e.key === 'j') || (e.ctrlKey && e.key === 'ArrowRight')
    const prev = (!e.ctrlKey && e.key === 'k') || (e.ctrlKey && e.key === 'ArrowLeft')
    if (next || prev) {
      e.preventDefault()
      stepTask(next ? 1 : -1)
    }
  })
  // moving a task to Physics (or back) moves it to that space
  $('#subject').addEventListener('change', () => {
    const sp = spaceOf($('#subject').value)
    if (sp !== state.space) setSpace(sp)
  })
  $('#search').oninput = (e) => {
    state.query = e.target.value
    renderList()
    // content matches join the list as soon as the index is loaded
    if (state.query.trim() && !searchUi.docs) searchIndex().then(() => renderList(), () => {})
  }
  for (const mark of ['assigned', 'training']) {
    $(`#${mark}-filter`).onclick = () => {
      state[mark] = !state[mark]
      renderList()
    }
  }
  $('#search').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      openSearch(state.query)
    }
  })
  $('#search-all').onclick = (e) => {
    e.preventDefault()
    openSearch(state.query)
  }
  $('#content-search').addEventListener('input', () => scheduleSearch())
  $('#content-search').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      runSearch()
    }
  })
  for (const id of ['sf-course', 'sf-set', 'sf-status', 'sf-min', 'sf-max']) $('#' + id).addEventListener(id.startsWith('sf-m') ? 'input' : 'change', () => scheduleSearch(150))
  $('#sf-clear').onclick = () => {
    for (const id of ['sf-course', 'sf-set', 'sf-status', 'sf-min', 'sf-max']) $('#' + id).value = ''
    runSearch()
  }
  $('#search-results').addEventListener('click', (e) => {
    const a = e.target.closest('a[data-id]')
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return
    e.preventDefault()
    openFromSearch(a.dataset.id)
  })
  $('#editor-view').addEventListener('input', clearHighlights)
  $('#editor-view').addEventListener('input', (e) => e.target.closest?.('.editor-host.answer') && writtenIn())
  for (const id of ['title', 'subject', 'source', 'skills', 'max-points', 'guidelines', 'task-tools']) {
    $('#' + id).addEventListener('input', scheduleSave)
  }
  $('#task-assigned').addEventListener('change', (e) => {
    state.current.assigned = e.target.checked ? 'teacher' : null
    scheduleSave()
    renderTaskHead()
  })
  $('#task-training').addEventListener('change', (e) => {
    state.current.training = e.target.checked ? 'yo' : null
    scheduleSave()
    renderTaskHead()
  })
  $('#task-tools').addEventListener('change', () => {
    const v = $('#task-tools').value
    state.current.tools = v === toolsNow({ ...state.current, tools: null }) ? null : v // what it has by itself is not written down
    showAnswerKeys()
  })
  holdScroll($('#save-menu'))
  initLangMenu({ current: () => state.lang, pick: setLang })
  $('#check-btn').onclick = () => runCheck()
  $('#grade-btn').onclick = runGrade
  bindLean()
  document.querySelectorAll('.tabs button').forEach((b) => (b.onclick = () => setTab(b.dataset.tab)))
  // the tabs as a tab list: arrow keys move between them, Home and End go to the ends
  $('.tabs').addEventListener('keydown', (e) => {
    const tabs = [...document.querySelectorAll('.tabs button')].filter((b) => !b.classList.contains('hidden'))
    const i = tabs.indexOf(document.activeElement)
    if (i < 0) return
    const j = e.key === 'ArrowRight' ? (i + 1) % tabs.length : e.key === 'ArrowLeft' ? (i - 1 + tabs.length) % tabs.length : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : -1
    if (j < 0) return
    e.preventDefault()
    setTab(tabs[j].dataset.tab)
    tabs[j].focus()
  })
  $('#tab-history').onclick = (e) => {
    trailAct(e)
    const h = e.target.closest('.hist, .hc-col')
    if (!h) return
    renderGrade(state.current.gradings[Number(h.dataset.i)])
    setTab('grade')
  }
  // a column and its row in the list light up together
  const histLink = (on) => (e) => {
    if (e.pointerType === 'touch') return // a tap opens the grading
    const h = e.target.closest?.('.hist, .hc-col')
    if (!h) return
    for (const el of $('#tab-history').querySelectorAll(`.hist[data-i="${h.dataset.i}"], .hc-col[data-i="${h.dataset.i}"]`)) el.classList.toggle('linked', on)
  }
  $('#tab-history').addEventListener('pointerover', histLink(true))
  $('#tab-history').addEventListener('pointerout', histLink(false))
  $('#tab-history').addEventListener('focusin', histLink(true))
  $('#tab-history').addEventListener('focusout', histLink(false))
  $('#delete-task').onclick = async () => {
    if (!state.current) return
    await flushSave()
    const { id, title } = state.current
    const first = standsAt(state.current)
    await store.remove(id)
    // leave the list at once, before the reload answers
    state.tasks = state.tasks.filter((t) => t.id !== id)
    state.ways = (state.ways || []).filter((t) => t.id !== id)
    if (first !== id) await openTask(first) // another way goes, its first one is there
    else closeTask()
    loadTasks()
    driveChanged()
    toast(`Moved “${title || 'Untitled task'}” to the trash.`, async () => {
      if (await restoreFromTrash('task', id, { quiet: true })) await openTask(id)
    })
  }
  $('#duplicate-task').onclick = () => duplicateTask()
  // "More" on Progress stays open while you come and go
  for (const type of ['pointerdown', 'click', 'toggle']) $('#progress-body').addEventListener(type, drawLater, true)
  $('#progress-body').addEventListener('toggle', (e) => {
    if (e.target.classList?.contains('pg-more')) progressUi.more = e.target.open
  }, true)
  $('#progress-body').addEventListener('click', (e) => {
    const way = e.target.closest('button[data-way]')
    if (way) return openWay(way.dataset.way)
    const a = e.target.closest('a[data-task], a[data-set]')
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return
    e.preventDefault()
    if (a.dataset.task) openTaskAnywhere(a.dataset.task)
    else openSetAnywhere(a.dataset.set)
  })
  $('#way-view').onclick = (e) => {
    const b = e.target.closest('button[data-aw], button[data-way]')
    if (b) return b.dataset.way ? openWay(b.dataset.way) : wayAct(b.dataset.aw, b)
    if (e.target.closest('[data-aw="methods"]')) state.toMethods = true
  }
  $('#review-list').onclick = (e) => {
    const way = e.target.closest('[data-way]')
    if (way) return openWay(way.dataset.way)
    const b = e.target.closest('[data-review]')
    if (!b || e.metaKey || e.ctrlKey || e.shiftKey) return
    e.preventDefault()
    startReview(b.dataset.review)
  }
  $('#review-note').onclick = (e) => {
    const b = e.target.closest('button[data-review]')
    if (b) startReview(b.dataset.review)
  }
  $('#tab-history').addEventListener('click', (e) => {
    const a = e.target.closest('a[data-attempt]')
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return
    e.preventDefault()
    openTaskAnywhere(a.dataset.attempt)
  })
  $('#trash-body').onclick = (e) => {
    const b = e.target.closest('button[data-restore]')
    if (!b) return
    b.disabled = true
    restoreFromTrash(b.dataset.restore, b.dataset.id)
  }
  $('#tab-versions').addEventListener('click', (e) => {
    const b = e.target.closest('button.version')
    if (b) showVersion(b.dataset.key)
  })
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
      e.preventDefault()
      state.dirty = true
      flushSave()
    }
  })
}

// the words that follow the space and who is here: Assembly holds documents, the others tasks (a visitor's: pages)
function applySpaceLabels() {
  const m = state.member
  const a = inAssembly()
  $('#new-task-label').textContent = a ? 'New document' : m ? 'New task' : 'New page'
  $('#nav-home-label').textContent = a ? 'Shelf' : showToday() ? 'Today' : 'Start'
  $('#tb-home-label').textContent = a ? 'Shelf' : showToday() ? 'Today' : 'Start'
  $('#tb-tasks-label').textContent = a ? 'Documents' : m ? 'Tasks' : 'Pages'
  $('#list-title').textContent = a ? 'Documents' : m ? 'My notebook' : 'In this browser'
  $('#search').placeholder = a ? 'Filter documents' : m ? 'Filter' : 'Filter pages'
}
// the labels and buttons that differ between a visitor (pages in this browser) and a notebook on the server
function applyMember() {
  const m = state.member
  document.body.classList.remove('guest-boot', 'member', 'guest')
  document.body.classList.add(m ? 'member' : 'guest')
  applySpaceLabels()
  $('#terms-link').classList.toggle('hidden', !TERMS_URL)
  if (TERMS_URL) $('#terms-link').href = TERMS_URL
  const who = String(state.config?.user || '')
  const name = firstName()
  $('#account-btn').textContent = (name || who || 'D').trim().charAt(0).toUpperCase() || 'D'
  $('#account-btn').title = who ? `${who}: profile` : 'Profile'
  const face = $('#tb-face')
  face.dataset.icon ??= face.innerHTML
  if (m) face.textContent = $('#account-btn').textContent
  else face.innerHTML = face.dataset.icon
  if (m && !who) $('#account-sub').textContent = 'This computer: the notebook is in the data folder'
  try {
    if (m && state.config?.user) {
      localStorage.setItem('desq-was-signed-in', '1')
      if (byMicrosoft()) localStorage.setItem('desq-signed-in-by', 'microsoft')
      else localStorage.removeItem('desq-signed-in-by')
    }
  } catch {}
}

// ---------------------------------------------------------------- Arrange (arrange.js)
// The layout is applied before the notebook loads, from this browser; the account's copy follows.
function bindArrange() {
  const guide = () => $('#guidelines-block')
  PicPin.init({ page: $('#editor-view'), column: $('#results'), dock: $('#pic-dock') })
  Arrange.init({
    api,
    member: () => Boolean(state.member),
    // the lobby you are in (a lobby, one of its sets, or a task of one): with "Layout per lobby" it has its own layout
    lobby: () => {
      const v = state.view
      if (v === 'lobby') return state.lobbyView || null
      const set = v === 'set' ? state.sets.find((x) => x.id === state.setView) : v === 'task' && state.current ? setOf(rowOf(state.current.id) || state.current) : null
      return set?.lobby || null
    },
    toast: (m) => toast(m),
    showSide: () => !isPhone() && setSidebar(true),
    sideChanged: syncSidebarToggle,
    quick: {
      tex: { on: sourceSideOn, run: () => setSourceSide(!sourceSideOn()) },
      // shortcuts for the top bar's slot (Arrange): a place or an action, not a switch
      new: { run: () => $('#new-task')?.click() },
      review: { run: () => openReview() },
      progress: { run: () => openProgress() },
      viz: { run: () => openVisualizers() },
      sheet: { on: formulasOpen, run: () => toggleFormulas() },
      fi: { now: () => state.lang, set: setLang },
      space: {
        on: doubleSpaceOn,
        run: () => {
          const on = !doubleSpaceOn()
          try {
            localStorage.setItem(DOUBLE_SPACE_KEY, on ? '1' : '0')
          } catch {}
          showDoubleSpace()
          toast(on ? 'Two spaces open and close a formula.' : `Two spaces type two spaces. ${modKey()}+E still opens a formula.`)
        },
      },
      guide: {
        on: () => Boolean(guide()?.open),
        avail: () => state.view === 'task' && Boolean(state.current) && !guide().classList.contains('hidden') && !guide().classList.contains('locked'),
        run: () => {
          const b = guide()
          b.open = !b.open
          if (b.open) b.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
        },
      },
    },
    formulasShown: () => {
      renderFormulas()
      loadFormulaSvgs()
      renderNav()
    },
    formulasHidden: () => {
      $('#formula-btn')?.setAttribute('aria-expanded', 'false')
      renderNav()
    },
    closeFormulasDrawer: () => {
      if (formulasOpen() && !Arrange.formulasDocked()) toggleFormulas(false)
    },
    layoutChanged: () => renderNav(),
  })
}

// the start of the app: a server that does not answer is asked again, with a word about it, instead of leaving a page
// where nothing works until it is reloaded
async function patiently(fn) {
  for (let n = 0; ; n++) {
    try {
      const out = await fn()
      if (n > 1) toast('Connected again.')
      return out
    } catch (e) {
      if (!isPassing(e)) throw e
      if (n === 1) toast(navigator.onLine === false ? 'No connection. Desq starts as soon as it is back.' : 'Desq is not answering. Trying again…')
      await new Promise((r) => setTimeout(r, Math.min(10000, 600 * 2 ** n)))
    }
  }
}
// ---- the sample notebook (public/sample.js): Desq as a student sees it, in a browser database of its own. It opens in
// this tab only, freshly filled each time, and everything else (Drive, calendar, connections) stays out of it.
const SAMPLE_KEY = 'desq-sample' // sessionStorage: 'new' (fill it) or 'on'
async function openSample() {
  if (state.dirty) await flushSave().catch(() => {})
  try {
    sessionStorage.setItem(SAMPLE_KEY, 'new')
    localStorage.setItem('desq-space', 'math')
  } catch {}
  location.assign(`${BASE}/`)
}
async function leaveSample() {
  try {
    sessionStorage.removeItem(SAMPLE_KEY)
    localStorage.setItem('desq-space', state.profile.role === 'teacher' ? 'assembly' : 'math')
  } catch {}
  location.assign(`${BASE}/`)
}
async function enterSample() {
  let want = null
  try {
    want = sessionStorage.getItem(SAMPLE_KEY)
  } catch {}
  // signed out meanwhile, or no notebook of one's own: there is nothing to come back to
  if (!want || (state.config.googleClientId && (!state.config.user || state.config.newAccount))) return
  state.sample = true
  if (want === 'on') return
  try {
    const [lobby, Sample] = await Promise.all([fetch(`${BASE}/lobby-data/algebra-1.json`).then((r) => r.json()), import('./sample.js')])
    const { tasks, sets } = Sample.build(lobby, state.lang === 'fi' ? 'fi' : 'en')
    for (const name of ['tasks', 'trash', 'moved', 'sets', 'setTrash', 'movedSets', 'history']) await idb.run(name, 'readwrite', (os) => os.clear())
    for (const x of sets) await idb.put('sets', x)
    for (const x of tasks) await idb.put('tasks', x)
    sessionStorage.setItem(SAMPLE_KEY, 'on')
  } catch (e) {
    console.error('sample', e)
    state.sample = false
    idb.db = null
    sessionStorage.removeItem(SAMPLE_KEY)
    toast('The sample notebook could not be opened. Try again.')
  }
}

// who is here, and where their notebook is: at the start, and again when a new account's notebook has been made
function startNotebook() {
  const cloud = Boolean(state.config.googleClientId)
  state.signedIn = Boolean(state.config.user)
  // cloud version without a sign-in: the notebook lives in this browser
  // (also right after the first sign-in, until "Create my notebook" is pressed: public/account.js)
  state.joining = Boolean(cloud && state.signedIn && state.config.newAccount)
  store = (cloud && (!state.signedIn || state.joining)) || state.sample ? browserStore : remoteStore
  // who is here: a visitor gets the math-editor software, a notebook on the server (signed in, or this computer's
  // own Desq) gets the same shell plus the restrained game layer (Today, the map, milestones, exams)
  state.member = store !== browserStore || state.sample
  if (state.sample) Object.assign(state.config, { connector: false, calendar: false, ways: false, canLean: false, canTranslate: false, canGroupTopics: false, isOwner: false })
  applyProfile(state.config.profile || Profile.saved())
  document.body.classList.toggle('in-sample', state.sample)
  $('#tabbtn-lean').classList.toggle('hidden', !state.config.canLean)
  applyMember()
  if (!state.sample) Arrange.afterSignIn() // a notebook on a server: the layout saved with the account
  academy.pull()
  $('#signin-box').classList.toggle('hidden', state.member)
  if (state.joining) openSignIn()
  if (cloud && !state.signedIn) {
    try {
      if (sessionStorage.getItem(OTHER_KEY)) openSignIn()
      sessionStorage.removeItem(OTHER_KEY)
    } catch {}
    let was = false
    try {
      was = localStorage.getItem('desq-was-signed-in') === '1' && localStorage.getItem('desq-signed-in-by') !== 'microsoft'
    } catch {}
    // signed in here before with Google: Google can sign in again by itself (auto_select)
    if (was) auth.init().then(() => google.accounts.id.prompt()).catch(() => {})
  }
  if (cloud && state.signedIn && !byMicrosoft()) auth.init().catch(() => {})
  if (state.member && state.config.user && state.config.user !== 'public') {
    $('#who').innerHTML =
      `<span title="Your tasks are only visible to you">${esc(state.config.user)}</span>` +
      (state.config.signedInWith === 'session' ? ' <a href="#" id="sign-out" class="btn small">Sign out</a> <a href="#" id="sign-out-all" class="btn small">Sign out everywhere</a>' : '')
    $('#who').classList.remove('hidden')
    $('#account-sub').textContent = byMicrosoft() ? 'Signed in with Microsoft: your notebook is only visible to you' : 'Signed in with Google: your notebook is only visible to you'
    $('#sign-out')?.addEventListener('click', (e) => {
      e.preventDefault()
      auth.signOut()
    })
    $('#sign-out-all')?.addEventListener('click', (e) => {
      e.preventDefault()
      if (!confirm('Sign out on every phone and computer where this account is signed in? Your notebook stays as it is.')) return
      auth.signOut({ everywhere: true }).catch(() => toast('Could not sign out everywhere. Try again.'))
    })
  }
  if (cloud && state.member && !state.sample) {
    driveInit()
    offerMove()
    bindDriveBrowser()
  }
  $('#model-line').textContent = !state.config.hasApiKey
    ? 'Grading off: no API key in .env'
    : store === browserStore
      ? `${state.config.freeGradesPerDay} free gradings a day · step checks are unlimited`
      : `Grading with ${modelName(state.config.model)}`
}
// The opening picture (index.html) stays over the page until the page that was asked for is drawn, so that nobody sees it come
// together; not for what may come later, and never longer than 2.5 s once the notebook is here. A timer, because a tab in the
// background draws no frames
function opened() {
  const end = performance.now() + 2500
  const look = () => {
    const view = document.querySelector('.main > :is(.view, .editor-view):not(.hidden)')
    const there = view && (view.id !== 'empty' || !here()) && !view.querySelector('[aria-busy="true"], .home-wait, .skeleton-list, .waiting')
    if (there || performance.now() > end) window.desqOpened?.()
    else setTimeout(look, 30)
  }
  setTimeout(look)
}
async function init() {
  // the app's language first: Finnish loads while the rest starts (the page waits for it, html.i18n-wait)
  // the formula sheet knows its own Finnish names
  I18n.add(Formulas.SECTIONS.flatMap((sec) => [[sec.en, sec.fi], ...sec.items.flatMap((it) => [[it.en, it.fi], ...(it.note ? [it.note] : [])])]))
  const spoken = I18n.setUiLang(savedLang()).then((ok) => {
    // a language the browser translates and cannot get now: English, and the choice is kept for the next visit
    if (!ok && langOf(state.lang).auto) (state.lang = 'en'), renderLang(), Arrange.refresh()
    showTitles()
  })
  // the room of "Saved" in the top bar, measured in the page's own font and language while nothing else happens
  Promise.all([document.fonts?.ready, spoken]).then(() => (window.requestIdleCallback ? requestIdleCallback(saveRoom, { timeout: 3000 }) : setTimeout(saveRoom, 300))).catch(() => {})
  bind()
  bindArrange()
  setSpace(initialSpace())
  try {
    state.collapsed = new Set(JSON.parse(localStorage.getItem('desq-collapsed') || '[]'))
  } catch {}
  state.lang = savedLang()
  auth.forgetOldToken()
  state.config = await patiently(() => api('GET', '/api/config'))
  await enterSample()
  startNotebook()
  state.view = 'empty'
  renderNav()
  await patiently(loadTasks)
  await restoreUnsaved()
  setupLinks()
  followHash()
  lobbyFromUrl()
  opened()
  // once the catalog is here, lobby and topic titles replace their ids in the sidebar and the breadcrumbs
  loadCatalog().then(() => {
    renderList()
    if (state.setView) renderSetView()
    if (state.current) {
      renderSetNav()
      renderTaskHead()
    }
    // the page's own gradings first: what follows writes many tasks, and each write makes the server read more again
    const drawn = Promise.race([progressDocs().catch(() => {}), new Promise((r) => setTimeout(r, 30000))])
    drawn.then(repairDrills).catch((e) => console.error('drill repair', e)).then(repairGuides).catch((e) => console.error('guide repair', e)).then(ownerPreload)
  }).catch(() => {})
  // Back/Forward open what the address names; an old # link typed or pasted in too
  window.addEventListener('popstate', (e) => {
    if (e.hasUAVisualTransition) Morph.hush()
    followHash()
  })
  // (an emptied # is home, as it was when every place was a # code)
  window.addEventListener('hashchange', () => (location.href.endsWith('#') ? navTo('') : followHash()))
  healFormulaImages()
}

// ---------------------------------------------------------------- Desq AI (tutor.js, server/tutor.mjs)
// It is told what is on the page, never the marking guidelines, and nothing about a Review task that Review hides.
const TUTOR_KEY = 'desq-tutor' // 'off' takes it away
const TUTOR_COURSE_KEY = 'desq-tutor-course'
const TUTOR_BAR_KEY = 'desq-tutor-bar' // '1' shows the symbol bar while writing to it
const tutorOn = () => pref(TUTOR_KEY) !== 'off'
// Ada and Alan on the page together: only for the owner's account (config.both, cloud/worker.js), who can turn it off
const BOTH_KEY = 'desq-tutor-both'
const bothAi = () => Boolean(state.config?.both && !state.sample && pref(BOTH_KEY) !== 'off')
let tutor = null
let tutor2 = null
const newTutor = (second) => {
  const own = aiOf(second)
  return createTutor({
    second, mate: () => (bothAi() ? (second ? tutor : tutor2) : null),
    ask: tutorAsk, lookAt: tutorLook, context: (text) => tutorContext(text, own.get()), where: tutorWhere, act: tutorAct, katex: loadKatex, phone: isPhone, touch: touchOnly, still: () => stillOn() || matchMedia('(prefers-reduced-motion: reduce)').matches,
    lang: () => (state.lang === 'fi' ? 'fi' : 'en'), who: state.sample ? 'sample' : state.config.user || '', editor: (host, on) => createPen(host, { ...on, base: BASE }), own, hear: state.config.hear && canDictate() ? tutorHear : null,
  })
}
function tutorSync() {
  if (!state.config?.tutor || !state.member) return
  tutor ||= newTutor(false)
  if (bothAi()) tutor2 ||= newTutor(true)
  const now = { on: tutorOn(), bar: pref(TUTOR_BAR_KEY) === '1', held: Sets.tutorHeld(state.sets, state.view === 'task' ? state.current?.id : '') }
  tutor2?.sync({ ...now, on: now.on && bothAi() })
  tutor.sync(now)
}
// the AI the student chose in place of plain Desq AI, and what it knows about them (public/own-ai.js). Shown at once
// and saved behind it, one save after another; the sample notebook keeps it in the page only
let aiSaves = Promise.resolve()
const ownAi = {
  get: () => state.config?.ai || null,
  set: (ai) => {
    state.config.ai = cleanAi(ai)
    if (state.sample) return
    aiSaves = aiSaves.then(() => api('PUT', '/api/account', { ai: state.config.ai })).catch(() => toast('Could not save the change. Try again.'))
  },
  about: () => ({ national: natl(), long: state.profile.subjects.includes('math') && state.profile.maths.includes('long'), teacher: state.profile.role === 'teacher', course: tutorCourse(), recap: tutorRecap(), shown: (id) => Profile.showsCourse(state.profile, id) }),
  national: (on) => natl() !== on && void setProfile({ school: on ? 'fi' : 'none' }),
}
// the AI of one chat. Together, the account's own one (or Ada) has the first and the other the second: what they know about
// the student is the same, and who and what name the account chose stays as it was
const aiOf = (second) => ({
  ...ownAi,
  both: bothAi,
  get: () => {
    const kept = ownAi.get()
    if (!bothAi()) return kept
    const first = kept?.who || 'ada'
    return second ? cleanAi({ ...kept, who: first === 'ada' ? 'alan' : 'ada', name: '' }) : cleanAi({ ...kept, who: first })
  },
  set: (ai) => ownAi.set(bothAi() ? { ...ai, who: ownAi.get()?.who || 'ada', name: ownAi.get()?.name } : ai),
})
async function tutorAsk(body, onEvent, signal, retried = false) {
  const token = auth.token()
  const res = await fetch(BASE + '/api/tutor', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body), signal })
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    if (!retried && res.status === 401 && (await auth.refresh())) return tutorAsk(body, onEvent, signal, true)
    if (!retried && data.code === 'human' && state.config?.turnstileKey) {
      await humanPass()
      return tutorAsk(body, onEvent, signal, true)
    }
    throw Object.assign(new Error(data.error || 'Desq AI could not answer. Try again.'), { code: data.code })
  }
  // one JSON object per line, as it happens
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let rest = ''
  for (;;) {
    const { done, value } = await reader.read()
    rest += value || ''
    const lines = rest.split('\n')
    rest = done ? '' : lines.pop()
    for (const line of lines) if (line.trim()) onEvent(JSON.parse(line))
    if (done) return
  }
}
// a recording from the chat's microphone (public/dictate.js) becomes words
async function tutorHear(wav, signal, retried = false) {
  const token = auth.token()
  const at = new URLSearchParams({ lang: state.lang === 'fi' ? 'fi' : 'en', task: state.view === 'task' ? state.current?.id || '' : '' })
  const res = await fetch(`${BASE}/api/tutor/hear?${at}`, { method: 'POST', headers: { 'Content-Type': 'audio/wav', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: wav, signal })
  const data = await res.json().catch(() => ({}))
  if (res.ok) return String(data.text || '')
  if (!retried && res.status === 401 && (await auth.refresh())) return tutorHear(wav, signal, true)
  if (!retried && data.code === 'human' && state.config?.turnstileKey) {
    await humanPass()
    return tutorHear(wav, signal, true)
  }
  // final: trying the same recording again at once would not help
  throw Object.assign(new Error(data.error || 'The words could not be made out. Try again.'), { final: res.status >= 400 && res.status < 500 })
}
// the course chosen in the chat, as long as its name belongs to the person (public/profile.js)
const tutorCourse = () => ((id) => (courseOf(id) && Profile.showsCourse(state.profile, id) ? id : ''))(pref(TUTOR_COURSE_KEY) || '')
// or that every course is done and the finals are next, which stands in the same place
const tutorRecap = () => natl() && state.profile.role !== 'teacher' && pref(TUTOR_COURSE_KEY) === RECAP
const tutorTask = () => (state.view === 'task' && state.current ? state.current : null)
function tutorWhere() {
  const t = tutorTask()
  const set = t ? setOfCurrent() : null
  const shown = (id) => Profile.showsCourse(state.profile, id)
  const courses = [...new Set(state.sets.map((s) => courseOf(s.course)?.id).filter((c) => c && shown(c) && c.startsWith(state.space === 'physics' ? 'FY' : 'M')))]
  const own = courseOf(courseShown(set))
  return {
    view: inAssembly() ? '' : state.view, task: Boolean(t) && !docOpen(), id: t?.id || '', doc: docOpen(), name: t ? (reviewBlind(t) ? 'Review' : nameOf(t)) : '',
    course: tutorCourse(), recap: tutorRecap(), courses: own ? [own.id] : courses, shown,
  }
}
// a text of the page as Markdown with its formulas as LaTeX; pictures are only named
const forTutor = (md, html) => md.htmlToMd(html || '').replace(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/gi, '## $1').replace(/!\[((?:\\.|[^\]\\])*)\]\([^)\s]*\)/g, '[picture]').replace(/<img src="\/figure\.svg[^>]*>/g, '[figure]').trim()
const tutorCourseOf = (set) => {
  if (!set) return null
  const named = courseOf(set.course)
  const topic = set.lobby ? `${set.lobby}/${set.topic}` : ''
  return named || (topic && COURSES.find((c) => c.topics.some((x) => x.id === topic))) || null
}
async function tutorContext(text, ai) {
  const md = tutorTask() ? await loadMd() : null
  const t = tutorTask()
  const out = { lang: state.lang === 'fi' ? 'fi' : 'en', ...(natl() ? {} : { school: 'none' }), ...(ai ? { ai } : {}), page: PAGE_WORDS[state.view] || state.view, tasks: tutorTasks(text) }
  const course = courseOf(tutorCourse())
  if (course) out.course = { id: course.id, topics: Object.fromEntries(courseProgress(course.id).topics.map((x) => [x.id, x.live ? `${x.done} of ${x.total} tasks done` : 'no tasks in Desq yet'])) }
  if (tutorRecap()) out.recap = { courses: Object.fromEntries(COURSES.filter((c) => Profile.showsCourse(state.profile, c.id)).map((c) => [c.id, courseProgress(c.id)]).filter(([, p]) => p.total).map(([id, p]) => [id, `${p.done} of ${p.total} tasks done`])) }
  if (!t) return { ...out, screen: tutorScreen() }
  collectEditors()
  out.taskId = t.id
  const parts = state.parts || []
  const blind = reviewBlind(t)
  if (t.deck) return { ...out, page: `Slides in Assembly: "${nameOf(t)}"`, work: t.deck.tex.slice(0, 12000) }
  if (docOpen()) return { ...out, page: `A document in Assembly: "${nameOf(t)}"`, work: forTutor(md, state.answerHtml) }
  out.page = blind ? 'A Review task (its topic is not shown yet: do not name it)' : `A task: "${nameOf(t)}"${courseShown(setOfCurrent()) ? `, course ${courseShown(setOfCurrent())}` : ''}`
  if (t.way) out.page += '. The student has done it one way already and is looking for another way'
  // the course whose goals it teaches by: the one the set names, else the first that has this topic. Not said of a blind
  // Review task, which would give its topic away
  if (!blind) out.taskCourse = tutorCourseOf(setOfCurrent())?.id || ''
  const row = rowOf(t.id)
  if (!blind && row?.lastScore != null && !hideScores(setOf(row))) out.soFar = `graded, latest ${row.lastScore} of ${row.maxPoints} points${Learning.isDone(row) ? ', done' : ', not done yet'}`
  out.exercise = [forTutor(md, statementHtml(state.promptHtml, state.promptHtmlFi)), ...parts.map((p) => `${p.label}) ${forTutor(md, statementHtml(p.promptHtml, p.promptHtmlFi))}`)].filter(Boolean).join('\n\n')
  out.work = [forTutor(md, state.answerHtml), ...parts.map((p) => (forTutor(md, p.answerHtml) ? `${p.label}) ${forTutor(md, p.answerHtml)}` : ''))].filter(Boolean).join('\n\n')
  out.screen = taskScreen(blind)
  return out
}
// What the page shows, so that "this" and "here" also mean a lobby, an exam list or a picture of the visualizers. Only
// the words the student sees there, and never those of pages with an address, a private link or an account on them
const SCREEN_PAGES = { empty: '#home-body > :not(.hello)', set: '#set-view', lobbies: '#lobbies-view', lobby: '#lobby-view', review: '#review-view', progress: '#progress-view', exams: '#exams-view', academy: '#academy-body', about: '#about-view' }
function tutorScreen() {
  const space = `Space: ${SPACE_NAME[state.space]}`
  if (state.view === 'viz' && visualizers) return `${space}\n${visualizers.says()}`
  // the greeting on Today has the student's name in it
  const els = document.querySelectorAll(SCREEN_PAGES[state.view] || 'none')
  const words = [...els].map((e) => e.innerText).join('\n').split('\n').map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n').replace(/\S+@\S+/g, '').slice(0, 3500)
  return [space, words].filter(Boolean).join('\n')
}
// beside an open task: which tab is open and what the step check said, in numbers. Of a grading only that it is there:
// what is missing is the Grade tab's to tell, when it is asked
function taskScreen(blind) {
  const tab = $('.results .tabs .active')
  const out = [`Space: ${SPACE_NAME[state.space]}`]
  if (tab?.offsetParent) out.push(`Open tab beside the answer: ${tab.textContent.trim()}`)
  const checks = (state.parts?.length ? state.parts : [state.current]).flatMap((p) => p.lastCheck?.results || [])
  const n = (s) => checks.filter((r) => r.status === s).length
  if (checks.length && !blind) out.push(`Latest Check steps: ${n('ok')} steps OK, ${n('error')} with an error, ${checks.length - n('ok') - n('error')} it could not verify`)
  if (formulasOpen()) out.push('The formula sheet is open')
  return out.join('\n')
}
const PAGE_WORDS = { empty: 'Today', set: 'A set of tasks', lobbies: 'Lobbies', lobby: 'A lobby', review: 'Review', progress: 'Progress', exams: 'Exams', academy: 'Academy: the road through the whole subject', profile: 'Profile: what the student has done so far', connect: 'Connections', settings: 'Settings', viz: 'Visualizers', way: 'Another way, in Review: a solved task that also has a shorter way. Never say which way that is', search: 'Search', trash: 'Trash', about: 'How Desq works' }
// tasks a card may offer: the ones begun and not done, the next ones of the course and of their sets, and what the message names
function tutorTasks(text) {
  const open = state.tasks.filter((r) => !Learning.isDone(r) && !Assembly.isDoc(r) && !reviewBlind(r) && !Sets.gradingWaits(setOf(r)))
  const begun = open.filter((r) => r.answered || r.lastScore != null).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
  const words = Search.fold(text).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 3)
  const named = words.length ? open.filter((r) => words.some((w) => Search.fold(nameOf(r)).includes(w))) : []
  const course = courseOf(tutorCourse())
  const inCourse = course ? open.filter((r) => ((s) => s?.lobby && course.topics.some((x) => x.id === `${s.lobby}/${s.topic}`))(setOf(r))) : []
  // the ones after them in the same sets, so that a plan has something to go on with
  const near = new Set(begun.slice(0, 4).map((r) => setOf(r)?.id).filter(Boolean))
  const after = open.filter((r) => near.has(setOf(r)?.id))
  // recapping: what went wrong before, and something to do from each course
  const recap = tutorRecap()
  const wrong = recap ? open.filter((r) => r.lastScore != null).slice(0, 6) : []
  const each = recap ? [...new Map(open.map((r) => [tutorCourseOf(setOf(r))?.id, r]).filter(([id]) => id)).values()].slice(0, 12) : []
  const state1 = (r) => (r.lastScore != null ? `graded ${r.lastScore}/${r.maxPoints}, not done` : r.answered ? 'begun, not graded' : 'not begun')
  return [...new Set([...begun.slice(0, 4), ...named.slice(0, 4), ...wrong, ...each, ...inCourse.slice(0, 4), ...after.slice(0, 6)])].slice(0, recap ? 20 : 10).map((r) => ({ id: r.id, title: nameOf(r), state: state1(r) }))
}
// how far each topic of a course is: the ready-made tasks of its lobbies, done and in all
function courseProgress(id) {
  const course = courseOf(id)
  const byRef = new Map(state.tasks.filter((r) => r.packRef).map((r) => [r.packRef, r]))
  const topics = course.topics.map((x) => {
    const [l, tp] = x.id.split('/')
    const refs = ((catalog || []).find((c) => c.id === l)?.topics.find((c) => c.id === tp)?.sets || []).flatMap((s) => s.refs || [])
    return { ...x, title: x.title, live: refs.length > 0, total: refs.length, done: refs.filter((r) => Learning.isDone(byRef.get(r))).length }
  })
  // begun first, then the untouched, then the finished, and last what is still in the making
  const rank = (x) => (!x.live ? 3 : x.done === x.total ? 2 : x.done ? 0 : 1)
  topics.sort((a, b) => rank(a) - rank(b))
  return { topics, done: topics.reduce((a, x) => a + x.done, 0), total: topics.reduce((a, x) => a + x.total, 0) }
}
const TUTOR_PLACES = { today: '', lobbies: 'lobbies', review: 'review', progress: 'progress', exams: 'exams', visualizers: 'visualizers', connections: 'connections', settings: 'settings', trash: 'trash', help: 'about' }
const TUTOR_POINTS = { drive: '#conn-drive a[data-drive], #conn-drive h2', claude: '#connector:not(.hidden) #connector-copy, #conn-claude-h' }
const spotOf = (label) => {
  if (!label) return $('#prompt-block')
  const p = (state.parts || []).find((x) => String(x.label).toLowerCase() === label)
  return p ? document.querySelector(`#parts .part[data-part="${CSS.escape(p.id)}"]`) : null
}
// the task a tour can show: the open one, else one that is waiting
const tourTask = () => (tutorTask() && !docOpen() ? state.current.id : state.tasks.find((r) => !Assembly.isDoc(r) && spaceOf(r.subject) === state.space && !Sets.gradingWaits(setOf(r)))?.id)
const tutorAct = {
  canTour: (of) => of !== 'task' || Boolean(tourTask()) || (toast('Add a task first: Lobbies are full of them.'), false),
  // a stop of a tour (public/tutor-tour.js)
  async tourTo(at) {
    if (isPhone()) setSidebar(false)
    if (state.view === 'viz' && ['planes', 'iter', 'curves', 'seq', 'phase'].includes(at)) return setRoute(vizHash(at), { replace: true }), visualizers.show(at)
    if (['planes', 'iter', 'curves', 'seq', 'phase'].includes(at)) return openVisualizers(at)
    if (at === 'assembly') return tutorAct.go('assembly')
    if (inAssembly()) await switchSpace('math')
    if (at === 'task') return tutorTask()?.id === tourTask() ? null : navTo(tourTask())
    if (at === 'lobby') {
      // the lobby of the student's course, or the first with tasks in it
      if (state.view === 'lobby' && !state.lobbyTopic) return
      const own = courseOf(pref(TUTOR_COURSE_KEY) || '')?.topics.map((x) => x.id.split('/')[0]) || []
      const live = (catalog || []).filter((l) => lobbySpace(l) === state.space)
      const l = live.find((x) => own.includes(x.id)) || live[0]
      return l && navTo(`lobby=${l.id}`)
    }
    if (here() !== TUTOR_PLACES[at]) tutorAct.go(at)
  },
  doubleSpace: doubleSpaceOn,
  lobbyName: lobbyTitle,
  topicName: (id) => topicTitle(...id.split('/')),
  // what a conversation is about, for the list of them. A Review task is not named, nor where it is from
  about() {
    const t = tutorTask()
    const chosen = tutorCourse()
    if (!t || reviewBlind(t)) return { chosen }
    const set = docOpen() ? null : setOfCurrent()
    return { title: nameOf(t), task: Boolean(set), lobby: set?.lobby || '', topic: set?.lobby ? `${set.lobby}/${set.topic}` : '', course: courseShown(set), chosen }
  },
  topics: () => knownLobbies().flatMap((l) => l.topics.map((x) => ({ id: `${l.id}/${x.id}`, names: [...new Set([x.title, I18n.t(x.title)])] }))),
  go(place, point) {
    if (place === 'assembly') return void switchSpace('assembly').then(() => state.view !== 'empty' && goHome())
    if (!(place in TUTOR_PLACES)) return
    if (here() !== TUTOR_PLACES[place]) place === 'today' ? goHome() : navTo(TUTOR_PLACES[place])
    const sel = TUTOR_POINTS[point]
    if (!sel) return
    // lit until it is pressed, or for a while
    setTimeout(() => {
      const a = $(sel.split(', ')[0]) || $(sel.split(', ')[1])
      if (!a) return
      a.scrollIntoView({ block: 'center', behavior: stillOn() ? 'instant' : 'smooth' })
      a.classList.add('tu-point')
      const off = () => a.classList.remove('tu-point')
      a.addEventListener('click', off, { once: true })
      setTimeout(off, 15000)
    }, 700)
  },
  task: (id) => rowOf(id) && navTo(id),
  // a part of the open task ('' is the task itself): is it there, and light it up for a moment
  hasSpot: (label) => Boolean(tutorTask() && !docOpen() && spotOf(label)),
  spot(id, label, soft = false) {
    if (tutorTask()?.id !== id) return !soft && rowOf(id) && (navTo(id), setTimeout(() => tutorAct.spot(id, label, true), 900))
    const a = !docOpen() && spotOf(label)
    if (!a) return
    // the page moves only when the beginning of that part cannot be seen
    document.querySelector('.tu-lit')?.classList.remove('tu-lit')
    a.classList.add('tu-lit')
    const top = a.getBoundingClientRect().top
    if (top < 120 || top > innerHeight - 140) a.scrollIntoView({ block: 'start', behavior: stillOn() ? 'instant' : 'smooth' })
    clearTimeout(tutorAct.lit)
    tutorAct.lit = setTimeout(() => a.classList.remove('tu-lit'), 3600)
  },
  // "See the full grading" in the text of a reply: the grading of that task, open, as its own button does it
  hasGrading: (id) => (tutorTask()?.id === id ? Boolean($('#tab-grade .gv-full')) : rowOf(id)?.lastScore != null && Ways.mayOpen(rowOf(id).lastScore, rowOf(id).maxPoints || 12, state.config?.lock)),
  grading(id, soft = false) {
    if (tutorTask()?.id !== id) return !soft && rowOf(id) && (navTo(id), setTimeout(() => tutorAct.grading(id, true), 900))
    if (document.body.classList.contains('dq-focus')) tutorAct.setting('focus', 'off')
    setTab('grade')
    revealResults('', 'grade')
    if (!gradeUi.open) toggleFullGrading(true)
    else $('#tab-grade').scrollTop = 0
    $('#tab-grade .gv-toggle')?.focus({ preventScroll: true })
  },
  topic: (id) => goLink(`lobby=${id}`),
  course: (id) => setPref(TUTOR_COURSE_KEY, id),
  progress: courseProgress,
  taskRow(id) {
    const r = rowOf(id)
    return r && { name: nameOf(r), done: Learning.isDone(r), state: r.lastScore != null ? '' : r.answered ? 'Begun' : '', score: r.lastScore != null ? `${r.lastScore}/${r.maxPoints}` : '' }
  },
  sheet(search) {
    if (!formulasOpen()) toggleFormulas(true)
    $('#fs-search').value = search
    filterFormulas()
  },
  visual: (tab, src) => openVisualizers(tab, src),
  // how a setting stands now, in the same words; null when it cannot be set here
  settingIs(id) {
    const row = paletteSettings().flatMap((s) => s.rows).find((r) => r.id === id)
    if (!row || row.off || (id === 'size' && !DesqSize.offered())) return null
    return row.control.type === 'switch' ? (row.control.on !== (id === 'motion') ? 'on' : 'off') : row.control.value
  },
  // the lines Desq AI goes along when it takes a look, as places on the screen: the end of the statement and of what is
  // written, or the first blocks of another page
  sights() {
    const seen = (r) => r.width > 60 && r.height > 8 && r.bottom > 90 && r.bottom < innerHeight - 30
    const t = tutorTask()
    if (!t) return [...document.querySelectorAll(SCREEN_PAGES[state.view] || (state.view === 'viz' ? '#viz-view canvas' : 'none'))].flatMap((e) => (e.children.length > 1 ? [...e.children] : [e])).map((e) => e.getBoundingClientRect()).filter(seen).slice(0, 2)
    // the last line of what stands in e
    const lastLine = (e) => {
      if (!e || !(e.textContent.trim() || e.querySelector('img'))) return []
      // the words and formulas themselves: a paragraph is as wide as the page
      const r = document.createRange()
      const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, (n) => (n.nodeType === 3 || n.localName === 'img' ? 1 : 3))
      const boxes = []
      while (walk.nextNode()) r.selectNode(walk.currentNode), boxes.push(...r.getClientRects())
      const rows = boxes.filter((x) => x.width > 12 && x.height > 8 && x.bottom > 90 && x.bottom < innerHeight - 30)
      const last = rows.reduce((a, b) => (b.bottom > a.bottom ? b : a), rows[0])
      const line = rows.filter((x) => Math.abs(x.bottom - last.bottom) < 14)
      return last ? [{ left: Math.min(...line.map((x) => x.left)), right: Math.max(...line.map((x) => x.right)), bottom: last.bottom }] : []
    }
    const asked = statementHosts().flatMap(lastLine).slice(0, 1)
    return [...(docOpen() ? [] : asked), ...answerHosts().flatMap((h) => lastLine(h.querySelector('.rich-text-editor'))).slice(-2)]
  },
  // what there is to practise, for the quick actions. A skill that is due is not named: its Review task is blind
  skills() {
    const { items, states } = reviewModel()
    const met = [...states.values()].filter((s) => s.events.length)
    const weak = met.filter((s) => s.weak && !s.isDue).sort((a, b) => String(a.due).localeCompare(String(b.due)))
    const open = tutorTasks('')
    const task = open[0] && rowOf(open[0].id)
    const next = items.length
      ? { name: I18n.t(items.length === 1 ? 'A task in Review' : '{0} tasks in Review').replace('{0}', items.length), why: 'Skills that went wrong are back', run: () => startReview(items[0].task.id) }
      : task ? { name: nameOf(task), why: task.answered || task.lastScore != null ? 'Go on where you stopped' : 'Next in your notebook', run: () => navTo(task.id) }
        : { name: I18n.t('Lobbies'), why: 'Pick something to practise', run: () => navTo('lobbies') }
    return { seen: met.length, mastered: met.filter((s) => s.mastered).length, weak: weak.slice(0, 3).map((s) => ({ name: s.skill.replaceAll('-', ' '), held: s.held })), next }
  },
  // sets it and gives back what it was, in the words of tutor-parts.js; null when it cannot be set here
  setting(id, value) {
    const row = paletteSettings().flatMap((s) => s.rows).find((r) => r.id === id)
    if (!row || row.off || (id === 'size' && !DesqSize.offered())) return null
    const c = row.control
    if (c.type !== 'switch') {
      const was = c.value
      if (was !== value) c.set(value)
      return was
    }
    const turned = id === 'motion' // the switch says "Calm motion", the tutor "Animations"
    const was = c.on !== turned
    if (was !== (value === 'on')) c.set((value === 'on') !== turned)
    return was ? 'on' : 'off'
  },
  insert(latex) {
    if (!tutorTask()) return toast('Open a task first.'), false
    if (tabsLayout()) setPhoneTab('answer')
    const editor = ribbonEditor()
    if (!editor) return false
    focusEditorEnd(editor)
    // on a line of its own
    if (editor.textContent.trim() || editor.querySelector('img')) document.execCommand('insertParagraph')
    return insertArrayFormula(editor, latex)
  },
}

// ---------------------------------------------------------------- addresses (public/paths.js)
// Every place has a clean path (/alg1/01/m2/3, /review, /t/6254cb); inside the app it is named by its route id.
const routeCtx = () => ({ sets: state.sets, tasks: [...state.tasks, ...(state.ways || [])], topics: (id) => knownLobbies().find((l) => l.id === id)?.topics?.map((t) => t.id) || null })
// an old # code in the address (#lobby=algebra-1, #2026-…), or null
const legacyHash = () => {
  const h = decodeURIComponent(location.hash.slice(1))
  return h && Paths.isRouteId(h) ? h : null
}
const appPath = () => (location.pathname.startsWith(BASE + '/') || location.pathname === BASE ? location.pathname.slice(BASE.length) || '/' : location.pathname)
// the route id of where the address points, or null when it names something not loaded (yet)
function here() {
  const h = legacyHash()
  if (h != null) return h
  return Paths.idOf(appPath(), routeCtx())
}
const urlOf = (id) => BASE + Paths.pathOf(id, routeCtx())
// for the browser tests: the route id of where the address points ('' at home)
window.desqRoute = () => here() ?? ''
window.desqGo = (id) => navTo(String(id).replace(/^#/, ''))
// show a place's address (what is open already: nothing else happens). replace: no new step in the history
function setRoute(id, { replace = false } = {}) {
  const url = urlOf(id)
  if (location.pathname + location.search + location.hash === url) return
  history[replace || legacyHash() != null ? 'replaceState' : 'pushState'](null, '', url)
  if (!replace) LIntro.leave()
}
// go somewhere: the address, then the place
function navTo(id) {
  setRoute(id)
  followHash()
}
// a link or a button that leads into a lobby for the first time shows the lobby itself first
function goLink(id) {
  const set = id.startsWith('set=') && state.sets.find((s) => s.id === id.slice(4))
  const [lid, tid] = id.startsWith('lobby=') ? id.slice(6).split('/') : []
  return enterLobby(set ? set.lobby : tid ? lid : null, () => navTo(id))
}
// the route id a link leads to: an old href="#…" or a clean path on this site; null for anything else
function routeOfLink(a) {
  const href = a.getAttribute('href') || ''
  if (href.startsWith('#')) {
    // href="#" is a link a script handles (it leads nowhere by itself)
    if (href === '#') return null
    const h = decodeURIComponent(href.slice(1))
    return Paths.isRouteId(h) ? h : null
  }
  if (a.dataset.route != null) return a.dataset.route
  try {
    const u = new URL(href, document.baseURI)
    if (u.origin !== location.origin || !(u.pathname === BASE || u.pathname.startsWith(BASE + '/'))) return null
    return Paths.idOf(u.pathname.slice(BASE.length) || '/', routeCtx())
  } catch {
    return null
  }
}
// The app's links are written as href="#…": pointing at one, or tabbing to it, shows its clean address (so the status
// bar, a new tab and "copy link" all get it), and a plain click goes there inside the page
function setupLinks() {
  const clean = (e) => {
    const a = e.target.closest?.('a[href^="#"]')
    if (!a) return
    const id = routeOfLink(a)
    if (id == null) return
    a.dataset.route = id
    a.setAttribute('href', urlOf(id))
  }
  // Desq's own links never show their address at the bottom of the window, and no browser title box opens (quiet.js)
  quietLinks((a) => {
    const id = routeOfLink(a)
    return id == null ? null : { id, href: urlOf(id) }
  })
  quietTitles()
  document.addEventListener('focusin', clean)
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    const a = e.target.closest?.('a[href]')
    if (!a || a.target || a.hasAttribute('download')) return
    const id = routeOfLink(a)
    if (id == null) return
    e.preventDefault()
    goLink(id)
  })
}

const PAGES = { lobbies: ['lobbies', () => openLobbies()], exams: ['exams', () => openExams()], academy: ['academy', () => openAcademy()], profile: ['profile', () => openProfile()], connections: ['connect', () => openConnections()], settings: ['settings', () => openSettings()], about: ['about', () => openAbout()] }
async function followHash() {
  // Back (or another address) with the figure or the graph builder open leaves the builder, not the task: the drawing
  // goes into the answer it was drawn for
  if ((drawing() || CalcUi.isFull()) && state.view === 'task' && state.current && here() !== state.current.id) {
    setRoute(state.current.id)
    FigureUi.leave()
    GraphUi.leave()
    Space.leave()
    CalcUi.close()
    return
  }
  if (exploring && drawing()) {
    exploring.left = true
    setRoute('')
    FigureUi.leave()
    GraphUi.leave()
    return
  }
  goingTo++ // whatever was still loading is no longer where the reader is going
  let id = here()
  // a task or set made elsewhere (another tab, the Drive sync) since the list was loaded
  if (id == null) {
    await Promise.all([loadTasks(), loadCatalog().catch(() => {})])
    id = here()
  }
  if (id == null) id = ''
  // an old # link: the clean address takes its place
  if (legacyHash() != null) setRoute(id, { replace: true })
  if (PAGES[id]) {
    if (state.view !== PAGES[id][0]) PAGES[id][1]()
    return
  }
  if (id === 'visualizers' || id.startsWith('visualizers=')) {
    const tab = { 'visualizers=planes': 'planes', 'visualizers=phase': 'phase', 'visualizers=iter': 'iter', 'visualizers=curves': 'curves', 'visualizers=seq': 'seq', 'visualizers=series': 'series' }[id] || null
    if (state.view !== 'viz' || (tab && visualizers?.tab() !== tab)) openVisualizers(tab)
    return
  }
  if (id === 'trash') {
    if (!state.trashView) openTrash()
    return
  }
  if (id === 'search') {
    if (!state.searchView) openSearch(state.query)
    return
  }
  if (id === 'review') {
    if (!state.reviewView) openReview()
    return
  }
  if (id.startsWith('way=')) {
    if (state.wayView !== id.slice(4)) openWay(id.slice(4))
    return
  }
  if (id === 'progress') {
    if (!state.progressView) openProgress()
    return
  }
  if (id.startsWith('lobby=')) {
    // opened straight from its address: the catalog says whether it is a planned lobby (the owner's own)
    if (!catalog) await loadCatalog().catch(() => {})
    if (id !== here()) return
    const [lid, tid] = id.slice(6).split('/')
    if (state.lobbyView !== lid || (state.lobbyTopic || null) !== (tid || null)) openLobby(lid, tid || null)
    return
  }
  const known = () => (id.startsWith('set=') ? state.sets.some((s) => s.id === id.slice(4)) : Boolean(rowOf(id)))
  // a task or set made elsewhere (another tab, the Drive sync) since the list was loaded
  if (id && !known()) await loadTasks()
  if (id !== (here() ?? '')) return
  if (id.startsWith('set=')) {
    if (state.setView !== id.slice(4) && known()) openSetView(id.slice(4))
  } else if (id) {
    if (state.current?.id !== id && known()) openTask(id)
  } else if (state.view && state.view !== 'empty') closeTask()
}

// ---------------------------------------------------------------- Google Drive sync (cloud version)
// Two-way sync with a "Desq" folder in the user's Drive (docs/drive-two-way-sync.md): 20 s after a save, every 5 minutes
// while Google's permission lasts, and on "Sync now". The pass itself is in drivesync.js.
const drive = {
  token: null, tokenUntil: 0, client: null,
  // phase 2: the Worker keeps a lasting Drive permission (config.driveOffline: set up on the server;
  // connected: this user gave it) and hands out access tokens, so there is no "sign in again"
  connected: false,
  holder: 'tab-' + TAB_ID, // this tab, for the sync lock shared with the server; the same after a reload, so a pass cut short by it does not hold up the next one
  sync: null, // meta/drive-sync.json
  syncing: false, again: false, timer: null, report: null, error: null, needSignIn: false, notices: [],
  // the Inbox files picked last (public/inbox.js), their note, when the last pass began, how often a missing one was looked for
  picked: null, note: null, passAt: 0, pickedLooks: 0,
}
const DRIVE_API = 'https://www.googleapis.com/drive/v3'

let gsiLoading = null
function loadGsi() {
  if (window.google?.accounts?.oauth2 && window.google?.accounts?.id) return Promise.resolve()
  if (gsiLoading) return gsiLoading
  return (gsiLoading = new Promise((resolve, reject) => {
    const sc = document.createElement('script')
    sc.src = 'https://accounts.google.com/gsi/client?hl=en'
    sc.onload = resolve
    sc.onerror = () => {
      gsiLoading = null
      reject(new Error('Could not load Google sign-in'))
    }
    document.head.appendChild(sc)
  }))
}

// Desq asks for drive.file only: the files and folders it made, and the files the user picks in Google's own file
// window (pickFromDrive). It never asks to read the rest of the Drive.
async function driveToken(interactive) {
  if (drive.token && Date.now() < drive.tokenUntil) return drive.token
  if (state.config.driveOffline) return driveTokenFromServer(interactive)
  if (!interactive && (!drive.token || Date.now() >= drive.tokenUntil)) throw new Error('sign in to Google Drive again')
  await loadGsi()
  const scopes = [DRIVE_FILE]
  return new Promise((resolve, reject) => {
    drive.client = google.accounts.oauth2.initTokenClient({
      client_id: state.config.googleClientId,
      scope: scopes.join(' '),
      hint: (!byMicrosoft() && state.config.user) || undefined,
      callback: (r) => {
        if (r.error) return reject(new Error(r.error))
        drive.token = r.access_token
        drive.tokenUntil = Date.now() + (Number(r.expires_in || 3600) - 60) * 1000
        drive.needSignIn = false
        resolve(drive.token)
      },
      error_callback: (e) => reject(new Error(e.type || 'popup closed')),
    })
    drive.client.requestAccessToken({ prompt: interactive && !drive.token ? 'consent' : '' })
  })
}

const driveTokenValid = () => Boolean(drive.token && Date.now() < drive.tokenUntil)
// a pass can start without a click: the token is valid, or the Worker makes a new one
const driveCanPass = () => driveTokenValid() || drive.connected

const DRIVE_FILE = 'https://www.googleapis.com/auth/drive.file'
function useServerToken(t) {
  drive.token = t.access_token
  drive.tokenUntil = Date.now() + (Number(t.expires_in || 3600) - 60) * 1000
  drive.connected = true
  drive.needSignIn = false
  state.config.driveConnected = true
  return drive.token
}

// phase 2: access tokens come from the Worker, made from the lasting permission given once. Without it (never given,
// or withdrawn in the Google Account) the Google window asks for it, after a click.
async function driveTokenFromServer(interactive, fresh = false) {
  if (drive.connected) {
    try {
      const t = useServerToken(await api('GET', '/api/drive/token' + (fresh ? '?fresh=1' : '')))
      return t
    } catch (e) {
      if (!['not_connected', 'reconnect', 'unreadable'].includes(e.code)) throw e
      drive.connected = false
      state.config.driveConnected = false
      drive.token = null
    }
  }
  if (!interactive) throw new Error('sign in to Google Drive again')
  return driveConnect()
}

// the Google window for the lasting permission: a one-time code that the Worker trades for it
async function driveConnect() {
  await loadGsi()
  const code = await new Promise((resolve, reject) => {
    google.accounts.oauth2
      .initCodeClient({
        client_id: state.config.googleClientId,
        scope: DRIVE_FILE,
        ux_mode: 'popup',
        // a wider permission given to an earlier version of Desq is not carried into the new one
        include_granted_scopes: false,
        login_hint: (!byMicrosoft() && state.config.user) || undefined,
        callback: (r) => (r.error ? reject(new Error(r.error)) : resolve(r.code)),
        error_callback: (e) => reject(new Error(e.type || 'popup closed')),
      })
      .requestCode()
  })
  const t = useServerToken(await api('POST', '/api/drive/connect', { code }))
  if (drive.sync?.disconnected) {
    delete drive.sync.disconnected
    await api('PUT', '/api/drive/sync-state', drive.sync).catch(() => {})
  }
  return t
}

const q = (s) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")

// the sync code is loaded only when it is used
let syncModule = null
const loadSync = () => (syncModule ||= import('./drivesync.js').catch((e) => {
  syncModule = null
  throw e
}))

const driveClientNow = (sync) => sync.driveClient((...a) => fetch(...a), () => drive.token)

// the open task, updated from a Drive edit: the editors show the new text before it is saved,
// so whatever is typed next already includes it
function applyToEditor(fields) {
  const t = state.current
  Object.assign(t, fields)
  if ('title' in fields) {
    $('#title').value = t.title
    showTitles()
  }
  if ('subject' in fields) {
    $('#subject').value = t.subject
    if (spaceOf(t.subject) !== state.space) setSpace(spaceOf(t.subject))
  }
  if ('source' in fields) $('#source').value = t.source
  if ('assigned' in fields) $('#task-assigned').checked = Boolean(t.assigned)
  if ('training' in fields) $('#task-training').checked = isTraining(t)
  if ('tools' in fields) {
    $('#task-tools').value = toolsNow(t)
    showAnswerKeys()
  }
  if ('skills' in fields) $('#skills').value = (t.skills || []).join(', ')
  if ('maxPoints' in fields) $('#max-points').value = t.maxPoints
  if ('guidelines' in fields) {
    $('#guidelines').value = t.guidelines
    drawGuidelines()
  }
  if ('promptHtml' in fields) {
    state.promptHtml = state.saved.en = t.promptHtml
    mountPrompt('en')
  }
  if ('promptHtmlFi' in fields) {
    state.promptHtmlFi = state.saved.fi = t.promptHtmlFi
    mountPrompt('fi')
  }
  if ('answerHtml' in fields) {
    state.answerHtml = t.answerHtml
    state.answerText = t.answerText || ''
    mountAnswer()
  }
  if ('parts' in fields) {
    state.parts = t.parts?.length ? t.parts.map((p) => ({ ...p })) : null
    state.partSaved = Object.fromEntries((state.parts || []).map((p) => [p.id, { en: p.promptHtml || '', fi: p.promptHtmlFi || '' }]))
    renderParts()
    renderSteps(t.lastCheck)
  }
  if ('promptHtml' in fields || 'promptHtmlFi' in fields) scheduleTranslate(1000)
}

// Lets the page draw and hear keys when a long loop has held it for 8 ms. By message, not by timer: a browser gives a
// hidden tab's timers one turn a second or a minute, and the sync's lock would run out.
function breather() {
  let since = performance.now()
  return async () => {
    if (performance.now() - since < 8) return
    await new Promise((go) => {
      const { port1, port2 } = new MessageChannel()
      port1.onmessage = () => {
        port1.close()
        go()
      }
      port2.postMessage(0)
    })
    since = performance.now()
  }
}

// Desq as the sync pass sees it (drivesync.js)
function desqForSync() {
  return {
    breathe: breather(),
    exportAll: () => api('GET', '/api/export'),
    async updateTask(id, fields) {
      const open = state.current?.id === id
      if (unsavedTask(id)) return { skipped: true } // being typed in or not saved yet: the next pass treats it as a conflict
      if (open) applyToEditor(fields)
      const r = await api('PUT', `/api/tasks/${id}?via=drive`, fields)
      if (state.current?.id === id) {
        state.current.updatedAt = r.updatedAt
        $('#save-state').textContent = `Updated from Drive ${fmtDate(r.updatedAt)}`
      }
      return r
    },
    async deleteTask(id) {
      if (unsavedTask(id)) return { skipped: true }
      const r = await api('DELETE', `/api/tasks/${id}`)
      if (state.current?.id === id) closeTask()
      return r
    },
    async setConflict(id, conflict) {
      const r = await api('PUT', `/api/tasks/${id}/drive-conflict`, conflict)
      if (state.current?.id === id) {
        state.current.driveConflict = r.driveConflict
        renderConflict()
      }
      return r
    },
    async createTask(body) {
      const { answerHtml, answerText, ...rest } = body
      const t = await api('POST', '/api/tasks', rest)
      if (t.duplicate) return t // already in the notebook (origin and source): left as it is
      if (answerHtml) await api('PUT', `/api/tasks/${t.id}?via=drive`, { answerHtml, answerText })
      return t
    },
    driveImport: (body) => api('POST', '/api/drive-import', body),
    async uploadImage(bytes, type) {
      const headers = { 'Content-Type': type }
      if (auth.token()) headers.Authorization = 'Bearer ' + auth.token()
      const res = await fetch(BASE + '/api/images', { method: 'POST', headers, body: bytes })
      if (!res.ok) throw new Error(`image upload ${res.status}`)
      return res.json()
    },
    async image(name) {
      const res = await fetch(`${BASE}/images/${name}`, { headers: auth.token() ? { Authorization: 'Bearer ' + auth.token() } : {} })
      if (!res.ok) throw new Error(`image ${name}: ${res.status}`)
      return res.blob()
    },
    saveState: (s) => api('PUT', `/api/drive/sync-state?lock=${drive.holder}`, s), // also renews this tab's lock
    setTasks: (id, ops) => api('POST', `/api/sets/${id}/tasks`, ops),
    listSets: () => api('GET', '/api/sets'),
    createSet: (body) => api('POST', '/api/sets', body),
    inboxStep,
    lobbyCatalog: async () => [...(await loadCatalog()), ...planned],
  }
}

// a pass a little later (after a save: 20 s, so a burst of edits is one pass)
function schedulePass(delay = 20_000) {
  if (!drive.sync?.folderId) return
  clearTimeout(drive.timer)
  drive.timer = setTimeout(() => runPass(), delay)
}
// something changed in this notebook: Drive follows
const driveChanged = () => schedulePass()

async function runPass({ interactive = false, retried = false } = {}) {
  if (!drive.sync?.folderId) return
  if (drive.sync.disconnected && !interactive) return
  if (drive.syncing) {
    drive.again = true
    return
  }
  if (!interactive && !driveCanPass()) {
    // the browser opens the Google window only after a click
    drive.needSignIn = true
    renderDrive()
    return
  }
  drive.syncing = true
  drive.passAt = Date.now()
  renderDrive()
  let retryNow = false
  try {
    await driveToken(interactive) // first, while the click still counts for the Google window
    await flushSave()
    const sync = await loadSync()
    const pass = async () => {
      // one pass at a time across tabs, devices and the scheduled pass on the server
      const lock = await api('POST', '/api/drive/lock', { holder: drive.holder }).catch((e) => (e.status === 409 ? null : Promise.reject(e)))
      if (!lock) return { busy: true }
      try {
        // the latest state: another tab, device or the server may have synced since
        const saved = await api('GET', '/api/drive/sync-state')
        if (!saved.folderId) return { state: saved, report: null }
        if (saved.disconnected) delete saved.disconnected
        // the server leaves the syncing to an open tab while it keeps passing
        saved.lastPassBy = 'browser'
        saved.serverError = null
        return await sync.syncPass({ drive: driveClientNow(sync), desq: desqForSync(), state: saved, canRead: true })
      } finally {
        api('POST', '/api/drive/lock', { holder: drive.holder, release: true }).catch(() => {})
      }
    }
    // one pass at a time across this browser's tabs
    const r = navigator.locks ? await navigator.locks.request('desq-drive-sync', pass) : await pass()
    if (r.busy) {
      // another device or the server is syncing: try again in half a minute
      clearTimeout(drive.timer)
      drive.timer = setTimeout(() => runPass(), 30_000)
      return
    }
    drive.sync = r.state
    drive.report = r.report
    drive.error = null
    if (r.report) await afterPass(r.report)
  } catch (e) {
    if (/Drive 401/.test(e.message) && drive.connected && !retried) {
      // the access token died early: one new one from the Worker, then the pass again
      drive.token = null
      try {
        useServerToken(await api('GET', '/api/drive/token?fresh=1'))
        retryNow = true
      } catch {
        drive.connected = false
        drive.needSignIn = true
      }
    } else if (/sign in to Google Drive again|Drive 401|popup|access_denied/.test(e.message)) {
      drive.needSignIn = true
      if (/Drive 401/.test(e.message)) drive.token = null
    } else drive.error = e.message
  } finally {
    drive.syncing = false
    if (!retryNow && (drive.error || drive.needSignIn)) stopPicked(drive.error || 'sign in to Google Drive again')
    renderDrive()
    if (retryNow) setTimeout(() => runPass({ interactive, retried: true }))
    else if (drive.again) {
      drive.again = false
      schedulePass(2000)
    }
  }
}

// ---- the Inbox files picked in one go (public/inbox.js): the count while they are read, one summary that stays
const PICKED_KEY = 'desq-inbox-picked'
function keepPicked() {
  try {
    drive.picked ? sessionStorage.setItem(PICKED_KEY, JSON.stringify(drive.picked)) : sessionStorage.removeItem(PICKED_KEY)
  } catch {}
}
// the place of the task that a file repeats, as a link to it
function hereHtml(f) {
  const t = f.task && rowOf(f.task)
  const set = t && setOf(t)
  const where = set?.topic ? `${lobbyTex(topicTitle(set.lobby, set.topic))} · ${esc(Lobbies.levelShort(set.level))}` : esc(setLabel(set) || nameOf(t))
  return t ? `<span class="ib-why"><a href="#${esc(t.id)}">${where}</a></span>` : ''
}
function pickedHtml() {
  const b = drive.picked
  if (!b) return ''
  const n = Inbox.countOf(b)
  const names = (as) => b.files.filter((f) => as.includes(f.as))
  const row = (f) => `<li>${f.link ? `<a href="${esc(f.link)}" target="_blank" rel="noopener" translate="no">${esc(f.name)}</a>` : `<span translate="no">${esc(f.name)}</span>`}${f.error ? `<span class="ib-why">${esc(f.error)}</span>` : hereHtml(f)}</li>`
  const bad = names(['error'])
  const here = names(['duplicate', 'marked'])
  return `<section class="ib" id="inbox-picked" aria-label="The Inbox files you picked">
    <p class="ib-head"><b>${plural(n.total, 'Inbox file', 'Inbox files')}</b>${n.waiting ? `<span class="num">${n.done}/${n.total}</span>` : '<a href="#" data-drive="picked-ok">OK</a>'}</p>
    ${n.waiting ? `<i class="ib-bar" aria-hidden="true"><i style="transform:scaleX(${n.done / n.total})"></i></i>` : ''}
    <p class="ib-say"${n.waiting ? '' : ' role="status"'}>${esc(Inbox.sayOf(b))}</p>
    ${bad.length ? `<ul class="ib-bad">${bad.map(row).join('')}</ul>` : ''}
    ${here.length && !n.waiting ? `<details><summary>Already in your notebook</summary><ul>${here.map(row).join('')}</ul></details>` : ''}
  </section>`
}
function inboxStep(step) {
  if (!drive.picked || !Inbox.stepOf(drive.picked, step)) return
  keepPicked()
  drive.note?.step(Inbox.countOf(drive.picked).done)
  const el = $('#inbox-picked')
  if (el) el.outerHTML = pickedHtml()
}
function startPicked(picked) {
  drive.picked = Inbox.addPicked(Inbox.countOf(drive.picked).waiting ? drive.picked : null, picked)
  drive.pickedLooks = 0
  keepPicked()
  const n = Inbox.countOf(drive.picked)
  drive.note = addNote(n.total === 1 ? 'Reading 1 Inbox file…' : `Reading ${n.total} Inbox files…`, n.total)
  drive.note.step(n.done)
  renderDrive()
}
// true while the pass belongs to picked files, so that their summary is the only thing told
function settlePicked(report) {
  const b = drive.picked
  if (!b || !Inbox.countOf(b).total) return false
  const before = Inbox.countOf(b).waiting
  Inbox.settle(b, { inboxDone: drive.sync?.inboxDone, errors: report.inbox.errors, seen: report.inbox.seen, began: drive.passAt }, { last: drive.pickedLooks > 0 })
  keepPicked()
  const n = Inbox.countOf(b)
  if (n.waiting) {
    // Google's list of the folder can be a moment behind the window
    if (b.files.some((f) => !f.as && f.at <= drive.passAt)) drive.pickedLooks++
    schedulePass(4000)
  } else if (before || drive.note) {
    const note = drive.note || addNote('')
    drive.note = null
    n.error ? note.fail(Inbox.sayOf(b)) : note.done(Inbox.sayOf(b))
  }
  return before > 0
}
// the pass itself failed: what is left waits for the next one
function stopPicked(why) {
  if (!drive.note || !Inbox.countOf(drive.picked).waiting) return
  drive.note.fail(`The Inbox files could not all be read (${why})`, () => {
    startPicked([])
    runPass({ interactive: true })
  })
  drive.note = null
}

async function afterPass(report) {
  const had = report.inbox.created ? knownIds() : null
  if (report.changedTasks.length || report.inbox.created || report.conflicts.length) await loadTasks()
  if (settlePicked(report)) {
    if (had) showArrived(state.tasks.filter((t) => !had.has(t.id)).map((t) => t.id))
  } else if (had) tellArrivals(had)
  // tasks made from Inbox files get their own file in Drive
  if (report.inbox.created) schedulePass(3000)
}

// "Sync with Google Drive" asks only for drive.file. Desq cannot list the user's folders with it, so the Desq folder
// goes into My Drive; the user may move it anywhere afterwards.
async function driveSetup({ quick = false } = {}) {
  try {
    await driveToken(true)
  } catch (e) {
    drive.error = /access_denied|popup/.test(e.message) ? 'Google Drive permission not given' : e.message
    renderDrive()
    return
  }
  // where the Desq folder goes: the person picks a place in Google's own window and Desq makes its folder inside
  // it, so their files and Desq's never mix. Nothing picked (or no picker here): My Drive.
  let place = null
  if (canPick() && !quick) {
    try {
      place = (await pickFromDrive({ folders: true, title: 'Choose where the Desq folder goes (Cancel puts it in My Drive)' }))[0] || null
    } catch {
      place = null
    }
  }
  if (quick) await createSyncFolder(null, 'My Drive', { quick })
  else if (place) await createSyncFolder(place.id, place.name)
  else await createSyncFolder(null, 'My Drive', { picked: false })
}

// quick: from the first steps of an account, where nobody waits for the first sync
async function createSyncFolder(parentId, parentName, { picked = true, quick = false } = {}) {
  drive.syncing = true
  drive.error = null
  renderDrive('Setting up the Desq folder…')
  try {
    const sync = await loadSync()
    const { state: s, fellBack } = await sync.setupFolder({ drive: driveClientNow(sync), parentId })
    s.parentName = fellBack ? 'My Drive' : parentName || 'My Drive'
    await api('PUT', '/api/drive/sync-state', s)
    drive.sync = s
    if (fellBack) {
      drive.notices.push(`Google Drive did not let Desq make a folder in “${parentName}”, so the Desq folder is in My Drive. You can move it anywhere in Drive; syncing keeps working.`)
    } else if (!picked) {
      drive.notices.push('The Desq folder is in My Drive. You can move it anywhere in Drive; syncing keeps working.')
    }
  } catch (e) {
    drive.error = e.message
    return
  } finally {
    drive.syncing = false
    renderDrive()
  }
  const pass = runPass()
  if (!quick) await pass
}

const timeShort = (iso) => {
  const d = new Date(iso)
  const today = new Date().toDateString() === d.toDateString()
  return today
    ? d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`

// the official Google Drive logo, unchanged (only resized), before the sync line: Google's branding guidelines
const GDRIVE_LOGO = '<svg class="gdrive-logo" viewBox="0 0 87.3 78" width="16" height="16" aria-hidden="true"><path d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8h-27.5c0 1.55.4 3.1 1.2 4.5z" fill="#0066da"/><path d="m43.65 25-13.75-23.8c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44a9.06 9.06 0 0 0 -1.2 4.5h27.5z" fill="#00ac47"/><path d="m73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5h-27.502l5.852 11.5z" fill="#ea4335"/><path d="m43.65 25 13.75-23.8c-1.35-.8-2.9-1.2-4.5-1.2h-18.5c-1.6 0-3.15.45-4.5 1.2z" fill="#00832d"/><path d="m59.8 53h-32.3l-13.75 23.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z" fill="#2684fc"/><path d="m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3l-13.75 23.8 16.15 28h27.45c0-1.55-.4-3.1-1.2-4.5z" fill="#ffba00"/></svg>'
// the Drive state in short: the pill on Connections and the row in the sidebar
function renderDriveState(text, kind) {
  $('#drive-pill').className = `pill${kind ? ' ' + kind : ''}`
  $('#drive-pill').textContent = text
  $('#drive-mini').classList.remove('hidden')
  const m = $('#drive-mini-state')
  m.textContent = text.replace(/^Synced /, '')
  m.className = `m cst${kind === 'ok' ? ' ok' : kind === 'warn' ? ' warn' : ''}`
}
function renderDrive(msg) {
  const el = $('#drive')
  el.classList.remove('hidden')
  if (msg || drive.syncing) {
    el.innerHTML = `<div>${GDRIVE_LOGO}${esc(msg || 'Syncing…')}</div>${pickedHtml()}`
    renderDriveState('Syncing…', '')
    return
  }
  {
    const s0 = drive.sync || {}
    const trouble = drive.error || drive.needSignIn || (s0.problems || []).length || state.tasks.some((t) => t.driveConflict) || s0.serverError
    if (!s0.folderId) renderDriveState('Not set up', '')
    else if (s0.disconnected) renderDriveState('Disconnected', 'warn')
    else if (trouble) renderDriveState('Needs a look', 'warn')
    else renderDriveState(s0.lastSync ? `Synced ${timeShort(s0.lastSync)}` : 'Not synced yet', s0.lastSync ? 'ok' : '')
  }
  const s = drive.sync || {}
  const lines = []
  if (!s.folderId) {
    lines.push(`${GDRIVE_LOGO}<a href="#" data-drive="setup">Sync with Google Drive</a>`)
  } else {
    const rootProblem = (s.problems || []).find((p) => p.kind === 'root')
    if (s.disconnected) {
      lines.push(`${GDRIVE_LOGO}Google Drive · disconnected · <a href="#" data-drive="sync">Connect again</a> · <a href="${esc(folderUrl(s.folderId))}" target="_blank" rel="noopener">Open folder</a>`)
    } else if (rootProblem) {
      lines.push(`${GDRIVE_LOGO}Google Drive: <a href="${esc(rootProblem.link || folderUrl(s.folderId))}" target="_blank" rel="noopener">${esc(rootProblem.message)}</a> · <a href="#" data-drive="sync">Sync now</a> · <a href="#" data-drive="restart">Start again</a>`)
    } else {
      const off = drive.connected ? ' · <a href="#" data-drive="disconnect" title="Desq forgets its Drive permission; the Desq folder stays in your Drive">Disconnect</a>' : ''
      lines.push(`${GDRIVE_LOGO}Google Drive · ${s.lastSync ? `synced ${esc(timeShort(s.lastSync))}` : 'not synced yet'} · <a href="#" data-drive="sync">Sync now</a> · <a href="${esc(folderUrl(s.folderId))}" target="_blank" rel="noopener">Open folder</a>${off}`)
    }
    const problems = []
    const offline = state.config.driveOffline
    if (s.disconnected) {
      // nothing more to show until it is connected again
    } else if (drive.needSignIn) {
      // with lasting access set up on the server, one click gives it, and this does not come back
      problems.push(offline
        ? '<a href="#" data-drive="sync" title="Give Desq lasting Drive access once: it then also syncs every 10 minutes with no tab open">Drive: connect again</a>'
        : '<a href="#" data-drive="sync">Drive: sign in again</a>')
    }
    if (s.serverError && !s.disconnected) problems.push(`<span title="${esc(timeShort(s.serverError.at))}">Sync with no tab open failed: ${esc(s.serverError.message)}</span>`)
    const conflicts = state.tasks.filter((t) => t.driveConflict)
    if (conflicts.length) problems.push(`<a href="#" data-drive="conflict" title="${esc(conflicts.map(nameOf).join(', '))}">${plural(conflicts.length, 'conflict', 'conflicts')}</a>`)
    const unreadable = s.unreadable || []
    if (unreadable.length) {
      problems.push(`<a href="${esc(unreadable[0].link)}" target="_blank" rel="noopener" title="${esc(unreadable.map((u) => `${u.name}: ${u.error}`).join('\n'))}">${plural(unreadable.length, 'file', 'files')} unreadable</a>`)
    }
    const inboxErrors = s.inboxErrors || []
    if (inboxErrors.length) {
      problems.push(`<a href="${esc(inboxErrors[0].link)}" target="_blank" rel="noopener" title="${esc(inboxErrors.map((u) => `${u.name}: ${u.error}`).join('\n'))}">${plural(inboxErrors.length, 'Inbox file', 'Inbox files')} not read</a>`)
    }
    for (const p of (s.problems || []).filter((p) => p.kind !== 'root')) {
      problems.push(`<a href="${esc(p.link || folderUrl(s.folderId))}" target="_blank" rel="noopener">${esc(p.message)}</a>`)
    }
    if (canPick() && s.subfolders?.Inbox) problems.push('<a href="#" data-drive="pick-inbox" title="Desq reads only the Drive files it made or you picked. Pick the files you put in Desq/Inbox and they become tasks.">Inbox: pick files</a>')
    if (problems.length) lines.push(problems.join(' · '))
  }
  if (drive.error) lines.push(`Drive: ${esc(drive.error)}`)
  drive.notices.forEach((n, i) => lines.push(`${esc(n)} <a href="#" data-drive="notice-ok" data-i="${i}">OK</a>`))
  el.innerHTML = lines.map((l) => `<div>${l}</div>`).join('') + pickedHtml()
}

const folderUrl = (id) => `https://drive.google.com/drive/folders/${id}`

// the banner on a task that was edited in Drive and in Desq between two passes
function renderConflict() {
  const el = $('#drive-conflict')
  const c = state.current?.driveConflict
  el.classList.toggle('hidden', !c)
  if (!c) return
  el.innerHTML = `Edited in Drive and in Desq at the same time; the Drive version was saved as a copy <a href="https://drive.google.com/file/d/${esc(c.fileId)}/view" target="_blank" rel="noopener">Open the Drive copy</a> <button class="btn small" id="conflict-dismiss">Dismiss</button>`
  $('#conflict-dismiss').onclick = async () => {
    const t = state.current
    try {
      await api('PUT', `/api/tasks/${t.id}/drive-conflict`, null)
      delete t.driveConflict
      const row = state.tasks.find((x) => x.id === t.id)
      if (row) delete row.driveConflict
      renderConflict()
      renderDrive()
    } catch (e) {
      el.insertAdjacentText('beforeend', ' ' + e.message)
    }
  }
}

async function driveInit() {
  const s = await api('GET', '/api/drive/sync-state').catch(() => ({}))
  drive.sync = s
  drive.connected = Boolean(state.config.driveOffline && state.config.driveConnected)
  try {
    const kept = JSON.parse(sessionStorage.getItem(PICKED_KEY) || 'null') // a reload while they were read
    if (Array.isArray(kept?.files)) drive.picked = kept
  } catch {}
  renderDrive()
  // ready before the first click: the browser lets the Google window open only right after a click
  loadGsi().catch(() => {})
  // set up: a first pass (without a valid Google permission it only shows "Drive: sign in again")
  if (s.folderId) runPass()
  $('#drive').addEventListener('click', async (e) => {
    const a = e.target.closest('a[data-drive]')
    if (!a) return
    e.preventDefault()
    const what = a.dataset.drive
    if (what === 'setup') driveSetup()
    else if (what === 'sync') runPass({ interactive: true })
    else if (what === 'disconnect') {
      if (!confirm('Disconnect Google Drive? Desq stops syncing and forgets its Drive permission. The Desq folder and its files stay in your Drive, and your tasks stay in Desq.')) return
      try {
        await api('POST', '/api/drive/disconnect')
        drive.connected = false
        drive.token = null
        drive.tokenUntil = 0
        state.config.driveConnected = false
        drive.sync = { ...(await api('GET', '/api/drive/sync-state')), disconnected: true }
        await api('PUT', '/api/drive/sync-state', drive.sync)
      } catch (err) {
        drive.error = err.message
      }
      renderDrive()
    }
    else if (what === 'pick-inbox') {
      try {
        const picked = await pickFromDrive({ parent: drive.sync?.subfolders?.Inbox, title: 'Pick the Inbox files to make tasks from', max: INBOX_PICK })
        if (!picked.length) return
        startPicked(picked)
        runPass()
      } catch (err) {
        drive.error = err.message
        renderDrive()
      }
    } else if (what === 'conflict') {
      const t = state.tasks.find((x) => x.driveConflict)
      if (t) openTask(t.id)
    } else if (what === 'restart') {
      if (!confirm('Make a new Desq folder in Google Drive and fill it again? The old folder is left as it is.')) return
      const keep = { inboxDone: drive.sync?.inboxDone || {} }
      await api('PUT', '/api/drive/sync-state', keep)
      drive.sync = keep
      driveSetup()
    } else if (what === 'picked-ok') {
      drive.picked = null
      keepPicked()
      renderDrive()
    } else if (what === 'notice-ok') {
      drive.notices.splice(Number(a.dataset.i), 1)
      renderDrive()
    }
  })
  // keep syncing quietly every 5 minutes: while the Google permission is valid (about an hour), or always when the
  // Worker keeps a lasting one (then it also syncs every 10 minutes with no tab open)
  setInterval(() => {
    if (drive.sync?.folderId && driveCanPass()) runPass()
  }, 5 * 60 * 1000)
  // back to a tab that slept (a closed laptop): the server may have synced meanwhile, so the open task is refreshed
  // before it is typed in, and a pass follows
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible') return
    await freshenOpen()
    const last = drive.sync?.lastSync ? Date.parse(drive.sync.lastSync) : 0
    if (drive.sync?.folderId && driveCanPass() && Date.now() - last > 2 * 60 * 1000) runPass()
  })
  // the tab closes: the server's next scheduled pass need not wait for this tab's 7 quiet minutes
  window.addEventListener('pagehide', () => {
    if (!drive.connected || !drive.sync?.folderId) return
    const headers = auth.token() ? { Authorization: 'Bearer ' + auth.token() } : {}
    fetch(BASE + '/api/drive/tab-closed', { method: 'POST', keepalive: true, headers }).catch(() => {})
  })
}

// ---------------------------------------------------------------- Open from Drive (signed in, cloud version)
// The user picks files in Google's own window, which opens those files only to Desq; Claude splits them into tasks.
// Needs the Picker key (config.pickerKey).
const READABLE = {
  'application/pdf': 'pdf',
  'application/vnd.google-apps.document': 'gdoc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'image/png': 'image',
  'image/jpeg': 'image',
  'image/gif': 'image',
  'image/webp': 'image',
}
const FOLDER = 'application/vnd.google-apps.folder'
const isTextFile = (f) => /^text\//.test(f.mimeType) || /\.(txt|md|tex|csv)$/i.test(f.name)
const fileKind = (f) => (f.mimeType === FOLDER ? 'folder' : READABLE[f.mimeType] || (isTextFile(f) ? 'text' : null))
const browser = { files: {}, busy: false }
const canPick = () => Boolean(state.config?.pickerKey && state.config?.googleClientId)

let pickerLoading = null
function loadPicker() {
  if (window.google?.picker) return Promise.resolve()
  if (pickerLoading) return pickerLoading
  return (pickerLoading = new Promise((resolve, reject) => {
    const fail = () => {
      pickerLoading = null
      reject(new Error('Could not load Google\'s file window'))
    }
    const sc = document.createElement('script')
    sc.src = 'https://apis.google.com/js/api.js'
    sc.onload = () => window.gapi.load('picker', { callback: resolve, onerror: fail, timeout: 15000, ontimeout: fail })
    sc.onerror = fail
    document.head.appendChild(sc)
  }))
}

// Google's file window. Resolves with the files picked ([] when it is closed): { id, name, mimeType, webViewLink, size }.
// parent: a folder to open in (the Desq Inbox).
const INBOX_PICK = 1000
async function pickFromDrive({ parent = null, title = '', folders = false, max = 20 } = {}) {
  if (!canPick()) throw new Error('picking files from Google Drive is not set up on this server')
  await driveToken(true)
  await loadPicker()
  return new Promise((resolve) => {
    const P = window.google.picker
    // folders: one folder is chosen (a place to put things in); otherwise files
    const view = folders
      ? new P.DocsView(P.ViewId.FOLDERS).setIncludeFolders(true).setSelectFolderEnabled(true).setMimeTypes('application/vnd.google-apps.folder').setMode(P.DocsViewMode.LIST)
      : new P.DocsView(P.ViewId.DOCS).setIncludeFolders(true).setMode(P.DocsViewMode.LIST)
    if (parent) view.setParent(parent)
    const b = new P.PickerBuilder()
      .setAppId(String(state.config.googleClientId).split('-')[0]) // the project number: the picked files open for this app
      .setDeveloperKey(state.config.pickerKey)
      .setOAuthToken(drive.token)
      .setOrigin(location.origin)
      .addView(view)
    if (!folders) b.enableFeature(P.Feature.MULTISELECT_ENABLED).setMaxItems(max)
    if (title) b.setTitle(title)
    b.setCallback((d) => {
      if (d.action === P.Action.PICKED) resolve((d.docs || []).map((x) => ({ id: String(x.id), name: String(x.name || 'Untitled'), mimeType: String(x.mimeType || ''), webViewLink: String(x.url || ''), size: x.sizeBytes })))
      else if (d.action === P.Action.CANCEL) resolve([])
    })
      .build()
      .setVisible(true)
  })
}

async function openDriveBrowser() {
  let picked
  try {
    picked = await pickFromDrive({ title: 'Pick study files to make tasks from' })
  } catch (e) {
    $('#drive-browser').classList.remove('hidden')
    renderBrowser()
    setBrowserStatus(`Google Drive: ${esc(e.message)}`)
    return
  }
  if (!picked.length && !Object.keys(browser.files).length) return
  for (const f of picked) browser.files[f.id] = f
  $('#drive-browser').classList.remove('hidden')
  renderBrowser()
  setBrowserStatus('')
}

function closeDriveBrowser() {
  $('#drive-browser').classList.add('hidden')
}

function setBrowserStatus(msg) {
  $('#drive-status').innerHTML = msg || ''
}

// the files picked so far, each with its button
function renderBrowser() {
  const imported = {}
  for (const t of state.tasks) if (t.driveFileId) imported[t.driveFileId] = (imported[t.driveFileId] || 0) + 1
  const pending = pendingDriveFiles()
  $('#drive-list').innerHTML =
    Object.values(browser.files)
      .filter((f) => fileKind(f) !== 'folder')
      .map((f) => {
        const kind = fileKind(f)
        const n = imported[f.id]
        return `<li class="d-file ${kind ? '' : 'd-off'}" data-file="${esc(f.id)}">
          <span class="d-icon">${{ pdf: 'PDF', image: 'IMG', gdoc: 'DOC', docx: 'DOC', text: 'TXT' }[kind] || ''}</span>
          <span class="d-name">${esc(f.name)}</span>
          ${n ? `<span class="d-done">${n} ${n === 1 ? 'task' : 'tasks'} in Desq</span>` : ''}
          ${kind ? `<button class="btn small" data-import="${esc(f.id)}">${n ? 'Check for new tasks' : 'Make tasks'}</button>` : '<span class="muted small">not readable</span>'}
        </li>`
      })
      .join('') +
    `<li class="d-more">${pending.length > 1 ? `<button type="button" class="btn small primary" data-import-all>Make tasks from all ${pending.length} files</button>` : ''}<button type="button" class="btn small" data-pick-more>Pick more files…</button></li>`
  $('#drive-newset-label').textContent = pending.length > 1 ? 'Put the new tasks in a new set (one set for all the files when you make them all at once)' : 'Put the new tasks in a new set, named after the file'
}

const toBase64 = (buf) => {
  const u8 = new Uint8Array(buf)
  let s = ''
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000))
  return btoa(s)
}

// the text of word/document.xml inside a .docx (a zip file), without any library
async function docxText(buf) {
  const dv = new DataView(buf)
  const u8 = new Uint8Array(buf)
  let eocd = -1
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new Error('not a .docx file')
  let p = dv.getUint32(eocd + 16, true)
  const n = dv.getUint16(eocd + 10, true)
  for (let k = 0; k < n; k++) {
    const method = dv.getUint16(p + 10, true)
    const csize = dv.getUint32(p + 20, true)
    const nameLen = dv.getUint16(p + 28, true)
    const extraLen = dv.getUint16(p + 30, true)
    const commentLen = dv.getUint16(p + 32, true)
    const local = dv.getUint32(p + 42, true)
    const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nameLen))
    if (name === 'word/document.xml') {
      const start = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true)
      const data = u8.subarray(start, start + csize)
      const xml = method === 0
        ? new TextDecoder().decode(data)
        : await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text()
      return xml
        .replace(/<\/w:p>/g, '\n')
        .replace(/<w:tab\/>/g, '\t')
        .replace(/<w:br\/>/g, '\n')
        .replace(/<[^>]+>/g, '')
        .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
    }
    p += 46 + nameLen + extraLen + commentLen
  }
  throw new Error('no text found in the .docx')
}

// the request body for one picked file: its content read from Drive
async function driveImportBody(f) {
  const kind = fileKind(f)
  await driveToken(false)
  const body = { file: { id: f.id, name: f.name, mimeType: f.mimeType, link: f.webViewLink } }
  if (kind === 'gdoc') {
    const res = await fetch(`${DRIVE_API}/files/${f.id}/export?mimeType=text/plain`, { headers: { Authorization: `Bearer ${drive.token}` } })
    if (!res.ok) throw new Error(`Drive ${res.status}`)
    body.text = await res.text()
  } else {
    const res = await fetch(`${DRIVE_API}/files/${f.id}?alt=media`, { headers: { Authorization: `Bearer ${drive.token}` } })
    if (!res.ok) throw new Error(`Drive ${res.status}`)
    const buf = await res.arrayBuffer()
    if (kind === 'pdf') body.pdf = toBase64(buf)
    else if (kind === 'image') body.image = { mediaType: f.mimeType, data: toBase64(buf) }
    else if (kind === 'docx') body.text = await docxText(buf)
    else body.text = new TextDecoder().decode(buf)
  }
  return body
}

const lockBrowser = (on) => document.querySelectorAll('#drive-list button, #drive-newset').forEach((b) => (b.disabled = on))

async function importDriveFile(id) {
  const f = browser.files?.[id]
  if (!f || browser.busy) return
  if (Number(f.size) > 30 * 1024 * 1024) return setBrowserStatus('This file is too large (over 30 MB).')
  browser.busy = true
  lockBrowser(true)
  setBrowserStatus(`Reading “${esc(f.name)}”…`)
  try {
    const body = { ...(await driveImportBody(f)), newSet: $('#drive-newset').checked }
    setBrowserStatus(`Finding the tasks in “${esc(f.name)}”… (this can take a minute)`)
    const r = await api('POST', '/api/drive-import', body)
    await loadTasks()
    driveChanged()
    if (!r.found) setBrowserStatus(`No tasks found in “${esc(f.name)}”.`)
    else if (!r.created.length) setBrowserStatus(`All ${r.found} tasks of “${esc(f.name)}” are already in Desq.`)
    const made = () =>
      `Made ${r.created.length} ${r.created.length === 1 ? 'task' : 'tasks'} from “${esc(f.name)}”${r.set ? ` in the new set “${esc(r.set.title)}”` : ''}${r.skipped ? ` (${r.skipped} already in Desq)` : ''}. ` +
      (r.set ? `<a href="#" data-open-set="${esc(r.set.id)}">Open the set</a>` : `<a href="#" data-open="${esc(r.created[0].id)}">Open the first one</a>`)
    if (r.created.length) setBrowserStatus(made())
    renderBrowser()
  } catch (e) {
    setBrowserStatus(`Could not make tasks from “${esc(f.name)}”: ${esc(e.message)}`)
    lockBrowser(false)
  } finally {
    browser.busy = false
  }
}

// the files of the dialog that have no tasks in Desq yet and can be read
function pendingDriveFiles() {
  const imported = new Set(state.tasks.map((t) => t.driveFileId).filter(Boolean))
  return Object.values(browser.files).filter((f) => fileKind(f) && fileKind(f) !== 'folder' && !imported.has(f.id) && !(Number(f.size) > 30 * 1024 * 1024))
}

// "Make tasks from all": every pending file in turn, in one set when the box is ticked
async function importAllDriveFiles() {
  const files = pendingDriveFiles()
  if (!files.length || browser.busy) return
  browser.busy = true
  lockBrowser(true)
  const inSet = $('#drive-newset').checked
  const setTitle = Sets.batchSetTitle(files.map((f) => f.name))
  let set = null
  let made = 0
  let skipped = 0
  const failed = []
  try {
    for (const [i, f] of files.entries()) {
      setBrowserStatus(`Finding the tasks in file ${i + 1} of ${files.length}, “${esc(f.name)}”… (this can take a minute a file)`)
      try {
        const body = { ...(await driveImportBody(f)), ...(inSet ? (set ? { addToSet: set.id } : { newSet: true, setTitle }) : {}) }
        const r = await api('POST', '/api/drive-import', body)
        made += r.created.length
        skipped += r.skipped || 0
        if (r.set) set = r.set
      } catch (e) {
        failed.push(`“${esc(f.name)}”: ${esc(e.message)}`)
        if (/limit/i.test(e.message)) break // the daily limit: the rest would fail the same way
      }
    }
    await loadTasks()
    driveChanged()
    renderBrowser()
    const open = set ? ` <a href="#" data-open-set="${esc(set.id)}">Open the set</a>` : ''
    const head = made
      ? `Made ${plural(made, 'task', 'tasks')} from ${plural(files.length - failed.length, 'file', 'files')}${set ? ` in the new set “${esc(set.title)}”` : ''}${skipped ? ` (${skipped} already in Desq)` : ''}.${open}`
      : failed.length ? '' : 'No new tasks found in these files.'
    setBrowserStatus([head, failed.length ? `Could not read ${failed.join('; ')}.` : ''].filter(Boolean).join(' '))
  } finally {
    browser.busy = false
    lockBrowser(false)
  }
}

function bindDriveBrowser() {
  // without the Picker key there is no way to open a file the user chooses: the button stays away
  $('#drive-open').classList.toggle('hidden', !canPick())
  $('#drive-open').onclick = () => openDriveBrowser()
  // Claude as a connector, where the server offers it. The first press opens Claude's own window with Desq's address
  // filled in; once connected it leads to Connections.
  $('#claude-connect').classList.toggle('hidden', !state.config?.connector)
  $('#claude-connect').onclick = () => {
    if (claudeApps().length) return openConnections()
    const q = new URLSearchParams({ modal: 'add-custom-connector', connectorName: 'Desq', connectorUrl: location.origin + '/mcp' })
    window.open('https://claude.ai/customize/connectors?' + q, '_blank', 'noopener')
  }
  $('#drive-close').onclick = closeDriveBrowser
  $('#drive-browser').addEventListener('click', async (e) => {
    if (e.target.id === 'drive-browser') return closeDriveBrowser()
    const imp = e.target.closest('[data-import]')
    const open = e.target.closest('[data-open]')
    if (e.target.closest('[data-pick-more]')) {
      closeDriveBrowser() // Google's window opens on top of the page, not of this dialog
      openDriveBrowser()
    } else if (e.target.closest('[data-import-all]')) {
      importAllDriveFiles()
    } else if (imp) {
      importDriveFile(imp.dataset.import)
    } else if (open) {
      e.preventDefault()
      closeDriveBrowser()
      openTask(open.dataset.open)
    } else if (e.target.closest('[data-open-set]')) {
      e.preventDefault()
      closeDriveBrowser()
      openSetView(e.target.closest('[data-open-set]').dataset.openSet)
    }
  })
}

init().catch((e) => {
  window.desqOpened?.()
  throw e
})
