import { useCallback, useEffect, useRef, useState } from 'react';
import { parseGraph } from '../utils/parseGraph';
import type { ArchGraph } from '../types/graph';

export type LoaderState = {
  graph: ArchGraph | null;
  fileName: string | null;
  error: string | null;
  loadId: number;
  loading: boolean;
};

type LoadSource = 'default' | 'file';

export function useGraphLoader() {
  const [state, setState] = useState<LoaderState>({
    graph: null,
    fileName: null,
    error: null,
    loadId: 0,
    loading: true,
  });
  const requestRef = useRef(0);

  const loadText = useCallback((text: string, fileName: string, source: LoadSource) => {
    try {
      const parsed = parseGraph(JSON.parse(text) as unknown);
      if (source === 'file') {
        // Invalidate any in-flight default fetch.
        requestRef.current += 1;
      }
      setState((prev) => ({
        graph: parsed,
        fileName,
        error: null,
        loadId: prev.loadId + 1,
        loading: false,
      }));
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not parse graph JSON.';
      if (source === 'default') {
        // Missing/unparsable default graph: show empty state, no scary banner.
        setState((prev) => ({
          ...prev,
          loading: false,
          error: prev.graph ? prev.error : null,
        }));
        return false;
      }
      setState((prev) => ({
        ...prev,
        error: `Could not load ${fileName}: ${message}`,
        loading: false,
        graph: prev.graph,
        fileName: prev.fileName,
        loadId: prev.loadId,
      }));
      return false;
    }
  }, []);

  const loadFile = useCallback(async (file: File) => {
    // Mark user action so stale default fetch cannot overwrite.
    requestRef.current += 1;
    const text = await file.text();
    loadText(text, file.name, 'file');
  }, [loadText]);

  useEffect(() => {
    const requestId = ++requestRef.current;
    const controller = new AbortController();

    (async () => {
      try {
        const res = await fetch('/graph.json', { signal: controller.signal });
        if (requestId !== requestRef.current) return;
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const text = await res.text();
        if (requestId !== requestRef.current) return;
        // Vite may return index.html for missing files; parseGraph/JSON.parse will fail and we show empty state.
        loadText(text, 'graph.json', 'default');
      } catch {
        if (controller.signal.aborted || requestId !== requestRef.current) return;
        // Missing/unavailable default: show empty state.
        setState((prev) => ({
          ...prev,
          loading: false,
          error: prev.graph ? prev.error : null,
        }));
      }
    })();

    return () => {
      controller.abort();
    };
  }, [loadText]);

  return { state, loadFile };
}
