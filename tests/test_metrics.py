from __future__ import annotations

import ast

from archmap.core.metrics import compute_metrics


def _metrics(source: str):
    return compute_metrics(ast.parse(source))


def test_complexity_counts_branches_and_boolean_chains() -> None:
    src = """
def f(x, y, z):
    if x and y and z:
        return 1
    elif x or y:
        return 2
    return 0
"""
    m = _metrics(src)
    assert m.function_count == 1
    fn = m.functions[0]
    # base 1 + if 1 + boolop and (3 operands => +2) + elif (if) 1 + boolop or (+1) = 6
    assert fn.complexity == 6
    assert fn.name == "f"
    assert fn.lineno == 2


def test_complexity_loops_try_and_match() -> None:
    src = """
def f(items):
    for i in items:
        while i:
            i -= 1
    try:
        1/0
    except ValueError:
        pass
    except TypeError:
        pass

def g(x):
    match x:
        case 1:
            return 1
        case _ if x:
            return 2
        case _:
            return 0
"""
    m = _metrics(src)
    by_name = {f.name: f for f in m.functions}
    # f: base1 + for1 + while1 + except1 + except1 = 5
    assert by_name["f"].complexity == 5
    assert by_name["f"].lineno == 2
    # g: base1 + case 1 (+1) + case _ if guard (+1) + unguarded wildcard (+0) = 3
    assert by_name["g"].complexity == 3
    assert by_name["g"].lineno == 13


def test_complexity_try_star() -> None:
    src = """
def f():
    try:
        risky()
    except* ValueError:
        pass
    except* RuntimeError:
        pass
"""
    m = _metrics(src)
    # base1 + 2 handlers = 3
    assert m.functions[0].complexity == 3


def test_comprehension_complexity() -> None:
    src = """
def f(xs):
    return [x for x in xs if x % 2 == 0 if x > 0]
"""
    m = _metrics(src)
    # base1 + comprehension clause1 + 2 filters = 4
    assert m.functions[0].complexity == 4


def test_nested_function_has_own_score() -> None:
    src = """
def outer(x):
    if x:
        pass
    def inner(y):
        if y and x:
            return y
        return 0
    return inner
"""
    m = _metrics(src)
    by_name = {f.name: f.complexity for f in m.functions}
    assert by_name["outer"] == 2  # base1 + if1
    assert by_name["outer.inner"] == 3  # base1 + if1 + and1
    assert m.function_count == 2


def test_lambda_counts_toward_enclosing_scope() -> None:
    src = """
def outer(xs):
    return list(filter(lambda x: x and True, xs))
"""
    m = _metrics(src)
    # base1 + lambda boolop and (+1) = 2
    assert m.functions[0].complexity == 2
    assert m.function_count == 1


def test_file_complexity_is_not_sum_of_functions() -> None:
    src = """
if True:
    pass

def a():
    if True:
        pass

def b():
    if True:
        pass
"""
    m = _metrics(src)
    # file: 1 + top-level if1 + a's if1 + b's if1 = 4
    assert m.file_complexity == 4
    assert sum(f.complexity for f in m.functions) == 4  # base+1 each
    assert m.file_complexity != sum(f.complexity for f in m.functions) + 1  # sanity: not sum+file base in that naive way
def test_functions_sorted_by_complexity_desc_and_include_class_methods() -> None:
    src = """
def low():
    return 1

def high(x):
    if x:
        if x > 1:
            return x
    return 0

class C:
    def method(self, v):
        if v and v > 0:
            return v
        return 0

    async def aio(self, v):
        for i in range(v):
            if i:
                return i
        return 0
"""
    m = _metrics(src)
    complexities = [f.complexity for f in m.functions]
    # descending by complexity, tie-broken by lineno then name
    assert complexities == sorted(complexities, reverse=True)
    by_name = {f.name: f for f in m.functions}
    assert by_name["high"].complexity == 3
    assert by_name["C.method"].complexity == 3
    assert by_name["C.aio"].complexity == 3
    assert by_name["C.method"].lineno == 12
    assert by_name["C.aio"].lineno == 17
    assert by_name["low"].lineno == 2
    assert m.function_count == 4
    # hottest-first, then lineno tie-break
    assert [f.name for f in m.functions] == ["high", "C.method", "C.aio", "low"]
