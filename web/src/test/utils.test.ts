import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseGraph } from '../utils/parseGraph';
import { buildElements } from '../utils/buildElements';
import { layoutElements } from '../utils/layout';
import { getNeighborhood } from '../utils/neighborhood';
import { deriveView } from '../utils/deriveView';

function loadFixture(name: string): unknown {
  const path = resolve(process.cwd(), name);
  return JSON.parse(readFileSync(path, 'utf-8')) as unknown;
}

describe('parseGraph', () => {
  it('parses the repo sample graph', () => {
    const graph = parseGraph(loadFixture('public/graph.json'));
    expect(graph.schema_version).toBe('1.0');
    expect(graph.nodes.length).toBe(20);
    expect(graph.edges.length).toBe(27);
  });

  it('parses the cyclic fixture', () => {
    const graph = parseGraph(loadFixture('src/test/fixtures/cyclic.json'));
    expect(graph.edges.filter((e) => e.is_circular).length).toBe(3);
  });

  it('rejects bad schema version', () => {
    const sample = loadFixture('public/graph.json') as Record<string, unknown>;
    expect(() => parseGraph({ ...sample, schema_version: '2.0' })).toThrow(/schema_version/);
  });

  it('rejects dangling edges', () => {
    const sample = loadFixture('public/graph.json') as Record<string, unknown>;
    const edges = (sample.edges as unknown[]).slice();
    edges.push({ source: 'nope', target: 'also-nope', import_type: 'absolute', is_circular: false, lines: [1] });
    expect(() => parseGraph({ ...sample, edges })).toThrow(/does not match a node/);
  });
});

describe('graph logic', () => {
  it('computes direct neighborhood for archmap.core.models', () => {
    const graph = parseGraph(loadFixture('public/graph.json'));
    const { edges } = buildElements(graph);
    const hood = getNeighborhood('archmap.core.models', edges);
    expect(hood.dependents.size).toBe(9);
    expect(hood.dependencies.size).toBe(0);
  });

  it('cycles-only filter on fixture leaves 3 nodes and 3 edges', () => {
    const graph = parseGraph(loadFixture('src/test/fixtures/cyclic.json'));
    const built = buildElements(graph);
    const laidOut = layoutElements(built.nodes, built.edges);
    const view = deriveView(laidOut, built.edges, {
      selectedId: null,
      query: '',
      cyclesOnly: true,
      minComplexity: 1,
      hideTests: false,
    });
    expect(view.nodes.filter((n) => !n.hidden).length).toBe(3);
    expect(view.edges.filter((e) => !e.hidden).length).toBe(3);
  });

  it('complexity threshold 26 on sample leaves 4 nodes and 1 edge', () => {
    const graph = parseGraph(loadFixture('public/graph.json'));
    const built = buildElements(graph);
    const laidOut = layoutElements(built.nodes, built.edges);
    const view = deriveView(laidOut, built.edges, {
      selectedId: null,
      query: '',
      cyclesOnly: false,
      minComplexity: 26,
      hideTests: false,
    });
    expect(view.nodes.filter((n) => !n.hidden).length).toBe(4);
    expect(view.edges.filter((e) => !e.hidden).length).toBe(1);
  });
});

