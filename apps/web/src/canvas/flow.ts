// Monta os nós e as ligações do React Flow a partir do estado de um canvas.

import type { ApiModel, OperationModel } from '@scaffbuilder/core';
import type { Edge, Node } from '@xyflow/react';
import { FIXED_NODES, type Mapping, type OperationCanvas, type XY } from '../state/canvases.ts';
import type { StoredApi } from '../state/specs.ts';
import { compatibility, type Compatibility } from '@scaffbuilder/core';
import { contextRows, fieldType, requestRows, responseRows, visibleHandle, type FieldRow, type Side } from './fields.ts';
import { callStages } from './graph.ts';

export type NodeKind = 'input' | 'output' | 'context' | 'call';

export interface FieldsNodeData extends Record<string, unknown> {
  kind: NodeKind;
  operationKey: string;
  title: string;
  subtitle: string;
  badge?: string;
  rows: FieldRow[];
  /** Lados cujas linhas são origem de ligações (alça à direita). */
  sourceSides: Side[];
  /** Lados cujas linhas são destino de ligações (alça à esquerda). */
  targetSides: Side[];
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
  canvas: OperationCanvas;
  apis: Map<string, { api: StoredApi; model: ApiModel | undefined }>;
}

export interface Flow {
  nodes: FieldsNode[];
  edges: MappingEdge[];
  /** Ligações cujos campos não existem mais na spec atual. */
  broken: Mapping[];
}

const DEFAULT_POSITIONS: Record<string, XY> = {
  [FIXED_NODES.context]: { x: 0, y: 0 },
  [FIXED_NODES.input]: { x: 0, y: 220 },
  [FIXED_NODES.output]: { x: 1100, y: 0 },
};

interface Endpoint {
  apiId: string;
  model: ApiModel;
  operation: OperationModel;
  rows: FieldRow[];
}

function label(operation: OperationModel): string {
  return `${operation.method.toUpperCase()} ${operation.path}`;
}

export function buildFlow(input: FlowInput): Flow {
  const { operationKey, principal, canvas } = input;
  const toggled = (node: string) => canvas.toggled[node] ?? [];
  const position = (node: string) => canvas.positions[node] ?? DEFAULT_POSITIONS[node] ?? { x: 0, y: 0 };
  const endpoints = new Map<string, Endpoint>();
  const nodes: FieldsNode[] = [];

  const fixed = (id: string, kind: NodeKind, title: string, rows: FieldRow[], sides: Partial<Pick<FieldsNodeData, 'sourceSides' | 'targetSides'>>) => {
    endpoints.set(id, { apiId: principal.api.id, model: principal.model, operation: principal.operation, rows });
    nodes.push({
      id,
      type: 'fields',
      position: position(id),
      deletable: false,
      data: {
        kind,
        operationKey,
        title,
        subtitle: label(principal.operation),
        rows,
        sourceSides: sides.sourceSides ?? [],
        targetSides: sides.targetSides ?? [],
      },
    });
  };

  fixed(FIXED_NODES.context, 'context', 'Contexto', contextRows(principal.operation), { sourceSides: ['ctx'] });
  fixed(
    FIXED_NODES.input,
    'input',
    'Entrada da principal',
    requestRows(principal.model, principal.operation, 'req', toggled(FIXED_NODES.input)),
    { sourceSides: ['req'] },
  );
  fixed(
    FIXED_NODES.output,
    'output',
    'Saída da principal',
    responseRows(principal.model, principal.operation, 'res', toggled(FIXED_NODES.output)),
    { targetSides: ['res'] },
  );

  const stages = callStages(
    canvas.calls.map((c) => c.id),
    canvas.mappings,
  );
  for (const call of canvas.calls) {
    const entry = input.apis.get(call.apiId);
    const operation = entry?.model?.operations.find((o) => o.operationId === call.operationId);
    const base = {
      id: call.id,
      type: 'fields' as const,
      position: call.position,
      deletable: true,
    };
    if (!entry?.model || !operation) {
      nodes.push({
        ...base,
        data: {
          kind: 'call',
          operationKey,
          title: entry ? (entry.model?.info.title ?? entry.api.fileName) : call.apiId,
          subtitle: call.operationId,
          rows: [],
          sourceSides: [],
          targetSides: [],
          problem: entry ? `A operação ${call.operationId} não existe mais nesta spec.` : 'A spec desta chamada foi removida.',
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
        kind: 'call',
        operationKey,
        title: entry.model.info.title,
        subtitle: label(operation),
        badge: `etapa ${stages.get(call.id) ?? 1}`,
        rows,
        sourceSides: ['res'],
        targetSides: ['req'],
      },
    });
  }

  const edges: MappingEdge[] = [];
  const broken: Mapping[] = [];
  for (const mapping of canvas.mappings) {
    const source = endpoints.get(mapping.source.node);
    const target = endpoints.get(mapping.target.node);
    const sourceType = source && fieldType(source.model, source.operation, mapping.source.field);
    const targetType = target && fieldType(target.model, target.operation, mapping.target.field);
    const sourceHandle = source && visibleHandle(source.rows, mapping.source.field);
    const targetHandle = target && visibleHandle(target.rows, mapping.target.field);
    if (!source || !target || !sourceType || !targetType || !sourceHandle || !targetHandle) {
      broken.push(mapping);
      continue;
    }
    const compat = compatibility(
      { model: source.model, apiId: source.apiId, type: sourceType },
      { model: target.model, apiId: target.apiId, type: targetType },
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

  return { nodes, edges, broken };
}
