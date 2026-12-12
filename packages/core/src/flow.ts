// Operações sobre um fluxo. São funções puras: recebem um fluxo e devolvem outro, sem alterar o
// original, para o estado da tela (e o desfazer, no futuro) ficarem simples.

import type { FieldSide } from './fields.ts';
import { emptyFlow, FIXED_NODES, mappingId, type FieldRef, type Flow, type XY } from './project.ts';

export type NodeRole = 'input' | 'output' | 'context' | 'call';

export function nodeRole(flow: Flow, nodeId: string): NodeRole | undefined {
  if (nodeId === FIXED_NODES.input) return 'input';
  if (nodeId === FIXED_NODES.output) return 'output';
  if (nodeId === FIXED_NODES.context) return 'context';
  return flow.calls.some((c) => c.id === nodeId) ? 'call' : undefined;
}

/** Lados cujos campos são origem de ligações em cada tipo de nó. */
export const SOURCE_SIDES: Record<NodeRole, FieldSide[]> = {
  input: ['req'],
  output: [],
  context: ['ctx'],
  call: ['res'],
};

/** Lados cujos campos são destino de ligações em cada tipo de nó. */
export const TARGET_SIDES: Record<NodeRole, FieldSide[]> = {
  input: [],
  output: ['res'],
  context: [],
  call: ['req'],
};

export function addCall(flow: Flow, apiId: string, operationId: string, position: XY): { flow: Flow; id: string } {
  const id = `call-${flow.nextCall}`;
  return {
    id,
    flow: {
      ...flow,
      calls: [...flow.calls, { id, apiId, operationId }],
      layout: { ...flow.layout, positions: { ...flow.layout.positions, [id]: position } },
      nextCall: flow.nextCall + 1,
    },
  };
}

export function removeCall(flow: Flow, nodeId: string): Flow {
  const { [nodeId]: _position, ...positions } = flow.layout.positions;
  const { [nodeId]: _toggled, ...toggled } = flow.layout.toggled;
  return {
    ...flow,
    calls: flow.calls.filter((c) => c.id !== nodeId),
    mappings: flow.mappings.filter((m) => m.source.node !== nodeId && m.target.node !== nodeId),
    layout: { positions, toggled },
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

/** Alterna o estado aberto/fechado de um campo no canvas. */
export function toggleField(flow: Flow, nodeId: string, path: string): Flow {
  const current = flow.layout.toggled[nodeId] ?? [];
  const next = current.includes(path) ? current.filter((p) => p !== path) : [...current, path];
  return { ...flow, layout: { ...flow.layout, toggled: { ...flow.layout.toggled, [nodeId]: next } } };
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

function edgesByNode(flow: Flow): Map<string, Set<string>> {
  const next = new Map<string, Set<string>>();
  for (const m of flow.mappings) {
    if (m.source.node === m.target.node) continue;
    if (!next.has(m.source.node)) next.set(m.source.node, new Set());
    next.get(m.source.node)!.add(m.target.node);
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

/**
 * Etapa de cada chamada (D6): uma chamada roda depois das chamadas de que depende.
 * Chamadas na mesma etapa não dependem umas das outras e podem rodar em paralelo.
 */
export function callStages(flow: Flow): Map<string, number> {
  const ids = flow.calls.map((c) => c.id);
  const calls = new Set(ids);
  const dependencies = new Map<string, Set<string>>(ids.map((id) => [id, new Set()]));
  for (const m of flow.mappings) {
    if (calls.has(m.source.node) && calls.has(m.target.node) && m.source.node !== m.target.node) {
      dependencies.get(m.target.node)!.add(m.source.node);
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
