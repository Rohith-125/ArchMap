import { useCallback, useEffect, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import type { GraphNode } from '../types/graph';

export type TooltipState = {
  node: GraphNode;
  anchor: { left: number; right: number; top: number; bottom: number };
  placement: 'right' | 'left';
} | null;

export function useNodeTooltip(delayMs = 150) {
  const [tip, setTip] = useState<TooltipState>(null);
  const timerRef = useRef<number | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const hide = useCallback(() => {
    clearTimer();
    setTip(null);
  }, [clearTimer]);

  const onNodeMouseEnter = useCallback((event: ReactMouseEvent, node: { data: GraphNode }) => {
    clearTimer();
    const target = event.currentTarget as HTMLElement;
    const rect = target.getBoundingClientRect();
    const anchor = {
      left: rect.left,
      right: rect.right,
      top: rect.top,
      bottom: rect.bottom,
    };
    const placement = rect.right + 280 < window.innerWidth ? 'right' : 'left';
    timerRef.current = window.setTimeout(() => {
      setTip({ node: node.data, anchor, placement });
    }, delayMs);
  }, [clearTimer, delayMs]);

  const onNodeMouseLeave = useCallback(() => {
    hide();
  }, [hide]);

  useEffect(() => () => clearTimer(), [clearTimer]);

  return { tip, onNodeMouseEnter, onNodeMouseLeave, hide };
}
