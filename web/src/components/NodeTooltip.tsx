import { useLayoutEffect, useRef, useState } from 'react';
import type { TooltipState } from '../hooks/useNodeTooltip';

type Props = { tip: TooltipState };

export function NodeTooltip({ tip }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: 0, top: 0 });

  useLayoutEffect(() => {
    if (!tip || !ref.current) return;
    const { width, height } = ref.current.getBoundingClientRect();
    const gap = 12;
    const margin = 8;
    const right = tip.anchor.right + gap;
    const left = tip.anchor.left - gap - width;
    const fitsRight = right + width <= window.innerWidth - margin;
    const fitsLeft = left >= margin;

    let x: number;
    if (tip.placement === 'right' && fitsRight) x = right;
    else if (tip.placement === 'left' && fitsLeft) x = left;
    else if (fitsRight) x = right;
    else if (fitsLeft) x = left;
    else x = Math.max(margin, Math.min(tip.anchor.left, window.innerWidth - width - margin));

    const y = Math.max(margin, Math.min(tip.anchor.top, window.innerHeight - height - margin));
    setPos({ left: x, top: y });
  }, [tip]);

  if (!tip) return null;
  const { node } = tip;

  return (
    <div ref={ref} className="node-tooltip" role="tooltip" style={{ left: pos.left, top: pos.top }}>
      <div className="node-tooltip-title">{node.id}</div>
      <div className="node-tooltip-path">{node.path}</div>
      <div className="node-tooltip-grid">
        <span className="node-tooltip-label">LOC</span><span>{node.lines_of_code}</span>
        <span className="node-tooltip-label">Complexity</span><span>{node.cyclomatic_complexity}</span>
        {/* Fan-in/out are raw graph values; they are not recomputed when tests are hidden. */}
        <span className="node-tooltip-label">Fan-in</span><span>{node.fan_in}</span>
        <span className="node-tooltip-label">Fan-out</span><span>{node.fan_out}</span>
      </div>
    </div>
  );
}
