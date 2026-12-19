type Props = {
  loading: boolean;
  onOpen: () => void;
  onLoadSample: () => void;
};

export function DropZone({ loading, onOpen, onLoadSample }: Props) {
  return (
    <div className="empty-state">
      <div className="empty-card dropzone">
        <h2>{loading ? 'Loading…' : 'No graph loaded'}</h2>
        <p>Drop a <span className="mono">graph.json</span> here, or open one.</p>
        <div className="dropzone-actions">
          <button type="button" onClick={onOpen}>Open graph.json</button>
          <button type="button" className="link-button" onClick={onLoadSample}>Load sample graph</button>
        </div>
      </div>
    </div>
  );
}
