"""Statistics in a line of the calculator: mean, median, the two deviations, ways to choose, normal and binomial.

Each gives one value, so it can stand inside a longer line. Values may have units. What is worked out for a table of
numbers is in public/stats.js; both take the same quartiles and name the same two deviations."""

import functools
import re

import mpmath
import sympy as sp

import units as un

oo = sp.oo
# name -> how many parts it takes: (least, most); None for a list
NAMES = {
    "mean": None, "median": None, "stdev": None, "stdevp": None, "nCr": (2, 2), "nPr": (2, 2),
    "normCdf": (2, 4), "invNorm": (1, 3), "binomPdf": (3, 3), "binomCdf": (3, 4),
    "gcd": (2, 9), "lcm": (2, 9), "mod": (2, 2), "round": (1, 2), "floor": (1, 1), "ceil": (1, 1),
}
WHOLE = ("gcd", "lcm", "mod", "nCr", "nPr")  # their numbers are whole: a comma separates
SHOWN = {
    "mean": "mean(2; 3; 7)", "median": "median(2; 3; 7)", "stdev": "stdev(2; 3; 7)", "stdevp": "stdevp(2; 3; 7)", "nCr": "nCr(n; k)", "nPr": "nPr(n; k)",
    "normCdf": "normCdf(from; to; μ; σ)", "invNorm": "invNorm(share below; μ; σ)", "binomPdf": "binomPdf(n; p; k)", "binomCdf": "binomCdf(n; p; from; to)",
    "gcd": "gcd(12; 18)", "lcm": "lcm(4; 6)", "mod": "mod(17; 5)", "round": "round(3.146; 2)", "floor": "floor(3.7)", "ceil": "ceil(3.2)",
}
MANY = 1_000_000

# units are amounts above 0, or nothing with them could be put in order
_real = {sp.Symbol(x, real=True): sp.Symbol(x, positive=True) for x in un.LETTERS}
_back = {b: a for a, b in _real.items()}
_zero = _real[sp.Symbol(un.ZERO, real=True)]
# P(X = 3) = … names what is worked out behind it
_label = re.compile(r"\s*P\s*(?:\\left)?\((?:[^()]*(?<![\\A-Za-z])[A-Z][^()]*)\)\s*=(?=.*\S)", re.S)
_relation = re.compile(r"[=<>≤≥]|\\(?:le|ge|leq|geq|lt|gt)(?![A-Za-z])")


def unnamed(tex):
    m = _label.match(tex)
    return tex[m.end():] if m and _relation.search(m.group(0)[:-1]) else tex

# as it is typed: a bare word counts only with its bracket, for m·e·a·n is also a product
_names = "|".join(sorted(NAMES, key=len, reverse=True))
CALL = re.compile(r"(?:\\operatorname\s*\{\s*(%s)\s*\}|\\?(%s))(?=((?:\s|~|\\ )*(?:\\left)?(?:\s)*\())" % (_names, _names), re.I)
_exact = {n.lower(): n for n in NAMES}


def name_of(m):
    return _exact[(m.group(1) or m.group(2)).lower()]


def end_of(tex, i):
    """where the bracket that was opened before i closes"""
    depth = 0
    for k in range(i, len(tex)):
        if tex[k] == "(":
            depth += 1
        elif tex[k] == ")":
            if not depth:
                return k
            depth -= 1
    return len(tex)


def separated(tex, wrong):
    """The line with a semicolon wherever a comma in the brackets of these functions separates. wrong: the error to raise."""
    out, at = [], 0
    while True:
        m = CALL.search(tex, at)
        if not m:
            return "".join(out) + tex[at:]
        a = m.end() + len(m.group(3))
        b = end_of(tex, a)
        name = name_of(m)
        out.append("%s\\operatorname{%s}%s%s" % (tex[at:m.start()], name, m.group(3), commas(name, separated(tex[a:b], wrong), wrong)))
        at = b


_between = r"(?:\{,\}|(?<!\{),(?!\}))"
_chain = re.compile(r"\d%s\d+%s\d" % (_between, _between))
_point = re.compile(r"\d\.\d")
_decimal = re.compile(r"(?<=\d)%s(?=\d)" % _between)
_loose = re.compile(r"(?<!\d)%s|%s(?!\d)" % (_between, _between))


def commas(name, s, wrong):
    """1,5 is a number and 1,2,3 are three. What can be both is asked about, never guessed."""
    if _chain.search(s) or _point.search(s):
        return re.sub(_between, ";", s)
    s = _loose.sub(";", s)
    if ";" in s or not _decimal.search(s):
        return s
    if name in WHOLE:  # nCr(10,3)
        return _decimal.sub(";", s)
    if name not in ("invNorm", "floor", "ceil"):
        raise wrong("Put a semicolon between the numbers: %s." % SHOWN[name])
    return s


def decimal_comma(text):
    """is there a number with a decimal comma: 1,5 but not nCr(10,3)"""
    try:
        text = separated(text, ValueError)
    except ValueError:
        pass
    return bool(re.search(r"\d(?:\{,\}|,)\d", text))


def work(name, args, facts, wrong):
    """args: the values in the brackets, each a value or a list of them; facts: see Reader in calc.py"""
    most = NAMES[name]
    args = [[x.subs(_real) for x in a] if isinstance(a, list) else a.subs(_real) for a in args]
    if most is None:
        return of_list(name, args, wrong).subs(_back)
    if not most[0] <= len(args) <= most[1] or any(isinstance(a, list) for a in args):
        raise wrong("Write it as %s." % SHOWN[name])
    if name in ("gcd", "lcm", "mod", "round", "floor", "ceil"):
        return in_wholes(name, args, facts, wrong)
    if name in ("nCr", "nPr"):
        n, k = args
        if n.is_number and k.is_number and not (n.is_Integer and k.is_Integer and n >= 0 and k >= 0):
            raise wrong("%s needs whole numbers, 0 or more." % name)
        if n.is_Integer and k.is_Integer and k > n:
            return sp.S.Zero
        # a product of k parts is written out, whatever n is
        if n.is_number and n > 2000 or k.is_number and k > (2000 if n.is_number else 60 if name == "nPr" else 500):
            raise wrong("This number is too long to write out.")
        return sp.binomial(n, k) if name == "nCr" else sp.ff(n, k)
    facts["numeric"] = facts["chance"] = True
    with mpmath.workdps(30):
        v = normal(name, args, wrong) if "orm" in name else binomial(name, args, wrong)
        return v.subs(_back) if isinstance(v, sp.Basic) else sp.Float(v, 15)


def in_wholes(name, args, facts, wrong):
    if name in ("gcd", "lcm") and any(a.free_symbols for a in args) and all(a.is_polynomial() and not a.free_symbols & set(_back) for a in args):
        return sp.factor(functools.reduce(sp.gcd if name == "gcd" else sp.lcm, args))
    if any(a.free_symbols & set(_back) for a in args):
        raise wrong("%s takes a number without a unit." % name)
    if any(a.free_symbols for a in args):
        raise wrong("%s needs numbers. Give the letters values first." % name)
    if any(a.is_real is not True for a in args):
        raise wrong("Write it as %s." % SHOWN[name])
    if name in ("gcd", "lcm"):
        if not all(a.is_Integer for a in args):
            raise wrong("%s needs whole numbers." % name)
        return functools.reduce(sp.gcd if name == "gcd" else sp.lcm, args)
    if name == "mod":
        a, n = args
        if n == 0:
            raise wrong("You can’t divide by zero.")
        return sp.expand(a - n * sp.floor(a / n))  # −7 mod 3 is 2
    if name != "round":
        return (sp.floor if name == "floor" else sp.ceiling)(args[0])
    places = args[1] if len(args) > 1 else sp.S.Zero
    if not places.is_Integer or abs(places) > 15:
        raise wrong("The number of decimals has to be a whole number, at most 15.")
    ten = sp.Integer(10) ** places
    x = args[0] * ten
    facts["decimal"] = True
    return sp.sign(x) * sp.floor(abs(x) + sp.Rational(1, 2)) / ten  # 2.5 is 3, as at school


def of_list(name, args, wrong):
    lists = [a for a in args if isinstance(a, list)]
    if lists and (len(lists) != len(args) or len(args) > 2):
        raise wrong("Write the values in one pair of brackets, and how many of each in another.")
    xs = lists[0] if lists else args
    many = lists[1] if len(lists) == 2 else [sp.Integer(1)] * len(xs)
    if len(many) != len(xs):
        raise wrong("There are not as many counts as values.")
    if any(not (f.is_Integer and f >= 0) for f in many):
        raise wrong("The counts have to be whole numbers, 0 or more.")
    n = sum(many)
    if n == 0 or not xs:
        raise wrong("These brackets are empty.")
    if len(args) == 1 and not lists and name != "stdev":
        raise wrong("Put a semicolon between the numbers: %s." % SHOWN[name])
    middle = sum((x * f for x, f in zip(xs, many)), sp.S.Zero) / n
    if name == "mean":
        return sp.expand(middle)
    if name == "median":
        row = sorted(zip(apart(xs, wrong)[0], xs, many), key=lambda p: p[0])

        def nth(k):
            for _, x, f in row:
                k -= f
                if k < 0:
                    return x

        return sp.expand((nth((int(n) - 1) // 2) + nth(int(n) // 2)) / 2)
    if name == "stdev" and n < 2:
        raise wrong("The deviation s needs at least two numbers.")
    nums, unit = apart(xs, wrong)
    m = sum(x * f for x, f in zip(nums, many)) / n
    total = sum(f * (x - m) ** 2 for x, f in zip(nums, many))
    return sp.sqrt(sp.simplify(total / (n - 1 if name == "stdev" else n))) * unit


def apart(xs, wrong):
    """The numbers without the unit they share. A letter without a value has no place in a row of numbers."""
    unit, nums = None, []
    for x in xs:
        x = sp.expand(x.subs(_zero, 1))
        c, rest = x.as_independent(*x.free_symbols, as_Add=False)
        if x != 0:
            if rest.is_positive is not True or not (c.is_number and c.is_real) or unit is not None and rest != unit:
                raise wrong("These can’t be put in order: they are not numbers of the same unit.")
            unit = rest
        nums.append(c if x != 0 else sp.S.Zero)
    return nums, unit if unit is not None else sp.S.One


def number(x, wrong, name):
    if x in (oo, -oo):
        return mpmath.inf if x == oo else -mpmath.inf
    if x.free_symbols:
        x = sp.simplify(x)
    if not x.is_number or x.is_real is not True:
        raise wrong("Write it as %s." % SHOWN[name])
    return mpmath.mpf(sp.Float(sp.N(x, 30), 30)._mpf_)


def normal(name, args, wrong):
    first = args[:2] if name == "normCdf" else args[:1]
    given = args[len(first):]
    mu, sd = (given + [sp.S.Zero, sp.S.One][len(given):])[:2]
    if len(given) == 1:
        raise wrong("Write it as %s." % SHOWN[name])
    sd = sp.expand(sd).subs(_zero, 0)  # a deviation of 2 °C is a difference
    if sd.is_positive is not True:
        raise wrong("The deviation σ has to be larger than 0.")
    if name == "invNorm":
        p = number(args[0], wrong, name)
        if not 0 < p < 1:
            raise wrong("The share has to be between 0 and 1.")
        near = -mpmath.sqrt(2) * mpmath.erfinv(1 - 2 * p) if p > 1e-6 else quantile(p)
        return sp.expand(mu + sd * sp.Float(near, 25)) if (mu.free_symbols or sd.free_symbols) else number(mu, wrong, name) + number(sd, wrong, name) * near
    a, b = (number(x if x in (oo, -oo) else sp.expand((x - mu) / sd), wrong, name) for x in first)
    if a > b:
        raise wrong("The first edge has to be smaller than the second.")
    if a > 0:  # from the tail, or a small share is lost under the ones
        a, b = -b, -a
    return mpmath.ncdf(b) - mpmath.ncdf(a)


def quantile(p):
    lo, hi = mpmath.mpf(-1000), mpmath.mpf(0)
    for _ in range(120):
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if mpmath.ncdf(mid) < p else (lo, mid)
    return lo


def binomial(name, args, wrong):
    n, p, *ks = args
    if not (n.is_Integer and 0 <= n <= MANY):
        raise wrong("The number of trials has to be a whole number from 0 to 1 000 000.")
    n, p = int(n), number(p, wrong, name)
    if not 0 <= p <= 1:
        raise wrong("The probability has to be from 0 to 1.")
    if any(k not in (oo, -oo) and not k.is_Integer for k in ks):
        raise wrong("The number of successes has to be a whole number.")
    ks = [n if k == oo else -1 if k == -oo else int(k) for k in ks]
    a, b = (ks[0], ks[0]) if name == "binomPdf" else (0, ks[0]) if len(ks) == 1 else ks
    if a > b:
        raise wrong("The first edge has to be smaller than the second.")
    a, b = max(a, 0), min(b, n)
    if a > b:
        return sp.Float(0)
    if p in (0, 1):
        return sp.Float(1 if a <= p * n <= b else 0)
    # from the most likely place outwards, until nothing is added
    k = min(max(int(mpmath.floor((n + 1) * p)), a), b)
    lg = mpmath.loggamma
    top = mpmath.exp(lg(n + 1) - lg(k + 1) - lg(n - k + 1) + k * mpmath.log(p) + (n - k) * mpmath.log1p(-p))
    odds, total = float(p / (1 - p)) if p < 1 else 0, 1.0
    for way, edge in ((1, b), (-1, a)):
        x, j = 1.0, k
        while j != edge and x > 1e-18 * total:
            x *= (n - j) / (j + 1) * odds if way > 0 else j / (n - j + 1) / odds
            j += way
            total += x
    return min(top * total, mpmath.mpf(1))
