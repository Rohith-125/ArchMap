import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ReactFlowProvider, useNodesState } from '@xyflow/react';
import './styles/theme.css';
import { useGraphLoader } from './hooks/useGraphLoader';
import { buildElements } from './utils/buildElements';
import { layoutElements } from './utils/layout';
import { deriveView } from './utils/deriveView';
import { Toolbar } from './components/Toolbar';
import { GraphCanvas } from './components/GraphCanvas';
import { InspectorPanel } from './components/InspectorPanel';
import { DropZone } from './components/DropZone';
import type { ModuleNode, ViewState } from './types/flow';
import type { ArchGraph, GraphNode } from './types/graph';
import { isTestModule } from './utils/modules';

function initialView(): ViewState {
  return { selectedId: null, query: '', cyclesOnly: false, minComplexity: 1, hideTests: false };
}

function LoadedGraphView({
  graph,
  fileName,
  error,
  loading,
  onOpenFile,
  onClearGraph,
  onLoadSample,
}: {
  graph: ArchGraph | null;
  fileName: string | null;
  error: string | null;
  loading: boolean;
  onOpenFile: (file: File) => void;
  onClearGraph: () => void;
  onLoadSample: () => void;
}) {
  const built = useMemo(() => {
    if (!graph) return { nodes: [] as ModuleNode[], edges: [] };
    const { nodes, edges } = buildElements(graph);
    return { nodes: layoutElements(nodes, edges), edges };
  }, [graph]);

  const [nodes, setNodes, onNodesChange] = useNodesState<ModuleNode>(built.nodes);
  const [view, setView] = useState<ViewState>(initialView);
  const [showLegend, setShowLegend] = useState(false);
  const [focusNodeId, setFocusNodeId] = useState<string | null>(null);
  const [focusToken, setFocusToken] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Sync nodes when a new graph is loaded (component is keyed by loadId).
  useEffect(() => {
    setNodes(built.nodes);
  }, [built.nodes, setNodes]);

  const derived = useMemo(() => deriveView(nodes, built.edges, view), [nodes, built.edges, view]);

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

  const testCount = useMemo(() => (graph?.nodes ?? []).filter((n) => isTestModule(n)).length, [graph]);
  const testIds = useMemo(() => new Set((graph?.nodes ?? []).filter((n) => isTestModule(n)).map((n) => n.id)), [graph]);

  const circularEdgeCount = useMemo(() => (graph?.edges ?? []).filter((e) => e.is_circular).length, [graph]);
  const hasCycles = circularEdgeCount > 0;

  const selectedNode: GraphNode | null = useMemo(() => {
    if (!graph || !derived.selectedId) return null;
    return graph.nodes.find((n) => n.id === derived.selectedId) ?? null;
  }, [graph, derived.selectedId]);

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

  const onHideTestsChange = useCallback((hideTests: boolean) => {
    setView((v) => ({ ...v, hideTests }));
    setNodes((prev) => layoutElements(prev, built.edges, { excludeIds: hideTests ? testIds : undefined }));
  }, [setNodes, built.edges, testIds]);

  const onResetFilters = useCallback(() => {
    setView(initialView());
    setNodes((prev) => layoutElements(prev, built.edges, { excludeIds: undefined }));
  }, [setNodes, built.edges]);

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
        hideTests={view.hideTests}
        testCount={testCount}
        showLegend={showLegend}
        hasGraph={Boolean(graph)}
        onOpenFile={onOpenFile}
        onQueryChange={(query) => setView((v) => ({ ...v, query }))}
        onQuerySubmit={onQuerySubmit}
        onCyclesOnlyChange={(cyclesOnly) => setView((v) => ({ ...v, cyclesOnly }))}
        onMinComplexityChange={(minComplexity) => setView((v) => ({ ...v, minComplexity }))}
        onHideTestsChange={onHideTestsChange}
        onShowLegendChange={setShowLegend}
        onResetFilters={onResetFilters}
        onClearGraph={onClearGraph}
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
              showLegend={showLegend}
              focusNodeId={focusNodeId}
              focusToken={focusToken}
            />
          ) : (
            <div className="graph-canvas" />
          )}
          {showNoGraphState && (
            <DropZone
              loading={loading}
              onOpen={() => inputRef.current?.click()}
              onLoadSample={onLoadSample}
            />
          )}
          <input
            ref={inputRef}
            type="file"
            accept=".json,application/json"
            style={{ display: 'none' }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onOpenFile(file);
              e.currentTarget.value = '';
            }}
          />
        </div>

        <InspectorPanel
          graph={graph}
          selected={selectedNode}
          impact={derived.impact}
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
  const { state, loadFile, clearGraph, loadSample } = useGraphLoader();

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
        loading={state.loading}
        onOpenFile={(file) => void loadFile(file)}
        onClearGraph={clearGraph}
        onLoadSample={loadSample}
      />
    </ReactFlowProvider>
  );
}
