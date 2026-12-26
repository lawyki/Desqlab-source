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
import random
import re

import sympy as sp
from sympy import E, I, S, oo, pi
from sympy.printing.latex import LatexPrinter

import stepcheck as sc

ROW_TIMEOUT = 6
MAX_TEX = 600
MAX_ROWS = 30
MAX_BITS = 6000  # a power with more digits than fit on a page
BUDGET = 15  # seconds for a whole window (server/stepchecker.js ends the process a little later)


class CalcError(Exception):
    """What is wrong with a line, in words for the person who wrote it (Finnish in public/i18n-fi.js)."""


def bounded(e):
    """e, unless a number in it has grown far past what can be shown. Not only for the reader's sake: writing such a
    number out is one long step inside Python that no time limit can end, and everybody's calculator waits for it."""
    if any(max(int(n.p).bit_length(), int(n.q).bit_length()) > 4 * MAX_BITS for n in e.atoms(sp.Rational)):
        raise CalcError("This number is too long to write out.")
    return e


# ---------------------------------------------------------------- the LaTeX as tokens

GREEK = ("alpha beta gamma delta epsilon varepsilon zeta eta theta vartheta iota kappa lambda mu nu xi rho sigma tau upsilon "
         "phi varphi chi psi omega Gamma Delta Theta Lambda Xi Pi Sigma Phi Psi Omega").split()
FUNCS = {
    "sin": sp.sin, "cos": sp.cos, "tan": sp.tan, "cot": sp.cot, "arcsin": sp.asin, "arccos": sp.acos, "arctan": sp.atan,
    "sinh": sp.sinh, "cosh": sp.cosh, "tanh": sp.tanh, "exp": sp.exp, "ln": sp.log, "log": None, "lg": None,
}
INVERSE = {"sin": sp.asin, "cos": sp.acos, "tan": sp.atan}
WORDS = sorted([*FUNCS, "sqrt", "pi"], key=len, reverse=True)
SKIP = {"left", "right", "middle", "big", "Big", "bigg", "Bigg", "displaystyle", "limits", "nolimits", "quad", "qquad", ",", ";", ":", "!", " ", "mathstrut"}
SAME = {"dfrac": "frac", "tfrac": "frac", "leq": "le", "geq": "ge", "leqslant": "le", "geqslant": "ge", "neq": "ne", "times": "cdot", "ast": "cdot",
        "rightarrow": "to", "wedge": "land", "vee": "lor", "lvert": "|", "rvert": "|", "vert": "|", "mid": "|", "lbrace": "{", "rbrace": "}", "infin": "infty", "div": "/", "lparen": "(", "rparen": ")"}
CHARS = {"·": "cdot", "×": "cdot", "≤": "le", "≥": "ge", "≠": "ne", "∞": "infty", "π": "pi", "∧": "land", "∨": "lor", "→": "to", "÷": "/", "−": "-", "–": "-", "√": "sqrt"}
AND_WORDS = {"and", "ja", "och", "&"}


def tokens(tex):
    """[(kind, value)]: num (a Rational and whether it was a decimal), let, cmd, op, open, close"""
    out = []
    i = 0
    tex = sc.without_braces(tex.replace("\u00a0", " ").replace("\u200b", ""))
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
                raise CalcError("The line ends in the middle of a command.")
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
                elif word in FUNCS or word in ("pi", "sqrt"):
                    out.append(("cmd", word))
                elif word in ("d", "e", "i"):
                    out.append(("let", word))
                elif word:
                    raise CalcError("“%s” is not something to calculate with. Units and words stay outside for now." % word[:20])
                continue
            if name in ("begin", "end"):
                m = re.match(r"\s*\{([a-z]+)\*?\}(?:\{[a-z|]*\})?", tex[i:])
                if not m or m.group(1) not in ("cases", "aligned", "array"):
                    raise CalcError("Tables and matrices are not read yet.")
                i += m.end()
                continue
            if name in SKIP:
                if name in ("left", "right") and re.match(r"\s*\.", tex[i:]):
                    raise CalcError("A bracket is open on one side only.")
                continue
            name = SAME.get(name, name)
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
        elif ch.isalpha():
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
        else:
            raise CalcError("“%s” is not known here." % ch)
    return out


RELS = {("op", "="): "=", ("op", ":="): ":=", ("op", "<"): "<", ("op", ">"): ">", ("cmd", "le"): "<=", ("cmd", "ge"): ">=", ("cmd", "ne"): "!="}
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
        self.decimals = set()  # the names above that were given with decimals: what is worked out with them has decimals too

    def bound(self, *names):
        """the same without these letters: they are the variable of an integral, a limit or a sum"""
        env = Env()
        env.values = {k: v for k, v in self.values.items() if k not in names}
        env.funcs = self.funcs
        env.decimals = self.decimals
        env.taken = getattr(self, "taken", frozenset()) | set(names)
        return env

    taken = frozenset()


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
            raise CalcError("Something is missing after a command.")
        depth, start = 1, self.k
        while depth:
            t = self.take()
            if t[0] is None:
                raise CalcError("A bracket is not closed.")
            depth += (t[0] == "open") - (t[0] == "close")
        return self.t[start:self.k - 1]

    def inner(self, toks, env=None):
        if not toks:
            raise CalcError("There is an empty place in the formula.")
        r = Reader(toks, env or self.env, self.f)
        v = r.expr()
        r.end()
        return v

    def end(self):
        t = self.peek()
        if t[0] is not None:
            raise CalcError("A bracket does not match." if t in CLOSERS or t in OPENERS or t == ("op", "|") else "“%s” is in a place where it can’t be read." % shown(t))

    def upto(self, close):
        """the tokens up to the bracket that closes this one"""
        depth, start = 1, self.k
        opens = {")": "(", "]": "["}[close]
        while depth:
            t = self.take()
            if t[0] is None:
                raise CalcError("A bracket is not closed.")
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
                raise CalcError("Put brackets around everything that the d/dx, the limit or the sum is of.")
            self.did()
            total = total + sign * v
        if self.at("cmd", "pm") or self.at("cmd", "mp"):
            raise CalcError(PLUS_MINUS)
        return bounded(total)

    def starts(self):
        k, v = self.peek()
        if k in ("num", "let", "open"):
            return True
        if k == "op":
            return v in ("(", "[")
        return k == "cmd" and (v in FUNCS or v in GREEK or v in ("pi", "infty", "frac", "sqrt", "int", "lim", "sum", "prod", "binom"))

    def term(self):
        v = self.signed()
        while True:
            if self.eat("cmd", "cdot"):
                v = times(v, self.signed())
                self.did()
            elif self.eat("op", "/"):
                v = self.over(v, self.signed())
                self.did()
            elif self.starts():
                if self.at("num") and self.t[self.k - 1][0] == "num":
                    raise CalcError("Two numbers stand side by side: put a sign between them.")
                v = times(v, self.power())
                self.did()
            else:
                return v

    def signed(self):
        if self.eat("op", "-"):
            return -self.signed()
        if self.eat("op", "+"):
            return self.signed()
        return self.power()

    def over(self, a, b):
        if b == 0:
            raise CalcError("This divides by zero.")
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
                n = self.inner(g)
                if self.at("op", "^"):
                    raise CalcError("Put brackets around the power that is raised again.")
                v = self.raised(v, n)
                self.did()
            elif self.eat("op", "°"):
                v = v * pi / 180
            elif self.eat("op", "%"):
                v = v / 100
                self.did()
            elif self.eat("op", "!"):
                if v.is_number and not (v.is_integer and v >= 0):
                    raise CalcError("A factorial is of a whole number that is not negative.")
                if v.is_number and v > 400:
                    raise CalcError("This number is too long to write out.")
                v = sp.factorial(v)
                self.did()
            elif self.at("op", "_"):
                raise CalcError("A lower index belongs to a single letter.")
            else:
                return v

    def raised(self, a, n):
        if a.is_Rational and n.is_Rational and a not in (0, 1, -1):
            if abs(n) * max(int(a.p).bit_length(), int(a.q).bit_length()) > MAX_BITS:
                raise CalcError("This number is too long to write out.")
        if n.is_Integer and abs(n) > 400 and a.free_symbols:
            raise CalcError("This power is too large to work with.")
        if a.is_Integer and a > 1 and n.free_symbols:
            self.f.setdefault("bases", set()).add(a)
        if a == 0 and n.is_number and n.is_positive is not True:
            raise CalcError("This divides by zero." if n != 0 else "0 to the power 0 has no value.")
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
            return self.inner(self.upto(")" if v == "(" else "]"))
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
                    n = self.inner(self.upto("]"))
                    if not (n.is_Integer and n >= 2):
                        raise CalcError("The index of a root is a whole number, 2 or more.")
                x = self.inner(self.group() if self.at("open") or not self.at("op", "(") else (self.take(), self.upto(")"))[1])
                self.did()
                if n % 2 and x.is_number and x.is_negative:
                    return -((-x) ** sp.Rational(1, n))
                return x ** sp.Rational(1, n)
            if v == "binom":
                a, b = self.inner(self.group()), self.inner(self.group())
                self.did()
                if a.is_number and abs(a) > 2000:
                    raise CalcError("This number is too long to write out.")
                return sp.binomial(a, b)
            if v in FUNCS:
                return self.function(v)
            if v == "int":
                return self.integral()
            if v == "lim":
                return self.limit()
            if v in ("sum", "prod"):
                return self.series(v)
            if v == "circ":
                raise CalcError("Write degrees as a power: 30^\\circ.")
            if v in ("pm", "mp"):
                raise CalcError(PLUS_MINUS)
            if v == "lor":
                raise CalcError("Write one of them on a line of its own: “or” is not read yet.")
        if k is None:
            raise CalcError("The line is not finished.")
        raise CalcError("“%s” is in a place where it can’t be read." % shown((k, v)) if k != "cmd" or v in ("cdot", "to", "land", "le", "ge", "ne", "pm", "mp") else "The calculator does not know %s yet." % shown((k, v)))

    def bars(self):
        """|…|: the bar that closes is the next one that stands after a value"""
        depth, start = 0, self.k
        while self.k < len(self.t):
            t = self.take()
            depth += (t in OPENERS) - (t in CLOSERS)
            if depth == 0 and t == ("op", "|") and self.k - 1 > start and (self.t[self.k - 2][0] in ("num", "let", "close") or self.t[self.k - 2] in CLOSERS or self.t[self.k - 2] in (("op", "|"), ("cmd", "pi"), ("op", "!"))):
                self.did()
                return sp.Abs(self.inner(self.t[start:self.k - 1]))
        raise CalcError("A bar | is not closed.")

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
        if name in env.funcs and name not in env.taken:
            var, body = env.funcs[name]
            self.noted(name)
            if not call:
                raise CalcError("Write %s with its variable, as in %s(%s)." % (plain(name), plain(name), plain(var)))
            self.take()
            arg = self.inner(self.upto(")"))
            self.did(2)
            if primes:
                body = sp.diff(body, sym(var), primes)
            v = body.subs(sym(var), arg)
            if v.has(S.NaN, S.ComplexInfinity):
                raise CalcError("%s has no value there." % plain(name))
            return v
        if call and name == "D" and "D" not in env.values and not primes:
            self.take()
            toks = self.upto(")")
            x = self.inner(toks, env)
            left = by_choice({str(s) for s in x.free_symbols})
            if len(left) > 1 and left[0] != "x":
                raise CalcError("Write d/dx instead of D: there is more than one letter.")
            self.did(2)
            return sp.diff(x, sym(left[0])) if left else S.Zero
        if primes or (call and name in ("f", "g", "h", "F", "G", "H") and name not in env.values and name not in env.taken):
            raise CalcError("%s is not known yet. Write it on a line above: %s(x) = …" % (plain(name), plain(name)))
        if name in env.values:
            self.f["worked"] = True
            self.noted(name)
            return env.values[name]
        if name not in env.taken:
            if name == "e":
                return E
            if name == "i":
                return I
        return sym(name)

    def function(self, name):
        n = None
        base = None
        if self.eat("op", "_"):
            if name != "log":
                raise CalcError("Only log has a base.")
            base = self.inner(self.group())
        if self.eat("op", "^"):
            n = self.inner(self.group())
        if self.at("op", "("):
            self.take()
            x = self.inner(self.upto(")"))
        elif self.at("op", "|"):
            self.take()
            x = self.bars()
        else:
            # sin 2x, ln x: letters and numbers side by side, up to a sign, a bracket or another function
            if not self.starts():
                raise CalcError("Something is missing after %s." % name)
            x = self.power()
            while self.starts() and not self.at("op") and not (self.at("cmd") and (self.peek()[1] in FUNCS or self.peek()[1] in ("int", "lim", "sum", "prod"))):
                x = times(x, self.power())
                self.did()
        self.did()
        if name in ("log", "lg", "ln"):
            b = base if base is not None else (sp.Integer(10) if name != "ln" else E)
            if x.is_number and x.is_real and not x.is_positive:
                raise CalcError("A logarithm is of a positive number.")
            if b.is_number and (not b.is_real or not b.is_positive or b == 1):
                raise CalcError("The base of a logarithm is positive and not 1.")
            if b != E:
                self.f.setdefault("bases", set()).add(b)
            v = sp.log(x, b) if b != E else sp.log(x)
        elif n == -1:
            if name not in INVERSE:
                raise CalcError("Write this inverse with its own name.")
            return self.real(INVERSE[name](x), x)
        else:
            v = self.real(FUNCS[name](x), x)
        if v.has(S.ComplexInfinity, S.NaN):
            raise CalcError("%s has no value there." % name)
        return self.raised(v, n) if n is not None else v

    def real(self, v, x):
        if x.is_number and x.is_real and isinstance(v, (sp.asin, sp.acos)) and v.is_real is False:
            raise CalcError("arcsin and arccos are of numbers from −1 to 1.")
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
                    raise CalcError("The two orders of the derivative are not the same.")
                top = r.t[r.k:]
            if not rest and order:
                env = self.env.bound(var)
                if top:
                    x = self.inner(top, env)
                else:
                    r = Reader(self.t[self.k:], env, self.f)
                    if not (r.starts() or r.at("op", "|")):
                        raise CalcError("Write what d/d%s is of." % plain(var))
                    x = r.term()
                    self.k += r.k
                    self.loose = var
                self.did(2)
                return sp.diff(x, sym(var), order)
        self.did()
        return self.over(self.inner(a), self.inner(b))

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
            raise CalcError("The integral has no dx at its end.")
        body = self.t[self.k:k]
        var, rest = letter_of(self.t[k + 1:])
        self.k = len(self.t) - len(rest)
        x = sym(var)
        fx = self.inner(body, self.env.bound(var)) if body else S.One
        self.did(2)
        if (lo is None) != (hi is None):
            raise CalcError("One end of the integral is missing.")
        if lo is None:
            out = sp.integrate(fx, x)
            if out.has(sp.Integral):
                raise CalcError("No exact integral was found for this.")
            out = absolute_logs(out, fx, x)
            if not same_value(sp.diff(out, x), fx):
                raise CalcError("No exact integral was found for this.")
            self.f["plus_c"] = True
            return out
        a, b = self.inner(lo), self.inner(hi)
        numbers = a.is_number and b.is_number and fx.free_symbols <= {x}
        near = quad(fx, x, a, b) if numbers else None
        if near is None and numbers and a.is_finite and b.is_finite and breaks(fx, x, a, b):
            raise CalcError("The function has no value somewhere between the ends of the integral.")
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
            raise CalcError("The value depends on the letters in more than one way.")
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
        r = Reader(self.t[self.k:], self.env.bound(var), self.f)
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
        r = Reader(self.t[self.k:], self.env.bound(var), self.f)
        fx = r.term()
        self.k += r.k
        self.loose = var
        self.did(2)
        for end in (a, b):
            if end.is_number and end.is_finite and not end.is_integer:
                raise CalcError("A sum goes from a whole number to a whole number.")
        if a.is_number and b.is_number and b.is_finite and b - a > 5000:
            raise CalcError("This sum has too many terms.")
        k = sp.Symbol(var, integer=True)
        out = (sp.Sum if name == "sum" else sp.Product)(fx.subs(sym(var), k), (k, a, b)).doit()
        if out.has(sp.Sum, sp.Product, sp.Piecewise, S.NaN):
            raise CalcError("No exact value was found for this sum.")
        return out


def times(a, b):
    if a in (oo, -oo, sp.zoo) and b == 0 or b in (oo, -oo, sp.zoo) and a == 0:
        raise CalcError("0 · ∞ has no value.")
    return a * b


def index_text(toks):
    if not all(t[0] in ("num", "let") or t[1] in GREEK for t in toks):
        raise CalcError("A lower index is made of letters and numbers.")
    return "_{%s}" % "".join("\\" + t[1] + " " if t[0] == "cmd" else t[1] for t in toks)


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


def whole(toks):
    toks = [t for t in toks if t[0] not in ("open", "close")]
    if len(toks) != 1 or toks[0][0] != "num" or not re.fullmatch(r"[1-9]", toks[0][1]):
        raise CalcError("The order of a derivative is a whole number.")
    return int(toks[0][1])


plain = lambda name: re.sub(r"_\{(.*)\}", r"_\1", name).replace("\\", "")
shown = lambda t: ("\\" + t[1]) if t[0] == "cmd" else t[1]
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


def same_value(a, b, positive=False):
    """False when some numbers put in place of the letters give different values: True needs a few that agree."""
    letters = sorted((a - b).free_symbols | a.free_symbols | b.free_symbols, key=str)
    if not letters:
        return close(value(a), value(b))
    rnd = random.Random(5)
    agree = 0
    for k in range(14):
        at = {s: sp.Rational(rnd.randint(3, 60) * (1 if positive or k % 3 else -1), 17) for s in letters}
        va, vb = value(a.subs(at)), value(b.subs(at))
        if va is None or vb is None or va != va or vb != vb or abs(va) > 1e12:
            continue
        if not close(va, vb):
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
        s = re.sub(r"\{\\left\((.*?) \\right\)\}", r"\\left(\1\\right)", s)
        return s.replace(" \\right", "\\right")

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


def neat_number(e):
    best = e
    for way in (sp.expand, sp.simplify, lambda x: sp.radsimp(sp.expand(x)), sp.sqrtdenest, lambda x: sp.together(sp.expand(x))):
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
    s = sp.simplify(e)
    if s.has(sp.Piecewise) and not e.has(sp.Piecewise):
        return e
    return s if ops_of(s) <= ops_of(e) and same_value(s, e) else e


def expression(tex, toks, op, env, w_lang):
    facts = {}
    r = Reader(toks, env, facts)
    e = r.expr()
    r.end()
    if e.has(S.NaN, sp.zoo):
        raise CalcError("This has no value.")
    w = Writer(facts, w_lang)
    letters = by_choice({str(s) for s in e.free_symbols})
    c = " + C" if facts.get("plus_c") else ""
    if not letters:
        out = {"kind": "number", "lhs": tex, "ops": ["exact", "decimal"], "op": op if op in ("exact", "decimal") else ""}
        if e in (oo, -oo):
            return {**out, "rhs": "= " + w(e) + c, "ops": []}
        near = w.near(e)
        if facts.get("numeric"):
            return {**out, "rhs": r"\approx " + near, "ops": [], "say": "Worked out with numbers: no exact value was found."}
        e = neat_number(e)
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
    ways = {"simplify": neat, "expand": lambda v: sp.expand(v), "factor": lambda v: sp.factor(v)}
    note = None
    if op in ways:
        v = ways[op](e)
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
        raise CalcError("The value depends on the letters in more than one way.")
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
    """zeros of e between lo and hi, found with numbers: where the sign changes"""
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
    step = (hi - lo) / n
    px, py = None, None
    for k in range(n + 1):
        v = lo + k * step + 0.0007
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
                out.append(m)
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


def write_set(sset, s, w):
    """x = 2 ∨ x = 3, 1 < x ≤ 2, x = π/6 + n·2π ... None when the set is of another kind"""
    name = sp.latex(s)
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


def solve_one(rel, name, w, facts):
    """one equation or inequality for one letter -> { rhs, say }"""
    s = sym(name)
    e = rel.lhs - rel.rhs
    others = e.free_symbols - {s}
    if s not in e.free_symbols:
        yes = truth(rel.func(e, S.Zero, evaluate=False))
        return {"rhs": r"\Leftrightarrow\ " + (r"%s \in \mathbb{R}" % name if yes else nothing(s, w))}
    if others:
        return solve_for(e, s, w)
    if isinstance(rel, sp.Eq):
        roots = [near_whole(v, rel, s, facts) for v in scan(e, s)]
        roots = [v for v in roots if not any(close(value(d.subs(s, v)), 0, 1e-9) for d in facts.get("under", []))]
        try:
            sset = polynomial_roots(e, s) or sp.solveset(e, s, S.Reals)
            if sset.has(sp.ConditionSet) or isinstance(sset, (sp.Intersection, sp.Complement)):
                sset = by_solve(e, s, rel, facts)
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
        raise CalcError("No solution was found. That does not mean that there is none.")
    # an inequality
    try:
        sset = sp.solveset(rel, s, S.Reals)
    except (sc.Timeout, MemoryError):
        raise
    except Exception:
        sset = None
    if isinstance(sset, (sp.ConditionSet, sp.Complement, sp.Intersection)):
        sset = None
    return {"rhs": r"\Leftrightarrow\ " + inequality_text(sset, [rel], s, w)}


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


def inequality_text(sset, rels, s, w):
    # the answer is tried with numbers, on both sides of every end
    if sset is not None:
        rnd = random.Random(3)
        for v in [k / 2 + 0.013 for k in range(-40, 41)] + [rnd.uniform(-3, 3) for _ in range(40)]:
            want = [truth(r.func(r.lhs.subs(s, sp.Float(v)), r.rhs.subs(s, sp.Float(v)), evaluate=False)) for r in rels]
            has = in_set(sset, v)
            if has is None or has != all(x is True for x in want):
                sset = None
                break
    if sset is None:
        raise CalcError("This inequality could not be solved.")
    if sset is S.EmptySet:
        return nothing(s, w)
    lines = write_set(sset, s, w)
    if lines is None:
        raise CalcError("This inequality could not be solved.")
    return join(lines)


def fits(rel, s, r, facts):
    for d in facts.get("under", []):
        if s in d.free_symbols and close(value(d.subs(s, r)), 0, 1e-12):
            return False
    a, b = value(rel.lhs.subs(s, r)), value(rel.rhs.subs(s, r))
    return close(a, b, 1e-9)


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


def system(rels, w, facts):
    letters = by_choice({str(x) for r in rels for x in r.free_symbols})
    if len(letters) == 1:
        s = sym(letters[0])
        if all(isinstance(r, sp.Eq) for r in rels):
            sset = S.Reals
            for r in rels:
                sset = sp.Intersection(sset, sp.solveset(r.lhs - r.rhs, s, S.Reals))
            if not isinstance(sset, (sp.FiniteSet, type(S.EmptySet))):
                raise CalcError("These could not be solved together.")
            good = [r for r in sset if all(fits(q, s, r, facts) for q in rels)]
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
        return {"rhs": r"\Leftrightarrow\ " + inequality_text(sset, rels, s, w)}
    if not all(isinstance(r, sp.Eq) for r in rels):
        raise CalcError("Inequalities with more than one letter are not solved yet.")
    want = [sym(n) for n in letters[:len(rels)]]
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
           not any(close(value(d.subs(f)), 0, 1e-12) for d in facts.get("under", [])):
            real.append(f)
    if not real:
        if found:
            return {"rhs": r"\Leftrightarrow\ " + nothing(None, w)}
        if all((r.lhs - r.rhs).is_polynomial(*want) for r in rels) and sp.groebner([r.lhs - r.rhs for r in rels], *want).exprs == [1]:
            return {"rhs": r"\Leftrightarrow\ " + w.words("no solutions", "ei ratkaisuja")}
        raise CalcError("These could not be solved together.")
    if len(real) > 6:
        raise CalcError("The solutions are too long to write out.")
    one = lambda f: r" \ \land\ ".join("%s = %s%s" % (sp.latex(k), w(f[k]), r" \approx " + w.near(f[k]) if f[k].is_number and not f[k].is_Rational else "") for k in want if k in f)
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


def definition(toks, env):
    """a = 3 or f(x) = …: (name, var or None, the tokens of its value), or None"""
    parts, rels = cut(toks, lambda t: t in RELS)
    if len(parts) != 2 or RELS[rels[0]] not in ("=", ":="):
        return None
    sure = RELS[rels[0]] == ":="
    left, right = parts
    if not left or not right or not (left[0][0] == "let" or left[0][1] in GREEK):
        return None
    name, rest = letter_of(left)
    if name in ("e", "i") and not sure:
        return None
    if not rest:
        if name in env.values and not sure:
            return None
        return name, None, right
    if rest[0] == ("op", "(") and rest[-1] == ("op", ")") and (sure or name not in env.funcs):
        if name in env.values or (name == "D" and not sure):
            return None
        try:
            var, more = letter_of(rest[1:-1])
        except CalcError:
            return None
        # x(y) = … is a product, f(x) = … is a function: a capital or one of the letters that name functions, and
        # y(x) and a place as time goes on, x(t)
        place = name in ("x", "y", "z")
        if not more and (sure or re.match(r"[f-hF-HP-WA-CKLMNs-vpqr]", name) or place) and not (place and var != "t" and name + var != "yx"):
            return name, var, right
    return None


def define(toks, env):
    """-> True when the row says what a letter or a function is from here on"""
    d = definition(toks, env)
    if not d:
        return None
    name, var, right = d
    facts = {}
    if var is None:
        r = Reader(right, env, facts)
        v = r.expr()
        r.end()
        if {str(x) for x in v.free_symbols} - UNIT_LETTERS or v.is_finite is False or (v.is_number and not v.is_finite):
            return None  # y = 2x + 1 is an equation
        env.values = {**env.values, name: v}
        env.decimals = env.decimals - {name}
    else:
        r = Reader(right, env.bound(var), facts)
        v = r.expr()
        r.end()
        env.funcs = {**env.funcs, name: (var, v)}
        env.decimals = env.decimals - {name}
    if facts.get("decimal"):
        env.decimals = env.decimals | {name}
    return name, var, v, facts


def row(tex, op, env, lang):
    toks = tokens(tex)
    while toks and toks[-1] in (("op", "="), ("op", ","), ("op", ";")):  # "2 + 3 =" asks for the value
        toks.pop()
    tex = re.sub(r"(\s|\\ |\\,|=|,|;)+$", "", tex.strip())
    if not toks:
        raise CalcError("The line is empty.")
    lines = statements(toks)
    if len(lines) == 1:
        d = define(lines[0], env)
        if d:
            name, var, v, facts = d
            out = {"kind": "definition", "lhs": tex.replace(":=", "="), "rhs": "", "ops": [], "op": "", "name": plain(name) + ("(%s)" % plain(var) if var else "")}
            if var is None and not v.is_Rational:
                w = Writer(facts, lang)
                n = neat_number(v)
                out["rhs"] = ("= " + w(n) + " " if ops_of(n) < facts.get("steps", 0) else "") + (r"\approx " + w.near(v) if w.near(v) else "")
            elif var is None and facts.get("steps") and not (v.q == 1 and facts["steps"] < 1):
                out["rhs"] = "= " + Writer(facts, lang)(v)
            return out
    facts = {}
    rels = []
    for toks in lines:
        parts, found = cut(toks, lambda t: t in RELS)
        if not found:
            if len(lines) > 1:
                raise CalcError("One of the statements is not an equation.")
            return expression(tex, toks, op, env, lang)
        if len(parts) > 2 and any(RELS[f] in ("=", "!=") for f in found):
            raise CalcError("Write one equation on each line.")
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
            raise CalcError("It can’t be told whether this is true.")
        return {**out, "kind": "truth", "rhs": r"\quad " + (w.words("(true)", "(tosi)") if all(t) else w.words("(false)", "(epätosi)")), "true": all(t)}
    if len(rels) > 1:
        return {**out, **drop_none(system(rels, w, facts))}
    rel = rels[0]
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

LIVE_BEFORE = 60  # formulas in front of it
LIVE_TIMEOUT = 3
UNKNOWNS = {"x", "y", "z"}  # x = 2 in an answer is a solution or a case, not what x is from here on


# Units, in physics only: 5,0\ \text{m/s}, or typed without \text behind a number, 9,81 m/s^2. Each base unit is a letter
# that nobody types, so what is worked out with them is worked out by SymPy like everything else.
BASE = {"kg": "\u13a0", "m": "\u13a1", "s": "\u13a2", "A": "\u13a3", "K": "\u13a4", "mol": "\u13a5"}
UNIT_LETTERS = set(BASE.values())
PURE = "\u13a6"  # stands for the number in front of a unit
_named = {  # name: (how many, kg, m, s, A, K, mol)
    "g": ("1/1000", 1), "t": ("1000", 1), "m": ("1", 0, 1), "s": ("1", 0, 0, 1), "min": ("60", 0, 0, 1), "h": ("3600", 0, 0, 1), "A": ("1", 0, 0, 0, 1),
    "K": ("1", 0, 0, 0, 0, 1), "mol": ("1", 0, 0, 0, 0, 0, 1), "Hz": ("1", 0, 0, -1), "N": ("1", 1, 1, -2), "J": ("1", 1, 2, -2), "W": ("1", 1, 2, -3), "Pa": ("1", 1, -1, -2),
    "Wh": ("3600", 1, 2, -2), "eV": ("1.602176634e-19", 1, 2, -2), "bar": ("100000", 1, -1, -2), "C": ("1", 0, 0, 1, 1), "V": ("1", 1, 2, -3, -1), "Ω": ("1", 1, 2, -3, -2),
    "F": ("1", -1, -2, 4, 2), "T": ("1", 1, 0, -2, -1), "Wb": ("1", 1, 2, -2, -1), "H": ("1", 1, 2, -2, -2), "l": ("1/1000", 0, 3), "L": ("1/1000", 0, 3),
}
_prefixed = {"g": "mkµ", "m": "nµmcdk", "s": "nµm", "A": "nµmk", "mol": "mk", "Hz": "kMG", "N": "mkM", "J": "mkMG", "W": "mkMG", "Pa": "hkM", "Wh": "kMG", "eV": "kMG", "bar": "m",
             "C": "nµm", "V": "mk", "Ω": "mkM", "F": "pnµm", "T": "µm", "H": "µm", "l": "mcd", "L": "mcd"}
_times = {"p": -12, "n": -9, "µ": -6, "m": -3, "c": -2, "d": -1, "h": 2, "k": 3, "M": 6, "G": 9}
UNITS = {}
for _n, (_f, *_d) in _named.items():
    for _p in ["", *_prefixed.get(_n, "")]:
        UNITS[_p + _n] = (sp.Rational(_f) * sp.Integer(10) ** _times.get(_p, 0), tuple(_d) + (0,) * (6 - len(_d)))
# how a result is written: the first that fits
SHOWN = [(n, UNITS[n][1]) for n in ("N", "J", "W", "Pa", "V", "Ω", "F", "T", "Wb", "H", "C")]
_atom = "(?:%s)" % "|".join(sorted(map(re.escape, UNITS), key=len, reverse=True))
_power = r"(?:\^(?:\{\s*-?\d\s*\}|\d)|[²³])?"
_gap = r"(?:\\[ ,;:!]|\s|~)*"
_flat = r"%s%s(?:%s(?:/|\\cdot|·|\*)%s\(?%s%s\)?)*" % (_atom, _power, _gap, _gap, _atom, _power)
_word = r"\\(?:text|mathrm|textrm|operatorname)\s*\{[^{}]*\}" + _power
_words = r"%s(?:%s(?:/|\\cdot|·|\*)?%s%s)*" % (_word, _gap, _gap, _word)
_over = r"\\frac\s*\{\s*(?:%s|%s)\s*\}\s*\{\s*(?:%s|%s)\s*\}" % (_words, _flat, _words, _flat)
NUM = r"\d+(?:(?:\{,\}|[.,])\d+)?(?:\s*\\cdot\s*10\s*\^\s*(?:\{\s*-?\d+\s*\}|\d))?"
WITH_UNIT = re.compile(r"(?P<n>%s)?(?P<gap>%s)(?P<u>%s|%s|%s(?![A-Za-z_({\\^²³]))" % (NUM, _gap, _over, _words, _flat))


def unit_of(text):
    """"m/s^2" -> (how many base units, their powers), or None when it is not a unit"""
    m = re.fullmatch(r"\\frac\s*\{(.*)\}\s*\{(.*)\}", text, re.S)
    if m:
        a, b = unit_of(m.group(1)), unit_of(m.group(2))
        return a and b and (a[0] / b[0], tuple(x - y for x, y in zip(a[1], b[1])))
    text = re.sub(r"\\(?:text|mathrm|textrm|operatorname)\s*\{([^{}]*)\}", r"\1", text)
    text = re.sub(r"\\cdot|\*|\\[ ,;:!]|~", "·", text).replace("μ", "µ").replace("²", "^2").replace("³", "^3").replace("Ω", "Ω")
    text = re.sub(r"[\s·]+", "·", text.strip()).strip("·").replace("·/", "/").replace("/·", "/")
    factor, powers = S.One, [0] * 6
    below = group = False
    at = 0
    for m in re.finditer(r"([·/]?)(\(?)(%s|1(?=/))(?:\^\{?\s*(-?\d)\s*\}?)?(\)?)" % _atom, text):
        if m.start() != at or (m.group(1) == "" and at):
            return None
        at = m.end()
        below = (m.group(1) == "/") or (group and below)
        group = group or bool(m.group(2))
        if m.group(3) != "1":
            f, d = UNITS[m.group(3)]
            k = int(m.group(4) or 1) * (-1 if below else 1)
            factor *= f ** k
            powers = [p + k * q for p, q in zip(powers, d)]
        if m.group(5):
            group = False
    return (factor, tuple(powers)) if at == len(text) and at else None


def with_units(tex, known=()):
    """the LaTeX with its units as numbers and base units. known: letters that have a value: 5m^2 is then 5 times m^2"""
    tex = re.sub(r"\\text\s*\{([kM]?)\}\s*\\Omega(?![A-Za-z])", r"\\text{\1Ω}", tex)
    tex = re.sub(r"(\d%s)([kM]?)\\Omega(?![A-Za-z])" % _gap, r"\1\\text{\2Ω}", tex)
    # 5,0m/s without a space: the formula box puts the number into the fraction
    tex = re.sub(r"\\frac\{(%s)%s((?:m|km|kg|g)(?:\^\{?\d\}?)?)\}\{((?:s|h|m|cm|dm|l)(?:\^\{?\d\}?)?)\}" % (NUM, _gap),
                 lambda m: m.group(0) if set(re.sub("[^A-Za-z]", "", m.group(2) + m.group(3))) & set(known) else r"%s\ \frac{%s}{%s}" % m.groups(), tex)

    def put(m):
        raw, n = m.group("u"), m.group("n")
        typed = not raw.startswith("\\")
        if typed or (raw.startswith("\\frac") and not re.search(r"\\(?:text|mathrm)", raw)):
            # letters in italics are a unit only behind a number and a space (12\ s), or as m/s when they are no quantities
            if raw == "t" or n is None or not (m.group("gap") or (re.search(r"[/^]|frac", raw) and not any(c in known for c in re.sub(r"\\[a-z]+", "", raw) if c.isalpha()))):
                return m.group(0)
        u = unit_of(raw)
        if not u:
            return m.group(0)
        f, powers = u
        base = r"\frac{%d}{%d}" % (f.p, f.q) if f != 1 else "1"
        for letter, k in zip(BASE.values(), powers):
            if k:
                base += r"\cdot %s^{%d}" % (letter, k)
        if n is not None:
            return r"\left(%s\cdot %s\right)" % (n, base)
        before = tex[:m.start()].rstrip()
        return (r"\cdot " if re.search(r"[\w)}|]$", before) and not re.search(r"\\(?:cdot|times|left|approx|frac)$", before) else "") + r"\left(%s\right)" % base

    return WITH_UNIT.sub(put, tex)


def unit_text(powers):
    for name, p in SHOWN:
        if p == powers:
            return r"\text{%s}" % name
    up = [(n, k) for n, k in zip(BASE, powers) if k > 0]
    down = [(n, -k) for n, k in zip(BASE, powers) if k < 0]
    one = lambda n, k: r"\text{%s}" % n + ("^{%d}" % k if k != 1 else "")
    if len(down) == 1 and down[0][1] < 4:
        return (r"\cdot ".join(one(*x) for x in up) or r"\text{1}") + "/" + one(*down[0])
    return r"\cdot ".join([one(*x) for x in up] + [r"\text{%s}^{%d}" % (n, -k) for n, k in down])


def measured(e):
    """a value with units -> (its number, the powers of the base units)"""
    e = e.subs({sym(c): sp.Symbol(c, positive=True) for c in UNIT_LETTERS})
    marks = [sp.Symbol(c, positive=True) for c in BASE.values()]
    e = sp.powdenest(sp.expand(e))
    if isinstance(e, sp.Add):
        e = sp.factor_terms(sp.simplify(e))
    number, rest = e.as_independent(*marks, as_Add=False)
    powers = rest.as_powers_dict()
    if any(b not in marks and b != 1 for b in powers) or any(not k.is_Integer for b, k in powers.items() if b != 1) or number.has(*marks):
        raise CalcError("The units do not fit together.")
    return number, tuple(int(powers.get(m, 0)) for m in marks)


def told(tex, env):
    """What a formula of the answer says about a letter or a function: v = s/t = 12 is told by the first side that has a
    value. The latest one holds. -> its name, or None"""
    lines = statements(tokens(tex))
    found = None
    for toks in lines:
        parts, rels = cut(toks, lambda t: t in RELS or t == ("cmd", "approx"))
        parts = [p for p, r in zip(parts, [None, *rels]) if r is None or RELS.get(r) in ("=", ":=")] if len(parts) > 1 else []
        if len(parts) < 2 or any(RELS.get(r) not in ("=", ":=", None) for r in rels):
            continue
        for side in parts[1:]:
            fresh = Env()
            fresh.values, fresh.funcs, fresh.decimals = env.values, env.funcs, env.decimals
            d = definition([*parts[0], ("op", ":="), *side], fresh)
            if not d or d[0] in ("e", "i") or (d[1] is None and d[0] in UNKNOWNS):
                break
            if d[1] is None:
                fresh.values = {k: v for k, v in env.values.items() if k != d[0]}
            if (found := define([*parts[0], ("op", ":="), *side], fresh)):
                env.values, env.funcs, env.decimals = fresh.values, fresh.funcs, fresh.decimals
                found = found[0]
                break
    return found


def live(req):
    lang = "fi" if req.get("lang") == "fi" else "en"
    tex, ask = str(req.get("live") or ""), str(req.get("ask") or "=")
    env = Env()
    said = {}
    units = req.get("units") is True
    if len(tex) > MAX_TEX:
        raise CalcError("This line is too long.")
    for k, b in enumerate((req.get("before") or [])[-LIVE_BEFORE:]):
        if not isinstance(b, str) or len(b) > MAX_TEX or "=" not in b:
            continue
        try:
            name = told(with_units(b, env.values) if units else b, env)
            if name:
                said[name] = k
        except (sc.Timeout, MemoryError):
            raise
        except Exception:
            continue  # most formulas say nothing about a letter
    plain_tex = tex
    if units:
        tex = with_units(tex, env.values)
    toks = tokens(tex)
    names = {letter_of(toks[k:])[0] for k, t in enumerate(toks) if t[0] == "let" or (t[0] == "cmd" and t[1] in GREEK)}
    out = {"uses": sorted({said[n] for n in names if n in said})}
    ways = []
    # decimals as in the formulas it comes from
    source = " ".join([plain_tex, *(str(b) for b in (req.get("before") or [])[-LIVE_BEFORE:] if isinstance(b, str))] if out["uses"] else [plain_tex])
    comma = re.search(r"\d(?:\{,\}|,)\d", source) or (lang == "fi" and not re.search(r"\d\.\d", source))

    # x + 2 for 2 + x is no news
    same = lambda t: letters_in(t) if re.search("[A-Za-z]", re.sub(r"\\[A-Za-z]+", "", t)) else plainly(t)

    def way(rel, body, op=""):
        if comma:
            body = re.sub(r"(?<=\d)\.(?=\d)", "{,}", body)
        body = re.sub(r"^\\ |\s+$", "", body).strip()
        if body and not any(same(body) == same(t) for t in (tex, plain_tex)) and all(plainly(body) != plainly(w["tex"]) for w in ways) and len(body) <= 400:
            ways.append({"rel": rel, "tex": body, "op": op})

    unit = ""
    if units and any(rel in RELS for rel in toks) is False:
        facts = {}
        r = Reader(toks, env, facts)
        e = r.expr()
        r.end()
        left = {str(x) for x in e.free_symbols}
        if left & UNIT_LETTERS or (facts.get("worked") and UNIT_LETTERS & set(tex)):
            if left - UNIT_LETTERS:
                return {**out, "ways": []}
            number, powers = measured(e)
            unit = r"\ " + unit_text(powers) if any(powers) else ""
            env = Env()
            env.values = {PURE: number}
            env.decimals = {PURE} if facts.get("decimal") else set()
            tex = PURE
    if ask == ">":
        if units and any(str(x) in UNIT_LETTERS for n in names if n in env.values for x in env.values[n].free_symbols):
            return {**out, "ways": []}
        r = row(tex, "", env, lang)
        rhs = r.get("rhs") or ""
        if r["kind"] != "equation" or not rhs.startswith("\\"):
            return {**out, "ways": []}
        body = re.sub(r"^\\(Leftrightarrow|Rightarrow)\\ ", "", rhs)
        near = re.compile(r" \\approx -?[\d.{},]+(?:\s*\\cdot\s*10\^\{-?\d+\})?")
        way(">", near.sub("", body), "exact")
        way(">", body, "decimal")
        return {**out, "ways": ways}
    r = row(tex, "decimal" if ask == "~" else "", env, lang)
    if r["kind"] not in ("number", "expression"):
        return {**out, "ways": []}

    def sides(r, op):
        for part in re.split(r"(?=(?:= |\\approx ))", r.get("rhs") or ""):
            if part.startswith("= ") and not (unit and re.search(r"\\(?:frac|sqrt|pi)", part)):
                way("=", part[2:].strip() + unit, op or r.get("op") or "")
            elif part.startswith("\\approx "):
                way("~", part[8:].strip() + unit, "decimal")

    sides(r, "")
    if ask == "~":
        ways.sort(key=lambda w: w["rel"] != "~")
        return {**out, "ways": ways[:1]}
    if r["kind"] == "expression" and not r.get("say", "").startswith("Worked"):
        for op in ("factor", "expand"):
            if op in r["ops"] and r.get("op") != op:
                other = row(tex, op, env, lang)
                # a fraction taken apart is seldom what is wanted
                if op == "factor" or r"\frac" not in other["rhs"]:
                    sides(other, op)
    return {**out, "ways": ways[:4]}


def calculate(req):
    if "live" in req:
        sc._start_timer(LIVE_TIMEOUT)
        try:
            return [live(req)]
        except CalcError as e:
            return [{"error": str(e)}]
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
    deadline = sc.time.monotonic() + BUDGET
    for k, r in enumerate(rows):
        tex, op = str(r.get("tex") or ""), str(r.get("op") or "")[:40]
        if not tex.strip():
            continue
        left = deadline - sc.time.monotonic()
        if left < 0.5:
            out.append({"i": k, "error": "This takes too long to work out."})
            continue
        sc._start_timer(min(ROW_TIMEOUT, left))
        try:
            if len(tex) > MAX_TEX:
                raise CalcError("This line is too long.")
            if k < start:
                lines = statements(tokens(tex))
                if len(lines) == 1:
                    define(lines[0], env)
                continue
            res = {"i": k, **row(tex, op, env, lang)}
            if len(res.get("rhs", "")) > 1200:
                raise CalcError("The result is too long to write out.")
            out.append(res)
        except CalcError as e:
            if k >= start:
                out.append({"i": k, "error": str(e)})
        except (sc.Timeout, MemoryError, RecursionError):
            if k >= start:
                out.append({"i": k, "error": "This takes too long to work out."})
        except Exception:
            if k >= start:
                out.append({"i": k, "error": "This could not be worked out."})
        finally:
            sc._stop_timer()
    return out
