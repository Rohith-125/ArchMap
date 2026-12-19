import { useMemo, useState } from 'react';
import type { FunctionMetric } from '../types/graph';
import { functionSeverity, sortFunctions } from '../utils/complexity';

type Props = { functions: FunctionMetric[]; modulePath: string };

export function FunctionBreakdown({ functions, modulePath }: Props) {
  const [showAll, setShowAll] = useState(false);
  const sorted = useMemo(() => sortFunctions(functions), [functions]);
  const flaggedCount = sorted.filter((f) => f.complexity > 10).length;
  const max = Math.max(1, ...sorted.map((f) => f.complexity));
  const visible = showAll ? sorted : sorted.slice(0, 10);

  const copyRef = async (fn: FunctionMetric) => {
    const text = `${modulePath}:L${fn.lineno}`;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // clipboard may be unavailable; ignore
    }
  };

  return (
    <div className="section">
      <div className="section-header-row">
        <h3 className="section-title">Function breakdown</h3>
        <span className="muted small">{flaggedCount} functions above 10</span>
      </div>
      {sorted.length === 0 ? (
        <div className="muted">No function data (re-run archmap scan)</div>
      ) : (
        <>
          <ul className="function-list">
            {visible.map((fn) => {
              const sev = functionSeverity(fn.complexity);
              return (
                <li key={`${fn.name}-${fn.lineno}`} className={`function-row severity-${sev}`}>
                  <button type="button" className="function-name-btn" onClick={() => void copyRef(fn)} title={`Copy ${modulePath}:L${fn.lineno}`}>
                    <span className="function-name mono">{fn.name}</span>
                  </button>
                  <span className="function-line mono">L{fn.lineno}</span>
                  <div className="function-bar-wrap" aria-hidden="true">
                    <div className={`function-bar severity-${sev}`} style={{ width: `${(fn.complexity / max) * 100}%` }} />
                  </div>
                  <span className={`severity-badge severity-${sev}`}>{fn.complexity}</span>
                </li>
              );
            })}
          </ul>
          {sorted.length > 10 && !showAll && (
            <button type="button" className="link-button" onClick={() => setShowAll(true)}>
              Show all ({sorted.length})
            </button>
          )}
        </>
      )}
    </div>
  );
}
