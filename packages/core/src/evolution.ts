// Troca de uma spec por outra versão (D35).
//
// Operações são casadas por `operationId`. Uma operação que sumiu é procurada na versão nova
// pelo método e pelo path (com os nomes dos parâmetros ignorados); se aparecer com outro
// `operationId`, é tratada como renomeada e as referências a ela são atualizadas. Operações e
// campos que sumiram de vez não são apagados dos fluxos: a validação os aponta como quebrados
// e eles bloqueiam a geração até alguém resolver.

import type { ApiModel, OperationModel } from './model.ts';
import type { Flow } from './project.ts';

export interface OperationRename {
  from: string;
  to: string;
}

export interface OperationDiff {
  added: string[];
  removed: string[];
  renamed: OperationRename[];
}

function signature(operation: OperationModel): string {
  return `${operation.method} ${operation.path.replace(/\{[^}]*\}/g, '{}')}`;
}

export function diffOperations(before: ApiModel, after: ApiModel): OperationDiff {
  const beforeIds = new Set(before.operations.map((o) => o.operationId));
  const afterIds = new Set(after.operations.map((o) => o.operationId));
  const claimed = new Set<string>();
  const renamed: OperationRename[] = [];
  const removed: string[] = [];

  for (const operation of before.operations) {
    if (afterIds.has(operation.operationId)) continue;
    const match = after.operations.find(
      (o) => !beforeIds.has(o.operationId) && !claimed.has(o.operationId) && signature(o) === signature(operation),
    );
    if (match) {
      claimed.add(match.operationId);
      renamed.push({ from: operation.operationId, to: match.operationId });
    } else {
      removed.push(operation.operationId);
    }
  }
  const added = after.operations
    .map((o) => o.operationId)
    .filter((id) => !beforeIds.has(id) && !claimed.has(id));
  return { added, removed, renamed };
}

/**
 * Atualiza os fluxos para operações renomeadas: nas chamadas à API e, quando ela é a principal,
 * nas chaves dos fluxos.
 */
export function applyOperationRenames(
  flows: Record<string, Flow>,
  apiId: string,
  isPrincipal: boolean,
  renames: OperationRename[],
): Record<string, Flow> {
  if (renames.length === 0) return flows;
  const to = new Map(renames.map((r) => [r.from, r.to]));
  return Object.fromEntries(
    Object.entries(flows).map(([key, flow]) => [
      isPrincipal ? (to.get(key) ?? key) : key,
      {
        ...flow,
        calls: flow.calls.map((call) =>
          call.apiId === apiId && to.has(call.operationId) ? { ...call, operationId: to.get(call.operationId)! } : call,
        ),
      },
    ]),
  );
}
