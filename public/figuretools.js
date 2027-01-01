// Every tool of the Figure editor (public/figureui.js) beyond those that stand in its dock: their names, the words they
// are found by, their groups in "All parts", and the small picture of each, drawn as the thing itself is drawn
// (public/figure.js), so a new part needs no icon. No DOM: test/figuretools.test.mjs looks for a part without a name.

import * as F from './figure.js'
import { isPart, PARTS } from './figureparts.js'
import { MAKES, START } from './figureshape.js'
import { finder } from './partsearch.js'
import { ALSO, FINNISH } from './partwords.js'

// id: [name, other words it is found by]
export const MORE = {
  picture: ['Picture', 'image photo screenshot file paste'],
  grapher: ['Grapher', 'graph function plot curve points fit'],
  pen: ['Pen', 'draw by hand freehand sketch'],
  curve: ['Curve', 'smooth bend spline path field line'],
  // lines and marks
  surface: ['Surface', 'ground floor table wall plane'],
  distance: ['Distance', 'length measure dimension lever arm height'],
  three: ['Three directions', 'right left hand rule fist fingers thumb index middle force field current velocity magnetic axes xyz 3d perpendicular out into page'],
  spinning: ['Turning direction', 'rotation torque moment arrow angular velocity'],
  ring: ['Open point', 'ring interval excluded'],
  scale: ['Number line', 'axis interval inequality'],
  // shapes
  isosceles: ['Isosceles triangle', ''],
  square: ['Square', ''],
  parallelogram: ['Parallelogram', ''],
  trapezium: ['Trapezium', 'trapezoid'],
  regular: ['Regular polygon', 'hexagon pentagon octagon'],
  semicircle: ['Half circle', 'semicircle'],
  sector: ['Sector', 'pie slice'],
  ellipse: ['Ellipse', 'oval orbit'],
  parabola: ['Parabola', 'throw trajectory'],
  brace: ['Brace', 'curly bracket'],
  prism: ['Prism', 'triangular solid'],
  // constructions
  midpoint: ['Midpoint', 'middle half'],
  perp: ['Perpendicular', 'normal height right angle'],
  para: ['Parallel', ''],
  bisector: ['Perpendicular bisector', 'middle half'],
  anglebisector: ['Angle bisector', 'half'],
  touching: ['Tangent', 'touches circle'],
  reflect: ['Mirror in a line', 'reflection symmetry'],
  // motion
  ball: ['Ball', 'sphere projectile'],
  cart: ['Cart', 'trolley wagon'],
  weight: ['Weight', 'load mass hanging'],
  beam: ['Beam', 'rod plank bar lever'],
  support: ['Support', 'pivot fulcrum hinge lever'],
  pendulum: ['Pendulum', 'swing'],
  person: ['Person', 'human man woman student'],
  car: ['Car', 'vehicle'],
  bicycle: ['Bicycle', 'bike'],
  boat: ['Boat', 'ship sail'],
  // everyday things
  runner: ['Runner', 'run running person sprint athlete'],
  skier: ['Skier', 'ski skiing snow slope'],
  parachutist: ['Parachutist', 'parachute skydiver falling drag'],
  truck: ['Truck', 'lorry vehicle'],
  bus: ['Bus', 'coach vehicle'],
  train: ['Train', 'locomotive railway metro'],
  sled: ['Sled', 'sledge toboggan snow'],
  plane: ['Plane', 'airplane aircraft jet flying'],
  helicopter: ['Helicopter', 'rotor flying hover'],
  rocket: ['Rocket', 'space launch thrust'],
  satellite: ['Satellite', 'orbit space'],
  balloon: ['Hot air balloon', 'balloon buoyancy rising'],
  road: ['Road', 'street lane traffic highway asphalt'],
  rails: ['Railway track', 'rails train'],
  trafficlight: ['Traffic light', 'traffic lights signal stop red green yellow'],
  roadsign: ['Road sign', 'speed limit traffic sign'],
  streetlamp: ['Street lamp', 'street light lamppost'],
  house: ['House', 'home building cottage'],
  tower: ['Tall building', 'tower skyscraper block of flats'],
  tree: ['Tree', 'plant shadow'],
  spruce: ['Spruce', 'tree fir pine christmas'],
  hill: ['Hill', 'slope mound ground'],
  mountain: ['Mountain', 'peak summit height'],
  cliff: ['Cliff', 'edge drop height rock'],
  bridge: ['Bridge', 'crossing river arch'],
  water: ['Water', 'sea lake river pool'],
  dam: ['Dam', 'hydroelectric water power reservoir'],
  stairs: ['Stairs', 'steps staircase'],
  ladder: ['Ladder', 'leaning wall rungs'],
  lift: ['Lift', 'elevator cable'],
  crane: ['Crane', 'lifting load construction'],
  windturbine: ['Wind turbine', 'windmill power energy'],
  sun: ['Sun\u200b', 'star light solar'],
  moon: ['Moon', 'orbit space'],
  earth: ['Earth', 'planet globe world orbit gravity'],
  cloud: ['Cloud', 'sky weather rain'],
  lightning: ['Lightning', 'thunder storm bolt flash'],
  swing: ['Swing', 'playground pendulum'],
  slide: ['Slide', 'playground'],
  trampoline: ['Trampoline', 'jump bounce elastic'],
  hoop: ['Basketball hoop', 'basket throw'],
  goal: ['Goal', 'football soccer hockey net'],
  looptrack: ['Track with a loop', 'loop roller coaster circular'],
  bucket: ['Bucket', 'pail water'],
  hammer: ['Hammer', 'tool nail hit'],
  wrench: ['Wrench', 'spanner tool torque lever'],
  oneway: ['Positive direction', 'one directional direction axis coordinate single 1d plus minus negative sign up down along'],
  key: ['Color key', 'legend colors meaning explain'],
  directions: ['Directions x and y', 'coordinate axes positive components tilted turned'],
  // measuring
  forcemeter: ['Force meter', 'spring scale newton dynamometer'],
  scales: ['Scales', 'balance weigh mass'],
  stopwatch: ['Stopwatch', 'timer clock time'],
  ruler: ['Ruler', 'length measure'],
  thermometer: ['Thermometer', 'temperature'],
  gauge: ['Pressure gauge', 'manometer meter'],
  geiger: ['Geiger counter', 'radiation detector'],
  tape: ['Tape measure', 'measuring tape length distance'],
  // circuits
  cell: ['Battery with resistance', 'internal cell emf'],
  adjustable: ['Adjustable source', 'variable voltage power supply'],
  solar: ['Solar cell', 'panel photovoltaic'],
  rheostat: ['Variable resistor', 'adjustable rheostat potentiometer'],
  thermistor: ['Thermistor', 'ntc ptc temperature resistor'],
  ldr: ['Photoresistor', 'ldr light dependent resistor'],
  varcap: ['Variable capacitor', 'adjustable'],
  coil: ['Inductor', 'coil'],
  corecoil: ['Inductor with a core', 'coil iron'],
  fuse: ['Fuse', ''],
  led: ['LED', 'light emitting diode'],
  twoway: ['Two-way switch', 'changeover'],
  motor: ['Motor', ''],
  generator: ['Generator', 'dynamo'],
  ohmmeter: ['Ohmmeter', 'resistance meter'],
  oscilloscope: ['Oscilloscope', 'screen signal'],
  device: ['Empty component', 'box unknown other'],
  crossing: ['Wire crossing', 'bridge jump'],
  ground: ['Ground', 'earth zero potential'],
  // light
  hollowmirror: ['Concave mirror', 'curved spherical hollow'],
  roundmirror: ['Convex mirror', 'curved spherical'],
  glassprism: ['Glass prism', 'dispersion triangle'],
  glassblock: ['Glass block', 'slab refraction water'],
  screen: ['Screen', 'wall'],
  eye: ['Eye', 'observer'],
  bulb: ['Light source', 'bulb lamp'],
  laser: ['Laser', 'beam'],
  slits: ['Slits', 'double slit single interference diffraction'],
  grating: ['Diffraction grating', 'interference'],
  planefronts: ['Plane wavefronts', 'waves'],
  roundfronts: ['Circular wavefronts', 'waves ripples point source'],
  // sound
  pulse: ['Pulse', 'wave'],
  standing: ['Standing wave', 'string harmonic node'],
  openpipe: ['Open pipe', 'standing wave air column flute'],
  closedpipe: ['Closed pipe', 'standing wave air column resonance'],
  fork: ['Tuning fork', 'sound'],
  speaker: ['Loudspeaker', 'sound'],
  // heat and gases
  beaker: ['Beaker', 'glass water liquid container'],
  kettle: ['Kettle', 'boil water heating'],
  ice: ['Ice', 'ice cube melting frozen'],
  flame: ['Flame', 'fire burner'],
  hotplate: ['Hot plate', 'heater stove'],
  calorimeter: ['Calorimeter', 'insulated thermos'],
  gascylinder: ['Cylinder with a piston', 'gas pressure volume'],
  particles: ['Particles in a box', 'gas molecules atoms'],
  utube: ['U-tube', 'manometer pressure liquid'],
  transfer: ['Block arrow', 'energy transfer heat work'],
  bars: ['Energy bars', 'bar chart diagram'],
  // electricity and magnetism
  positive: ['Positive charge', 'plus point'],
  negative: ['Negative charge', 'minus point'],
  plusplate: ['Positive plate', 'charged capacitor plus'],
  minusplate: ['Negative plate', 'charged capacitor minus'],
  intopage: ['Into the page', 'cross vector current'],
  outofpage: ['Out of the page', 'dot vector current'],
  fieldin: ['Field into the page', 'magnetic cross'],
  fieldout: ['Field out of the page', 'magnetic dot'],
  fieldside: ['Uniform field', 'homogeneous electric magnetic lines'],
  fieldradial: ['Radial field', 'electric point charge gravity lines'],
  fieldround: ['Circular field', 'magnetic wire current lines'],
  fielddipole: ['Dipole field', 'magnet electric lines'],
  barmagnet: ['Bar magnet', 'north south poles'],
  horseshoe: ['Horseshoe magnet', 'north south poles'],
  compass: ['Compass', 'needle north'],
  loop: ['Wire loop', 'current circle'],
  solenoid: ['Solenoid', 'coil turns'],
  coresolenoid: ['Electromagnet', 'coil solenoid iron core'],
  ironcore: ['Iron core', 'transformer'],
  transformer: ['Transformer', 'coils primary secondary'],
  // atoms
  proton: ['Proton', 'particle'],
  neutron: ['Neutron', 'particle'],
  electron: ['Electron', 'particle beta'],
  positron: ['Positron', 'particle beta plus'],
  alpha: ['Alpha particle', 'helium radiation'],
  photon: ['Photon', 'gamma radiation x-ray light quantum wavy'],
  nucleus: ['Nucleus', 'nucleons'],
  atom: ['Atom', 'bohr model shells electrons'],
  levels: ['Energy levels', 'diagram spectrum electron volt'],
  // logic
  and: ['AND gate', 'logic'],
  or: ['OR gate', 'logic'],
  not: ['NOT gate', 'logic inverter'],
  nand: ['NAND gate', 'logic'],
  nor: ['NOR gate', 'logic'],
}
// The keys of the new everyday tools, the same as in the graph builder where it has them
export const MORE_KEYS = { pen: 'd', curve: 'u' }
// "All parts": every tool in its group, in the order they are shown. The subject's own groups come first.
export const ALL = {
  Draw: ['point', 'line', 'arrow', 'text', 'label', 'pen', 'curve', 'picture'],
  'Lines and marks': ['angle', 'surface', 'distance', 'spinning', 'ring', 'scale', 'brace', 'oneway', 'directions', 'three', 'key'],
  Shapes: ['triangle', 'right', 'isosceles', 'rect', 'square', 'parallelogram', 'trapezium', 'polygon', 'regular', 'circle', 'semicircle', 'sector', 'arc', 'ellipse', 'parabola'],
  Constructions: MAKES,
  Solids: F.SOLIDS,
  Graph: ['grapher', 'axes', 'data', 'fit'],
  Forces: ['body', 'incline', 'spring', 'pulley'],
  Motion: ['ball', 'cart', 'weight', 'beam', 'support', 'pendulum'],
  'People and vehicles': ['person', 'runner', 'skier', 'parachutist', 'car', 'truck', 'bus', 'train', 'bicycle', 'sled', 'boat', 'plane', 'helicopter', 'rocket', 'satellite', 'balloon'],
  'Roads and buildings': ['road', 'rails', 'trafficlight', 'roadsign', 'streetlamp', 'house', 'tower', 'bridge', 'stairs', 'ladder', 'lift', 'crane', 'windturbine', 'dam'],
  'Nature and sky': ['tree', 'spruce', 'hill', 'mountain', 'cliff', 'water', 'sun', 'moon', 'earth', 'cloud', 'lightning'],
  'Play and tools': ['swing', 'slide', 'trampoline', 'hoop', 'goal', 'looptrack', 'bucket', 'hammer', 'wrench'],
  Measuring: ['forcemeter', 'scales', 'stopwatch', 'ruler', 'tape', 'thermometer', 'gauge', 'geiger'],
  Circuit: ['wire', ...F.COMPONENTS],
  'Light and waves': ['ray', 'mirror', 'interface', 'lens', 'wave', 'hollowmirror', 'roundmirror', 'glassprism', 'glassblock', 'screen', 'eye', 'bulb', 'laser', 'slits', 'grating', 'planefronts', 'roundfronts'],
  Sound: ['pulse', 'standing', 'openpipe', 'closedpipe', 'fork', 'speaker'],
  'Heat and gases': ['beaker', 'kettle', 'ice', 'flame', 'hotplate', 'calorimeter', 'gascylinder', 'particles', 'utube', 'transfer', 'bars'],
  'Charges and magnets': ['positive', 'negative', 'plusplate', 'minusplate', 'intopage', 'outofpage', 'fieldin', 'fieldout', 'fieldside', 'fieldradial', 'fieldround', 'fielddipole', 'barmagnet', 'horseshoe', 'compass', 'loop', 'solenoid', 'coresolenoid', 'ironcore', 'transformer'],
  Atoms: ['proton', 'neutron', 'electron', 'positron', 'alpha', 'photon', 'nucleus', 'atom', 'levels'],
  'Logic gates': ['and', 'or', 'not', 'nand', 'nor'],
}
const FIRST = { maths: ['Draw', 'Shapes', 'Lines and marks', 'Constructions', 'Solids', 'Graph'], physics: ['Draw', 'Lines and marks', 'Forces', 'Motion', 'Measuring', 'People and vehicles', 'Roads and buildings', 'Nature and sky', 'Play and tools'] }
export const groupsFor = (set) => [...FIRST[set], ...Object.keys(ALL).filter((g) => !FIRST[set].includes(g))]
// words for the tools of the dock, which have their names there
export const WORDS = { body: 'block box mass', incline: 'slope ramp', lamp: 'bulb', battery: 'cell', rect: 'rectangle', source: 'ac alternating', arrow: 'vector force', interface: 'surface refraction', ray: 'light', lens: 'converging diverging', wave: 'sine', wire: 'cable', axes: 'coordinate system graph' }

// what a tool in "All parts" makes: a line that is a surface, a point that is a ring …
const LINES = { surface: { surface: true }, distance: { dim: true }, oneway: { plus: true } }
export const isLine = (t) => Object.hasOwn(LINES, t)
export function freshItem(tool, x, y) {
  const s = structuredClone(START[tool] || {})
  const at = (more) => ({ ...more, x, y, ...s })
  if (isPart(tool)) return at({ t: 'part', kind: tool })
  if (F.SOLIDS.includes(tool)) return at({ t: 'solid', kind: tool })
  if (s.pts) return { t: 'poly', ...s, pts: s.pts.map((p) => [Math.round((p[0] + x) * 1e4) / 1e4, Math.round((p[1] + y) * 1e4) / 1e4]) }
  if (['semicircle', 'sector', 'spinning'].includes(tool)) return at({ t: 'arc' })
  if (tool === 'ring') return at({ t: 'point' })
  return at({ t: tool })
}
export const freshLine = (tool) => ({ t: isLine(tool) ? 'line' : tool, ...LINES[tool] })

// The picture of a tool, on a page of its own around the thing
const drawn = new Map()
const SMALL = { directions: 0.8, scale: 0.75, spinning: 1.1, standing: 0.9 } // how much of the tile it takes, where 1 is not right
export function picture(tool) {
  if (drawn.has(tool)) return drawn.get(tool)
  let items
  let [w, h] = [3.4, 2.4]
  if (F.COMPONENTS.includes(tool)) items = tool === 'ground' ? [{ t: 'comp', kind: tool, x1: 1.7, y1: 2.2, x2: 1.7, y2: 1.2 }] : [{ t: 'comp', kind: tool, x1: 0.3, y1: 1.1, x2: 3.1, y2: 1.1, open: tool === 'switch' }]
  else if (isPart(tool)) {
    const p = PARTS[tool]
    ;[w, h] = [Math.max(1.2, p.w + 0.35), Math.max(1.2, p.h + 0.35)]
    const up = tool === 'levels' // room for its numbers and the letter on top
    if (up) [w, h] = [w + 1.6, h + 0.9]
    items = [{ ...freshItem(tool, w / 2 + (up ? 0.7 : 0), h / 2 - (up ? 0.3 : 0)), rot: 0 }]
  } else if (tool === 'oneway') items = [{ ...freshLine(tool), x1: 0.9, y1: 1.2, x2: 2.5, y2: 1.2 }]
  else if (isLine(tool)) items = [{ ...freshLine(tool), x1: 0.3, y1: 1.3, x2: 3.1, y2: 1.3 }]
  else if (tool === 'curve') items = [{ t: 'pen', pts: [[0.3, 0.5], [1.2, 1.9], [2.2, 0.6], [3.1, 1.8]] }]
  else if (tool === 'key') items = [{ t: 'key', x: 0.7, y: 2.62, rows: [{ c: 1 }, { c: 2 }] }]
  else if (tool === 'scale') items = [{ t: 'scale', x: 0.5, y: 1.4, w: 2.2, min: 0, max: 2, step: 1 }]
  else if (tool === 'ring') items = [{ t: 'line', x1: 0.3, y1: 1.2, x2: 1.7, y2: 1.2 }, { t: 'point', x: 1.7, y: 1.2, open: true }]
  else if (MAKES.includes(tool)) {
    items = {
      midpoint: [{ t: 'line', x1: 0.3, y1: 0.6, x2: 3.1, y2: 1.8 }, { t: 'point', x: 1.7, y: 1.2 }],
      perp: [{ t: 'line', x1: 0.3, y1: 0.4, x2: 3.1, y2: 0.4 }, { t: 'line', x1: 1.7, y1: 0.4, x2: 1.7, y2: 2.1, c: 1 }, { t: 'angle', x: 1.7, y: 0.4, a1: 0, a2: 90, r: 0.4 }],
      para: [{ t: 'line', x1: 0.3, y1: 0.4, x2: 2.7, y2: 1.3 }, { t: 'line', x1: 0.7, y1: 1.1, x2: 3.1, y2: 2, c: 1 }],
      bisector: [{ t: 'line', x1: 0.3, y1: 1.2, x2: 3.1, y2: 1.2 }, { t: 'line', x1: 1.7, y1: 0.2, x2: 1.7, y2: 2.2, c: 1 }, { t: 'line', x1: 1, y1: 1, x2: 1, y2: 1.4 }, { t: 'line', x1: 2.4, y1: 1, x2: 2.4, y2: 1.4 }],
      anglebisector: [{ t: 'line', x1: 0.4, y1: 0.4, x2: 3.1, y2: 0.4 }, { t: 'line', x1: 0.4, y1: 0.4, x2: 2.2, y2: 2.2 }, { t: 'line', x1: 0.4, y1: 0.4, x2: 3, y2: 1.5, c: 1 }],
      touching: [{ t: 'circle', x: 1.5, y: 0.95, r: 0.8 }, { t: 'line', x1: 0.3, y1: 1.75, x2: 3.1, y2: 1.75, c: 1 }],
      reflect: [{ t: 'poly', pts: [[0.3, 0.5], [1.3, 0.5], [1.3, 1.9]] }, { t: 'line', x1: 1.7, y1: 0.2, x2: 1.7, y2: 2.2, dash: true }, { t: 'poly', pts: [[3.1, 0.5], [2.1, 0.5], [2.1, 1.9]], c: 1 }],
    }[tool]
  } else if (START[tool]?.pts) {
    const it = freshItem(tool, 0, 0)
    const [X, Y] = [0, 1].map((k) => it.pts.map((p) => p[k]))
    ;[w, h] = [Math.max(...X) - Math.min(...X) + 0.6, Math.max(...Y) - Math.min(...Y) + 0.6]
    items = [{ ...it, pts: it.pts.map((p) => [p[0] - Math.min(...X) + 0.3, p[1] - Math.min(...Y) + 0.3]) }]
  } else if (START[tool]?.r) {
    const r = START[tool].r
    const half = tool === 'semicircle'
    ;[w, h] = [tool === 'sector' ? 2.4 : 2 * r + 0.6, half ? r + 0.6 : tool === 'sector' ? 2.4 : 2 * r + 0.6]
    items = [freshItem(tool, tool === 'sector' ? 0.2 : w / 2, half || tool === 'sector' ? 0.3 : h / 2)]
  } else if (START[tool]?.w) {
    ;[w, h] = [START[tool].w + 0.5, START[tool].h + 0.5]
    items = [freshItem(tool, 0.25, 0.25)]
  } else return null
  const fig = F.clean({ w: 60, h: 40, items: items.map((i, k) => ({ id: 'i' + k, ...i })) })
  const U = F.UNIT
  const k = SMALL[tool] || 1
  const [W, H] = [(w * U) / k, (h * U) / k]
  const svg = F.render({ ...fig, w: 60, h: 40, crop: [Math.round(14 + (w * U) / 2 - W / 2), Math.round(14 + 40 * U - (h * U) / 2 - H / 2), Math.max(24, Math.round(W)), Math.max(24, Math.round(H))] }, { transparent: true }).replace(/ role="img" aria-label="[^"]*"/, ' aria-hidden="true" class="fig-pic"')
  drawn.set(tool, svg)
  return svg
}

// what "All parts" and the Catalog of ⌘K show for the words typed (public/partsearch.js)
export const search = finder(ALL, (id) => ({ also: `${MORE[id]?.[1] || ''} ${WORDS[id] || ''} ${ALSO[id] || ''}`, finnish: FINNISH[id] || '' }))
