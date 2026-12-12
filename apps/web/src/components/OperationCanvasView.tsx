import {
  Background,
  Controls,
  Panel,
  ReactFlow,
  useNodesInitialized,
  useReactFlow,
  type Connection,
  type Edge,
  type IsValidConnection,
  type NodeTypes,
  type OnConnect,
  type OnEdgesChange,
  type OnNodesChange,
} from '@xyflow/react';
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { COMPATIBILITY_LABELS } from '../canvas/compat.ts';
import { buildFlow, type FieldsNode, type MappingEdge } from '../canvas/flow.ts';
import { wouldCreateCycle } from '../canvas/graph.ts';
import { emptyCanvas, useCanvases } from '../state/canvases.ts';
import { modelOf, useSpecs } from '../state/specs.ts';
import { FieldsNodeView } from './FieldsNodeView.tsx';

/** Tipo MIME usado ao arrastar uma operação da barra lateral para o canvas. */
export const OPERATION_DRAG_TYPE = 'application/x-scaffbuilder-operation';

const nodeTypes: NodeTypes = { fields: FieldsNodeView };
const EMPTY = emptyCanvas();

function mergeNodes(previous: FieldsNode[], next: FieldsNode[]): FieldsNode[] {
  const byId = new Map(previous.map((n) => [n.id, n]));
  return next.map((node) => {
    const old = byId.get(node.id);
    if (!old) return node;
    return {
      ...node,
      position: old.dragging ? old.position : node.position,
      ...(old.measured ? { measured: old.measured } : {}),
      ...(old.selected !== undefined ? { selected: old.selected } : {}),
      ...(old.dragging !== undefined ? { dragging: old.dragging } : {}),
    };
  });
}

function mergeEdges(previous: MappingEdge[], next: MappingEdge[]): MappingEdge[] {
  const selected = new Set(previous.filter((e) => e.selected).map((e) => e.id));
  return next.map((edge) => (selected.has(edge.id) ? { ...edge, selected: true } : edge));
}

export function OperationCanvasView({ operationKey }: { operationKey: string }) {
  const apis = useSpecs((s) => s.apis);
  const principalId = useSpecs((s) => s.principalId);
  const canvas = useCanvases((s) => s.canvases[operationKey]) ?? EMPTY;
  const { connect, addCall, moveNode, removeCall, removeMapping } = useCanvases.getState();
  const { screenToFlowPosition, fitView } = useReactFlow();
  const nodesInitialized = useNodesInitialized();
  const fitted = useRef(false);

  const flow = useMemo(() => {
    const principalApi = apis.find((a) => a.id === principalId);
    const principalModel = modelOf(principalApi);
    const operation = principalModel?.operations.find((o) => o.operationId === operationKey);
    if (!principalApi || !principalModel || !operation) return undefined;
    return buildFlow({
      operationKey,
      principal: { api: principalApi, model: principalModel, operation },
      canvas,
      apis: new Map(apis.map((api) => [api.id, { api, model: modelOf(api) }])),
    });
  }, [apis, principalId, canvas, operationKey]);

  const [nodes, setNodes] = useState<FieldsNode[]>(flow?.nodes ?? []);
  const [edges, setEdges] = useState<MappingEdge[]>(flow?.edges ?? []);
  useEffect(() => setNodes((previous) => mergeNodes(previous, flow?.nodes ?? [])), [flow]);
  useEffect(() => setEdges((previous) => mergeEdges(previous, flow?.edges ?? [])), [flow]);

  // Enquadra os nós uma vez, depois que eles foram medidos (antes disso o tamanho é desconhecido).
  useEffect(() => {
    if (!nodesInitialized || fitted.current) return;
    fitted.current = true;
    void fitView({ padding: 0.15, maxZoom: 1 });
  }, [nodesInitialized, fitView]);

  const onNodesChange: OnNodesChange<FieldsNode> = useCallback(
    (changes) => {
      setNodes((current) => changes.applyTo(current));
      for (const change of changes) {
        if (change.type === 'position' && change.position && change.dragging !== true) {
          moveNode(operationKey, change.id, change.position);
        }
        if (change.type === 'remove') removeCall(operationKey, change.id);
      }
    },
    [operationKey, moveNode, removeCall],
  );

  const onEdgesChange: OnEdgesChange<MappingEdge> = useCallback(
    (changes) => {
      setEdges((current) => changes.applyTo(current));
      for (const change of changes) if (change.type === 'remove') removeMapping(operationKey, change.id);
    },
    [operationKey, removeMapping],
  );

  const isValidConnection: IsValidConnection<MappingEdge> = useCallback(
    (connection: Edge | Connection) => {
      const { source, target, sourceHandle, targetHandle } = connection;
      if (!sourceHandle || !targetHandle || sourceHandle.includes(':section:') || targetHandle.includes(':section:')) return false;
      return !wouldCreateCycle(canvas.mappings, source, target);
    },
    [canvas.mappings],
  );

  const onConnect: OnConnect = useCallback(
    (connection) => {
      if (!connection.sourceHandle || !connection.targetHandle) return;
      connect(
        operationKey,
        { node: connection.source, field: connection.sourceHandle },
        { node: connection.target, field: connection.targetHandle },
      );
    },
    [operationKey, connect],
  );

  const onDragOver = useCallback((event: DragEvent) => {
    if (!event.dataTransfer.types.includes(OPERATION_DRAG_TYPE)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  }, []);

  const onDrop = useCallback(
    (event: DragEvent) => {
      const raw = event.dataTransfer.getData(OPERATION_DRAG_TYPE);
      if (!raw) return;
      event.preventDefault();
      const { apiId, operationId } = JSON.parse(raw) as { apiId: string; operationId: string };
      addCall(operationKey, apiId, operationId, screenToFlowPosition({ x: event.clientX, y: event.clientY }));
    },
    [operationKey, addCall, screenToFlowPosition],
  );

  if (!flow) return null;

  const counts = { ok: 0, conversion: 0, object: 0 };
  for (const edge of flow.edges) if (edge.data) counts[edge.data.compatibility]++;

  return (
    <ReactFlow<FieldsNode, MappingEdge>
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      onNodesChange={onNodesChange}
      onEdgesChange={onEdgesChange}
      onConnect={onConnect}
      isValidConnection={isValidConnection}
      onDragOver={onDragOver}
      onDrop={onDrop}
      deleteKeyCode={['Backspace', 'Delete']}
      forceColorMode="light"
      minZoom={0.2}
    >
      <Background gap={16} />
      <Controls showInteractive={false} />
      <Panel position="top-right" className="rounded-md border border-slate-200 bg-white/90 px-3 py-2 text-xs text-slate-700 shadow-sm">
        <div className="mb-1 font-medium">Ligações</div>
        <Legend className="bg-slate-600" label={`${COMPATIBILITY_LABELS.ok} (${counts.ok})`} />
        <Legend className="border-t-2 border-dashed border-amber-600" label={`${COMPATIBILITY_LABELS.conversion} (${counts.conversion})`} />
        <Legend className="bg-violet-600" label={`${COMPATIBILITY_LABELS.object} (${counts.object})`} />
        {flow.broken.length > 0 && (
          <div className="mt-1 text-rose-700">{flow.broken.length} ligação(ões) com campo que não existe mais</div>
        )}
      </Panel>
      {canvas.calls.length === 0 && (
        <Panel position="bottom-center" className="mb-4 rounded-md bg-slate-800 px-3 py-2 text-xs text-white shadow">
          Arraste operações das APIs secundárias para o canvas e ligue os campos.
        </Panel>
      )}
    </ReactFlow>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className={`inline-block h-0.5 w-6 ${className}`} />
      <span>{label}</span>
    </div>
  );
}
