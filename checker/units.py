"""How the calculator of physics reads letters: a plain letter is a unit or a constant when it is in the lists here, and a
backslash makes a variable of it: m is a meter, \\m (which the formula box writes as \\text{m}) a letter of one's own.
public/units.js reads a line the same way and colours it while it is typed: a change of one goes into the other
(test/units.test.mjs compares them)."""

import itertools
import re

import sympy as sp

S = sp.S
# Each base unit is a letter that nobody types, so SymPy works with units like with everything else
BASE = {"kg": "\u13a0", "m": "\u13a1", "s": "\u13a2", "A": "\u13a3", "K": "\u13a4", "mol": "\u13a5"}
ZERO = "\u13a7"  # 20 °C is 20 K + 273.15 K · this: it is gone from a difference, and 1 in a temperature
LETTERS = set(BASE.values()) | {ZERO}
ZERO_C = sp.Rational("273.15")

_named = {  # name: (how many, kg, m, s, A, K, mol)
    "g": ("1/1000", 1), "t": ("1000", 1), "m": ("1", 0, 1), "s": ("1", 0, 0, 1), "min": ("60", 0, 0, 1), "h": ("3600", 0, 0, 1), "A": ("1", 0, 0, 0, 1),
    "K": ("1", 0, 0, 0, 0, 1), "mol": ("1", 0, 0, 0, 0, 0, 1), "Hz": ("1", 0, 0, -1), "N": ("1", 1, 1, -2), "J": ("1", 1, 2, -2), "W": ("1", 1, 2, -3), "Pa": ("1", 1, -1, -2),
    "Wh": ("3600", 1, 2, -2), "eV": ("1.602176634e-19", 1, 2, -2), "cal": ("4.184", 1, 2, -2), "bar": ("100000", 1, -1, -2), "atm": ("101325", 1, -1, -2),
    "C": ("1", 0, 0, 1, 1), "V": ("1", 1, 2, -3, -1), "Ω": ("1", 1, 2, -3, -2), "F": ("1", -1, -2, 4, 2), "T": ("1", 1, 0, -2, -1), "Wb": ("1", 1, 2, -2, -1),
    "H": ("1", 1, 2, -2, -2), "l": ("1/1000", 0, 3), "L": ("1/1000", 0, 3), "Bq": ("1", 0, 0, -1), "Gy": ("1", 0, 2, -2), "Sv": ("1", 0, 2, -2), "Mkm": ("1000000000", 0, 1), "Gkm": ("1000000000000", 0, 1),
    "Coul": ("1", 0, 0, 1, 1), "sec": ("1", 0, 0, 1), "rad": ("1",), "ly": ("9460730472580800", 0, 1), "mmHg": ("133.322387415", 1, -1, -2), "rpm": ("1/60", 0, 0, -1),
}
_prefixed = {
    "g": "nµmkM", "t": "kMG", "m": "pnµmcdk", "s": "pnµm", "A": "pnµmk", "K": "µm", "mol": "nµmk", "Hz": "kMGT", "N": "nµmkMG", "J": "nµmkMGT", "W": "nµmkMGT", "Pa": "mhkMG",
    "Wh": "mkMGT", "eV": "mkMGT", "cal": "k", "bar": "m", "C": "pnµm", "V": "nµmkM", "Ω": "mkMG", "F": "pnµm", "T": "nµm", "Wb": "nµm", "H": "nµm", "l": "µmcd", "L": "µmcd",
    "Bq": "kMGT", "Gy": "µm", "Sv": "nµm",
}
_times = {"p": -12, "n": -9, "µ": -6, "m": -3, "c": -2, "d": -1, "h": 2, "k": 3, "M": 6, "G": 9, "T": 12}
UNITS = {}
for _n, (_f, *_d) in _named.items():
    for _p in ["", *_prefixed.get(_n, "")]:
        UNITS.setdefault(_p + _n, (sp.Rational(_f) * sp.Integer(10) ** _times.get(_p, 0), tuple(_d) + (0,) * (6 - len(_d))))
CELSIUS = "°C"
# what is measured in school physics, as powers of kg m s A K mol: s³/m is not among it
USUAL = {p for _, p in UNITS.values()} | {(d + (0,) * (6 - len(d))) for d in [
    (), (0, 2), (0, 0, 2), (0, 1, -1), (0, 1, -2), (0, -1), (0, 0, -2), (0, 2, -1), (0, 3, -1), (0, 0, 1, 0, -1), (0, 0, -1, 0, 1), (0, -1, 0, 0, 1), (0, 0, 0, 0, -1), (0, 0, 0, 0, 0, -1),
    (1, -1), (1, -2), (1, -3), (1, 1), (1, 2), (1, 1, -1), (1, 2, -1), (1, 0, -1), (1, 0, -2), (1, 0, -3), (1, -1, -1), (1, 1, -3), (1, 0, 0, 0, 0, -1), (-1, 0, 0, 0, 0, 1), (0, -3, 0, 0, 0, 1),
    (1, 2, -2, 0, -1), (0, 2, -2, 0, -1), (1, 2, -2, 0, 0, -1), (1, 2, -2, 0, -1, -1), (1, 1, -3, 0, -1), (1, 0, -3, 0, -1), (1, 1, -3, -1), (1, 3, -3, -2), (0, -2, 0, 1), (0, -1, 0, 1), (0, -2, 1, 1), (-1, 0, 1, 1), (1, 0, -1, -1), (-1, 3, -2), (1, 3, -2)]}
CONSTANTS = {  # as written: (value, powers, how it is said)
    "g": ("9.81", (0, 1, -2), r"9{,}81\ \frac{m}{s^2}"),
    "GC": ("6.67430e-11", (-1, 3, -2), r"6{,}6743\cdot10^{-11}\ \frac{Nm^2}{kg^2}"),
    "c": ("299792458", (0, 1, -1), r"299792458\ \frac{m}{s}"),
    "N_A": ("6.02214076e23", (0, 0, 0, 0, 0, -1), r"6{,}02214\cdot10^{23}\ \frac{1}{mol}"),
    "k_B": ("1.380649e-23", (1, 2, -2, 0, -1), r"1{,}38065\cdot10^{-23}\ \frac{J}{K}"),
    "m_e": ("9.1093837e-31", (1,), r"9{,}10938\cdot10^{-31}\ kg"),
    "m_p": ("1.67262192e-27", (1,), r"1{,}67262\cdot10^{-27}\ kg"),
    "m_n": ("1.67492750e-27", (1,), r"1{,}67493\cdot10^{-27}\ kg"),
    "m_u": ("1.66053907e-27", (1,), r"1{,}66054\cdot10^{-27}\ kg"),
    "h_P": ("6.62607015e-34", (1, 2, -1), r"6{,}62607\cdot10^{-34}\ Js"),
    "q_e": ("1.602176634e-19", (0, 0, 1, 1), r"1{,}60218\cdot10^{-19}\ C"),
    "R_m": ("8.314462618", (1, 2, -2, 0, -1, -1), r"8{,}31446\ \frac{J}{molK}"),
    r"\sigma_B": ("5.670374419e-8", (1, 0, -3, 0, -4), r"5{,}67037\cdot10^{-8}\ \frac{W}{m^2K^4}"),
    r"\varepsilon_0": ("8.8541878e-12", (-1, -3, 4, 2), r"8{,}85419\cdot10^{-12}\ \frac{F}{m}"),
    r"\mu_0": ("1.25663706e-6", (1, 1, -2, -2), r"1{,}25664\cdot10^{-6}\ \frac{N}{A^2}"),
}

# ---------------------------------------------------------------- one letter that nobody types for each name
CHAR = {}  # name -> its letter
NAME = {}  # its letter -> how it is written
VALUE = {}  # its letter -> what it is worth
FIXED = {}  # the letter of a constant -> its name
OWN = {}  # the letter of a variable that would be a unit without its backslash -> how it is written


def _one(powers):
    v = S.One
    for x, k in zip(BASE.values(), powers):
        v *= sp.Symbol(x, real=True) ** k
    return v


# the letters begin at U+1401: the sign before it is a hyphen to Python
for _k, (_n, (_f, _d)) in enumerate([*UNITS.items(), (CELSIUS, UNITS["K"])]):
    CHAR[_n] = chr(0x1401 + _k)
    NAME[CHAR[_n]] = {"Ω": r"\Omega ", CELSIUS: r"^{\circ}C"}.get(_n, _n.replace("µ", r"\mu ").replace("Ω", r"\Omega ").replace("min", r"\min "))
    VALUE[CHAR[_n]] = _f * _one(_d)
for _k, (_n, (_v, _d, _)) in enumerate(CONSTANTS.items()):
    _c = chr(0xA000 + _k)
    CHAR["const " + _n] = _c
    FIXED[_c] = NAME[_c] = _n
    VALUE[_c] = sp.Rational(_v) * _one(tuple(_d) + (0,) * (6 - len(_d)))
own = lambda ch: chr(0xA100 + ord(ch))
for _c in "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz":
    OWN[own(_c)] = NAME[own(_c)] = r"\text{%s}" % _c
delta = lambda ch: chr(0xA200 + ord(ch))  # a change, \Delta v, is one name
for _c in "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz":
    OWN[delta(_c)] = NAME[delta(_c)] = r"\Delta %s" % _c
vec = lambda ch: chr(0xA300 + ord(ch))  # \vec{F}, \bar F and \overline F are one name, and not F
for _c in "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz":
    OWN[vec(_c)] = NAME[vec(_c)] = r"\vec{%s}" % _c
AXES = [vec(_c) for _c in "ijk"]
ERRORS = [chr(0xA380 + _k) for _k in range(40)]  # 2.10 m ± 0.05 m is 2.10 m + 0.05 m · ε, a letter for each ±
LETTERS |= {*AXES, *ERRORS}
_ANY = re.compile("[%s-%s\ua000-\ua400\ue000-\ue0ff]" % (chr(0x1401), chr(0x1401 + len(UNITS) + 1)))

# A name of several letters, \text{speed} or \hat{x}: from the line that sets it on it is one letter that nobody types.
# {how it is written: its letter}, for one request (forget)
WORD = {}
_long = r"(?:[A-Za-z]|\\(?:max|min|sup|inf|deg|det|dim|arg|exp|lg|ln|log|sin|cos|tan|lim|gcd|ker|hom|Pr)(?![A-Za-z])\s*)+"
_word = re.compile(r"\s*(\\(?:text|mathrm|mathit|textrm|mbox|operatorname|hat|tilde|dot|ddot|check|underline|bar|overline|vec|overrightarrow)\s*\{[^{}]+\}|\\Delta\s*(?:\\text\{[A-Za-z]\}|[A-Za-z])|(?=[A-Za-z])%s)"
                   r"(?:_(?:\{[^{}]*\}|\w))?[\s']*(?:(?:\\left)?\([^()=]*\)\s*)?:=" % _long)
# what the calculator of physics reads as a name by itself
_known = re.compile(r"\\(?:text|mathrm|vec|bar|overline|overrightarrow)\s*\{[A-Za-z]\}|\\Delta.*|[A-Za-z]")


# the words that are functions: nobody sets them
TAKEN = {"sin", "cos", "tan", "cot", "arcsin", "arccos", "arctan", "sinh", "cosh", "tanh", "ln", "lg", "log", "exp", "sqrt", "solve", "factor", "expand", "diff", "max", "min", "mean", "median",
         "stdev", "stdevp", "gcd", "lcm", "mod", "round", "floor", "ceil", "tangent", "nCr", "nPr", "normCdf", "invNorm", "binomPdf", "binomCdf", "det", "rank", "trace", "rref", "eigVals", "eigVecs", "identity", "conj", "arg", "abs", "lim", "int", "sum"}


def forget():
    for ch in WORD.values():
        NAME.pop(ch, None)
    WORD.clear()


def recall(words):
    for word, ch in words.items():
        WORD[word] = ch
        NAME[ch] = written_name(word)


written_name = lambda word: word if word[0] == "\\" else r"\text{%s}" % re.sub(r"[\\\s]", "", word)


def learn(tex, physics):
    """the name of several letters that this line sets"""
    m = _word.match(tex)
    word = m and m.group(1).strip()
    if m and any(re.fullmatch(shapes(w), word) for w in WORD):
        return
    if not m or word.strip("\\") in TAKEN or word in WORD or len(word) == 1 or physics and _known.fullmatch(word) or len(WORD) > 190:
        return
    WORD[word] = chr(0xE030 + len(WORD))  # below stand RATES and the marks of function_text (calc.py)
    NAME[WORD[word]] = written_name(word)


_letters = re.compile(r"[A-Za-z]+")
_texted = re.compile(r"\\(?:text|mathrm|textrm|mathit|operatorname)\s*\{([A-Za-z]{2,})\}")


def shapes(word):
    """the ways to write a name: speed and \\text{speed} are one, and v\\max may have a space in it"""
    m = _texted.fullmatch(word)
    if m or _letters.fullmatch(word):
        w = m.group(1) if m else word
        return r"\\(?:text|mathrm|textrm|mathit|operatorname)\s*\{%s\}|(?<![A-Za-z\\])%s(?![A-Za-z])" % (w, w)
    if word[0] == "\\":
        return re.escape(word)
    return r"(?<![A-Za-z\\])%s(?![A-Za-z])" % r"\s*".join(map(re.escape, re.findall(r"\\[a-z]+|[A-Za-z]", word)))


def worded(tex):
    """the line with those names as one letter each. mg stays a unit behind a number, whoever is called mg"""
    for word, ch in sorted(WORD.items(), key=lambda x: -len(x[0])):
        tex = re.sub(shapes(word), lambda m: m.group(0) if m.group(0) in UNITS and re.search(r"\d(?:\s|\\ )*$", tex[:m.start()]) else ch, tex)
    return tex


# F_{\text{tot}} is F_{tot}, and the comma of E_{k{,}1} no decimal one
_index = re.compile(r"_\{((?:[^{}]|\{[^{}]*\})*)\}")
indexed = lambda tex: _index.sub(lambda m: "_{%s}" % re.sub(r"\{,\}\s*", ",", re.sub(r"\\(?:text|mathrm|textrm|mathit|operatorname)\s*\{([^{}]*)\}", lambda t: t.group(1).replace(" ", ""), m.group(1))), tex) if "_{" in tex else tex
# what the reader gave its letters is written as the student wrote it
back = lambda text: _ANY.sub(lambda m: NAME.get(m.group(0), m.group(0)), text)

_longest = max(map(len, UNITS))
_low = {}
for _n in sorted(UNITS, key=lambda n: (n not in _named, len(n))):
    _low.setdefault(_n.lower(), _n)
WORDS = ("arcsin", "arccos", "arctan", "sinh", "cosh", "tanh", "sin", "cos", "tan", "cot", "exp", "ln", "log", "lg", "sqrt", "pi", "solve", "factor", "expand", "diff", "max")
# statistics, in any capitals: a bare word is one only with its bracket (checker/stats.py)
CALLED = re.compile(r"(?:mean|median|stdevp|stdev|ncr|npr|normcdf|invnorm|binompdf|binomcdf|gcd|lcm|mod|round|floor|ceil|tangent)(?=(?:\s|~|\\ )*(?:\\left)?\s*\()", re.I)
GAP = re.compile(r"(?:\s|~|\\[ ,;:!]|\\left(?![A-Za-z])|\\right(?![A-Za-z]))+")
NUM = re.compile(r"\d+(?:(?:\{,\}|[.,])\d+)?")


def closing(tex, i):
    """where the brace that opens at i closes, however deep what is in it goes, or None"""
    depth = 0
    for m in re.compile(r"[{}]").finditer(tex, i) if tex[i:i + 1] == "{" else ():
        depth += 1 if m.group(0) == "{" else -1
        if not depth:
            return m.start()
    return None


DEGREES = re.compile(r"(?:\s|~|\\[ ,;:!])*(?:(?:°|\^\s*\{\s*\\circ\s*\}|\^\s*\\circ(?![a-z])|\\degree|\\deg(?![a-z]))\s*(?:C|\\text\{C\}|\\mathrm\{C\})(?![A-Za-z_])|C\s*(?:°|\^\s*\{\s*\\circ\s*\}|\^\s*\\circ(?![a-z])|\\degree|\\deg(?![a-z])))")
_deriving = re.compile(r"\\frac\{d(?:[^{}]|\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\})*\}\{d")
_of_time = re.compile(r"\(\s*t\s*(?:\\right)?\)|(?<![A-Za-z\d\s])\s*t\s*:?=|[,;]\}?(?:\s|\\ )*t\s*(?:\\right)?\s*(?:\)|\\\})|\{t\s*\{?,")
# v²/(2g) is a height: what a speed or a square stands over is never a mass
_square = r"(?:(?<![A-Za-z\\])[vuw](?:_(?:\w|\{[^{}]*\}))?'*(?![A-Za-z])|\)\s*\^\s*\{?2)"
_drop = re.compile(r"\\frac\s*\{(?=[^{}]*(?:\{[^{}]*\}[^{}]*)*%s)(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\}\s*\{\s*[248](?:\s|\\ |\\cdot)*$|%s[^=+]*/\s*(?:\\left)?\(\s*[248](?:\s|\\ |\\cdot)*$" % (_square, _square))
_only = re.compile(r"(?:[A-Za-zµ°\s~{}^\d·²³/-]|\\[ ,;:!]|\\cdot|\\Omega|\\mu|\\min|\\circ|\\left|\\right|[()])*")


def unit_at(run, at, fold=False):
    """the longest unit that begins at this letter of a run of letters, or ''"""
    for n in range(min(_longest, len(run) - at), 0, -1):
        w = run[at:at + n]
        if w in UNITS:
            return w, n
        if fold and w.lower() in _low:
            return _low[w.lower()], n
    return "", 0


def group(tex, i):
    """where the group that begins here ends, and what is in it"""
    while i < len(tex) and tex[i].isspace():
        i += 1
    e = closing(tex, i)
    if e is not None:
        return e + 1, tex[i + 1:e], i + 1
    if i >= len(tex):
        return i, "", i
    n = re.compile(r"\\(?:[A-Za-z]+|.)|.", re.S).match(tex, i).end()
    return n, tex[i:n], i


# a letter of one's own in a fraction stays the unit where one measures so: 5 N/m, 3 J/s
UNDER = {"s", "h", "m", "K", "A", "C", "g", "l"}
UPPER = UNDER | {"J", "N", "W", "V"}
# units that are written after each other without a sign between them
LINKED = {"m": {"N", "kN", "MN", "J", "kJ", "kg", "V", "K", "A", "Ω", "W"}, "s": {"N", "kN", "W", "kW", "A", "mA", "V", "J", "Pa"}, "h": {"W", "kW", "MW", "A", "mA"}, "K": {"mol", "kg"}, "A": {"V", "kV"}, "V": {"C", "A"}, "l": {"Pa", "kPa", "MPa", "bar", "J", "kJ"}}
_next = re.compile(r"(?:\s|\\[ ,;:!])*([A-Za-z]+)(?![A-Za-z_'(]|\s*\\left)")
PAIRS = {"Nm", "Ns", "Ws", "As", "Vs", "Js", "kgm", "gK", "kgK", "molK"}


_call = re.compile(r"('*)\s*(?:\\left)?\(")
_head = re.compile(r"\s*(?:\\(?:text|mathrm)\{[A-Za-z]\}|([A-Za-z]))[\s']*(?:\\left)?\(\s*(?:\\(?:text|mathrm)\{[A-Za-z]\}|([A-Za-z])(?:_(?:\{[^{}]*\}|\w))?)\s*(?:\\right)?\)\s*:?=")


# F := 5N: what stands left of the sign is a name, never a unit
_names = re.compile(r"\s*([A-Za-z])[\s']*:?=(?!\s*$)")


# what stands in front of a unit: (80 − 20) K, ½ V, 5 · m, → K
_decided = re.compile(r"(?:(?:(?<!\^)\d|[})\]])\s*(?:\\cdot)?|\\(?:pi|to))\s*$")
# solve(…, V): V is what is looked for
_wanted = re.compile(r"[,;]\}?(?:\s|\\ )*([A-Za-z])\s*(?:\\right)?\s*\)\s*$")


# max(y(t), t, 0, 5s): the letter stands second
_peak = re.compile(r"(?<![A-Za-z])\\?(?:max|min)\s*(?:\\left)?\(.*?[,;]\}?(?:\s|\\ )*([A-Za-z])(?:\s|\\ )*(?=\{?[,;]|\\right\s*\)|\))")


# solve(N' = −0.1·N): the function that is looked for
_rate = re.compile(r"([A-Za-z])\s*'|\\frac\{\s*d\s*(?:\^\s*(?:\{2\}|2)\s*)?([A-Za-z])\s*\}\{\s*d")


rates = lambda tex: {a or b for a, b in _rate.findall(tex)} if "solve" in tex else set()


# the variables of E(m; v) := … and of E_k(v) = …
_args = re.compile(r"\s*(?:\\(?:text|mathrm|vec|bar|overline)\{[^{}]*\}|\\?[A-Za-z]+|[\ue000-\ue0ff])\s*(?:_(?:\{[^{}]*\}|\w))?[\s']*(?:\\left)?\(([^()=]*?)(?:\\right)?\)\s*:?=")
_arg = re.compile(r"\s*([A-Za-z])\s*(?:_(?:\{[^{}]*\}|\w))?\s*")


def args(tex):
    m = _args.match(tex)
    all_ = [_arg.fullmatch(x) for x in re.split(r"\{,\}|[,;]", m.group(1))] if m else []
    return {x.group(1) for x in all_ if x}


def wanted(tex):
    m = "solve" in tex and _wanted.search(tex) or _peak.search(tex)
    return ({m.group(1)} if m else set()) | rates(tex)


_asked = re.compile(r"(?<![A-Za-z\\])([A-Za-z])'*(?:\\left)?\(\s*([A-Za-z])\s*(?:\\right)?\)")


_alone = re.compile(r"(?:^|=|\\approx(?![a-z])|\\when|\\\\|\\pieces\{|\\begin\{cases\}|&)\s*-?\s*\d[\d.,{}]*\s*$")
_ends = re.compile(r"\s*(?:$|=|&|\\\\|\\when|\\(?:le|ge|lt|gt)(?![a-z])|[<>]|\}\s*$|\\end)")


_amount = re.compile(r"\d[\d.,{}]*\s*(?:\\frac\{[A-Za-z]+\}\{[A-Za-z]+(?:\^\{?\d\}?)?\}|[A-Za-z]+(?:\^\{?\d\}?)?(?:\s*/\s*[A-Za-z]+(?:\^\{?\d\}?)?)?)")


def amounts_only(tex, i):
    """are there only numbers with units in this line, and is this number no mere factor: 39.4 m, never 2m or 0.5m"""
    number = re.search(r"(\d[\d.,{}]*)[}\s]*$", tex[:i])
    digits = re.sub(r"\D", "", number.group(1)).strip("0") if number else ""
    if len(digits) < 2 or digits in ("15", "25", "75", "125"):
        return False
    rest, n = _amount.subn(" ", re.sub(r"\\[ ,;:!]|~", " ", tex))
    return n > 1 and not re.search(r"[A-Za-z]", re.sub(r"\\[A-Za-z]+|(?<![A-Za-z])g(?![A-Za-z])", " ", rest))


def beside(tex, i, x):
    """20 N · 3m, 13m alone and 2m^2: a unit, also where m is a mass; 0.5m v^2 and (3 + 4)m: the mass. "" when it can be both."""
    rest = tex[i + 1:]
    over = re.search(r"(\S?)m\s*/\s*$|/\s*$", tex[:i])
    if over:
        return "unit" if x in "sh" and over.group(1) not in (None, "N") else "" if x in UNDER else "own"
    if x not in UNDER and not re.search(r"\d[}\s]*$", tex[:i]):  # 25 m/s · T
        return "own"
    if x == "m" and re.match(r"\s*(?:(?:\\right)?\)\s*)?\^", rest) or amounts_only(tex, i) or re.match(r"\s*\\cdot\s*\d", rest) or _alone.search(tex[:i]) and _ends.match(rest):
        return "unit"
    return "own" if re.search(r"[)\]]\s*$", tex[:i]) or re.match(r"(?:\s|\\cdot(?![a-z])|\\[ ,])*(?:[A-Za-z]|\\(?:left|frac|sqrt|text|Delta|sin|cos|omega))", rest) else ""


_below = re.compile(r"\}\s*\{(?:[^{}]|\{[^{}]*\})*\}|/\s*[A-Za-z]+")
_heads = re.compile(r"d(?:\s|\\[ ,;:!])*[A-Za-z](?![A-Za-z'_])")
_command = re.compile(r"\\[A-Za-z]+")
_differential = re.compile(r"d(?:\s|\\[ ,;:!])*([A-Za-z])(?![A-Za-z'_])")
_by = re.compile(r"\}\s*\{\s*d\s*([A-Za-z])(?![A-Za-z'_])[^{}]*(?:\{\d\}[^{}]*)?\}\s*")
_order = re.compile(r"\s*d(?:\s*\^\s*(?:\{\d\}|\d))?\s*")


def bound(tex):
    """in ∫ … dV and d/dV (…) V is the letter that is gone through, never volts. The limits are outside.
    -> ([(from, to, letter)], where a dV begins)"""
    spans, at, open_ = [], set(), []
    if r"\int" in tex:
        plain = _command.sub(lambda m: " " * len(m.group(0)), tex)
        marks = [(m.start(), "") for m in re.finditer(r"\\int(?![A-Za-z])", tex)] + [(m.start(), m) for m in _differential.finditer(plain)]
        deep, n = [0], 0
        for ch in tex:
            n += (ch == "{") - (ch == "}")
            deep.append(n)
        marks.sort(key=lambda x: x[0])
        for n, (i, m) in enumerate(marks):
            if not m:
                k = i + 4
                for _ in range(2):  # the limits
                    g = re.compile(r"(?:\s|\\limits)*[_^]\s*").match(tex, k)
                    if g:
                        k = (closing(tex, g.end()) or g.end()) + 1
                open_.append(k)
            elif open_ and i >= open_[-1] and deep[i] == deep[open_[-1]]:
                # 5 dm · x dx: decimeters
                if "d" + m.group(1) in UNITS and sum(1 if x else -1 for j, x in marks[n + 1:] if deep[j] == deep[i]) >= len(open_):
                    continue
                spans.append((open_.pop(), m.end(), m.group(1)))
                at.add(i)
    for f in re.finditer(r"\\frac\s*(?=\{\s*d)", tex):
        over = closing(tex, f.end())
        m = over and _by.match(tex, over)
        if not m:
            continue
        end = m.end()
        if _order.fullmatch(tex, f.end() + 1, over):  # d/dV (…), and not d(…)/dV
            k = re.compile(r"(?:\\left)?\(").match(tex, end)
            depth, end = 0, len(tex)
            for j in range(k.end() - 1, len(tex)) if k else ():
                depth += (tex[j] == "(") - (tex[j] == ")")
                if not depth:
                    end = j + 1
                    break
        spans.append((f.start(), end, m.group(1)))
        at.add(tex.rindex("d", 0, m.start(1)))
    return [x for x in spans if x[2] != "t"], at


# in the text 0.1 1/s, k = 0.1/s and 0.1/s · t measure per second as long as no s has a value: a number by itself over a unit
_n, _gap, _per = r"\d[\d.,{}]*", r"(?:\s|\\[ ,;:]|~)*", r"((?:\\min|[A-Za-zµ]{1,3})|\\(?:text|mathrm)\{\s*[A-Za-zµ]{1,3}\s*\})"
_power = r"(?:\s*\^\s*(?:\d|\{\s*\d\s*\}))?\s*"
_once = re.compile(_n + _gap + r"\\[dt]?frac\s*(?:\{\s*1\s*\}|1)\s*\{\s*" + _per + _power + r"\}")
_over = r"(?:\\[dt]?frac\s*\{\s*(?!1\s*\})%s\s*\}\s*\{\s*%s%s\}|(?<![\d.,}])(?!1\s*/)%s\s*/\s*%s(?![A-Za-z({])%s)" % (_n, _per, _power, _n, _per, _power)
_is = re.compile(r"^[^=]*?(?::=|=|\\approx(?![a-z]))\s*-?\s*" + _over + r"(?:\s|\\ |\.)*$")
_by_time = re.compile(_over + r"(?:\s|\\ |\\cdot(?![a-z]))*t(?![A-Za-z_])")
_minutes = re.compile(_over)
ONCE = {"s", "ms", "µs", "min", "h", "K", "m", "cm", "mm", "km", "kg", "mol"}


def per(tex, known, gone):
    """-> {where a unit stands: (its end, its name)}"""
    out = {}
    for way, units in ((_once, ONCE), (_is, {"s", "ms", "min", "K"}), (_by_time, {"s", "ms", "min", "h"}), (_minutes, {"min"})):
        for m in way.finditer(tex):
            k = m.lastindex
            word = re.sub(r"^\\(?:text|mathrm)\{\s*|\s*\}$|^\\", "", m.group(k))
            if word in units and not any(x in known for x in word) and not any(x in word and a <= m.start(k) < b for a, b, x in gone):
                out[m.start(k)] = (m.end(k), word)
    return out


def scan(tex, fold=False, known=None, time=False, funcs=(), names=(), var=(), light=False, lean=""):
    """The line with a letter that nobody types for each unit, constant and variable of one's own. -> (line, what was
    found: [(from, to, 'unit' | 'const' | 'own', name)])

    known: the line is a formula of the answer, where m can also be a mass, and these letters have a value. A letter is
    then a unit only where it belongs to a number: 5 m, 80m/2s, not 2gh. 5m where m has a value can be either: 'maybe'.
    funcs: the letters that are functions in the lines above. s(t) is one also without: nobody means seconds times t.
    light: a c without a value is the speed of light in the answer, too. Who asks for it has to say so.
    lean: how a letter of which that can't be said is read then, 'unit' or 'own'.
    names: the letters that got a value above. F is then the student's own, and 5F still farads: 'both'."""
    found = []
    head = _head.match(tex)
    funcs = {*funcs, *(head and head.group(1) or "")} - {"t"}
    var = set() if known is not None else {*var, *wanted(tex), *args(tex)} - {None, "t"}  # h of E(h) := …
    loose = known is not None
    if not loose:  # E(h) of an E that is set: nobody asks for the energy of one hour without its number
        var |= {m.group(2) for m in _asked.finditer(tex) if m.group(1) in funcs} - {"t"}
    first = None if loose else _names.match(tex)
    first = first and first.group(1) != "t" and first.start(1)
    names = var if loose else {*names, *var} - {"t"}
    named = lambda w: loose and any(x in known for x in w)
    # 3 m/s is a speed, also where m is a mass: only when all its letters have a value it can be something else
    every = lambda w: loose and all(x in known for x in w if x.isalpha())
    # \x is x: only where the plain letter is a unit is it another letter
    mine = lambda n: own(n) if not loose and n != "t" and (n in UNITS or n in CONSTANTS) else n
    # x(t) = 2t: t is the time, not tonnes. time: a line above gave t a value
    gone, moves = bound(tex)
    if loose:  # h of E(h) = …
        gone += [(0, len(tex), x) for x in set(args(tex)) - {None, "t"}]
    here_per = per(tex, known, gone) if loose else {}
    rate = []  # is what is walked under a fraction line the lower half of a unit
    raw = r"\int" in tex or bool(moves) or bool(_deriving.search(tex))  # dx, dt
    time = time or not loose and bool(rates(tex)) or bool(_of_time.search(tex)) or raw and bool(re.search(r"d\s*t(?![A-Za-z])", tex))

    # 5m/s where s has a value of its own: a number of units over units is read as one amount, and it is said ('both')
    by_two = lambda a, b: (names or through) and re.match(r"\s*-?\d", a) and _only.fullmatch(re.sub(r"^\s*-?\d[\d.,{}]*", "", a)) and _only.fullmatch(b) and not alien(b)
    # 6m/T where T is a time: nobody measures per tesla
    through = {x[2] for x in gone}
    # E(s) = 5N/s · s: what stands above in the same term is the variable, and a unit under the line
    elsewhere = lambda x, i, j: bool(re.search(r"(?<![A-Za-z\\])%s(?![A-Za-z(])" % x, _below.sub("}", _heads.sub("", re.split(r"[+=-]", tex[:i])[-1] + " " + re.split(r"[+=-]", tex[j:])[0]))))
    alien = lambda b, usual=UNDER: any((x in (known if loose else names) or x in through) and x not in usual for x in re.findall("[A-Za-z]+", re.sub(r"\\[A-Za-z]+", " ", b)))

    sure = []

    def walk(s, base, before, below=False, apart=False):
        """before: is there a number right in front; below: this stands under a fraction line. -> (its text, near at its end)"""
        out = []
        i = 0
        gap = apart  # is there a space that was written between the number and what follows
        near = before  # 'num' right behind a number, 'unit' behind a unit that belongs to one
        many = below and _only.fullmatch(s) and len(re.findall("[A-Za-z]+", re.sub(r"\\[A-Za-z]+", " x ", s))) + len(re.sub("[^A-Za-z]", "", re.sub(r"\\[A-Za-z]+", "", s))) > 2 and not re.search(r"(?<!\^)(?<!\^\{)\d", s) and not alien(s, UPPER)

        def put(a, b, kind, name):
            found.append((base + a, base + b, kind, name))
            out.append(CHAR["const " + name] if kind == "const" else mine(name) if kind == "own" else CHAR[name])

        def index(j):
            """a lower index at j: (where it ends, what it says)"""
            if j < len(s) and s[j] == "_":
                e, inside, _ = group(s, j + 1)
                return e, inside.strip()
            return j, ""

        while i < len(s):
            m = GAP.match(s, i)
            if m:
                gap = gap or bool(re.search(r"~|\\[ ,;:]", m.group(0)))
                out.append(m.group(0))
                i = m.end()
                continue
            wide, gap = gap, False
            if base + i in here_per:
                k, name = here_per[base + i]
                put(i, k - base, "unit", name)
                i, near = k - base, "unit"
                continue
            m = NUM.match(s, i)
            if m:
                out.append(m.group(0))
                i = m.end()
                near = "num"
                # 20 °C: a place on a scale, not an amount. A minus in front belongs to it, unless it takes away.
                c = DEGREES.match(s, i)
                if c:
                    a = m.start()
                    lead = re.search(r"(?:^|[({=\[+-])\s*(?:\\left\s*\(\s*)?-\s*$", "".join(out[:-1])) if not (before and a == 0) else None
                    text = out.pop()
                    if lead:
                        k = "".join(out).rstrip()
                        out[:] = [k[:-1]]
                        text = "-" + text
                    found.append((base + c.start(), base + c.end(), "unit", CELSIUS))
                    out.append(r"\left(\left(%s+%s\cdot %s\right)\cdot %s\right)" % (text, "273{,}15" if "," in text else "273.15", ZERO, BASE["K"]))
                    i = c.end()
                    near = ""
                continue
            c = DEGREES.match(s, i)
            if c:  # J/(kg °C): a difference, as in kelvins
                put(i, c.end(), "unit", CELSIUS)
                i, near = c.end(), "unit"
                continue
            ch = s[i]
            if ch == "\\":
                m = re.compile(r"\\([A-Za-z]+|.)", re.S).match(s, i)
                name = m.group(1) if m else ""
                j = m.end() if m else i + 1
                if name in ("begin", "end"):  # a matrix: its name is no unit
                    e = group(s, j)[0]
                    out.append(s[i:e])
                    i, near = e, ""
                    continue
                if name in ("text", "mathrm", "textrm", "mbox", "operatorname", "mathbb"):
                    e, inside, a = group(s, j)
                    word = inside.strip()
                    wide = wide or inside[:1] == " "
                    old = loose and (near == "num" and wide or near == "unit")  # 5 \text{m} in an answer from before
                    if name != "operatorname" and re.fullmatch("[A-Za-z]", word) and not old:  # \m
                        k, _ = index(e)
                        put(i, e, "own", word)
                        i, near = k, ""
                        out.append(s[e:k])
                        continue
                    if name != "mathbb" and re.fullmatch(r"[A-Za-zµΩ²³^\d/·()\s-]+", word) and unit_text(word):
                        e2, up, _ = group(s, e + 1) if s[e:e + 1] == "^" else (e, "", 0)
                        inside = inside.replace("²", "^2").replace("³", "^3").replace("·", " ") + ("^{%s}" % up if up else "")
                        text = walk(inside, base + a, "num", False, True)[0]
                        out.append(r"\left(%s\right)" % text if "/" in text else text)
                        i, near = e2, "unit"
                        continue
                    out.append(s[i:e])
                    i, near = e, ""
                    continue
                if name in ("vec", "bar", "overline", "overrightarrow"):
                    e, inside, _ = group(s, j)
                    m = re.fullmatch(r"\s*(?:\\(?:text|mathrm)\{([A-Za-z])\}|([A-Za-z]))\s*", inside)
                    if m:
                        found.append((base + i, base + e, "own", "vec " + (m.group(1) or m.group(2))))
                        out.append(vec(m.group(1) or m.group(2)))
                        k, _ = index(e)
                        out.append(s[e:k])
                        i, near = k, ""
                        continue
                if name in ("frac", "dfrac", "tfrac"):
                    e, a, pa = group(s, j)
                    f, b, pb = group(s, e)
                    alone = not re.search(r"\d", re.sub(r"\^\s*(?:\{[^{}]*\}|\d)", "", a)) and _only.fullmatch(a)
                    # 5 m/s, never 2 u/g, and in 2 N/(7 kg) the N that is set: no unit has a number under its line
                    of = near == "num" and alone and not alien(a, UPPER) and not alien(b) and not (a.strip() in (known if loose else names) and (b.strip() == "g" or re.search(r"(?<!\^)(?<!\^\{)\d", b)))
                    letters = re.sub(r"\\[A-Za-z]+", "", a + b)
                    wide = wide or not every(letters)
                    sure.append(bool(_only.fullmatch(a) and _only.fullmatch(b)))  # m/s alone is a unit
                    up, end = walk(a, base + pa, near if of or near == "unit" and alone else "", False, wide)
                    sure.pop()
                    if loose and end == "unit" and not alone and b.strip() in known and b.strip() in UNDER and not (b.strip() in "sh" and re.search(r"(?<!N)m\s*$", a)):  # 20N/m: a mass, or meters
                        if not lean:
                            found.append((base + pb, base + pb + len(b), "maybe", "/" + b.strip()))
                        end = "" if lean == "own" else end
                    rate.append(_only.fullmatch(b) and (of or end == "unit" and any(x in (through | var) & UNDER and (
                        x in "sh" and re.fullmatch(r"[\s\d.,{}\\]*[kcdm]?m\s*", a) or elsewhere(x, base + i, base + f)) for x in re.findall("[A-Za-z]+", b))))
                    down, _ = walk(b, base + pb, "num" if of else "unit" if end == "unit" and (not every(letters) and not alien(b) and _only.fullmatch(b) if loose else by_two(a, b)) else "", True, wide)
                    rate.pop()
                    out.append(r"\frac{%s}{%s}" % (up, down))
                    i, near = f, "unit" if of else ""
                    continue
                if name == "Omega":
                    k, sub = index(j)
                    if not sub and (near or not loose):
                        put(i, j, "unit", "Ω")
                        i, near = j, "unit"
                        continue
                if name == "sigma" and index(j)[1] == "B":
                    k = index(j)[0]
                    put(i, k, "const", r"\sigma_B")
                    i, near = k, ""
                    continue
                if name in ("mu", "varepsilon", "epsilon"):
                    k, sub = index(j)
                    if sub == "0":
                        put(i, k, "const", r"\mu_0" if name == "mu" else r"\varepsilon_0")
                        i, near = k, ""
                        continue
                    if name == "mu" and near == "num":
                        r = re.compile(r"\s*([A-Za-z]+)").match(s, j)
                        u, n = unit_at("µ" + r.group(1), 0) if r else ("", 0)
                        if n > 1:
                            put(i, r.start(1) + n - 1, "unit", u)
                            i, near = r.start(1) + n - 1, "unit"
                            continue
                if name == "Delta":
                    m = re.compile(r"\s*(?:\\(?:text|mathrm)\{([A-Za-z])\}|([A-Za-z]))").match(s, j)
                    if m:
                        found.append((base + i, base + m.end(), "own", "Δ" + (m.group(1) or m.group(2))))
                        out.append(delta(m.group(1) or m.group(2)))
                        k, _ = index(m.end())
                        out.append(s[m.end():k])
                        i, near = k, ""
                        continue
                if name == "min" and (near or not loose and not _call.match(s, j)) or name == "sec" and near == "num":
                    put(i, j, "unit", name)
                    i, near = j, "unit"
                    continue
                out.append(s[i:j])
                i = j
                if name in ("cdot", "times"):
                    near = "unit" if near == "unit" and (not loose or below and apart or follows(s[j:])) else ""
                    out.append(" ")
                else:
                    near = "num" if name == "to" and not loose and r"\lim" not in tex else ""  # → kΩ, → g
                    k, sub = index(i)
                    if sub and name == "int":  # the lower limit is a formula
                        _, inside, a = group(s, i + 1)
                        out.append("_{%s}" % walk(inside, base + a, "")[0])
                        i = k
                    elif sub:
                        out.append(s[i:k])
                        i = k
                continue
            if ch == "^":
                e, inside, a = group(s, i + 1)
                ten = near == "num" and re.search(r"(?<!\d)10\s*$", "".join(out))
                out.append("^{%s}" % walk(inside, base + a, "")[0])
                i, near = e, near if near == "unit" or ten else ""
                continue
            if ch == "{":
                e = closing(s, i)
                if e is not None:
                    text, near = walk(s[i + 1:e], base + i + 1, near, below, wide)
                    out.append("{%s}" % text)
                    i = e + 1
                    continue
            if "\ue000" <= ch <= "\ue0ff":
                k, _ = index(i + 1)
                out.append(s[i:k])
                i, near = k, ""
                continue
            if ch.isalpha() and (ch.isascii() or ch in "µμΩΩ"):
                m = re.compile("[A-Za-zµμΩΩ]+").match(s, i)
                run = m.group(0).replace("μ", "µ").replace("Ω", "Ω")
                c = CALLED.match(s, i)
                word = c.group(0) if c else next((w for w in WORDS if run.startswith(w)), None)
                if word and word not in UNITS:
                    out.append(word)
                    i += len(word)
                    near = ""
                    continue
                k, sub = index(m.end())
                call = _call.match(s, m.end()) if len(run) == 1 and not loose and run != "t" else None
                if first == base + i and first is not None or call and (run in funcs or unit_at(run, 0, fold)[1] and run != "g" and not near and run not in names):
                    put(i, m.end(), "own", run)
                    i, near = m.end(), ""
                    continue
                last = len(run) - 1 if sub or s[m.end():m.end() + 1] == "'" else len(run)
                turn = base + m.end() - 2 in moves
                here = {x for a, b, x in gone if a <= base + i < b and (turn or not (any(rate) and x in UNDER))} if gone else ()
                if raw and last == len(run) > 1 and run[-2] == "d" and (turn or not near and run[-1].islower()):
                    last -= 2  # dx
                if loose and here and last == 1 and run[0] in here:
                    out.append(run)
                    i, near = m.end() if last == len(run) else m.end(), ""
                    continue
                j = 0
                # 2mgh with an m, a g and an h of one's own; ms and Nm stay units behind a number
                w = run[:last]
                mine_too = names and near and len(w) + (last < len(run)) > 1 and not (last == len(run) and (unit_at(w, 0, fold)[1] == len(w) or w in PAIRS)) and all(x in names or x in "gc" or x not in UNITS for x in w) and w[:1] in names | {"g"}
                # 2gh_1, 2g\\Delta h, 2g(…) and √(2g·5m): gravity. Grams end a product, and nobody takes their root.
                falls = near == "num" and run.startswith("g") and not (loose and "g" in known) and (run != "gK" and len(run) > 1 or re.compile(r"\\(?:text|mathrm)\{[A-Za-z]\}|\\Delta|(?:\\left)?\(").match(s, m.end()) or re.search(r"\\sqrt\s*\{(?:\\frac\s*\{)?\s*\d[\d.,{}]*(?:\s|\\ |\\cdot)*$", tex[:base + i]) or run == "g" and _drop.search(tex[:base + i]))
                over = re.compile(r"\s*/\s*([A-Za-z]+)").match(s, m.end())
                if loose and over and unit_at(over.group(1), 0)[1] == len(over.group(1)):
                    wide = wide or not every(run + over.group(1))
                if loose and near and last == 1 == len(run) and run in UNITS and named(run) and not wide:
                    way = lean or beside(tex, base + i, run)
                    wide = way == "unit"
                    if not way:
                        found.append((base + i, base + i + 1, "maybe", "/" * bool(re.search(r"/\s*$", tex[:base + i])) + run))
                if loose and run in funcs and _call.match(s, m.end()):  # F(x) where F is a function
                    out.append(run)
                    i, near = m.end(), ""
                    continue
                if loose and falls and run == "g":
                    put(i, i + 1, "const", "g")
                    i, near = i + 1, ""
                    continue
                if loose and not (near and measures(run, last, wide, s.startswith(r"\Omega", m.end()))):
                    # mgh, where m and h have a value and g is gravity
                    fall = "g" not in known and run[:last].count("g") == 1 and all(x == "g" or x in known for x in run[:last])
                    newton = -1 if known & {"G", "C"} else run[:last].find("GC")
                    for n, x in enumerate(run[:last]):
                        if n == newton:
                            put(i + n, i + n + 2, "const", "GC")
                        elif newton >= 0 and n == newton + 1:
                            pass
                        elif fall and x == "g" or light and x == "c" and "c" not in known:
                            put(i + n, i + n + 1, "const", x)
                        else:
                            out.append(x)
                    j, near = last, ""
                while j < last:
                    # kΩ is a letter and a command
                    if last - j == 1 and near == "num" and run[j] + "Ω" in UNITS and s.startswith(r"\Omega", m.end()):
                        put(i + j, m.end() + 6, "unit", run[j] + "Ω")
                        k, near = m.end() + 6, "unit"
                        break
                    u, n = unit_at(run[:last], j, fold)
                    if run[j] in here and n < 2 or run[j] in names and (run[j] in var and n < 2 and not s.startswith("/", m.end()) and not (any(rate) and run[j] in UNDER) or mine_too or not near and (n < 2 or n < last - j or all(x in names or x == "g" and run[j] in "mM" and not below for x in run[j:j + n]))):
                        put(i + j, i + j + 1, "own", run[j])
                        j, near = j + 1, ""
                    elif run.startswith("GC", j) and last - j >= 2:
                        put(i + j, i + j + 2, "const", "GC")
                        j, near = j + 2, ""
                    elif u == "g" and (falls and j == 0 or not (near == "num" or many)):
                        put(i + j, i + j + 1, "own" if "g" in names else "const", "g")  # on the Moon g := 1,62 m/s²
                        j, near = j + 1, ""
                    elif u == "t" and (near != "num" or time):
                        out.append(run[j])
                        j, near = j + 1, ""
                    elif u in ("kt", "Mt", "Gt") and (not near or time):  # k·t, not kilotonnes
                        out.append(run[j])
                        j, near = j + 1, ""
                    elif u:
                        if n == 1 and u in names:
                            found.append((base + i + j, base + i + j + 1, "both", u))
                        # V alone, with no number that makes it volts, also in Vt
                        elif n == 1 and (len(run) == 1 or j == 0 and all(x in here or x in names or x == "t" and time for x in run[1:])) and not loose and not near and not below and not any(sure) and (not _decided.search(s[:i]) or any(tex[a:base + i].strip(" \\,") == "" for a, b, _ in gone if a <= base + i)):
                            found.append((base + i, base + i + 1, "guess", u))
                        put(i + j, i + j + n, "unit", u)
                        j, near = j + n, "unit"
                    elif run[j] == "c":
                        put(i + j, i + j + 1, "const", "c")
                        j, near = j + 1, ""
                    else:
                        out.append(run[j])
                        j, near = j + 1, ""
                if last < len(run):
                    name = run[last:] + "_" + sub if sub else ""
                    if name in CONSTANTS:
                        put(i + last, k, "const", name)
                    else:
                        out.append(s[i + last:k] if sub else "d" + mine(run[-1]) if run[-1] in here and last == len(run) - 2 else mine(run[last:]))  # V' is never a volt
                    near = ""
                i = k
                continue
            out.append(ch)
            i += 1
            if ch in ")]" and _sum.search(s[:i]):  # (273.15 + 20) K, (3; 4) N, (2.0 ± 0.1) m
                near = "num"
                continue
            near = "unit" if near == "unit" and (ch in "/·*" or ch == "(" and re.search(r"/\s*(?:\\left)?$", s[:i - 1])) else ""
        return "".join(out), near

    def follows(rest):
        """5 N·cm² and 5 N·m in an answer where none of these letters has a value"""
        w = _next.match(rest)
        w = w.group(1) if w else ""
        if not w or any(x in known or x in through for x in w):
            return False
        was = next((x[3] for x in reversed(found) if x[2] == "unit"), "")
        return unit_at(w, 0)[1] == len(w) and w != "g" and (len(w) > 1 or was in LINKED.get(w, ()))

    def measures(run, last, wide, ohm):
        """in an answer: are these letters behind a number a unit"""
        w = run[:last]
        u, n = unit_at(w, 0, fold)
        if ohm and w + "Ω" in UNITS:
            return True
        if not w or n != len(w) and w not in PAIRS:
            return False
        return wide or len(w) > 1 and w not in PAIRS or not named(w)

    line = walk(tex, 0, "")[0]
    return line, sorted(found)


_sum = re.compile(r"[(\[](?:[\d.,;{}+\s-]|i(?![a-z])|\\(?:cdot|pm|right|left|[ ,]|vec\{[ijk]\}))*\d(?:[\d\s}i]|\\right|\\vec\{[ijk]\})*[)\]]$")
_AMOUNT = re.compile(r"(-?)\s*(?:\\frac\{\s*(-?)(\d[\d{},.]*)([^{}\d]*(?:\^\{?\d\}?)?)\}\{([^{}]*(?:\^\{\d\})?)\}|(\d[\d{},.]*(?:\s*\\cdot\s*10\^(?:\{-?\d+\}|\d))?)(.*))", re.S)


def single(tex):
    """5 m/s or -3·10^4 J and nothing else -> (the number as it is written, its unit as it is written well), or None"""
    tex = re.sub(r"\\(?:text|mathrm)\{([^{}]*)\}", lambda m: re.sub(r"\bmin\b", r"\\min ", m.group(1)), tex)
    tex = tex.replace("·", r"\cdot ").replace("²", "^2").replace("³", "^3").strip(" ~").removesuffix("\\").strip()
    m = re.fullmatch(r"(-?\d[\d{},.]*)\s*(?:°|\^\s*\{?\s*\\circ\s*\}?)", tex)
    if m:
        return m.group(1) + r"^{\circ}", ""
    m = _AMOUNT.fullmatch(tex)
    if not m:
        return None
    number, unit = (m[1] or m[2] or "") + (m[3] or m[6]), m[7] or ""
    if m[3]:
        unit = r"\frac{%s}{%s}" % (m[4].strip(), m[5].strip())
    unit = re.sub(r"^(?:\s|~|\\[ ,;:!])+", "", unit)
    if not unit:
        return number, ""
    plain = re.sub(r"\^\s*(?:\{-?\d+\}|\d)", "", re.sub(r"\\[dt]?frac|[{}]", " ", unit))
    if re.search(r"[\d+=-]", plain) or not _only.fullmatch(plain) or not any(kind == "unit" for *_, kind, _ in scan("1" + unit, known=set())[1]):
        return None
    m = re.fullmatch(r"([^/]+)/([^/]+)", unit)
    return number, r"\frac{%s}{%s}" % (m[1].strip(), re.sub(r"^\(|\)$|^\\left\(|\\right\)$", "", m[2].strip()).strip()) if m else unit


def unit_text(word):
    """is this word of \\text{…} made of units only: km/h, J/(kg·K)"""
    rest = re.sub(r"\^?-?\d|[²³·/()\s^-]", " ", word)
    for w in rest.split():
        j = 0
        while j < len(w):
            u, n = unit_at(w, j)
            if not u:
                return False
            j += n
    return bool(rest.split())


# ---------------------------------------------------------------- a value and the unit it is written with
SHOWN = [(n, UNITS[n][1]) for n in ("N", "J", "W", "Pa", "V", "Ω", "F", "T", "Wb", "H", "C")]
OTHERS = [  # what a result can be turned into, by its powers
    ("m/s", "km/h"), ("m/s^2", "N/kg"), ("m", "km", "cm", "mm"), ("s", "min", "h", "ms"), ("kg", "g", "t"), ("J", "kJ", "kWh", "eV"), ("N", "kN"), ("W", "kW", "MW"), ("Pa", "kPa", "bar"),
    ("m^3", "l", "cm^3"), ("m^2", "cm^2"), ("kg/m^3", "g/cm^3"), ("A", "mA"), ("V", "mV", "kV"), ("Ω", "kΩ"), ("C", "µC"), ("Hz", "kHz", "MHz"),
]


class Unit:
    """a unit as it is written: [(name, power)]"""

    def __init__(self, parts):
        self.parts = [(n, k) for n, k in parts if k]
        self.factor = S.One
        powers = [0] * 6
        for n, k in self.parts:
            f, d = UNITS["K" if n == CELSIUS else n]
            self.factor *= f ** k
            powers = [p + k * q for p, q in zip(powers, d)]
        self.powers = tuple(powers)
        self.celsius = self.parts == [(CELSIUS, 1)]

    def text(self):
        one = lambda n, k: n + ("^%d" % k if k != 1 else "")
        up = "·".join(one(n, k) for n, k in self.parts if k > 0)
        down = [one(n, -k) for n, k in self.parts if k < 0]
        return (up or "1") + ("/" + down[0] if len(down) == 1 else "/(%s)" % "·".join(down) if down else "")

    def tex(self):
        name = lambda n: {CELSIUS: r"^{\circ}C"}.get(n, n.replace("µ", r"\mu ").replace("Ω", r"\Omega ").replace("min", r"\min "))
        one = lambda n, k: name(n) + ("^{%d}" % k if k != 1 else "")
        up = r"\cdot ".join(one(n, k) for n, k in self.parts if k > 0)
        down = r"\cdot ".join(one(n, -k) for n, k in self.parts if k < 0)
        return r"\frac{%s}{%s}" % (up or "1", down) if down else up


def written(text):
    """'km/h' -> Unit, or None"""
    if text == CELSIUS:
        return Unit([(CELSIUS, 1)])
    parts = []
    for k, side in enumerate(text.replace("(", "").replace(")", "").split("/", 1)):
        for w in side.split("·"):
            m = re.fullmatch(r"([A-Za-zµΩ]+|1)(?:\^(\d))?", w)
            if not m or (m.group(1) != "1" and m.group(1) not in UNITS):
                return None
            if m.group(1) != "1":
                parts.append((m.group(1), int(m.group(2) or 1) * (-1 if k else 1)))
    return Unit(parts)


def best(powers, typed):
    """the unit a result is written with: the one that was typed (km and h give km/h), else the one of the SI"""
    if not any(powers):
        return Unit([])
    names = [n for n in dict.fromkeys(typed) if n != CELSIUS]
    if "rad" in names:
        names.remove("rad")
        if powers == UNITS["Hz"][1]:  # 5 rad/s · 2 is no frequency
            return Unit([("rad", 1), (next((n for n in names if UNITS[n][1] == UNITS["s"][1]), "s"), -1)])
    # 2 Mkm + 5 km is in kilometers, 1 km + 200 m in meters
    alike = [n for n in names if n in UNITS and UNITS[n][1] == powers]
    if len(alike) > 1 and len(alike) == len(names):
        return Unit([(next((n for n in alike if UNITS[n][0] == 1), min(alike, key=lambda n: UNITS[n][0])), 1)])
    # 27.5 min · 80 km/h: the times are gone from the result, and the kilometers stay
    small = [n for n in names if n in UNITS and sum(map(bool, UNITS[n][1])) == 1]
    left = [n for n in small if any(p and q for p, q in zip(powers, UNITS[n][1]))]
    if not any(UNITS[n][0] == 1 for n in small if n not in left) and len(small) == len(names) and sum(map(bool, powers)) == 1 and len(left) == 1 and [k for k in powers if k] == [k for k in UNITS[left[0]][1] if k]:
        return Unit([(left[0], 1)])
    # 72 km/h : 10 s has two units of time: then all of it goes in those of the SI
    if any(len([n for n in names if n in UNITS and UNITS[n][1][k]]) > 1 for k in range(6)) and all(sum(map(bool, UNITS[n][1])) == 1 for n in names):
        names = []
    same = [n for n in names if UNITS[n][1] == powers]
    if len(same) == 1:
        return Unit([(same[0], 1)])
    # of one kind only: a length, a time, and a liter, which is a length three times
    # 1/R in 1/Ω
    turned = [n for n in names if [-x for x in UNITS[n][1]] == list(powers)]
    if len(turned) == 1 and sum(map(bool, powers)) > 1:
        return Unit([(turned[0], -1)])
    base = lambda n: sum(map(bool, UNITS[n][1])) == 1 and sum(UNITS[n][1]) > 0
    plain = [(n, 1) for n, k in SHOWN if k == powers] or list(zip(BASE, powers))
    # a specific heat in J/(kg·K), an impulse in N·s: what was typed says it shorter than the base units
    if powers == CONSTANTS["g"][1] + (0,) * 3 and not any(base(n) and n not in ("kg", "m", "s") for n in names):
        return Unit([("m", 1), ("s", -2)])  # F/m is an acceleration: N/kg says the same and nobody expects it
    if not (len(plain) == 1 and plain[0][0] not in BASE):
        wide = [n for n in names if n in UNITS][:6]
        short = None
        for size in (1, 2, 3):
            for some in itertools.combinations(wide, size):
                if all(base(n) or sum(map(bool, UNITS[n][1])) < 2 for n in some) or len({UNITS[n][1] for n in some}) < size:
                    continue
                for ks in itertools.product((1, -1, 2, -2), repeat=size):
                    cost = sum(map(abs, ks))
                    if cost < (short[0] if short else sum(map(abs, powers))) and all(sum(k * UNITS[n][1][d] for n, k in zip(some, ks)) == p for d, p in enumerate(powers)):
                        short = cost, list(zip(some, ks))
        if short:
            return Unit(sorted(short[1], key=lambda x: base(x[0])))
    if not all(base(n) for n in names) or len(plain) == 1 and plain[0][0] not in BASE:
        return Unit(plain)
    parts = []
    for k, (si, p) in enumerate(zip(BASE, powers)):
        of = [n for n in names if UNITS[n][1][k]]
        q = UNITS[of[0]][1][k] if len(of) == 1 else 0
        parts.append((of[0], p // q) if q and p % q == 0 else (si, p))
    return Unit(parts)


def others(powers, now, temperature=False):
    if temperature:
        return [CELSIUS, "K"]
    if "rad" in now.text():
        return []
    for names in OTHERS:
        if written(names[0]).powers == powers:
            return list(dict.fromkeys([now.text(), *names]))
    return []


def powers_of(e):
    """the powers of the base units in a value, read off how it is built, or None: a sum has to have the same in every term"""
    none = (S.Zero,) * len(BASE)
    if e.is_Symbol:
        return tuple(S(int(str(e) == x)) for x in BASE.values()) if str(e) in BASE.values() else None
    if not e.free_symbols:
        return none
    if isinstance(e, sp.Add):
        found = {powers_of(x) for x in e.args}
        return found.pop() if len(found) == 1 else None
    if isinstance(e, sp.Mul):
        parts = [powers_of(x) for x in e.args]
        return None if None in parts else tuple(map(sum, zip(*parts)))
    if isinstance(e, sp.Pow):
        base, up = powers_of(e.base), powers_of(e.exp)
        if base is None or up != none:
            return None
        return tuple(x * e.exp for x in base) if e.exp.is_Rational else none if base == none else None
    if isinstance(e, sp.Abs):
        return powers_of(e.args[0])
    return none if isinstance(e, sp.Function) and all(powers_of(x) == none for x in e.args) else None


def apart(e):
    """ln(5.2 s) − ln(3.3 s) as ln 5.2 − ln 3.3: without its units SymPy never raises 5.2 to the power in front of it"""
    marks = [sp.Symbol(x, real=True) for x in BASE.values()]

    def one(x):
        number, rest = x.as_independent(*marks, as_Add=False)
        powers = rest.as_powers_dict()
        return sp.log(number) + sum((k * sp.log(b) for b, k in powers.items() if b != 1), S.Zero) if number.is_positive and all(b in marks or b == 1 for b in powers) else sp.log(x)
    return sp.expand_mul(e.replace(sp.log, one)) if any(x.has(*marks) for x in e.atoms(sp.log)) else e


def measured(e):
    """measured_as, but a sum whose powers can be read off needs nothing of SymPy, which takes seconds for one with cosines
    or does not see that its terms are of one kind: the number is then what is left when every unit is 1"""
    if e.has(sp.log):
        e = apart(e)
        powers = powers_of(e)
        if powers and all(x.is_Integer for x in powers):
            return e.subs({sp.Symbol(x, real=True): 1 for x in BASE.values()}), tuple(map(int, powers)), False
    m = measured_as(e) if e.has(sp.Symbol(ZERO, real=True)) or not isinstance(sp.powdenest(e), sp.Add) else None
    if m is not None or e.has(sp.Symbol(ZERO, real=True)):
        return m
    powers = powers_of(e)
    if powers is None or any(not x.is_Integer for x in powers):
        return m or measured_as(e)
    number = e.subs({sp.Symbol(x, real=True): 1 for x in BASE.values()})
    return number, tuple(map(int, powers)), False


def measured_as(e):
    """a value with units -> (its number, the powers of the base units, is it a temperature on the scale), or None when the
    units do not fit together"""
    pos = {x: sp.Symbol(x, positive=True) for x in LETTERS}
    was, e = e, sp.expand(e.subs({sp.Symbol(x, real=True): p for x, p in pos.items()}))
    if e == 0 and isinstance(was, sp.Add):  # √(2as) − v_0 is 0 m/s
        first = measured_as(was.args[0])
        return first if first in (None, "scale") else (e, *first[1:])
    zero, kelvin = pos[ZERO], pos[BASE["K"]]
    place = False
    if e.has(zero):
        # twice 20 °C, or its square, is no temperature: only what is on the scale once
        if not e.is_polynomial(zero) or sp.degree(e, zero) != 1 or sp.simplify(e.coeff(zero, 1) - ZERO_C * kelvin) != 0:
            return "scale"
        e, place = e.subs(zero, 1), True
    e = sp.powdenest(e)
    if isinstance(e, sp.Add):
        one = sp.factor_terms(sp.simplify(e))
        # 5 s · ln 3 − 5 s · ln 2 is not the logarithm of a number to the power of seconds
        e = sp.factor_terms(e) if any(x.has(*pos.values()) for x in one.atoms(sp.log)) else one
    marks = [pos[x] for x in BASE.values()]
    number, rest = e.as_independent(*marks, as_Add=False)
    powers = rest.as_powers_dict()
    if any(b not in marks and b != 1 for b in powers) or any(not k.is_Integer for b, k in powers.items() if b != 1) or number.has(*marks):
        return None
    return number, tuple(int(powers.get(m, 0)) for m in marks), place
