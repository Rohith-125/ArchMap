\# AGENTS.md — ArchMap (Local-First Codebase Architectural Mapper)



\## Project Overview

ArchMap is a CLI tool and local web visualizer that parses Python repositories using Abstract Syntax Trees (`ast`), constructs a directed dependency graph, computes complexity metrics, and detects circular dependencies.



\## Architecture \& Separation of Concerns

\- Keep the core analysis engine (`src/archmap/core/`) strictly decoupled from any CLI or web framework code.

\- Core functions must be pure where possible: accept file paths or source strings, return typed dataclasses or Pydantic models.

\- Zero database or cloud dependencies for Milestone 1. Output is a deterministic, self-contained `graph.json` file.



\## Tech Stack (Milestone 1)

\- \*\*Language:\*\* Python 3.11+

\- \*\*Parsing:\*\* Built-in `ast` module only (no heavy external parsers yet).

\- \*\*Data Validation:\*\* `pydantic` v2 (or typed `dataclasses` if zero-dependency is preferred).

\- \*\*CLI:\*\* `typer` or `argparse` (`archmap scan <target\_path> --out graph.json`).

\- \*\*Testing:\*\* `pytest`



\## Code Quality \& Edge Cases

\- Every parser, graph builder, and cycle-detection module must have corresponding `pytest` unit tests under `tests/`.

\- Handle Python edge cases cleanly:

&#x20; - Relative imports (`from . import utils`, `from ..core import parser`)

&#x20; - Aliased imports (`import numpy as np`)

&#x20; - Syntax errors in a scanned file (log warning and skip file; never crash the whole scan)

&#x20; - Nested functions and methods inside classes

&#x20; - Self-imports and multi-node circular dependency chains (A → B → C → A)

\- Respect `.gitignore` patterns and skip common non-source directories (`.venv`, `venv`, `\_\_pycache\_\_`, `.git`, `node\_modules`).



\## Naming \& Output Conventions

\- Use `snake\_case` for functions/variables, `PascalCase` for classes/models.

\- All exported JSON keys must use `snake\_case`.

\- Do not modify existing test fixtures to make failing code pass—fix the implementation.



