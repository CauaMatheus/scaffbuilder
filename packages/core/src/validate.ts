// Validação de um fluxo contra as specs atuais. É o que o canvas mostra como "problemas" e o que
// a geração de código vai exigir antes de gerar (D35: ligação quebrada bloqueia a geração).
//
// Severidades:
// - error: o fluxo não pode ser gerado (referência que não existe, ligação inválida, ciclo).
// - warning: dá para gerar, mas com TODO (D11) ou com conversão que ainda não existe.
// - info: só para chamar atenção.
//
// Além dos diagnósticos, a análise devolve como cada lista de destino é formada (de qual lista
// de origem vêm os itens, D8/D9) e se ela pode usar streaming (D30).

import { compatibility, conversionMayFail } from './compat.ts';
import type { Severity } from './diagnostics.ts';
import {
  childrenOf,
  fieldRoots,
  isAncestorPath,
  mappableContent,
  resolveField,
  splitFieldId,
  successResponse,
  type FieldInfo,
  type FieldSide,
} from './fields.ts';
import { callsInCycles, nodeRole, SOURCE_SIDES, TARGET_SIDES, type NodeRole } from './flow.ts';
import { analyzeTransforms, describeType, TRANSFORM_LABELS, TRANSFORM_OUTPUT, transformPorts, transformsInCycles, type TypedValue } from './transforms.ts';
import type { ApiModel, OperationModel, TypeRef } from './model.ts';
import { fieldKey, FIXED_NODES, type FieldRef, type Flow, type Guard, type Loop, type ProjectApi, type ProjectFile } from './project.ts';

export type FlowDiagnosticCode =
  | 'flow-principal-missing'
  | 'flow-operation-missing'
  | 'call-api-missing'
  | 'call-operation-missing'
  | 'call-loop-missing'
  | 'call-input-unmapped'
  | 'call-output-unused'
  | 'flow-cycle'
  | 'loop-source-invalid'
  | 'loop-target-invalid'
  | 'loop-unused'
  | 'loop-result-outside'
  | 'guard-field-missing'
  | 'guard-direction-invalid'
  | 'guard-operator-invalid'
  | 'guard-value-invalid'
  | 'guard-item-outside'
  | 'array-item-to-scalar'
  | 'array-nesting-mismatch'
  | 'array-source-ambiguous'
  | 'array-target-unpaired'
  | 'mapping-node-missing'
  | 'mapping-direction-invalid'
  | 'mapping-field-missing'
  | 'mapping-target-duplicate'
  | 'mapping-needs-conversion'
  | 'mapping-converted'
  | 'mapping-whole-object'
  | 'mapping-maybe-null'
  | 'target-required-unmapped'
  | 'transform-invalid'
  | 'transform-incomplete'
  | 'transform-unused'
  | 'guard-transform-unsupported';

export interface FlowDiagnostic {
  severity: Severity;
  code: FlowDiagnosticCode;
  message: string;
  /** `operationId` da operação da principal dona do fluxo. */
  flow: string;
  node?: string;
  field?: string;
  mapping?: string;
}

export interface StreamingInfo {
  /** As restrições do D30 permitem streaming. */
  possible: boolean;
  /** Possível e não desligado pela pessoa. */
  enabled: boolean;
  /** Por que não é possível (vazio quando é). */
  reasons: string[];
}

/** Como uma lista de destino é formada: um elemento por item da lista de origem (D8, D9). */
export interface ArrayPairing {
  target: FieldRef;
  source: FieldRef;
  loop?: string;
  /** Só para listas da resposta da principal, as únicas que usam streaming (D30). */
  streaming?: StreamingInfo;
}

export interface FlowAnalysis {
  diagnostics: FlowDiagnostic[];
  pairings: ArrayPairing[];
}

export interface FlowContext {
  flowKey: string;
  flow: Flow;
  principal?: { apiId: string; model: ApiModel };
  /** Modelos de todas as APIs do projeto (`undefined` para specs que não puderam ser lidas). */
  models: Map<string, ApiModel | undefined>;
}

interface Endpoint {
  role: NodeRole;
  apiId: string;
  model: ApiModel;
  operation: OperationModel;
  title: string;
}

const MAX_DEPTH = 12;

/** Caminho da lista mais interna que contém o campo: `body.data[].id` → `body.data`. */
export function innermostArray(path: string): string | undefined {
  const index = path.lastIndexOf('[]');
  return index < 0 ? undefined : path.slice(0, index);
}

function arrayDepth(path: string): number {
  return path.split('[]').length - 1;
}

function itemArrayOf(ref: FieldRef): FieldRef | undefined {
  const { side, path } = splitFieldId(ref.field);
  const array = innermostArray(path);
  return array === undefined ? undefined : { node: ref.node, field: `${side}:${array}` };
}

function sameRef(a: FieldRef | undefined, b: FieldRef | undefined): boolean {
  return !!a && !!b && a.node === b.node && a.field === b.field;
}

function describeNode(endpoint: Endpoint): string {
  switch (endpoint.role) {
    case 'input':
      return 'na entrada da principal';
    case 'output':
      return 'na saída da principal';
    case 'context':
      return 'no Contexto';
    case 'call':
      return `na chamada ${endpoint.operation.operationId} (${endpoint.title})`;
    case 'transform':
      return 'na transformação';
  }
}

/** Funções cuja saída tem o tipo do campo que a recebe: a ligação de saída não precisa de conversão. */
const TARGET_TYPED = new Set(['constant', 'enumTable', 'code']);

function namedEnum(value: TypedValue): boolean {
  return value.type.kind === 'named' && namedKind(value.model, value.type)?.kind === 'enum';
}

function namedKind(model: ApiModel, type: TypeRef) {
  return type.kind === 'named' ? model.types.find((t) => t.name === type.name) : undefined;
}

export function validateFlow(ctx: FlowContext): FlowDiagnostic[] {
  return analyzeFlow(ctx).diagnostics;
}

export function analyzeFlow(ctx: FlowContext): FlowAnalysis {
  const { flowKey, flow } = ctx;
  const diagnostics: FlowDiagnostic[] = [];
  const pairings: ArrayPairing[] = [];
  const add = (severity: Severity, code: FlowDiagnosticCode, message: string, extra: Partial<FlowDiagnostic> = {}) =>
    diagnostics.push({ severity, code, message, flow: flowKey, ...extra });

  if (!ctx.principal) {
    add('error', 'flow-principal-missing', 'O projeto não tem API principal.');
    return { diagnostics, pairings };
  }
  const principalModel = ctx.principal.model;
  const principalOperation = principalModel.operations.find((o) => o.operationId === flowKey);
  if (!principalOperation) {
    add('error', 'flow-operation-missing', `A operação ${flowKey} não existe mais na API principal.`);
    return { diagnostics, pairings };
  }

  // Nós e as operações que cada um representa.
  const endpoints = new Map<string, Endpoint>();
  const principalEndpoint = (role: NodeRole): Endpoint => ({
    role,
    apiId: ctx.principal!.apiId,
    model: principalModel,
    operation: principalOperation,
    title: principalModel.info.title,
  });
  endpoints.set(FIXED_NODES.input, principalEndpoint('input'));
  endpoints.set(FIXED_NODES.output, principalEndpoint('output'));
  endpoints.set(FIXED_NODES.context, principalEndpoint('context'));
  const loopIds = new Set(flow.loops.map((l) => l.id));
  for (const call of flow.calls) {
    if (call.loop && !loopIds.has(call.loop)) {
      add('error', 'call-loop-missing', `A chamada ${call.id} está num "Para cada" que não existe (${call.loop}).`, { node: call.id });
    }
    if (!ctx.models.has(call.apiId)) {
      add('error', 'call-api-missing', `A chamada ${call.id} usa uma API que não está mais no projeto (${call.apiId}).`, { node: call.id });
      continue;
    }
    const model = ctx.models.get(call.apiId);
    const operation = model?.operations.find((o) => o.operationId === call.operationId);
    if (!model || !operation) {
      add('error', 'call-operation-missing', `A operação ${call.operationId} não existe mais em ${model?.info.title ?? call.apiId}.`, {
        node: call.id,
      });
      continue;
    }
    endpoints.set(call.id, { role: 'call', apiId: call.apiId, model, operation, title: model.info.title });
  }

  /** Resolve um campo de um nó, conferindo se ele está do lado certo para ser origem ou destino. */
  const resolveEnd = (ref: FieldRef, as: 'source' | 'target') => {
    const role = nodeRole(flow, ref.node);
    const endpoint = endpoints.get(ref.node);
    if (!role || !endpoint) return { problem: 'node' as const };
    const side = splitFieldId(ref.field).side as FieldSide;
    const sides = as === 'source' ? SOURCE_SIDES[role] : TARGET_SIDES[role];
    if (!sides.includes(side)) return { problem: 'direction' as const, endpoint };
    const field = resolveField(endpoint.model, endpoint.operation, ref.field);
    return field ? { endpoint, field } : { problem: 'field' as const, endpoint };
  };

  // "Para cada".
  const callLoop = new Map(flow.calls.filter((c) => c.loop).map((c) => [c.id, c.loop!]));
  const validLoops = new Map<string, Loop>();
  for (const loop of flow.loops) {
    const source = resolveEnd(loop.source, 'source');
    if (!source.field || source.field.type.kind !== 'array') {
      add('error', 'loop-source-invalid', `O "Para cada" ${loop.id} não percorre uma lista válida (${loop.source.field}).`, { node: loop.id });
      continue;
    }
    if (loop.target) {
      const target = resolveEnd(loop.target, 'target');
      if (!target.field || target.field.type.kind !== 'array') {
        add('error', 'loop-target-invalid', `O resultado do "Para cada" ${loop.id} não vai para uma lista válida (${loop.target.field}).`, {
          node: loop.id,
        });
        continue;
      }
    }
    validLoops.set(loop.id, loop);
    if (!loop.target && !flow.calls.some((c) => c.loop === loop.id)) {
      add('info', 'loop-unused', `O "Para cada" ${loop.id} não tem chamadas dentro nem lista de resultado.`, { node: loop.id });
    }
  }

  // Transformações (D10, D42): tipos, opções e o que cada função exige.
  const transformIds = new Set(flow.transforms.map((t) => t.id));
  const isTransform = (node: string) => transformIds.has(node);
  const typedField = (ref: FieldRef): TypedValue | undefined => {
    const endpoint = endpoints.get(ref.node);
    const field = endpoint ? resolveField(endpoint.model, endpoint.operation, ref.field) : undefined;
    return endpoint && field ? { apiId: endpoint.apiId, model: endpoint.model, type: field.type } : undefined;
  };
  const transforms = analyzeTransforms(flow, typedField, ctx.principal);
  const SEVERITY_CODE = { error: 'transform-invalid', warning: 'transform-incomplete', info: 'transform-unused' } as const;
  for (const [id, analysis] of transforms) {
    for (const problem of analysis.problems) add(problem.severity, SEVERITY_CODE[problem.severity], problem.message, { node: id });
  }
  for (const id of transformsInCycles(flow)) {
    add('error', 'flow-cycle', `A transformação ${id} depende dela mesma por meio de outras transformações.`, { node: id });
  }

  // Condições (D9).
  const usedSources = new Set<string>();
  /** Chamadas com condição apontando para um nó que não pode ser origem; ficam fora da detecção de ciclos. */
  const misdirectedGuards = new Set<string>();
  for (const call of flow.calls) {
    if (!call.guard) continue;
    usedSources.add(call.guard.field.node);
    checkGuard(call.id, call.guard);
  }

  function checkGuard(callId: string, guard: Guard) {
    const extra = { node: callId };
    if (isTransform(guard.field.node)) {
      misdirectedGuards.add(callId);
      add('error', 'guard-transform-unsupported', `A condição da chamada ${callId} não pode usar a saída de uma transformação; use o campo de origem.`, extra);
      return;
    }
    const resolved = resolveEnd(guard.field, 'source');
    if (resolved.problem === 'direction' || resolved.problem === 'node') misdirectedGuards.add(callId);
    if (resolved.problem === 'direction') {
      add('error', 'guard-direction-invalid', `A condição da chamada ${callId} usa um campo que não pode ser origem (${guard.field.field}).`, extra);
      return;
    }
    if (!resolved.field) {
      add('error', 'guard-field-missing', `A condição da chamada ${callId} usa um campo que não existe (${guard.field.field}).`, extra);
      return;
    }
    const { field, endpoint } = resolved;
    const type = field.type;
    const named = namedKind(endpoint.model, type);
    const isBoolean = type.kind === 'primitive' && type.type === 'boolean';
    const isScalar = type.kind === 'primitive' || named?.kind === 'enum';
    const needsValue = guard.operator === 'equals' || guard.operator === 'notEquals' || guard.operator === 'in';
    if ((guard.operator === 'isTrue' || guard.operator === 'isFalse') && !isBoolean) {
      add('error', 'guard-operator-invalid', `A condição da chamada ${callId} testa verdadeiro/falso num campo que não é booleano.`, extra);
    } else if (needsValue && !isScalar) {
      add('error', 'guard-operator-invalid', `A condição da chamada ${callId} compara um objeto ou lista; use "existe" ou "não existe".`, extra);
    } else if (needsValue) {
      const values = Array.isArray(guard.value) ? guard.value : guard.value === undefined ? [] : [guard.value];
      const expected = named?.kind === 'enum' ? named.base : type.kind === 'primitive' ? type.type : 'string';
      const wrongType = values.some((v) =>
        expected === 'integer' || expected === 'number' ? typeof v !== 'number' : expected === 'boolean' ? typeof v !== 'boolean' : typeof v !== 'string',
      );
      const outsideEnum = named?.kind === 'enum' ? values.filter((v) => !named.values.includes(v)) : [];
      if (values.length === 0) {
        add('error', 'guard-value-invalid', `A condição da chamada ${callId} não tem valor para comparar.`, extra);
      } else if (wrongType) {
        add('error', 'guard-value-invalid', `A condição da chamada ${callId} compara com um valor de tipo diferente do campo (${expected}).`, extra);
      } else if (outsideEnum.length > 0) {
        add('error', 'guard-value-invalid', `A condição da chamada ${callId} usa valor(es) fora do enum: ${outsideEnum.join(', ')}.`, extra);
      }
    }
    // O campo da condição precisa existir no momento da chamada.
    const item = itemArrayOf(guard.field);
    const loopOfCall = callLoop.get(callId);
    const sourceLoop = callLoop.get(guard.field.node);
    if (item && !sameRef(validLoops.get(loopOfCall ?? '')?.source, item)) {
      add('error', 'guard-item-outside', `A condição da chamada ${callId} usa um campo de item, mas a chamada não está no "Para cada" dessa lista.`, extra);
    } else if (sourceLoop && sourceLoop !== loopOfCall) {
      add('error', 'guard-item-outside', `A condição da chamada ${callId} usa o resultado de uma chamada que roda por item em outro "Para cada".`, extra);
    }
  }

  // Ligações.
  const targets = new Map<string, string>();
  const mappedTargets = new Map<string, Set<string>>();
  const wellDirected: Flow['mappings'] = [];
  /** Lista de destino → listas de origem dos itens ligados a ela. */
  const itemSources = new Map<string, { target: FieldRef; sources: FieldRef[]; broadcastOnly: boolean; mapping: string }>();
  const guardedCalls = new Set(flow.calls.filter((c) => c.guard).map((c) => c.id));

  /** Ligações entre nós de dados, com as transformações resolvidas até as origens (para listas e streaming). */
  const dataMappings: Array<{ source: FieldRef; target: FieldRef }> = [];

  /** Escopo de listas e "Para cada" de um valor que vai de `source` (ausente: constante) para `target`. */
  const checkScope = (source: FieldRef | undefined, target: FieldRef, ref: { mapping: string }, label: string) => {
    const sourceItem = source ? itemArrayOf(source) : undefined;
    const targetItem = itemArrayOf(target);
    const sourceLoop = source ? validLoops.get(callLoop.get(source.node) ?? '') : undefined;
    const targetLoop = validLoops.get(callLoop.get(target.node) ?? '');
    if (sourceLoop && sourceLoop.id !== targetLoop?.id && !sameRef(targetItem, sourceLoop.target)) {
      add('error', 'loop-result-outside', `${label} vem de uma chamada que roda por item e só pode ir para dentro do mesmo "Para cada" ou para a lista de resultado dele.`, ref);
    } else if (sourceItem && !sourceLoop) {
      if (targetLoop && sameRef(targetLoop.source, sourceItem)) {
        // campo do item indo para uma chamada do "Para cada" dessa lista
      } else if (targetItem) {
        if (arrayDepth(splitFieldId(source!.field).path) !== arrayDepth(splitFieldId(target.field).path)) {
          add('error', 'array-nesting-mismatch', `${label} e ${target.field} estão em níveis diferentes de listas.`, ref);
        } else {
          const entry = itemSources.get(fieldKey(targetItem)) ?? { target: targetItem, sources: [], broadcastOnly: true, mapping: ref.mapping };
          entry.broadcastOnly = false;
          if (!entry.sources.some((s) => sameRef(s, sourceItem))) entry.sources.push(sourceItem);
          itemSources.set(fieldKey(targetItem), entry);
        }
      } else {
        add('error', 'array-item-to-scalar', `${label} é um campo de cada item de uma lista e não pode ir para um campo único (${target.field}).`, ref);
      }
    } else if (targetItem && !sourceLoop) {
      // Valor único repetido em todos os itens da lista de destino.
      if (!itemSources.has(fieldKey(targetItem))) {
        itemSources.set(fieldKey(targetItem), { target: targetItem, sources: [], broadcastOnly: true, mapping: ref.mapping });
      }
    }
  };

  for (const mapping of flow.mappings) {
    const ref = { mapping: mapping.id };
    if (!nodeRole(flow, mapping.source.node) || !nodeRole(flow, mapping.target.node)) {
      add('error', 'mapping-node-missing', 'Ligação com um nó que não existe no fluxo.', ref);
      continue;
    }
    const fromTransform = isTransform(mapping.source.node);
    const toTransform = isTransform(mapping.target.node);
    if ((!fromTransform && !endpoints.has(mapping.source.node)) || (!toTransform && !endpoints.has(mapping.target.node))) continue; // a chamada já tem erro próprio

    const sourceSide = splitFieldId(mapping.source.field).side as FieldSide;
    const targetSide = splitFieldId(mapping.target.field).side as FieldSide;
    if (!SOURCE_SIDES[nodeRole(flow, mapping.source.node)!].includes(sourceSide) || !TARGET_SIDES[nodeRole(flow, mapping.target.node)!].includes(targetSide)) {
      add('error', 'mapping-direction-invalid', `Ligação de ${mapping.source.field} para ${mapping.target.field} vai na direção errada.`, ref);
      continue;
    }
    wellDirected.push(mapping);
    const source = fromTransform ? undefined : resolveEnd(mapping.source, 'source');
    const target = toTransform ? undefined : resolveEnd(mapping.target, 'target');
    const transformOf = (node: string) => flow.transforms.find((t) => t.id === node)!;
    const where = (node: string, endpoint: Endpoint | undefined) =>
      isTransform(node) ? `na transformação ${TRANSFORM_LABELS[transformOf(node).fn]} (${node})` : describeNode(endpoint!);

    const targetKey = fieldKey(mapping.target);
    if (targets.has(targetKey)) {
      add('error', 'mapping-target-duplicate', `O campo ${mapping.target.field} ${where(mapping.target.node, target?.endpoint)} recebe mais de uma ligação.`, {
        ...ref,
        node: mapping.target.node,
        field: mapping.target.field,
      });
      continue;
    }
    targets.set(targetKey, mapping.id);

    const sourceMissing = fromTransform ? mapping.source.field !== TRANSFORM_OUTPUT : !source?.field;
    const targetMissing = toTransform
      ? !transformPorts(transformOf(mapping.target.node)).includes(splitFieldId(mapping.target.field).path)
      : !target?.field;
    if (sourceMissing || targetMissing) {
      const missing = sourceMissing ? mapping.source : mapping.target;
      add('error', 'mapping-field-missing', `O campo ${missing.field} não existe mais ${where(missing.node, endpoints.get(missing.node))}.`, {
        ...ref,
        node: missing.node,
        field: missing.field,
      });
      continue;
    }

    usedSources.add(mapping.source.node);
    // Ligações para uma transformação: o escopo e o tipo são conferidos na saída dela.
    if (toTransform) continue;
    if (!mappedTargets.has(mapping.target.node)) mappedTargets.set(mapping.target.node, new Set());
    mappedTargets.get(mapping.target.node)!.add(mapping.target.field);

    const analysis = fromTransform ? transforms.get(mapping.source.node) : undefined;
    const effective = analysis ? analysis.effectiveSources : [mapping.source];
    for (const s of effective) dataMappings.push({ source: s, target: mapping.target });
    if (analysis && effective.length === 0) checkScope(undefined, mapping.target, ref, mapping.source.field);
    for (const s of effective) checkScope(s, mapping.target, ref, analysis ? `${s.field} (pela transformação ${mapping.source.node})` : s.field);

    // Resultado de chamada condicional pode não existir (D9).
    if (effective.some((s) => guardedCalls.has(s.node)) && target!.field!.required) {
      add('warning', 'mapping-maybe-null', `${mapping.target.field} é obrigatório, mas vem de uma chamada condicional e pode ficar sem valor.`, ref);
    }

    const from = analysis ? (TARGET_TYPED.has(analysis.transform.fn) ? undefined : analysis.output) : { model: source!.endpoint!.model, apiId: source!.endpoint!.apiId, type: source!.field!.type };
    if (!from) continue;
    const compat = compatibility(from, { model: target!.endpoint!.model, apiId: target!.endpoint!.apiId, type: target!.field!.type });
    const to = { model: target!.endpoint!.model, apiId: target!.endpoint!.apiId, type: target!.field!.type };
    if (compat === 'transform') {
      add('warning', 'mapping-needs-conversion', `${mapping.source.field} → ${mapping.target.field} não converte sozinha (${describeType(from)} para ${describeType(to)}): use uma transformação${namedEnum(from) && namedEnum(to) ? ', a tabela de valores (D42)' : ''}. Sem ela, o campo sai nulo com TODO.`, ref);
    } else if (compat === 'conversion' && conversionMayFail(from, to)) {
      add('info', 'mapping-converted', `${mapping.source.field} → ${mapping.target.field} converte ${describeType(from)} em ${describeType(to)}; se o valor não servir, é erro de quem mandou o dado.`, ref);
    } else if (compat === 'object') {
      add('info', 'mapping-whole-object', `${mapping.source.field} → ${mapping.target.field} liga objetos ou listas inteiras.`, ref);
    }
  }

  // Origem de cada lista de destino: o "Para cada" que a tem como resultado, ou os itens ligados.
  const fedByLoop = new Map<string, Loop>();
  for (const loop of validLoops.values()) {
    usedSources.add(loop.source.node);
    if (loop.target) fedByLoop.set(fieldKey(loop.target), loop);
  }
  const targetKeys = new Set([...itemSources.keys(), ...fedByLoop.keys()]);
  for (const key of targetKeys) {
    const entry = itemSources.get(key);
    const loop = fedByLoop.get(key);
    const sources = [...(entry?.sources ?? [])];
    if (loop && !sources.some((s) => sameRef(s, loop.source))) sources.push(loop.source);
    const target = loop?.target ?? entry!.target;
    if (sources.length > 1) {
      add('error', 'array-source-ambiguous', `A lista ${target.field} recebe itens de mais de uma lista de origem: ${sources.map((s) => s.field).join(', ')}.`, {
        node: target.node,
        field: target.field,
      });
      continue;
    }
    if (sources.length === 0) {
      add('error', 'array-target-unpaired', `A lista ${target.field} tem campos ligados, mas nenhuma lista de origem: ligue um campo de item ou use um "Para cada".`, {
        node: target.node,
        field: target.field,
        ...(entry ? { mapping: entry.mapping } : {}),
      });
      continue;
    }
    const pairing: ArrayPairing = { target, source: sources[0]!, ...(loop ? { loop: loop.id } : {}) };
    if (target.node === FIXED_NODES.output) pairing.streaming = streamingInfo(pairing, loop);
    pairings.push(pairing);
  }

  function streamingInfo(pairing: ArrayPairing, loop: Loop | undefined): StreamingInfo {
    const reasons: string[] = [];
    if (nodeRole(flow, pairing.source.node) !== 'call') reasons.push('A lista não vem da resposta de uma secundária.');
    if (mappableContent(successResponse(principalOperation!)?.contents)?.kind === 'jwt') {
      reasons.push('A resposta da principal é assinada (application/jwt).');
    }
    if (loop && flow.calls.some((c) => c.loop === loop.id)) {
      reasons.push('Há chamadas por item dentro do "Para cada"; na v1, streaming só sem chamadas por item.');
    }
    const sourceNode = pairing.source.node;
    if (flow.calls.some((c) => c.id === sourceNode && c.loop)) {
      reasons.push('A chamada de onde a lista vem está dentro de um "Para cada".');
    }
    // A resposta é lida uma vez só, enquanto a saída é escrita: ninguém pode precisar dela antes.
    // Chamadas por item do próprio "Para cada" já têm o motivo acima.
    const perItem = new Set(loop ? flow.calls.filter((c) => c.loop === loop.id).map((c) => c.id) : []);
    const otherUse =
      dataMappings.some((m) => m.source.node === sourceNode && m.target.node !== FIXED_NODES.output && !perItem.has(m.target.node)) ||
      flow.calls.some((c) => c.guard?.field.node === sourceNode && !perItem.has(c.id)) ||
      flow.loops.some((l) => l.source.node === sourceNode && l.id !== pairing.loop);
    if (otherUse) {
      reasons.push('Outra chamada, condição ou "Para cada" usa a mesma resposta; ela precisa ser lida inteira antes.');
    }
    if (dataMappings.some((m) => m.source.node === sourceNode && m.target.node === FIXED_NODES.output && splitFieldId(m.target.field).side === 'res' && splitFieldId(m.target.field).path.startsWith('header.'))) {
      reasons.push('Um header da resposta vem da mesma resposta da lista; os headers saem antes do corpo.');
    }
    if (arrayDepth(splitFieldId(pairing.target.field).path) > 0 || arrayDepth(splitFieldId(pairing.source.field).path) > 0) {
      reasons.push('A lista está dentro de outra lista.');
    }
    const targetItems = `${pairing.target.field}[]`;
    const sameResponse = dataMappings.some(
      (m) =>
        m.target.node === pairing.target.node &&
        isAncestorPath(targetItems.slice(0, -2), m.target.field) &&
        m.source.node === pairing.source.node &&
        !isAncestorPath(pairing.source.field, m.source.field),
    );
    if (sameResponse) {
      reasons.push('Um item usa um campo da mesma resposta fora da lista; a ordem dos campos no JSON não é garantida.');
    }
    const possible = reasons.length === 0;
    return { possible, enabled: possible && !flow.streamingOff.includes(fieldKey(pairing.target)), reasons };
  }

  // Ligações e condições na direção errada já foram apontadas e não entram na detecção de ciclos.
  const cycleFlow: Flow = {
    ...flow,
    mappings: wellDirected,
    calls: flow.calls.map((c) => (misdirectedGuards.has(c.id) ? { id: c.id, apiId: c.apiId, operationId: c.operationId, ...(c.loop ? { loop: c.loop } : {}) } : c)),
  };
  for (const id of callsInCycles(cycleFlow)) {
    add('error', 'flow-cycle', `A chamada ${id} depende dela mesma por meio de outras chamadas.`, { node: id });
  }

  // Campos obrigatórios sem origem (D11): saída da principal e entrada de cada chamada.
  const fedArrays = (node: string) =>
    new Set(
      [...fedByLoop.values()].filter((l) => l.target?.node === node).map((l) => l.target!.field),
    );
  const output = endpoints.get(FIXED_NODES.output)!;
  for (const field of unmappedRequired(output.model, fieldRoots(output.operation, 'res'), 'res', mappedTargets.get(FIXED_NODES.output), fedArrays(FIXED_NODES.output))) {
    add('warning', 'target-required-unmapped', `Campo obrigatório da saída sem origem: ${field}. A geração deixa um TODO.`, {
      node: FIXED_NODES.output,
      field,
    });
  }
  for (const call of flow.calls) {
    const endpoint = endpoints.get(call.id);
    if (!endpoint) continue;
    for (const field of unmappedRequired(endpoint.model, fieldRoots(endpoint.operation, 'req'), 'req', mappedTargets.get(call.id), fedArrays(call.id))) {
      add('warning', 'call-input-unmapped', `Campo obrigatório sem origem ${describeNode(endpoint)}: ${field}.`, {
        node: call.id,
        field,
      });
    }
    if (!usedSources.has(call.id)) {
      add('info', 'call-output-unused', `A resposta da chamada ${call.operationId} não é usada em nenhuma ligação.`, { node: call.id });
    }
  }

  return { diagnostics, pairings };
}

/**
 * Campos obrigatórios sem origem. Um objeto ligado inteiro cobre seus campos; ligado só em
 * parte, cada campo obrigatório dele precisa de origem. Numa lista com algum campo de item
 * ligado (ou que recebe o resultado de um "Para cada"), cada campo obrigatório do item precisa
 * de origem. Uma união com algum campo interno ligado conta como coberta.
 */
function unmappedRequired(
  model: ApiModel,
  roots: FieldInfo[],
  side: FieldSide,
  mapped: Set<string> | undefined,
  fedArrays: Set<string>,
): string[] {
  const targets = [...(mapped ?? [])];
  const missing: string[] = [];
  const covered = (id: string) => targets.some((t) => t === id || isAncestorPath(t, id));
  const hasMappedDescendant = (id: string) => targets.some((t) => isAncestorPath(id, t));
  const fed = (id: string) => [...fedArrays].some((f) => f === id || isAncestorPath(id, f));

  const visit = (field: FieldInfo, depth: number) => {
    const id = `${side}:${field.path}`;
    if (covered(id)) return;
    if (hasMappedDescendant(id) || fed(id)) {
      const type = field.type;
      const objectLike =
        (type.kind === 'named' && model.types.find((t) => t.name === type.name)?.kind === 'object') ||
        (type.kind === 'array' && type.items.kind === 'named' && model.types.find((t) => t.name === (type.items as { name: string }).name)?.kind === 'object');
      if (objectLike && depth < MAX_DEPTH) {
        for (const child of childrenOf(model, field.type, field.path)) if (child.required) visit(child, depth + 1);
      }
      return;
    }
    missing.push(id);
  };
  for (const root of roots) if (root.required) visit(root, 0);
  return missing;
}

/** Valida todos os fluxos do projeto. `modelOf` devolve o modelo de uma spec (ou `undefined` se ela não abriu). */
export function validateProject(
  project: Pick<ProjectFile, 'apis' | 'principalId' | 'flows'>,
  modelOf: (api: ProjectApi) => ApiModel | undefined,
): FlowDiagnostic[] {
  const models = new Map(project.apis.map((api) => [api.id, modelOf(api)]));
  const principalModel = project.principalId ? models.get(project.principalId) : undefined;
  const principal = project.principalId && principalModel ? { apiId: project.principalId, model: principalModel } : undefined;
  return Object.entries(project.flows).flatMap(([flowKey, flow]) =>
    validateFlow({ flowKey, flow, models, ...(principal ? { principal } : {}) }),
  );
}
