from __future__ import annotations

import ast
import tokenize
from pathlib import Path

from archmap.core.metrics import compute_metrics, collect_imports
from archmap.core.models import Diagnostic, DiscoveredFile, ParsedModule


def _count_loc(source: str) -> int:
    # Lines that are neither blank nor comment-only. Docstrings count.
    # Tokenize to identify comments accurately; fall back to simple scan if tokenize fails.
    lines = source.splitlines()
    comment_lines: set[int] = set()
    try:
        tokens = tokenize.generate_tokens(iter(lines).__next__ if False else _line_reader(lines))
        for tok in tokens:
            if tok.type == tokenize.COMMENT:
                comment_lines.add(tok.start[0])
    except Exception:
        # Fallback: treat lines starting with # as comments.
        for i, line in enumerate(lines, start=1):
            if line.lstrip().startswith("#"):
                comment_lines.add(i)

    loc = 0
    for i, line in enumerate(lines, start=1):
        stripped = line.strip()
        if not stripped:
            continue
        if i in comment_lines:
            # A line is comment-only if comment is the only non-whitespace content.
            # tokenize.COMMENT gives comment token; but line may have code before comment.
            # Detect code-before-comment by checking if stripped starts with '#'
            if stripped.startswith("#"):
                continue
        loc += 1
    return loc


def _line_reader(lines: list[str]):
    it = iter(lines)
    def readline() -> str:
        try:
            return next(it) + "\n"
        except StopIteration:
            return ""
    return readline


def parse_file(file: DiscoveredFile) -> ParsedModule:
    diagnostics: list[Diagnostic] = []
    path = Path(file.abs_path)
    try:
        with tokenize.open(path) as fh:
            source = fh.read()
    except SyntaxError as err:
        msg = f"{err.msg} (line {err.lineno})" if err.lineno else str(err.msg)
        diagnostics.append(Diagnostic(path=file.rel_path, kind="syntax_error", message=msg))
        return ParsedModule(file=file, tree=None, diagnostics=diagnostics)
    except UnicodeDecodeError as err:
        diagnostics.append(Diagnostic(path=file.rel_path, kind="decode_error", message=str(err)))
        return ParsedModule(file=file, tree=None, diagnostics=diagnostics)
    except OSError as err:
        diagnostics.append(Diagnostic(path=file.rel_path, kind="unreadable", message=str(err)))
        return ParsedModule(file=file, tree=None, diagnostics=diagnostics)

    loc = _count_loc(source)

    try:
        tree = ast.parse(source, filename=file.abs_path)
    except (SyntaxError, ValueError) as err:
        if isinstance(err, SyntaxError):
            msg = f"{err.msg} (line {err.lineno})" if err.lineno else str(err.msg)
        else:
            msg = str(err)
        diagnostics.append(Diagnostic(path=file.rel_path, kind="syntax_error", message=msg))
        return ParsedModule(file=file, tree=None, lines_of_code=loc, diagnostics=diagnostics)
    except (RecursionError, MemoryError) as err:
        diagnostics.append(Diagnostic(path=file.rel_path, kind="too_complex", message=type(err).__name__))
        return ParsedModule(file=file, tree=None, lines_of_code=loc, diagnostics=diagnostics)

    try:
        metrics = compute_metrics(tree)
        imports = collect_imports(tree)
    except (RecursionError, MemoryError) as err:
        diagnostics.append(Diagnostic(path=file.rel_path, kind="too_complex", message=type(err).__name__))
        return ParsedModule(file=file, tree=None, lines_of_code=loc, diagnostics=diagnostics)
    except Exception as err:
        # Defensive: AST visitor issues should not crash scan.
        diagnostics.append(Diagnostic(path=file.rel_path, kind="too_complex", message=f"{type(err).__name__}: {err}"))
        return ParsedModule(file=file, tree=None, lines_of_code=loc, diagnostics=diagnostics)

    return ParsedModule(
        file=file,
        tree=tree,
        lines_of_code=loc,
        function_count=metrics.function_count,
        cyclomatic_complexity=metrics.file_complexity,
        functions=metrics.functions,
        imports=imports,
        diagnostics=diagnostics,
    )
