// Local storage of the project (D34: "autosave in the browser"). Write failures, such as
// exceeding the localStorage quota with large specs, must not bring down the UI: they are
// recorded and shown in a warning.

import type { StateStorage } from 'zustand/middleware';
import { create } from 'zustand';

interface StorageStatus {
  error?: string;
  setError(error: string | undefined): void;
}

export const useStorageStatus = create<StorageStatus>((set) => ({
  setError: (error) => set({ error }),
}));

const memory = new Map<string, string>();

function backend(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  if (typeof localStorage !== 'undefined') return localStorage;
  return {
    getItem: (key) => memory.get(key) ?? null,
    setItem: (key, value) => void memory.set(key, value),
    removeItem: (key) => void memory.delete(key),
  };
}

export const safeStorage: StateStorage = {
  getItem: (key) => backend().getItem(key),
  setItem: (key, value) => {
    try {
      backend().setItem(key, value);
      if (useStorageStatus.getState().error) useStorageStatus.getState().setError(undefined);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      useStorageStatus
        .getState()
        .setError(`Não foi possível salvar o projeto no navegador (${reason}). Exporte o projeto para não perder o trabalho.`);
    }
  },
  removeItem: (key) => backend().removeItem(key),
};
