// The graphics card draws the fractals (public/iterui.js, the GPU button): the same counts and colours as
// iterate.js and paint() work out on the processor, for every pixel at once, so a zoom shows sharp pictures all the
// way. WebGL 2; the shader is written from the formula tree of cplx.js, never from the typed text.
//
//   glslOf(tree, { diff })   -> { code, v, d }: the lines of a shader that work the formula out for vec2 z and c
//                               (d: its derivative along x too, for Newton's method)
//   glslApart(tree)          -> { code, d }: how far apart the formula takes two points that are very close
//   openGpu()                -> null without WebGL 2, or { canvas, way(spec, view, H), lowest(spec), draw(job), the
//                               sheets of world.js: sheets, begin, count, end, poll, blank, paint, peek,
//                               sample(job, w, h, fn), read(job, n), done(fn), lost() }
//
// Two ways to draw. 'near': every pixel steps by itself in 32-bit numbers, good for about 7 digits. 'deep': deep.js
// has worked out the orbit of one point with as many digits as it takes, and each pixel follows only its small
// distance from it, kept as a number and a power of two (so 10^-290 is as good as 1). When that distance outgrows the
// orbit it goes over to the orbit of 0, as Zhuoran describes; many steps are taken at once where deep.js allows it.

import { BLOCK, WORDS } from './bends.js'
import { TERMS, lessOne } from './parabolic.js'
import { newtonTree, plainSquare, longStep, wholePower, TEX_WIDE, bodies, toFix } from './deep.js'

export { plainSquare }

const ESCAPE = 1e3
const NEAR = 2e-6 // Newton's method is there when a step is this small

// ---------------------------------------------------------------- a formula as shader code
const num = (v) => {
  const s = String(Number(v))
  return /[.e]/.test(s) ? s : s + '.0'
}
const ZERO = 'vec2(0.0)'
// e^z and 2^z need no logarithm: the one of the base is known
const baseLog = (a) => {
  const v = a.t === 'const' ? (a.name === 'pi' ? Math.PI : Math.E) : a.t === 'num' ? a.v : 0
  return v > 0 ? (a.name === 'e' ? 1 : Math.log(v)) : null
}
export function glslOf(tree, { diff = false } = {}) {
  const lines = []
  let n = 0
  const put = (v, d) => {
    const id = n++
    lines.push(`vec2 v${id} = ${v};`)
    if (diff) lines.push(`vec2 d${id} = ${d};`)
    return { v: `v${id}`, d: `d${id}` }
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
      const k = wholePower(m.b)
      if (k != null) return put(`cpowi(${a.v}, ${k})`, `${num(k)} * cmul(cpowi(${a.v}, ${k - 1}), ${a.d})`)
      const b = walk(m.b)
      const v = `v${n}`
      const l = baseLog(m.a)
      if (l != null) return put(`c_exp(${num(l)} * ${b.v})`, `${num(l)} * cmul(${v}, ${b.d})`)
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

// The next distance from the reference, without ever taking the difference of two nearly equal numbers. In the
// shader: z and c are the reference's, p · dz and p · dc the distances (p is a power of two, dz and dc of ordinary
// size); the result is a distance in the same unit.
export function glslApart(tree) {
  const lines = []
  let n = 0
  const put = (v, d) => {
    const id = n++
    lines.push(`vec2 v${id} = ${v};`)
    if (d) lines.push(`vec2 d${id} = ${d};`)
    return { v: `v${id}`, d: d && `d${id}` }
  }
  const ONE = { v: 'vec2(1.0, 0.0)', d: null }
  const times = (a, b) => put(`cmul(${a.v}, ${b.v})`, a.d && b.d ? `cmul(${a.v}, ${b.d}) + cmul(${b.v}, ${a.d}) + p * cmul(${a.d}, ${b.d})` : a.d ? `cmul(${b.v}, ${a.d})` : b.d ? `cmul(${a.v}, ${b.d})` : null)
  const over = (a, b) => {
    const v = `v${n}`
    return put(`cdiv(${a.v}, ${b.v})`, b.d ? `cdiv(${a.d || ZERO} - cmul(${v}, ${b.d}), ${b.v} + p * ${b.d})` : a.d ? `cdiv(${a.d}, ${b.v})` : null)
  }
  const exp = (a) => {
    const v = `v${n}`
    return put(`c_exp(${a.v})`, a.d && `cmul(${v}, a_exp(${a.d}, p))`)
  }
  const ln = (a) => put(`c_ln(${a.v})`, a.d && `a_ln(${a.v}, ${a.d}, p)`)
  const scale = (a, k) => put(`${num(k)} * ${a.v}`, a.d && `${num(k)} * ${a.d}`)
  const walk = (m) => {
    if (m.t === 'num') return { v: `vec2(${num(m.v)}, 0.0)`, d: null }
    if (m.t === 'i') return { v: 'vec2(0.0, 1.0)', d: null }
    if (m.t === 'const') return { v: `vec2(${num(m.name === 'pi' ? Math.PI : Math.E)}, 0.0)`, d: null }
    if (m.t === 'z') return { v: 'z', d: 'dz' }
    if (m.t === 'c') return { v: 'c', d: 'dc' }
    const a = walk(m.a)
    if (m.t === 'neg') return put(`-${a.v}`, a.d && `-${a.d}`)
    if (m.t === 'fn') {
      const f = m.name === 'log' ? 'ln' : m.name
      if (f === 'exp') return exp(a)
      if (f === 'ln') return ln(a)
      if (f === 'lg') return scale(ln(a), 1 / Math.LN10)
      const D = {
        sin: `cmul(c_cos(${a.v}), a_sin(${a.d}, p, 1.0)) + cmul(c_sin(${a.v}), a_cos(${a.d}, p, 1.0))`,
        cos: `cmul(c_cos(${a.v}), a_cos(${a.d}, p, 1.0)) - cmul(c_sin(${a.v}), a_sin(${a.d}, p, 1.0))`,
        sinh: `cmul(c_cosh(${a.v}), a_sin(${a.d}, p, -1.0)) + cmul(c_sinh(${a.v}), a_cos(${a.d}, p, -1.0))`,
        cosh: `cmul(c_cosh(${a.v}), a_cos(${a.d}, p, -1.0)) + cmul(c_sinh(${a.v}), a_sin(${a.d}, p, -1.0))`,
        tan: `abs(${a.v}.y) > 18.0 ? vec2(0.0) : cdiv(a_sin(${a.d}, p, 1.0), cmul(c_cos(${a.v}), c_cos(${a.v} + p * ${a.d})))`,
        tanh: `abs(${a.v}.x) > 18.0 ? vec2(0.0) : cdiv(a_sin(${a.d}, p, -1.0), cmul(c_cosh(${a.v}), c_cosh(${a.v} + p * ${a.d})))`,
        sqrt: `a_sqrt(${a.v}, ${a.d}, p)`, abs: `a_abs(${a.v}, ${a.d}, p)`, arg: `vec2(a_ln(${a.v}, ${a.d}, p).y, 0.0)`,
        re: `vec2(${a.d}.x, 0.0)`, im: `vec2(${a.d}.y, 0.0)`, conj: `vec2(${a.d}.x, -${a.d}.y)`,
      }[f]
      if (!D) throw new Error(`no shader for ${m.name}`)
      return put(`c_${f}(${a.v})`, a.d && D)
    }
    if (m.t === 'pow') {
      const k = wholePower(m.b)
      if (k != null) {
        let r = null
        let x = a
        for (let q = Math.abs(k); q > 0; q >>= 1) {
          if (q & 1) r = r ? times(r, x) : x
          if (q > 1) x = times(x, x)
        }
        return k < 0 ? over(ONE, r) : r || ONE
      }
      const b = walk(m.b)
      const l = baseLog(m.a)
      return exp(l != null ? scale(b, l) : times(b, ln(a)))
    }
    const b = walk(m.b)
    if (m.t === 'add' || m.t === 'sub') {
      const s = m.t === 'add' ? '+' : '-'
      return put(`${a.v} ${s} ${b.v}`, a.d && b.d ? `${a.d} ${s} ${b.d}` : a.d || (b.d && `${s === '-' ? '-' : ''}${b.d}`))
    }
    if (m.t === 'mul') return times(a, b)
    if (m.t === 'div') return over(a, b)
    throw new Error(`no shader for ${m.t}`)
  }
  const r = walk(tree)
  return { code: lines.join('\n  '), d: r.d || ZERO }
}

// log |f(z, c)| for a value too large for the card (e^z of a point far to the right): functions of the shader, the
// last of them is float size(vec2 z, vec2 c). Good to a term or two of a sum, enough for a colour.
function glslSize(tree) {
  const fns = []
  const call = (body, type = 'float') => {
    const name = `s${fns.length}`
    fns.push(`${type} ${name}(vec2 z, vec2 c) { ${body} }`)
    return `${name}(z, c)`
  }
  const value = (t) => {
    const f = glslOf(t)
    return call(`${f.code} return ${f.v};`, 'vec2')
  }
  const walk = (t) => {
    if (t.t === 'neg') return walk(t.a)
    if (t.t === 'add' || t.t === 'sub') return `max(${walk(t.a)}, ${walk(t.b)})`
    if (t.t === 'mul') return `(${walk(t.a)} + ${walk(t.b)})`
    if (t.t === 'div') return `(${walk(t.a)} - ${walk(t.b)})`
    if (t.t === 'pow') {
      const k = wholePower(t.b)
      if (k != null) return `${num(k)} * ${walk(t.a)}`
      const l = baseLog(t.a)
      return l != null ? `${num(l)} * ${value(t.b)}.x` : `cmul(${value(t.b)}, c_ln(${value(t.a)})).x`
    }
    if (t.t === 'fn') {
      if (t.name === 'exp') return `${value(t.a)}.x`
      if (t.name === 'sin' || t.name === 'cos') return `(abs(${value(t.a)}.y) - 0.6931472)`
      if (t.name === 'sinh' || t.name === 'cosh') return `(abs(${value(t.a)}.x) - 0.6931472)`
    }
    return `big(${value(t)})`
  }
  const r = walk(tree)
  return `${fns.join('\n')}\nfloat size(vec2 z, vec2 c) { return ${r}; }`
}

const ARM = 2 ** 23
// how far along the colours an arm may go: on paper the last ones are as dark as the black shapes it runs between
const armEnd = (dark) => (dark ? 1 : 0.45)
const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
out vec4 pix;
uniform float uR, uFloor, uTop, uGain, uLnD;
uniform vec2 uSize, uShift, uMid, uNum;
uniform int uMax;
uniform bool uAsC, uRaw;
uniform vec3 uIn;
uniform sampler2D uRamp, uWheel;
// a coarser sheet of the same view, whose inside is believed where the set has no holes
uniform sampler2D uOver;
uniform ivec2 uOverN, uOverO; // its points (none: 0), and where its first one is
uniform float uOverPer;       // its points for one of this
uniform bool uAgain;          // it has the same points, counted with fewer steps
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
float big(vec2 a) { float m = max(abs(a.x), abs(a.y)); vec2 u = a / m; return log(m) + 0.5 * log(dot(u, u)); }
// where the pixel is from the middle, in halves of the picture's height
vec2 away() { return (gl_FragCoord.xy + uShift - 0.5 * uSize) / (0.5 * uSize.y); }
// a count for the page to read (sample), as the four bytes of the number
void raw(float v) { uint b = floatBitsToUint(v); pix = vec4(b & 255u, (b >> 8) & 255u, (b >> 16) & 255u, b >> 24) / 255.0; }
// a point that stays: STAYS when it is known to, SPENT when it only had no steps left (world.js gives more for those)
const float STAYS = -1.0, SPENT = -1.25;
// did all of the 25 points around it stay? -> 0 for no, STAYS, or SPENT when one of them only had no steps left
float within() {
  float all = STAYS;
  if (uOverN.x == 0) return 0.0;
  ivec2 m = ivec2(floor((gl_FragCoord.xy + uShift) * uOverPer));
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    ivec2 i = m + ivec2(x, y);
    if (i.x < 0 || i.y < 0 || i.x >= uOverN.x || i.y >= uOverN.y) return 0.0;
    uvec4 b = uvec4(texelFetch(uOver, (i + uOverO) % uOverN, 0) * 255.0 + 0.5);
    float v = uintBitsToFloat(b.x | (b.y << 8) | (b.z << 16) | (b.w << 24));
    if (abs(v + 1.0) > 0.3) return 0.0;
    all = min(all, v);
  }
  return all;
}
// Of z² + c: is the point o · r away from the place of uHeart and uDisc in one of the two largest black shapes
// (bodies in deep.js)? They are most of the black there is, and at their edge a point takes the longest to settle.
// Everything is over r: the value there, then what a step of r to the right and up adds, then the smaller terms
uniform bool uBody;
uniform vec3 uHeart, uAbout, uDisc; // (uAbout: x - 1/4, y and 2q + x - 1/4)
bool body(vec2 o, float r) {
  if (!uBody) return false;
  float n = dot(o, o), sure = -1e-5 * (1.0 + sqrt(n));
  if (uDisc.x + dot(uDisc.yz, o) + r * n < sure) return true;
  float q = 2.0 * dot(uAbout.xy, o) + r * n;
  return uHeart.x + dot(uHeart.yz, o) + r * (uAbout.z * n + q * q + q * o.x - 0.25 * o.y * o.y) < sure;
}
// … and ARM and its steps when it stays, but an arm of the set runs through its pixel
const float ARM = ${num(ARM)};
uniform float uArm;
void show(float v) {
  if (uRaw) { raw(v); return; }
  if (v < 0.0) { pix = vec4(uIn, 1.0); return; }
  float u = clamp(log(1.0 + max(0.0, (v < ARM ? v : v - ARM) - uFloor)) / uTop * uGain, 0.0, v < ARM ? 1.0 : uArm);
  pix = vec4(texelFetch(uRamp, ivec2(int(u * 1023.0 + 0.5), 0), 0).rgb, 1.0);
}
// is it known from another sheet of the same view, without counting? Then it is shown
bool known() {
  if (uAgain) {
    ivec2 i = ivec2(gl_FragCoord.xy + uShift);
    uvec4 b = uvec4(texelFetch(uOver, (i + uOverO) % uOverN, 0) * 255.0 + 0.5);
    float v = uintBitsToFloat(b.x | (b.y << 8) | (b.z << 16) | (b.w << 24));
    if (v < -1.1) return false; // it had no steps left
    show(v);
    return true;
  }
  float v = within();
  if (v == 0.0) return false;
  show(v);
  return true;
}
// the count of a point gone after k steps, made smooth as in iterate.js (l: the logarithm of its distance from 0)
float count(int k, float l) { return max(0.0, float(k) + 1.0 - log(max(l, LNE) / LNE) / uLnD); }
void root(vec2 z, int k) {
  float a = length(z) < 1e-6 ? 0.0 : degrees(atan(z.y, z.x));
  int h = (int(floor(a + 0.5)) + 720) % 360;
  // (which root: its direction, in thousandths)
  if (uRaw) { raw(float(k) + float(h) / 1000.0); return; }
  int q = clamp(int(floor(54.5 - 7.0 * log2(1.0 + float(k)))), 0, 63);
  pix = vec4(texelFetch(uWheel, ivec2(q, h), 0).rgb, 1.0);
}
`
// Points that stop after uSlice turns and go on in the next pass. A point that needs a million steps holds the card for
// 0.27 s when it is counted in one go, whatever stands beside it, and nothing can stop it on the way. In parts each pass
// is a short one, and the card is always full: a whole screen at 1.5e39 times took 1.5 s this way, against 27 s for a
// small picture in whole pieces (RTX 4060 Ti). Between the passes a point waits in the pixels of uS0 …; uS1.w is its
// count once it has one, WAITS until then
const WAITS = '-9.0'
const STATES = { deep: 5, light: 3 } // textures
const PARTED = (n) => {
  const all = Array.from({ length: n }, (_, i) => i)
  return HEAD.replace('out vec4 pix;', `vec4 pix;
${all.map((i) => `layout(location=${i}) out vec4 o${i};`).join('\n')}
uniform sampler2D ${all.map((i) => `uS${i}`).join(', ')};
uniform bool uFirst;
uniform int uSlice;
float told = ${WAITS};
int turn = 0;
vec4 state(sampler2D s) { return texelFetch(s, ivec2(gl_FragCoord.xy), 0); }`).replace('void raw(float v) {', 'void raw(float v) { told = v; return;')
}
const PARTED_MAIN = (n) => `
void main() {
  ${Array.from({ length: n }, (_, i) => `o${i} = `).join('')}vec4(0.0);
  if (!uFirst && state(uS1).w != ${WAITS}) { o1.w = state(uS1).w; return; }
  run();
  o1.w = told;
}`
// (which points still wait: nothing is drawn, only counted)
const WAITING = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D uS1;
void main() { if (texelFetch(uS1, ivec2(gl_FragCoord.xy), 0).w != ${WAITS}) discard; }`
const PUT = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
out vec4 pix;
uniform sampler2D uS1;
uniform ivec2 uFrom;
void main() {
  float v = texelFetch(uS1, ivec2(gl_FragCoord.xy) + uFrom, 0).w;
  uint b = floatBitsToUint(v == ${WAITS} ? -2.0 : v); // (one that still waits: not counted yet)
  pix = vec4(b & 255u, (b >> 8) & 255u, (b >> 16) & 255u, b >> 24) / 255.0;
}`
const NOT_A_NUMBER = (v) => `(isnan(${v}.x) || isinf(${v}.x) || isnan(${v}.y) || isinf(${v}.y))`
// z gone: its size from z itself, or, when that is more than the card can hold, from the point before it
const GONE = `show(count(k, ${NOT_A_NUMBER('z')} ? min(size(zp, c), 1e3) : big(z)));`
const rule = (tree, name = 'f') => {
  const f = glslOf(tree)
  return `vec2 ${name}(vec2 z, vec2 c) {
  ${f.code}
  return ${f.v};
}`
}
// a small distance is kept as d · 2^e; what comes out of e^x and the like for a distance a = p·d, over p
const DEEP = `
uniform sampler2D uOrb, uSkip;
uniform int uLenA, uFromB, uLenB, uLevels, uAt[24], uCount[24], uRe;
uniform float uRm;
uniform vec2 uOff, uC;
float pw(int h) { return h < -126 ? 0.0 : intBitsToFloat((min(h, 127) + 127) << 23); }
ivec2 cell(int i) { return ivec2(i & ${TEX_WIDE - 1}, i >> ${Math.log2(TEX_WIDE)}); }
vec4 orb(int i) { return texelFetch(uOrb, cell(i), 0); }
bool tiny(vec2 a) { return max(abs(a.x), abs(a.y)) < 0.1; }
const vec2 I1 = vec2(1.0, 0.0);
vec2 a_exp(vec2 d, float p) {
  vec2 a = p * d;
  if (!tiny(a)) return (c_exp(a) - I1) / p;
  return cmul(d, I1 + cmul(a, vec2(0.5, 0.0) + cmul(a, vec2(1.0 / 6.0, 0.0) + cmul(a, vec2(1.0 / 24.0, 0.0) + a / 120.0))));
}
// sin a and cos a - 1 (s = 1), sinh a and cosh a - 1 (s = -1)
vec2 a_sin(vec2 d, float p, float s) {
  vec2 a = p * d;
  if (!tiny(a)) return (s > 0.0 ? c_sin(a) : c_sinh(a)) / p;
  vec2 q = -s * cmul(a, a);
  return cmul(d, I1 + cmul(q, vec2(1.0 / 6.0, 0.0) + q / 120.0));
}
vec2 a_cos(vec2 d, float p, float s) {
  vec2 a = p * d;
  if (!tiny(a)) return ((s > 0.0 ? c_cos(a) : c_cosh(a)) - I1) / p;
  vec2 q = -s * cmul(a, a);
  return -s * cmul(cmul(a, d), vec2(0.5, 0.0) + cmul(q, vec2(1.0 / 24.0, 0.0) + q / 720.0));
}
vec2 a_ln(vec2 v, vec2 d, float p) {
  vec2 u = cdiv(d, v);
  vec2 a = p * u;
  if (!tiny(a)) return (c_ln(v + p * d) - c_ln(v)) / p;
  vec2 r = cmul(u, I1 - cmul(a, vec2(0.5, 0.0) - cmul(a, vec2(1.0 / 3.0, 0.0) - cmul(a, vec2(0.25, 0.0) - cmul(a, vec2(0.2, 0.0) - a / 6.0)))));
  // over the cut along the negative axis
  if (v.x < 0.0 && (v.y < 0.0) != (v.y + p * d.y < 0.0)) r.y += (v.y < 0.0 ? 6.2831853 : -6.2831853) / p;
  return r;
}
vec2 a_sqrt(vec2 v, vec2 d, float p) {
  if (d == vec2(0.0)) return d;
  vec2 a = c_sqrt(v), b = c_sqrt(v + p * d);
  return dot(a, b) < 0.0 ? (b - a) / p : cdiv(d, a + b);
}
vec2 a_abs(vec2 v, vec2 d, float p) {
  float s = length(v) + length(v + p * d);
  return vec2(s == 0.0 ? 0.0 : (2.0 * dot(v, d) + p * dot(d, d)) / s, 0.0);
}
vec2 d, q, c0;
int e;
float p;
// d back to ordinary size, its power of two with it; q is the distance of the c, in the same unit
void settle() {
  float s = max(abs(d.x), abs(d.y));
  if (s == 0.0) e = uRe;
  else {
    int h = int(floor(log2(s)));
    if (uAsC && e + h < uRe) h = uRe - e;
    e += h;
    d = h < -120 ? d * pw(100) * pw(-h - 100) : d * pw(-h);
  }
  p = pw(e);
  q = uAsC ? c0 * pw(uRe - e) : vec2(0.0);
}
`
const LAST = 300 // how many steps a point may still take to leave once the set is known to run through its pixel
// The arms of a Julia set of z² + c (parabolic.js), for a spec with arms: { near, dust, c }.
// w is half a pixel, and how far apart its points have come: where that is more than the way to the set, the set runs
// through the pixel, however thin it is there. Close to the balance point α millions of steps are taken in one (leap).
const CREEP = `
uniform bool uExact;
uniform int uP, uQ, uFar;
uniform float uPix, uRim, uT, uFarSize;
uniform vec2 uAl, uLog, uStepL, uLess, uG[${TERMS}], uH[${TERMS}], uFarA, uFarB, uFarS;
const float TAU = 6.283185307;
float wrap(float a) { return a - TAU * floor(a / TAU + 0.5); }
vec2 ofG(vec2 v, out vec2 d) {
  vec2 s = uG[${TERMS - 1}];
  d = vec2(0.0);
  for (int i = ${TERMS - 2}; i >= 0; i--) { d = cmul(d, v) + s; s = cmul(s, v) + uG[i]; }
  return s;
}
vec2 ofH(vec2 v, out vec2 d) {
  vec2 s = uH[${TERMS - 1}];
  d = vec2(0.0);
  for (int i = ${TERMS - 2}; i >= 0; i--) { d = cmul(d, v) + s; s = cmul(s, v) + uH[i]; }
  return s;
}
// l: ln t, part: half a pixel as a part of |t|. 1: an arm runs through it, 2: it stays, 0: neither is sure
int arm(vec2 l, float part) {
  float y = 0.0, lim = 1e9;
  if (uExact) {
    y = wrap(l.y);
    lim = 2.0 * uT * exp(-min(l.x, 80.0));
  } else {
    vec2 o = l + uLess;
    if (o.x < -6.9) y = wrap(l.y - 0.5 * exp(o.x) * sin(o.y) + 0.5 * uLog.y);
    else {
      if (o.x < 20.0) {
        vec2 a = c_exp(o), u = a + vec2(1.0, 0.0);
        part *= length(a) / max(length(u), 1e-30);
        o = c_ln(u);
      }
      // (the arms are on one side of u = 1 only)
      if (o.x * uLog.x < 0.0) return 0;
      float L = length(uLog);
      vec2 d = uLog / L;
      y = d.x * o.y - d.y * o.x;
      float m = -floor(y / (TAU * d.x) + 0.5);
      y += d.x * TAU * m;
      if (dot(d, o) + d.y * TAU * m <= 0.0) return 0;
      if (uT * L < 0.5) lim = 2.0 * uT * L;
    }
  }
  return part > abs(y) ? 1 : abs(y) > lim ? 2 : 0;
}
vec2 lessOne(vec2 a) {
  if (dot(a, a) > 1e-3) return c_exp(a) - vec2(1.0, 0.0);
  vec2 b = cmul(a, a);
  return a + b / 2.0 + cmul(a, b) / 6.0 + cmul(b, b) / 24.0;
}
// A point near α, at lv = ln v, half a pixel being part of |t|: on to where it leaves, z, w and the count of steps with
// it. 1 and 2 as above, 3: it took a leap
int leapFrom(vec2 lv, float part, out vec2 z, out float w, inout float k) {
  float q = float(uQ);
  vec2 l = uStepL - q * lv, v, d;
  int is = arm(l, part);
  if (is == 0 && uExact && l.x > 60.0) is = 2;
  if (is == 1) k += exp(min(l.x, 14.0));
  if (is > 0) return is;
  int phase = 0;
  if (!uExact) {
    // u = 1 + (Λ − 1)·t only turns and shrinks while it is large: many steps at once (as in parabolic.js)
    vec2 o = l + uLess, one = vec2(1.0, 0.0), u = o, less = vec2(0.0);
    if (o.x < 20.0) {
      vec2 a = c_exp(o);
      u = c_ln(one + a);
      less = c_ln(one - c_exp(-u));
    }
    float low = log(1.2 * max(6.0, uT * exp(uLess.x)));
    if (u.x > low) {
      if (uLog.x <= 0.0) return 2;
      float n = floor((u.x - low) / uLog.x);
      vec2 by = -n * uLog + c_ln(one - c_exp(n * uLog - u)) - less;
      l += by;
      lv -= by / q;
      phase = int(mod(min(n, 1e9), q));
      k += n;
    }
  }
  vec2 t = c_exp(l);
  float wide = length(t) * min(part, uExact ? part : 0.5);
  if (uExact) {
    if (t.x <= 0.0 || abs(t.y) >= uT) return 2;
    float out1 = sqrt(uT * uT - t.y * t.y), n = max(0.0, ceil(t.x - out1));
    vec2 to = vec2(n > 1e6 ? out1 - fract(t.x) : t.x - n, t.y);
    lv += c_ln(cdiv(t, to)) / q;
    t = to;
    phase = int(mod(min(n, 1e9), q));
    k += n;
  } else {
    vec2 less = c_exp(uLess), back = c_exp(-uLess);
    int i = 0;
    for (; i < 80 && length(t) >= uT; i++) {
      float move = length(vec2(1.0, 0.0) + cmul(t, less));
      if (wide > length(t) + 2.0 * uT) return 1;
      if (move < 0.02 && uLog.x > 0.0) return 2; // (settled into the q points beside α)
      float n = clamp(floor(0.4 * length(t) / max(move, 1e-20)), 1.0, 1e9);
      vec2 f = -lessOne(-n * uLog), to = t - cmul(f, t + back);
      lv += c_ln(cdiv(t, to)) / q;
      t = to;
      wide *= exp(-n * uLog.x);
      phase = (phase + int(mod(n, q))) % uQ;
      k += n;
    }
    if (i == 80) return 2;
  }
  lv.y += TAU * float((phase * uP) % uQ) / q;
  v = c_exp(lv);
  z = uAl + ofH(v, d);
  w = wide * length(v) / (q * length(t)) * length(d);
  return 3;
}
int leap(inout vec2 z, inout float w, inout float k) {
  vec2 d, v = ofG(z - uAl, d), to;
  float wide;
  if (v == vec2(0.0)) { k += 1e6; return uExact || uLog.x > 0.0 ? 1 : 2; }
  vec2 lv = c_ln(v);
  if (uStepL.x - float(uQ) * lv.x <= log(uT)) return 0;
  int is = leapFrom(lv, float(uQ) * w * length(d) / length(v), to, wide, k);
  if (is == 3) { z = to; w = wide; }
  return is;
}
// A picture far in: what parabolic.js found out about its middle, for the point o of it. As above; k is what to show
int farArm(vec2 o, out vec2 z, out float w, out float k) {
  k = 0.0;
  if (uFar == 0) return 0;
  if (uFar == 2) {
    vec2 b = cmul(uFarB, o);
    float y = uFarA.x + cmul(uFarS, b - 0.5 * cmul(b, b)).y;
    k = exp(min(uFarSize, 14.0));
    return length(uFarS) * length(uFarB) * uPix > abs(y) ? 1 : abs(y) > uFarA.y ? 2 : 0;
  }
  vec2 a = uFarA + cmul(uFarB, o), v = a, d = vec2(1.0, 0.0);
  float size = uFarSize, near = 1.0;
  if (size > -7.0) {
    near = exp(size);
    v = ofG(a * near, d);
    size = 0.0;
  }
  float to = length(v);
  if (to == 0.0) { k = 1e6; return uExact || uLog.x > 0.0 ? 1 : 2; }
  vec2 lv = c_ln(v) + vec2(size, 0.0);
  if (uStepL.x - float(uQ) * lv.x <= log(uT)) return 0;
  return leapFrom(lv, float(uQ) * uPix * length(uFarB) * length(d) * near / to, z, w, k);
}
// how far z is from the set at most, if it stays
float reach(vec2 z) {
  if (uRim == 0.0) return 1.0;
  float a = length(z - uAl);
  return (uExact || uLog.x > 0.0) && a < 4.0 * uRim ? min(1.0, a * 3.14159 / float(uQ)) : 1.0;
}
// the count of z² + c from z on, w: half a pixel there, more: the steps before it
float alone(vec2 z, vec2 c, float w, float more) {
  vec2 was = z;
  float touch = 0.0;
  int mark = 8, end = uMax;
  for (int k = 1; k <= end; k++) {
    if (uRim > 0.0 && dot(z - uAl, z - uAl) < uRim * uRim) {
      int is = leap(z, w, more);
      if (is == 1 || is == 2) return touch > 0.0 ? touch : is == 1 ? ARM + float(k) + more : STAYS;
      if (is == 3) was = vec2(9.0);
    }
    w *= 2.0 * length(z);
    z = vec2(z.x * z.x - z.y * z.y, 2.0 * z.x * z.y) + c;
    if (!(dot(z, z) < E2)) return count(k, big(z)) + more;
    if (touch == 0.0 && w > reach(z)) { touch = ARM + float(k) + more; end = min(uMax, k + ${LAST}); }
    if (dot(z - was, z - was) <= 1e-13 * dot(z, z)) return touch > 0.0 ? touch : STAYS;
    if (k == mark) { was = z; mark *= 2; }
  }
  return touch > 0.0 ? touch : SPENT;
}
`
// (c: the number the shader has it as)
const FAR = (c) => `
  vec2 toZ;
  float toW, far;
  int there = farArm(away(), toZ, toW, far);
  if (there > 0) { show(there == 1 ? ARM + far : there == 2 ? STAYS : alone(toZ, ${c}, toW, far)); return; }`
// Where a point of `light` is after a step or a jump. is: 1 it is gone, 2 it stays
const AFTER = (arms) => `
      Z = orb(i);
      z = Z + d;
      float zz = dot(z, z);
      if (!(zz < E2)) { is = 1; break; }
      ${arms ? `if (touch == 0.0 && w > reach(z)) { touch = ARM + float(k) + more; end1 = min(uMax, k + ${LAST}); }` : ''}
      if (zz < dot(d, d) || i == end) {
        // over to the orbit of 0
        d = z;
        i = from = uFromB;
        end = uFromB + uLenB - 1;
        Z = vec2(0.0);
        low = uBends > uBendA ? uBendA : 0;
        high = uBends;
      }
      // back where it was: it goes round for ever (as in deep)
      vec2 back = z - z8;
      if (dot(back, back) <= 1e-13 * zz) {
        // (not squared: d can be too small for that)
        vec2 p = abs(d - d8), q = abs(d);
        if (dot(d, d) > 1e-6 * zz || max(p.x, p.y) <= 1e-6 * max(q.x, q.y)) { is = 2; break; }
      }
      if (k >= mark) { z8 = z; d8 = d; mark = 2 * k; }`
const SHADERS = {
  deep: (spec, parts = false) => {
    const newton = spec.kind === 'newton'
    const tree = newton ? newtonTree(spec.tree) : spec.tree
    const square = !newton && plainSquare(tree)
    const by = glslApart(tree)
    const { arms } = spec
    return `${parts ? PARTED(STATES.deep) : HEAD}${DEEP}${arms ? CREEP : ''}
${rule(tree)}
${newton ? '' : glslSize(tree)}
vec2 apart(vec2 z, vec2 c, vec2 dz, vec2 dc, float p) {
  ${by.code}
  return ${by.d};
}
void ${parts ? 'run' : 'main'}() {
  if (${parts ? 'uFirst && ' : ''}known()) return;
  if (${parts ? 'uFirst && ' : ''}body(uOff + away(), uRm * pw(uRe))) { show(STAYS); return; }
  ${arms ? FAR('uC') : ''}
  c0 = (uOff + away()) * uRm;
  d = uAsC ? vec2(0.0) : c0;
  e = uRe;
  settle();
  vec2 c = uC;
  int from = 0, len = uLenA, m = 0, k = 0;
  vec4 o = orb(0);
  int ez = int(o.z);
  vec2 Z = o.xy * pw(ez);
  vec2 z = Z + p * d, zp = z;
  bool own = false, gone = false;
  // a pixel that comes back to where it was after it went over to the orbit of 0 goes round for ever
  vec2 was = vec2(0.0);
  int wasE = 1000000, turns = 0, mark = 1;
  // … and so does one that comes back while it follows the orbit: either it is far enough from the orbit for z alone
  // to tell, or the orbit and the distance from it have both come back
  vec2 z8 = z, d8 = d, Z8 = Z;
  int e8 = e, mark8 = 8;
  ${parts ? `if (!uFirst) {
    vec4 a = state(uS0), b = state(uS1), g = state(uS2), h = state(uS3), i = state(uS4);
    d = a.xy; e = int(a.z); k = int(a.w);
    m = int(b.x); from = int(b.y); mark8 = int(b.z);
    z8 = g.xy; d8 = g.zw;
    Z8 = h.xy; e8 = int(h.z); turns = int(h.w);
    was = i.xy; wasE = int(i.z); mark = int(i.w);
    len = from == 0 ? uLenA : uLenB;
    p = pw(e);
    q = uAsC ? c0 * pw(uRe - e) : vec2(0.0);
    o = orb(from + m);
    ez = int(o.z);
    Z = o.xy * pw(ez);
    z = Z + p * d;
  }` : ''}
  while (k < uMax) {
    ${parts ? `if (turn++ >= uSlice) {
      o0 = vec4(d, float(e), float(k));
      o1 = vec4(float(m), float(from), float(mark8), 0.0);
      o2 = vec4(z8, d8);
      o3 = vec4(Z8, float(e8), float(turns));
      o4 = vec4(was, float(wasE), float(mark));
      return;
    }` : ''}
    zp = z;
    int best = 0;
    if (uLevels > 0 && from == 0 && (m & 1) == 1) {
      float size = 0.5 * log2(dot(d, d)) + float(e);
      vec2 T = vec2(0.0);
      int at = 0;
      for (int l = 1; l <= uLevels; l++) {
        int j = (m - 1) >> l;
        if (((m - 1) & ((1 << l) - 1)) != 0 || j >= uCount[l - 1]) break;
        int i = 2 * (uAt[l - 1] + j);
        vec4 t = texelFetch(uSkip, cell(i + 1), 0);
        if (!(size < t.z)) break;
        best = l;
        at = i;
        T = t.xy;
      }
      if (best > 0) {
        vec4 t = texelFetch(uSkip, cell(at), 0);
        int e1 = int(T.x) + e, e2 = uAsC ? int(T.y) + uRe : -2000000;
        e = max(e1, e2);
        d = cmul(t.xy, d) * pw(e1 - e) + cmul(t.zw, c0) * pw(e2 - e);
        settle();
        m += 1 << best;
        k += 1 << best;
      }
    }
    if (best == 0) {
      ${
        square
          ? `if (ez != 0) {
        // the orbit is closer to 0 than the card's numbers go: each part with its own power of two
        int e1 = ez + e, e2 = 2 * e, e3 = uAsC ? uRe : -2000000, top = max(e1, max(e2, e3));
        d = 2.0 * cmul(o.xy, d) * pw(e1 - top) + cmul(d, d) * pw(e2 - top) + c0 * pw(e3 - top);
        e = top;
        settle();
      } else d = cmul(2.0 * Z + p * d, d) + q;`
          : 'd = apart(Z, c, d, q, p);'
      }
      m++;
      k++;
    }
    float s = max(abs(d.x), abs(d.y));
    if (${NOT_A_NUMBER('d')}) { gone = true; z = d; break; }
    if (s > 1048576.0 || s < 9.5e-7) settle();
    o = orb(from + m);
    ez = int(o.z);
    Z = o.xy * pw(ez);
    vec2 dd = p * d;
    z = Z + dd;
    ${newton ? `if (best == 0 && length(z - zp) < ${num(NEAR)} * max(1.0, length(z))) { root(z, k); return; }` : 'if (!(dot(z, z) < E2)) { gone = true; break; }'}
    bool over = dot(z, z) < dot(dd, dd) || m == len - 1;
    vec2 to = z;
    int toE = 0;
    if (ez != 0 && m < len - 1) {
      toE = max(ez, e);
      to = o.xy * pw(ez - toE) + d * pw(e - toE);
      vec2 u = d * pw(e - toE);
      over = dot(to, to) < dot(u, u);
    }
    if (over) {
      if (uLenB == 0) { own = true; break; }
      d = to;
      e = toE;
      settle();
      from = uFromB;
      len = uLenB;
      m = 0;
      o = orb(from);
      ez = 0;
      Z = vec2(0.0);
      if (e == wasE && dot(d - was, d - was) <= 1e-13 * dot(d, d)) break;
      if (++turns == mark) { was = d; wasE = e; mark *= 2; }
    }
    ${newton ? '' : `if (dot(z - z8, z - z8) <= 1e-13 * dot(z, z)) {
      if (dot(dd, dd) > 1e-6 * dot(z, z)) break;
      if (e == e8 && s > 0.0 && dot(d - d8, d - d8) <= 1e-12 * dot(d, d) && dot(Z - Z8, Z - Z8) <= 1e-13 * dot(Z, Z)) break;
    }
    if (k >= mark8) { z8 = z; d8 = d; Z8 = Z; e8 = e; mark8 = 2 * k; }`}
  }
  if (own) {
    // no orbit to go over to: from here the pixel steps by itself
    c = uC + c0 * pw(uRe);
    while (k < uMax) {
      zp = z;
      z = f(z, c);
      k++;
      ${newton ? `if (${NOT_A_NUMBER('z')}) break;
      if (length(z - zp) < ${num(NEAR)} * max(1.0, length(z))) { root(z, k); return; }` : 'if (!(dot(z, z) < E2)) { gone = true; break; }'}
    }
  }
  ${newton ? 'if (uRaw) { raw(-1.0); return; } pix = vec4(uIn, 1.0);' : `if (gone) ${GONE} else show(k < uMax ? STAYS : SPENT);`}
}${parts ? PARTED_MAIN(STATES.deep) : ''}`
  },
  // z² + c one step at a time, without the powers of two: each step costs a quarter of what it does above. So it is
  // quicker, above all at the edge of the black, where a point can take 400 000 steps. Good down to what a 32-bit number
  // can name (LIGHT in deep.js). Where they pay it takes the long jumps of bends.js
  light: ({ arms }, parts = false) => `${parts ? PARTED(STATES.light) : HEAD}${arms ? `${CREEP}uniform vec2 uC;` : ''}
uniform sampler2D uOrb;
uniform int uLenA, uFromB, uLenB, uRe;
uniform float uRm;
uniform vec2 uOff;
uniform sampler2D uSkip;
uniform int uBends, uBendA, uBendAt[40], uBendN[40]; // levels in all and of the first orbit, where each starts, its length
uniform float uBendR;
vec4 bend(int i) { return texelFetch(uSkip, ivec2(i & ${TEX_WIDE - 1}, i >> ${Math.log2(TEX_WIDE)}), 0); }
vec2 orb(int i) { return texelFetch(uOrb, ivec2(i & ${TEX_WIDE - 1}, i >> ${Math.log2(TEX_WIDE)}), 0).xy; }
void ${parts ? 'run' : 'main'}() {
  float r = uRm * exp2(float(uRe));
  vec2 o = uOff + away();
  if (${parts ? 'uFirst && ' : ''}known()) return;
  if (${parts ? 'uFirst && ' : ''}body(o, r)) { show(STAYS); return; }
  ${arms ? `${FAR('uC')}
  float w = r * uPix, touch = 0.0, more = 0.0;
  int end1 = uMax;` : ''}
  vec2 c = uAsC ? o * r : vec2(0.0);
  vec2 d = uAsC ? vec2(0.0) : o * r;
  int i = 0, end = uLenA - 1, mark = 8, from = 0, low = 0, high = uBendA, k = 0, is = 0;
  vec2 Z = orb(0), z = Z + d, z8 = z, d8 = d;
  ${parts ? `if (!uFirst) {
    vec4 a = state(uS0), b = state(uS1), g = state(uS2);
    d = a.xy; z8 = a.zw;
    i = int(b.x); mark = int(b.y); from = int(b.z);
    d8 = g.xy; k = int(g.z);
    if (from > 0) {
      end = uFromB + uLenB - 1;
      low = uBends > uBendA ? uBendA : 0;
      high = uBends;
    }
    Z = i == from ? vec2(0.0) : orb(i);
    z = Z + d;
  }` : ''}
  // First all the jumps there are here, then single steps up to where the next one could start: the card takes a few
  // dozen points hand in hand, and each kind of work costs all of them its time as soon as one does it
  while (k < ${arms ? 'end1' : 'uMax'} && is == 0) {
    ${parts ? `if (turn >= uSlice) {
      o0 = vec4(d, z8);
      o1 = vec4(float(i), float(mark), float(from), 0.0);
      o2 = vec4(d8, float(k), 0.0);
      return;
    }` : ''}
    while (high > low && is == 0${parts ? ' && turn < uSlice' : ''}) {
      int m = i - from - 1, at = -1, len = 0;
      if (m < 0 || (m & ${BLOCK - 1}) != 0) break;
      float good = 0.0;
      // (not its length: its square can be too small for the card)
      float s = 1.42 * max(abs(d.x), abs(d.y));
      for (int l = low, by = ${BLOCK}; l < high && (m & (by - 1)) == 0; l++, by *= 2) {
        int j = m / by;
        if (j >= uBendN[l]) break;
        float g = bend(uBendAt[l] + ${WORDS} * j + ${WORDS - 1}).z;
        if (!(s < g)) break;
        good = g;
        len = by;
        at = uBendAt[l] + ${WORDS} * j;
      }
      if (at < 0) break;
      vec2 u = d / good, v = c / uBendR, uu = cmul(u, u), uv = cmul(u, v), vv = cmul(v, v);
      vec4 a = bend(at), b = bend(at + 1), e = bend(at + 2), f = bend(at + 3), g = bend(at + 4);
      d = cmul(a.xy, u) + cmul(a.zw, v) + cmul(b.xy, uu) + cmul(b.zw, uv) + cmul(e.xy, vv) + cmul(cmul(e.zw, u) + cmul(f.xy, v), uu) + cmul(cmul(f.zw, u) + cmul(g.xy, v), vv);
      ${arms ? 'w *= length(a.xy + 2.0 * cmul(b.xy, u) + 3.0 * cmul(e.zw, uu)) / good;' : ''}
      i += len;
      k += len;
      ${parts ? 'turn++;' : ''}
      ${AFTER(arms)}
      if (k >= uMax) break;
    }
    ${parts ? `if (turn >= uSlice) continue; // (the next jump may start here)
    turn += 8;` : ''}
    for (int n = 0; n < ${BLOCK} && is == 0; n++) {
      ${arms ? `if (w > 1e-6 && uRim > 0.0 && dot(z - uAl, z - uAl) < uRim * uRim) {
        int on = leap(z, w, more);
        if (on == 1 || on == 2) { show(touch > 0.0 ? touch : on == 1 ? ARM + float(k) + more : STAYS); return; }
        if (on == 3) {
          d = z;
          i = from = uFromB;
          end = uFromB + uLenB - 1;
          Z = vec2(0.0);
          z8 = vec2(9.0);
          low = uBends > uBendA ? uBendA : 0;
          high = uBends;
        }
      }
      w *= 2.0 * length(z);` : ''}
      d = cmul(Z + z, d) + c;
      i++;
      k++;
      ${AFTER(arms)}
      if (high > low && ((i - from - 1) & ${BLOCK - 1}) == 0) break;
    }
  }
  if (is == 1) show(count(k, big(z))${arms ? ' + more' : ''});
  else show(${arms ? 'touch > 0.0 ? touch : ' : ''}is == 2 ? STAYS : SPENT);
}${parts ? PARTED_MAIN(STATES.light) : ''}`,
  // the Julia sets of z² + c with their arms, near the surface
  arms: () => `${HEAD}${CREEP}
void main() {
  if (known()) return;
  show(alone(uMid + away() * uR, uNum, uR * uPix, 0.0));
}`,
  step: ({ tree }) => `${HEAD}
${rule(tree)}
${glslSize(tree)}
void main() {
  if (known()) return;
  if (body(away(), uR)) { show(STAYS); return; }
  vec2 at = uMid + away() * uR;
  vec2 z = uAsC ? uNum : at;
  vec2 c = uAsC ? at : uNum;
  // a point that comes back to where it was goes round for ever: no need to take the rest of its steps
  vec2 was = z;
  int mark = 8;
  for (int k = 1; k <= uMax; k++) {
    vec2 zp = z;
    z = f(z, c);
    if (!(dot(z, z) < E2)) { ${GONE} return; }
    if (dot(z - was, z - was) <= 1e-13 * dot(z, z)) { show(STAYS); return; }
    if (k == mark) { was = z; mark *= 2; }
  }
  show(SPENT);
}`,
  newton: ({ tree }) => {
    const g = glslOf(tree, { diff: true })
    return `${HEAD}
void main() {
  vec2 z = uMid + away() * uR;
  vec2 c = vec2(0.0);
  for (int k = 1; k <= uMax; k++) {
    ${g.code.replace(/\n/g, '\n  ')}
    vec2 s = cdiv(${g.v}, ${g.d});
    if ${NOT_A_NUMBER('s')} break;
    z -= s;
    if (length(s) < ${num(NEAR)} * max(1.0, length(z))) { root(z, k); return; }
  }
  if (uRaw) { raw(-1.0); return; }
  pix = vec4(uIn, 1.0);
}`
  },
}

// the colours of a sheet of counts (world.js), moved and scaled to where the view is now
const PAINT = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
out vec4 pix;
uniform sampler2D uSheet, uRamp, uWheel;
uniform ivec2 uN, uO; // the points of the sheet, and where its first one is
uniform vec2 uAt;     // the bottom left of the picture, in points of the sheet
uniform float uPer;   // points for a pixel
uniform float uFloor, uTop, uGain, uArm;
uniform vec3 uIn;
uniform bool uNewton, uOver; // uOver: what is not counted yet lets the picture below through
bool hole = false;
vec3 at(ivec2 i) {
  vec3 none = texelFetch(uRamp, ivec2(0), 0).rgb;
  if (i.x < 0 || i.y < 0 || i.x >= uN.x || i.y >= uN.y) return none;
  uvec4 b = uvec4(texelFetch(uSheet, (i + uO) % uN, 0) * 255.0 + 0.5);
  float v = uintBitsToFloat(b.x | (b.y << 8) | (b.z << 16) | (b.w << 24));
  if (v < -1.5) { hole = true; return none; } // not counted yet
  if (v < 0.0) return uIn;
  if (uNewton) {
    float k = floor(v);
    int q = clamp(int(floor(54.5 - 7.0 * log2(1.0 + k))), 0, 63);
    return texelFetch(uWheel, ivec2(q, int((v - k) * 1000.0 + 0.5) % 360), 0).rgb;
  }
  float u = clamp(log(1.0 + max(0.0, (v < ${num(ARM)} ? v : v - ${num(ARM)}) - uFloor)) / uTop * uGain, 0.0, v < ${num(ARM)} ? 1.0 : uArm);
  return texelFetch(uRamp, ivec2(int(u * 1023.0 + 0.5), 0), 0).rgb;
}
void main() {
  vec2 p = gl_FragCoord.xy * uPer + uAt;
  vec3 c = vec3(0.0);
  if (uPer < 0.98) {
    vec2 q = p - 0.5, i = floor(q), f = q - i;
    ivec2 a = ivec2(i), hi = uN - 1;
    c = mix(mix(at(min(a, hi)), at(min(a + ivec2(1, 0), hi)), f.x), mix(at(min(a + ivec2(0, 1), hi)), at(min(a + 1, hi)), f.x), f.y);
  } else {
    int n = clamp(int(ceil(uPer - 0.02)), 1, 4);
    for (int y = 0; y < n; y++) for (int x = 0; x < n; x++) c += at(ivec2(floor(p + ((vec2(x, y) + 0.5) / float(n) - 0.5) * uPer)));
    c /= float(n * n);
  }
  if (uOver && hole) discard;
  pix = vec4(c, 1.0);
}`

// what bench() lets the card do: two complex products a step, as many steps as it is told, on points that stay
const BENCH = `#version 300 es
precision highp float;
precision highp int;
out vec4 pix;
uniform int uMax;
uniform vec2 uC;
void main() {
  vec2 c = uC + gl_FragCoord.xy * 1e-5, z = vec2(0.0), d = c;
  for (int k = 0; k < uMax; k++) {
    z = vec2(z.x * z.x - z.y * z.y, 2.0 * z.x * z.y) + c;
    d = vec2(z.x * d.x - z.y * d.y, z.x * d.y + z.y * d.x) + c;
    if (dot(z, z) + dot(d, d) > 1e6) break;
  }
  pix = vec4(z, d);
}`
const ROUNDS = [[64, 256], [128, 512], [256, 1024], [512, 2048]] // points along a side, steps

// how deep a rule goes: z² + c as far as the page's numbers can name a size, others to where their higher powers
// fall out of the card's
const LOWEST = { square: 1e-290, other: 1e-36 }

// ---------------------------------------------------------------- the card
export function openGpu() {
  const canvas = document.createElement('canvas')
  const gl = canvas.getContext('webgl2', { antialias: false, depth: false, alpha: false, powerPreference: 'high-performance' })
  if (!gl) return null
  let gone = false
  canvas.addEventListener('webglcontextlost', () => (gone = true))
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2')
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
      else console.warn('gpu:', gl.getProgramInfoLog(p) || gl.getShaderInfoLog(gl.getAttachedShaders(p)[1]))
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
  let whole = {} // where the last place is in the two largest shapes of z² + c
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
  const skipTex = texture()
  let onCard = null // the reference whose orbit is in the textures
  const fits = gl.getParameter(gl.MAX_TEXTURE_SIZE)
  const rows4 = (x, data) => {
    gl.bindTexture(gl.TEXTURE_2D, x)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, TEX_WIDE, data.length / (4 * TEX_WIDE), 0, gl.RGBA, gl.FLOAT, data)
  }
  const kindOf = (spec) => (spec.kind === 'newton' ? 'newton' : spec.arms ? 'arms' : 'step')
  const shaderOf = (spec, ref, parts = false) => {
    const kind = ref ? (ref.light ? 'light' : 'deep') : kindOf(spec)
    return program(`${parts}${kind}${spec.kind === 'newton'}${Boolean(spec.arms)}${JSON.stringify(spec.tree)}`, () => SHADERS[kind](spec, parts))
  }
  // can this rule be followed with long numbers?
  const longs = new Map()
  const deepens = (spec) => {
    const key = `${spec.kind === 'newton'}${JSON.stringify(spec.tree)}`
    if (!longs.has(key)) {
      let ok = false
      try {
        const tree = spec.kind === 'newton' ? newtonTree(spec.tree) : spec.tree
        ok = Boolean(tree) && Boolean(longStep(tree, 128))
      } catch (e) {}
      longs.set(key, ok)
    }
    return longs.get(key) && Boolean(shaderOf(spec, true))
  }
  // a few counts for the page to read, on a small picture of their own
  let small = null
  const smallFrame = (w, h) => {
    if (!small) small = { fb: gl.createFramebuffer(), rb: gl.createRenderbuffer(), w: 0, h: 0 }
    gl.bindFramebuffer(gl.FRAMEBUFFER, small.fb)
    if (small.w === w && small.h === h) return
    gl.bindRenderbuffer(gl.RENDERBUFFER, small.rb)
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, w, h)
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, small.rb)
    Object.assign(small, { w, h })
  }
  // everything a shader is told about a picture; w, h: its pixels
  function tell(job, w, h) {
    const { spec, view, ref, off, floor = 0, top = 1, dark, ramp, wheel, inside = [0, 0, 0], shift = [0, 0], raw = false, parts = false } = job
    const pr = shaderOf(spec, ref, parts)
    if (!pr) return false
    gl.useProgram(pr.p)
    const f = (name, ...v) => gl[`uniform${v.length}f`](pr.at(name), ...v)
    const n = (name, v) => gl.uniform1i(pr.at(name), v)
    f('uSize', w, h)
    f('uShift', ...shift)
    f('uFloor', floor)
    f('uTop', top)
    f('uGain', dark ? 1.08 : 1)
    f('uArm', armEnd(dark))
    f('uLnD', Math.log(spec.degree || 2))
    n('uMax', spec.max)
    n('uAsC', spec.kind === 'c' ? 1 : 0)
    n('uRaw', raw ? 1 : 0)
    f('uIn', inside[0] / 255, inside[1] / 255, inside[2] / 255)
    const bind = (unit, name, x) => {
      gl.activeTexture(gl.TEXTURE0 + unit)
      gl.bindTexture(gl.TEXTURE_2D, x)
      n(name, unit)
    }
    const over = job.over
    gl.uniform2i(pr.at('uOverN'), over?.w || 0, over?.h || 0)
    n('uOver', 5)
    n('uAgain', job.again ? 1 : 0)
    if (over) {
      bind(5, 'uOver', slots.get(over.who).tex[over.tex])
      gl.uniform2i(pr.at('uOverO'), over.ox, over.oy)
      f('uOverPer', over.h / h)
    }
    gl.activeTexture(gl.TEXTURE0)
    if (ramp) bind(0, 'uRamp', colours(ramp, ramp.length / 3, 1))
    if (wheel) bind(1, 'uWheel', colours(wheel, 64, 360))
    const heart = spec.kind === 'c' && !spec.z0[0] && !spec.z0[1] && plainSquare(spec.tree)
    n('uBody', heart ? 1 : 0)
    if (heart) {
      const at = ref ? ref.at : [view.cx, view.cy]
      if (whole.key !== `${at}`) whole = { key: `${at}`, ...bodies(ref ? at : at.map((v) => toFix(v))) }
      const { a, x, y, q } = whole
      const over = (v) => Math.max(-1e30, Math.min(1e30, v / view.r))
      const by = 2 * q + a
      f('uHeart', over(whole.heart), 2 * by * a + q, 2 * by * y - y / 2)
      f('uAbout', a, y, by)
      f('uDisc', over(whole.disc), 2 * (x + 1), 2 * y)
    }
    if (spec.arms) {
      const { near } = spec.arms
      f('uPix', spec.arms.dust ? 0 : Math.max(1 / h, job.H ? 1 / job.H : 0))
      f('uRim', near ? 0.9 * near.R : 0)
      if (near) {
        const ln = ([x, y]) => [Math.log(Math.hypot(x, y)), Math.atan2(y, x)]
        const [a, b] = ln(near.step)
        n('uExact', near.exact ? 1 : 0)
        n('uP', near.p)
        n('uQ', near.q)
        f('uT', near.T)
        f('uAl', ...near.alpha)
        f('uLog', ...near.log)
        f('uStepL', -a, -b)
        f('uLess', ...(near.exact ? [0, 0] : ln(lessOne(near))))
        gl.uniform2fv(pr.at('uG[0]'), near.g.flat())
        gl.uniform2fv(pr.at('uH[0]'), near.h.flat())
      }
      const far = ref && job.far
      n('uFar', far ? far.way : 0)
      if (far) {
        f('uFarA', ...far.a)
        f('uFarB', ...far.b)
        f('uFarS', ...(far.slope || [0, 0]))
        f('uFarSize', far.size)
      }
    }
    // (a sampler may not share a unit with another kind of texture, also one that is not read)
    if (!ref) {
      const own = spec.kind === 'c' ? spec.z0 : spec.c
      f('uMid', view.cx, view.cy)
      f('uNum', own[0], own[1])
      f('uR', view.r)
      return true
    }
    const e = Math.floor(Math.log2(view.r))
    f('uRm', view.r / 2 ** e)
    n('uRe', e)
    f('uOff', off[0], off[1])
    f('uC', ref.c[0], ref.c[1])
    n('uLenA', ref.lenA)
    n('uFromB', ref.fromB)
    n('uLenB', ref.lenB)
    gl.activeTexture(gl.TEXTURE2)
    if (onCard !== ref) {
      rows4(orbTex, ref.orb)
      gl.activeTexture(gl.TEXTURE3)
      const table = ref.skips || ref.bends
      if (table) rows4(skipTex, table.data)
      onCard = ref
    }
    bind(2, 'uOrb', orbTex)
    if (ref.light) {
      const { bends } = ref
      n('uBends', bends ? bends.at.length : 0)
      n('uBendA', bends ? bends.first : 0)
      bind(3, 'uSkip', skipTex)
      if (bends) {
        f('uBendR', bends.R)
        gl.uniform1iv(pr.at('uBendAt[0]'), bends.at.map((v) => v * WORDS))
        gl.uniform1iv(pr.at('uBendN[0]'), bends.size)
      }
      return true
    }
    // (looking a jump up costs as much as a step: with only short ones to find it is quicker to walk)
    const found = ref.skips?.at.length || 0
    const levels = found > 4 ? found : 0
    n('uLevels', levels)
    if (levels) {
      bind(3, 'uSkip', skipTex)
      gl.uniform1iv(pr.at('uAt[0]'), ref.skips.at)
      gl.uniform1iv(pr.at('uCount[0]'), ref.skips.size)
    } else n('uSkip', 3)
    return true
  }
  // ---- the sheets of world.js: two textures of counts, four bytes each
  const slots = new Map() // a pair for each one who draws (the page, Lens)
  // what the card is working on: a question to its own clock for each frame's work, or, where the browser does not
  // give the page that clock, the time until it is seen to be done, less what an empty piece of work takes to be seen
  const flying = []
  const told = []
  let least = 20 // (no more than this is ever put down to the waiting)
  let watching = 0
  const watch = () => {
    watching = 0
    const now = performance.now()
    while (flying.length) {
      const f = flying[0]
      if (gone) {
        flying.length = 0
        return
      }
      if (f.query) {
        if (!gl.getQueryParameter(f.query, gl.QUERY_RESULT_AVAILABLE)) break
        const ns = gl.getQueryParameter(f.query, gl.QUERY_RESULT)
        gl.deleteQuery(f.query)
        if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) told.push({ ms: ns / 1e6, tag: f.tag })
      } else {
        if (gl.clientWaitSync(f.sync, 0, 0) === gl.TIMEOUT_EXPIRED) break
        gl.deleteSync(f.sync)
        const took = now - Math.max(f.t0, f.after.t)
        least = Math.min(least, took)
        last.t = now
        told.push({ ms: Math.max(0.5, took - least), tag: f.tag })
      }
      flying.shift()
    }
    if (flying.length && !timer) watching = setTimeout(watch, 2)
  }
  const last = { t: 0 }
  // ---- a rectangle that is counted in parts: two sets of textures for its points, written by turns
  const float = gl.getExtension('EXT_color_buffer_float') && gl.getParameter(gl.MAX_DRAW_BUFFERS) >= STATES.deep
  const tiles = new Map() // one for each one who draws, like the sheets
  const dropTile = (who) => {
    const tile = tiles.get(who)
    tiles.delete(who)
    if (!tile || gone) return
    for (const q of tile.asked) gl.deleteQuery(q)
    for (const set of tile.sets) {
      set.tex.forEach((x) => gl.deleteTexture(x))
      gl.deleteFramebuffer(set.fb)
    }
  }
  const newTile = (who, n, w, h) => {
    let tile = tiles.get(who)
    if (tile && tile.n === n && tile.w >= w && tile.h >= h) {
      for (const q of tile.asked) gl.deleteQuery(q)
    } else {
      dropTile(who)
      gl.activeTexture(gl.TEXTURE8)
      const sets = [0, 1].map(() => {
        const fb = gl.createFramebuffer()
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
        const tex = Array.from({ length: n }, (_, i) => {
          const x = texture()
          gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, w, h)
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, x, 0)
          return x
        })
        gl.drawBuffers(tex.map((_, i) => gl.COLOR_ATTACHMENT0 + i))
        return { tex, fb }
      })
      gl.bindTexture(gl.TEXTURE_2D, null)
      tiles.set(who, (tile = { n, w, h, sets }))
    }
    Object.assign(tile, { now: 0, asked: [] })
  }
  const strength = { round: 0, steps: 0, waiting: false } // see bench()
  const benchTag = { s: { who: strength } }
  // how far apart the pixels are, against the size of the numbers: from 5e-7 down the card can't tell them apart
  const apart = (view, H) => (2 * view.r) / H / Math.max(1, Math.abs(view.cx) + view.r, Math.abs(view.cy) + view.r)
  // where a rectangle of a sheet's window is in its texture: up to four pieces, each with how far its pixels are from
  // the window's
  const each = (s, r, fn) => {
    const cuts = (from, size, all, o) => {
      const at = (from + o) % all
      const n = Math.min(size, all - at)
      return n < size ? [[at, n, from - at], [0, size - n, from + n]] : [[at, n, from - at]]
    }
    for (const [x, w, dx] of cuts(r.x, r.w, s.w, s.ox)) for (const [y, h, dy] of cuts(r.y, r.h, s.h, s.oy)) fn(x, y, w, h, dx, dy)
  }
  return {
    canvas,
    lost: () => gone || gl.isContextLost(),
    // how the card can draw this view (its middle as plain numbers, H pixels high): 'near', 'deep' (needs a
    // reference), or null
    way(spec, view, H) {
      if (gone) return null
      const gap = apart(view, H)
      if (gap < 2e-5 && deepens(spec) && view.r >= this.lowest(spec)) return 'deep'
      return gap > 5e-7 && shaderOf(spec, null) ? 'near' : null
    },
    lowest: (spec) => (!deepens(spec) ? 1e-13 : spec.kind !== 'newton' && plainSquare(spec.tree) ? LOWEST.square : LOWEST.other),
    // steps a reference may have, for its orbit to fit in a texture
    longest: Math.min(1e6, (TEX_WIDE * fits) / 4),
    // the whole picture at once, W × H, on the canvas (for a file).
    // ref, off: the reference (deep.js) and how far the middle is from it, in
    // halves of the height. shift: a part of a pixel, to smooth the picture over several. ramp and wheel: the
    // colours, as paint() has them; inside: [r, g, b]
    draw(job) {
      const { W, H = W } = job
      if (gone || !tell(job, W, H)) return false
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W
        canvas.height = H
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, W, H)
      gl.enable(gl.SCISSOR_TEST)
      // in strips, so that no single piece of work is a long one
      const rows = Math.max(1, Math.min(H, Math.floor(2e9 / (W * job.spec.max))))
      for (let y = 0; y < H; y += rows) {
        gl.scissor(0, y, W, Math.min(rows, H - y))
        gl.drawArrays(gl.TRIANGLES, 0, 3)
        gl.flush()
      }
      return true
    },
    fits,
    clock: Boolean(timer),
    name: (() => {
      const info = gl.getExtension('WEBGL_debug_renderer_info')
      return `${info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)}${timer ? '' : ', without its clock'}`
    })(),
    // two sheets of w × h points at most for this one; true: they are new, and what was on the old ones is gone
    sheets(who, w, h) {
      if (gone) return false
      let sheets = slots.get(who)
      if (!sheets) slots.set(who, (sheets = { w: 0, h: 0, tex: [], fb: [] }))
      if (sheets.w >= w && sheets.h >= h) return false
      sheets.w = Math.max(w, sheets.w)
      sheets.h = Math.max(h, sheets.h)
      for (let i = 0; i < 2; i++) {
        if (sheets.tex[i]) gl.deleteTexture(sheets.tex[i])
        gl.activeTexture(gl.TEXTURE0)
        sheets.tex[i] = texture()
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, sheets.w, sheets.h)
        sheets.fb[i] ||= gl.createFramebuffer()
        gl.bindFramebuffer(gl.FRAMEBUFFER, sheets.fb[i])
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sheets.tex[i], 0)
        gl.bindTexture(gl.TEXTURE_2D, null)
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      return true
    },
    // gives the memory back
    free(who) {
      const sheets = slots.get(who)
      slots.delete(who)
      if (gone || !sheets) return
      for (const x of sheets.tex) gl.deleteTexture(x)
      for (const f of sheets.fb) gl.deleteFramebuffer(f)
    },
    // the work between begin and end is timed as one; poll() -> [{ ms, tag }] of what has been done since
    begin() {
      if (!timer || gone) return
      this.query = gl.createQuery()
      gl.beginQuery(timer.TIME_ELAPSED_EXT, this.query)
    },
    end(tag) {
      if (gone) return
      if (timer) {
        gl.endQuery(timer.TIME_ELAPSED_EXT)
        flying.push({ query: this.query, tag })
      } else {
        flying.push({ sync: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), t0: performance.now(), after: last, tag })
        watching ||= setTimeout(watch, 2)
      }
      gl.flush()
    },
    poll(who) {
      watch()
      const mine = told.filter((x) => x.tag.s.who === who)
      for (const x of mine) told.splice(told.indexOf(x), 1)
      return mine
    },
    // how many plain steps the card does in a millisecond when it has plenty to do; 0 until it is known. A few short
    // rounds, each longer than the one before, until one takes long enough to tell
    bench() {
      if (gone) return 0
      for (const { ms } of this.poll(strength)) {
        const [n, max] = ROUNDS[strength.round]
        strength.best = Math.max(strength.best || 0, (n * n * max) / Math.max(ms, 0.02))
        strength.waiting = false
        if (ms > 1.5 || ++strength.round >= ROUNDS.length) strength.steps = strength.best
      }
      if (strength.steps || strength.waiting) return strength.steps
      const pr = program('bench', () => BENCH)
      if (!pr) return (strength.steps = 1e6)
      const [n, max] = ROUNDS[strength.round]
      smallFrame(n, n)
      gl.useProgram(pr.p)
      gl.viewport(0, 0, n, n)
      gl.disable(gl.SCISSOR_TEST)
      gl.uniform1i(pr.at('uMax'), max)
      gl.uniform2f(pr.at('uC'), -0.12, 0.05)
      this.begin()
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      this.end(benchTag)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      strength.waiting = true
      return 0
    },
    // pieces of work the card has not done yet
    behind: () => flying.length,
    // counts one rectangle of a sheet (from the bottom left of its window). The sheet wraps around, so a rectangle can
    // be in up to four places
    // over: a coarser sheet of the same view
    again: true,
    count(job, s, rect, over = null, again = false) {
      if (gone || !tell({ ...job, raw: true, over, again }, s.w, s.h)) return
      const pr = shaderOf(job.spec, job.ref)
      gl.bindFramebuffer(gl.FRAMEBUFFER, slots.get(s.who).fb[s.tex])
      gl.viewport(0, 0, s.w, s.h)
      gl.enable(gl.SCISSOR_TEST)
      each(s, rect, (x, y, w, h, dx, dy) => {
        gl.uniform2f(pr.at('uShift'), dx, dy)
        gl.scissor(x, y, w, h)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
      })
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      if (over) {
        gl.activeTexture(gl.TEXTURE5)
        gl.bindTexture(gl.TEXTURE_2D, null)
      }
      gl.flush() // a piece of its own for the card, too
    },
    // The same in parts: can it be done, the next steps of a rectangle (first: it starts), are all its points done,
    // and its counts onto the sheet
    parts: (spec, ref) => Boolean(float) && !gone && spec.kind !== 'newton' && !spec.arms && Boolean(shaderOf(spec, ref, true)),
    part(job, s, rect, first, steps, over = null, again = false) {
      if (gone) return
      const n = STATES[job.ref.light ? 'light' : 'deep']
      if (first) newTile(s.who, n, rect.w, rect.h)
      const tile = tiles.get(s.who)
      if (!tile || !tell({ ...job, raw: true, parts: true, over: first ? over : null, again: first && again, shift: [rect.x, rect.y] }, s.w, s.h)) return
      const pr = shaderOf(job.spec, job.ref, true)
      const from = tile.sets[tile.now]
      const to = tile.sets[1 - tile.now]
      gl.uniform1i(pr.at('uFirst'), first ? 1 : 0)
      gl.uniform1i(pr.at('uSlice'), steps)
      from.tex.forEach((x, i) => {
        gl.activeTexture(gl.TEXTURE8 + i)
        gl.bindTexture(gl.TEXTURE_2D, first ? null : x)
        gl.uniform1i(pr.at(`uS${i}`), 8 + i)
      })
      gl.disable(gl.SCISSOR_TEST)
      gl.viewport(0, 0, rect.w, rect.h)
      gl.bindFramebuffer(gl.FRAMEBUFFER, to.fb)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      tile.now = 1 - tile.now
      // (asked of the new set, over the old one, which is not written)
      const left = program('waiting', () => WAITING)
      const q = gl.createQuery()
      for (let i = 0; i < n; i++) {
        gl.activeTexture(gl.TEXTURE8 + i)
        gl.bindTexture(gl.TEXTURE_2D, i === 1 ? to.tex[1] : null)
      }
      gl.useProgram(left.p)
      gl.uniform1i(left.at('uS1'), 9)
      gl.bindFramebuffer(gl.FRAMEBUFFER, from.fb)
      gl.colorMask(false, false, false, false)
      gl.beginQuery(gl.ANY_SAMPLES_PASSED, q)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.endQuery(gl.ANY_SAMPLES_PASSED)
      gl.colorMask(true, true, true, true)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.activeTexture(gl.TEXTURE9)
      gl.bindTexture(gl.TEXTURE_2D, null)
      gl.activeTexture(gl.TEXTURE5)
      gl.bindTexture(gl.TEXTURE_2D, null)
      tile.asked.push(q)
    },
    parted(who) {
      const tile = tiles.get(who)
      if (gone || !tile) return false
      while (tile.asked.length && gl.getQueryParameter(tile.asked[0], gl.QUERY_RESULT_AVAILABLE)) {
        const q = tile.asked.shift()
        const some = gl.getQueryParameter(q, gl.QUERY_RESULT)
        gl.deleteQuery(q)
        if (!some) return true
      }
      return false
    },
    put(s, rect) {
      const tile = tiles.get(s.who)
      if (gone || !tile) return
      const pr = program('put', () => PUT)
      gl.useProgram(pr.p)
      gl.activeTexture(gl.TEXTURE9)
      gl.bindTexture(gl.TEXTURE_2D, tile.sets[tile.now].tex[1])
      gl.uniform1i(pr.at('uS1'), 9)
      gl.bindFramebuffer(gl.FRAMEBUFFER, slots.get(s.who).fb[s.tex])
      gl.viewport(0, 0, s.w, s.h)
      gl.enable(gl.SCISSOR_TEST)
      each(s, rect, (x, y, w, h, dx, dy) => {
        gl.uniform2i(pr.at('uFrom'), dx - rect.x, dy - rect.y)
        gl.scissor(x, y, w, h)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
      })
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.bindTexture(gl.TEXTURE_2D, null)
    },
    // (it takes 80 to 160 bytes a point)
    dropParts: dropTile,
    // marks a rectangle of a sheet as not counted: the bytes of -2
    blank(s, rect) {
      if (gone) return
      gl.bindFramebuffer(gl.FRAMEBUFFER, slots.get(s.who).fb[s.tex])
      gl.enable(gl.SCISSOR_TEST)
      gl.clearColor(0, 0, 0, 192 / 255)
      each(s, rect, (x, y, w, h) => {
        gl.scissor(x, y, w, h)
        gl.clear(gl.COLOR_BUFFER_BIT)
      })
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    },
    // the picture: the sheet front in the colours of shade, seen from view; half: a sheet that is being counted, whose
    // finished rows go over it, and the finished points of the part that is being counted (half.partly)
    paint({ W, H, view, shade, front, half }) {
      const pr = gone ? null : program('paint', () => PAINT)
      if (!pr) return
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W
        canvas.height = H
      }
      gl.useProgram(pr.p)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, W, H)
      const bind = (unit, name, x) => {
        gl.activeTexture(gl.TEXTURE0 + unit)
        gl.bindTexture(gl.TEXTURE_2D, x)
        gl.uniform1i(pr.at(name), unit)
      }
      gl.activeTexture(gl.TEXTURE0)
      bind(0, 'uRamp', colours(shade.ramp, shade.ramp.length / 3, 1))
      bind(1, 'uWheel', colours(shade.wheel, 64, 360))
      gl.uniform1f(pr.at('uFloor'), shade.floor)
      gl.uniform1f(pr.at('uTop'), shade.top)
      gl.uniform1f(pr.at('uGain'), shade.dark ? 1.08 : 1)
      gl.uniform1f(pr.at('uArm'), armEnd(shade.dark))
      gl.uniform1i(pr.at('uNewton'), shade.newton ? 1 : 0)
      gl.uniform3f(pr.at('uIn'), ...shade.inside.map((v) => v / 255))
      const one = (s) => {
        const px = (2 * s.view.r) / s.h
        const per = (2 * view.r) / H / px
        bind(4, 'uSheet', slots.get(s.who).tex[s.tex])
        gl.uniform2i(pr.at('uN'), s.w, s.h)
        gl.uniform2i(pr.at('uO'), s.ox, s.oy)
        gl.uniform1f(pr.at('uPer'), Math.abs(per - Math.round(per)) < 1e-3 ? Math.round(per) : per)
        gl.uniform2f(pr.at('uAt'), (view.cx - s.view.cx) / px - (W * per) / 2 + s.w / 2, (view.cy - s.view.cy) / px - (H * per) / 2 + s.h / 2)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
        return per
      }
      gl.disable(gl.SCISSOR_TEST)
      gl.uniform1i(pr.at('uOver'), 0)
      one(front)
      if (half) {
        const below = Math.max(0, ...half.todo.map((r) => r.y + r.h))
        const y = Math.ceil((below / half.h) * H)
        gl.enable(gl.SCISSOR_TEST)
        gl.scissor(0, y, W, Math.max(0, H - y))
        one(half)
        const r = half.partly
        if (r) {
          const to = (v, n, N) => Math.round((v / n) * N)
          const [x0, x1, y0, y1] = [to(r.x, half.w, W), to(r.x + r.w, half.w, W), to(r.y, half.h, H), to(r.y + r.h, half.h, H)]
          gl.scissor(x0, y0, x1 - x0, y1 - y0)
          gl.uniform1i(pr.at('uOver'), 1)
          one(half)
        }
      }
      // (a sheet that is counted on may not be within reach of a shader)
      gl.activeTexture(gl.TEXTURE4)
      gl.bindTexture(gl.TEXTURE_2D, null)
    },
    // w × h of a sheet's counts, evenly spread, handed to fn (nothing is counted for it)
    peek(s, w, h, fn) {
      if (gone) return fn(null)
      smallFrame(w, h)
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, slots.get(s.who).fb[s.tex])
      gl.disable(gl.SCISSOR_TEST)
      gl.blitFramebuffer(0, 0, s.w, s.h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST)
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, small.fb)
      this.hand(w, h, fn)
    },
    // the counts of w × h points of the picture, handed to fn when the card has them (-1: a point that stays)
    sample(job, w, h, fn) {
      if (gone || !tell({ ...job, raw: true }, w, h)) return fn(null)
      smallFrame(w, h)
      gl.viewport(0, 0, w, h)
      gl.disable(gl.SCISSOR_TEST)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      this.hand(w, h, fn)
    },
    // what is on the small picture, once the card has it
    hand(w, h, fn) {
      const buf = gl.createBuffer()
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf)
      gl.bufferData(gl.PIXEL_PACK_BUFFER, w * h * 4, gl.STREAM_READ)
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, 0)
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      this.done(() => {
        if (gone) return fn(null)
        const out = new Uint8Array(w * h * 4)
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf)
        gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, out)
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
        gl.deleteBuffer(buf)
        fn(new Float32Array(out.buffer))
      })
    },
    // the same for an n × n picture, at once, from the top row down (the page waits)
    read(job, n) {
      const out = new Uint8Array(n * n * 4)
      if (gone || !tell({ ...job, raw: true }, n, n)) return new Float32Array(n * n).fill(-1)
      smallFrame(n, n)
      gl.viewport(0, 0, n, n)
      gl.disable(gl.SCISSOR_TEST)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.readPixels(0, 0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, out)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      const v = new Float32Array(out.buffer)
      return Float32Array.from(v, (_, i) => v[(n - 1 - Math.floor(i / n)) * n + (i % n)])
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
