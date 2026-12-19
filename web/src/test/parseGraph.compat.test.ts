import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseGraph } from '../utils/parseGraph';

function loadFixture(name: string): unknown {
  const path = resolve(process.cwd(), name);
  return JSON.parse(readFileSync(path, 'utf-8')) as unknown;
}

describe('parseGraph compatibility', () => {
  it('parses legacy qualname/line functions', () => {
    const graph = parseGraph(loadFixture('src/test/fixtures/legacy.json'));
    const fn = graph.nodes.flatMap((n) => n.functions).find((f) => f.name.length > 0);
    expect(fn).toBeDefined();
    expect(fn?.name).not.toBe('');
    expect(typeof fn?.lineno).toBe('number');
  });

  it('defaults missing functions/function_count/diagnostics/summary/fans', () => {
    const graph = parseGraph(loadFixture('src/test/fixtures/legacy.json'));
    expect(Array.isArray(graph.diagnostics)).toBe(true);
    expect(graph.summary.total_files).toBe(graph.nodes.length);
    expect(graph.summary.total_edges).toBe(graph.edges.length);
    const n0 = graph.nodes[0];
    expect(Array.isArray(n0.functions)).toBe(true);
    expect(n0.function_count).toBe(n0.functions.length);
    expect(Array.isArray(n0.external_imports)).toBe(true);
    expect(typeof n0.fan_in).toBe('number');
    expect(typeof n0.fan_out).toBe('number');
  });

  it('computes fan_in/fan_out when missing', () => {
    const graph = parseGraph({
      schema_version: '1.0',
      nodes: [
        { id: 'a', path: 'a.py' },
        { id: 'b', path: 'b.py' },
      ],
      edges: [
        { source: 'a', target: 'b', lines: [1] },
      ],
    });
    const a = graph.nodes.find((n) => n.id === 'a');
    const b = graph.nodes.find((n) => n.id === 'b');
    expect(a?.fan_out).toBe(1);
    expect(a?.fan_in).toBe(0);
    expect(b?.fan_in).toBe(1);
    expect(b?.fan_out).toBe(0);
  });

  it('throws on wrong types', () => {
    const sample = loadFixture('public/graph.json') as Record<string, unknown>;
    const nodes = (sample.nodes as Array<Record<string, unknown>>).map((n) => ({ ...n }));
    nodes[0] = { ...nodes[0], lines_of_code: 'x' };
    expect(() => parseGraph({ ...sample, nodes })).toThrow(/lines_of_code/);
  });

  it('throws on explicit schema version mismatch', () => {
    const sample = loadFixture('public/graph.json') as Record<string, unknown>;
    expect(() => parseGraph({ ...sample, schema_version: '2.0' })).toThrow(/schema_version/);
  });
});
