// Repairs drills saved with a garbled statement. Until 21 Dec 2026, 25 mechanical drills in lobbies/ showed the pair
// ('English', 'Finnish') as one formula in both languages. The files are right now, but a notebook keeps its own copy
// of a lobby task, so the app repairs those copies when it opens (repairDrills in app.js): each garbled formula
// becomes the sentence of its language. Nothing else in the task is touched, and never an answer.

// the drills that had it: packRef -> title (a personal copy has no packRef and is found by its title)
export const DRILLS = {
  'algebra-1/pascal/m-00-six-binomial-coefficients': 'Six binomial coefficients',
  'algebra-1/polynomials/m-00-six-polynomial-facts': 'Six quick polynomial facts',
  'algebra-1/parameters/m-00-six-discriminant-drills': 'Six discriminant drills',
  'algebra-2/classic-inequalities/m-01-six-quick-bounds': 'Six quick bounds',
  'trig-1/right-triangles/m-00-six-right-triangle-values': 'Six right-triangle values',
  'trig-1/triangle-laws/m-01-six-triangle-computations': 'Six triangle computations',
  'trig-1/radians/m-00-six-radian-drills': 'Six radian drills',
  'trig-1/identities/m-00-six-identity-drills': 'Six identity drills',
  'trig-1/graphs/m-01-six-graph-readings': 'Six graph readings',
  'trig-2/addition/m-00-six-addition-drills': 'Six addition-formula drills',
  'trig-2/r-form/m-01-six-r-forms': 'Six R-forms and extreme values',
  'analytic-geometry/lines/m-01-six-line-drills': 'Six coordinate and line drills',
  'analytic-geometry/circles-parabolas/m-01-six-circle-and-parabola-drills': 'Six circle and parabola drills',
  'analytic-geometry/intersections/m-01-six-intersections': 'Six intersections',
  'analytic-geometry/loci/m-01-six-loci': 'Six loci',
  'calculus-1/tangents/m-01-six-tangent-lines': 'Six tangent and normal lines',
  'calculus-1/monotonicity/m-01-six-sign-chart-drills': 'Six sign-chart drills',
  'calculus-1/optimisation/m-01-six-quick-optima': 'Six quick optima',
  'calculus-1/theorems/m-01-six-lhopital-and-implicit': "Six L'Hôpital, MVT and implicit drills",
  'calculus-1/definite/m-01-six-definite-integrals': 'Six definite integrals',
  'calculus-1/volumes/m-01-six-volumes-and-amounts': 'Six volumes and amounts',
  'sequences-finance/sequences/m-01-six-sequence-drills': 'Six sequence drills',
  'sequences-finance/interest/m-01-six-interest-drills': 'Six interest drills',
  'sequences-finance/deposits-loans/m-01-six-deposit-and-loan-drills': 'Six deposit and loan drills',
  'sequences-finance/models/m-01-six-model-drills': 'Six sequence-model drills',
}
const TITLES = Object.values(DRILLS)

// row: a task row (packRef, title). Worth opening to look for a garbled statement?
export const mayBeGarbled = (row) =>
  Boolean(row) && (Object.hasOwn(DRILLS, row.packRef || '') || (!row.packRef && TITLES.some((t) => String(row.title || '').startsWith(t))))

const IMG_RE = /<img\b(?:[^>"]|"[^"]*")*>/gi
// each half is quoted with ', or with " when it holds an apostrophe (f'(x))
const QUOTED = `'(?:[^'\\\\]|\\\\.)*'|"(?:[^"\\\\]|\\\\.)*"`
const PAIR_RE = new RegExp(`^\\((${QUOTED}), (${QUOTED})\\)$`)
const unescapeHtml = (s) => s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')

// one statement's HTML with each garbled formula replaced by its text in lang ('en' or 'fi')
export function repairStatement(html, lang, mdToHtml) {
  return String(html || '').replace(IMG_RE, (img) => {
    const alt = img.match(/\salt="([^"]*)"/i)
    const pair = alt && unescapeHtml(alt[1]).match(PAIR_RE)
    // the pair was written as code, so a backslash is doubled in it
    return pair ? mdToHtml(pair[lang === 'fi' ? 2 : 1].slice(1, -1).replace(/\\(.)/g, '$1')) : img
  })
}

// the edit that repairs a task ({ parts }), or null when nothing is garbled. Every part is named by its id, so none is
// lost, but only the repaired statements are in it: what an edit leaves out (the answers) stays as it is stored.
export function repairEdit(task, mdToHtml) {
  let found = false
  const parts = (task?.parts || []).map((p) => {
    const out = { id: p.id, label: p.label, maxPoints: p.maxPoints }
    for (const [key, lang] of [['promptHtml', 'en'], ['promptHtmlFi', 'fi']]) {
      const next = repairStatement(p[key], lang, mdToHtml)
      if (next === (p[key] || '')) continue
      out[key] = next
      found = true
    }
    return out
  })
  return found ? { parts } : null
}

// a repair is not work on the task: its time moves by a millisecond, enough for Drive sync to see the change, while
// "Continue" and the lists sorted by time stay as they were
export const repairStamp = (updatedAt) => new Date((Date.parse(updatedAt) || Date.now()) + 1).toISOString()
