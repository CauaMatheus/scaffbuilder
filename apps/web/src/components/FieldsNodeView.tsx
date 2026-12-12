import type { NodeRole } from '@scaffbuilder/core';
import { Handle, Position, useUpdateNodeInternals, type NodeProps } from '@xyflow/react';
import { useEffect } from 'react';
import type { FieldRow } from '../canvas/fields.ts';
import type { FieldsNode } from '../canvas/flow.ts';
import { useFlows } from '../state/flows.ts';

const HEADER_COLORS: Record<NodeRole, string> = {
  input: 'bg-emerald-50 border-emerald-200',
  output: 'bg-sky-50 border-sky-200',
  context: 'bg-slate-100 border-slate-200',
  call: 'bg-violet-50 border-violet-200',
};

export function FieldsNodeView({ id, data, selected }: NodeProps<FieldsNode>) {
  const toggle = useFlows((s) => s.toggle);
  const removeCall = useFlows((s) => s.removeCall);
  const updateNodeInternals = useUpdateNodeInternals();
  const rowsKey = data.rows.map((r) => r.id).join('|');

  // As alças mudam de lugar quando um campo é aberto ou fechado.
  useEffect(() => {
    updateNodeInternals(id);
  }, [id, rowsKey, updateNodeInternals]);

  return (
    <div
      className={`w-80 overflow-hidden rounded-lg border bg-white text-xs shadow-sm ${
        selected ? 'border-slate-500 ring-1 ring-slate-400' : 'border-slate-300'
      }`}
    >
      <header className={`flex items-start gap-2 border-b px-3 py-2 ${HEADER_COLORS[data.role]}`}>
        <div className="min-w-0 flex-1">
          <div className="truncate font-medium text-slate-900" title={data.title}>
            {data.title}
          </div>
          <div className="truncate font-mono text-[11px] text-slate-600" title={data.subtitle}>
            {data.subtitle}
          </div>
        </div>
        {data.badge && (
          <span className="shrink-0 rounded bg-white/70 px-1.5 py-0.5 text-[10px] text-slate-600" title="Chamadas na mesma etapa rodam em paralelo">
            {data.badge}
          </span>
        )}
        {data.role === 'call' && (
          <button
            type="button"
            className="nodrag shrink-0 rounded px-1 text-slate-500 hover:bg-white hover:text-rose-700"
            aria-label="Remover chamada"
            title="Remover chamada"
            onClick={() => removeCall(data.operationKey, id)}
          >
            ×
          </button>
        )}
      </header>
      {data.problem && <p className="px-3 py-2 text-rose-700">{data.problem}</p>}
      <ul className="py-1">
        {data.rows.map((row) => (
          <Row key={row.id} row={row} data={data} onToggle={() => toggle(data.operationKey, id, row.path)} />
        ))}
      </ul>
    </div>
  );
}

function Row({ row, data, onToggle }: { row: FieldRow; data: FieldsNode['data']; onToggle: () => void }) {
  const isSource = data.sourceSides.includes(row.side);
  const isTarget = data.targetSides.includes(row.side);
  const section = row.kind === 'section';
  const missing = data.missing[row.id];

  return (
    <li
      className={`relative flex min-h-6 items-center gap-1 pr-3 ${section ? 'mt-1 bg-slate-50' : 'hover:bg-slate-50'}`}
      style={{ paddingLeft: 8 + Math.max(0, row.depth - 1) * 12 }}
    >
      {row.expandable ? (
        <button
          type="button"
          className="nodrag w-4 shrink-0 text-slate-500 hover:text-slate-900"
          aria-label={row.expanded ? `Fechar ${row.label}` : `Abrir ${row.label}`}
          aria-expanded={row.expanded}
          onClick={onToggle}
        >
          {row.expanded ? '▾' : '▸'}
        </button>
      ) : (
        <span className="w-4 shrink-0" />
      )}
      {section ? (
        <span className="py-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-500">
          {row.label}
          {row.note && <span className="ml-1 normal-case tracking-normal text-amber-700">— {row.note}</span>}
        </span>
      ) : (
        <>
          <span className="truncate text-slate-800" title={row.path}>
            {row.label}
            {row.required && <span className="text-rose-600">*</span>}
          </span>
          {missing && (
            <span
              className="shrink-0 rounded bg-amber-100 px-1 text-[10px] text-amber-800"
              title={missing === 'exact' ? 'Campo obrigatório sem origem' : 'Há campo obrigatório sem origem aqui dentro'}
            >
              {missing === 'exact' ? 'sem origem' : 'falta campo'}
            </span>
          )}
          <span className="ml-auto truncate pl-2 font-mono text-[10px] text-slate-500" title={row.typeLabel}>
            {row.typeLabel}
          </span>
        </>
      )}
      {(isSource || isTarget) && (
        <Handle
          id={row.id}
          type={isSource ? 'source' : 'target'}
          position={isSource ? Position.Right : Position.Left}
          isConnectable={!section}
          className={`field-handle${section ? ' section-handle' : ''}`}
        />
      )}
    </li>
  );
}
