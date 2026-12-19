from __future__ import annotations

from dataclasses import dataclass, field
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)


class FunctionMetric(Strict):
    name: str
    lineno: int = Field(ge=1)
    complexity: int = Field(ge=1)


class ExternalImport(Strict):
    module: str
    category: Literal["stdlib", "third_party", "unresolved"]
    line: int = Field(ge=1)


class Node(Strict):
    id: str                      # dotted module name
    path: str                    # POSIX, relative to scan root
    lines_of_code: int = Field(ge=0)
    function_count: int = Field(ge=0)
    cyclomatic_complexity: int = Field(ge=1)
    fan_in: int = Field(ge=0)
    fan_out: int = Field(ge=0)
    functions: list[FunctionMetric] = Field(default_factory=list)
    external_imports: list[ExternalImport]


class Edge(Strict):
    source: str                  # Node.id
    target: str                  # Node.id
    import_type: Literal["absolute", "relative"]
    is_circular: bool
    lines: list[int] = Field(min_length=1)


class Summary(Strict):
    total_files: int = Field(ge=0)
    total_edges: int = Field(ge=0)
    cycles: list[list[str]]        # elementary chains
    cycle_groups: list[list[str]]  # cyclic SCCs
    cycles_truncated: bool


class Diagnostic(Strict):
    path: str
    kind: Literal[
        "unreadable",
        "decode_error",
        "syntax_error",
        "too_complex",
        "module_collision",
    ]
    message: str


class Graph(Strict):
    schema_version: Literal["1.0"] = "1.0"
    nodes: list[Node]
    edges: list[Edge]
    summary: Summary
    diagnostics: list[Diagnostic]

    @model_validator(mode="after")
    def check_consistency(self) -> "Graph":
        ids = {n.id for n in self.nodes}
        if len(ids) != len(self.nodes):
            raise ValueError("duplicate node id")
        if any(e.source not in ids or e.target not in ids for e in self.edges):
            raise ValueError("edge endpoint is not a node")
        if self.summary.total_files != len(self.nodes):
            raise ValueError("total_files mismatch")
        if self.summary.total_edges != len(self.edges):
            raise ValueError("total_edges mismatch")
        return self


# Internal (non-JSON) types used between pipeline stages.

@dataclass(frozen=True, slots=True)
class DiscoveredFile:
    abs_path: str
    rel_path: str  # POSIX, relative to scan root
    module_name: str


@dataclass(frozen=True, slots=True)
class RawImport:
    module: str | None
    names: tuple[str, ...]
    level: int
    line: int
    import_type: Literal["absolute", "relative"]
    is_star: bool = False
    kind: Literal["import", "from"] = "from"


@dataclass(slots=True)
class ParsedModule:
    file: DiscoveredFile
    tree: object | None
    lines_of_code: int = 0
    function_count: int = 0
    cyclomatic_complexity: int = 1
    functions: list[FunctionMetric] = field(default_factory=list)
    imports: list[RawImport] = field(default_factory=list)
    diagnostics: list[Diagnostic] = field(default_factory=list)
