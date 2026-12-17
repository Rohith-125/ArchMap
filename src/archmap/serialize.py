from __future__ import annotations

import json
from pathlib import Path

from archmap.core.models import Graph


def graph_to_json(graph: Graph) -> str:
    # Deterministic JSON: sorted keys not required because model has fixed fields,
    # but we use stable formatting and newline.
    data = graph.model_dump(mode="json")
    return json.dumps(data, ensure_ascii=False, indent=2) + "\n"


def write_graph(graph: Graph, out_path: Path) -> None:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(graph_to_json(graph), encoding="utf-8")
