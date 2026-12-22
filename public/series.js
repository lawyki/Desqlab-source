// Power series for the visualizers (public/seriesui.js): the partial sums a₀ + a₁z + … + aₙzⁿ of a known series
// next to the function it sums, so a student sees that they agree only inside the disc of convergence. Plain
// numbers, no DOM: shared by the browser and the tests.
//
//   TEMPLATES: each with its coefficients a(k), the function it sums, the radius R of its disc and a good view
//   coefs(t, n)                           -> Float64Array of a₀ … aₙ
//   partialRows(a, view, W, y0, rows, re, im) -> fills re, im with Sₙ(z) for the pixel rows (Horner, complex)
//   partialAt(a, x, y)                    -> [re, im] of Sₙ at one point

const fact = (k) => {
  let f = 1
  for (let j = 2; j <= k; j++) f *= j
  return f
}
export const TEMPLATES = [
  { id: 'geometric', name: 'Geometric series', terms: '1 + z + z^2 + z^3 + …', sum: '1/(1 - z)', a: () => 1, R: 1, r: 1.8, note: 'Each term is $z$ times the last. Inside $|z| < 1$ the sums close in on $\\frac{1}{1 − z}$; outside the terms grow and the colours spin ever faster.' },
  { id: 'exp', name: 'Exponential', terms: '1 + z + \\frac{z^2}{2!} + \\frac{z^3}{3!} + …', sum: 'e^z', a: (k) => 1 / fact(k), R: Infinity, r: 4, note: 'The factorials win against every power: the sums close in on $e^z$ everywhere, only later the further you go from $0$. No circle stops them.' },
  { id: 'log', name: 'Logarithm', terms: 'z − \\frac{z^2}{2} + \\frac{z^3}{3} − …', sum: 'ln(1 + z)', a: (k) => (k === 0 ? 0 : (k % 2 ? 1 : -1) / k), R: 1, r: 1.8, note: 'The series of $\\ln(1 + z)$ stops at $|z| = 1$: at $z = −1$ the logarithm itself breaks down, and one bad point on the circle is enough.' },
  { id: 'arctan', name: '$\\frac{1}{1 + z^2}$', terms: '1 − z^2 + z^4 − z^6 + …', sum: '1/(1 + z^2)', a: (k) => (k % 2 ? 0 : (k / 2) % 2 ? -1 : 1), R: 1, r: 1.8, note: 'On the real line $\\frac{1}{1 + x^2}$ is smooth everywhere, yet its series stops at $|x| = 1$. The reason is off the line: poles at $i$ and $−i$, at distance $1$.' },
  { id: 'sin', name: 'Sine', terms: 'z − \\frac{z^3}{3!} + \\frac{z^5}{5!} − …', sum: 'sin z', a: (k) => (k % 2 ? ((k - 1) / 2) % 2 ? -1 / fact(k) : 1 / fact(k) : 0), R: Infinity, r: 6, note: 'Only odd powers. With few terms the zeros of the sum sit on the real line near those of $\\sin z$; add terms and more of them fall into place.' },
]

export function coefs(t, n) {
  const out = new Float64Array(n + 1)
  for (let k = 0; k <= n; k++) out[k] = t.a(k)
  return out
}
export function partialAt(a, x, y) {
  let re = 0, im = 0
  for (let k = a.length - 1; k >= 0; k--) {
    const r = re * x - im * y + a[k]
    im = re * y + im * x
    re = r
  }
  return [re, im]
}
// a square view (half-width view.r) of W × W pixels; rows from y0
export function partialRows(a, view, W, y0, rows, re, im) {
  const step = (2 * view.r) / W
  for (let j = 0; j < rows; j++) {
    const y = view.cy + view.r - (y0 + j + 0.5) * step
    for (let i = 0; i < W; i++) {
      const x = view.cx - view.r + (i + 0.5) * step
      let sr = 0, si = 0
      for (let k = a.length - 1; k >= 0; k--) {
        const r = sr * x - si * y + a[k]
        si = sr * y + si * x
        sr = r
      }
      re[j * W + i] = sr
      im[j * W + i] = si
    }
  }
}
