// Streaming da resposta (D30): quando o núcleo diz que uma lista da resposta da principal pode
// vir item a item da resposta de uma secundária, o código gerado lê cada item, mapeia e escreve,
// sem montar a lista em memória. Aqui se decide, por endpoint, se isso é gerado e com o quê.

import { splitFieldId, type ArrayPairing, type CallPlan, type EndpointPlan, type TypeRef } from '@scaffbuilder/core';
import type { ClientInfo, JavaContext } from './context.ts';
import { fieldChain } from './expressions.ts';
import { clientMethod, clientMethods, type ClientMethod } from './operations.ts';

export interface StreamingPlan {
  pairing: ArrayPairing;
  /** Chamada de onde vem a lista; o client dela ganha um método que devolve o corpo em stream. */
  call: CallPlan;
  client: ClientInfo;
  method: ClientMethod;
  /** Caminho da lista dentro do corpo da secundária: `["lancamentos"]`. */
  sourcePath: string[];
  /** Caminho da lista dentro do corpo da principal: `["itens"]`. */
  targetPath: string[];
  sourceItem: TypeRef;
  targetItem: TypeRef;
}

/** `res:body.data.items` → `["data", "items"]`; `undefined` se o caminho passa por união ou mapa. */
function bodyPath(field: string): string[] | undefined {
  const { side, path } = splitFieldId(field);
  if (side !== 'res' || !path.startsWith('body.')) return undefined;
  const segments = path.slice('body.'.length).split('.');
  return segments.every((s) => /^[^<>{}[\]]+$/.test(s)) ? segments : undefined;
}

const cache = new WeakMap<JavaContext, Map<string, StreamingPlan | undefined>>();

/**
 * Lista da resposta de um endpoint que sai em streaming, ou `undefined`. Na v1, uma por endpoint:
 * as outras listas que poderiam usar streaming são montadas em memória, com aviso.
 */
export function streamingPlan(ctx: JavaContext, endpoint: EndpointPlan): StreamingPlan | undefined {
  if (!endpoint.implemented) return undefined;
  if (!cache.has(ctx)) cache.set(ctx, new Map());
  const known = cache.get(ctx)!;
  if (known.has(endpoint.operationId)) return known.get(endpoint.operationId);

  let plan: StreamingPlan | undefined;
  for (const pairing of endpoint.pairings.filter((p) => p.streaming?.enabled)) {
    const target = pairing.target.field;
    const why = (reason: string) =>
      ctx.warnOnce(`streaming-${endpoint.operationId}-${target}`, `${endpoint.operationId}: a lista ${target} é montada em memória: ${reason} (D30).`, 'info');
    if (plan) {
      why('só uma lista por endpoint usa streaming');
      continue;
    }
    const call = endpoint.calls.find((c) => c.id === pairing.source.node);
    const found = call ? clientMethod(ctx, call.apiId, call.operationId) : undefined;
    const sourcePath = bodyPath(pairing.source.field);
    const targetPath = bodyPath(target);
    if (!call || !found?.method.response || !sourcePath || !targetPath) {
      why('o caminho da lista passa por uma união ou um mapa');
      continue;
    }
    const sourceList = fieldChain(found.client.model, found.method.operation, 'res', splitFieldId(pairing.source.field).path)?.at(-1)?.type;
    const principalOperation = ctx.plan.principal.model.operations.find((o) => o.operationId === endpoint.operationId)!;
    const targetList = fieldChain(ctx.principal.model, principalOperation, 'res', splitFieldId(target).path)?.at(-1)?.type;
    if (sourceList?.kind !== 'array' || targetList?.kind !== 'array') {
      why('o tipo da lista não foi encontrado');
      continue;
    }
    // Os itens são lidos e escritos pela classe (`ItemDTO.class`): listas e mapas de itens ficam de fora.
    const simple = (ref: TypeRef) => ref.kind === 'named' || ref.kind === 'primitive';
    if (!simple(sourceList.items) || !simple(targetList.items)) {
      why('os itens são listas ou mapas');
      continue;
    }
    plan = { pairing, call, client: found.client, method: found.method, sourcePath, targetPath, sourceItem: sourceList.items, targetItem: targetList.items };
  }
  known.set(endpoint.operationId, plan);
  return plan;
}

/** Operações de secundárias lidas em streaming, como `<apiId>|<operationId>`. */
export function streamedOperations(ctx: JavaContext): Set<string> {
  const keys = new Set<string>();
  for (const group of ctx.groups) {
    for (const endpoint of group.endpoints) {
      const plan = streamingPlan(ctx, endpoint);
      if (plan) keys.add(`${plan.call.apiId}|${plan.call.operationId}`);
    }
  }
  return keys;
}

/** Nome do método do client que devolve o corpo em stream, sem colidir com outra operação. */
export function streamMethodName(ctx: JavaContext, client: ClientInfo, method: ClientMethod): string {
  const taken = new Set(clientMethods(ctx, client).map((m) => m.name));
  let name = `${method.name}Stream`;
  for (let i = 2; taken.has(name); i++) name = `${method.name}Stream${i}`;
  return name;
}
