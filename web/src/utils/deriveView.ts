import type { ImportEdge, ModuleNode, ViewState } from '../types/flow';
import { getNeighborhood } from './neighborhood';

export type DerivedView = {
  nodes: ModuleNode[];
  edges: ImportEdge[];
  hiddenNodeIds: Set<string>;
  matchIds: Set<string>;
  hasVisibleNodes: boolean;
};

function matchesQuery(node: ModuleNode, query: string): boolean {
  if (!query) return false;
  const q = query.toLowerCase();
  return node.data.id.toLowerCase().includes(q) || node.data.path.toLowerCase().includes(q);
}

export function deriveView(nodes: ModuleNode[], edges: ImportEdge[], view: ViewState): DerivedView {
  const query = view.query.trim();
  const circularNodeIds = new Set<string>();
  for (const edge of edges) {
    if (edge.data?.is_circular) {
      circularNodeIds.add(edge.source);
      circularNodeIds.add(edge.target);
    }
  }

  const hiddenNodeIds = new Set<string>();
  const matchIds = new Set<string>();

  for (const node of nodes) {
    const isMatch = matchesQuery(node, query);
    if (isMatch) matchIds.add(node.id);

    const hiddenByCycle = view.cyclesOnly && !circularNodeIds.has(node.id);
    const hiddenByComplexity = node.data.cyclomatic_complexity < view.minComplexity;
    if (hiddenByCycle || hiddenByComplexity) hiddenNodeIds.add(node.id);
  }

  const visibleIdSet = new Set(nodes.filter((n) => !hiddenNodeIds.has(n.id)).map((n) => n.id));
  const selectedVisible = view.selectedId && visibleIdSet.has(view.selectedId) ? view.selectedId : null;
  const neighborhood = selectedVisible ? getNeighborhood(selectedVisible, edges) : null;

  const derivedNodes = nodes.map((node) => {
    const hidden = hiddenNodeIds.has(node.id);
    const isSelected = selectedVisible === node.id;
    const isMatch = matchIds.has(node.id);
    const isDependent = neighborhood?.dependents.has(node.id) ?? false;
    const isDependency = neighborhood?.dependencies.has(node.id) ?? false;
    const isNeighbor = isDependent || isDependency;
    const dimmed = !hidden && ((Boolean(selectedVisible) && !isSelected && !isNeighbor) || (!selectedVisible && Boolean(query) && !isMatch));

    const classes = ['module-node-wrap'];
    if (isSelected) classes.push('is-selected');
    if (isMatch && !isSelected) classes.push('is-match');
    if (isDependent) classes.push('is-dependent');
    if (isDependency) classes.push('is-dependency');
    if (dimmed) classes.push('is-dimmed');

    return {
      ...node,
      hidden,
      className: classes.join(' '),
      selected: isSelected,
    };
  });

  const derivedEdges = edges.map((edge) => {
    const endHidden = hiddenNodeIds.has(edge.source) || hiddenNodeIds.has(edge.target);
    const touchesSelected = selectedVisible ? edge.source === selectedVisible || edge.target === selectedVisible : false;
    // Spec: when a node is selected, edges between two neighbors are dimmed too.
    // Only edges directly touching the selected node stay prominent.
    const dimmed = !endHidden && Boolean(selectedVisible) && !touchesSelected;
    const classes = [edge.data?.is_circular ? 'edge-circular' : 'edge-normal'];
    if (dimmed) classes.push('is-dimmed');
    if (touchesSelected) classes.push('is-active');

    return {
      ...edge,
      hidden: endHidden,
      className: classes.join(' '),
      animated: Boolean(edge.data?.is_circular),
    };
  });

  return {
    nodes: derivedNodes,
    edges: derivedEdges,
    hiddenNodeIds,
    matchIds,
    hasVisibleNodes: visibleIdSet.size > 0,
  };
}
