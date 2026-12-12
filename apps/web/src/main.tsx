import '@xyflow/react/dist/style.css';
import './index.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { useCanvases } from './state/canvases.ts';
import { useSpecs } from './state/specs.ts';

// Em desenvolvimento, expõe o estado para inspeção e testes no navegador.
if (import.meta.env.DEV) {
  Object.assign(window, { __scaffbuilder: { specs: useSpecs, canvases: useCanvases } });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
