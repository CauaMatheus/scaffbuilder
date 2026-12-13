// Estado só da tela, que não vai para o projeto: qual painel está aberto.

import { create } from 'zustand';

interface UiState {
  /** API cujo painel de configurações está aberto. */
  settingsApiId?: string;
  openSettings(apiId: string): void;
  closeSettings(): void;
  /** Painel "Gerar código" aberto. */
  generationOpen: boolean;
  openGeneration(): void;
  closeGeneration(): void;
}

// Um painel lateral por vez: abrir um fecha o outro.
export const useUi = create<UiState>((set) => ({
  openSettings: (apiId) => set({ settingsApiId: apiId, generationOpen: false }),
  closeSettings: () => set({ settingsApiId: undefined }),
  generationOpen: false,
  openGeneration: () => set({ generationOpen: true, settingsApiId: undefined }),
  closeGeneration: () => set({ generationOpen: false }),
}));
