import { Handle, Position, type NodeProps } from '@xyflow/react';
import type { ModuleNode as ModuleNodeType } from '../types/flow';

function complexityColor(complexity: number): string {
  if (complexity <= 10) return '#5B8DA6';
  if (complexity <= 25) return '#5FA883';
  if (complexity <= 50) return '#D4AA4A';
  return '#E07F3E';
}

export function ModuleNode({ data, selected }: NodeProps<ModuleNodeType>) {
  const color = complexityColor(data.cyclomatic_complexity);
  return (
    <div className={`module-node ${selected ? 'selected' : ''}`} title={`${data.id}\n${data.path}`}>
      <Handle type="target" position={Position.Left} />
      <div className="module-stripe" style={{ backgroundColor: color }} />
      <div className="module-id">{data.id}</div>
      <div className="module-metrics">
        <span><strong>cx</strong>{data.cyclomatic_complexity}</span>
        <span><strong>in</strong>{data.fan_in}</span>
      </div>
      <Handle type="source" position={Position.Right} />
    </div>
  );
}
