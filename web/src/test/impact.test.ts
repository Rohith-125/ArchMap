import { describe, expect, it } from 'vitest';
import { buildAdjacencyIndex, bfsHops, computeImpact, formatImpactSummary } from '../utils/impact';
import { parseGraph } from '../utils/parseGraph';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

function loadSample() {
  return parseGraph(JSON.parse(readFileSync(resolve(process.cwd(), 'public/graph.json'), 'utf-8')) as unknown);
}

describe('impact', () => {
  it('walks upstream chain with hop counts', () => {
    const idx = buildAdjacencyIndex([
      { source: 'a', target: 'b' },
      { source: 'b', target: 'c' },
      { source: 'c', target: 'd' },
    ]);
    const r = computeImpact('d', idx, 4);
    expect(r.directDependents).toEqual(['c']);
    expect(r.indirectDependents).toEqual(['b', 'a']);
    expect(r.dependentHops.get('c')).toBe(1);
    expect(r.dependentHops.get('b')).toBe(2);
    expect(r.dependentHops.get('a')).toBe(3);
  });

  it('uses shortest hop in diamond', () => {
    const idx = buildAdjacencyIndex([
      { source: 'a', target: 'b' },
      { source: 'a', target: 'c' },
      { source: 'b', target: 'd' },
      { source: 'c', target: 'd' },
    ]);
    const r = computeImpact('d', idx, 4);
    expect(r.directDependents).toEqual(['b', 'c']);
    expect(r.indirectDependents).toEqual(['a']);
    expect(r.dependentHops.get('a')).toBe(2);
  });

  it('handles cycles without including start', () => {
    const idx = buildAdjacencyIndex([
      { source: 'a', target: 'b' },
      { source: 'b', target: 'c' },
      { source: 'c', target: 'a' },
    ]);
    const hops = bfsHops('a', idx.dependents);
    expect(hops.has('a')).toBe(false);
    expect(hops.get('c')).toBe(1);
    expect(hops.get('b')).toBe(2);
  });

  it('ignores self-loops in results and dedupes duplicates', () => {
    const idx = buildAdjacencyIndex([
      { source: 'a', target: 'a' },
      { source: 'b', target: 'a' },
      { source: 'b', target: 'a' },
    ], new Set(['a', 'b']));
    const r = computeImpact('a', idx, 2);
    expect(r.directDependents).toEqual(['b']);
    expect(r.impactedCount).toBe(1);
  });

  it('respects scope filter', () => {
    const idx = buildAdjacencyIndex([
      { source: 'a', target: 'b' },
      { source: 'x', target: 'b' },
    ], new Set(['a', 'b']));
    const r = computeImpact('b', idx, 2);
    expect(r.directDependents).toEqual(['a']);
    expect(r.impactedCount).toBe(1);
  });

  it('gives 0% when the scope has no other modules', () => {
    const idx = buildAdjacencyIndex([{ source: 'a', target: 'a' }], new Set(['a']));
    const r = computeImpact('a', idx, 1);
    expect(r.scopeSize).toBe(0);
    expect(r.impactPercent).toBe(0);
    expect(r.impactedCount).toBe(0);
  });

  it('formats summary cases', () => {
    expect(formatImpactSummary({ selectedId: 'x', directDependents: [], indirectDependents: [], dependentHops: new Map(), directDependencies: [], impactedCount: 0, scopeSize: 19, impactPercent: 0 })).toContain('No other modules');
    expect(formatImpactSummary({ selectedId: 'x', directDependents: ['a'], indirectDependents: [], dependentHops: new Map(), directDependencies: [], impactedCount: 1, scopeSize: 200, impactPercent: 0.5 })).toContain('(<1%)');
    expect(formatImpactSummary({ selectedId: 'x', directDependents: ['a', 'b'], indirectDependents: [], dependentHops: new Map(), directDependencies: [], impactedCount: 2, scopeSize: 4, impactPercent: 50 })).toBe('Impacts 2 of 4 modules (50%)');
  });

  it('matches sample graph expectations for archmap.core.models', () => {
    const graph = loadSample();
    const scope = new Set(graph.nodes.map((n) => n.id));
    const idx = buildAdjacencyIndex(graph.edges, scope);
    const r = computeImpact('archmap.core.models', idx, scope.size);
    expect(r.directDependents.length).toBe(9);
    expect(r.impactedCount).toBeGreaterThanOrEqual(9);
  });
});
