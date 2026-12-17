import type {
  ArchGraph,
  Diagnostic,
  DiagnosticKind,
  ExternalCategory,
  ExternalImport,
  FunctionMetric,
  GraphEdge,
  GraphNode,
  GraphSummary,
  ImportType,
} from '../types/graph';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function expectRecord(value: unknown, label: string): Record<string, unknown> {
  if (!isRecord(value)) throw new Error(`${label} must be an object.`);
  return value;
}

function expectString(value: unknown, label: string): string {
  if (typeof value !== 'string') throw new Error(`${label} must be a string.`);
  return value;
}

function expectBoolean(value: unknown, label: string): boolean {
  if (typeof value !== 'boolean') throw new Error(`${label} must be a boolean.`);
  return value;
}

function expectNumber(value: unknown, label: string, min = 0): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min) {
    throw new Error(`${label} must be an integer >= ${min}.`);
  }
  return value;
}

function expectArray(value: unknown, label: string): unknown[] {
  if (!Array.isArray(value)) throw new Error(`${label} must be an array.`);
  return value;
}

function expectOneOf<T extends string>(value: unknown, options: readonly T[], label: string): T {
  if (typeof value !== 'string' || !options.includes(value as T)) {
    throw new Error(`${label} must be one of: ${options.join(', ')}.`);
  }
  return value as T;
}

function parseFunctionMetric(value: unknown, label: string): FunctionMetric {
  const obj = expectRecord(value, label);
  return {
    qualname: expectString(obj.qualname, `${label}.qualname`),
    line: expectNumber(obj.line, `${label}.line`, 1),
    complexity: expectNumber(obj.complexity, `${label}.complexity`, 1),
  };
}

function parseExternalImport(value: unknown, label: string): ExternalImport {
  const obj = expectRecord(value, label);
  return {
    module: expectString(obj.module, `${label}.module`),
    category: expectOneOf<ExternalCategory>(obj.category, ['stdlib', 'third_party', 'unresolved'], `${label}.category`),
    line: expectNumber(obj.line, `${label}.line`, 1),
  };
}

function parseNode(value: unknown, index: number): GraphNode {
  const label = `nodes[${index}]`;
  const obj = expectRecord(value, label);
  return {
    id: expectString(obj.id, `${label}.id`),
    path: expectString(obj.path, `${label}.path`),
    lines_of_code: expectNumber(obj.lines_of_code, `${label}.lines_of_code`, 0),
    function_count: expectNumber(obj.function_count, `${label}.function_count`, 0),
    cyclomatic_complexity: expectNumber(obj.cyclomatic_complexity, `${label}.cyclomatic_complexity`, 1),
    fan_in: expectNumber(obj.fan_in, `${label}.fan_in`, 0),
    fan_out: expectNumber(obj.fan_out, `${label}.fan_out`, 0),
    functions: expectArray(obj.functions, `${label}.functions`).map((f, i) =>
      parseFunctionMetric(f, `${label}.functions[${i}]`),
    ),
    external_imports: expectArray(obj.external_imports, `${label}.external_imports`).map((e, i) =>
      parseExternalImport(e, `${label}.external_imports[${i}]`),
    ),
  };
}

function parseEdge(value: unknown, index: number): GraphEdge {
  const label = `edges[${index}]`;
  const obj = expectRecord(value, label);
  const lines = expectArray(obj.lines, `${label}.lines`).map((line, i) =>
    expectNumber(line, `${label}.lines[${i}]`, 1),
  );
  if (lines.length < 1) throw new Error(`${label}.lines must not be empty.`);
  return {
    source: expectString(obj.source, `${label}.source`),
    target: expectString(obj.target, `${label}.target`),
    import_type: expectOneOf<ImportType>(obj.import_type, ['absolute', 'relative'], `${label}.import_type`),
    is_circular: expectBoolean(obj.is_circular, `${label}.is_circular`),
    lines,
  };
}

function parseStringArray(value: unknown, label: string): string[] {
  return expectArray(value, label).map((item, i) => expectString(item, `${label}[${i}]`));
}

function parseSummary(value: unknown): GraphSummary {
  const obj = expectRecord(value, 'summary');
  return {
    total_files: expectNumber(obj.total_files, 'summary.total_files', 0),
    total_edges: expectNumber(obj.total_edges, 'summary.total_edges', 0),
    cycles: expectArray(obj.cycles, 'summary.cycles').map((cycle, i) =>
      parseStringArray(cycle, `summary.cycles[${i}]`),
    ),
    cycle_groups: expectArray(obj.cycle_groups, 'summary.cycle_groups').map((group, i) =>
      parseStringArray(group, `summary.cycle_groups[${i}]`),
    ),
    cycles_truncated: expectBoolean(obj.cycles_truncated, 'summary.cycles_truncated'),
  };
}

function parseDiagnostic(value: unknown, index: number): Diagnostic {
  const label = `diagnostics[${index}]`;
  const obj = expectRecord(value, label);
  return {
    path: expectString(obj.path, `${label}.path`),
    kind: expectOneOf<DiagnosticKind>(
      obj.kind,
      ['unreadable', 'decode_error', 'syntax_error', 'too_complex', 'module_collision'],
      `${label}.kind`,
    ),
    message: expectString(obj.message, `${label}.message`),
  };
}

export function parseGraph(input: unknown): ArchGraph {
  const obj = expectRecord(input, 'graph');
  const schema = expectString(obj.schema_version, 'schema_version');
  if (schema !== '1.0') {
    throw new Error(`schema_version must be "1.0" (got "${schema}").`);
  }

  const nodes = expectArray(obj.nodes, 'nodes').map(parseNode);
  const edges = expectArray(obj.edges, 'edges').map(parseEdge);
  const summary = parseSummary(obj.summary);
  const diagnostics = expectArray(obj.diagnostics, 'diagnostics').map(parseDiagnostic);

  const ids = new Set<string>();
  for (const node of nodes) {
    if (ids.has(node.id)) throw new Error(`Duplicate node id: "${node.id}".`);
    ids.add(node.id);
  }

  for (const edge of edges) {
    if (!ids.has(edge.source)) throw new Error(`Edge source "${edge.source}" does not match a node.`);
    if (!ids.has(edge.target)) throw new Error(`Edge target "${edge.target}" does not match a node.`);
  }

  return {
    schema_version: '1.0',
    nodes,
    edges,
    summary,
    diagnostics,
  };
}
