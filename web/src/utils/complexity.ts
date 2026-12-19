import type { FunctionMetric } from '../types/graph';

export type Severity = 'ok' | 'warn' | 'high';
export const FUNCTION_WARN = 10;   // > 10  -> warn
export const FUNCTION_HIGH = 20;   // > 20  -> high

export function functionSeverity(complexity: number): Severity {
  if (complexity > FUNCTION_HIGH) return 'high';
  if (complexity > FUNCTION_WARN) return 'warn';
  return 'ok';
}

export function sortFunctions(fns: readonly FunctionMetric[]): FunctionMetric[] {
  return [...fns].sort((a, b) => (b.complexity - a.complexity) || (a.lineno - b.lineno) || a.name.localeCompare(b.name));
}
