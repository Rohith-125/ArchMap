import dagre from '@dagrejs/dagre';
import type { ImportEdge, ModuleNode } from '../types/flow';

export function layoutElements(nodes: ModuleNode[], edges: ImportEdge[]): ModuleNode[] {
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({ rankdir: 'LR', nodesep: 40, ranksep: 90, marginx: 20, marginy: 20 });

  for (const node of nodes) {
    const width = node.width ?? 200;
    const height = node.height ?? 56;
    g.setNode(node.id, { width, height });
  }

  for (const edge of edges) {
    g.setEdge(edge.source, edge.target);
  }

  dagre.layout(g);

  return nodes.map((node) => {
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
