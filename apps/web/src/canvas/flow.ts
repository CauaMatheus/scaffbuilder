// Monta os nós e as ligações do React Flow a partir de um fluxo do núcleo, junto com os
// problemas que a validação do núcleo encontra nele.

import {
  callStages,
  compatibility,
  FIXED_NODES,
  resolveField,
  SOURCE_SIDES,
  TARGET_SIDES,
  validateFlow,
  type ApiModel,
  type Compatibility,
  type Flow,
  type FlowDiagnostic,
  type NodeRole,
  type OperationModel,
  type XY,
} from '@scaffbuilder/core';
import type { Edge, Node } from '@xyflow/react';
import type { StoredApi } from '../state/specs.ts';
import { contextRows, requestRows, responseRows, visibleHandle, type FieldRow, type Side } from './fields.ts';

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
  problem?: string;
}

export type FieldsNode = Node<FieldsNodeData, 'fields'>;

export interface MappingEdgeData extends Record<string, unknown> {
  compatibility: Compatibility;
  /** A ligação está presa a um ancestral porque o campo real está fechado. */
  collapsed: boolean;
}

export type MappingEdge = Edge<MappingEdgeData>;

export interface FlowInput {
  operationKey: string;
  principal: { api: StoredApi; model: ApiModel; operation: OperationModel };
  flow: Flow;
  apis: Map<string, { api: StoredApi; model: ApiModel | undefined }>;
}

export interface CanvasGraph {
  nodes: FieldsNode[];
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
}

function label(operation: OperationModel): string {
  return `${operation.method.toUpperCase()} ${operation.path}`;
}

export function buildCanvas(input: FlowInput): CanvasGraph {
  const { operationKey, principal, flow } = input;
  const toggled = (node: string) => flow.layout.toggled[node] ?? [];
  const position = (node: string) => flow.layout.positions[node] ?? DEFAULT_POSITIONS[node] ?? { x: 0, y: 0 };
  const diagnostics = validateFlow({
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

  const endpoints = new Map<string, Endpoint>();
  const nodes: FieldsNode[] = [];

  const fixed = (id: string, role: NodeRole, title: string, rows: FieldRow[]) => {
    endpoints.set(id, { apiId: principal.api.id, model: principal.model, operation: principal.operation, rows });
    nodes.push({
      id,
      type: 'fields',
      position: position(id),
      deletable: false,
      data: {
        role,
        operationKey,
        title,
        subtitle: label(principal.operation),
        rows,
        sourceSides: SOURCE_SIDES[role],
        targetSides: TARGET_SIDES[role],
        missing: missingRows(id, rows),
      },
    });
  };

  fixed(FIXED_NODES.context, 'context', 'Contexto', contextRows(principal.operation));
  fixed(FIXED_NODES.input, 'input', 'Entrada da principal', requestRows(principal.model, principal.operation, 'req', toggled(FIXED_NODES.input)));
  fixed(FIXED_NODES.output, 'output', 'Saída da principal', responseRows(principal.model, principal.operation, 'res', toggled(FIXED_NODES.output)));

  const stages = callStages(flow);
  for (const call of flow.calls) {
    const entry = input.apis.get(call.apiId);
    const operation = entry?.model?.operations.find((o) => o.operationId === call.operationId);
    const base = { id: call.id, type: 'fields' as const, position: position(call.id), deletable: true };
    if (!entry?.model || !operation) {
      nodes.push({
        ...base,
        data: {
          role: 'call',
          operationKey,
          title: entry ? (entry.model?.info.title ?? entry.api.fileName) : call.apiId,
          subtitle: call.operationId,
          rows: [],
          sourceSides: [],
          targetSides: [],
          missing: {},
          problem: entry ? `A operação ${call.operationId} não existe mais nesta spec.` : 'A spec desta chamada foi removida do projeto.',
        },
      });
      continue;
    }
    const rows = [
      ...requestRows(entry.model, operation, 'req', toggled(call.id)),
      ...responseRows(entry.model, operation, 'res', toggled(call.id)),
    ];
    endpoints.set(call.id, { apiId: call.apiId, model: entry.model, operation, rows });
    nodes.push({
      ...base,
      data: {
        role: 'call',
        operationKey,
        title: entry.model.info.title,
        subtitle: label(operation),
        badge: `etapa ${stages.get(call.id) ?? 1}`,
        rows,
        sourceSides: SOURCE_SIDES.call,
        targetSides: TARGET_SIDES.call,
        missing: missingRows(call.id, rows),
      },
    });
  }

  // Só ligações cujos dois campos existem viram arestas; as outras aparecem nos problemas.
  const edges: MappingEdge[] = [];
  for (const mapping of flow.mappings) {
    const source = endpoints.get(mapping.source.node);
    const target = endpoints.get(mapping.target.node);
    if (!source || !target) continue;
    const sourceField = resolveField(source.model, source.operation, mapping.source.field);
    const targetField = resolveField(target.model, target.operation, mapping.target.field);
    const sourceHandle = visibleHandle(source.rows, mapping.source.field);
    const targetHandle = visibleHandle(target.rows, mapping.target.field);
    if (!sourceField || !targetField || !sourceHandle || !targetHandle) continue;
    const compat = compatibility(
      { model: source.model, apiId: source.apiId, type: sourceField.type },
      { model: target.model, apiId: target.apiId, type: targetField.type },
    );
    const collapsed = !sourceHandle.exact || !targetHandle.exact;
    edges.push({
      id: mapping.id,
      source: mapping.source.node,
      sourceHandle: sourceHandle.id,
      target: mapping.target.node,
      targetHandle: targetHandle.id,
      className: `mapping-${compat}${collapsed ? ' mapping-collapsed' : ''}`,
      data: { compatibility: compat, collapsed },
    });
  }

  return { nodes, edges, diagnostics };
}
