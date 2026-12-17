from __future__ import annotations

from pathlib import Path

from archmap.core.discovery import discover_python_files


def test_discovery_ignores_dirs_and_sorts(project_factory) -> None:
    root = project_factory(
        {
            "pkg/__init__.py": "",
            "pkg/z.py": "x = 1\n",
            "pkg/a.py": "x = 1\n",
            ".venv/lib/site.py": "x = 1\n",
            "venv/lib/site2.py": "x = 1\n",
            "__pycache__/junk.py": "x = 1\n",
            ".git/hooks/pre.py": "x = 1\n",
        }
    )
    discovered, diagnostics = discover_python_files(root)
    assert [d.module_name for d in discovered] == ["pkg", "pkg.a", "pkg.z"]
    assert diagnostics == []


def test_discovery_skips_pyvenv_cfg_dir(project_factory) -> None:
    root = project_factory(
        {
            "app.py": "x = 1\n",
            "env/pyvenv.cfg": "home = /usr\n",
            "env/lib/mod.py": "x = 1\n",
        }
    )
    discovered, diagnostics = discover_python_files(root)
    assert [d.module_name for d in discovered] == ["app"]
    assert diagnostics == []


def test_discovery_module_collision_package_wins(project_factory) -> None:
    root = project_factory(
        {
            "x.py": "value = 1\n",
            "x/__init__.py": "value = 2\n",
        }
    )
    discovered, diagnostics = discover_python_files(root)
    assert [d.module_name for d in discovered] == ["x"]
    assert discovered[0].rel_path == "x/__init__.py"
    assert len(diagnostics) == 1
    assert diagnostics[0].kind == "module_collision"
    assert diagnostics[0].path == "x.py"


def test_discovery_unreadable_dir_records_diagnostic(project_factory, monkeypatch) -> None:
    root = project_factory({"ok.py": "x = 1\n", "sub/bad.py": "x = 2\n"})
    import os

    real_scandir = os.scandir

    def fake_scandir(path):
        if Path(path).name == "sub":
            raise PermissionError("denied")
        return real_scandir(path)

    monkeypatch.setattr(os, "scandir", fake_scandir)
    discovered, diagnostics = discover_python_files(root)
    assert [d.module_name for d in discovered] == ["ok"]
    assert any(d.kind == "unreadable" for d in diagnostics)
