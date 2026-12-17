import { useCallback, useEffect, useMemo, useState } from 'react';
import { ReactFlowProvider, useNodesState } from '@xyflow/react';
import './styles/theme.css';
import { useGraphLoader } from './hooks/useGraphLoader';
import { buildElements } from './utils/buildElements';
import { layoutElements } from './utils/layout';
import { deriveView } from './utils/deriveView';
import { Toolbar } from './components/Toolbar';
import { GraphCanvas } from './components/GraphCanvas';
import { InspectorPanel } from './components/InspectorPanel';
import type { ModuleNode, ViewState } from './types/flow';
import type { ArchGraph, GraphNode } from './types/graph';

function initialView(): ViewState {
  return { selectedId: null, query: '', cyclesOnly: false, minComplexity: 1 };
}

function LoadedGraphView({
  graph,
  fileName,
  error,
  onOpenFile,
}: {
  graph: ArchGraph | null;
  fileName: string | null;
  error: string | null;
  onOpenFile: (file: File) => void;
}) {
  const built = useMemo(() => {
    if (!graph) return { nodes: [] as ModuleNode[], edges: [] };
    const { nodes, edges } = buildElements(graph);
    return { nodes: layoutElements(nodes, edges), edges };
  }, [graph]);

  const [nodes, , onNodesChange] = useNodesState<ModuleNode>(built.nodes);
  const [view, setView] = useState<ViewState>(initialView);
  const [focusNodeId, setFocusNodeId] = useState<string | null>(null);
  const [focusToken, setFocusToken] = useState(0);

  const hiddenNodeIds = useMemo(() => {
    const circularNodeIds = new Set<string>();
    for (const edge of built.edges) {
      if (edge.data?.is_circular) {
        circularNodeIds.add(edge.source);
        circularNodeIds.add(edge.target);
      }
    }
    const hidden = new Set<string>();
    for (const node of nodes) {
      const hiddenByCycle = view.cyclesOnly && !circularNodeIds.has(node.id);
      const hiddenByComplexity = node.data.cyclomatic_complexity < view.minComplexity;
      if (hiddenByCycle || hiddenByComplexity) hidden.add(node.id);
    }
    return hidden;
  }, [nodes, built.edges, view.cyclesOnly, view.minComplexity]);

  const effectiveSelectedId = view.selectedId && hiddenNodeIds.has(view.selectedId) ? null : view.selectedId;
  const effectiveView = useMemo(() => ({ ...view, selectedId: effectiveSelectedId }), [view, effectiveSelectedId]);
  const derived = useMemo(() => deriveView(nodes, built.edges, effectiveView), [nodes, built.edges, effectiveView]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setView((v) => ({ ...v, selectedId: null }));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const maxComplexity = useMemo(() => {
    const vals = (graph?.nodes ?? []).map((n) => n.cyclomatic_complexity);
    return Math.max(1, ...vals);
  }, [graph]);

  const circularEdgeCount = useMemo(() => (graph?.edges ?? []).filter((e) => e.is_circular).length, [graph]);
  const hasCycles = circularEdgeCount > 0;

  const selectedNode: GraphNode | null = useMemo(() => {
    if (!graph || !effectiveSelectedId) return null;
    return graph.nodes.find((n) => n.id === effectiveSelectedId) ?? null;
  }, [graph, effectiveSelectedId]);

  const onSelectNode = useCallback((id: string | null) => {
    setView((v) => ({ ...v, selectedId: id }));
  }, []);

  const onQuerySubmit = useCallback(() => {
    const q = view.query.trim().toLowerCase();
    if (!q) return;
    const first = derived.nodes.find(
      (n) => !n.hidden && (n.data.id.toLowerCase().includes(q) || n.data.path.toLowerCase().includes(q)),
    );
    if (first) {
      setView((v) => ({ ...v, selectedId: first.id }));
      setFocusNodeId(first.id);
      setFocusToken((t) => t + 1);
    }
  }, [derived.nodes, view.query]);

  const onResetFilters = useCallback(() => {
    setView(initialView());
  }, []);

  const showEmptyFilterState = Boolean(graph) && !derived.hasVisibleNodes;
  const showNoGraphState = !graph;

  return (
    <div className="app">
      <Toolbar
        fileName={fileName}
        totalFiles={graph?.summary.total_files ?? 0}
        totalEdges={graph?.summary.total_edges ?? 0}
        circularEdgeCount={circularEdgeCount}
        hasCycles={hasCycles}
        query={view.query}
        cyclesOnly={view.cyclesOnly}
        minComplexity={view.minComplexity}
        maxComplexity={maxComplexity}
        onOpenFile={onOpenFile}
        onQueryChange={(query) => setView((v) => ({ ...v, query }))}
        onQuerySubmit={onQuerySubmit}
        onCyclesOnlyChange={(cyclesOnly) => setView((v) => ({ ...v, cyclesOnly }))}
        onMinComplexityChange={(minComplexity) => setView((v) => ({ ...v, minComplexity }))}
        onResetFilters={onResetFilters}
      />
      {error && <div className="error-banner" role="alert">{error}</div>}

      <div className="workspace">
        <div className="canvas-shell">
          {graph ? (
            <GraphCanvas
              nodes={derived.nodes}
              edges={derived.edges}
              onNodesChange={onNodesChange}
              onSelectNode={onSelectNode}
              onResetFilters={onResetFilters}
              showEmptyFilterState={showEmptyFilterState}
              focusNodeId={focusNodeId}
              focusToken={focusToken}
            />
          ) : (
            <div className="graph-canvas" />
          )}
          {showNoGraphState && (
            <div className="empty-state">
              <div className="empty-card">
                <h2>No graph loaded</h2>
                <p>Drop a graph.json here, or open one.</p>
              </div>
            </div>
          )}
        </div>

        <InspectorPanel
          graph={graph}
          selected={selectedNode}
          hiddenNodeIds={derived.hiddenNodeIds}
          onSelectNode={(id) => {
            if (derived.hiddenNodeIds.has(id)) return;
            setView((v) => ({ ...v, selectedId: id }));
            setFocusNodeId(id);
            setFocusToken((t) => t + 1);
          }}
        />
      </div>
    </div>
  );
}

export default function App() {
  const { state, loadFile } = useGraphLoader();

  useEffect(() => {
    const onDragOver = (e: DragEvent) => {
      if (e.dataTransfer?.types?.includes('Files')) e.preventDefault();
    };
    const onDrop = (e: DragEvent) => {
      if (e.dataTransfer?.files?.length) {
        e.preventDefault();
        const file = e.dataTransfer.files[0];
        if (file) void loadFile(file);
      }
    };
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('drop', onDrop);
    };
  }, [loadFile]);

  return (
    <ReactFlowProvider>
      <LoadedGraphView
        key={state.loadId}
        graph={state.graph}
        fileName={state.fileName}
        error={state.error}
        onOpenFile={(file) => void loadFile(file)}
      />
    </ReactFlowProvider>
  );
}
