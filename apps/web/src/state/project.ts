// Ações que envolvem as duas partes do estado (specs e canvas) e o arquivo de projeto (D34).

import { emptyCanvas, useCanvases, type OperationCanvas } from './canvases.ts';
import { useSpecs, type StoredApi } from './specs.ts';

export const PROJECT_FORMAT = 'scaffbuilder-project';
export const PROJECT_FORMAT_VERSION = 1;

export interface ProjectFile {
  format: typeof PROJECT_FORMAT;
  formatVersion: number;
  principalId?: string;
  selectedOperationId?: string;
  apis: StoredApi[];
  canvases: Record<string, OperationCanvas>;
}

/** JSON com chaves em ordem alfabética, para o arquivo dar diff limpo no git (D34). */
export function stableStringify(value: unknown): string {
  return JSON.stringify(sortKeys(value), null, 2);
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, sortKeys((value as Record<string, unknown>)[key])]),
    );
  }
  return value;
}

export function serializeProject(project: Omit<ProjectFile, 'format' | 'formatVersion'>): string {
  return `${stableStringify({ format: PROJECT_FORMAT, formatVersion: PROJECT_FORMAT_VERSION, ...project })}\n`;
}

export type ParseResult = { ok: true; project: ProjectFile } | { ok: false; error: string };

export function parseProject(text: string): ParseResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: 'O arquivo não é um JSON válido.' };
  }
  if (typeof data !== 'object' || data === null) return { ok: false, error: 'O arquivo não é um projeto do scaffbuilder.' };
  const project = data as Partial<ProjectFile>;
  if (project.format !== PROJECT_FORMAT) return { ok: false, error: 'O arquivo não é um projeto do scaffbuilder.' };
  if (project.formatVersion !== PROJECT_FORMAT_VERSION) {
    return { ok: false, error: `Versão de projeto ${String(project.formatVersion)} não suportada.` };
  }
  const apis = Array.isArray(project.apis) ? project.apis : [];
  const validApis = apis.every(
    (a) => typeof a?.id === 'string' && typeof a.fileName === 'string' && typeof a.text === 'string',
  );
  if (!validApis) return { ok: false, error: 'O projeto tem specs sem id, nome de arquivo ou conteúdo.' };
  const canvases: Record<string, OperationCanvas> = {};
  for (const [key, canvas] of Object.entries(project.canvases ?? {})) {
    canvases[key] = { ...emptyCanvas(), ...canvas };
  }
  return {
    ok: true,
    project: {
      format: PROJECT_FORMAT,
      formatVersion: PROJECT_FORMAT_VERSION,
      apis,
      canvases,
      ...(typeof project.principalId === 'string' ? { principalId: project.principalId } : {}),
      ...(typeof project.selectedOperationId === 'string' ? { selectedOperationId: project.selectedOperationId } : {}),
    },
  };
}

export function currentProject(): Omit<ProjectFile, 'format' | 'formatVersion'> {
  const { apis, principalId } = useSpecs.getState();
  const { canvases, selectedOperationId } = useCanvases.getState();
  return {
    apis,
    canvases,
    ...(principalId ? { principalId } : {}),
    ...(selectedOperationId ? { selectedOperationId } : {}),
  };
}

export function loadProject(project: ProjectFile): void {
  useSpecs.getState().replaceAll(project.apis, project.principalId);
  useCanvases.getState().replaceAll(project.canvases, project.selectedOperationId);
}

export function clearProject(): void {
  useSpecs.getState().replaceAll([], undefined);
  useCanvases.getState().replaceAll({}, undefined);
}

export function hasMappings(): boolean {
  return Object.values(useCanvases.getState().canvases).some((c) => c.calls.length > 0 || c.mappings.length > 0);
}

export function removeApi(id: string): void {
  if (useSpecs.getState().principalId === id) useCanvases.getState().replaceAll({}, undefined);
  else useCanvases.getState().dropApi(id);
  useSpecs.getState().removeApi(id);
}

/** Trocar a principal descarta os canvas, que só fazem sentido para os endpoints dela. */
export function changePrincipal(id: string | undefined): void {
  useCanvases.getState().replaceAll({}, undefined);
  useSpecs.getState().setPrincipal(id);
}
