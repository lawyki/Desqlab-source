// The sample notebook (Settings, or the last step of a teacher's sign-up): what a student's notebook looks like after
// two weeks of Algebra I. The tasks come from the lobby itself; the answers and their gradings are written here, by
// hand, in English and Finnish. It lives in a browser database of its own ('desq-sample'), is filled afresh every
// time it is opened, and never touches the person's own notebook. Loaded only when it is opened.
import * as Lobbies from './lobbies.js'
import * as Sets from './sets.js'
import { mathImgHtml } from './mdconv.js'

export const LOBBY = 'algebra-1'
const TOPICS = ['expanding', 'quadratic', 'inequalities']
const LEVELS = ['m', '1', '2']

const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])
// "text $latex$ text" lines, as the editor saves them
export const lineHtml = (lines) => lines.map((l) => l.split(/(\$[^$]+\$)/).map((x) => (x.startsWith('$') ? mathImgHtml(x.slice(1, -1)) : esc(x))).join('')).join('<br>')
const lineText = (lines) => lines.join('\n').replace(/\$/g, '')

// [criterion, awarded, possible, comment]; every text is { en, fi }
const T = (en, fi) => ({ en, fi })
// ref: the lobby task; days: how long ago; answer: lines, or { a: lines, b: lines } for a task in parts
export const WORK = [
  {
    ref: 'expanding/1-01-two-special-products', days: 11,
    answer: { a: ['$(3x-2)^2=(3x)^2-2\\cdot 3x\\cdot 2+2^2$', '$=9x^2-12x+4$'], b: ['$(x+5)(x-5)=x^2-25$'] },
    grade: {
      points: 6, parts: [3, 3], quality: 92,
      verdict: T('Both products are correct, and the middle term $-12x$ is written out before simplifying.', 'Molemmat tulot ovat oikein, ja keskimmäinen termi $-12x$ on kirjoitettu näkyviin ennen sieventämistä.'),
      final: [true, T('Both results are stated.', 'Molemmat tulokset on annettu.')],
      criteria: [[T('a) square of a difference', 'a) erotuksen neliö'), 3, 3, T('$9x^2-12x+4$', '$9x^2-12x+4$')], [T('b) sum times difference', 'b) summan ja erotuksen tulo'), 3, 3, T('$x^2-25$', '$x^2-25$')]],
      strengths: [T('The formula is shown before the numbers go in.', 'Kaava näkyy ennen lukujen sijoittamista.')],
    },
  },
  {
    ref: 'expanding/m-01-expand-and-simplify', days: 10,
    answer: ['$(2x-3)^3=8x^3-36x^2+54x-27$', '$(x-2)^2(8x+1)=(x^2-4x+4)(8x+1)=8x^3-31x^2+28x+4$', '$8x^3-36x^2+54x-27-(8x^3-31x^2+28x+4)$', '$=-5x^2+26x-31$'],
    grade: {
      points: 6, quality: 95,
      verdict: T('Every step is there, and the minus sign reaches every term of the second product.', 'Jokainen vaihe on näkyvissä, ja miinusmerkki on otettu huomioon toisen tulon jokaisessa termissä.'),
      final: [true, T('$-5x^2+26x-31$', '$-5x^2+26x-31$')],
      criteria: [[T('The cube', 'Kuutio'), 2, 2, T('All four terms are right.', 'Kaikki neljä termiä ovat oikein.')], [T('The second product', 'Toinen tulo'), 2, 2, T('Correct.', 'Oikein.')], [T('The subtraction', 'Vähennyslasku'), 2, 2, T('Signs handled in brackets.', 'Merkit on hoidettu sulkeilla.')]],
      strengths: [T('The brackets around the second product prevent the usual sign slip.', 'Toisen tulon sulkeet estävät tavallisimman merkkivirheen.')],
    },
  },
  {
    ref: 'quadratic/1-01-formula', days: 9,
    answer: ['$x^2+2x-15=0$', '$x=\\frac{-2\\pm\\sqrt{2^2-4\\cdot 1\\cdot(-15)}}{2}=\\frac{-2\\pm 8}{2}$', '$x=3$ $\\vee$ $x=-5$'],
    grade: {
      points: 6, quality: 94,
      verdict: T('Correct use of the quadratic formula, with both roots.', 'Ratkaisukaavaa on käytetty oikein, ja molemmat juuret on annettu.'),
      final: [true, T('$x=3$ or $x=-5$', '$x=3$ tai $x=-5$')],
      criteria: [[T('The formula with $D=64$', 'Kaava, jossa $D=64$'), 3, 3, T('Substituted correctly, the sign of $-15$ included.', 'Sijoitus on oikein, myös luvun $-15$ merkki.')], [T('Both roots', 'Molemmat juuret'), 3, 3, T('Both are given.', 'Molemmat on annettu.')]],
      strengths: [T('The substitution is written out in full.', 'Sijoitus on kirjoitettu kokonaan näkyviin.')],
    },
  },
  {
    ref: 'quadratic/1-04-do-not-divide', days: 8,
    answer: ['$(x-3)^2=2(x-3)$', '$x-3=2$', '$x=5$'],
    grade: {
      points: 2, quality: 50,
      verdict: T('Dividing by $x-3$ loses the root $x=3$. The other root is right.', 'Jakaminen lausekkeella $x-3$ hukkaa juuren $x=3$. Toinen juuri on oikein.'),
      final: [false, T('$x=5$ is only one of the two roots.', '$x=5$ on vain toinen juurista.')],
      criteria: [[T('Everything on one side and factored', 'Kaikki samalla puolella ja jaettu tekijöihin'), 1, 3, T('Divided by $x-3$ without asking whether it can be zero.', 'Jaettu lausekkeella $x-3$ tutkimatta, voiko se olla nolla.')], [T('Both roots', 'Molemmat juuret'), 1, 3, T('$x=3$ is missing.', '$x=3$ puuttuu.')]],
      issues: [[T('$x-3=2$', '$x-3=2$'), 'math', 'major', T('$x-3$ is zero when $x=3$, and $0=0$ is true, so $x=3$ is a solution that the division throws away.', 'Kun $x=3$, lauseke $x-3$ on nolla ja yhtälö $0=0$ on tosi. Siis $x=3$ on ratkaisu, jonka jakaminen hukkaa.'), T('Move everything to one side: $(x-3)(x-5)=0$.', 'Siirrä kaikki samalle puolelle: $(x-3)(x-5)=0$.')]],
      tips: [['points', T('Factor instead of dividing: $(x-3)^2-2(x-3)=(x-3)(x-5)$.', 'Jaa tekijöihin jakamisen sijaan: $(x-3)^2-2(x-3)=(x-3)(x-5)$.')]],
      full: T('Factor out $x-3$ and use the zero-product rule, so that both roots appear.', 'Ota yhteinen tekijä $x-3$ ja käytä tulon nollasääntöä, niin molemmat juuret tulevat näkyviin.'),
    },
  },
  {
    ref: 'quadratic/1-02-incomplete-equations', days: 7,
    answer: { a: ['$5x^2-20=0$', '$x^2=4$', '$x=2$ $\\vee$ $x=-2$'], b: ['$4x^2+7x=0$', '$x(4x+7)=0$', '$x=0$ $\\vee$ $x=-\\frac{7}{4}$'] },
    grade: {
      points: 6, parts: [3, 3], quality: 93,
      verdict: T('Both equations are solved without the formula, and no root is lost.', 'Molemmat yhtälöt on ratkaistu ilman ratkaisukaavaa, eikä juuria ole hukattu.'),
      final: [true, T('All four roots are given.', 'Kaikki neljä juurta on annettu.')],
      criteria: [[T('a) $x^2=4$, both signs', 'a) $x^2=4$, molemmat merkit'), 3, 3, T('Correct.', 'Oikein.')], [T('b) the zero-product rule', 'b) tulon nollasääntö'), 3, 3, T('$x=0$ is kept.', '$x=0$ on mukana.')]],
      strengths: [T('The common factor is taken out instead of dividing by $x$.', 'Yhteinen tekijä on otettu eteen eikä jaettu luvulla $x$.')],
    },
  },
  {
    ref: 'quadratic/2-01-odd-squares', days: 5,
    answer: ['$n^2+(n+2)^2=290$', '$2n^2+4n-286=0$', '$n^2+2n-143=0$', '$n=\\frac{-2\\pm\\sqrt{576}}{2}=\\frac{-2\\pm 24}{2}$', '$n=11$', T('The numbers are $11$ and $13$.', 'Luvut ovat $11$ ja $13$.')],
    grade: {
      points: 8, quality: 78,
      verdict: T('The model and the equation are right, but the negative pair is dropped without a reason.', 'Malli ja yhtälö ovat oikein, mutta negatiivinen pari on jätetty pois perustelematta.'),
      final: [false, T('$-13$ and $-11$ also fit the task.', 'Myös $-13$ ja $-11$ toteuttavat ehdon.')],
      criteria: [[T('The model', 'Malli'), 3, 3, T('$n^2+(n+2)^2=290$', '$n^2+(n+2)^2=290$')], [T('The equation simplified', 'Yhtälö sievennettynä'), 3, 3, T('Correct.', 'Oikein.')], [T('Both roots, both odd', 'Molemmat juuret, molemmat parittomia'), 2, 3, T('$n=-13$ is in the formula but not written.', '$n=-13$ sisältyy kaavaan, mutta sitä ei ole kirjoitettu.')], [T('Both pairs', 'Molemmat parit'), 0, 3, T('Only $11$ and $13$.', 'Vain $11$ ja $13$.')]],
      issues: [[T('$n=11$', '$n=11$'), 'math', 'major', T('The task asks for integers, so negative ones count too.', 'Tehtävässä kysytään kokonaislukuja, joten myös negatiiviset kelpaavat.'), T('Keep $n=-13$ and give the pair $-13$ and $-11$.', 'Pidä mukana $n=-13$ ja anna pari $-13$ ja $-11$.')]],
      strengths: [T('Clear choice of the unknown.', 'Tuntematon on valittu selkeästi.')],
      tips: [['points', T('Write both roots before deciding which ones fit.', 'Kirjoita molemmat juuret näkyviin ennen kuin päätät, mitkä kelpaavat.')]],
      full: T('Give both pairs, or say why one of them would not do.', 'Anna molemmat parit tai perustele, miksi toinen ei kelpaisi.'),
    },
  },
  {
    ref: 'inequalities/1-01-between-the-roots', days: 1,
    answer: ['$x^2-5x+6<0$', T('Zeros: $x^2-5x+6=0$', 'Nollakohdat: $x^2-5x+6=0$'), '$x=2$ $\\vee$ $x=3$', '$2<x<3$'],
    grade: {
      points: 5, quality: 80,
      verdict: T('The answer is right. One sentence is missing: why the expression is negative between the zeros.', 'Vastaus on oikein. Yksi virke puuttuu: miksi lauseke on negatiivinen nollakohtien välissä.'),
      final: [true, T('$2<x<3$, with open endpoints', '$2<x<3$, päätepisteet eivät kuulu mukaan')],
      criteria: [[T('The zeros', 'Nollakohdat'), 3, 3, T('$2$ and $3$', '$2$ ja $3$')], [T('The sign between them', 'Merkki niiden välissä'), 2, 3, T('Right, but not justified.', 'Oikein, mutta perustelematta.')]],
      issues: [[T('$2<x<3$', '$2<x<3$'), 'justification', 'minor', T('The interval comes without a reason.', 'Väli on annettu ilman perustelua.'), T('Say that the parabola opens upwards, or draw a sign chart.', 'Kerro, että paraabeli aukeaa ylöspäin, tai piirrä merkkikaavio.')]],
      tips: [['points', T('Add “the parabola opens upwards, so the values are negative between the zeros”.', 'Lisää ”paraabeli aukeaa ylöspäin, joten arvot ovat negatiivisia nollakohtien välissä”.')]],
      full: T('Justify the sign with the direction of the parabola.', 'Perustele merkki paraabelin aukeamissuunnalla.'),
    },
  },
  // written and waiting: something to check and to grade
  { ref: 'inequalities/2-02-double-root-trap', days: 0, answer: ['$(x+2)(x-1)^2(x-4)\\ge 0$', T('Zeros: $-2$, $1$ and $4$', 'Nollakohdat: $-2$, $1$ ja $4$'), T('$(x-1)^2\\ge 0$, so the sign depends on $(x+2)(x-4)$.', '$(x-1)^2\\ge 0$, joten merkki riippuu tulosta $(x+2)(x-4)$.'), '$x\\le -2$ $\\vee$ $x\\ge 4$'] },
  { ref: 'inequalities/1-02-downward-parabola', days: 0, answer: ['$-x^2+4x\\ge 0$', '$x(4-x)\\ge 0$'] },
]

const DAY = 24 * 3600 * 1000
// lobby: lobby-data/algebra-1.json. Returns { tasks, sets } as the browser's notebook stores them.
export function build(lobby, lang = 'en', now = Date.now()) {
  const say = (x) => (typeof x === 'string' ? x : x?.[lang] ?? x?.en ?? '')
  const start = new Date(now - 14 * DAY).toISOString()
  const work = new Map(WORK.map((w) => [`${lobby.id}/${w.ref}`, w]))
  const tasks = []
  const sets = []
  let n = 0
  for (const { topic, ps, create } of Lobbies.addPlan(lobby, [], [])) {
    if (!TOPICS.includes(topic.id) || !LEVELS.includes(ps.level)) continue
    const set = { ...Sets.newSet(create), id: `sample-set-${sets.length + 1}`, createdAt: start, updatedAt: start }
    for (const lt of ps.tasks) {
      const body = Lobbies.taskBody(lobby, ps, lt, set.id)
      const t = { id: `sample-${String(++n).padStart(2, '0')}`, ...body, answerHtml: '', answerText: '', createdAt: start, updatedAt: start, lastCheck: null, gradings: [] }
      if (body.parts) t.parts = body.parts.map((p) => ({ id: `p-${p.label}`, ...p }))
      if (lt.titles) t.titles = lt.titles
      const w = work.get(lt.packRef)
      if (w) write(t, w, set, say, lang, now)
      tasks.push(t)
      set.taskIds.push(t.id)
    }
    sets.push(set)
  }
  return { tasks, sets }
}
function write(t, w, set, say, lang, now) {
  const at = new Date(now - w.days * DAY - 40 * 60000).toISOString()
  const put = (x, lines) => {
    x.answerHtml = lineHtml(lines.map(say))
    x.answerText = lineText(lines.map(say))
  }
  if (t.parts) for (const p of t.parts) put(p, w.answer[p.label] || [])
  else put(t, w.answer)
  t.updatedAt = at
  const g = w.grade
  if (!g) return
  const major = (g.issues || []).map(([step, type, severity, explanation, fix]) => ({ step: say(step), type, severity, explanation: say(explanation), fix: say(fix) }))
  const result = {
    points: g.points, max_points: t.maxPoints, quality: g.quality, verdict: say(g.verdict),
    final_answer: { stated: true, correct: g.final[0], comment: say(g.final[1]) },
    criteria: g.criteria.map(([criterion, awarded, possible, comment]) => ({ criterion: say(criterion), awarded, possible, comment: say(comment) })),
    issues: major, strengths: (g.strengths || []).map(say), to_full_points: say(g.full),
    improvements: (g.tips || []).map(([priority, tip]) => ({ priority, tip: say(tip) })),
    ...(t.parts ? { parts: t.parts.map((p, i) => ({ label: p.label, points: g.parts[i], max_points: p.maxPoints, comments: '' })) } : {}),
  }
  Sets.recordGrading(t, { model: 'sample', result, lang }, set, new Date(Date.parse(at) + 5 * 60000).toISOString())
}
