// Ações que envolvem specs e fluxos ao mesmo tempo: arquivo de projeto (D34), remoção de API,
// troca da principal e troca de versão de spec (D35).

import {
  applyOperationRenames,
  diffOperations,
  loadApi,
  validateProject,
  type FlowDiagnostic,
  type OperationDiff,
  type ProjectFile,
} from '@scaffbuilder/core';
import { useFlows } from './flows.ts';
import { useGeneration } from './generation.ts';
import { modelOf, useSpecs } from './specs.ts';

export function currentProject(): Omit<ProjectFile, 'format' | 'formatVersion'> {
  const { apis, principalId } = useSpecs.getState();
  const { flows, selectedOperationId } = useFlows.getState();
  const generation = useGeneration.getState().settings;
  return {
    apis,
    flows,
    ...(principalId ? { principalId } : {}),
    ...(selectedOperationId ? { selectedOperationId } : {}),
    ...(generation ? { generation } : {}),
  };
}

export function loadProject(project: ProjectFile): void {
  useSpecs.getState().replaceAll(project.apis, project.principalId);
  useFlows.getState().replaceAll(project.flows, project.selectedOperationId);
  useGeneration.getState().replaceAll(project.generation);
}

export function clearProject(): void {
  useSpecs.getState().replaceAll([], undefined);
  useFlows.getState().replaceAll({}, undefined);
  useGeneration.getState().replaceAll(undefined);
}

export function hasMappings(): boolean {
  return Object.values(useFlows.getState().flows).some((f) => f.calls.length > 0 || f.mappings.length > 0);
}

export function removeApi(id: string): void {
  if (useSpecs.getState().principalId === id) useFlows.getState().replaceAll({}, undefined);
  else useFlows.getState().dropApi(id);
  useSpecs.getState().removeApi(id);
}

/** Trocar a principal descarta os fluxos, que só fazem sentido para os endpoints dela. */
export function changePrincipal(id: string | undefined): void {
  useFlows.getState().replaceAll({}, undefined);
  useSpecs.getState().setPrincipal(id);
}

/** Diagnósticos que indicam referência quebrada (o que a troca de versão pode causar). */
const BREAKING = new Set(['mapping-field-missing', 'call-operation-missing', 'flow-operation-missing']);

export interface SpecReplacement {
  apiId: string;
  fileName: string;
  text: string;
  title: string;
  fromVersion: string;
  toVersion: string;
  diff: OperationDiff;
  /** Chamadas que usam operações removidas. */
  callsToRemovedOperations: number;
  /** Referências que passam a apontar para algo que não existe. */
  newlyBroken: FlowDiagnostic[];
}

export type ReplacementCheck = { ok: true; replacement: SpecReplacement } | { ok: false; error: string };

/** Calcula o efeito de trocar uma spec por outra versão, sem aplicar nada. */
export function checkSpecReplacement(apiId: string, fileName: string, text: string): ReplacementCheck {
  const { apis, principalId } = useSpecs.getState();
  const current = apis.find((a) => a.id === apiId);
  const before = modelOf(current);
  if (!current || !before) return { ok: false, error: 'A spec atual não está disponível.' };

  const loaded = loadApi(text);
  if (!loaded.model) {
    const reason = loaded.diagnostics.find((d) => d.severity === 'error')?.message ?? 'erro desconhecido';
    return { ok: false, error: `A nova versão não pôde ser lida: ${reason}` };
  }
  const after = loaded.model;
  const diff = diffOperations(before, after);
  const isPrincipal = principalId === apiId;
  const flows = useFlows.getState().flows;
  const nextFlows = applyOperationRenames(flows, apiId, isPrincipal, diff.renamed);
  const nextApis = apis.map((a) => (a.id === apiId ? { ...a, fileName, text } : a));

  const key = (d: FlowDiagnostic) => `${d.code}|${d.flow}|${d.node ?? ''}|${d.field ?? ''}`;
  const brokenBefore = new Set(
    validateProject({ apis, flows, ...(principalId ? { principalId } : {}) }, modelOf)
      .filter((d) => BREAKING.has(d.code))
      .map(key),
  );
  const newlyBroken = validateProject({ apis: nextApis, flows: nextFlows, ...(principalId ? { principalId } : {}) }, (api) =>
    api.id === apiId ? after : modelOf(api),
  ).filter((d) => BREAKING.has(d.code) && !brokenBefore.has(key(d)));

  const removed = new Set(diff.removed);
  const callsToRemovedOperations = Object.values(flows)
    .flatMap((f) => f.calls)
    .filter((c) => c.apiId === apiId && removed.has(c.operationId)).length;

  return {
    ok: true,
    replacement: {
      apiId,
      fileName,
      text,
      title: after.info.title,
      fromVersion: before.info.version,
      toVersion: after.info.version,
      diff,
      callsToRemovedOperations,
      newlyBroken,
    },
  };
}

export function applySpecReplacement(replacement: SpecReplacement): void {
  const { principalId } = useSpecs.getState();
  const isPrincipal = principalId === replacement.apiId;
  const { flows, selectedOperationId } = useFlows.getState();
  const renamedSelection = isPrincipal
    ? replacement.diff.renamed.find((r) => r.from === selectedOperationId)?.to
    : undefined;
  useFlows
    .getState()
    .replaceAll(applyOperationRenames(flows, replacement.apiId, isPrincipal, replacement.diff.renamed), renamedSelection ?? selectedOperationId);
  useSpecs.getState().replaceSpec(replacement.apiId, replacement.fileName, replacement.text);
}

/** Texto do pedido de confirmação de uma troca de versão. */
export function describeReplacement(r: SpecReplacement): string {
  const lines = [`Atualizar ${r.title} da versão ${r.fromVersion} para ${r.toVersion}?`, ''];
  if (r.diff.renamed.length > 0) {
    lines.push(`Operações renomeadas (as referências são atualizadas): ${r.diff.renamed.map((x) => `${x.from} → ${x.to}`).join(', ')}`);
  }
  if (r.diff.removed.length > 0) {
    const usage = r.callsToRemovedOperations > 0 ? ` (usadas em ${r.callsToRemovedOperations} chamada(s))` : '';
    lines.push(`Operações removidas${usage}: ${r.diff.removed.join(', ')}`);
  }
  if (r.diff.added.length > 0) lines.push(`Operações novas: ${r.diff.added.join(', ')}`);
  lines.push(
    r.newlyBroken.length > 0
      ? `${r.newlyBroken.length} referência(s) passam a apontar para algo que não existe. Nada é apagado: elas ficam marcadas no canvas e bloqueiam a geração até serem resolvidas.`
      : 'Nenhuma ligação ou chamada quebra com a nova versão.',
  );
  return lines.join('\n');
}
