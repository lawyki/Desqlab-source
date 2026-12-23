// Writes public/courses.js: the national courses of the Finnish upper secondary school (LOPS 2021) with what each one
// covers and where that is in the lobbies. The contents come from the "covers" lists of lobbies/<id>/lobby.json.
// Run after changing a lobby's covers:  node extras/courses.mjs   (test/tutor.test.mjs notices when it was forgotten)
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

const NAMES = {
  MAY1: ['Luvut ja yhtälöt', 'Numbers and equations'], MAA02: ['Funktiot ja yhtälöt 1', 'Functions and equations 1'],
  MAA03: ['Geometria', 'Geometry'], MAA04: ['Analyyttinen geometria ja vektorit', 'Analytic geometry and vectors'],
  MAA05: ['Funktiot ja yhtälöt 2', 'Functions and equations 2'], MAA06: ['Derivaatta', 'The derivative'],
  MAA07: ['Integraalilaskenta', 'Integral calculus'], MAA08: ['Tilastot ja todennäköisyys', 'Statistics and probability'],
  MAA09: ['Talousmatematiikka', 'Financial mathematics'], MAA10: ['3D-geometria', '3D geometry'],
  MAA11: ['Algoritmit ja lukuteoria', 'Algorithms and number theory'], MAA12: ['Analyysi ja jatkuva jakauma', 'Analysis and continuous distributions'],
  FY1: ['Fysiikka luonnontieteenä', 'Physics as a science'], FY2: ['Fysiikka, ympäristö ja yhteiskunta', 'Physics, environment and society'],
  FY3: ['Energia ja lämpö', 'Energy and heat'], FY4: ['Voima ja liike', 'Force and motion'],
  FY5: ['Jaksollinen liike ja aallot', 'Periodic motion and waves'], FY6: ['Sähkö', 'Electricity'],
  FY7: ['Sähkömagnetismi ja valo', 'Electromagnetism and light'], FY8: ['Aine, säteily ja kvantittuminen', 'Matter, radiation and quantisation'],
}
const at = (f) => new URL('../' + f, import.meta.url)
const read = (f) => JSON.parse(fs.readFileSync(at(f), 'utf8'))

export function coursesSource() {
  const by = new Map(Object.keys(NAMES).map((k) => [k, []]))
  for (const id of read('lobbies/index.json')) {
    const lobby = read(`lobbies/${id}/lobby.json`)
    const titles = new Map(lobby.topics.map((t) => [t.id, t.title]))
    for (const c of lobby.covers || []) {
      const [code, ...rest] = c.item.split(' · ')
      const list = by.get(code.match(/^[A-Z]+\d+/)?.[0])
      if (list) list.push({ no: code, text: rest.join(' · '), lobby: id, topics: c.topics.map((t) => [t, titles.get(t) || t]) })
    }
  }
  const rows = [...by].map(([key, items]) => {
    items.sort((a, b) => a.no.localeCompare(b.no, 'en', { numeric: true }))
    const topics = new Map()
    for (const i of items) for (const [t, title] of i.topics) topics.set(`${i.lobby}/${t}`, title)
    const course = { id: key.replace(/^MAA0/, 'MAA'), key, fi: NAMES[key][0], en: NAMES[key][1], covers: items.map((i) => i.text), topics: [...topics].map(([id, title]) => ({ id, title })) }
    return '  ' + JSON.stringify(course) + ','
  })
  return `// Made by extras/courses.mjs from the lobbies: do not edit by hand.\n// The national courses (LOPS 2021): what each covers, and its topics in the lobbies ("<lobby>/<topic>").\nexport const COURSES = [\n${rows.join('\n')}\n]\nexport const courseOf = (id) => COURSES.find((c) => c.id === id || c.key === id) || null\n`
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  fs.writeFileSync(at('public/courses.js'), coursesSource())
  console.log('public/courses.js written')
}
