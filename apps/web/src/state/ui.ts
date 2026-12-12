// Estado só da tela, que não vai para o projeto: qual painel está aberto.

import { create } from 'zustand';

interface UiState {
  /** API cujo painel de configurações está aberto. */
  settingsApiId?: string;
  openSettings(apiId: string): void;
  closeSettings(): void;
}

export const useUi = create<UiState>((set) => ({
  openSettings: (apiId) => set({ settingsApiId: apiId }),
  closeSettings: () => set({ settingsApiId: undefined }),
}));
