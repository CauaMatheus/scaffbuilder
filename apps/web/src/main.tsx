import '@xyflow/react/dist/style.css';
import './index.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { useFlows } from './state/flows.ts';
import { useSpecs } from './state/specs.ts';

// In development, exposes the state for inspection and testing in the browser.
if (import.meta.env.DEV) {
  Object.assign(window, { __scaffbuilder: { specs: useSpecs, flows: useFlows } });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
