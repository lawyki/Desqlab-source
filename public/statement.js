// How a statement reads on the page: pipe tables, **bold**, "- " lists, bare addresses and measured points are drawn as what
// they mean. For showing only: what is stored, edited and graded stays the text.
// The input has to be sanitised already; tags are carried over whole and all that is added is written here.
// A table is a figure.dq-data with one <table> per data set; one written sideways has <th scope="row"> and no <thead>.
// Long data is .folded: the page shows its first values (.dq-peek), and the whole table stands before them, hidden on the
// screen only, for the spreadsheet, copying and paper.
// data-group="2": the columns repeat in groups of two (t, y, t, y). The string functions need no DOM.

import { runOf } from './display.js'

const TAG = /<\/?([a-zA-Z][a-zA-Z0-9]*)(?:"[^"]*"|'[^']*'|[^'">])*>/g
const LINE_ENDS = new Set(['br', 'div', 'p'])
const ICON = {
  copy: '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><rect x="5.500" y="5.500" width="8" height="8" rx="1.500"/><path d="M3.500 10.500h-1v-8h8v1"/></svg>',
  sheet: '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M13.500 7V4A1.500 1.500 0 0 0 12 2.500H4A1.500 1.500 0 0 0 2.500 4v8A1.500 1.500 0 0 0 4 13.500h3M2.500 6h11M6 2.500v11M9 13l1.800-2.200 1.200 1 2-2.800"/></svg>',
  play: '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3.200v9.600l7.500-4.800z"/></svg>',
  open: '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.500 3.500h-3v9h9v-3M9 3h4v4M13 3 7.500 8.500"/></svg>',
}

// ---------------------------------------------------------------- lines
const MOST_READ = 2e7 // characters looked at while looking for tables, points and lists (runFrom)
// [{ text, end }]: end is the tag that ended the line. Text keeps its inline tags (a formula is an <img>)
function linesOf(html) {
  const out = []
  let last = 0
  for (const m of html.matchAll(TAG)) {
    if (!LINE_ENDS.has(m[1].toLowerCase())) continue
    out.push({ text: html.slice(last, m.index), end: m[0] })
    last = m.index + m[0].length
  }
  out.push({ text: html.slice(last), end: '' })
  out.left = MOST_READ
  return out
}
const isBr = (tag) => /^<br/i.test(tag)
const plain = (line) => line.replace(/&nbsp;/g, ' ').trim()

// the lines from `from` on that match, blank ones between them skipped as long as they are no empty line on the page.
// { items, last }: last is the place of the last line that matched
function runFrom(lines, from, match) {
  const items = []
  let last = from
  let breaks = 0
  for (let i = from; i < lines.length; i++) {
    // every line may begin a run, and each run reads on from there: a long statement made of runs that come to nothing
    // would hold the page for minutes. What is left after this much is shown as the lines it is.
    if ((lines.left -= lines[i].text.length + 40) < 0) return { items: [], last: from }
    const text = plain(lines[i].text)
    if (text) {
      const item = match(text)
      if (item == null || breaks > 1) break
      items.push(item)
      last = i
      breaks = 0
    }
    if (isBr(lines[i].end)) breaks++
  }
  // the run is lifted out of its lines: that only works when it leaves no <div> open or closed twice
  const ends = lines.slice(from, last).map((l) => l.end).filter((t) => !isBr(t))
  const net = ends.reduce((n, t) => n + (t[1] === '/' ? -1 : 1), 0)
  return net === 0 ? { items, last } : { items: [], last: from }
}

// ---------------------------------------------------------------- text inside a line
// f gets the line with every tag replaced by a stand-in, so nothing in an attribute is read as text
function onText(line, f) {
  if (line.includes('\0')) return line
  const tags = []
  const masked = line.replace(TAG, (t) => `\0${tags.push(t) - 1}\0`)
  return f(masked).replace(/\0(\d+)\0/g, (_, i) => tags[i])
}
const bold = (s) => s.replace(/\*\*(?=[^\s*])([^*]+?)\*\*/g, (all, x) => (/\s$/.test(x) ? all : `<strong>${x}</strong>`))

// no quote, bracket or stand-in in an address: it goes into an attribute as it is
const URL_RE = /https?:\/\/(?:&amp;|[^\s"'<>&\0])+/g
function trimUrl(url) {
  let n = url.length
  let open = url.split(')').length - url.split('(').length // closing brackets without an opening one
  for (; n; n--) {
    const c = url[n - 1]
    if (c === ')' && open > 0) open--
    else if (!'.,;:!?*'.includes(c) || url.slice(Math.max(0, n - 5), n) === '&amp;') break
  }
  return url.slice(0, n)
}
// the site it really leads to: what stands before an @ is a name to sign in with, and a \ ends the site like a /
const hostOf = (url) => url.replace(/^https?:\/\//, '').split(/[/?#\\]/)[0].replace(/^.*@/, '').replace(/^www\./, '')
// what a long address says for itself: the site, and the file it ends in
function shortUrl(url) {
  const file = url.split(/[?#]/)[0].replace(/^https?:\/\/[^/]*\/?/, '').split('/').pop()
  return /\.[a-z0-9]{2,5}$/i.test(file) && file.length < 40 ? `${hostOf(url)}/…/${file.replace(/%20/g, ' ')}` : hostOf(url)
}
const link = (url, inner, cls) => `<a class="${cls}" href="${url}" target="_blank" rel="noopener noreferrer">${inner}</a>`
const links = (s) =>
  s.replace(URL_RE, (all) => {
    const url = trimUrl(all)
    return hostOf(url) ? link(url, shortUrl(url), 'dq-url') + all.slice(url.length) : all
  })

const inline = (line) => onText(line, (s) => (/<a\b/i.test(line) ? bold(s) : links(bold(s))))

// "Video 2.A: https://…": the name is the link
function namedLink(text) {
  const m = /^([^<>:\0]{1,80}):\s*(https?:\/\/\S+)$/.exec(text)
  if (!m) return null
  const url = trimUrl(m[2])
  if (url !== m[2] || url.replace(URL_RE, '') || !hostOf(url)) return null
  const video = /\.(?:mp4|webm|mov|m4v)(?:[?#]|$)/i.test(url)
  return `<div class="dq-material">${link(url, `${video ? ICON.play : ICON.open}<span>${m[1]}</span><small>${hostOf(url)}</small>`, 'dq-open')}</div>`
}

// ---------------------------------------------------------------- tables
const NUMBER = /^[−–+-]?\d+(?:[  ]\d{3})*(?:[.,]\d+)?$/
const numeric = (cell) => NUMBER.test(plain(cell))
const decimals = (cell) => /[.,]\d+$/.exec(plain(cell))?.[0] || ''
const balanced = (cell) => {
  let n = 0
  for (const m of cell.matchAll(TAG)) if (!/^(?:img|br|hr)$/i.test(m[1])) n += m[0][1] === '/' ? -1 : 1
  return n === 0
}

// "| a | b |" -> its cells, or null
function cellsOf(text) {
  if (text[0] !== '|') return null
  let cells
  onText(text, (s) => ((cells = s.replace(/^\||\|\s*$/g, '').split('|')), s))
  if (!cells) return null
  const tags = text.match(TAG) || []
  cells = cells.map((c) => c.replace(/\0(\d+)\0/g, (_, i) => tags[i]).replace(/^(?:\s|&nbsp;)+|(?:\s|&nbsp;)+$/g, ''))
  return cells.length > 1 && cells.every(balanced) ? cells : null
}
const isRule = (cells) => cells.every((c) => /^:?[-–—]+:?$/.test(c))
// "0.7, 0.057": one measured point
function pointOf(text) {
  const m = /^([−-]?\d+(?:[.,]\d+)?)(?:,\s+|\s*;\s*)([−-]?\d+(?:[.,]\d+)?)$/.exec(text)
  return m && [m[1], m[2]]
}

// how many columns repeat: t, y, t, y -> 2; 0 when they do not
function groupOf(head) {
  for (let p = 2; p <= head.length / 2; p++) if (head.length % p === 0 && head.every((h, i) => h && h === head[i % p])) return p
  return 0
}

// numbers in a column stand on their decimal point: the digits a value lacks are kept as room after it (statement.css)
function room(rows, group) {
  const width = Math.max(0, ...rows.map((r) => r.length))
  const longest = []
  for (let c = 0; c < width; c++) {
    const at = group ? c % group : c
    for (const r of rows) if (numeric(r[c] || '') && decimals(r[c]).length > (longest[at] || '').length) longest[at] = decimals(r[c])
  }
  return (cell, c) => {
    const most = longest[group ? c % group : c] || ''
    return numeric(cell) && most ? most.slice(decimals(cell).length) : ''
  }
}

// long data is there to be worked with, not to be read: more than ten rows of nothing but numbers, a few quantities wide.
// One row per measurement (repeated pairs one under the other), or null
const PEEK = 6
function dataOf(rows, group) {
  const wide = group || Math.max(0, ...rows.map((r) => r.length))
  if (wide < 2 || wide > 4) return null
  const all = []
  for (let c = 0; c < rows[0].length; c += wide) for (const r of rows) if (r.slice(c, c + wide).some(Boolean)) all.push(r.slice(c, c + wide))
  return all.length > 10 && all.every((r) => r.every((x) => !x || numeric(x))) ? all : null
}
// a quantity is a row here: its name, its first values and its last one
function peekHtml(head, data) {
  const cell = (x, k) => `<td${k > 2 ? ' class="more"' : ''}>${inline(x)}</td>`
  const row = (_, c) => `<tr>${head ? `<th scope="row">${inline(head[c])}</th>` : ''}${data.slice(0, PEEK).map((r, k) => cell(r[c], k)).join('')}<td class="dots" aria-hidden="true">…</td>${cell(data.at(-1)[c], 0)}</tr>`
  return `<table class="dq-peek"><tbody>${data[0].map(row).join('')}</tbody></table>`
}

function tableHtml({ head, rows, group = 0, caption = '', tools }) {
  const sideways = head && !numeric(head[0]) && head.length > 2 && head.slice(1).every(numeric) && rows.every((r) => !numeric(r[0]))
  const body = sideways ? [head, ...rows] : rows
  const pad = sideways ? () => '' : room(rows, group)
  const starts = (c) => group && c && c % group === 0
  const td = (cell, c) => {
    const p = pad(cell, c)
    const cls = [numeric(cell) ? 'n' : '', starts(c) ? 'g' : ''].filter(Boolean).join(' ')
    return `<td${cls ? ` class="${cls}"` : ''}${p ? ` data-room="${p}"` : ''}>${inline(cell)}</td>`
  }
  const numbers = head?.map((_, c) => rows.some((r) => numeric(r[c] || '')))
  const thead = head && !sideways ? `<thead><tr>${head.map((h, c) => `<th scope="col" class="${numbers[c] ? 'n' : ''}${starts(c) ? ' g' : ''}">${inline(h)}</th>`).join('')}</tr></thead>` : ''
  const tbody = body.map((r) => `<tr>${r.map((cell, c) => (sideways && !c ? `<th scope="row">${inline(cell)}</th>` : td(cell, c))).join('')}</tr>`).join('')
  const data = tools && !sideways ? dataOf(rows, group) : null
  const button = (what, icon, name, said) => `<button type="button" class="${said ? 'btn small' : 'ibtn'}" ${what}${said ? '' : ` aria-label="${name}" title="${name}"`}>${icon}${said ? `<span>${name}</span>` : ''}</button>`
  const copy = button('data-copy-table', ICON.copy, 'Copy the table')
  const sheet = button('data-sheet-table', ICON.sheet, 'Open in the spreadsheet', data)
  const words = caption ? `<figcaption>${inline(caption)}</figcaption>` : ''
  const whole = `<div class="dq-data-scroll" tabindex="0" role="group" aria-label="Table"><table${group ? ` data-group="${group}"` : ''}>${thead}<tbody>${tbody}</tbody></table></div>`
  if (data) {
    const bar = `<div class="dq-data-bar"><span class="dq-data-count">${data.length} data points</span>${sheet}${button('data-all-table aria-expanded="false"', '', 'Show all', true)}${copy}</div>`
    return `<figure class="dq-data long folded">${words ? `<div class="dq-data-top">${words}</div>` : ''}<div class="dq-data-card">${whole}${peekHtml(head, data)}${bar}</div></figure>`
  }
  const top = words + (tools ? `<span class="dq-data-tools">${copy}${sheet}</span>` : '')
  return `<figure class="dq-data${sideways ? ' sideways' : ''}${body.length > 10 ? ' long' : ''}${caption ? '' : ' bare'}">${top ? `<div class="dq-data-top">${top}</div>` : ''}${whole}</figure>`
}

// pipe rows from line i on: { last, head, rows, group } or null
function pipeTable(lines, i) {
  let { items, last } = runFrom(lines, i, cellsOf)
  if (items.length < 3 || !isRule(items[1])) return null
  // the blank line between two tables is not stored: a second rule means that the row over it heads the next table
  const next = items.findIndex((r, k) => k > 2 && isRule(r))
  if (next > 0) {
    let left = next - 1
    ;({ items, last } = runFrom(lines, i, (t) => (left-- > 0 ? cellsOf(t) : null)))
    if (items.length < 3) return null
  }
  const [head, , ...rows] = items
  const width = Math.max(...[head, ...rows].map((r) => r.length))
  const full = (r) => [...r, ...Array(width - r.length).fill('')]
  return { last, head: full(head), rows: rows.map(full), group: groupOf(full(head)) }
}
// five or more measured points, one per line: a long list goes into two or three pairs of columns, read downwards
function pointTable(lines, i) {
  const { items, last } = runFrom(lines, i, pointOf)
  if (items.length < 5) return null
  const pairs = items.length > 20 ? 3 : items.length > 10 ? 2 : 1
  const tall = Math.ceil(items.length / pairs)
  const rows = Array.from({ length: tall }, (_, r) => Array.from({ length: pairs }, (_, p) => items[p * tall + r] || ['', '']).flat())
  return { last, head: null, rows, group: 2 }
}

const bullet = (text) => /^[-•]\s+(\D.*)$/.exec(text)?.[1] ?? null
const wholeBold = (text) => /^\*\*([^*]+)\*\*$/.exec(text)?.[1] ?? null

// Sanitised statement HTML -> the HTML the page shows. tools: false leaves the buttons out (copying, a picture)
export function layOut(html, { tools = true } = {}) {
  const s = String(html ?? '')
  if (!/[|*]|https?:|(?:^|>)\s*[-•\d−]/.test(s)) return s
  const lines = linesOf(s)
  let out = ''
  // a block ends its line by itself: its <br> would show as an empty line
  const block = (h, last) => (out += h + (isBr(lines[last].end) ? '' : lines[last].end))
  for (let i = 0; i < lines.length; i++) {
    const text = plain(lines[i].text)
    if (!text || runOf(text)) {
      out += lines[i].text + lines[i].end
      continue
    }
    const title = wholeBold(text)
    if (title) {
      // a bold line right over a table is its caption
      const at = lines.findIndex((l, k) => k > i && plain(l.text))
      const table = at > 0 && at - i < 3 && lines.slice(i, at).every((l) => isBr(l.end)) && pipeTable(lines, at)
      if (table) {
        block(tableHtml({ ...table, caption: title, tools }), table.last)
        i = table.last
        continue
      }
    }
    const table = pipeTable(lines, i) || pointTable(lines, i)
    if (table) {
      block(tableHtml({ ...table, tools }), table.last)
      i = table.last
      continue
    }
    const list = runFrom(lines, i, bullet)
    if (list.items.length > 1 && list.items.every(balanced)) {
      block(`<ul class="dq-list">${list.items.map((x) => `<li>${inline(x)}</li>`).join('')}</ul>`, list.last)
      i = list.last
      continue
    }
    const named = namedLink(text)
    if (named) block(named, i)
    else out += inline(lines[i].text) + lines[i].end
  }
  return out
}

// ---------------------------------------------------------------- a table for a spreadsheet
export const cellText = (cell) => {
  const copy = cell.cloneNode(true)
  for (const img of copy.querySelectorAll('img')) img.replaceWith(img.getAttribute('alt') || '')
  return copy.textContent.replace(/\s+/g, ' ').trim()
}
// a <table> of layOut's as tab separated text, one column per quantity: repeated pairs one under the other, a
// sideways table turned
export function tableText(table) {
  let rows = [...table.rows].map((r) => [...r.cells].map(cellText))
  const group = Number(table.dataset.group) || 0
  if (table.closest('.sideways')) rows = rows[0].map((_, c) => rows.map((r) => r[c]))
  else if (group) {
    const head = table.tHead ? [rows.shift().slice(0, group)] : []
    const stacked = []
    for (let c = 0; c < rows[0].length; c += group) for (const r of rows) stacked.push(r.slice(c, c + group))
    rows = [...head, ...stacked.filter((r) => r.some(Boolean))]
  }
  return rows.map((r) => r.join('\t')).join('\n')
}
