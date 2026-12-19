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
    requestRef.current += 1;
    const text = await file.text();
    loadText(text, file.name, 'file');
  }, [loadText]);

  const fetchDefault = useCallback(async () => {
    const requestId = ++requestRef.current;
    setState((prev) => ({ ...prev, loading: true, error: prev.error }));
    try {
      const res = await fetch('/graph.json');
      if (requestId !== requestRef.current) return;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      if (requestId !== requestRef.current) return;
      loadText(text, 'graph.json', 'default');
    } catch {
      if (requestId !== requestRef.current) return;
      setState((prev) => ({ ...prev, loading: false, error: prev.graph ? prev.error : null }));
    }
  }, [loadText]);

  const clearGraph = useCallback(() => {
    requestRef.current += 1;
    setState((prev) => ({ graph: null, fileName: null, error: null, loading: false, loadId: prev.loadId + 1 }));
  }, []);

  const loadSample = useCallback(() => {
    void fetchDefault();
  }, [fetchDefault]);

  useEffect(() => {
    // The initial fetch must set state; loading starts true to avoid an empty-state flash.
    // eslint-disable-next-line react/set-state-in-effect
    void fetchDefault();
  }, [fetchDefault]);

  return { state, loadFile, clearGraph, loadSample };
}
