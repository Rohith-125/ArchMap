from __future__ import annotations

from archmap.core.discovery import discover_python_files
from archmap.core.parsing import parse_file
from archmap.core.resolver import resolve_imports_for_module


def _parse_all(root):
    discovered, diagnostics = discover_python_files(root)
    parsed = [parse_file(d) for d in discovered]
    index = {d.module_name for d in discovered}
    return discovered, parsed, index, diagnostics


def test_resolver_import_and_from_rules(project_factory) -> None:
    root = project_factory(
        {
            "pkg/__init__.py": "",
            "pkg/a.py": "import pkg.b\n",
            "pkg/b.py": "value = 1\n",
        }
    )
    _, parsed, index, _ = _parse_all(root)
    mod_a = next(p for p in parsed if p.file.module_name == "pkg.a")
    internal, external = resolve_imports_for_module(mod_a, index)
    assert internal == [("pkg.b", "absolute", 1)]
    assert external == []


def test_resolver_from_import_attribute_vs_module(project_factory) -> None:
    root = project_factory(
        {
            "pkg/__init__.py": "",
            "pkg/util.py": "def f():\n    return 1\n",
            "pkg/sub/__init__.py": "",
            "pkg/sub/mod.py": "x = 1\n",
            "pkg/main.py": (
                "from pkg import util\n"  # util is module => link pkg.util
                "from pkg.util import f\n"  # util is module => link pkg.util
                "from pkg import sub\n"    # sub is package module => link pkg.sub
            ),
        }
    )
    _, parsed, index, _ = _parse_all(root)
    main = next(p for p in parsed if p.file.module_name == "pkg.main")
    internal, external = resolve_imports_for_module(main, index)
    assert ("pkg.util", "absolute", 1) in internal
    assert ("pkg.util", "absolute", 2) in internal
    assert ("pkg.sub", "absolute", 3) in internal
    assert not any(e.category == "unresolved" for e in external)


def test_resolver_relative_from_init(project_factory) -> None:
    root = project_factory(
        {
            "pkg/__init__.py": "from . import a\n",
            "pkg/a.py": "x = 1\n",
        }
    )
    _, parsed, index, _ = _parse_all(root)
    init_mod = next(p for p in parsed if p.file.module_name == "pkg")
    internal, external = resolve_imports_for_module(init_mod, index)
    assert internal == [("pkg.a", "relative", 1)]
    assert external == []


def test_resolver_too_many_dots_unresolved(project_factory) -> None:
    root = project_factory(
        {
            "pkg/__init__.py": "",
            "pkg/a.py": "from .... import nope\n",
        }
    )
    _, parsed, index, _ = _parse_all(root)
    a = next(p for p in parsed if p.file.module_name == "pkg.a")
    internal, external = resolve_imports_for_module(a, index)
    assert internal == []
    assert len(external) == 1
    assert external[0].category == "unresolved"


def test_resolver_src_layout(project_factory) -> None:
    # src/ exists and has no __init__.py => files inside named from src/
    root = project_factory(
        {
            "src/pkg/__init__.py": "",
            "src/pkg/a.py": "from pkg import b\n",
            "src/pkg/b.py": "x = 1\n",
        }
    )
    discovered, parsed, index, _ = _parse_all(root)
    assert "pkg.a" in index
    assert "pkg.b" in index
    a = next(p for p in parsed if p.file.module_name == "pkg.a")
    internal, external = resolve_imports_for_module(a, index)
    assert internal == [("pkg.b", "absolute", 1)]


def test_resolver_broken_internal_target_unresolved(project_factory) -> None:
    # target module is internal top-level but missing file (skipped/broken)
    root = project_factory(
        {
            "pkg/__init__.py": "",
            "pkg/a.py": "import pkg.missing\n",
            # pkg.missing not present
        }
    )
    _, parsed, index, _ = _parse_all(root)
    a = next(p for p in parsed if p.file.module_name == "pkg.a")
    internal, external = resolve_imports_for_module(a, index)
    assert internal == []
    assert any(e.category == "unresolved" and e.module == "pkg.missing" for e in external)


def test_resolver_external_stdlib_and_third_party(project_factory) -> None:
    root = project_factory(
        {
            "a.py": "import os\nimport requests\n",
        }
    )
    _, parsed, index, _ = _parse_all(root)
    a = next(p for p in parsed if p.file.module_name == "a")
    internal, external = resolve_imports_for_module(a, index)
    assert internal == []
    cats = {e.module: e.category for e in external}
    assert cats["os"] == "stdlib"
    assert cats["requests"] == "third_party"
