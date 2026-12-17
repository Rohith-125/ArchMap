from __future__ import annotations

import sys
from pathlib import Path

import pytest

# Ensure src layout is importable without installation in local runs.
ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "src"
if str(SRC) not in sys.path:
    sys.path.insert(0, str(SRC))


@pytest.fixture
def project_factory(tmp_path: Path):
    def _make(files: dict[str, str], root_name: str = "proj") -> Path:
        root = tmp_path / root_name
        for rel, content in files.items():
            path = root / rel
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(content, encoding="utf-8")
        return root

    return _make


@pytest.fixture
def cycle3_project(project_factory) -> Path:
    return project_factory(
        {
            "pkg/__init__.py": "",
            "pkg/a.py": (
                "from pkg import b\n\n"
                "def run(x):\n"
                "    if x > 0 and x < 10:\n"
                "        return b.step(x)\n"
                "    return 0\n"
            ),
            "pkg/b.py": (
                "from . import c\n\n"
                "def step(x):\n"
                "    return c.finish(x)\n"
            ),
            "pkg/c.py": (
                "import pkg.a\n\n"
                "def finish(x):\n"
                "    return x\n"
            ),
        },
        root_name="cycle3",
    )
