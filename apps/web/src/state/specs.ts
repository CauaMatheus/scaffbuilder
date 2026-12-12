// Specs carregadas e qual delas é a principal.
//
// O texto de cada spec fica guardado (o browser não guarda o caminho dos arquivos, D34);
// o modelo é recalculado a partir dele e mantido num cache em memória.

import { loadApi, slugifyText, type ApiModel, type ApiSettings, type LoadResult, type ProjectApi } from '@scaffbuilder/core';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { safeStorage } from './storage.ts';

/** Spec guardada no projeto (D34); o formato é o do núcleo. */
export type StoredApi = ProjectApi;

interface SpecsState {
  apis: StoredApi[];
  principalId?: string;
  addSpecs(files: Array<{ name: string; text: string }>): StoredApi[];
  removeApi(id: string): void;
  /** Troca o conteúdo de uma spec por outra versão, mantendo o id e as configurações (D35). */
  replaceSpec(id: string, fileName: string, text: string): void;
  /** Substitui as configurações de uma API; `undefined` volta tudo ao padrão. */
  updateSettings(id: string, settings: ApiSettings | undefined): void;
  setPrincipal(id: string | undefined): void;
  replaceAll(apis: StoredApi[], principalId: string | undefined): void;
}

const cache = new Map<string, LoadResult>();

/** Resultado da leitura de uma spec, calculado uma vez por texto. */
export function loadResultOf(api: StoredApi): LoadResult {
  let result = cache.get(api.text);
  if (!result) {
    result = loadApi(api.text);
    cache.set(api.text, result);
  }
  return result;
}

export function modelOf(api: StoredApi | undefined): ApiModel | undefined {
  return api ? loadResultOf(api).model : undefined;
}

/** `API Accounts - Open Finance Brasil` → `api-accounts-open-finance-brasil`. */
export const slugify = slugifyText;

function uniqueId(base: string, taken: Set<string>): string {
  let id = base;
  for (let i = 2; taken.has(id); i++) id = `${base}-${i}`;
  taken.add(id);
  return id;
}

export const useSpecs = create<SpecsState>()(
  persist(
    (set, get) => ({
      apis: [],
      addSpecs: (files) => {
        const taken = new Set(get().apis.map((a) => a.id));
        const added = files.map((file) => {
          const model = loadResultOf({ id: '', fileName: file.name, text: file.text }).model;
          const base = slugify(model?.info.title || file.name.replace(/\.(ya?ml|json)$/i, ''));
          return { id: uniqueId(base, taken), fileName: file.name, text: file.text };
        });
        set((state) => ({ apis: [...state.apis, ...added] }));
        return added;
      },
      removeApi: (id) =>
        set((state) => ({
          apis: state.apis.filter((a) => a.id !== id),
          principalId: state.principalId === id ? undefined : state.principalId,
        })),
      replaceSpec: (id, fileName, text) =>
        set((state) => ({ apis: state.apis.map((a) => (a.id === id ? { ...a, fileName, text } : a)) })),
      updateSettings: (id, settings) =>
        set((state) => ({
          apis: state.apis.map((a) => {
            if (a.id !== id) return a;
            const { settings: _old, ...rest } = a;
            return settings && Object.keys(settings).length > 0 ? { ...rest, settings } : rest;
          }),
        })),
      setPrincipal: (id) => set({ principalId: id }),
      replaceAll: (apis, principalId) => set({ apis, principalId }),
    }),
    {
      name: 'scaffbuilder:specs',
      version: 1,
      storage: createJSONStorage(() => safeStorage),
      partialize: (state) => ({ apis: state.apis, principalId: state.principalId }),
    },
  ),
);
