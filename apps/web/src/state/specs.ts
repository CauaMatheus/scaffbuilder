// Loaded specs and which of them is the main API.
//
// The text of each spec is stored (the browser doesn't keep the file paths, D34);
// the model is recomputed from it and kept in an in-memory cache.

import { loadApi, slugifyText, type ApiModel, type ApiSettings, type LoadResult, type ProjectApi } from '@scaffbuilder/core';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { safeStorage } from './storage.ts';

/** Spec stored in the project (D34); the format is the core's. */
export type StoredApi = ProjectApi;

interface SpecsState {
  apis: StoredApi[];
  principalId?: string;
  addSpecs(files: Array<{ name: string; text: string }>): StoredApi[];
  removeApi(id: string): void;
  /** Replaces a spec's content with another version, keeping its id and settings (D35). */
  replaceSpec(id: string, fileName: string, text: string): void;
  /** Replaces an API's settings; `undefined` resets everything to the defaults. */
  updateSettings(id: string, settings: ApiSettings | undefined): void;
  setPrincipal(id: string | undefined): void;
  replaceAll(apis: StoredApi[], principalId: string | undefined): void;
}

const cache = new Map<string, LoadResult>();

/** Result of loading a spec, computed once per text. */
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
