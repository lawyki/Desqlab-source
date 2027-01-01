"""Differential equations of the calculator (calc.py): y' = -k y, v' = g - k v^2, y'' = -w^2 y, with start values.
Only kinds with a formula of their own are solved here, and every answer is put back into the equation with numbers."""
import random

import sympy as sp

MANY = "The calculator found no formula for this differential equation."
DEPENDS = "The answer depends on the letters. Give them values on the lines above."
START = "The start values do not fit the equation."


class NoFormula(Exception):
    pass


def _integral(f, x):
    out = sp.integrate(sp.expand(f), x)
    if out.has(sp.Integral, sp.Piecewise):
        raise NoFormula(MANY)
    return out


def _sign(e):
    e = sp.factor(sp.simplify(e))
    if e.is_zero:
        return 0
    if e.is_positive or e.is_negative:
        return 1 if e.is_positive else -1
    raise NoFormula(DEPENDS)


def _linear(p, q, x, c):
    if q == 0:
        return c * sp.exp(_integral(p, x))
    if not p.has(x) and not q.has(x) and p != 0:
        return c * sp.exp(p * x) - q / p
    up = _integral(p, x)
    return sp.powsimp(sp.expand(sp.exp(up) * (c + _integral(sp.powsimp(sp.expand(q * sp.exp(-up))), x))))


def _square(a, b, d, x, start):
    """y' = a y^2 + b y + d with numbers: growth with a ceiling, a fall with drag"""
    s = _sign(b * b - 4 * a * d)
    x0, y0 = start
    if s == 0:
        r = -b / (2 * a)
        return r if sp.simplify(y0 - r) == 0 else r + 1 / (1 / (y0 - r) - a * (x - x0))
    if s < 0:
        w = sp.sqrt(4 * a * d - b * b) / 2
        return (w * sp.tan(w * (x - x0) + sp.atan((a * y0 + b / 2) / w)) - b / 2) / a
    w = sp.sqrt(sp.factor(b * b - 4 * a * d))
    r, q = (-b + w) / (2 * a), (-b - w) / (2 * a)
    if sp.simplify(r - y0) == 0 or sp.simplify(q - y0) == 0:
        return y0
    if b == 0 and y0 == 0:
        return sp.simplify(d / (w / 2)) * sp.tanh(w / 2 * (x - x0))
    k = sp.simplify((y0 - r) / (y0 - q))
    if sp.simplify(r) == 0:  # 1200 / (1 + 11 e^(-0.4t)): both sides divided by the part that grows
        r, q, k, w = q, r, 1 / k, -w
    grow = sp.exp(-w * (x - x0))
    if sp.simplify(q) == 0:
        return r / (1 - k / grow) if sp.simplify(r) != 0 else sp.S.Zero
    return (r - q * k / grow) / (1 - k / grow)


def _apart(rhs, y, x, start, c):
    """y' = g(x) h(y): the two sides integrated"""
    got = sp.separatevars(sp.factor(rhs), dict=True, symbols=(x, y))
    if not got:
        raise NoFormula(MANY)
    left, right = _integral(1 / got[y], y), _integral(got[x] * got["coeff"], x)
    if start:
        const = left.subs(y, start[1]) - right.subs(x, start[0])
        if const.has(sp.zoo, sp.nan, sp.oo):
            raise NoFormula(START)
    else:
        const = c
    return [v for v in sp.solve(sp.Eq(left, right + const), y) if not v.has(y)]


def _second(b, k, q, x, c1, c2):
    s = _sign(b * b - 4 * k)
    if s < 0:
        w = sp.sqrt(sp.factor(4 * k - b * b)) / 2
        one, two = sp.exp(-b * x / 2) * sp.cos(w * x), sp.exp(-b * x / 2) * sp.sin(w * x)
    elif s == 0:
        one, two = sp.exp(-b * x / 2), x * sp.exp(-b * x / 2)
    else:
        w = sp.sqrt(sp.factor(b * b - 4 * k))
        one, two = sp.exp((w - b) * x / 2), sp.exp((-w - b) * x / 2)
    out = c1 * one + c2 * two
    if sp.simplify(q) == 0:
        return out
    if not q.has(x) and k != 0:
        return out + q / k
    wr = sp.simplify(one * two.diff(x) - two * one.diff(x))
    more = two * _integral(sp.simplify(one * q / wr), x) - one * _integral(sp.simplify(two * q / wr), x)
    return out + sp.simplify(more)


def holds(sol, rest, ys, x, starts, order, since=0.05, until=0.9):
    """the answer in the equation and in the start values, with numbers"""
    chance = random.Random(5)
    seen = 0
    names = sorted((sol.free_symbols | rest.free_symbols | set().union(*(sp.sympify(v).free_symbols for _, _, v in starts))) - {x, *ys}, key=str)
    for _ in range(12):
        at = {n: sp.Float(chance.uniform(0.4, 1.9), 30) for n in names}
        one = sol.subs(at)
        put = {y: one.diff(x, k) for k, y in enumerate(ys[:order + 1])}
        t = sp.Float(chance.uniform(since, until), 30)
        v = [sp.N(rest.subs(at).subs(put).subs(x, t), 25)] + [sp.N(one.diff(x, k).subs(x, sp.sympify(x0).subs(at)) - sp.sympify(y0).subs(at), 25) for k, x0, y0 in starts]
        size = 1 + sum(abs(sp.N(q.subs(x, t), 25)) for q in put.values())
        if not all(q.is_number and q.is_finite for q in [*v, size]):
            continue
        if any(abs(q) > 1e-9 * size for q in v):
            return False
        seen += 1
        if seen == 3:
            return True
    return False


def solve(rest, ys, x, starts, names):
    """rest = 0 with ys = [y, y', y''], starts = [(which derivative, x0, value)]
    -> (y as formulas of x, does the first one hold also later on)"""
    order = max((k for k, y in enumerate(ys) if rest.has(y)), default=0)
    if not order:
        raise NoFormula(MANY)
    # letters without a value count as positive: what is found is a formula that holds for the others too
    letters = {s: sp.Dummy(str(s), positive=True) for s in set().union(rest.free_symbols, *(sp.sympify(v).free_symbols | sp.sympify(x0).free_symbols for _, x0, v in starts)) - {x, *ys}}
    back = {d: s for s, d in letters.items()}
    rest0, starts0 = rest, starts
    rest, starts = rest.subs(letters), [(k, sp.sympify(x0).subs(letters), sp.sympify(v).subs(letters)) for k, x0, v in starts]
    y, top = ys[0], ys[order]
    if sp.degree(sp.numer(sp.together(rest)), top) != 1 or len(starts) > order or any(k >= order for k, *_ in starts):
        raise NoFormula(START if starts and len(starts) > order else MANY)
    rhs = sp.expand(sp.solve(rest, top)[0])
    cs = [sp.Symbol(n, real=True) for n in names[:order]]
    start = (starts[0][1], starts[0][2]) if starts else None
    if order == 1:
        p = sp.simplify(rhs.diff(y))
        poly = rhs.as_poly(y) if not rhs.has(x) else None
        if not p.has(y):
            out = [_linear(p, sp.simplify(rhs.subs(y, 0)), x, cs[0])]
        elif poly and poly.degree() == 2 and start:
            out = [_square(*(poly.coeff_monomial(y ** k) for k in (2, 1, 0)), x, start)]
        else:
            out = _apart(rhs, y, x, start, cs[0])
    else:
        b, k = -rhs.coeff(ys[1]), -rhs.coeff(y)
        q = sp.simplify(rhs + b * ys[1] + k * y)
        if q.has(y, ys[1]) or (b + k).has(x):
            raise NoFormula(MANY)
        out = [_second(b, k, q, x, *cs)]
    good = []
    for one in out:
        here = [c for c in cs if one.has(c)]
        if starts and here:
            found = sp.solve([one.diff(x, k).subs(x, x0) - v for k, x0, v in starts], here, dict=True)
            if not found:
                raise NoFormula(START)
            one = one.subs(found[0])
        one = one.subs(back)
        if holds(one, rest0, ys, x, starts0, order):
            good.append(one)
    if not good:
        raise NoFormula(MANY)
    return good, holds(good[0], rest0, ys, x, starts0, order, 2, 30)
