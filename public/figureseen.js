// A figure in words the way somebody sees it who has only the picture: what is there, what is written on it, which way
// things point and what is plainly longer. No places, lengths or angles that only the editor knows, and no formula that
// is not written on the graph. The grader reads this. `describe` in figure.js has every number: for a figure whose
// numbers should count (`exact`), and for those of the task.
import { angDiff, angText, arrowEnd, arrowKind, arrowStart, areaShown, axesOf, COLOR_NAMES, clean, COMPONENT_NAME, componentsOf, coordsText, curveOf, describe, EXTRA_NAME, distToSeg, geoPlaces, graphsIn, inclineGeom, inclineOf, isBody, lineOfCurve, lineOfFit, multiples, namesOf, nearOf, norm360, planeIn, rayHits, relToIncline, restsOn, sameLabel, sayNumber, shapeName, slopeText, slopeUnit, areaUnit, areaOf, stepOf, tangentOf, throughOf, tickOn, tickText, TOLERANCE, ways, circuitGraph, circuitProblems, cornerAngle } from './figure.js'
import { NAMES, PARTS, partWords, threeEnds } from './figureparts.js'
import { describeGeo } from './graphgeo.js'
import { describeScene } from './space.js'
import { describeStat } from './statfigure.js'
import { fitParts } from './curvefit.js'
import { sayings } from './fitlabel.js'
import { varOf } from './realfn.js'

const deg = (dx, dy) => norm360((Math.atan2(dy, dx) * 180) / Math.PI)
// a line has no direction of its own: level, upright, or rising to one side
const lies = (dx, dy) => {
  const d = deg(dx, dy) % 180
  const off = Math.min(d, 180 - d)
  if (off < 3) return 'level'
  if (off > 87) return 'upright'
  return `rising ${off < 12 ? 'very slightly' : off < 35 ? 'gently' : off > 55 ? 'steeply' : ''} to the ${d < 90 ? 'right' : 'left'}`.replace('  ', ' ')
}
const times = (r) => (r > 0.87 && r < 1.15 ? 'about as' : r >= 1.75 && r <= 2.3 ? 'about twice as' : r >= 0.42 && r <= 0.58 ? 'about half as' : r > 1 ? 'more than' : 'less than')

// the places that say where a thing is
function spots(it, byId) {
  if (it.pts) return it.pts
  if (it.t === 'arrow') return [arrowStart(it, byId), arrowEnd(it, byId)]
  if (it.t === 'incline') return Object.values(inclineGeom(it)).filter((p) => Array.isArray(p))
  if (it.x1 != null) return [[it.x1, it.y1], [it.x2, it.y2]]
  const [w, h] = [it.w || 0, it.h || 0]
  if (['solid', 'graph', 'picture', 'axes', 'stat'].includes(it.t)) return [[it.x, it.y], [it.x + w, it.y + h]]
  if (it.x == null) return []
  const [a, b] = it.r ? [it.r, it.r] : [w / 2, h / 2]
  return [[it.x - a, it.y - b], [it.x + a, it.y + b]]
}
const middle = (ps) => [0, 1].map((k) => (Math.min(...ps.map((p) => p[k])) + Math.max(...ps.map((p) => p[k]))) / 2)

// fig -> a list of lines
export function seen(input) {
  const f = clean(input)
  if (!f) return []
  if (f.exact) return describe(f)
  const byId = new Map(f.items.map((i) => [i.id, i]))
  const all = f.items.flatMap((i) => spots(i, byId))
  const [lo, hi] = [Math.min, Math.max].map((m) => [0, 1].map((k) => m(...all.map((p) => p[k]))))
  // where on the page, in thirds; nothing when there is nothing beside it
  const where = (p) => {
    if (f.items.length < 2) return ''
    const [x, y] = [0, 1].map((k) => (hi[k] - lo[k] < 3 ? 0 : Math.round(((p[k] - lo[k]) / (hi[k] - lo[k])) * 3 - 1.5)))
    const side = x < 0 ? 'left' : x > 0 ? 'right' : ''
    return y && side ? `at the ${y > 0 ? 'upper' : 'lower'} ${side}` : y ? `at the ${y > 0 ? 'top' : 'bottom'}` : side ? `on the ${side}` : 'in the middle'
  }
  const at = (it) => ((w) => (w ? ' ' + w : ''))(where(middle(spots(it, byId))))
  const label = (it) => (it.label ? ' ' + it.label : '')
  const plainName = (it) => `${it.t === 'part' ? PARTS[it.kind].said : it.t === 'solid' ? it.kind : it.t === 'line' && it.surface ? 'surface' : it.t}${label(it)}`
  const twins = new Map()
  for (const it of f.items) twins.set(plainName(it), (twins.get(plainName(it)) || 0) + 1)
  const nameOf = (it) => `the ${plainName(it)}${twins.get(plainName(it)) > 1 ? at(it) : ''}`
  // what a line ends at, or ''
  const holds = (it, [x, y]) => {
    if (it.t === 'body' || it.t === 'part') {
      const r = (-(it.rot || 0) * Math.PI) / 180
      const [dx, dy] = [x - it.x, y - it.y]
      return Math.abs(dx * Math.cos(r) - dy * Math.sin(r)) < it.w / 2 + 0.35 && Math.abs(dx * Math.sin(r) + dy * Math.cos(r)) < it.h / 2 + 0.35
    }
    if (it.t === 'solid') return x > it.x - 0.3 && x < it.x + it.w + 0.3 && y > it.y - 0.3 && y < it.y + it.h + 0.3
    if (it.t === 'point') return Math.hypot(x - it.x, y - it.y) < 0.4
    if (it.t === 'circle' || it.t === 'pulley') return Math.abs(Math.hypot(x - it.x, y - it.y) - it.r) < 0.35 || Math.hypot(x - it.x, y - it.y) < 0.35
    if (it.t === 'incline') return ((g) => distToSeg([x, y], g.A, g.B) < 0.3)(inclineGeom(it))
    if (it.t === 'mirror' || it.t === 'interface' || (it.t === 'line' && it.surface)) return distToSeg([x, y], [it.x1, it.y1], [it.x2, it.y2]) < 0.3
    return false
  }
  const ANCHORS = ['point', 'body', 'part', 'pulley', 'solid', 'circle', 'incline', 'line', 'mirror', 'interface']
  const anchors = f.items.filter((i) => ANCHORS.includes(i.t)).sort((p, q) => ANCHORS.indexOf(p.t) - ANCHORS.indexOf(q.t))
  const thing = (p, not) => anchors.find((i) => i !== not && holds(i, p))
  const near = (p, not) => {
    const it = thing(p, not)
    if (it) return nameOf(it)
    for (const q of f.items) if (q.t === 'poly') for (const [k, c] of q.pts.entries()) if (q.names?.[k] && Math.hypot(c[0] - p[0], c[1] - p[1]) < 0.4) return `corner ${q.names[k]}`
    return ''
  }
  // "from the wall to the lamp", as far as there is something at its ends
  const between = (p, q, it) => {
    const [a, b] = [near(p, it), near(q, it)]
    return a && b ? ` from ${a} to ${b}` : a || b ? ` at ${a || b}` : at(it)
  }
  const look = (it) => [it.c && COLOR_NAMES[it.c], it.dash && it.t !== 'line' && 'dashed', it.fill && 'shaded'].filter(Boolean).join(', ')
  // the line or the rope that an arrow goes along
  const along = (it) => {
    const p = arrowStart(it, byId)
    const from = it.from ? byId.get(it.from) : thing(p)
    const l = f.items.find((q) => (q.t === 'line' || q.t === 'spring') && !q.dim && [[[q.x1, q.y1], [q.x2, q.y2]], [[q.x2, q.y2], [q.x1, q.y1]]].some(([a, b]) => angDiff(it.dir, deg(b[0] - a[0], b[1] - a[1])) <= TOLERANCE && ((from && holds(from, a)) || Math.hypot(a[0] - p[0], a[1] - p[1]) < 0.6)))
    return l ? `, along ${l.label ? nameOf(l) : `the ${l.t} drawn`} from there` : ''
  }

  const lines = []
  for (const it of f.items) {
    const had = lines.length
    switch (it.t) {
      case 'picture':
        lines.push(`a picture that the student put under the drawing${it.axes ? ', on the axes' : at(it)}: what it shows is not in this list, see the figure as drawn`)
        break
      case 'graph':
        lines.push(`a graph made in the grapher${at(it)}; what stands in it:`)
        for (const l of seen(it.g)) lines.push(`in the graph${it.g.title ? ` ${it.g.title}` : ''}: ${l}`)
        break
      case 'poly': {
        const name = (i) => it.names?.[i] || ''
        const corner = (i) => name(i) || `corner ${i + 1}`
        const n = it.pts.length
        const named = it.pts.every((_, i) => name(i)) ? ' ' + it.pts.map((_, i) => name(i)).join('') : ''
        // the size of a marked angle stands beside it, unless it is a right one or has a name
        const marks = it.pts.flatMap((_, i) => {
          const v = cornerAngle(it.pts, i)
          return !it.ang?.[i] ? [] : [`at ${corner(i)} ${it.ang[i] !== 1 ? `marked ${it.ang[i]}` : Math.abs(v - 90) < 0.05 ? 'marked as a right angle' : `marked, ${angText(v, f.rad)} written`}`]
        })
        const sides = (it.sides || []).flatMap((s, i) => (s ? [`${corner(i)}–${corner((i + 1) % n)} labelled ${s}`] : []))
        const some = !named && it.pts.some((_, i) => name(i)) ? [`corners named ${it.pts.map((_, i) => name(i)).filter(Boolean).join(', ')}`] : []
        lines.push(`${shapeName(it)}${named}${at(it)}${[...some, marks.length && `angles ${marks.join(', ')}`, sides.length && `sides ${sides.join(', ')}`, it.extra && `with ${it.extra.map((x) => (x[1] ? `the ${EXTRA_NAME[x[0]]} from ${corner(Number(x[1]))}` : `the ${EXTRA_NAME[x]}`)).join(', ')}`].filter(Boolean).map((t) => `; ${t}`).join('')}`)
        break
      }
      case 'body': {
        const inc = inclineOf(f, it)
        const rests = inc && restsOn(it, inc)
        lines.push(`body${label(it)}${at(it)}${rests ? ', resting on the incline' : it.rot % 90 ? ', tilted' : ''}`)
        break
      }
      case 'part': {
        if (it.kind === 'three') {
          const all = threeEnds(it).map(([x, y], i) => (i < 2 ? `points ${ways(deg(x, -y) + it.rot)}` : it.rc ? 'points into the page' : 'points out of the page, towards the reader'))
          lines.push(`${partWords(it)}: ${all.map((w, i) => `${it[NAMES[i]] || 'one without a name'} ${w}`).join('; ')}`)
          break
        }
        if (it.kind === 'directions') {
          const slope = f.items.find((i) => i.t === 'incline')
          lines.push(`the positive directions${at(it)}: ${axesOf(it).map((d, n) => ((r) => `${'xy'[n]} points ${ways(d)}${r ? ', ' + r : ''}`)(relToIncline(norm360(d), slope, true))).join('; ')}`)
          break
        }
        const inc = isBody(it) ? inclineOf(f, it) : null
        const way = PARTS[it.kind].way
        lines.push(`${partWords(it)}${label(it)}${at(it)}${way ? `, ${way[0]} ${ways(it.rot + (it.flip ? 180 - way[1] : way[1]))}` : it.rot === 180 ? ', upside down' : it.rot === 90 || it.rot === 270 ? ', on its side' : it.rot ? ', turned' : ''}${inc && restsOn(it, inc) ? ', resting on the incline' : ''}`)
        break
      }
      case 'pen':
        lines.push(`${it.hand ? 'line drawn by hand' : it.bent ? 'broken line of straight pieces' : 'smooth curve'}${it.close ? ' (closed)' : ''}${label(it)}${it.close ? at(it) : between(it.pts[0], it.pts.at(-1), it)}${it.ends ? `, arrowhead at ${it.ends === 2 ? 'both ends' : 'its end'}` : ''}`)
        break
      case 'scale': {
        const say = reader(it.min, it.max)
        const v = (x) => say(it.min + ((x - it.x) / it.w) * (it.max - it.min))
        const on = (x, y) => Math.abs(y - it.y) < 0.75 && x > it.x - 0.05 && x < it.x + it.w + 0.05
        const dots = f.items.filter((i) => i.t === 'point' && on(i.x, i.y)).map((i) => `${i.open ? 'an open ring' : 'a dot'} at ${v(i.x)}`)
        const parts = f.items.filter((i) => i.t === 'line' && Math.abs(i.y1 - i.y2) < 0.05 && on(i.x1, i.y1) && on(i.x2, i.y2)).map((i) => `a line from ${v(Math.min(i.x1, i.x2))} to ${v(Math.max(i.x1, i.x2))}`)
        lines.push(`number line${label(it)} from ${tickText(it.min)} to ${tickText(it.max)}${dots.length || parts.length ? `, on it, as it can be read, ${[...dots, ...parts].join(', ')}` : ''}`)
        break
      }
      case 'point': {
        const on = thing([it.x, it.y], it)
        lines.push(`${it.open ? 'open ' : ''}point${label(it)}${on ? ` on ${nameOf(on)}` : at(it)}`)
        break
      }
      case 'arrow': {
        const from = it.from ? byId.get(it.from) : thing(arrowStart(it, byId))
        const kind = arrowKind(it)
        const rel = relToIncline(it.dir, inclineOf(f, isBody(from) ? from : null), true)
        const parts = componentsOf(it, f)
        const slope = f.items.find((i) => i.t === 'incline')
        const named = parts.map((c) => `${c.name ? c.name + ' ' : 'one '}${c.along}, ${ways(c.dir)}${c.along.includes('slope') ? '' : ((r) => (r ? ', ' + r : ''))(relToIncline(c.dir, slope, true))}`)
        lines.push(`${kind === 'force' ? 'arrow' : kind === 'vector' ? 'vector' : kind + ' arrow'} ${it.label || '(no label)'}${it.vec ? ' (named as a vector)' : ''}${from ? ` from ${nameOf(from)}` : at(it)}, ${ways(it.dir)}${rel ? ', ' + rel : along(it)}${parts.length ? `; its components are drawn dashed (they are no forces of their own): ${named.join(' and ')}` : ''}`)
        break
      }
      case 'incline':
        lines.push(`incline${it.plain ? ' (drawn as a plain triangle)' : ''} rising to the ${it.left ? 'left' : 'right'}${it.label ? `, its angle labelled ${it.label}` : it.plain ? '' : `, ${angText(it.angle, f.rad)} written at its angle`}`)
        break
      case 'line': {
        const [p, q] = [[it.x1, it.y1], [it.x2, it.y2]]
        if (it.plus) {
          lines.push(`axis with one direction${label(it)}${at(it)}: the positive direction (marked +) is ${ways(deg(q[0] - p[0], q[1] - p[1]))}, the other end is marked −`)
          break
        }
        const head = it.ends === 1 ? `, arrowhead at its end, pointing ${ways(deg(q[0] - p[0], q[1] - p[1]))}` : it.ends === 2 ? ', arrowheads at both ends' : ''
        lines.push(`${it.dim ? 'distance marked' : it.surface ? 'surface' : it.dash ? 'dashed line' : 'line'}${label(it)}${between(p, q, it)}${it.ends === 1 ? '' : `, ${lies(q[0] - p[0], q[1] - p[1])}`}${head}${it.ticks ? `, marked with ${it.ticks} tick${it.ticks > 1 ? 's' : ''}` : ''}`)
        break
      }
      case 'angle': {
        const span = norm360(it.a2 - it.a1)
        const on = near([it.x, it.y], it)
        const size = Math.abs(span - 90) < 3 ? 'a right angle' : span < 90 ? 'an acute angle' : Math.abs(span - 180) < 3 ? 'a straight angle' : span < 180 ? 'an obtuse angle' : 'more than half a turn'
        lines.push(`angle mark${label(it) || ' without a label'}${on ? ` at ${on}` : at(it)}, ${size} between the directions ${ways(it.a1)} and ${ways(it.a2)}`)
        break
      }
      case 'circle':
      case 'pulley':
        lines.push(`${it.t}${label(it)}${at(it)}`)
        break
      case 'spring':
        lines.push(`spring${label(it)}${between([it.x1, it.y1], [it.x2, it.y2], it)}, ${lies(it.x2 - it.x1, it.y2 - it.y1)}`)
        break
      // (the drawings in space and the pictures of statistics are made of typed numbers and nothing else)
      case 'space':
        lines.push(`a drawing in space${it.bare ? '' : ', with x, y and z axes'}; what is hidden is dashed`, ...describeScene(it.o))
        break
      case 'stat':
        lines.push(describeStat(it))
        break
      case 'solid': {
        const round = !['box', 'pyramid', 'prism'].includes(it.kind)
        const said = [it.la && `${round ? 'radius' : it.kind === 'pyramid' ? 'side of the base' : 'width'} ${it.la}`, it.lb && `depth ${it.lb}`, it.lh && `height ${it.lh}`].filter(Boolean)
        lines.push(`${it.kind === 'box' ? 'rectangular box' : it.kind === 'prism' ? 'triangular prism' : it.kind === 'pyramid' ? 'pyramid with a square base' : it.kind}${label(it)}${at(it)}${said.length ? `, marked ${said.join(', ')}` : ''}`)
        break
      }
      case 'arc': {
        const on = near([it.x, it.y], it)
        lines.push(`${it.pie ? 'sector' : it.ends ? `arrow for turning ${it.ends === 1 ? 'counterclockwise' : 'clockwise'}` : 'arc'}${label(it)}${on ? ` round ${on}` : at(it)}`)
        break
      }
      case 'key': {
        const said = it.rows.filter((r) => r.s).map((r) => `${COLOR_NAMES[r.c]}${r.d ? ' dashed' : ''} ${r.l ? 'line' : 'arrow'} means "${r.s}"`)
        lines.push(`key of the colors${said.length ? `: ${said.join('; ')}` : ', nothing written in it yet'}`)
        break
      }
      case 'text':
        lines.push(`text "${it.text}"${at(it)}`)
        break
      case 'comp':
        lines.push(`${COMPONENT_NAME[it.kind]}${label(it)}${it.kind === 'switch' ? (it.open ? ' (open)' : ' (closed)') : ''}${at(it)}`)
        break
      // (what the wires join is said below)
      case 'wire':
        if (!f.items.some((i) => i.t === 'comp')) lines.push(`wire${between(it.pts[0], it.pts.at(-1), it)}`)
        break
      case 'ray': {
        const legs = it.pts.slice(1).map((p, k) => ways(deg(p[0] - it.pts[k][0], p[1] - it.pts[k][1])))
        // the places of a lens and the named points that it goes through
        const marks = f.items.flatMap((l) => (l.t === 'point' && l.label ? [[[l.x, l.y], `point ${l.label}`]] : l.t === 'lens' ? [[[l.x, l.y], 'the middle of the lens'], ...(l.f ? [[[l.x - l.f, l.y], 'the focal point on the left'], [[l.x + l.f, l.y], 'the focal point on the right']] : [])] : []))
        const through = marks.filter(([p]) => it.pts.slice(1).some((q, k) => distToSeg(p, it.pts[k], q) < 0.25)).map(([, name]) => name)
        lines.push(`ray${label(it)}${at(it)}, ${legs.filter((l, k) => l !== legs[k - 1]).join(', then ')}${through.length ? `; it goes through ${through.join(' and ')}` : ''}`)
        break
      }
      case 'mirror':
        lines.push(`mirror${label(it)}${at(it)}, ${lies(it.x2 - it.x1, it.y2 - it.y1)}`)
        break
      case 'interface':
        lines.push(`interface between media${it.n1 || it.n2 ? ` (${it.n1 || '?'} | ${it.n2 || '?'})` : ''}${at(it)}, ${lies(it.x2 - it.x1, it.y2 - it.y1)}`)
        break
      case 'lens':
        lines.push(`${it.kind} lens${label(it)}${at(it)}${it.f ? ', its focal points marked F on both sides' : ''}`)
        break
      case 'wave': {
        const first = f.items.find((i) => i.t === 'wave')
        const more = it === first ? '' : `; compared with the first wave ${times(it.amp / first.amp)} high, its wavelength ${times(it.lambda / first.lambda)} long`
        lines.push(`wave${label(it)}${at(it)}, about ${Math.round((2 * it.len) / it.lambda) / 2} wavelengths long${more}`)
        break
      }
      default:
        lines.push(...onGraph(it, f, byId))
    }
    if (lines.length > had && look(it)) lines[had] += ` (${look(it)})`
  }
  lines.push(...lengths(f))
  if (f.items.some((i) => i.t === 'comp')) {
    const { edges, node } = circuitGraph(f)
    const names = new Map()
    for (const e of edges) for (const n of [e.a, e.b]) if (!names.has(n)) names.set(n, `node ${names.size + 1}`)
    if (edges.length) lines.push(`circuit connections: ${edges.map((e) => `${COMPONENT_NAME[e.c.kind]}${label(e.c)} joins ${names.get(e.a)} and ${names.get(e.b)}`).join('; ')}`)
    for (const c of f.items) if (c.t === 'comp' && c.kind === 'ground') lines.push(`the ground is ${names.has(node(c.x1, c.y1)) ? `connected to ${names.get(node(c.x1, c.y1))}` : 'not connected to anything'}`)
    for (const p of circuitProblems(f)) lines.push(`circuit problem: ${p}`)
  }
  for (const h of rayHits(f)) {
    const d = h.out - h.inc
    const how = h.inc < 3 && h.out < 3 ? 'along the normal' : Math.abs(d) < 4 ? 'at about the same angle to the normal as it came in' : d < 0 ? 'closer to the normal than it came in' : 'further from the normal than it came in'
    lines.push(`ray${label(h.ray)} meets the ${h.surface.t} and ${h.back ? 'turns back' : 'goes on through it'} ${how}`)
  }
  return lines
}

// What is plainly longer, among arrows of one kind: a sketch is drawn by eye, so nothing under a fifth is a difference
function lengths(f) {
  const kinds = new Map()
  for (const a of f.items) if (a.t === 'arrow') kinds.set(arrowKind(a), [...(kinds.get(arrowKind(a)) || []), a])
  return [...kinds].filter(([, l]) => l.length > 1 && l.every((a) => a.label)).map(([kind, list]) => {
    const groups = []
    for (const a of [...list].sort((p, q) => q.len - p.len)) {
      const g = groups.at(-1)
      if (g && a.len > g[0].len * 0.8) g.push(a)
      else groups.push([a])
    }
    const names = (g) => [...new Set(g.map((a) => a.label))].join(', ')
    const what = `lengths of the ${kind === 'force' ? 'arrows' : kind === 'vector' ? 'vectors' : kind + ' arrows'}`
    if (groups.length === 1) return `${what}: all about the same`
    const size = (g) => ((r) => (r > 0.6 ? 'shorter' : r > 0.4 ? 'about half as long' : 'much shorter'))(g[0].len / groups[0][0].len)
    return `${what}: ${names(groups[0])} the longest${groups[0].length > 1 ? ' (about the same)' : ''}, ${groups.slice(1).map((g) => `${names(g)} ${size(g)}`).join(', ')}`
  })
}

// What can be read on an axis: to a 200th of it or so
function reader(lo, hi) {
  const raw = (hi - lo) / 200
  const ten = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 5, 10].find((k) => k * ten >= raw * 0.999) * ten
  return (v) => tickText(Number((Math.round(v / step) * step).toPrecision(6)) + 0)
}

// the parts of a graph, by what stands on it
function onGraph(it, f, byId) {
  const a = it.t === 'axes' ? it : byId.get(it.axes)
  const v = varOf(a.xl)
  const [rx, ry] = [reader(a.xmin, a.xmax), reader(a.ymin, a.ymax)]
  const P = (x, y) => `(${rx(x)}; ${ry(y)})`
  const inside = (y) => Number.isFinite(y) && y >= a.ymin && y <= a.ymax
  // the places of a curve that are on the paper
  // … at its ends and at lines of the grid
  const places = (r, from, to, n) => {
    let s = stepOf(a, 'x')
    while ((to - from) / s > n) s *= 2
    while ((to - from) / s < n / 2.5) s /= 2
    const between = multiples(from, to, s).filter((x) => x > from + s / 4 && x < to - s / 4)
    return [from, ...between, to].map((x) => [x, r(x)]).filter((p) => inside(p[1])).map((p) => P(...p)).join(', ')
  }
  const graphs = f.items.filter((i) => i.t === 'curve' && !i.off && curveOf(i, a))
  const called = (c) => {
    const r = curveOf(c, a)
    return r?.name && !(sameLabel(r.name, a.yl) && graphs.length === 1) ? `the graph ${r.name}` : graphs.length > 1 ? `the ${['first', 'second', 'third'][graphs.indexOf(c)] || `${graphs.indexOf(c) + 1}th`} graph` : 'the graph'
  }
  switch (it.t) {
    case 'axes':
      return [`axes: horizontal ${it.xl}${it.xu ? ` (${it.xu})` : ''} from ${tickText(it.xmin)} to ${tickText(it.xmax)}, vertical ${it.yl}${it.yu ? ` (${it.yu})` : ''} from ${tickText(it.ymin)} to ${tickText(it.ymax)}${['x', 'y'].filter((k) => it['k' + k]).map((k) => `; the ${k === 'x' ? 'horizontal' : 'vertical'} axis is marked in steps of ${tickOn(it, k, stepOf(it, k))}`).join('')}. The places below are read from the axes, as well as an eye can`]
    case 'data': {
      const names = it.names && namesOf(it.pts)
      const said = it.pts.map((p, k) => (names && it.names !== 'only' ? `${names[k]} ${coordsText(p)} written beside it` : `${names ? names[k] + ' ' : p[2] ? p[2] + ' ' : ''}${P(p[0], p[1])}`))
      return [`points on the (${a.xl}, ${a.yl}) axes: ${said.join(', ') || 'none'}${it.join ? `; joined from left to right with ${it.join === 'smooth' ? 'a smooth curve' : 'straight lines'}` : ''}${it.out ? `; drawn as rings, left out of the fit by the student: ${it.out.map((k) => P(it.pts[k][0], it.pts[k][1])).join(', ')}` : ''}`]
    }
    case 'curve': {
      if (it.off) return []
      const r = curveOf(it, a)
      if (!r) return ['a function that is not drawn']
      const name = called(it)
      if (r.plane) {
        const { lines, fill } = planeIn(r.plane, a, it)
        const long = [...lines].sort((p, q) => q.pts.length - p.pts.length).slice(0, 4)
        const through = long.map((l) => { const n = long.length > 1 ? 4 : 8; return [...new Set(Array.from({ length: n }, (_, k) => P(...l.pts[Math.round((k * (l.pts.length - 1)) / (n - 1))])))].join(', ') }).join(' and ')
        if (!r.plane.area) return [`${name}: a curve through ${through || 'nothing here'}`]
        return [`a shaded area${fill.length ? '' : ' (nothing of it is seen here)'}${lines.length ? `, its border ${lines.every((l) => l.dash) ? 'dashed' : lines.some((l) => l.dash) ? 'partly dashed' : 'solid'}, through ${through}` : ''}`]
      }
      if (r.turn) {
        const [lo, hi] = [Math.max(it.from ?? a.ymin, a.ymin), Math.min(it.to ?? a.ymax, a.ymax)]
        const all = hi > lo ? Array.from({ length: 9 }, (_, k) => lo + ((hi - lo) * k) / 8).map((y) => [r.turn(y), y]).filter(([x]) => x >= a.xmin && x <= a.xmax) : []
        return [`${name}: a curve through ${all.map((p) => P(...p)).join(', ') || 'nothing here'}`]
      }
      if (r.vertical != null) return [`${name}: an upright line at ${v} = ${rx(r.vertical)}`]
      const [lo, hi] = [Math.max(it.from ?? a.xmin, a.xmin), Math.min(it.to ?? a.xmax, a.xmax)]
      const straight = lineOfCurve(it, a)
      return [`${name}: ${straight ? 'a straight line' : 'a curve'} from ${v} = ${rx(lo)} to ${v} = ${rx(hi)}, through ${(hi > lo && places(r.at, lo, hi, straight ? 4 : 12)) || 'nothing here'}`]
    }
    case 'area': {
      const A = areaOf(it, f)
      if (!A) return []
      const under = A.c.t === 'curve' ? called(A.c) : 'what goes through the points'
      return [`shaded area between ${under} and the horizontal axis from ${v} = ${rx(A.from)} to ${v} = ${rx(A.to)}${areaShown(A) ? `, ${tickText(A.value)}${areaUnit(a) ? ' ' + areaUnit(a) : ''} written in it` : ''}`]
    }
    case 'tangent': {
      const T = tangentOf(it, f)
      return T && inside(T.y) && T.x >= a.xmin && T.x <= a.xmax ? [`tangent of ${T.c.t === 'curve' ? called(T.c) : 'the curve through the points'}, touching it at ${P(T.x, T.y)}, with its slope written: ${slopeText(T.k, a)}`] : []
    }
    case 'geo': {
      const names = graphsIn(it, f).map((g) => ({ ...g, name: g.of?.t === 'curve' ? called(g.of) : g.name }))
      return describeGeo(it, geoPlaces(it, f), a, areaUnit(a), names, { x: rx, y: ry, say: sayNumber }).map((l) => `drawn on the graph: ${l}`)
    }
    case 'fit': {
      const [T, L] = [throughOf(it), lineOfFit(it)]
      const [lo, hi] = [Math.max(a.xmin, T.lo), Math.min(a.xmax, T.hi)]
      const said = it.eq ? sayings(fitParts(it), nearOf(it, byId.get(it.data)), a).filter((q) => it.eq.includes(q.id)).map((q) => (q.tex || `${q.left} = ${q.right}`).replace(/\{,\}/g, ',')) : []
      if (L && it.show) said.push(`slope ${tickText(Number(L.slope.toFixed(3)))}${slopeUnit(a) ? ' ' + slopeUnit(a) : ''}`)
      return [`${L ? 'straight line' : 'curve'} fitted to the points, from ${v} = ${rx(lo)} to ${v} = ${rx(hi)}, through ${(hi > lo && places(T.at, lo, hi, L ? 4 : 9)) || 'nothing here'}${said.length ? `; written beside it: ${said.join(', ')}` : ''}`]
    }
  }
  return []
}
