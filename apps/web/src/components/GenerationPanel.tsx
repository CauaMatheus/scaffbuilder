import {
  buildPlan,
  createZip,
  generateProject,
  PROJECT_FORMAT,
  PROJECT_FORMAT_VERSION,
  type GenerationDiagnostic,
  type GenerationResult,
  type ProjectFile,
} from '@scaffbuilder/core';
import type { JavaOptions } from '@scaffbuilder/java-quarkus';
import { useMemo, useState, type ReactNode } from 'react';
import { targetOf } from '../generation/targets.ts';
import { useFlows } from '../state/flows.ts';
import { useGeneration } from '../state/generation.ts';
import { modelOf, useSpecs } from '../state/specs.ts';

const SEVERITY = {
  error: { label: 'Erros', style: 'text-rose-700', dot: 'bg-rose-500' },
  warning: { label: 'Avisos', style: 'text-amber-800', dot: 'bg-amber-400' },
  info: { label: 'Notas', style: 'text-slate-600', dot: 'bg-slate-400' },
} as const;

/** Java packages of the generated files, relative to the base package. */
function packages(result: GenerationResult | undefined, base: string): string[] {
  if (!result) return [];
  const all = new Set<string>();
  for (const file of result.files) {
    const match = /^src\/generated\/java\/(.+)\/[^/]+\.java$/.exec(file.path);
    if (match) all.add(match[1]!.replace(/\//g, '.'));
  }
  return [...all].sort().map((p) => (p === base ? '(raiz)' : p.startsWith(`${base}.`) ? p.slice(base.length + 1) : p));
}

function download(name: string, bytes: Uint8Array): void {
  const blob = new Blob([bytes as BlobPart], { type: 'application/zip' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * Code generation panel (D2, D4, D21, D26): target options, problems that block or affect
 * generation, the files that go into the zip, and the download.
 */
export function GenerationPanel({ onClose }: { onClose: () => void }) {
  const apis = useSpecs((s) => s.apis);
  const principalId = useSpecs((s) => s.principalId);
  const flows = useFlows((s) => s.flows);
  const settings = useGeneration((s) => s.settings);
  const setOptions = useGeneration((s) => s.setOptions);
  const [downloaded, setDownloaded] = useState<string>();
  const factory = targetOf(settings?.target);

  const state = useMemo(() => {
    const project: ProjectFile = {
      format: PROJECT_FORMAT,
      formatVersion: PROJECT_FORMAT_VERSION,
      apis,
      flows,
      ...(principalId ? { principalId } : {}),
      ...(settings ? { generation: settings } : {}),
    };
    const { plan, diagnostics } = buildPlan(project, modelOf);
    if (!plan) return { diagnostics };
    const options = factory.normalizeOptions(settings?.options, plan) as JavaOptions;
    const result = generateProject(plan, factory, options);
    const other = generateProject(plan, factory, { ...options, layout: options.layout === 'layer' ? 'feature' : 'layer' });
    return { plan, options, result, other, diagnostics: result.diagnostics };
  }, [apis, flows, principalId, settings, factory]);

  const options = state.options;
  const result = state.result;
  const update = (patch: Partial<JavaOptions>) => {
    if (!options) return;
    setOptions(factory.id, { ...options, ...patch });
    setDownloaded(undefined);
  };

  const bySeverity = (severity: GenerationDiagnostic['severity']) => state.diagnostics.filter((d) => d.severity === severity);
  const blocked = !result || result.blocked;
  const input = 'w-full rounded border border-slate-300 px-2 py-1 font-mono text-xs';

  const save = () => {
    if (!result || blocked || !options) return;
    download(`${options.artifactId}.zip`, createZip(result.files));
    setDownloaded(options.includeInitialFiles ? 'initial' : 'generated');
    // D4: the initial files option only comes checked on the first generation.
    if (options.includeInitialFiles) setOptions(factory.id, { ...options, includeInitialFiles: false });
  };

  const layoutTree = (layout: JavaOptions['layout']) => {
    if (!options) return [];
    return packages(options.layout === layout ? result : state.other, options.basePackage);
  };

  return (
    <aside className="absolute inset-y-0 right-0 z-20 flex w-[520px] flex-col border-l border-slate-200 bg-white shadow-xl" aria-label="Gerar código">
      <header className="flex items-start gap-2 border-b border-slate-200 px-4 py-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-medium">Gerar código</h2>
          <p className="text-xs text-slate-500">{factory.label}</p>
        </div>
        <button type="button" className="rounded px-1 text-slate-500 hover:bg-slate-100" aria-label="Fechar geração de código" onClick={onClose}>
          ×
        </button>
      </header>

      <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 text-xs">
        {options && (
          <>
            <Section title="Projeto">
              <div className="grid grid-cols-2 gap-2">
                <TextField label="groupId" value={options.groupId} onCommit={(groupId) => update({ groupId })} className={input} />
                <TextField label="artifactId" value={options.artifactId} onCommit={(artifactId) => update({ artifactId })} className={input} />
              </div>
              <TextField label="Pacote raiz" value={options.basePackage} onCommit={(basePackage) => update({ basePackage })} className={input} />
            </Section>

            <Section title="Organização dos pacotes">
              <div className="grid grid-cols-2 gap-3">
                {(['layer', 'feature'] as const).map((layout) => (
                  <label
                    key={layout}
                    className={`flex cursor-pointer flex-col gap-1 rounded border p-2 ${options.layout === layout ? 'border-slate-500 bg-slate-50' : 'border-slate-200'}`}
                  >
                    <span className="flex items-center gap-2">
                      <input type="radio" name="layout" aria-label={layout === 'layer' ? 'Por camada' : 'Por funcionalidade'} checked={options.layout === layout} onChange={() => update({ layout })} />
                      <span className="font-medium">{layout === 'layer' ? 'Por camada' : 'Por funcionalidade'}</span>
                    </span>
                    <ul className="max-h-40 overflow-y-auto pl-5 font-mono text-[11px] text-slate-600">
                      {layoutTree(layout).map((p) => (
                        <li key={p}>{p}</li>
                      ))}
                    </ul>
                  </label>
                ))}
              </div>
              {blocked && <Help>A árvore de pacotes aparece quando não houver erros.</Help>}
              <Help>
                Por camada separa resources, services, mappers e DTOs; por funcionalidade agrupa tudo de cada tag da principal. Em ambos, cada secundária tem o
                próprio pacote em client e nenhum DTO é compartilhado entre APIs (D21). Os DTOs, da principal e das secundárias, ficam numa pasta por recurso (o
                último trecho fixo do path); os usados por até três recursos ficam em common/&lt;recursos&gt;, os usados por mais, em common, e os que só aparecem
                em erros, em error (D48). Os enums ficam em enums, dentro da pasta, e os hooks em hook, ao lado do service (D53).
              </Help>
            </Section>

            <Section title="Arquivos">
              <label className="flex items-start gap-2">
                <input type="checkbox" aria-label="Incluir arquivos iniciais" checked={options.includeInitialFiles} onChange={(e) => update({ includeInitialFiles: e.currentTarget.checked })} />
                <span>Incluir os arquivos iniciais (pom.xml, application.properties, README, Dockerfile)</span>
              </label>
              <Help>Marque só na primeira geração. Nas seguintes, o zip traz só src/generated e não toca no que é seu (D4).</Help>
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  aria-label="OpenTelemetry"
                  checked={options.observability === 'opentelemetry'}
                  onChange={(e) => update({ observability: e.currentTarget.checked ? 'opentelemetry' : 'none' })}
                />
                <span>Observabilidade com OpenTelemetry (tracing, métricas e logs)</span>
              </label>
            </Section>
          </>
        )}

        <Section title="Problemas">
          {state.diagnostics.length === 0 && <p className="text-slate-600">Nenhum.</p>}
          {(['error', 'warning', 'info'] as const).map((severity) => {
            const list = bySeverity(severity);
            if (list.length === 0) return null;
            return (
              <details key={severity} open={severity === 'error'}>
                <summary className={`cursor-pointer ${SEVERITY[severity].style}`}>
                  <span className={`mr-1 inline-block h-2 w-2 rounded-full ${SEVERITY[severity].dot}`} />
                  {SEVERITY[severity].label}: {list.length}
                  {severity === 'error' ? ' (impedem a geração)' : severity === 'warning' ? ' (viram TODO no código)' : ''}
                </summary>
                <ul className="mt-1 space-y-1 pl-4">
                  {list.slice(0, 100).map((d, i) => (
                    <li key={i} className={SEVERITY[severity].style}>
                      {d.flow && <span className="font-mono text-slate-500">{d.flow}: </span>}
                      {d.message}
                    </li>
                  ))}
                  {list.length > 100 && <li className="text-slate-500">… e mais {list.length - 100}.</li>}
                </ul>
              </details>
            );
          })}
        </Section>

        {result && !result.blocked && (
          <Section title={`Arquivos gerados (${result.files.length})`}>
            <details>
              <summary className="cursor-pointer text-slate-600">Ver a lista</summary>
              <ul className="mt-1 max-h-64 overflow-y-auto pl-4 font-mono text-[11px] text-slate-600">
                {result.files.map((f) => (
                  <li key={f.path}>{f.path}</li>
                ))}
              </ul>
            </details>
          </Section>
        )}
      </div>

      <footer className="space-y-2 border-t border-slate-200 px-4 py-3 text-xs">
        {downloaded && (
          <p className="text-emerald-700">
            Zip baixado. Extraia na pasta do projeto{downloaded === 'generated' ? ', depois de apagar src/generated' : ''}.
            {downloaded === 'initial' && ' Os arquivos iniciais foram desmarcados para as próximas gerações.'}
          </p>
        )}
        <button
          type="button"
          className="w-full rounded bg-slate-900 px-3 py-2 text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:bg-slate-300"
          disabled={blocked}
          onClick={save}
        >
          Baixar zip
        </button>
        {blocked && <p className="text-rose-700">Resolva os erros acima para gerar.</p>}
      </footer>
    </aside>
  );
}

function TextField({ label, value, onCommit, className }: { label: string; value: string; onCommit: (value: string) => void; className: string }) {
  return (
    <label className="block space-y-1">
      <span className="text-slate-600">{label}</span>
      <input
        key={value}
        className={className}
        aria-label={label}
        defaultValue={value}
        onBlur={(e) => {
          const next = e.currentTarget.value.trim();
          if (next !== value) onCommit(next);
        }}
      />
    </label>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{title}</h3>
      {children}
    </section>
  );
}

function Help({ children }: { children: ReactNode }) {
  return <p className="text-[11px] leading-snug text-slate-500">{children}</p>;
}
