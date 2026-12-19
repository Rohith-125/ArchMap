export type EdgeLike = { source: string; target: string };

export type AdjacencyIndex = {
  /** id -> modules it imports (edge.source -> edge.target). Deduped. */
  dependencies: ReadonlyMap<string, readonly string[]>;
  /** id -> modules that import it (reversed graph). Deduped. */
  dependents: ReadonlyMap<string, readonly string[]>;
};

export type ImpactResult = {
  selectedId: string;
  directDependents: string[];     // hop 1, sorted by id
  indirectDependents: string[];   // hop >= 2, sorted by (hop, id)
  dependentHops: ReadonlyMap<string, number>; // every upstream id -> shortest hop (>= 1)
  directDependencies: string[];   // downstream hop 1, sorted by id
  impactedCount: number;          // directDependents.length + indirectDependents.length
  scopeSize: number;              // other modules in scope (denominator Y)
  impactPercent: number;          // 0..100, one decimal; 0 when scopeSize === 0
};

function sortedUnique(values: Iterable<string>): string[] {
  return Array.from(new Set(values)).sort((a, b) => a.localeCompare(b));
}

export function buildAdjacencyIndex(
  edges: readonly EdgeLike[],
  scope?: ReadonlySet<string>,
): AdjacencyIndex {
  const deps = new Map<string, Set<string>>();
  const rev = new Map<string, Set<string>>();

  const ensure = (id: string) => {
    if (!deps.has(id)) deps.set(id, new Set<string>());
    if (!rev.has(id)) rev.set(id, new Set<string>());
  };

  if (scope) {
    for (const id of scope) ensure(id);
  }

  for (const edge of edges) {
    if (scope && (!scope.has(edge.source) || !scope.has(edge.target))) continue;
    ensure(edge.source);
    ensure(edge.target);
    deps.get(edge.source)?.add(edge.target);
    rev.get(edge.target)?.add(edge.source);
  }

  const dependencies = new Map<string, readonly string[]>();
  const dependents = new Map<string, readonly string[]>();
  for (const [id, targets] of deps) dependencies.set(id, sortedUnique(targets));
  for (const [id, sources] of rev) dependents.set(id, sortedUnique(sources));
  return { dependencies, dependents };
}

export function bfsHops(
  startId: string,
  adjacency: ReadonlyMap<string, readonly string[]>,
  maxDepth: number = Number.POSITIVE_INFINITY,
): Map<string, number> {
  const hops = new Map<string, number>();
  const queue: Array<{ id: string; depth: number }> = [{ id: startId, depth: 0 }];
  let head = 0;
  const visited = new Set<string>([startId]);

  while (head < queue.length) {
    const current = queue[head++];
    if (current.depth >= maxDepth) continue;
    const nexts = adjacency.get(current.id) ?? [];
    for (const next of nexts) {
      if (visited.has(next)) continue;
      visited.add(next);
      const depth = current.depth + 1;
      hops.set(next, depth);
      queue.push({ id: next, depth });
    }
  }

  return hops;
}

export function computeImpact(
  selectedId: string,
  index: AdjacencyIndex,
  scopeSize: number,
): ImpactResult {
  const upstream = bfsHops(selectedId, index.dependents);
  const directDependents: string[] = [];
  const indirect: Array<{ id: string; hop: number }> = [];

  for (const [id, hop] of upstream) {
    if (id === selectedId) continue;
    if (hop === 1) directDependents.push(id);
    else if (hop >= 2) indirect.push({ id, hop });
  }
  directDependents.sort((a, b) => a.localeCompare(b));
  indirect.sort((a, b) => (a.hop - b.hop) || a.id.localeCompare(b.id));

  const downstream = (index.dependencies.get(selectedId) ?? []).filter((id) => id !== selectedId);
  const directDependencies = sortedUnique(downstream);

  const impactedCount = directDependents.length + indirect.length;
  const denom = Math.max(0, scopeSize - 1);
  const impactPercent = denom === 0 ? 0 : Math.round((impactedCount / denom) * 1000) / 10;

  return {
    selectedId,
    directDependents,
    indirectDependents: indirect.map((x) => x.id),
    dependentHops: upstream,
    directDependencies,
    impactedCount,
    scopeSize: denom,
    impactPercent,
  };
}

export function formatImpactSummary(r: ImpactResult): string {
  if (r.impactedCount === 0) {
    return `No other modules depend on this one (0 of ${r.scopeSize})`;
  }
  const pct = r.scopeSize === 0 ? 0 : (r.impactedCount / r.scopeSize) * 100;
  const pctText = pct > 0 && pct < 1 ? '<1' : String(Math.round(pct));
  return `Impacts ${r.impactedCount} of ${r.scopeSize} modules (${pctText}%)`;
}
