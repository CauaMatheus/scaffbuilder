import { CONVERT_TARGETS, isPortName, ROUNDING_MODES, TRANSFORM_OUTPUT, type ConvertTarget, type RoundingMode, type Transform } from '@scaffbuilder/core';
import { Handle, Position, useUpdateNodeInternals, type NodeProps } from '@xyflow/react';
import { useEffect, type ReactNode } from 'react';
import type { TransformNode } from '../canvas/flow.ts';
import { useFlows } from '../state/flows.ts';

/** O que cada função faz, para o menu e para a dica do nó (D10, D42). */
export const TRANSFORM_HINTS: Record<Transform['fn'], string> = {
  convert: 'Texto para número, data, data/hora, UUID, booleano ou enum. Se o valor não servir, a resposta é erro de quem mandou o dado.',
  formatNumber: 'Número (ou texto com número) com casas decimais fixas.',
  formatDate: 'Data ou data/hora (em UTC) num padrão, como dd/MM/yyyy.',
  concat: 'Junta textos com um separador; entradas vazias são puladas.',
  constant: 'Um valor fixo, do tipo do campo que o recebe.',
  default: 'Usa um valor fixo quando a entrada vem vazia.',
  coalesce: 'O primeiro valor que não é vazio.',
  enumTable: 'Troca cada valor de um enum pelo de outro enum. Precisa cobrir todos os valores de origem (D42).',
  code: 'Trecho Java com as entradas como parâmetros; ele é o corpo de um método e só é verificado ao compilar o projeto gerado.',
};

const CONVERT_LABELS: Record<ConvertTarget, string> = {
  string: 'texto',
  integer: 'inteiro',
  int64: 'inteiro longo',
  number: 'número decimal',
  boolean: 'booleano',
  date: 'data',
  'date-time': 'data/hora',
  uuid: 'UUID',
};

const ROUNDING_LABELS: Record<RoundingMode, string> = {
  HALF_EVEN: 'metade para o par',
  HALF_UP: 'metade para cima',
  DOWN: 'para zero',
  UP: 'longe de zero',
  FLOOR: 'para baixo',
  CEILING: 'para cima',
};

const SEVERITY_STYLE = { error: 'text-rose-700', warning: 'text-amber-700', info: 'text-slate-500' } as const;

const input = 'nodrag w-full rounded border border-slate-300 bg-white px-1 py-0.5';

/** Nó de transformação (D10): entradas à esquerda, saída à direita e o editor da função. */
export function TransformNodeView({ id, data, selected }: NodeProps<TransformNode>) {
  const { removeTransform, updateTransform, setTransformInputs } = useFlows.getState();
  const updateNodeInternals = useUpdateNodeInternals();
  const t = data.transform;
  const key = data.operationKey;
  const portsKey = data.ports.map((p) => p.handle).join('|');
  const update = (changes: Parameters<typeof updateTransform>[2]) => updateTransform(key, id, changes);

  // As alças mudam de lugar quando entradas são acrescentadas ou removidas.
  useEffect(() => {
    updateNodeInternals(id);
  }, [id, portsKey, updateNodeInternals]);

  return (
    <div
      className={`w-72 overflow-hidden rounded-lg border bg-white text-xs shadow-sm ${selected ? 'border-amber-500 ring-1 ring-amber-400' : 'border-amber-300'}`}
    >
      <header className="flex items-start gap-2 border-b border-amber-200 bg-amber-50 px-3 py-2">
        <div className="min-w-0 flex-1">
          <div className="font-medium text-slate-900" title={TRANSFORM_HINTS[t.fn]}>
            {data.label}
          </div>
          <div className="font-mono text-[11px] text-slate-500">{id}</div>
        </div>
        <button
          type="button"
          className="nodrag shrink-0 rounded px-1 text-slate-500 hover:bg-white hover:text-rose-700"
          aria-label="Remover transformação"
          title="Remover transformação"
          onClick={() => removeTransform(key, id)}
        >
          ×
        </button>
      </header>

      <ul className="py-1">
        {data.ports.map((port) => (
          <li key={port.handle} className="relative flex items-center gap-2 px-3 py-0.5">
            <Handle id={port.handle} type="target" position={Position.Left} className="field-handle" />
            <span className="font-mono text-slate-800">{port.name}</span>
            <span className="ml-auto truncate text-[11px] text-slate-500">{port.type ?? 'sem ligação'}</span>
          </li>
        ))}
        <li className="relative flex items-center gap-2 px-3 py-0.5">
          <span className="text-slate-500">saída</span>
          <span className="ml-auto truncate text-[11px] text-slate-500">{data.output ?? 'tipo do destino'}</span>
          <Handle id={TRANSFORM_OUTPUT} type="source" position={Position.Right} className="field-handle" />
        </li>
      </ul>

      <div className="space-y-1.5 border-t border-slate-100 px-3 py-2 text-[11px] text-slate-700">
        <Editor transform={t} data={data} update={update} setInputs={(inputs, renamed) => setTransformInputs(key, id, inputs, renamed)} />
      </div>

      {data.problems.length > 0 && (
        <ul className="space-y-0.5 border-t border-slate-100 px-3 py-2 text-[11px]">
          {data.problems.map((p, i) => (
            <li key={i} className={SEVERITY_STYLE[p.severity]}>
              {p.message}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex items-center gap-2">
      <span className="w-20 shrink-0 text-slate-500">{label}</span>
      <span className="min-w-0 flex-1">{children}</span>
    </label>
  );
}

/** Texto que só é gravado ao sair do campo, para não validar a cada tecla. */
function TextField({ label, value, placeholder, onCommit }: { label: string; value: string | undefined; placeholder?: string; onCommit: (value: string | undefined) => void }) {
  return (
    <Field label={label}>
      <input
        key={value ?? ''}
        className={input}
        aria-label={label}
        defaultValue={value ?? ''}
        placeholder={placeholder}
        onBlur={(e) => onCommit(e.currentTarget.value === '' ? undefined : e.currentTarget.value)}
      />
    </Field>
  );
}

function Editor({
  transform: t,
  data,
  update,
  setInputs,
}: {
  transform: Transform;
  data: TransformNode['data'];
  update: (changes: Partial<Omit<Transform, 'id' | 'fn' | 'inputs'>>) => void;
  setInputs: (inputs: string[], renamed?: Record<string, string>) => void;
}) {
  switch (t.fn) {
    case 'convert':
      return (
        <Field label="Para">
          <select
            className={input}
            aria-label="Tipo de destino"
            value={t.to ?? ''}
            onChange={(e) => update({ to: (e.currentTarget.value || undefined) as ConvertTarget | undefined })}
          >
            <option value="">o tipo do campo de destino</option>
            {CONVERT_TARGETS.map((target) => (
              <option key={target} value={target}>
                {CONVERT_LABELS[target]}
              </option>
            ))}
          </select>
        </Field>
      );
    case 'formatNumber':
      return (
        <>
          <Field label="Casas">
            <input
              className={input}
              aria-label="Casas decimais"
              type="number"
              min={0}
              max={20}
              value={t.decimals ?? 2}
              onChange={(e) => update({ decimals: Number(e.currentTarget.value) })}
            />
          </Field>
          <Field label="Arredondar">
            <select className={input} aria-label="Arredondamento" value={t.rounding ?? 'HALF_EVEN'} onChange={(e) => update({ rounding: e.currentTarget.value as RoundingMode })}>
              {ROUNDING_MODES.map((mode) => (
                <option key={mode} value={mode}>
                  {ROUNDING_LABELS[mode]}
                </option>
              ))}
            </select>
          </Field>
        </>
      );
    case 'formatDate':
      return <TextField label="Padrão" value={t.pattern} placeholder="dd/MM/yyyy" onCommit={(pattern) => update({ pattern })} />;
    case 'concat':
      return (
        <>
          <TextField label="Separador" value={t.separator} placeholder="(nenhum)" onCommit={(separator) => update({ separator: separator ?? '' })} />
          <NumberedInputs inputs={t.inputs ?? ['1', '2']} setInputs={setInputs} />
        </>
      );
    case 'coalesce':
      return <NumberedInputs inputs={t.inputs ?? ['1', '2']} setInputs={setInputs} />;
    case 'constant':
      return <TextField label="Valor" value={t.value} placeholder={data.output ? `valor (${data.output})` : 'valor'} onCommit={(value) => update({ value })} />;
    case 'default':
      return <TextField label="Se vazio" value={t.value} placeholder="valor padrão" onCommit={(value) => update({ value })} />;
    case 'enumTable':
      return <EnumTable transform={t} source={data.enumSource} target={data.enumTarget} update={update} />;
    case 'code':
      return <CodeEditor transform={t} update={update} setInputs={setInputs} />;
  }
}

/** Entradas numeradas de "Concatenar" e "Primeiro não nulo". */
function NumberedInputs({ inputs, setInputs }: { inputs: string[]; setInputs: (inputs: string[], renamed?: Record<string, string>) => void }) {
  const next = String(Math.max(0, ...inputs.map(Number).filter(Number.isFinite)) + 1);
  return (
    <div className="flex items-center gap-2">
      <span className="text-slate-500">{inputs.length} entradas</span>
      <button type="button" className="nodrag ml-auto rounded border border-slate-300 px-1.5 hover:bg-slate-50" onClick={() => setInputs([...inputs, next])}>
        + entrada
      </button>
      <button
        type="button"
        className="nodrag rounded border border-slate-300 px-1.5 hover:bg-slate-50 disabled:opacity-40"
        disabled={inputs.length <= 1}
        title="Remove a última entrada e a ligação dela"
        onClick={() => setInputs(inputs.slice(0, -1))}
      >
        − entrada
      </button>
    </div>
  );
}

/** Tabela de valores (D42): para cada valor do enum de origem, o valor do enum de destino. */
function EnumTable({
  transform: t,
  source,
  target,
  update,
}: {
  transform: Transform;
  source: string[] | undefined;
  target: string[] | undefined;
  update: (changes: Partial<Omit<Transform, 'id' | 'fn' | 'inputs'>>) => void;
}) {
  if (!source || !target) {
    return <p className="text-slate-500">Ligue a entrada a um campo de enum e a saída a outro enum para preencher a tabela.</p>;
  }
  const table = t.table ?? {};
  // Valor de destino com o mesmo nome do de origem: sugestão para os que faltam.
  const suggest = () => update({ table: { ...Object.fromEntries(source.filter((v) => target.includes(v)).map((v) => [v, v])), ...table } });
  return (
    <div className="space-y-1">
      <table className="w-full">
        <tbody>
          {source.map((value) => (
            <tr key={value}>
              <td className="pr-2 font-mono">{value}</td>
              <td className="text-slate-400">→</td>
              <td className="pl-2">
                <select
                  className={`${input} ${table[value] ? '' : 'border-rose-400'}`}
                  aria-label={`Valor de destino para ${value}`}
                  value={table[value] ?? ''}
                  onChange={(e) => {
                    const chosen = e.currentTarget.value;
                    const next = { ...table };
                    if (chosen) next[value] = chosen;
                    else delete next[value];
                    update({ table: next });
                  }}
                >
                  <option value="">escolha</option>
                  {target.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {source.some((v) => !table[v] && target.includes(v)) && (
        <button type="button" className="nodrag rounded border border-slate-300 px-1.5 hover:bg-slate-50" onClick={suggest}>
          Preencher os de mesmo nome
        </button>
      )}
    </div>
  );
}

/** Código livre (D10): nomes das entradas e o trecho Java. */
function CodeEditor({
  transform: t,
  update,
  setInputs,
}: {
  transform: Transform;
  update: (changes: Partial<Omit<Transform, 'id' | 'fn' | 'inputs'>>) => void;
  setInputs: (inputs: string[], renamed?: Record<string, string>) => void;
}) {
  const inputs = t.inputs ?? ['valor'];
  return (
    <div className="space-y-1">
      <Field label="Entradas">
        <input
          key={inputs.join(',')}
          className={`${input} font-mono`}
          aria-label="Nomes das entradas"
          defaultValue={inputs.join(', ')}
          title="Nomes separados por vírgula; viram os parâmetros do método. Renomear na mesma posição mantém a ligação."
          onBlur={(e) => {
            const names = e.currentTarget.value
              .split(',')
              .map((n) => n.trim())
              .filter((n) => n.length > 0);
            if (names.length === 0 || names.some((n) => !isPortName(n))) return;
            // A entrada na mesma posição continua ligada, mesmo com outro nome.
            const renamed = Object.fromEntries(names.map((name, i) => [name, inputs[i]]).filter((e): e is [string, string] => e[1] !== undefined));
            setInputs(names, renamed);
          }}
        />
      </Field>
      <div className="flex items-center gap-2">
        <span className="text-slate-500">Java</span>
        <span className="text-[10px] text-slate-400">corpo do método; uma expressão sozinha ganha return</span>
      </div>
      <textarea
        key={t.code ?? ''}
        className="nodrag nowheel h-24 w-full resize-y rounded border border-slate-300 bg-slate-50 p-1 font-mono text-[11px]"
        aria-label="Código Java"
        spellCheck={false}
        defaultValue={t.code ?? ''}
        placeholder={`return ${inputs[0] ?? 'valor'};`}
        onBlur={(e) => update({ code: e.currentTarget.value })}
      />
    </div>
  );
}
