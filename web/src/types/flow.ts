import type { Edge, Node } from '@xyflow/react';
import type { GraphEdge, GraphNode } from './graph';

export type ModuleNodeData = GraphNode & {
  [key: string]: unknown;
};

export type ModuleNode = Node<ModuleNodeData, 'module'>;

export type ImportEdgeData = GraphEdge & {
  [key: string]: unknown;
};

export type ImportEdge = Edge<ImportEdgeData>;

export type ViewState = {
  selectedId: string | null;
  query: string;
  cyclesOnly: boolean;
  minComplexity: number;
  hideTests: boolean;
};
