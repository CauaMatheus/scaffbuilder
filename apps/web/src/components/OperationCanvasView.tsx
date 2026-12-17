import { COMPATIBILITY_LABELS, emptyFlow, TRANSFORM_FUNCTIONS, TRANSFORM_LABELS, wouldCreateCycle, type FlowDiagnostic, type TransformFunction } from '@scaffbuilder/core';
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
  type OnNodeDrag,
  type OnNodesChange,
} from '@xyflow/react';
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import type { FieldRow } from '../canvas/fields.ts';
import { buildCanvas, HANDLES, sourceFromHandle, type CanvasNode, type MappingEdge } from '../canvas/flow.ts';
import { useFlows } from '../state/flows.ts';
import { modelOf, useSpecs } from '../state/specs.ts';
import { FieldsNodeView } from './FieldsNodeView.tsx';
import { LoopNodeView } from './LoopNodeView.tsx';
import { TRANSFORM_HINTS, TransformNodeView } from './TransformNodeView.tsx';

/** Tipo MIME usado ao arrastar uma operação da barra lateral para o canvas. */
export const OPERATION_DRAG_TYPE = 'application/x-scaffbuilder-operation';

const nodeTypes: NodeTypes = { fields: FieldsNodeView, loop: LoopNodeView, transform: TransformNodeView };
const EMPTY = emptyFlow();

function mergeNodes(previous: CanvasNode[], next: CanvasNode[]): CanvasNode[] {
  const byId = new Map(previous.map((n) => [n.id, n]));
  return next.map((node) => {
    const old = byId.get(node.id);
    if (!old || old.parentId !== node.parentId) return node;
    return {
      ...node,
      position: old.dragging ? old.position : node.position,
      ...(old.measured ? { measured: old.measured } : {}),
      ...(old.selected !== undefined ? { selected: old.selected } : {}),
      ...(old.dragging !== undefined ? { dragging: old.dragging } : {}),
    } as CanvasNode;
  });
}

function mergeEdges(previous: MappingEdge[], next: MappingEdge[]): MappingEdge[] {
  const selected = new Set(previous.filter((e) => e.selected).map((e) => e.id));
  return next.map((edge) => (selected.has(edge.id) ? { ...edge, selected: true } : edge));
}

function rowsOf(node: CanvasNode | undefined): FieldRow[] {
  return node && node.type !== 'transform' ? node.data.rows : [];
}

export function OperationCanvasView({ operationKey }: { operationKey: string }) {
  const apis = useSpecs((s) => s.apis);
  const principalId = useSpecs((s) => s.principalId);
  const flow = useFlows((s) => s.flows[operationKey]) ?? EMPTY;
  const store = useFlows.getState();
  const { screenToFlowPosition, fitView, getIntersectingNodes, getInternalNode } = useReactFlow<CanvasNode, MappingEdge>();
  const nodesInitialized = useNodesInitialized();
  const fitted = useRef(false);

  const graph = useMemo(() => {
    const principalApi = apis.find((a) => a.id === principalId);
    const principalModel = modelOf(principalApi);
    const operation = principalModel?.operations.find((o) => o.operationId === operationKey);
    if (!principalApi || !principalModel || !operation) return undefined;
    return buildCanvas({
      operationKey,
      principal: { api: principalApi, model: principalModel, operation },
      flow,
      apis: new Map(apis.map((api) => [api.id, { api, model: modelOf(api) }])),
    });
  }, [apis, principalId, flow, operationKey]);

  const [nodes, setNodes] = useState<CanvasNode[]>(graph?.nodes ?? []);
  const [edges, setEdges] = useState<MappingEdge[]>(graph?.edges ?? []);
  useEffect(() => setNodes((previous) => mergeNodes(previous, graph?.nodes ?? [])), [graph]);
  useEffect(() => setEdges((previous) => mergeEdges(previous, graph?.edges ?? [])), [graph]);

  // Enquadra os nós uma vez, depois que eles foram medidos (antes disso o tamanho é desconhecido).
  useEffect(() => {
    if (!nodesInitialized || fitted.current) return;
    fitted.current = true;
    void fitView({ padding: 0.15, maxZoom: 1 });
  }, [nodesInitialized, fitView]);

  const onNodesChange: OnNodesChange<CanvasNode> = useCallback(
    (changes) => {
      setNodes((current) => changes.applyTo(current));
      for (const change of changes) {
        if (change.type === 'position' && change.position && change.dragging !== true) {
          store.moveNode(operationKey, change.id, change.position);
        }
        if (change.type === 'remove') {
          if (flow.loops.some((l) => l.id === change.id)) store.removeLoop(operationKey, change.id);
          else if (flow.transforms.some((t) => t.id === change.id)) store.removeTransform(operationKey, change.id);
          else store.removeCall(operationKey, change.id);
        }
      }
    },
    [operationKey, store, flow.loops, flow.transforms],
  );

  const onEdgesChange: OnEdgesChange<MappingEdge> = useCallback(
    (changes) => {
      setEdges((current) => changes.applyTo(current));
      for (const change of changes) {
        if (change.type !== 'remove') continue;
        if (change.id.startsWith('loop-target:')) store.setLoopTarget(operationKey, change.id.slice('loop-target:'.length), undefined);
        else if (change.id.startsWith('guard:')) store.setGuard(operationKey, change.id.slice('guard:'.length), undefined);
        else if (!change.id.startsWith('loop-source:')) store.removeMapping(operationKey, change.id);
      }
    },
    [operationKey, store],
  );

  /** Ao soltar uma chamada sobre um "Para cada", ela passa a rodar por item; ao tirá-la de lá, deixa de rodar. */
  const onNodeDragStop: OnNodeDrag<CanvasNode> = useCallback(
    (_, node) => {
      if (node.type !== 'fields' || node.data.role !== 'call') return;
      const absolute = getInternalNode(node.id)?.internals.positionAbsolute ?? node.position;
      const loop = getIntersectingNodes(node).find((n) => n.type === 'loop');
      if (loop && loop.id !== node.parentId) {
        store.setCallLoop(operationKey, node.id, loop.id, { x: absolute.x - loop.position.x, y: absolute.y - loop.position.y });
      } else if (!loop && node.parentId) {
        store.setCallLoop(operationKey, node.id, undefined, { x: absolute.x, y: absolute.y });
      }
    },
    [operationKey, store, getIntersectingNodes, getInternalNode],
  );

  const isValidConnection: IsValidConnection<MappingEdge> = useCallback(
    (connection: Edge | Connection) => {
      const { source, target, sourceHandle, targetHandle } = connection;
      if (!sourceHandle || !targetHandle || sourceHandle.includes(':section:') || targetHandle.includes(':section:')) return false;
      if (sourceHandle === HANDLES.loopItems || targetHandle === HANDLES.loopSource) return false;
      // A condição de uma chamada usa o campo de origem, não a saída de uma transformação.
      if (targetHandle === HANDLES.guard && flow.transforms.some((t) => t.id === source)) return false;
      if (sourceHandle === HANDLES.loopResult) {
        // O resultado de um "Para cada" só vai para um campo de lista.
        return rowsOf(nodes.find((n) => n.id === target)).find((r) => r.id === targetHandle)?.type?.kind === 'array';
      }
      return !wouldCreateCycle(flow, sourceFromHandle(flow, source, sourceHandle).node, target);
    },
    [flow, nodes],
  );

  const onConnect: OnConnect = useCallback(
    (connection) => {
      const { source, target, sourceHandle, targetHandle } = connection;
      if (!sourceHandle || !targetHandle) return;
      if (sourceHandle === HANDLES.loopResult) {
        store.setLoopTarget(operationKey, source, { node: target, field: targetHandle });
        return;
      }
      const from = sourceFromHandle(flow, source, sourceHandle);
      if (targetHandle === HANDLES.guard) {
        const row = rowsOf(nodes.find((n) => n.id === source)).find((r) => r.id === sourceHandle);
        const isBoolean = row?.type?.kind === 'primitive' && row.type.type === 'boolean';
        store.setGuard(operationKey, target, { field: from, operator: isBoolean ? 'isTrue' : 'exists' });
        return;
      }
      store.connect(operationKey, from, { node: target, field: targetHandle });
    },
    [operationKey, store, flow, nodes],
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
      const at = screenToFlowPosition({ x: event.clientX, y: event.clientY });
      // Solta dentro de um "Para cada" quando o ponto cai sobre ele.
      const loop = getIntersectingNodes({ x: at.x, y: at.y, width: 1, height: 1 }).find((n) => n.type === 'loop');
      if (loop) store.addCall(operationKey, apiId, operationId, { x: at.x - loop.position.x, y: at.y - loop.position.y }, loop.id);
      else store.addCall(operationKey, apiId, operationId, at);
    },
    [operationKey, store, screenToFlowPosition, getIntersectingNodes],
  );

  const focusNode = useCallback((node: string) => void fitView({ nodes: [{ id: node }], duration: 300, maxZoom: 1 }), [fitView]);

  /** Nova transformação no meio da área visível do canvas. */
  const addTransformAtCenter = useCallback(
    (fn: TransformFunction) => {
      const bounds = document.querySelector('.react-flow')?.getBoundingClientRect();
      const center = bounds ? { x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 } : { x: window.innerWidth / 2, y: window.innerHeight / 2 };
      const at = screenToFlowPosition(center);
      store.addTransform(operationKey, fn, { x: at.x - 140, y: at.y - 60 });
    },
    [operationKey, store, screenToFlowPosition],
  );

  if (!graph) return null;

  const counts = { ok: 0, conversion: 0, transform: 0, object: 0 };
  for (const edge of graph.edges) if (edge.data?.compatibility) counts[edge.data.compatibility]++;

  return (
    <ReactFlow<CanvasNode, MappingEdge>
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      onNodesChange={onNodesChange}
      onEdgesChange={onEdgesChange}
      onNodeDragStop={onNodeDragStop}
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
        <Legend className="border-t-2 border-dashed border-rose-600" label={`${COMPATIBILITY_LABELS.transform} (${counts.transform})`} />
        <Legend className="bg-violet-600" label={`${COMPATIBILITY_LABELS.object} (${counts.object})`} />
        <Legend className="border-t-2 border-dashed border-violet-600" label="Lista do “Para cada”" />
        <Legend className="border-t-2 border-dotted border-amber-600" label="Condição" />
      </Panel>
      <ProblemsPanel diagnostics={graph.diagnostics} onFocus={focusNode} />
      <Panel position="bottom-right" className="mb-6 rounded-md border border-amber-200 bg-white/95 px-2 py-1.5 text-xs shadow-sm">
        <label className="flex items-center gap-2">
          <span className="font-medium text-amber-900">+ Transformação</span>
          <select
            className="rounded border border-slate-300 bg-white px-1 py-0.5"
            aria-label="Acrescentar transformação"
            value=""
            onChange={(e) => {
              const fn = e.currentTarget.value as TransformFunction;
              if (fn) addTransformAtCenter(fn);
            }}
          >
            <option value="">escolha a função</option>
            {TRANSFORM_FUNCTIONS.map((fn) => (
              <option key={fn} value={fn} title={TRANSFORM_HINTS[fn]}>
                {TRANSFORM_LABELS[fn]}
              </option>
            ))}
          </select>
        </label>
      </Panel>
      {flow.calls.length === 0 && (
        <Panel position="bottom-center" className="mb-4 rounded-md bg-slate-800 px-3 py-2 text-xs text-white shadow">
          Arraste operações das APIs secundárias para o canvas e ligue os campos. Para converter ou combinar valores, use “+ Transformação”.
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

const SEVERITY_ORDER = { error: 0, warning: 1, info: 2 } as const;
const SEVERITY_STYLE = {
  error: 'text-rose-700',
  warning: 'text-amber-700',
  info: 'text-slate-500',
} as const;
const SEVERITY_LABEL = { error: 'erro', warning: 'aviso', info: 'nota' } as const;

function ProblemsPanel({ diagnostics, onFocus }: { diagnostics: FlowDiagnostic[]; onFocus: (node: string) => void }) {
  // Começa fechado para não cobrir os nós; o resumo já mostra quantos problemas há.
  const [open, setOpen] = useState(false);
  if (diagnostics.length === 0) {
    return (
      <Panel position="top-left" className="rounded-md border border-emerald-200 bg-emerald-50/95 px-3 py-2 text-xs text-emerald-800 shadow-sm">
        Nenhum problema neste endpoint.
      </Panel>
    );
  }
  const sorted = [...diagnostics].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
  const count = (severity: FlowDiagnostic['severity']) => diagnostics.filter((d) => d.severity === severity).length;
  const summary = (['error', 'warning', 'info'] as const)
    .filter((s) => count(s) > 0)
    .map((s) => `${count(s)} ${SEVERITY_LABEL[s]}${count(s) > 1 ? 's' : ''}`)
    .join(' · ');

  return (
    <Panel position="top-left" className="w-80 rounded-md border border-slate-200 bg-white/95 text-xs shadow-sm">
      <button
        type="button"
        className="flex w-full items-center gap-2 px-3 py-2 text-left font-medium text-slate-700"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span>{open ? '▾' : '▸'}</span>
        <span>Problemas</span>
        <span className="ml-auto font-normal text-slate-500">{summary}</span>
      </button>
      {open && (
        <ul className="max-h-64 space-y-1 overflow-auto border-t border-slate-100 px-3 py-2">
          {sorted.map((d, i) => (
            <li key={i} className={SEVERITY_STYLE[d.severity]}>
              {d.node ? (
                <button type="button" className="text-left hover:underline" onClick={() => onFocus(d.node!)} title="Mostrar no canvas">
                  {d.message}
                </button>
              ) : (
                d.message
              )}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
