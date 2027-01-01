"""Functions in pieces: f(x) := { x² for 0 ≤ x < 2, 4 for x ≥ 2 }. Stored as \\begin{cases}x^2&0\\le x<2\\\\4&x\\ge 2\\end{cases}:
one row a piece, its formula and where it holds. The first row that fits counts, a row without a condition is all the
rest, and outside the rows the function has no value.

Inside it is SymPy's Piecewise. What needs to know the pieces one by one (derivative, integral, solving, writing) goes
through split(), which cuts the line of numbers at the borders, and join(), which puts it together again."""

import re

import sympy as sp
from sympy import S, oo

import calc
import units as un

SAID = {}  # the line as it is read -> as it was written, for one request

_cases = re.compile(r"\\begin\s*\{d?cases\}((?:(?!\\begin\s*\{d?cases\}).)*?)\\end\s*\{d?cases\}", re.S)
_rest = re.compile(r"(?:\\(?:text|mathrm|operatorname)\s*\{\s*)?(?<![A-Za-z\\])(?:otherwise|else|elsewhere|muuten|muulloin|muualla)(?![A-Za-z])\s*\}?")
_when = re.compile(r"^\s*(?:\\(?:text|mathrm)\s*\{\s*(?:if|when|for|kun|jos)\s*\}|(?:if|when|kun|jos)(?![A-Za-z]))")
_and = re.compile(r"\\(?:text|mathrm|operatorname)\s*\{\s*(?:and|ja)\s*\}")
_or = re.compile(r"\\(?:text|mathrm|operatorname)\s*\{\s*(?:or|tai)\s*\}")
_mark = re.compile(r"\\(?:le|ge|ne|lt|gt|leq|geq|neq|leqslant|geqslant)(?![A-Za-z])|[<>=≤≥≠]")
_end = re.compile(r"(?:\s|\\[ ,;:]|~|\{,\}|[,;:.])+$")


def rows_of(inside, at):
    """cut at a sign that stands in no bracket"""
    out, depth, k = [""], 0, 0
    while k < len(inside):
        one = inside[k:k + 2] if inside[k] == "\\" else inside[k]
        if depth == 0 and one == at:
            out.append("")
        else:
            depth += (one == "{") - (one == "}")
            out[-1] += one
        k += len(one)
    return out


def flat(tex):
    """the pieces as \\pieces{x^2 \\when 0\\le x<2 \\\\ 4 \\when x\\ge 2}, so that no = in a condition cuts the line. Equations
    in a brace have no & and stay a system."""
    if "cases" not in tex:
        return tex

    def one(m):
        rows = [rows_of(r, "&") for r in rows_of(re.sub(r"\\hline", "", m.group(1)), "\\\\")]
        rows = [r for r in rows if any(c.strip() for c in r)]
        if not rows and "&" in m.group(1):
            return r"\pieces{\when }"
        if not rows or all(len(r) == 1 for r in rows) or any(_mark.search(r[0]) for r in rows):
            return m.group(0)
        out = []
        for r in rows:
            c = _end.sub("", _or.sub(r"\\lor ", _and.sub(r"\\land ", _when.sub("", _rest.sub("", "".join(r[1:]))))))
            out.append("%s\\when %s" % (_end.sub("", r[0]), c))
        return r"\pieces{%s}" % r"\\".join(out)

    new = _cases.sub(one, tex)
    if new != tex:
        SAID[new] = tex
    return new


def back(tex):
    """\\pieces{…} as LaTeX's cases again"""
    while (at := tex.find("\\pieces{")) >= 0 and (e := un.closing(tex, at + 7)) is not None:
        tex = "%s\\begin{cases}%s\\end{cases}%s" % (tex[:at], tex[at + 8:e].replace("\\when ", "&"), tex[e + 1:])
    return tex


# ---------------------------------------------------------------- reading

def read(reader):
    """what stands behind \\pieces -> a Piecewise"""
    rows, _ = calc.cut(reader.group(), lambda t: t == ("op", ";"))
    out = []
    for k, r in enumerate(rows):
        parts, _ = calc.cut(r, lambda t: t == ("cmd", "when"))
        if not any(parts):
            continue
        if not parts[0]:
            raise calc.CalcError("A piece has no formula yet.")
        value = reader.inner(parts[0])
        if calc.is_vector(value) or calc.has_error(value):
            raise calc.CalcError("A function in pieces works without vectors and ±.")
        when = condition(reader, parts[1]) if len(parts) > 1 and parts[1] else S.true
        out.append((value, when))
        if when is S.true:
            if any(q for n in rows[k + 1:] for q in n if q != ("cmd", "when")):
                raise calc.CalcError("Write where each piece holds. Only the last one may be left open.")
            break
    if not out:
        raise calc.CalcError("A piece has no formula yet.")
    reader.did(2)
    return sp.Piecewise(*out, evaluate=False)


def condition(reader, toks):
    either, _ = calc.cut(toks, lambda t: t == ("cmd", "lor"))
    if len(either) > 1:
        return sp.Or(*(condition(reader, p) for p in either))
    both, _ = calc.cut(toks, lambda t: t in (("cmd", "land"), ("op", ","), ("op", ";")))
    rels = []
    for p in both:
        parts, signs = calc.cut(p, lambda t: t in calc.RELS)
        if not signs or not all(parts):
            raise calc.CalcError("Write where a piece holds as an interval, such as 0 ≤ x < 2.")
        sides = [reader.inner(q) for q in parts]
        rels += [calc.KIND[calc.RELS[f]](sides[k], sides[k + 1]) for k, f in enumerate(signs)]
    return sp.And(*rels)


# ---------------------------------------------------------------- which piece

NO_FIT = "The value and the borders of the pieces have different units."
has = lambda e: isinstance(e, sp.Basic) and e.has(sp.Piecewise)
units = {sp.Symbol(c, real=True) for c in un.LETTERS}


def holds(c):
    """is a condition true? None while a letter in it has no value"""
    if c in (S.true, S.false):
        return bool(c)
    if isinstance(c, (sp.And, sp.Or)):
        all_ = [holds(x) for x in c.args]
        stop = isinstance(c, sp.Or)
        return stop if stop in all_ else None if None in all_ else not stop
    if isinstance(c, sp.Not):
        x = holds(c.args[0])
        return None if x is None else not x
    d = sp.expand(c.lhs - c.rhs)
    if d.free_symbols - units or has(d):
        return None
    if d == 0:
        return isinstance(c, (sp.Eq, sp.Le, sp.Ge))
    m = un.measured(d)
    if m is None or m == "scale":
        raise calc.CalcError(NO_FIT)
    if m[0].is_infinite:
        return bool(c.func(m[0], 0))
    return calc.truth(c.func(m[0], S.Zero, evaluate=False))


def put(body, x, arg):
    """body with arg for x. In f(f(x)) the pieces of the inner one go outside, so that no border is a function in pieces"""
    inner = next((p for p in arg.atoms(sp.Piecewise) if not any(has(v) for v, _ in p.args)), None) if has(body) and has(arg) else None
    if inner is None:
        return settle(body.subs(x, arg))
    return settle(sp.Piecewise(*((put(body, x, arg.xreplace({inner: v})), c) for v, c in inner.args), evaluate=False))


def settle(e):
    """takes the piece that counts wherever that is known"""
    def pick(p):
        left = []
        for v, c in p.args:
            yes = holds(c)
            if yes and not left:
                return settle(v)
            if yes is not False:
                left.append((v, S.true if yes else c))
        return sp.Piecewise(*left, evaluate=False) if left else S.NaN
    if not has(e):
        return e
    out = e.replace(lambda x: isinstance(x, sp.Piecewise), pick)
    return S.NaN if out.has(S.NaN) else out


# ---------------------------------------------------------------- the pieces one by one

at = lambda b: float(b) if b.is_infinite else calc.value(b.subs(calc.ONES)).real
same = lambda a, b: sp.simplify(a - b) == 0


def branch(e, x, number):
    """the formula that counts at this number, or None where there is no value"""
    def pick(p):
        for v, c in p.args:
            if c is S.true or c is not S.false and calc_true(c, x, number):
                return branch(v, x, number) if has(v) else v
        return S.NaN
    out = e.replace(lambda v: isinstance(v, sp.Piecewise), lambda p: S.NaN if (q := pick(p)) is None else q)
    return None if out.has(S.NaN) else out


def calc_true(c, x, number):
    if isinstance(c, (sp.And, sp.Or)):
        return (all if isinstance(c, sp.And) else any)(calc_true(y, x, number) for y in c.args)
    if isinstance(c, sp.Not):
        return not calc_true(c.args[0], x, number)
    if c in (S.true, S.false):
        return bool(c)
    return calc.truth(c.func(*(y.subs(calc.ONES).subs(x, sp.Float(number, 25)) for y in (c.lhs, c.rhs)), evaluate=False)) is True


def split(e, x):
    """-> the borders in order, the formula before, between and after them (None: no value), and the value at each border"""
    borders = []
    for p in e.atoms(sp.Piecewise):
        for _, c in p.args:
            for r in c.atoms(sp.core.relational.Relational):
                d = r.lhs - r.rhs
                if d.free_symbols - units - {x} or x not in d.free_symbols:
                    raise calc.CalcError("The borders of the pieces have a letter without a value.")
                for b in sp.solve(d, x):
                    if b.is_infinite or calc.value(b.subs(calc.ONES)) is None or abs(calc.value(b.subs(calc.ONES)).imag) > 1e-12:
                        continue
                    if not any(calc.close(at(b), at(o), 1e-12) for o in borders):
                        borders.append(b)
    borders.sort(key=at)
    n = [at(b) for b in borders]
    if not n:
        return [], [branch(e, x, 0.123)], []
    inside = [n[0] - 1 - abs(n[0]), *((a + b) / 2 for a, b in zip(n, n[1:])), n[-1] + 1 + abs(n[-1])]
    ats = [settle(e.subs(x, b)) for b in borders]
    return borders, [branch(e, x, v) for v in inside], [None if v.has(S.NaN) else v for v in ats]


def join(x, borders, forms, ats):
    """the other way round, with no border that changes nothing"""
    k = 0
    borders, forms, ats = list(borders), list(forms), list(ats)
    value = lambda f, b: None if f is None else f.subs(x, b)
    fits = lambda f, k: f is not None and ats[k] is not None and same(value(f, borders[k]), ats[k])
    while k < len(borders):
        a, b = forms[k], forms[k + 1]
        if a is None and b is None and ats[k] is None or a is not None and b is not None and same(a, b) and fits(a, k):
            del borders[k], ats[k], forms[k + 1]
        else:
            k += 1
    if not borders:
        return S.NaN if forms[0] is None else forms[0]
    out = []
    for k, f in enumerate(forms):
        if f is not None:
            low = [(sp.Le if fits(f, k - 1) else sp.Lt)(borders[k - 1], x)] if k else []
            high = [(sp.Le if fits(f, k) and not fits(forms[k + 1], k) else sp.Lt)(x, borders[k])] if k < len(borders) else []
            out.append((f, sp.And(*low, *high)))
        if k < len(borders) and ats[k] is not None and not fits(f, k) and not fits(forms[k + 1], k):
            out.append((ats[k], sp.Eq(x, borders[k])))
    return sp.Piecewise(*out, evaluate=False) if out else S.NaN


def derive(e, x, n=1):
    """the derivative. At a border there is one only where both sides meet with the same slope"""
    if not has(e):
        return sp.diff(e, x, n)
    for _ in range(n):
        if not has(e):
            return sp.diff(e, x)
        borders, forms, ats = split(e, x)
        slopes = [None if f is None else sp.diff(f, x) for f in forms]
        there = []
        for k, b in enumerate(borders):
            a, c = forms[k], forms[k + 1]
            smooth = None not in (a, c, ats[k]) and same(a.subs(x, b), ats[k]) and same(c.subs(x, b), ats[k]) and same(slopes[k].subs(x, b), slopes[k + 1].subs(x, b))
            there.append(slopes[k].subs(x, b) if smooth else None)
        e = join(x, borders, slopes, there)
        if e is S.NaN:
            raise calc.CalcError("The function has no derivative there.")
    return e


GAP = "The function has no value at some point between the limits."


def integral(e, x, a, b, one):
    """from a to b piece by piece. one(f, lo, hi): the integral of a single formula"""
    borders, forms, _ = split(e, x)
    fixed = lambda v: not v.free_symbols - units
    if fixed(a) and fixed(b):
        for end in (a, b):
            if end.is_finite and end != 0 and any(o not in (0, end) and un.measured(end - o) is None for o in borders):
                raise calc.CalcError(NO_FIT)
        if at(a) > at(b):
            return -integral(e, x, b, a, one)
        edges, out = [-oo, *borders, oo], S.Zero
        for f, lo, hi in zip(forms, edges, edges[1:]):
            lo, hi = a if at(lo) < at(a) else lo, b if at(hi) > at(b) else hi
            if at(lo) < at(hi):
                if f is None:
                    raise calc.CalcError(GAP)
                out += one(f, lo, hi)
        return out
    whole = total(e, x, one, borders, forms)
    return settle(whole.subs(x, b)) - settle(whole.subs(x, a))


def total(e, x, one, borders=None, forms=None):
    """one unbroken integral function over all the pieces that hang together"""
    if borders is None:
        borders, forms, _ = split(e, x)
    raw = [None if f is None else one(f, None, None) for f in forms]
    first = next((k for k, f in enumerate(raw) if f is not None), None)
    if first is None:
        raise calc.CalcError(GAP)
    ats = []
    for k, b in enumerate(borders):
        f, g = raw[k], raw[k + 1]
        if f is not None and g is not None:
            raw[k + 1] = sp.expand(g + f.subs(x, b) - g.subs(x, b))
        if f is not None and g is None and any(r is not None for r in raw[k + 1:]):
            raise calc.CalcError(GAP)
        ats.append((f if f is not None else raw[k + 1]).subs(x, b) if f is not None or raw[k + 1] is not None else None)
    zero = next((f.subs(x, 0) for f, lo, hi in zip(raw, [-oo, *borders], [*borders, oo]) if f is not None and at(lo) <= 0 <= at(hi)), None)
    if zero is not None and zero.is_finite:  # it begins from 0 where it can, as one writes it by hand
        raw, ats = [[None if f is None else sp.expand(f - zero) for f in part] for part in (raw, ats)]
    return join(x, borders, raw, ats)


def roots(e, x, find):
    """where it is zero -> [the places], and True when that is so over a whole piece. find(f): the zeros of one formula"""
    borders, forms, ats = split(e, x)
    edges = [-oo, *borders, oo]
    out, all_ = [], []
    for f, lo, hi in zip(forms, edges, edges[1:]):
        if f is None:
            continue
        if sp.simplify(f) == 0:
            all_.append((lo, hi))
            continue
        if x in f.free_symbols:
            out += [r for r in find(f) if at(lo) < at(r) < at(hi) and not calc.close(at(r), at(lo), 1e-12) and not calc.close(at(r), at(hi), 1e-12)]
    out += [b for b, v in zip(borders, ats) if v is not None and sp.simplify(v) == 0]
    return sorted(out, key=at), all_


def solution_set(rel, x):
    """an equation or inequality of numbers, as a set"""
    borders, forms, ats = split(rel.lhs - rel.rhs, x)
    edges = [-oo, *borders, oo]
    out = S.EmptySet
    for f, lo, hi in zip(forms, edges, edges[1:]):
        if f is None:
            continue
        here = sp.Interval.open(lo, hi)
        if x not in f.free_symbols:
            part = here if calc.truth(rel.func(f, S.Zero, evaluate=False)) else S.EmptySet
        else:
            part = calc.polynomial_roots(f, x) if isinstance(rel, sp.Eq) else None
            part = part or sp.solveset(rel.func(f, 0), x, S.Reals)
            if isinstance(part, sp.FiniteSet):
                part = sp.FiniteSet(*[r for r in part if at(lo) < at(r) < at(hi)])
            else:
                part = sp.Intersection(part, here)
        out = sp.Union(out, part)
    for b, v in zip(borders, ats):
        if v is not None and calc.truth(rel.func(v, S.Zero, evaluate=False)):
            out = sp.Union(out, sp.FiniteSet(b))
    if out.has(sp.ConditionSet, sp.Intersection, sp.Complement):
        raise calc.CalcError("This could not be solved piece by piece.")
    return out


# ---------------------------------------------------------------- writing

def text(e, x, form, border):
    """as LaTeX: one row for each piece. form(f) and border(b) write a formula and a border"""
    borders, forms, ats = split(e, x)
    e = join(x, borders, forms, ats)
    if not has(e):
        return form(e)
    name = un.back(sp.latex(x))
    rows = []
    for f, c in e.args:
        c = c.args if isinstance(c, sp.And) else [c]
        low = high = ""
        for r in c:
            if isinstance(r, sp.Eq):
                low, high = "", "=" + border(r.rhs if r.lhs == x else r.lhs)
                break
            left = r.lhs == x
            b, less = (r.rhs if left else r.lhs), isinstance(r, (sp.Lt, sp.Le)) == left
            sign = isinstance(r, (sp.Lt, sp.Gt))
            if less:
                high = ("<" if sign else r"\le ") + border(b)
            else:
                low = (border(b), "<" if sign else r"\le ")
        if low and high:
            said = low[0] + low[1] + name + high
        elif low:
            said = name + (">" if low[1] == "<" else r"\ge ") + low[0]
        else:
            said = name + high
        rows.append("%s & %s" % (form(f), said))
    return r"\begin{cases}%s\end{cases}" % r" \\ ".join(rows)
