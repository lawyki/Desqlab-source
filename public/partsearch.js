// The search in a list of parts or tools: "All parts" of the figure editor and the Catalog of ⌘K (figuretools.js,
// graphtools.js). No DOM.
//
// What fits the words typed, the best first: parts whose name, or another word for them, begins like each word.
// Only when there are none: Finnish words, then a slip of the keys (resitsor, pensil), then parts that fit one of the words.
const words = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u200b\u00ad]/g, '').split(/[^\p{L}\d]+/u).filter(Boolean)
const FILLER = new Set('a an the of for with to some my draw add insert'.split(' '))
// pencils is pencil
const begins = (w, a) => w.startsWith(a) || (w.length > 2 && (a === w + 's' || a === w + 'es'))
// how many keys went wrong between what was typed and a word, or its beginning while it is still being typed; more than
// `most` is Infinity, a quarter is a word that is not finished. Two letters that changed places are one slip.
export function slips(typed, w, most) {
  if (w.length < typed.length - most) return Infinity
  let before = []
  let last = Array.from({ length: w.length + 1 }, (_, j) => j)
  for (let i = 1; i <= typed.length; i++) {
    const row = [i]
    for (let j = 1; j <= w.length; j++) {
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (typed[i - 1] === w[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && typed[i - 1] === w[j - 2] && typed[i - 2] === w[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1)
    }
    if (Math.min(...row) > most) return Infinity
    ;[before, last] = [last, row]
  }
  const n = Math.min(last[w.length], 0.25 + Math.min(...last.slice(Math.max(0, typed.length - 1))))
  return n >= most + 1 ? Infinity : n
}
// groups: name -> ids; said(id): { also, finnish }, texts of other words for it. -> search(typed, names, order), where
// names(id) is [the name shown, the same in the page's language]
export function finder(groups, said) {
  const groupOf = Object.fromEntries(Object.entries(groups).flatMap(([g, ids]) => ids.map((id) => [id, words(g)])))
  const known = new Map()
  const saidOf = (id) => {
    if (!known.has(id)) known.set(id, Object.fromEntries(Object.entries(said(id)).map(([k, text]) => [k, words(text)])))
    return known.get(id)
  }
  return (typed, names, order) => {
    const all = words(typed)
    if (!all.length) return null
    const asked = all.filter((w) => !FILLER.has(w)).length ? all.filter((w) => !FILLER.has(w)) : all
    const own = new Map(order.map((id) => [id, names(id).map(words)]))
    const sorted = (score) => order.map((id, k) => [id, score(id), k]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1] || a[2] - b[2]).map((x) => x[0])
    const fits = (id, asked) => {
      const name = own.get(id).flat()
      const { also } = saidOf(id)
      const one = (a) => (name.includes(a) ? 6 : also.includes(a) ? 5.5 : name.some((w) => begins(w, a)) ? 5 : also.some((w) => begins(w, a)) ? 3 : a.length > 3 && [...name, ...also].some((w) => w.includes(a)) ? 2 : groupOf[id]?.some((w) => begins(w, a)) ? 1 : 0)
      const least = Math.min(...asked.map(one))
      if (!least) return 0
      const said = [asked.join(' '), all.join(' ')]
      if (own.get(id).some((n) => said.includes(n.join(' ')))) return 7
      return least + (own.get(id).some((n) => n[0]?.startsWith(asked[0])) ? 0.3 : 0)
    }
    const finnish = (id) => Number(asked.every((a) => saidOf(id).finnish.some((w) => begins(w, a))))
    // the nearest words only: one slip hides what is two slips away
    const near = (id) => {
      const { also, finnish } = saidOf(id)
      const least = (list, a) => Math.min(Infinity, ...list.map((w) => slips(a, w, a.length < 4 ? 0 : a.length < 8 ? 1 : 2)))
      const by = asked.map((a) => Math.min(least(own.get(id).flat(), a), least([...also, ...finnish], a) + 0.5))
      const sum = by.reduce((x, y) => x + y, 0)
      return sum === Infinity ? 0 : 100 - sum
    }
    const slipped = () => {
      const found = sorted(near)
      const best = found.length && Math.ceil(100 - near(found[0]))
      return found.filter((id) => 100 - near(id) <= best)
    }
    const tries = [() => sorted((id) => fits(id, asked)), () => sorted(finnish), slipped]
    if (asked.length > 1) tries.push(() => sorted((id) => asked.reduce((n, a) => n + (a.length > 2 ? fits(id, [a]) : 0), 0)))
    for (const t of tries) {
      const found = t()
      if (found.length) return found
    }
    return []
  }
}
