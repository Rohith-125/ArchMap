import type { ImportEdge } from '../types/flow';

export type Neighborhood = {
  dependents: Set<string>;
  dependencies: Set<string>;
};

export function getNeighborhood(selectedId: string, edges: ImportEdge[]): Neighborhood {
  const dependents = new Set<string>();
  const dependencies = new Set<string>();

  for (const edge of edges) {
    if (edge.target === selectedId) dependents.add(edge.source);
    if (edge.source === selectedId) dependencies.add(edge.target);
  }

  return { dependents, dependencies };
}
