# ArchMap

**Local-first Python codebase architectural mapper & interactive dependency visualizer.**

ArchMap parses Python repositories using Abstract Syntax Trees (`ast`), constructs a directed dependency graph, calculates cyclomatic complexity metrics, and detects circular import chains—with zero cloud or database dependencies.

![ArchMap Visualizer](doc/Screenshot.png)

---

## Why ArchMap?

Understanding unfamiliar codebases and catching architectural rot (like tight coupling or circular imports) usually requires heavy SaaS tools. ArchMap runs entirely locally in two decoupled steps:

1. **Static Analysis CLI (`src/archmap/`):** Pure Python `ast` traversal that outputs a deterministic `graph.json`.
2. **Interactive Visualizer (`web/`):** A dark-mode React Flow dashboard for exploring blast radius, complexity hotspots, and circular dependency chains.

---

## Features

### Core CLI & Analysis Engine

- **AST-Based Import Resolution:** Resolves both absolute and relative internal Python imports while separating out third-party and standard library dependencies.
- **Circular Dependency Detection:** Flags single- and multi-node import cycles (`is_circular: true`) so you can untangle spaghetti dependencies early.
- **Complexity & Coupling Metrics:** Computes Lines of Code (LOC), function counts, cyclomatic complexity, fan-in, and fan-out per module.
- **Resilient Scanning:** Skips `.venv`, `__pycache__`, `.git`, and gracefully logs/skips syntax errors without crashing the scan.

### Interactive Web Visualizer

- **Visual Encoding:** Nodes are color-coded by cyclomatic complexity and sized by fan-in; circular edges highlight in red.
- **Blast Radius Inspection:** Click any module to highlight its direct upstream dependents and downstream dependencies while dimming unrelated nodes.
- **Impact Analysis:** See direct and indirect dependents with hop counts, an impact percentage, and exact import line numbers.
- **Hide Tests:** Remove `tests.*` modules from the view and re-flow the remaining graph in one toggle.
- **Function Breakdown:** Inspect per-function cyclomatic complexity with severity flags for functions above 10 and above 20.
- **Filtering & Search:** Filter by minimum complexity threshold, search by module path, and isolate circular import chains with one toggle.
- **Local-First Loading:** Load any `graph.json` directly in the browser via the **Open graph.json** button.

---

## Quick Start

### 1. Clone the repository

```bash
git clone [https://github.com/Rohith-125/ArchMap.git](https://github.com/Rohith-125/ArchMap.git)
cd ArchMap
```
