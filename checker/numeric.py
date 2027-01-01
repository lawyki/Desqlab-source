"""Only a formula made of SymPy's own functions is ever turned into a Python function (lambdify).

SymPy's manual says that lambdify is not for formulas of strangers, and here every formula is one. So this stands in front
of it, also where SymPy calls it by itself: a formula with anything else in it has no value."""
import sys

import sympy as sp
from sympy.core.function import AppliedUndef

_make = sys.modules["sympy.utilities.lambdify"].lambdify


class Unknown(ValueError):
    """something in the formula is nothing SymPy knows, so it has no value"""


def _inside(e, out):
    if isinstance(e, (sp.Basic, sp.MatrixBase)):
        out.append(e)
    elif isinstance(e, (list, tuple)):
        for x in e:
            _inside(x, out)
    elif not isinstance(e, (int, float, complex)):  # never a text
        raise Unknown("no formula")
    return out


def check(args, expr):
    """raises Unknown unless every part of expr is SymPy's own and every free letter is one of args"""
    letters = set().union(*(a.free_symbols for a in _inside(args, [])))
    for e in _inside(expr, []):
        if e.free_symbols - letters:
            raise Unknown("a letter without a value")
        for part in sp.preorder_traversal(e):
            if isinstance(part, AppliedUndef) or not str(type(part).__module__).startswith("sympy."):
                raise Unknown("a function without a meaning")
            if isinstance(part, sp.Symbol) and part not in letters and not part.name.isidentifier():
                raise Unknown("a letter without a value")


def lambdify(args, expr, *more, **named):
    check(args, expr)
    return _make(args, expr, *more, **named)


def guard():
    """SymPy's modules each hold a copy of the name; one that is loaded later takes it from the first"""
    for name, module in list(sys.modules.items()):
        if name.split(".")[0] == "sympy" and getattr(module, "lambdify", None) is _make:
            module.lambdify = lambdify


guard()
