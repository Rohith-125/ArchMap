from __future__ import annotations

import ast
from dataclasses import dataclass, field

from archmap.core.models import FunctionMetric, RawImport


@dataclass
class ModuleMetrics:
    function_count: int = 0
    file_complexity: int = 1
    functions: list[FunctionMetric] = field(default_factory=list)


def _boolop_complexity(node: ast.BoolOp) -> int:
    # operands - 1 for the chain (e.g., a and b -> +1, a and b and c -> +2)
    return max(0, len(node.values) - 1)


class _ComplexityVisitor(ast.NodeVisitor):
    def __init__(self) -> None:
        self.scope_stack: list[dict] = []  # each: {"complexity": int, "name": str, "line": int}
        self.class_stack: list[str] = []
        self.file_complexity = 1
        self.functions: list[FunctionMetric] = []
        self.function_count = 0

    # --- scope helpers ---
    def _in_function(self) -> bool:
        return bool(self.scope_stack)

    def _add(self, amount: int) -> None:
        if self.scope_stack:
            self.scope_stack[-1]["complexity"] += amount
        self.file_complexity += amount

    def _visit_function(self, node: ast.FunctionDef | ast.AsyncFunctionDef, qualname: str) -> None:
        self.function_count += 1
        self.scope_stack.append({"complexity": 1, "name": qualname, "line": node.lineno})
        # Visit decorators and defaults in outer scope context? 
        # Spec: "Decorators and argument defaults are visited in the outer scope."
        # So we should visit them before pushing? But we already pushed. Handle carefully.
        # We'll restructure: push, then pop to visit outer-scope parts, then push back.
        outer = self.scope_stack.pop()

        # Decorators in outer scope
        for deco in node.decorator_list:
            self.visit(deco)
        # Argument defaults/annotations in outer scope
        self._visit_arguments_in_outer_scope(node.args)
        # Return/annotation in outer scope? Usually annotations evaluated at def time; safer treat as outer.
        if node.returns is not None:
            self.visit(node.returns)

        # Now enter function scope for body
        self.scope_stack.append(outer)
        for stmt in node.body:
            self.visit(stmt)
        finished = self.scope_stack.pop()
        self.functions.append(
            FunctionMetric(name=finished["name"], lineno=finished["line"], complexity=finished["complexity"])
        )

    def _visit_arguments_in_outer_scope(self, args: ast.arguments) -> None:
        for default in [*args.defaults, *args.kw_defaults]:
            if default is not None:
                self.visit(default)
        # Annotations are also evaluated in def context; visit in outer scope.
        for arg in [*args.posonlyargs, *args.args, *args.kwonlyargs]:
            if arg.annotation is not None:
                self.visit(arg.annotation)
        if args.vararg and args.vararg.annotation is not None:
            self.visit(args.vararg.annotation)
        if args.kwarg and args.kwarg.annotation is not None:
            self.visit(args.kwarg.annotation)

    # --- visitors ---
    def visit_FunctionDef(self, node: ast.FunctionDef) -> None:
        qualname = self._qualname(node.name)
        self._visit_function(node, qualname)

    def visit_AsyncFunctionDef(self, node: ast.AsyncFunctionDef) -> None:
        qualname = self._qualname(node.name)
        self._visit_function(node, qualname)

    def visit_ClassDef(self, node: ast.ClassDef) -> None:
        # Class bodies are visited but do not create a complexity scope.
        for deco in node.decorator_list:
            self.visit(deco)
        for base in node.bases:
            self.visit(base)
        for kw in node.keywords:
            self.visit(kw.value)
        self.class_stack.append(node.name)
        for stmt in node.body:
            self.visit(stmt)
        self.class_stack.pop()

    def _qualname(self, name: str) -> str:
        if self.scope_stack:
            parent = self.scope_stack[-1]["name"]
            return f"{parent}.{name}"
        if self.class_stack:
            return ".".join([*self.class_stack, name])
        return name

    def visit_Lambda(self, node: ast.Lambda) -> None:
        # Lambdas count toward enclosing scope (no own score).
        # Visit defaults in enclosing scope as well (they already are).
        self._visit_arguments_in_outer_scope(node.args)
        self.visit(node.body)

    def visit_If(self, node: ast.If) -> None:
        self._add(1)
        self.visit(node.test)
        for stmt in node.body:
            self.visit(stmt)
        # elif is represented as If inside orelse; visiting it will add 1.
        for stmt in node.orelse:
            self.visit(stmt)

    def visit_For(self, node: ast.For) -> None:
        self._add(1)
        self.visit(node.target)
        self.visit(node.iter)
        for stmt in node.body:
            self.visit(stmt)
        for stmt in node.orelse:
            self.visit(stmt)

    def visit_AsyncFor(self, node: ast.AsyncFor) -> None:
        self._add(1)
        self.visit(node.target)
        self.visit(node.iter)
        for stmt in node.body:
            self.visit(stmt)
        for stmt in node.orelse:
            self.visit(stmt)

    def visit_While(self, node: ast.While) -> None:
        self._add(1)
        self.visit(node.test)
        for stmt in node.body:
            self.visit(stmt)
        for stmt in node.orelse:
            self.visit(stmt)

    def visit_Try(self, node: ast.Try) -> None:
        # try/else/finally add nothing; handlers add 1 each.
        for stmt in node.body:
            self.visit(stmt)
        for handler in node.handlers:
            self._add(1)
            if handler.type is not None:
                self.visit(handler.type)
            for stmt in handler.body:
                self.visit(stmt)
        for stmt in node.orelse:
            self.visit(stmt)
        for stmt in node.finalbody:
            self.visit(stmt)

    def visit_TryStar(self, node: ast.TryStar) -> None:
        for stmt in node.body:
            self.visit(stmt)
        for handler in node.handlers:
            self._add(1)
            if handler.type is not None:
                self.visit(handler.type)
            for stmt in handler.body:
                self.visit(stmt)
        for stmt in node.orelse:
            self.visit(stmt)
        for stmt in node.finalbody:
            self.visit(stmt)

    def visit_BoolOp(self, node: ast.BoolOp) -> None:
        self._add(_boolop_complexity(node))
        for value in node.values:
            self.visit(value)

    def visit_IfExp(self, node: ast.IfExp) -> None:
        self._add(1)
        self.visit(node.test)
        self.visit(node.body)
        self.visit(node.orelse)

    def visit_comprehension(self, node: ast.comprehension) -> None:
        # +1 for the comprehension clause, +1 per if filter
        self._add(1 + len(node.ifs))
        self.visit(node.target)
        self.visit(node.iter)
        for if_clause in node.ifs:
            self.visit(if_clause)

    def visit_ListComp(self, node: ast.ListComp) -> None:
        for gen in node.generators:
            self.visit(gen)
        self.visit(node.elt)

    def visit_SetComp(self, node: ast.SetComp) -> None:
        for gen in node.generators:
            self.visit(gen)
        self.visit(node.elt)

    def visit_DictComp(self, node: ast.DictComp) -> None:
        for gen in node.generators:
            self.visit(gen)
        self.visit(node.key)
        self.visit(node.value)

    def visit_GeneratorExp(self, node: ast.GeneratorExp) -> None:
        for gen in node.generators:
            self.visit(gen)
        self.visit(node.elt)

    def visit_Match(self, node: ast.Match) -> None:
        self.visit(node.subject)
        for case in node.cases:
            self.visit(case)

    def visit_match_case(self, node: ast.match_case) -> None:
        # +1 except unguarded case _
        is_wildcard = isinstance(node.pattern, ast.MatchAs) and node.pattern.pattern is None and node.pattern.name is None
        # Also handle `case _ if guard` (guarded wildcard should count?) - it has guard so counts.
        if not (is_wildcard and node.guard is None):
            self._add(1)
        # Visit pattern? patterns are not expressions generally; guard/body are.
        if node.guard is not None:
            self.visit(node.guard)
        for stmt in node.body:
            self.visit(stmt)

    # Nodes that add nothing: else/finally handled by parents, with/assert/default walk is fine.
    def visit_Assert(self, node: ast.Assert) -> None:
        # assert adds nothing, but we should still visit children
        self.generic_visit(node)

    def visit_With(self, node: ast.With) -> None:
        self.generic_visit(node)

    def visit_AsyncWith(self, node: ast.AsyncWith) -> None:
        self.generic_visit(node)


def compute_metrics(tree: ast.AST) -> ModuleMetrics:
    visitor = _ComplexityVisitor()
    visitor.visit(tree)
    # Sort hottest-first for UI; break ties deterministically.
    visitor.functions.sort(key=lambda f: (-f.complexity, f.lineno, f.name))
    return ModuleMetrics(
        function_count=visitor.function_count,
        file_complexity=visitor.file_complexity,
        functions=visitor.functions,
    )


def collect_imports(tree: ast.AST) -> list[RawImport]:
    imports: list[RawImport] = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                imports.append(
                    RawImport(
                        module=alias.name,
                        names=(alias.name,),
                        level=0,
                        line=node.lineno,
                        import_type="absolute",
                        is_star=False,
                        kind="import",
                    )
                )
        elif isinstance(node, ast.ImportFrom):
            level = node.level or 0
            import_type = "relative" if level > 0 else "absolute"
            names = tuple(a.name for a in node.names)
            is_star = any(a.name == "*" for a in node.names)
            imports.append(
                RawImport(
                    module=node.module,  # may be None for `from . import x`
                    names=names,
                    level=level,
                    line=node.lineno,
                    import_type=import_type,
                    is_star=is_star,
                    kind="from",
                )
            )
    imports.sort(key=lambda i: (i.line, i.level, i.module or "", ",".join(i.names)))
    return imports
