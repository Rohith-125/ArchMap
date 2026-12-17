export type ExternalCategory = 'stdlib' | 'third_party' | 'unresolved';
export type ImportType = 'absolute' | 'relative';
export type DiagnosticKind =
  | 'unreadable'
  | 'decode_error'
  | 'syntax_error'
  | 'too_complex'
  | 'module_collision';

export type FunctionMetric = {
  qualname: string;
  line: number;
  complexity: number;
};

export type ExternalImport = {
  module: string;
  category: ExternalCategory;
  line: number;
};

export type GraphNode = {
  id: string;
  path: string;
  lines_of_code: number;
  function_count: number;
  cyclomatic_complexity: number;
  fan_in: number;
  fan_out: number;
  functions: FunctionMetric[];
  external_imports: ExternalImport[];
};

export type GraphEdge = {
  source: string;
  target: string;
  import_type: ImportType;
  is_circular: boolean;
  lines: number[];
};

export type GraphSummary = {
  total_files: number;
  total_edges: number;
  cycles: string[][];
  cycle_groups: string[][];
  cycles_truncated: boolean;
};

export type Diagnostic = {
  path: string;
  kind: DiagnosticKind;
  message: string;
};

export type ArchGraph = {
  schema_version: '1.0';
  nodes: GraphNode[];
  edges: GraphEdge[];
  summary: GraphSummary;
  diagnostics: Diagnostic[];
};
