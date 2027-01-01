"""Matrices and phasors for the calculator (calc.py): a line that has one of them is read and worked out here.

A matrix is written on one line, [1, 2; 3, 4], or as LaTeX has it. A phasor is an amount and its angle, 10 A∠30°. Neither
is a number to SymPy, so they are kept apart from the other values, in env.grids. Units go along: [2, 1; 1, 3] Ω."""

import cmath
import math
import re

import mpmath
import sympy as sp

import calc
import units as un

S, I = sp.S, sp.I
MOST = 6  # rows and columns
LETTERS_MOST = 4  # with letters in it, where the inverse grows fast
OF_ONE = ("det", "rank", "trace", "rref", "eigVals", "eigVecs", "conj", "arg", "identity")

# ---------------------------------------------------------------- how it is written

_env = re.compile(r"\\begin\{([pbBv]?)(?:small)?matrix\}((?:(?!\\begin).)*?)\\end\{[pbBv]?(?:small)?matrix\}", re.S)
_turned = re.compile(r"\^\s*(?:\{\s*(?:T|\\(?:text|mathrm|mathsf)\{T\}|\\intercal)\s*\}|T(?![A-Za-z]))")
# as it is typed, in any capitals: a word only with its bracket
_bare = re.compile(r"(?<![A-Za-z\\{])(?:%s)(?=(?:\s|~|\\ )*(?:\\left)?\s*\()" % "|".join(OF_ONE), re.I)
_exact = {w.lower(): w for w in OF_ONE}
_apart = re.compile(r"\{,\}|[,;(){}\[\]]")
_space = r"(?:\s|~|\\[ ,:!])*"
_edge = re.compile(r"^%s|%s$" % (_space, _space))


def cells(inside):
    """[1, 2; 3, 4] without its brackets -> its rows, and whether a comma between two digits was taken for "and"."""
    marks, depth = [], 0
    for m in _apart.finditer(inside):
        c = m.group(0)
        if c in ("{,}", ",", ";"):
            if not depth:
                tight = c != ";" and inside[m.start() - 1:m.start()].isdigit() and inside[m.end():m.end() + 1].isdigit()
                marks.append((m.start(), m.end(), c == ";", tight))
        else:
            depth += 1 if c in "({[" else -1
    loose = [x for x in marks if not x[2] and not x[3]]
    wide = any(re.match(r"\s|~|\\[ ,]", inside[x[1]:]) for x in loose)
    tight = [x for x in marks if x[3]]
    # [1,5] is still one and a half in brackets
    if not any(x[2] for x in marks) and not loose and len(tight) < 2:
        return None, False

    def even(taken):
        """has every row the same number of places, with these commas between them?"""
        counts = [1]
        for x in marks:
            if x[2]:
                counts.append(1)
            elif x in taken:
                counts[-1] += 1
        return len(set(counts)) == 1

    # 1,5, 2,5: with a space behind the others the tight ones are decimals, if the rows come out even so
    decimals = bool(tight and loose) and even(loose) and (wide or not even(loose + tight))
    rows, at = [[]], 0
    for a, b, down, close in marks:
        if close and decimals:
            continue
        rows[-1].append(_edge.sub("", inside[at:a]))
        at = b
        if down:
            rows.append([])
    rows[-1].append(_edge.sub("", inside[at:]))
    if rows[-1] == [""] and len(rows) > 1:
        rows.pop()
    return rows, bool(tight) and not decimals


def written(tex, put, envs=True):
    """The line with put(rows, kind) in place of each matrix; and was a comma taken for "and" somewhere?"""
    tight = False

    def of_env(m):
        rows = [[_edge.sub("", c) for c in r.split("&")] for r in re.split(r"\\\\(?:\[[^\]]*\])?", m.group(2)) if _edge.sub("", r)]
        return put(rows, m.group(1))

    if envs:
        tex = _env.sub(of_env, tex)
    out, opened, i = [], [], 0
    while i < len(tex):  # the innermost brackets first
        c = tex[i]
        if c == "\\" and tex[i + 1:i + 2] not in ("", "[", "]"):
            m = re.compile(r"\\(?:left|right)\s*(?=[\[\]])|\\(?:[A-Za-z]+|.)", re.S).match(tex, i)
            out.append(m.group(0))
            i = m.end()
            continue
        if c == "[":
            opened.append(len(out))
        if c == "]" and opened:
            a = opened.pop()
            inside = re.sub(r"\\right\s*$", "", "".join(out[a + 1:]))
            rows, was = cells(inside)
            if rows:
                begin = a - 1 if a and out[a - 1].startswith("\\left") else a
                out[begin:] = [put(rows, "")]
                tight = tight or was
                i += 1
                continue
        out.append(c)
        i += 1
    return "".join(out), tight


def flat(tex, known=False):
    """The line with its matrices as [a , b ; c , d], so that no comma in them can pass for a decimal one"""
    tex = _bare.sub(lambda m: r"\operatorname{%s}" % _exact[m.group(0).lower()], tex)
    if "[" not in tex and "matrix" not in tex and not known:
        return tex
    new, _ = written(tex, lambda rows, kind: (r"\det " if kind == "v" else "") + r"\left[" + " ; ".join(" , ".join(r) + (" , " if len(rows) == 1 and len(r) == 1 else "") for r in rows) + r"\right]")
    return _turned.sub(r"^{\\top}", new) if new != tex or known else tex


def drawn(tex):
    """the line as it is shown: a matrix that was typed on one line is drawn"""
    tex = _bare.sub(lambda m: r"\operatorname{%s}" % _exact[m.group(0).lower()], tex)
    new = written(tex, lambda rows, kind: r"\begin{%smatrix}%s\end{%smatrix}" % (kind or "p", r" \\ ".join(" & ".join(r) for r in rows), kind or "p"), False)[0]
    # one pair of brackets is enough around it
    return re.sub(r"\\left\(\s*(\\begin\{pmatrix\}(?:(?!\\begin|\\end).)*\\end\{pmatrix\})\s*\\right\)", r"\1", new)


def speaks(toks, env):
    """does the line have a matrix or a phasor in it?"""
    depth = []
    for k, t in enumerate(toks):
        if t[0] == "cmd" and (t[1] in OF_ONE or t[1] in ("angle", "top")):
            return True
        if t in calc.OPENERS:
            depth.append(t)
        elif t in calc.CLOSERS and depth:
            depth.pop()
        elif t in (("op", ","), ("op", ";")) and depth and depth[-1] == ("op", "["):
            return True
        elif env.grids and (t[0] == "let" or t[0] == "cmd" and t[1] in calc.GREEK):
            try:
                if calc.letter_of(toks[k:])[0] in env.grids:
                    return True
            except calc.CalcError:
                pass
    return False


# ---------------------------------------------------------------- the two kinds of value

free = lambda e: {str(x) for x in e.free_symbols} - un.LETTERS
units_of = lambda powers: un._one(powers)


class Grid:
    def __init__(self, rows):
        self.rows = rows
        self.size = (len(rows), len(rows[0]))

    def each(self, f):
        return Grid([[calc.bounded(f(x)) for x in r] for r in self.rows])

    def all(self):
        return [x for r in self.rows for x in r]


class Phasor:
    """z in the units of the SI, and the powers of its unit"""

    def __init__(self, z, powers):
        if not cmath.isfinite(z):
            raise calc.CalcError("This has no value.")
        self.z, self.powers = z, tuple(powers)


number = lambda v: isinstance(v, sp.Expr)
size_text = lambda g: "%d × %d" % g.size


def phasor(v):
    if isinstance(v, Phasor):
        return v
    if isinstance(v, Grid):
        raise calc.CalcError("A matrix and a phasor can’t be put together yet.")
    if free(v):
        raise calc.CalcError("%s has no value yet. Write it on a line above: %s := …" % ((un.back(calc.plain(calc.by_choice(free(v))[0])),) * 2))
    if calc.is_vector(v) or calc.has_error(v):
        raise calc.CalcError("A phasor needs a plain number and an angle, as in 10∠30°.")
    n, powers, _ = calc.amount(v)
    return Phasor(calc.value(n), powers)


def plus(a, b, sign):
    if number(a) and number(b):
        return a + sign * b
    if isinstance(a, Phasor) or isinstance(b, Phasor):
        a, b = phasor(a), phasor(b)
        if a.powers != b.powers and a.z and b.z:
            raise calc.CalcError("These units don’t go together.")
        z = a.z + sign * b.z
        # what is left of 10∠0° + 10∠180° is rounding
        return Phasor(0j if abs(z) < 1e-13 * (abs(a.z) + abs(b.z)) else z, a.powers if a.z else b.powers)
    if number(a) or number(b):
        raise calc.CalcError("A matrix and a number can’t be added.")
    if a.size != b.size:
        raise calc.CalcError("These matrices have different sizes: %s and %s." % (size_text(a), size_text(b)))
    return Grid([[calc.bounded(x + sign * y) for x, y in zip(p, q)] for p, q in zip(a.rows, b.rows)])


def product(a, b, sign=None):
    if number(a) and number(b):
        return calc.between(a, b, sign or "cdot") if sign and calc.is_vector(a) and calc.is_vector(b) else calc.times(a, b)
    if isinstance(a, Phasor) or isinstance(b, Phasor):
        a, b = phasor(a), phasor(b)
        return Phasor(a.z * b.z, [p + q for p, q in zip(a.powers, b.powers)])
    if number(a) and calc.is_vector(a) and b.size[0] == 1:
        a = column(a, 3 if calc.parts_of(a)[2] != 0 else 2)
    elif number(b) and calc.is_vector(b):
        b = column(b, a.size[1])
    if number(a) or number(b):
        k, g = (a, b) if number(a) else (b, a)
        plain_entry(k)
        return g.each(lambda x: x * k)
    (n, m), (p, q) = a.size, b.size
    if m != p:
        # two columns: the dot product is all it can mean
        if sign and a.size == b.size and 1 in a.size:
            return sp.expand(sum((x * y for x, y in zip(a.all(), b.all())), S.Zero))
        raise calc.CalcError("%s times %s doesn’t work: the first has %s columns and the second %s rows." % (size_text(a), size_text(b), m, p))
    return Grid([[calc.bounded(sp.expand(sum((a.rows[i][k] * b.rows[k][j] for k in range(m)), S.Zero))) for j in range(q)] for i in range(n)])


def column(v, n):
    """the vector 3i + 4j as a column with n places"""
    parts = calc.parts_of(v)
    if n not in (2, 3) or any(x != 0 for x in parts[n:]):
        raise calc.CalcError("The vector and the matrix have different sizes.")
    return Grid([[x] for x in parts[:n]])


def crossed(a, b):
    if a.size != b.size or sorted(a.size) != [1, 3]:
        raise calc.CalcError("× needs two vectors with three parts each.")
    p, q = a.all(), b.all()
    out = [[calc.bounded(sp.expand(p[(k + 1) % 3] * q[(k + 2) % 3] - p[(k + 2) % 3] * q[(k + 1) % 3]))] for k in range(3)]
    return Grid(out) if a.size[1] == 1 else transposed(Grid(out))


def plain_entry(e):
    if calc.is_vector(e) or calc.has_error(e):
        raise calc.CalcError("A matrix can’t have ± or vectors inside.")
    if not e.is_finite and e.is_number or e.has(S.NaN, sp.zoo):
        raise calc.CalcError("This has no value.")
    return e


def square(g, what):
    if g.size[0] != g.size[1]:
        raise calc.CalcError("%s needs a square matrix. This one is %s." % (what, size_text(g)))
    return g.size[0]


def common(g):
    """a matrix of amounts of one kind -> (its numbers, the unit); else (itself, 1)"""
    if not any(x.free_symbols & calc.ONES.keys() for x in g.all()):
        return sp.Matrix(g.rows), S.One
    if any(free(x) for x in g.all()):
        return sp.Matrix(g.rows), S.One
    ms = [calc.amount(x) if x != 0 else None for x in g.all()]
    kinds = {m[1] for m in ms if m}
    if len(kinds) != 1:
        return sp.Matrix(g.rows), S.One
    return sp.Matrix(*g.size, [m[0] if m else S.Zero for m in ms]), units_of(kinds.pop())


def light(g):
    """letters and units of several kinds make long work of it"""
    m, u = common(g)
    if m.free_symbols and max(g.size) > LETTERS_MOST:
        raise calc.CalcError("A matrix with letters or mixed units can have at most 4 rows.")
    return m, u


short = lambda e: sp.cancel(sp.together(e)) if e.free_symbols else sp.nsimplify(e) if e.is_Rational else sp.simplify(e)


def numbers(m):
    """the matrix with numbers in place of its letters, to compare with"""
    at = {s: 1 if s in calc.ONES else sp.Rational(7 + 3 * k, 5 + k) for k, s in enumerate(sorted(m.free_symbols, key=str))}
    return mpmath.matrix([[mpmath.mpmathify(calc.value(sp.sympify(x).subs(at))) for x in m.row(i)] for i in range(m.rows)]), at


def norm(g):
    """the length of a column"""
    m, u = common(g)
    return calc.neat_number(sp.sqrt(sum(x * x for x in m))) * u


def determinant(g):
    n = square(g, "The determinant")
    m, u = light(g)
    d = short(m.det(method="berkowitz"))
    num, at = numbers(m)
    if not calc.close(complex(mpmath.det(num)), calc.value(d.subs(at)), 1e-6, float(mpmath.mnorm(num, 1)) ** n):
        raise calc.CalcError("This could not be worked out.")
    return calc.bounded(d * u ** n)


def inverse(g):
    n = square(g, "The inverse")
    m, u = light(g)
    d = short(m.det(method="berkowitz"))
    if d == 0:
        raise calc.CalcError("This matrix has no inverse: its determinant is 0.")
    if m.free_symbols:
        out = (m.adjugate() / d).applyfunc(short)
    elif all(x.is_Rational for x in m):
        out = m.inv()
    else:  # with √2 and π in it: exact while that is short, else in digits
        out = (m.adjugate() / d).applyfunc(lambda x: short(x) if calc.ops_of(x) < 40 else sp.N(x, 17))
    a, at = numbers(m)
    b, _ = numbers(out.subs(at))
    size = float(mpmath.mnorm(a, 1) * mpmath.mnorm(b, 1))
    if float(mpmath.mnorm(a * b - mpmath.eye(n), 1)) > 1e-9 * max(1, size):
        raise calc.CalcError("This could not be worked out.")
    return Grid([[calc.bounded(x / u) for x in out.row(i)] for i in range(n)])


def raised(g, k):
    n = square(g, "A power")
    if k == -1:
        return inverse(g)
    if not (number(k) and k.is_Integer) or abs(k) > 100:
        raise calc.CalcError("A matrix can only be raised to a whole number, 100 at most.")
    if k < 0:
        g, k = inverse(g), -k
    out = identity(n)
    k = int(k)
    while k:
        if k & 1:
            out = product(out, g)
        k >>= 1
        if k:
            g = product(g, g)
    return out


identity = lambda n: Grid([[S.One if i == j else S.Zero for j in range(n)] for i in range(n)])
transposed = lambda g: Grid([list(c) for c in zip(*g.rows)])


def reduced(g):
    m, _ = light(g)
    zero = lambda x: short(x) == 0
    out, pivots = m.rref(iszerofunc=zero, simplify=short)
    return Grid([[calc.bounded(short(x)) for x in out.row(i)] for i in range(out.rows)]), len(pivots)


class Eigen:
    """what eigVals and eigVecs find: [(value, how many times, its vectors)]. It stands alone on its line."""

    def __init__(self, found, unit, vectors, by_numbers):
        self.found, self.unit, self.vectors, self.by_numbers = found, unit, vectors, by_numbers


def eigen(g, vectors):
    n = square(g, "An eigenvalue")
    m, u = light(g)
    if m.free_symbols and n > 2:
        raise calc.CalcError("With letters, eigenvalues work only for a 2 × 2 matrix.")
    if m.free_symbols & calc.ONES.keys():
        raise calc.CalcError("These units don’t go together.")
    x = sp.Dummy()
    p = sp.Poly(m.charpoly(x).as_expr(x), x)
    roots = sp.roots(p)
    exact = sum(roots.values()) == n and all(calc.ops_of(r) < 25 for r in roots)
    order = lambda r: (calc.value(r[0]) or 0).real if not r[0].free_symbols else 0
    if exact:
        found = sorted(((sp.expand(sp.sqrtdenest(sp.simplify(r))), k) for r, k in roots.items()), key=lambda r: (order(r), -(calc.value(r[0]) or 0).imag if not r[0].free_symbols else 0))
        for r, _ in found:
            if not calc.same_value(p.as_expr().subs(x, r), S.Zero) and sp.simplify(p.as_expr().subs(x, r)) != 0:
                raise calc.CalcError("This could not be worked out.")
        got = [(r, k, [v.applyfunc(sp.radsimp) for v in (m - r * sp.eye(n)).nullspace(simplify=True)] if vectors else []) for r, k in found]
        return Eigen([(r, k, [neat_vector(v) for v in vs]) for r, k, vs in got], u, vectors, False)
    num, _ = numbers(m)
    values, vecs = mpmath.eig(num)
    size = float(mpmath.mnorm(num, 1)) or 1
    got = []
    for k, r in enumerate(values):
        v = vecs[:, k]
        if float(mpmath.mnorm(num * v - r * v, 1)) > 1e-8 * size:
            raise calc.CalcError("This could not be worked out.")
        r, v = complex(r), [complex(c) for c in v]
        top = max(v, key=abs)
        as_num = lambda c, least: sp.Float(c.real, 15) + (I * sp.Float(c.imag, 15) if abs(c.imag) > 1e-11 * least else 0)
        got.append((as_num(r, size), 1, [sp.Matrix([as_num(c / top, 1) for c in v])] if vectors else []))
    return Eigen(sorted(got, key=lambda r: calc.value(r[0]).real), u, vectors, True)


def neat_vector(v):
    """(−1/2, 1) is (1, −2): whole numbers where they can be had, the first one above zero"""
    if all(x.is_Rational for x in v):
        v = v * sp.ilcm(*[x.q for x in v])
        v = v / sp.igcd(*[x.p for x in v])
        if next(x for x in v if x) < 0:
            v = -v
    return v


# ---------------------------------------------------------------- reading

class GridReader(calc.Reader):
    def any(self, toks, env=None, empty="These brackets are empty."):
        if not toks:
            raise calc.CalcError(empty)
        r = GridReader(toks, env or self.env, self.f)
        v = r.expr()
        r.end()
        return v

    def with_value(self, v):
        env = self.env.bound()
        env.values = {**env.values, calc.PURE: v}
        return env

    def inner(self, toks, env=None):
        """where only a number can stand: in a root, a limit, an index"""
        v = self.any(toks, env)
        if isinstance(v, Grid):
            raise calc.CalcError("A number is needed here, not a matrix.")
        if isinstance(v, Phasor):
            raise calc.CalcError("A number is needed here, not a phasor.")
        return v

    def expr(self):
        sign = 1
        while self.at("op", "+") or self.at("op", "-"):
            sign = -sign if self.take()[1] == "-" else sign
        self.loose = None
        total = product(sp.Integer(sign), self.term()) if sign < 0 else self.term()
        while self.at("op", "+") or self.at("op", "-"):
            sign = 1 if self.take()[1] == "+" else -1
            loose = self.loose
            v = self.term()
            if loose and number(v) and loose in {str(s) for s in v.free_symbols}:
                raise calc.CalcError("Put brackets around everything after the d/dx, lim or ∑.")
            self.did()
            total = plus(total, v, sign)
        if self.at("cmd", "pm") or self.at("cmd", "mp"):
            raise calc.CalcError("± doesn’t work with matrices and phasors yet.")
        return calc.bounded(total) if number(total) else total

    def starts(self):
        return super().starts() or self.at("cmd") and self.peek()[1] in OF_ONE

    def term(self):
        v = self.signed()
        while True:
            if self.at("cmd", "cdot") or self.at("cmd", "times"):
                sign = self.take()[1]
                b = self.signed()
                v = crossed(v, b) if sign == "times" and isinstance(v, Grid) and isinstance(b, Grid) else product(v, b, sign)
                self.did()
            elif self.eat("op", "/"):
                v = self.over(v, self.signed())
                self.did()
            elif self.eat("cmd", "angle"):
                v = self.turned(v)
            elif self.starts():
                if self.at("num") and self.t[self.k - 1][0] == "num":
                    raise calc.CalcError("Put a sign between these two numbers.")
                v = product(v, self.power())
                self.did()
            else:
                return v

    def signed(self):
        if self.eat("op", "-"):
            return product(S.NegativeOne, self.signed())
        if self.eat("op", "+"):
            return self.signed()
        return self.power()

    def turned(self, v):
        """10 A∠30°"""
        start = self.k
        by = self.signed()
        while self.at("cmd", "pi"):
            by = by * self.power()
        if not number(by):
            raise calc.CalcError("The angle of a phasor has to be a number.")
        said = self.t[start:self.k]
        bare = self.env.bare.get(by_name(said))
        if all(t[0] == "num" or t == ("op", "-") for t in said) or bare:
            by = by * sp.pi / 180
            text = bare or "".join(t[1] for t in said)
            if by != 0:
                self.f.setdefault("degrees", []).append("%s = %s°" % (calc._greek.get(by_name(said), un.back(calc.plain(by_name(said)))) if bare else text.replace("-", "−"), text.replace("-", "−")))
        a = phasor(by)
        if any(a.powers):
            raise calc.CalcError("The angle of a phasor has to be a number.")
        self.did(2)
        self.f["phasor"] = True
        v = phasor(v)
        return Phasor(v.z * exact_turn(by), v.powers)

    def over(self, a, b):
        if number(a) and number(b):
            return super().over(a, b)
        if isinstance(b, Grid):
            raise calc.CalcError("You can’t divide by a matrix. Multiply by A⁻¹ instead.")
        if number(b):
            return product(a, super().over(S.One, b))
        if b.z == 0:
            raise calc.CalcError("You can’t divide by zero.")
        return product(a, Phasor(1 / b.z, [-p for p in b.powers]))

    def raised(self, a, n):
        if number(a):
            return super().raised(a, n)
        if isinstance(a, Grid):
            return raised(a, n)
        if not n.is_Integer or abs(n) > 100:
            raise calc.CalcError("A phasor can only be raised to a whole number, 100 at most.")
        if a.z == 0 and n <= 0:
            raise calc.CalcError("You can’t divide by zero.")
        return Phasor(a.z ** int(n), [p * int(n) for p in a.powers])

    def power(self):
        v = self.atom()
        while True:
            if self.eat("op", "^"):
                g = self.group()
                if g == [("cmd", "top")]:
                    if not isinstance(v, Grid):
                        raise calc.CalcError("Only a matrix can be transposed.")
                    v = transposed(v)
                    self.did()
                    continue
                if number(v) and g in ([("cmd", "circ")], [("op", "°")]):
                    v = v * sp.pi / 180
                    continue
                n = self.inner(g)
                if self.at("op", "^"):
                    raise calc.CalcError("Put brackets around the first power.")
                v = self.raised(v, n)
                self.did()
            elif number(v) and self.eat("op", "°"):
                v = v * sp.pi / 180
            elif number(v) and self.eat("op", "%"):
                v = v / 100
                self.did()
            elif self.at("op", "_"):
                raise calc.CalcError("Only a letter can have an index, as in “v_0”.")
            elif number(v) and self.at("op", "!"):
                r = calc.Reader([("open", "{"), ("let", calc.PURE), ("close", "}"), self.take()], self.with_value(v), self.f)
                v = r.expr()
            else:
                return v

    def frac(self):
        k = self.k
        a, b = self.group(), self.group()
        if a[:1] == [("let", "d")] and b[:1] == [("let", "d")]:
            self.k = k
            return super().frac()
        self.did()
        return self.over(self.any(a, empty="The top of the fraction is empty."), self.any(b, empty="The bottom of the fraction is empty."))

    def letter(self, name):
        k, t = self.k, self.t
        if self.env.grids:
            whole = name + calc.index_text(self.group()) if self.eat("op", "_") else name
            if whole in self.env.grids:
                self.f.setdefault("used", []).append(whole)
                self.noted(whole)
                self.did()
                return self.env.grids[whole]
            self.k, self.t = k, t
        return super().letter(name)

    def bars(self):
        depth, start = 0, self.k
        while self.k < len(self.t):
            t = self.take()
            depth += (t in calc.OPENERS or calc.side(t[1]) > 0) - (t in calc.CLOSERS)
            if calc.side(t[1]) < 0 and depth:
                depth -= 1
            elif depth == 0 and t == ("op", "|") and self.k - 1 > start and (calc.side(t[1]) < 0 or self.t[self.k - 2][0] in ("num", "let", "close") or self.t[self.k - 2] in calc.CLOSERS or self.t[self.k - 2] in (("op", "|"), ("cmd", "pi"))):
                v = self.any(self.t[start:self.k - 1])
                self.did(2)
                if isinstance(v, Grid):
                    return determinant(v) if 1 not in v.size else norm(v)
                if isinstance(v, Phasor):
                    self.f["decimal"] = True
                    return tidy(abs(v.z)) * units_of(v.powers)
                return calc.length(v) if calc.is_vector(v) else sp.Abs(v)
        raise calc.CalcError("A “|” is missing.")

    def atom(self):
        k, v = self.peek()
        if k == "open":
            return self.any(self.group())
        if k == "op" and v in ("(", "["):
            self.take()
            toks = self.upto(")" if v == "(" else "]")
            marks = calc.cut(toks, lambda t: t in (("op", ","), ("op", ";")))[1]
            if v == "[" and marks:
                return self.matrix(toks)
            if marks:
                self.k -= len(toks) + 2
                return super().atom()  # (3; 4), a vector
            return self.any(toks)
        if (k, v) == ("cmd", "angle"):
            raise calc.CalcError("Write the size before the angle, as in 10∠30°.")
        if k == "cmd" and v in OF_ONE:
            self.take()
            return self.one(v)
        return super().atom()

    def matrix(self, toks):
        rows = [[p for p in calc.cut(r, lambda t: t == ("op", ","))[0]] for r in calc.cut(toks, lambda t: t == ("op", ";"))[0]]
        if len(rows) == 1 and len(rows[0]) == 2 and not rows[0][1]:  # one single place
            rows = [rows[0][:1]]
        if any(not p for r in rows for p in r):
            raise calc.CalcError("Fill in the empty place.")
        if len({len(r) for r in rows}) > 1:
            raise calc.CalcError("Every row needs the same number of places. Here there are %s." % ", ".join(str(len(r)) for r in rows))
        if len(rows) > MOST or len(rows[0]) > MOST + 1:
            raise calc.CalcError("A matrix has at most 6 rows and 7 columns here.")
        steps = self.f.get("steps", 0)
        out = Grid([[plain_entry(self.inner(p)) for p in r] for r in rows])
        self.f["inside"] = self.f.get("inside", 0) + self.f.get("steps", 0) - steps
        self.f["steps"] = steps
        return out

    def one(self, name):
        if self.at("op", "^"):
            raise calc.CalcError("Put brackets around what is raised to a power.")
        if self.eat("op", "("):
            v = self.any(self.upto(")"))
        elif name == "det" and (self.at("op", "[") or self.at("let")):
            v = self.power()
        else:
            raise calc.CalcError("Write it as %s(A)." % name)
        self.did(2)
        if name == "identity":
            if not number(v) or not v.is_Integer or not 1 <= v <= MOST:
                raise calc.CalcError("identity(3) is the identity matrix with 3 rows, 6 at most.")
            return identity(int(v))
        if name in ("conj", "arg"):
            v = phasor(v)
            if name == "conj":
                return Phasor(v.z.conjugate(), v.powers)
            if v.z == 0:
                raise calc.CalcError("This has no value.")
            self.f["decimal"] = self.f["angle"] = True
            return tidy(math.degrees(cmath.phase(v.z))) * sp.pi / 180
        if not isinstance(v, Grid):
            raise calc.CalcError("%s needs a matrix." % name)
        if name == "det":
            return determinant(v)
        if name == "rank":
            return sp.Integer(reduced(v)[1])
        if name == "trace":
            square(v, "The trace")
            return sum((v.rows[i][i] for i in range(v.size[0])), S.Zero)
        if name == "rref":
            return reduced(v)[0]
        self.f["eigen"] = True
        found = eigen(v, name == "eigVecs")
        if self.peek()[0] is not None:
            raise calc.CalcError("Write %s(…) on its own line." % name)
        self.found = found
        return S.Zero


def by_name(toks):
    try:
        name, rest = calc.letter_of(toks)
        return "" if rest else name
    except calc.CalcError:
        return ""


def exact_turn(by):
    """no rounding where the angle has none: ∠90° is i"""
    c, s = sp.cos(by), sp.sin(by)
    return complex(0 if c == 0 else calc.value(c).real, 0 if s == 0 else calc.value(s).real)


def tidy(x):
    """a float as the fraction it was before rounding, when it is one with few digits"""
    s = "%.12g" % x
    return sp.Rational(s) if len(re.sub(r"\D", "", s.partition("e")[0])) <= 9 else sp.Float(x, 15)


# ---------------------------------------------------------------- telling

def told_grid(g, facts, typed, op, lang, asked=None):
    g = g.each(lambda x: short(x) if x.free_symbols else x if x.is_Rational or x.has(sp.Float) else calc.neat_number(x))
    w = calc.Writer(facts, lang)
    if any(free(x) for x in g.all()):
        if any(x.free_symbols & calc.ONES.keys() for x in g.all()):
            name = calc.by_choice(set().union(*(free(x) for x in g.all())))[0]
            raise calc.CalcError("%s has no value yet. Write it on a line above: %s := …" % ((un.back(calc.plain(name)),) * 2))
        return {"rhs": "= " + matrix_tex([[w(calc.neat(x)) for x in r] for r in g.rows]), "ops": [], "op": ""}
    ms = [[calc.amount(x) if x != 0 else None for x in r] for r in g.rows]
    kinds = {m[1] for r in ms for m in r if m}
    one = len(kinds) == 1
    unit = un.best(kinds.copy().pop(), typed) if one else un.Unit([])
    asked = asked or (un.written(op[5:]) if op.startswith("unit:") else None)
    if one and asked and asked.powers == unit.powers:
        unit = asked
    of = lambda m: unit if one else un.best(m[1], typed)
    values = [calc.in_unit(m, of(m)) for r in ms for m in r if m]
    plain_ones = not typed and not facts.get("decimal") and all(len(w(v)) < 40 for v in values)
    exact = not any(v.has(sp.Float) for v in values) and (op == "exact" or op != "decimal" and (plain_ones or all(calc.simple(v) for v in values)))
    near, rows = False, []
    for r in ms:
        rows.append([])
        for m in r:
            if m is None:
                rows[-1].append("0")
                continue
            u = of(m)
            parts, _ = calc.written_in(m, calc.bare_unit(u) if one else u, facts, "", lang)
            rel, t = parts[0] if exact else parts[-1]
            near = near or rel == "~"
            rows[-1].append(t.strip())
    tail = r"\ " + unit.tex() if unit.parts else ""
    others = [n for n in un.others(unit.powers, unit, False)][:3] if one else []
    ops = [*(["exact", "decimal"] if any(not v.is_Integer for v in values) else []), *("unit:" + n for n in others)]
    return {"rhs": (r"\approx " if near else "= ") + matrix_tex(rows) + tail, "ops": ops if len(ops) > 1 else [], "op": op if op in ops else ""}


matrix_tex = lambda rows: r"\begin{pmatrix}%s\end{pmatrix}" % r" \\ ".join(" & ".join(r) for r in rows)


def digits(x, w):
    """-> (is it exact, its text)"""
    v = tidy(x)
    ended = calc.terminating(v) if v.is_Rational else ""
    if ended and len(re.sub(r"\D", "", ended)) <= 7:
        return True, w.p.dec(ended)
    return False, w.near(sp.Float(x, 15))


def told_phasor(p, facts, typed, op, lang, asked=None):
    w = calc.Writer(facts, lang)
    unit = un.best(p.powers, typed)
    asked = asked or (un.written(op[5:]) if op.startswith("unit:") else None)
    if asked and asked.powers == p.powers:
        unit = asked
    sure, size = digits(abs(p.z) / float(unit.factor), w)
    turn = math.degrees(cmath.phase(p.z)) if p.z else 0.0
    turn = 0.0 if abs(turn) < 1e-9 else turn
    whole, by = digits(turn, w)
    if not whole:
        by = w.p.dec("%.2f" % turn)
    others = [n for n in un.others(p.powers, unit, False)][:4]
    ops = ["unit:" + n for n in others]
    return {"rhs": (("= " if sure and whole else r"\approx ") + size + (r"\ " + unit.tex() if unit.parts else "") + r"\angle %s^{\circ}" % (by if by[:1] != "-" else "{%s}" % by)),
            "ops": ops if len(ops) > 1 else [], "op": op if op in ops else ""}


def told_eigen(found, facts, typed, op, lang):
    w = calc.Writer(facts, lang)
    unit = un.best(calc.amount(found.unit)[1], typed)
    tail = r"\ " + unit.tex() if unit.parts else ""
    k_ = found.unit / calc.amount(found.unit)[0] if tail else S.One

    def say(v, inside=False):
        v = v if inside or not tail else v / unit.factor * calc.amount(k_)[0]
        exact = not v.is_Float and not v.has(sp.Float) and op != "decimal" and (not facts.get("decimal") or not v.is_number or calc.terminating(v) if v.is_Rational else not facts.get("decimal"))
        return (True, w(v)) if exact else (v.is_Rational and bool(calc.terminating(v)), w.near(v))

    out = []
    for n, (r, k, vectors) in enumerate(found.found):
        sure, t = say(r)
        if tail and re.search(r"(?<=.)[+-](?![^{]*\})", t):
            t = r"\left(%s\right)" % t
        text = r"\lambda%s %s %s%s" % ("_{%d}" % (n + 1) if len(found.found) > 1 else "", "=" if sure else r"\approx", t, tail)
        if k > 1 and not found.vectors:
            text += r"\ \left(%d\times\right)" % k
        if found.vectors:
            text += r":\ " + r",\ ".join(matrix_tex([[say(x, True)[1]] for x in v]) for v in vectors)
        out.append(text)
    more = {"say": "Worked out with numbers: no exact value was found."} if found.by_numbers else {}
    return {"rhs": r"\quad " + (r",\quad " if found.vectors else r",\ \ ").join(out), "ops": ["exact", "decimal"] if any(not r.is_Integer for r, *_ in found.found) and not found.by_numbers else [], "op": op if op == "decimal" else "", **more}


def in_other(v, toks, text, facts, typed, env, lang):
    """R → kΩ, U/Z → mA"""
    if isinstance(v, Eigen):
        raise calc.CalcError("Eigenvalues are several numbers. Write them on their own line.")
    factor, powers, _ = calc.amount(calc.quantity(toks, env)[0])
    unit = un.Unit([])
    unit.factor, unit.powers, unit.parts = factor, powers, [("", 1)]
    unit.tex = lambda: text
    have = {calc.amount(v)[1]} if number(v) else {v.powers} if isinstance(v, Phasor) else {calc.amount(x)[1] for x in v.all() if x != 0}
    if have != {powers}:
        raise calc.CalcError("These units don’t go together.")
    if number(v):
        rel, t = calc.written_in(calc.amount(v), unit, facts, "", lang)[0][-1]
        return {"rhs": (r"\approx " if rel == "~" else "= ") + t, "ops": [], "op": ""}
    out = (told_phasor if isinstance(v, Phasor) else told_grid)(v, facts, typed, "", lang, unit)
    return {**out, "ops": [], "op": ""}


def plain_grid(toks):
    """[24V; 0V], [2, 1] Ω: numbers and units, with nothing worked out"""
    return all(t[0] in ("num", "open", "close") or t in (("op", "["), ("op", "]"), ("op", ","), ("op", ";"), ("op", "-")) or t[0] == "let" and t[1] in un.VALUE for t in toks)


def told(v, facts, typed, op, env, lang, physics):
    if isinstance(v, Grid):
        return told_grid(v, facts, typed, op, lang)
    if isinstance(v, Phasor):
        return told_phasor(v, facts, typed, op, lang)
    if facts.get("angle") and facts.get("steps", 0) <= 4:
        return calc.angle(v, facts, lang)
    if physics:
        if free(v):
            raise calc.CalcError("%s has no value yet. Write it on a line above: %s := …" % ((un.back(calc.plain(calc.by_choice(free(v))[0])),) * 2))
        return calc.told_amount(v, facts, typed, op, lang, (), env)
    here = env.bound()
    here.values = {**here.values, calc.PURE: v}
    here.decimals = {calc.PURE} if facts.get("decimal") else set()
    r = calc.expression(calc.PURE, calc.tokens(calc.PURE), op if op in ("exact", "decimal") else "", here, lang)
    if not r["rhs"]:
        r["rhs"] = "= " + calc.Writer(facts, lang)(v)
    return {"rhs": r["rhs"], "ops": r["ops"] if r["kind"] == "number" else [], "op": r["op"] if r["kind"] == "number" else ""}


def read(toks, env):
    facts = {}
    r = GridReader(toks, env, facts)
    r.found = None
    v = r.expr()
    r.end()
    if r.found:
        return r.found, facts
    if number(v) and v.has(S.NaN, sp.zoo):
        raise calc.CalcError("This has no value.")
    return v, facts


def row(tex, toks, op, env, lang, typed=(), physics=False):
    """A line with a matrix or a phasor, like calc.row()"""
    said = drawn(re.sub(r"(\s|\\ |\\,|=|,|;)+$", "", tex.strip()))
    lines = calc.statements(toks)
    if len(lines) != 1:
        raise calc.CalcError("Write only one equation on a line.")
    _, tight = written(tex, lambda rows, kind: "")
    parts, rels = calc.cut(lines[0], lambda t: t in calc.RELS)
    names = lambda facts: [*typed, *(t for n in facts.get("used", ()) for t in env.typed.get(n, ()))]

    same = lambda t: calc.plainly(t.replace(r"\\", ";").replace(r"\ ", ""))

    def notes(facts, out):
        more = [", ".join(dict.fromkeys(facts["degrees"]))] if facts.get("degrees") else []
        if tight and lang == "fi":
            more.append("A comma separates two places of a matrix. Write decimals with a point: 1.5.")
        both = [x for x in [out.get("say"), *more] if x]
        return {**out, **({"say": " ".join(x if x.endswith(".") or len(both) == 1 else x + "." for x in both)} if both else {})}

    to = calc.cut(lines[0], lambda t: t == ("cmd", "to"))[0]
    if physics and len(to) == 2 and all(to) and not rels:
        v, facts = read(to[0], env)
        text = re.sub(r"^(?:\s|\\ )+", "", re.split(r"\\to(?![a-z])|\\rightarrow|→", said)[-1])
        return {"kind": "number", "lhs": said, **notes(facts, in_other(v, to[1], text, facts, names(facts), env, lang))}
    if not rels:
        v, facts = read(lines[0], env)
        if isinstance(v, Eigen):
            return {"kind": "equation", "lhs": said, **notes(facts, told_eigen(v, facts, names(facts), op, lang))}
        out = told(v, facts, names(facts), op, env, lang, physics)
        if isinstance(v, Grid) and plain_grid(lines[0]) and not op or same(out["rhs"].lstrip("= ")) == same(said):
            out["rhs"] = ""  # a matrix is no news of itself
        return {"kind": "number", "lhs": said, **notes(facts, out)}
    if len(parts) != 2 or not all(parts):
        raise calc.CalcError("Write only one equation on a line.")
    d = calc.definition(lines[0], env)
    if d:
        name, var, right = d
        if var is not None:
            raise calc.CalcError("A function can’t give a matrix or a phasor yet.")
        v, facts = read(right, env)
        if isinstance(v, Eigen):
            raise calc.CalcError("Eigenvalues are several numbers. Write them on their own line.")
        if not (number(v) and free(v)):
            out = told(v, facts, names(facts), op, env, lang, physics)
            env.values = {k: x for k, x in env.values.items() if k != name}
            env.funcs = {k: x for k, x in env.funcs.items() if k != name}
            env.grids = {k: x for k, x in env.grids.items() if k != name}
            env.bare.pop(name, None)
            if number(v):
                env.values[name] = v
            else:
                env.grids[name] = v
            env.typed[name] = names(facts)
            env.decimals = env.decimals - {name} | ({name} if facts.get("decimal") else set())
            # A = [1, 2; 3, 4] says it already
            if same(out["rhs"].lstrip("= ")) == same(said.partition("=")[2]) or isinstance(v, Grid) and (plain_grid(right) or not facts.get("steps") and not facts.get("inside")) or isinstance(v, Phasor) and facts.get("steps", 0) <= 3:
                out = {**out, "rhs": "", "ops": []}
            return {"kind": "definition", "lhs": said, "name": un.back(calc.plain(name)), **notes(facts, out)}
    if calc.RELS[rels[0]] not in ("=", ":="):
        raise calc.CalcError("Matrices and phasors can only be compared with =.")
    (a, facts), (b, more) = read(parts[0], env), read(parts[1], env)
    facts = {**more, **facts, "used": [*facts.get("used", ()), *more.get("used", ())]}
    if facts.get("eigen") or more.get("eigen"):
        raise calc.CalcError("Eigenvalues are several numbers. Write them on their own line.")
    w = calc.Writer(facts, lang)
    if isinstance(a, Phasor) or isinstance(b, Phasor):
        a, b = phasor(a), phasor(b)
        if a.powers != b.powers:
            raise calc.CalcError("These units don’t go together.")
        return truth(said, calc.close(a.z, b.z, 1e-9, 0), w)
    if number(a) != number(b):
        raise calc.CalcError("One side is a matrix and the other a number.")
    if not number(a) and a.size != b.size:
        raise calc.CalcError("These matrices have different sizes: %s and %s." % (size_text(a), size_text(b)))
    zero = [a - b] if number(a) else [x - y for x, y in zip(a.all(), b.all())]
    zero = [sp.expand(z) for z in zero]
    letters = calc.by_choice(set().union(*(free(z) for z in zero)))
    if not letters:
        for x, y in [(a, b)] if number(a) else zip(a.all(), b.all()):
            if physics and x != 0 and y != 0 and calc.amount(x)[1] != calc.amount(y)[1]:
                raise calc.CalcError("These units don’t go together.")
        return truth(said, all(z == 0 or calc.same_value(z, S.Zero) for z in zero), w)
    out = {"kind": "equation", "lhs": said, "ops": [], "op": ""}
    zero = [z for z in zero if z != 0]
    if any(z.is_number for z in zero):
        return {**out, "rhs": r"\Leftrightarrow\ " + calc.nothing(None, w)}
    if physics:
        return {**out, "rhs": r"\Leftrightarrow\ " + calc.with_units(zero, letters, [], facts, names(facts), lang)}
    rels = [sp.Eq(z, 0, evaluate=False) for z in zero]
    got = calc.solve_one(rels[0], letters[0], w, facts) if len(rels) == len(letters) == 1 else calc.system(rels, w, facts)
    return {**out, **calc.drop_none(got)}


def live(tex, toks, ask, env, lang, typed, physics):
    """A formula of the answer with a matrix or a phasor, as calc.live() has it. Letters there can be anything, also a
    matrix that was never written down: with one of them nothing is offered."""
    out = {"uses": [], "ways": []}
    if ask == ">" or calc.cut(toks, lambda t: t in calc.RELS)[1] or any(t[0] == "let" or t[0] == "cmd" and t[1] in calc.GREEK for t in toks if t[1] not in un.VALUE):
        return out
    r = row(tex, toks, "decimal" if ask == "~" else "", env, lang, typed, physics)
    rel, _, body = r["rhs"].partition(" ")
    if r["kind"] != "number" or not body or len(body) > 400:
        return out
    return {**out, "ways": [{"rel": "=" if rel == "=" else "~", "tex": body.strip(), "op": ""}], "sum": True}


def truth(said, true, w):
    return {"kind": "truth", "lhs": said, "rhs": r"\quad " + (w.words("(true)", "(tosi)") if true else w.words("(false)", "(epätosi)")), "true": bool(true), "ops": [], "op": ""}
