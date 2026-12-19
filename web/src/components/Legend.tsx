export function Legend() {
  return (
    <div className="legend" aria-label="Graph legend">
      <div className="legend-title">Legend</div>
      <div className="legend-row"><span className="legend-swatch" style={{ background: '#5B8DA6' }} />Complexity 1-10</div>
      <div className="legend-row"><span className="legend-swatch" style={{ background: '#5FA883' }} />Complexity 11-25</div>
      <div className="legend-row"><span className="legend-swatch" style={{ background: '#D4AA4A' }} />Complexity 26-50</div>
      <div className="legend-row"><span className="legend-swatch" style={{ background: '#E07F3E' }} />Complexity over 50</div>
      <div className="legend-row"><span className="legend-line" />Import edge</div>
      <div className="legend-row"><span className="legend-line circular" />Circular import</div>
      <div className="legend-row"><span className="legend-line dependent" />Direct dependent/dependency</div>
      <div className="legend-row"><span className="legend-line indirect" />Indirect dependent</div>
      <div className="legend-note">Color = complexity. Size = fan-in. Click a module to see impact and details.</div>
    </div>
  );
}
