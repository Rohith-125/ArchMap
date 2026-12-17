from __future__ import annotations

import pytest
from pydantic import ValidationError

from archmap.core.models import Diagnostic, Edge, ExternalImport, FunctionMetric, Graph, Node, Summary


def _node(node_id: str, path: str) -> Node:
    return Node(
        id=node_id,
        path=path,
        lines_of_code=1,
        function_count=0,
        cyclomatic_complexity=1,
        fan_in=0,
        fan_out=0,
        functions=[],
        external_imports=[],
    )


def _graph(nodes: list[Node], edges: list[Edge]) -> Graph:
    return Graph(
        schema_version="1.0",
        nodes=nodes,
        edges=edges,
        summary=Summary(
            total_files=len(nodes),
            total_edges=len(edges),
            cycles=[],
            cycle_groups=[],
            cycles_truncated=False,
        ),
        diagnostics=[],
    )


def test_models_reject_extra_fields() -> None:
    with pytest.raises(ValidationError):
        Node(
            id="a",
            path="a.py",
            lines_of_code=1,
            function_count=0,
            cyclomatic_complexity=1,
            fan_in=0,
            fan_out=0,
            functions=[],
            external_imports=[],
            extra="nope",  # type: ignore[call-arg]
        )


def test_models_reject_bad_counts() -> None:
    with pytest.raises(ValidationError):
        FunctionMetric(qualname="f", line=0, complexity=1)
    with pytest.raises(ValidationError):
        ExternalImport(module="os", category="stdlib", line=0)
    with pytest.raises(ValidationError):
        Edge(source="a", target="b", import_type="absolute", is_circular=False, lines=[])


def test_graph_rejects_dangling_edges() -> None:
    nodes = [_node("pkg.a", "pkg/a.py")]
    edges = [Edge(source="pkg.a", target="pkg.b", import_type="absolute", is_circular=False, lines=[1])]
    with pytest.raises(ValidationError, match="edge endpoint is not a node"):
        _graph(nodes, edges)


def test_graph_rejects_duplicate_node_ids() -> None:
    nodes = [_node("pkg.a", "pkg/a.py"), _node("pkg.a", "pkg/other.py")]
    with pytest.raises(ValidationError, match="duplicate node id"):
        _graph(nodes, [])


def test_graph_rejects_summary_mismatch() -> None:
    nodes = [_node("pkg.a", "pkg/a.py")]
    edges: list[Edge] = []
    with pytest.raises(ValidationError, match="total_files mismatch"):
        Graph(
            schema_version="1.0",
            nodes=nodes,
            edges=edges,
            summary=Summary(total_files=2, total_edges=0, cycles=[], cycle_groups=[], cycles_truncated=False),
            diagnostics=[],
        )


def test_diagnostic_kind_validation() -> None:
    with pytest.raises(ValidationError):
        Diagnostic(path="x.py", kind="boom", message="nope")  # type: ignore[arg-type]
