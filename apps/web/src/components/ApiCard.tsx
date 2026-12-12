import { MAPPABLE_MEDIA_KINDS, validateFlow, validateSettings, type ApiModel, type Diagnostic, type OperationModel } from '@scaffbuilder/core';
import { useMemo, useRef, useState, type DragEvent } from 'react';
import { useFlows } from '../state/flows.ts';
import {
  applySpecReplacement,
  changePrincipal,
  checkSpecReplacement,
  describeReplacement,
  hasMappings,
  removeApi,
} from '../state/project.ts';
import { loadResultOf, modelOf, useSpecs, type StoredApi } from '../state/specs.ts';
import { useUi } from '../state/ui.ts';
import { MethodBadge } from './MethodBadge.tsx';
import { OPERATION_DRAG_TYPE } from './OperationCanvasView.tsx';

/** A operação tem algum corpo que a v1 não mapeia (D25)? */
function unsupportedBody(operation: OperationModel): boolean {
  const bodies = [
    ...(operation.requestBody ? [operation.requestBody.contents] : []),
    ...operation.responses.filter((r) => /^2/.test(r.status)).map((r) => r.contents),
  ];
  return bodies.some((contents) => contents.length > 0 && !contents.some((c) => MAPPABLE_MEDIA_KINDS.has(c.kind)));
}

function groupByTag(model: ApiModel): Array<[string, OperationModel[]]> {
  const groups = new Map<string, OperationModel[]>();
  for (const operation of model.operations) {
    const tag = operation.tags[0] ?? 'Sem tag';
    groups.set(tag, [...(groups.get(tag) ?? []), operation]);
  }
  return [...groups.entries()];
}

export function ApiCard({ api, principal }: { api: StoredApi; principal: boolean }) {
  const result = loadResultOf(api);
  const model = result.model;
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const selectedOperationId = useFlows((s) => s.selectedOperationId);
  const flows = useFlows((s) => s.flows);
  const select = useFlows((s) => s.select);
  const apis = useSpecs((s) => s.apis);
  const principalId = useSpecs((s) => s.principalId);
  const openSettings = useUi((s) => s.openSettings);
  const settingsOpen = useUi((s) => s.settingsApiId === api.id);
  const versionInput = useRef<HTMLInputElement>(null);

  const settingsProblems = useMemo(() => {
    if (principal) return { errors: 0, warnings: 0 };
    const own = validateSettings({ apis, flows, ...(principalId ? { principalId } : {}) }, modelOf).filter((d) => d.api === api.id);
    return { errors: own.filter((d) => d.severity === 'error').length, warnings: own.filter((d) => d.severity === 'warning').length };
  }, [principal, apis, flows, principalId, api.id]);

  // Situação de cada endpoint da principal: o pior problema encontrado no fluxo dele.
  const flowStatus = useMemo(() => {
    const status = new Map<string, 'error' | 'warning'>();
    if (!principal || !model) return status;
    const models = new Map(apis.map((a) => [a.id, modelOf(a)]));
    for (const [key, flow] of Object.entries(flows)) {
      const diagnostics = validateFlow({ flowKey: key, flow, principal: { apiId: api.id, model }, models });
      if (diagnostics.some((d) => d.severity === 'error')) status.set(key, 'error');
      else if (diagnostics.some((d) => d.severity === 'warning')) status.set(key, 'warning');
    }
    return status;
  }, [principal, model, apis, flows, api.id]);

  const replaceVersion = async (input: HTMLInputElement | null) => {
    const file = input?.files?.[0];
    if (!input || !file) return;
    input.value = '';
    const check = checkSpecReplacement(api.id, file.name, await file.text());
    if (!check.ok) {
      window.alert(check.error);
      return;
    }
    if (window.confirm(describeReplacement(check.replacement))) applySpecReplacement(check.replacement);
  };

  const errors = result.diagnostics.filter((d) => d.severity === 'error').length;
  const warnings = result.diagnostics.filter((d) => d.severity === 'warning').length;
  const infos = result.diagnostics.length - errors - warnings;

  const makePrincipal = () => {
    if (hasMappings() && !window.confirm('Trocar a API principal descarta os mapeamentos de todos os endpoints. Continuar?')) return;
    changePrincipal(api.id);
  };

  const remove = () => {
    const message = principal
      ? 'Remover a API principal descarta todos os mapeamentos. Continuar?'
      : 'Remover esta API apaga as chamadas a ela em todos os canvas. Continuar?';
    if (!hasMappings() || window.confirm(message)) removeApi(api.id);
  };

  const onDragStart = (event: DragEvent, operation: OperationModel) => {
    event.dataTransfer.setData(OPERATION_DRAG_TYPE, JSON.stringify({ apiId: api.id, operationId: operation.operationId }));
    event.dataTransfer.effectAllowed = 'copy';
  };

  return (
    <section className={`rounded-lg border bg-white ${principal ? 'border-emerald-400' : 'border-slate-200'}`}>
      <header className="flex items-start gap-2 px-3 pt-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {principal && <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800">Principal</span>}
            <h2 className="truncate text-sm font-medium" title={model?.info.title ?? api.fileName}>
              {model?.info.title || api.fileName}
            </h2>
          </div>
          <p className="truncate text-xs text-slate-500" title={`${api.fileName} · id ${api.id}`}>
            {model ? `v${model.info.version} · ` : ''}
            {api.fileName}
          </p>
        </div>
        <button
          type="button"
          className="rounded px-1 text-slate-400 hover:bg-slate-100 hover:text-rose-700"
          aria-label={`Remover ${model?.info.title ?? api.fileName}`}
          title="Remover do projeto"
          onClick={remove}
        >
          ×
        </button>
      </header>

      <div className="flex flex-wrap items-center gap-2 px-3 py-2 text-xs">
        {model && !principal && (
          <button type="button" className="rounded border border-slate-300 px-2 py-0.5 hover:bg-slate-50" onClick={makePrincipal}>
            Tornar principal
          </button>
        )}
        {model && !principal && (
          <button
            type="button"
            className={`rounded border px-2 py-0.5 hover:bg-slate-50 ${settingsOpen ? 'border-slate-500 bg-slate-100' : 'border-slate-300'}`}
            title="Endereço, autenticação, timeout, DTOs e tradução de erros desta API"
            aria-label={`Configurar ${model.info.title}`}
            aria-pressed={settingsOpen}
            onClick={() => openSettings(api.id)}
          >
            Configurar
            {settingsProblems.errors + settingsProblems.warnings > 0 && (
              <span
                className={`ml-1 inline-block h-2 w-2 rounded-full ${settingsProblems.errors > 0 ? 'bg-rose-500' : 'bg-amber-400'}`}
                title={`${settingsProblems.errors} erro(s), ${settingsProblems.warnings} aviso(s) nas configurações`}
              />
            )}
          </button>
        )}
        {model && (
          <>
            <button
              type="button"
              className="rounded border border-slate-300 px-2 py-0.5 hover:bg-slate-50"
              title="Trocar esta spec por outra versão, mantendo os mapeamentos"
              onClick={() => versionInput.current?.click()}
            >
              Nova versão
            </button>
            <input
              ref={versionInput}
              type="file"
              accept=".yaml,.yml,.json"
              hidden
              aria-label={`Escolher nova versão de ${model.info.title}`}
              onChange={(e) => void replaceVersion(e.currentTarget)}
            />
          </>
        )}
        {result.diagnostics.length > 0 && (
          <button
            type="button"
            className="text-slate-600 underline-offset-2 hover:underline"
            aria-expanded={showDiagnostics}
            onClick={() => setShowDiagnostics((v) => !v)}
          >
            {[
              errors > 0 && `${errors} erro${errors > 1 ? 's' : ''}`,
              warnings > 0 && `${warnings} aviso${warnings > 1 ? 's' : ''}`,
              infos > 0 && `${infos} nota${infos > 1 ? 's' : ''}`,
            ]
              .filter(Boolean)
              .join(' · ')}
          </button>
        )}
      </div>

      {showDiagnostics && <DiagnosticList diagnostics={result.diagnostics} />}

      {model && (
        <div className="border-t border-slate-100 pb-2">
          {model.operations.length === 0 && <p className="px-3 pt-2 text-xs text-slate-500">Nenhuma operação.</p>}
          {groupByTag(model).map(([tag, operations]) => (
            <div key={tag} className="pt-2">
              <div className="px-3 pb-1 text-[10px] font-medium uppercase tracking-wide text-slate-500">{tag}</div>
              <ul>
                {operations.map((operation) => {
                  const mappings = flows[operation.operationId]?.mappings.length ?? 0;
                  const status = flowStatus.get(operation.operationId);
                  const selected = principal && selectedOperationId === operation.operationId;
                  const content = (
                    <>
                      <MethodBadge method={operation.method} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-mono text-[11px]" title={operation.path}>
                          {operation.path}
                        </span>
                        <span className="block truncate text-[10px] text-slate-500">{operation.operationId}</span>
                      </span>
                      {unsupportedBody(operation) && (
                        <span className="shrink-0 rounded bg-amber-100 px-1 text-[10px] text-amber-800" title="Corpo em formato que a v1 não mapeia">
                          não suportado
                        </span>
                      )}
                      {principal && mappings > 0 && (
                        <span className="shrink-0 rounded bg-slate-100 px-1 text-[10px] text-slate-600" title={`${mappings} ligação(ões)`}>
                          {mappings}
                        </span>
                      )}
                      {principal && status && (
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${status === 'error' ? 'bg-rose-500' : 'bg-amber-400'}`}
                          title={status === 'error' ? 'O fluxo tem erros' : 'O fluxo tem avisos'}
                        />
                      )}
                    </>
                  );
                  return (
                    <li key={operation.operationId}>
                      {principal ? (
                        <button
                          type="button"
                          className={`flex w-full items-center gap-2 px-3 py-1 text-left text-xs ${
                            selected ? 'bg-emerald-50' : 'hover:bg-slate-50'
                          }`}
                          aria-current={selected ? 'true' : undefined}
                          aria-label={`${operation.method.toUpperCase()} ${operation.path} (${operation.operationId})`}
                          onClick={() => select(operation.operationId)}
                        >
                          {content}
                        </button>
                      ) : (
                        <div
                          className="flex cursor-grab items-center gap-2 px-3 py-1 text-xs hover:bg-slate-50 active:cursor-grabbing"
                          draggable
                          aria-label={`${operation.method.toUpperCase()} ${operation.path} (${operation.operationId}): arraste para o canvas`}
                          title="Arraste para o canvas"
                          onDragStart={(event) => onDragStart(event, operation)}
                        >
                          {content}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

const SEVERITY_STYLES = {
  error: 'text-rose-700',
  warning: 'text-amber-700',
  info: 'text-slate-600',
} as const;

function DiagnosticList({ diagnostics }: { diagnostics: Diagnostic[] }) {
  return (
    <ul className="max-h-48 space-y-1 overflow-auto border-t border-slate-100 px-3 py-2 text-[11px]">
      {diagnostics.map((d, i) => (
        <li key={i} className={SEVERITY_STYLES[d.severity]}>
          <span>{d.message}</span>
          <span className="block truncate font-mono text-[10px] text-slate-400" title={d.pointer}>
            {d.pointer}
          </span>
        </li>
      ))}
    </ul>
  );
}
