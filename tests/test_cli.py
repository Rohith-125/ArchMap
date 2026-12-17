from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

from archmap.core.models import Graph


def _run_cli(*args: str, cwd: Path | None = None) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, "-m", "archmap", *args],
        cwd=cwd,
        text=True,
        capture_output=True,
    )


def test_cli_analyze_writes_graph_and_exit_0_on_cycle(cycle3_project, tmp_path: Path) -> None:
    out = tmp_path / "graph.json"
    res = _run_cli("analyze", str(cycle3_project), "-o", str(out))
    assert res.returncode == 0, res.stderr
    assert out.exists()
    graph = Graph.model_validate_json(out.read_text(encoding="utf-8"))
    assert graph.schema_version == "1.0"
    assert graph.summary.total_files == 4
    assert graph.summary.total_edges == 3
    assert graph.summary.cycles == [["pkg.a", "pkg.b", "pkg.c"]]
    assert graph.summary.cycle_groups == [["pkg.a", "pkg.b", "pkg.c"]]
    assert graph.summary.cycles_truncated is False
    edges = {(e.source, e.target): e for e in graph.edges}
    assert edges[("pkg.a", "pkg.b")].is_circular is True
    assert edges[("pkg.a", "pkg.b")].import_type == "absolute"
    assert edges[("pkg.b", "pkg.c")].import_type == "relative"
    assert edges[("pkg.c", "pkg.a")].import_type == "absolute"
    # node details for pkg.a
    a = next(n for n in graph.nodes if n.id == "pkg.a")
    assert a.path == "pkg/a.py"
    assert a.lines_of_code == 5
    assert a.function_count == 1
    assert a.cyclomatic_complexity == 3
    assert a.fan_in == 1
    assert a.fan_out == 1
    assert len(a.functions) == 1
    assert a.functions[0].qualname == "run"
    assert a.functions[0].line == 3
    assert a.functions[0].complexity == 3


def test_cli_scan_alias_works(cycle3_project, tmp_path: Path) -> None:
    out = tmp_path / "graph.json"
    res = _run_cli("scan", str(cycle3_project), "-o", str(out))
    assert res.returncode == 0, res.stderr
    Graph.model_validate_json(out.read_text(encoding="utf-8"))


def test_cli_exit_2_on_missing_path(tmp_path: Path) -> None:
    out = tmp_path / "graph.json"
    res = _run_cli("analyze", str(tmp_path / "nope"), "-o", str(out))
    assert res.returncode == 2
    assert "archmap:" in res.stderr


def test_cli_exit_2_on_bad_args() -> None:
    res = _run_cli("analyze")
    assert res.returncode == 2


def test_cli_prints_diagnostics_to_stderr_and_exits_0(project_factory, tmp_path: Path) -> None:
    root = project_factory({"bad.py": "def oops(:\n  pass\n", "ok.py": "x = 1\n"})
    out = tmp_path / "graph.json"
    res = _run_cli("analyze", str(root), "-o", str(out))
    assert res.returncode == 0, res.stderr
    assert "syntax_error" in res.stderr
    graph = Graph.model_validate_json(out.read_text(encoding="utf-8"))
    assert graph.summary.total_files == 1
    assert any(d.kind == "syntax_error" for d in graph.diagnostics)
