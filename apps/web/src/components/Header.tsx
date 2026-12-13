import { useRef } from 'react';
import { handleFiles, type FileReport } from '../files.ts';
import { serializeProject } from '@scaffbuilder/core';
import { clearProject, currentProject, hasMappings } from '../state/project.ts';
import { slugify, useSpecs } from '../state/specs.ts';
import { useUi } from '../state/ui.ts';
import { modelOf } from '../state/specs.ts';

export function Header({ onReport }: { onReport: (report: FileReport) => void }) {
  const specsInput = useRef<HTMLInputElement>(null);
  const projectInput = useRef<HTMLInputElement>(null);
  const apis = useSpecs((s) => s.apis);
  const principalId = useSpecs((s) => s.principalId);
  const openGeneration = useUi((s) => s.openGeneration);

  const exportProject = () => {
    const project = currentProject();
    const principal = modelOf(project.apis.find((a) => a.id === project.principalId));
    const name = principal ? slugify(principal.info.title) : 'projeto';
    const blob = new Blob([serializeProject(project)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${name}.scaffbuilder.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const newProject = () => {
    if ((apis.length > 0 || hasMappings()) && !window.confirm('Começar um projeto novo apaga as specs e os mapeamentos atuais. Continuar?')) {
      return;
    }
    clearProject();
  };

  const pick = async (input: HTMLInputElement | null) => {
    if (!input?.files) return;
    onReport(await handleFiles(Array.from(input.files)));
    input.value = '';
  };

  const button = 'rounded border border-slate-300 bg-white px-2.5 py-1 text-xs hover:bg-slate-50';

  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b border-slate-200 bg-white px-4">
      <h1 className="mr-4 text-sm font-semibold">scaffbuilder</h1>
      <button type="button" className={button} onClick={() => specsInput.current?.click()}>
        Adicionar specs
      </button>
      <input
        ref={specsInput}
        type="file"
        accept=".yaml,.yml,.json"
        multiple
        hidden
        aria-label="Escolher specs OpenAPI"
        onChange={(e) => void pick(e.currentTarget)}
      />
      <div className="ml-auto flex gap-2">
        <button
          type="button"
          className="rounded bg-slate-900 px-2.5 py-1 text-xs text-white hover:bg-slate-700 disabled:bg-slate-300"
          onClick={openGeneration}
          disabled={!principalId}
          title={principalId ? 'Gerar o projeto Java/Quarkus' : 'Escolha a API principal antes de gerar'}
        >
          Gerar código
        </button>
        <button type="button" className={button} onClick={() => projectInput.current?.click()}>
          Abrir projeto
        </button>
        <input
          ref={projectInput}
          type="file"
          accept=".json"
          hidden
          aria-label="Escolher arquivo de projeto"
          onChange={(e) => void pick(e.currentTarget)}
        />
        <button type="button" className={button} onClick={exportProject} disabled={apis.length === 0}>
          Exportar projeto
        </button>
        <button type="button" className={button} onClick={newProject}>
          Novo projeto
        </button>
      </div>
    </header>
  );
}
