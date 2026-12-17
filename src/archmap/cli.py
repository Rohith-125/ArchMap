from __future__ import annotations

import argparse
import sys
from pathlib import Path

from pydantic import ValidationError

from archmap.pipeline import analyze_path
from archmap.serialize import write_graph


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="archmap", description="Scan a Python project and emit graph.json.")
    subparsers = parser.add_subparsers(dest="command", required=True)

    # AGENTS.md specifies `scan`; blueprint mentions `analyze`. Support both.
    for name, help_text in (
        ("scan", "Scan a Python project."),
        ("analyze", "Analyze a Python project (alias for scan)."),
    ):
        sub = subparsers.add_parser(name, help=help_text)
        sub.add_argument("path", help="Path to the project or directory to scan.")
        sub.add_argument("-o", "--out", required=True, help="Output path for graph.json.")
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    try:
        args = parser.parse_args(argv)
    except SystemExit as exc:
        code = exc.code
        return code if isinstance(code, int) else 2

    if args.command not in {"analyze", "scan"}:
        parser.print_usage(sys.stderr)
        return 2

    target = Path(args.path)
    out_path = Path(args.out)
    try:
        graph = analyze_path(target)
    except (FileNotFoundError, NotADirectoryError, ValueError) as exc:
        print(f"archmap: {exc}", file=sys.stderr)
        return 2
    except ValidationError as exc:
        print(f"archmap: internal schema error: {exc}", file=sys.stderr)
        return 2

    for diagnostic in graph.diagnostics:
        print(f"archmap: {diagnostic.kind}: {diagnostic.path}: {diagnostic.message}", file=sys.stderr)

    try:
        write_graph(graph, out_path)
    except OSError as exc:
        print(f"archmap: could not write output: {exc}", file=sys.stderr)
        return 2

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
