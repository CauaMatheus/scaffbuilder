import { Handle, NodeResizer, Position, useUpdateNodeInternals, type NodeProps } from '@xyflow/react';
import { useEffect } from 'react';
import { HANDLES, type LoopNode } from '../canvas/flow.ts';
import { useFlows } from '../state/flows.ts';
import { FieldRowView, StreamingBadgeView } from './FieldRowView.tsx';

/**
 * Nó "Para cada" (D9): um grupo cujas chamadas rodam uma vez por item da lista de origem. À
 * esquerda ficam os campos do item, que podem ser ligados às chamadas de dentro e à lista de
 * resultado; a alça de resultado, no cabeçalho, liga o grupo à lista que recebe um elemento por
 * item.
 */
export function LoopNodeView({ id, data, selected }: NodeProps<LoopNode>) {
  const { toggle, removeLoop, toggleStreaming, resizeNode } = useFlows.getState();
  const updateNodeInternals = useUpdateNodeInternals();
  const rowsKey = data.rows.map((r) => r.id).join('|');

  useEffect(() => {
    updateNodeInternals(id);
  }, [id, rowsKey, updateNodeInternals]);

  return (
    <div
      className={`h-full w-full rounded-xl border-2 border-dashed text-xs ${
        selected ? 'border-violet-500 bg-violet-50/60' : 'border-violet-300 bg-violet-50/40'
      }`}
    >
      <NodeResizer
        isVisible={selected}
        minWidth={420}
        minHeight={260}
        color="#7c3aed"
        onResizeEnd={(_, params) =>
          resizeNode(data.operationKey, id, { width: params.width, height: params.height }, { x: params.x, y: params.y })
        }
      />
      <header className="relative flex items-start gap-2 rounded-t-xl border-b border-violet-200 bg-violet-100/80 px-3 py-2">
        <Handle
          id={HANDLES.loopSource}
          type="target"
          position={Position.Left}
          isConnectable={false}
          className="special-handle"
        />
        <div className="min-w-0 flex-1">
          <div className="font-medium text-violet-900">Para cada item de</div>
          <div className="truncate font-mono text-[11px] text-violet-700" title={data.sourceLabel}>
            {data.sourceLabel}
          </div>
        </div>
        {data.streaming && (
          <StreamingBadgeView badge={data.streaming} onToggle={(badge) => toggleStreaming(data.operationKey, badge.target)} />
        )}
        <button
          type="button"
          className="nodrag shrink-0 rounded px-1 text-violet-500 hover:bg-white hover:text-rose-700"
          aria-label="Remover “Para cada”"
          title="Remover “Para cada” (as chamadas de dentro continuam no canvas)"
          onClick={() => removeLoop(data.operationKey, id)}
        >
          ×
        </button>
        <Handle
          id={HANDLES.loopResult}
          type="source"
          position={Position.Right}
          className="special-handle"
          title="Resultado: ligue a uma lista que recebe um elemento por item"
        />
        <Handle id={HANDLES.loopItems} type="source" position={Position.Right} isConnectable={false} className="field-handle section-handle" />
      </header>

      <div className="m-2 w-64 rounded-md border border-violet-200 bg-white shadow-sm">
        <div className="border-b border-violet-100 px-3 py-1.5 text-[10px] font-medium uppercase tracking-wide text-violet-700">
          Campos do item
        </div>
        {data.problem && <p className="px-3 py-2 text-rose-700">{data.problem}</p>}
        <ul className="py-1">
          {data.rows.map((row) => (
            <FieldRowView key={row.id} row={row} isSource isTarget={false} onToggle={() => toggle(data.operationKey, id, row.path)} />
          ))}
        </ul>
      </div>

      {!data.hasTarget && (
        <p className="mx-2 rounded bg-white/80 px-2 py-1 text-[11px] text-violet-800">
          Arraste para cá as chamadas que rodam por item. Para montar uma lista com um elemento por item, ligue o ponto
          roxo do cabeçalho a um campo de lista da saída.
        </p>
      )}
    </div>
  );
}
