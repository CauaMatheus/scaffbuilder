// Fluxos de cada endpoint da principal. O formato e as operações vêm do núcleo
// (`@scaffbuilder/core`, D34); este store só guarda o estado e o salva no navegador.

import {
  addCall,
  connect,
  dropApi,
  migrateFlowsV1,
  moveNode,
  normalizeFlow,
  removeCall,
  removeMapping,
  toggleField,
  emptyFlow,
  type FieldRef,
  type Flow,
  type XY,
} from '@scaffbuilder/core';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { safeStorage } from './storage.ts';

interface FlowsState {
  selectedOperationId?: string;
  /** Chave: `operationId` da operação da principal. */
  flows: Record<string, Flow>;
  select(operationId: string | undefined): void;
  addCall(key: string, apiId: string, operationId: string, position: XY): string;
  moveNode(key: string, nodeId: string, position: XY): void;
  removeCall(key: string, nodeId: string): void;
  connect(key: string, source: FieldRef, target: FieldRef): void;
  removeMapping(key: string, id: string): void;
  toggle(key: string, nodeId: string, path: string): void;
  dropApi(apiId: string): void;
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
      addCall: (key, apiId, operationId, position) => {
        const result = addCall(get().flows[key] ?? emptyFlow(), apiId, operationId, position);
        set((state) => ({ flows: { ...state.flows, [key]: result.flow } }));
        return result.id;
      },
      moveNode: (key, nodeId, position) => set((state) => update(state, key, (f) => moveNode(f, nodeId, position))),
      removeCall: (key, nodeId) => set((state) => update(state, key, (f) => removeCall(f, nodeId))),
      connect: (key, source, target) => set((state) => update(state, key, (f) => connect(f, source, target))),
      removeMapping: (key, id) => set((state) => update(state, key, (f) => removeMapping(f, id))),
      toggle: (key, nodeId, path) => set((state) => update(state, key, (f) => toggleField(f, nodeId, path))),
      dropApi: (apiId) => set((state) => ({ flows: dropApi(state.flows, apiId) })),
      replaceAll: (flows, selectedOperationId) => set({ flows, selectedOperationId }),
    }),
    {
      // A chave é a mesma do formato 1, para o que já estava salvo ser migrado.
      name: 'scaffbuilder:canvas',
      version: 2,
      storage: createJSONStorage(() => safeStorage),
      partialize: (state) => ({ flows: state.flows, selectedOperationId: state.selectedOperationId }),
      migrate: (persisted, version) => migratePersistedFlows(persisted, version),
    },
  ),
);

/** Converte o estado salvo por versões anteriores da tela. */
export function migratePersistedFlows(persisted: unknown, version: number): Pick<FlowsState, 'flows' | 'selectedOperationId'> {
  const old = (persisted ?? {}) as { canvases?: unknown; flows?: unknown; selectedOperationId?: unknown };
  const raw = version < 2 ? migrateFlowsV1(old.canvases) : ((old.flows ?? {}) as Record<string, unknown>);
  const flows = Object.fromEntries(Object.entries(raw).map(([key, flow]) => [key, normalizeFlow(flow, key, [])]));
  return {
    flows,
    ...(typeof old.selectedOperationId === 'string' ? { selectedOperationId: old.selectedOperationId } : {}),
  };
}
