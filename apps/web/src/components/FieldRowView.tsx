import { Handle, Position } from '@xyflow/react';
import type { FieldRow } from '../canvas/fields.ts';
import type { StreamingBadge } from '../canvas/flow.ts';

interface Props {
  row: FieldRow;
  isSource: boolean;
  isTarget: boolean;
  missing?: 'exact' | 'inside' | undefined;
  streaming?: StreamingBadge | undefined;
  onToggle: () => void;
  /** Cria um "Para cada" sobre esta lista (só em listas que são origem). */
  onLoop?: (() => void) | undefined;
  onToggleStreaming?: ((badge: StreamingBadge) => void) | undefined;
}

/** Uma linha de campo, com a alça onde as ligações se prendem. */
export function FieldRowView({ row, isSource, isTarget, missing, streaming, onToggle, onLoop, onToggleStreaming }: Props) {
  const section = row.kind === 'section';
  const isList = row.type?.kind === 'array';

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
          {streaming && <StreamingBadgeView badge={streaming} onToggle={onToggleStreaming} />}
          {isList && isSource && onLoop && (
            <button
              type="button"
              className="nodrag shrink-0 rounded px-1 text-[10px] text-violet-700 hover:bg-violet-100"
              title="Criar um “Para cada” sobre esta lista"
              aria-label={`Para cada item de ${row.label}`}
              onClick={onLoop}
            >
              ↻ para cada
            </button>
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

const STREAMING_ON =
  'Streaming ligado (D30): cada item é lido da secundária e escrito na resposta, com memória fixa por requisição. ' +
  'Risco: se a secundária falhar no meio, a resposta já começou e é cortada, sem o envelope de erro. Clique para montar a lista em memória.';
const STREAMING_OFF =
  'Streaming desligado: a lista inteira é montada em memória antes de a resposta sair, e um erro no meio vira a resposta de erro da spec. ' +
  'Custo: a memória cresce com o tamanho da lista, e listas muito grandes podem estourar o heap. Clique para ligar.';

/** Situação do streaming de uma lista (D30): ligado, desligado pela pessoa, ou impossível e por quê. */
export function StreamingBadgeView({ badge, onToggle }: { badge: StreamingBadge; onToggle?: ((badge: StreamingBadge) => void) | undefined }) {
  if (!badge.possible) {
    return (
      <span className="shrink-0 rounded bg-slate-100 px-1 text-[10px] text-slate-600" title={`Sem streaming: ${badge.reasons.join(' ')}`}>
        em memória
      </span>
    );
  }
  return (
    <button
      type="button"
      className={`nodrag shrink-0 rounded px-1 text-[10px] ${badge.enabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}
      title={badge.enabled ? STREAMING_ON : STREAMING_OFF}
      aria-pressed={badge.enabled}
      onClick={() => onToggle?.(badge)}
    >
      {badge.enabled ? 'streaming' : 'sem streaming'}
    </button>
  );
}
