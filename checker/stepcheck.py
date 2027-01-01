"""
Step checker for worked solutions written in the YTL (Abitti) math editor.

Reads one JSON request per line on stdin and writes one JSON response per line on stdout.
Request:  {"id": "...", "items": [{"kind": "math"|"text", "value": "<latex or text>"}, ...]}
Response: {"id": "...", "results": [ {index, latex, status, message, parsed} ... ]}

status: ok | warn | error | info | unknown

A request with "calc" instead of "items" is the calculator's (calc.py).
"""
import gc
import json
import math
import os
import re
import resource
import signal
import sys
import time
import random
import warnings

warnings.filterwarnings("ignore")

import sympy as sp
from sympy import S, E, pi, Symbol
from sympy.core.function import AppliedUndef
from sympy.parsing.latex import parse_latex

import numeric  # from here on SymPy's lambdify is the guarded one, for every file of the checker
import stepunits as su

# A formula like (x+1)^{100000} can take a gigabyte before its time is up, and the container this runs in has one for
# everything. Past this the step fails like any other it cannot read. (macOS does not take the limit: then none.)
MAX_MEMORY = 640 * 1024 * 1024
try:
    resource.setrlimit(resource.RLIMIT_AS, (MAX_MEMORY, MAX_MEMORY))
except (ValueError, OSError):
    pass

ITEM_TIMEOUT = 6  # seconds per math item
REQUEST_BUDGET = 30  # seconds for a whole request: the steps after that are reported as not checked

FUNC_NAMES = {"f", "g", "h", "F", "G", "H", "p", "q", "r", "s", "v", "u", "D", "P", "N", "T", "V", "A"}


class Timeout(BaseException):
    """A step took too long. Not an Exception, so no "except Exception" (here or inside SymPy) swallows it."""


def _alarm(signum, frame):
    raise Timeout()


signal.signal(signal.SIGALRM, _alarm)


def _start_timer(seconds):
    # repeats every second after the first shot: if something does swallow a Timeout, the next one still ends the step
    signal.setitimer(signal.ITIMER_REAL, seconds, 1.0)


def _stop_timer():
    signal.setitimer(signal.ITIMER_REAL, 0)


# ---------------------------------------------------------------- normalisation

CONNECTIVE_TEXT = {
    "tai": "OR", "or": "OR", "eller": "OR",
    "ja": "AND", "and": "AND", "och": "AND",
    # Finnish/English reasoning words inside a formula split it into steps, like ⇔ and ⇒
    "eli": "IFF", "elikkä": "IFF", "i.e.": "IFF",
    "joten": "IMP", "siis": "IMP", "niin": "IMP", "so": "IMP", "hence": "IMP", "thus": "IMP", "så": "IMP",
}


BRACE = re.compile(r"\\(under|over)brace(?![A-Za-z])\s*")


def _group(s, i):
    """The end of the {…} (or the one sign) that starts at i, and what it holds."""
    if i >= len(s):
        return i, ""
    if s[i] != "{":
        m = re.match(r"\\(?:[A-Za-z]+|.)|.", s[i:], re.S)
        return i + m.end(), m.group(0)
    depth, k = 0, i
    while k < len(s):
        if s[k] == "\\":
            k += 2
            continue
        depth += {"{": 1, "}": -1}.get(s[k], 0)
        k += 1
        if not depth:
            return k, s[i + 1:k - 1]
    return len(s), s[i + 1:]


def without_braces(s):
    r"""\underbrace{a+b}_{\text{the sum}} says a+b: a brace and its label are words about the formula."""
    out, m = "", BRACE.search(s)
    while m:
        end, body = _group(s, m.end())
        label = re.compile(r"\s*[_^]\s*").match(s, end)
        if label:
            end, _ = _group(s, label.end())
        out, s = out + s[:m.start()], " %s %s" % (body, s[end:])  # the body may hold a brace of its own
        m = BRACE.search(s)
    return out + s


def with_braces(s):
    r"""\frac x2 and \frac\pi2 as \frac{x}{2} and \frac{\pi}{2}"""
    out, m = "", re.search(r"\\[dt]?frac(?![A-Za-z])\s*", s)
    while m:
        end, top = _group(s, m.end())
        end += len(s[end:]) - len(s[end:].lstrip())
        end, under = _group(s, end)
        out, s = out + s[:m.start()] + "\\frac{", "%s}{%s}%s" % (top, under, s[end:])
        m = re.search(r"\\[dt]?frac(?![A-Za-z])\s*", s)
    return out + s


def normalise(latex: str) -> str:
    s = with_braces(without_braces(latex.replace("\u00a0", " ").strip()))
    s = re.sub(r"\\(?:left|right|middle|big|Big|bigg|Bigg)(?![a-zA-Z])", "", s)
    # "|| +4", "|| \pm\sqrt{()}": a note on what is done to both sides next, not part of the formula
    s = re.split(r"\|\s*\||\\\||\\Vert|\\lVert|\\parallel", s, maxsplit=1)[0]
    s = re.sub(r"(?<![.\\])[.,;]\s*$", "", s)  # a formula at the end of a sentence; 0,82... goes on
    s = re.sub(r"\\mathrm\{([^{}]*)\}", r"\1", s)
    s = re.sub(r"\\operatorname\{([^{}]*)\}", r"\\\1", s)
    s = re.sub(r"([_^])\s*([A-Za-z0-9])", r"\1{\2}", s)  # \log_212 is the logarithm of 12, \sin^245° is sin² 45°
    s = re.sub(r"\\sqrt\s*(\[[^\[\]]*\])?\s*(\d|[A-Za-z])", r"\\sqrt\1{\2}", s)  # \sqrt2: the reader wants the braces
    s = s.replace("…", "...").replace("\\ldots", "...").replace("\\dots", "...")
    s = re.sub(r"(\d(?:\{,\}|[.,])\d+)\s*\.\.\.", r"\1@DOTS@", s)  # 0,8264...: its digits go on
    s = s.replace("≈", "\\approx ")
    # "n ∈ Z" says what n is, it is no condition
    s = re.sub(r"(?:[,;]|\{,\})?\s*(?:\\(?:quad|qquad|,|;| )\s*)*\b[kmn]\s*(?:\\in(?![A-Za-z])|∈)\s*(?:\\mathbb\s*\{?\s*Z\s*\}?|\\Z(?![A-Za-z])|ℤ|Z\b)", " ", s)
    # connectives written as text
    def text_repl(m):
        word = m.group(1).strip().lower()
        if word in CONNECTIVE_TEXT:
            return " @%s@ %s" % (CONNECTIVE_TEXT[word], m.group(2) or "")
        # units and other words are dropped, with the power of a unit ("m/s" and its ²); only their mark stays
        unit = su.mark(m.group(1), m.group(2) or "")
        return unit if len(unit) > 5 and len(word) < (19 if su.un.unit_text(m.group(1).strip() or "1") else 9) else " "
    s = re.sub(r"\\text\{([^{}]*)\}(\s*\^\s*(?:\{[^{}]*\}|\d))?", text_repl, s)
    s = su.joined(s)  # m over s², and km / h in two words
    for tok, rep in [("\\Leftrightarrow", "@IFF@"), ("\\iff", "@IFF@"), ("⇔", "@IFF@"),
                     ("\\Rightarrow", "@IMP@"), ("\\implies", "@IMP@"), ("⇒", "@IMP@"),
                     ("\\Leftarrow", "@RIMP@"), ("\\vee", "@OR@"), ("\\lor", "@OR@"),
                     ("\\wedge", "@AND@"), ("\\land", "@AND@")]:
        s = s.replace(tok, " %s " % rep)
    s = re.sub(r"(\(\s*-?\d+)(?:\{,\}|,)(\d+\s*\))", r"\1.\2@PAIR@", s)  # (5,10): a point, or 5.10 in brackets
    # decimal comma: 0{,}5 or 0,5
    s = re.sub(r"(\d)\{,\}(\d)", r"\1.\2", s)
    s = re.sub(r"(\d),(\d)", r"\1.\2", s)
    # degrees
    s = re.sub(r"(\d+(?:\.\d+)?)\s*(@DOTS@)?\s*(?:°|\^\{?\\circ\}?)", r"(\\frac{\1\\pi}{180})\2", s)
    s = re.sub(r"(?<![A-Za-z\\])([A-Za-z])\s*(?:°|\^\{?\\circ\}?)", r"\1\\frac{\\pi}{180}", s)  # k°
    s = re.sub(r"\^\{?\\circ\}?", "°", s)  # behind a bracket: not read, and said so
    # sin x(2 sin x − 1) is sin x times the bracket, not the sine of x(2 sin x − 1)
    s = re.sub(r"(\\(?:sin|cos|tan|cot)\s*(?:\^\s*(?:\d|\{\d+\}))?)\s*([xyzt]|\\(?:alpha|beta|gamma|delta|theta|phi|varphi|omega)(?![A-Za-z]))\s*\(", r"\1(\2)\\cdot (", s)
    s = s.replace("\\%", "%").replace("‰", "\\cdot\\frac{1}{1000}").replace("%", "\\cdot\\frac{1}{100}")
    s = s.replace("\\lg", "\\log_{10}")
    s = s.replace("\\neq", " @NE@ ").replace("\\ne ", " @NE@ ").replace("\\ne", " @NE@ ").replace("≠", " @NE@ ")
    s = s.replace("\\leq", "\\le").replace("\\geq", "\\ge").replace("≤", "\\le").replace("≥", "\\ge")
    s = s.replace("\\times", "\\cdot").replace("·", "\\cdot")
    s = s.replace("\\,", " ").replace("\\ ", " ").replace("\\;", " ").replace("\\!", "")
    s = re.sub(r"\\mathrm\s*d\s*([a-z])", r" d\1", s)
    return s.strip()


def split_top(s: str, seps):
    """Split string on separators that appear at brace/paren depth 0. Returns (parts, found_seps)."""
    parts, found, depth, buf, i = [], [], 0, "", 0
    seps_sorted = sorted(seps, key=len, reverse=True)
    while i < len(s):
        c = s[i]
        if c in "{([":
            depth += 1
        elif c in "})]":
            depth -= 1
        if depth == 0:
            hit = None
            for sep in seps_sorted:
                if s.startswith(sep, i):
                    # do not treat \le inside \left etc. (already stripped) ; avoid matching \leq prefix issues
                    hit = sep
                    break
            if hit:
                parts.append(buf)
                found.append(hit)
                buf = ""
                i += len(hit)
                continue
        buf += c
        i += 1
    parts.append(buf)
    return parts, found


# ---------------------------------------------------------------- parsing

def _resolve_ambig(r):
    try:
        from lark import Tree
        while isinstance(r, Tree):
            r = r.children[0]
    except ImportError:
        pass
    return r


def parse_expr(tex: str):
    tex = tex.strip()
    if not tex:
        raise ValueError("empty expression")
    err = None
    for backend in ("antlr", "lark"):
        try:
            # strict: without it the reader stops at the first sign it does not know and leaves out the rest
            r = parse_latex(tex, strict=True, backend=backend) if backend == "antlr" else parse_latex(tex, backend=backend)
            r = _resolve_ambig(r)
            if isinstance(r, sp.Basic):
                return r
        except Exception as e:  # noqa
            err = e
    raise ValueError("could not parse '%s'" % tex) from err


class Context:
    def __init__(self):
        self.funcs = {}  # name -> (var, expr)
        self.reset = False
        self.units = False  # a unit stood in this formula or in one before
        self.words = False  # words stand between this formula and the one before

    def read(self, tex):
        return self.fix(parse_expr(re.sub("@DOTS@|@PAIR@", " ", tex)))

    def fix(self, expr):
        """Post-process a parsed expression: e -> E, implicit products, user-defined functions."""
        for sym, const in ((Symbol("e"), E), (Symbol("pi"), pi), (Symbol("π"), pi)):
            if sym in expr.free_symbols:
                expr = expr.subs(sym, const)
        if expr.atoms(sp.Float):
            expr = expr.xreplace({f: sp.nsimplify(f, rational=True) for f in expr.atoms(sp.Float)})

        def repl_undef(node):
            if isinstance(node, AppliedUndef):
                name = type(node).__name__
                args = [repl_undef(a) for a in node.args]
                base = name.rstrip("'")
                order = len(name) - len(base)
                if order and name in self.funcs and args:  # f'(x) = … without f(x)
                    return self.funcs[name][1].subs(self.funcs[name][0], args[0])
                if base in self.funcs:
                    var, body = self.funcs[base]
                    if order:
                        body = sp.diff(body, var, order)
                    return body.subs(var, args[0]) if args else body
                if base == "D" and order == 0 and len(args) == 1:
                    syms = sorted(args[0].free_symbols, key=str)
                    if len(syms) == 1:
                        return sp.diff(args[0], syms[0])
                if base not in FUNC_NAMES and order == 0 and len(args) == 1 and args[0] != 0:  # y(0) is a value of y
                    return Symbol(base) * args[0]  # x(x+1) means multiplication
                return type(node)(*args)
            if node.args:
                return node.func(*[repl_undef(a) for a in node.args]) if not isinstance(node, (sp.Symbol, sp.Number)) else node
            return node

        try:
            expr = repl_undef(expr)
        except Exception:
            pass
        try:
            expr = _doit(expr)
        except Exception:
            pass
        return expr


def _number_limits(e):
    return all(len(l) == 3 and l[1].is_number and l[2].is_number for l in e.limits)


def _doit(expr):
    """doit(), except that a sum or product up to a symbol (n) stays as written: SymPy's search for its closed form
    can take minutes. Those are compared by sampling instead (is_identity)."""
    if not expr.has(sp.Sum, sp.Product):
        return expr.doit()
    held = {}

    def hold(e):
        if _number_limits(e):
            return e.doit()
        d = sp.Dummy("held")
        held[d] = e
        return d

    out = expr.replace(lambda e: isinstance(e, (sp.Sum, sp.Product)), hold).doit()
    return out.xreplace(held) if held else out


def unknowns(expr):
    return sorted([s for s in expr.free_symbols if isinstance(s, Symbol)], key=str)


# ---------------------------------------------------------------- semantics

def _integer_symbols(expr):
    """Symbols that only make sense as whole numbers: limits of sums and products, arguments of factorials and
    binomial coefficients. Sampling gives them small integers (a sum up to n = 1.37 means nothing)."""
    out = set()
    for e in expr.atoms(sp.Sum, sp.Product):
        for l in e.limits:
            for bound in l[1:]:
                out |= bound.free_symbols
    for e in expr.atoms(sp.factorial, sp.binomial):
        for arg in e.args:
            out |= arg.free_symbols
    return out


def _sample_value(expr, vals):
    v = expr.subs(vals)
    if v.has(sp.Sum, sp.Product):
        v = v.doit()  # number limits now: a finite sum
    return complex(sp.N(v))


def _apart(a, b, vals, size):
    """Two values that differ by less than 10⁻⁸: 10⁻²⁰ and 10⁻²¹ are not the same for that. Worked out with as many
    digits as it takes; what is left of a real zero is far smaller."""
    exact = {s: v if v.is_Integer else sp.Rational(str(v)) for s, v in vals.items()}
    return abs(complex(sp.N((a - b).subs(exact)))) > max(1e-8 * size, 1e-60)


def is_identity(a, b):
    """True / False / None (unknown) for a == b as expressions."""
    discrete = (a - b).has(sp.Sum, sp.Product)
    d = None
    if not discrete:  # simplify() on a symbolic sum can run for minutes; sums are compared by sampling
        try:
            d = sp.simplify(a - b)
            if d == 0:
                return True
        except Exception:
            d = None
    syms = list((a - b).free_symbols)
    whole = _integer_symbols(a) | _integer_symbols(b)
    # numeric sampling
    rnd = random.Random(7)
    agree, tested = 0, 0
    for _ in range(12):
        # whole-number symbols descend in name order (n above k), so n - k and binomials stay meaningful
        vals = {s: sp.Float(rnd.uniform(0.3, 2.7)) for s in syms if s not in whole}
        top = rnd.randint(5, 9)
        for s_ in sorted(whole & set(syms), key=str, reverse=True):
            vals[s_] = sp.Integer(top)
            top = rnd.randint(1, max(1, top - 1))
        try:
            va = _sample_value(a, vals)
            vb = _sample_value(b, vals)
        except Exception:
            continue
        off, size = abs(va - vb), max(abs(va), abs(vb))
        if off != off or size == math.inf:
            continue
        tested += 1
        if off <= 1e-8 * size or off <= 1e-8 and (discrete or not _apart(a, b, vals, size)):
            agree += 1
        else:
            return False
    if tested >= 3 and agree == tested:
        return True
    if not syms and d is not None:
        try:
            return bool(abs(complex(sp.N(d))) < 1e-10)
        except Exception:
            return None
    return None


REL = {"=": sp.Eq, "<": sp.Lt, ">": sp.Gt, "\\le": sp.Le, "\\ge": sp.Ge, "@NE@": sp.Ne}


class Condition:
    """A set-valued statement: union (OR) of conjunctions (AND) of relations."""

    def __init__(self, disjuncts, tex=""):
        self.disjuncts = disjuncts  # list[list[Relational]]
        self.tex = tex  # as it was written: how exact its decimal numbers are
        self.angle = False  # it came from an equation of an angle
        self.about = bool(re.fullmatch(r"[^=<>]*\\approx[^=<>]*", tex)) and "\\le" not in tex and "\\ge" not in tex  # x ≈ 5,56 alone
        self.part = False  # it has only some of the solutions of the line before
        self.si = None  # the same in the units of the SI
        self.amount = None  # v = 72 km/h: (v, stepunits.Amount, was it written with ≈)

    def says(self, var):
        """x = … in each part of it"""
        return all(len(c) == 1 and isinstance(c[0], sp.Eq) and c[0].lhs == var and not c[0].rhs.has(var) for c in self.disjuncts)

    def excludes(self):
        """x ≠ 5: what a denominator must not be"""
        return all(isinstance(r, sp.Ne) for c in self.disjuncts for r in c)

    def symbols(self):
        out = set()
        for conj in self.disjuncts:
            for r in conj:
                out |= r.free_symbols
        return sorted(out, key=str)

    def solution_set(self, var):
        total = S.EmptySet
        for conj in self.disjuncts:
            part = S.Reals
            for r in conj:
                if isinstance(r, sp.Ne):
                    part = sp.Intersection(part, sp.Complement(S.Reals, sp.solveset(sp.Eq(r.lhs, r.rhs), var, S.Reals)))
                elif isinstance(r, sp.Eq):
                    part = sp.Intersection(part, sp.solveset(r.lhs - r.rhs, var, S.Reals))
                else:
                    part = sp.Intersection(part, sp.solveset(r, var, S.Reals))
            total = sp.Union(total, part)
        return sp.simplify(total) if not isinstance(total, sp.ConditionSet) else total


def is_plain(sset):
    """Numbers and intervals: a set that SymPy really worked out"""
    if isinstance(sset, sp.Union):
        return all(is_plain(a) for a in sset.args)
    return sset is S.EmptySet or sset == S.Reals or isinstance(sset, (sp.FiniteSet, sp.Interval)) and all(a.is_number for a in sset.args[:2] if isinstance(a, sp.Expr)) \
        and not sset.has(AppliedUndef)


def fmt_set(sset):
    try:
        if isinstance(sset, sp.FiniteSet):
            return "\\{" + ", ".join(sp.latex(x) for x in sset) + "\\}"
        return sp.latex(sset)
    except Exception:
        return str(sset)


# ---------------------------------------------------------------- rounded numbers

DECIMAL = re.compile(r"(?<![\d.])(\d+)\.(\d+)(?![\d.])(\s*\\pi\}\{180\})?")
WHOLE = re.compile(r"^[\s(]*-?\s*(\d+)[\s)]*$|^[\s(]*-?\s*\(?\\frac\{(\d+)\\pi\}\{180\}[\s)]*$")
ABOUT = re.compile(r"\\approx[\s(]*-?\s*(?:\\frac\{)?(\d+)(?![\d.])(\s*\\pi\}\{180\})?")  # ≈ 7, ≈ 37°
CLOSE = 0.01  # so near that the numbers in between were rounded, and no other thing was done wrong


def rounded_ones(tex):
    """The rounded numbers of a line: (one step of its last digit, its size) of each"""
    out = []
    for m in DECIMAL.finditer(tex):
        turn = math.pi / 180 if m.group(3) else 1
        out.append((10.0 ** -len(m.group(2)) * turn, float(m.group(1) + "." + m.group(2)) * turn))
    for m in ABOUT.finditer(MARKS.sub(" ", tex)):
        turn = math.pi / 180 if m.group(2) else 1
        one = 10.0 ** (len(m.group(1)) - len(m.group(1).rstrip("0"))) if int(m.group(1)) else 1
        out.append((one * turn, int(m.group(1)) * turn))
    return out


def rounding(tex):
    """(one step of the last digit of the least exact decimal number, the same as a share of it); (0, 0): all are exact"""
    ones = rounded_ones(tex)
    return max((one for one, _ in ones), default=0.0), max((one / (size or one) for one, size in ones), default=0.0)


def last_digit(tex, y):
    """One step of the last digit of the number y of this line, which may stand there with a power of ten"""
    step, share = rounding(tex)
    for one, size in rounded_ones(tex):
        k = abs(y) / size if size else 0
        if k and abs(k / 10.0 ** round(math.log10(k)) - 1) < 1e-9:
            return one * k
    return share * abs(y) if y else step


def other_unit(a, b, tex_a, tex_b):
    """72 km/h = 20 m/s: two numbers of different units, and not a calculation that went wrong"""
    ua, ub = units_in(tex_a), units_in(tex_b)
    if not ua or not ub or ua == ub:
        return False
    if all(re.match(r"^[\s\d.()\\cdot^{}-]*$", MARKS.sub(" ", t)) for t in (tex_a, tex_b)) and len(ua) == len(ub) == 1:
        return True
    try:
        r = abs(float(sp.N(a / b)))
    except Exception:
        return False
    if not r or r != r or r == math.inf:
        return False
    names = {n for u in ua + ub for n in re.findall(r"[A-Za-zµΩ]+", u)}
    scaled = any(len(n) > 1 and n[0] in "GMkhdcmµn" and n not in ("kg", "mol", "min", "cd") for n in names)  # km, mA, kJ
    for step in (1, 3.6, 60, 3600) if names & {"h", "min"} else (1,) if scaled else ():
        for q in (r / step, r * step):
            k = round(math.log10(q))
            if abs(q / 10.0 ** k - 1) < CLOSE and (k or step != 1):
                return True
    return False


def same_number(a, b, tex_a, tex_b, about, turned=False):
    """Two numbers that are not equal: "same" when the second is the first one rounded, "close" when roundings on the
    way explain it, None when they are two different numbers. turned: into another unit, where 797 km/h = 221 m/s is rounded."""
    try:
        va, vb = complex(sp.N(a)), complex(sp.N(b))
    except Exception:
        return None
    if abs(va.imag) > 1e-9 or abs(vb.imag) > 1e-9 or va != va or vb != vb:
        return None
    x, y = va.real, vb.real
    off, size = abs(x - y), abs(x)
    share = rounding(tex_a)[1]
    own = abs(y) * rounding(tex_b)[1] * (1 if "@DOTS@" in tex_b else 0.5)  # 0,8264... may be cut, not rounded
    plain = MARKS.sub(" ", tex_b)
    percent = plain.rstrip().endswith("\\cdot\\frac{1}{100}")
    whole = WHOLE.match(plain.rstrip()[:-len("\\cdot\\frac{1}{100}")] if percent else plain)
    if whole and (about or share or turned):
        digits = whole.group(1) or whole.group(2)
        zeros = len(digits) - len(digits.rstrip("0")) if about and y else 0
        own = max(own, 0.5 * 10 ** zeros * (1 if whole.group(1) else math.pi / 180) * (0.01 if percent else 1))
    if own and off <= own * 1.001 + 1e-12 * size and (about or off <= CLOSE * size):  # 0,9/2 = 0,5 is no rounding
        return "same"
    if (about or own or share) and off <= CLOSE * size:
        return "close"
    return None


def alike(a, b, tex_a, tex_b, about, turned=False):
    """same_number, and "equal" for two that are equal"""
    try:
        va, vb = complex(sp.N(a)), complex(sp.N(b))
        if abs(va - vb) <= 1e-9 * max(abs(va), abs(vb)):
            return "equal"
    except Exception:
        return None
    return same_number(a, b, tex_a, tex_b, about, turned)


def with_units(a, b, about, equal):
    """Two sides that are numbers (Amounts of stepunits.py), of which at least one has units. equal: are they the same when
    the units are left out. -> (status, message), or None when the numbers alone have to say it. "rounded" is an ok."""
    good = {"equal": "ok", "same": "rounded"}
    if not (a.known and b.known):
        return None
    if not a.words or not b.words:
        if equal:
            return None
        said = good.get(alike(a.si, b.si, a.tex, b.tex, about))
        if not said:
            return None
        # ½·0,2·3² = 900 mJ is how one goes on from numbers of the SI, and 72 km/h = 20 lacks something
        return (said, "") if b.words else ("unknown", "Right in the units of the SI, but the unit is missing here.")
    if a.powers is None or b.powers is None:
        return None
    if a.powers != b.powers:
        if a.single and b.single or a.whole and b.whole and equal:
            return "unknown", "The units of the two sides do not belong together. Is one of them wrong or missing?"
        said = None if equal else good.get(alike(a.si, b.si, a.tex, b.tex, about))
        return (said, "") if said else None
    unit, much = b.unit()
    here = b.bare if b.single else b.si / much
    there = a.si / much
    said = alike(there, here, a.tex, b.tex, about, sorted(a.words) != sorted(b.words))
    if said is None and "˚C" in "".join(a.words + b.words):  # 20 °C is 293 K, and a difference of 20 °C is 20 K
        if a.celsius() != b.celsius():
            for zero in (sp.Rational("273.15"), 273):
                shift = zero / much * (1 if a.celsius() else -1)
                said = said or alike(there + shift, here, a.tex, b.tex, about)
            there = there + shift if said is None else there
    if said in good:
        if sorted(a.words) == sorted(b.words):
            return good[said], ""
        return good[said], "The units fit: $%s = %s$." % (a.shown(), b.shown()) if a.shown() and b.shown() else "The units fit."
    if equal and not (a.whole and b.whole):  # 72 km/h : 3,6 = 20 m/s: a calculation with the numbers, unlike 2 mA · 3 s = 6 C
        return None
    left, right = _num(there) + unit, _num(here) + unit
    if said == "close":
        return "unknown", "$%s$ and $%s$ are close, but not the same to the digits written here (left ≈ %s, right ≈ %s)." % (a.shown() or left, b.shown() or right, "$%s$" % left, "$%s$" % right)
    if b.single:
        return "error", "$%s$ is $%s$, not $%s$." % (a.shown(), left, b.shown()) if a.shown() else "The left side is $%s$, not $%s$." % (left, b.shown())
    return "error", "The left side is $%s$, the right side $%s$." % (left, right)


# ---------------------------------------------------------------- equations of angles: all their solutions, by numbers

FREE_WHOLE = ("k", "m", "n")  # x = π/6 + n·2π: a letter that stands for any whole number


def trig_of(e, v):
    return [f for f in e.atoms(sp.functions.elementary.trigonometric.TrigonometricFunction) if f.has(v)]


def _tried(f, x):
    try:
        y = f(x)
        return float(y) if y == y and abs(y) != math.inf else None
    except (ValueError, ZeroDivisionError, OverflowError, TypeError):
        return None


def wave_zeros(e, v):
    """[(the first zero, how far apart it comes again)] of an expression that only has v inside sines, cosines and
    tangents. None: of another kind, or not sure."""
    waves = trig_of(e, v)
    if not waves or e.subs({w: sp.Dummy() for w in waves}).has(v):
        return None
    speeds = []
    for w in waves:
        d = sp.diff(w.args[0], v)
        if not d.is_number or d == 0:
            return None
        speeds.append(abs(float(d)))
    base, turns, fastest = speeds[0], 1, 1
    for c in speeds:
        r = sp.Rational(c / base).limit_denominator(24)
        if abs(float(r) - c / base) > 1e-9:
            return None
        turns = turns * r.q // math.gcd(turns, int(r.q))
        fastest = max(fastest, c / base)
    period = 2 * math.pi / base * turns
    steps = int(720 * fastest * turns)
    if steps > 30000:
        return None
    try:
        f = numeric.lambdify(v, e, "math")
    except numeric.Unknown:
        return None
    at = [period * (i + 0.137) / steps for i in range(steps + 2)]
    ys = [_tried(f, x) for x in at]
    sizes = sorted(abs(y) for y in ys if y is not None)
    if len(sizes) < steps / 2 or not sizes[-1]:
        return None
    scale = sizes[len(sizes) // 2] or sizes[-1]
    if scale < 1e-9:
        return None
    out = []
    for i in range(1, steps + 1):
        a, b, ya, yb = at[i], at[i + 1] if i + 1 < len(at) else None, ys[i], ys[i + 1] if i + 1 < len(at) else None
        if None in (ya, yb):
            continue
        if ya == 0:
            out.append(a)
        elif ya * yb < 0:  # it changes its sign: a zero, or the place where a tangent jumps
            for _ in range(60):
                mid = (a + b) / 2
                ym = _tried(f, mid)
                if ym is None:
                    break
                a, b = (a, mid) if ym * ya <= 0 else (mid, b)
            y = _tried(f, (a + b) / 2)
            if y is not None and abs(y) < 1e-7 * scale:
                out.append((a + b) / 2)
        elif ys[i - 1] is not None and abs(ya) <= abs(ys[i - 1]) and abs(ya) < abs(yb) and ys[i - 1] * ya > 0:
            a = at[i - 1]  # it may touch zero between its neighbours
            for _ in range(80):
                p, q = a + (b - a) / 3, b - (b - a) / 3
                yp, yq = _tried(f, p), _tried(f, q)
                if None in (yp, yq):
                    break
                a, b = (a, q) if abs(yp) < abs(yq) else (p, b)
            y = _tried(f, (a + b) / 2)
            if y is not None and abs(y) < 1e-12 * scale:
                out.append((a + b) / 2)
            elif y is not None and abs(y) < 1e-6 * scale:
                return None  # nearly: it can't be told
    return [(x % period, period) for x in out]


def branches(cond, v):
    """All the solutions of a condition on an angle: [(one of them, how far apart it comes again, 0 for a lone one)]"""
    out = []
    for conj in cond.disjuncts:
        eqs = [r for r in conj if isinstance(r, sp.Eq)]
        rest = [r for r in conj if not isinstance(r, sp.Eq)]
        if len(eqs) != 1 or any(r.free_symbols != {v} or trig_of(r.lhs - r.rhs, v) for r in rest):
            return None
        g = eqs[0].lhs - eqs[0].rhs
        other = g.free_symbols - {v}
        if other:
            n = next(iter(other))
            if len(other) > 1 or str(n) not in FREE_WHOLE or not g.is_polynomial(v, n):
                return None
            p = sp.Poly(g, v, n)
            if p.total_degree() != 1 or p.coeff_monomial(v) == 0:
                return None
            by = p.coeff_monomial(v)
            found = [(float(-p.coeff_monomial(1) / by), abs(float(p.coeff_monomial(n) / by)))]
        elif trig_of(g, v):
            found = wave_zeros(g, v)
        else:
            sset = sp.solveset(g, v, S.Reals)
            found = [(float(x), 0.0) for x in sset] if isinstance(sset, sp.FiniteSet) else [] if sset is S.EmptySet else None
        if found is None:
            return None
        if rest:  # 0 ≤ x ≤ 2π beside it: those inside
            try:
                tests = [numeric.lambdify(v, r.lhs - r.rhs, "math") for r in rest]
            except numeric.Unknown:
                return None
            holds = lambda x: all((t := _tried(f, x)) is not None and {"<": t < -1e-9, "<=": t < 1e-9, ">": t > 1e-9, ">=": t > -1e-9, "!=": abs(t) > 1e-9}[r.rel_op] for f, r in zip(tests, rest))
            inside = set()
            for a, d in found:
                for i in range(-60, 61) if d else (0,):
                    if holds(a + i * d):
                        if abs(i) == 60:
                            return None  # no end on that side
                        inside.add(round(a + i * d, 12))
            found = [(x, 0.0) for x in inside]
        out += found
    return out


def one_round(fams, by, rough):
    """The solutions inside one round that fits them all: (the round, the places in it, lone solutions)"""
    steps = [d for _, d in fams + by if d]
    if not steps:
        return None
    if rough:  # n · 6,28
        steps = [round(d / math.pi * 12) * math.pi / 12 if abs(d - round(d / math.pi * 12) * math.pi / 12) < 0.01 else d for d in steps]
    turn = steps[0]
    for d in steps:
        r = sp.Rational(turn / d).limit_denominator(60)
        if not r or abs(float(r) - turn / d) > 1e-6 * max(1, turn / d):
            return None
        turn *= r.q
    return turn


def places(fams, turn):
    out = []
    for a, d in fams:
        if d:
            out += [(a + i * d) % turn for i in range(max(1, round(turn / d)))]
    return out


def angle_text(x, degrees):
    if degrees:
        return "%s°" % ("%.1f" % math.degrees(x)).rstrip("0").rstrip(".")
    r = sp.Rational(x / math.pi).limit_denominator(60)
    return sp.latex(r * pi) if abs(float(r) * math.pi - x) < 1e-7 else ("%.3f" % x).rstrip("0").rstrip(".")


def only_root(prev, lost, kept):
    """c² = 39 ⇒ c = √39: only the negative one of two roots was left out, as it is for a length"""
    try:
        if not isinstance(lost, sp.FiniteSet) or not isinstance(kept, sp.FiniteSet) or len(lost) != 1 or len(kept) != 1:
            return False
        gone, there = float(list(lost)[0]), float(list(kept)[0])
        return gone < 0 < there and abs(gone + there) <= CLOSE * there
    except TypeError:
        return False


def compare_angles(prev, cur, connective):
    """compare_conditions() for an angle: sin x = 1/2 ⇔ x = π/6 + n·2π ∨ x = 5π/6 + n·2π. None: not of this kind."""
    letters = {s for s in prev.symbols() + cur.symbols() if str(s) not in FREE_WHOLE}
    if len(letters) != 1:
        return None
    v = next(iter(letters))
    if v not in prev.symbols() or v not in cur.symbols():
        return None
    all_of = [r for c in (prev, cur) for conj in c.disjuncts for r in conj]
    waves = any(trig_of(r.lhs - r.rhs, v) for r in all_of)
    families = any(r.lhs.has(pi) or r.rhs.has(pi) for r in all_of if {str(s) for s in r.free_symbols} & set(FREE_WHOLE))
    if not waves and not prev.angle and not families:
        return None
    cur.angle = True
    unsure = ("unknown", "Could not compare this step with the previous one automatically.")
    A, B = branches(prev, v), branches(cur, v)
    if A is None or B is None:
        return unsure
    (_, share_p), (step, share) = rounding(prev.tex), rounding(cur.tex)
    rough = bool(share or share_p)
    turn = one_round(A, B, rough)
    if turn:
        inA, inB = places(A, turn), places(B, turn)
        # a lone solution beside families, and the other way round, is looked for in the round too
        loneA, loneB = [a for a, d in A if not d], [b for b, d in B if not d]
        off = lambda x, many: min((abs((x - y + turn / 2) % turn - turn / 2) for y in many), default=9)
    else:
        inA, inB, loneA, loneB = [], [], [a for a, _ in A], [b for b, _ in B]
        off = lambda x, many: min((abs(x - y) for y in many), default=9)
    degrees = "{180}" in cur.tex
    own = lambda x: max(step, share * abs(x)) * (1.01 if "@DOTS@" in cur.tex else 0.51)
    near = lambda x: 1e-6 + ((own(x) if "\\approx" in cur.tex else min(own(x), 0.02)) + 2 * share_p * max(abs(x), 0.5) if rough else 0)
    far = lambda x: max(near(x), 0.02 if rough else 0.5 * math.pi / 180 if degrees else 0)  # 37° for 36,87°
    close = False

    def missing(xs, many, lone):
        nonlocal close
        out = []
        for x in xs:
            d = min(off(x, many), min((abs(x - y) for y in lone), default=9))
            if d > far(x):
                out.append(x)
            elif d > near(x):
                close = True
        return out

    extra = missing(inB, inA, []) + missing(loneB, inA, loneA)
    lost = missing(inA, inB, []) + missing(loneA, inB, loneB)
    some = bool(B) and len(extra) < len(inB) + len(loneB)
    if not extra and not lost:
        if close:
            return "unknown", "Close to the previous step, but the digits written here are not the same. Rounding on the way can do that."
        return "ok", "Equivalent to the previous step" + (", to the digits written here." if rough else ".")
    if not B:
        return "error", "No angle fits this step, but the previous one has solutions."
    if not extra:
        if connective == "RIMP":
            return "ok", "Reverse implication holds."
        cur.part = True
        if not inB:
            return "unknown", "This is a solution of the previous step, but not the only one. Right when the angle is limited, as in a triangle or on an interval."
        if cur.says(v) and connective != "UNK":
            return "error", "Every angle here fits the previous step, but a part of its solutions is missing."
        return ("warn" if cur.says(v) else "unknown"), "Every angle here fits the previous step, but a part of its solutions is missing. Right only when the angle is limited."
    if not lost:
        if connective == "IMP":
            return "ok", "Implication holds; it has more solutions than the previous step, so the candidates must be checked against the original."
        return "warn", "Not equivalent: this step has solutions that the previous one does not have. Fine if you wrote ⇒ (e.g. after squaring) and check the candidates later."
    if connective == "UNK" and (some or not cur.says(v)):
        return "info", "A new condition on $%s$, not compared with the previous step." % sp.latex(v)
    if cur.says(v):
        return "error", "Not equivalent to the previous step: $%s = %s$ does not fit it." % (sp.latex(v), angle_text(extra[0], degrees))
    return "error", "Not equivalent to the previous step: the angles that fit this one are not the same."


def compare_rounded(A, B, prev, cur):
    """Two lists of solutions of which some were rounded: what is left of them when those that are the same are taken
    away, and whether some were only close."""
    share_p, share = rounding(prev.tex)[1], rounding(cur.tex)[1]
    if not (share or share_p):
        return A, B, False
    close, a_left, b_left = False, list(A), []
    for b in B:
        y = float(b)
        best = min(a_left, key=lambda a: abs(float(a) - y), default=None)
        off = abs(float(best) - y) if best is not None else None
        own = last_digit(cur.tex, y) * (1.001 if "@DOTS@" in cur.tex else 0.501)
        # 2x = 0,9 and x = 0,5 is no rounding, and neither is a value that had few digits itself
        short = off is not None and best.is_rational and (best * 1000).is_integer
        same = off is not None and (off <= 1e-12 * abs(y) or off < 1e-12 and not (best.is_rational and b.is_rational))
        if off is not None and (same or off <= own and ("\\approx" in cur.tex or off <= CLOSE * abs(y) and not short)):
            a_left.remove(best)
        elif off is not None and off <= max(CLOSE, min(2 * share_p, 0.03)) * abs(y):
            a_left.remove(best)
            close = True
        else:
            b_left.append(b)
    return sp.FiniteSet(*a_left), sp.FiniteSet(*b_left), close


def compare_amounts(prev, cur, connective):
    """v = 72 km/h and then v = 20 m/s, 2 kg · v = 12 Ns and then v = 6 m/s. None: the numbers alone have to say it"""
    if units_in(prev.tex) == units_in(cur.tex) == []:
        return None
    (v, a, _), (w, b, about) = prev.amount or (0, 0, 0), cur.amount or (1, 0, 0)
    if v == w:
        told = with_units(a, b, about, is_identity(a.bare, b.bare) is True)
        if told and told[0] in ("ok", "rounded"):
            return "ok", ("Equivalent to the previous step. " + told[1]).strip()
        return told
    if prev.si and cur.si and units_in(prev.tex) != units_in(cur.tex):
        told = compare_conditions(Condition(prev.si, su.MARK.sub(" ", prev.tex)), Condition(cur.si, su.MARK.sub(" ", cur.tex)), connective)
        return ("ok", "Equivalent to the previous step.") if told[0] == "ok" else None
    return None


OTHER_LETTERS = "Not compared with the previous step: other letters, such as after values are put in, or rounded numbers."
ROUNDED = "A rounded value, not compared with the previous step."
NOT_COMPARED = (OTHER_LETTERS, ROUNDED)


def compare_conditions(prev: Condition, cur: Condition, connective: str):
    """Return (status, message) for moving from prev to cur."""
    of_units = compare_amounts(prev, cur, connective)
    if of_units:
        return of_units
    of_angles = compare_angles(prev, cur, connective)
    if of_angles:
        return of_angles
    syms_p, syms_c = prev.symbols(), cur.symbols()
    if len(syms_p) == 1 and len(syms_c) == 1 and syms_p == syms_c:
        v = syms_p[0]
        if prev.says(v) and cur.says(v) and units_in(prev.tex) and units_in(cur.tex) and units_in(prev.tex) != units_in(cur.tex):
            return "unknown", "The units are different, so the numbers were not compared."
        A = prev.solution_set(v)
        B = cur.solution_set(v)
        if isinstance(A, sp.ConditionSet) or isinstance(B, sp.ConditionSet):
            return "unknown", "Could not solve this step symbolically; check it by hand."
        close = False
        if isinstance(A, sp.FiniteSet) and isinstance(B, sp.FiniteSet) and (rounding(prev.tex)[1] or rounding(cur.tex)[1]):
            lost, extra, close = compare_rounded(A, B, prev, cur)
        else:
            if not (is_plain(A) and is_plain(B)):
                return ("ok", "Equivalent to the previous step.") if A == B else ("unknown", "Could not solve this step symbolically; check it by hand.")
            lost = sp.simplify(sp.Complement(A, B))
            extra = sp.simplify(sp.Complement(B, A))
        if close and lost == S.EmptySet and extra == S.EmptySet:
            return "unknown", "Close to the previous step, but the digits written here are not the same. Rounding on the way can do that."
        if lost == S.EmptySet and extra == S.EmptySet:
            return "ok", "Equivalent to the previous step (solution set $%s$)." % fmt_set(B)
        if lost != S.EmptySet and extra == S.EmptySet:
            if connective == "RIMP":
                return "ok", "Reverse implication holds."
            if only_root(prev, lost, B):
                return ("warn" if str(v) in "xyz" else "unknown"), "The negative root is left out. Right when $%s$ can't be negative, such as a length." % sp.latex(v)
            cur.part = True
            return "error", "Solutions lost compared with the previous step: $%s$." % fmt_set(lost)
        if lost == S.EmptySet and extra != S.EmptySet:
            if connective == "IMP":
                return "ok", "Implication holds; new candidates $%s$ must be checked against the original." % fmt_set(extra)
            return "warn", ("Not equivalent: this step adds solutions $%s$. Fine if you wrote ⇒ (e.g. after squaring) "
                            "and check the candidates later." % fmt_set(extra))
        return "error", "Not equivalent to the previous step: previous gives $%s$, this gives $%s$." % (fmt_set(A), fmt_set(B))
    # multi-variable or parameter case: single equation vs single equation, proportionality test
    if (len(prev.disjuncts) == 1 and len(cur.disjuncts) == 1 and len(prev.disjuncts[0]) == 1
            and len(cur.disjuncts[0]) == 1 and isinstance(prev.disjuncts[0][0], sp.Eq) and isinstance(cur.disjuncts[0][0], sp.Eq)):
        p, c = prev.disjuncts[0][0], cur.disjuncts[0][0]
        if set(syms_p) & set(syms_c):
            try:
                ratio = sp.simplify((c.lhs - c.rhs) / (p.lhs - p.rhs))
                if ratio.is_number and ratio != 0:
                    return "ok", "Equivalent to the previous step (multiplied by a nonzero constant)."
            except Exception:
                pass
            # try solving for a shared symbol
            for v in sorted(set(syms_p) & set(syms_c), key=str):
                try:
                    sp1 = set(sp.solve(p, v))
                    sc1 = set(sp.solve(c, v))
                    if sp1 and sc1:
                        if all(any(sp.simplify(a - b) == 0 for b in sc1) for a in sp1) and \
                           all(any(sp.simplify(a - b) == 0 for b in sp1) for a in sc1):
                            return "ok", "Equivalent to the previous step (same solution for $%s$)." % sp.latex(v)
                        if set(syms_p) != set(syms_c) or rounding(prev.tex)[1] or rounding(cur.tex)[1]:  # a = F/m and then a = 7,0/2,0
                            return "unknown", OTHER_LETTERS
                        return "warn", "Solving for $%s$ gives different results than the previous step." % sp.latex(v)
                except Exception:
                    continue
    if not (set(syms_p) & set(syms_c)):
        return "info", "New equation (different unknowns), not compared with the previous step."
    return "unknown", "Could not compare this step with the previous one automatically."


# ---------------------------------------------------------------- statement handling

MARKS = re.compile(r"@DOTS@|@PAIR@|@U[^@]*@")  # what was read and is no part of the calculation


def units_in(tex):
    return sorted(re.findall(r"@U([^@]*)@", tex))


RELATIONS = ["\\approx", "\\le", "\\ge", "@NE@", "=", "<", ">"]


def parse_relational_chain(tex, ctx: Context):
    parts, rels = split_top(tex, RELATIONS)
    exprs = []
    for ptex in parts:
        if "\\pm" in ptex or "\\mp" in ptex:
            raise ValueError("PM")
        exprs.append(ctx.fix(parse_expr(MARKS.sub(" ", ptex))))
    return exprs, rels, parts


def expand_pm(tex):
    if "\\pm" not in tex and "\\mp" not in tex:
        return [tex]
    a = tex.replace("\\pm", "+", 1).replace("\\mp", "-", 1)
    b = tex.replace("\\pm", "-", 1).replace("\\mp", "+", 1)
    return expand_pm(a) + expand_pm(b)


def analyse_statement(tex, ctx: Context, prev_cond, connective):
    """Analyse one statement (no IFF/IMP inside). Returns (status, message, parsed_latex, new_condition_or_None)."""
    # OR / AND structure, plus top-level commas
    or_parts, _ = split_top(tex, ["@OR@"])
    disjuncts = []
    shown = []
    identity_msgs = []
    worst = "ok"
    fits = False  # 72 km/h = 20 m/s was said of this line
    in_si, amounts = [], []  # its equations in the units of the SI, and v = 72 km/h: (v, the amount, was it ≈)
    order = {"ok": 0, "info": 0, "unknown": 1, "warn": 2, "error": 3}

    def bump(st):
        nonlocal worst
        if order[st] > order[worst]:
            worst = st

    for op in or_parts:
        and_parts, _ = split_top(op, ["@AND@"])
        # comma-separated list "x=2, x=-2" -> OR when all same single var on LHS
        expanded_and = []
        for ap in and_parts:
            cparts, _ = split_top(ap, [","])
            expanded_and.extend(cparts if len(cparts) > 1 else [ap])
        comma_or = False
        if len(expanded_and) > 1 and len(and_parts) == 1:
            lhs = [re.match(r"^\s*([a-zA-Z])\s*=", p) for p in expanded_and]
            if all(lhs) and len({m.group(1) for m in lhs}) == 1:
                comma_or = True
        groups = [[p] for p in expanded_and] if comma_or else [expanded_and]
        for grp in groups:
            pm_variants = [expand_pm(p) for p in grp]
            # pm inside a group: each variant becomes its own disjunct
            import itertools
            for combo in itertools.product(*pm_variants):
                conj = []
                for ptex in combo:
                    exprs, rels, texts = parse_relational_chain(ptex, ctx)
                    sides = [su.Amount(t, e, ctx.read) for t, e in zip(texts, exprs)] if ctx.units else None
                    shown.append(" ".join(
                        (sides and sides[i].words and sides[i].shown() or sp.latex(exprs[i])) + (" " + ({"@NE@": "\\ne"}.get(rels[i], rels[i])) + " " if i < len(rels) else "")
                        for i in range(len(exprs))))
                    if not rels:
                        continue  # bare expression
                    # function definition f(x) = ..., and what it is turned into behind it: f(x) = x² − 1 = (x − 1)(x + 1)
                    begin = 0
                    if set(rels) == {"="}:
                        lhs_raw = parse_expr(MARKS.sub(" ", split_top(ptex, ["="])[0][0]))
                        if isinstance(lhs_raw, AppliedUndef) and len(lhs_raw.args) == 1 and isinstance(lhs_raw.args[0], Symbol):
                            name = type(lhs_raw).__name__
                            if name.rstrip("'") in FUNC_NAMES and name not in ctx.funcs and name.rstrip("'") not in ctx.funcs and not exprs[1].has(AppliedUndef):
                                ctx.funcs[name] = (lhs_raw.args[0], exprs[1])
                                ctx.reset = True
                                identity_msgs.append("Defines $%s(%s) = %s$." % (name, sp.latex(lhs_raw.args[0]), sp.latex(exprs[1])))
                                begin = 1
                    # chain analysis
                    links, lasts, rounded = [], [], False
                    for i, r in enumerate(rels):
                        if i < begin:
                            continue
                        a, b = exprs[i], exprs[i + 1]
                        last = i == len(rels) - 1
                        if r in ("=", "\\approx"):
                            ident = is_identity(a, b)
                            free = (a - b).free_symbols
                            told = with_units(sides[i], sides[i + 1], r != "=", ident is True) if sides and not free and (sides[i].words or sides[i + 1].words) else None
                            if told:
                                if told[0] == "rounded":
                                    rounded = rounded or (r == "=" and "@DOTS@" not in texts[i + 1])
                                else:
                                    bump(told[0])
                                if told[1]:
                                    fits = fits or told[0] in ("ok", "rounded")
                                    identity_msgs.append(told[1])
                                continue
                            if ident is True:
                                continue
                            if not free:
                                near = None
                                if ident is False and a.free_symbols:  # x = arctan 2 + nπ ≈ 1,107 + nπ
                                    near = "same" if (distance(a, b) or 9) <= max(rounding(texts[i + 1])[0], 0.005 if r != "=" else 0) else None
                                elif ident is False:
                                    near = same_number(a, b, texts[i], texts[i + 1], r != "=")
                                if ident is False and near is None and "@PAIR@" in texts[i] + texts[i + 1]:
                                    bump("unknown")
                                    identity_msgs.append("Two numbers in brackets can be a point or one decimal number: not compared.")
                                elif ident is False and near is None and other_unit(a, b, texts[i], texts[i + 1]):
                                    bump("unknown")
                                    identity_msgs.append("The units are different, so the numbers were not compared.")
                                elif near == "same":
                                    rounded = rounded or (r == "=" and "@DOTS@" not in texts[i + 1])
                                elif near == "close":
                                    bump("unknown")
                                    identity_msgs.append("$%s$ and $%s$ are close, but not the same to the digits written here (left ≈ %s, right ≈ %s)." % (
                                        sp.latex(a), sp.latex(b), _num(a), _num(b)))
                                elif ident is False:
                                    bump("error")
                                    identity_msgs.append("$%s %s %s$ is false (left ≈ %s, right ≈ %s)." % (
                                        sp.latex(a), r, sp.latex(b), _num(a), _num(b)))
                                else:
                                    bump("unknown")
                                    identity_msgs.append("Could not verify $%s = %s$." % (sp.latex(a), sp.latex(b)))
                                continue
                            # "A = ½·5·8 = 20" and "F = ma = 2·3": other letters on the two sides is an equation, a name for
                            # a value or values put in. The same letters on both is a rewrite, and that one has to hold.
                            if last and not begin or a.free_symbols != b.free_symbols:
                                if ident is False and (distance(a, b) or 0) > 1e-9:  # sin²x + cos²x = 2
                                    bump("error")
                                    identity_msgs.append("$%s = %s$ is false for every value." % (sp.latex(a), sp.latex(b)))
                                    continue
                                links.append(i)
                            elif ident is False:
                                bump("error")
                                identity_msgs.append("$%s$ and $%s$ are not equal as expressions." % (sp.latex(a), sp.latex(b)))
                            else:
                                bump("unknown")
                                identity_msgs.append("Could not verify $%s = %s$." % (sp.latex(a), sp.latex(b)))
                        else:
                            fn = REL[r]
                            rel = fn(a, b)
                            if rel in (sp.true, sp.false):
                                if rel == sp.false:
                                    bump("error")
                                    identity_msgs.append("The inequality is false.")
                                continue
                            lasts.append(rel)
                    if links:  # G = mg = 5·9,81: what the next line goes on from is G = 5·9,81
                        lasts.append(sp.Eq(exprs[links[0]], exprs[links[-1] + 1], evaluate=False))
                        if sides:
                            first, last = sides[links[0]], sides[links[-1] + 1]
                            in_si.append(sp.Eq(first.si, last.si, evaluate=False) if first.known and last.known else None)
                            if isinstance(first.bare, Symbol) and not first.words and not last.bare.free_symbols:
                                amounts.append((first.bare, last, rels[links[-1]] != "="))
                    if not links or not sides:
                        in_si += lasts if not sides else [None]
                    if rounded:
                        identity_msgs.append("Right to the digits written here. A rounded value is usually written with ≈.")
                    conj += [r for r in lasts if r not in (sp.true, sp.false)]
                if conj:
                    disjuncts.append(conj)

    parsed = " \\;\\lor\\; ".join(shown) if shown else ""
    cond = Condition(disjuncts, tex) if disjuncts else None
    if cond is not None and len(disjuncts) == 1 and len(disjuncts[0]) == len(in_si) == 1:
        cond.si = None if in_si[0] is None else [in_si]
        cond.amount = amounts[0] if amounts else None
    msgs = list(identity_msgs)
    if cond is not None:
        if prev_cond is not None:
            st, m = compare_conditions(prev_cond, cond, connective)
            if st in ("error", "warn") and cond.about and connective == "UNK":
                st, m, cond = "unknown", ROUNDED, None
            elif st in ("error", "warn") and connective == "UNK" and (ctx.words or cond.excludes() != prev_cond.excludes()):
                st, m = "unknown", "This does not follow from the previous formula as it stands. It may be a new thing: then all is well."
            if not (fits and st == "unknown" and m in NOT_COMPARED):  # its own numbers and units are right, as they are in a line alone
                bump(st)
            if st == "info" and worst == "ok" and not fits:
                worst = "info"  # nothing was compared, so nothing is right yet
            msgs.append(m)
        else:
            syms = cond.symbols()
            if len(syms) == 1:
                try:
                    sset = cond.solution_set(syms[0])
                    if "@U" not in tex and not isinstance(sset, sp.ConditionSet) and not sset.has(AppliedUndef):
                        msgs.append("Equation/condition; solution set $%s$." % fmt_set(sset))
                except Exception:
                    pass
            elif syms:
                msgs.append("Equation/condition in $%s$." % ", ".join(sp.latex(x) for x in syms))
            # a lone two-sided equality that is not an identity may be a wrong simplification
            if prev_cond is None and len(cond.disjuncts) == 1 and len(cond.disjuncts[0]) == 1 \
                    and isinstance(cond.disjuncts[0][0], sp.Eq):
                rel = cond.disjuncts[0][0]
                if _looks_like_rewrite(rel.lhs, rel.rhs):
                    msgs.insert(0, "Looks like a rewrite, but the sides are not equal (e.g. %s). If this line was "
                                   "meant as a simplification, it is wrong." % _counter(rel.lhs, rel.rhs))
                    bump("warn")
            if prev_cond is None and worst == "ok" and not fits:
                worst = "info"
    elif not msgs:
        msgs.append("Expression or computation step; all equalities hold." if "=" in tex else "Expression.")
    elif worst == "ok" and identity_msgs:
        pass
    if worst == "ok" and cond is None and any("=" in tex for _ in [0]) and not identity_msgs:
        msgs = ["All equalities in this line hold."]
    return worst, " ".join(msgs), parsed, cond


def distance(a, b):
    """How far apart two expressions are when it is the same number everywhere, else None"""
    try:
        d = sp.simplify(a - b)
        return abs(complex(sp.N(d))) if d.is_number else None
    except Exception:
        return None


def _looks_like_rewrite(a, b):
    """Heuristic: both sides are polynomials in the same single variable with equal degree and leading coefficient."""
    syms = (a - b).free_symbols
    if len(syms) != 1:
        return False
    v = next(iter(syms))
    try:
        pa, pb = sp.Poly(sp.expand(a), v), sp.Poly(sp.expand(b), v)
    except Exception:
        return False
    return pa.degree() >= 1 and pa.degree() == pb.degree() and pa.LC() == pb.LC() \
        and v in a.free_symbols and v in b.free_symbols


def _counter(a, b):
    syms = sorted((a - b).free_symbols, key=str)
    for trial in (1, 2, 3, -1):
        vals = {v: trial for v in syms}
        try:
            va, vb = sp.nsimplify(a.subs(vals)), sp.nsimplify(b.subs(vals))
            if sp.simplify(va - vb) != 0 and va.is_finite and vb.is_finite:
                at = ", ".join("%s = %s" % (sp.latex(v), trial) for v in syms)
                return "at $%s$: $%s$ vs $%s$" % (at, sp.latex(va), sp.latex(vb))
        except Exception:
            continue
    return "for most values"


def _num(x):
    try:
        v = complex(sp.N(x))
        if abs(v.imag) < 1e-12:
            return "%.6g" % v.real
        return "%.4g%+.4gi" % (v.real, v.imag)
    except Exception:
        return "?"


def together(group, cond, connective):
    """"x = 2" and on the next line "x = −3", or "x = 2", the word or, "x = −3": one step in two lines. The condition of
    all of them with what it is worth, or None when this line stands alone."""
    if not group or connective not in ("OR", "UNK"):
        return None
    have, base = group["have"], group["base"]
    if connective == "UNK" and not (base and have.part and len(cond.symbols()) <= 2 and any(cond.says(v) and have.says(v) for v in cond.symbols())):
        return None
    whole = Condition(have.disjuncts + cond.disjuncts, have.tex + " " + cond.tex)
    whole.angle = have.angle
    if base is None:
        return whole, "info", "Read together with the line before."
    status, msg = compare_conditions(base, whole, group["by"])
    if connective == "UNK" and status != "ok" and not whole.part:
        return None
    return whole, status, "Read together with the line before. " + msg


def check(items, physics=False):
    ctx = Context()
    formulas = [i for i in items if i.get("kind") == "math" and not i.get("calc")]
    try:
        for item, tex in zip(formulas, (su.in_physics if physics else su.in_maths)([str(i.get("value") or "") for i in formulas])):
            item["read"] = tex
    except Exception:
        pass
    results = []
    prev_cond = None
    prev_last_expr_tex = None
    pending_connective = "UNK"
    group = None  # lines that make one step together: "x = 2" and under it "x = −3"
    deadline = time.monotonic() + REQUEST_BUDGET
    for idx, item in enumerate(items):
        if item.get("kind") != "math":
            txt = item.get("value", "")
            ctx.words = ctx.words or bool(re.search(r"[^\W\d_]{2}", txt))
            # a new sub-task ("b)", "2)", "Vastaus:") starts a fresh chain of conditions
            if re.search(r"(^|\s)([a-hA-H]|\d{1,2})\)\s*$|(^|\s)([a-hA-H]|\d{1,2})\)\s|^\s*(vastaus|answer|svar)\b", txt, re.I):
                prev_cond = group = None
            if re.search(r"^\s*(or|tai|eller|∨|\\lor|\\vee)\s*$", txt, re.I) and group:
                pending_connective = "OR"
            elif re.search(r"⇔|<=>|\biff\b|\beli\b", txt, re.I):
                pending_connective = "IFF"
            elif re.search(r"⇒|=>|\bjoten\b|\bsiis\b|\bhence\b|\bso\b|\bthus\b", txt, re.I):
                pending_connective = "IMP"
            continue
        if item.get("calc"):
            continue  # a calculator's window (public/calc.js): SymPy's own words
        raw = item.get("value", "")
        tex = normalise(item.get("read", raw))
        # line continuing previous chain: "= ..."
        if re.match(r"^(=|<|>|\\le|\\ge)", tex) and prev_last_expr_tex:
            tex = prev_last_expr_tex + " " + tex
        ctx.units = ctx.units or "@U" in tex
        segments, seps = split_top(tex, ["@IFF@", "@IMP@", "@RIMP@"])
        connective = pending_connective
        pending_connective = "UNK"
        for sidx, seg in enumerate(segments):
            seg = seg.strip()
            if not seg:
                continue
            if sidx > 0:
                connective = {"@IFF@": "IFF", "@IMP@": "IMP", "@RIMP@": "RIMP"}[seps[sidx - 1]]
            left = deadline - time.monotonic()
            if left <= 0.5:
                results.append({"index": idx, "segment": sidx, "latex": raw if len(segments) == 1 else seg, "status": "unknown",
                                "message": "Not checked: the check of this answer ran out of time.", "parsed": ""})
                continue
            _start_timer(min(ITEM_TIMEOUT, left))
            try:
                ctx.reset = False
                status, msg, parsed, cond = analyse_statement(seg, ctx, None if connective == "OR" else prev_cond, connective)
                if ctx.reset:
                    prev_cond = group = None
                if cond is not None:
                    both = together(group, cond, connective)
                    if both:
                        whole, status, msg = both
                        for k in group["at"]:  # the lines above are judged with this one
                            results[k].update(status="ok" if status == "ok" else "unknown", message="Read together with the next line.")
                        group = {**group, "have": whole, "at": group["at"] + [len(results)]}
                        prev_cond = whole
                    else:
                        group = {"base": prev_cond, "have": cond, "at": [len(results)], "by": connective}
                        prev_cond = cond
            except Timeout:
                status, msg, parsed = "unknown", "Timed out while checking this step.", ""
            except Exception as e:  # noqa
                status, msg, parsed = "unknown", "Could not interpret this formula (%s)." % _short(e), ""
            finally:
                _stop_timer()
            results.append({"index": idx, "segment": sidx, "latex": raw if len(segments) == 1 else seg,
                            "status": status, "message": msg, "parsed": parsed})
            ctx.words = False
            # remember last part of chain for continuation lines
            parts, _ = split_top(seg, ["\\le", "\\ge", "=", "<", ">"])
            prev_last_expr_tex = parts[-1] if parts else None
            connective = "UNK"
    return results


def _short(e):
    s = str(e).split("\n")[0]
    return s[:90]


def calculator():
    """calc.py, which uses this module: the one that runs, not a second copy with a clock of its own"""
    sys.modules.setdefault("stepcheck", sys.modules[__name__])
    import calc

    return calc


def own_lines():
    """(requests, answers): the two lines to the server, for main() alone. Whatever else in this process reads finds
    nothing, and what it prints goes to the log, so that an answer is always the one to its request."""
    requests = os.fdopen(os.dup(0), "r", encoding="utf-8")
    answers = os.fdopen(os.dup(1), "w", encoding="utf-8")
    nothing = os.open(os.devnull, os.O_RDONLY)
    os.dup2(nothing, 0)
    os.close(nothing)
    sys.stdout.flush()
    os.dup2(2, 1)
    sys.stdout = sys.stderr
    return requests, answers


def main():
    requests, answers = own_lines()
    # Python's thorough look for what nobody needs takes 0.1 s with all of SymPy loaded: it is done after an answer went out
    gc.set_threshold(5000, 20, 10**6)
    asked = 0
    for line in requests:
        line = line.strip()
        if not line:
            continue
        mark = re.match(r'\{"id":"([\w-]+)"', line)  # the server writes it first: also an unreadable request gets its answer
        mark = mark and mark[1]
        try:
            req = json.loads(line)
            mark = req.get("id")
            if "calc" in req:
                res = calculator().calculate(req["calc"])
            else:
                res = check(req.get("items", []), req.get("physics") is True)
            out = {"id": mark, "results": res}
        except (Exception, SystemExit) as e:  # noqa
            out = {"id": mark, "error": str(e)}
        answers.write(json.dumps(out) + "\n")
        answers.flush()
        asked += 1
        if asked % 40 == 2:
            gc.collect()
            if asked == 2:
                gc.freeze()  # the code itself


if __name__ == "__main__":
    main()
