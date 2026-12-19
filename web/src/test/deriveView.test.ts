import { describe, expect, it } from 'vitest';
import { parseGraph } from '../utils/parseGraph';
import { buildElements } from '../utils/buildElements';
import { layoutElements } from '../utils/layout';
import { deriveView } from '../utils/deriveView';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

function load(name: string) {
  return parseGraph(JSON.parse(readFileSync(resolve(process.cwd(), name), 'utf-8')) as unknown);
}

describe('deriveView v1.1', () => {
  it('hides test modules and their edges', () => {
    const graph = load('public/graph.json');
    const built = buildElements(graph);
    const laid = layoutElements(built.nodes, built.edges);
    const view = deriveView(laid, built.edges, { selectedId: null, query: '', cyclesOnly: false, minComplexity: 1, hideTests: true });
    expect(view.nodes.some((n) => !n.hidden && n.data.id.startsWith('tests.'))).toBe(false);
    expect(view.edges.some((e) => !e.hidden && (e.source.startsWith('tests.') || e.target.startsWith('tests.')))).toBe(false);
  });

  it('marks impact classes for selected node', () => {
    const graph = load('public/graph.json');
    const built = buildElements(graph);
    const laid = layoutElements(built.nodes, built.edges);
    const view = deriveView(laid, built.edges, { selectedId: 'archmap.core.models', query: '', cyclesOnly: false, minComplexity: 1, hideTests: false });
    expect(view.selectedId).toBe('archmap.core.models');
    expect(view.impact?.directDependents.length).toBe(9);
    const dep = view.nodes.find((n) => n.id === 'archmap.core.graph');
    expect(dep?.className).toContain('is-dependent');
    // archmap.cli reaches core.models through archmap.pipeline, so it is indirect.
    const indirect = view.nodes.find((n) => n.id === 'archmap.cli');
    expect(indirect?.className).toContain('is-indirect');
    const unrelated = view.nodes.find((n) => n.id === 'archmap');
    expect(unrelated?.className).toContain('is-dimmed');
  });

  it('clears selection when selected node is hidden', () => {
    const graph = load('public/graph.json');
    const built = buildElements(graph);
    const laid = layoutElements(built.nodes, built.edges);
    const view = deriveView(laid, built.edges, { selectedId: 'tests.test_cli', query: '', cyclesOnly: false, minComplexity: 1, hideTests: true });
    expect(view.selectedId).toBeNull();
  });
});
