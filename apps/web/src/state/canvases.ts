// Estado do canvas de cada endpoint da principal (D5: um canvas por endpoint).
//
// Formato provisório: o modelo de mapeamento do núcleo (arquivo de projeto D34, fan-out e
// condições D9) vai formalizar isto. Por enquanto um mapeamento liga um campo de origem a um
// campo de destino, identificados pelo nó e pelo caminho do campo.

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { safeStorage } from './storage.ts';

export interface XY {
  x: number;
  y: number;
}

/** Chamada a uma operação de uma API secundária, colocada no canvas. */
export interface CallNode {
  id: string;
  apiId: string;
  operationId: string;
  position: XY;
}

/** Um campo de um nó: `field` é o id da alça, como `res:body.data[].accountId`. */
export interface FieldEnd {
  node: string;
  field: string;
}

export interface Mapping {
  id: string;
  source: FieldEnd;
  target: FieldEnd;
}

export interface OperationCanvas {
  calls: CallNode[];
  mappings: Mapping[];
  /** Posições dos nós fixos (entrada, saída e contexto) quando a pessoa os move. */
  positions: Record<string, XY>;
  /** Por nó, os caminhos cujo estado (aberto/fechado) difere do padrão. */
  toggled: Record<string, string[]>;
  nextCall: number;
}

export const FIXED_NODES = { input: 'entrada', output: 'saida', context: 'contexto' } as const;

export function emptyCanvas(): OperationCanvas {
  return { calls: [], mappings: [], positions: {}, toggled: {}, nextCall: 1 };
}

export function mappingId(source: FieldEnd, target: FieldEnd): string {
  return `${source.node}|${source.field}->${target.node}|${target.field}`;
}

interface CanvasesState {
  selectedOperationId?: string;
  /** Chave: `operationId` da operação da principal. */
  canvases: Record<string, OperationCanvas>;
  select(operationId: string | undefined): void;
  addCall(operationKey: string, apiId: string, operationId: string, position: XY): string;
  moveNode(operationKey: string, nodeId: string, position: XY): void;
  removeCall(operationKey: string, nodeId: string): void;
  /** Liga dois campos. Um campo de destino recebe só uma ligação: a nova substitui a anterior. */
  connect(operationKey: string, source: FieldEnd, target: FieldEnd): void;
  removeMapping(operationKey: string, id: string): void;
  toggle(operationKey: string, nodeId: string, path: string): void;
  /** Remove as chamadas a uma API (quando a spec é retirada do projeto). */
  dropApi(apiId: string): void;
  replaceAll(canvases: Record<string, OperationCanvas>, selectedOperationId?: string): void;
}

function update(
  state: CanvasesState,
  key: string,
  change: (canvas: OperationCanvas) => OperationCanvas,
): Pick<CanvasesState, 'canvases'> {
  return { canvases: { ...state.canvases, [key]: change(state.canvases[key] ?? emptyCanvas()) } };
}

export const useCanvases = create<CanvasesState>()(
  persist(
    (set) => ({
      canvases: {},
      select: (operationId) => set({ selectedOperationId: operationId }),
      addCall: (key, apiId, operationId, position) => {
        let id = '';
        set((state) =>
          update(state, key, (canvas) => {
            id = `chamada-${canvas.nextCall}`;
            return {
              ...canvas,
              calls: [...canvas.calls, { id, apiId, operationId, position }],
              nextCall: canvas.nextCall + 1,
            };
          }),
        );
        return id;
      },
      moveNode: (key, nodeId, position) =>
        set((state) =>
          update(state, key, (canvas) =>
            canvas.calls.some((c) => c.id === nodeId)
              ? { ...canvas, calls: canvas.calls.map((c) => (c.id === nodeId ? { ...c, position } : c)) }
              : { ...canvas, positions: { ...canvas.positions, [nodeId]: position } },
          ),
        ),
      removeCall: (key, nodeId) =>
        set((state) =>
          update(state, key, (canvas) => ({
            ...canvas,
            calls: canvas.calls.filter((c) => c.id !== nodeId),
            mappings: canvas.mappings.filter((m) => m.source.node !== nodeId && m.target.node !== nodeId),
            toggled: Object.fromEntries(Object.entries(canvas.toggled).filter(([node]) => node !== nodeId)),
          })),
        ),
      connect: (key, source, target) =>
        set((state) =>
          update(state, key, (canvas) => ({
            ...canvas,
            mappings: [
              ...canvas.mappings.filter((m) => !(m.target.node === target.node && m.target.field === target.field)),
              { id: mappingId(source, target), source, target },
            ],
          })),
        ),
      removeMapping: (key, id) =>
        set((state) => update(state, key, (canvas) => ({ ...canvas, mappings: canvas.mappings.filter((m) => m.id !== id) }))),
      toggle: (key, nodeId, path) =>
        set((state) =>
          update(state, key, (canvas) => {
            const current = canvas.toggled[nodeId] ?? [];
            const next = current.includes(path) ? current.filter((p) => p !== path) : [...current, path];
            return { ...canvas, toggled: { ...canvas.toggled, [nodeId]: next } };
          }),
        ),
      dropApi: (apiId) =>
        set((state) => ({
          canvases: Object.fromEntries(
            Object.entries(state.canvases).map(([key, canvas]) => {
              const removed = new Set(canvas.calls.filter((c) => c.apiId === apiId).map((c) => c.id));
              return [
                key,
                {
                  ...canvas,
                  calls: canvas.calls.filter((c) => !removed.has(c.id)),
                  mappings: canvas.mappings.filter((m) => !removed.has(m.source.node) && !removed.has(m.target.node)),
                },
              ];
            }),
          ),
        })),
      replaceAll: (canvases, selectedOperationId) => set({ canvases, selectedOperationId }),
    }),
    {
      name: 'scaffbuilder:canvas',
      version: 1,
      storage: createJSONStorage(() => safeStorage),
      partialize: (state) => ({ canvases: state.canvases, selectedOperationId: state.selectedOperationId }),
    },
  ),
);
