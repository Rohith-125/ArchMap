import type { ArchGraph, GraphNode } from '../types/graph';

type Props = {
  graph: ArchGraph | null;
  selected: GraphNode | null;
  hiddenNodeIds: Set<string>;
  onSelectNode: (id: string) => void;
};

export function InspectorPanel({ graph, selected, hiddenNodeIds, onSelectNode }: Props) {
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

  const incoming = graph.edges.filter((e) => e.target === selected.id);
  const outgoing = graph.edges.filter((e) => e.source === selected.id);

  return (
    <aside className="inspector" aria-label="Inspector panel">
      <h2>Module</h2>
      <div className="module-id">{selected.id}</div>
      <div className="module-path">{selected.path}</div>

      <div className="stat-grid">
        <div className="stat"><span className="stat-label">Lines of code</span><div className="stat-value">{selected.lines_of_code}</div></div>
        <div className="stat"><span className="stat-label">Functions</span><div className="stat-value">{selected.function_count}</div></div>
        <div className="stat"><span className="stat-label">Complexity</span><div className="stat-value">{selected.cyclomatic_complexity}</div></div>
        <div className="stat"><span className="stat-label">Fan-in / out</span><div className="stat-value">{selected.fan_in} / {selected.fan_out}</div></div>
      </div>

      <div className="section">
        <h3 className="section-title">Incoming internal imports ({incoming.length})</h3>
        {incoming.length === 0 ? <div className="muted">None</div> : (
          <ul className="import-list">
            {incoming.map((edge) => {
              const hidden = hiddenNodeIds.has(edge.source);
              return (
                <li key={`${edge.source}->${edge.target}`} className="import-item">
                  <button type="button" className="import-link" disabled={hidden} onClick={() => onSelectNode(edge.source)} title={hidden ? 'Hidden by current filters' : `Select ${edge.source}`}>
                    {edge.source}
                  </button>
                  <span className="import-meta">line {edge.lines.join(', ')}</span>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="section">
        <h3 className="section-title">Outgoing internal imports ({outgoing.length})</h3>
        {outgoing.length === 0 ? <div className="muted">None</div> : (
          <ul className="import-list">
            {outgoing.map((edge) => {
              const hidden = hiddenNodeIds.has(edge.target);
              return (
                <li key={`${edge.source}->${edge.target}`} className="import-item">
                  <button type="button" className="import-link" disabled={hidden} onClick={() => onSelectNode(edge.target)} title={hidden ? 'Hidden by current filters' : `Select ${edge.target}`}>
                    {edge.target}
                  </button>
                  <span className="import-meta">line {edge.lines.join(', ')}</span>
                </li>
              );
            })}
          </ul>
        )}
      </div>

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
