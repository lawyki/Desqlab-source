"""Inequalities that have no formula, e^x + x > 3 and sin x > 1/2: where they hold is tried with numbers.

What holds is looked at in small steps, and each place where it changes is made exact by halving. A place that the steps
could jump over (a curve that only touches) makes it say that it can't."""

import bisect
import math

import mpmath
import sympy as sp
from sympy.calculus.util import lcim

LOW, HIGH, STEPS = -60, 60, 4800
SAID = "Found with numbers between −60 and 60. There can be other solutions."


def solve(rels, s):
    """-> ([(from, to, is from in it, is to in it, the period)], what to say) or None when it can't be told for sure"""
    if any(r.free_symbols - {s} or r.has(sp.Piecewise) or isinstance(r, sp.Eq) for r in rels):  # no step stands on a zero
        return None
    ends = sorted({r.rhs if r.lhs == s else r.lhs for r in rels if s in (r.lhs, r.rhs) and (r.rhs if r.lhs == s else r.lhs).is_number}, key=sp.N)
    rest = [r for r in rels if s not in (r.lhs, r.rhs) or not (r.rhs if r.lhs == s else r.lhs).is_number]
    span = float(ends[-1] - ends[0]) if len(ends) > 1 else 0
    if 0 < span < 0.1:  # a window of milliseconds: in numbers of about 1, as the steps and the rounding here are
        ten = sp.Integer(10) ** math.floor(math.log10(span))
        put = lambda e: e.subs(s, s * ten)
        got = solve([r.func(put(r.lhs), put(r.rhs), evaluate=False) if r in rest else r.func(s, r.rhs / ten) if r.lhs == s else r.func(r.lhs / ten, s) for r in rels], s)
        back = lambda e: None if e is None else e * ten
        return got and ([(back(a), back(b), *o, back(p)) for a, b, *o, p in got[0]], got[1])
    waves = [r for r in rest if (r.lhs - r.rhs).has(sp.sin, sp.cos, sp.tan, sp.cot)]
    period = None
    if len(waves) == len(rels):
        found = [sp.periodicity(x, s) for r in waves for x in (r.lhs, r.rhs) if x.has(s)]
        if None not in found and all(p.is_number and p > 0 for p in found):
            period = found[0] if len(set(found)) == 1 else lcim(found)  # sp.lcm_list says π for 2π/3 and 2π
    holds, sizes = tested(rels, s)
    if period is not None:
        lo, hi = 0.0137 * float(period), 1.0137 * float(period)
    elif len(ends) > 1:
        lo, hi = float(ends[0]) - 1e-3, float(ends[-1]) + 1e-3
        if hi - lo > 2000:
            return None
    else:
        lo, hi = LOW + 0.0137, HIGH + 0.0137
        if ends and not lo < float(ends[0]) < hi:
            return None
    step = (hi - lo) / STEPS
    at = [lo + k * step for k in range(STEPS + 1)]
    gaps = without_value(rels, s, at)
    at = sorted({*at, *(v for x in gaps for j in range(17) for v in (x - step / 4 ** j, x + step / 4 ** j) if lo < v < hi)})
    yes = [holds(v) for v in at]
    if period is None and len(ends) < 2:
        if any(holds(v) != yes[0] for v in (-1e4, -907.3, -211.7, -97.1)) or any(holds(v) != yes[-1] for v in (97.1, 211.7, 907.3, 1e4)):
            return None
        if waves and any(yes[k] != yes[k + 1] for k in range(len(at) - 1) if abs(at[k]) > 30):
            return None
    touched = {}
    for v in touching(sizes, at):
        place = exact(v, rels, s, ends, sizes, 1e-6)
        if isinstance(place, sp.Float):
            return None
        k = min(max(bisect.bisect_right(at, v) - 1, 0), len(at) - 2)
        if yes[k] != yes[k + 1] or k in touched:
            return None
        if yes[k] != inside(place, rels, s, sizes):
            touched[k] = place
    for v in gaps:  # 1/(x − 1)² > 0 holds on both sides of 1, not at 1
        k = min(max(bisect.bisect_right(at, v) - 1, 0), len(at) - 2)
        if not (yes[k] and yes[k + 1]) or k in touched:
            continue
        place = exact(v, rels, s, ends, sizes, 1e-6)
        if isinstance(place, sp.Float):
            if all((y := g(v)) is not None and abs(y) < 1e6 for g in sizes):
                continue
            return None
        if not inside(place, rels, s, sizes):
            touched[k] = place
    out, start = [], None
    if yes[0]:
        start = (None, False)
    for k in range(len(at) - 1):
        if k in touched:
            if yes[k]:
                out.append([start[0], touched[k], start[1], False])
                start = (touched[k], False)
            else:
                out.append([touched[k], touched[k], True, True])
        if yes[k] == yes[k + 1]:
            continue
        a, b = at[k], at[k + 1]
        for _ in range(70):
            m = (a + b) / 2
            if holds(m) == yes[k]:
                a = m
            else:
                b = m
        place = exact((a + b) / 2, rels, s, ends, sizes)
        belongs = inside(place, rels, s, sizes)
        if belongs is None:
            return None
        if yes[k + 1]:
            start = (place, belongs)
        else:
            out.append([start[0], place, start[1], belongs])
            start = None
    if start:
        out.append([start[0], None, start[1], False])
    for o in out:  # x² + ln(x + 4) ≥ 0 from −3.9999999 on: −4 is what is written, and there it has no value
        for k in (0, 1):
            if isinstance(o[k], sp.Float) and o[k + 2]:
                near = sp.Rational(str(o[k])).limit_denominator(24)
                o[k + 2] = abs(near - o[k]) > 1e-6 * max(1, abs(near)) or inside(near, rels, s, sizes) is not False
    if len(out) > 9 or any(a is not None and b is not None and a != b and abs(float(b - a)) < 2e-5 * abs(float(a)) for a, b, *_ in out):  # both ends would read the same
        return None
    if period is None:
        return [(*o, None) for o in out], None if len(ends) > 1 else SAID
    if out and out[0][0] is None and out[-1][1] is None and len(out) > 1:  # the piece that goes over the end of a period
        last = out.pop()
        out[0][0], out[0][2] = last[0] - period, last[2]
    return [(*o, period) for o in out], None


def without_value(rels, s, at):
    """where something may have no value (1/x, ln x). Beside such a place it grows without end, and what holds can change
    and change back between two steps, so the steps get closer and closer there"""
    parts = set()
    for e in sp.preorder_traversal(sp.Tuple(*(x for r in rels for x in (r.lhs, r.rhs)))):
        if e.is_Pow and not (e.exp.is_Integer and e.exp > 0):
            parts.add(e.base)
        elif isinstance(e, sp.log):
            parts.add(e.args[0])
        elif isinstance(e, (sp.tan, sp.cot)):
            parts.add((sp.cos if isinstance(e, sp.tan) else sp.sin)(e.args[0]))
    out = []
    for p in parts:
        if s not in p.free_symbols:
            continue
        g = measured(sp.lambdify(s, p, "math"))
        ys = [g(v) for v in at]
        places = touching([g], at)
        for k in range(len(at) - 1):
            if ys[k] is None or ys[k + 1] is None or ys[k] * ys[k + 1] > 0:
                continue
            a, b = at[k], at[k + 1]
            for _ in range(60):
                m = (a + b) / 2
                a, b = (m, b) if (g(m) or 0) * ys[k] > 0 else (a, m)
            places.append((a + b) / 2)
        out += places
    return out


def measured(f):
    """f, with None where it has no value"""
    def at(v):
        try:
            y = f(v)
            return y if isinstance(y, (int, float)) and y == y and abs(y) != math.inf else None
        except (ValueError, ZeroDivisionError, OverflowError, TypeError):
            return None
    return at


def sides(s, r, way):
    """left minus right, worked out apart: ln x > ln x − 1 holds only where ln x is"""
    f = sp.lambdify(s, (r.lhs, r.rhs), way)
    return lambda v: (lambda a, b: a - b)(*f(v))


def tested(rels, s):
    """a function that says whether all of them hold at a number, and one for each that gives left minus right"""
    import operator
    signs = {sp.Gt: operator.gt, sp.Ge: operator.ge, sp.Lt: operator.lt, sp.Le: operator.le, sp.Ne: operator.ne, sp.Eq: operator.eq}
    fs = [(sides(s, r, "math"), next(o for c, o in signs.items() if isinstance(r, c))) for r in rels]

    sizes = [measured(f) for f, _ in fs]
    slow = [sides(s, r, "mpmath") for r in rels]

    def holds(v):
        for g, (_, sign), h in zip(sizes, fs, slow):
            y = g(v)
            if y is None and abs(v) > 12:  # e^1000 has more room there
                try:
                    y = h(mpmath.mpf(v))
                    y = y if isinstance(y, mpmath.mpf) and mpmath.isfinite(y) else None
                except (ValueError, ZeroDivisionError, OverflowError, TypeError):
                    y = None
            if y is None or not sign(y, 0):
                return False
        return True

    return holds, sizes


def touching(sizes, at):
    """where a curve comes to 0 and turns back between two steps: a single point is in or out that no step saw"""
    out = []
    for g in sizes:
        ys = [g(v) for v in at]
        for k in range(1, len(ys) - 1):
            a, b, c = ys[k - 1:k + 2]
            if None in (a, b, c) or not abs(b) <= abs(a) or not abs(b) <= abs(c) or a * b <= 0 or b * c <= 0:
                continue
            lo, hi = at[k - 1], at[k + 1]
            for _ in range(60):
                m, n = lo + (hi - lo) * 0.382, lo + (hi - lo) * 0.618
                y, z = g(m), g(n)
                lo, hi = (lo, n) if y is not None and (z is None or abs(y) < abs(z)) else (m, hi)
            y = g((lo + hi) / 2)
            if y is None or y * b <= 0 or abs(y) < 1e-7 * max(1e-6, abs(a), abs(c)) + 1e-12:
                out.append((lo + hi) / 2)
    return out


def exact(v, rels, s, ends, sizes, room=1e-9):
    """the place as a whole number, a fraction or a part of π when that is what it is, else the number"""
    for e in ends:
        if abs(float(e) - v) < room * max(1, abs(v)):
            return e
    for unit in (sp.S.One, sp.pi):
        q = sp.Rational(v / float(unit)).limit_denominator(24)
        if abs(float(q * unit) - v) < room * max(1, abs(v)) and any(is_end(r, s, q * unit) or (g(v - 1e-7) is None) != (g(v + 1e-7) is None) for r, g in zip(rels, sizes)):
            return q * unit
    return sp.Float(v, 15)


def is_end(r, s, e):
    """does left equal right there, or has one of them no value from there on"""
    try:
        d = (r.lhs - r.rhs).subs(s, e)
        if d.has(sp.zoo, sp.nan, sp.oo):
            return True
        with mpmath.workdps(40):
            return abs(sp.N(d, 40)) < 1e-30
    except (TypeError, ValueError, ZeroDivisionError):
        return False


def inside(place, rels, s, sizes):
    """does the end itself belong to it? None when that can't be told"""
    out = True
    for r, g in zip(rels, sizes):
        d = (r.lhs - r.rhs).subs(s, place)
        if d.has(sp.zoo, sp.nan, sp.oo, -sp.oo):
            return False
        y = complex(sp.N(d, 30))
        near = [g(float(place) + h) for h in (-1e-7, 1e-7)]
        if abs(y) < 1e-9 * max(1, abs(float(place))) or abs(y) < 1e-6 and None not in near and near[0] * near[1] < 0:
            out = out and isinstance(r, (sp.Ge, sp.Le, sp.Eq))
        elif None in near:  # the edge of where it has a value
            if isinstance(place, sp.Float):
                return None
            if abs(y.imag) > 1e-12:
                return False
            out = out and bool(r.func(y.real, 0))
        elif near[0] * near[1] < 0:  # it jumps from one side to the other
            return None if not isinstance(place, sp.Float) else False
        else:
            out = out and bool(r.func(y.real, 0))
    return out


def text(parts, s, w):
    name, letter = sp.latex(s), "n" if str(s) != "n" else "k"
    lt = lambda closed: r"\le" if closed else "<"

    def one(e):
        if w.f.get("degrees"):  # π/6 as 30°
            n = sp.nsimplify(sp.simplify(e * 180 / sp.pi)) if not e.has(sp.Float) else e * 180 / sp.pi
            return (w(n) if n.is_Integer else w.near(n)) + r"^{\circ}"
        return w.near(e) if e.has(sp.Float) else w(e)

    if len(parts) == 2 and parts[0][4] is None and parts[0][0] is None and parts[1][1] is None and parts[0][1] == parts[1][0] and not parts[0][3] and not parts[1][2]:
        return r"%s \ne %s" % (name, one(parts[0][1]))
    out = []
    for a, b, a_in, b_in, period in parts:
        if a is not None and a == b:
            out.append("%s = %s" % (name, one(a) + (r" + %s \cdot %s" % (letter, one(period)) if period is not None else "")))
        elif period is not None:
            if a is None:
                return r"%s \in \mathbb{R}" % name
            turn = "%s%s" % (r" + %s \cdot " % letter, one(period))
            zero = lambda e: turn[3:] if e == 0 else one(e) + turn
            out.append("%s %s %s %s %s" % (zero(a), lt(a_in), name, lt(b_in), zero(b)))
        elif a is None and b is None:
            return r"%s \in \mathbb{R}" % name
        elif a is None:
            out.append("%s %s %s" % (name, lt(b_in), one(b)))
        elif b is None:
            out.append("%s %s %s" % (name, r"\ge" if a_in else ">", one(a)))
        else:
            out.append("%s %s %s %s %s" % (one(a), lt(a_in), name, lt(b_in), one(b)))
    return r" \ \lor\ ".join(out) + (r",\quad %s \in \mathbb{Z}" % letter if parts[0][4] is not None else "")
