import type { GuardOperator, GuardValue, NodeRole } from '@scaffbuilder/core';
import { Handle, Position, useUpdateNodeInternals, type NodeProps } from '@xyflow/react';
import { useEffect } from 'react';
import { DEFAULT_LOOP_SIZE, HANDLES, type FieldsNode, type GuardView } from '../canvas/flow.ts';
import { useFlows } from '../state/flows.ts';
import { FieldRowView } from './FieldRowView.tsx';

const HEADER_COLORS: Record<NodeRole, string> = {
  input: 'bg-emerald-50 border-emerald-200',
  output: 'bg-sky-50 border-sky-200',
  context: 'bg-slate-100 border-slate-200',
  call: 'bg-violet-50 border-violet-200',
  transform: 'bg-amber-50 border-amber-200',
};

export function FieldsNodeView({ id, data, selected, positionAbsoluteX, positionAbsoluteY }: NodeProps<FieldsNode>) {
  const { toggle, removeCall, addLoop, toggleStreaming } = useFlows.getState();
  const updateNodeInternals = useUpdateNodeInternals();
  const rowsKey = `${data.rows.map((r) => r.id).join('|')}|${data.guard ? 'g' : ''}`;

  // As alças mudam de lugar quando um campo é aberto ou fechado, ou quando a condição aparece.
  useEffect(() => {
    updateNodeInternals(id);
  }, [id, rowsKey, updateNodeInternals]);

  const createLoop = (field: string) =>
    addLoop(data.operationKey, { node: id, field }, { x: positionAbsoluteX + 380, y: positionAbsoluteY }, DEFAULT_LOOP_SIZE);

  return (
    <div
      className={`w-80 overflow-hidden rounded-lg border bg-white text-xs shadow-sm ${
        selected ? 'border-slate-500 ring-1 ring-slate-400' : 'border-slate-300'
      }`}
    >
      <header className={`relative flex items-start gap-2 border-b px-3 py-2 ${HEADER_COLORS[data.role]}`}>
        {data.role === 'call' && (
          <Handle
            id={HANDLES.guard}
            type="target"
            position={Position.Left}
            className="special-handle guard-handle"
            title="Condição: ligue aqui o campo que decide se esta chamada acontece"
          />
        )}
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
      {data.guard && <GuardEditor callId={id} operationKey={data.operationKey} guard={data.guard} />}
      {data.problem && <p className="px-3 py-2 text-rose-700">{data.problem}</p>}
      <ul className="py-1">
        {data.rows.map((row) => (
          <FieldRowView
            key={row.id}
            row={row}
            isSource={data.sourceSides.includes(row.side)}
            isTarget={data.targetSides.includes(row.side)}
            missing={data.missing[row.id]}
            streaming={data.streaming[row.id]}
            onToggle={() => toggle(data.operationKey, id, row.path)}
            onLoop={() => createLoop(row.id)}
            onToggleStreaming={(badge) => toggleStreaming(data.operationKey, badge.target)}
          />
        ))}
      </ul>
    </div>
  );
}

const OPERATOR_LABELS: Record<GuardOperator, string> = {
  equals: 'é igual a',
  notEquals: 'é diferente de',
  in: 'é um destes',
  isTrue: 'é verdadeiro',
  isFalse: 'é falso',
  exists: 'existe',
  notExists: 'não existe',
};

const OPERATORS_BY_KIND: Record<GuardView['valueKind'], GuardOperator[]> = {
  boolean: ['isTrue', 'isFalse', 'exists', 'notExists'],
  string: ['equals', 'notEquals', 'in', 'exists', 'notExists'],
  number: ['equals', 'notEquals', 'in', 'exists', 'notExists'],
  enum: ['equals', 'notEquals', 'in', 'exists', 'notExists'],
  object: ['exists', 'notExists'],
};

function parseValue(text: string, kind: GuardView['valueKind'], enumValues?: GuardValue[]): GuardValue {
  if (kind === 'number') return Number(text);
  if (kind === 'enum') return enumValues?.find((v) => String(v) === text) ?? text;
  return text;
}

/** Editor da condição de uma chamada (D9): "executa se <campo> <operador> <valor>". */
function GuardEditor({ callId, operationKey, guard }: { callId: string; operationKey: string; guard: GuardView }) {
  const setGuard = useFlows((s) => s.setGuard);
  const operators = OPERATORS_BY_KIND[guard.valueKind];
  const update = (operator: GuardOperator, value: GuardValue | GuardValue[] | undefined) =>
    setGuard(operationKey, callId, { field: guard.field, operator, ...(value !== undefined ? { value } : {}) });
  const needsValue = guard.operator === 'equals' || guard.operator === 'notEquals' || guard.operator === 'in';
  const listText = Array.isArray(guard.value) ? guard.value.join(', ') : guard.value === undefined ? '' : String(guard.value);

  return (
    <div className="nodrag space-y-1 border-b border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
      <div className="flex items-center gap-1">
        <span className="font-medium">Executa se</span>
        <span className="min-w-0 flex-1 truncate font-mono" title={guard.fieldLabel}>
          {guard.fieldLabel}
        </span>
        <button
          type="button"
          className="shrink-0 rounded px-1 hover:bg-amber-100"
          aria-label="Remover condição"
          title="Remover condição"
          onClick={() => setGuard(operationKey, callId, undefined)}
        >
          ×
        </button>
      </div>
      <div className="flex items-center gap-1">
        <select
          className="rounded border border-amber-300 bg-white px-1 py-0.5"
          aria-label="Operador da condição"
          value={guard.operator}
          onChange={(e) => update(e.currentTarget.value as GuardOperator, undefined)}
        >
          {operators.map((op) => (
            <option key={op} value={op}>
              {OPERATOR_LABELS[op]}
            </option>
          ))}
        </select>
        {needsValue && guard.valueKind === 'enum' && guard.operator !== 'in' ? (
          <select
            className="min-w-0 flex-1 rounded border border-amber-300 bg-white px-1 py-0.5"
            aria-label="Valor da condição"
            value={guard.value === undefined ? '' : String(guard.value)}
            onChange={(e) => update(guard.operator, parseValue(e.currentTarget.value, 'enum', guard.enumValues))}
          >
            <option value="" disabled>
              escolha
            </option>
            {guard.enumValues?.map((v) => (
              <option key={String(v)} value={String(v)}>
                {String(v)}
              </option>
            ))}
          </select>
        ) : needsValue ? (
          <input
            key={`${guard.operator}|${listText}`}
            className="min-w-0 flex-1 rounded border border-amber-300 bg-white px-1 py-0.5"
            aria-label="Valor da condição"
            type={guard.valueKind === 'number' && guard.operator !== 'in' ? 'number' : 'text'}
            placeholder={guard.operator === 'in' ? (guard.enumValues ? guard.enumValues.join(', ') : 'valores separados por vírgula') : 'valor'}
            defaultValue={listText}
            onBlur={(e) => {
              const text = e.currentTarget.value.trim();
              if (guard.operator === 'in') {
                const values = text
                  .split(',')
                  .map((v) => v.trim())
                  .filter(Boolean)
                  .map((v) => parseValue(v, guard.valueKind, guard.enumValues));
                update('in', values.length > 0 ? values : undefined);
              } else {
                update(guard.operator, text === '' ? undefined : parseValue(text, guard.valueKind, guard.enumValues));
              }
            }}
          />
        ) : null}
      </div>
    </div>
  );
}
