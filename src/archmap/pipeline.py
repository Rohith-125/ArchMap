from __future__ import annotations

from pathlib import Path

from archmap.core.discovery import discover_python_files
from archmap.core.graph import compute_graph_data
from archmap.core.models import Graph, Summary
from archmap.core.parsing import parse_file


def analyze_path(target: Path) -> Graph:
    scan_root = target.resolve()
    if not scan_root.exists():
        raise FileNotFoundError(f"path does not exist: {target}")
    if not scan_root.is_dir():
        raise NotADirectoryError(f"path is not a directory: {target}")

    discovered, discovery_diagnostics = discover_python_files(scan_root)
    module_index = {d.module_name for d in discovered}

    parsed_modules = []
    diagnostics = list(discovery_diagnostics)
    for item in discovered:
        parsed = parse_file(item)
        parsed_modules.append(parsed)
        diagnostics.extend(parsed.diagnostics)

    nodes, edges, cycles, cycle_groups, cycles_truncated = compute_graph_data(parsed_modules, module_index)

    # Keep only diagnostics for files/modules relevant to this scan output.
    # Diagnostics already collected include collisions/unreadable; keep them.
    diagnostics.sort(key=lambda d: (d.path, d.kind, d.message))

    summary = Summary(
        total_files=len(nodes),
        total_edges=len(edges),
        cycles=cycles,
        cycle_groups=cycle_groups,
        cycles_truncated=cycles_truncated,
    )

    return Graph(
        schema_version="1.0",
        nodes=nodes,
        edges=edges,
        summary=summary,
        diagnostics=diagnostics,
    )
