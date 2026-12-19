import { useRef } from 'react';

type Props = {
  fileName: string | null;
  totalFiles: number;
  totalEdges: number;
  circularEdgeCount: number;
  hasCycles: boolean;
  query: string;
  cyclesOnly: boolean;
  minComplexity: number;
  maxComplexity: number;
  hideTests: boolean;
  testCount: number;
  showLegend: boolean;
  hasGraph: boolean;
  onOpenFile: (file: File) => void;
  onQueryChange: (value: string) => void;
  onQuerySubmit: () => void;
  onCyclesOnlyChange: (value: boolean) => void;
  onMinComplexityChange: (value: number) => void;
  onHideTestsChange: (value: boolean) => void;
  onShowLegendChange: (value: boolean) => void;
  onResetFilters: () => void;
  onClearGraph: () => void;
};

export function Toolbar(props: Props) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="toolbar">
      <div className="toolbar-group">
        <div className="toolbar-title">ArchMap</div>
        <button type="button" onClick={() => inputRef.current?.click()}>Open graph.json</button>
        <input
          ref={inputRef}
          type="file"
          accept=".json,application/json"
          style={{ display: 'none' }}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) props.onOpenFile(file);
            e.currentTarget.value = '';
          }}
        />
        <span className="file-name" title={props.fileName ?? undefined}>{props.fileName ?? 'No file loaded'}</span>
      </div>

      <div className="toolbar-group">
        <label htmlFor="search-input" className="muted">Search</label>
        <input
          id="search-input"
          type="text"
          placeholder="Module id or path"
          value={props.query}
          onChange={(e) => props.onQueryChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') props.onQuerySubmit();
          }}
        />
      </div>

      <div className="toolbar-group">
        <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <input
            type="checkbox"
            checked={props.cyclesOnly}
            disabled={!props.hasCycles}
            onChange={(e) => props.onCyclesOnlyChange(e.target.checked)}
          />
          <span>{props.hasCycles ? 'Cycles only' : 'No circular imports'}</span>
        </label>
      </div>

      <div className="toolbar-group">
        <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <input
            type="checkbox"
            checked={props.hideTests}
            disabled={props.testCount === 0}
            onChange={(e) => props.onHideTestsChange(e.target.checked)}
          />
          <span>Hide tests ({props.testCount})</span>
        </label>
      </div>

      <div className="toolbar-group">
        <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <input
            type="checkbox"
            checked={props.showLegend}
            onChange={(e) => props.onShowLegendChange(e.target.checked)}
          />
          <span>Show legend</span>
        </label>
      </div>

      <div className="toolbar-group">
        <label htmlFor="complexity-slider" className="muted">Min complexity</label>
        <input
          id="complexity-slider"
          type="range"
          min={1}
          max={Math.max(1, props.maxComplexity)}
          value={props.minComplexity}
          onChange={(e) => props.onMinComplexityChange(Number(e.target.value))}
        />
        <span className="toolbar-meta">{props.minComplexity} / {props.maxComplexity}</span>
      </div>

      <div className="toolbar-group">
        <button type="button" onClick={props.onResetFilters}>Reset filters</button>
        <button type="button" onClick={props.onClearGraph} disabled={!props.hasGraph}>Clear graph</button>
      </div>

      <div className="toolbar-spacer" />
      <div className="toolbar-meta">
        {props.totalFiles} files · {props.totalEdges} edges · {props.circularEdgeCount} circular
      </div>
    </div>
  );
}
