"""Units in the steps of an answer (stepcheck.py): 72 km/h is 20 m/s. A unit keeps the name it was written with, and how
big it is comes from units.py, the calculator's own list. In the line a unit is a mark, @Ukm/h@, with no sign in it that
a formula has."""
import functools
import re

import sympy as sp

import units as un

MARK = re.compile(r"@U([^@]*)@")
_CODE = str.maketrans({"(": "⟨", ")": "⟩", "^": "↑", "·": "•", "°": "˚", "²": "↑2", "³": "↑3", "{": "", "}": "", "μ": "µ", "Ω": "Ω"})
_BACK = str.maketrans({"⟨": "(", "⟩": ")", "↑": "^", "•": "·", "˚": "°"})
BASES = [sp.Symbol(x, positive=True) for x in un.BASE.values()]


def mark(word, power=""):
    r"""the mark of \text{m/s} and the ^{2} behind it"""
    word = re.sub(r"\\cdot\s*|(?<=[\w²³)])\s+(?=[\w(])", "·", word.strip())
    return " @U%s@ " % re.sub(r"[^A-Za-zµΩ˚/0-9⟨⟩↑•-]", "", (word + power).translate(_CODE))


_over = re.compile(r"\\frac\s*\{((?:\s*@U[^@]*@)+|\s*1)\s*\}\s*\{((?:\s*@U[^@]*@)+)\s*\}|(@U[^@/]*@)\s*/\s*(@U[^@/]*@)")
_beside = re.compile(r"@U([^@/]*)@(?:\s|\\cdot(?![a-z]))*@U([^@/]*)@")


def joined(tex):
    """the units that belong together in one mark: m over s², km / h, N · m"""
    of = lambda part: "•".join(MARK.findall(part)) or "1"
    under = lambda part: "⟨%s⟩" % part if "•" in part else part
    while True:
        now = _beside.sub(r"@U\1•\2@", _over.sub(lambda m: " @U%s/%s@ " % (of(m.group(1) or m.group(3)), under(of(m.group(2) or m.group(4)))), tex))
        if now == tex:
            return _out(tex)
        tex = now


_last = re.compile(r"(.*?)((?:\s|\\cdot(?![a-z])|@U[^@]*@)*)", re.S)
_alone = re.compile(r"(?:^|[=<>(+\-{]|\\(?:approx|left\(|[lg]eq?))\s*$")


def _out(tex):
    r"""\frac{72 km}{h}, as the formula box writes 72km/h: units that are all there is over or under the line go out of the
    fraction, or nothing would be left there"""
    for at in [m.start() for m in re.finditer(r"\\frac(?![a-z])", tex)][::-1]:
        mid, over, _ = un.group(tex, at + 5)
        end, below, _ = un.group(tex, mid)
        number, units = _last.fullmatch(over).groups()
        left = _last.fullmatch(below)[1]
        if left and number.strip() or not MARK.search(over + below):
            continue
        if left:  # km over 2h
            tex = r"%s\frac{1%s}{%s}%s" % (tex[:at], over, below, tex[end:])
        elif MARK.search(below) and number.strip():
            sum_ = re.search(r"\S\s*[+-]|\\[pm][mp](?![a-z])", re.sub(r"\{[^{}]*\}", "", number))
            words = ["1"] if sum_ else MARK.findall(units) or ["1"]
            under = "•".join(MARK.findall(below))
            unit = " @U%s/%s@ " % ("•".join(words), "⟨%s⟩" % under if "•" in under else under)
            plain = re.fullmatch(r"\s*\d+(?:(?:\{,\}|[.,])\d+)?\s*", number) and _alone.search(tex[:at])
            tex = tex[:at] + (number if plain else r"\frac{%s}{1}" % (over if sum_ else number)) + unit + tex[end:]
    return tex


@functools.lru_cache(maxsize=500)
def size(word):
    """what is inside a mark -> (how much it is in the units of the SI, the powers of those), or None when it is no unit"""
    if word == "˚C":
        return sp.S.One, un.UNITS["K"][1]
    much, powers, below = sp.S.One, [0] * 6, False
    at = 0
    while at < len(word):
        ch = word[at]
        if ch in "•⟨⟩":
            at += 1
            continue
        if ch == "/":  # J/kg·K: all that follows stands under the line
            at, below = at + 1, True
            continue
        name, n = un.unit_at(word, at) if ch.isalpha() else ("K", 2) if word.startswith("˚C", at) else ("1", 1) if ch == "1" else ("", 0)
        if not n:
            return None
        at += n
        m = re.compile(r"↑?(-?\d)").match(word, at)
        k = int(m.group(1)) if m else 1
        at = m.end() if m else at
        if name != "1":
            k = -k if below else k
            much *= un.UNITS[name][0] ** k
            powers = [p + k * q for p, q in zip(powers, un.UNITS[name][1])]
    return (much, tuple(powers)) if word.strip("•⟨⟩/1") else None


class Amount:
    """A side of a line with its units. bare: as if no unit stood there; si: in the units of the SI; powers: of those
    units, or None when letters are left or its terms don't fit together"""

    def __init__(self, tex, bare, read):
        self.tex, self.bare = tex, bare
        self.words = MARK.findall(tex)
        self.sizes = [size(w) for w in self.words]
        self.known = all(self.sizes)
        self.si, self.powers = bare, None
        plain = re.sub(r"\s+", " ", MARK.sub("", tex)).strip()
        self.single = len(self.words) == 1 and bool(re.fullmatch(r"-?\s*\d[\d.]*(?:\s*\\cdot\s*10\^\{-?\d+\})?", plain)) and bool(re.search(r"@\s*$", tex))
        # every number has its unit, but for powers and ½; 3·10² is one number
        ones = re.sub(r"(?<![\d.^])10\^\{-?\d+\}", "1", re.sub(r"(\d)\s*\\cdot\s*10\^\{-?\d+\}", r"\1", MARK.sub(" @U ", tex)))
        self.whole = bool(self.words) and not re.search(r"\d[\d.]*(?![\d.])(?!\s*@U)", re.sub(r"\\frac\{1\}\{2\}|\^\{[^{}]*\}", " ", ones))
        if not self.words or not self.known:
            return
        count = iter(range(900, 9999))

        def put(m):
            left, right = tex[:m.start()].rstrip(), tex[m.end():].lstrip()
            name = "U_{%d}" % next(count)
            return " %s%s%s " % (r"\cdot " if re.search(r"[\w)}\]@]$", left) else "", name, r"\cdot " if re.match(r"[\w(\\{]", right) and not re.match(r"\\(?:cdot|approx|right|pm|mp)", right) else "")

        try:
            e = read(MARK.sub(put, tex))
        except Exception:
            self.known = False
            return
        letters = [sp.Symbol("U_{%d}" % (900 + k)) for k in range(len(self.words))]
        self.si = e.subs({x: much for x, (much, _) in zip(letters, self.sizes)})
        if not self.si.free_symbols:
            full = e.subs({x: much * sp.prod([b ** k for b, k in zip(BASES, powers)]) for x, (much, powers) in zip(letters, self.sizes)})
            powers = _powers(full)
            self.powers = tuple(powers) if powers and not any(isinstance(p, sp.Expr) and p.free_symbols for p in powers) else None

    def shown(self):
        return shown(self.tex)

    def celsius(self):
        return self.words == ["˚C"] and self.single

    def unit(self):
        """(its name for the page, its size): what the other side is told in"""
        if self.single or len(set(self.words)) == 1 and self.powers == self.sizes[0][1]:
            return r"\ " + named(self.words[0]), self.sizes[0][0]
        unit = un.best(tuple(int(p) for p in self.powers), []) if all(sp.S(p).is_Integer for p in self.powers) else None
        return (r"\ " + unit.tex() if unit.text() != "1" else "", unit.factor) if unit else ("", sp.S.One)


_plain = {sp.Symbol(x, positive=True): sp.Symbol(x, real=True) for x in un.BASE.values()}


def _powers(e):
    return un.powers_of(sp.expand(e).xreplace(_plain)) or un.powers_of(e.xreplace(_plain))


def named(word):
    r"""km/h and m/s↑2 as \text{km/h} and \text{m/s}^{2}"""
    return re.sub(r"\\text\{\}", "", r"\text{%s}" % re.sub(r"↑(-?\d)", r"}^{\1}\\text{", word).translate(_BACK))


def shown(tex):
    """a side as it is written, for a message, or None when it is too long to say"""
    out = re.sub(r"\s*@U([^@]*)@\s*", lambda m: r"\ " + named(m.group(1)) + " ", tex).strip()
    return out if len(out) < 60 and "180}" not in out and "@" not in out else None


# ---------------------------------------------------------------- units that are written as plain letters

_words = re.compile(r"\\(?:text|mathrm|textrm|mbox|operatorname|mathbb)\s*\{[^{}]*\}")
_upright = re.compile(r"\\(?:mathrm|textrm|mbox)\s*\{([^{}]*)\}")


def letters_of(tex, found):
    """the letters of a formula that are no units"""
    for a, b, kind, name in sorted(found, reverse=True):
        if kind in ("unit", "const"):
            tex = tex[:a] + " " * (b - a) + tex[b:]
    return set(re.findall("[A-Za-z]", re.sub(r"\\[A-Za-z]+", " ", _words.sub(" ", tex))))


def upright(tex):
    r"""\mathrm{km/h} as \text{km/h}"""
    return _upright.sub(lambda m: r"\text{%s}" % m.group(1) if un.unit_text(m.group(1).strip() or "1") else m.group(0), tex)


_sides = re.compile(r"(=|<|>|\\approx(?![a-z])|\\le(?:q|qq)?(?![a-z])|\\ge(?:q|qq)?(?![a-z])|\\ne(?:q)?(?![a-z])|≈|≤|≥|≠|\\Rightarrow|\\Leftrightarrow|\\vee(?![a-z])|\\wedge(?![a-z]))")


def in_physics(values):
    r"""The formulas of an answer in physics with each unit as \text{…}: 72km/h is a speed, and mgh stays as it is. Where a
    letter can be a unit or the student's own, a side of numbers alone is read with units, and any other stays as written."""
    values = [upright(v) for v in values]
    try:
        own = set().union(*(letters_of(x, un.scan(x, known=set())[1]) for v in values for x in _sides.split(v)[::2])) if values else set()
    except Exception:
        return values
    time = "t" in own or not own & {"m", "M"} and not any(_mass.search(v) for v in values)  # 2t is a time, unless only masses stand there
    return ["".join(x if k % 2 else _side(x, own, time) for k, x in enumerate(_sides.split(v))) for v in values]


_mass = re.compile(r"kg|\d\s*(?:\\text\{ *)?g(?![A-Za-z])|\\rho")


# 100/3.6 m/s: behind a fraction of numbers only what nobody means as letters is a unit, for ½m and ½mgh are formulas
_gap = r"(?:\s|~|\\[ ,;:])*"
_ratios = [("km|cm|mm|m", "h|s|min"), ("kg", "m|dm|l|s"), ("g", "cm|dm|l"), ("N|J|kJ|MJ", "kg"), ("J|kJ", "s")]
_sure = "|".join([r"(?:%s)%s/%s(?:%s)|\\d?frac\s*\{\s*(?:%s)\s*\}\s*\{\s*(?:%s)" % (a, _gap, _gap, b, a, b) for a, b in _ratios] + ["kg|km|cm|mm|dm|min|kJ|MJ|kWh|kW|MW|kN|kPa|MPa|Pa|bar|Hz"])
_part = re.compile(r"\\d?frac\s*\{[\d.,{}\s]*\d\s*\}\s*\{\s*\d[\d.,{}\s]*\}(?=%s(?:%s)(?![A-Za-z]))" % (_gap, _sure))


def _behind_parts(v, own, time):
    """the units of a side where they also stand behind a fraction of numbers, or None when a letter of it is none"""
    as_number = _part.sub(lambda m: "1" * len(m.group(0)), v)
    if as_number == v:
        return None
    found = un.scan(as_number, known=own, time=time, lean="unit")[1]
    return found if not letters_of(as_number, found) and all(kind != "maybe" for *_, kind, _ in found) else None


def _side(v, own, time):
    if not re.search("[A-Za-z]", v):
        return v
    try:
        parts = _behind_parts(v, own, time)
        found = parts or un.scan(v, known=own, time=time, lean="unit")[1]
        if not parts and letters_of(v, [x for x in found if x[2] != "maybe"]):
            found = un.scan(v, known=own, time=time)[1]
            if any(kind == "maybe" for *_, kind, _ in found):
                return v
    except Exception:
        return v
    inside = [m.span() for m in _words.finditer(v)]
    for a, b, kind, name in sorted(found, reverse=True):
        if kind == "unit" and not any(i <= a < j for i, j in inside):
            v = v[:a] + r"\text{%s}" % name + v[b:]
        elif kind == "own" and re.fullmatch(r"\\(?:text|mathrm)\{[A-Za-z]\}", v[a:b]):
            v = v[:a] + " %s " % v[a:b][-2] + v[b:]
    return v


_behind = r"(?<=[\d}])((?:\s|~|\\[ ,;:])*)(%s)(?![A-Za-z_])"
_length, _meters = re.compile(_behind % "km|dm|cm|mm|kg|dl|ml"), re.compile(_behind % "km|dm|cm|mm|kg|dl|ml|m")


def in_maths(values):
    """5cm · 3cm = 15cm²: in maths only what nobody means as a product, when its letters stand nowhere else"""
    values = [upright(v) for v in values]
    found = {m.group(2) for v in values for m in _length.finditer(v)}
    if not found:
        return values
    here = _meters if found & {"km", "dm", "cm", "mm"} else _length
    own = set().union(*(letters_of(here.sub(" ", v), ()) for v in values))
    return [here.sub(lambda m: m.group(0) if set(m.group(2)) & own else r"\text{%s}" % m.group(2), v) for v in values]
