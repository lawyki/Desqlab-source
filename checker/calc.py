"""
The calculator of the answers (public/calcui.js): reads a line as it is written in LaTeX, the way the formula box writes
it, and works it out with SymPy. Runs in the step checker's process (stepcheck.py), with its time and memory limits.

Request:  {"id": ..., "calc": {"rows": [{"tex": "...", "op": "" | "expand" | ...}, ...], "from": 0, "lang": "en"}}
Response: {"id": ..., "results": [{"i", "kind", "lhs", "rhs", "op", "ops", "say"} | {"i", "error"}, ...]}

A formula that is being written in the answer (public/live.js) asks with the same words, one at a time:
Request:  {"id": ..., "calc": {"live": "...", "ask": "=" | "~" | ">", "before": ["a = 3", ...], "lang": "en"}}
Response: {"id": ..., "results": [{"ways": [{"rel", "tex", "op"}, ...], "uses": [which of before]} | {"error"}]}

lhs and rhs are LaTeX: what was written (or what was done to it, as "d/dx of it") and what follows, with its = or ⇔.
A row like a = 3 or f(x) = x^2 + 1 is known on the rows below it.

The reader is strict on purpose. A calculator that guesses what a line means and answers another question is worse than
one that says it does not understand, so what is not known, or can be read in two ways, is an error that says why. And a
result is compared with the line it came from, with numbers, before it is given.
"""
import cmath
import collections
import copy
import functools
import hashlib
import json
import math
import random
import re

import sympy as sp
from sympy import E, I, S, oo, pi
from sympy.printing.latex import LatexPrinter

import ode
import stats as st
import stepcheck as sc
import trying
import units as un

ROW_TIMEOUT = 6
MAX_TEX = 600
MAX_ROWS = 30
MAX_BITS = 6000  # a power with more digits than fit on a page
BRIEF = 1.5  # seconds for a line that is still being written (public/calcahead.js)
BUDGET = 15  # seconds for a whole window (server/stepchecker.js ends the process a little later)


class CalcError(Exception):
    """What is wrong with a line, in words for the person who wrote it (Finnish in public/i18n-fi.js)."""


def bounded(e):
    """e, unless a number in it has grown far past what can be shown. Not only for the reader's sake: writing such a
    number out is one long step inside Python that no time limit can end, and everybody's calculator waits for it."""
    if any(max(int(n.p).bit_length(), int(n.q).bit_length()) > 4 * MAX_BITS for n in e.atoms(sp.Rational)):
        raise CalcError("This number is too long to write out.")
    return e


def bits_at(e, k, at):
    """log2 of |e| where the letter k is the number at, or None when that is not known to be a fraction above zero."""
    if e == k:
        return math.log2(abs(at)) if at else None
    if e.is_Rational:
        return math.log2(abs(int(e.p))) - math.log2(int(e.q)) if e else None
    if e.is_Mul:
        parts = [bits_at(f, k, at) for f in e.args]
        return None if None in parts else sum(parts)
    if e.is_Pow and e.exp.free_symbols <= {k}:
        n = e.exp.subs(k, at)
        base = bits_at(e.base, k, at) if n.is_Integer else None
        return None if base is None else base * int(n)
    if e.is_Add and e.is_polynomial(k) and e.free_symbols == {k}:
        v = e.subs(k, at)
        return bits_at(v, k, at) if v.is_Rational else None
    return None


def bounded_product(fx, k, a, b):
    """Ends a product whose value is too long before it is multiplied out: one power in it can take SymPy seconds, and
    more on a busy machine. A fraction's numerator or denominator is at least as long as its log2."""
    total = 0
    for at in range(int(a), int(b) + 1):
        bits = bits_at(fx, k, at)
        if bits is None:
            return
        total += bits
    if abs(total) > 4 * MAX_BITS:
        raise CalcError("This number is too long to write out.")


# ---------------------------------------------------------------- the LaTeX as tokens

GREEK = ("alpha beta gamma delta epsilon varepsilon zeta eta theta vartheta iota kappa lambda mu nu xi rho sigma tau upsilon "
         "phi varphi chi psi omega Gamma Delta Theta Lambda Xi Pi Sigma Phi Psi Omega").split()
FUNCS = {
    "sin": sp.sin, "cos": sp.cos, "tan": sp.tan, "cot": sp.cot, "arcsin": sp.asin, "arccos": sp.acos, "arctan": sp.atan,
    "sinh": sp.sinh, "cosh": sp.cosh, "tanh": sp.tanh, "exp": sp.exp, "ln": sp.log, "log": None, "lg": None,
}
INVERSE = {"sin": sp.asin, "cos": sp.acos, "tan": sp.atan}
WORDS = sorted([*FUNCS, "sqrt", "pi"], key=len, reverse=True)
class Bar(str):
    """the | of \\left| or \\right|, which says which way it looks"""
    side = 0


def side(v):
    return getattr(v, "side", 0)


SKIP = {"left", "right", "middle", "big", "Big", "bigg", "Bigg", "displaystyle", "limits", "nolimits", "quad", "qquad", ",", ";", ":", "!", " ", "mathstrut"}
SAME = {"dfrac": "frac", "tfrac": "frac", "leq": "le", "geq": "ge", "leqslant": "le", "geqslant": "ge", "neq": "ne", "times": "cdot", "ast": "cdot",
        "rightarrow": "to", "wedge": "land", "vee": "lor", "lvert": "|", "rvert": "|", "vert": "|", "mid": "|", "lbrace": "{", "rbrace": "}", "infin": "infty", "div": "/", "lparen": "(", "rparen": ")"}
CHARS = {"·": "cdot", "×": "cdot", "≤": "le", "≥": "ge", "≠": "ne", "∞": "infty", "π": "pi", "∧": "land", "∨": "lor", "→": "to", "÷": "/", "−": "-", "–": "-", "√": "sqrt"}
AND_WORDS = {"and", "ja", "och", "&"}


_word = re.compile(r"\\(arg|deg|det|dim|exp|gcd|hom|inf|ker|lg|lim|ln|log|max|min|sup|limsup|liminf|Pr|sin|cos|tan|sec|csc|cot|coth)(?![A-Za-z])\s*")


# the formula box writes every comma as {,}: between two digits it is decimal, else it separates
_comma = re.compile(r"(?<!\d)\{,\}|\{,\}(?!\d)")


def tokens(tex):
    """[(kind, value)]: num (a Rational and whether it was a decimal), let, cmd, op, open, close"""
    out = []
    i = 0
    tex = _comma.sub(",", st.separated(sc.without_braces(grids.flat(st.unnamed(tex)).replace("\u00a0", " ").replace("\u200b", "")), CalcError))
    # the editor makes a command of max, min, deg … by itself: v_max is a name, 30 deg an angle
    tex = re.sub(r"_\{([^{}]*\\[a-zP][^{}]*)\}", lambda m: "_{%s}" % _word.sub(r"\1", m.group(1)), tex)
    tex = re.sub(r"\\deg(?![A-Za-z])", r"^{\\circ}", tex)
    tex = re.sub(r"\^\s*(?:\{\s*((?:\\prime\s*)+)\}|(\\prime)(?![A-Za-z]))", lambda m: "'" * m.group(0).count("prime"), tex) if "prime" in tex else tex
    # × is more than · only where there is a vector, \vec{F} or (1; 2)
    crossed = r"\times" in tex and re.search("[\ua300-\ua3ff;]|,(?!\\d)|,[^(),]*,", tex)
    tex = re.sub(r"\\right\s*\|(\s*(?:\\ )*)\\left\s*\|", r"\\right|\\cdot \\left|", tex)  # |a||b|
    while i < len(tex):
        ch = tex[i]
        if ch.isspace() or ch == "~":
            i += 1
            continue
        m = re.match(r"\d+(?:(?:\{,\}|,(?=\d)|\.(?=\d))\d+)?|\.\d+", tex[i:])
        if m:
            raw = m.group(0)
            out.append(("num", raw.replace("{,}", ",")))
            i += len(raw)
            continue
        if ch == "\\":
            m = re.match(r"\\([A-Za-z]+|.)", tex[i:], re.S)
            if not m:
                break  # a space at the end ("\\ ") whose own space was trimmed away
            name = m.group(1)
            i += m.end()
            if name == "\\":
                out.append(("op", ";"))
                continue
            if name in ("text", "mathrm", "operatorname", "mathit", "textrm", "mbox"):
                m = re.match(r"\s*\*?\{([^{}]*)\}", tex[i:])
                word = m.group(1).strip() if m else ""
                i += m.end() if m else 0
                if word.lower() in AND_WORDS:
                    out.append(("op", ";"))
                elif word in FUNCS or word in st.NAMES or word in grids.OF_ONE or word in ("pi", "sqrt"):
                    out.append(("cmd", word))
                elif word in ("d", "e", "i"):
                    out.append(("let", word))
                elif word in COMMANDS:
                    raise CalcError("Write %s(…) on its own line." % word)
                elif word:
                    raise CalcError("Leave out “%s”. This calculator takes only numbers and letters." % word[:20])
                continue
            if name in ("begin", "end"):
                m = re.match(r"\s*\{([a-z]+)\*?\}(?:\{[a-z|]*\})?", tex[i:])
                if not m or m.group(1) not in ("cases", "aligned", "array"):
                    raise CalcError("The calculator can’t read this table yet.")
                i += m.end()
                continue
            if name in SKIP:
                m = name in ("left", "right") and re.match(r"\s*\|", tex[i:])
                if m:
                    out.append(("op", Bar("|")))
                    out[-1][1].side = 1 if name == "left" else -1
                    i += m.end()
                    continue
                if name in ("left", "right") and re.match(r"\s*\.", tex[i:]):
                    raise CalcError("One side of these brackets is missing.")
                continue
            name = "times" if name == "times" and crossed else SAME.get(name, name)
            if name == "%":
                out.append(("op", "%"))
            elif name in "()|/{}":
                out.append(("op", {"{": "(", "}": ")"}.get(name, name)))
            else:
                out.append(("cmd", name))
            continue
        i += 1
        if ch in CHARS:
            v = CHARS[ch]
            out.append(("op", v) if v in "/-" else ("cmd", v))
        elif ch == "&":
            continue
        elif ch in "{}":
            out.append(("open" if ch == "{" else "close", ch))
        elif ch.isalpha() or "\ue000" <= ch <= "\ue0ff":
            word = next((w for w in WORDS if tex.startswith(w, i - 1)), None)
            if word:
                out.append(("cmd", word))
                i += len(word) - 1
            else:
                out.append(("let", ch))
        elif ch == "*":
            out.append(("cmd", "cdot"))
        elif ch == ":" and tex[i:i + 1] == "=":
            out.append(("op", ":="))
            i += 1
        elif ch == "°":
            out.append(("op", "°"))
        elif ch in "+-/:^_=<>()[]|!',;%":
            out.append(("op", "/" if ch == ":" else ch))
        elif ch == "." and re.search(r"\d$", tex[: i - 1]) and not re.match(r"\s*\d", tex[i:]):
            raise CalcError("A digit is missing after “.”.")
        else:
            raise CalcError("The calculator can’t read “%s”." % ch)
    return out


RELS = {("op", "="): "=", ("op", ":="): ":=", ("op", "<"): "<", ("op", ">"): ">", ("cmd", "le"): "<=", ("cmd", "ge"): ">=", ("cmd", "ne"): "!="}
MISSING = {("op", ")"): "A “(” is missing.", ("op", "]"): "A “[” is missing.", ("op", "|"): "A “|” is missing."}
OPENERS = {("open", "{"), ("op", "("), ("op", "[")}
CLOSERS = {("close", "}"), ("op", ")"), ("op", "]")}


def cut(toks, at):
    """The tokens cut at the ones that at() names, outside brackets. -> [parts], [what they were cut at]"""
    parts, found, depth = [[]], [], 0
    for t in toks:
        depth += (t in OPENERS) - (t in CLOSERS)
        if depth == 0 and at(t):
            found.append(t)
            parts.append([])
        else:
            parts[-1].append(t)
    return parts, found


def statements(toks):
    """A line -> its statements: x + y = 3, x − y = 1 is two. A comma between digits is a decimal comma, unless only
    reading it as a comma gives every statement one relation: x + 2y = 3,2x − y = 1."""
    parts, _ = cut(toks, lambda t: t in (("op", ","), ("op", ";"), ("cmd", "land")))
    parts = [p for p in parts if p]
    out = []
    for p in parts:
        rels = [k for k, t in enumerate(p) if t in RELS]
        if len(rels) == 2 and p[rels[0]] == p[rels[1]] == ("op", "="):
            between = [k for k in range(rels[0] + 1, rels[1]) if p[k][0] == "num" and "," in p[k][1]]
            if len(between) == 1:
                k = between[0]
                a, b = p[k][1].split(",")
                out += [p[:k] + [("num", a)], [("num", b)] + p[k + 1:]]
                continue
        out.append(p)
    return out


# ---------------------------------------------------------------- reading an expression

PLUS_MINUS = "Write ± as two lines, one with + and one with −."
PREFER = ["x", "y", "z", "t"]
by_choice = lambda names: sorted(names, key=lambda n: (PREFER.index(n) if n in PREFER else 9, n))


def sym(name):
    return sp.Symbol(name, real=True)


class Env:
    """What the rows above have said: letters with a value, functions."""

    def __init__(self):
        self.values = {}
        self.funcs = {}
        self.many = {}  # functions of more than one variable: (their variables, the body)
        self.forms = {}  # the same functions in the letters they were written with, g too: what a result is said in
        self.coming = set()  # the letters that a later line sets
        self.units_now = []  # the units the line is written in
        self.seen = None  # the function that this line came to: (its tokens, its variables, what it is)
        self.bare = {}  # letters given as a number alone, α = 30
        self.comma = False
        self.vectors = False  # physics: \vec{i} and (3; 4) are vectors
        self.grids = {}  # letters that are a matrix or a phasor (grids.py)
        self.errors = []  # one for each ± so far
        self.pairs = []  # a vector was written as (3; 4): so are the results
        self.spoilt = {}  # a name that a line above sets anew in a way that can't be read: what is said of it
        self.written = {}  # a name that a line above only writes, m = 5 kg: the line. With := it would have that value
        self.needs = {}  # a name that := could not set because such a name was needed: those names, as in the text
        self.typed = {}  # the units that a letter's value was written with
        self.wrote = {}  # the value itself, as (its number, its unit)
        self.angles = set()  # the names above that are angles in degrees
        self.decimals = set()  # the names above that were given with decimals: what is worked out with them has decimals too

    def by(self, name):
        env = self.bound(name)
        env.over = self.over | {name}
        return env

    def bound(self, *names):
        """the same without these letters: they are the variable of an integral, a limit or a sum"""
        env = Env()
        env.values = {k: v for k, v in self.values.items() if k not in names}
        env.funcs, env.many, env.forms = self.funcs, self.many, self.forms
        env.grids = {k: v for k, v in self.grids.items() if k not in names}
        env.decimals, env.angles = self.decimals, self.angles
        env.coming = self.coming
        env.typed, env.wrote, env.spoilt, env.written, env.needs = self.typed, self.wrote, self.spoilt, self.written, self.needs
        env.bare, env.comma = self.bare, self.comma
        env.vectors, env.pairs, env.errors = self.vectors, self.pairs, self.errors
        env.equals = self.equals
        env.taken = getattr(self, "taken", frozenset()) | set(names)
        env.late = self.late - set(names)
        env.over, env.signs, env.light = self.over, self.signs, self.light
        return env

    taken = frozenset()
    over = frozenset()  # those of them that something is worked out by: the x of d/dx, ∫ … dx
    signs = False  # g stays g
    equals = False  # "=" gives a value too, as ":=": for results that were taken before 2027 (nextCalc in public/app.js)
    asking = False  # which unit would fit: a sum that does not is looked at, not refused
    light = frozenset()  # the names that an answer worked out with a c that nobody set: the speed of light, which is then said
    late = frozenset()  # letters that stay letters although they have a value: the body of a function


def filled(env, body, *but):
    """F(x) := -k x with the values that the letters have now: also one that came or changed after F"""
    for _ in range(6):
        now = {s: env.values[str(s)] for s in body.free_symbols if str(s) not in but and str(s) in env.values}
        if not now:
            break
        body = body.subs(now, simultaneous=True)
    return body


class Reader:
    """One expression. facts: what was noticed on the way (decimals, +C, a value found with numbers only ...)."""

    def __init__(self, toks, env, facts):
        self.t, self.k, self.env, self.f = toks, 0, env, facts

    def noted(self, name):
        if name in self.env.decimals:
            self.f["decimal"] = True

    # ---- small steps
    def peek(self, ahead=0):
        return self.t[self.k + ahead] if self.k + ahead < len(self.t) else (None, None)

    def take(self):
        t = self.peek()
        self.k += 1
        return t

    def at(self, kind, value=None):
        t = self.peek()
        return t[0] == kind and (value is None or t[1] == value)

    def eat(self, kind, value=None):
        if self.at(kind, value):
            self.k += 1
            return True
        return False

    def did(self, n=1):
        self.f["steps"] = self.f.get("steps", 0) + n
        if n > 1:
            self.f["worked"] = True  # a derivative, an integral, a function of the rows above: its result is always shown

    def group(self):
        """the tokens of the {…} here, or of the single token that stands for one"""
        if not self.eat("open"):
            t = self.take()
            if t[0] in ("num", "let") or t == ("cmd", "pi") or t == ("cmd", "infty"):
                if t[0] == "num" and len(t[1]) > 1:  # x^12 is x^1 2 in LaTeX, and the box always writes braces
                    self.k -= 1
                    self.t = self.t[:self.k] + [("num", t[1][0]), ("num", t[1][1:])] + self.t[self.k + 1:]
                    return [self.take()]
                return [t]
            raise CalcError(self.lacks(self.k - 1))
        depth, start = 1, self.k
        while depth:
            t = self.take()
            if t[0] is None:
                raise CalcError("A “)” is missing.")
            depth += (t[0] == "open") - (t[0] == "close")
        return self.t[start:self.k - 1]

    def inner(self, toks, env=None, empty="These brackets are empty."):
        if not toks:
            raise CalcError(empty)
        r = Reader(toks, env or self.env, self.f)
        v = r.expr()
        r.end()
        return v

    def end(self):
        t = self.peek()
        if t[0] is not None:
            raise CalcError(MISSING.get(t) or "“%s” can’t stand here." % shown(t))

    def lacks(self, k):
        """what is missing at the token k, where a value was needed"""
        before = self.t[k - 1] if 0 < k <= len(self.t) else (None, None)
        now = self.t[k] if k < len(self.t) else (None, None)
        if before == ("op", "^"):
            return "The power is empty."
        if now in CLOSERS and before[0] is None:
            return MISSING[now]
        if now[0] is None or now in CLOSERS:
            return "Write something after “%s”." % shown(before) if before[0] else "The line is empty."
        if before[0] is None or before in OPENERS:
            return "Write something before “%s”." % shown(now)
        return "Something is missing between “%s” and “%s”." % (shown(before), shown(now))

    def ends_at(self, k):
        """the place behind the bracket that opened before k"""
        self.k = k
        self.upto(")")
        return self.k

    def upto(self, close):
        """the tokens up to the bracket that closes this one"""
        depth, start = 1, self.k
        opens = {")": "(", "]": "["}[close]
        while depth:
            t = self.take()
            if t[0] is None:
                raise CalcError("A “%s” is missing." % close)
            depth += (t == ("op", opens)) - (t == ("op", close))
        return self.t[start:self.k - 1]

    # ---- sums and products
    def expr(self):
        sign = 1
        while self.at("op", "+") or self.at("op", "-"):
            if self.take()[1] == "-":
                sign = -sign
        self.loose = None  # the letter of a d/dx, a limit or a sum whose end is not marked by brackets
        total = sign * self.term()
        while self.at("op", "+") or self.at("op", "-"):
            sign = 1 if self.take()[1] == "+" else -1
            loose = self.loose
            v = self.term()
            if loose and loose in {str(s) for s in v.free_symbols}:
                raise CalcError("Put brackets around everything after the d/dx, lim or ∑.")
            self.did()
            total = total + sign * v
        if self.at("cmd", "pm") or self.at("cmd", "mp"):
            if not self.env.vectors or self.take()[1] == "mp":
                raise CalcError(PLUS_MINUS)
            total = total + self.error(total) * sym(un.ERRORS[len(self.env.errors) - 1])
        return bounded(total)

    def error(self, value):
        by = self.term()
        if has_error(by) or has_error(value) or is_vector(value):
            raise CalcError("Write ± after a number, as in 2.10 m ± 0.05 m.")
        if {str(x) for x in by.free_symbols | value.free_symbols} - un.LETTERS:
            raise CalcError(PLUS_MINUS)
        if amount(by)[1] != amount(value)[1]:
            raise CalcError("The error needs the same unit as the value.")
        if len(self.env.errors) >= len(un.ERRORS):
            raise CalcError("There are too many ± here.")
        self.env.errors.append(True)
        self.f["decimal"] = True
        return by

    def starts(self):
        k, v = self.peek()
        if k in ("num", "let", "open"):
            return True
        if k == "op":
            # 2|x|: a bar that says it opens, or the only pair there is
            return v in ("(", "[") or v == "|" and (side(v) > 0 or not side(v) and self.t.count(("op", "|")) == 2)
        return k == "cmd" and (v in FUNCS or v in st.NAMES or v in GREEK or v in ("pi", "infty", "frac", "sqrt", "int", "lim", "sum", "prod", "binom", "pieces"))

    def term(self):
        v = self.signed()
        while True:
            if self.at("cmd", "cdot") or self.at("cmd", "times"):
                sign = self.take()[1]
                b = self.signed()
                v = between(v, b, sign) if is_vector(v) and is_vector(b) else times(v, b)
                self.did()
            elif self.eat("op", "/"):
                b = self.amount_under() if self.env.vectors and v.free_symbols & UNIT_LETTERS else None
                v = self.over(v, self.signed() if b is None else b)
                self.did()
            elif self.starts():
                if self.at("num") and self.t[self.k - 1][0] == "num":
                    raise CalcError("Put a sign between these two numbers.")
                v = times(v, self.power())
                self.did()
            else:
                return v

    def amount_under(self):
        """12V/3Ω, written on one line: the unit right behind the number belongs to it, 3 Ω"""
        is_unit = lambda t: t[0] == "let" and t[1] in un.VALUE and t[1] not in un.FIXED
        if not (self.at("num") and is_unit(self.peek(1))):
            return None
        v = self.power()
        while is_unit(self.peek()):
            v = times(v, self.power())
            self.did()
        if self.at("op", "/") and is_unit(self.peek(1)):  # 6m/2m/s
            raise CalcError("Put brackets around what you divide by.")
        return v

    def signed(self):
        if self.eat("op", "-"):
            return -self.signed()
        if self.eat("op", "+"):
            return self.signed()
        return self.power()

    def over(self, a, b):
        if b == 0:
            raise CalcError("You can’t divide by zero.")
        if is_vector(b):
            raise CalcError("You can’t divide by a vector.")
        if b.free_symbols:
            self.f.setdefault("under", []).append(b)
        return times(a, 1 / b)

    # ---- powers and what stands after a value
    def power(self):
        v = self.atom()
        while True:
            if self.eat("op", "^"):
                g = self.group()
                if g in ([("cmd", "circ")], [("op", "°")]):
                    v = v * pi / 180
                    continue
                n = self.inner(g, empty="The power is empty.")
                if self.at("op", "^"):
                    raise CalcError("Put brackets around the first power.")
                v = self.raised(v, n)
                self.did()
            elif self.eat("op", "°"):
                v = v * pi / 180
            elif self.eat("op", "%"):
                v = v / 100
                self.did()
            elif self.eat("op", "!"):
                if v.is_number and not (v.is_integer and v >= 0):
                    raise CalcError("A factorial needs a whole number, 0 or more.")
                if v.is_number and v > 400:
                    raise CalcError("This number is too long to write out.")
                v = sp.factorial(v)
                self.did()
            elif self.at("op", "_"):
                raise CalcError("Only a letter can have an index, as in “v_0”.")
            else:
                return v

    def raised(self, a, n):
        if is_vector(a):
            if n == 2:
                return between(a, a, "cdot")
            raise CalcError("A vector can’t be raised to this power.")
        if a.is_Rational and n.is_Rational and a not in (0, 1, -1):
            if a == 10 and n.is_negative and self.env.vectors:
                self.f["decimal"] = True  # 5 · 10^-3 m is written as a decimal
            if abs(n) * max(int(a.p).bit_length(), int(a.q).bit_length()) > MAX_BITS:
                raise CalcError("This number is too long to write out.")
        if n.is_Integer and abs(n) > 400 and a.free_symbols:
            raise CalcError("This power is too large.")
        if a.is_Integer and a > 1 and n.free_symbols:
            self.f.setdefault("bases", set()).add(a)
        if a == 0 and n.is_number and n.is_positive is not True:
            raise CalcError("You can’t divide by zero." if n != 0 else "0 to the power 0 has no value.")
        if n.is_number and n.is_negative and a.free_symbols:
            self.f.setdefault("under", []).append(a)
        if n.is_Rational and n.q % 2 and n.q > 1 and a.is_number and a.is_negative:
            return sp.real_root(a, n.q) ** n.p
        return a ** n

    # ---- one value
    def atom(self):
        k, v = self.take()
        if k == "num":
            if not re.fullmatch(r"\d+", v):
                self.f["decimal"] = True
                if "," in v:
                    self.f["comma"] = True
            return sp.Rational(v.replace(",", "."))
        if k == "let":
            return self.letter(v)
        if k == "open":
            self.k -= 1
            return self.inner(self.group())
        if k == "op" and v in "([":
            toks = self.upto(")" if v == "(" else "]")
            if self.env.vectors and v == "(":
                parts, marks = cut(toks, lambda t: t in (("op", ";"), ("op", ",")))
                if marks:
                    if len(parts) > 3:
                        raise CalcError("A vector needs two or three parts.")
                    self.env.pairs.append(True)
                    return sum((times(self.inner(p), axis) for p, axis in zip(parts, AXES)), S.Zero)
            return self.inner(toks)
        if k == "op" and v == "|":
            return self.bars()
        if k == "cmd":
            if v in GREEK:
                return self.letter("\\" + v)
            if v == "pi":
                return pi
            if v == "infty":
                return oo
            if v == "frac":
                return self.frac()
            if v == "sqrt":
                n = 2
                if self.eat("op", "["):
                    n = self.inner(self.upto("]"), empty="The root is empty.")
                    if not (n.is_Integer and n >= 2):
                        raise CalcError("The small number of a root has to be a whole number, 2 or more.")
                x = self.inner(self.group() if self.at("open") or not self.at("op", "(") else (self.take(), self.upto(")"))[1], empty="The root is empty.")
                self.did()
                if n % 2 and x.is_number and x.is_negative:
                    return -((-x) ** sp.Rational(1, n))
                if not n % 2 and x.free_symbols:
                    self.f.setdefault("least", []).append(x)
                return x ** sp.Rational(1, n)
            if v == "binom":
                a, b = self.inner(self.group()), self.inner(self.group())
                self.did()
                if a.is_number and abs(a) > 2000:
                    raise CalcError("This number is too long to write out.")
                return sp.binomial(a, b)
            if v in FUNCS:
                return self.function(v)
            if v in st.NAMES:
                return self.statistic(v)
            if v == "int":
                return self.integral()
            if v == "pieces":
                return pieces.read(self)
            if v == "lim":
                return self.limit()
            if v in ("sum", "prod"):
                return self.series(v)
            if v == "circ":
                raise CalcError(self.lacks(self.k - 1))
            if v in ("pm", "mp"):
                raise CalcError(PLUS_MINUS)
            if v == "lor":
                raise CalcError("Write each of them on its own line.")
        if k is None:
            raise CalcError(self.lacks(self.k - 1))
        raise CalcError(self.lacks(self.k - 1) if k != "cmd" or v in ("cdot", "to", "land", "le", "ge", "ne", "pm", "mp") else "The calculator can’t read “%s” yet." % shown((k, v)))

    def bars(self):
        """|…|: the bar that closes is the next one that stands after a value"""
        depth, start = 0, self.k
        while self.k < len(self.t):
            t = self.take()
            depth += (t in OPENERS or side(t[1]) > 0) - (t in CLOSERS)
            if side(t[1]) < 0 and depth:
                depth -= 1
            elif depth == 0 and t == ("op", "|") and self.k - 1 > start and (side(t[1]) < 0 or self.t[self.k - 2][0] in ("num", "let", "close") or self.t[self.k - 2] in CLOSERS or self.t[self.k - 2] in (("op", "|"), ("cmd", "pi"), ("op", "!"))):
                self.did()
                v = self.inner(self.t[start:self.k - 1])
                return length(v) if is_vector(v) else sp.Abs(v)
        raise CalcError("A “|” is missing.")

    def shadowed(self, name, call):
        """d/dx (x(t)): x is the variable here and also a function. Never read as x times t."""
        env = self.env
        if call:
            depth, k = 0, self.k
            while k < len(self.t):
                depth += (self.t[k] == ("op", "(")) - (self.t[k] == ("op", ")"))
                if not depth:
                    break
                k += 1
            inside = self.t[self.k + 1:k]
            if ("let", name) in inside:  # x(x + 1) is a product
                return
        if name in env.funcs:
            var = plain(env.funcs[name][0])
            raise CalcError("%s is the function %s(%s) here. Its variable is %s, not %s." % (plain(name), plain(name), var, var, plain(name)))
        if name in env.many:
            raise CalcError("%s is a function here, so it can’t be the variable." % plain(name))
        if call and name in env.over and name != "t" and inside == [("let", "t")]:
            raise CalcError("%s isn’t set yet. Write it on a line above: %s(%s) := …" % (plain(name), plain(name), "t"))

    def letter(self, name):
        if self.eat("op", "_"):
            g = self.group()
            name += index_text(g)
        primes = 0
        while self.eat("op", "'"):
            primes += 1
        if primes and self.at("op", "^"):
            raise CalcError("Put brackets around what is raised to a power.")
        env = self.env
        call = self.at("op", "(")
        if name in env.taken and (call or primes):
            self.shadowed(name, call)
        # x' that was set itself is what it was set to: the nearest one, x'' of an x' is its derivative
        for k in range(primes, 0, -1) if name not in env.taken else ():
            if name + "'" * k in env.funcs:
                name, primes = name + "'" * k, primes - k
                break
            if k == primes and name + "'" * k in env.values:
                name, primes = name + "'" * k, 0
                break
        if name in env.many and name not in env.taken and not primes:
            return self.of_many(name, call)
        if name in env.funcs and name not in env.taken:
            if not primes and self.at("op", "^") and (g := self.power_of()):  # f²(3) is (f(3))², as sin² is
                return self.raised(self.applied(name), g)
            call = self.at("op", "(")
            var, body = env.funcs[name]
            body = self.filled(body, var)
            self.noted(name)
            if not call:
                raise CalcError("Write %s with its variable, as in %s(%s)." % (plain(name), plain(name), plain(var)))
            self.take()
            arg = self.inner(self.upto(")"))
            self.did(2)
            self.f.setdefault("used", []).append(name)
            if primes:
                body = pieces.derive(body, sym(var), primes)
            if var == "t" and arg.is_number and env.vectors:
                arg = self.moment(body, arg)
            v = pieces.put(body, sym(var), arg)
            if primes and v is S.NaN:
                raise CalcError("The function has no derivative there.")
            if v.has(S.NaN, S.ComplexInfinity):
                raise CalcError("%s has no value at that point." % plain(name))
            return v
        if call and name == "D" and "D" not in env.values and not primes:
            self.take()
            toks = self.upto(")")
            x = self.inner(toks, env)
            left = by_choice({str(s) for s in x.free_symbols})
            if len(left) > 1 and left[0] != "x":
                raise CalcError("Write d/dx instead of D: there is more than one letter.")
            self.did(2)
            return pieces.derive(x, sym(left[0])) if left else S.Zero
        # v(t), and v(2): nobody multiplies by the time in brackets
        of_t = call and (self.t[self.k + 1:self.k + 3] == [("let", "t"), ("op", ")")] or name == "v" and [t[0] for t in self.t[self.k + 1:self.k + 2]] == ["num"] and self.t[self.k + 2:self.k + 3] == [("op", ")")])
        if primes or ((of_t or call and name in ("f", "g", "h", "F", "G", "H")) and name not in env.values and name not in env.taken):
            raise CalcError("%s isn’t set yet. Write it on a line above: %s(%s) := …" % (plain(name), plain(name), "t" if of_t or env.vectors else "x"))
        if name in env.grids:
            raise CalcError("%s is a matrix or a phasor, which can’t stand here." % un.back(plain(name)))
        if name in env.values:
            self.f["worked"] = True
            self.noted(name)
            self.f.setdefault("used", []).append(name)
            if name in env.late:
                return sym(name)
            v = self.filled(env.values[name], name)
            # y := 2x + 1, and y(2): the one letter in it is meant
            of = [x for x in v.free_symbols if str(x) not in un.LETTERS] if call else []
            if of:
                if len(of) > 1:
                    raise CalcError("%s is not a function. Write %s(%s) := …" % (plain(name), plain(name), plain(by_choice(map(str, of))[0])))
                self.take()
                v = pieces.settle(v.subs(of[0], self.inner(self.upto(")"))))
                if v.has(S.NaN, S.ComplexInfinity):
                    raise CalcError("%s has no value at that point." % plain(name))
            return v
        if name in un.AXES and env.vectors:
            return sym(name)
        # x_2(4 s), and x_2(t_1), before there is an x_2(t)
        if call and env.vectors and re.fullmatch(r"[xyzfFGHEsh](_.+)?", name) and re.fullmatch(r"(?:num|let)*", "".join(t[0] for t in self.t[self.k + 1:self.k + 1 + next((n for n, t in enumerate(self.t[self.k + 1:]) if t == ("op", ")")), 0)] if t[1] not in "_{}")) and ("let", name) not in self.t[self.k + 1:]:
            raise CalcError("%s isn’t set yet. Write it on a line above: %s(%s) := …" % (plain(name), plain(name), "t"))
        if call and name in un.OWN and name not in env.taken:  # F(2) without an F(x): farads times two is never meant
            raise CalcError("%s isn’t set yet. Write it on a line above: %s(%s) := …" % (plain(name), plain(name), "t" if env.vectors else "x"))
        # in the text g can be anything, and is gravity until it is given a value
        if name == "g" and env.vectors and name not in env.taken:
            name = un.CHAR["const g"]
        if name in env.spoilt and name not in env.taken:  # never as if it were a letter without a value
            raise CalcError(env.spoilt[name])
        if name in un.VALUE:
            if self.env.signs and name in un.FIXED:
                return sym(name)
            if name in un.FIXED and un.FIXED[name] != "c":
                self.f["decimal"] = True
            return un.VALUE[name]
        if name not in env.taken:
            if name == "e":
                return E
            if name == "i":
                return I
        return sym(name)

    def power_of(self):
        """the whole number of f^2(3), which is left behind, or None"""
        at = self.k
        self.take()
        g = self.group()
        if len(g) == 1 and g[0][0] == "num" and g[0][1].isdigit() and self.at("op", "("):
            return sp.Integer(g[0][1])
        self.k = at
        return None

    def applied(self, name):
        toks = self.upto_here()
        return self.inner([*name_tokens(name), *toks])

    def upto_here(self):
        start = self.k
        self.take()
        self.upto(")")
        return self.t[start:self.k]

    def filled(self, body, *but):
        for s in body.free_symbols:
            if str(s) in self.env.values and str(s) not in but:
                self.noted(str(s))
        return filled(self.env, body, *but, *self.env.late)

    def of_many(self, name, call):
        """E(2 kg; 3 m/s) of an E(m; v)"""
        names, body = self.env.many[name]
        said = "%s(%s)" % (plain(name), "; ".join(map(plain, names)))
        if not call:
            raise CalcError("Write %s with its variables, as in %s." % (plain(name), said))
        self.take()
        toks = self.upto(")")
        parts, _ = cut(toks, lambda t: t == ("op", ";"))
        if len(parts) == 1:
            parts, _ = cut(toks, lambda t: t == ("op", ","))
        if len(parts) < len(names):  # f(2,3) of two: no decimal comma
            flat = []
            for t in toks:
                for j, n in enumerate(t[1].split(",") if t[0] == "num" else ()):
                    flat += [("op", ",")] * (j > 0) + [("num", n)]
                if t[0] != "num":
                    flat.append(t)
            loose, _ = cut(flat, lambda t: t == ("op", ","))
            if len(loose) == len(names):
                parts = loose
        if len(parts) != len(names) or not all(parts):
            raise CalcError("%s needs %s values, as in %s." % (plain(name), len(names), said))
        self.noted(name)
        self.did(2)
        self.f.setdefault("used", []).append(name)
        v = pieces.settle(self.filled(body, *names).subs({sym(n): self.inner(p) for n, p in zip(names, parts)}, simultaneous=True))
        if v.has(S.NaN, S.ComplexInfinity):
            raise CalcError("%s has no value at that point." % plain(name))
        return v

    def moment(self, body, arg):
        """x(2.20) of an x that needs a time: seconds, and it is said. A function whose units fit without stays as it is."""
        fits = lambda x: x == 0 or un.measured(x) not in (None, "scale")
        time = sym(un.BASE["s"])
        def there(a):
            try:
                return pieces.settle(body.subs(sym("t"), a))
            except CalcError:
                return time + 1  # its borders are of another kind

        plainly_, timed = there(arg), there(arg * time)
        if not body.has(time) or fits(plainly_) and not (body.is_Mul or body.is_Pow or body.is_Symbol) or not fits(timed):
            return arg
        n = "".join(t[1] for t in self.t[max(0, self.k - 3):self.k - 1] if t[0] == "num" or t == ("op", "-"))
        self.f["moment"] = n or str(sp.N(arg, 3))
        return arg * time

    def statistic(self, name):
        """mean(2; 3), nCr(10; 3) …: what they work out is in stats.py"""
        if not self.eat("op", "("):
            raise CalcError("Write it as %s." % st.SHOWN[name])
        apart = lambda toks: [p for p in cut(toks, lambda t: t in (("op", ";"), ("op", ",")))[0]]
        args = []
        for p in apart(self.upto(")")):
            # a list in brackets of its own: the values, and how many of each
            inside = p[1:-1] if len(p) > 2 and p[0] in (("op", "("), ("op", "[")) and p[-1] in CLOSERS else []
            args.append([self.inner(q) for q in apart(inside)] if len(apart(inside)) > 1 else self.inner(p))
        self.did(2)
        # the mean is a sum, which a ± and a vector go through; the others need plain numbers
        flat = [x for a in args for x in (a if isinstance(a, list) else [a])]
        if name != "mean" and any(is_vector(x) for x in flat):
            raise CalcError("%s needs a number, not a vector." % name)
        if name != "mean" and any(has_error(x) for x in flat):
            raise CalcError("%s doesn’t work with ±." % name)
        return st.work(name, args, self.f, CalcError)

    def function(self, name):
        n = None
        base = None
        if self.eat("op", "_"):
            if name != "log":
                raise CalcError("Only log has a base.")
            base = self.inner(self.group(), empty="The base of the logarithm is empty.")
        if self.eat("op", "^"):
            n = self.inner(self.group(), empty="The power is empty.")
        if self.at("op", "("):
            self.take()
            x = self.inner(self.upto(")"))
        elif self.at("op", "|"):
            self.take()
            x = self.bars()
        else:
            # sin 2x, ln x: letters and numbers side by side, up to a sign, a bracket or another function
            if not self.starts():
                raise CalcError("Write something after “%s”." % name)
            x = self.power()
            while self.starts() and not self.at("op") and not (self.at("cmd") and (self.peek()[1] in FUNCS or self.peek()[1] in ("int", "lim", "sum", "prod"))):
                x = times(x, self.power())
                self.did()
        self.did()
        if is_vector(x):
            raise CalcError("%s needs a number, not a vector." % name)
        if name in ("log", "lg", "ln"):
            b = base if base is not None else (sp.Integer(10) if name != "ln" else E)
            if x.is_number and x.is_real and not x.is_positive:
                raise CalcError("You can only take the logarithm of a positive number.")
            if b.is_number and (not b.is_real or not b.is_positive or b == 1):
                raise CalcError("The base of a logarithm has to be positive, and not 1.")
            if b != E:
                self.f.setdefault("bases", set()).add(b)
            if x.free_symbols:
                self.f.setdefault("above", []).append(x)
            v = sp.log(x, b) if b != E else sp.log(x)
        elif n == -1:
            if name not in INVERSE:
                raise CalcError("Write the inverse with its own name, as in arcsin(x).")
            return self.real(INVERSE[name](x), x)
        else:
            v = self.real(FUNCS[name](x), x)
        if v.has(S.ComplexInfinity, S.NaN):
            raise CalcError("%s has no value at that point." % name)
        return self.raised(v, n) if n is not None else v

    def real(self, v, x):
        if x.is_number and x.is_real and isinstance(v, (sp.asin, sp.acos)) and v.is_real is False:
            raise CalcError("arcsin and arccos take numbers from −1 to 1.")
        return v

    # ---- \frac, also as d/dx
    def frac(self):
        a, b = self.group(), self.group()
        d = ("let", "d")
        if a and a[0] == d and b and b[0] == d and len(b) >= 2 and b[1][0] in ("let", "cmd"):
            var, rest = letter_of(b[1:])
            order = 1
            if rest[:1] == [("op", "^")]:
                order = whole(rest[1:])
                rest = []
            top = a[1:]
            if top[:1] == [("op", "^")]:
                r = Reader(top[1:], self.env, self.f)
                if whole(r.group()) != order:
                    raise CalcError("The two small numbers of the derivative have to be the same, as in d²/dx².")
                top = r.t[r.k:]
            if not rest and order:
                env = self.env.by(var)
                if top:
                    x = self.inner(top, env)
                else:
                    r = Reader(self.t[self.k:], env, self.f)
                    if not (r.starts() or r.at("op", "|")):
                        raise CalcError("Write what to differentiate after d/d%s." % plain(var))
                    x = r.term()
                    self.k += r.k
                    self.loose = var
                self.did(2)
                # by t where only x stands: 0 is right, and mostly not what was meant
                if x.free_symbols and sym(var) not in x.free_symbols:
                    self.f["without"] = plain(var)
                return pieces.derive(x, sym(var), order)
        self.did()
        return self.over(self.inner(a, empty="The top of the fraction is empty."), self.inner(b, empty="The bottom of the fraction is empty."))

    # ---- integrals, limits, sums
    def limits(self):
        lo = hi = None
        while self.at("op", "_") or self.at("op", "^"):
            if self.take()[1] == "_":
                lo = self.group()
            else:
                hi = self.group()
        return lo or None, hi or None  # the formula box writes an integral without ends as \int_{ }^{ }

    def integral(self):
        lo, hi = self.limits()
        # the dx that belongs to this ∫
        depth, nest, k = 0, 1, self.k
        while k < len(self.t):
            t = self.t[k]
            depth += (t in OPENERS) - (t in CLOSERS)
            if depth < 0:
                break
            if depth == 0 and t == ("cmd", "int"):
                nest += 1
            elif depth == 0 and t == ("let", "d") and k + 1 < len(self.t) and (self.t[k + 1][0] == "let" or self.t[k + 1][1] in GREEK):
                nest -= 1
                if not nest:
                    break
            k += 1
        else:
            k = -1
        if k < 0 or nest:
            raise CalcError("Write dx at the end of the integral.")
        body = self.t[self.k:k]
        var, rest = letter_of(self.t[k + 1:])
        self.k = len(self.t) - len(rest)
        x = sym(var)
        fx = self.inner(body, self.env.by(var)) if body else S.One
        self.did(2)
        if (lo is None) != (hi is None):
            raise CalcError("One limit of the integral is empty.")
        if pieces.has(fx):
            self.f["plus_c"] = lo is None or self.f.get("plus_c", False)

            def one(f, a, b):
                if a is not None:
                    return self.definite(f, x, a, b)
                out = absolute_logs(sp.integrate(f, x), f, x)
                if out.has(sp.Integral, sp.Piecewise):
                    raise CalcError("No exact integral was found for this.")
                return out

            return pieces.total(fx, x, one) if lo is None else pieces.integral(fx, x, self.inner(lo), self.inner(hi), one)
        if lo is None:
            out = sp.integrate(fx, x)
            if out.has(sp.Integral):
                raise CalcError("No exact integral was found for this.")
            out = absolute_logs(out, fx, x)
            if not same_value(sp.diff(out, x), fx):
                raise CalcError("No exact integral was found for this.")
            self.f["plus_c"] = True
            return out
        return self.definite(fx, x, self.inner(lo), self.inner(hi))

    def definite(self, fx, x, a, b):
        if fx.has(sym(un.ZERO)) and sp.simplify(sp.expand(fx).coeff(sym(un.ZERO), 1) - un.ZERO_C * sym(un.BASE["K"])) == 0:
            self.f["kelvins"] = True  # what adds up temperatures over a time has them on the absolute scale
        plain_ = without_units(fx, x, a, b, self.env.asking)
        if plain_:
            fx, a, b, unit = plain_
            return self.definite_of(fx, x, a, b) * unit
        return self.definite_of(fx, x, a, b)

    def definite_of(self, fx, x, a, b):
        numbers = a.is_number and b.is_number and fx.free_symbols <= {x}
        near = quad(fx, x, a, b) if numbers else None
        if near is None and numbers and a.is_finite and b.is_finite and breaks(fx, x, a, b):
            raise CalcError("The function has no value at some point between the limits.")
        if near is not None and self.env.vectors and fx.has(sp.exp) and fx.has(sp.sin, sp.cos):  # a damped swing: SymPy needs seconds
            self.f["numeric"] = True
            return sp.Float(near, 15)
        try:
            out = sp.integrate(fx, (x, a, b))
        except (sc.Timeout, MemoryError):
            raise
        except Exception:
            out = None
        if out is not None and (out.has(sp.Integral, S.NaN) or (near is not None and not close(value(out), near))):
            out = None
        if out is None:
            if near is None:
                raise CalcError("No exact integral was found for this.")
            self.f["numeric"] = True
            return sp.Float(near, 15)
        if not numbers and out.has(sp.Piecewise):
            raise CalcError("The answer depends on the letters. Give them values first.")
        return out

    def limit(self):
        lo, hi = self.limits()
        parts = cut(lo or [], lambda t: t == ("cmd", "to"))[0]
        if hi or len(parts) != 2:
            raise CalcError("Write under lim where the variable goes, as in x → 0.")
        var, rest = letter_of(parts[0])
        if rest:
            raise CalcError("Write under lim where the variable goes, as in x → 0.")
        side = "+-"
        p = parts[1]
        if len(p) >= 2 and p[-2] == ("op", "^") and p[-1] in (("op", "+"), ("op", "-")):
            side, p = p[-1][1], p[:-2]
        elif len(p) >= 4 and p[-4] == ("op", "^") and p[-2] in (("op", "+"), ("op", "-")):
            side, p = p[-2][1], p[:-4]
        to = self.inner(p)
        r = Reader(self.t[self.k:], self.env.by(var), self.f)
        fx = r.term()
        self.k += r.k
        self.loose = var
        self.did(2)
        x = sym(var)
        if to in (oo, -oo) or side != "+-":
            out = sp.limit(fx, x, to, "-" if to in (oo, -oo) else side)
        else:
            left, right = sp.limit(fx, x, to, "-"), sp.limit(fx, x, to, "+")
            if left != right and sp.simplify(left - right) != 0:
                raise CalcError("There is no limit: from the left it is %s and from the right %s." % (say(left), say(right)))
            out = right
        if out.has(sp.Limit, S.NaN, sp.AccumBounds, sp.zoo):
            raise CalcError("No limit was found.")
        return out

    def series(self, name):
        lo, hi = self.limits()
        parts = cut(lo or [], lambda t: t == ("op", "="))[0]
        if not hi or len(parts) != 2:
            raise CalcError("Write where the sum begins and ends, as in k = 1 and n.")
        var, rest = letter_of(parts[0])
        if rest:
            raise CalcError("Write where the sum begins and ends, as in k = 1 and n.")
        a, b = self.inner(parts[1]), self.inner(hi)
        r = Reader(self.t[self.k:], self.env.by(var), self.f)
        fx = r.term()
        self.k += r.k
        self.loose = var
        self.did(2)
        for end in (a, b):
            if end.is_number and end.is_finite and not end.is_integer:
                raise CalcError("A sum has to begin and end at whole numbers.")
        if a.is_number and b.is_number and b.is_finite and b - a > 5000:
            raise CalcError("This sum has too many terms.")
        k = sp.Symbol(var, integer=True)
        fx = fx.subs(sym(var), k)
        if name == "prod" and a.is_Integer and b.is_Integer:
            bounded_product(fx, k, a, b)
        out = (sp.Sum if name == "sum" else sp.Product)(fx, (k, a, b)).doit()
        if out.has(sp.Sum, sp.Product, sp.Piecewise, S.NaN):
            raise CalcError("No exact value was found for this sum.")
        return out


AXES = [sym(c) for c in un.AXES]
UNIT_LETTERS = {sym(c) for c in un.BASE.values()}
is_vector = lambda v: isinstance(v, sp.Expr) and bool(v.free_symbols & set(AXES))


ERRORS = [sym(c) for c in un.ERRORS]
has_error = lambda v: isinstance(v, sp.Expr) and bool(v.free_symbols & set(ERRORS))
sure_of = lambda v: v.subs({x: 0 for x in ERRORS if x in v.free_symbols})  # the value without its ±
ONES = {sym(c): 1 for c in un.LETTERS}


def told_error(e, facts, typed, op, lang):
    """(9.86 ± 0.28) m/s²: every error pushes the same way at worst, so they are added, each by how much it moves the result"""
    if is_vector(e):
        raise CalcError("± doesn’t work in vectors yet.")
    marks = [x for x in ERRORS if x in e.free_symbols]
    still = {x: 0 for x in marks}
    m = amount(e.subs(still))
    unit = un.best(m[1], typed)
    asked = un.written(op[5:]) if op.startswith("unit:") else None
    if asked and asked.powers == m[1]:
        unit = asked
    if m[2]:
        unit = un.Unit([("K", 1)])
    by = 0.0
    for x in marks:
        d = sp.diff(e, x).subs(still)
        if d != 0:
            by += abs(value(in_unit(amount(d), unit)))
    v = value(in_unit(m, unit)).real
    return {"rhs": "= " + error_text(v, by, unit), "ops": [], "op": "", **({"say": "The largest error: the errors are added."} if len(marks) > 1 else {})}


def error_text(v, by, unit):
    """an error has one digit, or two when it begins with 1, and the value ends where it ends"""
    if not by or not math.isfinite(by) or not math.isfinite(v):
        raise CalcError("The error could not be worked out.")
    size = math.floor(math.log10(by))
    if round(by / 10**size, 6) < 2:
        size -= 1
    by = math.ceil(round(by / 10**size, 6)) * 10.0**size  # an error is rounded up
    ten = math.floor(math.log10(max(abs(v), by)))
    ten = ten if ten > 4 or ten < -3 else 0
    digits = max(0, ten - size)
    said = r"\left(%.*f \pm %.*f\right)" % (digits, round(v / 10**size) * 10.0 ** (size - ten), digits, by / 10.0**ten)
    return said + (r" \cdot 10^{%d}" % ten if ten else "") + (r"\ " + unit.tex() if unit.parts else "")


def parts_of(v):
    """3 N i + 4 N j -> its parts along i, j and k"""
    v = sp.expand(v)
    out = [v.coeff(a, 1) for a in AXES]
    if sp.expand(v - sum(x * a for x, a in zip(out, AXES))) != 0 or any(is_vector(x) for x in out):
        raise CalcError("A vector and a number can’t be added.")
    return out


def length(v):
    # units are positive, or √ of them is written with bars
    sure = {sp.Symbol(c, real=True): sp.Symbol(c, positive=True) for c in un.LETTERS}
    return sp.sqrt(sp.factor_terms(between(v, v, "cdot").subs(sure))).subs({b: a for a, b in sure.items()})


def between(a, b, sign):
    """a · b, or a × b"""
    a, b = parts_of(a), parts_of(b)
    if sign == "cdot":
        return sum((x * y for x, y in zip(a, b)), S.Zero)
    return sum((((a[(k + 1) % 3] * b[(k + 2) % 3] - a[(k + 2) % 3] * b[(k + 1) % 3]) * AXES[k]) for k in range(3)), S.Zero)


def times(a, b):
    if is_vector(a) and is_vector(b):
        raise CalcError("Write · or × between two vectors.")
    if a in (oo, -oo, sp.zoo) and b == 0 or b in (oo, -oo, sp.zoo) and a == 0:
        raise CalcError("0 · ∞ has no value.")
    return a * b


def index_text(toks):
    if not all(t[0] in ("num", "let") or t[1] in GREEK or t[1] in FUNCS or t == ("op", ",") for t in toks):
        raise CalcError("Use only letters and numbers in an index.")
    return "_{%s}" % "".join("\\" + t[1] + " " if t[0] == "cmd" and t[1] in GREEK else t[1] for t in toks)


def letter_of(toks):
    """the letter these tokens begin with (with its lower index), and the rest"""
    if not toks or not (toks[0][0] == "let" or toks[0][1] in GREEK):
        raise CalcError("A letter is missing.")
    name = toks[0][1] if toks[0][0] == "let" else "\\" + toks[0][1]
    rest = toks[1:]
    if rest[:1] == [("op", "_")]:
        r = Reader(rest[1:], None, {})
        name += index_text(r.group())
        rest = r.t[r.k:]
    return name, rest


def named(toks):
    """the same with the primes of a derivative: x_1' of x_1'(t)"""
    name, rest = letter_of(toks)
    while rest[:1] == [("op", "'")]:
        name, rest = name + "'", rest[1:]
    return name, rest


def name_tokens(name):
    return tokens(name)


def names_in(toks):
    """every letter in these tokens, with its index"""
    return {letter_of(toks[k:])[0] for k, t in enumerate(toks) if t[0] == "let" or t[0] == "cmd" and t[1] in GREEK}


unprimed = lambda name: name.rstrip("'")


def whole(toks):
    toks = [t for t in toks if t[0] not in ("open", "close")]
    if len(toks) != 1 or toks[0][0] != "num" or not re.fullmatch(r"[1-9]", toks[0][1]):
        raise CalcError("The small number of a derivative has to be a whole number.")
    return int(toks[0][1])


plain = lambda name: re.sub(r"_\{(.*)\}", r"_\1", name).replace("\\", "")
_signs = {"pi": "π", "cdot": "·", "times": "×", "to": "→", "pm": "±", "mp": "∓", "infty": "∞", "le": "≤", "ge": "≥", "ne": "≠", "circ": "°", "sqrt": "√", "Omega": "Ω", "mu": "µ"}
# never the command: who typed max did not type \max
shown = lambda t: t[1] if t[0] != "cmd" else _signs.get(t[1]) or _greek.get("\\" + t[1]) or t[1]
say = lambda v: "∞" if v == oo else "−∞" if v == -oo else str(v).replace("-", "−")


# ---------------------------------------------------------------- numbers to compare with

def value(e):
    try:
        return complex(sp.N(e, 20))
    except Exception:
        return None


def close(a, b, eps=1e-7, least=1.0):
    """least: the size under which a difference is taken for rounding (0: only the numbers themselves count)"""
    # (a number past 1e308 is "infinite" here: nothing can be said of it, and Python 3.11, which the server runs, stops at
    # the difference of two such)
    if a is None or b is None or not (cmath.isfinite(a) and cmath.isfinite(b)):
        return False
    return abs(a - b) <= eps * max(least, abs(a), abs(b))


def alike(a, b, va, vb):
    """Two numbers that are the same but for rounding. 3 nm and 4 nm are small and not the same: where nothing was rounded
    a difference is one, however small."""
    if not close(va, vb) or close(va, vb, 1e-7, 0):
        return close(va, vb)
    d = a - b
    return d.has(sp.Float, sp.Integral, sp.Sum, sp.Product) or (off := value(d)) is None or abs(off) < 1e-60


def nothing_at(d, at):
    """Is d zero at a solution {letter: value}? It can be small and still a number (lg x = −13, 1/x² = 10²⁰): what is zero
    there is so beside its values close by."""
    y = value(d.subs(at))
    if y is None or abs(y) < 1e-60:
        return True
    at = {s: sp.sympify(v) for s, v in at.items()}
    if not any(x.has(sp.Float, sp.Integral, sp.Sum, sp.Product) for x in (d, *at.values())):  # nothing was rounded
        return False
    if all(v == 0 for v in at.values()):
        return True
    near = value(d.subs({s: v * (1 + sp.Rational(k + 1, 10 ** 6)) for k, (s, v) in enumerate(at.items())}))
    return near is None or abs(y) < 0.01 * abs(near)


def same_value(a, b, positive=False):
    """False when some numbers put in place of the letters give different values: True needs a few that agree."""
    letters = sorted((a - b).free_symbols | a.free_symbols | b.free_symbols, key=str)
    if not letters:
        return alike(a, b, value(a), value(b))
    rnd = random.Random(5)
    agree = 0
    for k in range(14):
        at = {s: sp.Rational(rnd.randint(3, 60) * (1 if positive or k % 3 else -1), 17) for s in letters}
        va, vb = value(a.subs(at)), value(b.subs(at))
        if va is None or vb is None or va != va or vb != vb or abs(va) > 1e12:
            continue
        if not alike(a.subs(at), b.subs(at), va, vb):
            return False
        agree += 1
    return agree >= 3


def breaks(fx, x, a, b):
    """does fx lose its value between a and b?"""
    try:
        bad = sp.singularities(fx, x, sp.Interval(sp.Min(a, b), sp.Max(a, b)))
        return bad != S.EmptySet
    except Exception:
        return False


def without_units(fx, x, a, b, asking=False):
    """The integral of a function of physics as one of plain numbers: (the function, its ends, the unit of the integral), or
    None. SymPy knows |v(t)| without units only, and the numbers can then be checked."""
    base = {sym(c): 1 for c in un.BASE.values()}
    if not fx.free_symbols - {x} | a.free_symbols | b.free_symbols or (fx.free_symbols - {x} | a.free_symbols | b.free_symbols) - set(base):
        return None
    ends = {un.powers_of(e) for e in (a, b) if e != 0 and e.is_finite is not False}
    if None in ends or len(ends) > 1:
        return None
    unit = lambda powers: sp.prod([s ** p for s, p in zip(base, powers)])
    for powers in ends or [tried(u)[1] for u in TRIED]:
        at = fx.subs(x, sp.Rational(7, 5) * unit(powers))
        of = un.powers_of(at)
        if of is None and ends and not asking and (fits := scales_well(at)) and fits([]) is False:
            raise CalcError(NO_FIT)
        if of is not None:
            return fx.subs(x, x * unit(powers)).subs(base), a.subs(base), b.subs(base), unit(of) * unit(powers)
    return None


def quad(fx, x, a, b):
    """the integral with numbers, or None when it can't be trusted"""
    try:
        if a.is_finite and b.is_finite and breaks(fx, x, a, b):
            return None
        g = sp.lambdify(x, fx, "mpmath")
        import mpmath as mp
        v, err = mp.quad(g, [mp.mpf(sp.N(a, 20)) if a.is_finite else (mp.inf if a == oo else -mp.inf), mp.mpf(sp.N(b, 20)) if b.is_finite else (mp.inf if b == oo else -mp.inf)], error=True)
        v = complex(v)
        return v.real if err < 1e-8 * max(1, abs(v)) and abs(v.imag) < 1e-10 else None
    except (sc.Timeout, MemoryError):
        raise
    except Exception:
        return None


def absolute_logs(out, fx, x):
    """ln|x| for the integral of 1/x, unless the function itself already needs ln x"""
    known = {l.args[0] for l in fx.atoms(sp.log)}
    return out.replace(lambda e: isinstance(e, sp.log) and x in e.free_symbols and e.args[0] not in known and not e.args[0].is_positive, lambda e: sp.log(sp.Abs(e.args[0])))


# ---------------------------------------------------------------- writing LaTeX

class LogB(sp.Function):
    """log with a base of its own, for writing only"""


class Printer(LatexPrinter):
    decimal = False
    comma = False

    def dec(self, s):
        return s.replace(".", "{,}") if self.comma else s

    def _print_Rational(self, e):
        if self.decimal and e.q != 1:
            s = terminating(e)
            if s:
                return self.dec(s)
        return super()._print_Rational(e)

    def _print_Mul(self, e):
        # 0.75x and not 3x/4, when the line has decimals
        c, rest = e.as_coeff_Mul()
        if self.decimal and c.is_Rational and c.q != 1 and rest != 1 and terminating(c):
            inside = self._print(rest)
            return "%s%s%s" % ("-" if c < 0 else "", self.dec(terminating(abs(c))), " \\left(%s\\right)" % inside if rest.is_Add else " " + inside)
        return super()._print_Mul(e)

    def _print_LogB(self, e, exp=None):
        s = r"\%s\left(%s\right)" % ("lg" if e.args[1] == 10 else r"log_{%s}" % self._print(e.args[1]), self._print(e.args[0]))
        return r"%s^{%s}" % (s, exp) if exp else s


def terminating(q, most=8):
    """a fraction as an ended decimal, "" when it goes on"""
    n = q.q
    for p in (2, 5):
        while n % p == 0:
            n //= p
    if n != 1:
        return ""
    s = decimal_text(q)
    return s if len(s.split(".")[-1]) <= most else ""


def decimal_text(q):
    bounded(q)
    from decimal import Decimal, localcontext
    with localcontext() as c:
        c.prec = 60
        s = format((Decimal(q.p) / Decimal(q.q)).normalize(), "f")
    return s


class Writer:
    def __init__(self, facts, lang):
        self.f = facts
        self.fi = lang == "fi"
        self.p = Printer({"ln_notation": True, "inv_trig_style": "full"})
        self.p.decimal = bool(facts.get("decimal"))
        self.p.comma = bool(facts.get("comma")) or (self.fi and not self.p.decimal)

    def __call__(self, e):
        bases = self.f.get("bases", set())
        for b in bases:
            lb = sp.log(b)
            e = e.replace(lambda m: m.is_Mul and m.has(1 / lb) and any(isinstance(a, sp.log) for a in m.args),
                          lambda m: _with_base(m, b, lb))
        s = self.p.doprint(e)
        # \sin{\left(x \right)} -> \sin\left(x\right)
        s = re.sub(r"\{\\left\(((?:(?!\\left|\\right).)*) \\right\)\}", r"\\left(\1\\right)", s)
        return re.sub(r"(\d) (?=\d)", r"\1 \\cdot ", s.replace(" \\right", "\\right"))

    def near(self, e, digits=6):
        """≈ in a few digits, as LaTeX; None when it is not a number that can be written so"""
        v = value(e)
        if v is None or v != v or abs(v) == float("inf"):
            return None
        def one(r):
            r = 0.0 if abs(r) < 1e-12 * abs(v) else r
            if r and not 1e-4 <= abs(r) < 1e9:
                m, x = ("%.*e" % (digits - 1, r)).split("e")
                return "%s \\cdot 10^{%d}" % (self.p.dec(m.rstrip("0").rstrip(".")), int(x))
            s = "%.*g" % (max(digits, len(str(int(abs(r))))), r)
            return self.p.dec(s)
        if abs(v.imag) <= 1e-12 * abs(v):
            return one(v.real)
        im = one(abs(v.imag))
        re_ = one(v.real)
        return "%s%s%s i" % (re_ if re_ != "0" else "", ("+" if re_ != "0" else "") if v.imag > 0 else "-", "" if im == "1" else im)

    def about(self, e):
        """= or ≈ and the number in digits"""
        near = self.near(e)
        v = value(e)
        exact = e.is_Rational and sp.Rational("%.5e" % v.real) == e
        return ("= " if exact else r"\approx ") + near

    def words(self, en, fi):
        return r"\text{%s}" % (fi if self.fi else en)


def _with_base(m, b, lb):
    rest = m * lb
    logs = [a for a in rest.args if isinstance(a, sp.log)] if rest.is_Mul else [rest] if isinstance(rest, sp.log) else []
    if not logs or rest.has(1 / lb):
        return m
    return rest / logs[0] * LogB(logs[0].args[0], b)


# ---------------------------------------------------------------- a value or an expression

def ops_of(e):
    return sp.count_ops(e)


def measured_number(e):
    """cos(1.28 · √(154.4/2.41)): SymPy takes seconds to look for a rule about such an angle, and there is none. Of
    10^19 ln 2 it would make the logarithm of 2 to the power of 10^19."""
    big = lambda x: any(q.q > 40 or abs(q.p) > 400 for q in x.atoms(sp.Rational))
    return e.has(sp.log) and big(e) or any(big(f.args[0]) for f in e.atoms(sp.Function) if isinstance(f, (sp.sin, sp.cos, sp.tan, sp.cot)))


def in_front(e):
    """5 ln(x² + 2), where SymPy makes ln((x² + 2)⁵) of it, and even ln(6^√5)"""
    power = lambda x: isinstance(x, sp.Pow) and (x.base.has(sp.Add) or not x.exp.is_Rational)
    out = e.replace(lambda x: isinstance(x, sp.log) and any(map(power, sp.Mul.make_args(sp.numer(x.args[0])) + sp.Mul.make_args(sp.denom(x.args[0])))),
                    lambda x: sp.expand_log(x, force=True))
    return out if out != e and same_value(out, e) else e


def neat_number(e):
    best = e
    for way in (sp.expand,) if measured_number(e) else (sp.expand, lambda x: in_front(sp.simplify(x)), lambda x: sp.radsimp(sp.expand(x)), sp.sqrtdenest, lambda x: sp.together(sp.expand(x))):
        try:
            v = way(e)
        except (sc.Timeout, MemoryError):
            raise
        except Exception:
            continue
        if close(value(v), value(e), 1e-12, 0) and (ops_of(v) < ops_of(best) or (way is sp.expand and ops_of(v) == ops_of(best))):
            best = v
    return best


def neat(e):
    """the shorter of what it is and what SymPy's simplify makes of it"""
    s = in_front(sp.simplify(e)) if not measured_number(e) else e
    if s.has(sp.Piecewise) and not e.has(sp.Piecewise):
        return e
    return s if ops_of(s) <= ops_of(e) and same_value(s, e) else e


def in_primes(n):
    """360 = 2³ · 3² · 5"""
    if abs(n) > 10 ** 24:
        raise CalcError("This number is too long to split into primes.")
    found = sp.factorint(abs(n))
    return "= " + ("-" if n < 0 else "") + r" \cdot ".join(str(p) if k == 1 else "%d^{%d}" % (p, k) for p, k in sorted(found.items()))


def divided(v, letters):
    """(x³ + 2x)/(x + 1) = x² − x + 3 − 3/(x + 1), what expand() makes of a fraction"""
    if len(letters) == 1 and v.is_rational_function(sym(letters[0])) and sp.denom(sp.together(v)).has(sym(letters[0])):
        return sp.apart(v, sym(letters[0]))
    return sp.expand(v)


def expression(tex, toks, op, env, w_lang):
    facts = {}
    r = Reader(toks, env, facts)
    e = r.expr()
    r.end()
    if e.has(S.NaN, sp.zoo):
        raise CalcError("This has no value.")
    w = Writer(facts, w_lang)
    e = pieces.settle(e)
    letters = by_choice({str(s) for s in e.free_symbols})
    c = " + C" if facts.get("plus_c") else ""
    if pieces.has(e):
        return {"kind": "expression", "lhs": tex, "rhs": "= " + in_pieces(e, lambda f: w(neat(f)), w) + c, "ops": [], "op": ""}
    if not letters:
        out = {"kind": "number", "lhs": tex, "ops": ["exact", "decimal"], "op": op if op in ("exact", "decimal") else ""}
        if e in (oo, -oo):
            return {**out, "rhs": "= " + w(e) + c, "ops": []}
        near = w.near(e)
        if facts.get("numeric"):
            return {**out, "rhs": r"\approx " + near, "ops": [], **({} if facts.get("chance") else {"say": "Worked out with numbers: no exact value was found."})}
        e = neat_number(e)
        if op == "factor" and e.is_Integer and abs(e) > 1:
            return {**out, "op": "", "ops": [], "rhs": in_primes(e)}
        ended = terminating(e) if e.is_Rational else ""
        if facts.get("decimal") and op != "exact" and e.is_Rational and abs(e) > 10 ** 9:
            return {**out, "rhs": w.about(e) + c}
        if e.is_Integer or (ended and op == "decimal") or (ended and facts.get("decimal") and op != "exact"):
            return {**out, "rhs": "= " + (w.p.dec(ended) if ended else w(e)) + c, "ops": [] if e.is_Integer else out["ops"]}
        if near is None:
            return {**out, "rhs": "= " + w(e) + c}
        if op == "decimal" or (facts.get("decimal") and op != "exact"):
            return {**out, "rhs": w.about(e) + c}
        w.p.decimal = False
        exact = w(e)
        head = "" if plainly(exact) == plainly(tex) else "= " + exact + c + " "
        if ended:
            return {**out, "rhs": head + "= " + w.p.dec(ended)}
        return {**out, "rhs": head + ("" if plainly(near) == plainly(exact) else r"\approx " + near)}
    # with letters
    x = letters[0]
    one = len(letters) == 1
    names = ["simplify", "expand", "factor", "diff", "integrate", "solve"]
    if c:
        names = ["simplify", "expand", "factor"]
    if op.startswith("solve"):
        rows = solve_one(sp.Eq(e, 0, evaluate=False), op.partition(":")[2] or x, w, facts)
        return {"kind": "expression", "lhs": tex + " = 0", "ops": names, "op": "solve", **rows}
    if op == "diff":
        v = sp.diff(e, sym(x))
        n = neat(v)
        return {"kind": "expression", "lhs": r"\frac{d}{d%s}\left(%s\right)" % (x, tex), "rhs": "= " + w(n), "ops": names, "op": op}
    if op == "integrate":
        out = Reader([("cmd", "int"), ("open", "{"), *toks, ("close", "}"), ("let", "d"), *tokens(x)], env, facts).expr()
        return {"kind": "expression", "lhs": r"\int \left(%s\right) \, d%s" % (tex, x), "rhs": "= " + w(sp.expand(out)) + " + C", "ops": names, "op": op}
    if not c:
        env.seen = (toks, (), e)
    ways = {"simplify": neat, "expand": lambda v: sp.expand(v), "factor": lambda v: sp.factor(v)}
    note = None
    if op in ways:
        v = divided(e, letters) if op == "expand" else ways[op](e)
    else:
        op = ""
        steps = facts.get("steps", 0)
        v = sp.expand(e) if c else neat(e)
        if ops_of(v) >= steps and not c and not facts.get("worked"):
            # nothing got shorter: a product is multiplied out, a sum is factored
            for way in ("factor", "expand"):
                u = ways[way](e)
                if u != e and plainly(w(u)) != plainly(tex):
                    v, op = u, way
                    break
            else:
                v = e
                # x + 2 for 2 + x is no news, −sin x for sin(x + π) is
                if letters_in(w(v)) == letters_in(tex):
                    note = "This is already as simple as it gets."
    if not same_value(v, e):
        v = e
    if v.has(sp.Piecewise):
        raise CalcError("The answer depends on the letters. Give them values first.")
    out = {"kind": "expression", "lhs": tex, "rhs": "= " + w(v) + c, "ops": names, "op": op}
    if plainly(w(v)) == plainly(tex) and not c:
        out["rhs"] = ""
        note = "This is already as simple as it gets."
    gone = lost_values(facts.get("under", []), v, x) if one else []
    if gone and out["rhs"]:
        out["rhs"] += r",\quad " + r",\ ".join(r"%s \ne %s" % (x, w(g)) for g in gone)
    if note:
        out["rhs"] = ""
        out["say"] = note
    return out


def in_pieces(e, form, border):
    """a function in pieces as LaTeX; its letter is the one the borders are about"""
    about = {x for p in e.atoms(sp.Piecewise) for _, c in p.args for x in c.free_symbols} - pieces.units
    if len(about) != 1:
        raise CalcError("The borders of the pieces have a letter without a value.")
    return pieces.text(e, about.pop(), form, border)


def plainly(tex):
    return re.sub(r"\\left|\\right|\\cdot|\\,|\\ |[{}\s]", "", tex.replace("{,}", ".").replace("dfrac", "frac"))


def letters_in(tex):
    return sorted(re.sub(r"[()]", "", plainly(tex)))


def lost_values(under, v, x):
    """where the line has no value though the result has: (x² − 1)/(x − 1) = x + 1, x ≠ 1"""
    s = sym(x)
    out = set()
    for d in under[:6]:
        try:
            if not d.is_polynomial(s) or sp.degree(d, s) > 4:
                continue
            for r in sp.roots(sp.Poly(d, s)):
                if r.is_real and value(v.subs(s, r)) is not None and v.subs(s, r).is_finite:
                    out.add(r)
        except (sc.Timeout, MemoryError):
            raise
        except Exception:
            continue
    return sorted(out, key=lambda r: value(r).real)[:4]


# ---------------------------------------------------------------- equations and inequalities

def truth(rel):
    """is a relation of numbers true?"""
    a, b = value(rel.lhs), value(rel.rhs)
    if a is None or b is None:
        return None
    same = close(a, b, 1e-12, 0) or close(value(rel.lhs - rel.rhs), 0, 1e-15) and sp.simplify(rel.lhs - rel.rhs) == 0
    if isinstance(rel, sp.Eq):
        return same
    if isinstance(rel, sp.Ne):
        return not same
    if abs(a.imag) > 1e-12 or abs(b.imag) > 1e-12:
        return None
    if isinstance(rel, (sp.Le, sp.Ge)) and same:
        return True
    return not same and (a.real < b.real) == isinstance(rel, (sp.Lt, sp.Le))


def join(parts):
    return r" \ \lor\ ".join(parts)


def scan(e, s, lo=-60, hi=60, n=2400):
    """zeros of e between lo and hi, found with numbers"""
    step = (hi - lo) / n
    return zeros_at(e, s, [lo + (k + 0.014) * step for k in range(n + 1)])  # beside the round numbers, where a zero would be hit


def zeros_at(e, s, places):
    """zeros of e between these places, one after another: where the sign changes"""
    import mpmath as mp
    try:
        g = sp.lambdify(s, e, "mpmath")
    except Exception:
        return []

    def at(v):
        try:
            y = complex(g(mp.mpf(v)))
            return y.real if abs(y.imag) < 1e-12 and y == y else None
        except (sc.Timeout, MemoryError):
            raise
        except Exception:
            return None
    out = []
    px, py = None, None
    for v in places:
        y = at(v)
        if y is not None and py is not None and y * py < 0:
            a, b, ya = px, v, py
            for _ in range(80):
                m = (a + b) / 2
                ym = at(m)
                if ym is None:
                    break
                if ym * ya <= 0:
                    b = m
                else:
                    a, ya = m, ym
            m = (a + b) / 2
            end = at(m)
            if end is not None and abs(end) < 1e-6 * (1 + abs(y) + abs(py)):
                out.append(m if abs(m) > 1e-12 * (v - px) else 0.0)
        px, py = v, y
    return out


def in_set(sset, v):
    """is the number v in the set, with room for rounding? None when it can't be told"""
    if sset is S.EmptySet:
        return False
    if sset == S.Reals:
        return True
    if isinstance(sset, sp.FiniteSet):
        return any(close(value(x), v, 1e-6) for x in sset)
    if isinstance(sset, sp.Interval):
        lo, hi = value(sset.start) if sset.start.is_finite else -float("inf"), value(sset.end) if sset.end.is_finite else float("inf")
        lo, hi = lo.real if isinstance(lo, complex) else lo, hi.real if isinstance(hi, complex) else hi
        return lo - 1e-9 <= v <= hi + 1e-9
    if isinstance(sset, sp.Union):
        r = [in_set(a, v) for a in sset.args]
        return True if True in r else None if None in r else False
    if isinstance(sset, sp.ImageSet) and sset.base_sets == (S.Integers,):
        n = sset.lamda.variables[0]
        a, d = value(sset.lamda.expr.subs(n, 0)), value(sset.lamda.expr.subs(n, 1))
        if a is None or d is None:
            return None
        k = round(complex((v - a) / (d - a)).real)
        return close(value(sset.lamda.expr.subs(n, k)), v, 1e-6)
    return None


def of_angle(e, s):
    """does the letter stand only in sines and cosines, times plain numbers: sin 2α = 0.5, never sin(ωt) + t"""
    waves = e.atoms(sp.sin, sp.cos, sp.tan, sp.cot)
    about = [x.args[0] for x in waves if x.has(s)]
    return bool(about) and not e.subs({x: sp.Dummy() for x in waves}).has(s) and all(a.diff(s).is_Rational for a in about)


def degrees_of(v, w):
    """π/6 → = 30°, arcsin 0.3 → ≈ 17.4576°"""
    n = v * 180 / pi
    n = sp.nsimplify(sp.simplify(n)) if not n.has(sp.Float) and (v / pi).is_Rational else n
    k = value(n).real
    if n.is_Rational or abs(k - round(k)) < 1e-9 * max(1, abs(k)):
        n = n if n.is_Rational else sp.Integer(round(k))
        return ("= ", w(n) + r"^{\circ}") if n.is_Integer or terminating(n) else (r"\approx ", w.near(n) + r"^{\circ}")
    return r"\approx ", w.near(n) + r"^{\circ}"


def write_degrees(sset, s, w):
    """α = 30° + n · 360°, or None"""
    name = sp.latex(s)
    if isinstance(sset, sp.FiniteSet):
        return ["%s %s%s" % (name, *degrees_of(r, w)) for r in sorted(sset, key=lambda r: value(r).real)]
    if isinstance(sset, sp.ImageSet) and sset.base_sets == (S.Integers,):
        e = sp.expand(sset.lamda.expr)
        d = e.coeff(sset.lamda.variables[0])
        a = e - d * sset.lamda.variables[0]
        if a.free_symbols or not (d / pi).is_Rational:
            return None
        d = abs(d)
        while value(a).real < -1e-12:
            a += d
        while value(a - d).real > -1e-12:
            a -= d
        (rel, t), (_, turn) = degrees_of(a, w), degrees_of(d, w)
        return ["%s %s%s%s \\cdot %s" % (name, rel, "" if a == 0 else t + " + ", "n" if name != "n" else "k", turn)]
    if isinstance(sset, sp.Union):
        out = [write_degrees(a, s, w) for a in sset.args]
        return None if None in out else sorted((y for x in out for y in x), key=lambda t: float((re.search(r"[\d.]+", t) or [0])[0]))
    return None


def write_set(sset, s, w):
    """x = 2 ∨ x = 3, 1 < x ≤ 2, x = π/6 + n·2π ... None when the set is of another kind"""
    if w.f.get("degrees") and (said := write_degrees(sset, s, w)):
        return said
    name, w_ = sp.latex(s), w
    if isinstance(sset, sp.FiniteSet):
        out = []
        for r in sorted(sset, key=lambda r: value(r).real):
            near = None if r.is_Rational else w.near(r)
            if not r.is_Rational:
                r = neat_number(r) if not r.has(sp.RootOf, sp.LambertW) else r
            if r.has(sp.RootOf, sp.LambertW) or ops_of(r) > 25 or (r.is_Rational and w.f.get("decimal") and not terminating(r)):
                out.append(r"%s \approx %s" % (name, w.near(r)))
            else:
                out.append(r"%s = %s%s" % (name, w(r), r" \approx " + near if near else ""))
        return out
    if isinstance(sset, sp.Interval):
        a, b = sset.start, sset.end
        near, w = w.near, (lambda e: near(e) if e.has(sp.Float) else w_(e))
        lt = lambda open_: "<" if open_ else r"\le"
        if a == -oo and b == oo:
            return [r"%s \in \mathbb{R}" % name]
        if a == -oo:
            return ["%s %s %s" % (name, lt(sset.right_open), w(b))]
        if b == oo:
            return ["%s %s %s" % (name, ">" if sset.left_open else r"\ge", w(a))]
        return ["%s %s %s %s %s" % (w(a), lt(sset.left_open), name, lt(sset.right_open), w(b))]
    if isinstance(sset, sp.ImageSet) and sset.base_sets == (S.Integers,):
        n = sset.lamda.variables[0]
        e = sp.expand(sset.lamda.expr)
        d = e.coeff(n)
        a = e - d * n
        if d.free_symbols or a.free_symbols:
            return None
        if value(abs(a)).real > value(abs(a - abs(d))).real + 1e-9:
            a = sp.simplify(a - abs(d))
        letter = "n" if name != "n" else "k"
        turn = (letter if d in (1, -1) else r"%s \cdot %s" % (letter, w(abs(d))))
        if a.atoms(sp.asin, sp.acos, sp.atan):  # arcsin(0,3) + n · 2π: a number is wanted there too
            near = [r"\approx %s" % w.near(a)] if w.f.get("decimal") else ["= %s" % w(a), r"\approx %s" % w.near(a)]
            return [name + " " + " + ".join([" ".join(near), turn])] if len(near) == 1 else ["%s = %s + %s" % (name, w(a), turn)]
        return ["%s = %s%s" % (name, w(a) + " + " if a != 0 else "", turn)]
    if isinstance(sset, sp.Union):
        parts = sorted(sset.args, key=lambda a: (value(a.start).real if isinstance(a, sp.Interval) and a.start.is_finite else -1e99 if isinstance(a, sp.Interval) else min(value(r).real for r in a) if isinstance(a, sp.FiniteSet) else 0))
        out = [write_set(a, s, w) for a in parts]
        return None if None in out else [y for x in out for y in x]
    return None


def periodic(e):
    """does it come back again and again: sin x, or solutions like x = π/6 + n·2π"""
    return e.has(sp.ImageSet, sp.sin, sp.cos, sp.tan, sp.cot)


def merged(sset):
    """x = n·2π and x = π + n·2π is x = n·π"""
    if not isinstance(sset, sp.Union) or not all(isinstance(a, sp.ImageSet) for a in sset.args):
        return sset
    fam = []
    for a in sset.args:
        n = a.lamda.variables[0]
        e = sp.expand(a.lamda.expr)
        fam.append((e.subs(n, 0), abs(e.coeff(n))))
    d = fam[0][1]
    if not d.is_positive or any(sp.simplify(y - d) != 0 for _, y in fam):
        return sset
    starts = sorted({sp.nsimplify(sp.simplify(a / d)) % 1 for a, _ in fam}, key=lambda q: value(q).real)
    m = len(starts)
    if m > 1 and all(sp.simplify(starts[k] - starts[0] - sp.Rational(k, m)) == 0 for k in range(m)):
        n = sp.Symbol("n", integer=True)
        return sp.ImageSet(sp.Lambda(n, sp.simplify(starts[0] * d) + n * d / m), S.Integers)
    return sset


def nothing(s, w):
    return w.words("no real solutions", "ei reaalisia ratkaisuja")


def without_form(e, s):
    """has it ends that nobody writes with roots? Then SymPy's half a second for them is spared (by_places)"""
    if e.has(sp.Float) or not e.is_rational_function(s):
        return False
    long_ = lambda p: p.degree() > 2 and len(p.terms()) > 2 and not (p.degree() == 4 and all(k % 2 == 0 for (k,), _ in p.terms()))
    return any(long_(sp.Poly(f, s)) for part in sp.fraction(sp.together(e)) if part.has(s) for f, _ in sp.factor_list(part, s)[1])


def solve_one(rel, name, w, facts):
    """one equation or inequality for one letter -> { rhs, say }"""
    s = sym(name)
    e = rel.lhs - rel.rhs
    facts["degrees"] = facts.get("angles") and of_angle(e, s)
    others = e.free_symbols - {s}
    if s not in e.free_symbols:
        yes = truth(rel.func(e, S.Zero, evaluate=False))
        if yes and (more := left_out([sp.Ge(S.One, S.Zero, evaluate=False)], s, facts)):
            return {"rhs": r"\Leftrightarrow\ " + inequality_text(all_of(more, s), more, s, w), **rounded(w)}
        return {"rhs": r"\Leftrightarrow\ " + (r"%s \in \mathbb{R}" % name if yes else nothing(s, w))}
    if pieces.has(e):
        if others:
            raise CalcError("%s has no value yet. Write it on a line above: %s := …" % ((plain(by_choice(map(str, others))[0]),) * 2))
        try:
            sset = pieces.solution_set(rel, s)
        except CalcError:
            near = sorted({round(v, 9): v for v in scan(e, s)}.values()) if isinstance(rel, sp.Eq) else []
            if not near:
                raise
            return {"rhs": r"\Rightarrow\ " + join([r"%s \approx %s" % (sp.latex(s), w.near(sp.Float(v, 17))) for v in near[:8]]), "say": BY_NUMBERS}
        lines = None if sset is S.EmptySet else write_set(sset, s, w)
        if isinstance(sset, sp.FiniteSet) and not all(fits(rel, s, r, facts) for r in sset) or lines is None and sset is not S.EmptySet:
            raise CalcError("This could not be solved piece by piece.")
        return {"rhs": r"\Leftrightarrow\ " + (join(lines) if lines else nothing(s, w)), **({} if lines else {"none": True})}
    if others:
        return solve_for(e, s, w)
    if isinstance(rel, sp.Eq):
        roots = [near_whole(v, rel, s, facts) for v in scan(e, s)]
        roots = [v for v in roots if not any(close(value(d.subs(s, v)), 0, 1e-7) and nothing_at(d, {s: v}) for d in facts.get("under", [])) and has_value(s, v, facts)]
        try:
            sset = polynomial_roots(e, s) or sp.solveset(e, s, S.Reals)
            if sset.has(sp.ConditionSet) or isinstance(sset, (sp.Intersection, sp.Complement)):
                sset = by_solve(e, s, rel, facts)
                if sset is None and e.is_rational_function(s):  # (x² − 1)/(x − 1) = 2 has none
                    sset = sp.FiniteSet(*sp.real_roots(sp.Poly(sp.numer(sp.together(e)), s)))
        except (sc.Timeout, MemoryError):
            raise
        except Exception:
            sset = None
        lines = None
        if sset is not None and not sset.has(sp.ConditionSet):
            if isinstance(sset, (sp.Intersection, sp.Complement)):
                sset = None
        if sset is not None:
            sset = merged(sset)
            if isinstance(sset, sp.FiniteSet):
                # only what fits the line itself: squaring adds roots, and a zero of what is under a line is none
                sset = sp.FiniteSet(*[r for r in sset if fits(rel, s, r, facts)])
            if sset is not S.EmptySet:
                lines = write_set(sset, s, w)
            if all(in_set(sset, v) for v in roots):
                if sset is S.EmptySet or sset == sp.FiniteSet():
                    return {"rhs": r"\Leftrightarrow\ " + nothing(s, w), "none": True}
                if lines is not None and len(lines) <= 12:
                    out = {"rhs": r"\Leftrightarrow\ " + join(lines)}
                    if sset.has(sp.ImageSet):
                        out["rhs"] += r",\quad %s \in \mathbb{Z}" % ("n" if name != "n" else "k")
                    return out
        if roots:
            return {"rhs": r"\Rightarrow\ " + join([("%s = %s" % (sp.latex(s), r)) if isinstance(r, sp.Integer) else r"%s \approx %s" % (sp.latex(s), w.near(sp.Float(r, 17))) for r in roots[:8]]),
                    "say": "Found with numbers between −60 and 60. There can be other solutions."}
        raise CalcError("No solution was found, but there may still be one.")
    # an inequality
    if more := left_out([rel], s, facts):
        return {"rhs": r"\Leftrightarrow\ " + inequality_text(all_of([rel, *more], s), [rel, *more], s, w), **rounded(w)}
    try:
        sset = None if without_form(e, s) or e.has(sp.sin, sp.cos, sp.tan, sp.cot) else sp.solveset(rel, s, S.Reals)
    except (sc.Timeout, MemoryError):
        raise
    except Exception:
        sset = None
    if isinstance(sset, (sp.ConditionSet, sp.Complement, sp.Intersection)):
        sset = None
    return {"rhs": r"\Leftrightarrow\ " + inequality_text(sset, [rel], s, w), **rounded(w)}


def near_whole(v, rel, s, facts):
    """a zero found with numbers is the whole number beside it when that fits exactly"""
    k = sp.Integer(round(v))
    return k if abs(v - round(v)) < 1e-6 and fits(rel, s, k, facts) else v


def by_solve(e, s, rel, facts):
    """SymPy's other solver, which knows some that the first one gives up on: lg x + lg(x − 3) = 1"""
    found = sp.solve(e, s)
    if not found or periodic(e):
        return None
    good = [r for r in found if r.is_number and close(value(r), value(r).real, 1e-12) and fits(rel, s, r, facts)]
    return sp.FiniteSet(*good) if good else None


def polynomial_roots(e, s):
    """all real zeros when what has to be zero is a polynomial of degree 3 or more (the others SymPy does well)"""
    p = sp.numer(sp.together(e))
    if not p.is_polynomial(s) or sp.degree(p, s) < 3 or sp.degree(p, s) > 30:
        return None
    p = sp.Poly(p, s)
    if not all(c.is_Rational for c in p.all_coeffs()):
        return None
    exact = sp.roots(p)
    if sum(exact.values()) == p.degree() and all(r.is_real is not None and ops_of(r) < 15 for r in exact):
        return sp.FiniteSet(*[r for r in exact if r.is_real])
    return sp.FiniteSet(*sp.real_roots(p))


rounded = lambda w: {"say": w.f["tried"]} if w.f.get("tried") else {"say": "The ends are rounded."} if w.f.get("ends") else {}


def by_places(rels, s):
    """An inequality of polynomials and fractions of them whose ends have no short form: all its places are found with
    numbers, and it is tried between them. None: of another kind, or an equation, which holds nowhere between."""
    if any(isinstance(r, sp.Eq) for r in rels):
        return None
    ends = set()
    for r in rels:
        for part in sp.fraction(sp.together(r.lhs - r.rhs)):
            if not part.is_polynomial(s) or part.free_symbols - {s}:
                return None
            if part.has(s):
                ends |= {sp.Float(v.as_real_imag()[0], 15) for v in sp.Poly(part, s).nroots(n=25, maxsteps=200) if abs(sp.im(v)) < 1e-12 * max(1, abs(v))}
    ends = sorted(ends)
    if not ends:
        return S.Reals if all(truth(r.func(r.lhs.subs(s, S.One / 7), r.rhs.subs(s, S.One / 7), evaluate=False)) is True for r in rels) else S.EmptySet
    if any(b - a < 1e-6 * max(1, abs(a)) for a, b in zip(ends, ends[1:])):  # two ends that may be one
        return None
    tries = [ends[0] - 1, *((a + b) / 2 for a, b in zip(ends, ends[1:])), ends[-1] + 1]
    holds = [all(truth(r.func(r.lhs.subs(s, v), r.rhs.subs(s, v), evaluate=False)) is True for r in rels) for v in tries]
    at = []  # does the end belong to it
    for v in ends:
        if any(nothing_at(sp.fraction(sp.together(x))[1], {s: v}) for r in rels for x in r.args if sp.fraction(sp.together(x))[1].has(s)):
            at.append(False)
            continue
        zero = [r for r in rels if close(value((top := sp.fraction(sp.together(r.lhs - r.rhs))[0]).subs(s, v)), 0, 1e-9) and nothing_at(top, {s: v})]
        if len(rels) > 1 and any(r not in zero and truth(r.func(r.lhs.subs(s, v), r.rhs.subs(s, v), evaluate=False)) is not True for r in rels):
            at.append(False)
        else:
            at.append(bool(zero) and all(isinstance(r, (sp.Ge, sp.Le)) for r in zero))
    out = []
    for k, ok in enumerate(holds):
        if ok:
            lo, hi = ends[k - 1] if k else -oo, ends[k] if k < len(ends) else oo
            out.append(sp.Interval(lo, hi, lo != -oo and not at[k - 1], hi != oo and not at[k]))
        elif k < len(ends) and at[k] and not holds[k + 1]:
            out.append(sp.FiniteSet(ends[k]))
    return sp.Union(*out) if out else S.EmptySet


def inequality_text(sset, rels, s, w):
    lines, waves = None, all((r.lhs - r.rhs).has(sp.sin, sp.cos, sp.tan, sp.cot) for r in rels)
    if waves:  # SymPy gives one round of them only: sin x ≥ 1 is no single x
        sset = None
    # the answer is tried with numbers, on both sides of every end
    if sset is not None:
        rnd = random.Random(3)
        for v in [k / 2 + 0.013 for k in range(-40, 41)] + [rnd.uniform(-3, 3) for _ in range(40)]:
            want = [truth(r.func(r.lhs.subs(s, sp.Float(v)), r.rhs.subs(s, sp.Float(v)), evaluate=False)) for r in rels]
            has = in_set(sset, v)
            if has is None or has != all(x is True for x in want):
                sset = None
                break
    lines = write_set(sset, s, w) if sset is not None and sset is not S.EmptySet else None
    if not waves and (sset is None or sset is not S.EmptySet and (lines is None or ops_of(sset) > 40 or sset.has(sp.RootOf))):
        sset = by_places(rels, s)
        lines = sset and write_set(sset, s, w)
        w.f["ends"] = bool(lines) and sset.has(sp.Float)
    if sset is S.EmptySet:
        return nothing(s, w)
    if lines is None:
        got = trying.solve(rels, s)
        if got is None:
            if any((r.lhs - r.rhs).has(sp.sin, sp.cos, sp.tan, sp.cot) for r in rels) and len(rels) == 1:
                raise CalcError(ENDLESS % plain(str(s)))
            raise CalcError("This inequality could not be solved.")
        parts, w.f["tried"] = got
        return trying.text(parts, s, w) if parts else nothing(s, w)
    return join(lines)


def has_value(s, r, facts):
    """has every fraction, logarithm and even root of the line a value at r? What cancels is not in the relation any more"""
    for d in facts.get("under", []):
        if s in d.free_symbols and close(value(d.subs(s, r)), 0, 1e-12) and nothing_at(d, {s: r}):
            return False
    for what in ("above", "least"):
        for d in facts.get(what, []):
            y = value(d.subs(s, r)) if d.free_symbols == {s} else None
            if y is None or abs(y.imag) >= 1e-12 or y.real >= 1e-12:
                continue
            zero = y.real > -1e-9 and nothing_at(d, {s: r})
            if zero if what == "above" and y.real >= 0 else y.real < 0 and (what == "above" or not zero):
                return False
    return True


def left_out(rels, s, facts):
    """what a line needs to have a value, where the relations alone no longer say so: x + ln x > ln x − 1 only for x > 0"""
    def holds(v):
        sides = [(r.func, (r.lhs - r.rhs).subs(s, v)) for r in rels]
        return all(d.is_finite is not False and truth(f(d, S.Zero, evaluate=False)) is True for f, d in sides)

    out = []
    for d in facts.get("under", [])[:6]:
        if d.free_symbols == {s} and any(holds(v) for v in lost_values([d], S.Zero, str(s))):
            out.append(sp.Ne(d, 0, evaluate=False))
    for what, kind in (("above", sp.Gt), ("least", sp.Ge)):
        for d in facts.get(what, [])[:6]:
            if d.free_symbols != {s}:
                continue
            at = [v for v in (sp.Float(k / 4 + 0.013) for k in range(-80, 81)) if (y := value(d.subs(s, v))) is not None and abs(y.imag) < 1e-12 and y.real < 0]
            if any(holds(v) for v in [*at, *(lost_values([d], S.Zero, str(s)) if what == "above" else [])]):
                out.append(kind(d, 0, evaluate=False))
    return [r for k, r in enumerate(out) if r not in out[:k]]


def all_of(rels, s):
    """the values for which all of them hold, or None"""
    sset = S.Reals
    for r in rels:
        e = r.lhs - r.rhs
        if without_form(e, s) or e.has(sp.sin, sp.cos, sp.tan, sp.cot):
            return None
        try:
            sset = sp.Intersection(sset, sp.solveset(r, s, S.Reals) if not isinstance(r, sp.Ne) else S.Reals - sp.solveset(e, s, S.Reals))
        except (sc.Timeout, MemoryError):
            raise
        except Exception:
            return None
    return None if isinstance(sset, (sp.ConditionSet, sp.Complement, sp.Intersection)) else sset


def fits(rel, s, r, facts):
    if not has_value(s, r, facts):
        return False
    a, b = value(pieces.settle(rel.lhs.subs(s, r))), value(pieces.settle(rel.rhs.subs(s, r)))
    return close(a, b, 1e-9, 0) or close(a, b, 1e-9) and (pieces.has(rel) or nothing_at(rel.lhs - rel.rhs, {s: r}))


def one_root(r, w):
    """√(2E/m) as physics writes it, and not √2·√(E/m); the text as w writes it when it is no single root"""
    deg = 3 if any(p.exp.is_Rational and p.exp.q == 3 for p in r.atoms(sp.Pow)) else 2
    square = sp.together(sp.simplify(r ** deg))
    if square.is_Add or not square.free_symbols or r.has(sp.I) or sp.root(square, deg).is_rational_function():
        return w(r)
    # what is a square already stands in front: 2√(E/m)
    n, d = (sp.Mul.make_args(p) for p in sp.fraction(square))
    out, inside = S.One, S.One
    for part, sign in [(x, 1) for x in n] + [(x, -1) for x in d]:
        if part.is_Integer:
            for q, k in sp.factorint(part).items():
                out *= sp.Integer(q) ** (sign * (k // deg))
                inside *= sp.Integer(q) ** (sign * (k % deg))
        else:
            q, k = part.as_base_exp()
            if k.is_Integer and k >= deg:
                out *= q ** (sign * (k // deg))
                k = k % deg
            inside *= q ** (sign * k)
    root = out * sp.root(inside, deg)
    sign = next((x for x in (1, -1) if same_value(x * root, r, positive=True)), None)
    if sign is None or inside == 1 or out.has(sp.Add):
        return w(r)
    front = "" if out == 1 else w(out) + " "
    return "%s%s\\sqrt%s{%s}" % ("-" if sign < 0 else "", front, "[3]" if deg == 3 else "", w(inside))


def solve_for(e, s, w):
    """an equation with other letters in it"""
    try:
        roots = sp.solve(e, s)
    except NotImplementedError:
        roots = []
    roots = [sp.simplify(r) for r in roots]
    good = [r for r in roots if same_value(e.subs(s, r), S.Zero, positive=True) or sp.simplify(e.subs(s, r)) == 0]
    good = [r for r in good if not r.has(sp.I)] or good
    if not good:
        raise CalcError("This could not be solved for %s." % plain(str(s)))
    if len(good) > 6 or any(r.has(sp.Piecewise, sp.RootOf) for r in good):
        raise CalcError("The solutions are too long to write out.")
    return {"rhs": r"\Leftrightarrow\ " + join(["%s = %s" % (sp.latex(s), one_root(r, w)) for r in good]),
            "say": "Holds when nothing under a fraction line is zero." if any(sp.denom(sp.together(r)).free_symbols for r in good) else None}


def lacks_one(sset, rels, s, facts):
    """SymPy says of 2.05 sin 10.48x = 1.42 cos 10.48x that it has no solution from 0 to 3: do the numbers know one that is
    not in its set?"""
    equals = [r for r in rels if isinstance(r, sp.Eq)]
    if len(equals) != 1 or (equals[0].lhs - equals[0].rhs).is_polynomial(s) or not isinstance(sset, (sp.FiniteSet, type(S.EmptySet))):
        return False
    rest = [r for r in rels if r is not equals[0]]
    ends = ends_of(rest, s)
    e = equals[0].lhs - equals[0].rhs
    both = len(ends) == 2 and ends[True] < ends[False]
    room = 1e-6 * (min(1, ends[False] - ends[True]) if both else 1)
    known = [value(x) for x in sset]
    try:
        found = in_window(e, s, ends[True], ends[False]) if both else scan(e, s)
    except CalcError as x:
        return sset is S.EmptySet or "too long to write" in str(x)
    for v in map(float, found):
        if all(x is None or abs(x - v) > room for x in known) and has_value(s, v, facts) and all(truth(r.func(r.lhs.subs(s, v), r.rhs.subs(s, v), evaluate=False)) is True for r in rest):
            return True
    return False


def system(rels, w, facts, names=(), limits=()):
    letters = by_choice({str(x) for r in rels for x in r.free_symbols})
    if len(letters) == 1:
        s = sym(letters[0])
        facts["degrees"] = facts.get("angles") and all(of_angle(r.lhs - r.rhs, s) for r in rels)
        rels = [*rels, *limits]
        if not any(isinstance(r, sp.Eq) for r in rels):
            rels += left_out(rels, s, facts)
        if all(isinstance(r, sp.Eq) for r in rels):
            sset = S.Reals
            for r in rels:
                sset = sp.Intersection(sset, sp.solveset(r.lhs - r.rhs, s, S.Reals))
            if not isinstance(sset, (sp.FiniteSet, type(S.EmptySet))):
                raise CalcError("These could not be solved together.")
            good = [r for r in sset if all(fits(q, s, r, facts) for q in rels)]
            return {"rhs": r"\Leftrightarrow\ " + (join(write_set(sp.FiniteSet(*good), s, w)) if good else nothing(s, w))}
        for r in rels:  # a polynomial: all its zeros are known, and each is tried
            roots = polynomial_roots(r.lhs - r.rhs, s) if isinstance(r, sp.Eq) else None
            if roots is not None:
                good = [x for x in roots if has_value(s, x, facts) and all(q is r or truth(q.func(q.lhs.subs(s, x), q.rhs.subs(s, x), evaluate=False)) is True for q in rels)]
                return {"rhs": r"\Leftrightarrow\ " + (join(write_set(sp.FiniteSet(*good), s, w)) if good else nothing(s, w))}
        sset = S.Reals
        for r in rels:
            try:
                part = sp.solveset(r, s, S.Reals) if not isinstance(r, sp.Ne) else S.Reals - sp.solveset(r.lhs - r.rhs, s, S.Reals)
            except (sc.Timeout, MemoryError):
                raise
            except Exception:
                raise CalcError("These could not be solved together.")
            sset = sp.Intersection(sset, part)
        if lacks_one(sset, rels, s, facts):
            raise CalcError("These could not be solved together.")
        return {"rhs": r"\Leftrightarrow\ " + inequality_text(sset, rels, s, w), **rounded(w)}
    if not all(isinstance(r, sp.Eq) for r in rels):
        raise CalcError("Inequalities with more than one letter are not solved yet.")
    want = [sym(n) for n in names or letters[:len(rels)]]
    try:
        found = sp.solve([r.lhs - r.rhs for r in rels], want, dict=True)
    except NotImplementedError:
        raise CalcError("These could not be solved together.")
    real = []
    for f in found:
        if any(v.is_real is False for v in f.values()):
            continue
        f = {k: sp.simplify(v) for k, v in f.items()}
        if all(same_value((r.lhs - r.rhs).subs(f), S.Zero, positive=True) or sp.simplify((r.lhs - r.rhs).subs(f)) == 0 for r in rels) and \
           not any(close(value(d.subs(f)), 0, 1e-12) and nothing_at(d, f) for d in facts.get("under", [])) and within(limits, f):
            real.append(f)
    if not real:
        if found:
            return {"rhs": r"\Leftrightarrow\ " + nothing(None, w)}
        if all((r.lhs - r.rhs).is_polynomial(*want) for r in rels) and sp.groebner([r.lhs - r.rhs for r in rels], *want).exprs == [1]:
            return {"rhs": r"\Leftrightarrow\ " + w.words("no solutions", "ei ratkaisuja")}
        raise CalcError("These could not be solved together.")
    if len(real) > 6:
        raise CalcError("The solutions are too long to write out.")
    long = lambda v: facts.get("decimal") and v.is_Rational and not terminating(v)
    one = lambda f: r" \ \land\ ".join(r"%s \approx %s" % (sp.latex(k), w.near(sp.Float(f[k], 17))) if long(f[k]) else "%s = %s%s" % (sp.latex(k), w(f[k]), r" \approx " + w.near(f[k]) if f[k].is_number and not f[k].is_Rational else "") for k in want if k in f)
    return {"rhs": r"\Leftrightarrow\ " + (one(real[0]) if len(real) == 1 else join([r"\left(%s\right)" % one(f) for f in real]))}


def complex_roots(rel, name, w):
    s = sp.Symbol(name)
    e = (rel.lhs - rel.rhs).subs(sym(name), s)
    e = sp.numer(sp.together(e))
    if e.free_symbols != {s} or not e.is_polynomial(s):
        raise CalcError("Complex solutions are found for polynomial equations only.")
    roots = sp.roots(sp.Poly(e, s))
    if sum(roots.values()) < sp.degree(e, s) or any(ops_of(r) > 40 for r in roots):
        many = [sp.Float(r.real, 15) + I * sp.Float(r.imag, 15) for r in map(complex, sp.Poly(e, s).nroots(n=17))]
        return {"rhs": r"\Rightarrow\ " + join([r"%s \approx %s" % (name, w.near(r)) for r in many[:8]])}
    order = sorted(roots, key=lambda r: (abs(value(r).imag) > 1e-12, value(r).real, value(r).imag))
    return {"rhs": r"\Leftrightarrow\ " + join(["%s = %s" % (name, w(sp.expand(r))) for r in order])}


KIND = {"=": sp.Eq, ":=": sp.Eq, "<": sp.Lt, ">": sp.Gt, "<=": sp.Le, ">=": sp.Ge, "!=": sp.Ne}


not_own = lambda c: CalcError("%s is a unit or a constant here. Write \\%s for a letter of your own." % ((re.sub(r"\\|\s", "", un.NAME[c]),) * 2))


def definition(toks, env):
    """a = 3 or f(x) = …: (name, var or None, the tokens of its value), or None"""
    parts, rels = cut(toks, lambda t: t in RELS)
    if len(parts) != 2 or RELS[rels[0]] not in ("=", ":="):
        return None
    sure = RELS[rels[0]] == ":="
    left, right = parts
    if not left or not right or not (left[0][0] == "let" or left[0][1] in GREEK):
        return None
    name, rest = named(left)
    one = unprimed(name)
    if one in ("e", "i") and not sure:
        return None
    if one != name and not sure:
        # f'(x) = 4 asks where f is known, and y' = 2y is a differential equation
        if one in env.funcs or name in env.funcs or not rest or right == [("num", "0")] or one in names_in(right):
            return None
    if name in un.NAME and name not in un.OWN and name not in un.FIXED and name not in un.WORD.values():
        raise not_own(name) if sure or not rest else CalcError("These units don’t go together.")
    if rest and sure and rest[0] == ("op", "(") and rest[-1] == ("op", ")"):
        parts, _ = cut(rest[1:-1], lambda t: t in (("op", ";"), ("op", ",")))
        if len(parts) > 1:
            names = [letter_of(p) for p in parts]
            if any(more for _, more in names) or len({n for n, _ in names}) < len(names):
                raise CalcError(NAME_LEFT)
            return name, tuple(n for n, _ in names), right
    if not rest:
        if (name in env.values or name in env.grids) and not sure:
            return None
        return name, None, right
    if rest[0] == ("op", "(") and rest[-1] == ("op", ")") and (sure or name not in env.funcs):
        if not sure and (name in env.values and one == name or name == "D"):
            return None
        try:
            var, more = letter_of(rest[1:-1])
        except CalcError:
            return None
        if not more and var in un.NAME and var not in un.OWN and var not in un.WORD.values():
            raise not_own(var)
        # x(y) = … is a product, f(x) = … is a function: a capital or one of the letters that name functions, and
        # y(x) and a place as time goes on, x(t)
        place = one.partition("_")[0] in ("x", "y", "z")
        if not more and (sure or re.match(r"[f-hF-HP-WA-CKLMNs-vpqr]" if not env.vectors else r"[f-hD-HP-WA-CKLMNs-vpqr]", in_words(un.back(name))) or place) and not (place and var != "t" and one + var != "yx"):
            # v(t) = 0 asks about a v, it doesn't say what v is
            if not sure and right == [("num", "0")]:
                raise CalcError("%s isn’t set yet. Write it on a line above: %s(%s) := …" % (plain(name), plain(name), plain(var)))
            return name, var, right
    if sure:
        raise CalcError(NAME_LEFT)
    return None


NAME_LEFT = "Write a name before :=, as in a, v_0 or f(x)."


def assigned(tex, env, run):
    """A line with := always sets something, or says why it can't. a := b := 5 sets both; of v := s/t = 5 m/s the first side
    that has a value counts. run(tex, env): works out one line."""
    if env.vectors and (need := only_written(tex, env, True)):  # never gravity where a line above writes another g
        raise CalcError(ONLY_WRITTEN % ", ".join(sorted(need)))
    parts, marks, depth = [""], [], 0
    for m in re.finditer(r"\\approx(?![a-z])|\\.|:=|.", tex, re.S):
        ch = m.group(0)
        if ch == r"\approx" and ":=" in marks:  # t_1 := √(…) ≈ 0.61 s
            ch = "="
        depth += (ch in "{([") - (ch in "})]")
        if depth == 0 and ch in (":=", "="):
            marks.append(ch)
            parts.append("")
        else:
            parts[-1] += ch
    if ":=" not in marks:
        # v = s/t = 5 m/s says what v is: nobody asks with two of them
        if len(marks) > 1 and env.vectors and all(p.strip() for p in parts):
            try:
                toks = tokens(un.scan(parts[0] + ":=1")[0])
                name, rest = named(toks[:-2])
                if not rest and name not in env.grids:
                    return assigned(parts[0] + ":=" + "=".join(parts[1:]), env, run)
            except (Unfit, AssertionError):
                raise
            except CalcError:
                pass
        return run(tex, env)
    n = next((k for k, m in enumerate(marks) if m != ":="), len(marks))
    names, sides = parts[:n], [p for p in parts[n:] if re.sub(r"\s|\\ |\\,|~|\{\}", "", p)]
    if not n or ":=" in marks[n:]:
        raise CalcError(NAME_LEFT)
    for name in names:
        word = re.fullmatch(r"\s*\\?(?:operatorname\{)?([A-Za-z]+)\}?(?:\\ |\s)*(?:(?:\\left)?\(.*)?", name)
        if word and word.group(1) in un.TAKEN:
            raise CalcError("%s is a function already. Choose another name." % word.group(1))
        if re.search(r"\((?:\\ |\s|[\d.,{}-])*(?:\\right)?\)\s*$", name):
            raise CalcError(NAME_LEFT)
        toks = tokens(un.scan(name + "=1")[0] if env.vectors else name + "=1")[:-2]
        if toks == [("cmd", "pi")]:
            raise CalcError("π has its value already. Choose another name.")
        try:
            assert toks and named(toks)[0]
        except (CalcError, AssertionError):
            raise CalcError(NAME_LEFT)
    if not sides:
        raise CalcError("Write something after :=.")
    side = sides[0]
    for s in sides if len(sides) > 1 else ():
        now = env.bound()
        try:
            got = run("%s:=%s" % (names[-1], s), now)
        except CalcError:
            continue
        v = got.get("name") and now.last
        if got["kind"] == "definition" and (v is None or not {str(x) for x in v.free_symbols} - un.LETTERS or len(tokens(names[-1])) > 1 and "(" in names[-1]):
            side = s
            unit = next((u for u in map(un.single, sides[sides.index(s) + 1:]) if u and u[1]), None) if env.vectors and v is not None and v.is_number else None
            if unit:  # the unit stands behind a later side only
                side = r"\left(%s\right)\cdot 1%s" % (s, unit[1])
            break
    for name in reversed(names):
        out = run("%s:=%s" % (name, side), env)
    if out["kind"] != "definition":
        raise CalcError(NAME_LEFT)
    if len(marks) == 1:
        return out
    if "{pmatrix}" in out["lhs"]:
        tex = grids.drawn(tex)
    return {**out, "lhs": re.sub(r"(\s|\\ |\\,|=|,|;)+$", "", tex.strip())}


def in_signs(right, env, some, v):
    """v once more, in the letters it was written with: v_2 − g t for 4.85 m/s − 9.81 m/s² · t. None when it has none, or
    when that would not say the same."""
    late = env.bound(*some)
    late.late, late.signs = frozenset(late.values), True
    late.funcs = {**env.funcs, **{n: f for n, f in env.forms.items() if n in env.funcs}}
    if is_vector(v) or pieces.has(v):
        return None
    try:
        r = Reader(right, late, {})
        body = r.expr()
        r.end()
        if late.errors or not {str(x) for x in body.free_symbols} & (late.late | set(un.FIXED)):
            return None
        return body if sp.simplify(worth(env, body, some) - v) == 0 else None
    except (sc.Timeout, MemoryError):
        raise
    except Exception:
        return None


def worth(env, body, some):
    put = lambda e: e.subs({x: un.VALUE[str(x)] for x in e.free_symbols if str(x) in un.FIXED}, simultaneous=True)
    return put(filled(env, put(body), *some))


def in_letters(env, lang):
    """What a line shows in place of its numbers, or "" when it came to no function; "=" when there are only numbers"""
    if not env.seen:
        return ""
    right, some, v = env.seen
    # x''(t) = −9.81 m/s² is a function too, a limit or ∫₀² is a value
    if not {str(x) for x in v.free_symbols} - un.LETTERS and (some or not (names_in(right) & {"x", "t"}) - {*env.values, *env.funcs} or any(t[0] == "cmd" and t[1] in ("int", "sum", "prod", "lim", "max", "min") for t in right)):
        return ""
    body = in_signs(right, env, some, v)
    if body is None:
        return "="
    known = lambda b: {str(x) for x in b.free_symbols} & (set(env.values) | set(un.FIXED))
    said = [t for t in (signs_text(b, env, lang) for b in {sp.expand(body): 0, neat(body): 0} if known(b)) if t]
    # multiplied out, as one writes a motion, unless that gets long
    return "= " + (said[0] if len(plainly(said[0])) <= 1.7 * len(plainly(said[-1])) else said[-1]) if said else "="


def signs_text(e, env, lang):
    """v_2 − g t: what is added comes first"""
    e = e.subs({x: sym(un.FIXED[str(x)]) for x in e.free_symbols if len(un.FIXED.get(str(x), "")) == 1 and un.FIXED[str(x)] not in env.values}, simultaneous=True)
    if {str(x) for x in e.free_symbols} & un.LETTERS:
        return function_text(e, env.units_now + [t for n in names_in(env.seen[0]) for t in env.typed.get(n, ())], {}, lang)
    w = Writer({}, lang)
    more = [t for t in sp.Add.make_args(e) if not t.could_extract_minus_sign()]
    if e.is_Add and w(e).startswith("-") and more:
        return w(sp.Add(*more)) + " " + re.sub("^-\\s*", "- ", w(e - sp.Add(*more)))
    return w(e)


def itself(toks):
    """x'(t), and nothing more: what x'(t) = d/dt (x(t)) says is what that is"""
    return ("op", "(") in toks[1:] and toks[-1] == ("op", ")") and toks[-2][0] == "let" and toks[-3] == ("op", "(") and all(t[0] == "let" or t in (("op", "'"), ("op", "_")) or t[0] in ("num", "open", "close") for t in toks[:-3])


def lasting(right, env, some, facts, v):
    """What a function is kept as: with the letters it was written with, so that a := 3 on a later line changes a·x too.
    As it is now where that can't be done, or would not say the same."""
    used = set(facts.get("used", ()))
    for n in used & {*env.funcs, *env.many}:  # y'(t) := d/dt (y(t)) goes by the letters of y
        used |= {str(x) for x in (env.funcs.get(n) or env.many[n])[1].free_symbols}
    letters = {n for n in used if n in env.values and n not in some}
    if not letters:
        return v
    late = env.bound(*some)
    late.late = frozenset(letters)
    try:
        r = Reader(right, late, {})
        body = r.expr()
        r.end()
        if len(late.errors) or is_vector(v) or not (body.free_symbols & {sym(n) for n in letters}):
            return v
        return body if sp.simplify(filled(env, body, *some) - v) == 0 else v
    except (sc.Timeout, MemoryError):
        raise
    except Exception:
        return v


def define(toks, env, asks=False):
    """-> True when the row says what a letter or a function is from here on"""
    d = definition(toks, env)
    if not d:
        return None
    name, var, right = d
    facts = {}
    sure = ("op", ":=") in toks and not asks
    if var is None:
        r = Reader(right, env, facts)
        v = r.expr()
        r.end()
        if not sure and {str(x) for x in v.free_symbols} - un.LETTERS or v.is_finite is False or (v.is_number and not v.is_finite):
            return None  # y = 2x + 1 is an equation
        if sym(name) in v.free_symbols:
            raise CalcError("%s can’t be made of itself: it has no value yet." % plain(name))
        if env.vectors and 0xA200 < ord(name[0]) < 0xA280 and v.has(sym(un.ZERO)):  # ΔT := 50 °C is a difference, 50 K
            v = sp.expand(v).subs(sym(un.ZERO), 0)
        env.values = {**env.values, name: v}
        env.funcs = {k: f for k, f in env.funcs.items() if k != name}
        env.many = {k: f for k, f in env.many.items() if k != name}
        env.decimals = env.decimals - {name}
        env.grids = {k: x for k, x in env.grids.items() if k != name}
    else:
        some = var if isinstance(var, tuple) else (var,)
        r = Reader(right, env.bound(*some), facts)
        v = r.expr()
        r.end()
        body = lasting(right, env, some, facts, v)
        form = in_signs(right, env, some, v)
        env.seen = (right, some, v)
        # another x(t) than before: what was set as its derivative belonged to the old one
        env.funcs = {**{k: f for k, f in env.funcs.items() if not (name in env.funcs and k != name and unprimed(k) == name)}, name: (var, body)}
        env.many = {k: f for k, f in env.many.items() if k != name}
        env.forms = {k: f for k, f in env.forms.items() if k in env.funcs and k != name}
        if form is not None and len(some) == 1:
            env.forms[name] = (var, form)
        if len(some) > 1:
            env.many[name] = env.funcs.pop(name)
        env.values = {k: x for k, x in env.values.items() if k != name}
        env.grids = {k: x for k, x in env.grids.items() if k != name}
        env.decimals = env.decimals - {name}
    if facts.get("decimal"):
        env.decimals = env.decimals | {name}
    env.angles -= {name}
    if var is None and env.vectors and in_degrees(right, env):
        env.angles.add(name)
    env.last = v
    return name, var, v, facts


_works = re.compile(r"\\frac\{d(?:[^{}]|\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\})*\}\{d|\\int|\\sum|\\prod|\\lim|'")


def worked_out(tex, facts, env, lang):
    """v(t) := d/dt y(t): what the derivative that the student wrote is"""
    right = tex.partition("=")[2]
    return row(right, "", env, lang)["rhs"] if _works.search(right) else ""


without = lambda facts: {"say": "There is no %s in what the derivative is taken of." % facts["without"]} if "without" in facts else {"say": "Read as %s s." % facts["moment"]} if "moment" in facts else {}


def row(tex, op, env, lang):
    asked = command(tex, op, env, lang) or solution(tex, env, lang, False, False)
    if asked:
        return asked
    toks = tokens(grids.flat(tex, bool(env.grids)))
    while toks and toks[-1] in (("op", "="), ("op", ","), ("op", ";")):  # "2 + 3 =" asks for the value
        toks.pop()
    tex = re.sub(r"(\s|\\ |\\,|=|,|;)+$", "", tex.strip())
    if not toks:
        raise CalcError("The line is empty.")
    if grids.speaks(toks, env):
        return grids.row(tex, toks, op, env, lang)
    lines = statements(toks)
    if len(lines) == 1:
        d = define(lines[0], env)
        if d:
            name, var, v, facts = d
            out = {"kind": "definition", "lhs": tex, "rhs": "", "ops": [], "op": "", "name": plain(name) + ("(%s)" % "; ".join(map(plain, var if isinstance(var, tuple) else (var,))) if var else "")}
            out.update(without(facts))
            if var is not None:
                out["rhs"] = worked_out(tex, facts, env.bound(*(var if isinstance(var, tuple) else (var,))), lang)
            elif v.free_symbols:
                out["rhs"] = worked_out(tex, facts, env, lang)
            elif not v.is_Rational:
                w = Writer(facts, lang)
                n = neat_number(v)
                out["rhs"] = ("= " + w(n) + " " if ops_of(n) < facts.get("steps", 0) else "") + (r"\approx " + w.near(v) if w.near(v) else "")
            elif facts.get("steps") and not (v.q == 1 and facts["steps"] < 1):
                out["rhs"] = "= " + Writer(facts, lang)(v)
            return out
    facts = {"angles": True} if env.vectors else {}
    rels = []
    for toks in lines:
        parts, found = cut(toks, lambda t: t in RELS)
        if not found:
            if len(lines) > 1:
                raise CalcError("One of these is not an equation.")
            return expression(tex, toks, op, env, lang)
        if len(parts) > 2 and any(RELS[f] in ("=", "!=") for f in found):
            raise CalcError("Write only one equation on a line.")
        sides = []
        for p in parts:
            if not p:
                raise CalcError("One side of the equation is empty.")
            r = Reader(p, env, facts)
            sides.append(r.expr())
            r.end()
        if facts.get("plus_c"):
            raise CalcError("Write the integral on a line of its own.")
        for k, f in enumerate(found):
            rels.append(KIND[RELS[f]](sides[k], sides[k + 1], evaluate=False))
    if any(r.has(oo, -oo, sp.zoo, S.NaN) for r in rels):
        raise CalcError("This has no value.")
    w = Writer(facts, lang)
    letters = by_choice({str(s) for r in rels for s in r.free_symbols})
    out = {"kind": "equation", "lhs": tex, "ops": [], "op": ""}
    if not letters:
        t = [truth(r) for r in rels]
        if None in t:
            raise CalcError("There is no way to tell whether this is true.")
        return {**out, "kind": "truth", "rhs": r"\quad " + (w.words("(true)", "(tosi)") if all(t) else w.words("(false)", "(epätosi)")), "true": all(t)}
    if len(rels) > 1:
        return {**out, **drop_none(system(rels, w, facts))}
    rel = rels[0]
    if len(parts) == 2 and isinstance(rel, sp.Eq) and itself(parts[0]) and same_value(rel.lhs, rel.rhs) and not pieces.has(rel.rhs):
        env.seen = (parts[1], (), rel.rhs)
        t = w(neat(rel.rhs))
        return {**out, "rhs": "" if plainly(t) == plainly(tex.rpartition("=")[2]) else "= " + t}
    if len(letters) > 1:
        if not isinstance(rel, sp.Eq):
            raise CalcError("Inequalities with more than one letter are not solved yet.")
        # y = 2x + 1 is solved for x: for y it already is
        first = letters[0]
        name = op.partition(":")[2] if op.startswith("solve:") else first
        if name not in letters:
            name = first
        out["ops"] = ["solve:" + n for n in letters[:6]]
        out["op"] = "solve:" + name
    else:
        name = letters[0]
        diff = rel.lhs - rel.rhs
        # true for every value? (as far as both sides have one)
        if same_value(rel.lhs, rel.rhs) and sp.simplify(diff) == 0:
            if isinstance(rel, (sp.Eq, sp.Le, sp.Ge)):
                if any(facts.get(x) for x in ("above", "least")) and (more := left_out([sp.Ge(S.One, S.Zero, evaluate=False)], sym(name), facts)):
                    return {**out, "rhs": r"\Leftrightarrow\ " + inequality_text(all_of(more, sym(name)), more, sym(name), w), "say": "True wherever both sides have a value."}
                gone = lost_values(facts.get("under", []), S.Zero, name)
                extra = "".join(r",\ %s \ne %s" % (name, w(g)) for g in gone)
                return {**out, "rhs": r"\Leftrightarrow\ %s \in \mathbb{R}" % name + extra, "say": "True for every value."}
            return {**out, "rhs": r"\Leftrightarrow\ " + nothing(None, w)}
        if isinstance(rel, sp.Eq):
            num = sp.numer(sp.together(diff))
            if num.is_polynomial(sym(name)) and sp.degree(num, sym(name)) >= 2:
                out["ops"] = ["real", "complex"]
                if op == "complex":
                    return {**out, "op": op, **complex_roots(rel, name, w)}
    return {**out, **drop_none(solve_one(rel, name, w, facts))}


drop_none = lambda d: {k: v for k, v in d.items() if v is not None and k != "none"}


# ---------------------------------------------------------------- a formula of the answer that is being written

LIVE_BEFORE = 150  # formulas in front of it
LIVE_TIMEOUT = 3
UNKNOWNS = {"x", "y", "z"}  # x = 2 in an answer is a solution or a case, not what x is from here on


# ---------------------------------------------------------------- physics: a value is an amount of a unit (units.py)

def quantity(toks, env):
    """-> (its value, the facts, the letters in it that nobody gave a value)"""
    facts = {}
    r = Reader(toks, env, facts)
    e = r.expr()
    r.end()
    return e, facts, {str(x) for x in e.free_symbols} - un.LETTERS


def amount(e, toks=(), typed=()):
    if e == 0:
        # 5 m − 5 m is 0 m; of 0 · 5 m nobody can tell from the 0
        one = len(set(typed)) == 1 and typed[0] in un.UNITS and all(t[0] in ("num", "let") or t in (("op", "+"), ("op", "-")) for t in toks)
        return e, un.UNITS[typed[0]][1] if one else (0,) * 6, False
    m = un.measured(e)
    if m == "scale":
        raise CalcError("A temperature in °C can’t be multiplied. Write it in kelvins, or a difference as 60 K.")
    if m is None:
        half = un.powers_of(e)
        raise CalcError(HALF_LEFT if half and any(x.q == 2 for x in half) else NO_FIT)
    return m


def unit_for(m, typed, steps=9):
    """the unit a result is written with. A temperature stays in °C when it was given so; 20 °C alone is asked in kelvins"""
    if m[2]:
        return un.Unit([(un.CELSIUS, 1)]) if un.CELSIUS in typed and (len(set(typed)) > 1 or steps > 2) else un.Unit([("K", 1)])
    return un.best(m[1], typed)


def in_unit(m, unit):
    """the number of that unit in it"""
    number, powers, place = m
    if unit.celsius:
        return number - un.ZERO_C
    return number / unit.factor


def written_in(m, unit, facts, op, lang):
    """-> the parts of the result: [("=" or "~", the LaTeX)], and the same as a row says it"""
    tail = r"\ " + unit.tex() if unit.parts else ""
    env = Env()
    env.values = {PURE: in_unit(m, unit)}
    env.decimals = {PURE} if facts.get("decimal") else set()
    r = expression(PURE, tokens(PURE), op, env, lang)
    if facts.get("comma"):
        r["rhs"] = re.sub(r"(?<=\d)\.(?=\d)", "{,}", r["rhs"])
    parts = [("~" if p.startswith("\\") else "=", re.sub(r"^(?:=|\\approx)\s*", "", p).strip()) for p in re.split(r"(?=(?:= |\\approx ))", r["rhs"]) if p.strip()]
    return [(rel, (in_brackets(short(t)) if tail else short(t)) + tail) for rel, t in parts], r


def in_brackets(t):
    """(3 + 4i) Ω: the unit belongs to both"""
    depth = 0
    for m in re.finditer(r"\\left|\\right|[{}]|(?<!^)[+-]", t):
        depth += {"\\left": 1, "{": 1, "\\right": -1, "}": -1}.get(m.group(0), 0)
        if depth == 0 and m.group(0) in "+-" and t[:m.start()].strip():
            return r"\left(%s\right)" % t
    return t


def short(t):
    """300000000 is 3 · 10^8, with every digit it has"""
    m = re.fullmatch(r"(-?)(\d{7,})", t)
    n = m and m.group(2).rstrip("0")
    if not n or len(n) > 6:
        return t
    return r"%s%s \cdot 10^{%d}" % (m.group(1), n[0] + "." + n[1:] if n[1:] else n, len(m.group(2)) - 1)


PURE = "\u13a6"  # stands for the number in front of a unit


_plain = r"\d+(?:(?:\{,\}|[.,])\d+)?"
_angle = re.compile(r"(\\(?:sin|cos|tan|cot)\s*(?:\^\s*(?:\{\d\}|\d)\s*)?(?:\\ )?)(\\left\(|\()?\s*(%s|\\[a-z]+(?![A-Za-z]))\s*(\\right\)|\))?" % _plain)

_greek = {"\\alpha": "α", "\\beta": "β", "\\gamma": "γ", "\\delta": "δ", "\\theta": "θ", "\\varphi": "φ", "\\phi": "φ", "\\omega": "ω"}



# arctan(3/4) alone: an angle, which physics has in degrees
arc = lambda line: re.fullmatch(r"\s*\\(?:arc(?:sin|cos|tan)|(?:sin|cos|tan)\s*\^\s*\{-1\})\s*(?:\\left\((?:(?!\\right\)[^)]*\\left\().)*\\right\)|%s|\\frac\{[^{}]*\}\{[^{}]*\})[\s=]*" % _plain, line)


def in_degrees(toks, env):
    """is it an angle that is said in degrees: arcsin(…), 30°, 90° − α, α/2 with such an α"""
    terms = cut(toks, lambda t: t in (("op", "+"), ("op", "-")))[0]

    def one(t):
        while t and (t[0][0] == "num" or t[0] == ("cmd", "cdot")) and t[1:2] and t[1] not in (("op", "°"), ("op", "^")):
            t = t[1:]
        if not t:
            return False
        if t[0][0] == "cmd" and t[0][1] in ("arcsin", "arccos", "arctan"):
            return t[1:2] == [("op", "(")] and Reader(t, env, {}).ends_at(2) == len(t) or len(t) == 2
        if t[0] == ("cmd", "frac") and t[1:2] == [("open", "{")]:
            r = Reader(t, env, {})
            r.k = 1
            over, under = r.group(), r.group()
            return r.k == len(t) and all(x[0] == "num" for x in under) and in_degrees(over, env)
        if t[0][0] == "num":
            return t[1:] in ([("op", "°")], [("op", "^"), ("cmd", "circ")], [("op", "^"), ("open", "{"), ("cmd", "circ"), ("close", "}")])
        if t[0][0] == "let" or t[0][1] in GREEK:
            name, rest = letter_of(t)
            return not rest and name in env.angles
        return False

    return bool(toks) and all(one(t) for k, t in enumerate(terms) if t or k)


def angle(e, facts, lang):
    v = sp.nsimplify(sp.simplify(e * 180 / sp.pi)) if (e / sp.pi).is_Rational else e * 180 / sp.pi
    rel, t = written_in((v, (0,) * 6, False), un.Unit([]), facts, "decimal", lang)[0][-1]
    return {"rhs": ("= " if rel == "=" else r"\approx ") + t + r"^{\circ}", "ops": [], "op": ""}


def together(m):
    """1 h 20 min → (1 h + 20 min), when each unit is a smaller one of the same kind"""
    got = re.findall(r"(%s)((?:\s|\\[ ,])*)([\u1401-\u1600])" % _plain, m.group(0))
    kinds = [un.UNITS.get({v: k for k, v in un.CHAR.items()}[u], (0, None)) for *_, u in got]
    if any(k[1] != kinds[0][1] for k in kinds) or any(a[0] <= b[0] for a, b in zip(kinds, kinds[1:])):
        return m.group(0)
    return r"\left(%s\right)" % "+".join(n + u for n, _, u in got)


def degrees(line, env):
    """sin 30 is meant in degrees, and so is sin α after α = 30. What was worked out, sin(ωt), stays in radians.
    -> the line, and what to say about it"""
    said = []
    # 1 1/2 h and 1 h 20 min are sums, as they are said
    line = re.sub(r"(?<![\d^{_.,}])(\d+)(?:\s|\\[ ,])*\\frac\s*\{(\d+)\}\s*\{(\d+)\}", lambda m: r"\left(%s+\frac{%s}{%s}\right)" % m.groups() if int(m.group(2)) < int(m.group(3)) and re.search(r"\s|\\[ ,]", m.group(0).partition(r"\frac")[0]) else m.group(0), line)
    line = re.sub(r"%s(?:\s|\\[ ,])*[\u1401-\u1600](?:(?:\s|\\[ ,])*%s(?:\s|\\[ ,])*[\u1401-\u1600](?![\u1401-\u1600]))+(?!\s*\^)" % (_plain, _plain), together, line)
    # 1,2 10^3: the sign is often left out there
    line = re.sub(r"(?<![\d^{_.,])(%s)(?:\s|\\[ ,])+(?=10\s*\^)" % _plain, r"\1\\cdot ", line)

    def turn_(m):
        fn, a, what, b = m.groups()
        after = re.sub(r"^(?:\s|\\ )+", "", line[m.end():])
        name = what if what[0] == "\\" else ""
        if bool(a) != bool(b) or not a and re.match(r"[\d^°/(!]|\\(?:circ|deg|pi|left)", after) or name and name not in env.bare:
            return m.group(0)
        said.append("%s = %s°" % (what.replace("{,}", ","), what.replace("{,}", ",")) if not name else _greek.get(name, plain(name)) + " = %s°" % env.bare[name])
        return "%s\\left(%s\\cdot 1^{\\circ}\\right)" % (fn, what)

    return _angle.sub(turn_, line), list(dict.fromkeys(said))


def bare(name, line, env):
    """remembers that a letter was given as a number alone: α = 30"""
    m = re.fullmatch(r"\s*(%s)\s*" % _plain, re.sub(r"\\ ", " ", line.rpartition("=")[2]))
    env.bare.pop(name, None)
    if m:
        env.bare[name] = m.group(1).replace("{,}", ",")


def amounts(tex, op, env, lang, fold=False):
    """A row of the calculator in physics: like row(), but its plain letters are units and constants."""
    try:
        out = fitting(tex, op, env, lang, fold)
    except CalcError as e:
        # Ek = …: a name of two letters is written with an index
        m = re.match(r"\s*([A-Z])([a-zA-Z]{1,3})\s*:?=", tex)
        if m and "has no value yet" in str(e) and str(e)[0] in m.group(0):
            raise CalcError("%s is read as %s. For one name write %s_%s." % (m.group(1) + m.group(2), " · ".join(m.group(1) + m.group(2)), m.group(1), m.group(2)))
        raise
    if (lang == "fi" or env.comma) and not re.search(r"\d\.\d", tex):
        out["rhs"] = re.sub(r"(?<=\d)\.(?=\d)", "{,}", out.get("rhs") or "")
    return {n: un.back(v) if isinstance(v, str) else [un.back(x) for x in v] if isinstance(v, list) else v for n, v in out.items()}


# the letters that are functions in the lines above, as they are typed: s of s(t) := …
called = lambda env: {chr(ord(n) - 0xA100) if len(n) == 1 and 0xA100 < ord(n) < 0xA180 else n for n in map(unprimed, [*env.funcs, *env.many])}


# the letters with a value that would be a unit or a constant without it: F after F := 5N
lettered = lambda env: {chr(ord(n) - 0xA100) if ord(n) > 0xA100 else n for n in [*env.values, *env.grids, *env.written] if len(n) == 1 and (0xA100 < ord(n) < 0xA180 or n.isascii())}


def undecided(found):
    """V·2: volts or a letter of one's own? Never guessed: volts are taken only when they are asked for"""
    lone = next((n for *_, kind, n in found if kind == "guess"), None)
    if lone:
        raise CalcError("Is %s a unit or your own letter? Write 1%s for the unit, or say on a line above what your %s is." % ((lone,) * 3))


def scanned(tex, env, fold):
    """the line as it is read here. A letter that nothing decides is one's own when a later line says what it is."""
    read = lambda names: un.scan(grids.flat(tex, bool(env.grids)), fold, time="t" in env.values, funcs=called(env), names=names)
    line, found = read(lettered(env))
    lone = {n for *_, kind, n in found if kind == "guess"} & env.coming
    return read(lettered(env) | lone) if lone else (line, found)


TRIED = ("s", "m", r"\frac{m}{s}", r"\frac{m}{s^2}", "kg", "N", r"\frac{N}{m}", "J", "A", "V", r"\Omega", "C", "K")
NO_FIT = "These units don’t go together."
HALF_LEFT = "A square root of a unit is left over."


class Unfit(CalcError):
    """Units that can't be added: nothing is worked out with them, and the one that was left out can be offered (missing)"""


@functools.lru_cache(maxsize=None)
def tried(unit):
    """a unit of TRIED as (how much of the base units it is, their powers)"""
    r = Reader(tokens(un.scan("1" + unit)[0]), Env(), {})
    v = r.expr()
    r.end()
    return tuple(map(float, un.measured(v)[:1])) + (un.measured(v)[1],)


def scales_well(v, free=()):
    """-> a check: do the units of v fit when its free letters are these amounts, [(number, powers)]? With numbers only: in
    twice as long metres an amount is some power of two smaller, and a sum of metres and seconds is not. None: can't be said."""
    if is_vector(v) or has_error(v) or pieces.has(v) or v.has(sym(un.ZERO)):
        return None
    base = list(un.BASE.values())
    if {str(x) for x in v.free_symbols} - set(base) - {str(x) for x in free}:
        return None
    try:
        fx = sp.lambdify([sym(b) for b in base] + [sym(str(x)) for x in free], v, modules=[{"Abs": abs}, "cmath"])
    except Exception:
        return None

    def fits(amounts):
        def at(units):
            return complex(fx(*units, *(n * math.prod(u ** p for u, p in zip(units, powers)) for n, powers in amounts)))
        try:
            one = [1.1 + 0.13 * k for k in range(len(base))]
            first = at(one)
            for k in range(len(base)):
                twice, more = (at([u * f if i == k else u for i, u in enumerate(one)]) for f in (2, 4))
                if abs(first) < 1e-300:
                    if abs(twice) > 1e-300:
                        return False
                    continue
                power = twice / first
                if abs(more / twice - power) > 1e-7 * abs(power) or abs(math.log2(abs(power)) % 1 - 0.5) < 0.4999:
                    return False
        except (ArithmeticError, ValueError):
            return True
        except Exception:
            return None
        return True

    return fits


NOTHING = (0,) * len(un.BASE)


def needed(v, x):
    """what x could measure so that the terms of a sum fit, by the powers of x in them: V of 24 J·l/V + 3 J is a volume"""
    out = []
    for e in sp.preorder_traversal(v):
        if not e.has(x) or not isinstance(e, (sp.Add, sp.Function, sp.exp)):
            continue
        terms = [(S.Zero, NOTHING)] if not isinstance(e, sp.Add) else []
        for y in sp.expand(e).args if isinstance(e, sp.Add) else [e.args[0]]:
            number, n = y.as_coeff_exponent(x)
            powers = un.powers_of(number)
            if n.is_Rational and powers and not number.has(x):
                terms.append((n, powers))
        out += [tuple(float((q - p) / (n - m)) for p, q in zip(a, b)) for i, (n, a) in enumerate(terms) for m, b in terms[:i] if n != m]
    return list(dict.fromkeys(out))[:8]


def unfit(v):
    """are units added up in it that don't go together, whatever its letter measures?"""
    letters = {str(x) for x in v.free_symbols} if not is_vector(v) else set()
    own = letters - un.LETTERS
    fits = scales_well(v, sorted(own)) if letters & un.LETTERS and len(own) < 2 else None
    # numbers with a unit in front of √, too: only a plain no counts
    return bool(fits) and all(fits([(n * 2.3, p)] * len(own)) is False for n, p in [(1, NOTHING), *((1, p) for x in own for p in needed(v, sym(x))), *(map(tried, TRIED) if own else ())])


def fitting(tex, op, env, lang, fold):
    """A line in physics. Metres and seconds that are added up in it are never shown as a result."""
    env.seen = None
    try:
        out = amounts_in(tex, op, env, lang, fold)
    except CalcError as e:
        raise Unfit(str(e)) if str(e) in (NO_FIT, HALF_LEFT) else e
    if env.seen and unfit(filled(env, env.seen[2], *env.seen[1])):
        raise Unfit(NO_FIT)
    return out


def amiss(env):
    """what is wrong with the units, where one place alone says it: an exponent or a sine of an amount"""
    v = env.seen and filled(env, env.seen[2], *env.seen[1])
    if not isinstance(v, sp.Expr):
        return ""
    whole_ = lambda x: (p := un.powers_of(x)) and any(p)
    for f in sp.preorder_traversal(v):
        if isinstance(f, (sp.Pow, sp.exp)) and whole_(f.exp):
            return "An exponent can’t have a unit."
        if isinstance(f, sp.Function) and not isinstance(f, (sp.Abs, sp.exp, sp.Max, sp.Min, sp.sign)) and f.args and whole_(f.args[0]):
            return "%s takes a number, not an amount with a unit." % {"log": "ln", "asin": "arcsin", "acos": "arccos", "atan": "arctan"}.get(f.func.__name__, f.func.__name__)
    return ""


def missing(tex, env, lang, fold):
    """The one number without a unit, and the one unit, with which the line fits: (the name it was given to or None, the
    number, where it ends in the line, the unit). None when there is no such pair, or more than one."""
    until = sc.time.monotonic() + 0.6

    def read(line, late=()):
        toks = tokens(scanned(line, env, fold)[0])
        while toks and toks[-1] == ("op", "="):
            toks.pop()
        d = definition(toks, env)
        some = d[1] if d and isinstance(d[1], tuple) else (d[1],) if d and d[1] else ()
        now = env.bound(*some)
        now.late, now.asking = frozenset(late), True
        out = 0
        for k, side in enumerate([d[2]] if d else cut(toks, lambda t: t in RELS)[0]):
            r = Reader(side, now, {})
            v = r.expr()
            r.end()
            out = v if k == 0 else out - v
        return out, some

    bare = {n for n, v in env.values.items() if v.is_number and v != 0}
    try:
        places = [(*read(tex, bare), {})]
    except CalcError:
        places = []
    if not places or not unfit(filled(env, places[0][0], *places[0][1])):  # solve(…) of a function that is wrong already
        places = [(f, (x,), {}) for x, f in env.funcs.values() if unfit(filled(env, f, x))][:1]
        tex = ""
    if not places:
        return None
    spare = "\ue0ff"
    for m in un.NUM.finditer(tex):
        before, after = tex[:m.start()], tex[m.end():]
        # not a power, an index, a plain fraction, or what has a unit already
        if re.search(r"[\^_]\s*\{?\s*-?\s*$|/\s*$|\\frac\s*\{?\s*$|\\frac\s*(?:\{[^{}]*\}|\d)\s*\{?\s*$|\d$", before):
            continue
        u = re.match(r"(?:\s|\\ |\\,)*([A-Za-zµ]+)", after)
        if re.match(r"\s*(?:\\ |\\,)*\s*(?:\^|\\frac\{[A-Za-z]+\}\{|\\circ|°)", after) or u and un.unit_at(u.group(1), 0, fold)[1] and u.group(1)[0] not in "gt":
            continue
        try:
            places.append((*read(tex[:m.end()] + r"\cdot " + spare + r"\cdot 1" + after if re.match(r"\s*[A-Za-z]", after) else tex[:m.end()] + r"\cdot " + spare + after), {"at": m.end(), "number": m.group(0)}))
        except CalcError:
            continue
    found = []
    for body, some, at in places:
        for n in [sym(spare)] if at else [x for x in body.free_symbols if str(x) in bare and str(x) not in some]:
            if n not in body.free_symbols:
                continue
            given = filled(env, body, *some, str(n))
            own = sorted({str(x) for x in given.free_symbols} - un.LETTERS - {str(n)})
            fits = scales_well(given, [str(n), *own]) if len(own) < 2 else None
            if not fits or sc.time.monotonic() > until:
                return None
            number = 1.0 if at else float(env.values[str(n)])
            for unit in TRIED:
                size, powers = tried(unit)
                others = [tried("s")] if own == ["t"] else [(1, NOTHING), *(map(tried, TRIED) if own else ())]
                if any(fits([(number * size, powers), *[(k * 2.3, p)] * len(own)]) for k, p in others):
                    found.append((None, at["number"], at["at"], unit) if at else (str(n), env.values[str(n)], None, unit))
            if len(found) > 1:
                return None
    return found[0] if found else None


def usual(env, was):
    """is what the line came to (was: the values before it) something that physics measures? None: that can't be read off"""
    v = env.seen[2] if env.seen else next((v for n, v in env.values.items() if n not in was or was[n] is not v), None)
    p = un.powers_of(v) if isinstance(v, sp.Expr) else None
    return p and tuple(p) in un.USUAL


_unit_over = re.compile(r"(?:\\d?frac\s*\{\s*([A-Za-zµ]+)\s*\}\s*\{|(?<![A-Za-z\\])([A-Za-zµ]+)\s*/)\s*$")


def meant(tex, env, lang, fold, strange=False):
    """√(2h/g) after h := 45 m: right behind a number h is an hour. When only the student's own h fits it is offered, as
    a missing unit is -> (the letter, the line with \\h), or None. strange: with the unit the line has a result, but one that
    nobody measures (2h/g in s³/m): the letter is offered beside it when that gives something usual"""
    both = [(a, b, n) for a, b, kind, n in scanned(tex, env, fold)[1] if kind == "both"]
    if not both or env.grids:
        return None
    # the h of km/h stays the hour when another one can be the letter
    speed = [q for q in both if (m := _unit_over.search(tex[: q[0]])) and un.unit_at(m.group(1) or m.group(2), 0)[0] == (m.group(1) or m.group(2))]
    for letters in ([q for q in both if q not in speed], both) if speed else (both,):
        new = tex
        for a, b, n in reversed(letters):
            new = new[:a] + r"\text{%s}" % n + new[b:]
        now = env.bound()
        now.funcs, now.many, now.forms, now.typed, now.wrote, now.spoilt, now.needs = map(dict, (env.funcs, env.many, env.forms, env.typed, env.wrote, env.spoilt, env.needs))
        try:
            assigned(new, now, lambda tex, e: amounts(tex, "", e, lang, fold))
        except CalcError:
            continue
        if letters and (not strange or usual(now, env.values)):
            return letters[0][2], new
    return None


def offered(found, k, rows, before):
    """How the number that has no unit is written with it: {was, tex: the line now and then, row: its place in the window,
    name, said}"""
    name, v, at, unit = found
    if name is None:
        tex = rows[k]
        number = un.NUM.search(tex, next(m.start() for m in un.NUM.finditer(tex) if m.end() == at)).group(0)
        return {"row": k, "was": tex, "tex": tex[:at] + r"\ " + unit + " " + tex[at:], "number": number, "unit": unit, "said": number + r"\ " + unit}
    whose = un.back(plain(name))
    flat = lambda t: re.sub(r"[\s{}]|\\ |\\(?=[A-Za-z]$)|\\text(?=\{)", "", t)
    for row_, tex in [*((n, rows[n]) for n in range(k, -1, -1)), *((None, b) for b in reversed(before))]:
        m = re.match(r"([^=:]*?)\s*(?::=|=|\\approx(?![a-z]))", tex)
        if not m or flat(m.group(1)) != flat(whose):
            continue
        rest = re.sub(r"(?:\s|\\ |\\,|~)+$", "", tex[m.end():])
        last = re.search(r"(?:=|\\approx(?![a-z]))\s*(-?%s)$|^\s*(-?%s)$" % (un.NUM.pattern, un.NUM.pattern), rest)
        said = (last.group(1) or last.group(2)) if last else decimal_text(sp.Rational(str(sp.N(v, 4)))) or str(sp.N(v, 4))
        said = said.replace(".", "{,}") if re.search(r"\d(?:\{,\}|,)\d", rest) else said
        new = rest + r"\ " + unit if last else rest + r"\approx " + said + r"\ " + unit
        return {"row": row_, "was": tex, "tex": tex[:m.end()] + new, "name": whose, "number": said, "unit": unit, "said": "%s = %s\\ %s" % (whose, said, unit)}
    return None


def amounts_in(tex, op, env, lang, fold):
    env.vectors = True
    asked = command(tex, op, env, lang, True, fold) or solution(tex, env, lang, fold)
    if asked:
        return asked
    line, found = scanned(tex, env, fold)
    for m in re.finditer(r"\\frac\{d(?:[^{}]|\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\})*\}\{d\s*([A-Za-z])(?![A-Za-z])" + (r"|d\s*([a-z])\s*=?\s*$" if "\\int" in tex else ""), tex):
        by = m.group(1) or m.group(2)
        if by != "t" and by in un.UNITS and un.own(by) not in line:
            raise not_own(un.CHAR[by])  # d/dh of h², where h is an hour
    line, turned_ = degrees(line, env)
    toks = tokens(line)
    while toks and toks[-1] in (("op", "="), ("op", ","), ("op", ";")):
        toks.pop()
    if not toks:
        raise CalcError("The line is empty.")
    typed = [n for *_, kind, n in found if kind == "unit"]
    fixed = list(dict.fromkeys(n for *_, kind, n in found if kind == "const" and un.CHAR["const " + n] not in env.values and not line.lstrip().startswith(un.CHAR["const " + n] + ":=")))
    fixed += ["c"] * ("c" not in fixed and bool({unprimed(n) for n in names_in(toks)} & env.light))
    typed += ["N"] * bool(fixed)  # a constant is in the units of the SI
    says = turned_ + ["%s = %s" % ({r"\sigma_B": "σ_B"}.get(n) or plain(n), plain_unit(un.CONSTANTS[n][2], "fi" if env.comma else lang)) for n in fixed]
    env.units_now = typed
    note = {"say": ", ".join(says)} if says else {}
    if grids.speaks(toks, env):
        undecided(found)
        out = grids.row(tex, toks, op, env, lang, typed, True)
        return {**out, **({"say": " ".join(x.rstrip(".") + "." for x in (out.get("say"), note["say"]) if x)} if note else {})}
    said = re.sub(r"(\s|\\ |\\,|=|,|;)+$", "", tex.strip())
    lines = statements(toks)
    if any(kind == "guess" for *_, kind, _ in found) and not (len(lines) == 1 and turn(lines[0], line, env, lang)):
        undecided(found)
    if len(lines) == 1:
        d = define(lines[0], env)
        if d:
            name, var, v, facts = d
            out = {"kind": "definition", "lhs": said, "rhs": "", "ops": [], "op": "", "name": un.back(plain(name)), **note}
            if var is None:
                bare(name, line, env)
                env.typed[name] = [*typed, *(t for n in facts.get("used", ()) for t in env.typed.get(n, ()))]
                right = line.partition("=")[2]
                # v = 5 m/s says it already
                if {str(x) for x in v.free_symbols} - un.LETTERS:
                    pass
                elif arc(right) or name in env.angles and facts.get("used"):
                    out.update(angle(v, facts, lang))
                elif facts.get("used") or len(un.NUM.findall(re.sub(r"\^\s*(?:\{[^{}]*\}|\d)|\\cdot\s*10(?=\^)", "", right))) > 1 or fixed:
                    out.update(told_amount(v, facts, env.typed[name], op, lang, env=env))
            else:
                names = [*typed, *(t for n in facts.get("used", ()) for t in env.typed.get(n, ()))]
                env.typed[name] = names
                out["rhs"] = "= " + function_text(v, names, facts, lang) if set(map(str, v.free_symbols)) & un.LETTERS and _works.search(line.partition("=")[2]) else worked_out(line, facts, env.bound(*(var if isinstance(var, tuple) else (var,))), lang)
            return {**out, **without(facts)}
        turned = turn(lines[0], line, env, lang)
        if turned:
            return {"kind": "number", "lhs": said, "ops": [], "op": "", **note, **turned}
    if len(lines) == 1 and not cut(lines[0], lambda t: t in RELS)[1]:
        e, facts, left = quantity(lines[0], env)
        env.seen = (lines[0], (), e)
        if left and (_works.search(line) or itself(lines[0])) and {str(x) for x in e.free_symbols} & un.LETTERS:
            return {"kind": "number", "lhs": said, "rhs": "= " + function_text(e, typed + [t for n in facts.get("used", ()) for t in env.typed.get(n, ())], facts, lang), "ops": [], "op": "", **note}
        if left and (e.free_symbols and {str(x) for x in e.free_symbols} & un.LETTERS):
            raise CalcError("%s has no value yet. Write it on a line above: %s := …" % ((un.back(plain(by_choice(left)[0])),) * 2))
        if not left:
            typed += [t for n in facts.get("used", ()) for t in env.typed.get(n, ())]
            if arc(line) or in_degrees(lines[0], env) and any(t[0] == "let" or t[1] in GREEK for t in lines[0]):
                return {"kind": "number", "lhs": said, **angle(e, facts, lang), **note}
            out = {"kind": "number", "lhs": said, **(got := told_amount(e, facts, typed, op, lang, lines[0], env)), **({"say": "%s. %s" % (got["say"].rstrip("."), note["say"])} if "say" in got and note else note), **without(facts)}
            # 20 °C = 20 °C is no news, but it can be turned into another unit
            just = un.single(tex)
            if just and plainly(out["rhs"].lstrip("= ").replace("{,}", ".")) == plainly(" ".join(just).replace("{,}", ".")):
                out["rhs"] = ""
            return out
    elif {n for ts in lines for n in names_in(ts)} & ({unprimed(n) for n, (x, f) in [*env.funcs.items(), *env.many.items()] if set(map(str, filled(env, f, x).free_symbols)) & un.LETTERS} | set(un.VALUE) | {n for n, v in env.values.items() if set(map(str, v.free_symbols)) & un.LETTERS}):
        if len(lines) > 1:
            raise CalcError("Write only one equation on a line.")
        return {"kind": "equation", "lhs": said, "ops": [], "op": "", **solved(lines[0], env, typed, lang), **note}
    out = row(line, un.scan(op, time="t" in env.values)[0] if op.startswith("solve:") else op, env, lang)
    return {**out, "lhs": said if plainly(out["lhs"]) == plainly(line) else out["lhs"], **note}


def by_terms(e, typed, facts, lang):
    """10 m/s^2 · t + 3 m/s: the terms of a function whose numbers have units, highest power first"""
    own = [x for x in e.free_symbols if str(x) not in un.LETTERS]
    terms, sums = [], {}
    for term in sp.Add.make_args(sp.expand(e)):
        number, rest = term.as_independent(*own, as_Add=False)
        for k, (had, x) in enumerate(sums.get(rest, [])):  # 4.85 m/s + √… m/s is one amount
            if un.measured(had + number) not in (None, "scale"):
                sums[rest][k] = (had + number, x)
                break
        else:
            sums.setdefault(rest, []).append((number, rest))
    for number, rest in (t for of in sums.values() for t in of):
        if number == 0:
            continue
        m = amount(number)
        text = written_in(m, un.best(m[1], typed), facts, "", lang)[0][-1][1]
        if rest != 1:
            text = {"1": "", "-1": "-"}.get(text, text + r"\cdot ") + Writer(facts, lang)(rest)
        terms.append((-sp.total_degree(rest, *own) if rest.is_polynomial(*own) else 0, text))
    out = " + ".join(t for _, t in sorted(terms, key=lambda x: x[0]))
    return out.replace("+ -", "- ") or "0"


def plain_unit(tex, lang):
    up = str.maketrans("-0123456789", "⁻⁰¹²³⁴⁵⁶⁷⁸⁹")
    tex = re.sub(r"\\frac\{(.*)\}\{(.*)\}", r"\1/\2", tex).replace("{,}", "," if lang == "fi" else ".").replace(r"\cdot", " · ").replace(r"\ ", " ")
    return re.sub(r"\^(?:\{(-?\d+)\}|(\d))", lambda m: (m.group(1) or m.group(2)).translate(up), tex).replace("\\Omega", "Ω").replace("\\mu ", "µ").replace("\\min", "min")



def told_vector(e, facts, typed, op, lang, env):
    """(3i + 4j) N, or (3; 4) N where a vector was written so"""
    all_ = parts_of(e)
    ms = [amount(x) for x in all_ if x != 0]
    if any(m[1] != ms[0][1] or m[2] for m in ms):
        raise CalcError("These units don’t go together.")
    unit = un.best(ms[0][1], typed)
    if unit.text() == "J":  # a torque is no energy
        unit = un.Unit([("N", 1), ("m", 1)])
    asked = un.written(op[5:]) if op.startswith("unit:") else None
    if asked and asked.powers == ms[0][1]:
        unit = asked
    exact = op == "exact" or op != "decimal" and all(simple(in_unit(m, unit)) for m in ms)
    near, texts = False, []
    for x in all_:
        if x == 0:
            texts.append("0")
            continue
        parts, _ = written_in(amount(x), bare_unit(unit), facts, "", lang)
        rel, t = parts[0] if exact else parts[-1]
        near = near or rel == "~"
        texts.append(t.strip())
    if env.pairs:
        said = r"\left(%s\right)" % r";\ ".join(texts if texts[2] != "0" else texts[:2])
        alone = False
    else:
        terms = [("" if t == "1" else "-" if t == "-1" else t) + a for t, a in zip(texts, (r"\vec{i}", r"\vec{j}", r"\vec{k}")) if t != "0"]
        said = " + ".join(terms).replace("+ -", "- ")
        alone = len(terms) == 1
        said = said if not unit.parts or alone else r"\left(%s\right)" % said
    tail = r"\ " + unit.tex() if unit.parts else ""
    others = [n for n in un.others(ms[0][1], unit, False)][:3]
    ops = [*(["exact", "decimal"] if any(not in_unit(m, unit).is_Integer for m in ms) else []), *("unit:" + n for n in others)]
    return {"rhs": (r"\approx " if near else "= ") + said + tail, "ops": ops if len(ops) > 1 else [], "op": op if op in ops else ""}


def bare_unit(unit):
    """the same size with nothing to write"""
    u = copy.copy(unit)
    u.parts = []
    return u


def told_amount(e, facts, typed, op, lang, toks=(), env=None):
    if has_error(e):
        return told_error(e, facts, typed, op, lang)
    if is_vector(e):
        return told_vector(e, facts, typed, op, lang, env)
    try:
        m = amount(e, toks, typed)
    except CalcError:
        if not facts.get("kelvins") or not e.has(sym(un.ZERO)):
            raise
        return {**told_amount(e.subs(sym(un.ZERO), 1), {**facts, "kelvins": False}, typed, op, lang, toks, env), "say": "The temperature was taken in kelvins."}
    now = unit_for(m, typed, facts.get("steps", 0))
    first = now
    others = [n for n in un.others(m[1], now, m[2]) if n == now.text() or m[2] or "unit:" + n == op or 0.01 <= abs(value(in_unit(m, un.written(n)))) < 1000000][:4]
    asked = un.written(op[5:]) if op.startswith("unit:") else None
    if asked and (asked.powers == m[1]):
        now = asked
    parts, r = written_in(m, now, facts, op if op in ("exact", "decimal") else "", lang)
    # a fraction that says nothing at a glance: the decimals alone
    if len(parts) > 1:
        parts = parts[:1] if op == "exact" or simple(in_unit(m, now)) and (now is first or op == "decimal") else parts[-1:]
    ops = [*r["ops"], *("unit:" + n for n in others)]
    return {"rhs": " ".join((r"\approx " if rel == "~" else "= ") + t for rel, t in parts), "ops": ops if len(ops) > 1 else [],
            "op": op if op in ("exact", "decimal") else "unit:" + now.text() if any(o == "unit:" + now.text() for o in ops) else ""}


def simple(v):
    """a value one sees through at once: 33/40, 5√3/2"""
    if v.is_Float:  # a coefficient of itself
        return False
    if v.is_Rational:
        return v.q <= 100 and abs(v.p) <= 1000
    number, root = v.as_coeff_Mul()
    return simple(number) and root.is_Pow and root.exp == S.Half and root.base.is_Integer and 1 < root.base <= 100


def turn(toks, line, env, lang):
    """90 km/h = m/s and 20 °C → K: what is asked is the unit. -> the end of the row, or None"""
    parts, rels = cut(toks, lambda t: t in RELS or t == ("cmd", "to"))
    if len(parts) != 2 or rels[0] not in (("op", "="), ("cmd", "to")) or not parts[0] or not parts[1]:
        return None
    letters = [t[1] for t in parts[1] if t[0] == "let"]
    if not letters or any(c not in un.VALUE or c in un.FIXED for c in letters) or any(t[0] == "num" and k and parts[1][k - 1] != ("op", "^") and parts[1][k - 2:k - 1] != [("op", "^")] for k, t in enumerate(parts[1])) or parts[1][0][0] == "num":
        return None
    e, facts, left = quantity(parts[0], env)
    if left:
        return None
    m = amount(e)
    powers = {}
    if [c for c in letters] == [un.CHAR[un.CELSIUS]]:
        unit = un.Unit([(un.CELSIUS, 1)])
    else:
        target = amount(quantity(parts[1], env)[0])
        unit = un.Unit([])
        unit.factor, unit.powers = target[0], target[1]
        unit.parts = [("", 1)]
        text = re.sub(r"^(?:\s|\\ )+", "", un.back(re.split(r"=|\\to(?![a-z])|\\rightarrow|→", line)[-1])).strip()
        unit.tex = lambda: text
    if unit.powers != m[1]:
        # the result stands, and it is said why it stays in its unit
        name = {v: k for k, v in un.CHAR.items()}
        typed = [name[t[1]] for t in parts[0] if t[0] == "let" and t[1] in un.VALUE and t[1] not in un.FIXED] + [n for k in facts.get("used", ()) for n in env.typed.get(k, ())]
        now, si = un.best(m[1], typed), un.Unit([(n, p) for n, p in zip(un.BASE, m[1]) if p])
        goal = plain_unit(un.back(re.split(r"=|\\to(?![a-z])|\\rightarrow|→", line)[-1]), lang).strip()
        why = "%s is %s, so it can’t become %s." % (plain_unit(now.tex(), lang), plain_unit(si.tex(), lang), goal) if now.text() != si.text() else "%s can’t become %s: they measure different things." % (plain_unit(now.tex(), lang) or "A number", goal)
        return {**told_amount(e, facts, typed, "", lang, parts[0]), "say": why.replace("  ", " ")}
    parts, _ = written_in(m, unit, facts, "", lang)
    rel, number = parts[-1]
    return {"rhs": (r"\approx " if rel == "~" else "= ") + number}


def solved(toks, env, typed, lang):
    """an equation with units and one letter without a value"""
    parts, rels = cut(toks, lambda t: t in RELS)
    if len(parts) != 2 or RELS[rels[0]] != "=":
        raise CalcError("Write only one equation on a line.")
    (a, facts, la), (b, more, lb) = quantity(parts[0], env), quantity(parts[1], env)
    used = [*facts.get("used", ()), *more.get("used", ())]
    facts = {**facts, **more, "used": used}
    typed = [*typed, *(t for n in used for t in env.typed.get(n, ()))]
    left = la | lb
    if left and itself(parts[0]) and sp.simplify(a - b) == 0:
        env.seen = (parts[1], (), b)
        return {"rhs": "= " + function_text(b, typed, facts, lang)}
    if not left:
        (x, p, _), (y, q, _) = amount(a), amount(b)
        if p != q:
            raise CalcError("These units don’t go together.")
        true = same_value(x, y)
        w = Writer(facts, lang)
        return {"kind": "truth", "rhs": r"\quad " + (w.words("(true)", "(tosi)") if true else w.words("(false)", "(epätosi)")), "true": bool(true)}
    if len(left) > 1:
        raise CalcError("%s has no value yet. Write it on a line above: %s := …" % ((un.back(plain(by_choice(left)[1])),) * 2))
    name = left.pop()
    if of_angle(a - b, sym(name)) and not {str(x) for x in (a - b).free_symbols} & un.LETTERS:  # sin α = 3 N / 5 N
        facts["angles"] = True
        return drop_none(solve_one(sp.Eq(a, b, evaluate=False), name, Writer(facts, lang), facts))
    return {"rhs": r"\Leftrightarrow\ " + with_units([a - b], [name], [], facts, typed, lang)}


ENDLESS = "There can be endlessly many solutions. Choose limits: solve(…; %s; 0; 10)."


waves_of = lambda e, s: [x for x in e.atoms(sp.sin, sp.cos, sp.tan, sp.cot) if x.has(s)]


def in_numbers(e, s, waves):
    """the letter as a number times its unit, which the first wave tells: -> (that number, the unit, all of it in numbers)"""
    k = waves[0].args[0].diff(s)
    if k == 0 or k.has(s):
        return None
    ones = [x for x in k.free_symbols if str(x) in un.LETTERS]
    unit = 1 / k.as_independent(*ones, as_Add=False)[1] if ones else S.One
    x = sp.Symbol("x", real=True) if str(s) != "x" else s
    return x, unit, one_unit(sp.expand(e.subs(s, x * unit)))


def one_unit(e):
    """a sum in numbers, when all its terms are in one unit"""
    has_units = lambda v: {str(y) for y in v.free_symbols} & un.LETTERS
    parts = {t.as_independent(*(y for y in t.free_symbols if str(y) in un.LETTERS), as_Add=False)[1] if has_units(t) else S.One for t in sp.Add.make_args(e)}
    if len(parts) > 1 or any(has_units(w) for w in e.atoms(sp.Function)):
        raise CalcError(NO_FIT)
    return e.subs(ONES)


def of_size(e, x, at):
    """a small e (5 nm · cos 3t − 1 nm) times a power of ten: the same zeros, and nothing passes for 0 that only is small"""
    _, (g,) = trying.tested([sp.Eq(e, 0, evaluate=False)], x)
    sizes = sorted(abs(y) for y in map(g, at[::40]) if y)
    half = sizes[len(sizes) // 2] if sizes else 1
    return e * sp.Integer(10) ** -math.floor(math.log10(half)) if half < 1e-3 else e


def tried_waves(e, s, limits):
    """5 m · e^(−0.1t) · cos 3t = 1 m between two limits: found with numbers, all of them"""
    made = in_numbers(e, s, waves_of(e, s))
    ends = ends_of(limits, s)
    if len(ends) < 2 and made:  # cos x = x: far out nothing more comes, or there are endlessly many
        size = 1 / abs(value(waves_of(made[2], made[0])[0].args[0].diff(made[0])) or 1)
        lo = ends.get(True, -60 * size if False not in ends else ends[False] - 120 * size)
        hi = ends.get(False, lo + 120 * size)
        far = [v for v in scan(made[2], made[0], lo, hi, 4000) if (False not in ends and v > (lo + hi) / 2 + 30 * size * (True not in ends)) or (True not in ends and v < (lo + hi) / 2 - 30 * size * (False not in ends))]
        if far:
            raise CalcError(ENDLESS % un.back(plain(str(s))))
    else:
        lo, hi = both_limits(limits, s)
    if not made or made[2].free_symbols != {made[0]}:
        raise CalcError("No exact solution was found.")
    x, unit, e = made
    return [f for f in ({s: v * unit} for v in in_window(e, x, lo, hi)) if within(limits, f)]


def in_window(e, x, lo, hi):
    """the zeros of e from lo to hi, found with numbers, all of them"""
    ten = S.One
    if 0 < hi - lo < 1:  # milliseconds and nanoseconds: in numbers of about 1, as all that is rounded here is
        ten = sp.Integer(10) ** math.floor(math.log10(hi - lo))
        lo, hi, e = lo / float(ten), hi / float(ten), e.subs(x, x * ten)
    # twenty steps or more in every round of a wave, and smaller ones beside 0, where x · e^(−200x) has two close together
    fast = max((abs(value(w.args[0].diff(x).subs(x, v)) or 0) for w in waves_of(e, x) for v in (lo, (lo + hi) / 2, hi)), default=0)
    n = max(4000, math.ceil(fast * (hi - lo) / 0.3))
    if n > 20000:
        raise CalcError("This takes too long to work out.")
    room = (hi - lo) / n
    at = [lo + (k - 1 + 0.014) * room for k in range(n + 3)]
    at = sorted({*at, *(v for k in range(-360, 361) for v in (10 ** (k / 60), -(10 ** (k / 60))) if lo < v < hi and abs(v) < 40 * room)})
    e = of_size(e, x, at)
    _, sizes = trying.tested([sp.Eq(e, 0, evaluate=False)], x)
    found = zeros_at(e, x, at) + trying.touching(sizes, at)
    if len(found) > 60:
        raise CalcError("The solutions are too long to write out.")
    near = lambda v: next((b for b in (lo, hi) if abs(v - b) < 1e-9 * max(1, abs(b))), v)
    found = sorted({round(near(float(v)), 12) for v in found})
    return [(sp.Integer(round(v)) if abs(v - round(v)) < 1e-10 else sp.Float(v, 15)) * ten for v in found]


def families(e, s):
    """5 m · sin(2.5 1/s · t) = 3 m: all the times, as [(the first one, the time until it comes again)]. None: of another
    kind. SymPy's solve() gives two of them and says nothing of the rest."""
    waves = waves_of(e, s)
    if not waves or e.subs({x: sp.Dummy() for x in waves}).has(s):
        return None
    made = in_numbers(e, s, waves)
    if not made:
        return None
    x, unit, e = made
    if e.free_symbols != {x}:
        return None
    try:
        sset = merged(sp.solveset(sp.nsimplify(e, rational=True), x, S.Reals))
    except (sc.Timeout, MemoryError):
        raise
    except Exception:
        return None
    if sset is S.EmptySet:
        return []
    out = []
    for f in sset.args if isinstance(sset, sp.Union) else (sset,):
        if not isinstance(f, sp.ImageSet) or f.base_sets != (S.Integers,):
            return None
        n, whole_ = f.lamda.variables[0], sp.expand(f.lamda.expr)
        d = whole_.coeff(n)
        a = whole_ - d * n
        if a.free_symbols or d.free_symbols or value(d) in (None, 0) or not value(a) or abs(value(a).imag) > 1e-12 and a != 0:
            if a != 0:
                return None
        d = abs(d)
        a -= d * math.floor(value(a / d).real + 1e-12)
        out.append((a * unit, d * unit))
    period = max(value((d / unit).subs(ONES)).real for _, d in out)
    if not all(in_set(sset, v) for v in scan(e, x, -period, period, 600)):
        return None
    return sorted(out, key=lambda f: value(f[0].subs(ONES)).real)


def ends_of(limits, s):
    """{True: the lower one, False: the upper one}, in numbers"""
    ends = {}
    for r in limits:
        if s not in (r.lhs, r.rhs) or isinstance(r, sp.Ne):
            continue
        low = (r.lhs == s) == isinstance(r, (sp.Gt, sp.Ge))
        ends[low] = value((r.rhs if r.lhs == s else r.lhs).subs(ONES)).real
    return ends


def both_limits(limits, s):
    ends = ends_of(limits, s)
    if len(ends) < 2:
        raise CalcError(ENDLESS % un.back(plain(str(s))))
    return ends[True], ends[False]


def between_limits(found, s, limits):
    """those of the families that keep to two limits"""
    lo, hi = both_limits(limits, s)
    out = []
    for a, d in found:
        a_, d_ = value(a.subs(ONES)).real, value(d.subs(ONES)).real
        first, last = math.floor((lo - a_) / d_) - 1, math.ceil((hi - a_) / d_) + 1
        if last - first > 200:
            raise CalcError("The solutions are too long to write out.")
        out += [f for f in ({s: a + n * d} for n in range(first, last + 1)) if within(limits, f)]
    return sorted(out, key=lambda f: value(f[s].subs(ONES)).real)


def solutions(zero, names, limits, waves=False):
    """the real solutions that keep to the limits, as [{letter: value}], or None when there are only others"""
    if any(map(pieces.has, zero)):
        if len(zero) > 1 or len(names) > 1:
            raise CalcError("A function in pieces is solved alone, for one letter.")
        found, whole = pieces.roots(zero[0], sym(names[0]), lambda f: [x[sym(names[0])] for x in solutions([f], names, []) or []])
        if whole:
            raise CalcError("It is true everywhere on one of the pieces.")
        return [f for f in ({sym(names[0]): r} for r in found) if within(limits, f)] or None
    ice = sym(un.ZERO)
    if any(e.has(ice) for e in zero):  # a temperature in °C beside one in kelvins: 20 °C + … = 363 K
        ones = [sp.expand(e).coeff(ice) if e.has(ice) else None for e in zero]
        zero = [e.subs(ice, 1) if c is not None and c in (un.ZERO_C * sym(un.BASE["K"]), -un.ZERO_C * sym(un.BASE["K"])) else e for e, c in zip(zero, ones)]
    if waves and len(zero) == len(names) == 1:
        found = families(zero[0], sym(names[0]))
        if found is not None:
            return between_limits(found, sym(names[0]), limits) if found else None
        if waves_of(zero[0], sym(names[0])):
            return tried_waves(zero[0], sym(names[0]), limits)
        inside = mixed(zero[0], sym(names[0]))
        found = inside and tried_far(zero[0], sym(names[0]), inside, limits)
        if found:
            return found
    if len(zero) == len(names) == 1 and (found := many_powers(zero[0], sym(names[0]))) is not None:
        return [f for f in found if within(limits, f)] or None
    letters = {sym(n): sp.Symbol(n) for n in names}
    mark = {sp.Symbol(c, real=True): sp.Symbol(c, positive=True) for c in un.LETTERS}
    back = {v: k for k, v in mark.items()}
    try:
        found = sp.solve([e.subs(letters).subs(mark) for e in zero], list(letters.values()), dict=True)
    except NotImplementedError:
        raise CalcError("No exact solution was found.")
    real = []
    for f in ({sym(str(k)): v.subs(back) for k, v in f.items()} for f in found):
        sizes = [value(v.subs(ONES)) for v in f.values()]
        if any(y is not None and abs(y.imag) > 1e-9 * abs(y) for y in sizes) or any(y is None and v.has(I) for y, v in zip(sizes, f.values())):
            continue
        if any(v.has(I) for v in f.values()):  # a real one that SymPy can only write with an i
            raise CalcError("No exact solution was found.")
        real.append(f)
    if found and not real:
        return None
    for f in real:
        if len(f) < len(names) or any(x.free_symbols - {sym(c) for c in un.LETTERS} for x in f.values()):
            raise CalcError("These do not say what %s is." % un.back(plain(next((n for n in names if sym(n) not in f), names[0]))))
    return [f for f in real if within(limits, f)] or (None if real else [])


def many_powers(e, s):
    """0.5 m/s³ · t³ − 3 m/s · t + 1 m = 0: a polynomial of degree 3 or more in numbers alone, with the unit that the letter
    has to have. SymPy writes its three real solutions with an i in them. None: of another kind."""
    top, under = sp.fraction(sp.together(e))
    if not top.is_polynomial(s) or not 3 <= sp.degree(top, s) <= 30:
        return None
    terms = []
    for (n,), c in sp.Poly(top, s).terms():
        number, parts = sp.expand(c).as_coeff_Mul()[0], sp.expand(c).as_powers_dict()
        units = {b: k for b, k in parts.items() if b in BASES}
        if sp.expand(c).is_Add or any(b.free_symbols or k.free_symbols for b, k in parts.items() if b not in units) or number == 0:
            return None
        terms.append((n, units))
    if len(terms) < 2:
        return None
    (high, a), (low, b) = terms[0], terms[-1]
    per = {u: sp.Rational(b.get(u, 0) - a.get(u, 0), high - low) for u in BASES}
    if any(units.get(u, 0) + n * per[u] != b.get(u, 0) + low * per[u] for n, units in terms for u in BASES):  # metres and seconds added
        raise CalcError(NO_FIT)
    unit = sp.Mul(*(u ** k for u, k in per.items()))
    x = sp.Dummy("x", real=True)
    top, under = (d.subs(ONES).subs(s, x) for d in (top, under))
    roots = polynomial_roots(top, x)
    if roots is None:  # √2 or π in it
        roots = [v.as_real_imag()[0] for v in sp.Poly(top, x).nroots(n=25, maxsteps=200) if abs(sp.im(v)) < 1e-12 * max(1, abs(v))]
    roots = [r if ops_of(r) < 15 and not r.has(sp.RootOf) else sp.Float(value(r).real, 15) for r in roots]
    return [{s: r * unit} for r in sorted(roots, key=lambda r: value(r).real) if not nothing_at(under, {x: r})]


BASES = {sym(c) for c in un.BASE.values()}


def mixed(e, s):
    """t · e^(−t) = 0.2, x + ln x = 3: the letter stands in a power or a logarithm and beside it"""
    inside = [x for x in e.atoms(sp.exp, sp.log, sp.Pow) if (x.args[0] if isinstance(x, sp.log) else x.exp if isinstance(x, sp.Pow) else x.args[0]).has(s)]
    return inside if inside and e.subs({x: sp.Dummy() for x in inside}).has(s) else None


def tried_far(e, s, inside, limits):
    """All solutions of such an equation, small and large ones: SymPy's solve() names one of two, and takes seconds.
    None when its unit can't be told."""
    x0 = inside[0]
    arg = sp.expand(x0.args[0] if not isinstance(x0, sp.Pow) else x0.exp)
    part = arg.coeff(s) if arg.is_polynomial(s) else S.Zero
    if part == 0 or part.has(s):
        return None
    ones = [y for y in part.free_symbols if str(y) in un.LETTERS]
    unit = 1 / part.as_independent(*ones, as_Add=False)[1] if ones else S.One
    x = sp.Dummy("x", real=True)
    g = e.subs(s, x * unit)
    g = one_unit(sp.expand(g))
    if g.free_symbols != {x}:
        return None
    line = [10 ** (k / 60) for k in range(-420, 421)]
    size = 1 / abs(value(part.subs(ONES)))
    line = sorted([v * size for v in line] + [-v * size for v in line] + [0.0])
    holds, sizes = trying.tested([sp.Eq(of_size(g, x, line), 0, evaluate=False)], x)
    f = sizes[0]
    ys, out = [f(v) for v in line], []
    for a, b, ya, yb in zip(line, line[1:], ys, ys[1:]):
        if ya == 0:
            out.append(a)
        elif None not in (ya, yb) and ya * yb < 0:
            for _ in range(100):
                m = (a + b) / 2
                ym = f(m)
                if ym is None:
                    break
                a, b = (a, m) if ym * ya <= 0 else (m, b)
            if ym is not None and abs(ym) < 1e-6 * (abs(ya) + abs(yb)):
                out.append((a + b) / 2)
    out += [v for v in trying.touching(sizes, line) if not any(abs(v - o) < 1e-5 * size for o in out)]
    if len(out) > 8:
        return None
    return [r for r in ({s: (sp.Integer(round(v)) if abs(v - round(v)) < 1e-10 * max(min(1, size), abs(v)) else sp.Float(v, 15)) * unit} for v in sorted(out)) if within(limits, r)]


def with_units(zero, names, limits, facts, typed, lang):
    """what these letters are when all of this is zero, as amounts of a unit: "t = 2 s", with ∨ and ∧ between them"""
    s = sym(names[0])
    round_ = len(names) == len(zero) == 1 and facts.get("angles") and of_angle(zero[0], s)

    def amount_text(v):
        if round_:
            rel, t = degrees_of(v, Writer(facts, lang))
            return ("~" if rel != "= " else "="), t
        m = amount(v)
        unit = unit_for(m, typed)
        got, _ = written_in(m, unit, facts, "", lang)
        return got[0] if len(got) == 1 or simple(in_unit(m, unit)) else got[-1]

    if not limits and len(names) == len(zero) == 1 and (found := families(zero[0], s)):
        turns, letter = [], "n" if names[0] != "n" else "k"
        for a, d in found:
            (rel, t), (also, turn_) = amount_text(a), amount_text(d)
            turns.append(un.back(name_tex(names[0])) + (r" \approx " if "~" in (rel, also) else " = ") + ("" if a == 0 else t + " + ") + r"%s \cdot %s" % (letter, turn_))
        return join(turns) + r",\quad %s \in \mathbb{Z}" % letter
    real = solutions(zero, names, limits, True)
    if real is None:
        return nothing(None, Writer(facts, lang))
    out = []
    for f in real:
        said = []
        for n in names:
            if has_error(f[sym(n)]):
                t = told_error(f[sym(n)], facts, typed, "", lang)["rhs"]
                said.append((value(sure_of(f[sym(n)]).subs(ONES)).real, un.back(name_tex(n)) + " " + t))
                continue
            rel, t = amount_text(f[sym(n)])
            said.append((value(f[sym(n)].subs(ONES)).real, un.back(name_tex(n)) + (r" \approx " if rel == "~" else " = ") + t))
        out.append((said[0][0], r" \ \land\ ".join(t for _, t in said)))
    if not out:
        raise CalcError("No exact solution was found.")
    if len(out) > 6:
        raise CalcError("The solutions are too long to write out.")
    out = [t for _, t in sorted(out, key=lambda x: x[0])]
    return join(out if len(names) == 1 or len(out) == 1 else [r"\left(%s\right)" % t for t in out])


name_tex = lambda n: sp.latex(sym(n))


def within(limits, f):
    """do these values keep to t > 0?"""
    for r in limits:
        if (r.free_symbols - {sym(c) for c in un.LETTERS}) - set(f):
            raise CalcError("Write the limit for the letter you solve for, like t > 0.")
        m = amount(sure_of((r.lhs - r.rhs).subs(f)))
        if truth(r.func(m[0], S.Zero, evaluate=False)) is not True:
            return False
    return True


def typed_units(found, facts, env):
    typed = [n for *_, kind, n in found if kind == "unit"] + ["N"] * any(k == "const" for *_, k, n in found)
    return typed + [t for n in facts.get("used", ()) for t in env.typed.get(n, ())]


# ---------------------------------------------------------------- solve(…, t), as other calculators write it

COMMANDS = ("solve", "factor", "expand", "diff", "tangent")
PEAKS = ("max", "min")
_command = re.compile(r"(?:\s|\\ )*(?:\\operatorname\s*\{\s*(%s)\s*\}|(%s|\\tan\s*gent)|\\?(max|min))(?:\s|\\ )*(?:\\left)?\(" % (("|".join([*COMMANDS, *PEAKS]), "|".join(COMMANDS))))
_and = re.compile(r"(?:\s|\\ )*(?:(?<![A-Za-z\\])and(?![A-Za-z])|\\(?:text|operatorname|mathrm)\{\s*and\s*\}|\\land(?![a-z]))")
_edge = re.compile(r"^(?:\s|\\[ ,;:]|~)+|(?:\s|\\[ ,;:]|~)+$")


def arguments(tex, i):
    """what stands in the bracket that opened before i, cut at its commas and semicolons -> (the parts, what follows).
    A comma straight between two digits is a decimal comma, unless the number has its point already."""
    parts, start, depth, k = [], i, 0, i
    while k < len(tex):
        n = un.NUM.match(tex, k)
        if n:
            k = n.end()
            continue
        c = tex[k]
        if c == "\\":
            two = tex[k:k + 2]
            depth += (two == "\\{") - (two == "\\}")
            k += 2
            continue
        if c in "([{":
            depth += 1
        elif c in ")]}":
            if depth == 0:
                parts.append(re.sub(r"\\right$", "", tex[start:k]))
                return [_edge.sub("", p) for p in parts], tex[k + 1:]
            depth -= 1
        elif c in ",;" and depth == 0:
            parts.append(tex[start:k])
            start = k + 1
        k += 1
    raise CalcError("A “)” is missing.")


def command(tex, op, env, lang, physics=False, fold=False, values=False):
    """The row when it is solve(1.31 − 1.734t = 0, t), factor(…), expand(…) or diff(…, x), else None"""
    m = _command.match(tex)
    if not m:
        return None
    what = re.sub(r"\\tan\s*gent", "tangent", m.group(1) or m.group(2) or m.group(3))  # the box makes a function of its tan
    typed_, tex = tex, _comma.sub(",", tex)
    said = re.sub(r"(\s|\\ |\\,|=|,|;)+$", "", typed_.strip())
    args, rest = arguments(_and.sub(";", tex) if what == "solve" else tex, _command.match(_and.sub(";", tex) if what == "solve" else tex).end())
    args = [a for a in args if a]
    rest = re.sub(r"^(?:\s|\\ )+|(?:\s|\\ |=)+$", "", rest)
    limit = re.fullmatch(r"(?:\\left)?\s*(?:\||\\mid|\\vert)(.*?)(?:(?:\\right)?\s*(?:\||\\vert))?", rest) if rest else None
    if rest and not (limit and what == "solve"):
        raise CalcError("Write %s(…) on its own line." % what)
    if not args:
        raise CalcError("These brackets are empty.")
    if what == "tangent":
        return {"lhs": said, "kind": "equation", "ops": [], "op": "", **tangent(args, env, lang, physics, fold)}
    if what in PEAKS:
        return {"lhs": said, **extreme(what, args, env, lang, physics, fold, values)}
    if what != "solve":
        by = args[1] if len(args) > 1 else ""
        if what in ("factor", "expand"):
            new, op = args[0], what
        else:
            if not by:
                raise CalcError("Write the variable too: %s(…, x)." % what)
            new = r"\frac{d}{d%s}\left(%s\right)" % (by, args[0])
        out = (amounts_in(new, op, env, lang, fold) if physics else row(new, op, env, lang))
        return {**out, "lhs": said, "ops": [], "op": ""}
    # a list {x, y} is what is in it; t > 0 after a bar belongs to the rest
    flat = []
    for a in args:
        inner = re.fullmatch(r"(?:\\left)?\s*(?:\\\{|\[)(.*?)(?:\\right)?\s*(?:\\\}|\])", a)
        flat += [x for x in arguments(inner.group(1) + ")", 0)[0] if x] if inner else [a]
    if limit:
        flat += [x for x in arguments(limit.group(1) + ")", 0)[0] if x]
    time = "t" in env.values or "t" in flat
    found = []
    if what == "solve" and any(_rate.search(a) for a in flat):
        got = differential(flat, env, lang, physics, fold, un.wanted(tex))
        if got:
            return got if values else {"kind": "equation", "lhs": said, "ops": [], "op": "", "rhs": r"\quad " + got["rhs"], **got["note"]}

    def read(part):
        if not physics:
            return tokens(part)
        line, f = un.scan(part, fold, time=time, funcs=called(env), names=lettered(env), var=un.wanted(tex))
        undecided(f)
        found.extend(f)
        return tokens(degrees(line, env)[0])

    names, sides, ends = [], [], []
    for part in flat:
        toks = read(part)
        if not cut(toks, lambda t: t in RELS)[1]:
            one = letter_of(toks) if toks and (toks[0][0] == "let" or toks[0][1] in GREEK) else None
            if one and not one[1] and sides:
                if one[0] in un.VALUE:
                    raise not_own(one[0])
                names.append(one[0])
                continue
            if names:
                ends.append(toks)
                continue
            toks = [*toks, ("op", "="), ("num", "0")]
        sides.append(toks)
    said_ends = {}
    if len(ends) == 1 and len(ends[0]) == 1 and "," in ends[0][0][1]:  # one limit means nothing: 0,10 is from 0 to 10
        a, b = ends[0][0][1].split(",")
        ends = [[("num", a)], [("num", b)]]
        said_ends = {"say": "Read as from %s to %s." % (a, b)}
    elif len(ends) == 1 and ends[0][0][0] == "num" and re.fullmatch(r"\d+,\d+", ends[0][0][1]):  # 0,2π
        a, b = ends[0][0][1].split(",")
        ends = [[("num", a)], [("num", b), *ends[0][1:]]]
        said_ends = {"say": "Read as from %s to %s." % (a, b + "".join(shown(t) for t in ends[1][1:]))}
    if len(ends) not in (0, 2) or ends and len(names) != 1:
        raise CalcError("Two limits are written with a semicolon: solve(…; t; 0; 10).")
    inner = env.bound(*names)
    facts, rels, limits = {}, [], []

    def side(toks):
        r = Reader(toks, inner, facts)
        e = r.expr()
        r.end()
        return e

    for toks in sides:
        parts, signs = cut(toks, lambda t: t in RELS)
        if not all(parts):
            raise CalcError("One side of the equation is empty.")
        if len(parts) > 2 and any(RELS[f] in ("=", ":=", "!=") for f in signs):
            raise CalcError("Write only one equation on a line.")
        e = [side(p) for p in parts]
        for k, f in enumerate(signs):
            (rels if RELS[f] in ("=", ":=") else limits).append(KIND["=" if RELS[f] == ":=" else RELS[f]](e[k], e[k + 1], evaluate=False))
    if ends:
        at = [side(e) for e in ends]
        if physics and rels and all(of_angle(r.lhs - r.rhs, sym(names[0])) for r in rels) and all(a.is_Rational for a in at) and max(map(abs, at)) >= 10:
            at = [a * pi / 180 for a in at]  # from 0 to 90 is said in degrees
            facts["angles"] = True
        limits += [sp.Ge(sym(names[0]), at[0], evaluate=False), sp.Le(sym(names[0]), at[1], evaluate=False)]
    if physics and (not limits or re.search(r"°|\\circ|\\deg(?![a-z])", typed_)):
        facts["angles"] = True
    if facts.get("plus_c"):
        raise CalcError("Write the integral on a line of its own.")
    free = {str(x) for r in rels or limits for x in r.free_symbols} - un.LETTERS
    if not names:
        if len(free) > max(1, len(rels)):
            raise CalcError("Write at the end what to solve for: solve(…, %s)." % un.back(plain(by_choice(free)[0])))
        names = by_choice(free)
    for n in names:
        if n not in free:
            raise CalcError("There is no %s in the equation." % un.back(plain(n)))
    w = Writer(facts, lang)
    units = any({str(x) for x in r.free_symbols} & un.LETTERS for r in [*rels, *limits])
    note = said_ends
    if values:  # the solutions themselves, for t_1 := solve(…)
        if not rels or len(names) != 1 or free != set(names):
            raise CalcError("Only a single solution can be saved under a name.")
        typed = typed_units(found, facts, env)
        extra = {}
        try:
            real = solutions([r.lhs - r.rhs for r in rels], names, limits, True)
            if real == []:
                raise CalcError("No exact solution was found.")
            real = real or []
        except CalcError as e:
            if units or len(rels) > 1 or str(e).startswith("There can be endlessly"):
                raise
            real = [{sym(names[0]): v} for v in by_numbers(rels[0], names[0], limits, facts)]
            facts["decimal"], extra = True, {"say": BETWEEN if len(ends_of(limits, sym(names[0]))) == 2 else BY_NUMBERS}
        return {"found": [f[sym(names[0])] for f in real], "typed": typed, "facts": facts, "note": extra, "name": un.back(plain(names[0])), "angle": of_angle(rels[0].lhs - rels[0].rhs, sym(names[0]))}
    if units:
        if not rels:
            raise CalcError("This inequality could not be solved.")
        if free - set(names):
            raise CalcError("%s has no value yet. Write it on a line above: %s := …" % ((un.back(plain(by_choice(free - set(names))[0])),) * 2))
        typed = typed_units(found, facts, env)
        got = with_units([r.lhs - r.rhs for r in rels], names, limits, facts, typed, lang)
    else:
        if len(names) == 1 and len(rels) <= 1:
            if not rels:
                res = system(limits, w, facts) if len(limits) > 1 else solve_one(limits[0], names[0], w, facts)
            elif limits and free == set(names):
                res = near_limits(rels[0], names[0], limits, w, facts)
            else:
                if limits:
                    raise CalcError("A limit only works when the rest of the equation is numbers.")
                res = solve_one(rels[0], names[0], w, facts)
        else:
            res = system(rels, w, facts, names, limits)
        got = re.sub(r"^\\(?:Leftrightarrow|Rightarrow)\\ ", "", res["rhs"])
        note = {"say": res["say"]} if res.get("say") else said_ends
    return {"kind": "equation", "lhs": said, "rhs": r"\quad " + got, "ops": [], "op": "", **note}


readable = lambda t: re.sub(r"\s+", " ", re.sub(r"\\[A-Za-z]+|[{}]", lambda m: {"\\Omega": "Ω", "\\pi": "π", "\\mu": "µ", "\\min": "min"}.get(m.group(0), ""), t)).strip()


# v' = g − kv, dN/dt = −0.2N, y'' + 4y = 0
_rate = re.compile(r"[A-Za-z](?:_(?:\{[^{}]*\}|\w))?\s*'|\\frac\{\s*d\s*(?:\^\s*(?:\{2\}|2)\s*)?(?:[A-Za-z]|\\[a-z]+)\s*(?:_(?:\{[^{}]*\}|\w)\s*)?\}\{\s*d")
_ratio = re.compile(r"\\frac\{\s*d\s*(\^\s*(?:\{2\}|2)\s*)?((?:[A-Za-z]|\\[a-z]+)\s*(?:_(?:\{[^{}]*\}|\w))?)\s*\}\{\s*d\s*([A-Za-z])\s*(?:\^\s*(?:\{2\}|2)\s*)?\}")
RATES = ["\ue010", "\ue011", "\ue012"]  # y, y' and y'' while the equation is read


def indexed(toks, is_name):
    """T_0 and v_{12} as one letter: beside T' they are other values than T"""
    out = []
    while toks:
        if is_name(toks[0]) and toks[1:2] == [("op", "_")]:
            name, toks = letter_of(toks)
            out.append(("let", name))
        else:
            out.append(toks[0])
            toks = toks[1:]
    return out


def differential(parts, env, lang, physics, fold, var):
    """solve(v' = 9.81 m/s^2 − 0.2v/s, v(0) = 0): the function itself; None when the prime belongs to a known function"""
    by = {m.group(3) for p in parts for m in _ratio.finditer(p)}
    parts = [_ratio.sub(lambda m: m.group(2) + ("''" if m.group(1) else "'"), p) for p in parts]
    found, read = [], []
    for p in parts:
        if physics:
            line, f = un.scan(p, fold, time=True, funcs=called(env), names=lettered(env), var=var)
            undecided(f)
            found.extend(f)
            p = degrees(line, env)[0]
        read.append(tokens(p))
    is_name = lambda t: t[0] == "let" or t[0] == "cmd" and t[1] in GREEK
    read = [indexed(toks, is_name) for toks in read]
    typed_as = lambda n: chr(ord(n) - 0xA100) if len(n) == 1 and 0xA100 < ord(n) < 0xA180 else n
    names = {typed_as(a[1]) for toks in read for a, b in zip(toks, toks[1:]) if is_name(a) and b == ("op", "'")}
    if names & called(env):
        return None
    if len(names) != 1:
        raise CalcError("Write one differential equation with one function.")
    f = names.pop()

    def places(toks, x=None):
        """the tokens with y, y' and y'' as letters, and [(which of them, what stands in its brackets, from, to)].
        With x only y(x) is a call: P(1 − P/1200) is a product"""
        out, at, k = [], [], 0
        while k < len(toks):
            if not (is_name(toks[k]) and typed_as(toks[k][1]) == f):
                out.append(toks[k])
                k += 1
                continue
            j = k + 1
            while toks[j:j + 1] == [("op", "'")]:
                j += 1
            n = j - k - 1
            if n > 2:
                raise CalcError("This works only with the first and the second derivative.")
            if toks[j:j + 1] == [("op", "(")] and ("op", ")") in toks[j:] and (not x or toks[j + 1:j + 3] == [("let", x), ("op", ")")]):
                end = toks.index(("op", ")"), j)
                at.append((n, toks[j + 1:end], k, end + 1))
                j = end + 1
            out.append(("let", RATES[n]))
            k = j
        return out, at

    # solve(y'(t) = 0, t) asks for a time, and there is no y(t) yet
    if physics and any(toks == [("let", "t")] for toks in read) and all(n for toks in read for n, *_ in places(toks)[1]) and not any(is_name(a) and typed_as(a[1]) == f and b not in (("op", "'"), ("op", "(")) for toks in read for a, b in zip(toks, [*toks[1:], ("", "")])):
        raise CalcError("%s isn’t set yet. Write it on a line above: %s(%s) := …" % (f, f, "t"))
    alone = [toks[0][1] for toks in read if len(toks) == 1 and is_name(toks[0]) and typed_as(toks[0][1]) != f]
    letters = {t[1] for toks in read for t in toks if t[0] == "let"}
    inside = {a[1][0][1] for toks in read for a in places(toks)[1] if len(a[1]) == 1 and is_name(a[1][0])}
    x = alone[0] if alone else by.pop() if len(by) == 1 else inside.pop() if len(inside) == 1 else None
    if not x:
        x = "t" if f == "x" or "t" in letters or physics and "x" not in letters else "x"
    if len(alone) > 1 or by - {x}:
        raise CalcError("Write one differential equation with one function.")
    inner = env.bound(x, *RATES)
    facts, equations, starts = {}, [], []

    def side(toks):
        r = Reader(toks, inner, facts)
        e = r.expr()
        r.end()
        return e

    for toks in read:
        if len(toks) == 1:
            continue
        halves, signs = cut(toks, lambda t: t in RELS)
        if len(halves) != 2 or RELS[signs[0]] not in ("=", ":=") or not all(halves):
            raise CalcError("Write start values as %s(0) = …" % un.back(plain(f)))
        _, at = places(halves[0])
        if len(at) == 1 and at[0][2:] == (0, len(halves[0])) and at[0][1] != [("let", x)]:
            starts.append((at[0][0], side(at[0][1]), side(halves[1])))
        else:
            equations.append(side(places(halves[0], x)[0]) - side(places(halves[1], x)[0]))
    if len(equations) != 1:
        raise CalcError("Write one differential equation with one function.")
    if any(v.has(sym(x), *map(sym, RATES)) for _, a, b in starts for v in (a, b)):
        raise CalcError("A start value has to be a number.")
    free = {str(s) for s in equations[0].free_symbols}
    ys = [sym(n) for n in RATES]
    c = next(n for n in ("C", "K", "A") if n not in free)
    second = sym(RATES[2]) in equations[0].free_symbols
    constants = [c + "_1", c + "_2"] if second else [c]
    try:
        good, later = ode.solve(equations[0], ys, sym(x), starts, constants)
    except ode.NoFormula as e:
        raise CalcError(str(e))
    except (NotImplementedError, ValueError, TypeError, sp.PolynomialError):
        raise CalcError(ode.MANY)
    typed = typed_units(found, facts, env)
    others = {str(s) for s in good[0].free_symbols} - {x} - un.LETTERS
    if x == "t" and not others and {str(s) for s in equations[0].free_symbols} & un.LETTERS:
        # at 1.3 s both sides have to be amounts: 9.81 m/s^2 − v is none
        at = {sym("t"): sp.Rational(13, 10) * sym(un.BASE["s"])}
        if not all(scales(v.subs(at)) for v in (good[0], good[0].diff(sym("t")))):
            raise CalcError("These units don’t go together.")
    out = [function_text(e, typed, facts, lang) for e in good]
    left = [n for n in constants if good[0].has(sym(n))]
    note = {}
    if left:
        note = {"say": "%s can be any number. A start value such as %s(0) = … decides it." % (" and ".join(left) if len(left) > 1 else left[0], un.back(plain(f)))}
    elif not later and not good[0].has(sp.tanh):
        note = {"say": "This holds from the start on, but not for every %s." % plain(x)}
    head = "%s\\left(%s\\right) = " % (name_tex(f), name_tex(x))
    return {"rhs": join([head + t for t in out]), "note": note, "function": (f, x, good), "typed": typed, "facts": facts}


def scales(v):
    """is this one amount? With a meter twice as long its number changes by a power of two, and of three with three"""
    v = v.subs(sym(un.ZERO), 1)
    marks = [sym(b) for b in un.BASE.values()]
    whole_ = value(v.subs({m: 1 for m in marks}))
    if not whole_:
        return True
    for m in marks:
        if v.has(m):
            powers = [math.log(abs(value(v.subs(m, k).subs({q: 1 for q in marks})) / whole_) or 1e-300, k) for k in (2, 3)]
            if abs(powers[0] - round(powers[0])) > 1e-7 or abs(powers[1] - powers[0]) > 1e-7:
                return False
    return True


def function_text(e, typed, facts, lang):
    """a function as LaTeX, its units beside their numbers also in an exponent: 49 m/s − 49 m/s · e^(−0.2 1/s · t)"""
    has_units = lambda v: {str(s) for s in v.free_symbols} & un.LETTERS
    if pieces.has(e):
        return in_pieces(e, lambda f: function_text(f, typed, facts, lang), lambda b: by_terms(b, typed, facts, lang) if b != 0 else "0")
    zero = sym(un.ZERO)
    if e.has(zero):
        e = sp.expand(e)
        still = e.as_independent(*(x for x in e.free_symbols if str(x) not in un.LETTERS))[0] if e.is_Add else e
        if un.CELSIUS in typed and still != e and still.has(zero) and not (e - still).has(zero) and (m := un.measured(still)) not in (None, "scale") and m[2] and value(m[0] - un.ZERO_C).real >= 0:  # "− 1 °C" would take a temperature away
            # 70 K · e^(−kt) + 20 °C, as it was given
            return function_text(e - still, typed, facts, lang) + " + " + written_in(m, unit_for(m, typed), facts, "", lang)[0][-1][1]
        e = e.subs(zero, 1)
    if not has_units(e):
        return Writer(facts, lang)(e)
    inside = {}

    def held(tex):
        known = next((n for n, t in inside.items() if t == tex), None)
        if known:
            return sp.Symbol(known, real=True)
        s = sp.Symbol("\ue020%d\ue021" % len(inside), real=True)
        inside[s.name] = tex
        return s

    def pack(v):
        if not v.args or not has_units(v) or not {str(s) for s in v.free_symbols} - un.LETTERS:
            return v
        if isinstance(v, sp.exp):
            return held("e^{%s}" % function_text(sp.expand(v.args[0]), typed, facts, lang))
        if v.is_Function:
            return held(Writer(facts, lang)(v.func(sp.Symbol("\ue022"))).replace("\ue022", function_text(sp.expand(v.args[0]), typed, facts, lang)))
        if v.is_Pow and v.exp.is_negative:
            under = v.base ** -v.exp
            return held(r"\frac{1}{%s}" % function_text(under, typed, facts, lang))
        if v.is_Pow and not v.exp.is_Integer:
            return held((r"\sqrt{%s}" if v.exp == S.Half else r"\left(%s\right)^{" + sp.latex(v.exp) + "}") % function_text(sp.expand(v.base), typed, facts, lang))
        return v.func(*map(pack, v.args))

    below = [p for p in e.atoms(sp.Pow) if p.exp.is_negative and p.base.is_Add]
    top, under = (sp.expand(e / below[0]), 1 / below[0]) if len(below) == 1 and not e.is_Add else sp.fraction(sp.together(e)) if below else (e, S.One)
    if has_units(under) or under.is_Add or under.has(sp.exp):
        # 1 + 11e^(…) under the line keeps its numbers, and the units go up
        lead = next((t for t in sp.Add.make_args(sp.expand(under)) if not {str(s) for s in t.free_symbols} - un.LETTERS), S.One)
        return r"\frac{%s}{%s}" % tuple(function_text(sp.expand(q / lead), typed, facts, lang) for q in (top, under))
    e = pack(e)
    own = [s for s in e.free_symbols if str(s) not in un.LETTERS]
    terms = [t.as_independent(*own, as_Add=False) for t in sp.Add.make_args(sp.expand(e))]
    if len(terms) == 2 and sp.expand(terms[0][0] + terms[1][0]) == 0 and any(r == 1 for _, r in terms):  # 49 m/s (1 − e^…)
        n, r = next(t for t in terms if t[1] != 1)
        text = by_terms(-n, typed, facts, lang) + r"\cdot \left(1 - %s\right)" % Writer(facts, lang)(r)
        if text[0] == "-":
            text = by_terms(n, typed, facts, lang) + r"\cdot \left(%s - 1\right)" % Writer(facts, lang)(r)
    else:
        same = set.intersection(*(set(sp.Mul.make_args(r)) for _, r in terms)) - {S.One} if len(terms) > 1 else set()
        if any(str(s) in inside for s in same):  # e^(−0.25t) (5 cm · cos … + …)
            both = sp.Mul(*same)
            text = Writer(facts, lang)(both) + r"\left(%s\right)" % by_terms(sp.expand(sp.expand(e) / both), typed, facts, lang)
        else:
            text = by_terms(e, typed, facts, lang)
    return re.sub("\ue020\\d+\ue021", lambda m: inside[m.group(0)], text)


def tangent(args, env, lang, physics, fold):
    """tangent(x² − 1, x, 2) → y = 4x − 5"""
    how = CalcError("Write the function, the letter and the place: tangent(x^2, x, 2).")
    if len(args) == 2 and (m := re.fullmatch(r"\s*(?:x|t)\s*\{?,\}?\s*(.+)", args[1])):
        args = [args[0], args[1].strip()[0], m.group(1)]
    if len(args) != 3:
        raise how
    found, facts = [], {}
    by = re.sub(r"\s+", "", args[1])

    def read(part):
        if not physics:
            return tokens(part)
        line, f = un.scan(part, fold, time="t" in env.values or by == "t", funcs=called(env), names=lettered(env), var={by} if len(by) == 1 else set())
        undecided(f)
        found.extend(f)
        return tokens(degrees(line, env)[0])

    one = read(args[1])
    if not one or not (one[0][0] == "let" or one[0][1] in GREEK) or (one := letter_of(one))[1]:
        raise how
    if one[0] in un.VALUE:
        raise not_own(one[0])
    s, inner = sym(one[0]), env.by(one[0])

    def side(toks):
        r = Reader(toks, inner, facts)
        e = r.expr()
        r.end()
        return e

    f, at = side(read(args[0])), side(read(args[2]))
    if any(has_error(x) or is_vector(x) for x in (f, at)):
        raise CalcError("tangent(…) works with plain amounts, without ± and vectors.")
    if s in at.free_symbols:
        raise how
    slope, y = pieces.put(pieces.derive(f, s), s, at), pieces.put(f, s, at)
    if any(v.has(S.NaN, sp.zoo, oo, -oo, I) for v in (slope, y)):
        raise CalcError("The curve has no tangent there.")
    if f.has(sp.Abs, sp.sign, sp.Piecewise, sp.floor, sp.ceiling) and (g := f.subs(ONES)).free_symbols == {s}:
        a, tiny, here = at.subs(ONES), sp.Rational(1, 10 ** 7), value(slope.subs(ONES))
        for h in (tiny, -tiny):  # a corner: |x| at 0
            v = value(((pieces.put(g, s, a + h) - pieces.put(g, s, a)) / h).evalf(30))
            if v is None or v != v or abs(v - here) > 1e-3 * (1 + abs(here)):
                raise CalcError("The curve has no tangent there.")
    line = sp.expand(sp.simplify(slope) * s + sp.simplify(y - slope * at))
    typed = typed_units(found, facts, env)
    if {str(x) for x in line.free_symbols} & un.LETTERS:
        if not scales(line.subs(s, at)):
            raise CalcError(NO_FIT)
        text = function_text(line, typed, facts, lang)
    else:
        w = Writer(facts, lang)
        k, b = line.coeff(s), line.subs(s, 0)
        text = w(line)
        if facts.get("decimal") and not line.free_symbols - {s} and not all(v.is_Rational and terminating(v) for v in (k, b)):
            text = r"%s %s %s" % (w.near(k) + " " + sp.latex(s) if k != 0 else "", "" if b == 0 else "+" if value(b).real > 0 and k != 0 else "", w.near(b) if b != 0 or k == 0 else "")
    name = "y" if str(s) != "y" else "z"
    return {"rhs": r"\quad %s = %s" % (name, text.strip())}


def extreme(what, args, env, lang, physics, fold, values):
    """max(y(t), t, 0, 5 s): the largest value between the limits and where it is; without limits only when it is the
    largest of all. The places are found with numbers, and exactly where a zero of the derivative says the same."""
    if len(args) < 2:
        raise CalcError("Write the letter too, and from where to where: %s(…, x, 0, 10)." % what)
    found, facts = [], {}
    by = re.sub(r"\s+", "", args[1])

    def read(part):
        if not physics:
            return tokens(part)
        line, f = un.scan(part, fold, time="t" in env.values or by == "t", funcs=called(env), names=lettered(env), var={by} if len(by) == 1 else set())
        undecided(f)
        found.extend(f)
        return tokens(degrees(line, env)[0])

    toks = read(args[1])
    one = letter_of(toks) if toks and (toks[0][0] == "let" or toks[0][1] in GREEK) else None
    if not one or one[1]:
        raise CalcError("Write the letter too, and from where to where: %s(…, x, 0, 10)." % what)
    if one[0] in un.VALUE:
        raise not_own(one[0])
    s, inner = sym(one[0]), env.by(one[0])

    def side(toks):
        r = Reader(toks, inner, facts)
        e = r.expr()
        r.end()
        return e

    f, ends, open_ = side(read(args[0])), [-sp.oo, sp.oo], set()
    rest = args[2:]
    pair = re.fullmatch(r"(-?[\d.]+)\{?,\}?(-?[\d.].*)", rest[0]) if len(rest) == 1 else None
    note = {}
    if pair:  # one limit means nothing: 0,10 is from 0 to 10
        rest = list(pair.groups())
        note = {"say": "Read as from %s to %s." % (rest[0], readable(rest[1]))}
    if len(rest) == 2 and not any(cut(tokens(a), lambda t: t in RELS)[1] for a in rest):
        ends = [side(read(a)) for a in rest]
    else:
        for a in rest:
            parts, signs = cut(read(a), lambda t: t in RELS)
            if not signs or not all(parts):
                raise CalcError("Write two limits: %s(…, %s, 0, 10)." % (what, un.back(plain(one[0]))))
            e = [side(p) for p in parts]
            for k, g in enumerate(signs):
                kind = RELS[g]
                if kind not in ("<", ">", "<=", ">=") or (e[k] == s) == (e[k + 1] == s):
                    raise CalcError("Write the limit for the letter you solve for, like t > 0.")
                at = int((e[k] == s) == (kind in ("<", "<=")))
                ends[at] = e[k + 1] if e[k] == s else e[k]
                open_ |= {at} if len(kind) == 1 else set()
    if any(has_error(x) or is_vector(x) for x in [f, *ends]):
        raise CalcError("%s(…) works with plain amounts, without ± and vectors." % what)
    if s not in f.free_symbols:
        raise CalcError("There is no %s in the first part." % un.back(plain(one[0])))
    other = ({str(x) for x in f.free_symbols} | {str(x) for e in ends for x in e.free_symbols}) - un.LETTERS - {str(s)}
    if other:
        raise CalcError("%s has no value yet. Write it on a line above: %s := …" % ((un.back(plain(by_choice(other)[0])),) * 2))
    # with numbers in SI units from here on
    unit = next((e / amount(e)[0] for e in ends if e.is_finite is not False and value(e.subs(ONES)) not in (None, 0)), None)
    lo, hi = [float(e) if e.is_infinite else value(e.subs(ONES)).real for e in ends]
    if lo >= hi:
        raise CalcError("The first limit has to be smaller than the second.")
    sign = 1 if what == "max" else -1
    exact = []
    if sp.count_ops(f) < 60:
        try:
            exact = [x[s] for x in solutions([pieces.derive(f, s)], (one[0],), []) or []]
        except (sc.Timeout, MemoryError):
            raise
        except Exception:
            pass
    if pieces.has(f):
        exact += pieces.split(f, s)[0]
    at_ = lambda x: value(x.subs(ONES)).real
    unbounded = CalcError("There is no largest value here, it grows without end." if sign > 0 else "There is no smallest value here, it falls without end.")
    try:
        g = sp.lambdify(s, sign * f.subs(ONES), "mpmath")
        slope = sp.diff(f.subs(ONES), s)
    except Exception:
        raise CalcError("No value was found between the limits.")

    def height(x):
        try:
            y = complex(g(x))
            return y.real if y == y and abs(y.imag) < 1e-12 * (1 + abs(y)) and abs(y) < 1e300 else None
        except (sc.Timeout, MemoryError):
            raise
        except Exception:
            return None

    whole = lo == -float("inf") or hi == float("inf")
    if whole:
        inside = [at_(e) for e in exact if lo <= at_(e) <= hi]
        size = max([abs(x) for x in inside + [v for v in (lo, hi) if abs(v) < float("inf")]] or [0]) or 1
        window = [max(lo, -40 * size), min(hi, 40 * size)]
    else:
        window = [lo, hi]
    wide = window[1] - window[0]
    u = sp.Dummy()
    places = [window[0] + min(max(v, 0), 1) * wide for v in scan(slope.subs(s, window[0] + u * wide), u, 0, 1, 1000)]
    places += [at_(e) for e in exact if window[0] <= at_(e) <= window[1]] + [v for v in (lo, hi) if abs(v) < float("inf")]
    tops = [(height(x), x) for x in places]
    grid = [(height(x), x) for x in (window[0] + wide * k / 800 for k in range(801))]
    tops, grid = [[p for p in ps if p[0] is not None] for ps in (tops, grid)]
    if not grid:
        raise CalcError("It has no value between these limits.")
    high, low = max(p[0] for p in grid), min(p[0] for p in grid)
    if high - low <= 1e-13 * max(abs(high), abs(low)):
        raise CalcError("It has the same value everywhere.")
    top_ = max(tops)[1] if tops else max(grid)[1]
    beside = [abs(y - height(top_)) for y in (height(top_ - wide / 800), height(top_ + wide / 800)) if y is not None]
    near_ = 1e-10 * max([abs(height(top_)), *beside])
    if not tops or max(tops)[0] < high - near_:  # a corner, or no top at all
        x = max(grid)[1]
        a, b = max(window[0], x - wide / 800), min(window[1], x + wide / 800)
        for _ in range(90):
            p, q = a + (b - a) / 3, b - (b - a) / 3
            hp, hq = height(p), height(q)
            if hp is None or hq is None:
                raise unbounded
            a, b = (p, b) if hp < hq else (a, q)
        x = (a + b) / 2
        y = height(x)
        if y is None or y > high + 100 * (high - low):
            raise unbounded
        tops.append((y, x))
    best = max(tops)[0]
    if whole:
        for x, end in ((-float("inf"), lo), (float("inf"), hi)):
            if x == end:
                far = [height((1 if x > 0 else -1) * size * 10.0 ** k) for k in (2, 3, 4)]
                if any(y is not None and y > best - near_ for y in far):
                    raise CalcError("Without limits there is no one answer. Write them too: %s(…, %s, 0, 10)." % (what, un.back(plain(one[0]))))
    best_at = sorted(x for y, x in tops if y >= best - near_)
    apart_ = 1e-6 * wide
    best_at = [x for k, x in enumerate(best_at) if not k or x - best_at[k - 1] > apart_]
    if len(best_at) > 6:
        raise CalcError("It happens in more than six places. Choose a shorter interval.")
    out = []
    for x in best_at:
        edge = next((k for k, v in enumerate((lo, hi)) if abs(x - v) <= apart_), None)
        if edge in open_:
            raise CalcError("It comes closer and closer to the limit and has no largest value before it." if sign > 0 else "It comes closer and closer to the limit and has no smallest value before it.")
        same = ends[edge] if edge is not None else next((e for e in exact if abs(at_(e) - x) <= apart_), None)
        if same is None:
            k = round(x)
            if unit in (None, 1) and abs(x - k) <= apart_ and (height(k) if height(k) is not None else -1e300) >= best - near_:
                same = sp.Integer(k)
            else:
                facts["decimal"] = True
                same = sp.Float(x, 17) * (unit if unit is not None else 1)
        out.append(same)
    top = pieces.settle(f.subs(s, out[0]))
    typed = typed_units(found, facts, env)

    def say(e):
        m = amount(e)
        u_ = un.best(m[1], typed)
        got, _ = written_in(m, u_, facts, "", lang)
        if not physics and len(got) == 2 and len(got[0][1]) < 60:
            return "= %s \\approx %s" % (got[0][1], got[1][1]) if not simple(in_unit(m, u_)) else "= " + got[0][1]
        rel, t = got[0] if len(got) == 1 or simple(in_unit(m, u_)) else got[-1]
        return (r"\approx " if rel == "~" else "= ") + t

    if values:
        return {"found": [top], "typed": typed, "facts": facts, "note": note, "name": un.back(plain(one[0]))}
    where = []
    for k, e in enumerate(out):
        # as high all the way from the place before: a piece that is constant
        if k and (y := height((best_at[k - 1] + best_at[k]) / 2)) is not None and y >= best - near_:
            where[-1] = (where[-1][0], e)
        else:
            where.append((e, e))
    bare_ = lambda e: re.sub(r"^(?:=|\\approx)\s*", "", say(e))
    where = join(["%s %s" % (un.back(name_tex(one[0])), say(a)) if a is b else r"%s \le %s \le %s" % (bare_(a), un.back(name_tex(one[0])), bare_(b)) for a, b in where])
    return {"kind": "equation", "rhs": say(top) + r"\quad \left(%s\right)" % where, "ops": [], "op": "", **note}


_store = re.compile(r"(.+?)\s*(?::=|=)\s*(?=(?:\\operatorname\s*\{\s*)?(?:solve|\\?max|\\?min)\s*\}?(?:\s|\\ )*(?:\\left)?\()")


def letting(v, facts):
    env = Env()
    env.values, env.decimals = {PURE: v}, {PURE} if facts.get("decimal") else set()
    return env


def solution(tex, env, lang, fold, physics=True):
    """t_1 := solve(y(t) = 0, t, t > 0): the letter gets the solution, when there is one alone"""
    m = _store.match(tex)
    if not m:
        return None
    toks = tokens(un.scan(m.group(1) + "=1", fold)[0] if physics else m.group(1) + "=1")[:-2]
    name, rest = named(toks)
    if len(rest) == 3 and rest[0] == ("op", "(") and "solve" in tex:
        got = command(tex[m.end():], "", env, lang, physics, fold, values=True)
        if "function" not in got:
            raise CalcError("This is a number, not a function. Write %s := …" % un.back(plain(name)))
        f, x, good = got["function"]
        if len(good) != 1 or got["note"].get("say", "").startswith("C"):
            raise CalcError("Write start values as %s(0) = …" % un.back(plain(f)))
        if x != rest[1][1]:  # y(t) := solve(y' = y, …): t is the letter
            good = [good[0].subs(sym(x), sym(rest[1][1]))]
            got["rhs"] = "= " + function_text(good[0], got["typed"], got["facts"], lang)
        env.funcs = {**env.funcs, name: (rest[1][1], good[0])}
        env.values = {k: v for k, v in env.values.items() if k != name}
        env.typed[name] = got["typed"]
        env.decimals = env.decimals - {name} | ({name} if got["facts"].get("decimal") else set())
        said = re.sub(r"(\s|\\ |\\,|=|,|;)+$", "", tex.strip())
        return {"kind": "definition", "lhs": said, "rhs": got["rhs"][got["rhs"].index("= "):], "ops": [], "op": "", "name": un.back(plain(name)), **got["note"]}
    if rest:
        return None
    if name in un.VALUE:
        raise not_own(name)
    if not physics and ":=" not in m.group(0) and name in UNKNOWNS:
        return None
    got = command(tex[m.end():], "", env, lang, physics, fold, values=True)
    if "function" in got:
        raise CalcError("The solution is a function. Write %s(%s) := …" % (un.back(plain(name)), plain(got["function"][1])))
    found, typed, facts = got["found"], got["typed"], got["facts"]
    if len(found) != 1:
        if not found:
            raise CalcError("No solution was found, but there may still be one.")
        raise CalcError("There are %d solutions. Choose one with a limit: solve(…, %s > 0)." % (len(found), got["name"]))
    env.values = {**env.values, name: found[0]}
    env.funcs = {k: v for k, v in env.funcs.items() if k != name}
    env.typed[name] = typed
    env.decimals = env.decimals - {name} | ({name} if facts.get("decimal") else set())
    env.angles -= {name}
    if physics and facts.get("angles") and got.get("angle"):
        env.angles.add(name)
        rel, t = angle(found[0], facts, lang)["rhs"].split(" ", 1)
        rel = "~" if rel != "=" else rel
    elif has_error(found[0]):
        rel, t = "=", told_error(found[0], facts, typed, "", lang)["rhs"][2:]
    elif not physics:
        t = expression(PURE, tokens(PURE), "", letting(found[0], facts), lang)["rhs"]
        rel, t = "~" if t.startswith(r"\approx") else "=", re.sub(r"^(?:=|\\approx)\s*", "", t)
    else:
        m = amount(found[0])
        unit = unit_for(m, typed)
        parts, _ = written_in(m, unit, facts, "", lang)
        rel, t = parts[0] if len(parts) == 1 or simple(in_unit(m, unit)) else parts[-1]
    said = re.sub(r"(\s|\\ |\\,|=|,|;)+$", "", tex.strip())
    return {"kind": "definition", "lhs": said, "rhs": (r"\approx " if rel == "~" else "= ") + t, "ops": [], "op": "", "name": un.back(plain(name)), **got["note"]}


def near_limits(rel, name, limits, w, facts):
    """the solutions that keep to the limits: exact ones where they can be found, else with numbers"""
    s = sym(name)
    try:
        return system([rel], w, facts, (name,), limits)
    except CalcError:
        pass
    good = by_numbers(rel, name, limits, facts)
    whole_window = len(ends_of(limits, s)) == 2
    if whole_window and len(good) > 12:
        raise CalcError("The solutions are too long to write out.")
    return {"rhs": join(["%s = %s" % (sp.latex(s), r) if isinstance(r, sp.Integer) else r"%s \approx %s" % (sp.latex(s), w.near(r)) for r in (good if whole_window else good[:8])]), "say": BETWEEN if whole_window else BY_NUMBERS}


BY_NUMBERS = "Found with numbers between −60 and 60. There can be other solutions."
BETWEEN = "Found with numbers between the limits."


def by_numbers(rel, name, limits, facts):
    s = sym(name)
    ends = ends_of(limits, s)
    if len(ends) == 2:
        roots = [v if v.is_Integer and fits(rel, s, v, facts) else sp.Float(v, 17) for v in in_window(rel.lhs - rel.rhs, s, ends[True], ends[False])]
    else:
        roots = [near_whole(v, rel, s, facts) for v in scan(rel.lhs - rel.rhs, s)]
        roots = [sp.Float(v, 17) if not isinstance(v, sp.Integer) else v for v in roots]
    good = [r for r in roots if within(limits, {s: r}) and has_value(s, r, facts)]
    if not good:
        raise CalcError("No solution was found, but there may still be one.")
    return good


def with_unit(v, sides, env):
    """t_1 = √(2 · 1.8 / 9.81) = 0.6058 s: the unit stands behind a later side, and belongs to all of it"""
    for side in sides:
        try:
            r = Reader(side, env.bound(), {})
            w = r.expr()
            r.end()
        except CalcError:
            continue
        if not {str(x) for x in w.free_symbols} & un.LETTERS or {str(x) for x in w.free_symbols} - un.LETTERS:
            continue
        n, unit = w.as_independent(*w.free_symbols, as_Add=False)
        return v * unit if n != 0 and abs(sp.N(v / n) - 1) < 0.02 else w
    return v


def told(tex, env):
    """What a formula of the answer says about a letter or a function: v = s/t = 12 is told by the first side that has a
    value. The latest one holds. -> its name, or None"""
    lines = statements(tokens(tex))
    found, bad = None, None
    for toks in lines:
        parts, rels = cut(toks, lambda t: t in RELS or t == ("cmd", "approx"))
        if len(parts) < 2 or any(RELS.get(r) not in ("=", ":=", None) for r in rels):
            continue
        # t_1 ≈ 0.61 s says it too, when nothing exact does
        about = [p for p, r in zip(parts[1:], rels) if RELS.get(r) not in ("=", ":=")] if env.vectors else []
        parts = [parts[0], *(p for p, r in zip(parts[1:], rels) if RELS.get(r) in ("=", ":=")), *about]
        # D := b² − 4ac = 1: a side with a value comes before one of letters
        ways = [(side, rels[0] != ("op", ":=")) for side in parts[1:]]
        for side, asks in [*((side, True) for side, sure in ways if not sure and len(ways) > 1), *ways]:
            fresh = Env()
            fresh.values, fresh.funcs, fresh.many, fresh.forms, fresh.decimals = env.values, env.funcs, env.many, env.forms, env.decimals
            fresh.vectors, fresh.pairs, fresh.errors, fresh.angles = env.vectors, env.pairs, env.errors, env.angles
            d = definition([*parts[0], ("op", ":="), *side], fresh)
            if not d or d[0] in ("e", "i") or (d[1] is None and d[0] in UNKNOWNS and rels[0] != ("op", ":=")):
                break
            # v(t) = 0 and v'(t) = 2t where v is known ask when, they don't say what v is
            if rels[0] == ("op", "=") and d[1] and (unprimed(d[0]) != d[0] and (unprimed(d[0]) in env.funcs or side == [("num", "0")]) or d[0] in env.funcs and ("let", d[1]) not in side):
                break
            if d[1] is None and rels[0] != ("op", ":="):  # n := n + 1 counts on
                fresh.values = {k: v for k, v in env.values.items() if k != d[0]}
            try:
                found = define([*parts[0], ("op", ":="), *side], fresh, asks)
            except CalcError as e:
                bad = e
                continue
            if found:
                if env.vectors and d[1] is None and found[2].is_number:
                    fresh.values = {**fresh.values, found[0]: with_unit(found[2], parts[1:], env)}
                env.values, env.funcs, env.many, env.forms, env.decimals = fresh.values, fresh.funcs, fresh.many, fresh.forms, fresh.decimals
                found = found[0]
                break
    if bad and not found:
        raise bad
    return found


_says = re.compile(r"^((?:[^=:\\]|\\(?!approx(?![a-z])).)*?)(?:=|\\approx(?![a-z]))(?=(?:\s|\\ |~)*[^\s=])")


def only_writes(tex, env, to=lambda n: n):
    """m = 5 kg is writing, m := 5 kg gives m its value: the line is kept, so that := can be offered where m is needed"""
    m = _says.match(tex)
    if not m or ":=" in tex or len(tex) > MAX_TEX:
        return
    try:
        name, rest = named(tokens(un.scan(lettered_line(m.group(1), env.vectors) + "=1")[0] if env.vectors else m.group(1) + "=1")[:-2])
    except (CalcError, AssertionError, IndexError):
        return
    if rest and (rest[0] != ("op", "(") or rest[-1] != ("op", ")") or len(rest) != 3) or unprimed(name) in ("e", "i") or not env.vectors and not rest and name in UNKNOWNS:
        return  # x = 2 in maths is a solution
    if env.vectors and as_text(name) in un.CONSTANTS and same_constant(as_text(name), tex[m.end():]):
        return
    env.written = {**{k: t for k, t in env.written.items() if k != to(name)}, to(name): tex}


def is_written(tex):
    """F = ma and v(t) = v_0 + at: a name, and what it is said to be"""
    m = _says.match(tex)
    try:
        name, rest = named(tokens(un.scan(m.group(1) + "=1")[0])[:-2])
        return not rest or rest[0] == ("op", "(") and len(rest) == 3
    except (CalcError, AssertionError, AttributeError, IndexError):
        return False


def same_constant(name, side):
    """g = 9,81 m/s² says what g is anyway; 1,6 m/s² is another one, which has to be set"""
    try:
        return abs(float(quantity(tokens(un.scan(side)[0]), Env())[0] / un.VALUE[un.CHAR["const " + name]]) - 1) < 0.006
    except Exception:
        return False


def has_it(env, n):
    return any(n in of for of in (env.values, env.funcs, env.many, env.grids))


def stands_on(used, env):
    """these names, and the ones that their values and functions are written with: the k in x(t) := A·cos(√(k/m)·t)"""
    found, look = set(used), list(used)
    of = {}
    for n, x, e in [*((n, (), e) for n, e in env.values.items()), *((n, x, e) for d in (env.funcs, env.many) for n, (x, e) in d.items())]:
        own = {as_text(str(v)) for v in (x if isinstance(x, tuple) else (x,))}  # the t of s(t) asks for no value
        for k in {as_text(n), unprimed(as_text(n))}:
            of.setdefault(k, []).append({as_text(str(v)) for v in getattr(e, "free_symbols", ())} - own)
    for n, names in env.needs.items():
        if not has_it(env, n):
            of.setdefault(as_text(n), []).append(names)
    while look:
        for names in of.get(look.pop(), ()):
            new = names - found
            found |= new
            look += new
    return found


def unset(toks, env, rows, before):
    """The names in this line that lines above only write: {set: their names, lines: [{row: its place in the window, was, tex: the
    line with :=}]}, or None. What such a line stands on comes along: F = ma needs m and a."""
    said = lambda names: {k for n in names for k in (as_text(n), unprimed(as_text(n)))}
    used = stands_on(said(names_in(toks)), env)
    found, look = {}, [n for n in env.written if as_text(n) in used or unprimed(as_text(n)) in used]
    while look:
        n = look.pop(0)
        if n in found or has_it(env, n) or len(found) >= 8:
            continue
        found[n] = tex = env.written[n]
        try:
            right = said(names_in(tokens(un.scan(lettered_line(tex[_says.match(tex).end():], env.vectors), known=lettered(env))[0] if env.vectors else tex[_says.match(tex).end():])))
        except CalcError:
            right = ()
        look += [k for k in env.written if k != n and (as_text(k) in right or unprimed(as_text(k)) in right)]
    if not found:
        return None
    at = lambda tex: next((k for k in range(len(rows) - 1, -1, -1) if rows[k] == tex), None)
    found = {n: t for n, t in env.written.items() if n in found}
    lines = [{"row": at(tex), "was": tex, "tex": (m := _says.match(tex)).group(1).rstrip() + ":=" + tex[m.end():].lstrip()} for tex in found.values()]
    if any(x["row"] is None and x["was"] not in before for x in lines):
        return None
    return {"set": [un.back(plain(as_text(n))) for n in found], "lines": lines}


class Needed(CalcError):
    """a constant that a line above writes with another value: what unset() says of it"""


ONLY_WRITTEN = "No value yet: %s. “=” only writes, “:=” sets."
_by = re.compile(r"[,;](?:\s|\\ )*((?:\\text\{[A-Za-z]\}|\\[a-zA-Z]+|[A-Za-z])(?:_(?:\w|\{[^{}]*\}))?'*)(?:\s|\\ )*(?=[,;|)]|\\right)")


def asked_for(tex, env, rows, before, fold):
    """the same for a line of the window. What it says itself is not asked for, nor the letter it is solved or derived by"""
    if not env.written:
        return None
    read = lambda tex: tokens(grids.flat(scanned(tex, env, fold)[0] if env.vectors else tex, bool(env.grids)))
    try:
        try:
            toks = read(tex)
        except CalcError:  # solve(…, t)
            toks = [t for p in re.split(r"[,;|]", re.sub(r"\\operatorname\s*\{\w+\}|\\left(?![a-z])|\\right(?![a-z])", " ", tex)) if p.strip() for t in read(p)]
        parts, rels = cut(toks, lambda t: t in RELS)
        if rels and parts[0] and parts[0][0][0] == "let" and not named(parts[0])[1]:
            toks = [t for p in parts[1:] for t in p]
        by = {n for m in _by.finditer(tex) for n in names_in(tokens(un.scan(m.group(1) + "=1")[0] if env.vectors else m.group(1)))}
        less = env.bound()
        less.written = {n: t for n, t in env.written.items() if n not in by}
        # g is gravity until a line writes another one: then nobody knows which is meant
        own = [as_window(un.FIXED[t[1]]) for t in toks if t[0] == "let" and t[1] in un.FIXED] if env.vectors else []
        return unset([*toks, *(("let", n) for n in own if n in less.written)], less, rows, before)
    except (CalcError, IndexError):
        return None


def another_constant(tex, env, rows, before, fold):
    """a constant that a line above writes with another value is not used in silence"""
    if env.vectors and any(as_text(n) in un.CONSTANTS for n in env.written) and (need := asked_for(tex, env, rows, before, fold)) and any(n in un.CONSTANTS for n in need["set"]):
        return need
    return None


def only_written(tex, env, constants=False):
    """The names on the right of this line that lines above only write, as they are in the text. constants: only such a g
    that is written with another value than it has"""
    names = {as_text(n) for n in env.written if not has_it(env, n) and not (constants and as_text(n) not in un.CONSTANTS)}
    if not names or ":=" not in tex:
        return set()
    def letters(part):
        try:
            toks = tokens(grids.flat(un.scan(lettered_line(part, True))[0] if env.vectors else part, bool(env.grids)))
        except CalcError:
            return set()
        return {un.FIXED.get(n) or as_text(n) for n in (t[1] for t in toks if t[0] == "let")}
    left, _, right = tex.rpartition(":=")
    used = letters(right) - letters(left)  # the t of s(t) is no value
    return {n for n in names if n in used or unprimed(n) in used}


def spoil(tex, env, why=""):
    """This line sets a name anew and can't be read: the name has no value from here on, never the old one"""
    try:
        name = named(tokens(un.scan(tex.split(":=" if ":=" in tex else "=")[0] + "=1", known=None if env.vectors else set())[0])[:-2])[0]
    except (CalcError, IndexError):
        return
    needs = only_written(tex, env)
    env.needs = {**{k: v for k, v in env.needs.items() if k != name}, **({name: needs} if needs else {})}
    if needs:
        why = ONLY_WRITTEN % ", ".join(sorted(needs))
    for n in {name, as_text(name)}:
        for of in ("values", "funcs", "many", "forms", "grids"):
            setattr(env, of, {k: v for k, v in getattr(env, of).items() if k != n})
        env.spoilt[n] = why or "%s is set above, but that line can’t be worked out." % plain(as_text(name))


_lacks = re.compile(r"(\S+) (?:has no value yet|isn’t set yet|is not set yet)")


def because(text, env):
    """a name without a value that a line above should have given one: that line is the reason"""
    m = _lacks.match(in_words(text))
    if m and env.spoilt:
        return next((why for n, why in env.spoilt.items() if in_words(plain(un.back(n))) == m.group(1) and not any(n in of for of in (env.values, env.funcs, env.many, env.grids))), text)
    return text


def as_text(k):
    """the \\m of the window as the m of the text"""
    one = 0xA100 < ord(k[0]) < 0xA180  # Δx and an F with an arrow are written the same in both
    return (chr(ord(k[0]) - 0xA100) if one else un.FIXED[k[0]]) + k[1:] if one or len(un.FIXED.get(k[0], "")) == 1 else k


def remember(b, env, units, light=False):
    """what a formula of the answer says, for the ones after it -> the name that has a value now, or None. light: see scan"""
    if not isinstance(b, str) or len(b) > MAX_TEX or not ("=" in b or units and "\\approx" in b):
        return None
    if ":=" not in b and not env.equals:
        only_writes(b, env, as_text)
        return None
    if b.count(":=") > 1:  # a := b := 5
        *names, last = b.split(":=")
        return [remember(n + ":=" + last, env, units, light) for n in reversed(names)][-1]
    if units and ":=" in b and "solve" in b:  # what it finds is set by the reader of the window
        return as_there(b, env)
    try:
        b = lettered_line(b, units)
        if units and only_written(b, env, True):
            return spoil(b, env)
        try:
            name = said_by(b, env, units, light)
        except Unsure as e:
            # 2m can be meters or a mass: the reading counts whose units fit, when there is only one
            ways = []
            for lean in ("unit", "own"):
                now = env.bound()
                try:
                    if (n := said_by(b, now, units, light, lean)) and fit(now, n):
                        ways.append((lean, now.values.get(n)))
                except CalcError:
                    pass
            if len(ways) != 1 and not (ways and ways[0][1] is not None and ways[0][1] == ways[-1][1]):
                return spoil(b, env, str(e))
            name = said_by(b, env, units, light, ways[0][0])
        return name or (spoil(b, env) if ":=" in b else None)
    except (sc.Timeout, MemoryError):
        raise
    except Exception:
        return spoil(b, env)


BOTH_UNDER = "In a line above, the %s under the line can be the unit or your %s. Write the number in front of the fraction for the unit, or 1·%s for your %s."


def renamed(env, to):
    """the same with every name as to() writes it, also in the functions"""
    new = env.bound()
    def body(e):
        swap = {v: sym(to(str(v))) for v in e.free_symbols if str(v) not in un.LETTERS and to(str(v)) != str(v)} if isinstance(e, sp.Basic) else {}
        return e.subs(swap, simultaneous=True) if swap else e
    var = lambda x: tuple(map(to, x)) if isinstance(x, tuple) else to(x)
    new.values = {to(k): v for k, v in env.values.items()}
    new.grids = {to(k): v for k, v in env.grids.items()}
    for of in ("funcs", "many", "forms"):
        setattr(new, of, {to(k): (var(x), body(e)) for k, (x, e) in getattr(env, of).items()})
    new.decimals, new.light = {to(k) for k in env.decimals}, frozenset(map(to, env.light))
    new.typed, new.wrote, new.spoilt, new.written, new.needs = ({to(k): v for k, v in d.items()} for d in (env.typed, env.wrote, env.spoilt, env.written, env.needs))
    return new


def as_window(n):
    """the m of the text as the \\m of the window"""
    return un.own(n[0]) + n[1:] if n[0] != "t" and (unprimed(n) in un.UNITS or unprimed(n) in un.CONSTANTS) and len(unprimed(n)) == 1 else n


def as_there(b, env, lang="en", fold=False):
    """a line of a calculator, read as it is read there, for a formula of the text -> the name that it sets, or None"""
    was = renamed(env, as_window)
    line = lettered_line(b, True)
    try:
        out = assigned(line, was, lambda t, e: amounts(t, "", e, lang, fold))
        name = out["kind"] == "definition" and named(tokens(un.scan(line.split("=")[0].removesuffix(":") + "=1")[0])[:-2])[0]
    except (sc.Timeout, MemoryError):
        raise
    except Exception:
        name = None
        if ":=" in b:
            spoil(line, was)
    new = renamed(was, as_text)
    if name:
        name = as_text(name)
        new.wrote[name] = next((x for x in map(un.single, reversed(re.split(r"=|\\approx(?![a-z])", line)[1:])) if x), None)
    for of in ("values", "grids", "funcs", "many", "forms", "decimals", "light", "typed", "wrote", "spoilt", "needs"):
        setattr(env, of, getattr(new, of))
    return name or None


class Unsure(CalcError):
    """a letter right behind a number that can be the unit or the student's own"""


def fit(env, name):
    """do the units of what this name is go together"""
    if name not in env.values:
        return True
    try:
        amount(env.values[name])
        return True
    except CalcError:
        return False


def said_by(b, env, units, light, lean=""):
    line, found = b, []
    # s = 80 m says a length, also where m has a value already
    just = next((x for x in map(un.single, reversed(re.split(r"=|\\approx(?![a-z])", b)[1:])) if x), None)
    if units:
        under = re.search(r"\}\{(.*)\}$", just[1]) if just else None  # but not 336 J/N where N is a force
        sure = just and just[1] and not (under and {x for x in re.findall("[A-Za-z]+", under.group(1)) if x in env.values} - un.UNDER)
        line, found = un.scan(grids.flat(b, bool(env.grids)), known=set() if sure else set(env.values), time="t" in env.values, funcs=called(env), light=light, lean=lean)
    maybe = next((n for *_, kind, n in found if kind == "maybe"), None)
    if maybe:
        raise Unsure(BOTH_UNDER % ((maybe[1:],) * 4) if maybe[0] == "/" else BOTH_WAYS % ((maybe,) * 4))
    toks = tokens(line)
    if units and grids.speaks(toks, env):
        row_ = grids.row(b, toks, "", env, "en", [n for *_, kind, n in found if kind == "unit"], True)
        return letter_of(toks)[0] if row_["kind"] == "definition" else None
    name = told(line, env)
    if name:
        bare(name, line, env)
        env.light = env.light - {name} | ({name} if any(n == "c" and kind == "const" for *_, kind, n in found) or names_in(toks) - {name} & env.light else set())
        env.typed[name] = [n for *_, kind, n in found if kind == "unit"]
        env.wrote[name] = just
    return name


BOTH_WAYS = "In a line above, 1%s can be 1 %s or 1·%s. Write it with a space for the unit, or with · for your %s."


def earlier(b, env, lang, fold):
    """What a part of the task before this window said. A line of another window ({"tex", "units"}) is read as there;
    in a formula of the text m = 5 kg is a mass, which here is \\m."""
    if isinstance(b, dict) or ":=" in b and "solve" in b:
        tex = str(b.get("tex") or "") if isinstance(b, dict) else b
        if ":=" not in tex and not env.equals:
            only_writes(tex, env)
        elif "=" in tex and len(tex) <= MAX_TEX:
            try:
                assigned(lettered_line(tex, True), env, lambda t, e: amounts(t, "", e, lang, fold))
            except (sc.Timeout, MemoryError):
                raise
            except Exception:
                if ":=" in tex:
                    spoil(tex, env)
        return
    if ":=" not in b and not env.equals:
        return only_writes(b, env, as_window)
    here, lost = env.bound(), dict(env.spoilt)
    # the m of the text is the \\m of the window, whichever of them said it
    for of in ("values", "funcs", "many", "grids"):
        has = getattr(here, of)
        setattr(here, of, {**has, **{as_text(k): v for k, v in has.items()}})
    here.decimals = here.decimals | {as_text(k) for k in here.decimals}
    name = remember(b, here, True, True)
    if not name:
        new = next((why for n, why in env.spoilt.items() if lost.get(n) != why), None)
        if new or "=" in b and len(lost) < len(env.spoilt):
            spoil(b, env, new)
        return
    window = as_window
    to = window(name)
    env.forms = {k: f for k, f in env.forms.items() if k != to}
    for of in ("grids", "values", "funcs", "many"):
        setattr(env, of, {k: v for k, v in getattr(env, of).items() if k != to})
    if name in here.grids:
        env.grids[to] = here.grids[name]
    elif name in here.funcs:
        x, body = here.funcs[name]
        # a letter in it stays one as long as the window has it with the same value
        body = body.subs({v: here.values[str(v)] if env.values.get(window(str(v))) != here.values[str(v)] else sym(window(str(v))) for v in body.free_symbols if str(v) in here.values}, simultaneous=True)
        free = {v: sym(window(str(v))) for v in body.free_symbols if str(v) != x and str(v) not in un.LETTERS}
        body = body.subs(free, simultaneous=True)
        if name in here.forms:
            env.forms[to] = (x, here.forms[name][1].subs({v: sym(window(str(v))) for v in here.forms[name][1].free_symbols if str(v) in here.values}, simultaneous=True).subs(free, simultaneous=True))
        env.funcs = {**env.funcs, to: (x, body)}
    elif name in here.many:
        x, body = here.many[name]
        env.many = {**env.many, to: (x, filled(here, body, *x))}
    else:
        env.values = {**env.values, to: here.values[name]}
    env.light = env.light - {to} | ({to} if name in here.light else set())
    env.typed[to] = here.typed.get(name, [])
    env.decimals = env.decimals - {to} | ({to} if name in here.decimals else set())


def set_before(b, env, lang, fold):
    """The same for maths: what was set with := in the answer."""
    tex = str(b.get("tex") or "") if isinstance(b, dict) else str(b)
    if ":=" not in tex or len(tex) > MAX_TEX:
        return only_writes(tex, env)
    try:
        assigned(lettered_line(tex, False), env, lambda t, e: row(t, "", e, lang))
    except (sc.Timeout, MemoryError):
        raise
    except Exception:
        spoil(tex, env)


def numbers_in(tex, names, env, worth):
    """The student's own formula with the student's own values in it, v_2 - v_1 -> 22 m/s - 6 m/s, or None. It says the
    same: read again it has to be worth the same."""
    if not names or any(not env.wrote.get(n) for n in names):
        return None
    out, i, before = "", 0, ""  # before: what stands in front: a value, an operator, a function
    part = re.compile(r"\\(?:text|mathrm)\{[A-Za-z]\}|\\Delta\s*[A-Za-z]|\\[A-Za-z]+|[A-Za-z]")
    low = re.compile(r"\s*_\s*(?:\{(?:[^{}]|\{[^{}]*\})*\}|\\[A-Za-z]+|.)")
    while i < len(tex):
        m = part.match(tex, i)
        k = low.match(tex, m.end()) if m else None
        end = k.end() if k else m.end() if m else i + 1
        piece = tex[i:end]
        name = None
        if m:
            try:
                name = letter_of(tokens(un.scan(piece, known=set())[0]))[0]
            except CalcError:
                pass
        gravity = piece == "g" and "g" not in env.values
        if gravity or name in names:
            number, unit = (un.CONSTANTS["g"][2].replace("{,}", ".").split("\\ ") if gravity else env.wrote[name])
            body = number + ("\\ " + unit if unit else "")
            up = re.match(r"\s*\^", tex[end:])
            if before == "function" or number.startswith("-") and (out.strip() and not re.search(r"[{(=]\s*$", out) or up) or up and (unit or not number.isdigit()):
                body = r"\left(%s\right)" % body
            out += (r"\cdot " if before == "value" else "") + body
            before = "value"
        elif piece.isspace() or piece == "~" or re.fullmatch(r"\\(?:left|right|displaystyle)", piece) or piece == "\\" and tex[i + 1:i + 2] in tuple(" ,;:!"):
            if piece == "\\":
                end += 1
                piece = tex[i:end]
            out += "" if before == "value" and piece[-1] == " " else piece
        elif re.match(r"\\[dt]?frac|\\sqrt", piece) or piece == "(" and before == "value":
            out += (r"\cdot " if before == "value" and piece != "(" else "") + piece
            before = ""
        elif m or piece == "\\":
            if name and not piece.startswith("\\"):
                return None
            out += piece
            before = "function" if piece[1:] in FUNCS else "value" if piece == r"\pi" else ""
        else:
            near = piece.isdigit()
            out += (r"\cdot " if near and before == "value" and not re.search(r"[\d,.}]\s*$|[\^{]\s*$", out) else "") + piece
            before = "value" if near or piece in ")}" else before if piece in ",." else ""
            if piece == "^":  # what it is raised to goes through as it is
                g = re.compile(r"\s*(\{\d+\}|\d)").match(tex, end)
                if not g:
                    return None
                out += g.group(1)
                end, before = g.end(), "value"
        i = end
    try:
        again, _, left = quantity(tokens(un.scan(out, known=set())[0]), Env())
        return None if left or sp.simplify(again - worth) != 0 else out.strip()
    except CalcError:
        return None


def live(req):
    lang = "fi" if req.get("lang") == "fi" else "en"
    tex, ask = str(req.get("live") or ""), str(req.get("ask") or "=")
    env = Env()
    said = {}
    units, fold = req.get("units") is True, req.get("fold") is True
    env.vectors, env.equals = units, req.get("equals") is True
    if len(tex) > MAX_TEX:
        raise CalcError("This line is too long.")

    def step(k, b, env, said):
        if isinstance(b, dict) and b.get("given") is True:  # the task says it, and there "=" gives a value
            was, env.equals = env.equals, True
            name = remember(str(b.get("tex") or ""), env, units)
            env.equals = was
        elif isinstance(b, dict):  # a line of a calculator
            b = str(b.get("tex") or "")
            name = as_there(b, env, lang, fold) if units and len(b) <= MAX_TEX and (":=" in b or env.equals) else remember(b, env, units)
        else:
            name = remember(b, env, units)
        if name:
            said[name] = k

    said, _ = after((req.get("before") or [])[-LIVE_BEFORE:], env, ("live", lang, units, fold, env.equals), step, said)
    tex = lettered_line(tex, units)
    plain_tex = tex
    found = []
    if units:
        tex, found = un.scan(grids.flat(tex), known={*env.values, *env.written}, time="t" in env.values, funcs=called(env))
        tex, _ = degrees(tex, env)
    toks = tokens(tex)
    if not units:  # in maths a letter without a value says nothing here
        env.spoilt = {}
    if grids.speaks(toks, env):
        return grids.live(plain_tex, toks, ask, env, lang, [n for *_, kind, n in found if kind == "unit"], units)
    names = names_in(toks)
    out = {"uses": sorted({k for n, k in said.items() if n in names or unprimed(n) in names})}
    if ask != ">" and (needs := unset(toks, env, [], [str(b.get("tex") or "") if isinstance(b, dict) else str(b) for b in (req.get("before") or [])[-LIVE_BEFORE:]])):
        return {**out, "ways": [], "fix": needs}
    ways = []
    # decimals as in the formulas it comes from
    source = " ".join([plain_tex, *(str(b.get("tex") or "") if isinstance(b, dict) else str(b) for b in (req.get("before") or [])[-LIVE_BEFORE:])] if out["uses"] else [plain_tex])
    comma = st.decimal_comma(source) or (lang == "fi" and not re.search(r"\d\.\d", source))

    # x + 2 for 2 + x is no news
    same = lambda t: letters_in(t) if re.search("[A-Za-z]", re.sub(r"\\[A-Za-z]+", "", t)) else plainly(t)

    def way(rel, body, op=""):
        if comma:
            body = re.sub(r"(?<=\d)\.(?=\d)", "{,}", body)
        body = re.sub(r"^\\ |\s+$", "", body).strip()
        if body and not any(same(body) == same(t) for t in (tex, plain_tex)) and all(plainly(body) != plainly(w["tex"]) for w in ways) and len(body) <= 400:
            ways.append({"rel": rel, "tex": un.back(body) if un.WORD else body, "op": op})

    if units and not any(rel in RELS for rel in toks):
        e, facts, left = quantity(toks, env)
        # what is left with letters says nothing that the student does not see; 5m where m is a mass can be two things
        if left or any(kind == "maybe" for *_, kind, _ in found):
            return {**out, "ways": []}
        if is_vector(e) or has_error(e):
            typed = [n for *_, kind, n in found if kind == "unit"] + [t for n in facts.get("used", ()) for t in env.typed.get(n, ())]
            way("=", re.sub(r"^(?:=|\\approx)\s*", "", told_amount(e, facts, typed, "", lang, env=env)["rhs"]), "exact")
            return {**out, "ways": ways, "sum": not out["uses"]}
        put = numbers_in(plain_tex, names & set(said), env, e) if ask == "=" else None
        if put:
            way("=", put, "put")
        if found or {str(x) for x in e.free_symbols} & un.LETTERS or facts.get("used"):
            typed = [n for *_, kind, n in found if kind == "unit"] + [t for n in facts.get("used", ()) for t in env.typed.get(n, ())]
            try:
                m = amount(e, toks, typed)
            except CalcError:
                # 2m + 3s without a space can be letters: only what is surely a unit is worth a word
                if any(len(n) > 1 or re.search(r"(?:\\[ ,;:]|~)$|\\text", plain_tex[:at + 5 if plain_tex.startswith("\\text", at) else at]) for at, _, kind, n in found) or not found:
                    raise
                return {**out, "ways": []}
            now = unit_for(m, typed, facts.get("steps", 0))
            near = ask == "~"
            for unit in [now, *(un.written(n) for n in un.others(m[1], now, m[2]))]:
                value_ = in_unit(m, unit)
                parts, _ = written_in(m, unit, facts, "", lang)
                if near or not simple(value_):
                    parts = [p for p in parts if p[0] == "~" or value_.is_Integer][-1:] or parts[-1:]
                if unit is not now:
                    # another unit only where its number is easy to read
                    if len(ways) >= 4 or near or not 1 <= abs(value(value_)) < 10000 or m[1] != (0, 1, -1, 0, 0, 0) and not m[2] and 1 <= abs(value(in_unit(m, now))) < 1000:
                        continue
                    parts = parts[-1:]
                for rel, body in parts:
                    way("~" if near and rel == "=" and not value_.is_Integer else rel, body, "unit:" + unit.text() if unit is not now else "decimal" if rel == "~" or value_.is_Rational and terminating(value_) and "frac" not in body else "exact")
            return {**out, "ways": ways[:1] if near else ways[:4], "sum": not out["uses"]}
    # in physics it is a tool and not a method: numbers, and never what can be done with the letters
    if ask == ">" and not units:
        r = row(tex, "", env, lang)
        rhs = r.get("rhs") or ""
        if r["kind"] != "equation" or not rhs.startswith("\\"):
            return {**out, "ways": []}
        body = re.sub(r"^\\(Leftrightarrow|Rightarrow)\\ ", "", rhs)
        near = re.compile(r" \\approx -?[\d.{},]+(?:\s*\\cdot\s*10\^\{-?\d+\})?")
        way(">", near.sub("", body), "exact")
        way(">", body, "decimal")
        return {**out, "ways": ways}
    if ask == ">":
        return {**out, "ways": []}
    r = row(tex, "decimal" if ask == "~" else "", env, lang)
    if r["kind"] not in (("number",) if units else ("number", "expression")):
        return {**out, "ways": []}

    def sides(r, op):
        for part in re.split(r"(?=(?:= |\\approx ))", r.get("rhs") or ""):
            if part.startswith("= "):
                way("=", part[2:].strip(), op or r.get("op") or "")
            elif part.startswith("\\approx "):
                way("~", part[8:].strip(), "decimal")

    sides(r, "")
    if ask == "~":
        ways.sort(key=lambda w: w["rel"] != "~")
        return {**out, "ways": ways[:1], "sum": r["kind"] == "number" and not out["uses"]}
    if r["kind"] == "expression" and not r.get("say", "").startswith("Worked"):
        for op in ("factor", "expand"):
            if op in r["ops"] and r.get("op") != op:
                other = row(tex, op, env, lang)
                # a fraction taken apart is seldom what is wanted
                if op == "factor" or r"\frac" not in other["rhs"]:
                    sides(other, op)
    # sum: numbers alone, so what follows is simply how the line goes on
    return {**out, "ways": ways[:4], "sum": r["kind"] == "number" and not out["uses"]}


# a key of the window writes places to fill: \\frac{d}{d}\\left(\\right). An integral may leave both its ends empty.
_places = re.compile(r"[{[]\s*[}\]]|\\left\s*([(|])\s*\\right|\\frac\{d[^{}]*\}\{d\s*\}|_\{\s*(?:\\to(?![a-z])|=)|(?:\\to|=)\s*\}|\\int.*(?<![A-Za-z\\])d\s*$")
_named = [
    (r"\\frac\s*\{\s*\}\s*\{\s*\}", "The fraction is empty."), (r"\\frac\s*\{\s*\}", "The top of the fraction is empty."),
    (r"\\sqrt\s*(?:\[[^\[\]]*\])?\s*\{\s*\}", "The root is empty."), (r"\^\s*\{\s*\}", "The power is empty."),
    (r"\\left\s*\|\s*\\right", "There is nothing between “|” and “|”."), (r"\\left\s*\(\s*\\right", "These brackets are empty."),
]


def waiting(tex):
    """what is said of a place that is still empty, or None"""
    tex = re.sub(r"_\{\s*\}\s*\^\{\s*\}", " ", tex)
    if not _places.search(tex):
        return None
    if re.search(r"\\int\s*_\s*\{\s*\\left\(.*(?:,|\{,\})\s*-?\d+(?:,|\{,\})\d+(?:,|\{,\})-?\d+[^,(){}]*\\right\)\s*\}", tex):
        return "Write a semicolon between the limits, as in 0;1."
    if len(_places.findall(tex)) > 1 and not re.search(_named[0][0], tex) or re.search(r"\\(?:int|sum|prod|lim)|\\frac\{d", tex):
        return "Fill in the empty place."
    return next((said for at, said in _named if re.search(at, tex)), "The bottom of the fraction is empty." if re.search(r"\\frac\s*\{.*\}\s*\{\s*\}", tex) else "Fill in the empty place.")


def lettered_line(tex, physics):
    """the line with one letter for each name, however long it is written"""
    tex = pieces.flat(un.indexed(tex))
    if ":=" in tex:
        un.learn(tex, physics)
    return un.worded(tex) if un.WORD else tex


# a message is read as it stands: V, never \\text{V}
_said = re.compile(r"\\(?:text|mathrm)\{([^{}]*)\}")
in_words = lambda text: _said.sub(r"\1", un.back(text)).replace("\\Delta ", "Δ").replace("\\Delta", "Δ")


# What the lines above came to, kept from one request to the next: whoever writes a line asks for it many times, and
# the thirty lines before it are the same each time. The names of a request (units.WORD) belong to it.
KEPT = collections.OrderedDict()
MOST_KEPT = 600
marked = lambda *what: hashlib.sha1(repr(what).encode()).digest()


def copied(env):
    new = Env()
    for n, v in vars(env).items():
        setattr(new, n, type(v)(v) if isinstance(v, (dict, set, list)) else v)
    return new


def keep(mark, env, more=None):
    KEPT[mark] = (copied(env), dict(un.WORD), dict(pieces.SAID), more)
    while len(KEPT) > MOST_KEPT:
        KEPT.popitem(last=False)


def kept(mark):
    """-> (the env after these lines, what was kept with it), with the names of then, or None"""
    if mark not in KEPT:
        return None
    KEPT.move_to_end(mark)
    env, words, said, more = KEPT[mark]
    un.forget()
    un.recall(words)
    pieces.SAID.clear()
    pieces.SAID.update(said)
    return copied(env), more


def after(items, env, way, step, more=None):
    """What stands before, one after the other, from the last one that is known: step(k, item, env, more). env is changed.
    -> (more, the mark of where it is now)"""
    marks = [marked("start", way)]
    for b in items:
        marks.append(marked(marks[-1], b if isinstance(b, str) else ("given" if b.get("given") is True else "tex", str(b.get("tex") or "")) if isinstance(b, dict) else str(b)))
    at = next((k for k in range(len(items), 0, -1) if marks[k] in KEPT), 0)
    if at:
        was, more = kept(marks[at])
        vars(env).clear()
        vars(env).update(vars(was))
        more = more and dict(more)
    for k in range(at, len(items)):
        step(k, items[k], env, more)
        keep(marks[k + 1], env, more and dict(more))
    return more, marks[-1]


# words of other calculators, as the box leaves them: it makes a function of the exp in "expand"
_abs = re.compile(r"(?:\\operatorname\s*\{\s*abs\s*\}|(?<![\\A-Za-z])abs)(?:\s|\\ )*(\\left)?\(")
_expand = re.compile(r"\\exp\s*and(?=(?:\s|\\ )*(?:\\left)?\()")
_binom = re.compile(r"(?:\\operatorname\s*\{\s*binom\s*\}|(?<![\\A-Za-z])binom)(?=(?:\s|\\ )*(?:\\left)?\()")


# log2(8) and log10(x)
_log_base = re.compile(r"\\log\s*(\d+)(?=(?:\s|\\ )*(?:\\left\s*)?\()")
_sentence = re.compile(r"\\(?:text|mathrm|textrm|mbox|begin|end)\s*\{[^{}]*\}")
_called = re.compile(r"(?:\\operatorname\s*\{\s*([A-Za-z]{3,})\s*\}|(?<![\\A-Za-z])((?:\\(?:exp|lim|min|max|det|deg|arg|sin|cos|tan|ln|lg|log|inf|sup|int)(?![A-Za-z])\s*|[A-Za-z])+))(?=(?:\s|\\ )*(?:\\left)?\()")
SIMPLIFY = {"simplify", "simp", "trigsimp", "trigsimplify", "ratsimp"}  # what the calculator does anyway
DERIVE = {"derivative", "derive", "deriv", "differentiate"}
INTEGRATE = {"integrate", "integral"}
# they would be read as a product of their letters
OTHERS = set("sqr sgn sign sec csc cosec cas approx approximate eval evaluate nsolve csolve zeros czeros linsolve desolve dsolve nderiv nderivative nint texpand tcollect trigexpand trigcollect cfactor propfrac comdenom partfrac collect completesquare nfmin nfmax fmin fmax taylor product prod determinant inverse transpose norm root cuberoot cbrt nroot intersect tangentline arclen polyroots cpolyroots numerator denominator getnum getdenom left right rand randint var variance sum seq series when if".split())
KNOWN = {w.lower() for w in (*FUNCS, *COMMANDS, *PEAKS, *st.NAMES, "sqrt", "abs", "binom", "lim", "det", "rank", "trace", "rref", "eigVals", "eigVecs", "conj", "arg", "identity")}


def integral_of(tex, at):
    """(f, x) or (f, x, a, b), as other calculators write it: from the place behind its bracket -> (the integral, what follows),
    or None for anything else"""
    try:
        parts, rest = arguments(tex[at:].replace("{,}", ","), 0)
    except CalcError:
        return None
    rest = next(tex[j:] for j in range(at + 1, len(tex) + 1) if tex[j - 1] == ")" and tex[j:].replace("{,}", ",") == rest)
    own = tex[at:len(tex) - len(rest)]
    parts = [re.sub(r"^(?:\s|\\ )+|(?:\s|\\ )+$", "", p) for p in parts]
    if len(parts) < 2 or not all(parts) or not re.fullmatch(r"[A-Za-z]|\\[a-z]+", parts[1]):
        return None
    # which comma is a decimal one: none in (x², x, 0, 1) and (v, t, 0, 3 s), two in (x, x, 0,5, 1,5), and in (x, x, 0,5,1)
    # nobody knows (emptied says it), unless a unit ends the first number
    ends = parts[2:]
    if ends and all(re.fullmatch(r"-?\d+(?:[.,]\d+)*[^,(){}]*", p) for p in ends) and ";" not in own:
        each = ",".join(ends).split(",")
        plain = [bool(re.fullmatch(r"-?\d+", p)) for p in each]
        if len(each) == 3 and plain[0] and plain[1]:
            return None
        cut = 1 if len(each) == 2 or len(each) == 3 and not plain[0] else 2
        ends = ["{,}".join(each[:cut]), "{,}".join(each[cut:])]
    if len(ends) not in (0, 2):
        return None
    parts[2:] = ends
    ends = "_{%s}^{%s}" % (parts[2], parts[3]) if len(parts) == 4 else ""
    return r"\int%s \left(%s\right)d%s" % (ends, parts[0], parts[1]), rest


_under = re.compile(r"\\int\s*_\s*\{\s*\\left\(")


def other_words(tex, named=(), valued=()):
    """simplify(…), derivative(…, x) and int(…, x, 0, 1) as the calculator says them; a word it does not know is no product
    of its letters. named: the names with several letters that the lines set, valued: the letters with a value"""
    for m in reversed([*_under.finditer(tex)]):
        if not ((end := un.closing(tex, tex.index("{", m.start()))) and (top := re.match(r"\s*(?:\^\s*\{\s*\})?", tex[end + 1:])) and re.search(r"\\right\s*\)\s*$", tex[m.end():end])):
            continue
        whole = integral_of(tex[:end], m.end())
        tex = tex[:m.start()] + whole[0] + tex[end + 1 + top.end():] if whole else tex
    out, i = [], 0
    while m := _called.search(tex, i):
        word = re.sub(r"\\|\s", "", m.group(1) or m.group(2))
        low = word.lower()
        said = next((s for s in _sentence.finditer(tex) if s.start() <= m.start() < s.end()), None)
        if said:
            out.append(tex[i:said.end()])
            i = said.end()
            continue
        out.append(tex[i:m.start()])
        i = m.end()
        # GMmk(…) and 2abxy(…) are products
        long = not m.group(1) and "\\" not in m.group(2) and len(word) > 3 and word.islower() and not re.search(r"\d\s*$", tex[:m.start()]) and not set(word) & set(valued) and not any(w in low for w in KNOWN) and un.unit_at(word, 0)[0] != word
        if any(n in word for n in named) or len(word) < 3:
            out.append(m.group(0))
        elif low in SIMPLIFY:
            pass
        elif low in DERIVE:
            out.append(r"\operatorname{diff}")
        elif low in INTEGRATE:
            whole = integral_of(tex, tex.index("(", i) + 1)
            if whole:
                return "".join(out) + whole[0] + other_words(whole[1], named, valued)
            out.append(r"\operatorname{%s}" % word)
        elif low in OTHERS or long:
            out.append(r"\operatorname{%s}" % word)
        else:
            out.append(m.group(0))
    return "".join(out) + tex[i:]


_slope = re.compile(r"\\frac\s*\{\s*d\s*\}\s*(?=\{\s*d\s*([A-Za-z])\s*\\left\()")


def usual_words(tex, named=(), valued=()):
    """abs(x) is |x|, binom(n, k) is nCr(n, k)"""
    tex = _log_base.sub(r"\\log_{\1}", tex)
    tex = other_words(_binom.sub(r"\\operatorname{nCr}", _expand.sub("expand", tex)), named, valued)
    # d/dx(x³) with all of it under the line: what stands in the bracket is derived, never divided by
    while m := _slope.search(tex):
        end = un.closing(tex, m.end())
        if end is None or not re.search(r"\\right\s*\)\s*$", tex[m.end():end]):
            break
        at = tex.index(r"\left", m.end())
        tex = r"%s\frac{d}{d%s}%s%s" % (tex[:m.start()], m.group(1), tex[at:end], tex[end + 1:])
    for _ in range(20):
        m = _abs.search(tex)
        if not m:
            break
        depth = 1
        for k in range(m.end(), len(tex)):
            depth += (tex[k] == "(") - (tex[k] == ")")
            if not depth:
                break
        if depth:
            break
        tex = tex[:m.start()] + r"\left|" + re.sub(r"\\right\s*$", "", tex[m.end():k]) + r"\right|" + tex[k + 1:]
    return tex


_named_word = re.compile(r"\s*(?:\\(?:text|mathrm|operatorname)\s*\{\s*)?([A-Za-z]{2,})\b[^=]*:?=")
_letter_set = re.compile(r"\s*([A-Za-z])\s*(?::=|=)")


def in_usual_words(req):
    """the request with every line in the calculator's own words"""
    lines = [str(r.get("tex") or "") if isinstance(r, dict) else str(r) for k in ("before", "rows") if isinstance(req.get(k), list) for r in req[k]]
    named = {m.group(1) for t in lines if (m := _named_word.match(t))}
    valued = {m.group(1) for t in lines if (m := _letter_set.match(t))}
    words = lambda t: usual_words(t, named, valued)
    said = lambda r: words(r) if isinstance(r, str) else {**r, "tex": words(r["tex"])} if isinstance(r, dict) and isinstance(r.get("tex"), str) else r
    return {k: words(v) if k == "live" and isinstance(v, str) else [said(r) for r in v] if k in ("rows", "before") and isinstance(v, list) else v for k, v in req.items()}


def calculate(req):
    req = in_usual_words(req)
    un.forget()
    pieces.SAID.clear()
    if "live" in req:
        sc._start_timer(BRIEF if req.get("brief") is True else LIVE_TIMEOUT)
        try:
            return [live(req)]
        except CalcError as e:
            return [{"error": in_words(str(e))}]
        except (sc.Timeout, MemoryError, RecursionError):
            return [{"error": "This takes too long to work out."}]
        except Exception:
            return [{"error": "This could not be worked out."}]
        finally:
            sc._stop_timer()
    rows = [r if isinstance(r, dict) else {} for r in (req.get("rows") or [])[:MAX_ROWS]]
    start = max(0, int(req.get("from") or 0))
    lang = "fi" if req.get("lang") == "fi" else "en"
    env = Env()
    out = []
    physics, fold = req.get("units") is True, req.get("fold") is True
    env.vectors, env.equals = physics, req.get("equals") is True
    env.coming = {m.group(1) for r in [*(req.get("before") or [])[-LIVE_BEFORE:], *rows] if (m := re.match(r"\s*([A-Za-z])\s*(?::=|=|\\approx(?![a-z]))\s*[^\s=]", str(r.get("tex") or "") if isinstance(r, dict) else str(r)))}
    most, budget = (BRIEF, 2 * BRIEF) if req.get("brief") is True else (ROW_TIMEOUT, BUDGET)
    deadline = sc.time.monotonic() + budget
    written_ = " ".join(str(r.get("tex") or "")[:MAX_TEX] for r in rows)
    if not re.search(r"\d(?:\{,\}|[.,])\d", written_):  # the mark of the parts before, when this window has none
        written_ = " ".join(str(b.get("tex") or "") if isinstance(b, dict) else str(b) for b in (req.get("before") or [])[-LIVE_BEFORE:])
    written_ = grids.flat(written_)
    env.comma = st.decimal_comma(written_) and not re.search(r"\d\.\d", written_)
    way = (physics, fold, lang, env.comma, sorted(env.coming), env.equals)
    mark = marked("start", way)
    others = [str(b.get("tex") or "") if isinstance(b, dict) else str(b) for b in (req.get("before") or [])[-LIVE_BEFORE:]]
    above = lambda k: [str(r.get("tex") or "") for r in rows[:k]]
    late = False  # something before the lines was not read in time: the browser does not keep such an answer
    if req.get("before"):
        sc._start_timer(most)
        try:
            _, mark = after(req["before"][-LIVE_BEFORE:], env, way, lambda k, b, e, _: (earlier if physics else set_before)(b, e, lang, fold))
        except (sc.Timeout, MemoryError, RecursionError):
            late = True
        finally:
            sc._stop_timer()
    for k, r in enumerate(rows):
        tex, op = str(r.get("tex") or ""), str(r.get("op") or "")[:40]
        if not tex.strip():
            continue
        one_line = lambda tex, env, op=op: amounts(tex, op, env, lang, fold) if physics else row(tex, op, env, lang)
        mark = marked(mark, tex, physics or k < start)
        again = kept(marked(mark, op, k)) if k >= start else kept(mark)
        if again:
            env = again[0]
            if k >= start:
                out.append(json.loads(again[1]))
            continue
        left = deadline - sc.time.monotonic()
        if left < 0.5:
            late = True
            out.append({"i": k, "error": "This takes too long to work out."})
            continue
        sc._start_timer(min(most, left))
        now = env
        try:
            if len(tex) > MAX_TEX:
                raise CalcError("This line is too long.")
            if k >= start and waiting(tex):
                raise CalcError(waiting(tex))
            tex = lettered_line(tex, physics)
            if k < start:
                if ":=" in tex or env.equals:
                    assigned(tex, env, one_line)
                else:
                    only_writes(str(r["tex"]), env)
                continue
            env.seen = None
            own = env.bound() if physics and tex == str(r.get("tex")) else None  # what is set before this line
            if need := another_constant(tex, env, above(k), others, fold):
                raise Needed(need)
            now = env if ":=" in tex or env.equals else copied(env)  # m = 5 kg is worked out too, and then forgotten
            res = {"i": k, **assigned(tex, now, one_line)}
            if now is not env:
                only_writes(str(r.get("tex")), env)
            if res["kind"] != "definition" and (need := asked_for(tex, env, above(k), others, fold)):
                res["say"], res["fix"] = ONLY_WRITTEN % ", ".join(need["set"]), need
                if physics and now is not env and is_written(tex):  # F = ma
                    res.update(kind="definition", rhs="", ops=[], op="")
            if own and res.get("rhs") and usual(now, own.values) is False and (own := meant(tex, own, lang, fold, True)):
                said_ = res.get("say")
                res["say"] = (said_ + ". " if said_ else "") + "%s is a unit here. Your own letter is \\%s." % (own[0], own[0])
                res["fix"] = {"row": k, "was": tex, "tex": own[1], "own": own[0]}
            if own and "fix" not in res and env.written and usual(now, own.values) is False and (both := {n for *_, kind, n in scanned(tex, env, fold)[1] if kind == "both"}):
                # F/A after A = 3 cm²: N/A is nothing anybody measures
                need = unset([("let", as_window(n)) for n in both], env, above(k), others)
                if need:
                    res["say"], res["fix"] = ONLY_WRITTEN % ", ".join(need["set"]), need
            if res.get("rhs"):
                res["sym"] = in_letters(now, lang)
                if physics and (lang == "fi" or env.comma) and not re.search(r"\d\.\d", tex):
                    res["sym"] = re.sub(r"(?<=\d)\.(?=\d)", "{,}", res["sym"])
                res = {n: un.back(v) if n == "sym" else v for n, v in res.items() if n != "sym" or v}
            if un.WORD:
                res = {n: un.back(v) if isinstance(v, str) else [un.back(x) if isinstance(x, str) else x for x in v] if isinstance(v, list) else v for n, v in res.items()}
            res["lhs"] = pieces.back(res.get("lhs", ""))
            if res["kind"] == "definition" and tex != str(r.get("tex")) and "{pmatrix}" not in res["lhs"]:
                res["lhs"] = re.sub(r"(\s|\\ |\\,|=|,|;)+$", "", str(r["tex"]).strip())
            if len(res.get("rhs", "")) > 1200:
                raise CalcError("The result is too long to write out.")
            out.append(res)
        except Unfit as e:
            if ":=" in tex:
                spoil(tex, env)
            if k >= start:
                own = meant(tex, env, lang, fold) if tex == str(r["tex"]) else None
                if own:
                    out.append({"i": k, "error": "%s is a unit here. Your own letter is \\%s." % (own[0], own[0]), "fix": {"row": k, "was": tex, "tex": own[1], "own": own[0]}})
                    continue
                try:
                    found = missing(tex, env.bound(), lang, fold) if tex == str(r["tex"]) or not un.WORD else None
                    said_ = [str(b.get("tex") or "") if isinstance(b, dict) else str(b) for b in (req.get("before") or [])[-LIVE_BEFORE:]]
                    fix = found and offered(found, k, [str(x.get("tex") or "") for x in rows], said_)
                except CalcError:
                    fix = None
                out.append({"i": k, "error": "“%s” needs a unit." % (fix.get("name") or fix["number"].replace("{,}", ",")) if fix else amiss(now) or in_words(str(e)), **({"fix": fix} if fix else {})})
        except CalcError as e:
            need = None
            if k >= start:
                need = e.args[0] if isinstance(e, Needed) else (_lacks.match(in_words(str(e))) or str(e).startswith(("No exact", "No value yet")) or "could not be" in str(e)) and asked_for(tex, env, above(k), others, fold)
                if not need and physics and ":=" not in tex and "has no value yet" in str(e) and is_written(tex):
                    out.append({"i": k, "kind": "definition", "lhs": str(r["tex"]).strip(), "rhs": "", "ops": [], "op": ""})  # F = ma
                elif need:
                    out.append({"i": k, "error": ONLY_WRITTEN % ", ".join(need["set"]), "fix": need})
                else:
                    out.append({"i": k, "error": because(in_words(str(e)), env)})
            (spoil if ":=" in tex else only_writes)(tex if ":=" in tex else str(r.get("tex")), env)
        except (sc.Timeout, MemoryError, RecursionError):
            late = True
            if ":=" in tex:
                spoil(tex, env)
            if k >= start:
                need = asked_for(tex, env, above(k), others, fold)
                out.append({"i": k, "error": ONLY_WRITTEN % ", ".join(need["set"]), "fix": need} if need else {"i": k, "error": "This takes too long to work out."})
        except Exception:
            if ":=" in tex:
                spoil(tex, env)
            if k >= start:
                out.append({"i": k, "error": "This could not be worked out."})
        finally:
            sc._stop_timer()
            if not late:
                keep(mark, env)
                if k >= start and "fix" not in out[-1]:  # what is offered depends on the lines below too
                    keep(marked(mark, op, k), env, json.dumps(out[-1]))
    if late:
        out = [{**r, "late": True} for r in out]
    return out


import pieces  # noqa: E402 - and so is this
import grids  # noqa: E402 - its reader is made of the one above
