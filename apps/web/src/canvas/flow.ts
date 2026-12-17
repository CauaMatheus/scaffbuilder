// Monta os nós e as ligações do React Flow a partir de um fluxo do núcleo, junto com os
// problemas e a análise de listas (streaming) que o núcleo calcula.

import {
  analyzeFlow,
  analyzeTransforms,
  callStages,
  compatibility,
  describeType,
  FIXED_NODES,
  innermostArray,
  isAncestorPath,
  resolveField,
  SOURCE_SIDES,
  splitFieldId,
  TARGET_SIDES,
  TRANSFORM_LABELS,
  TRANSFORM_OUTPUT,
  transformInputField,
  transformPorts,
  type ApiModel,
  type Compatibility,
  type FieldRef,
  type Flow,
  type FlowDiagnostic,
  type GuardOperator,
  type GuardValue,
  type Loop,
  type NodeRole,
  type OperationModel,
  type StreamingInfo,
  type Transform,
  type TypedValue,
  type XY,
} from '@scaffbuilder/core';
import type { Edge, Node } from '@xyflow/react';
import type { StoredApi } from '../state/specs.ts';
import { contextRows, formatType, itemRows, requestRows, responseRows, visibleHandle, type FieldRow, type Side } from './fields.ts';

/** Ids das alças especiais do nó "Para cada" e da condição de uma chamada. */
export const HANDLES = {
  loopSource: 'loop:source',
  loopResult: 'loop:result',
  loopItems: 'loop:items',
  guard: 'guard',
} as const;

export const DEFAULT_LOOP_SIZE = { width: 640, height: 440 };

export interface StreamingBadge extends StreamingInfo {
  target: FieldRef;
}

export interface GuardView {
  field: FieldRef;
  fieldLabel: string;
  operator: GuardOperator;
  value?: GuardValue | GuardValue[];
  /** Que tipo de valor o campo tem, para o editor da condição. */
  valueKind: 'boolean' | 'number' | 'string' | 'enum' | 'object';
  enumValues?: Array<string | number | boolean>;
}

export interface FieldsNodeData extends Record<string, unknown> {
  role: NodeRole;
  operationKey: string;
  title: string;
  subtitle: string;
  badge?: string;
  rows: FieldRow[];
  /** Lados cujas linhas são origem de ligações (alça à direita). */
  sourceSides: Side[];
  /** Lados cujas linhas são destino de ligações (alça à esquerda). */
  targetSides: Side[];
  /** Linhas com campo obrigatório sem origem: `exact` no próprio campo, `inside` num campo fechado dentro dela. */
  missing: Record<string, 'exact' | 'inside'>;
  /** Listas da saída formadas item a item, com a situação do streaming (D30). */
  streaming: Record<string, StreamingBadge>;
  guard?: GuardView;
  problem?: string;
}

export interface LoopNodeData extends Record<string, unknown> {
  operationKey: string;
  sourceLabel: string;
  rows: FieldRow[];
  hasTarget: boolean;
  streaming?: StreamingBadge;
  problem?: string;
}

export interface TransformNodeData extends Record<string, unknown> {
  operationKey: string;
  transform: Transform;
  label: string;
  /** Entradas, com o tipo do que está ligado nelas. */
  ports: Array<{ name: string; handle: string; type?: string }>;
  output?: string;
  /** Tabela de valores (D42): valores do enum de origem e do de destino, quando as duas pontas estão ligadas. */
  enumSource?: string[];
  enumTarget?: string[];
  problems: Array<{ severity: FlowDiagnostic['severity']; message: string }>;
}

export type FieldsNode = Node<FieldsNodeData, 'fields'>;
export type LoopNode = Node<LoopNodeData, 'loop'>;
export type TransformNode = Node<TransformNodeData, 'transform'>;
export type CanvasNode = FieldsNode | LoopNode | TransformNode;

export interface MappingEdgeData extends Record<string, unknown> {
  kind: 'mapping' | 'loop-source' | 'loop-target' | 'guard';
  compatibility?: Compatibility;
  /** A ligação está presa a um ancestral porque o campo real está fechado. */
  collapsed?: boolean;
}

export type MappingEdge = Edge<MappingEdgeData>;

export interface FlowInput {
  operationKey: string;
  principal: { api: StoredApi; model: ApiModel; operation: OperationModel };
  flow: Flow;
  apis: Map<string, { api: StoredApi; model: ApiModel | undefined }>;
}

export interface CanvasGraph {
  nodes: CanvasNode[];
  edges: MappingEdge[];
  diagnostics: FlowDiagnostic[];
}

const DEFAULT_POSITIONS: Record<string, XY> = {
  [FIXED_NODES.context]: { x: 0, y: 0 },
  [FIXED_NODES.input]: { x: 0, y: 220 },
  [FIXED_NODES.output]: { x: 1100, y: 0 },
};

const MISSING_CODES = new Set(['target-required-unmapped', 'call-input-unmapped']);

interface Endpoint {
  apiId: string;
  model: ApiModel;
  operation: OperationModel;
  rows: FieldRow[];
  title: string;
}

function label(operation: OperationModel): string {
  return `${operation.method.toUpperCase()} ${operation.path}`;
}

function itemArray(ref: FieldRef): FieldRef | undefined {
  const { side, path } = splitFieldId(ref.field);
  const array = innermostArray(path);
  return array === undefined ? undefined : { node: ref.node, field: `${side}:${array}` };
}

function sameRef(a: FieldRef | undefined, b: FieldRef | undefined): boolean {
  return !!a && !!b && a.node === b.node && a.field === b.field;
}

export function buildCanvas(input: FlowInput): CanvasGraph {
  const { operationKey, principal, flow } = input;
  const toggled = (node: string) => flow.layout.toggled[node] ?? [];
  const position = (node: string) => flow.layout.positions[node] ?? DEFAULT_POSITIONS[node] ?? { x: 0, y: 0 };
  const { diagnostics, pairings } = analyzeFlow({
    flowKey: operationKey,
    flow,
    principal: { apiId: principal.api.id, model: principal.model },
    models: new Map([...input.apis].map(([id, entry]) => [id, entry.model])),
  });

  const missingByNode = new Map<string, string[]>();
  for (const d of diagnostics) {
    if (!MISSING_CODES.has(d.code) || !d.node || !d.field) continue;
    missingByNode.set(d.node, [...(missingByNode.get(d.node) ?? []), d.field]);
  }
  const missingRows = (node: string, rows: FieldRow[]) => {
    const result: Record<string, 'exact' | 'inside'> = {};
    for (const field of missingByNode.get(node) ?? []) {
      const handle = visibleHandle(rows, field);
      if (handle && result[handle.id] !== 'exact') result[handle.id] = handle.exact ? 'exact' : 'inside';
    }
    return result;
  };

  // Nós de campos: os três fixos e as chamadas.
  const endpoints = new Map<string, Endpoint>();
  const principalEndpoint = (rows: FieldRow[]): Endpoint => ({
    apiId: principal.api.id,
    model: principal.model,
    operation: principal.operation,
    rows,
    title: principal.model.info.title,
  });
  endpoints.set(FIXED_NODES.context, principalEndpoint(contextRows(principal.operation)));
  endpoints.set(FIXED_NODES.input, principalEndpoint(requestRows(principal.model, principal.operation, 'req', toggled(FIXED_NODES.input))));
  endpoints.set(FIXED_NODES.output, principalEndpoint(responseRows(principal.model, principal.operation, 'res', toggled(FIXED_NODES.output))));
  for (const call of flow.calls) {
    const entry = input.apis.get(call.apiId);
    const operation = entry?.model?.operations.find((o) => o.operationId === call.operationId);
    if (!entry?.model || !operation) continue;
    endpoints.set(call.id, {
      apiId: call.apiId,
      model: entry.model,
      operation,
      title: entry.model.info.title,
      rows: [...requestRows(entry.model, operation, 'req', toggled(call.id)), ...responseRows(entry.model, operation, 'res', toggled(call.id))],
    });
  }

  const streamingFor = (target: FieldRef | undefined): StreamingBadge | undefined => {
    const pairing = pairings.find((p) => sameRef(p.target, target));
    return pairing?.streaming ? { ...pairing.streaming, target: pairing.target } : undefined;
  };

  // "Para cada" primeiro: o React Flow exige que o nó pai venha antes dos filhos.
  const nodes: CanvasNode[] = [];
  const loopRows = new Map<string, FieldRow[]>();
  for (const loop of flow.loops) {
    const source = endpoints.get(loop.source.node);
    const field = source && resolveField(source.model, source.operation, loop.source.field);
    const rows = source && field?.type.kind === 'array' ? itemRows(source.model, field.type, loop.source.field, toggled(loop.id)) : [];
    loopRows.set(loop.id, rows);
    const size = flow.layout.sizes[loop.id] ?? DEFAULT_LOOP_SIZE;
    const streaming = streamingFor(loop.target);
    nodes.push({
      id: loop.id,
      type: 'loop',
      position: position(loop.id),
      width: size.width,
      height: size.height,
      style: { width: size.width, height: size.height },
      deletable: true,
      data: {
        operationKey,
        sourceLabel: source ? `${source.title} · ${splitFieldId(loop.source.field).path}` : loop.source.field,
        rows,
        hasTarget: !!loop.target,
        ...(streaming ? { streaming } : {}),
        ...(rows.length === 0 ? { problem: 'A lista deste "Para cada" não existe mais.' } : {}),
      },
    });
  }

  const outputStreaming: Record<string, StreamingBadge> = {};
  const outputRows = endpoints.get(FIXED_NODES.output)!.rows;
  for (const pairing of pairings) {
    if (!pairing.streaming || pairing.loop) continue; // o do "Para cada" aparece no próprio nó
    const handle = visibleHandle(outputRows, pairing.target.field);
    if (handle?.exact) outputStreaming[handle.id] = { ...pairing.streaming, target: pairing.target };
  }

  const fieldsNode = (id: string, role: NodeRole, title: string, subtitle: string, rows: FieldRow[], extra: Partial<FieldsNodeData> = {}): FieldsNodeData => ({
    role,
    operationKey,
    title,
    subtitle,
    rows,
    sourceSides: SOURCE_SIDES[role],
    targetSides: TARGET_SIDES[role],
    missing: missingRows(id, rows),
    streaming: role === 'output' ? outputStreaming : {},
    ...extra,
  });

  const subtitle = label(principal.operation);
  for (const [id, role, title] of [
    [FIXED_NODES.context, 'context', 'Contexto'],
    [FIXED_NODES.input, 'input', 'Entrada da principal'],
    [FIXED_NODES.output, 'output', 'Saída da principal'],
  ] as const) {
    nodes.push({ id, type: 'fields', position: position(id), deletable: false, data: fieldsNode(id, role, title, subtitle, endpoints.get(id)!.rows) });
  }

  const stages = callStages(flow);
  const loopIds = new Set(flow.loops.map((l) => l.id));
  for (const call of flow.calls) {
    const entry = input.apis.get(call.apiId);
    const endpoint = endpoints.get(call.id);
    const base = {
      id: call.id,
      type: 'fields' as const,
      position: position(call.id),
      deletable: true,
      ...(call.loop && loopIds.has(call.loop) ? { parentId: call.loop } : {}),
    };
    if (!endpoint) {
      nodes.push({
        ...base,
        data: fieldsNode(call.id, 'call', entry ? (entry.model?.info.title ?? entry.api.fileName) : call.apiId, call.operationId, [], {
          sourceSides: [],
          targetSides: [],
          problem: entry ? `A operação ${call.operationId} não existe mais nesta spec.` : 'A spec desta chamada foi removida do projeto.',
        }),
      });
      continue;
    }
    const guard = call.guard ? guardView(call.guard.field, call.guard.operator, call.guard.value) : undefined;
    nodes.push({
      ...base,
      data: fieldsNode(call.id, 'call', endpoint.title, label(endpoint.operation), endpoint.rows, {
        badge: `etapa ${stages.get(call.id) ?? 1}`,
        ...(guard ? { guard } : {}),
      }),
    });
  }

  // Transformações (D10): tipos das entradas e da saída e valores dos enums da tabela (D42).
  const typed = (ref: FieldRef): TypedValue | undefined => {
    const endpoint = endpoints.get(ref.node);
    const field = endpoint && resolveField(endpoint.model, endpoint.operation, ref.field);
    return endpoint && field ? { apiId: endpoint.apiId, model: endpoint.model, type: field.type } : undefined;
  };
  const transforms = analyzeTransforms(flow, typed, { apiId: principal.api.id, model: principal.model });
  const enumValues = (value: TypedValue | undefined) => {
    if (value?.type.kind !== 'named') return undefined;
    const name = value.type.name;
    const type = value.model.types.find((t) => t.name === name);
    return type?.kind === 'enum' ? type.values.map(String) : undefined;
  };
  for (const transform of flow.transforms) {
    const analysis = transforms.get(transform.id)!;
    const enumSource = enumValues(analysis.inputs.get('valor'));
    const enumTarget = enumValues(analysis.output);
    nodes.push({
      id: transform.id,
      type: 'transform',
      position: position(transform.id),
      deletable: true,
      data: {
        operationKey,
        transform,
        label: TRANSFORM_LABELS[transform.fn],
        ports: transformPorts(transform).map((name) => {
          const type = analysis.inputs.get(name);
          return { name, handle: transformInputField(name), ...(type ? { type: describeType(type) } : {}) };
        }),
        ...(analysis.output ? { output: describeType(analysis.output) } : {}),
        ...(enumSource ? { enumSource } : {}),
        ...(enumTarget ? { enumTarget } : {}),
        problems: diagnostics.filter((d) => d.node === transform.id).map((d) => ({ severity: d.severity, message: d.message })),
      },
    });
  }

  function guardView(field: FieldRef, operator: GuardOperator, value: GuardValue | GuardValue[] | undefined): GuardView {
    const endpoint = endpoints.get(field.node);
    const info = endpoint && resolveField(endpoint.model, endpoint.operation, field.field);
    const named = info?.type.kind === 'named' ? endpoint!.model.types.find((t) => t.name === (info.type as { name: string }).name) : undefined;
    const valueKind: GuardView['valueKind'] =
      named?.kind === 'enum'
        ? 'enum'
        : info?.type.kind === 'primitive'
          ? info.type.type === 'boolean'
            ? 'boolean'
            : info.type.type === 'string'
              ? 'string'
              : 'number'
          : 'object';
    const nodeTitle = field.node === FIXED_NODES.input ? 'entrada' : field.node === FIXED_NODES.context ? 'contexto' : field.node;
    return {
      field,
      fieldLabel: `${nodeTitle} · ${splitFieldId(field.field).path}${info ? ` (${formatType(info.type)})` : ''}`,
      operator,
      ...(value !== undefined ? { value } : {}),
      valueKind,
      ...(named?.kind === 'enum' ? { enumValues: named.values } : {}),
    };
  }

  // Ligações.
  const edges: MappingEdge[] = [];
  const loopOf = new Map(flow.calls.filter((c) => c.loop).map((c) => [c.id, c.loop!]));
  const loops = new Map(flow.loops.map((l) => [l.id, l]));

  /** "Para cada" do qual a origem é um campo de item, quando a ligação acontece dentro dele. */
  const drawingLoop = (source: FieldRef, target: { node: string; field?: string }): Loop | undefined => {
    const item = itemArray(source);
    if (!item) return undefined;
    return flow.loops.find(
      (l) =>
        sameRef(l.source, item) &&
        (loopOf.get(target.node) === l.id ||
          (!!target.field && !!l.target && l.target.node === target.node && isAncestorPath(l.target.field, target.field))),
    );
  };
  const sourceHandle = (source: FieldRef, loop: Loop | undefined) => {
    if (loop) {
      const handle = visibleHandle(loopRows.get(loop.id) ?? [], source.field);
      return { node: loop.id, handle: handle ?? { id: HANDLES.loopItems, exact: false } };
    }
    const endpoint = endpoints.get(source.node);
    const handle = endpoint && visibleHandle(endpoint.rows, source.field);
    return handle ? { node: source.node, handle } : undefined;
  };

  for (const loop of flow.loops) {
    const from = sourceHandle(loop.source, undefined);
    if (from) {
      edges.push({
        id: `loop-source:${loop.id}`,
        source: from.node,
        sourceHandle: from.handle.id,
        target: loop.id,
        targetHandle: HANDLES.loopSource,
        deletable: false,
        className: 'loop-edge',
        data: { kind: 'loop-source' },
      });
    }
    const targetEndpoint = loop.target && endpoints.get(loop.target.node);
    const targetHandle = loop.target && targetEndpoint && visibleHandle(targetEndpoint.rows, loop.target.field);
    if (loop.target && targetHandle) {
      edges.push({
        id: `loop-target:${loop.id}`,
        source: loop.id,
        sourceHandle: HANDLES.loopResult,
        target: loop.target.node,
        targetHandle: targetHandle.id,
        className: 'loop-edge',
        data: { kind: 'loop-target' },
      });
    }
  }

  for (const mapping of flow.mappings) {
    const fromTransform = transforms.get(mapping.source.node);
    const toTransform = transforms.has(mapping.target.node);
    if (fromTransform || toTransform) {
      // Ligações de e para transformações: a cor diz se a saída precisa de outra conversão.
      const from = fromTransform
        ? mapping.source.field === TRANSFORM_OUTPUT
          ? { node: mapping.source.node, handle: { id: TRANSFORM_OUTPUT, exact: true } }
          : undefined
        : sourceHandle(mapping.source, undefined);
      const targetEndpoint = endpoints.get(mapping.target.node);
      const to = toTransform ? { id: mapping.target.field, exact: true } : targetEndpoint && visibleHandle(targetEndpoint.rows, mapping.target.field);
      if (!from || !to) continue;
      const targetField = targetEndpoint && resolveField(targetEndpoint.model, targetEndpoint.operation, mapping.target.field);
      const typedByTarget = fromTransform && ['convert', 'constant', 'enumTable', 'code'].includes(fromTransform.transform.fn);
      const compat: Compatibility =
        fromTransform && !typedByTarget && fromTransform.output && targetField && targetEndpoint
          ? compatibility(fromTransform.output, { model: targetEndpoint.model, apiId: targetEndpoint.apiId, type: targetField.type })
          : 'ok';
      const collapsed = !from.handle.exact || !to.exact;
      edges.push({
        id: mapping.id,
        source: from.node,
        sourceHandle: from.handle.id,
        target: mapping.target.node,
        targetHandle: to.id,
        className: `mapping-${compat}${collapsed ? ' mapping-collapsed' : ''}`,
        data: { kind: 'mapping', compatibility: compat, collapsed },
      });
      continue;
    }
    const source = endpoints.get(mapping.source.node);
    const target = endpoints.get(mapping.target.node);
    if (!source || !target) continue;
    const sourceField = resolveField(source.model, source.operation, mapping.source.field);
    const targetField = resolveField(target.model, target.operation, mapping.target.field);
    const from = sourceHandle(mapping.source, drawingLoop(mapping.source, mapping.target));
    const to = visibleHandle(target.rows, mapping.target.field);
    if (!sourceField || !targetField || !from || !to) continue;
    const compat = compatibility(
      { model: source.model, apiId: source.apiId, type: sourceField.type },
      { model: target.model, apiId: target.apiId, type: targetField.type },
    );
    const collapsed = !from.handle.exact || !to.exact;
    edges.push({
      id: mapping.id,
      source: from.node,
      sourceHandle: from.handle.id,
      target: mapping.target.node,
      targetHandle: to.id,
      className: `mapping-${compat}${collapsed ? ' mapping-collapsed' : ''}`,
      data: { kind: 'mapping', compatibility: compat, collapsed },
    });
  }

  for (const call of flow.calls) {
    if (!call.guard || !endpoints.has(call.id)) continue;
    const from = sourceHandle(call.guard.field, drawingLoop(call.guard.field, { node: call.id }));
    if (!from) continue;
    edges.push({
      id: `guard:${call.id}`,
      source: from.node,
      sourceHandle: from.handle.id,
      target: call.id,
      targetHandle: HANDLES.guard,
      className: 'guard-edge',
      label: 'se',
      data: { kind: 'guard' },
    });
  }

  return { nodes, edges, diagnostics };
}

/** Traduz uma origem desenhada a partir de um "Para cada" para o campo de item que ela representa. */
export function sourceFromHandle(flow: Flow, node: string, handle: string): FieldRef {
  const loop = flow.loops.find((l) => l.id === node);
  return loop ? { node: loop.source.node, field: handle } : { node, field: handle };
}
