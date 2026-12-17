import { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  Background,
  Controls,
  ReactFlow,
  type NodeMouseHandler,
  type OnNodesChange,
  type ReactFlowInstance,
} from '@xyflow/react';
import '@xyflow/react/style.css';
import type { ImportEdge, ModuleNode } from '../types/flow';
import { ModuleNode as ModuleNodeComponent } from './ModuleNode';
import { Legend } from './Legend';

type Props = {
  nodes: ModuleNode[];
  edges: ImportEdge[];
  onNodesChange: OnNodesChange<ModuleNode>;
  onSelectNode: (id: string | null) => void;
  onResetFilters: () => void;
  showEmptyFilterState: boolean;
  focusNodeId: string | null;
  focusToken: number;
};

const nodeTypes = { module: ModuleNodeComponent };

export function GraphCanvas({
  nodes,
  edges,
  onNodesChange,
  onSelectNode,
  onResetFilters,
  showEmptyFilterState,
  focusNodeId,
  focusToken,
}: Props) {
  const instanceRef = useRef<ReactFlowInstance<ModuleNode, ImportEdge> | null>(null);

  const onNodeClick: NodeMouseHandler<ModuleNode> = useCallback(
    (_, node) => {
      onSelectNode(node.id);
    },
    [onSelectNode],
  );

  const onPaneClick = useCallback(() => {
    onSelectNode(null);
  }, [onSelectNode]);

  const onInit = useCallback((instance: ReactFlowInstance<ModuleNode, ImportEdge>) => {
    instanceRef.current = instance;
  }, []);

  useEffect(() => {
    const instance = instanceRef.current;
    if (!instance || !focusNodeId) return;
    const node = nodes.find((n) => n.id === focusNodeId);
    if (!node) return;
    // Center on node.
    const x = (node.position.x ?? 0) + (node.width ?? 200) / 2;
    const y = (node.position.y ?? 0) + (node.height ?? 56) / 2;
    void instance.setCenter(x, y, { zoom: Math.max(instance.getZoom(), 0.8), duration: 150 });
  }, [focusNodeId, focusToken, nodes]);

  const visibleNodeCount = nodes.reduce((count, n) => count + (n.hidden ? 0 : 1), 0);
  const visibleEdgeCount = edges.reduce((count, e) => count + (e.hidden ? 0 : 1), 0);

  useEffect(() => {
    // When filters change node visibility, keep view usable.
    const instance = instanceRef.current;
    if (!instance) return;
    // Small delay lets React Flow apply hidden changes.
    const t = window.setTimeout(() => {
      void instance.fitView({ padding: '10%', duration: 120 });
    }, 30);
    return () => window.clearTimeout(t);
  }, [visibleNodeCount, visibleEdgeCount]);

  const proOptions = useMemo(() => ({ hideAttribution: true }), []);

  return (
    <div className="graph-canvas">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onNodeClick={onNodeClick}
        onPaneClick={onPaneClick}
        onInit={onInit}
        fitView
        fitViewOptions={{ padding: '10%' }}
        minZoom={0.1}
        maxZoom={2}
        forceColorMode="dark"
        proOptions={proOptions}
        onlyRenderVisibleElements
      >
        <Background color="#263140" gap={24} />
        <Controls />
      </ReactFlow>
      <Legend />
      {showEmptyFilterState && (
        <div className="empty-state">
          <div className="empty-card">
            <h2>No modules match these filters</h2>
            <p>Try lowering the complexity threshold, turning off cycles-only, or clearing the search.</p>
            <div style={{ marginTop: 12 }}>
              <button type="button" onClick={onResetFilters}>Reset filters</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
