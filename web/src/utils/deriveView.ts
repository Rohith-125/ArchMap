import type { ImportEdge, ModuleNode, ViewState } from '../types/flow';
import { buildAdjacencyIndex, computeImpact } from './impact';
import type { ImpactResult } from './impact';
import { isTestModule } from './modules';

export type DerivedView = {
  nodes: ModuleNode[];
  edges: ImportEdge[];
  hiddenNodeIds: Set<string>;
  matchIds: Set<string>;
  hasVisibleNodes: boolean;
  selectedId: string | null;
  impact: ImpactResult | null;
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
  const scopeIds = new Set<string>();

  for (const node of nodes) {
    const isMatch = matchesQuery(node, query);
    if (isMatch) matchIds.add(node.id);

    const hiddenByTests = view.hideTests && isTestModule(node.data);
    const hiddenByCycle = view.cyclesOnly && !circularNodeIds.has(node.id);
    const hiddenByComplexity = node.data.cyclomatic_complexity < view.minComplexity;
    if (hiddenByCycle || hiddenByComplexity || hiddenByTests) hiddenNodeIds.add(node.id);
    if (!hiddenByTests) scopeIds.add(node.id);
  }

  const visibleIdSet = new Set(nodes.filter((n) => !hiddenNodeIds.has(n.id)).map((n) => n.id));
  const selectedVisible = view.selectedId && visibleIdSet.has(view.selectedId) ? view.selectedId : null;
  const index = buildAdjacencyIndex(edges, scopeIds);
  const impact = selectedVisible ? computeImpact(selectedVisible, index, scopeIds.size) : null;
  const upstream = impact?.dependentHops ?? new Map<string, number>();
  const downstream = new Set(impact?.directDependencies ?? []);

  const derivedNodes = nodes.map((node) => {
    const hidden = hiddenNodeIds.has(node.id);
    const isSelected = selectedVisible === node.id;
    const isMatch = matchIds.has(node.id);
    const upstreamHop = upstream.get(node.id);
    const isDependent = upstreamHop === 1;
    const isIndirect = (upstreamHop ?? 0) >= 2;
    const isDependency = downstream.has(node.id);
    const isNeighbor = isDependent || isIndirect || isDependency;
    const dimmed = !hidden && ((Boolean(selectedVisible) && !isSelected && !isNeighbor) || (!selectedVisible && Boolean(query) && !isMatch));

    const classes = ['module-node-wrap'];
    if (isSelected) classes.push('is-selected');
    if (isMatch && !isSelected) classes.push('is-match');
    if (isDependent) classes.push('is-dependent');
    if (isIndirect) classes.push('is-indirect');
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
    const sourceHop = upstream.get(edge.source);
    const targetHop = upstream.get(edge.target);
    // Upstream path edges connect longer-hop dependents to shorter-hop dependents.
    const pathEdge = Boolean(selectedVisible)
      && upstream.has(edge.source)
      && upstream.has(edge.target)
      && (sourceHop ?? 0) === (targetHop ?? 0) + 1;
    const dimmed = !endHidden && Boolean(selectedVisible) && !touchesSelected && !pathEdge;
    const classes = [edge.data?.is_circular ? 'edge-circular' : 'edge-normal'];
    if (dimmed) classes.push('is-dimmed');
    if (touchesSelected) classes.push('is-active');
    if (pathEdge) classes.push('is-path');

    return {
      ...edge,
      hidden: endHidden,
      className: classes.join(' '),
      animated: Boolean(edge.data?.is_circular),
      zIndex: touchesSelected ? 10 : pathEdge ? 5 : 0,
    };
  });

  return {
    nodes: derivedNodes,
    edges: derivedEdges,
    hiddenNodeIds,
    matchIds,
    hasVisibleNodes: visibleIdSet.size > 0,
    selectedId: selectedVisible,
    impact,
  };
}
