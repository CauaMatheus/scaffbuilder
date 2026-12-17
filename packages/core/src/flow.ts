// Operações sobre um fluxo. São funções puras: recebem um fluxo e devolvem outro, sem alterar o
// original, para o estado da tela (e o desfazer, no futuro) ficarem simples.

import type { FieldSide } from './fields.ts';
import {
  emptyFlow,
  fieldKey,
  FIXED_NODES,
  mappingId,
  type FieldRef,
  type Flow,
  type Guard,
  type Size,
  type Transform,
  type TransformFunction,
  type XY,
} from './project.ts';
import { transformDefaults, transformInputField } from './transforms.ts';

export type NodeRole = 'input' | 'output' | 'context' | 'call' | 'transform';

export function nodeRole(flow: Flow, nodeId: string): NodeRole | undefined {
  if (nodeId === FIXED_NODES.input) return 'input';
  if (nodeId === FIXED_NODES.output) return 'output';
  if (nodeId === FIXED_NODES.context) return 'context';
  if (flow.calls.some((c) => c.id === nodeId)) return 'call';
  return flow.transforms.some((t) => t.id === nodeId) ? 'transform' : undefined;
}

/** Lados cujos campos são origem de ligações em cada tipo de nó. */
export const SOURCE_SIDES: Record<NodeRole, FieldSide[]> = {
  input: ['req'],
  output: [],
  context: ['ctx'],
  call: ['res'],
  transform: ['out'],
};

/** Lados cujos campos são destino de ligações em cada tipo de nó. */
export const TARGET_SIDES: Record<NodeRole, FieldSide[]> = {
  input: [],
  output: ['res'],
  context: [],
  call: ['req'],
  transform: ['in'],
};

function withoutKey<T>(record: Record<string, T>, key: string): Record<string, T> {
  const { [key]: _removed, ...rest } = record;
  return rest;
}

export function addCall(flow: Flow, apiId: string, operationId: string, position: XY, loop?: string): { flow: Flow; id: string } {
  const id = `call-${flow.nextCall}`;
  return {
    id,
    flow: {
      ...flow,
      calls: [...flow.calls, { id, apiId, operationId, ...(loop ? { loop } : {}) }],
      layout: { ...flow.layout, positions: { ...flow.layout.positions, [id]: position } },
      nextCall: flow.nextCall + 1,
    },
  };
}

/** Remove uma chamada, as ligações e condições que dependem dela e o que ela ocupava no layout. */
export function removeCall(flow: Flow, nodeId: string): Flow {
  // Um "Para cada" cuja lista vinha desta chamada também sai.
  const withoutLoops = flow.loops.filter((l) => l.source.node === nodeId).reduce((f, l) => removeLoop(f, l.id), flow);
  return {
    ...withoutLoops,
    calls: withoutLoops.calls
      .filter((c) => c.id !== nodeId)
      .map((c) => (c.guard?.field.node === nodeId ? withoutGuard(c) : c)),
    loops: withoutLoops.loops.map((l) => (l.target?.node === nodeId ? { id: l.id, source: l.source } : l)),
    mappings: withoutLoops.mappings.filter((m) => m.source.node !== nodeId && m.target.node !== nodeId),
    layout: {
      positions: withoutKey(withoutLoops.layout.positions, nodeId),
      sizes: withoutLoops.layout.sizes,
      toggled: withoutKey(withoutLoops.layout.toggled, nodeId),
    },
    streamingOff: withoutLoops.streamingOff.filter((k) => !k.startsWith(`${nodeId}|`)),
  };
}

function withoutGuard<T extends { guard?: Guard }>(call: T): Omit<T, 'guard'> {
  const { guard: _guard, ...rest } = call;
  return rest;
}

/** Acrescenta um nó de transformação (D10) com os valores iniciais da função. */
export function addTransform(flow: Flow, fn: TransformFunction, position: XY): { flow: Flow; id: string } {
  const id = `transform-${flow.nextTransform}`;
  return {
    id,
    flow: {
      ...flow,
      transforms: [...flow.transforms, { id, fn, ...transformDefaults(fn) }],
      layout: { ...flow.layout, positions: { ...flow.layout.positions, [id]: position } },
      nextTransform: flow.nextTransform + 1,
    },
  };
}

/** Remove uma transformação e as ligações que entram e saem dela. */
export function removeTransform(flow: Flow, id: string): Flow {
  return {
    ...flow,
    transforms: flow.transforms.filter((t) => t.id !== id),
    mappings: flow.mappings.filter((m) => m.source.node !== id && m.target.node !== id),
    layout: { ...flow.layout, positions: withoutKey(flow.layout.positions, id), toggled: withoutKey(flow.layout.toggled, id) },
  };
}

/** Troca as opções de uma transformação (não a função nem o id). Valores `undefined` são apagados. */
export function updateTransform(flow: Flow, id: string, changes: Partial<Omit<Transform, 'id' | 'fn' | 'inputs'>>): Flow {
  return {
    ...flow,
    transforms: flow.transforms.map((t) => {
      if (t.id !== id) return t;
      const next: Record<string, unknown> = { ...t, ...changes };
      for (const [key, value] of Object.entries(changes)) if (value === undefined) delete next[key];
      return next as unknown as Transform;
    }),
  };
}

/**
 * Troca as entradas de "Concatenar", "Primeiro não nulo" ou "Código livre". `renamed` diz o
 * nome antigo de cada entrada que continua (para as ligações acompanharem); as ligações das
 * entradas que saíram são apagadas.
 */
export function setTransformInputs(flow: Flow, id: string, inputs: string[], renamed: Record<string, string> = {}): Flow {
  const kept = new Map(Object.entries(renamed).map(([now, before]) => [transformInputField(before), transformInputField(now)]));
  const current = new Set(inputs.map(transformInputField));
  return {
    ...flow,
    transforms: flow.transforms.map((t) => (t.id === id ? { ...t, inputs } : t)),
    mappings: flow.mappings.flatMap((m) => {
      if (m.target.node !== id) return [m];
      const field = kept.get(m.target.field) ?? m.target.field;
      if (!current.has(field)) return [];
      const target = { node: id, field };
      return [{ id: mappingId(m.source, target), source: m.source, target }];
    }),
  };
}

/** Liga dois campos. Um campo de destino recebe só uma ligação: a nova substitui a anterior. */
export function connect(flow: Flow, source: FieldRef, target: FieldRef): Flow {
  return {
    ...flow,
    mappings: [
      ...flow.mappings.filter((m) => !(m.target.node === target.node && m.target.field === target.field)),
      { id: mappingId(source, target), source, target },
    ],
  };
}

export function removeMapping(flow: Flow, id: string): Flow {
  return { ...flow, mappings: flow.mappings.filter((m) => m.id !== id) };
}

export function moveNode(flow: Flow, nodeId: string, position: XY): Flow {
  return { ...flow, layout: { ...flow.layout, positions: { ...flow.layout.positions, [nodeId]: position } } };
}

export function resizeNode(flow: Flow, nodeId: string, size: Size): Flow {
  return { ...flow, layout: { ...flow.layout, sizes: { ...flow.layout.sizes, [nodeId]: size } } };
}

/** Alterna o estado aberto/fechado de um campo no canvas. */
export function toggleField(flow: Flow, nodeId: string, path: string): Flow {
  const current = flow.layout.toggled[nodeId] ?? [];
  const next = current.includes(path) ? current.filter((p) => p !== path) : [...current, path];
  return { ...flow, layout: { ...flow.layout, toggled: { ...flow.layout.toggled, [nodeId]: next } } };
}

/** Cria um "Para cada" sobre o campo de lista `source` (D9). */
export function addLoop(flow: Flow, source: FieldRef, position: XY, size: Size): { flow: Flow; id: string } {
  const id = `loop-${flow.nextLoop}`;
  return {
    id,
    flow: {
      ...flow,
      loops: [...flow.loops, { id, source }],
      layout: {
        ...flow.layout,
        positions: { ...flow.layout.positions, [id]: position },
        sizes: { ...flow.layout.sizes, [id]: size },
      },
      nextLoop: flow.nextLoop + 1,
    },
  };
}

/**
 * Remove um "Para cada". As chamadas de dentro continuam no fluxo, fora dele; as posições delas,
 * que eram relativas ao "Para cada", viram absolutas.
 */
export function removeLoop(flow: Flow, loopId: string): Flow {
  const origin = flow.layout.positions[loopId] ?? { x: 0, y: 0 };
  const positions = withoutKey(flow.layout.positions, loopId);
  for (const call of flow.calls) {
    const relative = positions[call.id];
    if (call.loop === loopId && relative) positions[call.id] = { x: origin.x + relative.x, y: origin.y + relative.y };
  }
  return {
    ...flow,
    loops: flow.loops.filter((l) => l.id !== loopId),
    calls: flow.calls.map((c) => {
      if (c.loop !== loopId) return c;
      const { loop: _loop, ...rest } = c;
      return rest;
    }),
    layout: {
      positions,
      sizes: withoutKey(flow.layout.sizes, loopId),
      toggled: withoutKey(flow.layout.toggled, loopId),
    },
  };
}

export function setLoopTarget(flow: Flow, loopId: string, target: FieldRef | undefined): Flow {
  return {
    ...flow,
    loops: flow.loops.map((l) => (l.id !== loopId ? l : target ? { ...l, target } : { id: l.id, source: l.source })),
  };
}

/** Põe uma chamada dentro de um "Para cada" (ou tira, com `undefined`), já na posição nova. */
export function setCallLoop(flow: Flow, callId: string, loopId: string | undefined, position: XY): Flow {
  return {
    ...flow,
    calls: flow.calls.map((c) => {
      if (c.id !== callId) return c;
      const { loop: _loop, ...rest } = c;
      return loopId ? { ...rest, loop: loopId } : rest;
    }),
    layout: { ...flow.layout, positions: { ...flow.layout.positions, [callId]: position } },
  };
}

export function setGuard(flow: Flow, callId: string, guard: Guard | undefined): Flow {
  return {
    ...flow,
    calls: flow.calls.map((c) => (c.id !== callId ? c : guard ? { ...c, guard } : withoutGuard(c))),
  };
}

/** Liga ou desliga o streaming de uma lista de destino (D30: ligado por padrão quando possível). */
export function toggleStreaming(flow: Flow, target: FieldRef): Flow {
  const key = fieldKey(target);
  return {
    ...flow,
    streamingOff: flow.streamingOff.includes(key) ? flow.streamingOff.filter((k) => k !== key) : [...flow.streamingOff, key],
  };
}

/** Remove de todos os fluxos as chamadas a uma API (quando a spec sai do projeto). */
export function dropApi(flows: Record<string, Flow>, apiId: string): Record<string, Flow> {
  return Object.fromEntries(
    Object.entries(flows).map(([key, flow]) => [
      key,
      flow.calls
        .filter((c) => c.apiId === apiId)
        .reduce((current, call) => removeCall(current, call.id), flow),
    ]),
  );
}

export function flowOrEmpty(flows: Record<string, Flow>, key: string): Flow {
  return flows[key] ?? emptyFlow();
}

/**
 * Dependências entre nós: ligações, condições (o campo da condição precisa existir antes da
 * chamada) e "Para cada" (as chamadas de dentro dependem do nó que fornece a lista).
 */
function edgesByNode(flow: Flow): Map<string, Set<string>> {
  const next = new Map<string, Set<string>>();
  const add = (from: string, to: string) => {
    if (from === to) return;
    if (!next.has(from)) next.set(from, new Set());
    next.get(from)!.add(to);
  };
  for (const m of flow.mappings) add(m.source.node, m.target.node);
  const loops = new Map(flow.loops.map((l) => [l.id, l]));
  for (const call of flow.calls) {
    if (call.guard) add(call.guard.field.node, call.id);
    const loop = call.loop ? loops.get(call.loop) : undefined;
    if (loop) add(loop.source.node, call.id);
  }
  return next;
}

function reaches(next: Map<string, Set<string>>, from: string, to: string): boolean {
  const stack = [from];
  const seen = new Set<string>();
  while (stack.length > 0) {
    const node = stack.pop()!;
    if (node === to) return true;
    if (seen.has(node)) continue;
    seen.add(node);
    for (const n of next.get(node) ?? []) stack.push(n);
  }
  return false;
}

/** `true` se ligar `sourceNode` → `targetNode` criaria um ciclo (inclui ligar um nó a ele mesmo). */
export function wouldCreateCycle(flow: Flow, sourceNode: string, targetNode: string): boolean {
  // Há ciclo se, a partir do destino, já é possível chegar à origem.
  return sourceNode === targetNode || reaches(edgesByNode(flow), targetNode, sourceNode);
}

/** Chamadas que fazem parte de um ciclo (só acontece com arquivos editados à mão). */
export function callsInCycles(flow: Flow): string[] {
  const next = edgesByNode(flow);
  return flow.calls.map((c) => c.id).filter((id) => [...(next.get(id) ?? [])].some((n) => reaches(next, n, id)));
}

/**
 * Etapa de cada chamada (D6): uma chamada roda depois das chamadas de que depende.
 * Chamadas na mesma etapa não dependem umas das outras e podem rodar em paralelo.
 */
export function callStages(flow: Flow): Map<string, number> {
  const ids = flow.calls.map((c) => c.id);
  const calls = new Set(ids);
  const transforms = new Set(flow.transforms.map((t) => t.id));
  const next = edgesByNode(flow);
  const dependencies = new Map<string, Set<string>>(ids.map((id) => [id, new Set()]));
  // Uma chamada depende das chamadas que chegam a ela direto ou passando só por transformações.
  for (const from of ids) {
    const stack = [...(next.get(from) ?? [])];
    const seen = new Set<string>();
    while (stack.length > 0) {
      const to = stack.pop()!;
      if (seen.has(to)) continue;
      seen.add(to);
      if (calls.has(to)) dependencies.get(to)!.add(from);
      else if (transforms.has(to)) stack.push(...(next.get(to) ?? []));
    }
  }
  const stages = new Map<string, number>();
  const visiting = new Set<string>();
  const stageOf = (id: string): number => {
    const known = stages.get(id);
    if (known !== undefined) return known;
    if (visiting.has(id)) return 1; // ciclo: apontado pela validação
    visiting.add(id);
    const stage = 1 + Math.max(0, ...[...dependencies.get(id)!].map(stageOf));
    visiting.delete(id);
    stages.set(id, stage);
    return stage;
  };
  for (const id of ids) stageOf(id);
  return stages;
}
