import { ReactFlowProvider } from '@xyflow/react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { Header } from './components/Header.tsx';
import { OperationCanvasView } from './components/OperationCanvasView.tsx';
import { ApiSettingsPanel } from './components/ApiSettingsPanel.tsx';
import { Sidebar } from './components/Sidebar.tsx';
import { handleFiles, type FileReport } from './files.ts';
import { useFlows } from './state/flows.ts';
import { modelOf, useSpecs } from './state/specs.ts';
import { useStorageStatus } from './state/storage.ts';
import { useUi } from './state/ui.ts';

// O gerador (núcleo + alvo Java) só é carregado quando o painel abre.
const GenerationPanel = lazy(() => import('./components/GenerationPanel.tsx').then((m) => ({ default: m.GenerationPanel })));

export function App() {
  const [draggingFiles, setDraggingFiles] = useState(false);
  const [report, setReport] = useState<FileReport>();
  const storageError = useStorageStatus((s) => s.error);
  const settingsApiId = useUi((s) => s.settingsApiId);
  const generationOpen = useUi((s) => s.generationOpen);
  const closeGeneration = useUi((s) => s.closeGeneration);
  const closeSettings = useUi((s) => s.closeSettings);

  // Arquivos podem ser soltos em qualquer lugar da tela.
  useEffect(() => {
    let depth = 0;
    const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files') ?? false;
    const onEnter = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      depth++;
      setDraggingFiles(true);
    };
    const onLeave = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDraggingFiles(false);
    };
    const onOver = (event: DragEvent) => {
      if (hasFiles(event)) event.preventDefault();
    };
    const onDrop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      depth = 0;
      setDraggingFiles(false);
      void handleFiles(Array.from(event.dataTransfer?.files ?? [])).then(setReport);
    };
    window.addEventListener('dragenter', onEnter);
    window.addEventListener('dragleave', onLeave);
    window.addEventListener('dragover', onOver);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onEnter);
      window.removeEventListener('dragleave', onLeave);
      window.removeEventListener('dragover', onOver);
      window.removeEventListener('drop', onDrop);
    };
  }, []);

  return (
    <div className="flex h-full flex-col">
      <Header onReport={setReport} />
      {storageError && <div className="bg-rose-50 px-4 py-2 text-xs text-rose-800">{storageError}</div>}
      {report && (report.ignored.length > 0 || report.error) && (
        <div className="flex items-center gap-2 bg-amber-50 px-4 py-2 text-xs text-amber-900">
          <span>
            {report.error}
            {report.ignored.length > 0 && ` Ignorados (extensão não suportada): ${report.ignored.join(', ')}.`}
          </span>
          <button type="button" className="ml-auto underline" onClick={() => setReport(undefined)}>
            Fechar
          </button>
        </div>
      )}
      <main className="flex min-h-0 flex-1">
        <Sidebar />
        <section className="relative min-w-0 flex-1">
          <CanvasArea />
          {settingsApiId && <ApiSettingsPanel apiId={settingsApiId} onClose={closeSettings} />}
          {generationOpen && (
            <Suspense fallback={null}>
              <GenerationPanel onClose={closeGeneration} />
            </Suspense>
          )}
        </section>
      </main>
      {draggingFiles && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40">
          <div className="rounded-xl border-2 border-dashed border-white bg-slate-900/70 px-8 py-6 text-sm text-white">
            Solte specs OpenAPI 3.0 ou um arquivo de projeto
          </div>
        </div>
      )}
    </div>
  );
}

function CanvasArea() {
  const apis = useSpecs((s) => s.apis);
  const principalId = useSpecs((s) => s.principalId);
  const selected = useFlows((s) => s.selectedOperationId);
  const principal = modelOf(apis.find((a) => a.id === principalId));
  const operation = principal?.operations.find((o) => o.operationId === selected);

  if (!principal) return <Empty text="Carregue as specs e escolha a API principal para começar." />;
  if (!operation) return <Empty text="Escolha um endpoint da API principal na barra lateral." />;

  return (
    <ReactFlowProvider key={operation.operationId}>
      <OperationCanvasView operationKey={operation.operationId} />
    </ReactFlowProvider>
  );
}

function Empty({ text }: { text: string }) {
  return <div className="flex h-full items-center justify-center p-8 text-sm text-slate-500">{text}</div>;
}
