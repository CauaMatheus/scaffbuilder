// Alvo e opções da geração de código (D2, D34): vão para o arquivo de projeto.

import type { GenerationSettings } from '@scaffbuilder/core';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { safeStorage } from './storage.ts';

interface GenerationState {
  settings?: GenerationSettings;
  setOptions(target: string, options: Record<string, unknown>): void;
  replaceAll(settings: GenerationSettings | undefined): void;
}

export const useGeneration = create<GenerationState>()(
  persist(
    (set) => ({
      setOptions: (target, options) => set({ settings: { target, options } }),
      replaceAll: (settings) => set(settings ? { settings } : { settings: undefined }),
    }),
    { name: 'scaffbuilder:generation', version: 1, storage: createJSONStorage(() => safeStorage) },
  ),
);
