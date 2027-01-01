// The ready-made drawings that Physics shows on its first page: three for the graph builder, three for the figure
// builder. Each opens in its builder and can be changed there. No DOM: the pictures and the windows are strings.
// The builders stand here without a task: what is drawn goes into a new one (explore in public/app.js).
// fig: what opens. pic: how its small picture differs, because words keep their size when it gets smaller.

import * as F from './figure.js'

const graph = (axes, ...items) => ({ w: 14, h: 10, items: [{ t: 'axes', id: 'ax', graph: true, u: 1, x: 1.5, y: 1, w: 12, h: 8, ...axes }, ...items.map((i) => ({ axes: 'ax', ...i }))] })

const MEASURED = [[0.02, 0.5], [0.04, 1.1], [0.06, 1.4], [0.08, 2], [0.1, 2.4], [0.12, 3.1]] // 25 N/m

export const PATTERNS = [
  {
    id: 'throw', tool: 'graph', name: 'Throw straight up', line: 'Slide the starting speed',
    fig: graph({ xl: 't', xu: 's', yl: 'h', yu: 'm', xmin: 0, xmax: 4, ymin: 0, ymax: 16, p: [['v_0', 15, 0, 25]] }, { t: 'curve', id: 'c1', f: 'v_0t-\\frac{1}{2}gt^2', c: 0 }, { t: 'tangent', id: 't1', curve: 'c1', x: 1 }),
    pic: { sx: 1, sy: 5 },
  },
  {
    id: 'distance', tool: 'graph', name: 'Distance as an area', line: 'Pull the points of the motion',
    fig: graph({ xl: 't', xu: 's', yl: 'v', yu: 'm/s', xmin: 0, xmax: 14, ymin: 0, ymax: 16 }, { t: 'data', id: 'd1', pts: [[0, 0], [4, 12], [9, 12], [12, 0]], join: true }, { t: 'area', id: 'a1', curve: 'd1', from: 0, to: 12 }),
    pic: { sx: 5, sy: 5 },
  },
  {
    id: 'spring', tool: 'graph', name: 'Spring constant', line: 'Type your own points',
    fig: graph({ xl: 'x', xu: 'm', yl: 'F', yu: 'N', xmin: 0, xmax: 0.14, ymin: 0, ymax: 4 }, { t: 'data', id: 'd1', pts: MEASURED }, { t: 'fit', id: 'l1', data: 'd1', ...F.leastSquares(MEASURED), show: true }),
    pic: { sx: 0.05, sy: 1 },
  },
  {
    id: 'slope', tool: 'figure', name: 'Forces on a slope', line: 'Turn the arrows, change the angle',
    fig: { w: 14, h: 10, items: [{ t: 'incline', id: 'i1', x: 1.5, y: 1.5, len: 11, angle: 30 }, { t: 'body', id: 'b1', x: 7.06, y: 5.87, w: 2, h: 2, rot: 30 }, { t: 'arrow', id: 'g1', from: 'b1', dir: 270, len: 3, label: 'G', c: 1 }, { t: 'arrow', id: 'n1', from: 'b1', dir: 120, len: 2.6, label: 'N', c: 3 }, { t: 'arrow', id: 'f1', from: 'b1', dir: 30, len: 1.5, label: 'F_μ', c: 2 }] },
    pic: { crop: [36, 20, 300, 214] },
  },
  {
    id: 'circuit', tool: 'figure', name: 'Lamp and meters', line: 'Add parts, move the wires',
    fig: { w: 14, h: 10, items: [{ t: 'comp', id: 'e1', kind: 'battery', x1: 2, y1: 4, x2: 2, y2: 6 }, { t: 'comp', id: 'a1', kind: 'ammeter', x1: 5, y1: 8, x2: 7, y2: 8 }, { t: 'comp', id: 'l1', kind: 'lamp', x1: 9, y1: 4, x2: 9, y2: 6 }, { t: 'comp', id: 'v1', kind: 'voltmeter', x1: 12, y1: 4, x2: 12, y2: 6 }, { t: 'wire', id: 'w1', pts: [[2, 6], [2, 8], [5, 8]] }, { t: 'wire', id: 'w2', pts: [[7, 8], [9, 8], [9, 6]] }, { t: 'wire', id: 'w3', pts: [[9, 4], [9, 2], [2, 2], [2, 4]] }, { t: 'wire', id: 'w4', pts: [[9, 7], [12, 7], [12, 6]] }, { t: 'wire', id: 'w5', pts: [[12, 4], [12, 3], [9, 3]] }] },
    pic: { crop: [30, 30, 300, 210] },
  },
  {
    id: 'lens', tool: 'figure', name: 'Image of a lens', line: 'Move the object, draw the rays',
    fig: { w: 17, h: 9, items: [{ t: 'lens', id: 'o1', x: 7, y: 5, h: 7, f: 3 }, { t: 'ray', id: 'r1', pts: [[2, 7], [7, 7], [14.5, 2]] }, { t: 'ray', id: 'r2', pts: [[2, 7], [7, 5], [14.5, 2]] }, { t: 'arrow', id: 'a1', x: 2, y: 5, dir: 90, len: 2, c: 1, bold: true, lock: true }, { t: 'arrow', id: 'a2', x: 14.5, y: 5, dir: 270, len: 3, c: 2, bold: true, lock: true }] },
    pic: { crop: [26, 0, 384, 240] },
  },
]
export const patternOf = (id) => PATTERNS.find((p) => p.id === id) || null

const kept = new Map()
// the small picture, on no paper of its own
export function pictureOf(p) {
  if (!kept.has(p.id)) {
    const small = p.tool === 'graph' ? { ...p.fig, w: 9.6, h: 6.4, crop: [20, 8, 232, 160], items: p.fig.items.map((i) => (i.t === 'axes' ? { ...i, x: 1.2, y: 0.8, w: 7, h: 4.8, ...p.pic } : { ...i, show: false })) } : { ...p.fig, ...p.pic }
    kept.set(p.id, F.render(F.clean(small), { transparent: true }).replace(/ role="img" aria-label="[^"]*"/, ' aria-hidden="true"'))
  }
  return kept.get(p.id)
}

const TOOLS = [
  { id: 'graph', name: 'Graph builder', line: 'Functions, measurements, fits, areas', blank: 'Empty graph', icon: '<path d="M2.5 2.5v11h11"/><path d="M4.5 11C7 11 6.5 4.5 9 4.5s2 4 4.5 4"/>' },
  { id: 'figure', name: 'Figure builder', line: 'Forces, circuits, rays of light', blank: 'Empty figure', icon: '<path d="M2 13h12V5z"/><path d="M7.5 7.5 4 3M4 6V3h3"/>' },
]
// ink: turns the colours of a picture over for the dark theme (onPaper in public/figureui.js)
export const windowsHtml = (ink) => `<div class="bws">${TOOLS.map((t) => `<section class="quest vizwin bwin a-none" aria-labelledby="bw-${t.id}"><header><span class="bw-ic" aria-hidden="true"><svg viewBox="0 0 16 16">${t.icon}</svg></span><span class="bw-n"><h2 id="bw-${t.id}">${t.name}</h2><span>${t.line}</span></span><button type="button" class="vz-lens" data-build="${t.id}">${t.blank}</button></header><div class="vz-row">${PATTERNS.filter((p) => p.tool === t.id).map((p) => `<button type="button" class="vz-tile" data-build="${t.id}" data-pattern="${p.id}"><span class="vz-pic bw-pic" data-of="${p.id}">${ink(pictureOf(p))}</span><span class="vz-t">${p.name}</span><span class="vz-l">${p.line}</span></button>`).join('')}</div></section>`).join('')}</div>`
export const repaint = (host, ink) => host.querySelectorAll('.bw-pic').forEach((x) => (x.innerHTML = ink(pictureOf(patternOf(x.dataset.of)))))
