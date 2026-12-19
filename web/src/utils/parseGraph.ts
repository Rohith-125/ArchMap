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

function optionalNumber(value: unknown, label: string, fallback: number, min = 0): number {
  if (value === undefined || value === null) return fallback;
  return expectNumber(value, label, min);
}

function parseFunctionMetric(value: unknown, label: string): FunctionMetric {
  const obj = expectRecord(value, label);
  const nameValue = obj.name ?? (obj as Record<string, unknown>).qualname;
  const lineValue = obj.lineno ?? (obj as Record<string, unknown>).line;
  return {
    name: expectString(nameValue, `${label}.name`),
    lineno: expectNumber(lineValue, `${label}.lineno`, 1),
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

function parseNode(value: unknown, index: number, fanIn: number, fanOut: number): GraphNode {
  const label = `nodes[${index}]`;
  const obj = expectRecord(value, label);
  const functionsRaw = obj.functions;
  const functions = functionsRaw === undefined || functionsRaw === null
    ? []
    : expectArray(functionsRaw, `${label}.functions`).map((f, i) => parseFunctionMetric(f, `${label}.functions[${i}]`));
  const externalImportsRaw = obj.external_imports;
  const externalImports = externalImportsRaw === undefined || externalImportsRaw === null
    ? []
    : expectArray(externalImportsRaw, `${label}.external_imports`).map((e, i) => parseExternalImport(e, `${label}.external_imports[${i}]`));
  const functionCount = obj.function_count === undefined || obj.function_count === null
    ? functions.length
    : expectNumber(obj.function_count, `${label}.function_count`, 0);

  return {
    id: expectString(obj.id, `${label}.id`),
    path: expectString(obj.path, `${label}.path`),
    lines_of_code: optionalNumber(obj.lines_of_code, `${label}.lines_of_code`, 0, 0),
    function_count: functionCount,
    cyclomatic_complexity: optionalNumber(obj.cyclomatic_complexity, `${label}.cyclomatic_complexity`, 1, 1),
    fan_in: obj.fan_in === undefined || obj.fan_in === null ? fanIn : expectNumber(obj.fan_in, `${label}.fan_in`, 0),
    fan_out: obj.fan_out === undefined || obj.fan_out === null ? fanOut : expectNumber(obj.fan_out, `${label}.fan_out`, 0),
    functions,
    external_imports: externalImports,
  };
}

function parseEdge(value: unknown, index: number): GraphEdge {
  const label = `edges[${index}]`;
  const obj = expectRecord(value, label);
  const linesRaw = obj.lines;
  const lines = linesRaw === undefined || linesRaw === null
    ? []
    : expectArray(linesRaw, `${label}.lines`).map((line, i) => expectNumber(line, `${label}.lines[${i}]`, 1));
  return {
    source: expectString(obj.source, `${label}.source`),
    target: expectString(obj.target, `${label}.target`),
    import_type: obj.import_type === undefined || obj.import_type === null
      ? 'absolute'
      : expectOneOf<ImportType>(obj.import_type, ['absolute', 'relative'], `${label}.import_type`),
    is_circular: obj.is_circular === undefined || obj.is_circular === null
      ? false
      : expectBoolean(obj.is_circular, `${label}.is_circular`),
    lines,
  };
}

function parseStringArray(value: unknown, label: string): string[] {
  return expectArray(value, label).map((item, i) => expectString(item, `${label}[${i}]`));
}

function parseSummary(value: unknown, nodeCount: number, edgeCount: number): GraphSummary {
  if (value === undefined || value === null) {
    return {
      total_files: nodeCount,
      total_edges: edgeCount,
      cycles: [],
      cycle_groups: [],
      cycles_truncated: false,
    };
  }
  const obj = expectRecord(value, 'summary');
  return {
    total_files: optionalNumber(obj.total_files, 'summary.total_files', nodeCount, 0),
    total_edges: optionalNumber(obj.total_edges, 'summary.total_edges', edgeCount, 0),
    cycles: obj.cycles === undefined || obj.cycles === null
      ? []
      : expectArray(obj.cycles, 'summary.cycles').map((cycle, i) => parseStringArray(cycle, `summary.cycles[${i}]`)),
    cycle_groups: obj.cycle_groups === undefined || obj.cycle_groups === null
      ? []
      : expectArray(obj.cycle_groups, 'summary.cycle_groups').map((group, i) => parseStringArray(group, `summary.cycle_groups[${i}]`)),
    cycles_truncated: obj.cycles_truncated === undefined || obj.cycles_truncated === null
      ? false
      : expectBoolean(obj.cycles_truncated, 'summary.cycles_truncated'),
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
  const schema = obj.schema_version === undefined || obj.schema_version === null
    ? '1.0'
    : expectString(obj.schema_version, 'schema_version');
  if (schema !== '1.0') {
    throw new Error(`schema_version must be "1.0" (got "${schema}").`);
  }

  const edges = expectArray(obj.edges, 'edges').map(parseEdge);
  const nodesRaw = expectArray(obj.nodes, 'nodes');

  const ids = new Set<string>();
  for (let i = 0; i < nodesRaw.length; i++) {
    const nodeObj = expectRecord(nodesRaw[i], `nodes[${i}]`);
    const id = expectString(nodeObj.id, `nodes[${i}].id`);
    if (ids.has(id)) throw new Error(`Duplicate node id: "${id}".`);
    ids.add(id);
  }

  for (const edge of edges) {
    if (!ids.has(edge.source)) throw new Error(`Edge source "${edge.source}" does not match a node.`);
    if (!ids.has(edge.target)) throw new Error(`Edge target "${edge.target}" does not match a node.`);
  }

  const fanIn = new Map<string, Set<string>>();
  const fanOut = new Map<string, Set<string>>();
  for (const id of ids) {
    fanIn.set(id, new Set<string>());
    fanOut.set(id, new Set<string>());
  }
  for (const edge of edges) {
    if (edge.source === edge.target) continue;
    fanOut.get(edge.source)?.add(edge.target);
    fanIn.get(edge.target)?.add(edge.source);
  }

  const nodes = nodesRaw.map((node, i) => {
    const nodeObj = expectRecord(node, `nodes[${i}]`);
    const id = expectString(nodeObj.id, `nodes[${i}].id`);
    return parseNode(node, i, fanIn.get(id)?.size ?? 0, fanOut.get(id)?.size ?? 0);
  });

  const summary = parseSummary(obj.summary, nodes.length, edges.length);
  const diagnostics = obj.diagnostics === undefined || obj.diagnostics === null
    ? []
    : expectArray(obj.diagnostics, 'diagnostics').map(parseDiagnostic);

  return {
    schema_version: '1.0',
    nodes,
    edges,
    summary,
    diagnostics,
  };
}
