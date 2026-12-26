// Building one's own AI in the chat of Desq AI: choosing Ada or Alan, the first talk in which it asks a few things,
// the quick test, and the page that shows what it knows. What is asked and said here is written out: no model is
// called and nothing is sent but the answers themselves, saved with the account (public/own-ai.js).
//
// A page of the window is drawn into d.page, the talk into the chat's own log. The talk is not one of the
// conversations: it is gone when the page is loaded again, and "What Ada knows" has the answers.
import { WHO, TEST, TEST_LENGTH, LEVELS, nextInTest, levelOf, cleanAi, cleanName, NAME_MAX, STUDY_MAX, countryName, countryOfZone, studiesIn, shakyIn, understand, isQuestion, DUNNO, RECAP } from './own-ai.js'
import { COURSES, courseOf } from './courses.js'
import { faceHtml } from './faces.js'
import { t } from './i18n.js'

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const TICK = '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8.5 3 3 6-7"/></svg>'
const put = (s, ...v) => v.reduce((out, x, i) => out.replaceAll(`{${i}}`, x), t(s))
const make = (html) => {
  const d = document.createElement('div')
  d.innerHTML = html
  return d.firstElementChild
}

// ---------------------------------------------------------------- choosing, in the chat and in sign-up (account.js)
const SAYS = {
  ada: ['“Let’s set it moving and see what happens.”', 'A drop with no weight. One push and it wobbles.'],
  alan: ['“There’s a pattern in here. Let’s find it.”', 'One more side each time. Never stop, and it’s a circle.'],
}
export const saying = (who) => (who ? `<b>${t(SAYS[who][0])}</b><small>${t(SAYS[who][1])}</small>` : t('Press one of them.'))
export const stageHtml = (name, who) => `<div class="own-stage" role="radiogroup" aria-label="${t('Choose your AI')}">${Object.keys(WHO).map((k) => `<label class="${k}"><input type="radio" name="${name}" value="${k}" aria-label="${WHO[k].name}, ${t(WHO[k].of)}" ${who === k ? 'checked' : ''}>${faceHtml(k)}<b translate="no">${WHO[k].name}</b><small>${t(WHO[k].of)}</small></label>`).join('')}</div>
  <div class="own-saying${who ? '' : ' dim'}" aria-live="polite">${saying(who)}</div>`
export const goLabel = (who) => (who ? put('Continue with {0}', WHO[who].name) : t('Choose Ada or Alan'))
// another one was pressed: its words take the place of the others
export function sayNow(box, who, still) {
  const s = box.querySelector('.own-saying')
  s.innerHTML = saying(who)
  s.classList.remove('dim')
  if (!still) s.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 350, easing: 'ease-out' })
}
// the chosen face goes from where it was pressed to where it lives from now on
export function flyFace(who, from, to, still) {
  if (still || !from?.width || !to) return
  const b = to.getBoundingClientRect()
  if (!b.width) return
  const n = make(`<span class="own-fly">${faceHtml(who)}</span>`)
  Object.assign(n.style, { left: `${b.left}px`, top: `${b.top}px`, width: `${b.width}px`, height: `${b.width}px` })
  document.body.append(n)
  to.style.opacity = 0
  const x = from.left + from.width / 2 - b.left - b.width / 2
  const y = from.top + from.height / 2 - b.top - b.height / 2
  n.animate([{ transform: `translate(${x}px, ${y}px) scale(${from.width / b.width})` }, { transform: 'none' }], { duration: 760, easing: 'cubic-bezier(0.3, 0.9, 0.25, 1)' }).finished.catch(() => {}).finally(() => {
    n.remove()
    to.style.opacity = ''
  })
}

// ---------------------------------------------------------------- the talk and the pages
// d: { page, log, get() -> the AI or null, set(ai), about() -> { national, long, teacher, course, recap, shown(id) }, course(id, RECAP or ''),
//      national(on), lang(), still(), bottom(), show(which page or ''), clear(), changed() }
export function createOwn(d) {
  let pick = ''
  let at = '' // the question that waits for an answer
  let left = [] // the questions after it
  let of = 0 // how many there are in this talk; 0 when only one thing is changed
  let speaking = false
  let asked = 0 // how many times it said that it did not understand this question
  let run = 0 // a talk that was left behind says nothing more
  const ai = () => d.get()
  const save = (change) => d.set(cleanAi({ ...ai(), ...change }))
  // each says some things in their own way
  const either = (ada, alan) => t(ai().who === 'alan' ? alan : ada)
  const wait = (ms, f) => {
    const mine = run
    setTimeout(() => mine === run && f(), d.still() ? Math.min(ms, 60) : ms)
  }

  // ------------------------------------------------ what stands in the chat
  let box = null
  const talking = () => Boolean(box?.isConnected)
  const text = (s) => make(`<p class="tu-card tu-text">${esc(s)}</p>`)
  const chip = (label, attrs = '', cls = '') => `<button type="button" class="tu-chip${cls}" ${attrs}><span>${esc(label)}</span></button>`
  // [label, the answer it stands for]; the label is what the student is seen to say
  const next = (list, skip = true) => make(`<div class="tu-next">${list.map(([label, a, fixed]) => chip(label, `data-own="say" data-a="${esc(a)}"${fixed ? ' translate="no"' : ''}`)).join('')}${skip ? chip(t('Skip'), 'data-own="skip"', ' quiet') : ''}</div>`)
  const NR = () => ({ known: 1, course: 1, which: 1, guess: 1, place: 1, study: 2, focus: 2, lean: of - 1, test: of })[at]
  function ask(s) {
    const n = make(`<div class="tu-card tu-question"><p>${esc(s)}</p></div>`)
    if (of) n.prepend(make(`<small class="own-nr">${put('Question {0} of {1}', NR(), of)}</small>`))
    return n
  }
  const said = (s) => {
    const n = make('<div class="tu-me" translate="no"></div>')
    n.textContent = s
    box.append(n)
  }
  function says(nodes, ms = 850) {
    for (const n of box.querySelectorAll('.tu-next')) n.remove()
    speaking = true
    const w = make(`<div class="tu-wait"><span class="tu-face own">${faceHtml(ai().who)}</span></div>`)
    box.append(w)
    d.bottom()
    wait(ms, () => {
      w.remove()
      speaking = false
      const r = make('<div class="tu-reply live"></div>')
      nodes.filter(Boolean).forEach((n, i) => {
        n.style.animationDelay = `${i * 140}ms`
        r.append(n)
      })
      box.append(r)
      d.bottom()
    })
  }
  function open() {
    run++
    speaking = false
    at = ''
    left = []
    of = 0
    d.show('')
    d.clear()
    box = make('<div class="own-talk"></div>')
    d.log.replaceChildren(box)
  }

  // ------------------------------------------------ the questions
  const shown = () => COURSES.filter((c) => d.about().shown(c.id))
  const mine = () => shown().map((c) => c.id)
  const courseSays = (id) => {
    const c = courseOf(id)
    return `${c.id}, ${(d.lang() === 'fi' ? c.fi : c.en).replace(/^\p{Lu}(?!\p{Lu}|D)/u, (x) => x.toLowerCase())}.`
  }
  const guess = () => {
    const code = countryOfZone(Intl.DateTimeFormat().resolvedOptions().timeZone)
    return code === 'FI' ? '' : code
  }
  // the country as it stands in "Are you in …?": Finnish asks with the name as it is ("Onko maa …?")
  const nameOf = (code) => countryName(code, d.lang())
  const Q = {
    known: () => {
      const { long, course, recap } = d.about()
      if (recap) return [ask(t('I see you’ve done all the courses and are recapping for the finals. Is that right?')), next([[t('Yes'), 'yes'], [t('I’m on one course'), 'one'], [t('I don’t study in Finland'), 'abroad']])]
      return [ask(put(long ? 'I see you’re doing long maths in a Finnish high school, and you’re on {0} now. Is that right?' : 'I see you’re in a Finnish high school, and you’re on {0} now. Is that right?', course)),
        next([[t('Yes'), 'yes'], [t('I’m on another course'), 'one'], [t('I’ve done them all, recapping for the finals'), RECAP], [t('I don’t study in Finland'), 'abroad']])]
    },
    course: () => [ask(t('Where are you in your courses?')), next([[t('I’m on one course'), 'one'], [t('I’ve done them all, recapping for the finals'), RECAP], [t('Not started yet'), 'none'], [t('I don’t study in Finland'), 'abroad']])],
    which: () => {
      const list = mine()
      return [ask(t('Which course are you on now?')), next([...list.slice(0, 5).map((id) => [id, id, true]), ...(list.length > 5 ? [[t('Another course'), 'more']] : [])])]
    },
    focus: () => [ask(t('What feels shakiest right now?')), next([...shakyIn(shown()).map((s) => [t(s), s]), [t('I’m not sure'), 'unsure']])],
    guess: () => [ask(put('Where do you study? Is it {0}?', nameOf(guess()))), next([[put('Yes, {0}', nameOf(guess())), 'yes'], [t('No, somewhere else'), 'no']])],
    place: () => [ask(t('Which country do you study in?')), next(['FI', 'SE', 'EE', 'GB', 'US'].map((c) => [nameOf(c), c, true]))],
    study: () => [ask(t('What are you studying there?')), next(studiesIn(ai().place).map((s) => [t(s), s]))],
    lean: () => [ask(t('Which do you enjoy more, maths or physics?')), next([[t('Maths'), 'maths'], [t('Physics'), 'physics'], [t('Both'), 'both']])],
    test: () => [ask(t('Do you want a quick test, so I explain things at your level? It’s five questions and takes about a minute.')), next([[t('Start the test'), 'go'], [t('I’ll choose my level'), 'self']])],
  }
  function put1(k, lead) {
    at = k
    asked = 0
    says([lead && text(lead), ...Q[k]()])
  }
  const step = (lead) => (left.length ? put1(left.shift(), lead) : done(lead))
  function first() {
    const { national, course, recap, teacher } = d.about()
    left = ['lean', 'test']
    of = 3
    if (teacher || (national && !mine().length)) {
      of = 2
      return left.shift()
    }
    if (national) {
      if (recap) of = 4
      return course || recap ? 'known' : 'course'
    }
    of = 4
    return guess() ? 'guess' : 'place'
  }
  // from: where the face was pressed. again: they know each other, or the student changed the face
  function begin(from = null) {
    open()
    const k = first()
    const pic = make(`<span class="own-big">${faceHtml(ai().who)}</span>`)
    box.append(pic)
    put1(k, put('I’m {0}, your AI. A few quick questions, and then we start.', ai().name))
    flyFace(ai().who, from, pic, d.still())
  }

  // it did not understand: it says so and shows the choices once more, and the second time it goes on without
  function unclear(k) {
    if (asked++) return step(t('All right, we’ll go on without that.'))
    if (k === 'known' || k === 'which') at = 'course'
    says([text(t('I didn’t quite get that. Which of these is closest?')), ...Q[at]().slice(1)])
  }
  // v: what was said, a: the answer a button stands for, or that the words were understood as
  function answer(v, a = '') {
    if (speaking || !at) return
    const k = at
    if (a === 'more') // the other courses take the place of the first ones; nothing was said yet
      return box.querySelector('.tu-next').replaceWith(next(mine().map((id) => [id, id, true])))
    said(v)
    a ||= understand(k, v, shown())
    if (k === 'known' || k === 'course' || k === 'which') {
      if (a === 'abroad') {
        of &&= 4
        d.course('')
        d.national(false)
        return put1('place')
      }
      if (courseOf(a)) {
        of &&= 3
        d.course(a)
        return step(courseSays(a))
      }
      const { recap } = d.about()
      if (a === RECAP || (a === 'yes' && recap)) {
        of &&= 4
        d.course(RECAP)
        return put1('focus', t('Good, then every course is open to us. We look for the gaps and start there.'))
      }
      if (a === 'yes') return step(either('Good. Then I know where to start.', 'Good. There’s a nice pattern in that one.'))
      if (a === 'one' || a === 'none') {
        // what it thought until now is not so
        of &&= 3
        d.course('')
        return a === 'one' ? put1('which') : step(t('Then we start from the beginning.'))
      }
      return unclear(k)
    }
    if (k === 'focus') {
      if (a === 'unsure' || DUNNO.test(v.toLowerCase())) {
        save({ focus: '' })
        return step(t('Then we find out together.'))
      }
      save({ focus: a || v })
      return step(t('Got it. We start there.'))
    }
    if (k === 'guess' && a === 'no') return put1('place')
    if (k === 'guess' || k === 'place') {
      const code = a === 'yes' ? guess() : a
      if (code === 'FI') {
        save({ place: '', study: '' })
        d.national(true)
        of &&= mine().length ? 3 : 2
        return mine().length ? put1('course') : step()
      }
      save({ place: code, study: '' })
      if (d.about().national) d.national(false)
      of &&= 4
      return put1('study', code ? '' : t('I don’t know that country by name, but we can go on.'))
    }
    if (k === 'study') {
      save({ study: a || v })
      return step(t('Got it.'))
    }
    if (k === 'lean') {
      if (!a) return unclear(k)
      save({ lean: a === 'neither' ? '' : a })
      if (a === 'neither') return step(either('Fair enough. Maybe something here will surprise you.', 'Fair enough. We’ll keep it short and clear, then.'))
      return step(a === 'physics' ? either('Same here. Let’s make things move.', 'Good. There are patterns in that too.') : a === 'maths' ? either('Good. Then we make the maths move.', 'Same here. We’ll look for patterns.') : t('Good. Both, then.'))
    }
    if (!a) return unclear(k)
    return a === 'self' ? level(ai().level || 2, t('Choose how I explain things to you.')) : test()
  }
  function skip() {
    if (speaking) return
    said(t('Skip'))
    left = []
    done()
  }

  // ------------------------------------------------ the quick test, and how it explains
  function test() {
    at = ''
    const card = make(`<div class="tu-card own-test"><div class="own-bars" role="img">${'<i></i>'.repeat(TEST_LENGTH)}</div><div class="own-q"></div></div>`)
    const right = []
    const wrong = []
    const q = card.querySelector('.own-q')
    const draw = (i) => {
      const [question, choices, good] = TEST[i]
      const n = right.length + wrong.length
      card.querySelector('.own-bars').setAttribute('aria-label', put('Question {0} of {1}', n + 1, TEST_LENGTH))
      q.innerHTML = `<p tabindex="-1">${esc(t(question))}</p><div class="own-opts">${choices.map((c, k) => `<button type="button" data-k="${k}"${/[a-z]{3}/i.test(c) ? '' : ' translate="no"'}><span>${esc(t(c))}</span></button>`).join('')}<button type="button" class="dk" data-k="-1"><span>${t('I don’t know yet')}</span></button></div>`
      const opts = q.querySelector('.own-opts')
      opts.addEventListener('click', (e) => {
        const b = e.target.closest('button')
        if (!b || b.disabled) return
        const ok = Number(b.dataset.k) === good
        ;(ok ? right : wrong).push(i)
        b.classList.add('me')
        if (ok) {
          b.classList.add('good')
          b.insertAdjacentHTML('beforeend', TICK)
        }
        opts.classList.add('said')
        for (const x of opts.children) x.disabled = true
        card.querySelectorAll('.own-bars i')[n].classList.add('on')
        const to = nextInTest(i, ok, right, wrong)
        wait(ok ? 620 : 420, () => {
          if (!to) return end()
          draw(to)
          q.querySelector('p').focus({ preventScroll: true })
        })
      })
      d.bottom()
    }
    const end = () => {
      for (const i of card.querySelectorAll('.own-bars i')) i.classList.add('on')
      q.innerHTML = `<p>${t('That was all.')}</p>`
      const n = levelOf(right, wrong)
      level(n, `${t(['Thanks. I’ll build things up from the start.', 'Thanks. You know the basics, so I’ll go one step at a time.', 'Thanks. You know this well, so I’ll skip the small steps.', 'Thanks. You know this very well, so I’ll be rigorous.'][n - 1])} ${t('Move it if that’s wrong.')}`)
    }
    draw(d.about().recap || /[5-9]$|1\d$/.test(d.about().course || '') ? 4 : 3)
    says([card])
  }
  function level(value, lead) {
    at = ''
    const card = make(`<div class="tu-card own-level"><h3></h3><small></small><input type="range" min="1" max="4" step="1" value="${value}" aria-label="${t('How I explain')}"><div class="own-ends"><span>${t('Everyday')}</span><span>${t('Rigorous')}</span></div><div class="own-sample"><small>${t('“What is a function?”')}</small><span></span></div><button type="button" class="own-go">${t('Explain like this')}</button></div>`)
    const range = card.querySelector('input')
    const draw = () => {
      const [name, sub, sample] = LEVELS[range.value]
      range.style.setProperty('--v', range.value)
      range.setAttribute('aria-valuetext', t(name))
      card.querySelector('h3').textContent = t(name)
      card.querySelector('small').textContent = t(sub)
      const s = card.querySelector('.own-sample span')
      s.textContent = t(sample)
      for (const a of s.getAnimations()) a.cancel()
      if (!d.still()) s.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: 'ease-out' })
    }
    range.addEventListener('input', draw)
    draw()
    card.querySelector('.own-go').addEventListener('click', (e) => {
      if (speaking) return
      save({ level: Number(range.value) })
      range.disabled = true
      e.currentTarget.remove()
      step()
    })
    says([text(lead), card])
  }
  function done(lead) {
    const whole = of
    at = ''
    of = 0
    const has = facts().length
    const go = d.about()
    says([
      text(lead || t(!has ? 'All right. Ask me anything.' : whole ? 'That’s all. Now I know where to start.' : 'Done.')),
      has ? make(`<div class="tu-card own-knows"><h3>${t('What I know about you')}</h3>${factsHtml()}</div>`) : null,
      has && whole ? text(t('You can change these any time from my logo.')) : null,
      // from here on it is the tutor itself that answers
      make(`<div class="tu-next">${(go.recap ? [t('What should I recap first?'), t('Plan me a session')] : [go.course && go.national ? put('I’m on {0}', go.course) : t('Plan me a session'), t('Show me around Desq')]).concat(t('What do you like?')).map((s) => chip(s, `data-tu="say" data-say="${esc(s)}"`)).join('')}</div>`),
    ], 1000)
    d.changed()
  }

  // ------------------------------------------------ the pages
  function facts() {
    const a = ai()
    const { national, long, course, recap, teacher } = d.about()
    const out = []
    if (teacher) out.push(['', t('You are'), t('A teacher')])
    else if (national) out.push(['place', t('Where you study'), t(long ? 'Finnish high school, long maths' : 'Finnish high school')])
    else if (a.place) out.push(['place', t('Where you study'), nameOf(a.place)])
    if (!teacher && national && course) out.push(['course', t('What you are on'), courseSays(course).slice(0, -1)])
    if (!teacher && recap) out.push(['course', t('What you are on'), t('All courses done, recapping for the finals')])
    if (!teacher && recap && a.focus) out.push(['focus', t('What feels shakiest'), t(a.focus)])
    if (!teacher && !national && a.study) out.push(['study', t('What you are on'), t(a.study)])
    if (a.lean) out.push(['lean', t('What you enjoy more'), t({ maths: 'Maths', physics: 'Physics', both: 'Both the same' }[a.lean])])
    if (a.level) out.push(['test', t('How I explain'), t(LEVELS[a.level][0])])
    return out
  }
  const factsHtml = () => facts().map(([k, label, value]) => (k ? `<button type="button" class="own-fact" data-own="fact" data-fact="${k}"><span><small>${label}</small><b translate="no">${esc(value)}</b></span><em>${t('Change')}</em></button>` : `<div class="own-fact"><span><small>${label}</small><b>${esc(value)}</b></span></div>`)).join('')
  function choose() {
    pick = ai() ? (ai().who === 'ada' ? 'alan' : 'ada') : ''
    d.page.className = `tu-page ${pick}`
    d.page.innerHTML = `<h2 tabindex="-1">${t('Choose your AI')}</h2><p>${t('Both are good at maths and physics.')}</p>${stageHtml('own-pick', pick)}
      <div class="own-acts"><button type="button" class="own-go${pick ? '' : ' none'}" data-own="take" ${pick ? '' : 'disabled'}>${goLabel(pick)}</button><button type="button" class="own-quiet" data-own="back">${t(ai() ? 'Cancel' : 'Keep Desq AI')}</button></div>`
    d.show('choose')
  }
  function about() {
    const a = ai()
    d.page.className = `tu-page ${a.who}`
    d.page.innerHTML = `<div class="own-top">${faceHtml(a.who)}<label><span>${t('Name')}</span><input maxlength="${NAME_MAX}" autocomplete="off" spellcheck="false" value="${esc(a.name)}"></label></div>
      <div class="tu-card own-knows"><h3>${t('What I know about you')}</h3>${factsHtml()}${a.lean && a.level ? '' : `<button type="button" class="own-quiet" data-own="ask">${t('Answer a few questions')}</button>`}</div>
      <div class="own-acts"><button type="button" class="own-quiet" data-own="choose">${put('Switch to {0}', WHO[a.who === 'ada' ? 'alan' : 'ada'].name)}</button><button type="button" class="own-quiet" data-own="forget">${t('Forget this and go back to Desq AI')}</button></div>`
    d.show('about')
  }
  d.page.addEventListener('change', (e) => {
    if (e.target.name === 'own-pick') {
      pick = e.target.value
      d.page.className = `tu-page ${pick}`
      sayNow(d.page, pick, d.still())
      const go = d.page.querySelector('.own-go')
      go.classList.remove('none')
      go.disabled = false
      go.textContent = goLabel(pick)
    } else if (e.target.closest('.own-top')) {
      // an empty name is its own again
      save({ name: cleanName(e.target.value) })
      e.target.value = ai().name
      d.changed()
    }
  })
  d.page.addEventListener('keydown', (e) => e.key === 'Enter' && e.target.closest('.own-top') && e.target.blur())

  // a press in the chat or on a page: data-own
  function press(b) {
    const what = b.dataset.own
    if (what === 'say') answer(b.textContent, b.dataset.a)
    else if (what === 'skip') skip()
    else if (what === 'back') d.show('')
    else if (what === 'choose') choose()
    else if (what === 'take') {
      const from = d.page.querySelector('.own-stage :checked + .own-face')?.getBoundingClientRect()
      const before = ai()
      take(pick)
      if (!before) return begin(from)
      // the other one knows the same
      open()
      says([text(put('I’m {0}. I know what you already told us, so I won’t ask again.', ai().name)), make(`<div class="tu-next">${chip(t('What do you like?'), `data-tu="say" data-say="${esc(t('What do you like?'))}"`)}</div>`)])
    } else if (what === 'ask') begin()
    else if (what === 'fact') {
      const k = b.dataset.fact
      if (speaking || !talking()) open()
      else d.show('')
      left = []
      of = 0
      k === 'test' ? level(ai().level, t('Choose how I explain things to you.')) : put1(k, t('Of course.'))
    } else if (what === 'forget') {
      stop()
      d.set(null)
      d.clear()
      d.show('')
      d.changed()
    }
  }
  // chosen: a name of the student's own stays with the other face, a given one does not
  function take(who) {
    const a = ai()
    d.set(cleanAi({ ...a, who, name: a && a.name !== WHO[a.who].name ? a.name : '' }))
    d.changed()
  }
  function stop() {
    run++
    speaking = false
    at = ''
    left = []
    of = 0
    box?.remove()
    box = null
  }
  return {
    choose, about, begin, take, press, stop, talking,
    // words written while a question waits are its answer; otherwise they are for the tutor
    hears: (words) => {
      if (!talking() || (!at && !speaking)) return false
      if (at && !speaking && isQuestion(words)) {
        // it is asked something itself: that goes to the tutor, and the rest can be told from the logo
        for (const n of box.querySelectorAll('.tu-next')) n.remove()
        at = ''
        left = []
        of = 0
        return false
      }
      if (at) answer(words.slice(0, STUDY_MAX * 2))
      return true
    },
  }
}
