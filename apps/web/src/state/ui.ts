// UI-only state, which doesn't go into the project: which panel is open.

import { create } from 'zustand';

interface UiState {
  /** API whose settings panel is open. */
  settingsApiId?: string;
  openSettings(apiId: string): void;
  closeSettings(): void;
  /** Whether the code generation panel is open. */
  generationOpen: boolean;
  openGeneration(): void;
  closeGeneration(): void;
}

// One side panel at a time: opening one closes the other.
export const useUi = create<UiState>((set) => ({
  openSettings: (apiId) => set({ settingsApiId: apiId, generationOpen: false }),
  closeSettings: () => set({ settingsApiId: undefined }),
  generationOpen: false,
  openGeneration: () => set({ generationOpen: true, settingsApiId: undefined }),
  closeGeneration: () => set({ generationOpen: false }),
}));
