// Regras de ligação entre nós. A ordem das chamadas sai do grafo (D6), então ligações que
// formariam ciclo entre chamadas são recusadas.

import type { Mapping } from '../state/canvases.ts';

/** `true` se ligar `sourceNode` → `targetNode` criaria um ciclo (inclui ligar um nó a ele mesmo). */
export function wouldCreateCycle(mappings: Mapping[], sourceNode: string, targetNode: string): boolean {
  if (sourceNode === targetNode) return true;
  const next = new Map<string, Set<string>>();
  for (const m of mappings) {
    if (m.source.node === m.target.node) continue;
    if (!next.has(m.source.node)) next.set(m.source.node, new Set());
    next.get(m.source.node)!.add(m.target.node);
  }
  // Há ciclo se, a partir do destino, já é possível chegar à origem.
  const stack = [targetNode];
  const seen = new Set<string>();
  while (stack.length > 0) {
    const node = stack.pop()!;
    if (node === sourceNode) return true;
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
export function callStages(callIds: string[], mappings: Mapping[]): Map<string, number> {
  const calls = new Set(callIds);
  const dependencies = new Map<string, Set<string>>(callIds.map((id) => [id, new Set()]));
  for (const m of mappings) {
    if (calls.has(m.source.node) && calls.has(m.target.node) && m.source.node !== m.target.node) {
      dependencies.get(m.target.node)!.add(m.source.node);
    }
  }
  const stages = new Map<string, number>();
  const visiting = new Set<string>();
  const stageOf = (id: string): number => {
    const known = stages.get(id);
    if (known !== undefined) return known;
    if (visiting.has(id)) return 1; // ciclo: não deveria acontecer, as ligações são validadas
    visiting.add(id);
    const stage = 1 + Math.max(0, ...[...dependencies.get(id)!].map(stageOf));
    visiting.delete(id);
    stages.set(id, stage);
    return stage;
  };
  for (const id of callIds) stageOf(id);
  return stages;
}
