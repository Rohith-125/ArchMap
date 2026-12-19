import { useCallback, useEffect, useRef } from 'react';
import {
  Background,
  ReactFlow,
  type NodeMouseHandler,
  type OnNodesChange,
  type ReactFlowInstance,
} from '@xyflow/react';
import '@xyflow/react/style.css';
import type { ImportEdge, ModuleNode } from '../types/flow';
import { ModuleNode as ModuleNodeComponent } from './ModuleNode';
import { Legend } from './Legend';
import { NodeTooltip } from './NodeTooltip';
import { useNodeTooltip } from '../hooks/useNodeTooltip';

type Props = {
  nodes: ModuleNode[];
  edges: ImportEdge[];
  onNodesChange: OnNodesChange<ModuleNode>;
  onSelectNode: (id: string | null) => void;
  onResetFilters: () => void;
  showEmptyFilterState: boolean;
  showLegend: boolean;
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
  showLegend,
  focusNodeId,
  focusToken,
}: Props) {
  const instanceRef = useRef<ReactFlowInstance<ModuleNode, ImportEdge> | null>(null);
  const { tip, onNodeMouseEnter, onNodeMouseLeave, hide } = useNodeTooltip(150);

  const onNodeClick: NodeMouseHandler<ModuleNode> = useCallback(
    (_, node) => {
      hide();
      onSelectNode(node.id);
    },
    [hide, onSelectNode],
  );

  const onPaneClick = useCallback(() => {
    hide();
    onSelectNode(null);
  }, [hide, onSelectNode]);

  const onInit = useCallback((instance: ReactFlowInstance<ModuleNode, ImportEdge>) => {
    instanceRef.current = instance;
  }, []);

  const onZoomIn = useCallback(() => {
    instanceRef.current?.zoomIn({ duration: 150 });
  }, []);

  const onZoomOut = useCallback(() => {
    instanceRef.current?.zoomOut({ duration: 150 });
  }, []);

  useEffect(() => {
    const instance = instanceRef.current;
    if (!instance || !focusNodeId) return;
    const node = nodes.find((n) => n.id === focusNodeId);
    if (!node) return;
    const x = (node.position.x ?? 0) + (node.width ?? 200) / 2;
    const y = (node.position.y ?? 0) + (node.height ?? 56) / 2;
    void instance.setCenter(x, y, { zoom: Math.max(instance.getZoom(), 0.8), duration: 150 });
  }, [focusNodeId, focusToken, nodes]);

  const visibleNodeCount = nodes.reduce((count, n) => count + (n.hidden ? 0 : 1), 0);
  const visibleEdgeCount = edges.reduce((count, e) => count + (e.hidden ? 0 : 1), 0);

  useEffect(() => {
    const instance = instanceRef.current;
    if (!instance) return;
    const t = window.setTimeout(() => {
      void instance.fitView({ padding: '10%', duration: 120 });
    }, 30);
    return () => window.clearTimeout(t);
  }, [visibleNodeCount, visibleEdgeCount]);

  return (
    <div className="graph-canvas">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onNodeClick={onNodeClick}
        onPaneClick={onPaneClick}
        onNodeMouseEnter={onNodeMouseEnter}
        onNodeMouseLeave={onNodeMouseLeave}
        onNodeDragStart={hide}
        onMoveStart={hide}
        onInit={onInit}
        fitView
        fitViewOptions={{ padding: '10%' }}
        minZoom={0.1}
        maxZoom={2}
        forceColorMode="dark"
        onlyRenderVisibleElements
      >
        <Background color="#263140" gap={24} />
      </ReactFlow>
      <div className="graph-zoom-controls" aria-label="Zoom controls">
        <button type="button" aria-label="Zoom in" title="Zoom in" onClick={onZoomIn}>+</button>
        <button type="button" aria-label="Zoom out" title="Zoom out" onClick={onZoomOut}>-</button>
      </div>
      {showLegend && <Legend />}
      <NodeTooltip tip={tip} />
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
