// The graphics card draws the fractals (public/iterui.js, the GPU button): the same counts and colours as
// iterate.js and paint() work out on the processor, for every pixel at once, so a zoom shows sharp pictures all the
// way. WebGL 2; the shader is written from the formula tree of cplx.js, never from the typed text.
//
//   glslOf(tree, { diff })   -> { code, v, d }: the lines of a shader that work the formula out for vec2 z and c
//                               (d: its derivative along x too, for Newton's method)
//   openGpu()                -> null without WebGL 2, or { canvas, can(spec, view, W), draw(job), done(fn), lost() }
//
// How deep it goes: a shader counts in 32-bit numbers, good for about 7 digits. z² + c goes far deeper than that:
// the orbit of the middle of the picture is worked out in 64 bits, and each pixel follows only its small distance
// from it (perturbation; when that distance outgrows the orbit it goes over to the orbit of 0, as Zhuoran describes).

const ESCAPE = 1e3
const NEAR = 2e-6 // Newton's method is there when a step is this small

// ---------------------------------------------------------------- a formula as shader code
const num = (v) => {
  const s = String(Number(v))
  return /[.e]/.test(s) ? s : s + '.0'
}
const ZERO = 'vec2(0.0)'
export function glslOf(tree, { diff = false } = {}) {
  const lines = []
  let n = 0
  const put = (v, d) => {
    const id = n++
    lines.push(`vec2 v${id} = ${v};`)
    if (diff) lines.push(`vec2 d${id} = ${d};`)
    return { v: `v${id}`, d: `d${id}` }
  }
  const whole = (b) => {
    const k = b.t === 'num' ? b.v : b.t === 'neg' && b.a.t === 'num' ? -b.a.v : NaN
    return Number.isInteger(k) && Math.abs(k) <= 64 ? k : null
  }
  const walk = (m) => {
    if (m.t === 'num') return { v: `vec2(${num(m.v)}, 0.0)`, d: ZERO }
    if (m.t === 'i') return { v: 'vec2(0.0, 1.0)', d: ZERO }
    if (m.t === 'const') return { v: `vec2(${num(m.name === 'pi' ? Math.PI : Math.E)}, 0.0)`, d: ZERO }
    if (m.t === 'z') return { v: 'z', d: 'vec2(1.0, 0.0)' }
    if (m.t === 'c') return { v: 'c', d: ZERO }
    const a = walk(m.a)
    if (m.t === 'neg') return put(`-${a.v}`, `-${a.d}`)
    if (m.t === 'fn') {
      const by = (f) => `cmul(${f}, ${a.d})`
      const name = m.name === 'log' ? 'ln' : m.name
      const v = `v${n}`
      const D = {
        exp: by(v), ln: `cdiv(${a.d}, ${a.v})`, lg: `cdiv(${a.d}, ${a.v}) / ${num(Math.LN10)}`, sqrt: `cdiv(${a.d}, 2.0 * ${v})`,
        sin: by(`c_cos(${a.v})`), cos: `-${by(`c_sin(${a.v})`)}`, tan: by(`(vec2(1.0, 0.0) + cmul(${v}, ${v}))`),
        sinh: by(`c_cosh(${a.v})`), cosh: by(`c_sinh(${a.v})`), tanh: by(`(vec2(1.0, 0.0) - cmul(${v}, ${v}))`),
        abs: `vec2(dot(${a.v}, ${a.d}) / length(${a.v}), 0.0)`, arg: `vec2(cdiv(${a.d}, ${a.v}).y, 0.0)`,
        re: `vec2(${a.d}.x, 0.0)`, im: `vec2(${a.d}.y, 0.0)`, conj: `vec2(${a.d}.x, -${a.d}.y)`,
      }[name]
      if (!D) throw new Error(`no shader for ${m.name}`)
      return put(`c_${name}(${a.v})`, D)
    }
    if (m.t === 'pow') {
      const k = whole(m.b)
      if (k != null) return put(`cpowi(${a.v}, ${k})`, `${num(k)} * cmul(cpowi(${a.v}, ${k - 1}), ${a.d})`)
      const b = walk(m.b)
      const v = `v${n}`
      return put(`cpow(${a.v}, ${b.v})`, `cmul(${v}, cmul(${b.d}, c_ln(${a.v})) + cmul(${b.v}, cdiv(${a.d}, ${a.v})))`)
    }
    const b = walk(m.b)
    if (m.t === 'add' || m.t === 'sub') {
      const s = m.t === 'add' ? '+' : '-'
      return put(`${a.v} ${s} ${b.v}`, `${a.d} ${s} ${b.d}`)
    }
    if (m.t === 'mul') return put(`cmul(${a.v}, ${b.v})`, `cmul(${a.d}, ${b.v}) + cmul(${a.v}, ${b.d})`)
    if (m.t === 'div') return put(`cdiv(${a.v}, ${b.v})`, `cdiv(${a.d} - cmul(v${n}, ${b.d}), ${b.v})`)
    throw new Error(`no shader for ${m.t}`)
  }
  const r = walk(tree)
  return { code: lines.join('\n  '), v: r.v, d: r.d }
}

const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
out vec4 pix;
uniform float uW, uR, uFloor, uTop, uGain, uLnD;
uniform vec2 uMid, uNum;
uniform int uMax;
uniform bool uAsC;
uniform vec3 uIn;
uniform sampler2D uRamp, uWheel;
const float E2 = ${num(ESCAPE * ESCAPE)};
const float LNE = ${num(Math.log(ESCAPE))};
vec2 cmul(vec2 a, vec2 b) { return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
vec2 cdiv(vec2 a, vec2 b) { return vec2(dot(a, b), a.y * b.x - a.x * b.y) / dot(b, b); }
vec2 cpowi(vec2 a, int n) {
  vec2 r = vec2(1.0, 0.0);
  for (int q = abs(n); q > 0; q >>= 1) { if ((q & 1) == 1) r = cmul(r, a); a = cmul(a, a); }
  return n < 0 ? vec2(r.x, -r.y) / dot(r, r) : r;
}
vec2 c_exp(vec2 a) { return exp(a.x) * vec2(cos(a.y), sin(a.y)); }
vec2 c_ln(vec2 a) { return vec2(log(length(a)), atan(a.y, a.x)); }
vec2 c_lg(vec2 a) { return c_ln(a) / ${num(Math.LN10)}; }
vec2 cpow(vec2 a, vec2 b) { return a == vec2(0.0) ? vec2(b.x > 0.0 ? 0.0 : 1.0, 0.0) : c_exp(cmul(b, c_ln(a))); }
vec2 c_sqrt(vec2 a) {
  float p = sqrt((length(a) + abs(a.x)) / 2.0);
  float q = p == 0.0 ? 0.0 : abs(a.y) / (2.0 * p);
  vec2 r = a.x >= 0.0 ? vec2(p, q) : vec2(q, p);
  return a.y < 0.0 ? vec2(r.x, -r.y) : r;
}
vec2 c_sin(vec2 a) { return vec2(sin(a.x) * cosh(a.y), cos(a.x) * sinh(a.y)); }
vec2 c_cos(vec2 a) { return vec2(cos(a.x) * cosh(a.y), -sin(a.x) * sinh(a.y)); }
vec2 c_tan(vec2 a) { return abs(a.y) > 20.0 ? vec2(0.0, sign(a.y)) : vec2(sin(2.0 * a.x), sinh(2.0 * a.y)) / (cos(2.0 * a.x) + cosh(2.0 * a.y)); }
vec2 c_sinh(vec2 a) { return vec2(sinh(a.x) * cos(a.y), cosh(a.x) * sin(a.y)); }
vec2 c_cosh(vec2 a) { return vec2(cosh(a.x) * cos(a.y), sinh(a.x) * sin(a.y)); }
vec2 c_tanh(vec2 a) { return abs(a.x) > 20.0 ? vec2(sign(a.x), 0.0) : vec2(sinh(2.0 * a.x), sin(2.0 * a.y)) / (cosh(2.0 * a.x) + cos(2.0 * a.y)); }
vec2 c_abs(vec2 a) { return vec2(length(a), 0.0); }
vec2 c_arg(vec2 a) { return vec2(atan(a.y, a.x), 0.0); }
vec2 c_re(vec2 a) { return vec2(a.x, 0.0); }
vec2 c_im(vec2 a) { return vec2(a.y, 0.0); }
vec2 c_conj(vec2 a) { return vec2(a.x, -a.y); }
vec2 away() { return (gl_FragCoord.xy / uW - 0.5) * 2.0 * uR; }
void show(float v) {
  if (v < 0.0) { pix = vec4(uIn, 1.0); return; }
  float u = clamp(log(1.0 + max(0.0, v - uFloor)) / uTop * uGain, 0.0, 1.0);
  pix = vec4(texelFetch(uRamp, ivec2(int(u * 1023.0 + 0.5), 0), 0).rgb, 1.0);
}
`
// the count of a point gone after k steps, made smooth as in iterate.js
const GONE = 'float(k) + 1.0 - log(log(m2) / 2.0 / LNE) / uLnD'
const SHADERS = {
  // z² + c: the distance from a reference orbit (uOrb: first the orbit of the middle, then, from uB, that of 0)
  deep: () => `${HEAD}
uniform sampler2D uOrb;
uniform int uLenA, uLenB;
vec2 orb(int i) { return texelFetch(uOrb, ivec2(i & 1023, i >> 10), 0).rg; }
void main() {
  vec2 dc = uAsC ? away() : vec2(0.0);
  vec2 dz = uAsC ? vec2(0.0) : away();
  int from = 0, len = uLenA, m = 0, k = 0;
  vec2 Z = orb(0);
  vec2 z = Z + dz;
  float m2 = dot(z, z);
  while (k < uMax && m2 < E2) {
    dz = cmul(2.0 * Z + dz, dz) + dc;
    m++;
    k++;
    Z = orb(from + m);
    z = Z + dz;
    m2 = dot(z, z);
    if (m2 < dot(dz, dz) || m == len - 1) { dz = z; from = uLenA; len = uLenB; m = 0; Z = orb(from); }
  }
  show(m2 < E2 ? -1.0 : ${GONE});
}`,
  step: (tree) => {
    const f = glslOf(tree)
    return `${HEAD}
vec2 f(vec2 z, vec2 c) {
  ${f.code}
  return ${f.v};
}
void main() {
  vec2 p = uMid + away();
  vec2 z = uAsC ? uNum : p;
  vec2 c = uAsC ? p : uNum;
  float m2 = 0.0;
  for (int k = 1; k <= uMax; k++) {
    z = f(z, c);
    m2 = dot(z, z);
    if (isnan(m2) || isinf(m2)) { show(float(k)); return; }
    if (m2 >= E2) { show(max(0.0, ${GONE})); return; }
  }
  show(-1.0);
}`
  },
  newton: (tree) => {
    const g = glslOf(tree, { diff: true })
    return `${HEAD}
void main() {
  vec2 z = uMid + away();
  vec2 c = vec2(0.0);
  for (int k = 1; k <= uMax; k++) {
    ${g.code.replace(/\n/g, '\n  ')}
    vec2 s = cdiv(${g.v}, ${g.d});
    if (isnan(s.x) || isinf(s.x) || isnan(s.y) || isinf(s.y)) break;
    z -= s;
    if (length(s) < ${num(NEAR)} * max(1.0, length(z))) {
      float a = length(z) < 1e-6 ? 0.0 : degrees(atan(z.y, z.x));
      int h = (int(floor(a + 0.5)) + 720) % 360;
      int q = clamp(int(floor(54.5 - 7.0 * log2(1.0 + float(k)))), 0, 63);
      pix = vec4(texelFetch(uWheel, ivec2(q, h), 0).rgb, 1.0);
      return;
    }
  }
  pix = vec4(uIn, 1.0);
}`
  },
}

// is the rule exactly z² + c?
export const plainSquare = (t) => {
  const sq = (n) => n.t === 'pow' && n.a.t === 'z' && n.b.t === 'num' && n.b.v === 2
  return t?.t === 'add' && ((sq(t.a) && t.b.t === 'c') || (sq(t.b) && t.a.t === 'c'))
}
// the orbit of one point under z² + c in 64-bit numbers: at least two points of it, up to where it has gone
export function reference(z, c, max) {
  const out = [z[0], z[1]]
  let [x, y] = z
  for (let k = 0; k <= max; k++) {
    const t = x * x - y * y + c[0]
    y = 2 * x * y + c[1]
    x = t
    out.push(x, y)
    if (x * x + y * y > ESCAPE * ESCAPE) break
  }
  return out
}

// ---------------------------------------------------------------- the card
export function openGpu() {
  const canvas = document.createElement('canvas')
  const gl = canvas.getContext('webgl2', { antialias: false, depth: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' })
  if (!gl) return null
  let gone = false
  canvas.addEventListener('webglcontextlost', () => (gone = true))
  const make = (type, src) => {
    const s = gl.createShader(type)
    gl.shaderSource(s, src)
    gl.compileShader(s)
    return s
  }
  const vert = make(gl.VERTEX_SHADER, `#version 300 es
void main() { gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2.0 - 1.0, 0.0, 1.0); }`)
  gl.bindVertexArray(gl.createVertexArray())
  const programs = new Map()
  // null: this formula has no shader (or the card would not take it), so the processor draws it
  const program = (key, src) => {
    if (programs.has(key)) return programs.get(key)
    let made = null
    try {
      const p = gl.createProgram()
      gl.attachShader(p, vert)
      gl.attachShader(p, make(gl.FRAGMENT_SHADER, src()))
      gl.linkProgram(p)
      if (gl.getProgramParameter(p, gl.LINK_STATUS)) {
        const at = {}
        made = { p, at: (name) => (at[name] ??= gl.getUniformLocation(p, name)) }
      }
    } catch (e) {}
    if (programs.size > 40) programs.clear()
    programs.set(key, made)
    return made
  }
  const texture = () => {
    const x = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, x)
    for (const q of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, q, gl.NEAREST)
    for (const q of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, q, gl.CLAMP_TO_EDGE)
    return x
  }
  const kept = new Map() // colours already on the card
  const colours = (bytes, w, h) => {
    let x = kept.get(bytes)
    if (!x) {
      x = texture()
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, w, h, 0, gl.RGB, gl.UNSIGNED_BYTE, bytes)
      kept.set(bytes, x)
    }
    return x
  }
  const orbTex = texture()
  const shaderOf = (spec) => {
    if (spec.kind === 'newton') return program('n' + JSON.stringify(spec.tree), () => SHADERS.newton(spec.tree))
    if (plainSquare(spec.tree)) return program('deep', SHADERS.deep)
    return program('s' + JSON.stringify(spec.tree), () => SHADERS.step(spec.tree))
  }
  return {
    canvas,
    lost: () => gone || gl.isContextLost(),
    // can the card draw this view: a formula it knows, and pixels far enough apart for its numbers
    can(spec, view, W) {
      if (gone || !shaderOf(spec)) return false
      if (spec.kind !== 'newton' && plainSquare(spec.tree)) return true
      return (2 * view.r) / W > 5e-7 * Math.max(1, Math.abs(view.cx) + view.r, Math.abs(view.cy) + view.r)
    },
    // W: the side of the canvas; size: how many pixels of it to use (fewer while the picture moves); y0, rows: a
    // strip of it, from the top. ramp and wheel: the colours, as paint() has them; inside: [r, g, b]
    draw({ spec, view, W, size = W, y0 = 0, rows = size, floor, dark, ramp, wheel, inside }) {
      const pr = shaderOf(spec)
      if (!pr || gone) return false
      if (canvas.width !== W) canvas.width = canvas.height = W
      gl.useProgram(pr.p)
      gl.viewport(0, 0, size, size)
      gl.enable(gl.SCISSOR_TEST)
      gl.scissor(0, size - y0 - rows, size, rows)
      const f = (name, v) => gl.uniform1f(pr.at(name), v)
      f('uW', size)
      f('uR', view.r)
      f('uFloor', floor)
      f('uTop', Math.log1p(Math.max(1, spec.max - floor)))
      f('uGain', dark ? 1.08 : 1)
      f('uLnD', Math.log(spec.degree || 2))
      gl.uniform2f(pr.at('uMid'), view.cx, view.cy)
      const own = spec.kind === 'c' ? spec.z0 : spec.c
      gl.uniform2f(pr.at('uNum'), own[0], own[1])
      gl.uniform1i(pr.at('uMax'), spec.max)
      gl.uniform1i(pr.at('uAsC'), spec.kind === 'c' ? 1 : 0)
      gl.uniform3f(pr.at('uIn'), inside[0] / 255, inside[1] / 255, inside[2] / 255)
      const bind = (unit, name, x) => {
        gl.activeTexture(gl.TEXTURE0 + unit)
        gl.bindTexture(gl.TEXTURE_2D, x)
        gl.uniform1i(pr.at(name), unit)
      }
      gl.activeTexture(gl.TEXTURE0)
      const rampX = colours(ramp, ramp.length / 3, 1)
      const wheelX = colours(wheel, 64, 360)
      bind(0, 'uRamp', rampX)
      bind(1, 'uWheel', wheelX)
      if (spec.kind !== 'newton' && plainSquare(spec.tree)) {
        const mid = [view.cx, view.cy]
        const c = spec.kind === 'c' ? mid : spec.c
        const a = reference(spec.kind === 'c' ? spec.z0 : mid, c, spec.max)
        const b = reference([0, 0], c, spec.max)
        const n = (a.length + b.length) / 2
        const h = Math.ceil(n / 1024)
        const data = new Float32Array(1024 * h * 2)
        data.set(a)
        data.set(b, a.length)
        bind(2, 'uOrb', orbTex)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, 1024, h, 0, gl.RG, gl.FLOAT, data)
        gl.uniform1i(pr.at('uLenA'), a.length / 2)
        gl.uniform1i(pr.at('uLenB'), b.length / 2)
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      return true
    },
    // calls fn(ms) once the card has finished what it was given
    done(fn) {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
      gl.flush()
      const t0 = performance.now()
      const look = () => {
        if (gone || !sync) return fn(performance.now() - t0)
        const s = gl.clientWaitSync(sync, 0, 0)
        if (s === gl.TIMEOUT_EXPIRED) return requestAnimationFrame(look)
        gl.deleteSync(sync)
        fn(performance.now() - t0)
      }
      requestAnimationFrame(look)
    },
  }
}
