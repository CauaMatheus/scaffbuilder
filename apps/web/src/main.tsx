import '@xyflow/react/dist/style.css';
import './index.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { useFlows } from './state/flows.ts';
import { useSpecs } from './state/specs.ts';

// Em desenvolvimento, expõe o estado para inspeção e testes no navegador.
if (import.meta.env.DEV) {
  Object.assign(window, { __scaffbuilder: { specs: useSpecs, flows: useFlows } });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
