import dagre from '@dagrejs/dagre';
import type { ImportEdge, ModuleNode } from '../types/flow';

export type LayoutOptions = {
  excludeIds?: ReadonlySet<string>; // excluded nodes keep their position; edges touching them are skipped
  rankSep?: number; // default 140
  nodeSep?: number; // default 56
};

export function layoutElements(nodes: ModuleNode[], edges: ImportEdge[], opts?: LayoutOptions): ModuleNode[] {
  const excludeIds = opts?.excludeIds ?? new Set<string>();
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({
    rankdir: 'LR',
    nodesep: opts?.nodeSep ?? 56,
    ranksep: opts?.rankSep ?? 140,
    marginx: 20,
    marginy: 20,
    edgesep: 30,
    acyclicer: 'greedy',
    ranker: 'network-simplex',
  });

  const included = nodes
    .filter((node) => !excludeIds.has(node.id))
    .slice()
    .sort((a, b) => a.id.localeCompare(b.id));

  for (const node of included) {
    const width = node.width ?? 200;
    const height = node.height ?? 56;
    g.setNode(node.id, { width, height });
  }

  for (const edge of edges) {
    if (excludeIds.has(edge.source) || excludeIds.has(edge.target)) continue;
    if (edge.source === edge.target) continue;
    if (!g.hasNode(edge.source) || !g.hasNode(edge.target)) continue;
    g.setEdge(edge.source, edge.target, { weight: edge.data?.is_circular ? 1 : 2 });
  }

  dagre.layout(g);

  return nodes.map((node) => {
    if (excludeIds.has(node.id)) return node;
    const pos = g.node(node.id) as { x: number; y: number } | undefined;
    if (!pos) return node;
    const width = node.width ?? 200;
    const height = node.height ?? 56;
    return {
      ...node,
      position: {
        x: pos.x - width / 2,
        y: pos.y - height / 2,
      },
    };
  });
}
