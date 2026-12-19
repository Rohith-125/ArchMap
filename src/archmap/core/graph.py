from __future__ import annotations

from collections import defaultdict

from archmap.core.models import Edge, Node, ParsedModule
from archmap.core.resolver import resolve_imports_for_module


def _merge_edges(raw_edges: list[tuple[str, str, str, int]]) -> list[Edge]:
    # raw: (source, target, import_type, line)
    grouped: dict[tuple[str, str, str], set[int]] = defaultdict(set)
    for source, target, import_type, line in raw_edges:
        grouped[(source, target, import_type)].add(line)
    edges: list[Edge] = []
    for (source, target, import_type), lines in grouped.items():
        edges.append(
            Edge(
                source=source,
                target=target,
                import_type=import_type,  # type: ignore[arg-type]
                is_circular=False,
                lines=sorted(lines),
            )
        )
    edges.sort(key=lambda e: (e.source, e.target, e.import_type))
    return edges


def _build_adjacency(nodes: list[str], edges: list[Edge]) -> dict[str, list[str]]:
    adj: dict[str, list[str]] = {n: [] for n in nodes}
    seen: dict[str, set[str]] = {n: set() for n in nodes}
    for e in edges:
        if e.target not in seen[e.source]:
            seen[e.source].add(e.target)
            adj[e.source].append(e.target)
    for src in adj:
        adj[src].sort()
    return adj


def _tarjan_scc(nodes: list[str], adj: dict[str, list[str]]) -> list[list[str]]:
    # Iterative Tarjan SCC.
    index = 0
    index_of: dict[str, int] = {}
    lowlink: dict[str, int] = {}
    onstack: set[str] = set()
    stack: list[str] = []
    result: list[list[str]] = []

    # call stack frames: (node, iterator_index, neighbors)
    for start in nodes:
        if start in index_of:
            continue
        call_stack: list[tuple[str, int, list[str]]] = []
        index_of[start] = index
        lowlink[start] = index
        index += 1
        stack.append(start)
        onstack.add(start)
        call_stack.append((start, 0, adj.get(start, [])))

        while call_stack:
            v, i, neighbors = call_stack[-1]
            if i < len(neighbors):
                w = neighbors[i]
                call_stack[-1] = (v, i + 1, neighbors)
                if w not in index_of:
                    index_of[w] = index
                    lowlink[w] = index
                    index += 1
                    stack.append(w)
                    onstack.add(w)
                    call_stack.append((w, 0, adj.get(w, [])))
                elif w in onstack:
                    lowlink[v] = min(lowlink[v], index_of[w])
            else:
                call_stack.pop()
                if lowlink[v] == index_of[v]:
                    component: list[str] = []
                    while True:
                        w = stack.pop()
                        onstack.discard(w)
                        component.append(w)
                        if w == v:
                            break
                    component.sort()
                    result.append(component)
                if call_stack:
                    parent = call_stack[-1][0]
                    lowlink[parent] = min(lowlink[parent], lowlink[v])

    # Deterministic order of SCCs by smallest node name
    result.sort(key=lambda c: (c[0] if c else ""))
    return result


def _is_cyclic_component(component: list[str], adj: dict[str, list[str]]) -> bool:
    if len(component) > 1:
        return True
    if len(component) == 1:
        n = component[0]
        return n in adj.get(n, [])
    return False


def _enumerate_cycles_in_component(
    component: list[str],
    adj: dict[str, list[str]],
    max_cycles: int,
    max_steps: int,
    state: dict[str, int],
) -> list[list[str]]:
    # Enumerate elementary cycles by DFS from each start node in sorted order,
    # visiting only nodes that sort after the start. A path that returns to start is one cycle.
    comp_set = set(component)
    comp_nodes = sorted(component)
    cycles: list[list[str]] = []

    # Build adjacency restricted to component
    radj: dict[str, list[str]] = {n: [m for m in adj.get(n, []) if m in comp_set] for n in comp_nodes}
    for n in radj:
        radj[n].sort()

    for start in comp_nodes:
        if state["truncated"]:
            break
        stack: list[tuple[str, int]] = [(start, 0)]
        path: list[str] = [start]
        path_set: set[str] = {start}
        blocked_after_start = {start}  # not needed; we allow return to start only

        while stack:
            if state["steps"] >= max_steps or len(cycles) >= max_cycles:
                state["truncated"] = True
                return cycles
            current, idx = stack[-1]
            neighbors = radj.get(current, [])
            if idx < len(neighbors):
                stack[-1] = (current, idx + 1)
                nxt = neighbors[idx]
                state["steps"] += 1
                if nxt == start:
                    if len(path) >= 1:
                        cycle = path[:]  # starts at start
                        # Ensure reported once; this DFS form yields each elementary cycle once per start.
                        cycles.append(cycle)
                        if len(cycles) >= max_cycles:
                            state["truncated"] = True
                            return cycles
                    continue
                if nxt in path_set:
                    continue
                if nxt < start:
                    continue
                if nxt not in comp_set:
                    continue
                path.append(nxt)
                path_set.add(nxt)
                stack.append((nxt, 0))
            else:
                # backtrack
                stack.pop()
                removed = path.pop()
                path_set.discard(removed)
                # path is now consistent with stack
                # but need to ensure path matches stack nodes; it does by construction
        # end start
    # Deduplicate just in case (shouldn't be needed)
    unique: list[list[str]] = []
    seen: set[tuple[str, ...]] = set()
    for c in cycles:
        t = tuple(c)
        if t not in seen:
            seen.add(t)
            unique.append(c)
    unique.sort()
    return unique


def compute_graph_data(parsed_modules: list[ParsedModule], module_index: set[str]) -> tuple[list[Node], list[Edge], list[list[str]], list[list[str]], bool]:
    """Build nodes/edges/cycles from parsed modules.

    Returns (nodes, edges, cycles, cycle_groups, cycles_truncated).
    """
    # Nodes for successfully parsed modules only (tree not None) are "files" in graph.
    # But module_index contains discovered files; broken files should not become nodes? 
    # Blueprint: total_files counts successfully parsed files. Skipped files appear only in diagnostics.
    # So nodes are only successful parses.
    successful = [p for p in parsed_modules if p.tree is not None]

    # Resolve imports and collect edges.
    raw_edges: list[tuple[str, str, str, int]] = []
    external_by_module: dict[str, list] = {}
    successful_ids = {p.file.module_name for p in successful}

    for p in successful:
        internal, external = resolve_imports_for_module(p, module_index, successful_ids)
        for target, import_type, line in internal:
            # only keep edges to nodes that exist as successful modules
            raw_edges.append((p.file.module_name, target, import_type, line))
        external_by_module[p.file.module_name] = external

    # Keep only edges whose endpoints are successful nodes.
    raw_edges = [e for e in raw_edges if e[0] in successful_ids and e[1] in successful_ids]
    edges = _merge_edges(raw_edges)

    # Build adjacency for cycle detection.
    node_ids = sorted(successful_ids)
    adj = _build_adjacency(node_ids, edges)
    sccs = _tarjan_scc(node_ids, adj)
    cycle_groups = [c for c in sccs if _is_cyclic_component(c, adj)]

    # Mark circular edges.
    node_to_group: dict[str, int] = {}
    for gi, group in enumerate(cycle_groups):
        for n in group:
            node_to_group[n] = gi
    marked_edges: list[Edge] = []
    for e in edges:
        is_circular = e.source in node_to_group and e.target in node_to_group and node_to_group[e.source] == node_to_group[e.target]
        if is_circular != e.is_circular:
            e = Edge(source=e.source, target=e.target, import_type=e.import_type, is_circular=is_circular, lines=e.lines)
        marked_edges.append(e)
    edges = marked_edges

    # Enumerate elementary cycles.
    cycles: list[list[str]] = []
    state = {"steps": 0, "truncated": False}
    max_cycles = 1000
    max_steps = 100000
    for group in cycle_groups:
        if state["truncated"]:
            break
        group_cycles = _enumerate_cycles_in_component(group, adj, max_cycles - len(cycles), max_steps, state)
        cycles.extend(group_cycles)
        if len(cycles) >= max_cycles:
            state["truncated"] = True
            # do not mark truncated just because we hit exactly? spec: "Cap ... and set cycles_truncated if either limit is hit"
            # Hitting the cap means limit was hit.
    cycles = [c for c in cycles if c]
    cycles.sort()

    # Fan-in/fan-out by distinct other modules.
    fan_in: dict[str, set[str]] = {n: set() for n in node_ids}
    fan_out: dict[str, set[str]] = {n: set() for n in node_ids}
    for e in edges:
        if e.source != e.target:
            fan_out[e.source].add(e.target)
            fan_in[e.target].add(e.source)
        else:
            # self-edge: does not count as distinct other module
            pass

    nodes: list[Node] = []
    for p in sorted(successful, key=lambda x: x.file.module_name):
        mod = p.file.module_name
        ext = external_by_module.get(mod, [])
        ext_sorted = sorted(ext, key=lambda e: (e.line, e.module, e.category))
        nodes.append(
            Node(
                id=mod,
                path=p.file.rel_path,
                lines_of_code=p.lines_of_code,
                function_count=p.function_count,
                cyclomatic_complexity=p.cyclomatic_complexity,
                fan_in=len(fan_in.get(mod, set())),
                fan_out=len(fan_out.get(mod, set())),
                functions=sorted(p.functions, key=lambda f: (-f.complexity, f.lineno, f.name)),
                external_imports=ext_sorted,
            )
        )

    nodes.sort(key=lambda n: n.id)
    edges.sort(key=lambda e: (e.source, e.target, e.import_type))
    return nodes, edges, cycles, cycle_groups, state["truncated"]
