import type { ArchGraph, GraphNode } from '../types/graph';
import type { ImpactResult } from '../utils/impact';
import { formatImpactSummary } from '../utils/impact';
import { FunctionBreakdown } from './FunctionBreakdown';
import { ImpactSection } from './ImpactSection';

type Props = {
  graph: ArchGraph | null;
  selected: GraphNode | null;
  impact: ImpactResult | null;
  hiddenNodeIds: Set<string>;
  onSelectNode: (id: string) => void;
};

export function InspectorPanel({ graph, selected, impact, hiddenNodeIds, onSelectNode }: Props) {
  if (!graph) {
    return (
      <aside className="inspector" aria-label="Inspector panel">
        <h2>Inspector</h2>
        <p className="muted">Load a graph to inspect modules.</p>
      </aside>
    );
  }

  if (!selected) {
    const circularCount = graph.edges.filter((e) => e.is_circular).length;
    return (
      <aside className="inspector" aria-label="Inspector panel">
        <h2>Overview</h2>
        <div className="stat-grid">
          <div className="stat"><span className="stat-label">Files</span><div className="stat-value">{graph.summary.total_files}</div></div>
          <div className="stat"><span className="stat-label">Edges</span><div className="stat-value">{graph.summary.total_edges}</div></div>
          <div className="stat"><span className="stat-label">Circular edges</span><div className="stat-value">{circularCount}</div></div>
          <div className="stat"><span className="stat-label">Diagnostics</span><div className="stat-value">{graph.diagnostics.length}</div></div>
        </div>
        <p className="muted">Select a module to see its details and direct imports.</p>
        {graph.summary.cycles_truncated && (
          <div className="warning">Cycle list is truncated. Circular edge flags are complete.</div>
        )}
      </aside>
    );
  }

  return (
    <aside className="inspector" aria-label="Inspector panel">
      <h2>Module</h2>
      <div className="module-id">{selected.id}</div>
      <div className="module-path">{selected.path}</div>

      {impact && <p className="impact-summary">{formatImpactSummary(impact)}</p>}

      <div className="stat-grid">
        <div className="stat"><span className="stat-label">Lines of code</span><div className="stat-value">{selected.lines_of_code}</div></div>
        <div className="stat"><span className="stat-label">Functions</span><div className="stat-value">{selected.function_count}</div></div>
        <div className="stat"><span className="stat-label">Complexity</span><div className="stat-value">{selected.cyclomatic_complexity}</div></div>
        <div className="stat"><span className="stat-label">Fan-in / out</span><div className="stat-value">{selected.fan_in} / {selected.fan_out}</div></div>
      </div>

      <FunctionBreakdown functions={selected.functions} modulePath={selected.path} />

      <ImpactSection
        impact={impact}
        edges={graph.edges}
        hiddenNodeIds={hiddenNodeIds}
        onSelectNode={onSelectNode}
        showSummary={false}
      />

      <div className="section">
        <h3 className="section-title">External imports ({selected.external_imports.length})</h3>
        {selected.external_imports.length === 0 ? <div className="muted">None</div> : (
          <ul className="import-list">
            {selected.external_imports.map((imp, i) => (
              <li key={`${imp.module}-${imp.line}-${i}`} className="import-item">
                <span className="mono">{imp.module}</span>
                <span className="import-meta">{imp.category} · line {imp.line}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
}
