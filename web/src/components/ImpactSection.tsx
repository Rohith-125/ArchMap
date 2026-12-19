import type { ImpactResult } from '../utils/impact';
import { formatImpactSummary } from '../utils/impact';
import type { GraphEdge } from '../types/graph';

type Props = {
  impact: ImpactResult | null;
  edges: GraphEdge[];
  hiddenNodeIds: Set<string>;
  onSelectNode: (id: string) => void;
  showSummary?: boolean;
};

function linesFor(edges: GraphEdge[], source: string, target: string): string {
  const lines = edges
    .filter((e) => e.source === source && e.target === target)
    .flatMap((e) => e.lines);
  if (lines.length === 0) return 'line n/a';
  return `line ${lines.join(', ')}`;
}

export function ImpactSection({ impact, edges, hiddenNodeIds, onSelectNode, showSummary = true }: Props) {
  if (!impact) return null;
  return (
    <div className="section impact-section">
      <h3 className="section-title">Impact</h3>
      {showSummary && <p className="impact-summary">{formatImpactSummary(impact)}</p>}

      <div className="impact-group">
        <div className="impact-group-title">Direct dependents ({impact.directDependents.length})</div>
        {impact.directDependents.length === 0 ? <div className="muted">None</div> : (
          <ul className="import-list">
            {impact.directDependents.map((id) => {
              const hidden = hiddenNodeIds.has(id);
              return (
                <li key={`dep-${id}`} className="import-item">
                  <button type="button" className="import-link" disabled={hidden} onClick={() => onSelectNode(id)} title={hidden ? 'Hidden by current filters' : `Select ${id}`}>{id}</button>
                  <span className="import-meta">{linesFor(edges, id, impact.selectedId)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="impact-group">
        <details open={impact.indirectDependents.length <= 8}>
          <summary className="impact-group-title">Indirect dependents ({impact.indirectDependents.length})</summary>
          {impact.indirectDependents.length === 0 ? <div className="muted">None</div> : (
            <ul className="import-list">
              {impact.indirectDependents.map((id) => {
                const hidden = hiddenNodeIds.has(id);
                const hop = impact.dependentHops.get(id) ?? 0;
                return (
                  <li key={`ind-${id}`} className="import-item">
                    <button type="button" className="import-link" disabled={hidden} onClick={() => onSelectNode(id)} title={hidden ? 'Hidden by current filters' : `Select ${id}`}>{id}</button>
                    <span className="import-meta">hop {hop}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </details>
      </div>

      <div className="impact-group">
        <div className="impact-group-title">Direct dependencies ({impact.directDependencies.length})</div>
        {impact.directDependencies.length === 0 ? <div className="muted">None</div> : (
          <ul className="import-list">
            {impact.directDependencies.map((id) => {
              const hidden = hiddenNodeIds.has(id);
              return (
                <li key={`out-${id}`} className="import-item">
                  <button type="button" className="import-link" disabled={hidden} onClick={() => onSelectNode(id)} title={hidden ? 'Hidden by current filters' : `Select ${id}`}>{id}</button>
                  <span className="import-meta">{linesFor(edges, impact.selectedId, id)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
