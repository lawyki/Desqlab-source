// Selectors written so that a browser tries them on few elements. Part of the Cloudflare build (cloud/clean.mjs): the
// source keeps its selectors as they were written.
//
// A browser sorts each rule by the last part of its selector: an id, a class, a tag or an attribute there, and the rule
// is tried only on the elements that have it. A rule that ends in :is(.a, .b), in a ::view-transition-… of its own, or
// in "anything" (.x ::selection) is tried on every element of the page. A third of all the time Desq's pages spent on
// styles went into several hundred such rules.
//
// Every change here matches exactly what the selector matched, with the same weight, in every browser:
//   ::view-transition-old(x)          :where(:root)::view-transition-old(x)      (every move is the document's own, so
//                                                                                they hang on the root and nowhere else)
//   P :is(.a, .b):hover               P :where(.a):is(.a, .b):hover, P :where(.b):is(.a, .b):hover
//   P :where(.a, .b)                  P :where(.a), P :where(.b)
//   :is(.a, .b) ::selection           :where(.a):is(.a, .b) ::selection, :where(.b):is(.a, .b) ::selection
// :where() adds no weight and forgives what a browser does not know, as :is() does, so a rule is never lost. In the last
// one the rule still meets every element, but the browser can tell at once that no .a stands above it.
import { parse, walk } from 'css-tree'

// rules inside these are no selectors of elements, or mean something else there
const NOT_IN = /^(-\w+-)?(keyframes|font-face|page|property|counter-style|font-feature-values|font-palette-values|position-try|scope|starting-style)$/i
// pseudo-classes that a browser sorts by already (or may): a compound with one of them is left alone
const SORTED = new Set(['root', 'link', 'visited', 'any-link', 'focus', 'focus-visible', 'focus-within', 'host', 'host-context', 'scope'])
const LISTS = new Set(['is', 'where'])

const kids = (node) => (node.children ? node.children.toArray() : [])
// the selectors of :is(…) or :where(…), or null for one that holds something else
function listOf(node) {
  if (node.type !== 'PseudoClassSelector' || !LISTS.has(node.name.toLowerCase())) return null
  const [list, ...more] = kids(node)
  if (!list || more.length || list.type !== 'SelectorList') return null
  const sels = kids(list)
  return sels.length && sels.every((s) => s.type === 'Selector' && s.loc) ? sels : null
}
const lastCompound = (nodes) => nodes.slice(nodes.findLastIndex((n) => n.type === 'Combinator') + 1)
const named = (n) => n.type === 'IdSelector' || n.type === 'ClassSelector' || n.type === 'AttributeSelector' || (n.type === 'TypeSelector' && !/(^|\|)\*$/.test(n.name))
// does the browser have something to sort this compound by
function sorts(compound) {
  return compound.some((n) => {
    if (named(n)) return true
    if (n.type === 'PseudoClassSelector' && SORTED.has(n.name.toLowerCase())) return true
    const list = listOf(n)
    return Boolean(list && list.length === 1 && sorts(lastCompound(kids(list[0]))))
  })
}
// a selector inside a list that gives the browser a name for its last part
function plain(sel) {
  const nodes = kids(sel)
  if (!nodes.length || nodes[0].type === 'Combinator' || nodes.at(-1).type === 'Combinator') return false
  if (nodes.some((n) => n.type === 'NestingSelector' || n.type === 'PseudoElementSelector' || n.type === 'Raw')) return false
  return lastCompound(nodes).some(named)
}
// the first :is() or :where() of a compound with several selectors that all have a name
function choice(compound) {
  for (const n of compound) {
    if (n.type === 'PseudoElementSelector') return null
    const list = listOf(n)
    if (list && list.length > 1 && list.every(plain)) return { node: n, list }
  }
  return null
}

// the selectors that take the place of one, or null when it stays as it is
function quicker(sel, css) {
  const nodes = kids(sel)
  if (!sel.loc || !nodes.length || nodes.some((n) => n.type === 'NestingSelector' || n.type === 'Raw' || (n.type !== 'Combinator' && !n.loc))) return null
  const text = (from, to) => css.slice(from, to)
  const [start, end] = [sel.loc.start.offset, sel.loc.end.offset]
  const cut = nodes.findLastIndex((n) => n.type === 'Combinator')
  const last = nodes.slice(cut + 1)
  if (!last.length) return null
  if (cut < 0 && last[0].type === 'PseudoElementSelector' && /^view-transition/i.test(last[0].name)) return [':where(:root)' + text(start, end)]
  if (sorts(last)) return null
  // one selector for each of the list, each with that one's name
  const each = (c) =>
    c.list.map((s) => {
      const one = `:where(${text(s.loc.start.offset, s.loc.end.offset)})`
      const [a, b] = [c.node.loc.start.offset, c.node.loc.end.offset]
      return c.node.name.toLowerCase() === 'where' ? text(start, a) + one + text(b, end) : text(start, a) + one + text(a, end)
    })
  const here = choice(last)
  if (here) return each(here)
  // "anything" under a list: the browser can turn the rule away where none of the list stands above
  if (cut < 1 || nodes.some((n) => n.type === 'Combinator' && n.name !== ' ' && n.name !== '>')) return null
  const above = nodes.slice(0, cut)
  const parts = []
  for (const n of above) n.type === 'Combinator' ? parts.push([]) : (parts.at(-1) || parts[parts.push([]) - 1]).push(n)
  // html, body and the root stand above everything, so their names turn nothing away
  const always = (part) => part.some((n) => (n.type === 'TypeSelector' && /^(html|body)$/i.test(n.name)) || (n.type === 'PseudoClassSelector' && n.name.toLowerCase() === 'root'))
  if (parts.some((part) => !always(part) && part.some(named))) return null
  const over = sorts(parts.at(-1)) ? null : choice(parts.at(-1))
  return over && over.list.length <= 16 ? each(over) : null
}

// The style sheet with its selectors in the quick form. What can't be read stays as it is. `seen` gets each selector that
// was changed and what stands for it now, for the tests.
export function quickStyle(css, seen) {
  let ast
  try {
    ast = parse(css, { positions: true, parseValue: false, parseAtrulePrelude: false, parseCustomProperty: false })
  } catch {
    return css
  }
  const changes = []
  let off = 0 // inside an at-rule of NOT_IN, or a rule (nesting)
  walk(ast, {
    enter(node) {
      if (node.type === 'Atrule' && NOT_IN.test(node.name)) off++
      if (node.type !== 'Rule') return
      if (!off && node.prelude?.type === 'SelectorList') {
        for (const sel of kids(node.prelude)) {
          const to = sel.type === 'Selector' ? quicker(sel, css) : null
          if (!to) continue
          changes.push([sel.loc.start.offset, sel.loc.end.offset, to.join(',')])
          seen?.push([css.slice(sel.loc.start.offset, sel.loc.end.offset), to])
        }
      }
      off++
    },
    leave(node) {
      if (node.type === 'Rule' || (node.type === 'Atrule' && NOT_IN.test(node.name))) off--
    },
  })
  let out = css
  for (const [a, b, to] of changes.sort((x, y) => y[0] - x[0])) out = out.slice(0, a) + to + out.slice(b)
  return out
}
