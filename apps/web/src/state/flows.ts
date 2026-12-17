// Flows of each main API endpoint. The format and the operations come from the core
// (`@scaffbuilder/core`, D34); this store only holds the state and saves it in the browser.

import {
  addCall,
  addLoop,
  addTransform,
  connect,
  dropApi,
  migrateFlowsV1,
  moveNode,
  normalizeFlow,
  removeCall,
  removeLoop,
  removeMapping,
  removeTransform,
  resizeNode,
  setCallLoop,
  setGuard,
  setLoopTarget,
  setTransformInputs,
  toggleField,
  toggleStreaming,
  updateTransform,
  emptyFlow,
  type FieldRef,
  type Flow,
  type Guard,
  type Size,
  type Transform,
  type TransformFunction,
  type XY,
} from '@scaffbuilder/core';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { safeStorage } from './storage.ts';

interface FlowsState {
  selectedOperationId?: string;
  /** Key: `operationId` of the main API operation. */
  flows: Record<string, Flow>;
  select(operationId: string | undefined): void;
  /** `loop`: the for-each node the call goes into; `position` is relative to it. */
  addCall(key: string, apiId: string, operationId: string, position: XY, loop?: string): string;
  moveNode(key: string, nodeId: string, position: XY): void;
  removeCall(key: string, nodeId: string): void;
  connect(key: string, source: FieldRef, target: FieldRef): void;
  removeMapping(key: string, id: string): void;
  toggle(key: string, nodeId: string, path: string): void;
  dropApi(apiId: string): void;
  addLoop(key: string, source: FieldRef, position: XY, size: Size): string;
  removeLoop(key: string, loopId: string): void;
  setLoopTarget(key: string, loopId: string, target: FieldRef | undefined): void;
  setCallLoop(key: string, callId: string, loopId: string | undefined, position: XY): void;
  setGuard(key: string, callId: string, guard: Guard | undefined): void;
  toggleStreaming(key: string, target: FieldRef): void;
  addTransform(key: string, fn: TransformFunction, position: XY): string;
  removeTransform(key: string, id: string): void;
  updateTransform(key: string, id: string, changes: Partial<Omit<Transform, 'id' | 'fn' | 'inputs'>>): void;
  /** `renamed`: old name of each input that remains, so the links follow it. */
  setTransformInputs(key: string, id: string, inputs: string[], renamed?: Record<string, string>): void;
  /** Resizes a node; `position` changes when the top or left edge is dragged. */
  resizeNode(key: string, nodeId: string, size: Size, position: XY): void;
  replaceAll(flows: Record<string, Flow>, selectedOperationId?: string): void;
}

function update(state: FlowsState, key: string, change: (flow: Flow) => Flow): Pick<FlowsState, 'flows'> {
  return { flows: { ...state.flows, [key]: change(state.flows[key] ?? emptyFlow()) } };
}

export const useFlows = create<FlowsState>()(
  persist(
    (set, get) => ({
      flows: {},
      select: (operationId) => set({ selectedOperationId: operationId }),
      addCall: (key, apiId, operationId, position, loop) => {
        const result = addCall(get().flows[key] ?? emptyFlow(), apiId, operationId, position, loop);
        set((state) => ({ flows: { ...state.flows, [key]: result.flow } }));
        return result.id;
      },
      moveNode: (key, nodeId, position) => set((state) => update(state, key, (f) => moveNode(f, nodeId, position))),
      removeCall: (key, nodeId) => set((state) => update(state, key, (f) => removeCall(f, nodeId))),
      connect: (key, source, target) => set((state) => update(state, key, (f) => connect(f, source, target))),
      removeMapping: (key, id) => set((state) => update(state, key, (f) => removeMapping(f, id))),
      toggle: (key, nodeId, path) => set((state) => update(state, key, (f) => toggleField(f, nodeId, path))),
      dropApi: (apiId) => set((state) => ({ flows: dropApi(state.flows, apiId) })),
      addLoop: (key, source, position, size) => {
        const result = addLoop(get().flows[key] ?? emptyFlow(), source, position, size);
        set((state) => ({ flows: { ...state.flows, [key]: result.flow } }));
        return result.id;
      },
      removeLoop: (key, loopId) => set((state) => update(state, key, (f) => removeLoop(f, loopId))),
      setLoopTarget: (key, loopId, target) => set((state) => update(state, key, (f) => setLoopTarget(f, loopId, target))),
      setCallLoop: (key, callId, loopId, position) =>
        set((state) => update(state, key, (f) => setCallLoop(f, callId, loopId, position))),
      setGuard: (key, callId, guard) => set((state) => update(state, key, (f) => setGuard(f, callId, guard))),
      toggleStreaming: (key, target) => set((state) => update(state, key, (f) => toggleStreaming(f, target))),
      addTransform: (key, fn, position) => {
        const result = addTransform(get().flows[key] ?? emptyFlow(), fn, position);
        set((state) => ({ flows: { ...state.flows, [key]: result.flow } }));
        return result.id;
      },
      removeTransform: (key, id) => set((state) => update(state, key, (f) => removeTransform(f, id))),
      updateTransform: (key, id, changes) => set((state) => update(state, key, (f) => updateTransform(f, id, changes))),
      setTransformInputs: (key, id, inputs, renamed) => set((state) => update(state, key, (f) => setTransformInputs(f, id, inputs, renamed))),
      resizeNode: (key, nodeId, size, position) =>
        set((state) => update(state, key, (f) => moveNode(resizeNode(f, nodeId, size), nodeId, position))),
      replaceAll: (flows, selectedOperationId) => set({ flows, selectedOperationId }),
    }),
    {
      // The key is the same as in format 1, so whatever was already saved gets migrated.
      name: 'scaffbuilder:canvas',
      // 3: for-each nodes, guards and streaming; 4: transforms (D10). Older versions are filled in.
      version: 4,
      storage: createJSONStorage(() => safeStorage),
      partialize: (state) => ({ flows: state.flows, selectedOperationId: state.selectedOperationId }),
      migrate: (persisted, version) => migratePersistedFlows(persisted, version),
    },
  ),
);

/** Converts the state saved by older versions of the UI. */
export function migratePersistedFlows(persisted: unknown, version: number): Pick<FlowsState, 'flows' | 'selectedOperationId'> {
  const old = (persisted ?? {}) as { canvases?: unknown; flows?: unknown; selectedOperationId?: unknown };
  const raw = version < 2 ? migrateFlowsV1(old.canvases) : ((old.flows ?? {}) as Record<string, unknown>);
  const flows = Object.fromEntries(Object.entries(raw).map(([key, flow]) => [key, normalizeFlow(flow, key, [])]));
  return {
    flows,
    ...(typeof old.selectedOperationId === 'string' ? { selectedOperationId: old.selectedOperationId } : {}),
  };
}
