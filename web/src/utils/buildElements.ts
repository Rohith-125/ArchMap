import { MarkerType } from '@xyflow/react';
import type { ArchGraph } from '../types/graph';
import type { ImportEdge, ModuleNode } from '../types/flow';

export function nodeWidth(fanIn: number): number {
  return 200 + 8 * Math.min(fanIn, 10);
}

export function nodeHeight(fanIn: number): number {
  return 56 + 3 * Math.min(fanIn, 10);
}

export function buildElements(graph: ArchGraph): { nodes: ModuleNode[]; edges: ImportEdge[] } {
  const nodes: ModuleNode[] = graph.nodes.map((node) => ({
    id: node.id,
    type: 'module',
    position: { x: 0, y: 0 },
    width: nodeWidth(node.fan_in),
    height: nodeHeight(node.fan_in),
    data: { ...node },
  }));

  const edges: ImportEdge[] = graph.edges.map((edge) => ({
    id: `${edge.source}->${edge.target}:${edge.import_type}`,
    source: edge.source,
    target: edge.target,
    type: 'smoothstep',
    pathOptions: { borderRadius: 12, offset: 24 },
    markerEnd: { type: MarkerType.ArrowClosed, width: 18, height: 18 },
    data: { ...edge },
    className: edge.is_circular ? 'edge-circular' : undefined,
  }));

  return { nodes, edges };
}
