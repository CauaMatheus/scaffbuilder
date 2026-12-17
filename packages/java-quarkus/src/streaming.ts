// Response streaming (D30): when the core says a list of the main API's response can come item
// by item from a secondary API's response, the generated code reads, maps and writes each item,
// without building the list in memory. This decides, per endpoint, whether that is generated and
// with what. The reasons passed to `why` end up in a note shown in the UI, so they stay in Portuguese.

import { splitFieldId, type ArrayPairing, type CallPlan, type EndpointPlan, type TypeRef } from '@scaffbuilder/core';
import type { ClientInfo, JavaContext } from './context.ts';
import { fieldChain } from './expressions.ts';
import { clientMethod, clientMethods, type ClientMethod } from './operations.ts';

export interface StreamingPlan {
  pairing: ArrayPairing;
  /** Call the list comes from; its client gets a method that returns the body as a stream. */
  call: CallPlan;
  client: ClientInfo;
  method: ClientMethod;
  /** Path of the list inside the secondary API's body: `["lancamentos"]`. */
  sourcePath: string[];
  /** Path of the list inside the main API's body: `["itens"]`. */
  targetPath: string[];
  sourceItem: TypeRef;
  targetItem: TypeRef;
}

/** `res:body.data.items` → `["data", "items"]`; `undefined` if the path goes through a union or a map. */
function bodyPath(field: string): string[] | undefined {
  const { side, path } = splitFieldId(field);
  if (side !== 'res' || !path.startsWith('body.')) return undefined;
  const segments = path.slice('body.'.length).split('.');
  return segments.every((s) => /^[^<>{}[\]]+$/.test(s)) ? segments : undefined;
}

const cache = new WeakMap<JavaContext, Map<string, StreamingPlan | undefined>>();

/**
 * List of an endpoint's response that is streamed, or `undefined`. In v1, one per endpoint: the
 * other lists that could be streamed are built in memory, with a note.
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
    // Items are read and written by class (`ItemDTO.class`): lists and maps of items are left out.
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

/** Secondary API operations read by streaming, as `<apiId>|<operationId>`. */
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

/** Name of the client method that returns the body as a stream, without clashing with another operation. */
export function streamMethodName(ctx: JavaContext, client: ClientInfo, method: ClientMethod): string {
  const taken = new Set(clientMethods(ctx, client).map((m) => m.name));
  let name = `${method.name}Stream`;
  for (let i = 2; taken.has(name); i++) name = `${method.name}Stream${i}`;
  return name;
}
