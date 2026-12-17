from __future__ import annotations

from pathlib import Path

from archmap.core.discovery import discover_python_files
from archmap.core.parsing import parse_file


def _parse_single(root: Path, rel: str):
    discovered, _ = discover_python_files(root)
    item = next(d for d in discovered if d.rel_path == rel)
    return parse_file(item)


def test_parsing_syntax_error(project_factory) -> None:
    root = project_factory({"bad.py": "def oops(:\n    pass\n"})
    parsed = _parse_single(root, "bad.py")
    assert parsed.tree is None
    assert len(parsed.diagnostics) == 1
    assert parsed.diagnostics[0].kind == "syntax_error"


def test_parsing_bad_encoding(project_factory) -> None:
    root = project_factory({"ok.py": "x = 1\n"})
    bad = root / "bad.py"
    bad.write_bytes(b"\xff\xfe\x00\x00")
    parsed = _parse_single(root, "bad.py")
    # Could be decode_error or syntax_error depending on tokenizer behavior; must not crash.
    assert parsed.tree is None
    assert parsed.diagnostics
    assert parsed.diagnostics[0].kind in {"decode_error", "syntax_error", "unreadable"}


def test_parsing_permission_error(project_factory, monkeypatch) -> None:
    root = project_factory({"secret.py": "x = 1\n"})
    import tokenize

    real_open = tokenize.open

    def fake_open(path, *args, **kwargs):
        if str(path).endswith("secret.py"):
            raise PermissionError("nope")
        return real_open(path, *args, **kwargs)

    monkeypatch.setattr(tokenize, "open", fake_open)
    parsed = _parse_single(root, "secret.py")
    assert parsed.tree is None
    assert parsed.diagnostics[0].kind == "unreadable"


def test_parsing_counts_loc_and_collects_imports(project_factory) -> None:
    root = project_factory(
        {
            "mod.py": (
                '"""module doc"""\n'
                "\n"
                "# comment only\n"
                "import os\n"
                "from sys import path\n"
                "\n"
                "def f():\n"
                "    return 1\n"
            )
        }
    )
    parsed = _parse_single(root, "mod.py")
    assert parsed.tree is not None
    # docstring counts, blank and comment-only do not
    assert parsed.lines_of_code == 5
    assert len(parsed.imports) == 2
